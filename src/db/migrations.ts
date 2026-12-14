import type { EntityTable } from 'dexie';
import type {
  Box,
  Compartment,
  Garment,
  GarmentMove,
  Item,
  Meta,
  MoveLog,
  StoredBackup,
  Wardrobe,
} from './types';
import { countMismatches, itemsToGarments } from '../lib/garments';
import {
  planRealLayout,
  upgradeBox,
  upgradeCompartments,
  type LayoutInput,
  type LayoutReport,
} from '../lib/migration';
import { uid } from '../lib/id';

/** Id of the automatic backup taken before the v1 → v2 migration. */
export const PRE_UPDATE_BACKUP_ID = 'pre-v2';
/** Meta key holding the outcome of the real-layout conversion. */
export const LAYOUT_UPDATE_KEY = 'layoutUpdate';

export interface LayoutUpdateMeta {
  appliedAt: number;
  /** false until the user has seen the "Armadio aggiornato" screen. */
  seen: boolean;
  report: LayoutReport;
  /** Set when the pre-update backup has been restored afterwards. */
  restoredAt?: number;
}

/** The tables touched by the migration: Dexie tables from the upgrade transaction or the db. */
export interface MigrationTables {
  wardrobes: EntityTable<Wardrobe, 'id'>;
  compartments: EntityTable<Compartment, 'id'>;
  boxes: EntityTable<Box, 'id'>;
  items: EntityTable<Item, 'id'>;
  moveLogs: EntityTable<MoveLog, 'id'>;
  meta: EntityTable<Meta, 'key'>;
  backups: EntityTable<StoredBackup, 'id'>;
}

/**
 * Applies the real wardrobe configuration (see `planRealLayout`) and records the report.
 * Safe to run more than once: when the real module already exists it does nothing.
 */
export async function applyRealLayout(
  t: MigrationTables,
  data: LayoutInput,
  now: number,
): Promise<LayoutReport | null> {
  const plan = planRealLayout(data, { now, uid });
  if (!plan) return null;
  await t.compartments.bulkDelete(plan.compartmentsToDelete);
  await t.compartments.bulkPut(plan.compartmentsToAdd);
  await t.boxes.bulkPut(plan.boxes);
  await t.items.bulkPut(plan.items);
  await t.moveLogs.bulkPut(plan.moveLogs);
  const value: LayoutUpdateMeta = { appliedAt: now, seen: false, report: plan.report };
  await t.meta.put({ key: LAYOUT_UPDATE_KEY, value });
  return plan.report;
}

/**
 * Schema v1 → v2. Steps, all in the upgrade transaction:
 * 1. full copy of the v1 records (photos included, as Blob) in `backups`, if not already there;
 * 2. records brought to the v2 shape (codes, rows × columns, `slot`, box model);
 * 3. the wardrobe converted to the real module.
 * Every step is idempotent. An empty database is left empty: the new sample data is seeded later.
 */
export async function upgradeToV2(t: MigrationTables, now: number): Promise<void> {
  const [wardrobes, compartments, boxes, items, moveLogs, meta] = await Promise.all([
    t.wardrobes.toArray(),
    t.compartments.toArray(),
    t.boxes.toArray(),
    t.items.toArray(),
    t.moveLogs.toArray(),
    t.meta.toArray(),
  ]);
  if (wardrobes.length === 0 && boxes.length === 0) return;

  if (!(await t.backups.get(PRE_UPDATE_BACKUP_ID))) {
    await t.backups.put({
      id: PRE_UPDATE_BACKUP_ID,
      createdAt: now,
      schemaVersion: 1,
      data: { wardrobes, compartments, boxes, items, moveLogs, meta },
    });
  }

  const comps = upgradeCompartments(compartments as unknown as Record<string, unknown>[]);
  const bxs = boxes.map((b) => upgradeBox(b as unknown as Record<string, unknown>));
  await t.compartments.bulkPut(comps);
  await t.boxes.bulkPut(bxs);
  await applyRealLayout(t, { wardrobes, compartments: comps, boxes: bxs, items }, now);
}

/** Id of the automatic backup taken before the v2 → v3 migration (items → garments). */
export const PRE_GARMENTS_BACKUP_ID = 'pre-v3';

/** Thrown when the garments do not add up: the upgrade transaction is aborted, nothing changes. */
export class GarmentMigrationError extends Error {
  constructor(readonly boxIds: string[]) {
    super(`I capi non corrispondono alle quantità nelle box: ${boxIds.join(', ')}.`);
    this.name = 'GarmentMigrationError';
  }
}

export interface GarmentTables {
  wardrobes: EntityTable<Wardrobe, 'id'>;
  compartments: EntityTable<Compartment, 'id'>;
  boxes: EntityTable<Box, 'id'>;
  items: EntityTable<Item, 'id'>;
  garments: EntityTable<Garment, 'id'>;
  garmentMoves: EntityTable<GarmentMove, 'id'>;
  moveLogs: EntityTable<MoveLog, 'id'>;
  meta: EntityTable<Meta, 'key'>;
  backups: EntityTable<StoredBackup, 'id'>;
}

/**
 * Schema v2 → v3, in the upgrade transaction:
 * 1. full copy of the v2 records (photos included) in `backups`, if not already there;
 * 2. every item becomes N single garments (N = its quantity), see `itemsToGarments`;
 * 3. the garments in each box are counted again from the table: if they do not match the sum
 *    of the quantities, `GarmentMigrationError` aborts the whole upgrade (nothing is changed).
 * Dexie drops the `items` table only after this function has succeeded. Idempotent: the ids
 * of the garments are deterministic.
 */
export async function upgradeToV3(t: GarmentTables, now: number): Promise<void> {
  const [wardrobes, compartments, boxes, items, moveLogs, meta] = await Promise.all([
    t.wardrobes.toArray(),
    t.compartments.toArray(),
    t.boxes.toArray(),
    t.items.toArray(),
    t.moveLogs.toArray(),
    t.meta.toArray(),
  ]);
  if (wardrobes.length === 0 && boxes.length === 0 && items.length === 0) return;

  if (!(await t.backups.get(PRE_GARMENTS_BACKUP_ID))) {
    await t.backups.put({
      id: PRE_GARMENTS_BACKUP_ID,
      createdAt: now,
      schemaVersion: 2,
      data: { wardrobes, compartments, boxes, items, moveLogs, meta },
    });
  }

  const fromItems = itemsToGarments(items, now);
  // Garments already written by an earlier run are kept as they are.
  const existing = new Set(
    (await t.garments.bulkGet(fromItems.map((g) => g.id))).map((g) => g?.id),
  );
  await t.garments.bulkAdd(fromItems.filter((g) => !existing.has(g.id)));
  const ids = new Set(fromItems.map((g) => g.id));
  const written = (await t.garments.toArray()).filter((g) => ids.has(g.id));
  const mismatches = countMismatches(items, written);
  if (written.length !== fromItems.length || mismatches.length > 0) {
    throw new GarmentMigrationError(mismatches.length > 0 ? mismatches : ['?']);
  }
}
