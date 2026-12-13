import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { createWardrobe } from '../../db/wardrobes';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

describe('View3DPage', () => {
  it('is reached from the front view and explains when WebGL is missing (jsdom)', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Vista 3D' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/3d'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Vista 3D' })).toBeInTheDocument();
    expect(await screen.findByRole('note')).toHaveTextContent('WebGL assente');
    expect(screen.queryByTestId('view3d-canvas')).not.toBeInTheDocument();
  });

  it('lists the boxes with where they are, as an accessible alternative', async () => {
    renderApp('/3d');
    const link = await screen.findByRole('link', { name: /D1·1 · Jeans 1/ });
    expect(link).toHaveAttribute('href', '/box/JE5H');
    expect(link).toHaveTextContent(
      'Vano D1 · 91–123 cm da terra · zona verde · centro · 1 box da spostare',
    );
    const list = link.closest('ul') as HTMLElement;
    expect(within(list).getAllByRole('link')).toHaveLength(12);
  });

  it('a wardrobe without measures has no 3D view', async () => {
    await createWardrobe(db, 'Cantina');
    renderApp('/3d');
    expect(
      await screen.findByText(/La vista 3D è disponibile per l’armadio reale/),
    ).toBeInTheDocument();
  });
});
