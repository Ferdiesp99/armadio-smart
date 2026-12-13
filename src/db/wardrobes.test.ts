import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import { addCompartment, moveBox, reorderCompartment } from './actions';
import {
  ACTIVE_WARDROBE_KEY,
  createWardrobe,
  deleteWardrobe,
  getWardrobeState,
  LastWardrobeError,
  renameWardrobe,
  setActiveWardrobe,
  WardrobeNotEmptyError,
} from './wardrobes';
import { freshDb } from '../test/db';
import { REAL_COMPARTMENT_IDS } from '../lib/realWardrobe';

const SIZE = {
  heightFromFloorCm: [0, 30] as [number, number],
  innerSizeCm: { width: 38, height: 30, depth: 83 },
  openingWidthCm: 36,
  rows: 2,
  cols: 1,
  boxModel: null,
};

let db: ArmadioDB;
beforeEach(async () => {
  db = await freshDb();
  await seedIfNeeded(db);
});
afterEach(async () => {
  await db.delete();
});

describe('wardrobe actions', () => {
  it('creates a wardrobe and makes it active', async () => {
    const w = await createWardrobe(db, '  Ingresso ', 1000);
    expect(w).toMatchObject({ name: 'Ingresso', createdAt: 1000 });
    const state = await getWardrobeState(db);
    expect(state.wardrobes.map((x) => x.name)).toEqual(['Armadio camera', 'Ingresso']);
    expect(state.active?.id).toBe(w.id);
  });

  it('switches and renames', async () => {
    const first = (await getWardrobeState(db)).active!;
    await createWardrobe(db, 'Ingresso');
    await setActiveWardrobe(db, first.id);
    expect((await getWardrobeState(db)).active?.id).toBe(first.id);
    await renameWardrobe(db, first.id, 'Camera ');
    expect((await db.wardrobes.get(first.id))?.name).toBe('Camera');
  });

  it('refuses to delete the last wardrobe', async () => {
    const only = (await getWardrobeState(db)).active!;
    await expect(deleteWardrobe(db, only.id)).rejects.toBeInstanceOf(LastWardrobeError);
  });

  it('refuses to delete a wardrobe with boxes inside', async () => {
    const first = (await getWardrobeState(db)).active!;
    await createWardrobe(db, 'Ingresso');
    await expect(deleteWardrobe(db, first.id)).rejects.toBeInstanceOf(WardrobeNotEmptyError);
  });

  it('deletes an empty wardrobe with its compartments and falls back to the first', async () => {
    const w = await createWardrobe(db, 'Ingresso');
    const c = await addCompartment(db, w.id, { name: 'Ripiano', ...SIZE });
    await deleteWardrobe(db, w.id);
    expect(await db.wardrobes.get(w.id)).toBeUndefined();
    expect(await db.compartments.get(c.id)).toBeUndefined();
    expect(await db.meta.get(ACTIVE_WARDROBE_KEY)).toBeUndefined();
    expect((await getWardrobeState(db)).active?.name).toBe('Armadio camera');
  });

  it('a box can go from one wardrobe to another through "outside"', async () => {
    const w = await createWardrobe(db, 'Ingresso');
    const c = await addCompartment(db, w.id, { name: 'Ripiano', ...SIZE });
    await moveBox(db, 'RI4Z', { compartmentId: null, slot: null });
    await moveBox(db, 'RI4Z', { compartmentId: c.id, slot: { row: 0, col: 0 } });
    expect(await db.boxes.get('RI4Z')).toMatchObject({
      compartmentId: c.id,
      slot: { row: 0, col: 0 },
    });
  });

  it('reorders compartments only within the same wardrobe', async () => {
    const w = await createWardrobe(db, 'Ingresso');
    const a = await addCompartment(db, w.id, { name: 'Alto', ...SIZE });
    const b = await addCompartment(db, w.id, { name: 'Basso', ...SIZE });
    // "Alto" is the first of its wardrobe: moving it up does nothing.
    await reorderCompartment(db, a.id, -1);
    expect((await db.compartments.get(a.id))?.order).toBe(a.order);
    await reorderCompartment(db, b.id, -1);
    expect((await db.compartments.get(b.id))?.order).toBe(a.order);
    expect((await db.compartments.get(a.id))?.order).toBe(b.order);
    const seeded = await db.compartments.where('wardrobeId').notEqual(w.id).sortBy('order');
    expect(seeded.map((c) => c.id)).toEqual(REAL_COMPARTMENT_IDS);
  });
});
