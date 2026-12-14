import { describe, expect, it } from 'vitest';
import type { Box, Compartment, Garment } from '../db/types';
import { buildSeedData } from '../db/seedData';
import {
  NO_FILTERS,
  boxPlace,
  depositCandidates,
  homeConflicts,
  movedMessage,
  putBackSummary,
  describeLocation,
  describeMove,
  facetCounts,
  filterGarments,
  incompleteCount,
  inventorySections,
  knownBrands,
  summarize,
  summaryLine,
  type InventoryFilters,
} from './inventory';
import { DAY_MS } from './time';

const seed = buildSeedData(0);
const g = (id: string, extra: Partial<Garment> = {}): Garment => ({
  id,
  typeId: 'felpa',
  colorId: null,
  tags: [],
  homeBoxId: 'CA3M',
  location: { kind: 'box', boxId: 'CA3M' },
  incomplete: false,
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});
const list: Garment[] = [
  g('1', { colorId: 'nero', fit: 'oversize', brand: 'Nike' }),
  g('2', { colorId: 'nero', fit: 'oversize', brand: 'nike' }),
  g('3', { colorId: 'bianco', fit: 'slim', brand: 'Adidas', location: { kind: 'out' } }),
  g('4', { typeId: 'jeans', colorId: 'blu', color2Id: 'nero', location: { kind: 'laundry' } }),
  g('5', { typeId: 'tshirt', tags: ['lavoro'], incomplete: true, notes: 'regalo di Anna' }),
  g('6', { typeId: 'altro', notes: 'cinture', location: { kind: 'hanging' } }),
  g('7', { typeId: 'tshirt', location: { kind: 'box', boxId: 'JE5H' }, size: 'XL' }),
];
const f = (x: Partial<InventoryFilters>): InventoryFilters => ({ ...NO_FILTERS, ...x });
const ids = (x: Garment[]) => x.map((y) => y.id);

describe('filtri', () => {
  it('ricerca in linguaggio naturale: catalogo, poi marca, note, tag e taglia', () => {
    expect(ids(filterGarments(list, f({ query: 'felpa nera oversize' })))).toEqual(['1', '2']);
    expect(ids(filterGarments(list, f({ query: 'felpe NIKE' })))).toEqual(['1', '2']);
    expect(ids(filterGarments(list, f({ query: 'nero' })))).toEqual(['1', '2', '4']);
    expect(ids(filterGarments(list, f({ query: 'anna' })))).toEqual(['5']);
    expect(ids(filterGarments(list, f({ query: 'maglie da lavoro' })))).toEqual(['5']);
    expect(ids(filterGarments(list, f({ query: 'cint' })))).toEqual(['6']);
    expect(ids(filterGarments(list, f({ query: 'xl' })))).toEqual(['7']);
    expect(ids(filterGarments(list, f({ query: 'slim' })))).toEqual(['3']);
    expect(filterGarments(list, f({ query: 'felpa rossa' }))).toEqual([]);
  });

  it('i chip si combinano: OR nella stessa riga, AND tra righe', () => {
    expect(ids(filterGarments(list, f({ typeIds: ['felpa', 'jeans'] })))).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(ids(filterGarments(list, f({ typeIds: ['felpa'], colorIds: ['nero'] })))).toEqual([
      '1',
      '2',
    ]);
    expect(ids(filterGarments(list, f({ brands: ['NIKE'] })))).toEqual(['1', '2']);
    expect(ids(filterGarments(list, f({ locations: ['out', 'laundry'] })))).toEqual(['3', '4']);
    expect(ids(filterGarments(list, f({ boxIds: ['JE5H'] })))).toEqual(['7']);
    expect(ids(filterGarments(list, f({ fits: ['slim'] })))).toEqual(['3']);
    expect(ids(filterGarments(list, f({ incomplete: true })))).toEqual(['5']);
  });

  it('conteggi dal vivo: ogni riga ignora la propria scelta e rispetta le altre', () => {
    const filters = f({ typeIds: ['felpa'], colorIds: ['nero'] });
    expect(Object.fromEntries(facetCounts(list, filters, 'typeIds'))).toEqual({
      felpa: 2,
      jeans: 1,
    });
    expect(Object.fromEntries(facetCounts(list, filters, 'colorIds'))).toEqual({
      nero: 2,
      bianco: 1,
    });
    expect(Object.fromEntries(facetCounts(list, filters, 'brands'))).toEqual({ nike: 2 });
    expect(Object.fromEntries(facetCounts(list, NO_FILTERS, 'locations'))).toEqual({
      box: 4,
      out: 1,
      laundry: 1,
      hanging: 1,
    });
    expect(incompleteCount(list, NO_FILTERS)).toBe(1);
    expect(incompleteCount(list, f({ typeIds: ['felpa'] }))).toBe(0);
  });

  it('marche note, le più usate prima, scritte come la prima volta', () => {
    expect(knownBrands([...list, g('x', { brand: ' ' })])).toEqual(['Nike', 'Adidas']);
  });
});

