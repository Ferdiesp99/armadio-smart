export interface AppSettings {
  /** Days after which a box is marked "da verificare". */
  staleDays: number;
  /** Months (1-12) considered winter / summer. */
  winterMonths: number[];
  summerMonths: number[];
  /** Public address printed in the QR codes; empty = the build value `VITE_PUBLIC_URL`. */
  qrBaseUrl: string;
  /** Height of the person using the wardrobe (cm): sets the comfort zones. */
  userHeightCm: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  staleDays: 60,
  winterMonths: [11, 12, 1, 2, 3],
  summerMonths: [5, 6, 7, 8, 9],
  qrBaseUrl: '',
  userHeightCm: 173,
};

/** Accepted range for the user's height (cm). */
export const USER_HEIGHT_RANGE = [100, 230] as const;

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
    userHeightCm:
      typeof r.userHeightCm === 'number' &&
      Number.isFinite(r.userHeightCm) &&
      r.userHeightCm >= USER_HEIGHT_RANGE[0] &&
      r.userHeightCm <= USER_HEIGHT_RANGE[1]
        ? Math.round(r.userHeightCm)
        : DEFAULT_SETTINGS.userHeightCm,
  };
}
