import * as THREE from 'three';
import { loadTexture } from '../ktx';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, T, triCount, type DetailObject, type Part, type ProfPt, type Rect } from './kit';
import { capRR, loftRR, tube } from './kitExtra';
import { releaseAfterUpload } from '../gpuMemory';
import { objectMaterial } from './materials';
import { addItem, boxCell, GOODS_COUNTS, hash as hash0, sheet, type Bins, type Item } from './kioskGoods';

/**
 * A Pagoda St street-market kiosk with its stock, from the 2025 street photographs and the July
 * 2026 souvenir-shop photographs (docs/objects/notes/kiosk.md): square steel posts in flaking
 * grey-white paint on a raised dark deck, a ring beam, a clerestory of glass under a flat roof that
 * oversails the front, a fascia sign leaning out over the opening with floodlights above it.
 * Inside: a black pegboard hung with bagged keyring cards several deep, a wall of open folding
 * fans, a magnet board, snack shelves, T-shirts on hangers down one side, plush toys on hanging
 * straps on the other, a counter with a cash box, a stool, a wall fan, LED battens with their
 * cables, switch and socket. Out front under the canopy: a grid stand of tote bags, a tiered rack
 * of snack bags and boxed sweets, a table of plush in baskets, a spinner of keyring cards, a hanging
 * rack of knot charms, and paper lanterns and charms along the beam.
 * 190 invented designs (kioskGoods.ts); no real shop, brand or mascot.
 *
 * Local frame: centre of the floor plan at the origin, the open front faces +z, x along the street.
 * Levels: LOD 0 every item as geometry; LOD 1 the frame, simplified fittings and the stock as
 * painted panels and cut-outs (`klod`, drawn from the same layout); LOD 2 boxes and the panels.
 * Textures: `kiosk` (frame), `kfit` (fittings), `kgoods`, `ksoft` (stock), `klod` (far panels);
 * shared powder, plastic and cloth detail tiles; the clerestory glass and the tubes have none.
 * Triangles (measured, workshop): on the sheet and in docs/objects/notes/kiosk.md.
 */
export const KIOSK = { W: 4.2, D: 2.4, deck: 0.12, post: 0.1, beamY: 2.42, roofY: 3.05 };
export const KIOSK_RECTS = {
  post: [0, 0, 170, 560],
  postFR: [172, 0, 170, 560],
  postB: [344, 0, 170, 560],
  beam: [518, 0, 506, 60],
  /** the fascia print: left half; `signR` is the right half (two rows, so the lettering is sharp at 2 m) */
  sign: [518, 64, 506, 85],
  signR: [518, 151, 506, 85],
  fascia: [518, 238, 250, 20],
  signBack: [518, 260, 250, 46],
  soffit: [772, 238, 252, 50],
  mullion: [518, 308, 250, 36],
  plate: [772, 290, 120, 44],
  tag: [896, 290, 128, 50],
  lamp: [518, 346, 200, 60],
  arm: [722, 346, 240, 30],
  bolt: [966, 346, 58, 58],
  roof: [518, 408, 506, 152],
  deck: [0, 564, 640, 300],
  deckEdge: [0, 868, 640, 40],
  slat: [644, 564, 380, 300],
  table: [644, 868, 250, 150],
  rack: [0, 912, 300, 100],
  shelf: [304, 912, 336, 100],
} satisfies Record<string, Rect>;

/** fittings atlas `kfit` */
export const KFIT_RECTS = {
  peg1: [0, 0, 260, 332],
  peg2: [264, 0, 160, 224],
  peg3: [428, 0, 174, 332],
  cloth: [264, 228, 160, 104],
  cabinet: [606, 0, 418, 120],
  counter: [606, 124, 418, 208],
  stool: [0, 336, 300, 220],
  till: [304, 336, 220, 150],
  calc: [528, 336, 120, 100],
  fanBody: [652, 336, 200, 150],
  fanWire: [856, 336, 168, 40],
  fanBlade: [856, 380, 168, 106],
  batten: [0, 560, 360, 56],
  box: [364, 490, 160, 126],
  cable: [528, 440, 120, 20],
  conduit: [528, 464, 120, 22],
  clip: [528, 490, 60, 40],
  chain: [592, 490, 56, 40],
  rack: [652, 490, 372, 60],
  shelf: [652, 554, 372, 62],
  table: [0, 620, 330, 200],
  basket: [334, 620, 330, 200],
  spin: [668, 620, 356, 200],
  grid: [0, 824, 330, 90],
  carton: [334, 824, 300, 200],
  strap: [638, 824, 200, 90],
  topper: [842, 824, 182, 90],
  angle: [0, 918, 330, 50],
  wallshelf: [0, 972, 330, 52],
  tub: [638, 918, 200, 106],
  bags: [842, 918, 182, 106],
} satisfies Record<string, Rect>;

/** faces of the two cupboards inside `cabinet` and `counter` (front, top, long side) */
export const KFIT_FACES = {
  cabinetFront: [606, 0, 418, 56], cabinetTop: [606, 60, 418, 56],
  counterSide: [606, 124, 212, 204], counterEnd: [822, 124, 118, 204],
} satisfies Record<string, Rect>;

/** kept for callers of the first version: a box design's cell in `kgoods` */
export const packCell = (i: number): Rect => boxCell(i % GOODS_COUNTS.box);

type Q = 0 | 1 | 2;
const K = KIOSK, hw = K.W / 2, hd = K.D / 2;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const patch = (r: Rect): Rect => [r[0] + r[2] * 0.5 - 2, r[1] + r[3] * 0.5 - 2, 4, 4];

// ---- where things stand ------------------------------------------------------------------------

const BACKZ = -hd + 0.07; // face of the boards on the back wall
const LEFTM = RT(-hw + 0.06, 0, 0, 0, Math.PI / 2, 0); // local x = -z (front of the kiosk at -x), faces +x
const RIGHTM = RT(hw - 0.07, 0, -0.675, 0, -Math.PI / 2, 0); // faces -x
// The stands out front move with the stall variant (KIOSK_VARIANTS): `useVariant(v)` sets these.
let TOTEM = RT(-1.42, K.deck, 1.62, 0, 0.1, 0);
let RACKM = T(-0.2, K.deck, 1.62);
let TABLEM = T(0.85, K.deck, 1.58);
let SPINM = RT(1.75, K.deck, 1.72, 0, 0.4, 0);
let CHARMM = T(0.85, 0, 1.88);

/**
 * Stall variants. No two Pagoda St kiosks in the 2025 photographs carry the same stands in the same
 * places: each variant moves, drops or keeps the stands out front (x along the kiosk front, yaw),
 * re-deals every design in the stock (`rot`) and re-rolls which hooks are thin or empty (`salt`).
 * `beam`: paper lanterns along the front beam (on some kiosks only in photos 01 and 02).
 * v0 is the kiosk of the workshop sheet, unchanged.
 */
export interface KioskVariant {
  totes?: [number, number]; rack?: number; table?: number; spin?: [number, number]; charms?: number;
  beam: boolean; salt: number;
}
export const KIOSK_VARIANTS: KioskVariant[] = [
  { totes: [-1.42, 0.1], rack: -0.2, table: 0.85, spin: [1.75, 0.4], charms: 0.85, beam: true, salt: 0 },
  { totes: [-0.3, -0.08], rack: -1.5, table: 0.95, spin: [1.78, 1.1], beam: false, salt: 1 },
  { totes: [-1.42, 0.06], rack: 0.95, table: -0.2, spin: [1.78, 2.2], charms: -0.2, beam: true, salt: 2 },
  { rack: -0.8, table: 0.35, spin: [-1.78, 0.8], charms: 0.35, beam: false, salt: 3 },
  { totes: [1.42, -0.1], rack: 0.2, table: -0.85, spin: [-1.78, 2.9], charms: -0.85, beam: true, salt: 4 },
  { totes: [1.0, 0.05], rack: -1.42, table: -0.25, charms: -0.25, beam: false, salt: 5 },
  // shut (photo 02, 11:46 on a Monday): every stand taken in, the tarp drawn (stallDressing DRESS_CLOSED)
  { beam: false, salt: 6 },
];
/** the shut kiosk's variant (no stands out front); streets pick from the others for open kiosks */
export const KIOSK_SHUT = 6;
let VAR = 0;
/** Point the builders at variant v (geometry, layout and far panels are cached per variant). */
export function useVariant(v: number) {
  VAR = ((v % KIOSK_VARIANTS.length) + KIOSK_VARIANTS.length) % KIOSK_VARIANTS.length;
  const c = KIOSK_VARIANTS[VAR], far = 99;
  TOTEM = RT(c.totes ? c.totes[0] : far, K.deck, 1.62, 0, c.totes ? c.totes[1] : 0, 0);
  RACKM = T(c.rack ?? far, K.deck, 1.62);
  TABLEM = T(c.table ?? far, K.deck, 1.58);
  SPINM = RT(c.spin ? c.spin[0] : far, K.deck, 1.72, 0, c.spin ? c.spin[1] : 0, 0);
  CHARMM = T(c.charms ?? far, 0, 1.88);
}
const has = () => {
  const c = KIOSK_VARIANTS[VAR];
  return { totes: !!c.totes, rack: c.rack !== undefined, table: c.table !== undefined, spin: !!c.spin, charms: c.charms !== undefined, beam: c.beam };
};
const COUNTER = { x: 1.7, z: 0.25, w: 0.5, d: 0.9, h: 0.9 };
const STOOL = RT(1.05, K.deck, 0.2, 0, 0.5, 0);
const FANM = RT(hw - 0.2, 2.1, 0.5, 0.3, -Math.PI / 2 - 0.35, 0);

