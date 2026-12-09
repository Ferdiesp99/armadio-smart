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
  it('undoes a burst of quantity changes back to the start', async () => {
    const user = userEvent.setup();
    renderApp('/box/CA3M');
    const item = (await db.items.where('boxId').equals('CA3M').first())!;
    const plus = await screen.findByRole('button', { name: `Aumenta ${item.name}` });
    await user.click(plus);
    await waitFor(async () =>
      expect((await db.items.get(item.id))!.quantity).toBe(item.quantity + 1),
    );
    await user.click(plus);
    expect(await toast()).toHaveTextContent(`${item.name}: ora ×${item.quantity + 2}`);
    await user.click(within(await toast()).getByRole('button', { name: 'Annulla' }));
    expect(await toast()).toHaveTextContent('Annullato.');
    expect((await db.items.get(item.id))!.quantity).toBe(item.quantity);
  });

  it('undoes a deleted item', async () => {
    const user = userEvent.setup();
    renderApp('/box/CA3M');
    const item = (await db.items.where('boxId').equals('CA3M').first())!;
    await user.click(await screen.findByRole('button', { name: `Modifica ${item.name}` }));
    await user.click(screen.getByRole('button', { name: 'Elimina capo' }));
    expect(await toast()).toHaveTextContent(`«${item.name}» eliminato.`);
    await user.click(within(await toast()).getByRole('button', { name: 'Annulla' }));
    await waitFor(async () => expect(await db.items.get(item.id)).toEqual(item));
    expect(
      await screen.findByRole('button', { name: `Modifica ${item.name}` }),
    ).toBeInTheDocument();
  });

  it('undoes a move from the map', async () => {
    const user = userEvent.setup();
    await db.boxes.update('RI4Z', { compartmentId: null, slotIndex: null });
    renderApp('/');
    const before = await db.boxes.get('JE5H');
    await user.click(await screen.findByRole('button', { name: 'Sposta Jeans' }));
    await user.click(screen.getByRole('button', { name: 'Sposta qui: Vano basso → fondo' }));
    expect(await toast()).toHaveTextContent('Jeans spostata in Vano basso → fondo.');
    await user.click(within(await toast()).getByRole('button', { name: 'Annulla' }));
    await waitFor(async () => expect(await db.boxes.get('JE5H')).toEqual(before));
  });

  it('explains when the undo is no longer possible', async () => {
    const user = userEvent.setup();
    renderApp('/box/CA3M');
    const item = (await db.items.where('boxId').equals('CA3M').first())!;
    await user.click(await screen.findByRole('button', { name: `Aumenta ${item.name}` }));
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
    const item = (await db.items.where('boxId').equals('CA3M').first())!;
    await user.click(await screen.findByRole('button', { name: `Aumenta ${item.name}` }));
    await toast();
    act(() => vi.advanceTimersByTime(UNDO_TIMEOUT_MS + 100));
    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
  });
});
