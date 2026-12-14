import type { Box, Compartment, Fit, Garment, GarmentLocation, GarmentMove } from '../db/types';
import { DEFAULT_CATALOGS, normalizeTerm, type Catalogs } from './catalog';
import { parseGarmentQuery } from './garmentQuery';
import { garmentTitle, groupGarments, typeOf, type GarmentGroup } from './garments';
import { slotName } from './positions';
import { daysBetween } from './time';

export type LocationKind = GarmentLocation['kind'];

/** Order and Italian names of the positions, as filter chips. */
export const LOCATION_KINDS: readonly LocationKind[] = [
  'box',
  'out',
  'laundry',
  'ready',
  'hanging',
];
export const LOCATION_NAME: Record<LocationKind, string> = {
  box: 'Nelle box',
  out: 'Fuori',
  laundry: 'Da lavare',
  ready: 'Pronti da riporre',
  hanging: 'Appesi',
};

/** Chip filters: values of one dimension are alternatives (OR), dimensions combine (AND). */
export interface InventoryFilters {
  typeIds: string[];
  colorIds: string[];
  fits: Fit[];
  /** Brands as written; compared without case and accents. */
  brands: string[];
  locations: LocationKind[];
  boxIds: string[];
  /** Only garments still to complete. */
  incomplete: boolean;
  /** Natural-language search: "felpa nera oversize". */
  query: string;
}

export const NO_FILTERS: InventoryFilters = {
  typeIds: [],
  colorIds: [],
  fits: [],
  brands: [],
  locations: [],
  boxIds: [],
  incomplete: false,
  query: '',
};

export type Dimension = 'typeIds' | 'colorIds' | 'fits' | 'brands' | 'locations' | 'boxIds';

/** Value of a garment for a filter dimension (several for colours: main and second). */
function valuesOf(g: Garment, dim: Dimension): string[] {
  switch (dim) {
    case 'typeIds':
      return [g.typeId];
    case 'colorIds':
      return [g.colorId, g.color2Id].filter((x): x is string => !!x);
    case 'fits':
      return g.fit ? [g.fit] : [];
    case 'brands':
      return g.brand ? [normalizeTerm(g.brand)] : [];
    case 'locations':
      return [g.location.kind];
    case 'boxIds':
      return g.location.kind === 'box' ? [g.location.boxId] : [];
  }
}

const DIMENSIONS: readonly Dimension[] = [
  'typeIds',
  'colorIds',
  'fits',
  'brands',
  'locations',
  'boxIds',
];

/** A predicate for the natural-language part of the filters. */
export function queryMatcher(query: string, catalogs: Catalogs = DEFAULT_CATALOGS) {
  const q = parseGarmentQuery(query, catalogs);
  return (g: Garment): boolean => {
    if (q.typeIds.length > 0 && !q.typeIds.includes(g.typeId)) return false;
    if (q.colorIds.length > 0 && !q.colorIds.some((c) => c === g.colorId || c === g.color2Id)) {
      return false;
    }
    if (q.fits.length > 0 && (!g.fit || !q.fits.includes(g.fit))) return false;
    if (q.tags.length > 0 && !q.tags.every((t) => g.tags.includes(t))) return false;
    if (q.rest.length === 0) return true;
    // Words outside the catalogs: looked up in brand, notes, tags, size (prefixes too).
    const text = normalizeTerm(
      [g.brand, g.notes, g.size, ...g.tags, g.typeId === 'altro' ? '' : typeOf(g, catalogs).name]
        .filter(Boolean)
        .join(' '),
    );
    const words = text.split(' ');
    return q.rest.every((r) => words.some((w) => w.startsWith(r)) || text.includes(r));
  };
}

function matches(
  g: Garment,
  f: InventoryFilters,
  query: (g: Garment) => boolean,
  skip?: Dimension,
): boolean {
  for (const dim of DIMENSIONS) {
    if (dim === skip) continue;
    const wanted = dim === 'brands' ? f.brands.map(normalizeTerm) : f[dim];
    if (wanted.length === 0) continue;
    const have = valuesOf(g, dim);
    if (!have.some((v) => (wanted as string[]).includes(v))) return false;
  }
  if (f.incomplete && !g.incomplete) return false;
  return query(g);
}