/** LED battens: tube ends (the hot part) in the kiosk frame; also where a real light would go. */
export const KIOSK_TUBES: [THREE.Vector3, THREE.Vector3][] = [
  [V(-1.62, 2.345, 0.02), V(-0.44, 2.345, 0.02)],
  [V(0.44, 2.345, 0.02), V(1.62, 2.345, 0.02)],
  [V(-1.1, 2.36, -0.72), V(0.08, 2.36, -0.72)],
  [V(-0.6, 2.965, 1.55), V(0.58, 2.965, 1.55)],
];
/**
 * Optional real lights for a kiosk the player stands at (the baked light term below already lights
 * the stock): positions in the kiosk frame, colour, intensity in candela, range in metres.
 */
export const KIOSK_LIGHTS = [
  { pos: [0, 2.3, 0.05] as [number, number, number], color: '#eef3ff', intensity: 4.5, distance: 7 },
  { pos: [0, 2.9, 1.55] as [number, number, number], color: '#eef3ff', intensity: 3, distance: 6 },
];
/** the fascia sign's plane: x along, y up from its middle, facing +z (0.72 m high, K.W + 0.1 wide) */
export const KIOSK_SIGN = RT(0, 2.76, hd + 0.2, 0.24, 0, 0);
/** plan footprint for collision (x0, z0, x1, z1 in the kiosk frame): the deck with everything on it */
export const KIOSK_FOOTPRINT: [number, number, number, number] = [-hw - 0.1, -hd - 0.2, hw + 0.1, hd + 0.9];

/** Far-level panels: a plane (x across, y up from its foot, facing +z of M), its size, its `klod` rect. */
export interface KioskPanel { id: string; M: THREE.Matrix4; w: number; h: number; rect: Rect; cut?: boolean; cross?: boolean }
/** far panels of the current variant (stands that the variant leaves out have none) */
export function kioskPanels(): KioskPanel[] {
  const H = has();
  const all: KioskPanel[] = [
  { id: 'back', M: T(0, 0.82, BACKZ + 0.02), w: 4.1, h: 1.6, rect: [0, 0, 1024, 400] },
  { id: 'left', M: LEFTM.clone().multiply(T(0, 0.62, 0.03)), w: 2.3, h: 1.8, rect: [0, 400, 460, 360] },
  { id: 'right', M: RIGHTM.clone().multiply(T(0, 0.62, 0.03)), w: 0.9, h: 1.8, rect: [462, 400, 180, 360] },
  { id: 'totes', M: TOTEM.clone().multiply(T(0, 0, 0.03)), w: 1.3, h: 1.8, rect: [644, 400, 240, 333], cut: true },
  { id: 'spin', M: SPINM.clone(), w: 0.5, h: 1.8, rect: [886, 400, 100, 360], cut: true, cross: true },
  { id: 'rack', M: RACKM.clone().multiply(T(0, 0, 0.2)), w: 1.05, h: 1.5, rect: [0, 760, 184, 262], cut: true },
  { id: 'table', M: TABLEM.clone().multiply(T(0, 0, 0.2)), w: 1.0, h: 1.3, rect: [186, 760, 175, 228], cut: true },
  { id: 'charms', M: CHARMM.clone().multiply(T(0, 1.3, 0)), w: 1.05, h: 1.0, rect: [363, 760, 184, 175], cut: true },
  { id: 'beam', M: T(0, 1.92, hd + 0.02), w: 4.2, h: 0.5, rect: [549, 760, 462, 55], cut: true },
  { id: 'counter', M: T(1.4, K.deck, COUNTER.z + COUNTER.d / 2), w: 1.3, h: 1.3, rect: [549, 818, 206, 206], cut: true },
  ];
  return all.filter((p) => (p.id === 'totes' ? H.totes : p.id === 'spin' ? H.spin : p.id === 'rack' ? H.rack : p.id === 'table' ? H.table : p.id === 'charms' ? H.charms : p.id === 'beam' ? H.beam : true));
}
/** the panels of v0 (kept for callers of the first version) */
export const KIOSK_PANELS: KioskPanel[] = kioskPanels();

// ---- the stock: what hangs and stands where ------------------------------------------------------

const layoutCache = new Map<number, Item[]>();
/** how far each family's designs are re-dealt per variant step (0 = same designs) */
const ROT: Partial<Record<Item['f'], [number, number]>> = {
  card: [7, GOODS_COUNTS.card], magnet: [13, GOODS_COUNTS.magnet], snack: [5, GOODS_COUNTS.snack], box: [3, GOODS_COUNTS.box],
  plush: [5, GOODS_COUNTS.plush], tote: [5, GOODS_COUNTS.tote], tee: [5, GOODS_COUNTS.tee], fan: [5, GOODS_COUNTS.fan], charm: [3, GOODS_COUNTS.pendant],
};
/**
 * Every item of stock of the current variant with its place, the same every time (LOD 0 builds
 * them; the far panels are drawn from the v0 layout).
 */
