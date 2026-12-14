import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useNow } from '../../components/useNow';
import { db } from '../../db/schema';
import { useCatalogs } from '../../db/garments';
import { garmentTitle } from '../../lib/garments';
import { describeMove } from '../../lib/inventory';
import { formatRelative } from '../../lib/time';
import { activityLine, boxActivity } from '../../lib/usage';

/** Movements listed under the box; the older ones stay in each garment's card. */
const SHOWN = 10;

/** History of a box: withdrawals and deposits of its garments, newest first. */
export function BoxHistory({ boxId }: { boxId: string }) {
  const catalogs = useCatalogs();
  const now = useNow();
  const data = useLiveQuery(async () => {
    const [from, to] = await Promise.all([
      db.garmentMoves.where('fromBoxId').equals(boxId).toArray(),
      db.garmentMoves.where('toBoxId').equals(boxId).toArray(),
    ]);
    const byId = new Map([...from, ...to].map((m) => [m.id, m]));
    const moves = [...byId.values()]
      .filter((m) => m.action !== 'relocate')
      .sort((a, b) => b.at - a.at);
    const garments = await db.garments.bulkGet(moves.slice(0, SHOWN).map((m) => m.garmentId));
    return { moves, garments, boxes: await db.boxes.toArray() };
  }, [boxId]);
  if (!data) return null;
  const { withdrawals } = boxActivity(data.moves, boxId, now);

  return (
    <section aria-labelledby="box-history" className="mt-4">
      <h2 id="box-history" className="mb-1 text-lg font-semibold">
        Storico
      </h2>
      <p className="mb-2 text-slate-700" data-testid="box-activity">
        {activityLine(withdrawals)}
      </p>
      {data.moves.length === 0 ? (
        <p className="rounded-xl bg-white p-3 text-slate-600 shadow-sm">Nessun movimento.</p>
      ) : (
        <ul
          className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm"
          data-testid="box-history-list"
        >
          {data.moves.slice(0, SHOWN).map((m, i) => {
            const g = data.garments[i];
            return (
              <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-1 text-sm">
                <span className="min-w-0">
                  {g ? (
                    <Link
                      to={`/capi/${g.id}`}
                      className="inline-flex min-h-12 items-center font-medium underline"
                    >
                      {garmentTitle(g, catalogs)}
                    </Link>
                  ) : (
                    <span className="font-medium">Capo eliminato</span>
                  )}
                  <span className="block text-slate-700">{describeMove(m, data.boxes)}</span>
                </span>
                <span className="shrink-0 text-slate-600">{formatRelative(m.at, now)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
