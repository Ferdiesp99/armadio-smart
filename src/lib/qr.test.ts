import { describe, expect, it } from 'vitest';
import { buildSeedData } from '../db/seedData';
import {
  appBaseUrl,
  boxUrl,
  classifyCameraError,
  findBox,
  isLocalOnlyUrl,
  normalizeBaseUrl,
  parseScannedText,
} from './qr';

const { boxes } = buildSeedData(0);

describe('qr', () => {
  it('builds stable box URLs', () => {
    const base = appBaseUrl({ origin: 'https://192.168.1.5:5173', pathname: '/' });
    expect(boxUrl(base, 'JE5H')).toBe('https://192.168.1.5:5173/#/box/JE5H');
    expect(boxUrl(appBaseUrl({ origin: 'https://x.it', pathname: '/armadio/' }), 'A B')).toBe(
      'https://x.it/armadio/#/box/A%20B',
    );
  });

  it('parses app URLs from any origin, ids and labels', () => {
    expect(parseScannedText('https://other.host/#/box/JE5H', boxes)).toEqual({
      kind: 'box',
      boxId: 'JE5H',
    });
    expect(parseScannedText('http://localhost:4173/sub/#/box/je5h?x=1', boxes)).toEqual({
      kind: 'box',
      boxId: 'JE5H',
    });
    expect(parseScannedText(' je5h ', boxes)).toEqual({ kind: 'box', boxId: 'JE5H' });
    expect(parseScannedText('b2', boxes)).toEqual({ kind: 'box', boxId: 'JE5H' });
  });

  it('reports unknown codes', () => {
    expect(parseScannedText('https://example.com/#/box/ZZZZ', boxes)).toEqual({
      kind: 'unknown',
      text: 'https://example.com/#/box/ZZZZ',
    });
    expect(parseScannedText('8001234567890', boxes).kind).toBe('unknown');
    expect(findBox('  ', boxes)).toBeUndefined();
  });

  it('classifies camera errors', () => {
    expect(classifyCameraError({ name: 'NotAllowedError' })).toBe('permission');
    expect(classifyCameraError({ name: 'NotFoundError' })).toBe('no-camera');
    expect(classifyCameraError({ name: 'OverconstrainedError' })).toBe('no-camera');
    expect(classifyCameraError({ name: 'NotReadableError' })).toBe('in-use');
    expect(classifyCameraError({ name: 'InsecureContextError' })).toBe('insecure');
    expect(classifyCameraError(new Error('x'))).toBe('other');
    expect(classifyCameraError(null)).toBe('other');
  });
});

describe('base url helpers', () => {
  it('detects local-only addresses', () => {
    expect(isLocalOnlyUrl('http://localhost:5173/')).toBe(true);
    expect(isLocalOnlyUrl('http://127.0.0.1/')).toBe(true);
    expect(isLocalOnlyUrl('https://192.168.1.5:5173/')).toBe(false);
    expect(isLocalOnlyUrl('nonsense')).toBe(true);
  });
  it('normalizes user input', () => {
    expect(normalizeBaseUrl(' https://192.168.1.5:5173/app/?x=1#/box/A ')).toBe(
      'https://192.168.1.5:5173/app/',
    );
    expect(normalizeBaseUrl('ftp://x')).toBeNull();
    expect(normalizeBaseUrl('ciao')).toBeNull();
  });
});
