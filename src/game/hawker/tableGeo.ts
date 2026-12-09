// Geometry of the hawker table, its stools and the things on it, at two close-up levels of detail
// (lod 0: within a few metres; lod 1: across the dining area). The far level is tableFar.ts.
// Sizes are from the Maxwell photographs where they can be measured (docs/objects/REFS.md) and
// from the ordinary sizes of the objects otherwise. Every part's uv points into one of the shared
// atlases of tableTex.ts.
//
// Triangles (lod 0 / lod 1):
//   table top, edge and underside 1440 / 332, pedestal with braces and footing 384 / 132
//   stool (seat, post, flange, footing) 1264 / 248
//   tray 648 / 112, noodle bowl 1440 / 196, plate 1040 / 168, sauce dish 320 / 60
//   glass 448 / 84, straw 60 / 12, can with tab 628 / 84, kopi cup, saucer, teaspoon 1650 / 250
//   chopsticks 144 / 24, soup spoon 792 / 40, fork and spoon 232 / 24
//   tissue packet 512 / 60, buzzer 268 / 12, used tissue 80 / 20, cloth 320 / 12
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as G from './propGeo';
import { FURN, FURN_SIZE, PRINT, PRINT_SIZE, SET, SET_SIZE, type Reg } from './tableTex';
import { MX_STOOL_SEAT_R, MX_TABLE_R } from './tableLayout';

type P = [number, number];
export type Lod = 0 | 1;

// ------------------------------------------------------------------ uv and merge helpers
/** Map uv (0..1, 0..1) into an atlas region: v = 0 at the region's bottom edge; uRep mirrors u that many times. */
export function toReg(g: THREE.BufferGeometry, r: Reg, size: number, uRep = 1, pad = 1.5): THREE.BufferGeometry {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    // a repeat is mirrored (0..1..0), so the pattern is continuous without a seam inside an atlas
    let u = uv.getX(i) * uRep;
    if (uRep !== 1) {
      u = u % 2;
      if (u > 1) u = 2 - u;
    }
    const v = uv.getY(i);
    uv.setXY(i, (r.x + pad + Math.min(1, Math.max(0, u)) * (r.w - pad * 2)) / size, 1 - (r.y + pad + (1 - Math.min(1, Math.max(0, v))) * (r.h - pad * 2)) / size);
  }
  return g;
}
/** Planar uv from above: x across the region, z down it. */
export function planar(g: THREE.BufferGeometry, r: Reg, size: number, x0: number, x1: number, z0: number, z1: number, pad = 1.5): THREE.BufferGeometry {
  const pos = g.getAttribute('position');
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2));
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const fx = Math.min(1, Math.max(0, (pos.getX(i) - x0) / (x1 - x0))), fz = Math.min(1, Math.max(0, (pos.getZ(i) - z0) / (z1 - z0)));
    uv.setXY(i, (r.x + pad + fx * (r.w - pad * 2)) / size, 1 - (r.y + pad + fz * (r.h - pad * 2)) / size);
  }
  return g;
}
/** One uv for the whole part: the middle of a plain swatch. */
export function flatUv(g: THREE.BufferGeometry, r: Reg, size: number): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    uv[i * 2] = (r.x + r.w / 2) / size;
    uv[i * 2 + 1] = 1 - (r.y + r.h / 2) / size;
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const _c = new THREE.Color();
/** Vertex colour (multiplies the atlas). */
export function tint(g: THREE.BufferGeometry, colour: THREE.ColorRepresentation, vary = 0, seed = 1): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  _c.set(colour);
  let s = seed * 7919 + 13;
  const k = vary ? 1 + (((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) - 0.5) * vary : 1;
  for (let i = 0; i < n; i++) {
    col[i * 3] = _c.r * k;
    col[i * 3 + 1] = _c.g * k;
    col[i * 3 + 2] = _c.b * k;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** Merge parts keeping position, normal, uv and (when every part has it) colour. */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const allCol = parts.every((p) => p.getAttribute('color'));
  const clean = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(k === 'color' && allCol)) g.deleteAttribute(k);
    return g;
  });
  return mergeGeometries(clean, false)!;
}
const lathe = (pts: P[], segs: number, creases: number[] = []) => G.lathe(pts, segs, creases);
export function tris(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
}
const named = (key: string, make: () => THREE.BufferGeometry) =>
  G.cached('tbl:' + key, () => {
    const g = make();
    g.name = key;
    return g;
  });

