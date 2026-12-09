import { useLiveQuery } from 'dexie-react-hooks';
import type { ArmadioDB } from './schema';
import { db as appDb } from './schema';
import { SEEDED_KEY } from './seed';
import { countChangesSince } from '../lib/backupReminder';

export const LAST_BACKUP_KEY = 'lastBackupAt';

export async function markBackupDone(db: ArmadioDB, now = Date.now()): Promise<void> {
  await db.meta.put({ key: LAST_BACKUP_KEY, value: now });
}

export interface BackupStatus {
  /** null = never exported from this device. */
  lastBackupAt: number | null;
  /** Last backup, or first use when there is none. */
  since: number;
  changes: number;
}

export async function getBackupStatus(db: ArmadioDB): Promise<BackupStatus> {
  const [last, seeded, items, boxes, moveLogs] = await Promise.all([
    db.meta.get(LAST_BACKUP_KEY),
    db.meta.get(SEEDED_KEY),
    db.items.toArray(),
    db.boxes.toArray(),
    db.moveLogs.toArray(),
  ]);
  const lastBackupAt = typeof last?.value === 'number' ? last.value : null;
  const seededAt = typeof seeded?.value === 'number' ? seeded.value : 0;
  const since = Math.max(lastBackupAt ?? 0, seededAt);
  return { lastBackupAt, since, changes: countChangesSince(since, items, boxes, moveLogs) };
}

export function useBackupStatus(): BackupStatus | undefined {
  return useLiveQuery(() => getBackupStatus(appDb), []);
}
