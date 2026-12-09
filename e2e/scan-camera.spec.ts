import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { QR_VIDEO } from './global-setup';

// Fake camera that streams a real QR code: decoding runs for real in the browser.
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

test('la lettura di un QR valido apre subito la box', async ({ page }) => {
  await page.goto('/#/scansiona');
  await expect(page).toHaveURL(/#\/box\/JE5H$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'B2 · Jeans' })).toBeVisible();
});
