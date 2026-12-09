import * as THREE from 'three';
import { lathe, Mesher, rbox, RT, T, type ProfPt, type Rect } from './kit';
import { rng, tube } from './kitExtra';
import { GOODS_COUNTS as NC, GS, hash, sheet, type Item } from './kioskGoods';
import { board, KFIT_RECTS, rackFrame, spinnerStand, toteStand, tray } from './kiosk';
import { changer, dress, hangBags, medicine, restaurant, tailor, type Ctx } from './shopfrontTrades';
import { box, face, flat, FRIDGE, fridge, glassCounter, line, mid, roomFrame, SHUT, shelving, sub, type Meshers, type Q, type ShelfSlot, type ShopfrontSpec } from './shopfront';

/**
 * What a shop front holds: the products and loose things of three kinds of shop, and where they
 * stand. Printed matter is in the `sgoods` atlas (2048), drawn by
 * tools/workshop/bake/recipes/sgoods.ts: every name, label and mark on it is invented.
 * A souvenir shop also uses the kiosk's stock (kioskGoods.ts) and fittings.
 *
 * Placement is by construction: shelf stock is packed left to right inside its shelf and stands
 * on it; floor things take a rectangle from `Plan`, which refuses any rectangle that overlaps one
 * already taken or leaves the unit; nothing is placed by a free coordinate. checkPlan() counts
 * what was refused (the workshop prints it).
 */
export const SG = {
  label: (i: number): Rect => [(i % 12) * 128 + 2, Math.floor((i % 72) / 12) * 160 + 2, 124, 156],
  wrap: (i: number): Rect => [1536 + (i % 2) * 256 + 2, Math.floor((i % 20) / 2) * 96 + 2, 252, 92],
  carton: (i: number): Rect => [(i % 4) * 256 + 2, 962, 252, 252],
  sack: (i: number): Rect => [1024 + (i % 2) * 256 + 2, 962, 252, 252],
  crate: (i: number): Rect => [1536 + (i % 2) * 256 + 2, 962, 252, 252],
  menu: (i: number): Rect => [(i % 4) * 256 + 2, 1218, 252, 316],
  poster: (i: number): Rect => [1024 + (i % 3) * 192 + 2, 1218, 188, 316],
  calendar: [1602, 1218, 156, 316] as Rect,
  clock: [1762, 1218, 156, 156] as Rect,
  sticker: (i: number): Rect => [1760 + (i % 3) * 96 + 2, 1376 + Math.floor((i % 6) / 3) * 80 + 2, 92, 76],
  hours: [1922, 1218, 124, 156] as Rect,
  far: (i: number): Rect => [(i % 6) * 256 + 1, 1537, 254, 254],
  price: (i: number): Rect => [1536 + (i % 8) * 64 + 1, 1537, 62, 62],
  strip: [1538, 1605, 508, 26] as Rect,
  header: (i: number): Rect => [1536 + (i % 2) * 256 + 2, 1638, 252, 56],
  marble: [1538, 1702, 252, 88] as Rect,
  wood: [1794, 1702, 124, 88] as Rect,
  steel: [1922, 1702, 124, 88] as Rect,
  sw: (i: number): Rect => [i * 64 + 8, 1800, 48, 48],
  batten: [258, 1862, 380, 36] as Rect,
  switch: [258, 1906, 92, 76] as Rect,
  fanBlade: [358, 1906, 116, 140] as Rect,
  caddy: (i: number): Rect => [640 + (i % 3) * 128 + 2, 1862, 124, 90],
  aframe: [1026, 1794, 252, 252] as Rect,
  bin: [1282, 1794, 252, 252] as Rect,
  ext: [1538, 1794, 124, 252] as Rect,
  ac: [1666, 1794, 380, 124] as Rect,
  card: [1666, 1926, 188, 120] as Rect,
  /** cells added for the trades: a board of exchange rates, a 2 x 2 tile of herb drawers, four taped notices, four cloth prints */
  rates: [2, 1864, 252, 180] as Rect,
  drawer: [478, 1906, 158, 138] as Rect,
  notice: (i: number): Rect => [642 + (i % 4) * 95 + 1, 1957, 93, 87],
  cloth: (i: number): Rect => [1858 + (i % 2) * 94 + 1, 1927 + (Math.floor(i / 2) % 2) * 60, 92, 58],
};
/** swatches */
export const SW = { white: 0, red: 1, blue: 2, yellow: 3, green: 4, black: 5, chrome: 6, steel: 7, card: 8, glassGreen: 9, glassAmber: 10, water: 11, cola: 12, tea: 13, orange: 14, cap: 15 } as const;
export const SG_COUNTS = { label: 72, wrap: 20, carton: 4, sack: 2, menu: 4, poster: 3, sticker: 6, price: 8 };

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const turned = (m: Mesher, M: THREE.Matrix4, pts: ProfPt[], rect: Rect, seg: number, sub2 = 1) => { const f = m.vertexCount; lathe(m, pts, rect, { seg, sub: sub2 }); m.transform(f, M); };

// ---- products -----------------------------------------------------------------------------------

