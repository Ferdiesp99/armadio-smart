import type { Box, BoxModel, Compartment, Item, MoveLog, Position, Wardrobe } from '../db/types';
import { normalizeName } from './parseItem';
import {
  OUTSIDE,
  describePosition,
  formatPositionKey,
  isOutside,
  positionCode,
  positionOf,
  slotName,
} from './positions';
import { buildRealCompartments, hasRealLayout } from './realWardrobe';
import { sortWardrobes } from './wardrobes';
import { uniqueShortId } from './id';

// ---------------------------------------------------------------------------
// Record shape upgrade (schema v1 → v2): no change of place, only new fields.

type Rec = Record<string, unknown>;

/** Short code for a compartment created before codes existed: "Vano alto" → "A". */
export function legacyCode(name: string, taken: ReadonlySet<string>): string {
  const words = normalizeName(name)
    .split(' ')
    .filter((w) => w && w !== 'vano');
  const base = (words.map((w) => w[0]).join('') || 'V').toUpperCase().slice(0, 3);
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`;
}

/** Brings compartments to the v2 shape. Records already in v2 shape are only normalized. */
export function upgradeCompartments(raw: readonly Rec[]): Compartment[] {
  const taken = new Set(raw.map((c) => c.code).filter((c): c is string => typeof c === 'string'));
  return raw.map((r) => {
    const c = r as unknown as Compartment & { slots: number };
    const isV2 = typeof r.rows === 'number' && typeof r.cols === 'number';
    const rows = isV2 ? c.rows : c.slots;
    const cols = isV2 ? c.cols : 1;
    let code = typeof r.code === 'string' && r.code ? r.code : '';
    if (!code) {
      code = legacyCode(c.name, taken);
      taken.add(code);
    }
    return {
      ...c,
      code,
      available: typeof r.available === 'boolean' ? r.available : true,
      pocket: (r.pocket as Compartment['pocket']) ?? null,
      rows,
      cols,
      boxModel: r.boxModel === 'S' || r.boxModel === 'L' ? r.boxModel : null,
      slots: rows * cols,
    };
  });
}

/** Brings a box to the v2 shape: `slotIndex` becomes `slot`, model defaults to S. */
export function upgradeBox(r: Rec): Box {
  const { slotIndex, ...rest } = r as Rec & { slotIndex?: number | null };
  const slot =
    'slot' in rest
      ? (rest.slot as Box['slot'])
      : typeof slotIndex === 'number'
        ? { row: slotIndex, col: 0 }
        : null;
  const model: BoxModel = rest.model === 'L' ? 'L' : 'S';
  return {
    ...(rest as unknown as Box),
    model,
    slot,
    compartmentId: slot ? (rest.compartmentId as string | null) : null,
  };
}

// ---------------------------------------------------------------------------
// Layout migration: from the old three generic compartments to the real module.

export interface ReportEntry {
  boxId: string;
  name: string;
  /** Name before the update, if it changed. */
  oldName?: string;
  /** "Vano medio → davanti" (text, since old compartments are removed). */
  from?: string;
  /** "D1·0 · Vano D1 → davanti". */
  to?: string;
}

export interface LayoutReport {
  wardrobeId: string;
  moved: ReportEntry[];
  created: ReportEntry[];
  outside: ReportEntry[];
  /** Ids of the boxes whose label code changed (new boxes included): their labels need reprinting. */
  relabeled: string[];
}

export interface LayoutPlan {
  wardrobeId: string;
  compartmentsToDelete: string[];
  compartmentsToAdd: Compartment[];
  /** Full records of the boxes to write (changed and new ones). */
  boxes: Box[];
  /** Full records of the items to write (moved and new ones). */
  items: Item[];
  moveLogs: MoveLog[];
  report: LayoutReport;
}

interface Target {
  compartmentId: string;
  row: number;
  col?: number;
}

interface NewBoxRule {
  name: string;
  to: Target;
  /** Preferred id, used when free (so migrating the old sample data gives the new sample data). */
  id: string;
}

interface Rule {
  from: string;
  name: string;
  to: Target;
  /** Items (by normalized name) moved to a new box. */
  split?: { item: string; box: NewBoxRule };
  /** Item whose quantity is split in half with a new box (first half rounded up). */
  halve?: { item: string; box: NewBoxRule };
}

export const LAYOUT_RULES: readonly Rule[] = [
  {
    from: 'lavoro a',
    name: 'Lavoro · maglie',
    to: { compartmentId: 'D1', row: 0 },
    split: {
      item: 'felpe lavoro',
      box: { name: 'Lavoro · felpe', to: { compartmentId: 'D2', row: 1 }, id: 'LF8D' },
    },
  },
  { from: 'lavoro b', name: 'Lavoro · pantaloni', to: { compartmentId: 'D2', row: 0 } },
  {
    from: 'jeans',
    name: 'Jeans 1',
    to: { compartmentId: 'D1', row: 1 },
    halve: {
      item: 'jeans',
      box: { name: 'Jeans 2', to: { compartmentId: 'D1', row: 2 }, id: 'JE7Q' },
    },
  },
  {
    from: 'uscita invernale',
    name: 'Uscita · maglioni',
    to: { compartmentId: 'A2', row: 0 },
    split: {
      item: 'felpe per uscire',
      box: { name: 'Uscita · felpe', to: { compartmentId: 'A2', row: 1 }, id: 'UF3P' },
    },
  },
  { from: 'pigiami', name: 'Pigiami', to: { compartmentId: 'B1', row: 0 } },
  { from: 'riserva', name: 'Riserva casa', to: { compartmentId: 'B1', row: 1 } },
  { from: 'palestra', name: 'Palestra', to: { compartmentId: 'A3', row: 0 } },
  { from: 'calcio', name: 'Calcio', to: { compartmentId: 'A3', row: 1 } },
  { from: 'neve', name: 'Neve', to: { compartmentId: 'A3', row: 2 } },
];

const LEGACY_SEED_COMPARTMENTS = ['VALTO', 'VMEDIO', 'VBASSO'];

/** The wardrobe to convert: the one with the old sample compartments, else W1, else the first. */
function targetWardrobe(
  wardrobes: readonly Wardrobe[],
  compartments: readonly Compartment[],
): Wardrobe | undefined {
  const legacy = compartments.find((c) => LEGACY_SEED_COMPARTMENTS.includes(c.id));
  return (
    wardrobes.find((w) => w.id === legacy?.wardrobeId) ??
    wardrobes.find((w) => w.id === 'W1') ??
    sortWardrobes(wardrobes)[0]
  );
}

export interface LayoutInput {
  wardrobes: readonly Wardrobe[];
  compartments: readonly Compartment[];
  boxes: readonly Box[];
  items: readonly Item[];
}

/**
 * Plans the conversion of one wardrobe to the real module (pure). Returns null when there is
 * nothing to do: no wardrobe, or the real module already exists (so running it again is safe).
 *
 * Boxes are matched by name (case and accents ignored); renamed boxes keep id, photo and items.
 * Boxes of the converted wardrobe that match no rule go outside; nothing is deleted.
 * Boxes already outside are matched too, but stay outside if they match nothing.
 */
export function planRealLayout(
  data: LayoutInput,
  opts: { now: number; uid: () => string; random?: () => number },
): LayoutPlan | null {
  if (hasRealLayout(data.compartments)) return null;
  const wardrobe = targetWardrobe(data.wardrobes, data.compartments);
  if (!wardrobe) return null;

  const oldComps = data.compartments
    .filter((c) => c.wardrobeId === wardrobe.id)
    .sort((a, b) => a.order - b.order);
  const oldCompIds = new Set(oldComps.map((c) => c.id));
  const newComps = buildRealCompartments(wardrobe.id);
  const compById = new Map(newComps.map((c) => [c.id, c]));

  const inWardrobe = data.boxes
    .filter((b) => b.compartmentId !== null && oldCompIds.has(b.compartmentId))
    .sort(
      (a, b) =>
        oldComps.findIndex((c) => c.id === a.compartmentId) -
          oldComps.findIndex((c) => c.id === b.compartmentId) ||
        (a.slot?.row ?? 0) - (b.slot?.row ?? 0) ||
        (a.slot?.col ?? 0) - (b.slot?.col ?? 0),
    );
  const outsideBoxes = data.boxes.filter((b) => isOutside(positionOf(b)));
  const candidates = [...inWardrobe, ...outsideBoxes];

  const takenIds = new Set(data.boxes.map((b) => b.id));
  const outBoxes: Box[] = [];
  const outItems: Item[] = [];
  const logs: MoveLog[] = [];
  const report: LayoutReport = {
    wardrobeId: wardrobe.id,
    moved: [],
    created: [],
    outside: [],
    relabeled: [],
  };
  const used = new Set<string>();

  const place = (t: Target): { pos: Position; comp: Compartment; label: string; text: string } => {
    const comp = compById.get(t.compartmentId) as Compartment;
    const slot = { row: t.row, col: t.col ?? 0 };
    const label = positionCode(comp, slot);
    return {
      pos: { compartmentId: comp.id, slot },
      comp,
      label,
      text: `${label} · ${comp.name} → ${slotName(slot, comp)}`,
    };
  };
  const log = (boxId: string, from: Position, to: Position) =>
    logs.push({
      id: opts.uid(),
      boxId,
      from: formatPositionKey(from),
      to: formatPositionKey(to),
      at: opts.now,
    });

  const createBox = (source: Box, rule: NewBoxRule): Box => {
    const p = place(rule.to);
    const id = takenIds.has(rule.id) ? uniqueShortId(takenIds, opts.random) : rule.id;
    takenIds.add(id);
    const box: Box = {
      id,
      label: p.label,
      name: rule.name,
      model: p.comp.boxModel ?? 'S',
      compartmentId: p.pos.compartmentId,
      slot: p.pos.slot,
      frequency: source.frequency,
      season: source.season,
      color: source.color,
      updatedAt: source.updatedAt,
    };
    outBoxes.push(box);
    report.created.push({ boxId: id, name: rule.name, to: p.text });
    report.relabeled.push(id);
    return box;
  };

  for (const rule of LAYOUT_RULES) {
    const source = candidates.find((b) => !used.has(b.id) && normalizeName(b.name) === rule.from);
    if (!source) continue;
    used.add(source.id);
    const p = place(rule.to);
    const from = positionOf(source);
    const moved: Box = {
      ...source,
      name: rule.name,
      label: p.label,
      model: p.comp.boxModel ?? source.model,
      compartmentId: p.pos.compartmentId,
      slot: p.pos.slot,
    };
    outBoxes.push(moved);
    log(source.id, from, p.pos);
    report.moved.push({
      boxId: source.id,
      name: rule.name,
      ...(source.name !== rule.name ? { oldName: source.name } : {}),
      from: describePosition(from, oldComps, false),
      to: p.text,
    });
    if (source.label !== p.label) report.relabeled.push(source.id);

    const items = data.items.filter((i) => i.boxId === source.id);
    if (rule.split) {
      const box = createBox(source, rule.split.box);
      for (const item of items.filter((i) => normalizeName(i.name) === rule.split?.item)) {
        outItems.push({ ...item, boxId: box.id });
      }
    }
    if (rule.halve) {
      const box = createBox(source, rule.halve.box);
      for (const item of items.filter((i) => normalizeName(i.name) === rule.halve?.item)) {
        const keep = Math.ceil(item.quantity / 2);
        const give = item.quantity - keep;
        outItems.push({ ...item, quantity: keep });
        if (give > 0) {
          outItems.push({ ...item, id: opts.uid(), boxId: box.id, quantity: give });
        }
      }
    }
  }

  for (const b of inWardrobe) {
    if (used.has(b.id)) continue;
    outBoxes.push({ ...b, compartmentId: null, slot: null });
    log(b.id, positionOf(b), OUTSIDE);
    report.outside.push({
      boxId: b.id,
      name: b.name,
      from: describePosition(positionOf(b), oldComps, false),
    });
  }

  return {
    wardrobeId: wardrobe.id,
    compartmentsToDelete: oldComps.map((c) => c.id),
    compartmentsToAdd: newComps,
    boxes: outBoxes,
    items: outItems,
    moveLogs: logs,
    report,
  };
}
