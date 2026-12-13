import { expect, test } from '@playwright/test';

test('manifest e icone', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({
    name: 'Armadio Smart',
    theme_color: '#1e3a5f',
    display: 'standalone',
    lang: 'it',
    id: '/',
    start_url: '/',
    scope: '/',
    background_color: '#f8fafc',
  });
  expect(manifest.shortcuts.map((s: { name: string; url: string }) => [s.name, s.url])).toEqual([
    ['Scansiona', '/#/scan'],
    ['Cerca', '/#/search'],
  ]);
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose?.includes('maskable'))).toBe(
    true,
  );
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons as { src: string }[]) {
    const res = await request.get(`/${icon.src}`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  }
});

test('funziona offline dopo la prima visita', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByTestId('box-tile')).toHaveCount(12);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Ensure the service worker controls the page before going offline.
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('box-tile')).toHaveCount(12);
  await page.getByRole('navigation').getByRole('link', { name: 'Scansiona' }).click();
  await expect(page.getByLabel('Inserisci il codice a mano')).toBeVisible();
  await page.goto('/#/stampa');
  await expect(page.getByTestId('label-qr')).toHaveCount(12);
  await context.setOffline(false);
});

test('Chrome considera l’app installabile (nessun errore di installabilità)', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as {
    installabilityErrors: { errorId: string }[];
  };
  expect(installabilityErrors.map((e) => e.errorId)).toEqual([]);
});

test('meta tag e icona per iPhone', async ({ page, request }) => {
  await page.goto('/');
  const meta = (name: string) => page.locator(`meta[name="${name}"]`).getAttribute('content');
  expect(await meta('apple-mobile-web-app-capable')).toBe('yes');
  expect(await meta('apple-mobile-web-app-title')).toBe('Armadio');
  expect(await meta('apple-mobile-web-app-status-bar-style')).toBeTruthy();
  const href = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(href).toContain('180x180');
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
});

test('le scorciatoie aprono Scansiona e Cerca', async ({ page }) => {
  await page.goto('/#/scan');
  await expect(page.getByRole('heading', { level: 1, name: 'Scansiona' })).toBeVisible();
  await page.goto('/#/search');
  await expect(page.getByRole('heading', { level: 1, name: 'Cerca' })).toBeVisible();
});

test('banner di installazione su iPhone, chiudibile', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone', 'Le istruzioni sono per Safari su iPhone');
  await page.goto('/');
  const banner = page.getByTestId('install-banner');
  await expect(banner).toContainText('Così i dati non vengono cancellati');
  await banner.getByRole('button', { name: 'Non ora' }).click();
  await expect(banner).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Mappa' })).toBeVisible();
  await expect(banner).toHaveCount(0);
});

test('archiviazione persistente mostrata in Impostazioni', async ({ page }) => {
  await page.goto('/#/impostazioni');
  await expect(page.getByTestId('persistence')).toContainText(/Archiviazione persistente: (sì|no)/);
});
