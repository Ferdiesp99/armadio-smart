import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { renderApp } from '../../test/render';

type OnText = (text: string) => void;
const scanner = vi.hoisted(() => ({
  onText: null as null | ((t: string) => void),
  impl: null as null | (() => Promise<unknown>),
}));

vi.mock('./camera', () => ({
  startQrScanner: (_video: HTMLVideoElement, onText: OnText) => {
    scanner.onText = onText;
    return scanner.impl ? scanner.impl() : Promise.resolve({ stop: () => {} });
  },
}));

beforeEach(async () => {
  scanner.onText = null;
  scanner.impl = null;
  await resetToSampleData(db);
});

describe('ScanPage', () => {
  it('opens the box as soon as a valid QR is read', async () => {
    const { router } = renderApp('/scansiona');
    await waitFor(() => expect(scanner.onText).not.toBeNull());
    await screen.findByText(/Inquadra il QR/);
    await waitFor(async () => expect(await db.boxes.count()).toBe(12));
    // Let the live query deliver the boxes to the page.
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    act(() => scanner.onText?.('https://altro.host/#/box/JE5H'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/box/JE5H'));
  });

  it('reports unknown QR codes', async () => {
    renderApp('/scansiona');
    await waitFor(() => expect(scanner.onText).not.toBeNull());
    act(() => scanner.onText?.('https://example.com/qualcosa'));
    expect(await screen.findByText(/QR sconosciuto/)).toBeInTheDocument();
  });

  it('explains how to grant permission when denied, and can retry', async () => {
    const user = userEvent.setup();
    scanner.impl = () =>
      Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    renderApp('/scansiona');
    expect(await screen.findByText('Permesso fotocamera negato')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Impostazioni → Safari → Fotocamera');
    scanner.impl = null;
    await user.click(screen.getByRole('button', { name: 'Riprova' }));
    await waitFor(() =>
      expect(screen.queryByText('Permesso fotocamera negato')).not.toBeInTheDocument(),
    );
  });

  it('handles a device without camera', async () => {
    scanner.impl = () => Promise.reject(Object.assign(new Error('no'), { name: 'NotFoundError' }));
    renderApp('/scansiona');
    expect(await screen.findByText('Nessuna fotocamera trovata')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Riprova' })).not.toBeInTheDocument();
  });

  it('offers a torch when supported', async () => {
    const user = userEvent.setup();
    const setTorch = vi.fn(() => Promise.resolve());
    scanner.impl = () => Promise.resolve({ stop: () => {}, setTorch });
    renderApp('/scansiona');
    await user.click(await screen.findByRole('button', { name: 'Accendi torcia' }));
    expect(setTorch).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: 'Spegni torcia' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('manual fallback by label or id', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/scansiona');
    await user.type(screen.getByLabelText('Inserisci il codice a mano'), 'zz{Enter}');
    expect(await screen.findByText(/Nessuna box con codice o etichetta «zz»/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Inserisci il codice a mano'));
    await user.type(screen.getByLabelText('Inserisci il codice a mano'), 'a2 0{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/box/UI8W'));
  });
});

describe('ScanPage permissions and feedback', () => {
  it('a camera permission denied for good is explained without asking again', async () => {
    const started = vi.fn();
    scanner.impl = () => {
      started();
      return Promise.resolve({ stop: () => {} });
    };
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: async () => ({ state: 'denied' }) },
    });
    renderApp('/scansiona');
    expect(await screen.findByText('Permesso fotocamera negato')).toBeInTheDocument();
    expect(started).not.toHaveBeenCalled();
    Reflect.deleteProperty(navigator, 'permissions');
  });

  it('vibrates briefly when a box is recognised', async () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    renderApp('/scansiona');
    await waitFor(() => expect(scanner.onText).not.toBeNull());
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    act(() => scanner.onText?.('https://192.168.1.10:4173/#/box/JE5H'));
    await waitFor(() => expect(vibrate).toHaveBeenCalledWith(50));
    Reflect.deleteProperty(navigator, 'vibrate');
  });
});
