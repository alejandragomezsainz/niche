import { cfg } from './config';

/** Insiders, Directors and the founder vote in Niche Wish (the server checks the same rule). */
export function canVoteWish(me: { level: number; role: string } | null | undefined) {
  if (!me) return false;
  return me.level >= cfg.WISH_VOTE_MIN_LEVEL || me.role === 'director' || me.role === 'founder';
}

export function pointsToInsider(points: number | null | undefined) {
  return Math.max(0, cfg.LEVELS.INSIDER_THRESHOLD - (points ?? 0));
}
