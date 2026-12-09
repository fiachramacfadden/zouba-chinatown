// The two fictional rooms of the 红乐 storyline, built with the walk-in interiors kit (src/interiors):
//   MEGASWEE  Megaswee Pte Ltd, Unit 08-08, Swee Tower (Cecil St): ten desks, a whiteboard that says
//             "GPU = 好" (and the Wi-Fi password), a cake shaped like a server, the cat bed of the Head of
//             Sales. On the 8th floor of a tower footprint; you arrive by the "lift" (a mission teleport).
//   SWEE_DC1  an unmarked warehouse off Stanley St: a partition with four signed doors, rows of racks
//             that keep one tray of kaya toast warm, and the screen that is about to crack a chilli recipe.
// Both are sealed rooms (no street doors): the missions walk you in and out through their door points.
// Generic names and signs only; no real company, logo or tenant.
import type { InteriorLayout, Rect } from '../interiors/registry';
import type { InteriorDef } from '../interiors/types';
import { CN_FONT, EN_FONT, fitText, type AtlasRegion, type Builder, type MatSpec, type RoomAtlas } from '../interiors/kit';
import { ATLAS, ATLAS_LIT, cassetteAC, downlight, M, toastPlate, tubeBatten } from '../interiors/props';
import { DC1_D, DC1_DOORS_S, DC1_FRAME, DC1_PARTITION_T, DC1_W, OFFICE_D, OFFICE_FRAME, OFFICE_HONGLE, OFFICE_W } from './places';

const WT = 0.12;
const FT = 0.2;
type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const paint = (atlas: RoomAtlas, w: number, h: number, f: Paint): AtlasRegion => atlas.paint(w, h, f);

function sealed(W: number, D: number, H: number, solids: Rect[]): InteriorLayout {
  return { width: W, depth: D, height: H, wallT: WT, porch: 0, frontT: FT, doors: [], solids };
}

/** Floor, ceiling and four walls (the front wall faces into the room too). */
function box4(b: Builder, L: InteriorLayout, floor: MatSpec, wall: MatSpec, ceiling: MatSpec) {
  const W = L.width, D = L.depth, H = L.height;
  b.floor(floor, 0, FT, W, D, 0.012);
  b.floor(ceiling, 0, 0, W, D, H, false);
  b.wall(wall, WT, FT, WT, D - WT, 0, H, [1, 0]);
  b.wall(wall, W - WT, FT, W - WT, D - WT, 0, H, [-1, 0]);
  b.wall(wall, 0, D - WT, W, D - WT, 0, H, [0, -1]);
  b.wall(wall, 0, FT, W, FT, 0, H, [0, 1]);
}

// ---------------------------------------------------------------- painted surfaces
const centred = (c: CanvasRenderingContext2D) => {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
};

function skyline(c: CanvasRenderingContext2D, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2b3a63');
  g.addColorStop(0.6, '#d9826a');
  g.addColorStop(1, '#f3c08a');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // generic towers (no real skyline), lit windows
  let x = 0;
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (x < w) {
    const bw = 30 + r() * 70, bh = h * (0.35 + r() * 0.6);
    c.fillStyle = `rgb(${30 + r() * 20},${34 + r() * 20},${48 + r() * 24})`;
    c.fillRect(x, h - bh, bw, bh);
    c.fillStyle = 'rgba(255,214,150,0.75)';
    for (let yy = h - bh + 8; yy < h - 6; yy += 10) for (let xx = x + 5; xx < x + bw - 6; xx += 9) if (r() < 0.35) c.fillRect(xx, yy, 4, 5);
    x += bw + 4 + r() * 10;
  }
  // mullions
  c.fillStyle = 'rgba(20,20,24,0.9)';
  for (let k = 0; k <= 8; k++) c.fillRect((w * k) / 8 - 3, 0, 6, h);
}

