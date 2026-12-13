import { expect, test } from '@playwright/test';

test('banner stagionale in estate: applica lo scambio con conferma', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 6, 15, 10));
  await page.goto('/');
  const banner = page.getByTestId('rotation-banner');
  await expect(banner).toContainText('Estate: porta «Uscita · maglioni» in fondo');
  await banner.getByRole('button', { name: 'Applica' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Scambia' }).click();
  await expect(page.locator('[data-position="D2:1"]')).toContainText('Uscita · maglioni');
  await expect(banner).toHaveCount(0);
});

test('in inverno non ci sono suggerimenti con i dati di esempio', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 9, 10));
  await page.goto('/');
  await expect(page.getByTestId('box-tile')).toHaveCount(12);
  await expect(page.getByTestId('rotation-banner')).toHaveCount(0);
});
