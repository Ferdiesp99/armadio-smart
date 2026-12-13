import { useLiveQuery } from 'dexie-react-hooks';
import type { ArmadioDB } from './schema';
import { db as appDb } from './schema';
import type { Box, Item, Meta, MoveLog, StoredBackup, Wardrobe } from './types';
import { SETTINGS_KEY } from './settings';
import { SEEDED_KEY } from './seed';
import {
  LAYOUT_UPDATE_KEY,
  PRE_UPDATE_BACKUP_ID,
  applyRealLayout,
  type LayoutUpdateMeta,
} from './migrations';
import { BACKUP_APP, type BackupBox, type BackupFile } from '../lib/backup';
import { bytesToBase64 } from '../lib/base64';
import { normalizeSettings } from '../lib/settings';
import { upgradeBox, upgradeCompartments, type LayoutReport } from '../lib/migration';

type Rec = Record<string, unknown>;

const isBlob = (v: unknown): v is Blob =>
  typeof v === 'object' && v !== null && typeof (v as Blob).arrayBuffer === 'function';

export async function getPreUpdateBackup(db: ArmadioDB): Promise<StoredBackup | undefined> {
  return db.backups.get(PRE_UPDATE_BACKUP_ID);
}

export function usePreUpdateBackup(): StoredBackup | null | undefined {
  return useLiveQuery(async () => (await getPreUpdateBackup(appDb)) ?? null, []);
}

function settingsOf(meta: readonly unknown[]): unknown {
  return (meta as Meta[]).find((m) => m.key === SETTINGS_KEY)?.value;
}

/**
 * The pre-update backup as a backup file (format 1, as the data was then; photos as base64).
 * It can be imported again from "Backup e trasferimento".
 */
export async function exportPreUpdateBackup(backup: StoredBackup): Promise<BackupFile> {
  const d = backup.data;
  const boxes: BackupBox[] = await Promise.all(
    (d.boxes as (Rec & { photoBlob?: Blob })[]).map(async ({ photoBlob, ...rest }) =>
      isBlob(photoBlob)
        ? {
            ...(rest as unknown as BackupBox),
            photoBase64: bytesToBase64(new Uint8Array(await photoBlob.arrayBuffer())),
            photoType: photoBlob.type || 'image/jpeg',
          }
        : (rest as unknown as BackupBox),
    ),
  );
  return {
    app: BACKUP_APP,
    format: backup.schemaVersion,
    exportedAt: backup.createdAt,
    data: {
      wardrobes: d.wardrobes as Wardrobe[],
      compartments: d.compartments as BackupFile['data']['compartments'],
      boxes,
      items: d.items as Item[],
      moveLogs: d.moveLogs as MoveLog[],
      settings: normalizeSettings(settingsOf(d.meta)),
    },
  };
}

/**
 * Puts back the data exactly as it was before the update (old compartments and positions),
 * in the current record shape. The backup itself is kept, so it can be restored again.
 */
export async function restorePreUpdateBackup(db: ArmadioDB, now = Date.now()): Promise<void> {
  const tables = [
    db.wardrobes,
    db.compartments,
    db.boxes,
    db.items,
    db.moveLogs,
    db.meta,
    db.backups,
  ];
  await db.transaction('rw', tables, async () => {
    const backup = await db.backups.get(PRE_UPDATE_BACKUP_ID);
    if (!backup) throw new Error('Non c’è un backup pre-aggiornamento.');
    const d = backup.data;
    await Promise.all([
      db.wardrobes.clear(),
      db.compartments.clear(),
      db.boxes.clear(),
      db.items.clear(),
      db.moveLogs.clear(),
    ]);
    await db.wardrobes.bulkPut(d.wardrobes as Wardrobe[]);
    await db.compartments.bulkPut(upgradeCompartments(d.compartments as Rec[]));
    await db.boxes.bulkPut((d.boxes as Rec[]).map((b) => upgradeBox(b)));
    await db.items.bulkPut(d.items as Item[]);
    await db.moveLogs.bulkPut(d.moveLogs as MoveLog[]);
    const settings = settingsOf(d.meta);
    if (settings !== undefined) await db.meta.put({ key: SETTINGS_KEY, value: settings });
    await db.meta.put({ key: SEEDED_KEY, value: now });
    const current = (await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta | undefined;
    if (current) {
      await db.meta.put({
        key: LAYOUT_UPDATE_KEY,
        value: { ...current, seen: true, restoredAt: now } satisfies LayoutUpdateMeta,
      });
    }
  });
}

/** Applies the real configuration again (after a restore). Returns null if already applied. */
export async function reapplyRealLayout(
  db: ArmadioDB,
  now = Date.now(),
): Promise<LayoutReport | null> {
  const tables = [
    db.wardrobes,
    db.compartments,
    db.boxes,
    db.items,
    db.moveLogs,
    db.meta,
    db.backups,
  ];
  return db.transaction('rw', tables, async () => {
    const [wardrobes, compartments, boxes, items] = await Promise.all([
      db.wardrobes.toArray(),
      db.compartments.toArray(),
      db.boxes.toArray(),
      db.items.toArray(),
    ]);
    return applyRealLayout(db, { wardrobes, compartments, boxes: boxes as Box[], items }, now);
  });
}

export async function getLayoutUpdate(db: ArmadioDB): Promise<LayoutUpdateMeta | undefined> {
  return (await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta | undefined;
}

export function useLayoutUpdate(): LayoutUpdateMeta | null | undefined {
  return useLiveQuery(async () => (await getLayoutUpdate(appDb)) ?? null, []);
}

export async function markLayoutUpdateSeen(db: ArmadioDB): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const current = await getLayoutUpdate(db);
    if (current && !current.seen) {
      await db.meta.put({ key: LAYOUT_UPDATE_KEY, value: { ...current, seen: true } });
    }
  });
}