export function kioskLayout(): Item[] {
  const cached = layoutCache.get(VAR);
  if (cached) return cached;
  const L: Item[] = [];
  let sd = 1;
  const V0 = KIOSK_VARIANTS[VAR], H = has(), salt = V0.salt * 17.31;
  const PANEL_ON: Record<string, boolean> = { totes: H.totes, rack: H.rack, table: H.table, spin: H.spin, charms: H.charms, beam: H.beam };
  const add = (f: Item['f'], d: number, M: THREE.Matrix4, panel: string, extra: Partial<Item> = {}) => {
    if (PANEL_ON[panel] === false) return;
    const r = ROT[f];
    if (r && VAR) d = (d + VAR * r[0]) % r[1];
    if (extra.d2 !== undefined && VAR) extra = { ...extra, d2: (extra.d2 + VAR * 7) % GOODS_COUNTS.charm };
    L.push({ f, d, M, panel, seed: (sd += 1.618) + salt, ...extra });
  };
  const hash = (n: number) => hash0(n + salt);
  const NC = GOODS_COUNTS;
  const rI = (s: number, n: number) => Math.floor(hash(s) * n) % n;

  // 1. keyring cards on the black pegboard: 13 x 9 hooks, a run of hooks per card design, each hook
  //    one to five cards deep, a few empty; the keyring pieces differ from hook to hook
  for (let r = 0; r < 9; r++) {
    let run = 0, design = 0;
    for (let c = 0; c < 13; c++) {
      if (run-- <= 0) { run = 1 + rI(r * 31 + c * 7.7, 3); design = rI(r * 17.3 + c * 3.1 + 5, NC.card); }
      if (r === 0 && c >= 4 && c <= 8) continue; // the topper sits here
      const n = hash(r * 13.1 + c * 17.9) < 0.06 ? 0 : 1 + rI(r * 3.3 + c * 9.1, 5);
      const x = -1.36 + (c - 6) * 0.094 + (hash(c * 1.7 + r) - 0.5) * 0.006, y = 2.3 - r * 0.172;
      add('card', design, T(x, y, BACKZ + 0.006), 'back', { n, d2: (design * 5 + rI(r * 5.1 + c * 2.3, 6)) % NC.charm });
    }
  }
  add('price', 4, T(-1.36, 2.17, BACKZ + 0.03), 'back');
  // 2. the fan wall: four staggered rows of open fans, each row over the pivots of the row above
  let fd = 0;
  for (let r = 0; r < 4; r++) {
    const n = r % 2 ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.31 + (hash(r * 9 + i) - 0.5) * 0.04, y = 1.04 + r * 0.29 + (hash(r + i * 5) - 0.5) * 0.03;
      add('fan', fd++ % NC.fan, RT(x, y, BACKZ + 0.012 + (3 - r) * 0.014 + (i % 2) * 0.006, 0, 0, (hash(r * 3 + i * 7) - 0.5) * 0.4), 'back', { n: 2.35 + hash(r + i) * 0.5, s: r === 0 ? 1.12 : 1 });
    }
  }
  // closed fans standing in a tub on the cabinet, and its price card
  for (let i = 0; i < 12; i++) add('fan', (i * 5 + 3) % NC.fan, RT(-0.02 + (hash(i * 3.3) - 0.5) * 0.2, 0.64, -hd + 0.3 + (hash(i * 7.7) - 0.5) * 0.1, (hash(i) - 0.5) * 0.4, hash(i * 2.1) * 6, (hash(i * 5) - 0.5) * 0.5), 'back', { n: 0.14 });
  add('price', 1, RT(0.24, 0.62, -hd + 0.4, -0.15, 0.1, 0), 'back');
  // 3. magnets: 7 x 10 on their own board, pairs of one design side by side, some gone
  let md = 0;
  for (let r = 0; r < 10; r++)
    for (let c = 0; c < 7; c++) {
      if (r === 0 && c >= 2 && c <= 4) continue;
      const pair = hash(r * 7.7 + Math.floor(c / 2) * 3.3) < 0.45;
      const d = pair && c % 2 ? (md - 1 + NC.magnet) % NC.magnet : md++ % NC.magnet;
      if (hash(r * 5.3 + c * 11.1) < 0.07) continue;
      add('magnet', d, RT(1.11 + (c - 3) * 0.104 + (hash(r + c * 3) - 0.5) * 0.012, 2.27 - r * 0.107 + (hash(r * 3 + c) - 0.5) * 0.012, BACKZ + 0.006, 0, 0, (hash(r * 2 + c * 5) - 0.5) * 0.3), 'back', { s: 0.92 + hash(r + c) * 0.16 });
    }
  add('price', 6, T(1.11, 2.21, BACKZ + 0.02), 'back', { s: 0.9 });
  // 4. snack bags on three wall shelves
  for (let s = 0; s < 3; s++)
    for (let c = 0; c < 3; c++)
      for (let k = 0; k < 2; k++) {
        if (hash(s * 3 + c * 5 + k) < 0.1) continue;
        add('snack', (s * 3 + c) % NC.snack, RT(1.64 + c * 0.135 + (hash(s + c + k) - 0.5) * 0.02, 1.26 + s * 0.36, -hd + 0.1 + k * 0.06, -0.1 - hash(s + c * 3 + k) * 0.1, (hash(s * 7 + c + k) - 0.5) * 0.3, 0), 'back');
      }
  // 5. T-shirts on hangers down the left wall: two rails of six, each overlapping the next
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 6; i++)
      add('tee', r * 6 + i, LEFTM.clone().multiply(RT(-0.93 + i * 0.372 + (hash(r + i * 3) - 0.5) * 0.03, 2.33 - r * 0.73, 0.04 + (i % 2) * 0.022 + r * 0.006, 0, (hash(r * 5 + i) - 0.5) * 0.25, (hash(r * 2 + i * 7) - 0.5) * 0.07)), 'left');
  // 6. plush on four hanging straps on the right board: three levels of two
  for (let s = 0; s < 4; s++)
    for (let l = 0; l < 3; l++)
      for (let k = 0; k < 2; k++) {
        if (hash(s * 3.1 + l * 5.7 + k * 9.9) < 0.08) continue;
        const d = (l + s * 3 + (hash(s + l) < 0.4 ? 0 : k)) % NC.plush;
        add('plush', d, RIGHTM.clone().multiply(RT(-0.3 + s * 0.2 + (k ? 0.042 : -0.042), 2.0 - l * 0.42 - k * 0.07 - (s % 2) * 0.1, 0.075 + k * 0.03, (hash(s + l + k) - 0.5) * 0.3, (hash(s * 2 + l + k * 3) - 0.5) * 0.9, (hash(s + l * 2 + k) - 0.5) * 0.4)), 'right', { n: 1 });
      }
  // 7. tote bags on the grid stand: three rows of four, shingled, one or two more behind each
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++) {
      const d = r * 4 + c, x = (c - 1.5) * 0.3 + (hash(r * 3 + c) - 0.5) * 0.02, y = 1.84 - r * 0.46;
      const deep = 1 + rI(r * 7 + c * 3, 2);
      for (let k = deep; k >= 0; k--) add('tote', d, TOTEM.clone().multiply(RT(x + k * 0.014, y - k * 0.004, 0.035 + r * 0.008 + (c % 2) * 0.012 - k * 0.011, 0, (hash(r + c + k) - 0.5) * 0.12, (hash(r * 2 + c * 3 + k) - 0.5) * 0.05)), 'totes', { n: k === 0 ? 1 : 0 });
    }
  // 8. the tiered rack: snack bags standing in rows on four raked shelves, boxed sweets on the steps
  [0.2, 0.46, 0.72, 0.98].forEach((y, li) => {
    const S = RACKM.clone().multiply(RT(0, y, 0, 0.26, 0, 0));
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 7; c++) {
        const d = (li * 4 + Math.floor((c + li) / 2) + (r === 2 ? 2 : 0)) % NC.snack;
        const h1 = hash(li * 5 + r * 3 + c * 7);
        if (h1 < 0.07) continue;
        const fallen = h1 > 0.93;
        add('snack', d, S.clone().multiply(RT(-0.42 + c * 0.14 + (hash(li + r + c) - 0.5) * 0.02, 0.008 + (fallen ? 0.02 : 0), -0.16 + r * 0.165, fallen ? -1.35 : -0.36 - r * 0.07 - hash(li + c * 3 + r) * 0.12, (hash(li * 3 + c + r) - 0.5) * 0.25, 0)), 'rack');
      }
    if (li % 2 === 0) add('price', li ? 2 : 0, S.clone().multiply(T(0.3 - li * 0.25, 0.03, 0.27)), 'rack');
  });
  for (let s = 0; s < 3; s++)
    for (let c = 0; c < 7; c++) {
      const n = hash(s * 9 + c * 4.4) < 0.08 ? 0 : 1 + rI(s * 2 + c * 7.7, 2);
      for (let k = 0; k < n; k++) add('box', (s * 3 + Math.floor(c / 2)) % NC.box, RACKM.clone().multiply(RT(-0.42 + c * 0.14, 1.146 + s * 0.13 + k * 0.05, 0.02 - s * 0.085, 0, (hash(c + s + k * 3) - 0.5) * 0.14, 0)), 'rack');
    }
  // 9. the table: two baskets heaped with plush, a row of boxed sweets along the front edge
  for (let bkt = 0; bkt < 2; bkt++)
    for (let i = 0; i < 13; i++) {
      const layer = i < 8 ? 0 : 1;
      const x = (bkt ? 0.23 : -0.23) + (layer ? (i - 10) * 0.07 : ((i >> 1) - 1.5) * 0.08) + (hash(bkt * 5 + i) - 0.5) * 0.03;
      const z = -0.08 + (layer ? 0.0 : ((i % 2) - 0.5) * 0.13) + (hash(bkt + i * 3) - 0.5) * 0.04;
      add('plush', (bkt * 7 + i * 3 + 1) % NC.plush, TABLEM.clone().multiply(RT(x, 0.84 + layer * 0.075 + hash(i + bkt) * 0.02, z, -0.5 + (hash(i * 3 + bkt) - 0.5) * 0.9, (hash(i + bkt * 9) - 0.5) * 1.6, (hash(i * 7 + bkt) - 0.5) * 1.0)), 'table', { s: 0.95 });
    }
  add('price', 3, TABLEM.clone().multiply(T(-0.23, 0.93, 0.07)), 'table');
  add('price', 2, TABLEM.clone().multiply(T(0.25, 0.93, 0.07)), 'table');
  for (let c = 0; c < 6; c++) {
    const n = 1 + rI(c * 3.3, 3);
    for (let k = 0; k < n; k++) add('box', (c + 3) % NC.box, TABLEM.clone().multiply(RT(-0.36 + c * 0.144, 0.765 + k * 0.05, 0.215, 0, (hash(c + k * 9) - 0.5) * 0.16, 0)), 'table');
  }
  // 10. the spinner: four faces, two columns of seven hooks each
  for (let f = 0; f < 4; f++)
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 2; c++) {
        const design = (f * 5 + Math.floor(r / 2) * 3) % NC.card;
        const n = hash(f * 3 + r * 5 + c * 7) < 0.08 ? 0 : 1 + rI(f + r * 3 + c * 5, 4);
        add('card', design, SPINM.clone().multiply(RT(0, 0, 0, 0, (f * Math.PI) / 2, 0)).multiply(T((c - 0.5) * 0.1, 1.7 - r * 0.168, 0.125)), 'spin', { n, d2: (design * 7 + r + c + f) % NC.charm });
      }
  add('price', 7, SPINM.clone().multiply(T(0, 1.86, 0.01)), 'spin');
  // 11. knot charms on the hanging rack: three bars of twelve, in runs of one pendant
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 12; c++) {
      if (hash(r * 5.5 + c * 3.3) < 0.06) continue;
      add('charm', (r * 3 + Math.floor((c + r) / 3)) % NC.pendant, CHARMM.clone().multiply(T(-0.43 + c * 0.078 + (hash(r + c) - 0.5) * 0.015, 2.26 - r * 0.28, (hash(r * 3 + c) - 0.5) * 0.02)), 'charms');
    }
  // 12. along the front beam: nine paper lanterns with a charm between each pair
  for (let i = 0; i < 9; i++) add('lantern', i % NC.lantern, T(-1.8 + i * 0.45, K.beamY, hd), 'beam', { s: 0.9 + hash(i * 3.3) * 0.25 });
  for (let i = 0; i < 8; i++) add('charm', (i * 3 + 1) % NC.pendant, T(-1.575 + i * 0.45, K.beamY, hd + 0.03), 'beam', { s: 0.85 });
  // 13. overflow: clip strips of keyring cards down both front posts; boxes and plush along the cabinet top
  for (const sx of [-1, 1])
    for (let i = 0; i < 7; i++) {
      if (hash(sx * 3 + i * 5.5) < 0.12) continue;
      add('card', (i * 3 + (sx > 0 ? 11 : 2)) % NC.card, RT(sx * hw + (hash(i + sx) - 0.5) * 0.01, 2.05 - i * 0.16, hd + K.post / 2 + 0.003, 0, 0, (hash(i * 3 + sx) - 0.5) * 0.1), 'none', { n: 1 + rI(i + sx * 2, 2), d2: (i * 5 + (sx > 0 ? 7 : 0)) % NC.charm });
    }
  for (let i = 0; i < 8; i++) {
    const n = 1 + rI(i * 2.9 + 1, 3);
    for (let k = 0; k < n; k++) add('box', (i + 5) % NC.box, RT(-1.93 + i * 0.152, K.deck + 0.5 + k * 0.05, -hd + 0.36, 0, (hash(i + k * 5) - 0.5) * 0.2, 0), 'none');
  }
  for (let i = 0; i < 5; i++) add('plush', (i * 5 + 2) % NC.plush, RT(0.8 + i * 0.15, K.deck + 0.5 + 0.062, -hd + 0.36, -0.1, (hash(i * 3.1) - 0.5) * 0.7, (hash(i * 7.1) - 0.5) * 0.2), 'none', { s: 1.05 });
  // 14. on the counter
  add('price', 0, RT(COUNTER.x - 0.1, K.deck + COUNTER.h + 0.02, COUNTER.z + 0.36, 0, -0.6, 0), 'counter');
  layoutCache.set(VAR, L);
  return L;
}

