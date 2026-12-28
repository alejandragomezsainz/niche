-- Niché V1 — check-ins, points and levels, the map, and The Weekend.

-- Great-circle distance in metres.
create function private.distance_m(lat1 double precision, lng1 double precision,
                                   lat2 double precision, lng2 double precision)
returns double precision
language sql immutable parallel safe set search_path = '' as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

create function private.level_for_points(p_points integer) returns smallint
language sql stable security definer set search_path = '' as $$
  select case
    when p_points >= (private.cfg('LEVELS') ->> 'INSIDER_THRESHOLD')::integer then 3
    when p_points >= (private.cfg('LEVELS') ->> 'MEMBER_THRESHOLD')::integer then 2
    else 1 end::smallint
$$;

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  created_at timestamptz not null default now(),
  local_date date not null,
  distance_m integer not null,
  sharing_at_time boolean not null,
  points_awarded integer not null default 0,
  reversed_at timestamptz,
  unique (user_id, place_id, local_date)
);
create index check_ins_place_idx on public.check_ins (place_id, created_at desc);
create index check_ins_user_idx on public.check_ins (user_id, created_at desc);
alter table public.check_ins enable row level security;
-- Rule 2: your own, or a friend's made while sharing was on and only while it is still on.
create policy check_ins_read on public.check_ins for select to authenticated
  using ((user_id = (select auth.uid()) and private.is_active((select auth.uid())))
         or (sharing_at_time and private.can_see_location((select auth.uid()), user_id)));

create table public.points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta integer not null,
  reason text not null,
  check_in_id uuid references public.check_ins (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.points_ledger enable row level security;
create policy points_ledger_read_own on public.points_ledger for select to authenticated
  using (user_id = (select auth.uid()) and private.is_active((select auth.uid())));

-- Rule 8: the server validates distance, accuracy, the "mocked" flag, impossible travel and
-- one check-in per place per local day; awards points and levels atomically.
create function public.check_in(
  p_place_id uuid, p_lat double precision, p_lng double precision,
  p_accuracy_m double precision, p_is_mocked boolean default false
) returns table (points_awarded integer, level smallint, level_up boolean, distance_m integer)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pl public.places%rowtype;
  city public.cities%rowtype;
  radius integer;
  dist double precision;
  last_ci record;
  new_points integer;
  old_level smallint;
  new_level smallint;
  ci_id uuid;
  sharing boolean;
  exempt boolean := false;
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  select * into pl from public.places where id = p_place_id and active;
  if pl.id is null or (pl.review_only and private.account_kind(uid) <> 'review' and not private.is_founder(uid)) then
    perform private.fail('place_invalid');
  end if;
  select * into city from public.cities where id = pl.city_id;
  radius := coalesce(pl.radius_m, private.cfg_int('CHECKIN_RADIUS_M'));

  -- Apple's reviewers cannot travel to a venue: an optional, founder-approved exception
  -- for the review account at review-only places. Off unless switched on in the config.
  exempt := pl.review_only and private.account_kind(uid) = 'review'
            and private.cfg_bool('REVIEW_CHECKIN_EXCEPTION');

  if not exempt then
    if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
      perform private.fail('location_invalid');
    end if;
    if coalesce(p_is_mocked, false) then perform private.fail('location_untrusted'); end if;
    if p_accuracy_m is null or p_accuracy_m > radius then perform private.fail('location_inaccurate'); end if;
    dist := private.distance_m(p_lat, p_lng, pl.lat, pl.lng);
    if dist > radius then perform private.fail('too_far'); end if;
    -- Impossible travel: two places far apart within a few minutes.
    select c.created_at, p2.lat, p2.lng into last_ci
    from public.check_ins c join public.places p2 on p2.id = c.place_id
    where c.user_id = uid and c.place_id <> pl.id and c.created_at > now() - interval '10 minutes'
    order by c.created_at desc limit 1;
    if last_ci.created_at is not null
       and private.distance_m(last_ci.lat, last_ci.lng, pl.lat, pl.lng) > 30000 then
      perform private.fail('location_untrusted');
    end if;
  else
    dist := 0;
  end if;

  select pp.location_sharing = 'friends' into sharing from public.profile_private pp where pp.user_id = uid;
  begin
    insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time, points_awarded)
    values (uid, pl.id, (now() at time zone city.tz)::date, round(dist)::integer, coalesce(sharing, false), pl.points_value)
    returning id into ci_id;
  exception when unique_violation then
    perform private.fail('already_checked_in_today');
  end;

  update public.profile_private set points = points + pl.points_value, updated_at = now()
  where user_id = uid returning points into new_points;
  insert into public.points_ledger (user_id, delta, reason, check_in_id) values (uid, pl.points_value, 'check_in', ci_id);

  select p.level into old_level from public.profiles p where p.id = uid for update;
  -- Levels never go down through check-ins.
  new_level := greatest(old_level, private.level_for_points(new_points));
  if new_level > old_level then
    update public.profiles set level = new_level where id = uid;
    update public.profile_private set keys_granted = keys_granted
      + (select coalesce(sum(private.keys_for_level(l)), 0)::integer from generate_series(old_level + 1, new_level) l)
    where user_id = uid;
  end if;

  perform private.notify(uid, 'points', uid, pl.id,
    jsonb_build_object('points', pl.points_value, 'place_name', pl.name),
    'Points earned', 'You earned ' || pl.points_value || ' points at ' || pl.name || '.');
  if new_level > old_level then
    perform private.notify(uid, 'level_up', uid, null, jsonb_build_object('level', new_level),
      'New level', 'You are now ' || case new_level when 2 then 'a Member' else 'an Insider' end || '.');
  end if;

  return query select pl.points_value, new_level, new_level > old_level, round(dist)::integer;
