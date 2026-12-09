import * as THREE from 'three';
import { lathe, Mesher, RT, T, type ProfPt, type Rect } from './kit';
import { tube } from './kitExtra';

/**
 * The stock of the Pagoda St kiosk (kiosk.ts): what the designs are, where each one's artwork sits
 * in the two goods atlases, and the geometry of one item of each family.
 *
 * Two atlases, both 1024 (albedo) with 512 normal and ORM maps:
 *   `kgoods` printed, stiff things: bagged keyring cards, the keyrings' enamel pieces, fridge
 *            magnets, snack bags, boxed sweets, price cards and toppers
 *   `ksoft`  soft things: folding fans, tote bags, T-shirts, plush faces and furs, knot charms'
 *            pendants, paper lanterns, threads and cords
 * Counting designs: every cell listed in GOODS_COUNTS is a different piece of artwork drawn by
 * tools/workshop/bake/kioskArt.ts; the total is KIOSK_DESIGN_TOTAL (190). Shapes add to it without
 * being counted: eight magnet outlines, six keyring outlines, six plush species.
 */
export const GOODS_COUNTS = { card: 24, charm: 24, magnet: 40, snack: 16, box: 8, price: 8, plush: 16, tote: 12, tee: 12, fan: 16, pendant: 10, lantern: 4 } as const;
export const KIOSK_DESIGN_TOTAL = Object.values(GOODS_COUNTS).reduce((a, b) => a + b, 0);

// ---- cells of `kgoods` ------------------------------------------------------------------------
export const cardCell = (i: number): Rect => [(i % 18) * 56, Math.floor(i / 18) * 140, 56, 140];
export const charmCell = (i: number): Rect => [336 + (i % 12) * 48, 140 + Math.floor(i / 12) * 64, 48, 64];
export const magnetCell = (i: number): Rect => [(i % 10) * 96, 280 + Math.floor(i / 10) * 96, 96, 96];
export const snackCell = (i: number): Rect => [(i % 10) * 96, 664 + Math.floor(i / 10) * 120, 96, 120];
export const boxCell = (i: number): Rect => [(i % 8) * 96, 904, 96, 96];
/** 0..3 small price cards, 4..5 wide toppers, 6..7 small toppers */
export const priceCell = (i: number): Rect => (i < 4 ? [960, 280 + i * 96, 64, 96] : i < 6 ? [576 + (i - 4) * 224, 784, 224, 120] : [768 + (i - 6) * 128, 904, 128, 96]);
/** plain swatches of `kgoods` */
export const GSW = {
  chrome: [912, 140, 28, 28], gold: [940, 140, 28, 28], white: [968, 140, 28, 28], black: [996, 140, 28, 28],
  bag: [912, 168, 28, 28], card: [940, 168, 28, 28], foil: [968, 168, 28, 28], magnetEdge: [996, 168, 28, 28],
} satisfies Record<string, Rect>;

// ---- cells of `ksoft` -------------------------------------------------------------------------
export const fanCell = (i: number): Rect => [(i % 4) * 256, Math.floor(i / 4) * 96, 256, 96];
export const toteCell = (i: number): Rect => [(i % 8) * 128, 384 + Math.floor(i / 8) * 144, 128, 144];
export const plushCell = (i: number): Rect => [512 + (i % 8) * 64, 528 + Math.floor(i / 8) * 72, 64, 72];
export const teeCell = (i: number): Rect => [(i % 8) * 128, 672 + Math.floor(i / 8) * 152, 128, 152];
export const pendantCell = (i: number): Rect => [512 + i * 48, 824, 48, 76];
export const lanternCell = (i: number): Rect => [512 + i * 128, 900, 128, 76];
export const furCell = (i: number): Rect => [(i % 12) * 40, 976, 40, 48];
export const SSW = {
  knot: [480, 976, 64, 48], gold: [544, 976, 64, 48], cord: [608, 976, 64, 48], bamboo: [672, 976, 64, 48],
  hanger: [736, 976, 64, 48], strap: [800, 976, 64, 48], thread: [864, 976, 64, 48], threadGold: [928, 976, 64, 48], tag: [992, 976, 32, 48],
} satisfies Record<string, Rect>;

/** plush designs: species and fur colour (an index of FURS) */
export const PLUSH_SPECIES = ['bear', 'cat', 'panda', 'rabbit', 'lion', 'dog'] as const;
export const PLUSH: { sp: number; fur: number }[] = [
  { sp: 0, fur: 0 }, { sp: 1, fur: 1 }, { sp: 2, fur: 1 }, { sp: 3, fur: 2 }, { sp: 4, fur: 3 }, { sp: 5, fur: 4 }, { sp: 0, fur: 5 }, { sp: 1, fur: 6 },
  { sp: 3, fur: 7 }, { sp: 0, fur: 8 }, { sp: 5, fur: 1 }, { sp: 1, fur: 9 }, { sp: 4, fur: 10 }, { sp: 3, fur: 1 }, { sp: 0, fur: 11 }, { sp: 5, fur: 5 },
];
export const FURS = ['#8a5a36', '#efe9dc', '#f3b9c6', '#c98a3c', '#b9b3aa', '#a9cfe6', '#3a3634', '#d7c3ea', '#e7d2a4', '#f0a04a', '#d9a05a', '#9bd0b4'];

