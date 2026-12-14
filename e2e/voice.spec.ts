import { expect, test } from '@playwright/test';

test('dettatura vocale aggiunge un capo (API simulata)', async ({ page }) => {
  await page.addInitScript(() => {
    class FakeRecognition {
      lang = '';
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        (window as unknown as { __lang: string }).__lang = this.lang;
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: 'due cinture' }]] });
          this.onend?.();
        }, 50);
      }
      abort() {
        this.onend?.();
      }
    }
    // Chromium also exposes the unprefixed API: replace both.
    for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) {
      Object.defineProperty(window, name, { value: FakeRecognition, configurable: true });
    }
  });
  await page.goto('/#/box/RI4Z');
  await page.getByRole('button', { name: 'Detta un capo' }).click();
  await expect(page.getByText('Aggiunti 2 × Accessorio')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __lang: string }).__lang)).toBe('it-IT');
});

test('senza Web Speech API il microfono non compare', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w.webkitSpeechRecognition;
    delete w.SpeechRecognition;
  });
  await page.goto('/#/box/RI4Z');
  await expect(page.getByLabel('Aggiungi un capo')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Detta un capo' })).toHaveCount(0);
});
