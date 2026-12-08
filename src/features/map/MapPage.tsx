import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { useBoxes, useCompartments } from '../../db/hooks';
import { slotName } from '../../lib/positions';

// M1: simple list view. The schematic side-section map arrives in M2.
export function MapPage() {
  const compartments = useCompartments();
  const boxes = useBoxes();
  if (!compartments || !boxes) return <p>Caricamento…</p>;
  const outside = boxes.filter((b) => b.compartmentId === null);
  return (
    <section>
      <PageHeader title="Mappa" />
      <ol className="space-y-4">
        {compartments.map((c) => (
          <li key={c.id} className="rounded-xl bg-white p-3 shadow-sm">
            <h2 className="mb-2 font-semibold">{c.name}</h2>
            <ul className="grid grid-cols-3 gap-2">
              {Array.from({ length: c.slots }, (_, slot) => {
                const box = boxes.find((b) => b.compartmentId === c.id && b.slotIndex === slot);
                return (
                  <li key={slot} data-testid="slot" className="text-xs text-slate-500">
                    <div className="mb-1">{slotName(slot, c.slots)}</div>
                    {box ? (
                      <Link
                        to={`/box/${box.id}`}
                        data-testid="box-tile"
                        className="flex min-h-11 items-center rounded-lg px-2 py-2 text-sm font-medium text-white"
                        style={{ backgroundColor: box.color }}
                      >
                        {box.label} · {box.name}
                      </Link>
                    ) : (
                      <div className="flex min-h-11 items-center justify-center rounded-lg border border-dashed border-slate-300">
                        libera
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {outside.length > 0 && (
        <p className="mt-4 text-sm text-slate-600">Fuori dall’armadio: {outside.length} box</p>
      )}
    </section>
  );
}
