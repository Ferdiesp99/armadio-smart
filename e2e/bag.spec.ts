import { expect, test } from '@playwright/test';

test('Prepara borsa: scegli "Calcio" → box da aprire, ordine e quante spostarne', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Prepara borsa' }).click();
  await page.getByRole('button', { name: 'Calcio' }).click();
  await expect(page.getByTestId('bag-summary')).toHaveText('In tutto: 1 box da spostare.');
  await expect(page.getByTestId('bag-compartment')).toContainText('Togli «Palestra»');
  await expect(page.getByTestId('bag-compartment')).toContainText('Apri «Calcio»');
});
