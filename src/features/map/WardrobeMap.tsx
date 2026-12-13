import type { DragEvent } from 'react';
import type { Box, Compartment, Position } from '../../db/types';
import type { ErgoWarning } from '../../lib/ergonomics';
import {
  OUTSIDE,
  fitsModel,
  formatPositionKey,
  positionOf,
  slotName,
  slotsOf,
} from '../../lib/positions';
import { BoxTile } from './BoxTile';

interface Props {
  compartments: Compartment[];
  boxes: Box[];
  warnings: Map<string, ErgoWarning[]>;
  movingBoxId: string | null;
  highlightId: string | null;
  onStartMove: (boxId: string) => void;
  onTarget: (target: Position) => void;
  onDropBox: (boxId: string, target: Position) => void;
  onAssign: (target: Position) => void;
}

const POCKET_SIDE = { left: 'a sinistra', right: 'a destra' } as const;

/** "Box S · tasca a sinistra 25 cm, profonda 83 cm, 3 ripiani" */
function compartmentDetails(c: Compartment): string {
  const parts = [`${c.heightFromFloorCm[0]}–${c.heightFromFloorCm[1]} cm da terra`];
  if (c.boxModel) parts.push(`box ${c.boxModel}`);
  if (c.pocket) {
    const p = c.pocket;
    parts.push(
      `tasca ${POCKET_SIDE[p.side]} ${p.widthCm} cm, profonda ${p.depthCm} cm${
        p.shelves ? `, ${p.shelves} ripiani` : ''
      }`,
    );
  }
  return parts.join(' · ');
}

function dropHandlers(target: Position, onDropBox: Props['onDropBox']) {
  return {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain');
      if (id) onDropBox(id, target);
    },
  };
}

/**
 * Detail of each available compartment: its positions seen from above,
 * columns left → right and rows from the front (bottom, by the door) to the back (top).
 */
export function WardrobeMap(props: Props) {
  const {
    compartments,
    boxes,
    warnings,
    movingBoxId,
    highlightId,
    onStartMove,
    onTarget,
    onDropBox,
    onAssign,
  } = props;
  const moving = movingBoxId ? boxes.find((b) => b.id === movingBoxId) : undefined;
  const outside = boxes.filter((b) => b.compartmentId === null);

  const renderBox = (box: Box) => (
    <BoxTile
      box={box}
      warnings={warnings.get(box.id) ?? []}
      highlighted={box.id === highlightId}
      moving={box.id === movingBoxId}
      onStartMove={onStartMove}
    />
  );

  const targetButton = (target: Position, label: string, occupant?: Box) =>
    moving && !fitsModel(moving.model, target, compartments) ? (
      <button
        type="button"
        onClick={() => onTarget(target)}
        aria-label={`Non entra: ${label}`}
        className="flex h-full min-h-24 w-full items-center justify-center rounded-lg border border-dashed border-slate-400 bg-slate-100 p-1 text-center text-xs text-slate-600"
      >
        Non entra
      </button>
    ) : (
      <button
        type="button"
        onClick={() => onTarget(target)}
        className={`flex h-full min-h-24 w-full flex-col items-center justify-center rounded-lg border-2 border-dashed p-1 text-xs font-medium ${
          occupant
            ? 'border-amber-500 bg-amber-50 text-amber-900'
            : 'border-link bg-brand-50 text-link'
        }`}
      >
        {occupant ? (
          <>
            <span className="rounded bg-amber-200 px-1">Scambia con</span>{' '}
            <span className="mt-1 font-bold">{occupant.label}</span>{' '}
            <span className="text-center leading-tight">{occupant.name}</span>
            <span className="sr-only"> ({label})</span>
          </>
        ) : (
          <span>
            Sposta qui<span className="sr-only">: {label}</span>
          </span>
        )}
      </button>
    );

  return (
    <div>
      <ol className="space-y-3" aria-label="Vani dell’armadio">
        {compartments
          .filter((c) => c.available)
          .map((c) => (
            <li
              key={c.id}
              id={`vano-${c.id}`}
              className="scroll-mt-20 rounded-xl bg-slate-200/70 p-2"
            >
              <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
                <h2 className="text-sm leading-tight font-semibold">{c.name}</h2>
                <span className="text-[11px] text-slate-600">{compartmentDetails(c)}</span>
              </div>
              <p className="mb-1 text-[11px] text-slate-600" aria-hidden="true">
                Visto dall’alto: in basso davanti (anta), in alto il fondo
              </p>
              {/* DOM order front → back; visually the front row sits at the bottom, by the door. */}
              <ul
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${c.cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${c.rows}, auto)`,
                }}
              >
                {slotsOf(c).map((slot) => {
                  const pos: Position = { compartmentId: c.id, slot };
                  const key = formatPositionKey(pos);
                  const box = boxes.find((b) => formatPositionKey(positionOf(b)) === key);
                  const label = `${c.name} → ${slotName(slot, c)}`;
                  const isMovingHere = box && box.id === movingBoxId;
                  return (
                    <li
                      key={key}
                      data-testid="slot"
                      data-position={key}
                      className="flex min-w-0 flex-col"
                      style={{ gridRow: c.rows - slot.row, gridColumn: slot.col + 1 }}
                      {...dropHandlers(pos, onDropBox)}
                    >
                      <span className="mb-0.5 truncate text-center text-[11px] text-slate-600">
                        {slotName(slot, c)}
                      </span>
                      <div className="flex-1">
                        {moving && !isMovingHere ? (
                          targetButton(pos, label, box)
                        ) : box ? (
                          renderBox(box)
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAssign(pos)}
                            aria-label={`Assegna una box: ${label}`}
                            className="flex h-full min-h-24 w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-400 text-xs text-slate-600"
                          >
                            <span className="font-medium text-link">Assegna</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
      </ol>

      <section
        aria-labelledby="outside-title"
        className="mt-4 rounded-xl border border-dashed border-slate-400 p-2"
        data-testid="outside-area"
        {...dropHandlers(OUTSIDE, onDropBox)}
      >
        <h2 id="outside-title" className="mb-2 text-sm font-semibold">
          Fuori dall’armadio
        </h2>
        {moving && moving.compartmentId !== null && (
          <div className="mb-2">{targetButton(OUTSIDE, 'Fuori dall’armadio')}</div>
        )}
        {outside.length === 0 ? (
          <p className="text-xs text-slate-600">Nessuna box fuori dall’armadio.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2">
            {outside.map((b) => (
              <li key={b.id}>{renderBox(b)}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
