import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { saveSettings } from '../../db/settings';
import { renderApp } from '../../test/render';
import { LAYOUT_UPDATE_KEY } from '../../db/migrations';

beforeEach(async () => {
  await resetToSampleData(db);
  await saveSettings(db, { qrBaseUrl: '' });
});

describe('PrintPage', () => {
  it('renders one label with QR per selected box, 8 per sheet', async () => {
    const user = userEvent.setup();
    renderApp('/stampa');
    expect(await screen.findAllByTestId('label-qr')).toHaveLength(12);
    expect(screen.getAllByTestId('label-sheet')).toHaveLength(2);
    expect(screen.getByRole('article', { name: 'Etichetta D1·1 Jeans 1' })).toHaveTextContent(
      'Codice JE5H',
    );
    for (const name of [/A3·2 Neve/, /A3·1 Calcio/, /A3·0 Palestra/, /B1·1 Riserva/])
      await user.click(screen.getByRole('checkbox', { name }));
    expect(screen.getAllByTestId('label-qr')).toHaveLength(8);
    expect(screen.getAllByTestId('label-sheet')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Nessuna' }));
    expect(screen.queryAllByTestId('label-qr')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Stampa' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Tutte' }));
    expect(screen.getAllByTestId('label-qr')).toHaveLength(12);
  });

  it('encodes the public URL and warns when opened from a local address', async () => {
    renderApp('/stampa');
    const qr = (await screen.findAllByTestId('label-qr'))[0]!;
    expect(qr.getAttribute('data-qr-text')).toBe('https://armadio-smart.pages.dev/#/box/UI8W');
    expect(screen.getByRole('note')).toHaveTextContent(
      'Le etichette puntano a https://armadio-smart.pages.dev/',
    );
  });

  it('uses the address saved in the settings', async () => {
    await saveSettings(db, { qrBaseUrl: 'https://armadio.example.it/' });
    renderApp('/stampa');
    await waitFor(() =>
      expect(screen.getAllByTestId('label-qr')[0]!.getAttribute('data-qr-text')).toBe(
        'https://armadio.example.it/#/box/UI8W',
      ),
    );
  });

  it('shows the S/L model on every label', async () => {
    renderApp('/stampa');
    const label = await screen.findByRole('article', { name: 'Etichetta A2·0 Uscita · maglioni' });
    expect(within(label).getByTestId('label-model')).toHaveTextContent('L');
    expect(
      within(screen.getByRole('article', { name: 'Etichetta D1·0 Lavoro · maglie' })).getByTestId(
        'label-model',
      ),
    ).toHaveTextContent('S');
  });

  it('has no "changed labels" filter without an update', async () => {
    renderApp('/stampa?cambiate=1');
    expect(await screen.findAllByTestId('label-qr')).toHaveLength(12);
    expect(screen.queryByLabelText(/Solo etichette cambiate/)).not.toBeInTheDocument();
  });

  it('filters the labels changed by the update to the real wardrobe', async () => {
    const user = userEvent.setup();
    await db.meta.put({
      key: LAYOUT_UPDATE_KEY,
      value: {
        appliedAt: 0,
        seen: true,
        report: {
          wardrobeId: 'w',
          moved: [],
          created: [],
          outside: [],
          relabeled: ['JE5H', 'UI8W'],
        },
      },
    });
    const { router } = renderApp('/stampa?cambiate=1');
    const filter = await screen.findByRole('checkbox', {
      name: 'Solo etichette cambiate dopo l’aggiornamento (2)',
    });
    expect(filter).toBeChecked();
    await waitFor(() => expect(screen.getAllByTestId('label-qr')).toHaveLength(2));
    expect(screen.getByText('Box da stampare (2/2)')).toBeInTheDocument();
    await user.click(filter);
    expect(router.state.location.search).toBe('');
    await waitFor(() => expect(screen.getAllByTestId('label-qr')).toHaveLength(12));
    await user.click(filter);
    expect(router.state.location.search).toBe('?cambiate=1');
    await waitFor(() => expect(screen.getAllByTestId('label-qr')).toHaveLength(2));
  });
});
