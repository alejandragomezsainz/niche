// LOCAL ONLY. Fills your local copy with a founder and a handful of test members, so every
// screen has something to show. Test members are a separate cohort: on the live service they
// would never be seen by real members. Refuses to run against anything but your own computer.
//
//   npx tsx scripts/seed-local.ts --local
// Writes the made-up passwords to .local-accounts.json (ignored by git).
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { deleteAccount } from '../supabase/functions/_shared/account.ts';
import { admin, connection, findUserByEmail, ok, signedIn } from './lib/admin.mts';
import { befriend, cityId, institution, makeMember, midnight, picture, post, removeAll, type Sample } from './lib/sample.mts';

if (!connection().local) {
  console.error('seed-local only runs against your local copy (add --local).');
  process.exit(1);
}
const a = admin();
const pw = () => randomBytes(9).toString('base64url');
const accounts: Record<string, { email: string; password: string }> = {};

console.log(`Removed ${await removeAll(a, 'test', (x, id) => deleteAccount(x as never, id, 'DELETE'))} old test accounts.`);

// Founder (local only: given a password so the script can act as the founder).
const founderEmail = 'founder@example.com';
const founderPw = pw();
let f = await findUserByEmail(a, founderEmail);
if (!f) f = (await ok(a.auth.admin.createUser({ email: founderEmail, password: founderPw, email_confirm: true }), 'Founder login')).user;
else await ok(a.auth.admin.updateUserById(f.id, { password: founderPw }), 'Founder password');
const hasFounder = ((await ok(a.from('profiles').select('id').eq('role', 'founder'), 'Founder?')) as unknown[]).length > 0;
if (!hasFounder) await ok(a.rpc('bootstrap_founder', { p_user_id: f!.id, p_first_name: 'Founder', p_last_name: 'Local', p_date_of_birth: '1995-01-01' }), 'Founder');
accounts.founder = { email: founderEmail, password: founderPw };
const founder = await signedIn(founderEmail, founderPw);
await ok(founder.rpc('set_city', { p_city_id: await cityId(a, 'Madrid') }), 'Founder city');
await ok(founder.rpc('update_settings', { p_setup_completed: true }), 'Founder setup');

const school = await institution(a, 'school', 3);
const uni = await institution(a, 'university', 2);
const people: [string, string, string, string][] = [
  ['Alex', 'Test', 'Madrid', 'terrace'],
  ['Blanca', 'Test', 'Madrid', 'coast'],
  ['Carlos', 'Test', 'London', 'lake'],
  ['Diane', 'Test', 'Geneva', 'snow-day'],
  ['Eduardo', 'Test', 'Paris', 'alpine-dawn'],
];
const m: Sample[] = [];
for (const [i, [first, last, city, photo]] of people.entries()) {
  const email = `${first.toLowerCase()}.test@example.com`;
  const password = pw();
  accounts[first.toLowerCase()] = { email, password };
  m.push(await makeMember(a, { kind: 'test', email, password, first, last, dob: `199${i}-0${i + 1}-1${i}`, school,
    years: [2008 + (i % 2), 2013 + (i % 2)], university: i % 2 ? uni : undefined, city, photo }));
}
const [alex, blanca, carlos, diane, eduardo] = m;
await befriend(alex, blanca);
await befriend(alex, carlos);
await befriend(alex, diane);
await befriend(blanca, carlos);
await ok(eduardo.c.rpc('send_friend_request', { p_user_id: alex.id }), 'Incoming request');

// Places and a weekly plan for Madrid (founder tools).
const madrid = await cityId(a, 'Madrid');
const place = async (name: string, kind: 'venue' | 'restaurant', lat: number, lng: number, points = 10) =>
  ok(founder.rpc('admin_upsert_place', { p_id: null, p_name: name, p_city_id: madrid, p_kind: kind, p_lat: lat, p_lng: lng, p_points_value: points }), name) as Promise<string>;
const club = await place('Sample Club', 'venue', 40.4243, -3.6889, 15);
const dinner = await place('Sample Restaurant', 'restaurant', 40.4251, -3.6870);
await place('Sample Terrace', 'venue', 40.4180, -3.6995);
const monday = new Date(); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
const plan = await ok(founder.rpc('admin_publish_plan', { p_city_id: madrid, p_week_start: monday.toISOString().slice(0, 10),
  p_restaurant_place_id: dinner, p_club_place_id: club, p_dinner_time: '21:30', p_club_time: '00:30' }), 'Plan') as string;
