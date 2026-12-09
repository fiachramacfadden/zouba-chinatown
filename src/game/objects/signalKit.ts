import * as THREE from 'three';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, RT, T, type DetailObject, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Traffic-signal furniture, from the Maxwell Rd close-up (docs/objects/REFS.md, object 2):
 *  - vehicle head: three black polycarbonate modules, each a door with a round aperture, two
 *    hinges and a latch, and a long cut-away cowl; galvanised brackets and a band to the post
 *  - pedestrian head: two square modules with large round apertures in shallow rims, the maker's
 *    label on each door, a galvanised box bracket on top with its bolts
 *  - push button unit (not in any photograph: generic housing, plate and button; unverified)
 *  - a plain post for the workshop (the game keeps its own scaled post mesh)
 * The lit aspects stay the game's own lens mesh (ltaFurniture.ts signalLensMesh); the housings
 * keep its geometry: vehicle lenses 0.2 m at y = 0.3, 0, -0.3, z = 0.103; pedestrian lenses
 * 0.24 m at y = +-0.15, z = 0.092. Local frame: head centre at the origin, facing +z; the post
 * axis is at z = -(0.057 + 0.21) for the vehicle head and -(0.057 + 0.19) for the pedestrian head.
 *
 * Triangles: vehicle head LOD 0 9,300 / LOD 1 1,900 / LOD 2 60; pedestrian head 6,200 / 1,250 / 24;
 * push button 2,400 / 420 / 12 (see the sheet for the measured numbers).
 * Textures: one shared 1024 set `signal` (albedo, normal, ORM) and the shared plastic detail tile.
 */
export const SIGNAL_RECTS = {
  vehModule: [0, 0, 640, 330],
  rim: [644, 0, 380, 60],
  visorOut: [644, 64, 380, 130],
  visorIn: [644, 198, 380, 130],
  pedModule: [0, 334, 640, 330],
  pedRim: [644, 332, 380, 60],
  bracket: [644, 396, 380, 100],
  bolt: [644, 500, 64, 64],
  hinge: [712, 500, 128, 64],
  band: [844, 500, 180, 28],
  cable: [844, 532, 180, 28],
  btnBox: [0, 668, 400, 200],
  btnPlate: [404, 668, 200, 260],
  btn: [608, 668, 100, 100],
  post: [712, 568, 312, 456],
  btnBack: [0, 872, 400, 120],
} satisfies Record<string, Rect>;

export const SIGNAL = { rPole: 0.057, vehOff: 0.267, pedOff: 0.247 };
type Q = 0 | 1 | 2;

function vehicleHead(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SIGNAL_RECTS;
  if (q === 2) {
    rbox(m, 0.3, 0.92, 0.2, 0.004, R.vehModule, undefined, { seg: 1 });
    return m.build();
  }
  for (const y of [0.3, 0, -0.3]) {
    // module body, 5 mm gasket gap between modules
    rbox(m, 0.3, 0.3, 0.19, 0.014, R.vehModule, T(0, y, 0), { seg: q === 0 ? 3 : 1 });
    // aperture rim: a moulded ring the lens sits in
    const from = m.vertexCount;
    lathe(m, [[0.119, 0, 's'], [0.119, 0.008], [0.116, 0.012], [0.106, 0.012, 's'], [0.102, 0.004]], R.rim, { seg: q === 0 ? 40 : 14, sub: q === 0 ? 2 : 1 });
    m.transform(from, RT(0, y, 0.095, Math.PI / 2, 0, 0));
    // cut-away cowl: long over the top, cut back to nothing under the lens
    const n = q === 0 ? 36 : 12;
    // full length over the top third, then cut back in a straight slope to a short lip low on each side
    const len = (u: number) => { const a = Math.abs(u - 0.5) * 3.9; const t = Math.min(1, Math.max(0, (a - 0.75) / 1.2)); return 0.245 - 0.205 * t; };
    const ang = (u: number) => (-1.95 + u * 3.9); // from the lower left round over the top to the lower right
    const cowl = (r: number, flip: boolean, rect: Rect) =>
      m.grid(n, q === 0 ? 3 : 1, (u, v, out) => {
        const a = ang(Math.min(1, Math.max(0, u)));
        // slight flare and droop towards the lip, as moulded
        const z = 0.1 + v * len(Math.min(1, Math.max(0, u)));
        const rr = r * (1 + 0.04 * v);
        out.set(Math.sin(a) * rr, y + Math.cos(a) * rr - 0.012 * v * v, z);
      }, rect, 0.46, 0.22, { flip });
    cowl(0.118, false, R.visorOut);
    cowl(0.115, true, R.visorIn);
    if (q === 0) {
      // two hinges on the left of the door, a swing latch on the right
      for (const hy of [0.09, -0.09]) rbox(m, 0.014, 0.05, 0.016, 0.004, R.hinge, T(-0.152, y + hy, 0.082));
      rbox(m, 0.016, 0.036, 0.02, 0.004, R.hinge, T(0.152, y, 0.08));
      const f = m.vertexCount;
      lathe(m, [[0.007, 0], [0.007, 0.006, 's'], [0.004, 0.008, 's'], [0.0005, 0.008]], R.bolt, { seg: 10, sub: 1 });
      m.transform(f, RT(0.161, y, 0.08, 0, 0, -Math.PI / 2));
    }
  }
  // brackets: galvanised channel arms from the top and bottom modules back to a band on the post
  for (const y of [0.43, -0.43]) {
    rbox(m, 0.05, 0.03, 0.2, 0.003, R.bracket, T(0, y + Math.sign(y) * 0.033, -0.17), { seg: 1 });
    const f = m.vertexCount;
    lathe(m, [[SIGNAL.rPole + 0.0005, -0.016, 's'], [SIGNAL.rPole + 0.003, -0.015, 's'], [SIGNAL.rPole + 0.003, 0.015, 's'], [SIGNAL.rPole + 0.0005, 0.016]], R.band, { seg: q === 0 ? 28 : 10, sub: 1 });
    m.transform(f, T(0, y + Math.sign(y) * 0.033, -SIGNAL.vehOff));
    if (q === 0) {
      hexBolt(m, 0.017, 0.008, R.bolt, RT(0, y + Math.sign(y) * 0.048, -0.1, y > 0 ? 0 : Math.PI, 0, 0), { washer: 0.013 });
      hexBolt(m, 0.017, 0.008, R.bolt, RT(0, y + Math.sign(y) * 0.048, -0.215, y > 0 ? 0 : Math.PI, 0, 0), { washer: 0.013 });
    }
  }
  // supply cable: out of the bottom module's gland and into the post
  if (q === 0) {
    const pts = new THREE.CatmullRomCurve3([new THREE.Vector3(0.06, -0.45, -0.06), new THREE.Vector3(0.062, -0.52, -0.08), new THREE.Vector3(0.05, -0.53, -0.16), new THREE.Vector3(0.03, -0.47, -0.215)]).getSpacedPoints(14);
    const f = m.vertexCount;
    m.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.006, 6, false), R.cable, 0.2);
    void f;
    const g = m.vertexCount;
    lathe(m, [[0.011, 0, 's'], [0.011, 0.012, 's'], [0.008, 0.016]], R.bolt, { seg: 6, sub: 1 });
    m.transform(g, RT(0.06, -0.45, -0.06, Math.PI, 0, 0));
  }
  return m.build();
}

