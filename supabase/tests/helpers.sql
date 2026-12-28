-- Test helpers, created inside each test's transaction and rolled back with it.
create extension if not exists pgtap with schema extensions;
create schema if not exists tests;
grant usage on schema tests to authenticated, anon, service_role;

-- Every test file starts from an empty app, whatever is in the local database (for example after
-- `npm run seed:local`). This runs inside the test's transaction, so the local data comes back afterwards.
truncate auth.users, public.places, public.weekly_plans, public.destinations, public.wish_items,
  public.invite_keys, public.reports, public.notifications,
  private.key_attempts, private.push_outbox, private.push_tokens, private.scheduled_sends,
  private.storage_deletions, private.account_deletions, private.audit_log, private.midnight_deletion_log,
  private.account_kind_overrides
  cascade;

-- A person with a login and (unless status is null) a profile in the given state.
create function tests.create_user(
  p_first text, p_last text default 'Test',
  p_status public.member_status default 'active',
  p_kind public.account_kind default 'real',
  p_role public.member_role default 'member',
  p_dob date default date '1995-05-05'
) returns uuid language plpgsql as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at, created_at, updated_at)
  values (uid, lower(p_first || '.' || p_last || '.' || substr(uid::text, 1, 6) || '@example.test'),
          'authenticated', 'authenticated', now(), now(), now());
  if p_status is null then return uid; end if;
  insert into public.profiles (id, first_name, last_name, status, account_kind, role)
  values (uid, p_first, p_last, 'pending', p_kind, p_role);
  insert into public.profile_private (user_id, date_of_birth) values (uid, p_dob);
  if p_status = 'active' then
    perform private.activate_member(uid);
  elsif p_status <> 'pending' then
    update public.profiles set status = p_status where id = uid;
  end if;
  return uid;
end $$;

create function tests.founder() returns uuid language plpgsql as $$
declare uid uuid;
begin
  select id into uid from public.profiles where role = 'founder';
  if uid is null then uid := tests.create_user('Founder', 'Niche', 'active', 'real', 'founder'); end if;
  return uid;
end $$;

-- Become this user for the following statements (as the app would, through the API).
create function tests.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aud', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.act_as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', 'anon', true);
end $$;

create function tests.befriend(a uuid, b uuid) returns void language sql as $$
  insert into public.friendships (user_a, user_b, status, requested_by, accepted_at)
  values (least(a, b), greatest(a, b), 'accepted', a, now())
  on conflict (user_a, user_b) do update set status = 'accepted', accepted_at = now();
$$;

create function tests.share_location(p_uid uuid, p_on boolean default true) returns void language sql as $$
  update public.profile_private set location_sharing = case when p_on then 'friends'::public.location_sharing
    else 'off'::public.location_sharing end where user_id = p_uid;
$$;

create function tests.city(p_name text) returns integer language sql as $$
  select id from public.cities where name = p_name order by population desc nulls last limit 1;
$$;

create function tests.put_in_city(p_uid uuid, p_city text) returns void language sql as $$
  insert into public.member_locations (user_id, city_id) values (p_uid, tests.city(p_city))
  on conflict (user_id) do update set city_id = excluded.city_id;
$$;

create function tests.school(p_name text) returns integer language sql as $$
  select id from public.institutions where name = p_name and type = 'school';
$$;
create function tests.any_school(n integer default 1) returns integer language sql as $$
  select id from public.institutions where type = 'school' order by id offset n - 1 limit 1;
$$;
create function tests.any_university(n integer default 1) returns integer language sql as $$
  select id from public.institutions where type = 'university' order by id offset n - 1 limit 1;
$$;

create function tests.attend(p_uid uuid, p_inst integer, p_from integer default 2008, p_to integer default 2013)
returns void language sql as $$
  insert into public.affiliations (user_id, institution_id, year_from, year_to, verified)
  values (p_uid, p_inst, p_from, p_to, true) on conflict do nothing;
$$;

-- A file in Storage owned by the user (metadata row only; enough for the access rules).
create function tests.upload(p_bucket text, p_uid uuid, p_file text) returns text language plpgsql as $$
declare path text := p_uid::text || '/' || p_file;
begin
  insert into storage.objects (bucket_id, name, owner_id, owner) values (p_bucket, path, p_uid::text, p_uid);
  return path;
end $$;

create function tests.place(p_name text, p_city text, p_lat double precision, p_lng double precision,
                            p_points integer default 10, p_kind public.place_kind default 'restaurant')
returns uuid language sql as $$
  insert into public.places (name, city_id, kind, lat, lng, points_value)
  values (p_name, tests.city(p_city), p_kind, p_lat, p_lng, p_points) returning id;
$$;

-- Count rows of a table the current role can see.
create function tests.visible(p_table regclass) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from %s', p_table) into n;
  return n;
end $$;

grant execute on all functions in schema tests to authenticated, anon;

-- Named ids shared between statements of a test file.
create table tests.ids (k text primary key, v uuid not null);
grant select, insert, update on tests.ids to authenticated, anon, service_role;
create function tests.set_id(p_k text, p_v uuid) returns uuid language sql as $$
  insert into tests.ids (k, v) values (p_k, p_v) on conflict (k) do update set v = excluded.v returning v;
$$;
create function tests.id(p_k text) returns uuid language sql stable as $$
  select v from tests.ids where k = p_k;
$$;
grant execute on function tests.set_id(text, uuid), tests.id(text) to authenticated, anon;

-- Go back to the test's own (all-powerful) role.
create function tests.as_admin() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
grant execute on function tests.as_admin() to authenticated, anon;

create function tests.key_code(p_id uuid) returns text language sql stable security definer as $$
  select code from public.invite_keys where id = p_id;
$$;
grant execute on function tests.key_code(uuid) to authenticated;
