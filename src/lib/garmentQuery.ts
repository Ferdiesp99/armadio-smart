import type { Fit } from '../db/types';
import {
  DEFAULT_CATALOGS,
  FIT_INDEX,
  colorIndex,
  findPhrases,
  tagWord,
  termWords,
  typeIndex,
  type Catalogs,
} from './catalog';
import { parseItemInput } from './parseItem';

/** Words that carry no meaning in a description ("felpe per uscire", "maglia da lavoro"). */
const STOP_WORDS = new Set([
  'di',
  'da',
  'del',
  'della',
  'per',
  'con',
  'e',
  'il',
  'la',
  'le',
  'i',
  'gli',
  'un',
  'una',
  'a',
]);

export interface GarmentQuery {
  typeIds: string[];
  colorIds: string[];
  fits: Fit[];
  /** Context words recognised as tags ("lavoro", "palestra"…). */
  tags: string[];
  /** Words matching no catalog: looked up in brand and notes (search), or used as brand (add). */
  rest: string[];
}

/**
 * Reads a natural description: "felpa nera oversize" → type Felpa, colour Nero, fit Oversize.
 * Catalog names, synonyms and plurals are recognised, without accents or case.
 */
export function parseGarmentQuery(
  text: string,
  catalogs: Catalogs = DEFAULT_CATALOGS,
): GarmentQuery {
  const words = termWords(text);
  const used = new Set<number>();
  const take = <T extends string>(matches: { id: T; start: number; length: number }[]) =>
    matches
      .filter((m) => {
        for (let i = m.start; i < m.start + m.length; i++) if (used.has(i)) return false;
        return true;
      })
      .map((m) => {
        for (let i = m.start; i < m.start + m.length; i++) used.add(i);
        return m.id;
      });
  const typeIds = take(findPhrases(words, typeIndex(catalogs.types)));
  const colorIds = take(findPhrases(words, colorIndex(catalogs.colors)));
  const fits = take(findPhrases(words, FIT_INDEX));
  const tags: string[] = [];
  const rest: string[] = [];
  words.forEach((w, i) => {
    if (used.has(i) || STOP_WORDS.has(w)) return;
    const tag = tagWord(w);
    if (tag) tags.push(tag);
    else rest.push(w);
  });
  return {
    typeIds: [...new Set(typeIds)],
    colorIds: [...new Set(colorIds)],
    fits: [...new Set(fits)],
    tags: [...new Set(tags)],
    rest,
  };
}

export interface QuickGarment {
  typeId: string | null;
  colorId: string | null;
  fit?: Fit;
  brand?: string;
  tags: string[];
  quantity: number;
  /** The text as typed, without quantity and tags (for the notes of unrecognised entries). */
  text: string;
}

/**
 * Quick add from one text field: "felpa nera oversize Nike ×3", "3 maglie #lavoro".
 * Words matching no catalog become the brand, keeping the case as typed.
 */
export function parseQuickGarment(
  input: string,
  catalogs: Catalogs = DEFAULT_CATALOGS,
): QuickGarment | null {
  const parsed = parseItemInput(input);
  if (!parsed) return null;
  const q = parseGarmentQuery(parsed.name, catalogs);
  const restSet = new Set(q.rest);
  const brand = parsed.name
    .split(/\s+/)
    .filter((w) => {
      const n = termWords(w).join(' ');
      return n && restSet.has(n);
    })
    .join(' ')
    .trim();
  return {
    typeId: q.typeIds[0] ?? null,
    colorId: q.colorIds[0] ?? null,
    ...(q.fits[0] ? { fit: q.fits[0] } : {}),
    ...(brand && q.typeIds.length > 0 ? { brand } : {}),
    tags: [...new Set([...q.tags, ...parsed.tags])],
    quantity: parsed.quantity,
    text: parsed.name,
  };
}
