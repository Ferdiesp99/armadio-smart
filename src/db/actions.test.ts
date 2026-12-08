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
    const plan = await moveBox(db, 'NE9V', { compartmentId: 'VALTO', slotIndex: 0 }, 5000);
    expect(plan.kind).toBe('swap');
    expect(await db.boxes.get('NE9V')).toMatchObject({ compartmentId: 'VALTO', slotIndex: 0 });
    expect(await db.boxes.get('PA7K')).toMatchObject({ compartmentId: 'VALTO', slotIndex: 2 });
    const logs = await db.moveLogs.orderBy('at').toArray();
    expect(logs.map((l) => [l.boxId, l.from, l.to])).toEqual(
      expect.arrayContaining([
        ['NE9V', 'VALTO:2', 'VALTO:0'],
        ['PA7K', 'VALTO:0', 'VALTO:2'],
      ]),
    );
  });

  it('moves outside and back without touching content timestamp', async () => {
    db = await freshDb();
    await seedIfNeeded(db, 1);
    await moveBox(db, 'RI4Z', { compartmentId: null, slotIndex: null }, 10);
    expect(await db.boxes.get('RI4Z')).toMatchObject({
      compartmentId: null,
      slotIndex: null,
      updatedAt: 1,
    });
    await moveBox(db, 'RI4Z', { compartmentId: 'VBASSO', slotIndex: 2 }, 20);
    expect(await db.moveLogs.count()).toBe(2);
  });

  it('noop does not log', async () => {
    db = await freshDb();
    await seedIfNeeded(db);
    const plan = await moveBox(db, 'JE5H', { compartmentId: 'VBASSO', slotIndex: 1 });
    expect(plan.kind).toBe('noop');
    expect(await db.moveLogs.count()).toBe(0);
  });
});
