import { CJK_SERIF } from '../../game/signs/cjk';
// Shophouse interiors behind named shopfronts (invented names, see docs/licensing/NAMES.md) (claimed from shophouses.ts by their frontage record in
// shopfrontData.ts). Each is built from its own reference photos (REFERENCE.md sections 2-6):
//   Tong Ann Eating House  35 Keong Saik Rd
//   Lim Chye Guan         203 New Bridge Rd
//   Thye Shen Medical Hall 201 New Bridge Rd
//   Giftmaker            70 Pagoda St
//   8-Twelve              50 Club St
// Room space: x along the shopfront (0..width), z inward from the shopfront line, y up from the floor.
import * as THREE from 'three';
import type { InteriorLayout, Rect } from '../registry';
import type { InteriorDef, InteriorPerson } from '../types';
import { ageSurface, CN_FONT, CN_SERIF, EN_FONT, fitText, type AtlasRegion, type Builder, type MatSpec, type RoomAtlas } from '../kit';
import {
  ATLAS,
  ATLAS_LIT,
  cassetteAC,
  ceilingFan,
  cupSaucer,
  displayCounterX,
  downlight,
  drawerWall,
  fridgeBankZ,
  goodsRow,
  M,
  plasticChair,
  roundTable,
  scale,
  shelfBayZ,
  toastPlate,
  tubeBatten,
  framedPrint,
} from '../props';
import { Goods, hangCard, herbJarG, ITEMS, mixOf, type Item } from '../goods';

const WT = 0.12;
const FT = 0.15;

type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const paint = (atlas: RoomAtlas, w: number, h: number, f: Paint): AtlasRegion => atlas.paint(w, h, f);

interface ShellOpts {
  floor: MatSpec;
  wall: MatSpec;
  ceiling: MatSpec;
  /** front between the door gaps: glazed shopfront on a low bulkhead, or solid */
  front: 'glass' | 'solid';
  frontFrame: MatSpec;
  door: [number, number];
  doorH: number;
  /** a lower wall colour (dado) up to this height */
  dado?: { h: number; mat: MatSpec };
}

/** Floor, ceiling, party walls, back wall and the shopfront (both faces) with its doorway. */
function shell(b: Builder, L: InteriorLayout, o: ShellOpts) {
  const W = L.width, D = L.depth, H = L.height;
  b.floor(o.floor, WT, 0, W - WT, D - WT, 0.012);
  b.floor(o.ceiling, 0, 0, W, D, H, false);
  const side = (x: number, f: [number, number]) => {
    if (o.dado) {
      b.wall(o.dado.mat, x, FT, x, D - WT, 0, o.dado.h, f);
      b.wall(o.wall, x, FT, x, D - WT, o.dado.h, H, f);
    } else b.wall(o.wall, x, FT, x, D - WT, 0, H, f);
  };
  side(WT, [1, 0]);
  side(W - WT, [-1, 0]);
  if (o.dado) {
    b.wall(o.dado.mat, 0, D - WT, W, D - WT, 0, o.dado.h, [0, -1]);
    b.wall(o.wall, 0, D - WT, W, D - WT, o.dado.h, H, [0, -1]);
  } else b.wall(o.wall, 0, D - WT, W, D - WT, 0, H, [0, -1]);
  // shopfront: pieces either side of the door and the header over it
  const [d0, d1] = o.door;
  const pieces: [number, number][] = [];
  if (d0 > 0.02) pieces.push([0, d0]);
  if (d1 < W - 0.02) pieces.push([d1, W]);
  const top = Math.min(H, 3.0);
  for (const [x0, x1] of pieces) {
    if (o.front === 'glass' && x1 - x0 > 0.5) {
      b.slab(o.frontFrame, x0, 0, 0, x1, 0.45, FT);
      b.slab(o.frontFrame, x0, top - 0.08, 0, x1, top, FT);
      b.slab(o.frontFrame, x0, 0.45, 0, x0 + 0.06, top, FT);
      b.slab(o.frontFrame, x1 - 0.06, 0.45, 0, x1, top, FT);
      const n = Math.max(1, Math.round((x1 - x0) / 1.2));
      for (let k = 1; k < n; k++) b.slab(o.frontFrame, x0 + ((x1 - x0) * k) / n - 0.025, 0.45, 0.04, x0 + ((x1 - x0) * k) / n + 0.025, top, FT - 0.04);
      b.panel({ ...M.glass, side: THREE.DoubleSide }, (x0 + x1) / 2, (0.45 + top) / 2, FT / 2, x1 - x0 - 0.12, top - 0.53, 0);
    } else b.slab(o.frontFrame, x0, 0, 0, x1, top, FT);
  }
  // skewed plot: the open recess between the real shopfront line and the room's front wall
  const sf = L.shopfront;
  if (sf) {
    const tri: [number, number][] = [[0, 0], [W, 0], sf.t1 < sf.t0 ? [W, sf.t1] : [0, sf.t0]];
    b.poly(o.floor, tri, 0.012);
    b.poly(o.ceiling, tri, H, false);
    const deep = sf.t0 < sf.t1 ? { s: 0, t: sf.t0, f: [1, 0] as [number, number] } : { s: W, t: sf.t1, f: [-1, 0] as [number, number] };
    b.slab(o.frontFrame, deep.s - 0.06, 0, deep.t, deep.s + 0.06, H + 0.15, 0);
    // a header strip along the shopfront line up to the walkway ceiling
    const len = Math.hypot(sf.s1 - sf.s0, sf.t1 - sf.t0);
    const g = new THREE.BoxGeometry(len, 0.4, 0.06);
    g.rotateY(-Math.atan2(sf.t1 - sf.t0, sf.s1 - sf.s0));
    g.translate((sf.s0 + sf.s1) / 2, H + 0.1, (sf.t0 + sf.t1) / 2);
    b.geo(o.frontFrame, g);
  }
  b.slab(o.frontFrame, d0, o.doorH, 0, d1, top, FT);
  b.slab(o.frontFrame, d0, o.doorH, 0, d1, o.doorH + 0.05, FT + 0.01);
  // transom over the whole front up to the ceiling (inside face)
  if (H > top) {
    b.wall(o.wall, 0, FT, W, FT, top, H, [0, 1]);
    b.slab(o.frontFrame, 0, top, 0, W, H + 0.15, 0.03);
  }
  b.slab(M.steel, d0, 0, -0.02, d1, 0.012, FT + 0.02);
}

function layoutOf(W: number, D: number, H: number, door: [number, number], doorH: number, solids: Rect[]): InteriorLayout {
  return { width: W, depth: D, height: H, wallT: WT, porch: 0, frontT: FT, doors: [{ side: 'front', a0: door[0], a1: door[1], h: doorH }], solids };
}

const depthFor = (o: { plotDepth: number }, lo: number, hi: number) => Math.max(lo, Math.min(hi, (o.plotDepth || hi) - 0.4));
const heightFor = (o: { ceil: number }) => Math.max(3.2, Math.min(3.8, (o.ceil || 3.75) - 0.15));

// ================================================================== Tong Ann Eating House

function tongahMenu(c: CanvasRenderingContext2D, w: number, h: number) {
  // the wall menu, exact text (refs/tongah/06.jpg)
  c.fillStyle = '#fbf6ea';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#7d1a14';
  c.fillRect(0, 0, w, h * 0.12);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, '东安餐室  Tong Ann Restaurant', w / 2, h * 0.06, w * 0.9, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.07));
  const col = (x: number, title: string, rows: [string, string, string][]) => {
    c.textAlign = 'left';
    c.fillStyle = '#7d1a14';
    fitText(c, title, x, h * 0.18, w * 0.3, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.045));
    const rh = (h * 0.76) / Math.max(rows.length, 6);
    rows.forEach(([cn, en, pr], i) => {
      const y = h * 0.24 + i * rh;
      c.fillStyle = '#2a1a12';
      c.textAlign = 'left';
      fitText(c, cn, x, y + rh * 0.3, w * 0.24, (p) => `600 ${p}px ${CN_FONT}`, Math.round(rh * 0.34));
      c.fillStyle = '#5b4a3c';
      fitText(c, en, x, y + rh * 0.68, w * 0.24, (p) => `400 ${p}px ${EN_FONT}`, Math.round(rh * 0.26));
      c.textAlign = 'right';
      c.fillStyle = '#7d1a14';
      c.font = `700 ${Math.round(rh * 0.34)}px ${EN_FONT}`;
      c.fillText(pr, x + w * 0.31, y + rh * 0.45);
    });
  };
  col(w * 0.02, '单点 A la carte', [
    ['传统咖椰吐司', 'Traditional Kaya Toast', '$2.80'],
    ['酥脆薄片吐司', 'Crispy Thin Toast Kaya', '$3.40'],
    ['法式吐司', 'French Toast with Kaya', '$4.80'],
    ['蒸面包', 'Steamed Bread with Kaya', '$2.80'],
    ['鸡蛋', 'Eggs', '$2.40'],
    ['+ C 奶 / 牛油', '+ C 20¢ / + Butter 30¢', ''],
  ]);
  col(w * 0.35, '套餐 Set Meal (+咖啡或茶)', [
    ['传统咖椰吐司套餐', 'Combo A Traditional Kaya Toast', '$6.50'],
    ['酥脆薄片吐司套餐', 'Combo B Crispy Thin Toast Kaya', '$7.10'],
    ['法式吐司套餐', 'Combo C French Toast with Kaya', '$8.50'],
    ['蒸面包套餐', 'Combo D Steamed Bread with Kaya', '$6.50'],
  ]);
  col(w * 0.68, '饮料 Beverage', [
    ['咖啡乌', '1. Kopi-O', '2.00'],
    ['咖啡', '2. Kopi', '2.10'],
    ['咖啡C', '3. Kopi-C', '2.20'],
    ['茶O', '4. Teh-O', '2.00'],
    ['奶茶', '5. Teh', '2.10'],
    ['茶C', '6. Teh-C', '2.20'],
    ['鸳鸯', '7. Yuan Yang', '2.10'],
    ['美禄', '8. Milo', '2.40'],
    ['加冰', 'Add Ice', '50¢'],
  ]);
  ageSurface(c, w, h, 0.1, 21);
}