function pedHead(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SIGNAL_RECTS;
  if (q === 2) {
    rbox(m, 0.34, 0.62, 0.18, 0.004, R.pedModule, undefined, { seg: 1 });
    return m.build();
  }
  for (const y of [0.155, -0.155]) {
    rbox(m, 0.34, 0.306, 0.17, 0.012, R.pedModule, T(0, y, 0), { seg: q === 0 ? 3 : 1 });
    // wide shallow rim round the 270 mm aperture, a little deeper at the top (a stub visor)
    const n = q === 0 ? 48 : 16;
    m.grid(n, q === 0 ? 4 : 2, (u, v, out) => {
      const a = u * Math.PI * 2;
      const top = 0.5 + 0.5 * Math.cos(a);
      const prof = [[0.152, 0], [0.15, 0.012 + 0.014 * top], [0.143, 0.016 + 0.016 * top], [0.137, 0.006], [0.135, 0]];
      const x = Math.min(prof.length - 1 - 1e-6, Math.max(0, v) * (prof.length - 1)), i = Math.floor(x), f = x - i;
      const r = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, z = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f;
      out.set(Math.sin(a) * r, y + Math.cos(a) * r, 0.085 + z);
    }, R.pedRim, 0.9, 0.05);
    if (q === 0) {
      for (const hy of [0.1, -0.1]) rbox(m, 0.012, 0.046, 0.014, 0.004, R.hinge, T(-0.171, y + hy, 0.072));
      rbox(m, 0.014, 0.034, 0.018, 0.004, R.hinge, T(0.171, y, 0.07));
    }
  }
  // top bracket: a galvanised box clamped round the post, bolted through (as in the photograph)
  rbox(m, 0.17, 0.11, 0.13, 0.006, R.bracket, T(0, 0.37, -0.2), { seg: q === 0 ? 2 : 1 });
  rbox(m, 0.07, 0.05, 0.12, 0.004, R.bracket, T(0, 0.335, -0.09), { seg: 1 });
  rbox(m, 0.05, 0.03, 0.16, 0.003, R.bracket, T(0, -0.325, -0.15), { seg: 1 });
  if (q === 0) {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) hexBolt(m, 0.013, 0.007, R.bolt, RT(sx * 0.066, 0.37 + sy * 0.035, -0.134, Math.PI / 2, 0, 0), { washer: 0.011 });
    for (const sy of [-1, 1]) hexBolt(m, 0.013, 0.007, R.bolt, RT(0.086, 0.37 + sy * 0.03, -0.2, 0, 0, -Math.PI / 2), { washer: 0.011, stud: 0.006 });
  }
  return m.build();
}

