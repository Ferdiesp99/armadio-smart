import type { Box, Compartment } from '../db/types';
import { FREQUENCY_RANK } from './labels';
import { boxAt } from './positions';

/** Height (cm) that is most comfortable to reach: roughly between waist and chest. */
export const IDEAL_REACH_CM = 100;

export interface ErgoWarning {
  boxId: string;
  kind: 'daily-at-back' | 'daily-too-low';
  message: string;
}

const mid = (c: Compartment) => (c.heightFromFloorCm[0] + c.heightFromFloorCm[1]) / 2;

/** The lowest compartment ("vano basso"). */
export function lowestCompartment(compartments: readonly Compartment[]): Compartment | undefined {
  return [...compartments].sort((a, b) => mid(a) - mid(b))[0];
}

/** The most comfortable compartment ("vano medio"): middle closest to IDEAL_REACH_CM. */
export function bestReachCompartment(
  compartments: readonly Compartment[],
): Compartment | undefined {
  return [...compartments].sort(
    (a, b) => Math.abs(mid(a) - IDEAL_REACH_CM) - Math.abs(mid(b) - IDEAL_REACH_CM),
  )[0];
}

/**
 * Ergonomic warnings:
 * - a daily box at the back of its compartment;
 * - a daily box in the lowest compartment while the front slot of the most comfortable
 *   compartment is free or holds a less frequently used box.
 */
export function ergonomicWarnings(
  boxes: readonly Box[],
  compartments: readonly Compartment[],
): ErgoWarning[] {
  const out: ErgoWarning[] = [];
  const low = lowestCompartment(compartments);
  const best = bestReachCompartment(compartments);
  for (const box of boxes) {
    if (box.frequency !== 'daily' || box.compartmentId === null || box.slot === null) continue;
    const comp = compartments.find((c) => c.id === box.compartmentId);
    if (!comp) continue;
    if (comp.rows > 1 && box.slot.row === comp.rows - 1) {
      out.push({
        boxId: box.id,
        kind: 'daily-at-back',
        message: `Box di uso quotidiano in fondo: ogni volta devi spostarne ${box.slot.row}.`,
      });
    }
    if (low && best && low.id !== best.id && comp.id === low.id) {
      const front = boxAt({ compartmentId: best.id, slot: { row: 0, col: 0 } }, boxes);
      if (!front || FREQUENCY_RANK[front.frequency] > FREQUENCY_RANK.daily) {
        out.push({
          boxId: box.id,
          kind: 'daily-too-low',
          message: front
            ? `Box di uso quotidiano in basso: in ${best.name} → davanti c’è «${front.name}», usata meno spesso. Valuta uno scambio.`
            : `Box di uso quotidiano in basso: in ${best.name} la posizione davanti è libera.`,
        });
      }
    }
  }
  return out;
}

export function warningsByBox(warnings: readonly ErgoWarning[]): Map<string, ErgoWarning[]> {
  const map = new Map<string, ErgoWarning[]>();
  for (const w of warnings) map.set(w.boxId, [...(map.get(w.boxId) ?? []), w]);
  return map;
}
