-- Niche Wish (design update, section 4-5): each week the founder picks four items; Insiders,
-- Directors and the founder vote for one. Guests and Members see the items but not the
-- percentages until the vote closes on Sunday.
--
-- * Votes are counted per cohort: test and review accounts never move real results.
-- * Nobody can read anyone else's vote; only the totals come back.

create function private.wish_tz() returns text
language sql stable security definer set search_path = '' as $$ select private.cfg_text('WISH_TIMEZONE') $$;

-- The Monday that starts the vote week running at p_now.
create function private.wish_week(p_now timestamptz default now()) returns date
language sql stable security definer set search_path = '' as $$
  select date_trunc('week', p_now at time zone private.wish_tz())::date
$$;

create function private.wish_closes_at(p_week date) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((p_week + 6) + private.cfg_text('WISH_CLOSE_LOCAL_TIME')::time) at time zone private.wish_tz()
$$;

create function private.can_vote_wish(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_uid and p.status = 'active'
                 and (p.level >= private.cfg_int('WISH_VOTE_MIN_LEVEL') or p.role in ('director', 'founder')))
$$;

create table public.wish_items (
  id uuid primary key default gen_random_uuid(),
  week_start date not null check (extract(isodow from week_start) = 1),
  slot smallint not null check (slot between 1 and 4),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  photo_path text,
  created_at timestamptz not null default now(),
  unique (week_start, slot)
);
alter table public.wish_items enable row level security;
-- Active members see this week and earlier weeks; only the founder sees weeks being prepared.
create policy wish_items_read on public.wish_items for select to authenticated
  using (private.is_active((select auth.uid()))
         and (week_start <= private.wish_week() or private.is_founder((select auth.uid()))));

