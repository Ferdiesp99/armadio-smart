import Dexie from 'dexie';
// jsdom's Blob does not survive fake-indexeddb's structured clone; Node's does.
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it } from 'vitest';
import { ArmadioDB } from './schema';
import {
  LAYOUT_UPDATE_KEY,
  PRE_UPDATE_BACKUP_ID,
  upgradeToV2,
  type LayoutUpdateMeta,
} from './migrations';
import {
  exportPreUpdateBackup,
  getPreUpdateBackup,
  markLayoutUpdateSeen,
  reapplyRealLayout,
  restorePreUpdateBackup,
} from './preUpdate';
import { seedIfNeeded } from './seed';
import { buildSeedData } from './seedData';
import type { Box, Item } from './types';
import { buildLegacySeedData, type LegacyBox, type LegacySeedData } from '../test/legacySeed';
import { findConflicts, formatPositionKey, positionOf } from '../lib/positions';
import { validateBackup } from '../lib/backup';

let counter = 0;
const opened: Dexie[] = [];

/** Writes `data` in a database with the schema v1 and closes it. */
async function makeV1(
  data: Partial<LegacySeedData> & { meta?: { key: string; value: unknown }[] },
) {
  const name = `migr-${Date.now()}-${counter++}`;
  const v1 = new Dexie(name);
  v1.version(1).stores({
    wardrobes: 'id',
    compartments: 'id, wardrobeId, order',
    boxes: 'id, label, compartmentId, [compartmentId+slotIndex]',
    items: 'id, boxId, name',
    moveLogs: 'id, boxId, at',
    meta: 'key',
  });
  await v1.open();
  await v1.table('wardrobes').bulkPut(data.wardrobes ?? []);
  await v1.table('compartments').bulkPut(data.compartments ?? []);
  await v1.table('boxes').bulkPut(data.boxes ?? []);
  await v1.table('items').bulkPut(data.items ?? []);
  await v1.table('meta').bulkPut(data.meta ?? [{ key: 'seededAt', value: 1 }]);
  v1.close();
  return name;
}

async function openV2(name: string): Promise<ArmadioDB> {
  const db = new ArmadioDB(name);
  opened.push(db);
  await db.open();
  return db;
}

afterEach(async () => {
  for (const d of opened.splice(0)) await d.delete();
});

const pos = (b: Box | undefined) => (b ? formatPositionKey(positionOf(b)) : 'missing');

/** Invariants every migration must respect: no id changes, no photo or item lost. */
async function expectNothingLost(db: ArmadioDB, before: LegacySeedData) {
  const boxes = await db.boxes.toArray();
  const items = await db.items.toArray();
  const ids = new Set(boxes.map((b) => b.id));
  for (const b of before.boxes) expect(ids.has(b.id), `box ${b.id}`).toBe(true);
  const itemIds = new Set(items.map((i) => i.id));
  for (const i of before.items) expect(itemIds.has(i.id), `item ${i.id}`).toBe(true);
  const total = (list: readonly Pick<Item, 'quantity'>[]) =>
    list.reduce((s, i) => s + i.quantity, 0);
  expect(total(items)).toBe(total(before.items));
  for (const b of before.boxes.filter((x) => x.photoBlob)) {
    const now = boxes.find((x) => x.id === b.id);
    expect(now?.photoBlob, `photo ${b.id}`).toBeInstanceOf(NodeBlob);
    expect(now?.photoBlob?.size).toBe(b.photoBlob?.size);
  }
  const comps = await db.compartments.toArray();
  expect(findConflicts(boxes, comps)).toEqual([]);
  expect(items.every((i) => ids.has(i.boxId))).toBe(true);
}

