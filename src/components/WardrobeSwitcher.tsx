import { useId } from 'react';
import { db } from '../db/schema';
import { setActiveWardrobe, useWardrobes } from '../db/wardrobes';

/** Selector shown at the top of every page, only when there is more than one wardrobe. */
export function WardrobeSwitcher() {
  const state = useWardrobes();
  const id = useId();
  if (!state || state.wardrobes.length < 2) return null;
  return (
    <div className="mb-3 flex items-center gap-2 print:hidden">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        Armadio
      </label>
      <select
        id={id}
        value={state.active?.id ?? ''}
        onChange={(e) => void setActiveWardrobe(db, e.target.value)}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-medium"
      >
        {state.wardrobes.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </select>
    </div>
  );
}
