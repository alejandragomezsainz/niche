-- Rule 3: friends-only posts and all After Midnight posts are readable only by accepted friends.

select tests.set_id('alice', tests.create_user('Alice', 'Author'));
select tests.set_id('bob', tests.create_user('Bob', 'Friend'));
select tests.set_id('carol', tests.create_user('Carol', 'Stranger'));
select tests.set_id('dan', tests.create_user('Dan', 'Requested'));
select tests.befriend(tests.id('alice'), tests.id('bob'));
insert into public.friendships (user_a, user_b, status, requested_by)
values (least(tests.id('alice'), tests.id('dan')), greatest(tests.id('alice'), tests.id('dan')), 'requested', tests.id('dan'));

select tests.upload('posts', tests.id('alice'), 'open.jpg');
select tests.upload('posts', tests.id('alice'), 'close.jpg');
select tests.upload('posts', tests.id('alice'), 'close-thumb.jpg');
select tests.upload('midnight', tests.id('alice'), 'night.jpg');

select tests.act_as(tests.id('alice'));
select tests.set_id('open', public.create_post('photo', tests.id('alice') || '/open.jpg', null, 'Open to all', null, 'all'));
select tests.set_id('close', public.create_post('photo', tests.id('alice') || '/close.jpg', tests.id('alice') || '/close-thumb.jpg',
                                                'Friends only', null, 'friends'));
select tests.set_id('night', public.create_midnight_post('photo', tests.id('alice') || '/night.jpg', null, 'Late'));
select throws_ok(format('select public.create_post(%L, %L, null, null, null, %L)', 'photo', tests.id('bob') || '/x.jpg', 'all'),
  'P0001', 'media_invalid', 'you cannot post a file that is not yours');
select tests.as_admin();

select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.posts), 2, 'a friend sees both posts');
select is((select count(*)::int from public.feed()), 2, 'both are in the friend''s feed');
select is((select count(*)::int from public.midnight_posts), 1, 'a friend sees the After Midnight post');
select is((select count(*)::int from storage.objects where bucket_id = 'posts'), 3, 'a friend can open the friends-only files');
select is((select count(*)::int from storage.objects where bucket_id = 'midnight'), 1, 'a friend can open the After Midnight file');
select lives_ok(format('select public.add_comment(%L, %L)', tests.id('close'), 'Nice'), 'a friend can comment on a friends-only post');
select lives_ok(format('select public.toggle_like(%L)', tests.id('close')), 'a friend can like a friends-only post');
select tests.as_admin();

create function tests.stranger_sees(p_uid uuid, p_who text) returns setof text language plpgsql as $$
begin
  perform tests.act_as(p_uid);
  return next is((select array_agg(id) from public.posts), array[tests.id('open')], p_who || ': sees only the public post');
  return next is((select array_agg(id) from public.feed()), array[tests.id('open')], p_who || ': feed has only the public post');
  return next is((select count(*)::int from public.feed(p_author => tests.id('alice'))), 1, p_who || ': profile grid has only the public post');
  return next is((select post_count from public.profile_summary(tests.id('alice'))), 1, p_who || ': post count does not reveal the hidden post');
  return next is((select count(*)::int from public.midnight_posts), 0, p_who || ': sees no After Midnight post');
  return next is((select count(*)::int from public.midnight_feed()), 0, p_who || ': After Midnight is empty');
  return next is((select array_agg(name) from storage.objects where bucket_id = 'posts'),
                 array[tests.id('alice') || '/open.jpg'], p_who || ': can open only the public post''s file');
  return next is((select count(*)::int from storage.objects where bucket_id = 'midnight'), 0, p_who || ': cannot open the After Midnight file');
  return next is((select count(*)::int from public.comments), 0, p_who || ': cannot read comments on the friends-only post');
  return next is((select count(*)::int from public.post_comments(tests.id('close'))), 0, p_who || ': comment list is empty');
  return next is((select count(*)::int from public.post_likes), 0, p_who || ': cannot see likes on the friends-only post');
  return next throws_ok(format('select public.toggle_like(%L)', tests.id('close')), 'P0001', 'not_found', p_who || ': cannot like it');
  return next throws_ok(format('select public.add_comment(%L, %L)', tests.id('close'), 'hi'), 'P0001', 'not_found', p_who || ': cannot comment on it');
  return next throws_ok(format('select public.report_content(%L, %L, %L)', 'post', tests.id('close'), 'spam'),
                        'P0001', 'not_found', p_who || ': cannot even report it (it does not exist for them)');
  return next throws_ok(format('select public.report_content(%L, %L, %L)', 'midnight_post', tests.id('night'), 'spam'),
                        'P0001', 'not_found', p_who || ': cannot report the After Midnight post');
  return next is(public.report_screenshot(array[tests.id('night')]), 0, p_who || ': cannot trigger a screenshot alert');
  perform tests.as_admin();
end $$;

select tests.stranger_sees(tests.id('carol'), 'a non-friend');
select tests.stranger_sees(tests.id('dan'), 'someone with a pending request');

-- The friend's screenshot does alert Alice.
select tests.act_as(tests.id('bob'));
select is(public.report_screenshot(array[tests.id('night')]), 1, 'a friend''s screenshot is reported');
select tests.as_admin();
select is((select count(*)::int from public.notifications where user_id = tests.id('alice') and type = 'screenshot'), 1,
  'Alice is told about the screenshot');

-- Unfriending removes access at once.
select tests.act_as(tests.id('alice'));
select lives_ok(format('select public.remove_friend(%L)', tests.id('bob')), 'Alice removes Bob');
select tests.as_admin();
select tests.act_as(tests.id('bob'));
select is((select count(*)::int from public.posts), 1, 'after unfriending: only the public post');
select is((select count(*)::int from public.midnight_posts), 0, 'after unfriending: no After Midnight');
select is((select count(*)::int from storage.objects where bucket_id = 'midnight'), 0, 'after unfriending: no After Midnight file');
select is((select count(*)::int from public.comments), 0, 'after unfriending: even his own comment on the friends-only post is hidden');
select tests.as_admin();

-- An author always sees their own.
select tests.act_as(tests.id('alice'));
select is((select count(*)::int from public.posts), 2, 'Alice sees both her posts');
select is((select count(*)::int from public.midnight_posts), 1, 'Alice sees her After Midnight post');
select tests.as_admin();
