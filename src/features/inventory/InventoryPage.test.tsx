import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

describe('InventoryPage', () => {
  it('summarises the wardrobe and filters with chips and search', async () => {
    const user = userEvent.setup();
    const total = await db.garments.count();
    renderApp('/capi');
    expect(await screen.findByTestId('inventory-summary')).toHaveTextContent(
      `${total} capi · ${total} nelle box`,
    );
    const types = screen.getByRole('group', { name: 'Tipo' });
    const jeans = await db.garments.where('typeId').equals('jeans').count();
    await user.click(
      within(types).getByRole('button', { name: new RegExp(`^Jeans:\\s?${jeans}$`) }),
    );
    expect(await screen.findByText(`${jeans} capi trovati`)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Azzera filtri' }));
    await user.type(screen.getByLabelText('Cerca tra i capi'), 'pantalone lavoro');
    await waitFor(() =>
      expect(screen.getAllByTestId('inventory-row')[0]).toHaveTextContent('Pantalone'),
    );
    expect(screen.getAllByTestId('inventory-row')).toHaveLength(1);
  });

  it('shows the "da completare" filter', async () => {
    const user = userEvent.setup();
    renderApp('/capi');
    const pos = await screen.findByRole('group', { name: 'Posizione' });
    const chip = within(pos).getByRole('button', { name: /^Da completare:\s?\d+$/ });
    await user.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    for (const row of screen.getAllByTestId('inventory-row')) {
      expect(row).toHaveTextContent('da completare');
    }
  });
});

describe('GarmentPage', () => {
  it('withdraws a garment, undoes it and shows the history', async () => {
    const user = userEvent.setup();
    renderApp('/capi/JE5H-1-1');
    expect(await screen.findByRole('heading', { level: 1, name: /Jeans/ })).toBeInTheDocument();
    expect(screen.getByTestId('garment-location')).toHaveTextContent('D1');
    expect(screen.getByText('Nessun movimento.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Preleva' }));
    await waitFor(async () =>
      expect((await db.garments.get('JE5H-1-1'))?.location.kind).toBe('out'),
    );
    expect(await screen.findByTestId('garment-location')).toHaveTextContent('Fuori da oggi');
    expect(screen.getByTestId('garment-history')).toHaveTextContent('Prelevato da');

    await user.click(screen.getByRole('button', { name: 'Annulla' }));
    await waitFor(async () =>
      expect((await db.garments.get('JE5H-1-1'))?.location).toEqual({
        kind: 'box',
        boxId: 'JE5H',
      }),
    );
    expect(await db.garmentMoves.count()).toBe(0);

    // Out of the box, the main action becomes "Deposita" into the home box.
    await user.click(screen.getByRole('button', { name: 'Da lavare' }));
    await waitFor(() =>
      expect(screen.getByTestId('garment-location')).toHaveTextContent('Da lavare'),
    );
    await user.click(await screen.findByRole('button', { name: 'Deposita' }));
    await waitFor(async () =>
      expect((await db.garments.get('JE5H-1-1'))?.location).toEqual({
        kind: 'box',
        boxId: 'JE5H',
      }),
    );
  });

  it('picking a colour completes all identical garments', async () => {
    const user = userEvent.setup();
    const ids = (await db.garments.where('location.boxId').equals('LB6R').toArray()).map(
      (g) => g.id,
    );
    renderApp(`/capi/${ids[0]}`);
    expect(await screen.findByTestId('garment-location')).toHaveTextContent('da completare');
    expect(screen.getByRole('button', { name: `Tutti i ${ids.length} uguali` })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const colors = screen.getByRole('group', { name: 'Colore' });
    await user.click(within(colors).getByRole('button', { name: 'Blu' }));
    await waitFor(async () => {
      const after = await db.garments.bulkGet(ids);
      expect(after.every((g) => g?.colorId === 'blu' && !g.incomplete)).toBe(true);
    });
  });

  it('deletes after confirmation', async () => {
    const user = userEvent.setup();
    renderApp('/capi/JE5H-1-1');
    await user.click(await screen.findByRole('button', { name: 'Elimina' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Elimina' }));
    await waitFor(async () => expect(await db.garments.get('JE5H-1-1')).toBeUndefined());
    expect(await screen.findByRole('heading', { level: 1, name: 'Capi' })).toBeInTheDocument();
  });

  it('says when the garment does not exist', async () => {
    renderApp('/capi/nope');
    expect(await screen.findByRole('heading', { name: 'Capo non trovato' })).toBeInTheDocument();
  });
});
