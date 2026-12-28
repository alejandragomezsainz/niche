// Creates your founder account: member No. 0001, with access to the admin screens.
// Run once per database. Afterwards, sign in in the app with this email and a code.
//
//   npx tsx scripts/create-founder.ts --email you@yourdomain.com --first Ana --last Gomez --dob 1995-04-30 [--local]
import { admin, arg, findUserByEmail, need, ok } from './lib/admin.mts';

const email = need('email', arg('email')).trim().toLowerCase();
const first = need('first', arg('first'));
const last = need('last', arg('last'));
const dob = need('dob', arg('dob'));
if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
  console.error('--dob must look like 1995-04-30');
  process.exit(1);
}

const a = admin();
let user = await findUserByEmail(a, email);
if (!user) user = (await ok(a.auth.admin.createUser({ email, email_confirm: true }), 'Create login')).user;
const n = await ok(a.rpc('bootstrap_founder', { p_user_id: user!.id, p_first_name: first, p_last_name: last, p_date_of_birth: dob }), 'Create founder');
// Prints no personal details: on GitHub, this line appears in the run log.
console.log(`Founder account ready: member No. ${String(n).padStart(4, '0')}. Sign in with the email you set.`);
