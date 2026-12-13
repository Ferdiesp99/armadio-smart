import type { BoxModel, Compartment, Pocket } from '../db/types';

/** The real wardrobe module: external size in cm. */
export const MODULE_CM = { width: 148, height: 260, depth: 85 } as const;
/** Height of the plinth under the bottom compartments. */
export const PLINTH_CM = 17;
/** Thickness of the panels, used by the 3D view. */
export const PANEL_CM = 2;
/** Height of the hanging rail in zone G. */
export const RAIL_HEIGHT_CM = 250;

/** External size of the box models (width × height × depth, cm). */
export const BOX_MODELS: Record<
  BoxModel,
  { name: string; width: number; height: number; depth: number }
> = {
  S: { name: 'IKEA DRÖNA piccola', width: 35, height: 25, depth: 25 },
  L: { name: 'IKEA DRÖNA grande', width: 33, height: 38, depth: 33 },
};

const LEFT_POCKET: Pocket = { side: 'left', widthCm: 25, depthCm: 83 };
const RIGHT_POCKET: Pocket = { side: 'right', widthCm: 39, depthCm: 81 };
const DEPTH = 61;

type Def = Omit<Compartment, 'wardrobeId' | 'slots' | 'order' | 'openingWidthCm'>;

function def(
  code: string,
  available: boolean,
  [width, height]: [number, number],
  heightFromFloorCm: [number, number],
  pocket: Pocket | null,
  grid: [rows: number, cols: number] | null,
  boxModel: BoxModel | null,
  xCm: number,
  kind: 'boxes' | 'drawers' | 'hanging' = 'boxes',
  name = `Vano ${code}`,
): Def {
  return {
    id: code,
    code,
    name,
    available,
    heightFromFloorCm,
    innerSizeCm: { width, height, depth: kind === 'drawers' ? 55 : DEPTH },
    pocket,
    rows: grid?.[0] ?? 0,
    cols: grid?.[1] ?? 0,
    boxModel,
    frame: { xCm, kind },
  };
}

// Front view, left to right: column B (x 2) · chest C (x 50) · column D (x 102) at the bottom;
// zone G (x 2, 90 wide) above B and C; column A (x 102) above D. Ids equal the codes.
const DEFS: Def[] = [
  def('A1', false, [44, 45], [214, 259], RIGHT_POCKET, null, null, 102),
  def('A2', true, [44, 41], [171, 212], RIGHT_POCKET, [2, 1], 'L', 102),
  def('A3', true, [44, 41], [128, 169], RIGHT_POCKET, [3, 1], 'S', 102),
  def('GH', false, [90, 131], [128, 259], null, null, null, 2, 'hanging', 'G · parte appesa'),
  def(
    'G',
    true,
    [90, 32],
    [128, 160],
    { ...LEFT_POCKET, shelves: 3 },
    [2, 2],
    'S',
    2,
    'boxes',
    'Vano G (sotto gli appesi)',
  ),
  def('B1', true, [46, 33], [90, 123], LEFT_POCKET, [2, 1], 'S', 2),
  def('D1', true, [44, 32], [91, 123], RIGHT_POCKET, [3, 1], 'S', 102),
  def('C', false, [48, 106], [17, 123], null, null, null, 50, 'drawers', 'Cassettiera C'),
  def('B2', false, [46, 43], [45, 88], LEFT_POCKET, null, null, 2),
  def('D2', true, [44, 41], [48, 89], RIGHT_POCKET, [2, 1], 'L', 102),
  def('B3', false, [46, 26], [17, 43], LEFT_POCKET, null, null, 2),
  def('D3', false, [44, 29], [17, 46], RIGHT_POCKET, null, null, 102),
];

/** Ids (= codes) of the compartments of the real module. */
export const REAL_COMPARTMENT_IDS: readonly string[] = DEFS.map((d) => d.id);

/** Builds every compartment of the real module (unavailable ones included) for a wardrobe. */
export function buildRealCompartments(wardrobeId: string): Compartment[] {
  return DEFS.map((d, order) => ({
    ...d,
    heightFromFloorCm: [...d.heightFromFloorCm],
    innerSizeCm: { ...d.innerSizeCm },
    pocket: d.pocket ? { ...d.pocket } : null,
    frame: { ...(d.frame as NonNullable<Def['frame']>) },
    wardrobeId,
    openingWidthCm: d.innerSizeCm.width,
    slots: d.rows * d.cols,
    order,
  }));
}

/** True if the compartments include the real module (the layout migration was applied). */
export function hasRealLayout(compartments: readonly Pick<Compartment, 'id'>[]): boolean {
  return compartments.some((c) => c.id === 'D1');
}
