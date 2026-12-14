import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { WardrobeTabs } from '../../components/WardrobeTabs';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useBoxes, useCompartments } from '../../db/hooks';
import { setActiveWardrobe, useActiveWardrobe } from '../../db/wardrobes';
import { boxesIn } from '../../lib/wardrobes';
import { db } from '../../db/schema';
import { moveBox, undoMove } from '../../db/actions';
import { useUndo } from '../../components/undoContext';
import type { Position } from '../../db/types';
import { ergonomicWarnings, warningsByBox } from '../../lib/ergonomics';
import { ModelMismatchError, describePosition, planMove } from '../../lib/positions';
import { WardrobeMap } from './WardrobeMap';
import { FrontView } from './FrontView';
import { AssignDialog } from './AssignDialog';
import { RotationBanner } from './RotationBanner';
import { OutNowCard } from '../moves/OutNowCard';
import { useNow } from '../../components/useNow';
import { useSettings } from '../../db/settings';
import { seasonForMonth } from '../../lib/rotation';

interface PendingSwap {
  boxId: string;
  target: Position;
  message: string;
}

export function MapPage() {
  const active = useActiveWardrobe();
  const compartments = active?.compartments;
  const allCompartments = useCompartments();
  const allBoxes = useBoxes();
  // The map shows the active wardrobe, plus the boxes outside every wardrobe.
  const boxes = useMemo(
    () => (allBoxes && compartments ? boxesIn(allBoxes, compartments) : undefined),
    [allBoxes, compartments],
  );
  const [params] = useSearchParams();
  const highlightId = params.get('evidenzia');
  const [movingBoxId, setMovingBoxId] = useState<string | null>(null);
  const [pendingSwap, setPendingSwap] = useState<PendingSwap | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assignTarget, setAssignTarget] = useState<Position | null>(null);
  const showUndo = useUndo();
  const now = useNow();
  const settings = useSettings();

  const warnings = useMemo(
    () =>
      warningsByBox(
        boxes && compartments
          ? ergonomicWarnings(boxes, compartments, {
              userHeightCm: settings.userHeightCm,
              season: seasonForMonth(new Date(now).getMonth() + 1, settings),
            })
          : [],
      ),
    [boxes, compartments, settings, now],
  );

  // "Vedi sulla mappa" for a box in another wardrobe: switch to that wardrobe.
  const highlightWardrobe = useMemo(() => {
    const box = allBoxes?.find((b) => b.id === highlightId);
    return allCompartments?.find((c) => c.id === box?.compartmentId)?.wardrobeId;
  }, [allBoxes, allCompartments, highlightId]);
  useEffect(() => {
    if (highlightWardrobe && active?.active && highlightWardrobe !== active.active.id) {
      void setActiveWardrobe(db, highlightWardrobe);
    }
  }, [highlightWardrobe, active?.active]);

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
        setError(null);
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
      } catch (e) {
        setStatus(null);
        setError(e instanceof ModelMismatchError ? e.message : 'Spostamento non valido.');
        return;
      }
      setError(null);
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
    <section data-no-pull-refresh>
      <WardrobeTabs current="map" />
      <PageHeader title="Mappa">
        <Link
          to="/borsa"
          className="inline-flex min-h-12 items-center font-medium text-link underline"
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
            className="min-h-12 rounded-lg bg-white/20 px-3 font-medium"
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
      {error && !moving && (
        <p role="alert" className="mb-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
          {error}
        </p>
      )}
      {!moving && <OutNowCard />}
      {!moving && (
        <RotationBanner
          boxes={boxes}
          compartments={compartments}
          now={now}
          onApplied={(message, plan) => showUndo({ message, undo: () => undoMove(db, plan) })}
        />
      )}
      {compartments.length === 0 && (
        <p className="mb-3 rounded-xl bg-white p-4 shadow-sm">
          Questo armadio non ha ancora vani.{' '}
          <Link to="/vani" className="font-medium text-link underline">
            Aggiungi i vani
          </Link>
        </p>
      )}
      <FrontView
        compartments={compartments}
        boxes={boxes}
        movingModel={moving?.model ?? null}
        onSelect={(c) =>
          document
            .getElementById(`vano-${c.id}`)
            ?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
        }
      />
      <WardrobeMap
        compartments={compartments}
        boxes={boxes}
        warnings={warnings}
        movingBoxId={movingBoxId}
        highlightId={highlightId}
        onStartMove={(id) => {
          setStatus(null);
          setError(null);
          setMovingBoxId(id);
        }}
        onTarget={(target) => movingBoxId && requestMove(movingBoxId, target)}
        onDropBox={requestMove}
        onAssign={setAssignTarget}
      />
      <AssignDialog
        target={assignTarget}
        boxes={boxes}
        compartments={compartments}
        onCancel={() => setAssignTarget(null)}
        onPick={(boxId) => {
          const target = assignTarget;
          setAssignTarget(null);
          if (target) requestMove(boxId, target);
        }}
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
