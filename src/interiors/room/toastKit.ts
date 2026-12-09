// The toast side of a kopitiam back counter, as it is: a charcoal grill (a sheet-steel trough of
// charcoal on a bed of its own ash, a blackened rack, embers that glow), bread toasted in hinged wire
// clamps, slices that are slices (the crowned outline of a sandwich loaf, a crust round it, crumb that
// is all holes, curled by the heat), butter cut from a foil-wrapped block, kaya in an enamel tub, the
// board they are spread on, crumbs everywhere. Every part reads the larder atlas ('food' material),
// except the embers ('foodLit') and the steel ('steel').
// Each builder stands at `m`, origin on the surface it sits on, front toward +z.
// Triangles at level 0: slice 1 150 (instanced, three outlines), clamp 1 900, grill trough 2 600, charcoal
// lump 80 (instanced), ash bed 1 150, butter block 1 400, slab 300, kaya tub 1 500, crumb 20 (instanced).
// Level 1 keeps the trough, a flat bed of coals and boxes for the bread; level 2 nothing.
import * as THREE from 'three';
import { bar, cyl, lathe, M, merge, quad, tint, tube, uvReg, uvSwatch, uvTop, type Geo, type RoomKit } from './geo';
import { DECAL, decalFlat } from './decals';
import { FOOD, FOOD_SIZE as S } from './larder';
import { fbm, hash2, lcg, smooth, vnoise } from './noise';
import { KAYA, spillFlat } from './spills';
import { panel, steel } from './stainless';
import type { Reg } from './bake';

const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => m.clone().multiply(M(x, y, z, ry, rx, rz));
const sw = (g: Geo, r: Reg, ppm = 900, axis: 'x' | 'y' | 'z' = 'x') => uvSwatch(g, r, S, ppm, axis);

