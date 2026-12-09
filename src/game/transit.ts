// SG Bus "lush green" public buses, built procedurally: the Yutong E12 / BYD single-deck electrics
// and a three-axle double-decker (MAN A95 / Volvo B9TL style). Lime body, black front mask with an
// orange LED destination board, silver waist stripe, dark glazing, SG♥BUS sides, "SG____" plates.
// Tinted see-through glass shows the walk-in cabin (bus/busInterior.ts); the kerb doors open (busDoors).
// The exterior detail (lamp units, bumpers, gaskets, roof gear, running gear) is geometry from bus/busExterior.ts.
// Three levels of detail (buildSgBus .setLod): near with the cabin, mid with the large shapes, far a few hundred triangles.
// Geometry and side textures are shared per type, end textures per route.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { BUS_DIMS, LAYOUT, LIME, WHEEL_R, BOT, FLOOR, CAB_FLOOR, CORNER, ROOF_R, BULGE, domeDeform, archSpans, busPlan, type BusType } from './bus/busSpec';
import { addBusDoors, addBusInterior, type BusDoors, type BusScreens } from './bus/busInterior';
import { busEndLayout, busExteriorGeometry, busWheelGeometry } from './bus/busExterior';
import { PAL, paletteMaterial, part } from './carModels';
export { BUS_DIMS, type BusType };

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

let paintMat: THREE.Material | null = null;
let glassMat: THREE.Material | null = null;
const sideMats = new Map<BusType, THREE.Material>();
const bodyGeos = new Map<BusType, THREE.BufferGeometry>();
const cabinGeos = new Map<BusType, THREE.BufferGeometry>();
const glassGeos = new Map<BusType, THREE.BufferGeometry>();
const sideGeos = new Map<BusType, THREE.BufferGeometry>();
const endGeos = new Map<BusType, THREE.BufferGeometry>();
const endMats = new Map<string, THREE.Material>();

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
    // doors: a black surround, and the doorway itself open (the glazed leaves are their own meshes)
    for (const [d0, d1] of doors) {
      const [x0, ww] = span(d0, d1);
      ctx.fillStyle = '#121416';
      ctx.fillRect(x0 - 8, Y(lay.doorTop + 0.08), ww + 16, Y(BOT + 0.04) - Y(lay.doorTop + 0.08));
      hole(ctx, x0, Y(lay.doorTop), ww, Y(BOT + 0.06) - Y(lay.doorTop), 0.03 * PX);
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
    // road film: a faint grey-brown veil low on the skirt, heavier behind each wheel
    {
      const film = ctx.createLinearGradient(0, Y(1.0), 0, Y(BOT));
      film.addColorStop(0, 'rgba(70,64,52,0)');
      film.addColorStop(1, 'rgba(70,64,52,0.16)');
      ctx.fillStyle = film;
      ctx.fillRect(0, Y(1.0), w, Y(BOT) - Y(1.0));
      for (const a of axles) {
        const zr = L / 2 - a + WHEEL_R + 0.1;
        const [sx0, sw] = span(zr, zr + 1.1);
        const g2 = ctx.createLinearGradient(kerb ? sx0 : sx0 + sw, 0, kerb ? sx0 + sw : sx0, 0);
        g2.addColorStop(0, 'rgba(60,55,46,0.2)');
        g2.addColorStop(1, 'rgba(60,55,46,0)');
        ctx.fillStyle = g2;
        ctx.fillRect(sx0, Y(0.95), sw, Y(BOT) - Y(0.95));
      }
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
  m = new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: 0.36, metalness: 0.05, alphaTest: 0.5, clearcoat: 1, clearcoatRoughness: 0.07 });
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
  const EL = busEndLayout(type);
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
    // the lamps themselves are geometry set back in this opening (bus/busExterior.ts)
    hole(ctx, x0 + 0.012 * PX, Y(EL.pod.y1) + 0.012 * PX, 0.56 * PX - 0.024 * PX, (EL.pod.y1 - EL.pod.y0) * PX - 0.024 * PX, 0.07 * PX);
  }
  // the destination board sits behind an opening in the mask
  hole(ctx, (EL.led.c0 + w / PX / 2) * PX, Y(EL.led.y1), (EL.led.c1 - EL.led.c0) * PX, (EL.led.y1 - EL.led.y0) * PX, 0.02 * PX);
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
  hole(ctx, R + w / 2 + EL.rearNo.c0 * PX, Y(EL.rearNo.y1), (EL.rearNo.c1 - EL.rearNo.c0) * PX, (EL.rearNo.y1 - EL.rearNo.y0) * PX, 0.015 * PX);
  drawLogo(ctx, R + w / 2 - 0.55 * PX, Y(1.5), 0.24 * PX, true);
  for (const sx of [0, 1]) {
    const x0 = R + (sx ? w - 0.2 * PX : 0.04 * PX);
    ctx.fillStyle = '#a3121c';
    ctx.beginPath();
    ctx.roundRect(x0, Y(1.25), 0.16 * PX, 0.62 * PX, 0.04 * PX);
    ctx.fill();
    // black lamp panel with the round lamps set back in its opening
    ctx.fillStyle = '#0d0e10';
    ctx.beginPath();
    ctx.roundRect(x0 - 0.012 * PX, Y(1.25) - 0.012 * PX, 0.184 * PX, 0.644 * PX, 0.05 * PX);
    ctx.fill();
    hole(ctx, x0 + 0.008 * PX, Y(1.25) + 0.008 * PX, 0.144 * PX, 0.604 * PX, 0.045 * PX);
  }
  drawPlate(ctx, R + w / 2, Y(0.62), PX, plate);
  drawWheelchair(ctx, R + w / 2 + 0.4 * PX, Y(0.72), 0.16 * PX);
  ctx.fillStyle = '#1d2023';
  ctx.fillRect(R, Y(0.46), w, 0.13 * PX);
  m = new THREE.MeshPhysicalMaterial({ map: tex(c), emissiveMap: tex(glow.c), emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.36, metalness: 0.05, alphaTest: 0.5, clearcoat: 1, clearcoatRoughness: 0.07 });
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

