import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { UndoContext, type UndoRequest } from './undoContext';

export const UNDO_TIMEOUT_MS = 6000;

interface Toast extends UndoRequest {
  id: number;
  done?: boolean;
}

/** Provides `useUndo()` and renders the toast above the bottom navigation. Only the last action can be undone. */
export function UndoProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const nextId = useRef(1);

  const show = useCallback((req: UndoRequest) => {
    setToast((cur) => {
      const coalesce = req.key !== undefined && cur && !cur.done && cur.key === req.key;
      return {
        ...req,
        undo: coalesce ? cur.undo : req.undo,
        id: nextId.current++,
      };
    });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(
      () => setToast((cur) => (cur?.id === toast.id ? null : cur)),
      toast.done ? 2500 : UNDO_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [toast]);

  async function onUndo() {
    if (!toast || toast.done) return;
    const current = toast;
    let message = 'Annullato.';
    try {
      await current.undo();
    } catch (e) {
      message =
        e instanceof Error && e.name === 'UndoConflictError'
          ? e.message
          : 'Non è stato possibile annullare.';
    }
    setToast({ message, undo: current.undo, id: nextId.current++, done: true });
  }

  return (
    <UndoContext.Provider value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 print:hidden"
      >
        {toast && (
          <div
            data-testid="undo-toast"
            className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl bg-toast py-1 pr-1 pl-4 text-sm text-on-accent shadow-lg"
          >
            <span className="flex-1 py-2">{toast.message}</span>
            {!toast.done && (
              <button
                type="button"
                onClick={() => void onUndo()}
                className="min-h-12 rounded-lg px-4 font-semibold text-toast-action underline-offset-2 hover:underline"
              >
                Annulla
              </button>
            )}
          </div>
        )}
      </div>
    </UndoContext.Provider>
  );
}
