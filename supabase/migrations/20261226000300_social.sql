-- Niché V1 — profiles, friendships, blocking, reporting, feed, After Midnight, media storage.

-- ---------------------------------------------------------------------------
-- Word filter (Apple guideline 1.2): applied to every member-written text.
-- ---------------------------------------------------------------------------
create table private.banned_words (word text primary key);
insert into private.banned_words (word) values
  ('fuck'), ('fucking'), ('cunt'), ('motherfucker'), ('nigger'), ('nigga'), ('faggot'), ('fag'),
  ('retard'), ('whore'), ('slut'), ('kike'), ('spic'), ('chink'), ('wetback'), ('tranny'),
  ('rape'), ('rapist'), ('kys'), ('killyourself');

create function private.check_text(p text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare normalized text;
begin
  if p is null then return; end if;
  normalized := ' ' || btrim(regexp_replace(private.norm(p), '[^a-z0-9]+', ' ', 'g')) || ' ';
  if exists (select 1 from private.banned_words b
             where position(' ' || b.word || ' ' in normalized) > 0
                or (char_length(b.word) >= 7 and position(b.word in replace(normalized, ' ', '')) > 0)) then
    perform private.fail('text_not_allowed');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create function public.update_profile(
  p_first_name text default null, p_last_name text default null, p_photo_path text default null,
  p_instagram text default null, p_x_handle text default null, p_tiktok text default null, p_linkedin text default null,
  p_clear_photo boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from public.profiles where id = uid and status in ('active', 'pending')) then
    perform private.fail('not_allowed');
  end if;
  if p_photo_path is not null and p_photo_path not like uid::text || '/%' then
    perform private.fail('photo_invalid');
  end if;
  perform private.check_text(p_first_name);
  perform private.check_text(p_last_name);
  perform private.check_text(p_instagram);
  perform private.check_text(p_x_handle);
  perform private.check_text(p_tiktok);
  perform private.check_text(p_linkedin);
  update public.profiles set
    first_name = coalesce(nullif(btrim(p_first_name), ''), first_name),
    last_name = coalesce(nullif(btrim(p_last_name), ''), last_name),
    photo_path = case when p_clear_photo then null else coalesce(p_photo_path, photo_path) end,
    instagram = case when p_instagram is null then instagram else nullif(btrim(p_instagram), '') end,
    x_handle = case when p_x_handle is null then x_handle else nullif(btrim(p_x_handle), '') end,
    tiktok = case when p_tiktok is null then tiktok else nullif(btrim(p_tiktok), '') end,
    linkedin = case when p_linkedin is null then linkedin else nullif(btrim(p_linkedin), '') end
  where id = uid;
end $$;

-- First-time setup and later changes in Settings.
create function public.set_city(p_city_id integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active(auth.uid()) then perform private.fail('not_active'); end if;
  if not exists (select 1 from public.cities where id = p_city_id) then perform private.fail('city_invalid'); end if;
  insert into public.member_locations (user_id, city_id, updated_at) values (auth.uid(), p_city_id, now())
  on conflict (user_id) do update set city_id = excluded.city_id, updated_at = now();
end $$;

create function public.update_settings(
  p_theme text default null,
  p_location_sharing public.location_sharing default null,
  p_notify jsonb default null,
  p_setup_completed boolean default null,
  p_vote_colour text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare allowed_keys constant text[] := array['friend_requests','vouch_requests','likes','comments','points',
  'weekly_plan','midnight_reminder','screenshots'];
  k text;
begin
  if not private.is_active(auth.uid()) then perform private.fail('not_active'); end if;
  if p_theme is not null and p_theme not in ('cream', 'navy') then perform private.fail('theme_invalid'); end if;
  if p_vote_colour is not null and p_vote_colour not in ('pink', 'burgundy') then perform private.fail('theme_invalid'); end if;
  if p_notify is not null then
    if jsonb_typeof(p_notify) <> 'object' then perform private.fail('notify_invalid'); end if;
    for k in select jsonb_object_keys(p_notify) loop
      if not k = any (allowed_keys) or jsonb_typeof(p_notify -> k) <> 'boolean' then
        perform private.fail('notify_invalid');
      end if;
    end loop;
  end if;
  update public.profile_private set
    theme = coalesce(p_theme, theme),
    vote_colour = coalesce(p_vote_colour, vote_colour),
    location_sharing = coalesce(p_location_sharing, location_sharing),
    notify = case when p_notify is null then notify else notify || p_notify end,
    setup_completed = coalesce(p_setup_completed, setup_completed),
    updated_at = now()
  where user_id = auth.uid();
end $$;

-- What a profile page shows about someone (counts never reveal hidden people).
create function public.profile_summary(p_user_id uuid)
returns table (
  user_id uuid, post_count integer, friend_count integer, mutual_count integer,
  friend_status text
)
language plpgsql stable security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
begin
  if not private.can_see_user(viewer, p_user_id) then return; end if;
  return query
  select p_user_id,
    (select count(*)::integer from public.posts po
       where po.author_id = p_user_id and po.removed_at is null
         and (po.audience = 'all' or viewer = p_user_id or private.are_friends(viewer, p_user_id))),
    (select count(*)::integer from public.friendships f
       cross join lateral (select case when f.user_a = p_user_id then f.user_b else f.user_a end as friend) x
       -- A count names nobody, so it includes everyone (blocks in either direction never move it:
       -- otherwise blocking, or being blocked, would show who is friends with whom).
       where f.status = 'accepted' and p_user_id in (f.user_a, f.user_b)
         and private.is_active(x.friend) and private.same_cohort(viewer, x.friend)),
    (select count(*)::integer from public.friendships f1
       join public.friendships f2
         on (case when f1.user_a = p_user_id then f1.user_b else f1.user_a end)
          = (case when f2.user_a = viewer then f2.user_b else f2.user_a end)
       where viewer <> p_user_id
         and f1.status = 'accepted' and p_user_id in (f1.user_a, f1.user_b)
         and f2.status = 'accepted' and viewer in (f2.user_a, f2.user_b)
         and private.can_see_user(viewer, case when f1.user_a = p_user_id then f1.user_b else f1.user_a end)),
    (select case
       when viewer = p_user_id then 'self'
       when f.status = 'accepted' then 'friends'
       when f.status = 'requested' and f.requested_by = viewer then 'requested'
       when f.status = 'requested' then 'incoming'
       else 'none' end
     from (select 1) one
     left join public.friendships f on f.user_a = least(viewer, p_user_id) and f.user_b = greatest(viewer, p_user_id));
end $$;

-- Find members by name (only people you are allowed to see).
create function public.search_members(p_query text)
returns table (
  id uuid, first_name text, last_name text, photo_path text, level smallint,
  friend_status text
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, p.photo_path, p.level,
    case when f.status = 'accepted' then 'friends'
         when f.status = 'requested' and f.requested_by = auth.uid() then 'requested'
         when f.status = 'requested' then 'incoming'
         else 'none' end
  from public.profiles p
  left join public.friendships f on f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)
  where p.id <> auth.uid()
    and private.can_see_user(auth.uid(), p.id)
    and char_length(btrim(coalesce(p_query, ''))) >= 2
    and p.search_name like '%' || private.norm(p_query) || '%'
  order by p.search_name
  limit 50
$$;

-- ---------------------------------------------------------------------------
-- Friendships (mutual only)
-- ---------------------------------------------------------------------------
create function public.send_friend_request(p_user_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); f public.friendships%rowtype;
begin
  if p_user_id = uid or not private.can_see_user(uid, p_user_id) or not private.can_see_user(p_user_id, uid)
     or not private.is_active(uid) then
    perform private.fail('not_found');
  end if;
  select * into f from public.friendships where user_a = least(uid, p_user_id) and user_b = greatest(uid, p_user_id) for update;
  if f.user_a is not null then
    if f.status = 'accepted' then return 'friends'; end if;
    if f.requested_by = uid then return 'requested'; end if;
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = f.user_a and user_b = f.user_b;
    perform private.notify(p_user_id, 'friend_accepted', uid, null, '{}'::jsonb,
      'New friend', private.display_name(uid) || ' accepted your friend request.');
    return 'friends';
  end if;
  insert into public.friendships (user_a, user_b, status, requested_by)
  values (least(uid, p_user_id), greatest(uid, p_user_id), 'requested', uid);
  perform private.notify(p_user_id, 'friend_request', uid, null, '{}'::jsonb,
    'Friend request', private.display_name(uid) || ' sent you a friend request.');
  return 'requested';
end $$;

create function public.respond_friend_request(p_user_id uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); f public.friendships%rowtype;
begin
  select * into f from public.friendships
  where user_a = least(uid, p_user_id) and user_b = greatest(uid, p_user_id)
    and status = 'requested' and requested_by = p_user_id for update;
  if f.user_a is null or not private.can_see_user(uid, p_user_id) then perform private.fail('not_found'); end if;
  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = f.user_a and user_b = f.user_b;
    perform private.notify(p_user_id, 'friend_accepted', uid, null, '{}'::jsonb,
      'New friend', private.display_name(uid) || ' accepted your friend request.');
    return 'friends';
  end if;
  delete from public.friendships where user_a = f.user_a and user_b = f.user_b;
  return 'none';
end $$;

-- Unfriend or cancel a request you sent. Silent.
-- Friendships that ended recently (unfriended or blocked). "Most visited" keeps treating these people as
-- known to you for a while, so unfriending people you know were somewhere cannot single out a stranger.
create table private.ended_friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  ended_at timestamptz not null default now(),
  primary key (user_a, user_b)
);

create function private.end_friendship(a uuid, b uuid) returns void
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.friendships where user_a = least(a, b) and user_b = greatest(a, b) returning status
  )
  insert into private.ended_friendships (user_a, user_b, ended_at)
  select least(a, b), greatest(a, b), now() from gone where status = 'accepted'
  on conflict (user_a, user_b) do update set ended_at = excluded.ended_at;
$$;

create function private.recently_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.ended_friendships e
                 where e.user_a = least(a, b) and e.user_b = greatest(a, b)
                   and e.ended_at > now() - make_interval(days => private.cfg_int('MOST_VISITED_DAYS') + 1))
