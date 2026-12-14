import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { ColorSwatch } from '../../components/ColorSwatch';
import { useUndo } from '../../components/undoContext';
import { useNow } from '../../components/useNow';
import { db } from '../../db/schema';
import { useCatalogs, useGarments } from '../../db/garments';
import { laundryDone, putBackAll, sendToLaundry, undoMoves } from '../../db/moves';
import { garmentTitle, groupGarments } from '../../lib/garments';
import { describeLocation, locationKey, movedMessage, putBackSummary } from '../../lib/inventory';

/** Groups listed in the card; the rest is behind "Vedi tutti". */
const MAX_ROWS = 5;

const action = 'min-h-12 rounded-lg border px-4 font-semibold';

/**
 * Home card: garments out, to wash and ready to put away. "Rimetti a posto" puts every clean
 * garment back in its home box; "Ho fatto il bucato" turns the ones to wash into ready.
 */
export function OutNowCard() {
  const garments = useGarments();
  const catalogs = useCatalogs();
  const showUndo = useUndo();
  const now = useNow();
  const places = useLiveQuery(
    async () => ({
      boxes: await db.boxes.toArray(),
      compartments: await db.compartments.toArray(),
    }),
    [],
  );
  if (!garments || !places) return null;

  const out = garments.filter((g) => g.location.kind === 'out');
  const ready = garments.filter((g) => g.location.kind === 'ready');
  const laundry = garments.filter((g) => g.location.kind === 'laundry');
  if (out.length + ready.length + laundry.length === 0) return null;

  const groups = groupGarments([...ready, ...out], locationKey);
  const canPutBack = [...out, ...ready].some((g) => g.homeBoxId);
  const parts = [
    out.length > 0 && `${out.length} fuori`,
    laundry.length > 0 && `${laundry.length} da lavare`,
    ready.length > 0 && `${ready.length} da riporre`,
  ].filter(Boolean);

  async function putBack() {
    const res = await putBackAll(db);
    const total = res.perBox.reduce((n, b) => n + b.count, 0);
    navigator.vibrate?.(30);
    showUndo({
      message: `${movedMessage(total, 'rimesso a posto', 'rimessi a posto')}: ${putBackSummary(res.perBox, places!.boxes)}`,
      undo: () => undoMoves(db, res.results),
    });
  }

  async function washed() {
    const res = await laundryDone(db);
    navigator.vibrate?.(30);
    showUndo({
      message: movedMessage(
        res.before.length,
        'lavato, pronto da riporre',
        'lavati, pronti da riporre',
      ),
      undo: () => undoMoves(db, [res]),
    });
  }

  async function toLaundry(id: string, title: string) {
    const res = await sendToLaundry(db, [id]);
    showUndo({
      key: `laundry:${id}`,
      message: `${title}: da lavare`,
      undo: () => undoMoves(db, [res]),
    });
  }

  return (
    <section
      aria-labelledby="out-now-title"
      className="mb-4 rounded-xl bg-white p-3 shadow-sm"
      data-testid="out-now"
    >
      <h2 id="out-now-title" className="text-lg font-semibold">
        Fuori adesso
      </h2>
      <p className="mb-2 text-slate-700" data-testid="out-now-summary">
        {parts.join(' · ')}
      </p>
      {groups.length > 0 && (
        <ul className="mb-2 divide-y divide-slate-200">
          {groups.slice(0, MAX_ROWS).map((g) => {
            const title = garmentTitle(g.sample, catalogs);
            const color = catalogs.colors.find((c) => c.id === g.sample.colorId);
            return (
              <li key={g.key} className="flex items-center gap-2 py-1">
                <Link
                  to={`/capi/${g.sample.id}`}
                  className="flex min-h-12 min-w-0 flex-1 flex-col justify-center"
                >
                  <span className="flex items-center gap-1 font-medium break-words">
                    {color && <ColorSwatch color={color} />}
                    {title}
                    {g.garments.length > 1 && (
                      <span className="tabular-nums"> ×{g.garments.length}</span>
                    )}
                  </span>
                  <span className="text-xs text-slate-600">
                    {describeLocation(g.sample, places.boxes, places.compartments, now)}
                  </span>
                </Link>
                {g.sample.location.kind === 'out' && (
                  <button
                    type="button"
                    onClick={() => void toLaundry(g.garments[g.garments.length - 1]!.id, title)}
                    className="min-h-12 shrink-0 rounded-lg border border-slate-300 px-3 text-sm font-medium"
                  >
                    Da lavare<span className="sr-only">: {title}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {groups.length > MAX_ROWS && (
        <Link
          to="/capi?pos=out&pos=ready"
          className="mb-2 inline-flex min-h-12 items-center text-link underline"
        >
          Vedi tutti ({out.length + ready.length})
        </Link>
      )}
      <div className="flex flex-wrap gap-2">
        {canPutBack && (
          <button
            type="button"
            onClick={() => void putBack()}
            className={`${action} border-brand-600 bg-brand-600 text-on-accent`}
          >
            Rimetti a posto
          </button>
        )}
        {laundry.length > 0 && (
          <button
            type="button"
            onClick={() => void washed()}
            className={`${action} border-slate-300 bg-white`}
          >
            Ho fatto il bucato
          </button>
        )}
      </div>
    </section>
  );
}
