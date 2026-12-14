import { expect, test } from '@playwright/test';
import { dumpDb } from './helpers';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64',
);

test('da telefono: condividi il backup e importalo da «Trasferisci i dati», foto incluse', async ({
  page,
}) => {
  // Web Share API with files, as on iPhone and Android: the shared file is kept for the test.
  await page.addInitScript(() => {
    const w = window as unknown as { __shared?: { name: string; type: string; text: string } };
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        const f = data.files![0]!;
        w.__shared = { name: f.name, type: f.type, text: await f.text() };
      },
    });
  });

  await page.goto('/#/box/JE5H');
  await page.getByRole('button', { name: 'Aumenta Jeans' }).click();
  await expect(page.getByTestId('quantity')).toHaveText('×6');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'f.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('img', { name: 'Contenuto della box Jeans 1' })).toBeVisible();
  // Settings round-trip is covered by backup.spec.ts; here they may not be stored yet.
  const data = async () => {
    const dump = (await dumpDb(page)) as Record<string, unknown>;
    delete dump.settings;
    return dump;
  };
  const before = await data();

  await page.goto('/#/impostazioni');
  await expect(page.getByTestId('last-backup')).toContainText('mai');
  await page.getByRole('button', { name: 'Esporta backup' }).click();
  await expect(page.getByText(/Backup condiviso/)).toBeVisible();
  await expect(page.getByTestId('last-backup')).toContainText('oggi');
  const shared = await page.evaluate(
    () =>
      (window as unknown as { __shared: { name: string; type: string; text: string } }).__shared,
  );
  expect(shared.name).toMatch(/^armadio-backup-\d{4}-\d{2}-\d{2}\.json$/);
  expect(shared.type).toBe('application/json');

  // A new address starts empty-ish: here, the sample data.
  await page.getByRole('button', { name: 'Ripristina dati di esempio' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ripristina' }).click();
  await expect(page.getByText('Dati di esempio ripristinati.')).toBeVisible();

  await page.getByRole('link', { name: 'Trasferisci i dati' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Trasferisci i dati' })).toBeVisible();
  // As received through a chat app on iOS: no extension, generic type.
  await page.getByTestId('import-input').setInputFiles({
    name: 'armadio-backup',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(shared.text),
  });
  await expect(page.getByTestId('import-preview')).toContainText('1 foto');
  await expect(page.getByRole('radio', { name: /Sostituisci/ })).toBeChecked();
  await page.getByTestId('import-preview').getByRole('button', { name: 'Importa' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sostituisci' }).click();
  await expect(page.getByText('Backup importato.')).toBeVisible();

  expect(await data()).toEqual(before);
  await page.goto('/#/box/JE5H');
  await expect(page.getByRole('img', { name: 'Contenuto della box Jeans 1' })).toBeVisible();
});

test('il selettore file accetta i JSON (su iPhone qualunque file)', async ({ page }, info) => {
  await page.goto('/#/impostazioni');
  const accept = await page.getByTestId('import-input').getAttribute('accept');
  expect(accept).toBe(info.project.name === 'iphone' ? null : 'application/json,.json');
});
