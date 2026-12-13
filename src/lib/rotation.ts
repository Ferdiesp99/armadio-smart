import type { Box, Compartment, Position, Season } from '../db/types';
import { FREQUENCY_RANK } from './labels';
import {
  boxAt,
  describePosition,
  fitsModel,
  formatPositionKey,
  positionOf,
  slotsOf,
} from './positions';
import { IDEAL_REACH_CM } from './ergonomics';

export type ActiveSeason = Exclude<Season, 'all'>;

export interface SeasonMonths {
  winterMonths: readonly number[];
  summerMonths: readonly number[];
}

export const SEASON_NAME: Record<ActiveSeason, string> = { winter: 'Inverno', summer: 'Estate' };

/** Season for a month (1-12); winter wins on overlap; null in transition months. */
export function seasonForMonth(month: number, s: SeasonMonths): ActiveSeason | null {
  if (s.winterMonths.includes(month)) return 'winter';
  if (s.summerMonths.includes(month)) return 'summer';
  return null;
}

export interface RotationSuggestion {
  id: string;
  kind: 'forward' | 'to-back';
  season: ActiveSeason;
  boxId: string;
  target: Position;
  /** Box that gets swapped, if the target is occupied. */
  otherBoxId?: string;
  /** "Inverno: porta «Uscita invernale» più avanti". */
  title: string;
  /** "Scambio con «Calcio» (Vano alto → centro)". */
  detail: string;
}

const mid = (c: Compartment) => (c.heightFromFloorCm[0] + c.heightFromFloorCm[1]) / 2;

function isOutOfSeason(box: Box, season: ActiveSeason): boolean {
  return box.season !== 'all' && box.season !== season;
}

interface Candidate {
  pos: Position;
  occupant?: Box;
  comp: Compartment;
}

function allPositions(boxes: readonly Box[], compartments: readonly Compartment[]): Candidate[] {
  const out: Candidate[] = [];
  for (const comp of compartments) {
    for (const slot of slotsOf(comp)) {
      const pos = { compartmentId: comp.id, slot };
      const occupant = boxAt(pos, boxes);
      out.push(occupant ? { pos, occupant, comp } : { pos, comp });
    }
  }
  return out;
}

function swapDetail(c: Candidate, compartments: readonly Compartment[]): string {
  const where = describePosition(c.pos, compartments, false);
  return c.occupant ? `Scambio con «${c.occupant.name}» (${where})` : `Sposta in ${where} (libera)`;
}

/**
 * Seasonal rotation suggestions (pure):
 * - out of season, a seasonal box at the front or middle → move it to the back;
 * - in season, a seasonal box at the back → bring it to the middle or front, swapping it
 *   with a rare or out-of-season box (or a free slot). If none exists, a weekly box is used
 *   as a fallback. Seasonal boxes marked "rare" (e.g. snow gear) are not brought forward.
 */
export function suggestRotations(
  boxes: readonly Box[],
  compartments: readonly Compartment[],
  months: SeasonMonths,
  date: Date,
): RotationSuggestion[] {
  const season = seasonForMonth(date.getMonth() + 1, months);
  if (!season) return [];
  const positions = allPositions(boxes, compartments);
  const used = new Set<string>();
  const out: RotationSuggestion[] = [];
  const compOf = (b: Box) => compartments.find((c) => c.id === b.compartmentId);
  const sorted = [...boxes].sort((a, b) => a.label.localeCompare(b.label, 'it', { numeric: true }));

  for (const box of sorted) {
    const comp = compOf(box);
    if (!comp || box.slot === null || box.season === 'all' || used.has(box.id)) continue;
    const row = box.slot.row;
    const last = comp.rows - 1;
    // A target is usable if not already part of a suggestion and the two boxes fit (S↔S, L↔L).
    const free = (c: Candidate) =>
      (!c.occupant || !used.has(c.occupant.id)) &&
      fitsModel(box.model, c.pos, compartments) &&
      (!c.occupant || fitsModel(c.occupant.model, positionOf(box), compartments));

    if (isOutOfSeason(box, season) && row < last) {
      const target = positions
        .filter((c) => c.pos.slot?.row === c.comp.rows - 1 && c.occupant?.id !== box.id && free(c))
        .filter((c) => !c.occupant || !isOutOfSeason(c.occupant, season))
        .sort(
          (a, b) =>
            Number(b.comp.id === comp.id) - Number(a.comp.id === comp.id) ||
            Number(Boolean(a.occupant)) - Number(Boolean(b.occupant)) ||
            FREQUENCY_RANK[a.occupant?.frequency ?? 'rare'] -
              FREQUENCY_RANK[b.occupant?.frequency ?? 'rare'],
        )[0];
      if (!target) continue;
      out.push(build('to-back', season, box, target, compartments, `porta «${box.name}» in fondo`));
      used.add(box.id);
      if (target.occupant) used.add(target.occupant.id);
      continue;
    }

    if (box.season === season && row === last && last > 0 && box.frequency !== 'rare') {
      const front = positions.filter(
        (c) => c.pos.slot !== null && c.pos.slot.row < c.comp.rows - 1 && free(c),
      );
      const rank = (c: Candidate) =>
        Number(c.comp.id !== comp.id) * 100 +
        (c.comp.rows - 2 - (c.pos.slot?.row ?? 0)) * 10 +
        Math.abs(mid(c.comp) - IDEAL_REACH_CM) / 100;
      const primary = front
        .filter(
          (c) =>
            !c.occupant || c.occupant.frequency === 'rare' || isOutOfSeason(c.occupant, season),
        )
        .sort((a, b) => rank(a) - rank(b))[0];
      const fallback = front
        .filter((c) => c.occupant?.frequency === 'weekly' && c.occupant.season === 'all')
        .sort((a, b) => rank(a) - rank(b))[0];
      const target = primary ?? fallback;
      if (!target) continue;
      out.push(
        build('forward', season, box, target, compartments, `porta «${box.name}» più avanti`),
      );
      used.add(box.id);
      if (target.occupant) used.add(target.occupant.id);
    }
  }
  return out;
}

function build(
  kind: RotationSuggestion['kind'],
  season: ActiveSeason,
  box: Box,
  target: Candidate,
  compartments: readonly Compartment[],
  action: string,
): RotationSuggestion {
  return {
    id: `${kind}:${box.id}:${formatPositionKey(target.pos)}`,
    kind,
    season,
    boxId: box.id,
    target: target.pos,
    ...(target.occupant ? { otherBoxId: target.occupant.id } : {}),
    title: `${SEASON_NAME[season]}: ${action}`,
    detail: swapDetail(target, compartments),
  };
}

/** Toggles a month in one season list, removing it from the other to avoid overlaps. */
export function toggleMonth(
  months: SeasonMonths,
  season: ActiveSeason,
  month: number,
): { winterMonths: number[]; summerMonths: number[] } {
  const own = season === 'winter' ? months.winterMonths : months.summerMonths;
  const other = season === 'winter' ? months.summerMonths : months.winterMonths;
  const nextOwn = own.includes(month) ? own.filter((m) => m !== month) : [...own, month];
  const nextOther = other.filter((m) => m !== month);
  const sort = (l: number[]) => [...l].sort((a, b) => a - b);
  return season === 'winter'
    ? { winterMonths: sort(nextOwn), summerMonths: sort(nextOther) }
    : { winterMonths: sort(nextOther), summerMonths: sort(nextOwn) };
}

export const MONTH_SHORT = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
];
