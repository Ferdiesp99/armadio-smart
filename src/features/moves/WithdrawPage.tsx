import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { useUndo } from '../../components/undoContext';
import { db } from '../../db/schema';
import { useCatalogs, useGarmentsInBox } from '../../db/garments';
import { undoMoves, withdrawGarments } from '../../db/moves';
import { garmentTitle, groupGarments } from '../../lib/garments';
import { movedMessage } from '../../lib/inventory';
import { ConfirmBar } from './ConfirmBar';
import { SelectableGroups } from './SelectableGroups';
import { selectedIds, type Selection } from './selection';

/** "Preleva": pick garments of the box, then one tap on «Conferma» takes them out. */
export function WithdrawPage() {
  const { boxId = '' } = useParams();
  const navigate = useNavigate();
  const showUndo = useUndo();
  const catalogs = useCatalogs();
  const box = useLiveQuery(() => db.boxes.get(boxId).then((b) => b ?? null), [boxId]);
  const garments = useGarmentsInBox(boxId);
  const [selection, setSelection] = useState<Selection>({});

  if (box === undefined || !garments) return <p>Caricamento…</p>;
  if (box === null) return <PageHeader title="Box non trovata" />;

  const groups = groupGarments(garments).sort((a, b) =>
    garmentTitle(a.sample, catalogs).localeCompare(garmentTitle(b.sample, catalogs), 'it'),
  );
  const ids = selectedIds(groups, selection);

  async function confirm() {
    const res = await withdrawGarments(db, ids);
    navigator.vibrate?.(30);
    showUndo({
      message: movedMessage(res.before.length, 'prelevato', 'prelevati'),
      undo: () => undoMoves(db, [res]),
    });
    navigate(`/box/${boxId}`, { replace: true });
  }

  return (
    <section>
      <PageHeader title={`Preleva da ${box.label}`} />
      <p className="mb-3 text-slate-700">
        {box.name}. Tocca un capo per prenderne uno in più; tieni premuto per prenderli tutti.
      </p>
      {groups.length === 0 ? (
        <p className="rounded-xl bg-white p-3 text-slate-600 shadow-sm">La box è vuota.</p>
      ) : (
        <SelectableGroups
          groups={groups}
          selection={selection}
          catalogs={catalogs}
          onChange={(key, n) => setSelection((s) => ({ ...s, [key]: n }))}
        />
      )}
      <ConfirmBar count={ids.length} onConfirm={() => void confirm()} />
    </section>
  );
}
