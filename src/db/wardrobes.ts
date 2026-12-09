import { useLiveQuery } from 'dexie-react-hooks';
import type { ArmadioDB } from './schema';
import { db as appDb } from './schema';
import type { Wardrobe } from './types';
import { uniqueShortId } from '../lib/id';
import {
  compartmentsOf,
  resolveActiveWardrobe,
  sortWardrobes,
  withWardrobeNames,
} from '../lib/wardrobes';

export const ACTIVE_WARDROBE_KEY = 'activeWardrobeId';

export class WardrobeNotEmptyError extends Error {
  constructor() {
    super('Prima sposta fuori o elimina le box che contiene.');
    this.name = 'WardrobeNotEmptyError';
  }
}

export class LastWardrobeError extends Error {
  constructor() {
    super('Deve restare almeno un armadio.');
    this.name = 'LastWardrobeError';
  }
}

export async function setActiveWardrobe(db: ArmadioDB, id: string): Promise<void> {
  await db.meta.put({ key: ACTIVE_WARDROBE_KEY, value: id });
}

/** Creates a wardrobe (without compartments) and makes it the active one. */
export async function createWardrobe(
  db: ArmadioDB,
  name: string,
  now = Date.now(),
): Promise<Wardrobe> {
  return db.transaction('rw', [db.wardrobes, db.meta], async () => {
    const all = await db.wardrobes.toArray();
    const w: Wardrobe = {
      id: `W${uniqueShortId(new Set(all.map((x) => x.id.slice(1))))}`,
      name: name.trim(),
      createdAt: now,
    };
    await db.wardrobes.add(w);
    await setActiveWardrobe(db, w.id);
    return w;
  });
}

export async function renameWardrobe(db: ArmadioDB, id: string, name: string): Promise<void> {
  await db.wardrobes.update(id, { name: name.trim() });
}

/**
 * Deletes a wardrobe and its (empty) compartments. Refuses if a box is still inside
 * or if it is the last wardrobe.
 */
export async function deleteWardrobe(db: ArmadioDB, id: string): Promise<void> {
  await db.transaction('rw', [db.wardrobes, db.compartments, db.boxes, db.meta], async () => {
    if ((await db.wardrobes.count()) <= 1) throw new LastWardrobeError();
    const comps = await db.compartments.where('wardrobeId').equals(id).toArray();
    const ids = comps.map((c) => c.id);
    if (ids.length > 0 && (await db.boxes.where('compartmentId').anyOf(ids).count()) > 0) {
      throw new WardrobeNotEmptyError();
    }
    await db.compartments.bulkDelete(ids);
    await db.wardrobes.delete(id);
    const active = await db.meta.get(ACTIVE_WARDROBE_KEY);
    if (active?.value === id) await db.meta.delete(ACTIVE_WARDROBE_KEY);
  });
}

export interface WardrobeState {
  wardrobes: Wardrobe[];
  active: Wardrobe | undefined;
}

export async function getWardrobeState(db: ArmadioDB): Promise<WardrobeState> {
  const [wardrobes, active] = await Promise.all([
    db.wardrobes.toArray(),
    db.meta.get(ACTIVE_WARDROBE_KEY),
  ]);
  return {
    wardrobes: sortWardrobes(wardrobes),
    active: resolveActiveWardrobe(wardrobes, active?.value as string | undefined),
  };
}

export function useWardrobes(): WardrobeState | undefined {
  return useLiveQuery(() => getWardrobeState(appDb), []);
}

/** The active wardrobe and its compartments (top to bottom). */
export function useActiveWardrobe() {
  return useLiveQuery(async () => {
    const [state, compartments] = await Promise.all([
      getWardrobeState(appDb),
      appDb.compartments.toArray(),
    ]);
    return { ...state, compartments: compartmentsOf(compartments, state.active?.id) };
  }, []);
}

/** All compartments, named with their wardrobe when there is more than one (for display). */
export function useDisplayCompartments() {
  return useLiveQuery(async () => {
    const [wardrobes, compartments] = await Promise.all([
      appDb.wardrobes.toArray(),
      appDb.compartments.orderBy('order').toArray(),
    ]);
    return withWardrobeNames(compartments, wardrobes);
  }, []);
}