/**
 * One end of the body skin (front or rear), from the side tangent round the corner, across the
 * (slightly bulged, at the front) face and round the other corner. u runs along the arc, v up.
 * `s0`/`s1` crop it along the arc (m); `inset` pulls it inwards (for the glass behind holes).
 */
function endSkin(type: BusType, front: boolean, y0: number, y1: number, rows: number[] | null, inset = 0, s0 = 0, s1 = Infinity, cornerSeg = 10, faceSeg = 16) {
  const { L, W, H } = BUS_DIMS[type];
  const R = CORNER, hx = W / 2 - R;
  const S = endArc(W);
  const pts: { x: number; z: number; nx: number; nz: number; s: number }[] = [];
  const corner = (cx: number, th0: number, th1: number, sBase: number) => {
    for (let i = 0; i <= cornerSeg; i++) {
      const th = th0 + ((th1 - th0) * i) / cornerSeg;
      pts.push({ x: cx + R * Math.cos(th), z: L / 2 - R + R * Math.sin(th), nx: Math.cos(th), nz: Math.sin(th), s: sBase + (R * Math.abs(th - th0)) });
    }
  };
  corner(-hx, Math.PI, Math.PI / 2, 0);
  const sFace = (Math.PI / 2) * R;
  for (let i = 1; i < faceSeg; i++) {
    const x = -hx + (2 * hx * i) / faceSeg;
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
  const S = endArc(W);
  const rows = skinRows(H);
  for (const [y0, y1] of lay.screens) parts.push(endSkin(type, true, y0, y1, rows, 0.025, S / 2 - 1.13, S / 2 + 1.13).toNonIndexed());
  g = mergeGeometries(parts.map((p) => (p.deleteAttribute('uv'), p.deleteAttribute('normal'), p.index ? p.toNonIndexed() : p)))!;
  domeDeform(g, type);
  g.computeVertexNormals();
  glassGeos.set(type, g);
  return g;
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
    // wheel housings: a dark well inboard of each wheel, outboard of the gangway (the cabin's arch
    // casings line them inside); the floor carries on between them
    for (const sx of [-1, 1]) {
      const xi = 0.4, xo = W / 2 - 0.36;
      parts.push(box(xo - xi, wellTop - BOT, z1 - z0, sx * (xi + xo) / 2, (wellTop + BOT) / 2, (z0 + z1) / 2, '#0e0e0e'));
      parts.push(box(W / 2 - 0.03 - xi, 0.05, z1 - z0, sx * (xi + W / 2 - 0.03) / 2, wellTop, (z0 + z1) / 2, '#3a3d40'));
    }
    parts.push(box(0.8, FLOOR - BOT, z1 - z0, 0, (FLOOR + BOT) / 2, (z0 + z1) / 2, '#0e0e0e'));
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
    {
      // flatten the bevel's underside: the round edge stays outside (the skin hides the rest), and the
      // upper saloon gets its headroom under a flat inner roof
      const rp = roof.getAttribute('position') as THREE.BufferAttribute;
      const yMid = H - ROOF_R - 0.05 + 0.002;
      for (let i = 0; i < rp.count; i++) if (rp.getY(i) < yMid) rp.setY(i, yMid - (yMid - rp.getY(i)) * 0.08);
    }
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
  if (type === 'double') {
    // upper deck floor slab between the window bands, with the stairwell left open
    const st = busPlan(type).stairs!;
    // a little inside both cabin surfaces (the lower ceiling, the upper floor), so neither z-fights with it
    const th = lay.decks[1].floor - lay.decks[0].ceil - 0.03, yc = (lay.decks[1].floor + lay.decks[0].ceil) / 2;
    const zA = -L / 2 + 0.25, zB = L / 2 - 0.25, hz0 = st.zTop - 0.05, hz1 = st.zBottom + 0.05;
    parts.push(box(W - 0.06, th, hz0 - zA, 0, yc, (zA + hz0) / 2, '#55595d'));
    parts.push(box(W - 0.06, th, zB - hz1, 0, yc, (zB + hz1) / 2, '#55595d'));
    const xw = W / 2 - 0.03 - (st.x1 + 0.04);
    parts.push(box(xw, th, hz1 - hz0, st.x1 + 0.04 + xw / 2, yc, (hz0 + hz1) / 2, '#55595d'));
    parts.push(box(0.12, th, hz1 - hz0, -W / 2 + 0.09, yc, (hz0 + hz1) / 2, '#55595d'));
  }
  g = mergeGeometries(parts)!;
  bodyGeos.set(type, g);
  return g;
}

/** Amber dot-matrix board: the text is drawn small, then every lit cell becomes one round LED. */
function matrixTexture(cols: number, rows: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const src = canvas(cols, rows);
  src.ctx.fillStyle = '#fff';
  draw(src.ctx);
  const d = src.ctx.getImageData(0, 0, cols, rows).data;
  const px = 4;
  const { c, ctx } = canvas(cols * px, rows * px);
  ctx.fillStyle = '#050403';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const on = d[(y * cols + x) * 4 + 3] > 96;
      ctx.fillStyle = on ? '#ff9a1f' : '#1f1408';
      ctx.beginPath();
      ctx.arc(x * px + px / 2, y * px + px / 2, on ? 1.75 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const t = tex(c);
  t.anisotropy = 8;
  return t;
}

const ledMats = new Map<string, { front: THREE.Material; rear: THREE.Material }>();
/** The destination boards for a route: front (destination and via, service number at the right) and the rear number. */
function ledMaterials(type: BusType, r: BusRoute) {
  const key = `${type}-${r.no}`;
  let m = ledMats.get(key);
  if (m) return m;
  const E = busEndLayout(type);
  const rows = 40, cols = Math.round((rows * (E.led.c1 - E.led.c0 - 0.03)) / (E.led.y1 - E.led.y0 - 0.03));
  const front = matrixTexture(cols, rows, (ctx) => {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.font = `700 ${Math.round(rows * 0.86)}px 'Arial Narrow', 'Arial', sans-serif`;
    ctx.fillText(r.no, cols - 3, rows * 0.54);
    const nw = ctx.measureText(r.no).width;
    ctx.textAlign = 'center';
    const cx = (cols - nw - 8) / 2, tw = cols - nw - 14;
    ctx.font = `700 ${Math.round(rows * 0.46)}px 'Arial Narrow', 'Arial', sans-serif`;
    ctx.fillText(r.dest, cx, rows * 0.3, tw);
    ctx.font = `700 ${Math.round(rows * 0.36)}px 'Arial Narrow', 'Arial', sans-serif`;
    ctx.fillText(r.via, cx, rows * 0.77, tw);
  });
  const rr = 24, rc = Math.round((rr * (E.rearNo.c1 - E.rearNo.c0 - 0.02)) / (E.rearNo.y1 - E.rearNo.y0 - 0.024));
  const rear = matrixTexture(rc, rr, (ctx) => {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(rr * 0.95)}px 'Arial Narrow', 'Arial', sans-serif`;
    ctx.fillText(r.no, rc / 2, rr * 0.54);
  });
  m = { front: new THREE.MeshBasicMaterial({ map: front }), rear: new THREE.MeshBasicMaterial({ map: rear }) };
  ledMats.set(key, m);
  return m;
}

/** Glass for a level: the panes behind the skin's openings, plus the lamp covers and board glass. */
const glassAll = new Map<string, THREE.BufferGeometry>();
function glassWith(type: BusType, lod: 0 | 1) {
  const key = `${type}-${lod}`;
  let g = glassAll.get(key);
  if (!g) glassAll.set(key, (g = mergeGeometries([glassGeometry(type), busExteriorGeometry(type, lod).glass])!));
  return g;
}

/** Mid level: where the cabin is not drawn, dark seat-back blocks and the lower floor keep the bus from looking hollow. */
const midCabins = new Map<BusType, THREE.BufferGeometry>();
function midCabin(type: BusType) {
  let g = midCabins.get(type);
  if (g) return g;
  const plan = busPlan(type);
  const { L, W } = BUS_DIMS[type];
  const parts: THREE.BufferGeometry[] = [];
  for (const b of plan.benches) parts.push(part(new THREE.BoxGeometry(b.w, 0.62, 0.1).translate(b.cx, b.fy + 0.75, b.z - 0.24), '#5d6b78', PAL.fabric));
  parts.push(part(new THREE.PlaneGeometry(W - 0.1, L - 0.6).rotateX(-Math.PI / 2).translate(0, FLOOR + 0.01, 0), '#4c4f52', PAL.fabric));
  parts.push(part(new THREE.BoxGeometry(0.5, 1.2, 0.5).translate(plan.driverSeat.x, plan.driverSeat.y + 0.2, plan.driverSeat.z - 0.1), '#22262b', PAL.fabric));
  g = mergeGeometries(parts)!;
  midCabins.set(type, g);
  return g;
}

/**
 * Far level: the whole bus as two small textured meshes (the liveried sides and ends on a coarse hull) and
 * one plain mesh (roof and wheels), a few hundred triangles.
 */
const farGeos = new Map<BusType, { side: THREE.BufferGeometry; end: THREE.BufferGeometry; rest: THREE.BufferGeometry }>();
function farGeometry(type: BusType) {
  let f = farGeos.get(type);
  if (f) return f;
  const { L, W, H, axles } = BUS_DIMS[type];
  const top = H - 0.02;
  const mk = (kerb: boolean) => {
    const p = new THREE.PlaneGeometry(L - 2 * CORNER, top - BOT, 1, 1);
    const uv = p.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const u = (CORNER + uv.getX(i) * (L - 2 * CORNER)) / L;
      const v = (uv.getY(i) * (top - BOT)) / (H - BOT);
      uv.setXY(i, u, kerb ? 0.5 + v * 0.5 : v * 0.5);
    }
    return p.rotateY(kerb ? Math.PI / 2 : -Math.PI / 2).translate(kerb ? W / 2 : -W / 2, (BOT + top) / 2, 0);
  };
  const side = mergeGeometries([mk(true), mk(false)])!;
  const end = mergeGeometries([endSkin(type, true, BOT, top, null, 0, 0, Infinity, 3, 3), endSkin(type, false, BOT, top, null, 0, 0, Infinity, 3, 3)])!;
  end.computeVertexNormals();
  const rest: THREE.BufferGeometry[] = [part(new THREE.PlaneGeometry(W - 0.06, L - 0.06).rotateX(-Math.PI / 2).translate(0, top, 0), LIME, PAL.gloss), part(new THREE.PlaneGeometry(W - 0.06, L - 0.06).rotateX(Math.PI / 2).translate(0, BOT, 0), '#0c0c0c', PAL.rubber)];
  for (const z of axles) for (const sx of [-1, 1]) rest.push(busWheelGeometry(false, 2).clone().scale(sx, 1, 1).translate(sx * (W / 2 - 0.2), WHEEL_R, z));
  f = { side, end, rest: mergeGeometries(rest.map((q) => (q.index ? q.toNonIndexed() : q)))! };
  farGeos.set(type, f);
  return f;
}

export interface BusParts {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  type: BusType;
  halfLen: number;
  halfWid: number;
  /** Kerb-side door leaves (0 = front, 1 = exit) and the cabin's next-stop screen. */
  doors: BusDoors;
  screens: BusScreens;
  /** 0 = near (cabin and every detail), 1 = mid (large shapes, no cabin), 2 = far (coarse hull). */
  setLod(level: 0 | 1 | 2): void;
}

let glowMat: THREE.Material | null = null;

export function buildSgBus(type: BusType, route: BusRoute, plate: string): BusParts {
  const { L, W, axles } = BUS_DIMS[type];
  // lacquered paint: a clear coat over the solid colour
  paintMat ??= new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.07 });
  glassMat ??= new THREE.MeshPhysicalMaterial({ color: '#2a3842', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 1.2 });
  glowMat ??= new THREE.MeshBasicMaterial({ vertexColors: true });
  const group = new THREE.Group();
  const lods: THREE.Object3D[][] = [[], [], []];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast: boolean, levels: number[], name?: string) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    if (name) m.name = name;
    group.add(m);
    for (const l of levels) lods[l].push(m);
    return m;
  };
  const sideM = sideMaterial(type), endM = endMaterial(type, route, plate), led = ledMaterials(type, route), pal = paletteMaterial();
  // hull: paint, liveried skins (near and mid)
  add(bodyGeo(type), paintMat, true, [0, 1], 'busBody');
  add(sideGeometry(type), sideM, true, [0, 1], 'busSides');
  add(endGeometry(type), endM, false, [0, 1], 'busEnds');
  // exterior detail per level, the lit elements and the destination boards
  const ex0 = busExteriorGeometry(type, 0), ex1 = busExteriorGeometry(type, 1);
  add(ex0.detail, pal, false, [0], 'busDetail');
  add(ex1.detail, pal, false, [1], 'busDetailMid');
  add(ex0.glow, glowMat, false, [0, 1], 'busLampGlow').userData.zbLamp = true;
  add(ex0.ledFront, led.front, false, [0, 1], 'busDestination').receiveShadow = false;
  add(ex0.ledRear, led.rear, false, [0, 1], 'busDestinationRear').receiveShadow = false;
  add(midCabin(type), pal, false, [1], 'busCabinMid');
  // far: the coarse hull also casts the far shadow
  const far = farGeometry(type);
  add(far.side, sideM, true, [2], 'busFarSides');
  add(far.end, endM, false, [2], 'busFarEnds');
  add(far.rest, pal, true, [2], 'busFarRest');
  const screens = addBusInterior(group, type, route);
  const inner = group.getObjectByName('busInterior')!;
  lods[0].push(inner);
  const before = new Set(group.children);
  const doors = addBusDoors(group, type);
  // the door leaves go with the near and mid levels (the far hull's artwork has the doorways)
  for (const o of group.children) if (!before.has(o)) lods[0].push(o), lods[1].push(o);
  // The captain is a Rocketbox avatar seated by bus/busRide.ts (crews in the nearer buses).
  const glass0 = add(glassWith(type, 0), glassMat, false, [0], 'busGlass');
  const glass1 = add(glassWith(type, 1), glassMat, false, [1], 'busGlassMid');
  for (const g of [glass0, glass1]) {
    g.renderOrder = 1;
    g.receiveShadow = false;
  }

  // Wheels: one node per wheel (steer about y, spin about x); each carries its near and mid meshes.
  const wheels: THREE.Object3D[] = [];
  axles.forEach((z, ai) => {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(busWheelGeometry(ai > 0, 0), pal);
      w.castShadow = true;
      w.position.set(sx * (W / 2 - 0.2), WHEEL_R, z);
      w.scale.x = sx; // detailed face outward on both sides
      w.rotation.order = 'YXZ';
      w.userData.front = z === axles[0];
      group.add(w);
      wheels.push(w);
    }
  });
  let level = -1;
  const setLod = (l: 0 | 1 | 2) => {
    if (l === level) return;
    level = l;
    const on = new Set(lods[l]);
    for (const list of lods) for (const o of list) o.visible = on.has(o);
    for (const w of wheels) {
      // near and mid swap the wheel's geometry; far hides it (the far hull carries the wheels)
      const mesh = w as THREE.Mesh;
      mesh.visible = l < 2;
      mesh.geometry = busWheelGeometry(w.position.z !== axles[0], l === 0 ? 0 : 1);
    }
  };
  setLod(0);
  group.userData.isBus = true;
  group.userData.halfLen = L / 2;
  group.userData.halfWid = W / 2;
  // Right-hand drive: the driver's (front) door is on the right, local -x, just behind the screen.
  group.userData.driverDoor = new THREE.Vector3(-W / 2 - 0.6, 0, L / 2 - 1.0);
  group.userData.zbBus = { type, doors, screens, setLod };
  return { group, wheels, type, halfLen: L / 2, halfWid: W / 2, doors, screens, setLod };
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
