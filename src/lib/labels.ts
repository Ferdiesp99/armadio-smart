import type { Frequency, Season } from '../db/types';

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  daily: 'Quotidiana',
  weekly: 'Settimanale',
  seasonal: 'Stagionale',
  rare: 'Rara',
};

export const SEASON_LABEL: Record<Season, string> = {
  all: 'Tutto l’anno',
  winter: 'Inverno',
  summer: 'Estate',
};

/** Lower rank = used more often. */
export const FREQUENCY_RANK: Record<Frequency, number> = {
  daily: 0,
  weekly: 1,
  seasonal: 2,
  rare: 3,
};

export const FREQUENCIES: Frequency[] = ['daily', 'weekly', 'seasonal', 'rare'];
export const SEASONS: Season[] = ['all', 'winter', 'summer'];

/** The code ("D1·0") as large as it fits next to the QR. */
export function labelFontSize(label: string): string {
  if (label.length <= 3) return '19mm';
  if (label.length <= 4) return '15mm';
  if (label.length <= 5) return '12mm';
  return '10mm';
}
