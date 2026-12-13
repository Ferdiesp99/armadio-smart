import { afterEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import { moveBox } from './actions';
import { freshDb } from '../test/db';

let db: ArmadioDB;
afterEach(async () => {
  await db.delete();
});

describe('moveBox', () => {
  it('swaps two boxes atomically and logs both moves', async () => {
    db = await freshDb();
    await seedIfNeeded(db);
    const plan = await moveBox(db, 'NE9V', { compartmentId: 'A3', slot: { row: 0, col: 0 } }, 5000);
    expect(plan.kind).toBe('swap');
    expect(await db.boxes.get('NE9V')).toMatchObject({
      compartmentId: 'A3',
      slot: { row: 0, col: 0 },
    });
    expect(await db.boxes.get('PA7K')).toMatchObject({
      compartmentId: 'A3',
      slot: { row: 2, col: 0 },
    });
    const logs = await db.moveLogs.orderBy('at').toArray();
    expect(logs.map((l) => [l.boxId, l.from, l.to])).toEqual(
      expect.arrayContaining([
        ['NE9V', 'A3:2', 'A3:0'],
        ['PA7K', 'A3:0', 'A3:2'],
      ]),
    );
  });

  it('moves outside and back without touching content timestamp', async () => {
    db = await freshDb();
    await seedIfNeeded(db, 1);
    await moveBox(db, 'RI4Z', { compartmentId: null, slot: null }, 10);
    expect(await db.boxes.get('RI4Z')).toMatchObject({
      compartmentId: null,
      slot: null,
      updatedAt: 1,
    });
    await moveBox(db, 'RI4Z', { compartmentId: 'B1', slot: { row: 1, col: 0 } }, 20);
    expect(await db.moveLogs.count()).toBe(2);
  });

  it('noop does not log', async () => {
    db = await freshDb();
    await seedIfNeeded(db);
    const plan = await moveBox(db, 'JE5H', { compartmentId: 'D1', slot: { row: 1, col: 0 } });
    expect(plan.kind).toBe('noop');
    expect(await db.moveLogs.count()).toBe(0);
  });
});