function whiteboard(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#fbfbf8';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#9aa0a6';
  c.lineWidth = 10;
  c.strokeRect(5, 5, w - 10, h - 10);
  c.fillStyle = '#1d4ed8';
  centred(c);
  fitText(c, 'GPU = 好', w * 0.5, h * 0.24, w * 0.8, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.2));
  c.fillStyle = '#c0262d';
  c.font = `600 ${Math.round(h * 0.09)}px ${EN_FONT}`;
  c.fillText('Q4: 10,000 空气炸锅 ✓', w * 0.5, h * 0.45);
  c.fillStyle = '#1f2937';
  c.font = `500 ${Math.round(h * 0.1)}px ${EN_FONT}`;
  c.fillText('Wi-Fi: swee123lah', w * 0.5, h * 0.7);
  c.strokeStyle = '#16a34a';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(w * 0.12, h * 0.88);
  c.lineTo(w * 0.3, h * 0.8);
  c.lineTo(w * 0.45, h * 0.84);
  c.lineTo(w * 0.62, h * 0.66);
  c.stroke();
}

function plaque(text: string, sub: string, bg = '#141414', fg = '#ffffff'): Paint {
  return (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    centred(c);
    c.fillStyle = fg;
    fitText(c, text, w / 2, h * (sub ? 0.4 : 0.5), w * 0.9, (p) => `700 ${p}px ${EN_FONT}`, Math.round(h * 0.42));
    if (sub) {
      c.fillStyle = 'rgba(255,255,255,0.7)';
      fitText(c, sub, w / 2, h * 0.78, w * 0.9, (p) => `500 ${p}px ${EN_FONT}`, Math.round(h * 0.2));
    }
  };
}

function cnSign(text: string, bg: string, fg: string): Paint {
  return (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = fg;
    c.lineWidth = Math.max(4, h * 0.06);
    c.strokeRect(c.lineWidth, c.lineWidth, w - c.lineWidth * 2, h - c.lineWidth * 2);
    centred(c);
    c.fillStyle = fg;
    fitText(c, text, w / 2, h * 0.54, w * 0.82, (p) => `800 ${p}px ${CN_FONT}`, Math.round(h * 0.6));
  };
}

/** a laminated A4 notice, office style */
function notice(title: string, lines: string[], accent = '#b91c1c'): Paint {
  return (c, w, h) => {
    c.fillStyle = '#fbfaf6';
    c.fillRect(0, 0, w, h);
    c.fillStyle = accent;
    c.fillRect(0, 0, w, h * 0.2);
    centred(c);
    c.fillStyle = '#ffffff';
    fitText(c, title, w / 2, h * 0.1, w * 0.9, (p) => `800 ${p}px ${EN_FONT}`, Math.round(h * 0.12));
    c.fillStyle = '#1f2937';
    lines.forEach((l, i) => fitText(c, l, w / 2, h * (0.36 + i * 0.16), w * 0.88, (p) => `600 ${p}px ${EN_FONT}`, Math.round(h * 0.1)));
  };
}

/** EMPLOYEE OF THE MONTH: the cat, every month */
function catPoster(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#1e3a5f';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#f2b33d';
  c.fillRect(w * 0.06, h * 0.04, w * 0.88, h * 0.92);
  c.fillStyle = '#fffaf0';
  c.fillRect(w * 0.1, h * 0.07, w * 0.8, h * 0.86);
  centred(c);
  c.fillStyle = '#1e3a5f';
  fitText(c, 'EMPLOYEE', w / 2, h * 0.115, w * 0.74, (p) => `800 ${p}px ${EN_FONT}`, Math.round(h * 0.075));
  fitText(c, 'OF THE MONTH', w / 2, h * 0.185, w * 0.74, (p) => `800 ${p}px ${EN_FONT}`, Math.round(h * 0.06));
  // the cat, as a ginger silhouette in a frame
  c.fillStyle = '#e08a3c';
  c.beginPath();
  c.ellipse(w / 2, h * 0.52, w * 0.2, h * 0.15, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(w / 2, h * 0.35, w * 0.12, 0, Math.PI * 2);
  c.fill();
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.moveTo(w / 2 + sx * w * 0.11, h * 0.33);
    c.lineTo(w / 2 + sx * w * 0.09, h * 0.24);
    c.lineTo(w / 2 + sx * w * 0.03, h * 0.28);
    c.fill();
  }
  c.fillStyle = '#1f2937';
  fitText(c, 'HEAD OF SALES', w / 2, h * 0.73, w * 0.7, (p) => `800 ${p}px ${EN_FONT}`, Math.round(h * 0.065));
  c.fillStyle = '#6b7280';
  fitText(c, 'JAN · FEB · MAR · APR · MAY · JUN', w / 2, h * 0.81, w * 0.76, (p) => `600 ${p}px ${EN_FONT}`, Math.round(h * 0.042));
  fitText(c, 'JUL · AUG · SEP · OCT · NOV · DEC', w / 2, h * 0.87, w * 0.76, (p) => `600 ${p}px ${EN_FONT}`, Math.round(h * 0.042));
}