function tongahPlaque(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#141412';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#b89a55';
  c.lineWidth = 6;
  c.strokeRect(8, 8, w - 16, h - 16);
  c.fillStyle = '#d4b46a';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, '東安餐室', w / 2, h * 0.42, w * 0.86, (p) => `700 ${p}px ${CN_SERIF}`, Math.round(h * 0.5));
  fitText(c, 'TONG ANN EATING HOUSE  ·  SINCE 1939', w / 2, h * 0.8, w * 0.86, (p) => `600 ${p}px ${EN_FONT}`, Math.round(h * 0.13));
}

/** Old-photo style framed prints (original drawings: a shophouse row, a coffee stall). */
function sepiaPrint(c: CanvasRenderingContext2D, w: number, h: number, k: number) {
  c.fillStyle = '#d9c7a3';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#6b5638';
  if (k === 0) {
    for (let i = 0; i < 5; i++) {
      const x = (i * w) / 5;
      c.fillRect(x + 4, h * 0.25, w / 5 - 8, h * 0.6);
      c.fillStyle = '#9b8560';
      c.fillRect(x + w * 0.04, h * 0.32, w * 0.05, h * 0.16);
      c.fillRect(x + w * 0.11, h * 0.32, w * 0.05, h * 0.16);
      c.fillStyle = '#6b5638';
    }
    c.fillStyle = '#4a3a24';
    c.fillRect(0, h * 0.85, w, h * 0.15);
  } else {
    c.fillRect(w * 0.1, h * 0.5, w * 0.8, h * 0.08);
    c.fillRect(w * 0.15, h * 0.58, w * 0.05, h * 0.3);
    c.fillRect(w * 0.8, h * 0.58, w * 0.05, h * 0.3);
    c.beginPath();
    c.arc(w * 0.35, h * 0.42, w * 0.07, 0, Math.PI * 2);
    c.fill();
    c.fillRect(w * 0.3, h * 0.48, w * 0.1, h * 0.02);
    c.beginPath();
    c.arc(w * 0.62, h * 0.3, w * 0.06, 0, Math.PI * 2);
    c.fill();
    c.fillRect(w * 0.56, h * 0.36, w * 0.12, h * 0.14);
  }
  ageSurface(c, w, h, 0.25, 30 + k);
}

const TA_TABLE_R = 0.55;

function tongahTables(W: number, D: number): [number, number][] {
  const out: [number, number][] = [];
  for (let z = 2.3; z < D - 4.4; z += 2.5) for (const x of [W * 0.27, W * 0.73]) out.push([x, z]);
  return out;
}

export const TONGAH: InteriorDef = {
  id: 'tongah',
  en: 'Tong Ann Eating House',
  cn: '东安餐室',
  unit: { id: 'tongah', x: 335.2, z: -96.9, nx: -0.992, nz: -0.127 },
  ambience: 'kopitiam',
  layout(o) {
    const W = o.width, D = depthFor(o, 9, 17), H = heightFor(o);
    const solids: Rect[] = [];
    for (const [x, z] of tongahTables(W, D)) solids.push({ x0: x - TA_TABLE_R - 0.1, x1: x + TA_TABLE_R + 0.1, z0: z - 0.95, z1: z + 0.95, low: true });
    solids.push({ x0: 0, x1: 0.85, z0: 1.4, z1: 3.0 }); // drinks fridge
    solids.push({ x0: 0.5, x1: W, z0: D - 2.7, z1: D }); // drinks stall
    solids.push({ x0: W - 0.9, x1: W, z0: 0.4, z1: 1.2, low: true }); // stacked stools
    return layoutOf(W, D, H, [0.55, W - 0.55], 2.9, solids);
  },
  *build({ b, atlas, L }) {
    const W = L.width, D = L.depth, H = L.height;
    const R = {
      menu: paint(atlas, 1400, 620, tongahMenu),
      plaque: paint(atlas, 700, 220, tongahPlaque),
      p0: paint(atlas, 360, 260, (c, w, h) => sepiaPrint(c, w, h, 0)),
      p1: paint(atlas, 300, 360, (c, w, h) => sepiaPrint(c, w, h, 1)),
    };
    shell(b, L, {
      floor: { pbr: 'tiles', color: '#ece7dc', roughness: 0.35, scale: 1.2 },
      wall: { color: '#efe9dd', roughness: 0.85 },
      ceiling: { pbr: 'wood_dark', color: '#6b4a32', roughness: 0.7, scale: 1.5 },
      front: 'solid',
      frontFrame: { color: '#5b4632', roughness: 0.4, metalness: 0.5 },
      door: [0.55, W - 0.55],
      doorH: 2.9,
      dado: { h: 1.1, mat: { color: '#d7cfbd', roughness: 0.6 } },
    });
    yield;
    // folding glass doors in brown aluminium frames, stacked open at both ends of the front
    for (const [x, dir] of [[0.6, 1], [W - 0.6, -1]] as [number, number][])
      for (let k = 0; k < 3; k++) {
        const xx = x + dir * (0.05 + k * 0.06);
        b.box({ color: '#5b4632', roughness: 0.4, metalness: 0.5 }, xx, 0, 0.45, 0.04, 2.85, 0.75);
        b.panel({ ...M.glass, side: THREE.DoubleSide }, xx + dir * 0.025, 1.45, 0.45, 0.7, 2.6, Math.PI / 2);
      }
    yield;
    // dark timber ceiling joists
    for (let z = 0.6; z < D - 0.2; z += 0.55) b.box({ pbr: 'wood_dark', color: '#4a3020', roughness: 0.7, scale: 1 }, W / 2, H - 0.16, z, W, 0.16, 0.09);
    for (const z of [D * 0.3, D * 0.62]) cassetteAC(b, W / 2, z, H - 0.16);
    for (let z = 1.7; z < D - 3; z += 2.5) for (const x of [W * 0.27, W * 0.73]) ceilingFan(b, x, z, H - 0.16);
    for (let z = 2.0; z < D - 2.5; z += 3.0) {
      tubeBatten(b, WT + 0.05, 2.7, z, 1.2, Math.PI / 2);
      tubeBatten(b, W - WT - 0.05, 2.7, z + 1.4, 1.2, Math.PI / 2);
    }
    yield;
    // round tables with dark wood-grain tops and black plastic chairs
    const top: MatSpec = { pbr: 'wood_dark', color: '#6a4a33', roughness: 0.45, scale: 0.8 };
    tongahTables(W, D).forEach(([x, z], i) => {
      roundTable(b, x, z, TA_TABLE_R, 0.74, top);
      plasticChair(b, x - 0.25, z - 0.72, 0);
      plasticChair(b, x + 0.25, z + 0.72, Math.PI);
      if (i % 2 === 0) plasticChair(b, x + 0.2, z - 0.74, 0.15);
      if (i % 3 !== 1) {
        cupSaucer(b, x - 0.15, 0.755, z - 0.2, '#a9c6dd');
        toastPlate(b, x + 0.12, 0.755, z, '#f4f2ec');
      }
    });
    yield;
    // stacked blue stools by the door
    for (let k = 0; k < 6; k++) b.cyl({ color: '#2f6db5', roughness: 0.5 }, W - 0.45, k * 0.07, 0.8, 0.17, 0.15, 0.08, 16, true);
    b.cyl({ color: '#2f6db5', roughness: 0.5 }, W - 0.45, 0.42, 0.8, 0.17, 0.17, 0.02, 16);
    yield;
    // drinks fridge on the left wall
    fridgeBankZ(b, 1.45, 2.95, WT, 1, 2.0, 7);
    yield;
    // the drinks stall at the back: counter, urns, glass bun cabinet, blue water drum, menu
    const cz = D - 2.4;
    b.slab({ color: '#e8e4da', roughness: 0.4 }, 0.6, 0, cz, W - WT, 0.95, cz + 0.6);
    b.slab({ color: '#b9bcbf', roughness: 0.3, metalness: 0.8 }, 0.57, 0.95, cz - 0.03, W - WT, 0.98, cz + 0.63);
    b.slab({ color: '#2c5b8a', roughness: 0.4 }, 0.6, 0.15, cz - 0.005, W - WT, 0.25, cz);
    yield;
    // glass bun cabinet on the counter
    b.box({ color: '#e4e0d6', roughness: 0.4 }, 1.3, 0.98, cz + 0.3, 0.9, 0.04, 0.5);
    b.panel({ ...M.glass, side: THREE.DoubleSide }, 1.3, 1.25, cz + 0.05, 0.9, 0.5, 0);
    b.box({ color: '#d39a52', roughness: 0.8 }, 1.15, 1.02, cz + 0.3, 0.3, 0.07, 0.25);
    b.box({ color: '#efe3c8', roughness: 0.8 }, 1.5, 1.02, cz + 0.3, 0.3, 0.07, 0.25);
    for (const x of [W - 1.6, W - 1.1]) {
      b.cyl(M.steel, x, 0.98, cz + 0.3, 0.17, 0.18, 0.55, 18);
      b.cyl(M.steel, x, 1.53, cz + 0.3, 0.1, 0.17, 0.08, 18);
    }
    for (let k = 0; k < 5; k++) cupSaucer(b, 2.2 + k * 0.17, 0.98, cz + 0.15, '#a9c6dd');
    b.cyl({ color: '#2a78c2', roughness: 0.35 }, W - 0.45, 0, D - 0.6, 0.28, 0.28, 0.85, 20);
    yield;
    // back wall: shelves of tins and cups, menu board, plaque, wall fan
    b.slab({ color: '#e8e4da', roughness: 0.4 }, 0.6, 0, D - 0.75, W - WT, 0.9, D - WT);
    b.slab({ color: '#b9bcbf', roughness: 0.3, metalness: 0.8 }, 0.6, 0.9, D - 0.75, W - WT, 0.93, D - WT);
    b.slab({ color: '#ddd6c6', roughness: 0.5 }, 0.8, 1.45, D - 0.4, W - 0.5, 1.48, D - WT);
    goodsRow(b, 0.85, W - 0.6, 1.48, D - 0.27, 0.22, 0.22, ['#c8102e', '#e3a21a', '#f1f1ee', '#2b6e3f', '#7a4a1a'], 4);
    b.panel(ATLAS, W / 2, 2.35, D - WT - 0.01, Math.min(3.2, W - 1.2), 1.42, Math.PI, R.menu);
    b.panel(ATLAS, W / 2, 3.25, D - WT - 0.01, 2.2, 0.68, Math.PI, R.plaque);
    framedPrint(b, WT + 0.02, 2.0, D * 0.4, 0.72, 0.52, [1, 0], R.p0);
    framedPrint(b, W - WT - 0.02, 2.0, D * 0.5, 0.6, 0.72, [-1, 0], R.p1);
    b.cyl(M.black, 0.9, 2.6, D - WT - 0.1, 0.2, 0.2, 0.05, 18);
  },
  people(L) {
    const W = L.width, D = L.depth;
    const P: InteriorPerson[] = [
      { x: W / 2 - 0.3, z: D - 1.25, face: Math.PI, role: 'staff', female: false, talk: true, attire: { apron: '#1c1c1c', shirt: '#eeece6' } },
      { x: W - 1.4, z: D - 1.2, face: Math.PI * 0.9, role: 'cook', female: true, attire: { apron: '#1c1c1c', shirt: '#eeece6' } },
    ];
    const T = tongahTables(W, D);
    [0, 1, 3, 4].forEach((i, k) => {
      const t = T[i];
      if (t) P.push({ x: t[0] - 0.25, z: t[1] - 0.72, face: 0, role: 'diner', female: k % 2 === 0 });
    });
    if (T[3]) P.push({ x: T[3][0] + 0.25, z: T[3][1] + 0.72, face: Math.PI, role: 'diner', female: false });
    return P;
  },
  lights: (L) => [
    { x: L.width / 2, y: L.height - 0.4, z: L.depth * 0.3, color: '#f4f6ff', intensity: 14, distance: 10 },
    { x: L.width / 2, y: L.height - 0.4, z: L.depth - 3.2, color: '#f4f6ff', intensity: 14, distance: 9 },
  ],
  counters: (L) => [{ spot: 'interior-tongah', menu: 'tongah', x: L.width / 2, z: L.depth - 3.1 }],
};

