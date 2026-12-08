import Dexie, { type EntityTable } from 'dexie';
import type { Box, Compartment, Item, Meta, MoveLog, Wardrobe } from './types';

export const DB_NAME = 'armadio-smart';

/**
 * Versioned Dexie schema. To change it, never edit an existing version:
 * add `this.version(N + 1).stores({...}).upgrade(tx => ...)` below and a test for the migration.
 */
export class ArmadioDB extends Dexie {
  wardrobes!: EntityTable<Wardrobe, 'id'>;
  compartments!: EntityTable<Compartment, 'id'>;
  boxes!: EntityTable<Box, 'id'>;
  items!: EntityTable<Item, 'id'>;
  moveLogs!: EntityTable<MoveLog, 'id'>;
  meta!: EntityTable<Meta, 'key'>;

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
  }
}

export const db = new ArmadioDB();
