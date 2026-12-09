import { createContext, useContext } from 'react';

export interface UndoRequest {
  /** What just happened, e.g. "Jeans spostata in Vano basso → fondo." */
  message: string;
  /** Reverts the action. May throw (e.g. `UndoConflictError`). */
  undo: () => Promise<void>;
  /**
   * Toasts with the same key coalesce: the message is updated but the first undo is kept,
   * so tapping "+" three times and then "Annulla" goes back to the starting quantity.
   */
  key?: string;
}

export const UndoContext = createContext<(req: UndoRequest) => void>(() => {});

/** Shows the "Annulla" toast for the action just performed. */
export function useUndo() {
  return useContext(UndoContext);
}
