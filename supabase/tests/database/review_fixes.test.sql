-- Gaps found by the independent privacy review (December 2026), each tried as an attack and refused.
select tests.set_id('founder', tests.founder());
select tests.set_id('olga', tests.create_user('Olga', 'Voucher'));
select tests.set_id('ana', tests.create_user('Ana', 'Applicant', 'pending'));
select tests.set_id('mia', tests.create_user('Mia', 'Member'));
select tests.set_id('tess', tests.create_user('Tess', 'Tester', 'active', 'test'));
select tests.set_id('rev', tests.create_user('Rev', 'Reviewer', 'active', 'review'));
select tests.set_id('sus', tests.create_user('Sus', 'Pended', 'suspended'));
insert into public.applications (user_id, route, institution_id, year_from, year_to, status, decided_by, decision_source)
values (tests.id('ana'), 'school', tests.any_school(1), 2008, 2013, 'pending', tests.id('olga'), 'vouch');

-- 1. An applicant never learns who vouched for or accepted them.
select tests.act_as(tests.id('ana'));
select throws_ok('select decided_by from public.applications', '42501', null, 'an applicant cannot read who decided their application');
select is((select count(*)::int from public.applications), 1, 'but still reads the rest of their own application');

-- 2. Nobody can hide from the founder by blocking them.
select tests.act_as(tests.id('mia'));
select throws_ok(format('select public.block_member(%L)', tests.id('founder')), 'P0001', 'cannot_block_founder', 'members cannot block the founder');

-- 4. Blocking works only on people you can already see, and the list never shows other cohorts.
select tests.act_as(tests.id('tess'));
select throws_ok(format('select public.block_member(%L)', tests.id('rev')), 'P0001', 'not_found', 'a test account cannot block (and so name) the review account');
select throws_ok(format('select public.block_member(%L)', tests.id('ana')), 'P0001', 'not_found', 'nor an applicant');
select is((select count(*)::int from public.list_blocked()), 0, 'its blocked list stays empty');
select tests.act_as(tests.id('mia'));
select lives_ok(format('select public.block_member(%L)', tests.id('olga')), 'a member can still block a member');
select lives_ok(format('select public.block_member(%L)', tests.id('olga')), 'twice, harmlessly');
select is((select count(*)::int from public.list_blocked()), 1, 'and sees them in the list');
select tests.as_admin();

-- 3. Most visited never counts your own check-ins, needs different people, and ignores suspended members.
select tests.set_id('bar', tests.place('Review Bar', 'Madrid', 40.42, -3.70));
select tests.set_id('x1', tests.create_user('Xavi', 'One'));
select tests.set_id('x2', tests.create_user('Xavi', 'Two'));
select tests.share_location(v) from tests.ids where k in ('mia', 'x1', 'x2', 'sus');
insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time) values
  (tests.id('mia'), tests.id('bar'), current_date - 1, 5, true),
  (tests.id('mia'), tests.id('bar'), current_date, 5, true),
  (tests.id('x1'), tests.id('bar'), current_date, 5, true),
  (tests.id('sus'), tests.id('bar'), current_date, 5, true);
select tests.act_as(tests.id('mia'));
select is((select count(*)::int from public.most_visited() where place_id = tests.id('bar')), 0,
  'your own check-ins and a suspended member''s do not lift a place over the minimum');
select tests.as_admin();
insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time) values
  (tests.id('x1'), tests.id('bar'), current_date - 1, 5, true),
  (tests.id('x1'), tests.id('bar'), current_date - 2, 5, true);
select tests.act_as(tests.id('mia'));
select is((select count(*)::int from public.most_visited() where place_id = tests.id('bar')), 0,
  'one person checking in three times is still one person');
select tests.as_admin();
insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time)
select v, tests.id('bar'), current_date, 5, true from tests.ids where k in ('x2', 'olga');
select tests.share_location(tests.id('olga'));
select tests.act_as(tests.id('x2'));
select is((select count(*)::int from public.most_visited() where place_id = tests.id('bar')), 1,
  'three other people make it a most-visited place');
select tests.as_admin();

