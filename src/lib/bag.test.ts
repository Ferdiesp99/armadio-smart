import { describe, expect, it } from 'vitest';
import { buildLegacyV2Data as buildSeedData } from '../test/legacySeed';
import { describeStep, planBag } from './bag';

const { boxes, compartments } = buildSeedData(0);
const steps = (p: ReturnType<typeof planBag>) =>
  p.compartments.map((c) => [c.compartment.name, c.steps.map((s) => `${s.kind}:${s.box.name}`)]);

describe('planBag', () => {
  it('Calcio: remove Palestra, take Calcio, put Palestra back', () => {
    const p = planBag(['CA3M'], boxes, compartments);
    expect(steps(p)).toEqual([
      ['Vano alto', ['remove:Palestra', 'take:Calcio', 'putBack:Palestra']],
    ]);
    expect(p.totalToMove).toBe(1);
  });

  it('front box: nothing to move', () => {
    const p = planBag(['PA7K'], boxes, compartments);
    expect(steps(p)).toEqual([['Vano alto', ['take:Palestra']]]);
    expect(p.totalToMove).toBe(0);
  });

  it('back box: two aside, put back in reverse order', () => {
    const p = planBag(['NE9V'], boxes, compartments);
    expect(steps(p)[0]![1]).toEqual([
      'remove:Palestra',
      'remove:Calcio',
      'take:Neve',
      'putBack:Calcio',
      'putBack:Palestra',
    ]);
    expect(p.totalToMove).toBe(2);
  });

  it('wanted boxes in front are taken, not moved aside', () => {
    const p = planBag(['PA7K', 'NE9V'], boxes, compartments);
    expect(steps(p)[0]![1]).toEqual([
      'take:Palestra',
      'remove:Calcio',
      'take:Neve',
      'putBack:Calcio',
    ]);
    expect(p.totalToMove).toBe(1);
  });

  it('several compartments, easiest first', () => {
    const p = planBag(['UI8W', 'JE5H'], boxes, compartments);
    expect(p.compartments.map((c) => [c.compartment.name, c.toMove])).toEqual([
      ['Vano basso', 1],
      ['Vano medio', 2],
    ]);
    expect(p.totalToMove).toBe(3);
  });

  it('boxes outside the wardrobe and unknown ids', () => {
    const list = boxes.map((b) =>
      b.name === 'Jeans' ? { ...b, compartmentId: null, slot: null } : b,
    );
    const p = planBag(['JE5H', 'NOPE'], list, compartments);
    expect(p.compartments).toEqual([]);
    expect(p.outside.map((b) => b.name)).toEqual(['Jeans']);
    expect(planBag([], boxes, compartments).totalToMove).toBe(0);
  });

  it('describes steps in Italian', () => {
    const p = planBag(['CA3M'], boxes, compartments);
    const c = p.compartments[0]!;
    expect(c.steps.map((s) => describeStep(s, c.compartment))).toEqual([
      'Togli «Palestra» (A1, davanti) e appoggiala da parte',
      'Apri «Calcio» (A2, centro) e prendi quello che serve',
      'Rimetti «Palestra» al suo posto (A1, davanti)',
    ]);
  });
});
