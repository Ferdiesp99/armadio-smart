import { useId, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { Box, BoxModel, Compartment } from '../../db/types';
import { frontViewLayout, nextZoom, ZOOM_STEPS, type Rect } from '../../lib/frontView';
import { fitsModel, formatPositionKey, positionOf, slotsOf } from '../../lib/positions';

interface Props {
  compartments: Compartment[];
  boxes: Box[];
  /** Model of the box being moved, if any: compartments where it does not fit are dimmed. */
  movingModel: BoxModel | null;
  onSelect: (c: Compartment) => void;
}

const place = (r: Rect): CSSProperties => ({
  left: `${r.left}%`,
  top: `${r.top}%`,
  width: `${r.width}%`,
  height: `${r.height}%`,
});

function MiniGrid({ c, boxes }: { c: Compartment; boxes: Box[] }) {
  const byKey = new Map(boxes.map((b) => [formatPositionKey(positionOf(b)), b]));
  return (
    <span
      aria-hidden="true"
      className="grid h-full w-full gap-[2px] p-[3px] pt-4"
      style={{
        gridTemplateColumns: `repeat(${c.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${c.rows}, minmax(0, 1fr))`,
      }}
    >
      {slotsOf(c).map((slot) => {
        const box = byKey.get(formatPositionKey({ compartmentId: c.id, slot }));
        // Seen from above: the front row (the door) at the bottom.
        const style: CSSProperties = { gridRow: c.rows - slot.row, gridColumn: slot.col + 1 };
        return box ? (
          <span
            key={`${slot.row}-${slot.col}`}
            data-testid="front-cell"
            data-front-box={box.id}
            className="rounded-sm"
            style={{ ...style, backgroundColor: box.color }}
          />
        ) : (
          <span
            key={`${slot.row}-${slot.col}`}
            data-testid="front-cell"
            className="rounded-sm border border-dashed border-slate-400"
            style={style}
          />
        );
      })}
    </span>
  );
}

/**
 * Proportional front view of the real module (148 × 260 cm): zone G top left, column A top right,
 * then column B, chest C and column D, plinth at the bottom. Each available compartment shows
 * its positions seen from above; tapping it brings its detail into view.
 */
export function FrontView({ compartments, boxes, movingModel, onSelect }: Props) {
  const layout = useMemo(() => frontViewLayout(compartments), [compartments]);
  const [zoom, setZoom] = useState<number>(ZOOM_STEPS[0]);
  const titleId = useId();
  if (!layout) return null;

  return (
    <section aria-labelledby={titleId} className="mb-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 id={titleId} className="text-sm font-semibold">
          Vista frontale
        </h2>
        <div className="flex gap-1">
          <Link
            to="/3d"
            className="inline-flex min-h-12 items-center px-2 text-sm font-medium text-link underline"
          >
            Vista 3D
          </Link>
          <button
            type="button"
            aria-label="Riduci la vista"
            disabled={zoom === ZOOM_STEPS[0]}
            onClick={() => setZoom((z) => nextZoom(z, -1))}
            className="min-h-12 min-w-12 rounded-lg border border-slate-300 bg-white text-xl font-bold disabled:opacity-40"
          >
            −
          </button>
          <button
            type="button"
            aria-label="Ingrandisci la vista"
            disabled={zoom === ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            onClick={() => setZoom((z) => nextZoom(z, 1))}
            className="min-h-12 min-w-12 rounded-lg border border-slate-300 bg-white text-xl font-bold disabled:opacity-40"
          >
            +
          </button>
        </div>
      </div>
      {/* Zoomed in, the view scrolls inside its own box: the page never scrolls sideways. */}
      <div className="w-full overflow-auto rounded-xl" data-testid="front-view-scroll">
        <div
          data-testid="front-view"
          className="relative bg-slate-300"
          style={{ width: `${zoom * 100}%`, aspectRatio: layout.aspect }}
        >
          <div aria-hidden="true" className="absolute bg-slate-400" style={place(layout.plinth)} />
          {layout.parts.map(({ compartment: c, rect }) => {
            const style = place(rect);
            if (!c.available) {
              const kind = c.frame?.kind;
              return (
                <div
                  key={c.id}
                  data-testid="front-part"
                  data-compartment={c.id}
                  className={`absolute flex flex-col items-center overflow-hidden rounded-sm border border-slate-400 bg-slate-200 text-center leading-tight text-slate-700 ${
                    kind === 'hanging' ? 'justify-start pt-4' : 'justify-center'
                  }`}
                  style={style}
                >
                  <span className="text-[11px] font-bold">{c.code}</span>
                  <span className="text-[10px]">non disponibile</span>
                  {kind === 'drawers' && (
                    <span aria-hidden="true" className="mt-1 flex w-full flex-col gap-1 px-1">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <span key={i} className="h-1 rounded bg-slate-400" />
                      ))}
                    </span>
                  )}
                </div>
              );
            }
            const count = boxes.filter((b) => b.compartmentId === c.id).length;
            const fits =
              movingModel === null ||
              fitsModel(
                movingModel,
                { compartmentId: c.id, slot: { row: 0, col: 0 } },
                compartments,
              );
            const [floor, ceiling] = c.heightFromFloorCm;
            return (
              <button
                key={c.id}
                type="button"
                data-testid="front-part"
                data-compartment={c.id}
                onClick={() => onSelect(c)}
                className={`absolute overflow-hidden rounded-sm border ${fits ? 'bg-white' : 'border-dashed bg-slate-200'} ${
                  movingModel !== null && fits ? 'border-2 border-link' : 'border-slate-400'
                }`}
                style={style}
              >
                {/* Visible code first: the accessible name starts with what is on screen. */}
                <span className="absolute top-0 left-0.5 z-10 rounded bg-white px-0.5 text-[11px] leading-4 font-bold text-slate-900">
                  {c.code}
                </span>
                <span className="sr-only">
                  {`: ${c.name}, ${count} box su ${c.slots}, ${floor}–${ceiling} cm da terra${
                    c.boxModel ? `, box ${c.boxModel}` : ''
                  }${fits ? '' : ', qui questa box non entra'}`}
                </span>
                {c.boxModel && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 right-0.5 z-10 rounded bg-white px-0.5 text-[10px] leading-4 font-semibold text-slate-900"
                  >
                    {c.boxModel}
                  </span>
                )}
                {/* Where the moving box does not fit, the contents fade (the code stays readable). */}
                <span className={`block h-full w-full ${fits ? '' : 'opacity-40'}`}>
                  <MiniGrid c={c} boxes={boxes} />
                </span>
              </button>
            );
          })}
          {layout.railTop !== null && (
            <div
              aria-hidden="true"
              className="absolute h-0.5 bg-slate-500"
              style={(() => {
                const hanging = layout.parts.find((p) => p.compartment.frame?.kind === 'hanging');
                return hanging
                  ? {
                      left: `${hanging.rect.left + 1}%`,
                      width: `${hanging.rect.width - 2}%`,
                      top: `${layout.railTop}%`,
                    }
                  : { display: 'none' };
              })()}
            />
          )}
        </div>
      </div>
      <p className="mt-1 text-[11px] text-slate-600">
        Nei vani, le box sono viste dall’alto: in basso quella davanti, in alto quella in fondo.
      </p>
    </section>
  );
}
