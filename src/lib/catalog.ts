import type { Fit } from '../db/types';

/** Name of a Tabler outline icon available in the app (see `GarmentIcon`). */
export type IconName =
  | 'shirt'
  | 'shirt-sport'
  | 'tie'
  | 'hanger'
  | 'hanger-2'
  | 'ball-football'
  | 'moon'
  | 'jacket'
  | 'snowflake'
  | 'hand-stop'
  | 'sock'
  | 'wash'
  | 'sunglasses'
  | 'category';

/** Grammatical gender and number of a type name, for the colour adjective. */
export type NameForm = 'ms' | 'fs' | 'mp' | 'fp';

export interface GarmentType {
  id: string;
  name: string;
  group: string;
  icon: IconName;
  /** "Felpa nera", "Jeans neri": defaults to masculine singular. */
  form?: NameForm;
  /** Other words for it (plurals included), matched without accents and case. */
  synonyms: string[];
}

export interface CatalogColor {
  id: string;
  name: string;
  /** Swatch: a CSS colour, or "multi" for the patterned swatch. */
  hex: string;
  synonyms: string[];
}

export interface Catalogs {
  types: GarmentType[];
  colors: CatalogColor[];
}

export const TYPE_GROUPS = [
  'Parte superiore',
  'Parte inferiore',
  'Sport',
  'Casa',
  'Capispalla',
  'Neve',
  'Altro',
] as const;

const t = (
  id: string,
  name: string,
  group: (typeof TYPE_GROUPS)[number],
  icon: IconName,
  synonyms: string[],
  form: NameForm = 'ms',
): GarmentType => ({ id, name, group, icon, synonyms, form });

/** Type for anything the keyword map does not recognise. */
export const OTHER_TYPE_ID = 'altro';

export const DEFAULT_TYPES: GarmentType[] = [
  t(
    'tshirt',
    'T-shirt',
    'Parte superiore',
    'shirt',
    ['t-shirt', 'tshirt', 't shirt', 'tee', 'maglietta', 'magliette', 'maglia', 'maglie'],
    'fs',
  ),
  t(
    'maglia-tecnica',
    'Maglia tecnica',
    'Parte superiore',
    'shirt-sport',
    ['maglie tecniche', 'maglia sportiva', 'maglie sportive', 'dry fit'],
    'fs',
  ),
  t('polo', 'Polo', 'Parte superiore', 'shirt', ['polo', 'polo shirt'], 'fs'),
  t('camicia', 'Camicia', 'Parte superiore', 'tie', ['camicie', 'camicetta', 'camicette'], 'fs'),
  t('felpa', 'Felpa', 'Parte superiore', 'shirt', ['felpe', 'hoodie', 'felpa cappuccio'], 'fs'),
  t(
    'felpa-zip',
    'Felpa con zip',
    'Parte superiore',
    'shirt',
    ['felpe con zip', 'felpa zip', 'felpe zip', 'felpa con cerniera'],
    'fs',
  ),
  t('maglione', 'Maglione', 'Parte superiore', 'shirt', [
    'maglioni',
    'pullover',
    'golf',
    'cardigan',
    'maglioncino',
    'maglioncini',
  ]),
  t('lupetto', 'Lupetto', 'Parte superiore', 'shirt', ['lupetti', 'dolcevita']),
  t('pantalone', 'Pantalone', 'Parte inferiore', 'hanger', [
    'pantaloni',
    'chino',
    'chinos',
    'calzoni',
  ]),
  t('jeans', 'Jeans', 'Parte inferiore', 'hanger', ['jean', 'denim'], 'mp'),
  t('pantalone-tuta', 'Pantalone tuta', 'Parte inferiore', 'hanger', [
    'pantaloni tuta',
    'pantalone della tuta',
    'pantaloni della tuta',
    'tuta',
    'tute',
    'jogger',
    'joggers',
  ]),
  t('pantaloncino', 'Pantaloncino', 'Parte inferiore', 'hanger', [
    'pantaloncini',
    'shorts',
    'short',
    'bermuda',
  ]),
  t(
    'maglia-calcio',
    'Maglia calcio',
    'Sport',
    'ball-football',
    ['maglie calcio', 'maglia da calcio', 'maglie da calcio', 'divisa calcio'],
    'fs',
  ),
  t('pantaloncino-calcio', 'Pantaloncino calcio', 'Sport', 'ball-football', [
    'pantaloncini calcio',
    'pantaloncino da calcio',
    'pantaloncini da calcio',
  ]),
  t('pigiama', 'Pigiama (completo)', 'Casa', 'moon', ['pigiami', 'pigiama completo']),
  t('giacca', 'Giacca', 'Capispalla', 'jacket', ['giacche', 'blazer'], 'fs'),
  t('cappotto', 'Cappotto', 'Capispalla', 'jacket', ['cappotti', 'parka']),
  t('giubbotto', 'Giubbotto', 'Capispalla', 'jacket', [
    'giubbotti',
    'giubbino',
    'giubbini',
    'piumino',
    'piumini',
    'giaccone',
  ]),
  t('pantalone-neve', 'Pantalone neve', 'Neve', 'snowflake', [
    'pantaloni neve',
    'pantalone da neve',
    'pantaloni da neve',
    'pantalone da sci',
    'pantaloni da sci',
  ]),
  t(
    'guanti',
    'Guanti',
    'Neve',
    'hand-stop',
    ['guanto', 'guanti neve', 'guanti da sci', 'muffole'],
    'mp',
  ),
  t(
    'calzettoni',
    'Calzettoni',
    'Neve',
    'sock',
    ['calzettone', 'calzini neve', 'calze neve', 'calze da sci', 'calzini da sci'],
    'mp',
  ),
  t('calze', 'Calze', 'Altro', 'sock', ['calza', 'calzini', 'calzino', 'pedalini'], 'fp'),
  t('intimo', 'Intimo', 'Altro', 'wash', [
    'mutande',
    'mutanda',
    'boxer',
    'slip',
    'canottiera',
    'canottiere',
    'reggiseno',
  ]),
  t('accessorio', 'Accessorio', 'Altro', 'sunglasses', [
    'accessori',
    'cappello',
    'cappelli',
    'sciarpa',
    'sciarpe',
    'cintura',
    'cinture',
    'cuffia',
    'berretto',
  ]),
  t(OTHER_TYPE_ID, 'Altro', 'Altro', 'category', []),
];

