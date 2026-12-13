import { useEffect, useId } from 'react';
import type { Box, Compartment, Position } from '../../db/types';
import { describePosition, fitsModel } from '../../lib/positions';

interface Props {
  target: Position | null;
  boxes: Box[];
  compartments: Compartment[];
  onPick: (boxId: string) => void;
  onCancel: () => void;
}

/**
 * Choose which box goes into an empty position. Only boxes that fit (S/L) are listed:
 * first the ones outside the wardrobe, then the others (they will be moved).
 */
export function AssignDialog({ target, boxes, compartments, onPick, onCancel }: Props) {
  const titleId = useId();
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onCancel]);

  if (!target) return null;
  const candidates = boxes
    .filter((b) => fitsModel(b.model, target, compartments))
    .sort(
      (a, b) =>
        Number(a.compartmentId !== null) - Number(b.compartmentId !== null) ||
        a.label.localeCompare(b.label, 'it'),
    );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center print:hidden">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[80vh] w-full max-w-sm flex-col rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 id={titleId} className="mb-1 text-lg font-semibold">
          Quale box metti qui?
        </h2>
        <p className="mb-3 text-sm text-slate-700">
          {describePosition(target, compartments, false)}
        </p>
        {candidates.length === 0 ? (
          <p className="mb-3 text-sm text-slate-700">Nessuna box di questa misura.</p>
        ) : (
          <ul className="-mx-1 mb-3 flex-1 space-y-1 overflow-y-auto px-1">
            {candidates.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => onPick(b.id)}
                  className="flex min-h-12 w-full items-center gap-2 rounded-lg border border-slate-200 px-2 text-left"
                >
                  <span
                    aria-hidden="true"
                    className="h-6 w-2 shrink-0 rounded"
                    style={{ backgroundColor: b.color }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{b.name}</span>
                    <span className="block text-xs text-slate-600">
                      {b.compartmentId === null ? 'Fuori dall’armadio' : b.label} · box {b.model}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 rounded-lg px-4 font-medium text-slate-700"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
}