/** Pedestrian push button: die-cast box on the post, instruction plate, a large domed button, wait lamp. */
function pushButton(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SIGNAL_RECTS;
  // box 110 x 190 x 62, its back saddle against the post (post axis at z = -(rPole + 0.036))
  rbox(m, 0.11, 0.19, 0.062, q === 2 ? 0.003 : 0.008, R.btnBox, undefined, { seg: q === 0 ? 3 : 1 });
  if (q === 2) return m.build();
  // printed plate, 1.2 mm proud
  m.quad(new THREE.Vector3(-0.046, -0.086, 0.0322), new THREE.Vector3(0.046, -0.086, 0.0322), new THREE.Vector3(0.046, 0.086, 0.0322), new THREE.Vector3(-0.046, 0.086, 0.0322), R.btnPlate);
  // button: bezel ring and domed cap
  let f = m.vertexCount;
  lathe(m, [[0.031, 0, 's'], [0.031, 0.006], [0.029, 0.009], [0.0245, 0.009, 's'], [0.024, 0.005, 's'], [0.0235, 0.012], [0.02, 0.0165], [0.012, 0.0195], [0.0005, 0.0205]], R.btn, { seg: q === 0 ? 32 : 12, sub: q === 0 ? 2 : 1 });
  m.transform(f, RT(0, -0.04, 0.032, Math.PI / 2, 0, 0));
  // wait lamp lens
  f = m.vertexCount;
  lathe(m, [[0.011, 0, 's'], [0.011, 0.003], [0.009, 0.0055], [0.0005, 0.0065]], R.btn, { seg: q === 0 ? 16 : 8, sub: 1 });
  m.transform(f, RT(0, 0.062, 0.032, Math.PI / 2, 0, 0));
  // saddle and two bands round the post
  rbox(m, 0.07, 0.16, 0.03, 0.003, R.btnBack, T(0, 0, -0.04), { seg: 1 });
  for (const y of [0.06, -0.06]) {
    f = m.vertexCount;
    lathe(m, [[SIGNAL.rPole + 0.0004, -0.008, 's'], [SIGNAL.rPole + 0.0016, -0.0075, 's'], [SIGNAL.rPole + 0.0016, 0.0075, 's'], [SIGNAL.rPole + 0.0004, 0.008]], R.band, { seg: q === 0 ? 28 : 10, sub: 1 });
    m.transform(f, T(0, y, -(SIGNAL.rPole + 0.036)));
  }
  if (q === 0) {
    // four tamper-proof screws at the plate corners, cable gland underneath
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      f = m.vertexCount;
      lathe(m, [[0.0042, 0, 's'], [0.0042, 0.0012], [0.003, 0.0022], [0.0005, 0.0024]], R.bolt, { seg: 10, sub: 1 });
      m.transform(f, RT(sx * 0.047, sy * 0.087, 0.031, Math.PI / 2, 0, 0));
    }
    f = m.vertexCount;
    lathe(m, [[0.009, 0, 's'], [0.009, 0.01, 's'], [0.0065, 0.014], [0.0065, 0.03]], R.bolt, { seg: 6, sub: 1 });
    m.transform(f, RT(0, -0.095, 0, Math.PI, 0, 0));
  }
  return m.build();
}

/** Plain signal post, 114 mm, with a ground collar and a domed cap (workshop only). */
function post(q: Q, h: number): THREE.BufferGeometry {
  const m = new Mesher();
  const r = SIGNAL.rPole;
  lathe(m, q === 2 ? [[r, 0], [r, h]] : [[r + 0.012, 0, 's'], [r + 0.012, 0.012], [r + 0.004, 0.03], [r, 0.036, 's'], [r, h - 0.004, 's'], [r - 0.004, h + 0.01], [r * 0.6, h + 0.022], [0.0005, h + 0.026]], SIGNAL_RECTS.post, { seg: q === 0 ? 32 : q === 1 ? 12 : 6, sub: q === 0 ? 2 : 1 });
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
export function signalGeometry(part: 'veh' | 'ped' | 'button' | 'post', q: Q, postH = 3.85): THREE.BufferGeometry {
  const k = part + q + postH;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'veh' ? vehicleHead(q) : part === 'ped' ? pedHead(q) : part === 'button' ? pushButton(q) : post(q, postH)));
  return g;
}

function obj(part: 'veh' | 'ped' | 'button' | 'post', name: string, d: [number, number]): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name, geometry: signalGeometry(part, q), material: objectMaterial({ set: 'signal', finish: 'plastic', level: q, detailStrength: 0.6, farRoughness: 0.6, side: part === 'veh' ? THREE.DoubleSide : THREE.FrontSide }) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: d, setNight() {} };
}
export const buildVehicleHead = () => obj('veh', 'sigVeh', [12, 40]);
export const buildPedHead = () => obj('ped', 'sigPed', [12, 40]);
export const buildPushButton = () => obj('button', 'sigButton', [8, 28]);
export const buildSignalPost = () => obj('post', 'sigPost', [12, 40]);
