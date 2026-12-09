import type { Box } from '../db/types';

/** Base URL of the app (origin + path, no hash), e.g. "https://192.168.1.5:5173/". */
export function appBaseUrl(location: Pick<Location, 'origin' | 'pathname'>): string {
  return `${location.origin}${location.pathname}`;
}

/** URL encoded in a box QR: `<base>#/box/<id>`. It never changes when the box moves. */
export function boxUrl(base: string, boxId: string): string {
  return `${base}#/box/${encodeURIComponent(boxId)}`;
}

export type ScanResult = { kind: 'box'; boxId: string } | { kind: 'unknown'; text: string };

/** Finds a box by id or label, case-insensitively. */
export function findBox(input: string, boxes: readonly Box[]): Box | undefined {
  const key = input.trim().toUpperCase();
  if (!key) return undefined;
  return (
    boxes.find((b) => b.id.toUpperCase() === key) ??
    boxes.find((b) => b.label.toUpperCase() === key)
  );
}

/**
 * Interprets the text read from a QR. Accepts the app URL (from any origin, so labels printed
 * on another device still work), a bare box id or a label.
 */
export function parseScannedText(text: string, boxes: readonly Box[]): ScanResult {
  const trimmed = text.trim();
  const m = /#\/box\/([^/?#\s]+)/.exec(trimmed);
  const candidate = m?.[1] ? decodeURIComponent(m[1]) : trimmed;
  const box = findBox(candidate, boxes);
  return box ? { kind: 'box', boxId: box.id } : { kind: 'unknown', text: trimmed };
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

/** True for addresses a phone on the network cannot reach. */
export function isLocalOnlyUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch {
    return true;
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
