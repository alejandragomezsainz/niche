# Niché — complete build brief

This single document contains everything needed to build the Niché app: how to work, the full product spec, every screen, the design colours, and the list of schools and universities. Nothing else needs to be read.

## Part 1 — Instructions for the coding agent

You are building **Niché**, a private members' social app for iPhone and Android. The founder is not a developer.

- Build **only V1** from Part 2, in the order given in its section 8. Do not start V2 or Later features unless asked.
- Before writing code, propose the tech stack and project structure and wait for approval. Explain choices in plain language and prefer well-supported, mainstream tools. Check current documentation for anything you choose; do not rely on memory for versions or APIs.
- Work in small steps. After each step, say what now works, how to run it, and what comes next.
- Enforce the rules in section 6 of Part 2 on the server, with tests. They are the app's privacy promise.
- Never commit secrets. Use environment variables and provide an example file.
- Keep the app name, the founding-member limit, point values and level thresholds in one config file.
- Sample names, places and numbers in the screen descriptions are placeholders. Do not ship them as real data.
- When the brief is silent, or an open question in section 9 of Part 2 blocks you, ask instead of guessing.

**Before you start building, reply with:**

1. A ten-line summary of the app, so the founder can check you understood it.
2. A recommended tech stack for V1 on iPhone first with Android to follow, explained in plain language, with the monthly running cost at 500 members and the accounts the founder must create.
3. Anything in section 9 of Part 2 that must be decided before you can start.
4. The build plan as numbered steps, each small enough to test on its own.

Then wait for the founder's answers.

**V1 is done when:**

- A new person can apply by each of the three routes and be approved.
- Two approved members can become friends, post, like and comment, and see each other's city only when both the friendship and location sharing allow it.
- An After Midnight post is gone from the server four hours after posting.
- A check-in awards the place's points once per day and updates the level.
- The Thursday plan and the midnight reminder arrive as push notifications at the right local time.
- A member can report, block, log out and delete their account.
- The app runs on a real iPhone through a test build.

## Part 2 — Product spec

Niché is a private members' social app for alumni of leading boarding schools, with a secondary route for selected universities. It combines a classic photo feed, a friends-only map with check-ins, a weekly plan for where to go, and a nights-out section whose posts disappear.

This brief was written from a clickable design prototype. Part 3 describes every screen. If an overview image of the screens is attached alongside this document, use it as the visual reference. Where the written rules and a screen disagree, the written rules win.

Working name: **Niché**. The name has not been trademark-checked, so keep it in one config constant.

---

### 1. Principles

1. **Privacy is the product.** Nothing is visible to non-members. Location is off by default and only ever shown to accepted friends. Chats carry no photos or videos.
2. **Everyone is vouched for.** No one gets in without a member's vouch, five university acceptances, or a Key.
3. **Classic feed.** Posts, newest first. No stories, no algorithmic ranking.
4. **Quiet design.** Alpine (light) theme by default, Midnight (dark) optional. Serif display type, pill buttons, no emoji in the interface.

### 2. People and roles

| Role | How you get it | Extra abilities |
|---|---|---|
| Applicant | Submitted a request, not yet approved | Sees only the pending screen |
| Guest (level 1) | Just approved | Core app |
| Member (level 2) | Points threshold | Keys to invite others |
| Insider (level 3) | Higher points threshold | Votes on Niche Wish, more Keys, Insider privileges |
| Director | Insider chosen by the founder, one or two per city | Approves local members, sets the weekly plan, manages venues and events, moderates |
| Founder | Single account | Everything, plus the founder dashboard |

**Founding member** is a permanent flag on the first N members (N is 500 or 1,000, undecided; make it a config value). Each member has a permanent sequential membership number and joining year.

Minimum age is **16**. Collect date of birth at sign-up and block under-16s. See section 9 for open questions about members aged 16 and 17.

### 3. Getting in

The 44 boarding schools and 56 universities are listed in Part 5.

Three routes:

1. **School route (default).** Applicant picks a listed school, optionally a university, enters the years attended (from and to), and names one professor. The request goes to members of that school. **One member vouching approves it.** The applicant can also send the request directly to a named member.
2. **University route.** For applicants with no listed school. Pick a listed university and years attended. **Five members of that university must each accept.**
3. **Key.** A member sends a single-use invitation. The holder skips the request and goes straight to setup.