/** sizes in metres */
export const GS = {
  cardW: 0.058, cardH: 0.142, ringR: 0.0125, charmW: 0.032, charmH: 0.043,
  magnet: 0.086, snackW: 0.125, snackH: 0.165, snackT: 0.034,
  plush: 0.054, toteW: 0.34, toteH: 0.38, toteDrop: 0.2, teeW: 0.54, teeH: 0.62,
  fanR: 0.235, charmL: 0.3, lanternR: 0.075, lanternH: 0.16,
};

export type Fam = 'card' | 'magnet' | 'snack' | 'box' | 'price' | 'plush' | 'tote' | 'tee' | 'fan' | 'charm' | 'lantern';
/**
 * One thing on sale. M places the item's own frame (it faces +z; a hung item's origin is where it
 * hangs from, a standing one's is its foot, a magnet's or plush toy's its centre).
 */
export interface Item {
  f: Fam;
  d: number;
  /** keyring piece on a card; fur override is not needed */
  d2?: number;
  M: THREE.Matrix4;
  /** the far-level panel this item is drawn on (kiosk.ts KIOSK_PANELS) */
  panel: string;
  /** cards left on the hook / how far a fan is open (radians) / plush with a strap loop (1) */
  n?: number;
  s?: number;
  seed: number;
}

export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---- outlines (magnets, keyring pieces, pendants) -----------------------------------------------

/**
 * Outline of a die-cut piece in a unit square (x, y in -0.5..0.5, counter-clockwise), star-shaped
 * about `c`. 0 round, 1 rounded square, 2 scalloped, 3 heart, 4 open fan, 5 arch, 6 lozenge
 * (rounded, wider than tall when the piece is), 7 stepped skyline.
 */
export function outline(shape: number, n = 22): { pts: [number, number][]; c: [number, number] } {
  const pts: [number, number][] = [];
  shape = ((shape % 8) + 8) % 8;
  if (shape === 4) {
    for (let i = 0; i <= 12; i++) { const a = ((15 + (i / 12) * 150) * Math.PI) / 180; pts.push([0.5 * Math.cos(a), -0.16 + 0.52 * Math.sin(a)]); }
    pts.push([-0.08, -0.17], [-0.065, -0.4], [0.065, -0.4], [0.08, -0.17]);
    // the arc ran from the right end over the top to the left end: already counter-clockwise
    return { pts, c: [0, -0.02] };
  }
  if (shape === 5) {
    pts.push([-0.4, -0.48], [0.4, -0.48], [0.4, 0.08]);
    for (let i = 1; i < 10; i++) { const a = (i / 10) * Math.PI; pts.push([0.4 * Math.cos(a), 0.08 + 0.4 * Math.sin(a)]); }
    pts.push([-0.4, 0.08]);
    return { pts, c: [0, -0.05] };
  }
  if (shape === 7) {
    pts.push([-0.47, -0.44], [0.47, -0.44], [0.47, 0.02], [0.33, 0.02], [0.33, 0.22], [0.17, 0.22], [0.17, 0.4], [0.06, 0.4], [0, 0.49], [-0.06, 0.4], [-0.17, 0.4], [-0.17, 0.22], [-0.33, 0.22], [-0.33, 0.02], [-0.47, 0.02]);
    return { pts, c: [0, -0.15] };
  }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let r = 0.49;
    if (shape === 1) r = 0.49 / Math.pow(Math.abs(c) ** 6 + Math.abs(s) ** 6, 1 / 6);
    else if (shape === 2) r = 0.455 + 0.035 * Math.cos(a * 8);
    else if (shape === 3) r = s > 0 ? 0.3 + 0.2 * Math.pow(Math.abs(c), 0.5) : 0.5 - 0.15 * Math.sin(2 * Math.acos(Math.min(1, Math.abs(s))));
    else if (shape === 6) r = 0.49 / Math.pow(Math.abs(c) ** 3 + Math.abs(s) ** 3, 1 / 3);
    pts.push([r * c, r * s]);
  }
  return { pts, c: [0, shape === 3 ? 0.05 : 0] };
}
export const magnetShape = (d: number) => (d * 3 + Math.floor(d / 8)) % 8;
export const magnetAspect = (d: number) => (magnetShape(d) === 6 ? 1.32 : magnetShape(d) === 4 ? 1.25 : magnetShape(d) === 5 ? 0.86 : 1);
export const charmShape = (d: number) => [0, 6, 3, 5, 1, 2][d % 6];
export const pendantShape = (d: number) => [1, 0, 6, 5, 2, 3, 5, 0, 1, 2][d % 10];

// ---- low-level pieces ---------------------------------------------------------------------------

const inset = (r: Rect, p = 1): Rect => [r[0] + p, r[1] + p, r[2] - 2 * p, r[3] - 2 * p];
/** a small flat patch of a cell (for edges, backs and handles in the cell's own ground colour) */
export const patch = (r: Rect, u = 0.06, v = 0.94): Rect => [r[0] + r[2] * u, r[1] + r[3] * (1 - v), 2, 2];

function push(m: Mesher, p: THREE.Vector3, n: THREE.Vector3, rect: Rect, u: number, v: number) {
  m.pos.push(p.x, p.y, p.z);
  m.nor.push(n.x, n.y, n.z);
  m.uv.push((rect[0] + u * rect[2]) / m.atlas, 1 - (rect[1] + (1 - v) * rect[3]) / m.atlas);
  m.duv.push(p.x, p.y);
}

