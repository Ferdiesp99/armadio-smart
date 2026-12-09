import { describe, expect, it } from 'vitest';
import { chunk, qrMatrix } from './qrSvg';

describe('qrMatrix', () => {
  it('builds a square path with quiet zone', () => {
    const m = qrMatrix('https://192.168.1.10:5173/#/box/JE5H');
    expect(m.size).toBeGreaterThanOrEqual(25 + 4);
    expect(m.path).toMatch(/^M\d+ \d+h1v1h-1z/);
    // Finder pattern top-left corner is always dark.
    expect(m.path.startsWith('M2 2h1v1h-1z')).toBe(true);
  });
  it('different texts give different codes', () => {
    expect(qrMatrix('a').path).not.toBe(qrMatrix('b').path);
  });
});

describe('chunk', () => {
  it('splits into pages', () => {
    expect(chunk([1, 2, 3, 4, 5, 6, 7, 8, 9], 8)).toEqual([[1, 2, 3, 4, 5, 6, 7, 8], [9]]);
    expect(chunk([], 8)).toEqual([]);
  });
});
