import { describe, expect, it } from 'vitest';
import {
  ModelMismatchError,
  OUTSIDE,
  boxAt,
  boxesToMove,
  boxesToMoveText,
  colName,
  compartmentsForModel,
  describePosition,
  findConflicts,
  fitsModel,
  formatPositionKey,
  freePositions,
  isValidPosition,
  modelMismatchMessage,
  parsePositionKey,
  planMove,
  positionCode,
  rowName,
  slotName,
  slotsOf,
} from './positions';
import { buildSeedData } from '../db/seedData';
import type { Box, Position } from '../db/types';

const { boxes, compartments } = buildSeedData(0);
const byName = (name: string, list: Box[] = boxes) => list.find((b) => b.name === name)!;
const at = (compartmentId: string, row: number, col = 0): Position => ({
  compartmentId,
  slot: { row, col },
});
const pos = (b: Box): Position => ({ compartmentId: b.compartmentId, slot: b.slot });

describe('slot naming and counts', () => {
  it('names rows of a 3-row compartment', () => {
    expect([0, 1, 2].map((s) => rowName(s))).toEqual(['davanti', 'centro', 'fondo']);
  });
  it('names rows of other sizes and columns', () => {
    expect(rowName(0, 1)).toBe('davanti');
    expect(rowName(1, 2)).toBe('fondo');
    expect(rowName(1, 4)).toBe('posizione 2');
    expect(colName(0, 1)).toBe('');
    expect(colName(1, 2)).toBe('destra');
    expect(colName(2, 3)).toBe('colonna 3');
    expect(slotName({ row: 1, col: 0 }, { rows: 2, cols: 2 })).toBe('fondo a sinistra');
    expect(slotName({ row: 1, col: 0 }, { rows: 3, cols: 1 })).toBe('centro');
  });
  it('builds label codes', () => {
    expect(positionCode({ code: 'D1', cols: 1 }, { row: 0, col: 0 })).toBe('D1·0');
    expect(positionCode({ code: 'G', cols: 2 }, { row: 1, col: 1 })).toBe('G·1B');
  });
  it('counts boxes to move', () => {
    expect(boxesToMove({ row: 0, col: 1 })).toBe(0);
    expect(boxesToMove({ row: 2, col: 0 })).toBe(2);
    expect(boxesToMove(null)).toBe(0);
    expect(boxesToMoveText(0)).toBe('nessuna box da spostare');
    expect(boxesToMoveText(1)).toBe('1 box da spostare');
    expect(boxesToMoveText(2)).toBe('2 box da spostare');
  });
});

describe('position keys', () => {
  it('round-trips, with the old format for column 0', () => {
    expect(formatPositionKey(at('A3', 2))).toBe('A3:2');
    expect(parsePositionKey('A3:2')).toEqual(at('A3', 2));
    expect(formatPositionKey(at('G', 1, 1))).toBe('G:1:1');
    expect(parsePositionKey('G:1:1')).toEqual(at('G', 1, 1));
    expect(formatPositionKey(OUTSIDE)).toBe('outside');
    expect(parsePositionKey('outside')).toEqual(OUTSIDE);
  });
  it('rejects malformed keys', () => {
    expect(() => parsePositionKey('A3')).toThrow();
    expect(() => parsePositionKey('A3:-1')).toThrow();
    expect(() => parsePositionKey(':1')).toThrow();
    expect(() => parsePositionKey('A3:1:')).toThrow();
    expect(() => parsePositionKey('A3:1:1:1')).toThrow();
  });
});

describe('describePosition', () => {
  it('describes with count', () => {
    expect(describePosition(pos(byName('Jeans 1')), compartments)).toBe(
      'Vano D1 → centro (1 box da spostare)',
    );
    expect(describePosition(pos(byName('Palestra')), compartments)).toBe(
      'Vano A3 → davanti (nessuna box da spostare)',
    );
  });
  it('describes without count, outside and unknown', () => {
    expect(describePosition(pos(byName('Neve')), compartments, false)).toBe('Vano A3 → fondo');
    expect(describePosition(at('G', 1, 1), compartments, false)).toBe(
      'Vano G (sotto gli appesi) → fondo a destra',
    );
    expect(describePosition(OUTSIDE, compartments)).toBe('Fuori dall’armadio');
    expect(describePosition(at('NOPE', 0), compartments)).toBe('Posizione sconosciuta');
  });
});

