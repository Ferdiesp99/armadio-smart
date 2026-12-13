import type { Box } from '../db/types';

/** Public address used when neither the settings nor the build define one. */
export const DEFAULT_PUBLIC_URL = 'https://armadio-smart.pages.dev/';

/**
 * Base URL printed in every QR: the address saved in the settings, else the build variable
 * `VITE_PUBLIC_URL`, else the default. Never the address the app happens to be opened from,
 * so printed labels keep working for ever.
 */
export function resolvePublicUrl(saved: string, buildUrl?: string): string {
  return (
    (saved ? normalizeBaseUrl(saved) : null) ??
    (buildUrl ? normalizeBaseUrl(buildUrl) : null) ??
    DEFAULT_PUBLIC_URL
  );
}

/** URL encoded in a box QR: `<base>#/box/<id>`. It never changes when the box moves. */
export function boxUrl(base: string, boxId: string): string {
  return `${base}#/box/${encodeURIComponent(boxId)}`;
}

export type ScanResult = { kind: 'box'; boxId: string } | { kind: 'unknown'; text: string };

/** Label without separators: "D1·0", "d1 0", "D1.0" all become "D10". */
const compactLabel = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, '');

/** Finds a box by id or label, case-insensitively; labels also without the "·". */
export function findBox(input: string, boxes: readonly Box[]): Box | undefined {
  const key = input.trim().toUpperCase();
  if (!key) return undefined;
  const compact = compactLabel(key);
  return (
    boxes.find((b) => b.id.toUpperCase() === key) ??
    boxes.find((b) => b.label.toUpperCase() === key) ??
    (compact ? boxes.find((b) => compactLabel(b.label) === compact) : undefined)
  );
}

/**
 * Interprets the text read from a QR. Accepts the app URL (from any origin, so labels printed
 * on another device still work), a bare box id or a label.
 */
export function parseScannedText(text: string, boxes: readonly Box[]): ScanResult {
  const trimmed = text.trim();
  const box = findBox(boxIdFromText(trimmed), boxes);
  return box ? { kind: 'box', boxId: box.id } : { kind: 'unknown', text: trimmed };
}

/**
 * The box id inside a scanned text: from `…#/box/<id>` (any origin, port or path, also
 * `…/box/<id>` without the hash), otherwise the text itself (a typed id or label).
 * Broken percent-encoding never throws.
 */
export function boxIdFromText(text: string): string {
  const trimmed = text.trim();
  const m = /(?:#\/?|\/)box\/([^/?#&\s]+)/i.exec(trimmed);
  if (!m?.[1]) return trimmed;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

export type CameraErrorKind = 'permission' | 'no-camera' | 'insecure' | 'in-use' | 'other';

/** Maps getUserMedia errors to user-facing categories. */
export function classifyCameraError(err: unknown): CameraErrorKind {
  const name = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'permission';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'no-camera';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'in-use';
    case 'InsecureContextError':
      return 'insecure';
    default:
      return 'other';
  }
}

/** True for hosts that exist only on this computer or on the home network. */
export function isLocalOrPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '0.0.0.0') {
    return true;
  }
  if (h === '::1' || /^f[cd][0-9a-f]{2}:/.test(h) || h.startsWith('fe80:')) return true;
  const ip = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(h);
  if (!ip) return false;
  const a = Number(ip[1]);
  const b = Number(ip[2]);
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

/**
 * True when the app is opened from a local or private address that is not the public one:
 * the printed labels will open the public address, not this one.
 */
export function labelsPointElsewhere(currentOrigin: string, publicUrl: string): boolean {
  try {
    const current = new URL(currentOrigin);
    return isLocalOrPrivateHost(current.hostname) && new URL(publicUrl).origin !== current.origin;
  } catch {
    return false;
  }
}

/** Normalizes a user-entered base URL: requires http(s), drops hash and query. */
export function normalizeBaseUrl(input: string): string | null {
  try {
    const u = new URL(input.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return `${u.origin}${u.pathname}`;
  } catch {
    return null;
  }
}
