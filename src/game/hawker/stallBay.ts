// One stall bay of Maxwell Food Centre, built from the stall's data (maxwellStalls.ts): the trade
// (`def.props`) chooses the kit, the name and dishes fill the lightbox and the menu boards.
//
// A bay is drawn in three layers, which together make the three levels of detail:
//   shell  (always)   masonry cubicle, tiled pilasters, shutter box, the fascia lightbox, the lit menu
//                     strip under it and the menu board on the back wall, tube lights, or the roller
//                     shutter of a closed stall. Merged into the hall's static meshes.
//   far    (level 2)  the counter and the trade's kit as plain shapes in one vertex-coloured
//                     material per zone. Hidden where the close-up dressing is active.
//   near   (level 0 and 1) the close-up dressing (maxwellDressing.makeBayDresser) plus the extras
//                     here: extractor hood, sink, wall shelves, tray stack, condiment bins, payment
//                     stand and cash box, queue pole, stools, cloths, drums and tubs. Small things
//                     draw only near the camera (level 0).
//
// Stall-local axes: x along the front (width MX_SLOT_W), y up from the floor, z toward the aisle;
// the front line is z = 0 and the stall runs back to z = -3.
//
// Triangles per bay: shell 250 to 330 (open), 150 (closed); far 300 to 700 by trade; near, see the
// sheet. Textures of its own: stall names in 512 x 170 cells on 1024 atlases (12 names each), one
// 1024 atlas of menu price labels, one 512 atlas of printed cards, three 256 tiles (wall, pilaster,
// shutter); dish photographs come from the atlas the game already loads.
import { loadTexture } from '../ktx';
import * as THREE from 'three';
import { DRINK_BOARDS, drinkBoardOf } from '../../food/boards';
import { CN_FONT, drawStallSign, photoAtlasTex, photoCanvasTex, rand, SIGN_H, SIGN_W, type SignStyle, type StallDef } from '../hawkerArt';
import { MX_SLOT_W, type MaxwellUnit } from '../maxwellStalls';
import { DISH_ATLAS_URL, DISH_COLS, dishCell } from './dishPhotos';
import * as G from './propGeo';
import { TRAY_COLOURS, trayGeo } from './tableGeo';
import { atlasInstanced, type PropMats } from './propMats';
import type { ScatterOpts } from './scatter';
import { spillPlan, type SpillItem } from './stallSpill';

const SW = MX_SLOT_W;
/** counter top and back worktop top, as the close-up dressing builds them */
const CT = 0.985, BT = 0.9;
/** clear height of the opening (underside of the shutter box) */
export const BAY_OPEN_H = 2.3;
/** fascia lightbox: width, height, bottom edge, forward tilt */
export const FASCIA = { w: SW - 0.07, h: 0.84, y: 2.34, z: 0.3, tilt: 0.13, depth: 0.2 };

