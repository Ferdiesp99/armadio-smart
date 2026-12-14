import { DAY_MS } from './time';

export const REMIND_AFTER_CHANGES = 20;
export const REMIND_AFTER_DAYS = 30;
export const SNOOZE_DAYS = 3;

interface Stamped {
  updatedAt: number;
}

/**
 * Changes since a moment, counted from the data itself (no fragile counters):
 * edited or added garments, moves, and box edits that are not just the echo of a garment change.
 */
export function countChangesSince(
  since: number,
  items: readonly (Stamped & { boxId: string })[],
  boxes: readonly (Stamped & { id: string })[],
  moveLogs: readonly { at: number }[],
): number {
  const changedItems = items.filter((i) => i.updatedAt > since);
  const boxesWithItemChanges = new Set(changedItems.map((i) => i.boxId));
  const changedBoxes = boxes.filter((b) => b.updatedAt > since && !boxesWithItemChanges.has(b.id));
  return changedItems.length + changedBoxes.length + moveLogs.filter((m) => m.at > since).length;
}

/** Discreet reminder: after 20 changes or 30 days since the last backup (or first use). */
export function shouldRemindBackup(o: {
  changes: number;
  since: number;
  now: number;
  snoozedUntil: number | null;
}): boolean {
  if (o.snoozedUntil !== null && o.now < o.snoozedUntil) return false;
  return o.changes >= REMIND_AFTER_CHANGES || o.now - o.since >= REMIND_AFTER_DAYS * DAY_MS;
}
