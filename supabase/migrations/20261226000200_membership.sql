-- Niché V1 — notifications plumbing, applications, vouching, Keys, founder bootstrap.

-- ---------------------------------------------------------------------------
-- Notifications (in-app list) and push delivery queue
-- ---------------------------------------------------------------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  actor_id uuid references public.profiles (id) on delete set null,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
-- Own notifications only; anything from someone you can no longer see (block) disappears.
-- Rule 1: someone who is not active sees only the decision on their own application.
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = (select auth.uid())
         and (private.is_active((select auth.uid())) or type in ('approved', 'rejected'))
         and (actor_id is null or private.can_see_user((select auth.uid()), actor_id)));

create table private.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on private.push_tokens (user_id);

create table private.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  claimed_at timestamptz,          -- handed to Expo, waiting for its answer
  solo boolean not null default false,  -- after a shared request failed: retried in a request of its own
  attempts integer not null default 0,
  last_error text
);
create index push_outbox_pending_idx on private.push_outbox (created_at) where sent_at is null;

-- Emails the server sends itself (the approval email). Sign-in codes are sent by Supabase Auth.
create table private.email_outbox (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  to_email text not null,
  subject text not null,
  html text not null,
  text_body text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  claimed_at timestamptz,
  attempts integer not null default 0
);
create index email_outbox_pending_idx on private.email_outbox (created_at) where sent_at is null;

