import { Link, useSearchParams } from 'react-router-dom';
import { useLayoutEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { QrCode } from '../../components/QrCode';
import { db } from '../../db/schema';
import { getSettings } from '../../db/settings';
import type { Box } from '../../db/types';
import { boxUrl, labelsPointElsewhere, resolvePublicUrl } from '../../lib/qr';
import { BUILD_PUBLIC_URL } from '../../config';
import { chunk, LABELS_PER_SHEET } from '../../lib/qrSvg';
import { useLayoutUpdate } from '../../db/preUpdate';
import { labelFontSize } from '../../lib/labels';

const MM_TO_PX = 96 / 25.4;
const SHEET_W = 190 * MM_TO_PX;
const SHEET_H = 277 * MM_TO_PX;

/** Scale factor so an A4 sheet fits the container width on screen. */
function usePreviewScale() {
  // Callback ref: the preview mounts only after the data has loaded, not on the first render.
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry?.contentRect.width ?? SHEET_W;
      setScale(Math.min(1, w / SHEET_W));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return { ref: setEl, scale };
}

export function PrintPage() {
  const boxes = useLiveQuery(() => db.boxes.toArray(), []);
  const settings = useLiveQuery(() => getSettings(db), []);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const { ref, scale } = usePreviewScale();
  const update = useLayoutUpdate();
  const [params, setParams] = useSearchParams();
  // Boxes whose label changed with the update to the real wardrobe (?cambiate=1 filters them).
  const changed = useMemo(() => new Set(update?.report.relabeled ?? []), [update]);
  const onlyChanged = params.get('cambiate') === '1' && changed.size > 0;

  const sorted = useMemo(
    () =>
      [...(boxes ?? [])]
        .filter((b) => !onlyChanged || changed.has(b.id))
        .sort((a, b) => a.label.localeCompare(b.label, 'it', { numeric: true })),
    [boxes, onlyChanged, changed],
  );
  if (!boxes || !settings || update === undefined) return <p>Caricamento…</p>;

  const base = resolvePublicUrl(settings.qrBaseUrl, BUILD_PUBLIC_URL);
  const selected = sorted.filter((b) => !excluded.has(b.id));
  const sheets = chunk(selected, LABELS_PER_SHEET);

  const toggle = (id: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section>
      <div className="print:hidden">
        <PageHeader title="Stampa etichette">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={selected.length === 0}
            className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent disabled:opacity-50"
          >
            Stampa
          </button>
        </PageHeader>
        <PublicUrlInfo publicUrl={base} />
        {changed.size > 0 && (
          <label className="mb-4 flex min-h-12 items-center gap-3 rounded-xl bg-white p-4 shadow-sm">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={onlyChanged}
              onChange={(e) => {
                setExcluded(new Set());
                setParams(e.target.checked ? { cambiate: '1' } : {}, { replace: true });
              }}
            />
            <span>
              Solo etichette cambiate dopo l’aggiornamento{' '}
              <span className="text-slate-600">({changed.size})</span>
            </span>
          </label>
        )}
        <fieldset className="mb-4 rounded-xl bg-white p-4 shadow-sm">
          <legend className="sr-only">Box da stampare</legend>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold">
              Box da stampare ({selected.length}/{sorted.length})
            </span>
            <span className="flex gap-1">
              <button
                type="button"
                className="min-h-12 px-2 text-sm text-link underline"
                onClick={() => setExcluded(new Set())}
              >
                Tutte
              </button>
              <button
                type="button"
                className="min-h-12 px-2 text-sm text-link underline"
                onClick={() => setExcluded(new Set(sorted.map((b) => b.id)))}
              >
                Nessuna
              </button>
            </span>
          </div>
          <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {sorted.map((b) => (
              <li key={b.id}>
                <label className="flex min-h-12 items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={!excluded.has(b.id)}
                    onChange={() => toggle(b.id)}
                  />
                  <span>
                    <strong>{b.label}</strong> {b.name}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <p className="mb-2 text-sm text-slate-600">
          Anteprima su foglio A4: {sheets.length} {sheets.length === 1 ? 'foglio' : 'fogli'},
          etichette da 9 × 6 cm. In stampa scegli scala 100% («Dimensioni effettive») e ritaglia
          lungo le linee tratteggiate.
        </p>
      </div>

      <div ref={ref} className="space-y-4 print:space-y-0">
        {sheets.map((page, i) => (
          <div
            key={i}
            className="label-preview overflow-hidden bg-white shadow-md print:shadow-none"
            style={{ height: SHEET_H * scale, width: SHEET_W * scale }}
          >
            <div
              className="label-sheet"
              style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}
              data-testid="label-sheet"
            >
              {page.map((b) => (
                <Label key={b.id} box={b} url={boxUrl(base, b.id)} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Label({ box, url }: { box: Box; url: string }) {
  return (
    <article className="print-label" aria-label={`Etichetta ${box.label} ${box.name}`}>
      <div style={{ width: '7mm', background: box.color }} aria-hidden="true" />
      <div style={{ display: 'flex', alignItems: 'center', padding: '0 2mm 0 3mm' }}>
        <QrCode
          text={url}
          title={`QR della box ${box.name}`}
          className="block"
          style={{ width: '36mm', height: '36mm' }}
        />
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          minWidth: 0,
          flex: 1,
          paddingRight: '3mm',
        }}
      >
        <div
          style={{
            fontSize: labelFontSize(box.label),
            lineHeight: 1,
            fontWeight: 800,
            letterSpacing: '-0.5mm',
            whiteSpace: 'nowrap',
          }}
        >
          {box.label}
        </div>
        <div
          style={{
            fontSize: '5mm',
            lineHeight: 1.15,
            fontWeight: 600,
            marginTop: '2mm',
            overflowWrap: 'anywhere',
          }}
        >
          {box.name}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '2mm',
            fontSize: '2.8mm',
            marginTop: '2mm',
            color: '#374151',
          }}
        >
          <span
            data-testid="label-model"
            title={box.model === 'L' ? 'Box grande' : 'Box piccola'}
            style={{
              border: '0.4mm solid #000',
              borderRadius: '1mm',
              padding: '0 1.2mm',
              fontSize: '4mm',
              fontWeight: 800,
              color: '#000',
              lineHeight: 1.2,
            }}
          >
            {box.model}
          </span>
          <span>Codice {box.id}</span>
        </div>
      </div>
    </article>
  );
}

function PublicUrlInfo({ publicUrl }: { publicUrl: string }) {
  const elsewhere = labelsPointElsewhere(window.location.origin, publicUrl);
  return (
    <div className="mb-4 rounded-xl bg-white p-4 text-sm shadow-sm">
      {elsewhere ? (
        <p role="note" className="rounded-lg bg-amber-50 p-2 text-amber-900">
          Le etichette puntano a <strong className="break-all">{publicUrl}</strong>. Stai usando
          l’app da {window.location.origin}: i QR apriranno l’indirizzo pubblico, che non cambia.
        </p>
      ) : (
        <p>
          I QR puntano a <strong className="break-all">{publicUrl}</strong>.
        </p>
      )}
      <Link
        to="/impostazioni"
        className="mt-1 inline-flex min-h-12 items-center text-link underline"
      >
        Cambia l’indirizzo nelle Impostazioni
      </Link>
    </div>
  );
}