/**
 * A bent sheet: (nu x nv) grid, P gives the point, UV its place in the rect (0..1, v up). Normals
 * come from the neighbouring points, so folds shade as folds.
 */
export function sheet(m: Mesher, nu: number, nv: number, P: (u: number, v: number, out: THREE.Vector3) => void, UV: (p: THREE.Vector3, u: number, v: number) => [number, number], rect: Rect, M: THREE.Matrix4, flip = false) {
  const base = m.vertexCount, w = nu + 1;
  const pts: THREE.Vector3[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = new THREE.Vector3(); P(i / nu, j / nv, p); pts.push(p); }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const p = pts[j * w + i];
      a.subVectors(pts[j * w + Math.min(nu, i + 1)], pts[j * w + Math.max(0, i - 1)]);
      b.subVectors(pts[Math.min(nv, j + 1) * w + i], pts[Math.max(0, j - 1) * w + i]);
      n.crossVectors(a, b);
      if (n.lengthSq() < 1e-20) n.set(0, 0, 1);
      n.normalize();
      if (flip) n.negate();
      const [u, v] = UV(p, i / nu, j / nv);
      push(m, p, n, rect, u, v);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const v0 = base + j * w + i, v1 = v0 + 1, v2 = v0 + w, v3 = v2 + 1;
      if (flip) m.idx.push(v0, v2, v1, v1, v2, v3);
      else m.idx.push(v0, v1, v2, v1, v3, v2);
    }
  m.transform(base, M);
}

/** flat quad of width w and height h centred at (cx, cy) in the plane z, facing +z of M */
export function card(m: Mesher, w: number, h: number, cx: number, cy: number, z: number, rect: Rect, M: THREE.Matrix4) {
  const base = m.vertexCount, n = new THREE.Vector3(0, 0, 1);
  push(m, new THREE.Vector3(cx - w / 2, cy - h / 2, z), n, rect, 0, 0);
  push(m, new THREE.Vector3(cx + w / 2, cy - h / 2, z), n, rect, 1, 0);
  push(m, new THREE.Vector3(cx + w / 2, cy + h / 2, z), n, rect, 1, 1);
  push(m, new THREE.Vector3(cx - w / 2, cy + h / 2, z), n, rect, 0, 1);
  m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  m.transform(base, M);
}

/**
 * A die-cut piece of thickness t: face at z = t with a slightly domed rim (it catches a highlight
 * as cast resin and enamel do), sides down to z = 0.
 */
export function plaque(m: Mesher, o: { pts: [number, number][]; c: [number, number] }, w: number, h: number, t: number, rect: Rect, edge: Rect, M: THREE.Matrix4, sides = true) {
  const base = m.vertexCount, N = o.pts.length;
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  push(m, p.set(o.c[0] * w, o.c[1] * h, t * 1.15), n.set(0, 0, 1), rect, o.c[0] + 0.5, o.c[1] + 0.5);
  for (let i = 0; i < N; i++) {
    const [x, y] = o.pts[i];
    n.set(x - o.c[0], y - o.c[1], 0).normalize().multiplyScalar(0.45).setZ(1).normalize();
    push(m, p.set(x * w, y * h, t), n, rect, x + 0.5, y + 0.5);
  }
  for (let i = 0; i < N; i++) m.idx.push(base, base + 1 + i, base + 1 + ((i + 1) % N));
  if (sides) {
    const s0 = m.vertexCount;
    for (let i = 0; i < N; i++) {
      const [x, y] = o.pts[i], [x1, y1] = o.pts[(i + 1) % N];
      n.set((y1 - y) * h, -(x1 - x) * w, 0).normalize();
      push(m, p.set(x * w, y * h, t), n, edge, 0.5, 0.5);
      push(m, p.set(x1 * w, y1 * h, t), n, edge, 0.5, 0.5);
      push(m, p.set(x1 * w, y1 * h, 0), n, edge, 0.5, 0.5);
      push(m, p.set(x * w, y * h, 0), n, edge, 0.5, 0.5);
      const k = s0 + i * 4;
      m.idx.push(k, k + 3, k + 2, k, k + 2, k + 1);
    }
  }
  m.transform(base, M);
}

/**
 * A soft rounded body: front half takes `front` (a face drawn for it), back half `back` (fur).
 * `sq` flattens the underside a little, as a stuffed toy sits.
 */
export function blob(m: Mesher, rx: number, ry: number, rz: number, front: Rect, back: Rect, M: THREE.Matrix4, nu = 8, nv = 7, sq = 0, frontOnly = false) {
  const from = m.vertexCount;
  for (const half of frontOnly ? [0] : [0, 1]) {
    // the back half, seldom seen, has half the columns (the rows match, so the seam is closed)
    m.grid(half ? Math.ceil(nu / 2) : nu, nv, (u, v, out) => {
      const th = (u - 0.5) * Math.PI + half * Math.PI, ph = (Math.min(0.9995, Math.max(0.0005, v)) - 0.5) * Math.PI;
      let y = ry * Math.sin(ph);
      if (y < 0) y *= 1 - sq;
      out.set(rx * Math.sin(th) * Math.cos(ph), y, rz * Math.cos(th) * Math.cos(ph));
    }, half ? back : front, rx * 3, ry * 3);
  }
  m.transform(from, M);
}