// ------------------------------------------------------------------ table
export const TOP_THICK = 0.042;
/** Table top with its rounded edge; origin at the centre of the top surface. Tinted per table. */
export function tableTopGeo(lod: Lod) {
  return named('top' + lod, () => {
    const R = MX_TABLE_R, seg = lod ? 32 : 96;
    // the moulded top: a flat face, a tight radius, a 4 cm edge that tucks under
    const edge: P[] = lod
      ? [[R - 0.03, -TOP_THICK], [R - 0.006, -TOP_THICK + 0.003], [R, -0.022], [R - 0.004, -0.003], [R - 0.014, 0]]
      : [[R - 0.03, -TOP_THICK], [R - 0.012, -TOP_THICK + 0.001], [R - 0.004, -TOP_THICK + 0.006], [R, -0.03], [R, -0.014], [R - 0.0025, -0.006], [R - 0.007, -0.0015], [R - 0.014, 0]];
    const e = toReg(lathe(edge, seg), FURN.edge, FURN_SIZE, 1);
    const top = planar(lathe([[R - 0.014, 0], [0.0005, 0]], seg), FURN.top, FURN_SIZE, -R, R, -R, R);
    return merge([e, top]);
  });
}
/** Dark underside of the top and the steel plate that carries it. */
export function tableUnderGeo(lod: Lod) {
  return named('under' + lod, () => {
    const R = MX_TABLE_R, seg = lod ? 12 : 48;
    return planar(lathe([[0.0005, -TOP_THICK], [R - 0.03, -TOP_THICK]], seg), FURN.under, FURN_SIZE, -R, R, -R, R);
  });
}
/** Pedestal: round post, top plate, four flat braces up to the plate. Origin on the floor; `h` is the underside of the top. */
export function pedestalGeo(lod: Lod, h: number) {
  return named(`ped${lod}:${h}`, () => {
    const seg = lod ? 8 : 20;
    const post = toReg(lathe([[0.043, 0.07], [0.043, h - 0.008]], seg), FURN.paint, FURN_SIZE, 2);
    const plate = toReg(lathe([[0.043, h - 0.008], [0.17, h - 0.008], [0.17, h], [0.0005, h]], lod ? 8 : 24, [1, 2]), FURN.paint, FURN_SIZE);
    const parts = [post, plate];
    for (let i = 0; i < 4; i++) {
      // flat bar from the post at knee height out to the plate's edge, on the axes (the stools are on the diagonals)
      const a = (i * Math.PI) / 2;
      const p0 = new THREE.Vector3(0.04, h - 0.3, 0), p1 = new THREE.Vector3(0.31, h - 0.004, 0);
      const len = p0.distanceTo(p1);
      const bar = new THREE.BoxGeometry(len, 0.009, 0.036);
      bar.rotateZ(Math.atan2(p1.y - p0.y, p1.x - p0.x)).translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, 0).rotateY(a);
      parts.push(toReg(bar, FURN.paint, FURN_SIZE));
    }
    return merge(parts);
  });
}
/** Concrete haunch round the foot of the pedestal: a low square pyramid, as in the photographs. */
export function tableFootingGeo(lod: Lod) {
  return named('tfoot' + lod, () => {
    const g = new THREE.CylinderGeometry(0.075, 0.29, 0.075, 4, lod ? 1 : 2, false).rotateY(Math.PI / 4).translate(0, 0.0375, 0).toNonIndexed();
    g.computeVertexNormals();
    return toReg(g, FURN.concrete, FURN_SIZE);
  });
}

// ------------------------------------------------------------------ stool
/** Moulded seat: a thick disc with a rounded edge, slightly dished. Origin at the centre of the top. */
export function stoolSeatGeo(lod: Lod) {
  return named('seat' + lod, () => {
    const R = MX_STOOL_SEAT_R, seg = lod ? 14 : 48;
    const pr: P[] = lod
      ? [[R - 0.03, -0.04], [R - 0.003, -0.03], [R, -0.016], [R - 0.005, -0.003], [R - 0.022, 0.0005], [0.0005, -0.003]]
      : [[0.0005, -0.04], [R - 0.035, -0.04], [R - 0.012, -0.0375], [R - 0.003, -0.03], [R, -0.02], [R, -0.012], [R - 0.003, -0.005], [R - 0.009, -0.001], [R - 0.02, 0.0006], [R - 0.06, -0.0012], [0.0005, -0.0032]];
    return planar(lathe(pr, seg), FURN.seat, FURN_SIZE, -R, R, -R, R);
  });
}
/** Post with the flange under the seat. Origin on the floor; top of the flange at `h`. */
export function stoolPostGeo(lod: Lod, h: number) {
  return named(`spost${lod}:${h}`, () => {
    const seg = lod ? 5 : 16;
    const pr: P[] = [[0.036, 0.06], [0.036, h - 0.012], [0.075, h - 0.012], [0.075, h], [0.0005, h]];
    return toReg(lathe(pr, seg, [1, 2, 3]), FURN.paint, FURN_SIZE, 2);
  });
}
/** Concrete cone the post stands in. */
export function stoolFootingGeo(lod: Lod) {
  return named('sfoot' + lod, () => toReg(lathe([[0.105, 0], [0.1, 0.018], [0.062, 0.07], [0.044, 0.08], [0.0005, 0.082]], lod ? 6 : 20, [1]), FURN.concrete, FURN_SIZE, 2));
}

