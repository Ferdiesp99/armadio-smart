import { describe, expect, it } from 'vitest';
import { buildSeedData } from '../db/seedData';
import { buildLegacyV2Data } from '../test/legacySeed';
import { buildScene, zoneBands } from './scene3d';
import { MODULE_CM } from './realWardrobe';

const { boxes, compartments } = buildSeedData(0);

describe('zoneBands', () => {
  it('covers the module height without gaps, for a 173 cm person', () => {
    const bands = zoneBands(173);
    expect(bands.map((b) => b.zone)).toEqual(['red', 'yellow', 'green', 'yellow', 'red']);
    expect(bands[0]!.from).toBe(0);
    expect(bands.at(-1)!.to).toBe(MODULE_CM.height);
    for (let i = 1; i < bands.length; i++) expect(bands[i]!.from).toBe(bands[i - 1]!.to);
    expect(bands[2]).toEqual({ zone: 'green', from: 86.5, to: 129.75 });
  });

  it('drops the red band on top when the person is taller than the module', () => {
    expect(zoneBands(270).map((b) => b.zone)).toEqual(['red', 'yellow', 'green', 'yellow']);
  });
});

describe('buildScene', () => {
  const scene = buildScene(compartments, boxes, 180)!;

  it('places every box of the wardrobe inside the module', () => {
    expect(scene.boxes).toHaveLength(12);
    for (const b of scene.boxes) {
      expect(b.x - b.w / 2).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w / 2).toBeLessThanOrEqual(MODULE_CM.width);
      expect(b.y - b.h / 2).toBeGreaterThanOrEqual(0);
      expect(b.y + b.h / 2).toBeLessThanOrEqual(MODULE_CM.height);
      expect(b.z + b.d / 2).toBeLessThanOrEqual(0);
      expect(b.z - b.d / 2).toBeGreaterThanOrEqual(-MODULE_CM.depth);
    }
  });

  it('puts boxes in their compartment, front row first, with the model size', () => {
    const at = (id: string) => scene.boxes.find((b) => b.box.id === id)!;
    // D1 (x 102–146, 91–123 cm): three small boxes one behind the other.
    const [front, middle, back] = ['LA4X', 'JE5H', 'JE7Q'].map(at);
    expect(front!.x).toBe(124);
    expect(front!.y).toBe(91 + 12.5);
    expect([front!.z, middle!.z, back!.z]).toEqual([-13.5, -39.5, -65.5]);
    expect(front!.row).toBe(0);
    // A2 holds large boxes.
    expect(at('UI8W')).toMatchObject({ w: 33, h: 38, d: 33 });
    // Every box stays below the top of its compartment.
    for (const b of scene.boxes) {
      const c = compartments.find((x) => x.id === b.box.compartmentId)!;
      expect(b.y + b.h / 2).toBeLessThanOrEqual(c.heightFromFloorCm[1]);
    }
  });

  it('spreads the columns of G side by side', () => {
    const list = boxes.map((b) =>
      b.id === 'PI2T'
        ? { ...b, compartmentId: 'G', slot: { row: 0, col: 0 } }
        : b.id === 'RI4Z'
          ? { ...b, compartmentId: 'G', slot: { row: 0, col: 1 } }
          : b,
    );
    const s = buildScene(compartments, list)!;
    const left = s.boxes.find((b) => b.box.id === 'PI2T')!;
    const right = s.boxes.find((b) => b.box.id === 'RI4Z')!;
    expect(left.x).toBe(24.5);
    expect(right.x).toBe(69.5);
    expect(right.x - left.x).toBeGreaterThanOrEqual(left.w);
  });

  it('draws pockets, drawers, rail, doors and the person from the data', () => {
    // A1, A2, A3, D1, D2, D3 on the right; G, B1, B2, B3 on the left.
    expect(scene.pockets).toHaveLength(10);
    const d1Pocket = scene.pockets.find((p) => p.y === (91 + 123) / 2)!;
    expect(d1Pocket).toMatchObject({ w: 39, d: 20 });
    expect(d1Pocket.x).toBe(146 - 39 / 2);
    expect(scene.drawers).toHaveLength(5);
    expect(scene.rail?.y).toBe(250);
    expect(scene.doors).toEqual([
      { hingeX: 0, width: 74, side: 1 },
      { hingeX: 148, width: 74, side: -1 },
    ]);
    expect(scene.person.height).toBe(180);
    expect(scene.panels.length).toBeGreaterThan(10);
  });

  it('ignores boxes outside and returns null for a wardrobe without a frame', () => {
    const list = boxes.map((b) =>
      b.id === 'NE9V' ? { ...b, compartmentId: null, slot: null } : b,
    );
    expect(buildScene(compartments, list)!.boxes).toHaveLength(11);
    const legacy = buildLegacyV2Data(0);
    expect(buildScene(legacy.compartments, legacy.boxes)).toBeNull();
  });
});
