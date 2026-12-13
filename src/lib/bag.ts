import type { Box, Compartment } from '../db/types';
import { slotName } from './positions';

export interface BagStep {
  kind: 'remove' | 'take' | 'putBack';
  box: Box;
}

export interface CompartmentPlan {
  compartment: Compartment;
  steps: BagStep[];
  /** Boxes to move aside (not wanted, but in front of a wanted one). */
  toMove: number;
}

export interface BagPlan {
  /** Compartments in the order to visit them. */
  compartments: CompartmentPlan[];
  /** Wanted boxes that are outside the wardrobe (just grab them). */
  outside: Box[];
  totalToMove: number;
}

/**
 * Plans how to collect a set of boxes: per compartment (and per column of boxes), remove the
 * unwanted boxes in front of the deepest wanted one (front to back), take the wanted ones, then
 * put the others back in reverse order. Compartments are visited starting with the fewest boxes
 * to move.
 */
export function planBag(
  wantedIds: readonly string[],
  boxes: readonly Box[],
  compartments: readonly Compartment[],
): BagPlan {
  const wanted = new Set(wantedIds);
  const plans: CompartmentPlan[] = [];
  for (const compartment of compartments) {
    const steps: BagStep[] = [];
    let toMove = 0;
    for (let col = 0; col < compartment.cols; col++) {
      const line = boxes
        .filter((b) => b.compartmentId === compartment.id && b.slot !== null && b.slot.col === col)
        .sort((a, b) => (a.slot?.row ?? 0) - (b.slot?.row ?? 0));
      const deepest = line.reduce(
        (m, b) => (wanted.has(b.id) ? Math.max(m, b.slot?.row ?? 0) : m),
        -1,
      );
      if (deepest < 0) continue;
      const aside: Box[] = [];
      for (const b of line) {
        if ((b.slot?.row ?? 0) > deepest) break;
        if (wanted.has(b.id)) steps.push({ kind: 'take', box: b });
        else {
          steps.push({ kind: 'remove', box: b });
          aside.push(b);
        }
      }
      for (const b of aside.reverse()) steps.push({ kind: 'putBack', box: b });
      toMove += aside.length;
    }
    if (steps.length > 0) plans.push({ compartment, steps, toMove });
  }
  plans.sort((a, b) => a.toMove - b.toMove || a.compartment.order - b.compartment.order);
  return {
    compartments: plans,
    outside: boxes.filter((b) => wanted.has(b.id) && b.compartmentId === null),
    totalToMove: plans.reduce((s, p) => s + p.toMove, 0),
  };
}

/** Italian sentence for a step, e.g. "Togli «Palestra» (A1, davanti)". */
export function describeStep(step: BagStep, compartment: Compartment): string {
  const where = `${step.box.label}, ${slotName(step.box.slot ?? { row: 0, col: 0 }, compartment)}`;
  switch (step.kind) {
    case 'remove':
      return `Togli «${step.box.name}» (${where}) e appoggiala da parte`;
    case 'take':
      return `Apri «${step.box.name}» (${where}) e prendi quello che serve`;
    case 'putBack':
      return `Rimetti «${step.box.name}» al suo posto (${where})`;
  }
}