function recipeScreen(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#04110a';
  c.fillRect(0, 0, w, h);
  centred(c);
  c.fillStyle = '#4ade80';
  fitText(c, '鸡饭辣椒酱配方', w / 2, h * 0.24, w * 0.86, (p) => `800 ${p}px ${CN_FONT}`, Math.round(h * 0.2));
  c.fillStyle = '#d1fae5';
  fitText(c, '进度 99.9%', w / 2, h * 0.5, w * 0.6, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.15));
  c.strokeStyle = '#4ade80';
  c.lineWidth = 6;
  c.strokeRect(w * 0.1, h * 0.66, w * 0.8, h * 0.1);
  c.fillStyle = '#22c55e';
  c.fillRect(w * 0.1 + 6, h * 0.66 + 6, (w * 0.8 - 12) * 0.999, h * 0.1 - 12);
  c.fillStyle = 'rgba(209,250,229,0.6)';
  c.font = `500 ${Math.round(h * 0.05)}px ${EN_FONT}`;
  c.fillText('CHILLI · GINGER · GARLIC · ???', w / 2, h * 0.88);
}

// ---------------------------------------------------------------- Megaswee, Unit 08-08
const DESKS: [number, number][] = [];
for (const x of [2.2, 4.6]) for (const z of [4.6, 6.6, 8.6, 10.6, 12.6]) DESKS.push([x, z]);

