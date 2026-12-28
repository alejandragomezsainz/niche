# Founder guide: getting Niché onto your iPhone

Written for you, not for developers. Each step says what to do, where, and why.

## Where things stand

All of V1 is built. That means the three ways to join, friends, the feed, After Midnight, the map with check-ins and points, The Weekend, pushes, reports and blocking, account deletion and your admin screens. Niche Wish and the final visual design are built too.

- **Privacy rules:** 578 automatic checks on the database pass. They prove the section 6 rules hold on the server, so a hacked or modified app still cannot break them. They include Niche Wish, push and email delivery, and every attack found in three rounds of independent privacy reviews (listed in `docs/DECISIONS.md`).
- **Storage:** 8 more tests prove that photos are really deleted (After Midnight after four hours, everything when an account is deleted), that nobody can open someone else's private files, and that your own account can never be deleted by mistake.
- **Joining, checked in a browser:** 12 journeys run start to finish against the test server: applying, the email code, approval, setup, signing in and out, withdrawing, applying again, a rejection, a Key and a wrong Key.
- **Not tested yet:** the app has not run on a real iPhone. That needs the accounts below. Until then it has been checked in a web preview with test data.

## What you need to do, in order

### 1. Apple Developer Program ($99/year). Start today, it takes longest.
developer.apple.com/programs → Enroll. Choose **individual** (your legal name is shown as the seller) or **company** (needs a registered company and a free D-U-N-S number, which takes up to a week). Use an Apple ID with two-factor sign-in.

### 2. A domain and email
Buy the domain you want (e.g. from Cloudflare or Namecheap). You need:
- `support@yourdomain`, shown in the app and to Apple.
- Two web pages: `/privacy` and `/terms`. I can draft both, but a lawyer should review them.
- An email sender for sign-in codes. Create a **Resend** account (resend.com), add your domain and follow its DNS steps. Supabase's built-in email is for testing only and is limited to a few emails an hour.

### 3. Supabase: the server (free while building, then Pro at $25/month)
supabase.com → New project. **Region: Frankfurt (eu-central-1).** Choose a strong database password and keep it in a password manager. Never send it to anyone, me included.
Then, in the project:
- **Authentication → Emails → SMTP:** turn on custom SMTP with your Resend details.
- **Authentication → Emails → Templates:** in both **Confirm signup** and **Magic link**, paste the contents of `supabase/templates/code.html` and set the subject to "Your Niché code". The email then shows a 6-digit code instead of a link: new people get the first template, returning members the second.

### 4. Expo: builds the iPhone app in the cloud (Starter plan, $19/month while building)
expo.dev → sign up → create a project called "niche". Copy its **project ID** and send it to me. It isn't secret, and I'll put it in `niche.config.ts`.
In the project's **Environment variables**, add these for *preview* and *production*:
- `EXPO_PUBLIC_SUPABASE_URL`: your project URL, `https://<ref>.supabase.co`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase → Project settings → API keys → publishable key

### 5. GitHub: where the code lives
The code is at github.com/alejandragomezsainz/niche. Open **Settings → Secrets and variables → Actions → New repository secret** and add each of these. Secrets stay private even though the repository is public, and GitHub hides their values in run logs:

| Secret | Where to find it |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | supabase.com → your avatar → Account → Access tokens → Generate |
| `SUPABASE_PROJECT_REF` | the 20 letters in your project URL |
| `SUPABASE_DB_PASSWORD` | the password from step 3 |
| `SUPABASE_SECRET_KEY` | Supabase → Project settings → API keys → secret key |
| `SUPABASE_PUBLISHABLE_KEY` | same page, publishable key |
| `CRON_SECRET` | make one up: 40+ random characters from your password manager |
| `EXPO_ACCESS_TOKEN` | expo.dev → Account settings → Access tokens |
| `RESEND_API_KEY` | resend.com → API keys (sends the "you're in" email when someone is approved). The sender is `EMAIL_FROM` in `niche.config.ts`: tell me the address on your domain once Resend has verified it. |
| `REVIEW_EMAIL` | an address on your domain for Apple's reviewers, e.g. `review@yourdomain` |
| `REVIEW_PASSWORD` | make one up (12+ characters) |
| `FOUNDER_EMAIL` | the email you'll sign in with |
| `FOUNDER_FIRST_NAME` | your first name |
| `FOUNDER_LAST_NAME` | your last name |
| `FOUNDER_DATE_OF_BIRTH` | written as YYYY-MM-DD, e.g. 1995-04-30 |

These are stored encrypted by GitHub. The code only ever refers to them by name.

### 6. Press three buttons on GitHub (Actions tab)
1. **Deploy backend → Run workflow.** This sets up the database, the privacy rules, the timed jobs (After Midnight deletion, Thursday plan, midnight reminder) and the server functions.
2. **Accounts → Run workflow → create-founder.** It uses the four `FOUNDER_` secrets. You become member No. 0001.
3. **Accounts → Run workflow → create-review-account.** This creates the account Apple will use.

### 7. Two things I need from you
- **The bundle ID**, e.g. `com.yourcompany.niche`. It must not mention a school. I set it in `niche.config.ts`.
- **Answers to the open questions below.**

### 8. First iPhone build (TestFlight)
On any computer with Node.js installed, in the project folder:
```bash
npx eas-cli@latest build --platform ios --profile production --auto-submit
```
The first time, it asks you to sign in to your Apple account and creates the signing certificates for you. About 20 minutes later the build appears in **TestFlight** on your iPhone. After the first time it can run from GitHub without your computer, and I can set that up.

### 9. Before inviting real people
- Privacy policy and terms live on your domain, reviewed by a lawyer.
- Check whether the name "Niché" can be trademarked in your markets.
- Paste `docs/APP-REVIEW.md` into App Store Connect when you submit.

## Questions only you can answer

1. **Houses**, the third pill on the feed in the design. What is it? It's hidden until you tell me.
2. **The Season / The Guest List / The Table** on The Weekend. For now: Season = destinations members are going to, Guest List = friends who are in this week, Table = this week's dinner and club. Is that right?
3. **The envelope icon** in the header means messages, and messages are V2. I've hidden it for now. OK?
4. **When does Niche Wish close?** Right now it's Sunday 20:00 Madrid time.
5. **Points per level and Keys per level.** Placeholders for now: 100 points for Member, 500 for Insider, and 0 / 3 / 5 Keys.
6. **Can Apple's reviewer check in without travelling to the venue?** Off until you say yes.
7. **Screenshots on iPhone.** The brief said iPhone can only *detect* screenshots on After Midnight. It can now also blank them, and screen recordings, so I turned that on (the author is still told). One switch in `niche.config.ts` turns it back to "tell only".
8. **Keys after a rejection.** Someone you or the members turned down waits the same 90 days before a member's Key can let them in. Should a Key be allowed to skip that wait?

## Monthly cost reminder (500 members)
About $45–70/month: Supabase Pro $25, Expo Starter $19 while building, Resend free tier, plus Apple's $99/year. The full table is in `docs/V1-plan.md`, section 3.
