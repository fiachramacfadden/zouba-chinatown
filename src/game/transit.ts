// SG Bus "lush green" public buses, built procedurally: the Yutong E12 / BYD single-deck electrics
// and a three-axle double-decker (MAN A95 / Volvo B9TL style). Lime body, black front mask with an
// orange LED destination board, silver waist stripe, dark glazing, SG♥BUS sides, "SG____" plates.
// Tinted see-through glass shows a simple cabin (seats, grab poles, cockpit, captain, passengers).
// 6 draw calls + wheels per bus; geometry and side textures are shared per type, end textures per route.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type BusType = 'single' | 'double';

export interface BusRoute {
  no: string;
  dest: string;
  via: string;
}

/**
 * Services calling at the South Bridge Rd stops in the game (LTA 05049 Maxwell Stn Exit 2 and
 * 05069 Opp Sri Mariamman Tp), shown as they read heading south-west past Maxwell.
 */
export const CHINATOWN_ROUTES: BusRoute[] = [
  { no: '80', dest: 'HARBOURFRONT INT', via: 'S BRIDGE RD' },
  { no: '61', dest: 'BT BATOK INT', via: 'TELOK BLANGAH' },
  { no: '197', dest: 'JURONG EAST INT', via: 'BT MERAH' },
  { no: '961', dest: 'WOODLANDS INT', via: 'BT MERAH' },
];

export const BUS_DIMS: Record<BusType, { L: number; W: number; H: number; axles: number[] }> = {
  single: { L: 12.0, W: 2.5, H: 3.2, axles: [3.45, -2.6] },
  double: { L: 11.4, W: 2.52, H: 4.35, axles: [3.2, -2.15, -3.55] },
};

const LIME = '#8fcf2f';
const WHEEL_R = 0.5;
const BOT = 0.32;
/** Low floor height inside (m). */
const FLOOR = 0.6;
/** Plan-view corner radius of the body, roof-edge radius, windscreen bulge (m). */
const CORNER = 0.25;
const ROOF_R = 0.2;
const BULGE = 0.05;
/** Radius of the rounded front dome where the front meets the roof. */
const DOME: Record<BusType, number> = { single: 0.3, double: 0.6 };

/** Window bands (y0, y1) per deck, doors (metres from the front) on the kerb side. */
const LAYOUT: Record<BusType, { bands: [number, number][]; pitch: number; doors: [number, number][]; doorTop: number; screens: [number, number][]; led: [number, number]; decks: { floor: number; ceil: number }[] }> = {
  single: { bands: [[1.2, 2.88]], pitch: 1.55, doors: [[0.75, 1.95], [4.3, 5.5]], doorTop: 2.82, screens: [[1.22, 2.56]], led: [2.64, 3.06], decks: [{ floor: FLOOR, ceil: 2.92 }] },
  double: {
    bands: [[1.22, 2.2], [2.62, 4.08]],
    pitch: 1.3,
    doors: [[0.75, 1.9], [3.9, 5.0]],
    doorTop: 2.16,
    screens: [[1.22, 2.14], [2.78, 4.19]],
    led: [2.22, 2.64],
    decks: [{ floor: FLOOR, ceil: 2.22 }, { floor: 2.46, ceil: 4.12 }],
  },
};

let paintMat: THREE.Material | null = null;
let cabinMat: THREE.Material | null = null;
let wheelMat: THREE.Material | null = null;
let glassMat: THREE.Material | null = null;
let wheelGeo: THREE.BufferGeometry | null = null;
const sideMats = new Map<BusType, THREE.Material>();
const bodyGeos = new Map<BusType, THREE.BufferGeometry>();
const cabinGeos = new Map<BusType, THREE.BufferGeometry>();
const glassGeos = new Map<BusType, THREE.BufferGeometry>();
const sideGeos = new Map<BusType, THREE.BufferGeometry>();
const endGeos = new Map<BusType, THREE.BufferGeometry>();
const endMats = new Map<string, THREE.Material>();
let captainGeo: THREE.BufferGeometry | null = null;

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}

function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function prep(g: THREE.BufferGeometry, color: string) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  const c = new THREE.Color(color);
  const n = out.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return out;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => prep(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);

/** SG♥BUS logo; `dark` = black letters for lime paint, otherwise white on the black mask. */
function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, dark: boolean, tagline = false) {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `900 ${h}px 'Arial Black', 'Arial', sans-serif`;
  ctx.fillStyle = dark ? '#111111' : '#ffffff';
  ctx.fillText('SG', x, y);
  const sg = ctx.measureText('SG').width;
  // heart
  const hx = x + sg + h * 0.42;
  const hy = y - h * 0.4;
  const s = h * 0.36;
  ctx.fillStyle = '#e3262b';
  ctx.beginPath();
  ctx.moveTo(hx, hy + s * 0.95);
  ctx.bezierCurveTo(hx - s * 1.5, hy - s * 0.1, hx - s * 0.8, hy - s * 1.25, hx, hy - s * 0.45);
  ctx.bezierCurveTo(hx + s * 0.8, hy - s * 1.25, hx + s * 1.5, hy - s * 0.1, hx, hy + s * 0.95);
  ctx.fill();
  ctx.fillStyle = dark ? '#111111' : '#ffffff';
  ctx.fillText('BUS', hx + h * 0.42, y);
  if (tagline) {
    ctx.font = `600 ${Math.round(h * 0.2)}px 'Arial', sans-serif`;
    ctx.fillText('Moving Ahead Together', hx - h * 0.1, y + h * 0.32);
  }
  ctx.restore();
}