/** A printed box standing on M (front at +z): the label on the front, its ground colour round the rest. */
export function pbox(g: Mesher, M: THREE.Matrix4, w: number, h: number, d: number, label: Rect) {
  box(g, M, w, h, d, label, { front: label, top: sub(label, 0.1, 0.9, 0.9, 0.98) });
}
/** A tin or jar: the label once round. `lid`: a swatch for a separate lid. */
export function tin(g: Mesher, M: THREE.Matrix4, r: number, h: number, label: Rect, q: Q, lid?: number) {
  const seg = q === 0 ? 12 : 6;
  // the label's middle faces +z
  const R = M.clone().multiply(RT(0, 0, 0, 0, -Math.PI / 2, 0));
  if (lid === undefined) turned(g, R, [[0.0005, 0], [r, 0, 's'], [r, h - 0.004, 's'], [r - 0.003, h, 's'], [0.0005, h]], label, seg);
  else {
    turned(g, R, [[0.0005, 0], [r * 0.9, 0], [r, 0.012], [r, h * 0.8], [r * 0.8, h * 0.88, 's']], label, seg, q === 0 ? 2 : 1);
    turned(g, R, [[r * 0.84, h * 0.86, 's'], [r * 0.84, h, 's'], [0.0005, h + 0.002]], mid(SG.sw(lid)), seg);
  }
}
export function can(g: Mesher, M: THREE.Matrix4, w: number, q: Q) {
  const seg = q === 0 ? 12 : 6, R = M.clone().multiply(RT(0, 0, 0, 0, -Math.PI / 2, 0));
  turned(g, R, [[0.0005, 0], [0.026, 0, 's'], [0.033, 0.008], [0.033, 0.108], [0.027, 0.12, 's']], SG.wrap(w), seg);
  turned(g, R, [[0.027, 0.12, 's'], [0.027, 0.122, 's'], [0.0005, 0.12]], mid(SG.sw(SW.chrome)), seg);
}
/** kind 0: 500 ml PET, 1: 1.5 l PET, 2: glass sauce bottle */
export function bottle(g: Mesher, M: THREE.Matrix4, kind: number, w: number, liquid: number, q: Q) {
  const seg = q === 0 ? 12 : 6, R = M.clone().multiply(RT(0, 0, 0, 0, -Math.PI / 2, 0));
  const [r, h] = kind === 0 ? [0.032, 0.215] : kind === 1 ? [0.046, 0.32] : [0.029, 0.2];
  const body: ProfPt[] = kind === 2
    ? [[0.0005, 0], [r, 0, 's'], [r, h * 0.55], [r * 0.45, h * 0.8], [r * 0.42, h * 0.94, 's']]
    : [[0.0005, 0.004], [r * 0.8, 0], [r, 0.012], [r * 0.93, h * 0.3], [r, h * 0.36], [r, h * 0.66], [r * 0.42, h * 0.88], [r * 0.4, h * 0.93, 's']];
  turned(g, R, body, mid(SG.sw(liquid)), seg, q === 0 ? 3 : 1);
  // the label band and the cap
  const [l0, l1] = kind === 2 ? [0.1, 0.5] : [0.38, 0.64];
  turned(g, R, [[r + 0.0007, h * l0, 's'], [r + 0.0007, h * l1, 's']], SG.wrap(w), seg);
  turned(g, R, [[r * 0.44, h * 0.93, 's'], [r * 0.44, h, 's'], [0.0005, h]], mid(SG.sw(kind === 2 ? SW.red : SW.cap)), seg);
}
/** A pillow bag standing a little slumped. */
export function bag(g: Mesher, M: THREE.Matrix4, w: number, h: number, t: number, label: Rect, seed: number) {
  for (const side of [1, -1]) sheet(g, 4, 5, (u, v, out) => {
    const seal = Math.min(1, Math.min(v, 1 - v) / 0.1), bulge = Math.pow(Math.sin(Math.PI * u), 0.6) * Math.pow(seal, 0.7);
    out.set((u - 0.5) * w * (1 - 0.06 * bulge), v * h, side * ((t / 2) * bulge + 0.002 * Math.sin(u * 21 + seed) * (1 - seal * 0.6)));
  }, (_p, u, v) => [side > 0 ? u : 1 - u, v], side > 0 ? label : sub(label, 0.45, 0.02, 0.55, 0.08), M, side < 0);
}
/** A 25 kg sack lying flat: M at the middle of its underside, the print on top. */
export function sack(g: Mesher, M: THREE.Matrix4, i: number, seed: number, q: Q) {
  const w = 0.44, l = 0.68, t = 0.13, n = q === 0 ? 8 : 2, r = SG.sack(i);
  const P = (u: number, v: number, out: THREE.Vector3, top: boolean) => {
    const a = Math.sin(Math.PI * u), b = Math.sin(Math.PI * v), e = Math.pow(a, 0.35) * Math.pow(b, 0.35);
    out.set((u - 0.5) * w * (0.9 + 0.1 * b), top ? t * (0.25 + 0.75 * e) + 0.006 * Math.sin(u * 9 + seed) * e : t * 0.25 * (1 - e), (v - 0.5) * l * (0.92 + 0.08 * a));
  };
  sheet(g, n, n, (u, v, out) => P(u, 1 - v, out, true), (_p, u, v) => [u, v], r, M);
  sheet(g, 2, 2, (u, v, out) => P(u, v, out, false), (_p, u, v) => [0.05 + u * 0.02, 0.05 + v * 0.02], r, M);
}
/** A carton: the print on its four sides, flaps and tape on top. */
export function carton(g: Mesher, M: THREE.Matrix4, w: number, h: number, d: number, i: number, q: Q) {
  const r = SG.carton(i);
  if (q === 0) {
    box(g, M, w, h, d, sub(r, 0, 0, 1, 0.72), { top: sub(r, 0, 0.74, 1, 1) });
    // the flaps stand a hair proud at the ends
    for (const sx of [-1, 1]) box(g, M.clone().multiply(T(sx * (w / 2 - 0.004), h, 0)), 0.008, 0.002, d, sub(r, 0.02, 0.76, 0.06, 0.8), { noBottom: true });
  } else box(g, M, w, h, d, sub(r, 0, 0, 1, 0.72), { top: sub(r, 0, 0.74, 1, 1), noBottom: true });
}
/** A plastic bottle crate with bottles standing in it. */
export function crate(g: Mesher, M: THREE.Matrix4, col: number, liquid: number, wrapI: number, q: Q, full = true) {
  const w = 0.4, d = 0.3, h = 0.26, c = mid(SG.sw(col));
  if (q > 0) { box(g, M, w, h, d, SG.crate(col === SW.red ? 0 : 1), { top: sub(SG.crate(col === SW.red ? 0 : 1), 0.3, 0.4, 0.5, 0.6), noBottom: true }); return; }
  box(g, M, w, 0.02, d, c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, M.clone().multiply(T(sx * (w / 2 - 0.012), 0, sz * (d / 2 - 0.012))), 0.024, h, 0.024, c, { noBottom: true });
  for (const y of [0.055, 0.125, 0.215]) {
    const th = y > 0.2 ? 0.045 : 0.03;
    for (const sz of [-1, 1]) box(g, M.clone().multiply(T(0, y, sz * (d / 2 - 0.006))), w - 0.04, th, 0.012, c);
    for (const sx of [-1, 1]) box(g, M.clone().multiply(T(sx * (w / 2 - 0.006), y, 0)), 0.012, th, d - 0.04, c);
  }
  if (full) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) bottle(g, M.clone().multiply(T(-0.135 + i * 0.09, 0.02, -0.09 + j * 0.09)), 0, wrapI, liquid, 1);
}
/** A round moulded plastic stool. */
export function stool(g: Mesher, M: THREE.Matrix4, col: number, q: Q) {
  const c = mid(SG.sw(col)), seg = q === 0 ? 16 : 8;
  turned(g, M, [[0.165, 0, 's'], [0.17, 0.012], [0.15, 0.2], [0.135, 0.42], [0.145, 0.445], [0.14, 0.455, 's'], [0.06, 0.447], [0.0005, 0.45]], c, seg, q === 0 ? 2 : 1);
  if (q === 0) turned(g, M, [[0.128, 0.43, 's'], [0.143, 0.19], [0.162, 0.004, 's']], sub(SG.sw(col), 0.1, 0.1, 0.3, 0.3), seg, 1);
}
/** A round marble-topped coffee-shop table on a cast pedestal; returns the height of its top. */
export function table(g: Mesher, M: THREE.Matrix4, q: Q): number {
  const seg = q === 0 ? 24 : 10, r = 0.45, h = 0.74;
  turned(g, M, [[0.0005, h - 0.03], [r - 0.004, h - 0.03, 's'], [r, h - 0.026], [r, h - 0.004], [r - 0.004, h, 's'], [0.0005, h]], SG.marble, seg, 1);
  turned(g, M, [[0.0005, 0.03], [0.24, 0.0, 's'], [0.25, 0.012], [0.1, 0.05], [0.035, 0.1], [0.03, h - 0.06], [0.09, h - 0.03, 's']], mid(SG.sw(SW.black)), q === 0 ? 12 : 6, q === 0 ? 2 : 1);
  return h;
}
/** What stands on an eating-house table: tissue box, sauce bottles, a tin of chopsticks. */
export function caddy(g: Mesher, M: THREE.Matrix4, seed: number) {
  pbox(g, M.clone().multiply(RT(-0.06, 0, 0.02, 0, 0.3 + hash(seed), 0)), 0.12, 0.06, 0.2, SG.caddy(0));
  bottle(g, M.clone().multiply(T(0.07, 0, -0.04)), 2, 16, SW.cola, 0);
  bottle(g, M.clone().multiply(T(0.11, 0, 0.04)), 2, 17, SW.red, 0);
  tin(g, M.clone().multiply(T(0.02, 0, -0.11)), 0.04, 0.12, SG.caddy(1), 0);
  for (let k = 0; k < 7; k++) line(g, [V(0.02 + (hash(seed + k) - 0.5) * 0.04, 0.02, -0.11 + (hash(seed + k * 3) - 0.5) * 0.04), V(0.02 + (hash(seed + k) - 0.5) * 0.09, 0.24, -0.11 + (hash(seed + k * 3) - 0.5) * 0.09)], 0.003, SG.wood, 4, M);
}
/** A-frame menu board: M at the middle of its footprint, one face at +z. */
export function aframe(g: Mesher, M: THREE.Matrix4, q: Q, art: Rect = SG.aframe) {
  const h = 0.95, w = 0.55, lean = 0.2;
  for (const s of [1, -1]) {
    const F = M.clone().multiply(RT(0, 0, s * 0.2, s > 0 ? -lean : lean, s > 0 ? 0 : Math.PI, 0));
    box(g, F.clone().multiply(T(0, 0.04, 0)), w, h - 0.04, 0.02, mid(SG.sw(SW.black)), { front: art });
    if (q === 0) for (const sx of [-1, 1]) box(g, F.clone().multiply(T(sx * (w / 2 + 0.012), 0, 0)), 0.024, h, 0.03, SG.wood, { noBottom: true });
  }
}
/** A pedal bin. */
export function bin(g: Mesher, M: THREE.Matrix4, q: Q) {
  turned(g, M, [[0.0005, 0], [0.15, 0, 's'], [0.17, 0.5, 's'], [0.175, 0.52], [0.12, 0.57], [0.0005, 0.58]], SG.bin, q === 0 ? 14 : 7, q === 0 ? 2 : 1);
}
/** Wall things: all face +z of M (the wall's frame), origin at their centre. */
export function wallCard(g: Mesher, M: THREE.Matrix4, w: number, h: number, rect: Rect, t = 0.004) {
  box(g, M.clone().multiply(T(0, -h / 2, t / 2)), w, h, t, mid(rect, 0.05), { front: rect });
}
export function acUnit(g: Mesher, M: THREE.Matrix4, q: Q) {
  if (q === 0) rbox(g, 0.9, 0.29, 0.21, 0.03, mid(SG.sw(SW.white)), M.clone().multiply(T(0, 0, 0.105)), { seg: 2 });
  else box(g, M.clone().multiply(T(0, -0.145, 0.105)), 0.9, 0.29, 0.21, mid(SG.sw(SW.white)));
  face(g, M, -0.44, -0.135, 0.44, 0.135, 0.2115, SG.ac);
}
export function extinguisher(g: Mesher, M: THREE.Matrix4, q: Q) {
  turned(g, M.clone().multiply(RT(0, 0, 0.07, 0, -Math.PI / 2, 0)), [[0.0005, 0], [0.06, 0, 's'], [0.062, 0.01], [0.062, 0.33], [0.03, 0.39], [0.02, 0.41, 's'], [0.02, 0.44, 's'], [0.0005, 0.44]], SG.ext, q === 0 ? 12 : 6, q === 0 ? 2 : 1);
}