describe('position constraints', () => {
  it('validates positions', () => {
    expect(isValidPosition(at('A3', 0), compartments)).toBe(true);
    expect(isValidPosition(at('A3', 3), compartments)).toBe(false);
    expect(isValidPosition(at('A3', 0, 1), compartments)).toBe(false);
    expect(isValidPosition(at('G', 1, 1), compartments)).toBe(true);
    expect(isValidPosition(at('A3', 1.5), compartments)).toBe(false);
    expect(isValidPosition(at('NOPE', 0), compartments)).toBe(false);
    expect(isValidPosition(at('A1', 0), compartments)).toBe(false);
    expect(isValidPosition({ compartmentId: 'A3', slot: null }, compartments)).toBe(true);
    expect(isValidPosition(OUTSIDE, compartments)).toBe(true);
  });

  it('lists the slots of a compartment', () => {
    const g = compartments.find((c) => c.id === 'G')!;
    expect(slotsOf(g)).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
    ]);
    expect(slotsOf(compartments.find((c) => c.id === 'C')!)).toEqual([]);
  });

  it('finds the box at a position', () => {
    expect(boxAt(at('D2', 0), boxes)?.name).toBe('Lavoro · pantaloni');
    expect(boxAt(OUTSIDE, boxes)).toBeUndefined();
  });

  it('plans a plain move to a free slot', () => {
    const plan = planMove(byName('Neve').id, at('G', 1, 1), boxes, compartments);
    expect(plan.kind).toBe('move');
    if (plan.kind === 'move') {
      expect(plan.moves[0].from).toEqual(at('A3', 2));
      expect(plan.moves[0].to).toEqual(at('G', 1, 1));
    }
  });

  it('plans a swap when the target is occupied', () => {
    const plan = planMove(byName('Neve').id, at('A3', 0), boxes, compartments);
    expect(plan.kind).toBe('swap');
    if (plan.kind === 'swap') {
      expect(plan.otherBoxId).toBe(byName('Palestra').id);
      expect(plan.moves[1]).toEqual({
        boxId: byName('Palestra').id,
        from: at('A3', 0),
        to: at('A3', 2),
      });
    }
  });

  it('swap with a box coming from outside sends the occupant outside', () => {
    const list = boxes.map((b) =>
      b.name === 'Riserva casa' ? { ...b, compartmentId: null, slot: null } : b,
    );
    const plan = planMove(byName('Riserva casa', list).id, at('A3', 0), list, compartments);
    expect(plan.kind).toBe('swap');
    if (plan.kind === 'swap') expect(plan.moves[1].to).toEqual(OUTSIDE);
  });

  it('moving outside never swaps; same position is a noop', () => {
    const plan = planMove(byName('Jeans 1').id, OUTSIDE, boxes, compartments);
    expect(plan.kind).toBe('move');
    expect(planMove(byName('Jeans 1').id, at('D1', 1), boxes, compartments).kind).toBe('noop');
  });

  it('rejects unknown boxes and invalid targets', () => {
    expect(() => planMove('NOPE', at('A3', 0), boxes, compartments)).toThrow();
    expect(() => planMove(byName('Jeans 1').id, at('A3', 9), boxes, compartments)).toThrow();
    expect(() => planMove(byName('Jeans 1').id, at('C', 0), boxes, compartments)).toThrow();
  });

  it('S and L boxes only go where they fit, also when swapping', () => {
    expect(compartmentsForModel('L', compartments)).toEqual(['A2', 'D2']);
    expect(fitsModel('L', at('D1', 0), compartments)).toBe(false);
    expect(fitsModel('L', OUTSIDE, compartments)).toBe(true);
    expect(modelMismatchMessage('L', compartments)).toBe(
      'Questa box è grande: entra solo in A2 e D2.',
    );
    expect(modelMismatchMessage('S', compartments)).toBe(
      'Questa box è piccola: entra solo in A3, G, B1 e D1.',
    );
    expect(() =>
      planMove(byName('Lavoro · pantaloni').id, at('G', 0), boxes, compartments),
    ).toThrow(ModelMismatchError);
    expect(() => planMove(byName('Pigiami').id, at('D2', 0), boxes, compartments)).toThrow(
      'Questa box è piccola',
    );
    // A box from outside swapping into a place of its model is fine.
    const list = boxes.map((b) =>
      b.name === 'Uscita · felpe' ? { ...b, compartmentId: null, slot: null } : b,
    );
    expect(planMove(byName('Uscita · felpe', list).id, at('D2', 0), list, compartments).kind).toBe(
      'swap',
    );
    expect(() => planMove(byName('Lavoro · felpe').id, at('A3', 0), boxes, compartments)).toThrow(
      ModelMismatchError,
    );
    // L ↔ L swap is fine.
    expect(planMove(byName('Lavoro · felpe').id, at('A2', 0), boxes, compartments).kind).toBe(
      'swap',
    );
  });

  it('a swap is refused when the other box would not fit', () => {
    const anyComps = compartments.map((c) => (c.id === 'G' ? { ...c, boxModel: null } : c));
    const list = boxes.map((b) =>
      b.name === 'Uscita · felpe' ? { ...b, compartmentId: 'G', slot: { row: 0, col: 0 } } : b,
    );
    expect(() => planMove(byName('Palestra').id, at('G', 0), list, anyComps)).toThrow(
      'non entra al posto',
    );
  });

  it('detects conflicts and invalid positions', () => {
    const dup = [...boxes, { ...byName('Jeans 1'), id: 'DUP1' }];
    expect(findConflicts(dup, compartments)).toHaveLength(1);
    const bad = [{ ...byName('Jeans 1'), slot: { row: 7, col: 0 } }];
    expect(findConflicts(bad, compartments)[0]).toContain('non valida');
    expect(
      findConflicts([{ ...byName('Jeans 1'), compartmentId: null, slot: null }], compartments),
    ).toEqual([]);
  });

  it('lists free positions in compartment order', () => {
    expect(freePositions(boxes, compartments)).toHaveLength(4);
    const list = boxes.filter((b) => b.name !== 'Calcio' && b.name !== 'Riserva casa');
    expect(freePositions(list, compartments).map(formatPositionKey)).toEqual([
      'A3:1',
      'G:0',
      'G:0:1',
      'G:1',
      'G:1:1',
      'B1:1',
    ]);
  });
});