-- 6. Rule 1: a suspended member sees only decisions about their own application.
insert into public.notifications (user_id, type, payload) values
  (tests.id('sus'), 'vouch_request', '{"route": "school"}'),
  (tests.id('sus'), 'weekly_plan', '{"city_name": "Madrid"}'),
  (tests.id('sus'), 'rejected', '{}');
select tests.act_as(tests.id('sus'));
select is((select array_agg(type)::text from public.notifications), '{rejected}', 'a suspended member sees no other notifications');

-- 7. Test and review accounts never see the founder (a real member); the founder sees everyone.
select tests.act_as(tests.id('rev'));
select is((select count(*)::int from public.profiles where id = tests.id('founder')), 0, 'the review account cannot see the founder');
select is((select count(*)::int from public.search_members('Founder')), 0, 'or find them');
select throws_ok(format('select public.send_friend_request(%L)', tests.id('founder')), 'P0001', null, 'or send them a friend request');
select tests.act_as(tests.id('founder'));
select is((select count(*)::int from public.profiles where id in (tests.id('rev'), tests.id('tess'))), 2, 'the founder still sees test and review accounts');

-- Hardening: members cannot run server-only private functions.
select tests.act_as(tests.id('mia'));
select throws_ok($$select private.secret('cron_secret')$$, '42501', null, 'members cannot read Vault secrets');
select throws_ok(format('select private.activate_member(%L)', tests.id('ana')), '42501', null, 'members cannot activate anyone');
select tests.as_admin();

-- Hardening: a file queued for deletion again gets fresh retries.
insert into private.storage_deletions (bucket, path, reason, attempts, done_at, last_error)
values ('posts', 'someone/old.jpg', 'test', 10, now(), 'gave up');
select private.queue_storage_deletion('posts', 'someone/old.jpg', 'again');
select is((select attempts from private.storage_deletions where path = 'someone/old.jpg'), 0, 'a re-queued file is retried from scratch');

-- Second review: counts never move when you block or unblock someone (or they would show who is counted).
select tests.as_admin();
select tests.set_id('t', tests.create_user('Tara', 'Target'));
select tests.set_id('tf', tests.create_user('Theo', 'Friend'));
select tests.set_id('probe', tests.create_user('Pia', 'Probe'));
select tests.befriend(tests.id('t'), tests.id('tf'));
select tests.act_as(tests.id('probe'));
select is((select friend_count from public.profile_summary(tests.id('t'))), 1, 'a profile shows its friend count');
select public.block_member(tests.id('tf'));
select is((select friend_count from public.profile_summary(tests.id('t'))), 1, 'blocking one of their friends does not change it');
select public.unblock_member(tests.id('tf'));
select tests.as_admin();
insert into public.destinations (id, name, category) values ('00000000-0000-0000-0000-0000000000d1', 'Review Paris', 'city');
insert into public.destination_going (destination_id, user_id) values ('00000000-0000-0000-0000-0000000000d1', tests.id('tf'));
select tests.act_as(tests.id('probe'));
select public.block_member(tests.id('tf'));
select is((select going_count from public.destinations_ranked() where id = '00000000-0000-0000-0000-0000000000d1'), 1,
  'blocking someone does not show whether they are going somewhere');
select public.unblock_member(tests.id('tf'));
select tests.as_admin();
insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time)
select tests.id('tf'), tests.id('bar'), current_date, 5, true;
select tests.share_location(tests.id('tf'));
select tests.act_as(tests.id('probe'));
select is((select visit_count from public.most_visited() where place_id = tests.id('bar')), 5,
  'most visited counts people, not check-ins (5 active people who share have been)');
select public.block_member(tests.id('tf'));
select is((select visit_count from public.most_visited() where place_id = tests.id('bar')), 5, 'and blocking one of them does not change it');
select public.unblock_member(tests.id('tf'));

-- Nobody is told about someone they cannot see: the founder's likes never reach test or review accounts.
select tests.as_admin();
select tests.upload('posts', tests.id('tess'), 'tess.jpg');
insert into public.posts (author_id, media_type, media_path) values (tests.id('tess'), 'photo', tests.id('tess') || '/tess.jpg');
select tests.act_as(tests.id('founder'));
select public.toggle_like((select id from public.posts where author_id = tests.id('tess')));
select throws_ok(format('select public.send_friend_request(%L)', tests.id('tess')), 'P0001', 'not_found',
  'the founder cannot send a friend request to a test account');
