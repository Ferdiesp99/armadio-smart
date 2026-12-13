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
      className={`@container relative flex h-full flex-col overflow-hidden rounded-lg bg-white shadow-sm ring-2 ${
        highlighted ? 'animate-pulse ring-amber-500' : moving ? 'ring-link' : 'ring-transparent'
      }`}
    >
      <div className="h-2 shrink-0" style={{ backgroundColor: box.color }} aria-hidden="true" />
      <Link to={`/box/${box.id}`} className="flex min-h-12 flex-1 flex-col px-2 pt-1">
        <span className="flex items-start justify-between gap-1">
          <span className="min-w-0 text-lg leading-tight font-bold break-all">{box.label}</span>
          <span
            className="shrink-0 rounded border border-slate-400 px-1 text-[11px] leading-4 font-bold text-slate-700"
            title={box.model === 'L' ? 'Box grande' : 'Box piccola'}
          >
            {box.model}
            <span className="sr-only"> ({box.model === 'L' ? 'grande' : 'piccola'})</span>
          </span>
        </span>
        <span className="text-sm leading-tight font-medium break-words">{box.name}</span>
        <span className="mt-1 mb-1 inline-block max-w-full self-start truncate rounded-full bg-slate-100 px-2 text-[11px] text-slate-700">
          {FREQUENCY_LABEL[box.frequency]}
        </span>
      </Link>
      {/* On the narrowest phones the two buttons wrap instead of overflowing. */}
      <div className="flex flex-wrap border-t border-slate-100">
        <button
          type="button"
          onClick={() => onStartMove(box.id)}
          className="flex min-h-12 min-w-12 flex-1 items-center justify-center gap-1 text-xs font-medium text-slate-700"
          aria-label={`Sposta ${box.name}`}
        >
          <MoveIcon width={16} height={16} />
          <span className="hidden @[5.5rem]:inline">Sposta</span>
        </button>
        {warnings.length > 0 && (
          <button
            type="button"
            onClick={() => setShowWarn((v) => !v)}
            aria-expanded={showWarn}
            aria-label={`Avviso ergonomico per ${box.name}`}
            className="flex min-h-12 min-w-12 flex-1 items-center justify-center text-amber-600 @[7rem]:flex-none"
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