// ------------------------------------------------------------------ tray
/** Melamine tray colours, every tray in the game (tables, stall stacks, return racks): brown, charcoal, walnut, slate, and the halal green. */
export const TRAY_COLOURS = ['#4b3324', '#2c2c2e', '#5b4232', '#33383c', '#1f7a4c'] as const;
export const TRAY_HALAL = TRAY_COLOURS[4];
function roundRectLoop(hw: number, hd: number, cr: number, cs: number): [number, number][] {
  const out: [number, number][] = [];
  const c = Math.max(0.0015, cr);
  for (const [qx, qz, a0] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]] as [number, number, number][])
    for (let i = 0; i <= cs; i++) {
      const a = a0 + (i / cs) * (Math.PI / 2);
      out.push([qx * (hw - c) + Math.cos(a) * c, qz * (hd - c) + Math.sin(a) * c]);
    }
  return out;
}
/**
 * Melamine food-court tray: flat pebbled floor, sloped wall, a rolled rim, rounded corners.
 * w across (the diner's left to right), d toward the diner. Origin at the centre, underside on y = 0.
 */
export function trayGeo(lod: Lod, w: number, d: number, cr: number) {
  return named(`tray${lod}:${w}:${d}`, () => {
    const hw = w / 2, hd = d / 2, cs = lod ? 3 : 8;
    // (inset from the outer edge, height): outside foot, up the outer wall, over the roll, down the inner slope
    const prof: P[] = lod
      ? [[0.006, 0], [0, 0.016], [0.004, 0.0185], [0.008, 0.0165], [0.0165, 0.0045]]
      : [[0.0065, 0], [0.002, 0.008], [0.0003, 0.0145], [0, 0.0168], [0.0012, 0.0183], [0.004, 0.019], [0.0066, 0.0184], [0.0082, 0.0168], [0.0105, 0.012], [0.015, 0.0056], [0.0172, 0.0045]];
    const loops = prof.map(([ins]) => roundRectLoop(hw - ins, hd - ins, cr - ins, cs));
    const n = loops[0].length;
    const pos: number[] = [], idx: number[] = [];
    prof.forEach(([, y], k) => loops[k].forEach(([x, z]) => pos.push(x, y, z)));
    for (let k = 0; k < prof.length - 1; k++)
      for (let i = 0; i < n; i++) {
        const a = k * n + i, b = k * n + ((i + 1) % n), c = a + n, e = b + n;
        idx.push(a, c, b, b, c, e);
      }
    // the floor: a fan over the innermost loop
    const centre = pos.length / 3;
    pos.push(0, prof[prof.length - 1][1], 0);
    const last = (prof.length - 1) * n;
    for (let i = 0; i < n; i++) idx.push(centre, last + ((i + 1) % n), last + i);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return planar(g, SET.tray, SET_SIZE, -hw, hw, -hd, hd);
  });
}

