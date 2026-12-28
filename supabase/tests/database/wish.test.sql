-- Niche Wish: who may vote, what each level sees, cohorts, privacy of votes, closing.

select tests.set_id('founder', tests.founder());
select tests.set_id('guest', tests.create_user('Gina', 'Guest'));
select tests.set_id('member', tests.create_user('Mo', 'Member'));
select tests.set_id('ins1', tests.create_user('Ines', 'Insider'));
select tests.set_id('ins2', tests.create_user('Ivo', 'Insider'));
select tests.set_id('director', tests.create_user('Dora', 'Director', 'active', 'real', 'director'));
select tests.set_id('tester', tests.create_user('Tess', 'Tester', 'active', 'test'));
update public.profiles set level = 2 where id = tests.id('member');
update public.profiles set level = 3 where id in (tests.id('ins1'), tests.id('ins2'), tests.id('tester'));

-- This week's four items, one from last week, one being prepared for next week.
insert into public.wish_items (week_start, slot, name, photo_path)
select private.wish_week(), n, 'Item ' || n, tests.upload('wish', tests.id('founder'), 'w' || n || '.jpg')
from generate_series(1, 4) n;
insert into public.wish_items (week_start, slot, name) values (private.wish_week() - 7, 1, 'Old item');
insert into public.wish_items (week_start, slot, name) values (private.wish_week() + 7, 1, 'Next week');
select tests.set_id('i1', (select id from public.wish_items where week_start = private.wish_week() and slot = 1));
select tests.set_id('i2', (select id from public.wish_items where week_start = private.wish_week() and slot = 2));
select tests.set_id('old', (select id from public.wish_items where name = 'Old item'));

-- The week closes on Sunday at the configured local time.
select is(private.wish_closes_at('2026-12-21'), timestamptz '2026-12-27 20:00 Europe/Madrid', 'the vote closes Sunday 20:00 Madrid time');

-- Guests and Members: see the items, no percentages, cannot vote.
select tests.act_as(tests.id('guest'));
select is((select jsonb_array_length(items) from public.wish_current()), 4, 'a guest sees this week''s four items');
select is((select can_vote from public.wish_current()), false, 'a guest cannot vote');
select is((select count(*)::int from public.wish_current(), jsonb_array_elements(items) e where e ->> 'pct' is not null), 0,
          'a guest sees no percentages while the vote is open');
select throws_ok(format('select public.wish_vote(%L)', tests.id('i1')), 'P0001', 'wish_not_allowed', 'a guest''s vote is refused');
select is((select count(*)::int from public.wish_items where name = 'Next week'), 0, 'members cannot see next week''s items');
select tests.act_as(tests.id('member'));
select throws_ok(format('select public.wish_vote(%L)', tests.id('i1')), 'P0001', 'wish_not_allowed', 'a Member''s vote is refused');

-- Insiders, Directors and the founder vote.
select tests.act_as(tests.id('ins1'));
select lives_ok(format('select public.wish_vote(%L)', tests.id('i2')), 'an Insider can vote');
select lives_ok(format('select public.wish_vote(%L)', tests.id('i1')), 'and can change their vote');
select is((select count(*)::int from public.wish_votes), 1, 'still only one vote for the week');
select throws_ok(format('select public.wish_vote(%L)', tests.id('old')), 'P0001', 'not_found', 'last week''s items cannot be voted for');
select tests.act_as(tests.id('ins2'));
select lives_ok(format('select public.wish_vote(%L)', tests.id('i1')), 'a second Insider votes');
select is((select count(*)::int from public.wish_votes), 1, 'an Insider reads only their own vote');
select tests.act_as(tests.id('director'));
select lives_ok(format('select public.wish_vote(%L)', tests.id('i2')), 'a Director can vote whatever their points');
select tests.act_as(tests.id('founder'));
select lives_ok(format('select public.wish_vote(%L)', tests.id('i2')), 'the founder can vote');
select is((select count(*)::int from public.wish_items where name = 'Next week'), 1, 'the founder sees the week being prepared');

-- Before the close, percentages wait for enough votes (5 by default), so they never give away one vote.
select tests.act_as(tests.id('ins1'));
select is((select count(*)::int from public.wish_current(), jsonb_array_elements(items) e where e ->> 'pct' is not null), 0,
          'with only 4 votes in, even voters see no percentages yet');
select tests.as_admin();
select is(private.refresh_wish_results(), 0, 'the results snapshot waits for 5 new or changed votes');
update private.app_config set value = '1'::jsonb where key = 'WISH_LIVE_RESULTS_MIN_VOTES';
select is(private.refresh_wish_results(), 1, 'once enough votes are in, a snapshot is taken');

