import { describe, expect, it } from 'vitest';
import { buildSeedData } from '../db/seedData';
import type { Box } from '../db/types';
import {
  comfortDistance,
  comfortZone,
  compartmentZone,
  describeAccess,
  ergonomicWarnings,
  warningsByBox,
} from './ergonomics';
import { OUTSIDE } from './positions';

const { boxes, compartments } = buildSeedData(0);
const comp = (id: string) => compartments.find((c) => c.id === id)!;
const set = (id: string, patch: Partial<Box>, list: Box[] = boxes) =>
  list.map((b) => (b.id === id ? { ...b, ...patch } : b));

describe('comfortZone', () => {
  it('splits the height of a 173 cm person into green, yellow and red', () => {
    // Boundaries: 0.25 H = 43.25, 0.5 H = 86.5, 0.75 H = 129.75, H = 173.
    expect(comfortZone(86.5)).toBe('green');
    expect(comfortZone(129.75)).toBe('green');
    expect(comfortZone(107)).toBe('green');
    expect(comfortZone(86)).toBe('yellow');
    expect(comfortZone(130)).toBe('yellow');
    expect(comfortZone(43.25)).toBe('yellow');
    expect(comfortZone(173)).toBe('yellow');
    expect(comfortZone(43)).toBe('red');
    expect(comfortZone(174)).toBe('red');
    expect(comfortZone(0)).toBe('red');
  });

  it('depends on the user height', () => {
    expect(comfortZone(140, 173)).toBe('yellow');
    expect(comfortZone(140, 190)).toBe('green');
    expect(comfortZone(180, 190)).toBe('yellow');
    expect(comfortZone(180, 160)).toBe('red');
  });

  it('uses the middle of the compartment: D1 green, A3 yellow, A2 red', () => {
    expect(compartmentZone(comp('D1'))).toBe('green');
    expect(compartmentZone(comp('B1'))).toBe('green');
    expect(compartmentZone(comp('A3'))).toBe('yellow');
    expect(compartmentZone(comp('G'))).toBe('yellow');
    expect(compartmentZone(comp('D2'))).toBe('yellow');
    expect(compartmentZone(comp('A2'))).toBe('red');
    // A taller person reaches A2 more easily.
    expect(compartmentZone(comp('A2'), 200)).toBe('yellow');
    expect(comfortDistance(comp('D1'))).toBeLessThan(comfortDistance(comp('A3')));
  });
});

describe('describeAccess', () => {
  it('builds the full phrase', () => {
    expect(describeAccess({ compartmentId: 'A3', slot: { row: 1, col: 0 } }, compartments)).toBe(
      'Vano A3 · 128–169 cm da terra · zona gialla · centro · 1 box da spostare',
    );
    expect(
      describeAccess({ compartmentId: 'D1', slot: { row: 1, col: 0 } }, compartments, 173, false),
    ).toBe('Vano D1 · 91–123 cm · zona verde · centro · 1 box da spostare');
    expect(describeAccess({ compartmentId: 'G', slot: { row: 0, col: 1 } }, compartments)).toBe(
      'Vano G (sotto gli appesi) · 128–160 cm da terra · zona gialla · davanti a destra · nessuna box da spostare',
    );
  });

  it('handles outside and unknown positions', () => {
    expect(describeAccess(OUTSIDE, compartments)).toBe('Fuori dall’armadio');
    expect(describeAccess({ compartmentId: 'X', slot: { row: 0, col: 0 } }, compartments)).toBe(
      'Posizione sconosciuta',
    );
  });
});

