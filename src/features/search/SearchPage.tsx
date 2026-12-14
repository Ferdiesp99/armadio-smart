import { useDeferredValue, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { withWardrobeNames } from '../../lib/wardrobes';
import { PageHeader } from '../../components/PageHeader';
import { db } from '../../db/schema';
import { search, type SearchResult } from '../../lib/search';
import { getSettings } from '../../db/settings';
import { getCatalogs } from '../../db/garments';
import { useNow } from '../../components/useNow';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const deferred = useDeferredValue(query);
  const now = useNow();
  const data = useLiveQuery(async () => {
    const [boxes, garments, compartments, wardrobes, catalogs] = await Promise.all([
      db.boxes.toArray(),
      db.garments.toArray(),
      db.compartments.toArray(),
      db.wardrobes.toArray(),
      getCatalogs(db),
    ]);
    const { userHeightCm } = await getSettings(db);
    return {
      boxes,
      garments,
      catalogs,
      compartments: withWardrobeNames(compartments, wardrobes),
      userHeightCm,
    };
  }, []);
  const results = useMemo(
    () => (data ? search(deferred, { ...data, now }) : []),
    [data, deferred, now],
  );

  return (
    <section>
      <PageHeader title="Cerca" />
      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className="sticky top-0 z-10 -mx-4 mb-2 bg-slate-50 px-4 py-2"
      >
        <label htmlFor="search-input" className="sr-only">
          Cerca un capo o una box
        </label>
        <input
          id="search-input"
          type="search"
          autoFocus
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Cerca un capo, es. jeans"
          value={query}
          onChange={(e) =>
            setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })
          }
          className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-lg"
        />
      </form>
      {query.trim() && data && (
        <p className="mb-2 text-sm text-slate-600" role="status">
          {results.length === 0
            ? 'Nessun risultato.'
            : results.length === 1
              ? '1 risultato'
              : `${results.length} risultati`}
        </p>
      )}
      <ul className="space-y-2">
        {results.map((r) => (
          <ResultRow key={r.group ? `g:${r.group.key}` : `box-${r.box?.id}`} r={r} />
        ))}
      </ul>
    </section>
  );
}

/** A garment out of the boxes: opens its card. */
function OutRow({ r, group }: { r: SearchResult; group: NonNullable<SearchResult['group']> }) {
  return (
    <li className="flex overflow-hidden rounded-xl bg-white shadow-sm" data-testid="search-result">
      <span className="w-2 shrink-0 bg-slate-300" aria-hidden="true" />
      <Link to={`/capi/${group.sample.id}`} className="block min-h-14 flex-1 p-3">
        <span className="font-semibold break-words">
          {r.title}
          {group.garments.length > 1 && (
            <span className="ml-1 font-normal text-slate-600">×{group.garments.length}</span>
          )}
        </span>
        <span className="block text-slate-800" data-testid="search-where">
          {r.where}
        </span>
      </Link>
    </li>
  );
}

function ResultRow({ r }: { r: SearchResult }) {
  const { title, group } = r;
  if (!r.box) return group ? <OutRow r={r} group={group} /> : null;
  return (
    <li className="flex overflow-hidden rounded-xl bg-white shadow-sm" data-testid="search-result">
      <span className="w-2 shrink-0" style={{ backgroundColor: r.box.color }} aria-hidden="true" />
      <Link to={`/?evidenzia=${r.box.id}`} className="block min-h-14 flex-1 p-3">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-semibold break-words">
            {title}
            {group && (
              <span className="ml-1 font-normal text-slate-600">×{group.garments.length}</span>
            )}
          </span>
          <span className="shrink-0 text-sm text-slate-600">
            {r.box.label} · {group ? r.box.name : 'box'}
          </span>
        </span>
        <span className="block text-slate-800" data-testid="search-where">
          {r.where}
        </span>
        {r.field === 'tag' && group && (
          <span className="block text-xs text-slate-600">
            {group.sample.tags.map((t) => `#${t}`).join(' ')}
          </span>
        )}
      </Link>
      <Link
        to={`/box/${r.box.id}`}
        className="flex min-w-14 items-center justify-center border-l border-slate-100 px-2 text-sm font-medium text-link"
        aria-label={`Apri la box ${r.box.name}`}
      >
        Apri
      </Link>
    </li>
  );
}
