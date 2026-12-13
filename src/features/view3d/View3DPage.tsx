import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { useBoxes } from '../../db/hooks';
import { useSettings } from '../../db/settings';
import { useActiveWardrobe } from '../../db/wardrobes';
import { describeAccess } from '../../lib/ergonomics';
import { positionOf } from '../../lib/positions';
import { buildScene } from '../../lib/scene3d';
import { boxesIn } from '../../lib/wardrobes';
import { createViewer, webglAvailable, type Toggles, type Viewer } from './renderScene';

/** Max distance (px) between press and release for a tap (more is a rotation). */
const TAP_SLOP = 8;

/**
 * 3D view of the real wardrobe (loaded only when opened: three.js is large).
 * Rotate with one finger, zoom with two; tap a box to open it.
 */
export function View3DPage() {
  const active = useActiveWardrobe();
  const allBoxes = useBoxes();
  const settings = useSettings();
  const compartments = active?.compartments;
  const boxes = useMemo(
    () => (allBoxes && compartments ? boxesIn(allBoxes, compartments) : undefined),
    [allBoxes, compartments],
  );
  const scene = useMemo(
    () => (compartments && boxes ? buildScene(compartments, boxes, settings.userHeightCm) : null),
    [compartments, boxes, settings.userHeightCm],
  );
  const [toggles, setToggles] = useState<Toggles>({
    doorsOpen: true,
    pockets: false,
    zones: false,
    person: false,
  });
  const [supported] = useState(webglAvailable);

  if (!compartments || !boxes) return <p>Caricamento…</p>;

  const toggle = (key: keyof Toggles, label: string) => (
    <button
      type="button"
      aria-pressed={toggles[key]}
      onClick={() => setToggles((t) => ({ ...t, [key]: !t[key] }))}
      className={`min-h-12 rounded-lg border px-3 text-sm font-medium ${
        toggles[key]
          ? 'border-brand-600 bg-brand-600 text-on-accent'
          : 'border-slate-300 bg-white text-slate-800'
      }`}
    >
      {label}
    </button>
  );

  return (
    <section>
      <PageHeader title="Vista 3D">
        <Link to="/" className="inline-flex min-h-12 items-center font-medium text-link underline">
          Mappa
        </Link>
      </PageHeader>
      {!scene ? (
        <p className="rounded-xl bg-white p-4 shadow-sm">
          La vista 3D è disponibile per l’armadio reale. Questo armadio non ha le misure dei vani.
        </p>
      ) : !supported ? (
        <p role="note" className="rounded-xl bg-amber-50 p-4 text-amber-900">
          La vista 3D non è disponibile su questo dispositivo (WebGL assente). Usa la mappa.
        </p>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Cosa mostrare">
            {toggle('doorsOpen', 'Ante aperte')}
            {toggle('pockets', 'Tasche')}
            {toggle('zones', 'Zone di comodità')}
            {toggle('person', `Persona (${settings.userHeightCm} cm)`)}
          </div>
          <Canvas3D scene={scene} toggles={toggles} />
          <p className="mt-1 text-xs text-slate-600">
            Trascina per ruotare, avvicina due dita per lo zoom, tocca una box per aprirla.
          </p>
        </>
      )}
      <h2 className="mt-4 mb-2 font-semibold">Box nell’armadio</h2>
      <ul className="space-y-1">
        {boxes
          .filter((b) => b.compartmentId !== null)
          .sort((a, b) => a.label.localeCompare(b.label, 'it', { numeric: true }))
          .map((b) => (
            <li key={b.id}>
              <Link
                to={`/box/${b.id}`}
                className="flex min-h-12 items-center gap-2 rounded-lg bg-white px-3 shadow-sm"
              >
                <span
                  aria-hidden="true"
                  className="h-6 w-2 shrink-0 rounded"
                  style={{ backgroundColor: b.color }}
                />
                <span className="min-w-0">
                  <span className="font-semibold">
                    {b.label} · {b.name}
                  </span>
                  <span className="block text-xs text-slate-600">
                    {describeAccess(positionOf(b), compartments, settings.userHeightCm)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
}

function Canvas3D({
  scene,
  toggles,
}: {
  scene: NonNullable<ReturnType<typeof buildScene>>;
  toggles: Toggles;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();

  // Created once; later data changes update the same viewer.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let viewer: Viewer;
    try {
      viewer = createViewer(canvas, scene);
    } catch {
      // The canvas exists only after mounting: WebGL errors can only surface here.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off fallback
      setFailed(true);
      return;
    }
    viewerRef.current = viewer;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) viewer.resize(entry.contentRect.width, entry.contentRect.height);
    });
    ro.observe(canvas);
    // For automated tests: where each box is on screen.
    const timer = window.setInterval(() => {
      canvas.dataset.boxCenters = JSON.stringify(viewer.boxCenters());
    }, 250);
    return () => {
      window.clearInterval(timer);
      ro.disconnect();
      viewer.dispose();
      viewerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene is pushed by the effect below
  }, []);

  useEffect(() => viewerRef.current?.update(scene), [scene]);
  useEffect(() => viewerRef.current?.setToggles(toggles), [toggles]);

  const press = useRef<[number, number] | null>(null);

  if (failed) {
    return (
      <p role="note" className="rounded-xl bg-amber-50 p-4 text-amber-900">
        La vista 3D non è partita su questo dispositivo. Usa la mappa.
      </p>
    );
  }
  return (
    <canvas
      ref={canvasRef}
      data-testid="view3d-canvas"
      aria-label="Armadio in 3D: le box sono elencate sotto"
      role="img"
      className="block h-[65vh] min-h-80 w-full touch-none rounded-xl bg-slate-100"
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        press.current = [e.clientX - r.left, e.clientY - r.top];
      }}
      onPointerUp={(e) => {
        const start = press.current;
        press.current = null;
        if (!start) return;
        const r = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        if (Math.hypot(x - start[0], y - start[1]) > TAP_SLOP) return;
        const id = viewerRef.current?.boxAt(x, y);
        if (id) navigate(`/box/${id}`);
      }}
    />
  );
}
