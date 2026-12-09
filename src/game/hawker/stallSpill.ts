// What spills out of a Maxwell stall into the aisle (2024 photographs (02), (04), (05), (07), (08)):
// stacked drink crates and bottled-water packs, young coconuts heaped on a crate, sugarcane bundles
// against the pilaster, styrofoam fish boxes, cartons, a wheeled shopping trolley, a flat hand
// truck with cartons, black bin bags, stacked stools and a cool box. Shut stalls collect it too.
// Third pass, the one-off things at the fronts (2024 (05), (07), (08), (09)): handwritten cardboard
// signs propped against the counter or taped to a shutter, woven rice sacks, red mesh and clear
// plastic produce bags, a mop standing in its wringer bucket.
//
// `spillPlan(U)` decides (pure data, from the unit's seed and trade); `emitSpillFar()` draws plain
// coloured blocks in the hall's zone meshes; `makeSpillKit()` / `dressSpill()` draw the close-up
// versions through the dressing's instancer. Stall-local axes as in stallBay.ts: x along the front,
// z toward the aisle (front line z = 0), y up from the floor.
//
// Triangles, near / far: crate 140 (+ 24 bottle tops at the top of a stack, 576) / 12; water pack
// 790 / 12; coconut 80 each (12 to 30 a heap) / 24 a heap; cane bundle 300 / 12; styro box 150 / 12;
// carton 12 / 12; trolley bag 620 / 24; hand truck 520 / 36; bin bag 140 / 12; cool box 260 / 12.
// No textures of its own.
import * as THREE from 'three';
import { canvasTex, rand } from '../hawkerArt';
import { MX_SLOT_W, type MaxwellUnit } from '../maxwellStalls';
import * as G from './propGeo';
import type { PropMats } from './propMats';
import type { ScatterOpts } from './scatter';

const SW = MX_SLOT_W;

export type SpillKind = 'crates' | 'water' | 'coconuts' | 'cane' | 'styro' | 'cartons' | 'trolleyBag' | 'handTruck' | 'binBags' | 'stools' | 'coolBox' | 'cardSign' | 'riceSack' | 'produce' | 'mop';
export interface SpillItem {
  kind: SpillKind;
  x: number;
  z: number;
  ry: number;
  /** how many (stack height, heap size, bags) */
  n: number;
  /** a colour choice, per kind */
  c: number;
}

const DRINKS = new Set(['kopi', 'toast', 'sugarcane', 'coconut', 'fridge_drinks', 'shaved_ice']);
const WET = new Set(['oyster', 'soup_pot', 'porridge', 'noodle', 'trays', 'steamer']);
const RICE = new Set(['chicken', 'padang', 'biryani', 'trays', 'porridge', 'wok']);

/** weights per kind for a trade (open stalls); shut stalls get the storage things */
function weights(pk: string, closed: boolean): [SpillKind, number][] {
  if (closed) return [['cartons', 3], ['crates', 2], ['stools', 2], ['binBags', 1.5], ['handTruck', 1], ['styro', 1], ['trolleyBag', 1], ['cardSign', 2.4], ['mop', 1.2], ['riceSack', 0.8]];
  const w: [SpillKind, number][] = [['cartons', 2], ['binBags', 1.6], ['trolleyBag', 1.2], ['stools', 1], ['handTruck', 0.6], ['crates', 1], ['water', 0.6], ['cardSign', 1.4], ['produce', 1.3], ['mop', 0.9]];
  if (RICE.has(pk)) w.push(['riceSack', 3]);
  if (!DRINKS.has(pk)) w.push(['produce', 1.2]);
  if (DRINKS.has(pk)) w.push(['crates', 4], ['water', 3], ['coolBox', 1.5]);
  if (pk === 'coconut') w.push(['coconuts', 12]);
  if (pk === 'sugarcane') w.push(['cane', 12], ['coolBox', 1]);
  if (pk === 'fridge_drinks' || pk === 'kopi') w.push(['coconuts', 1.2]);
  if (WET.has(pk)) w.push(['styro', 2.5]);
  return w;
}

/**
 * Per bay: 0 to 3 things outside the front. Slots keep clear of the queue pole and the drum and tubs
 * of bayPlan() (stallBay.ts), and of the chairs fixturePlan() puts outside shut stalls.
 * queueSide: the side of the counter where the queue pole stands (+1 or -1), or 0 if there is none.
 */
