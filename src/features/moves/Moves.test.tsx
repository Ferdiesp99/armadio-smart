import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { withdrawGarments } from '../../db/moves';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

const inBox = (boxId: string) => db.garments.where('location.boxId').equals(boxId).count();
const outCount = () => db.garments.where('location.kind').equals('out').count();

describe('Preleva', () => {
  it('box page → Preleva → 2 taps → Conferma → toast with Annulla', async () => {
    const user = userEvent.setup();
    renderApp('/box/JE5H');
    await user.click(await screen.findByRole('link', { name: 'Preleva' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Preleva da D1·1' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scegli i capi' })).toBeDisabled();
    const row = screen.getByRole('button', { name: /Jeans/, pressed: false });
    await user.click(row);
    await user.click(row);
    expect(within(row).getByTestId('select-count')).toHaveTextContent('2 di 5');
    await user.click(screen.getByRole('button', { name: 'Conferma (2)' }));
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent('2 capi prelevati');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'D1·1 · Jeans 1' }),
    ).toBeInTheDocument();
    expect(await inBox('JE5H')).toBe(3);
    await user.click(screen.getByRole('button', { name: 'Annulla' }));
    await waitFor(async () => expect(await inBox('JE5H')).toBe(5));
    expect(await db.garmentMoves.count()).toBe(0);
  });

  it('a long press or «Tutti» takes the whole group; a tap after the last starts again', async () => {
    const user = userEvent.setup();
    renderApp('/box/JE5H/preleva');
    const row = await screen.findByRole('button', { name: /Jeans/, pressed: false });
    fireEvent.pointerDown(row);
    await new Promise((r) => setTimeout(r, 600));
    fireEvent.pointerUp(row);
    fireEvent.click(row);
    expect(within(row).getByTestId('select-count')).toHaveTextContent('5 di 5');
    await user.click(row);
    expect(within(row).getByTestId('select-count')).toHaveTextContent('×5');
    await user.click(screen.getByRole('button', { name: /^Tutti/ }));
    expect(within(row).getByTestId('select-count')).toHaveTextContent('5 di 5');
    expect(screen.getByRole('button', { name: 'Conferma (5)' })).toBeEnabled();
  });
});

describe('Deposita', () => {
  it('offers this box’s garments first; another home asks before depositing', async () => {
    const user = userEvent.setup();
    await withdrawGarments(db, ['JE5H-1-1', 'CA3M-1-1']);
    renderApp('/box/JE5H/deposita');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Deposita in D1·1' }),
    ).toBeInTheDocument();
    const [home, others] = screen.getAllByRole('list');
    expect(within(home!).getByText('Jeans')).toBeInTheDocument();
    const other = within(others!).getByRole('button', { name: /Maglia calcio/ });
    expect(other).toHaveTextContent(/di solito in Calcio/);

    await user.click(other);
    await user.click(screen.getByRole('button', { name: 'Conferma (1)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Di solito sta in un’altra box' });
    expect(dialog).toHaveTextContent(/Di solito sta in Calcio \(A3 · /);
    await user.click(within(dialog).getByRole('button', { name: 'Deposita qui comunque' }));
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent('1 capo depositato');
    await waitFor(async () =>
      expect(await db.garments.get('CA3M-1-1')).toMatchObject({
        homeBoxId: 'CA3M',
        location: { kind: 'box', boxId: 'JE5H' },
      }),
    );
  });

  it('«Rendila la sua box» changes the home; the search filters', async () => {
    const user = userEvent.setup();
    await withdrawGarments(db, ['JE5H-1-1', 'CA3M-1-1']);
    renderApp('/box/JE5H/deposita');
    await user.type(await screen.findByLabelText('Cerca tra i capi fuori'), 'maglia calcio');
    await waitFor(() =>
      expect(screen.getByText('Nessun capo di questa box è fuori.')).toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: /Maglia calcio/ }));
    await user.click(screen.getByRole('button', { name: 'Conferma (1)' }));
    await user.click(await screen.findByRole('button', { name: 'Rendila la sua box' }));
    await waitFor(async () => expect((await db.garments.get('CA3M-1-1'))?.homeBoxId).toBe('JE5H'));
    await user.click(screen.getByRole('button', { name: 'Annulla' }));
    await waitFor(async () =>
      expect(await db.garments.get('CA3M-1-1')).toMatchObject({
        homeBoxId: 'CA3M',
        location: { kind: 'out' },
      }),
    );
  });
});

describe('Fuori adesso', () => {
  it('is hidden with nothing out', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Mappa' });
    expect(screen.queryByTestId('out-now')).toBeNull();
  });

  it('laundry, «Ho fatto il bucato» and «Rimetti a posto»', async () => {
    const user = userEvent.setup();
    await withdrawGarments(db, ['JE5H-1-1', 'JE5H-1-2', 'CA3M-1-1']);
    renderApp('/');
    const summary = await screen.findByTestId('out-now-summary');
    expect(summary).toHaveTextContent('3 fuori');
    await user.click(screen.getByRole('button', { name: /^Da lavare: Maglia calcio/ }));
    await waitFor(() =>
      expect(screen.getByTestId('out-now-summary')).toHaveTextContent('2 fuori · 1 da lavare'),
    );
    await user.click(screen.getByRole('button', { name: 'Ho fatto il bucato' }));
    await waitFor(() =>
      expect(screen.getByTestId('out-now-summary')).toHaveTextContent('2 fuori · 1 da riporre'),
    );
    await user.click(screen.getByRole('button', { name: 'Rimetti a posto' }));
    await waitFor(() =>
      expect(screen.getByTestId('undo-toast')).toHaveTextContent(
        '3 capi rimessi a posto: A3·1: 1 capo, D1·1: 2 capi',
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('out-now')).toBeNull());
    expect(await outCount()).toBe(0);
  });
});
