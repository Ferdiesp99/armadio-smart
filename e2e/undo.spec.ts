import { expect, test } from '@playwright/test';

test('annulla uno spostamento dalla mappa', async ({ page }) => {
  await page.goto('/');
  const first = page.locator('[data-position="VALTO:0"]');
  await page.getByRole('button', { name: 'Sposta Neve' }).click();
  await page.getByRole('button', { name: /Scambia con A1 Palestra/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Scambia' }).click();
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toContainText('Neve spostata in');
  await expect(first).toContainText('Neve');
  await toast.getByRole('button', { name: 'Annulla' }).click();
  await expect(toast).toHaveText('Annullato.');
  await expect(first).toContainText('Palestra');
});

test('annulla le modifiche di quantità', async ({ page }) => {
  await page.goto('/#/box/CA3M');
  const qty = page.getByTestId('quantity').first();
  const start = Number(await qty.textContent());
  const plus = page.getByRole('button', { name: /^Aumenta / }).first();
  await plus.click();
  await plus.click();
  await expect(qty).toHaveText(String(start + 2));
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Annulla' }).click();
  await expect(qty).toHaveText(String(start));
});
