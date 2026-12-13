import { describe, expect, it } from 'vitest';
import { buildLegacyV2Data as buildSeedData } from '../test/legacySeed';
import type { Item } from '../db/types';
import { MatchTier, matchText, search, type SearchData } from './search';
import { editDistance, normalizeText, words } from './text';

const seed = buildSeedData(0);
const extraItems: Item[] = [
  { id: 'x1', boxId: 'RI4Z', name: 'Felpa città', quantity: 1, tags: ['ricambio'], updatedAt: 0 },
];
const data: SearchData = { ...seed, items: [...seed.items, ...extraItems] };
const names = (q: string, d: SearchData = data) =>
  search(q, d).map((r) => (r.item ? r.item.name : `[${r.box.name}]`));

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
  it('1. finds jeans with position and boxes to move', () => {
    const [r] = search('jeans', data);
    expect(r).toMatchObject({
      kind: 'item',
      where: 'Vano basso · 40–70 cm · zona gialla · centro · 1 box da spostare',
      boxesToMove: 1,
    });
    expect(r?.item?.name).toBe('jeans');
  });

  it('2. is case insensitive', () => {
    expect(names('JEANS')[0]).toBe('jeans');
  });

  it('3. is accent insensitive both ways', () => {
    expect(names('citta')).toEqual(['Felpa città']);
    expect(names('cittá')).toEqual(['Felpa città']);
  });

  it('4. tolerates one typo in words of 5+ letters', () => {
    expect(names('pantaloncni')).toEqual(['pantaloncini palestra', 'pantaloncini calcio']);
  });

  it('5. tolerates a transposition', () => {
    expect(names('maglei')).toContain('maglie lavoro');
  });

  it('6. does not apply fuzzy matching to short words', () => {
    expect(names('jens')).toEqual([]);
  });

  it('7. singular matches plural by typo tolerance', () => {
    expect(names('maglia')).toEqual(
      expect.arrayContaining(['maglie palestra', 'maglie calcio', 'maglie lavoro']),
    );
  });

  it('8. matches prefixes while typing', () => {
    expect(names('pig')).toEqual(['pigiami (pantalone + maglia)']);
  });

  it('9. requires all query words', () => {
    expect(names('maglie calcio')).toEqual(['maglie calcio']);
    expect(names('maglie neve')).toEqual([]);
  });

  it('10. searches tags', () => {
    const r = search('ricambio', data);
    expect(r[0]).toMatchObject({ field: 'tag', item: { name: 'Felpa città' } });
  });

  it('11. searches box names when no item of that box matches', () => {
    const r = search('riserva', data);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      kind: 'box',
      field: 'box',
      where: 'Vano basso · 40–70 cm · zona gialla · fondo · 2 box da spostare',
      boxesToMove: 2,
    });
  });

  it('12. searches notes', () => {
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

  it('13. does not duplicate a box already found through its items', () => {
    const r = search('calcio', data);
    expect(r.every((x) => x.kind === 'item')).toBe(true);
    expect(r).toHaveLength(2);
  });

  it('14. puts exact matches first, then by accessibility', () => {
    // "felpe" is a whole word in "felpe lavoro" (front, 0 moves) and "felpe per uscire" (back, 2 moves);
    // "Felpa città" only matches with a typo.
    expect(names('felpe')).toEqual(['felpe lavoro', 'felpe per uscire', 'Felpa città']);
  });

  it('15. orders equal matches by boxes to move', () => {
    const r = search('pantaloncini', data);
    expect(r.map((x) => x.boxesToMove)).toEqual([0, 1]);
  });

  it('16. exact full-name match beats word match', () => {
    const d = {
      ...data,
      items: [
        ...data.items,
        { id: 'x2', boxId: 'NE9V', name: 'maglie', quantity: 1, tags: [], updatedAt: 0 },
      ],
    };
    expect(names('maglie', d)[0]).toBe('maglie');
  });

  it('17. reports items in boxes outside the wardrobe', () => {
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

  it('20. ignores items whose box does not exist', () => {
    const d = {
      ...data,
      items: [{ id: 'o', boxId: 'GONE', name: 'orfano', quantity: 1, tags: [], updatedAt: 0 }],
    };
    expect(search('orfano', d)).toEqual([]);
  });

  it('21. ties at same tier and moves prefer the more comfortable compartment', () => {
    // Palestra (alto, davanti) vs Lavoro A (medio, davanti): both 0 moves; medio is closer to 100 cm.
    // Pigiami matches "maglia" only with a typo, so it comes last.
    const r = search('maglie', data).filter((x) => x.boxesToMove === 0);
    expect(r.map((x) => x.box.name)).toEqual(['Lavoro A', 'Palestra', 'Pigiami']);
  });
});