// ------------------------------------------------------------------ crockery
/** Inner wall of the noodle bowl: (radius, height) from the floor of the bowl up to the rim. */
export const BOWL_INNER: P[] = [[0.0005, 0.0085], [0.035, 0.0095], [0.052, 0.016], [0.065, 0.029], [0.075, 0.046], [0.081, 0.062], [0.0828, 0.0705]];
export const BOWL_RIM_Y = 0.0718;
export function bowlInnerR(y: number): number {
  const p = BOWL_INNER;
  if (y <= p[0][1]) return 0;
  for (let i = 1; i < p.length; i++) if (y <= p[i][1]) return p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * (y - p[i - 1][1])) / (p[i][1] - p[i - 1][1]);
  return p[p.length - 1][0];
}
/** Melamine noodle bowl, 17 cm: foot ring, 3 mm wall, rolled lip. Tinted per bowl. */
export function bowlGeo(lod: Lod) {
  return named('bowl' + lod, () => {
    const pr: P[] = lod
      ? [[0.0005, 0.003], [0.04, 0], [0.046, 0.004], [0.07, 0.03], [0.0855, 0.069], [0.084, 0.0718], [0.0828, 0.0705], [0.075, 0.046], [0.052, 0.016], [0.0005, 0.0085]]
      : [[0.0005, 0.004], [0.036, 0.004], [0.0385, 0.0002], [0.043, 0], [0.0452, 0.004], [0.055, 0.012], [0.068, 0.028], [0.078, 0.046], [0.084, 0.062], [0.0856, 0.068], [0.0856, 0.0705], [0.0843, 0.0718], [0.0828, 0.0705], [0.081, 0.062], [0.075, 0.046], [0.065, 0.029], [0.052, 0.016], [0.035, 0.0095], [0.0005, 0.0085]];
    return toReg(lathe(pr, lod ? 14 : 40), SET.melamine, SET_SIZE, 2);
  });
}
/** Food sits at this height on the plate. */
export const PLATE_WELL_Y = 0.0065;
export const PLATE_RIM_Y = 0.0215;
/** Melamine dinner plate, 22.6 cm, with a raised rim and a foot ring. */
export function plateGeo(lod: Lod) {
  return named('plate' + lod, () => {
    const pr: P[] = lod
      ? [[0.0005, 0.002], [0.066, 0], [0.085, 0.006], [0.1135, 0.02], [0.112, 0.0215], [0.086, 0.0095], [0.072, 0.0065], [0.0005, 0.006]]
      : [[0.0005, 0.003], [0.06, 0.003], [0.062, 0.0002], [0.068, 0], [0.07, 0.003], [0.085, 0.006], [0.102, 0.014], [0.113, 0.019], [0.1136, 0.0205], [0.112, 0.0215], [0.1, 0.017], [0.086, 0.0095], [0.072, 0.0065], [0.0005, 0.006]];
    return toReg(lathe(pr, lod ? 12 : 40), SET.melamine, SET_SIZE, 2);
  });
}
/** Small sauce dish, 7 cm. */
export function sauceDishGeo(lod: Lod) {
  return named('sdish' + lod, () => {
    const pr: P[] = lod
      ? [[0.0005, 0.001], [0.022, 0], [0.036, 0.014], [0.035, 0.0152], [0.02, 0.0045], [0.0005, 0.004]]
      : [[0.0005, 0.002], [0.018, 0.002], [0.02, 0], [0.023, 0], [0.03, 0.006], [0.0355, 0.013], [0.036, 0.0145], [0.035, 0.0152], [0.029, 0.008], [0.02, 0.0045], [0.0005, 0.004]];
    return toReg(lathe(pr, lod ? 8 : 28), SET.melamine, SET_SIZE, 1);
  });
}
/** What is in the sauce dish (chilli, dark soy): a glossy disc with a meniscus. Tinted per sauce. */
export function sauceGeo(lod: Lod) {
  return named('sauce' + lod, () => planar(lathe([[0.0305, 0.0098], [0.028, 0.0088], [0.0005, 0.0085]], lod ? 8 : 28), SET.sauce, SET_SIZE, -0.03, 0.03, -0.03, 0.03));
}