end $$;

-- Own progress (profiles show the level; only you see your points).
create function public.my_progress()
returns table (points integer, level smallint, next_level_at integer, keys_remaining integer, places_count integer)
language sql stable security definer set search_path = '' as $$
  select pp.points, p.level,
    case p.level
      when 1 then (private.cfg('LEVELS') ->> 'MEMBER_THRESHOLD')::integer
      when 2 then (private.cfg('LEVELS') ->> 'INSIDER_THRESHOLD')::integer
      else null end,
    private.keys_remaining(p.id),
    (select count(distinct c.place_id)::integer from public.check_ins c where c.user_id = p.id and c.reversed_at is null)
  from public.profiles p join public.profile_private pp on pp.user_id = p.id
  where p.id = auth.uid() and p.status = 'active'
$$;

-- Map pins: cities of friends who share their location (city level only), with names.
create function public.friend_cities()
returns table (city_id integer, city_name text, country text, lat double precision, lng double precision,
               friends jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.country, c.lat, c.lng,
    jsonb_agg(jsonb_build_object('id', p.id, 'first_name', p.first_name, 'last_name', p.last_name,
                                 'photo_path', p.photo_path, 'since', ml.updated_at) order by ml.updated_at desc)
  from public.friendships f
  join public.profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  join public.member_locations ml on ml.user_id = p.id
  join public.cities c on c.id = ml.city_id
  where f.status = 'accepted' and auth.uid() in (f.user_a, f.user_b)
    and private.can_see_location(auth.uid(), p.id)
  group by c.id
  order by count(*) desc, c.name
$$;

-- "Most visited this week": distinct people (never you) who checked in with sharing on and still share,
-- over the last MOST_VISITED_DAYS local days. A place is listed only once MOST_VISITED_MIN_PEOPLE strangers
-- have been: people you cannot see and were not friends with recently (unfriending people you know were
-- there cannot single out a stranger). Blocks never change the numbers. friend_count = your friends there.
create function public.most_visited()
returns table (place_id uuid, name text, kind public.place_kind, city_name text, points_value integer,
               visit_count integer, friend_count integer)
language sql stable security definer set search_path = '' as $$
  with people as (
    select distinct c.place_id, c.user_id
    from public.check_ins c
    where c.local_date > current_date - private.cfg_int('MOST_VISITED_DAYS')
      and c.reversed_at is null and c.sharing_at_time
      and c.user_id <> auth.uid() and private.is_active(c.user_id)
      and private.location_sharing_on(c.user_id)
      and private.same_cohort(auth.uid(), c.user_id)
  )
  select pl.id, pl.name, pl.kind, ci.name, pl.points_value,
    count(*)::integer,
    (count(*) filter (where private.can_see_location(auth.uid(), r.user_id)))::integer
  from people r
  join public.places pl on pl.id = r.place_id and pl.active and not pl.review_only
  join public.cities ci on ci.id = pl.city_id
  where private.is_active(auth.uid())
  group by pl.id, ci.name
  having count(*) filter (where not private.can_see_location(auth.uid(), r.user_id)
                             and not private.recently_friends(auth.uid(), r.user_id))
         >= private.cfg_int('MOST_VISITED_MIN_PEOPLE')
  order by count(*) desc, pl.name
  limit 20
$$;

-- Place page: details, whether you already checked in today, and friends who are or were there.
create function public.place_detail(p_place_id uuid)
returns table (place jsonb, checked_in_today boolean, friends jsonb)
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(pl) || jsonb_build_object('city_name', ci.name, 'tz', ci.tz),
    exists (select 1 from public.check_ins c where c.place_id = pl.id and c.user_id = auth.uid()
            and c.local_date = (now() at time zone ci.tz)::date),
    coalesce((
      select jsonb_agg(x order by x.last_at desc) from (
        select p.id, p.first_name, p.last_name, p.photo_path, max(c.created_at) as last_at,
          max(c.created_at) > now() - make_interval(hours => private.cfg_int('HERE_NOW_HOURS')) as here_now
        from public.check_ins c join public.profiles p on p.id = c.user_id
        where c.place_id = pl.id and c.user_id <> auth.uid() and c.reversed_at is null
          and c.created_at > now() - interval '7 days'
        group by p.id
      ) x), '[]'::jsonb)
  from public.places pl join public.cities ci on ci.id = pl.city_id
  where pl.id = p_place_id
$$;

-- ---------------------------------------------------------------------------
-- The Weekend
-- ---------------------------------------------------------------------------
create table public.weekly_plans (
  id uuid primary key default gen_random_uuid(),
  city_id integer not null references public.cities (id),
  week_start date not null check (extract(isodow from week_start) = 1),
  restaurant_place_id uuid not null references public.places (id),
  club_place_id uuid not null references public.places (id),
  dinner_label text not null default 'Friday' check (char_length(dinner_label) <= 30),
  club_label text not null default 'Saturday' check (char_length(club_label) <= 30),
  dinner_time text check (dinner_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  club_time text check (club_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note text check (char_length(note) <= 200),
  published_at timestamptz,
  push_sent_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (city_id, week_start)
);
alter table public.weekly_plans enable row level security;
create policy weekly_plans_read on public.weekly_plans for select to authenticated
  using (private.is_active((select auth.uid()))
         and (published_at <= now() or private.is_founder((select auth.uid()))));

create table public.plan_responses (
  plan_id uuid not null references public.weekly_plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  dinner boolean not null default false,
  club boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);
alter table public.plan_responses enable row level security;
-- Answering "I'm in for" shows you are in that city, so friends see it only while you share location.
create policy plan_responses_read on public.plan_responses for select to authenticated
  using (private.can_see_location((select auth.uid()), user_id));

create table public.destinations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  category text not null default 'city' check (category in ('ski', 'city', 'club', 'beach', 'culture', 'other')),
  country text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.destinations enable row level security;
create policy destinations_read on public.destinations for select to authenticated
  using (active and private.is_active((select auth.uid())));

create table public.destination_going (
  destination_id uuid not null references public.destinations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (destination_id, user_id)
);
alter table public.destination_going enable row level security;
create policy destination_going_read on public.destination_going for select to authenticated
  using (private.can_see_friends_content((select auth.uid()), user_id));

create function private.local_week_start(p_tz text) returns date
language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone p_tz)::date
$$;

-- This week's plan for your city, your answer, and friends' answers.
create function public.current_plan()
returns table (plan jsonb, restaurant jsonb, club jsonb, my_response jsonb, friends jsonb)
language sql stable security invoker set search_path = '' as $$
  select (to_jsonb(wp) - 'created_by') || jsonb_build_object('city_name', c.name),
    (select to_jsonb(r) from public.places r where r.id = wp.restaurant_place_id),
    (select to_jsonb(k) from public.places k where k.id = wp.club_place_id),
    (select jsonb_build_object('dinner', pr.dinner, 'club', pr.club) from public.plan_responses pr
      where pr.plan_id = wp.id and pr.user_id = auth.uid()),
    coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'first_name', p.first_name,
               'last_name', p.last_name, 'dinner', pr.dinner, 'club', pr.club) order by p.first_name)
      from public.plan_responses pr join public.profiles p on p.id = pr.user_id
      where pr.plan_id = wp.id and pr.user_id <> auth.uid() and (pr.dinner or pr.club)), '[]'::jsonb)
  from public.member_locations ml
  join public.cities c on c.id = ml.city_id
  join public.weekly_plans wp on wp.city_id = ml.city_id
       and wp.week_start = private.local_week_start(c.tz) and wp.published_at <= now()
  where ml.user_id = auth.uid()
