import type { Box, Compartment, Garment } from '../db/types';
import { DEFAULT_CATALOGS, type Catalogs } from './catalog';
import { garmentTitle, groupGarments, typeOf, type GarmentGroup } from './garments';
import { boxesToMove, positionOf } from './positions';
import { normalizeText, words, editDistance } from './text';
import { daysBetween } from './time';
import {
  DEFAULT_USER_HEIGHT_CM,
  comfortDistance,
  compartmentZone,
  describeAccess,
} from './ergonomics';

/** Minimum word length for typo tolerance. */
export const FUZZY_MIN_LENGTH = 5;

/** How well a query matched, best first. */
export enum MatchTier {
  /** Whole name equals the query. */
  Exact = 0,
  /** Every query word is a whole word of the text. */
  Words = 1,
  /** Prefix or substring matches. */
  Partial = 2,
  /** At least one word matched only with a typo. */
  Fuzzy = 3,
}

export interface SearchResult {
  kind: 'garment' | 'box';
  /** Identical garments in the same box ("×N"). */
  group?: GarmentGroup;
  /** "Felpa nera oversize Nike". */
  title: string;
  /** null for garments out of the boxes (out, to wash, ready, hung up). */
  box: Box | null;
  tier: MatchTier;
  /** Where the match was found. */
  field: 'name' | 'tag' | 'box' | 'notes' | 'label';
  /**
   * "Vano D1 · 91–123 cm · zona verde · centro · 1 box da spostare", "Fuori dall’armadio",
   * or for a garment out of the boxes "È fuori da 2 giorni · di solito in D1·1 Jeans 1".
   */
  where: string;
  boxesToMove: number;
}

export interface SearchData {
  boxes: readonly Box[];
  garments: readonly Garment[];
  compartments: readonly Compartment[];
  catalogs?: Catalogs;
  /** Height of the user (cm), for the comfort zones. */
  userHeightCm?: number;
  /** For "È fuori da 2 giorni". */
  now?: number;
}

