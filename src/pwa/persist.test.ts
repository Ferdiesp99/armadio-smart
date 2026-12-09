import { describe, expect, it, vi } from 'vitest';
import { getPersistence, requestPersistence } from './persist';

const storage = (persisted: boolean, persist: boolean | Error) => ({
  persisted: vi.fn(async () => persisted),
  persist: vi.fn(async () => {
    if (persist instanceof Error) throw persist;
    return persist;
  }),
});

describe('persistent storage', () => {
  it('asks only when not already persistent', async () => {
    const s = storage(true, false);
    expect(await requestPersistence(s)).toBe('granted');
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('reports what the browser answers', async () => {
    expect(await requestPersistence(storage(false, true))).toBe('granted');
    expect(await requestPersistence(storage(false, false))).toBe('denied');
    expect(await requestPersistence(storage(false, new Error('nope')))).toBe('denied');
  });
  it('falls back when the API is missing', async () => {
    expect(await requestPersistence(undefined)).toBe('unsupported');
    expect(await getPersistence(undefined)).toBe('unsupported');
  });
  it('reads the current state', async () => {
    expect(await getPersistence(storage(true, false))).toBe('granted');
    expect(await getPersistence(storage(false, false))).toBe('denied');
  });
});
