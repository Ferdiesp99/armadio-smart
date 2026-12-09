import { describe, expect, it } from 'vitest';
import { DAY_MS, daysBetween, formatRelative, isStale } from './time';

const now = Date.UTC(2026, 11, 9, 12);

describe('time', () => {
  it('formats relative times in Italian', () => {
    expect(formatRelative(now, now)).toBe('oggi');
    expect(formatRelative(now - DAY_MS, now)).toBe('ieri');
    expect(formatRelative(now - 5 * DAY_MS, now)).toBe('5 giorni fa');
    expect(formatRelative(now - 31 * DAY_MS, now)).toBe('1 mese fa');
    expect(formatRelative(now - 70 * DAY_MS, now)).toBe('2 mesi fa');
    expect(formatRelative(now - 400 * DAY_MS, now)).toBe('1 anno fa');
    expect(formatRelative(now - 800 * DAY_MS, now)).toBe('2 anni fa');
    expect(formatRelative(now + DAY_MS, now)).toBe('oggi');
  });
  it('computes days and staleness', () => {
    expect(daysBetween(now - 2.5 * DAY_MS, now)).toBe(2);
    expect(isStale(now - 60 * DAY_MS, now, 60)).toBe(false);
    expect(isStale(now - 60 * DAY_MS - 1, now, 60)).toBe(true);
  });
});
