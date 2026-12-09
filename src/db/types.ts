export type Frequency = 'daily' | 'weekly' | 'seasonal' | 'rare';
export type Season = 'all' | 'winter' | 'summer';

export interface Wardrobe {
  id: string;
  name: string;
  /** Used to list wardrobes in creation order (absent for the first, seeded one). */
  createdAt?: number;
}

/** A "vano": a tunnel-shaped compartment holding boxes in a row, front to back. */
export interface Compartment {
  id: string;
  wardrobeId: string;
  name: string;
  heightFromFloorCm: [number, number];
  innerSizeCm: { width: number; height: number; depth: number };
  openingWidthCm: number;
  /** Number of positions in the row (default 3). */
  slots: number;
  order: number;
}

export interface Box {
  /** Short, stable, readable id: encoded in the QR. Never changes. */
  id: string;
  /** Short code printed on the label (e.g. "A1"). */
  label: string;
  name: string;
  /** null = outside the wardrobe. */
  compartmentId: string | null;
  /** 0 = front, 1 = middle, 2 = back. null when outside. */
  slotIndex: number | null;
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
  slotIndex: number | null;
}