/** LED board: amber dot-matrix destination with the service number on the right. */
function drawLed(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: BusRoute, glowOnly = false) {
  if (!glowOnly) {
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(x, y, w, h);
  }
  ctx.save();
  ctx.fillStyle = '#ff8c1a';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.font = `700 ${Math.round(h * 0.78)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.fillText(r.no, x + w - h * 0.2, y + h * 0.54);
  const nw = ctx.measureText(r.no).width;
  ctx.textAlign = 'center';
  const cx = x + (w - nw - h * 0.3) / 2;
  const tw = w - nw - h * 0.6;
  ctx.font = `700 ${Math.round(h * 0.4)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.fillText(r.dest, cx, y + h * 0.32, tw);
  ctx.font = `600 ${Math.round(h * 0.3)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.fillText(r.via, cx, y + h * 0.74, tw);
  // dot-matrix grid
  ctx.fillStyle = glowOnly ? 'rgba(0,0,0,0.6)' : 'rgba(10,10,10,0.6)';
  const step = Math.max(3, Math.round(h / 22));
  for (let i = x; i < x + w; i += step) ctx.fillRect(i, y, 1, h);
  for (let j = y; j < y + h; j += step) ctx.fillRect(x, j, w, 1);
  ctx.restore();
}

/** Blue wheelchair-accessible sign. */
function drawWheelchair(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.fillStyle = '#1f5fb4';
  ctx.beginPath();
  ctx.roundRect(x, y, s, s, s * 0.08);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = s * 0.075;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x + s * 0.5, y + s * 0.18, s * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + s * 0.48, y + s * 0.3);
  ctx.lineTo(x + s * 0.48, y + s * 0.56);
  ctx.lineTo(x + s * 0.7, y + s * 0.56);
  ctx.lineTo(x + s * 0.78, y + s * 0.78);
  ctx.moveTo(x + s * 0.48, y + s * 0.42);
  ctx.lineTo(x + s * 0.66, y + s * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + s * 0.44, y + s * 0.64, s * 0.2, Math.PI * 1.15, Math.PI * 0.75 + Math.PI * 1.25);
  ctx.stroke();
  ctx.restore();
}

/** Black plate, white characters (as on the SG Bus fleet). */
function drawPlate(ctx: CanvasRenderingContext2D, cx: number, cy: number, PX: number, plate: string) {
  const w = 0.56 * PX, h = 0.15 * PX;
  ctx.fillStyle = '#0c0c0c';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 4);
  ctx.fill();
  ctx.strokeStyle = '#9aa0a6';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f2f2f2';
  ctx.font = `700 ${Math.round(0.115 * PX)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate.replace(/^SG(\d+)([A-Z])$/, 'SG $1 $2'), cx, cy + 1, w - 8);
}

/** Clear a rounded hole (the glass sits behind it). */
function hole(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.restore();
}

/** Ceramic frit: a band of black dots fading from the frame into the glass. */
function frit(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, d: number) {
  ctx.save();
  ctx.fillStyle = '#060708';
  for (let k = 0; k < 3; k++) {
    const r = d * (0.42 - k * 0.12), inset = d * (0.5 + k);
    for (let i = x + inset; i < x + w - inset; i += d) {
      ctx.beginPath();
      ctx.arc(i, y + inset, r, 0, Math.PI * 2);
      ctx.arc(i, y + h - inset, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Both bus sides in one atlas: kerb (+x, doors) side in the top half, offside in the bottom.
 * Canvas x runs front -> rear on the kerb side and rear -> front on the offside, so each reads
 * the right way round. Windows, door glass and wheel arches are holes (alpha).
 */
function sideMaterial(type: BusType) {
  let m = sideMats.get(type);
  if (m) return m;
  const { L, H, axles } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const PX = 170;
  const w = Math.round(L * PX), hh = Math.round((H - BOT) * PX);
  const { c, ctx } = canvas(w, hh * 2);
  for (const kerb of [true, false]) {
    ctx.save();
    if (!kerb) ctx.translate(0, hh);
    ctx.beginPath();
    ctx.rect(0, 0, w, hh);
    ctx.clip();
    const X = (zFromFront: number) => (kerb ? zFromFront : L - zFromFront) * PX;
    const Y = (y: number) => (H - y) * PX;
    const span = (z0: number, z1: number) => [Math.min(X(z0), X(z1)), Math.abs(X(z1) - X(z0))] as const;
    ctx.fillStyle = LIME;
    ctx.fillRect(0, 0, w, hh);
    const sh = ctx.createLinearGradient(0, 0, 0, hh);
    sh.addColorStop(0, 'rgba(255,255,255,0.1)');
    sh.addColorStop(0.75, 'rgba(0,0,0,0.02)');
    sh.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, 0, w, hh);
    // black glazing band wrapping round the front corner, one continuous frame per deck
    for (const [y0, y1] of lay.bands) {
      const [x0, ww] = span(0.02, L - 0.35);
      ctx.fillStyle = '#08090a';
      ctx.beginPath();
      ctx.roundRect(x0, Y(y1 + 0.05), ww, Y(y0 - 0.05) - Y(y1 + 0.05), 0.08 * PX);
      ctx.fill();
    }
    // panes between pillars, with frit round each, then the clear glass
    const doors = kerb ? lay.doors : [];
    for (const [y0, y1] of lay.bands) {
      // free stretches of the band (doors that reach into it are skipped), split into panes
      const blocked = y0 < lay.doorTop ? doors.map(([d0, d1]) => [d0 - 0.06, d1 + 0.06]) : [];
      const free: [number, number][] = [];
      let at = 0.2;
      for (const [b0, b1] of [...blocked, [L - 0.45, L]].sort((p, q) => p[0] - q[0])) {
        if (b0 - at > 0.3) free.push([at, b0]);
        at = Math.max(at, b1);
      }
      for (const [f0, f1] of free) {
        const n = Math.max(1, Math.round((f1 - f0) / lay.pitch));
        const step = (f1 - f0) / n;
        for (let k = 0; k < n; k++) {
          const [x0, ww] = span(f0 + k * step + 0.05, f0 + (k + 1) * step - 0.05);
          frit(ctx, x0, Y(y1), ww, Y(y0) - Y(y1), 0.04 * PX);
          hole(ctx, x0 + 0.08 * PX, Y(y1) + 0.08 * PX, ww - 0.16 * PX, Y(y0) - Y(y1) - 0.16 * PX, 0.05 * PX);
        }
      }
    }
    // the driver's side window (offside) is a single large pane right behind the screen
    // doors: black frames, two glazed leaves each
    for (const [d0, d1] of doors) {
      const [x0, ww] = span(d0, d1);
      ctx.fillStyle = '#121416';
      ctx.fillRect(x0 - 5, Y(lay.doorTop + 0.06), ww + 10, Y(BOT + 0.06) - Y(lay.doorTop + 0.06));
      const leaf = ww / 2;
      for (let k = 0; k < 2; k++) {
        const lx = x0 + k * leaf;
        hole(ctx, lx + 0.06 * PX, Y(lay.doorTop - 0.04), leaf - 0.12 * PX, Y(0.62) - Y(lay.doorTop - 0.04), 0.05 * PX);
        // rubber seal down the middle and grab handle
        ctx.fillStyle = '#2a2d30';
        ctx.fillRect(lx + leaf * 0.5 - 2, Y(1.2), 4, 0.4 * PX);
      }
      ctx.fillStyle = '#050505';
      ctx.fillRect(x0 + leaf - 3, Y(lay.doorTop), 6, Y(BOT + 0.06) - Y(lay.doorTop));
    }
    if (kerb) {
      // wheelchair sign beside the exit door and the door-use stickers
      const [dx] = span(lay.doors[1][1] + 0.12, lay.doors[1][1] + 0.4);
      drawWheelchair(ctx, dx, Y(1.75), 0.26 * PX);
      ctx.fillStyle = '#111';
      ctx.font = `700 ${Math.round(0.07 * PX)}px 'Arial', sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('EXIT', dx, Y(1.84));
    }
    // SG♥BUS between the exit door and the rear wheels
    {
      const z0 = type === "single" ? 5.85 : 5.2;
      const lx = kerb ? X(z0) : X(z0 + 2.15);
      drawLogo(ctx, lx, Y(0.7), 0.5 * PX, true, true);
    }
    // fleet number and the operator decal near the front
    ctx.fillStyle = '#111';
    ctx.font = `600 ${Math.round(0.07 * PX)}px 'Arial', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(type === 'single' ? 'Yutong E12' : 'Euro 6', X(kerb ? 2.6 : 2.6), Y(0.55));
    // rear corner lamp strip, dark skirt
    {
      const [x0] = span(L - 0.1, L);
      ctx.fillStyle = '#9b1218';
      ctx.fillRect(x0, Y(1.1), 0.1 * PX, 0.4 * PX);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, Y(BOT + 0.1), w, 0.1 * PX);
    }
    // wheel arches: black rubber lip, then cut out
    for (const a of axles) {
      const cx = X(L / 2 - a);
      const r = (WHEEL_R + 0.1) * PX;
      ctx.fillStyle = '#121212';
      ctx.beginPath();
      ctx.arc(cx, Y(WHEEL_R), r + 9, Math.PI, 0);
      ctx.lineTo(cx + r + 9, hh);
      ctx.lineTo(cx - r - 9, hh);
      ctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(cx, Y(WHEEL_R), r, Math.PI, 0);
      ctx.lineTo(cx + r, hh);
      ctx.lineTo(cx - r, hh);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  m = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.32, metalness: 0.1, alphaTest: 0.5 });
  sideMats.set(type, m);
  return m;
}

/**
 * Front (left half) and rear (right half) of one bus: black mask with the see-through
 * windscreen(s), the amber LED destination board, lamps, plates.
 */
function endMaterial(type: BusType, r: BusRoute, plate: string) {
  const key = `${type}-${r.no}-${plate}`;
  let m = endMats.get(key);
  if (m) return m;
  const { W, H } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const PX = 220;
  // Each end wraps round both rounded corners; the face artwork is centred, the corners carry on
  // the mask / paint.
  const Wc = Math.round(endArc(W) * PX);
  const w = Math.round((W - 0.12) * PX), h = Math.round((H - BOT) * PX);
  const pad = Math.round((Wc - w) / 2);
  const { c, ctx } = canvas(Wc * 2, h);
  const glow = canvas(Wc * 2, h);
  glow.ctx.fillStyle = '#000';
  glow.ctx.fillRect(0, 0, Wc * 2, h);
  const Y = (y: number) => (H - y) * PX;
  ctx.fillStyle = LIME;
  ctx.fillRect(0, 0, Wc * 2, h);
  ctx.fillStyle = '#08090a';
  ctx.fillRect(0, 0, Wc, Y(1.12));
  ctx.translate(pad, 0);
  glow.ctx.translate(pad, 0);
  // ---- front
  ctx.fillStyle = LIME;
  ctx.fillRect(0, 0, w, h);
  // black mask: everything from the brow up, narrowing slightly at the bottom corners
  ctx.fillStyle = '#08090a';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, Y(1.12));
  ctx.quadraticCurveTo(w * 0.5, Y(1.02), 0, Y(1.12));
  ctx.closePath();
  ctx.fill();
  const [l0, l1] = lay.led;
  drawLed(ctx, 0.14 * PX, Y(l1), w - 0.28 * PX, Y(l0) - Y(l1), r);
  drawLed(glow.ctx, 0.14 * PX, Y(l1), w - 0.28 * PX, Y(l0) - Y(l1), r, true);
  for (const [y0, y1] of lay.screens) {
    frit(ctx, 0.05 * PX, Y(y1), w - 0.1 * PX, Y(y0) - Y(y1), 0.035 * PX);
    hole(ctx, 0.1 * PX, Y(y1) + 0.06 * PX, w - 0.2 * PX, Y(y0) - Y(y1) - 0.12 * PX, 0.08 * PX);
  }
  // route number again, small, on the kerb-side lower windscreen corner is a sticker: skip
  drawLogo(ctx, w / 2 - 0.36 * PX, Y(0.93), 0.15 * PX, true);
  // headlamp clusters in black pods at the corners, chrome-trimmed
  for (const sx of [0, 1]) {
    const x0 = sx ? w - 0.62 * PX : 0.06 * PX;
    ctx.fillStyle = '#0d0e10';
    ctx.beginPath();
    ctx.roundRect(x0, Y(0.9), 0.56 * PX, 0.24 * PX, 0.08 * PX);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const cx = x0 + (sx ? 0.42 - i * 0.15 : 0.14 + i * 0.15) * PX;
      const g = ctx.createRadialGradient(cx - 2, Y(0.78) - 2, 1, cx, Y(0.78), 0.055 * PX);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, '#b9c3cc');
      g.addColorStop(1, '#3a4148');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, Y(0.78), 0.055 * PX, 0, Math.PI * 2);
      ctx.fill();
      glow.ctx.fillStyle = '#8a8a86';
      glow.ctx.beginPath();
      glow.ctx.arc(cx, Y(0.78), 0.055 * PX, 0, Math.PI * 2);
      glow.ctx.fill();
    }
    // amber indicator + LED DRL strip
    ctx.fillStyle = '#e08a16';
    ctx.fillRect(sx ? x0 : x0 + 0.46 * PX, Y(0.88), 0.08 * PX, 0.07 * PX);
    ctx.fillStyle = '#eef4fa';
    ctx.fillRect(x0 + 0.06 * PX, Y(0.69), 0.44 * PX, 0.018 * PX);
  }
  drawPlate(ctx, w / 2, Y(0.56), PX, plate);
  // wheelchair sign, kerb (left of the bus = right of this face)
  drawWheelchair(ctx, w - 0.3 * PX, Y(1.0) + 0.02 * PX, 0.14 * PX);
  // black bumper with tow eye
  ctx.fillStyle = '#1d2023';
  ctx.fillRect(0, Y(0.44), w, 0.12 * PX);
  ctx.fillStyle = '#0a0b0c';
  ctx.fillRect(w / 2 - 0.05 * PX, Y(0.4), 0.1 * PX, 0.05 * PX);
  // ---- rear (second half of the atlas)
  const R = Wc;
  ctx.fillStyle = LIME;
  ctx.fillRect(R, 0, w, h);
  ctx.fillStyle = '#08090a';
  if (type === 'double') {
    ctx.beginPath();
    ctx.roundRect(R + 0.12 * PX, Y(H - 0.18), w - 0.24 * PX, Y(2.75) - Y(H - 0.18), 0.1 * PX);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(R + 0.22 * PX, Y(H - 0.7), w - 0.44 * PX, Y(2.0) - Y(H - 0.7), 0.1 * PX);
    ctx.fill();
  }
  const rb = type === 'single' ? H - 0.3 : 2.58;
  ctx.fillStyle = '#060606';
  ctx.fillRect(R + w / 2 - 0.36 * PX, Y(rb), 0.72 * PX, 0.28 * PX);
  ctx.fillStyle = '#ff8c1a';
  ctx.font = `700 ${Math.round(0.22 * PX)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(r.no, R + w / 2, Y(rb - 0.14));
  glow.ctx.fillStyle = '#ff8c1a';
  glow.ctx.font = ctx.font;
  glow.ctx.textAlign = 'center';
  glow.ctx.textBaseline = 'middle';
  glow.ctx.fillText(r.no, R + w / 2, Y(rb - 0.14));
  drawLogo(ctx, R + w / 2 - 0.55 * PX, Y(1.5), 0.24 * PX, true);
  for (const sx of [0, 1]) {
    const x0 = R + (sx ? w - 0.2 * PX : 0.04 * PX);
    ctx.fillStyle = '#a3121c';
    ctx.beginPath();
    ctx.roundRect(x0, Y(1.25), 0.16 * PX, 0.62 * PX, 0.04 * PX);
    ctx.fill();
    ctx.fillStyle = '#e8901a';
    ctx.fillRect(x0 + 0.02 * PX, Y(0.8), 0.12 * PX, 0.1 * PX);
    glow.ctx.fillStyle = '#5a0b0d';
    glow.ctx.fillRect(x0, Y(1.25), 0.16 * PX, 0.62 * PX);
  }
  drawPlate(ctx, R + w / 2, Y(0.62), PX, plate);
  drawWheelchair(ctx, R + w / 2 + 0.4 * PX, Y(0.72), 0.16 * PX);
  ctx.fillStyle = '#1d2023';
  ctx.fillRect(R, Y(0.46), w, 0.13 * PX);
  m = new THREE.MeshStandardMaterial({ map: tex(c), emissiveMap: tex(glow.c), emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.1, alphaTest: 0.5 });
  endMats.set(key, m);
  return m;
}

/** Arc length of one end of the body in plan: the face plus both rounded corners. */
function endArc(W: number) {
  return W - 2 * CORNER + Math.PI * CORNER;
}

/** Height rows for the body skin, denser towards the roof where the front dome curves. */
function skinRows(H: number) {
  const top = H - ROOF_R;
  const out: number[] = [];
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(BOT + (top - BOT) * (1 - (1 - t) * (1 - t) * 0.5 - (1 - t) * 0.5));
  }
  return out;
}

/** Round the front top edge of the body into a dome (square-to-circle map in the y-z plane). */
function domeDeform(g: THREE.BufferGeometry, type: BusType) {
  const { L, H } = BUS_DIMS[type];
  const rd = DOME[type];
  const zc = L / 2 + BULGE - rd, yc = H - rd;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const dz = pos.getZ(i) - zc, dy = pos.getY(i) - yc;
    if (dz <= 0 || dy <= 0) continue;
    const k = Math.max(dz, dy) / Math.hypot(dz, dy);
    pos.setZ(i, zc + dz * k);
    pos.setY(i, yc + dy * k);
  }
  pos.needsUpdate = true;
  return g;
}

/**
 * One end of the body skin (front or rear), from the side tangent round the corner, across the
 * (slightly bulged, at the front) face and round the other corner. u runs along the arc, v up.
 * `s0`/`s1` crop it along the arc (m); `inset` pulls it inwards (for the glass behind holes).
 */
function endSkin(type: BusType, front: boolean, y0: number, y1: number, rows: number[] | null, inset = 0, s0 = 0, s1 = Infinity) {
  const { L, W, H } = BUS_DIMS[type];
  const R = CORNER, hx = W / 2 - R;
  const S = endArc(W);
  const pts: { x: number; z: number; nx: number; nz: number; s: number }[] = [];
  const corner = (cx: number, th0: number, th1: number, sBase: number) => {
    for (let i = 0; i <= 10; i++) {
      const th = th0 + ((th1 - th0) * i) / 10;
      pts.push({ x: cx + R * Math.cos(th), z: L / 2 - R + R * Math.sin(th), nx: Math.cos(th), nz: Math.sin(th), s: sBase + (R * Math.abs(th - th0)) });
    }
  };
  corner(-hx, Math.PI, Math.PI / 2, 0);
  const sFace = (Math.PI / 2) * R;
  for (let i = 1; i < 16; i++) {
    const x = -hx + (2 * hx * i) / 16;
    const b = front ? BULGE * (1 - (x / hx) ** 2) : 0;
    const slope = front ? (-2 * BULGE * x) / (hx * hx) : 0;
    const nl = Math.hypot(slope, 1);
    pts.push({ x, z: L / 2 + b, nx: -slope / nl, nz: 1 / nl, s: sFace + (x + hx) });
  }
  corner(hx, Math.PI / 2, 0, sFace + 2 * hx);
  const sel = pts.filter((p) => p.s >= s0 - 1e-6 && p.s <= s1 + 1e-6);
  const ys = rows ? rows.filter((y) => y > y0 && y < y1) : [];
  const yl = [y0, ...ys, y1];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const y of yl) {
    for (const p of sel) {
      let x = p.x - p.nx * inset, z = p.z - p.nz * inset;
      if (!front) {
        x = -x;
        z = -z;
      }
      pos.push(x, y, z);
      uv.push((front ? 0 : 0.5) + (p.s / S) * 0.5, (y - BOT) / (H - BOT));
    }
  }
  const n = sel.length;
  for (let j = 0; j < yl.length - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Side skin (kerb top half of the atlas, offside bottom half) between the rounded corners. */
function sideGeometry(type: BusType) {
  let g = sideGeos.get(type);
  if (g) return g;
  const { L, W, H } = BUS_DIMS[type];
  const top = H - ROOF_R;
  const mk = (kerb: boolean) => {
    const p = new THREE.PlaneGeometry(L - 2 * CORNER, top - BOT, 36, 26);
    const uv = p.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const u = (CORNER + uv.getX(i) * (L - 2 * CORNER)) / L;
      const v = (uv.getY(i) * (top - BOT)) / (H - BOT);
      uv.setXY(i, u, kerb ? 0.5 + v * 0.5 : v * 0.5);
    }
    p.rotateY(kerb ? Math.PI / 2 : -Math.PI / 2);
    p.translate(kerb ? W / 2 : -W / 2, (BOT + top) / 2, 0);
    return p;
  };
  g = mergeGeometries([mk(true), mk(false)])!;
  domeDeform(g, type);
  g.computeVertexNormals();
  sideGeos.set(type, g);
  return g;
}

function endGeometry(type: BusType) {
  let g = endGeos.get(type);
  if (g) return g;
  const { H } = BUS_DIMS[type];
  const rows = skinRows(H);
  g = mergeGeometries([endSkin(type, true, BOT, H - ROOF_R, rows), endSkin(type, false, BOT, H - ROOF_R, rows)])!;
  domeDeform(g, type);
  g.computeVertexNormals();
  endGeos.set(type, g);
  return g;
}

/** Glass just inside every hole in the side and end textures (curved round the windscreen). */
function glassGeometry(type: BusType) {
  let g = glassGeos.get(type);
  if (g) return g;
  const { L, W, H } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const parts: THREE.BufferGeometry[] = [];
  const x = W / 2 - 0.02;
  for (const sx of [-1, 1]) {
    for (const [y0, y1] of lay.bands) parts.push(new THREE.PlaneGeometry(L - 2 * CORNER - 0.04, y1 - y0, 12, 4).rotateY((sx * Math.PI) / 2).translate(sx * x, (y0 + y1) / 2, 0));
  }
  for (const [d0, d1] of lay.doors) {
    const zc = L / 2 - (d0 + d1) / 2;
    parts.push(new THREE.PlaneGeometry(d1 - d0, lay.doorTop - 0.6).rotateY(Math.PI / 2).translate(x, (lay.doorTop + 0.6) / 2, zc));
  }
  const S = endArc(W);
  const rows = skinRows(H);
  for (const [y0, y1] of lay.screens) parts.push(endSkin(type, true, y0, y1, rows, 0.025, S / 2 - 1.13, S / 2 + 1.13).toNonIndexed());
  g = mergeGeometries(parts.map((p) => (p.deleteAttribute('uv'), p.deleteAttribute('normal'), p.index ? p.toNonIndexed() : p)))!;
  domeDeform(g, type);
  g.computeVertexNormals();
  glassGeos.set(type, g);
  return g;
}

/** Wheel-arch spans along z (tandem axles merged). */
function archSpans(type: BusType) {
  const { axles } = BUS_DIMS[type];
  const archHalf = WHEEL_R + 0.12;
  const spans: [number, number][] = [];
  for (const a of [...axles].sort((p, q) => q - p)) {
    const s: [number, number] = [a - archHalf, a + archHalf];
    const last = spans[spans.length - 1];
    if (last && s[1] >= last[0] - 0.05) last[0] = s[0];
    else spans.push(s);
  }
  return spans;
}

/**
 * Hollow body: skirt under the floor, wheel housings, radiused roof, deck slab, mirrors on
 * arms and wipers (paint material, vertex colours). The textured side / end skins are the walls.
 */
function bodyGeo(type: BusType) {
  let g = bodyGeos.get(type);
  if (g) return g;
  const { L, W, H } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const parts: THREE.BufferGeometry[] = [];
  const wellTop = WHEEL_R * 2 + 0.16;
  // skirt below the floor, between and outside the arches
  let zTop = L / 2;
  for (const [z0, z1] of archSpans(type)) {
    const zt = Math.min(zTop, L / 2 - 0.14);
    if (zt - z1 > 0.05) parts.push(box(W - 0.12, FLOOR - BOT, zt - z1, 0, (FLOOR + BOT) / 2, (zt + z1) / 2, LIME));
    // wheel housing: dark well inboard of the wheels, and a lid level with the arch tops
    parts.push(box(W - 0.75, wellTop - BOT, z1 - z0, 0, (wellTop + BOT) / 2, (z0 + z1) / 2, '#0e0e0e'));
    parts.push(box(W - 0.06, 0.05, z1 - z0, 0, wellTop, (z0 + z1) / 2, '#3a3d40'));
    zTop = z0;
  }
  if (zTop + L / 2 > 0.2) parts.push(box(W - 0.12, FLOOR - BOT, zTop + L / 2 - 0.14, 0, (FLOOR + BOT) / 2, (zTop - L / 2 + 0.14) / 2, LIME));
  // roof: the rounded-rectangle plan extruded with a round bevel, so the roof edge is radiused
  // all the way round and meets the rounded corners; the front edge then becomes the dome
  {
    // a few mm inside the skin, so the skin never shows through the roof's lower edge
    const hw = W / 2 - ROOF_R - 0.008, hl = L / 2 - ROOF_R - 0.008, r = CORNER - ROOF_R;
    const sh = new THREE.Shape();
    sh.moveTo(-hw + r, -hl);
    sh.lineTo(hw - r, -hl);
    sh.absarc(hw - r, -hl + r, r, -Math.PI / 2, 0, false);
    sh.lineTo(hw, hl - r);
    sh.absarc(hw - r, hl - r, r, 0, Math.PI / 2, false);
    sh.lineTo(-hw + r, hl);
    sh.absarc(-hw + r, hl - r, r, Math.PI / 2, Math.PI, false);
    sh.lineTo(-hw, -hl + r);
    sh.absarc(-hw + r, -hl + r, r, Math.PI, Math.PI * 1.5, false);
    let roof: THREE.BufferGeometry = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: ROOF_R, bevelSize: ROOF_R, bevelSegments: 6, curveSegments: 6 });
    roof.rotateX(-Math.PI / 2);
    roof.translate(0, H - ROOF_R - 0.05 + 0.002, 0);
    roof.deleteAttribute('normal');
    roof.deleteAttribute('uv');
    roof = mergeVertices(roof);
    // the windscreen bulge carries on into the roof's front edge
    const p = roof.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) > L / 2 - CORNER) {
        const xr = Math.min(1, Math.abs(p.getX(i)) / (W / 2 - CORNER));
        p.setZ(i, p.getZ(i) + BULGE * (1 - xr * xr) * Math.min(1, (p.getZ(i) - (L / 2 - CORNER)) / CORNER));
      }
    }
    domeDeform(roof, type);
    roof.computeVertexNormals();
    parts.push(prep(roof, LIME));
  }
  if (type === 'single') {
    // battery / aircon pods on the roof
    parts.push(prep(new RoundedBoxGeometry(W - 0.5, 0.26, 4.2, 2, 0.08).translate(0, H + 0.12, 2.6), LIME));
    parts.push(prep(new RoundedBoxGeometry(W - 0.6, 0.22, 3.0, 2, 0.08).translate(0, H + 0.1, -2.6), '#d9dcde'));
  } else {
    parts.push(prep(new RoundedBoxGeometry(W - 0.8, 0.14, 2.2, 2, 0.05).translate(0, H + 0.06, -3.2), LIME));
    // upper deck floor slab between the window bands
    parts.push(box(W - 0.06, lay.decks[1].floor - lay.decks[0].ceil, L - 0.5, 0, (lay.decks[1].floor + lay.decks[0].ceil) / 2, 0, '#55595d'));
  }
  // "rabbit ear" mirrors: arms curving forward from the front corners, heads hanging down
  const mY = type === 'single' ? H - 0.3 : 2.45;
  for (const sx of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * (W / 2 - 0.08), mY, L / 2 - 0.08),
      new THREE.Vector3(sx * (W / 2 + 0.12), mY + 0.02, L / 2 + 0.2),
      new THREE.Vector3(sx * (W / 2 + 0.2), mY - 0.12, L / 2 + 0.42),
      new THREE.Vector3(sx * (W / 2 + 0.2), mY - 0.3, L / 2 + 0.46),
    ]);
    parts.push(prep(new THREE.TubeGeometry(curve, 12, 0.022, 6), '#16181a'));
    parts.push(prep(new RoundedBoxGeometry(0.1, 0.5, 0.2, 2, 0.04).translate(sx * (W / 2 + 0.2), mY - 0.58, L / 2 + 0.46), '#16181a'));
    // mirror glass facing the driver
    parts.push(box(0.02, 0.44, 0.15, sx * (W / 2 + 0.2) - sx * 0.051, mY - 0.58, L / 2 + 0.46, '#9fb2c2'));
  }
  // wipers parked along the bottom of the lower windscreen
  const wy = LAYOUT[type].screens[0][0] + 0.06;
  for (const x0 of [-0.95, 0.05]) {
    parts.push(box(0.9, 0.02, 0.02, x0 + 0.45, wy, L / 2 + 0.065, '#0b0b0b'));
  }
  g = mergeGeometries(parts)!;
  bodyGeos.set(type, g);
  return g;
}

/** Seated figure (torso, head, thighs, shins) facing +z, hips at (x, y, z). */
function sitter(parts: THREE.BufferGeometry[], x: number, y: number, z: number, shirt: string, skin: string, hair: string, legs = '#2b3036') {
  parts.push(prep(new RoundedBoxGeometry(0.38, 0.52, 0.24, 2, 0.08).translate(x, y + 0.28, z - 0.04), shirt));
  parts.push(prep(new THREE.SphereGeometry(0.105, 10, 8).scale(0.9, 1.1, 1).translate(x, y + 0.67, z - 0.02), skin));
  parts.push(prep(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.92, 1.05, 1.02).translate(x, y + 0.69, z - 0.035), hair));
  parts.push(box(0.34, 0.13, 0.42, x, y + 0.04, z + 0.18, legs));
  parts.push(box(0.3, 0.42, 0.12, x, y - 0.2, z + 0.36, legs));
}

/** Standing figure holding a ceiling rail. */
function stander(parts: THREE.BufferGeometry[], x: number, y: number, z: number, shirt: string, skin: string, hair: string, legs = '#3a3f47') {
  parts.push(box(0.32, 0.82, 0.2, x, y + 0.41, z, legs));
  parts.push(prep(new RoundedBoxGeometry(0.4, 0.6, 0.24, 2, 0.08).translate(x, y + 1.12, z), shirt));
  parts.push(prep(new THREE.SphereGeometry(0.105, 10, 8).scale(0.9, 1.1, 1).translate(x, y + 1.55, z), skin));
  parts.push(prep(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(x, y + 1.57, z - 0.01), hair));
  parts.push(box(0.08, 0.5, 0.08, x + 0.17, y + 1.6, z, shirt));
}

const SHIRTS = ['#e9e6df', '#2f4f7a', '#b8423c', '#556b4a', '#d9c7a3', '#1d1f22', '#7a8ea6', '#c96f9a', '#f0d36a', '#4a4f57'];
const SKINS = ['#c99b7a', '#b98563', '#8d5a3e', '#d8ad8c', '#a8724f'];
const HAIR = ['#141110', '#1d1816', '#2a221e', '#8b8b8b', '#0f0d0c'];

/**
 * Cabin seen through the glass: floor, wall linings, ceiling with light strips, rows of seats,
 * yellow grab poles and rails, the driver's cockpit, and some passengers.
 */
function cabinGeo(type: BusType) {
  let g = cabinGeos.get(type);
  if (g) return g;
  const { L, W, H } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const parts: THREE.BufferGeometry[] = [];
  const iw = W - 0.08;
  const lining = '#c9ccca', ceilC = '#e4e6e3', floorC = '#4d5154', pole = '#e9b61c';
  const seatC = '#2e3f86', prio = '#a3262c', frame = '#9da3a8';
  const spans = archSpans(type);
  let pi = 0;
  const pick = <T,>(a: T[]) => a[pi++ % a.length];
  // inward-facing plane helpers
  const wallX = (sx: number, y0: number, y1: number, z0: number, z1: number) =>
    parts.push(prep(new THREE.PlaneGeometry(z1 - z0, y1 - y0).rotateY((-sx * Math.PI) / 2).translate(sx * (W / 2 - 0.035), (y0 + y1) / 2, (z0 + z1) / 2), lining));
  lay.decks.forEach((deck, di) => {
    const { floor, ceil } = deck;
    // floor and ceiling
    parts.push(prep(new THREE.PlaneGeometry(iw, L - 0.5).rotateX(-Math.PI / 2).translate(0, floor + 0.004, 0), floorC));
    parts.push(prep(new THREE.PlaneGeometry(iw, L - 0.5).rotateX(Math.PI / 2).translate(0, ceil - 0.004, 0), ceilC));
    for (const sx of [-1, 1]) {
      parts.push(box(0.12, 0.02, L - 1.2, sx * 0.62, ceil - 0.02, -0.3, '#fbfbf6'));
      // linings below and above the window band
      const band = lay.bands[di];
      wallX(sx, floor, band[0], -L / 2 + CORNER, L / 2 - CORNER);
      if (ceil > band[1]) wallX(sx, band[1], ceil, -L / 2 + CORNER, L / 2 - CORNER);
      // ceiling grab rails
      parts.push(prep(new THREE.CylinderGeometry(0.016, 0.016, L - 2.4, 6).rotateX(Math.PI / 2).translate(sx * 0.32, ceil - 0.2, -0.6), pole));
    }
    // rear inner wall
    parts.push(prep(new THREE.PlaneGeometry(iw, ceil - floor).translate(0, (floor + ceil) / 2, -L / 2 + 0.2), lining));
    // seat rows: pairs either side of the aisle, facing forward
    const zStart = di === 0 ? L / 2 - lay.doors[0][1] - 0.45 : L / 2 - 0.7;
    const zEnd = -L / 2 + 0.75;
    let row = 0;
    for (let z = zStart; z > zEnd; z -= 0.8, row++) {
      for (const sx of [-1, 1]) {
        // keep the exit door and the wheelchair bay opposite it clear
        if (di === 0) {
          const [d0, d1] = lay.doors[1];
          const zd0 = L / 2 - d1 - 0.3, zd1 = L / 2 - d0 + 0.2;
          if (z > zd0 && z < zd1) continue;
        }
        const over = di === 0 && spans.some(([a, b]) => z > a - 0.1 && z < b + 0.1);
        const fy = over ? floor + 0.42 : floor;
        const cx = sx * 0.66;
        const col = di === 0 && row < 2 ? prio : seatC;
        parts.push(box(0.86, 0.1, 0.44, cx, fy + 0.43, z, col));
        parts.push(prep(new THREE.BoxGeometry(0.86, 0.62, 0.07).rotateX(-0.12).translate(cx, fy + 0.78, z - 0.22), col));
        parts.push(box(0.86, 0.05, 0.05, cx, fy + 1.1, z - 0.25, frame));
        if (!over) parts.push(box(0.08, 0.38, 0.08, cx, fy + 0.19, z, frame));
        // vertical pole at the aisle end of every other row
        if (row % 2 === 0) parts.push(prep(new THREE.CylinderGeometry(0.018, 0.018, ceil - floor, 6).translate(sx * 0.2, (floor + ceil) / 2, z - 0.27), pole));
        // passengers in some seats (deterministic)
        if ((row * 7 + (sx > 0 ? 3 : 0) + di * 5) % 5 === 0) sitter(parts, cx + sx * 0.18, fy + 0.48, z + 0.02, pick(SHIRTS), pick(SKINS), pick(HAIR));
      }
    }
  });
  const f = lay.decks[0].floor;
  // standing passengers by the exit door
  {
    const [d0, d1] = lay.doors[1];
    const zc = L / 2 - (d0 + d1) / 2;
    stander(parts, 0.05, f, zc + 0.3, '#2f4f7a', SKINS[0], HAIR[0]);
    stander(parts, -0.35, f, zc - 0.4, '#e9e6df', SKINS[2], HAIR[1]);
  }
  // cockpit: dashboard across the front, binnacle, fare reader by the front door, cab screen
  const zf = L / 2;
  const dashTop = lay.screens[0][0] - 0.04;
  parts.push(box(W - 0.3, dashTop - f, 0.42, 0, (dashTop + f) / 2, zf - 0.26, '#17191b'));
  parts.push(box(0.7, 0.16, 0.36, -0.55, dashTop + 0.05, zf - 0.42, '#202326'));
  parts.push(box(0.2, 0.3, 0.12, 0.25, f + 0.95, zf - 0.95, '#2a2e33'));
  parts.push(box(0.16, 0.12, 0.02, 0.25, f + 1.12, zf - 0.88, '#4fa3d8'));
  parts.push(box(0.04, 0.85, 0.7, -0.15, f + 0.43, zf - 1.4, '#6a7077'));
  // steering wheel on its column, driver's seat
  parts.push(prep(new THREE.TorusGeometry(0.23, 0.022, 6, 20).rotateX(-1.05).translate(-0.5, f + 0.92, zf - 0.72), '#111214'));
  parts.push(prep(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 6).rotateX(-1.05 + Math.PI / 2).translate(-0.5, f + 0.78, zf - 0.55), '#111214'));
  parts.push(box(0.5, 0.1, 0.5, -0.5, f + 0.48, zf - 1.3, '#1f2226'));
  parts.push(prep(new THREE.BoxGeometry(0.5, 0.75, 0.1).rotateX(-0.15).translate(-0.5, f + 0.9, zf - 1.55), '#1f2226'));
  parts.push(box(0.12, 0.45, 0.12, -0.5, f + 0.22, zf - 1.3, '#3a3d40'));
  if (type === 'double') {
    // front upper-deck seats look straight out of the top windscreen
    const uf = lay.decks[1].floor;
    sitter(parts, 0.55, uf + 0.48, zf - 0.68, '#c96f9a', SKINS[3], HAIR[2]);
    sitter(parts, -0.78, uf + 0.48, zf - 0.68, '#556b4a', SKINS[1], HAIR[0]);
    parts.push(box(W - 0.4, 0.5, 0.12, 0, uf + 0.25, zf - 0.12, '#17191b'));
    parts.push(prep(new THREE.CylinderGeometry(0.02, 0.02, W - 0.2, 6).rotateZ(Math.PI / 2).translate(0, uf + 0.95, zf - 0.2), pole));
  }
  g = mergeGeometries(parts)!;
  domeDeform(g, type);
  cabinGeos.set(type, g);
  return g;
}

/** The bus captain, seated; hidden while a jacking driver model sits in the seat. */
function getCaptain() {
  if (captainGeo) return captainGeo;
  const parts: THREE.BufferGeometry[] = [];
  sitter(parts, 0, 0, 0, '#dfe6ee', '#b98563', '#141110', '#2a3446');
  // arms reaching to the wheel
  for (const sx of [-1, 1]) parts.push(prep(new THREE.BoxGeometry(0.08, 0.08, 0.5).rotateX(0.5).translate(sx * 0.2, 0.42, 0.22), '#dfe6ee'));
  captainGeo = mergeGeometries(parts)!;
  return captainGeo;
}

/** Bus wheel: tyre with a rounded sidewall, steel rim with vent holes, hub and ten nuts (+x face). */
function getWheel() {
  if (wheelGeo) return wheelGeo;
  const prof: [number, number][] = [[0.33, -0.15], [0.42, -0.155], [0.475, -0.14], [0.497, -0.09], [0.5, 0], [0.497, 0.09], [0.475, 0.14], [0.42, 0.155], [0.34, 0.152]];
  const tyre = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 24).rotateZ(-Math.PI / 2);
  const parts = [
    prep(tyre, '#151515'),
    prep(new THREE.TorusGeometry(0.335, 0.018, 6, 24).rotateY(Math.PI / 2).translate(0.14, 0, 0), '#c8cdd2'),
    prep(new THREE.CylinderGeometry(0.33, 0.33, 0.02, 24).rotateZ(Math.PI / 2).translate(0.1, 0, 0), '#b9bfc5'),
    prep(new THREE.CylinderGeometry(0.15, 0.18, 0.08, 14).rotateZ(Math.PI / 2).translate(0.14, 0, 0), '#9aa1a8'),
    prep(new THREE.CylinderGeometry(0.06, 0.07, 0.06, 10).rotateZ(Math.PI / 2).translate(0.2, 0, 0), '#3a3f45'),
    prep(new THREE.CylinderGeometry(0.3, 0.3, 0.29, 18).rotateZ(Math.PI / 2), '#202224'),
  ];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push(prep(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 6).rotateZ(Math.PI / 2).translate(0.18, Math.cos(a) * 0.12, Math.sin(a) * 0.12), '#5a6067'));
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    parts.push(prep(new THREE.CircleGeometry(0.035, 10).rotateY(Math.PI / 2).translate(0.112, Math.cos(a) * 0.245, Math.sin(a) * 0.245), '#0b0b0c'));
  }
  wheelGeo = mergeGeometries(parts)!;
  return wheelGeo;
}

export interface BusParts {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  type: BusType;
  halfLen: number;
  halfWid: number;
}

export function buildSgBus(type: BusType, route: BusRoute, plate: string): BusParts {
  const { L, W, axles } = BUS_DIMS[type];
  paintMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.1 });
  cabinMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 });
  wheelMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
  glassMat ??= new THREE.MeshPhysicalMaterial({ color: '#2a3842', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 1.2 });
  const group = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  add(bodyGeo(type), paintMat, true);
  add(sideGeometry(type), sideMaterial(type), true);
  add(endGeometry(type), endMaterial(type, route, plate));
  add(cabinGeo(type), cabinMat);
  const captain = add(getCaptain(), cabinMat);
  captain.position.set(-W / 2 + 0.75, FLOOR + 0.48, L / 2 - 1.28);
  const glass = add(glassGeometry(type), glassMat);
  glass.renderOrder = 1;
  glass.receiveShadow = false;
  // When the game seats its own driver model in the bus, the built-in captain steps aside.
  const humans = new Set<THREE.Object3D>();
  const isHuman = (o: THREE.Object3D) => {
    let skinned = false;
    o.traverse((c) => {
      if ((c as THREE.SkinnedMesh).isSkinnedMesh) skinned = true;
    });
    return skinned;
  };
  group.addEventListener('childadded', (e: { child: THREE.Object3D }) => {
    if (e.child !== captain && isHuman(e.child)) humans.add(e.child);
    captain.visible = humans.size === 0;
  });
  group.addEventListener('childremoved', (e: { child: THREE.Object3D }) => {
    humans.delete(e.child);
    captain.visible = humans.size === 0;
  });

  const wheels: THREE.Object3D[] = [];
  const wg = getWheel();
  for (const z of axles) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wg, wheelMat);
      w.castShadow = true;
      w.position.set(sx * (W / 2 - 0.2), WHEEL_R, z);
      w.scale.x = sx; // detailed face outward on both sides
      w.rotation.order = 'YXZ';
      w.userData.front = z === axles[0];
      group.add(w);
      wheels.push(w);
    }
  }
  group.userData.isBus = true;
  group.userData.halfLen = L / 2;
  group.userData.halfWid = W / 2;
  // Right-hand drive: the driver's (front) door is on the right, local -x, just behind the screen.
  group.userData.driverDoor = new THREE.Vector3(-W / 2 - 0.6, 0, L / 2 - 1.0);
  return { group, wheels, type, halfLen: L / 2, halfWid: W / 2 };
}

/**
 * Bus stops along a lane: distance along the polyline of each stop that sits within
 * `maxLateral` metres of it (the stop shelters stand behind the kerb).
 */
export function stopsAlongLane(points: [number, number][], cum: number[], stops: { x: number; z: number; code: string }[], maxLateral = 13) {
  const out: { dist: number; code: string }[] = [];
  for (const s of stops) {
    let best = { d: Infinity, along: 0 };
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, z0] = points[i];
      const [x1, z1] = points[i + 1];
      const ex = x1 - x0, ez = z1 - z0;
      const L2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((s.x - x0) * ex + (s.z - z0) * ez) / L2));
      const d = Math.hypot(s.x - (x0 + ex * t), s.z - (z0 + ez * t));
      if (d < best.d) best = { d, along: cum[i] + Math.sqrt(L2) * t };
    }
    if (best.d < maxLateral) out.push({ dist: best.along, code: s.code });
  }
  return out.sort((a, b) => a.dist - b.dist);
}