Rules:
- The professor's name is shown to the vouching member as supporting evidence. It is not checked automatically.
- A member who declines is never revealed to the applicant.
- Applications stay pending until resolved. Applicants get a push notification on approval.
- The founder and the relevant Director can approve or reject any application.

**First-time setup** after approval: choose a city (preset list or free text), optional profile photo, location sharing (Off or Friends only, default Off).

### 4. Features

Priority: **V1** is the first build. **V2** and **Later** are designed in the prototype but should not be built first.

#### V1

**Feed**
- Post a photo or video with a caption and optional place tag.
- Audience per post: All members, or Friends only.
- Newest first. Likes and comments.
- Report post and block member from a menu on each post.

**Friends**
- Mutual friendship: request and accept. No one-way following.
- Find members by name.
- Vouch requests from applicants at your school appear here and in notifications.

**Map**
- A real interactive map (the prototype's drawn map is a placeholder).
- Shows the city of each friend who has location sharing on. City level only, never a precise position.
- Lists: most-visited places this week, and restaurants ("Lift a fork").
- **Check-in:** the member must be physically at the place. One check-in per place per day. Each place has its own points value. Friends see the check-in.

**The Weekend**
- Every Thursday at 09:00 local time, each city gets one restaurant and one club recommendation, sent as a push notification and shown at the top of this tab.
- Members respond "I'm in for" Dinner, Club, or both. Only friends see the response.
- Below: a ranked list of destinations with "I'm going".
- Content is set by the city's Director, or the founder where there is none.

**After Midnight**
- Photos and videos visible to friends only.
- Each post is deleted from the server four hours after posting. The author can delete sooner.
- Block screenshots on Android. On iOS, detect screenshots and notify the author.
- Push reminder every night at 00:00 local time. Can be switched off.
- Report on every post that isn't yours.

**Profile**
- Photo, name, school with years attended, university, city, level, Keys remaining, friend count, grid of own posts.
- Other members' profiles show mutual friend count, friend status and a Message button.

**Points and levels**
- Points come only from check-ins. Value depends on the place.
- Show the level, not the points total, on profiles.
- Thresholds for Member and Insider are config values.

**Notifications**
- In-app list plus push: friend requests, vouch requests, likes, comments, points earned, the Thursday plan, the midnight reminder.

**Settings**
- Theme (Alpine or Midnight).
- Default chat privacy.
- Optional links to Instagram, X, TikTok and LinkedIn, shown on the profile. Niché never posts to them or reads from them.
- Notification switches.
- Log out, delete account, blocked list. (Not in the prototype. Required for app store approval.)

#### V2

**Chat**
- One-to-one and group chats.
- **Text and voice notes only. No photos, no videos, no files.**
- Three privacy modes per chat: Standard (kept), 24 hours (auto-delete), Read once (deleted when read).
- **Proposals:** any member of a chat can propose a dinner or a trip with a place and date. Others vote "I'm in" or "Can't". The card shows a running tally.

**Niche Wish**
- Weekly: the founder publishes a selection of products.
- Insiders and Directors each vote. All members see the ranking.

**Membership card and Founding member**
- Digital card: name, school, level, membership number, joining year, Founding member mark.

**The Season, The Guest List, The Table**
- The Season: a calendar of destinations, sporting and cultural occasions, with "I'm going".
- The Guest List: private event invitations with accept and decline. Only invitees can see an event.
- The Table: a member hosts a private dinner, sets the restaurant, time and seats, and invites friends.
- Optional sync of accepted plans to the phone's calendar. One-way, off by default.

**Travel plans and In Town**
- A member may announce a future trip to all friends or selected friends.
- "In town" lists friends with upcoming trips to your city.

**Connections, The Directory, Introductions**
- Connections: suggested members based on shared school, university and mutual friends.
- The Directory: search all members by school, year, university or city.
- Introductions: ask a mutual friend to introduce you. The friend sees the request first and decides whether to pass it on.

#### Later

- **The Houses:** a community space per school and university with member counts and a noticeboard.
- **Member privileges:** partner venue perks, some limited to Insiders.
- **Founder dashboard:** members, approvals, retention, revenue, city activity.
- **Director dashboard:** local approvals, weekly plan editor, venue partners, events, moderation queue.
- **Subscription:** free for Founding members, paid membership afterwards.
- **Guest route** for invited public figures who did not attend a listed institution.

### 5. Data model (starting point)

- `users`: id, name, date_of_birth, photo, city, level, points, membership_number, joined_at, is_founding_member, role, theme, location_sharing, status (pending, active, suspended).
- `institutions`: id, name, country, type (school, university).
- `affiliations`: user_id, institution_id, year_from, year_to, verified.
- `applications`: user_id, route (school, university, key), institution_id, professor_name, status, requested_member_id.
- `vouches`: application_id, member_id, decision, created_at.
- `keys`: id, issued_by, redeemed_by, redeemed_at.
- `friendships`: user_a, user_b, status (requested, accepted), requested_by.
- `blocks`, `reports`.
- `posts`: id, author_id, media_url, media_type, caption, place_id, audience (all, friends), created_at.
- `likes`, `comments`.
- `midnight_posts`: id, author_id, media_url, created_at, expires_at.
- `places`: id, name, city, kind (venue, restaurant), lat, lng, points_value.
- `check_ins`: user_id, place_id, created_at. Unique per user, place and day.
- `weekly_plans`: city, week, restaurant_place_id, club_place_id, published_at.
- `plan_responses`: user_id, plan_id, dinner, club.
- `notifications`.
- V2: `chats`, `chat_members`, `messages` (type: text, voice, proposal), `proposals`, `proposal_votes`, `wish_items`, `wish_votes`, `events`, `invitations`, `trips`.

### 6. Hard rules to enforce on the server

These must hold even if the app is modified:

1. A user who is not `active` can read nothing but their own application.
2. A user's city and check-ins are readable only by accepted friends, and only when location sharing is on.
3. Friends-only posts and all After Midnight posts are readable only by accepted friends.
4. After Midnight media is deleted from storage at expiry, not just hidden.
5. Chat messages in 24-hour and Read-once modes are deleted from the server, not just hidden.
6. Chats reject any message type other than text, voice and proposal.
7. Blocked users cannot see each other anywhere.
8. Check-ins are validated by distance from the place and limited to one per place per day.

### 7. Design

- Colours for both themes are in Part 4.
- Type: Cormorant Garamond (500) for headings and numerals, Inter for everything else.
- Buttons are pills. Inputs have a 10px radius, cards 14px.
- Five bottom tabs: Feed, Map, Weekend, Midnight, Profile.
- Every screen is described in Part 3.

### 8. Suggested build order

1. Accounts, institutions data, application and vouching, Keys, setup.
2. Profiles and friendships, block and report.
3. Feed with photo and video posts, likes, comments, audiences.
4. After Midnight with server-side expiry.
5. Places, map, check-ins, points and levels.
6. The Weekend and push notifications.
7. Settings, account deletion, notifications list.
8. A minimal admin view for the founder to approve applications, add places and publish weekly plans.

Ship that as a private beta before starting anything in V2.

### 9. Open questions for the founder

- Founding members: first 500 or first 1,000?
- Point values per place, and the thresholds for Member and Insider.
- How many Keys each level receives.
- Should the university route stay at five acceptances?
- "Niche Wish" inside an app called Niché: keep the name or rename?
- Members aged 16 and 17: the founder has decided not to restrict features by age. Location sharing, nightlife content and venue recommendations for under-18s need legal advice before launch, and the answer may differ by country and by app store.
- Privacy policy, terms, and consent wording for location data.
- Name and trademark check.

### 10. Out of scope for the first build

Payments, partner integrations, the dashboards beyond the minimal admin view, web version, Android (build iPhone first unless the chosen framework gives both for free).

## Part 3 — The screens

There are 29 screens in the prototype. All are phone screens, 390 by 844 points. Five tabs sit along the bottom of most screens: Feed, Map, Weekend, Midnight, Profile.

1. **The gate.** Gate. Wordmark, toggle between "My school" and "My university". School route: school picker, optional university, years attended (from, to), one professor. University route: university picker, years, and a note that five members must accept. Buttons: Request entry, I was sent a Key.
2. **Map.** Map tab. Location sharing switch, map with a pin per city showing how many friends are there, then three lists: Most visited, Lift a fork (restaurants), In town (friends arriving). Each place shows its points. Link to Travel plans.
3. **The Weekend.** Weekend tab. Thursday plan card for your city with restaurant and club, and "I'm in for" Dinner / Club toggles. Ranked list of destinations with "I'm going". Links to The Season, The Guest List, The Table.
4. **After Midnight.** After Midnight tab. Nightly reminder card, grid of friends' photos each with time left, Delete on your own, small Report on others, small "Post photo or video" button.
5. **Profile and levels.** Profile tab. Photo (tap to add or change), name, school with years, university, city. Buttons: friends count, Card, Settings. Level card with four steps and founding-member number. Keys remaining with Send a Key. Grid of your posts.
6. **Feed (home).** Feed tab (home). Header with notifications bell, messages envelope and New post. Switch: Posts / Niche Wish / Houses. Posts with author, place, photo or video, like, comment count, caption, expandable comments with an input, and a menu with Report and Block.
7. **Niche Wish.** Niche Wish. This week's product selection ranked by votes, with a Vote button per item. Voting is for Insiders and Directors.
8. **Settings.** Settings. Appearance (Alpine or Midnight), chat privacy default, linked accounts (all optional), switches for the Thursday plan, the midnight reminder, and phone calendar sync.
9. **Request pending.** Request sent. Three status rows (school and years, one professor, vouched for by a member), a card to send the request to a named member, and a note on the university route.
10. **Friends and confirming.** Friends. Card to confirm or decline a new applicant from your school, search field, list of members with Friends / Add friend / Requested. Link to Connections.
11. **New post.** New post. Photo or video picker, caption, post to Feed or After Midnight, who can see it (All members or Friends only), optional place tag, Post.
12. **Messages.** Messages. List of direct and group chats with last message, time and privacy mode. New group button.
13. **Group chat.** Group chat. Privacy mode switch (Standard, 24 hours, Read once), text and voice-note messages, proposal cards with "I'm in" / "Can't" and a tally, buttons to propose a dinner or a trip, message field with microphone and Send. No photos or videos.
14. **New group.** New group. Group name, add friends, message privacy, Create group.
15. **First-time setup.** First-time setup after approval. Choose city (preset list, or Other with a text field), optional photo, location sharing Off or Friends only, Enter.
16. **Member profile.** Another member's profile. Level badge, Friends / Add friend button, Message button, counts of posts, friends and mutual friends, grid of posts.
17. **Place and check-in.** Place page. Points value, Check in button, note on the rules, list of friends who are or were there.
18. **Notifications.** Notifications. Friend request with Accept, then a list: vouch requests, the weekly plan, points earned, comments, likes, midnight reminder.
19. **The Season.** The Season. Scrolling calendar by month of destinations, sport and culture, each with members going and "I'm going".
20. **The Guest List.** The Guest List. Invitation cards with Accept and Decline, and "Add to phone calendar" once accepted. Host a table button.
21. **The Table.** The Table. Restaurant, time, number of seats, invite friends, Send invitations.
22. **Connections and Directory.** Connections and The Directory. Connections lists suggested members with what you share. The Directory has search and filters for school, year, university and city. Link to ask for an introduction.
23. **Membership card.** Membership card. Card showing name, school, level, membership number, joining year and Founding member. Links to privileges and the dashboards.
24. **Member privileges.** Member privileges. List of partner venue perks, each marked All members or Insiders, with Show card.
25. **The Houses.** The Houses. Switch between your school and university; member counts and a noticeboard.
26. **Introductions.** Introductions. The person you want to meet, a choice of mutual friend to introduce you, optional note, Request introduction.
27. **Travel plans.** Travel plans. Where and dates, who can see it (all or selected friends), Announce trip, list of your upcoming trips with Remove.
28. **Founder dashboard.** Founder dashboard. Tiles for members, pending approvals, retention and revenue; city activity bars; approval queue; links to send Niche Wish and manage Directors.
29. **Director dashboard.** Director dashboard for one city. Tiles for members, approvals and reports; this week's plan; venue partners; moderation queue.

## Part 4 — Design

- **Default theme:** Alpine (light). Midnight (dark) is the alternative, chosen in Settings.
- **Fonts:** Cormorant Garamond, weight 500, for headings and large numerals. Inter, weights 400, 500 and 600, for everything else.
- **Shapes:** buttons are fully rounded pills, inputs have a 10px radius, cards 14px.
- **Style:** no emoji, no gradients. Small uppercase labels with wide letter-spacing above headings.

| Token | Used for | Alpine (light) | Midnight (dark) |
|---|---|---|---|
| bg | Screen background | #F3F5F9 | #070B1A |
| deep | Deeper background | #E9EDF5 | #04060F |
| panel | Cards and inputs | #FFFFFF | #0E1530 |
| well | Map sea, inset areas | #E6EBF4 | #0A1026 |
| line | Card borders | #CBD3E3 | #2A3560 |
| line2 | Input and button borders | #B4BFD6 | #34407A |
| hair | Row dividers | #DDE3EE | #1A2248 |
| text | Main text | #0B1437 | #F2EDE3 |
| muted | Secondary text | #4D587A | #A7AFC2 |
| ph | Placeholder text | #6B7590 | #8089A0 |
| accent | Labels, links, outlines | #1B2F7A | #F2EDE3 |
| fill | Primary buttons, selected states | #0B1437 | #F2EDE3 |
| onfill | Text on primary buttons | #FFFFFF | #070B1A |
| glow | Shadow under main buttons | rgba(11,20,55,0.18) | rgba(242,237,227,0.10) |
| t1 to t7 | Photo placeholder tints | #C9D4EA, #AFC0E0, #DCE3F1, #BCCAE6, #D2DBEE, #A9BBDD, #C3CFE8 | #131C40, #1A2552, #0F1736, #18214A, #10193A, #1E2A5C, #151E44 |

## Part 5 — Schools and universities

Seed these exactly. An applicant must pick from these lists.

### Boarding schools (44)

**Switzerland:** Institut Le Rosey; Institut auf dem Rosenberg; Collège Alpin Beau Soleil; Aiglon College; Lyceum Alpinum Zuoz; TASIS Switzerland; Le Régent International School; St. George's International School; Collège du Léman; Leysin American School; Institut Montana Zugerberg; Brillantmont International School; Collège Champittet; Préfleuri; La Garenne; Haut-Lac International School; Saint-Charles International School; John F. Kennedy International School; Surval Montreux

**United Kingdom:** Eton College; Harrow School; Winchester College; Radley College; Gordonstoun; Marlborough College; Stowe School; Wellington College; Wycombe Abbey; Benenden School; Cheltenham Ladies' College; St Mary's School Ascot

**United States:** Phillips Exeter Academy; Phillips Academy Andover; Groton School; St. Paul's School; Deerfield Academy; Choate Rosemary Hall; The Hotchkiss School; The Lawrenceville School

**Germany:** Schule Schloss Salem

**Austria:** Theresianum

**France:** École des Roches

**Sweden:** Sigtunaskolan Humanistiska Läroverket

**Canada:** Upper Canada College

### Universities (56)

**United Kingdom:** University of Oxford; University of Cambridge; University of St Andrews; Durham University; University of Edinburgh; University of Exeter; London School of Economics; Regent's University London; Royal Agricultural University

**Switzerland:** Glion Institute of Higher Education; Les Roches; EHL Hospitality Business School; Franklin University Switzerland; University of St. Gallen; University of Geneva; Webster Geneva Campus

**France:** American University of Paris; Sciences Po Paris; HEC Paris; ESCP Business School; INSEAD; Institut Français de la Mode

**Italy:** Bocconi University; LUISS Guido Carli; John Cabot University; Istituto Marangoni

**Monaco:** International University of Monaco

**Spain:** IE University; ESADE; Les Roches Marbella

**United States:** Harvard University; Yale University; Princeton University; Brown University; Dartmouth College; Columbia University; University of Pennsylvania; Cornell University; Stanford University; Georgetown University; University of Miami; University of Southern California; New York University; Duke University; Vanderbilt University; Southern Methodist University; Pepperdine University; Babson College; Middlebury College; Trinity College

**Germany:** WHU – Otto Beisheim School of Management

**Sweden:** Stockholm School of Economics

**Ireland:** Trinity College Dublin

**Mexico:** Universidad Anáhuac; Universidad Iberoamericana

**Argentina:** Universidad de San Andrés
