import { expect, test } from '@playwright/test';

test('sposta Neve su Palestra → scambio → mappa aggiornata', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sposta Neve' }).click();
  await page.getByRole('button', { name: /Scambia con A3·0 Palestra/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Scambia' }).click();
  await expect(page.locator('[data-position="A3:0"]')).toContainText('Neve');
  await expect(page.locator('[data-position="A3:2"]')).toContainText('Palestra');
  await page.reload();
  await expect(page.locator('[data-position="A3:0"]')).toContainText('Neve');
  // Palestra (daily) is now at the back: ergonomic warning.
  await expect(page.getByRole('button', { name: 'Avviso ergonomico per Palestra' })).toBeVisible();
});

test('vista frontale reale: vani non disponibili, zoom, box grande rifiutata', async ({ page }) => {
  await page.goto('/');
  const view = page.getByTestId('front-view');
  await expect(view.locator('[data-compartment="C"]')).toContainText('non disponibile');
  // Every available compartment is a touch target of at least 48 px.
  for (const part of await view.getByRole('button').all()) {
    const box = (await part.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.width).toBeGreaterThanOrEqual(48);
  }
  await page.getByRole('button', { name: 'Ingrandisci la vista' }).click();
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(scrollWidth).toBeLessThanOrEqual(width);
  await page.getByRole('button', { name: 'Riduci la vista' }).click();

  await page.getByRole('button', { name: 'Sposta Uscita · maglioni' }).click();
  await page.getByRole('button', { name: /^Non entra: Vano D1 → davanti/ }).click();
  await expect(page.getByRole('alert')).toHaveText('Questa box è grande: entra solo in A2 e D2.');
  await expect(page.locator('[data-position="A2:0"]')).toContainText('Uscita · maglioni');
});

test('assegna una box a una posizione libera', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('button', {
      name: 'Assegna una box: Vano G (sotto gli appesi) → davanti a sinistra',
    })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Pigiami/ })
    .click();
  await expect(page.locator('[data-position="G:0"]')).toContainText('Pigiami');
});
