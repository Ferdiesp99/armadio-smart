import { useId } from 'react';
import { Chip } from '../../components/Chip';
import { ColorSwatch } from '../../components/ColorSwatch';
import { GarmentIcon } from '../../components/GarmentIcon';
import type { Fit } from '../../db/types';
import { FITS, TYPE_GROUPS, type Catalogs } from '../../lib/catalog';

/** Grid of type icons, by group. One tap chooses. */
export function TypePicker({
  catalogs,
  value,
  onChange,
  collapsible,
}: {
  catalogs: Catalogs;
  value: string | null;
  onChange: (typeId: string) => void;
  /** Closed by default, showing the chosen type (garment card). */
  collapsible?: boolean;
}) {
  const groups = [...new Set([...TYPE_GROUPS, ...catalogs.types.map((t) => t.group)])];
  const grid = (
    <fieldset className="mb-3">
      <legend className={collapsible ? 'sr-only' : 'mb-1 font-medium'}>Tipo</legend>
      {groups.map((group) => {
        const types = catalogs.types.filter((t) => t.group === group);
        if (types.length === 0) return null;
        return (
          <div key={group} className="mb-2">
            <p className="mb-1 text-xs font-medium text-slate-600 uppercase">{group}</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
              {types.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={value === t.id}
                  onClick={() => onChange(t.id)}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border p-1 text-center text-xs leading-tight font-medium ${
                    value === t.id
                      ? 'border-brand-600 bg-brand-600 text-on-accent'
                      : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <GarmentIcon name={t.icon} />
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </fieldset>
  );
  if (!collapsible) return grid;
  const chosen = catalogs.types.find((t) => t.id === value);
  return (
    <details className="mb-3 rounded-xl bg-white p-2 shadow-sm">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-medium">
        {chosen && <GarmentIcon name={chosen.icon} />}
        Tipo · {chosen?.name ?? 'da scegliere'}
      </summary>
      {grid}
    </details>
  );
}

/** Colour swatches; tapping the chosen one again removes it. */
export function ColorPicker({
  catalogs,
  value,
  onChange,
  legend = 'Colore',
}: {
  catalogs: Catalogs;
  value: string | null | undefined;
  onChange: (colorId: string | null) => void;
  legend?: string;
}) {
  return (
    <fieldset className="mb-3">
      <legend className="mb-1 font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {catalogs.colors.map((c) => (
          <Chip
            key={c.id}
            pressed={value === c.id}
            onClick={() => onChange(value === c.id ? null : c.id)}
          >
            <ColorSwatch color={c} size={18} />
            {c.name}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

export function FitPicker({
  value,
  onChange,
}: {
  value: Fit | undefined;
  onChange: (fit: Fit | null) => void;
}) {
  return (
    <fieldset className="mb-3">
      <legend className="mb-1 font-medium">Vestibilità</legend>
      <div className="flex flex-wrap gap-2">
        {FITS.map((f) => (
          <Chip
            key={f.id}
            pressed={value === f.id}
            onClick={() => onChange(value === f.id ? null : f.id)}
          >
            {f.name}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

/** Text field with the brands already used as suggestions. */
export function BrandInput({
  value,
  onChange,
  onCommit,
  brands,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Called when the field is left or Enter is pressed. */
  onCommit?: () => void;
  brands: readonly string[];
  id?: string;
}) {
  const auto = useId();
  const inputId = id ?? auto;
  const listId = `${inputId}-brands`;
  return (
    <div className="mb-3">
      <label htmlFor={inputId} className="mb-1 block font-medium">
        Marca
      </label>
      <input
        id={inputId}
        list={listId}
        value={value}
        autoComplete="off"
        autoCapitalize="words"
        enterKeyHint="done"
        onChange={(e) => onChange(e.target.value)}
        onBlur={onCommit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onCommit?.();
          }
        }}
        className="block min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3"
      />
      <datalist id={listId}>
        {brands.map((b) => (
          <option key={b} value={b} />
        ))}
      </datalist>
    </div>
  );
}
