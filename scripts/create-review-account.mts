// Creates (or re-creates) the account Apple's reviewers use, with sample friends and posts.
// Everything here is in the "review" cohort: real members never see it, and it never gets a
// membership number. Running it again deletes the old review accounts first.
//
//   REVIEW_EMAIL=review@yourdomain.com REVIEW_PASSWORD=... npx tsx scripts/create-review-account.ts
//   npx tsx scripts/create-review-account.ts --local      (makes up a password and prints it)
import { randomBytes } from 'node:crypto';
import { deleteAccount } from '../supabase/functions/_shared/account.ts';
import { admin, connection, ok } from './lib/admin.mts';
import { befriend, cityId, institution, makeMember, midnight, post, removeAll } from './lib/sample.mts';

const { local } = connection();
const email = process.env.REVIEW_EMAIL ?? (local ? 'app-review@example.com' : undefined);
const password = process.env.REVIEW_PASSWORD ?? (local ? randomBytes(9).toString('base64url') : undefined);
if (!email || !password) {
  console.error('Set REVIEW_EMAIL and REVIEW_PASSWORD (in GitHub secrets), or add --local.');
  process.exit(1);
}
if (password.length < 12 && !local) {
  console.error('REVIEW_PASSWORD must be at least 12 characters.');
  process.exit(1);
}

const a = admin();
const removed = await removeAll(a, 'review', (x, id) => deleteAccount(x as never, id, 'DELETE'));
if (removed) console.log(`Removed ${removed} old review accounts.`);

const pw = () => randomBytes(18).toString('base64url'); // sample members never sign in
const school = await institution(a, 'school', 0);
const uni = await institution(a, 'university', 0);

const reviewer = await makeMember(a, { kind: 'review', email, password, first: 'App', last: 'Review', dob: '1995-01-01',
  school, years: [2008, 2013], university: uni, city: 'London' });
const s1 = await makeMember(a, { kind: 'review', email: 'review-sample-1@example.com', password: pw(), first: 'Charlotte', last: 'Sample',
  dob: '1995-03-02', school, years: [2008, 2013], city: 'London', photo: 'terrace' });
const s2 = await makeMember(a, { kind: 'review', email: 'review-sample-2@example.com', password: pw(), first: 'Louis', last: 'Sample',
  dob: '1994-07-19', school, years: [2007, 2012], city: 'Madrid', photo: 'lake' });
const s3 = await makeMember(a, { kind: 'review', email: 'review-sample-3@example.com', password: pw(), first: 'Sofia', last: 'Sample',
  dob: '1996-11-08', school, years: [2009, 2014], city: 'Geneva', photo: 'coast' });

await befriend(reviewer, s1);
await befriend(reviewer, s2);
await befriend(s1, s2);
await ok(s3.c.rpc('send_friend_request', { p_user_id: reviewer.id }), 'Incoming request'); // something to accept

const p1 = await post(s1, 'alpine-dawn', 'First lift of the season.');
const p2 = await post(s2, 'dinner', 'Dinner with the old dorm.', 'friends');
await post(s1, 'city-lights', 'Back in town.');
await post(s3, 'coast', 'Long weekend.');
await ok(reviewer.c.rpc('toggle_like', { p_post_id: p1 }), 'Like');
await ok(s2.c.rpc('add_comment', { p_post_id: p1, p_body: 'Save me a seat on the next one.' }), 'Comment');
await ok(s1.c.rpc('toggle_like', { p_post_id: p2 }), 'Like');
await midnight(s1, 'night-out', 'Still out.');

// A place only the review account can see. With REVIEW_CHECKIN_EXCEPTION on (your decision),
// the reviewer can check in there without travelling to it.
const london = await cityId(a, 'London');
const existing = (await ok(a.from('places').select('id').eq('name', 'Sample Club (App Review)'), 'Find place')) as { id: string }[];
if (!existing.length) {
  await ok(a.from('places').insert({ name: 'Sample Club (App Review)', city_id: london, kind: 'venue', lat: 51.5074, lng: -0.1278,
    points_value: 10, review_only: true }), 'Review place');
}

console.log(`Review account ready: ${email}${local ? ` / ${password}` : ' (password as set in REVIEW_PASSWORD)'}.`);
console.log('It has 2 friends, 1 incoming friend request, 4 sample posts and 1 After Midnight post (gone after 4 hours).');
