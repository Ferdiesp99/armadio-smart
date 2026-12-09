import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UpdatePrompt } from './UpdatePrompt';

describe('UpdatePrompt', () => {
  it('offers to update or postpone', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn();
    const onClose = vi.fn();
    render(<UpdatePrompt onUpdate={onUpdate} onClose={onClose} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Nuova versione disponibile');
    await user.click(screen.getByRole('button', { name: 'Aggiorna' }));
    await user.click(screen.getByRole('button', { name: 'Più tardi' }));
    expect(onUpdate).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