/** Plain box in rbox's atlas layout (four sides in a row, top and bottom beside them): 12 triangles, for the far levels. */
function pbox(m: Mesher, w: number, h: number, d: number, rect: Rect, M: THREE.Matrix4) {
  const per = 2 * (w + d), rowH = h / (h + Math.max(w, d));
  const P = (x: number, y: number, z: number) => V(x * w / 2, y * h / 2, z * d / 2).applyMatrix4(M);
  let x = 0;
  const side = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, e: THREE.Vector3, su: number) => { m.quad(a, b, c, e, [rect[0] + (x / per) * rect[2], rect[1], (su / per) * rect[2], rect[3] * rowH]); x += su; };
  side(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), w);
  side(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), d);
  side(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), w);
  side(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), d);
  const capW = (w / per) * rect[2], capH = rect[3] * (1 - rowH);
  m.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), [rect[0], rect[1] + rect[3] * rowH, capW, capH]);
  m.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [rect[0] + capW, rect[1] + rect[3] * rowH, capW, capH]);
}
/** rounded box close up, plain box further off */
const qbox = (q: Q, m: Mesher, w: number, h: number, d: number, r: number, rect: Rect, M: THREE.Matrix4, seg = 1) => (q === 0 ? rbox(m, w, h, d, r, rect, M, { seg }) : pbox(m, w, h, d, rect, M));

// ---- frame ---------------------------------------------------------------------------------------

function frame(q: Q): { frame: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const m = new Mesher(), gl = new Mesher();
  const R = KIOSK_RECTS;
  const seg = q === 0 ? 2 : 1;
  // deck: boards on joists, a kerb board round the edge; it runs 0.9 m out in front under the canopy
  const dz0 = -hd - 0.06, dz1 = hd + 0.9;
  m.quad(V(-hw - 0.1, K.deck, dz1), V(hw + 0.1, K.deck, dz1), V(hw + 0.1, K.deck, dz0), V(-hw - 0.1, K.deck, dz0), R.deck);
  m.quad(V(-hw - 0.1, 0, dz1), V(hw + 0.1, 0, dz1), V(hw + 0.1, K.deck, dz1), V(-hw - 0.1, K.deck, dz1), R.deckEdge);
  for (const s of [-1, 1]) m.quad(V(s * (hw + 0.1), 0, s > 0 ? dz1 : dz0), V(s * (hw + 0.1), 0, s > 0 ? dz0 : dz1), V(s * (hw + 0.1), K.deck, s > 0 ? dz0 : dz1), V(s * (hw + 0.1), K.deck, s > 0 ? dz1 : dz0), R.deckEdge);
  // posts and ring beam
  const ph = K.beamY - K.deck;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (q === 2) pbox(m, K.post, ph, K.post, sz < 0 ? R.postB : sx < 0 ? R.post : R.postFR, T(sx * hw, K.deck + ph / 2, sz * hd));
    else rbox(m, K.post, ph, K.post, 0.006, sz < 0 ? R.postB : sx < 0 ? R.post : R.postFR, T(sx * hw, K.deck + ph / 2, sz * hd), { seg });
    if (q === 0) {
      // base plate with four fixings into the deck
      rbox(m, 0.18, 0.008, 0.18, 0.001, R.signBack, T(sx * hw, K.deck + 0.004, sz * hd), { seg: 1 });
      for (const bx of [-1, 1]) for (const bz of [-1, 1]) hexBolt(m, 0.013, 0.006, R.bolt, T(sx * hw + bx * 0.07, K.deck + 0.008, sz * hd + bz * 0.07), { washer: 0.011 });
    }
  }
  for (const sz of [-1, 1]) qbox(q, m, K.W + K.post, 0.12, K.post, 0.004, R.beam, T(0, K.beamY + 0.06, sz * hd));
  for (const sx of [-1, 1]) qbox(q, m, K.post, 0.12, K.D - K.post, 0.004, R.beam, T(sx * hw, K.beamY + 0.06, 0));
  // clerestory: mullions and glass between ring beam and roof
  const cy0 = K.beamY + 0.12, cy1 = K.roofY;
  if (q < 2) {
    for (let i = 0; i <= 4; i++) for (const sz of [-1, 1]) qbox(q, m, 0.04, cy1 - cy0, 0.04, 0.002, R.mullion, T(-hw + (i / 4) * K.W, (cy0 + cy1) / 2, sz * hd));
    for (const sx of [-1, 1]) qbox(q, m, 0.04, cy1 - cy0, 0.04, 0.002, R.mullion, T(sx * hw, (cy0 + cy1) / 2, 0));
  }
  const pane = (a: THREE.Vector3, b: THREE.Vector3) => gl.quad(a.clone().setY(cy0), b.clone().setY(cy0), b.clone().setY(cy1), a.clone().setY(cy1), [0, 0, 8, 8]);
  pane(V(-hw, 0, hd), V(hw, 0, hd));
  pane(V(hw, 0, -hd), V(-hw, 0, -hd));
  pane(V(hw, 0, hd), V(hw, 0, -hd));
  pane(V(-hw, 0, -hd), V(-hw, 0, hd));
  // roof: a flat deck with a fascia, oversailing 0.75 m at the front
  const rz0 = -hd - 0.2, rz1 = hd + 0.75, rc = (rz0 + rz1) / 2, rl = rz1 - rz0;
  qbox(q, m, K.W + 0.5, 0.1, rl, 0.006, R.roof, T(0, K.roofY + 0.05, rc));
  // fascia sign: leans out over the opening; the unit plate beside it
  const SG = KIOSK_SIGN;
  qbox(q, m, K.W + 0.1, 0.03, 0.72, 0.003, R.signBack, SG.clone().multiply(RT(0, 0, -0.016, Math.PI / 2, 0, 0)));
  m.quad(V(-hw - 0.05, -0.36, 0.0005).applyMatrix4(SG), V(0, -0.36, 0.0005).applyMatrix4(SG), V(0, 0.36, 0.0005).applyMatrix4(SG), V(-hw - 0.05, 0.36, 0.0005).applyMatrix4(SG), R.sign);
  m.quad(V(0, -0.36, 0.0005).applyMatrix4(SG), V(hw + 0.05, -0.36, 0.0005).applyMatrix4(SG), V(hw + 0.05, 0.36, 0.0005).applyMatrix4(SG), V(0, 0.36, 0.0005).applyMatrix4(SG), R.signR);
  if (q < 2) {
    m.quad(V(hw - 0.62, 3.07, rz1 + 0.001), V(hw - 0.3, 3.07, rz1 + 0.001), V(hw - 0.3, 3.135, rz1 + 0.001), V(hw - 0.62, 3.135, rz1 + 0.001), R.plate);
    // three floodlights on swan arms over the sign
    for (const x of [-1.4, 0, 1.4]) {
      const from = m.vertexCount;
      const path = new THREE.CatmullRomCurve3([V(0, K.roofY + 0.1, rz1 - 0.1), V(0, K.roofY + 0.32, rz1 + 0.05), V(0, K.roofY + 0.36, rz1 + 0.4), V(0, K.roofY + 0.3, rz1 + 0.55)]).getSpacedPoints(q === 0 ? 12 : 5);
      sweepYZ(m, path, roundSection(0.011, q === 0 ? 8 : 4), R.arm, { caps: false });
      qbox(q, m, 0.3, 0.05, 0.16, 0.012, R.lamp, RT(0, K.roofY + 0.27, rz1 + 0.6, 0.5, 0, 0), seg);
      m.transform(from, T(x, 0, 0));
    }
  }
  // slat walls: the back, the left side, and the back half of the right side
  const walls: [THREE.Matrix4, number][] = [[T(0, 0, -hd + 0.05), K.W - K.post], [RT(-hw + 0.05, 0, 0, 0, Math.PI / 2, 0), K.D - K.post], [RT(hw - 0.05, 0, -0.6, 0, -Math.PI / 2, 0), 1.1]];
  for (const [M, w] of walls) {
    const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M);
    m.quad(P(-w / 2, K.deck, 0), P(w / 2, K.deck, 0), P(w / 2, K.beamY, 0), P(-w / 2, K.beamY, 0), R.slat);
    m.quad(P(w / 2, K.deck, -0.04), P(-w / 2, K.deck, -0.04), P(-w / 2, K.beamY, -0.04), P(w / 2, K.beamY, -0.04), R.table);
    if (q < 2) {
      m.quad(P(w / 2, K.deck, 0), P(w / 2, K.deck, -0.04), P(w / 2, K.beamY, -0.04), P(w / 2, K.beamY, 0), R.signBack);
      m.quad(P(-w / 2, K.deck, -0.04), P(-w / 2, K.deck, 0), P(-w / 2, K.beamY, 0), P(-w / 2, K.beamY, -0.04), R.signBack);
    }
  }
  return { frame: m.build(), glass: gl.build() };
}

