import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { useUndo } from '../../components/undoContext';
import { db } from '../../db/schema';
import { addGarments, restoreGarments, useCatalogs, useGarments } from '../../db/garments';
import type { Fit } from '../../db/types';
import { garmentTitle } from '../../lib/garments';
import { knownBrands } from '../../lib/inventory';
import { BrandInput, ColorPicker, FitPicker, TypePicker } from './AttributePickers';

/** Most identical garments added in one go from this page. */
const MAX_SAME = 20;

const stepper =
  'flex size-12 items-center justify-center rounded-full border border-slate-300 bg-white text-2xl font-semibold disabled:opacity-40';

/**
 * Quick add with taps: type icon, colour swatch, fit, brand, "how many identical" and home box.
 * "Salva e aggiungi un altro simile" keeps type, brand and box for the next one.
 */
export function AddGarmentPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const showUndo = useUndo();
  const catalogs = useCatalogs();
  const garments = useGarments();
  const boxes = useLiveQuery(() => db.boxes.toArray(), []);

  const [typeId, setTypeId] = useState<string | null>(null);
  const [colorId, setColorId] = useState<string | null>(null);
  const [fit, setFit] = useState<Fit | null>(null);
  const [brand, setBrand] = useState('');
  const [count, setCount] = useState(1);
  const [boxId, setBoxId] = useState(params.get('box') ?? '');

  if (!boxes || !garments) return <p>Caricamento…</p>;
  const sortedBoxes = [...boxes].sort((a, b) =>
    a.label.localeCompare(b.label, 'it', { numeric: true }),
  );
  const homeBoxId = boxes.some((b) => b.id === boxId) ? boxId : '';

  async function save(again: boolean) {
    if (!typeId) return;
    const created = await addGarments(
      db,
      {
        typeId,
        colorId,
        tags: [],
        ...(fit ? { fit } : {}),
        ...(brand.trim() ? { brand: brand.trim() } : {}),
        incomplete: colorId === null,
      },
      count,
      { homeBoxId: homeBoxId || null },
    );
    const first = created[0];
    if (!first) return;
    const name = garmentTitle(first, catalogs);
    const message =
      created.length === 1 ? `Aggiunto: ${name}` : `Aggiunti ${created.length} × ${name}`;
    navigator.vibrate?.(30);
    showUndo({
      message,
      undo: () =>
        restoreGarments(
          db,
          [],
          created.map((g) => g.id),
        ),
    });
    if (!again) {
      navigate(homeBoxId ? `/box/${homeBoxId}` : '/capi');
      return;
    }
    setColorId(null);
    setFit(null);
    setCount(1);
    window.scrollTo?.({ top: 0 });
  }

  return (
    <section>
      <PageHeader title="Aggiungi capi" />
      <TypePicker catalogs={catalogs} value={typeId} onChange={setTypeId} />
      <ColorPicker catalogs={catalogs} value={colorId} onChange={setColorId} />
      <FitPicker value={fit ?? undefined} onChange={setFit} />
      <BrandInput value={brand} onChange={setBrand} brands={knownBrands(garments)} />

      <fieldset className="mb-3">
        <legend className="mb-1 font-medium">Quanti uguali?</legend>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className={stepper}
            aria-label="Uno in meno"
            disabled={count <= 1}
            onClick={() => setCount((n) => Math.max(1, n - 1))}
          >
            −
          </button>
          <output
            className="min-w-10 text-center text-2xl font-semibold tabular-nums"
            data-testid="same-count"
          >
            {count}
          </output>
          <button
            type="button"
            className={stepper}
            aria-label="Uno in più"
            disabled={count >= MAX_SAME}
            onClick={() => setCount((n) => Math.min(MAX_SAME, n + 1))}
          >
            +
          </button>
        </div>
      </fieldset>

      <label className="mb-4 block font-medium">
        Box di casa
        <select
          value={homeBoxId}
          onChange={(e) => setBoxId(e.target.value)}
          className="mt-1 block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal"
        >
          <option value="">Nessuna (resta fuori)</option>
          {sortedBoxes.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label} · {b.name}
            </option>
          ))}
        </select>
      </label>

      {!typeId && <p className="mb-2 text-sm text-slate-700">Scegli prima il tipo.</p>}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={!typeId}
          onClick={() => void save(true)}
          className="min-h-12 rounded-lg border border-brand-600 bg-white px-4 font-semibold text-link disabled:opacity-50"
        >
          Salva e aggiungi un altro simile
        </button>
        <button
          type="button"
          disabled={!typeId}
          onClick={() => void save(false)}
          className="min-h-12 rounded-lg border border-brand-600 bg-brand-600 px-4 font-semibold text-on-accent disabled:opacity-50"
        >
          Salva
        </button>
      </div>
    </section>
  );
}
