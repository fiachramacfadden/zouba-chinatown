import * as THREE from 'three';
import { lathe, Mesher, ObjectLod, rbox, type DetailObject, type ProfPt, type Rect } from './kit';
import { strip, tube } from './kitExtra';
import { objectMaterial } from './materials';

/**
 * Red hanging lantern of the barrel ("winter melon") kind that restaurants hang in strings down a
 * shophouse front, from "Pagoda Street entrance, Chinatown MRT Station, 2025 (01)" and "(02)"
 * (docs/objects/notes/redLantern.md): a red skin stretched over upright wire ribs between two
 * rings, square shoulders, a gold collar at each end, lanterns hooked one under the other at a
 * pitch of about 1.25 body heights; a short red knot and tassel hangs in one of the gaps.
 * Measured against the first-storey shutters: about 0.44 m across and 0.74 m tall.
 *
 * Local frame: bottom ring of the skin at y = 0, top ring at y = RLANTERN.h; hang the next lantern
 * RLANTERN.pitch lower (RLANTERN.tasselGap more where the knot and tassel hangs between two). The
 * tassel hangs down from its own origin.
 * Triangles (measured): lantern LOD 0 6,300; LOD 1 720; LOD 2 128. Tassel LOD 0 1,158; LOD 1 144; not drawn at LOD 2.
 * Textures: one 1024 set `rlantern` (albedo, normal, ORM) and the shared plastic detail tile.
 */
export const RLANTERN_RECTS = {
  skin: [0, 0, 1024, 480],
  cap: [0, 484, 640, 120],
  inside: [644, 484, 180, 120],
  wire: [828, 484, 196, 40],
  cord: [828, 528, 196, 30],
  knot: [0, 608, 200, 200],
  skirt: [204, 608, 400, 300],
  bead: [608, 608, 100, 100],
} satisfies Record<string, Rect>;

export const RLANTERN = { h: 0.74, r: 0.222, ribs: 16, ringR: 0.112, pitch: 0.9, tasselGap: 0.18 };
type Q = 0 | 1 | 2;

const SKIN: ProfPt[] = [[0.112, 0], [0.168, 0.02], [0.206, 0.066], [0.219, 0.15], [0.222, 0.37], [0.219, 0.59], [0.206, 0.674], [0.168, 0.72], [0.112, 0.74]];

function skin(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const N = RLANTERN.ribs, s = (Math.PI * 2) / N;
  lathe(m, q === 2 ? [SKIN[0], SKIN[2], SKIN[4], SKIN[6], SKIN[8]] : SKIN, RLANTERN_RECTS.skin, {
    seg: q === 0 ? N * 4 : q === 1 ? N : 8,
    sub: q === 0 ? 3 : q === 1 ? 1 : 1,
    // the skin runs straight from rib to rib (a 16-sided section), with the wire standing a little proud
    radial: q === 2 ? undefined : (a, y, r) => {
      const d = (((a - Math.PI) % s) + s) % s - s / 2; // 0 midway between two ribs
      const flat = Math.cos(Math.PI / N) / Math.cos(d);
      const full = Math.sin(Math.PI * Math.min(1, Math.max(0, y / RLANTERN.h)));
      const onRib = Math.abs(Math.abs(d) - s / 2) < 1e-3 ? 0.0016 : 0;
      return r * (1 - 0.85 * (1 - flat) * Math.pow(full, 0.3)) + onRib;
    },
  });
  return m.build();
}

function trim(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = RLANTERN_RECTS, H = RLANTERN.h, rr = RLANTERN.ringR;
  if (q === 2) {
    lathe(m, [[0.0005, -0.05], [rr, -0.05, 's'], [rr + 0.004, 0.012]], R.cap, { seg: 8, sub: 1 });
    lathe(m, [[rr + 0.004, H - 0.012], [rr, H + 0.05, 's'], [0.0005, H + 0.05]], R.cap, { seg: 8, sub: 1 });
    return m.build();
  }
  const seg = q === 0 ? 48 : 12;
  // collar: a turned-over lip on the skin, a plain band, a bead at the mouth, returned inside
  const collar: ProfPt[] = [[rr + 0.002, 0.016, 's'], [rr + 0.007, 0.006], [rr + 0.007, -0.003, 's'], [rr + 0.001, -0.007, 's'], [rr + 0.001, -0.034, 's'], [rr + 0.005, -0.037], [rr + 0.006, -0.044], [rr + 0.002, -0.05, 's'], [rr - 0.022, -0.05, 's'], [rr - 0.022, -0.03]];
  // (lathe profiles run bottom to top: the bottom collar is listed from the skin downwards, so it is reversed)
  lathe(m, [...collar].reverse(), R.cap, { seg, sub: q === 0 ? 2 : 1 });
  // the same collar turned over for the top (profile reversed so the outside still faces out)
  lathe(m, collar.map((p) => (p[2] ? [p[0], H - p[1], 's'] : [p[0], H - p[1]]) as ProfPt), R.cap, { seg, sub: q === 0 ? 2 : 1 });
  // dark inside seen through each mouth
  lathe(m, [[0.0005, -0.028], [rr - 0.022, -0.03]], R.inside, { seg: q === 0 ? 24 : 8, sub: 1 });
  lathe(m, [[rr - 0.022, H + 0.03], [0.0005, H + 0.028]], R.inside, { seg: q === 0 ? 24 : 8, sub: 1 });
  if (q === 1) return m.build();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // wire bar across each mouth; a hook above, a closed eye below
  for (const y of [-0.04, H + 0.04]) tube(m, [V(-(rr - 0.02), y, 0), V(0, y + (y < 0 ? -0.004 : 0.004), 0), V(rr - 0.02, y, 0)], 0.0016, 6, R.wire, { cap: true });
  const hook: THREE.Vector3[] = [V(0, H + 0.044, 0)];
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI * 1.45; hook.push(V(0, H + 0.054 + Math.sin(a) * 0.014 + 0.014, 0.014 * Math.cos(a) - 0.014 + 0.014)); }
  tube(m, hook, 0.0016, 6, R.wire, { cap: true });
  const eye: THREE.Vector3[] = [V(0, -0.044, 0), V(0, -0.056, 0)];
  for (let i = 0; i <= 14; i++) { const a = Math.PI / 2 + (i / 14) * Math.PI * 2; eye.push(V(0, -0.07 + Math.sin(a) * 0.014, Math.cos(a) * 0.014)); }
  tube(m, eye, 0.0016, 6, R.wire, { cap: true });
  return m.build();
}

