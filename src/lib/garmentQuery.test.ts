import { describe, expect, it } from 'vitest';
import { parseGarmentQuery, parseQuickGarment } from './garmentQuery';

describe('parseGarmentQuery', () => {
  it('legge tipo, colore e vestibilità in linguaggio naturale', () => {
    expect(parseGarmentQuery('felpa nera oversize')).toEqual({
      typeIds: ['felpa'],
      colorIds: ['nero'],
      fits: ['oversize'],
      tags: [],
      rest: [],
    });
    expect(parseGarmentQuery('Jeans blu navy SLIM')).toMatchObject({
      typeIds: ['jeans'],
      colorIds: ['blu-navy'],
      fits: ['slim'],
    });
  });

  it('plurali, sinonimi, parole vuote, tag e resto (per marca e note)', () => {
    expect(parseGarmentQuery('magliette bianche da lavoro Nike')).toEqual({
      typeIds: ['tshirt'],
      colorIds: ['bianco'],
      fits: [],
      tags: ['lavoro'],
      rest: ['nike'],
    });
    expect(parseGarmentQuery('')).toEqual({
      typeIds: [],
      colorIds: [],
      fits: [],
      tags: [],
      rest: [],
    });
  });

  it('la frase più lunga vince e le parole non si riusano', () => {
    expect(parseGarmentQuery('pantaloni da neve').typeIds).toEqual(['pantalone-neve']);
    expect(parseGarmentQuery('felpa con zip grigio chiaro')).toMatchObject({
      typeIds: ['felpa-zip'],
      colorIds: ['grigio-chiaro'],
    });
  });
});

describe('parseQuickGarment', () => {
  it('quantità, marca con le maiuscole come scritte, tag', () => {
    expect(parseQuickGarment('5 t-shirt nere regular Nike #sport')).toEqual({
      typeId: 'tshirt',
      colorId: 'nero',
      fit: 'regular',
      brand: 'Nike',
      tags: ['sport'],
      quantity: 5,
      text: 't-shirt nere regular Nike',
    });
    expect(parseQuickGarment('felpa The North Face ×2')).toMatchObject({
      typeId: 'felpa',
      brand: 'The North Face',
      quantity: 2,
    });
  });

  it('senza tipo riconosciuto non inventa la marca', () => {
    expect(parseQuickGarment('ombrello rosso')).toEqual({
      typeId: null,
      colorId: 'rosso',
      tags: [],
      quantity: 1,
      text: 'ombrello rosso',
    });
    expect(parseQuickGarment('   ')).toBeNull();
  });
});
