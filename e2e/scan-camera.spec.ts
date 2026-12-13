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

test('la lettura di un QR valido apre subito la box, con una breve vibrazione', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __vibrations: unknown[] };
    w.__vibrations = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (p: unknown) => {
        w.__vibrations.push(p);
        return true;
      },
    });
  });
  await page.goto('/#/scansiona');
  await expect(page).toHaveURL(/#\/box\/JE5H$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'D1·1 · Jeans 1' })).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { __vibrations: unknown[] }).__vibrations),
  ).toEqual([50]);
});
