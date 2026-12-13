import { expect, test } from '@playwright/test';

test('vista 3D: tocca una box e si apre il suo dettaglio', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('link', { name: 'Vista 3D' }).click();
  const canvas = page.getByTestId('view3d-canvas');
  await expect(canvas).toBeVisible();

  for (const name of ['Tasche', 'Zone di comodità', 'Persona (173 cm)']) {
    const button = page.getByRole('button', { name });
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }

  // Wait until the doors have opened and the projected position is stable.
  await expect(canvas).toHaveAttribute('data-box-centers', /LA4X/);
  await page.waitForTimeout(800);
  const centers = JSON.parse((await canvas.getAttribute('data-box-centers'))!) as Record<
    string,
    [number, number]
  >;
  const [x, y] = centers.LA4X!;
  // Zones, pockets and the person are see-through for taps.
  await canvas.tap({ position: { x, y } });
  await expect(page).toHaveURL(/#\/box\/LA4X$/);
  await expect(page.getByRole('heading', { name: 'D1·0 · Lavoro · maglie' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('vista 3D: con le ante chiuse un tocco non apre nulla', async ({ page }) => {
  await page.goto('/#/3d');
  const canvas = page.getByTestId('view3d-canvas');
  await expect(canvas).toHaveAttribute('data-box-centers', /LA4X/);
  await page.getByRole('button', { name: 'Ante aperte' }).click();
  await page.waitForTimeout(1200);
  const centers = JSON.parse((await canvas.getAttribute('data-box-centers'))!) as Record<
    string,
    [number, number]
  >;
  await canvas.tap({ position: { x: centers.LA4X![0], y: centers.LA4X![1] } });
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/#\/3d$/);
});
