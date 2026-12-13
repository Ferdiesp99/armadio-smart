import type { Box, Compartment } from '../db/types';
import { type ComfortZone, DEFAULT_USER_HEIGHT_CM } from './ergonomics';
import { BOX_MODELS, MODULE_CM, PANEL_CM, PLINTH_CM, RAIL_HEIGHT_CM } from './realWardrobe';

/**
 * Geometry of the 3D view, computed from the data (pure, in cm).
 * Axes: x from the left side of the module to the right, y up from the floor,
 * z from the front face (0) towards the wall (negative).
 */
export interface Block {
  /** Centre of the block. */
  x: number;
  y: number;
  z: number;
  /** Size along x, y, z. */
  w: number;
  h: number;
  d: number;
}

export interface BoxBlock extends Block {
  box: Box;
  /** Front row (0) faces the door: its label is visible. */
  row: number;
}

export interface ZoneBand {
  zone: ComfortZone;
  from: number;
  to: number;
}

export interface Door {
  /** x of the hinge (outer edge of the module). */
  hingeX: number;
  width: number;
  /** +1: opens towards the left side, -1: towards the right. */
  side: 1 | -1;
}

export interface Scene3D {
  module: typeof MODULE_CM;
  panels: Block[];
  rail: Block | null;
  drawers: Block[];
  boxes: BoxBlock[];
  pockets: Block[];
  zones: ZoneBand[];
  doors: Door[];
  person: { height: number; x: number; z: number };
}

const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Block => ({
  x: (x0 + x1) / 2,
  y: (y0 + y1) / 2,
  z: (z0 + z1) / 2,
  w: Math.abs(x1 - x0),
  h: Math.abs(y1 - y0),
  d: Math.abs(z1 - z0),
});

/** Comfort bands over the whole module height, for a person `h` cm tall. */
export function zoneBands(h: number, top: number = MODULE_CM.height): ZoneBand[] {
  const cut = (from: number, to: number, zone: ComfortZone): ZoneBand[] => {
    const a = Math.max(0, from);
    const b = Math.min(top, to);
    return b > a ? [{ zone, from: a, to: b }] : [];
  };
  return [
    ...cut(0, 0.25 * h, 'red'),
    ...cut(0.25 * h, 0.5 * h, 'yellow'),
    ...cut(0.5 * h, 0.75 * h, 'green'),
    ...cut(0.75 * h, h, 'yellow'),
    ...cut(h, top, 'red'),
  ];
}

/** Gap between boxes in the same compartment (cm). */
const GAP = 1;

/**
 * Builds the 3D scene of a wardrobe from its compartments and boxes. Only compartments with a
 * frame (the real module) are drawn; returns null if there are none.
 */
export function buildScene(
  compartments: readonly Compartment[],
  boxes: readonly Box[],
  userHeightCm: number = DEFAULT_USER_HEIGHT_CM,
): Scene3D | null {
  const framed = compartments.filter((c) => c.frame);
  if (framed.length === 0) return null;
  const { width: W, height: H, depth: D } = MODULE_CM;
  const P = PANEL_CM;

  // Carcass: sides, top, back, plinth; every compartment sits on a shelf of its width.
  const panels: Block[] = [
    block(0, P, 0, H, 0, -D),
    block(W - P, W, 0, H, 0, -D),
    block(0, W, H - P, H, 0, -D),
    block(0, W, 0, H, -D + P, -D),
    block(0, W, 0, PLINTH_CM, 0, -P),
  ];
  for (const c of framed) {
    const frame = c.frame as NonNullable<Compartment['frame']>;
    const [floor, ceiling] = c.heightFromFloorCm;
    const x0 = frame.xCm;
    const x1 = frame.xCm + c.innerSizeCm.width;
    // Shelf under the compartment, and the divider on its right (up to the right side).
    panels.push(block(x0, x1, floor - P, floor, 0, -(D - P)));
    if (x1 + P <= W - P) panels.push(block(x1, x1 + P, floor - P, ceiling, 0, -(D - P)));
    if (frame.kind === 'boxes' && ceiling < H - P) {
      // Top of the compartment (the shelf of the one above, if any, overlaps: harmless).
      panels.push(block(x0, x1, ceiling, ceiling + P, 0, -(D - P)));
    }
  }

  const hanging = framed.find((c) => c.frame?.kind === 'hanging');
  const rail = hanging
    ? block(
        (hanging.frame as NonNullable<Compartment['frame']>).xCm + 1,
        (hanging.frame as NonNullable<Compartment['frame']>).xCm + hanging.innerSizeCm.width - 1,
        RAIL_HEIGHT_CM - 1,
        RAIL_HEIGHT_CM + 1,
        -(D / 2) + 1,
        -(D / 2) - 1,
      )
    : null;

  const drawers: Block[] = framed
    .filter((c) => c.frame?.kind === 'drawers')
    .flatMap((c) => {
      const x0 = (c.frame as NonNullable<Compartment['frame']>).xCm;
      const [floor, ceiling] = c.heightFromFloorCm;
      const n = 5;
      const step = (ceiling - floor) / n;
      return Array.from({ length: n }, (_, i) =>
        block(
          x0 + 1,
          x0 + c.innerSizeCm.width - 1,
          floor + i * step + 1,
          floor + (i + 1) * step - 1,
          0,
          -c.innerSizeCm.depth,
        ),
      );
    });

  // Pockets: the part of a compartment that goes deeper than the usable depth, on one side.
  const pockets: Block[] = framed.flatMap((c) => {
    if (!c.pocket) return [];
    const frame = c.frame as NonNullable<Compartment['frame']>;
    const [floor, ceiling] = c.heightFromFloorCm;
    const x0 =
      c.pocket.side === 'left' ? frame.xCm : frame.xCm + c.innerSizeCm.width - c.pocket.widthCm;
    return [
      block(x0, x0 + c.pocket.widthCm, floor, ceiling, -c.innerSizeCm.depth, -c.pocket.depthCm),
    ];
  });

  // Boxes: columns spread over the width, rows from the front towards the wall.
  const byId = new Map(framed.map((c) => [c.id, c]));
  const boxBlocks: BoxBlock[] = boxes.flatMap((box) => {
    const c = box.compartmentId === null ? undefined : byId.get(box.compartmentId);
    if (!c || !box.slot || !c.frame) return [];
    const size = BOX_MODELS[box.model];
    const colWidth = c.innerSizeCm.width / Math.max(1, c.cols);
    const x = c.frame.xCm + colWidth * (box.slot.col + 0.5);
    const z = -(GAP + box.slot.row * (size.depth + GAP) + size.depth / 2);
    const floor = c.heightFromFloorCm[0];
    return [
      {
        x,
        y: floor + size.height / 2,
        z,
        w: Math.min(size.width, colWidth - GAP),
        h: size.height,
        d: size.depth,
        box,
        row: box.slot.row,
      },
    ];
  });

  return {
    module: MODULE_CM,
    panels,
    rail,
    drawers,
    boxes: boxBlocks,
    pockets,
    zones: zoneBands(userHeightCm, H),
    doors: [
      { hingeX: 0, width: W / 2, side: 1 },
      { hingeX: W, width: W / 2, side: -1 },
    ],
    person: { height: userHeightCm, x: -80, z: 50 },
  };
}
