import { GarmentMigrationError } from '../db/migrations';

/**
 * Shown instead of the app when the database cannot be opened (e.g. a migration stopped
 * because the counts did not match): nothing has been changed, the data are as before.
 */
export function StartupError({ error }: { error: unknown }) {
  const migration = error instanceof GarmentMigrationError;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <main className="mx-auto max-w-md p-6" role="alert">
      <h1 className="mb-3 text-xl font-semibold">L’app non è riuscita ad aprire i dati</h1>
      {migration ? (
        <p className="mb-3">
          L’aggiornamento all’inventario dei capi si è fermato perché i conti non tornavano. I tuoi
          dati non sono stati modificati.
        </p>
      ) : (
        <p className="mb-3">I dati salvati sul telefono non sono stati modificati.</p>
      )}
      <p className="mb-4 rounded-lg bg-white p-3 text-sm break-words shadow-sm">{message}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
      >
        Riprova
      </button>
    </main>
  );
}