for (const [name, cat] of [['Gstaad', 'ski'], ['Paris', 'city'], ['Mykonos', 'beach']] as const) {
  const id = await ok(founder.rpc('admin_upsert_destination', { p_id: null, p_name: name, p_category: cat }), name) as string;
  for (const s of name === 'Gstaad' ? [alex, blanca, carlos] : name === 'Paris' ? [diane] : []) await ok(s.c.rpc('set_going', { p_destination_id: id, p_going: true }), 'Going');
}

// Check-ins (standing at the door), plan replies, posts, likes, comments, After Midnight.
for (const s of [alex, blanca]) {
  await ok(s.c.rpc('check_in', { p_place_id: club, p_lat: 40.4243, p_lng: -3.6889, p_accuracy_m: 12 }), 'Check-in');
  await ok(s.c.rpc('respond_plan', { p_plan_id: plan, p_dinner: true, p_club: true }), 'Plan reply');
}
const p1 = await post(blanca, 'alpine-dawn', 'First lift of the season.');
await post(carlos, 'dinner', 'Old dorm, new city.', 'friends');
const p3 = await post(alex, 'city-lights', 'Madrid, finally.', 'all', club);
await post(diane, 'lake', 'Sunday by the lake.');
await ok(alex.c.rpc('toggle_like', { p_post_id: p1 }), 'Like');
await ok(carlos.c.rpc('toggle_like', { p_post_id: p1 }), 'Like');
await ok(carlos.c.rpc('add_comment', { p_post_id: p1, p_body: 'Save me a seat on the next one.' }), 'Comment');
await ok(blanca.c.rpc('add_comment', { p_post_id: p3, p_body: 'See you Friday.' }), 'Comment');
await midnight(blanca, 'night-out', 'Still going.', club);
await midnight(carlos, 'terrace', 'Last one.');

// Levels for the demo: Alex, Carlos and Diane are Insiders (they vote in Niche Wish); Blanca is a Member.
// (Local only: on the live service levels come from check-in points alone.)
await ok(a.from('profiles').update({ level: 3 }).in('id', [alex.id, carlos.id, diane.id]), 'Insiders');
await ok(a.from('profile_private').update({ points: 540 }).in('user_id', [alex.id, carlos.id, diane.id]), 'Insider points');
await ok(a.from('profiles').update({ level: 2 }).eq('id', blanca.id), 'Member');
await ok(a.from('profile_private').update({ theme: 'cream' }).eq('user_id', blanca.id), 'Cream theme');  // to see both themes
await ok(a.from('profile_private').update({ points: 160 }).eq('user_id', blanca.id), 'Member points');

// This week's Niche Wish (placeholder items; set by the founder).
const items: [string, string][] = [['Cashmere scarf', 'snow-day'], ['A weekend in the Alps', 'alpine-dawn'], ['Vintage watch', 'dinner'], ['Leather weekender', 'coast']];
const ids: string[] = [];
for (const [i, [name, photo]] of items.entries()) {
  const path = `${f!.id}/wish-${randomBytes(4).toString('hex')}.jpg`;
  await ok(founder.storage.from('wish').upload(path, picture(photo), { contentType: 'image/jpeg' }), 'Wish photo');
  ids.push(await ok(founder.rpc('admin_upsert_wish_item', { p_week_start: monday.toISOString().slice(0, 10), p_slot: i + 1, p_name: name, p_photo_path: path }), name) as string);
}
await ok(carlos.c.rpc('wish_vote', { p_item_id: ids[1] }), 'Vote');
await ok(diane.c.rpc('wish_vote', { p_item_id: ids[0] }), 'Vote');
await ok(alex.c.rpc('wish_vote', { p_item_id: ids[1] }), 'Vote');

writeFileSync('.local-accounts.json', JSON.stringify(accounts, null, 2));
console.log(`Local test data ready: 1 founder, ${m.length} test members. Passwords are in .local-accounts.json.`);
