import Dexie from 'dexie';
// jsdom's Blob does not survive fake-indexeddb's structured clone; Node's does.
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it } from 'vitest';
import { ArmadioDB } from './schema';
import {
  GarmentMigrationError,
  LAYOUT_UPDATE_KEY,
  PRE_GARMENTS_BACKUP_ID,
  PRE_UPDATE_BACKUP_ID,
  upgradeToV2,
  upgradeToV3,
  type LayoutUpdateMeta,
  type MigrationTables,
} from './migrations';
import {
  exportPreUpdateBackup,
  getPreUpdateBackup,
  reapplyRealLayout,
  restorePreUpdateBackup,
  restoreStoredBackup,
} from './preUpdate';
import { seedIfNeeded } from './seed';
import { buildSeedData, buildSeedItems } from './seedData';
import type { Box, Garment, Item } from './types';
import { buildLegacySeedData, type LegacyBox, type LegacySeedData } from '../test/legacySeed';
import { findConflicts, formatPositionKey, positionOf } from '../lib/positions';
import { validateBackup, type BackupBox } from '../lib/backup';
import { countByBox } from '../lib/garments';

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

const V2_STORES = {
  wardrobes: 'id',
  compartments: 'id, wardrobeId, order',
  boxes: 'id, label, compartmentId',
  items: 'id, boxId, name',
  moveLogs: 'id, boxId, at',
  meta: 'key',
  backups: 'id, createdAt',
};

/** Opens a database at schema v2 without running any upgrade (raw tables, items included). */
async function openRawV2(name: string): Promise<Dexie> {
  const raw = new Dexie(name);
  const v1: Record<string, string> = { ...V2_STORES };
  delete v1.backups;
  raw.version(1).stores({ ...v1, boxes: 'id, label, compartmentId, [compartmentId+slotIndex]' });
  raw.version(2).stores(V2_STORES);
  opened.push(raw);
  await raw.open();
  return raw;
}

/** Writes `data` in a database with the schema v2 (real layout, items) and closes it. */
async function makeV2(data: {
  wardrobes: unknown[];
  compartments: unknown[];
  boxes: unknown[];
  items: Item[];
  moveLogs?: unknown[];
  meta?: { key: string; value: unknown }[];
}) {
  const name = `migr3-${Date.now()}-${counter++}`;
  const raw = await openRawV2(name);
  await raw.table('wardrobes').bulkPut(data.wardrobes);
  await raw.table('compartments').bulkPut(data.compartments);
  await raw.table('boxes').bulkPut(data.boxes);
  await raw.table('items').bulkPut(data.items);
  await raw.table('moveLogs').bulkPut(data.moveLogs ?? []);
  await raw.table('meta').bulkPut(data.meta ?? [{ key: 'seededAt', value: 1 }]);
  raw.close();
  return name;
}

const seedV2 = (now: number) => {
  const d = buildSeedData(now);
  return { ...d, items: buildSeedItems(now) };
};

/** Items as they were at schema v2, from the automatic pre-v3 backup. */
async function v2Items(db: ArmadioDB): Promise<Item[]> {
  return ((await db.backups.get(PRE_GARMENTS_BACKUP_ID))?.data.items ?? []) as Item[];
}

const sum = (list: readonly Pick<Item, 'quantity'>[]) => list.reduce((s, i) => s + i.quantity, 0);

/** Garments per box equal the item quantities per box. */
function expectSameCounts(items: readonly Item[], garments: readonly Garment[]) {
  const expected = new Map<string, number>();
  for (const i of items) expected.set(i.boxId, (expected.get(i.boxId) ?? 0) + i.quantity);
  for (const [k, v] of [...expected]) if (v === 0) expected.delete(k);
  expect(Object.fromEntries(countByBox(garments))).toEqual(Object.fromEntries(expected));
  expect(garments).toHaveLength(sum(items));
}

afterEach(async () => {
  for (const d of opened.splice(0)) await d.delete();
});

const pos = (b: Box | undefined) => (b ? formatPositionKey(positionOf(b)) : 'missing');

