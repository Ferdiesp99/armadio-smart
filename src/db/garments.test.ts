import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import {
  CATALOGS_KEY,
  MAX_ADD,
  addGarments,
  deleteGarments,
  duplicateGarment,
  getCatalogs,
  importGarmentRows,
  quickAddGarments,
  restoreGroup,
  saveCatalogs,
} from './garments';
import { identityKey } from '../lib/garments';
import { DEFAULT_CATALOGS } from '../lib/catalog';
import { freshDb } from '../test/db';

let db: ArmadioDB;
beforeEach(async () => {
  db = await freshDb();
  await seedIfNeeded(db, 1);
});
afterEach(async () => {
  await db.delete();
});

describe('cataloghi', () => {
  it('predefiniti finché non si salvano', async () => {
    expect(await getCatalogs(db)).toEqual(DEFAULT_CATALOGS);
    await saveCatalogs(db, { ...DEFAULT_CATALOGS, colors: DEFAULT_CATALOGS.colors.slice(0, 2) });
    expect((await getCatalogs(db)).colors).toHaveLength(2);
    expect(await db.meta.get(CATALOGS_KEY)).toBeDefined();
  });
});

describe('aggiunta di capi', () => {
  it('crea N capi uguali nella box di casa e aggiorna la box', async () => {
    const out = await addGarments(
      db,
      { typeId: 'tshirt', colorId: 'nero', tags: ['Sport', 'sport'], brand: ' Nike ', size: '' },
      5,
      { homeBoxId: 'RI4Z' },
      50,
    );
    expect(out).toHaveLength(5);
    expect(out[0]).toMatchObject({
      typeId: 'tshirt',
      colorId: 'nero',
      brand: 'Nike',
      tags: ['sport'],
      homeBoxId: 'RI4Z',
      location: { kind: 'box', boxId: 'RI4Z' },
      incomplete: false,
    });
    expect(out[0]).not.toHaveProperty('size');
    expect((await db.boxes.get('RI4Z'))?.updatedAt).toBe(50);
    const outside = await addGarments(db, { typeId: 'felpa', colorId: null, tags: [] }, 500, {
      homeBoxId: null,
    });
    expect(outside).toHaveLength(MAX_ADD);
    expect(outside[0]?.location).toEqual({ kind: 'out' });
  });

  it('aggiunta rapida da testo', async () => {
    const r = await quickAddGarments(db, 'RI4Z', '3 felpe grigie oversize Adidas #casa');
    expect(r.kind).toBe('added');
    if (r.kind !== 'added') return;
    expect(r.garments).toHaveLength(3);
    expect(r.garments[0]).toMatchObject({
      typeId: 'felpa',
      colorId: 'grigio-chiaro',
      fit: 'oversize',
      brand: 'Adidas',
      tags: ['casa'],
    });
    const other = await quickAddGarments(db, 'RI4Z', 'ombrello');
    expect(other.kind === 'added' && other.garments[0]).toMatchObject({
      typeId: 'altro',
      notes: 'ombrello',
    });
    expect(await quickAddGarments(db, 'RI4Z', ' ')).toEqual({ kind: 'invalid' });
  });
});

describe('+ e − su un gruppo', () => {
  it('duplica, elimina e annulla tutta la raffica', async () => {
    const before = await db.garments.where('location.boxId').equals('JE5H').toArray();
    const key = identityKey(before[0]!);
    const copy = await duplicateGarment(db, before[0]!.id, 70);
    expect(copy).toMatchObject({ typeId: 'jeans', createdAt: 70, incomplete: true });
    await duplicateGarment(db, before[0]!.id);
    await deleteGarments(db, [before[1]!.id]);
    expect(await db.garments.where('location.boxId').equals('JE5H').count()).toBe(6);
    await restoreGroup(db, 'JE5H', key, before);
    const after = await db.garments.where('location.boxId').equals('JE5H').toArray();
    expect(after.sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [...before].sort((a, b) => a.id.localeCompare(b.id)),
    );
    await expect(duplicateGarment(db, 'nope')).rejects.toThrow();
  });
});

describe('importGarmentRows', () => {
  it('creates each row × quantity; rows without a colour are to complete', async () => {
    const created = await importGarmentRows(
      db,
      [
        {
          line: 2,
          typeId: 'tshirt',
          colorId: 'nero',
          brand: 'Nike',
          tags: [],
          homeBoxId: 'JE5H',
          quantity: 3,
        },
        { line: 3, typeId: 'felpa', colorId: null, tags: ['uscita'], homeBoxId: null, quantity: 1 },
      ],
      5,
    );
    expect(created).toHaveLength(4);
    expect(created[0]).toMatchObject({
      typeId: 'tshirt',
      brand: 'Nike',
      homeBoxId: 'JE5H',
      location: { kind: 'box', boxId: 'JE5H' },
      incomplete: false,
      createdAt: 5,
    });
    expect(created[0]).not.toHaveProperty('line');
    expect(created[0]).not.toHaveProperty('quantity');
    expect(created[3]).toMatchObject({
      location: { kind: 'out' },
      incomplete: true,
      tags: ['uscita'],
    });
  });
});
