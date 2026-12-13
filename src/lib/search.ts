import type { Box, Compartment, Item } from '../db/types';
import { boxesToMove, describePosition, positionOf } from './positions';
import { normalizeText, words, editDistance } from './text';
import { IDEAL_REACH_CM } from './ergonomics';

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
  kind: 'item' | 'box';
  item?: Item;
  box: Box;
  tier: MatchTier;
  /** Where the match was found. */
  field: 'name' | 'tag' | 'box' | 'notes' | 'label';
  /** "Vano basso → centro" or "Fuori dall’armadio". */
  where: string;
  boxesToMove: number;
}

export interface SearchData {
  boxes: readonly Box[];
  items: readonly Item[];
  compartments: readonly Compartment[];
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

/** Accessibility cost of a box: boxes to move first, then distance from comfortable height. */
function accessCost(box: Box, compartments: readonly Compartment[]): [number, number] {
  const c = compartments.find((x) => x.id === box.compartmentId);
  if (!c) return [0, 0];
  const mid = (c.heightFromFloorCm[0] + c.heightFromFloorCm[1]) / 2;
  return [boxesToMove(box.slot), Math.abs(mid - IDEAL_REACH_CM)];
}

/**
 * Full-text search over item names, tags, box names, labels and notes.
 * Case and accent insensitive, tolerant to one typo in words of 5+ letters.
 * Sorted by match quality, then by accessibility (fewest boxes to move).
 */
export function search(query: string, data: SearchData): SearchResult[] {
  if (words(query).length === 0) return [];
  const boxById = new Map(data.boxes.map((b) => [b.id, b]));
  const results: SearchResult[] = [];
  const boxesWithItemHits = new Set<string>();

  const make = (
    kind: SearchResult['kind'],
    box: Box,
    m: { tier: MatchTier; field: SearchResult['field'] },
    item?: Item,
  ): SearchResult => ({
    kind,
    ...(item ? { item } : {}),
    box,
    tier: m.tier,
    field: m.field,
    where: describePosition(positionOf(box), data.compartments, false),
    boxesToMove: boxesToMove(box.slot),
  });

  for (const item of data.items) {
    const box = boxById.get(item.boxId);
    if (!box) continue;
    const m = best(query, [
      ['name', item.name],
      ...item.tags.map((t): [SearchResult['field'], string] => ['tag', t]),
    ]);
    if (m) {
      results.push(make('item', box, m, item));
      boxesWithItemHits.add(box.id);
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
    const [am, ah] = accessCost(a.box, data.compartments);
    const [bm, bh] = accessCost(b.box, data.compartments);
    if (am !== bm) return am - bm;
    if (ah !== bh) return ah - bh;
    const an = a.item?.name ?? a.box.name;
    const bn = b.item?.name ?? b.box.name;
    return an.localeCompare(bn, 'it');
  });
}
