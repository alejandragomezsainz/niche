# Niché V1: plan for your approval

Prepared 16 December 2026 from *Niché: complete build brief* and the 29-screen overview. Nothing has been built yet. This document has the detail behind the chat reply: the smaller decisions the brief leaves open (with the default I'll use unless you say otherwise), the cost workings, and the full build plan.

## 1. The app in ten lines

1. Niché is a private, invitation-only social app for alumni of 44 boarding schools, with a second way in for former students of 56 universities. iPhone first, Android later.
2. Nothing is visible to non-members. Members must be 16 or over; the date of birth is checked when someone applies.
3. Three ways in. School route: name your school, your years and one professor, and one member of that school vouches for you (you can also ask a named member directly). University route (no listed school): five members of your university each accept you. Key: a member sends you a single-use invitation. Members who decline are never revealed, and the founder (later also a city's Director) can approve or reject anyone.
4. Once approved, you pick a city, can add a photo, and choose location sharing: Off (the default) or Friends only. Every member gets a permanent membership number and joining year; the first 500 or 1,000 are Founding members.
5. Feed: photo and video posts, newest first, for all members or friends only, with likes, comments, Report and Block. No stories, no ranking.
6. Map: a real map showing the city (never the exact spot) of each friend who shares their location, plus lists of the most-visited places and restaurants. You can check in only when you are physically at a place, once per place per day, and friends see it only while your sharing is on.
7. Check-ins are the only source of points. Points move you from Guest to Member to Insider (profiles show the level, never the points), and higher levels get Keys to invite people.
8. Weekend: every Thursday at 9am local time, each city gets one restaurant and one club pick by push notification. Members answer "I'm in for" dinner, club or both (only friends see it), and there is a ranked list of destinations with "I'm going".
9. After Midnight: friends-only photos and videos that are erased from the server four hours after posting, a nightly midnight reminder you can switch off, and a screenshot alert to the author on iPhone (screenshots are blocked on Android).
10. V1 also has profiles, mutual friendships, notifications, settings (Alpine and Midnight themes, optional social links), log out, account deletion and a simple admin for you. Chat, Niche Wish, the membership card, The Season, The Guest List, The Table, travel plans, the Directory and payments wait for V2 or later.

## 2. Recommended tools

| Part | Choice | What it means for you |
|---|---|---|
| The app | Expo (React Native), current version SDK 58 | One set of code makes the iPhone app now and the Android app later. Expo's own cloud Macs build the iPhone version, so nobody needs a Mac. Most changes reach your phone in minutes, without reinstalling. |
| The server | Supabase (database, logins, photo and video storage, timed jobs), hosted in Europe | Holds all members' data. The eight privacy rules are written into the database itself, so even a tampered copy of the app cannot get around them, and automatic tests try to break every rule on every change. |
| Signing in | Email plus a 6-digit code (no passwords), sent through Resend from your own domain | Nothing to forget, and it doubles as account recovery. Because there is no Google or Facebook login, Apple does not require "Sign in with Apple". |
| Photos and videos | Locked storage on Supabase; videos shrunk on the phone before upload; location data removed from every file | A phone can only fetch a file after the server checks it is allowed, and the link expires within minutes. |
| Map | Apple Maps on iPhone (Google Maps on Android later) | Free, no extra account. Apple's map can be light or dark but cannot take your exact brand colours, so the pins and cards carry them instead. |
| Notifications | Expo's free push service, sent from the server | The server decides who gets what and when, including 9am Thursday and midnight in each member's own time zone. |
| Timed jobs | Supabase's built-in scheduler, running every minute | Deletes After Midnight files once their four hours are up, and sends the timed notifications. |
| Crash reports | Sentry (free plan) | If the app crashes on someone's phone, I get the cause. |
| Where code lives | Your private GitHub account | This cloud machine is temporary. Everything is saved to GitHub, which also re-runs all tests on each change. |
| Your admin | Founder-only screens inside the app | No separate website to build or secure. The server checks it is really you. |

**Why not the alternatives?**

- **Firebase** (Google's alternative to Supabase): it is hard to enforce on the server rules such as "friends' posts, minus anyone blocked". That is where privacy bugs hide.
- **Flutter** (Google's alternative to Expo): it is viable, but every change would need a full new build before you could see it (30 to 60 minutes or more each time).
- **Native Swift**: it needs a Mac, and Android would become a second, separate app.

**Honest limits you should know about**

- **Check-ins.** The server checks the position the phone reports (within 150 m, accuracy good enough, once per place per day). A determined person can still fake GPS on their phone. Points are a game, not proof.
- **Screenshots on iPhone.** iPhone cannot block screenshots. It only tells the app after one is taken, and screen recordings show a blank. Treat the alert as a deterrent, not a guarantee. A photo of the screen taken with another phone can't be stopped on any platform.
- **After Midnight deletion.** The photo or video is deleted from the server within about a minute of the four-hour mark and is hidden from everyone at exactly four hours. The database's 7-day backups can still contain the caption and time, but not the photo or video.
- **Map colours.** Exact brand colours on the iPhone map would need Mapbox, whose iPhone kit is currently awkward to install with Expo. We can revisit this later.

## 3. Running costs (US dollars, before tax)

| Period | Per month | What's in it |
|---|---|---|
| While building (a few months) | about **$29** | Expo Starter $19 (faster builds, no monthly build cap), Apple $99/yr ≈ $8.25, domain ≈ $1. Supabase stays on its free plan with test data only. |
| Live at 500 members, typical month | about **$35** | Supabase Pro $25, Apple ≈ $8.25, domain ≈ $1. Everything else (Expo, notifications, email, maps, crash reports, GitHub) is free at this size. |
| Live, very busy video month | up to about **$100**, or **$260** without the video settings below | Supabase includes 250 GB of downloads a month, then charges $0.09 per GB. Video is the one cost that can grow fast. |

Paid up front: Apple $99 (yearly) and the domain, about $11 to $20 a year. Android later: Google Play $25, once.

**Video settings that keep the busy-month bill near $100 rather than $260:** videos sent at a slightly smaller size, feed videos that play when tapped (not automatically), and photos of all-members posts kept on the phone so scrolling back doesn't download them again. All of these live in the settings file and can be changed in minutes.

**Supabase's spend cap** is on by default. With the cap on there is never a surprise bill, but once the 250 GB is used up, photos and videos stop loading until the next month. With the cap off, media keeps loading and you pay for the extra. This needs deciding before launch.

Not included: legal advice (privacy policy, terms, under-18s), trademark search, design work (app icon, App Store pictures), your own time, and growth beyond 500 members.

I couldn't open the official pricing pages of Supabase, Expo, Resend and Sentry directly from here. Their figures come from each company's own published documentation and from search results quoting the pricing pages, so check supabase.com/pricing, expo.dev/pricing and resend.com/pricing before you subscribe.

<details><summary>Cost model details</summary>

Usage assumptions (low / typical / high):

- Reference point: 500 approved members, a steady month once live (V1 iPhone; Android not yet live). Storage is taken at month 12 because stored files pile up over time. A month is 30.4 days or 4.35 weeks. Sizes are in decimal MB and GB (1 GB = 1,000 MB). Full model: model.py and variant.py.
- Daily users (members who open the app on an average day): low 125 (25%), typical 200 (40%), high 300 (60%).
- Feed posts per member per week: low 0.5, typical 1, high 2. That is 1,088 / 2,175 / 4,350 posts a month (500 x posts per week x 4.35). Share that are videos: 10% / 20% / 35%.
- Photo size after shrinking on the phone (about 1440 px, JPEG): 0.30 / 0.40 / 0.60 MB, plus a grid thumbnail of 0.03 / 0.04 / 0.05 MB made on the phone.
- Video size. react-native-compressor 2.0.6 'auto' mode with the long side capped at 1280 px (720p). Its source code targets 1.2-2.0 Mbps at that size; the package default of 640 px would give 0.5-0.9 Mbps. Adding about 0.1 Mbps of sound gives 1.3 / 1.6 / 2.1 Mbps. Average length (60 s cap) 12 / 20 / 30 s. So: 12x1.3/8 = 1.95 MB, 20x1.6/8 = 4.0 MB, 30x2.1/8 = 7.9 MB.
- Stored per feed post (media plus thumbnail): low 0.9x0.33 + 0.1x1.98 = 0.50 MB; typical 0.8x0.44 + 0.2x4.04 = 1.16 MB; high 0.65x0.65 + 0.35x7.93 = 3.20 MB.
- Storage growth: low 1,088x0.50 = 0.54 GB a month; typical 2,175x1.16 = 2.52 GB a month; high 4,350x3.20 = 13.9 GB a month. Profile photos add about 0.11 GB once (500 x 0.22 MB).
- Stored total after 12 months: low 6.6 GB, typical 30.4 GB, high 167 GB, against 100 GB included on Pro. High passes 100 GB in about month 7.
- After Midnight posts per member per week: 0.25 / 0.75 / 1.5, which is 544 / 1,631 / 3,263 a month. Video share 25% / 35% / 50%. Each file lives at most 4 hours, so on average only about 0.002 / 0.015 / 0.08 GB sits in storage at any moment. Uploads are inbound traffic, which Supabase does not charge as egress.
- Feed posts viewed per daily user per day (after caching): 15 / 30 / 50. Check: that means each post is seen by about 52 / 84 / 105 members, possible in a newest-first feed. Share of each video actually downloaded (tap-to-play vs autoplay): 50% / 75% / 100%. Friends-only media is kept in memory only, so re-opening the app re-downloads some of it: extra 10% / 20% / 30%. Profile grids load 10 / 20 / 40 thumbnails a day.
- After Midnight posts viewed per daily user per day: 1 / 5 / 15. Basis: average friends 20 / 40 / 80 out of 499 other members. Typical: 53.7 Midnight posts a day x 40/499 is about 4.3 visible, times about 1.2 views each because media is not kept on the phone, which gives 5.
- Other downloads per daily user per day (feed lists, profiles, map pins, logins, signed links, function replies): 1 / 2 / 4 MB.
- Supabase download traffic (egress) per daily user per day:
- Low: feed 15x0.368x1.1 = 6.06, grids 0.3, Midnight 1x0.47, other 1. Total 7.8 MB.
- Typical: feed 30x0.92x1.2 = 33.1, grids 0.8, Midnight 5x1.31 = 6.6, other 2. Total 42.5 MB.
- High: feed 50x3.15x1.3 = 204.5, grids 2, Midnight 15x4.24 = 63.6, other 4. Total 274 MB.
- Supabase egress per month: low 7.8x125x30.4 = 30 GB; typical 42.5x200x30.4 = 258 GB; high 274x300x30.4 = 2,500 GB, against 250 GB included. All media downloads are counted as uncached egress at $0.09/GB. Supabase docs say every new signed link misses the CDN cache, and private buckets with signed links are the chosen design.
- Spend cap (on by default). Once a quota is used up, that usage item is blocked until the next billing cycle. At these rates the 250 GB would run out around day 29 (typical) or day 3 (high), and photos and videos would stop loading. The high and typical totals therefore assume the cap is turned off and the overage is paid.
- Database size after 12 months: low 0.36 GB, typical 0.72 GB, high 1.71 GB, against 8 GB disk included and up to 10 GB recommended for Micro compute. The largest table is in-app notifications (typical 691,000 rows x 0.3 KB = 207 MB), then likes, comments and file records. Also counted: a 60 MB base (empty project, PostGIS, the 100 schools and universities), a 10 MB world-cities list, 50-200 MB of login records and logs, cron history kept 7 days, and 30% headroom.
- Push notifications per month (Expo, free):
- Low 23,000, typical 57,600, high 160,000.
- Typical breakdown: likes 2,175x15 = 32,625; comments 2,175x3 = 6,525; midnight reminder 500x75% switched on x30.4 = 11,400; Thursday plan 500x90%x4.35 = 1,958; points earned (one per check-in) 3,263; friend requests and accepts 1,000; vouch, approval and screenshot alerts 800.
- Likes per post 8 / 15 / 25; comments per post 1 / 3 / 6.
- Login and approval emails per month (Resend):
- Sign-in codes: members stay signed in, so codes are mostly for new phones and reinstalls, 0.2 / 0.4 / 1 per member, which is 100 / 200 / 500.
- Applicants: 20 / 50 / 150 a month, each getting about 3 emails (code, 'request received', decision).
- Totals 160 / 350 / 950 a month, which averages 5 / 12 / 31 a day.
- High assumes at least one day above Resend Free's 100-a-day cap (an invitation wave), so it includes Resend Pro.
- Map loads: daily users x Map tab opens per day (1 / 2 / 4) x 30.4, which is 3,800 / 12,160 / 36,480 a month. These are Apple Maps on iPhone, with no fee and no key.
- Check-ins per member per week: 0.5 / 1.5 / 3, which is 1,088 / 3,263 / 6,525 a month. Each check-in is one server-function call plus a few small database rows.
- Server-function (Edge Function) calls per month: low 101,000, typical 134,000, high 236,000, against 2 million included. That is two jobs a minute (Midnight expiry and due notifications, 2x1,440x30.4 = 87,552) plus the daily audit, check-ins, Midnight posts, one call per push-worthy event and application steps.
- Supabase logins counted: about 550-650 (members plus applicants), against 100,000 included. No paid image transformations are used, because thumbnails are made on the phone. Log storage is roughly 2-11 GB a month, against 20 GB included.
- Expo once live (Free plan):
- 550-700 app installs downloading updates, against the 1,000 included. Members with two devices count twice.
- 2-6 over-the-air updates a month x about 650 installs x about 4 MB = 5-16 GB, against 100 GiB included.
- 1-4 iPhone builds a month, against 15 included.
- GitHub Actions once live: about 30 test-and-deploy runs a month x about 8 minutes = 240 Linux minutes, about $1.44 of the $12 free monthly allowance (2,000 minutes at $0.006).
- One Supabase project only (production). Testing uses the local copy in the container and GitHub Actions. A hosted staging project would add about $10 a month in compute.
- Totals include the yearly fees spread monthly: Apple $99/12 = $8.25, and the domain at $11.17/12 = $0.93 (low and typical) or $20/12 = $1.67 (high). Without them: low $25.00, typical $25.74, high $253.93 a month.
- Price sources:
- supabase.com, resend.com and docs.github.com are blocked from this container.
- Supabase prices were read from Supabase's own pricing and docs source (github.com/supabase/supabase, commit f16dcbf, 16 Dec 2026).
- GitHub's from the github/docs source on GitHub.
- Resend and Expo plan figures from search summaries of their official pricing pages.
- The founder can confirm at supabase.com/pricing, expo.dev/pricing and resend.com/pricing.

| Service | Plan | Low | Typical | High | Basis |
|---|---|---|---|---|---|
| Supabase (database, logins, storage, server functions, scheduled jobs) | Pro base fee ($25/month, includes $10 compute credit that covers one Micro project) | $25 | $25 | $25 | Pro is $25 a month per organisation. Micro compute costs $0.01344/h x 730 h = about $9.81, which the $10 monthly credit covers, so one Micro project within quota costs $25. Included: 250 GB uncached egress, 250 GB cached egress, 100 GB storage, 8 GB disk, 100,000 MAU, 2M function calls, 20 GB logs, daily backups kept 7 days. |
| Supabase compute upgrade (only if needed) | Micro (covered by credit); high scenario assumes Small | $0 | $0 | $5.04 | Micro (shared CPU, 1 GB RAM, recommended for databases up to 10 GB) is enough for 0.4-1.7 GB of data. The high case allows for moving to Small (2 GB RAM) if busy evenings feel slow: $0.0206/h x 730 h = $15.04, minus the $10 credit = $5.04 extra. Compute is not covered by the spend cap. |
| Supabase egress overage (photo and video downloads) | Pro: 250 GB uncached egress included, then $0.09/GB | $0 | $0.74 | $202.46 | Low: 30 GB, within quota, $0. Typical: 258 GB - 250 = 8.2 GB x $0.09 = $0.74. High: 2,500 GB - 250 = 2,250 GB x $0.09 = $202.46. All media counts as uncached, because each viewer gets their own signed link and each new link misses the CDN cache. With the spend cap on, nothing extra is charged, but media stops loading once 250 GB is used (about day 29 typical, day 3 high). With cheaper video settings (640 px cap and tap-to-play in the feed), high falls to 713 GB, which costs $41.63. |
| Supabase storage overage (photos and videos kept) | Pro: 100 GB included, then $0.0213 per GB-month | $0 | $0 | $1.43 | Month-12 stored totals: low 6.6 GB and typical 30.4 GB, both within 100 GB. High is 167 GB: 67 GB x $0.0213 = $1.43, rising by about $0.30 for each further month. After Midnight files are deleted within about 4 h, so they add almost nothing (about 0.08 GB at any moment in the high case). Object versioning stays off, so deleted files are not kept. |
| Supabase other usage (MAU, function calls, disk, logs, image transformations) | Pro included quotas | $0 | $0 | $0 | MAU about 550-650 against 100,000. Function calls 101k / 134k / 236k against 2M ($2 per extra million). Database 0.36 / 0.72 / 1.71 GB after 12 months, against 8 GB disk ($0.125/GB beyond). Logs about 2-11 GB against 20 GB ($0.50/GB beyond). Image transformations: none, because thumbnails are made on the phone ($5 per 1,000 origin images beyond 100 if used). Realtime is not needed in V1. |
| Expo (builds and over-the-air updates) | Free once live (Starter $19/month only during the build months, listed under one-time costs) | $0 | $0 | $0 | Free includes 1,000 update users and 100 GiB update bandwidth a month. Expected use is 550-700 installs and about 5-16 GB (2-6 updates x about 650 installs x about 4 MB). iPhone builds: 1-4 a month against 15 free, on a low-priority queue that can wait 90+ minutes. Free accounts cannot be charged overage. If the founding-member limit becomes 1,000, installs could pass 1,000 and Starter ($19) would be needed. |
| Expo Push Service (notifications) | Free | $0 | $0 | $0 | About 23,000 / 57,600 / 160,000 pushes a month. Typical breakdown: likes 32,625, comments 6,525, midnight reminder 11,400, Thursday plan 1,958, points 3,263, friend requests 1,000, other 800. Sending is free, limited to 600 a second. The biggest burst is about 450 midnight reminders, spread across time zones. |
| Resend (login codes and approval emails) | Free (3,000/month, 100/day); high assumes Pro $20 for a month with a sign-up wave | $0 | $0 | $20 | Emails per month: low 500x0.2 + 20x3 = 160; typical 500x0.4 + 50x3 = 350; high 500x1 + 150x3 = 950. All are within 3,000 a month. The high month assumes at least one day above 100 emails, so it includes Pro: $20 for 50,000 emails with no daily cap, $0.90 per extra 1,000. |
| Sentry (crash reports) | Developer (free): 1 user, 5,000 errors/month | $0 | $0 | $0 | 500 members should produce far fewer than 5,000 errors a month. Errors above the quota are dropped, not billed. |
| GitHub (private code, automatic tests and deploys, GitHub Pages for policy pages) | Free: $12/month included Actions compute (2,000 Linux minutes at $0.006), Pages free from a public repo | $0 | $0 | $0 | Once live: about 30 runs x 8 min = 240 min = $1.44 of the $12 allowance. Without a card on file, usage stops at the allowance rather than being billed. The privacy, support and deletion pages are on free GitHub Pages. |
| Maps (Apple Maps on iPhone via react-native-maps) | No fee, no key | $0 | $0 | $0 | Map loads 3,800 / 12,160 / 36,480 a month (daily users x 1 / 2 / 4 opens x 30.4). Native MapKit has no usage fee beyond the Apple membership. On Android later, Google Maps SDK without a map ID is free and unlimited. A map ID would move loads to $7 per 1,000 after 10,000 free, so avoid it. |
| Apple Developer Program (yearly fee spread monthly) | $99 per membership year | $8.25 | $8.25 | $8.25 | $99 / 12 = $8.25. The local-currency price may differ. |
| Domain name for email and policy pages (yearly fee spread monthly) | .com at cost (Cloudflare Registrar), or a typical registrar | $0.93 | $0.93 | $1.67 | Verisign wholesale $10.97 + ICANN $0.20 = $11.17 a year at cost, / 12 = $0.93. Other registrars charge up to about $20 a year, / 12 = $1.67. Forwarding support@ to the founder's inbox is free with the registrar. |

Correction applied after review: the high case passes 100 GB of storage during month 8, not month 7. No totals change.

</details>

## 4. Accounts you need

| Account | Cost | Needed by | Wait | Notes |
|---|---|---|---|---|
| GitHub | Free | Day 1 | Minutes | Connect it to Claude at claude.ai/connect-github, so I can save the code. Without it, work is lost when this cloud machine closes. |
| Apple Developer Program | $99/year | Step 2 (first build on your iPhone) | Individual: usually 1-2 days, sometimes longer. Company: first a free D-U-N-S number (up to about a week), then Apple's review. | Start this first, because it is the longest wait. You choose individual (your legal name is shown as the seller, and in the EU declaring yourself a trader can make your address public) or company (company name shown; needs a registered company). |
| D-U-N-S number | Free | Before Apple, company route only | Up to 5 business days, plus up to 2 more before Apple can see it | Only if you enrol as a company. |
| Expo | Free; Starter $19/month while building | Step 2 | Minutes | Builds the iPhone app and sends updates to your phone. |
| Supabase | Free while building; Pro $25/month from the private beta | Step 2 (hosted copy); building starts on a private copy here | Minutes | The region can never be changed, so tell me Frankfurt or Zurich before the project is created. |
| Domain name | About $11-20/year | Step 3 (login emails to real applicants) | Minutes to buy; settings take up to a few hours to apply | Use a neutral or company name until the trademark check is done. |
| Resend | Free (3,000 emails a month, 100 a day) | Step 3 | Minutes, plus verifying the domain | Delivers the login codes. Supabase's own sender reaches only your team, 2 emails an hour. |
| TestFlight app on your iPhone | Free | Step 2 | Minutes | Apple's app for installing test versions. |
| Sentry | Free | Step 23 (before the beta) | Minutes | Crash reports. |
| Google Play Console | $25 once | Android phase | Identity checks can take days. New personal accounts must run a 14-day test with 12 testers; company accounts are exempt | Not needed for the iPhone V1. |
| Firebase and Google Cloud | Free (a card is needed for Google Cloud) | Android phase | Minutes | Android notifications and the Android map key only. |

Keys and passwords always go into each service's own settings or this session's secure form, never into the chat. I'll guide you through each one when it is needed. This session will also need permission to reach Supabase and Expo; I'll ask when we get there.

## 5. Section 9: what needs deciding, and when

None of these stops building from starting. Each goes into the settings file with a placeholder until you decide.

| Question | When I need the answer | Placeholder I'll use |
|---|---|---|
| Founding members: first 500 or first 1,000? | Before the 500th member is approved, which in practice means before public launch. No build step needs it. | FOUNDING_MEMBER_LIMIT = 500 in the config file, which matches the text on the membership card screen. Membership numbers are stored from day one, so the limit can be changed until it is reached. |
| Point values per place, and the thresholds for Member and Insider. | The private beta, when real members start checking in. Step 5 can be built and tested with placeholders. Each place's value is typed in when the place is added (seeded for testing, then through the step 8 admin view). | DEFAULT_PLACE_POINTS = 10, MEMBER_THRESHOLD = 100 points, INSIDER_THRESHOLD = 500 points, all in the config file. Each place can override the default value. |
| How many Keys each level receives. | The private beta. Step 1 builds Keys using whatever numbers are in the config file. | KEYS_PER_LEVEL: Guest 0, Member 3, Insider 5 (a total, topped up when the level is reached). The founder has unlimited Keys. The '3 Keys left' on the profile screen is sample data. |
| Should the university route stay at five acceptances? | Public launch. Step 1 reads the number from the config file. | UNIVERSITY_ACCEPTANCES_REQUIRED = 5. During the private beta few universities will have five members, so the founder approves those applicants by hand. |
| 'Niche Wish' inside an app called Niché: keep the name or rename? | The start of V2. Niche Wish is not in V1, and nothing in V1 shows the name once the Posts / Niche Wish / Houses switch on the Feed is hidden. | Not built in V1, so no placeholder is needed. If it is ever shown, the name lives in the config file. |
| Members aged 16 and 17: legal advice on location sharing, nightlife content and venue recommendations for under-18s. | Before real under-18s join the private beta, and before the first App Store submission (Apple's age-rating questions and privacy details). No build step needs it. | MIN_AGE = 16 in the config file. Date of birth is stored and under-16s are blocked. Following the founder's decision, no features are restricted by age, but the app is built so an under-18 restriction (for example forcing location Off or hiding Midnight) could be switched on later without rework. A safe interim option is to invite only over-18s to the private beta until the advice arrives. That is the founder's call. |
| Privacy policy, terms, and consent wording for location data. | Before any real person's data is collected (private beta) and before App Store submission, where Apple asks for a privacy policy link. Step 5 needs a draft of the text shown in the iPhone's location permission pop-up. | Placeholder policy and terms pages marked DRAFT. Placeholder location pop-up: 'Niché uses your location only when you tap Check in, to confirm you are at the place. Your exact position is never shown to anyone.' The terms must state zero tolerance for objectionable content and abusive members, which Apple expects of apps where members post content. |
| Name and trademark check. | Before the App Store listing and public launch, and before buying a domain or printing anything. The first test build needs a permanent internal app ID (the bundle ID). | APP_NAME = 'Niché' in the config file. Use a neutral permanent app ID that does not contain the name (for example com.<company>.members), so a rename later only changes what users see. |

## 6. Decisions I need before step 0

1. **Approve the tools (section 2) and the plan (section 9 below).** The brief asks me to wait for this.
2. **Supabase region**, which is permanent: Frankfurt by default, or Zurich if your company is Swiss.
3. **Apple account type**: individual or company (see section 4).
4. **Domain name** for login emails and the support address. Use a neutral or company name until the trademark check is done.
5. **The app's permanent internal ID** (Apple's "bundle ID"). It can never change after the first upload, so I suggest a neutral one that doesn't contain "Niché", for example com.yourcompany.members. Members never see it.
6. **Expo Starter at $19 a month while building**, or the free plan. Free gives 15 iPhone builds a month in a slow queue and stops completely when they run out.
7. **No Directors in V1**: you approve members, set weekly plans, manage places and moderate. The Director role is stored, so it can be switched on later without rework.
8. **Apple's map on iPhone**: light or dark and muted, but not your exact brand colours.

## 7. Where I'd depart from the brief or the screens (please confirm)

- **Founder approvals from the start.** On day one nobody can vouch, so your Approve and Reject list arrives in step 3 rather than with the admin view. Approvals you make are recorded as "approved by founder".
- **A first iPhone build early (step 2)**, so an Apple delay can't hold up the finish and you can see progress on your own phone.
- **Notifications built early (step 5)**, because approvals, vouch requests and friend requests need them.
- **The reports queue arrives with blocking (step 9)**, because Apple expects reports to be dealt with promptly. You get a push and an email for each new report.
- **Message button and "default chat privacy" setting hidden** until chat is built in V2. The brief lists them under V1, but they would lead nowhere.
- **The "Other" city option becomes a search over a built-in world-city list**, not free text. Typed text can't be put on a map or given a time zone.
- **Members' cities are shown only to accepted friends who share location.** Several screens show cities next to non-friends' names; the written rule wins.
- **The level card has three steps** (Guest, Member, Insider). Director is a role you give, not a points level, so the "eligible for Director" line goes.
- **The membership number and Founding mark are stored from day one but not shown until the V2 membership card**, unless you'd like them shown on the profile now.
- **Neutral wording** ("Do you know them?" rather than "her"), and the vouch card shows the professor's name and the years, as section 3 requires.
- **Social links are typed handles.** There is no signing in to Instagram, X, TikTok or LinkedIn.
- **City, location sharing and photo can be changed later.** The setup screen promises this, so they are added to Settings and Profile.
- **One Weekend destinations list for everyone**, managed by you and ranked by "I'm going".

## 8. Smaller gaps in the brief, with the default I'll use

I'll use these unless you tell me otherwise. Most can be changed later. Step numbers mentioned in this list refer to the brief's section 8 items, not to the plan in section 9. Where an item conflicts with the "Added after the review" list at the end, the later list wins.

1. **What an applicant enters to create an account.** The gate asks only for school or university, years and a professor. It has no name, email or phone, date of birth, photo or password. Yet the vouch card shows the applicant's name, and section 2 requires date of birth at sign-up.  
   *Default:* Before the school or university questions, ask for: first name, surname, email address (confirmed with a 6-digit code sent by email), date of birth, and an optional photo. No passwords and no phone number.
2. **Signing back in.** The gate has no way for an existing member or a waiting applicant to sign in again after logging out or on a new phone, and there is no account recovery. Log out is a V1 requirement, so this is needed.  
   *Default:* Add 'Already a member? Sign in' to the gate. Sign-in uses the email address plus a one-time code, which also covers recovery. Sign in with Apple can be added later. Apple's current rules on when it becomes required should be checked if Google or Facebook sign-in is ever added.
3. **How the very first members get in.** On day one there are no members to vouch, accept or send Keys, so the founder must be able to approve people from step 1. The admin view is only planned for step 8.  
   *Default:* Create the founder account with a one-off setup script. From step 1 the founder has a simple founder-only Applications list with Approve and Reject, plus unlimited Keys. The fuller admin view still comes in step 8.
4. **Schools with no members yet, and universities with fewer than five members, can never approve anyone through the normal route, so those requests would stay pending for ever.**   
   *Default:* Such applications go automatically to the founder's Applications list (every application is visible there anyway). The applicant sees the normal pending screen.
5. **Which members receive a school-route vouch request.** 'Goes to members of that school' could mean every member of the school or only those whose years overlap. At a big school, a push to every member for every applicant would be noisy and would spread the applicant's details widely.  
   *Default:* Send it to active members of that school whose years overlap the applicant's, allowing 2 years either side (a config value). If nobody overlaps, send it to all members of the school. If the school has no members, send it to the founder. Each recipient gets one push, and the card disappears for everyone once the application is resolved.
6. **How an applicant proves who they are to a vouching member.** The only evidence is a professor's name and years. There is no photo or ID, and the screen 10 card shows only a name and class year.  
   *Default:* Show the vouching member the applicant's full name, optional photo, school, years from and to, optional university and the professor's name. No ID documents. Every vouch is recorded with the voucher's name, so the founder can see who let whom in.
7. **Sending the request to a named member.** Screen 9 has a 'Member's name' box. If it suggested or confirmed names, a non-member could find out who belongs, which breaks rule 1. It is also unclear how a name is matched when two members share it, and how many members can be named.  
   *Default:* The applicant types a full name. The server quietly looks for active members of the same school with that name (ignoring accents and capitals) and sends the request to them. The applicant always sees the same 'Sent' message, whether or not anyone matched. Up to 3 names per application (a config value).
8. **What 'I don't know her' (a decline) does on the school route.** One vouch approves, but nothing says whether declines can ever reject, or what happens if everyone declines.  
   *Default:* A decline is recorded and removes the card for that member only. It never rejects the application. Only the founder can reject.
9. **University route: whether any number of declines rejects the applicant, who receives the request, and whether the applicant sees progress such as '3 of 5'.**   
   *Default:* The request goes to all active members who list that university. Five acceptances approve automatically. Declines never reject on their own; only the founder rejects. The applicant sees 'pending' only, with no count.
10. **Whether a university entered on the school route counts.** School-route members can add an optional university that nobody checks. Should they count as 'members of that university' who can accept university-route applicants?  
   *Default:* Any active member who lists the university can accept, and the founder sees who accepted. Stricter alternative: only members who themselves joined by the university route.
11. **Whether a Guest (level 1) can vouch or accept.** The role table gives vouching to no level. Everyone starts as a Guest until they earn points, so if Guests cannot vouch, nobody can at launch.  
   *Default:* Any active member, Guests included, can vouch and accept.
12. **How a Key is delivered: as a link or a code, whether it expires, whether it is tied to one person, and whether it can be cancelled.** A link opened on a phone without the app loses its information on the way through the App Store.  
   *Default:* A Key is an 8-character code. 'Send a Key' opens the phone's share menu with a ready-made message containing the code and the download link (the TestFlight link during the beta). The holder taps 'I was sent a Key' and types the code. Single use, valid for 14 days (a config value). The sender can cancel an unused Key and gets it back.
13. **How Keys are handed out over time (section 9 covers only the numbers).** Are they a one-off allowance or topped up every month? Are they granted when a level is reached? Do unused Keys carry over? Does the founder have unlimited Keys?  
   *Default:* A one-off allowance granted on reaching each level. Unused Keys carry over, and the founder has unlimited Keys. A Guest's profile shows 'Keys unlock at Member level' instead of '0 Keys'.
14. **What a Key holder must still enter.** 'Skips the request and goes straight to setup', but the profile needs a school or university with years, and section 2 needs a date of birth. The setup screen collects neither.  
   *Default:* A Key holder enters name, email, date of birth, and a school and/or university from the lists with years. No professor and no vouch are needed; approval is instant. The founder can see which member's Key they used.
15. **Whether current pupils can apply.** The gate says 'Alumni only, 16 and over', but nothing stops someone entering a 'to' year in the future, and no limits are set for the years.  
   *Default:* Alumni only: the 'to' year must be this year or earlier, 'from' must be no later than 'to', and the earliest allowed year is 1940.
16. **What a blocked under-16 sees, and whether their details are kept.**   
   *Default:* Check the date of birth before anything is saved. Show 'Niché is for members aged 16 and over' and store nothing. Members cannot change their own date of birth later; only the founder can.
17. **Rejection and withdrawal.** Nothing says what a rejected applicant sees, whether they can apply again, whether applicants can withdraw or correct an application, or whether old applications expire.  
   *Default:* A rejected applicant sees a neutral 'Your request was not approved' and can apply again after 90 days (a config value). An applicant can withdraw from the pending screen. Applications never expire on their own; the founder sees how long each has waited.
18. **Whether the founder is membership number 0001 and a founding member, and when numbers are given out.** Screens 5 and 23 show a sample 'No. 0001'.  
   *Default:* The founder is No. 0001, a founding member, and counts towards the founding limit. Numbers are given in order at the moment of approval (Key holders included) and are never reused, even after an account is deleted.
19. **The preset city list.** Screen 15 shows Madrid, London, Geneva, Gstaad and Paris, but Part 1 says sample places are placeholders. The map also shows Mykonos and St. Moritz, which are not on the list.  
   *Default:* Start with the five cities on the screen, each stored with its map position and time zone, held as a list the founder can edit. The founder confirms the real list before the beta.
20. **How a free-text 'Other' city gets a map position, a time zone and a weekly plan.** Typed text such as 'Gstaad (winter)' cannot be placed on a map.  
   *Default:* Replace the free-text box with a search over a built-in list of world cities (from a free public dataset), which already includes each city's position and time zone. Members in a city with no weekly plan see 'No plan for your city yet' and get no Thursday push.
21. **What 'city' means: the home city the member picked, or the city the phone is currently in.** The map title 'Who's in town' and pins in holiday places suggest live location. The setup screen suggests a city chosen once. This changes the location permission, battery use and the privacy policy.  
   *Default:* V1 uses the city the member chose, and they can change it at any time (for example when travelling). The phone's GPS is used only at the moment of a check-in. No tracking in the background.
22. **Whose 'local time' the Thursday 09:00 plan push and the 00:00 midnight reminder use: the city's time zone or the phone's.** Members travel, and 'Other' cities may have no known time zone.  
   *Default:* The Thursday plan goes out at 09:00 in the plan city's time zone, to members whose chosen city it is. The midnight reminder goes out at 00:00 in the time zone the member's phone last reported (the app records it each time it is opened), falling back to the city's time zone.
23. **How close a member must be to check in.** The rule says 'physically at the place', with no distance given and no handling of a weak GPS signal or very large places such as a ski area.  
   *Default:* CHECKIN_RADIUS_METRES = 150 in the config file, with an optional larger radius per place. The check-in is refused if the phone's own accuracy estimate is worse than the radius.
24. **What 'one check-in per place per day' and 'this week' mean: which time zone sets the day, and whether a week is Monday to Sunday or the last 7 days.**   
   *Default:* A day is the calendar day in the place's own time zone. 'This week' means the last 7 days.
25. **Whether 'Most visited this week' and the 'Friends here' list and counts (for example '14 friends', '14 this week') may include people who have location sharing off.** Counting them would leak their check-ins, against rule 2. 'Here now' is also not defined.  
   *Default:* Rank 'Most visited' by the check-ins of members whose location sharing is on, over the last 7 days, without showing names, and only once a place has a minimum number of check-ins. Every friend count and the 'Friends here' list include only friends whose location sharing is on. 'Here now' means checked in within the last 2 hours (a config value).
26. **What friends see of a check-in when the member's location sharing is Off (setup says 'You can still check in to places'), and whether past check-ins become visible if sharing is turned on later.**   
   *Default:* With sharing Off, nobody sees the check-in; it only earns points. Each check-in records whether sharing was on at that moment. Check-ins made while sharing was off never become visible, and turning sharing off hides all past check-ins straight away.
27. **Whether points or levels can ever go down, for example if the founder raises a threshold later.**   
   *Default:* Points only go up, and nobody is ever moved down a level. A higher threshold applies only to people who have not yet reached that level.
28. **What 'points earned' shows, given that profiles show the level and not the points total.** Does a member see their own total or their progress to the next level? Does a check-in also send a push, even though the member just did it themselves? Is there a notice on moving up a level?  
   *Default:* After a check-in the member sees 'You earned 30 points' on screen and in their own notifications list, with a push that can be switched off, as the brief lists it. Their own level card shows a progress bar to the next level, without numbers. Other members only ever see the level. Moving up a level sends an in-app notice and a push saying how many Keys were added.
29. **Who adds places, and whether 'Tag a place' is limited to those places.** Step 3 (Feed) uses place tags, but places only arrive in step 5.  
   *Default:* Only the founder adds places (name, city, type, position, points, radius). 'Tag a place' picks from that list only. A few test places are seeded during step 3, and the tag picker is finished in step 5.
30. **What the Feed contains: every member's 'All members' posts, or only friends' posts.** There is no following, so this is not obvious.  
   *Default:* The Feed shows every member's 'All members' posts plus friends' 'Friends only' posts, newest first, leaving out anyone blocked.
31. **Video limits and photos per post: maximum video length, file size, and whether a post can have several photos.**   
   *Default:* One photo or one video per post. Videos up to 60 seconds (a config value), shrunk on the phone before upload, with an upload limit of 100 MB. Photos are resized to at most 2048 pixels wide.
32. **Comment controls.** Nothing covers deleting your own comment, a post's author removing comments, or reporting a comment. Apple expects every kind of member content to be reportable.  
   *Default:* Members can delete their own comments. Authors can delete any comment on their own posts. Every comment has Report. Authors can delete their own posts (as screen 11 says) but cannot edit them in V1.
33. **What blocking does, and where it can be done from.** The brief allows blocking only from a post menu, so a member who never posts but harasses through comments or friend requests cannot be blocked.  
   *Default:* Block and Report are also on member profiles and on comments. Blocking ends any friendship and pending requests and hides each person's profile, posts, comments, likes, check-ins, plan replies and vouch cards from the other. The blocked person is not told. Members can unblock from the blocked list in Settings.
34. **Unfriending, declining a friend request and cancelling a request you sent are not described.** Screen 18 shows only Accept.  
   *Default:* All three are allowed and happen silently, with no notification.
35. **How names are shown.** Screens show 'Clara M.' (first name and initial), but search is by name, and vouchers need the full name.  
   *Default:* Show the full first name and surname to members, since it is a closed club. Search matches either name, ignoring accents.
36. **Whether After Midnight is open at all hours.** The wording 'After Midnight is open' suggests it might only open at night.  
   *Default:* Members can post and view at any time. Only the reminder is tied to midnight.
37. **What an After Midnight post can include.** The New post screen offers a caption and a place tag for both Feed and After Midnight, but the midnight_posts table has neither, and likes and comments are not mentioned.  
   *Default:* An optional caption, no place tag, and no likes or comments. Friends only, always.
38. **The screenshot alert.** Nothing says whether the author learns who took the screenshot, whether screen recording counts, or whether the alert appears in the notifications list (the list in section 4 leaves it out).  
   *Default:* The author gets a push and an in-app notice naming the friend who took the screenshot. On iPhone, After Midnight content is hidden while the screen is being recorded.
39. **Reported After Midnight posts and the four-hour deletion.** A reported post can be wiped (rule 4) before anyone reviews it, yet the founder may need to act on the person who posted it.  
   *Default:* Rule 4 wins: the media is deleted at expiry no matter what. The report keeps who reported it, who posted it, the time and the reason. A post reported by 2 or more members (a config value) is hidden at once until reviewed.
40. **The ranked destinations list on the Weekend tab.** There is no table for it, and nothing says who creates destinations, how they are ranked, whether the list is per city or for everyone, or how long an 'I'm going' lasts. The screen mixes ski resorts, city districts and a club night.  
   *Default:* One list for all members, managed by the founder (name, category, country). It is ranked by how many members tapped 'I'm going'. The count is shown to everyone; names only to friends. 'I'm going' lasts until the member removes it or the founder archives the destination.
41. **Where friends see each other's 'I'm in for' Dinner or Club answers.** No screen shows them, and nothing says whether answers reset each week.  
   *Default:* Under the plan card: 'Friends in for dinner: Clara, Max', shown to friends only, and only for friends whose location sharing is on. Answers belong to that week's plan, so they reset automatically each week.
42. **Weekly plan details: which days the dinner and the club are for, whether the plan has a written message, what happens if it is entered after 09:00 on Thursday, and what cities without a plan show.**   
   *Default:* The founder picks a restaurant and a club from the places list, with day labels (Friday dinner, Saturday club by default) and an optional one-line note, and can schedule plans ahead. A plan published after Thursday 09:00 sends its push straight away. Cities without a plan show 'No plan for your city this week'.
43. **Whether Directors exist in V1, or whether the founder does their jobs (approving, setting weekly plans, managing venues, moderating).** Their dashboard is in Later.  
   *Default:* No Directors in V1. The founder does all their jobs through the founder-only screens. The 'director' role is stored, so it can be switched on later without rework.
44. **Handling reports.** Nothing says who reviews them, how fast, what can be done, or what the reporter sees. The step 8 admin view leaves reports out. Apple expects apps with member content to have reporting, quick action on reports (Apple's review notes have asked for 24 hours; check the current rules), blocking, a content filter, terms with zero tolerance, and a published contact address.  
   *Default:* Reports go to a queue in the founder-only screens, and the founder aims to act within 24 hours. The founder can remove content, suspend or remove a member, or dismiss the report. Reporters choose a reason from a short list and see 'Thanks, we'll review this'. A basic banned-words filter checks captions and comments. Terms are accepted at sign-up, and a support email is shown in Settings.
45. **What happens when an account is deleted: to its posts, comments, likes, check-ins, vouches given, unused Keys, membership number and founding place.**   
   *Default:* Deletion is immediate and permanent. Profile, photos, videos, posts, comments, likes, After Midnight posts, check-ins and plan replies are erased from the server. Friendships end. Vouches given stay on record without the name ('a former member'), so the people they approved remain members. Unused Keys are cancelled. The membership number is retired and never reused, and the founding place is not freed. Anyone who comes back must apply again and gets a new number.
46. **Which notification switches exist.** Screen 8 shows only the Thursday plan and the midnight reminder, but section 4 lists seven kinds of notification.  
   *Default:* One on/off switch for each push type: friend requests, vouch requests, likes, comments, Thursday plan, midnight reminder and screenshot alerts. All on by default. The in-app list always shows everything.
47. **Where the founder's admin view lives, and what goes in it.** Step 8 lists approvals, places and weekly plans, but reports, destinations, member suspension and a Reject button (missing from screen 28) are also needed. A web version is out of scope.  
   *Default:* Founder-only screens inside the app: applications (approve and reject), places, weekly plans, Weekend destinations, the reports queue, and members (suspend or remove).
48. **App review access.** Apple's reviewers must be able to get past the members-only gate, which needs a ready-made test account with sample content.  
   *Default:* A reviewer account approved by the founder, with clearly marked sample content that real members never see, plus a note to reviewers explaining the vouching gate.
49. **The starting data model is missing fields the screens and rules need.** users: email, surname, time zone, social handles, notification settings, phone push tokens. applications: years, optional university, several named members. keys: code, expiry, status. places: country, time zone, check-in radius. check_ins: whether it was visible to friends. midnight_posts: media type and caption. weekly_plans: note and scheduled send time. Tables for destinations and 'going', report reasons and status, and notification settings are also missing.  
   *Default:* The build adds these fields. The founder does not need to decide anything here.
50. **What a suspended member sees, and what a waiting applicant must allow so they can be told about approval.** A push needs the phone's permission, which the applicant may refuse.  
   *Default:* A suspended member sees only a 'Your membership is paused, contact us' screen. Applicants are asked to allow notifications right after submitting, and an approval email is also sent.
51. **What non-friends see on a member's profile.** Rule 3 means post counts must not reveal friends-only posts. Nothing says whether someone's whole friends list can be browsed, or who sees the social media links.  
   *Default:* The post count and grid include only posts the viewer is allowed to see. Others see a friend count and the mutual friends, but not the full list. Social links are shown to all members.
52. **The app's language.** Members are in Switzerland, France, Spain, Italy and Latin America, and the brief does not say.  
   *Default:* English only in V1, with all wording kept in one place so translation is possible later.

**Added after the review:**

- **Hidden location data in photos and videos.** iPhone photos and videos carry GPS tags. Every upload is re-encoded with location data removed (the original file is never sent), and automatic tests check this.
- **Test and Apple-review accounts never use membership numbers or founding places.** The numbering is reset before real members arrive, so you stay No. 0001.
- **Date of birth comes first.** Under-16s are refused before any code is sent, so nothing about them is stored.
- **Signing in never reveals whether an email belongs to a member.** Every email gets the same response.
- **One account per phone for notifications.** A phone's notification address is removed when someone signs out, so notifications never reach the wrong account.
- **Rule 2 applies to counts as well as names.** "Most visited" counts only people who share their location, and a place appears only once it has a minimum number of check-ins. Weekend "I'm in for" names show only for friends who share location; with sharing off, your answer stays private.
- **You can moderate people who blocked you.** Admin screens ignore blocks, so a member who blocks you can't hide from moderation.
- **Apple's reviewer account** signs in with a password, can delete itself by typing a confirmation, and can be re-created by a script. Its sample content is visible only to the reviewer. Its check-in exception (Apple's reviewers can't travel to a venue) needs your approval in step 26.
- **Rejected applicants can delete their data.** Otherwise it is kept for the 90-day re-apply period, and the privacy policy will say so.
- **Points earned sends a push**, as the brief says, with an off switch.

## 9. The build plan

Each step ends with a short report: what now works, a pass or fail line for each privacy rule, pictures of the new screens in both themes, and what comes next. From step 2, most steps also arrive on your iPhone. The numbers in brackets are the section 6 rules whose server tests land in that step. Rules 5 and 6 are about chat, which doesn't exist in V1; from step 1 the server refuses any chat data, and every report says so.

| # | Step | What gets built | What you'll see | Rules |
|---|---|---|---|---|
| 0 | **Set-up** | You create the accounts in section 4. I create your private code store, the single settings file (name, founding limit, minimum age, points, levels, Keys, check-in distance, After Midnight lifetime, video limits), the empty five-tab app in both themes with the right fonts, a private test copy of the server, and the automatic tests. | Pictures of the empty app in Alpine and Midnight, so you can approve the look before real screens are built. |  |
| 1 | **Signing in and your founder account** | Email-code sign-in; you as member No. 0001; the 44 schools and 56 universities loaded exactly as listed; test and reviewer accounts marked so they never use numbers; sign-in that never reveals who is a member. | Sign-in screens; the test list. | 1, 5, 6 |
| 2 | **Niché on your iPhone** | The first real build, with every permission message (location, precise location, camera, microphone, photos, notifications) and a placeholder icon, sent to TestFlight. | The app on your own phone; you sign in. If Apple hasn't approved your account yet, I carry on and come back to this. |  |
| 3 | **Applying** | The gate: date of birth first (under-16s refused), name, email code, school or university, years, professor. The pending screen. "Ask a member directly". Your Approve and Reject list, with a push and an email when something needs you. | Apply with a second email address, then approve yourself. | 1 |
| 4 | **First-time setup** | City (preset list plus world-city search), optional photo with location data removed, location sharing Off by default. | Go from approval through setup to the tabs. | 1, 2 |
| 5 | **Notifications** | The in-app list, push delivery and the approval email. | Your phone gets the "you're approved" push. | 1 |
| 6 | **Vouching and university acceptances** | Requests go to members of the school, overlapping years first; one vouch approves; decliners are never revealed; five university acceptances approve automatically; schools without members route to you. | Test members vouch on cue, and you watch the applicant get in. | 1 |
| 7 | **Keys** | Send a Key (a code through the share menu); redeem it with "I was sent a Key". Single use, expires after 14 days. | Send yourself a Key and redeem it. | 1 |
| 8 | **Profiles and friendships** | Your profile and other members' profiles; find members by name; request, accept, decline and unfriend; mutual friends. Cities only for friends who share. | Befriend a test member and see what each side sees. | 1, 2 |
| 9 | **Blocking and reporting** | Block and Report on posts, comments and profiles; the blocked list; your reports queue. | Block a test member; they vanish everywhere. | 7 |
| 10 | **Feed: photo posts** | Post a photo with a caption, audience and optional place; newest first; word filter; delete your own. | Post for all members and for friends only, and see who can see what. | 3, 7 |
| 11 | **Likes and comments** | Likes, comments, deleting comments, and reporting comments. | Like and comment with a test member. | 3, 7 |
| 12 | **Video posts** | Video shrunk on the phone, 60 seconds at most, size limit enforced by the server, plays on tap. | Post a video from your phone. | 3, 7 |
| 13 | **After Midnight: posting** | Friends only; grid with time left; delete your own; Report on others' posts; hidden by the server at exactly four hours. | Post, view and delete. | 2, 3, 7 |
| 14 | **After Midnight: deletion** | Every minute, expired photos, videos and thumbnails are deleted from storage, with retries and a daily check. | A test member's post with a 10-minute test lifetime disappears, with a deletion log entry. | 4 |
| 15 | **Screenshot alerts** | On iPhone, the author is told which friend took a screenshot; screen recordings show blank. Android blocking switches on in the Android phase. | A test member's screenshot alert arrives on your phone. | 3, 7 |
| 16 | **Places and the map** | A real map with a pin per city; tap a pin to see which friends are there; "Most visited" and "Lift a fork" lists. | Your friends' cities on the map. | 2, 7 |
| 17 | **Check-ins, points and levels** | Check in within 150 m, once per place per day; points per place; level card; Keys per level; points notification. | Check in at a test place you name (your home or a café), then see the second try that day refused. | 2, 7, 8 |
| 18 | **The Weekend** | Your city's Thursday plan card, "I'm in for" dinner or club (friends only), ranked destinations with "I'm going". | Answer the plan and see what friends see. | 1, 2, 7 |
| 19 | **Timed notifications** | Thursday 09:00 in each city's time zone and the midnight reminder at 00:00 on each member's phone, tested across time zones, including clock-change days. A "send me a test now" button for you. | Real pushes on your phone. | 1 |
| 20 | **Settings** | Theme, city and sharing, social links, notification switches, log out. | Switch to Midnight; switch the reminder off. | 1, 2 |
| 21 | **Account deletion** | Erases photos, videos, posts, comments, likes, check-ins and the login. Rejected applicants can delete their data too. | Delete a test account and see the log proving it is gone. | 3, 4 |
| 22 | **Your admin screens** | Add places with their points, publish weekly plans, manage destinations, suspend members. Approvals and reports already exist. | Publish next Thursday's plan for a test city. | 1, 8 |
| 23 | **Ready for real people (1)** | App toolkit upgrade, crash reports, a new TestFlight build. | The new version on your phone. |  |
| 24 | **Ready for real people (2)** | Privacy policy, terms, support and account-deletion pages on your domain. I write a draft; legal review is recommended. | The pages live. |  |
| 25 | **Ready for real people (3)** | Supabase paid plan, test data wiped, numbering reset, your real settings values, and live privacy checks. | Every privacy test passing against the live server. | 1-4, 7, 8 |
| 26 | **Apple review account, final check and private beta** | A demo account for Apple's reviewers; every "V1 is done when" item checked on a real iPhone; beta testers invited through TestFlight. | Your go-ahead to invite the first members. | all |

Two-person features (friends, vouching, blocking, screenshot alerts) are tested with clearly labelled test members that I make act on cue, so you don't need a second phone. A trusted friend can also be added as a tester.
