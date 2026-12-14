import type { ReactNode } from 'react';

/** Toggle chip (filters, attributes): 48 px tall, state exposed with `aria-pressed`. */
export function Chip({
  pressed,
  onClick,
  children,
  label,
  disabled,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  /** Accessible name, when the content is not enough (e.g. a count). */
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium whitespace-nowrap disabled:opacity-50 ${
        pressed
          ? 'border-brand-600 bg-brand-600 text-on-accent'
          : 'border-slate-300 bg-white text-slate-800'
      }`}
    >
      {children}
    </button>
  );
}