/** Knot and tassel on a cord, 0.17 m long, hanging from the origin. */
function tassel(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = RLANTERN_RECTS;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (q === 1) {
    rbox(m, 0.034, 0.034, 0.008, 0.002, R.knot, new THREE.Matrix4().makeTranslation(0, -0.034, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 4)), { seg: 1 });
    lathe(m, [[0.0005, -0.17], [0.017, -0.168, 's'], [0.008, -0.07, 's'], [0.0005, -0.062]], R.skirt, { seg: 6, sub: 1 });
    return m.build();
  }
  tube(m, [V(0, 0, 0), V(0.001, -0.006, 0), V(0, -0.012, 0)], 0.0014, 5, R.cord);
  // flat square knot set on its point, with a small ear on three corners
  rbox(m, 0.034, 0.034, 0.009, 0.003, R.knot, new THREE.Matrix4().makeTranslation(0, -0.034, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 4)), { seg: 2 });
  for (const [ex, ey] of [[-0.027, -0.034], [0.027, -0.034], [0, -0.007]] as const) {
    const ear: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2; ear.push(V(ex + Math.cos(a) * 0.005, ey + Math.sin(a) * 0.005, 0)); }
    if (ey < -0.01) tube(m, ear, 0.0013, 4, R.cord);
  }
  tube(m, [V(0, -0.058, 0), V(0, -0.066, 0)], 0.0014, 5, R.cord);
  // bead, bound head of the tassel, and the skirt of threads
  lathe(m, [[0.0005, -0.006], [0.0045, -0.005], [0.006, 0], [0.0045, 0.005], [0.0005, 0.006]], R.bead, { seg: 10, sub: 2, at: [0, -0.066, 0] });
  lathe(m, [[0.0075, -0.092, 's'], [0.0082, -0.088], [0.0075, -0.076], [0.004, -0.072], [0.0005, -0.071]], R.bead, { seg: 12, sub: 2 });
  lathe(m, [[0.0005, -0.158], [0.0125, -0.157, 's'], [0.0118, -0.13], [0.0085, -0.092]], R.skirt, { seg: 16, sub: 2 });
  // loose outer threads: they hang a little apart and end unevenly
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.07;
    const L = 0.07 + ((i * 7) % 5) * 0.003, sw = 0.004 + ((i * 5) % 7) * 0.0012;
    const o = V(Math.sin(a), 0, Math.cos(a));
    const path = [0, 0.35, 0.7, 1].map((t) => V(o.x * (0.0082 + sw * t * t + 0.0035 * t), -0.09 - L * t, o.z * (0.0082 + sw * t * t + 0.0035 * t)));
    strip(m, path, () => V(o.z, 0, -o.x), 0.0022, [R.skirt[0] + ((i % 13) / 13) * R.skirt[2], R.skirt[1], R.skirt[2] / 13, R.skirt[3]]);
  }
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
export function redLanternGeometry(part: 'skin' | 'trim' | 'tassel', q: Q): THREE.BufferGeometry {
  const k = part + q;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'skin' ? skin(q) : part === 'trim' ? trim(q) : tassel(q)));
  return g;
}

const skinMat = (q: Q) => objectMaterial({ set: 'rlantern', finish: 'plastic', level: q, detailStrength: 0.45, detailRough: 0.25, farRoughness: 0.5 });
const trimMat = (q: Q, side: THREE.Side = THREE.FrontSide) => objectMaterial({ set: 'rlantern', finish: 'plastic', level: q, detailStrength: 0.3, farRoughness: 0.45, farMetalness: 0.4, side });

/** One lantern. At night the skin glows from the lamp inside. */
export function buildRedLantern(): DetailObject {
  const lod = (q: Q) => new ObjectLod([
    { name: 'redLanternSkin', geometry: redLanternGeometry('skin', q), material: skinMat(q) },
    { name: 'redLanternTrim', geometry: redLanternGeometry('trim', q), material: trimMat(q) },
  ]);
  return {
    lods: [lod(0), lod(1), lod(2)],
    lodDistances: [10, 34],
    setNight(night: boolean) {
      for (const q of [0, 1, 2] as const) {
        const m = skinMat(q);
        m.emissive.set('#ff3a12');
        m.emissiveIntensity = night ? 0.85 : 0;
      }
    },
  };
}

/** The knot and tassel that hangs under a lantern (not drawn at the far level). */
export function buildLanternTassel(): DetailObject {
  const part = (q: Q) => [{ name: 'redLanternTassel', geometry: redLanternGeometry('tassel', q), material: trimMat(q, THREE.DoubleSide) }];
  return { lods: [new ObjectLod(part(0)), new ObjectLod(part(1)), new ObjectLod([])], lodDistances: [10, 34], setNight() {} };
}