/** "È fuori da 2 giorni", "È da lavare", "È pronto da riporre", "È appeso". */
function outWhere(g: Garment, boxById: ReadonlyMap<string, Box>, now: number): string {
  const loc = g.location;
  let state: string;
  if (loc.kind === 'out') {
    const days = daysBetween(g.lastMovedAt ?? g.updatedAt, now);
    state =
      days === 0 ? 'è fuori da oggi' : days === 1 ? 'è fuori da ieri' : `è fuori da ${days} giorni`;
  } else if (loc.kind === 'laundry') state = 'è da lavare';
  else if (loc.kind === 'ready') state = 'è pronto da riporre';
  else state = 'è appeso';
  const home = g.homeBoxId ? boxById.get(g.homeBoxId) : undefined;
  const text = home ? `${state} · di solito in ${home.label} ${home.name}` : state;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type WordTier = MatchTier.Words | MatchTier.Partial | MatchTier.Fuzzy;

function matchWord(q: string, targetWords: readonly string[], targetText: string): WordTier | null {
  if (targetWords.includes(q)) return MatchTier.Words;
  if (targetWords.some((w) => w.startsWith(q)) || targetText.includes(q)) return MatchTier.Partial;
  if (q.length >= FUZZY_MIN_LENGTH && targetWords.some((w) => editDistance(q, w, 1) <= 1)) {
    return MatchTier.Fuzzy;
  }
  return null;
}

/** Matches all query words against a text; returns the tier or null if any word is missing. */
export function matchText(query: string, text: string): MatchTier | null {
  const qWords = words(query);
  if (qWords.length === 0) return null;
  const norm = normalizeText(text).trim().replace(/\s+/g, ' ');
  if (norm === qWords.join(' ')) return MatchTier.Exact;
  const tWords = words(text);
  let worst: MatchTier = MatchTier.Words;
  for (const q of qWords) {
    const t = matchWord(q, tWords, norm);
    if (t === null) return null;
    worst = Math.max(worst, t);
  }
  return worst;
}

function best(
  query: string,
  fields: [SearchResult['field'], string | undefined][],
): { tier: MatchTier; field: SearchResult['field'] } | null {
  let out: { tier: MatchTier; field: SearchResult['field'] } | null = null;
  for (const [field, text] of fields) {
    if (!text) continue;
    const tier = matchText(query, text);
    if (tier !== null && (out === null || tier < out.tier)) out = { tier, field };
  }
  return out;
}

const ZONE_COST = { green: 0, yellow: 1, red: 2 } as const;

/** Accessibility cost of a box: boxes to move, then comfort zone, then distance from comfort. */
function accessCost(box: Box, compartments: readonly Compartment[], h: number): number[] {
  const c = compartments.find((x) => x.id === box.compartmentId);
  if (!c) return [0, 0, 0];
  return [boxesToMove(box.slot), ZONE_COST[compartmentZone(c, h)], comfortDistance(c, h)];
}

/** Words a garment can be found by: its title, then type and colour synonyms, notes. */
function garmentWords(g: Garment, catalogs: Catalogs): string {
  const color = catalogs.colors.find((c) => c.id === g.colorId);
  return [
    garmentTitle(g, catalogs),
    ...typeOf(g, catalogs).synonyms,
    ...(color ? [color.name, ...color.synonyms] : []),
    g.size,
    g.notes,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Full-text search over garments (type, colour, fit, brand, tags, notes) in the boxes and over
 * box names, labels and notes. Identical garments in the same box are one result "×N".
 * Case and accent insensitive, tolerant to one typo in words of 5+ letters.
 * Sorted by match quality, then by accessibility (fewest boxes to move).
 */
export function search(query: string, data: SearchData): SearchResult[] {
  if (words(query).length === 0) return [];
  const h = data.userHeightCm ?? DEFAULT_USER_HEIGHT_CM;
  const catalogs = data.catalogs ?? DEFAULT_CATALOGS;
  const boxById = new Map(data.boxes.map((b) => [b.id, b]));
  const results: SearchResult[] = [];
  const boxesWithItemHits = new Set<string>();

  const now = data.now ?? Date.now();
  const make = (
    kind: SearchResult['kind'],
    box: Box,
    m: { tier: MatchTier; field: SearchResult['field'] },
    group?: GarmentGroup,
  ): SearchResult => ({
    kind,
    ...(group ? { group } : {}),
    title: group ? garmentTitle(group.sample, catalogs) : box.name,
    box,
    tier: m.tier,
    field: m.field,
    where: describeAccess(positionOf(box), data.compartments, h, false),
    boxesToMove: boxesToMove(box.slot),
  });

  // Identical garments in the same place are one result; garments out are found too.
  const groups = groupGarments(data.garments, (g) =>
    g.location.kind === 'box' ? g.location.boxId : `${g.location.kind}|${g.homeBoxId ?? ''}`,
  );
  for (const group of groups) {
    const g = group.sample;
    const inBox = g.location.kind === 'box';
    const box = g.location.kind === 'box' ? boxById.get(g.location.boxId) : undefined;
    if (inBox && !box) continue;
    const m = best(query, [
      ['name', garmentTitle(g, catalogs)],
      ['name', garmentWords(g, catalogs)],
      ...g.tags.map((t): [SearchResult['field'], string] => ['tag', t]),
    ]);
    if (!m) continue;
    if (box) {
      results.push(make('garment', box, m, group));
      boxesWithItemHits.add(box.id);
    } else {
      results.push({
        kind: 'garment',
        group,
        title: garmentTitle(g, catalogs),
        box: null,
        tier: m.tier,
        field: m.field,
        where: outWhere(g, boxById, now),
        boxesToMove: 0,
      });
    }
  }
  for (const box of data.boxes) {
    if (boxesWithItemHits.has(box.id)) continue;
    const m = best(query, [
      ['box', box.name],
      ['label', box.label],
      ['notes', box.notes],
    ]);
    if (m) results.push(make('box', box, m));
  }

  return results.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    // Garments out of the boxes last: they are not in the wardrobe.
    if (!a.box || !b.box)
      return (a.box ? 0 : 1) - (b.box ? 0 : 1) || a.title.localeCompare(b.title, 'it');
    const ac = accessCost(a.box, data.compartments, h);
    const bc = accessCost(b.box, data.compartments, h);
    const diff = ac.map((v, i) => v - (bc[i] ?? 0)).find((d) => d !== 0);
    if (diff !== undefined) return diff;
    return a.title.localeCompare(b.title, 'it');
  });
}
