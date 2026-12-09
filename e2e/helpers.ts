import type { Page } from '@playwright/test';

/** Reads every store of the app database, sorted, photos as byte length. */
export async function dumpDb(page: Page): Promise<unknown> {
  return page.evaluate(async () => {
    const req = indexedDB.open('armadio-smart');
    const db = await new Promise<IDBDatabase>((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const out: Record<string, unknown[]> = {};
    for (const name of Array.from(db.objectStoreNames)) {
      if (name === 'meta') continue;
      const get = db.transaction(name).objectStore(name).getAll();
      const rows = await new Promise<Record<string, unknown>[]>(
        (res) => (get.onsuccess = () => res(get.result)),
      );
      out[name] = await Promise.all(
        rows.map(async (r) =>
          r.photoBlob instanceof Blob
            ? { ...r, photoBlob: (await r.photoBlob.arrayBuffer()).byteLength }
            : r,
        ),
      );
    }
    const metaGet = db.transaction('meta').objectStore('meta').get('settings');
    out.settings = [await new Promise((res) => (metaGet.onsuccess = () => res(metaGet.result)))];
    db.close();
    return out;
  });
}
