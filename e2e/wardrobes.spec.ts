import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('più armadi: crea, aggiungi un vano, sposta una box e cambia armadio', async ({ page }) => {
  await page.goto('/#/impostazioni');
  await page.getByRole('link', { name: 'Gestisci gli armadi' }).click();
  await page.getByLabel('Nuovo armadio').fill('Ingresso');
  await page.getByRole('button', { name: 'Aggiungi' }).click();
  await expect(page.getByText('«Ingresso» creato e selezionato')).toBeVisible();
  const selector = page.getByLabel('Armadio', { exact: true });
  await expect(selector).toBeVisible();

  // The new wardrobe is empty: add a compartment.
  await page.goto('/');
  await expect(page.getByText('Questo armadio non ha ancora vani.')).toBeVisible();
  await page.getByRole('link', { name: 'Aggiungi i vani' }).click();
  await expect(page.getByText('Armadio: Ingresso')).toBeVisible();
  await page.getByRole('button', { name: 'Aggiungi vano' }).click();
  await page.getByLabel('Nome', { exact: true }).fill('Ripiano');
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByTestId('compartment-row')).toHaveCount(1);

  // Move "Riserva" from the bedroom wardrobe to the new one, through "outside".
  await page.goto('/');
  await selector.selectOption({ label: 'Armadio camera' });
  await page.getByRole('button', { name: 'Sposta Riserva' }).click();
  await page.getByRole('button', { name: /Sposta qui.*Fuori/ }).click();
  await selector.selectOption({ label: 'Ingresso' });
  await page.getByRole('button', { name: 'Sposta Riserva' }).click();
  await page.getByRole('button', { name: /Sposta qui.*Ripiano → davanti/ }).click();
  await expect(page.locator('[data-box-id="RI4Z"]')).toBeVisible();

  // Elsewhere positions name the wardrobe.
  await page.goto('/#/cerca?q=riserva');
  await expect(
    page.getByText(/Ingresso · Ripiano · .* · davanti · nessuna box da spostare/).first(),
  ).toBeVisible();

  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
});
