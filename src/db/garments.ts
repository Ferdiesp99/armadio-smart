import { useLiveQuery } from 'dexie-react-hooks';
import type { ArmadioDB } from './schema';
import { db as appDb } from './schema';
import type { Garment, GarmentLocation } from './types';
import { UndoConflictError } from './actions';
import { DEFAULT_CATALOGS, normalizeCatalogs, OTHER_TYPE_ID, type Catalogs } from '../lib/catalog';
import type { CsvGarmentRow } from '../lib/csv';
import { parseQuickGarment } from '../lib/garmentQuery';
import { identityKey } from '../lib/garments';
import { uid } from '../lib/id';

/** Meta key of the editable catalogs (types and colours). Absent = defaults. */
export const CATALOGS_KEY = 'catalogs';

/** Most garments created in one go. */
export const MAX_ADD = 99;

export async function getCatalogs(db: ArmadioDB): Promise<Catalogs> {
  return normalizeCatalogs((await db.meta.get(CATALOGS_KEY))?.value);
}

/** Live catalogs; defaults while loading. */
export function useCatalogs(): Catalogs {
  return useLiveQuery(() => getCatalogs(appDb), []) ?? DEFAULT_CATALOGS;
}

export async function saveCatalogs(db: ArmadioDB, catalogs: Catalogs): Promise<void> {
  await db.meta.put({ key: CATALOGS_KEY, value: normalizeCatalogs(catalogs) });
}

/** Attributes chosen when adding garments. */
export type GarmentAttrs = Pick<Garment, 'typeId' | 'colorId' | 'tags'> &
  Partial<Pick<Garment, 'color2Id' | 'fit' | 'brand' | 'size' | 'notes' | 'incomplete'>>;

/** Garments in a box change its contents: the box counts as checked now. */
async function touchBoxes(
  db: ArmadioDB,
  garments: readonly Pick<Garment, 'location'>[],
  now: number,
) {
  const ids = new Set(
    garments.flatMap((g) => (g.location.kind === 'box' ? [g.location.boxId] : [])),
  );
  for (const id of ids) await db.boxes.update(id, { updatedAt: now });
}

const clean = <T extends object>(o: T): T =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null),
  ) as T;

/**
 * Creates `count` identical garments. With a home box they are put in it,
 * unless another location is given.
 */
export async function addGarments(
  db: ArmadioDB,
  attrs: GarmentAttrs,
  count: number,
  where: { homeBoxId: string | null; location?: GarmentLocation },
  now = Date.now(),
): Promise<Garment[]> {
  const n = Math.min(MAX_ADD, Math.max(1, Math.floor(count)));
  const location: GarmentLocation =
    where.location ?? (where.homeBoxId ? { kind: 'box', boxId: where.homeBoxId } : { kind: 'out' });
  const { typeId, colorId, tags, incomplete = false, ...optional } = attrs;
  const created = Array.from({ length: n }, (): Garment => ({
    id: uid(),
    typeId,
    colorId: colorId ?? null,
    tags: [...new Set(tags.map((t) => t.toLowerCase()))],
    ...clean({ ...optional, brand: optional.brand?.trim(), size: optional.size?.trim() }),
    homeBoxId: where.homeBoxId,
    location,
    incomplete,
    createdAt: now,
    updatedAt: now,
  }));
  await db.transaction('rw', [db.garments, db.boxes], async () => {
    await db.garments.bulkAdd(created);
    await touchBoxes(db, created, now);
  });
  return created;
}

export type QuickAddResult = { kind: 'invalid' } | { kind: 'added'; garments: Garment[] };

/**
 * Quick add in a box from one text field ("felpa nera Nike ×3", "maglie #lavoro ×2").
 * Unknown types become "Altro" with the text in the notes; colour, fit and brand are read too.
 */
export async function quickAddGarments(
  db: ArmadioDB,
  boxId: string,
  text: string,
  now = Date.now(),
): Promise<QuickAddResult> {
  const catalogs = await getCatalogs(db);
  const q = parseQuickGarment(text, catalogs);
  if (!q) return { kind: 'invalid' };
  const attrs: GarmentAttrs = {
    typeId: q.typeId ?? OTHER_TYPE_ID,
    colorId: q.colorId,
    tags: q.tags,
    ...(q.fit ? { fit: q.fit } : {}),
    ...(q.brand ? { brand: q.brand } : {}),
    ...(q.typeId ? {} : { notes: q.text }),
  };
  const garments = await addGarments(db, attrs, q.quantity, { homeBoxId: boxId }, now);
  return { kind: 'added', garments };
}

/** One more garment identical to `id`, in the same place (the "+" of a group). */
export async function duplicateGarment(
  db: ArmadioDB,
  id: string,
  now = Date.now(),
): Promise<Garment> {
  return db.transaction('rw', [db.garments, db.boxes], async () => {
    const g = await db.garments.get(id);
    if (!g) throw new Error(`Capo inesistente: ${id}`);
    // A copy has no photo of its own and has never been moved.
    const copy: Garment = { ...g, id: uid(), createdAt: now, updatedAt: now };
    delete copy.photoBlob;
    delete copy.lastMovedAt;
    await db.garments.add(copy);
    await touchBoxes(db, [copy], now);
    return copy;
  });
}

