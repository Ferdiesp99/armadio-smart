import { useState, type FormEvent } from 'react';
import type { Box, Frequency, Season } from '../../db/types';
import { db } from '../../db/schema';
import { updateBox } from '../../db/actions';
import { FREQUENCIES, FREQUENCY_LABEL, SEASONS, SEASON_LABEL } from '../../lib/labels';

const field = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3';

export function BoxEditForm({ box, onDone }: { box: Box; onDone: () => void }) {
  const [name, setName] = useState(box.name);
  const [label, setLabel] = useState(box.label);
  const [frequency, setFrequency] = useState<Frequency>(box.frequency);
  const [season, setSeason] = useState<Season>(box.season);
  const [color, setColor] = useState(box.color);
  const [notes, setNotes] = useState(box.notes ?? '');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !label.trim()) return;
    await updateBox(db, box.id, {
      name: name.trim(),
      label: label.trim().toUpperCase(),
      frequency,
      season,
      color,
      notes: notes.trim() || undefined,
    });
    onDone();
  }

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      className="space-y-3 rounded-xl bg-white p-4 shadow-sm"
    >
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <label className="block text-sm">
          Nome
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={field}
          />
        </label>
        <label className="block text-sm">
          Etichetta
          <input
            required
            maxLength={4}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className={field}
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm">
          Frequenza d’uso
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as Frequency)}
            className={field}
          >
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {FREQUENCY_LABEL[f]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Stagione
          <select
            value={season}
            onChange={(e) => setSeason(e.target.value as Season)}
            className={field}
          >
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {SEASON_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-3 text-sm">
        Colore
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="h-11 w-16 rounded border border-slate-300"
        />
      </label>
      <label className="block text-sm">
        Note
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className={`${field} py-2`}
        />
      </label>
      <div className="flex gap-2">
        <button
          type="submit"
          className="min-h-11 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
        >
          Salva
        </button>
        <button type="button" onClick={onDone} className="min-h-11 px-4">
          Annulla
        </button>
      </div>
    </form>
  );
}
