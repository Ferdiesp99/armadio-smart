import type { ArmadioDB } from '../db/schema';
import { exportBackup } from '../db/backup';
import { exportPreUpdateBackup } from '../db/preUpdate';
import type { StoredBackup } from '../db/types';
import { markBackupDone } from '../db/backupStatus';
import { backupFileName } from '../lib/backup';
import { shareOrDownload, type DeliveryResult } from './share';

/** Builds the backup file, shares or downloads it and records the date of the backup. */
export async function exportBackupFile(db: ArmadioDB, now = new Date()): Promise<DeliveryResult> {
  const data = await exportBackup(db, now.getTime());
  const file = new File([JSON.stringify(data)], backupFileName(now), {
    type: 'application/json',
  });
  const result = await shareOrDownload(file, 'Backup Armadio Smart');
  if (result !== 'cancelled') await markBackupDone(db, now.getTime());
  return result;
}

export const EXPORT_MESSAGE: Record<DeliveryResult, string> = {
  shared: 'Backup condiviso. Controlla di averlo salvato (iCloud Drive, Google Drive, email…).',
  downloaded: 'Backup scaricato.',
  cancelled: 'Condivisione annullata: nessun backup salvato.',
};

/** Shares or downloads the automatic backup taken before the real-wardrobe update. */
export async function exportPreUpdateBackupFile(backup: StoredBackup): Promise<DeliveryResult> {
  const data = await exportPreUpdateBackup(backup);
  const name = backupFileName(new Date(backup.createdAt)).replace(
    '.json',
    '-pre-aggiornamento.json',
  );
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  return shareOrDownload(file, 'Backup pre-aggiornamento Armadio Smart');
}
