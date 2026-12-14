import { useId, useState, type FormEvent } from 'react';
import { db } from '../../db/schema';
import { getCatalogs, quickAddGarments } from '../../db/garments';
import { garmentTitle } from '../../lib/garments';
import { normalizeSpokenItem } from '../../lib/spoken';
import { MicIcon } from '../../components/icons';
import { useSpeech } from './useSpeech';

export function QuickAdd({ boxId }: { boxId: string }) {
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputId = useId();

  async function add(value: string) {
    const res = await quickAddGarments(db, boxId, value);
    const first = res.kind === 'added' ? res.garments[0] : undefined;
    if (!first) {
      setFeedback('Scrivi il capo, per esempio «3 t-shirt nere».');
      return;
    }
    const name = garmentTitle(first, await getCatalogs(db));
    const n = res.kind === 'added' ? res.garments.length : 0;
    setFeedback(n === 1 ? `Aggiunto: ${name}` : `Aggiunti ${n} × ${name}`);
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
          placeholder="es. 3 t-shirt nere Nike"
          autoComplete="off"
          enterKeyHint="done"
          className="min-h-12 min-w-0 flex-1 rounded-lg border border-slate-300 px-3"
        />
        {speech.supported && (
          <button
            type="button"
            onClick={speech.listening ? speech.stop : speech.start}
            aria-pressed={speech.listening}
            aria-label={speech.listening ? 'Interrompi dettatura' : 'Detta un capo'}
            className={`flex min-h-12 min-w-12 items-center justify-center rounded-lg border ${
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
          className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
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
