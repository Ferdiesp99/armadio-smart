import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { exportBackup } from '../../db/backup';
import { renderApp } from '../../test/render';

beforeEach(async () => {
  await resetToSampleData(db);
});

describe('CompartmentsPage', () => {
  it('reducing rows sends excess boxes outside', async () => {
    const user = userEvent.setup();
    renderApp('/vani');
    await user.click(await screen.findByRole('button', { name: 'Modifica Vano B1' }));
    const rows = screen.getByLabelText('File (davanti → fondo)');
    await user.clear(rows);
    await user.type(rows, '1');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    expect(
      await screen.findByText('Vano B1 aggiornato. 1 box spostate «Fuori dall’armadio».'),
    ).toBeInTheDocument();
    expect(await db.boxes.get('RI4Z')).toMatchObject({ compartmentId: null });
  });

  it('blocks deleting a compartment that contains boxes', async () => {
    const user = userEvent.setup();
    renderApp('/vani');
    await user.click(await screen.findByRole('button', { name: 'Elimina Vano A3' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('l’eliminazione verrà bloccata');
    await user.click(within(dialog).getByRole('button', { name: 'Elimina' }));
    expect(
      await screen.findByText(/Impossibile eliminare Vano A3: contiene 3 box/),
    ).toBeInTheDocument();
    expect(await db.compartments.count()).toBe(12);
  });

  it('adds, validates, reorders and deletes an empty compartment', async () => {
    const user = userEvent.setup();
    renderApp('/vani');
    await user.click(await screen.findByRole('button', { name: 'Aggiungi vano' }));
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Scrivi un nome.');
    await user.type(screen.getByLabelText('Nome'), 'Vano terra');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByText('Vano terra aggiunto.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByTestId('compartment-row')).toHaveLength(13));
    await user.click(screen.getByRole('button', { name: 'Sposta su Vano terra' }));
    await waitFor(() =>
      expect(screen.getAllByTestId('compartment-row')[11]).toHaveTextContent('Vano terra'),
    );
    await user.click(screen.getByRole('button', { name: 'Elimina Vano terra' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Elimina' }));
    expect(await screen.findByText('Vano terra eliminato.')).toBeInTheDocument();
  });
});

describe('StatsPage', () => {
  it('shows counts, stale boxes, moves and warnings', async () => {
    await db.boxes.update('JE5H', { updatedAt: 0 });
    await db.boxes.update('NE9V', { frequency: 'daily' });
    await db.moveLogs.bulkAdd([
      { id: '1', boxId: 'NE9V', from: 'a', to: 'b', at: 1 },
      { id: '2', boxId: 'NE9V', from: 'b', to: 'a', at: 2 },
    ]);
    renderApp('/statistiche');
    expect(await screen.findByText('96 capi in totale')).toBeInTheDocument();
    expect(screen.getByText(/— aggiornata/).parentElement).toHaveTextContent('D1·1 Jeans 1');
    expect(screen.getByText('A3·2 Neve: 2 spostamenti')).toBeInTheDocument();
    expect(screen.getAllByText(/uso quotidiano non davanti/).length).toBeGreaterThan(0);
  });

  it('shows empty states', async () => {
    await db.boxes.update('LF8D', { frequency: 'weekly' });
    renderApp('/statistiche');
    expect(await screen.findByText(/Nessuna: tutte aggiornate/)).toBeInTheDocument();
    expect(screen.getByText('Nessuno spostamento registrato.')).toBeInTheDocument();
    expect(screen.getByText('Nessun avviso attivo.')).toBeInTheDocument();
  });
});

describe('BackupSection', () => {
  const upload = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
    const file = new File([text], 'backup.json', { type: 'application/json' });
    await user.upload(screen.getByTestId('import-input'), file);
  };

  it('previews counts and imports in replace mode after confirmation', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const backup = await exportBackup(db);
    await db.garments.bulkDelete(['JE5H-1-1', 'JE5H-1-2']);
    renderApp('/impostazioni');
    await screen.findByText('Backup');
    await upload(user, JSON.stringify(backup));
    const preview = await screen.findByTestId('import-preview');
    expect(preview).toHaveTextContent(
      'Contiene: 12 vani, 12 box, 96 capi, 0 foto, 0 spostamenti di box, 0 movimenti dei capi.',
    );
    await user.click(within(preview).getByRole('radio', { name: /Sostituisci/ }));
    await user.click(within(preview).getByRole('button', { name: 'Importa' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Sostituisci' }),
    );
    expect(await screen.findByText('Backup importato.')).toBeInTheDocument();
    expect(await db.garments.where('location.boxId').equals('JE5H').count()).toBe(5);
  });

  it('shows validation errors for bad files', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderApp('/impostazioni');
    await screen.findByText('Backup');
    await upload(user, '{"app":"altro"}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Il file non è un backup di Armadio Smart.',
    );
  });

  it('merge mode imports directly', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const backup = await exportBackup(db);
    renderApp('/impostazioni');
    await screen.findByText('Backup');
    await upload(user, JSON.stringify(backup));
    await user.click(await screen.findByRole('button', { name: 'Importa' }));
    expect(await screen.findByText('Backup importato.')).toBeInTheDocument();
  });
});

describe('La tua altezza', () => {
  it('saves the height and the zones follow it', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp('/impostazioni');
    const field = await screen.findByLabelText('La tua altezza (cm)');
    expect(field).toHaveValue(173);
    await user.clear(field);
    await user.type(field, '50');
    await user.clear(field);
    await user.type(field, '200');
    await waitFor(async () =>
      expect((await db.meta.get('settings'))?.value).toMatchObject({ userHeightCm: 200 }),
    );
    unmount();
    // A2 (171–212 cm) is red for 173 cm, yellow for 200 cm.
    renderApp('/box/UI8W');
    await screen.findByTestId('box-position');
    await waitFor(() =>
      expect(screen.getByTestId('box-position')).toHaveTextContent(
        'Vano A2 · 171–212 cm da terra · zona gialla · davanti · nessuna box da spostare',
      ),
    );
  });
});