type Keep = <T extends THREE.Material | THREE.Texture | THREE.BufferGeometry>(x: T) => T;
export type ShellAdd = (mat: THREE.Material, geo: THREE.BufferGeometry, local: THREE.Matrix4) => void;

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function T(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  _q.setFromEuler(_e.set(rx, ry, rz));
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
const _c = new THREE.Color();
/** paint a geometry one colour per vertex (for the flat materials) */
export function tint<Geo extends THREE.BufferGeometry>(geo: Geo, colour: THREE.ColorRepresentation): Geo {
  _c.set(colour);
  const n = geo.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = _c.r;
    a[i * 3 + 1] = _c.g;
    a[i * 3 + 2] = _c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
/** a box whose texture repeats every `tile` metres on every face */
function tiledBox(w: number, h: number, d: number, tile: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z; four vertices each
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, (uv.getX(f * 4 + k) * dims[f][0]) / tile, (uv.getY(f * 4 + k) * dims[f][1]) / tile);
  return g;
}
/** drop the top and bottom faces of a box (they sit under a ceiling or on the floor): 8 triangles, not 12 */
function noEnds(g: THREE.BoxGeometry): THREE.BoxGeometry {
  const ix = Array.from(g.index!.array);
  // BoxGeometry face order +x, -x, +y, -y, +z, -z; six indices each
  g.setIndex([...ix.slice(0, 12), ...ix.slice(24)]);
  g.clearGroups();
  return g;
}
/** a flat rectangle in the x-y plane facing +z, uv set to a rectangle of an atlas */
function quadUV(w: number, h: number, u0: number, v0: number, u1: number, v1: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  return g;
}

// ------------------------------------------------------------------ what a stall sells, as board lines
export interface MenuLine { kind: string; label: string; price: string }
export function menuLines(def: StallDef): MenuLine[] {
  if (def.cuisine === 'drinks') return DRINK_BOARDS[drinkBoardOf(def)].map(([label, price], i) => ({ kind: def.dishes[i % def.dishes.length][0], label, price: '$' + price }));
  return def.dishes.filter((d) => d[1]).map(([kind, label, price]) => ({ kind, label, price }));
}
const ARCH: SignStyle[] = ['cn_classic', 'cn_red_gold', 'side_photo', 'halal_green', 'dessert', 'indian_veg'];
export const archedSign = (def: StallDef) => def.arch ?? ARCH.includes(def.style);
/** trades that cook over a flame or boil all day: these get an extractor hood */
const COOKS = new Set(['wok', 'oyster', 'noodle', 'chicken', 'porridge', 'soup_pot', 'trays', 'padang', 'steamer', 'satay', 'prata', 'thosai', 'biryani', 'grill', 'rojak', 'popiah', 'dessert_pots', 'toast']);
const DRINKS = new Set(['kopi', 'toast', 'sugarcane', 'coconut', 'fridge_drinks', 'shaved_ice']);

// ------------------------------------------------------------------ textures
let dishTex: THREE.Texture | null = null;
/** The dish photograph atlas as a texture, shared by the hall and the dressing (never disposed). */
export function dishAtlasTexture(): THREE.Texture {
  if (!dishTex) {
    dishTex = loadTexture(DISH_ATLAS_URL);
    dishTex.colorSpace = THREE.SRGBColorSpace;
    dishTex.anisotropy = 8;
  }
  return dishTex;
}

const SIGN_CW = 512, SIGN_CH = 170, SIGN_PER = 12; // 2 x 6 names on a 1024 atlas (4 px spare at the foot)
/** Stall names on 1024 atlases, twelve to an atlas, in layout order. */
function paintSignAtlases(units: MaxwellUnit[]): THREE.Texture[] {
  const out: THREE.Texture[] = [];
  for (let a = 0; a * SIGN_PER < units.length; a++) {
    // painted once from the stall list: the bake keeps a compressed copy (a quarter of the GPU memory)
    // (named by the stalls it shows: two layouts never share a name)
    let hsh = 2166136261;
    for (const U of units.slice(a * SIGN_PER, (a + 1) * SIGN_PER)) for (const ch of `${U.unit}|${U.def.en}|${U.def.cn ?? ""}|${U.seed}|`) hsh = Math.imul(hsh ^ ch.charCodeAt(0), 16777619);
    const t = photoAtlasTex(`maxwell-signs-${(hsh >>> 0).toString(16)}`, 1024, 1024, (g) => {
      g.fillStyle = '#101010';
      g.fillRect(0, 0, 1024, 1024);
      for (let k = 0; k < SIGN_PER; k++) {
        const U = units[a * SIGN_PER + k];
        if (!U) break;
        g.save();
        g.translate((k % 2) * SIGN_CW, Math.floor(k / 2) * SIGN_CH);
        g.beginPath();
        g.rect(0, 0, SIGN_CW, SIGN_CH);
        g.clip();
        g.scale(SIGN_CW / SIGN_W, SIGN_CH / SIGN_H);
        drawStallSign(g, U.def, U.unit, U.seed);
        g.restore();
        signWear(g, (k % 2) * SIGN_CW, Math.floor(k / 2) * SIGN_CH, U.seed);
      }
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    out.push(t);
  }
  return out;
}
/**
 * Years on a lightbox face (2024-05-14 (02), (05), (07)): the acrylic yellows and its colours fade unevenly,
 * dust and kitchen grease settle along the top edge and the frame, rain of condensation leaves faint runs
 * down from the top, insects collect at the bottom inside the box, and the odd sticker or tape scar stays.
 */
function signWear(g: CanvasRenderingContext2D, x: number, y: number, seed: number) {
  const r = rand(seed * 7 + 101);
  const w = SIGN_CW, h = SIGN_CH;
  const age = 0.4 + r() * 0.6;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  // uneven yellowing and fade (stronger on one side, where the sun or a lamp reaches)
  const side = r() < 0.5 ? 0 : 1;
  const fade = g.createLinearGradient(x + side * w, y, x + (1 - side) * w, y);
  fade.addColorStop(0, `rgba(214,190,120,${0.16 * age})`);
  fade.addColorStop(1, `rgba(214,190,120,${0.05 * age})`);
  g.fillStyle = fade;
  g.fillRect(x, y, w, h);
  // dust and grease along the top edge
  const top = g.createLinearGradient(0, y, 0, y + h * 0.35);
  top.addColorStop(0, `rgba(58,46,30,${0.5 * age})`);
  top.addColorStop(1, 'rgba(58,46,30,0)');
  g.fillStyle = top;
  g.fillRect(x, y, w, h * 0.35);
  // runs down from the top
  for (let i = 0; i < 6 + r() * 10; i++) {
    const sx = x + r() * w, len = h * (0.15 + r() * 0.5);
    const run = g.createLinearGradient(0, y, 0, y + len);
    run.addColorStop(0, `rgba(70,56,36,${(0.1 + r() * 0.18) * age})`);
    run.addColorStop(1, 'rgba(70,56,36,0)');
    g.fillStyle = run;
    g.fillRect(sx, y, 1 + r() * 2.5, len);
  }
  // insects and dirt collected inside the bottom of the box
  for (let i = 0; i < 40 * age; i++) {
    g.fillStyle = `rgba(30,24,16,${0.25 + r() * 0.4})`;
    g.fillRect(x + r() * w, y + h - 3 - r() * 10, 1 + r() * 2, 1 + r() * 1.5);
  }
  const bot = g.createLinearGradient(0, y + h, 0, y + h * 0.82);
  bot.addColorStop(0, `rgba(40,32,22,${0.35 * age})`);
  bot.addColorStop(1, 'rgba(40,32,22,0)');
  g.fillStyle = bot;
  g.fillRect(x, y + h * 0.82, w, h * 0.18);
  // a tape scar or a left-over sticker
  if (r() < 0.5) {
    g.fillStyle = `rgba(235,228,200,${0.35 + r() * 0.3})`;
    g.save();
    g.translate(x + 20 + r() * (w - 60), y + 15 + r() * (h - 40));
    g.rotate((r() - 0.5) * 0.6);
    g.fillRect(0, 0, 18 + r() * 30, 6 + r() * 5);
    g.restore();
  }
  g.restore();
}
function signUV(i: number): [number, number, number, number] {
  const k = i % SIGN_PER;
  const x = (k % 2) * SIGN_CW, y = Math.floor(k / 2) * SIGN_CH;
  return [(x + 1) / 1024, 1 - (y + SIGN_CH - 1) / 1024, (x + SIGN_CW - 1) / 1024, 1 - (y + 1) / 1024];
}

const LAB_W = 128, LAB_H = 32, LAB_COLS = 8, LAB_ROWS = 32;
/** Every menu line of the hall (name and price) once, 128 x 32 px each, on one 1024 atlas. */
function paintLabelAtlas(units: MaxwellUnit[]): { tex: THREE.CanvasTexture; cell: Map<string, number> } {
  const cell = new Map<string, number>();
  const lines: { l: MenuLine; def: StallDef }[] = [];
  for (const U of units)
    for (const l of menuLines(U.def)) {
      const dark = U.def.cuisine === 'chinese';
      const key = `${l.label}|${l.price}|${dark ? 1 : 0}`;
      if (cell.has(key) || lines.length >= LAB_COLS * LAB_ROWS) continue;
      cell.set(key, lines.length);
      lines.push({ l, def: U.def });
    }
  const tex = photoCanvasTex(1024, 1024, (g) => {
    g.fillStyle = '#fbf6ea';
    g.fillRect(0, 0, 1024, 1024);
    lines.forEach(({ l, def }, i) => {
      const x = (i % LAB_COLS) * LAB_W, y = Math.floor(i / LAB_COLS) * LAB_H;
      const dark = def.cuisine === 'chinese';
      g.fillStyle = dark ? '#161616' : '#fbf6ea';
      g.fillRect(x, y, LAB_W, LAB_H);
      const ascii = /^[\x20-\x7e]+$/.test(l.label);
      g.textBaseline = 'middle';
      g.textAlign = 'right';
      g.font = 'bold 15px "Arial Black",Arial,sans-serif';
      g.fillStyle = dark ? '#ffd84a' : '#c0281c';
      const pw = l.price ? g.measureText(l.price).width + 6 : 0;
      if (l.price) g.fillText(l.price, x + LAB_W - 3, y + LAB_H / 2 + 1);
      g.textAlign = 'left';
      g.fillStyle = dark ? '#ffffff' : '#222222';
      let size = ascii ? 13 : 17;
      const font = (s: number) => (ascii ? `bold ${s}px "Arial Narrow","Avenir Next Condensed",Arial,sans-serif` : `bold ${s}px ${CN_FONT}`);
      g.font = font(size);
      while (size > 8 && g.measureText(l.label).width > LAB_W - pw - 6) g.font = font(--size);
      g.fillText(l.label, x + 3, y + LAB_H / 2 + 1);
    });
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return { tex, cell };
}

function smallTile(base: [number, number, number], joint: string, n: number, seed: number, grime = 0.2): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = rand(seed);
  g.fillStyle = joint;
  g.fillRect(0, 0, 256, 256);
  const s = 256 / n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const v = (r() - 0.5) * 12;
      g.fillStyle = `rgb(${base[0] + v},${base[1] + v},${base[2] + v * 0.8})`;
      g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
      const gr = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
      gr.addColorStop(0, 'rgba(255,255,255,0.16)');
      gr.addColorStop(1, 'rgba(0,0,0,0.06)');
      g.fillStyle = gr;
      g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
    }
  for (let k = 0; k < 40; k++) {
    g.fillStyle = `rgba(80,62,40,${r() * grime * 0.4})`;
    g.fillRect(r() * 256, r() * 256, 2 + r() * 5, 10 + r() * 50);
  }
  // wear (third pass): grout darkened by mopping, chipped corners showing the grey body, hairline cracks
  g.strokeStyle = `rgba(50,40,28,${0.25 + grime * 0.4})`;
  g.lineWidth = 2;
  for (let j = 0; j <= n; j++) {
    g.beginPath();
    g.moveTo(0, j * s);
    g.lineTo(256, j * s);
    g.moveTo(j * s, 0);
    g.lineTo(j * s, 256);
    g.stroke();
  }
  for (let k = 0; k < 3 + grime * 10; k++) {
    const cx = Math.floor(r() * n) * s + (r() < 0.5 ? 2 : s - 2), cy = Math.floor(r() * n) * s + (r() < 0.5 ? 2 : s - 2);
    g.fillStyle = `rgba(150,146,136,${0.7 + r() * 0.3})`;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + (r() - 0.5) * 16, cy + (r() - 0.2) * 10);
    g.lineTo(cx + (r() - 0.5) * 10, cy + (r() - 0.8) * 14);
    g.fill();
  }
  g.strokeStyle = 'rgba(60,50,40,0.45)';
  g.lineWidth = 0.8;
  for (let k = 0; k < 1 + grime * 4; k++) {
    let px = r() * 256, py = r() * 256;
    g.beginPath();
    g.moveTo(px, py);
    for (let q = 0; q < 6; q++) g.lineTo((px += (r() - 0.5) * 22), (py += r() * 14));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function shutterTile(): THREE.CanvasTexture {
  // roller shutter: 75 mm rolled slats, pale grey-cream paint, hand grime at waist height
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 256; y += 16) {
    const gr = g.createLinearGradient(0, y, 0, y + 16);
    gr.addColorStop(0, '#d2cfc6');
    gr.addColorStop(0.35, '#c3c0b6');
    gr.addColorStop(0.8, '#a9a69c');
    gr.addColorStop(1, '#77756d');
    g.fillStyle = gr;
    g.fillRect(0, y, 128, 16);
  }
  const r = rand(91);
  for (let k = 0; k < 60; k++) {
    g.fillStyle = `rgba(70,60,48,${r() * 0.1})`;
    g.fillRect(r() * 128, r() * 256, 1 + r() * 3, 6 + r() * 40);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// printed cards: 512 atlas, 4 x 4 cells
export const PRINT = { qr: 0, queue: 1, cash: 2, clear: 3, self: 4, hours: 5, pay: 6, sold: 7, noSmoke: 8, cctv: 9, wash: 10, extinguisher: 11, hose: 12, notice: 13, wet: 14, trayHalal: 15 } as const;
export function paintPrintAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const r = rand(7);
  const cell = (i: number, bg: string, fn: (x: number, y: number) => void) => {
    const x = (i % 4) * 128, y = Math.floor(i / 4) * 128;
    g.save();
    g.beginPath();
    g.rect(x, y, 128, 128);
    g.clip();
    g.fillStyle = bg;
    g.fillRect(x, y, 128, 128);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fn(x, y);
    g.restore();
  };
  const text = (s: string, x: number, y: number, font: string, col: string) => {
    g.font = font;
    g.fillStyle = col;
    g.fillText(s, x, y);
  };
  cell(PRINT.qr, '#ffffff', (x, y) => {
    // a payment card with a made-up code: random modules with the three finder squares (no real scheme's mark)
    g.fillStyle = '#6a1b9a';
    g.fillRect(x, y, 128, 26);
    text('SCAN TO PAY 扫码付款', x + 64, y + 14, `bold 11px ${CN_FONT}`, '#fff');
    const m = 21, s = 4, ox = x + 22, oy = y + 32;
    for (let j = 0; j < m; j++)
      for (let i = 0; i < m; i++) {
        const finder = (i < 7 && j < 7) || (i >= m - 7 && j < 7) || (i < 7 && j >= m - 7);
        let on = r() < 0.48;
        if (finder) {
          const a = i < 7 ? i : i - (m - 7), b = j < 7 ? j : j - (m - 7);
          on = a === 0 || a === 6 || b === 0 || b === 6 || (a >= 2 && a <= 4 && b >= 2 && b <= 4);
        }
        if (on) {
          g.fillStyle = '#111';
          g.fillRect(ox + i * s, oy + j * s, s, s);
        }
      }
    text('Stall payments only', x + 64, y + 122, '8px Arial', '#555');
  });
  cell(PRINT.queue, '#fff8d6', (x, y) => {
    g.strokeStyle = '#c62828';
    g.lineWidth = 5;
    g.strokeRect(x + 4, y + 4, 120, 120);
    text('请排队', x + 64, y + 36, `bold 30px ${CN_FONT}`, '#c62828');
    text('Please', x + 64, y + 68, 'bold 20px Arial', '#111');
    text('Q here', x + 64, y + 92, 'bold 24px Arial', '#111');
    text('⟵', x + 64, y + 114, 'bold 18px Arial', '#c62828');
  });
  cell(PRINT.cash, '#fffdf2', (x, y) => {
    text('只收现金', x + 64, y + 38, `bold 26px ${CN_FONT}`, '#1a237e');
    text('CASH ONLY', x + 64, y + 72, 'bold 18px Arial', '#1a237e');
    text('谢谢 Thank you', x + 64, y + 102, `13px ${CN_FONT}`, '#444');
  });
  cell(PRINT.clear, '#1f8a70', (x, y) => {
    g.fillStyle = '#fff';
    g.fillRect(x + 8, y + 44, 112, 50);
    text('Clear your table', x + 64, y + 20, 'bold 13px Arial', '#fff');
    text('Return your tray', x + 64, y + 60, 'bold 12px Arial', '#1f8a70');
    text('用餐后请归还托盘', x + 64, y + 80, `bold 11px ${CN_FONT}`, '#1f8a70');
    text('Kembalikan dulang anda', x + 64, y + 110, '9px Arial', '#fff');
  });
  cell(PRINT.self, '#c62828', (x, y) => {
    text('自助服务', x + 64, y + 40, `bold 26px ${CN_FONT}`, '#fff');
    text('SELF SERVICE', x + 64, y + 78, 'bold 15px Arial', '#ffe082');
    text('Collect when number is called', x + 64, y + 104, '8px Arial', '#fff');
  });
  cell(PRINT.hours, '#f5f5f0', (x, y) => {
    text('营业时间', x + 64, y + 24, `bold 18px ${CN_FONT}`, '#222');
    text('OPENING HOURS', x + 64, y + 46, 'bold 11px Arial', '#222');
    text('10.00am – 7.30pm', x + 64, y + 72, 'bold 13px Arial', '#b71c1c');
    text('Closed on Monday', x + 64, y + 94, '11px Arial', '#333');
    text('星期一休息', x + 64, y + 112, `11px ${CN_FONT}`, '#333');
  });
  cell(PRINT.pay, '#ffffff', (x, y) => {
    // "we accept": plain coloured tabs, no scheme named
    text('WE ACCEPT 付款方式', x + 64, y + 16, `bold 10px ${CN_FONT}`, '#333');
    ['#0d47a1', '#e65100', '#2e7d32', '#ad1457', '#37474f', '#f9a825'].forEach((col, k) => {
      g.fillStyle = col;
      g.beginPath();
      g.roundRect(x + 10 + (k % 3) * 38, y + 32 + Math.floor(k / 3) * 44, 32, 34, 5);
      g.fill();
      text(['CARD', 'QR', 'CASH', 'TAP', 'CHIP', 'VOUCHER'][k], x + 26 + (k % 3) * 38, y + 49 + Math.floor(k / 3) * 44, 'bold 7px Arial', '#fff');
    });
  });
  cell(PRINT.sold, '#fffbe6', (x, y) => {
    g.save();
    g.translate(x + 64, y + 64);
    g.rotate(-0.08);
    text('今日售完', 0, -16, `bold 28px ${CN_FONT}`, '#b71c1c');
    text('SOLD OUT', 0, 22, 'bold 20px "Arial Black",Arial', '#b71c1c');
    g.restore();
  });
  cell(PRINT.noSmoke, '#ffffff', (x, y) => {
    g.strokeStyle = '#d32f2f';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(x + 64, y + 52, 34, 0, 6.3);
    g.stroke();
    g.fillStyle = '#222';
    g.fillRect(x + 42, y + 48, 38, 8);
    g.fillStyle = '#e65100';
    g.fillRect(x + 80, y + 48, 6, 8);
    g.beginPath();
    g.moveTo(x + 40, y + 28);
    g.lineTo(x + 88, y + 76);
    g.stroke();
    text('NO SMOKING', x + 64, y + 104, 'bold 13px Arial', '#d32f2f');
    text('By law · 禁止吸烟', x + 64, y + 119, `8px ${CN_FONT}`, '#333');
  });
  cell(PRINT.cctv, '#fdd835', (x, y) => {
    g.fillStyle = '#111';
    g.fillRect(x + 34, y + 30, 46, 24);
    g.beginPath();
    g.arc(x + 88, y + 42, 9, 0, 6.3);
    g.fill();
    g.fillRect(x + 50, y + 54, 8, 16);
    text('CAMERA IN', x + 64, y + 88, 'bold 14px Arial', '#111');
    text('OPERATION', x + 64, y + 106, 'bold 14px Arial', '#111');
  });
  cell(PRINT.wash, '#0277bd', (x, y) => {
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x + 64, y + 46, 26, 0, 6.3);
    g.fill();
    g.fillStyle = '#0277bd';
    g.beginPath();
    g.moveTo(x + 64, y + 28);
    g.quadraticCurveTo(x + 82, y + 52, x + 64, y + 62);
    g.quadraticCurveTo(x + 46, y + 52, x + 64, y + 28);
    g.fill();
    text('WASH YOUR HANDS', x + 64, y + 90, 'bold 11px Arial', '#fff');
    text('请洗手 · Sila cuci tangan', x + 64, y + 108, `9px ${CN_FONT}`, '#fff');
  });
  cell(PRINT.extinguisher, '#c62828', (x, y) => {
    g.fillStyle = '#fff';
    g.fillRect(x + 50, y + 26, 22, 50);
    g.fillRect(x + 56, y + 16, 10, 12);
    g.fillRect(x + 66, y + 18, 18, 5);
    text('FIRE', x + 64, y + 94, 'bold 14px Arial', '#fff');
    text('EXTINGUISHER', x + 64, y + 111, 'bold 11px Arial', '#fff');
  });
  cell(PRINT.hose, '#c62828', (x, y) => {
    g.strokeStyle = '#fff';
    g.lineWidth = 6;
    for (const rr of [30, 20, 10]) {
      g.beginPath();
      g.arc(x + 64, y + 48, rr, 0, 6.3);
      g.stroke();
    }
    text('FIRE HOSE REEL', x + 64, y + 100, 'bold 12px Arial', '#fff');
    text('消防喉', x + 64, y + 116, `10px ${CN_FONT}`, '#fff');
  });
  cell(PRINT.notice, '#fafafa', (x, y) => {
    g.fillStyle = '#1b5e20';
    g.fillRect(x, y, 128, 22);
    text('NOTICE 通告', x + 64, y + 12, `bold 12px ${CN_FONT}`, '#fff');
    g.fillStyle = '#555';
    for (let k = 0; k < 9; k++) g.fillRect(x + 12, y + 32 + k * 9, 60 + r() * 44, 3);
    g.fillStyle = '#b71c1c';
    g.fillRect(x + 12, y + 116, 50, 4);
  });
  cell(PRINT.wet, '#fdd835', (x, y) => {
    g.fillStyle = '#111';
    g.beginPath();
    g.moveTo(x + 64, y + 14);
    g.lineTo(x + 98, y + 72);
    g.lineTo(x + 30, y + 72);
    g.closePath();
    g.fill();
    text('!', x + 64, y + 50, 'bold 34px Arial', '#fdd835');
    text('CAUTION', x + 64, y + 90, 'bold 16px Arial', '#111');
    text('WET FLOOR 小心地滑', x + 64, y + 110, `bold 10px ${CN_FONT}`, '#111');
  });
  cell(PRINT.trayHalal, '#2e7d32', (x, y) => {
    text('HALAL', x + 64, y + 34, 'bold 26px Arial', '#fff');
    text('TRAY RETURN', x + 64, y + 66, 'bold 14px Arial', '#fff');
    text('Halal crockery only', x + 64, y + 90, '10px Arial', '#e8f5e9');
    text('只限清真餐具', x + 64, y + 108, `bold 11px ${CN_FONT}`, '#e8f5e9');
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------ the shell
export interface EmissiveHook {
  /** what it is, for whoever wires the lighting */
  name: string;
  material: THREE.Material & { emissiveIntensity?: number };
  /** intensity set here (a daytime value); the suggested night value */
  day: number;
  night: number;
}
export interface BayShellKit {
  flat: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  pilaster: THREE.MeshStandardMaterial;
  shutter: THREE.MeshStandardMaterial;
  signLit: THREE.MeshStandardMaterial[];
  signOff: THREE.MeshStandardMaterial[];
  /** faces of stalls that trade by day and shut for the evening: lit like signLit until the hall goes to night */
  signEve: THREE.MeshStandardMaterial[];
  photoLit: THREE.MeshStandardMaterial;
  /** the same photographs bleached by years of tube light: paler, yellowed, less saturated */
  photoFaded: THREE.MeshStandardMaterial;
  /** press clippings, magazine covers and certificates pinned up at the named stalls */
  press: THREE.MeshStandardMaterial;
  labelLit: THREE.MeshStandardMaterial;
  tube: THREE.MeshStandardMaterial;
  labelCell: Map<string, number>;
  indexOf: Map<MaxwellUnit, number>;
  emissive: EmissiveHook[];
}
export function makeBayShell(units: MaxwellUnit[]): BayShellKit {
  const signs = paintSignAtlases(units);
  const labels = paintLabelAtlas(units);
  const dish = dishAtlasTexture();
  const emissive: EmissiveHook[] = [];
  const lit = (name: string, m: THREE.MeshStandardMaterial, day: number, night: number) => {
    m.emissiveIntensity = day;
    m.name = name;
    emissive.push({ name, material: m, day, night });
    return m;
  };
  // an acrylic face lit from behind by tubes: the print is the light source, not white-hot
  const signLit = signs.map((t, i) => lit(`mxSignLit${i}`, new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, roughness: 0.35 }), 0.62, 0.8));
  const signEve = signs.map((t, i) => lit(`mxSignEvening${i}`, new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, roughness: 0.35 }), 0.62, 0));
  const signOff = signs.map((t) => new THREE.MeshStandardMaterial({ map: t, color: '#b9b9b4', roughness: 0.35 }));
  const photoLit = lit('mxMenuPhotos', new THREE.MeshStandardMaterial({ map: dish, emissive: '#ffffff', emissiveMap: dish, roughness: 0.4 }), 0.5, 0.65);
  const photoFaded = lit('mxMenuPhotosFaded', fadedPrint(new THREE.MeshStandardMaterial({ map: dish, emissive: '#fff4dc', emissiveMap: dish, roughness: 0.45 })), 0.42, 0.55);
  const labelLit = lit('mxMenuLabels', new THREE.MeshStandardMaterial({ map: labels.tex, emissive: '#ffffff', emissiveMap: labels.tex, roughness: 0.4 }), 0.5, 0.65);
  const tube = lit('mxTubes', new THREE.MeshStandardMaterial({ color: '#f6fbff', emissive: '#eaf4ff', roughness: 0.4 }), 1.6, 2.2);
  // emitters at their real relative brightness in the hall's reflection probe (maxwellDressing.ts captureProbe):
  // a lit tube ~10 000 cd/m2, a lightbox a few hundred, against ~150 for a lit wall
  tube.userData.probeBoost = 24;
  for (const m of signLit) m.userData.probeBoost = 4;
  const wallTex = smallTile([232, 230, 221], '#a39f94', 4, 41, 0.25);
  const pilTex = smallTile([214, 196, 160], '#8f806a', 2, 57, 0.45);
  return {
    flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    wall: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.4 }),
    pilaster: new THREE.MeshStandardMaterial({ map: pilTex, roughness: 0.38 }),
    shutter: new THREE.MeshStandardMaterial({ map: shutterTile(), roughness: 0.5, metalness: 0.35 }),
    signLit,
    signOff,
    signEve,
    photoLit,
    photoFaded,
    press: new THREE.MeshStandardMaterial({ map: paintPressAtlas(), roughness: 0.4 }),
    labelLit,
    tube,
    labelCell: labels.cell,
    indexOf: new Map(units.map((u, i) => [u, i] as const)),
    emissive,
  };
}