// ================================================================== Lim Chye Guan

const LCG_RED: MatSpec = { color: '#b20f26', roughness: 0.45 };
const GOLD: MatSpec = { color: '#c9a14a', roughness: 0.3, metalness: 0.85 };

function lcgCard(c: CanvasRenderingContext2D, w: number, h: number, cn: string, en: string, p: [string, string, string, string]) {
  // price card layout and 2018 prices exactly as in refs/limcheeguan/09.jpg
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#c8102e';
  c.lineWidth = 5;
  c.strokeRect(4, 4, w - 8, h - 8);
  c.fillStyle = '#c8102e';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, cn, w / 2, h * 0.17, w * 0.9, (px) => `800 ${px}px ${CN_FONT}`, Math.round(h * 0.17));
  fitText(c, en, w / 2, h * 0.33, w * 0.9, (px) => `700 ${px}px ${EN_FONT}`, Math.round(h * 0.09));
  const wts = ['300g', '500g', '600g', '1 kg'];
  wts.forEach((wt, i) => {
    const y = h * (0.47 + i * 0.13);
    c.textAlign = 'left';
    c.fillStyle = '#222';
    c.font = `600 ${Math.round(h * 0.085)}px ${EN_FONT}`;
    c.fillText(wt, w * 0.1, y);
    c.textAlign = 'right';
    c.fillStyle = '#c8102e';
    c.fillText(p[i], w * 0.9, y);
  });
}

function lcgBulkhead(c: CanvasRenderingContext2D, w: number, h: number) {
  // gold lattice screen with the 林才源 name (refs/limcheeguan/05.jpg)
  c.fillStyle = '#8f0b1d';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#c9a14a';
  c.lineWidth = 3;
  const s = h / 4;
  for (let x = -h; x < w + h; x += s) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + h, h);
    c.moveTo(x + h, 0);
    c.lineTo(x, h);
    c.stroke();
  }
  c.fillStyle = '#8f0b1d';
  c.fillRect(w * 0.3, h * 0.08, w * 0.4, h * 0.84);
  c.strokeRect(w * 0.3, h * 0.08, w * 0.4, h * 0.84);
  c.fillStyle = '#e2bf6a';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, '林才源', w / 2, h * 0.42, w * 0.36, (p) => `700 ${p}px ${CJK_SERIF}`, Math.round(h * 0.5));
  fitText(c, 'LIM CHYE GUAN', w / 2, h * 0.8, w * 0.36, (p) => `700 ${p}px ${EN_FONT}`, Math.round(h * 0.14));
}

function lcgBanner(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#c8102e';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffd86b';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, '林才源  肉乾  Since 1938', w / 2, h * 0.38, w * 0.92, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.36));
  c.fillStyle = '#fff3d0';
  fitText(c, 'Celebrating our 80th anniversary in 2018', w / 2, h * 0.78, w * 0.9, (p) => `italic 500 ${p}px Georgia,serif`, Math.round(h * 0.2));
}

/** A tray of bak kwa slices (square, glossy dark red-brown with charred edges). */
function bakkwaTray(b: Builder, g: Goods, x0: number, x1: number, y: number, z0: number, z1: number) {
  b.slab(M.steel, x0, y, z0, x1, y + 0.02, z1);
  // a green mat, then wooden trays each holding one kind in thick, slightly slumped piles
  g.add('box', g.cell('solid', 7), (x0 + x1) / 2, y + 0.02, (z0 + z1) / 2, x1 - x0 - 0.02, 0.006, z1 - z0 - 0.02);
  const tw = x1 - x0 - 0.1;
  for (let z = z0 + 0.05; z < z1 - 0.3; z += 0.42) {
    const tz = Math.min(0.38, z1 - 0.05 - z), zc = z + tz / 2, xc = (x0 + x1) / 2, ry = (g.r() - 0.5) * 0.06, kind = Math.floor(g.r() * 6);
    g.add('box', g.cell('solid', 6), xc, y + 0.026, zc, tw, 0.012, tz, ry);
    for (const side of [-1, 1]) g.add('box', g.cell('solid', 6), xc + side * (tw / 2 - 0.01), y + 0.026, zc, 0.02, 0.035, tz, ry);
    for (let px = -1; px <= 1; px += 2)
      for (let pz = -1; pz <= 1; pz += 2) {
        if (g.r() < 0.12) continue;
        const n = 6 + Math.floor(g.r() * 12), cx = xc + px * tw * 0.24, cz = zc + pz * tz * 0.24, sz = Math.min(tw * 0.47, tz * 0.5);
        for (let m = 0; m < n; m++)
          g.add('sheet', g.cell('bakkwa', kind), cx + (g.r() - 0.5) * 0.02, y + 0.038 + m * 0.0085, cz + (g.r() - 0.5) * 0.02, sz * (0.9 + g.r() * 0.15), 0.008, sz * (0.85 + g.r() * 0.15),
            (g.r() - 0.5) * 0.3, (g.r() - 0.5) * 0.05, (g.r() - 0.5) * 0.05, 0.85 + g.r() * 0.3);
      }
  }
}