// ------------------------------------------------------------------ geometry helpers
/** Non-indexed triangles from flat arrays (positions, normals, uvs), three vertices each. */
function tris(p: number[], n: number[], uv: number[]): Geo {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const reg = (r: Reg, u: number, v: number, pad = 1.5): [number, number] => [(r.x + pad + u * (r.w - 2 * pad)) / S, 1 - (r.y + pad + v * (r.h - 2 * pad)) / S];

/**
 * A box with every edge and corner rounded to r, cut into `seg` steps a side, with true normals:
 * soft things (butter, a loaf, a sack) and cast things. Centred.
 */
export function softBox(w: number, h: number, d: number, r: number, seg = 6): Geo {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg).toNonIndexed();
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const ix = w / 2 - r, iy = h / 2 - r, iz = d / 2 - r;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    c.set(Math.max(-ix, Math.min(ix, v.x)), Math.max(-iy, Math.min(iy, v.y)), Math.max(-iz, Math.min(iz, v.z)));
    const n = v.clone().sub(c);
    if (n.lengthSq() < 1e-12) n.set(nor.getX(i), nor.getY(i), nor.getZ(i));
    n.normalize();
    pos.setXYZ(i, c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

// ------------------------------------------------------------------ a slice of bread
/** Outline of a slice of a sandwich loaf: square shoulders below, a domed crown above (radius at angle t). */
function outlineR(t: number, seed: number) {
  const c = Math.cos(t), s = Math.sin(t);
  const a = 0.054, b = s > 0 ? 0.061 : 0.05, n = s > 0 ? 2.6 + 1.6 * (1 - s) : 5;
  const r = Math.pow(Math.pow(Math.abs(c / a), n) + Math.pow(Math.abs(s / b), n), -1 / n);
  // hand-sliced and baked: never true
  return r * (1 + 0.035 * (vnoise(c * 2.2 + 7, s * 2.2 + 3, 0, seed) - 0.5) + 0.012 * Math.sin(t * 9 + seed));
}
/**
 * A slice lying flat, 11 x 11.5 cm, `thick` metres, the crown toward -z. `face` is the larder region of
 * its faces (top; the bottom takes `under`), the crust round it from `crust`. `curl` lifts the edges (a
 * slice that has been over heat), `warp` twists it.
 */
export function sliceGeo(seed: number, face: Reg, under: Reg, crust: Reg, o: { thick?: number; curl?: number; warp?: number; rings?: number; segs?: number } = {}): Geo {
  const T = o.thick ?? 0.011, curl = o.curl ?? 0, warp = o.warp ?? 0, NR = o.rings ?? 7, NA = o.segs ?? 44;
  const ring = [0, 0.22, 0.42, 0.6, 0.75, 0.87, 0.958, 1].slice(0, NR + 1).map((x, i, a) => (i === a.length - 1 ? 1 : x));
  const RIM = ring.length - 2; // the outer band is crust seen from above
  const lift = (x: number, z: number) => curl * (x * x + z * z) * 70 + warp * x * z * 160;
  const bump = (x: number, z: number) => 0.0007 * (fbm(x * 9 + 0.5, z * 9 + 0.5, 3, 3, seed, 0.5, false) - 0.5) + 0.00035 * (vnoise(x * 400, z * 400, 0, seed + 1) - 0.5);
  const P = (k: number, j: number, top: boolean): [number, number, number] => {
    const t = (j / NA) * Math.PI * 2, r = outlineR(t, seed) * ring[k];
    // the crown at -z
    const x = Math.cos(t) * r, z = -Math.sin(t) * r;
    const edge = smooth(0.8, 1, ring[k]);
    const y = top ? T - 0.0012 * edge + bump(x, z) : 0.0006 * edge;
    return [x, y + lift(x, z), z];
  };
  const p: number[] = [], n: number[] = [], uv: number[] = [];
  const e = 0.0015;
  const nrm = (x: number, z: number, top: boolean): [number, number, number] => {
    const f = (a: number, b: number) => lift(a, b) + (top ? bump(a, b) : 0);
    const dx = (f(x + e, z) - f(x - e, z)) / (2 * e), dz = (f(x, z + e) - f(x, z - e)) / (2 * e);
    const l = Math.hypot(dx, 1, dz);
    return top ? [-dx / l, 1 / l, -dz / l] : [dx / l, -1 / l, dz / l];
  };
  const faceUV = (x: number, z: number, r: Reg) => reg(r, x / 0.13 + 0.5, z / 0.13 + 0.5);
  const push = (q: [number, number, number], nn: [number, number, number], u: [number, number]) => {
    p.push(...q);
    n.push(...nn);
    uv.push(...u);
  };
  for (const top of [true, false]) {
    for (let k = 0; k < ring.length - 1; k++)
      for (let j = 0; j < NA; j++) {
        const a = P(k, j, top), b = P(k, j + 1, top), c = P(k + 1, j + 1, top), d = P(k + 1, j, top);
        const quadT = k === 0 ? [[a, c, d]] : [[a, b, c], [a, c, d]];
        for (const tri of quadT) {
          const ord = top ? [tri[0], tri[2], tri[1]] : tri;
          // the crust band: u round the slice (one seam-safe value per triangle), v across the crust
          const us = ord.map((q) => (((Math.atan2(-q[2], q[0]) / (Math.PI * 2)) + 1) % 1) * 3);
          const lo = Math.floor(Math.min(...us));
          const um = us.map((x) => (Math.max(...us) - x > 1.5 ? x + 3 : x) - lo);
          ord.forEach((q, i) => {
            const rr = Math.hypot(q[0], q[2]), tt = Math.atan2(-q[2], q[0]);
            const uvq: [number, number] = k >= RIM ? reg(crust, Math.min(1, (um[i] % 1.0001)), 0.55 + 3 * (1 - rr / outlineR(tt, seed))) : faceUV(q[0], q[2], top ? face : under);
            push(q, nrm(q[0], q[2], top), uvq);
          });
        }
      }
  }
  // the cut side of the crust: a band round the outline, from the bottom face to the top
  const last = ring.length - 1;
  for (let j = 0; j < NA; j++) {
    const a0 = P(last, j, false), a1 = P(last, j + 1, false), b0 = P(last, j, true), b1 = P(last, j + 1, true);
    const t0 = (j / NA) * Math.PI * 2, t1 = ((j + 1) / NA) * Math.PI * 2;
    const n0: [number, number, number] = [Math.cos(t0), 0, -Math.sin(t0)], n1: [number, number, number] = [Math.cos(t1), 0, -Math.sin(t1)];
    const u0 = ((j * 6) % NA) / NA, u1 = u0 + 6 / NA;
    const A = reg(crust, u0, 0.95), B = reg(crust, u1, 0.95), C = reg(crust, u1, 0.02), D = reg(crust, u0, 0.02);
    push(a0, n0, A); push(b1, n1, C); push(a1, n1, B);
    push(a0, n0, A); push(b0, n0, D); push(b1, n1, C);
  }
  return tris(p, n, uv);
}
type SliceKind = 'raw' | 'light' | 'done' | 'kaya';
const FACE: Record<SliceKind, [Reg, Reg, Reg]> = {
  raw: [FOOD.toastRaw, FOOD.toastRaw, FOOD.crust],
  light: [FOOD.toastLight, FOOD.toastLight, FOOD.crustToast],
  done: [FOOD.toastDone, FOOD.toastDone, FOOD.crustToast],
  kaya: [FOOD.toastKaya, FOOD.toastDone, FOOD.crustToast],
};
/** A slice, instanced: `kind` how far it has got, `v` one of three outlines. */
export function slice(kit: RoomKit, m: THREE.Matrix4, kind: SliceKind, v = 0, tone?: THREE.ColorRepresentation) {
  if (kit.lod > 1) return;
  const [f, u, c] = FACE[kind];
  if (kit.lod) {
    kit.inst('slice1' + kind, 'food', () => uvTop(new THREE.BoxGeometry(0.108, 0.011, 0.112).translate(0, 0.0055, 0).toNonIndexed(), f, S, -0.065, 0.065, -0.065, 0.065), m, tone);
    return;
  }
  const curl = kind === 'raw' ? 0 : kind === 'light' ? 0.012 : 0.022;
  kit.inst('slice' + kind + (v % 3), 'food', () => sliceGeo(31 + (v % 3) * 7, f, u, c, { curl: curl * (1 + 0.3 * (v % 3)), warp: ((v % 3) - 1) * 0.006, thick: kind === 'raw' ? 0.012 : 0.01 }), m, tone);
}

// ------------------------------------------------------------------ charcoal
function lumpGeo(seed: number): Geo {
  const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
  const pos = g.getAttribute('position');
  const key = (x: number, y: number, z: number) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
  const memo = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = key(x, y, z);
    let f = memo.get(k);
    if (f === undefined) memo.set(k, (f = 0.72 + 0.5 * hash2(Math.round(x * 97 + y * 31), Math.round(z * 53 - y * 17), seed)));
    // split along the grain: flatter in y, long in x
    pos.setXYZ(i, x * f * 0.034, Math.max(-0.6, y) * f * 0.018, z * f * 0.024);
  }
  g.computeVertexNormals(); // flat facets: charcoal breaks clean
  return g;
}
function lump(kit: RoomKit, m: THREE.Matrix4, v: number, lit: boolean) {
  kit.inst('coal' + v + (lit ? 'L' : ''), lit ? 'foodLit' : 'food', () => {
    const g = lumpGeo(71 + v);
    if (lit) return uvSwatch(g, FOOD.ember, S, 1400, 'x');
    // ash settles on what faces up
    const top = uvSwatch(g.clone(), FOOD.charAsh, S, 1400, 'x'), side = uvSwatch(g.clone(), FOOD.charcoal, S, 1400, 'x');
    const nor = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < nor.count; i += 3) {
      const src = nor.getY(i) > 0.45 ? top : side;
      const su = src.getAttribute('uv');
      for (let k = i; k < i + 3; k++) uv.setXY(k, su.getX(k), su.getY(k));
    }
    return g;
  }, m);
}

