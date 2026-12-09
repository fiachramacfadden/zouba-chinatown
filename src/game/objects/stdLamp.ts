import * as THREE from 'three';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, T, type DetailObject, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Standard galvanised street-lighting column (arterial roads). NO reference photograph was
 * available for this object (docs/objects/REFS.md): it keeps the envelope of the earlier model
 * (9.6 m, tapered round shaft, outreach arm to 1.45 m, slim LED lantern) and adds only the
 * construction every such column has: flange plate on four holding-down bolts with nuts, washers
 * and stud ends, a weld bead at the foot, a flush service door with a lock, the arm spigot joint,
 * and a lantern shell with a flat glass underneath. The lit diffuser stays the game's lens mesh.
 *
 * Local frame: base centre at the origin, arm along +z (and -z when twin).
 * Triangles (single arm): LOD 0 9,900; LOD 1 1,700; LOD 2 150 (measured numbers on the sheet).
 * Textures: one 1024 set `slamp` (albedo, normal, ORM) and the shared galvanised detail tile.
 */
export const SLAMP_RECTS = {
  shaftLo: [0, 0, 400, 700],
  shaftHi: [404, 0, 100, 1024],
  flange: [0, 704, 400, 160],
  collar: [0, 868, 400, 60],
  weld: [0, 932, 400, 28],
  door: [508, 0, 200, 420],
  bolt: [508, 424, 96, 96],
  lock: [608, 424, 96, 96],
  arm: [508, 524, 516, 48],
  lanTop: [508, 576, 516, 220],
  lanBot: [508, 800, 516, 220],
  spigot: [712, 0, 312, 100],
} satisfies Record<string, Rect>;

const H = 9.6;
const rAt = (y: number) => THREE.MathUtils.lerp(0.13, 0.065, Math.min(1, Math.max(0, y / (H - 0.8))));
export const SLAMP_DOOR = { y0: 0.62, y1: 1.08, half: 0.42 };
type Q = 0 | 1 | 2;

