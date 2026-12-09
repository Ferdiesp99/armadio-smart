import { useMemo, useState } from 'react';
import type { Box, Compartment } from '../../db/types';
import { db } from '../../db/schema';
import { moveBox } from '../../db/actions';
import type { MovePlan } from '../../lib/positions';
import { useSettings } from '../../db/settings';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { suggestRotations, type RotationSuggestion } from '../../lib/rotation';

const DISMISS_KEY = 'armadio.rotationDismissed';

function readDismissed(): string[] {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(DISMISS_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface Props {
  boxes: Box[];
  compartments: Compartment[];
  now: number;
  onApplied: (message: string, plan: MovePlan) => void;
}

/** Home banner with the seasonal rotation suggestions; one tap applies the swap (with confirmation). */
export function RotationBanner({ boxes, compartments, now, onApplied }: Props) {
  const settings = useSettings();
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const [pending, setPending] = useState<RotationSuggestion | null>(null);

  const suggestions = useMemo(
    () =>
      suggestRotations(boxes, compartments, settings, new Date(now)).filter(
        (s) => !dismissed.includes(s.id),
      ),
    [boxes, compartments, settings, now, dismissed],
  );
  if (suggestions.length === 0 && !pending) return null;

  const dismiss = (id: string) => {
    const next = [...dismissed, id];
    setDismissed(next);
    try {
      sessionStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      // Private mode: dismissal lasts until the page is closed.
    }
  };

  return (
    <>
      <ul className="mb-4 space-y-2" aria-label="Suggerimenti di stagione">
        {suggestions.map((s) => (
          <li
            key={s.id}
            className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sky-950"
            data-testid="rotation-banner"
          >
            <p className="font-semibold">{s.title}</p>
            <p className="text-sm">{s.detail}</p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setPending(s)}
                className="min-h-11 rounded-lg bg-sky-800 px-4 font-medium text-on-accent"
              >
                Applica
              </button>
              <button
                type="button"
                onClick={() => dismiss(s.id)}
                className="min-h-11 px-3 font-medium"
              >
                Non ora
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={pending !== null}
        title="Applicare il suggerimento?"
        confirmLabel={pending?.otherBoxId ? 'Scambia' : 'Sposta'}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const s = pending;
          setPending(null);
          if (!s) return;
          void moveBox(db, s.boxId, s.target).then((plan) =>
            onApplied(`Fatto: ${s.detail.charAt(0).toLowerCase()}${s.detail.slice(1)}.`, plan),
          );
        }}
      >
        {pending && (
          <>
            <span className="block font-medium">{pending.title}</span>
            <span className="block">{pending.detail}.</span>
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
