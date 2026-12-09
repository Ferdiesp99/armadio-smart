import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../db/schema';
import { resetToSampleData } from '../db/seed';
import { renderApp } from '../test/render';
import { INSTALL_DISMISSED_KEY } from './InstallBanner';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

beforeEach(async () => {
  localStorage.clear();
  await resetToSampleData(db);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('install banner', () => {
  it('on iPhone explains how to add the app to the home screen, and why', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE_UA);
    renderApp('/');
    const banner = await screen.findByTestId('install-banner');
    expect(banner).toHaveTextContent('Così i dati non vengono cancellati');
    expect(banner).toHaveTextContent('«Aggiungi alla schermata Home»');
  });

  it('"Non ora" hides it for 14 days', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE_UA);
    const user = userEvent.setup();
    renderApp('/');
    const banner = await screen.findByTestId('install-banner');
    await user.click(within(banner).getByRole('button', { name: 'Non ora' }));
    expect(screen.queryByTestId('install-banner')).not.toBeInTheDocument();
    expect(Number(localStorage.getItem(INSTALL_DISMISSED_KEY))).toBeGreaterThan(0);
  });

  it('on Android uses the native install prompt', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: 'Mappa' });
    expect(screen.queryByTestId('install-banner')).not.toBeInTheDocument();
    const prompt = vi.fn(async () => {});
    const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    act(() => {
      window.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
    const banner = await screen.findByTestId('install-banner');
    await user.click(within(banner).getByRole('button', { name: 'Installa' }));
    expect(prompt).toHaveBeenCalled();
    await act(async () => {});
    expect(screen.queryByTestId('install-banner')).not.toBeInTheDocument();
  });

  it('is never shown in the installed app', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE_UA);
    (navigator as Navigator & { standalone?: boolean }).standalone = true;
    renderApp('/');
    await screen.findByRole('heading', { name: 'Mappa' });
    expect(screen.queryByTestId('install-banner')).not.toBeInTheDocument();
    delete (navigator as Navigator & { standalone?: boolean }).standalone;
  });
});
