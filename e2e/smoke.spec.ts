import { expect, test } from '@playwright/test';

test('primo avvio: seed e mappa con 12 box', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mappa' })).toBeVisible();
  await expect(page.getByTestId('box-tile')).toHaveCount(12);
  const nav = page.getByRole('navigation', { name: 'Navigazione principale' });
  for (const label of ['Armadio', 'Capi', 'Cerca', 'Scansiona', 'Impostazioni']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }
  // Reload must not duplicate the seed.
  await page.reload();
  await expect(page.getByTestId('box-tile')).toHaveCount(12);
});

test('il link del QR apre il dettaglio della box', async ({ page }) => {
  await page.goto('/#/box/JE5H');
  await expect(page.getByRole('heading', { name: 'D1·1 · Jeans 1' })).toBeVisible();
  await expect(
    page.getByText('Vano D1 · 91–123 cm da terra · zona verde · centro · 1 box da spostare'),
  ).toBeVisible();
});
