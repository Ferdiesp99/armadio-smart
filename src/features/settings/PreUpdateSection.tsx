import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { db } from '../../db/schema';
import {
  reapplyRealLayout,
  restorePreUpdateBackup,
  restoreStoredBackup,
  useLayoutUpdate,
  usePreUpdateBackup,
  useStoredBackup,
} from '../../db/preUpdate';
import { PRE_GARMENTS_BACKUP_ID } from '../../db/migrations';
import { EXPORT_MESSAGE, exportPreUpdateBackupFile } from '../../pwa/exportBackupFile';

const button = 'min-h-12 rounded-lg border px-4 font-medium';

/**
 * Backup taken automatically before the update to the real wardrobe configuration:
 * export it, restore it, or (after a restore) apply the update again.
 */
export function PreUpdateSection() {
  return (
    <>
      <PreGarmentsBlock />
      <PreLayoutBlock />
    </>
  );
}

/** Backup taken automatically before the switch from item quantities to single garments. */
function PreGarmentsBlock() {
  const backup = useStoredBackup(PRE_GARMENTS_BACKUP_ID);
  const [confirm, setConfirm] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  if (!backup) return null;
  const date = new Date(backup.createdAt).toLocaleDateString('it-IT');

  return (
    <div className="mb-4 rounded-xl bg-white p-4 shadow-sm">
      <h2 className="mb-1 font-semibold">Passaggio all’inventario dei capi</h2>
      <p className="mb-3 text-sm text-slate-600">
        Prima di trasformare le quantità in singoli capi ({date}) l’app ha salvato una copia
        completa dei tuoi dati, foto comprese.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`${button} border-slate-300`}
          onClick={() =>
            void exportPreUpdateBackupFile(backup, 'pre-inventario').then((r) =>
              setStatus(EXPORT_MESSAGE[r]),
            )
          }
        >
          Esporta backup pre-inventario
        </button>
        <button
          type="button"
          className={`${button} border-red-300 text-red-700`}
          onClick={() => setConfirm(true)}
        >
          Ripristina backup pre-inventario
        </button>
      </div>
      {status && (
        <p role="status" className="mt-2 text-sm text-green-700">
          {status}
        </p>
      )}
      <ConfirmDialog
        open={confirm}
        title="Ripristinare il backup pre-inventario?"
        confirmLabel="Ripristina"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          void restoreStoredBackup(db, PRE_GARMENTS_BACKUP_ID).then(
            () => setStatus('Dati di prima dell’inventario ripristinati.'),
            (e: unknown) => setStatus(e instanceof Error ? e.message : String(e)),
          );
        }}
      >
        Box, foto e storico tornano come erano prima dell’inventario; ogni capo torna “da
        completare”. Prelievi, depositi e dettagli inseriti dopo verranno persi.
      </ConfirmDialog>
    </div>
  );
}

function PreLayoutBlock() {
  const backup = usePreUpdateBackup();
  const update = useLayoutUpdate();
  const [confirm, setConfirm] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  if (!backup) return null;
  const date = new Date(backup.createdAt).toLocaleDateString('it-IT');

  return (
    <div className="mb-4 rounded-xl bg-white p-4 shadow-sm">
      <h2 className="mb-1 font-semibold">Aggiornamento dell’armadio</h2>
      <p className="mb-3 text-sm text-slate-600">
        Prima di passare alla configurazione reale ({date}) l’app ha salvato una copia completa dei
        tuoi dati, foto comprese.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`${button} border-slate-300`}
          onClick={() =>
            void exportPreUpdateBackupFile(backup).then((r) => setStatus(EXPORT_MESSAGE[r]))
          }
        >
          Esporta backup pre-aggiornamento
        </button>
        <button
          type="button"
          className={`${button} border-red-300 text-red-700`}
          onClick={() => setConfirm(true)}
        >
          Ripristina backup pre-aggiornamento
        </button>
        {update?.restoredAt && (
          <button
            type="button"
            className={`${button} border-slate-300`}
            onClick={() =>
              void reapplyRealLayout(db).then((r) =>
                setStatus(r ? 'Configurazione reale applicata di nuovo.' : 'Già applicata.'),
              )
            }
          >
            Applica di nuovo l’aggiornamento
          </button>
        )}
        {update && !update.restoredAt && (
          <Link
            to="/aggiornamento"
            className="flex min-h-12 items-center font-medium text-link underline"
          >
            Riepilogo dell’aggiornamento
          </Link>
        )}
      </div>
      {status && (
        <p role="status" className="mt-2 text-sm text-green-700">
          {status}
        </p>
      )}
      <ConfirmDialog
        open={confirm}
        title="Ripristinare il backup pre-aggiornamento?"
        confirmLabel="Ripristina"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          void restorePreUpdateBackup(db).then(
            () => setStatus('Dati di prima dell’aggiornamento ripristinati.'),
            (e: unknown) => setStatus(e instanceof Error ? e.message : String(e)),
          );
        }}
      >
        Box, capi, foto e storico tornano come erano prima dell’aggiornamento. Le modifiche fatte
        dopo verranno perse: se ti servono, esporta prima un backup.
      </ConfirmDialog>
    </div>
  );
}
