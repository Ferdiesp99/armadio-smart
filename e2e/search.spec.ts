import { expect, test } from '@playwright/test';

test('ricerca "jeans" → Vano D1, zona verde, 1 box da spostare', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: 'Cerca' }).click();
  await page.getByLabel('Cerca un capo o una box').fill('jeans');
  const first = page.getByTestId('search-result').first();
  await expect(first).toContainText(
    'Vano D1 · 91–123 cm · zona verde · centro · 1 box da spostare',
  );
  await first.getByRole('link').first().click();
  await expect(page.locator('[data-box-id="JE5H"]')).toHaveClass(/ring-amber-500/);
});
