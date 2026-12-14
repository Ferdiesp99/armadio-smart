import { db } from '../../db/schema';
import { deleteGarments, duplicateGarment, restoreGroup, useCatalogs } from '../../db/garments';
import { useUndo } from '../../components/undoContext';
import { GarmentIcon } from '../../components/GarmentIcon';
import { ColorSwatch } from '../../components/ColorSwatch';
import { garmentTitle, typeOf, type GarmentGroup } from '../../lib/garments';

const btn =
  'flex h-12 w-12 items-center justify-center rounded-full border border-slate-300 text-xl font-semibold active:bg-slate-100';

/** One row per group of identical garments in a box: "×N", with + and − (undoable). */
export function GarmentGroupRow({ group }: { group: GarmentGroup }) {
  const catalogs = useCatalogs();
  const showUndo = useUndo();
  const { sample, garments } = group;
  const title = garmentTitle(sample, catalogs);
  const color = catalogs.colors.find((c) => c.id === sample.colorId);

  // Several taps in a row are one undo: back to the garments the group had before the first.
  const boxId = sample.location.kind === 'box' ? sample.location.boxId : '';
  const undo = () => {
    const before = garments;
    return () => restoreGroup(db, boxId, group.key, before);
  };

  async function onAdd() {
    const restore = undo();
    await duplicateGarment(db, sample.id);
    showUndo({
      key: `group:${boxId}:${group.key}`,
      message: `${title}: ora ×${garments.length + 1}`,
      undo: restore,
    });
  }

  async function onRemove() {
    const newest = garments[garments.length - 1];
    if (!newest) return;
    const restore = undo();
    await deleteGarments(db, [newest.id]);
    showUndo({
      key: `group:${boxId}:${group.key}`,
      message: `${title}: ora ×${garments.length - 1}`,
      undo: restore,
    });
  }

  return (
    <li className="flex items-center gap-2 p-2" data-testid="garment-group">
      <GarmentIcon name={typeOf(sample, catalogs).icon} />
      <div className="min-w-0 flex-1">
        <span className="flex items-center gap-1 break-words">
          {color && <ColorSwatch color={color} />}
          {title}
        </span>
        {(sample.tags.length > 0 || sample.incomplete) && (
          <span className="block text-xs text-slate-600">
            {sample.tags.map((t) => `#${t}`).join(' ')}
            {sample.incomplete && (sample.tags.length > 0 ? ' · ' : '') + 'da completare'}
          </span>
        )}
      </div>
      <button
        type="button"
        className={btn}
        aria-label={`Diminuisci ${title}`}
        onClick={() => void onRemove()}
      >
        −
      </button>
      <span className="w-10 text-center text-lg font-semibold tabular-nums" data-testid="quantity">
        ×{garments.length}
      </span>
      <button
        type="button"
        className={btn}
        aria-label={`Aumenta ${title}`}
        onClick={() => void onAdd()}
      >
        +
      </button>
    </li>
  );
}
