import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { db } from '../../db/schema';
import type { Wardrobe } from '../../db/types';
import {
  createWardrobe,
  deleteWardrobe,
  renameWardrobe,
  setActiveWardrobe,
  useWardrobes,
} from '../../db/wardrobes';

const input = 'min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3';
const primary = 'min-h-11 rounded-lg bg-brand-600 px-4 font-medium text-on-accent';
const secondary = 'min-h-11 rounded-lg border border-slate-300 px-3 font-medium';

export function WardrobesPage() {
  const state = useWardrobes();
  const counts = useLiveQuery(async () => {
    const [compartments, boxes] = await Promise.all([
      db.compartments.toArray(),
      db.boxes.toArray(),
    ]);
    const map = new Map<string, { compartments: number; boxes: number }>();
    for (const c of compartments) {
      const n = map.get(c.wardrobeId) ?? { compartments: 0, boxes: 0 };
      n.compartments++;
      n.boxes += boxes.filter((b) => b.compartmentId === c.id).length;
      map.set(c.wardrobeId, n);
    }
    return map;
  }, []);
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Wardrobe | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);

  if (!state) return <p>Caricamento…</p>;

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const w = await createWardrobe(db, newName);
    setNewName('');
    setStatus({ text: `«${w.name}» creato e selezionato. Ora aggiungi i suoi vani.` });
  }

  return (
    <section>
      <PageHeader title="Armadi" />
      <p className="mb-3 text-sm text-slate-600">
        Con più armadi compare un selettore in alto: mappa e vani mostrano l’armadio scelto. Le box
        «fuori» sono in comune: per portare una box in un altro armadio spostala fuori, cambia
        armadio e mettila al suo posto.
      </p>
      <ul className="space-y-2">
        {state.wardrobes.map((w) => {
          const n = counts?.get(w.id) ?? { compartments: 0, boxes: 0 };
          const active = w.id === state.active?.id;
          return (
            <li key={w.id} className="rounded-xl bg-white p-3 shadow-sm" data-testid="wardrobe-row">
              {editing === w.id ? (
                <RenameForm
                  wardrobe={w}
                  onDone={async (name) => {
                    if (name) await renameWardrobe(db, w.id, name);
                    setEditing(null);
                  }}
                />
              ) : (
                <>
                  <p className="font-semibold">
                    {w.name}
                    {active && (
                      <span className="ml-2 text-sm font-normal text-green-700">(selezionato)</span>
                    )}
                  </p>
                  <p className="text-sm text-slate-600">
                    {n.compartments} vani · {n.boxes} box
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {!active && (
                      <button
                        type="button"
                        className={secondary}
                        onClick={() => void setActiveWardrobe(db, w.id)}
                      >
                        Seleziona <span className="sr-only">{w.name}</span>
                      </button>
                    )}
                    <button type="button" className={secondary} onClick={() => setEditing(w.id)}>
                      Rinomina <span className="sr-only">{w.name}</span>
                    </button>
                    {state.wardrobes.length > 1 && (
                      <button
                        type="button"
                        className="min-h-11 px-3 font-medium text-red-700"
                        onClick={() => setToDelete(w)}
                      >
                        Elimina <span className="sr-only">{w.name}</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {status && (
        <p
          role={status.error ? 'alert' : 'status'}
          className={`mt-3 rounded-lg p-2 text-sm ${
            status.error ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'
          }`}
        >
          {status.text}
        </p>
      )}
      <form onSubmit={(e) => void onAdd(e)} className="mt-4 rounded-xl bg-white p-3 shadow-sm">
        <label htmlFor="new-wardrobe" className="mb-1 block font-semibold">
          Nuovo armadio
        </label>
        <div className="flex gap-2">
          <input
            id="new-wardrobe"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="es. Armadio ingresso"
            autoComplete="off"
            className={input}
          />
          <button type="submit" className={primary}>
            Aggiungi
          </button>
        </div>
      </form>
      <ConfirmDialog
        open={toDelete !== null}
        title="Eliminare l’armadio?"
        confirmLabel="Elimina"
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          const w = toDelete;
          setToDelete(null);
          if (!w) return;
          deleteWardrobe(db, w.id).then(
            () => setStatus({ text: `«${w.name}» eliminato.` }),
            (e: unknown) =>
              setStatus({
                text: `Non posso eliminare «${w.name}». ${e instanceof Error ? e.message : ''}`,
                error: true,
              }),
          );
        }}
      >
        {toDelete && `«${toDelete.name}» e i suoi vani vuoti verranno eliminati.`}
      </ConfirmDialog>
    </section>
  );
}

function RenameForm({
  wardrobe,
  onDone,
}: {
  wardrobe: Wardrobe;
  onDone: (name: string | null) => Promise<void>;
}) {
  const [name, setName] = useState(wardrobe.name);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void onDone(name.trim() || null);
      }}
    >
      <label htmlFor={`rename-${wardrobe.id}`} className="mb-1 block text-sm font-medium">
        Nome dell’armadio
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={`rename-${wardrobe.id}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={input}
        />
        <button type="submit" className={primary}>
          Salva
        </button>
        <button type="button" className="min-h-11 px-3" onClick={() => void onDone(null)}>
          Annulla
        </button>
      </div>
    </form>
  );
}
