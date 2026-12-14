import type { Box, Compartment, Garment, GarmentMove } from '../db/types';
import { DEFAULT_CATALOGS, normalizeTerm, type Catalogs } from './catalog';
import { compartmentZone, DEFAULT_USER_HEIGHT_CM, type ComfortZone } from './ergonomics';
import { garmentTitle, groupGarments, typeOf, type GarmentGroup } from './garments';
import { boxesToMove } from './positions';
import { DAY_MS } from './time';

/** Window of the recent activity ("ultimi 30 giorni"). */
export const RECENT_DAYS = 30;
/** Window of "mai prelevati": six months. */
export const IDLE_DAYS = 182;

/** Withdrawals and deposits of a box in the last `days` days. */
export function boxActivity(
  moves: readonly Pick<GarmentMove, 'action' | 'fromBoxId' | 'toBoxId' | 'at'>[],
  boxId: string,
  now: number,
  days = RECENT_DAYS,
): { withdrawals: number; deposits: number } {
  const since = now - days * DAY_MS;
  let withdrawals = 0;
  let deposits = 0;
  for (const m of moves) {
    if (m.at < since) continue;
    if (m.action === 'withdraw' && m.fromBoxId === boxId) withdrawals++;
    if (m.action === 'deposit' && m.toBoxId === boxId) deposits++;
  }
  return { withdrawals, deposits };
}

/** "ultimi 30 giorni: 3 prelievi" (or "nessun prelievo"). */
export function activityLine(withdrawals: number, days = RECENT_DAYS): string {
  const n =
    withdrawals === 0
      ? 'nessun prelievo'
      : withdrawals === 1
        ? '1 prelievo'
        : `${withdrawals} prelievi`;
  return `Ultimi ${days} giorni: ${n}`;
}

export interface UsageRow {
  /** Identical garments (wherever they are), described by the first one. */
  group: GarmentGroup;
  withdrawals: number;
}

/** Most withdrawn garments, identical ones counted together. */
export function mostUsed(
  garments: readonly Garment[],
  moves: readonly Pick<GarmentMove, 'action' | 'garmentId'>[],
  catalogs: Catalogs = DEFAULT_CATALOGS,
  limit = 10,
): UsageRow[] {
  const perGarment = new Map<string, number>();
  for (const m of moves) {
    if (m.action === 'withdraw')
      perGarment.set(m.garmentId, (perGarment.get(m.garmentId) ?? 0) + 1);
  }
  return groupGarments(garments)
    .map((group) => ({
      group,
      withdrawals: group.garments.reduce((n, g) => n + (perGarment.get(g.id) ?? 0), 0),
    }))
    .filter((r) => r.withdrawals > 0)
    .sort(
      (a, b) =>
        b.withdrawals - a.withdrawals ||
        garmentTitle(a.group.sample, catalogs).localeCompare(
          garmentTitle(b.group.sample, catalogs),
          'it',
        ),
    )
    .slice(0, limit);
}

/**
 * Garments never withdrawn in the last `days` days. Only garments owned for at least that
 * long count: a garment added last week has not had the time to be worn.
 */
export function neverWithdrawn(
  garments: readonly Garment[],
  moves: readonly Pick<GarmentMove, 'action' | 'garmentId' | 'at'>[],
  now: number,
  catalogs: Catalogs = DEFAULT_CATALOGS,
  days = IDLE_DAYS,
): GarmentGroup[] {
  const since = now - days * DAY_MS;
  const used = new Set(
    moves.filter((m) => m.action === 'withdraw' && m.at >= since).map((m) => m.garmentId),
  );
  const idle = garments.filter((g) => g.createdAt <= since && !used.has(g.id));
  return groupGarments(idle).sort((a, b) =>
    garmentTitle(a.sample, catalogs).localeCompare(garmentTitle(b.sample, catalogs), 'it'),
  );
}

export interface Bar {
  key: string;
  label: string;
  count: number;
  /** Swatch colour of the bar, for the colours. */
  hex?: string;
}

const byCount = (a: Bar, b: Bar) => b.count - a.count || a.label.localeCompare(b.label, 'it');

function bars(garments: readonly Garment[], keyOf: (g: Garment) => [string, string]): Bar[] {
  const map = new Map<string, Bar>();
  for (const g of garments) {
    const [key, label] = keyOf(g);
    const bar = map.get(key);
    if (bar) bar.count++;
    else map.set(key, { key, label, count: 1 });
  }
  return [...map.values()].sort(byCount);
}

/** How many garments per type, colour and brand (brands ignoring case and accents). */
export function distribution(
  garments: readonly Garment[],
  catalogs: Catalogs = DEFAULT_CATALOGS,
): { types: Bar[]; colors: Bar[]; brands: Bar[] } {
  const colors = bars(garments, (g) => {
    const c = catalogs.colors.find((x) => x.id === g.colorId);
    return c ? [c.id, c.name] : ['', 'Senza colore'];
  }).map((b) => {
    const hex = catalogs.colors.find((x) => x.id === b.key)?.hex;
    return hex ? { ...b, hex } : b;
  });
  return {
    types: bars(garments, (g) => [g.typeId, typeOf(g, catalogs).name]),
    colors,
    brands: bars(garments, (g) =>
      g.brand ? [normalizeTerm(g.brand), g.brand] : ['', 'Senza marca'],
    ),
  };
}

export interface BusyBox {
  box: Box;
  /** Times the box was opened (a withdrawal or deposit of several garments at once is one). */
  opens: number;
  zone: ComfortZone | null;
  boxesToMove: number;
  /** "Valuta di spostarla in un posto più comodo" when it is opened often but hard to reach. */
  advice: string | null;
}

export const MOVE_ADVICE = 'Valuta di spostarla in un posto più comodo';

/** Most opened boxes in the last `days` days, crossed with their comfort zone. */
export function busyBoxes(
  boxes: readonly Box[],
  compartments: readonly Compartment[],
  moves: readonly Pick<GarmentMove, 'action' | 'fromBoxId' | 'toBoxId' | 'at'>[],
  now: number,
  userHeightCm = DEFAULT_USER_HEIGHT_CM,
  days = RECENT_DAYS,
  limit = 5,
): BusyBox[] {
  const since = now - days * DAY_MS;
  const opens = new Map<string, Set<number>>();
  for (const m of moves) {
    if (m.at < since) continue;
    const boxId =
      m.action === 'withdraw' ? m.fromBoxId : m.action === 'deposit' ? m.toBoxId : undefined;
    if (!boxId) continue;
    opens.set(boxId, (opens.get(boxId) ?? new Set()).add(m.at));
  }
  return boxes
    .flatMap((box) => {
      const n = opens.get(box.id)?.size ?? 0;
      if (n === 0) return [];
      const c = compartments.find((x) => x.id === box.compartmentId);
      const zone = c ? compartmentZone(c, userHeightCm) : null;
      const toMove = boxesToMove(box.slot);
      return [
        {
          box,
          opens: n,
          zone,
          boxesToMove: toMove,
          advice: (zone && zone !== 'green') || toMove > 0 ? MOVE_ADVICE : null,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.opens - a.opens || a.box.label.localeCompare(b.box.label, 'it', { numeric: true }),
    )
    .slice(0, limit);
}
