-- Test and review accounts never meet real members; the founder sees everyone.

select tests.set_id('founder', tests.founder());
select tests.set_id('real', tests.create_user('Rita', 'Real'));
select tests.set_id('test', tests.create_user('Tom', 'Test', 'active', 'test'));
select tests.set_id('review', tests.create_user('Apple', 'Reviewer', 'active', 'review'));
select tests.befriend(tests.id('real'), tests.id('test'));  -- even if a friendship row somehow existed
select tests.upload('posts', tests.id('real'), 'r.jpg');
insert into public.posts (author_id, media_type, media_path) values (tests.id('real'), 'photo', tests.id('real') || '/r.jpg');

select is((select membership_number from public.profiles where id = tests.id('test')), null, 'test accounts get no membership number');
select is((select membership_number from public.profiles where id = tests.id('review')), null, 'nor do review accounts');

select tests.act_as(tests.id('test'));
select is((select count(*)::int from public.profiles where id = tests.id('real')), 0, 'a test account cannot see real members');
select is((select count(*)::int from public.feed()), 0, 'or their posts');
select tests.as_admin();
select tests.act_as(tests.id('review'));
select is((select count(*)::int from public.profiles where id in (tests.id('real'), tests.id('test'))), 0,
  'the review account sees no real or test members');
select is((select count(*)::int from public.search_members('Rita')), 0, 'and cannot find them');
select tests.as_admin();
select tests.act_as(tests.id('real'));
select is((select count(*)::int from public.profiles where id in (tests.id('test'), tests.id('review'))), 0,
  'real members never see test or review accounts');
select tests.as_admin();
select tests.act_as(tests.id('founder'));
select is((select count(*)::int from public.profiles where id in (tests.id('real'), tests.id('test'), tests.id('review'))), 3,
  'the founder sees all three');
select tests.as_admin();

-- Accounts are marked by email before they apply (scripts/create-test-account.ts).
insert into private.account_kind_overrides (email, kind) values ('reviewer@example.test', 'review');
insert into auth.users (id, email, aud, role) values ('00000000-0000-0000-0000-0000000000aa', 'reviewer@example.test', 'authenticated', 'authenticated');
select tests.act_as('00000000-0000-0000-0000-0000000000aa');
select public.submit_application('Apple', 'Review', '1990-01-01', 'school', tests.any_school(1), 2004, 2008, null, 'Prof X');
select tests.as_admin();
select is((select account_kind::text from public.profiles where id = '00000000-0000-0000-0000-0000000000aa'), 'review',
  'an email marked for review becomes a review account when it applies');
select is((select count(*)::int from public.application_recipients ar join public.applications a on a.id = ar.application_id
           where a.user_id = '00000000-0000-0000-0000-0000000000aa' and ar.member_id = tests.id('real')), 0,
  'its request is never sent to real members');
