import type { Box, Compartment, Wardrobe } from '../db/types';

/** Wardrobes in creation order (the seeded one, without `createdAt`, first). */
export function sortWardrobes(wardrobes: readonly Wardrobe[]): Wardrobe[] {
  return [...wardrobes].sort(
    (a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.name.localeCompare(b.name, 'it'),
  );
}

/** The active wardrobe: the stored one if it still exists, otherwise the first. */
export function resolveActiveWardrobe(
  wardrobes: readonly Wardrobe[],
  activeId: string | undefined,
): Wardrobe | undefined {
  const sorted = sortWardrobes(wardrobes);
  return sorted.find((w) => w.id === activeId) ?? sorted[0];
}

/** Compartments of one wardrobe, top to bottom. */
export function compartmentsOf(
  compartments: readonly Compartment[],
  wardrobeId: string | undefined,
): Compartment[] {
  return compartments.filter((c) => c.wardrobeId === wardrobeId).sort((a, b) => a.order - b.order);
}

/** Boxes that belong to the given compartments, plus the boxes outside every wardrobe. */
export function boxesIn(boxes: readonly Box[], compartments: readonly Compartment[]): Box[] {
  const ids = new Set(compartments.map((c) => c.id));
  return boxes.filter((b) => b.compartmentId === null || ids.has(b.compartmentId));
}

/**
 * For display outside the map: with more than one wardrobe, compartment names are prefixed
 * with the wardrobe name ("Ingresso · Vano alto"), so a position is never ambiguous.
 */
export function withWardrobeNames(
  compartments: readonly Compartment[],
  wardrobes: readonly Wardrobe[],
): Compartment[] {
  if (wardrobes.length < 2) return [...compartments];
  const names = new Map(wardrobes.map((w) => [w.id, w.name]));
  return compartments.map((c) => {
    const w = names.get(c.wardrobeId);
    return w ? { ...c, name: `${w} · ${c.name}` } : c;
  });
}
