const NUMBER_WORDS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  due: 2,
  tre: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  nove: 9,
  dieci: 10,
  undici: 11,
  dodici: 12,
  tredici: 13,
  quattordici: 14,
  quindici: 15,
  sedici: 16,
  diciassette: 17,
  diciotto: 18,
  diciannove: 19,
  venti: 20,
  trenta: 30,
  quaranta: 40,
  cinquanta: 50,
};

/**
 * Adapts dictated text to the quick-add syntax: "tre maglie" → "3 maglie",
 * "maglie per tre" / "maglie per 3" → "maglie ×3", trailing "pezzi"/"paia" dropped.
 */
export function normalizeSpokenItem(text: string): string {
  let words = text
    .trim()
    .replace(/[.,;!?]+$/u, '')
    .split(/\s+/)
    .filter(Boolean);
  const num = (w: string | undefined) =>
    w === undefined ? undefined : /^\d{1,3}$/.test(w) ? Number(w) : NUMBER_WORDS[w.toLowerCase()];

  if (words.length >= 2 && ['pezzi', 'paia', 'pezzo'].includes(words.at(-1)!.toLowerCase())) {
    words = words.slice(0, -1);
  }
  const lastN = num(words.at(-1));
  if (
    words.length >= 3 &&
    lastN !== undefined &&
    ['per', 'x'].includes(words.at(-2)!.toLowerCase())
  ) {
    return `${words.slice(0, -2).join(' ')} ×${lastN}`;
  }
  if (words.length >= 2 && lastN !== undefined && !/^\d+$/.test(words.at(-1)!)) {
    return `${words.slice(0, -1).join(' ')} ×${lastN}`;
  }
  const firstN = num(words[0]);
  if (words.length >= 2 && firstN !== undefined) {
    return `${firstN} ${words.slice(1).join(' ')}`;
  }
  return words.join(' ');
}