// ------------------------------------------------------------------ kopi
export const KOPI_CUP_Y = 0.0065;
/** Saucer of the kopitiam cup. */
export function kopiSaucerGeo(lod: Lod) {
  return named('ksaucer' + lod, () => {
    const pr: P[] = lod
      ? [[0.0005, 0.001], [0.036, 0], [0.068, 0.0125], [0.067, 0.0145], [0.04, 0.0065], [0.0005, 0.006]]
      : [[0.0005, 0.002], [0.03, 0.002], [0.032, 0], [0.038, 0], [0.045, 0.004], [0.06, 0.009], [0.068, 0.0125], [0.0683, 0.014], [0.067, 0.0145], [0.058, 0.011], [0.04, 0.0065], [0.03, 0.0072], [0.028, 0.0062], [0.0005, 0.006]];
    return toReg(lathe(pr, lod ? 10 : 36), SET.melamine, SET_SIZE, 2);
  });
}
/** Thick-walled kopitiam cup with its ear handle; the transfer band is on the outside. Origin at its foot. */
export function kopiCupGeo(lod: Lod): { cup: THREE.BufferGeometry; band: THREE.BufferGeometry } {
  const seg = lod ? 10 : 32;
  const band = named('kcupband' + lod, () => {
    const pr: P[] = lod ? [[0.029, 0.004], [0.036, 0.03], [0.041, 0.059]] : [[0.029, 0.004], [0.0318, 0.012], [0.034, 0.02], [0.0362, 0.03], [0.038, 0.04], [0.0397, 0.05], [0.041, 0.059]];
    return toReg(lathe(pr, seg), PRINT.kopiband, PRINT_SIZE, 1);
  });
  const cup = named('kcup' + lod, () => {
    const foot: P[] = [[0.0005, 0.002], [0.022, 0.002], [0.024, 0], [0.027, 0], [0.029, 0.004]];
    const inner: P[] = lod
      ? [[0.041, 0.059], [0.0395, 0.0605], [0.034, 0.038], [0.024, 0.009], [0.0005, 0.008]]
      : [[0.041, 0.059], [0.0408, 0.0602], [0.0395, 0.0607], [0.0382, 0.0597], [0.0365, 0.054], [0.034, 0.038], [0.03, 0.02], [0.024, 0.009], [0.0005, 0.008]];
    const parts = [toReg(lathe(foot, seg), SET.melamine, SET_SIZE, 1), toReg(lathe(inner, seg), SET.melamine, SET_SIZE, 1)];
    const ear = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([new THREE.Vector3(0.036, 0.05, 0), new THREE.Vector3(0.05, 0.052, 0), new THREE.Vector3(0.059, 0.04, 0), new THREE.Vector3(0.054, 0.025, 0), new THREE.Vector3(0.033, 0.02, 0)]),
      lod ? 5 : 14, 0.0042, lod ? 4 : 8, false
    );
    ear.scale(1, 1, 0.75);
    parts.push(toReg(ear, SET.melamine, SET_SIZE));
    return merge(parts);
  });
  return { cup, band };
}
/** Surface of the kopi: a disc with a meniscus and a ring of froth at the wall. Tinted per drink. */
export function kopiLiquidGeo(lod: Lod) {
  return named('kliq' + lod, () => planar(lathe([[0.0366, 0.0522], [0.035, 0.0508], [0.0005, 0.0505]], lod ? 8 : 24), SET.gloss, SET_SIZE, -1, 1, -1, 1));
}
/** Stainless teaspoon lying on the saucer, handle along +x. */
export function teaspoonGeo(lod: Lod) {
  return named('tsp' + lod, () => {
    const bowl = new THREE.SphereGeometry(0.011, lod ? 5 : 10, lod ? 3 : 5, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5).scale(1.5, 0.45, 1).translate(-0.04, 0.006, 0);
    const handle = new THREE.BoxGeometry(0.075, 0.0018, 0.006).translate(0.008, 0.005, 0);
    return merge([toReg(bowl, SET.steel, SET_SIZE), toReg(handle, SET.steel, SET_SIZE)]);
  });
}

