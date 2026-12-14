/** «Conferma (N)», always reachable with the thumb just above the bottom navigation. */
export function ConfirmBar({ count, onConfirm }: { count: number; onConfirm: () => void }) {
  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 mt-4">
      <button
        type="button"
        disabled={count === 0}
        onClick={onConfirm}
        className="min-h-14 w-full rounded-xl bg-brand-600 px-4 text-lg font-semibold text-on-accent shadow-lg disabled:opacity-50"
      >
        {count === 0 ? 'Scegli i capi' : `Conferma (${count})`}
      </button>
    </div>
  );
}
