import { describe, expect, it } from 'vitest';
import { labelFontSize } from './labels';

describe('labelFontSize', () => {
  it('keeps short codes large and shrinks longer ones to fit next to the QR', () => {
    expect(labelFontSize('N1')).toBe('19mm');
    expect(labelFontSize('D1·0')).toBe('15mm');
    expect(labelFontSize('G·0A')).toBe('15mm');
    expect(labelFontSize('V12·1')).toBe('12mm');
    expect(labelFontSize('V12·1B')).toBe('10mm');
  });
});