/** Invariants every migration must respect: no id changes, no photo or item lost. */
async function expectNothingLost(db: ArmadioDB, before: LegacySeedData) {
  const boxes = await db.boxes.toArray();
  const items = await v2Items(db);
  const garments = await db.garments.toArray();
  const ids = new Set(boxes.map((b) => b.id));
  for (const b of before.boxes) expect(ids.has(b.id), `box ${b.id}`).toBe(true);
  const itemIds = new Set(items.map((i) => i.id));
  for (const i of before.items) expect(itemIds.has(i.id), `item ${i.id}`).toBe(true);
  expect(sum(items)).toBe(sum(before.items));
  expectSameCounts(items, garments);
  for (const b of before.boxes.filter((x) => x.photoBlob)) {
    const now = boxes.find((x) => x.id === b.id);
    expect(now?.photoBlob, `photo ${b.id}`).toBeInstanceOf(NodeBlob);
    expect(now?.photoBlob?.size).toBe(b.photoBlob?.size);
  }
  const comps = await db.compartments.toArray();
  expect(findConflicts(boxes, comps)).toEqual([]);
  expect(items.every((i) => ids.has(i.boxId))).toBe(true);
  expect(garments.every((g) => g.homeBoxId !== null && ids.has(g.homeBoxId))).toBe(true);
}

describe('migrazione v1 → v2 (configurazione reale), poi v3', () => {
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

    // Items moved or split (as they were at v2, kept in the pre-v3 backup).
    const items = await v2Items(db);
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
    const seedItems = buildSeedItems(0);
    expect(items.map(itemShape).sort()).toEqual(seedItems.map(itemShape).sort());
    const garmentShape = (g: Garment) =>
      [
        g.homeBoxId,
        g.location.kind === 'box' ? g.location.boxId : '-',
        g.typeId,
        g.tags.join(),
      ].join('|');
    expect((await db.garments.toArray()).map(garmentShape).sort()).toEqual(
      seed.garments.map(garmentShape).sort(),
    );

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
    const fileBoxes = file.data.boxes as BackupBox[];
    expect(fileBoxes.find((b) => b.id === first?.id)?.photoBase64).toBe('AQIDBA==');
    const check = validateBackup(JSON.parse(JSON.stringify(file)));
    expect(check.ok).toBe(true);
    if (check.ok) {
      expect(check.counts.photos).toBe(1);
      expect(check.file.data.boxes.find((b) => b.id === 'PA7K')?.slot).toEqual({ row: 0, col: 0 });
      // Old items arrive as single garments.
      expect(check.counts.garments).toBe(sum(before.items));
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
    const items = new Map((await v2Items(db)).map((i) => [i.id, i]));
    expect(items.get('JE5H-1')?.quantity).toBe(4);
    const jeans2 = [...byId.values()].find((b) => b.name === 'Jeans 2');
    const split = [...items.values()].find((i) => i.boxId === jeans2!.id);
    expect(split).toMatchObject({ name: 'jeans', quantity: 3 });
    expect(items.get('u1')?.boxId).toBe('JE5H');
    // Same name, different case: it is also moved to the new box.
    const felpe = [...byId.values()].find((b) => b.name === 'Lavoro · felpe');
    expect(items.get('u2')?.boxId).toBe(felpe?.id);
    // As garments: "cinture" are accessories, "scarpe" no known type (Altro, name in the notes).
    expect(await db.garments.get('u1-1')).toMatchObject({ typeId: 'accessorio', incomplete: true });
    expect(await db.garments.get('u3-3')).toMatchObject({ typeId: 'altro', notes: 'scarpe' });
    expect(await db.garments.get('u2-1')).toMatchObject({
      typeId: 'felpa',
      tags: expect.arrayContaining(['lavoro', 'blu']),
      location: { kind: 'box', boxId: felpe?.id },
    });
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
    expect(await db.backups.get(PRE_GARMENTS_BACKUP_ID)).toBeUndefined();
    expect(await db.meta.get(LAYOUT_UPDATE_KEY)).toBeUndefined();
    expect(await seedIfNeeded(db, 1)).toBe(true);
    expect(await db.garments.count()).toBe(sum(buildSeedItems(0)));
    expect(await db.boxes.count()).toBe(12);
    expect(await db.compartments.count()).toBe(12);
    expect(await db.meta.get(LAYOUT_UPDATE_KEY)).toBeUndefined();
  });

  it('una seconda esecuzione non cambia nulla', async () => {
    const before = buildLegacySeedData(1000);
    const raw = await openRawV2(await makeV1(before));
    const t = Object.fromEntries(
      Object.keys(V2_STORES).map((k) => [k, raw.table(k)]),
    ) as unknown as MigrationTables;
    const run = (now: number) => raw.transaction('rw', Object.values(t), () => upgradeToV2(t, now));
    await run(1000);
    const snapshot = async () =>
      Object.fromEntries(
        await Promise.all(
          Object.keys(V2_STORES).map(async (k) => [k, await raw.table(k).toArray()]),
        ),
      );
    const first = await snapshot();
    expect((first.compartments as { id: string }[]).some((c) => c.id === 'D1')).toBe(true);
    await run(99_999);
    expect(await snapshot()).toEqual(first);
  });

  it('riaprire il database già migrato non ripete la migrazione', async () => {
    const name = await makeV1(buildLegacySeedData(1000));
    const db = await openV2(name);
    const boxes = await db.boxes.toArray();
    const garments = await db.garments.toArray();
    db.close();
    const again = await openV2(name);
    expect(await again.boxes.toArray()).toEqual(boxes);
    expect(await again.garments.toArray()).toEqual(garments);
    expect((await again.backups.get(PRE_UPDATE_BACKUP_ID))?.schemaVersion).toBe(1);
    expect((await again.backups.get(PRE_GARMENTS_BACKUP_ID))?.schemaVersion).toBe(2);
  });

  it('ripristino del backup pre-aggiornamento e nuova applicazione', async () => {
    const before = buildLegacySeedData(1000);
    const db = await openV2(
      await makeV1({ ...before, meta: [{ key: 'settings', value: { staleDays: 9 } }] }),
    );
    await db.garments.bulkDelete(['PA7K-1-1', 'PA7K-1-2']);
    await db.garmentMoves.put({ id: 'm1', garmentId: 'PA7K-1-3', action: 'withdraw', at: 1 });
    await restorePreUpdateBackup(db, 5000);
    expect(pos(await db.boxes.get('LA4X'))).toBe('VMEDIO:0');
    expect((await db.boxes.get('LA4X'))?.name).toBe('Lavoro A');
    const garments = await db.garments.toArray();
    expectSameCounts(before.items, garments);
    expect(garments.filter((g) => g.id.startsWith('PA7K-1-'))).toHaveLength(8);
    expect(await db.garmentMoves.count()).toBe(0);
    expect(await db.compartments.get('VMEDIO')).toMatchObject({ rows: 3, cols: 1, code: 'M' });
    expect(await db.compartments.get('D1')).toBeUndefined();
    expect(((await db.meta.get('settings'))?.value as { staleDays: number }).staleDays).toBe(9);
    const update = (await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta;
    expect(update).toMatchObject({ seen: true, restoredAt: 5000 });
    expect(await getPreUpdateBackup(db)).toBeDefined();

    const report = await reapplyRealLayout(db, 6000);
    expect(report?.moved).toHaveLength(9);
    expect(pos(await db.boxes.get('LA4X'))).toBe('D1:0');
    await expectNothingLost(db, before);
    const felpe = (await db.boxes.toArray()).find((b) => b.name === 'Lavoro · felpe');
    expect(countByBox(await db.garments.toArray()).get(felpe!.id)).toBe(8);
    expect(await reapplyRealLayout(db, 7000)).toBeNull();
    expect(((await db.meta.get(LAYOUT_UPDATE_KEY))?.value as LayoutUpdateMeta).seen).toBe(false);
  });
});

