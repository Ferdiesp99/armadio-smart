import { expect, test } from '@playwright/test';

test('pagina stampa → 12 QR', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: 'Box' }).click();
  await page.getByRole('link', { name: 'Stampa etichette' }).click();
  await expect(page.getByTestId('label-qr')).toHaveCount(12);
  await expect(page.getByTestId('label-sheet')).toHaveCount(2);
});

test('in stampa le etichette misurano 9 × 6 cm e l’interfaccia è nascosta', async ({ page }) => {
  await page.goto('/#/stampa');
  await expect(page.getByTestId('label-qr')).toHaveCount(12);
  await page.emulateMedia({ media: 'print' });
  const label = page.getByRole('article', { name: 'Etichetta A3·0 Palestra' });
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

test('il codice di ogni etichetta entra per intero accanto al QR', async ({ page }) => {
  await page.goto('/#/stampa');
  await expect(page.getByRole('article').first()).toBeVisible();
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.print-label')].flatMap((label) => {
      const text = label.lastElementChild as HTMLElement;
      const code = text.firstElementChild as HTMLElement;
      return code.scrollWidth > text.clientWidth ? [code.textContent] : [];
    }),
  );
  expect(clipped).toEqual([]);
});
