import { describe, expect, it } from 'vitest';
import { countChangesSince, shouldRemindBackup } from './backupReminder';
import { DAY_MS } from './time';

describe('countChangesSince', () => {
  it('counts changed items, moves and box-only edits', () => {
    const items = [
      { boxId: 'A', updatedAt: 5 },
      { boxId: 'A', updatedAt: 20 },
      { boxId: 'B', updatedAt: 30 },
    ];
    const boxes = [
      { id: 'A', updatedAt: 20 }, // echo of the item change: not counted twice
      { id: 'B', updatedAt: 30 },
      { id: 'C', updatedAt: 40 }, // photo or "Verificata"
      { id: 'D', updatedAt: 1 },
    ];
    const moves = [{ at: 9 }, { at: 11 }, { at: 12 }];
    expect(countChangesSince(10, items, boxes, moves)).toBe(2 + 1 + 2);
  });
});

describe('shouldRemindBackup', () => {
  const now = 100 * DAY_MS;
  it('after 20 changes', () => {
    expect(shouldRemindBackup({ changes: 19, since: now - DAY_MS, now, snoozedUntil: null })).toBe(
      false,
    );
    expect(shouldRemindBackup({ changes: 20, since: now - DAY_MS, now, snoozedUntil: null })).toBe(
      true,
    );
  });
  it('after 30 days', () => {
    expect(
      shouldRemindBackup({ changes: 0, since: now - 29 * DAY_MS, now, snoozedUntil: null }),
    ).toBe(false);
    expect(
      shouldRemindBackup({ changes: 0, since: now - 30 * DAY_MS, now, snoozedUntil: null }),
    ).toBe(true);
  });
  it('not while snoozed', () => {
    expect(shouldRemindBackup({ changes: 50, since: 0, now, snoozedUntil: now + 1 })).toBe(false);
    expect(shouldRemindBackup({ changes: 50, since: 0, now, snoozedUntil: now })).toBe(true);
  });
});
