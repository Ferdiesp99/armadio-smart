import type { ArmadioDB } from './schema';
import type { Box, Item, Position } from './types';
import { formatPositionKey, planMove, type MovePlan } from '../lib/positions';
import { uid, uniqueShortId } from '../lib/id';
import { MAX_QUANTITY, normalizeName, parseItemInput } from '../lib/parseItem';

/**
 * Moves a box to a position, atomically. If the target is occupied the two boxes are swapped.
 * Every box that changes position gets a MoveLog entry. Moving does not touch `updatedAt`:
 * that tracks when the contents were last verified.
 */
export async function moveBox(
  db: ArmadioDB,
  boxId: string,
  target: Position,
  now = Date.now(),
): Promise<MovePlan> {
  return db.transaction('rw', [db.boxes, db.compartments, db.moveLogs], async () => {
    const [boxes, compartments] = await Promise.all([
      db.boxes.toArray(),
      db.compartments.toArray(),
    ]);
    const plan = planMove(boxId, target, boxes, compartments);
    if (plan.kind === 'noop') return plan;
    for (const m of plan.moves) {
      await db.boxes.update(m.boxId, {
        compartmentId: m.to.compartmentId,
        slotIndex: m.to.slotIndex,
      });
      await db.moveLogs.add({
        id: uid(),
        boxId: m.boxId,
        from: formatPositionKey(m.from),
        to: formatPositionKey(m.to),
        at: now,
      });
    }
    return plan;
  });
}

// ---------------------------------------------------------------------------
// Items and box contents. Every change to the contents counts as a check of the box,
// so it refreshes `box.updatedAt`.

async function touchBox(db: ArmadioDB, boxId: string, now: number): Promise<void> {
  await db.boxes.update(boxId, { updatedAt: now });
}

/** +1 / −1 on an item; the quantity never goes below 0. Returns the new quantity. */
export async function changeQuantity(
  db: ArmadioDB,
  itemId: string,
  delta: number,
  now = Date.now(),
): Promise<number> {
  return db.transaction('rw', [db.items, db.boxes], async () => {
    const item = await db.items.get(itemId);
    if (!item) throw new Error(`Capo inesistente: ${itemId}`);
    const quantity = Math.min(MAX_QUANTITY, Math.max(0, item.quantity + delta));
    await db.items.update(itemId, { quantity, updatedAt: now });
    await touchBox(db, item.boxId, now);
    return quantity;
  });
}

export async function setQuantity(
  db: ArmadioDB,
  itemId: string,
  quantity: number,
  now = Date.now(),
): Promise<void> {
  const item = await db.items.get(itemId);
  if (!item) return;
  await changeQuantity(db, itemId, quantity - item.quantity, now);
}

export type QuickAddResult =
  { kind: 'invalid' } | { kind: 'added'; item: Item } | { kind: 'incremented'; item: Item };

/**
 * Quick add from a single text field ("maglie ×3"). If an item with the same
 * (normalized) name already exists in the box, its quantity is increased instead.
 */
export async function quickAddItem(
  db: ArmadioDB,
  boxId: string,
  text: string,
  now = Date.now(),
): Promise<QuickAddResult> {
  const parsed = parseItemInput(text);
  if (!parsed) return { kind: 'invalid' };
  return db.transaction('rw', [db.items, db.boxes], async () => {
    const existing = (await db.items.where('boxId').equals(boxId).toArray()).find(
      (i) => normalizeName(i.name) === normalizeName(parsed.name),
    );
    await touchBox(db, boxId, now);
    if (existing) {
      const item: Item = {
        ...existing,
        quantity: Math.min(MAX_QUANTITY, existing.quantity + parsed.quantity),
        tags: [...new Set([...existing.tags, ...parsed.tags])],
        updatedAt: now,
      };
      await db.items.put(item);
      return { kind: 'incremented', item };
    }
    const item: Item = { id: uid(), boxId, ...parsed, updatedAt: now };
    await db.items.add(item);
    return { kind: 'added', item };
  });
}

export async function updateItem(
  db: ArmadioDB,
  itemId: string,
  patch: Partial<Pick<Item, 'name' | 'quantity' | 'tags'>>,
  now = Date.now(),
): Promise<void> {
  await db.transaction('rw', [db.items, db.boxes], async () => {
    const item = await db.items.get(itemId);
    if (!item) return;
    await db.items.update(itemId, { ...patch, updatedAt: now });
    await touchBox(db, item.boxId, now);
  });
}

export async function deleteItem(db: ArmadioDB, itemId: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', [db.items, db.boxes], async () => {
    const item = await db.items.get(itemId);
    if (!item) return;
    await db.items.delete(itemId);
    await touchBox(db, item.boxId, now);
  });
}

// ---------------------------------------------------------------------------
// Boxes

export type BoxPatch = Partial<
  Pick<Box, 'name' | 'label' | 'frequency' | 'season' | 'color' | 'notes'>
>;

/** Edits box properties. Does not count as a content check. */
export async function updateBox(db: ArmadioDB, boxId: string, patch: BoxPatch): Promise<void> {
  await db.boxes.update(boxId, patch);
}

export async function markVerified(db: ArmadioDB, boxId: string, now = Date.now()): Promise<void> {
  await touchBox(db, boxId, now);
}

export async function setBoxPhoto(
  db: ArmadioDB,
  boxId: string,
  photo: Blob,
  now = Date.now(),
): Promise<void> {
  await db.boxes.update(boxId, { photoBlob: photo, photoUpdatedAt: now, updatedAt: now });
}

const BOX_COLORS = [
  '#e11d48',
  '#16a34a',
  '#0ea5e9',
  '#2563eb',
  '#7c3aed',
  '#b45309',
  '#db2777',
  '#0f766e',
  '#64748b',
];

/** Creates a new box outside the wardrobe, with a fresh unique id. */
export async function createBox(
  db: ArmadioDB,
  input: { name: string; label: string },
  now = Date.now(),
): Promise<Box> {
  return db.transaction('rw', [db.boxes], async () => {
    const all = await db.boxes.toArray();
    const box: Box = {
      id: uniqueShortId(new Set(all.map((b) => b.id))),
      label: input.label.trim().toUpperCase(),
      name: input.name.trim(),
      compartmentId: null,
      slotIndex: null,
      frequency: 'weekly',
      season: 'all',
      color: BOX_COLORS[all.length % BOX_COLORS.length] as string,
      updatedAt: now,
    };
    await db.boxes.add(box);
    return box;
  });
}

/** Deletes a box with its items and move history. */
export async function deleteBox(db: ArmadioDB, boxId: string): Promise<void> {
  await db.transaction('rw', [db.boxes, db.items, db.moveLogs], async () => {
    await db.items.where('boxId').equals(boxId).delete();
    await db.moveLogs.where('boxId').equals(boxId).delete();
    await db.boxes.delete(boxId);
  });
}

/** Suggests the next free label, e.g. "N1", "N2"… */
export function nextLabel(existing: readonly string[], prefix = 'N'): string {
  const taken = new Set(existing.map((l) => l.toUpperCase()));
  for (let i = 1; ; i++) if (!taken.has(`${prefix}${i}`)) return `${prefix}${i}`;
}
