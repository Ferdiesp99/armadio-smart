import type { Compartment } from '../db/types';
import { MODULE_CM, PLINTH_CM, RAIL_HEIGHT_CM } from './realWardrobe';

/** A rectangle in percent of the module, top-left origin (CSS friendly). */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FrontPart {
  compartment: Compartment;
  rect: Rect;
}

export interface FrontViewLayout {
  /** Width / height of the module, for `aspect-ratio`. */
  aspect: number;
  /** Drawn back to front: hanging zone first, so the boxes zone under it stays on top. */
  parts: FrontPart[];
  plinth: Rect;
  /** Height of the hanging rail, in percent from the top. */
  railTop: number | null;
}

const pct = (v: number, total: number) => (v / total) * 100;

/** Rectangle of a compartment in the front view: x from the left, heights from the floor. */
export function frontRect(c: Compartment): Rect | null {
  if (!c.frame) return null;
  const [floor, ceiling] = c.heightFromFloorCm;
  return {
    left: pct(c.frame.xCm, MODULE_CM.width),
    top: pct(MODULE_CM.height - ceiling, MODULE_CM.height),
    width: pct(c.innerSizeCm.width, MODULE_CM.width),
    height: pct(ceiling - floor, MODULE_CM.height),
  };
}

/**
 * Proportional front view of the real module (pure). Returns null when the wardrobe has no
 * compartment with a frame (generic wardrobes keep the plain list).
 */
export function frontViewLayout(compartments: readonly Compartment[]): FrontViewLayout | null {
  const parts = compartments
    .map((compartment) => ({ compartment, rect: frontRect(compartment) }))
    .filter((p): p is FrontPart => p.rect !== null)
    .sort(
      (a, b) =>
        Number(b.compartment.frame?.kind === 'hanging') -
          Number(a.compartment.frame?.kind === 'hanging') ||
        a.compartment.order - b.compartment.order,
    );
  if (parts.length === 0) return null;
  const hasHanging = parts.some((p) => p.compartment.frame?.kind === 'hanging');
  return {
    aspect: MODULE_CM.width / MODULE_CM.height,
    parts,
    plinth: {
      left: 0,
      top: pct(MODULE_CM.height - PLINTH_CM, MODULE_CM.height),
      width: 100,
      height: pct(PLINTH_CM, MODULE_CM.height),
    },
    railTop: hasHanging ? pct(MODULE_CM.height - RAIL_HEIGHT_CM, MODULE_CM.height) : null,
  };
}

/** Zoom steps of the front view (1 = full width). */
export const ZOOM_STEPS = [1, 1.5, 2, 3] as const;

export function nextZoom(current: number, dir: 1 | -1): number {
  const i = ZOOM_STEPS.findIndex((z) => z >= current);
  const idx = Math.min(
    ZOOM_STEPS.length - 1,
    Math.max(0, (i < 0 ? ZOOM_STEPS.length - 1 : i) + dir),
  );
  return ZOOM_STEPS[idx] as number;
}
