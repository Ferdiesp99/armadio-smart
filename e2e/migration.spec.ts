import { expect, test, type Page } from '@playwright/test';
import { buildLegacySeedData } from '../src/test/legacySeed';
import { buildSeedData, buildSeedItems } from '../src/db/seedData';
import { dumpDb } from './helpers';

/**
 * Writes the database as an older version of the app left it on the phone (schema v1,
 * old sample data, a photo), without running the app: robots.txt is on the same origin.
 */
async function installV1Database(page: Page) {
  await page.goto('/robots.txt');
  const data = buildLegacySeedData(Date.now());
  await page.evaluate(async (d) => {
    const req = indexedDB.open('armadio-smart', 10); // Dexie stores version 1 as 10.
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('wardrobes', { keyPath: 'id' });
      const comps = db.createObjectStore('compartments', { keyPath: 'id' });
      comps.createIndex('wardrobeId', 'wardrobeId');
      comps.createIndex('order', 'order');
      const boxes = db.createObjectStore('boxes', { keyPath: 'id' });
      boxes.createIndex('label', 'label');
      boxes.createIndex('compartmentId', 'compartmentId');
      boxes.createIndex('[compartmentId+slotIndex]', ['compartmentId', 'slotIndex']);
      const items = db.createObjectStore('items', { keyPath: 'id' });
      items.createIndex('boxId', 'boxId');
      items.createIndex('name', 'name');
      const logs = db.createObjectStore('moveLogs', { keyPath: 'id' });
      logs.createIndex('boxId', 'boxId');
      logs.createIndex('at', 'at');
      db.createObjectStore('meta', { keyPath: 'key' });
    };
    const db = await new Promise<IDBDatabase>((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const tx = db.transaction(['wardrobes', 'compartments', 'boxes', 'items', 'meta'], 'readwrite');
    d.wardrobes.forEach((r) => tx.objectStore('wardrobes').put(r));
    d.compartments.forEach((r) => tx.objectStore('compartments').put(r));
    const photo = new Blob([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], { type: 'image/png' });
    d.boxes.forEach((r) =>
      tx.objectStore('boxes').put(r.id === 'JE5H' ? { ...r, photoBlob: photo } : r),
    );
    d.items.forEach((r) => tx.objectStore('items').put(r));
    tx.objectStore('meta').put({ key: 'seededAt', value: 1 });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  }, data);
}

test('vecchio database → aggiornamento → «Armadio aggiornato» → nuova mappa', async ({ page }) => {
  await installV1Database(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Armadio aggiornato' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Box spostate' })).toContainText(
    '«Jeans 1» (prima «Jeans») Vano basso → centro → D1·1 · Vano D1 → centro',
  );
  await expect(page.getByRole('region', { name: 'Box create' })).toContainText('Jeans 2');
  await expect(page.getByRole('region', { name: 'Etichette da ristampare' })).toContainText(
    'Etichette da ristampare (12)',
  );
  await page.getByRole('button', { name: 'Vai alla mappa' }).click();
  await expect(page.getByTestId('box-tile')).toHaveCount(12);
  await expect(page.locator('[data-position="D1:1"]')).toContainText('Jeans 1');

  // The screen does not come back; the printed QR (old id) still opens the right box, with its photo.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mappa' })).toBeVisible();
  await page.goto('/#/box/JE5H');
  await expect(page.getByRole('heading', { name: 'D1·1 · Jeans 1' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Contenuto della box Jeans 1' })).toBeVisible();

  // The automatic backup is offered in the settings.
  await page.goto('/#/impostazioni');
  await expect(
    page.getByRole('button', { name: 'Esporta backup pre-aggiornamento' }),
  ).toBeVisible();

  await page.getByRole('navigation').getByRole('link', { name: 'Cerca' }).click();
  await page.getByLabel('Cerca un capo o una box').fill('jeans');
  await expect(page.getByTestId('search-result').first()).toHaveText(
    /Vano D1 · 91–123 cm · zona verde · centro · 1 box da spostare/,
  );
});

test('dopo l’aggiornamento si stampano solo le etichette cambiate', async ({ page }) => {
  await installV1Database(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Stampa le etichette cambiate' }).click();
  await expect(page).toHaveURL(/#\/stampa\?cambiate=1$/);
  await expect(
    page.getByRole('checkbox', { name: /Solo etichette cambiate dopo l’aggiornamento \(12\)/ }),
  ).toBeChecked();
  const label = page.getByRole('article', { name: 'Etichetta A2·0 Uscita · maglioni' });
  await expect(label.getByTestId('label-model')).toHaveText('L');
  await expect(label.getByTestId('label-qr')).toHaveAttribute('data-qr-text', /\/#\/box\/UI8W$/);
});

/** Writes the database as the previous version left it (schema v2: real layout, "name ×N" items). */
async function installV2Database(page: Page) {
  await page.goto('/robots.txt');
  const data = { ...buildSeedData(Date.now()), items: buildSeedItems(Date.now()) };
  await page.evaluate(async (d) => {
    const req = indexedDB.open('armadio-smart', 20); // Dexie stores version 2 as 20.
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('wardrobes', { keyPath: 'id' });
      const comps = db.createObjectStore('compartments', { keyPath: 'id' });
      comps.createIndex('wardrobeId', 'wardrobeId');
      comps.createIndex('order', 'order');
      const boxes = db.createObjectStore('boxes', { keyPath: 'id' });
      boxes.createIndex('label', 'label');
      boxes.createIndex('compartmentId', 'compartmentId');
      const items = db.createObjectStore('items', { keyPath: 'id' });
      items.createIndex('boxId', 'boxId');
      items.createIndex('name', 'name');
      const logs = db.createObjectStore('moveLogs', { keyPath: 'id' });
      logs.createIndex('boxId', 'boxId');
      logs.createIndex('at', 'at');
      db.createObjectStore('meta', { keyPath: 'key' });
      db.createObjectStore('backups', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
    };
    const db = await new Promise<IDBDatabase>((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const tx = db.transaction(['wardrobes', 'compartments', 'boxes', 'items', 'meta'], 'readwrite');
    d.wardrobes.forEach((r) => tx.objectStore('wardrobes').put(r));
    d.compartments.forEach((r) => tx.objectStore('compartments').put(r));
    d.boxes.forEach((r) => tx.objectStore('boxes').put(r));
    d.items.forEach((r) => tx.objectStore('items').put(r));
    tx.objectStore('meta').put({ key: 'seededAt', value: 1 });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  }, data);
  return data;
}

test('database v2 → inventario dei capi: conteggi identici, QR invariati, backup', async ({
  page,
}) => {
  const data = await installV2Database(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mappa' })).toBeVisible();
  const dump = (await dumpDb(page)) as Record<string, Record<string, unknown>[]>;
  expect(Object.keys(dump)).not.toContain('items');
  // Garments per box = sum of the old quantities per box; box ids unchanged.
  const expected: Record<string, number> = {};
  for (const i of data.items) expected[i.boxId] = (expected[i.boxId] ?? 0) + i.quantity;
  for (const k of Object.keys(expected)) if (expected[k] === 0) delete expected[k];
  const actual: Record<string, number> = {};
  for (const g of dump.garments!) {
    const loc = g.location as { kind: string; boxId?: string };
    if (loc.kind === 'box') actual[loc.boxId!] = (actual[loc.boxId!] ?? 0) + 1;
  }
  expect(actual).toEqual(expected);
  expect(dump.boxes!.map((b) => b.id).sort()).toEqual(data.boxes.map((b) => b.id).sort());
  expect(dump.backups!.map((b) => [b.id, b.schemaVersion])).toEqual([['pre-v3', 2]]);

  // A printed QR still opens its box, now with the garments grouped.
  await page.goto('/#/box/LA4X');
  await expect(page.getByRole('heading', { name: 'D1·0 · Lavoro · maglie' })).toBeVisible();
  await expect(page.getByTestId('quantity')).toHaveText('×12');
  await expect(page.getByText('#lavoro · da completare')).toBeVisible();

  await page.goto('/#/impostazioni');
  await expect(page.getByRole('button', { name: 'Esporta backup pre-inventario' })).toBeVisible();
});
