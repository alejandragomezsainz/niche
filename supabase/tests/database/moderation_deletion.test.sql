-- "A member can report, block, log out and delete their account." Plus the founder's tools.

select tests.set_id('founder', tests.founder());
select tests.set_id('alice', tests.create_user('Alice', 'Reporter'));
select tests.set_id('bob', tests.create_user('Bob', 'Offender'));
select tests.set_id('carol', tests.create_user('Carol', 'Second'));
select tests.befriend(tests.id('alice'), tests.id('bob'));
select tests.befriend(tests.id('carol'), tests.id('bob'));
select tests.upload('posts', tests.id('bob'), 'bad.jpg');
select tests.upload('midnight', tests.id('bob'), 'badnight.jpg');
select tests.act_as(tests.id('bob'));
select tests.set_id('bad', public.create_post('photo', tests.id('bob') || '/bad.jpg', null, 'Look', null, 'all'));
select tests.set_id('badnight', public.create_midnight_post('photo', tests.id('bob') || '/badnight.jpg', null, null));
select throws_ok($$select public.add_comment((select id from public.posts limit 1), 'you fucking idiot')$$, 'P0001', 'text_not_allowed',
  'abusive words are refused');
select lives_ok($$select public.add_comment((select id from public.posts limit 1), 'Weekend in Scunthorpe')$$,
  'ordinary words that contain a bad word are fine');
select tests.as_admin();

-- Reporting.
select tests.act_as(tests.id('alice'));
select lives_ok(format('select public.report_content(%L, %L, %L, %L)', 'post', tests.id('bad'), 'harassment', 'Not nice'), 'Alice reports a post');
select lives_ok(format('select public.report_content(%L, %L, %L)', 'midnight_post', tests.id('badnight'), 'sexual'), 'and an After Midnight post');
select throws_ok(format('select public.report_content(%L, %L, %L)', 'post', tests.id('bad'), 'made-up-reason'), '23514', null,
  'reasons come from a fixed list');
select tests.as_admin();
select is((select count(*)::int from public.notifications where user_id = tests.id('founder') and type = 'report'), 2,
  'the founder is alerted to every report');
select is((select hidden_at from public.midnight_posts where id = tests.id('badnight')) is null, true, 'one report does not hide a post');
select tests.act_as(tests.id('carol'));
select public.report_content('midnight_post', tests.id('badnight'), 'sexual');
select tests.as_admin();
select is((select hidden_at from public.midnight_posts where id = tests.id('badnight')) is not null, true,
  'two reports hide an After Midnight post until the founder looks');
select tests.act_as(tests.id('alice'));
select is((select count(*)::int from public.midnight_posts), 0, 'friends no longer see it');
select tests.as_admin();

-- Only the founder can use the admin tools.
create function tests.all_admin_refused(p_uid uuid) returns setof text language plpgsql as $$
declare q text;
begin
  perform tests.act_as(p_uid);
  foreach q in array array[
    'select public.admin_applications()', 'select public.admin_reports()', 'select public.admin_members()',
    'select public.admin_check_ins()', 'select public.admin_send_test_push()',
    format('select public.admin_resolve_report(%L, %L)', gen_random_uuid(), 'dismiss'),
    format('select public.admin_set_member_status(%L, %L)', gen_random_uuid(), 'suspended'),
    format('select public.admin_decide_application(%L, true)', gen_random_uuid()),
    'select public.admin_upsert_place(null, ''X'', 1, ''venue'', 0, 0)',
    'select public.admin_upsert_destination(null, ''X'')',
    format('select public.admin_publish_plan(1, current_date, %L, %L)', gen_random_uuid(), gen_random_uuid()),
    format('select public.admin_reverse_check_in(%L)', gen_random_uuid())] loop
    return next throws_ok(q, 'P0001', 'founder_only', 'a member cannot run: ' || q);
  end loop;
  perform tests.as_admin();
end $$;
select tests.all_admin_refused(tests.id('alice'));

