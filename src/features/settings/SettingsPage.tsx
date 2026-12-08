import { useState } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';

export function SettingsPage() {
  const [status, setStatus] = useState<string | null>(null);

  async function onReset() {
    const ok = window.confirm(
      'Ripristinare i dati di esempio? Tutte le box, i capi e le foto attuali verranno cancellati.',
    );
    if (!ok) return;
    await resetToSampleData(db);
    setStatus('Dati di esempio ripristinati.');
  }

  return (
    <section>
      <PageHeader title="Impostazioni" />
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="mb-2 font-semibold">Dati</h2>
        <button
          type="button"
          onClick={() => void onReset()}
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
    </section>
  );
}