// ------------------------------------------------------------------ drinks
export const GLASS_H = 0.135;
const GLASS_IN: P[] = [[0.0005, 0.0105], [0.0275, 0.0112], [0.0292, 0.02], [0.0328, 0.08], [0.0352, 0.134]];
function glassInnerR(y: number) {
  const p = GLASS_IN;
  for (let i = 1; i < p.length; i++) if (y <= p[i][1]) return p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * (y - p[i - 1][1])) / (p[i][1] - p[i - 1][1]);
  return p[p.length - 1][0];
}
/** Tall tumbler: 13.5 cm, thick base, 2 mm wall. v runs base to rim on the outside (condensation). */
export function glassGeo(lod: Lod): { outer: THREE.BufferGeometry; inner: THREE.BufferGeometry } {
  const seg = lod ? 10 : 28;
  const outer = named('glassO' + lod, () => lathe(lod ? [[0.0005, 0], [0.029, 0.001], [0.037, 0.134]] : [[0.0005, 0], [0.027, 0], [0.0295, 0.002], [0.031, 0.02], [0.0345, 0.08], [0.037, 0.134], [0.0368, 0.1355]], seg));
  const inner = named('glassI' + lod, () => lathe(lod ? [[0.0368, 0.1355], [0.0352, 0.134], [0.0285, 0.012], [0.0005, 0.0105]] : [[0.0368, 0.1355], [0.0352, 0.134], [0.0328, 0.08], [0.0292, 0.02], [0.0275, 0.0112], [0.0005, 0.0105]], seg));
  return { outer, inner };
}
/** Level of the drink's surface for a fill of 0..1. */
export const drinkLevel = (fill: number) => 0.02 + 0.098 * Math.min(1, Math.max(0, fill));
/** The drink: fills the glass to `fill`, with a meniscus climbing the wall. Tinted per drink. */
export function glassLiquidGeo(lod: Lod, fill: number) {
  return named(`gliq${lod}:${fill}`, () => {
    const L = drinkLevel(fill), seg = lod ? 10 : 24;
    const side: P[] = [[0.0005, 0.011], [0.027, 0.0116]];
    for (const y of [0.02, 0.05, 0.08, 0.11]) if (y < L - 0.004) side.push([glassInnerR(y) - 0.0004, y]);
    const rl = glassInnerR(L) - 0.0004;
    side.push([rl, L + 0.0012], [rl - 0.002, L + 0.0002], [0.0005, L]);
    return planar(lathe(side, seg), SET.gloss, SET_SIZE, -1, 1, -1, 1);
  });
}
/** Ice cubes crowding the top of the drink, the upper ones breaking the surface. */
export function iceGeo(lod: Lod, fill: number) {
  return named(`ice${lod}:${fill}`, () => {
    const L = drinkLevel(fill);
    const parts: THREE.BufferGeometry[] = [];
    let s = 41;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const n = lod ? 3 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r(), d = i === 0 ? 0 : 0.012 + r() * 0.006;
      const y = L - 0.012 - Math.floor(i / 4) * 0.02 + r() * 0.012;
      const cube = lod ? new THREE.BoxGeometry(0.02, 0.018, 0.02) : G.roundBoxGeo(0.021, 0.019, 0.021, 0.004, 2).clone();
      cube.rotateX(r() * 1.2).rotateY(r() * 3).rotateZ(r() * 1.2).translate(Math.cos(a) * d, y, Math.sin(a) * d);
      parts.push(cube);
    }
    return flatUv(merge(parts), SET.ice, SET_SIZE);
  });
}
/** Straw standing in the glass: foot on the bottom, leaning on the rim, 21 cm. */
export function strawGeo(lod: Lod) {
  return named('straw' + lod, () => {
    const a = new THREE.Vector3(0.016, 0.013, -0.006), b = new THREE.Vector3(-0.033, 0.134, 0.012);
    const dir = b.clone().sub(a).normalize();
    const len = 0.205;
    const g = new THREE.CylinderGeometry(0.003, 0.003, len, lod ? 4 : 10, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const mid = a.clone().addScaledVector(dir, len / 2);
    g.translate(mid.x, mid.y, mid.z);
    return toReg(g, SET.straw, SET_SIZE);
  });
}
export const CAN_H = 0.1222;
/** 320 ml can: domed base, straight wall, necked shoulder, double-seamed rim, recessed end with a stay-on tab. */
export function canGeo(lod: Lod, brand: number) {
  return named(`can${lod}:${brand}`, () => {
    const seg = lod ? 10 : 32;
    const label = toReg(lathe([[0.033, 0.01], [0.033, 0.105]], seg), brand ? PRINT.label1 : PRINT.label0, PRINT_SIZE, 1);
    const base: P[] = lod ? [[0.0005, 0.004], [0.026, 0], [0.033, 0.01]] : [[0.0005, 0.0045], [0.02, 0.0025], [0.024, 0], [0.027, 0], [0.0305, 0.004], [0.033, 0.01]];
    const neck: P[] = lod ? [[0.033, 0.105], [0.0272, 0.1195], [0.0268, 0.1222], [0.0252, 0.118]] : [[0.033, 0.105], [0.0325, 0.109], [0.0305, 0.114], [0.0285, 0.1175], [0.0272, 0.1195], [0.0275, 0.1215], [0.0268, 0.1222], [0.0258, 0.1215], [0.0252, 0.118]];
    const steelUv = (g: THREE.BufferGeometry) => flatUv(g, PRINT.film, PRINT_SIZE);
    const end = planar(lathe([[0.0252, 0.118], [0.0005, 0.118]], seg), PRINT.cantop, PRINT_SIZE, -0.0252, 0.0252, -0.0252, 0.0252);
    const parts = [label, steelUv(lathe(base, seg)), steelUv(lathe(neck, seg)), end];
    if (!lod) {
      // the tab: a flat ring riveted at the centre, lying back away from the opening
      const ring = new THREE.TorusGeometry(0.0062, 0.0016, 5, 16).rotateX(Math.PI / 2).scale(1, 0.5, 1.25).translate(0, 0.1192, 0.0085);
      const tongue = new THREE.BoxGeometry(0.008, 0.0009, 0.009).translate(0, 0.1188, 0.0005);
      const rivet = new THREE.CylinderGeometry(0.0022, 0.0022, 0.0016, 8).translate(0, 0.1192, 0.0012);
      for (const p of [ring, tongue, rivet]) parts.push(steelUv(p));
    }
    return merge(parts);
  });
}

// ------------------------------------------------------------------ cutlery
/** Pair of chopsticks, 24 cm, handles toward +x, lying on y = 0, tips slightly crossed. */
export function chopsticksGeo(lod: Lod) {
  return named('chop' + lod, () => {
    const parts: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const g = new THREE.CylinderGeometry(0.0034, 0.0021, 0.24, lod ? 3 : 6, 1, false).rotateZ(-Math.PI / 2);
      g.rotateY(s * 0.025).translate(s * 0.004, 0.0034, s * 0.0052);
      parts.push(toReg(g, SET.wood, SET_SIZE));
    }
    return merge(parts);
  });
}
/**
 * Chinese soup spoon (the flat-bottomed melamine or ceramic kind): a deep oval bowl with a flat
 * floor and a short thick handle that rises in a curve with a groove down it. Bowl at -x, handle
 * end at +x and 4 cm up; origin under the middle, the bowl's floor on y = 0.
 */
