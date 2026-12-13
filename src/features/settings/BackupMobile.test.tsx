import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { LAST_BACKUP_KEY } from '../../db/backupStatus';
import { changeQuantity } from '../../db/actions';
import { renderApp } from '../../test/render';
import { BACKUP_SNOOZE_KEY } from '../../components/BackupReminder';
import { DAY_MS } from '../../lib/time';

const nav = navigator as Navigator & { share?: unknown; canShare?: unknown };

function mockPhone(share: (data: ShareData) => Promise<void>) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: q === '(pointer: coarse)' }) as MediaQueryList,
  });
  Object.assign(nav, { share: vi.fn(share), canShare: vi.fn(() => true) });
}

beforeEach(async () => {
  localStorage.clear();
  await resetToSampleData(db);
  await db.meta.delete(LAST_BACKUP_KEY);
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(nav, 'share');
  Reflect.deleteProperty(nav, 'canShare');
  Reflect.deleteProperty(window, 'matchMedia');
});

describe('backup from a phone', () => {
  it('shares the file with the Web Share API and records the date', async () => {
    let shared: File | undefined;
    mockPhone(async (data) => {
      shared = data.files?.[0];
    });
    const user = userEvent.setup();
    renderApp('/impostazioni');
    expect(await screen.findByTestId('last-backup')).toHaveTextContent('Ultimo backup: mai');
    await user.click(screen.getByRole('button', { name: 'Esporta backup' }));
    expect(await screen.findByText(/Backup condiviso/)).toBeInTheDocument();
    expect(shared?.name).toMatch(/^armadio-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(shared?.type).toBe('application/json');
    expect(JSON.parse(await shared!.text()).app).toBe('armadio-smart');
    expect(await screen.findByTestId('last-backup')).toHaveTextContent('Ultimo backup: oggi');
  });

  it('closing the share sheet saves nothing', async () => {
    mockPhone(async () => {
      throw Object.assign(new Error('chiuso'), { name: 'AbortError' });
    });
    const user = userEvent.setup();
    renderApp('/impostazioni');
    await user.click(await screen.findByRole('button', { name: 'Esporta backup' }));
    expect(await screen.findByText(/Condivisione annullata/)).toBeInTheDocument();
    expect(await db.meta.get(LAST_BACKUP_KEY)).toBeUndefined();
  });

  it('falls back to a download when sharing fails or is missing', async () => {
    mockPhone(async () => {
      throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const user = userEvent.setup();
    renderApp('/impostazioni');
    await user.click(await screen.findByRole('button', { name: 'Esporta backup' }));
    expect(await screen.findByText('Backup scaricato.')).toBeInTheDocument();
    expect(click).toHaveBeenCalled();
  });

  it('imports a file without .json extension nor JSON type (as received on iOS)', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderApp('/trasferisci');
    const { exportBackup } = await import('../../db/backup');
    const data = JSON.stringify(await exportBackup(db));
    const file = new File(['﻿' + data], 'backup', { type: 'application/octet-stream' });
    await user.upload(await screen.findByTestId('import-input'), file);
    expect(await screen.findByTestId('import-preview')).toHaveTextContent('12 box');
    // The transfer page proposes "Sostituisci".
    expect(screen.getByRole('radio', { name: /Sostituisci/ })).toBeChecked();
  });
});

describe('backup reminder', () => {
  it('appears after 20 changes and "Fai backup ora" exports', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const item = (await db.items.toArray())[0]!;
    const later = Date.now() + 1000;
    for (let i = 0; i < 10; i++) await changeQuantity(db, item.id, 1, later + i);
    renderApp('/');
    await screen.findByRole('heading', { name: 'Mappa' });
    expect(screen.queryByTestId('backup-reminder')).not.toBeInTheDocument();

    // One item changed 10 times is one change; 20 moves are 20 more.
    await db.moveLogs.bulkAdd(
      Array.from({ length: 20 }, (_, i) => ({
        id: `m${i}`,
        boxId: 'JE5H',
        from: 'outside',
        to: 'outside',
        at: later + 100 + i,
      })),
    );
    const reminder = await screen.findByTestId('backup-reminder');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Fai backup ora' }));
    expect(await screen.findByText('Backup scaricato.')).toBeInTheDocument();
    expect(reminder).not.toBeInTheDocument();
    expect(click).toHaveBeenCalled();
    expect(await db.meta.get(LAST_BACKUP_KEY)).toBeDefined();
  });

  it('appears 30 days after the first use and can be snoozed', async () => {
    await db.meta.put({ key: 'seededAt', value: Date.now() - 31 * DAY_MS });
    const user = userEvent.setup();
    renderApp('/');
    expect(await screen.findByTestId('backup-reminder')).toHaveTextContent(
      'Non hai ancora fatto un backup.',
    );
    await user.click(screen.getByRole('button', { name: 'Più tardi' }));
    await waitFor(() => expect(screen.queryByTestId('backup-reminder')).not.toBeInTheDocument());
    expect(Number(localStorage.getItem(BACKUP_SNOOZE_KEY))).toBeGreaterThan(Date.now());
  });
});
