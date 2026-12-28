-- "The Thursday plan and the midnight reminder arrive as pushes at the right local time."

select tests.set_id('founder', tests.founder());
select tests.set_id('lon1', tests.create_user('Lena', 'London'));
select tests.set_id('lon2', tests.create_user('Leo', 'London'));
select tests.set_id('lonp', tests.create_user('Lou', 'Pending', 'pending'));
select tests.set_id('mad', tests.create_user('Mar', 'Madrid'));
select tests.put_in_city(tests.id('lon1'), 'London');
select tests.put_in_city(tests.id('lon2'), 'London');
select tests.put_in_city(tests.id('mad'), 'Madrid');
insert into public.member_locations (user_id, city_id) values (tests.id('lonp'), tests.city('London'));
insert into private.push_tokens (token, user_id, platform) values ('ExponentPushToken[lena]', tests.id('lon1'), 'ios');

create function tests.plan(p_city text, p_week date, p_published timestamptz) returns uuid language sql as $$
  insert into public.weekly_plans (city_id, week_start, restaurant_place_id, club_place_id, published_at)
  values (tests.city(p_city), p_week, tests.place('R ' || p_city, p_city, 0, 0), tests.place('C ' || p_city, p_city, 0, 0, 10, 'venue'),
          p_published) returning id;
$$;
-- Week of Monday 4 January 2027. London is on UTC in winter, Madrid one hour ahead.
select tests.set_id('pl_lon', tests.plan('London', '2027-01-04', '2027-01-05 10:00+00'));
select tests.set_id('pl_mad', tests.plan('Madrid', '2027-01-04', '2027-01-05 10:00+00'));

select is(private.enqueue_weekly_plan_pushes('2027-01-07 07:59+00'), 0, 'Thursday 08:59 in Madrid: nothing yet');
select is(private.enqueue_weekly_plan_pushes('2027-01-07 08:00+00'), 1, 'Thursday 09:00 in Madrid: Madrid members get the plan');
select is(private.enqueue_weekly_plan_pushes('2027-01-07 08:59+00'), 0, '08:59 in London: London still waits');
select is(private.enqueue_weekly_plan_pushes('2027-01-07 09:00+00'), 2, '09:00 in London: both active London members get it');
select is(private.enqueue_weekly_plan_pushes('2027-01-07 09:30+00'), 0, 'never twice');
select is((select count(*)::int from public.notifications where user_id = tests.id('lonp')), 0, 'a pending applicant gets nothing');
select is((select count(*)::int from private.push_outbox where user_id = tests.id('lon1')), 1, 'Lena (who has a phone registered) gets a push');
select is((select title from private.push_outbox where user_id = tests.id('lon1')), 'This week''s plan for London', 'titled for her city');
select is((select count(*)::int from private.push_outbox where user_id = tests.id('lon2')), 0, 'Leo has no phone registered: in-app only');
select is((select count(*)::int from public.notifications where user_id = tests.id('lon2') and type = 'weekly_plan'), 1, 'Leo sees it in the app');

-- Published late (Friday afternoon): it goes out straight away.
select tests.set_id('pl_gva', tests.plan('Geneva', '2027-01-04', '2027-01-08 15:00+00'));
select tests.set_id('gva', tests.create_user('Gia', 'Geneva'));
select tests.put_in_city(tests.id('gva'), 'Geneva');
select is(private.enqueue_weekly_plan_pushes('2027-01-08 14:59+00'), 0, 'not before it is published');
select is(private.enqueue_weekly_plan_pushes('2027-01-08 15:01+00'), 1, 'a plan published on Friday is pushed at once');
-- A plan never sent during its own week is not sent the next week.
select tests.set_id('pl_par', tests.plan('Paris', '2027-01-04', '2027-01-05 10:00+00'));
select tests.set_id('par', tests.create_user('Pia', 'Paris'));
select tests.put_in_city(tests.id('par'), 'Paris');
select is(private.enqueue_weekly_plan_pushes('2027-01-11 10:00+00'), 0, 'last week''s plan is not pushed on Monday');