export function spillPlan(U: MaxwellUnit, queueSide: number, drum: boolean, tubs: boolean): SpillItem[] {
  const r = rand(U.seed * 197 + 31);
  const pk = U.def.props;
  const out: SpillItem[] = [];
  const W = weights(pk, U.closed);
  const total = W.reduce((a, [, w]) => a + w, 0);
  const pick = (): SpillKind => {
    let t = r() * total;
    for (const [k, w] of W) if ((t -= w) <= 0) return k;
    return W[0][0];
  };
  // slots: the free side of the front (away from the queue), out by the pilaster, and further out
  const free = queueSide ? -queueSide : r() < 0.5 ? -1 : 1;
  const slots: [number, number][] = U.closed
    ? [[0.9, 0.32], [-0.95, 0.3]]
    : [
        [free * (SW / 2 - 0.36), drum ? 0.86 : 0.34],
        [free * (SW / 2 - 0.02), 0.32],
        [-free * (SW / 2 - 0.12), tubs ? 0.75 : 0.36],
      ];
  // how much: trades that sell drinks and coconuts pile the most; a third of shut stalls have nothing
  // (2024 (02), (05), (07), (08): something stands outside nearly every stall, most outside the drinks stalls)
  // a named stall keeps its front clear for its queue
  const want = U.hero ? 0 : U.closed ? (r() < 0.25 ? 0 : 1 + (r() < 0.45 ? 1 : 0)) : DRINKS.has(pk) ? 2 + Math.floor(r() * 1.8) : 1 + Math.floor(r() * 1.9);
  const specialFirst = pk === 'coconut' || pk === 'sugarcane';
  for (let i = 0; i < Math.min(want, slots.length); i++) {
    let kind = i === 0 && specialFirst && !U.closed ? (pk === 'coconut' ? 'coconuts' : 'cane') : pick();
    // nothing tall out by the pilaster but canes; nothing big by the queue side
    if (i === 1 && (kind === 'handTruck' || kind === 'coconuts')) kind = 'cartons';
    if (i === 2 && kind === 'handTruck') kind = 'binBags';
    const [x, z] = slots[i];
    const n = kind === 'cardSign' ? (U.closed ? 1 : 0) : kind === 'riceSack' ? 1 + Math.floor(r() * 3) : kind === 'produce' ? 2 + Math.floor(r() * 3) : kind === 'crates' ? 2 + Math.floor(r() * 4) : kind === 'water' ? 2 + Math.floor(r() * 3) : kind === 'coconuts' ? 14 + Math.floor(r() * 16) : kind === 'styro' ? 1 + Math.floor(r() * 3) : kind === 'cartons' ? 1 + Math.floor(r() * 3) : kind === 'binBags' ? 1 + Math.floor(r() * 2) : kind === 'stools' ? 3 + Math.floor(r() * 5) : 1;
    out.push({ kind, x: x + (r() - 0.5) * 0.08, z: z + (r() - 0.5) * 0.08, ry: (r() - 0.5) * 0.35 + (kind === 'trolleyBag' ? (r() - 0.5) * 2 : 0), n, c: Math.floor(r() * 16) });
  }
  return out;
}

const CRATE = ['#f2b705', '#2e7d32', '#c62828', '#1e5cb0', '#2a2a2a'];
const BAG = ['#d0467e', '#9a2238', '#27436e', '#5a4a8a', '#3e6b3a'];
const COOL = ['#c62828', '#1e5cb0', '#2e8a5a'];
const STOOL = ['#c8261f', '#1f5fb0', '#e0a400'];
/** woven sack print bands (plain colours: no brand marks) */
const SACK = ['#2e7d32', '#c62828', '#1e5cb0', '#b8860b'];
/** the handwritten notes on the cardboard signs: invented, the kind of thing written at hawker stalls */
const NOTES: [string, string][] = [
  ['今日休息', 'CLOSED TODAY'],
  ['卖完', 'SOLD OUT'],
  ['暂停营业', 'CLOSED 2 WEEKS'],
  ['请排队', 'PLS Q HERE'],
  ['5分钟回来', 'BACK 5 MIN'],
  ['星期一休息', 'CLOSED MON'],
  ['只收现金', 'CASH ONLY'],
  ['招聘', 'HELPER WANTED'],
];
export const CARD_NOTES = NOTES.length;

