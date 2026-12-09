import { expect, test } from '@playwright/test';

test('banner stagionale in inverno: applica lo scambio con conferma', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 9, 10));
  await page.goto('/');
  const banner = page.getByTestId('rotation-banner');
  await expect(banner).toContainText('Inverno: porta «Uscita invernale» più avanti');
  await banner.getByRole('button', { name: 'Applica' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Scambia' }).click();
  await expect(page.locator('[data-position="VALTO:1"]')).toContainText('Uscita invernale');
  await expect(banner).toHaveCount(0);
});

test('in estate non ci sono suggerimenti con i dati di esempio', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 6, 15, 10));
  await page.goto('/');
  await expect(page.getByTestId('box-tile')).toHaveCount(9);
  await expect(page.getByTestId('rotation-banner')).toHaveCount(0);
});
