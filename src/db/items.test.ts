import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import {
  addCompartment,
  CompartmentNotEmptyError,
  deleteCompartment,
  reorderCompartment,
  updateCompartment,
  changeQuantity,
  createBox,
  deleteBox,
  deleteItem,
  markVerified,
  nextLabel,
  quickAddItem,
  setQuantity,
  updateBox,
  updateItem,
} from './actions';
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

describe('item actions', () => {
  it('+/− changes quantity, never below zero, and refreshes the box', async () => {
    expect(await changeQuantity(db, 'JE5H-1', 1, 100)).toBe(6);
    expect(await changeQuantity(db, 'JE5H-1', -20, 200)).toBe(0);
    expect((await db.boxes.get('JE5H'))?.updatedAt).toBe(200);
    await setQuantity(db, 'JE5H-1', 4);
    expect((await db.items.get('JE5H-1'))?.quantity).toBe(4);
    await expect(changeQuantity(db, 'nope', 1)).rejects.toThrow();
    await setQuantity(db, 'nope', 1);
  });

  it('quick add creates or increments by normalized name', async () => {
    const a = await quickAddItem(db, 'RI4Z', 'calzini ×3 #sport', 10);
    expect(a).toMatchObject({
      kind: 'added',
      item: { name: 'calzini', quantity: 3, tags: ['sport'] },
    });
    const b = await quickAddItem(db, 'RI4Z', 'Calzini 2 #inverno', 20);
    expect(b).toMatchObject({
      kind: 'incremented',
      item: { quantity: 5, tags: ['sport', 'inverno'] },
    });
    expect(await db.items.where('boxId').equals('RI4Z').count()).toBe(1);
    expect((await db.boxes.get('RI4Z'))?.updatedAt).toBe(20);
    expect(await quickAddItem(db, 'RI4Z', '  ')).toEqual({ kind: 'invalid' });
  });

  it('updates and deletes items', async () => {
    await updateItem(db, 'JE5H-1', { name: 'jeans blu', tags: ['denim'] }, 50);
    expect(await db.items.get('JE5H-1')).toMatchObject({ name: 'jeans blu', tags: ['denim'] });
    await deleteItem(db, 'JE5H-1', 60);
    expect(await db.items.get('JE5H-1')).toBeUndefined();
    expect((await db.boxes.get('JE5H'))?.updatedAt).toBe(60);
    await updateItem(db, 'nope', { name: 'x' });
    await deleteItem(db, 'nope');
  });
});

describe('box actions', () => {
  it('edits a box without counting it as a check; mark verified does', async () => {
    await updateBox(db, 'JE5H', { name: 'Jeans e chino', notes: 'piegati' });
    expect(await db.boxes.get('JE5H')).toMatchObject({ name: 'Jeans e chino', updatedAt: 1 });
    await markVerified(db, 'JE5H', 99);
    expect((await db.boxes.get('JE5H'))?.updatedAt).toBe(99);
  });

  it('creates a box outside the wardrobe and deletes it with its items', async () => {
    const box = await createBox(db, { name: ' Mare ', label: 'n1' });
    expect(box).toMatchObject({ name: 'Mare', label: 'N1', compartmentId: null, slot: null });
    await quickAddItem(db, box.id, 'costumi ×2');
    await deleteBox(db, box.id);
    expect(await db.boxes.get(box.id)).toBeUndefined();
    expect(await db.items.where('boxId').equals(box.id).count()).toBe(0);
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
