import { useState } from 'react';
import { db } from '../db/schema';
import { useBackupStatus } from '../db/backupStatus';
import { shouldRemindBackup, SNOOZE_DAYS } from '../lib/backupReminder';
import { DAY_MS } from '../lib/time';
import { EXPORT_MESSAGE, exportBackupFile } from '../pwa/exportBackupFile';
import { useNow } from './useNow';

export const BACKUP_SNOOZE_KEY = 'armadio.backupReminderSnoozedUntil';

function readSnooze(): number | null {
  const v = Number(localStorage.getItem(BACKUP_SNOOZE_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Discreet banner after many changes or a long time without a backup. */
export function BackupReminder() {
  const status = useBackupStatus();
  const now = useNow();
  const [snoozedUntil, setSnoozedUntil] = useState(readSnooze);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (message) {
    return (
      <p
        role="status"
        className="mb-3 rounded-lg bg-green-50 p-2 text-sm text-green-800 print:hidden"
      >
        {message}
      </p>
    );
  }
  if (!status || !shouldRemindBackup({ ...status, now, snoozedUntil })) return null;

  const reason =
    status.lastBackupAt === null
      ? 'Non hai ancora fatto un backup.'
      : `${status.changes} modifiche dall’ultimo backup.`;

  return (
    <aside
      aria-label="Promemoria backup"
      data-testid="backup-reminder"
      className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2 pl-3 text-sm text-amber-900 print:hidden"
    >
      <span className="flex-1">{reason} I dati sono solo su questo telefono.</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void exportBackupFile(db)
            .then((r) => setMessage(EXPORT_MESSAGE[r]))
            .finally(() => setBusy(false));
        }}
        className="min-h-12 rounded-lg bg-brand-600 px-3 font-medium text-on-accent"
      >
        Fai backup ora
      </button>
      <button
        type="button"
        onClick={() => {
          const until = Date.now() + SNOOZE_DAYS * DAY_MS;
          localStorage.setItem(BACKUP_SNOOZE_KEY, String(until));
          setSnoozedUntil(until);
        }}
        className="min-h-12 px-2 font-medium"
      >
        Più tardi
      </button>
    </aside>
  );
}
