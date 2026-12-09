import { useLiveQuery } from 'dexie-react-hooks';
import type { ArmadioDB } from './schema';
import { db } from './schema';
import { DEFAULT_SETTINGS, normalizeSettings, type AppSettings } from '../lib/settings';

export const SETTINGS_KEY = 'settings';

export async function getSettings(database: ArmadioDB): Promise<AppSettings> {
  return normalizeSettings((await database.meta.get(SETTINGS_KEY))?.value);
}

export async function saveSettings(
  database: ArmadioDB,
  patch: Partial<AppSettings>,
): Promise<AppSettings> {
  return database.transaction('rw', database.meta, async () => {
    const next = normalizeSettings({ ...(await getSettings(database)), ...patch });
    await database.meta.put({ key: SETTINGS_KEY, value: next });
    return next;
  });
}

/** Live settings; defaults while loading. */
export function useSettings(): AppSettings {
  return useLiveQuery(() => getSettings(db), []) ?? DEFAULT_SETTINGS;
}
