-- Rule 2: city and check-ins are readable only by accepted friends, and only while sharing is on.

select tests.set_id('alice', tests.create_user('Alice', 'Sharer'));
select tests.set_id('bob', tests.create_user('Bob', 'Friend'));
select tests.set_id('carol', tests.create_user('Carol', 'Stranger'));
select tests.set_id('dan', tests.create_user('Dan', 'Requested'));
select tests.befriend(tests.id('alice'), tests.id('bob'));
insert into public.friendships (user_a, user_b, status, requested_by)
values (least(tests.id('alice'), tests.id('dan')), greatest(tests.id('alice'), tests.id('dan')), 'requested', tests.id('dan'));
select tests.put_in_city(tests.id('alice'), 'London');
select tests.put_in_city(tests.id('bob'), 'London');
select tests.put_in_city(tests.id('carol'), 'London');
select tests.share_location(tests.id('carol'));            -- Carol shares, but is nobody's friend
select tests.set_id('bar', tests.place('Annabel Test', 'London', 51.5097, -0.1475));

-- Sharing is OFF by default.
select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.member_locations where user_id = tests.id('alice')), 0,
  'sharing starts off: a friend cannot see the city');
select tests.as_admin();

-- Alice checks in while sharing is off.
select tests.act_as(tests.id('alice'));
select lives_ok(format('select public.check_in(%L, 51.5097, -0.1475, 10)', tests.id('bar')), 'check-in with sharing off works');
select is((select count(*)::int from public.member_locations where user_id = tests.id('alice')), 1, 'Alice sees her own city');
select is((select count(*)::int from public.check_ins), 1, 'Alice sees her own check-in');
select tests.as_admin();

select tests.share_location(tests.id('alice'));
select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.member_locations where user_id = tests.id('alice')), 1,
  'sharing on: an accepted friend sees the city');
select is((select count(*)::int from public.check_ins where user_id = tests.id('alice')), 0,
  'a check-in made while sharing was off stays hidden after sharing is turned on');
select tests.as_admin();

-- A check-in made while sharing.
update public.check_ins set local_date = local_date - 1 where user_id = tests.id('alice');
select tests.act_as(tests.id('alice'));
select lives_ok(format('select public.check_in(%L, 51.5097, -0.1475, 10)', tests.id('bar')), 'check-in with sharing on works');
select tests.as_admin();

select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.check_ins where user_id = tests.id('alice')), 1, 'the friend sees the shared check-in');
select is((select count(*)::int from public.friend_cities()), 1, 'the map shows the friend''s city');
select is((select (friends -> 0 ->> 'first_name') from public.friend_cities()), 'Alice', 'with the friend''s name on it');
select is((select jsonb_array_length(friends) from public.place_detail(tests.id('bar'))), 1, 'the place page shows the friend was there');
select tests.as_admin();

select tests.act_as(tests.id('carol'));
select is((select count(*)::int from public.member_locations where user_id = tests.id('alice')), 0, 'a non-friend never sees the city');
select is((select count(*)::int from public.check_ins where user_id = tests.id('alice')), 0, 'a non-friend never sees check-ins');
select is((select count(*)::int from public.friend_cities()), 0, 'a non-friend''s map is empty');
select is((select jsonb_array_length(friends) from public.place_detail(tests.id('bar'))), 0, 'a non-friend sees no names at the place');
select tests.as_admin();

select tests.act_as(tests.id('dan'));
select is((select count(*)::int from public.member_locations where user_id = tests.id('alice')), 0,
  'a pending friend request is not a friendship: no city');
select is((select count(*)::int from public.check_ins where user_id = tests.id('alice')), 0, 'and no check-ins');
select tests.as_admin();

select tests.act_as(tests.id('alice'));
select is((select count(*)::int from public.member_locations where user_id = tests.id('carol')), 0,
  'sharing with friends does not mean sharing with everyone (Carol shares; Alice is not her friend)');
select is((select count(*)::int from public.member_locations where user_id = tests.id('bob')), 0,
  'the other direction is separate: Bob does not share, so Alice cannot see his city');
select tests.as_admin();

-- Alice turns sharing off: everything disappears again at once.
select tests.act_as(tests.id('alice'));
select lives_ok($$select public.update_settings(p_location_sharing => 'off')$$, 'Alice turns sharing off in Settings');
select tests.as_admin();
select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.member_locations where user_id = tests.id('alice')), 0, 'sharing off: city hidden');
select is((select count(*)::int from public.check_ins where user_id = tests.id('alice')), 0, 'sharing off: check-ins hidden');
select is((select count(*)::int from public.friend_cities()), 0, 'sharing off: gone from the map');
select is((select jsonb_array_length(friends) from public.place_detail(tests.id('bar'))), 0, 'sharing off: gone from the place page');
select tests.as_admin();

-- Most visited: no names, counts only people still sharing, only above a minimum.
select tests.set_id('e1', tests.create_user('Eve', 'One'));
select tests.set_id('e2', tests.create_user('Eve', 'Two'));
select tests.set_id('e3', tests.create_user('Eve', 'Three'));
select tests.share_location(tests.id('e1'));
select tests.share_location(tests.id('e2'));
select tests.share_location(tests.id('e3'));
insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time)
select v, tests.id('bar'), current_date, 5, true from tests.ids where k in ('e1', 'e2', 'e3');
select tests.act_as(tests.id('carol'));
select is((select visit_count from public.most_visited() where place_id = tests.id('bar')), 3,
  'most visited counts check-ins of members who share');
select is((select friend_count from public.most_visited() where place_id = tests.id('bar')), 0,
  'and shows no friends for a stranger');
select tests.as_admin();
select tests.share_location(tests.id('e3'), false);
select tests.act_as(tests.id('carol'));
select is((select count(*)::int from public.most_visited() where place_id = tests.id('bar')), 0,
  'when one stops sharing, the count drops below the minimum and the place is not listed');
select tests.as_admin();

-- The Weekend: an "I'm in" answer shows a city, so it follows the same rule.
select tests.set_id('founder', tests.founder());
select tests.set_id('club', tests.place('Club Test', 'London', 51.51, -0.14, 10, 'venue'));
insert into public.weekly_plans (city_id, week_start, restaurant_place_id, club_place_id, published_at)
values (tests.city('London'), date_trunc('week', now() at time zone 'Europe/London')::date, tests.id('bar'), tests.id('club'), now());
select tests.act_as(tests.id('alice'));
select lives_ok($$select public.respond_plan((select id from public.weekly_plans), true, false)$$, 'Alice answers the plan');
select tests.as_admin();
select tests.act_as(tests.id('bob'));
select is((select jsonb_array_length(friends) from public.current_plan()), 0, 'sharing off: her answer is hidden from friends');
select tests.as_admin();
select tests.share_location(tests.id('alice'));
select tests.act_as(tests.id('bob'));
select is((select jsonb_array_length(friends) from public.current_plan()), 1, 'sharing on: friends see she is in');
select tests.as_admin();
select tests.act_as(tests.id('carol'));
select is((select jsonb_array_length(friends) from public.current_plan()), 0, 'a non-friend never sees her answer');
select is((select count(*)::int from public.plan_responses), 0, 'not even by reading the table');
select tests.as_admin();