// ---- fittings --------------------------------------------------------------------------------------

/** a flat board: its face takes the whole rect, the four edges a patch of it */
export function board(m: Mesher, M: THREE.Matrix4, w: number, h: number, t: number, rect: Rect) {
  const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M), e = patch(rect);
  m.quad(P(-w / 2, 0, t), P(w / 2, 0, t), P(w / 2, h, t), P(-w / 2, h, t), rect);
  m.quad(P(-w / 2, h, t), P(w / 2, h, t), P(w / 2, h, 0), P(-w / 2, h, 0), e);
  m.quad(P(w / 2, 0, t), P(w / 2, 0, 0), P(w / 2, h, 0), P(w / 2, h, t), e);
  m.quad(P(-w / 2, 0, 0), P(-w / 2, 0, t), P(-w / 2, h, t), P(-w / 2, h, 0), e);
  m.quad(P(-w / 2, 0, 0), P(w / 2, 0, 0), P(w / 2, 0, t), P(-w / 2, 0, t), e);
}
/** a cupboard standing on y = 0 of M: front and back take `front`, the two ends `side`, the top `top` */
function boxF(m: Mesher, M: THREE.Matrix4, w: number, h: number, d: number, front: Rect, top: Rect, side: Rect) {
  const P = (x: number, y: number, z: number) => V(x * w / 2, y * h, z * d / 2).applyMatrix4(M);
  m.quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), front);
  m.quad(P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), front);
  m.quad(P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), side);
  m.quad(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), side);
  m.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), top);
}
const line = (m: Mesher, pts: THREE.Vector3[], r: number, rect: Rect, seg = 4, M?: THREE.Matrix4) => tube(m, M ? pts.map((p) => p.clone().applyMatrix4(M)) : pts, r, seg, [rect[0] + 3, rect[1] + 3, rect[2] - 6, rect[3] - 6], { cap: true });

/** White tiered display rack: four raked shelves and three steps (the stock is in the layout). */
export function rackFrame(m: Mesher, q: Q, M: THREE.Matrix4) {
  const R = KFIT_RECTS, W = 1.02, D = 0.5;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) qbox(q, m, 0.025, sz > 0 ? 1.02 : 1.52, 0.025, 0.003, R.rack, M.clone().multiply(T(sx * (W / 2 - 0.0125), (sz > 0 ? 1.02 : 1.52) / 2, sz * (D / 2 - 0.0125))));
  [0.2, 0.46, 0.72, 0.98].forEach((y) => {
    const S = M.clone().multiply(RT(0, y, 0, 0.26, 0, 0));
    qbox(q, m, W - 0.05, 0.012, D + 0.02, 0.002, R.shelf, S);
    if (q === 0) rbox(m, W - 0.05, 0.035, 0.008, 0.002, R.rack, S.clone().multiply(T(0, 0.018, D / 2 + 0.006)), { seg: 1 });
  });
  for (let s = 0; s < 3; s++) qbox(q, m, W - 0.05, 0.012, 0.15, 0.002, R.shelf, M.clone().multiply(T(0, 1.14 + s * 0.13, 0.02 - s * 0.085)));
}

/** Open tray with flared sides (the plush baskets): outside, inside and floor. */
export function tray(m: Mesher, M: THREE.Matrix4, w: number, d: number, h: number, flare: number, rect: Rect) {
  const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M);
  const half: Rect = [rect[0], rect[1], rect[2], rect[3] / 2], in2: Rect = [rect[0], rect[1] + rect[3] / 2, rect[2], rect[3] / 2];
  const c = (sx: number, sz: number, top: boolean, inner: number) => P(sx * (w / 2 + (top ? flare : 0) - inner), top ? h : inner ? 0.006 : 0, sz * (d / 2 + (top ? flare : 0) - inner));
  const ring: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % 4];
    m.quad(c(ax, az, false, 0), c(bx, bz, false, 0), c(bx, bz, true, 0), c(ax, az, true, 0), half);
    m.quad(c(bx, bz, false, 0.006), c(ax, az, false, 0.006), c(ax, az, true, 0.006), c(bx, bz, true, 0.006), in2);
    m.quad(c(ax, az, true, 0), c(bx, bz, true, 0), c(bx, bz, true, 0.006), c(ax, az, true, 0.006), patch(half));
  }
  m.quad(c(-1, 1, false, 0.006), c(1, 1, false, 0.006), c(1, -1, false, 0.006), c(-1, -1, false, 0.006), in2);
}

/** The spinner of keyring cards: weighted base, pole, four card panels, a topper board (M at its foot). */
export function spinnerStand(m: Mesher, M: THREE.Matrix4, q: Q) {
  const R = KFIT_RECTS;
  const from = m.vertexCount;
  lathe(m, [[0.0005, 0], [0.27, 0, 's'], [0.27, 0.02, 's'], [0.25, 0.035], [0.05, 0.05], [0.022, 0.08, 's'], [0.022, 1.98, 's'], [0.0005, 1.985]], R.spin, { seg: q === 0 ? 16 : 8, sub: 1 });
  m.transform(from, M);
  for (let f = 0; f < 4; f++) {
    const F = M.clone().multiply(RT(0, 0, 0, 0, (f * Math.PI) / 2, 0));
    board(m, F.clone().multiply(T(0, 0.5, 0.115)), 0.23, 1.32, 0.008, [R.spin[0] + 4, R.spin[1] + 100, 120, 96]);
    if (q === 0) for (const y of [0.55, 1.78]) line(m, [V(0, y, 0), V(0, y, 0.115)], 0.004, R.grid, 3, F);
  }
  board(m, M.clone().multiply(T(0, 1.85, -0.004)), 0.26, 0.2, 0.008, R.topper);
}