/**
 * A charcoal toast grill: an open sheet-steel trough on short legs, a bed of ash with coals banked in
 * it, a blackened rack across the top, an ash door at the front. w x d, h to the rack. Front +z.
 * Returns the height of the rack.
 */
export function charcoalGrill(kit: RoomKit, m: THREE.Matrix4, w = 0.62, d = 0.3, h = 0.15): number {
  if (kit.lod > 1) return h;
  const near = kit.lod === 0;
  const soot = (g: Geo, axis: 'x' | 'y' | 'z' = 'x') => sw(g, FOOD.sootMetal, 700, axis);
  const parts: Geo[] = [];
  const t = 0.0025, legH = 0.035;
  // walls with a rolled top edge, floor, legs
  for (const z of [-d / 2, d / 2]) {
    parts.push(soot(panel(w, h - legH, t, 0.04).translate(0, legH + (h - legH) / 2, z)));
    if (near) parts.push(soot(bar([-w / 2, h, z], [w / 2, h, z], 0.005, 8)));
  }
  for (const x of [-w / 2, w / 2]) {
    parts.push(soot(panel(t, h - legH, d, 0.04).translate(x, legH + (h - legH) / 2, 0), 'z'));
    if (near) parts.push(soot(bar([x, h, -d / 2], [x, h, d / 2], 0.005, 8), 'z'));
  }
  parts.push(soot(panel(w, t, d, 0.06).translate(0, legH, 0)));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(soot(cyl(0.007, legH, 6).translate(sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03)), 'y'));
  if (near) {
    // ash door on the front, a draught slot, two rivets per corner, a wire handle
    parts.push(soot(panel(0.16, 0.05, 0.003, 0.02).translate(0.12, legH + 0.035, d / 2 + 0.003)));
    parts.push(uvTop(new THREE.BoxGeometry(0.13, 0.012, 0.002).toNonIndexed().rotateX(Math.PI / 2).translate(0.12, legH + 0.045, d / 2 + 0.0055), FOOD.rubberBlack, S, -1, 1, -1, 1));
    parts.push(soot(tube([[0.08, legH + 0.03, d / 2 + 0.004], [0.09, legH + 0.026, d / 2 + 0.02], [0.15, legH + 0.026, d / 2 + 0.02], [0.16, legH + 0.03, d / 2 + 0.004]], 0.0022, 10, 5)));
    for (const sx of [-1, 1]) for (const y of [legH + 0.02, h - 0.02]) for (const sz of [-1, 1]) parts.push(soot(new THREE.SphereGeometry(0.003, 6, 4).toNonIndexed().translate(sx * (w / 2 - 0.012), y, sz * (d / 2 + 0.0015))));
  }
  kit.add('food', merge(parts), m);
  // rack: a frame and bars across, burnt black, a crust of carbon where bread sits
  const rack: Geo[] = [];
  const rh = h + 0.006;
  for (const z of [-d / 2 + 0.012, d / 2 - 0.012]) rack.push(bar([-w / 2 + 0.006, rh, z], [w / 2 - 0.006, rh, z], 0.0032, 6));
  for (let x = -w / 2 + 0.02; x < w / 2 - 0.01; x += near ? 0.018 : 0.054) rack.push(bar([x, rh + 0.004, -d / 2 + 0.008], [x, rh + 0.004, d / 2 - 0.008], 0.002, 5));
  kit.add('food', uvTop(merge(rack), FOOD.sootMetal, S, -w, w, -d, d), m);
  // ash bed: a heightfield, banked toward the back, a hollow where the coals have burnt down
  const nx = near ? 26 : 6, nz = near ? 12 : 3;
  const bed = quad(w - 0.01, d - 0.01, nx, nz).rotateX(-Math.PI / 2);
  const bp = bed.getAttribute('position');
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), z = bp.getZ(i);
    const y = legH + 0.012 + 0.012 * fbm(x * 4 + 3, z * 4 + 3, 3, 3, 81, 0.5, false) + 0.008 * smooth(0.06, -0.12, z);
    bp.setY(i, y);
  }
  bed.computeVertexNormals();
  kit.add('food', uvTop(bed, FOOD.ash, S, -w / 2, w / 2, -d / 2, d / 2), m);
  // coals: a layer one or two deep, the middle ones alight
  const rnd = lcg(91);
  const n = near ? 95 : 0;
  for (let k = 0; k < n; k++) {
    const x = (rnd() - 0.5) * (w - 0.06), z = (rnd() - 0.5) * (d - 0.05);
    const mid = Math.exp(-((x / (w * 0.32)) ** 2) - (z / (d * 0.5)) ** 2);
    const lit = rnd() < 0.35 * mid;
    const y = legH + 0.022 + 0.008 * fbm(x * 4 + 3, z * 4 + 3, 3, 3, 81, 0.5, false) + (k > n * 0.6 ? 0.016 : 0);
    lump(kit, at(m, x, y, z, rnd() * 6.3, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7).multiply(new THREE.Matrix4().makeScale(0.7 + rnd() * 0.6, 0.7 + rnd() * 0.5, 0.7 + rnd() * 0.6)), k % 3, lit);
  }
  if (!near) kit.add('foodLit', uvReg(quad(w - 0.08, d - 0.06).rotateX(-Math.PI / 2).translate(0, legH + 0.04, 0), FOOD.ember, S), m);
  if (near) {
    // ash that falls out: on the rims and round the feet, and soot under it on the bench
    const P = new THREE.Vector3().setFromMatrixPosition(m);
    const yaw = Math.atan2(m.elements[8], m.elements[10]);
    decalFlat(kit, DECAL.blob, P.x, P.y + 0.0011, P.z, w + 0.22, d + 0.2, '#1c1714', 0.5, yaw);
    for (let k = 0; k < 5; k++) {
      const lx = (rnd() - 0.5) * (w + 0.1), lz = d / 2 + 0.02 + rnd() * 0.08;
      const p = new THREE.Vector3(lx, 0.0013 + k * 0.0002, lz).applyMatrix4(m);
      decalFlat(kit, DECAL.stain, p.x, p.y, p.z, 0.06 + rnd() * 0.08, 0.04 + rnd() * 0.06, '#8d8780', 0.55, yaw + rnd() * 3);
    }
  }
  return rh + 0.006;
}

