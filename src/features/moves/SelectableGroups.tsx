import { useRef } from 'react';
import { ColorSwatch } from '../../components/ColorSwatch';
import { GarmentIcon } from '../../components/GarmentIcon';
import type { Catalogs } from '../../lib/catalog';
import { garmentTitle, typeOf, type GarmentGroup } from '../../lib/garments';
import type { Selection } from './selection';

/** Hold time, in ms, that selects the whole group. */
const LONG_PRESS = 500;

/**
 * Groups of identical garments to pick from. A tap adds one more of the group (after the last
 * it starts again from zero), a long press or «Tutti» takes the whole group.
 */
export function SelectableGroups({
  groups,
  selection,
  onChange,
  catalogs,
  subtitle,
}: {
  groups: readonly GarmentGroup[];
  selection: Selection;
  onChange: (key: string, count: number) => void;
  catalogs: Catalogs;
  subtitle?: (g: GarmentGroup) => string;
}) {
  return (
    <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
      {groups.map((g) => (
        <GroupRow
          key={g.key}
          group={g}
          count={selection[g.key] ?? 0}
          onChange={(n) => onChange(g.key, n)}
          catalogs={catalogs}
          subtitle={subtitle?.(g)}
        />
      ))}
    </ul>
  );
}

function GroupRow({
  group,
  count,
  onChange,
  catalogs,
  subtitle,
}: {
  group: GarmentGroup;
  count: number;
  onChange: (n: number) => void;
  catalogs: Catalogs;
  subtitle?: string;
}) {
  const { sample, garments } = group;
  const size = garments.length;
  const title = garmentTitle(sample, catalogs);
  const color = catalogs.colors.find((c) => c.id === sample.colorId);
  const timer = useRef<number | null>(null);
  const longPressed = useRef(false);

  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <li
      className={`flex items-center gap-2 p-1 ${count > 0 ? 'bg-brand-50' : ''}`}
      data-testid="select-group"
    >
      <button
        type="button"
        aria-pressed={count > 0}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left select-none"
        onPointerDown={() => {
          longPressed.current = false;
          cancel();
          timer.current = window.setTimeout(() => {
            longPressed.current = true;
            navigator.vibrate?.(20);
            onChange(size);
          }, LONG_PRESS);
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (longPressed.current) {
            longPressed.current = false;
            return;
          }
          onChange(count < size ? count + 1 : 0);
        }}
      >
        <GarmentIcon name={typeOf(sample, catalogs).icon} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 break-words font-medium">
            {color && <ColorSwatch color={color} />}
            {title}
          </span>
          {subtitle && <span className="block text-xs text-slate-600">{subtitle}</span>}
        </span>
        <span
          className={`shrink-0 rounded-full px-2 py-1 text-base font-semibold tabular-nums ${
            count > 0 ? 'bg-brand-600 text-on-accent' : 'text-slate-700'
          }`}
          data-testid="select-count"
        >
          {count > 0 ? `${count} di ${size}` : `×${size}`}
        </span>
      </button>
      {size > 1 && count < size && (
        <button
          type="button"
          onClick={() => onChange(size)}
          className="min-h-12 shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium"
        >
          Tutti
          <span className="sr-only">
            {' '}
            i {size} {title}
          </span>
        </button>
      )}
    </li>
  );
}
