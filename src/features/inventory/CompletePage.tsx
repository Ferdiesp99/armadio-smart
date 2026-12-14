import { useRef, useState, type TouchEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { Chip } from '../../components/Chip';
import { useNow } from '../../components/useNow';
import { db } from '../../db/schema';
import { updateGarments, useCatalogs, useGarments, type GarmentPatch } from '../../db/garments';
import type { Fit, Garment } from '../../db/types';
import { garmentTitle, identityKey } from '../../lib/garments';
import { describeLocation, knownBrands, locationKey } from '../../lib/inventory';
import { BrandInput, ColorPicker, FitPicker, TypePicker } from './AttributePickers';

const twinKey = (g: Garment) => `${identityKey(g)}|${locationKey(g)}`;

/** Minimum horizontal swipe, in px, that counts as "next". */
const SWIPE = 60;

/**
 * Guided completion of the garments marked "da completare", one at a time, full screen.
 * Identical garments in the same place are completed together ("Questi 5 sono uguali").
 * "Avanti" (or a swipe to the left) saves what was chosen and shows the next one.
 */
export function CompletePage() {
  const garments = useGarments();
  // The queue is fixed when the page opens: completed garments do not move the counter back.
  const [queue, setQueue] = useState<string[] | null>(null);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());

  if (!garments) return <p>Caricamento…</p>;
  if (queue === null) {
    const list = garments
      .filter((g) => g.incomplete)
      .sort((a, b) => twinKey(a).localeCompare(twinKey(b)) || a.createdAt - b.createdAt)
      .map((g) => g.id);
    setQueue(list);
    return <p>Caricamento…</p>;
  }

  const byId = new Map(garments.map((g) => [g.id, g]));
  const open = queue.filter((id) => !done.has(id) && byId.has(id));
  const current = open[0] ? byId.get(open[0]) : undefined;
  const twins = current
    ? open.map((id) => byId.get(id) as Garment).filter((g) => twinKey(g) === twinKey(current))
    : [];

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-slate-50 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-3xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">Da completare</h1>
          <Link
            to="/capi"
            className="flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 font-medium"
          >
            Chiudi
          </Link>
        </div>
        {current ? (
          <CompleteCard
            key={current.id}
            garment={current}
            twins={twins}
            position={queue.length - open.length + 1}
            total={queue.length}
            brands={knownBrands(garments)}
            onNext={(ids) => setDone((d) => new Set([...d, ...ids]))}
          />
        ) : (
          <div className="rounded-xl bg-white p-4 text-center shadow-sm">
            <p className="mb-4 text-lg font-medium">
              {queue.length === 0
                ? 'Nessun capo da completare.'
                : 'Fatto! Tutti i capi sono stati visti.'}
            </p>
            <Link
              to="/capi"
              className="inline-flex min-h-12 items-center rounded-lg bg-brand-600 px-4 font-semibold text-on-accent"
            >
              Torna ai capi
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

function CompleteCard({
  garment: g,
  twins,
  position,
  total,
  brands,
  onNext,
}: {
  garment: Garment;
  twins: Garment[];
  position: number;
  total: number;
  brands: readonly string[];
  onNext: (ids: string[]) => void;
}) {
  const catalogs = useCatalogs();
  const now = useNow();
  const places = useLiveQuery(
    async () => ({
      boxes: await db.boxes.toArray(),
      compartments: await db.compartments.toArray(),
    }),
    [],
  );
  const [typeId, setTypeId] = useState(g.typeId);
  const [colorId, setColorId] = useState(g.colorId);
  const [fit, setFit] = useState<Fit | null>(g.fit ?? null);
  const [brand, setBrand] = useState(g.brand ?? '');
  const [all, setAll] = useState(true);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const targets = all ? twins.map((t) => t.id) : [g.id];

  async function next() {
    const patch: GarmentPatch = {};
    if (typeId !== g.typeId) patch.typeId = typeId;
    if (colorId !== g.colorId) patch.colorId = colorId;
    if ((fit ?? undefined) !== g.fit) patch.fit = fit ?? undefined;
    if (brand.trim() !== (g.brand ?? '')) patch.brand = brand;
    if (Object.keys(patch).length > 0) await updateGarments(db, targets, patch);
    onNext(targets);
  }

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    touch.current = t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    const t = e.changedTouches[0];
    touch.current = null;
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    if (dx < -SWIPE && Math.abs(t.clientY - start.y) < Math.abs(dx) / 2) void next();
  };

  return (
    <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <p className="mb-1 text-sm font-medium text-slate-700" data-testid="complete-progress">
        {position} di {total}
      </p>
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        <div className="h-full bg-brand-600" style={{ width: `${(position / total) * 100}%` }} />
      </div>
      <h2 className="text-lg font-semibold">{garmentTitle(g, catalogs)}</h2>
      <p className="mb-3 text-slate-700">
        {places ? describeLocation(g, places.boxes, places.compartments, now) : ''}
        {g.notes ? ` · ${g.notes}` : ''}
      </p>
      {twins.length > 1 && (
        <div className="mb-3">
          <Chip pressed={all} onClick={() => setAll((v) => !v)}>
            Questi {twins.length} sono uguali
          </Chip>
        </div>
      )}
      <TypePicker catalogs={catalogs} value={typeId} onChange={setTypeId} collapsible />
      <ColorPicker catalogs={catalogs} value={colorId} onChange={setColorId} />
      <FitPicker value={fit ?? undefined} onChange={setFit} />
      <BrandInput value={brand} onChange={setBrand} brands={brands} />
      <p className="mb-2 text-sm text-slate-700">Scorri a sinistra o tocca «Avanti».</p>
      <button
        type="button"
        onClick={() => void next()}
        className="sticky bottom-2 min-h-14 w-full rounded-xl bg-brand-600 px-4 text-lg font-semibold text-on-accent shadow"
      >
        Avanti
      </button>
    </div>
  );
}
