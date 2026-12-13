import type { Box, BoxModel, Compartment, Position, Slot } from '../db/types';

export const OUTSIDE_KEY = 'outside';
export const OUTSIDE: Position = { compartmentId: null, slot: null };

/** Italian name of a row within a compartment (0 = front). */
export function rowName(row: number, rows = 3): string {
  if (row === 0) return 'davanti';
  if (row === rows - 1) return 'fondo';
  if (rows === 3 && row === 1) return 'centro';
  return `posizione ${row + 1}`;
}

/** Italian name of a column (only meaningful with more than one column). */
export function colName(col: number, cols: number): string {
  if (cols <= 1) return '';
  if (cols === 2) return col === 0 ? 'sinistra' : 'destra';
  return `colonna ${col + 1}`;
}

/** "davanti", or "davanti a sinistra" in compartments with columns. */
export function slotName(slot: Slot, c: Pick<Compartment, 'rows' | 'cols'>): string {
  const row = rowName(slot.row, c.rows);
  return c.cols > 1 ? `${row} a ${colName(slot.col, c.cols)}` : row;
}

/** Letter used in labels for a column: A = left, B = right… */
export function colLetter(col: number): string {
  return String.fromCharCode(65 + col);
}

/** Label code of a position: "D1·0", or "G·1B" when the compartment has columns. */
export function positionCode(c: Pick<Compartment, 'code' | 'cols'>, slot: Slot): string {
  return `${c.code}·${slot.row}${c.cols > 1 ? colLetter(slot.col) : ''}`;
}

/** Number of boxes to remove to reach a position: equal to its row. */
export function boxesToMove(slot: Slot | null): number {
  return slot?.row ?? 0;
}

export function boxesToMoveText(n: number): string {
  if (n === 0) return 'nessuna box da spostare';
  if (n === 1) return '1 box da spostare';
  return `${n} box da spostare`;
}

/**
 * Serialized position: "outside", "D1:2" (column 0, the same format as before columns existed,
 * so old move logs stay readable) or "G:1:1".
 */
export function formatPositionKey(p: Position): string {
  if (p.compartmentId === null || p.slot === null) return OUTSIDE_KEY;
  const { row, col } = p.slot;
  return col === 0 ? `${p.compartmentId}:${row}` : `${p.compartmentId}:${row}:${col}`;
}

export function parsePositionKey(key: string): Position {
  if (key === OUTSIDE_KEY) return OUTSIDE;
  const parts = key.split(':');
  const nums = parts.slice(1).map((n) => (n === '' ? NaN : Number(n)));
  if (
    !parts[0] ||
    nums.length < 1 ||
    nums.length > 2 ||
    !nums.every((n) => Number.isInteger(n) && n >= 0)
  ) {
    throw new Error(`Posizione non valida: ${key}`);
  }
  return { compartmentId: parts[0], slot: { row: nums[0] as number, col: nums[1] ?? 0 } };
}

export function isOutside(p: Position): boolean {
  return p.compartmentId === null || p.slot === null;
}

export function samePosition(a: Position, b: Position): boolean {
  return formatPositionKey(a) === formatPositionKey(b);
}

export function positionOf(box: Pick<Box, 'compartmentId' | 'slot'>): Position {
  return { compartmentId: box.compartmentId, slot: box.slot };
}

/** Human readable position: "Vano D1 → centro (1 box da spostare)". */
export function describePosition(
  p: Position,
  compartments: readonly Compartment[],
  withCount = true,
): string {
  if (isOutside(p)) return 'Fuori dall’armadio';
  const c = compartments.find((x) => x.id === p.compartmentId);
  if (!c) return 'Posizione sconosciuta';
  const slot = p.slot as Slot;
  const base = `${c.name} → ${slotName(slot, c)}`;
  return withCount ? `${base} (${boxesToMoveText(boxesToMove(slot))})` : base;
}

/** Validates that a position exists in the given compartments. */
export function isValidPosition(p: Position, compartments: readonly Compartment[]): boolean {
  if (isOutside(p)) return true;
  const c = compartments.find((x) => x.id === p.compartmentId);
  if (!c || !c.available || p.slot === null) return false;
  const { row, col } = p.slot;
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    col >= 0 &&
    row < c.rows &&
    col < c.cols
  );
}

/** All positions of a compartment, front to back and left to right. */
export function slotsOf(c: Pick<Compartment, 'rows' | 'cols' | 'available'>): Slot[] {
  if (!c.available) return [];
  const out: Slot[] = [];
  for (let row = 0; row < c.rows; row++) {
    for (let col = 0; col < c.cols; col++) out.push({ row, col });
  }
  return out;
}

