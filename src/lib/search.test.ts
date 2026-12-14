import { describe, expect, it } from 'vitest';
import { buildLegacyV2Data as buildSeedData } from '../test/legacySeed';
import type { Garment } from '../db/types';
import { MatchTier, matchText, search, type SearchData } from './search';
import { editDistance, normalizeText, words } from './text';

const seed = buildSeedData(0);
const garment = (id: string, boxId: string, extra: Partial<Garment>): Garment => ({
  id,
  typeId: 'felpa',
  colorId: null,
  tags: [],
  homeBoxId: boxId,
  location: { kind: 'box', boxId },
  incomplete: false,
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});
const extra: Garment[] = [
  garment('x1', 'RI4Z', {
    colorId: 'nero',
    fit: 'oversize',
    brand: 'Nike',
    notes: 'quella della città',
    tags: ['ricambio'],
  }),
];
const data: SearchData = { ...seed, garments: [...seed.garments, ...extra] };
/** "Title ×N [box]" of each result; boxes alone as "[box]". */
const names = (q: string, d: SearchData = data) =>
  search(q, d).map((r) =>
    r.group
      ? `${r.title} ×${r.group.garments.length} [${r.box?.name ?? 'fuori'}]`
      : `[${r.box?.name}]`,
  );

describe('text helpers', () => {
  it('normalizes and splits', () => {
    expect(normalizeText('Città PERCHÉ')).toBe('citta perche');
    expect(words('pigiami (pantalone + maglia)')).toEqual(['pigiami', 'pantalone', 'maglia']);
    expect(words('  ')).toEqual([]);
  });
  it('computes edit distance with transpositions and early exit', () => {
    expect(editDistance('jeans', 'jeans')).toBe(0);
    expect(editDistance('jeans', 'jenas')).toBe(1);
    expect(editDistance('maglia', 'maglie')).toBe(1);
    expect(editDistance('guanti', 'guant')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('abc', 'abcdef', 1)).toBe(2);
    expect(editDistance('abcdef', 'uvwxyz', 1)).toBe(2);
  });
});

describe('matchText', () => {
  it('ranks match tiers', () => {
    expect(matchText('jeans', 'Jeans')).toBe(MatchTier.Exact);
    expect(matchText('maglie', 'maglie calcio')).toBe(MatchTier.Words);
    expect(matchText('magl', 'maglie calcio')).toBe(MatchTier.Partial);
    expect(matchText('aglie', 'maglie calcio')).toBe(MatchTier.Partial);
    expect(matchText('calcoi', 'maglie calcio')).toBe(MatchTier.Fuzzy);
    expect(matchText('xyz', 'maglie calcio')).toBeNull();
    expect(matchText('', 'maglie')).toBeNull();
  });
});

