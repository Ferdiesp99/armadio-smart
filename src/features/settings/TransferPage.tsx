import { PageHeader } from '../../components/PageHeader';
import { BackupSection } from './BackupSection';

/** Step-by-step guide to move the data to another address or device. */
export function TransferPage() {
  return (
    <section>
      <PageHeader title="Trasferisci i dati" />
      <p className="mb-3">
        I dati sono legati all’indirizzo da cui apri l’app: un altro indirizzo (per esempio dal
        computer di casa a <strong>armadio-smart.pages.dev</strong>) o un altro telefono parte
        vuoto. Per portarli con te:
      </p>
      <ol className="mb-4 space-y-3">
        <li className="rounded-xl bg-white p-3 shadow-sm">
          <h2 className="font-semibold">1. Esporta dal vecchio indirizzo</h2>
          <p className="text-sm">
            Apri l’app dal <strong>vecchio</strong> indirizzo, vai in Impostazioni → Backup e tocca
            «Esporta backup». Dal telefono salvalo su iCloud Drive o Google Drive, o mandalo a te
            stesso via email o WhatsApp.
          </p>
        </li>
        <li className="rounded-xl bg-white p-3 shadow-sm">
          <h2 className="font-semibold">2. Apri il nuovo indirizzo</h2>
          <p className="text-sm">
            Sul telefono apri il <strong>nuovo</strong> indirizzo (meglio dall’app installata nella
            schermata Home) e torna su questa pagina: Impostazioni → «Trasferisci i dati».
          </p>
        </li>
        <li className="rounded-xl bg-white p-3 shadow-sm">
          <h2 className="font-semibold">3. Importa in modalità «Sostituisci»</h2>
          <p className="text-sm">
            Qui sotto tocca «Importa backup», scegli il file, controlla i numeri e conferma
            «Sostituisci»: i dati di esempio vengono cancellati e al loro posto trovi i tuoi, foto
            comprese.
          </p>
        </li>
      </ol>
      <BackupSection defaultMode="replace" />
    </section>
  );
}