export const LIMCHEEGUAN: InteriorDef = {
  id: 'limcheeguan',
  en: 'Lim Chye Guan',
  cn: '林才源',
  unit: { id: 'limcheeguan', x: 109.5, z: 343.7, nx: 0.723, nz: 0.691 },
  ambience: 'shop',
  layout(o) {
    const W = o.width, D = depthFor(o, 8, 11.5), H = heightFor(o);
    const cx0 = W - 2.0;
    return layoutOf(W, D, H, [0.25, cx0 - 0.1], 2.8, [
      { x0: cx0, x1: W, z0: 0, z1: D }, // display counter and the staff strip behind it
      { x0: 0, x1: cx0, z0: D - 1.3, z1: D }, // back shelves of tubs
    ]);
  },
  *build({ b, atlas, L, root }) {
    const W = L.width, D = L.depth, H = L.height;
    const cx0 = W - 2.0, cx1 = W - 1.1;
    const g = new Goods(7);
    const cards = [
      paint(atlas, 300, 360, (c, w, h) => lcgCard(c, w, h, '招牌 肉乾', 'Signature Sliced Pork', ['$15.60', '$26.00', '$31.20', '$52.00'])),
      paint(atlas, 300, 360, (c, w, h) => lcgCard(c, w, h, '辣味 肉乾', 'BBQ Chilli Pork', ['$16.20', '$27.00', '$32.40', '$54.00'])),
      paint(atlas, 300, 360, (c, w, h) => lcgCard(c, w, h, '金錢 肉乾', 'Gold Coin Pork', ['$14.40', '$24.00', '$28.80', '$48.00'])),
      paint(atlas, 300, 360, (c, w, h) => lcgCard(c, w, h, '培根 肉乾', 'BBQ Bacon', ['$25.50', '$42.50', '$51.00', '$85.00'])),
    ];
    const bulk = paint(atlas, 1400, 260, lcgBulkhead);
    const banner = paint(atlas, 1000, 180, lcgBanner);
    shell(b, L, {
      floor: { pbr: 'tiles', color: '#f4f2ee', roughness: 0.22, scale: 1.2, envMapIntensity: 0.8 },
      wall: LCG_RED,
      ceiling: { color: '#f2efe8', roughness: 0.8 },
      front: 'glass',
      frontFrame: { color: '#9e0d22', roughness: 0.4 },
      door: [0.25, cx0 - 0.1],
      doorH: 2.8,
    });
    yield;
    // the long glass display counter, staff side behind it
    for (let z = 0.4; z < D - 0.6; z += 1.6) {
      const z1 = Math.min(D - 0.5, z + 1.6);
      // a run of counter along z: base, lit tray deck, glass
      b.slab(M.steel, cx0, 0, z, cx1, 0.55, z1);
      b.slab({ color: '#f4f4f2', roughness: 0.3, emissive: '#fff0d8', emissiveIntensity: 0.25 }, cx0 + 0.02, 0.55, z + 0.02, cx1 - 0.02, 0.57, z1 - 0.02);
      bakkwaTray(b, g, cx0 + 0.08, cx1 - 0.08, 0.57, z + 0.1, z1 - 0.1);
      b.panel({ ...M.glass, side: THREE.DoubleSide }, cx0, 0.8, (z + z1) / 2, z1 - z, 0.5, -Math.PI / 2);
      b.panel({ ...M.glass, side: THREE.DoubleSide }, (cx0 + cx1) / 2, 1.05, (z + z1) / 2, cx1 - cx0, z1 - z, 0, undefined, -Math.PI / 2);
      b.slab(M.steel, cx0 - 0.01, 0.55, z, cx0 + 0.01, 1.06, z + 0.02);
    }
    yield;
    // price cards standing on the glass, facing the customer strip
    cards.forEach((r, i) => {
      const z = 1.3 + i * 1.7;
      if (z > D - 1) return;
      b.box(M.steel, cx0 + 0.25, 1.05, z, 0.02, 0.08, 0.2);
      b.panel(ATLAS, cx0 + 0.24, 1.29, z, 0.3, 0.36, -Math.PI / 2, r);
    });
    yield;
    // staff side: work bench against the wall, scales, paper, a lucky cat
    b.slab({ color: '#e9e7e2', roughness: 0.4 }, W - 0.65, 0, 0.5, W - WT, 0.9, D - 0.5);
    b.slab(M.steel, W - 0.65, 0.9, 0.5, W - WT, 0.93, D - 0.5);
    scale(b, W - 0.38, 0.93, 2.0, -Math.PI / 2);
    scale(b, W - 0.38, 0.93, 4.6, -Math.PI / 2);
    yield;
    // wrapping paper, a few sheets askew, and a wrapped parcel tied with red string
    for (let k = 0; k < 9; k++) g.add('box', g.cell('paper', k % 3 ? 0 : 1), W - 0.38 + (g.r() - 0.5) * 0.02, 0.93 + k * 0.003, 3.25, 0.34, 0.003, 0.46, (g.r() - 0.5) * 0.12);
    g.add('box', g.cell('paper', 0), W - 0.36, 0.93, 3.75, 0.2, 0.07, 0.14, 0.4);
    g.add('box', g.cell('solid', 1), W - 0.36, 0.93, 3.75, 0.205, 0.072, 0.006, 0.4);
    yield;
    // red gift boxes stacked at the far end of the bench
    for (let z = D - 0.75; z > D - 1.8; z -= 0.34) g.place(ITEMS.giftbox(g), W - 0.38, 0.93, z, -Math.PI / 2, 0.55);
    b.sphere({ color: '#f5f2ea', roughness: 0.3 }, W - 0.35, 1.03, 5.6, 0.07, 1, 1.2, 1);
    b.sphere({ color: '#f5f2ea', roughness: 0.3 }, W - 0.35, 1.16, 5.6, 0.06);
    yield;
    // hanging Chinese sausages over the bench
    for (let k = 0; k < 9; k++) b.cyl({ color: '#8c1b14', roughness: 0.3 }, W - 0.4, 1.6 + (k % 2) * 0.03, 6.4 + k * 0.08, 0.016, 0.016, 0.32, 6);
    b.box(M.steel, W - 0.4, 1.95, 6.7, 0.02, 0.02, 0.9);
    yield;
    // gold lattice bulkhead over the counter line and the red banner at the front
    b.slab(LCG_RED, cx0 - 0.05, H - 0.55, 0.2, W, H, D);
    b.panel(ATLAS, cx0 - 0.055, H - 0.28, D / 2, Math.min(D - 0.6, 6), 0.52, -Math.PI / 2, bulk);
    b.slab(GOLD, cx0 - 0.08, H - 0.57, 0.2, cx0 - 0.04, H - 0.55, D);
    b.panel(ATLAS, (cx0) / 2, H - 0.3, FT + 0.01, Math.min(cx0 - 0.2, 2.4), 0.43, 0, banner);
    for (let z = 1.0; z < D - 0.5; z += 1.3) {
      downlight(b, cx0 - 0.6, H, z, null, 0.07);
      downlight(b, (cx0 + cx1) / 2, H - 0.55, z + 0.4, null, 0.06);
    }
    yield;
    // back: glass shelves of snack tubs (pork floss, prawn rolls)
    for (const y of [0.2, 0.75, 1.3, 1.85]) {
      b.slab({ ...M.glass, opacity: 0.35 }, 0.2, y, D - 1.2, cx0 - 0.1, y + 0.012, D - WT - 0.05);
      if (y > 1.8) {
        // the top shelf: red gift boxes, stacked
        g.shelfX(0.25, cx0 - 0.15, D - 1.2, -1, 0.9, y + 0.012, 0.5, ITEMS.giftbox, 1);
        continue;
      }
      // clear tubs of pork floss and prawn rolls with red or gold lids, two deep, not quite in line
      for (const zz of [D - 0.95, D - 0.7]) {
        for (let x = 0.32; x < cx0 - 0.2; x += 0.18 + g.r() * 0.02) {
          if (g.r() < 0.1) continue;
          const xx = x + (g.r() - 0.5) * 0.02, z1 = zz + (g.r() - 0.5) * 0.04, hh = 0.17;
          // two high: tall clear tubs of prawn rolls and love letters with a maroon label band and gold lid
          for (let st = 0; st < (y < 1 ? 2 : 1); st++) {
            const yy = y + 0.012 + st * (hh + 0.028);
            g.add('can', g.cell('herb', y > 1 ? 4 : 5), xx, yy + 0.004, z1, 0.14, hh * 0.92, 0.14, g.r() * 6);
            g.add('glass', null, xx, yy, z1, 0.15, hh, 0.15);
            g.add('can', g.cell('solid', 1), xx, yy + hh * 0.35, z1, 0.158, hh * 0.32, 0.158, 0, 0, 0, 0.9);
            g.add('tin', g.cell('solid', 0), xx, yy + hh, z1, 0.16, 0.026, 0.16, 0, 0, 0, 0.95);
          }
        }
      }
    }
    g.flush(root);
  },
  people(L) {
    const W = L.width;
    return [
      { x: W - 0.8, z: 2.6, face: -Math.PI / 2, role: 'staff', female: false, talk: true, attire: { shirt: '#b3202a', apron: '#f2efe8' } },
      { x: W - 0.8, z: 5.0, face: -Math.PI / 2, role: 'staff', female: true, attire: { shirt: '#b3202a' } },
      { x: W - 2.5, z: 3.4, face: Math.PI / 2, role: 'standing', female: true, talk: true },
      { x: W - 2.6, z: 2.4, face: Math.PI * 0.7, role: 'standing', female: false },
    ];
  },
  lights: (L) => [
    { x: L.width - 1.6, y: L.height - 0.7, z: 2.5, color: '#ffe2c0', intensity: 12, distance: 7 },
    { x: L.width - 1.6, y: L.height - 0.7, z: L.depth - 3, color: '#ffe2c0', intensity: 12, distance: 7 },
  ],
  counters: (L) => [{ spot: 'interior-limcheeguan', menu: 'limcheeguan', x: L.width - 2.45, z: 2.9 }],
};