// ------------------------------------------------------------------ far
/** Plain coloured blocks for the far level (one vertex-coloured material per zone). */
export function emitSpillFar(add: (geo: THREE.BufferGeometry, colour: string, local: THREE.Matrix4) => void, items: SpillItem[]) {
  const M = (x: number, y: number, z: number, ry: number) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  for (const it of items) {
    const m = M(it.x, 0, it.z, it.ry);
    const box = (w: number, h: number, d: number, col: string, y = h / 2, dx = 0, dz = 0) => add(new THREE.BoxGeometry(w, h, d).translate(dx, y, dz), col, m.clone());
    switch (it.kind) {
      case 'crates': box(0.4, 0.28 * it.n, 0.3, CRATE[it.c % CRATE.length]); break;
      case 'water': box(0.4, 0.22 * it.n, 0.27, '#cfe3ef'); break;
      case 'coconuts':
        box(0.4, 0.28, 0.3, CRATE[it.c % CRATE.length]);
        add(new THREE.SphereGeometry(0.3, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 0.8).translate(0, 0.28, 0), '#6f8f2a', m.clone());
        break;
      case 'cane': box(0.22, 1.8, 0.18, '#5b3b3a', 0.9); break;
      case 'styro': box(0.55, 0.3 * it.n, 0.38, '#f1f1ec'); break;
      case 'cartons': box(0.42, 0.3 * it.n, 0.32, '#a8814f'); break;
      case 'trolleyBag': box(0.34, 0.55, 0.22, BAG[it.c % BAG.length], 0.42); box(0.3, 0.12, 0.28, '#222222', 0.08); break;
      case 'handTruck': box(0.9, 0.12, 0.6, '#3a6fb0', 0.1); box(0.42, 0.6, 0.32, '#a8814f', 0.46, 0.15); break;
      case 'binBags': box(0.5, 0.42 + 0.1 * it.n, 0.42, '#161616', (0.42 + 0.1 * it.n) / 2); break;
      case 'stools': box(0.32, 0.44 + 0.13 * (it.n - 1), 0.32, STOOL[it.c % STOOL.length], (0.44 + 0.13 * (it.n - 1)) / 2); break;
      case 'coolBox': box(0.6, 0.42, 0.4, COOL[it.c % COOL.length]); break;
      case 'cardSign': if (it.n === 1 && it.c % 3 === 0) box(0.38, 0.6, 0.01, '#b08a58', 1.35, 0, -it.z - 0.03); else box(0.38, 0.55, 0.02, '#b08a58', 0.3, 0, -0.1); break;
      case 'riceSack': box(0.5, 0.26 * it.n, 0.36, '#e8e4d8'); break;
      case 'produce': box(0.45, 0.3, 0.32, it.c % 2 ? '#a8322a' : '#7aa24a'); break;
      case 'mop': box(0.36, 0.3, 0.28, '#e3b51c'); box(0.03, 1.3, 0.03, '#9a9c9e', 0.65); break;
    }
  }
}

// ------------------------------------------------------------------ near
export interface SpillKit {
  plastic: THREE.Material;
  card: THREE.Material;
  tape: THREE.Material;
  styro: THREE.Material;
  husk: THREE.Material;
  trimmed: THREE.Material;
  cane: THREE.Material;
  binBag: THREE.Material;
  wrap: THREE.Material;
  bottleBrown: THREE.Material;
  bottleClear: THREE.Material;
  frame: THREE.Material;
  /** cardboard with a handwritten note (geometry per note: the uvs pick the note) */
  cardNote: THREE.Material;
  sack: THREE.Material;
  mesh: THREE.Material;
  bagClear: THREE.Material;
  veg: THREE.Material;
  mopHead: THREE.Material;
  cardGeos: THREE.BufferGeometry[];
  M: PropMats;
  geo: Record<'sack' | 'sackBand' | 'lump' | 'bucket' | 'wringer' | 'mopHandle' | 'mopHead' | 'crate' | 'crateTops' | 'packBottles' | 'packCaps' | 'packWrap' | 'coconut' | 'trimmed' | 'cane' | 'tie' | 'styroBox' | 'styroLid' | 'carton' | 'tapeStrip' | 'bagBody' | 'bagFrame' | 'wheel' | 'truckDeck' | 'truckHandle' | 'castor' | 'binBag' | 'coolBody' | 'coolLid' | 'stool', THREE.BufferGeometry>;
}

