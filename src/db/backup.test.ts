import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import { exportBackup, importBackup } from './backup';
import { moveBox } from './actions';
import { getCatalogs, quickAddGarments, saveCatalogs } from './garments';
// jsdom's Blob does not survive fake-indexeddb's structured clone; Node's does.
import { Blob as NodeBlob } from 'node:buffer';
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
    garments: (await d.garments.orderBy('id').toArray()).map(strip),
    garmentMoves: await d.garmentMoves.orderBy('id').toArray(),
    catalogs: await getCatalogs(d),
    moveLogs: await d.moveLogs.orderBy('id').toArray(),
    settings: await getSettings(d),
  };
}

describe('backup export/import', () => {
  it('export → JSON → import (replace) gives identical data', async () => {
    await moveBox(db, 'NE9V', { compartmentId: 'A3', slot: { row: 0, col: 0 } }, 10);
    await quickAddGarments(db, 'RI4Z', 'calzini nere ×2 #sport', 20);
    await db.garments.update('JE5H-1-1', { location: { kind: 'out' }, lastMovedAt: 30 });
    await db.garmentMoves.add({
      id: 'gm1',
      garmentId: 'JE5H-1-1',
      action: 'withdraw',
      fromBoxId: 'JE5H',
      at: 30,
    });
    const photo = new NodeBlob([new Uint8Array([9, 8, 7])], { type: 'image/jpeg' });
    await db.garments.update('JE5H-1-2', { photoBlob: photo as unknown as Blob });
    const catalogs = await getCatalogs(db);
    await saveCatalogs(db, { ...catalogs, colors: catalogs.colors.slice(0, 5) });
    await saveSettings(db, { staleDays: 45 });
    const before = await snapshot(db);
    const text = JSON.stringify(await exportBackup(db, 99));

    const other = await freshDb();
    await seedIfNeeded(other);
    await quickAddGarments(other, 'JE5H', 'chino ×1');
    expect(
      JSON.parse(text).data.garments.find((g: { id: string }) => g.id === 'JE5H-1-2'),
    ).toMatchObject({
      photoBase64: 'CQgH',
      photoType: 'image/jpeg',
    });
    const parsed = parseBackupText(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await importBackup(other, parsed.file, 'replace');
    expect(await snapshot(other)).toEqual(before);
    expect(parsed.file.data.garments.find((g) => g.id === 'JE5H-1-2')?.photoBase64).toBe('CQgH');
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
    exported.data.garments.push({
      ...exported.data.garments[0]!,
      id: 'n1-1',
      typeId: 'altro',
      notes: 'costumi',
      homeBoxId: 'NEW1',
      location: { kind: 'box', boxId: 'NEW1' },
      updatedAt: 1,
    });
    const jeans = exported.data.garments.find((g) => g.id === 'JE5H-1-1')!;
    jeans.colorId = 'blu';
    jeans.updatedAt = 0;
    exported.data.garmentMoves.push({ id: 'gm', garmentId: 'n1-1', action: 'deposit', at: 1 });
    await saveSettings(db, { staleDays: 10 });
    exported.data.settings = { ...exported.data.settings, staleDays: 99 };

    const res = await importBackup(db, exported, 'merge', 500);
    expect(res.movedOutside).toEqual(['NEW1']);
    expect(await db.boxes.get('NEW1')).toMatchObject({ compartmentId: null, slot: null });
    expect(await db.garments.get('n1-1')).toBeDefined();
    expect((await db.garments.get('JE5H-1-1'))?.colorId).toBeNull();
    expect(await db.garmentMoves.count()).toBe(1);
    expect((await getSettings(db)).staleDays).toBe(10);
    expect(await db.moveLogs.where('boxId').equals('NEW1').count()).toBe(1);
    expect(await db.boxes.count()).toBe(13);
  });

  it('merge takes newer box and garment versions from the file', async () => {
    const exported = await exportBackup(db);
    const jeans = exported.data.boxes.find((b) => b.id === 'JE5H')!;
    jeans.name = 'Jeans nuovi';
    jeans.updatedAt = 1000;
    const g = exported.data.garments.find((x) => x.id === 'JE5H-1-1')!;
    g.colorId = 'blu';
    g.updatedAt = 1000;
    await importBackup(db, exported, 'merge');
    expect((await db.boxes.get('JE5H'))?.name).toBe('Jeans nuovi');
    expect((await db.garments.get('JE5H-1-1'))?.colorId).toBe('blu');
  });
});