create table public.wish_votes (
  week_start date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid not null references public.wish_items (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp(),   -- exact moment, compared with snapshot times
  primary key (week_start, user_id)
);
create index wish_votes_item_idx on public.wish_votes (item_id);
alter table public.wish_votes enable row level security;
create policy wish_votes_read_own on public.wish_votes for select to authenticated
  using (user_id = (select auth.uid()) and private.is_active((select auth.uid())));

-- Live percentages move only in batches: the snapshot below is refreshed (every minute, by the timed job)
-- once at least WISH_LIVE_RESULTS_MIN_VOTES votes have been cast or changed since the last one, so one
-- person's vote can never be read from a change. Counted per kind of account (test votes never move real results).
create table private.wish_results (
  week_start date not null,
  account_kind public.account_kind not null,
  total integer not null,
  counts jsonb not null,            -- {item_id: votes}
  taken_at timestamptz not null,
  final boolean not null default false,   -- frozen at the close: later account changes never move it
  primary key (week_start, account_kind)
);

create function private.refresh_wish_results(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  wk date := private.wish_week(p_now);
  k public.account_kind;
  last_taken timestamptz;
  is_final boolean;
  closed boolean := p_now >= private.wish_closes_at(wk);
  changed integer;
  n integer := 0;
begin
  for k in select unnest(enum_range(null::public.account_kind)) loop
    last_taken := null; is_final := false;
    select r.taken_at, r.final into last_taken, is_final from private.wish_results r where r.week_start = wk and r.account_kind = k;
    if coalesce(is_final, false) then continue; end if;
    if closed then
      -- The close: freeze the final result once, counting every vote. Nothing changes it afterwards
      -- (a member leaving or being suspended later must not show how they voted).
      insert into private.wish_results (week_start, account_kind, total, counts, taken_at, final)
      select wk, k, coalesce(sum(x.c), 0), coalesce(jsonb_object_agg(x.item_id::text, x.c), '{}'::jsonb), clock_timestamp(), true
      from (select v.item_id, count(*)::integer as c
            from public.wish_votes v join public.profiles p on p.id = v.user_id
            where v.week_start = wk and p.account_kind = k and p.status = 'active'
            group by v.item_id) x
      on conflict (week_start, account_kind) do update
        set total = excluded.total, counts = excluded.counts, taken_at = excluded.taken_at, final = true;
      n := n + 1;
      continue;
    end if;
    select count(*) into changed
    from public.wish_votes v join public.profiles p on p.id = v.user_id
    where v.week_start = wk and p.account_kind = k and p.status = 'active'
      and (last_taken is null or v.updated_at > last_taken);
    if changed >= private.cfg_int('WISH_LIVE_RESULTS_MIN_VOTES') then
      insert into private.wish_results (week_start, account_kind, total, counts, taken_at)
      select wk, k, coalesce(sum(x.c), 0), coalesce(jsonb_object_agg(x.item_id::text, x.c), '{}'::jsonb), clock_timestamp()
      from (select v.item_id, count(*)::integer as c
            from public.wish_votes v join public.profiles p on p.id = v.user_id
            where v.week_start = wk and p.account_kind = k and p.status = 'active'
            group by v.item_id) x
      on conflict (week_start, account_kind) do update
        set total = excluded.total, counts = excluded.counts, taken_at = excluded.taken_at;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- This week's vote, as the caller may see it.
-- While it is open, voters see the latest snapshot (none until enough votes are in); nobody else sees
-- percentages. After the close, everyone sees the final result, if at least WISH_LIVE_RESULTS_MIN_VOTES
-- people voted (fewer would come close to showing how individuals voted).
create function public.wish_current()
returns table (week_start date, week_number integer, closes_at timestamptz, is_open boolean, can_vote boolean,
               results_visible boolean, items jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  wk date := private.wish_week();
  closes timestamptz := private.wish_closes_at(wk);
  still_open boolean := now() < closes;
  voter boolean := private.can_vote_wish(uid);
  kind public.account_kind := private.account_kind(uid);
  min_votes integer := private.cfg_int('WISH_LIVE_RESULTS_MIN_VOTES');
  total integer;
  counts jsonb;
  results_ok boolean;
begin
  if not private.is_active(uid) then return; end if;
  if still_open then
    select r.total, r.counts into total, counts from private.wish_results r where r.week_start = wk and r.account_kind = kind;
    results_ok := voter and total is not null;
  else
    -- The frozen final result (taken by the timed job within a minute of the close).
    select r.total, r.counts into total, counts from private.wish_results r
    where r.week_start = wk and r.account_kind = kind and r.final;
    if total is null then
      -- In the minute before the job has run: count now.
      select coalesce(jsonb_object_agg(x.item_id::text, x.c), '{}'::jsonb) into counts
      from (select v.item_id, count(*)::integer as c
            from public.wish_votes v join public.profiles p on p.id = v.user_id
            where v.week_start = wk and p.account_kind = kind and p.status = 'active'
            group by v.item_id) x;
      select coalesce(sum((value)::integer), 0) into total from jsonb_each_text(counts);
    end if;
    results_ok := total >= min_votes;
  end if;
  return query select wk, extract(week from wk)::integer, closes, still_open, voter and still_open, results_ok,
    coalesce((select jsonb_agg(jsonb_build_object(
        'id', i.id, 'slot', i.slot, 'name', i.name, 'photo_path', i.photo_path,
        'voted', exists (select 1 from public.wish_votes v where v.week_start = wk and v.user_id = uid and v.item_id = i.id),
        'pct', case when not results_ok then null when coalesce(total, 0) = 0 then 0
                    else round(100.0 * coalesce((counts ->> i.id::text)::integer, 0) / total)::integer end
      ) order by i.slot)
      from public.wish_items i where i.week_start = wk), '[]'::jsonb);
end $$;

-- One vote per member per week; it can be changed until the vote closes.
create function public.wish_vote(p_item_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); wk date := private.wish_week();
begin
  if not private.can_vote_wish(uid) then perform private.fail('wish_not_allowed'); end if;
  if not exists (select 1 from public.wish_items where id = p_item_id and week_start = wk) then
    perform private.fail('not_found');
  end if;
  if now() >= private.wish_closes_at(wk) then perform private.fail('wish_closed'); end if;
  insert into public.wish_votes (week_start, user_id, item_id) values (wk, uid, p_item_id)
  on conflict (week_start, user_id) do update set item_id = excluded.item_id, updated_at = clock_timestamp();
end $$;

-- Founder tools.
create function public.admin_wish_items(p_week_start date)
returns table (id uuid, week_start date, slot smallint, name text, photo_path text, votes integer)
language sql stable security definer set search_path = '' as $$
  select i.id, i.week_start, i.slot, i.name, i.photo_path,
    (select count(*)::integer from public.wish_votes v join public.profiles p on p.id = v.user_id
      where v.item_id = i.id and p.account_kind = 'real')
  from public.wish_items i
  where private.require_founder() is not null and i.week_start = date_trunc('week', p_week_start)::date
  order by i.slot
$$;

create function public.admin_upsert_wish_item(p_week_start date, p_slot integer, p_name text, p_photo_path text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_founder(); wk date := date_trunc('week', p_week_start)::date;
        old_path text; new_id uuid;
begin
  if p_slot is null or p_slot not between 1 and 4 then perform private.fail('wish_invalid'); end if;
  if p_photo_path is not null and not private.owns_object('wish', p_photo_path, uid) then perform private.fail('media_invalid'); end if;
  perform private.check_text(p_name);
  select photo_path into old_path from public.wish_items where week_start = wk and slot = p_slot;
  insert into public.wish_items (week_start, slot, name, photo_path)
  values (wk, p_slot, btrim(p_name), p_photo_path)
  on conflict (week_start, slot) do update set name = excluded.name,
    photo_path = coalesce(excluded.photo_path, public.wish_items.photo_path)
  returning id into new_id;
  if old_path is not null and p_photo_path is not null and old_path <> p_photo_path then
    perform private.queue_storage_deletion('wish', old_path, 'wish_photo_replaced');
  end if;
  perform private.log('wish_item_saved', new_id::text, jsonb_build_object('week', wk, 'slot', p_slot));
  return new_id;
end $$;

create function public.admin_delete_wish_item(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.wish_items%rowtype;
begin
  perform private.require_founder();
  delete from public.wish_items where id = p_id returning * into i;
  if i.id is null then perform private.fail('not_found'); end if;
  perform private.queue_storage_deletion('wish', i.photo_path, 'wish_item_deleted');
  perform private.log('wish_item_deleted', p_id::text, '{}');
end $$;

-- Photos: the founder uploads into their own folder; every active member may open them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('wish', 'wish', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy wish_insert_founder on storage.objects for insert to authenticated
  with check (bucket_id = 'wish' and private.is_founder((select auth.uid()))
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy wish_delete_founder on storage.objects for delete to authenticated
  using (bucket_id = 'wish' and private.is_founder((select auth.uid()))
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy wish_read on storage.objects for select to authenticated
  using (bucket_id = 'wish' and private.is_active((select auth.uid()))
         and exists (select 1 from public.wish_items i where i.photo_path = storage.objects.name));
