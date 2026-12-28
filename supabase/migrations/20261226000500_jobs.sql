-- Niché V1 — timed jobs: push delivery, the Thursday plan, the midnight reminder,
-- After Midnight expiry, storage clean-up, account deletion.

-- ---------------------------------------------------------------------------
-- Secrets (set in the hosted project's Vault; absent locally):
--   expo_access_token  Expo "enhanced push security" token
--   project_url        e.g. https://<ref>.supabase.co
--   cron_secret        random string shared with the storage-janitor function
-- ---------------------------------------------------------------------------
create function private.secret(p_name text) returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = p_name limit 1
$$;

-- ---------------------------------------------------------------------------
-- Delivery of pushes (Expo) and emails (Resend). A row counts as sent only once the service has
-- answered with success; a failure or no answer within 15 minutes puts it back for another try
-- (up to 5). Requests go out through pg_net, which records each answer in net._http_response.
-- ---------------------------------------------------------------------------
create table private.http_sends (
  request_id bigint primary key,             -- pg_net request id
  kind text not null check (kind in ('push', 'email')),
  row_ids bigint[] not null,                 -- outbox rows carried by this request
  tokens text[] not null default '{}',       -- push only: the phone of each message, in order
  created_at timestamptz not null default now()
);

create function private.release_send(p_kind text, p_ids bigint[]) returns void
language sql security definer set search_path = '' as $$
  update private.push_outbox set claimed_at = null where p_kind = 'push' and id = any (p_ids);
  update private.email_outbox set claimed_at = null where p_kind = 'email' and id = any (p_ids);
$$;

create function private.check_http_sends() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  tickets jsonb;
  n integer := 0;
begin
  for r in
    select s.*, h.status_code, h.content, h.timed_out
    from private.http_sends s join net._http_response h on h.id = s.request_id
    for update of s skip locked
  loop
    if r.status_code between 200 and 299 and not coalesce(r.timed_out, false) then
      if r.kind = 'push' then
        update private.push_outbox set sent_at = now(), claimed_at = null where id = any (r.row_ids);
        -- Expo answers with one ticket per message, in order: forget phones that are no longer registered.
        begin
          tickets := r.content::jsonb -> 'data';
        exception when others then
          tickets := null;
        end;
        if jsonb_typeof(tickets) = 'array' then
          delete from private.push_tokens t
          using jsonb_array_elements(tickets) with ordinality as e(ticket, ord)
          where e.ticket ->> 'status' = 'error'
            and e.ticket -> 'details' ->> 'error' = 'DeviceNotRegistered'
            and t.token = r.tokens[e.ord];
        end if;
      else
        update private.email_outbox set sent_at = now(), claimed_at = null where id = any (r.row_ids);
      end if;
    else
      perform private.release_send(r.kind, r.row_ids);
      -- One bad phone can make Expo refuse a whole request: retry each push on its own, so it only
      -- holds up itself.
      if r.kind = 'push' and cardinality(r.row_ids) > 1 then
        update private.push_outbox set solo = true where id = any (r.row_ids);
      end if;
      if r.kind = 'push' then
        update private.push_outbox set last_error = left(coalesce(r.status_code::text, 'no answer') || ' ' || coalesce(r.content, ''), 300)
        where id = any (r.row_ids);
      end if;
    end if;
    delete from private.http_sends where request_id = r.request_id;
    n := n + 1;
  end loop;
  -- No answer at all after 15 minutes: try again.
  for r in
    select s.* from private.http_sends s
    where s.created_at < now() - interval '15 minutes'
      and not exists (select 1 from net._http_response h where h.id = s.request_id)
    for update of s skip locked
  loop
    perform private.release_send(r.kind, r.row_ids);
    delete from private.http_sends where request_id = r.request_id;
  end loop;
  return n;
end $$;

-- One request to Expo: at most 100 messages.
create function private.post_pushes(p_messages jsonb, p_tokens text[], p_ids bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  headers jsonb := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json');
  access text := private.secret('expo_access_token');
  rid bigint;
begin
  if access is not null then headers := headers || jsonb_build_object('Authorization', 'Bearer ' || access); end if;
  rid := net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := p_messages,
                       headers := headers, timeout_milliseconds := 10000);
  insert into private.http_sends (request_id, kind, row_ids, tokens) values (rid, 'push', p_ids, p_tokens);
  update private.push_outbox set claimed_at = now(), attempts = attempts + 1 where id = any (p_ids);
end $$;

-- Send queued pushes: every phone of each member, grouped into requests of at most 100 messages.
create function private.send_pending_pushes() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  o record;
  msgs jsonb := '[]'::jsonb;
  toks text[] := '{}';
  ids bigint[] := '{}';
  sent integer := 0;
begin
  if not private.cfg_bool('PUSH_ENABLED') then return 0; end if;
  for o in
    select q.id, q.title, q.body, q.data, q.solo,
           coalesce((select array_agg(t.token order by t.token) from private.push_tokens t where t.user_id = q.user_id), '{}') as phones
    from private.push_outbox q
    where q.sent_at is null and q.claimed_at is null and q.attempts < 5
    order by q.created_at
    limit 500
    for update of q skip locked
  loop
    if cardinality(o.phones) = 0 then
      update private.push_outbox set sent_at = now() where id = o.id;   -- no phone any more: nothing to send
      continue;
    end if;
    if cardinality(ids) > 0 and (o.solo or cardinality(toks) + cardinality(o.phones) > 100) then
      perform private.post_pushes(msgs, toks, ids);
      msgs := '[]'::jsonb; toks := '{}'; ids := '{}';
    end if;
    msgs := msgs || (select jsonb_agg(jsonb_build_object('to', p.token, 'title', o.title, 'body', o.body,
                                                         'data', o.data, 'sound', 'default') order by p.ord)
                     from unnest(o.phones) with ordinality as p(token, ord));
    toks := toks || o.phones;
    ids := ids || o.id;
    sent := sent + 1;
    if o.solo then
      perform private.post_pushes(msgs, toks, ids);
      msgs := '[]'::jsonb; toks := '{}'; ids := '{}';
    end if;
  end loop;
  if cardinality(ids) > 0 then perform private.post_pushes(msgs, toks, ids); end if;
  return sent;
end $$;

-- Send queued emails through Resend, once its key is stored (until then they wait, for up to 3 days).
create function private.send_pending_emails() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  api_key text := private.secret('resend_api_key');
  e record;
  rid bigint;
  n integer := 0;
begin
  if api_key is null then return 0; end if;
  for e in
    select * from private.email_outbox
    where sent_at is null and claimed_at is null and attempts < 5 and created_at > now() - interval '3 days'
    order by created_at limit 50
    for update skip locked
  loop
    rid := net.http_post(
      url := 'https://api.resend.com/emails',
      body := jsonb_build_object('from', private.cfg_text('EMAIL_FROM'), 'to', jsonb_build_array(e.to_email),
                                 'subject', e.subject, 'html', e.html, 'text', e.text_body),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || api_key),
      timeout_milliseconds := 10000);
    insert into private.http_sends (request_id, kind, row_ids) values (rid, 'email', array[e.id]);
    update private.email_outbox set claimed_at = now(), attempts = attempts + 1 where id = e.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Each timed push goes once per member, kind and local date.
