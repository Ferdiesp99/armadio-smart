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
        userHeightCm: 173,
        qrBaseUrl: '',
      },
    );
    expect(normalizeSettings({ qrBaseUrl: ' https://x/ ' }).qrBaseUrl).toBe('https://x/');
    expect(normalizeSettings({ staleDays: -1 }).staleDays).toBe(60);
    expect(normalizeSettings({ staleDays: 1.5 }).staleDays).toBe(60);
  });

  it('keeps a plausible user height, rounded', () => {
    expect(normalizeSettings({ userHeightCm: 181.6 }).userHeightCm).toBe(182);
    expect(normalizeSettings({ userHeightCm: 100 }).userHeightCm).toBe(100);
    expect(normalizeSettings({ userHeightCm: 230 }).userHeightCm).toBe(230);
    expect(normalizeSettings({ userHeightCm: 99 }).userHeightCm).toBe(173);
    expect(normalizeSettings({ userHeightCm: 231 }).userHeightCm).toBe(173);
    expect(normalizeSettings({ userHeightCm: '180' }).userHeightCm).toBe(173);
    expect(normalizeSettings({ userHeightCm: NaN }).userHeightCm).toBe(173);
  });
});