/**
 * A hinged wire toasting clamp: two frames of wire mesh on a hinge, two slices between them, long
 * handles that meet in a wooden grip. Lies along x (grip at +x). Origin under the middle of the frames.
 */
export function toastClamp(kit: RoomKit, m: THREE.Matrix4, kinds: [SliceKind, SliceKind] = ['done', 'light'], open = 0) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const fw = 0.25, fd = 0.135, gap = 0.012;
  const wire: Geo[] = [];
  const frame = (y: number) => {
    const z0 = -fd / 2, z1 = fd / 2, x0 = -fw / 2, x1 = fw / 2;
    for (const [a, b] of [[[x0, y, z0], [x1, y, z0]], [[x1, y, z0], [x1, y, z1]], [[x1, y, z1], [x0, y, z1]], [[x0, y, z1], [x0, y, z0]]] as [[number, number, number], [number, number, number]][]) wire.push(bar(a, b, 0.0022, 5));
    if (near) {
      for (let x = x0 + 0.021; x < x1 - 0.005; x += 0.021) wire.push(bar([x, y, z0], [x, y, z1], 0.0008, 4));
      for (let z = z0 + 0.027; z < z1 - 0.005; z += 0.027) wire.push(bar([x0, y + 0.0015, z], [x1, y + 0.0015, z], 0.0008, 4));
    }
  };
  frame(0);
  // the upper frame, hinged at -z, lifted by `open`
  const top: Geo[] = [];
  const keep = wire.length;
  frame(0);
  for (const g of wire.splice(keep)) top.push(g.translate(0, gap, 0).translate(0, 0, fd / 2).applyMatrix4(new THREE.Matrix4().makeRotationX(-open)).translate(0, 0, -fd / 2));
  wire.push(...top);
  // handles: two wires from the frame corners to a grip
  for (const s of [-1, 1]) wire.push(tube([[fw / 2, s > 0 ? gap : 0, (s * fd) / 2 - s * 0.003], [fw / 2 + 0.06, 0.006, s * 0.025], [fw / 2 + 0.17, 0.01, s * 0.006]], 0.0022, 10, 5));
  wire.push(bar([fw / 2 + 0.03, gap / 2, -0.02], [fw / 2 + 0.03, gap / 2, 0.02], 0.0035, 6)); // the sliding ring that closes it
  kit.add('food', uvTop(merge(wire), FOOD.sootMetal, S, -1, 1, -1, 1), m);
  const grip = cyl(0.0085, 0.11, near ? 10 : 6, 0.0075).rotateZ(-Math.PI / 2).translate(fw / 2 + 0.165, 0.01, 0);
  kit.add('food', sw(grip, FOOD.wood, 900, 'x'), m);
  // bread in it
  slice(kit, at(m, -fw / 4 + 0.002, 0.0011, 0.003, Math.PI / 2 + 0.03), kinds[0], 0);
  slice(kit, at(m, fw / 4 - 0.002, 0.0011, -0.002, -Math.PI / 2 - 0.05), kinds[1], 1);
}