create table private.scheduled_sends (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  local_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, local_date)
);

-- Thursday 09:00 in each plan city's own time zone (or at once if published later that week).
create function private.enqueue_weekly_plan_pushes(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  wp record;
  m record;
  n integer := 0;
  send_time time := private.cfg_text('THURSDAY_PLAN_LOCAL_TIME')::time;
begin
  for wp in
    select w.*, c.tz, c.name as city_name, r.name as restaurant_name, k.name as club_name
    from public.weekly_plans w
    join public.cities c on c.id = w.city_id
    join public.places r on r.id = w.restaurant_place_id
    join public.places k on k.id = w.club_place_id
    where w.published_at is not null and w.published_at <= p_now and w.push_sent_at is null
      and (p_now at time zone c.tz) >= (w.week_start + 3 + send_time)
      and (p_now at time zone c.tz) < (w.week_start + 7)
    for update of w skip locked
  loop
    for m in
      select p.id from public.member_locations ml
      join public.profiles p on p.id = ml.user_id and p.status = 'active'
      where ml.city_id = wp.city_id
    loop
      perform private.notify(m.id, 'weekly_plan', null, wp.id,
        jsonb_build_object('city_name', wp.city_name),
        'This week''s plan for ' || wp.city_name,
        wp.dinner_label || ': ' || wp.restaurant_name || '. ' || wp.club_label || ': ' || wp.club_name || '.');
      n := n + 1;
    end loop;
    update public.weekly_plans set push_sent_at = p_now where id = wp.id;
  end loop;
  return n;
end $$;

-- 00:00 in the time zone the member's phone last reported (falling back to their city's).
create function private.enqueue_midnight_reminders(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  m record;
  n integer := 0;
  send_time time := private.cfg_text('MIDNIGHT_REMINDER_LOCAL_TIME')::time;
  window_minutes integer := private.cfg_int('SEND_WINDOW_MINUTES');
begin
  for m in
    select p.id, coalesce(pp.tz, c.tz) as tz
    from public.profiles p
    join public.profile_private pp on pp.user_id = p.id
    left join public.member_locations ml on ml.user_id = p.id
    left join public.cities c on c.id = ml.city_id
    where p.status = 'active' and coalesce(pp.tz, c.tz) is not null
      and coalesce((pp.notify ->> 'midnight_reminder')::boolean, true)
  loop
    if ((p_now at time zone m.tz)::time >= send_time
        and (p_now at time zone m.tz)::time < send_time + make_interval(mins => window_minutes)) then
      insert into private.scheduled_sends (user_id, kind, local_date)
      values (m.id, 'midnight_reminder', (p_now at time zone m.tz)::date)
      on conflict do nothing;
      if found then
        perform private.notify(m.id, 'midnight_reminder', null, null, '{}'::jsonb,
          'After Midnight', 'After Midnight is open. Out tonight?');
        n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $$;

-- Ask the storage-janitor function to delete queued files (needs the hosted project's secrets).
create function private.kick_storage_janitor() returns void
language plpgsql security definer set search_path = '' as $$
declare url text := private.secret('project_url'); secret text := private.secret('cron_secret');
begin
  if url is null or secret is null then return; end if;
  if not exists (select 1 from private.storage_deletions where done_at is null and attempts < 10) then return; end if;
  perform net.http_post(
    url := url || '/functions/v1/storage-janitor',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    timeout_milliseconds := 30000);
end $$;

-- Runs every minute.
create function private.minute_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.expire_midnight_posts();
  perform private.enqueue_weekly_plan_pushes(now());
  perform private.enqueue_midnight_reminders(now());
  perform private.refresh_wish_results(now());
  perform private.check_http_sends();
  perform private.send_pending_pushes();
  perform private.send_pending_emails();
  perform private.kick_storage_janitor();
end $$;

-- Daily housekeeping and the After Midnight audit.
create table private.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  target text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create function private.daily_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare stray integer;
begin
  delete from public.notifications
   where created_at < now() - make_interval(days => private.cfg_int('NOTIFICATION_RETENTION_DAYS'));
  delete from private.scheduled_sends where created_at < now() - interval '14 days';
  delete from private.key_attempts where attempted_at < now() - interval '1 day';
  delete from private.push_outbox where sent_at < now() - interval '7 days' or created_at < now() - interval '14 days';
  delete from private.email_outbox where sent_at < now() - interval '7 days' or created_at < now() - interval '14 days';
  delete from private.storage_deletions where done_at < now() - interval '30 days';
  -- Sign-ins that never became an application (for example an under-16 who was refused).
  delete from auth.users u
   where u.created_at < now() - interval '1 day'
     and not exists (select 1 from public.profiles p where p.id = u.id);
  -- Audit: any After Midnight file without a live post is queued for deletion again.
  with stray_files as (
    insert into private.storage_deletions (bucket, path, reason)
    select o.bucket_id, o.name, 'audit'
    from storage.objects o
    where o.bucket_id = 'midnight'
      and o.created_at < now() - make_interval(mins => private.cfg_int('MIDNIGHT_LIFETIME_MINUTES') + 10)
      and not exists (select 1 from public.midnight_posts m where m.media_path = o.name or m.thumb_path = o.name)
    on conflict (bucket, path) do update set done_at = null, attempts = 0
    returning 1)
  select count(*) into stray from stray_files;
  if stray > 0 then
    insert into private.audit_log (action, details) values ('midnight_audit_requeued', jsonb_build_object('files', stray));
  end if;
end $$;

-- Called by the storage-janitor function (service role): what to delete, and marking it done.
create function public.service_claim_storage_deletions(p_limit integer default 100)
returns table (id bigint, bucket text, path text)
language sql security definer set search_path = '' as $$
  update private.storage_deletions d set attempts = d.attempts + 1
  where d.id in (select x.id from private.storage_deletions x
                 where x.done_at is null and x.attempts < 10
                 order by x.created_at limit least(coalesce(p_limit, 100), 500)
                 for update skip locked)
  returning d.id, d.bucket, d.path
$$;

create function public.service_complete_storage_deletions(p_ids bigint[], p_error text default null) returns void
language sql security definer set search_path = '' as $$
  update private.storage_deletions
     set done_at = case when p_error is null then now() else null end,
         last_error = p_error
   where id = any (p_ids);
$$;

-- ---------------------------------------------------------------------------
-- Account deletion (Apple 5.1.1(v)). The delete-account function deletes the member's
-- files through the Storage API first, then calls this, then deletes the login.
-- ---------------------------------------------------------------------------
create table private.account_deletions (
  user_id uuid primary key,
  membership_number integer,
  was_founding_member boolean,
  status_at_deletion public.member_status,
  deleted_at timestamptz not null default now()
);

create function public.service_delete_account_data(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles%rowtype; files integer;
begin
  select * into p from public.profiles where id = p_user_id;
  if p.id is null then
    return jsonb_build_object('deleted', false, 'reason', 'no_profile');
  end if;
  if p.role = 'founder' then perform private.fail('founder_cannot_delete'); end if;

  insert into private.account_deletions (user_id, membership_number, was_founding_member, status_at_deletion)
  values (p.id, p.membership_number, p.is_founding_member, p.status)
  on conflict (user_id) do nothing;

  -- Every file in the member's folders, in every bucket (the function deletes them; this is the safety net).
  insert into private.storage_deletions (bucket, path, reason)
  select o.bucket_id, o.name, 'account_deleted' from storage.objects o
  where o.bucket_id in ('avatars', 'posts', 'midnight', 'wish') and o.name like p.id::text || '/%'
  on conflict (bucket, path) do update set done_at = null, attempts = 0;
  get diagnostics files = row_count;

  -- Unused Keys stop working. Vouches they gave stay on record without their name (FK set null).
  update public.invite_keys set cancelled_at = now()
   where issued_by = p.id and redeemed_at is null and cancelled_at is null;
  insert into private.midnight_deletion_log (post_id, author_id, created_at, expires_at, reason)
  select m.id, m.author_id, m.created_at, m.expires_at, 'account_deleted'
  from public.midnight_posts m where m.author_id = p.id
  on conflict (post_id) do nothing;

  delete from public.profiles where id = p.id;  -- cascades to every table holding their data
  insert into private.audit_log (action, target, details)
  values ('account_deleted', p.id::text, jsonb_build_object('files_queued', files));
  return jsonb_build_object('deleted', true, 'files_queued', files);
end $$;

-- ---------------------------------------------------------------------------
-- Schedules
-- ---------------------------------------------------------------------------
select cron.schedule('niche-minute-tick', '* * * * *', 'select private.minute_tick()');
select cron.schedule('niche-daily-tick', '17 3 * * *', 'select private.daily_tick()');
