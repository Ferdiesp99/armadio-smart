import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useLayoutUpdate } from '../../db/preUpdate';

/**
 * On the home page, shows the "Armadio aggiornato" screen once after the update.
 * Other pages (a scanned QR, for instance) open normally.
 */
export function LayoutUpdateGate({ children }: { children: ReactNode }) {
  const update = useLayoutUpdate();
  if (update && !update.seen) return <Navigate to="/aggiornamento" replace />;
  return children;
}
