import * as THREE from 'three';
import { hexBolt, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, T, type DetailObject, type Part, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * A Pagoda St street-market kiosk packed with souvenirs, from the 2025 photographs
 * (docs/objects/REFS.md, object 6): square steel posts in worn grey-white paint on a raised dark
 * deck, a ring beam, a clerestory of glass under a flat roof that oversails the front, a long
 * fascia sign leaning out over the opening with floodlights above it and the red unit plate
 * beside it; inside, slat walls hung solid with carded goods on hooks; out front under the
 * canopy, white tiered racks of small boxes and a table stacked with boxed sweets.
 * Every card and box is its own piece of geometry with a face from the goods atlas (64 invented
 * packs: no real brand); at the far level a wall of cards is one quad showing the atlas itself.
 *
 * Local frame: centre of the floor plan at the origin, the open front faces +z, x along the street.
 * Triangles: LOD 0 / 1 / 2 measured on the sheet and in docs/objects/REFS.md.
 * Textures: `kiosk` (structure) and `kgoods` (packs), each albedo, normal, ORM at 1024; shared
 * powder-coat and plastic detail tiles; the clerestory glass has no texture.
 */
export const KIOSK = { W: 4.2, D: 2.4, deck: 0.12, post: 0.1, beamY: 2.42, roofY: 3.05 };
export const KIOSK_RECTS = {
  post: [0, 0, 256, 512],
  beam: [260, 0, 764, 60],
  fascia: [260, 64, 764, 60],
  sign: [260, 128, 764, 140],
  signBack: [260, 272, 380, 60],
  rack: [644, 272, 380, 120],
  shelf: [644, 396, 380, 116],
  deck: [0, 516, 512, 300],
  deckEdge: [0, 820, 512, 40],
  bolt: [0, 864, 64, 64],
  lamp: [68, 864, 200, 64],
  arm: [272, 864, 240, 40],
  roof: [516, 516, 508, 200],
  table: [516, 720, 250, 150],
  soffit: [770, 720, 254, 60],
  plate: [770, 784, 120, 44],
  tag: [894, 784, 130, 60],
  slat: [516, 874, 508, 150],
  mullion: [0, 932, 512, 40],
} satisfies Record<string, Rect>;

/** goods atlas: 8 x 8 packs of 128 px; pack 63 is plain white (hooks, blanks) */
export const packCell = (i: number): Rect => [(i % 8) * 128 + 2, Math.floor(i / 8) * 128 + 2, 124, 124];
const packEdge = (i: number): Rect => [(i % 8) * 128 + 4, Math.floor(i / 8) * 128 + 4, 4, 4];
const packBand = (i: number): Rect => [(i % 8) * 128 + 2, Math.floor(i / 8) * 128 + 98, 124, 28];

type Q = 0 | 1 | 2;
const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Box with chosen atlas rects on its front (+z) and top faces; `faces` limits what is built. */
function pack(m: Mesher, w: number, h: number, d: number, M: THREE.Matrix4, front: Rect, top: Rect, side: Rect, faces: 'all' | 'front' | 'frontTop' = 'all') {
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x * w / 2, y * h / 2, z * d / 2).applyMatrix4(M);
  m.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), front);
  if (faces === 'front') return;
  m.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), top);
  if (faces === 'frontTop') return;
  m.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), side);
  m.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), side);
  m.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), side);
}

