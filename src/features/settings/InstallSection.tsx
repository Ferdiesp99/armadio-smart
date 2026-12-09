import { isIos, useInstallPrompt } from '../../pwa/install';

/** "Installa l'app": native prompt where available, instructions on iOS. */
export function InstallSection() {
  const { installed, canPrompt, prompt } = useInstallPrompt();

  if (installed) {
    return <p className="text-sm text-slate-700">L’app è installata su questo dispositivo.</p>;
  }
  if (canPrompt) {
    return (
      <button
        type="button"
        className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
        onClick={() => void prompt()}
      >
        Installa l’app
      </button>
    );
  }
  return (
    <p className="text-sm text-slate-700">
      {isIos()
        ? 'Su iPhone: apri questa pagina in Safari, tocca il pulsante Condividi e scegli «Aggiungi alla schermata Home». Così i dati non vengono cancellati.'
        : 'Apri il menu del browser e scegli «Installa app» o «Aggiungi a schermata Home».'}
    </p>
  );
}
