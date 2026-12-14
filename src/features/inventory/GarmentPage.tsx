import { useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useUndo } from '../../components/undoContext';
import { useNow } from '../../components/useNow';
import { db } from '../../db/schema';
import {
  deleteGarments,
  restoreGarments,
  setGarmentPhoto,
  updateGarments,
  useCatalogs,
  type GarmentPatch,
} from '../../db/garments';
import {
  depositGarments,
  sendToLaundry,
  setHomeBox,
  undoMoves,
  useGarmentHistory,
  withdrawGarments,
  type MoveResult,
} from '../../db/moves';
import { compressImage } from '../../lib/image';
import { garmentTitle, identityKey } from '../../lib/garments';
import {
  boxPlace,
  describeLocation,
  describeMove,
  knownBrands,
  locationKey,
} from '../../lib/inventory';
import { formatRelative } from '../../lib/time';
import { usePhotoUrl } from '../boxes/usePhotoUrl';
import { BrandInput, ColorPicker, FitPicker, TypePicker } from './AttributePickers';

const action =
  'min-h-12 flex-1 rounded-lg border px-3 font-medium whitespace-nowrap disabled:opacity-50';

export function GarmentPage() {
  const { garmentId = '' } = useParams();
  const navigate = useNavigate();
  const catalogs = useCatalogs();
  const showUndo = useUndo();
  const now = useNow();
  const data = useLiveQuery(async () => {
    const garment = (await db.garments.get(garmentId)) ?? null;
    const [boxes, compartments, all] = await Promise.all([
      db.boxes.toArray(),
      db.compartments.toArray(),
      db.garments.toArray(),
    ]);
    return { garment, boxes, compartments, all };
  }, [garmentId]);
  const history = useGarmentHistory(garmentId);
  const [scope, setScope] = useState<'one' | 'all'>('all');
  const [brand, setBrand] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [depositTo, setDepositTo] = useState('');
  const photoUrl = usePhotoUrl(data?.garment?.photoBlob);

  if (!data || !history) return <p>Caricamento…</p>;
  const { garment: g, boxes, compartments, all } = data;
  if (!g) {
    return (
      <section>
        <PageHeader title="Capo non trovato" />
        <p className="mb-4">Questo capo non esiste più.</p>
        <Link className="text-link underline" to="/capi">
          Vai all’elenco dei capi
        </Link>
      </section>
    );
  }

  // Identical garments in the same place: edits can apply to all of them.
  const twins = all.filter(
    (x) => identityKey(x) === identityKey(g) && locationKey(x) === locationKey(g),
  );
  const targets = scope === 'all' ? twins.map((x) => x.id) : [g.id];
  const title = garmentTitle(g, catalogs);
  const home = boxes.find((b) => b.id === g.homeBoxId);
  const sortedBoxes = [...boxes].sort((a, b) =>
    a.label.localeCompare(b.label, 'it', { numeric: true }),
  );

  const save = (patch: GarmentPatch) => updateGarments(db, targets, patch);

  async function move(run: () => Promise<MoveResult>, message: (n: number) => string) {
    const res = await run();
    if (res.before.length === 0) return;
    navigator.vibrate?.(30);
    showUndo({ message: message(res.before.length), undo: () => undoMoves(db, [res]) });
  }

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let blob: Blob = file;
    try {
      blob = await compressImage(file);
    } catch {
      // Keep the original file when the browser cannot decode it.
    }
    await setGarmentPhoto(db, g!.id, blob);
  }

  const depositTarget = depositTo || g.homeBoxId || '';

  return (
    <section>
      <PageHeader title={title} />
      <p className="mb-3 text-lg font-medium text-slate-800" data-testid="garment-location">
        {describeLocation(g, boxes, compartments, now)}
        {g.incomplete && <span className="ml-2 text-sm text-amber-700">da completare</span>}
      </p>

      <div className="mb-4">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={`Foto: ${title}`}
            className="max-h-[50vh] w-full rounded-xl bg-slate-200 object-contain"
          />
        ) : null}
        <label className="mt-2 inline-flex min-h-12 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 font-medium">
          {g.photoBlob ? 'Cambia foto' : 'Aggiungi foto'}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => void onPhoto(e)}
          />
        </label>
      </div>

      <h2 className="mb-2 text-lg font-semibold">Azioni</h2>
      <div className="mb-2 flex flex-wrap gap-2">
        {g.location.kind === 'box' ? (
          <button
            type="button"
            className={`${action} border-brand-600 bg-brand-600 text-on-accent`}
            onClick={() =>
              void move(
                () => withdrawGarments(db, [g.id]),
                () => `${title} prelevato.`,
              )
            }
          >
            Preleva
          </button>
        ) : (
          <button
            type="button"
            className={`${action} border-brand-600 bg-brand-600 text-on-accent`}
            disabled={!depositTarget}
            onClick={() =>
              void move(
                () => depositGarments(db, [g.id], depositTarget),
                () => `${title} depositato.`,
              )
            }
          >
            Deposita
          </button>
        )}
        {g.location.kind !== 'laundry' && (
          <button
            type="button"
            className={`${action} border-slate-300 bg-white`}
            onClick={() =>
              void move(
                () => sendToLaundry(db, [g.id]),
                () => `${title}: da lavare.`,
              )
            }
          >
            Da lavare
          </button>
        )}
        <button
          type="button"
          className={`${action} border-red-300 bg-white text-red-700`}
          onClick={() => setConfirmDelete(true)}
        >
          Elimina
        </button>
      </div>
      {g.location.kind !== 'box' && (
        <label className="mb-4 block text-sm">
          Deposita in
          <select
            value={depositTarget}
            onChange={(e) => setDepositTo(e.target.value)}
            className="mt-1 block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3"
          >
            {!g.homeBoxId && <option value="">Scegli una box</option>}
            {sortedBoxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label} {b.name}
                {b.id === g.homeBoxId ? ' (la sua box)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      <h2 className="mt-4 mb-2 text-lg font-semibold">Dettagli</h2>
      {twins.length > 1 && (
        <fieldset className="mb-3 flex gap-2" aria-label="Le modifiche valgono per">
          <ScopeChip pressed={scope === 'all'} onClick={() => setScope('all')}>
            Tutti i {twins.length} uguali
          </ScopeChip>
          <ScopeChip pressed={scope === 'one'} onClick={() => setScope('one')}>
            Solo questo
          </ScopeChip>
        </fieldset>
      )}
      <TypePicker
        collapsible
        catalogs={catalogs}
        value={g.typeId}
        onChange={(typeId) => void save({ typeId })}
      />
      <ColorPicker
        catalogs={catalogs}
        value={g.colorId}
        onChange={(colorId) => void save({ colorId })}
      />
      <details className="mb-3">
        <summary className="flex min-h-12 cursor-pointer items-center font-medium">
          Secondo colore
        </summary>
        <ColorPicker
          catalogs={catalogs}
          legend="Secondo colore"
          value={g.color2Id}
          onChange={(color2Id) => void save({ color2Id: color2Id ?? undefined })}
        />
      </details>
      <FitPicker value={g.fit} onChange={(fit) => void save({ fit: fit ?? undefined })} />
      <BrandInput
        value={brand ?? g.brand ?? ''}
        onChange={setBrand}
        onCommit={() => {
          if (brand !== null && brand !== (g.brand ?? '')) void save({ brand });
          setBrand(null);
        }}
        brands={knownBrands(all)}
      />
      <TextField label="Taglia" value={g.size ?? ''} onCommit={(size) => void save({ size })} />
      <TextField
        label="Tag (separati da virgola)"
        value={g.tags.join(', ')}
        onCommit={(t) => void save({ tags: t.split(',') })}
      />
      <TextField
        label="Note"
        value={g.notes ?? ''}
        onCommit={(notes) => void save({ notes })}
        multiline
      />
      {g.incomplete && (
        <button
          type="button"
          className="mb-3 min-h-12 rounded-lg border border-slate-300 bg-white px-4 font-medium"
          onClick={() => void save({ incomplete: false })}
        >
          Segna come completo
        </button>
      )}

      <label className="mb-4 block">
        <span className="mb-1 block font-medium">Box di casa</span>
        <select
          value={g.homeBoxId ?? ''}
          onChange={(e) =>
            void move(
              () => setHomeBox(db, targets, e.target.value || null),
              () => 'Box di casa cambiata.',
            )
          }
          className="block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3"
        >
          <option value="">Nessuna</option>
          {sortedBoxes.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label} {b.name}
            </option>
          ))}
        </select>
        {home && (
          <span className="mt-1 block text-sm text-slate-600">
            {boxPlace(home, compartments)} ·{' '}
            <Link
              to={`/box/${home.id}`}
              className="inline-flex min-h-12 items-center text-link underline"
            >
              Apri la box
            </Link>
          </span>
        )}
      </label>

      <h2 className="mb-2 text-lg font-semibold">Storico</h2>
      {history.length === 0 ? (
        <p className="rounded-xl bg-white p-3 text-slate-600 shadow-sm">Nessun movimento.</p>
      ) : (
        <ul
          className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm"
          data-testid="garment-history"
        >
          {history.map((m) => (
            <li key={m.id} className="flex justify-between gap-2 p-3 text-sm">
              <span>{describeMove(m, boxes)}</span>
              <span className="shrink-0 text-slate-600">{formatRelative(m.at, now)}</span>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminare il capo?"
        confirmLabel="Elimina"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteGarments(db, [g.id]).then((removed) => {
            showUndo({ message: `${title} eliminato.`, undo: () => restoreGarments(db, removed) });
            navigate('/capi');
          });
        }}
      >
        «{title}» verrà eliminato dall’inventario.
      </ConfirmDialog>
    </section>
  );
}

function ScopeChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-12 flex-1 rounded-lg border px-3 text-sm font-medium ${
        pressed ? 'border-brand-600 bg-brand-600 text-on-accent' : 'border-slate-300 bg-white'
      }`}
    >
      {children}
    </button>
  );
}

/** Text saved when the field is left (or Enter, for one line). */
function TextField({
  label,
  value,
  onCommit,
  multiline,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  multiline?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  const common = {
    value: draft ?? value,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: commit,
    className: 'mt-1 block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3',
  };
  return (
    <label className="mb-3 block font-medium">
      {label}
      {multiline ? (
        <textarea {...common} rows={2} className={`${common.className} py-2 font-normal`} />
      ) : (
        <input
          {...common}
          className={`${common.className} font-normal`}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
        />
      )}
    </label>
  );
}
