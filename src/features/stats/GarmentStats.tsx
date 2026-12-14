import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ColorSwatch } from '../../components/ColorSwatch';
import { useCatalogs } from '../../db/garments';
import type { Box, Compartment, Garment, GarmentMove } from '../../db/types';
import { garmentTitle } from '../../lib/garments';
import { ZONE_NAME } from '../../lib/ergonomics';
import { boxesToMoveText } from '../../lib/positions';
import {
  busyBoxes,
  distribution,
  IDLE_DAYS,
  mostUsed,
  neverWithdrawn,
  RECENT_DAYS,
  type Bar,
} from '../../lib/usage';

const card = 'mb-4 rounded-xl bg-white p-4 shadow-sm';
/** Rows of each distribution; the rest is summed in "Altri". */
const TOP = 8;
/** Garment groups listed under "mai prelevati". */
const IDLE_SHOWN = 15;

function Bars({ title, bars, total }: { title: string; bars: Bar[]; total: number }) {
  const shown = bars.slice(0, TOP);
  const rest = bars.slice(TOP).reduce((n, b) => n + b.count, 0);
  const rows = rest > 0 ? [...shown, { key: '…', label: 'Altri', count: rest }] : shown;
  const max = Math.max(1, ...rows.map((b) => b.count));
  return (
    <div className="mb-3">
      <h3 className="mb-1 text-sm font-semibold text-slate-700">{title}</h3>
      <ul className="space-y-1">
        {rows.map((b) => (
          <li key={b.key} className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-1">
              {b.hex && (
                <ColorSwatch
                  color={{ id: b.key, hex: b.hex, name: b.label, synonyms: [] }}
                  size={14}
                />
              )}
              <span className="truncate">{b.label}</span>
            </span>
            <span className="h-3 rounded-full bg-slate-100" aria-hidden="true">
              <span
                className="block h-3 rounded-full bg-brand-600"
                style={{ width: `${(b.count / max) * 100}%` }}
              />
            </span>
            <span className="text-right tabular-nums">
              {b.count}
              <span className="sr-only"> su {total}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Statistics on the garments: most used, never used, distribution, most opened boxes. */
export function GarmentStats({
  garments,
  moves,
  boxes,
  compartments,
  userHeightCm,
  now,
}: {
  garments: Garment[];
  moves: GarmentMove[];
  boxes: Box[];
  compartments: Compartment[];
  userHeightCm: number;
  now: number;
}) {
  const catalogs = useCatalogs();
  const s = useMemo(
    () => ({
      used: mostUsed(garments, moves, catalogs),
      idle: neverWithdrawn(garments, moves, now, catalogs),
      dist: distribution(garments, catalogs),
      busy: busyBoxes(boxes, compartments, moves, now, userHeightCm),
    }),
    [garments, moves, boxes, compartments, userHeightCm, now, catalogs],
  );
  const idleCount = s.idle.reduce((n, g) => n + g.garments.length, 0);

  return (
    <>
      <div className={card}>
        <h2 className="mb-2 font-semibold">Capi più usati</h2>
        {s.used.length === 0 ? (
          <p className="text-sm text-slate-600">Nessun prelievo registrato finora.</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm" data-testid="most-used">
            {s.used.map(({ group, withdrawals }) => (
              <li key={group.key}>
                <Link
                  to={`/capi/${group.sample.id}`}
                  className="inline-flex min-h-12 items-center underline"
                >
                  {garmentTitle(group.sample, catalogs)}
                  {group.garments.length > 1 && ` ×${group.garments.length}`}
                </Link>
                : {withdrawals === 1 ? '1 prelievo' : `${withdrawals} prelievi`}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">Mai prelevati negli ultimi 6 mesi</h2>
        {s.idle.length === 0 ? (
          <p className="text-sm text-slate-600">
            Nessuno. Contano solo i capi presenti da almeno {IDLE_DAYS} giorni.
          </p>
        ) : (
          <>
            <p className="mb-1 text-sm text-slate-600">
              {idleCount === 1 ? '1 capo' : `${idleCount} capi`}: forse puoi regalarli o metterli in
              una box meno comoda.
            </p>
            <ul className="space-y-1 text-sm" data-testid="never-used">
              {s.idle.slice(0, IDLE_SHOWN).map((group) => (
                <li key={group.key}>
                  <Link
                    to={`/capi/${group.sample.id}`}
                    className="inline-flex min-h-12 items-center underline"
                  >
                    {garmentTitle(group.sample, catalogs)}
                    {group.garments.length > 1 && ` ×${group.garments.length}`}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">Come è fatto il guardaroba</h2>
        <Bars title="Per tipo" bars={s.dist.types} total={garments.length} />
        <Bars title="Per colore" bars={s.dist.colors} total={garments.length} />
        <Bars title="Per marca" bars={s.dist.brands} total={garments.length} />
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">Box più aperte (ultimi {RECENT_DAYS} giorni)</h2>
        {s.busy.length === 0 ? (
          <p className="text-sm text-slate-600">Nessun prelievo o deposito registrato.</p>
        ) : (
          <ol className="list-decimal space-y-2 pl-5 text-sm" data-testid="busy-boxes">
            {s.busy.map((b) => (
              <li key={b.box.id}>
                <Link
                  to={`/box/${b.box.id}`}
                  className="inline-flex min-h-12 items-center font-medium underline"
                >
                  {b.box.label} {b.box.name}
                </Link>
                : aperta {b.opens === 1 ? '1 volta' : `${b.opens} volte`}
                {b.zone ? ` · zona ${ZONE_NAME[b.zone]}` : ' · fuori dall’armadio'}
                {b.boxesToMove > 0 && ` · ${boxesToMoveText(b.boxesToMove)}`}
                {b.advice && <span className="block font-medium text-amber-700">{b.advice}.</span>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