$$;

create function public.remove_friend(p_user_id uuid) returns void
language sql security definer set search_path = '' as $$
  select private.end_friendship(auth.uid(), p_user_id);
$$;

create function public.list_friends()
returns table (id uuid, first_name text, last_name text, photo_path text, level smallint, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, p.photo_path, p.level, f.accepted_at
  from public.friendships f
  join public.profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where f.status = 'accepted' and auth.uid() in (f.user_a, f.user_b)
    and private.can_see_user(auth.uid(), p.id)
  order by p.first_name, p.last_name
$$;

create function public.list_friend_requests()
returns table (id uuid, first_name text, last_name text, photo_path text, level smallint, requested_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, p.photo_path, p.level, f.created_at
  from public.friendships f
  join public.profiles p on p.id = f.requested_by
  where f.status = 'requested' and auth.uid() in (f.user_a, f.user_b) and f.requested_by <> auth.uid()
    and private.can_see_user(auth.uid(), p.id)
  order by f.created_at desc
$$;

-- ---------------------------------------------------------------------------
-- Blocking (rule 7) and reporting
-- ---------------------------------------------------------------------------
create function public.block_member(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not private.is_active(uid) or p_user_id = uid then perform private.fail('not_allowed'); end if;
  if exists (select 1 from public.blocks where blocker = uid and blocked = p_user_id) then return; end if;
  -- Only someone you can see (same cohort, active, not blocked), so blocking reveals nothing new.
  if not private.can_see_user(uid, p_user_id) then perform private.fail('not_found'); end if;
  -- The founder cannot be blocked: moderation must reach everyone. Report instead.
  if private.is_founder(p_user_id) then perform private.fail('cannot_block_founder'); end if;
  insert into public.blocks (blocker, blocked) values (uid, p_user_id) on conflict do nothing;
  perform private.end_friendship(uid, p_user_id);
end $$;

create function public.unblock_member(p_user_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker = auth.uid() and blocked = p_user_id;
$$;

-- The people you blocked (you still know who they are; they cannot see you).
create function public.list_blocked()
returns table (id uuid, first_name text, last_name text, blocked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, b.created_at
  from public.blocks b join public.profiles p on p.id = b.blocked
  where b.blocker = auth.uid() and private.is_active(auth.uid()) and private.same_cohort(auth.uid(), p.id)
  order by b.created_at desc
$$;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  target_type public.report_target not null,
  target_id uuid not null,
  target_user_id uuid references public.profiles (id) on delete set null,
  reason text not null check (reason in ('harassment', 'hate', 'sexual', 'violence', 'spam', 'impersonation', 'underage', 'other')),
  details text check (char_length(details) <= 1000),
  status public.report_status not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolution text
);
create index reports_status_idx on public.reports (status, created_at);
alter table public.reports enable row level security;
create policy reports_read_own on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) and private.is_active((select auth.uid())));

-- ---------------------------------------------------------------------------
-- Places (needed by posts for the optional place tag; check-ins come later)
-- ---------------------------------------------------------------------------
create table public.places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  city_id integer not null references public.cities (id),
  kind public.place_kind not null,
  address text check (char_length(address) <= 200),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  points_value integer not null check (points_value between 0 and 10000),
  radius_m integer check (radius_m between 25 and 5000),
  active boolean not null default true,
  review_only boolean not null default false,
  created_at timestamptz not null default now()
);
create index places_city_idx on public.places (city_id);
alter table public.places enable row level security;
-- Venues are not personal data: any active member can see them (review-only test places
-- are visible only to the review account and the founder).
create policy places_read on public.places for select to authenticated
  using (private.is_active((select auth.uid()))
         and (not review_only
              or private.account_kind((select auth.uid())) = 'review'
              or private.is_founder((select auth.uid()))));

-- ---------------------------------------------------------------------------
-- Feed posts, likes, comments
-- ---------------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  media_type public.media_type not null,
  media_path text not null unique,
  thumb_path text unique,
  caption text check (char_length(caption) <= 2200),
  place_id uuid references public.places (id) on delete set null,
  audience public.post_audience not null default 'all',
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_reason text
);
create index posts_created_idx on public.posts (created_at desc);
create index posts_author_idx on public.posts (author_id, created_at desc);
alter table public.posts enable row level security;
-- Rule 3 + rule 7: friends-only posts only to accepted friends; nothing across a block.
create policy posts_read on public.posts for select to authenticated
  using (removed_at is null
         and private.can_see_user((select auth.uid()), author_id)
         and (audience = 'all' or private.can_see_friends_content((select auth.uid()), author_id)));

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index post_likes_user_idx on public.post_likes (user_id);
alter table public.post_likes enable row level security;
create policy post_likes_read on public.post_likes for select to authenticated
  using (private.can_see_user((select auth.uid()), user_id)
         and exists (select 1 from public.posts p where p.id = post_id));

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index comments_post_idx on public.comments (post_id, created_at);
alter table public.comments enable row level security;
create policy comments_read on public.comments for select to authenticated
  using (removed_at is null
         and private.can_see_user((select auth.uid()), author_id)
         and exists (select 1 from public.posts p where p.id = post_id));