export const MEGASWEE: InteriorDef = {
  id: 'megaswee',
  en: 'Megaswee Pte Ltd · Swee Tower #08-08',
  cn: 'Megaswee 公司',
  fixed: () => ({ frame: OFFICE_FRAME }),
  ambience: 'cafe',
  layout() {
    const W = OFFICE_W, D = OFFICE_D;
    return sealed(W, D, 3.2, [
      ...DESKS.map(([x, z]) => ({ x0: x - 0.75, x1: x + 0.75, z0: z - 0.4, z1: z + 0.4, low: true })),
      { x0: 7.4, x1: 8.6, z0: 2.4, z1: 3.4, low: true }, // the cake table
      { x0: 8.8, x1: W, z0: 9.6, z1: 10.3, low: true }, // reception counter
    ]);
  },
  build({ b, atlas, L }) {
    const W = L.width, D = L.depth, H = L.height;
    const R = {
      sky: paint(atlas, 1024, 200, skyline),
      board: paint(atlas, 420, 260, whiteboard),
      name: paint(atlas, 600, 120, plaque('MEGASWEE PTE LTD', '#08-08 · SWEE TOWER')),
      boss: paint(atlas, 360, 90, plaque('ALICE HONG', 'FOUNDER & CEO')),
      lift: paint(atlas, 240, 80, plaque('LIFT', '', '#2b2f33')),
      sales: paint(atlas, 260, 70, plaque('HEAD OF SALES', '', '#f4efe4', '#3b2a1e')),
      poster: paint(atlas, 360, 504, catPoster),
      liftRules: paint(atlas, 300, 220, notice('LIFT RULES', ['NO DURIANS', 'NO STATE SECRETS', 'NO CHOPING THE LIFT'])),
      cake: paint(atlas, 200, 120, (c, w, h) => {
        c.fillStyle = '#1f2937';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#38bdf8';
        for (let k = 0; k < 4; k++) c.fillRect(14, 12 + k * 26, w - 28, 12);
        c.fillStyle = '#4ade80';
        for (let k = 0; k < 4; k++) c.fillRect(w - 36, 14 + k * 26, 8, 8);
      }),
    };
    box4(b, L, { color: '#4f555d', roughness: 0.95 }, { color: '#f2f1ec', roughness: 0.8 }, { color: '#f4f4f1', roughness: 0.9 });
    // the view: a long window band over a low sill (painted dusk skyline, no real buildings)
    b.panel({ ...ATLAS_LIT, emissiveIntensity: 0.9 }, W / 2, 1.75, FT + 0.01, W - 0.6, 1.9, 0, R.sky);
    b.slab({ color: '#d9d6cf', roughness: 0.6 }, 0.2, 0.7, FT, W - 0.2, 0.78, FT + 0.25);
    // desks, monitors, chairs
    DESKS.forEach(([x, z], i) => {
      b.slab({ color: '#e9e4da', roughness: 0.5 }, x - 0.7, 0.72, z - 0.35, x + 0.7, 0.75, z + 0.35);
      for (const dx of [-0.65, 0.65]) b.box(M.blackSteel, x + dx, 0, z, 0.04, 0.72, 0.6);
      b.box(M.black, x, 0.75, z + 0.2, 0.55, 0.36, 0.03);
      b.box({ color: i % 3 ? '#0b1220' : '#1e3a5f', emissive: '#1e3a5f', emissiveIntensity: 0.4 }, x, 0.8, z + 0.183, 0.5, 0.28, 0.005);
      b.box(M.black, x, 0.45, z - 0.6, 0.48, 0.06, 0.46);
      b.box(M.black, x, 0.5, z - 0.85, 0.46, 0.55, 0.05);
      b.cyl(M.blackSteel, x, 0, z - 0.6, 0.03, 0.03, 0.45, 6);
    });
    // the whiteboard on the right wall (state secret: the Wi-Fi password)
    b.box({ color: '#c9ccd1', roughness: 0.4 }, W - WT - 0.02, 1.0, 4.6, 0.04, 1.3, 2.1);
    b.panel(ATLAS, W - WT - 0.05, 1.65, 4.6, 2.0, 1.24, -Math.PI / 2, R.board);
    // the Series A cake: shaped like a server rack
    b.slab(M.whiteTop, 7.4, 0.74, 2.4, 8.6, 0.77, 3.4);
    for (const [dx, dz] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]]) b.cyl(M.blackSteel, 8 + dx, 0, 2.9 + dz, 0.02, 0.02, 0.74, 6);
    b.box({ color: '#f4e7d0', roughness: 0.7 }, 8, 0.77, 2.9, 0.5, 0.42, 0.36);
    b.panel(ATLAS, 8, 0.98, 2.719, 0.46, 0.36, Math.PI, R.cake);
    // the Head of Sales' bed, by the window (the cat is in it)
    b.cyl({ color: '#7a5a8c', roughness: 0.9 }, 9.9, 0, 1.0, 0.36, 0.34, 0.12, 18);
    b.sphere({ color: '#e08a3c', roughness: 0.85 }, 9.9, 0.2, 1.0, 0.16, 1.4, 0.7, 1);
    b.sphere({ color: '#e08a3c', roughness: 0.85 }, 9.7, 0.26, 1.18, 0.08);
    b.panel(ATLAS, 9.9, 0.33, 1.38, 0.5, 0.13, Math.PI, R.sales);
    // reception counter by the lift, the name on the back wall, the lift doors
    b.slab({ color: '#cf4a26', roughness: 0.45 }, 8.8, 0, 9.6, W - WT, 1.05, 10.3);
    b.slab(M.whiteTop, 8.75, 1.05, 9.55, W - WT, 1.09, 10.35);
    b.panel(ATLAS, 5.2, 2.2, D - WT - 0.02, 2.6, 0.52, Math.PI, R.name);
    b.panel(ATLAS, 5.2, 1.62, D - WT - 0.02, 1.2, 0.3, Math.PI, R.boss);
    b.box(M.steel, W - 1.6, 0, D - WT - 0.04, 1.2, 2.2, 0.06);
    b.box(M.black, W - 1.6, 0, D - WT - 0.08, 0.02, 2.2, 0.02);
    b.panel(ATLAS, W - 1.6, 2.45, D - WT - 0.02, 0.72, 0.24, Math.PI, R.lift);
    // office humour: the cat is employee of the month (every month), the lift has rules, every chair is choped
    b.panel(ATLAS, WT + 0.05, 1.6, 7.2, 1.1, 1.54, Math.PI / 2, R.poster);
    b.panel(ATLAS, W - 2.65, 1.35, D - WT - 0.02, 0.46, 0.34, Math.PI, R.liftRules);
    DESKS.forEach(([x, z], i) => {
      if (i % 4 === 3) return; // somebody is actually sitting there
      b.box({ color: '#f5f5f0', roughness: 0.9 }, x + 0.06, 0.51, z - 0.62, 0.12, 0.035, 0.08);
      b.box({ color: '#3b82f6', roughness: 0.7 }, x + 0.06, 0.5455, z - 0.62, 0.122, 0.004, 0.03);
    });
    // ceiling
    for (let z = 2; z < D; z += 3) for (const x of [2.5, 6.0, 9.0]) downlight(b, x, H, z, null, 0.09);
    cassetteAC(b, W / 2, D / 2, H);
  },
  people() {
    return [
      { x: 9.9, z: 10.9, face: Math.PI, role: 'staff', female: true, talk: true }, // receptionist
      { x: 6.6, z: 7.4, face: 0.8, role: 'standing', female: false, talk: true },
      { x: 7.5, z: 8.2, face: -2.3, role: 'standing', female: true },
      { x: 8.9, z: 6.0, face: -1.2, role: 'standing', female: false },
    ];
  },
  lights: (L) => [
    { x: OFFICE_HONGLE.s + 3, y: L.height - 0.3, z: OFFICE_HONGLE.t, color: '#fff4e0', intensity: 12, distance: 9 },
    { x: L.width / 2, y: L.height - 0.3, z: L.depth - 3, color: '#fff4e0', intensity: 11, distance: 9 },
  ],
  counters: () => [],
};