export function boxAt(p: Position, boxes: readonly Box[]): Box | undefined {
  if (isOutside(p)) return undefined;
  const key = formatPositionKey(p);
  return boxes.find((b) => formatPositionKey(positionOf(b)) === key);
}

/** Codes of the available compartments accepting a model, e.g. ["D2", "A2"]. */
export function compartmentsForModel(
  model: BoxModel,
  compartments: readonly Compartment[],
): string[] {
  return [...compartments]
    .filter((c) => c.available && c.boxModel === model)
    .sort((a, b) => a.order - b.order)
    .map((c) => c.code);
}

/** Whether a box of this model fits in the compartment of the position. */
export function fitsModel(
  model: BoxModel,
  p: Position,
  compartments: readonly Compartment[],
): boolean {
  if (isOutside(p)) return true;
  const c = compartments.find((x) => x.id === p.compartmentId);
  return !c || c.boxModel === null || c.boxModel === model;
}

/** Thrown when a box does not fit the target compartment (S vs L). */
export class ModelMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModelMismatchError';
  }
}

/** "Questa box è grande: entra solo in D2 e A2." */
export function modelMismatchMessage(
  model: BoxModel,
  compartments: readonly Compartment[],
): string {
  const codes = compartmentsForModel(model, compartments);
  const size = model === 'L' ? 'grande' : 'piccola';
  if (codes.length === 0) return `Questa box è ${size}: qui non entra.`;
  const list =
    codes.length === 1
      ? (codes[0] as string)
      : `${codes.slice(0, -1).join(', ')} e ${codes[codes.length - 1] as string}`;
  return `Questa box è ${size}: entra solo in ${list}.`;
}

export interface BoxMove {
  boxId: string;
  from: Position;
  to: Position;
}

export type MovePlan =
  | { kind: 'noop' }
  | { kind: 'move'; moves: [BoxMove] }
  | { kind: 'swap'; moves: [BoxMove, BoxMove]; otherBoxId: string };

/**
 * Plans moving `boxId` to `target`. Two boxes can never share a position:
 * if the target is occupied the plan is a swap (the other box takes the source position).
 * Outside the wardrobe there is no limit, so moving there is always a plain move.
 * A box only goes where its model fits; in a swap the other box must fit too.
 */
export function planMove(
  boxId: string,
  target: Position,
  boxes: readonly Box[],
  compartments: readonly Compartment[],
): MovePlan {
  const box = boxes.find((b) => b.id === boxId);
  if (!box) throw new Error(`Box inesistente: ${boxId}`);
  if (!isValidPosition(target, compartments)) {
    throw new Error(`Posizione non valida: ${formatPositionKey(target)}`);
  }
  const from = positionOf(box);
  const to: Position = isOutside(target) ? OUTSIDE : target;
  if (samePosition(from, to)) return { kind: 'noop' };
  if (!fitsModel(box.model, to, compartments)) {
    throw new ModelMismatchError(modelMismatchMessage(box.model, compartments));
  }
  const occupant = boxAt(to, boxes);
  if (!occupant) return { kind: 'move', moves: [{ boxId, from, to }] };
  if (!fitsModel(occupant.model, from, compartments)) {
    throw new ModelMismatchError(
      `Non posso scambiarle: «${occupant.name}» non entra al posto di «${box.name}».`,
    );
  }
  return {
    kind: 'swap',
    otherBoxId: occupant.id,
    moves: [
      { boxId, from, to },
      { boxId: occupant.id, from: to, to: from },
    ],
  };
}

/** Returns the list of position conflicts (positions with more than one box, or invalid ones). */
export function findConflicts(
  boxes: readonly Box[],
  compartments: readonly Compartment[],
): string[] {
  const seen = new Map<string, string>();
  const problems: string[] = [];
  for (const b of boxes) {
    const p = positionOf(b);
    if (!isValidPosition(p, compartments)) {
      problems.push(`${b.id}: posizione non valida`);
      continue;
    }
    if (isOutside(p)) continue;
    const key = formatPositionKey(p);
    const other = seen.get(key);
    if (other) problems.push(`${b.id}: posizione ${key} già occupata da ${other}`);
    else seen.set(key, b.id);
  }
  return problems;
}

/** Sorted list of free positions in the wardrobe. */
export function freePositions(
  boxes: readonly Box[],
  compartments: readonly Compartment[],
): Position[] {
  const out: Position[] = [];
  for (const c of [...compartments].sort((a, b) => a.order - b.order)) {
    for (const slot of slotsOf(c)) {
      const p = { compartmentId: c.id, slot };
      if (!boxAt(p, boxes)) out.push(p);
    }
  }
  return out;
}
