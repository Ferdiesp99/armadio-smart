import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { useBoxes, useCompartments } from '../../db/hooks';
import { describePosition } from '../../lib/positions';

export function BoxesPage() {
  const boxes = useBoxes();
  const compartments = useCompartments();
  if (!boxes || !compartments) return <p>Caricamento…</p>;
  const sorted = [...boxes].sort((a, b) => a.label.localeCompare(b.label, 'it'));
  return (
    <section>
      <PageHeader title="Box" />
      <ul className="space-y-2">
        {sorted.map((b) => (
          <li key={b.id}>
            <Link
              to={`/box/${b.id}`}
              className="flex min-h-14 items-center gap-3 rounded-xl bg-white p-3 shadow-sm"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-bold text-white"
                style={{ backgroundColor: b.color }}
              >
                {b.label}
              </span>
              <span className="min-w-0">
                <span className="block font-medium">{b.name}</span>
                <span className="block text-sm text-slate-600">
                  {describePosition(b, compartments, false)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
