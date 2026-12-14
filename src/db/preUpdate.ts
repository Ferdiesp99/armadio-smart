import { useLiveQuery } from 'dexie-react-hooks';
import type { ArmadioDB } from './schema';
import { db as appDb } from './schema';
import type { Box, Compartment, Item, Meta, MoveLog, StoredBackup, Wardrobe } from './types';
import { SETTINGS_KEY } from './settings';
import { SEEDED_KEY } from './seed';
import {
  LAYOUT_UPDATE_KEY,
  PRE_GARMENTS_BACKUP_ID,
  PRE_UPDATE_BACKUP_ID,
  type LayoutUpdateMeta,
} from './migrations';
import { BACKUP_APP } from '../lib/backup';
import { bytesToBase64 } from '../lib/base64';
import { itemsToGarments } from '../lib/garments';
import { uid } from '../lib/id';
import { normalizeSettings } from '../lib/settings';
import { hasRealLayout } from '../lib/realWardrobe';
import {
  planRealLayout,
  upgradeBox,
  upgradeCompartments,
  type LayoutReport,
} from '../lib/migration';

type Rec = Record<string, unknown>;

const isBlob = (v: unknown): v is Blob =>
  typeof v === 'object' && v !== null && typeof (v as Blob).arrayBuffer === 'function';

/** The automatic backups, oldest update first. */
export const STORED_BACKUP_IDS = [PRE_UPDATE_BACKUP_ID, PRE_GARMENTS_BACKUP_ID] as const;
export type StoredBackupId = (typeof STORED_BACKUP_IDS)[number];

export async function getStoredBackup(
  db: ArmadioDB,
  id: StoredBackupId,
): Promise<StoredBackup | undefined> {
  return db.backups.get(id);
}

export function useStoredBackup(id: StoredBackupId): StoredBackup | null | undefined {
  return useLiveQuery(async () => (await getStoredBackup(appDb, id)) ?? null, [id]);
}

/** Backup taken before the real-wardrobe update (v1 → v2). */
export const getPreUpdateBackup = (db: ArmadioDB) => getStoredBackup(db, PRE_UPDATE_BACKUP_ID);
export const usePreUpdateBackup = () => useStoredBackup(PRE_UPDATE_BACKUP_ID);

function settingsOf(meta: readonly unknown[]): unknown {
  return (meta as Meta[]).find((m) => m.key === SETTINGS_KEY)?.value;
}

/** A backup file as written by an older version (format 1 or 2, with items). */
export interface LegacyBackupFile {
  app: typeof BACKUP_APP;
  format: number;
  exportedAt: number;
  data: Rec;
}

/**
 * An automatic backup as a backup file, in the format of the data at that time (photos as
 * base64). It can be imported again from "Backup e trasferimento": the items become garments.
 */
export async function exportPreUpdateBackup(backup: StoredBackup): Promise<LegacyBackupFile> {
  const d = backup.data;
  const boxes = await Promise.all(
    (d.boxes as (Rec & { photoBlob?: unknown })[]).map(async ({ photoBlob, ...rest }) =>
      isBlob(photoBlob)
        ? {
            ...rest,
            photoBase64: bytesToBase64(new Uint8Array(await photoBlob.arrayBuffer())),
            photoType: photoBlob.type || 'image/jpeg',
          }
        : rest,
    ),
  );
  return {
    app: BACKUP_APP,
    format: backup.schemaVersion,
    exportedAt: backup.createdAt,
    data: {
      wardrobes: d.wardrobes,
      compartments: d.compartments,
      boxes,
      items: d.items ?? [],
      moveLogs: d.moveLogs,
      settings: normalizeSettings(settingsOf(d.meta)),
    },
  };
}

interface Snapshot {
  wardrobes: Wardrobe[];
  compartments: Compartment[];
  boxes: Box[];
  items: Item[];
  moveLogs: MoveLog[];
}

