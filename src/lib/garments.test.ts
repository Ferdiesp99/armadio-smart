import { describe, expect, it } from 'vitest';
import type { Garment, Item } from '../db/types';
import {
  MAX_ITEM_QUANTITY,
  boxIdOf,
  countByBox,
  countMismatches,
  describeGarment,
  garmentTitle,
  groupGarments,
  identityKey,
  itemsToGarments,
  sameLocation,
  typeOf,
} from './garments';

const item = (id: string, boxId: string, name: string, quantity: number, tags: string[] = []) =>
  ({ id, boxId, name, quantity, tags, updatedAt: 3 }) satisfies Item;

const g = (id: string, extra: Partial<Garment> = {}): Garment => ({
  id,
  typeId: 'felpa',
  colorId: null,
  tags: [],
  homeBoxId: 'B',
  location: { kind: 'box', boxId: 'B' },
  incomplete: false,
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});

describe('itemsToGarments', () => {
  it('ogni capo diventa N capi singoli da completare, nella sua box', () => {
    const out = itemsToGarments(
      [item('a', 'B1', 'maglie lavoro', 3, ['blu']), item('b', 'B2', 'scarpe', 1)],
      10,
    );
    expect(out.map((x) => x.id)).toEqual(['a-1', 'a-2', 'a-3', 'b-1']);
    expect(out[0]).toEqual({
      id: 'a-1',
      typeId: 'tshirt',
      colorId: null,
      tags: ['lavoro', 'blu'],
      homeBoxId: 'B1',
      location: { kind: 'box', boxId: 'B1' },
      incomplete: true,
      createdAt: 10,
      updatedAt: 3,
    });
    expect(out[3]).toMatchObject({ typeId: 'altro', notes: 'scarpe' });
  });

  it('quantità 0, negative o enormi', () => {
    expect(itemsToGarments([item('z', 'B', 'jeans', 0), item('n', 'B', 'jeans', -2)], 0)).toEqual(
      [],
    );
    expect(itemsToGarments([item('h', 'B', 'jeans', 5000)], 0)).toHaveLength(MAX_ITEM_QUANTITY);
  });
});

describe('conteggi', () => {
  it('conta i capi per box e trova le box che non tornano', () => {
    const items = [item('a', 'B1', 'jeans', 2), item('b', 'B2', 'jeans', 1)];
    const garments = itemsToGarments(items, 0);
    expect(countByBox(garments)).toEqual(
      new Map([
        ['B1', 2],
        ['B2', 1],
      ]),
    );
    expect(countMismatches(items, garments)).toEqual([]);
    const moved = garments.map((x, i) =>
      i === 0 ? { ...x, location: { kind: 'out' as const } } : x,
    );
    expect(countMismatches(items, moved)).toEqual(['B1']);
    expect(
      countMismatches(items, [...garments, g('x', { location: { kind: 'box', boxId: 'B9' } })]),
    ).toEqual(['B9']);
  });
});

describe('gruppi di capi uguali', () => {
  it('raggruppa per tipo, colori, vestibilità e marca (senza maiuscole)', () => {
    const list = [
      g('1', { brand: 'Nike', createdAt: 2 }),
      g('2', { brand: 'nike', createdAt: 1 }),
      g('3', { brand: 'Nike', fit: 'slim' }),
      g('4', { typeId: 'altro', notes: 'cinture' }),
      g('5', { typeId: 'altro', notes: 'Cinture' }),
      g('6', { typeId: 'altro', notes: 'borse' }),
    ];
    const groups = groupGarments(list);
    expect(groups.map((x) => x.garments.map((y) => y.id))).toEqual([
      ['2', '1'],
      ['3'],
      ['4', '5'],
      ['6'],
    ]);
    expect(groups[0]?.sample.id).toBe('2');
    expect(identityKey(g('a'))).toBe(identityKey(g('b', { tags: ['x'] })));
    // With an extra key (e.g. the box), the same garments in two boxes are two groups.
    const twoBoxes = [g('a'), g('b', { location: { kind: 'box', boxId: 'C' } })];
    expect(groupGarments(twoBoxes, (x) => boxIdOf(x) ?? '')).toHaveLength(2);
  });

  it('descrive un capo', () => {
    expect(describeGarment(g('1', { colorId: 'nero', fit: 'oversize', brand: 'Nike' }))).toBe(
      'Felpa nera oversize Nike',
    );
    expect(describeGarment(g('1', { typeId: 'jeans', colorId: 'nero', fit: 'slim' }))).toBe(
      'Jeans neri slim',
    );
    expect(describeGarment(g('1', { typeId: 'sconosciuto' }))).toBe('Altro');
    expect(garmentTitle(g('1', { typeId: 'altro', notes: 'cinture' }))).toBe('Altro · cinture');
    expect(garmentTitle(g('1', { notes: 'regalo' }))).toBe('Felpa');
    expect(typeOf({ typeId: 'polo' }).icon).toBe('shirt');
  });

  it('confronta le posizioni', () => {
    expect(sameLocation({ kind: 'out' }, { kind: 'out' })).toBe(true);
    expect(sameLocation({ kind: 'box', boxId: 'A' }, { kind: 'box', boxId: 'A' })).toBe(true);
    expect(sameLocation({ kind: 'box', boxId: 'A' }, { kind: 'box', boxId: 'B' })).toBe(false);
    expect(sameLocation({ kind: 'laundry' }, { kind: 'out' })).toBe(false);
    expect(boxIdOf(g('1', { location: { kind: 'hanging' } }))).toBeNull();
  });
});
