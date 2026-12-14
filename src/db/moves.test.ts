import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmadioDB } from './schema';
import { seedIfNeeded } from './seed';
import { UndoConflictError, deleteBox } from './actions';
import {
  depositGarments,
  depositHere,
  putBackAll,
  hangGarments,
  laundryDone,
  sendToLaundry,
  setHomeBox,
  undoMoves,
  withdrawGarments,
} from './moves';
import { updateGarments, setGarmentPhoto } from './garments';
import { freshDb } from '../test/db';

let db: ArmadioDB;
beforeEach(async () => {
  db = await freshDb();
  await seedIfNeeded(db, 1);
});
afterEach(async () => {
  await db.delete();
});

const count = (boxId: string) => db.garments.where('location.boxId').equals(boxId).count();

describe('movimenti dei capi', () => {
  it('preleva, lava, bucato fatto, deposita: storico, posizioni e box aggiornate', async () => {
    const res = await withdrawGarments(db, ['CA3M-1-1', 'CA3M-1-2', 'nope'], 100);
    expect(res.before.map((g) => g.id)).toEqual(['CA3M-1-1', 'CA3M-1-2']);
    expect(await count('CA3M')).toBe(18);
    expect(await db.garments.get('CA3M-1-1')).toMatchObject({
      location: { kind: 'out' },
      lastMovedAt: 100,
    });
    expect((await db.boxes.get('CA3M'))?.updatedAt).toBe(100);
    // Already out: nothing to do.
    expect((await withdrawGarments(db, ['CA3M-1-1'])).before).toEqual([]);

    await sendToLaundry(db, ['CA3M-1-1'], 200);
    await hangGarments(db, ['CA3M-1-2'], 210);
    const washed = await laundryDone(db, 300);
    expect(washed.before.map((g) => g.id)).toEqual(['CA3M-1-1']);
    expect((await db.garments.get('CA3M-1-1'))?.location).toEqual({ kind: 'ready' });
    expect((await db.garments.get('CA3M-1-2'))?.location).toEqual({ kind: 'hanging' });

    await depositGarments(db, ['CA3M-1-1', 'CA3M-1-2'], 'NE9V', 400);
    expect(await count('NE9V')).toBe(6);
    expect((await db.boxes.get('NE9V'))?.updatedAt).toBe(400);
    const history = await db.garmentMoves.where('garmentId').equals('CA3M-1-1').sortBy('at');
    expect(history.map((m) => [m.action, m.fromBoxId, m.toBoxId])).toEqual([
      ['withdraw', 'CA3M', undefined],
      ['laundry', undefined, undefined],
      ['washed', undefined, undefined],
      ['deposit', undefined, 'NE9V'],
    ]);
    await expect(depositGarments(db, ['CA3M-1-1'], 'GONE')).rejects.toThrow();
    expect(await withdrawGarments(db, [])).toEqual({ before: [], moveIds: [] });
  });

  it('box di casa con storico', async () => {
    const res = await setHomeBox(db, ['CA3M-1-1', 'CA3M-1-2'], 'NE9V', 5);
    expect(res.before).toHaveLength(2);
    expect((await db.garments.get('CA3M-1-1'))?.homeBoxId).toBe('NE9V');
    expect((await db.garmentMoves.toArray())[0]).toMatchObject({
      action: 'relocate',
      fromBoxId: 'CA3M',
      toBoxId: 'NE9V',
    });
    expect((await setHomeBox(db, ['CA3M-1-1'], 'NE9V')).before).toEqual([]);
    await setHomeBox(db, ['CA3M-1-1'], null);
    expect((await db.garments.get('CA3M-1-1'))?.homeBoxId).toBeNull();
  });

  it('annulla riporta lo stato esatto e toglie lo storico', async () => {
    const original = await db.garments.bulkGet(['CA3M-1-1', 'CA3M-1-2']);
    const a = await withdrawGarments(db, ['CA3M-1-1', 'CA3M-1-2']);
    const b = await sendToLaundry(db, ['CA3M-1-1']);
    await undoMoves(db, [a, b]);
    expect(await db.garments.bulkGet(['CA3M-1-1', 'CA3M-1-2'])).toEqual(original);
    expect(await db.garmentMoves.count()).toBe(0);
  });

  it('annulla impossibile se la box non esiste più', async () => {
    const a = await withdrawGarments(db, ['PA7K-1-1']);
    await deleteBox(db, 'PA7K');
    await expect(undoMoves(db, [a])).rejects.toBeInstanceOf(UndoConflictError);
  });
});

