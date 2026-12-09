import { expect, test } from '@playwright/test';

test('manifest e icone', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({
    name: 'Armadio Smart',
    theme_color: '#1e3a5f',
    display: 'standalone',
    lang: 'it',
  });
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
  await expect(page.getByTestId('box-tile')).toHaveCount(9);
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
  await expect(page.getByTestId('box-tile')).toHaveCount(9);
  await page.getByRole('navigation').getByRole('link', { name: 'Scansiona' }).click();
  await expect(page.getByLabel('Inserisci il codice a mano')).toBeVisible();
  await page.goto('/#/stampa');
  await expect(page.getByTestId('label-qr')).toHaveCount(9);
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
