import { afterEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { resetToSampleData, seedIfNeeded } from './seed';
import { buildSeedData } from './seedData';
import { freshDb } from '../test/db';
import { findConflicts } from '../lib/positions';

let db: ArmadioDB;
afterEach(async () => {
  await db.delete();
});

describe('seed', () => {
  it('creates 1 wardrobe, 3 compartments and 9 boxes on first start', async () => {
    db = await freshDb();
    expect(await seedIfNeeded(db, 1000)).toBe(true);
    expect(await db.wardrobes.count()).toBe(1);
    expect(await db.compartments.count()).toBe(3);
    expect(await db.boxes.count()).toBe(9);
    expect(await db.items.count()).toBe(14);
    const wardrobe = await db.wardrobes.toArray();
    expect(wardrobe[0]?.name).toBe('Armadio camera');
  });

  it('is idempotent: a second run writes nothing', async () => {
    db = await freshDb();
    await seedIfNeeded(db, 1000);
    await db.items.update('JE5H-1', { quantity: 11 });
    expect(await seedIfNeeded(db, 2000)).toBe(false);
    expect(await db.boxes.count()).toBe(9);
    expect(await db.items.count()).toBe(14);
    expect((await db.items.get('JE5H-1'))?.quantity).toBe(11);
  });

  it('runs safely when called concurrently', async () => {
    db = await freshDb();
    const results = await Promise.all([seedIfNeeded(db), seedIfNeeded(db), seedIfNeeded(db)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await db.boxes.count()).toBe(9);
  });

  it('does not seed over existing data (e.g. after an import)', async () => {
    db = await freshDb();
    await db.wardrobes.add({ id: 'X', name: 'Mio armadio' });
    expect(await seedIfNeeded(db)).toBe(false);
    expect(await db.boxes.count()).toBe(0);
    expect(await seedIfNeeded(db)).toBe(false);
  });

  it('matches the expected layout', async () => {
    db = await freshDb();
    await seedIfNeeded(db);
    const jeans = (await db.boxes.toArray()).find((b) => b.name === 'Jeans');
    expect(jeans).toMatchObject({
      compartmentId: 'VBASSO',
      slotIndex: 1,
      frequency: 'weekly',
      label: 'B2',
    });
    const riserva = (await db.boxes.toArray()).find((b) => b.name === 'Riserva');
    expect(await db.items.where('boxId').equals(riserva!.id).count()).toBe(0);
    const comps = await db.compartments.orderBy('order').toArray();
    expect(comps.map((c) => c.name)).toEqual(['Vano alto', 'Vano medio', 'Vano basso']);
    expect(comps[0]).toMatchObject({
      heightFromFloorCm: [120, 150],
      innerSizeCm: { width: 38, height: 30, depth: 83 },
      openingWidthCm: 36,
      slots: 3,
    });
  });

  it('reset restores sample data and clears logs, keeping ids stable', async () => {
    db = await freshDb();
    await seedIfNeeded(db);
    const ids = (await db.boxes.toArray()).map((b) => b.id).sort();
    await db.boxes.add({
      ...(await db.boxes.get('PA7K'))!,
      id: 'ZZZZ',
      label: 'Z9',
      compartmentId: null,
      slotIndex: null,
    });
    await db.moveLogs.add({ id: 'l1', boxId: 'PA7K', from: 'a', to: 'b', at: 1 });
    await db.items.update('JE5H-1', { quantity: 1 });
    await resetToSampleData(db);
    expect((await db.boxes.toArray()).map((b) => b.id).sort()).toEqual(ids);
    expect(await db.moveLogs.count()).toBe(0);
    expect((await db.items.get('JE5H-1'))?.quantity).toBe(10);
  });
});

describe('buildSeedData', () => {
  it('has no position conflicts and unique ids/labels', () => {
    const data = buildSeedData(0);
    expect(findConflicts(data.boxes, data.compartments)).toEqual([]);
    expect(new Set(data.boxes.map((b) => b.id)).size).toBe(9);
    expect(new Set(data.boxes.map((b) => b.label)).size).toBe(9);
    expect(new Set(data.items.map((i) => i.id)).size).toBe(data.items.length);
  });
});
