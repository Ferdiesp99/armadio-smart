import type { Box, Compartment, Frequency, Garment, Item, Season, Wardrobe } from '../db/types';
import { itemsToGarments } from '../lib/garments';
import { upgradeBox, upgradeCompartments } from '../lib/migration';

/**
 * The sample data of schema v1 (before the real wardrobe configuration), as raw v1 records:
 * compartments without codes/rows/cols, boxes with `slotIndex`. Used to test the migration.
 */

export interface LegacyCompartment {
  id: string;
  wardrobeId: string;
  name: string;
  heightFromFloorCm: [number, number];
  innerSizeCm: { width: number; height: number; depth: number };
  openingWidthCm: number;
  slots: number;
  order: number;
}

export interface LegacyBox {
  id: string;
  label: string;
  name: string;
  compartmentId: string | null;
  slotIndex: number | null;
  frequency: Frequency;
  season: Season;
  color: string;
  photoBlob?: Blob;
  photoUpdatedAt?: number;
  notes?: string;
  updatedAt: number;
}

const SEED_WARDROBE_ID = 'W1';

interface SeedBox {
  id: string;
  label: string;
  name: string;
  compartmentId: string;
  slotIndex: number;
  frequency: Frequency;
  season: Season;
  color: string;
  items: [name: string, quantity: number][];
}

const INNER = { width: 38, height: 30, depth: 83 };

const COMPARTMENTS: Omit<
  LegacyCompartment,
  'wardrobeId' | 'innerSizeCm' | 'openingWidthCm' | 'slots'
>[] = [
  { id: 'VALTO', name: 'Vano alto', heightFromFloorCm: [120, 150], order: 0 },
  { id: 'VMEDIO', name: 'Vano medio', heightFromFloorCm: [80, 110], order: 1 },
  { id: 'VBASSO', name: 'Vano basso', heightFromFloorCm: [40, 70], order: 2 },
];

const BOXES: SeedBox[] = [
  {
    id: 'PA7K',
    label: 'A1',
    name: 'Palestra',
    compartmentId: 'VALTO',
    slotIndex: 0,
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
    label: 'A2',
    name: 'Calcio',
    compartmentId: 'VALTO',
    slotIndex: 1,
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
    label: 'A3',
    name: 'Neve',
    compartmentId: 'VALTO',
    slotIndex: 2,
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
    id: 'LA4X',
    label: 'M1',
    name: 'Lavoro A',
    compartmentId: 'VMEDIO',
    slotIndex: 0,
    frequency: 'daily',
    season: 'all',
    color: '#2563eb',
    items: [
      ['maglie lavoro', 12],
      ['felpe lavoro', 8],
    ],
  },
  {
    id: 'LB6R',
    label: 'M2',
    name: 'Lavoro B',
    compartmentId: 'VMEDIO',
    slotIndex: 1,
    frequency: 'daily',
    season: 'all',
    color: '#7c3aed',
    items: [['pantaloni lavoro', 8]],
  },
  {
    id: 'UI8W',
    label: 'M3',
    name: 'Uscita invernale',
    compartmentId: 'VMEDIO',
    slotIndex: 2,
    frequency: 'seasonal',
    season: 'winter',
    color: '#b45309',
    items: [
      ['maglioni', 8],
      ['felpe per uscire', 5],
    ],
  },
  {
    id: 'PI2T',
    label: 'B1',
    name: 'Pigiami',
    compartmentId: 'VBASSO',
    slotIndex: 0,
    frequency: 'daily',
    season: 'all',
    color: '#db2777',
    items: [['pigiami (pantalone + maglia)', 5]],
  },
  {
    id: 'JE5H',
    label: 'B2',
    name: 'Jeans',
    compartmentId: 'VBASSO',
    slotIndex: 1,
    frequency: 'weekly',
    season: 'all',
    color: '#1d4ed8',
    items: [['jeans', 10]],
  },
  {
    id: 'RI4Z',
    label: 'B3',
    name: 'Riserva',
    compartmentId: 'VBASSO',
    slotIndex: 2,
    frequency: 'rare',
    season: 'all',
    color: '#64748b',
    items: [],
  },
];

export interface LegacySeedData {
  wardrobes: Wardrobe[];
  compartments: LegacyCompartment[];
  boxes: LegacyBox[];
  items: Item[];
}

export function buildLegacySeedData(now: number): LegacySeedData {
  return {
    wardrobes: [{ id: SEED_WARDROBE_ID, name: 'Armadio camera' }],
    compartments: COMPARTMENTS.map((c) => ({
      ...c,
      wardrobeId: SEED_WARDROBE_ID,
      innerSizeCm: { ...INNER },
      openingWidthCm: 36,
      slots: 3,
    })),
    boxes: BOXES.map(({ items: _items, ...b }) => ({ ...b, updatedAt: now })),
    items: BOXES.flatMap((b) =>
      b.items.map(([name, quantity], i) => ({
        id: `${b.id}-${i + 1}`,
        boxId: b.id,
        name,
        quantity,
        tags: [],
        updatedAt: now,
      })),
    ),
  };
}

/**
 * The old sample layout (three generic compartments, 3 rows × 1 column) in the current record
 * shape: useful for tests of generic behaviour that does not depend on the real module.
 */
export function buildLegacyV2Data(now: number): {
  wardrobes: Wardrobe[];
  compartments: Compartment[];
  boxes: Box[];
  items: Item[];
  /** The items as single garments (as after the v3 migration). */
  garments: Garment[];
} {
  const d = buildLegacySeedData(now);
  return {
    wardrobes: d.wardrobes,
    compartments: upgradeCompartments(d.compartments as unknown as Record<string, unknown>[]),
    boxes: d.boxes.map((b) => upgradeBox(b as unknown as Record<string, unknown>)),
    items: d.items,
    garments: itemsToGarments(d.items, now),
  };
}
