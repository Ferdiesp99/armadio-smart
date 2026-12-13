import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    expect(screen.getByRole('note')).toHaveTextContent(
      'uso quotidiano non davanti: ogni volta devi spostarne 2',
    );
  });

  it('highlights the box passed in ?evidenzia', async () => {
    renderApp('/?evidenzia=JE5H');
    const tile = await tileOf('JE5H');
    expect(tile.className).toContain('ring-amber-500');
  });

  it('draws the proportional front view with unavailable compartments and zoom', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findAllByTestId('box-tile');
    const view = screen.getByTestId('front-view');
    const part = (id: string) => view.querySelector(`[data-compartment="${id}"]`) as HTMLElement;
    for (const id of ['A1', 'B2', 'B3', 'D3', 'C', 'GH']) {
      expect(part(id).tagName).toBe('DIV');
      expect(part(id)).toHaveTextContent('non disponibile');
    }
    expect(part('D1').tagName).toBe('BUTTON');
    expect(
      within(view).getByRole('button', {
        name: /^D1\s?: Vano D1, 3 box su 3, 91–123 cm da terra, box S$/,
      }),
    ).toBeInTheDocument();
    expect(part('G')).toHaveAccessibleName(/Vano G \(sotto gli appesi\), 0 box su 4/);
    // D1 is drawn below A3 and to the right of C.
    expect(parseFloat(part('D1').style.top)).toBeGreaterThan(parseFloat(part('A3').style.top));
    expect(parseFloat(part('D1').style.left)).toBeGreaterThan(parseFloat(part('C').style.left));
    expect(part('D1').querySelectorAll('[data-testid="front-cell"]')).toHaveLength(3);

    const smaller = screen.getByRole('button', { name: 'Riduci la vista' });
    expect(smaller).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Ingrandisci la vista' }));
    expect(view.style.width).toBe('150%');
    await user.click(smaller);
    expect(view.style.width).toBe('100%');

    const scroll = vi.fn();
    document.getElementById('vano-D1')!.scrollIntoView = scroll;
    await user.click(part('D1'));
    expect(scroll).toHaveBeenCalled();
  });

  it('shows the S/L badge on every box', async () => {
    renderApp('/');
    expect(within(await tileOf('UI8W')).getByText('L')).toBeInTheDocument();
    expect(within(await tileOf('JE5H')).getByText('S')).toBeInTheDocument();
  });

  it('refuses a large box in a small compartment with a clear message', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Sposta Uscita · maglioni' }));
    // While moving, compartments where it does not fit are marked in the front view too.
    expect(
      within(screen.getByTestId('front-view')).getByRole('button', {
        name: /^D1.*qui questa box non entra$/,
      }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: 'Non entra: Vano G (sotto gli appesi) → davanti a sinistra',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Questa box è grande: entra solo in A2 e D2.',
    );
    expect(await db.boxes.get('UI8W')).toMatchObject({ compartmentId: 'A2' });
  });

  it('assigns a compatible box to an empty position', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(
      await screen.findByRole('button', {
        name: 'Assegna una box: Vano G (sotto gli appesi) → davanti a sinistra',
      }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Quale box metti qui?' });
    expect(within(dialog).queryByText('Uscita · maglioni')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Pigiami/ }));
    await waitFor(async () =>
      expect(await db.boxes.get('PI2T')).toMatchObject({
        compartmentId: 'G',
        slot: { row: 0, col: 0 },
      }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the assign dialog with Annulla or Escape', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const open = async () =>
      user.click(
        await screen.findByRole('button', {
          name: 'Assegna una box: Vano G (sotto gli appesi) → fondo a destra',
        }),
      );
    await open();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await open();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
