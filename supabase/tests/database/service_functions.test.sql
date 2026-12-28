-- Server-only functions: members cannot call them; the server can.
select tests.set_id('alice', tests.create_user('Alice', 'Member'));
select tests.act_as(tests.id('alice'));
select throws_ok($$select public.service_set_secret('cron_secret', 'x')$$, '42501', null, 'members cannot set server secrets');
select throws_ok(format($$select public.service_create_sample_member(%L, 'test', 'A', 'B', '1990-01-01', 1, 2008, 2013)$$, tests.id('alice')),
                 '42501', null, 'members cannot create sample accounts');
select throws_ok($$select public.bootstrap_founder(gen_random_uuid(), 'A', 'B', '1990-01-01')$$, '42501', null, 'members cannot make a founder');
select tests.as_admin();
set local role service_role;
select lives_ok($$select public.service_set_secret('cron_secret', 'first')$$, 'the server can store a secret');
select lives_ok($$select public.service_set_secret('cron_secret', 'second')$$, 'and replace it');
select throws_ok($$select public.service_set_secret('anything_else', 'x')$$, 'P0001', 'not_allowed', 'only the three known secrets');
select throws_ok(format($$select public.service_create_sample_member(%L, 'real', 'A', 'B', '1990-01-01', 1, 2008, 2013)$$, tests.id('alice')),
                 'P0001', 'not_allowed', 'sample accounts can never be real members');
reset role;
select is(private.secret('cron_secret'), 'second', 'the stored value is the latest');

-- The founder is always No. 0001, however many numbers were handed out before.
select nextval('private.membership_number_seq') from generate_series(1, 5);
update public.profiles set role = 'member', membership_number = null where role = 'founder';  -- (rolled back)
insert into auth.users (id, email, aud, role, email_confirmed_at, created_at, updated_at)
values ('00000000-0000-0000-0000-00000000f001', 'new-founder@example.com', 'authenticated', 'authenticated', now(), now(), now());
set local role service_role;
select is(public.bootstrap_founder('00000000-0000-0000-0000-00000000f001', 'New', 'Founder', '1990-01-01'), 1, 'the founder is No. 1');
reset role;
select ok(nextval('private.membership_number_seq') > 1, 'and nobody else can be given No. 1');