// ------------------------------------------------------------------ butter and kaya
/**
 * Butter for the toast: a 454 g block on its opened foil on a saucer-sized steel plate, one end cut, and
 * slabs cut from it leaning in a row. Origin at the plate's middle.
 */
export function butterPlate(kit: RoomKit, m: THREE.Matrix4, slabs = 6) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  steel(kit, lathe([[0.0005, 0], [0.1, 0], [0.108, 0.004], [0.112, 0.012], [0.116, 0.013], [0.1, 0.006], [0.0005, 0.005]], near ? 40 : 12, [1, 3]).scale(1.25, 1, 0.85), m, { dent: [0.0004, 0.05] });
  if (!near) {
    kit.add('food', sw(softBox(0.12, 0.045, 0.06, 0.004, 2).translate(-0.03, 0.03, 0), FOOD.butter), m);
    return;
  }
  // foil, opened out: a sheet with its corners turned up and crumpled
  const foil = quad(0.2, 0.15, 16, 12).rotateX(-Math.PI / 2);
  const fp = foil.getAttribute('position');
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i);
    const out = Math.max(0, Math.max(Math.abs(x + 0.03) - 0.065, Math.abs(z) - 0.035));
    fp.setY(i, 0.0075 + out * 0.5 + 0.0015 * (vnoise(x * 120, z * 120, 0, 5) - 0.5) + out * 0.25 * (vnoise(x * 30, z * 30, 0, 6) - 0.5));
  }
  foil.computeVertexNormals();
  const fb = foil.clone();
  const fpp = fb.getAttribute('position');
  for (let i = 0; i < fpp.count; i += 3) {
    const a = [fpp.getX(i + 1), fpp.getY(i + 1), fpp.getZ(i + 1)];
    fpp.setXYZ(i + 1, fpp.getX(i + 2), fpp.getY(i + 2) - 0.0004, fpp.getZ(i + 2));
    fpp.setXYZ(i + 2, a[0], a[1] - 0.0004, a[2]);
  }
  fb.computeVertexNormals();
  kit.add('food', merge([uvTop(foil, FOOD.foil, S, -0.1, 0.1, -0.075, 0.075), uvTop(fb, FOOD.steelDark, S, -1, 1, -1, 1)]), m);
  // the block: soft-cornered, slumped a little, the cut end at +x smooth with the knife's drag
  const blk = softBox(0.1, 0.048, 0.062, 0.005, 7);
  const bp = blk.getAttribute('position'), bn = blk.getAttribute('normal');
  const bu = new Float32Array(bp.count * 2);
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    // slump: the top sags toward the cut end, the sides bulge
    bp.setXYZ(i, x, y - 0.002 * smooth(-0.02, 0.05, x) * (y > 0 ? 1 : 0), z * (1 + 0.04 * (1 - Math.abs(y) / 0.024)));
    const cut = bn.getX(i) > 0.7;
    const [u, v] = cut ? reg(FOOD.butterCut, z / 0.07 + 0.5, 0.5 - y / 0.05) : reg(FOOD.butter, (x + z * (Math.abs(bn.getX(i)) > 0.5 ? 1 : 0)) / 0.14 + 0.5, (Math.abs(bn.getY(i)) > 0.5 ? z : y) / 0.07 + 0.5);
    bu[i * 2] = u;
    bu[i * 2 + 1] = v;
  }
  blk.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2));
  blk.computeBoundingBox();
  kit.add('food', blk.translate(-0.045, 0.0075 + 0.024, 0), m);
  // slabs: 7 to 9 mm, leaning on each other like dominoes
  const rnd = lcg(55);
  for (let k = 0; k < slabs; k++) {
    const th = 0.007 + rnd() * 0.003;
    const s = softBox(th, 0.046, 0.06, 0.0018, 3);
    const sp = s.getAttribute('position'), sn = s.getAttribute('normal');
    const su = new Float32Array(sp.count * 2);
    for (let i = 0; i < sp.count; i++) {
      const [u, v] = Math.abs(sn.getX(i)) > 0.6 ? reg(FOOD.butterCut, sp.getZ(i) / 0.07 + 0.5 + k * 0.13, 0.5 - sp.getY(i) / 0.05) : reg(FOOD.butter, sp.getZ(i) / 0.14 + 0.5, sp.getY(i) / 0.07 + 0.5);
      su[i * 2] = u;
      su[i * 2 + 1] = v;
    }
    s.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2));
    // laid down in a shingled row as they come off the block, each over the last
    kit.add('food', s.rotateZ(Math.PI / 2 - 0.1).translate(0.028 + k * 0.013, 0.0075 + th / 2 + 0.0004 + k * 0.0045, (rnd() - 0.5) * 0.006), m);
  }
  // the knife left across the plate, butter on the blade
  knife(kit, at(m, 0.04, 0.016, -0.075, 0.25, 0, 0.04));
}
/** A table knife: steel blade, dark wood handle with two rivets. Lies along x, blade toward -x. */
export function knife(kit: RoomKit, m: THREE.Matrix4, blade: Reg | null = FOOD.butterCut) {
  if (kit.lod) return;
  const b = new THREE.Shape();
  b.moveTo(0, -0.008);
  b.lineTo(-0.1, -0.007);
  b.quadraticCurveTo(-0.122, -0.002, -0.118, 0.009);
  b.lineTo(0, 0.009);
  b.closePath();
  const bg = new THREE.ExtrudeGeometry(b, { depth: 0.0012, bevelEnabled: false, curveSegments: 6 }).toNonIndexed().rotateX(-Math.PI / 2);
  steel(kit, bg, m);
  if (blade) {
    // a smear on the blade
    const sm = quad(0.05, 0.012).rotateX(-Math.PI / 2).translate(-0.085, 0.0014, -0.002);
    kit.add('food', uvReg(sm, blade, S), m);
  }
  kit.add('food', sw(softBox(0.09, 0.012, 0.018, 0.005, 3).translate(0.045, 0.0006, 0), FOOD.wood, 900, 'x'), m);
}
/**
 * Kaya in a white enamel tub with a blue rim, the surface swirled from the knife, a smear down the
 * outside. Origin at the tub's foot.
 */
