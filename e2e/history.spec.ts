import { expect, test } from '@playwright/test';

test('ricerca «felpa nera oversize»: nella box, poi fuori da oggi', async ({ page }) => {
  await page.goto('/#/box/UF3P');
  await page.getByLabel('Aggiungi un capo').fill('felpa nera oversize Nike');
  await page.getByLabel('Aggiungi un capo').press('Enter');
  await expect(page.getByText('Aggiunto: Felpa nera oversize Nike')).toBeVisible();

  await page.goto('/#/cerca?q=felpa%20nera%20oversize');
  const first = page.getByTestId('search-result').first();
  await expect(first).toContainText('Felpa nera oversize Nike');
  await expect(first.getByTestId('search-where')).toContainText(/box da spostare/);

  await page.goto('/#/capi?q=felpa%20nera%20oversize');
  await expect(page.getByTestId('inventory-row')).toHaveCount(1);
  await page.getByTestId('inventory-row').click();
  await page.getByRole('button', { name: 'Preleva' }).click();
  await expect(page.getByTestId('garment-location')).toContainText('Fuori da oggi');

  await page.goto('/#/cerca?q=felpa%20nera%20oversize');
  await expect(page.getByTestId('search-result').first()).toContainText(
    'È fuori da oggi · di solito in',
  );

  await page.goto('/#/box/UF3P');
  await expect(page.getByTestId('box-activity')).toHaveText('Ultimi 30 giorni: 1 prelievo');
  await page.goto('/#/statistiche');
  await expect(page.getByTestId('most-used')).toContainText('Felpa nera oversize Nike: 1 prelievo');
  await expect(page.getByTestId('busy-boxes')).toContainText('aperta 1 volta');
});
