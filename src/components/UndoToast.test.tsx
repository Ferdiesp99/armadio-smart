import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../db/schema';
import { resetToSampleData } from '../db/seed';
import { renderApp } from '../test/render';
import { UNDO_TIMEOUT_MS } from './UndoToast';

beforeEach(async () => {
  await resetToSampleData(db);
});
afterEach(() => {
  vi.useRealTimers();
});

const toast = () => screen.findByTestId('undo-toast');

describe('undo toast', () => {
  const inCalcio = async () =>
    (await db.garments.where('location.boxId').equals('CA3M').toArray()).filter(
      (g) => g.typeId === 'maglia-calcio',
    );

  it('undoes a burst of "+" back to the start', async () => {
    const user = userEvent.setup();
    renderApp('/box/CA3M');
    const before = await inCalcio();
    const plus = await screen.findByRole('button', { name: 'Aumenta Maglia calcio' });
    await user.click(plus);
    await waitFor(async () => expect(await inCalcio()).toHaveLength(before.length + 1));
    await user.click(plus);
    expect(await toast()).toHaveTextContent(`Maglia calcio: ora ×${before.length + 2}`);
    await user.click(within(await toast()).getByRole('button', { name: 'Annulla' }));
    await waitFor(async () => expect(await toast()).toHaveTextContent('Annullato.'));
    expect(await inCalcio()).toEqual(before);
  });

  it('undoes a removed garment', async () => {
    const user = userEvent.setup();
    renderApp('/box/CA3M');
    const before = await inCalcio();
    await user.click(await screen.findByRole('button', { name: 'Diminuisci Maglia calcio' }));
    expect(await toast()).toHaveTextContent(`Maglia calcio: ora ×${before.length - 1}`);
    await user.click(within(await toast()).getByRole('button', { name: 'Annulla' }));
    await waitFor(async () => expect(await inCalcio()).toEqual(before));
  });

  it('undoes a move from the map', async () => {
    const user = userEvent.setup();
    await db.boxes.update('RI4Z', { compartmentId: null, slot: null });
    renderApp('/');
    const before = await db.boxes.get('PI2T');
    await user.click(await screen.findByRole('button', { name: 'Sposta Pigiami' }));
    await user.click(screen.getByRole('button', { name: 'Sposta qui: Vano B1 → fondo' }));
    expect(await toast()).toHaveTextContent('Pigiami spostata in Vano B1 → fondo.');
    await user.click(within(await toast()).getByRole('button', { name: 'Annulla' }));
    await waitFor(async () => expect(await db.boxes.get('PI2T')).toEqual(before));
  });

  it('explains when the undo is no longer possible', async () => {
    const user = userEvent.setup();
    renderApp('/box/CA3M');
    await user.click(await screen.findByRole('button', { name: 'Diminuisci Maglia calcio' }));
    await toast();
    await act(() => db.boxes.delete('CA3M'));
    await user.click(within(await toast()).getByRole('button', { name: 'Annulla' }));
    expect(await toast()).toHaveTextContent(
      'Non posso annullare: nel frattempo è cambiato qualcosa.',
    );
  });

  it('disappears after a few seconds', async () => {
    // Only the toast timers are faked: fake-indexeddb needs the real setImmediate.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp('/box/CA3M');
    await user.click(await screen.findByRole('button', { name: 'Aumenta Maglia calcio' }));
    await toast();
    act(() => vi.advanceTimersByTime(UNDO_TIMEOUT_MS + 100));
    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
  });
});
