/**
 * Niché — the one place for names, limits, points and timings.
 *
 * Change a value here, then run `npm run config:sync`. The app reads this file
 * directly; the server gets the values marked `server` through supabase/seed.sql
 * (applied on every `db reset` locally and with `db push --include-seed` when live).
 * Values marked `public` can also be read by the app before sign-in.
 */

export const app = {
  APP_NAME: 'Niché',
  /** Set before the first TestFlight upload (decision 6). Never mention a school. */
  BUNDLE_ID: 'com.REPLACE_ME.members',
  /** Filled in after `npx eas-cli@latest init` (the Expo project id; not a secret). */
  EAS_PROJECT_ID: '',
  SUPPORT_EMAIL: 'support@REPLACE_ME.com',
  PRIVACY_URL: 'https://REPLACE_ME.com/privacy',
  TERMS_URL: 'https://REPLACE_ME.com/terms',
  /** Feed videos start muted and only play when tapped. */
  FEED_VIDEO_AUTOPLAY: false,
  /** On iPhone, After Midnight shows blank in screenshots and screen recordings (the author is still told
   *  about screenshots). Set false to only tell the author, as the original brief described. */
  IOS_BLOCK_SCREEN_CAPTURE: true,
  /** Also blank After Midnight in the iPhone app switcher. */
  IOS_SCREENSHOT_BLANKING: false,
  PHOTO_MAX_LONG_SIDE_PX: 2048,
  PHOTO_JPEG_QUALITY: 0.8,
  VIDEO_MAX_SECONDS: 60,
  VIDEO_MAX_MB: 100,
  VIDEO_MAX_LONG_SIDE_PX: 960,
  /** Cities offered as one-tap choices in first-time setup (placeholders from screen 15). */
  PRESET_CITIES: ['Madrid', 'London', 'Geneva', 'Gstaad', 'Paris'],
} as const;

type ServerValue = { value: unknown; public?: boolean };

export const server = {
  APP_NAME: { value: app.APP_NAME, public: true },
  EMAIL_FROM: { value: 'Niché <hello@REPLACE_ME.com>' }, // sender of the approval email (a Resend-verified domain)
  /** Members numbered up to this get the founding-member mark. Test and review accounts never count. */
  FOUNDING_MEMBER_LIMIT: { value: 500, public: true },
  MIN_AGE: { value: 16, public: true },

  LEVELS: { value: { MEMBER_THRESHOLD: 100, INSIDER_THRESHOLD: 500 }, public: true },
  DEFAULT_PLACE_POINTS: { value: 10 },
  /** Keys a member receives on reaching each level (once per level). */
  KEYS_PER_LEVEL: { value: { guest: 0, member: 3, insider: 5 }, public: true },
  KEY_VALID_DAYS: { value: 14, public: true },

  UNIVERSITY_ACCEPTANCES_REQUIRED: { value: 5, public: true },
  /** School requests go first to members whose years overlap within this many years. */
  VOUCH_YEAR_WINDOW: { value: 2 },
  ASK_MEMBER_MAX_NAMES: { value: 3, public: true },
  REAPPLY_AFTER_DAYS: { value: 90, public: true },

  CHECKIN_RADIUS_M: { value: 150, public: true },
  HERE_NOW_HOURS: { value: 2 },
  MOST_VISITED_DAYS: { value: 7 },
  /** "Most visited" only lists a place once it has at least this many check-ins. */
  MOST_VISITED_MIN_PEOPLE: { value: 3 }, // different people (never counting yourself) before a place is listed
  /** Lets Apple's reviewers check in at a review-only place without travelling. Off by default. */
  REVIEW_CHECKIN_EXCEPTION: { value: false },

  MIDNIGHT_LIFETIME_MINUTES: { value: 240, public: true },
  /** Test accounts only: a shorter lifetime so deletion can be watched. */
  MIDNIGHT_TEST_LIFETIME_MINUTES: { value: 10 },
  MIDNIGHT_REPORTS_TO_HIDE: { value: 2 },

  PUSH_ENABLED: { value: true },
  THURSDAY_PLAN_LOCAL_TIME: { value: '09:00' },
  MIDNIGHT_REMINDER_LOCAL_TIME: { value: '00:00' },
  /** A timed push may go out up to this many minutes late (e.g. after an outage), never twice. */
  SEND_WINDOW_MINUTES: { value: 30 },
  NOTIFICATION_RETENTION_DAYS: { value: 90 },

  /** Niche Wish (design update): who may vote, and when the weekly vote closes. 3 = Insider. */
  WISH_VOTE_MIN_LEVEL: { value: 3, public: true },
  WISH_TIMEZONE: { value: 'Europe/Madrid', public: true },
  WISH_CLOSE_LOCAL_TIME: { value: '20:00', public: true }, // on Sunday
  WISH_LIVE_RESULTS_MIN_VOTES: { value: 5, public: true }, // before the close, percentages show only after this many votes
} satisfies Record<string, ServerValue>;

export type ServerConfigKey = keyof typeof server;
