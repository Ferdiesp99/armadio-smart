import { useRegisterSW } from 'virtual:pwa-register/react';
import { UpdatePrompt } from './UpdatePrompt';

const CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * Registers the service worker in "prompt" mode: a new version waits until the user taps
 * "Aggiorna", so a reload never interrupts what they are doing.
 */
export function PwaUpdater() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Installed apps can stay open for days: look for a new version every hour.
      if (registration) setInterval(() => void registration.update(), CHECK_EVERY_MS);
    },
  });
  if (!needRefresh) return null;
  return (
    <UpdatePrompt
      onUpdate={() => void updateServiceWorker(true)}
      onClose={() => setNeedRefresh(false)}
    />
  );
}
