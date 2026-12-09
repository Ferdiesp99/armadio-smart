import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { saveSettings } from '../../db/settings';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
  await saveSettings(db, { qrBaseUrl: '' });
});

describe('PrintPage', () => {
  it('renders one label with QR per selected box, 8 per sheet', async () => {
    const user = userEvent.setup();
    renderApp('/stampa');
    expect(await screen.findAllByTestId('label-qr')).toHaveLength(9);
    expect(screen.getAllByTestId('label-sheet')).toHaveLength(2);
    expect(screen.getByRole('article', { name: 'Etichetta B2 Jeans' })).toHaveTextContent(
      'Codice JE5H',
    );
    await user.click(screen.getByRole('checkbox', { name: /A3 Neve/ }));
    expect(screen.getAllByTestId('label-qr')).toHaveLength(8);
    expect(screen.getAllByTestId('label-sheet')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Nessuna' }));
    expect(screen.queryAllByTestId('label-qr')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Stampa' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Tutte' }));
    expect(screen.getAllByTestId('label-qr')).toHaveLength(9);
  });

  it('encodes the public URL and warns when opened from a local address', async () => {
    renderApp('/stampa');
    const qr = (await screen.findAllByTestId('label-qr'))[0]!;
    expect(qr.getAttribute('data-qr-text')).toBe('https://armadio-smart.pages.dev/#/box/PA7K');
    expect(screen.getByRole('note')).toHaveTextContent(
      'Le etichette puntano a https://armadio-smart.pages.dev/',
    );
  });

  it('uses the address saved in the settings', async () => {
    await saveSettings(db, { qrBaseUrl: 'https://armadio.example.it/' });
    renderApp('/stampa');
    await waitFor(() =>
      expect(screen.getAllByTestId('label-qr')[0]!.getAttribute('data-qr-text')).toBe(
        'https://armadio.example.it/#/box/PA7K',
      ),
    );
  });
});
