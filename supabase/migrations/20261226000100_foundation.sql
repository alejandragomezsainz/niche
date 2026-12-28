-- Niché V1 — foundation: extensions, schemas, types, config, reference data tables,
-- member tables and the shared privacy helper functions.
--
-- Conventions (see AGENTS.md):
--   * Every table in `public` has row level security ON.
--   * Clients only ever READ tables directly (SELECT policies). Every write goes through a
--     SECURITY DEFINER function in `public` that checks the caller first.
--   * Privacy helpers live in schema `private`, which is not exposed through the API.
--   * Functions use `set search_path = ''` and fully qualified names.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.member_status as enum ('pending', 'active', 'suspended', 'rejected');
create type public.member_role as enum ('member', 'director', 'founder');
create type public.account_kind as enum ('real', 'test', 'review');
create type public.location_sharing as enum ('off', 'friends');
create type public.institution_type as enum ('school', 'university');
create type public.application_route as enum ('school', 'university', 'key');
create type public.application_status as enum ('pending', 'approved', 'rejected', 'withdrawn');
create type public.vouch_decision as enum ('vouch', 'decline');
create type public.friendship_status as enum ('requested', 'accepted');
create type public.post_audience as enum ('all', 'friends');
create type public.media_type as enum ('photo', 'video');
create type public.place_kind as enum ('venue', 'restaurant');
create type public.report_target as enum ('post', 'comment', 'midnight_post', 'member');
create type public.report_status as enum ('open', 'dismissed', 'actioned');

-- ---------------------------------------------------------------------------
-- Config (values come from niche.config.ts via `npm run config:sync`)
-- ---------------------------------------------------------------------------
create table private.app_config (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);

create function private.cfg(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  select c.value into v from private.app_config c where c.key = p_key;
  if v is null then
    raise exception 'config_missing: %', p_key using errcode = 'P0001';
  end if;
  return v;
end $$;

create function private.cfg_int(p_key text) returns integer
language sql stable security definer set search_path = '' as $$
  select (private.cfg(p_key) #>> '{}')::integer
$$;

create function private.cfg_bool(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (private.cfg(p_key) #>> '{}')::boolean
$$;

create function private.cfg_text(p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select private.cfg(p_key) #>> '{}'
$$;

-- Config values the app may read (app name, limits shown in the interface).
create function public.get_public_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.key, c.value), '{}'::jsonb)
  from private.app_config c where c.is_public
$$;

-- Accent- and case-insensitive name normalisation (immutable wrapper so it can be indexed).
create function private.norm(p text) returns text
language sql immutable parallel safe strict set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, btrim(regexp_replace(p, '\s+', ' ', 'g'))))
$$;

-- Raise a client-facing error with a stable code the app can translate.
create function private.fail(p_code text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  raise exception '%', p_code using errcode = 'P0001';
end $$;

-- ---------------------------------------------------------------------------
-- Reference data (readable before sign-in: needed on the gate)
-- ---------------------------------------------------------------------------
create table public.institutions (
  id integer generated always as identity primary key,
  name text not null unique,
  country text not null,
  type public.institution_type not null
);
alter table public.institutions enable row level security;
create policy institutions_read on public.institutions for select to anon, authenticated using (true);

create table public.cities (
  id integer generated always as identity primary key,
  name text not null,
  province text,
  country text not null,
  country_code text,
  lat double precision not null,
  lng double precision not null,
  tz text not null,
  population integer,
  is_preset boolean not null default false,
  preset_order smallint,
  search_name text generated always as (private.norm(name)) stored
);
create index cities_search_idx on public.cities using gin (search_name extensions.gin_trgm_ops);
create index cities_preset_idx on public.cities (is_preset, preset_order);
alter table public.cities enable row level security;
create policy cities_read on public.cities for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- Members
-- ---------------------------------------------------------------------------
-- What other members may see about a person (subject to can_see_user).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 60),
  photo_path text,
  level smallint not null default 1 check (level between 1 and 3),
  role public.member_role not null default 'member',
  status public.member_status not null default 'pending',
  account_kind public.account_kind not null default 'real',
  membership_number integer unique,
  is_founding_member boolean not null default false,
  joined_at timestamptz,
  instagram text check (char_length(instagram) <= 100),
  x_handle text check (char_length(x_handle) <= 100),
  tiktok text check (char_length(tiktok) <= 100),
  linkedin text check (char_length(linkedin) <= 200),
  created_at timestamptz not null default now(),
  status_changed_at timestamptz not null default now(),
  search_name text generated always as (private.norm(first_name || ' ' || last_name)) stored
);
create index profiles_search_idx on public.profiles using gin (search_name extensions.gin_trgm_ops);
alter table public.profiles enable row level security;

