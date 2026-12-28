# Decisions log

What was decided, by whom, and where it lives in the code. Newest first.

## Independent privacy review (fixed, each with a test in `supabase/tests/database/review_fixes.test.sql`)

| Gap found | Fix |
|---|---|
| An applicant could look up who vouched for or accepted them | The applicant can no longer read that column |
| A member could hide from the founder by blocking her | The founder cannot be blocked (members can still report) |
| "Most visited" could reveal one stranger's visit, padded with your own check-ins | It counts only other active members and needs 3 different people (`MOST_VISITED_MIN_PEOPLE`) |
| Blocking could be used to look up names in other cohorts or of applicants | You can block only people you can already see |
| Wrong Key guesses were not counted towards the 10-an-hour limit | Wrong guesses are now recorded |
| A suspended member could still read some old notifications | They see only the decision on their own application |
| Apple's review account and test accounts could see the founder's real profile | They no longer can; the founder still sees everyone |
| Hardening | Server-only functions (Vault secrets, activation) can't be called by members; the founder's files are never touched by "Delete account"; re-queued file deletions are retried; live Niche Wish percentages wait for 5 votes (`WISH_LIVE_RESULTS_MIN_VOTES`) so they never give away one person's vote |

Second, deeper review (several independent agents, each finding checked by another agent):

| Gap found | Fix |
|---|---|
| Blocking and unblocking someone made "Most visited", a profile's friend count and destination counts move, which showed whether that person was in them | Counts never change when you block or unblock; "Most visited" counts people, not visits, and needs 3 people you can't already see |
| A voter refreshing Niche Wish could see each new vote move the percentages | Percentages update only after 5 new or changed votes; after the close, results show only if 5 or more people voted |
| If the founder liked or friended a test or review account, its phone was told her real name | Nobody is notified about someone they cannot see; friend requests need both people to see each other |
| Pushes were marked sent whatever Expo answered, and could exceed Expo's 100-per-request limit | Sent only when Expo confirms; failures retried (5 tries); phones Expo no longer knows are forgotten; 100 per request |
| The approval email in the plan was never built | Sent through Resend once `RESEND_API_KEY` is set (`EMAIL_FROM` in `niche.config.ts`) |
| A plan saved early in the week showed before the Thursday 09:00 push | Plans go live at Thursday 09:00 in their city |
| Expired, unused Keys used up a member's allowance | They give their place back |

Third review (attacks on the fixes above):

| Gap found | Fix |
|---|---|
| Unfriending people you knew were at a place could still single out one stranger in "Most visited" | People you were friends with in the last week still count as known to you |
| Counts that left out people who had blocked you showed what the blocker was hiding | Anonymous counts include everyone in your cohort; no block in either direction moves a number |
| Suspending or deleting a member after the vote closed changed the Niche Wish result | The result is frozen at the close |
| Junk phone tokens could make other members' pushes fail; one account could register any number of phones | Only real Expo tokens, at most 10 phones each; a shared request Expo refuses is retried push by push |
| Liking and unliking in a loop sent a push every time | At most one like / friend-request notification per person per day |

Also decided: on iPhone, After Midnight shows blank in screenshots and screen recordings (`IOS_BLOCK_SCREEN_CAPTURE`; the brief only asked to detect screenshots, but iOS cannot blank recordings without also blanking screenshots). Someone who was rejected waits `REAPPLY_AFTER_DAYS` before a Key works for them too. If the profile cannot load at start (no connection), the app shows "Try again" instead of the entry gate.

Kept on purpose: a phone belongs to whoever signed in on it last (if someone knew another person's private push token they could move it to their own account, but the token never leaves the phone). The final Niche Wish result counts every vote, so someone comparing the last live update with the final result could see how the last few votes went, but never who cast them.

Kept on purpose: the founder's own admin screen shows live Niche Wish vote counts per item (she chooses the items and needs to see how they do). The keyhole logo and bell sit on the five main tabs; screens opened from them (Settings, a member's profile, admin) keep a back link and a title instead.

