import Dexie, { type EntityTable } from 'dexie';
import type {
  Box,
  Compartment,
  Garment,
  GarmentMove,
  Meta,
  MoveLog,
  StoredBackup,
  Wardrobe,
} from './types';
import { upgradeToV2, upgradeToV3 } from './migrations';

export const DB_NAME = 'armadio-smart';

/**
 * Versioned Dexie schema. To change it, never edit an existing version:
 * add `this.version(N + 1).stores({...}).upgrade(tx => ...)` below and a test for the migration.
 */
export class ArmadioDB extends Dexie {
  wardrobes!: EntityTable<Wardrobe, 'id'>;
  compartments!: EntityTable<Compartment, 'id'>;
  boxes!: EntityTable<Box, 'id'>;
  garments!: EntityTable<Garment, 'id'>;
  garmentMoves!: EntityTable<GarmentMove, 'id'>;
  moveLogs!: EntityTable<MoveLog, 'id'>;
  meta!: EntityTable<Meta, 'key'>;
  backups!: EntityTable<StoredBackup, 'id'>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores({
      wardrobes: 'id',
      compartments: 'id, wardrobeId, order',
      boxes: 'id, label, compartmentId, [compartmentId+slotIndex]',
      items: 'id, boxId, name',
      moveLogs: 'id, boxId, at',
      meta: 'key',
    });
    // v2: real wardrobe configuration (codes, rows × columns, box models, pockets).
    // Before converting, a full copy of the v1 data is saved in `backups`.
    this.version(2)
      .stores({
        boxes: 'id, label, compartmentId',
        backups: 'id, createdAt',
      })
      .upgrade((tx) =>
        upgradeToV2(
          {
            wardrobes: tx.table('wardrobes'),
            compartments: tx.table('compartments'),
            boxes: tx.table('boxes'),
            items: tx.table('items'),
            moveLogs: tx.table('moveLogs'),
            meta: tx.table('meta'),
            backups: tx.table('backups'),
          },
          Date.now(),
        ),
      );
    // v3: single garments instead of "name ×N" items. Backup first; `items` is dropped only
    // after the garments have been counted box by box (see upgradeToV3).
    this.version(3)
      .stores({
        items: null,
        garments: 'id, typeId, colorId, homeBoxId, location.kind, location.boxId, updatedAt',
        garmentMoves: 'id, garmentId, at, fromBoxId, toBoxId',
      })
      .upgrade((tx) =>
        upgradeToV3(
          {
            wardrobes: tx.table('wardrobes'),
            compartments: tx.table('compartments'),
            boxes: tx.table('boxes'),
            items: tx.table('items'),
            garments: tx.table('garments'),
            garmentMoves: tx.table('garmentMoves'),
            moveLogs: tx.table('moveLogs'),
            meta: tx.table('meta'),
            backups: tx.table('backups'),
          },
          Date.now(),
        ),
      );
  }
}

export const db = new ArmadioDB();
