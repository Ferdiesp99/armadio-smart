import { expect, test } from '@playwright/test';

test('annulla uno spostamento dalla mappa', async ({ page }) => {
  await page.goto('/');
  const first = page.locator('[data-position="A3:0"]');
  await page.getByRole('button', { name: 'Sposta Neve' }).click();
  await page.getByRole('button', { name: /Scambia con A3·0 Palestra/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Scambia' }).click();
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toContainText('Neve spostata in');
  await expect(first).toContainText('Neve');
  await toast.getByRole('button', { name: 'Annulla' }).click();
  await expect(toast).toHaveText('Annullato.');
  await expect(first).toContainText('Palestra');
});

test('annulla una raffica di «+» su un gruppo di capi', async ({ page }) => {
  await page.goto('/#/box/CA3M');
  const qty = page.getByTestId('quantity').first();
  await expect(qty).toHaveText(/^×\d+$/);
  const start = Number((await qty.textContent())!.slice(1));
  const plus = page.getByRole('button', { name: /^Aumenta / }).first();
  await plus.click();
  await expect(qty).toHaveText(`×${start + 1}`);
  await plus.click();
  await expect(qty).toHaveText(`×${start + 2}`);
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Annulla' }).click();
  await expect(qty).toHaveText(`×${start}`);
});
