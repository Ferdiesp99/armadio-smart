import { expect, test } from '@playwright/test';

// 2×2 red PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64',
);

test('"+1" su un gruppo di capi persiste dopo un reload', async ({ page }) => {
  await page.goto('/#/box/JE5H');
  await expect(page.getByTestId('quantity')).toHaveText('×5');
  await page.getByRole('button', { name: 'Aumenta Jeans' }).click();
  await expect(page.getByTestId('quantity')).toHaveText('×6');
  await page.reload();
  await expect(page.getByTestId('quantity')).toHaveText('×6');
});

test('aggiunta rapida e foto compressa salvata', async ({ page }) => {
  await page.goto('/#/box/RI4Z');
  await page.getByLabel('Aggiungi un capo').fill('calzini bianchi ×3');
  await page.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await expect(page.getByText('Aggiunti 3 × Calze bianche')).toBeVisible();
  await expect(page.getByTestId('quantity')).toHaveText('×3');

  await page.locator('input[type=file]').setInputFiles({
    name: 'foto.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  const img = page.getByRole('img', { name: 'Contenuto della box Riserva casa' });
  await expect(img).toBeVisible();
  await page.reload();
  await expect(img).toBeVisible();
  await expect(page.getByText(/Foto: oggi/)).toBeVisible();
  const type = await page.evaluate(async () => {
    const req = indexedDB.open('armadio-smart');
    const dbh = await new Promise<IDBDatabase>((res) => (req.onsuccess = () => res(req.result)));
    const get = dbh.transaction('boxes').objectStore('boxes').get('RI4Z');
    const box = await new Promise<{ photoBlob: Blob }>(
      (res) => (get.onsuccess = () => res(get.result)),
    );
    return box.photoBlob.type;
  });
  expect(type).toBe('image/jpeg');
});
