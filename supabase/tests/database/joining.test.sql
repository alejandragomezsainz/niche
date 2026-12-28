-- "A new person can apply by each of the three routes and be approved."

select tests.set_id('founder', tests.founder());
select tests.set_id('olga', tests.create_user('Olga', 'Oldgirl'));          -- school member, overlapping years
select tests.attend(tests.id('olga'), tests.any_school(3), 2009, 2014);
select tests.set_id('vera', tests.create_user('Vera', 'Veteran'));          -- same school, long before
select tests.attend(tests.id('vera'), tests.any_school(3), 1980, 1985);

-- Age is checked before anything is stored.
select tests.set_id('kid', tests.create_user('Kid', 'Young', null));
select tests.act_as(tests.id('kid'));
select throws_ok(format($$select public.submit_application('Kid', 'Young', %L, 'school', %s, 2020, 2024, null, 'Mr Smith')$$,
  (current_date - interval '15 years')::date, tests.any_school(3)), 'P0001', 'under_min_age', 'under 16 is refused');
select tests.as_admin();
select is((select count(*)::int from public.profiles where id = tests.id('kid')), 0, 'and nothing about them is stored');

-- Route 1: school, vouched by one member whose years overlap.
select tests.set_id('amy', tests.create_user('Amy', 'Applicant', null));
select tests.act_as(tests.id('amy'));
select tests.set_id('app1', public.submit_application('Amy', 'Applicant', '2000-01-01', 'school', tests.any_school(3), 2010, 2015,
  tests.any_university(1), 'Mrs Professor'));
select is((select status::text from public.applications), 'pending', 'Amy''s request is pending');
select throws_ok($$select count(*) from public.application_recipients$$, '42501', null, 'Amy cannot see who was asked');
select is((select count(*)::int from public.vouches), 0, 'Amy cannot see any answers');
select throws_ok($$select public.submit_application('Amy', 'Applicant', '2000-01-01', 'school', 1, 2010, 2015, null, 'X Y')$$,
  'P0001', 'application_pending', 'only one pending request at a time');
select tests.as_admin();
select is((select array_agg(member_id) from public.application_recipients where application_id = tests.id('app1')),
  array[tests.id('olga')], 'it goes to the member whose years overlap (within 2 years), not the one from 1980');
select is((select count(*)::int from public.notifications where user_id = tests.id('olga') and type = 'vouch_request'), 1,
  'Olga is notified');

select tests.act_as(tests.id('vera'));
select is((select count(*)::int from public.list_vouch_requests()), 0, 'Vera is not asked');
select throws_ok(format('select public.respond_to_application(%L, %L)', tests.id('app1'), 'vouch'), 'P0001', 'not_found',
  'and cannot vouch for a request she was not sent');
select tests.as_admin();

select tests.act_as(tests.id('olga'));
select is((select first_name from public.list_vouch_requests()), 'Amy', 'Olga sees Amy''s request card');
select is((select professor_name from public.list_vouch_requests()), 'Mrs Professor', 'with the professor''s name');
select is(public.respond_to_application(tests.id('app1'), 'vouch'), 'approved', 'one vouch approves a school request');
select tests.as_admin();
select is((select status::text from public.profiles where id = tests.id('amy')), 'active', 'Amy is now a member');
select ok((select membership_number from public.profiles where id = tests.id('amy')) is not null, 'with a membership number');
select is((select is_founding_member from public.profiles where id = tests.id('amy')), true, 'and the founding-member mark');
select is((select count(*)::int from public.notifications where user_id = tests.id('amy') and type = 'approved'), 1, 'Amy is told');

-- School route with nobody else from that school: falls back to everyone at the school, then the founder.
select tests.set_id('ben', tests.create_user('Ben', 'Lonely', null));
select tests.act_as(tests.id('ben'));
select tests.set_id('app2', public.submit_application('Ben', 'Lonely', '1990-01-01', 'school', tests.any_school(7), 2004, 2008,
  null, 'Dr Who'));