function ringPath(r: number, n: number, tiltZ = 0): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; out.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, Math.sin(a) * tiltZ)); }
  return out;
}
const movePath = (p: THREE.Vector3[], M: THREE.Matrix4) => p.map((q) => q.applyMatrix4(M));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** bead, bound head and skirt of threads, hanging from the origin; returns nothing, length L */
function tassel(m: Mesher, M: THREE.Matrix4, L: number, r: number, thread: Rect, bead: Rect, seg: number) {
  const from = m.vertexCount;
  lathe(m, [[0.0004, -r * 0.9], [r * 0.75, -r * 0.5], [r * 0.75, r * 0.3], [0.0004, r * 0.8]], inset(bead, 6), { seg, sub: 1 });
  const skirt: ProfPt[] = [[0.0004, -L], [r * 1.25, -L + 0.001, 's'], [r * 1.15, -L * 0.6], [r * 0.8, -r * 1.2], [0.0004, -r * 0.8]];
  lathe(m, skirt, inset(thread, 2), { seg, sub: 1 });
  m.transform(from, M);
}

// ---- one item of each family ---------------------------------------------------------------------

/** A: printed stock (`kgoods`); S: soft stock (`ksoft`, cloth); P: plush (`ksoft` with the fur detail tile) */
export interface Bins { A: Mesher; S: Mesher; P: Mesher }

/** Keyring cards on a peg hook: n bagged cards, the front one with its ring, links and enamel piece. */
function addCards(b: Bins, it: Item) {
  const n = it.n ?? 1, W = GS.cardW, H = GS.cardH, A = b.A;
  const cell = inset(cardCell(it.d), 1);
  const reach = 0.014 + n * 0.0042;
  // the hook: a wire out of the board with a turned-up tip
  tube(A, movePath([V(0, 0, 0), V(0, -0.001, reach * 0.6), V(0, 0, reach + 0.004), V(0, 0.007, reach + 0.009)], it.M), 0.0013, 4, inset(GSW.chrome, 6), { cap: true });
  for (let k = n - 1; k >= 0; k--) {
    const s = it.seed + k * 7.31;
    // cards slide along the hook and hang askew; those behind fan out to one side, as in the photo
    const z = 0.01 + (n - 1 - k) * 0.0042 + 0.003;
    const dx = k === 0 ? 0 : (hash(s) - 0.35) * 0.012 + k * 0.0016, roll = (hash(s + 1) - 0.5) * (k === 0 ? 0.07 : 0.16), tilt = -0.02 - hash(s + 2) * 0.05;
    const C = it.M.clone().multiply(RT(dx, 0, z, tilt, 0, roll));
    // a run is one design, with the odd stray card of the next design behind
    const c = k > 0 && hash(s + 3) < 0.12 ? inset(cardCell((it.d + 1) % GOODS_COUNTS.card), 1) : cell;
    if (k > 0) { card(A, W, H, 0, -H / 2 + 0.009, 0, c, C); continue; }
    // front bag: a little slack, puffed by what is inside
    sheet(A, 2, 4, (u, v, out) => out.set((u - 0.5) * W, (v - 1) * H + 0.009, 0.0022 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.15))), (_p, u, v) => [u, v], c, C);
    if (it.d2 === undefined) continue;
    const tw = (hash(s + 4) - 0.5) * 0.5;
    const K = C.clone().multiply(RT(0, -0.052, 0.0045, 0.05, 0, tw * 0.4));
    tube(A, movePath(ringPath(GS.ringR, 11, 0.0012), K), 0.0009, 3, inset(GSW.chrome, 6));
    // two links
    for (const [ly, lr] of [[-GS.ringR - 0.004, 0.0034], [-GS.ringR - 0.0095, 0.003]] as const) tube(A, movePath(ringPath(lr, 5), K.clone().multiply(RT(0, ly, 0.0006, 0, ly < -0.02 ? 1.1 : 0.2, 0))), 0.0006, 3, inset(GSW.chrome, 6));
    const ch = it.d2;
    plaque(A, outline(charmShape(ch), 16), GS.charmW, GS.charmH, 0.0028, inset(charmCell(ch), 2), inset(GSW.gold, 6), K.clone().multiply(RT(0, -GS.ringR - 0.011 - GS.charmH / 2, 0, 0, 0, tw * 0.5)));
  }
}

function addMagnet(b: Bins, it: Item) {
  const a = magnetAspect(it.d), s = (it.s ?? 1) * GS.magnet;
  plaque(b.A, outline(magnetShape(it.d), 20), s * a, s, 0.006, inset(magnetCell(it.d), 2), inset(GSW.magnetEdge, 6), it.M);
}

/** Pillow bag standing on its bottom seal: origin at the foot, bulging between two crimped seals. */
function addSnack(b: Bins, it: Item) {
  const W = GS.snackW, H = GS.snackH, t = GS.snackT * (0.8 + 0.4 * hash(it.seed)), cell = inset(snackCell(it.d), 1);
  const lean = (hash(it.seed + 5) - 0.5) * 0.1;
  for (const side of [1, -1]) {
    sheet(b.A, 4, 6, (u, v, out) => {
      const seal = Math.min(1, Math.min(v, 1 - v) / 0.09);
      const bulge = Math.pow(Math.sin(Math.PI * u), 0.6) * Math.pow(seal, 0.7);
      // the film creases where the bulge pulls on the seals
      const crease = 0.0025 * Math.sin(u * 23 + it.seed) * (1 - seal * 0.6) * Math.sin(Math.PI * u);
      out.set((u - 0.5) * W * (1 - 0.06 * bulge) + lean * v * H * 0.3, v * H, side * (t / 2 * bulge + crease));
    }, (_p, u, v) => [side > 0 ? u : 1 - u, v], side > 0 ? cell : patch(cell, 0.5, 0.06), it.M, side < 0);
  }
}