-- The founder acts on the reports.
select tests.act_as(tests.id('founder'));
select is((select count(*)::int from public.admin_reports()), 3, 'three open reports');
select is((select report_count from public.admin_reports() where target_id = tests.id('badnight') limit 1), 2, 'two about the same post');
select lives_ok(format('select public.admin_resolve_report(%L, %L)',
  (select id from public.admin_reports() where target_id = tests.id('bad')), 'remove'), 'the founder removes the post');
select lives_ok(format('select public.admin_resolve_report(%L, %L)',
  (select id from public.admin_reports() where target_id = tests.id('badnight') limit 1), 'suspend'),
  'and suspends Bob over the After Midnight post');
select is((select count(*)::int from public.admin_reports()), 0, 'no reports left open');
select tests.as_admin();
select is((select removed_at is not null from public.posts where id = tests.id('bad')), true, 'the post is taken down');
select is((select count(*)::int from private.storage_deletions where path = tests.id('bob') || '/bad.jpg'), 1, 'its file is queued for deletion');
select is((select count(*)::int from public.midnight_posts where id = tests.id('badnight')), 0, 'the After Midnight post is deleted');
select is((select status::text from public.profiles where id = tests.id('bob')), 'suspended', 'Bob is suspended');
select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.profiles where id <> tests.id('bob')), 0, 'a suspended member sees no one');
select tests.as_admin();
select is((select count(*)::int from private.audit_log where action like 'report_%'), 2, 'every decision is logged');

-- Deleting an account.
select tests.upload('avatars', tests.id('alice'), 'face.jpg');
select tests.upload('posts', tests.id('alice'), 'mine.jpg');
update public.profiles set photo_path = tests.id('alice') || '/face.jpg' where id = tests.id('alice');
update public.profile_private set keys_granted = 3 where user_id = tests.id('alice');
select tests.act_as(tests.id('alice'));
select public.create_post('photo', tests.id('alice') || '/mine.jpg', null, null, null, 'all');
select public.create_key();
select tests.as_admin();
insert into public.applications (id, user_id, route, institution_id, year_from, year_to)
values ('00000000-0000-0000-0000-00000000a991', tests.id('carol'), 'school', 1, 2000, 2004);
insert into public.vouches (application_id, member_id, decision) values ('00000000-0000-0000-0000-00000000a991', tests.id('alice'), 'vouch');

select tests.act_as(tests.id('alice'));
select throws_ok(format('select public.service_delete_account_data(%L)', tests.id('alice')), '42501', null,
  'the app cannot call the deletion directly (it goes through the delete-account function, which checks the login)');
select tests.as_admin();
select set_config('role', 'service_role', true);
select is((public.service_delete_account_data(tests.id('alice')) ->> 'deleted')::boolean, true, 'the server deletes Alice''s data');
select throws_ok(format('select public.service_delete_account_data(%L)', tests.id('founder')), 'P0001', 'founder_cannot_delete',
  'the founder account cannot be deleted this way');
select tests.as_admin();
select is((select count(*)::int from public.profiles where id = tests.id('alice')), 0, 'her profile is gone');
select is((select count(*)::int from public.posts where author_id = tests.id('alice')), 0, 'her posts are gone');
select is((select count(*)::int from public.friendships where tests.id('alice') in (user_a, user_b)), 0, 'her friendships are gone');
select is((select count(*)::int from public.reports where reporter_id = tests.id('alice')), 0, 'reports keep no link to her');
select is((select count(*)::int from public.reports), 3, 'but the reports themselves stay for the record');
select is((select array_agg(path order by path) from private.storage_deletions where reason = 'account_deleted'),
  array[tests.id('alice') || '/face.jpg', tests.id('alice') || '/mine.jpg'], 'every one of her files is queued for deletion');
select is((select count(*)::int from public.invite_keys where redeemed_at is null and cancelled_at is null), 0, 'her unused Keys stop working');
select is((select member_id from public.vouches where application_id = '00000000-0000-0000-0000-00000000a991'), null,
  'a vouch she gave stays counted, without her name');
