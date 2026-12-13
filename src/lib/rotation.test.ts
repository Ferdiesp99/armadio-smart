import { describe, expect, it } from 'vitest';
import { buildLegacyV2Data as buildSeedData } from '../test/legacySeed';
import type { Box } from '../db/types';
import { seasonForMonth, suggestRotations, toggleMonth } from './rotation';
import { DEFAULT_SETTINGS } from './settings';
import { planMove } from './positions';

const { boxes, compartments } = buildSeedData(0);
const months = DEFAULT_SETTINGS;
const DEC = new Date(2026, 11, 9);
const JUL = new Date(2026, 6, 15);
const APR = new Date(2026, 3, 15);
const set = (patches: Record<string, Partial<Box>>, list: Box[] = boxes) =>
  list.map((b) => (patches[b.name] ? { ...b, ...patches[b.name] } : b));
const run = (list: Box[], date: Date) => suggestRotations(list, compartments, months, date);

describe('seasonForMonth', () => {
  it('maps months with defaults (nov–mar winter, may–sep summer)', () => {
    expect([1, 3, 4, 5, 9, 10, 11, 12].map((m) => seasonForMonth(m, months))).toEqual([
      'winter',
      'winter',
      null,
      'summer',
      'summer',
      null,
      'winter',
      'winter',
    ]);
  });
  it('winter wins on overlap', () => {
    expect(seasonForMonth(4, { winterMonths: [4], summerMonths: [4] })).toBe('winter');
  });
});

describe('suggestRotations', () => {
  it('1. seed in December: bring "Uscita invernale" forward (fallback swap with a weekly box)', () => {
    const s = run(boxes, DEC);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({
      kind: 'forward',
      boxId: 'UI8W',
      title: 'Inverno: porta «Uscita invernale» più avanti',
      otherBoxId: 'CA3M',
      detail: 'Scambio con «Calcio» (Vano alto → centro)',
    });
  });

  it('2. rare seasonal boxes (snow gear) are not brought forward', () => {
    expect(run(boxes, DEC).some((x) => x.boxId === 'NE9V')).toBe(false);
  });

  it('3. seed in July: nothing to do (winter boxes already at the back)', () => {
    expect(run(boxes, JUL)).toEqual([]);
  });

  it('4. transition months give no suggestions', () => {
    const list = set({
      Neve: { slot: { row: 0, col: 0 } },
      Palestra: { slot: { row: 2, col: 0 } },
    });
    expect(run(list, APR)).toEqual([]);
  });

  it('5. out of season at the front → move to the back of the same compartment', () => {
    const list = set({
      'Uscita invernale': { slot: { row: 0, col: 0 } },
      'Lavoro A': { slot: { row: 2, col: 0 } },
    });
    const s = run(list, JUL);
    expect(s).toEqual([
      expect.objectContaining({
        kind: 'to-back',
        boxId: 'UI8W',
        target: { compartmentId: 'VMEDIO', slot: { row: 2, col: 0 } },
        otherBoxId: 'LA4X',
        title: 'Estate: porta «Uscita invernale» in fondo',
      }),
    ]);
  });

  it('6. out of season in the middle → to the back too', () => {
    const list = set({ Neve: { slot: { row: 1, col: 0 } }, Calcio: { slot: { row: 2, col: 0 } } });
    expect(run(list, JUL)[0]).toMatchObject({ kind: 'to-back', boxId: 'NE9V', otherBoxId: 'CA3M' });
  });

  it('7. out of season: prefers a free back slot elsewhere over swapping with another out-of-season box', () => {
    // Vano alto: Neve in front, Uscita invernale at the back; Riserva removed → Vano basso back free.
    const list = set({
      Neve: { slot: { row: 0, col: 0 } },
      Palestra: { compartmentId: null, slot: null },
      'Uscita invernale': { compartmentId: 'VALTO', slot: { row: 2, col: 0 } },
      Riserva: { compartmentId: null, slot: null },
      'Lavoro B': { slot: { row: 2, col: 0 } },
    });
    const s = run(list, JUL).find((x) => x.boxId === 'NE9V');
    expect(s).toMatchObject({ target: { compartmentId: 'VBASSO', slot: { row: 2, col: 0 } } });
    expect(s?.otherBoxId).toBeUndefined();
  });

  it('8. in season at the back → swap with a rare box in front/middle of the same compartment', () => {
    const list = set({ Calcio: { frequency: 'rare' } });
    const s = run(list, DEC);
    expect(s[0]).toMatchObject({ boxId: 'UI8W', otherBoxId: 'CA3M', kind: 'forward' });
  });

  it('9. in season and out of season boxes in the same compartment: one swap fixes both', () => {
    const list = set({ 'Lavoro B': { season: 'summer', frequency: 'seasonal' } });
    const s = run(list, DEC);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({
      kind: 'to-back',
      boxId: 'LB6R',
      otherBoxId: 'UI8W',
      detail: 'Scambio con «Uscita invernale» (Vano medio → fondo)',
    });
  });

  it('10. in season: a free middle slot is used directly', () => {
    const list = set({ 'Lavoro B': { compartmentId: null, slot: null } });
    const s = run(list, DEC);
    expect(s[0]).toMatchObject({
      target: { compartmentId: 'VMEDIO', slot: { row: 1, col: 0 } },
      detail: 'Sposta in Vano medio → centro (libera)',
    });
    expect(s[0]!.otherBoxId).toBeUndefined();
  });

  it('11. no candidates → no suggestion', () => {
    const list = set({ Calcio: { frequency: 'daily' }, Jeans: { frequency: 'daily' } });
    expect(run(list, DEC)).toEqual([]);
  });

  it('12. summer box in summer at the back is brought forward', () => {
    const list = set({ Riserva: { season: 'summer', frequency: 'seasonal', name: 'Mare' } });
    const s = run(list, JUL);
    expect(s[0]).toMatchObject({ boxId: 'RI4Z', title: 'Estate: porta «Mare» più avanti' });
  });

  it('13. a box is never used by two suggestions', () => {
    const list = set({
      Riserva: { season: 'winter', frequency: 'seasonal' },
    });
    const s = run(list, DEC);
    const ids = s.flatMap((x) => [x.boxId, x.otherBoxId].filter(Boolean));
    expect(new Set(ids).size).toBe(ids.length);
    expect(s).toHaveLength(2);
  });

  it('14. ignores boxes outside the wardrobe and all-season boxes', () => {
    const list = set({ 'Uscita invernale': { compartmentId: null, slot: null } });
    expect(run(list, DEC)).toEqual([]);
  });

  it('15. every suggestion is a valid move plan', () => {
    const list = set({
      'Uscita invernale': { slot: { row: 0, col: 0 } },
      'Lavoro A': { slot: { row: 2, col: 0 } },
    });
    for (const s of [...run(boxes, DEC), ...run(list, JUL)]) {
      const src = s.kind === 'to-back' ? list : boxes;
      const plan = planMove(s.boxId, s.target, src, compartments);
      expect(plan.kind).not.toBe('noop');
    }
  });
});

describe('toggleMonth', () => {
  it('adds, removes and keeps seasons disjoint', () => {
    expect(toggleMonth(months, 'winter', 4)).toEqual({
      winterMonths: [1, 2, 3, 4, 11, 12],
      summerMonths: [5, 6, 7, 8, 9],
    });
    expect(toggleMonth(months, 'winter', 12).winterMonths).toEqual([1, 2, 3, 11]);
    expect(toggleMonth(months, 'summer', 3)).toEqual({
      winterMonths: [1, 2, 11, 12],
      summerMonths: [3, 5, 6, 7, 8, 9],
    });
  });
});
