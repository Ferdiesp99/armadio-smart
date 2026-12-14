import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ colorScheme: 'dark' });

const PAGES: [string, string][] = [
  ['/', 'Mappa'],
  ['/#/cerca?q=maglie', 'Cerca'],
  ['/#/scansiona', 'Scansiona'],
  ['/#/box', 'Box'],
  ['/#/capi', 'Capi'],
  ['/#/capi/JE5H-1-1', 'Jeans'],
  ['/#/capi/nuovo', 'Aggiungi capi'],
  ['/#/capi/completa', 'Da completare'],
  ['/#/capi/importa', 'Importa CSV'],
  ['/#/box/JE5H/preleva', 'Preleva da D1·1'],
  ['/#/box/JE5H/deposita', 'Deposita in D1·1'],
  ['/#/box/JE5H', 'D1·1 · Jeans 1'],
  ['/#/impostazioni', 'Impostazioni'],
  ['/#/stampa', 'Stampa etichette'],
  ['/#/vani', 'Vani'],
  ['/#/statistiche', 'Statistiche'],
  ['/#/borsa?box=CA3M,UI8W', 'Prepara borsa'],
  ['/#/armadi', 'Armadi'],
  ['/#/trasferisci', 'Trasferisci i dati'],
  ['/#/3d', 'Vista 3D'],
];

async function axe(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test('il tema segue il sistema: sfondo scuro, testo chiaro', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Mappa' })).toBeVisible();
  const [bg, fg] = await page.evaluate(() => {
    const s = getComputedStyle(document.body);
    return [s.backgroundColor, s.color];
  });
  const lum = (c: string) => {
    const n = c
      .match(/[\d.]+/g)!
      .slice(0, 3)
      .map(Number);
    // oklch() or rgb(): only the lightness/brightness order matters here.
    return c.startsWith('oklch') ? n[0]! : (n[0]! + n[1]! + n[2]!) / 765;
  };
  expect(lum(bg)).toBeLessThan(0.3);
  expect(lum(fg)).toBeGreaterThan(0.8);
});

for (const [path, heading] of PAGES) {
  test(`tema scuro accessibile (axe): ${heading}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}

test('tema scuro accessibile: spostamento, dialogo e toast', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sposta Neve' }).click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /Scambia con A3·0 Palestra/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Scambia' }).click();
  await expect(page.getByTestId('undo-toast')).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test('in stampa le etichette restano chiare anche col tema scuro', async ({ page }) => {
  await page.goto('/#/stampa');
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toMatch(/rgb\(255, 255, 255\)|oklch\(1 0 0\)|#fff/);
});
