import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

describe('BagPage', () => {
  it('choose "Calcio": which boxes to open, in which order, how many to move', async () => {
    const user = userEvent.setup();
    renderApp('/borsa');
    await user.click(await screen.findByRole('button', { name: 'Calcio' }));
    expect(screen.getByRole('button', { name: 'Calcio' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('bag-summary')).toHaveTextContent('In tutto: 1 box da spostare.');
    const comp = screen.getByTestId('bag-compartment');
    const steps = within(comp)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(steps).toEqual([
      '1.Togli «Palestra» (A3·0, davanti) e appoggiala da parte',
      '2.Apri «Calcio» (A3·1, centro) e prendi quello che serve',
      '3.Rimetti «Palestra» al suo posto (A3·0, davanti)',
    ]);
  });

  it('is reachable from the box detail page with the box preselected', async () => {
    const user = userEvent.setup();
    renderApp('/box/NE9V');
    await user.click(await screen.findByRole('link', { name: 'Come prenderla' }));
    expect(await screen.findByTestId('bag-summary')).toHaveTextContent(
      'In tutto: 2 box da spostare.',
    );
  });

  it('front boxes need no moves', async () => {
    renderApp('/borsa?box=PA7K,LA4X');
    expect(await screen.findByTestId('bag-summary')).toHaveTextContent('Nessuna box da spostare.');
    expect(screen.getAllByTestId('bag-compartment')).toHaveLength(2);
  });
});
