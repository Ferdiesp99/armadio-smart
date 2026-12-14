import { expect, test } from '@playwright/test';

test('aggiunta rapida: 5 × T-shirt nera regular Nike → ×5 nella box', async ({ page }) => {
  await page.goto('/#/box/RI4Z');
  await expect(page.getByText('La box è vuota.')).toBeVisible();
  await page.getByRole('link', { name: 'Aggiungi con le icone' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Aggiungi capi' })).toBeVisible();
  await page.getByRole('group', { name: 'Tipo' }).getByRole('button', { name: 'T-shirt' }).click();
  await page.getByRole('group', { name: 'Colore' }).getByRole('button', { name: 'Nero' }).click();
  await page
    .getByRole('group', { name: 'Vestibilità' })
    .getByRole('button', { name: 'Regular' })
    .click();
  await page.getByLabel('Marca').fill('Nike');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Uno in più' }).click();
  await expect(page.getByTestId('same-count')).toHaveText('5');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(page.getByTestId('undo-toast')).toContainText(
    'Aggiunti 5 × T-shirt nera regular Nike',
  );
  await expect(page.getByText('T-shirt nera regular Nike', { exact: true })).toBeVisible();
  await expect(page.getByTestId('quantity')).toHaveText('×5');
});

test('completamento guidato di 3 capi, uno alla volta', async ({ page }) => {
  await page.goto('/#/capi');
  await page.getByRole('link', { name: /^Completa \(\d+\)$/ }).click();
  const progress = page.getByTestId('complete-progress');
  await expect(progress).toHaveText(/^1 di \d+$/);
  const total = Number((await progress.textContent())?.split(' di ')[1]);
  const colors = ['Rosso', 'Verde', 'Giallo'];
  for (const [i, color] of colors.entries()) {
    await expect(progress).toHaveText(`${i + 1} di ${total}`);
    const same = page.getByRole('button', { name: /^Questi \d+ sono uguali$/ });
    if ((await same.count()) > 0) await same.click();
    await page
      .getByRole('group', { name: 'Colore' })
      .getByRole('button', { name: color, exact: true })
      .click();
    await page.getByRole('button', { name: 'Avanti' }).click();
  }
  await expect(progress).toHaveText(`4 di ${total}`);
  await page.getByRole('link', { name: 'Chiudi' }).click();
  await expect(page.getByRole('link', { name: `Completa (${total - 3})` })).toBeVisible();
});

test('import CSV: errore sulla riga giusta → correzione → importati', async ({ page }) => {
  await page.goto('/#/capi');
  await page.getByRole('link', { name: 'Importa CSV' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Importa CSV' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Scarica il modello' }).click();
  expect((await download).suggestedFilename()).toBe('modello-capi.csv');

  await page
    .getByText('Scegli il file CSV')
    .locator('input')
    .setInputFiles({
      name: 'capi.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'tipo,colore,colore2,vestibilita,marca,taglia,tag,box,quantita,note\n' +
          'Jeans,blu,,slim,Levi’s,32,,D1·1,2,\n' +
          'Felpa,verdone,,,,,,,1,\n',
      ),
    });
  await expect(page.getByTestId('csv-errors')).toContainText(
    'Riga 3: colore «verdone» sconosciuto',
  );
  await expect(
    page.getByRole('button', { name: 'Correggi gli errori per importare' }),
  ).toBeDisabled();

  const area = page.getByLabel(/Testo del CSV/);
  await area.fill((await area.inputValue()).replace('verdone', 'verde'));
  await expect(page.getByTestId('csv-errors')).toHaveCount(0);
  await expect(page.getByTestId('csv-preview')).toContainText('2 × Jeans blu slim Levi’s → D1·1');
  await page.getByRole('button', { name: 'Importa 3 capi' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Importati 3 capi.' }).first(),
  ).toBeVisible();
});