const c = (id: string, name: string, hex: string, synonyms: string[]): CatalogColor => ({
  id,
  name,
  hex,
  synonyms,
});

export const DEFAULT_COLORS: CatalogColor[] = [
  c('nero', 'Nero', '#111111', ['nera', 'neri', 'nere', 'black']),
  c('bianco', 'Bianco', '#ffffff', ['bianca', 'bianchi', 'bianche', 'white']),
  c('panna', 'Panna', '#f3ead3', ['crema', 'avorio', 'off white']),
  c('grigio-chiaro', 'Grigio chiaro', '#c4c7cc', [
    'grigia chiara',
    'grigi chiari',
    'grigie chiare',
    'grigio',
    'grigia',
    'grigi',
    'grigie',
    'grey',
    'gray',
  ]),
  c('grigio-scuro', 'Grigio scuro', '#4b5058', [
    'grigia scura',
    'grigi scuri',
    'grigie scure',
    'antracite',
  ]),
  c('blu-navy', 'Blu navy', '#1f2a44', ['navy', 'blu scuro', 'blu notte']),
  c('blu', 'Blu', '#1d4ed8', ['blue']),
  c('azzurro', 'Azzurro', '#7cb7e8', ['azzurra', 'azzurri', 'azzurre', 'celeste', 'celesti']),
  c('verde', 'Verde', '#15803d', ['verdi', 'green']),
  c('verde-oliva', 'Verde oliva', '#6b7036', ['oliva', 'militare', 'verde militare']),
  c('beige', 'Beige', '#d9c7a5', ['sabbia', 'kaki', 'khaki']),
  c('cammello', 'Cammello', '#b8864b', ['camel', 'cuoio']),
  c('marrone', 'Marrone', '#6b4423', ['marroni', 'brown', 'testa di moro']),
  c('bordeaux', 'Bordeaux', '#6d1a2b', ['bordo', 'vinaccia']),
  c('rosso', 'Rosso', '#dc2626', ['rossa', 'rossi', 'rosse', 'red']),
  c('arancione', 'Arancione', '#f97316', ['arancioni', 'arancio', 'orange']),
  c('giallo', 'Giallo', '#facc15', ['gialla', 'gialli', 'gialle', 'yellow', 'senape']),
  c('rosa', 'Rosa', '#f4a6c1', ['pink', 'fucsia']),
  c('viola', 'Viola', '#7c3aed', ['lilla', 'purple', 'lavanda']),
  c('fantasia', 'Fantasia o multicolore', 'multi', [
    'fantasia',
    'multicolore',
    'multicolor',
    'a righe',
    'righe',
    'quadri',
    'a quadri',
    'fiori',
    'stampa',
  ]),
];

