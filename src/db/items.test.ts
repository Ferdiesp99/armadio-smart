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
    expect(await changeQuantity(db, 'JE5H-1', 1, 100)).toBe(11);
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
    expect(box).toMatchObject({ name: 'Mare', label: 'N1', compartmentId: null, slotIndex: null });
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
      slots: 2,
    });
    expect(c.order).toBe(3);
    expect(c.id).toMatch(/^V/);
    expect(await db.compartments.count()).toBe(4);
  });

  it('reducing slots moves excess boxes outside and logs it', async () => {
    const comp = (await db.compartments.get('VBASSO'))!;
    const moved = await updateCompartment(db, 'VBASSO', { ...comp, slots: 1 }, 7);
    expect(moved.sort()).toEqual(['JE5H', 'RI4Z']);
    expect(await db.boxes.get('JE5H')).toMatchObject({ compartmentId: null, slotIndex: null });
    expect(await db.boxes.get('PI2T')).toMatchObject({ compartmentId: 'VBASSO', slotIndex: 0 });
    expect((await db.compartments.get('VBASSO'))?.slots).toBe(1);
    expect(await db.moveLogs.where('boxId').equals('JE5H').first()).toMatchObject({
      from: 'VBASSO:1',
      to: 'outside',
    });
  });

  it('blocks deleting a compartment with boxes', async () => {
    await expect(deleteCompartment(db, 'VALTO')).rejects.toBeInstanceOf(CompartmentNotEmptyError);
    for (const id of ['PA7K', 'CA3M', 'NE9V'])
      await db.boxes.update(id, { compartmentId: null, slotIndex: null });
    await deleteCompartment(db, 'VALTO');
    expect(await db.compartments.get('VALTO')).toBeUndefined();
  });

  it('reorders compartments', async () => {
    await reorderCompartment(db, 'VBASSO', -1);
    expect((await db.compartments.orderBy('order').toArray()).map((c) => c.id)).toEqual([
      'VALTO',
      'VBASSO',
      'VMEDIO',
    ]);
    await reorderCompartment(db, 'VALTO', -1);
    await reorderCompartment(db, 'NOPE', 1);
    expect((await db.compartments.orderBy('order').toArray()).map((c) => c.id)).toEqual([
      'VALTO',
      'VBASSO',
      'VMEDIO',
    ]);
  });
});