/** Garments matching every filter. */
export function filterGarments(
  garments: readonly Garment[],
  f: InventoryFilters,
  catalogs: Catalogs = DEFAULT_CATALOGS,
): Garment[] {
  const query = queryMatcher(f.query, catalogs);
  return garments.filter((g) => matches(g, f, query));
}

/**
 * Live counts of a chip row: for each value, how many garments would match if that value
 * were chosen, keeping all the other filters (the dimension's own choice is ignored).
 */
export function facetCounts(
  garments: readonly Garment[],
  f: InventoryFilters,
  dim: Dimension,
  catalogs: Catalogs = DEFAULT_CATALOGS,
): Map<string, number> {
  const query = queryMatcher(f.query, catalogs);
  const out = new Map<string, number>();
  for (const g of garments) {
    if (!matches(g, f, query, dim)) continue;
    for (const v of new Set(valuesOf(g, dim))) out.set(v, (out.get(v) ?? 0) + 1);
  }
  return out;
}

/** Garments to complete among those matching the other filters. */
export function incompleteCount(
  garments: readonly Garment[],
  f: InventoryFilters,
  catalogs: Catalogs = DEFAULT_CATALOGS,
): number {
  return filterGarments(garments, { ...f, incomplete: true }, catalogs).length;
}

/** Brands already used, most common first, as first written: for chips and autocomplete. */
export function knownBrands(garments: readonly Pick<Garment, 'brand'>[]): string[] {
  const seen = new Map<string, { name: string; n: number }>();
  for (const g of garments) {
    const b = g.brand?.trim();
    if (!b) continue;
    const key = normalizeTerm(b);
    const cur = seen.get(key);
    if (cur) cur.n++;
    else seen.set(key, { name: b, n: 1 });
  }
  return [...seen.values()]
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'it'))
    .map((x) => x.name);
}

export interface InventorySummary {
  total: number;
  inBoxes: number;
  out: number;
  laundry: number;
  ready: number;
  hanging: number;
}