-- Percentages for voters: 2 of 4 real votes each for items 1 and 2.
select tests.act_as(tests.id('ins1'));
select is((select (e ->> 'pct')::int from public.wish_current(), jsonb_array_elements(items) e where (e ->> 'slot') = '1'), 50,
          'an Insider sees percentages (item 1: 50%)');
select is((select (e ->> 'voted')::boolean from public.wish_current(), jsonb_array_elements(items) e where (e ->> 'slot') = '1'), true,
          'their own choice shows as voted');

-- Test accounts are counted apart.
select tests.act_as(tests.id('tester'));
select lives_ok(format('select public.wish_vote(%L)', tests.id('i2')), 'a test Insider votes');
select tests.as_admin();
select private.refresh_wish_results();
select tests.act_as(tests.id('tester'));
select is((select (e ->> 'pct')::int from public.wish_current(), jsonb_array_elements(items) e where (e ->> 'slot') = '2'), 100,
          'a test account sees only test votes');
select tests.act_as(tests.id('ins1'));
select is((select (e ->> 'pct')::int from public.wish_current(), jsonb_array_elements(items) e where (e ->> 'slot') = '2'), 50,
          'test votes do not move real results');

-- Live percentages move only in batches: one changed vote shows nothing until enough changes add up.
select tests.as_admin();
update private.app_config set value = '2'::jsonb where key = 'WISH_LIVE_RESULTS_MIN_VOTES';
select tests.act_as(tests.id('ins2'));
select public.wish_vote(tests.id('i2'));
select tests.as_admin();
select is(private.refresh_wish_results(), 0, 'one changed vote does not refresh the snapshot');
select tests.act_as(tests.id('ins1'));
select is((select (e ->> 'pct')::int from public.wish_current(), jsonb_array_elements(items) e where (e ->> 'slot') = '2'), 50,
          'so nobody can see which way that one vote went');
select tests.as_admin();
select tests.act_as(tests.id('ins1'));
select public.wish_vote(tests.id('i2'));
select tests.as_admin();
select is(private.refresh_wish_results(), 1, 'a second change completes the batch');
select tests.act_as(tests.id('ins1'));
select is((select (e ->> 'pct')::int from public.wish_current(), jsonb_array_elements(items) e where (e ->> 'slot') = '2'), 100,
          'and both changes show together');
select tests.as_admin();
-- Put the votes back as they were for the tests below.
update public.wish_votes set item_id = tests.id('i1') where user_id in (tests.id('ins1'), tests.id('ins2'));
update private.app_config set value = '1'::jsonb where key = 'WISH_LIVE_RESULTS_MIN_VOTES';
select tests.act_as(tests.id('ins1'));

-- Only the founder manages items and their photos.
select throws_ok($$select public.admin_upsert_wish_item(current_date, 1, 'Mine', null)$$, 'P0001', 'founder_only', 'members cannot add items');
select throws_ok(format('select public.admin_delete_wish_item(%L)', tests.id('i1')), 'P0001', 'founder_only', 'members cannot delete items');
select throws_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('wish', '%s/x.jpg', '%s')$$, tests.id('ins1'), tests.id('ins1')),
                 '42501', null, 'members cannot upload Niche Wish photos');
select is((select count(*)::int from storage.objects where bucket_id = 'wish'), 4, 'members can open this week''s photos');

-- After Sunday's close: no more votes, and everyone sees the results.
select tests.as_admin();
create or replace function private.wish_closes_at(p_week date) returns timestamptz
language sql stable as $$ select now() - interval '1 minute' $$;
select tests.act_as(tests.id('ins2'));
select throws_ok(format('select public.wish_vote(%L)', tests.id('i2')), 'P0001', 'wish_closed', 'votes are refused once the vote has closed');
select tests.act_as(tests.id('guest'));
select is((select results_visible from public.wish_current()), true, 'after the close, guests see the results');
select is((select (e ->> 'pct')::int from public.wish_current(), jsonb_array_elements(items) e where (e ->> 'slot') = '1'), 50,
          'with the same percentages');
-- The result is frozen at the close: a voter leaving or being suspended later does not move it.
select tests.as_admin();
select is(private.refresh_wish_results(), 3, 'the final result is frozen for each kind of account');
update public.profiles set status = 'suspended' where id = tests.id('ins2');
select tests.act_as(tests.id('guest'));
select is((select (e ->> 'pct')::int from public.wish_current(), jsonb_array_elements(items) e where (e ->> 'slot') = '1'), 50,
          'suspending a voter after the close does not change the result');
select tests.as_admin();
update public.profiles set status = 'active' where id = tests.id('ins2');
update private.app_config set value = '5'::jsonb where key = 'WISH_LIVE_RESULTS_MIN_VOTES';
select tests.act_as(tests.id('guest'));
select is((select results_visible from public.wish_current()), false, 'with fewer than 5 voters, no results are shown even after the close');
