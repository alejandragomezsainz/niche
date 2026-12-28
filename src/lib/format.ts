export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) { const m = Math.floor(s / 60); return m === 1 ? '1 minute ago' : `${m} minutes ago`; }
  if (s < 86400) { const h = Math.floor(s / 3600); return h === 1 ? '1 hour ago' : `${h} hours ago`; }
  if (s < 2 * 86400) return 'Yesterday';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function timeLeft(iso: string): string {
  const s = Math.max(0, (new Date(iso).getTime() - Date.now()) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

export function years(from?: number | null, to?: number | null) {
  if (!from && !to) return '';
  return `${from ?? ''}–${to ?? ''}`;
}

export const pad4 = (n: number | null | undefined) => (n == null ? '' : String(n).padStart(4, '0'));
