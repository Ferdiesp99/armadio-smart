import { describe, expect, it } from 'vitest';
import { installBannerKind } from './installBanner';
import { DAY_MS } from './time';

const base = {
  standalone: false,
  ios: false,
  canPrompt: false,
  dismissedAt: null,
  now: 100 * DAY_MS,
};

describe('installBannerKind', () => {
  it('explains the steps on iOS Safari', () => {
    expect(installBannerKind({ ...base, ios: true })).toBe('ios');
  });
  it('uses the native prompt where available', () => {
    expect(installBannerKind({ ...base, canPrompt: true })).toBe('prompt');
  });
  it('shows nothing without a way to install', () => {
    expect(installBannerKind(base)).toBeNull();
  });
  it('never shows once installed', () => {
    expect(installBannerKind({ ...base, ios: true, standalone: true })).toBeNull();
  });
  it('stays hidden for 14 days after "Non ora"', () => {
    const dismissedAt = base.now - 13 * DAY_MS;
    expect(installBannerKind({ ...base, ios: true, dismissedAt })).toBeNull();
    expect(installBannerKind({ ...base, ios: true, dismissedAt: base.now - 14 * DAY_MS })).toBe(
      'ios',
    );
  });
});
