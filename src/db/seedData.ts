import type { Box, Compartment, Frequency, Garment, Item, Season, Wardrobe } from './types';
import { itemsToGarments } from '../lib/garments';
import { buildRealCompartments } from '../lib/realWardrobe';
import { positionCode } from '../lib/positions';

export const SEED_WARDROBE_ID = 'W1';

interface SeedBox {
  id: string;
  name: string;
  compartmentId: string;
  row: number;
  col?: number;
  frequency: Frequency;
  season: Season;
  color: string;
  items: [name: string, quantity: number][];
}

// Box ids are fixed so that printed QR codes keep working after "Ripristina dati di esempio".
// The ids of the boxes that existed before the real configuration are the same as then.
const BOXES: SeedBox[] = [
  {
    id: 'LA4X',
    name: 'Lavoro · maglie',
    compartmentId: 'D1',
    row: 0,
    frequency: 'daily',
    season: 'all',
    color: '#2563eb',
    items: [['maglie lavoro', 12]],
  },
  {
    id: 'JE5H',
    name: 'Jeans 1',
    compartmentId: 'D1',
    row: 1,
    frequency: 'weekly',
    season: 'all',
    color: '#1d4ed8',
    items: [['jeans', 5]],
  },
  {
    id: 'JE7Q',
    name: 'Jeans 2',
    compartmentId: 'D1',
    row: 2,
    frequency: 'weekly',
    season: 'all',
    color: '#1d4ed8',
    items: [['jeans', 5]],
  },
  {
    id: 'LB6R',
    name: 'Lavoro · pantaloni',
    compartmentId: 'D2',
    row: 0,
    frequency: 'daily',
    season: 'all',
    color: '#7c3aed',
    items: [['pantaloni lavoro', 8]],
  },
  {
    id: 'LF8D',
    name: 'Lavoro · felpe',
    compartmentId: 'D2',
    row: 1,
    frequency: 'daily',
    season: 'all',
    color: '#2563eb',
    items: [['felpe lavoro', 8]],
  },
  {
    id: 'PI2T',
    name: 'Pigiami',
    compartmentId: 'B1',
    row: 0,
    frequency: 'daily',
    season: 'all',
    color: '#db2777',
    items: [['pigiami (pantalone + maglia)', 5]],
  },
  {
    id: 'RI4Z',
    name: 'Riserva casa',
    compartmentId: 'B1',
    row: 1,
    frequency: 'rare',
    season: 'all',
    color: '#64748b',
    items: [],
  },
  {
    id: 'PA7K',
    name: 'Palestra',
    compartmentId: 'A3',
    row: 0,
    frequency: 'daily',
    season: 'all',
    color: '#e11d48',
    items: [
      ['maglie palestra', 8],
      ['pantaloncini palestra', 8],
    ],
  },
  {
    id: 'CA3M',
    name: 'Calcio',
    compartmentId: 'A3',
    row: 1,
    frequency: 'weekly',
    season: 'all',
    color: '#16a34a',
    items: [
      ['maglie calcio', 15],
      ['pantaloncini calcio', 5],
    ],
  },
  {
    id: 'NE9V',
    name: 'Neve',
    compartmentId: 'A3',
    row: 2,
    frequency: 'rare',
    season: 'winter',
    color: '#0ea5e9',
    items: [
      ['pantalone neve', 1],
      ['calzini neve', 2],
      ['guanti neve', 1],
    ],
  },
  {
    id: 'UI8W',
    name: 'Uscita · maglioni',
    compartmentId: 'A2',
    row: 0,
    frequency: 'seasonal',
    season: 'winter',
    color: '#b45309',
    items: [['maglioni', 8]],
  },
  {
    id: 'UF3P',
    name: 'Uscita · felpe',
    compartmentId: 'A2',
    row: 1,
    frequency: 'seasonal',
    season: 'winter',
    color: '#b45309',
    items: [['felpe per uscire', 5]],
  },
];

export interface SeedData {
  wardrobes: Wardrobe[];
  compartments: Compartment[];
  boxes: Box[];
  garments: Garment[];
}

/** The sample contents as old "name ×N" items (schema 2): the migration tests start from these. */
export function buildSeedItems(now: number): Item[] {
  return BOXES.flatMap((b) =>
    b.items.map(([name, quantity], i) => ({
      id: `${b.id}-${i + 1}`,
      boxId: b.id,
      name,
      quantity,
      tags: [],
      updatedAt: now,
    })),
  );
}

/** Pure builder for the sample data. Ids are deterministic, so repeated puts never duplicate. */
export function buildSeedData(now: number): SeedData {
  const compartments = buildRealCompartments(SEED_WARDROBE_ID);
  const byId = new Map(compartments.map((c) => [c.id, c]));
  return {
    wardrobes: [{ id: SEED_WARDROBE_ID, name: 'Armadio camera' }],
    compartments,
    boxes: BOXES.map(({ items: _items, row, col = 0, ...b }) => {
      const comp = byId.get(b.compartmentId) as Compartment;
      const slot = { row, col };
      return {
        ...b,
        label: positionCode(comp, slot),
        model: comp.boxModel ?? 'S',
        slot,
        updatedAt: now,
      };
    }),
    // Same conversion as the v3 migration: the seed equals migrated sample data.
    garments: itemsToGarments(buildSeedItems(now), now),
  };
}
