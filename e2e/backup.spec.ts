import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { dumpDb } from './helpers';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64',
);

test('export e poi import in modalità "sostituisci" → dati identici', async ({ page }) => {
  // Some real changes first: one garment more, photo, move (swap).
  await page.goto('/#/box/JE5H');
  await page.getByRole('button', { name: 'Aumenta Jeans' }).click();
  await expect(page.getByTestId('quantity')).toHaveText('×6');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'f.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('img', { name: 'Contenuto della box Jeans 1' })).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Sposta Neve' }).click();
  await page.getByRole('button', { name: /Scambia con A3·0 Palestra/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Scambia' }).click();
  await expect(page.locator('[data-position="A3:0"]')).toContainText('Neve');

  await page.goto('/#/impostazioni');
  await page.getByLabel(/da verificare/).fill('45');
  await expect.poll(async () => JSON.stringify(await dumpDb(page))).toContain('"staleDays":45');

  const before = await dumpDb(page);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^armadio-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const json = readFileSync((await download.path())!, 'utf8');

  // Change data, then restore.
  await page.getByRole('button', { name: 'Ripristina dati di esempio' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ripristina' }).click();
  await expect(page.getByText('Dati di esempio ripristinati.')).toBeVisible();
  expect(await dumpDb(page)).not.toEqual(before);

  await page.getByTestId('import-input').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(json),
  });
  await expect(page.getByTestId('import-preview')).toContainText(
    '12 box, 97 capi, 1 foto, 2 spostamenti di box, 0 movimenti dei capi',
  );
  await page.getByRole('radio', { name: /Sostituisci/ }).check();
  await page.getByTestId('import-preview').getByRole('button', { name: 'Importa' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sostituisci' }).click();
  await expect(page.getByText('Backup importato.')).toBeVisible();

  expect(await dumpDb(page)).toEqual(before);
  await page.goto('/#/box/JE5H');
  await expect(page.getByTestId('quantity')).toHaveText('×6');
  await expect(page.getByRole('img', { name: 'Contenuto della box Jeans 1' })).toBeVisible();
});