describe('riepilogo e posizioni', () => {
  it('riga di riepilogo', () => {
    const s = summarize(list);
    expect(s).toEqual({ total: 7, inBoxes: 4, out: 1, laundry: 1, ready: 0, hanging: 1 });
    expect(summaryLine(s)).toBe('7 capi · 4 nelle box · 1 fuori · 1 da lavare · 1 appeso');
    expect(
      summaryLine({ total: 142, inBoxes: 118, out: 9, laundry: 6, ready: 2, hanging: 9 }),
    ).toBe('142 capi · 118 nelle box · 9 fuori · 6 da lavare · 2 da riporre · 9 appesi');
    expect(summaryLine(summarize([]))).toBe('0 capi');
  });

  it('posizione in chiaro', () => {
    const boxes = seed.boxes;
    const comps = seed.compartments;
    const now = 10 * DAY_MS;
    expect(describeLocation(g('a'), boxes, comps, now)).toBe('A3 · centro');
    expect(
      describeLocation(g('a', { location: { kind: 'box', boxId: 'X' } }), boxes, comps, now),
    ).toBe('Box eliminata');
    const out = (at: number) =>
      describeLocation(g('a', { location: { kind: 'out' }, lastMovedAt: at }), boxes, comps, now);
    expect(out(now)).toBe('Fuori da oggi');
    expect(out(now - DAY_MS)).toBe('Fuori da ieri');
    expect(out(now - 2 * DAY_MS)).toBe('Fuori da 2 giorni');
    expect(describeLocation(g('a', { location: { kind: 'laundry' } }), boxes, comps, now)).toBe(
      'Da lavare',
    );
    expect(describeLocation(g('a', { location: { kind: 'ready' } }), boxes, comps, now)).toBe(
      'Pronto da riporre',
    );
    expect(describeLocation(g('a', { location: { kind: 'hanging' } }), boxes, comps, now)).toBe(
      'Appeso',
    );
    const outside: Box = { ...boxes[0]!, label: 'N1', compartmentId: null, slot: null };
    expect(boxPlace(outside, comps as Compartment[])).toBe('N1 · fuori dall’armadio');
  });

  it('storico in chiaro', () => {
    const boxes = [{ id: 'CA3M', label: 'A3·1', name: 'Calcio' }];
    expect(describeMove({ action: 'withdraw', fromBoxId: 'CA3M' }, boxes)).toBe(
      'Prelevato da A3·1 Calcio',
    );
    expect(describeMove({ action: 'withdraw' }, boxes)).toBe('Preso');
    expect(describeMove({ action: 'deposit', toBoxId: 'GONE' }, boxes)).toBe(
      'Depositato in una box eliminata',
    );
    expect(describeMove({ action: 'laundry' }, boxes)).toBe('Messo tra i capi da lavare');
    expect(describeMove({ action: 'washed' }, boxes)).toBe('Lavato, pronto da riporre');
    expect(describeMove({ action: 'hang' }, boxes)).toBe('Appeso');
    expect(describeMove({ action: 'relocate', toBoxId: 'CA3M' }, boxes)).toBe(
      'Nuova box di casa: A3·1 Calcio',
    );
    expect(describeMove({ action: 'relocate' }, boxes)).toBe('Senza box di casa');
  });
});

describe('sezioni per tipo', () => {
  it('ordine del catalogo, gruppi uguali nello stesso posto', () => {
    const sections = inventorySections(list);
    expect(sections.map((s) => [s.typeId, s.count])).toEqual([
      ['tshirt', 2],
      ['felpa', 3],
      ['jeans', 1],
      ['altro', 1],
    ]);
    // Sorted by title: "Felpa bianca…" before "Felpa nera…".
    expect(sections[1]!.groups.map((x) => x.garments.map((y) => y.id))).toEqual([
      ['3'],
      ['1', '2'],
    ]);
    // Same T-shirt in two boxes: two rows.
    expect(sections[0]!.groups).toHaveLength(2);
  });
});

describe('prelievi e depositi', () => {
  it('movedMessage agrees with the number', () => {
    expect(movedMessage(1, 'prelevato', 'prelevati')).toBe('1 capo prelevato');
    expect(movedMessage(3, 'prelevato', 'prelevati')).toBe('3 capi prelevati');
  });

  it('depositCandidates: home box first, ready before out, nothing already in a box', () => {
    const items = [
      g('a', { location: { kind: 'out' } }),
      g('b', { location: { kind: 'laundry' } }),
      g('c', { location: { kind: 'ready' } }),
      g('d', { location: { kind: 'out' }, homeBoxId: 'JE5H' }),
      g('e', { location: { kind: 'ready' }, homeBoxId: null }),
      g('f'),
    ];
    const r = depositCandidates(items, 'CA3M');
    expect(ids(r.home)).toEqual(['c', 'a', 'b']);
    expect(ids(r.others)).toEqual(['e', 'd']);
  });

  it('homeConflicts groups the garments that live in another box', () => {
    const items = [
      g('a'),
      g('b', { homeBoxId: 'JE5H' }),
      g('c', { homeBoxId: null }),
      g('d', { homeBoxId: 'JE5H' }),
    ];
    expect([...homeConflicts(items, 'CA3M')].map(([k, v]) => [k, ids(v)])).toEqual([
      ['JE5H', ['b', 'd']],
    ]);
  });

  it('putBackSummary uses the box labels', () => {
    const boxes = [
      { id: 'JE5H', label: 'D1·1' },
      { id: 'CA3M', label: 'A3·0' },
    ];
    expect(
      putBackSummary(
        [
          { boxId: 'JE5H', count: 2 },
          { boxId: 'CA3M', count: 1 },
          { boxId: 'GONE', count: 1 },
        ],
        boxes,
      ),
    ).toBe('D1·1: 2 capi, A3·0: 1 capo, GONE: 1 capo');
  });
});