/**
 * Press boards, 512 x 512: the left half is a tall board (0.6 m wide, any height from the top down),
 * the right half two counter-front boards. Everything invented: the papers, magazines, awards and
 * wording are made up; photographs are drawn as blurred colour, not copied.
 */
function paintPressAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const r = rand(1957);
  g.fillStyle = '#d9d4c8';
  g.fillRect(0, 0, 512, 512);
  const photo = (x: number, y: number, w: number, h: number) => {
    const hue = Math.floor(r() * 360);
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, `hsl(${hue},35%,${30 + r() * 30}%)`);
    gr.addColorStop(1, `hsl(${(hue + 60) % 360},30%,${40 + r() * 30}%)`);
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = `hsla(${(hue + r() * 120) % 360},40%,${50 + r() * 40}%,0.7)`;
      g.beginPath();
      g.ellipse(x + r() * w, y + r() * h, w * (0.08 + r() * 0.18), h * (0.1 + r() * 0.2), r() * 3, 0, 6.3);
      g.fill();
    }
  };
  const lines = (x: number, y: number, w: number, h: number, cols: number, col = 'rgba(40,40,40,0.55)') => {
    const cw = w / cols;
    g.fillStyle = col;
    for (let k = 0; k < cols; k++) for (let yy = y; yy < y + h - 3; yy += 4.2) g.fillRect(x + k * cw + 2, yy, cw - 4 - (r() < 0.1 ? r() * cw * 0.5 : 0), 1.6);
  };
  const clipping = (x: number, y: number, w: number, h: number, zh: boolean) => {
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate((r() - 0.5) * 0.05);
    g.translate(-w / 2, -h / 2);
    g.fillStyle = r() < 0.5 ? '#f1ecdd' : '#e9e2cc';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1b1b';
    g.font = `bold ${Math.round(w / 9)}px ${zh ? CN_FONT : 'Georgia,serif'}`;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(zh ? ['人气鸡饭排长龙', '老字号的坚持', '一碗饭的故事'][Math.floor(r() * 3)] : ['Queue worth it', 'Rice of the town', 'Old hands, same pot'][Math.floor(r() * 3)], 5, 4, w - 10);
    photo(5, h * 0.2, w * 0.55, h * 0.36);
    lines(w * 0.6 + 2, h * 0.2, w * 0.4 - 6, h * 0.36, 1);
    lines(4, h * 0.6, w - 8, h * 0.38, 3);
    // tape at the corners
    g.fillStyle = 'rgba(240,236,200,0.6)';
    g.fillRect(-4, -3, 18, 8);
    g.fillRect(w - 14, -3, 18, 8);
    g.restore();
  };
  const cover = (x: number, y: number, w: number, h: number) => {
    photo(x, y, w, h);
    g.fillStyle = ['#c62828', '#f9a825', '#1565c0', '#ffffff'][Math.floor(r() * 4)];
    g.font = `900 ${Math.round(w / 5)}px "Arial Black",Arial`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText(['MAKAN', 'EATS', 'FOOD WK'][Math.floor(r() * 3)], x + w / 2, y + 4, w - 8);
    g.fillStyle = '#fff';
    g.font = `bold ${Math.round(w / 12)}px ${CN_FONT}`;
    g.fillText('美食特辑', x + w / 2, y + h - w / 8, w - 8);
    g.strokeStyle = '#111';
    g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
  };
  const cert = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = '#f7f1df';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#a07a2a';
    g.lineWidth = 3;
    g.strokeRect(x + 4, y + 4, w - 8, h - 8);
    g.fillStyle = '#7a5a1a';
    g.font = `bold ${Math.round(w / 11)}px Georgia,serif`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText('Certificate', x + w / 2, y + 10, w - 16);
    lines(x + 12, y + h * 0.35, w - 24, h * 0.35, 1, 'rgba(90,70,30,0.5)');
    g.fillStyle = '#b71c1c';
    g.beginPath();
    g.arc(x + w * 0.75, y + h * 0.82, w * 0.08, 0, 6.3);
    g.fill();
  };
  const recommend = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = '#ffe14d';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#c62828';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 ${Math.round(Math.min(w / 6, h * 0.34))}px ${CN_FONT}`;
    g.fillText('强力推荐', x + w / 2, y + h * 0.28, w - 8);
    g.font = `bold ${Math.round(Math.min(w / 11, h * 0.17))}px Arial`;
    g.fillText('HIGHLY', x + w / 2, y + h * 0.62, w - 8);
    g.fillText('RECOMMENDED', x + w / 2, y + h * 0.83, w - 8);
  };
  // tall board (x 0..256): a collage from the top down
  let y = 4;
  const order = [cover, clipping, recommend, clipping, cert, clipping, cover, clipping];
  for (const f of order) {
    if (y > 500) break;
    const h = f === recommend ? 70 : f === cert ? 90 : f === cover ? 120 : 100;
    if (f === clipping) {
      clipping(4, y, 122, h, r() < 0.5);
      clipping(130, y + 6, 122, h - 6, r() < 0.5);
    } else if (f === cover) {
      cover(6, y, 118, h);
      clipping(130, y, 122, h, true);
    } else (f as (x: number, y: number, w: number, h: number) => void)(8, y, 240, h);
    y += h + 6;
  }
  // counter-front boards (x 256..512)
  cover(262, 4, 120, 160);
  clipping(386, 8, 122, 150, true);
  recommend(262, 170, 246, 80);
  clipping(262, 258, 122, 120, false);
  cert(388, 258, 120, 120);
  clipping(262, 384, 246, 124, true);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A print that has hung under tubes for years: colours washed toward a warm grey, blacks lifted. */
