import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { useNow } from '../../components/useNow';
import { db } from '../../db/schema';
import { getSettings } from '../../db/settings';
import { computeStats } from '../../lib/stats';
import { seasonForMonth } from '../../lib/rotation';
import { formatRelative } from '../../lib/time';
import { GarmentStats } from './GarmentStats';

const card = 'mb-4 rounded-xl bg-white p-4 shadow-sm';

export function StatsPage() {
  const now = useNow();
  const data = useLiveQuery(async () => {
    const [boxes, garments, moveLogs, compartments, settings, garmentMoves] = await Promise.all([
      db.boxes.toArray(),
      db.garments.toArray(),
      db.moveLogs.toArray(),
      db.compartments.toArray(),
      getSettings(db),
      db.garmentMoves.toArray(),
    ]);
    return { boxes, garments, moveLogs, compartments, settings, garmentMoves };
  }, []);
  const stats = useMemo(
    () =>
      data &&
      computeStats(
        data.boxes,
        data.garments,
        data.moveLogs,
        data.compartments,
        data.settings.staleDays,
        now,
        {
          userHeightCm: data.settings.userHeightCm,
          season: seasonForMonth(new Date(now).getMonth() + 1, data.settings),
        },
      ),
    [data, now],
  );
  if (!data || !stats) return <p>Caricamento…</p>;
  const max = Math.max(1, ...stats.perBox.map((b) => b.pieces));

  return (
    <section>
      <PageHeader title="Statistiche" />

      <div className={card}>
        <h2 className="mb-2 font-semibold">Capi per box</h2>
        <p className="mb-2 text-sm text-slate-600">{stats.totalPieces} capi in totale</p>
        <ul className="space-y-1">
          {stats.perBox.map(({ box, pieces }) => (
            <li
              key={box.id}
              className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2 text-sm"
            >
              <Link to={`/box/${box.id}`} className="flex min-h-12 items-center truncate underline">
                {box.label} {box.name}
              </Link>
              <span className="h-3 rounded-full bg-slate-100" aria-hidden="true">
                <span
                  className="block h-3 rounded-full"
                  style={{ width: `${(pieces / max) * 100}%`, backgroundColor: box.color }}
                />
              </span>
              <span className="text-right tabular-nums">{pieces}</span>
            </li>
          ))}
        </ul>
      </div>

      <GarmentStats
        garments={data.garments}
        moves={data.garmentMoves}
        boxes={data.boxes}
        compartments={data.compartments}
        userHeightCm={data.settings.userHeightCm}
        now={now}
      />

      <div className={card}>
        <h2 className="mb-2 font-semibold">Box da verificare</h2>
        {stats.stale.length === 0 ? (
          <p className="text-sm text-slate-600">
            Nessuna: tutte aggiornate negli ultimi {data.settings.staleDays} giorni.
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {stats.stale.map((b) => (
              <li key={b.id}>
                <Link to={`/box/${b.id}`} className="inline-flex min-h-12 items-center underline">
                  {b.label} {b.name}
                </Link>{' '}
                — aggiornata {formatRelative(b.updatedAt, now)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">Box più spostate</h2>
        {stats.mostMoved.length === 0 ? (
          <p className="text-sm text-slate-600">Nessuno spostamento registrato.</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {stats.mostMoved.map(({ box, moves }) => (
              <li key={box.id}>
                {box.label} {box.name}: {moves} {moves === 1 ? 'spostamento' : 'spostamenti'}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">Avvisi ergonomici</h2>
        {stats.warnings.length === 0 ? (
          <p className="text-sm text-slate-600">Nessun avviso attivo.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {stats.warnings.map((w) => (
              <li key={`${w.boxId}-${w.kind}`}>
                <Link
                  to={`/?evidenzia=${w.boxId}`}
                  className="inline-flex min-h-12 items-center font-medium underline"
                >
                  {w.box.label} {w.box.name}
                </Link>
                : {w.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
