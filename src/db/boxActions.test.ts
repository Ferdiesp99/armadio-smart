import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import {
  addCompartment,
  CompartmentNotEmptyError,
  deleteCompartment,
  reorderCompartment,
  updateCompartment,
  createBox,
  deleteBox,
  markVerified,
  nextLabel,
  updateBox,
} from './actions';
import { quickAddGarments } from './garments';
import { getSettings, saveSettings } from './settings';
import { freshDb } from '../test/db';

let db: ArmadioDB;
beforeEach(async () => {
  db = await freshDb();
  await seedIfNeeded(db, 1);
});
afterEach(async () => {
  await db.delete();
});

describe('box actions', () => {
  it('edits a box without counting it as a check; mark verified does', async () => {
    await updateBox(db, 'JE5H', { name: 'Jeans e chino', notes: 'piegati' });
    expect(await db.boxes.get('JE5H')).toMatchObject({ name: 'Jeans e chino', updatedAt: 1 });
    await markVerified(db, 'JE5H', 99);
    expect((await db.boxes.get('JE5H'))?.updatedAt).toBe(99);
  });

  it('creates a box outside the wardrobe; deleting it leaves its garments out, homeless', async () => {
    const box = await createBox(db, { name: ' Mare ', label: 'n1' });
    expect(box).toMatchObject({ name: 'Mare', label: 'N1', compartmentId: null, slot: null });
    const added = await quickAddGarments(db, box.id, 'costumi ×2');
    expect(added.kind === 'added' && added.garments).toHaveLength(2);
    await deleteBox(db, box.id);
    expect(await db.boxes.get(box.id)).toBeUndefined();
    const left = (await db.garments.toArray()).filter((g) => g.notes === 'costumi');
    expect(left).toHaveLength(2);
    for (const g of left) expect(g).toMatchObject({ homeBoxId: null, location: { kind: 'out' } });
  });

  it('suggests the next free label', () => {
    expect(nextLabel([])).toBe('N1');
    expect(nextLabel(['n1', 'N2', 'A1'])).toBe('N3');
  });
});

describe('settings', () => {
  it('stores and merges settings', async () => {
    expect((await getSettings(db)).staleDays).toBe(60);
    await saveSettings(db, { staleDays: 30 });
    expect(await getSettings(db)).toMatchObject({ staleDays: 30, winterMonths: [11, 12, 1, 2, 3] });
  });
});

describe('compartment actions', () => {
  it('adds a compartment at the end with a unique id', async () => {
    const c = await addCompartment(db, 'W1', {
      name: 'Vano extra',
      heightFromFloorCm: [0, 30],
      innerSizeCm: { width: 38, height: 30, depth: 83 },
      openingWidthCm: 36,
      rows: 2,
      cols: 2,
      boxModel: null,
    });
    expect(c.order).toBe(12);
    expect(c.id).toMatch(/^V/);
    expect(c).toMatchObject({ code: 'V1', available: true, pocket: null, slots: 4 });
    expect(await db.compartments.count()).toBe(13);
  });

  it('reducing rows moves excess boxes outside and logs it', async () => {
    const comp = (await db.compartments.get('D1'))!;
    const moved = await updateCompartment(db, 'D1', { ...comp, rows: 1 }, 7);
    expect(moved.sort()).toEqual(['JE5H', 'JE7Q']);
    expect(await db.boxes.get('JE5H')).toMatchObject({ compartmentId: null, slot: null });
    expect(await db.boxes.get('LA4X')).toMatchObject({
      compartmentId: 'D1',
      slot: { row: 0, col: 0 },
    });
    expect((await db.compartments.get('D1'))?.slots).toBe(1);
    expect(await db.moveLogs.where('boxId').equals('JE5H').first()).toMatchObject({
      from: 'D1:1',
      to: 'outside',
    });
  });

  it('restricting the model or making a compartment unavailable sends boxes outside', async () => {
    const d2 = (await db.compartments.get('D2'))!;
    expect((await updateCompartment(db, 'D2', { ...d2, boxModel: 'L' })).length).toBe(0);
    expect((await updateCompartment(db, 'D2', { ...d2, boxModel: 'S' })).sort()).toEqual([
      'LB6R',
      'LF8D',
    ]);
    const b1 = (await db.compartments.get('B1'))!;
    expect((await updateCompartment(db, 'B1', { ...b1, available: false })).sort()).toEqual([
      'PI2T',
      'RI4Z',
    ]);
    await db.boxes.update('PA7K', { compartmentId: 'G', slot: { row: 1, col: 1 } });
    const g = (await db.compartments.get('G'))!;
    expect(await updateCompartment(db, 'G', { ...g, cols: 1 })).toEqual(['PA7K']);
  });

  it('blocks deleting a compartment with boxes', async () => {
    await expect(deleteCompartment(db, 'A3')).rejects.toBeInstanceOf(CompartmentNotEmptyError);
    for (const id of ['PA7K', 'CA3M', 'NE9V'])
      await db.boxes.update(id, { compartmentId: null, slot: null });
    await deleteCompartment(db, 'A3');
    expect(await db.compartments.get('A3')).toBeUndefined();
  });

  it('reorders compartments', async () => {
    const ids = async () => (await db.compartments.orderBy('order').toArray()).map((c) => c.id);
    await reorderCompartment(db, 'A2', -1);
    expect((await ids()).slice(0, 3)).toEqual(['A2', 'A1', 'A3']);
    await reorderCompartment(db, 'A2', -1);
    await reorderCompartment(db, 'NOPE', 1);
    expect((await ids()).slice(0, 3)).toEqual(['A2', 'A1', 'A3']);
  });
});
