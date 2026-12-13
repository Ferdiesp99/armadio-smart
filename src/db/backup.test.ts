import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import { exportBackup, importBackup } from './backup';
import { moveBox, quickAddItem } from './actions';
import { saveSettings, getSettings } from './settings';
import { freshDb } from '../test/db';
import { parseBackupText } from '../lib/backup';

let db: ArmadioDB;
beforeEach(async () => {
  db = await freshDb();
  await seedIfNeeded(db, 1);
});
afterEach(async () => {
  await db.delete();
});

async function snapshot(d: ArmadioDB) {
  const strip = <T extends { photoBlob?: Blob }>({ photoBlob: _p, ...r }: T) => r;
  return {
    wardrobes: await d.wardrobes.orderBy('id').toArray(),
    compartments: await d.compartments.orderBy('id').toArray(),
    boxes: (await d.boxes.orderBy('id').toArray()).map(strip),
    items: await d.items.orderBy('id').toArray(),
    moveLogs: await d.moveLogs.orderBy('id').toArray(),
    settings: await getSettings(d),
  };
}

describe('backup export/import', () => {
  it('export → JSON → import (replace) gives identical data', async () => {
    await moveBox(db, 'NE9V', { compartmentId: 'A3', slot: { row: 0, col: 0 } }, 10);
    await quickAddItem(db, 'RI4Z', 'calzini ×2 #sport', 20);
    await saveSettings(db, { staleDays: 45 });
    const before = await snapshot(db);
    const text = JSON.stringify(await exportBackup(db, 99));

    const other = await freshDb();
    await seedIfNeeded(other);
    await quickAddItem(other, 'JE5H', 'chino ×1');
    const parsed = parseBackupText(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await importBackup(other, parsed.file, 'replace');
    expect(await snapshot(other)).toEqual(before);
    // Seed must not come back after a replace import.
    expect(await seedIfNeeded(other)).toBe(false);
    await other.delete();
  });

  it('merge adds new records, keeps newer ones and moves conflicting boxes outside', async () => {
    const exported = await exportBackup(db);
    // Changes in the file: a new box in a taken position, an older edit of Jeans.
    exported.data.boxes.push({
      ...exported.data.boxes[0]!,
      id: 'NEW1',
      label: 'N1',
      name: 'Mare',
      updatedAt: 1,
    });
    exported.data.items.push({
      id: 'n1-1',
      boxId: 'NEW1',
      name: 'costumi',
      quantity: 2,
      tags: [],
      updatedAt: 1,
    });
    const jeansItem = exported.data.items.find((i) => i.id === 'JE5H-1')!;
    jeansItem.quantity = 3;
    jeansItem.updatedAt = 0;
    await saveSettings(db, { staleDays: 10 });
    exported.data.settings = { ...exported.data.settings, staleDays: 99 };

    const res = await importBackup(db, exported, 'merge', 500);
    expect(res.movedOutside).toEqual(['NEW1']);
    expect(await db.boxes.get('NEW1')).toMatchObject({ compartmentId: null, slot: null });
    expect(await db.items.get('n1-1')).toBeDefined();
    expect((await db.items.get('JE5H-1'))?.quantity).toBe(5);
    expect((await getSettings(db)).staleDays).toBe(10);
    expect(await db.moveLogs.where('boxId').equals('NEW1').count()).toBe(1);
    expect(await db.boxes.count()).toBe(13);
  });

  it('merge takes newer box and item versions from the file', async () => {
    const exported = await exportBackup(db);
    const jeans = exported.data.boxes.find((b) => b.id === 'JE5H')!;
    jeans.name = 'Jeans nuovi';
    jeans.updatedAt = 1000;
    const item = exported.data.items.find((i) => i.id === 'JE5H-1')!;
    item.quantity = 1;
    item.updatedAt = 1000;
    await importBackup(db, exported, 'merge');
    expect((await db.boxes.get('JE5H'))?.name).toBe('Jeans nuovi');
    expect((await db.items.get('JE5H-1'))?.quantity).toBe(1);
  });
});
