import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

const byGroup = (name: string) => screen.getByRole('group', { name });

describe('AddGarmentPage', () => {
  it('adds 5 identical garments in the chosen box, then one more similar', async () => {
    const user = userEvent.setup();
    renderApp('/capi/nuovo?box=RI4Z');
    const save = await screen.findByRole('button', { name: 'Salva e aggiungi un altro simile' });
    expect(save).toBeDisabled();
    await user.click(within(byGroup('Tipo')).getByRole('button', { name: 'T-shirt' }));
    await user.click(within(byGroup('Colore')).getByRole('button', { name: 'Nero' }));
    await user.click(within(byGroup('Vestibilità')).getByRole('button', { name: 'Regular' }));
    await user.type(screen.getByLabelText('Marca'), 'Nike');
    for (let i = 0; i < 4; i++)
      await user.click(screen.getByRole('button', { name: 'Uno in più' }));
    expect(screen.getByTestId('same-count')).toHaveTextContent('5');
    expect(screen.getByLabelText('Box di casa')).toHaveValue('RI4Z');
    await user.click(save);
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent(
      'Aggiunti 5 × T-shirt nera regular Nike',
    );
    const inBox = await db.garments.where('location.boxId').equals('RI4Z').toArray();
    expect(inBox).toHaveLength(5);
    expect(inBox.every((g) => g.homeBoxId === 'RI4Z' && !g.incomplete)).toBe(true);

    // Type, brand and box are kept; colour, fit and quantity start again.
    expect(screen.getByTestId('same-count')).toHaveTextContent('1');
    expect(within(byGroup('Tipo')).getByRole('button', { name: 'T-shirt' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByLabelText('Marca')).toHaveValue('Nike');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    expect(
      await screen.findByText('La box è vuota.', {}, { timeout: 50 }).catch(() => null),
    ).toBeNull();
    expect(await screen.findByRole('heading', { name: /Contenuto/ })).toBeInTheDocument();
    const last = (await db.garments.where('location.boxId').equals('RI4Z').toArray()).find(
      (g) => g.colorId === null,
    );
    expect(last).toMatchObject({ typeId: 'tshirt', brand: 'Nike', incomplete: true });
  });

  it('without a box the garments stay out; "Annulla" removes them', async () => {
    const user = userEvent.setup();
    const before = await db.garments.count();
    renderApp('/capi/nuovo');
    await user.click(
      within(await screen.findByRole('group', { name: 'Tipo' })).getByRole('button', {
        name: 'Felpa',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Uno in più' }));
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Capi' })).toBeInTheDocument();
    const out = await db.garments.where('location.kind').equals('out').toArray();
    expect(out).toHaveLength(2);
    expect(out[0]?.homeBoxId).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Annulla' }));
    await waitFor(async () => expect(await db.garments.count()).toBe(before));
  });
});

describe('CompletePage', () => {
  it('completes a group of identical garments together, then a single one', async () => {
    const user = userEvent.setup();
    renderApp('/capi/completa');
    const progress = () => screen.getByTestId('complete-progress');
    expect(await screen.findByTestId('complete-progress')).toHaveTextContent('1 di 96');
    const same = screen.getByRole('button', { name: /^Questi \d+ sono uguali$/ });
    const n = Number(/\d+/.exec(same.textContent ?? '')?.[0]);
    const title = screen.getByRole('heading', { level: 2 }).textContent;
    await user.click(within(byGroup('Colore')).getByRole('button', { name: 'Rosso' }));
    await user.click(screen.getByRole('button', { name: 'Avanti' }));
    await waitFor(() => expect(progress()).toHaveTextContent(`${n + 1} di 96`));
    expect(await db.garments.where('colorId').equals('rosso').count()).toBe(n);
    expect(screen.getByRole('heading', { level: 2 }).textContent).not.toBe(title);

    // Only this one: the others of the group stay to complete.
    await user.click(screen.getByRole('button', { name: /^Questi \d+ sono uguali$/ }));
    await user.click(within(byGroup('Colore')).getByRole('button', { name: 'Blu' }));
    await user.click(screen.getByRole('button', { name: 'Avanti' }));
    await waitFor(() => expect(progress()).toHaveTextContent(`${n + 2} di 96`));
    expect(await db.garments.where('colorId').equals('blu').count()).toBe(1);
  });

  it('a swipe to the left goes to the next one; the end says so', async () => {
    await db.garments.toCollection().modify((g) => {
      g.incomplete = g.id === 'JE5H-1-1';
    });
    renderApp('/capi/completa');
    const card = (await screen.findByTestId('complete-progress')).parentElement!;
    expect(screen.getByTestId('complete-progress')).toHaveTextContent('1 di 1');
    fireEvent.touchStart(card, { touches: [{ clientX: 300, clientY: 200 }] });
    fireEvent.touchEnd(card, { changedTouches: [{ clientX: 100, clientY: 210 }] });
    expect(await screen.findByText('Fatto! Tutti i capi sono stati visti.')).toBeInTheDocument();
  });

  it('says when there is nothing to complete', async () => {
    await db.garments.toCollection().modify({ incomplete: false });
    renderApp('/capi/completa');
    expect(await screen.findByText('Nessun capo da completare.')).toBeInTheDocument();
  });
});

describe('ImportCsvPage', () => {
  it('shows errors on their row, then imports once fixed', async () => {
    const user = userEvent.setup();
    const before = await db.garments.count();
    renderApp('/capi/importa');
    const area = await screen.findByLabelText(/Testo del CSV/);
    const csv = (color: string) =>
      `tipo,colore,box,quantita\nt-shirt,nera,D1·1,3\nfelpa,${color},,1\n`;
    fireEvent.change(area, { target: { value: csv('verdone') } });
    expect(await screen.findByTestId('csv-errors')).toHaveTextContent(
      'Riga 3: colore «verdone» sconosciuto',
    );
    expect(
      screen.getByRole('button', { name: 'Correggi gli errori per importare' }),
    ).toBeDisabled();

    fireEvent.change(area, { target: { value: csv('verde') } });
    await waitFor(() => expect(screen.queryByTestId('csv-errors')).toBeNull());
    expect(screen.getByTestId('csv-preview')).toHaveTextContent('3 × T-shirt nera → D1·1 Jeans 1');
    await user.click(screen.getByRole('button', { name: 'Importa 4 capi' }));
    expect(await screen.findByText(/Importati 4 capi\./, { selector: 'p' })).toBeInTheDocument();
    expect(await db.garments.count()).toBe(before + 4);
    expect(await db.garments.where('location.boxId').equals('JE5H').count()).toBe(8);
  });

  it('reads a chosen file and rejects files without the tipo column', async () => {
    const user = userEvent.setup();
    renderApp('/capi/importa');
    const input = (await screen.findByText('Scegli il file CSV')).querySelector('input')!;
    await user.upload(input, new File(['colore\nnero'], 'capi.csv', { type: 'text/csv' }));
    expect(await screen.findByTestId('csv-errors')).toHaveTextContent('Manca la colonna «tipo»');
  });
});
