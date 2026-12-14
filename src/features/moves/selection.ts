import type { GarmentGroup } from '../../lib/garments';

/** How many garments of each group (by key) are selected. */
export type Selection = Readonly<Record<string, number>>;

/** Ids chosen: the first `n` garments of each group. */
export function selectedIds(groups: readonly GarmentGroup[], selection: Selection): string[] {
  return groups.flatMap((g) => g.garments.slice(0, selection[g.key] ?? 0).map((x) => x.id));
}