function addBox(b: Bins, it: Item) {
  const w = 0.13, h = 0.05, d = 0.13, cell = boxCell(it.d), A = b.A;
  const top: Rect = [cell[0] + 2, cell[1] + 2, cell[2] - 4, 66], band: Rect = [cell[0] + 2, cell[1] + 70, cell[2] - 4, 24], side = patch(cell, 0.5, 0.2);
  const P = (x: number, y: number, z: number) => V(x * w / 2, y * h, z * d / 2).applyMatrix4(it.M);
  A.quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), band);
  A.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), top);
  A.quad(P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), side);
  A.quad(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), side);
}

/** Price card: 0..3 a small card on a wire clip (origin at the clip's foot); 4..7 a topper board (origin bottom centre). */
function addPrice(b: Bins, it: Item) {
  const A = b.A, d = it.d, cell = inset(priceCell(d), 1);
  const w = (it.s ?? 1) * (d < 4 ? 0.085 : d < 6 ? 0.36 : 0.24), h = w * (cell[3] / cell[2]);
  const lift = d < 4 ? 0.05 : 0;
  if (d < 4) tube(A, movePath([V(0, 0, 0), V(0.002, lift * 0.6, 0.003), V(0, lift + 0.01, 0)], it.M), 0.0012, 4, inset(GSW.chrome, 6));
  // the card curls a little; printed one side, white behind
  for (const side of [1, -1]) sheet(A, 3, 2, (u, v, out) => out.set((u - 0.5) * w, lift + v * h, side * 0.0006 + 0.012 * w * Math.sin(Math.PI * u) * (d < 4 ? 1 : 0.2)), (_p, u, v) => [side > 0 ? u : 1 - u, v], side > 0 ? cell : inset(GSW.white, 6), it.M, side < 0);
}

/** Plush toy, about 13 cm: body, ears, four feet; `n` = 1 adds the hanging loop, tag and key ring. */
function addPlush(b: Bins, it: Item) {
  const S = b.P, d = it.d % GOODS_COUNTS.plush, P = PLUSH[d], r = GS.plush * (it.s ?? 1) * (0.92 + 0.16 * hash(it.seed));
  const fur = inset(furCell(P.fur), 6), face = inset(plushCell(d), 1), M = it.M;
  const sp = PLUSH_SPECIES[P.sp];
  const rx = r * 1.08, ry = r * 0.95, rz = r * 0.9;
  blob(S, rx, ry, rz, face, fur, M, 10, 8, 0.25);
  // bead eyes and nose, as sewn-on plastic: they sit where the printed face has them
  const black = inset(SSW.hanger, 8);
  const on = (th: number, ph: number, k: number) => T(rx * Math.sin(th) * Math.cos(ph) * k, ry * Math.sin(ph) * k, rz * Math.cos(th) * Math.cos(ph) * k);
  for (const s of [-1, 1]) blob(b.S, r * 0.07, r * 0.08, r * 0.05, black, black, M.clone().multiply(on(s * 0.37, 0.13, 0.99)), 6, 4, 0, true);
  blob(b.S, r * 0.075, r * 0.055, r * 0.05, black, black, M.clone().multiply(on(0, -0.08, 1.0)), 6, 4, 0, true);
  // ears by species
  const ear = (x: number, y: number, rx: number, ry: number, rz: number, rot: number) => blob(S, rx, ry, rz, fur, fur, M.clone().multiply(RT(x, y, -r * 0.05, 0, 0, rot)), 6, 5);
  for (const s of [-1, 1]) {
    if (sp === 'bear' || sp === 'panda' || sp === 'lion') ear(s * r * 0.72, r * 0.72, r * 0.3, r * 0.3, r * 0.16, 0);
    else if (sp === 'cat') ear(s * r * 0.62, r * 0.82, r * 0.26, r * 0.36, r * 0.14, -s * 0.5);
    else if (sp === 'rabbit') ear(s * r * 0.36, r * 1.35, r * 0.2, r * 0.62, r * 0.12, -s * 0.16 + (hash(it.seed + s) - 0.5) * 0.5);
    else ear(s * r * 0.98, r * 0.35, r * 0.22, r * 0.46, r * 0.14, s * 0.35);
    // feet
    blob(S, r * 0.3, r * 0.22, r * 0.34, fur, fur, M.clone().multiply(T(s * r * 0.5, -r * 0.62, r * 0.52)), 6, 5);
    blob(S, r * 0.26, r * 0.2, r * 0.26, fur, fur, M.clone().multiply(T(s * r * 0.95, -r * 0.2, r * 0.42)), 6, 5);
  }
  if (sp === 'lion') {
    // a mane: a ruff of tufts round the face
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2 + 0.3; blob(S, r * 0.34, r * 0.34, r * 0.3, inset(furCell(0), 6), inset(furCell(0), 6), M.clone().multiply(T(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.82, -r * 0.08)), 4, 3); }
  }
  if (it.n) {
    // cord loop up to the strap, a ring, and the swing tag
    const loop: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2; loop.push(V(Math.sin(a) * 0.011, r * 0.9 + 0.024 - Math.cos(a) * 0.026, 0)); }
    tube(S, movePath(loop, M), 0.0018, 4, inset(SSW.cord, 6));
    card(S, 0.02, 0.03, r * 0.8, -r * 0.1, r * 0.75, inset(SSW.tag, 4), M.clone().multiply(RT(0, 0, 0, 0, 0.4, 0.2 + hash(it.seed + 9) * 0.4)));
  }
}

