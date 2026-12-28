-- Rule 8: check-ins are validated by distance and limited to one per place per day.
-- Also: points awarded once, levels go up and never down, Keys arrive with levels.

select tests.set_id('alice', tests.create_user('Alice', 'Explorer'));
select tests.set_id('bob', tests.create_user('Bob', 'Faker'));
select tests.set_id('founder', tests.founder());
select tests.set_id('london', tests.place('London Bar', 'London', 51.5100, -0.1300, 60));
select tests.set_id('london2', tests.place('London Club', 'London', 51.5130, -0.1350, 50, 'venue'));
select tests.set_id('paris', tests.place('Paris Bar', 'Paris', 48.8566, 2.3522, 10));
select tests.set_id('tokyo', tests.place('Tokyo Bar', 'Tokyo', 35.6762, 139.6503, 10));
insert into public.places (name, city_id, kind, lat, lng, points_value, review_only)
values ('Reviewer Bar', tests.city('London'), 'restaurant', 51.5, -0.1, 10, true);

select tests.act_as(tests.id('alice'));
select throws_ok(format('select public.check_in(%L, 51.5200, -0.1300, 10)', tests.id('london')), 'P0001', 'too_far',
  '1.1 km away is refused');
select throws_ok(format('select public.check_in(%L, 51.5114, -0.1300, 10)', tests.id('london')), 'P0001', 'too_far',
  '156 m away (just outside the 150 m radius) is refused');
select throws_ok(format('select public.check_in(%L, 51.5100, -0.1300, 500)', tests.id('london')), 'P0001', 'location_inaccurate',
  'a vague location (500 m accuracy) is refused');
select throws_ok(format('select public.check_in(%L, 51.5100, -0.1300, 10, true)', tests.id('london')), 'P0001', 'location_untrusted',
  'a location the phone marks as simulated is refused');
select throws_ok(format('select public.check_in(%L, null, null, 10)', tests.id('london')), 'P0001', 'location_invalid',
  'no location is refused');
select throws_ok(format('select public.check_in(%L, 51.5, -0.1, 5)', (select id from public.places where name = 'Reviewer Bar')),
  'P0001', 'place_invalid', 'a reviewer-only place is not available to members');
select is((select count(*)::int from public.check_ins), 0, 'no refused attempt was recorded');

select is((select points_awarded from public.check_in(tests.id('london'), 51.5101, -0.1301, 15)), 60, 'right there: 60 points');
select throws_ok(format('select public.check_in(%L, 51.5100, -0.1300, 10)', tests.id('london')), 'P0001', 'already_checked_in_today',
  'a second check-in at the same place the same day is refused');
select is((select points from public.my_progress()), 60, 'points were awarded once');
select is((select level from public.my_progress()), 1::smallint, 'still a Guest at 60 points');
select tests.as_admin();

select tests.act_as(tests.id('alice'));
select throws_ok(format('select public.check_in(%L, 48.8566, 2.3522, 10)', tests.id('paris')), 'P0001', 'location_untrusted',
  'Paris five minutes after London is impossible travel and is refused');
select is((select level_up from public.check_in(tests.id('london2'), 51.5130, -0.1350, 10)), true,
  'a different place nearby the same day counts: 110 points, level up');
select is((select level from public.profiles where id = tests.id('alice')), 2::smallint, 'Alice is now a Member (shown on her profile)');
select is((select keys_remaining from public.my_progress()), 3, 'reaching Member gives 3 Keys');
select tests.as_admin();
select is((select count(*)::int from public.notifications where user_id = tests.id('alice') and type = 'points'), 2, 'a points notification each time');
select is((select count(*)::int from public.notifications where user_id = tests.id('alice') and type = 'level_up'), 1, 'and one for the new level');
select is((select sum(delta)::int from public.points_ledger where user_id = tests.id('alice')), 110, 'every point is in the ledger');

-- The next local day, the same place counts again.
update public.check_ins set local_date = local_date - 1, created_at = created_at - interval '1 day' where user_id = tests.id('alice');
select tests.act_as(tests.id('alice'));
select is((select points_awarded from public.check_in(tests.id('london'), 51.5100, -0.1300, 10)), 60, 'the next day the same place counts again');
select tests.as_admin();

-- "Today" is the place's own day, not the server's.
select tests.act_as(tests.id('bob'));
select public.check_in(tests.id('tokyo'), 35.6762, 139.6503, 10);
select tests.as_admin();
select is((select local_date from public.check_ins where user_id = tests.id('bob')), (now() at time zone 'Asia/Tokyo')::date,
  'the day is counted in the place''s own time zone (Tokyo)');

-- The app cannot write points, levels or check-ins itself.
select tests.act_as(tests.id('bob'));
select throws_ok(format('insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time) values (%L, %L, current_date, 0, false)',
  tests.id('bob'), tests.id('paris')), '42501', null, 'a check-in cannot be inserted directly');
select throws_ok($$update public.profile_private set points = 100000$$, '42501', null, 'points cannot be edited');
select throws_ok($$update public.profiles set level = 3$$, '42501', null, 'levels cannot be edited');
select throws_ok(format('select public.admin_reverse_check_in(%L)', (select id from public.check_ins limit 1)), 'P0001', 'founder_only',
  'only the founder can reverse a check-in');
select tests.as_admin();

-- Levels never go down, except when the founder reverses a fraudulent check-in.
update public.places set points_value = 0;  -- later point changes do not affect past awards
select is((select level from public.profiles where id = tests.id('alice')), 2::smallint, 'changing place points later never lowers a level');
select tests.act_as(tests.id('founder'));
select is((select count(*)::int from public.admin_check_ins(tests.id('alice'))), 3, 'the founder can review a member''s check-ins');
select tests.set_id('suspect', (select check_in_id from public.admin_check_ins(tests.id('alice')) where place_name = 'London Club'));
select lives_ok(format('select public.admin_reverse_check_in(%L)', tests.id('suspect')), 'the founder reverses one check-in');
select tests.as_admin();
select is((select points from public.profile_private where user_id = tests.id('alice')), 120, 'its points are taken back (170 - 50)');
select is((select level from public.profiles where id = tests.id('alice')), 2::smallint, 'still a Member at 120');
