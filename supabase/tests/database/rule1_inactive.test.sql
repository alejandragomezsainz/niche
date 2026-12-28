-- Rule 1: a user who is not active reads nothing but their own application.

select tests.set_id('founder', tests.founder());
select tests.set_id('alice', tests.create_user('Alice', 'Active'));
select tests.set_id('bob', tests.create_user('Bob', 'Active'));
select tests.set_id('pat', tests.create_user('Pat', 'Pending', 'pending'));
select tests.set_id('sam', tests.create_user('Sam', 'Suspended', 'suspended'));
select tests.set_id('rex', tests.create_user('Rex', 'Rejected', 'rejected'));

-- Plenty for them to try to see.
select tests.attend(tests.id('alice'), tests.any_school(1));
select tests.attend(tests.id('pat'), tests.any_school(1));
select tests.befriend(tests.id('alice'), tests.id('bob'));
select tests.befriend(tests.id('alice'), tests.id('sam'));   -- a friendship from before the suspension
select tests.share_location(tests.id('alice'));
select tests.put_in_city(tests.id('alice'), 'London');
insert into public.posts (author_id, media_type, media_path, audience)
values (tests.id('alice'), 'photo', tests.upload('posts', tests.id('alice'), 'p1.jpg'), 'all');
insert into public.comments (post_id, author_id, body)
select id, tests.id('bob'), 'Lovely' from public.posts;
insert into public.post_likes (post_id, user_id) select id, tests.id('bob') from public.posts;
insert into public.midnight_posts (author_id, media_type, media_path, expires_at)
values (tests.id('alice'), 'photo', tests.upload('midnight', tests.id('alice'), 'm1.jpg'), now() + interval '1 hour');
select tests.set_id('place', tests.place('Test Bar', 'London', 51.5, -0.12));
insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time, points_awarded)
values (tests.id('alice'), tests.id('place'), current_date, 5, true, 10);
insert into public.destinations (name) values ('Gstaad');
insert into public.wish_items (week_start, slot, name, photo_path)
values (private.wish_week(), 1, 'A wish', tests.upload('wish', tests.id('founder'), 'w1.jpg'));
insert into public.destination_going (destination_id, user_id) select id, tests.id('alice') from public.destinations;
insert into public.applications (user_id, route, institution_id, year_from, year_to)
values (tests.id('pat'), 'school', tests.any_school(1), 2008, 2013);
insert into public.notifications (user_id, type, actor_id) values (tests.id('sam'), 'friend_request', tests.id('alice'));
insert into public.notifications (user_id, type) values (tests.id('rex'), 'rejected');

create function tests.sees_nothing(p_uid uuid, p_who text) returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.act_as(p_uid);
  return next is((select count(*)::int from public.profiles where id <> p_uid), 0, p_who || ': sees no other member');
  return next is((select count(*)::int from public.profiles where id = p_uid), 1, p_who || ': sees their own profile');
  foreach t in array array['friendships', 'blocks', 'member_locations', 'posts', 'post_likes', 'comments',
    'midnight_posts', 'check_ins', 'points_ledger', 'places', 'weekly_plans', 'plan_responses', 'destinations',
    'destination_going', 'invite_keys', 'vouches', 'reports', 'wish_items', 'wish_votes'] loop
    return next is(tests.visible(('public.' || t)::regclass)::int, 0, p_who || ': reads nothing from ' || t);
  end loop;
  return next is((select count(*)::int from public.affiliations where user_id <> p_uid), 0, p_who || ': sees no one else''s school');
  return next is((select count(*)::int from public.applications where user_id <> p_uid), 0, p_who || ': sees only their own application');
  return next is((select count(*)::int from public.notifications where actor_id is not null), 0,
                 p_who || ': notifications naming other members are hidden');
  return next is((select count(*)::int from storage.objects where name not like p_uid::text || '/%'), 0,
                 p_who || ': can open no one else''s files');
  return next is((select count(*)::int from public.feed()), 0, p_who || ': the feed is empty');
  return next is((select count(*)::int from public.midnight_feed()), 0, p_who || ': After Midnight is empty');
  return next is((select count(*)::int from public.search_members('Alice')), 0, p_who || ': member search finds nobody');
  return next is((select count(*)::int from public.list_friends()), 0, p_who || ': has no friends list');
  return next is((select count(*)::int from public.friend_cities()), 0, p_who || ': the map shows no friends');
  return next is((select count(*)::int from public.most_visited()), 0, p_who || ': most visited is empty');
  return next is((select count(*)::int from public.destinations_ranked()), 0, p_who || ': destinations are hidden');
  return next is((select count(*)::int from public.profile_summary(tests.id('alice'))), 0, p_who || ': cannot open a profile');
  return next is((select count(*)::int from public.place_detail(tests.id('place'))), 0, p_who || ': cannot open a place');
  return next is((select count(*)::int from public.current_plan()), 0, p_who || ': sees no weekly plan');
  return next is((select count(*)::int from public.wish_current()), 0, p_who || ': sees no Niche Wish');
  return next is((select count(*)::int from public.list_vouch_requests()), 0, p_who || ': gets no vouch requests');
  return next is((select count(*)::int from public.my_progress()), 0, p_who || ': has no points page');
  return next throws_ok(format('select public.create_post(%L, %L, null, null, null, %L)', 'photo', p_uid || '/x.jpg', 'all'),
                        'P0001', 'not_active', p_who || ': cannot post');
  return next throws_ok(format('select public.send_friend_request(%L)', tests.id('alice')), 'P0001', 'not_found',
                        p_who || ': cannot send a friend request');
  return next throws_ok(format('select public.check_in(%L, 51.5, -0.12, 5)', tests.id('place')), 'P0001', 'not_active',
                        p_who || ': cannot check in');
  return next throws_ok('select public.create_key()', 'P0001', 'not_active', p_who || ': cannot create a Key');
  return next throws_ok(format('select public.report_content(%L, %L, %L)', 'member', tests.id('alice'), 'spam'),
                        'P0001', 'not_active', p_who || ': cannot report');
  perform tests.as_admin();
end $$;

select tests.sees_nothing(tests.id('pat'), 'pending applicant');
select tests.sees_nothing(tests.id('sam'), 'suspended member');
select tests.sees_nothing(tests.id('rex'), 'rejected applicant');

select tests.act_as(tests.id('pat'));
select is((select count(*)::int from public.applications), 1, 'pending applicant reads their own application');
select tests.as_admin();

-- And the same person sees everything once active (so the checks above are meaningful).
select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.feed()), 1, 'an active friend sees the post');
select is((select count(*)::int from public.midnight_feed()), 1, 'an active friend sees the After Midnight post');
select tests.as_admin();
