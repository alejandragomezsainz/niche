import { app, server } from '../../niche.config';

// Plain values for use in the app (server values are mirrored here; the server is the authority).
export const cfg = {
  ...app,
  FOUNDING_MEMBER_LIMIT: server.FOUNDING_MEMBER_LIMIT.value,
  MIN_AGE: server.MIN_AGE.value,
  MEMBER_THRESHOLD: server.LEVELS.value.MEMBER_THRESHOLD,
  INSIDER_THRESHOLD: server.LEVELS.value.INSIDER_THRESHOLD,
  KEY_VALID_DAYS: server.KEY_VALID_DAYS.value,
  UNIVERSITY_ACCEPTANCES_REQUIRED: server.UNIVERSITY_ACCEPTANCES_REQUIRED.value,
  ASK_MEMBER_MAX_NAMES: server.ASK_MEMBER_MAX_NAMES.value,
  REAPPLY_AFTER_DAYS: server.REAPPLY_AFTER_DAYS.value,
  CHECKIN_RADIUS_M: server.CHECKIN_RADIUS_M.value,
  MIDNIGHT_LIFETIME_MINUTES: server.MIDNIGHT_LIFETIME_MINUTES.value,
  LEVELS: server.LEVELS.value,
  THURSDAY_PLAN_LOCAL_TIME: server.THURSDAY_PLAN_LOCAL_TIME.value,
  WISH_VOTE_MIN_LEVEL: server.WISH_VOTE_MIN_LEVEL.value,
  WISH_LIVE_RESULTS_MIN_VOTES: server.WISH_LIVE_RESULTS_MIN_VOTES.value,
};

export const LEVEL_NAMES = ['Guest', 'Member', 'Insider'] as const;
export const levelName = (level: number | null | undefined) => LEVEL_NAMES[Math.max(0, Math.min(2, (level ?? 1) - 1))];