-- Only the member themself may read these.
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  date_of_birth date not null,
  points integer not null default 0 check (points >= 0),
  keys_granted integer not null default 0 check (keys_granted >= 0),
  theme text not null default 'navy' check (theme in ('cream', 'navy')),
  vote_colour text check (vote_colour in ('pink', 'burgundy')), -- null: follows the theme
  location_sharing public.location_sharing not null default 'off',
  tz text,
  notify jsonb not null default '{}'::jsonb,
  setup_completed boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.profile_private enable row level security;

-- A member's chosen city. Kept apart from profiles so rule 2 can hide it row by row.
create table public.member_locations (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  city_id integer not null references public.cities (id),
  updated_at timestamptz not null default now()
);
alter table public.member_locations enable row level security;

create table public.affiliations (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  institution_id integer not null references public.institutions (id),
  year_from smallint,
  year_to smallint,
  verified boolean not null default false,
  unique (user_id, institution_id),
  check (year_from is null or year_from between 1940 and 2100),
  check (year_to is null or year_to between 1940 and 2100),
  check (year_from is null or year_to is null or year_from <= year_to)
);
create index affiliations_institution_idx on public.affiliations (institution_id);
alter table public.affiliations enable row level security;

create table public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'requested',
  requested_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by in (user_a, user_b))
);
create index friendships_b_idx on public.friendships (user_b);
alter table public.friendships enable row level security;

create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked_idx on public.blocks (blocked);
alter table public.blocks enable row level security;

-- ---------------------------------------------------------------------------
-- Privacy helpers (the heart of section 6). SECURITY DEFINER so they can read the
-- underlying tables without recursing through row level security.
-- ---------------------------------------------------------------------------
create function private.is_active(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_uid and p.status = 'active')
$$;

create function private.is_founder(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
                 where p.id = p_uid and p.status = 'active' and p.role = 'founder')
$$;

create function private.account_kind(p_uid uuid) returns public.account_kind
language sql stable security definer set search_path = '' as $$
  select p.account_kind from public.profiles p where p.id = p_uid
$$;

-- Real members, test accounts and Apple's review account never see each other.
-- One way only: the founder (as `viewer`) sees every kind, to approve and moderate; test and review
-- accounts do not see the founder, who is a real member.
create function private.same_cohort(viewer uuid, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.account_kind(viewer) = private.account_kind(target) or private.is_founder(viewer)
$$;

create function private.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks k
                 where (k.blocker = a and k.blocked = b) or (k.blocker = b and k.blocked = a))
$$;

create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select a <> b and exists (select 1 from public.friendships f
                 where f.user_a = least(a, b) and f.user_b = greatest(a, b) and f.status = 'accepted')
$$;

-- Rule 1 + rule 7: can `viewer` see anything about `target`?
create function private.can_see_user(viewer uuid, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select viewer is not null and target is not null and (
    (viewer = target and private.is_active(viewer))
    or (private.is_active(viewer) and private.is_active(target)
        and private.same_cohort(viewer, target)
        and not private.is_blocked(viewer, target))
  )
$$;

create function private.location_sharing_on(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profile_private pp
                 where pp.user_id = p_uid and pp.location_sharing = 'friends')
$$;

-- Rule 2: a member's city and check-ins are visible only to accepted friends,
-- only while location sharing is on (and never across a block).
create function private.can_see_location(viewer uuid, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (viewer = target and private.is_active(viewer))
      or (private.can_see_user(viewer, target)
          and private.are_friends(viewer, target)
          and private.location_sharing_on(target))
$$;

-- Rule 3 helper: friends-only content.
create function private.can_see_friends_content(viewer uuid, author uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (viewer = author and private.is_active(viewer))
      or (private.can_see_user(viewer, author) and private.are_friends(viewer, author))
$$;

grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Row level security for member tables
-- ---------------------------------------------------------------------------
-- Profiles: your own row in any status (it is part of your application); other
-- people's rows only when both are active, same cohort and not blocked.
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.can_see_user((select auth.uid()), id));

create policy profile_private_read on public.profile_private for select to authenticated
  using (user_id = (select auth.uid()));

create policy member_locations_read on public.member_locations for select to authenticated
  using (private.can_see_location((select auth.uid()), user_id));

-- Affiliations (school, university, years) are part of a profile.
create policy affiliations_read on public.affiliations for select to authenticated
  using (user_id = (select auth.uid()) or private.can_see_user((select auth.uid()), user_id));

-- You see friendships you are part of, and only with people you can still see.
create policy friendships_read on public.friendships for select to authenticated
  using (private.is_active((select auth.uid()))
         and (select auth.uid()) in (user_a, user_b)
         and private.can_see_user((select auth.uid()),
               case when user_a = (select auth.uid()) then user_b else user_a end));

create policy blocks_read on public.blocks for select to authenticated
  using (blocker = (select auth.uid()) and private.is_active((select auth.uid())));
