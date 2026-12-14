import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import { deleteBox, moveBox, undoMove, UndoConflictError } from './actions';
import { deleteGarments, duplicateGarment, restoreGarments } from './garments';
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

describe('restoreGarments', () => {
  const firstIn = async (boxId: string) =>
    (await db.garments.where('location.boxId').equals(boxId).first())!;

  it('removes the garment added by "+"', async () => {
    const g = await firstIn('CA3M');
    const before = await db.garments.count();
    const copy = await duplicateGarment(db, g.id);
    expect(await db.garments.count()).toBe(before + 1);
    await restoreGarments(db, [], [copy.id]);
    expect(await db.garments.count()).toBe(before);
  });

  it('brings back deleted garments exactly', async () => {
    const g = await firstIn('CA3M');
    const removed = await deleteGarments(db, [g.id, 'nope']);
    expect(removed).toEqual([g]);
    expect(await db.garments.get(g.id)).toBeUndefined();
    await restoreGarments(db, removed);
    expect(await db.garments.get(g.id)).toEqual(g);
  });

  it('refuses when the box no longer exists', async () => {
    const g = await firstIn('CA3M');
    await deleteBox(db, 'CA3M');
    await expect(restoreGarments(db, [g])).rejects.toBeInstanceOf(UndoConflictError);
  });
});
