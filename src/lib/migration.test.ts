import { describe, expect, it } from 'vitest';
import { legacyCode, planRealLayout, upgradeBox, upgradeCompartments } from './migration';
import { buildLegacyV2Data } from '../test/legacySeed';
import { buildSeedData } from '../db/seedData';

let n = 0;
const opts = { now: 1, uid: () => `u${n++}`, random: () => 0.5 };

describe('upgrade of v1 records', () => {
  it('gives legacy compartments a short code, avoiding duplicates', () => {
    expect(legacyCode('Vano alto', new Set())).toBe('A');
    expect(legacyCode('Ripiano scarpe', new Set())).toBe('RS');
    expect(legacyCode('Vano alto', new Set(['A', 'A2']))).toBe('A3');
    expect(legacyCode('vano', new Set())).toBe('V');
    const comps = upgradeCompartments([
      { id: 'X', name: 'Vano alto', slots: 2 },
      { id: 'Y', name: 'Vano altissimo', slots: 4 },
      {
        id: 'Z',
        name: 'Nuovo',
        code: 'N',
        rows: 2,
        cols: 2,
        available: false,
        boxModel: 'L',
        pocket: null,
      },
    ]);
    expect(comps.map((c) => [c.code, c.rows, c.cols, c.slots, c.available, c.boxModel])).toEqual([
      ['A', 2, 1, 2, true, null],
      ['A2', 4, 1, 4, true, null],
      ['N', 2, 2, 4, false, 'L'],
    ]);
  });

  it('turns slotIndex into slot and keeps v2 boxes as they are', () => {
    expect(upgradeBox({ id: 'A', compartmentId: 'V', slotIndex: 2 })).toEqual({
      id: 'A',
      compartmentId: 'V',
      slot: { row: 2, col: 0 },
      model: 'S',
    });
    expect(upgradeBox({ id: 'A', compartmentId: 'V', slotIndex: null })).toMatchObject({
      compartmentId: null,
      slot: null,
    });
    const v2 = { id: 'B', compartmentId: 'G', slot: { row: 1, col: 1 }, model: 'L' };
    expect(upgradeBox(v2)).toEqual(v2);
  });
});

describe('planRealLayout', () => {
  it('does nothing without wardrobes or when the real module already exists', () => {
    expect(
      planRealLayout({ wardrobes: [], compartments: [], boxes: [], items: [] }, opts),
    ).toBeNull();
    expect(planRealLayout({ ...buildSeedData(0), items: [] }, opts)).toBeNull();
  });

  it('uses a fresh id for a new box when the preferred one is taken', () => {
    const d = buildLegacyV2Data(0);
    const taken = { ...d.boxes[0]!, id: 'JE7Q', name: 'Altro', compartmentId: null, slot: null };
    const plan = planRealLayout({ ...d, boxes: [...d.boxes, taken] }, opts)!;
    const jeans2 = plan.boxes.find((b) => b.name === 'Jeans 2')!;
    expect(jeans2.id).not.toBe('JE7Q');
    expect(jeans2.id).toMatch(/^[0-9A-Z]{4}$/);
    expect(plan.report.created.map((c) => c.name)).toContain('Jeans 2');
  });

  it('matches boxes outside too, preferring the ones inside the wardrobe', () => {
    const d = buildLegacyV2Data(0);
    const outside = { ...d.boxes[0]!, id: 'OUT1', name: 'neve', compartmentId: null, slot: null };
    const second = { ...d.boxes[0]!, id: 'OUT2', name: 'Mare', compartmentId: null, slot: null };
    const boxes = d.boxes.filter((b) => b.name !== 'Neve');
    const plan = planRealLayout({ ...d, boxes: [...boxes, outside, second] }, opts)!;
    expect(plan.boxes.find((b) => b.id === 'OUT1')).toMatchObject({
      name: 'Neve',
      compartmentId: 'A3',
      slot: { row: 2, col: 0 },
    });
    expect(plan.report.moved.find((m) => m.boxId === 'OUT1')?.from).toBe('Fuori dall’armadio');
    // A box outside that matches nothing stays where it is and is not reported.
    expect(plan.boxes.some((b) => b.id === 'OUT2')).toBe(false);
    expect(plan.report.outside).toEqual([]);
  });

  it('converts the wardrobe of the old sample data, else W1, else the first one', () => {
    const d = buildLegacyV2Data(0);
    const other = { id: 'W0', name: 'Altro', createdAt: -1 };
    expect(planRealLayout({ ...d, wardrobes: [other, ...d.wardrobes] }, opts)?.wardrobeId).toBe(
      'W1',
    );
    const noLegacy = { ...d, compartments: d.compartments.map((c) => ({ ...c, id: `X${c.id}` })) };
    expect(
      planRealLayout({ ...noLegacy, wardrobes: [other, ...d.wardrobes] }, opts)?.wardrobeId,
    ).toBe('W1');
    const onlyOthers = {
      wardrobes: [{ id: 'W9', name: 'B', createdAt: 5 }, other],
      compartments: [],
      boxes: [],
      items: [],
    };
    expect(planRealLayout(onlyOthers, opts)?.wardrobeId).toBe('W0');
  });

  it('a single jeans is not split into an empty item', () => {
    const d = buildLegacyV2Data(0);
    const items = d.items.map((i) => (i.name === 'jeans' ? { ...i, quantity: 1 } : i));
    const plan = planRealLayout({ ...d, items }, opts)!;
    expect(plan.items.filter((i) => i.name === 'jeans')).toEqual([
      expect.objectContaining({ boxId: 'JE5H', quantity: 1 }),
    ]);
  });
});
