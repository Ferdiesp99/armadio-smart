import { useLiveQuery } from 'dexie-react-hooks';
import type { ArmadioDB } from './schema';
import { db as appDb } from './schema';
import type { Garment, GarmentAction, GarmentLocation, GarmentMove } from './types';
import { UndoConflictError } from './actions';
import { boxIdOf } from '../lib/garments';
import { uid } from '../lib/id';

/** What a move changed, to undo it exactly. */
export interface MoveResult {
  /** The garments as they were before. */
  before: Garment[];
  /** The history records written. */
  moveIds: string[];
}

const EMPTY: MoveResult = { before: [], moveIds: [] };

async function touch(db: ArmadioDB, boxIds: Iterable<string | null | undefined>, now: number) {
  for (const id of new Set(boxIds)) if (id) await db.boxes.update(id, { updatedAt: now });
}

const tables = (db: ArmadioDB) => [db.garments, db.garmentMoves, db.boxes];

/**
 * Moves garments to a new place and writes one history record per garment.
 * Garments already there are left alone. Boxes whose contents change count as checked.
 */
async function moveTo(
  db: ArmadioDB,
  ids: readonly string[],
  action: Exclude<GarmentAction, 'relocate'>,
  to: GarmentLocation,
  now: number,
  only?: (g: Garment) => boolean,
): Promise<MoveResult> {
  if (ids.length === 0) return EMPTY;
  return db.transaction('rw', tables(db), async () => {
    if (to.kind === 'box' && !(await db.boxes.get(to.boxId))) {
      throw new Error(`Box inesistente: ${to.boxId}`);
    }
    const found = (await db.garments.bulkGet([...ids])).filter(
      (g): g is Garment =>
        !!g &&
        !(g.location.kind === to.kind && boxIdOf(g) === (to.kind === 'box' ? to.boxId : null)) &&
        (!only || only(g)),
    );
    const moves: GarmentMove[] = found.map((g) => ({
      id: uid(),
      garmentId: g.id,
      action,
      ...(boxIdOf(g) ? { fromBoxId: boxIdOf(g) as string } : {}),
      ...(to.kind === 'box' ? { toBoxId: to.boxId } : {}),
      at: now,
    }));
    await db.garments.bulkPut(
      found.map((g) => ({ ...g, location: to, lastMovedAt: now, updatedAt: now })),
    );
    await db.garmentMoves.bulkAdd(moves);
    await touch(db, [...found.map(boxIdOf), to.kind === 'box' ? to.boxId : null], now);
    return { before: found, moveIds: moves.map((m) => m.id) };
  });
}

/** Takes garments out (Preleva). */
export const withdrawGarments = (db: ArmadioDB, ids: readonly string[], now = Date.now()) =>
  moveTo(db, ids, 'withdraw', { kind: 'out' }, now);

/** Puts garments in a box (Deposita). */
export const depositGarments = (
  db: ArmadioDB,
  ids: readonly string[],
  boxId: string,
  now = Date.now(),
) => moveTo(db, ids, 'deposit', { kind: 'box', boxId }, now);

/** Garments to wash (Da lavare). */
export const sendToLaundry = (db: ArmadioDB, ids: readonly string[], now = Date.now()) =>
  moveTo(db, ids, 'laundry', { kind: 'laundry' }, now);

/** Hung up (Appendi). */
export const hangGarments = (db: ArmadioDB, ids: readonly string[], now = Date.now()) =>
  moveTo(db, ids, 'hang', { kind: 'hanging' }, now);

/** "Ho fatto il bucato": everything to wash becomes ready to put away. */
export async function laundryDone(db: ArmadioDB, now = Date.now()): Promise<MoveResult> {
  const ids = (await db.garments
    .where('location.kind')
    .equals('laundry')
    .primaryKeys()) as string[];
  return moveTo(db, ids, 'washed', { kind: 'ready' }, now);
}

