import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** A second choice besides "confirm" (buttons are then stacked, full width). */
  secondary?: { label: string; onClick: () => void };
  onConfirm: () => void;
  onCancel: () => void;
}

/** Accessible modal confirmation dialog (used instead of window.confirm). */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = 'Conferma',
  cancelLabel = 'Annulla',
  danger = false,
  secondary,
  onConfirm,
  onCancel,
}: Props) {
  const titleId = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center print:hidden">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 id={titleId} className="mb-2 text-lg font-semibold">
          {title}
        </h2>
        {children && <div className="mb-4 text-slate-700">{children}</div>}
        <div className={secondary ? 'flex flex-col-reverse gap-2' : 'flex justify-end gap-2'}>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 rounded-lg px-4 font-medium text-slate-700"
          >
            {cancelLabel}
          </button>
          {secondary && (
            <button
              type="button"
              onClick={secondary.onClick}
              className="min-h-12 rounded-lg border border-brand-600 px-4 font-medium text-link"
            >
              {secondary.label}
            </button>
          )}
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            className={`min-h-12 rounded-lg px-4 font-medium text-on-accent ${
              danger ? 'bg-danger' : 'bg-brand-600'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
