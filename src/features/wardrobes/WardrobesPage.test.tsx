import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { addCompartment } from '../../db/actions';
import { createWardrobe, getWardrobeState } from '../../db/wardrobes';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
  await db.meta.delete('activeWardrobeId');
});

const SIZE = {
  heightFromFloorCm: [100, 130] as [number, number],
  innerSizeCm: { width: 38, height: 30, depth: 83 },
  openingWidthCm: 36,
  rows: 2,
  cols: 1,
  boxModel: null,
};

describe('multiple wardrobes', () => {
  it('with one wardrobe there is no selector', async () => {
    renderApp('/');
    await screen.findByRole('heading', { name: 'Mappa' });
    expect(screen.queryByLabelText('Armadio')).not.toBeInTheDocument();
  });

  it('adds a wardrobe from the Armadi page and shows the selector', async () => {
    const user = userEvent.setup();
    renderApp('/armadi');
    await user.type(await screen.findByLabelText('Nuovo armadio'), 'Ingresso');
    await user.click(screen.getByRole('button', { name: 'Aggiungi' }));
    expect(await screen.findByText(/«Ingresso» creato e selezionato/)).toBeInTheDocument();
    const select = await screen.findByLabelText('Armadio');
    expect(select).toHaveValue((await getWardrobeState(db)).active!.id);
    expect(screen.getAllByTestId('wardrobe-row')).toHaveLength(2);
  });

  it('the map shows only the selected wardrobe, plus the boxes outside', async () => {
    const user = userEvent.setup();
    const w = await createWardrobe(db, 'Ingresso');
    await addCompartment(db, w.id, { name: 'Ripiano alto', ...SIZE });
    await db.boxes.update('RI4Z', { compartmentId: null, slot: null });
    renderApp('/');
    expect(await screen.findByText('Ripiano alto')).toBeInTheDocument();
    expect(screen.queryByText('Vano A3')).not.toBeInTheDocument();
    expect(screen.getByText('Riserva casa')).toBeInTheDocument(); // outside: shared
    await user.selectOptions(screen.getByLabelText('Armadio'), 'Armadio camera');
    expect(await screen.findByText('Vano A3')).toBeInTheDocument();
    expect(screen.queryByText('Ripiano alto')).not.toBeInTheDocument();
  });

  it('a new wardrobe without compartments invites to add them', async () => {
    await createWardrobe(db, 'Cantina');
    renderApp('/');
    expect(await screen.findByText(/Questo armadio non ha ancora vani/)).toBeInTheDocument();
  });

  it('positions name the wardrobe when there is more than one', async () => {
    await createWardrobe(db, 'Ingresso');
    renderApp('/box/JE5H');
    expect(
      await screen.findByText(
        /Armadio camera · Vano D1 · 91–123 cm da terra · zona verde · centro/,
      ),
    ).toBeInTheDocument();
  });

  it('"Vedi sulla mappa" switches to the wardrobe of the box', async () => {
    const first = (await getWardrobeState(db)).active!;
    await createWardrobe(db, 'Ingresso');
    renderApp('/?evidenzia=JE5H');
    await waitFor(async () => expect((await getWardrobeState(db)).active?.id).toBe(first.id));
    expect(await screen.findByText('Vano D1')).toBeInTheDocument();
  });

  it('renames and refuses to delete a wardrobe with boxes', async () => {
    const user = userEvent.setup();
    await createWardrobe(db, 'Ingresso');
    renderApp('/armadi');
    await user.click(await screen.findByRole('button', { name: 'Rinomina Armadio camera' }));
    const input = screen.getByLabelText('Nome dell’armadio');
    await user.clear(input);
    await user.type(input, 'Camera');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    await user.click(await screen.findByRole('button', { name: 'Elimina Camera' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Elimina' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Non posso eliminare «Camera». Prima sposta fuori o elimina le box che contiene.',
    );
  });

  it('deletes an empty wardrobe', async () => {
    const user = userEvent.setup();
    await createWardrobe(db, 'Ingresso');
    renderApp('/armadi');
    await user.click(await screen.findByRole('button', { name: 'Elimina Ingresso' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Elimina' }));
    expect(await screen.findByText('«Ingresso» eliminato.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByLabelText('Armadio')).not.toBeInTheDocument());
  });

  it('compartments page manages the selected wardrobe', async () => {
    const w = await createWardrobe(db, 'Ingresso');
    await addCompartment(db, w.id, { name: 'Ripiano alto', ...SIZE });
    renderApp('/vani');
    expect(await screen.findByText('Armadio: Ingresso')).toBeInTheDocument();
    expect(screen.getAllByTestId('compartment-row')).toHaveLength(1);
  });
});
