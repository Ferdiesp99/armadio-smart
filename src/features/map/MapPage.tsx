import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useBoxes, useCompartments } from '../../db/hooks';
import { db } from '../../db/schema';
import { moveBox, undoMove } from '../../db/actions';
import { useUndo } from '../../components/undoContext';
import type { Position } from '../../db/types';
import { ergonomicWarnings, warningsByBox } from '../../lib/ergonomics';
import { describePosition, planMove } from '../../lib/positions';
import { WardrobeMap } from './WardrobeMap';
import { RotationBanner } from './RotationBanner';
import { useNow } from '../../components/useNow';

interface PendingSwap {
  boxId: string;
  target: Position;
  message: string;
}

export function MapPage() {
  const compartments = useCompartments();
  const boxes = useBoxes();
  const [params] = useSearchParams();
  const highlightId = params.get('evidenzia');
  const [movingBoxId, setMovingBoxId] = useState<string | null>(null);
  const [pendingSwap, setPendingSwap] = useState<PendingSwap | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const showUndo = useUndo();
  const now = useNow();

  const warnings = useMemo(
    () => warningsByBox(boxes && compartments ? ergonomicWarnings(boxes, compartments) : []),
    [boxes, compartments],
  );

  useEffect(() => {
    if (!highlightId || !boxes) return;
    const el = document.querySelector(`[data-box-id="${CSS.escape(highlightId)}"]`);
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [highlightId, boxes]);

  const doMove = useCallback(
    async (boxId: string, target: Position) => {
      if (!compartments || !boxes) return;
      const name = boxes.find((b) => b.id === boxId)?.name ?? boxId;
      const plan = await moveBox(db, boxId, target);
      if (plan.kind !== 'noop') {
        setStatus(null);
        showUndo({
          message: `${name} spostata in ${describePosition(target, compartments, false)}.`,
          undo: () => undoMove(db, plan),
        });
      }
    },
    [boxes, compartments, showUndo],
  );

  const requestMove = useCallback(
    (boxId: string, target: Position) => {
      if (!compartments || !boxes) return;
      setMovingBoxId(null);
      let plan;
      try {
        plan = planMove(boxId, target, boxes, compartments);
      } catch {
        setStatus('Spostamento non valido.');
        return;
      }
      if (plan.kind === 'noop') return;
      if (plan.kind === 'swap') {
        const a = boxes.find((b) => b.id === boxId);
        const other = boxes.find((b) => b.id === plan.otherBoxId);
        const otherDest = describePosition(plan.moves[1].to, compartments, false);
        setPendingSwap({
          boxId,
          target,
          message: `La posizione è occupata da «${other?.name}». Scambiare «${a?.name}» con «${other?.name}»? «${other?.name}» andrà in ${otherDest}.`,
        });
        return;
      }
      void doMove(boxId, target);
    },
    [boxes, compartments, doMove],
  );

  if (!compartments || !boxes) return <p>Caricamento…</p>;
  const moving = movingBoxId ? boxes.find((b) => b.id === movingBoxId) : undefined;

  return (
    <section>
      <PageHeader title="Mappa">
        <Link
          to="/borsa"
          className="inline-flex min-h-11 items-center font-medium text-brand-600 underline"
        >
          Prepara borsa
        </Link>
      </PageHeader>
      {moving && (
        <div
          className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-2 rounded-xl bg-brand-600 p-3 text-on-accent"
          role="status"
        >
          <span>
            Scegli dove spostare <strong>{moving.name}</strong>
          </span>
          <button
            type="button"
            onClick={() => setMovingBoxId(null)}
            className="min-h-11 rounded-lg bg-white/20 px-3 font-medium"
          >
            Annulla
          </button>
        </div>
      )}
      {status && !moving && (
        <p role="status" className="mb-3 rounded-lg bg-green-50 p-2 text-sm text-green-800">
          {status}
        </p>
      )}
      {!moving && (
        <RotationBanner
          boxes={boxes}
          compartments={compartments}
          now={now}
          onApplied={(message, plan) => showUndo({ message, undo: () => undoMove(db, plan) })}
        />
      )}
      <WardrobeMap
        compartments={compartments}
        boxes={boxes}
        warnings={warnings}
        movingBoxId={movingBoxId}
        highlightId={highlightId}
        onStartMove={(id) => {
          setStatus(null);
          setMovingBoxId(id);
        }}
        onTarget={(target) => movingBoxId && requestMove(movingBoxId, target)}
        onDropBox={requestMove}
      />
      <ConfirmDialog
        open={pendingSwap !== null}
        title="Scambiare le box?"
        confirmLabel="Scambia"
        onCancel={() => setPendingSwap(null)}
        onConfirm={() => {
          if (pendingSwap) void doMove(pendingSwap.boxId, pendingSwap.target);
          setPendingSwap(null);
        }}
      >
        {pendingSwap?.message}
      </ConfirmDialog>
    </section>
  );
}