/** The grid stand for tote bags: a welded wire panel on two feet (M at the middle of its foot, the bags at +z). */
export function toteStand(m: Mesher, G: THREE.Matrix4, q: Q) {
  const R = KFIT_RECTS, st = q === 0 ? 1 : 4;
  for (let i = 0; i <= 16; i += st) line(m, [V(-0.62 + i * 0.0775, 0.4, 0), V(-0.62 + i * 0.0775, 1.9, 0)], i % 16 === 0 ? 0.006 : 0.002, R.grid, 3, G);
  for (let j = 0; j <= 20; j += st) line(m, [V(-0.62, 0.4 + j * 0.075, 0.003), V(0.62, 0.4 + j * 0.075, 0.003)], j % 20 === 0 ? 0.006 : 0.002, R.grid, 3, G);
  for (const sx of [-1, 1]) {
    line(m, [V(sx * 0.62, 0.02, 0), V(sx * 0.62, 0.4, 0)], 0.008, R.grid, 5, G);
    rbox(m, 0.03, 0.02, 0.5, 0.004, R.grid, G.clone().multiply(T(sx * 0.62, 0.01, 0)), { seg: 1 });
  }
}

function fittings(q: Q): { fit: THREE.BufferGeometry; tube: THREE.BufferGeometry } {
  const m = new Mesher(), tb = new Mesher();
  const R = KFIT_RECTS;
  // LED battens: a white steel body with the tube under it (the tube is its own emissive part)
  KIOSK_TUBES.forEach(([a, b]) => {
    const c = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
    qbox(q, m, len + 0.05, 0.04, 0.05, 0.004, R.batten, T(c.x, c.y + 0.036, c.z));
    if (q === 0) for (const s of [-1, 1]) rbox(m, 0.02, 0.03, 0.03, 0.003, R.clip, T(c.x + s * (len / 2 + 0.008), c.y + 0.004, c.z), { seg: 1 });
    const from = tb.vertexCount;
    lathe(tb, [[0.0001, -len / 2], [0.013, -len / 2, 's'], [0.013, len / 2, 's'], [0.0001, len / 2]], [0, 0, 8, 8], { seg: q === 0 ? 10 : 6, sub: 1 });
    tb.transform(from, RT(c.x, c.y, c.z, 0, 0, Math.PI / 2));
  });
  // the lit faces of the three floodlights over the fascia
  if (q < 2) for (const x of [-1.4, 0, 1.4]) {
    const F = RT(x, K.roofY + 0.27, hd + 0.75 + 0.6, 0.5, 0, 0), P = (px: number, pz: number) => V(px, -0.027, pz).applyMatrix4(F);
    tb.quad(P(-0.13, -0.06), P(0.13, -0.06), P(0.13, 0.06), P(-0.13, 0.06), [0, 0, 8, 8]);
  }
  // back cabinets under the walls of stock
  boxF(m, T(0, K.deck, -hd + 0.27), K.W - 0.3, 0.5, 0.4, KFIT_FACES.cabinetFront, KFIT_FACES.cabinetTop, KFIT_FACES.cabinetFront);
  // the counter
  const C = COUNTER;
  boxF(m, T(C.x, K.deck, C.z), C.w, C.h - 0.03, C.d, KFIT_FACES.counterEnd, patch(R.counter), KFIT_FACES.counterSide);
  qbox(q, m, C.w + 0.04, 0.03, C.d + 0.04, 0.006, R.table, T(C.x, K.deck + C.h - 0.015, C.z), 2);
  if (q === 2) return { fit: m.build(), tube: tb.build() };
  // cross member carrying the battens, between the side beams
  qbox(q, m, K.W - K.post, 0.04, 0.04, 0.002, R.angle, T(0, K.beamY + 0.02, 0.02));
  qbox(q, m, 1.3, 0.03, 0.03, 0.002, R.angle, T(-0.5, K.beamY + 0.02, -0.72));
  // rack and table (their stock is in the layout)
  const H = has();
  if (H.rack) rackFrame(m, q, RACKM);
  if (H.table) {
    qbox(q, m, 0.9, 0.03, 0.6, 0.003, R.table, TABLEM.clone().multiply(T(0, 0.735, 0)));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) qbox(q, m, 0.03, 0.72, 0.03, 0.003, R.rack, TABLEM.clone().multiply(T(sx * 0.42, 0.36, sz * 0.27)));
  }
  if (q === 1) return { fit: m.build(), tube: tb.build() };

  // ---- close-up only from here ----
  // boards on the back wall: pegboard for the cards, black cloth behind the fans, the magnet board
  board(m, T(-1.36, 0.72, BACKZ - 0.012), 1.28, 1.64, 0.012, R.peg1);
  board(m, T(0, 0.95, BACKZ - 0.012), 1.26, 1.41, 0.006, R.cloth);
  board(m, T(1.11, 1.22, BACKZ - 0.012), 0.78, 1.12, 0.012, R.peg2);
  board(m, RIGHTM.clone().multiply(T(0, 0.72, -0.012)), 0.85, 1.64, 0.012, R.peg3);
  // wall shelves for the snack bags, each on two brackets
  for (let s = 0; s < 3; s++) {
    rbox(m, 0.46, 0.018, 0.17, 0.003, R.wallshelf, T(1.775, 1.25 + s * 0.36, -hd + 0.14), { seg: 1 });
    for (const sx of [-1, 1]) rbox(m, 0.02, 0.1, 0.012, 0.002, R.rack, RT(1.775 + sx * 0.17, 1.2 + s * 0.36, -hd + 0.1, 0.9, 0, 0), { seg: 1 });
  }
  // rails for the T-shirts: a chrome tube on three stand-off brackets
  for (let r = 0; r < 2; r++) {
    line(m, [V(-1.12, 2.33 - r * 0.73 - 0.004, 0.04), V(1.12, 2.33 - r * 0.73 - 0.004, 0.04)], 0.008, R.grid, 6, LEFTM);
    for (const x of [-1.05, 0, 1.05]) line(m, [V(x, 2.33 - r * 0.73 - 0.004, 0.0), V(x, 2.33 - r * 0.73 - 0.004, 0.04)], 0.005, R.grid, 4, LEFTM);
  }
  // cartons of stock on the deck under the shirts
  rbox(m, 0.42, 0.3, 0.32, 0.004, R.carton, RT(-hw + 0.3, K.deck + 0.15, -0.55, 0, 0.12, 0), { seg: 1 });
  rbox(m, 0.36, 0.26, 0.3, 0.004, R.carton, RT(-hw + 0.28, K.deck + 0.13, 0.05, 0, -0.2, 0), { seg: 1 });
  rbox(m, 0.36, 0.22, 0.3, 0.004, R.carton, RT(-hw + 0.3, K.deck + 0.41, -0.52, 0, 0.3, 0), { seg: 1 });
  // straps for the plush: webbing hung from a bar at the top of the right board
  line(m, [V(-0.4, 2.3, 0.03), V(0.4, 2.3, 0.03)], 0.006, R.grid, 5, RIGHTM);
  for (let s = 0; s < 4; s++) {
    const x = -0.3 + s * 0.2;
    const P = (px: number, y: number, z: number) => V(px, y, z).applyMatrix4(RIGHTM);
    m.quad(P(x - 0.016, 0.9, 0.035), P(x + 0.016, 0.9, 0.035), P(x + 0.016, 2.3, 0.032), P(x - 0.016, 2.3, 0.032), R.strap);
  }
  if (H.totes) toteStand(m, TOTEM, 0);
  // table baskets
  if (H.table) for (const sx of [-1, 1]) tray(m, TABLEM.clone().multiply(T(sx * 0.23, 0.75, -0.08)), 0.36, 0.3, 0.13, 0.025, R.basket);
  if (H.spin) spinnerStand(m, SPINM, 0);
  // the charm rack: three bars in a wire frame on two chains from the soffit
  if (H.charms) {
    const G = CHARMM;
    for (let r = 0; r < 3; r++) line(m, [V(-0.48, 2.262 - r * 0.28, 0), V(0.48, 2.262 - r * 0.28, 0)], 0.004, R.grid, 4, G);
    for (const sx of [-1, 1]) {
      line(m, [V(sx * 0.48, 1.66, 0), V(sx * 0.48, 2.3, 0)], 0.004, R.grid, 4, G);
      line(m, [V(sx * 0.44, 2.3, 0), V(sx * 0.44, K.roofY, 0)], 0.0025, R.chain, 3, G);
    }
    line(m, [V(-0.48, 2.3, 0), V(0.48, 2.3, 0)], 0.004, R.grid, 4, G);
  }
  // tub of closed fans on the cabinet
  {
    const from = m.vertexCount;
    lathe(m, [[0.0005, 0], [0.12, 0, 's'], [0.14, 0.16, 's'], [0.132, 0.16, 's'], [0.114, 0.008, 's'], [0.0005, 0.008]], R.tub, { seg: 14, sub: 1 });
    m.transform(from, T(-0.02, K.deck + 0.5, -hd + 0.3));
  }
  // on the counter: cash box with a handle and key, calculator, a block of carrier bags on a hook
  {
    const top = K.deck + C.h;
    const TL = RT(C.x - 0.02, top, C.z - 0.12, 0, 0.18, 0);
    rbox(m, 0.3, 0.085, 0.22, 0.008, R.till, TL.clone().multiply(T(0, 0.0425, 0)), { seg: 2 });
    line(m, [V(-0.05, 0.085, 0), V(-0.05, 0.1, 0), V(0.05, 0.1, 0), V(0.05, 0.085, 0)], 0.004, R.grid, 5, TL);
    const k0 = m.vertexCount;
    lathe(m, [[0.009, 0, 's'], [0.009, 0.004, 's'], [0.0005, 0.005]], patch(R.grid), { seg: 8, sub: 1 });
    m.transform(k0, TL.clone().multiply(RT(0, 0.045, 0.11, Math.PI / 2, 0, 0)));
    rbox(m, 0.1, 0.014, 0.15, 0.004, R.calc, RT(C.x + 0.06, top + 0.012, C.z + 0.2, 0.12, -0.3, 0), { seg: 1 });
    rbox(m, 0.26, 0.34, 0.05, 0.02, R.bags, RT(C.x - C.w / 2 - 0.03, K.deck + 0.55, C.z + 0.15, 0, -Math.PI / 2, 0.04), { seg: 2 });
  }
  // the shopkeeper's stool: a moulded plastic shell with four legs and arched cut-outs
  {
    const from = m.vertexCount;
    const rings: [number, number, number, number][] = [[0, 0.36, 0.36, 0.05], [0.3, 0.31, 0.31, 0.05], [0.43, 0.285, 0.285, 0.05], [0.45, 0.27, 0.27, 0.04]];
    const skip = (c: THREE.Vector3) => { const t = Math.min(Math.abs(c.x), Math.abs(c.z)); return t < 0.09 && c.y < 0.32 - t * t * 14; };
    loftRR(m, rings, R.stool, { nCorner: 3, nW: 6, nD: 6, skip });
    loftRR(m, rings.map((r) => [r[0], r[1] - 0.008, r[2] - 0.008, r[3]] as [number, number, number, number]), R.stool, { nCorner: 3, nW: 6, nD: 6, skip, flip: true });
    capRR(m, 0.45, 0.27, 0.27, 0.04, [R.stool[0] + 150, R.stool[1] + 110, 140, 106], { nCorner: 3 });
    capRR(m, 0.442, 0.262, 0.262, 0.04, [R.stool[0] + 150, R.stool[1] + 110, 140, 106], { nCorner: 3, flip: true });
    m.transform(from, STOOL);
  }
  // the wall fan: bracket on the side beam, motor, three blades in a wire guard
  {
    const from = m.vertexCount;
    // (lathe axis y -> z: the fan blows along +z)
    const Z = (pts: ProfPt[], rect: Rect, seg: number) => { const f0 = m.vertexCount; lathe(m, pts, rect, { seg, sub: 2 }); m.transform(f0, RT(0, 0, 0, Math.PI / 2, 0, 0)); };
    Z([[0.0005, -0.2], [0.05, -0.19], [0.062, -0.12], [0.062, -0.05], [0.04, -0.03], [0.0005, -0.03]], R.fanBody, 12);
    Z([[0.0005, -0.012], [0.035, -0.012, 's'], [0.035, 0.02], [0.02, 0.03], [0.0005, 0.032]], R.fanBody, 10);
    for (let k = 0; k < 3; k++) {
      const B = RT(0, 0, 0.005, 0, 0, (k / 3) * Math.PI * 2 + 0.4);
      for (const side of [1, -1]) sheet(m, 3, 4, (u, v, out) => { const r = 0.035 + v * 0.14, wv = 0.03 + 0.05 * Math.sin(Math.PI * Math.min(1, v * 1.1 + 0.1)); const x = (u - 0.5) * 2 * wv; out.set(x, r, x * 0.45 + side * 0.0006); }, (_p, u, v) => [u, v], R.fanBlade, B, side < 0);
    }
    for (const side of [1, -1]) {
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const pts = [0.05, 0.11, 0.17, 0.2].map((r, i) => V(Math.cos(a) * r, Math.sin(a) * r, side > 0 ? 0.062 - i * i * 0.0035 : -0.035 + i * i * 0.0035));
        tube(m, pts, 0.0012, 3, patch(R.fanWire));
      }
      const rim: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; rim.push(V(Math.cos(a) * 0.2, Math.sin(a) * 0.2, side > 0 ? 0.03 : -0.004)); }
      tube(m, rim, 0.003, 4, patch(R.fanWire));
      const hub: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2; hub.push(V(Math.cos(a) * 0.05, Math.sin(a) * 0.05, side > 0 ? 0.062 : -0.035)); }
      tube(m, hub, 0.002, 3, patch(R.fanWire));
    }
    m.transform(from, FANM);
    // neck and wall bracket
    const p0 = V(0, -0.02, -0.12).applyMatrix4(FANM), p1 = V(hw - 0.06, 2.3, 0.5);
    line(m, [p0, V(p0.x + 0.04, p0.y - 0.05, p0.z), V(p1.x - 0.03, p1.y - 0.16, p1.z), p1], 0.012, R.fanBody, 6);
    rbox(m, 0.02, 0.12, 0.09, 0.004, R.fanBody, T(hw - 0.06, 2.34, 0.5), { seg: 1 });
  }
  // switch and socket on the back-right post, a conduit down to the deck
  const bx = hw - 0.062, bz = -hd + 0.11;
  for (const y of [1.52, 1.36]) rbox(m, 0.036, 0.086, 0.086, 0.006, R.box, T(bx - 0.006, y, bz + 0.03), { seg: 2 });
  rbox(m, 0.006, 0.03, 0.016, 0.002, R.clip, T(bx - 0.027, 1.52, bz + 0.03), { seg: 1 }); // rocker
  rbox(m, 0.03, 0.045, 0.045, 0.006, R.clip, T(bx - 0.036, 1.36, bz + 0.03), { seg: 1 }); // plug top
  line(m, [V(bx, 1.317, bz + 0.03), V(bx, K.deck + 0.02, bz + 0.03)], 0.01, R.conduit, 6);
  for (const y of [0.4, 0.9]) rbox(m, 0.012, 0.018, 0.036, 0.002, R.clip, T(bx - 0.004, y, bz + 0.03), { seg: 1 });
  // cables: clipped along the frame from the switch to each batten, and a drooping lead to the fan
  const cable = (pts: THREE.Vector3[], sag = 0.012, rect: Rect = R.cable) => {
    const path: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(2, Math.round(a.distanceTo(b) / 0.12));
      for (let k = 0; k < n; k++) { const t = k / n; path.push(a.clone().lerp(b, t).add(V(0, -sag * Math.sin(Math.PI * t) * Math.min(1, a.distanceTo(b)), 0))); }
      rbox(m, 0.014, 0.008, 0.014, 0.002, R.clip, T(a.x, a.y, a.z), { seg: 1 });
    }
    path.push(pts[pts.length - 1]);
    tube(m, path, 0.004, 5, patch(rect));
  };
  const up = V(bx - 0.01, 1.563, bz + 0.03), cy = K.beamY - 0.012;
  cable([up, V(bx - 0.01, cy, bz + 0.03), V(bx - 0.01, cy, 0.05), V(1.66, cy + 0.03, 0.06), V(1.64, 2.39, 0.03)]);
  cable([V(bx - 0.012, cy - 0.008, 0.045), V(0.4, cy + 0.045, 0.045), V(-0.4, cy + 0.045, 0.045), V(-0.44, 2.39, 0.03)], 0.02);
  cable([V(bx - 0.016, cy, bz + 0.06), V(1.2, cy, -hd + 0.06), V(0.12, cy, -hd + 0.06), V(0.1, cy + 0.02, -0.7), V(0.09, 2.4, -0.72)]);
  cable([V(bx - 0.014, cy - 0.006, 0.07), V(bx - 0.014, cy - 0.004, hd - 0.08), V(bx - 0.03, K.beamY + 0.13, hd + 0.02), V(1.9, K.roofY - 0.02, hd + 0.2), V(0.7, K.roofY - 0.015, 1.5), V(0.6, 3.0, 1.55)], 0.04, R.calc);
  // the fan's lead: from its plug, up the post, along the beam, down in a loop to the motor
  cable([V(bx - 0.04, 1.39, bz + 0.03), V(bx - 0.02, 1.9, bz + 0.05), V(bx - 0.02, cy - 0.02, bz + 0.07), V(bx - 0.02, cy - 0.02, 0.3), V(0, -0.06, -0.18).applyMatrix4(FANM)], 0.05, R.calc);
  return { fit: m.build(), tube: tb.build() };
}

