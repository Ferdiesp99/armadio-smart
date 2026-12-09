import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { QrCode } from '../../components/QrCode';
import { db } from '../../db/schema';
import { getSettings, saveSettings } from '../../db/settings';
import type { Box } from '../../db/types';
import { appBaseUrl, boxUrl, isLocalOnlyUrl, normalizeBaseUrl } from '../../lib/qr';
import { chunk, LABELS_PER_SHEET } from '../../lib/qrSvg';

const MM_TO_PX = 96 / 25.4;
const SHEET_W = 190 * MM_TO_PX;
const SHEET_H = 277 * MM_TO_PX;

/** Scale factor so an A4 sheet fits the container width on screen. */
function usePreviewScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry?.contentRect.width ?? SHEET_W;
      setScale(Math.min(1, w / SHEET_W));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, scale };
}

export function PrintPage() {
  const boxes = useLiveQuery(() => db.boxes.toArray(), []);
  const settings = useLiveQuery(() => getSettings(db), []);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const { ref, scale } = usePreviewScale();

  const sorted = useMemo(
    () =>
      [...(boxes ?? [])].sort((a, b) => a.label.localeCompare(b.label, 'it', { numeric: true })),
    [boxes],
  );
  if (!boxes || !settings) return <p>Caricamento…</p>;

  const base = settings.qrBaseUrl || appBaseUrl(window.location);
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
            className="min-h-11 rounded-lg bg-brand-600 px-4 font-medium text-on-accent disabled:opacity-50"
          >
            Stampa
          </button>
        </PageHeader>
        <BaseUrlField key={settings.qrBaseUrl} current={settings.qrBaseUrl} effective={base} />
        <fieldset className="mb-4 rounded-xl bg-white p-4 shadow-sm">
          <legend className="sr-only">Box da stampare</legend>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold">
              Box da stampare ({selected.length}/{sorted.length})
            </span>
            <span className="flex gap-1">
              <button
                type="button"
                className="min-h-11 px-2 text-sm text-brand-600 underline"
                onClick={() => setExcluded(new Set())}
              >
                Tutte
              </button>
              <button
                type="button"
                className="min-h-11 px-2 text-sm text-brand-600 underline"
                onClick={() => setExcluded(new Set(sorted.map((b) => b.id)))}
              >
                Nessuna
              </button>
            </span>
          </div>
          <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {sorted.map((b) => (
              <li key={b.id}>
                <label className="flex min-h-11 items-center gap-2">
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
        <div style={{ fontSize: '19mm', lineHeight: 1, fontWeight: 800, letterSpacing: '-0.5mm' }}>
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
        <div style={{ fontSize: '2.8mm', marginTop: '2mm', color: '#374151' }}>Codice {box.id}</div>
      </div>
    </article>
  );
}

function BaseUrlField({ current, effective }: { current: string; effective: string }) {
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mb-4 rounded-xl bg-white p-4 shadow-sm">
      <label htmlFor="qr-base" className="mb-1 block font-semibold">
        Indirizzo nei QR
      </label>
      <div className="flex gap-2">
        <input
          id="qr-base"
          value={value}
          placeholder={effective}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          inputMode="url"
          autoComplete="off"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3"
        />
        <button
          type="button"
          className="min-h-11 rounded-lg border border-slate-300 px-3 font-medium"
          onClick={() => {
            if (!value.trim()) {
              void saveSettings(db, { qrBaseUrl: '' });
              return;
            }
            const n = normalizeBaseUrl(value);
            if (n) void saveSettings(db, { qrBaseUrl: n });
            else setError('Indirizzo non valido: deve iniziare con https:// o http://');
          }}
        >
          Salva
        </button>
      </div>
      <p className="mt-1 text-sm text-slate-600">Vuoto = indirizzo con cui hai aperto l’app.</p>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
      {isLocalOnlyUrl(effective) && (
        <p role="note" className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
          Attenzione: «{effective}» funziona solo su questo computer. Per leggere i QR dal telefono
          apri l’app dall’indirizzo di rete (es. https://192.168.1.10:5173/) oppure scrivilo qui
          sopra.
        </p>
      )}
    </div>
  );
}
