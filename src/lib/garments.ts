import type { Garment, GarmentLocation, Item } from '../db/types';
import {
  colorAdjective,
  DEFAULT_CATALOGS,
  FIT_NAME,
  OTHER_TYPE_ID,
  normalizeTerm,
  typeFromItemName,
  type Catalogs,
  type GarmentType,
} from './catalog';

/** Highest quantity converted from one old item (the old quick add allowed up to 999). */
export const MAX_ITEM_QUANTITY = 999;

/** Ids are deterministic, so converting the same item twice never duplicates garments. */
export const garmentIdFor = (itemId: string, n: number) => `${itemId}-${n}`;

/**
 * Converts old items ("maglie lavoro ×12") into single garments (12 T-shirt #lavoro):
 * type from the name, colour, fit and brand empty, `incomplete: true`, home and location in
 * the item's box. Unrecognised names become "Altro" with the original name in the notes.
 */
export function itemsToGarments(
  items: readonly Item[],
  now: number,
  types: readonly GarmentType[] = DEFAULT_CATALOGS.types,
): Garment[] {
  return items.flatMap((item) => {
    const n = Math.min(MAX_ITEM_QUANTITY, Math.max(0, Math.floor(item.quantity || 0)));
    const match = typeFromItemName(item.name, types);
    const tags = [...new Set([...match.tags, ...(item.tags ?? [])])];
    return Array.from({ length: n }, (_, i): Garment => ({
      id: garmentIdFor(item.id, i + 1),
      typeId: match.typeId,
      colorId: null,
      tags,
      ...(match.recognized ? {} : { notes: item.name }),
      homeBoxId: item.boxId,
      location: { kind: 'box', boxId: item.boxId },
      incomplete: true,
      createdAt: now,
      updatedAt: item.updatedAt ?? now,
    }));
  });
}

/** Number of garments per box (only those located in a box). */
export function countByBox(garments: readonly Pick<Garment, 'location'>[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const g of garments) {
    if (g.location.kind === 'box') out.set(g.location.boxId, (out.get(g.location.boxId) ?? 0) + 1);
  }
  return out;
}

/**
 * Boxes where the garments do not add up to the sum of the item quantities.
 * The migration stops (and changes nothing) if this is not empty.
 */
export function countMismatches(
  items: readonly Item[],
  garments: readonly Pick<Garment, 'location'>[],
): string[] {
  const expected = new Map<string, number>();
  for (const i of items) {
    const n = Math.min(MAX_ITEM_QUANTITY, Math.max(0, Math.floor(i.quantity || 0)));
    expected.set(i.boxId, (expected.get(i.boxId) ?? 0) + n);
  }
  const actual = countByBox(garments);
  const boxes = new Set([...expected.keys(), ...actual.keys()]);
  return [...boxes].filter((b) => (expected.get(b) ?? 0) !== (actual.get(b) ?? 0)).sort();
}

/**
 * Garments with the same type, colours, fit and brand are shown as one row "×N".
 * For "Altro" the notes count too: they say what the garment is ("cinture", "costumi").
 */
export function identityKey(
  g: Pick<Garment, 'typeId' | 'colorId' | 'color2Id' | 'fit' | 'brand' | 'notes'>,
): string {
  return [
    g.typeId,
    g.colorId ?? '',
    g.color2Id ?? '',
    g.fit ?? '',
    normalizeTerm(g.brand ?? ''),
    g.typeId === OTHER_TYPE_ID ? normalizeTerm(g.notes ?? '') : '',
  ].join('|');
}

export interface GarmentGroup {
  key: string;
  /** Garments of the group, oldest first. */
  garments: Garment[];
  /** First garment: its attributes describe the whole group. */
  sample: Garment;
}

/** Groups identical garments, keeping the order in which the groups first appear. */
export function groupGarments(
  garments: readonly Garment[],
  extraKey?: (g: Garment) => string,
): GarmentGroup[] {
  const map = new Map<string, Garment[]>();
  for (const g of garments) {
    const key = identityKey(g) + (extraKey ? `|${extraKey(g)}` : '');
    const list = map.get(key);
    if (list) list.push(g);
    else map.set(key, [g]);
  }
  return [...map].map(([key, list]) => {
    const sorted = [...list].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    return { key, garments: sorted, sample: sorted[0] as Garment };
  });
}

export function typeOf(
  g: Pick<Garment, 'typeId'>,
  catalogs: Catalogs = DEFAULT_CATALOGS,
): GarmentType {
  return (
    catalogs.types.find((x) => x.id === g.typeId) ??
    (catalogs.types.find((x) => x.id === OTHER_TYPE_ID) as GarmentType)
  );
}

/** Short description: "Felpa nera oversize Nike", "Jeans neri slim". */
export function describeGarment(
  g: Pick<Garment, 'typeId' | 'colorId' | 'fit' | 'brand'>,
  catalogs: Catalogs = DEFAULT_CATALOGS,
): string {
  const type = typeOf(g, catalogs);
  const parts = [type.name];
  const color = catalogs.colors.find((c) => c.id === g.colorId);
  if (color) parts.push(colorAdjective(color.name, type.form));
  if (g.fit) parts.push(FIT_NAME[g.fit].toLowerCase());
  if (g.brand) parts.push(g.brand);
  return parts.join(' ');
}

/**
 * Title of a garment in lists: the description, and for "Altro" what the notes say
 * ("Altro · cinture"), since the type alone tells nothing.
 */
export function garmentTitle(
  g: Pick<Garment, 'typeId' | 'colorId' | 'fit' | 'brand' | 'notes'>,
  catalogs: Catalogs = DEFAULT_CATALOGS,
): string {
  const base = describeGarment(g, catalogs);
  return g.typeId === OTHER_TYPE_ID && g.notes ? `${base} · ${g.notes}` : base;
}

export function sameLocation(a: GarmentLocation, b: GarmentLocation): boolean {
  return a.kind === b.kind && (a.kind !== 'box' || (b.kind === 'box' && a.boxId === b.boxId));
}

/** Box where a garment is now, if it is in one. */
export function boxIdOf(g: Pick<Garment, 'location'>): string | null {
  return g.location.kind === 'box' ? g.location.boxId : null;
}