// ================================================================== Thye Shen Medical Hall

function medHallPanel(c: CanvasRenderingContext2D, w: number, h: number) {
  // black vertical panel with gold lettering beside the drawer wall (refs/medhall/t04.jpg)
  c.fillStyle = '#111';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#b8913f';
  c.lineWidth = 4;
  c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = '#d6b25e';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const big = ['泰', '生', '藥', '行'];
  big.forEach((ch, i) => {
    c.font = `700 ${Math.round(w * 0.5)}px ${CN_SERIF}`;
    c.fillText(ch, w / 2, h * (0.1 + i * 0.13));
  });
  c.font = `500 ${Math.round(w * 0.12)}px ${CN_SERIF}`;
  '創于一九五五年'.split('').forEach((ch, i) => c.fillText(ch, w / 2, h * (0.63 + i * 0.035)));
  fitText(c, 'Thye Shen Medical Hall', w / 2, h * 0.9, w * 0.86, (p) => `600 ${p}px ${EN_FONT}`, Math.round(w * 0.09));
  fitText(c, 'Est. 1955', w / 2, h * 0.94, w * 0.6, (p) => `400 ${p}px ${EN_FONT}`, Math.round(w * 0.08));
}

function medHallFascia(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#121110';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#c8102e';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${Math.round(h * 0.6)}px ${CJK_SERIF}`;
  c.fillText('泰生', w * 0.14, h * 0.5);
  c.fillStyle = '#d6b25e';
  fitText(c, '泰生藥行  Thye Shen Medical Hall', w * 0.6, h * 0.42, w * 0.7, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.34));
  c.fillStyle = '#e8dcc0';
  fitText(c, "Nature's Tonics. Trusted since 1955.", w * 0.6, h * 0.8, w * 0.7, (p) => `italic 400 ${p}px Georgia,serif`, Math.round(h * 0.17));
}

export const MEDHALL: InteriorDef = {
  id: 'medhall',
  en: 'Thye Shen Medical Hall',
  cn: '泰生药行',
  unit: { id: 'medhall', x: 106.3, z: 347.4, nx: 0.787, nz: 0.617 },
  ambience: 'shop',
  layout(o) {
    const W = o.width, D = depthFor(o, 9, 15), H = heightFor(o);
    return layoutOf(W, D, H, [W / 2 - 0.8, W / 2 + 0.8], 2.6, [
      { x0: 0, x1: 0.55, z0: 0.6, z1: D - 4 }, // shelving
      { x0: W - 0.55, x1: W, z0: 0.6, z1: D - 4 },
      { x0: 0.7, x1: W - 0.7, z0: D - 3.95, z1: D - 3.25 }, // glass counter
      { x0: 0, x1: W, z0: D - 0.8, z1: D }, // drawer wall
    ]);
  },
  *build({ b, atlas, L, root }) {
    const W = L.width, D = L.depth, H = L.height;
    const panel = paint(atlas, 220, 900, medHallPanel);
    const fascia = paint(atlas, 1300, 200, medHallFascia);
    const g = new Goods(11);
    shell(b, L, {
      floor: { pbr: 'tiles', color: '#f7f6f2', roughness: 0.15, scale: 1.2, envMapIntensity: 0.9 },
      wall: { color: '#f4f2ed', roughness: 0.7 },
      ceiling: { color: '#f4f3ef', roughness: 0.8 },
      front: 'glass',
      frontFrame: { color: '#1b1a18', roughness: 0.4, metalness: 0.4 },
      door: [W / 2 - 0.8, W / 2 + 0.8],
      doorH: 2.6,
    });
    yield;
    // wall shelving of boxed tonics down both long walls
    const frame: MatSpec = { pbr: 'wood', color: '#c9925c', roughness: 0.5, scale: 0.8 };
    for (const [xw, f] of [[WT, 1], [W - WT, -1]] as [number, 1 | -1][]) {
      const levels = [0.15, 0.6, 1.05, 1.5, 1.95];
      const z0 = 0.7, z1 = D - 4.1, ry = f > 0 ? Math.PI / 2 : -Math.PI / 2;
      shelfBayZ(b, z0, z1, xw, 0.42, f, levels, frame, [], xw);
      b.box(frame, xw + f * 0.21, 2.23, (z0 + z1) / 2, 0.42, 0.02, z1 - z0);
      levels.forEach((y, i) => {
        if (i === 2) {
          // a shelf of apothecary jars with handwritten labels
          for (let z = z0 + 0.2; z < z1 - 0.15; z += 0.25 + g.r() * 0.05) if (g.r() > 0.08) herbJarG(g, xw + f * (0.2 + g.r() * 0.03), y, z, Math.floor(g.r() * 8), 0.19, 0.3, ry);
        } else g.shelfZ(z0 + 0.04, z1 - 0.04, xw + f * 0.42, f, 0.38, y, 0.4, ITEMS.tonic);
      });
      // presentation boxes along the top, a few leaning
      g.shelfZ(z0 + 0.04, z1 - 0.04, xw + f * 0.42, f, 0.38, 2.25, 0.5, (gg) => ({ ...ITEMS.tonic(gg), stack: 2 }), 1);
    }
    yield;
    // the curved-front glass counter of dried goods, with jars on top
    displayCounterX(b, 0.7, W - 0.7, D - 3.6, 0.65, 1.0, (bb, x0, x1, y, z0, z1) => {
      // white trays heaped with dried herbs, roots and berries
      let k = 0;
      for (let x = x0 + 0.16; x < x1 - 0.12; x += 0.3) {
        const zc = (z0 + z1) / 2, hk = k++ % 8;
        g.add('box', g.cell('solid', 2), x, y, zc, 0.27, 0.025, z1 - z0 - 0.08);
        for (let m = 0; m < 3; m++)
          g.add('sheet', g.cell('herb', hk), x + (g.r() - 0.5) * 0.04, y + 0.022 + m * 0.014, zc + (g.r() - 0.5) * 0.05, 0.24 - m * 0.06, 0.016, z1 - z0 - 0.14 - m * 0.1, g.r() * 0.5);
      }
    });
    for (const [x, k] of [[1.6, 0], [1.95, 1], [W - 1.75, 3], [W - 1.42, 2]]) herbJarG(g, x, 1.0, D - 3.55, k, 0.22, 0.34, Math.PI);
    yield;
    // wrapping paper and a tied parcel by the scale
    for (let m = 0; m < 8; m++) g.add('box', g.cell('paper', 0), W / 2 + 0.05 + (g.r() - 0.5) * 0.02, 1.0 + m * 0.003, D - 3.5, 0.36, 0.003, 0.28, (g.r() - 0.5) * 0.15);
    g.add('box', g.cell('paper', 1), W / 2 + 0.32, 1.0, D - 3.55, 0.15, 0.06, 0.11, 0.3);
    g.add('box', g.cell('solid', 1), W / 2 + 0.32, 1.0, D - 3.55, 0.155, 0.062, 0.005, 0.3);
    yield;
    // cashier with a lucky cat at the right end
    b.box({ color: '#151515', roughness: 0.4 }, W - 1.05, 1.0, D - 3.55, 0.3, 0.06, 0.25);
    b.box({ color: '#222', roughness: 0.2 }, W - 1.05, 1.06, D - 3.45, 0.26, 0.2, 0.02);
    b.sphere({ color: '#f5f2ea', roughness: 0.3 }, W - 0.85, 1.07, D - 3.55, 0.06, 1, 1.2, 1);
    b.sphere({ color: '#f5f2ea', roughness: 0.3 }, W - 0.85, 1.19, D - 3.55, 0.05);
    scale(b, 1.15, 1.0, D - 3.55);
    yield;
    // 百子柜 drawer wall at the back in a red surround, the black heritage panel beside it
    b.slab({ color: '#b0141c', roughness: 0.5 }, WT, 0, D - 0.75, W - WT, H, D - WT);
    drawerWall(b, 0.5, W - 1.4, D - 0.75, 0.75, 2.85, 10, 6);
    {
      // a handwritten paper label on every drawer
      const dw = (W - 1.4 - 0.5) / 10, dh = (2.85 - 0.75) / 6;
      for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++)
        g.add('plane', g.cell('drawer', i * 6 + j), 0.5 + (i + 0.5) * dw, 0.75 + 0.03 + j * dh + 0.015, D - 0.75 - 0.627, dw - 0.03, dh - 0.03, 0.01, Math.PI);
    }
    b.slab({ color: '#151515', roughness: 0.5 }, WT, 0, D - 0.82, W - WT, 0.75, D - 0.75);
    b.box({ color: '#151515', roughness: 0.5 }, W - 0.85, 0.75, D - 0.78, 0.5, 2.2, 0.05);
    b.panel(ATLAS, W - 0.85, 1.85, D - 0.81, 0.44, 1.8, Math.PI, panel);
    yield;
    // fascia over the drawer wall
    b.box({ color: '#121110', roughness: 0.5 }, W / 2, H - 0.55, D - 0.8, W - 0.3, 0.5, 0.08);
    b.panel(ATLAS, W / 2, H - 0.3, D - 0.845, Math.min(W - 0.4, 3.2), 0.48, Math.PI, fascia);
    yield;
    // track spots
    for (const x of [1.2, W - 1.2]) {
      b.box({ color: '#1b1b1b', roughness: 0.4 }, x, H - 0.04, D / 2, 0.04, 0.04, D - 1);
      for (let z = 1.2; z < D - 1; z += 1.5) {
        b.cyl({ color: '#1b1b1b', roughness: 0.4 }, x, H - 0.25, z, 0.04, 0.04, 0.2, 10);
        b.cyl(M.lampCool, x, H - 0.26, z, 0.03, 0.03, 0.01, 10);
      }
    }
    cassetteAC(b, W / 2, D * 0.35, H);
    yield;
    // red lanterns at the doorway
    for (const x of [W / 2 - 1.1, W / 2 + 1.1]) {
      b.sphere({ color: '#c8102e', roughness: 0.5, emissive: '#601010', emissiveIntensity: 0.3 }, x, 2.6, 0.5, 0.18, 1, 0.85, 1);
      b.cyl(GOLD, x, 2.43, 0.5, 0.06, 0.06, 0.03, 10);
      b.cyl(GOLD, x, 2.74, 0.5, 0.06, 0.06, 0.03, 10);
    }
    g.flush(root);
  },
  people(L) {
    const W = L.width, D = L.depth;
    return [
      { x: W / 2 - 0.4, z: D - 2.8, face: Math.PI, role: 'staff', female: true, talk: true },
      { x: W - 1.05, z: D - 2.9, face: Math.PI, role: 'staff', female: false },
      { x: W / 2 + 0.3, z: D - 4.5, face: 0, role: 'standing', female: false },
    ];
  },
  lights: (L) => [
    { x: L.width / 2, y: L.height - 0.5, z: L.depth * 0.3, color: '#fff7ea', intensity: 12, distance: 9 },
    { x: L.width / 2, y: L.height - 0.5, z: L.depth - 2.5, color: '#ffe9c8', intensity: 13, distance: 7 },
  ],
  counters: (L) => [{ spot: 'interior-medhall', menu: 'medhall', x: L.width / 2 - 0.3, z: L.depth - 4.4 }],
};