/** The records of a stored backup in the current shape (positions as they were then). */
function currentShape(backup: StoredBackup): Snapshot {
  const d = backup.data;
  const v1 = backup.schemaVersion < 2;
  return {
    wardrobes: d.wardrobes as Wardrobe[],
    compartments: v1
      ? upgradeCompartments(d.compartments as Rec[])
      : (d.compartments as Compartment[]),
    boxes: v1 ? (d.boxes as Rec[]).map((b) => upgradeBox(b)) : (d.boxes as Box[]),
    items: (d.items ?? []) as Item[],
    moveLogs: d.moveLogs as MoveLog[],
  };
}

async function writeAll(db: ArmadioDB, data: Snapshot, now: number) {
  await Promise.all([
    db.wardrobes.clear(),
    db.compartments.clear(),
    db.boxes.clear(),
    db.garments.clear(),
    db.garmentMoves.clear(),
    db.moveLogs.clear(),
  ]);
  await db.wardrobes.bulkPut(data.wardrobes);
  await db.compartments.bulkPut(data.compartments);
  await db.boxes.bulkPut(data.boxes);
  // Items no longer exist: they become single garments, as in the v3 migration.
  await db.garments.bulkPut(itemsToGarments(data.items, now));
  await db.moveLogs.bulkPut(data.moveLogs);
}

const allTables = (db: ArmadioDB) => [
  db.wardrobes,
  db.compartments,
  db.boxes,
  db.garments,
  db.garmentMoves,
  db.moveLogs,
  db.meta,
  db.backups,
];

/**
 * Puts back the data exactly as it was before an update (compartments, positions, contents),
 * in the current record shape: the old items become single garments to complete.
 * The backup itself is kept, so it can be restored again.
 */
export async function restoreStoredBackup(
  db: ArmadioDB,
  id: StoredBackupId,
  now = Date.now(),
): Promise<void> {
  await db.transaction('rw', allTables(db), async () => {
    const backup = await db.backups.get(id);
    if (!backup) throw new Error('Non c’è un backup pre-aggiornamento.');
    await writeAll(db, currentShape(backup), now);
    const settings = settingsOf(backup.data.meta);
    if (settings !== undefined) await db.meta.put({ key: SETTINGS_KEY, value: settings });
    await db.meta.put({ key: SEEDED_KEY, value: now });
    const current = (await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta | undefined;
    if (current && id === PRE_UPDATE_BACKUP_ID) {
      await db.meta.put({
        key: LAYOUT_UPDATE_KEY,
        value: { ...current, seen: true, restoredAt: now } satisfies LayoutUpdateMeta,
      });
    }
  });
}

/** Restores the backup taken before the real-wardrobe update. */
export const restorePreUpdateBackup = (db: ArmadioDB, now = Date.now()) =>
  restoreStoredBackup(db, PRE_UPDATE_BACKUP_ID, now);

/**
 * Applies the real configuration again after restoring the pre-update backup: the update is
 * run again on that backup, as the first time. Returns null if the real module already exists.
 */
export async function reapplyRealLayout(
  db: ArmadioDB,
  now = Date.now(),
): Promise<LayoutReport | null> {
  return db.transaction('rw', allTables(db), async () => {
    const backup = await db.backups.get(PRE_UPDATE_BACKUP_ID);
    if (!backup || hasRealLayout(await db.compartments.toArray())) return null;
    const data = currentShape(backup);
    const plan = planRealLayout(data, { now, uid });
    if (!plan) return null;
    const removed = new Set(plan.compartmentsToDelete);
    const merge = <T extends { id: string }>(base: T[], changed: T[]) => {
      const map = new Map(base.map((x) => [x.id, x]));
      for (const x of changed) map.set(x.id, x);
      return [...map.values()];
    };
    await writeAll(
      db,
      {
        wardrobes: data.wardrobes,
        compartments: [
          ...data.compartments.filter((c) => !removed.has(c.id)),
          ...plan.compartmentsToAdd,
        ],
        boxes: merge(data.boxes, plan.boxes),
        items: merge(data.items, plan.items),
        moveLogs: [...data.moveLogs, ...plan.moveLogs],
      },
      now,
    );
    const value: LayoutUpdateMeta = { appliedAt: now, seen: false, report: plan.report };
    await db.meta.put({ key: LAYOUT_UPDATE_KEY, value });
    return plan.report;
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