/** A slat wall hung with carded goods: `cols` x `rows` cards on hooks, facing +z of M. */
function cardWall(m: Mesher, q: Q, M: THREE.Matrix4, width: number, y0: number, y1: number, seed: number) {
  const pitchX = 0.088, pitchY = 0.118, cw = 0.074, ch = 0.104;
  const cols = Math.floor(width / pitchX), rows = Math.floor((y1 - y0) / pitchY);
  if (q === 2) {
    // far: the atlas is a wall of packs already
    const a = new THREE.Vector3(-width / 2, y0, 0.03).applyMatrix4(M), b = new THREE.Vector3(width / 2, y0, 0.03).applyMatrix4(M);
    const c = new THREE.Vector3(width / 2, y1, 0.03).applyMatrix4(M), d = new THREE.Vector3(-width / 2, y1, 0.03).applyMatrix4(M);
    m.quad(a, b, c, d, [0, 0, 1024, 1024 * Math.min(1, ((y1 - y0) / width) * (8 / 8))]);
    return;
  }
  for (let r = 0; r < rows; r++) {
    // each hook carries one design, three or four hooks in a run share it, as stock is hung
    for (let c = 0; c < cols; c++) {
      const run = Math.floor((c + rnd(seed + r * 7.3) * 4) / (3 + Math.floor(rnd(seed + r) * 2)));
      const design = Math.floor(rnd(seed + r * 31.7 + run * 5.1) * 63);
      const depth = 1 + Math.floor(rnd(seed + r * 3.3 + c * 9.1) * 4); // cards left on the hook
      if (rnd(seed + r * 13.1 + c * 17.9) < 0.035) continue; // sold out
      const x = -width / 2 + (c + 0.5) * pitchX + (rnd(seed + c * 1.7 + r) - 0.5) * 0.006;
      const y = y1 - (r + 0.5) * pitchY;
      const z = 0.012 + depth * 0.007;
      // hung cards swing a little out at the bottom and are never quite square
      const tilt = -0.03 - rnd(seed + c * 2.9 + r * 4.1) * 0.05, roll = (rnd(seed + c * 6.1 + r * 2.3) - 0.5) * 0.07;
      const C = M.clone().multiply(RT(x, y, z, tilt, 0, roll));
      pack(m, cw, ch, q === 0 ? 0.006 * depth : 0.004, C, packCell(design), packEdge(design), packEdge(design), q === 0 ? 'all' : 'front');
      if (q === 0) pack(m, 0.003, 0.003, z + 0.012, M.clone().multiply(T(x, y + ch / 2 - 0.012, (z + 0.012) / 2)), packEdge(63), packEdge(63), packEdge(63), 'frontTop');
    }
  }
}

/** White tiered display rack: four raked shelves of boxes and three steps of standing packs above. */
function rack(m: Mesher, g: Mesher, q: Q, M: THREE.Matrix4, seed: number) {
  const R = KIOSK_RECTS, W = 1.02, D = 0.5;
  if (q === 2) {
    rbox(m, W, 1.5, D, 0.002, R.rack, M.clone().multiply(T(0, 0.75, 0)), { seg: 1 });
    return;
  }
  // frame: four legs, perimeter rails per shelf
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rbox(m, 0.025, sz > 0 ? 1.02 : 1.52, 0.025, 0.003, R.rack, M.clone().multiply(T(sx * (W / 2 - 0.0125), (sz > 0 ? 1.02 : 1.52) / 2, sz * (D / 2 - 0.0125))), { seg: 1 });
  const levels = [0.2, 0.46, 0.72, 0.98];
  levels.forEach((y, li) => {
    const S = M.clone().multiply(RT(0, y, 0, 0.26, 0, 0));
    rbox(m, W - 0.05, 0.012, D + 0.02, 0.002, R.shelf, S, { seg: 1 });
    rbox(m, W - 0.05, 0.035, 0.008, 0.002, R.rack, S.clone().multiply(T(0, 0.018, D / 2 + 0.006)), { seg: 1 }); // lip
    if (q === 0 && li % 2 === 0) g.quad(new THREE.Vector3(-0.09, -0.012, D / 2 + 0.0105).applyMatrix4(S), new THREE.Vector3(0.09, -0.012, D / 2 + 0.0105).applyMatrix4(S), new THREE.Vector3(0.09, 0.05, D / 2 + 0.0105).applyMatrix4(S), new THREE.Vector3(-0.09, 0.05, D / 2 + 0.0105).applyMatrix4(S), R.tag);
    // boxes lying on the raked shelf: 9 across, 4 deep, stacked one to three high
    const bw = 0.098, bd = 0.108, bh = 0.034;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) {
      const design = Math.floor(rnd(seed + li * 11 + Math.floor(c / 3) * 3.7 + r * 0.01) * 63);
      const n = rnd(seed + li + r * 5.5 + c * 3.1) < 0.06 ? 0 : 1 + Math.floor(rnd(seed + li * 2 + r + c * 7.7) * 2.4);
      for (let k = 0; k < n; k++) {
        const B = S.clone().multiply(RT(-0.44 + c * 0.11 + (rnd(seed + c + r + k) - 0.5) * 0.008, 0.006 + bh / 2 + k * bh, -D / 2 + 0.07 + r * 0.118, 0, (rnd(seed + c * 2 + r * 3 + k * 5) - 0.5) * 0.12, 0));
        pack(g, bw, bh, bd, B, packBand(design), packCell(design), packEdge(design), q === 0 ? 'all' : 'frontTop');
      }
    }
  });
  // stepped top: three steps at the back half, standing packs leaning back
  for (let s = 0; s < 3; s++) {
    const y = 1.14 + s * 0.13, z = 0.02 - s * 0.085;
    rbox(m, W - 0.05, 0.012, 0.1, 0.002, R.shelf, M.clone().multiply(T(0, y, z)), { seg: 1 });
    for (let c = 0; c < 10; c++) {
      if (rnd(seed + s * 9 + c * 4.4) < 0.05) continue;
      const design = Math.floor(rnd(seed + 50 + s * 13 + Math.floor(c / 2) * 2.3) * 63);
      const B = M.clone().multiply(RT(-0.44 + c * 0.098, y + 0.006 + 0.052, z - 0.01, -0.16, (rnd(seed + c + s) - 0.5) * 0.1, 0));
      pack(g, 0.088, 0.104, 0.03, B, packCell(design), packEdge(design), packEdge(design), q === 0 ? 'all' : 'frontTop');
    }
  }
}

