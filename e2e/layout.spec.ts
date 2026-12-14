import { expect, test, type Page } from '@playwright/test';

const PAGES: [string, string][] = [
  ['/', 'Mappa'],
  ['/#/cerca?q=a', 'Cerca'],
  ['/#/scansiona', 'Scansiona'],
  ['/#/box', 'Box'],
  ['/#/capi', 'Capi'],
  ['/#/capi/JE5H-1-1', 'Jeans'],
  ['/#/capi/nuovo', 'Aggiungi capi'],
  ['/#/capi/completa', 'Da completare'],
  ['/#/capi/importa', 'Importa CSV'],
  ['/#/box/JE5H/preleva', 'Preleva da D1·1'],
  ['/#/box/JE5H/deposita', 'Deposita in D1·1'],
  ['/#/box/UI8W', 'A2·0 · Uscita · maglioni'],
  ['/#/impostazioni', 'Impostazioni'],
  ['/#/stampa', 'Stampa etichette'],
  ['/#/vani', 'Vani'],
  ['/#/statistiche', 'Statistiche'],
  ['/#/borsa?box=CA3M,UI8W', 'Prepara borsa'],
  ['/#/armadi', 'Armadi'],
  ['/#/trasferisci', 'Trasferisci i dati'],
  ['/#/3d', 'Vista 3D'],
];

/** Elements sticking out of the screen on the right, or a page wider than the screen. */
async function overflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out: string[] = [];
    if (document.documentElement.scrollWidth > width) {
      out.push(`pagina larga ${document.documentElement.scrollWidth}px su ${width}px`);
    }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      // The print preview is scaled inside a clipped container; the zoomed front view
      // scrolls inside its own box.
      if (
        el.closest('.label-preview') ||
        el.closest('.sr-only') ||
        el.closest('[data-testid="front-view-scroll"] > *') ||
        // Chip rows scroll sideways on purpose.
        el.closest('[data-scroll-x] > *')
      )
        continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > width + 1) {
        out.push(
          `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 40)} → ${Math.round(r.right)}px`,
        );
      }
    }
    return out.slice(0, 5);
  });
}

for (const [path, heading] of PAGES) {
  test(`nessun overflow orizzontale: ${heading}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(await overflow(page)).toEqual([]);
  });
}

test('nessun overflow orizzontale negli stati interattivi', async ({ page }) => {
  await page.goto('/');
  // Zoomed in, the front view scrolls inside its own box.
  await page.getByRole('button', { name: 'Ingrandisci la vista' }).click();
  await page.getByRole('button', { name: 'Ingrandisci la vista' }).click();
  expect(await overflow(page)).toEqual([]);
  await page.getByRole('button', { name: 'Sposta Neve' }).click();
  expect(await overflow(page)).toEqual([]);
  await page.getByRole('button', { name: /Scambia con A3·0 Palestra/ }).click();
  expect(await overflow(page)).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Scambia' }).click();
  await expect(page.getByTestId('undo-toast')).toBeVisible();
  expect(await overflow(page)).toEqual([]);
  await page.goto('/#/box/JE5H');
  await page.getByText('QR della box').click();
  expect(await overflow(page)).toEqual([]);
});

test('la ricerca resta visibile scorrendo i risultati', async ({ page }) => {
  await page.goto('/#/cerca?q=a');
  await expect(page.getByText(/\d+ risultati/)).toBeVisible();
  await page.mouse.wheel(0, 3000);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const box = await page.getByRole('searchbox').boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeLessThan(100);
});

test('la barra in basso rispetta la safe area e i target sono da 48 px', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByTestId('bottom-nav');
  expect(await nav.evaluate((el) => getComputedStyle(el).paddingBottom)).toBeDefined();
  expect(await nav.getAttribute('class')).toContain('safe-area-inset-bottom');
  for (const link of await nav.getByRole('link').all()) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  }
});

test('niente pull-to-refresh su mappa e scanner', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Mappa' })).toBeVisible();
  const overscroll = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
  expect(await overscroll()).toBe('none');
  await page.goto('/#/impostazioni');
  await expect(page.getByRole('heading', { level: 1, name: 'Impostazioni' })).toBeVisible();
  expect(await overscroll()).toBe('auto');
});
