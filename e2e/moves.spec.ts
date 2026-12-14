import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { QR_VIDEO } from './global-setup';

// Fake camera streaming the QR of box JE5H (D1·1 · Jeans 1): decoding runs for real.
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${resolve(QR_VIDEO)}`,
    ],
  },
});

async function withdrawTwo(page: Page) {
  await page.getByRole('link', { name: 'Preleva' }).click();
  const row = page.getByTestId('select-group').first().getByRole('button').first();
  await row.click();
  await row.click();
  await expect(page.getByTestId('select-count').first()).toHaveText('2 di 5');
  await page.getByRole('button', { name: 'Conferma (2)' }).click();
  await expect(page.getByTestId('undo-toast')).toContainText('2 capi prelevati');
}

test('QR → Preleva 2 → Annulla → Preleva → «Fuori adesso» mostra 2 → Rimetti a posto', async ({
  page,
}) => {
  await page.goto('/#/scansiona');
  await expect(page).toHaveURL(/#\/box\/JE5H$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'D1·1 · Jeans 1' })).toBeVisible();

  await withdrawTwo(page);
  await expect(page.getByRole('heading', { level: 1, name: 'D1·1 · Jeans 1' })).toBeVisible();
  await expect(page.getByTestId('quantity')).toHaveText('×3');
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Annulla' }).click();
  await expect(page.getByTestId('quantity')).toHaveText('×5');

  await withdrawTwo(page);
  await page
    .getByRole('navigation', { name: 'Navigazione principale' })
    .getByRole('link', { name: 'Armadio' })
    .click();
  const card = page.getByTestId('out-now');
  await expect(card.getByTestId('out-now-summary')).toHaveText('2 fuori');
  await expect(card).toContainText('Jeans ×2');

  await card.getByRole('button', { name: 'Rimetti a posto' }).click();
  await expect(page.getByTestId('undo-toast')).toContainText(
    '2 capi rimessi a posto: D1·1: 2 capi',
  );
  await expect(card).toHaveCount(0);
});

test('deposito in un’altra box → avviso → «Deposita qui comunque»', async ({ page }) => {
  await page.goto('/#/box/JE5H');
  await withdrawTwo(page);
  await page.goto('/#/box/JE7Q');
  await page.getByRole('link', { name: 'Deposita' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Deposita in / })).toBeVisible();
  const other = page.getByTestId('select-group').filter({ hasText: 'di solito in Jeans 1' });
  await other.getByRole('button').first().click();
  await page.getByRole('button', { name: 'Conferma (1)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Di solito sta in un’altra box' });
  await expect(dialog).toContainText('Di solito sta in Jeans 1 (D1 · ');
  await dialog.getByRole('button', { name: 'Deposita qui comunque' }).click();
  await expect(page.getByTestId('undo-toast')).toContainText('1 capo depositato');
  await expect(page.getByTestId('quantity').first()).toHaveText('×6');
});
