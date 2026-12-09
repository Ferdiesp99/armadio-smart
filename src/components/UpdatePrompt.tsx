/** "Nuova versione disponibile → Aggiorna", above the bottom navigation. */
export function UpdatePrompt({ onUpdate, onClose }: { onUpdate: () => void; onClose: () => void }) {
  return (
    <div
      role="alert"
      data-testid="update-prompt"
      className="fixed inset-x-0 top-0 z-40 flex justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] print:hidden"
    >
      <div className="flex w-full max-w-md items-center gap-2 rounded-xl bg-toast py-1 pr-1 pl-4 text-sm text-on-accent shadow-lg">
        <span className="flex-1 py-2">Nuova versione disponibile</span>
        <button
          type="button"
          onClick={onUpdate}
          className="min-h-12 rounded-lg px-3 font-semibold text-toast-action"
        >
          Aggiorna
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Più tardi"
          className="min-h-12 min-w-12 rounded-lg text-lg"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