describe('migrazione v2 → v3 (inventario dei capi)', () => {
  it('dati di esempio: conteggi identici per box, id delle box invariati, backup creato', async () => {
    const v2 = seedV2(1000);
    const db = await openV2(await makeV2(v2));
    const garments = await db.garments.toArray();
    expectSameCounts(v2.items, garments);
    expect((await db.boxes.toArray()).map((b) => b.id).sort()).toEqual(
      v2.boxes.map((b) => b.id).sort(),
    );
    expect(garments.every((g) => g.incomplete && g.colorId === null && !g.fit && !g.brand)).toBe(
      true,
    );
    for (const g of garments) expect(g.location).toEqual({ kind: 'box', boxId: g.homeBoxId });

    const backup = await db.backups.get(PRE_GARMENTS_BACKUP_ID);
    expect(backup?.schemaVersion).toBe(2);
    expect(backup?.data.items).toHaveLength(v2.items.length);
    expect(backup?.data.boxes).toHaveLength(v2.boxes.length);

    // Types from the names.
    const typeIn = (boxId: string) =>
      [...new Set(garments.filter((g) => g.homeBoxId === boxId).map((g) => g.typeId))].sort();
    expect(typeIn('LA4X')).toEqual(['tshirt']);
    expect(garments.find((g) => g.homeBoxId === 'LA4X')?.tags).toEqual(['lavoro']);
    expect(typeIn('UF3P')).toEqual(['felpa']);
    expect(garments.find((g) => g.homeBoxId === 'UF3P')?.tags).toEqual(['uscita']);
    expect(typeIn('JE5H')).toEqual(['jeans']);
    expect(typeIn('CA3M')).toEqual(['maglia-calcio', 'pantaloncino-calcio']);
  });

  it('quantità 0 e quantità alte; nomi non riconosciuti in "Altro" con il nome nelle note', async () => {
    const v2 = seedV2(1000);
    const db = await openV2(
      await makeV2({
        ...v2,
        items: [
          ...v2.items,
          { id: 'z0', boxId: 'RI4Z', name: 'asciugamani', quantity: 0, tags: [], updatedAt: 1 },
          { id: 'hi', boxId: 'RI4Z', name: 'calzini', quantity: 250, tags: ['casa'], updatedAt: 1 },
          { id: 'xx', boxId: 'RI4Z', name: 'Cose varie', quantity: 2, tags: [], updatedAt: 1 },
        ],
      }),
    );
    expect(await db.garments.where('id').startsWith('z0-').count()).toBe(0);
    expect(await db.garments.where('id').startsWith('hi-').count()).toBe(250);
    expect(await db.garments.get('hi-250')).toMatchObject({ typeId: 'calze', tags: ['casa'] });
    expect(await db.garments.get('xx-1')).toMatchObject({ typeId: 'altro', notes: 'Cose varie' });
    expect(countByBox(await db.garments.toArray()).get('RI4Z')).toBe(252);
  });

  it('seconda esecuzione: nessun capo duplicato, backup invariato', async () => {
    const v2 = seedV2(1000);
    const name = await makeV2(v2);
    const withGarments = new Dexie(name);
    opened.push(withGarments);
    withGarments.version(2).stores(V2_STORES);
    withGarments.version(2.5).stores({ garments: 'id, location.boxId', garmentMoves: 'id' });
    await withGarments.open();
    const tables = {
      ...Object.fromEntries(Object.keys(V2_STORES).map((k) => [k, withGarments.table(k)])),
      garments: withGarments.table('garments'),
      garmentMoves: withGarments.table('garmentMoves'),
    } as unknown as Parameters<typeof upgradeToV3>[0];
    const run = (now: number) =>
      withGarments.transaction('rw', withGarments.tables, () => upgradeToV3(tables, now));
    await run(1000);
    const first = {
      garments: await withGarments.table('garments').toArray(),
      backups: await withGarments.table('backups').toArray(),
    };
    await run(2000);
    expect(await withGarments.table('garments').toArray()).toEqual(first.garments);
    expect(await withGarments.table('backups').toArray()).toEqual(first.backups);
    expect(first.garments).toHaveLength(sum(v2.items));
  });

  it('se i conti non tornano si ferma e lascia i dati invariati', async () => {
    const v2 = seedV2(1000);
    const name = await makeV2(v2);
    const db = new ArmadioDB(name);
    opened.push(db);
    // Sabotage: one garment ends up outside its box while it is written.
    db.garments.hook('creating', (_key, obj) => {
      if (obj.id === 'JE5H-1-1') obj.location = { kind: 'out' };
    });
    const error = await db.open().then(
      () => null,
      (e: unknown) => e,
    );
    expect(String(error)).toContain(GarmentMigrationError.name);
    expect(String(error)).toContain('JE5H');
    db.close();

    const raw = await openRawV2(name);
    expect(raw.verno).toBe(2);
    const byId = (a: Item, b: Item) => a.id.localeCompare(b.id);
    expect((await raw.table('items').toArray()).sort(byId)).toEqual([...v2.items].sort(byId));
    expect(await raw.table('backups').count()).toBe(0);
    expect(raw.tables.map((x) => x.name)).not.toContain('garments');
  });

  it('ripristino del backup pre-inventario: tornano le quantità come capi da completare', async () => {
    const v2 = seedV2(1000);
    const db = await openV2(await makeV2(v2));
    await db.garments.update('LA4X-1-1', { colorId: 'nero', incomplete: false });
    await db.garments.bulkDelete(['JE5H-1-1', 'JE5H-1-2']);
    await restoreStoredBackup(db, PRE_GARMENTS_BACKUP_ID, 5000);
    const garments = await db.garments.toArray();
    expectSameCounts(v2.items, garments);
    expect(await db.garments.get('LA4X-1-1')).toMatchObject({ colorId: null, incomplete: true });
    expect(await db.backups.get(PRE_GARMENTS_BACKUP_ID)).toBeDefined();
    await expect(restoreStoredBackup(db, PRE_UPDATE_BACKUP_ID)).rejects.toThrow();
  });
});