/** Deletes garments; returns them as they were, for "Annulla". */
export async function deleteGarments(
  db: ArmadioDB,
  ids: readonly string[],
  now = Date.now(),
): Promise<Garment[]> {
  return db.transaction('rw', [db.garments, db.boxes], async () => {
    const found = (await db.garments.bulkGet([...ids])).filter((g): g is Garment => !!g);
    await db.garments.bulkDelete(found.map((g) => g.id));
    await touchBoxes(db, found, now);
    return found;
  });
}

/**
 * Undo: puts garments back exactly as they were and removes the ones created by the action.
 * Fails if a box they refer to no longer exists.
 */
export async function restoreGarments(
  db: ArmadioDB,
  snapshots: readonly Garment[],
  createdIds: readonly string[] = [],
  now = Date.now(),
): Promise<void> {
  await db.transaction('rw', [db.garments, db.boxes], async () => {
    const boxIds = new Set(
      snapshots.flatMap((g) => [
        ...(g.location.kind === 'box' ? [g.location.boxId] : []),
        ...(g.homeBoxId ? [g.homeBoxId] : []),
      ]),
    );
    for (const id of boxIds) if (!(await db.boxes.get(id))) throw new UndoConflictError();
    const removed = (await db.garments.bulkGet([...createdIds])).filter((g): g is Garment => !!g);
    await db.garments.bulkDelete([...createdIds]);
    await db.garments.bulkPut([...snapshots]);
    await touchBoxes(db, [...snapshots, ...removed], now);
  });
}

/** Attributes editable from the garment card. */
export type GarmentPatch = Partial<
  Pick<
    Garment,
    'typeId' | 'colorId' | 'color2Id' | 'fit' | 'brand' | 'size' | 'tags' | 'notes' | 'incomplete'
  >
>;

/**
 * Edits garments. Empty texts and `null` second colour / fit remove the attribute.
 * A garment "to complete" stops being so once it has a colour (or when told explicitly).
 */
export async function updateGarments(
  db: ArmadioDB,
  ids: readonly string[],
  patch: GarmentPatch,
  now = Date.now(),
): Promise<void> {
  await db.transaction('rw', db.garments, async () => {
    const found = (await db.garments.bulkGet([...ids])).filter((g): g is Garment => !!g);
    await db.garments.bulkPut(
      found.map((g) => {
        const next: Garment = { ...g, ...patch, updatedAt: now };
        for (const k of ['color2Id', 'fit', 'brand', 'size', 'notes'] as const) {
          const v = next[k];
          if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) delete next[k];
          else if (typeof v === 'string') (next as unknown as Record<string, string>)[k] = v.trim();
        }
        if (patch.tags)
          next.tags = [...new Set(patch.tags.map((t) => t.trim().toLowerCase()))].filter(Boolean);
        if (patch.incomplete === undefined && next.incomplete && next.colorId)
          next.incomplete = false;
        return next;
      }),
    );
  });
}

/** Photo of a garment (only that one: identical garments may look different). */
export async function setGarmentPhoto(
  db: ArmadioDB,
  id: string,
  photo: Blob | null,
  now = Date.now(),
): Promise<void> {
  const g = await db.garments.get(id);
  if (!g) return;
  const next: Garment = { ...g, updatedAt: now };
  if (photo) next.photoBlob = photo;
  else delete next.photoBlob;
  await db.garments.put(next);
}

/**
 * Undo for a burst of "+" and "−" on a group of a box: puts back exactly the garments the
 * group had (`before`) and removes the ones added since.
 */
export async function restoreGroup(
  db: ArmadioDB,
  boxId: string,
  key: string,
  before: readonly Garment[],
  now = Date.now(),
): Promise<void> {
  const current = await db.garments.where('location.boxId').equals(boxId).toArray();
  const keep = new Set(before.map((g) => g.id));
  const added = current.filter((g) => identityKey(g) === key && !keep.has(g.id)).map((g) => g.id);
  await restoreGarments(db, before, added, now);
}

/** Garments in a box, live. */
export function useGarmentsInBox(boxId: string): Garment[] | undefined {
  return useLiveQuery(
    () => appDb.garments.where('location.boxId').equals(boxId).toArray(),
    [boxId],
  );
}

/** All garments, live. */
export function useGarments(): Garment[] | undefined {
  return useLiveQuery(() => appDb.garments.toArray(), []);
}

/** Rows of a checked CSV: each becomes `quantity` identical garments, all in one transaction. */
export async function importGarmentRows(
  db: ArmadioDB,
  rows: readonly CsvGarmentRow[],
  now = Date.now(),
): Promise<Garment[]> {
  return db.transaction('rw', [db.garments, db.boxes], async () => {
    const out: Garment[] = [];
    for (const row of rows) {
      const attrs: GarmentAttrs & Partial<CsvGarmentRow> = {
        ...row,
        incomplete: row.colorId === null,
      };
      delete attrs.line;
      delete attrs.quantity;
      delete attrs.homeBoxId;
      out.push(...(await addGarments(db, attrs, row.quantity, { homeBoxId: row.homeBoxId }, now)));
    }
    return out;
  });
}
