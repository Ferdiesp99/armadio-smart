import { DAY_MS } from './time';

export const INSTALL_BANNER_SNOOZE_DAYS = 14;

export type InstallBannerKind = 'ios' | 'prompt' | null;

/**
 * Which install banner to show: iOS instructions in Safari, the native prompt where the browser
 * offers it, nothing once installed or for 14 days after "Non ora".
 */
export function installBannerKind(o: {
  standalone: boolean;
  ios: boolean;
  canPrompt: boolean;
  dismissedAt: number | null;
  now: number;
}): InstallBannerKind {
  if (o.standalone) return null;
  if (o.dismissedAt !== null && o.now - o.dismissedAt < INSTALL_BANNER_SNOOZE_DAYS * DAY_MS) {
    return null;
  }
  if (o.ios) return 'ios';
  return o.canPrompt ? 'prompt' : null;
}
