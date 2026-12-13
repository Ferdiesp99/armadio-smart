import { expect, test } from '@playwright/test';

test('inserimento manuale dell’etichetta', async ({ page }) => {
  await page.goto('/#/scansiona');
  await page.getByLabel('Inserisci il codice a mano').fill('a3 2');
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByRole('heading', { name: 'A3·2 · Neve' })).toBeVisible();
});
