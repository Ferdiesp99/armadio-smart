import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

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

async function open(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
}

for (const [path, heading] of PAGES) {
  test(`accessibilità (axe, WCAG 2.1 AA): ${heading}`, async ({ page }) => {
    await open(page, path, heading);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const summary = results.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
    );
    expect(summary).toEqual([]);
  });

  test(`target touch ≥ 48 px: ${heading}`, async ({ page }) => {
    await open(page, path, heading);
    const small = await page.evaluate(() => {
      const els = Array.from(
        document.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, [role="button"]',
        ),
      );
      return els
        .filter((el) => {
          if (el.closest('.print-label')) return false;
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return false;
          // Visually hidden file inputs are operated through their (sized) label.
          if (
            el instanceof HTMLInputElement &&
            (el.type === 'file' || el.classList.contains('sr-only'))
          )
            return false;
          // Checkboxes and radios are wrapped in a label that is the real target.
          if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
            const label = el.closest('label');
            return !label || label.getBoundingClientRect().height < 48;
          }
          const r = el.getBoundingClientRect();
          return (
            r.width > 0 &&
            (r.height < 48 || r.width < 44) &&
            !(el.tagName === 'A' && r.width >= 48 && r.height >= 24 && el.closest('p, li span'))
          );
        })
        .map((el) => {
          const r = el.getBoundingClientRect();
          return `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`;
        });
    });
    expect(small).toEqual([]);
  });
}

test('accessibilità degli stati interattivi: spostamento, dialogo, moduli', async ({ page }) => {
  const check = async () => {
    const r = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    ).toEqual([]);
  };
  await page.clock.setFixedTime(new Date(2026, 6, 15, 10));
  await page.goto('/');
  await expect(page.getByTestId('rotation-banner')).toBeVisible();
  await check();
  await page.getByRole('button', { name: 'Sposta Neve' }).click();
  await check();
  await page.getByRole('button', { name: /Scambia con A3·0 Palestra/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check();
  await page.goto('/#/box/JE5H');
  await page.getByRole('button', { name: 'Modifica box' }).click();
  await check();
  await page.goto('/#/vani');
  await page.getByRole('button', { name: 'Aggiungi vano' }).click();
  await check();
});

test('accessibilità del toast «Annulla»', async ({ page }) => {
  await open(page, '/#/box/CA3M', 'A3·1 · Calcio');
  await page
    .getByRole('button', { name: /^Aumenta / })
    .first()
    .click();
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toBeVisible();
  const r = await new AxeBuilder({ page })
    .include('[data-testid="undo-toast"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
  const box = await toast.getByRole('button', { name: 'Annulla' }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(48);
});