export const FITS: { id: Fit; name: string; synonyms: string[] }[] = [
  { id: 'oversize', name: 'Oversize', synonyms: ['over', 'oversized', 'largo', 'larga', 'larghi'] },
  { id: 'regular', name: 'Regular', synonyms: ['normale', 'classico', 'classica', 'regolare'] },
  {
    id: 'slim',
    name: 'Slim',
    synonyms: ['slim fit', 'aderente', 'aderenti', 'stretto', 'stretta'],
  },
];

export const FIT_NAME: Record<Fit, string> = {
  oversize: 'Oversize',
  regular: 'Regular',
  slim: 'Slim',
};

/** Endings of the colour adjectives that agree: nero → nera, neri, nere. */
const AGREE: Record<string, Record<NameForm, string>> = {
  bianco: { ms: 'bianco', fs: 'bianca', mp: 'bianchi', fp: 'bianche' },
  grigio: { ms: 'grigio', fs: 'grigia', mp: 'grigi', fp: 'grigie' },
  chiaro: { ms: 'chiaro', fs: 'chiara', mp: 'chiari', fp: 'chiare' },
  scuro: { ms: 'scuro', fs: 'scura', mp: 'scuri', fp: 'scure' },
};

/** Colour name agreeing with the type: ("Nero", fs) → "nera"; "Blu navy" stays "blu navy". */
export function colorAdjective(colorName: string, form: NameForm = 'ms'): string {
  return colorName
    .toLowerCase()
    .split(' ')
    .map((w) => {
      const known = AGREE[w];
      if (known) return known[form];
      // Regular adjectives in -o (nero, rosso, giallo, azzurro); the rest do not change.
      if (/^(nero|rosso|giallo|azzurro)$/.test(w)) {
        const stem = w.slice(0, -1);
        return stem + { ms: 'o', fs: 'a', mp: 'i', fp: 'e' }[form];
      }
      return w;
    })
    .join(' ');
}

/** CSS background of a colour swatch; "fantasia" is shown as a colour wheel. */
export function swatchBackground(color: Pick<CatalogColor, 'hex'>): string {
  return color.hex === 'multi'
    ? 'conic-gradient(#e11d48, #f59e0b, #16a34a, #2563eb, #e11d48)'
    : color.hex;
}

export const DEFAULT_CATALOGS: Catalogs = { types: DEFAULT_TYPES, colors: DEFAULT_COLORS };

/** Lowercase, no accents, punctuation and hyphens as spaces: "T-Shirt" → "t shirt". */
export function normalizeTerm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Words of a text, normalised. */
export function termWords(s: string): string[] {
  const n = normalizeTerm(s);
  return n ? n.split(' ') : [];
}

/** Every normalised spelling of a catalog entry; "t shirt" also as "tshirt". */
function spellings(name: string, synonyms: readonly string[], id: string): string[] {
  const out = new Set<string>();
  for (const s of [name, id, ...synonyms]) {
    const n = normalizeTerm(s);
    if (!n) continue;
    out.add(n);
    out.add(n.replace(/ /g, ''));
  }
  return [...out];
}

/** Lookup table: normalised phrase → catalog id. Longer phrases are tried first. */
export class PhraseIndex<T extends string> {
  private readonly map = new Map<string, T>();
  readonly maxWords: number;

  constructor(entries: readonly { id: T; phrases: readonly string[] }[]) {
    let max = 1;
    for (const e of entries) {
      for (const p of e.phrases) {
        if (!this.map.has(p)) this.map.set(p, e.id);
        max = Math.max(max, p.split(' ').length);
      }
    }
    this.maxWords = max;
  }

  get(phrase: string): T | undefined {
    return this.map.get(phrase) ?? this.map.get(phrase.replace(/ /g, ''));
  }
}

export function typeIndex(types: readonly GarmentType[]): PhraseIndex<string> {
  return new PhraseIndex(
    types
      .filter((x) => x.id !== OTHER_TYPE_ID)
      .map((x) => ({ id: x.id, phrases: spellings(x.name, x.synonyms, x.id) })),
  );
}

