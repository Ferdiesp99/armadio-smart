import { describe, expect, it } from 'vitest';
import {
  boxAt,
  boxesToMove,
  boxesToMoveText,
  describePosition,
  findConflicts,
  formatPositionKey,
  freePositions,
  isValidPosition,
  parsePositionKey,
  planMove,
  slotName,
} from './positions';
import { buildSeedData } from '../db/seedData';
import type { Box } from '../db/types';

const { boxes, compartments } = buildSeedData(0);
const byName = (name: string, list: Box[] = boxes) => list.find((b) => b.name === name)!;

describe('slot naming and counts', () => {
  it('names slots of a 3-slot compartment', () => {
    expect([0, 1, 2].map((s) => slotName(s))).toEqual(['davanti', 'centro', 'fondo']);
  });
  it('names slots of other sizes', () => {
    expect(slotName(0, 1)).toBe('davanti');
    expect(slotName(1, 2)).toBe('fondo');
    expect(slotName(1, 4)).toBe('posizione 2');
  });
  it('counts boxes to move', () => {
    expect(boxesToMove(0)).toBe(0);
    expect(boxesToMove(2)).toBe(2);
    expect(boxesToMove(null)).toBe(0);
    expect(boxesToMoveText(0)).toBe('nessuna box da spostare');
    expect(boxesToMoveText(1)).toBe('1 box da spostare');
    expect(boxesToMoveText(2)).toBe('2 box da spostare');
  });
});

describe('position keys', () => {
  it('round-trips', () => {
    expect(formatPositionKey({ compartmentId: 'VALTO', slotIndex: 2 })).toBe('VALTO:2');
    expect(parsePositionKey('VALTO:2')).toEqual({ compartmentId: 'VALTO', slotIndex: 2 });
    expect(formatPositionKey({ compartmentId: null, slotIndex: null })).toBe('outside');
    expect(parsePositionKey('outside')).toEqual({ compartmentId: null, slotIndex: null });
  });
  it('rejects malformed keys', () => {
    expect(() => parsePositionKey('VALTO')).toThrow();
    expect(() => parsePositionKey('VALTO:-1')).toThrow();
    expect(() => parsePositionKey(':1')).toThrow();
  });
});

describe('describePosition', () => {
  it('describes with count', () => {
    expect(describePosition(byName('Jeans'), compartments)).toBe(
      'Vano basso → centro (1 box da spostare)',
    );
    expect(describePosition(byName('Palestra'), compartments)).toBe(
      'Vano alto → davanti (nessuna box da spostare)',
    );
  });
  it('describes without count, outside and unknown', () => {
    expect(describePosition(byName('Neve'), compartments, false)).toBe('Vano alto → fondo');
    expect(describePosition({ compartmentId: null, slotIndex: null }, compartments)).toBe(
      'Fuori dall’armadio',
    );
    expect(describePosition({ compartmentId: 'NOPE', slotIndex: 0 }, compartments)).toBe(
      'Posizione sconosciuta',
    );
  });
});

describe('position constraints', () => {
  it('validates positions', () => {
    expect(isValidPosition({ compartmentId: 'VALTO', slotIndex: 0 }, compartments)).toBe(true);
    expect(isValidPosition({ compartmentId: 'VALTO', slotIndex: 3 }, compartments)).toBe(false);
    expect(isValidPosition({ compartmentId: 'VALTO', slotIndex: 1.5 }, compartments)).toBe(false);
    expect(isValidPosition({ compartmentId: 'NOPE', slotIndex: 0 }, compartments)).toBe(false);
    expect(isValidPosition({ compartmentId: null, slotIndex: null }, compartments)).toBe(true);
  });

  it('finds the box at a position', () => {
    expect(boxAt({ compartmentId: 'VMEDIO', slotIndex: 1 }, boxes)?.name).toBe('Lavoro B');
    expect(boxAt({ compartmentId: null, slotIndex: null }, boxes)).toBeUndefined();
  });

  it('plans a plain move to a free slot', () => {
    const list = boxes.map((b) =>
      b.name === 'Riserva' ? { ...b, compartmentId: null, slotIndex: null } : b,
    );
    const plan = planMove(
      byName('Neve').id,
      { compartmentId: 'VBASSO', slotIndex: 2 },
      list,
      compartments,
    );
    expect(plan.kind).toBe('move');
    if (plan.kind === 'move') {
      expect(plan.moves[0].from).toEqual({ compartmentId: 'VALTO', slotIndex: 2 });
      expect(plan.moves[0].to).toEqual({ compartmentId: 'VBASSO', slotIndex: 2 });
    }
  });

  it('plans a swap when the target is occupied', () => {
    const plan = planMove(
      byName('Neve').id,
      { compartmentId: 'VALTO', slotIndex: 0 },
      boxes,
      compartments,
    );
    expect(plan.kind).toBe('swap');
    if (plan.kind === 'swap') {
      expect(plan.otherBoxId).toBe(byName('Palestra').id);
      expect(plan.moves[1]).toEqual({
        boxId: byName('Palestra').id,
        from: { compartmentId: 'VALTO', slotIndex: 0 },
        to: { compartmentId: 'VALTO', slotIndex: 2 },
      });
    }
  });

  it('swap with a box coming from outside sends the occupant outside', () => {
    const list = boxes.map((b) =>
      b.name === 'Riserva' ? { ...b, compartmentId: null, slotIndex: null } : b,
    );
    const plan = planMove(
      byName('Riserva', list).id,
      { compartmentId: 'VALTO', slotIndex: 0 },
      list,
      compartments,
    );
    expect(plan.kind).toBe('swap');
    if (plan.kind === 'swap')
      expect(plan.moves[1].to).toEqual({ compartmentId: null, slotIndex: null });
  });

  it('moving outside never swaps; same position is a noop', () => {
    const plan = planMove(
      byName('Jeans').id,
      { compartmentId: null, slotIndex: null },
      boxes,
      compartments,
    );
    expect(plan.kind).toBe('move');
    expect(
      planMove(byName('Jeans').id, { compartmentId: 'VBASSO', slotIndex: 1 }, boxes, compartments)
        .kind,
    ).toBe('noop');
  });

  it('rejects unknown boxes and invalid targets', () => {
    expect(() =>
      planMove('NOPE', { compartmentId: 'VALTO', slotIndex: 0 }, boxes, compartments),
    ).toThrow();
    expect(() =>
      planMove(byName('Jeans').id, { compartmentId: 'VALTO', slotIndex: 9 }, boxes, compartments),
    ).toThrow();
  });

  it('detects conflicts and invalid positions', () => {
    const dup = [...boxes, { ...byName('Jeans'), id: 'DUP1' }];
    expect(findConflicts(dup, compartments)).toHaveLength(1);
    const bad = [{ ...byName('Jeans'), slotIndex: 7 }];
    expect(findConflicts(bad, compartments)[0]).toContain('non valida');
    expect(
      findConflicts([{ ...byName('Jeans'), compartmentId: null, slotIndex: null }], compartments),
    ).toEqual([]);
  });

  it('lists free positions in compartment order', () => {
    expect(freePositions(boxes, compartments)).toEqual([]);
    const list = boxes.filter((b) => b.name !== 'Calcio' && b.name !== 'Riserva');
    expect(freePositions(list, compartments)).toEqual([
      { compartmentId: 'VALTO', slotIndex: 1 },
      { compartmentId: 'VBASSO', slotIndex: 2 },
    ]);
  });
});
