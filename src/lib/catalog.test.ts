import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATALOGS,
  DEFAULT_COLORS,
  DEFAULT_TYPES,
  OTHER_TYPE_ID,
  TYPE_GROUPS,
  colorAdjective,
  normalizeCatalogs,
  normalizeTerm,
  swatchBackground,
  tagWord,
  termWords,
  typeFromItemName,
} from './catalog';

describe('catalogo predefinito', () => {
  it('ha i tipi richiesti, raggruppati, con un’icona', () => {
    const byGroup = (g: string) => DEFAULT_TYPES.filter((t) => t.group === g).map((t) => t.name);
    expect(byGroup('Parte superiore')).toEqual([
      'T-shirt',
      'Maglia tecnica',
      'Polo',
      'Camicia',
      'Felpa',
      'Felpa con zip',
      'Maglione',
      'Lupetto',
    ]);
    expect(byGroup('Parte inferiore')).toEqual([
      'Pantalone',
      'Jeans',
      'Pantalone tuta',
      'Pantaloncino',
    ]);
    expect(byGroup('Sport')).toEqual(['Maglia calcio', 'Pantaloncino calcio']);
    expect(byGroup('Casa')).toEqual(['Pigiama (completo)']);
    expect(byGroup('Capispalla')).toEqual(['Giacca', 'Cappotto', 'Giubbotto']);
    expect(byGroup('Neve')).toEqual(['Pantalone neve', 'Guanti', 'Calzettoni']);
    expect(byGroup('Altro')).toEqual(['Calze', 'Intimo', 'Accessorio', 'Altro']);
    expect(new Set(DEFAULT_TYPES.map((t) => t.group))).toEqual(new Set(TYPE_GROUPS));
    expect(new Set(DEFAULT_TYPES.map((t) => t.id)).size).toBe(DEFAULT_TYPES.length);
  });

  it('ha 20 colori con campione', () => {
    expect(DEFAULT_COLORS).toHaveLength(20);
    for (const c of DEFAULT_COLORS) expect(c.hex).toMatch(/^(#[0-9a-f]{6}|multi)$/i);
    expect(new Set(DEFAULT_COLORS.map((c) => c.id)).size).toBe(20);
  });
});

describe('mappa delle parole chiave (nomi dei vecchi capi)', () => {
  it.each([
    ['maglie lavoro', 'tshirt', ['lavoro']],
    ['felpe per uscire', 'felpa', ['uscita']],
    ['jeans', 'jeans', []],
    ['pantaloni lavoro', 'pantalone', ['lavoro']],
    ['felpe lavoro', 'felpa', ['lavoro']],
    ['pigiami (pantalone + maglia)', 'pigiama', []],
    ['maglioni', 'maglione', []],
    ['maglie palestra', 'tshirt', ['palestra']],
    ['pantaloncini palestra', 'pantaloncino', ['palestra']],
    ['maglie calcio', 'maglia-calcio', []],
    ['pantaloncini calcio', 'pantaloncino-calcio', []],
    ['pantalone neve', 'pantalone-neve', []],
    ['calzini neve', 'calzettoni', []],
    ['guanti neve', 'guanti', []],
    ['T-Shirt sera', 'tshirt', ['uscita']],
    ['Felpe con zip', 'felpa-zip', []],
    ['Maglie tecniche corsa', 'maglia-tecnica', ['corsa']],
  ])('«%s» → %s', (name, typeId, tags) => {
    expect(typeFromItemName(name)).toEqual({ typeId, tags, recognized: true });
  });

  it('nomi non riconosciuti → Altro, con le parole di contesto come tag', () => {
    expect(typeFromItemName('scarpe da mare')).toEqual({
      typeId: OTHER_TYPE_ID,
      tags: ['mare'],
      recognized: false,
    });
    expect(typeFromItemName('')).toEqual({ typeId: 'altro', tags: [], recognized: false });
  });
});

describe('helper', () => {
  it('normalizza termini e parole', () => {
    expect(normalizeTerm('  T-Shirt Città! ')).toBe('t shirt citta');
    expect(termWords('Felpa, NERA')).toEqual(['felpa', 'nera']);
    expect(termWords(' ')).toEqual([]);
  });

  it('accorda il colore al nome', () => {
    expect(colorAdjective('Nero', 'fs')).toBe('nera');
    expect(colorAdjective('Nero', 'mp')).toBe('neri');
    expect(colorAdjective('Rosso', 'fp')).toBe('rosse');
    expect(colorAdjective('Bianco', 'mp')).toBe('bianchi');
    expect(colorAdjective('Grigio chiaro', 'fs')).toBe('grigia chiara');
    expect(colorAdjective('Blu navy', 'fs')).toBe('blu navy');
    expect(colorAdjective('Verde', 'mp')).toBe('verde');
  });

  it('riconosce le parole di contesto', () => {
    expect(tagWord('uscire')).toBe('uscita');
    expect(tagWord('ufficio')).toBe('lavoro');
    expect(tagWord('toString')).toBeUndefined();
  });

  it('normalizza i cataloghi salvati', () => {
    expect(normalizeCatalogs(undefined)).toEqual(DEFAULT_CATALOGS);
    expect(normalizeCatalogs({ types: [{ id: 1 }], colors: 'x' })).toEqual(DEFAULT_CATALOGS);
    const mine = normalizeCatalogs({
      types: [{ id: 'kimono', name: 'Kimono', group: 'Casa', icon: 'moon', synonyms: [] }],
      colors: [{ id: 'oro', name: 'Oro', hex: '#d4af37', synonyms: [] }],
    });
    expect(mine.types.map((t) => t.id)).toEqual(['kimono', 'altro']);
    expect(mine.colors.map((c) => c.id)).toEqual(['oro']);
  });
});

describe('swatchBackground', () => {
  it('usa il colore o una ruota per la fantasia', () => {
    expect(swatchBackground({ hex: '#000000' })).toBe('#000000');
    expect(swatchBackground({ hex: 'multi' })).toMatch(/^conic-gradient/);
  });
});
