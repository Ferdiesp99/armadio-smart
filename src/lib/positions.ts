import type { Box, Compartment, Position } from '../db/types';

export const OUTSIDE_KEY = 'outside';

/** Italian name of a slot within a compartment. */
export function slotName(slotIndex: number, slots = 3): string {
  if (slotIndex === 0) return 'davanti';
  if (slotIndex === slots - 1) return 'fondo';
  if (slots === 3 && slotIndex === 1) return 'centro';
  return `posizione ${slotIndex + 1}`;
}

/** Number of boxes to remove to reach a slot: equal to the slot index. */
export function boxesToMove(slotIndex: number | null): number {
  return slotIndex ?? 0;
}

export function boxesToMoveText(n: number): string {
  if (n === 0) return 'nessuna box da spostare';
  if (n === 1) return '1 box da spostare';
  return `${n} box da spostare`;
}

export function formatPositionKey(p: Position): string {
  if (p.compartmentId === null || p.slotIndex === null) return OUTSIDE_KEY;
  return `${p.compartmentId}:${p.slotIndex}`;
}

export function parsePositionKey(key: string): Position {
  if (key === OUTSIDE_KEY) return { compartmentId: null, slotIndex: null };
  const sep = key.lastIndexOf(':');
  const slot = Number(key.slice(sep + 1));
  if (sep <= 0 || !Number.isInteger(slot) || slot < 0) {
    throw new Error(`Posizione non valida: ${key}`);
  }
  return { compartmentId: key.slice(0, sep), slotIndex: slot };
}

export function isOutside(p: Position): boolean {
  return p.compartmentId === null || p.slotIndex === null;
}

export function samePosition(a: Position, b: Position): boolean {
  return formatPositionKey(a) === formatPositionKey(b);
}

/** Human readable position: "Vano medio → centro (1 box da spostare)". */
export function describePosition(
  p: Position,
  compartments: readonly Compartment[],
  withCount = true,
): string {
  if (isOutside(p)) return 'Fuori dall’armadio';
  const c = compartments.find((x) => x.id === p.compartmentId);
  if (!c) return 'Posizione sconosciuta';
  const slot = p.slotIndex as number;
  const base = `${c.name} → ${slotName(slot, c.slots)}`;
  return withCount ? `${base} (${boxesToMoveText(boxesToMove(slot))})` : base;
}

/** Validates that a position exists in the given compartments. */
export function isValidPosition(p: Position, compartments: readonly Compartment[]): boolean {
  if (isOutside(p)) return true;
  const c = compartments.find((x) => x.id === p.compartmentId);
  if (!c || p.slotIndex === null) return false;
  return Number.isInteger(p.slotIndex) && p.slotIndex >= 0 && p.slotIndex < c.slots;
}

export function boxAt(p: Position, boxes: readonly Box[]): Box | undefined {
  if (isOutside(p)) return undefined;
  return boxes.find((b) => b.compartmentId === p.compartmentId && b.slotIndex === p.slotIndex);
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
  const from: Position = { compartmentId: box.compartmentId, slotIndex: box.slotIndex };
  const to: Position = isOutside(target) ? { compartmentId: null, slotIndex: null } : target;
  if (samePosition(from, to)) return { kind: 'noop' };
  const occupant = boxAt(to, boxes);
  if (!occupant) return { kind: 'move', moves: [{ boxId, from, to }] };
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
    const p: Position = { compartmentId: b.compartmentId, slotIndex: b.slotIndex };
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
    for (let s = 0; s < c.slots; s++) {
      const p = { compartmentId: c.id, slotIndex: s };
      if (!boxAt(p, boxes)) out.push(p);
    }
  }
  return out;
}
