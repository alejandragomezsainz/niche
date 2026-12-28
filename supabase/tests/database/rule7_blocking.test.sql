-- Rule 7: blocked users cannot see each other anywhere.

select tests.set_id('alice', tests.create_user('Alice', 'Blocker'));
select tests.set_id('bob', tests.create_user('Bob', 'Blocked'));
select tests.set_id('carol', tests.create_user('Carol', 'Mutual'));
select tests.set_id('founder', tests.founder());
select tests.befriend(tests.id('alice'), tests.id('bob'));
select tests.befriend(tests.id('alice'), tests.id('carol'));
select tests.befriend(tests.id('bob'), tests.id('carol'));
select tests.share_location(tests.id('alice'));
select tests.share_location(tests.id('bob'));
select tests.put_in_city(tests.id('alice'), 'Madrid');
select tests.put_in_city(tests.id('bob'), 'Madrid');
select tests.attend(tests.id('alice'), tests.any_school(2));
select tests.attend(tests.id('bob'), tests.any_school(2));
update public.profiles set photo_path = tests.upload('avatars', id, 'me.jpg') where id in (tests.id('alice'), tests.id('bob'));

select tests.upload('posts', tests.id('alice'), 'a.jpg');
select tests.upload('posts', tests.id('bob'), 'b.jpg');
select tests.upload('posts', tests.id('carol'), 'c.jpg');
select tests.upload('midnight', tests.id('alice'), 'am.jpg');
select tests.upload('midnight', tests.id('bob'), 'bm.jpg');
select tests.act_as(tests.id('alice'));
select tests.set_id('apost', public.create_post('photo', tests.id('alice') || '/a.jpg', null, null, null, 'all'));
select public.create_midnight_post('photo', tests.id('alice') || '/am.jpg', null, null);
select tests.as_admin();
select tests.act_as(tests.id('bob'));
select tests.set_id('bpost', public.create_post('photo', tests.id('bob') || '/b.jpg', null, null, null, 'all'));
select public.create_midnight_post('photo', tests.id('bob') || '/bm.jpg', null, null);
select tests.as_admin();
select tests.act_as(tests.id('carol'));
select tests.set_id('cpost', public.create_post('photo', tests.id('carol') || '/c.jpg', null, null, null, 'all'));
select tests.as_admin();
-- Bob is active on Carol's post and Alice's post.
select tests.act_as(tests.id('bob'));
select public.add_comment(tests.id('cpost'), 'Bob was here');
select public.toggle_like(tests.id('cpost'));
select public.add_comment(tests.id('apost'), 'Bob on Alice');
select tests.as_admin();
insert into public.destinations (name) values ('Verbier');
insert into public.destination_going (destination_id, user_id) select id, tests.id('bob') from public.destinations;
select tests.set_id('bar', tests.place('Block Bar', 'Madrid', 40.42, -3.70));
insert into public.check_ins (user_id, place_id, local_date, distance_m, sharing_at_time)
values (tests.id('bob'), tests.id('bar'), current_date, 5, true), (tests.id('alice'), tests.id('bar'), current_date, 5, true);

-- Before: they see each other.
select tests.act_as(tests.id('alice'));
select is((select count(*)::int from public.profiles where id = tests.id('bob')), 1, 'before blocking: Alice sees Bob');
select lives_ok(format('select public.block_member(%L)', tests.id('bob')), 'Alice blocks Bob');
select tests.as_admin();
select is((select count(*)::int from public.friendships where tests.id('bob') in (user_a, user_b) and tests.id('alice') in (user_a, user_b)),
  0, 'blocking ends the friendship');

