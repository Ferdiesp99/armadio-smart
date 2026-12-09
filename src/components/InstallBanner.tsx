import { useState } from 'react';
import { installBannerKind } from '../lib/installBanner';
import { isIos, useInstallPrompt } from '../pwa/install';
import { useNow } from './useNow';

export const INSTALL_DISMISSED_KEY = 'armadio.installBannerDismissedAt';

function readDismissedAt(): number | null {
  const v = Number(localStorage.getItem(INSTALL_DISMISSED_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Invites to install the app; on iPhone it explains how, because installed apps keep their data. */
export function InstallBanner() {
  const { installed, canPrompt, prompt } = useInstallPrompt();
  const [dismissedAt, setDismissedAt] = useState(readDismissedAt);
  const now = useNow();
  const kind = installBannerKind({
    standalone: installed,
    ios: isIos(),
    canPrompt,
    dismissedAt,
    now,
  });
  if (!kind) return null;

  const dismiss = () => {
    const t = Date.now();
    localStorage.setItem(INSTALL_DISMISSED_KEY, String(t));
    setDismissedAt(t);
  };

  return (
    <aside
      aria-labelledby="install-title"
      data-testid="install-banner"
      className="mb-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sky-950 print:hidden"
    >
      <h2 id="install-title" className="font-semibold">
        Installa Armadio sul telefono
      </h2>
      {kind === 'ios' ? (
        <p className="mt-1 text-sm">
          Così i dati non vengono cancellati: Safari elimina quelli dei siti non usati per qualche
          giorno, ma non quelli delle app nella schermata Home. Tocca <strong>Condividi</strong> (il
          quadrato con la freccia in su), poi <strong>«Aggiungi alla schermata Home»</strong>.
        </p>
      ) : (
        <p className="mt-1 text-sm">
          Si apre a schermo intero, funziona senza rete e i dati restano al sicuro.
        </p>
      )}
      <div className="mt-2 flex gap-2">
        {kind === 'prompt' && (
          <button
            type="button"
            onClick={() => void prompt()}
            className="min-h-12 rounded-lg bg-sky-800 px-4 font-medium text-on-accent"
          >
            Installa
          </button>
        )}
        <button type="button" onClick={dismiss} className="min-h-12 px-3 font-medium">
          Non ora
        </button>
      </div>
    </aside>
  );
}
