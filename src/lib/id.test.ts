import { describe, expect, it } from 'vitest';
import { ID_ALPHABET, shortId, uid, uniqueShortId } from './id';

describe('ids', () => {
  it('generates short readable ids', () => {
    const id = shortId();
    expect(id).toHaveLength(4);
    for (const ch of id) expect(ID_ALPHABET).toContain(ch);
    expect(id).not.toMatch(/[01OIL]/);
  });
  it('avoids taken ids and grows length on repeated collisions', () => {
    const always0 = () => 0;
    const taken = new Set([shortId(4, always0)]);
    expect(uniqueShortId(taken, always0)).toBe('22222');
  });
  it('uid is unique', () => {
    expect(uid()).not.toBe(uid());
  });
});