create function tests.cannot_see(p_viewer uuid, p_other uuid, p_who text) returns setof text language plpgsql as $$
begin
  perform tests.act_as(p_viewer);
  return next is((select count(*)::int from public.profiles where id = p_other), 0, p_who || ': profile hidden');
  return next is((select count(*)::int from public.affiliations where user_id = p_other), 0, p_who || ': school hidden');
  return next is((select count(*)::int from public.posts where author_id = p_other), 0, p_who || ': posts hidden');
  return next is((select count(*)::int from public.feed() where author_id = p_other), 0, p_who || ': gone from the feed');
  return next is((select count(*)::int from public.midnight_posts where author_id = p_other), 0, p_who || ': After Midnight hidden');
  return next is((select count(*)::int from public.comments where author_id = p_other), 0, p_who || ': comments hidden everywhere');
  return next is((select count(*)::int from public.post_likes where user_id = p_other), 0, p_who || ': likes hidden everywhere');
  return next is((select count(*)::int from public.member_locations where user_id = p_other), 0, p_who || ': city hidden');
  return next is((select count(*)::int from public.check_ins where user_id = p_other), 0, p_who || ': check-ins hidden');
  return next is((select count(*)::int from public.friendships where p_other in (user_a, user_b)), 0, p_who || ': friend list hidden');
  return next is((select count(*)::int from public.destination_going where user_id = p_other), 0, p_who || ': travel plans hidden');
  return next is((select count(*)::int from public.search_members('Blocke')), 0, p_who || ': not found by search');
  return next is((select count(*)::int from public.profile_summary(p_other)), 0, p_who || ': profile page will not open');
  return next is((select count(*)::int from storage.objects where name like p_other::text || '/%'), 0, p_who || ': no file can be opened');
  return next is((select count(*)::int from public.friend_cities()), 0, p_who || ': gone from the map');
  return next is((select coalesce(jsonb_array_length(friends), 0) from public.place_detail(tests.id('bar'))), 0, p_who || ': not shown at places');
  return next throws_ok(format('select public.send_friend_request(%L)', p_other), 'P0001', 'not_found', p_who || ': cannot send a friend request');
  return next throws_ok(format('select public.report_content(%L, %L, %L)', 'member', p_other, 'spam'), 'P0001', 'not_found',
                        p_who || ': the other no longer exists for them');
  perform tests.as_admin();
end $$;

select tests.cannot_see(tests.id('alice'), tests.id('bob'), 'Alice (who blocked)');
select tests.cannot_see(tests.id('bob'), tests.id('alice'), 'Bob (who was blocked)');

select tests.act_as(tests.id('bob'));
select throws_ok(format('select public.toggle_like(%L)', tests.id('apost')), 'P0001', 'not_found', 'Bob cannot like Alice''s post');
select throws_ok(format('select public.add_comment(%L, %L)', tests.id('apost'), 'hi'), 'P0001', 'not_found', 'Bob cannot comment on it');
select is((select count(*)::int from public.blocks), 0, 'Bob cannot tell that he was blocked');
select tests.as_admin();

select tests.act_as(tests.id('alice'));
select is((select like_count from public.feed() where id = tests.id('cpost')), 0, 'like counts on a mutual friend''s post leave out the blocked person');
select is((select count(*)::int from public.post_comments(tests.id('cpost'))), 0, 'so do comment lists');
select is((select friend_count from public.profile_summary(tests.id('carol'))), 2,
  'a friend count stays the same after you block someone (a count names nobody, and blocking must not probe who is friends with whom)');
select is((select jsonb_array_length(friends_going) from public.destinations_ranked()), 0, 'and destination lists');
select is((select count(*)::int from public.list_blocked()), 1, 'Alice can see whom she blocked (to unblock later)');
select tests.as_admin();

-- Notifications from Bob vanish for Alice.
insert into public.notifications (user_id, type, actor_id) values (tests.id('alice'), 'like', tests.id('bob'));
select tests.act_as(tests.id('alice'));
select is((select count(*)::int from public.notifications where actor_id = tests.id('bob')), 0, 'notifications from Bob are hidden');
select tests.as_admin();

-- The founder can still moderate across a block.
select tests.act_as(tests.id('carol'));
select public.report_content('comment', (select id from public.comments where body = 'Bob was here'), 'harassment');
select tests.as_admin();
select tests.act_as(tests.id('founder'));
select is((select count(*)::int from public.admin_reports()), 1, 'the founder sees reports regardless of blocks');
select tests.as_admin();

-- Unblocking shows them again, but does not restore the friendship.
select tests.act_as(tests.id('alice'));
select lives_ok(format('select public.unblock_member(%L)', tests.id('bob')), 'Alice unblocks Bob');
select is((select count(*)::int from public.profiles where id = tests.id('bob')), 1, 'after unblocking Alice sees Bob again');
select is((select friend_status from public.profile_summary(tests.id('bob'))), 'none', 'but they are no longer friends');
select tests.as_admin();
