import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { renderApp } from '../../test/render';

const original = Object.getOwnPropertyDescriptor(Navigator.prototype, 'storage');

function mockStorage(value: unknown) {
  Object.defineProperty(navigator, 'storage', { value, configurable: true });
}

beforeEach(async () => {
  await resetToSampleData(db);
});
afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage');
  if (original) Object.defineProperty(Navigator.prototype, 'storage', original);
});

describe('Archiviazione persistente', () => {
  it('shows "no" and asks again', async () => {
    let granted = false;
    mockStorage({
      persisted: vi.fn(async () => granted),
      persist: vi.fn(async () => (granted = true)),
    });
    const user = userEvent.setup();
    renderApp('/impostazioni');
    expect(await screen.findByTestId('persistence')).toHaveTextContent(
      'Archiviazione persistente: no',
    );
    await user.click(screen.getByRole('button', { name: 'Richiedi di nuovo' }));
    expect(await screen.findByText('sì')).toBeInTheDocument();
  });

  it('falls back when the API is missing', async () => {
    mockStorage(undefined);
    renderApp('/impostazioni');
    expect(await screen.findByTestId('persistence')).toHaveTextContent(
      'non disponibile in questo browser',
    );
  });
});