Kept on purpose: a place tagged on an After Midnight post is shown to the author's friends (like the post itself), even if the author's city sharing is off. The author chooses to tag it. Photo links the app creates last up to one hour.

## Design update (final visual design, `docs/design-update.md`)

Applied as written:
- Cream and Navy themes (Navy default), with After Midnight one step darker in Navy. Fonts: Bodoni Moda, Cormorant Garamond italic 600 (vote headlines only) and DM Sans. Pills, 22px cards, 18px photo tiles, the floating pill tab bar, the keyhole-in-arch logo mark and the martini glass. Code: `src/theme/tokens.ts`, `src/components/ui.tsx`, `src/components/Marks.tsx`.
- Membership cards change colour by level: Guest, Member, Insider, Director and the platinum Founder card. Founding members keep their level's colour, labelled "Founding member · Insider". Code: `src/components/Level.tsx`.
- Feed: Posts and Niche Wish pills, a vote banner that depends on level, and a grid or one-at-a-time view (the choice is remembered on the phone).
- Niche Wish weekly vote: the founder sets four items, and Insiders, Directors and the founder vote. Guests and Members see the items but no percentages until the vote closes. The rules are enforced on the server with tests. Code: `supabase/migrations/20261226000700_wish.sql`, `supabase/tests/database/wish.test.sql`, `src/components/Wish.tsx`, `src/app/admin/wish.tsx`.
- Vote colour (Pink or Burgundy) in Settings → Appearance, shown only to Insiders and above. It follows the theme until the member picks one.
- Map: "N in M cities", pins with a ring around the busiest city, and the lists Most visited, Lift a fork and In town. Places show "+points".
- Weekend: big "Friday *dinner*" lettering, plus "I'm in" and "Join" cards with friend counts. Plans now have optional dinner and club times.
- After Midnight: "Out *tonight?*", the martini glass, a time-left badge and "name · place". Midnight posts can now tag a place, visible to friends only, like the post itself.
- Profile: stat boxes for Friends, Keys and Places (places checked in to) and a three-column post grid.

Defaults chosen where the update was silent (please confirm or change):

| Topic | What the app does now | Why |
|---|---|---|
| **Houses** pill on the feed | Not shown | Nothing describes what Houses is. |
| **The Season / The Guest List / The Table** on the Weekend | Season = destinations members are going to; Guest List = your friends who are in this week; Table = this week's dinner and club picks | These map onto features V1 already has. |
| **Envelope icon** in the header | Not shown | Messages are V2. The earlier decision was to hide chat until then. |
| When Niche Wish closes | Sunday 20:00 Madrid time (`WISH_CLOSE_LOCAL_TIME`, `WISH_TIMEZONE` in `niche.config.ts`) | "Closes Sunday / Results Sunday" names no hour. |
| Niche Wish results | Percentages count only votes from the same kind of account, so test votes never move real results. After the close everyone sees the results until Monday. | Keeps test data out of real results. |
| Changing a vote | Allowed until the close | The design shows one "Voted" pill; it doesn't say whether a vote is final. |
| Founder Keys | Shown as ∞ | The founder has no Key limit. |
| Points per level, Keys per level | Placeholders in `niche.config.ts` (100 / 500 points; 0 / 3 / 5 Keys) | Section 7 of the update says these are still to decide. |

## V1 defaults (approved: "build the project top to bottom")

- Supabase region Frankfurt (eu-central-1).
- No Directors in V1: the founder does their jobs. The Director card exists for later.
- iPhone map: Apple Maps, muted style.
- The Message button and chat privacy setting are hidden until V2.
- Bundle ID placeholder `com.REPLACE_ME.members` (set before the first TestFlight upload).
- Expo Starter plan while building.
- Apple account (individual or company) and the domain are the founder's choice.
- The App Review account signs in with a password and lives in its own cohort with sample content. Its check-in exception (`REVIEW_CHECKIN_EXCEPTION`) is off until the founder approves it.

Everything else is in `docs/V1-plan.md`, sections 5 to 8.
