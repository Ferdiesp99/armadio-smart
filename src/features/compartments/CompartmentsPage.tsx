import { useState, type FormEvent } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { db } from '../../db/schema';
import { useBoxes } from '../../db/hooks';
import { useActiveWardrobe } from '../../db/wardrobes';
import type { Compartment } from '../../db/types';
import {
  addCompartment,
  CompartmentNotEmptyError,
  deleteCompartment,
  reorderCompartment,
  updateCompartment,
  type CompartmentInput,
} from '../../db/actions';

const DEFAULT_INPUT: CompartmentInput = {
  name: '',
  heightFromFloorCm: [0, 30],
  innerSizeCm: { width: 38, height: 30, depth: 83 },
  openingWidthCm: 36,
  rows: 3,
  cols: 1,
  boxModel: null,
  available: true,
};

export function CompartmentsPage() {
  const activeState = useActiveWardrobe();
  const compartments = activeState?.compartments;
  const boxes = useBoxes();
  const wardrobe = activeState?.active;
  const many = (activeState?.wardrobes.length ?? 0) > 1;
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Compartment | null>(null);

  if (!compartments || !boxes) return <p>Caricamento…</p>;
  const boxCount = (id: string) => boxes.filter((b) => b.compartmentId === id).length;

  return (
    <section>
      <PageHeader title="Vani" />
      {many && wardrobe && <p className="mb-1 font-medium">Armadio: {wardrobe.name}</p>}
      <p className="mb-3 text-sm text-slate-600">
        Ordine dall’alto verso il basso, come appaiono sulla mappa.
      </p>
      <ul className="space-y-2">
        {compartments.map((c, i) => (
          <li
            key={c.id}
            className="rounded-xl bg-white p-3 shadow-sm"
            data-testid="compartment-row"
          >
            {editing === c.id ? (
              <CompartmentForm
                initial={c}
                onCancel={() => setEditing(null)}
                onSave={async (input) => {
                  const moved = await updateCompartment(db, c.id, input);
                  setEditing(null);
                  setStatus(
                    moved.length > 0
                      ? `${input.name} aggiornato. ${moved.length} box spostate «Fuori dall’armadio».`
                      : `${input.name} aggiornato.`,
                  );
                }}
              />
            ) : (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {c.name} <span className="text-sm font-normal text-slate-600">({c.code})</span>
                  </p>
                  <p className="text-sm text-slate-600">
                    {c.heightFromFloorCm[0]}–{c.heightFromFloorCm[1]} cm da terra ·{' '}
                    {c.available
                      ? `${c.rows}×${c.cols} posizioni${c.boxModel ? ` · box ${c.boxModel}` : ''} · ${boxCount(c.id)} box`
                      : 'non disponibile'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Interno {c.innerSizeCm.width}×{c.innerSizeCm.height}×{c.innerSizeCm.depth} cm,
                    apertura {c.openingWidthCm} cm
                  </p>
                </div>
                <div className="flex shrink-0 flex-col">
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => void reorderCompartment(db, c.id, -1)}
                    aria-label={`Sposta su ${c.name}`}
                    className="min-h-12 min-w-12 disabled:opacity-30"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    disabled={i === compartments.length - 1}
                    onClick={() => void reorderCompartment(db, c.id, 1)}
                    aria-label={`Sposta giù ${c.name}`}
                    className="min-h-12 min-w-12 disabled:opacity-30"
                  >
                    ▼
                  </button>
                </div>
                <div className="flex shrink-0 flex-col">
                  <button
                    type="button"
                    onClick={() => setEditing(c.id)}
                    className="min-h-12 px-2 font-medium text-link"
                    aria-label={`Modifica ${c.name}`}
                  >
                    Modifica
                  </button>
                  <button
                    type="button"
                    onClick={() => setToDelete(c)}
                    className="min-h-12 px-2 font-medium text-red-700"
                    aria-label={`Elimina ${c.name}`}
                  >
                    Elimina
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {status && (
        <p role="status" className="mt-3 text-sm text-green-700">
          {status}
        </p>
      )}
      <div className="mt-4">
        {editing === 'new' ? (
          <div className="rounded-xl bg-white p-3 shadow-sm">
            <CompartmentForm
              initial={DEFAULT_INPUT}
              onCancel={() => setEditing(null)}
              onSave={async (input) => {
                if (!wardrobe) return;
                await addCompartment(db, wardrobe.id, input);
                setEditing(null);
                setStatus(`${input.name} aggiunto.`);
              }}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="min-h-12 rounded-lg border border-slate-300 bg-white px-4 font-medium"
          >
            Aggiungi vano
          </button>
        )}
      </div>
      <ConfirmDialog
        open={toDelete !== null}
        title="Eliminare il vano?"
        confirmLabel="Elimina"
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          const c = toDelete;
          setToDelete(null);
          if (!c) return;
          deleteCompartment(db, c.id)
            .then(() => setStatus(`${c.name} eliminato.`))
            .catch((err: unknown) => {
              setStatus(
                err instanceof CompartmentNotEmptyError
                  ? `Impossibile eliminare ${c.name}: contiene ${boxCount(c.id)} box. Spostale prima altrove.`
                  : 'Eliminazione non riuscita.',
              );
            });
        }}
      >
        {toDelete && boxCount(toDelete.id) > 0
          ? `«${toDelete.name}» contiene delle box: l’eliminazione verrà bloccata.`
          : `«${toDelete?.name}» verrà eliminato.`}
      </ConfirmDialog>
    </section>
  );
}

const field = 'mt-1 block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-2';

function NumberField({
  label,
  value,
  onChange,
  min = 0,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
}) {
  return (
    <label className="block text-sm">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={500}
        required
        value={Number.isNaN(value) ? '' : value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        className={field}
      />
    </label>
  );
}

function CompartmentForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: CompartmentInput;
  onSave: (input: CompartmentInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [v, setV] = useState<CompartmentInput>({
    name: initial.name,
    heightFromFloorCm: [...initial.heightFromFloorCm],
    innerSizeCm: { ...initial.innerSizeCm },
    openingWidthCm: initial.openingWidthCm,
    rows: initial.rows,
    cols: initial.cols,
    boxModel: initial.boxModel,
    code: initial.code ?? '',
    available: initial.available ?? true,
    pocket: initial.pocket ?? null,
  });
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const nums = [
      ...v.heightFromFloorCm,
      v.innerSizeCm.width,
      v.innerSizeCm.height,
      v.innerSizeCm.depth,
      v.openingWidthCm,
    ];
    if (!v.name.trim()) return setError('Scrivi un nome.');
    if (nums.some((n) => !Number.isFinite(n) || n < 0))
      return setError('Le misure devono essere numeri positivi.');
    if (v.available && (!Number.isInteger(v.rows) || v.rows < 1 || v.rows > 10))
      return setError('Le file vanno da 1 a 10.');
    if (v.available && (!Number.isInteger(v.cols) || v.cols < 1 || v.cols > 4))
      return setError('Le colonne vanno da 1 a 4.');
    if (v.heightFromFloorCm[0] > v.heightFromFloorCm[1])
      return setError('L’altezza minima supera la massima.');
    void onSave({ ...v, name: v.name.trim(), code: (v.code ?? '').trim() });
  }

  return (
    <form onSubmit={submit} className="space-y-2" aria-label="Dati del vano">
      <label className="block text-sm">
        Nome
        <input
          value={v.name}
          onChange={(e) => setV({ ...v, name: e.target.value })}
          className={field}
        />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <NumberField
          label="Da terra min (cm)"
          value={v.heightFromFloorCm[0]}
          onChange={(n) => setV({ ...v, heightFromFloorCm: [n, v.heightFromFloorCm[1]] })}
        />
        <NumberField
          label="Da terra max (cm)"
          value={v.heightFromFloorCm[1]}
          onChange={(n) => setV({ ...v, heightFromFloorCm: [v.heightFromFloorCm[0], n] })}
        />
        <label className="block text-sm">
          Codice
          <input
            value={v.code ?? ''}
            onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase() })}
            maxLength={4}
            className={field}
          />
        </label>
        <NumberField
          label="File (davanti → fondo)"
          min={1}
          value={v.rows}
          onChange={(n) => setV({ ...v, rows: n })}
        />
        <NumberField
          label="Colonne"
          min={1}
          value={v.cols}
          onChange={(n) => setV({ ...v, cols: n })}
        />
        <label className="block text-sm">
          Modello box
          <select
            value={v.boxModel ?? ''}
            onChange={(e) =>
              setV({ ...v, boxModel: e.target.value === '' ? null : (e.target.value as 'S' | 'L') })
            }
            className={field}
          >
            <option value="">Qualsiasi</option>
            <option value="S">S (piccola)</option>
            <option value="L">L (grande)</option>
          </select>
        </label>
        <NumberField
          label="Larghezza (cm)"
          value={v.innerSizeCm.width}
          onChange={(n) => setV({ ...v, innerSizeCm: { ...v.innerSizeCm, width: n } })}
        />
        <NumberField
          label="Altezza (cm)"
          value={v.innerSizeCm.height}
          onChange={(n) => setV({ ...v, innerSizeCm: { ...v.innerSizeCm, height: n } })}
        />
        <NumberField
          label="Profondità (cm)"
          value={v.innerSizeCm.depth}
          onChange={(n) => setV({ ...v, innerSizeCm: { ...v.innerSizeCm, depth: n } })}
        />
        <NumberField
          label="Apertura (cm)"
          value={v.openingWidthCm}
          onChange={(n) => setV({ ...v, openingWidthCm: n })}
        />
      </div>
      <label className="flex min-h-12 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={v.available ?? true}
          onChange={(e) => setV({ ...v, available: e.target.checked })}
          className="size-5"
        />
        Disponibile per le box
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
        >
          Salva
        </button>
        <button type="button" onClick={onCancel} className="min-h-12 px-4">
          Annulla
        </button>
      </div>
    </form>
  );
}