type Keep = <T extends THREE.Material | THREE.Texture | THREE.BufferGeometry>(x: T) => T;
export function makeSpillKit(keep: Keep, M: PropMats, stool: THREE.BufferGeometry): SpillKit {
  const std = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o }));
  const named = <Geo extends THREE.BufferGeometry>(n: string, g: Geo) => {
    g.name = n;
    return keep(g);
  };
  // a bottle crate: four slotted walls (hand holes as recesses), a ribbed floor
  const crate = (() => {
    const w = 0.4, d = 0.3, h = 0.28, t = 0.012;
    const parts: THREE.BufferGeometry[] = [
      new THREE.BoxGeometry(w, t, d).translate(0, t / 2, 0),
      new THREE.BoxGeometry(w, h * 0.7, t).translate(0, h * 0.35, d / 2 - t / 2),
      new THREE.BoxGeometry(w, h * 0.7, t).translate(0, h * 0.35, -d / 2 + t / 2),
      new THREE.BoxGeometry(t, h, d).translate(w / 2 - t / 2, h / 2, 0),
      new THREE.BoxGeometry(t, h, d).translate(-w / 2 + t / 2, h / 2, 0),
      // top rails of the long sides above the open band, and the corner posts
      new THREE.BoxGeometry(w, 0.03, t * 1.6).translate(0, h - 0.015, d / 2 - t / 2),
      new THREE.BoxGeometry(w, 0.03, t * 1.6).translate(0, h - 0.015, -d / 2 + t / 2),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => new THREE.BoxGeometry(0.03, h, 0.03).translate(sx * (w / 2 - 0.015), h / 2, sz * (d / 2 - 0.015))),
      // the internal grid of bottle cells
      ...[-1, 0, 1].map((k) => new THREE.BoxGeometry(0.006, h * 0.55, d - 0.02).translate(k * 0.1, h * 0.28, 0)),
      new THREE.BoxGeometry(w - 0.02, h * 0.55, 0.006).translate(0, h * 0.28, 0),
    ];
    return G.mergeAll(parts.map((p) => p.toNonIndexed()));
  })();
  // bottle necks and crowns poking out of the top crate: 4 x 6
  const crateTops = (() => {
    const neck = G.lathe([[0.0005, 0.18], [0.03, 0.18], [0.03, 0.23], [0.014, 0.27], [0.013, 0.31], [0.015, 0.315], [0.0005, 0.318]], 8, [1, 2]);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) parts.push(neck.clone().translate(-0.165 + i * 0.066, 0, -0.105 + j * 0.07));
    return G.mergeAll(parts);
  })();
  // 24 x 500 ml bottles in a shrink-wrapped pack, 6 x 4
  const pack = (() => {
    const body = G.lathe([[0.0005, 0], [0.031, 0], [0.033, 0.01], [0.033, 0.15], [0.02, 0.19], [0.013, 0.2], [0.0005, 0.2]], 10, [1, 2]);
    const cap = new THREE.CylinderGeometry(0.0145, 0.0145, 0.018, 8).translate(0, 0.209, 0);
    const b: THREE.BufferGeometry[] = [], c: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        b.push(body.clone().translate(-0.165 + i * 0.066, 0, -0.1 + j * 0.066));
        c.push(cap.clone().translate(-0.165 + i * 0.066, 0, -0.1 + j * 0.066));
      }
    return { bottles: G.mergeAll(b), caps: G.mergeAll(c.map((x) => x.toNonIndexed())), wrap: G.roundBoxGeo(0.405, 0.215, 0.27, 0.03, 2).clone().translate(0, 0.108, 0) };
  })();
  // a young coconut, husk on: a rounded, slightly pointed ball; a trimmed one: a white cone-topped drum
  const coconut = (() => {
    const g = new THREE.IcosahedronGeometry(0.1, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setY(i, y * 1.12 + (y > 0 ? y * y * 2.2 : 0));
    }
    g.computeVertexNormals();
    return g;
  })();
  const trimmed = G.lathe([[0.0005, 0], [0.085, 0], [0.095, 0.03], [0.095, 0.1], [0.07, 0.15], [0.025, 0.19], [0.0005, 0.2]], 10, [1, 3]);
  // a sugarcane stalk: segments with a swelling at each node
  const cane = (() => {
    const pts: [number, number][] = [[0.0005, 0]];
    for (let k = 0; k <= 9; k++) {
      pts.push([0.017, k * 0.19 + 0.01], [0.021, k * 0.19 + 0.17], [0.017, k * 0.19 + 0.19]);
    }
    pts.push([0.0005, 1.72]);
    return G.lathe(pts, 6, []);
  })();
  const bagBody = (() => {
    const g = G.roundBoxGeo(0.33, 0.52, 0.22, 0.06, 2).clone();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      // soft, a little bellied, gathered at the top
      p.setX(i, p.getX(i) * (1 + 0.06 * Math.cos(y * 5)));
      p.setZ(i, p.getZ(i) * (1 + 0.12 * Math.cos(y * 4)) * (y > 0.2 ? 0.85 : 1));
    }
    g.computeVertexNormals();
    return g.translate(0, 0.42, 0.02);
  })();
  const bagFrame = G.mergeAll([
    G.tubeAlong([new THREE.Vector3(-0.14, 0.12, -0.12), new THREE.Vector3(-0.14, 0.98, -0.12), new THREE.Vector3(-0.1, 1.04, -0.12), new THREE.Vector3(0.1, 1.04, -0.12), new THREE.Vector3(0.14, 0.98, -0.12), new THREE.Vector3(0.14, 0.12, -0.12)], 0.009, 16),
    new THREE.CylinderGeometry(0.006, 0.006, 0.36, 6).rotateZ(Math.PI / 2).translate(0, 0.09, -0.12),
    new THREE.BoxGeometry(0.3, 0.012, 0.16).translate(0, 0.14, -0.02),
  ]);
  const wheel = new THREE.CylinderGeometry(0.085, 0.085, 0.04, 14).rotateZ(Math.PI / 2);
  const binBag = (() => {
    // a full refuse sack: slumped and wider at the foot, creased, gathered into a knot with two ears
    const g = new THREE.SphereGeometry(0.25, 18, 12);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const t = (y / 0.25 + 1) / 2; // 0 foot, 1 top
      const slump = t < 0.25 ? 1.12 : 1.12 - (t - 0.25) * 0.5;
      const neck = t > 0.86 ? Math.max(0.12, 1 - (t - 0.86) * 6.5) : 1;
      const crease = 1 + 0.05 * Math.sin(Math.atan2(z, x) * 9 + y * 18) + 0.035 * Math.sin(y * 40 + x * 25);
      const yy = t < 0.12 ? 0.012 * (t / 0.12) : (t - 0.12) * 0.58 + 0.012;
      p.setXYZ(i, x * slump * neck * crease, yy, z * slump * neck * crease * 0.88);
    }
    g.computeVertexNormals();
    const knot = G.lathe([[0.0005, 0.48], [0.03, 0.48], [0.022, 0.52], [0.035, 0.56], [0.0005, 0.58]], 8, []);
    const ear = (s: number) => new THREE.ConeGeometry(0.03, 0.12, 5).rotateZ(s * 0.9).translate(s * 0.05, 0.6, 0);
    return G.mergeAll([g, knot, ear(1), ear(-1)]);
  })();
  // cardboard notes: a 4 x 2 atlas of torn card pieces with marker writing (Chinese over English)
  const noteTex = keep(
    canvasTex(512, 512, (g) => {
      const rr = rand(4711);
      for (let i = 0; i < NOTES.length; i++) {
        const x0 = (i % 4) * 128, y0 = Math.floor(i / 4) * 256;
        // corrugated card, a darker torn edge, tape marks at the corners
        g.fillStyle = ['#b48c5a', '#a8804e', '#bf9a66', '#9e7a4a'][i % 4];
        g.fillRect(x0, y0, 128, 256);
        for (let k = 0; k < 40; k++) {
          g.fillStyle = `rgba(80,55,25,${0.04 + rr() * 0.06})`;
          g.fillRect(x0, y0 + rr() * 256, 128, 1 + rr() * 2);
        }
        g.strokeStyle = 'rgba(70,45,20,0.55)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x0 + 2, y0 + 2);
        for (let t = 0; t <= 8; t++) g.lineTo(x0 + 2 + (t / 8) * 124, y0 + 2 + rr() * 5);
        g.stroke();
        for (const [cx, cy] of [[x0 + 14, y0 + 10], [x0 + 114, y0 + 12]]) {
          g.fillStyle = 'rgba(235,230,210,0.55)';
          g.fillRect(cx - 12, cy - 5, 24, 10);
        }
        // marker: Chinese large, English small, each a little crooked
        const [zh, en] = NOTES[i];
        g.save();
        g.translate(x0 + 64, y0 + 112);
        g.rotate((rr() - 0.5) * 0.12);
        g.fillStyle = i % 3 === 1 ? '#a8141a' : '#15161a';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const fs = Math.min(46, Math.floor(118 / Math.max(2, zh.length)) + 6);
        g.font = `bold ${fs}px "PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif`;
        g.fillText(zh, 0, -18);
        g.font = `bold ${en.length > 10 ? 15 : 19}px "Marker Felt","Comic Sans MS","Segoe Print",cursive`;
        g.fillText(en, 0, 44);
        g.restore();
      }
    })
  );
  noteTex.anisotropy = 4;
  const cardGeos = NOTES.map((_, i) => {
    // a sheet of card 0.38 x 0.6, bowed a little; uvs onto its atlas cell
    const pg = new THREE.PlaneGeometry(0.38, 0.6, 2, 3);
    const pa = pg.getAttribute('position'), uv = pg.getAttribute('uv');
    for (let k = 0; k < pa.count; k++) {
      pa.setZ(k, 0.012 * Math.cos(pa.getX(k) * 6) - 0.006);
      uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / 2);
    }
    pg.computeVertexNormals();
    pg.translate(0, 0.3, 0);
    return named(`spillCard${i}`, pg);
  });
  // a woven sack of rice: a slumped pillow with a printed band
  const sack = (() => {
    const g = G.roundBoxGeo(0.5, 0.26, 0.36, 0.1, 3).clone();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // flatter and wider at the foot, ears at the sewn ends
      const f = 1 + (y < 0 ? 0.06 : -0.04);
      p.setXYZ(i, x * f * (1 + 0.08 * Math.abs(z) * 4 * (Math.abs(x) > 0.2 ? 1 : 0)), y + 0.13 + 0.02 * Math.sin(x * 9) * Math.sin(z * 11), z * f);
    }
    g.computeVertexNormals();
    return g;
  })();
  const sackBand = G.roundBoxGeo(0.12, 0.262, 0.362, 0.1, 3).clone().translate(0.1, 0.131, 0);
  // a filled bag (onions in red mesh, greens in clear plastic): a lumpy egg
  const lump = (() => {
    const g = new THREE.IcosahedronGeometry(0.16, 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 1 + 0.09 * Math.sin(x * 40) * Math.sin(y * 35) * Math.sin(z * 30);
      p.setXYZ(i, x * n * 1.15, (y * n * 0.85 + 0.15) * (y > 0.1 ? 1.15 : 1), z * n);
    }
    g.computeVertexNormals();
    return g;
  })();
  const bucket = G.mergeAll([
    G.lathe([[0.0005, 0], [0.17, 0], [0.19, 0.05], [0.2, 0.3], [0.21, 0.31], [0.0005, 0.31]], 16, [1, 3]),
    new THREE.TorusGeometry(0.2, 0.008, 4, 16).rotateX(Math.PI / 2).translate(0, 0.31, 0).toNonIndexed(),
  ].map((x) => (x.index ? x.toNonIndexed() : x)));
  const wringer = G.mergeAll([new THREE.BoxGeometry(0.2, 0.14, 0.16).translate(0.08, 0.38, 0), new THREE.BoxGeometry(0.03, 0.03, 0.4).translate(0.18, 0.5, 0)].map((x) => x.toNonIndexed()));
  const mopHandle = new THREE.CylinderGeometry(0.012, 0.012, 1.35, 6).translate(0, 0.68, 0);
  const mopHead = (() => {
    const g = new THREE.ConeGeometry(0.12, 0.3, 12, 3, true);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + 0.15 * Math.sin(i * 1.7)));
    g.computeVertexNormals();
    return g.rotateX(Math.PI).translate(0, 0.15, 0);
  })();
  return {
    cardNote: keep(new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.92, side: THREE.DoubleSide })),
    sack: std('#e6e2d6', { roughness: 0.85 }),
    mesh: std('#a02a22', { roughness: 0.75 }),
    bagClear: keep(new THREE.MeshPhysicalMaterial({ color: '#7f9e52', roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.2 })),
    veg: std('#6f8f3a', { roughness: 0.7 }),
    mopHead: std('#c9c4b6', { roughness: 0.95 }),
    cardGeos,
    plastic: std('#ffffff', { roughness: 0.48 }),
    card: std('#a8814f', { roughness: 0.92 }),
    tape: std('#c9a46a', { roughness: 0.35 }),
    styro: std('#f3f3ee', { roughness: 0.85 }),
    husk: keep(new THREE.MeshPhysicalMaterial({ color: '#6c8a2a', roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5 })),
    trimmed: std('#eee3c4', { roughness: 0.8 }),
    cane: std('#4f3036', { roughness: 0.45 }),
    binBag: keep(new THREE.MeshPhysicalMaterial({ color: '#141414', roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.3 })),
    wrap: keep(new THREE.MeshPhysicalMaterial({ color: '#f2f8ff', roughness: 0.12, transparent: true, opacity: 0.22, depthWrite: false })),
    bottleBrown: keep(new THREE.MeshPhysicalMaterial({ color: '#3b1c08', roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.9 })),
    bottleClear: keep(new THREE.MeshPhysicalMaterial({ color: '#d8ecf6', roughness: 0.08, transparent: true, opacity: 0.4, depthWrite: false })),
    frame: std('#8d9195', { metalness: 0.7, roughness: 0.4 }),
    M,
    geo: {
      sack: named('spillSack', sack),
      sackBand: named('spillSackBand', sackBand),
      lump: named('spillLump', lump),
      bucket: named('spillBucket', bucket),
      wringer: named('spillWringer', wringer),
      mopHandle: named('spillMopHandle', mopHandle),
      mopHead: named('spillMopHead', mopHead),
      crate: named('spillCrate', crate),
      crateTops: named('spillCrateTops', crateTops),
      packBottles: named('spillPackBottles', pack.bottles),
      packCaps: named('spillPackCaps', pack.caps),
      packWrap: named('spillPackWrap', pack.wrap),
      coconut: named('spillCoconut', coconut),
      trimmed: named('spillCoconutTrimmed', trimmed),
      cane: named('spillCane', cane),
      tie: named('spillCaneTie', new THREE.TorusGeometry(0.075, 0.008, 4, 12).rotateX(Math.PI / 2)),
      styroBox: named('spillStyro', G.roundBoxGeo(0.55, 0.27, 0.38, 0.02, 2).clone().translate(0, 0.135, 0)),
      styroLid: named('spillStyroLid', G.roundBoxGeo(0.57, 0.035, 0.4, 0.012, 2).clone().translate(0, 0.285, 0)),
      carton: named('spillCarton', new THREE.BoxGeometry(0.42, 0.3, 0.32).translate(0, 0.15, 0)),
      tapeStrip: named('spillTape', new THREE.PlaneGeometry(0.05, 0.32).rotateX(-Math.PI / 2).translate(0, 0.3015, 0)),
      bagBody: named('spillBagBody', bagBody),
      bagFrame: named('spillBagFrame', bagFrame),
      wheel: named('spillWheel', wheel),
      truckDeck: named('spillTruckDeck', G.roundBoxGeo(0.9, 0.03, 0.6, 0.01, 1).clone().translate(0, 0.14, 0)),
      truckHandle: named('spillTruckHandle', G.tubeAlong([new THREE.Vector3(-0.44, 0.15, -0.26), new THREE.Vector3(-0.44, 0.95, -0.26), new THREE.Vector3(-0.44, 0.98, -0.2), new THREE.Vector3(-0.44, 0.98, 0.2), new THREE.Vector3(-0.44, 0.95, 0.26), new THREE.Vector3(-0.44, 0.15, 0.26)], 0.012, 16)),
      castor: named('spillCastor', G.mergeAll([new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateZ(Math.PI / 2).translate(0, 0.05, 0), new THREE.BoxGeometry(0.05, 0.08, 0.05).translate(0, 0.09, 0)])),
      binBag: named('spillBinBag', binBag),
      coolBody: named('spillCoolBody', G.roundBoxGeo(0.6, 0.36, 0.4, 0.03, 2).clone().translate(0, 0.18, 0)),
      coolLid: named('spillCoolLid', G.roundBoxGeo(0.62, 0.06, 0.42, 0.02, 2).clone().translate(0, 0.39, 0)),
      stool,
    },
  };
}

