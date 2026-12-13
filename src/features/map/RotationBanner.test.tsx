import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { saveSettings } from '../../db/settings';
import { DEFAULT_SETTINGS } from '../../lib/settings';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 9, 10) });
  sessionStorage.clear();
  await resetToSampleData(db);
  await saveSettings(db, DEFAULT_SETTINGS);
  // Winter boxes swapped: «Uscita · maglioni» at the back, a weekly L box in D2.
  await db.boxes.update('UI8W', { slot: { row: 1, col: 0 } });
  await db.boxes.update('UF3P', { slot: { row: 0, col: 0 } });
  await db.boxes.update('LB6R', { frequency: 'weekly' });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('RotationBanner', () => {
  it('suggests the winter rotation and applies the swap after confirmation', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const banner = await screen.findByTestId('rotation-banner');
    expect(banner).toHaveTextContent('Inverno: porta «Uscita · maglioni» più avanti');
    await user.click(within(banner).getByRole('button', { name: 'Applica' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Scambia' }));
    await waitFor(async () =>
      expect(await db.boxes.get('UI8W')).toMatchObject({
        compartmentId: 'D2',
        slot: { row: 0, col: 0 },
      }),
    );
    expect(await db.boxes.get('LB6R')).toMatchObject({
      compartmentId: 'A2',
      slot: { row: 1, col: 0 },
    });
    await waitFor(() => expect(screen.queryByTestId('rotation-banner')).not.toBeInTheDocument());
    expect(screen.getByText(/Fatto: scambio con «Lavoro · pantaloni»/)).toBeInTheDocument();
  });

  it('"Non ora" hides the suggestion for this session', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Non ora' }));
    expect(screen.queryByTestId('rotation-banner')).not.toBeInTheDocument();
    unmount();
    renderApp('/');
    await screen.findAllByTestId('box-tile');
    expect(screen.queryByTestId('rotation-banner')).not.toBeInTheDocument();
  });

  it('season months are configurable and drive the suggestions', async () => {
    const user = userEvent.setup();
    renderApp('/impostazioni');
    const dic = await screen.findByRole('button', { name: 'Inverno: dic' });
    expect(dic).toHaveAttribute('aria-pressed', 'true');
    await user.click(dic);
    await waitFor(async () =>
      expect((await db.meta.get('settings'))?.value).toMatchObject({ winterMonths: [1, 2, 3, 11] }),
    );
    // December moved to summer: it is now removed from winter automatically.
    await user.click(screen.getByRole('button', { name: 'Estate: dic' }));
    await user.click(screen.getByRole('button', { name: 'Inverno: dic' }));
    await waitFor(async () =>
      expect((await db.meta.get('settings'))?.value).toMatchObject({
        winterMonths: [1, 2, 3, 11, 12],
        summerMonths: [5, 6, 7, 8, 9],
      }),
    );
  });
});