/** "Rendila la sua box": the box becomes the home of these garments. */
export async function setHomeBox(
  db: ArmadioDB,
  ids: readonly string[],
  boxId: string | null,
  now = Date.now(),
): Promise<MoveResult> {
  return db.transaction('rw', tables(db), async () => {
    const found = (await db.garments.bulkGet([...ids])).filter(
      (g): g is Garment => !!g && g.homeBoxId !== boxId,
    );
    const moves: GarmentMove[] = found.map((g) => ({
      id: uid(),
      garmentId: g.id,
      action: 'relocate',
      ...(g.homeBoxId ? { fromBoxId: g.homeBoxId } : {}),
      ...(boxId ? { toBoxId: boxId } : {}),
      at: now,
    }));
    await db.garments.bulkPut(found.map((g) => ({ ...g, homeBoxId: boxId, updatedAt: now })));
    await db.garmentMoves.bulkAdd(moves);
    return { before: found, moveIds: moves.map((m) => m.id) };
  });
}

/**
 * "Annulla": puts the garments back exactly as they were and removes the history records.
 * Fails with `UndoConflictError` if a box they were in no longer exists.
 */
export async function undoMoves(
  db: ArmadioDB,
  results: readonly MoveResult[],
  now = Date.now(),
): Promise<void> {
  await db.transaction('rw', tables(db), async () => {
    // Later moves are undone first, so the earliest state wins.
    const before = new Map<string, Garment>();
    for (const r of [...results].reverse()) for (const g of r.before) before.set(g.id, g);
    const snapshots = [...before.values()];
    for (const id of new Set(snapshots.flatMap((g) => [boxIdOf(g), g.homeBoxId]))) {
      if (id && !(await db.boxes.get(id))) throw new UndoConflictError();
    }
    const current = (await db.garments.bulkGet(snapshots.map((g) => g.id))).filter(
      (g): g is Garment => !!g,
    );
    await db.garments.bulkPut(snapshots);
    await db.garmentMoves.bulkDelete(results.flatMap((r) => r.moveIds));
    await touch(db, [...snapshots, ...current].map(boxIdOf), now);
  });
}

/** History of a garment, newest first. */
export function useGarmentHistory(garmentId: string): GarmentMove[] | undefined {
  return useLiveQuery(
    async () =>
      (await appDb.garmentMoves.where('garmentId').equals(garmentId).sortBy('at')).reverse(),
    [garmentId],
  );
}

/**
 * Deposits in `boxId`. Garments without a home box get this one; with `makeHome` ("Rendila la
 * sua box") so do the garments that usually live elsewhere. Returns every step, for "Annulla".
 */
export async function depositHere(
  db: ArmadioDB,
  ids: readonly string[],
  boxId: string,
  makeHome = false,
  now = Date.now(),
): Promise<MoveResult[]> {
  return db.transaction('rw', tables(db), async () => {
    const found = (await db.garments.bulkGet([...ids])).filter((g): g is Garment => !!g);
    const adopt = found.filter((g) => g.homeBoxId === null || (makeHome && g.homeBoxId !== boxId));
    const home = await setHomeBox(
      db,
      adopt.map((g) => g.id),
      boxId,
      now,
    );
    const moved = await depositGarments(db, ids, boxId, now);
    return [home, moved];
  });
}

export interface PutBackResult {
  results: MoveResult[];
  /** Garments put back, per box, in the order of the boxes' labels. */
  perBox: { boxId: string; count: number }[];
}

/**
 * "Rimetti a posto": every garment out or ready to put away goes back to its home box.
 * Garments to wash, hung up or without a home box stay where they are.
 */
export async function putBackAll(db: ArmadioDB, now = Date.now()): Promise<PutBackResult> {
  return db.transaction('rw', tables(db), async () => {
    const boxes = await db.boxes.toArray();
    const exists = new Set(boxes.map((b) => b.id));
    const waiting = (
      await db.garments.where('location.kind').anyOf('out', 'ready').toArray()
    ).filter((g) => g.homeBoxId && exists.has(g.homeBoxId));
    const byBox = new Map<string, string[]>();
    for (const g of waiting) {
      const id = g.homeBoxId as string;
      byBox.set(id, [...(byBox.get(id) ?? []), g.id]);
    }
    const label = (id: string) => boxes.find((b) => b.id === id)?.label ?? id;
    const order = [...byBox.keys()].sort((a, b) =>
      label(a).localeCompare(label(b), 'it', { numeric: true }),
    );
    const results: MoveResult[] = [];
    for (const boxId of order)
      results.push(await depositGarments(db, byBox.get(boxId) ?? [], boxId, now));
    return {
      results,
      perBox: order.map((boxId) => ({ boxId, count: byBox.get(boxId)?.length ?? 0 })),
    };
  });
}