describe('ergonomicWarnings', () => {
  it('seed data only warns about the daily box behind another one', () => {
    const w = ergonomicWarnings(boxes, compartments, { season: 'winter' });
    expect(w).toEqual([
      {
        boxId: 'LF8D',
        kind: 'daily-not-front',
        message: 'Box di uso quotidiano non davanti: ogni volta devi spostarne 1.',
      },
    ]);
    expect(ergonomicWarnings(boxes, compartments, { season: 'summer' })).toHaveLength(1);
  });

  it('warns about a daily box in a red zone, above the head or too low', () => {
    const high = ergonomicWarnings(set('UI8W', { frequency: 'daily' }), compartments);
    expect(high.find((w) => w.boxId === 'UI8W')).toMatchObject({
      kind: 'daily-red-zone',
      message: 'Box di uso quotidiano in zona rossa (171–212 cm da terra): sopra la testa.',
    });
    // D2 (48–89 cm) is below a quarter of the height only for a giant: the function is pure.
    const tall = ergonomicWarnings(boxes, compartments, { userHeightCm: 300 });
    expect(tall.find((w) => w.boxId === 'LB6R')?.message).toContain('troppo in basso');
    // A taller person reaches A2: no red zone.
    expect(
      ergonomicWarnings(set('UI8W', { frequency: 'daily' }), compartments, {
        userHeightCm: 200,
      }).filter((w) => w.kind === 'daily-red-zone'),
    ).toEqual([]);
  });

  it('warns about a daily box at the back, with the number of boxes to move', () => {
    const w = ergonomicWarnings(set('NE9V', { frequency: 'daily' }), compartments);
    expect(w.find((x) => x.boxId === 'NE9V')?.message).toBe(
      'Box di uso quotidiano non davanti: ogni volta devi spostarne 2.',
    );
  });

  it('warns about a rare box in the best spot while a busier one sits worse', () => {
    // Pigiami (daily) and Riserva casa (rare) swap places in B1.
    let list = set('PI2T', { slot: { row: 1, col: 0 } });
    list = set('RI4Z', { slot: { row: 0, col: 0 } }, list);
    const w = ergonomicWarnings(list, compartments).find((x) => x.boxId === 'RI4Z');
    expect(w).toMatchObject({ kind: 'rare-in-best-spot' });
    expect(w?.message).toMatch(
      /^Box usata di rado nel posto più comodo \(zona verde, davanti\): «.+» è usata più spesso/,
    );
    expect(w?.message).toContain('Valuta uno scambio.');
  });

  it('warns about an out-of-season box in the best spot, only in the opposite season', () => {
    // A small winter box at the front of D1, in place of «Lavoro · maglie».
    let list = set('LA4X', { compartmentId: null, slot: null });
    list = set('CA3M', { season: 'winter', compartmentId: 'D1', slot: { row: 0, col: 0 } }, list);
    const summer = ergonomicWarnings(list, compartments, { season: 'summer' }).find(
      (x) => x.boxId === 'CA3M',
    );
    expect(summer?.message).toMatch(/^Box fuori stagione nel posto più comodo/);
    expect(
      ergonomicWarnings(list, compartments, { season: 'winter' }).some((x) => x.boxId === 'CA3M'),
    ).toBe(false);
    // In transition months nothing is out of season.
    expect(ergonomicWarnings(list, compartments).some((x) => x.boxId === 'CA3M')).toBe(false);
  });

  it('does not suggest a swap between incompatible models', () => {
    // Only large boxes sit in worse places: a small rare box in the best spot gets no warning.
    const onlyLarge = boxes
      .filter((b) => b.model === 'L' || b.id === 'RI4Z')
      .map((b) =>
        b.id === 'RI4Z'
          ? { ...b, slot: { row: 0, col: 0 } }
          : { ...b, frequency: 'daily' as const },
      );
    expect(
      ergonomicWarnings(onlyLarge, compartments).some((w) => w.kind === 'rare-in-best-spot'),
    ).toBe(false);
  });

  it('ignores boxes outside the wardrobe and groups warnings by box', () => {
    const list = set('NE9V', { frequency: 'daily', compartmentId: null, slot: null });
    expect(ergonomicWarnings(list, compartments).some((w) => w.boxId === 'NE9V')).toBe(false);
    const map = warningsByBox(ergonomicWarnings(set('UF3P', { frequency: 'daily' }), compartments));
    expect(map.get('UF3P')?.map((w) => w.kind)).toEqual(['daily-not-front', 'daily-red-zone']);
  });
});