export function soupSpoonGeo(lod: Lod) {
  return named('spoon' + lod, () => {
    const S = lod ? 6 : 22, T = lod ? 2 : 9, L = 0.14;
    const sm = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const half = (s: number) => {
      const tip = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, s / 0.2), 2)));
      const bowl = 0.0225 * tip;
      return bowl + (0.0088 - bowl) * sm(0.4, 0.62, s) + 0.001 * sm(0.8, 1, s);
    };
    const rim = (s: number) => 0.0165 + 0.026 * Math.pow(sm(0.4, 1, s), 1.25);
    const floor = (s: number) => {
      const front = 0.012 * Math.pow(1 - Math.min(1, s / 0.1), 2);
      const up = sm(0.38, 0.66, s);
      return front + (rim(s) - 0.0045 - front) * up + 0.002 * sm(0.75, 1, s);
    };
    const sheet = (grow: number, drop: number, flip: boolean) => {
      const pos: number[] = [], idx: number[] = [];
      for (let i = 0; i <= S; i++) {
        const s = i / S, w = half(s) + grow, zr = rim(s), zb = Math.max(floor(s) - drop, -drop);
        for (let j = 0; j <= T * 2; j++) {
          const t = j / T - 1;
          pos.push((s - 0.5) * L + (s < 0.03 ? -grow : 0), zb + (zr - zb) * Math.pow(Math.abs(t), 2.6) + drop, w * t);
        }
      }
      const n = T * 2 + 1;
      for (let i = 0; i < S; i++)
        for (let j = 0; j < T * 2; j++) {
          const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
          if (flip) idx.push(a, c, b, b, c, d);
          else idx.push(a, b, c, b, d, c);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const inner = sheet(0, 0.0024, false);
    const outer = sheet(0.0024, 0, true);
    return planar(merge([inner, outer]), SET.melamine, SET_SIZE, -L / 2, L / 2, -0.03, 0.03);
  });
}
/** Stainless fork and spoon side by side, handles toward +x. */
export function forkSpoonGeo(lod: Lod) {
  return named('fs' + lod, () => {
    const parts: THREE.BufferGeometry[] = [];
    const handle = (z: number) => {
      const g = new THREE.BoxGeometry(0.11, 0.002, 0.009, lod ? 1 : 4, 1, 1);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setZ(i, p.getZ(i) * (0.65 + 0.5 * ((x + 0.055) / 0.11)));
        p.setY(i, p.getY(i) + 0.004 * Math.pow((x + 0.055) / 0.11, 2));
      }
      g.computeVertexNormals();
      return g.translate(0.035, 0.003, z);
    };
    // spoon
    parts.push(handle(-0.011));
    parts.push(new THREE.SphereGeometry(0.02, lod ? 5 : 12, lod ? 3 : 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5).scale(1.35, 0.4, 1).translate(-0.045, 0.009, -0.011));
    // fork
    parts.push(handle(0.011));
    if (lod) parts.push(new THREE.BoxGeometry(0.05, 0.002, 0.022).translate(-0.045, 0.003, 0.011));
    else {
      parts.push(new THREE.BoxGeometry(0.02, 0.002, 0.022).translate(-0.03, 0.003, 0.011));
      for (let t = 0; t < 4; t++) parts.push(new THREE.BoxGeometry(0.034, 0.0018, 0.0034).translate(-0.057, 0.003, 0.011 + (t - 1.5) * 0.0062));
    }
    return merge(parts.map((p) => toReg(p, SET.steel, SET_SIZE)));
  });
}

