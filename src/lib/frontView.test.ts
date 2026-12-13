import { describe, expect, it } from 'vitest';
import { frontRect, frontViewLayout, nextZoom } from './frontView';
import { buildSeedData } from '../db/seedData';
import { buildLegacyV2Data } from '../test/legacySeed';

const { compartments } = buildSeedData(0);
const byId = (id: string) => compartments.find((c) => c.id === id)!;

describe('front view', () => {
  it('places compartments proportionally in the 148 × 260 module', () => {
    const d1 = frontRect(byId('D1'))!;
    expect(d1.left).toBeCloseTo((102 / 148) * 100);
    expect(d1.width).toBeCloseTo((44 / 148) * 100);
    expect(d1.top).toBeCloseTo(((260 - 123) / 260) * 100);
    expect(d1.height).toBeCloseTo((32 / 260) * 100);
    const g = frontRect(byId('G'))!;
    expect(g.left).toBeCloseTo((2 / 148) * 100);
    expect(g.width).toBeCloseTo((90 / 148) * 100);
  });

  it('keeps every part inside the module, nothing overlapping but G under the hanging zone', () => {
    const layout = frontViewLayout(compartments)!;
    expect(layout.aspect).toBeCloseTo(148 / 260);
    expect(layout.parts).toHaveLength(12);
    expect(layout.parts[0]?.compartment.id).toBe('GH');
    for (const { rect } of layout.parts) {
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.left + rect.width).toBeLessThanOrEqual(100);
      expect(rect.top).toBeGreaterThanOrEqual(0);
      expect(rect.top + rect.height).toBeLessThanOrEqual(layout.plinth.top + 1e-9);
    }
    const others = layout.parts.filter((p) => p.compartment.id !== 'GH');
    for (const a of others)
      for (const b of others) {
        if (a === b) continue;
        const overlap =
          a.rect.left < b.rect.left + b.rect.width &&
          b.rect.left < a.rect.left + a.rect.width &&
          a.rect.top < b.rect.top + b.rect.height &&
          b.rect.top < a.rect.top + a.rect.height;
        expect(overlap, `${a.compartment.id} / ${b.compartment.id}`).toBe(false);
      }
    expect(layout.railTop).toBeCloseTo((10 / 260) * 100);
    expect(layout.plinth.height).toBeCloseTo((17 / 260) * 100);
  });

  it('generic compartments have no front view', () => {
    expect(frontViewLayout(buildLegacyV2Data(0).compartments)).toBeNull();
    const noHanging = frontViewLayout(compartments.filter((c) => c.id !== 'GH'))!;
    expect(noHanging.railTop).toBeNull();
  });

  it('zooms in steps', () => {
    expect(nextZoom(1, 1)).toBe(1.5);
    expect(nextZoom(3, 1)).toBe(3);
    expect(nextZoom(1, -1)).toBe(1);
    expect(nextZoom(2, -1)).toBe(1.5);
    expect(nextZoom(9, -1)).toBe(2);
  });
});