// ================================================================== Giftmaker, Pagoda St

function priceStrip(c: CanvasRenderingContext2D, w: number, h: number, text: string, bg = '#1f4fa3', fg = '#ffffff') {
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, text, w / 2, h / 2 + 1, w * 0.94, (p) => `800 ${p}px ${EN_FONT}`, Math.round(h * 0.7));
}

function cashierSign(c: CanvasRenderingContext2D, w: number, h: number) {
  priceStrip(c, w, h, 'CASHIER', '#1f4fa3');
}

const souvenirSpinners = (W: number): [number, number][] => [[0.95, 1.05], [W - 0.95, 1.05]];

/** A wire postcard spinner: a pole with four faces of pockets, cards slightly tipped back. */
function postcardSpinner(b: Builder, g: Goods, x: number, z: number) {
  b.cyl(M.steel, x, 0, z, 0.12, 0.16, 0.03, 12);
  b.cyl(M.steel, x, 0.03, z, 0.012, 0.012, 1.75, 6);
  const turn = g.r() * 1.5;
  for (let k = 0; k < 4; k++) {
    const a = turn + (k * Math.PI) / 2, fx = Math.sin(a), fz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
    for (let r = 0; r < 5; r++) {
      const y = 0.5 + r * 0.25;
      g.add('box', g.cell('solid', 3), x + fx * 0.17, y - 0.01, z + fz * 0.17, 0.34, 0.006, 0.02, a);
      for (const o of [-0.08, 0.08]) if (g.r() > 0.06)
        g.add('plane', g.cell('postcard'), x + fx * 0.16 + tx * o, y, z + fz * 0.16 + tz * o, 0.145, 0.2, 0.01, a + (g.r() - 0.5) * 0.06, -0.12);
    }
  }
}

