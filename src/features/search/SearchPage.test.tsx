import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

describe('SearchPage', () => {
  it('shows where an item is and how many boxes to move', async () => {
    const user = userEvent.setup();
    renderApp('/cerca');
    await user.type(screen.getByLabelText('Cerca un capo o una box'), 'jeans');
    const [first] = await screen.findAllByTestId('search-result');
    expect(first).toHaveTextContent(
      'Vano D1 · 91–123 cm · zona verde · centro · 1 box da spostare',
    );
    expect(screen.getByText('2 risultati')).toBeInTheDocument();
  });

  it('tapping a result opens the map with the box highlighted', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/cerca?q=neve');
    const results = await screen.findAllByTestId('search-result');
    expect(results).toHaveLength(3);
    await user.click(screen.getByRole('link', { name: /guanti neve/ }));
    await waitFor(() => expect(router.state.location.search).toBe('?evidenzia=NE9V'));
    const tile = await screen.findByText('Neve');
    expect(tile.closest('[data-box-id]')?.className).toContain('ring-amber-500');
  });

  it('says when nothing is found', async () => {
    renderApp('/cerca?q=ombrello');
    expect(await screen.findByText('Nessun risultato.')).toBeInTheDocument();
  });
});
