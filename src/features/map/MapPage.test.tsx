import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

const tileOf = async (boxId: string) => {
  await screen.findAllByTestId('box-tile');
  return document.querySelector(`[data-box-id="${boxId}"]`) as HTMLElement;
};

describe('MapPage', () => {
  it('renders the available compartments with 12 boxes, front to back', async () => {
    renderApp('/');
    expect(await screen.findAllByTestId('box-tile')).toHaveLength(12);
    const slot = (key: string) => document.querySelector(`[data-position="${key}"]`);
    expect(slot('A3:0')).toHaveTextContent('davanti');
    expect(slot('A3:0')).toHaveTextContent('Palestra');
    expect(slot('A3:2')).toHaveTextContent('fondo');
    expect(slot('A3:2')).toHaveTextContent('Neve');
    expect(screen.getByText('Nessuna box fuori dall’armadio.')).toBeInTheDocument();
  });

  it('moves a box to a free slot with "Sposta" + tap, and logs it', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Sposta Pigiami' }));
    expect(screen.getByText(/Scegli dove spostare/)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: 'Sposta qui: Vano G (sotto gli appesi) → davanti a sinistra',
      }),
    );
    await waitFor(async () =>
      expect(await db.boxes.get('PI2T')).toMatchObject({
        compartmentId: 'G',
        slot: { row: 0, col: 0 },
      }),
    );
    expect(
      await screen.findByText(
        'Pigiami spostata in Vano G (sotto gli appesi) → davanti a sinistra.',
      ),
    ).toBeInTheDocument();
    expect(await db.moveLogs.where('boxId').equals('PI2T').count()).toBe(1);
  });

  it('asks for confirmation before swapping, then swaps', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Sposta Neve' }));
    await user.click(screen.getByRole('button', { name: /Scambia con A3·0 Palestra/ }));
    const dialog = screen.getByRole('dialog', { name: 'Scambiare le box?' });
    expect(dialog).toHaveTextContent('«Palestra» andrà in Vano A3 → fondo');
    await user.click(within(dialog).getByRole('button', { name: 'Scambia' }));
    await waitFor(async () => {
      expect(await db.boxes.get('NE9V')).toMatchObject({
        compartmentId: 'A3',
        slot: { row: 0, col: 0 },
      });
      expect(await db.boxes.get('PA7K')).toMatchObject({
        compartmentId: 'A3',
        slot: { row: 2, col: 0 },
      });
    });
    await waitFor(() =>
      expect(document.querySelector('[data-position="A3:0"]')).toHaveTextContent('Neve'),
    );
    expect(await db.moveLogs.count()).toBe(2);
  });

  it('cancelling the swap changes nothing', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Sposta Neve' }));
    await user.click(screen.getByRole('button', { name: /Scambia con A3·0 Palestra/ }));
    await user.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await db.boxes.get('NE9V')).toMatchObject({ slot: { row: 2, col: 0 } });
    expect(await db.moveLogs.count()).toBe(0);
  });

  it('can cancel move mode', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Sposta Neve' }));
    await user.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByText(/Scegli dove spostare/)).not.toBeInTheDocument();
  });

  it('moves a box outside the wardrobe and back by drag and drop', async () => {
    renderApp('/');
    const tile = await tileOf('JE5H');
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (k: string, v: string) => data.set(k, v),
      getData: (k: string) => data.get(k) ?? '',
      effectAllowed: '',
      dropEffect: '',
    };
    fireEvent.dragStart(tile, { dataTransfer });
    fireEvent.drop(screen.getByTestId('outside-area'), { dataTransfer });
    await waitFor(async () =>
      expect(await db.boxes.get('JE5H')).toMatchObject({ compartmentId: null, slot: null }),
    );
    const outside = screen.getByTestId('outside-area');
    await waitFor(() => expect(outside).toHaveTextContent('Jeans 1'));
    // Drop back on the now free slot: plain move, no confirmation.
    fireEvent.dragStart(await tileOf('JE5H'), { dataTransfer });
    const slot = document.querySelector('[data-position="D1:1"]') as HTMLElement;
    fireEvent.dragOver(slot, { dataTransfer });
    fireEvent.drop(slot, { dataTransfer });
    await waitFor(async () =>
      expect(await db.boxes.get('JE5H')).toMatchObject({
        compartmentId: 'D1',
        slot: { row: 1, col: 0 },
      }),
    );
  });

  it('drag onto an occupied slot asks to swap', async () => {
    renderApp('/');
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (k: string, v: string) => data.set(k, v),
      getData: (k: string) => data.get(k) ?? '',
    };
    fireEvent.dragStart(await tileOf('JE5H'), { dataTransfer });
    fireEvent.drop(document.querySelector('[data-position="A3:0"]') as HTMLElement, {
      dataTransfer,
    });
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'Scambiare «Jeans 1» con «Palestra»?',
    );
  });

  it('shows ergonomic warnings with explanation', async () => {
    const user = userEvent.setup();
    await db.boxes.update('NE9V', { frequency: 'daily' });
    renderApp('/');
    const btn = await screen.findByRole('button', { name: 'Avviso ergonomico per Neve' });
    await user.click(btn);
    expect(screen.getByRole('note')).toHaveTextContent('uso quotidiano in fondo');
  });

  it('highlights the box passed in ?evidenzia', async () => {
    renderApp('/?evidenzia=JE5H');
    const tile = await tileOf('JE5H');
    expect(tile.className).toContain('ring-amber-500');
  });
});
