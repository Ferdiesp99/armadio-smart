import { describe, expect, it } from 'vitest';
import { buildSeedData } from '../db/seedData';
import {
  boxIdFromText,
  boxUrl,
  classifyCameraError,
  DEFAULT_PUBLIC_URL,
  findBox,
  isLocalOrPrivateHost,
  labelsPointElsewhere,
  normalizeBaseUrl,
  parseScannedText,
  resolvePublicUrl,
} from './qr';

const { boxes } = buildSeedData(0);

describe('qr', () => {
  it('builds stable box URLs', () => {
    expect(boxUrl('https://armadio-smart.pages.dev/', 'JE5H')).toBe(
      'https://armadio-smart.pages.dev/#/box/JE5H',
    );
    expect(boxUrl('https://x.it/armadio/', 'A B')).toBe('https://x.it/armadio/#/box/A%20B');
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
    expect(parseScannedText('d1·1', boxes)).toEqual({ kind: 'box', boxId: 'JE5H' });
    expect(parseScannedText('D1 1', boxes)).toEqual({ kind: 'box', boxId: 'JE5H' });
    expect(parseScannedText('d1.1', boxes)).toEqual({ kind: 'box', boxId: 'JE5H' });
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

describe('public url', () => {
  it('prefers the saved address, then the build variable, then the default', () => {
    expect(resolvePublicUrl('https://mio.example/armadio?x=1', 'https://build.dev')).toBe(
      'https://mio.example/armadio',
    );
    expect(resolvePublicUrl('', 'https://build.dev')).toBe('https://build.dev/');
    expect(resolvePublicUrl('', undefined)).toBe(DEFAULT_PUBLIC_URL);
    expect(resolvePublicUrl('non valido', 'neanche questo')).toBe(DEFAULT_PUBLIC_URL);
    expect(DEFAULT_PUBLIC_URL).toBe('https://armadio-smart.pages.dev/');
  });

  it.each([
    ['localhost', true],
    ['app.localhost', true],
    ['armadio.local', true],
    ['127.0.0.1', true],
    ['10.0.0.8', true],
    ['172.16.0.1', true],
    ['172.31.255.1', true],
    ['172.32.0.1', false],
    ['192.168.1.10', true],
    ['169.254.3.4', true],
    ['[::1]', true],
    ['[fd12:3456::1]', true],
    ['[fe80::1]', true],
    ['8.8.8.8', false],
    ['armadio-smart.pages.dev', false],
    ['[2001:db8::1]', false],
  ])('isLocalOrPrivateHost(%s) = %s', (host, expected) => {
    expect(isLocalOrPrivateHost(host)).toBe(expected);
  });

  it('warns only when a local or private origin differs from the public one', () => {
    const pub = 'https://armadio-smart.pages.dev/';
    expect(labelsPointElsewhere('https://192.168.1.10:4173', pub)).toBe(true);
    expect(labelsPointElsewhere('http://localhost:5173', pub)).toBe(true);
    expect(labelsPointElsewhere('https://armadio-smart.pages.dev', pub)).toBe(false);
    expect(labelsPointElsewhere('https://altro.pages.dev', pub)).toBe(false);
    expect(labelsPointElsewhere('https://192.168.1.10:4173', 'https://192.168.1.10:4173/')).toBe(
      false,
    );
    expect(labelsPointElsewhere('nonsense', pub)).toBe(false);
  });
});

describe('boxIdFromText', () => {
  it.each([
    ['https://armadio-smart.pages.dev/#/box/JE5H', 'JE5H'],
    ['https://192.168.1.10:4173/#/box/JE5H', 'JE5H'],
    ['http://10.0.0.2:5173/#/box/JE5H?x=1', 'JE5H'],
    ['http://localhost:4173/sub/dir/#/box/JE5H/', 'JE5H'],
    ['https://[fd00::1]:8443/#/box/JE5H', 'JE5H'],
    ['HTTPS://ESEMPIO.IT/#/BOX/JE5H', 'JE5H'],
    ['https://esempio.it/box/JE5H', 'JE5H'],
    ['https://esempio.it/#box/JE5H', 'JE5H'],
    ['https://x.it/#/box/A%20B', 'A B'],
    ['https://x.it/#/box/%E0%A4%A', '%E0%A4%A'],
    ['https://x.it/#/box/', 'https://x.it/#/box/'],
    ['http://', 'http://'],
    ['  je5h  ', 'je5h'],
    ['B2', 'B2'],
  ])('%s → %s', (text, id) => {
    expect(boxIdFromText(text)).toBe(id);
  });

  it('malformed URLs never throw in the scanner', () => {
    expect(parseScannedText('https://x.it/#/box/%E0%A4%A', boxes).kind).toBe('unknown');
    expect(parseScannedText('https://192.168.1.10:4173/#/box/je5h', boxes)).toEqual({
      kind: 'box',
      boxId: 'JE5H',
    });
  });
});

describe('base url helpers', () => {
  it('normalizes user input', () => {
    expect(normalizeBaseUrl(' https://192.168.1.5:5173/app/?x=1#/box/A ')).toBe(
      'https://192.168.1.5:5173/app/',
    );
    expect(normalizeBaseUrl('ftp://x')).toBeNull();
    expect(normalizeBaseUrl('ciao')).toBeNull();
  });
});