export function kayaTub(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const seg = near ? 36 : 12;
  const outer: [number, number][] = [[0.0005, 0], [0.06, 0], [0.066, 0.004], [0.078, 0.07], [0.081, 0.074], [0.082, 0.078], [0.078, 0.079], [0.072, 0.07], [0.06, 0.008], [0.0005, 0.008]];
  const tub = uvReg(lathe(outer, seg, [1, 3, 6]), FOOD.enamel, S);
  // the blue rim: vertex colour on the lip
  tint(tub, '#ffffff', (_x, y) => 1);
  const col = tub.getAttribute('color') as THREE.BufferAttribute, tp = tub.getAttribute('position');
  for (let i = 0; i < tp.count; i++) if (tp.getY(i) > 0.071) col.setXYZ(i, 0.14, 0.25, 0.52);
  kit.add('food', tub, m);
  if (!near) return;
  // the kaya: a surface 2 cm under the rim, swirled
  const k = new THREE.CircleGeometry(0.071, 40, 0, Math.PI * 2).toNonIndexed().rotateX(-Math.PI / 2);
  const kp = k.getAttribute('position');
  for (let i = 0; i < kp.count; i++) {
    const x = kp.getX(i), z = kp.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z);
    kp.setY(i, 0.056 + 0.004 * Math.sin(a * 2 + r * 90) * smooth(0.07, 0.03, r) + 0.002 * (vnoise(x * 60, z * 60, 0, 9) - 0.5) + 0.006 * smooth(0.055, 0.071, r));
  }
  k.computeVertexNormals();
  kit.add('food', uvTop(k, FOOD.kaya, S, -0.072, 0.072, -0.072, 0.072), m);
  // a spatula-knife standing in it
  const P = at(m, 0.0, 0.066, 0.0, 0.5, 0, 0.32);
  knife(kit, P, FOOD.kaya);
  // smears: a run down the outside, a blob on the bench
  const p = new THREE.Vector3(0.05, 0.0012, 0.07).applyMatrix4(m);
  spillFlat(kit, 'smear', p.x, p.y, p.z, 0.07, 0.05, KAYA, 0.85, 0.4);
}

