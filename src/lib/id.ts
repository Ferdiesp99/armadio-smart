// Crockford-like alphabet without ambiguous characters (0/O, 1/I/L, U).
export const ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Random short id, e.g. "B7K2". `random` is injectable for tests. */
export function shortId(length = 4, random: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ID_ALPHABET[Math.floor(random() * ID_ALPHABET.length)];
  }
  return out;
}

/** Generates a short id that is not in `taken`, growing the length on repeated collisions. */
export function uniqueShortId(
  taken: ReadonlySet<string>,
  random: () => number = Math.random,
): string {
  let length = 4;
  for (let attempt = 0; ; attempt++) {
    const id = shortId(length, random);
    if (!taken.has(id)) return id;
    if (attempt > 0 && attempt % 20 === 0) length++;
  }
}

/** Long random id for internal records (items, logs). */
export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
