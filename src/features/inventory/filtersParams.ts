import type { Fit } from '../../db/types';
import { FITS } from '../../lib/catalog';
import {
  LOCATION_KINDS,
  NO_FILTERS,
  type Dimension,
  type InventoryFilters,
  type LocationKind,
} from '../../lib/inventory';

/** URL parameter of each filter dimension (Italian, shareable: `#/capi?tipo=felpa&pos=out`). */
export const PARAM: Record<Dimension, string> = {
  typeIds: 'tipo',
  colorIds: 'colore',
  fits: 'vest',
  brands: 'marca',
  locations: 'pos',
  boxIds: 'box',
};
export const QUERY_PARAM = 'q';
export const INCOMPLETE_PARAM = 'completare';

const FIT_IDS = FITS.map((f) => f.id) as readonly string[];

export function filtersFromParams(p: URLSearchParams): InventoryFilters {
  return {
    typeIds: p.getAll(PARAM.typeIds),
    colorIds: p.getAll(PARAM.colorIds),
    fits: p.getAll(PARAM.fits).filter((f): f is Fit => FIT_IDS.includes(f)),
    brands: p.getAll(PARAM.brands),
    locations: p
      .getAll(PARAM.locations)
      .filter((l): l is LocationKind => (LOCATION_KINDS as readonly string[]).includes(l)),
    boxIds: p.getAll(PARAM.boxIds),
    incomplete: p.get(INCOMPLETE_PARAM) === '1',
    query: p.get(QUERY_PARAM) ?? '',
  };
}

export function paramsFromFilters(f: InventoryFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.query) p.set(QUERY_PARAM, f.query);
  for (const dim of Object.keys(PARAM) as Dimension[]) {
    for (const v of f[dim]) p.append(PARAM[dim], v);
  }
  if (f.incomplete) p.set(INCOMPLETE_PARAM, '1');
  return p;
}

export function hasFilters(f: InventoryFilters): boolean {
  return (
    paramsFromFilters({ ...f, query: '' }).toString() !==
    paramsFromFilters({ ...NO_FILTERS }).toString()
  );
}

/** Adds or removes one value of a dimension. */
export function toggle(f: InventoryFilters, dim: Dimension, value: string): InventoryFilters {
  const cur = f[dim] as string[];
  const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
  return { ...f, [dim]: next };
}
