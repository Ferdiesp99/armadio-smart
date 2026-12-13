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
