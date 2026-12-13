import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Block, Scene3D } from '../../lib/scene3d';

/** Layers of the 3D view the user can show or hide. */
export interface Toggles {
  doorsOpen: boolean;
  pockets: boolean;
  zones: boolean;
  person: boolean;
}

export interface Viewer {
  update(scene: Scene3D): void;
  setToggles(t: Toggles): void;
  /** Box id under a point of the canvas (CSS pixels), if any. */
  boxAt(x: number, y: number): string | null;
  /** Screen position of the centre of the front face of each box (for tests). */
  boxCenters(): Record<string, [number, number]>;
  resize(width: number, height: number): void;
  dispose(): void;
}

const ZONE_COLOR = { green: 0x22c55e, yellow: 0xeab308, red: 0xef4444 } as const;
const DOOR_ANGLE = 1.9;

/** True when the browser can draw WebGL (false in jsdom and on very old phones). */
export function webglAvailable(): boolean {
  if (typeof window === 'undefined' || typeof WebGLRenderingContext === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

function mesh(b: Block, material: THREE.Material | THREE.Material[]): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), material);
  m.position.set(b.x, b.y, b.z);
  return m;
}

/** Front face of a box: colour band, code and name, drawn on a canvas. */
function labelTexture(label: string, name: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 256, 28);
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(label, 128, 100);
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillText(name.length > 18 ? `${name.slice(0, 17)}…` : name, 128, 150);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Creates the three.js viewer on a canvas. Throws if WebGL cannot start. */
export function createViewer(canvas: HTMLCanvasElement, data: Scene3D): Viewer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const { width: W, height: H } = data.module;

  const camera = new THREE.PerspectiveCamera(40, 1, 1, 5000);
  camera.position.set(W / 2 + 70, 160, 330);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(W / 2 - 25, H / 2, -30);
  controls.enableDamping = true;
  controls.maxDistance = 900;
  controls.minDistance = 60;
  controls.update();

  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(200, 400, 300);
  scene.add(sun);

  const content = new THREE.Group();
  scene.add(content);
  let boxMeshes: THREE.Mesh[] = [];
  let doors: { pivot: THREE.Group; side: number }[] = [];
  let layers = {
    pockets: new THREE.Group(),
    zones: new THREE.Group(),
    person: new THREE.Group(),
  };
  let toggles: Toggles = { doorsOpen: true, pockets: false, zones: false, person: false };
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  function clear() {
    content.clear();
    for (const d of disposables.splice(0)) d.dispose();
  }

  function build(s: Scene3D) {
    clear();
    const wood = track(new THREE.MeshStandardMaterial({ color: 0xd6c3a5, roughness: 0.8 }));
    for (const p of s.panels) {
      const m = mesh(p, wood);
      track(m.geometry);
      content.add(m);
    }
    const drawerMat = track(new THREE.MeshStandardMaterial({ color: 0xe7dccb }));
    for (const d of s.drawers) {
      const m = mesh(d, drawerMat);
      track(m.geometry);
      content.add(m);
    }
    if (s.rail) {
      const m = mesh(s.rail, track(new THREE.MeshStandardMaterial({ color: 0x64748b })));
      track(m.geometry);
      content.add(m);
    }

    boxMeshes = s.boxes.map((b) => {
      const side = track(new THREE.MeshStandardMaterial({ color: b.box.color }));
      const front = track(
        new THREE.MeshStandardMaterial({
          map: track(labelTexture(b.box.label, b.box.name, b.box.color)),
        }),
      );
      const m = mesh(b, [side, side, side, side, front, side]);
      track(m.geometry);
      m.userData.boxId = b.box.id;
      content.add(m);
      return m;
    });

    doors = s.doors.map((d) => {
      const pivot = new THREE.Group();
      pivot.position.set(d.hingeX, H / 2, 0.5);
      const panel = new THREE.Mesh(
        track(new THREE.BoxGeometry(d.width, H - 2, 2)),
        track(
          new THREE.MeshStandardMaterial({ color: 0xf1ece4, transparent: true, opacity: 0.92 }),
        ),
      );
      panel.position.set((d.side * d.width) / 2, 0, 1);
      pivot.add(panel);
      content.add(pivot);
      return { pivot, side: d.side };
    });

    layers = { pockets: new THREE.Group(), zones: new THREE.Group(), person: new THREE.Group() };
    const pocketMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      }),
    );
    for (const p of s.pockets) {
      const m = mesh(p, pocketMat);
      track(m.geometry);
      layers.pockets.add(m);
    }
    for (const z of s.zones) {
      const m = new THREE.Mesh(
        track(new THREE.PlaneGeometry(W + 40, z.to - z.from)),
        track(
          new THREE.MeshBasicMaterial({
            color: ZONE_COLOR[z.zone],
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        ),
      );
      m.position.set(W / 2, (z.from + z.to) / 2, 4);
      layers.zones.add(m);
    }
    const h = s.person.height;
    const skin = track(new THREE.MeshStandardMaterial({ color: 0x475569 }));
    const body = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.1 * h, 0.08 * h, 0.82 * h)),
      skin,
    );
    body.position.set(s.person.x, 0.41 * h, s.person.z);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.07 * h, 24, 16)), skin);
    head.position.set(s.person.x, h - 0.08 * h, s.person.z);
    layers.person.add(body, head);
    // Overlays are see-through: a tap goes through them to the box behind.
    for (const layer of Object.values(layers)) {
      layer.traverse((o) => (o.userData.skipPick = true));
    }
    content.add(layers.pockets, layers.zones, layers.person);
    apply();
  }

  function apply() {
    layers.pockets.visible = toggles.pockets;
    layers.zones.visible = toggles.zones;
    layers.person.visible = toggles.person;
  }

  build(data);

  let frame = 0;
  const loop = () => {
    frame = requestAnimationFrame(loop);
    const target = toggles.doorsOpen ? DOOR_ANGLE : 0;
    for (const d of doors) {
      const goal = -d.side * target;
      d.pivot.rotation.y += (goal - d.pivot.rotation.y) * 0.15;
    }
    controls.update();
    renderer.render(scene, camera);
  };
  loop();

  let framed = false;
  const raycaster = new THREE.Raycaster();
  const toNdc = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    return new THREE.Vector2((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1);
  };

  return {
    update: build,
    setToggles(t) {
      toggles = t;
      apply();
    },
    boxAt(x, y) {
      raycaster.setFromCamera(toNdc(x, y), camera);
      // Doors and other boxes in front block the ray: only the first hit counts.
      const hits = raycaster.intersectObjects(content.children, true);
      const hit = hits.find((h) => !h.object.userData.skipPick);
      return (hit?.object.userData.boxId as string | undefined) ?? null;
    },
    boxCenters() {
      const r = canvas.getBoundingClientRect();
      const out: Record<string, [number, number]> = {};
      camera.updateMatrixWorld();
      for (const m of boxMeshes) {
        const g = m.geometry as THREE.BoxGeometry;
        const v = m.position.clone().add(new THREE.Vector3(0, 0, g.parameters.depth / 2));
        v.project(camera);
        out[m.userData.boxId as string] = [((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height];
      }
      return out;
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      if (!framed) {
        // First size known: frame the whole module and the person, then leave the camera alone.
        framed = true;
        const vFov = THREE.MathUtils.degToRad(camera.fov);
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
        const fitH = (H * 1.15) / 2 / Math.tan(vFov / 2);
        const fitW = ((W + 170) * 1.1) / 2 / Math.tan(hFov / 2);
        const dir = camera.position.clone().sub(controls.target).normalize();
        camera.position.copy(controls.target).add(dir.multiplyScalar(Math.max(fitH, fitW) + 60));
        controls.update();
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      controls.dispose();
      clear();
      renderer.dispose();
    },
  };
}
