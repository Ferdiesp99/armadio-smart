import { useDeferredValue, useMemo, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { Chip } from '../../components/Chip';
import { ColorSwatch } from '../../components/ColorSwatch';
import { GarmentIcon } from '../../components/GarmentIcon';
import { useNow } from '../../components/useNow';
import { db } from '../../db/schema';
import { useCatalogs, useGarments } from '../../db/garments';
import type { Box, Compartment, Garment } from '../../db/types';
import { FITS, normalizeTerm, type Catalogs } from '../../lib/catalog';
import { garmentTitle, typeOf, type GarmentGroup } from '../../lib/garments';
import {
  LOCATION_KINDS,
  LOCATION_NAME,
  describeLocation,
  facetCounts,
  filterGarments,
  incompleteCount,
  inventorySections,
  knownBrands,
  summarize,
  summaryLine,
  type Dimension,
  type InventoryFilters,
} from '../../lib/inventory';
import { filtersFromParams, hasFilters, paramsFromFilters, toggle } from './filtersParams';

/** One row of chips, scrolling sideways; values without matches are hidden unless chosen. */
function ChipRow({ label, children }: { label: string; children: ReactNode[] }) {
  if (children.flat().filter(Boolean).length === 0) return null;
  return (
    <div role="group" aria-label={label} className="-mx-4 mb-2 overflow-x-auto px-4" data-scroll-x>
      <div className="flex w-max gap-2 py-0.5">{children}</div>
    </div>
  );
}

const linkButton = 'inline-flex min-h-12 items-center rounded-lg border px-4 font-semibold';

/** Chip count; read as "Nome: 3" by screen readers. */
function Count({ n }: { n: number }) {
  return (
    <span className="tabular-nums opacity-80">
      <span className="sr-only">: </span>
      {n}
    </span>
  );
}

export function InventoryPage() {
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const deferredQuery = useDeferredValue(filters.query);
  const garments = useGarments();
  const catalogs = useCatalogs();
  const now = useNow();
  const places = useLiveQuery(
    async () => ({
      boxes: await db.boxes.toArray(),
      compartments: await db.compartments.toArray(),
    }),
    [],
  );

  const key = params.toString();
  const effective = useMemo(
    () => ({ ...filtersFromParams(new URLSearchParams(key)), query: deferredQuery }),
    [key, deferredQuery],
  );
  const result = useMemo(
    () => (garments ? filterGarments(garments, effective, catalogs) : []),
    [garments, effective, catalogs],
  );

  if (!garments || !places) return <p>Caricamento…</p>;

  const set = (f: InventoryFilters) => setParams(paramsFromFilters(f), { replace: true });
  const counts = (dim: Dimension) => facetCounts(garments, effective, dim, catalogs);
  const chip = (dim: Dimension, value: string, content: ReactNode, n: number) => (
    <Chip
      key={value}
      pressed={(filters[dim] as string[]).includes(value)}
      onClick={() => set(toggle(filters, dim, value))}
    >
      {content}
      <Count n={n} />
    </Chip>
  );
  const visible = (dim: Dimension, value: string, n: number) =>
    n > 0 || (filters[dim] as string[]).includes(value);

  const typeCounts = counts('typeIds');
  const colorCounts = counts('colorIds');
  const fitCounts = counts('fits');
  const brandCounts = counts('brands');
  const locationCounts = counts('locations');
  const boxCounts = counts('boxIds');
  const allIncomplete = garments.filter((g) => g.incomplete).length;
  const toComplete = incompleteCount(garments, { ...effective, incomplete: false }, catalogs);
  const sortedBoxes = [...places.boxes].sort((a, b) =>
    a.label.localeCompare(b.label, 'it', { numeric: true }),
  );
  const sections = inventorySections(result, catalogs);

  return (
    <section>
      <PageHeader title="Capi" />
      <p className="mb-2 text-sm text-slate-700" data-testid="inventory-summary">
        {summaryLine(summarize(garments))}
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Link
          to="/capi/nuovo"
          className={`${linkButton} border-brand-600 bg-brand-600 text-on-accent`}
        >
          Aggiungi capi
        </Link>
        {allIncomplete > 0 && (
          <Link to="/capi/completa" className={`${linkButton} border-slate-300 bg-white`}>
            Completa ({allIncomplete})
          </Link>
        )}
        <Link to="/capi/importa" className={`${linkButton} border-slate-300 bg-white`}>
          Importa CSV
        </Link>
      </div>

      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className="sticky top-0 z-10 -mx-4 mb-2 bg-slate-50 px-4 py-2"
      >
        <label htmlFor="inventory-search" className="sr-only">
          Cerca tra i capi
        </label>
        <input
          id="inventory-search"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="es. felpa nera oversize"
          value={filters.query}
          onChange={(e) => set({ ...filters, query: e.target.value })}
          className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-lg"
        />
      </form>

      <ChipRow label="Posizione">
        {LOCATION_KINDS.filter((k) => visible('locations', k, locationCounts.get(k) ?? 0)).map(
          (k) => chip('locations', k, LOCATION_NAME[k], locationCounts.get(k) ?? 0),
        )}
        {(toComplete > 0 || filters.incomplete) && (
          <Chip
            pressed={filters.incomplete}
            onClick={() => set({ ...filters, incomplete: !filters.incomplete })}
          >
            Da completare
            <Count n={toComplete} />
          </Chip>
        )}
      </ChipRow>
      <ChipRow label="Tipo">
        {catalogs.types
          .filter((t) => visible('typeIds', t.id, typeCounts.get(t.id) ?? 0))
          .map((t) =>
            chip(
              'typeIds',
              t.id,
              <>
                <GarmentIcon name={t.icon} size={18} />
                {t.name}
              </>,
              typeCounts.get(t.id) ?? 0,
            ),
          )}
      </ChipRow>
      <ChipRow label="Colore">
        {catalogs.colors
          .filter((c) => visible('colorIds', c.id, colorCounts.get(c.id) ?? 0))
          .map((c) =>
            chip(
              'colorIds',
              c.id,
              <>
                <ColorSwatch color={c} size={14} />
                {c.name}
              </>,
              colorCounts.get(c.id) ?? 0,
            ),
          )}
      </ChipRow>
      <ChipRow label="Vestibilità">
        {FITS.filter((f) => visible('fits', f.id, fitCounts.get(f.id) ?? 0)).map((f) =>
          chip('fits', f.id, f.name, fitCounts.get(f.id) ?? 0),
        )}
      </ChipRow>
      <ChipRow label="Marca">
        {knownBrands(garments)
          .map((b) => ({ b, n: brandCounts.get(normalizeTerm(b)) ?? 0 }))
          .filter(({ b, n }) => n > 0 || filters.brands.includes(b))
          .map(({ b, n }) => chip('brands', b, b, n))}
      </ChipRow>
      <ChipRow label="Box">
        {sortedBoxes
          .filter((b) => visible('boxIds', b.id, boxCounts.get(b.id) ?? 0))
          .map((b) => chip('boxIds', b.id, `${b.label} ${b.name}`, boxCounts.get(b.id) ?? 0))}
      </ChipRow>

      <div className="mb-3 flex min-h-12 items-center justify-between gap-2">
        <p role="status" className="text-sm text-slate-700">
          {result.length === 1 ? '1 capo' : `${result.length} capi`}
          {hasFilters(filters) || filters.query ? ' trovati' : ''}
        </p>
        {(hasFilters(filters) || filters.query) && (
          <button
            type="button"
            onClick={() => setParams({}, { replace: true })}
            className="min-h-12 px-2 font-medium text-link underline"
          >
            Azzera filtri
          </button>
        )}
      </div>

      {sections.length === 0 && (
        <p className="rounded-xl bg-white p-3 text-slate-600 shadow-sm">Nessun capo.</p>
      )}
      {sections.map((s) => {
        const type = typeOf({ typeId: s.typeId }, catalogs);
        return (
          <section key={s.typeId} className="mb-4" aria-labelledby={`type-${s.typeId}`}>
            <h2
              id={`type-${s.typeId}`}
              className="mb-1 flex items-center gap-2 text-lg font-semibold"
            >
              <GarmentIcon name={type.icon} />
              {type.name}
              <span className="text-sm font-normal text-slate-600">({s.count})</span>
            </h2>
            <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
              {s.groups.map((g) => (
                <InventoryRow
                  key={g.key}
                  group={g}
                  catalogs={catalogs}
                  boxes={places.boxes}
                  compartments={places.compartments}
                  now={now}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </section>
  );
}

function InventoryRow({
  group,
  catalogs,
  boxes,
  compartments,
  now,
}: {
  group: GarmentGroup;
  catalogs: Catalogs;
  boxes: Box[];
  compartments: Compartment[];
  now: number;
}) {
  const g: Garment = group.sample;
  const color = catalogs.colors.find((c) => c.id === g.colorId);
  const title = garmentTitle(g, catalogs);
  const where = describeLocation(g, boxes, compartments, now);
  return (
    <li data-testid="inventory-row">
      <Link to={`/capi/${g.id}`} className="flex min-h-14 items-center gap-3 p-3">
        {color && <ColorSwatch color={color} size={20} />}
        <span className="min-w-0 flex-1">
          <span className="block font-medium break-words">{title}</span>
          <span className="block text-sm text-slate-600">
            {where}
            {g.incomplete && ' · da completare'}
          </span>
        </span>
        <span className="text-lg font-semibold tabular-nums" data-testid="group-count">
          ×{group.garments.length}
        </span>
      </Link>
    </li>
  );
}
