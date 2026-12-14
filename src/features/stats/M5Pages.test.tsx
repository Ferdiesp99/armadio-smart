import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { depositGarments, withdrawGarments } from '../../db/moves';
import { DAY_MS } from '../../lib/time';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

describe('storico e statistiche', () => {
  it('box history: last 30 days and the latest movements', async () => {
    renderApp('/box/JE5H');
    expect(await screen.findByTestId('box-activity')).toHaveTextContent(
      'Ultimi 30 giorni: nessun prelievo',
    );
    await withdrawGarments(db, ['JE5H-1-1', 'JE5H-1-2']);
    await depositGarments(db, ['JE5H-1-1'], 'JE5H');
    expect(await screen.findByText('Ultimi 30 giorni: 2 prelievi')).toBeInTheDocument();
    const list = screen.getByTestId('box-history-list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(list).toHaveTextContent('Depositato in D1·1 Jeans 1');
    expect(list).toHaveTextContent('Prelevato da D1·1 Jeans 1');
  });

  it('stats: most used, never used, distribution, most opened boxes', async () => {
    const old = Date.now() - 200 * DAY_MS;
    await db.garments.toCollection().modify({ createdAt: old });
    await withdrawGarments(db, ['CA3M-1-1', 'CA3M-1-2']);
    await depositGarments(db, ['CA3M-1-1'], 'CA3M');
    renderApp('/statistiche');
    const used = await screen.findByTestId('most-used');
    expect(used).toHaveTextContent('Maglia calcio ×15: 2 prelievi');
    expect(screen.getByTestId('never-used')).toHaveTextContent('Jeans ×10');
    expect(screen.getByTestId('never-used')).toHaveTextContent('Maglia calcio ×13');
    expect(screen.getByRole('heading', { name: 'Per tipo' }).parentElement).toHaveTextContent(
      'T-shirt20',
    );
    const busy = screen.getByTestId('busy-boxes');
    expect(busy).toHaveTextContent(/A3·1 Calcio: aperta 2 volte · zona gialla/);
    expect(busy).toHaveTextContent('Valuta di spostarla in un posto più comodo.');
  });

  it('global search finds a garment out: "è fuori da oggi"', async () => {
    await withdrawGarments(db, ['JE5H-1-1']);
    renderApp('/cerca?q=jeans');
    const rows = await screen.findAllByTestId('search-result');
    const out = rows.find((r) => r.textContent?.includes('È fuori da oggi'));
    expect(out).toHaveTextContent('È fuori da oggi · di solito in D1·1 Jeans 1');
    expect(within(out!).getByRole('link')).toHaveAttribute('href', '/capi/JE5H-1-1');
  });
});