// ---- packing a shelf ----------------------------------------------------------------------------

type Mix = 'grocer' | 'tins' | 'drinks' | 'herbs' | 'jars' | 'boxes';
/**
 * Packs one shelf with facings: runs of the same product side by side, each run one or two deep
 * and stacked if the shelf is tall enough, small gaps between runs, the odd gap where one has
 * sold. Everything stands on the shelf and stays inside it. Returns the number of items.
 */
export function fillShelf(g: Mesher, s: ShelfSlot, mix: Mix, rnd: () => number, q: Q): number {
  let x = 0.01, n = 0;
  const ri = (k: number) => Math.floor(rnd() * k) % k;
  while (x < s.w - 0.06) {
    const kinds: Record<Mix, number[]> = { grocer: [0, 0, 1, 2, 3, 3, 4], tins: [1, 1, 5, 2], drinks: [3, 3, 6, 4], herbs: [0, 5, 5, 7], jars: [5, 7, 7], boxes: [0, 0, 7] };
    const kind = kinds[mix][ri(kinds[mix].length)];
    // kind: 0 box, 1 tin, 2 bag, 3 bottle 500, 4 bottle 1.5, 5 jar, 6 can, 7 medicine box, 8 sauce
    let w = 0.1, h = 0.15, d = 0.07, stack = 1;
    const des = kind === 0 ? ri(24) : kind === 1 ? 24 + ri(12) : kind === 2 ? 48 + ri(12) : kind === 5 ? 36 + ri(12) : kind === 7 ? 60 + ri(12) : ri(8);
    if (kind === 0) { w = 0.09 + rnd() * 0.09; h = Math.min(s.clear, 0.12 + rnd() * 0.14); d = 0.05 + rnd() * 0.05; }
    else if (kind === 1) { w = 0.075 + ri(3) * 0.012; h = 0.09 + ri(3) * 0.025; d = w; stack = h * 2 < s.clear && rnd() < 0.6 ? 2 : 1; }
    else if (kind === 2) { w = 0.15; h = Math.min(s.clear, 0.2); d = 0.05; }
    else if (kind === 3) { w = 0.066; h = 0.215; d = w; }
    else if (kind === 4) { w = 0.094; h = 0.32; d = w; }
    else if (kind === 5) { w = 0.09; h = 0.13; d = w; }
    else if (kind === 6) { w = 0.068; h = 0.122; d = w; stack = 0.25 < s.clear && rnd() < 0.5 ? 2 : 1; }
    else if (kind === 7) { w = 0.07 + rnd() * 0.05; h = 0.1 + rnd() * 0.06; d = 0.04; stack = h * 2 < s.clear && rnd() < 0.5 ? 2 : 1; }
    if (h > s.clear) { if (kind === 0 || kind === 7 || kind === 2) h = s.clear - 0.005; else { x += 0.004; continue; } }
    const face2 = Math.min(1 + ri(kind === 0 || kind === 2 ? 3 : 5), Math.floor((s.w - x) / (w + 0.004)));
    if (face2 < 1) { x += 0.03; continue; }
    const rows = Math.max(1, Math.min(q === 0 ? 2 : 1, Math.floor(s.d / (d + 0.01))));
    const liquid = [11, 12, 13, 14, 12, 13, 11, 14][des % 8], wr = kind === 3 || kind === 4 ? 8 + (des % 8) : des % 8;
    for (let f = 0; f < face2; f++) {
      const gone = rnd() < 0.05;
      for (let r = 0; r < rows; r++) for (let k = 0; k < stack; k++) {
        if (gone && r === rows - 1) continue;
        const jx = (rnd() - 0.5) * 0.006, ry = (rnd() - 0.5) * (kind === 0 || kind === 7 ? 0.08 : 0.5);
        const M = s.M.clone().multiply(RT(x + w / 2 + jx, k * h, s.d - d / 2 - 0.012 - (rows - 1 - r) * (d + 0.008), 0, ry, 0));
        if (kind === 0 || kind === 7) pbox(g, M, w, h, d, SG.label(des));
        else if (kind === 1) tin(g, M, w / 2, h, SG.label(des), q);
        else if (kind === 2) bag(g, M.clone().multiply(RT(0, 0, 0, -0.12, 0, 0)), w, h, 0.045, SG.label(des), des + f);
        else if (kind === 3 || kind === 4) bottle(g, M, kind - 3, wr, liquid, q);
        else if (kind === 5) tin(g, M, w / 2, h, SG.label(des), q, des % 2 ? SW.red : SW.yellow);
        else if (kind === 6) can(g, M, wr, q);
        n++;
      }
      x += w + 0.004;
    }
    x += 0.004 + rnd() * 0.012;
  }
  return n;
}
/** The far version of a stocked shelf: one picture standing at its front edge. */
export function shelfPanel(g: Mesher, s: ShelfSlot, pic: number, rnd: () => number) {
  const h = Math.min(s.clear, 0.24), r = SG.far(pic), u = rnd() * 0.3, v = Math.floor(rnd() * 3) / 3;
  const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(s.M);
  g.quad(P(0, 0, s.d - 0.02), P(s.w, 0, s.d - 0.02), P(s.w, h, s.d - 0.02), P(0, h, s.d - 0.02), sub(r, u, v, Math.min(1, u + s.w / 1.4), v + 1 / 3));
  g.quad(P(0, h, s.d - 0.02), P(s.w, h, s.d - 0.02), P(s.w, h, 0), P(0, h, 0), sub(r, u, v + 0.3, u + 0.5, v + 0.33));
}

// ---- floor plan -----------------------------------------------------------------------------------

/** Rectangles taken on the floor (x0, z0, x1, z1), so that nothing overlaps and nothing leaves the unit. */
export class Plan {
  taken: [number, number, number, number, string][] = [];
  refused = 0;
  constructor(public bounds: [number, number, number, number]) {}
  take(cx: number, cz: number, w: number, d: number, what: string, margin = 0.02): boolean {
    const r: [number, number, number, number] = [cx - w / 2 - margin, cz - d / 2 - margin, cx + w / 2 + margin, cz + d / 2 + margin];
    const b = this.bounds;
    if (r[0] < b[0] || r[1] < b[1] || r[2] > b[2] || r[3] > b[3] || this.taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) { this.refused++; return false; }
    this.taken.push([...r, what]);
    return true;
  }
}

/** places for people, for the crowd system: staff behind a counter, a shopper looking at stock, a place in a queue, a seat */
export type SlotKind = 'staff' | 'browse' | 'queue' | 'seat';
export interface Slot { kind: SlotKind; x: number; z: number; ry: number }
export interface StockResult { items: Item[]; plan: Plan; count: Record<string, number>; slots: Slot[] }

// ---- the three shops ------------------------------------------------------------------------------

/**
 * Stocks the unit. `K` is a mesher on the kiosk fittings atlas (`kfit`); kiosk stock is returned as
 * items for the caller to build (kioskGoods.addItem). At q > 0 shelves and boards carry pictures.
 */
