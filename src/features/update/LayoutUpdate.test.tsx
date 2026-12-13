import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { LAYOUT_UPDATE_KEY, PRE_UPDATE_BACKUP_ID } from '../../db/migrations';
import { reapplyRealLayout } from '../../db/preUpdate';
import { buildLegacySeedData, buildLegacyV2Data } from '../../test/legacySeed';
import { renderApp } from '../../test/render';

/** The app database as right after the automatic update from the old sample data. */
async function simulateUpdate() {
  const legacy = buildLegacyV2Data(1);
  await db.transaction(
    'rw',
    [db.wardrobes, db.compartments, db.boxes, db.items, db.moveLogs],
    async () => {
      await Promise.all([
        db.compartments.clear(),
        db.boxes.clear(),
        db.items.clear(),
        db.moveLogs.clear(),
      ]);
      await db.wardrobes.bulkPut(legacy.wardrobes);
      await db.compartments.bulkPut(legacy.compartments);
      await db.boxes.bulkPut(legacy.boxes);
      await db.items.bulkPut(legacy.items);
    },
  );
  const raw = buildLegacySeedData(1);
  await db.backups.put({
    id: PRE_UPDATE_BACKUP_ID,
    createdAt: new Date(2026, 11, 1).getTime(),
    schemaVersion: 1,
    data: { ...raw, moveLogs: [], meta: [] },
  });
  await reapplyRealLayout(db, 10);
}

beforeEach(async () => {
  await resetToSampleData(db);
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(async () => {
  await db.backups.clear();
  await db.meta.delete(LAYOUT_UPDATE_KEY);
});

describe('Armadio aggiornato', () => {
  it('shows once on the home page what the update did', async () => {
    const user = userEvent.setup();
    await simulateUpdate();
    const { router } = renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Armadio aggiornato' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/aggiornamento');
    const moved = screen.getByRole('region', { name: 'Box spostate' });
    expect(moved).toHaveTextContent('Box spostate (9)');
    expect(moved).toHaveTextContent(
      '«Lavoro · maglie» (prima «Lavoro A») Vano medio → davanti → D1·0 · Vano D1 → davanti',
    );
    expect(screen.getByRole('region', { name: 'Box create' })).toHaveTextContent(
      '«Jeans 2» in D1·2 · Vano D1 → fondo',
    );
    const labels = screen.getByRole('region', { name: 'Etichette da ristampare' });
    expect(labels).toHaveTextContent('Etichette da ristampare (12)');
    expect(labels).toHaveTextContent('D1·1 Jeans 1');
    expect(screen.queryByRole('region', { name: /Fuori/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Vai alla mappa' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findAllByTestId('box-tile')).toHaveLength(12);
    expect(((await db.meta.get(LAYOUT_UPDATE_KEY))?.value as { seen: boolean }).seen).toBe(true);
  });

  it('lists the boxes sent outside and leads to the labels to reprint', async () => {
    const user = userEvent.setup();
    await resetToSampleData(db);
    await simulateUpdate();
    await db.meta.delete(LAYOUT_UPDATE_KEY);
    // Start again from the old data with a renamed box.
    await db.backups.clear();
    const legacy = buildLegacyV2Data(1);
    await db.transaction('rw', [db.compartments, db.boxes, db.items], async () => {
      await Promise.all([db.compartments.clear(), db.boxes.clear(), db.items.clear()]);
      await db.compartments.bulkPut(legacy.compartments);
      await db.boxes.bulkPut(
        legacy.boxes.map((b) => (b.id === 'CA3M' ? { ...b, name: 'Pallone' } : b)),
      );
      await db.items.bulkPut(legacy.items);
    });
    await reapplyRealLayout(db, 10);
    const { router } = renderApp('/aggiornamento');
    expect(
      await screen.findByRole('region', { name: 'Box messe «Fuori dall’armadio»' }),
    ).toHaveTextContent('«Pallone» era in Vano alto → centro');
    await user.click(screen.getByRole('button', { name: 'Stampa le etichette cambiate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/stampa'));
    expect(router.state.location.search).toBe('?cambiate=1');
  });

  it('a scanned QR opens the box even before the screen has been seen', async () => {
    await simulateUpdate();
    const { router } = renderApp('/box/JE5H');
    expect(await screen.findByRole('heading', { name: 'D1·1 · Jeans 1' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/box/JE5H');
  });

  it('without an update there is nothing to show', async () => {
    renderApp('/aggiornamento');
    expect(await screen.findByText('Nessun aggiornamento da mostrare.')).toBeInTheDocument();
  });
});

describe('Impostazioni → backup pre-aggiornamento', () => {
  it('is hidden when there is no backup', async () => {
    renderApp('/impostazioni');
    await screen.findByText('Backup');
    expect(screen.queryByText('Aggiornamento dell’armadio')).not.toBeInTheDocument();
  });

  it('exports, restores and applies the update again', async () => {
    const user = userEvent.setup({ applyAccept: false });
    await simulateUpdate();
    renderApp('/impostazioni');
    const section = (await screen.findByText('Aggiornamento dell’armadio')).parentElement!;
    expect(section).toHaveTextContent('(01/12/2026)');
    expect(
      within(section).getByRole('link', { name: 'Riepilogo dell’aggiornamento' }),
    ).toHaveAttribute('href', '/aggiornamento');

    await user.click(
      within(section).getByRole('button', { name: 'Esporta backup pre-aggiornamento' }),
    );
    expect(await within(section).findByRole('status')).toHaveTextContent('Backup scaricato.');
    expect(URL.createObjectURL).toHaveBeenCalled();

    await user.click(
      within(section).getByRole('button', { name: 'Ripristina backup pre-aggiornamento' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('tornano come erano prima dell’aggiornamento');
    await user.click(within(dialog).getByRole('button', { name: 'Ripristina' }));
    await waitFor(() =>
      expect(within(section).getByRole('status')).toHaveTextContent(
        'Dati di prima dell’aggiornamento ripristinati.',
      ),
    );
    expect(await db.boxes.get('LA4X')).toMatchObject({ compartmentId: 'VMEDIO', name: 'Lavoro A' });
    expect(await db.boxes.count()).toBe(9);

    await user.click(
      await within(section).findByRole('button', { name: 'Applica di nuovo l’aggiornamento' }),
    );
    await waitFor(() =>
      expect(within(section).getByRole('status')).toHaveTextContent(
        'Configurazione reale applicata di nuovo.',
      ),
    );
    expect(await db.boxes.get('LA4X')).toMatchObject({
      compartmentId: 'D1',
      name: 'Lavoro · maglie',
    });
  });
});