// ------------------------------------------------------------------ small things
/** Pocket tissue packet in its printed flow-wrap: 10.5 x 7 x 2.5 cm with crimped end seals. */
export function tissuePackGeo(lod: Lod) {
  return named('tissue' + lod, () => {
    const L = 0.092, fin = 0.007, hz = 0.036, th = 0.0125;
    const nx = lod ? 4 : 16, nz = lod ? 3 : 8;
    const thick = (x: number) => {
      const e = L / 2 - Math.abs(x);
      if (e < 0) return 0.0006;
      const body = Math.min(1, e / 0.009);
      // one end is a little slack: some tissues have been taken
      return th * (body * body * (3 - 2 * body)) * (x > 0 ? 0.86 : 1) + 0.0006;
    };
    const parts: THREE.BufferGeometry[] = [];
    for (const side of [1, -1]) {
      const pos: number[] = [], idx: number[] = [];
      for (let i = 0; i <= nx; i++) {
        const x = -L / 2 - fin + (i / nx) * (L + fin * 2);
        for (let j = 0; j <= nz; j++) {
          const z = -hz + (j / nz) * hz * 2;
          const f = Math.pow(1 - Math.pow(Math.abs(z / hz), 6), 0.5);
          pos.push(x, th + 0.0006 + side * thick(x) * f, z);
        }
      }
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          const a = i * (nz + 1) + j, b = a + 1, c = a + nz + 1, d = c + 1;
          if (side > 0) idx.push(a, b, c, b, d, c);
          else idx.push(a, c, b, b, c, d);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      parts.push(planar(g, PRINT.tissue, PRINT_SIZE, -L / 2 - fin, L / 2 + fin, side > 0 ? -hz : hz, side > 0 ? hz : -hz));
    }
    return merge(parts);
  });
}
/** Queue buzzer: a black puck with a numbered face. */
export function buzzerGeo(lod: Lod) {
  return named('buzzer' + lod, () => {
    const g = lod ? new THREE.BoxGeometry(0.1, 0.018, 0.068) : G.roundBoxGeo(0.1, 0.018, 0.068, 0.006, 3).clone();
    g.translate(0, 0.009, 0);
    return planar(g, PRINT.buzzer, PRINT_SIZE, -0.05, 0.05, -0.034, 0.034);
  });
}
/** A used tissue, screwed up. */
export function usedTissueGeo(lod: Lod, seed = 1) {
  return named(`ut${lod}:${seed}`, () => {
    const g = new THREE.IcosahedronGeometry(0.022, lod ? 0 : 1);
    const p = g.getAttribute('position');
    let s = seed * 977;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const key = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
      if (!key.has(k)) key.set(k, 0.62 + r() * 0.6);
      const f = key.get(k)!;
      p.setXYZ(i, p.getX(i) * f * 1.15, p.getY(i) * f * 0.7 + 0.013, p.getZ(i) * f);
    }
    g.computeVertexNormals();
    // creases come from the faceted normals; the uv just needs to land on the paper
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv[i * 2] = 0.5 + p.getX(i) / 0.06;
      uv[i * 2 + 1] = 0.5 + p.getZ(i) / 0.06;
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return toReg(g, SET.tissueUsed, SET_SIZE);
  });
}
/** The cleaner's cloth, damp and folded over once. */
export function clothGeo(lod: Lod) {
  return named('cloth' + lod, () => {
    const g = new THREE.BoxGeometry(0.17, 0.008, 0.12, lod ? 1 : 10, 1, lod ? 1 : 8);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), top = p.getY(i) > 0;
      const wave = Math.sin(x * 60 + z * 25) * 0.0016 + Math.sin(z * 70 - x * 18) * 0.0012;
      p.setY(i, (top ? 0.008 + wave + (x > 0.02 ? 0.004 : 0) : 0) + 0.0002);
    }
    g.computeVertexNormals();
    return planar(g, SET.cloth, SET_SIZE, -0.085, 0.085, -0.06, 0.06);
  });
}
/** Unit square on the table for decals (contact shadows, wet rings), facing up. */
export function decalGeo(reg: Reg) {
  return named(`decal:${reg.x}:${reg.y}`, () => {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (reg.x + 1 + uv.getX(i) * (reg.w - 2)) / 256, 1 - (reg.y + 1 + (1 - uv.getY(i)) * (reg.h - 2)) / 256);
    return g;
  });
}
