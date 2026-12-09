import { describe, expect, it } from 'vitest';
import { normalizeSpokenItem } from './spoken';
import { parseItemInput } from './parseItem';

describe('normalizeSpokenItem', () => {
  it.each([
    ['tre maglie', '3 maglie'],
    ['Dodici calzini', '12 calzini'],
    ['maglie per tre', 'maglie ×3'],
    ['maglie per 3', 'maglie ×3'],
    ['maglie x 4', 'maglie ×4'],
    ['calzini sei paia', 'calzini ×6'],
    ['maglie 3', 'maglie 3'],
    ['felpe per uscire', 'felpe per uscire'],
    ['una felpa.', '1 felpa'],
    ['jeans', 'jeans'],
    ['due', 'due'],
  ])('%s → %s', (spoken, expected) => {
    expect(normalizeSpokenItem(spoken)).toBe(expected);
  });

  it('feeds the quick-add parser', () => {
    expect(parseItemInput(normalizeSpokenItem('maglie lavoro per dieci'))).toEqual({
      name: 'maglie lavoro',
      quantity: 10,
      tags: [],
    });
  });
});
