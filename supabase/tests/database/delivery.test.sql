-- Pushes and emails count as sent only when the service says so; failures are retried.
select tests.set_id('alice', tests.create_user('Alice', 'Phones'));
select tests.set_id('bob', tests.create_user('Bob', 'Phone'));
select tests.set_id('carol', tests.create_user('Carol', 'Nophone'));
insert into private.push_tokens (token, user_id, platform) values
  ('ExponentPushToken[a1]', tests.id('alice'), 'ios'),
  ('ExponentPushToken[a2]', tests.id('alice'), 'ios'),
  ('ExponentPushToken[b1]', tests.id('bob'), 'ios');
insert into private.push_outbox (user_id, title, body)
select v, 'Hello', 'Test' from tests.ids where k in ('alice', 'bob', 'carol');

select is(private.send_pending_pushes(), 2, 'pushes go to the two members with a phone');
select is((select count(*)::int from private.push_outbox where user_id = tests.id('carol') and sent_at is not null), 1,
  'a member with no phone is simply done');
select is((select count(*)::int from private.http_sends), 1, 'in a single request');
select is((select tokens from private.http_sends), array['ExponentPushToken[a1]', 'ExponentPushToken[a2]', 'ExponentPushToken[b1]'],
  'carrying each phone once, in order');
select is((select count(*)::int from private.push_outbox where sent_at is null and claimed_at is not null), 2, 'both wait for the answer');
select is(private.send_pending_pushes(), 0, 'and are not sent twice meanwhile');

-- Expo answers: success, and one phone is no longer registered.
insert into net._http_response (id, status_code, content, timed_out, created)
select request_id, 200,
  '{"data":[{"status":"ok"},{"status":"error","details":{"error":"DeviceNotRegistered"}},{"status":"ok"}]}', false, now()
from private.http_sends;
select is(private.check_http_sends(), 1, 'the answer is read');
select is((select count(*)::int from private.push_outbox where sent_at is null), 0, 'and the pushes are marked sent');
select is((select array_agg(token order by token) from private.push_tokens where user_id = tests.id('alice')), array['ExponentPushToken[a1]'],
  'the phone Expo no longer knows is forgotten');

-- A failed request is tried again.
insert into private.push_outbox (user_id, title, body) values (tests.id('bob'), 'Again', 'Test');
select is(private.send_pending_pushes(), 1, 'a new push goes out');
insert into net._http_response (id, status_code, content, timed_out, created)
select request_id, 500, 'server error', false, now() from private.http_sends;
select private.check_http_sends();
select is((select attempts from private.push_outbox where title = 'Again'), 1, 'after a failure it has used one try');
select is((select claimed_at is null and sent_at is null from private.push_outbox where title = 'Again'), true, 'and is queued again');
select is(private.send_pending_pushes(), 1, 'so the next round sends it again');
-- No answer at all for 15 minutes: also tried again.
update private.http_sends set created_at = now() - interval '20 minutes';
select private.check_http_sends();
select is((select claimed_at is null from private.push_outbox where title = 'Again'), true, 'no answer within 15 minutes: queued again');

-- Large rounds are split: at most 100 messages per request.
delete from private.push_outbox; delete from private.http_sends;
insert into private.push_tokens (token, user_id, platform)
select 'ExponentPushToken[bulk' || g || ']', tests.id('carol'), 'ios' from generate_series(1, 70) g;
insert into private.push_tokens (token, user_id, platform)
select 'ExponentPushToken[bob' || g || ']', tests.id('bob'), 'ios' from generate_series(1, 69) g;
insert into private.push_outbox (user_id, title, body) select v, 'Bulk', 'Test' from tests.ids where k in ('carol', 'bob');
select is(private.send_pending_pushes(), 2, 'two members with 70 phones each');
select is((select count(*)::int from private.http_sends), 2, 'go in two requests');
select ok((select max(cardinality(tokens)) from private.http_sends) <= 100, 'of at most 100 messages each');

