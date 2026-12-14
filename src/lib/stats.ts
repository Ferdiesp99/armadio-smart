import type { Box, Compartment, Garment, MoveLog } from '../db/types';
import { groupGarments } from './garments';
import { ergonomicWarnings, type ErgoOptions, type ErgoWarning } from './ergonomics';
import { isStale } from './time';

export interface BoxCount {
  box: Box;
  /** Groups of identical garments ("×N" rows). */
  kinds: number;
  /** Garments in the box. */
  pieces: number;
}

export interface Stats {
  totalPieces: number;
  perBox: BoxCount[];
  stale: Box[];
  mostMoved: { box: Box; moves: number }[];
  warnings: (ErgoWarning & { box: Box })[];
}

export function computeStats(
  boxes: readonly Box[],
  garments: readonly Garment[],
  moveLogs: readonly MoveLog[],
  compartments: readonly Compartment[],
  staleDays: number,
  now: number,
  ergo: ErgoOptions = {},
): Stats {
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const perBox = boxes
    .map((box) => {
      const own = garments.filter((g) => g.location.kind === 'box' && g.location.boxId === box.id);
      return { box, kinds: groupGarments(own).length, pieces: own.length };
    })
    .sort(
      (a, b) =>
        b.pieces - a.pieces || a.box.label.localeCompare(b.box.label, 'it', { numeric: true }),
    );

  const moves = new Map<string, number>();
  for (const l of moveLogs) moves.set(l.boxId, (moves.get(l.boxId) ?? 0) + 1);
  const mostMoved = [...moves]
    .flatMap(([id, n]) => {
      const box = byId.get(id);
      return box ? [{ box, moves: n }] : [];
    })
    .sort(
      (a, b) =>
        b.moves - a.moves || a.box.label.localeCompare(b.box.label, 'it', { numeric: true }),
    )
    .slice(0, 5);

  return {
    totalPieces: perBox.reduce((s, b) => s + b.pieces, 0),
    perBox,
    stale: boxes
      .filter((b) => isStale(b.updatedAt, now, staleDays))
      .sort((a, b) => a.updatedAt - b.updatedAt),
    mostMoved,
    warnings: ergonomicWarnings(boxes, compartments, ergo).flatMap((w) => {
      const box = byId.get(w.boxId);
      return box ? [{ ...w, box }] : [];
    }),
  };
}
