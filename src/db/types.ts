export type Frequency = 'daily' | 'weekly' | 'seasonal' | 'rare';
export type Season = 'all' | 'winter' | 'summer';
/** Box model: S = small (IKEA DRÖNA 35×25×25), L = large (DRÖNA 33×38×33). */
export type BoxModel = 'S' | 'L';

/** A position inside a compartment: row 0 = front; col 0 = left. */
export interface Slot {
  row: number;
  col: number;
}

/** Deeper side cavity next to a compartment (seen from above it makes an L shape). */
export interface Pocket {
  side: 'left' | 'right';
  widthCm: number;
  /** Total depth reached by the pocket, measured like the compartment depth. */
  depthCm: number;
  /** Small shelves inside the pocket, if any. */
  shelves?: number;
}

export interface Wardrobe {
  id: string;
  name: string;
  /** Used to list wardrobes in creation order (absent for the first, seeded one). */
  createdAt?: number;
}

/**
 * A "vano": a tunnel-shaped compartment holding boxes in a grid seen from above,
 * `rows` from front to back and `cols` from left to right.
 */
export interface Compartment {
  id: string;
  wardrobeId: string;
  /** Short code printed on labels, e.g. "D1". */
  code: string;
  name: string;
  /** false = part of the furniture that cannot hold boxes (drawers, hanging clothes…). */
  available: boolean;
  /** [floor, ceiling] of the compartment, in cm from the ground. */
  heightFromFloorCm: [number, number];
  innerSizeCm: { width: number; height: number; depth: number };
  openingWidthCm: number;
  pocket: Pocket | null;
  rows: number;
  cols: number;
  /** Only boxes of this model fit; null = any. */
  boxModel: BoxModel | null;
  /** Number of positions: always rows × cols (kept for convenience). */
  slots: number;
  order: number;
  /**
   * Front-view placement in the wardrobe module, used by the proportional map and the 3D view:
   * left edge (cm from the module's left side) and kind of part. Absent for generic compartments.
   */
  frame?: { xCm: number; kind: 'boxes' | 'drawers' | 'hanging' };
}

export interface Box {
  /** Short, stable, readable id: encoded in the QR. Never changes. */
  id: string;
  /** Code printed on the label (e.g. "D1·0"): assigned once, it does not follow later moves. */
  label: string;
  name: string;
  model: BoxModel;
  /** null = outside the wardrobe. */
  compartmentId: string | null;
  /** Row 0 = front. null when outside. */
  slot: Slot | null;
  frequency: Frequency;
  season: Season;
  color: string;
  photoBlob?: Blob;
  photoUpdatedAt?: number;
  notes?: string;
  updatedAt: number;
}

export interface Item {
  id: string;
  boxId: string;
  name: string;
  quantity: number;
  tags: string[];
  updatedAt: number;
}

export type Fit = 'oversize' | 'regular' | 'slim';

/** Where a garment is now. */
export type GarmentLocation =
  | { kind: 'box'; boxId: string }
  /** Taken out, in use. */
  | { kind: 'out' }
  /** To be washed. */
  | { kind: 'laundry' }
  /** Washed, waiting to be put back in its box. */
  | { kind: 'ready' }
  /** Hanging in zone G. */
  | { kind: 'hanging' };

/** A single physical garment. Identical garments are grouped only in the lists. */
export interface Garment {
  id: string;
  typeId: string;
  /** Main colour; null until set (garments created by the migration). */
  colorId: string | null;
  color2Id?: string;
  fit?: Fit;
  brand?: string;
  size?: string;
  tags: string[];
  notes?: string;
  photoBlob?: Blob;
  /** The box where it usually lives. */
  homeBoxId: string | null;
  location: GarmentLocation;
  /** Created by the migration from an old item: colour, fit and brand to fill in. */
  incomplete: boolean;
  createdAt: number;
  updatedAt: number;
  lastMovedAt?: number;
}

/**
 * withdraw → out; deposit → in a box; laundry → to wash; washed → ready to put away;
 * hang → hanging; relocate → new home box (from/to are the old and new home).
 */
export type GarmentAction = 'withdraw' | 'deposit' | 'laundry' | 'washed' | 'hang' | 'relocate';

export interface GarmentMove {
  id: string;
  garmentId: string;
  action: GarmentAction;
  fromBoxId?: string;
  toBoxId?: string;
  at: number;
}

export interface MoveLog {
  id: string;
  boxId: string;
  /** Serialized position, see `formatPositionKey`. */
  from: string;
  to: string;
  at: number;
}

/** Key/value store for app-level metadata and settings. */
export interface Meta {
  key: string;
  value: unknown;
}

/** A position in the wardrobe; `null` compartment means "outside". */
export interface Position {
  compartmentId: string | null;
  slot: Slot | null;
}

/** A full copy of the data taken automatically before a schema migration. */
export interface StoredBackup {
  id: string;
  createdAt: number;
  /** Schema version of the data in `data`. */
  schemaVersion: number;
  /** Raw records as they were in the database (photos as Blob). */
  data: {
    wardrobes: unknown[];
    compartments: unknown[];
    boxes: unknown[];
    /** Old item records (schema 1 and 2). */
    items?: unknown[];
    garments?: unknown[];
    garmentMoves?: unknown[];
    moveLogs: unknown[];
    meta: unknown[];
  };
}
