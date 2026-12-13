import { describe, expect, it } from 'vitest';
import type { Box, Compartment, Wardrobe } from '../db/types';
import {
  boxesIn,
  compartmentsOf,
  resolveActiveWardrobe,
  sortWardrobes,
  withWardrobeNames,
} from './wardrobes';

const W: Wardrobe[] = [
  { id: 'W2', name: 'Ingresso', createdAt: 200 },
  { id: 'W1', name: 'Armadio camera' },
  { id: 'W3', name: 'Cantina', createdAt: 100 },
];
const comp = (id: string, wardrobeId: string, order: number): Compartment => ({
  id,
  wardrobeId,
  order,
  name: `Vano ${id}`,
  heightFromFloorCm: [0, 10],
  innerSizeCm: { width: 1, height: 1, depth: 1 },
  openingWidthCm: 1,
  code: id,
  available: true,
  pocket: null,
  rows: 3,
  cols: 1,
  boxModel: null,
  slots: 3,
});
const C = [comp('V3', 'W1', 2), comp('V1', 'W1', 0), comp('VX', 'W2', 1)];
const box = (id: string, compartmentId: string | null) =>
  ({ id, compartmentId, slot: compartmentId ? { row: 0, col: 0 } : null }) as Box;

describe('wardrobes', () => {
  it('sorts by creation, the seeded one first', () => {
    expect(sortWardrobes(W).map((w) => w.id)).toEqual(['W1', 'W3', 'W2']);
  });

  it('resolves the active wardrobe with a fallback to the first', () => {
    expect(resolveActiveWardrobe(W, 'W2')?.id).toBe('W2');
    expect(resolveActiveWardrobe(W, 'gone')?.id).toBe('W1');
    expect(resolveActiveWardrobe(W, undefined)?.id).toBe('W1');
    expect(resolveActiveWardrobe([], 'W1')).toBeUndefined();
  });

  it('filters compartments by wardrobe, in order', () => {
    expect(compartmentsOf(C, 'W1').map((c) => c.id)).toEqual(['V1', 'V3']);
    expect(compartmentsOf(C, 'W3')).toEqual([]);
  });

  it('keeps boxes of the wardrobe plus those outside', () => {
    const boxes = [box('a', 'V1'), box('b', 'VX'), box('c', null)];
    expect(boxesIn(boxes, compartmentsOf(C, 'W1')).map((b) => b.id)).toEqual(['a', 'c']);
  });

  it('prefixes compartment names only with more than one wardrobe', () => {
    expect(withWardrobeNames(C, W.slice(1, 2)).map((c) => c.name)).toEqual([
      'Vano V3',
      'Vano V1',
      'Vano VX',
    ]);
    expect(withWardrobeNames(C, W).map((c) => c.name)).toEqual([
      'Armadio camera · Vano V3',
      'Armadio camera · Vano V1',
      'Ingresso · Vano VX',
    ]);
  });
});
