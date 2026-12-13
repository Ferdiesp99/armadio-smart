import { describe, expect, it } from 'vitest';
import { buildLegacyV2Data as buildSeedData } from '../test/legacySeed';
import type { Box } from '../db/types';
import {
  bestReachCompartment,
  ergonomicWarnings,
  lowestCompartment,
  warningsByBox,
} from './ergonomics';

const { boxes, compartments } = buildSeedData(0);
const set = (name: string, patch: Partial<Box>, list: Box[] = boxes) =>
  list.map((b) => (b.name === name ? { ...b, ...patch } : b));

describe('ergonomics', () => {
  it('identifies lowest and best-reach compartments', () => {
    expect(lowestCompartment(compartments)?.name).toBe('Vano basso');
    expect(bestReachCompartment(compartments)?.name).toBe('Vano medio');
    expect(lowestCompartment([])).toBeUndefined();
  });

  it('seed data has no warnings', () => {
    expect(ergonomicWarnings(boxes, compartments)).toEqual([]);
  });

  it('warns about a daily box at the back', () => {
    const list = set('Neve', { frequency: 'daily' });
    const w = ergonomicWarnings(list, compartments);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ kind: 'daily-at-back' });
    expect(w[0]!.message).toContain('spostarne 2');
  });

  it('warns about a daily box low when medium front holds a less frequent box', () => {
    const list = set('Lavoro A', { frequency: 'weekly' });
    const w = ergonomicWarnings(list, compartments);
    expect(w.map((x) => x.kind)).toEqual(['daily-too-low']);
    expect(w[0]!.message).toContain('Lavoro A');
  });

  it('warns when medium front is free', () => {
    const list = set('Lavoro A', { compartmentId: null, slot: null });
    const w = ergonomicWarnings(list, compartments);
    expect(w[0]!.message).toContain('libera');
  });

  it('ignores boxes outside and non-daily boxes', () => {
    const list = set(
      'Pigiami',
      { compartmentId: null, slot: null },
      set('Lavoro A', { frequency: 'rare' }),
    );
    expect(ergonomicWarnings(list, compartments)).toEqual([]);
  });

  it('a daily box at the back of the low compartment gets both warnings', () => {
    const list = set('Riserva', { frequency: 'daily' }, set('Lavoro A', { frequency: 'rare' }));
    const map = warningsByBox(ergonomicWarnings(list, compartments));
    expect(
      map
        .get('RI4Z')
        ?.map((w) => w.kind)
        .sort(),
    ).toEqual(['daily-at-back', 'daily-too-low']);
  });

  it('single-slot compartments never warn about the back', () => {
    const comps = compartments.map((c) => ({ ...c, rows: 1, cols: 1, slots: 1 }));
    const list = boxes
      .filter((b) => b.slot?.row === 0)
      .map((b) => ({ ...b, frequency: 'daily' as const }));
    expect(ergonomicWarnings(list, comps).filter((w) => w.kind === 'daily-at-back')).toEqual([]);
  });

  it('ignores boxes in unknown compartments', () => {
    const list = [{ ...boxes[0]!, compartmentId: 'NOPE' }];
    expect(ergonomicWarnings(list, compartments)).toEqual([]);
  });
});