-- The midnight reminder: midnight where the phone is.
update public.profile_private set tz = 'Europe/Madrid' where user_id = tests.id('mad');
update public.profile_private set tz = 'America/New_York' where user_id = tests.id('lon2');  -- Leo is travelling
update public.profile_private set notify = notify || '{"midnight_reminder": false}' where user_id = tests.id('gva');
delete from public.member_locations where user_id = tests.id('par');  -- no city and no phone time zone: skipped
select is(private.enqueue_midnight_reminders('2027-01-07 22:59+00'), 0, '23:59 in Madrid: nothing');
select is(private.enqueue_midnight_reminders('2027-01-07 23:05+00'), 1, '00:05 in Madrid: Mar gets the reminder');
select is(private.enqueue_midnight_reminders('2027-01-07 23:20+00'), 0, 'and only once a night');
select is(private.enqueue_midnight_reminders('2027-01-08 00:10+00'), 1, '00:10 in London (Lena''s city, no phone zone yet)');
select is(private.enqueue_midnight_reminders('2027-01-08 00:45+00'), 0, 'more than 30 minutes late is skipped rather than sent at 1am');
select is(private.enqueue_midnight_reminders('2027-01-08 05:05+00'), 1, '00:05 in New York: Leo gets his');
select is((select count(*)::int from public.notifications where user_id = tests.id('gva') and type = 'midnight_reminder'), 0,
  'someone who switched the reminder off never gets it');
select is(private.enqueue_midnight_reminders('2027-01-08 23:05+00'), 1, 'the next night it comes again');

-- Notification switches in Settings control pushes.
select tests.act_as(tests.id('lon1'));
select lives_ok($$select public.update_settings(p_notify => '{"likes": false}')$$, 'Lena turns off like notifications');
select throws_ok($$select public.update_settings(p_notify => '{"bogus": true}')$$, 'P0001', 'notify_invalid', 'unknown switches are refused');
select tests.as_admin();
select tests.upload('posts', tests.id('lon1'), 'l.jpg');
insert into public.posts (author_id, media_type, media_path) values (tests.id('lon1'), 'photo', tests.id('lon1') || '/l.jpg');
select tests.befriend(tests.id('lon1'), tests.id('lon2'));
delete from private.push_outbox;
select tests.act_as(tests.id('lon2'));
select public.toggle_like((select id from public.posts limit 1));
select public.add_comment((select id from public.posts limit 1), 'Great');
select tests.as_admin();
select is((select array_agg(data ->> 'type') from private.push_outbox where user_id = tests.id('lon1')), array['comment'],
  'with likes switched off only the comment is pushed');
select is((select count(*)::int from public.notifications where user_id = tests.id('lon1') and type = 'like'), 1, 'the like still shows in the app');

-- Sending: one request to Expo carrying every queued message.
select is(private.send_pending_pushes(), 1, 'the sender sends what is queued');
select is((select count(*)::int from private.push_outbox where claimed_at is not null and sent_at is null), 1,
  'and waits for Expo''s answer before calling it sent');
select is((select count(*)::int from net.http_request_queue where url like 'https://exp.host/%'), 1, 'in one request to Expo');

-- Signing out removes the phone.
select tests.act_as(tests.id('lon1'));
select public.unregister_push_token('ExponentPushToken[lena]');
select tests.as_admin();
select is((select count(*)::int from private.push_tokens where user_id = tests.id('lon1')), 0, 'sign-out removes the phone''s push token');
insert into private.push_tokens (token, user_id, platform) values ('ExponentPushToken[shared]', tests.id('lon1'), 'ios');
select tests.act_as(tests.id('lon2'));
select public.register_push_token('ExponentPushToken[shared]', 'ios');
select tests.as_admin();
select is((select user_id from private.push_tokens where token = 'ExponentPushToken[shared]'), tests.id('lon2'),
  'a phone belongs to whoever signed in last (no pushes for the previous account)');