$$;

create function public.respond_plan(p_plan_id uuid, p_dinner boolean, p_club boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  if not exists (select 1 from public.weekly_plans wp join public.member_locations ml on ml.city_id = wp.city_id
                 where wp.id = p_plan_id and ml.user_id = uid and wp.published_at <= now()) then
    perform private.fail('not_found');
  end if;
  insert into public.plan_responses (plan_id, user_id, dinner, club, updated_at)
  values (p_plan_id, uid, coalesce(p_dinner, false), coalesce(p_club, false), now())
  on conflict (plan_id, user_id) do update set dinner = excluded.dinner, club = excluded.club, updated_at = now();
end $$;

-- Ranked destinations: the count includes all members (no names); names only for friends.
create function public.destinations_ranked()
returns table (id uuid, name text, category text, country text, going_count integer, i_am_going boolean, friends_going jsonb)
language sql stable security definer set search_path = '' as $$
  select d.id, d.name, d.category, d.country,
    (select count(*)::integer from public.destination_going g
      where g.destination_id = d.id and private.is_active(g.user_id)
        and private.same_cohort(auth.uid(), g.user_id)),
    exists (select 1 from public.destination_going g where g.destination_id = d.id and g.user_id = auth.uid()),
    coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'first_name', p.first_name, 'last_name', p.last_name))
      from public.destination_going g join public.profiles p on p.id = g.user_id
      where g.destination_id = d.id and g.user_id <> auth.uid()
        and private.can_see_friends_content(auth.uid(), g.user_id)), '[]'::jsonb)
  from public.destinations d
  where d.active and private.is_active(auth.uid())
  order by 5 desc, d.name
$$;

create function public.set_going(p_destination_id uuid, p_going boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active(auth.uid()) then perform private.fail('not_active'); end if;
  if not exists (select 1 from public.destinations where id = p_destination_id and active) then
    perform private.fail('not_found');
  end if;
  if p_going then
    insert into public.destination_going (destination_id, user_id) values (p_destination_id, auth.uid())
    on conflict do nothing;
  else
    delete from public.destination_going where destination_id = p_destination_id and user_id = auth.uid();
  end if;
end $$;
