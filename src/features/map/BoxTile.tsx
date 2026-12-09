import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Box } from '../../db/types';
import type { ErgoWarning } from '../../lib/ergonomics';
import { FREQUENCY_LABEL } from '../../lib/labels';
import { MoveIcon, WarningIcon } from '../../components/icons';

interface Props {
  box: Box;
  warnings: ErgoWarning[];
  highlighted: boolean;
  moving: boolean;
  onStartMove: (boxId: string) => void;
}

export function BoxTile({ box, warnings, highlighted, moving, onStartMove }: Props) {
  const [showWarn, setShowWarn] = useState(false);
  return (
    <div
      data-testid="box-tile"
      data-box-id={box.id}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', box.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      className={`relative flex h-full flex-col overflow-hidden rounded-lg bg-white shadow-sm ring-2 ${
        highlighted
          ? 'animate-pulse ring-amber-500'
          : moving
            ? 'ring-brand-600'
            : 'ring-transparent'
      }`}
    >
      <div className="h-2 shrink-0" style={{ backgroundColor: box.color }} aria-hidden="true" />
      <Link
        to={`/box/${box.id}`}
        className="flex min-h-11 flex-1 flex-col px-2 pt-1"
        aria-label={`${box.label} ${box.name}, frequenza ${FREQUENCY_LABEL[box.frequency].toLowerCase()}`}
      >
        <span className="text-lg leading-tight font-bold">{box.label}</span>
        <span className="text-sm leading-tight font-medium break-words">{box.name}</span>
        <span className="mt-1 mb-1 inline-block self-start rounded-full bg-slate-100 px-2 text-[11px] text-slate-700">
          {FREQUENCY_LABEL[box.frequency]}
        </span>
      </Link>
      <div className="flex border-t border-slate-100">
        <button
          type="button"
          onClick={() => onStartMove(box.id)}
          className="flex min-h-11 flex-1 items-center justify-center gap-1 text-xs font-medium text-slate-700"
          aria-label={`Sposta ${box.name}`}
        >
          <MoveIcon width={16} height={16} />
          Sposta
        </button>
        {warnings.length > 0 && (
          <button
            type="button"
            onClick={() => setShowWarn((v) => !v)}
            aria-expanded={showWarn}
            aria-label={`Avviso ergonomico per ${box.name}`}
            className="flex min-h-11 min-w-11 items-center justify-center text-amber-600"
          >
            <WarningIcon width={20} height={20} />
          </button>
        )}
      </div>
      {showWarn && (
        <div
          role="note"
          className="border-t border-amber-200 bg-amber-50 p-2 text-xs text-amber-900"
        >
          {warnings.map((w) => (
            <p key={w.kind}>{w.message}</p>
          ))}
        </div>
      )}
    </div>
  );
}
