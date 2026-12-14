import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../routes';

describe('Layout', () => {
  it('shows the five Italian navigation entries and the active page', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/impostazioni'] });
    render(<RouterProvider router={router} />);
    const nav = screen.getByRole('navigation', { name: 'Navigazione principale' });
    for (const label of ['Armadio', 'Capi', 'Cerca', 'Scansiona', 'Impostazioni']) {
      expect(nav).toHaveTextContent(label);
    }
    expect(await screen.findByRole('heading', { name: 'Impostazioni' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Impostazioni' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('shows a not found page for unknown routes', () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/nope'] });
    render(<RouterProvider router={router} />);
    expect(screen.getByRole('heading', { name: 'Pagina non trovata' })).toBeInTheDocument();
  });
});
