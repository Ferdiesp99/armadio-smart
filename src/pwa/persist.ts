export type PersistState = 'granted' | 'denied' | 'unsupported';

type StorageLike = Pick<StorageManager, 'persist' | 'persisted'>;

const storage = (): StorageLike | undefined =>
  typeof navigator !== 'undefined' && navigator.storage && 'persist' in navigator.storage
    ? navigator.storage
    : undefined;

/**
 * Asks the browser not to evict the app data (IndexedDB) under storage pressure.
 * Never throws: browsers without the API (or that reject the call) report a state.
 */
export async function requestPersistence(
  s: StorageLike | undefined = storage(),
): Promise<PersistState> {
  if (!s) return 'unsupported';
  try {
    if (await s.persisted()) return 'granted';
    return (await s.persist()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function getPersistence(
  s: StorageLike | undefined = storage(),
): Promise<PersistState> {
  if (!s) return 'unsupported';
  try {
    return (await s.persisted()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** At startup and after installation (Chrome grants persistence to installed apps). */
export function setupPersistence(): void {
  void requestPersistence();
  window.addEventListener('appinstalled', () => void requestPersistence());
}
