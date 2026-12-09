import { useState, type ChangeEvent } from 'react';
import { db } from '../../db/schema';
import { exportBackup, importBackup, type ImportMode } from '../../db/backup';
import {
  backupFileName,
  parseBackupText,
  type BackupCounts,
  type BackupFile,
} from '../../lib/backup';
import { ConfirmDialog } from '../../components/ConfirmDialog';

const COUNT_LABELS: [keyof BackupCounts, string][] = [
  ['compartments', 'vani'],
  ['boxes', 'box'],
  ['items', 'capi'],
  ['photos', 'foto'],
  ['moveLogs', 'spostamenti'],
];

export function BackupSection() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, setPending] = useState<{
    file: BackupFile;
    counts: BackupCounts;
    name: string;
  } | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [confirm, setConfirm] = useState(false);

  async function onExport() {
    setBusy(true);
    try {
      const data = await exportBackup(db);
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = backupFileName(new Date());
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('Backup esportato.');
    } finally {
      setBusy(false);
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    setStatus(null);
    setPending(null);
    if (!f) return;
    const res = parseBackupText(await f.text());
    if (res.ok) {
      setErrors([]);
      setPending({ file: res.file, counts: res.counts, name: f.name });
    } else {
      setErrors(res.errors);
    }
  }

  async function doImport() {
    if (!pending) return;
    setBusy(true);
    try {
      const res = await importBackup(db, pending.file, mode);
      setPending(null);
      setStatus(
        res.movedOutside.length > 0
          ? `Backup importato. ${res.movedOutside.length} box messe «Fuori dall’armadio» perché la loro posizione era occupata.`
          : 'Backup importato.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4 rounded-xl bg-white p-4 shadow-sm">
      <h2 className="mb-1 font-semibold">Backup</h2>
      <p className="mb-3 text-sm text-slate-600">
        I dati restano solo su questo dispositivo: esporta un backup ogni tanto (foto incluse).
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void onExport()}
          disabled={busy}
          className="min-h-11 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
        >
          Esporta backup
        </button>
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-slate-300 px-4 font-medium">
          Importa backup
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => void onFile(e)}
            data-testid="import-input"
          />
        </label>
      </div>

      {errors.length > 0 && (
        <div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <p className="font-medium">File non valido:</p>
          <ul className="list-disc pl-5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {pending && (
        <div className="mt-3 rounded-lg border border-slate-200 p-3" data-testid="import-preview">
          <p className="mb-1 text-sm">
            <span className="font-medium">{pending.name}</span>
            {pending.file.exportedAt > 0 &&
              ` · esportato il ${new Date(pending.file.exportedAt).toLocaleDateString('it-IT')}`}
          </p>
          <p className="mb-2 text-sm">
            Contiene: {COUNT_LABELS.map(([k, l]) => `${pending.counts[k]} ${l}`).join(', ')}.
          </p>
          <fieldset className="mb-2">
            <legend className="sr-only">Modalità di importazione</legend>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="mode"
                className="h-5 w-5"
                checked={mode === 'merge'}
                onChange={() => setMode('merge')}
              />
              <span>
                <strong>Unisci</strong>: aggiunge i dati del file a quelli attuali
              </span>
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="mode"
                className="h-5 w-5"
                checked={mode === 'replace'}
                onChange={() => setMode('replace')}
              />
              <span>
                <strong>Sostituisci</strong>: cancella i dati attuali e usa solo il file
              </span>
            </label>
          </fieldset>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => (mode === 'replace' ? setConfirm(true) : void doImport())}
              className="min-h-11 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
            >
              Importa
            </button>
            <button type="button" onClick={() => setPending(null)} className="min-h-11 px-4">
              Annulla
            </button>
          </div>
        </div>
      )}

      {status && (
        <p role="status" className="mt-2 text-sm text-green-700">
          {status}
        </p>
      )}

      <ConfirmDialog
        open={confirm}
        title="Sostituire tutti i dati?"
        confirmLabel="Sostituisci"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          void doImport();
        }}
      >
        Box, capi, foto e impostazioni attuali verranno cancellati e sostituiti dal contenuto del
        file.
      </ConfirmDialog>
    </div>
  );
}
