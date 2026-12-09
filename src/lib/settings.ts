export interface AppSettings {
  /** Days after which a box is marked "da verificare". */
  staleDays: number;
  /** Months (1-12) considered winter / summer. */
  winterMonths: number[];
  summerMonths: number[];
  /** Base URL printed in QR codes; empty = the address the app is opened from. */
  qrBaseUrl: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  staleDays: 60,
  winterMonths: [11, 12, 1, 2, 3],
  summerMonths: [5, 6, 7, 8, 9],
  qrBaseUrl: '',
};

const isMonthList = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((m) => Number.isInteger(m) && m >= 1 && m <= 12);

/** Merges stored (possibly partial or invalid) settings with defaults. */
export function normalizeSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const staleDays =
    typeof r.staleDays === 'number' && Number.isInteger(r.staleDays) && r.staleDays > 0
      ? r.staleDays
      : DEFAULT_SETTINGS.staleDays;
  return {
    staleDays,
    winterMonths: isMonthList(r.winterMonths) ? r.winterMonths : DEFAULT_SETTINGS.winterMonths,
    summerMonths: isMonthList(r.summerMonths) ? r.summerMonths : DEFAULT_SETTINGS.summerMonths,
    qrBaseUrl: typeof r.qrBaseUrl === 'string' ? r.qrBaseUrl.trim() : '',
  };
}
