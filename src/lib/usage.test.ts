import { describe, expect, it } from 'vitest';
import type { Box, Compartment, Garment, GarmentMove } from '../db/types';
import {
  MOVE_ADVICE,
  activityLine,
  boxActivity,
  busyBoxes,
  distribution,
  mostUsed,
  neverWithdrawn,
} from './usage';
import { DAY_MS } from './time';

const NOW = 400 * DAY_MS;
const g = (id: string, extra: Partial<Garment> = {}): Garment => ({
  id,
  typeId: 'felpa',
  colorId: 'nero',
  tags: [],
  homeBoxId: 'A',
  location: { kind: 'box', boxId: 'A' },
  incomplete: false,
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});
let n = 0;
const m = (
  action: GarmentMove['action'],
  garmentId: string,
  at: number,
  box = 'A',
): GarmentMove => ({
  id: `m${n++}`,
  garmentId,
  action,
  ...(action === 'withdraw' ? { fromBoxId: box } : {}),
  ...(action === 'deposit' ? { toBoxId: box } : {}),
  at,
});

const garments = [
  g('f1'),
  g('f2'),
  g('j1', { typeId: 'jeans', colorId: 'blu', brand: 'Levi’s' }),
  g('t1', { typeId: 'tshirt', colorId: null, brand: 'levi’s' }),
  g('new', { typeId: 'tshirt', createdAt: NOW - 10 * DAY_MS }),
];
const moves = [
  m('withdraw', 'f1', NOW - 1 * DAY_MS),
  m('deposit', 'f1', NOW - 1 * DAY_MS + 1000),
  m('withdraw', 'f2', NOW - 2 * DAY_MS),
  m('withdraw', 'j1', NOW - 40 * DAY_MS),
  m('withdraw', 't1', NOW - 300 * DAY_MS),
  m('relocate', 'f1', NOW),
];

describe('attività e uso', () => {
  it('boxActivity counts the last 30 days', () => {
    expect(boxActivity(moves, 'A', NOW)).toEqual({ withdrawals: 2, deposits: 1 });
    expect(boxActivity(moves, 'B', NOW)).toEqual({ withdrawals: 0, deposits: 0 });
    expect(activityLine(0)).toBe('Ultimi 30 giorni: nessun prelievo');
    expect(activityLine(1)).toBe('Ultimi 30 giorni: 1 prelievo');
    expect(activityLine(4)).toBe('Ultimi 30 giorni: 4 prelievi');
  });

  it('mostUsed counts identical garments together', () => {
    expect(mostUsed(garments, moves).map((r) => [r.group.sample.id, r.withdrawals])).toEqual([
      ['f1', 2],
      ['j1', 1],
      ['t1', 1],
    ]);
    expect(mostUsed(garments, moves, undefined, 1)).toHaveLength(1);
  });

  it('neverWithdrawn: 6 months, only garments owned for that long', () => {
    expect(neverWithdrawn(garments, moves, NOW).map((x) => x.sample.id)).toEqual(['t1']);
  });

  it('distribution by type, colour and brand', () => {
    const d = distribution(garments);
    expect(d.types.map((b) => [b.label, b.count])).toEqual([
      ['Felpa', 2],
      ['T-shirt', 2],
      ['Jeans', 1],
    ]);
    expect(d.colors[0]).toMatchObject({ label: 'Nero', count: 3, hex: expect.any(String) });
    expect(d.colors.find((b) => b.label === 'Senza colore')).not.toHaveProperty('hex');
    expect(d.brands.map((b) => [b.label, b.count])).toEqual([
      ['Senza marca', 3],
      ['Levi’s', 2],
    ]);
  });
});

describe('busyBoxes', () => {
  const comp = (id: string, h: [number, number]) =>
    ({ id, heightFromFloorCm: h, rows: 2, cols: 1 }) as Compartment;
  const box = (id: string, label: string, compartmentId: string | null, row = 0) =>
    ({ id, label, name: id, compartmentId, slot: compartmentId ? { row, col: 0 } : null }) as Box;
  const compartments = [comp('green', [90, 125]), comp('high', [170, 200])];
  const boxes = [
    box('A', 'A1', 'green'),
    box('B', 'B1', 'high'),
    box('C', 'C1', 'green', 1),
    box('D', 'D1', null),
    box('E', 'E1', 'green'),
  ];
  it('one opening per moment; advice for hard-to-reach boxes', () => {
    const list = [
      m('withdraw', 'x', NOW - 1000, 'A'),
      m('withdraw', 'y', NOW - 1000, 'A'),
      m('withdraw', 'x', NOW - 2000, 'A'),
      m('deposit', 'x', NOW - 3000, 'B'),
      m('withdraw', 'x', NOW - 4000, 'C'),
      m('withdraw', 'x', NOW - 5000, 'D'),
      m('withdraw', 'x', NOW - 60 * DAY_MS, 'E'),
      m('relocate', 'x', NOW, 'E'),
    ];
    expect(
      busyBoxes(boxes, compartments, list, NOW).map((b) => [b.box.id, b.opens, b.zone, b.advice]),
    ).toEqual([
      ['A', 2, 'green', null],
      ['B', 1, 'red', MOVE_ADVICE],
      ['C', 1, 'green', MOVE_ADVICE],
      ['D', 1, null, null],
    ]);
  });
});