/** Tote bag hung by its handles: origin at the hook, the bag below; folds and a belly. */
function addTote(b: Bins, it: Item) {
  const S = b.S, W = GS.toteW, H = GS.toteH, D = GS.toteDrop, cell = inset(toteCell(it.d), 1), s = it.seed;
  const k1 = 9 + hash(s) * 8, ph = hash(s + 1) * 6, sag = 0.012 + hash(s + 2) * 0.014;
  const z = (x: number, y: number) => {
    const v = y / H; // 0 hem .. 1 mouth
    // hanging from two handle points pulls two soft vertical folds; the bottom corners droop forward
    return 0.013 * Math.sin(x * k1 + ph) * (0.3 + 0.7 * (1 - v)) + 0.006 * Math.sin(x * k1 * 2.3 + ph * 2 + v * 5) * v + 2 * sag * Math.sin(Math.PI * Math.min(1, v * 1.2)) * Math.cos((x / W) * Math.PI) + 0.012 * (1 - v) * Math.abs(x / W) * 2 - 0.01 * Math.exp(-(((v - 0.55) / 0.05) ** 2)) * Math.cos(x * 9 + ph);
  };
  const B = it.M.clone().multiply(T(0, -D - H, 0));
  sheet(S, 10, 10, (u, v, out) => { const x = (u - 0.5) * W * (1 - 0.05 * Math.sin(Math.PI * v)), y = v * H - 0.006 * Math.cos((u - 0.5) * Math.PI) * (1 - v); out.set(x, y, 0.012 + z(x, y)); }, (_p, u, v) => [u, v], cell, B);
  if ((it.n ?? 1) > 0) sheet(S, 2, 2, (u, v, out) => out.set((u - 0.5) * W * 0.98, v * H, -0.004), (_p, u, v) => [0.05 + u * 0.02, 0.02 + v * 0.02], cell, B, true);
  // handles: two loops of webbing from the mouth up over the hook
  const web = patch(toteCell(it.d), 0.04, 0.03);
  for (const front of [1, 0]) {
    const pts: THREE.Vector3[] = [], NP = 16;
    // half an ellipse from one stitched end over the hook to the other
    for (let i = 0; i <= NP; i++) {
      const t = i / NP, c = Math.cos(Math.PI * t), sn = Math.sin(Math.PI * t);
      pts.push(V(-W * 0.21 * c * (0.45 + 0.55 * Math.abs(c)), -D + D * Math.pow(sn, 0.85), front ? 0.012 + 0.006 * (1 - sn) : -0.004));
    }
    const base = S.vertexCount;
    // a flat strap 22 mm wide, its width across the bag
    for (let i = 0; i <= NP; i++) {
      const tan = V(0, 0, 0).subVectors(pts[Math.min(NP, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      const side = V(-tan.y, tan.x, 0).normalize().multiplyScalar(0.011);
      for (const k of [-1, 1]) push(S, V(pts[i].x + side.x * k, pts[i].y + side.y * k, pts[i].z), V(0, 0, 1), web, 0.5, 0.5);
    }
    for (let i = 0; i < NP; i++) { const a = base + i * 2; S.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    S.transform(base, it.M);
  }
}

/** T-shirt on a hanger: origin at the top of the hanger's hook. */
function addTee(b: Bins, it: Item) {
  const S = b.S, W = GS.teeW, H = GS.teeH, cell = inset(teeCell(it.d), 1), s = it.seed;
  const body = W * 0.4, k1 = 11 + hash(s) * 7, ph = hash(s + 1) * 6;
  const B = it.M.clone().multiply(T(0, -0.085 - H, 0));
  // rows: hem, body, under the sleeve, sleeve hem, shoulder
  const vs = [0, 0.18, 0.38, 0.56, 0.68, 0.74, 0.86, 1];
  const half = (v: number) => (v < 0.69 ? body * (0.98 + 0.02 * v) : v < 0.75 ? body + (W / 2 - body) * ((v - 0.69) / 0.06) : W / 2 - (W / 2 - body * 0.72) * Math.pow((v - 0.75) / 0.25, 1.4));
  sheet(S, 8, vs.length - 1, (u, vv, out) => {
    const v = vs[Math.round(vv * (vs.length - 1))];
    const x = (u - 0.5) * 2 * half(v);
    // shoulders slope from the collar; the collar dips at the front
    let y = v * H;
    if (v > 0.95) y -= 0.05 * Math.exp(-((x / 0.075) ** 2)) + Math.abs(x) * 0.18;
    const fold = 0.011 * Math.sin(x * k1 + ph) * (1 - v * 0.85) + 0.01 * Math.cos((x / W) * 5) * (1 - v);
    out.set(x, y, 0.01 + fold + 0.012 * Math.sin(Math.PI * Math.min(1, v * 1.3)) * Math.cos((x / W) * Math.PI));
  }, (p) => [p.x / W + 0.5, p.y / H], cell, B);
  // the hanger: hook, neck and two arms
  const hk: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) { const a = -0.6 + (i / 8) * 4.2; hk.push(V(Math.sin(a) * 0.016, -0.018 + Math.cos(a) * 0.016, 0)); }
  hk.push(V(0, -0.045, 0), V(0, -0.075, 0));
  tube(S, movePath(hk, it.M), 0.002, 4, inset(SSW.tag, 6));
  for (const sx of [-1, 1]) tube(S, movePath([V(0, -0.075, 0), V(sx * 0.1, -0.095, 0), V(sx * 0.19, -0.135, 0)], it.M), 0.004, 4, inset(SSW.hanger, 6));
}

/** Folding fan: pivot at the origin, opening upwards over `n` radians; pleated leaf on bamboo sticks. */
function addFan(b: Bins, it: Item) {
  const S = b.S, R = GS.fanR * (it.s ?? 1), span = it.n ?? 2.6, cell = inset(fanCell(it.d), 1), r0 = R * 0.4;
  const pleats = span < 0.5 ? 3 : 18, nu = pleats * 2;
  const closed = span < 0.5;
  // leaf: u across the span, v from the inner edge to the rim; every other fold stands proud
  sheet(S, nu, 2, (u, v, out) => {
    const a = (u - 0.5) * span, r = r0 + (R - r0) * v;
    const zig = (Math.round(u * nu) % 2 ? 1 : -1) * 0.0035 * (0.5 + 0.5 * v) * (closed ? 1.6 : 1);
    out.set(Math.sin(a) * r, Math.cos(a) * r, 0.006 + zig);
  }, (_p, u, v) => [u, v], cell, it.M);
  // sticks: one per pleat from the pivot to a little under the leaf; the two guards run full length
  const bam = inset(SSW.bamboo, 6);
  const sticks = closed ? 2 : pleats + 1;
  for (let k = 0; k < sticks; k++) {
    const a = (k / (sticks - 1) - 0.5) * span, guard = k === 0 || k === sticks - 1;
    const len = guard ? R : r0 + 0.012, w = guard ? 0.011 : 0.0055;
    const base = S.vertexCount, n = V(0, 0, 1);
    const z = guard ? 0.011 : 0.003 + (k % 2) * 0.0015;
    push(S, V(-w / 2, 0.0, z), n, bam, 0.2, 0.1); push(S, V(w / 2, 0.0, z), n, bam, 0.8, 0.1);
    push(S, V(w / 2, len, z), n, bam, 0.8, 0.9); push(S, V(-w / 2, len, z), n, bam, 0.2, 0.9);
    S.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    S.transform(base, it.M.clone().multiply(RT(0, 0, 0, 0, 0, -a)));
  }
  // rivet at the pivot
  const from = S.vertexCount;
  lathe(S, [[0.005, 0, 's'], [0.005, 0.003, 's'], [0.0004, 0.004]], inset(SSW.gold, 8), { seg: 6, sub: 1 });
  S.transform(from, it.M.clone().multiply(RT(0, 0.004, 0.011, Math.PI / 2, 0, 0)));
}

/** Knot charm: cord, woven knot set on its point, a pendant, a bead and a tassel; origin at the top of the cord. */
function addCharm(b: Bins, it: Item) {
  const S = b.S, d = it.d % GOODS_COUNTS.pendant, s = it.seed, k = it.s ?? 1;
  const gold = d % 3 === 1;
  const M = it.M.clone().multiply(RT(0, 0, 0, 0, (hash(s) - 0.5) * 1.2, (hash(s + 1) - 0.5) * 0.1)).multiply(new THREE.Matrix4().makeScale(k, k, k));
  tube(S, movePath([V(0, 0, 0), V(0.001, -0.02, 0), V(0, -0.045, 0)], M), 0.0012, 3, inset(SSW.cord, 6));
  // the knot: a flat woven lozenge with a loop at each side corner
  const knot = inset(SSW.knot, 3);
  plaque(S, { pts: [[0.5, 0], [0.2, 0.3], [0, 0.5], [-0.2, 0.3], [-0.5, 0], [-0.2, -0.3], [0, -0.5], [0.2, -0.3]], c: [0, 0] }, 0.05, 0.05, 0.004, knot, patch(SSW.knot), M.clone().multiply(T(0, -0.07, -0.002)));
  for (const sx of [-1, 1]) tube(S, movePath(ringPath(0.0055, 6), M.clone().multiply(T(sx * 0.03, -0.07, 0))), 0.0012, 3, inset(SSW.cord, 6));
  // pendant, printed both sides (the material is double-sided)
  const pc = inset(pendantCell(d), 1);
  plaque(S, outline(pendantShape(d), 14), 0.046, 0.066, 0.003, pc, patch(pendantCell(d), 0.5, 0.04), M.clone().multiply(T(0, -0.135, -0.0015)), false);
  tassel(S, M.clone().multiply(T(0, -0.178, 0)), 0.11 + hash(s + 2) * 0.03, 0.0075, gold ? SSW.threadGold : SSW.thread, SSW.gold, 7);
}

/** Small paper lantern on a cord with a tassel under it: origin at the top of the cord. */
function addLantern(b: Bins, it: Item) {
  const S = b.S, R = GS.lanternR * (it.s ?? 1), H = GS.lanternH * (it.s ?? 1), cell = inset(lanternCell(it.d), 1), drop = 0.05 + hash(it.seed) * 0.05;
  const M = it.M.clone().multiply(RT(0, -drop, 0, (hash(it.seed + 1) - 0.5) * 0.08, hash(it.seed + 2) * 6, (hash(it.seed + 3) - 0.5) * 0.08));
  tube(S, movePath([V(0, drop, 0), V(0, 0, 0)], M), 0.001, 3, inset(SSW.cord, 6));
  const from = S.vertexCount;
  const prof: ProfPt[] = [[R * 0.42, -H], [R * 0.8, -H * 0.9], [R, -H * 0.5], [R * 0.8, -H * 0.1], [R * 0.42, 0]];
  lathe(S, prof, cell, { seg: 12, sub: 2, radial: (a, _y, r) => r * (1 + 0.012 * Math.cos(a * 12)) });
  const gold = inset(SSW.gold, 6);
  lathe(S, [[R * 0.44, -0.004], [R * 0.44, 0.012, 's'], [0.0004, 0.014]], gold, { seg: 10, sub: 1 });
  lathe(S, [[0.0004, -H - 0.014], [R * 0.44, -H - 0.012, 's'], [R * 0.44, -H + 0.004]], gold, { seg: 10, sub: 1 });
  S.transform(from, M);
  tassel(S, M.clone().multiply(T(0, -H - 0.02, 0)), 0.085 * (it.s ?? 1), 0.007, it.d % 2 ? SSW.threadGold : SSW.thread, SSW.gold, 6);
}

export function addItem(b: Bins, it: Item) {
  switch (it.f) {
    case 'card': return addCards(b, it);
    case 'magnet': return addMagnet(b, it);
    case 'snack': return addSnack(b, it);
    case 'box': return addBox(b, it);
    case 'price': return addPrice(b, it);
    case 'plush': return addPlush(b, it);
    case 'tote': return addTote(b, it);
    case 'tee': return addTee(b, it);
    case 'fan': return addFan(b, it);
    case 'charm': return addCharm(b, it);
    case 'lantern': return addLantern(b, it);
  }
}

/** One of every design, laid out on a board (the workshop's proof of the count). */
export function designBoard(which: 'small' | 'soft'): { items: Item[]; labels: { text: string; x: number; y: number }[]; w: number; h: number } {
  const items: Item[] = [], labels: { text: string; x: number; y: number }[] = [];
  let n = which === 'small' ? 0 : 134, low = 0;
  /** a block of `count` designs from (x0, y0) down: `top` is how far an item's origin sits below the block's top */
  const block = (f: Fam, count: number, x0: number, y0: number, pitch: number, perRow: number, rowH: number, top: number, name: string, extra: (i: number) => Partial<Item> = () => ({})) => {
    labels.push({ text: `${name}: ${count} (${n + 1}-${n + count})`, x: x0, y: y0 });
    for (let i = 0; i < count; i++) items.push({ f, d: i, M: T(x0 + ((i % perRow) + 0.5) * pitch, y0 - 0.05 - Math.floor(i / perRow) * rowH - top, 0.004), panel: 'board', seed: i * 3.7 + 1, ...extra(i) });
    n += count;
    low = Math.min(low, y0 - 0.05 - Math.ceil(count / perRow) * rowH);
  };
  if (which === 'small') {
    block('card', 24, 0, 0, 0.075, 24, 0.16, 0.012, 'keyring cards, bagged', () => ({ n: 1 }));
    block('card', 24, 1.9, 0, 0.075, 24, 0.16, 0.012, 'keyring pieces (on plain cards)', (i) => ({ d: 23 - (i % 6), d2: i, n: 1 }));
    block('magnet', 40, 0, -0.24, 0.118, 20, 0.115, 0.058, 'magnets');
    block('box', 8, 2.5, -0.24, 0.15, 8, 0.16, 0.12, 'boxed sweets', (i) => ({ M: RT(2.5 + (i + 0.5) * 0.15, -0.24 - 0.05 - 0.13, 0.004, 1.1, 0, 0) }));
    block('snack', 16, 0, -0.55, 0.15, 16, 0.19, 0.18, 'snack bags');
    block('lantern', 4, 2.6, -0.5, 0.25, 4, 0.4, 0, 'paper lanterns');
    block('price', 8, 0, -0.82, 0.4, 8, 0.3, 0.27, 'price cards and toppers', (i) => ({ M: T(i < 4 ? 0.08 + i * 0.13 : i < 6 ? 0.85 + (i - 4) * 0.46 : 1.72 + (i - 6) * 0.28, -0.82 - 0.05 - 0.27, 0.004) }));
    block('charm', 10, 2.5, -1.0, 0.11, 10, 0.34, 0, 'knot charms');
    low = Math.min(low, -1.42);
    return { items, labels, w: 3.72, h: -low };
  }
  block('plush', 16, 0, 0, 0.2, 16, 0.2, 0.11, 'plush toys', () => ({ n: 1 }));
  block('tote', 12, 0, -0.3, 0.4, 12, 0.62, 0, 'tote bags');
  block('tee', 12, 0, -1.0, 0.58, 6, 0.74, 0, 'T-shirts');
  block('fan', 16, 3.55, -1.0, 0.44, 4, 0.31, 0.27, 'folding fans', () => ({ n: 2.5 }));
  return { items, labels, w: 5.3, h: -low };
}
