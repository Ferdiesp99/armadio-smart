import { useNow } from '../../components/useNow';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { WardrobeTabs } from '../../components/WardrobeTabs';
import { useBoxes } from '../../db/hooks';
import { useSettings } from '../../db/settings';
import { db } from '../../db/schema';
import { useDisplayCompartments } from '../../db/wardrobes';
import { createBox, nextLabel } from '../../db/actions';
import { describePosition } from '../../lib/positions';
import { isStale } from '../../lib/time';
import { readableTextColor } from '../../lib/color';

export function BoxesPage() {
  const boxes = useBoxes();
  const compartments = useDisplayCompartments();
  const settings = useSettings();
  const counts = useLiveQuery(async () => {
    const map = new Map<string, number>();
    await db.garments.each((g) => {
      if (g.location.kind === 'box')
        map.set(g.location.boxId, (map.get(g.location.boxId) ?? 0) + 1);
    });
    return map;
  }, []);
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const now = useNow();

  if (!boxes || !compartments) return <p>Caricamento…</p>;
  const sorted = [...boxes].sort((a, b) => a.label.localeCompare(b.label, 'it', { numeric: true }));

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !boxes) return;
    const box = await createBox(db, { name, label: nextLabel(boxes.map((b) => b.label)) });
    navigate(`/box/${box.id}`);
  }

  return (
    <section>
      <WardrobeTabs current="list" />
      <PageHeader title="Box">
        <Link
          to="/stampa"
          className="inline-flex min-h-12 items-center font-medium text-link underline"
        >
          Stampa etichette
        </Link>
      </PageHeader>
      <ul className="space-y-2">
        {sorted.map((b) => (
          <li key={b.id}>
            <Link
              to={`/box/${b.id}`}
              className="flex min-h-14 items-center gap-3 rounded-xl bg-white p-3 shadow-sm"
            >
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg font-bold"
                style={{ backgroundColor: b.color, color: readableTextColor(b.color) }}
              >
                {b.label}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{b.name}</span>
                <span className="block text-sm text-slate-600">
                  {describePosition(b, compartments, false)} · {counts?.get(b.id) ?? 0} capi
                </span>
              </span>
              {isStale(b.updatedAt, now, settings.staleDays) && (
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                  Da verificare
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        {creating ? (
          <form onSubmit={(e) => void onCreate(e)} className="flex gap-2">
            <label className="sr-only" htmlFor="new-box-name">
              Nome della nuova box
            </label>
            <input
              id="new-box-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome della nuova box"
              className="min-h-12 min-w-0 flex-1 rounded-lg border border-slate-300 px-3"
            />
            <button
              type="submit"
              className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
            >
              Crea
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="min-h-12 rounded-lg border border-slate-300 bg-white px-4 font-medium"
          >
            Nuova box
          </button>
        )}
      </div>
    </section>
  );
}