-- Files queued for deletion from Storage (done by the storage-janitor function).
create table private.storage_deletions (
  id bigint generated always as identity primary key,
  bucket text not null,
  path text not null,
  reason text not null,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  attempts integer not null default 0,
  last_error text,
  unique (bucket, path)
);

create function private.queue_storage_deletion(p_bucket text, p_path text, p_reason text) returns void
language sql security definer set search_path = '' as $$
  insert into private.storage_deletions (bucket, path, reason)
  select p_bucket, p_path, p_reason where p_path is not null
  on conflict (bucket, path) do update set done_at = null, reason = excluded.reason, attempts = 0, last_error = null;
$$;

create function private.owns_object(p_bucket text, p_path text, p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from storage.objects o
                 where o.bucket_id = p_bucket and o.name = p_path
                   and (o.owner_id = p_uid::text or o.owner = p_uid))
     and p_path like p_uid::text || '/%'
$$;

create function public.create_post(
  p_media_type public.media_type, p_media_path text, p_thumb_path text,
  p_caption text, p_place_id uuid, p_audience public.post_audience
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); new_id uuid;
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  if not private.owns_object('posts', p_media_path, uid) then perform private.fail('media_invalid'); end if;
  if p_thumb_path is not null and not private.owns_object('posts', p_thumb_path, uid) then
    perform private.fail('media_invalid');
  end if;
  if p_place_id is not null and not exists (select 1 from public.places where id = p_place_id and active) then
    perform private.fail('place_invalid');
  end if;
  perform private.check_text(p_caption);
  insert into public.posts (author_id, media_type, media_path, thumb_path, caption, place_id, audience)
  values (uid, p_media_type, p_media_path, p_thumb_path, nullif(btrim(p_caption), ''), p_place_id,
          coalesce(p_audience, 'all'))
  returning id into new_id;
  return new_id;