// ---- far panels --------------------------------------------------------------------------------------

function panels(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  for (const p of kioskPanels()) {
    const r: Rect = [p.rect[0] + 1, p.rect[1] + 1, p.rect[2] - 2, p.rect[3] - 2];
    if (q === 2 && p.id === 'counter') continue;
    const nu = p.cut ? 1 : Math.max(1, Math.round(p.w / 0.6)), nv = p.cut ? 1 : 2;
    sheet(m, nu, nv, (u, v, out) => out.set((u - 0.5) * p.w, v * p.h, 0), (_p, u, v) => [u, v], r, p.M);
    if (p.cross && q === 1) sheet(m, 1, 1, (u, v, out) => out.set((u - 0.5) * p.w, v * p.h, 0), (_p, u, v) => [u, v], r, p.M.clone().multiply(RT(0, 0, 0, 0, Math.PI / 2, 0)));
  }
  return m.build();
}

// ---- light from the tubes, baked per vertex ------------------------------------------------------------

/** `klit`: how much of the battens' light reaches each vertex (0..1), for the materials' lit term. */
export function addLit(g: THREE.BufferGeometry, gain = 1): THREE.BufferGeometry {
  const P = g.attributes.position, N = g.attributes.normal;
  const out = new Float32Array(P.count);
  const samples: THREE.Vector3[] = [];
  for (const [a, b] of KIOSK_TUBES) for (const t of [0.12, 0.5, 0.88]) samples.push(a.clone().lerp(b, t));
  const p = new THREE.Vector3(), n = new THREE.Vector3(), l = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
    let e = 0;
    for (const s of samples) {
      l.subVectors(s, p);
      const d2 = l.lengthSq();
      l.normalize();
      // wrapped a little: stock is lit through gaps and by bounce off its neighbours
      e += Math.max(0, n.dot(l) * 0.8 + 0.2) / (1 + d2 / 0.55);
    }
    out[i] = Math.min(1, (e / 3) * 1.25 * gain + 0.03);
  }
  g.setAttribute('klit', new THREE.BufferAttribute(out, 1));
  return g;
}

