import { expect, test } from '@playwright/test';

test('pagina stampa → 9 QR', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: 'Box' }).click();
  await page.getByRole('link', { name: 'Stampa etichette' }).click();
  await expect(page.getByTestId('label-qr')).toHaveCount(9);
  await expect(page.getByTestId('label-sheet')).toHaveCount(2);
});

test('in stampa le etichette misurano 9 × 6 cm e l’interfaccia è nascosta', async ({ page }) => {
  await page.goto('/#/stampa');
  await expect(page.getByTestId('label-qr')).toHaveCount(9);
  await page.emulateMedia({ media: 'print' });
  const label = page.getByRole('article', { name: 'Etichetta A1 Palestra' });
  const box = await label.boundingBox();
  const mm = 96 / 25.4;
  expect(Math.round(box!.width / mm)).toBe(90);
  expect(Math.round(box!.height / mm)).toBe(60);
  const qr = await label.getByTestId('label-qr').boundingBox();
  expect(qr!.width / mm).toBeGreaterThanOrEqual(30);
  await expect(page.getByRole('navigation', { name: 'Navigazione principale' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Stampa' })).toBeHidden();
  const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true });
  expect(pdf.byteLength).toBeGreaterThan(1000);
});