export const SOUVENIR: InteriorDef = {
  id: 'souvenir',
  en: 'Giftmaker',
  cn: '纪念品店',
  unit: { id: 'souvenir', x: 68.2, z: 304.9, nx: 0.501, nz: -0.865 },
  ambience: 'shop',
  layout(o) {
    const W = o.width, D = depthFor(o, 8, 13), H = heightFor(o);
    return layoutOf(W, D, H, [0.35, W - 0.35], 2.9, [
      { x0: 0, x1: 0.45, z0: 0, z1: D }, // pegboard walls
      { x0: W - 0.45, x1: W, z0: 0, z1: D },
      { x0: W / 2 - 0.45, x1: W / 2 + 0.45, z0: 2.2, z1: D - 3.6 }, // central gondola
      { x0: W / 2 - 1.5, x1: W - 0.45, z0: D - 2.6, z1: D - 1.9 }, // cashier counter
      { x0: W / 2 - 0.4, x1: W / 2 + 0.4, z0: 0.7, z1: 1.5, low: true }, // chocolate dump bin
      ...souvenirSpinners(W).map(([x, z]) => ({ x0: x - 0.24, x1: x + 0.24, z0: z - 0.24, z1: z + 0.24 })), // postcard spinners
    ]);
  },
  *build({ b, atlas, L, root }) {
    const W = L.width, D = L.depth, H = L.height;
    const R = {
      two: paint(atlas, 600, 70, (c, w, h) => priceStrip(c, w, h, '2 FOR $10')),
      three: paint(atlas, 600, 70, (c, w, h) => priceStrip(c, w, h, '3 FOR $10')),
      choc: paint(atlas, 420, 120, (c, w, h) => priceStrip(c, w, h, 'I ♥ SINGAPORE Chocolate 2 for $15', '#c8102e')),
      tag: paint(atlas, 220, 90, (c, w, h) => priceStrip(c, w, h, '1 for $4 / 3 for $10', '#f2d21b', '#c8102e')),
      cashier: paint(atlas, 360, 90, cashierSign),
    };
    const g = new Goods(23);
    shell(b, L, {
      floor: { pbr: 'woodfloor', color: '#d9c19a', roughness: 0.45, scale: 1.5 },
      wall: { color: '#f2d21b', roughness: 0.75 },
      ceiling: { color: '#f2f1ec', roughness: 0.85 },
      front: 'solid',
      frontFrame: { color: '#2f8f87', roughness: 0.6 },
      door: [0.35, W - 0.35],
      doorH: 2.9,
    });
    yield;
    // pegboard walls packed with magnets, with blue price header strips (yellow wall above)
    for (const [xw, f] of [[WT, 1], [W - WT, -1]] as [number, 1 | -1][]) {
      const ry = f > 0 ? Math.PI / 2 : -Math.PI / 2;
      b.slab({ color: '#e9e4d8', roughness: 0.8 }, Math.min(xw, xw + f * 0.04), 0, 0.3, Math.max(xw, xw + f * 0.04), 2.3, D - 0.3);
      for (let z = 0.4; z < D - 0.6; z += 2.4) {
        const len = Math.min(2.3, D - 0.4 - z);
        b.panel(ATLAS, xw + f * 0.045, 2.22, z + len / 2, len, 0.16, ry, (z / 2.4) % 2 < 1 ? R.two : R.three);
        // pegboard hooks, each with a few hanging cards: magnets under '3 FOR $10', keychains under '2 FOR $10'
        const kind = (z / 2.4) % 2 < 1 ? 'keychain' : 'magnet';
        for (let zz = z + 0.1; zz < z + len - 0.08; zz += 0.155 + g.r() * 0.02)
          for (const y of [0.42, 0.74, 1.06, 1.38, 1.7]) if (g.r() > 0.07) hangCard(g, kind, xw + f * 0.045, y + (g.r() - 0.5) * 0.02, zz, 0.105, 0.15, ry, 0.11);
      }
    }
    yield;
    // postcard spinners by the door
    for (const [x, z] of souvenirSpinners(W)) postcardSpinner(b, g, x, z);
    yield;
    // T-shirts on hangers along a rail over the back shelves
    {
      const ry = H - 0.28;
      b.box(M.steel, W / 2, ry, D - 0.32, W - 1.0, 0.02, 0.02);
      for (let x = 0.75; x < W - 0.7; x += 0.36 + g.r() * 0.05) {
        b.box(M.black, x, ry - 0.09, D - 0.32, 0.34, 0.012, 0.012);
        g.add('plane', g.cell('tshirt'), x, ry - 0.6, D - 0.34 + g.r() * 0.02, 0.5, 0.56, 0.01, Math.PI + (g.r() - 0.5) * 0.15);
      }
    }
    yield;
    // central gondola: double-sided shelves of tins, T-shirts and Merlions
    const gx = W / 2, gz0 = 2.2, gz1 = D - 3.6;
    b.slab({ color: '#efefec', roughness: 0.6 }, gx - 0.05, 0, gz0, gx + 0.05, 1.5, gz1);
    for (const f of [1, -1] as (1 | -1)[]) {
      shelfBayZ(b, gz0, gz1, gx + f * 0.05, 0.36, f, [0.12, 0.5, 0.9, 1.28], { color: '#f4f4f2', roughness: 0.5 }, [], 17 + f);
      const xf = gx + f * 0.41;
      g.shelfZ(gz0 + 0.04, gz1 - 0.04, xf, f, 0.32, 0.12, 0.34, ITEMS.tin);
      g.shelfZ(gz0 + 0.04, gz1 - 0.04, xf, f, 0.32, 0.5, 0.36, mixOf([3, ITEMS.box], [2, ITEMS.tin]));
      g.shelfZ(gz0 + 0.04, gz1 - 0.04, xf, f, 0.32, 0.9, 0.34, mixOf([2, ITEMS.choc], [2, ITEMS.box]));
      // folded T-shirts in stacks on the top shelf
      for (let z = gz0 + 0.18; z < gz1 - 0.15; z += 0.3 + g.r() * 0.04) {
        const n = 3 + Math.floor(g.r() * 5), k = [1, 2, 4, 1, 2][Math.floor(g.r() * 5)];
        const xs = xf - f * 0.16;
        for (let m = 0; m < n; m++) g.add('box', g.cell('solid', k), xs + (g.r() - 0.5) * 0.02, 1.28 + m * 0.034, z + (g.r() - 0.5) * 0.015, 0.27 + g.r() * 0.02, 0.031, 0.25 + g.r() * 0.02, (g.r() - 0.5) * 0.08);
        // the top shirt shows its print, laid flat, reading the right way up from the aisle
        const ry = f > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.add('plane', g.cell('tshirt'), xs + Math.sin(ry) * 0.15, 1.28 + n * 0.034 + 0.002, z + Math.cos(ry) * 0.15, 0.36, 0.3, 0.01, ry, -Math.PI / 2);
      }
    }
    b.panel(ATLAS, gx, 1.62, gz0 - 0.01, 0.9, 0.24, Math.PI, R.tag);
    yield;
    // chocolate dump bin by the door
    b.slab({ color: '#c8102e', roughness: 0.5 }, gx - 0.35, 0, 0.75, gx + 0.35, 0.75, 1.45);
    yield;
    // a heap of chocolate boxes, tossed in, and the '2 for $15' card on a stick
    for (let i = 0; i < 46; i++)
      g.add('box', g.cell('choc'), gx + (g.r() - 0.5) * 0.52, 0.72 + g.r() * 0.05 + (i / 46) * 0.06, 1.1 + (g.r() - 0.5) * 0.56, 0.18, 0.04, 0.12, g.r() * 6.28, (g.r() - 0.5) * 0.5, (g.r() - 0.5) * 0.5);
    b.cyl(M.steel, gx + 0.2, 0.75, 1.3, 0.006, 0.006, 0.45, 6);
    g.add('plane', g.cell('sign', 0), gx + 0.2, 1.05, 1.29, 0.24, 0.24, 0.01, Math.PI + 0.25);
    b.panel(ATLAS, gx, 0.5, 0.74, 0.68, 0.2, Math.PI, R.choc);
    yield;
    // cashier counter at the back with the hanging blue sign
    b.slab({ color: '#f1efe9', roughness: 0.5 }, W / 2 - 1.4, 0, D - 2.55, W - 0.5, 1.0, D - 1.95);
    b.slab({ ...M.glass, opacity: 0.3 }, W / 2 - 1.42, 1.0, D - 2.57, W - 0.48, 1.02, D - 1.93);
    b.box({ color: '#151515', roughness: 0.4 }, W - 1.2, 1.02, D - 2.25, 0.3, 0.06, 0.25);
    b.box({ color: '#222', roughness: 0.2 }, W - 1.2, 1.08, D - 2.15, 0.26, 0.2, 0.02);
    for (let k = 0; k < 5; k++) b.sphere({ color: k % 2 ? '#f5f2ea' : '#f2d21b', roughness: 0.3 }, W / 2 - 1.1 + k * 0.18, 1.08, D - 2.3, 0.05, 1, 1.2, 1);
    b.box({ color: '#1f4fa3', roughness: 0.5 }, W / 2, 2.35, D - 2.3, 1.0, 0.25, 0.03);
    b.panel(ATLAS, W / 2, 2.475, D - 2.33, 0.98, 0.24, Math.PI, R.cashier);
    b.panel(ATLAS, W / 2, 2.475, D - 2.27, 0.98, 0.24, 0, R.cashier);
    for (const dx of [-0.4, 0.4]) b.cyl(M.black, W / 2 + dx, 2.6, D - 2.3, 0.003, 0.003, H - 2.6, 4);
    yield;
    // back stock shelves
    for (const y of [0.3, 0.8, 1.3, 1.8]) {
      b.slab({ color: '#f4f4f2', roughness: 0.5 }, 0.5, y, D - 0.55, W - 0.5, y + 0.02, D - WT);
      g.shelfX(0.55, W - 0.55, D - 0.55, -1, 0.4, y + 0.02, 0.42, mixOf([2, ITEMS.tin], [3, ITEMS.box], [1, ITEMS.choc]));
    }
    yield;
    // rows of fluorescent tubes
    for (let z = 1.0; z < D - 0.5; z += 1.6) for (const x of [W * 0.3, W * 0.7]) tubeBatten(b, x, H - 0.02, z, 1.2, Math.PI / 2);
    for (const z of [D * 0.4]) b.cyl(M.black, WT + 0.2, 2.6, z, 0.18, 0.18, 0.06, 16);
    g.flush(root);
  },
  people(L) {
    const W = L.width, D = L.depth;
    return [
      { x: W / 2 - 0.3, z: D - 1.5, face: Math.PI, role: 'staff', female: true, talk: true },
      { x: 1.2, z: D * 0.45, face: -Math.PI / 2, role: 'standing', female: true },
      { x: W - 1.15, z: 3.0, face: Math.PI / 2, role: 'standing', female: false, talk: true },
    ];
  },
  lights: (L) => [
    { x: L.width / 2, y: L.height - 0.4, z: L.depth * 0.3, color: '#f6f8ff', intensity: 14, distance: 9 },
    { x: L.width / 2, y: L.height - 0.4, z: L.depth - 2.5, color: '#f6f8ff', intensity: 13, distance: 8 },
  ],
  counters: (L) => [{ spot: 'interior-souvenir', menu: 'souvenir', x: L.width / 2 - 0.6, z: L.depth - 3.1 }],
};

// ================================================================== 8-Twelve, 50 Club St

function welcomeSign(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, w, h);
  // plain two-band board in the shop's own blue (no chain's stripe palette)
  c.fillStyle = '#1b5e9e';
  c.fillRect(0, 0, w, h * 0.12);
  c.fillStyle = '#1b5e9e';
  c.fillRect(0, h * 0.88, w, h * 0.12);
  c.fillStyle = '#1b5e9e';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, 'WELCOME', w / 2, h * 0.36, w * 0.9, (p) => `800 ${p}px ${EN_FONT}`, Math.round(h * 0.3));
  c.fillStyle = '#2b2b2b';
  fitText(c, '欢迎光临', w / 2, h * 0.66, w * 0.9, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.28));
}

function rteSign(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#151515';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, 'Ready To Eat', w / 2, h / 2, w * 0.9, (p) => `700 ${p}px ${EN_FONT}`, Math.round(h * 0.55));
}

function hoursSticker(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#1a1a1a';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, 'Operating Hours', w / 2, h * 0.3, w * 0.9, (p) => `600 ${p}px ${EN_FONT}`, Math.round(h * 0.2));
  fitText(c, 'Mon - Sun 24 hours', w / 2, h * 0.65, w * 0.9, (p) => `800 ${p}px ${EN_FONT}`, Math.round(h * 0.24));
}