-- The approval email, for real members only (test and review accounts use made-up addresses).
create function private.queue_approval_email(p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  addr text;
  app_name text := private.cfg_text('APP_NAME');
  first text;
begin
  select u.email, p.first_name into addr, first
  from auth.users u join public.profiles p on p.id = u.id
  where u.id = p_uid and p.account_kind = 'real';
  if addr is null then return; end if;
  insert into private.email_outbox (user_id, to_email, subject, html, text_body)
  values (p_uid, addr, 'You''re in',
    '<!doctype html><html><body style="margin:0;padding:32px;background:#F1E6CC;font-family:-apple-system,Helvetica,Arial,sans-serif;color:#0F1C3F">'
    || '<p style="font-family:''Bodoni Moda'',Didot,''Bodoni 72'',Georgia,serif;font-size:30px;margin:0 0 4px">' || app_name || '</p>'
    || '<p style="font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#2A3A6E;margin:0 0 28px">Members only</p>'
    || '<p style="font-size:15px;margin:0 0 12px">' || replace(replace(replace(first, '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || ', you''re in.</p>'
    || '<p style="font-size:15px;margin:0 0 24px">Your request to join was accepted. Open the app and sign in with this email address to come in.</p>'
    || '<p style="font-size:13px;color:#5A5F74;margin:0">If you did not ask to join, you can ignore this email.</p>'
    || '</body></html>',
    first || ', you''re in.' || chr(10) || chr(10)
    || 'Your request to join ' || app_name || ' was accepted. Open the app and sign in with this email address to come in.');
end $$;

-- Which notification switch (Settings) controls each push. Types not listed always push.
create function private.notify_pref_key(p_type text) returns text
language sql immutable set search_path = '' as $$
  select case p_type
    when 'friend_request' then 'friend_requests'
    when 'friend_accepted' then 'friend_requests'
    when 'vouch_request' then 'vouch_requests'
    when 'like' then 'likes'
    when 'comment' then 'comments'
    when 'points' then 'points'
    when 'level_up' then 'points'
    when 'weekly_plan' then 'weekly_plan'
    when 'midnight_reminder' then 'midnight_reminder'
    when 'screenshot' then 'screenshots'
    else null end
$$;

create function private.push_enabled(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select (pp.notify ->> private.notify_pref_key(p_type))::boolean
       from public.profile_private pp where pp.user_id = p_user),
    true)
  or private.notify_pref_key(p_type) is null
$$;

-- Add to the in-app list and, if the member allows it and has a phone registered, queue a push.
create function private.notify(
  p_user uuid, p_type text, p_actor uuid, p_entity uuid, p_payload jsonb,
  p_push_title text, p_push_body text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or (p_actor is not null and p_actor = p_user and p_type not in ('points', 'level_up', 'test')) then
    return;
  end if;
  -- Never tell someone about a person they cannot see (other cohort, blocked): no row, no push.
  if p_actor is not null and p_actor <> p_user and not private.can_see_user(p_user, p_actor) then
    return;
  end if;
  -- Liking and unliking (or re-sending a friend request) again and again notifies once a day at most.
  if p_type in ('like', 'friend_request', 'friend_accepted') and exists (
       select 1 from public.notifications n
       where n.user_id = p_user and n.type = p_type and n.actor_id is not distinct from p_actor
         and n.entity_id is not distinct from p_entity and n.created_at > now() - interval '24 hours') then
    return;
  end if;
  insert into public.notifications (user_id, type, actor_id, entity_id, payload)
  values (p_user, p_type, p_actor, p_entity, coalesce(p_payload, '{}'::jsonb));
  if p_push_title is not null
     and private.push_enabled(p_user, p_type)
     and exists (select 1 from private.push_tokens t where t.user_id = p_user) then
    insert into private.push_outbox (user_id, title, body, data)
    values (p_user, p_push_title, coalesce(p_push_body, ''),
            jsonb_build_object('type', p_type, 'entity_id', p_entity) || coalesce(p_payload, '{}'::jsonb));
  end if;
end $$;

create function private.founder_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p where p.role = 'founder' and p.status = 'active'
  order by p.membership_number nulls last limit 1
$$;

create function private.display_name(p_uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select p.first_name || ' ' || p.last_name from public.profiles p where p.id = p_uid
$$;

-- One phone belongs to one account at a time; signing out removes it.
create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid and status in ('active', 'pending')) then
    perform private.fail('not_signed_in');
  end if;
  -- Only real Expo push tokens: anything else could make a shared request to Expo fail for everyone in it.
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$' then
    perform private.fail('invalid_token');
  end if;
  if p_platform not in ('ios', 'android', 'web') then perform private.fail('invalid_token'); end if;
  -- A phone belongs to whoever signed in on it last.
  insert into private.push_tokens (token, user_id, platform, updated_at)
  values (p_token, uid, p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  -- At most 10 phones per person (the oldest are forgotten).
  delete from private.push_tokens t
  where t.user_id = uid and t.token not in (
    select k.token from private.push_tokens k where k.user_id = uid order by k.updated_at desc, k.token limit 10);
end $$;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from private.push_tokens t where t.token = p_token and t.user_id = auth.uid();
$$;

create function public.mark_notifications_read() returns void
language sql security definer set search_path = '' as $$
  update public.notifications n set read_at = now()
  where n.user_id = auth.uid() and n.read_at is null;
$$;

-- The phone reports its time zone each time the app opens (used for the midnight reminder).
create function public.update_device_info(p_tz text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then
    return;
  end if;
  update public.profile_private set tz = p_tz, updated_at = now() where user_id = auth.uid();
end $$;

-- ---------------------------------------------------------------------------
-- Applications, vouching and Keys
-- ---------------------------------------------------------------------------
-- No. 0001 is reserved for the founder; everyone else is numbered from 2 in order of approval.
create sequence private.membership_number_seq start 2;

-- Emails of accounts created by scripts for testing or for Apple's reviewers.
create table private.account_kind_overrides (
  email text primary key,
  kind public.account_kind not null,
  created_at timestamptz not null default now()
);

create table public.invite_keys (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  issued_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_by uuid references public.profiles (id) on delete set null,
  redeemed_at timestamptz,
  cancelled_at timestamptz
);
create index invite_keys_issuer_idx on public.invite_keys (issued_by);
alter table public.invite_keys enable row level security;
create policy invite_keys_read on public.invite_keys for select to authenticated
  using (issued_by = (select auth.uid()) and private.is_active((select auth.uid())));

create table private.key_attempts (
  user_id uuid not null,
  attempted_at timestamptz not null default now()
);
create index key_attempts_idx on private.key_attempts (user_id, attempted_at);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  route public.application_route not null,
  institution_id integer references public.institutions (id),
  year_from smallint,
  year_to smallint,
  university_id integer references public.institutions (id),
  professor_name text check (char_length(professor_name) <= 80),
  status public.application_status not null default 'pending',
  key_id uuid references public.invite_keys (id) on delete set null,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  decision_source text check (decision_source in ('vouch', 'acceptances', 'key', 'founder')),
  created_at timestamptz not null default now()
);
create unique index applications_one_pending on public.applications (user_id) where status = 'pending';
alter table public.applications enable row level security;
-- Rule 1: an applicant reads their own application (and nothing else).
create policy applications_read_own on public.applications for select to authenticated
  using (user_id = (select auth.uid()));

-- Who was asked to vouch or accept. Never visible to the applicant.
create table public.application_recipients (
  application_id uuid not null references public.applications (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('school_overlap', 'school_all', 'university', 'named')),
  created_at timestamptz not null default now(),
  primary key (application_id, member_id)
);
create index application_recipients_member_idx on public.application_recipients (member_id);
alter table public.application_recipients enable row level security;

-- Vouches and declines. Never visible to the applicant; the voucher sees their own.
create table public.vouches (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.applications (id) on delete cascade,
  member_id uuid references public.profiles (id) on delete set null,
  decision public.vouch_decision not null,
  created_at timestamptz not null default now(),
  unique (application_id, member_id)
);
alter table public.vouches enable row level security;
create policy vouches_read_own on public.vouches for select to authenticated
  using (member_id = (select auth.uid()) and private.is_active((select auth.uid())));

create function private.age_years(p_dob date) returns integer
language sql stable set search_path = '' as $$
  select extract(year from age(current_date, p_dob))::integer
$$;

create function private.check_years(p_from integer, p_to integer) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_from is null or p_to is null then perform private.fail('years_required'); end if;
  if p_from < 1940 or p_to > extract(year from current_date)::integer or p_from > p_to then
    perform private.fail('years_invalid');
  end if;
end $$;

create function private.check_institution(p_id integer, p_type public.institution_type) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_id is null or not exists (select 1 from public.institutions i where i.id = p_id and i.type = p_type) then
    perform private.fail('institution_invalid');
  end if;
end $$;

create function private.check_names(p_first text, p_last text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_first is null or char_length(btrim(p_first)) not between 1 and 60
     or p_last is null or char_length(btrim(p_last)) not between 1 and 60 then
    perform private.fail('name_invalid');
  end if;
end $$;

create function private.check_age(p_dob date) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_dob is null or p_dob > current_date or p_dob < date '1900-01-01' then
    perform private.fail('dob_invalid');
  end if;
  if private.age_years(p_dob) < private.cfg_int('MIN_AGE') then
    perform private.fail('under_min_age');
  end if;
end $$;

-- Grant Keys earned at a level (one-off allowance per level reached).
create function private.keys_for_level(p_level integer) returns integer
language sql stable security definer set search_path = '' as $$
  select case p_level
    when 1 then (private.cfg('KEYS_PER_LEVEL') ->> 'guest')::integer
    when 2 then (private.cfg('KEYS_PER_LEVEL') ->> 'member')::integer
    when 3 then (private.cfg('KEYS_PER_LEVEL') ->> 'insider')::integer
    else 0 end
$$;

-- Make an approved person a member: number, founding mark, verified affiliations.
create function private.activate_member(p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles%rowtype;
  n integer;
begin
  select * into p from public.profiles where id = p_uid for update;
  if p.id is null or p.status = 'active' then return; end if;
  if p.account_kind = 'real' and p.membership_number is null and p.role = 'founder' then
    n := 1;
  elsif p.account_kind = 'real' and p.membership_number is null then
    n := nextval('private.membership_number_seq');
  else
    n := p.membership_number;
  end if;
  update public.profiles set
    status = 'active',
    status_changed_at = now(),
    joined_at = coalesce(joined_at, now()),
    membership_number = n,
    is_founding_member = (n is not null and n <= private.cfg_int('FOUNDING_MEMBER_LIMIT'))
  where id = p_uid;
  update public.affiliations set verified = true where user_id = p_uid;
  update public.profile_private set keys_granted = keys_granted + private.keys_for_level(1)
  where user_id = p_uid and keys_granted = 0;
end $$;

create function private.approve_application(p_app uuid, p_source text, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.applications%rowtype;
begin
  select * into a from public.applications where id = p_app for update;
  if a.id is null or a.status <> 'pending' then return; end if;
  update public.applications
     set status = 'approved', decided_at = now(), decided_by = p_by, decision_source = p_source
   where id = p_app;
  perform private.activate_member(a.user_id);
  perform private.notify(a.user_id, 'approved', null, p_app, '{}'::jsonb,
    'You''re in', 'Your request was approved. Finish setting up your profile.');
  perform private.queue_approval_email(a.user_id);
end $$;

-- Pick who receives a request, record them and notify them. Falls back to the founder.
create function private.route_application(p_app uuid, p_named text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.applications%rowtype;
  kind public.account_kind;
  w integer := private.cfg_int('VOUCH_YEAR_WINDOW');
  needed integer := private.cfg_int('UNIVERSITY_ACCEPTANCES_REQUIRED');
  target_inst integer;
  n_recipients integer;
  nm text;
  r record;
begin
  select * into a from public.applications where id = p_app;
  kind := private.account_kind(a.user_id);
  target_inst := a.institution_id;

  if a.route = 'school' then
    insert into public.application_recipients (application_id, member_id, reason)
    select p_app, m.user_id, 'school_overlap'
    from public.affiliations m
    join public.profiles p on p.id = m.user_id
    where m.institution_id = target_inst and p.status = 'active' and p.account_kind = kind
      and p.id <> a.user_id
      and m.year_from is not null and m.year_to is not null
      and m.year_from - w <= a.year_to and m.year_to + w >= a.year_from
    on conflict do nothing;
    if not found then
      insert into public.application_recipients (application_id, member_id, reason)
      select p_app, m.user_id, 'school_all'
      from public.affiliations m join public.profiles p on p.id = m.user_id
      where m.institution_id = target_inst and p.status = 'active' and p.account_kind = kind
        and p.id <> a.user_id
      on conflict do nothing;
    end if;
  elsif a.route = 'university' then
    insert into public.application_recipients (application_id, member_id, reason)
    select p_app, m.user_id, 'university'
    from public.affiliations m join public.profiles p on p.id = m.user_id
    where m.institution_id = target_inst and p.status = 'active' and p.account_kind = kind
      and p.id <> a.user_id
    on conflict do nothing;
  end if;

  -- "Know a member? Ask them directly": quiet matching, same reply whatever happens.
  if p_named is not null then
    foreach nm in array p_named[1:private.cfg_int('ASK_MEMBER_MAX_NAMES')] loop
      if nm is not null and char_length(btrim(nm)) between 3 and 120 then
        insert into public.application_recipients (application_id, member_id, reason)
        select p_app, p.id, 'named'
        from public.profiles p
        join public.affiliations m on m.user_id = p.id and m.institution_id = target_inst
        where p.search_name = private.norm(nm) and p.status = 'active' and p.account_kind = kind
          and p.id <> a.user_id
        on conflict do nothing;
      end if;
    end loop;
  end if;

  for r in select ar.member_id from public.application_recipients ar where ar.application_id = p_app loop
    perform private.notify(r.member_id, 'vouch_request', null, p_app,
      jsonb_build_object('route', a.route),
      case when a.route = 'school' then 'A new member is asking to join'
           else 'A university applicant is asking to join' end,
      'Do you know them? Open Niché to confirm.');
  end loop;

  select count(*) into n_recipients from public.application_recipients where application_id = p_app;
  if n_recipients = 0 or (a.route = 'university' and n_recipients < needed) then
    perform private.notify(private.founder_id(), 'application_needs_founder', null, p_app,
      jsonb_build_object('route', a.route), 'An application needs you',
      'Nobody else can approve this request yet.');
  end if;
end $$;

-- Step 1 of joining: the applicant has confirmed their email with a code and now applies.
create function public.submit_application(
  p_first_name text, p_last_name text, p_date_of_birth date,
  p_route public.application_route, p_institution_id integer,
  p_year_from integer, p_year_to integer,
  p_university_id integer default null,
  p_professor_name text default null,
  p_named_members text[] default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  existing public.profiles%rowtype;
  app_id uuid;
  kind public.account_kind := 'real';
  user_email text;
begin
  if uid is null then perform private.fail('not_signed_in'); end if;
  -- Age first: nothing is stored about an under-16.
  perform private.check_age(p_date_of_birth);
  perform private.check_names(p_first_name, p_last_name);
  if p_route = 'school' then
    perform private.check_institution(p_institution_id, 'school');
    perform private.check_years(p_year_from, p_year_to);
    if p_university_id is not null then perform private.check_institution(p_university_id, 'university'); end if;
    if p_professor_name is null or char_length(btrim(p_professor_name)) not between 2 and 80 then
      perform private.fail('professor_required');
    end if;
  elsif p_route = 'university' then
    perform private.check_institution(p_institution_id, 'university');
    perform private.check_years(p_year_from, p_year_to);
  else
    perform private.fail('route_invalid');
  end if;

  select * into existing from public.profiles where id = uid for update;
  if existing.id is not null then
    if existing.status in ('active', 'suspended') then perform private.fail('already_member'); end if;
    if exists (select 1 from public.applications where user_id = uid and status = 'pending') then
      perform private.fail('application_pending');
    end if;
    if existing.status = 'rejected'
       and existing.status_changed_at > now() - make_interval(days => private.cfg_int('REAPPLY_AFTER_DAYS')) then
      perform private.fail('reapply_later');
    end if;
    update public.profiles set first_name = btrim(p_first_name), last_name = btrim(p_last_name),
      status = 'pending', status_changed_at = now() where id = uid;
    update public.profile_private set date_of_birth = p_date_of_birth, updated_at = now() where user_id = uid;
    delete from public.affiliations where user_id = uid;
  else
    select u.email into user_email from auth.users u where u.id = uid;
    select o.kind into kind from private.account_kind_overrides o where o.email = lower(user_email);
    insert into public.profiles (id, first_name, last_name, status, account_kind)
    values (uid, btrim(p_first_name), btrim(p_last_name), 'pending', coalesce(kind, 'real'));
    insert into public.profile_private (user_id, date_of_birth) values (uid, p_date_of_birth);
  end if;

  insert into public.affiliations (user_id, institution_id, year_from, year_to)
  values (uid, p_institution_id, p_year_from, p_year_to);
  if p_route = 'school' and p_university_id is not null then
    insert into public.affiliations (user_id, institution_id) values (uid, p_university_id)
    on conflict do nothing;
  end if;

  insert into public.applications (user_id, route, institution_id, year_from, year_to, university_id, professor_name)
  values (uid, p_route, p_institution_id, p_year_from, p_year_to,
          case when p_route = 'school' then p_university_id end,
          case when p_route = 'school' then btrim(p_professor_name) end)
  returning id into app_id;

  perform private.route_application(app_id, p_named_members);
  return app_id;
end $$;

-- Applicants can send their request to a named member later from the pending screen.
create function public.ask_member_directly(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.applications%rowtype; before_count integer; r record;
begin
  select * into a from public.applications where user_id = auth.uid() and status = 'pending';
  if a.id is null then perform private.fail('no_pending_application'); end if;
  select count(*) into before_count from public.application_recipients where application_id = a.id and reason = 'named';
  if before_count >= private.cfg_int('ASK_MEMBER_MAX_NAMES') then return; end if;
  if p_name is null or char_length(btrim(p_name)) not between 3 and 120 then return; end if;
  for r in
    insert into public.application_recipients (application_id, member_id, reason)
    select a.id, p.id, 'named'
    from public.profiles p
    join public.affiliations m on m.user_id = p.id and m.institution_id = a.institution_id
    where p.search_name = private.norm(p_name) and p.status = 'active'
      and p.account_kind = private.account_kind(a.user_id) and p.id <> a.user_id
    on conflict do nothing
    returning member_id
  loop
    perform private.notify(r.member_id, 'vouch_request', null, a.id, jsonb_build_object('route', a.route),
      'Someone asked you to vouch for them', 'Do you know them? Open Niché to confirm.');
  end loop;
end $$;

create function public.withdraw_application() returns void
language sql security definer set search_path = '' as $$
  update public.applications set status = 'withdrawn', decided_at = now()
  where user_id = auth.uid() and status = 'pending';
$$;

-- Vouch cards for the current member (the applicant's name, photo, school, years, professor).
create function public.list_vouch_requests()
returns table (
  application_id uuid, route public.application_route, applicant_id uuid,
  first_name text, last_name text, photo_path text,
  institution_name text, year_from smallint, year_to smallint,
  university_name text, professor_name text, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select a.id, a.route, a.user_id, p.first_name, p.last_name, p.photo_path,
         i.name, a.year_from, a.year_to, u.name, a.professor_name, a.created_at
  from public.application_recipients ar
  join public.applications a on a.id = ar.application_id and a.status = 'pending'
  join public.profiles p on p.id = a.user_id
  left join public.institutions i on i.id = a.institution_id
  left join public.institutions u on u.id = a.university_id
  where ar.member_id = auth.uid()
    and private.is_active(auth.uid())
    and not exists (select 1 from public.vouches v where v.application_id = a.id and v.member_id = auth.uid())
  order by a.created_at
$$;

-- "Confirm" (vouch / accept) or "I don't know them" (decline). Declines are never revealed.
create function public.respond_to_application(p_application_id uuid, p_decision public.vouch_decision) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  a public.applications%rowtype;
  accepted integer;
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  select * into a from public.applications where id = p_application_id for update;
  if a.id is null or a.status <> 'pending'
     or not exists (select 1 from public.application_recipients
                    where application_id = a.id and member_id = uid) then
    perform private.fail('not_found');
  end if;
  insert into public.vouches (application_id, member_id, decision) values (a.id, uid, p_decision)
  on conflict (application_id, member_id) do nothing;

  if p_decision = 'vouch' then
    if a.route = 'school' then
      perform private.approve_application(a.id, 'vouch', uid);
      return 'approved';
    elsif a.route = 'university' then
      select count(*) into accepted from public.vouches
      where application_id = a.id and decision = 'vouch';
      if accepted >= private.cfg_int('UNIVERSITY_ACCEPTANCES_REQUIRED') then
        perform private.approve_application(a.id, 'acceptances', uid);
        return 'approved';
      end if;
    end if;
  end if;
  return 'recorded';
end $$;

-- ---------------------------------------------------------------------------
-- Keys
-- ---------------------------------------------------------------------------
create function private.keys_remaining(p_uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when private.is_founder(p_uid) then 999
    else greatest(0, coalesce((select pp.keys_granted from public.profile_private pp where pp.user_id = p_uid), 0)
       - (select count(*)::integer from public.invite_keys k
            where k.issued_by = p_uid and k.cancelled_at is null
              and (k.redeemed_at is not null or k.expires_at >= now())))
  end
$$;

create function public.my_keys_remaining() returns integer
language sql stable security definer set search_path = '' as $$
  select case when private.is_active(auth.uid()) then private.keys_remaining(auth.uid()) else 0 end
$$;

create function private.new_key_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  out text := '';
begin
  for i in 0..7 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return out;
end $$;

create function public.create_key()
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); k public.invite_keys%rowtype;
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  if private.keys_remaining(uid) < 1 then perform private.fail('no_keys_left'); end if;
  loop
    begin
      insert into public.invite_keys (code, issued_by, expires_at)
      values (private.new_key_code(), uid, now() + make_interval(days => private.cfg_int('KEY_VALID_DAYS')))
      returning * into k;
      exit;
    exception when unique_violation then
      -- try another code
    end;
  end loop;
  return query select k.id, k.code, k.expires_at;
end $$;

create function public.cancel_key(p_key_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.invite_keys set cancelled_at = now()
  where id = p_key_id and issued_by = auth.uid() and redeemed_at is null and cancelled_at is null;
$$;

-- "I was sent a Key": skips the request; the holder still gives name, date of birth and school/university.
create function public.redeem_key(
  p_code text, p_first_name text, p_last_name text, p_date_of_birth date,
  p_school_id integer default null, p_school_year_from integer default null, p_school_year_to integer default null,
  p_university_id integer default null, p_university_year_from integer default null, p_university_year_to integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  existing public.profiles%rowtype;
  k public.invite_keys%rowtype;
  app_id uuid;
  issuer_kind public.account_kind;
begin
  if uid is null then perform private.fail('not_signed_in'); end if;
  -- Someone who was turned down waits the same REAPPLY_AFTER_DAYS before a Key can let them in.
  if exists (select 1 from public.profiles p where p.id = uid and p.status = 'rejected'
             and p.status_changed_at > now() - make_interval(days => private.cfg_int('REAPPLY_AFTER_DAYS'))) then
    perform private.fail('reapply_later');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('key_attempts:' || uid::text, 0));
  if (select count(*) from private.key_attempts where user_id = uid and attempted_at > now() - interval '1 hour') >= 10 then
    perform private.fail('too_many_attempts');
  end if;
  insert into private.key_attempts (user_id) values (uid);

  perform private.check_age(p_date_of_birth);
  perform private.check_names(p_first_name, p_last_name);
  if p_school_id is null and p_university_id is null then perform private.fail('institution_required'); end if;
  if p_school_id is not null then
    perform private.check_institution(p_school_id, 'school');
    perform private.check_years(p_school_year_from, p_school_year_to);
  end if;
  if p_university_id is not null then
    perform private.check_institution(p_university_id, 'university');
    perform private.check_years(p_university_year_from, p_university_year_to);
  end if;

  select * into k from public.invite_keys
  where code = upper(btrim(p_code)) for update;
  if k.id is null or k.redeemed_at is not null or k.cancelled_at is not null or k.expires_at < now()
     or not private.is_active(k.issued_by) then
    -- Returning (not raising) keeps the attempt recorded above, so the 10-an-hour limit really counts
    -- wrong guesses. The app shows "key_invalid" when it gets no application back.
    return null;
  end if;
  issuer_kind := private.account_kind(k.issued_by);

  select * into existing from public.profiles where id = uid for update;
  if existing.id is not null then
    if existing.status in ('active', 'suspended') then perform private.fail('already_member'); end if;
    update public.applications set status = 'withdrawn', decided_at = now()
    where user_id = uid and status = 'pending';
    update public.profiles set first_name = btrim(p_first_name), last_name = btrim(p_last_name),
      account_kind = issuer_kind where id = uid;
    update public.profile_private set date_of_birth = p_date_of_birth where user_id = uid;
    delete from public.affiliations where user_id = uid;
  else
    insert into public.profiles (id, first_name, last_name, status, account_kind)
    values (uid, btrim(p_first_name), btrim(p_last_name), 'pending', issuer_kind);
    insert into public.profile_private (user_id, date_of_birth) values (uid, p_date_of_birth);
  end if;

  if p_school_id is not null then
    insert into public.affiliations (user_id, institution_id, year_from, year_to)
    values (uid, p_school_id, p_school_year_from, p_school_year_to);
  end if;
  if p_university_id is not null then
    insert into public.affiliations (user_id, institution_id, year_from, year_to)
    values (uid, p_university_id, p_university_year_from, p_university_year_to);
  end if;

  insert into public.applications (user_id, route, institution_id, year_from, year_to, key_id)
  values (uid, 'key', coalesce(p_school_id, p_university_id),
          case when p_school_id is not null then p_school_year_from else p_university_year_from end,
          case when p_school_id is not null then p_school_year_to else p_university_year_to end,
          k.id)
  returning id into app_id;

  update public.invite_keys set redeemed_by = uid, redeemed_at = now() where id = k.id;
  perform private.approve_application(app_id, 'key', k.issued_by);
  perform private.notify(k.issued_by, 'key_redeemed', uid, app_id, '{}'::jsonb, null, null);
  return app_id;
end $$;

-- ---------------------------------------------------------------------------
-- Founder bootstrap (service role only, run once by scripts/create-founder.ts)
-- ---------------------------------------------------------------------------
create function public.bootstrap_founder(p_user_id uuid, p_first_name text, p_last_name text, p_date_of_birth date)
returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if exists (select 1 from public.profiles where role = 'founder') then
    perform private.fail('founder_exists');
  end if;
  perform private.check_names(p_first_name, p_last_name);
  insert into public.profiles (id, first_name, last_name, status, role, account_kind)
  values (p_user_id, btrim(p_first_name), btrim(p_last_name), 'pending', 'founder', 'real');
  insert into public.profile_private (user_id, date_of_birth) values (p_user_id, p_date_of_birth);
  perform private.activate_member(p_user_id);
  select membership_number into n from public.profiles where id = p_user_id;
  return n;
end $$;
