-- Niché V1 — the founder's admin: approvals, reports, places, weekly plans,
-- destinations, member suspension, points reversal, a test push.

create function private.require_founder() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_founder(auth.uid()) then perform private.fail('founder_only'); end if;
  return auth.uid();
end $$;

create function private.log(p_action text, p_target text, p_details jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into private.audit_log (actor, action, target, details) values (auth.uid(), p_action, p_target, coalesce(p_details, '{}'::jsonb));
$$;

create function public.admin_applications(p_status public.application_status default 'pending')
returns table (
  id uuid, user_id uuid, first_name text, last_name text, photo_path text, account_kind public.account_kind,
  route public.application_route, institution_name text, year_from smallint, year_to smallint,
  university_name text, professor_name text, created_at timestamptz, decided_at timestamptz,
  decision_source text, recipients integer, vouches jsonb
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_founder();
  return query
  select a.id, a.user_id, p.first_name, p.last_name, p.photo_path, p.account_kind,
    a.route, i.name, a.year_from, a.year_to, u.name, a.professor_name, a.created_at, a.decided_at,
    a.decision_source,
    (select count(*)::integer from public.application_recipients ar where ar.application_id = a.id),
    coalesce((select jsonb_agg(jsonb_build_object('member', coalesce(private.display_name(v.member_id), 'A former member'),
                                                  'decision', v.decision, 'at', v.created_at) order by v.created_at)
              from public.vouches v where v.application_id = a.id), '[]'::jsonb)
  from public.applications a
  join public.profiles p on p.id = a.user_id
  left join public.institutions i on i.id = a.institution_id
  left join public.institutions u on u.id = a.university_id
  where a.status = p_status
  order by a.created_at;
end $$;

create function public.admin_decide_application(p_application_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_founder(); a public.applications%rowtype;
begin
  select * into a from public.applications where id = p_application_id for update;
  if a.id is null or a.status <> 'pending' then perform private.fail('not_found'); end if;
  if p_approve then
    perform private.approve_application(a.id, 'founder', uid);
  else
    update public.applications set status = 'rejected', decided_at = now(), decided_by = uid, decision_source = 'founder'
     where id = a.id;
    update public.profiles set status = 'rejected', status_changed_at = now() where id = a.user_id;
    perform private.notify(a.user_id, 'rejected', null, a.id, '{}'::jsonb,
      'Your request', 'Your request was not approved.');
  end if;
  perform private.log(case when p_approve then 'application_approved' else 'application_rejected' end, a.id::text, '{}');
end $$;

create function public.admin_reports(p_status public.report_status default 'open')
returns table (
  id uuid, target_type public.report_target, target_id uuid, reason text, details text,
  created_at timestamptz, status public.report_status, resolution text,
  reporter_name text, target_user_id uuid, target_user_name text, preview jsonb, report_count integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_founder();
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.details, r.created_at, r.status, r.resolution,
    coalesce(private.display_name(r.reporter_id), 'A former member'),
    r.target_user_id, private.display_name(r.target_user_id),
    case r.target_type
      when 'post' then (select jsonb_build_object('caption', po.caption, 'media_type', po.media_type,
                         'media_path', po.media_path, 'thumb_path', po.thumb_path, 'removed', po.removed_at is not null)
                        from public.posts po where po.id = r.target_id)
      when 'comment' then (select jsonb_build_object('body', c.body, 'removed', c.removed_at is not null)
                           from public.comments c where c.id = r.target_id)
      when 'midnight_post' then (select jsonb_build_object('caption', m.caption, 'media_type', m.media_type,
                         'media_path', m.media_path, 'thumb_path', m.thumb_path, 'expires_at', m.expires_at)
                        from public.midnight_posts m where m.id = r.target_id)
      else null end,
    (select count(*)::integer from public.reports r2 where r2.target_id = r.target_id and r2.status = 'open')
  from public.reports r
  where r.status = p_status
  order by r.created_at;
end $$;

-- dismiss | remove (the content) | suspend (the member, and remove the content)
create function public.admin_resolve_report(p_report_id uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_founder(); r public.reports%rowtype; p public.posts%rowtype;
begin
  select * into r from public.reports where id = p_report_id for update;
  if r.id is null then perform private.fail('not_found'); end if;
  if p_action not in ('dismiss', 'remove', 'suspend') then perform private.fail('action_invalid'); end if;

  if p_action in ('remove', 'suspend') then
    if r.target_type = 'post' then
      update public.posts set removed_at = now(), removed_reason = 'moderation' where id = r.target_id returning * into p;
      if p.id is not null then
        perform private.queue_storage_deletion('posts', p.media_path, 'moderation');
        perform private.queue_storage_deletion('posts', p.thumb_path, 'moderation');
      end if;
    elsif r.target_type = 'comment' then
      update public.comments set removed_at = now() where id = r.target_id;
    elsif r.target_type = 'midnight_post' then
      perform private.remove_midnight_post(r.target_id, 'moderation');
    end if;
  elsif r.target_type = 'midnight_post' then
    update public.midnight_posts set hidden_at = null where id = r.target_id;
  end if;

  if p_action = 'suspend' and r.target_user_id is not null then
    update public.profiles set status = 'suspended', status_changed_at = now()
     where id = r.target_user_id and role <> 'founder';
  end if;

  update public.reports
     set status = case when p_action = 'dismiss' then 'dismissed'::public.report_status else 'actioned'::public.report_status end,
         resolved_at = now(), resolved_by = uid,
         resolution = p_action || coalesce(': ' || nullif(btrim(p_note), ''), '')
   where target_id = r.target_id and status = 'open';
  perform private.log('report_' || p_action, r.id::text, jsonb_build_object('target', r.target_id));
end $$;

create function public.admin_set_member_status(p_user_id uuid, p_status public.member_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_founder();
  if p_status not in ('active', 'suspended') then perform private.fail('status_invalid'); end if;
  update public.profiles set status = p_status, status_changed_at = now()
   where id = p_user_id and role <> 'founder' and status in ('active', 'suspended');
  if not found then perform private.fail('not_found'); end if;
  perform private.log('member_' || p_status, p_user_id::text, '{}');
end $$;

create function public.admin_members(p_query text default null)
returns table (id uuid, first_name text, last_name text, status public.member_status, level smallint,
               membership_number integer, is_founding_member boolean, account_kind public.account_kind,
               joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_founder();
  return query
  select p.id, p.first_name, p.last_name, p.status, p.level, p.membership_number, p.is_founding_member,
         p.account_kind, p.joined_at
  from public.profiles p
  where p.status in ('active', 'suspended')
    and (p_query is null or p.search_name like '%' || private.norm(p_query) || '%')
  order by p.membership_number nulls last, p.created_at
  limit 200;
end $$;

create function public.admin_upsert_place(
  p_id uuid, p_name text, p_city_id integer, p_kind public.place_kind,
  p_lat double precision, p_lng double precision, p_address text default null,
  p_points_value integer default null, p_radius_m integer default null,
  p_active boolean default true, p_review_only boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform private.require_founder();
  if p_id is null then
    insert into public.places (name, city_id, kind, address, lat, lng, points_value, radius_m, active, review_only)
    values (btrim(p_name), p_city_id, p_kind, p_address, p_lat, p_lng,
            coalesce(p_points_value, private.cfg_int('DEFAULT_PLACE_POINTS')), p_radius_m, p_active, p_review_only)
    returning id into new_id;
  else
    update public.places set name = btrim(p_name), city_id = p_city_id, kind = p_kind, address = p_address,
      lat = p_lat, lng = p_lng, points_value = coalesce(p_points_value, points_value),
      radius_m = p_radius_m, active = p_active, review_only = p_review_only
    where id = p_id returning id into new_id;
    if new_id is null then perform private.fail('not_found'); end if;
  end if;
  perform private.log('place_saved', new_id::text, '{}');
  return new_id;
end $$;

create function public.admin_publish_plan(
  p_city_id integer, p_week_start date, p_restaurant_place_id uuid, p_club_place_id uuid,
  p_dinner_label text default 'Friday', p_club_label text default 'Saturday', p_note text default null,
  p_publish_at timestamptz default null, p_dinner_time text default null, p_club_time text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_founder();
  new_id uuid;
  thursday timestamptz;
begin
  -- Members see the plan from Thursday 09:00 in its city (the moment the push goes), or at once if later.
  select ((date_trunc('week', p_week_start)::date + 3) + private.cfg_text('THURSDAY_PLAN_LOCAL_TIME')::time) at time zone c.tz
    into thursday from public.cities c where c.id = p_city_id;
  if thursday is null then perform private.fail('not_found'); end if;
  if not exists (select 1 from public.places where id = p_restaurant_place_id and kind = 'restaurant' and active) then
    perform private.fail('restaurant_invalid');
  end if;
  if not exists (select 1 from public.places where id = p_club_place_id and active) then
    perform private.fail('club_invalid');
  end if;
  perform private.check_text(p_note);
  insert into public.weekly_plans (city_id, week_start, restaurant_place_id, club_place_id, dinner_label, club_label,
                                   note, published_at, created_by, dinner_time, club_time)
  values (p_city_id, date_trunc('week', p_week_start)::date, p_restaurant_place_id, p_club_place_id,
          coalesce(nullif(btrim(p_dinner_label), ''), 'Friday'), coalesce(nullif(btrim(p_club_label), ''), 'Saturday'),
          nullif(btrim(p_note), ''), coalesce(p_publish_at, greatest(now(), thursday)), uid, nullif(btrim(p_dinner_time), ''), nullif(btrim(p_club_time), ''))
  on conflict (city_id, week_start) do update set
    restaurant_place_id = excluded.restaurant_place_id, club_place_id = excluded.club_place_id,
    dinner_label = excluded.dinner_label, club_label = excluded.club_label, note = excluded.note,
    published_at = excluded.published_at, dinner_time = excluded.dinner_time, club_time = excluded.club_time
  returning id into new_id;
  perform private.log('plan_published', new_id::text, '{}');
  return new_id;
end $$;

create function public.admin_upsert_destination(
  p_id uuid, p_name text, p_category text default 'city', p_country text default null, p_active boolean default true
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform private.require_founder();
  if p_id is null then
    insert into public.destinations (name, category, country, active) values (btrim(p_name), p_category, p_country, p_active)
    returning id into new_id;
  else
    update public.destinations set name = btrim(p_name), category = p_category, country = p_country, active = p_active
    where id = p_id returning id into new_id;
    if new_id is null then perform private.fail('not_found'); end if;
  end if;
  return new_id;
end $$;

-- Recent check-ins, for spotting fraud (distance from the venue, timing).
create function public.admin_check_ins(p_user_id uuid default null)
returns table (check_in_id uuid, user_id uuid, member_name text, place_name text, city_name text,
               created_at timestamptz, distance_m integer, points_awarded integer, reversed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_founder();
  return query
  select c.id, c.user_id, private.display_name(c.user_id), pl.name, ci.name, c.created_at, c.distance_m,
         c.points_awarded, c.reversed_at
  from public.check_ins c join public.places pl on pl.id = c.place_id join public.cities ci on ci.id = pl.city_id
  where p_user_id is null or c.user_id = p_user_id
  order by c.created_at desc
  limit 200;
end $$;

-- Reverse a fraudulent check-in. The only way a level can go down; it is logged.
create function public.admin_reverse_check_in(p_check_in_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.check_ins%rowtype; new_points integer;
begin
  perform private.require_founder();
  update public.check_ins set reversed_at = now() where id = p_check_in_id and reversed_at is null returning * into c;
  if c.id is null then perform private.fail('not_found'); end if;
  update public.profile_private set points = greatest(0, points - c.points_awarded) where user_id = c.user_id
  returning points into new_points;
  insert into public.points_ledger (user_id, delta, reason, check_in_id) values (c.user_id, -c.points_awarded, 'reversed', c.id);
  update public.profiles set level = private.level_for_points(new_points) where id = c.user_id and role <> 'founder';
  perform private.log('check_in_reversed', c.id::text, jsonb_build_object('user', c.user_id, 'points', c.points_awarded));
end $$;

create function public.admin_send_test_push() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_founder();
begin
  perform private.notify(uid, 'test', uid, null, '{}'::jsonb, 'Test notification', 'Push notifications are working.');
end $$;