// ---------------------------------------------------------------- Swee DC1
/** The four doors in the partition, left to right as you face them from the loading bay. */
export const DC1_SIGNS = ['危险', '出口', '机房', '禁止进入'] as const;
export const DC1_RIGHT_DOOR = DC1_SIGNS.indexOf('机房');

export const SWEE_DC1: InteriorDef = {
  id: 'swee-dc1',
  en: 'Swee DC1 (loading bay)',
  cn: '仓库',
  fixed: () => ({ frame: DC1_FRAME }),
  ambience: 'shop',
  layout() {
    const W = DC1_W, D = DC1_D, P = DC1_PARTITION_T;
    const racks: Rect[] = [];
    for (const x of [2.5, 6.0, 10.0, 13.5]) racks.push({ x0: x - 0.4, x1: x + 0.4, z0: 9.0, z1: 15.0 });
    return sealed(W, D, 5, [{ x0: 0, x1: W, z0: P - 0.12, z1: P + 0.12 }, ...racks]);
  },
  build({ b, atlas, L }) {
    const W = L.width, D = L.depth, H = L.height, P = DC1_PARTITION_T;
    const signs = DC1_SIGNS.map((t) => paint(atlas, 300, 120, t === '危险' ? cnSign(t, '#facc15', '#111111') : t === '出口' ? cnSign(t, '#15803d', '#ffffff') : t === '禁止进入' ? cnSign(t, '#ffffff', '#b91c1c') : cnSign(t, '#1f2937', '#e5e7eb')));
    const screen = paint(atlas, 1024, 420, recipeScreen);
    const chope = paint(atlas, 300, 220, notice('PLEASE', ['DO NOT CHOPE', 'THE SERVERS', 'WITH TISSUE PACKETS'], '#1f2937'));
    const airBox = paint(atlas, 200, 120, (c, w, h) => {
      c.fillStyle = '#c9a46a';
      c.fillRect(0, 0, w, h);
      centred(c);
      c.fillStyle = '#1b1b1b';
      fitText(c, '空气炸锅', w / 2, h * 0.32, w * 0.86, (p) => `800 ${p}px ${CN_FONT}`, Math.round(h * 0.3));
      fitText(c, 'CONTENTS: 100% AIR', w / 2, h * 0.72, w * 0.9, (p) => `700 ${p}px ${EN_FONT}`, Math.round(h * 0.14));
    });
    const exit = paint(atlas, 300, 120, cnSign('出口', '#15803d', '#ffffff'));
    const shutter = paint(atlas, 256, 256, (c, w, h) => {
      c.fillStyle = '#9ca3af';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,0.18)';
      for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 2);
    });
    box4(b, L, { color: '#8e9092', roughness: 0.85 }, { color: '#c9cbcd', roughness: 0.9 }, { color: '#55585b', roughness: 0.9 });
    // loading-bay roller shutter (inside face of the front wall)
    b.panel(ATLAS, W / 2, 1.8, FT + 0.02, 4.2, 3.6, 0, shutter);
    // the partition: a block wall with four doors, each with its sign
    b.slab({ color: '#d4d6d8', roughness: 0.85 }, 0, 0, P - 0.12, W, H, P + 0.12);
    DC1_DOORS_S.forEach((s, i) => {
      b.box({ color: i === DC1_RIGHT_DOOR ? '#374151' : '#6b7280', roughness: 0.5, metalness: 0.3 }, s, 0, P - 0.14, 1.1, 2.2, 0.04);
      b.box(M.chrome, s + 0.38, 1.0, P - 0.17, 0.12, 0.03, 0.03);
      b.panel(ATLAS, s, 2.55, P - 0.165, 0.9, 0.36, Math.PI, signs[i]);
    });
    // the hall: four rows of racks with blinking lights
    for (const x of [2.5, 6.0, 10.0, 13.5]) {
      b.slab({ color: '#0f1115', roughness: 0.5, metalness: 0.4 }, x - 0.4, 0, 9.0, x + 0.4, 2.2, 15.0);
      for (let z = 9.3; z < 14.9; z += 0.6)
        for (const side of [-1, 1]) b.box({ color: '#22c55e', emissive: (Math.round(z * 10) + x) % 3 ? '#22c55e' : '#38bdf8', emissiveIntensity: 1.6, noAO: true }, x + side * 0.405, 0.4 + ((z * 7) % 1.4), z, 0.01, 0.03, 0.06);
    }
    // a notice on the first rack, and somebody has choped it anyway (a tissue packet on top)
    b.panel(ATLAS, 6.0, 1.25, 8.985, 0.5, 0.37, Math.PI, chope);
    b.box({ color: '#f5f5f0', roughness: 0.9 }, 6.0, 2.2, 9.4, 0.12, 0.035, 0.08);
    b.box({ color: '#3b82f6', roughness: 0.7 }, 6.0, 2.2355, 9.4, 0.122, 0.004, 0.03);
    // the "air fryer" boxes in the bay
    for (const [bx, by] of [[8.0, 0], [8.0, 0.5], [8.65, 0], [11.7, 0]] as [number, number][]) {
      b.box({ color: '#c9a46a', roughness: 0.85 }, bx, by, 5.8, 0.6, 0.48, 0.5);
      b.panel(ATLAS, bx, by + 0.24, 5.545, 0.5, 0.3, Math.PI, airBox);
    }
    // one tray of kaya toast, kept warm on top of a rack
    toastPlate(b, 6.0, 2.21, 12.0);
    toastPlate(b, 6.0, 2.21, 12.35);
    // the screen
    b.box(M.black, W / 2, 1.0, D - WT - 0.06, 8.2, 3.4, 0.08);
    b.panel({ ...ATLAS_LIT, emissiveIntensity: 1.2 }, W / 2, 2.7, D - WT - 0.11, 8.0, 3.28, Math.PI, screen);
    // the way out: a fire door in the hall's right-hand corner
    b.box({ color: '#15803d', roughness: 0.5 }, W - WT - 0.03, 0, D - 2.2, 0.04, 2.2, 1.1);
    b.panel(ATLAS, W - WT - 0.06, 2.55, D - 2.2, 0.9, 0.36, -Math.PI / 2, exit);
    for (let z = 1.5; z < D; z += 3) for (const x of [4, W - 4]) tubeBatten(b, x, H - 0.05, z, 1.2, 0, true);
  },
  people() {
    return [{ x: 12.2, z: 3.4, face: -1.6, role: 'staff', female: false, talk: true }]; // the night guard
  },
  lights: (L) => [
    { x: L.width / 2, y: L.height - 0.4, z: 3, color: '#eef4ff', intensity: 12, distance: 10 },
    { x: L.width / 2, y: L.height - 0.4, z: L.depth - 4, color: '#bfe3ff', intensity: 14, distance: 12 },
  ],
  counters: () => [],
};

/** where the fire door is (local) */
export const DC1_EXIT = { s: DC1_W - 0.9, t: DC1_D - 2.2 };