select tests.as_admin();
select is((select count(*)::int from public.notifications where user_id = tests.id('tess')), 0, 'the test account gets no notification naming the founder');
select is((select count(*)::int from private.push_outbox where user_id = tests.id('tess')), 0, 'and no push');

-- An expired Key that was never used gives its place back.
update public.profile_private set keys_granted = 3 where user_id = tests.id('mia');
select tests.act_as(tests.id('mia'));
select tests.set_id('k', (select id from public.create_key()));
select tests.as_admin();
update public.invite_keys set expires_at = now() - interval '1 day' where id = tests.id('k');
select is(private.keys_remaining(tests.id('mia')), 3, 'an expired, unused Key no longer counts against you');

-- The weekly plan appears on Thursday at 09:00 in its city, not when the founder saves it.
select tests.set_id('restaurant', tests.place('Review Dinner', 'Madrid', 40.41, -3.70, 10, 'restaurant'));
select tests.act_as(tests.id('founder'));
select tests.set_id('plan', public.admin_publish_plan(tests.city('Madrid'), (current_date + 7), tests.id('restaurant'), tests.id('bar')));
select tests.as_admin();
select is((select (published_at at time zone 'Europe/Madrid') from public.weekly_plans where id = tests.id('plan')),
  (date_trunc('week', current_date + 7)::date + 3) + time '09:00', 'next week''s plan goes live on Thursday at 09:00 Madrid time');

-- Third review: being blocked does not move counts either (they would show what the blocker hides).
select tests.as_admin();
select tests.act_as(tests.id('tf'));
select public.block_member(tests.id('probe'));
select tests.act_as(tests.id('probe'));
select is((select friend_count from public.profile_summary(tests.id('t'))), 1, 'a friend count includes someone who blocked you');
select is((select going_count from public.destinations_ranked() where id = '00000000-0000-0000-0000-0000000000d1'), 1,
  'and so does a destination count');
select tests.as_admin();

-- Unfriending people you know were somewhere does not unmask a stranger in "Most visited".
select tests.set_id('bar2', tests.place('Review Club', 'Madrid', 40.43, -3.69, 15, 'venue'));
select tests.set_id('f1', tests.create_user('Fay', 'One'));
select tests.set_id('f2', tests.create_user('Fay', 'Two'));
select tests.set_id('stranger', tests.create_user('Sam', 'Stranger'));
select tests.befriend(tests.id('probe'), tests.id('f1'));
select tests.befriend(tests.id('probe'), tests.id('f2'));
select tests.share_location(v) from tests.ids where k in ('f1', 'f2', 'stranger');
insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time)
select v, tests.id('bar2'), current_date, 5, true from tests.ids where k in ('f1', 'f2', 'stranger');
select tests.act_as(tests.id('probe'));
select public.remove_friend(tests.id('f1'));
select public.block_member(tests.id('f2'));
select is((select count(*)::int from public.most_visited() where place_id = tests.id('bar2')), 0,
  'people you were friends with this week still do not count as strangers');
select tests.as_admin();

-- Liking and unliking again and again notifies the author once.
select tests.upload('posts', tests.id('t'), 't.jpg');
insert into public.posts (author_id, media_type, media_path) values (tests.id('t'), 'photo', tests.id('t') || '/t.jpg');
select tests.befriend(tests.id('t'), tests.id('probe'));
select tests.act_as(tests.id('probe'));
select public.toggle_like((select id from public.posts where author_id = tests.id('t'))) from generate_series(1, 5);
select tests.as_admin();
select is((select count(*)::int from public.notifications where user_id = tests.id('t') and type = 'like'), 1,
  'five likes and unlikes make one notification');

-- Members never see who saved the weekly plan.
select tests.act_as(tests.id('mia'));
select ok(coalesce((select not (plan ? 'created_by') from public.current_plan()), true), 'the plan does not say who saved it');
