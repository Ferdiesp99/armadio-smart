export const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days between two timestamps (floored, never negative). */
export function daysBetween(from: number, to: number): number {
  return Math.max(0, Math.floor((to - from) / DAY_MS));
}

/** Italian relative time: "oggi", "ieri", "5 giorni fa", "2 mesi fa", "1 anno fa". */
export function formatRelative(ts: number, now: number): string {
  const d = daysBetween(ts, now);
  if (d === 0) return 'oggi';
  if (d === 1) return 'ieri';
  if (d < 30) return `${d} giorni fa`;
  const months = Math.floor(d / 30);
  if (months < 12) return months === 1 ? '1 mese fa' : `${months} mesi fa`;
  const years = Math.floor(d / 365);
  return years <= 1 ? '1 anno fa' : `${years} anni fa`;
}

/** A box needs checking when not updated for more than `staleDays` days. */
export function isStale(updatedAt: number, now: number, staleDays: number): boolean {
  return now - updatedAt > staleDays * DAY_MS;
}