function fadedPrint(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const fade = (v: string) => `{ float l = dot(${v}, vec3(0.299, 0.587, 0.114)); ${v} = mix(${v}, vec3(l), 0.42) * vec3(1.03, 0.98, 0.82) + vec3(0.05, 0.045, 0.03); }`;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>\n${fade('diffuseColor.rgb')}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${fade('totalEmissiveRadiance')}`);
  };
  m.customProgramCacheKey = () => 'mxFadedPrint';
  return m;
}

/** the lightbox face: a rectangle, or one with a segmental (curved) top; uv fills [u0,v0]-[u1,v1] */
function fasciaFace(w: number, h: number, arched: boolean, uv: [number, number, number, number], n = 8): THREE.BufferGeometry {
  if (!arched) return quadUV(w, h, ...uv).translate(0, h / 2, 0);
  // top edge: a circular segment rising from 62% of the height at the ends to full height mid-span
  const e = h * 0.62;
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [], nor: number[] = [];
  const put = (x: number, y: number) => {
    pos.push(x, y, 0);
    nor.push(0, 0, 1);
    uvs.push(uv[0] + (x / w + 0.5) * (uv[2] - uv[0]), uv[1] + (y / h) * (uv[3] - uv[1]));
  };
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = (t - 0.5) * w;
    put(x, 0);
    put(x, e + (h - e) * (1 - (2 * t - 1) ** 2));
  }
  for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}
/** the lightbox's returned edge and back, as one shape swept back by `d` */
function fasciaBody(w: number, h: number, arched: boolean, d: number, n = 8): THREE.BufferGeometry {
  const e = arched ? h * 0.62 : h;
  const out: [number, number][] = [[-w / 2, 0]];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push([(t - 0.5) * w, arched ? e + (h - e) * (1 - (2 * t - 1) ** 2) : h]);
    if (!arched && i === 0) i = n - 1;
  }
  out.push([w / 2, 0]);
  const pos: number[] = [], nor: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[i], b = out[(i + 1) % out.length];
    const nx = b[1] - a[1], ny = -(b[0] - a[0]), l = Math.hypot(nx, ny) || 1;
    const k = pos.length / 3;
    pos.push(a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], -d, a[0], a[1], -d);
    for (let j = 0; j < 4; j++) {
      nor.push(-nx / l, -ny / l, 0);
      uvs.push(0, 0);
    }
    idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

function photoQuad(kind: string, w: number, h: number): THREE.BufferGeometry {
  const i = dishCell(kind);
  const cx = i % DISH_COLS, cy = Math.floor(i / DISH_COLS);
  // crop the square photograph to the tile's shape, a little tighter than the cell
  const zoom = 1.12, a = w / h;
  const sw = (a >= 1 ? 1 : a) / zoom, sh = (a >= 1 ? 1 / a : 1) / zoom;
  const u0 = (cx + 0.5 - sw / 2) / DISH_COLS, u1 = (cx + 0.5 + sw / 2) / DISH_COLS;
  const v1 = 1 - (cy + 0.5 - sh / 2) / DISH_COLS, v0 = 1 - (cy + 0.5 + sh / 2) / DISH_COLS;
  return quadUV(w, h, u0, v0, u1, v1);
}
function labelQuad(K: BayShellKit, l: MenuLine, dark: boolean, w: number, h: number): THREE.BufferGeometry | null {
  const i = K.labelCell.get(`${l.label}|${l.price}|${dark ? 1 : 0}`);
  if (i === undefined) return null;
  const x = (i % LAB_COLS) * LAB_W, y = Math.floor(i / LAB_COLS) * LAB_H;
  return quadUV(w, h, (x + 0.5) / 1024, 1 - (y + LAB_H - 0.5) / 1024, (x + LAB_W - 0.5) / 1024, 1 - (y + 0.5) / 1024);
}

/** a lit menu board: a shallow box with a grid of dish photographs, each over its name and price */
function menuBoard(add: ShellAdd, K: BayShellKit, def: StallDef, lines: MenuLine[], cx: number, cy: number, z: number, w: number, h: number, rows: number, photo: THREE.Material = K.photoLit) {
  const dark = def.cuisine === 'chinese';
  const back = dark ? '#1b1b1b' : def.cuisine === 'malay' ? '#0d3d24' : def.cuisine === 'indian' ? '#4a1a0a' : def.cuisine === 'drinks' ? '#f4f1e6' : '#3a2238';
  add(K.flat, tint(new THREE.BoxGeometry(w, h, 0.07), '#2a2a2c'), T(cx, cy, z - 0.036));
  add(K.flat, tint(new THREE.PlaneGeometry(w - 0.03, h - 0.03), back), T(cx, cy, z + 0.001));
  const textOnly = def.cuisine === 'drinks';
  const n = lines.length;
  if (!n) return;
  if (textOnly) {
    // a printed price list: lines in columns under a coloured band
    add(K.flat, tint(new THREE.PlaneGeometry(w - 0.03, h * 0.16), def.bg), T(cx, cy + h * 0.42 - 0.015, z + 0.002));
    const colsN = Math.min(n, w > 1.4 ? 3 : 2), perCol = Math.ceil(n / colsN);
    const lw = Math.min(0.5, (w - 0.08) / colsN - 0.03), lh = Math.min(lw / 4, (h * 0.8) / perCol - 0.008);
    lines.forEach((l, i) => {
      const col = Math.floor(i / perCol), row = i % perCol;
      const q = labelQuad(K, l, false, lw, lh);
      if (q) add(K.labelLit, q, T(cx + (col - (colsN - 1) / 2) * ((w - 0.08) / colsN), cy + h * 0.3 - (row + 0.5) * (lh + 0.008), z + 0.003));
    });
    return;
  }
  const per = Math.ceil(n / rows);
  const gap = 0.014;
  const th = (h - 0.05) / rows;
  const tw = Math.min((w - 0.05) / per, th * 1.25);
  const lh = Math.min(th * 0.24, tw / 4);
  lines.forEach((l, i) => {
    const row = Math.floor(i / per), col = i % per;
    const inRow = row === rows - 1 ? n - per * (rows - 1) : per;
    const x = cx + (col - (inRow - 1) / 2) * tw, y = cy + ((rows - 1) / 2 - row) * th;
    add(photo, photoQuad(l.kind, tw - gap, th - lh - gap), T(x, y + lh / 2, z + 0.003));
    const q = labelQuad(K, l, dark, tw - gap, lh);
    if (q) add(K.labelLit, q, T(x, y - th / 2 + lh / 2 + gap / 2, z + 0.003));
  });
}

export interface BayShellOut { tubes: [number, number, number][] }
/** A roller shutter down to its bottom rail in its side guides, a padlock hasp at the middle. */
export function emitBayShutter(add: ShellAdd, K: BayShellKit) {
  const g = new THREE.PlaneGeometry(SW - 0.26, BAY_OPEN_H);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * (BAY_OPEN_H / 1.2));
  add(K.shutter, g, T(0, BAY_OPEN_H / 2, -0.05));
  add(K.flat, tint(new THREE.BoxGeometry(SW - 0.26, 0.07, 0.04), '#77766f'), T(0, 0.035, -0.04));
  for (const sx of [-1, 1]) add(K.flat, tint(new THREE.BoxGeometry(0.05, BAY_OPEN_H, 0.07), '#8d8c85'), T(sx * (SW / 2 - 0.155), BAY_OPEN_H / 2, -0.05));
  add(K.flat, tint(new THREE.BoxGeometry(0.09, 0.06, 0.03), '#5c5a52'), T(0, 0.16, -0.03));
}
/**
 * The always-drawn layer of one bay. `add` receives stall-local matrices. Returns the positions
 * (stall-local) of the bay's lit tubes, for whoever places real lights.
 */
export function emitBayShell(add: ShellAdd, K: BayShellKit, U: MaxwellUnit, opts: { evening?: boolean } = {}): BayShellOut {
  const def = U.def;
  const idx = K.indexOf.get(U) ?? 0;
  const tubes: [number, number, number][] = [];
  const BP = bayPlan(U);
  // tiled pilasters (half of each; the neighbour brings the other half), the cubicle
  for (const sx of [-1, 1]) add(K.pilaster, noEnds(tiledBox(0.14, BAY_OPEN_H + 0.02, 0.34, 0.4)), T(sx * (SW / 2 - 0.07), (BAY_OPEN_H + 0.02) / 2, -0.11));
  for (const sx of [-1, 1]) add(K.wall, noEnds(tiledBox(0.06, 3.0, 2.72, 0.6)), T(sx * (SW / 2 - 0.03), 1.5, -1.64));
  add(K.wall, noEnds(tiledBox(SW, 3.0, 0.08, 0.6)), T(0, 1.5, -2.96));
  add(K.flat, tint(new THREE.BoxGeometry(SW, 0.12, 3.0), '#c4c1b8'), T(0, 3.0, -1.5));
  // the shutter box over the opening (each stall's own cream) and the steel lintel under it
  add(K.flat, tint(new THREE.BoxGeometry(SW, 0.74, 0.3), BP.box), T(0, BAY_OPEN_H + 0.37, -0.13));
  add(K.flat, tint(new THREE.BoxGeometry(SW - 0.3, 0.05, 0.05), '#6f706c'), T(0, BAY_OPEN_H - 0.025, -0.02));

  // fascia lightbox, tilted toward the aisle on two steel arms; its size, height, depth, tilt and
  // frame are this bay's own (bayPlan().fascia)
  const arched = archedSign(def);
  const F = { ...FASCIA, ...BP.fascia };
  const fm = T(F.dx, F.y, F.z, -F.tilt, 0, F.roll);
  add((U.closed ? K.signOff : opts.evening ? K.signEve : K.signLit)[Math.floor(idx / SIGN_PER)], fasciaFace(F.w - 0.05, F.h - 0.05, arched, signUV(idx)), fm.clone().multiply(T(0, 0.025, 0.004)));
  add(K.flat, tint(fasciaBody(F.w, F.h, arched, F.depth), F.frame), fm);
  add(K.flat, tint(new THREE.PlaneGeometry(F.w, F.h * (arched ? 0.62 : 1)).rotateY(Math.PI), '#2c2c2e'), fm.clone().multiply(T(0, (F.h * (arched ? 0.62 : 1)) / 2, -F.depth)));
  const armX = Math.min(SW / 2 - 0.35, F.w / 2 - 0.25);
  for (const sx of [-1, 1]) add(K.flat, tint(new THREE.BoxGeometry(0.035, 0.035, F.z + 0.12), '#3a3b3d'), T(F.dx + sx * armX, F.y + Math.min(0.5, F.h * 0.6), F.z / 2 - 0.05));
  if (F.bulbs && !U.closed) {
    // a border of round bulbs, as on one fascia in 2024 (04)
    const n = Math.round(F.w / 0.11);
    for (let k = 0; k <= n; k++) for (const yy of [0.02, (arched ? 0.62 : 1) * F.h - 0.02]) add(K.tube, new THREE.PlaneGeometry(0.034, 0.034), fm.clone().multiply(T(-F.w / 2 + (k * F.w) / n, yy, 0.012)));
  }

  if (U.closed) {
    emitBayShutter(add, K);
    return { tubes };
  }

  // lit menu strip hung under the shutter box across the opening (not every stall has one), a board on
  // the back wall, and at some stalls a tall lit panel beside the counter
  const lines = menuLines(def);
  const photo = BP.faded ? K.photoFaded : K.photoLit;
  if (BP.strip) {
    const strip = lines.slice(0, def.cuisine === 'drinks' ? 12 : 6);
    const sa: ShellAdd = BP.stripTilt ? (m, g, l) => add(m, g, T(0, BAY_OPEN_H - 0.25 - BP.stripDrop, -0.2, -BP.stripTilt).multiply(T(0, -(BAY_OPEN_H - 0.25 - BP.stripDrop), 0.2)).multiply(l)) : add;
    menuBoard(sa, K, def, strip, 0, BAY_OPEN_H - 0.25 - BP.stripDrop, -0.2, SW - 0.42, 0.44, 1, photo);
  }
  menuBoard(add, K, def, lines.slice(0, def.cuisine === 'drinks' ? 12 : 8), -0.32, 2.46, -2.9, 1.2, 0.5, lines.length > 4 && def.cuisine !== 'drinks' ? 2 : 1, photo);
  if (BP.sidePanel && lines.length > 3) {
    // 2024 (04): a tall box of dish photographs filling the side of the opening, from counter height up
    // on the left, clear of the payment stand; stopping under the strip where there is one
    const pw = 0.62, ph = BP.strip ? 0.76 - BP.stripDrop : 1.05;
    const n = Math.min(lines.length, BP.strip ? 6 : 10);
    menuBoard(add, K, def, lines.slice(0, n), -(SW / 2 - 0.2 - pw / 2), CT + 0.03 + ph / 2, -0.07, pw, ph, Math.ceil(n / 2), photo);
  }

  if (U.hero) {
    // the named stalls are papered with their press: framed newspaper reviews, magazine covers, award
    // certificates, a 'recommended' poster (the chicken-rice stall in set8: the whole right side of the
    // opening and the counter front below it). Invented papers and awards; no real titles.
    const pw = 0.6, top = BP.strip ? BAY_OPEN_H - 0.48 - BP.stripDrop : BAY_OPEN_H - 0.1, ph = top - (CT + 0.03);
    add(K.flat, tint(new THREE.BoxGeometry(pw + 0.03, ph + 0.03, 0.02), '#2a2a2c'), T(SW / 2 - 0.2 - pw / 2, CT + 0.03 + ph / 2, -0.085));
    add(K.press, quadUV(pw, ph, 0, 1 - Math.min(1, (ph / pw) * 0.5), 0.5, 1), T(SW / 2 - 0.2 - pw / 2, CT + 0.03 + ph / 2, -0.074));
    add(K.press, quadUV(0.7, 0.62, 0.5, 0.5, 1, 1), T(SW / 2 - 0.62, 0.48, -0.15));
  }

  // tube lights: one under the fascia washing the counter, two battens on the stall ceiling
  const tubeAt = (x: number, y: number, z: number, len: number) => {
    add(K.flat, tint(new THREE.BoxGeometry(len + 0.04, 0.03, 0.06), '#e9e9e4'), T(x, y + 0.03, z));
    add(K.tube, new THREE.BoxGeometry(len, 0.026, 0.026), T(x, y, z));
    tubes.push([x, y, z]);
  };
  tubeAt(0, BAY_OPEN_H - 0.02, 0.1, 1.2);
  tubeAt(-0.1, 2.9, -0.85, 1.2);
  tubeAt(0.1, 2.9, -2.05, 1.2);
  return { tubes };
}

/**
 * The end of a row of stalls, which in the photographs (2024 (04), (08)) is no bare wall: the corner
 * unit opens on its side too, under a second lightbox with the same name wrapped round the corner,
 * a side counter with a sneeze guard, a lit menu strip over it; or a roller shutter if the unit is
 * shut. Local axes: x along the end face (width `w`, the unit's depth), z out of the block, the
 * face of the unit's side wall at z = 0. `away` is the end of the face nearer the stall front (+1
 * or -1): the corner pilaster stands there and the counter leaves a gap at the back end.
 */
export function emitBaySide(add: ShellAdd, K: BayShellKit, U: MaxwellUnit, w: number, away: number, opts: { evening?: boolean; shutterOnly?: boolean } = {}) {
  const def = U.def;
  const H0 = BAY_OPEN_H;
  if (opts.shutterOnly) {
    // the evening shutter of a unit that trades by day (drawn by the hall only at night)
    const g = new THREE.PlaneGeometry(w - 0.6, H0);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ((w - 0.6) / 0.6), uv.getY(i) * (H0 / 1.2));
    add(K.shutter, g, T(0, H0 / 2, 0.58));
    return;
  }
  const idx = K.indexOf.get(U) ?? 0;
  const BP = bayPlan(U);
  const H = BAY_OPEN_H;
  // pilasters at both ends of the face, the corner one full height, tiled like the fronts
  for (const sx of [-1, 1]) add(K.pilaster, noEnds(tiledBox(0.3, H + 0.02, 0.42, 0.4)), T(sx * (w / 2 - 0.15), (H + 0.02) / 2, 0.2));
  add(K.flat, tint(new THREE.BoxGeometry(w, 0.74, 0.42), BP.box), T(0, H + 0.37, 0.2));
  add(K.flat, tint(new THREE.BoxGeometry(w, 0.1, 0.5), '#c4c1b8'), T(0, 3.09, 0.2));
  // the side wall seen through the opening: white tile
  add(K.wall, noEnds(tiledBox(w - 0.6, H, 0.04, 0.6)), T(0, H / 2, 0.02));
  // the lightbox, the same name as the front's, wrapped round the corner
  const arched = archedSign(def);
  const F = { ...FASCIA, ...BP.fascia, w: Math.min(w - 0.1, BP.fascia.w), dx: 0 };
  const fm = T(away * 0.04, F.y, F.z + 0.2, -F.tilt, 0, 0);
  add((U.closed ? K.signOff : opts.evening ? K.signEve : K.signLit)[Math.floor(idx / SIGN_PER)], fasciaFace(F.w - 0.05, F.h - 0.05, arched, signUV(idx)), fm.clone().multiply(T(0, 0.025, 0.004)));
  add(K.flat, tint(fasciaBody(F.w, F.h, arched, F.depth), F.frame), fm);
  add(K.flat, tint(new THREE.PlaneGeometry(F.w, F.h * (arched ? 0.62 : 1)).rotateY(Math.PI), '#2c2c2e'), fm.clone().multiply(T(0, (F.h * (arched ? 0.62 : 1)) / 2, -F.depth)));
  if (U.closed) {
    const g = new THREE.PlaneGeometry(w - 0.6, H);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ((w - 0.6) / 0.6), uv.getY(i) * (H / 1.2));
    add(K.shutter, g, T(0, H / 2, 0.3));
    add(K.flat, tint(new THREE.BoxGeometry(w - 0.6, 0.07, 0.04), '#77766f'), T(0, 0.035, 0.31));
    return;
  }
  // a side counter in stainless with a glass guard, a lit menu strip on the wall over it
  const cw = w - 0.9;
  const cx = away * 0.15;
  add(K.flat, tint(new THREE.BoxGeometry(cw, CT - 0.04, 0.5), '#aeb4b9'), T(cx, (CT - 0.04) / 2, 0.29));
  add(K.flat, tint(new THREE.BoxGeometry(cw + 0.04, 0.04, 0.56), '#c9ced2'), T(cx, CT - 0.02, 0.3));
  add(K.flat, tint(new THREE.BoxGeometry(cw, 0.1, 0.02), '#2a2c2e'), T(cx, 0.05, 0.545));
  add(K.flat, tint(new THREE.BoxGeometry(cw - 0.1, 0.36, 0.008), '#cfe3e0'), T(cx, CT + 0.2, 0.5, 0.18));
  const lines = menuLines(def);
  menuBoard(add, K, def, lines.slice(0, Math.min(lines.length, def.cuisine === 'drinks' ? 9 : 5)), cx, H - 0.32, 0.06, cw, 0.42, 1, BP.faded ? K.photoFaded : K.photoLit);
  add(K.flat, tint(new THREE.BoxGeometry(1.24, 0.03, 0.06), '#e9e9e4'), T(cx, H - 0.05 + 0.03, 0.5));
  add(K.tube, new THREE.BoxGeometry(1.2, 0.026, 0.026), T(cx, H - 0.05, 0.5));
}

// ------------------------------------------------------------------ the far layer: additions to the trade kit
/** Coloured shapes standing in for the near extras (hood, sink, shelves, trays, bins, queue pole). */
export function emitBayFarExtras(add: (geo: THREE.BufferGeometry, colour: string, local: THREE.Matrix4) => void, U: MaxwellUnit) {
  const pk = U.def.props;
  const P = bayPlan(U);
  if (P.hood) {
    add(new THREE.BoxGeometry(1.15, 0.32, 0.72), '#9d9a92', T(0.45, 2.02, -2.54));
    add(new THREE.BoxGeometry(0.26, 0.8, 0.26), '#a9adb0', T(0.8, 2.58, -2.72));
  }
  add(new THREE.BoxGeometry(0.46, 0.86, 0.5), '#b9bdc0', T(-SW / 2 + 0.31, 0.43, -1.2)); // sink unit
  for (const y of [1.5, 1.86]) add(new THREE.BoxGeometry(0.24, 0.02, 1.0), '#b4b8bb', T(-SW / 2 + 0.19, y, -1.55));
  add(new THREE.BoxGeometry(0.42, 0.14, 0.2), '#e9e3d2', T(-SW / 2 + 0.19, 1.58, -1.5));
  add(new THREE.BoxGeometry(0.3, 0.1, 0.4), '#4b3324', T(0.86, CT + 0.05, -0.64)); // tray stack
  if (!DRINKS.has(pk)) add(new THREE.BoxGeometry(0.42, 0.26, 0.16), '#f2c21a', T(0.3, CT + 0.13, -0.68)); // condiment bins
  if (P.queue) {
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5), '#b9bdc0', T(P.queueX, 0.475, 0.55));
    add(new THREE.CylinderGeometry(0.16, 0.17, 0.03, 8), '#3a3b3d', T(P.queueX, 0.015, 0.55));
    add(new THREE.PlaneGeometry(0.21, 0.3), '#fff8d6', T(P.queueX, 1.1, 0.55));
  }
  if (P.drum) add(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 8), '#1f4fa0', T(P.drumX, 0.35, 0.3));
  if (P.tubs) for (let k = 0; k < 2; k++) add(new THREE.BoxGeometry(0.46, 0.3, 0.34), '#eceff0', T(-P.drumX, 0.15 + k * 0.3, 0.26));
  add(new THREE.CylinderGeometry(0.13, 0.16, 0.44, 6), P.stoolRed ? '#c8261f' : '#1f5fb0', T(-0.35, 0.22, -1.35));
}

/** per-bay choices shared by the far and near layers, so both show the same things */
export function bayPlan(U: MaxwellUnit) {
  const r = rand(U.seed * 53 + 11);
  const pk = U.def.props;
  const queueSide = r() < 0.5 ? -1 : 1;
  return {
    hood: COOKS.has(pk) && pk !== 'popiah' && pk !== 'rojak',
    queue: !!U.hero || r() < 0.3,
    queueX: queueSide * 0.98,
    drum: r() < 0.22,
    drumX: -queueSide * 0.86,
    tubs: r() < 0.3,
    stoolRed: r() < 0.5,
    stools: 1 + Math.floor(r() * 2),
    cashOnly: r() < 0.35,
    bags: r() < 0.7,
    soldOut: r() < 0.08,
    ...frontPlan(r),
  };
}

const FRAMES = ['#232325', '#232325', '#2c2c2e', '#4a1712', '#1b2a48', '#c9c4b8', '#8a7330', '#e8e4da', '#3b4a3a'];
const BOXES = ['#d3ccba', '#d3ccba', '#ded8c8', '#c6bea8', '#e9e6de', '#bdb5a0', '#cfc6ae'];
/**
 * How this bay's front differs from its neighbours' (2024 (02), (04), (05), (07), (08)): the lightboxes
 * were put up by each stallholder at different times, so heights, depths, tilts, frames and widths
 * all differ; some hang low over the opening, some are tall boxes that hide the shutter box, a few
 * are narrower than the bay or run over the pilasters; the shutter boxes are repainted in different
 * creams; a menu strip is missing here and there; a third have a tall lit menu panel beside the
 * counter; about two in five menus have photographs faded by years of tube light.
 */
function frontPlan(r: () => number) {
  const kind = r();
  const wide = kind < 0.16, narrow = kind > 0.86, tall = kind > 0.16 && kind < 0.3;
  const h = tall ? 0.98 + r() * 0.14 : 0.62 + r() * 0.3;
  return {
    fascia: {
      w: wide ? SW + 0.1 : narrow ? SW - 0.42 - r() * 0.3 : SW - 0.07 - r() * 0.06,
      h,
      y: tall ? 2.26 + r() * 0.06 : 2.3 + r() * 0.16,
      z: 0.2 + r() * 0.2,
      tilt: r() < 0.15 ? 0.01 + r() * 0.03 : 0.07 + r() * 0.18,
      depth: 0.14 + r() * 0.14,
      dx: narrow ? (r() - 0.5) * 0.3 : 0,
      roll: (r() - 0.5) * 0.012,
      frame: FRAMES[Math.floor(r() * FRAMES.length)],
      bulbs: r() < 0.07,
    },
    box: BOXES[Math.floor(r() * BOXES.length)],
    strip: r() < 0.88,
    stripDrop: r() * 0.12,
    stripTilt: r() < 0.4 ? 0.06 + r() * 0.12 : 0,
    sidePanel: r() < 0.32,
    faded: r() < 0.4,
  };
}

/** what stands out in the aisle in front of this bay (stallSpill.ts), clear of its queue pole, drum and tubs */
export function baySpill(U: MaxwellUnit): SpillItem[] {
  const P = bayPlan(U);
  return spillPlan(U, P.queue && !U.closed ? Math.sign(P.queueX) : 0, P.drum && !U.closed, P.tubs && !U.closed);
}

// ------------------------------------------------------------------ the near layer: extras
export interface BayExtras {
  print: THREE.Material;
  trayBrown: THREE.Material;
  binYellow: THREE.Material;
  plasticRed: THREE.Material;
  plasticBlue: THREE.Material;
  drumBlue: THREE.Material;
  tubWhite: THREE.Material;
  cloth: THREE.Material;
  bag: THREE.Material;
  acrylic: THREE.Material;
  filter: THREE.Material;
  steelPaint: THREE.Material;
  /** grease on the hood and spattered on the tiles behind the burners */
  grease: THREE.Material;
  splash: THREE.Material;
  M: PropMats;
  geo: Record<'hoodGrease' | 'splash' | 'hood' | 'duct' | 'filter' | 'sink' | 'tap' | 'shelf' | 'bracket' | 'tray' | 'bin' | 'cashbox' | 'stand' | 'card' | 'pole' | 'poleBase' | 'stool' | 'drum' | 'drumLid' | 'tub' | 'tubLid' | 'cloth' | 'clothFold' | 'bag' | 'container' | 'a4' | 'hookBar' | 'bucket' | 'bowlStack' | 'sock' | 'sockRing' | 'jug' | 'cupRack' | 'glassMug', THREE.BufferGeometry>;
}
/** grease, painted once: false = the hood film (drips toward the lip, v = 0), true = wall spatter */
function greaseTex(splash: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = rand(splash ? 71 : 73);
  g.clearRect(0, 0, 256, 256);
  if (!splash) {
    // a film thickest at the lip and the corners, runs hanging from the lip
    const gr = g.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, 'rgba(92,58,22,0.55)');
    gr.addColorStop(0.3, 'rgba(110,74,32,0.28)');
    gr.addColorStop(1, 'rgba(110,80,40,0.12)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 60; k++) {
      const x = r() * 256, l = 10 + r() * 60;
      const d = g.createLinearGradient(0, 256 - l, 0, 256);
      d.addColorStop(0, 'rgba(70,40,12,0)');
      d.addColorStop(1, `rgba(70,40,12,${0.3 + r() * 0.4})`);
      g.fillStyle = d;
      g.fillRect(x, 256 - l, 1.5 + r() * 3, l);
    }
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(60,36,14,${r() * 0.18})`;
      g.beginPath();
      g.arc(r() * 256, r() * 256, 4 + r() * 24, 0, 6.3);
      g.fill();
    }
  } else {
    // spatter: dense low over the burner, thinning upward and outward, with soot above
    for (let k = 0; k < 700; k++) {
      const a = r() * 6.28, d = Math.pow(r(), 0.6) * 120;
      const x = 128 + Math.cos(a) * d * 1.1, y = 170 + Math.sin(a) * d * 0.7 - r() * 40;
      g.fillStyle = `rgba(${80 + r() * 40},${48 + r() * 20},${16 + r() * 10},${0.15 + r() * 0.4 * (1 - d / 140)})`;
      g.beginPath();
      g.arc(x, y, 0.6 + r() * 2.4, 0, 6.3);
      g.fill();
    }
    const soot = g.createRadialGradient(128, 60, 4, 128, 60, 110);
    soot.addColorStop(0, 'rgba(40,32,26,0.28)');
    soot.addColorStop(1, 'rgba(40,32,26,0)');
    g.fillStyle = soot;
    g.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function makeBayExtras(keep: Keep, M: PropMats, _units: MaxwellUnit[]): BayExtras {
  const std = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o }));
  const named = <Geo extends THREE.BufferGeometry>(n: string, g: Geo) => {
    g.name = n;
    return keep(g);
  };
  // canopy hood: a stainless box with a sloped front, open underneath
  const hood = (() => {
    const w = 1.15, d = 0.72, h = 0.34, lip = 0.12;
    const prof: [number, number][] = [[-d / 2, 0], [d / 2, 0], [d / 2, lip], [d / 2 - 0.22, h], [-d / 2, h]];
    const g = G.sweepX(prof, w, [0, 1, 2, 3, 4], 1, 1);
    g.translate(-w / 2, 0, 0);
    return g;
  })();
  const stool = (() => {
    // moulded plastic stool: a tapered square body with a dished round seat
    const body = new THREE.CylinderGeometry(0.135, 0.17, 0.43, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.215, 0);
    const seat = G.lathe([[0.0005, 0.44], [0.1, 0.438], [0.15, 0.45], [0.156, 0.44], [0.15, 0.425], [0.0005, 0.425]], 16, [2, 3]);
    return G.mergeAll([body, seat]);
  })();
  const bin = (() => {
    // tilt-front storage bin: open box whose front is cut down at a slope
    const w = 0.2, d = 0.22, h = 0.13;
    const prof: [number, number][] = [[-d / 2, 0], [d / 2, 0], [d / 2 + 0.03, h * 0.45], [d / 2 - 0.02, h * 0.5], [d / 2 - 0.02, 0.012], [-d / 2 + 0.012, 0.012], [-d / 2 + 0.012, h], [-d / 2, h]];
    const g = G.sweepX(prof, w, [0, 1, 2, 3, 4, 5, 6, 7], 1, 1);
    g.translate(-w / 2, 0, 0);
    const side = (sx: number) => new THREE.BoxGeometry(0.008, h, d).translate(sx * (w / 2 - 0.004), h / 2, 0);
    return G.mergeAll([g, side(-1), side(1)]);
  })();
  const clothGeo = (() => {
    // a wrung cloth hung over an edge: a strip folded over a 2 cm radius, both tails hanging
    const g = new THREE.PlaneGeometry(0.3, 0.5, 6, 10);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), v = p.getY(i) / 0.25; // -1..1 along the strip
      const fold = Math.abs(v) < 0.12;
      const hang = (Math.abs(v) - 0.12) * 0.25;
      const wav = Math.sin(x * 34) * 0.006 * Math.abs(v);
      p.setXYZ(i, x * (1 - Math.abs(v) * 0.12), fold ? Math.cos((v / 0.12) * 1.57) * 0.02 : -hang, (fold ? Math.sin((v / 0.12) * 1.57) * 0.02 : Math.sign(v) * 0.02) + wav);
    }
    g.computeVertexNormals();
    return g;
  })();
  const bag = (() => {
    // a stuffed carrier bag hanging by its handles
    const g = new THREE.SphereGeometry(0.14, 10, 7);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), z = p.getZ(i);
      const t = (y / 0.14 + 1) / 2; // 0 at the bottom
      const pinch = t > 0.72 ? 1 - (t - 0.72) * 2.6 : 0.82 + 0.18 * Math.sin(t * 2.2);
      p.setXYZ(i, x * pinch * (1 + Math.sin(y * 60 + x * 40) * 0.04), y * 1.15, z * pinch * 0.6 * (1 + Math.sin(y * 50) * 0.05));
    }
    g.computeVertexNormals();
    return g;
  })();
  // the hood's film of grease as an overlay shell with its own uv (x across, y up the hood)
  const hoodGrease = (() => {
    const g = hood.clone();
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const p = g.getAttribute('position');
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv[i * 2] = (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x);
      uv[i * 2 + 1] = (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y) * 0.5 + 0.25 + (p.getZ(i) - bb.min.z) / (bb.max.z - bb.min.z) * 0.25;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.scale(1.006, 1.01, 1.008);
    return g;
  })();
  return {
    grease: keep(new THREE.MeshStandardMaterial({ map: keep(greaseTex(false)), transparent: true, depthWrite: false, roughness: 0.3, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    splash: keep(new THREE.MeshStandardMaterial({ map: keep(greaseTex(true)), transparent: true, depthWrite: false, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })),
    print: atlasInstanced(keep(new THREE.MeshStandardMaterial({ map: keep(paintPrintAtlas()), roughness: 0.5, side: THREE.DoubleSide })), 4, 4),
    trayBrown: std('#ffffff', { roughness: 0.45 }), // white: each tray carries its colour (TRAY_COLOURS)
    binYellow: std('#f0bd14', { roughness: 0.42 }),
    plasticRed: std('#c7261e', { roughness: 0.38 }),
    plasticBlue: std('#1e5cb0', { roughness: 0.38 }),
    drumBlue: std('#1b4a9c', { roughness: 0.45 }),
    tubWhite: std('#eef0ee', { roughness: 0.4, transparent: true, opacity: 0.93 }),
    cloth: std('#d9d2c2', { roughness: 0.95, side: THREE.DoubleSide }),
    bag: keep(new THREE.MeshPhysicalMaterial({ color: '#f6f6f4', roughness: 0.35, transparent: true, opacity: 0.86, sheen: 0.6, sheenRoughness: 0.4 })),
    acrylic: keep(new THREE.MeshPhysicalMaterial({ color: '#eef6f8', roughness: 0.06, transparent: true, opacity: 0.3, depthWrite: false })),
    filter: std('#7d8286', { metalness: 0.8, roughness: 0.55 }),
    steelPaint: std('#3a3b3d', { metalness: 0.5, roughness: 0.5 }),
    M,
    geo: {
      hood: named('hood', hood),
      hoodGrease: named('hoodGrease', hoodGrease),
      splash: named('greaseSplash', new THREE.PlaneGeometry(1.3, 0.9)),
      duct: named('duct', new THREE.BoxGeometry(0.26, 0.82, 0.26)),
      filter: named('hoodFilter', new THREE.BoxGeometry(0.34, 0.012, 0.42)),
      sink: named('sink', G.mergeAll([
        new THREE.BoxGeometry(0.46, 0.03, 0.5).translate(0, 0.855, 0),
        new THREE.BoxGeometry(0.46, 0.2, 0.02).translate(0, 0.74, 0.24),
        new THREE.BoxGeometry(0.02, 0.2, 0.5).translate(-0.22, 0.74, 0),
        new THREE.BoxGeometry(0.02, 0.2, 0.5).translate(0.22, 0.74, 0),
        new THREE.BoxGeometry(0.46, 0.02, 0.5).translate(0, 0.65, 0),
        ...[[-0.21, 0.23], [0.21, 0.23], [-0.21, -0.23], [0.21, -0.23]].map(([x, z]) => new THREE.BoxGeometry(0.03, 0.64, 0.03).translate(x, 0.32, z)),
        new THREE.BoxGeometry(0.44, 0.015, 0.46).translate(0, 0.2, 0),
      ])),
      tap: named('tap', G.tubeAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.22, 0), new THREE.Vector3(0, 0.27, 0.04), new THREE.Vector3(0, 0.27, 0.14), new THREE.Vector3(0, 0.22, 0.17)], 0.011, 14)),
      shelf: named('wallShelf', G.mergeAll([new THREE.BoxGeometry(0.24, 0.015, 1.0), new THREE.BoxGeometry(0.012, 0.03, 1.0).translate(0.114, 0.02, 0)])),
      bracket: named('bracket', G.mergeAll([new THREE.BoxGeometry(0.22, 0.02, 0.02).translate(0, -0.015, 0), new THREE.BoxGeometry(0.02, 0.18, 0.02).translate(-0.1, -0.1, 0)])),
      // the table tray's own model (tableGeo.ts: rim, sloped wall), its low level: in a stack only rims show
      tray: named('trayStack', trayGeo(1, 0.4, 0.3, 0.02).clone()),
      bin: named('tiltBin', bin),
      cashbox: named('cashbox', G.mergeAll([G.roundBoxGeo(0.26, 0.085, 0.19, 0.008, 2).clone().translate(0, 0.0425, 0), new THREE.BoxGeometry(0.07, 0.012, 0.02).translate(0, 0.09, 0)])),
      stand: named('acrylicStand', G.mergeAll([new THREE.BoxGeometry(0.115, 0.004, 0.07), new THREE.BoxGeometry(0.115, 0.16, 0.004).translate(0, 0.078, -0.012).rotateX(-0.2)])),
      card: named('standCard', new THREE.PlaneGeometry(0.1, 0.14).translate(0, 0.078, -0.009).rotateX(-0.2)),
      pole: named('queuePole', G.lathe([[0.0005, 0.03], [0.022, 0.03], [0.022, 0.93], [0.03, 0.94], [0.03, 0.965], [0.0005, 0.975]], 12, [1, 2, 3, 4])),
      poleBase: named('queueBase', G.lathe([[0.0005, 0], [0.17, 0], [0.172, 0.012], [0.15, 0.028], [0.03, 0.04], [0.0005, 0.04]], 20, [1, 2, 3])),
      stool: named('plasticStool', stool),
      drum: named('drum', G.lathe([[0.0005, 0], [0.235, 0], [0.245, 0.02], [0.245, 0.22], [0.252, 0.23], [0.245, 0.24], [0.245, 0.46], [0.252, 0.47], [0.245, 0.48], [0.245, 0.68], [0.235, 0.7], [0.0005, 0.7]], 20, [1, 2, 9, 10])),
      drumLid: named('drumLid', G.lathe([[0.0005, 0.02], [0.2, 0.02], [0.25, 0.012], [0.262, 0], [0.262, 0.03], [0.24, 0.04], [0.0005, 0.045]], 20, [2, 3, 4, 5])),
      tub: named('tub', G.roundBoxGeo(0.46, 0.28, 0.34, 0.03, 2).clone().translate(0, 0.14, 0)),
      tubLid: named('tubLid', G.roundBoxGeo(0.49, 0.03, 0.37, 0.012, 2).clone().translate(0, 0.295, 0)),
      cloth: named('clothHung', clothGeo),
      clothFold: named('clothFold', G.roundBoxGeo(0.2, 0.025, 0.14, 0.01, 2).clone()),
      bag: named('carrierBag', bag),
      container: named('container', G.roundBoxGeo(0.2, 0.12, 0.14, 0.012, 2).clone().translate(0, 0.06, 0)),
      a4: named('a4', new THREE.PlaneGeometry(0.21, 0.297)),
      bowlStack: named('bowlStack', G.lathe([[0.0005, 0], [0.04, 0], [0.085, 0.06], [0.087, 0.07], [0.087, 0.088], [0.089, 0.09], [0.089, 0.106], [0.091, 0.108], [0.091, 0.124], [0.093, 0.126], [0.093, 0.14], [0.08, 0.14], [0.06, 0.1], [0.0005, 0.1]], 14, [1, 3, 5, 7, 9, 10, 11])),
      sock: named('kopiSock', G.lathe([[0.047, 0], [0.043, -0.06], [0.026, -0.17], [0.008, -0.235], [0.0005, -0.24]], 12, [])),
      sockRing: named('kopiSockRing', G.mergeAll([new THREE.TorusGeometry(0.048, 0.003, 4, 16).rotateX(Math.PI / 2), new THREE.CylinderGeometry(0.004, 0.004, 0.2, 5).rotateZ(Math.PI / 2).translate(0.148, 0, 0)])),
      jug: named('kopiJug', G.lathe([[0.0005, 0], [0.06, 0], [0.065, 0.01], [0.06, 0.2], [0.066, 0.22], [0.062, 0.22], [0.056, 0.2], [0.058, 0.012], [0.0005, 0.012]], 16, [1, 2, 3, 4, 5])),
      cupRack: named('cupRack', G.mergeAll([G.wireShelfGeo(0.44, 0.3, 10).clone(), G.wireShelfGeo(0.44, 0.3, 10).clone().translate(0, 0.19, 0), ...[[-0.21, -0.14], [0.21, -0.14], [-0.21, 0.14], [0.21, 0.14]].map(([x, z]) => new THREE.CylinderGeometry(0.005, 0.005, 0.4, 5).translate(x, 0.2, z))])),
      glassMug: named('glassMug', G.lathe([[0.0005, 0.1], [0.033, 0.1], [0.036, 0.095], [0.04, 0], [0.036, 0], [0.032, 0.09], [0.0005, 0.092]], 12, [1, 2, 3, 4])),
      hookBar: named('hookBar', new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6).rotateZ(Math.PI / 2)),
      bucket: named('bucket', G.lathe([[0.0005, 0], [0.11, 0], [0.14, 0.26], [0.146, 0.262], [0.146, 0.27], [0.134, 0.27], [0.106, 0.008], [0.0005, 0.008]], 16, [1, 2, 3, 4, 5, 6])),
    },
  };
}

