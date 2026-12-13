import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import {
  changeQuantity,
  deleteBox,
  deleteItem,
  moveBox,
  restoreItem,
  undoMove,
  UndoConflictError,
} from './actions';
import { freshDb } from '../test/db';

const OUTSIDE = { compartmentId: null, slot: null };
let db: ArmadioDB;
beforeEach(async () => {
  db = await freshDb();
  await seedIfNeeded(db);
});
afterEach(async () => {
  await db.delete();
});

describe('undoMove', () => {
  it('reverts a swap and logs the reverse moves', async () => {
    const before = await db.boxes.toArray();
    const plan = await moveBox(db, 'NE9V', { compartmentId: 'A3', slot: { row: 0, col: 0 } }, 1000);
    await undoMove(db, plan, 2000);
    expect(await db.boxes.toArray()).toEqual(before);
    const logs = await db.moveLogs.where('at').equals(2000).toArray();
    expect(logs).toHaveLength(2);
  });

  it('reverts a plain move', async () => {
    const original = await db.boxes.get('PA7K');
    const plan = await moveBox(db, 'PA7K', OUTSIDE);
    await undoMove(db, plan);
    expect(await db.boxes.get('PA7K')).toEqual(original);
  });

  it('refuses when the box was moved again', async () => {
    const plan = await moveBox(db, 'PA7K', OUTSIDE);
    await moveBox(db, 'PA7K', { compartmentId: 'A3', slot: { row: 0, col: 0 } });
    await expect(undoMove(db, plan)).rejects.toBeInstanceOf(UndoConflictError);
  });

  it('refuses when another box took the original place', async () => {
    const plan = await moveBox(db, 'PA7K', OUTSIDE);
    await moveBox(db, 'RI4Z', { compartmentId: 'A3', slot: { row: 0, col: 0 } });
    await expect(undoMove(db, plan)).rejects.toBeInstanceOf(UndoConflictError);
    expect(await db.boxes.get('PA7K')).toMatchObject(OUTSIDE);
  });

  it('does nothing for a noop plan', async () => {
    await expect(undoMove(db, { kind: 'noop' })).resolves.toBeUndefined();
  });
});

describe('restoreItem', () => {
  it('restores the quantity before a change', async () => {
    const item = (await db.items.where('boxId').equals('CA3M').first())!;
    await changeQuantity(db, item.id, 1);
    await changeQuantity(db, item.id, 1);
    await restoreItem(db, item);
    expect(await db.items.get(item.id)).toEqual(item);
  });

  it('brings back a deleted item', async () => {
    const item = (await db.items.where('boxId').equals('CA3M').first())!;
    await deleteItem(db, item.id);
    await restoreItem(db, item);
    expect(await db.items.get(item.id)).toEqual(item);
  });

  it('refuses when the box no longer exists', async () => {
    const item = (await db.items.where('boxId').equals('CA3M').first())!;
    await deleteBox(db, 'CA3M');
    await expect(restoreItem(db, item)).rejects.toBeInstanceOf(UndoConflictError);
  });
});