-- The approval email: queued for real members, sent through Resend once its key is stored.
select tests.set_id('dan', tests.create_user('Dan', 'Applicant', 'pending'));
insert into public.applications (id, user_id, route, institution_id, year_from, year_to)
values ('00000000-0000-0000-0000-0000000000a1', tests.id('dan'), 'school', tests.any_school(1), 2008, 2013);
select private.approve_application('00000000-0000-0000-0000-0000000000a1', 'founder', null);
select is((select count(*)::int from private.email_outbox where user_id = tests.id('dan')), 1, 'an approved applicant gets an email');
select ok((select to_email from private.email_outbox where user_id = tests.id('dan')) like 'dan.applicant.%', 'at their sign-in address');
select ok((select html from private.email_outbox where user_id = tests.id('dan')) like '%you''re in%', 'saying they are in');
select tests.set_id('tim', tests.create_user('Tim', 'Tester', 'pending', 'test'));
insert into public.applications (id, user_id, route, institution_id, year_from, year_to)
values ('00000000-0000-0000-0000-0000000000a2', tests.id('tim'), 'school', tests.any_school(1), 2008, 2013);
select private.approve_application('00000000-0000-0000-0000-0000000000a2', 'founder', null);
select is((select count(*)::int from private.email_outbox where user_id = tests.id('tim')), 0, 'test accounts get no email');
delete from vault.secrets where name = 'resend_api_key';
select is(private.send_pending_emails(), 0, 'without the Resend key, emails wait');
select vault.create_secret('re_test_key', 'resend_api_key');
select is(private.send_pending_emails(), 1, 'with it, the email goes out');
select is((select count(*)::int from net.http_request_queue where url = 'https://api.resend.com/emails'), 1, 'to Resend');
insert into net._http_response (id, status_code, content, timed_out, created)
select request_id, 200, '{"id":"x"}', false, now() from private.http_sends where kind = 'email';
select private.check_http_sends();
select is((select sent_at is not null from private.email_outbox where user_id = tests.id('dan')), true, 'and is marked sent when Resend accepts it');

-- Only real Expo tokens, at most 10 phones each, and only members and applicants can register one.
select tests.act_as(tests.id('bob'));
select throws_ok($$select public.register_push_token('not a push token', 'ios')$$, 'P0001', 'invalid_token', 'junk tokens are refused');
select throws_ok($$select public.register_push_token('ExponentPushToken[ok]', 'fridge')$$, 'P0001', 'invalid_token', 'and unknown platforms');
select public.register_push_token('ExponentPushToken[phone' || g || ']', 'ios') from generate_series(1, 12) g;
select tests.as_admin();
select is((select count(*)::int from private.push_tokens where user_id = tests.id('bob')), 10, 'a member keeps at most 10 phones');
select tests.set_id('sus', tests.create_user('Sus', 'Pended', 'suspended'));
select tests.act_as(tests.id('sus'));
select throws_ok($$select public.register_push_token('ExponentPushToken[sus]', 'ios')$$, 'P0001', 'not_signed_in', 'a suspended account cannot register a phone');
select tests.as_admin();

-- When Expo refuses a shared request, each push is retried on its own (one bad phone only holds up itself).
delete from private.push_outbox; delete from private.http_sends;
delete from private.push_tokens where user_id in (tests.id('bob'), tests.id('carol'));
insert into private.push_tokens (token, user_id, platform) values ('ExponentPushToken[b1]', tests.id('bob'), 'ios');
insert into private.push_outbox (user_id, title, body) select v, 'Shared', 'Test' from tests.ids where k in ('alice', 'bob');
select is(private.send_pending_pushes(), 2, 'two pushes');
select is((select count(*)::int from private.http_sends), 1, 'share one request');
insert into net._http_response (id, status_code, content, timed_out, created)
select request_id, 400, '{"errors":[{"code":"PUSH_TOO_MANY_EXPERIENCE_IDS"}]}', false, now() from private.http_sends;
select private.check_http_sends();
select is(private.send_pending_pushes(), 2, 'after Expo refuses it, both are sent again');
select is((select count(*)::int from private.http_sends), 2, 'each in a request of its own');
