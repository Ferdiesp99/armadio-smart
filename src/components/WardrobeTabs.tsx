import { Link } from 'react-router-dom';

/** Switch between the two views of the "Armadio" tab: the map and the box list. */
export function WardrobeTabs({ current }: { current: 'map' | 'list' }) {
  const tab = (active: boolean) =>
    `flex min-h-12 flex-1 items-center justify-center rounded-lg text-sm font-medium ${
      active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-700'
    }`;
  return (
    <nav aria-label="Viste dell’armadio" className="mb-3 flex gap-1 rounded-xl bg-slate-200 p-1">
      <Link
        to="/"
        className={tab(current === 'map')}
        aria-current={current === 'map' ? 'page' : undefined}
      >
        Mappa
      </Link>
      <Link
        to="/box"
        className={tab(current === 'list')}
        aria-current={current === 'list' ? 'page' : undefined}
      >
        Elenco box
      </Link>
    </nav>
  );
}
