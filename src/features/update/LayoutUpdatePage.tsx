import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { db } from '../../db/schema';
import { useBoxes } from '../../db/hooks';
import { markLayoutUpdateSeen, useLayoutUpdate } from '../../db/preUpdate';
import type { ReportEntry } from '../../lib/migration';

const card = 'mb-4 rounded-xl bg-white p-4 shadow-sm';

function Entries({
  title,
  entries,
  render,
}: {
  title: string;
  entries: ReportEntry[];
  render: (e: ReportEntry) => string;
}) {
  if (entries.length === 0) return null;
  return (
    <section className={card} aria-label={title}>
      <h2 className="mb-2 font-semibold">
        {title} ({entries.length})
      </h2>
      <ul className="space-y-2 text-sm">
        {entries.map((e) => (
          <li key={e.boxId}>
            <span className="font-medium">«{e.name}»</span>{' '}
            {e.oldName && <span className="text-slate-600">(prima «{e.oldName}») </span>}
            <span className="text-slate-700">{render(e)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Armadio aggiornato": what the update to the real wardrobe configuration did. */
export function LayoutUpdatePage() {
  const update = useLayoutUpdate();
  const boxes = useBoxes();
  const navigate = useNavigate();
  if (update === undefined || !boxes) return <p>Caricamento…</p>;
  if (update === null) {
    return (
      <section>
        <PageHeader title="Armadio aggiornato" />
        <p className="mb-4">Nessun aggiornamento da mostrare.</p>
        <Link to="/" className="font-medium text-link underline">
          Vai alla mappa
        </Link>
      </section>
    );
  }
  const { report } = update;
  const relabeled = report.relabeled
    .map((id) => boxes.find((b) => b.id === id))
    .filter((b) => b !== undefined);

  const done = async (to: string) => {
    await markLayoutUpdateSeen(db);
    await navigate(to);
  };

  return (
    <section>
      <PageHeader title="Armadio aggiornato" />
      <p className="mb-4">
        L’app ora usa la configurazione reale del tuo armadio: vani con il loro codice (D1, A3…),
        box piccole (S) e grandi (L). Nessuna box, foto o capo è stato cancellato, e i QR già
        stampati aprono ancora la box giusta.
      </p>

      <Entries title="Box spostate" entries={report.moved} render={(e) => `${e.from} → ${e.to}`} />
      <Entries title="Box create" entries={report.created} render={(e) => `in ${e.to}`} />
      <Entries
        title="Box messe «Fuori dall’armadio»"
        entries={report.outside}
        render={(e) => `era in ${e.from}`}
      />

      {relabeled.length > 0 && (
        <section className={card} aria-label="Etichette da ristampare">
          <h2 className="mb-2 font-semibold">Etichette da ristampare ({relabeled.length})</h2>
          <p className="mb-2 text-sm text-slate-600">
            Il codice stampato è cambiato. Il QR continua a funzionare, ma conviene ristamparle.
          </p>
          <ul className="mb-3 flex flex-wrap gap-2 text-sm">
            {relabeled.map((b) => (
              <li key={b.id} className="rounded bg-slate-100 px-2 py-1">
                <span className="font-bold">{b.label}</span> {b.name}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => void done('/stampa?cambiate=1')}
            className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
          >
            Stampa le etichette cambiate
          </button>
        </section>
      )}

      <button
        type="button"
        onClick={() => void done('/')}
        className="min-h-12 w-full rounded-lg border border-slate-300 px-4 font-medium"
      >
        Vai alla mappa
      </button>
    </section>
  );
}
