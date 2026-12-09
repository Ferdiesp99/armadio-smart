import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  // Captured as early as possible: the event fires once, often before this page is opened.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

/** "Installa l'app": native prompt where available, instructions on iOS. */
export function InstallSection() {
  const [, force] = useState(0);
  const [installed, setInstalled] = useState(isStandalone);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  if (installed) {
    return <p className="text-sm text-slate-700">L’app è installata su questo dispositivo.</p>;
  }
  if (deferred) {
    return (
      <button
        type="button"
        className="min-h-11 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
        onClick={() => {
          const ev = deferred;
          if (!ev) return;
          void ev.prompt().then(async () => {
            const choice = await ev.userChoice;
            if (choice.outcome === 'accepted') setInstalled(true);
            deferred = null;
            force((n) => n + 1);
          });
        }}
      >
        Installa l’app
      </button>
    );
  }
  return (
    <p className="text-sm text-slate-700">
      {isIos()
        ? 'Su iPhone: apri questa pagina in Safari, tocca il pulsante Condividi e scegli «Aggiungi alla schermata Home».'
        : 'Apri il menu del browser e scegli «Installa app» o «Aggiungi a schermata Home».'}
    </p>
  );
}