end $$;

create function public.delete_post(p_post_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.posts%rowtype;
begin
  select * into p from public.posts where id = p_post_id and author_id = auth.uid();
  if p.id is null then perform private.fail('not_found'); end if;
  perform private.queue_storage_deletion('posts', p.media_path, 'post_deleted');
  perform private.queue_storage_deletion('posts', p.thumb_path, 'post_deleted');
  delete from public.posts where id = p.id;
end $$;

create function public.toggle_like(p_post_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); p public.posts%rowtype;
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  select * into p from public.posts where id = p_post_id and removed_at is null;
  if p.id is null or not private.can_see_user(uid, p.author_id)
     or (p.audience = 'friends' and not private.can_see_friends_content(uid, p.author_id)) then
    perform private.fail('not_found');
  end if;
  if exists (select 1 from public.post_likes where post_id = p.id and user_id = uid) then
    delete from public.post_likes where post_id = p.id and user_id = uid;
    return false;
  end if;
  insert into public.post_likes (post_id, user_id) values (p.id, uid);
  perform private.notify(p.author_id, 'like', uid, p.id, '{}'::jsonb,
    'New like', private.display_name(uid) || ' liked your post.');
  return true;
end $$;

create function public.add_comment(p_post_id uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); p public.posts%rowtype; new_id uuid;
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  select * into p from public.posts where id = p_post_id and removed_at is null;
  if p.id is null or not private.can_see_user(uid, p.author_id)
     or (p.audience = 'friends' and not private.can_see_friends_content(uid, p.author_id)) then
    perform private.fail('not_found');
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then perform private.fail('comment_invalid'); end if;
  perform private.check_text(p_body);
  insert into public.comments (post_id, author_id, body) values (p.id, uid, btrim(p_body)) returning id into new_id;
  perform private.notify(p.author_id, 'comment', uid, p.id, jsonb_build_object('comment_id', new_id),
    'New comment', private.display_name(uid) || ' commented on your post.');
  return new_id;
end $$;

-- Delete your own comment, or any comment on your own post.
create function public.delete_comment(p_comment_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.comments c
  where c.id = p_comment_id
    and (c.author_id = auth.uid()
         or exists (select 1 from public.posts p where p.id = c.post_id and p.author_id = auth.uid()));
  if not found then perform private.fail('not_found'); end if;
end $$;

-- The feed: newest first. SECURITY INVOKER so every table's row level security applies.
create function public.feed(p_before timestamptz default null, p_limit integer default 20, p_author uuid default null)
returns table (
  id uuid, author_id uuid, author_first_name text, author_last_name text, author_photo_path text,
  media_type public.media_type, media_path text, thumb_path text, caption text,
  place_id uuid, place_name text, audience public.post_audience, created_at timestamptz,
  like_count integer, comment_count integer, liked_by_me boolean
)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.author_id, a.first_name, a.last_name, a.photo_path,
         p.media_type, p.media_path, p.thumb_path, p.caption,
         p.place_id, pl.name, p.audience, p.created_at,
         (select count(*)::integer from public.post_likes l where l.post_id = p.id),
         (select count(*)::integer from public.comments c where c.post_id = p.id),
         exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = auth.uid())
  from public.posts p
  join public.profiles a on a.id = p.author_id
  left join public.places pl on pl.id = p.place_id
  where (p_before is null or p.created_at < p_before)
    and (p_author is null or p.author_id = p_author)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

create function public.post_comments(p_post_id uuid)
returns table (id uuid, author_id uuid, first_name text, last_name text, photo_path text, body text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.author_id, a.first_name, a.last_name, a.photo_path, c.body, c.created_at
  from public.comments c join public.profiles a on a.id = c.author_id
  where c.post_id = p_post_id
  order by c.created_at
$$;

-- ---------------------------------------------------------------------------
-- After Midnight (rules 3 and 4)
-- ---------------------------------------------------------------------------
create table public.midnight_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  media_type public.media_type not null,
  media_path text not null unique,
  thumb_path text unique,
  caption text check (char_length(caption) <= 300),
  place_id uuid references public.places (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  hidden_at timestamptz,
  check (expires_at > created_at)
);
create index midnight_posts_expiry_idx on public.midnight_posts (expires_at);
alter table public.midnight_posts enable row level security;
-- Friends only, always; gone the moment it expires; hidden while under review.
create policy midnight_posts_read on public.midnight_posts for select to authenticated
  using (expires_at > now()
         and (author_id = (select auth.uid()) and private.is_active((select auth.uid()))
              or (hidden_at is null and private.can_see_friends_content((select auth.uid()), author_id))));

create function public.create_midnight_post(
  p_media_type public.media_type, p_media_path text, p_thumb_path text, p_caption text,
  p_short_test_lifetime boolean default false, p_place_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); minutes integer; new_id uuid;
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  if not private.owns_object('midnight', p_media_path, uid) then perform private.fail('media_invalid'); end if;
  if p_thumb_path is not null and not private.owns_object('midnight', p_thumb_path, uid) then
    perform private.fail('media_invalid');
  end if;
  if p_place_id is not null and not exists (select 1 from public.places where id = p_place_id and active) then
    perform private.fail('place_invalid');
  end if;
  perform private.check_text(p_caption);
  minutes := private.cfg_int('MIDNIGHT_LIFETIME_MINUTES');
  -- A shorter lifetime exists only so the founder can watch deletion happen with a test account.
  if p_short_test_lifetime and private.account_kind(uid) = 'test' then
    minutes := private.cfg_int('MIDNIGHT_TEST_LIFETIME_MINUTES');
  end if;
  insert into public.midnight_posts (author_id, media_type, media_path, thumb_path, caption, place_id, expires_at)
  values (uid, p_media_type, p_media_path, p_thumb_path, nullif(btrim(p_caption), ''), p_place_id,
          now() + make_interval(mins => minutes))
  returning id into new_id;
  return new_id;
end $$;

-- Expired or deleted Midnight posts: the row goes at once (so nobody can fetch the file any
-- more) and the files are queued for deletion from storage.
create table private.midnight_deletion_log (
  post_id uuid primary key,
  author_id uuid,
  created_at timestamptz,
  expires_at timestamptz,
  removed_at timestamptz not null default now(),
  reason text not null
);

create function private.remove_midnight_post(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.midnight_posts%rowtype;
begin
  delete from public.midnight_posts where id = p_id returning * into m;
  if m.id is null then return; end if;
  perform private.queue_storage_deletion('midnight', m.media_path, p_reason);
  perform private.queue_storage_deletion('midnight', m.thumb_path, p_reason);
  insert into private.midnight_deletion_log (post_id, author_id, created_at, expires_at, reason)
  values (m.id, m.author_id, m.created_at, m.expires_at, p_reason)
  on conflict (post_id) do nothing;
end $$;

create function public.delete_midnight_post(p_post_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.midnight_posts where id = p_post_id and author_id = auth.uid()) then
    perform private.fail('not_found');
  end if;
  perform private.remove_midnight_post(p_post_id, 'deleted_by_author');
end $$;

create function private.expire_midnight_posts() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select id from public.midnight_posts where expires_at <= now() for update skip locked loop
    perform private.remove_midnight_post(r.id, 'expired');
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.midnight_feed()
returns table (
  id uuid, author_id uuid, first_name text, last_name text, photo_path text,
  media_type public.media_type, media_path text, thumb_path text, caption text,
  created_at timestamptz, expires_at timestamptz, place_name text
)
language sql stable security invoker set search_path = '' as $$
  select m.id, m.author_id, a.first_name, a.last_name, a.photo_path,
         m.media_type, m.media_path, m.thumb_path, m.caption, m.created_at, m.expires_at, pl.name
  from public.midnight_posts m join public.profiles a on a.id = m.author_id
  left join public.places pl on pl.id = m.place_id
  order by m.created_at desc
$$;

-- iPhone screenshot listener: tell the authors of the posts that were on screen.
create function public.report_screenshot(p_post_ids uuid[]) returns integer
language plpgsql security invoker set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select distinct m.author_id, m.id from public.midnight_posts m
           where m.id = any (p_post_ids) and m.author_id <> auth.uid() loop
    perform private.notify_screenshot(r.author_id, r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

create function private.notify_screenshot(p_author uuid, p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Only reachable for posts the caller can actually see (report_screenshot is security invoker).
  perform private.notify(p_author, 'screenshot', auth.uid(), p_post, '{}'::jsonb,
    'Screenshot', private.display_name(auth.uid()) || ' took a screenshot of your After Midnight post.');
end $$;

-- ---------------------------------------------------------------------------
-- Reporting (any content you can see, or a member) — the founder is alerted at once.
-- ---------------------------------------------------------------------------
create function public.report_content(
  p_target_type public.report_target, p_target_id uuid, p_reason text, p_details text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  owner uuid;
  rep_id uuid;
  open_reports integer;
begin
  if not private.is_active(uid) then perform private.fail('not_active'); end if;
  if p_target_type = 'post' then
    select author_id into owner from public.posts p where p.id = p_target_id and p.removed_at is null
      and private.can_see_user(uid, p.author_id)
      and (p.audience = 'all' or private.can_see_friends_content(uid, p.author_id));
  elsif p_target_type = 'comment' then
    select c.author_id into owner from public.comments c join public.posts p on p.id = c.post_id
    where c.id = p_target_id and c.removed_at is null and private.can_see_user(uid, c.author_id)
      and private.can_see_user(uid, p.author_id)
      and (p.audience = 'all' or private.can_see_friends_content(uid, p.author_id));
  elsif p_target_type = 'midnight_post' then
    select author_id into owner from public.midnight_posts m where m.id = p_target_id and m.expires_at > now()
      and private.can_see_friends_content(uid, m.author_id);
  elsif p_target_type = 'member' then
    if private.can_see_user(uid, p_target_id) then owner := p_target_id; end if;
  end if;
  if owner is null or owner = uid then perform private.fail('not_found'); end if;
  perform private.check_text(p_details);
  insert into public.reports (reporter_id, target_type, target_id, target_user_id, reason, details)
  values (uid, p_target_type, p_target_id, owner, p_reason, nullif(btrim(p_details), ''))
  returning id into rep_id;

  -- After Midnight: enough reports hide the post until the founder reviews it
  -- (it is still deleted at four hours whatever happens).
  if p_target_type = 'midnight_post' then
    select count(distinct reporter_id) into open_reports from public.reports
    where target_type = 'midnight_post' and target_id = p_target_id and status = 'open';
    if open_reports >= private.cfg_int('MIDNIGHT_REPORTS_TO_HIDE') then
      update public.midnight_posts set hidden_at = coalesce(hidden_at, now()) where id = p_target_id;
    end if;
  end if;

  perform private.notify(private.founder_id(), 'report', null, rep_id,
    jsonb_build_object('target_type', p_target_type), 'New report',
    'A member reported something. Please review it within 24 hours.');
  return rep_id;
end $$;

-- ---------------------------------------------------------------------------
-- Storage buckets and policies (private buckets; access mirrors the table rules)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('posts', 'posts', false, 104857600, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']),
  ('midnight', 'midnight', false, 104857600, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;

-- Members asked to vouch for a pending applicant may see that applicant's photo.
create function private.can_see_applicant_photo(p_viewer uuid, p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active(p_viewer) and exists (
    select 1 from public.profiles p
    join public.applications a on a.user_id = p.id and a.status = 'pending'
    join public.application_recipients ar on ar.application_id = a.id
    where p.photo_path = p_name and ar.member_id = p_viewer)
$$;

-- The founder may open the files of reported content (and of pending applicants' photos)
-- to moderate. Nothing else.
create function private.founder_can_review(p_bucket text, p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_founder(auth.uid()) and (
    (p_bucket = 'posts' and exists (select 1 from public.posts p join public.reports r
       on r.target_type = 'post' and r.target_id = p.id
       where p.media_path = p_name or p.thumb_path = p_name))
    or (p_bucket = 'midnight' and exists (select 1 from public.midnight_posts m join public.reports r
       on r.target_type = 'midnight_post' and r.target_id = m.id
       where m.media_path = p_name or m.thumb_path = p_name))
    or (p_bucket = 'avatars' and exists (select 1 from public.profiles p where p.photo_path = p_name))
  )
$$;

-- Uploads: only into your own folder, only while active (applicants may upload an avatar).
create policy media_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avatars', 'posts', 'midnight')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (private.is_active((select auth.uid()))
         or (bucket_id = 'avatars' and exists (select 1 from public.profiles p
                                               where p.id = (select auth.uid()) and p.status = 'pending')))
  );

create policy media_delete_own on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'posts', 'midnight')
         and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Avatars: yourself; members who can see you; members asked to vouch for your pending request.
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.profiles p where p.photo_path = name
               and private.can_see_user((select auth.uid()), p.id))
    or private.can_see_applicant_photo((select auth.uid()), name)
    or private.founder_can_review(bucket_id, name)
  ));

-- Posts: your own uploads, or files of posts you are allowed to see (posts RLS applies).
create policy posts_media_read on storage.objects for select to authenticated
  using (bucket_id = 'posts' and (
    ((storage.foldername(name))[1] = (select auth.uid())::text and private.is_active((select auth.uid())))
    or exists (select 1 from public.posts p where p.media_path = name or p.thumb_path = name)
    or private.founder_can_review(bucket_id, name)
  ));

-- Midnight: your own uploads, or files of live posts you are allowed to see.
create policy midnight_media_read on storage.objects for select to authenticated
  using (bucket_id = 'midnight' and (
    ((storage.foldername(name))[1] = (select auth.uid())::text and private.is_active((select auth.uid())))
    or exists (select 1 from public.midnight_posts m where m.media_path = name or m.thumb_path = name)
    or private.founder_can_review(bucket_id, name)
  ));
