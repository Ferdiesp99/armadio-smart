import { useId, useState, type FormEvent } from 'react';
import { db } from '../../db/schema';
import { quickAddItem } from '../../db/actions';
import { normalizeSpokenItem } from '../../lib/spoken';
import { MicIcon } from '../../components/icons';
import { useSpeech } from './useSpeech';

export function QuickAdd({ boxId }: { boxId: string }) {
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputId = useId();

  async function add(value: string) {
    const res = await quickAddItem(db, boxId, value);
    if (res.kind === 'invalid') {
      setFeedback('Scrivi il nome del capo, per esempio «maglie ×3».');
      return;
    }
    setFeedback(
      res.kind === 'added'
        ? `Aggiunto: ${res.item.name} ×${res.item.quantity}`
        : `${res.item.name}: ora ×${res.item.quantity}`,
    );
    setText('');
  }

  const speech = useSpeech((spoken) => {
    const normalized = normalizeSpokenItem(spoken);
    setText(normalized);
    void add(normalized);
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await add(text);
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="mt-3">
      <label htmlFor={inputId} className="mb-1 block text-sm font-medium">
        Aggiungi un capo
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="es. maglie ×3"
          autoComplete="off"
          enterKeyHint="done"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3"
        />
        {speech.supported && (
          <button
            type="button"
            onClick={speech.listening ? speech.stop : speech.start}
            aria-pressed={speech.listening}
            aria-label={speech.listening ? 'Interrompi dettatura' : 'Detta un capo'}
            className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg border ${
              speech.listening
                ? 'animate-pulse border-red-600 bg-red-50 text-red-700'
                : 'border-slate-300'
            }`}
          >
            <MicIcon />
          </button>
        )}
        <button
          type="submit"
          className="min-h-11 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
        >
          Aggiungi
        </button>
      </div>
      {speech.listening && (
        <p role="status" className="mt-1 text-sm text-slate-700">
          In ascolto… di’ per esempio «tre maglie».
        </p>
      )}
      {speech.error && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {speech.error}
        </p>
      )}
      {feedback && (
        <p role="status" className="mt-1 text-sm text-slate-700">
          {feedback}
        </p>
      )}
    </form>
  );
}
