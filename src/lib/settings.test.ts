import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, normalizeSettings } from './settings';

describe('normalizeSettings', () => {
  it('returns defaults for missing values', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('x')).toEqual(DEFAULT_SETTINGS);
  });
  it('keeps valid values and drops invalid ones', () => {
    expect(normalizeSettings({ staleDays: 30, winterMonths: [12, 1], summerMonths: [13] })).toEqual(
      {
        staleDays: 30,
        winterMonths: [12, 1],
        summerMonths: DEFAULT_SETTINGS.summerMonths,
        qrBaseUrl: '',
      },
    );
    expect(normalizeSettings({ qrBaseUrl: ' https://x/ ' }).qrBaseUrl).toBe('https://x/');
    expect(normalizeSettings({ staleDays: -1 }).staleDays).toBe(60);
    expect(normalizeSettings({ staleDays: 1.5 }).staleDays).toBe(60);
  });
});
