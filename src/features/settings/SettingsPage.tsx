import { useState } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSettings, saveSettings } from '../../db/settings';

const card = 'mb-4 rounded-xl bg-white p-4 shadow-sm';

export function SettingsPage() {
  const settings = useLiveQuery(() => getSettings(db), []);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <section>
      <PageHeader title="Impostazioni" />

      <div className={card}>
        <h2 className="mb-2 font-semibold">Inventario</h2>
        {settings && <StaleDaysField initial={settings.staleDays} />}
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">Dati</h2>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="min-h-11 rounded-lg border border-red-300 px-4 font-medium text-red-700"
        >
          Ripristina dati di esempio
        </button>
        {status && (
          <p role="status" className="mt-2 text-sm text-green-700">
            {status}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Ripristinare i dati di esempio?"
        confirmLabel="Ripristina"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          void resetToSampleData(db).then(() => setStatus('Dati di esempio ripristinati.'));
        }}
      >
        Tutte le box, i capi, le foto e lo storico degli spostamenti attuali verranno cancellati.
      </ConfirmDialog>
    </section>
  );
}

function StaleDaysField({ initial }: { initial: number }) {
  const [value, setValue] = useState(String(initial));
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>Segna una box «da verificare» dopo (giorni)</span>
      <input
        type="number"
        min={1}
        max={3650}
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n > 0 && n <= 3650) void saveSettings(db, { staleDays: n });
        }}
        className="min-h-11 w-24 rounded-lg border border-slate-300 px-3"
      />
    </label>
  );
}