select tests.as_admin();
select is((select count(*)::int from public.application_recipients where application_id = tests.id('app2')), 0, 'no member can be asked');
select is((select count(*)::int from public.notifications where user_id = tests.id('founder') and type = 'application_needs_founder'), 1,
  'so the founder is alerted');
select tests.act_as(tests.id('founder'));
select is((select count(*)::int from public.admin_applications() where id = tests.id('app2')), 1, 'it is in the founder''s list');
select lives_ok(format('select public.admin_decide_application(%L, true)', tests.id('app2')), 'the founder approves it');
select tests.as_admin();
select is((select status::text from public.profiles where id = tests.id('ben')), 'active', 'Ben is a member');

select tests.set_id('vic', tests.create_user('Vic', 'Named', null));
select tests.act_as(tests.id('vic'));
select tests.set_id('app3', public.submit_application('Vic', 'Named', '1990-01-01', 'school', tests.any_school(3), 2012, 2016,
  null, 'Prof Old', array['Vera Veteran', 'Una Student', 'Nobody Atall']));
select tests.as_admin();
select is((select reason from public.application_recipients where application_id = tests.id('app3') and member_id = tests.id('vera')),
  'named', '"Know a member?": a named member from the same school is asked directly, even outside the year window');
select is((select count(*)::int from public.application_recipients where application_id = tests.id('app3')), 3,
  'the overlapping members plus the named one; names from other schools or unknown names match nobody');

-- Route 2: university — five members must accept; declines never count.
create temp table u_members as
  select tests.create_user('Uni' || g, 'Member') as id from generate_series(1, 6) g;
grant select on u_members to authenticated;
select tests.attend(id, tests.any_university(4), 2012, 2016) from u_members;
select tests.set_id('una', tests.create_user('Una', 'Student', null));
select tests.act_as(tests.id('una'));
select tests.set_id('app4', public.submit_application('Una', 'Student', '2002-02-02', 'university', tests.any_university(4), 2020, 2024));
select tests.as_admin();
select is((select count(*)::int from public.application_recipients where application_id = tests.id('app4')), 6,
  'a university request goes to every member from that university');

create function tests.answer(p_uid uuid, p_app uuid, p_decision public.vouch_decision) returns text language plpgsql as $$
declare r text;
begin
  perform tests.act_as(p_uid);
  r := public.respond_to_application(p_app, p_decision);
  perform tests.as_admin();
  return r;
end $$;
select is(tests.answer((select id from u_members offset 0 limit 1), tests.id('app4'), 'decline'), 'recorded', 'one member declines');
select is((select array_agg(r) from (select tests.answer(id, tests.id('app4'), 'vouch') r from (select id from u_members offset 1 limit 4) x) y),
  array['recorded', 'recorded', 'recorded', 'recorded'], 'four acceptances are not enough');
select is((select status::text from public.applications where id = tests.id('app4')), 'pending', 'still pending after four');
select is(tests.answer((select id from u_members offset 5 limit 1), tests.id('app4'), 'vouch'), 'approved', 'the fifth acceptance approves');
select is((select status::text from public.profiles where id = tests.id('una')), 'active', 'Una is a member');

-- Route 3: a Key.
select tests.set_id('kay', tests.create_user('Kay', 'Keyholder'));
update public.profile_private set keys_granted = 3 where user_id = tests.id('kay');
select tests.act_as(tests.id('amy'));
select throws_ok('select public.create_key()', 'P0001', 'no_keys_left', 'a new Guest has no Keys to give');
select tests.as_admin();
select tests.act_as(tests.id('kay'));
select tests.set_id('key1', (select id from public.create_key()));
select is(public.my_keys_remaining(), 2, 'creating a Key uses one up');
select tests.as_admin();

select tests.set_id('ken', tests.create_user('Ken', 'Invited', null));
select tests.act_as(tests.id('ken'));
select is(public.redeem_key('WRONGKEY', 'Ken', 'Invited', '1999-09-09', tests.any_school(1), 2010, 2015), null,
  'a wrong code is refused (nothing comes back)');
