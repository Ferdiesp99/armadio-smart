import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { getSettings, saveSettings } from '../../db/settings';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
  await saveSettings(db, { qrBaseUrl: '' });
});

describe('Indirizzo pubblico per le etichette', () => {
  it('validates, saves and resets the public address', async () => {
    const user = userEvent.setup();
    renderApp('/impostazioni');
    const input = await screen.findByLabelText('Indirizzo pubblico per le etichette');
    expect(input).toHaveAttribute('placeholder', 'https://armadio-smart.pages.dev/');
    await user.type(input, 'nonvalido');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Indirizzo non valido');

    await user.clear(input);
    await user.type(input, 'https://armadio.example.it/?utm=1');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    await waitFor(async () =>
      expect((await getSettings(db)).qrBaseUrl).toBe('https://armadio.example.it/'),
    );

    const again = await screen.findByLabelText('Indirizzo pubblico per le etichette');
    await user.clear(again);
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    await waitFor(async () => expect((await getSettings(db)).qrBaseUrl).toBe(''));
  });

  it('the box detail shows a QR with the public address', async () => {
    const user = userEvent.setup();
    renderApp('/box/JE5H');
    await user.click(await screen.findByText('QR della box'));
    expect(screen.getByRole('img', { name: 'QR della box D1·1' })).toHaveAttribute(
      'data-qr-text',
      'https://armadio-smart.pages.dev/#/box/JE5H',
    );
  });
});

describe('shortcut aliases', () => {
  it('#/scan and #/search open Scansiona and Cerca', async () => {
    const { router } = renderApp('/scan');
    expect(await screen.findByRole('heading', { name: 'Scansiona' })).toBeInTheDocument();
    await router.navigate('/search');
    expect(await screen.findByRole('heading', { name: 'Cerca' })).toBeInTheDocument();
  });
});
