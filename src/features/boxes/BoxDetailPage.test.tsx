import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { saveSettings } from '../../db/settings';
import { DAY_MS } from '../../lib/time';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
  await saveSettings(db, { staleDays: 60 });
});

describe('BoxDetailPage', () => {
  it('shows the position in plain words and the items', async () => {
    renderApp('/box/LB6R');
    expect(await screen.findByTestId('box-position')).toHaveTextContent(
      'Vano D2 · 48–89 cm da terra · zona gialla · davanti · nessuna box da spostare',
    );
    expect(screen.getByText('pantaloni lavoro')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vedi sulla mappa' })).toHaveAttribute(
      'href',
      '/?evidenzia=LB6R',
    );
  });

  it('+ and − change quantity with one tap', async () => {
    const user = userEvent.setup();
    renderApp('/box/JE5H');
    await user.click(await screen.findByRole('button', { name: 'Aumenta jeans' }));
    await waitFor(async () => expect((await db.items.get('JE5H-1'))?.quantity).toBe(6));
    await user.click(screen.getByRole('button', { name: 'Diminuisci jeans' }));
    await user.click(screen.getByRole('button', { name: 'Diminuisci jeans' }));
    await waitFor(async () => expect((await db.items.get('JE5H-1'))?.quantity).toBe(4));
    expect(screen.getByTestId('quantity')).toHaveTextContent('4');
  });

  it('quick-adds "nome ×N"', async () => {
    const user = userEvent.setup();
    renderApp('/box/RI4Z');
    expect(await screen.findByText('La box è vuota.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Aggiungi un capo'), 'calzini ×4{Enter}');
    expect(await screen.findByText('Aggiunto: calzini ×4')).toBeInTheDocument();
    expect(screen.getByText('calzini')).toBeInTheDocument();
    expect(screen.getByLabelText('Aggiungi un capo')).toHaveValue('');
    await user.type(screen.getByLabelText('Aggiungi un capo'), '   {Enter}');
    expect(await screen.findByText(/Scrivi il nome del capo/)).toBeInTheDocument();
  });

  it('marks stale boxes and lets the user mark them verified', async () => {
    const user = userEvent.setup();
    await db.boxes.update('JE5H', { updatedAt: Date.now() - 61 * DAY_MS });
    renderApp('/box/JE5H');
    expect(await screen.findByText('Da verificare.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Verificata' }));
    await waitFor(() => expect(screen.queryByText('Da verificare.')).not.toBeInTheDocument());
    expect(screen.getByText(/Ultimo aggiornamento: oggi/)).toBeInTheDocument();
  });

  it('edits name, frequency, season, color and notes', async () => {
    const user = userEvent.setup();
    renderApp('/box/JE5H');
    await user.click(await screen.findByRole('button', { name: 'Modifica box' }));
    const name = screen.getByLabelText('Nome');
    await user.clear(name);
    await user.type(name, 'Jeans e chino');
    await user.selectOptions(screen.getByLabelText('Frequenza d’uso'), 'daily');
    await user.selectOptions(screen.getByLabelText('Stagione'), 'summer');
    await user.type(screen.getByLabelText('Note'), 'piegati');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    await waitFor(async () =>
      expect(await db.boxes.get('JE5H')).toMatchObject({
        name: 'Jeans e chino',
        frequency: 'daily',
        season: 'summer',
        notes: 'piegati',
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'D1·1 · Jeans e chino' }),
    ).toBeInTheDocument();
  });

  it('edits item name and tags, and deletes an item', async () => {
    const user = userEvent.setup();
    renderApp('/box/JE5H');
    await user.click(await screen.findByRole('button', { name: 'Modifica jeans' }));
    await user.type(screen.getByLabelText(/Etichette di ricerca/), 'denim, Blu');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByText('#denim #blu')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Modifica jeans' }));
    await user.click(screen.getByRole('button', { name: 'Elimina capo' }));
    expect(await screen.findByText('La box è vuota.')).toBeInTheDocument();
  });

  it('deletes a box after confirmation', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/box/RI4Z');
    await user.click(await screen.findByRole('button', { name: 'Elimina box' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Elimina' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/box'));
    expect(await db.boxes.get('RI4Z')).toBeUndefined();
  });

  it('shows a helpful message for unknown boxes', async () => {
    renderApp('/box/XXXX');
    expect(await screen.findByRole('heading', { name: 'Box non trovata' })).toBeInTheDocument();
  });
});

describe('BoxesPage', () => {
  it('lists boxes with counts and creates a new one', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/box');
    expect(await screen.findByText(/Vano D1 → centro · 5 capi/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Nuova box' }));
    await user.type(screen.getByLabelText('Nome della nuova box'), 'Mare{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/box\/\w{4}$/));
    expect(await screen.findByRole('heading', { name: 'N1 · Mare' })).toBeInTheDocument();
    expect(screen.getByTestId('box-position')).toHaveTextContent('Fuori dall’armadio');
  });
});

describe('SettingsPage', () => {
  it('changes stale days and resets sample data with confirmation', async () => {
    const user = userEvent.setup();
    await db.items.update('JE5H-1', { quantity: 1 });
    renderApp('/impostazioni');
    const input = await screen.findByLabelText(/da verificare/);
    await user.clear(input);
    await user.type(input, '30');
    await waitFor(async () =>
      expect((await db.meta.get('settings'))?.value).toMatchObject({ staleDays: 30 }),
    );
    await user.click(screen.getByRole('button', { name: 'Ripristina dati di esempio' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Ripristina' }),
    );
    expect(await screen.findByText('Dati di esempio ripristinati.')).toBeInTheDocument();
    expect((await db.items.get('JE5H-1'))?.quantity).toBe(5);
  });
});
