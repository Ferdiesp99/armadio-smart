import { useEffect, useState } from 'react';
import { getPersistence, requestPersistence, type PersistState } from '../../pwa/persist';

const TEXT: Record<PersistState, string> = {
  granted: 'sì',
  denied: 'no',
  unsupported: 'non disponibile in questo browser',
};

/** "Archiviazione persistente: sì/no", with a button to ask again. */
export function PersistenceStatus() {
  const [state, setState] = useState<PersistState | null>(null);
  useEffect(() => {
    let alive = true;
    void getPersistence().then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);
  if (!state) return null;
  return (
    <div className="mt-3">
      <p className="text-sm" data-testid="persistence">
        Archiviazione persistente: <strong>{TEXT[state]}</strong>
      </p>
      {state === 'denied' && (
        <>
          <p className="mt-1 text-sm text-slate-600">
            Il browser potrebbe cancellare i dati se manca spazio. Installare l’app di solito basta;
            fai comunque backup regolari.
          </p>
          <button
            type="button"
            onClick={() => void requestPersistence().then(setState)}
            className="mt-1 min-h-12 rounded-lg border border-slate-300 px-3 font-medium"
          >
            Richiedi di nuovo
          </button>
        </>
      )}
    </div>
  );
}
