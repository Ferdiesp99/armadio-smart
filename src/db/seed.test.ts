import { afterEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { resetToSampleData, seedIfNeeded } from './seed';
import { buildSeedData, buildSeedItems } from './seedData';
import { freshDb } from '../test/db';
import { findConflicts } from '../lib/positions';

let db: ArmadioDB;
const SEED_GARMENTS = buildSeedItems(0).reduce((s, i) => s + i.quantity, 0);
afterEach(async () => {
  await db.delete();
});

describe('seed', () => {
  it('creates 1 wardrobe, the 12 parts of the real module and 12 boxes on first start', async () => {
    db = await freshDb();
    expect(await seedIfNeeded(db, 1000)).toBe(true);
    expect(await db.wardrobes.count()).toBe(1);
    expect(await db.compartments.count()).toBe(12);
    expect(await db.boxes.count()).toBe(12);
    expect(await db.garments.count()).toBe(SEED_GARMENTS);
    expect(SEED_GARMENTS).toBe(96);
    const wardrobe = await db.wardrobes.toArray();
    expect(wardrobe[0]?.name).toBe('Armadio camera');
  });

  it('is idempotent: a second run writes nothing', async () => {
    db = await freshDb();
    await seedIfNeeded(db, 1000);
    await db.garments.delete('JE5H-1-1');
    expect(await seedIfNeeded(db, 2000)).toBe(false);
    expect(await db.boxes.count()).toBe(12);
    expect(await db.garments.count()).toBe(SEED_GARMENTS - 1);
  });

  it('runs safely when called concurrently', async () => {
    db = await freshDb();
    const results = await Promise.all([seedIfNeeded(db), seedIfNeeded(db), seedIfNeeded(db)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await db.boxes.count()).toBe(12);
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
    const boxes = await db.boxes.toArray();
    const at = (c: string) =>
      boxes
        .filter((b) => b.compartmentId === c)
        .sort((a, b) => (a.slot?.row ?? 0) - (b.slot?.row ?? 0))
        .map((b) => `${b.label} ${b.name} ${b.model}`);
    expect(at('D1')).toEqual(['D1·0 Lavoro · maglie S', 'D1·1 Jeans 1 S', 'D1·2 Jeans 2 S']);
    expect(at('D2')).toEqual(['D2·0 Lavoro · pantaloni L', 'D2·1 Lavoro · felpe L']);
    expect(at('B1')).toEqual(['B1·0 Pigiami S', 'B1·1 Riserva casa S']);
    expect(at('A3')).toEqual(['A3·0 Palestra S', 'A3·1 Calcio S', 'A3·2 Neve S']);
    expect(at('A2')).toEqual(['A2·0 Uscita · maglioni L', 'A2·1 Uscita · felpe L']);
    expect(at('G')).toEqual([]);
    expect(boxes.find((b) => b.id === 'JE5H')).toMatchObject({ frequency: 'weekly' });
    expect(boxes.find((b) => b.id === 'NE9V')).toMatchObject({
      frequency: 'rare',
      season: 'winter',
    });
    expect(await db.garments.where('location.boxId').equals('RI4Z').count()).toBe(0);
    const comps = await db.compartments.orderBy('order').toArray();
    expect(comps.find((c) => c.id === 'D1')).toMatchObject({
      code: 'D1',
      available: true,
      heightFromFloorCm: [91, 123],
      innerSizeCm: { width: 44, height: 32, depth: 61 },
      pocket: { side: 'right', widthCm: 39, depthCm: 81 },
      rows: 3,
      cols: 1,
      boxModel: 'S',
      slots: 3,
    });
    expect(comps.find((c) => c.id === 'G')).toMatchObject({
      innerSizeCm: { width: 90, height: 32, depth: 61 },
      heightFromFloorCm: [128, 160],
      pocket: { side: 'left', widthCm: 25, depthCm: 83, shelves: 3 },
      rows: 2,
      cols: 2,
    });
    expect(comps.find((c) => c.id === 'C')).toMatchObject({ available: false, slots: 0 });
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
      slot: null,
    });
    await db.moveLogs.add({ id: 'l1', boxId: 'PA7K', from: 'a', to: 'b', at: 1 });
    await db.garments.bulkDelete(['JE5H-1-1', 'JE5H-1-2']);
    await db.garmentMoves.add({ id: 'g1', garmentId: 'JE5H-1-3', action: 'withdraw', at: 1 });
    await resetToSampleData(db);
    expect((await db.boxes.toArray()).map((b) => b.id).sort()).toEqual(ids);
    expect(await db.moveLogs.count()).toBe(0);
    expect(await db.garmentMoves.count()).toBe(0);
    expect(await db.garments.where('location.boxId').equals('JE5H').count()).toBe(5);
  });
});

describe('buildSeedData', () => {
  it('has no position conflicts and unique ids/labels', () => {
    const data = buildSeedData(0);
    expect(findConflicts(data.boxes, data.compartments)).toEqual([]);
    expect(new Set(data.boxes.map((b) => b.id)).size).toBe(12);
    expect(new Set(data.boxes.map((b) => b.label)).size).toBe(12);
    expect(new Set(data.garments.map((g) => g.id)).size).toBe(data.garments.length);
  });
});