export function summarize(garments: readonly Pick<Garment, 'location'>[]): InventorySummary {
  const s: InventorySummary = { total: 0, inBoxes: 0, out: 0, laundry: 0, ready: 0, hanging: 0 };
  for (const g of garments) {
    s.total++;
    if (g.location.kind === 'box') s.inBoxes++;
    else s[g.location.kind]++;
  }
  return s;
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "142 capi · 118 nelle box · 9 fuori · 6 da lavare · 9 appesi" (empty parts left out). */
export function summaryLine(s: InventorySummary): string {
  const parts = [n(s.total, 'capo', 'capi')];
  if (s.inBoxes) parts.push(`${s.inBoxes} nelle box`);
  if (s.out) parts.push(`${s.out} fuori`);
  if (s.laundry) parts.push(`${s.laundry} da lavare`);
  if (s.ready) parts.push(`${s.ready} da riporre`);
  if (s.hanging) parts.push(n(s.hanging, 'appeso', 'appesi'));
  return parts.join(' · ');
}

/** Short place of a box: "A3 · centro", or "N1 · fuori dall’armadio". */
export function boxPlace(
  box: Pick<Box, 'label' | 'compartmentId' | 'slot'>,
  compartments: readonly Compartment[],
): string {
  const c = compartments.find((x) => x.id === box.compartmentId);
  if (!c || !box.slot) return `${box.label} · fuori dall’armadio`;
  return `${c.code} · ${slotName(box.slot, c)}`;
}

/** "Fuori da 2 giorni", "Fuori da oggi", "Da lavare", "A3 · centro". */
export function describeLocation(
  g: Pick<Garment, 'location' | 'lastMovedAt' | 'updatedAt'>,
  boxes: readonly Box[],
  compartments: readonly Compartment[],
  now: number,
): string {
  const loc = g.location;
  switch (loc.kind) {
    case 'box': {
      const box = boxes.find((b) => b.id === loc.boxId);
      return box ? boxPlace(box, compartments) : 'Box eliminata';
    }
    case 'out': {
      const days = daysBetween(g.lastMovedAt ?? g.updatedAt, now);
      if (days === 0) return 'Fuori da oggi';
      if (days === 1) return 'Fuori da ieri';
      return `Fuori da ${days} giorni`;
    }
    case 'laundry':
      return 'Da lavare';
    case 'ready':
      return 'Pronto da riporre';
    case 'hanging':
      return 'Appeso';
  }
}

/** A key that keeps identical garments in different places apart. */
export const locationKey = (g: Pick<Garment, 'location'>) =>
  g.location.kind === 'box' ? `box:${g.location.boxId}` : g.location.kind;

export interface TypeSection {
  typeId: string;
  groups: GarmentGroup[];
  count: number;
}

/**
 * The inventory list: one section per type (catalog order), inside it the groups of identical
 * garments in the same place, sorted by title.
 */
export function inventorySections(
  garments: readonly Garment[],
  catalogs: Catalogs = DEFAULT_CATALOGS,
): TypeSection[] {
  const order = new Map(catalogs.types.map((t, i) => [t.id, i]));
  const byType = new Map<string, Garment[]>();
  for (const g of garments) {
    const id = typeOf(g, catalogs).id;
    const list = byType.get(id);
    if (list) list.push(g);
    else byType.set(id, [g]);
  }
  return [...byType]
    .sort(([a], [b]) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    .map(([typeId, list]) => ({
      typeId,
      count: list.length,
      groups: groupGarments(list, locationKey).sort(
        (a, b) =>
          garmentTitle(a.sample, catalogs).localeCompare(garmentTitle(b.sample, catalogs), 'it') ||
          locationKey(a.sample).localeCompare(locationKey(b.sample)),
      ),
    }));
}

/** Italian line of a history record. */
export function describeMove(
  m: Pick<GarmentMove, 'action' | 'fromBoxId' | 'toBoxId'>,
  boxes: readonly Pick<Box, 'id' | 'label' | 'name'>[],
): string {
  const name = (id?: string) => {
    const b = boxes.find((x) => x.id === id);
    return b ? `${b.label} ${b.name}` : 'una box eliminata';
  };
  switch (m.action) {
    case 'withdraw':
      return m.fromBoxId ? `Prelevato da ${name(m.fromBoxId)}` : 'Preso';
    case 'deposit':
      return `Depositato in ${name(m.toBoxId)}`;
    case 'laundry':
      return 'Messo tra i capi da lavare';
    case 'washed':
      return 'Lavato, pronto da riporre';
    case 'hang':
      return 'Appeso';
    case 'relocate':
      return m.toBoxId ? `Nuova box di casa: ${name(m.toBoxId)}` : 'Senza box di casa';
  }
}

/** "1 capo prelevato", "3 capi prelevati". */
export function movedMessage(count: number, singular: string, plural: string): string {
  return count === 1 ? `1 capo ${singular}` : `${count} capi ${plural}`;
}

/** Order of the garments offered by "Deposita": clean ones first. */
const DEPOSIT_ORDER: readonly LocationKind[] = ['ready', 'out', 'laundry', 'hanging'];

/**
 * Garments that "Deposita" offers for a box: first those whose home is this box, then the
 * others not in a box. In both lists the ones ready to put away come first.
 */
export function depositCandidates<G extends Pick<Garment, 'location' | 'homeBoxId'>>(
  garments: readonly G[],
  boxId: string,
): { home: G[]; others: G[] } {
  const rank = (g: G) => DEPOSIT_ORDER.indexOf(g.location.kind);
  const loose = garments.filter((g) => g.location.kind !== 'box').sort((a, b) => rank(a) - rank(b));
  return {
    home: loose.filter((g) => g.homeBoxId === boxId),
    others: loose.filter((g) => g.homeBoxId !== boxId),
  };
}

/** Garments that usually live in another box, by home box: the "Di solito sta in…" notice. */
export function homeConflicts<G extends Pick<Garment, 'homeBoxId'>>(
  garments: readonly G[],
  boxId: string,
): Map<string, G[]> {
  const out = new Map<string, G[]>();
  for (const g of garments) {
    if (g.homeBoxId && g.homeBoxId !== boxId)
      out.set(g.homeBoxId, [...(out.get(g.homeBoxId) ?? []), g]);
  }
  return out;
}

/** "Rimetti a posto" summary: "D1·1: 2 capi, A3·0: 1 capo". */
export function putBackSummary(
  perBox: readonly { boxId: string; count: number }[],
  boxes: readonly Pick<Box, 'id' | 'label'>[],
): string {
  return perBox
    .map(({ boxId, count }) => {
      const label = boxes.find((b) => b.id === boxId)?.label ?? boxId;
      return `${label}: ${count === 1 ? '1 capo' : `${count} capi`}`;
    })
    .join(', ');
}
