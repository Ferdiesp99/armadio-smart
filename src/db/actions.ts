import type { ArmadioDB } from './schema';
import type { Position } from './types';
import { formatPositionKey, planMove, type MovePlan } from '../lib/positions';
import { uid } from '../lib/id';

/**
 * Moves a box to a position, atomically. If the target is occupied the two boxes are swapped.
 * Every box that changes position gets a MoveLog entry. Moving does not touch `updatedAt`:
 * that tracks when the contents were last verified.
 */
export async function moveBox(
  db: ArmadioDB,
  boxId: string,
  target: Position,
  now = Date.now(),
): Promise<MovePlan> {
  return db.transaction('rw', [db.boxes, db.compartments, db.moveLogs], async () => {
    const [boxes, compartments] = await Promise.all([
      db.boxes.toArray(),
      db.compartments.toArray(),
    ]);
    const plan = planMove(boxId, target, boxes, compartments);
    if (plan.kind === 'noop') return plan;
    for (const m of plan.moves) {
      await db.boxes.update(m.boxId, {
        compartmentId: m.to.compartmentId,
        slotIndex: m.to.slotIndex,
      });
      await db.moveLogs.add({
        id: uid(),
        boxId: m.boxId,
        from: formatPositionKey(m.from),
        to: formatPositionKey(m.to),
        at: now,
      });
    }
    return plan;
  });
}