select tests.as_admin();
select is((select count(*)::int from private.key_attempts where user_id = tests.id('ken')), 1,
  'and the wrong guess is counted towards the limit');
select tests.act_as(tests.id('ken'));
select lives_ok(format($$select public.redeem_key(%L, 'Ken', 'Invited', '1999-09-09', %s, 2010, 2015)$$,
  tests.key_code(tests.id('key1')), tests.any_school(1)), 'a valid Key lets Ken in');
select tests.as_admin();
select is((select status::text from public.profiles where id = tests.id('ken')), 'active', 'Ken is a member at once');
select is((select count(*)::int from public.affiliations where user_id = tests.id('ken')), 1, 'with the school he gave');

select tests.set_id('kim', tests.create_user('Kim', 'Second', null));
select tests.act_as(tests.id('kim'));
select is(public.redeem_key(tests.key_code(tests.id('key1')), 'Kim', 'Second', '1999-09-09', tests.any_school(1), 2010, 2015), null,
  'a Key works only once');
select tests.as_admin();
select tests.act_as(tests.id('kay'));
select tests.set_id('key2', (select id from public.create_key()));
select tests.as_admin();
update public.invite_keys set expires_at = now() - interval '1 minute' where id = tests.id('key2');
select tests.act_as(tests.id('kim'));
select is(public.redeem_key(tests.key_code(tests.id('key2')), 'Kim', 'Second', '1999-09-09', tests.any_school(1), 2010, 2015), null,
  'an expired Key is refused');
select tests.as_admin();
insert into private.key_attempts (user_id) select tests.id('kim') from generate_series(1, 10);
select tests.act_as(tests.id('kim'));
select throws_ok($$select public.redeem_key('ANYTHING', 'Kim', 'Second', '1999-09-09', 1, 2010, 2015)$$,
  'P0001', 'too_many_attempts', 'guessing Keys is limited to 10 tries an hour');
select tests.as_admin();

-- Rejection and re-applying.
select tests.set_id('rob', tests.create_user('Rob', 'Refused', null));
select tests.act_as(tests.id('rob'));
select tests.set_id('app5', public.submit_application('Rob', 'Refused', '1990-01-01', 'school', tests.any_school(9), 2004, 2008, null, 'Ms Q'));
select tests.as_admin();
select tests.act_as(tests.id('founder'));
select public.admin_decide_application(tests.id('app5'), false);
select tests.as_admin();
select tests.act_as(tests.id('rob'));
select throws_ok($$select public.submit_application('Rob', 'Refused', '1990-01-01', 'school', 9, 2004, 2008, null, 'Ms Q')$$,
  'P0001', 'reapply_later', 'a rejected person must wait before applying again');
select throws_ok($$select public.redeem_key('ANYTHING', 'Rob', 'Refused', '1990-01-01', 9, 2004, 2008)$$,
  'P0001', 'reapply_later', 'or before using a Key');
select tests.as_admin();
update public.profiles set status_changed_at = now() - interval '91 days' where id = tests.id('rob');
select tests.act_as(tests.id('rob'));
select lives_ok(format($$select public.submit_application('Rob', 'Refused', '1990-01-01', 'school', %s, 2004, 2008, null, 'Ms Q')$$,
  tests.any_school(9)), 'after 90 days they can apply again');
select tests.as_admin();

select tests.act_as(tests.id('amy'));
select throws_ok($$select public.submit_application('Amy', 'Applicant', '2000-01-01', 'school', 1, 2010, 2015, null, 'Mrs P')$$,
  'P0001', 'already_member', 'a member cannot apply again');
select throws_ok(format('select public.admin_decide_application(%L, true)', tests.id('app5')), 'P0001', 'founder_only',
  'only the founder can approve or reject');
select tests.as_admin();

select is((select count(*)::int from public.profiles where status = 'active' and membership_number is null and account_kind = 'real'),
  0, 'every real member has a membership number');
select is((select count(distinct membership_number)::int from public.profiles where membership_number is not null),
  (select count(*)::int from public.profiles where membership_number is not null), 'membership numbers are unique');
