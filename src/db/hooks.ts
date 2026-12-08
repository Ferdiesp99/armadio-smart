import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './schema';
import type { Box, Compartment } from './types';

export function useCompartments(): Compartment[] | undefined {
  return useLiveQuery(() => db.compartments.orderBy('order').toArray(), []);
}

export function useBoxes(): Box[] | undefined {
  return useLiveQuery(() => db.boxes.toArray(), []);
}
