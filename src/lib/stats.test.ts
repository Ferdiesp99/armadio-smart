import { describe, expect, it } from 'vitest';
import { buildLegacyV2Data as buildSeedData } from '../test/legacySeed';
import { computeStats } from './stats';
import { DAY_MS } from './time';

const { boxes, garments: items, compartments } = buildSeedData(0);
const now = 100 * DAY_MS;

describe('computeStats', () => {
  it('counts pieces per box, sorted by pieces', () => {
    const s = computeStats(boxes, items, [], compartments, 60, 0);
    expect(s.totalPieces).toBe(8 + 8 + 15 + 5 + 1 + 2 + 1 + 12 + 8 + 8 + 8 + 5 + 5 + 10);
    expect(s.perBox[0]).toMatchObject({ box: { name: 'Calcio' }, kinds: 2, pieces: 20 });
    expect(s.perBox[1]).toMatchObject({ box: { name: 'Lavoro A' }, pieces: 20 });
    expect(s.perBox.at(-1)).toMatchObject({ box: { name: 'Riserva' }, kinds: 0, pieces: 0 });
  });

  it('lists stale boxes, oldest first', () => {
    const list = boxes.map((b, i) => ({ ...b, updatedAt: i < 2 ? (i + 1) * DAY_MS : now }));
    const s = computeStats(list, items, [], compartments, 60, now);
    expect(s.stale.map((b) => b.name)).toEqual(['Palestra', 'Calcio']);
  });

  it('ranks most moved boxes and ignores deleted ones', () => {
    const logs = [
      { id: '1', boxId: 'NE9V', from: 'a', to: 'b', at: 1 },
      { id: '2', boxId: 'NE9V', from: 'b', to: 'a', at: 2 },
      { id: '3', boxId: 'PA7K', from: 'a', to: 'b', at: 3 },
      { id: '4', boxId: 'GONE', from: 'a', to: 'b', at: 4 },
    ];
    const s = computeStats(boxes, items, logs, compartments, 60, 0);
    expect(s.mostMoved.map((m) => [m.box.name, m.moves])).toEqual([
      ['Neve', 2],
      ['Palestra', 1],
    ]);
  });

  it('includes active ergonomic warnings', () => {
    const list = boxes.map((b) => (b.name === 'Neve' ? { ...b, frequency: 'daily' as const } : b));
    const s = computeStats(list, items, [], compartments, 60, 0);
    expect(s.warnings.filter((w) => w.box.name === 'Neve')).toHaveLength(1);
    expect(s.warnings[0]?.box.name).toBe('Neve');
  });
});
