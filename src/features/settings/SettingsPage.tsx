import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { BackupSection } from './BackupSection';
import { PreUpdateSection } from './PreUpdateSection';
import { InstallSection } from './InstallSection';
import { PublicUrlField } from './PublicUrlField';
import { PersistenceStatus } from './PersistenceStatus';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSettings, saveSettings } from '../../db/settings';
import { MONTH_SHORT, toggleMonth, type ActiveSeason, SEASON_NAME } from '../../lib/rotation';
import { USER_HEIGHT_RANGE, type AppSettings } from '../../lib/settings';

const card = 'mb-4 rounded-xl bg-white p-4 shadow-sm';

export function SettingsPage() {
  const settings = useLiveQuery(() => getSettings(db), []);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <section>
      <PageHeader title="Impostazioni" />

      <nav aria-label="Altre pagine" className={`${card} grid grid-cols-1 gap-1 sm:grid-cols-3`}>
        <Link to="/vani" className="flex min-h-12 items-center font-medium text-link underline">
          Gestisci i vani
        </Link>
        <Link to="/armadi" className="flex min-h-12 items-center font-medium text-link underline">
          Gestisci gli armadi
        </Link>
        <Link
          to="/statistiche"
          className="flex min-h-12 items-center font-medium text-link underline"
        >
          Statistiche
        </Link>
        <Link to="/stampa" className="flex min-h-12 items-center font-medium text-link underline">
          Stampa etichette
        </Link>
        <Link
          to="/trasferisci"
          className="flex min-h-12 items-center font-medium text-link underline"
        >
          Trasferisci i dati
        </Link>
      </nav>

      <div className={card}>
        <h2 className="mb-2 font-semibold">Inventario</h2>
        {settings && <StaleDaysField initial={settings.staleDays} />}
      </div>

      <div className={card}>
        <h2 className="mb-1 font-semibold">Comodità</h2>
        <p className="mb-2 text-sm text-slate-600">
          Dall’altezza dipendono le zone: verde tra metà e tre quarti della tua altezza, gialla più
          in basso o fino alla testa, rossa sopra la testa o vicino a terra.
        </p>
        {settings && <UserHeightField initial={settings.userHeightCm} />}
      </div>

      {settings && <SeasonMonthsField settings={settings} />}

      <div className={card}>
        <h2 className="mb-2 font-semibold">Etichette</h2>
        {settings && <PublicUrlField key={settings.qrBaseUrl} saved={settings.qrBaseUrl} />}
      </div>

      <BackupSection />

      <PreUpdateSection />

      <div className={card}>
        <h2 className="mb-2 font-semibold">App</h2>
        <InstallSection />
        <PersistenceStatus />
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">Dati di esempio</h2>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="min-h-12 rounded-lg border border-red-300 px-4 font-medium text-red-700"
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
        className="min-h-12 w-24 rounded-lg border border-slate-300 px-3"
      />
    </label>
  );
}

function UserHeightField({ initial }: { initial: number }) {
  const [value, setValue] = useState(String(initial));
  const [min, max] = USER_HEIGHT_RANGE;
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>La tua altezza (cm)</span>
      <input
        type="number"
        min={min}
        max={max}
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n >= min && n <= max) {
            void saveSettings(db, { userHeightCm: n });
          }
        }}
        className="min-h-12 w-24 rounded-lg border border-slate-300 px-3"
      />
    </label>
  );
}

function SeasonMonthsField({ settings }: { settings: AppSettings }) {
  const rows: ActiveSeason[] = ['winter', 'summer'];
  return (
    <div className={card}>
      <h2 className="mb-1 font-semibold">Stagioni</h2>
      <p className="mb-2 text-sm text-slate-600">
        Mesi in cui l’app suggerisce di ruotare le box. Un mese non può stare in entrambe le
        stagioni; i mesi non scelti sono di transizione.
      </p>
      {rows.map((season) => {
        const list = season === 'winter' ? settings.winterMonths : settings.summerMonths;
        return (
          <fieldset key={season} className="mb-2">
            <legend className="mb-1 text-sm font-medium">{SEASON_NAME[season]}</legend>
            <div className="grid grid-cols-6 gap-1">
              {MONTH_SHORT.map((label, i) => {
                const month = i + 1;
                const on = list.includes(month);
                return (
                  <button
                    key={month}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${SEASON_NAME[season]}: ${label}`}
                    onClick={() => void saveSettings(db, toggleMonth(settings, season, month))}
                    className={`min-h-12 rounded-lg border text-sm font-medium ${
                      on
                        ? season === 'winter'
                          ? 'border-sky-700 bg-sky-700 text-on-accent'
                          : 'border-amber-600 bg-amber-500 text-black'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