export function colorIndex(colors: readonly CatalogColor[]): PhraseIndex<string> {
  return new PhraseIndex(
    colors.map((x) => ({ id: x.id, phrases: spellings(x.name, x.synonyms, x.id) })),
  );
}

export const FIT_INDEX = new PhraseIndex<Fit>(
  FITS.map((f) => ({ id: f.id, phrases: spellings(f.name, f.synonyms, f.id) })),
);

export interface PhraseMatch<T> {
  id: T;
  /** Indexes of the words used by the match. */
  start: number;
  length: number;
}

/**
 * Finds catalog phrases in a list of words: at each position the longest phrase wins,
 * and matched words are not reused.
 */
export function findPhrases<T extends string>(
  words: readonly string[],
  index: PhraseIndex<T>,
): PhraseMatch<T>[] {
  const out: PhraseMatch<T>[] = [];
  let i = 0;
  while (i < words.length) {
    let found: PhraseMatch<T> | null = null;
    for (let len = Math.min(index.maxWords, words.length - i); len >= 1; len--) {
      const id = index.get(words.slice(i, i + len).join(' '));
      if (id) {
        found = { id, start: i, length: len };
        break;
      }
    }
    if (found) {
      out.push(found);
      i += found.length;
    } else {
      i += 1;
    }
  }
  return out;
}

/** Context words of old item names that become tags: "felpe per uscire" → #uscita. */
const TAG_WORDS: Record<string, string> = {
  lavoro: 'lavoro',
  ufficio: 'lavoro',
  palestra: 'palestra',
  gym: 'palestra',
  sport: 'sport',
  uscire: 'uscita',
  uscita: 'uscita',
  sera: 'uscita',
  calcio: 'calcio',
  calcetto: 'calcio',
  neve: 'neve',
  sci: 'neve',
  casa: 'casa',
  mare: 'mare',
  estate: 'estate',
  inverno: 'inverno',
  corsa: 'corsa',
};

/** Tag for a context word ("uscire" → "uscita"), if it is one. */
export function tagWord(word: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(TAG_WORDS, word) ? TAG_WORDS[word] : undefined;
}

export interface ItemNameMatch {
  typeId: string;
  tags: string[];
  /** false when no type was recognised: the type is "Altro" and the name goes in the notes. */
  recognized: boolean;
}

/**
 * Deduces the garment type of an old item name ("maglie lavoro" → T-shirt #lavoro,
 * "felpe per uscire" → Felpa #uscita). The first type phrase found in the name wins.
 */
export function typeFromItemName(
  name: string,
  types: readonly GarmentType[] = DEFAULT_TYPES,
): ItemNameMatch {
  const words = termWords(name);
  const matches = findPhrases(words, typeIndex(types));
  const first = matches[0];
  const used = new Set<number>();
  if (first) for (let i = first.start; i < first.start + first.length; i++) used.add(i);
  const tags = [
    ...new Set(words.flatMap((w, i) => (!used.has(i) && tagWord(w) ? [tagWord(w) as string] : []))),
  ];
  return first
    ? { typeId: first.id, tags, recognized: true }
    : { typeId: OTHER_TYPE_ID, tags, recognized: false };
}

/** Normalises stored catalogs: unknown shapes fall back to the defaults; "Altro" always exists. */
export function normalizeCatalogs(raw: unknown): Catalogs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const isType = (x: unknown): x is GarmentType => {
    const o = x as Record<string, unknown>;
    return (
      !!o &&
      typeof o.id === 'string' &&
      typeof o.name === 'string' &&
      typeof o.group === 'string' &&
      typeof o.icon === 'string' &&
      Array.isArray(o.synonyms)
    );
  };
  const isColor = (x: unknown): x is CatalogColor => {
    const o = x as Record<string, unknown>;
    return (
      !!o &&
      typeof o.id === 'string' &&
      typeof o.name === 'string' &&
      typeof o.hex === 'string' &&
      Array.isArray(o.synonyms)
    );
  };
  let types =
    Array.isArray(r.types) && r.types.length > 0 && r.types.every(isType) ? r.types : DEFAULT_TYPES;
  if (!types.some((x) => x.id === OTHER_TYPE_ID)) {
    types = [...types, DEFAULT_TYPES.find((x) => x.id === OTHER_TYPE_ID) as GarmentType];
  }
  const colors =
    Array.isArray(r.colors) && r.colors.length > 0 && r.colors.every(isColor)
      ? r.colors
      : DEFAULT_COLORS;
  return { types, colors };
}
