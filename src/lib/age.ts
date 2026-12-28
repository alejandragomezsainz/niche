import { cfg } from './config';

// Accepts DD/MM/YYYY (the way most members write it) and returns YYYY-MM-DD, or null.
export function parseDob(input: string): string | null {
  const m = input.trim().match(/^(\d{1,2})[./ -](\d{1,2})[./ -](\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  if (date > new Date() || y < 1900) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function isOldEnough(isoDob: string): boolean {
  const [y, m, d] = isoDob.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= cfg.MIN_AGE;
}