/** the fascia print is lit by its floodlights: the same term, set by hand */
export function signLit(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const P = g.attributes.position, N = g.attributes.normal, L = g.attributes.klit as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) if (P.getY(i) > K.beamY - 0.1 && P.getZ(i) > hd + 0.08 && N.getZ(i) > 0.9 && P.getY(i) < K.roofY + 0.2) L.setX(i, 0.5 + 0.3 * (P.getY(i) - 2.4) / 0.7);
  return g;
}

// ---- assembly ----------------------------------------------------------------------------------------

export interface KioskGeometry {
  frame: THREE.BufferGeometry; glass: THREE.BufferGeometry; fit: THREE.BufferGeometry; tube: THREE.BufferGeometry;
  /** printed stock (`kgoods`); empty beyond LOD 0 */
  goods: THREE.BufferGeometry;
  /** soft stock (`ksoft`); empty beyond LOD 0 */
  soft: THREE.BufferGeometry;
  /** plush (`ksoft` with the fur tile); empty beyond LOD 0 */
  plush: THREE.BufferGeometry;
  /** painted panels (`klod`); empty at LOD 0 */
  panels: THREE.BufferGeometry;
}
const cache = new Map<string, KioskGeometry>();
export function kioskGeometry(q: Q, variant = VAR): KioskGeometry {
  useVariant(variant);
  const key = VAR + ':' + q;
  let s = cache.get(key);
  if (s) return s;
  const f = frame(q), ft = fittings(q);
  const bins: Bins = { A: new Mesher(), S: new Mesher(), P: new Mesher() };
  if (q === 0) for (const it of kioskLayout()) addItem(bins, it);
  s = {
    frame: signLit(addLit(f.frame)), glass: f.glass, fit: addLit(ft.fit), tube: ft.tube,
    goods: addLit(bins.A.build()), soft: addLit(bins.S.build()), plush: addLit(bins.P.build()),
    panels: addLit(q === 0 ? new Mesher().build() : panels(q)),
  };
  cache.set(key, s);
  return s;
}

/** Geometry of a board of loose items (the workshop's design boards). */
export function kioskItemsGeometry(items: Item[]): { goods: THREE.BufferGeometry; soft: THREE.BufferGeometry; plush: THREE.BufferGeometry } {
  const bins: Bins = { A: new Mesher(), S: new Mesher(), P: new Mesher() };
  for (const it of items) addItem(bins, it);
  const flat = (g: THREE.BufferGeometry) => { g.setAttribute('klit', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; };
  return { goods: flat(bins.A.build()), soft: flat(bins.S.build()), plush: flat(bins.P.build()) };
}

// The stock is lit by the battens through one shared uniform: emitted = albedo x uKLit x klit.
const KLIT = { value: new THREE.Vector3(0.1, 0.1, 0.1) };
const LIT_DAY = 0.16, LIT_NIGHT = 0.46;
/** the battens' lit term (emitted = albedo x uKLit x klit) on any material whose geometry has `klit` */
export function lit<M extends THREE.MeshStandardMaterial>(m: M): M {
  if (m.userData.klit) return m;
  m.userData.klit = true;
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uKLit = KLIT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float klit;\nvarying float vKlit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKlit = klit;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uKLit;\nvarying float vKlit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uKLit * vKlit;');
  };
  m.customProgramCacheKey = () => prevKey() + '|klit';
  return m;
}

let glassMat: THREE.MeshStandardMaterial | null = null, tubeMat: THREE.MeshStandardMaterial | null = null, panelMat: THREE.MeshStandardMaterial | null = null;
export const kioskMaterials = {
  frame: (q: Q) => lit(objectMaterial({ set: 'kiosk', finish: 'powder', level: q, detailStrength: 0.6, farRoughness: 0.6 })),
  fit: (q: Q) => lit(objectMaterial({ set: 'kfit', finish: 'plastic', level: q, detailStrength: 0.4, farRoughness: 0.55 })),
  goods: (q: Q) => lit(objectMaterial({ set: 'kgoods', finish: 'plastic', level: q, detailStrength: 0.12, detailRough: 0.1, farRoughness: 0.4 })),
  soft: (q: Q) => lit(objectMaterial({ set: 'ksoft', finish: 'cloth', level: q, detailStrength: 0.6, detailRough: 0.2, farRoughness: 0.8, side: THREE.DoubleSide })),
  plush: (q: Q) => lit(objectMaterial({ set: 'ksoft', finish: 'fur', level: q, detailStrength: 1.3, detailRough: 0.3, farRoughness: 0.95 })),
  panels: () => {
    if (!panelMat) {
      const t = loadTexture('/textures/objects/klod_a.webp');
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      releaseAfterUpload(t);
      panelMat = lit(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.6, metalness: 0, side: THREE.DoubleSide }));
      panelMat.name = 'obj:klod';
    }
    return panelMat;
  },
};

/**
 * The kiosk as three levels. setNight(true) turns the battens up (the tubes are on by day as well,
 * as on the street) and raises the light they throw on the stock; KIOSK_LIGHTS lists where real
 * lights may be added for a kiosk the player is standing at.
 */
export function buildKiosk(variant = 0): DetailObject {
  useVariant(variant);
  const v = VAR;
  glassMat ??= new THREE.MeshStandardMaterial({ color: '#b9c8c6', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
  tubeMat ??= new THREE.MeshStandardMaterial({ color: '#f3f5f8', emissive: '#f2f6ff', emissiveIntensity: 1.1, roughness: 0.4 });
  tubeMat.name = 'obj:kioskTube';
  const lod = (q: Q) => {
    const s = kioskGeometry(q, v), M = kioskMaterials;
    const parts: Part[] = [
      { name: 'kioskFrame', geometry: s.frame, material: M.frame(q) },
      { name: 'kioskFit', geometry: s.fit, material: M.fit(q) },
      { name: 'kioskGoods', geometry: s.goods, material: M.goods(q) },
      { name: 'kioskSoft', geometry: s.soft, material: M.soft(q) },
      { name: 'kioskPlush', geometry: s.plush, material: M.plush(q) },
      { name: 'kioskPanels', geometry: s.panels, material: M.panels() },
      { name: 'kioskTube', geometry: s.tube, material: tubeMat!, castShadow: false },
      { name: 'kioskGlass', geometry: s.glass, material: glassMat!, castShadow: false },
    ];
    return new ObjectLod(parts.filter((p) => triCount(p.geometry) > 0));
  };
  const obj: DetailObject = {
    lods: [lod(0), lod(1), lod(2)],
    lodDistances: [12, 45],
    setNight(night: boolean) {
      const k = night ? LIT_NIGHT : LIT_DAY;
      KLIT.value.set(k, k * 0.98, k * 0.93);
      tubeMat!.emissiveIntensity = night ? 1.45 : 1.1;
    },
  };
  obj.setNight(false);
  return obj;
}
