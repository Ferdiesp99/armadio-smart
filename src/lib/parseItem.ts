export interface ParsedItem {
  name: string;
  quantity: number;
  tags: string[];
}

export const MAX_QUANTITY = 999;

/**
 * Parses a quick-add entry: "maglie ×3", "maglie x3", "maglie x 3", "maglie 3", "3 maglie",
 * "3x maglie", "maglie" (quantity 1). Words starting with "#" become tags.
 * Returns null when there is no name.
 */
export function parseItemInput(input: string): ParsedItem | null {
  const tags: string[] = [];
  let text = input
    .replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_m, _sp: string, tag: string) => {
      tags.push(tag.toLowerCase());
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();

  let quantity = 1;
  // Trailing quantity: "name ×3", "name x3", "name x 3", "name *3", "name 3".
  const tail = /^(.*?)\s*(?:(?:[x×X*])\s*(\d{1,3})|\s(\d{1,3}))$/u.exec(text);
  // Leading quantity: "3 name", "3x name", "3 × name".
  const head = /^(\d{1,3})\s*(?:[x×X*]\s*|\s)(.+)$/u.exec(text);
  if (tail && tail[1] && tail[1].trim()) {
    quantity = Number(tail[2] ?? tail[3]);
    text = tail[1];
  } else if (head && head[2]) {
    quantity = Number(head[1]);
    text = head[2];
  }
  const name = text.trim();
  if (!name) return null;
  return {
    name,
    quantity: Math.min(Math.max(quantity, 1), MAX_QUANTITY),
    tags: [...new Set(tags)],
  };
}

/** Normalizes a name for comparisons: lowercase, no accents, collapsed spaces. */
export function normalizeName(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
