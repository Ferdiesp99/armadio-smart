import { useDeferredValue, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHeader } from '../../components/PageHeader';
import { useUndo } from '../../components/undoContext';
import { useNow } from '../../components/useNow';
import { db } from '../../db/schema';
import { useCatalogs, useGarments } from '../../db/garments';
import { depositHere, undoMoves } from '../../db/moves';
import type { Garment } from '../../db/types';
import { groupGarments, type GarmentGroup } from '../../lib/garments';
import {
  boxPlace,
  depositCandidates,
  describeLocation,
  homeConflicts,
  locationKey,
  movedMessage,
  queryMatcher,
} from '../../lib/inventory';
import { ConfirmBar } from './ConfirmBar';
import { SelectableGroups } from './SelectableGroups';
import { selectedIds, type Selection } from './selection';

const groupKey = (g: Garment) => `${locationKey(g)}|${g.homeBoxId ?? ''}`;

/**
 * "Deposita": first the garments whose home is this box (ready to put away first), then the
 * other garments out, with a search. A garment that usually lives elsewhere asks first.
 */
export function DepositPage() {
  const { boxId = '' } = useParams();
  const navigate = useNavigate();
  const showUndo = useUndo();
  const catalogs = useCatalogs();
  const now = useNow();
  const garments = useGarments();
  const places = useLiveQuery(
    async () => ({
      boxes: await db.boxes.toArray(),
      compartments: await db.compartments.toArray(),
    }),
    [],
  );
  const [selection, setSelection] = useState<Selection>({});
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [asking, setAsking] = useState<string[] | null>(null);

  if (!garments || !places) return <p>Caricamento…</p>;
  const box = places.boxes.find((b) => b.id === boxId);
  if (!box) return <PageHeader title="Box non trovata" />;

  const matches = queryMatcher(deferredQuery, catalogs);
  const { home, others } = depositCandidates(garments.filter(matches), boxId);
  const homeGroups = groupGarments(home, groupKey);
  const otherGroups = groupGarments(others, groupKey);
  const ids = selectedIds([...homeGroups, ...otherGroups], selection);

  const boxLabel = (id: string) => {
    const b = places.boxes.find((x) => x.id === id);
    return b ? `${b.name} (${boxPlace(b, places.compartments)})` : 'un’altra box';
  };
  const subtitle = (g: GarmentGroup) => {
    const where = describeLocation(g.sample, places.boxes, places.compartments, now);
    const homeId = g.sample.homeBoxId;
    if (homeId === boxId) return where;
    return `${where} · ${homeId ? `di solito in ${boxLabel(homeId)}` : 'senza box di casa'}`;
  };

  async function deposit(chosen: string[], makeHome: boolean) {
    setAsking(null);
    const results = await depositHere(db, chosen, boxId, makeHome);
    const n = results[1]?.before.length ?? 0;
    navigator.vibrate?.(30);
    showUndo({
      message: movedMessage(n, 'depositato', 'depositati'),
      undo: () => undoMoves(db, results),
    });
    navigate(`/box/${boxId}`, { replace: true });
  }

  function confirm() {
    const chosen = garments!.filter((g) => ids.includes(g.id));
    if (homeConflicts(chosen, boxId).size > 0) setAsking(ids);
    else void deposit(ids, false);
  }

  const conflicts = asking
    ? [
        ...homeConflicts(
          garments.filter((g) => asking.includes(g.id)),
          boxId,
        ),
      ]
    : [];
  const onChange = (key: string, n: number) => setSelection((s) => ({ ...s, [key]: n }));

  return (
    <section>
      <PageHeader title={`Deposita in ${box.label}`} />
      <p className="mb-3 text-slate-700">
        {box.name}. Tocca un capo per aggiungerne uno; tieni premuto per prenderli tutti.
      </p>
      <label className="mb-3 block">
        <span className="sr-only">Cerca tra i capi fuori</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cerca, es. felpa nera"
          autoComplete="off"
          enterKeyHint="search"
          className="block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3"
        />
      </label>

      <h2 className="mb-2 text-lg font-semibold">Di questa box</h2>
      {homeGroups.length === 0 ? (
        <p className="mb-4 rounded-xl bg-white p-3 text-slate-600 shadow-sm">
          Nessun capo di questa box è fuori.
        </p>
      ) : (
        <div className="mb-4">
          <SelectableGroups
            groups={homeGroups}
            selection={selection}
            catalogs={catalogs}
            onChange={onChange}
            subtitle={subtitle}
          />
        </div>
      )}

      <h2 className="mb-2 text-lg font-semibold">Altri capi fuori</h2>
      {otherGroups.length === 0 ? (
        <p className="rounded-xl bg-white p-3 text-slate-600 shadow-sm">Nessun altro capo fuori.</p>
      ) : (
        <SelectableGroups
          groups={otherGroups}
          selection={selection}
          catalogs={catalogs}
          onChange={onChange}
          subtitle={subtitle}
        />
      )}
      <ConfirmBar count={ids.length} onConfirm={confirm} />

      <ConfirmDialog
        open={asking !== null}
        title="Di solito sta in un’altra box"
        confirmLabel="Deposita qui comunque"
        secondary={{
          label: 'Rendila la sua box',
          onClick: () => asking && void deposit(asking, true),
        }}
        onConfirm={() => asking && void deposit(asking, false)}
        onCancel={() => setAsking(null)}
      >
        <ul className="space-y-1">
          {conflicts.map(([homeId, list]) => (
            <li key={homeId}>
              {list.length === 1
                ? `Di solito sta in ${boxLabel(homeId)}.`
                : `${list.length} capi di solito stanno in ${boxLabel(homeId)}.`}
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </section>
  );
}