type At = (x: number, y: number, z: number, rx?: number, ry?: number, rz?: number, sx?: number, sy?: number, sz?: number) => THREE.Matrix4;
interface NearSink { add(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, o?: ScatterOpts): void }

/** The close-up spill of one bay (open or shut). */
export function dressSpill(S: NearSink, K: SpillKit, items: SpillItem[], at: At, seed: number, SMALL: number, MID: number) {
  const g = K.geo;
  const r = rand(seed * 61 + 3);
  // rotate a local offset by the item's yaw
  for (const it of items) {
    const c = Math.cos(it.ry), s = Math.sin(it.ry);
    const P = (dx: number, y: number, dz: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => at(it.x + dx * c + dz * s, y, it.z - dx * s + dz * c, rx, it.ry + ry, rz, sx, sy, sz);
    switch (it.kind) {
      case 'crates': {
        // a stack, each crate a little skewed; the top one full of bottles; sometimes two colours
        const col2 = r() < 0.3;
        for (let k = 0; k < it.n; k++) {
          const col = CRATE[(it.c + (col2 && k % 2 ? 1 : 0)) % CRATE.length];
          S.add(g.crate, K.plastic, P((r() - 0.5) * 0.02, k * 0.27, (r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.06, 0), { shadow: k === 0, color: col });
        }
        if (r() < 0.75) S.add(g.crateTops, r() < 0.6 ? K.bottleBrown : K.bottleClear, P(0, (it.n - 1) * 0.27, 0), { near: MID });
        break;
      }
      case 'water':
        for (let k = 0; k < it.n; k++) {
          const m = P((r() - 0.5) * 0.03, k * 0.215, (r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.12 + (k % 2) * Math.PI, 0);
          S.add(g.packBottles, K.bottleClear, m, { near: MID, renderOrder: 2 });
          S.add(g.packCaps, K.plastic, m, { near: MID, color: '#1f6fc4' });
          S.add(g.packWrap, K.wrap, m, { renderOrder: 3, shadow: k === 0 });
        }
        break;
      case 'coconuts': {
        // a crate to stand on and a heap: rows, then a second layer in the hollows; a few trimmed ones
        S.add(g.crate, K.plastic, P(0, 0, 0), { shadow: true, color: CRATE[it.c % CRATE.length] });
        S.add(g.crate, K.plastic, P(0.42, 0, 0.02, 0, 0.05, 0), { shadow: true, color: CRATE[(it.c + 2) % CRATE.length] });
        let k = 0;
        for (let layer = 0; layer < 3 && k < it.n; layer++) {
          const nx = 4 - layer, nz = 2;
          for (let i = 0; i < nx && k < it.n; i++)
            for (let j = 0; j < nz && k < it.n; j++, k++) {
              const x = -0.18 + (i + layer * 0.5) * 0.2 + (r() - 0.5) * 0.03, z = -0.09 + j * 0.18 + (r() - 0.5) * 0.03;
              const trim = r() < 0.18;
              S.add(trim ? g.trimmed : g.coconut, trim ? K.trimmed : K.husk, P(x, 0.28 + 0.1 + layer * 0.15 - (trim ? 0.1 : 0), z, (r() - 0.5) * 0.8, r() * 6, (r() - 0.5) * 0.8), { near: MID, color: trim ? '#ffffff' : ['#ffffff', '#d8e0a0', '#c9d08a'][Math.floor(r() * 3)] });
            }
        }
        // the rest on the floor, against the crates
        for (; k < it.n + 4; k++) S.add(g.coconut, K.husk, P(-0.25 + r() * 0.9, 0.1, 0.22 + r() * 0.14, 1.4, r() * 6, 0), { near: MID, color: '#e6ebb4' });
        break;
      }
      case 'cane':
        for (let k = 0; k < 14; k++) {
          const a = r() * 6.28, d = r() * 0.06;
          S.add(g.cane, K.cane, P(Math.cos(a) * d, 0, Math.sin(a) * d - 0.04, -0.12 + (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.08, 1, 0.9 + r() * 0.2, 1), { color: ['#ffffff', '#8a6a3a', '#b08a6a'][Math.floor(r() * 3)] });
        }
        for (const y of [0.5, 1.2]) S.add(g.tie, K.card, P(0, y, -0.04 + y * 0.12, -0.12, 0, 0), { near: MID });
        break;
      case 'styro':
        for (let k = 0; k < it.n; k++) {
          S.add(g.styroBox, K.styro, P((r() - 0.5) * 0.03, k * 0.3, 0, 0, (r() - 0.5) * 0.08, 0), { shadow: k === 0 });
          S.add(g.styroLid, K.styro, P((r() - 0.5) * 0.03, k * 0.3, 0, 0, (r() - 0.5) * 0.08, 0), { color: '#f8f8f4' });
        }
        break;
      case 'cartons':
        for (let k = 0; k < it.n; k++) {
          const m = P((r() - 0.5) * 0.05, k * 0.3, (r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.25, 0, 0.85 + r() * 0.3, 1, 0.9 + r() * 0.2);
          S.add(g.carton, K.card, m, { shadow: k === 0, color: ['#ffffff', '#e6d2b0', '#c9b08a', '#f0e4c8'][Math.floor(r() * 4)] });
          if (k === it.n - 1) S.add(g.tapeStrip, K.tape, m, { near: MID });
        }
        break;
      case 'trolleyBag':
        S.add(g.bagFrame, K.frame, P(0, 0, 0, -0.18, 0, 0), { near: MID });
        S.add(g.bagBody, K.plastic, P(0, 0, 0, -0.18, 0, 0), { shadow: true, color: BAG[it.c % BAG.length] });
        for (const sx of [-1, 1]) S.add(g.wheel, K.M.blackPlastic, P(sx * 0.17, 0.085, -0.14), {});
        break;
      case 'handTruck':
        S.add(g.truckDeck, K.plastic, P(0, 0, 0), { shadow: true, color: '#2f5f9e' });
        S.add(g.truckHandle, K.frame, P(0, 0, 0), {});
        for (const [x, z] of [[-0.38, -0.24], [0.38, -0.24], [-0.38, 0.24], [0.38, 0.24]]) S.add(g.castor, K.M.blackPlastic, P(x, 0, z), { near: MID });
        for (let k = 0; k < 2 + (it.c % 2); k++) S.add(g.carton, K.card, P(0.12 + (r() - 0.5) * 0.06, 0.155 + k * 0.3, (r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.2, 0), { shadow: k === 0, color: ['#ffffff', '#e6d2b0', '#c9b08a'][Math.floor(r() * 3)] });
        break;
      case 'binBags':
        for (let k = 0; k < it.n; k++) S.add(g.binBag, K.binBag, P((k - (it.n - 1) / 2) * 0.32, 0, (r() - 0.5) * 0.1, 0, r() * 6, (r() - 0.5) * 0.2, 0.9 + r() * 0.3, 0.8 + r() * 0.4, 0.9 + r() * 0.3), { shadow: true });
        break;
      case 'stools':
        for (let k = 0; k < it.n; k++) S.add(g.stool, K.plastic, P((r() - 0.5) * 0.01, k * 0.13, (r() - 0.5) * 0.01, 0, (r() - 0.5) * 0.2, 0), { shadow: k === 0, color: STOOL[it.c % STOOL.length] });
        break;
      case 'coolBox':
        S.add(g.coolBody, K.plastic, P(0, 0, 0), { shadow: true, color: COOL[it.c % COOL.length] });
        S.add(g.coolLid, K.plastic, P(0, 0, 0), { color: '#f2f2ee' });
        break;
      case 'cardSign': {
        // propped against the counter front, leaning back; at a shut stall taped to the shutter instead
        const note = it.c % K.cardGeos.length;
        if (it.n === 1 && it.c % 3 === 0) S.add(K.cardGeos[note], K.cardNote, P(0, 1.05, -it.z - 0.03, 0, 0, (r() - 0.5) * 0.08)); // on the shutter or the counter front
        else S.add(K.cardGeos[note], K.cardNote, P(0, 0.0, -0.06, -0.2 - r() * 0.1, 0, (r() - 0.5) * 0.06));
        break;
      }
      case 'riceSack':
        for (let k = 0; k < it.n; k++) {
          const m = P((r() - 0.5) * 0.06, k * 0.24, (r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.4 + (k % 2) * 0.3, (r() - 0.5) * 0.05);
          S.add(g.sack, K.sack, m, { color: ['#ffffff', '#f2ecdc', '#e8e8e0'][k % 3] });
          S.add(g.sackBand, K.sack, m, { color: SACK[(it.c + k) % SACK.length] });
        }
        break;
      case 'produce':
        for (let k = 0; k < it.n; k++) {
          const onion = (it.c + k) % 3 !== 2;
          S.add(g.lump, onion ? K.mesh : K.bagClear, P((k - (it.n - 1) / 2) * 0.26 + (r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.12, (r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3, 0.85 + r() * 0.3, 0.8 + r() * 0.4, 0.85 + r() * 0.3), {
            color: onion ? ['#ffffff', '#d88a5a', '#c8b060'][Math.floor(r() * 3)] : '#ffffff',
          });
        }
        break;
      case 'mop':
        S.add(g.bucket, K.plastic, P(0, 0, 0), { color: ['#e3b51c', '#2a6fc0', '#c62828'][it.c % 3] });
        S.add(g.wringer, K.plastic, P(0, 0, 0), { near: MID, color: '#3a3a3a' });
        S.add(g.mopHead, K.mopHead, P(-0.02, 0.08, 0, 0, 0, 0.18), {});
        S.add(g.mopHandle, K.M.steel, P(-0.02, 0.08, 0, 0, 0, 0.18), {});
        break;
    }
  }
  void SMALL;
}
