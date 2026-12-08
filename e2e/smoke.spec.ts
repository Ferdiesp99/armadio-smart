import { expect, test } from '@playwright/test';

test('primo avvio: seed e mappa con 9 box', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mappa' })).toBeVisible();
  await expect(page.getByTestId('box-tile')).toHaveCount(9);
  const nav = page.getByRole('navigation', { name: 'Navigazione principale' });
  for (const label of ['Mappa', 'Cerca', 'Scansiona', 'Box', 'Impostazioni']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }
  // Reload must not duplicate the seed.
  await page.reload();
  await expect(page.getByTestId('box-tile')).toHaveCount(9);
});

test('il link del QR apre il dettaglio della box', async ({ page }) => {
  await page.goto('/#/box/JE5H');
  await expect(page.getByRole('heading', { name: 'B2 · Jeans' })).toBeVisible();
  await expect(page.getByText('Vano basso → centro (1 box da spostare)')).toBeVisible();
});
