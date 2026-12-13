import type { Box, Compartment, Position, Season } from '../db/types';
import { FREQUENCY_RANK } from './labels';
import {
  boxesToMove,
  boxesToMoveText,
  fitsModel,
  isOutside,
  positionOf,
  slotName,
} from './positions';

/** Default height of the person using the wardrobe (cm). */
export const DEFAULT_USER_HEIGHT_CM = 173;

export type ComfortZone = 'green' | 'yellow' | 'red';

export const ZONE_NAME: Record<ComfortZone, string> = {
  green: 'verde',
  yellow: 'gialla',
  red: 'rossa',
};

/**
 * Comfort zone of a height from the floor, for a person `userHeightCm` tall:
 * green between 0.5 and 0.75 H (from the waist to the shoulders), yellow from 0.25 to 0.5 H
 * and from 0.75 H to H, red above the head or below 0.25 H.
 */
export function comfortZone(heightCm: number, userHeightCm = DEFAULT_USER_HEIGHT_CM): ComfortZone {
  const r = heightCm / userHeightCm;
  if (r >= 0.5 && r <= 0.75) return 'green';
  if (r >= 0.25 && r <= 1) return 'yellow';
  return 'red';
}

/** Middle of a compartment's height range: the reference point for its zone. */
export const midHeight = (c: Pick<Compartment, 'heightFromFloorCm'>) =>
  (c.heightFromFloorCm[0] + c.heightFromFloorCm[1]) / 2;

export function compartmentZone(
  c: Pick<Compartment, 'heightFromFloorCm'>,
  userHeightCm = DEFAULT_USER_HEIGHT_CM,
): ComfortZone {
  return comfortZone(midHeight(c), userHeightCm);
}

/** Distance (cm) from the centre of the green zone, to sort compartments by comfort. */
export function comfortDistance(
  c: Pick<Compartment, 'heightFromFloorCm'>,
  userHeightCm = DEFAULT_USER_HEIGHT_CM,
): number {
  return Math.abs(midHeight(c) - 0.625 * userHeightCm);
}

/**
 * Where a box is and how easy it is to reach:
 * "Vano A3 · 128–169 cm da terra · zona gialla · centro · 1 box da spostare".
 * With `fromFloor: false` the heights read "91–123 cm" (the shorter form of the search).
 */
export function describeAccess(
  p: Position,
  compartments: readonly Compartment[],
  userHeightCm = DEFAULT_USER_HEIGHT_CM,
  fromFloor = true,
): string {
  if (isOutside(p)) return 'Fuori dall’armadio';
  const c = compartments.find((x) => x.id === p.compartmentId);
  if (!c || p.slot === null) return 'Posizione sconosciuta';
  const [floor, ceiling] = c.heightFromFloorCm;
  return [
    c.name,
    `${floor}–${ceiling} cm${fromFloor ? ' da terra' : ''}`,
    `zona ${ZONE_NAME[compartmentZone(c, userHeightCm)]}`,
    slotName(p.slot, c),
    boxesToMoveText(boxesToMove(p.slot)),
  ].join(' · ');
}

export interface ErgoWarning {
  boxId: string;
  kind: 'daily-not-front' | 'daily-red-zone' | 'rare-in-best-spot';
  message: string;
}

export interface ErgoOptions {
  userHeightCm?: number;
  /** Current season; null in transition months (no box is out of season). */
  season?: Exclude<Season, 'all'> | null;
}

/**
 * Ergonomic warnings (pure):
 * - a daily box not in the front row (other boxes to move every time);
 * - a daily box in a red zone (above the head or too low);
 * - a rare or out-of-season box in the best spot (green zone, front row) while a box used
 *   more often, of a compatible model, sits in a less comfortable place: a swap would help.
 */
export function ergonomicWarnings(
  boxes: readonly Box[],
  compartments: readonly Compartment[],
  { userHeightCm = DEFAULT_USER_HEIGHT_CM, season = null }: ErgoOptions = {},
): ErgoWarning[] {
  const out: ErgoWarning[] = [];
  const compOf = (b: Box) =>
    b.compartmentId === null ? undefined : compartments.find((c) => c.id === b.compartmentId);
  const zoneOf = (c: Compartment) => compartmentZone(c, userHeightCm);
  const outOfSeason = (b: Box) => season !== null && b.season !== 'all' && b.season !== season;
  const idle = (b: Box) => b.frequency === 'rare' || outOfSeason(b);

  for (const box of boxes) {
    const comp = compOf(box);
    if (!comp || box.slot === null) continue;
    if (box.frequency === 'daily') {
      if (box.slot.row > 0) {
        out.push({
          boxId: box.id,
          kind: 'daily-not-front',
          message: `Box di uso quotidiano non davanti: ogni volta devi spostarne ${box.slot.row}.`,
        });
      }
      if (zoneOf(comp) === 'red') {
        const [floor, ceiling] = comp.heightFromFloorCm;
        out.push({
          boxId: box.id,
          kind: 'daily-red-zone',
          message: `Box di uso quotidiano in zona rossa (${floor}–${ceiling} cm da terra): ${
            midHeight(comp) > userHeightCm ? 'sopra la testa' : 'troppo in basso'
          }.`,
        });
      }
    }
    if (idle(box) && box.slot.row === 0 && zoneOf(comp) === 'green') {
      // The busiest box, of a compatible model, that sits in a worse place.
      const better = boxes
        .flatMap((other) => {
          const oc = compOf(other);
          if (!oc || other.slot === null || other.id === box.id || idle(other)) return [];
          const worse = other.slot.row > 0 || zoneOf(oc) !== 'green';
          const swappable =
            fitsModel(other.model, positionOf(box), compartments) &&
            fitsModel(box.model, positionOf(other), compartments);
          return worse && swappable ? [{ other, oc, slot: other.slot }] : [];
        })
        .sort(
          (a, b) =>
            FREQUENCY_RANK[a.other.frequency] - FREQUENCY_RANK[b.other.frequency] ||
            a.other.label.localeCompare(b.other.label, 'it', { numeric: true }),
        )[0];
      if (better) {
        const why = box.frequency === 'rare' ? 'usata di rado' : 'fuori stagione';
        const where = `${better.oc.name}, zona ${ZONE_NAME[zoneOf(better.oc)]}, ${slotName(
          better.slot,
          better.oc,
        )}`;
        out.push({
          boxId: box.id,
          kind: 'rare-in-best-spot',
          message: `Box ${why} nel posto più comodo (zona verde, davanti): «${better.other.name}» è usata più spesso ma sta in ${where}. Valuta uno scambio.`,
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