describe('search', () => {
  it('1. finds identical garments of a box as one result, with position and boxes to move', () => {
    const [r] = search('jeans', data);
    expect(r).toMatchObject({
      kind: 'garment',
      title: 'Jeans',
      where: 'Vano basso · 40–70 cm · zona gialla · centro · 1 box da spostare',
      boxesToMove: 1,
    });
    expect(r?.group?.garments).toHaveLength(10);
  });

  it('2. is case insensitive', () => {
    expect(names('JEANS')).toEqual(['Jeans ×10 [Jeans]']);
  });

  it('3. is accent insensitive both ways (notes too)', () => {
    expect(names('citta')).toEqual(['Felpa nera oversize Nike ×1 [Riserva]']);
    expect(names('cittá')).toEqual(['Felpa nera oversize Nike ×1 [Riserva]']);
  });

  it('4. tolerates one typo in words of 5+ letters', () => {
    expect(names('pantaloncni')).toEqual([
      'Pantaloncino ×8 [Palestra]',
      'Pantaloncino calcio ×5 [Calcio]',
    ]);
  });

  it('5. finds garments by type synonyms, plurals included', () => {
    expect(names('maglie')).toEqual([
      'T-shirt ×12 [Lavoro A]',
      'T-shirt ×8 [Palestra]',
      'Maglia calcio ×15 [Calcio]',
    ]);
    expect(names('maglietta')).toEqual(['T-shirt ×12 [Lavoro A]', 'T-shirt ×8 [Palestra]']);
  });

  it('6. does not apply fuzzy matching to short words', () => {
    expect(names('jens')).toEqual([]);
  });

  it('7. finds by colour, fit and brand together', () => {
    expect(names('felpa nera oversize nike')).toEqual(['Felpa nera oversize Nike ×1 [Riserva]']);
    expect(names('felpa bianca')).toEqual([]);
  });

  it('8. matches prefixes while typing', () => {
    expect(names('pig')).toEqual(['Pigiama (completo) ×5 [Pigiami]']);
  });

  it('9. requires all query words', () => {
    expect(names('maglia calcio')).toEqual(['Maglia calcio ×15 [Calcio]']);
    expect(names('maglia neve')).toEqual([]);
  });

  it('10. searches tags', () => {
    const r = search('ricambio', data);
    expect(r[0]).toMatchObject({ field: 'tag', title: 'Felpa nera oversize Nike' });
    expect(names('lavoro')).toEqual([
      'Felpa ×8 [Lavoro A]',
      'T-shirt ×12 [Lavoro A]',
      'Pantalone ×8 [Lavoro B]',
    ]);
  });

  it('11. searches box names when no garment of that box matches', () => {
    const r = search('riserva', data);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      kind: 'box',
      title: 'Riserva',
      field: 'box',
      where: 'Vano basso · 40–70 cm · zona gialla · fondo · 2 box da spostare',
      boxesToMove: 2,
    });
  });

  it('12. searches box notes', () => {
    const d = {
      ...data,
      boxes: data.boxes.map((b) =>
        b.name === 'Neve' ? { ...b, notes: 'Anche la maschera da sci' } : b,
      ),
    };
    expect(search('maschera', d)[0]).toMatchObject({
      kind: 'box',
      field: 'notes',
      box: { name: 'Neve' },
    });
  });

  it('13. does not duplicate a box already found through its garments', () => {
    const r = search('calcio', data);
    expect(r.every((x) => x.kind === 'garment')).toBe(true);
    expect(r).toHaveLength(2);
  });

  it('14. puts exact matches first, then by accessibility', () => {
    // Felpa in Lavoro A (front, 0 moves), in Uscita (back, 2 moves), in Riserva (back, 2 moves).
    expect(names('felpa')).toEqual([
      'Felpa ×8 [Lavoro A]',
      'Felpa ×5 [Uscita invernale]',
      'Felpa nera oversize Nike ×1 [Riserva]',
    ]);
  });

  it('15. orders equal matches by boxes to move', () => {
    const r = search('pantaloncini', data);
    expect(r.map((x) => x.boxesToMove)).toEqual([0, 1]);
  });

  it('16. groups only identical garments in the same box', () => {
    const d = {
      ...data,
      garments: [
        ...data.garments,
        garment('n1', 'NE9V', { typeId: 'tshirt' }),
        garment('n2', 'NE9V', { typeId: 'tshirt', brand: 'nike' }),
        garment('n3', 'NE9V', { typeId: 'tshirt', brand: 'Nike' }),
      ],
    };
    expect(names('t-shirt', d).filter((n) => n.includes('[Neve]'))).toEqual([
      'T-shirt ×1 [Neve]',
      'T-shirt nike ×2 [Neve]',
    ]);
  });

  it('17. reports garments in boxes outside the wardrobe', () => {
    const d = {
      ...data,
      boxes: data.boxes.map((b) =>
        b.name === 'Jeans' ? { ...b, compartmentId: null, slot: null } : b,
      ),
    };
    expect(search('jeans', d)[0]).toMatchObject({ where: 'Fuori dall’armadio', boxesToMove: 0 });
  });

  it('18. empty or symbol-only query returns nothing', () => {
    expect(search('', data)).toEqual([]);
    expect(search(' ++ ', data)).toEqual([]);
  });

  it('19. searches by label', () => {
    expect(search('b3', data)[0]).toMatchObject({
      kind: 'box',
      field: 'label',
      box: { name: 'Riserva' },
    });
  });

  it('20. ignores garments in a box that does not exist; finds garments out of the boxes', () => {
    const DAY = 86_400_000;
    const d = {
      ...data,
      now: 10 * DAY,
      garments: [
        garment('o', 'GONE', { typeId: 'altro', notes: 'orfano' }),
        {
          ...garment('f', 'JE5H', {
            typeId: 'felpa',
            colorId: 'nero',
            fit: 'oversize',
            brand: 'Nike',
          }),
          location: { kind: 'out' },
          lastMovedAt: 8 * DAY,
        },
        {
          ...garment('l', 'JE5H', { typeId: 'tshirt' }),
          location: { kind: 'laundry' },
          homeBoxId: null,
        },
        { ...garment('r', 'JE5H', { typeId: 'tshirt', notes: 'x' }), location: { kind: 'ready' } },
        { ...garment('h', 'JE5H', { typeId: 'camicia' }), location: { kind: 'hanging' } },
        {
          ...garment('y', 'JE5H', { typeId: 'pigiama' }),
          location: { kind: 'out' },
          lastMovedAt: 9 * DAY,
        },
        {
          ...garment('z', 'JE5H', { typeId: 'pigiama', colorId: 'rosso' }),
          location: { kind: 'out' },
          lastMovedAt: 10 * DAY,
        },
      ] satisfies Garment[],
    } satisfies SearchData;
    expect(search('orfano', d)).toEqual([]);
    const [felpa] = search('felpa nera oversize', d);
    expect(felpa).toMatchObject({
      box: null,
      title: 'Felpa nera oversize Nike',
      where: 'È fuori da 2 giorni · di solito in B2 Jeans',
    });
    expect(search('t-shirt', d).map((r) => r.where)).toEqual([
      'È da lavare',
      'È pronto da riporre · di solito in B2 Jeans',
    ]);
    expect(search('camicia', d)[0]?.where).toBe('È appeso · di solito in B2 Jeans');
    expect(
      search('pigiama', d)
        .filter((r) => !r.box)
        .map((r) => r.where.split(' · ')[0]),
    ).toEqual(['È fuori da ieri', 'È fuori da oggi']);
  });

  it('21. "Altro" shows what the notes say', () => {
    const d = { ...data, garments: [garment('c', 'NE9V', { typeId: 'altro', notes: 'cinture' })] };
    expect(names('cinture', d)).toEqual(['Altro · cinture ×1 [Neve]']);
  });
});