type At = (x: number, y: number, z: number, rx?: number, ry?: number, rz?: number, sx?: number, sy?: number, sz?: number) => THREE.Matrix4;
interface NearSink { add(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, o?: ScatterOpts): void }
/**
 * The extras of the close-up layer, for one open bay. `at` composes a stall-local transform
 * (the dressing's own helper); SMALL and MID are the draw radii of small and medium props.
 */
export function dressBayExtras(S: NearSink, X: BayExtras, U: MaxwellUnit, at: At, SMALL: number, MID: number) {
  const { geo: g, M } = X;
  const def = U.def, pk = def.props;
  const P = bayPlan(U);
  const r = rand(U.seed * 91 + 5);
  const drinks = DRINKS.has(pk);
  const L = -SW / 2;

  // extractor hood over the cooking end of the back worktop, grease filters inside, duct to the roof
  if (P.hood) {
    S.add(g.hood, M.steel, at(0.45, 1.86, -2.54), { shadow: true });
    // grease: a brown film thickening to drips at the lip, and spatter on the tiles behind the burner
    S.add(g.hoodGrease, X.grease, at(0.45, 1.86, -2.54), { near: MID, renderOrder: 1 });
    S.add(g.splash, X.splash, at(0.45 + (r() - 0.5) * 0.2, 1.35, -2.915, 0, 0, (r() - 0.5) * 0.3, 0.8 + r() * 0.4), { near: MID, renderOrder: 1 });
    S.add(g.duct, M.steel, at(0.8, 2.6, -2.72));
    for (const fx of [-0.19, 0.19]) S.add(g.filter, X.filter, at(0.45 + fx, 1.93, -2.6, 0.5, 0, 0), { near: MID });
  }
  // sink against the left wall with a swan-neck tap; a bucket under it; a cloth over its edge
  S.add(g.sink, M.steelWet, at(L + 0.31, 0, -1.2), { shadow: true });
  S.add(g.tap, M.steel, at(L + 0.12, 0.87, -1.2, 0, Math.PI / 2, 0), { near: MID });
  S.add(g.bucket, r() < 0.5 ? X.plasticRed : X.plasticBlue, at(L + 0.3, 0.22, -1.2), { near: MID });
  S.add(g.cloth, X.cloth, at(L + 0.31, 0.875, -0.955, 0, 0, 0), { near: MID, color: ['#d9d2c2', '#e3c44a', '#7fb2d9', '#d98f8f'][Math.floor(r() * 4)] });
  // two steel shelves on the left wall: stacked takeaway boxes, bowls, tubs of sauce
  for (const y of [1.5, 1.86]) {
    S.add(g.shelf, M.steel, at(L + 0.19, y, -1.55));
    for (const dz of [-0.4, 0.4]) S.add(g.bracket, X.steelPaint, at(L + 0.19, y, -1.55 + dz), { near: MID });
    let z = -2.0;
    while (z < -1.15) {
      const kind = Math.floor(r() * 3);
      if (kind === 0) {
        const n = 1 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) S.add(g.container, X.tubWhite, at(L + 0.19, y + 0.008 + k * 0.122, z + 0.07, 0, Math.PI / 2 + (r() - 0.5) * 0.1, 0), { near: MID, color: ['#ffffff', '#f3ead2', '#dfeaf2'][Math.floor(r() * 3)] });
        z += 0.17;
      } else if (kind === 1) {
        S.add(g.bowlStack, M.melamine[Math.floor(r() * 4) % M.melamine.length], at(L + 0.19, y + 0.008, z + 0.09), { near: MID });
        z += 0.2;
      } else {
        S.add(G.jarGeo(), M.petClear, at(L + 0.19, y + 0.008, z + 0.04, 0, 0, 0, 1.4), { near: SMALL, renderOrder: 2 });
        S.add(G.jarLidGeo(), M.enamelRed, at(L + 0.19, y + 0.008, z + 0.04, 0, 0, 0, 1.4), { near: SMALL });
        z += 0.11;
      }
    }
  }
  // a stack of trays at the back of the counter's right end, mostly brown with the odd charcoal one
  {
    const n = 7 + Math.floor(r() * 7);
    for (let k = 0; k < n; k++) S.add(g.tray, X.trayBrown, at(0.86 + (r() - 0.5) * 0.008, CT + k * 0.0085, -0.64 + (r() - 0.5) * 0.008, 0, Math.PI / 2 + (r() - 0.5) * 0.03, 0), { near: MID, color: k % 5 === 4 ? TRAY_COLOURS[1] : TRAY_COLOURS[0] });
  }
  // yellow tilt bins (chilli packets, spoons, straws), two wide and two high, at the back of the counter
  if (!drinks) {
    for (let k = 0; k < 4; k++) S.add(g.bin, X.binYellow, at(0.2 + (k % 2) * 0.205, CT + Math.floor(k / 2) * 0.132, -0.69, 0, Math.PI, 0), { near: MID });
  }
  // payment: an acrylic stand with a QR card at the front edge, a steel cash box behind, stickers
  // (at a named stall the press board stands on the right, so the stand moves in)
  const standX = U.hero ? 0.12 : 0.47;
  S.add(g.stand, X.acrylic, at(standX, CT + 0.002, -0.21, 0, (r() - 0.5) * 0.3, 0), { near: MID, renderOrder: 3 });
  S.add(g.card, X.print, at(standX, CT + 0.002, -0.21, 0, 0, 0), { near: MID, cell: P.cashOnly ? PRINT.cash : PRINT.qr });
  S.add(g.cashbox, X.steelPaint, at(-0.12, CT, -0.7, 0, (r() - 0.5) * 0.2, 0), { near: MID, color: ['#b9bdc0', '#2e6b45', '#7a1f1f'][Math.floor(r() * 3)] });
  S.add(g.a4, X.print, at(SW / 2 - 0.145, 1.45, 0.062, 0, 0, (r() - 0.5) * 0.03, 0.8), { near: MID, cell: PRINT.clear });
  S.add(g.a4, X.print, at(L + 0.145, 1.5, 0.062, 0, 0, (r() - 0.5) * 0.03, 0.62), { near: MID, cell: PRINT.pay });
  S.add(g.a4, X.print, at(L + 0.145, 1.15, 0.062, 0, 0, (r() - 0.5) * 0.04, 0.55), { near: MID, cell: r() < 0.5 ? PRINT.hours : PRINT.self });
  if (P.soldOut) S.add(g.a4, X.print, at(-0.3, CT + 0.2, -0.17, -0.12, 0, 0.03, 0.8), { near: MID, cell: PRINT.sold });
  // carrier bags of takeaway boxes hung from a bar under the menu strip
  if (P.bags) {
    S.add(g.hookBar, M.steel, at(SW / 2 - 0.5, 1.78, -0.42), { near: MID });
    const n = 2 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) S.add(g.bag, X.bag, at(SW / 2 - 0.68 + k * 0.17, 1.63, -0.42, 0, (r() - 0.5) * 0.8, (r() - 0.5) * 0.15, 0.55 + r() * 0.18), { near: MID, renderOrder: 1 });
  }
  // a kopi stall's own kit: cloth sock filters standing in steel jugs, a wire rack of upturned glass mugs
  if (pk === 'kopi' || pk === 'toast') {
    for (let k = 0; k < 2; k++) {
      const x = 0.42 + k * 0.17, z = -2.38 - k * 0.06;
      S.add(g.jug, M.alu, at(x, BT, z), { near: MID });
      S.add(g.sock, X.cloth, at(x, BT + 0.262, z), { near: MID, color: k ? '#5a3a22' : '#7a5232' });
      S.add(g.sockRing, M.steel, at(x, BT + 0.262, z, 0, 0.6 + k, 0), { near: MID });
    }
    S.add(g.cupRack, M.steel, at(0.95, BT + 0.004, -2.55), { near: MID });
    for (let t = 0; t < 2; t++) for (let k = 0; k < 8; k++) if (r() > 0.15) S.add(g.glassMug, M.pp, at(0.8 + (k % 4) * 0.1, BT + 0.012 + t * 0.19, -2.62 + Math.floor(k / 4) * 0.13), { near: SMALL, renderOrder: 2 });
  }
  // a folded cloth on the counter
  S.add(g.clothFold, X.cloth, at(-0.42, CT + 0.013, -0.67, 0, (r() - 0.5) * 0.6, 0), { near: MID, color: ['#e3c44a', '#7fb2d9', '#d98f8f'][Math.floor(r() * 3)] });
  // plastic stools the hawker sits on, one upturned on the other at quiet stalls
  for (let k = 0; k < P.stools; k++) S.add(g.stool, P.stoolRed ? X.plasticRed : X.plasticBlue, at(-0.35 + k * 0.02, k * 0.13, -1.35, 0, k * 0.3, 0), { shadow: k === 0 });
  // the queue pole with its card, at the end of the counter where the line starts
  if (P.queue) {
    S.add(g.poleBase, X.steelPaint, at(P.queueX, 0, 0.55), { shadow: true });
    S.add(g.pole, M.steel, at(P.queueX, 0, 0.55));
    S.add(g.a4, X.print, at(P.queueX, 1.12, 0.552, 0, 0, 0), { cell: PRINT.queue });
    S.add(g.a4, X.print, at(P.queueX, 1.12, 0.548, 0, Math.PI, 0), { cell: PRINT.queue });
  }
  // what stands outside the front: a blue drum of water or stock, lidded tubs of supplies
  if (P.drum) {
    S.add(g.drum, X.drumBlue, at(P.drumX, 0, 0.3), { shadow: true });
    S.add(g.drumLid, X.drumBlue, at(P.drumX, 0.69, 0.3, 0, 0, 0), { color: '#9db4d6' });
  }
  if (P.tubs) for (let k = 0; k < 2; k++) {
    S.add(g.tub, X.tubWhite, at(-P.drumX, k * 0.31, 0.26, 0, (r() - 0.5) * 0.1, 0), { shadow: k === 0 });
    S.add(g.tubLid, X.tubWhite, at(-P.drumX, k * 0.31, 0.26, 0, 0, 0), { color: k ? '#cfe0f2' : '#ffffff' });
  }
  void BT;
}