export function stockShop(ms: Meshers, K: Mesher, sp: ShopfrontSpec, q: Q): StockResult {
  const rf = roomFrame(sp), rnd = rng(Math.floor(sp.seed * 9973) + 17), g = ms.G;
  // the spill leaves 0.85 m of the five-foot way to walk in
  const spill = sp.state === 'open' ? Math.max(0, Math.min(1.0, sp.walk - SHUT.boxZ - SHUT.boxD - 0.85)) : 0;
  // floor the stock may use: the room, and the strip of five-foot way in front that leaves 1.2 m to walk
  const plan = new Plan([rf.x0, -rf.depth, rf.x1, Math.max(0, SHUT.boxZ + SHUT.boxD + spill)]);
  // the doorway stays clear: a strip through the opening
  const doorW = Math.min(1.3, sp.w * 0.36), doorX = sp.type === 'eating' || sp.type === 'restaurant' || sp.type === 'changer' ? 0 : (hash(sp.seed * 5.3) - 0.5) * sp.w * 0.25;
  plan.taken.push([doorX - doorW / 2, -1.2, doorX + doorW / 2, 2, 'way in']);
  const items: Item[] = [], count: Record<string, number> = {};
  const bump = (k: string, n = 1) => { count[k] = (count[k] ?? 0) + n; };
  let sd = sp.seed;
  const add = (f: Item['f'], d: number, M: THREE.Matrix4, extra: Partial<Item> = {}) => { items.push({ f, d, M, panel: 'none', seed: (sd += 1.618), ...extra }); bump(f, f === 'card' ? extra.n ?? 1 : 1); };
  const closed = sp.state === 'closed';
  const slots: Slot[] = [];
  const ctx: Ctx = { ms, K, g, sp, q, rf, rnd, plan, spill, zOut: SHUT.boxZ + SHUT.boxD, doorX, doorW, closed, bump, add, slot: (kind, x, z, ry) => { if (sp.state === 'open') slots.push({ kind, x, z, ry }); } };
  const fl = T(0, rf.floor, 0);
  const wallH = 2.1;

  // things on the walls that every shop has
  if (q < 2) {
    acUnit(g, rf.back.clone().multiply(T(rf.x0 + 0.75, rf.ceil - 0.3, 0)), q);
    extinguisher(g, rf.right.clone().multiply(T(-0.55, 0.9, 0)), q);
    if (q === 0) {
      wallCard(g, rf.right.clone().multiply(T(-0.2, 1.75, 0)), 0.2, 0.26, SG.hours);
      for (let i = 0; i < 3; i++) wallCard(g, rf.right.clone().multiply(T(-0.13 - (i % 2) * 0.012, 1.4 - i * 0.11, 0)), 0.1, 0.083, SG.sticker(Math.floor(rnd() * 6)), 0.001);
    }
  }

  if (sp.type === 'medicine') medicine(ctx);
  else if (sp.type === 'tailor') tailor(ctx);
  else if (sp.type === 'changer') changer(ctx);
  else if (sp.type === 'restaurant') restaurant(ctx);
  else if (sp.type === 'provision') {
    // steel shelving down the left wall and across the back; counter and shelves on the right; chiller by the door
    const bays = (M: THREE.Matrix4, from: number, to: number, D: number, mix: Mix[], what: string, wall: 'L' | 'R' | 'B') => {
      const n = Math.max(1, Math.round((to - from) / 1.05)), W = (to - from) / n;
      for (let i = 0; i < n; i++) {
        const c = from + W * (i + 0.5);
        const ok = wall === 'L' ? plan.take(rf.x0 + D / 2, -c, D, W, what, 0) : wall === 'R' ? plan.take(rf.x1 - D / 2, c, D, W, what, 0) : plan.take(c, -rf.depth + D / 2, W, D, what, 0);
        if (!ok) continue;
        const slots = shelving(ms, M.clone().multiply(T(c, rf.floor, 0)), W, wallH, D, 6, q, SG.strip);
        slots.forEach((s, k) => { if (q === 0) bump('shelf item', fillShelf(g, s, mix[(k + i) % mix.length], rnd, q)); else shelfPanel(g, s, 4 + ((k + i) % 2), rnd); });
        // cartons of reserve stock on top
        if (q < 2) for (let k = 0; k < 2; k++) if (rnd() < 0.8) carton(g, M.clone().multiply(RT(c + (k - 0.5) * W * 0.5, rf.floor + wallH - 0.3 + 0.32, D / 2, 0, (rnd() - 0.5) * 0.2, 0)), 0.36 + rnd() * 0.08, 0.22 + rnd() * 0.1, 0.3, Math.floor(rnd() * 4), q);
      }
    };
    bays(rf.left, 0.45, rf.depth - 0.02, 0.38, ['grocer', 'tins', 'drinks', 'grocer', 'boxes', 'tins'], 'shelving L', 'L');
    const doorX0 = rf.x1 - 1.35;
    bays(rf.back, rf.x0 + 0.4, doorX0, 0.38, ['drinks', 'grocer', 'tins', 'boxes', 'grocer', 'jars'], 'shelving back', 'B');
    // the chiller, just inside the opening on the right, facing the street
    const fx = rf.x1 - FRIDGE.w / 2 - 0.04, fz = -0.14 - FRIDGE.d / 2;
    if (plan.take(fx, fz, FRIDGE.w, FRIDGE.d, 'chiller', 0)) {
      const slots = fridge(ms, T(fx, rf.floor, fz), q, SG.header(0));
      slots.forEach((s, k) => {
        if (q > 0) { shelfPanel(g, s, 3, rnd); return; }
        let x = 0.006;
        while (x < s.w - 0.07) {
          const kind = k < 2 ? 4 : k < 4 ? 3 : 6, w = kind === 4 ? 0.094 : 0.068, des = Math.floor(rnd() * 8), run = 1 + Math.floor(rnd() * 3);
          for (let f = 0; f < run && x < s.w - w; f++, x += w + 0.003) for (let r = 0; r < 3; r++) {
            const M = s.M.clone().multiply(RT(x + w / 2, 0, s.d - 0.05 - r * (w + 0.006), 0, (rnd() - 0.5) * 0.6, 0));
            if (kind === 6) can(g, M, des, r ? 1 : 0); else bottle(g, M, kind === 4 ? 1 : 0, 8 + des, [11, 12, 13, 14][des % 4], r ? 1 : 0);
            bump('chiller item');
          }
        }
      });
    }
    // the counter along the right wall, with the shelves of medicine and tins behind it
    const c0 = Math.max(1.0, FRIDGE.d + 0.5), c1 = Math.min(rf.depth - 1.0, c0 + 1.8);
    if (c1 - c0 > 0.9 && plan.take(rf.x1 - 0.75, -(c0 + c1) / 2, 0.55, c1 - c0, 'counter', 0)) {
      const C = glassCounter(ms, RT(rf.x1 - 0.75, rf.floor, -(c0 + c1) / 2, 0, -Math.PI / 2, 0), c1 - c0, q);
      if (q === 0) { bump('counter item', fillShelf(g, C.inside, 'herbs', rnd, q)); bump('counter item', fillShelf(g, { ...C.top, d: 0.2, w: C.top.w * 0.55 }, 'jars', rnd, q)); }
      else shelfPanel(g, C.inside, 5, rnd);
      plan.take(rf.x1 - 0.21, -(c0 + c1) / 2, 0.4, c1 - c0, 'behind the counter', 0);
      ctx.slot('staff', rf.x1 - 0.26, -(c0 + c1) / 2 + 0.25, -Math.PI / 2);
      ctx.slot('browse', rf.x1 - 1.5, -(c0 + c1) / 2, Math.PI / 2);
      if (q < 2) stool(g, T(rf.x1 - 0.24, rf.floor, -(c0 + c1) / 2 - 0.2), SW.red, q);
      // shallow shelves on the wall behind
      for (let k = 0; k < 4; k++) {
        const y = 1.15 + k * 0.32, W = c1 - c0, M = rf.right.clone().multiply(T(-(c0 + c1) / 2, y, 0));
        box(ms.F, M.clone().multiply(T(0, -0.02, 0.09)), W, 0.02, 0.18, sub([1348, 1644, 340, 100], 0.15, 0.5, 1, 1));
        const s: ShelfSlot = { M: M.clone().multiply(T(-W / 2 + 0.01, 0, 0.005)), w: W - 0.02, d: 0.17, clear: 0.28 };
        if (q === 0) bump('shelf item', fillShelf(g, s, k % 2 ? 'herbs' : 'tins', rnd, q)); else shelfPanel(g, s, 5, rnd);
      }
    }
    if (q < 2) { wallCard(g, rf.right.clone().multiply(T(-(c0 + c1) / 2 + 0.2, 2.75, 0)), 0.3, 0.3, SG.clock, 0.03); wallCard(g, rf.right.clone().multiply(T(-(c0 + c1) / 2 - 0.5, 2.8, 0)), 0.3, 0.6, SG.calendar); }
    // floor stock inside: stacks of cartons and sacks between the shelving and the way in
    const stackCartons = (cx: number, cz: number, n: number, ry: number): boolean => {
      const w = 0.4 + rnd() * 0.06, d = 0.3 + rnd() * 0.04;
      if (!plan.take(cx, cz, Math.abs(Math.cos(ry)) * w + Math.abs(Math.sin(ry)) * d, Math.abs(Math.sin(ry)) * w + Math.abs(Math.cos(ry)) * d, 'cartons')) return false;
      let y = cz > 0 ? 0 : rf.floor;
      const des = Math.floor(rnd() * 4);
      for (let k = 0; k < n; k++) { const h = 0.24 + rnd() * 0.06; carton(g, RT(cx + (rnd() - 0.5) * 0.02, y, cz + (rnd() - 0.5) * 0.02, 0, ry + (rnd() - 0.5) * 0.12, 0), w, h, d, rnd() < 0.7 ? des : Math.floor(rnd() * 4), q); y += h; bump('carton'); }
      return true;
    };
    const stackCrates = (cx: number, cz: number, n: number): boolean => {
      if (!plan.take(cx, cz, 0.4, 0.3, 'crates')) return false;
      const col = rnd() < 0.5 ? SW.red : rnd() < 0.5 ? SW.blue : SW.yellow, liq = [11, 12, 13, 14][Math.floor(rnd() * 4)], wr = 8 + Math.floor(rnd() * 8);
      for (let k = 0; k < n; k++) { crate(g, T(cx, (cz > 0 ? 0 : rf.floor) + k * 0.27, cz), col, liq, wr, q, k === n - 1 || q === 0); bump('crate'); }
      return true;
    };
    const stackSacks = (cx: number, cz: number, n: number): boolean => {
      if (!plan.take(cx, cz, 0.46, 0.7, 'sacks')) return false;
      for (let k = 0; k < n; k++) { sack(g, RT(cx + (rnd() - 0.5) * 0.03, (cz > 0 ? 0 : rf.floor) + k * 0.115, cz + (rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.2, 0), Math.floor(rnd() * 2), sp.seed + k, q); bump('sack'); }
      return true;
    };
    if (q < 2) {
      stackCartons(rf.x0 + 0.38 + 0.3, -0.95, 3, 0.1);
      stackSacks(rf.x0 + 0.38 + 0.3, -1.75, 4);
      stackCrates(rf.x0 + 0.38 + 0.28, -2.5, 3);
      // the spill on the five-foot way: crates, cartons of drinks, sacks, each side of the way in
      if (spill > 0.3) {
        const z = SHUT.boxZ + SHUT.boxD + 0.02;
        let x = -sp.w / 2 + 0.28;
        for (let i = 0; i < 6 && x < doorX - doorW / 2 - 0.2; i++, x += 0.47) (i % 3 === 2 ? stackCartons(x, z + 0.2, 2 + Math.floor(rnd() * 3), 0) : stackCrates(x, z + 0.17, 2 + Math.floor(rnd() * 3)));
        x = sp.w / 2 - 0.3;
        for (let i = 0; i < 6 && x > doorX + doorW / 2 + 0.25; i++, x -= 0.5) (i === 0 ? stackSacks(x, z + 0.36, 3 + Math.floor(rnd() * 2)) : i % 2 ? stackCartons(x, z + 0.2, 2 + Math.floor(rnd() * 3), 0) : stackCrates(x, z + 0.17, 2 + Math.floor(rnd() * 2)));
        // second row where the way is deep enough
        if (spill > 0.75) { x = -sp.w / 2 + 0.3; for (let i = 0; i < 3 && x < doorX - doorW / 2 - 0.2; i++, x += 0.5) stackCrates(x, z + 0.55, 1 + Math.floor(rnd() * 2)); }
      }
      // bags of snacks on clip strips hanging from the head of the opening
      if (!closed && q === 0) {
        const z = -0.06, n = Math.floor((sp.w - 0.5) / 0.42);
        for (let i = 0; i < n; i++) {
          const x = -sp.w / 2 + 0.3 + i * ((sp.w - 0.6) / Math.max(1, n - 1));
          if (Math.abs(x - doorX) < doorW / 2) continue;
          const des = 48 + Math.floor(rnd() * 12);
          line(g, [V(x, sp.h, z), V(x, sp.h - 0.95, z)], 0.0025, SG.sw(SW.white), 3);
          for (let k = 0; k < 5; k++) { bag(g, RT(x, sp.h - 0.3 - k * 0.165, z + 0.012, 0.1, (rnd() - 0.5) * 0.3, Math.PI + (rnd() - 0.5) * 0.1), 0.13, 0.17, 0.035, SG.label(des), k + i); bump('hanging bag'); }
        }
      }
      if (plan.take(doorX + doorW / 2 + 0.25, -0.5, 0.36, 0.36, 'bin')) bin(g, T(doorX + doorW / 2 + 0.25, rf.floor, -0.5), q);
    }
    ctx.slot('browse', rf.x0 + 1.15, -1.35, -Math.PI / 2);
    ctx.slot('browse', doorX, Math.max(0.75, SHUT.boxZ + SHUT.boxD + spill + 0.35), Math.PI);
  } else if (sp.type === 'eating') {
    // drinks counter front left, tables and stools, the chiller at the back, menus on the walls
    const cw = Math.min(1.9, rf.depth - 1.2), cx = rf.x0 + 0.34;
    if (plan.take(cx, -0.3 - cw / 2, 0.62, cw, 'drinks counter', 0)) {
      const M = RT(cx, rf.floor, -0.3 - cw / 2, 0, Math.PI / 2, 0);
      box(ms.F, M, cw, 0.9, 0.6, [1872, 1908, 176, 140], { noBottom: true });
      if (q < 2) {
        // on it: stacked cups, a kettle, tins of milk, jars; the menu boards above, lit
        const top: ShelfSlot = { M: M.clone().multiply(T(-cw / 2 + 0.03, 0.9, -0.27)), w: cw - 0.06, d: 0.5, clear: 0.4 };
        if (q === 0) bump('counter item', fillShelf(g, { ...top, d: 0.22 }, 'tins', rnd, q) + fillShelf(g, { ...top, M: top.M.clone().multiply(T(0, 0, 0.26)), d: 0.22, w: top.w * 0.5 }, 'jars', rnd, q));
        const n = Math.max(1, Math.floor(cw / 0.62));
        for (let i = 0; i < n; i++) {
          const W = rf.left.clone().multiply(T(0.3 + cw / 2 + (i - (n - 1) / 2) * 0.62, 2.55, 0));
          wallCard(g, W, 0.56, 0.7, SG.menu(i), 0.05);
          face(ms.L, W, -0.3, -0.37, 0.3, 0.37, 0.03, [0, 0, 8, 8]);
        }
      }
    }
    ctx.slot('staff', cx + 0.75, -0.3 - cw / 2, -Math.PI / 2);
    ctx.slot('queue', cx + 1.3, -0.3 - cw * 0.3, -Math.PI / 2);
    const tables: [number, number][] = [];
    const tx0 = rf.x0 + 1.75, nx = Math.max(1, Math.floor((rf.x1 - 0.7 - tx0) / 1.55) + 1);
    for (let j = 0; j < 2; j++) for (let i = 0; i < nx; i++) {
      const x = tx0 + i * ((rf.x1 - 0.75 - tx0) / Math.max(1, nx - 1 || 1)), z = -0.95 - j * 1.5;
      if (z < -rf.depth + 0.7) continue;
      if (plan.take(x, z, 0.9, 0.9, 'table', 0.25)) tables.push([x, z]);
    }
    // one or two tables out on the five-foot way
    if (spill > 0.85) for (const x of [-sp.w / 2 + 0.75, sp.w / 2 - 0.75]) if (Math.abs(x - doorX) > doorW / 2 + 0.5 && plan.take(x, SHUT.boxZ + SHUT.boxD + 0.5, 0.9, 0.9, 'table out', 0)) tables.push([x, SHUT.boxZ + SHUT.boxD + 0.5]);
    plan.taken = plan.taken.filter((t) => t[4] !== 'way in');
    tables.forEach(([x, z], i) => {
      const y = z > 0 ? 0 : rf.floor;
      const h = table(g, T(x, y, z), q);
      bump('table');
      if (q === 0) caddy(g, T(x, y + h, z), sp.seed + i);
      const ns = z > 0 ? 3 : 4, a0 = rnd() * 6;
      for (let k = 0; k < ns; k++) {
        const a = a0 + (k / 4) * Math.PI * 2, r = 0.62 + rnd() * 0.1;
        let px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        px = Math.max(rf.x0 + 0.2, Math.min(rf.x1 - 0.2, px));
        if (z > 0) pz = Math.max(0.6, pz); else pz = Math.min(-0.25, Math.max(-rf.depth + 0.2, pz));
        if (q < 2) { stool(g, T(px, pz > 0 ? 0 : rf.floor, pz), [SW.red, SW.blue, SW.red, SW.green][(i + k) % 4], q); bump('stool'); }
        ctx.slot('seat', px, pz, Math.atan2(x - px, z - pz));
      }
    });
    // crates of empties and cartons by the drinks counter
    if (q < 2) { let k = 0; for (const [cx, cz] of [[rf.x0 + 0.26, -0.3 - cw - 0.25], [rf.x0 + 0.26, -0.3 - cw - 0.6], [rf.x0 + 0.72, -rf.depth + 0.25]] as const) if (plan.take(cx, cz, 0.4, 0.3, 'crates')) for (let j = 0; j < 2 + (k++ % 2); j++) { crate(g, T(cx, rf.floor + j * 0.27, cz), j % 2 ? SW.blue : SW.red, 11 + (k % 4), 8 + k, q, q === 0); bump('crate'); } }
    // the chiller at the back, a stack of spare stools, the bin, the board outside
    const fx = rf.x0 + 0.45 + FRIDGE.w / 2;
    if (plan.take(fx, -rf.depth + FRIDGE.d / 2 + 0.03, FRIDGE.w, FRIDGE.d, 'chiller', 0)) {
      const slots = fridge(ms, T(fx, rf.floor, -rf.depth + FRIDGE.d / 2 + 0.03), q, SG.header(1));
      slots.forEach((s) => { if (q === 0) bump('chiller item', fillShelf(g, s, 'drinks', rnd, 1)); else shelfPanel(g, s, 3, rnd); });
    }
    if (q < 2) {
      for (let i = 0; i < 3; i++) wallCard(g, rf.back.clone().multiply(T(rf.x0 + 1.6 + i * 0.6, 2.2 + (i % 2) * 0.1, 0)), 0.42, 0.7, SG.poster(i));
      wallCard(g, rf.right.clone().multiply(T(-1.4, 2.6, 0)), 0.3, 0.3, SG.clock, 0.03);
      wallCard(g, rf.right.clone().multiply(T(-2.0, 2.3, 0)), 0.3, 0.6, SG.calendar);
      for (let k = 0; k < 5; k++) stool(g, T(rf.x1 - 0.25, rf.floor + k * 0.09, -rf.depth + 0.3), SW.blue, 1);
      if (plan.take(rf.x1 - 0.25, -0.45, 0.36, 0.36, 'bin')) bin(g, T(rf.x1 - 0.25, rf.floor, -0.45), q);
      if (spill > 0.3 && plan.take(sp.w / 2 - 0.4, SHUT.boxZ + SHUT.boxD + 0.3, 0.6, 0.5, 'board')) aframe(g, RT(sp.w / 2 - 0.4, 0, SHUT.boxZ + SHUT.boxD + 0.3, 0, -0.2, 0), q);
    }
  } else {
    // ---- souvenir: boards of keyring cards and magnets, shirts, shelves of sweets, racks out front ----
    const R = KFIT_RECTS;
    // left wall: pegboards of bagged keyring cards, as deep as the room
    // where the way in front is too shallow for racks they stand just inside, and the wall fittings start behind them
    const outside = spill >= 0.62;
    const b0 = outside || sp.state === 'closed' ? 0.45 : 1.12;
    const nb = Math.max(1, Math.floor((rf.depth - b0 - 0.05) / 1.3));
    for (let b = 0; b < nb; b++) {
      const M = rf.left.clone().multiply(T(b0 + 0.64 + b * 1.3, 0, 0));
      if (q < 2) board(K, M.clone().multiply(T(0, 0.72, 0.008)), 1.28, 1.64, 0.012, R.peg1);
      if (q > 0) { if (q === 1) face(g, M, -0.62, 0.76, 0.62, 2.32, 0.03, SG.far(0)); else face(g, M, -0.64, 0.72, 0.64, 2.36, 0.02, SG.far(0)); continue; }
      for (let r = 0; r < 9; r++) {
        let run = 0, design = 0;
        for (let c = 0; c < 13; c++) {
          if (run-- <= 0) { run = 1 + Math.floor(rnd() * 3); design = Math.floor(rnd() * NC.card); }
          const n = rnd() < 0.06 ? 0 : 1 + Math.floor(rnd() * 5);
          add('card', design, M.clone().multiply(T((c - 6) * 0.094 + (rnd() - 0.5) * 0.006, 2.3 - r * 0.172, 0.026)), { n, d2: (design * 5 + Math.floor(rnd() * 6)) % NC.charm });
        }
      }
    }
    // cupboards under the boards
    for (let b = 0; b < nb; b++) if (plan.take(rf.x0 + 0.2, -(b0 + 0.64 + b * 1.3), 0.4, 1.28, 'cupboard', 0)) {
      const M = rf.left.clone().multiply(T(b0 + 0.64 + b * 1.3, rf.floor, 0.2));
      box(K, M, 1.28, 0.6, 0.4, [606, 0, 418, 56], { top: [606, 60, 418, 56], noBottom: true });
      if (q === 0) for (let i = 0; i < 8; i++) { const n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) add('box', Math.floor(rnd() * NC.box), M.clone().multiply(RT(-0.55 + i * 0.152, 0.6 + k * 0.05, 0.08, 0, (rnd() - 0.5) * 0.2, 0))); }
      else if (q === 1) flat(g, M, -0.6, -0.1, 0.6, 0.18, 0.66, sub(SG.far(2), 0, 0, 1, 0.3));
    }
    // right wall: a magnet board, then shirts on two rails
    {
      const M = rf.right.clone().multiply(T(-b0 - 0.4, 0, 0));
      if (q < 2) board(K, M.clone().multiply(T(0, 1.22, 0.008)), 0.78, 1.12, 0.012, R.peg2);
      if (q > 0) face(g, M, -0.38, 1.24, 0.38, 2.32, 0.025, SG.far(1));
      else {
        let md = Math.floor(rnd() * 40);
        for (let r = 0; r < 10; r++) for (let c = 0; c < 7; c++) { if (rnd() < 0.07) continue; add('magnet', md++ % NC.magnet, M.clone().multiply(RT((c - 3) * 0.104 + (rnd() - 0.5) * 0.012, 2.27 - r * 0.107 + (rnd() - 0.5) * 0.012, 0.026, 0, 0, (rnd() - 0.5) * 0.3)), { s: 0.92 + rnd() * 0.16 }); }
      }
      const t0 = b0 + 1.0, nt = Math.max(2, Math.floor((rf.depth - t0 - 0.2) / 0.372));
      const TM = rf.right.clone().multiply(T(-t0 - (nt * 0.372) / 2, 0, 0));
      for (let r = 0; r < 2; r++) {
        if (q === 0) { line(K, [V(-nt * 0.19, 2.326 - r * 0.73, 0.04), V(nt * 0.19, 2.326 - r * 0.73, 0.04)], 0.008, R.grid, 6, TM); for (const x of [-nt * 0.18, 0, nt * 0.18]) line(K, [V(x, 2.326 - r * 0.73, 0), V(x, 2.326 - r * 0.73, 0.04)], 0.005, R.grid, 4, TM); }
        if (q > 0) { face(g, TM, -nt * 0.19, 2.33 - r * 0.73 - 0.62, nt * 0.19, 2.33 - r * 0.73, 0.04, sub(SG.far(3), 0, r * 0.5, Math.min(1, nt / 6), r * 0.5 + 0.5)); continue; }
        for (let i = 0; i < nt; i++) add('tee', Math.floor(rnd() * NC.tee), TM.clone().multiply(RT((i - (nt - 1) / 2) * 0.372 + (rnd() - 0.5) * 0.03, 2.33 - r * 0.73, 0.04 + (i % 2) * 0.022 + r * 0.006, 0, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.07)));
      }
    }
    // back wall: shelving with boxed sweets, snack bags and plush
    {
      const doorX0 = rf.x1 - 1.35, from = rf.x0 + 0.45, n = Math.max(1, Math.round((doorX0 - from) / 1.05)), W = (doorX0 - from) / n;
      for (let i = 0; i < n; i++) {
        const c = from + W * (i + 0.5);
        if (!plan.take(c, -rf.depth + 0.19, W, 0.38, 'shelving back', 0)) continue;
        const slots = shelving(ms, rf.back.clone().multiply(T(c, rf.floor, 0)), W, wallH, 0.38, 6, q, SG.strip);
        slots.forEach((s, k) => {
          if (q > 0) { shelfPanel(g, s, 2, rnd); return; }
          const kind = (k + i) % 3;
          if (kind === 0) { for (let x = 0.08; x < s.w - 0.07; x += 0.145) { const d = Math.floor(rnd() * NC.box), nn = 1 + Math.floor(rnd() * 4); for (let j = 0; j < nn; j++) add('box', d, s.M.clone().multiply(RT(x, j * 0.05, s.d - 0.09, 0, (rnd() - 0.5) * 0.14, 0))); } }
          else if (kind === 1) { for (let x = 0.08; x < s.w - 0.07; x += 0.135) { const d = Math.floor(rnd() * NC.snack); for (let j = 0; j < 2; j++) if (rnd() > 0.08) add('snack', d, s.M.clone().multiply(RT(x, 0.004, s.d - 0.05 - j * 0.07, -0.12 - rnd() * 0.1, (rnd() - 0.5) * 0.3, 0))); } }
          else for (let x = 0.09; x < s.w - 0.08; x += 0.15) if (rnd() > 0.1) add('plush', Math.floor(rnd() * NC.plush), s.M.clone().multiply(RT(x, 0.062, s.d - 0.09, -0.1, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.2)), { s: 1.05 });
        });
      }
    }
    // a high shelf of boxed stock down each side wall, and offers pinned over the back shelving
    if (q < 2) {
      for (const [W, sgn] of [[rf.left, 1], [rf.right, -1]] as const) {
        const len = rf.depth - 0.5, M = W.clone().multiply(T(sgn * (0.3 + len / 2), 2.52, 0));
        box(K, M.clone().multiply(T(0, -0.02, 0.13)), len, 0.02, 0.26, R.wallshelf);
        if (q === 0) for (const bx of [-len / 2 + 0.1, 0, len / 2 - 0.1]) box(K, M.clone().multiply(RT(bx, -0.14, 0.012, 0, 0, 0)), 0.02, 0.12, 0.22, R.rack);
        for (let x = -len / 2 + 0.05; x < len / 2 - 0.3;) {
          const w = 0.2 + rnd() * 0.14, h = 0.16 + rnd() * 0.16;
          if (rnd() < 0.3) { carton(g, M.clone().multiply(RT(x + 0.2, 0, 0.13, 0, (rnd() - 0.5) * 0.2, 0)), 0.38, 0.22 + rnd() * 0.08, 0.24, Math.floor(rnd() * 4), q); x += 0.42; bump('carton'); }
          else { const d = Math.floor(rnd() * 24), n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n && x < len / 2 - w; k++, x += w + 0.006) { pbox(g, M.clone().multiply(RT(x + w / 2, 0, 0.14, 0, (rnd() - 0.5) * 0.1, 0)), w, h, 0.2, SG.label(d)); bump('boxed stock'); } }
          x += 0.01 + rnd() * 0.04;
        }
      }
      for (let i = 0; i < 3; i++) wallCard(g, rf.back.clone().multiply(T(rf.x0 + 1.0 + i * 0.75, 2.95 - (i % 2) * 0.06, 0)), 0.44, 0.72, SG.poster(1 + (i % 2)));
    }
    // the counter by the door at the back, with the till
    if (q < 2 && plan.take(rf.x1 - 0.95, -rf.depth + 0.75, 0.9, 0.5, 'counter', 0)) {
      const M = T(rf.x1 - 0.95, rf.floor, -rf.depth + 0.75);
      box(K, M, 0.9, 0.87, 0.5, [606, 124, 212, 204], { top: R.table, noBottom: true });
      rbox(K, 0.3, 0.085, 0.22, 0.008, R.till, M.clone().multiply(RT(-0.1, 0.87 + 0.0425, 0, 0, 0.18, 0)), { seg: q === 0 ? 2 : 1 });
      stool(g, T(rf.x1 - 0.95, rf.floor, -rf.depth + 0.28), SW.red, q);
    }
    ctx.slot('staff', rf.x1 - 0.95, -rf.depth + 0.3, 0);
    // a table in the middle of the floor: baskets of plush, boxes along its edge
    if (q < 2 && rf.depth > 2.6) {
      const tx = (rf.x0 + rf.x1) / 2 - (doorX > 0 ? 0.6 : -0.6), tz = -rf.depth * 0.52;
      if (plan.take(tx, tz, 0.9, 0.6, 'table', 0.3)) {
        const M = T(tx, rf.floor, tz);
        box(K, M.clone().multiply(T(0, 0.72, 0)), 0.9, 0.03, 0.6, R.table);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(K, M.clone().multiply(T(sx * 0.42, 0, sz * 0.27)), 0.03, 0.72, 0.03, R.rack, { noBottom: true });
        for (const sx of [-1, 1]) tray(K, M.clone().multiply(T(sx * 0.23, 0.75, -0.08)), 0.36, 0.3, 0.13, 0.025, R.basket);
        if (q === 0) {
          for (let bk = 0; bk < 2; bk++) for (let i = 0; i < 13; i++) { const layer = i < 8 ? 0 : 1; add('plush', Math.floor(rnd() * NC.plush), M.clone().multiply(RT((bk ? 0.23 : -0.23) + (layer ? (i - 10) * 0.07 : ((i >> 1) - 1.5) * 0.08), 0.84 + layer * 0.075, -0.08 + (layer ? 0 : ((i % 2) - 0.5) * 0.13), -0.5 + (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 1.6, (rnd() - 0.5))), { s: 0.95 }); }
          for (let c = 0; c < 6; c++) { const n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) add('box', (c + 3) % NC.box, M.clone().multiply(RT(-0.36 + c * 0.144, 0.75 + k * 0.05, 0.215, 0, (rnd() - 0.5) * 0.16, 0))); }
          add('price', 3, M.clone().multiply(T(-0.23, 0.93, 0.07)));
        } else flat(g, M, -0.42, -0.25, 0.42, 0.25, 0.9, sub(SG.far(2), 0, 0.3, 1, 0.7));
      }
    }
    // out front, each side of the way in: tiered racks, a spinner of cards, a stand of tote bags
    if (!closed) {
      const z = SHUT.boxZ + SHUT.boxD;
      const rackAt = (x: number, zc: number, ry: number): boolean => {
        if (!plan.take(x, zc, 1.04, 0.56, 'rack')) return false;
        ctx.slot('browse', x, zc + 0.8, Math.PI);
        const M = RT(x, zc > 0 ? 0 : rf.floor, zc, 0, ry, 0);
        rackFrame(K, q, M); // at every level: the far level's tiers of stock stand on its shelves
        if (q > 0) { for (let li = 0; li < 4; li++) { const S = M.clone().multiply(RT(0, 0.2 + li * 0.26, 0, 0.26, 0, 0)); const P = (px: number, py: number, pz: number) => V(px, py, pz).applyMatrix4(S); g.quad(P(-0.48, 0.02, 0.2), P(0.48, 0.02, 0.2), P(0.48, 0.2, 0.1), P(-0.48, 0.2, 0.1), sub(SG.far(2), 0, li / 4, 1, li / 4 + 0.25)); } return true; }
        [0.2, 0.46, 0.72, 0.98].forEach((y, li) => {
          const S = M.clone().multiply(RT(0, y, 0, 0.26, 0, 0));
          for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) {
            if (rnd() < 0.07) continue;
            add('snack', (li * 4 + Math.floor((c + li) / 2) + Math.floor(rnd() * 3)) % NC.snack, S.clone().multiply(RT(-0.42 + c * 0.14 + (rnd() - 0.5) * 0.02, 0.008, -0.16 + r * 0.165, -0.36 - r * 0.07 - rnd() * 0.12, (rnd() - 0.5) * 0.25, 0)));
          }
          if (li % 2 === 0) add('price', li ? 2 : 0, S.clone().multiply(T(0.3 - li * 0.25, 0.03, 0.27)));
        });
        for (let s = 0; s < 3; s++) for (let c = 0; c < 7; c++) { const n = rnd() < 0.08 ? 0 : 1 + Math.floor(rnd() * 2); for (let k = 0; k < n; k++) add('box', (s * 3 + Math.floor(c / 2)) % NC.box, M.clone().multiply(RT(-0.42 + c * 0.14, 1.146 + s * 0.13 + k * 0.05, 0.02 - s * 0.085, 0, (rnd() - 0.5) * 0.14, 0))); }
        return true;
      };
      const spinnerAt = (sx: number, sz: number): boolean => {
        if (!plan.take(sx, sz, 0.56, 0.56, 'spinner', 0)) return false;
        const M = RT(sx, sz > 0 ? 0 : rf.floor, sz, 0, 0.4 + rnd(), 0);
        spinnerStand(K, M, q); // at every level: the far level's card panels hang on its pole
        if (q === 0) { for (let f = 0; f < 4; f++) for (let r = 0; r < 7; r++) for (let c = 0; c < 2; c++) {
          const design = (f * 5 + Math.floor(r / 2) * 3 + Math.floor(sp.seed * 7 + sx * 3)) % NC.card, n = rnd() < 0.08 ? 0 : 1 + Math.floor(rnd() * 4);
          add('card', design, M.clone().multiply(RT(0, 0, 0, 0, (f * Math.PI) / 2, 0)).multiply(T((c - 0.5) * 0.1, 1.7 - r * 0.168, 0.125)), { n, d2: (design * 7 + r + c + f) % NC.charm });
        } add('price', 7, M.clone().multiply(T(0, 1.86, 0.01))); }
        else for (let f = 0; f < 4; f++) face(g, M.clone().multiply(RT(0, 0, 0, 0, (f * Math.PI) / 2, 0)), -0.11, 0.55, 0.11, 1.8, 0.13, sub(SG.far(0), 0, 0, 0.2, 0.8));
        return true;
      };
      // pack the frontage from each pier towards the way in: racks where they fit, a spinner in what is left
      const zr = outside ? z + 0.31 : -0.44, zs = outside ? z + 0.33 : -0.5;
      let spinners = 0;
      for (const side of [-1, 1]) {
        let x = side * (sp.w / 2 - 0.03);
        const stop = doorX + side * (doorW / 2 + 0.03);
        for (let i = 0; i < 4; i++) {
          const left = side * (x - stop);
          if (left >= 1.1) { if (rackAt(x - side * 0.54, zr, -side * (0.04 + rnd() * 0.06))) { if (q === 0) add('price', 4 + (i % 2), RT(x - side * 0.54, (zr > 0 ? 0 : rf.floor) + 1.53, zr - 0.2, 0, 0, 0)); } x -= side * 1.1; }
          else if (left >= 0.62) { if (spinnerAt(x - side * 0.3, zs)) spinners++; x -= side * 0.62; }
          else break;
        }
      }
      if (!spinners) spinnerAt(doorX + (doorX > 0 ? -1 : 1) * (doorW / 2 + 0.34), -0.55);
      // the stand of tote bags inside, against the right wall near the front
      if (q < 2 && plan.take(rf.x1 - 0.5, -(b0 + 0.66), 0.5, 1.3, 'totes', 0)) {
        const M = rf.right.clone().multiply(T(-(b0 + 0.66), rf.floor, 0.3));
        toteStand(K, M, q);
        if (q === 0) for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const d = Math.floor(rnd() * NC.tote), deep = 1 + Math.floor(rnd() * 2); for (let k = deep; k >= 0; k--) add('tote', d, M.clone().multiply(RT((c - 1.5) * 0.3 + k * 0.014, 1.84 - r * 0.46 - k * 0.004, 0.035 + r * 0.008 + (c % 2) * 0.012 - k * 0.011, 0, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.05)), { n: k === 0 ? 1 : 0 }); }
        else face(g, M, -0.6, 0.45, 0.6, 1.9, 0.04, sub(SG.far(3), 0, 0, 1, 1));
      }
      if (q < 2) for (const [cx, cz] of [[rf.x0 + 0.62, -0.5], [rf.x1 - 1.55, -rf.depth + 0.72], [rf.x0 + 0.66, -rf.depth + 0.62]] as const) if (plan.take(cx, cz, 0.44, 0.34, 'cartons')) { let y = rf.floor; for (let k = 0; k < 1 + Math.floor(rnd() * 3); k++) { const h = 0.22 + rnd() * 0.08; carton(g, RT(cx, y, cz, 0, (rnd() - 0.5) * 0.3, 0), 0.4, h, 0.3, Math.floor(rnd() * 4), q); y += h; bump('carton'); } }
      // a rail just inside the head of the opening, right across: tote bags and shirts hanging from it, plush on strings between
      // (2025 (02): goods hang at the head of every open front)
      if (q === 0) {
        const y = sp.h - 0.07, zr2 = -0.2;
        line(K, [V(-sp.w / 2 + 0.03, y, zr2), V(sp.w / 2 - 0.03, y, zr2)], 0.007, R.grid, 5);
        for (let x = -sp.w / 2 + 0.24; x < sp.w / 2 - 0.2;) {
          const r = rnd();
          if (r < 0.5) { const d = Math.floor(rnd() * NC.tote); for (let k = 1; k >= 0; k--) add('tote', d, RT(x + k * 0.012, y - 0.012 - k * 0.004, zr2 + 0.01 - k * 0.012, 0, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.06), { n: k === 0 ? 1 : 0 }); x += 0.33; }
          else if (r < 0.75) { add('tee', Math.floor(rnd() * NC.tee), RT(x + 0.05, y, zr2, 0, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.06)); x += 0.42; }
          else { line(K, [V(x, y, zr2), V(x, y - 0.42, zr2)], 0.0015, R.grid, 3); for (let k = 0; k < 3; k++) add('plush', Math.floor(rnd() * NC.plush), RT(x, y - 0.16 - k * 0.13, zr2, 0, rnd() * 6, 0), { s: 0.8, n: 1 }); x += 0.2; }
        }
      } else if (q === 1) face(g, null, -sp.w / 2 + 0.05, sp.h - 0.5, sp.w / 2 - 0.05, sp.h - 0.06, -0.2, sub(SG.far(3), 0, 0.5, 1, 1));
      // along the head of the opening: paper lanterns with knot charms between
      if (q === 0) {
        const n = Math.floor((sp.w - 0.5) / 0.45);
        for (let i = 0; i < n; i++) { const x = -sp.w / 2 + 0.25 + (i + 0.5) * ((sp.w - 0.5) / n); add('lantern', i % NC.lantern, T(x, sp.h - SHUT.boxH - 0.002, SHUT.boxZ + SHUT.boxD - 0.06), { s: 0.9 + rnd() * 0.25 }); if (i < n - 1) add('charm', Math.floor(rnd() * NC.pendant), T(x + 0.22, sp.h - SHUT.boxH - 0.002, SHUT.boxZ + SHUT.boxD - 0.03), { s: 0.85 }); }
      }
    }
    void GS;
  }
  dress(ctx);
  // a place to stand that a fitting has since taken, or that fell outside a small unit, is not offered
  const free = slots.filter((p) => p.x > rf.x0 + 0.15 && p.x < rf.x1 - 0.15 && p.z > -rf.depth + 0.15 && p.z < sp.walk + 0.6 && (p.kind === 'staff' || p.kind === 'seat' || !plan.taken.some((t) => t[4] !== 'way in' && p.x > t[0] + 0.05 && p.x < t[2] - 0.05 && p.z > t[1] + 0.05 && p.z < t[3] - 0.05)));
  return { items, plan, count, slots: free };
}
void tube;
