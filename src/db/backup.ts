import type { ArmadioDB } from './schema';
import type { Box, Garment } from './types';
import { CATALOGS_KEY } from './garments';
import { SEEDED_KEY } from './seed';
import { SETTINGS_KEY, getSettings } from './settings';
import {
  BACKUP_APP,
  BACKUP_FORMAT,
  resolveMergeConflicts,
  type BackupBox,
  type BackupFile,
  type BackupGarment,
} from '../lib/backup';
import { base64ToBytes, bytesToBase64 } from '../lib/base64';
import { formatPositionKey, positionOf } from '../lib/positions';
import { uid } from '../lib/id';

async function blobToBase64(blob: Blob): Promise<string> {
  return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
}

/** Collects every record, photos included (as base64). */
export async function exportBackup(db: ArmadioDB, now = Date.now()): Promise<BackupFile> {
  const [wardrobes, compartments, boxes, garments, garmentMoves, moveLogs, settings, catalogs] =
    await Promise.all([
      db.wardrobes.toArray(),
      db.compartments.toArray(),
      db.boxes.toArray(),
      db.garments.toArray(),
      db.garmentMoves.toArray(),
      db.moveLogs.toArray(),
      getSettings(db),
      db.meta.get(CATALOGS_KEY),
    ]);
  const outGarments: BackupGarment[] = await Promise.all(
    garments.map(async ({ photoBlob, ...rest }) =>
      photoBlob
        ? {
            ...rest,
            photoBase64: await blobToBase64(photoBlob),
            photoType: photoBlob.type || 'image/jpeg',
          }
        : rest,
    ),
  );
  const outBoxes: BackupBox[] = await Promise.all(
    boxes.map(async ({ photoBlob, ...rest }) =>
      photoBlob
        ? {
            ...rest,
            photoBase64: await blobToBase64(photoBlob),
            photoType: photoBlob.type || 'image/jpeg',
          }
        : rest,
    ),
  );
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: now,
    data: {
      wardrobes,
      compartments,
      boxes: outBoxes,
      garments: outGarments,
      garmentMoves,
      moveLogs,
      settings,
      ...(catalogs ? { catalogs: catalogs.value } : {}),
    },
  };
}

function toBox({ photoBase64, photoType, ...rest }: BackupBox): Box {
  return photoBase64
    ? {
        ...rest,
        photoBlob: new Blob([base64ToBytes(photoBase64)], { type: photoType ?? 'image/jpeg' }),
      }
    : rest;
}

function toGarment({ photoBase64, photoType, ...rest }: BackupGarment): Garment {
  return photoBase64
    ? {
        ...rest,
        photoBlob: new Blob([base64ToBytes(photoBase64)], { type: photoType ?? 'image/jpeg' }),
      }
    : rest;
}

export type ImportMode = 'replace' | 'merge';

/**
 * Imports a validated backup.
 * - replace: everything is wiped and replaced by the file (settings included);
 * - merge: records are added or updated by id (newer `updatedAt` wins for boxes and garments);
 *   current settings are kept; boxes whose position is taken go outside the wardrobe.
 */
export async function importBackup(
  db: ArmadioDB,
  file: BackupFile,
  mode: ImportMode,
  now = Date.now(),
): Promise<{ movedOutside: string[] }> {
  const d = file.data;
  const boxes = d.boxes.map(toBox);
  const garments = d.garments.map(toGarment);
  const tables = [
    db.wardrobes,
    db.compartments,
    db.boxes,
    db.garments,
    db.garmentMoves,
    db.moveLogs,
    db.meta,
  ];
  return db.transaction('rw', tables, async () => {
    if (mode === 'replace') {
      await Promise.all([
        db.wardrobes.clear(),
        db.compartments.clear(),
        db.boxes.clear(),
        db.garments.clear(),
        db.garmentMoves.clear(),
        db.moveLogs.clear(),
      ]);
      await db.wardrobes.bulkPut(d.wardrobes);
      await db.compartments.bulkPut(d.compartments);
      await db.boxes.bulkPut(boxes);
      await db.garments.bulkPut(garments);
      await db.garmentMoves.bulkPut(d.garmentMoves);
      await db.moveLogs.bulkPut(d.moveLogs);
      await db.meta.put({ key: SETTINGS_KEY, value: d.settings });
      if (d.catalogs !== undefined) await db.meta.put({ key: CATALOGS_KEY, value: d.catalogs });
      await db.meta.put({ key: SEEDED_KEY, value: now });
      return { movedOutside: [] };
    }

    await db.wardrobes.bulkPut(d.wardrobes);
    const existingComps = await db.compartments.toArray();
    const existingCompIds = new Set(existingComps.map((c) => c.id));
    await db.compartments.bulkPut(d.compartments.filter((c) => !existingCompIds.has(c.id)));
    const compartments = await db.compartments.toArray();

    const existingBoxes = new Map((await db.boxes.toArray()).map((b) => [b.id, b]));
    const incoming = boxes.filter((b) => {
      const cur = existingBoxes.get(b.id);
      return !cur || b.updatedAt > cur.updatedAt;
    });
    const outside = new Set(
      resolveMergeConflicts([...existingBoxes.values()], incoming, compartments),
    );
    for (const b of incoming) {
      if (outside.has(b.id)) {
        await db.moveLogs.add({
          id: uid(),
          boxId: b.id,
          from: formatPositionKey(positionOf(b)),
          to: 'outside',
          at: now,
        });
        await db.boxes.put({ ...b, compartmentId: null, slot: null });
      } else {
        await db.boxes.put(b);
      }
    }

    const existingGarments = new Map((await db.garments.toArray()).map((g) => [g.id, g]));
    await db.garments.bulkPut(
      garments.filter((g) => {
        const cur = existingGarments.get(g.id);
        return !cur || g.updatedAt > cur.updatedAt;
      }),
    );
    const garmentMoveIds = new Set(
      (await db.garmentMoves.toCollection().primaryKeys()) as string[],
    );
    await db.garmentMoves.bulkPut(d.garmentMoves.filter((m) => !garmentMoveIds.has(m.id)));
    const logIds = new Set((await db.moveLogs.toCollection().primaryKeys()) as string[]);
    await db.moveLogs.bulkPut(d.moveLogs.filter((l) => !logIds.has(l.id)));
    await db.meta.put({ key: SEEDED_KEY, value: now });
    return { movedOutside: [...outside] };
  });
}
