import { useNow } from '../../components/useNow';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { db } from '../../db/schema';
import { useDisplayCompartments } from '../../db/wardrobes';
import { deleteBox, markVerified } from '../../db/actions';
import { positionOf } from '../../lib/positions';
import { describeAccess } from '../../lib/ergonomics';
import { FREQUENCY_LABEL, SEASON_LABEL } from '../../lib/labels';
import { formatRelative, isStale } from '../../lib/time';
import { GarmentGroupRow } from './GarmentGroupRow';
import { useCatalogs, useGarmentsInBox } from '../../db/garments';
import { garmentTitle, groupGarments } from '../../lib/garments';
import { QrCode } from '../../components/QrCode';
import { usePublicUrl, useSettings } from '../../db/settings';
import { boxUrl } from '../../lib/qr';
import { QuickAdd } from './QuickAdd';
import { BoxHistory } from './BoxHistory';
import { PhotoSection } from './PhotoSection';
import { BoxEditForm } from './BoxEditForm';

export function BoxDetailPage() {
  const { boxId = '' } = useParams();
  const navigate = useNavigate();
  const box = useLiveQuery(() => db.boxes.get(boxId).then((b) => b ?? null), [boxId]);
  const garments = useGarmentsInBox(boxId);
  const catalogs = useCatalogs();
  const compartments = useDisplayCompartments();
  const settings = useSettings();
  const publicUrl = usePublicUrl();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const now = useNow();

  if (box === undefined || !garments || !compartments) return <p>Caricamento…</p>;
  if (box === null) {
    return (
      <section>
        <PageHeader title="Box non trovata" />
        <p className="mb-4">Nessuna box con codice «{boxId}». Forse è stata eliminata.</p>
        <Link className="text-link underline" to="/box">
          Vai all’elenco delle box
        </Link>
      </section>
    );
  }

  const stale = isStale(box.updatedAt, now, settings.staleDays);
  const total = garments.length;
  const groups = groupGarments(garments)
    .map((g) => ({ group: g, title: garmentTitle(g.sample, catalogs) }))
    .sort((a, b) => a.title.localeCompare(b.title, 'it'));

  return (
    <section>
      <div
        className="mb-2 h-2 rounded-full"
        style={{ backgroundColor: box.color }}
        aria-hidden="true"
      />
      <PageHeader title={`${box.label} · ${box.name}`} />
      <div className="mb-3 flex gap-2">
        <Link
          to={`/box/${box.id}/preleva`}
          className="flex min-h-16 flex-1 items-center justify-center rounded-xl text-xl font-semibold bg-brand-600 text-on-accent"
        >
          Preleva
        </Link>
        <Link
          to={`/box/${box.id}/deposita`}
          className="flex min-h-16 flex-1 items-center justify-center rounded-xl text-xl font-semibold border-2 border-brand-600 bg-white text-link"
        >
          Deposita
        </Link>
      </div>
      <p className="mb-1 text-lg font-medium text-slate-800" data-testid="box-position">
        {describeAccess(positionOf(box), compartments, settings.userHeightCm)}
      </p>
      <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span>{FREQUENCY_LABEL[box.frequency]}</span>·<span>{SEASON_LABEL[box.season]}</span>·
        <Link
          to={`/?evidenzia=${box.id}`}
          className="inline-flex min-h-12 items-center text-link underline"
        >
          Vedi sulla mappa
        </Link>
        ·
        <Link
          to={`/borsa?box=${box.id}`}
          className="inline-flex min-h-12 items-center text-link underline"
        >
          Come prenderla
        </Link>
      </p>

      <div
        className={`mb-4 flex items-center justify-between gap-2 rounded-xl p-3 ${
          stale ? 'bg-amber-50 text-amber-900' : 'bg-white text-slate-700 shadow-sm'
        }`}
      >
        <span className="text-sm">
          {stale && <strong className="mr-1">Da verificare.</strong>}
          Ultimo aggiornamento: {formatRelative(box.updatedAt, now)}
        </span>
        <button
          type="button"
          onClick={() => void markVerified(db, box.id)}
          className="min-h-12 shrink-0 rounded-lg border border-current px-3 text-sm font-medium"
        >
          Verificata
        </button>
      </div>

      <PhotoSection box={box} />

      <h2 className="mb-2 text-lg font-semibold">
        Contenuto <span className="text-sm font-normal text-slate-600">({total} capi)</span>
      </h2>
      {groups.length === 0 ? (
        <p className="rounded-xl bg-white p-3 text-slate-600 shadow-sm">La box è vuota.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
          {groups.map(({ group }) => (
            <GarmentGroupRow key={group.key} group={group} />
          ))}
        </ul>
      )}
      <QuickAdd boxId={box.id} />
      <Link
        to={`/capi/nuovo?box=${box.id}`}
        className="mt-2 inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 font-medium"
      >
        Aggiungi con le icone
      </Link>
      <BoxHistory boxId={box.id} />

      {box.notes && !editing && (
        <p className="mt-4 rounded-xl bg-white p-3 text-sm whitespace-pre-line shadow-sm">
          <span className="font-medium">Note: </span>
          {box.notes}
        </p>
      )}

      {publicUrl && (
        <details className="mt-4 rounded-xl bg-white p-3 shadow-sm">
          <summary className="flex min-h-12 cursor-pointer items-center font-medium">
            QR della box
          </summary>
          <QrCode
            text={boxUrl(publicUrl, box.id)}
            title={`QR della box ${box.label}`}
            className="mx-auto my-2 h-48 w-48"
          />
          <p className="text-center text-sm break-all text-slate-600">
            {boxUrl(publicUrl, box.id)}
          </p>
        </details>
      )}

      <div className="mt-6">
        {editing ? (
          <BoxEditForm box={box} onDone={() => setEditing(false)} />
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-12 rounded-lg border border-slate-300 bg-white px-4 font-medium"
            >
              Modifica box
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="ml-auto min-h-12 px-4 font-medium text-red-700"
            >
              Elimina box
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminare la box?"
        confirmLabel="Elimina"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteBox(db, box.id).then(() => navigate('/box'));
        }}
      >
        «{box.name}» verrà eliminata e i suoi capi risulteranno “fuori”, senza box di casa.
        L’etichetta stampata non funzionerà più.
      </ConfirmDialog>
    </section>
  );
}
