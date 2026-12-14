import { expect, test } from '@playwright/test';

test('Capi: filtro, scheda, prelievo e riepilogo', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Navigazione principale' })
    .getByRole('link', { name: 'Capi' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Capi' })).toBeVisible();
  const summary = page.getByTestId('inventory-summary');
  await expect(summary).toContainText('nelle box');
  await expect(summary).not.toContainText('fuori');

  await page.getByLabel('Cerca tra i capi').fill('jeans');
  await expect(page.locator('section[aria-labelledby^="type-"]')).toHaveCount(1);
  await expect(page.getByRole('region', { name: /Jeans/ })).toBeVisible();
  await page.getByTestId('inventory-row').first().click();
  await expect(page.getByRole('heading', { level: 1, name: /Jeans/ })).toBeVisible();

  await page.getByRole('button', { name: 'Preleva' }).click();
  await expect(page.getByTestId('garment-location')).toContainText('Fuori da oggi');
  await expect(page.getByTestId('garment-history')).toContainText('Prelevato da');

  await page.goBack();
  await expect(summary).toContainText('1 fuori');
  // The filters live in the URL, so going back keeps the search.
  await expect(page.getByLabel('Cerca tra i capi')).toHaveValue('jeans');
});

test('Armadio: passa dalla mappa all’elenco delle box', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Elenco box' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Box' })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('link', { name: 'Armadio' }),
  ).toHaveAttribute('aria-current', 'page');
});
