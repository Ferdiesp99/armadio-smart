import { describe, expect, it } from 'vitest';
import { normalizeName, parseItemInput } from './parseItem';

describe('parseItemInput', () => {
  it.each([
    ['maglie ×3', 'maglie', 3],
    ['maglie×3', 'maglie', 3],
    ['maglie x3', 'maglie', 3],
    ['maglie X3', 'maglie', 3],
    ['maglie x 3', 'maglie', 3],
    ['maglie *3', 'maglie', 3],
    ['maglie 3', 'maglie', 3],
    ['maglie', 'maglie', 1],
    ['maglie lavoro ×12', 'maglie lavoro', 12],
    ['jeans 10', 'jeans', 10],
    ['3 maglie', 'maglie', 3],
    ['3x maglie', 'maglie', 3],
    ['12 × calzini', 'calzini', 12],
    ['  felpe   per uscire   x5  ', 'felpe per uscire', 5],
    ['pigiami (pantalone + maglia) ×5', 'pigiami (pantalone + maglia)', 5],
    ['felpe 2024 x2', 'felpe 2024', 2],
    ['box x', 'box x', 1],
    ['taxi', 'taxi', 1],
  ])('%s → %s ×%i', (input, name, quantity) => {
    expect(parseItemInput(input)).toEqual({ name, quantity, tags: [] });
  });

  it('a lone number is a name, not a quantity', () => {
    expect(parseItemInput('3')).toEqual({ name: '3', quantity: 1, tags: [] });
  });

  it('clamps quantity to at least 1', () => {
    expect(parseItemInput('maglie x0')?.quantity).toBe(1);
  });

  it('extracts #tags', () => {
    expect(parseItemInput('maglie ×3 #estate #Sport #estate')).toEqual({
      name: 'maglie',
      quantity: 3,
      tags: ['estate', 'sport'],
    });
  });

  it('returns null without a name', () => {
    expect(parseItemInput('')).toBeNull();
    expect(parseItemInput('   ')).toBeNull();
    expect(parseItemInput('#solo')).toBeNull();
  });
});

describe('normalizeName', () => {
  it('ignores case, accents and spaces', () => {
    expect(normalizeName('  Felpè   Lavoro ')).toBe('felpe lavoro');
  });
});