function structure(q: Q): { frame: THREE.BufferGeometry; goods: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const m = new Mesher(), g = new Mesher(), gl = new Mesher();
  const R = KIOSK_RECTS, K = KIOSK, hw = K.W / 2, hd = K.D / 2;
  const I = new THREE.Matrix4();
  const seg = q === 0 ? 2 : 1;
  // deck: boards on joists, a kerb board round the edge; it runs 0.9 m out in front under the canopy
  const dz0 = -hd - 0.06, dz1 = hd + 0.9;
  m.quad(new THREE.Vector3(-hw - 0.1, K.deck, dz1), new THREE.Vector3(hw + 0.1, K.deck, dz1), new THREE.Vector3(hw + 0.1, K.deck, dz0), new THREE.Vector3(-hw - 0.1, K.deck, dz0), R.deck);
  m.quad(new THREE.Vector3(-hw - 0.1, 0, dz1), new THREE.Vector3(hw + 0.1, 0, dz1), new THREE.Vector3(hw + 0.1, K.deck, dz1), new THREE.Vector3(-hw - 0.1, K.deck, dz1), R.deckEdge);
  for (const s of [-1, 1]) m.quad(new THREE.Vector3(s * (hw + 0.1), 0, s > 0 ? dz1 : dz0), new THREE.Vector3(s * (hw + 0.1), 0, s > 0 ? dz0 : dz1), new THREE.Vector3(s * (hw + 0.1), K.deck, s > 0 ? dz0 : dz1), new THREE.Vector3(s * (hw + 0.1), K.deck, s > 0 ? dz1 : dz0), R.deckEdge);
  // posts and ring beam
  const ph = K.beamY - K.deck;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    rbox(m, K.post, ph, K.post, q === 2 ? 0.001 : 0.006, R.post, T(sx * hw, K.deck + ph / 2, sz * hd), { seg });
    if (q === 0) {
      // base plate with four fixings into the deck
      rbox(m, 0.18, 0.008, 0.18, 0.001, R.signBack, T(sx * hw, K.deck + 0.004, sz * hd), { seg: 1 });
      for (const bx of [-1, 1]) for (const bz of [-1, 1]) hexBolt(m, 0.013, 0.006, R.bolt, T(sx * hw + bx * 0.07, K.deck + 0.008, sz * hd + bz * 0.07), { washer: 0.011 });
    }
  }
  for (const sz of [-1, 1]) rbox(m, K.W + K.post, 0.12, K.post, 0.004, R.beam, T(0, K.beamY + 0.06, sz * hd), { seg: 1 });
  for (const sx of [-1, 1]) rbox(m, K.post, 0.12, K.D - K.post, 0.004, R.beam, T(sx * hw, K.beamY + 0.06, 0), { seg: 1 });
  // clerestory: mullions and glass between ring beam and roof
  const cy0 = K.beamY + 0.12, cy1 = K.roofY;
  if (q < 2) {
    for (let i = 0; i <= 4; i++) for (const sz of [-1, 1]) rbox(m, 0.04, cy1 - cy0, 0.04, 0.002, R.mullion, T(-hw + (i / 4) * K.W, (cy0 + cy1) / 2, sz * hd), { seg: 1 });
    for (let i = 1; i < 2; i++) for (const sx of [-1, 1]) rbox(m, 0.04, cy1 - cy0, 0.04, 0.002, R.mullion, T(sx * hw, (cy0 + cy1) / 2, 0), { seg: 1 });
  }
  const pane = (a: THREE.Vector3, b: THREE.Vector3) => gl.quad(a.clone().setY(cy0), b.clone().setY(cy0), b.clone().setY(cy1), a.clone().setY(cy1), [0, 0, 8, 8]);
  pane(new THREE.Vector3(-hw, 0, hd), new THREE.Vector3(hw, 0, hd));
  pane(new THREE.Vector3(hw, 0, -hd), new THREE.Vector3(-hw, 0, -hd));
  pane(new THREE.Vector3(hw, 0, hd), new THREE.Vector3(hw, 0, -hd));
  pane(new THREE.Vector3(-hw, 0, -hd), new THREE.Vector3(-hw, 0, hd));
  // roof: a flat deck with a fascia, oversailing 0.75 m at the front; soffit under the canopy
  const rz0 = -hd - 0.2, rz1 = hd + 0.75, rc = (rz0 + rz1) / 2, rl = rz1 - rz0;
  rbox(m, K.W + 0.5, 0.1, rl, q === 2 ? 0.001 : 0.006, R.roof, T(0, K.roofY + 0.05, rc), { seg: 1 });
  // fascia sign: leans out over the opening, on two brackets; the unit plate beside it
  const SG = RT(0, 2.76, hd + 0.2, 0.24, 0, 0);
  rbox(m, K.W + 0.1, 0.03, 0.72, 0.003, R.signBack, SG.clone().multiply(RT(0, 0, -0.016, Math.PI / 2, 0, 0)), { seg: 1 });
  m.quad(new THREE.Vector3(-hw - 0.05, -0.36, 0.0005).applyMatrix4(SG), new THREE.Vector3(hw + 0.05, -0.36, 0.0005).applyMatrix4(SG), new THREE.Vector3(hw + 0.05, 0.36, 0.0005).applyMatrix4(SG), new THREE.Vector3(-hw - 0.05, 0.36, 0.0005).applyMatrix4(SG), R.sign);
  if (q < 2) {
    m.quad(new THREE.Vector3(hw - 0.62, 3.07, rz1 + 0.001), new THREE.Vector3(hw - 0.3, 3.07, rz1 + 0.001), new THREE.Vector3(hw - 0.3, 3.135, rz1 + 0.001), new THREE.Vector3(hw - 0.62, 3.135, rz1 + 0.001), R.plate);
    // three floodlights on swan arms over the sign
    for (const x of [-1.4, 0, 1.4]) {
      const from = m.vertexCount;
      const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0, K.roofY + 0.1, rz1 - 0.1), new THREE.Vector3(0, K.roofY + 0.32, rz1 + 0.05), new THREE.Vector3(0, K.roofY + 0.36, rz1 + 0.4), new THREE.Vector3(0, K.roofY + 0.3, rz1 + 0.55)]).getSpacedPoints(q === 0 ? 12 : 5);
      sweepYZ(m, path, roundSection(0.011, q === 0 ? 8 : 4), R.arm, { caps: false });
      rbox(m, 0.3, 0.05, 0.16, 0.012, R.lamp, RT(0, K.roofY + 0.27, rz1 + 0.6, 0.5, 0, 0), { seg });
      m.transform(from, T(x, 0, 0));
    }
  }
  // slat walls: the back and the left side
  const BACK = T(0, 0, -hd + 0.05), LEFT = RT(-hw + 0.05, 0, 0, 0, Math.PI / 2, 0);
  const wallY0 = K.deck + 0.55, wallY1 = K.beamY - 0.04;
  for (const [M, w] of [[BACK, K.W - K.post], [LEFT, K.D - K.post]] as const) {
    const a = new THREE.Vector3(-w / 2, K.deck, 0).applyMatrix4(M), b = new THREE.Vector3(w / 2, K.deck, 0).applyMatrix4(M), c = new THREE.Vector3(w / 2, K.beamY, 0).applyMatrix4(M), d = new THREE.Vector3(-w / 2, K.beamY, 0).applyMatrix4(M);
    m.quad(a, b, c, d, R.slat);
    m.quad(b.clone().addScaledVector(new THREE.Vector3(0, 0, -0.04).applyMatrix4(new THREE.Matrix4().extractRotation(M)), 1), a.clone().addScaledVector(new THREE.Vector3(0, 0, -0.04).applyMatrix4(new THREE.Matrix4().extractRotation(M)), 1), d.clone().addScaledVector(new THREE.Vector3(0, 0, -0.04).applyMatrix4(new THREE.Matrix4().extractRotation(M)), 1), c.clone().addScaledVector(new THREE.Vector3(0, 0, -0.04).applyMatrix4(new THREE.Matrix4().extractRotation(M)), 1), R.signBack);
    cardWall(g, q, M, w - 0.06, wallY0, wallY1, w * 10);
  }
  // counter cupboards under the cards
  rbox(m, K.W - 0.3, 0.5, 0.4, q === 2 ? 0.001 : 0.004, R.table, T(0, K.deck + 0.25, -hd + 0.27), { seg: 1 });
  // out front: two racks and a table of stacked boxes
  rack(m, g, q, T(-1.35, K.deck, hd + 0.42), 3);
  rack(m, g, q, T(-0.22, K.deck, hd + 0.5), 17);
  const TB = T(1.25, K.deck, hd + 0.35);
  if (q === 2) rbox(m, 0.9, 1.0, 0.6, 0.002, R.table, TB.clone().multiply(T(0, 0.5, 0)), { seg: 1 });
  else {
    rbox(m, 0.9, 0.03, 0.6, 0.003, R.table, TB.clone().multiply(T(0, 0.735, 0)), { seg: 1 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rbox(m, 0.03, 0.72, 0.03, 0.003, R.rack, TB.clone().multiply(T(sx * 0.42, 0.36, sz * 0.27)), { seg: 1 });
    for (let c = 0; c < 6; c++) for (let r = 0; r < 4; r++) {
      const design = 8 + ((c >> 1) * 5 + (r >> 1) * 3) % 20;
      const n = 2 + Math.floor(rnd(c * 3.3 + r * 7.1) * 3);
      for (let k = 0; k < n; k++) pack(g, 0.132, 0.058, 0.132, TB.clone().multiply(RT(-0.36 + c * 0.144, 0.75 + 0.029 + k * 0.058, -0.21 + r * 0.142, 0, (rnd(c + r * 2 + k * 9) - 0.5) * 0.1, 0)), packBand(design), packCell(design), packEdge(design), q === 0 ? 'all' : 'frontTop');
    }
  }
  void I;
  return { frame: m.build(), goods: g.build(), glass: gl.build() };
}

const cache = new Map<Q, ReturnType<typeof structure>>();
export function kioskGeometry(q: Q) {
  let s = cache.get(q);
  if (!s) cache.set(q, (s = structure(q)));
  return s;
}

let glassMat: THREE.MeshStandardMaterial | null = null;
export function buildKiosk(): DetailObject {
  glassMat ??= new THREE.MeshStandardMaterial({ color: '#b9c8c6', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
  const lod = (q: Q) => {
    const s = kioskGeometry(q);
    const parts: Part[] = [
      { name: 'kioskFrame', geometry: s.frame, material: objectMaterial({ set: 'kiosk', finish: 'powder', level: q, detailStrength: 0.6, farRoughness: 0.6 }) },
      { name: 'kioskGoods', geometry: s.goods, material: objectMaterial({ set: 'kgoods', finish: 'plastic', level: q, detailStrength: 0.25, detailRough: 0.15, farRoughness: 0.4 }) },
      { name: 'kioskGlass', geometry: s.glass, material: glassMat!, castShadow: false },
    ];
    return new ObjectLod(parts);
  };
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [16, 50], setNight() {} };
}