describe('modifica dei capi', () => {
  it('attributi, testi vuoti tolti, tag normalizzati, «da completare» tolto col colore', async () => {
    await updateGarments(db, ['JE5H-1-1', 'JE5H-1-2'], { brand: ' Levi’s ', fit: 'slim' }, 9);
    expect(await db.garments.get('JE5H-1-1')).toMatchObject({
      brand: 'Levi’s',
      fit: 'slim',
      incomplete: true,
      updatedAt: 9,
    });
    await updateGarments(db, ['JE5H-1-1'], {
      colorId: 'blu',
      brand: '',
      fit: undefined,
      tags: [' Denim', 'denim', ''],
    });
    const g = await db.garments.get('JE5H-1-1');
    expect(g).toMatchObject({ colorId: 'blu', incomplete: false, tags: ['denim'] });
    expect(g).not.toHaveProperty('brand');
    expect(g).not.toHaveProperty('fit');
    await updateGarments(db, ['JE5H-1-2'], { incomplete: false });
    expect((await db.garments.get('JE5H-1-2'))?.incomplete).toBe(false);
  });

  it('foto di un capo', async () => {
    const blob = new Blob(['x']);
    await setGarmentPhoto(db, 'JE5H-1-1', blob, 3);
    expect((await db.garments.get('JE5H-1-1'))?.updatedAt).toBe(3);
    await setGarmentPhoto(db, 'JE5H-1-1', null);
    expect(await db.garments.get('JE5H-1-1')).not.toHaveProperty('photoBlob');
    await setGarmentPhoto(db, 'nope', blob);
  });
});

describe('depositHere e putBackAll', () => {
  it('deposits; homeless garments adopt the box; «Rendila la sua box» moves the home', async () => {
    await withdrawGarments(db, ['CA3M-1-1', 'CA3M-1-2', 'JE5H-1-1'], 1);
    await setHomeBox(db, ['CA3M-1-2'], null, 1);
    const here = await depositHere(db, ['CA3M-1-1', 'CA3M-1-2'], 'JE5H', false, 2);
    expect(await db.garments.get('CA3M-1-1')).toMatchObject({
      homeBoxId: 'CA3M',
      location: { kind: 'box', boxId: 'JE5H' },
    });
    expect((await db.garments.get('CA3M-1-2'))?.homeBoxId).toBe('JE5H');
    await undoMoves(db, here);
    expect(await db.garments.get('CA3M-1-2')).toMatchObject({
      homeBoxId: null,
      location: { kind: 'out' },
    });

    const adopt = await depositHere(db, ['CA3M-1-1'], 'JE5H', true, 3);
    expect((await db.garments.get('CA3M-1-1'))?.homeBoxId).toBe('JE5H');
    await undoMoves(db, adopt);
    expect(await db.garments.get('CA3M-1-1')).toMatchObject({
      homeBoxId: 'CA3M',
      location: { kind: 'out' },
    });
  });

  it('puts every clean garment back in its home box, per box; undo restores all', async () => {
    await withdrawGarments(db, ['CA3M-1-1', 'CA3M-1-2', 'JE5H-1-1', 'JE5H-1-2'], 1);
    await sendToLaundry(db, ['JE5H-1-2'], 1);
    await withdrawGarments(db, ['PA7K-1-1'], 1);
    await setHomeBox(db, ['PA7K-1-1'], null, 1);
    const res = await putBackAll(db, 2);
    const boxes = await db.boxes.bulkGet(res.perBox.map((b) => b.boxId));
    expect(res.perBox.map((b, i) => [boxes[i]?.label, b.count])).toEqual([
      ['A3·1', 2],
      ['D1·1', 1],
    ]);
    expect(await count('CA3M')).toBe(20);
    expect((await db.garments.get('JE5H-1-2'))?.location.kind).toBe('laundry');
    expect((await db.garments.get('PA7K-1-1'))?.location.kind).toBe('out');
    await undoMoves(db, res.results);
    expect(await count('CA3M')).toBe(18);
    expect((await db.garments.get('JE5H-1-1'))?.location.kind).toBe('out');
  });
});
