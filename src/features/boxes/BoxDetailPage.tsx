import { useParams, Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { db } from '../../db/schema';
import { useCompartments } from '../../db/hooks';
import { describePosition } from '../../lib/positions';

// M1: read-only detail. Quick update, photo and editing arrive in M3.
export function BoxDetailPage() {
  const { boxId = '' } = useParams();
  const box = useLiveQuery(() => db.boxes.get(boxId).then((b) => b ?? null), [boxId]);
  const items = useLiveQuery(() => db.items.where('boxId').equals(boxId).toArray(), [boxId]);
  const compartments = useCompartments();

  if (box === undefined || !items || !compartments) return <p>Caricamento…</p>;
  if (box === null) {
    return (
      <section>
        <PageHeader title="Box non trovata" />
        <p className="mb-4">Nessuna box con codice «{boxId}».</p>
        <Link className="text-brand-600 underline" to="/box">
          Vai all’elenco delle box
        </Link>
      </section>
    );
  }
  return (
    <section>
      <PageHeader title={`${box.label} · ${box.name}`} />
      <p className="mb-4 text-slate-700">{describePosition(box, compartments)}</p>
      {items.length === 0 ? (
        <p className="text-slate-600">La box è vuota.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between p-3">
              <span>{i.name}</span>
              <span className="font-semibold">×{i.quantity}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