describe('migrazione v1 → v2 (configurazione reale)', () => {
  it('dati di esempio intatti: arriva alla disposizione reale', async () => {
    const before = buildLegacySeedData(1000);
    const db = await openV2(await makeV1(before));
    await expectNothingLost(db, before);

    const boxes = await db.boxes.toArray();
    const byId = new Map(boxes.map((b) => [b.id, b]));
    expect(boxes).toHaveLength(12);
    expect(byId.get('LA4X')).toMatchObject({ name: 'Lavoro · maglie', label: 'D1·0', model: 'S' });
    expect(pos(byId.get('LA4X'))).toBe('D1:0');
    expect(pos(byId.get('JE5H'))).toBe('D1:1');
    expect(byId.get('JE5H')?.name).toBe('Jeans 1');
    expect(pos(byId.get('LB6R'))).toBe('D2:0');
    expect(byId.get('LB6R')).toMatchObject({ name: 'Lavoro · pantaloni', model: 'L' });
    expect(pos(byId.get('UI8W'))).toBe('A2:0');
    expect(byId.get('UI8W')).toMatchObject({ name: 'Uscita · maglioni', model: 'L' });
    expect(pos(byId.get('PI2T'))).toBe('B1:0');
    expect(byId.get('RI4Z')).toMatchObject({ name: 'Riserva casa', label: 'B1·1' });
    expect(pos(byId.get('PA7K'))).toBe('A3:0');
    expect(pos(byId.get('CA3M'))).toBe('A3:1');
    expect(pos(byId.get('NE9V'))).toBe('A3:2');

    // New boxes: Jeans 2, Lavoro · felpe, Uscita · felpe.
    const created = boxes.filter((b) => !before.boxes.some((o) => o.id === b.id));
    expect(created.map((b) => [b.name, pos(b), b.model]).sort()).toEqual([
      ['Jeans 2', 'D1:2', 'S'],
      ['Lavoro · felpe', 'D2:1', 'L'],
      ['Uscita · felpe', 'A2:1', 'L'],
    ]);

    // Items moved or split.
    const items = await db.items.toArray();
    const felpe = created.find((b) => b.name === 'Lavoro · felpe');
    expect(items.find((i) => i.name === 'felpe lavoro')).toMatchObject({
      boxId: felpe?.id,
      quantity: 8,
    });
    const uscita = created.find((b) => b.name === 'Uscita · felpe');
    expect(items.find((i) => i.name === 'felpe per uscire')?.boxId).toBe(uscita?.id);
    const jeans = items.filter((i) => i.name === 'jeans');
    expect(jeans.map((i) => [i.boxId === 'JE5H' ? 1 : 2, i.quantity]).sort()).toEqual([
      [1, 5],
      [2, 5],
    ]);

    // Same result as the new sample data (ids of the new boxes included).
    const seed = buildSeedData(0);
    const shape = (b: Box) => [b.id, b.name, b.label, b.model, pos(b), b.frequency, b.season];
    expect(boxes.map(shape).sort()).toEqual(seed.boxes.map(shape).sort());
    const itemShape = (i: Item) => [i.boxId, i.name, i.quantity];
    expect(items.map(itemShape).sort()).toEqual(seed.items.map(itemShape).sort());

    // Every compartment of the real module, the old ones removed.
    const comps = await db.compartments.toArray();
    expect(comps.map((c) => c.id).sort()).toEqual(
      ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C', 'D1', 'D2', 'D3', 'G', 'GH'].sort(),
    );
    expect(
      comps
        .filter((c) => !c.available)
        .map((c) => c.code)
        .sort(),
    ).toEqual(['A1', 'B2', 'B3', 'C', 'D3', 'GH'].sort());

    // Every move logged, from the old position.
    const logs = await db.moveLogs.toArray();
    expect(logs).toHaveLength(9);
    expect(logs.find((l) => l.boxId === 'LA4X')).toMatchObject({ from: 'VMEDIO:0', to: 'D1:0' });

    // Report for the "Armadio aggiornato" screen.
    const update = (await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta;
    expect(update.seen).toBe(false);
    expect(update.report.moved).toHaveLength(9);
    expect(update.report.created).toHaveLength(3);
    expect(update.report.outside).toHaveLength(0);
    expect(update.report.relabeled).toHaveLength(12);
    expect(update.report.moved.find((m) => m.boxId === 'LA4X')).toMatchObject({
      oldName: 'Lavoro A',
      from: 'Vano medio → davanti',
      to: 'D1·0 · Vano D1 → davanti',
    });
  });

  it('salva un backup completo prima di migrare', async () => {
    const before = buildLegacySeedData(1000);
    const photo = new NodeBlob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' });
    (before.boxes[0] as LegacyBox).photoBlob = photo as unknown as Blob;
    const db = await openV2(await makeV1(before));
    const backup = await getPreUpdateBackup(db);
    expect(backup?.schemaVersion).toBe(1);
    expect(backup?.data.boxes).toHaveLength(9);
    expect(backup?.data.items).toHaveLength(14);
    const first = (backup?.data.boxes as LegacyBox[]).find((b) => b.id === before.boxes[0]?.id);
    expect(first?.slotIndex).toBe(0);
    expect(first?.photoBlob?.size).toBe(4);

    // Exported as a format-1 file that the import still accepts.
    const file = await exportPreUpdateBackup(backup!);
    expect(file.format).toBe(1);
    expect(file.data.boxes.find((b) => b.id === first?.id)?.photoBase64).toBe('AQIDBA==');
    const check = validateBackup(JSON.parse(JSON.stringify(file)));
    expect(check.ok).toBe(true);
    if (check.ok) {
      expect(check.counts.photos).toBe(1);
      expect(check.file.data.boxes.find((b) => b.id === 'PA7K')?.slot).toEqual({ row: 0, col: 0 });
    }
  });

  it('box rinominate dall’utente: confronto senza maiuscole e accenti, le altre fuori', async () => {
    const before = buildLegacySeedData(1000);
    const rename = (id: string, name: string) => {
      (before.boxes.find((b) => b.id === id) as LegacyBox).name = name;
    };
    rename('LA4X', '  LAVORO   à ');
    rename('CA3M', 'Pallone');
    rename('RI4Z', 'RISERVA');
    const db = await openV2(await makeV1(before));
    await expectNothingLost(db, before);
    const byId = new Map((await db.boxes.toArray()).map((b) => [b.id, b]));
    expect(byId.get('LA4X')).toMatchObject({ name: 'Lavoro · maglie' });
    expect(pos(byId.get('LA4X'))).toBe('D1:0');
    expect(byId.get('RI4Z')?.name).toBe('Riserva casa');
    // Unmatched: outside, untouched otherwise.
    expect(byId.get('CA3M')).toMatchObject({ name: 'Pallone', compartmentId: null, slot: null });
    expect(byId.get('CA3M')?.label).toBe('A2');
    const update = (await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta;
    expect(update.report.outside).toEqual([
      { boxId: 'CA3M', name: 'Pallone', from: 'Vano alto → centro' },
    ]);
    expect(await db.moveLogs.where('boxId').equals('CA3M').first()).toMatchObject({
      from: 'VALTO:1',
      to: 'outside',
    });
  });

  it('capi aggiunti, foto e box dell’utente: niente va perso', async () => {
    const before = buildLegacySeedData(1000);
    const photo = new NodeBlob([new Uint8Array(2048)], { type: 'image/jpeg' });
    const jeans = before.boxes.find((b) => b.id === 'JE5H') as LegacyBox;
    jeans.photoBlob = photo as unknown as Blob;
    jeans.photoUpdatedAt = 5;
    jeans.notes = 'quelli scuri sopra';
    (before.items.find((i) => i.id === 'JE5H-1') as Item).quantity = 7;
    before.items.push(
      { id: 'u1', boxId: 'JE5H', name: 'cinture', quantity: 2, tags: [], updatedAt: 9 },
      { id: 'u2', boxId: 'LA4X', name: 'Felpe Lavoro', quantity: 1, tags: ['blu'], updatedAt: 9 },
      { id: 'u3', boxId: 'SC9P', name: 'scarpe', quantity: 3, tags: [], updatedAt: 9 },
    );
    before.compartments.push({
      id: 'VX2Z',
      wardrobeId: 'W1',
      name: 'Vano scarpe',
      heightFromFloorCm: [0, 20],
      innerSizeCm: { width: 40, height: 20, depth: 50 },
      openingWidthCm: 40,
      slots: 1,
      order: 3,
    });
    before.boxes.push({
      ...jeans,
      id: 'SC9P',
      label: 'N1',
      name: 'Scarpe',
      compartmentId: 'VX2Z',
      slotIndex: 0,
      photoBlob: new NodeBlob([new Uint8Array(10)]) as unknown as Blob,
    });
    before.boxes.push({
      ...jeans,
      id: 'OU5T',
      label: 'N2',
      name: 'Borse',
      compartmentId: null,
      slotIndex: null,
    });
    // A second wardrobe: not touched by the update.
    before.wardrobes.push({ id: 'W2', name: 'Ingresso', createdAt: 5 });
    before.compartments.push({
      ...before.compartments[0]!,
      id: 'VIN1',
      wardrobeId: 'W2',
      name: 'Ripiano',
    });
    before.boxes.push({
      ...jeans,
      id: 'IN3G',
      label: 'I1',
      name: 'Guanti',
      compartmentId: 'VIN1',
      slotIndex: 2,
    });

    const db = await openV2(await makeV1(before));
    await expectNothingLost(db, before);
    const byId = new Map((await db.boxes.toArray()).map((b) => [b.id, b]));
    expect(byId.get('JE5H')).toMatchObject({ notes: 'quelli scuri sopra', photoUpdatedAt: 5 });
    expect((await db.items.get('JE5H-1'))?.quantity).toBe(4);
    const jeans2 = [...byId.values()].find((b) => b.name === 'Jeans 2');
    const split = (await db.items.where('boxId').equals(jeans2!.id).toArray())[0];
    expect(split).toMatchObject({ name: 'jeans', quantity: 3 });
    expect((await db.items.get('u1'))?.boxId).toBe('JE5H');
    // Same name, different case: it is also moved to the new box.
    const felpe = [...byId.values()].find((b) => b.name === 'Lavoro · felpe');
    expect((await db.items.get('u2'))?.boxId).toBe(felpe?.id);
    // The user's box in the user's compartment goes outside; the compartment is replaced.
    expect(byId.get('SC9P')).toMatchObject({ compartmentId: null, slot: null });
    expect(await db.compartments.get('VX2Z')).toBeUndefined();
    expect(byId.get('OU5T')).toMatchObject({ compartmentId: null, slot: null, name: 'Borse' });
    // The other wardrobe keeps its compartment and box, in the v2 shape.
    expect(byId.get('IN3G')).toMatchObject({
      compartmentId: 'VIN1',
      slot: { row: 2, col: 0 },
      model: 'S',
    });
    expect(await db.compartments.get('VIN1')).toMatchObject({
      rows: 3,
      cols: 1,
      available: true,
      code: 'R',
    });
  });

  it('database vuoto: nessun backup, poi i nuovi dati di esempio', async () => {
    const db = await openV2(await makeV1({ meta: [] }));
    expect(await getPreUpdateBackup(db)).toBeUndefined();
    expect(await db.meta.get(LAYOUT_UPDATE_KEY)).toBeUndefined();
    expect(await seedIfNeeded(db, 1)).toBe(true);
    expect(await db.boxes.count()).toBe(12);
    expect(await db.compartments.count()).toBe(12);
    expect(await db.meta.get(LAYOUT_UPDATE_KEY)).toBeUndefined();
  });

  it('una seconda esecuzione non cambia nulla', async () => {
    const before = buildLegacySeedData(1000);
    const db = await openV2(await makeV1(before));
    await markLayoutUpdateSeen(db);
    const snapshot = async () => ({
      boxes: await db.boxes.toArray(),
      items: await db.items.toArray(),
      compartments: await db.compartments.toArray(),
      logs: await db.moveLogs.count(),
      meta: await db.meta.toArray(),
      backup: await db.backups.toArray(),
    });
    const first = await snapshot();
    await db.transaction(
      'rw',
      [db.wardrobes, db.compartments, db.boxes, db.items, db.moveLogs, db.meta, db.backups],
      () => upgradeToV2(db, 99_999),
    );
    expect(await snapshot()).toEqual(first);
    expect(await reapplyRealLayout(db)).toBeNull();
    expect(await snapshot()).toEqual(first);
  });

  it('riaprire il database già migrato non ripete la migrazione', async () => {
    const name = await makeV1(buildLegacySeedData(1000));
    const db = await openV2(name);
    const boxes = await db.boxes.toArray();
    db.close();
    const again = await openV2(name);
    expect(await again.boxes.toArray()).toEqual(boxes);
    expect((await again.backups.get(PRE_UPDATE_BACKUP_ID))?.schemaVersion).toBe(1);
  });

  it('ripristino del backup pre-aggiornamento e nuova applicazione', async () => {
    const before = buildLegacySeedData(1000);
    const db = await openV2(
      await makeV1({ ...before, meta: [{ key: 'settings', value: { staleDays: 9 } }] }),
    );
    await db.items.update('PA7K-1', { quantity: 1 });
    await restorePreUpdateBackup(db, 5000);
    await expectNothingLost(db, before);
    expect(pos(await db.boxes.get('LA4X'))).toBe('VMEDIO:0');
    expect((await db.boxes.get('LA4X'))?.name).toBe('Lavoro A');
    expect((await db.items.get('PA7K-1'))?.quantity).toBe(8);
    expect(await db.compartments.get('VMEDIO')).toMatchObject({ rows: 3, cols: 1, code: 'M' });
    expect(await db.compartments.get('D1')).toBeUndefined();
    expect(((await db.meta.get('settings'))?.value as { staleDays: number }).staleDays).toBe(9);
    const update = (await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta;
    expect(update).toMatchObject({ seen: true, restoredAt: 5000 });
    expect(await getPreUpdateBackup(db)).toBeDefined();

    const report = await reapplyRealLayout(db, 6000);
    expect(report?.moved).toHaveLength(9);
    expect(pos(await db.boxes.get('LA4X'))).toBe('D1:0');
    expect(((await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta).seen).toBe(false);
  });
});
