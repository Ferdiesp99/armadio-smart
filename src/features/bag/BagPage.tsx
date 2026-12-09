import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { useBoxes } from '../../db/hooks';
import { useDisplayCompartments } from '../../db/wardrobes';
import { describeStep, planBag } from '../../lib/bag';
import { boxesToMoveText } from '../../lib/positions';

const STEP_STYLE = {
  remove: 'border-amber-300 bg-amber-50',
  take: 'border-green-400 bg-green-50 font-medium',
  putBack: 'border-slate-200 bg-white',
} as const;

/** "Prepara borsa": pick the kits you need; the app says which boxes to open and in which order. */
export function BagPage() {
  const boxes = useBoxes();
  const compartments = useDisplayCompartments();
  const [params, setParams] = useSearchParams();
  const selected = useMemo(() => (params.get('box') ?? '').split(',').filter(Boolean), [params]);
  const plan = useMemo(
    () => (boxes && compartments ? planBag(selected, boxes, compartments) : null),
    [boxes, compartments, selected],
  );
  if (!boxes || !compartments || !plan) return <p>Caricamento…</p>;

  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    setParams(next.length ? { box: next.join(',') } : {}, { replace: true });
  };
  const sorted = [...boxes].sort((a, b) => a.label.localeCompare(b.label, 'it', { numeric: true }));

  return (
    <section>
      <PageHeader title="Prepara borsa" />
      <fieldset className="mb-4 rounded-xl bg-white p-4 shadow-sm">
        <legend className="sr-only">Box che ti servono</legend>
        <p className="mb-2 font-semibold">Cosa ti serve?</p>
        <ul className="flex flex-wrap gap-2">
          {sorted.map((b) => {
            const on = selected.includes(b.id);
            return (
              <li key={b.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(b.id)}
                  className={`min-h-12 rounded-full border px-4 font-medium ${
                    on ? 'border-link bg-brand-600 text-on-accent' : 'border-slate-300 bg-white'
                  }`}
                >
                  {b.name}
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>

      {selected.length > 0 && (
        <div aria-live="polite">
          <p className="mb-3 text-lg font-semibold" data-testid="bag-summary">
            {plan.totalToMove === 0
              ? 'Nessuna box da spostare.'
              : `In tutto: ${boxesToMoveText(plan.totalToMove)}.`}
          </p>
          <ol className="space-y-4">
            {plan.compartments.map((c, i) => (
              <li key={c.compartment.id} data-testid="bag-compartment">
                <h2 className="mb-1 font-semibold">
                  {i + 1}. {c.compartment.name}{' '}
                  <span className="font-normal text-slate-600">({boxesToMoveText(c.toMove)})</span>
                </h2>
                <ol className="space-y-1">
                  {c.steps.map((s, j) => (
                    <li
                      key={`${s.kind}-${s.box.id}`}
                      className={`flex gap-2 rounded-lg border p-2 ${STEP_STYLE[s.kind]}`}
                    >
                      <span className="w-5 shrink-0 text-right tabular-nums">{j + 1}.</span>
                      <span>
                        {s.kind === 'take' ? (
                          <Link to={`/box/${s.box.id}`} className="underline">
                            {describeStep(s, c.compartment)}
                          </Link>
                        ) : (
                          describeStep(s, c.compartment)
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
          {plan.outside.length > 0 && (
            <p className="mt-4 rounded-lg bg-white p-3 shadow-sm">
              Fuori dall’armadio: {plan.outside.map((b) => `«${b.name}»`).join(', ')}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
