-- Rule 4: After Midnight media is deleted from storage at expiry, not just hidden.
-- (This file checks the database side: the post row goes and every file is queued.
--  tests/integration/janitor.test.ts checks the files really leave Storage.)

select tests.set_id('alice', tests.create_user('Alice', 'Night'));
select tests.set_id('bob', tests.create_user('Bob', 'Friend'));
select tests.set_id('tess', tests.create_user('Tess', 'Tester', 'active', 'test'));
select tests.befriend(tests.id('alice'), tests.id('bob'));
select tests.upload('midnight', tests.id('alice'), 'v.mp4');
select tests.upload('midnight', tests.id('alice'), 'v-thumb.jpg');
select tests.upload('midnight', tests.id('alice'), 'short.jpg');
select tests.upload('midnight', tests.id('tess'), 'quick.jpg');

select tests.act_as(tests.id('alice'));
select tests.set_id('night', public.create_midnight_post('video', tests.id('alice') || '/v.mp4', tests.id('alice') || '/v-thumb.jpg', null));
select tests.set_id('short', public.create_midnight_post('photo', tests.id('alice') || '/short.jpg', null, null, true));
select tests.as_admin();
select tests.act_as(tests.id('tess'));
select tests.set_id('quick', public.create_midnight_post('photo', tests.id('tess') || '/quick.jpg', null, null, true));
select tests.as_admin();

select is((select round(extract(epoch from expires_at - created_at) / 60)::int from public.midnight_posts where id = tests.id('night')),
  240, 'an After Midnight post lives four hours');
select is((select round(extract(epoch from expires_at - created_at) / 60)::int from public.midnight_posts where id = tests.id('short')),
  240, 'a real member cannot shorten the lifetime to dodge the rule');
select is((select round(extract(epoch from expires_at - created_at) / 60)::int from public.midnight_posts where id = tests.id('quick')),
  10, 'a test account can use the 10-minute lifetime to watch deletion happen');

-- Four hours later (simulated): hidden immediately, even before the job runs.
update public.midnight_posts set created_at = now() - interval '4 hours 1 minute', expires_at = now() - interval '1 minute'
where id = tests.id('night');
select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.midnight_posts where id = tests.id('night')), 0, 'expired: the friend can no longer see it');
select tests.as_admin();
select tests.act_as(tests.id('alice'));
select is((select count(*)::int from public.midnight_posts where id = tests.id('night')), 0, 'expired: not even the author sees it');
select tests.as_admin();

-- The job removes the row and queues every file for deletion from Storage.
select is(private.expire_midnight_posts(), 1, 'the expiry job removes exactly the one expired post');
select is((select count(*)::int from public.midnight_posts where id = tests.id('night')), 0, 'the post row is deleted from the database');
select is((select array_agg(path order by path) from private.storage_deletions where bucket = 'midnight' and done_at is null),
  array[tests.id('alice') || '/v-thumb.jpg', tests.id('alice') || '/v.mp4'], 'the video and its thumbnail are queued for deletion');
select is((select reason from private.midnight_deletion_log where post_id = tests.id('night')), 'expired', 'the deletion is logged (without the content)');
select is((select count(*)::int from public.midnight_posts where id in (tests.id('short'), tests.id('quick'))), 2, 'live posts are untouched');

select tests.act_as(tests.id('bob'));
select is((select count(*)::int from storage.objects where bucket_id = 'midnight' and name like tests.id('alice') || '/v%'), 0,
  'the friend cannot open the files any more, even before they leave Storage');
select tests.as_admin();

-- The janitor function claims the queue, deletes the files, and marks them done.
select is((select count(*)::int from public.service_claim_storage_deletions(100)), 2, 'the janitor claims both files');
select lives_ok($$select public.service_complete_storage_deletions((select array_agg(id) from private.storage_deletions))$$, 'and marks them deleted');
select is((select count(*)::int from private.storage_deletions where done_at is null), 0, 'nothing is left in the queue');

-- The daily audit catches any file that somehow outlived its post.
insert into storage.objects (bucket_id, name, owner_id, created_at)
values ('midnight', tests.id('alice') || '/stray.jpg', tests.id('alice')::text, now() - interval '5 hours');
select private.daily_tick();
select is((select count(*)::int from private.storage_deletions where path = tests.id('alice') || '/stray.jpg' and done_at is null), 1,
  'the daily audit queues a stray After Midnight file for deletion');

-- Deleting early works too.
select tests.act_as(tests.id('alice'));
select lives_ok(format('select public.delete_midnight_post(%L)', tests.id('short')), 'the author can delete early');
select tests.as_admin();
select is((select count(*)::int from private.storage_deletions where path = tests.id('alice') || '/short.jpg'), 1, 'and its file is queued');

-- The app cannot change the expiry or the queue itself.
select tests.act_as(tests.id('alice'));
select throws_ok(format('update public.midnight_posts set expires_at = now() + interval %L where id = %L', '10 days', tests.id('quick')),
  '42501', null, 'nobody can extend a post''s life');
select throws_ok($$select count(*) from private.storage_deletions$$, '42501', null, 'the deletion queue is not reachable from the app');
select throws_ok($$select public.service_claim_storage_deletions(10)$$, '42501', null, 'only the server can run the janitor');
select tests.as_admin();