export const SEVEN: InteriorDef = {
  id: 'seven',
  en: '8-Twelve Club Street',
  cn: '便利店',
  unit: { id: 'seven', x: -152.7, z: 132.1, nx: -0.828, nz: -0.561 },
  ambience: 'shop',
  layout(o) {
    const W = o.width, D = depthFor(o, 8, 14), H = heightFor(o);
    return layoutOf(W, D, H, [0.45, 1.75], 2.5, [
      { x0: 0, x1: 0.85, z0: 2.6, z1: D - 1.2 }, // fridges
      { x0: W - 0.55, x1: W, z0: 3.4, z1: D - 1.2 }, // wall gondola
      { x0: W / 2 - 0.1, x1: W / 2 + 0.75, z0: 4.0, z1: D - 3.2 }, // island gondola
      { x0: 2.6, x1: W, z0: 0.5, z1: 2.6 }, // cashier counter and the space behind it
      { x0: 0, x1: W, z0: D - 0.7, z1: D }, // back stock
    ]);
  },
  *build({ b, atlas, L, root }) {
    const W = L.width, D = L.depth, H = L.height;
    const g = new Goods(41);
    const R = {
      welcome: paint(atlas, 500, 200, welcomeSign),
      rte: paint(atlas, 500, 90, rteSign),
      hours: paint(atlas, 260, 160, hoursSticker),
    };
    shell(b, L, {
      floor: { pbr: 'tiles', color: '#f8f8f6', roughness: 0.12, scale: 1.2, envMapIntensity: 0.9 },
      wall: { color: '#f4f4f1', roughness: 0.75 },
      ceiling: { color: '#f4f4f1', roughness: 0.85 },
      front: 'glass',
      frontFrame: { color: '#efe8d4', roughness: 0.6 },
      door: [0.45, 1.75],
      doorH: 2.5,
    });
    b.panel(ATLAS, 2.2, 1.5, FT + 0.012, 0.26, 0.16, 0, R.hours);
    yield;
    // hanging welcome sign inside the door
    b.box(M.whitePaint, 1.1, 2.6, 0.5, 0.82, 0.32, 0.02);
    b.panel(ATLAS, 1.1, 2.76, 0.488, 0.8, 0.3, Math.PI, R.welcome);
    b.panel(ATLAS, 1.1, 2.76, 0.512, 0.8, 0.3, 0, R.welcome);
    for (const dx of [-0.35, 0.35]) b.cyl(M.black, 1.1 + dx, 2.92, 0.5, 0.003, 0.003, H - 2.92, 4);
    yield;
    // glass-door fridges along the left wall
    fridgeBankZ(b, 2.7, D - 1.3, WT, 1, 2.1, 5, false);
    for (const y of [0.18, 0.6, 1.0, 1.4])
      g.shelfZ(2.76, D - 1.36, WT + 0.64, 1, 0.5, y, 0.34, y < 0.5 ? (gg) => ITEMS.bottle(gg, true) : mixOf([2, (gg) => ITEMS.bottle(gg, true)], [1, (gg) => ITEMS.can(gg, true)]), 1);
    yield;
    // gondolas: one on the right wall, one island
    const pal = ['#d62828', '#f59e0b', '#16a34a', '#1d4ed8', '#f4f4f4', '#7c3aed', '#facc15', '#be185d'];
    const wallLv = [0.12, 0.5, 0.88, 1.26, 1.64];
    shelfBayZ(b, 3.5, D - 1.3, W - WT, 0.42, -1, wallLv, { color: '#eeeeec', roughness: 0.5 }, [], 41);
    {
      // the instant-noodle cup wall nearest the door, then boxed and bagged snacks
      const zm = (3.5 + D - 1.3) / 2, xf = W - WT - 0.42;
      for (const y of wallLv) {
        g.shelfZ(3.54, zm, xf, -1, 0.38, y, 0.34, ITEMS.noodle);
        g.shelfZ(zm + 0.02, D - 1.34, xf, -1, 0.38, y, 0.34, y < 0.4 ? ITEMS.box : mixOf([3, ITEMS.snack], [1, ITEMS.box]));
      }
    }
    for (const f of [1, -1] as (1 | -1)[]) {
      shelfBayZ(b, 4.0, D - 3.2, W / 2 + 0.33 + f * 0.05, 0.34, f, [0.12, 0.5, 0.88, 1.26], { color: '#eeeeec', roughness: 0.5 }, [], 52 + f);
      for (const y of [0.12, 0.5, 0.88, 1.26])
        g.shelfZ(4.04, D - 3.24, W / 2 + 0.33 + f * 0.39, f, 0.3, y, 0.33, y < 0.3 ? mixOf([1, ITEMS.box], [1, ITEMS.noodle]) : mixOf([4, ITEMS.snack], [1, ITEMS.box]));
    }
    void pal;
    yield;
    // ready-to-eat corner: black laminate counter, microwave, warmer cabinet
    b.slab({ color: '#1b1b1b', roughness: 0.35 }, W / 2 - 0.1, 0, D - 3.0, W - 0.6, 0.95, D - 2.4);
    b.box({ color: '#e8e8e6', roughness: 0.4 }, W - 1.0, 0.95, D - 2.7, 0.5, 0.3, 0.38);
    b.box({ color: '#111', roughness: 0.1 }, W - 1.0, 1.0, D - 2.9, 0.3, 0.2, 0.01);
    {
      // the glass hot-food warmer: steel frame, glowing back, two racks of buns and puffs
      const wx = W / 2 + 0.35, wz = D - 2.7, y0 = 0.95, frameM: MatSpec = { color: '#d9d9d6', roughness: 0.3, metalness: 0.5 };
      b.box(frameM, wx, y0, wz, 0.6, 0.04, 0.45);
      b.box(frameM, wx, y0 + 0.51, wz, 0.6, 0.06, 0.45);
      b.box(frameM, wx - 0.29, y0, wz, 0.02, 0.55, 0.45);
      b.box(frameM, wx + 0.29, y0, wz, 0.02, 0.55, 0.45);
      b.panel({ color: '#ffd59a', emissive: '#ffb560', emissiveIntensity: 0.7, noAO: true }, wx, y0 + 0.28, wz + 0.215, 0.56, 0.48, Math.PI);
      b.panel({ ...M.glass, side: THREE.DoubleSide }, wx, y0 + 0.28, wz - 0.225, 0.58, 0.5, 0);
      b.box(M.steel, wx, y0 + 0.27, wz, 0.56, 0.008, 0.42);
      for (const yb of [y0 + 0.04, y0 + 0.278])
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++)
          if (g.r() > 0.12) g.add('bun', g.cell('solid', yb > 1.1 ? 5 : 2), wx - 0.21 + i * 0.14 + (g.r() - 0.5) * 0.02, yb, wz - 0.08 + j * 0.15, 0.11, 0.075, 0.11, g.r() * 6, 0, 0, 0.95);
    }
    b.box(M.black, (W / 2 + W - 0.6) / 2, 2.3, D - 2.7, 1.4, 0.2, 0.03);
    b.panel(ATLAS, (W / 2 + W - 0.6) / 2, 2.4, D - 2.72, 1.38, 0.19, Math.PI, R.rte);
    yield;
    // cashier counter near the door; cigarettes stay in closed cabinets behind it (display ban)
    b.slab({ color: '#f0eee8', roughness: 0.45 }, 2.6, 0, 0.6, 3.25, 1.0, 2.5);
    b.slab({ color: '#2a2a2a', roughness: 0.4 }, 2.58, 1.0, 0.58, 3.27, 1.03, 2.52);
    b.box({ color: '#151515', roughness: 0.4 }, 2.95, 1.03, 1.8, 0.28, 0.06, 0.3);
    b.box({ color: '#222', roughness: 0.2 }, 3.05, 1.09, 1.8, 0.02, 0.22, 0.28);
    yield;
    // card terminal on its stand beside the register, and the cashless QR stand
    b.box({ color: '#2b2b2d', roughness: 0.4 }, 2.85, 1.03, 1.3, 0.12, 0.02, 0.12);
    b.box({ color: '#1c1c1e', roughness: 0.3 }, 2.85, 1.05, 1.3, 0.08, 0.16, 0.035);
    b.box({ color: '#0d1b2a', roughness: 0.1, emissive: '#2a6fd6', emissiveIntensity: 0.4 }, 2.85, 1.14, 1.282, 0.06, 0.05, 0.002);
    b.box({ color: '#f2f2f0', roughness: 0.5 }, 2.85, 1.03, 2.2, 0.1, 0.15, 0.012);
    yield;
    // impulse buys at the till: gum, sweets and small blister packs facing the customer
    g.shelfZ(0.66, 1.45, 2.64, -1, 0.2, 1.03, 0.16, (gg): Item => ({ shape: 'box', cell: gg.cell(gg.r() < 0.5 ? 'blister' : 'box'), w: 0.07 + gg.r() * 0.04, h: 0.1 + gg.r() * 0.05, d: 0.03, stack: 1 }));
    b.slab({ color: '#e2e2de', roughness: 0.5 }, W - 0.5, 0, 0.5, W - WT, 2.4, 2.6);
    for (let z = 0.7; z < 2.5; z += 0.45) b.slab({ color: '#cfcfcb', roughness: 0.4 }, W - 0.505, 0.9, z, W - 0.5, 2.3, z + 0.42);
    yield;
    // ceiling: a grid of downlights and a cassette air-con
    for (let z = 1.2; z < D - 0.5; z += 1.5) for (const x of [W * 0.28, W * 0.72]) downlight(b, x, H, z, null, 0.08);
    cassetteAC(b, W / 2, D * 0.5, H);
    yield;
    // red floor arrows
    for (let z = 3.0; z < D - 2; z += 2.5) b.poly({ color: '#c8102e', roughness: 0.4 }, [[1.2, z], [1.45, z + 0.3], [1.7, z], [1.55, z], [1.55, z - 0.3], [1.35, z - 0.3], [1.35, z]], 0.015);
    g.flush(root);
  },
  people(L) {
    const W = L.width, D = L.depth;
    return [
      { x: 3.85, z: 1.5, face: -Math.PI / 2, role: 'staff', female: false, talk: true, attire: { shirt: '#1f5c3a' } },
      { x: 1.35, z: D * 0.55, face: -Math.PI / 2, role: 'standing', female: true },
      { x: W / 2 - 0.5, z: D - 3.5, face: 0, role: 'standing', female: false },
    ];
  },
  lights: (L) => [
    { x: L.width / 2, y: L.height - 0.4, z: 2.5, color: '#f6f8ff', intensity: 13, distance: 8 },
    { x: L.width / 2, y: L.height - 0.4, z: L.depth - 3.5, color: '#f6f8ff', intensity: 13, distance: 9 },
  ],
  counters: () => [{ spot: 'interior-seven', menu: 'seven', x: 2.15, z: 1.6 }],
};