function build(q: Q, twin: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SLAMP_RECTS;
  const seg = q === 0 ? 48 : q === 1 ? 14 : 6;
  if (q < 2) rbox(m, 0.42, 0.025, 0.42, 0.003, R.flange, T(0, 0.0125, 0), { seg: 1, noBottom: true });
  lathe(m, [[rAt(0.025), 0.025], [rAt(2.4), 2.4]], R.shaftLo, { seg, sub: 1 });
  lathe(m, [[rAt(2.4), 2.4], [rAt(H - 0.8), H - 0.8]], R.shaftHi, { seg: q === 0 ? 24 : seg, sub: 1 });
  if (q < 2) {
    // fillet weld between shaft and flange
    lathe(m, [[rAt(0) + 0.011, 0.025, 's'], [rAt(0) + 0.009, 0.03], [rAt(0) + 0.004, 0.036], [rAt(0) + 0.0005, 0.039]], R.weld, { seg, sub: q === 0 ? 2 : 1, radial: q === 0 ? (a, _y, r) => r + 0.0012 * Math.sin(a * 61) * Math.sin(a * 7) : undefined });
    // arm spigot: the arm's socket slips over the shaft top, held by two rows of set screws
    lathe(m, [[0.066, H - 0.93, 's'], [0.0775, H - 0.92], [0.0785, H - 0.9], [0.0785, H - 0.72, 's'], [0.07, H - 0.7], [0.05, H - 0.69]], R.spigot, { seg: q === 0 ? 28 : 12, sub: q === 0 ? 2 : 1 });
    // service door on the footway side (-z): a flush plate curved to the shaft in a rolled frame
    const D = SLAMP_DOOR, n = q === 0 ? 10 : 2;
    const rr = (v: number) => rAt(D.y0 + v * (D.y1 - D.y0));
    m.grid(n, n, (u, v, out) => {
      const a = Math.PI - D.half + u * D.half * 2;
      const e = Math.min(u, 1 - u) * D.half * 2 * 0.12, e2 = Math.min(v, 1 - v) * (D.y1 - D.y0);
      const proud = 0.003 * Math.min(1, Math.min(e, e2) / 0.006);
      const r = rr(v) + (q === 0 ? proud : 0.0025);
      out.set(Math.sin(a) * r, D.y0 + v * (D.y1 - D.y0), Math.cos(a) * r);
    }, R.door, 0.1, D.y1 - D.y0);
  }
  if (q === 0) {
    // holding-down bolts: washer, nut, stud end
    for (const [x, z] of [[0.16, 0.16], [-0.16, 0.16], [0.16, -0.16], [-0.16, -0.16]]) hexBolt(m, 0.036, 0.022, R.bolt, RT(x, 0.025, z, 0, 0.3 + x * 2 + z, 0), { washer: 0.033, stud: 0.018 });
    // door lock (triangular key) and the set screws of the spigot
    let f = m.vertexCount;
    lathe(m, [[0.011, 0], [0.011, 0.003, 's'], [0.0095, 0.0042, 's'], [0.0062, 0.0042, 's'], [0.0055, 0.001, 's'], [0.0005, 0.001]], R.lock, { seg: 14, sub: 1 });
    m.transform(f, RT(0, SLAMP_DOOR.y1 - 0.06, -rAt(1.02) - 0.003, -Math.PI / 2, 0, 0));
    for (const y of [H - 0.88, H - 0.76]) for (let k = 0; k < 3; k++) {
      f = m.vertexCount;
      lathe(m, [[0.007, 0], [0.007, 0.004, 's'], [0.004, 0.005, 's'], [0.0005, 0.005]], R.lock, { seg: 6, sub: 1 });
      m.transform(f, new THREE.Matrix4().makeRotationY(0.5 + (k * Math.PI * 2) / 3).multiply(RT(0, y, 0.0785, Math.PI / 2, 0, 0)));
    }
  }
  for (const s of twin ? [1, -1] : [1]) {
    const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(0, H - 0.72, 0), new THREE.Vector3(0, H - 0.1, 0), new THREE.Vector3(0, H + 0.12, s * 0.35), new THREE.Vector3(0, H + 0.2, s * 1.45));
    sweepYZ(m, curve.getSpacedPoints(q === 0 ? 30 : q === 1 ? 10 : 4), roundSection(0.045, q === 0 ? 16 : q === 1 ? 8 : 4), R.arm, { caps: false, scale: (t) => 1 - 0.28 * t });
    // lantern: 0.78 m shell, wide at the front, narrowing into the spigot entry; crowned top with
    // cooling ribs, flat underside
    const L = 0.78, nu = q === 0 ? 20 : q === 1 ? 8 : 3, nv = q === 0 ? 12 : q === 1 ? 6 : 2;
    const half = (u: number) => 0.075 + (0.17 - 0.075) * Math.sin(Math.min(1, u * 1.25) * Math.PI / 2) * (u > 0.86 ? Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2)) * 0.5 + 0.5 : 1);
    const from = m.vertexCount;
    const shell = (top: boolean) =>
      m.grid(nu, nv, (u, v, out) => {
        u = Math.min(1, Math.max(0, u)); v = Math.min(1, Math.max(0, v));
        const x = (v * 2 - 1) * half(u);
        const c = Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 2));
        const nose = u > 0.9 ? Math.sqrt(Math.max(0, 1 - ((u - 0.9) / 0.1) ** 2)) : 1;
        const rib = top && q === 0 && u > 0.12 && u < 0.5 ? 0.004 * Math.max(0, Math.sin(u * 150)) * c : 0;
        const y = top ? (0.035 + 0.05 * c * (0.55 + 0.45 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2))) * nose + rib : -0.03 * Math.pow(c, 0.25) * nose;
        out.set(top ? x : -x, y, u * L);
      }, top ? R.lanTop : R.lanBot, L, 0.36);
    shell(true);
    shell(false);
    m.transform(from, new THREE.Matrix4().makeTranslation(0, H + 0.24, s * 1.4).multiply(new THREE.Matrix4().makeRotationY(s < 0 ? Math.PI : 0)).multiply(new THREE.Matrix4().makeRotationX(-0.09)));
  }
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
export function stdLampGeometry(q: Q, twin: boolean) {
  const k = `${q}${twin}`;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = build(q, twin)));
  return g;
}

export function buildStdLamp(o: { twin: boolean }): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name: 'slamp', geometry: stdLampGeometry(q, o.twin), material: objectMaterial({ set: 'slamp', finish: 'galv', level: q, farRoughness: 0.5, farMetalness: 0.5 }) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [16, 55], setNight() {} };
}