// ------------------------------------------------------------------ crumbs, board, loaf
/** Crumbs scattered over an area w x d round the origin, denser at the middle. Instanced (two shapes). */
export function crumbs(kit: RoomKit, m: THREE.Matrix4, w: number, d: number, n: number, seed = 1) {
  if (kit.lod) return;
  const rnd = lcg(seed);
  for (let k = 0; k < n; k++) {
    const x = (rnd() - 0.5) * w * (0.4 + 0.6 * rnd()), z = (rnd() - 0.5) * d * (0.4 + 0.6 * rnd());
    const s = 0.5 + rnd() ** 2 * 2.5;
    kit.inst('crumb' + (k % 2), 'food', () => {
      // a crumb: a rough lump, flat-bottomed, no two faces alike
      const g = new THREE.DodecahedronGeometry(0.0011, 0);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const key = Math.round(p.getX(i) * 1e5) * 7 + Math.round(p.getY(i) * 1e5) * 13 + Math.round(p.getZ(i) * 1e5);
        const f = 0.75 + 0.5 * hash2(key, k % 2, 3);
        p.setXYZ(i, p.getX(i) * f * 1.2, Math.max(-0.0002, p.getY(i)) * f * 0.8 + 0.0002, p.getZ(i) * f);
      }
      g.deleteAttribute('normal');
      g.computeVertexNormals();
      return uvSwatch(g.toNonIndexed(), FOOD.crumbBits, S, 20000, 'x');
    }, at(m, x, 0, z, rnd() * 6.3).multiply(new THREE.Matrix4().makeScale(s, s, s)));
  }
}
/** A rubberwood chopping board, w x d, 2 cm, eased edges. */
export function board(kit: RoomKit, m: THREE.Matrix4, w = 0.36, d = 0.25) {
  if (kit.lod > 1) return;
  const g = softBox(w, 0.02, d, 0.004, kit.lod ? 1 : 3).translate(0, 0.01, 0);
  kit.add('food', uvTop(g, FOOD.board, S, -w / 2, w / 2, -d / 2, d / 2), m);
}
/**
 * A sandwich loaf in its printed film bag, 30 cm, crowned, the open end twisted and tucked under,
 * `opened` shows the bag folded back and the end slice cut.
 */
