import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import {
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
