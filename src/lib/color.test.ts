import { describe, expect, it } from 'vitest';
import { contrastRatio, luminance, readableTextColor } from './color';

describe('color', () => {
  it('computes WCAG luminance and contrast', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(luminance('#000000')).toBe(0);
    expect(luminance('nope')).toBe(0);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21);
  });
  it('picks a readable text color', () => {
    expect(readableTextColor('#1e3a5f')).toBe('#ffffff');
    expect(readableTextColor('#0ea5e9')).toBe('#000000');
    expect(readableTextColor('#16a34a')).toBe('#000000');
    expect(readableTextColor('#e11d48')).toBe('#ffffff');
  });
});