export function bagLoaf(kit: RoomKit, m: THREE.Matrix4, opened = false) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const L = 0.3, Wd = 0.11, Ht = 0.115;
  const g = softBox(L, Ht, Wd, 0.022, near ? 8 : 2);
  const p = g.getAttribute('position'), nn = g.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // the crown: the top domes over the tin's rim, the bag wrinkles over it
    const crown = y > 0 ? 0.014 * (1 - (z / (Wd / 2)) ** 2) : 0;
    const wr = near ? 0.0015 * (vnoise(x * 80, y * 60 + z * 60, 0, 3) - 0.5) : 0;
    p.setXYZ(i, x, y + Ht / 2 + crown + wr, z * (1 + (y > 0 ? 0.08 * (y / (Ht / 2)) : 0)));
    const u = (x / L + 0.5), v = 1 - (y / Ht + 0.5);
    const side = Math.abs(nn.getZ(i)) > 0.5 || Math.abs(nn.getY(i)) > 0.5;
    const [a, b] = side ? reg(FOOD.loafBag, u, v) : reg(FOOD.bread, z / 0.14 + 0.5, v);
    uv[i * 2] = a;
    uv[i * 2 + 1] = b;
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  kit.add('food', g, m);
  if (near && !opened) {
    // the twisted neck, tucked under
    kit.add('food', uvReg(lathe([[0.045, 0], [0.02, 0.012], [0.011, 0.02], [0.013, 0.028], [0.004, 0.032]], 12).rotateZ(-Math.PI / 2).translate(L / 2 - 0.004, 0.05, 0), FOOD.plasticClear, S), m, '#e4dccb');
  }
}
