import { useMemo, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { useUndo } from '../../components/undoContext';
import { db } from '../../db/schema';
import { importGarmentRows, restoreGarments, useCatalogs } from '../../db/garments';
import {
  CSV_COLUMNS,
  csvTemplate,
  readGarmentCsv,
  rowErrorText,
  type CsvGarmentRow,
} from '../../lib/csv';
import { garmentTitle } from '../../lib/garments';

const button =
  'inline-flex min-h-12 items-center justify-center rounded-lg border px-4 font-semibold disabled:opacity-50';

function downloadTemplate(text: string) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${text}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modello-capi.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * CSV import: template download, file or pasted text, preview with errors on their line,
 * and nothing saved until "Importa" is pressed (only when there are no errors).
 */
export function ImportCsvPage() {
  const catalogs = useCatalogs();
  const showUndo = useUndo();
  const boxes = useLiveQuery(() => db.boxes.toArray(), []);
  const [text, setText] = useState('');
  const [result, setResult] = useState<string | null>(null);

  const sortedBoxes = useMemo(
    () =>
      [...(boxes ?? [])].sort((a, b) => a.label.localeCompare(b.label, 'it', { numeric: true })),
    [boxes],
  );
  const check = useMemo(
    () => (text.trim() && boxes ? readGarmentCsv(text, catalogs, boxes) : null),
    [text, catalogs, boxes],
  );

  if (!boxes) return <p>Caricamento…</p>;

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setResult(null);
    setText(await file.text());
  }

  async function confirm(rows: CsvGarmentRow[]) {
    const created = await importGarmentRows(db, rows);
    const message =
      created.length === 1 ? 'Importato 1 capo.' : `Importati ${created.length} capi.`;
    setResult(message);
    setText('');
    showUndo({
      message,
      undo: () =>
        restoreGarments(
          db,
          [],
          created.map((g) => g.id),
        ),
    });
  }

  const boxName = (id: string | null) => {
    const b = id ? boxes.find((x) => x.id === id) : undefined;
    return b ? `${b.label} ${b.name}` : 'senza box (fuori)';
  };
  const total = check?.rows.reduce((n, r) => n + r.quantity, 0) ?? 0;
  const problems = check ? check.fileErrors.length + check.errors.length : 0;

  return (
    <section>
      <PageHeader title="Importa CSV" />
      <p className="mb-2 text-slate-700">
        Una riga per capo (o per gruppo di capi uguali, con la quantità). Colonne:{' '}
        <code className="text-sm break-words">{CSV_COLUMNS.join(', ')}</code>. Maiuscole e accenti
        non contano; vanno bene anche i sinonimi («nera», «tshirt», «aderente»). Per la box usa il
        codice dell’etichetta (es. «{sortedBoxes[0]?.label ?? 'A3·0'}») o il nome.
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          className={`${button} border-slate-300 bg-white`}
          onClick={() => downloadTemplate(csvTemplate(sortedBoxes))}
        >
          Scarica il modello
        </button>
        <label className={`${button} cursor-pointer border-brand-600 bg-brand-600 text-on-accent`}>
          Scegli il file CSV
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            className="sr-only"
            onChange={(e) => void onFile(e)}
          />
        </label>
      </div>

      <label className="mb-4 block font-medium">
        Testo del CSV (puoi incollarlo o correggerlo qui)
        <textarea
          value={text}
          onChange={(e) => {
            setResult(null);
            setText(e.target.value);
          }}
          rows={6}
          spellCheck={false}
          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-normal"
        />
      </label>

      {result && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-green-50 px-3 py-2 font-medium text-green-800"
        >
          {result}{' '}
          <Link to="/capi" className="text-link underline">
            Vedi i capi
          </Link>
        </p>
      )}

      {check && (
        <>
          <h2 className="mb-2 text-lg font-semibold">Anteprima</h2>
          {problems > 0 && (
            <div role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-red-800">
              <p className="font-semibold">
                {problems === 1
                  ? 'C’è un errore: correggilo e riprova.'
                  : `Ci sono ${problems} errori: correggili e riprova.`}
              </p>
              <ul className="mt-1 list-disc pl-5" data-testid="csv-errors">
                {check.fileErrors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
                {check.errors.map((e) => (
                  <li key={e.line}>{rowErrorText(e)}</li>
                ))}
              </ul>
            </div>
          )}
          {check.rows.length > 0 && (
            <ol
              className="mb-3 divide-y divide-slate-200 rounded-xl bg-white shadow-sm"
              data-testid="csv-preview"
            >
              {check.rows.map((r) => (
                <li key={r.line} className="flex gap-2 px-3 py-2 text-sm">
                  <span className="w-14 shrink-0 text-slate-600">Riga {r.line}</span>
                  <span className="min-w-0">
                    <strong>
                      {r.quantity} × {garmentTitle(r, catalogs)}
                    </strong>{' '}
                    → {boxName(r.homeBoxId)}
                    {r.colorId === null && <span className="text-amber-700"> · da completare</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <button
            type="button"
            disabled={problems > 0 || total === 0}
            onClick={() => void confirm(check.rows)}
            className={`${button} w-full border-brand-600 bg-brand-600 text-on-accent`}
          >
            {problems > 0
              ? 'Correggi gli errori per importare'
              : total === 1
                ? 'Importa 1 capo'
                : `Importa ${total} capi`}
          </button>
        </>
      )}
    </section>
  );
}
