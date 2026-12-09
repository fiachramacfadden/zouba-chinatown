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

import { BUS_DIMS, LAYOUT, LIME, WHEEL_R, BOT, FLOOR, ROOF_R, TWIN_AXLE, PLAN, domeDeform, archSpans, busPlan, endCurve, endPoint, sideSpan, windowPanes, rakeAt, skinRows, sideStations, E500_GRILLES, CITARO_VENTS, type BusType } from './bus/busSpec';
import { addBusDoors, addBusInterior, type BusDoors, type BusScreens } from './bus/busInterior';
import { bladeInset, busEndLayout, busExteriorGeometry, busWheelGeometry, e500LineY } from './bus/busExterior';
import { e500Dark, e500Stripes } from './bus/e500Livery';
import { e500FrontGlazed, e500GlassSheets } from './bus/e500Exterior';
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
const glassGeos = new Map<string, THREE.BufferGeometry>();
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
  m = type === 'double' ? e500SideMaterial() : citaroSideMaterial();
  sideMats.set(type, m);
  return m;
}

/** Front (left half) and rear (right half) of one bus, per route and registration. */
function endMaterial(type: BusType, r: BusRoute, plate: string) {
  const key = `${type}-${r.no}-${plate}`;
  let m = endMats.get(key);
  if (m) return m;
  m = type === 'double' ? e500EndMaterial(r, plate) : citaroEndMaterial(r, plate);
  endMats.set(key, m);
  return m;
}

// ---------------------------------------------------------------- Citaro artwork
/** Sill of the Citaro's glazing on the offside: level along the saloon, dipping to the cab window's lower edge toward the front. */
function citaroSill(zFromFront: number) {
  const s0 = LAYOUT.single.bands[0][0] - 0.03;
  const k = Math.min(1, Math.max(0, (2.25 - zFromFront) / 1.75));
  return s0 - 0.2 * k * k * (3 - 2 * k);
}

/**
 * Citaro sides, laid out from photographs: one black glazing band from the screen pillar to the rear
 * corner with a light stripe under it (on the offside the band's lower edge dips to the cab window), the
 * doors, the mark low on the side between the axles, the vent behind the rear wheel.
 */
function citaroSideMaterial() {
  const type: BusType = 'single';
  const { L, H, axles } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const PX = 210;
  const w = Math.round(L * PX), hh = Math.round((H - BOT) * PX);
  const { c, ctx } = canvas(w, hh * 2);
  const [b0, b1] = lay.bands[0];
  const top = H - ROOF_R[type] - 0.03;
  for (const kerb of [true, false]) {
    ctx.save();
    if (!kerb) ctx.translate(0, hh);
    ctx.beginPath();
    ctx.rect(0, 0, w, hh);
    ctx.clip();
    const X = (zFromFront: number) => (kerb ? zFromFront : L - zFromFront) * PX;
    const Y = (y: number) => (H - y) * PX;
    const sill = (z: number) => (kerb ? b0 - 0.03 : citaroSill(z));
    ctx.fillStyle = LIME;
    ctx.fillRect(0, 0, w, hh);
    // the band
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(X(-0.2), Y(top));
    ctx.lineTo(X(L - 0.32), Y(top));
    ctx.quadraticCurveTo(X(L - 0.2), Y(top), X(L - 0.2), Y(top - 0.12));
    ctx.lineTo(X(L - 0.2), Y(b0 + 0.09));
    ctx.quadraticCurveTo(X(L - 0.2), Y(b0 - 0.03), X(L - 0.32), Y(b0 - 0.03));
    for (let z = L - 0.4; z >= -0.2; z -= 0.05) ctx.lineTo(X(z), Y(sill(z)));
    ctx.closePath();
    ctx.fill();
    // light stripe under it
    {
      const pts: [number, number][] = [];
      for (let z = L - 0.3; z >= -0.2; z -= 0.05) pts.push([z, sill(z) - 0.024]);
      if (kerb) {
        let seg: [number, number][] = [];
        for (const pt of pts) {
          const inDoor = lay.doors.some(([d0, d1]) => pt[0] > d0 - 0.07 && pt[0] < d1 + 0.07);
          if (inDoor) {
            if (seg.length > 1) line(ctx, seg, X, Y, 0.045 * PX, STRIPE);
            seg = [];
          } else seg.push(pt);
        }
        if (seg.length > 1) line(ctx, seg, X, Y, 0.045 * PX, STRIPE);
      } else line(ctx, pts, X, Y, 0.045 * PX, STRIPE);
    }
    // panes
    for (const p of windowPanes(type, kerb)) {
      const cab = !kerb && p.f0 < 1;
      cut(ctx, () => {
        ctx.beginPath();
        if (cab) {
          // the cab window follows the dip
          ctx.moveTo(X(p.f0 + 0.04), Y(b1 - 0.03));
          ctx.lineTo(X(p.f1 - 0.04), Y(b1 - 0.03));
          for (let z = p.f1 - 0.04; z >= p.f0 + 0.04; z -= 0.05) ctx.lineTo(X(z), Y(citaroSill(z) + 0.07));
          ctx.closePath();
        } else ctx.roundRect(Math.min(X(p.f0), X(p.f1)), Y(b1 - 0.03), Math.abs(X(p.f1) - X(p.f0)), Y(b0 + 0.04) - Y(b1 - 0.03), 0.045 * PX);
      });
    }
    if (kerb) {
      for (const [d0, d1] of lay.doors) {
        ctx.fillStyle = '#0c0d0f';
        ctx.fillRect(X(d0 - 0.05), Y(top), (d1 - d0 + 0.1) * PX, Y(BOT + 0.02) - Y(top));
        hole(ctx, X(d0), Y(lay.doorTop), (d1 - d0) * PX, Y(BOT + 0.06) - Y(lay.doorTop), 0.02 * PX);
      }
      drawWheelchair(ctx, X(lay.doors[1][0] - 0.34), Y(1.12), 0.18 * PX);
    }
    // the mark, low on the side between the axles
    {
      const hL = 0.27 * PX;
      ctx.font = `900 ${hL}px 'Arial Black', 'Arial', sans-serif`;
      const wL = ctx.measureText('SG').width + hL * 0.84 + ctx.measureText('BUS').width;
      drawLogo(ctx, X(kerb ? 4.6 : 5.6) - wL / 2, Y(0.86), hL, true, true);
    }
    // vent behind the rear axle
    ctx.fillStyle = '#060607';
    for (const [z0, z1, y0, y1] of CITARO_VENTS) {
      ctx.beginPath();
      ctx.roundRect(Math.min(X(z0), X(z1)), Y(y1), Math.abs(X(z1) - X(z0)), Y(y0) - Y(y1), 0.03 * PX);
      ctx.fill();
    }
    // panel joints of the skirt flaps
    ctx.strokeStyle = 'rgba(20,34,6,0.55)';
    ctx.lineWidth = 1.6;
    for (const z of [2.06, 3.4, 4.8, 5.7, 7.05, 7.9, 9.3, 10.5]) {
      ctx.beginPath();
      ctx.moveTo(X(z), Y(b0 - 0.08));
      ctx.lineTo(X(z), Y(BOT));
      ctx.stroke();
    }
    weather(ctx, w, hh, Y(1.1), Y(BOT), kerb ? 5 : 9);
    for (const a of axles) {
      const cx = X(L / 2 - a), r = (WHEEL_R + 0.1) * PX;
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
  return new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: 0.34, metalness: 0.04, alphaTest: 0.5, clearcoat: 1, clearcoatRoughness: 0.06 });
}

/**
 * Citaro front and rear. Front: the screen and the destination box above it are one black piece from
 * pillar to pillar, its foot a shallow curve with a light line under it; lamp clusters low at the corners;
 * a plain green bumper with the plate. Rear: window, number box, lamp stacks, the engine door.
 */
function citaroEndMaterial(r: BusRoute, plate: string) {
  const type: BusType = 'single';
  const { H } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const PX = 270;
  const Sf = endArc(type, true), Sr = endArc(type, false);
  const Wc = Math.round(Sf * PX), h = Math.round((H - BOT) * PX);
  const { c, ctx } = canvas(Wc * 2, h);
  const Y = (y: number) => (H - y) * PX;
  const X = (cc: number) => cc * PX;
  ctx.fillStyle = LIME;
  ctx.fillRect(0, 0, Wc * 2, h);
  const E = busEndLayout(type);
  const hs = Sf / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, Wc, h);
  ctx.clip();
  ctx.translate(Wc / 2, 0);
  // foot of the black: lowest at the centre, meeting the side band's sill (kerb) / the cab dip (offside) at the pillars
  const foot = (cc: number) => 1.1 + 0.07 * Math.min(1, Math.abs(cc) / hs) ** 2 + (cc > 0 ? 0.1 * Math.max(0, (cc - (hs - 0.3)) / 0.3) ** 2 : 0);
  const top = H - ROOF_R[type] - 0.03;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(X(-hs - 0.1), Y(top));
  ctx.lineTo(X(hs + 0.1), Y(top));
  for (let cc = hs + 0.1; cc >= -hs - 0.1; cc -= 0.03) ctx.lineTo(X(cc), Y(foot(Math.max(-hs, Math.min(hs, cc)))));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 0.045 * PX;
  ctx.beginPath();
  for (let cc = -hs - 0.1; cc <= hs + 0.1; cc += 0.03) {
    const y = foot(Math.max(-hs, Math.min(hs, cc))) - 0.024;
    if (cc === -hs - 0.1) ctx.moveTo(X(cc), Y(y));
    else ctx.lineTo(X(cc), Y(y));
  }
  ctx.stroke();
  // the screen
  cut(ctx, () => {
    const a = hs - 0.13, t = lay.screens[0][1], rr = 0.12;
    ctx.beginPath();
    ctx.moveTo(X(-a), Y(t - rr));
    ctx.quadraticCurveTo(X(-a), Y(t), X(-a + rr), Y(t));
    ctx.lineTo(X(a - rr), Y(t));
    ctx.quadraticCurveTo(X(a), Y(t), X(a), Y(t - rr));
    ctx.lineTo(X(a), Y(foot(a) + 0.2));
    ctx.quadraticCurveTo(X(a), Y(foot(a) + 0.08), X(a - 0.14), Y(foot(a - 0.14) + 0.08));
    for (let cc = a - 0.16; cc >= -a + 0.14; cc -= 0.04) ctx.lineTo(X(cc), Y(foot(cc) + 0.08));
    ctx.quadraticCurveTo(X(-a), Y(foot(a) + 0.08), X(-a), Y(foot(a) + 0.2));
    ctx.closePath();
  });
  hole(ctx, X(E.led.c0), Y(E.led.y1), (E.led.c1 - E.led.c0) * PX, (E.led.y1 - E.led.y0) * PX, 0.02 * PX);
  // lamp clusters: black surrounds with the units set back in an opening
  for (const sx of [-1, 1]) {
    const x0 = Math.min(sx * E.pod.c0, sx * E.pod.c1), ww = E.pod.c1 - E.pod.c0;
    ctx.fillStyle = '#0d0e10';
    ctx.beginPath();
    ctx.roundRect(X(x0), Y(E.pod.y1), ww * PX, (E.pod.y1 - E.pod.y0) * PX, 0.07 * PX);
    ctx.fill();
    hole(ctx, X(x0) + 0.012 * PX, Y(E.pod.y1) + 0.012 * PX, ww * PX - 0.024 * PX, (E.pod.y1 - E.pod.y0) * PX - 0.024 * PX, 0.06 * PX);
  }
  {
    const hL = 0.1 * PX;
    ctx.font = `900 ${hL}px 'Arial Black', 'Arial', sans-serif`;
    const wL = ctx.measureText('SG').width + hL * 0.84 + ctx.measureText('BUS').width;
    drawLogo(ctx, -wL / 2, Y(0.92), hL, true);
    drawPlateSg(ctx, 0, Y(0.47), PX, plate, false);
    // bumper joint and the corner sections
    ctx.strokeStyle = 'rgba(20,34,6,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(-hs), Y(0.62));
    ctx.quadraticCurveTo(0, Y(0.57), X(hs), Y(0.62));
    ctx.stroke();
  }
  drawWheelchair(ctx, X(0.92), Y(1.06), 0.15 * PX);
  weather(ctx, Wc, h, Y(1.0), Y(BOT), 41);
  ctx.restore();
  // ---- rear
  ctx.save();
  ctx.beginPath();
  ctx.rect(Wc, 0, Wc, h);
  ctx.clip();
  ctx.translate(Wc * 1.5, 0);
  ctx.scale(Sf / Sr, 1);
  const hr = Sr / 2;
  ctx.fillStyle = INK;
  // the side band wraps the corners into the rear window panel
  ctx.beginPath();
  ctx.roundRect(X(-hr - 0.2), Y(top), X(2 * hr + 0.4), Y(1.75) - Y(top), 0.1 * PX);
  ctx.fill();
  hole(ctx, X(-0.95), Y(2.5), X(1.9), Y(1.9) - Y(2.5), 0.1 * PX);
  hole(ctx, X(E.rearNo.c0), Y(E.rearNo.y1), (E.rearNo.c1 - E.rearNo.c0) * PX, (E.rearNo.y1 - E.rearNo.y0) * PX, 0.015 * PX);
  for (const sx of [-1, 1]) {
    const x0 = Math.min(sx * E.tail.c0, sx * E.tail.c1), ww = Math.abs(E.tail.c1 - E.tail.c0);
    ctx.fillStyle = '#0b0c0d';
    ctx.beginPath();
    ctx.roundRect(X(x0) - 0.012 * PX, Y(E.tail.y1) - 0.012 * PX, ww * PX + 0.024 * PX, (E.tail.y1 - E.tail.y0) * PX + 0.024 * PX, 0.05 * PX);
    ctx.fill();
    hole(ctx, X(x0), Y(E.tail.y1), ww * PX, (E.tail.y1 - E.tail.y0) * PX, 0.04 * PX);
  }
  {
    const hL = 0.2 * PX;
    ctx.font = `900 ${hL}px 'Arial Black', 'Arial', sans-serif`;
    const wL = ctx.measureText('SG').width + hL * 0.84 + ctx.measureText('BUS').width;
    drawLogo(ctx, -wL / 2, Y(1.42), hL, true);
  }
  drawPlateSg(ctx, 0, Y(0.62), PX, plate, true);
  ctx.strokeStyle = 'rgba(20,34,6,0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(X(-1.0), Y(1.3), X(2.0), Y(0.5) - Y(1.3));
  weather(ctx, Wc, h, Y(1.1), Y(BOT), 43);
  ctx.restore();
  return new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: 0.34, metalness: 0.04, alphaTest: 0.5, clearcoat: 1, clearcoatRoughness: 0.06 });
}

// ---------------------------------------------------------------- Enviro500 artwork
const INK = '#08090a';
const STRIPE = '#d3d7da';

/** Fill a polygon given in metres through the mapping functions. */
function poly(ctx: CanvasRenderingContext2D, pts: [number, number][], X: (z: number) => number, Y: (y: number) => number) {
  ctx.beginPath();
  pts.forEach(([z, y], i) => (i ? ctx.lineTo(X(z), Y(y)) : ctx.moveTo(X(z), Y(y))));
  ctx.closePath();
}
function line(ctx: CanvasRenderingContext2D, pts: [number, number][], X: (z: number) => number, Y: (y: number) => number, w: number, col: string) {
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  pts.forEach(([z, y], i) => (i ? ctx.lineTo(X(z), Y(y)) : ctx.moveTo(X(z), Y(y))));
  ctx.stroke();
  ctx.restore();
}
/** Punch a polygon out (alpha): the glass shows through. */
function cut(ctx: CanvasRenderingContext2D, draw: () => void) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  draw();
  ctx.fill();
  ctx.restore();
}

/** Subtle weathering shared by the liveried skins: road film low down, streaks under ledges, stone chips. */
function weather(ctx: CanvasRenderingContext2D, w: number, h: number, yFilmTop: number, yBot: number, seed: number) {
  let sd = seed;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const film = ctx.createLinearGradient(0, yFilmTop, 0, yBot);
  film.addColorStop(0, 'rgba(74,66,52,0)');
  film.addColorStop(0.6, 'rgba(74,66,52,0.05)');
  film.addColorStop(1, 'rgba(74,66,52,0.17)');
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = film;
  ctx.fillRect(0, yFilmTop, w, yBot - yFilmTop);
  // rain streaks: faint vertical runs, a few px wide
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w, y = rnd() * h * 0.8, len = 30 + rnd() * 160;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    const a = 0.015 + rnd() * 0.03;
    g.addColorStop(0, `rgba(40,40,36,${a})`);
    g.addColorStop(1, 'rgba(40,40,36,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1 + rnd() * 2.5, len);
  }
  // stone chips low on the body
  for (let i = 0; i < 500; i++) {
    const x = rnd() * w, y = yBot - rnd() * rnd() * (yBot - yFilmTop) * 0.8;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(30,34,24,0.35)' : 'rgba(205,215,190,0.3)';
    ctx.fillRect(x, y, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
  }
  ctx.restore();
}

/**
 * Orange peel: the faint ripple of sprayed lacquer, as a small tiling normal map for the clear coat only
 * (the colour coat under it stays smooth). One shared texture; each skin sets its own repeat.
 */
let peelBase: THREE.DataTexture | null = null;
function orangePeel(repU: number, repV: number) {
  if (!peelBase) {
    const N = 128, d = new Uint8Array(N * N * 4);
    let sd = 4711;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    // a tileable height field from a handful of waves, then its slopes
    const waves = Array.from({ length: 22 }, () => ({ fx: Math.round((rnd() - 0.5) * 34), fy: Math.round((rnd() - 0.5) * 34), ph: rnd() * 6.283, a: 0.4 + rnd() * 0.6 }));
    const h = (x: number, y: number) => waves.reduce((acc, w) => acc + w.a * Math.cos(((w.fx * x + w.fy * y) / N) * 6.283 + w.ph), 0);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = (h(x + 1, y) - h(x - 1, y)) * 0.11, dy = (h(x, y + 1) - h(x, y - 1)) * 0.11;
        const l = Math.hypot(dx, dy, 1);
        d.set([127.5 + (-dx / l) * 127.5, 127.5 + (-dy / l) * 127.5, 127.5 + (1 / l) * 127.5, 255], (y * N + x) * 4);
      }
    }
    peelBase = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    peelBase.wrapS = peelBase.wrapT = THREE.RepeatWrapping;
    peelBase.generateMipmaps = true;
    peelBase.minFilter = THREE.LinearMipmapLinearFilter;
    peelBase.magFilter = THREE.LinearFilter;
    peelBase.anisotropy = 4;
    peelBase.needsUpdate = true;
  }
  // the same image under each repeat (clones share the upload)
  const t = peelBase.clone();
  t.repeat.set(repU, repV);
  t.needsUpdate = true;
  return t;
}

/**
 * Service dirt on a liveried skin, painted over what is already opaque. `film`: [top, bottom, strength] of
 * the road film; `wheels`: wheel centres along the panel (spray behind and brake dust round each); `streaks`:
 * [from, to, y, longest run, count] rain runs starting under a ledge; `soot`: [from, to, y] under a grille.
 */
function e500Dirt(ctx: CanvasRenderingContext2D, X: (z: number) => number, Y: (y: number) => number, PX: number, seed: number, o: { film: [number, number, number]; wheels: number[]; streaks: [number, number, number, number, number][]; soot: [number, number, number][] }) {
  let sd = seed * 7919 + 13;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const span = (a: number, b: number) => [Math.min(X(a), X(b)), Math.abs(X(b) - X(a))] as const;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // road film: thin at the top, building to the foot of the skirt
  {
    const [top, bot, k] = o.film;
    const g = ctx.createLinearGradient(0, Y(top), 0, Y(bot));
    g.addColorStop(0, 'rgba(78,70,54,0)');
    g.addColorStop(0.55, `rgba(78,70,54,${k * 0.35})`);
    g.addColorStop(0.85, `rgba(72,64,50,${k * 0.8})`);
    g.addColorStop(1, `rgba(66,58,46,${k * 1.25})`);
    ctx.fillStyle = g;
    ctx.fillRect(-1e5, Y(top), 2e5, Y(bot) - Y(top));
    // fine speckle of dried spray in the film
    for (let i = 0; i < 5200; i++) {
      const t = rnd() * rnd();
      ctx.fillStyle = `rgba(60,54,42,${0.05 + rnd() * 0.16})`;
      ctx.fillRect(-PX * 14 + rnd() * PX * 28, Y(bot) - t * (Y(bot) - Y(top)), 1 + rnd() * 1.6, 1 + rnd() * 1.6);
    }
  }
  for (const zc of o.wheels) {
    // the plume behind the wheel (toward the rear of the bus), rising to about waist height
    for (const [dz, yy, rx, ry, a] of [[0.95, 0.5, 0.85, 0.42, 0.3], [1.5, 0.62, 1.1, 0.5, 0.14], [0.72, 0.42, 0.3, 0.26, 0.2]] as const) {
      ctx.save();
      ctx.translate(X(zc + dz), Y(yy));
      ctx.scale(rx / ry, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry * PX);
      g.addColorStop(0, `rgba(70,62,48,${a})`);
      g.addColorStop(0.6, `rgba(70,62,48,${a * 0.45})`);
      g.addColorStop(1, 'rgba(70,62,48,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-ry * PX, -ry * PX, 2 * ry * PX, 2 * ry * PX);
      ctx.restore();
    }
    // brake dust: a dark warm halo round the arch, strongest just above the tyre
    {
      const g = ctx.createRadialGradient(X(zc), Y(WHEEL_R), (WHEEL_R + 0.08) * PX, X(zc), Y(WHEEL_R), (WHEEL_R + 0.42) * PX);
      g.addColorStop(0, 'rgba(44,36,28,0.3)');
      g.addColorStop(0.35, 'rgba(44,36,28,0.12)');
      g.addColorStop(1, 'rgba(44,36,28,0)');
      ctx.fillStyle = g;
      ctx.fillRect(X(zc) - PX * 1.1, Y(WHEEL_R) - PX * 1.1, PX * 2.2, PX * 2.2);
    }
  }
  // rain runs: mostly a faint grey trace, a few washed clean
  for (const [z0, z1, y, len, n] of o.streaks) {
    const [x0, ww] = span(z0, z1);
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * ww, l = (0.12 + rnd() * rnd() * 0.88) * len * PX, wd = 1 + rnd() * 3.2;
      const clean = rnd() > 0.82, a = clean ? 0.03 + rnd() * 0.05 : 0.03 + rnd() * 0.075;
      const g = ctx.createLinearGradient(0, Y(y), 0, Y(y) + l);
      const c = clean ? '232,242,206' : '50,52,40';
      g.addColorStop(0, `rgba(${c},${a})`);
      g.addColorStop(0.7, `rgba(${c},${a * 0.5})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, Y(y), wd, l);
    }
  }
  // soot and oily film washed down from the grilles
  for (const [z0, z1, y] of o.soot) {
    const [x0, ww] = span(z0, z1);
    const g = ctx.createLinearGradient(0, Y(y), 0, Y(y) + 0.3 * PX);
    g.addColorStop(0, 'rgba(26,24,20,0.3)');
    g.addColorStop(1, 'rgba(26,24,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0 - 0.02 * PX, Y(y), ww + 0.04 * PX, 0.3 * PX);
    for (let i = 0; i < 26; i++) {
      const x = x0 + rnd() * ww, l = (0.1 + rnd() * 0.35) * PX;
      const g2 = ctx.createLinearGradient(0, Y(y), 0, Y(y) + l);
      g2.addColorStop(0, `rgba(22,20,16,${0.1 + rnd() * 0.14})`);
      g2.addColorStop(1, 'rgba(22,20,16,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(x, Y(y), 1.5 + rnd() * 3, l);
    }
  }
  // stone chips low down: dark nicks and pale primer specks
  {
    const [top, bot] = o.film;
    for (let i = 0; i < 900; i++) {
      const t = rnd() * rnd() * 0.7;
      ctx.fillStyle = rnd() > 0.45 ? 'rgba(28,32,22,0.45)' : 'rgba(208,216,194,0.38)';
      ctx.fillRect(-PX * 14 + rnd() * PX * 28, Y(bot) - t * (Y(bot) - Y(top)), 1 + rnd() * 1.5, 1 + rnd() * 1.5);
    }
  }
  ctx.restore();
}

/**
 * Enviro500 sides, laid out from photographs (docs/vehicles/REFS.md). Offside: the dark glazing runs as a
 * "Z" - upper band, a diagonal down behind the cab, the lower saloon glazing, a diagonal up at the rear -
 * edged with a light pinstripe, with the SG-heart-BUS mark on the green panel between the decks. Kerb side:
 * two plain bands, the doors, and the mark between the decks toward the rear.
 */
function e500SideMaterial() {
  const type: BusType = 'double';
  const { L, H, axles } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const PX = 210;
  const w = Math.round(L * PX), hh = Math.round((H - BOT) * PX);
  const { c, ctx } = canvas(w, hh * 2);
  const [u0, u1] = lay.bands[1], [l0, l1] = lay.bands[0];
  for (const kerb of [true, false]) {
    ctx.save();
    if (!kerb) ctx.translate(0, hh);
    ctx.beginPath();
    ctx.rect(0, 0, w, hh);
    ctx.clip();
    const X = (zFromFront: number) => (kerb ? zFromFront : L - zFromFront) * PX;
    const Y = (y: number) => (H - y) * PX;
    ctx.fillStyle = LIME;
    ctx.fillRect(0, 0, w, hh);
    // pinstripes (the same lines stand on the skin as geometry at the near level)
    for (const pts of e500Stripes(kerb)) line(ctx, pts, X, Y, 0.032 * PX, STRIPE);
    // the dark glazed surface is not painted: it is cut out, and the glass sheet behind the skin shows (bus/e500Exterior.ts)
    for (const region of e500Dark(kerb)) {
      cut(ctx, () => {
        ctx.beginPath();
        region.forEach(([z, y], i) => (i ? ctx.lineTo(X(z), Y(y)) : ctx.moveTo(X(z), Y(y))));
        ctx.closePath();
      });
    }
    // doors: black surround; the doorway itself is open (the glazed leaves are their own meshes)
    if (kerb) {
      for (const [d0, d1] of lay.doors) {
        ctx.fillStyle = '#0c0d0f';
        ctx.fillRect(X(d0 - 0.05), Y(lay.doorTop + 0.1), (d1 - d0 + 0.1) * PX, Y(BOT + 0.02) - Y(lay.doorTop + 0.1));
        hole(ctx, X(d0), Y(lay.doorTop), (d1 - d0) * PX, Y(BOT + 0.06) - Y(lay.doorTop), 0.02 * PX);
      }
      const dx = X(lay.doors[1][1] + 0.14);
      drawWheelchair(ctx, dx, Y(1.1), 0.2 * PX);
    }
    // SG-heart-BUS between the decks: mid-panel on the offside, toward the rear on the kerb side
    {
      const hL = 0.41 * PX;
      ctx.font = `900 ${hL}px 'Arial Black', 'Arial', sans-serif`;
      const wL = ctx.measureText('SG').width + hL * 0.84 + ctx.measureText('BUS').width;
      const zc = kerb ? 9.0 : 7.3;
      drawLogo(ctx, X(zc) - wL / 2, Y(2.63), hL, true, true);
    }
    // small type by the front axle, as before
    ctx.fillStyle = '#111';
    ctx.font = `600 ${Math.round(0.05 * PX)}px 'Arial', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Euro 6', X(3.55), Y(0.86));
    // engine bay grilles (the louvres themselves are geometry): tall one at the corner, a wide one ahead of it, the upper intake strip
    ctx.fillStyle = '#060607';
    for (const [z0, z1, y0, y1] of E500_GRILLES) {
      ctx.beginPath();
      ctx.roundRect(Math.min(X(z0), X(z1)), Y(y1), Math.abs(X(z1) - X(z0)), Y(y0) - Y(y1), 0.03 * PX);
      ctx.fill();
    }
    // panel joints: hairlines at the skirt flaps and the body sections
    ctx.strokeStyle = 'rgba(20,34,6,0.55)';
    ctx.lineWidth = 1.6;
    for (const z of [2.02, 3.3, 4.45, 5.42, 6.8, 8.55, 10.2, 11.35]) {
      ctx.beginPath();
      ctx.moveTo(X(z), Y(l0 - 0.07));
      ctx.lineTo(X(z), Y(BOT));
      ctx.stroke();
    }
    for (const z of [4.45, 7.15, 10.0]) {
      if (kerb || z > 11) {
        ctx.beginPath();
        ctx.moveTo(X(z), Y(u0 - 0.07));
        ctx.lineTo(X(z), Y(l1 + 0.08));
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.moveTo(0, Y(u1 + 0.1));
    ctx.lineTo(w, Y(u1 + 0.1));
    ctx.stroke();
    // service dirt: road film, the spray thrown up behind each wheel, brake dust round the arches, rain
    // streaks under the glazing and the roof edge, soot below the engine grilles, stone chips
    e500Dirt(ctx, X, Y, PX, kerb ? 7 : 13, {
      film: [1.2, BOT, 0.2],
      wheels: axles.map((a) => L / 2 - a),
      streaks: [[0.6, L - 0.3, l0 - 0.07, 0.75, 230], [1.0, L - 0.2, u0 - 0.07, 0.55, 110], [0.6, L - 0.2, u1 + 0.1, 0.2, 120]],
      soot: E500_GRILLES.map(([z0, z1, y0]) => [z0, z1, y0] as [number, number, number]),
    });
    // wheel arches: a squared-off arch with radiused shoulders, cut out
    for (const a of axles) {
      const cx = X(L / 2 - a), r = (WHEEL_R + 0.1) * PX;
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
  // lacquered paint: colour coat, clear coat, a trace of orange peel in the lacquer
  return new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: 0.36, metalness: 0.04, alphaTest: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, clearcoatNormalMap: orangePeel(L / 0.16, (2 * (H - BOT)) / 0.16), clearcoatNormalScale: new THREE.Vector2(0.07, 0.07) });
}

/**
 * Enviro500 front (left half) and rear (right half). Front: one black glazed mask - lower windscreen with
 * its "smiling" sill, destination box, upper windscreen - between green corner pillars that run up into the
 * roof, lamp blades at the corners under a light line that sweeps down from the side stripe, green bumper
 * with the mark, the plate in a dark intake. Rear (no photograph was available, built from the type's
 * known arrangement): upper window, number box, lamp stacks high on the corners, the engine door's grille.
 */
function e500EndMaterial(r: BusRoute, plate: string) {
  const type: BusType = 'double';
  const { H } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const PX = 270;
  const Sf = endArc(type, true), Sr = endArc(type, false);
  const Wc = Math.round(Sf * PX), h = Math.round((H - BOT) * PX);
  const { c, ctx } = canvas(Wc * 2, h);
  const Y = (y: number) => (H - y) * PX;
  const X = (cc: number) => cc * PX;
  ctx.fillStyle = LIME;
  ctx.fillRect(0, 0, Wc * 2, h);
  const E = busEndLayout(type);
  const hs = Sf / 2;
  // ---- front (x in metres from the centre line, + = the bus's left = right of the picture)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, Wc, h);
  ctx.clip();
  ctx.translate(Wc / 2, 0);
  const sill = (cc: number) => E.sill + 0.15 * Math.min(1, Math.abs(cc) / 1.3) ** 2;
  const lineY = e500LineY;
  ctx.fillStyle = INK;
  // the mask: full width at the lower deck, between the green pillars above
  {
    const pil = hs - 0.4;
    ctx.beginPath();
    ctx.moveTo(X(-hs - 0.1), Y(lay.bands[0][0] - 0.03));
    for (let cc = -hs; cc <= hs + 1e-6; cc += 0.02) ctx.lineTo(X(cc), Y(Math.abs(cc) > E.smile ? Math.max(lineY(E.smile), lay.bands[0][0] - 0.03 - (hs - Math.abs(cc)) * 2.2) : lineY(cc)));
    ctx.lineTo(X(hs + 0.1), Y(lay.bands[0][0] - 0.03));
    ctx.lineTo(X(hs + 0.1), Y(2.29));
    ctx.bezierCurveTo(X(hs - 0.1), Y(2.32), X(pil), Y(2.42), X(pil), Y(2.75));
    ctx.lineTo(X(pil - 0.03), Y(H - 0.3));
    ctx.quadraticCurveTo(X(pil - 0.04), Y(H + 0.05), X(pil - 0.3), Y(H + 0.05));
    ctx.lineTo(X(-pil + 0.3), Y(H + 0.05));
    ctx.quadraticCurveTo(X(-pil + 0.04), Y(H + 0.05), X(-pil + 0.03), Y(H - 0.3));
    ctx.lineTo(X(-pil), Y(2.75));
    ctx.bezierCurveTo(X(-pil), Y(2.42), X(-hs + 0.1), Y(2.32), X(-hs - 0.1), Y(2.29));
    ctx.closePath();
    ctx.fill();
  }
  // lamp blades: black, hanging under the line at each corner, leaning in toward the foot
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    E.blade.forEach(([cc, y], i) => (i ? ctx.lineTo(X(sx * cc), Y(y)) : ctx.moveTo(X(sx * cc), Y(y))));
    ctx.closePath();
    ctx.fill();
  }
  // the lamp units sit behind an opening in each blade (bus/busExterior.ts)
  for (const sx of [-1, 1]) {
    cut(ctx, () => {
      ctx.beginPath();
      bladeInset(E.blade).forEach(([cc, y], i) => (i ? ctx.lineTo(X(sx * cc), Y(y)) : ctx.moveTo(X(sx * cc), Y(y))));
      ctx.closePath();
    });
  }
  // the light line: the "smile" between the blades, and a hook down the outside of each blade from the side stripe
  {
    // the bright moulding between the blades (a tapered strip of geometry stands on it at the near level)
    ctx.strokeStyle = '#b9bdc0';
    ctx.lineWidth = 0.046 * PX;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    const a = E.smile - 0.1;
    for (let cc = -a; cc <= a + 1e-6; cc += 0.02) (cc === -a ? ctx.moveTo(X(cc), Y(lineY(cc))) : ctx.lineTo(X(cc), Y(lineY(cc))));
    ctx.stroke();
    ctx.strokeStyle = STRIPE;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.034 * PX;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      E.hook.forEach(([cc, y], i) => (i ? ctx.lineTo(X(sx * cc), Y(y)) : ctx.moveTo(X(sx * cc), Y(y))));
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  // everything from the foot of the lower windscreen up between the pillars is one glazed surface: cut out,
  // the glass sheet and its black backing sit behind (bus/e500Exterior.ts)
  cut(ctx, () => {
    ctx.beginPath();
    e500FrontGlazed().forEach(([cc, y], i) => (i ? ctx.lineTo(X(cc), Y(y)) : ctx.moveTo(X(cc), Y(y))));
    ctx.closePath();
  });
  // bumper: the mark, the dark intake with the plate
  {
    const hL = 0.105 * PX;
    ctx.font = `900 ${hL}px 'Arial Black', 'Arial', sans-serif`;
    const wL = ctx.measureText('SG').width + hL * 0.84 + ctx.measureText('BUS').width;
    drawLogo(ctx, -wL / 2, Y(0.765), hL, true, false);
    ctx.fillStyle = '#0b0c0d';
    ctx.beginPath();
    ctx.moveTo(X(-0.92), Y(0.6));
    ctx.quadraticCurveTo(0, Y(0.55), X(0.92), Y(0.6));
    ctx.lineTo(X(0.8), Y(0.36));
    ctx.lineTo(X(-0.8), Y(0.36));
    ctx.closePath();
    ctx.fill();
    drawPlateSg(ctx, 0, Y(0.455), PX, plate, false);
    // bumper corner sections: shut lines running down from the blades' feet
    ctx.strokeStyle = 'rgba(20,34,6,0.6)';
    ctx.lineWidth = 2;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(X(sx * (hs - 0.5)), Y(0.69));
      ctx.lineTo(X(sx * 0.93), Y(0.6));
      ctx.stroke();
    }
  }
  drawWheelchair(ctx, X(0.78) - 0.085 * PX, Y(1.25), 0.17 * PX);
  e500Dirt(ctx, X, Y, PX, 23, { film: [0.95, BOT, 0.14], wheels: [], streaks: [[-hs, hs, 0.9, 0.3, 90]], soot: [] });
  ctx.restore();
  // ---- rear
  ctx.save();
  ctx.beginPath();
  ctx.rect(Wc, 0, Wc, h);
  ctx.clip();
  ctx.translate(Wc * 1.5, 0);
  ctx.scale(Sf / Sr, 1);
  const hr = Sr / 2;
  ctx.fillStyle = INK;
  // upper band wraps round from the sides; the rear window in it
  hole(ctx, X(-hr - 0.1), Y(lay.bands[1][1] + 0.07), X(2 * hr + 0.2), Y(lay.bands[1][0] - 0.03) - Y(lay.bands[1][1] + 0.07), 0);
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 0.032 * PX;
  ctx.beginPath();
  ctx.moveTo(X(-hr - 0.1), Y(lay.bands[1][0] - 0.046));
  ctx.lineTo(X(hr + 0.1), Y(lay.bands[1][0] - 0.046));
  ctx.stroke();
  // number box
  ctx.fillStyle = '#060606';
  ctx.beginPath();
  ctx.roundRect(X(E.rearNo.c0 - 0.05), Y(E.rearNo.y1 + 0.04), (E.rearNo.c1 - E.rearNo.c0 + 0.1) * PX, (E.rearNo.y1 - E.rearNo.y0 + 0.08) * PX, 0.03 * PX);
  ctx.fill();
  hole(ctx, X(E.rearNo.c0), Y(E.rearNo.y1), (E.rearNo.c1 - E.rearNo.c0) * PX, (E.rearNo.y1 - E.rearNo.y0) * PX, 0.015 * PX);
  // lamp stacks high on the corners (the units are geometry set back in these openings)
  for (const sx of [-1, 1]) {
    const x0 = Math.min(sx * E.tail.c0, sx * E.tail.c1), ww = Math.abs(E.tail.c1 - E.tail.c0);
    ctx.fillStyle = '#0b0c0d';
    ctx.beginPath();
    ctx.roundRect(X(x0) - 0.014 * PX, Y(E.tail.y1) - 0.014 * PX, ww * PX + 0.028 * PX, (E.tail.y1 - E.tail.y0) * PX + 0.028 * PX, 0.05 * PX);
    ctx.fill();
    hole(ctx, X(x0), Y(E.tail.y1), ww * PX, (E.tail.y1 - E.tail.y0) * PX, 0.04 * PX);
  }
  // engine door: black mesh panel
  ctx.fillStyle = '#070708';
  ctx.beginPath();
  ctx.roundRect(X(-0.9), Y(1.52), X(1.8), Y(0.66) - Y(1.52), 0.05 * PX);
  ctx.fill();
  // the mark with its tagline on the panel between the number box and the engine door (as on the fleet's rears)
  {
    const hL = 0.2 * PX;
    ctx.font = `900 ${hL}px 'Arial Black', 'Arial', sans-serif`;
    const wL = ctx.measureText('SG').width + hL * 0.84 + ctx.measureText('BUS').width;
    drawLogo(ctx, -wL / 2, Y(2.3), hL, true, true);
  }
  // speed-limit disc on the kerb side of the rear, as the fleet carries it
  {
    const cx = X(-0.84), cy = Y(1.78), r = 0.085 * PX;
    ctx.fillStyle = '#f4f4f2';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = r * 0.12;
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(r * 0.95)}px 'Arial', sans-serif`;
    ctx.fillText('60', cx, cy - r * 0.12);
    ctx.font = `700 ${Math.round(r * 0.3)}px 'Arial', sans-serif`;
    ctx.fillText('km/h', cx, cy + r * 0.52);
    ctx.textBaseline = 'alphabetic';
  }
  // the yellow plate low in the bumper, in a dark recess
  ctx.fillStyle = '#0b0c0d';
  ctx.beginPath();
  ctx.roundRect(X(-0.62), Y(0.555), X(1.24), Y(0.36) - Y(0.555), 0.03 * PX);
  ctx.fill();
  drawPlateSg(ctx, 0, Y(0.455), PX, plate, true);
  // shut lines of the engine door
  ctx.strokeStyle = 'rgba(20,34,6,0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(X(-1.02), Y(1.62), X(2.04), Y(0.6) - Y(1.62));
  e500Dirt(ctx, X, Y, PX, 31, { film: [1.9, BOT, 0.24], wheels: [], streaks: [[-hr, hr, lay.bands[1][0] - 0.07, 0.7, 150], [-hr, hr, 2.0, 0.5, 60]], soot: [[-0.9, 0.9, 0.66], [0.55, 1.2, 0.6]] });
  ctx.restore();
  return new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: 0.36, metalness: 0.04, alphaTest: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, clearcoatNormalMap: orangePeel((2 * Sf) / 0.16, (H - BOT) / 0.16), clearcoatNormalScale: new THREE.Vector2(0.07, 0.07) });
}

/** Registration plate as photographed on the fleet: black characters on white at the front, on yellow at the rear. */
function drawPlateSg(ctx: CanvasRenderingContext2D, cx: number, cy: number, PX: number, plate: string, rear: boolean) {
  const w = 0.52 * PX, h = 0.12 * PX;
  ctx.fillStyle = '#0c0c0c';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2 - 3, cy - h / 2 - 3, w + 6, h + 6, 5);
  ctx.fill();
  ctx.fillStyle = rear ? '#f2c318' : '#f3f4f2';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 3);
  ctx.fill();
  ctx.fillStyle = '#0b0b0b';
  ctx.font = `700 ${Math.round(0.098 * PX)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, cx, cy + 1, w - 10);
  ctx.textBaseline = 'alphabetic';
}

/** Arc length of one end of the body in plan: the face plus both rounded corners. */
function endArc(type: BusType, front = true) {
  return endCurve(type, front).sHalf * 2;
}

/**
 * One end of the body skin (front or rear), from the side tangent round the corner, across the bowed face
 * and round the other corner. u runs along the arc, v up. `s0`/`s1` crop it along the arc (m);
 * `inset` pulls it inwards (for the glass behind holes).
 */
function endSkin(type: BusType, front: boolean, y0: number, y1: number, rows: number[] | null, inset = 0, s0 = 0, s1 = Infinity, cornerSeg = 12, faceSeg = 24) {
  const { H } = BUS_DIMS[type];
  const e = endCurve(type, front);
  const S = e.sHalf * 2;
  const cs: number[] = [];
  for (let i = 0; i < cornerSeg; i++) cs.push(-e.sHalf + ((e.sHalf - e.sFace) * i) / cornerSeg);
  for (let i = 0; i <= faceSeg; i++) cs.push(-e.sFace + (2 * e.sFace * i) / faceSeg);
  for (let i = 1; i <= cornerSeg; i++) cs.push(e.sFace + ((e.sHalf - e.sFace) * i) / cornerSeg);
  const pt = { x: 0, z: 0, nx: 0, nz: 0 };
  const sel = cs.map((c) => c + e.sHalf).filter((sv) => sv >= s0 - 1e-6 && sv <= s1 + 1e-6);
  if (s0 > 0 && sel[0] - s0 > 1e-4) sel.unshift(s0);
  if (s1 < S && s1 - sel[sel.length - 1] > 1e-4) sel.push(s1);
  const ys = rows ? rows.filter((y) => y > y0 && y < y1) : [];
  const yl = [y0, ...ys, y1];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const y of yl) {
    for (const sv of sel) {
      endPoint(type, front, sv - e.sHalf, pt);
      pos.push(pt.x - pt.nx * inset, y, pt.z - pt.nz * inset);
      uv.push((front ? 0 : 0.5) + (sv / S) * 0.5, (y - BOT) / (H - BOT));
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

/** A wall grid on one side at x, over the given z stations and heights; uv into the side atlas (or none). */
function sideGrid(type: BusType, kerb: boolean, x: number, zs: number[], ys: number[], withUv = true) {
  const { L, H } = BUS_DIMS[type];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const y of ys) {
    for (const z of zs) {
      pos.push(kerb ? x : -x, y, z);
      const u = kerb ? (L / 2 - z) / L : (z + L / 2) / L, v = (y - BOT) / (H - BOT);
      uv.push(u, kerb ? 0.5 + v * 0.5 : v * 0.5);
    }
  }
  const n = zs.length;
  for (let j = 0; j < ys.length - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (kerb) idx.push(a, d, b, a, c, d);
      else idx.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (withUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Side skin (kerb top half of the atlas, offside bottom half) between the rounded corners. */
function sideGeometry(type: BusType) {
  let g = sideGeos.get(type);
  if (g) return g;
  const { W } = BUS_DIMS[type];
  const rows = skinRows(type), zs = sideStations(type);
  g = mergeGeometries([sideGrid(type, true, W / 2, zs, rows), sideGrid(type, false, W / 2, zs, rows)])!;
  domeDeform(g, type);
  g.computeVertexNormals();
  sideGeos.set(type, g);
  return g;
}

function endGeometry(type: BusType) {
  let g = endGeos.get(type);
  if (g) return g;
  const { H } = BUS_DIMS[type];
  const rows = skinRows(type);
  g = mergeGeometries([endSkin(type, true, BOT, H - ROOF_R[type], rows), endSkin(type, false, BOT, H - ROOF_R[type], rows, 0, 0, Infinity, 8, 10)])!;
  domeDeform(g, type);
  g.computeVertexNormals();
  endGeos.set(type, g);
  return g;
}

/** Glass tints (linear r, g, b, opacity). */
const GLASS_TINT = { saloon: [0.03, 0.042, 0.05, 0.74], screen: [0.07, 0.095, 0.11, 0.4], upperScreen: [0.05, 0.068, 0.08, 0.6] } as const;
function tintGlass(g: THREE.BufferGeometry, t: readonly number[]) {
  const n = g.getAttribute('position').count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set(t, i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(a, 4));
  return g;
}

/** Inset of the glass behind the skin (bonded flush glazing on the Enviro500, gasket glazing otherwise). */
const GLASS_IN: Record<BusType, number> = { single: 0.009, double: 0.009 };

/** Glass just inside every hole in the side and end textures (curved round the windscreen). */
function glassGeometry(type: BusType, lod: 0 | 1 = 0) {
  if (type === 'double') {
    // Enviro500: full sheets behind the whole dark surface of each side, the front mask and the rear band
    const key = lod ? 'double-mid' : type;
    let gd = glassGeos.get(key);
    if (gd) return gd;
    gd = mergeGeometries(e500GlassSheets(lod === 1))!;
    domeDeform(gd, type);
    gd.computeVertexNormals();
    glassGeos.set(key, gd);
    return gd;
  }
  let g = glassGeos.get(type);
  if (g) return g;
  const { W, H } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const parts: THREE.BufferGeometry[] = [];
  const x = W / 2 - GLASS_IN[type];
  const zs = sideStations(type), all = skinRows(type);
  for (const kerb of [true, false]) {
    for (const [y0, y1] of lay.bands) parts.push(tintGlass(sideGrid(type, kerb, x, zs, [y0 - 0.02, ...all.filter((y) => y > y0 && y < y1), y1 + 0.02], false), GLASS_TINT.saloon));
  }
  const S = endArc(type, true);
  const half = S / 2 - 0.05;
  lay.screens.forEach(([y0, y1], i) => parts.push(tintGlass(endSkin(type, true, y0 - 0.03, y1 + 0.03, all, GLASS_IN[type] + 0.004, S / 2 - half, S / 2 + half), i ? GLASS_TINT.upperScreen : GLASS_TINT.screen)));
  if (type === 'single') parts.push(tintGlass(endSkin(type, false, 1.88, 2.52, null, GLASS_IN[type] + 0.004, endArc(type, false) / 2 - 0.98, endArc(type, false) / 2 + 0.98, 6, 6), GLASS_TINT.saloon));
  g = mergeGeometries(parts.map((p) => (p.deleteAttribute('uv'), p.deleteAttribute('normal'), p.index ? p.toNonIndexed() : p)))!;
  domeDeform(g, type);
  g.computeVertexNormals();
  glassGeos.set(type, g);
  return g;
}


/**
 * Roof: rings stepping in from the plan outline, first round the radiused edge, then across the flat top
 * to the centre line. Rows across the straight sides run square to the bus, so a colour change (the
 * Enviro500's black front cap) follows one of them.
 */
function roofGeometry(type: BusType) {
  const { L, H } = BUS_DIMS[type];
  const rr = ROOF_R[type];
  const [zA, zB] = sideSpan(type);
  const zCap = type === 'double' ? L / 2 - 0.64 : Infinity; // the Enviro500's black front cap
  const pt = { x: 0, z: 0, nx: 0, nz: 0 };
  // the outline, anticlockwise seen from above starting at the front centre: [x, z, nx, nz, capFlag]
  const ring: number[][] = [];
  const arc = (front: boolean, from: number, to: number, n: number) => {
    for (let i = 0; i < n; i++) {
      endPoint(type, front, from + ((to - from) * i) / n, pt);
      ring.push([pt.x, pt.z, pt.nx, pt.nz, front ? 1 : 0]);
    }
  };
  const ef = endCurve(type, true), er = endCurve(type, false);
  const zTopS = Math.min(zCap, zB), nS = Math.ceil((zTopS - zA) / 0.6);
  const zsSide: number[] = [zB, ...(zCap < zB ? [zCap] : [])];
  for (let i = 1; i <= nS; i++) zsSide.push(zTopS - ((zTopS - zA) * i) / nS);
  arc(true, 0, ef.sHalf, 22);
  for (const z of zsSide) ring.push([ef.hw, z, 1, 0, z >= zCap - 1e-6 ? 1 : 0]);
  ring.pop();
  arc(false, -er.sHalf, er.sHalf, 20);
  for (const z of [...zsSide].reverse()) ring.push([-ef.hw, z, -1, 0, z > zCap + 1e-6 ? 1 : 0]);
  ring.pop();
  arc(true, -ef.sHalf, 0, 22);
  const N = ring.length;
  const COVE = 6, TOP = 4;
  const spine = L / 2 - ef.hw;
  const pos: number[] = [];
  for (let k = 0; k <= COVE + TOP; k++) {
    for (const [x, z, nx, nz] of ring) {
      if (k <= COVE) {
        const ph = (k / COVE) * (Math.PI / 2), o = rr * (1 - Math.cos(ph)) + 0.006;
        pos.push(x - nx * o, H - rr + rr * Math.sin(ph), z - nz * o);
      } else {
        const t = (k - COVE) / TOP;
        const bx = x - nx * (rr + 0.006), bz = z - nz * (rr + 0.006);
        // straight across on the sides, fanning to the spine's ends on the arcs
        const tz = Math.max(-spine, Math.min(spine, bz));
        pos.push(bx * (1 - t), H + 0.012 * Math.sin((t * Math.PI) / 2), bz + (tz - bz) * t);
      }
    }
  }
  const tri: number[] = [], col: number[] = [];
  // the top takes the sun square on: a deeper lime there keeps it from washing out to white
  const lime = new THREE.Color(LIME).multiplyScalar(0.8), black = new THREE.Color('#0b0c0d');
  for (let k = 0; k < COVE + TOP; k++) {
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const a = k * N + i, b = k * N + j, c = (k + 1) * N + i, d = (k + 1) * N + j;
      const cap = ring[i][4] === 1 && (ring[j][4] === 1 || ring[j][1] > zCap - 1e-6) && ring[i][1] > zCap - 1e-6;
      const cc = cap ? black : lime;
      for (const v of [a, b, d, a, d, c]) {
        tri.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
        col.push(cc.r, cc.g, cc.b);
      }
    }
  }
  // the underside: a flat inner skin a little above the upper ceiling line
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  let m = mergeVertices(g, 1e-4);
  domeDeform(m, type);
  m.computeVertexNormals();
  m = m.toNonIndexed();
  const under = prep(new THREE.PlaneGeometry(ef.hw * 2 - 0.1, zB - zA + 0.3, 1, 1).rotateX(Math.PI / 2).translate(0, H - rr - 0.03, (zA + zB) / 2 - 0.05), '#3b3e41');
  return mergeGeometries([m, under])!;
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
    const zt = Math.min(zTop, sideSpan(type)[1] - 0.04);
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
  {
    const zr = sideSpan(type)[0] + 0.02;
    if (zTop - zr > 0.2) parts.push(box(W - 0.12, FLOOR - BOT, zTop - zr, 0, (FLOOR + BOT) / 2, (zTop + zr) / 2, LIME));
    // under the nose, inside the bowed front
    parts.push(box(W - 0.9, FLOOR - BOT, PLAN[type].front.d - 0.2, 0, (FLOOR + BOT) / 2, L / 2 - 0.2 - (PLAN[type].front.d - 0.2) / 2 - rakeAt(type, BOT), '#101112'));
  }
  parts.push(roofGeometry(type));
  if (type === 'double') {
    // upper deck floor slab between the window bands, with the stairwell left open
    const st = busPlan(type).stairs!;
    // a little inside both cabin surfaces (the lower ceiling, the upper floor), so neither z-fights with it
    const th = lay.decks[1].floor - lay.decks[0].ceil - 0.03, yc = (lay.decks[1].floor + lay.decks[0].ceil) / 2;
    const zA = sideSpan(type)[0] + 0.02, zB = sideSpan(type)[1] - 0.22, hz0 = st.zTop - 0.05, hz1 = st.zBottom + 0.05;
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
  if (!g) glassAll.set(key, (g = mergeGeometries([glassGeometry(type, lod), busExteriorGeometry(type, lod).glass])!));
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
  const ysFar = type === 'double' ? [BOT, 1.3, 2.55, 3.25, top] : [BOT, top];
  const side = domeDeform(mergeGeometries([sideGrid(type, true, W / 2, sideStations(type, true), ysFar), sideGrid(type, false, W / 2, sideStations(type, true), ysFar)])!, type);
  side.computeVertexNormals();
  const end = domeDeform(mergeGeometries([endSkin(type, true, BOT, top, ysFar, 0, 0, Infinity, 3, 4), endSkin(type, false, BOT, top, null, 0, 0, Infinity, 2, 2)])!, type);
  end.computeVertexNormals();
  const rest: THREE.BufferGeometry[] = [part(new THREE.PlaneGeometry(W - 0.06, L - 0.9).rotateX(-Math.PI / 2).translate(0, top, -0.25), LIME, PAL.gloss), part(new THREE.PlaneGeometry(W - 0.06, L - 0.06).rotateX(Math.PI / 2).translate(0, BOT, 0), '#0c0c0c', PAL.rubber)];
  // a dark core inside the hull, so the glazing reads as dark glass and not as holes through the bus
  rest.push(part(new THREE.BoxGeometry(W - 0.12, H - BOT - 0.3, L - 1.7).translate(0, (H + BOT) / 2 - 0.05, -0.35), '#0f1316', PAL.gloss));
  for (const z of axles) for (const sx of [-1, 1]) rest.push(busWheelGeometry(false, 2, type).clone().scale(sx, 1, 1).translate(sx * (W / 2 - 0.2), WHEEL_R, z));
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
  paintMat ??= new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.04, clearcoat: 0.55, clearcoatRoughness: 0.12, envMapIntensity: 0.7 });
  // tint and opacity are per vertex (rgba): dark saloon glazing, a lighter windscreen, clear lamp covers
  glassMat ??= new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.03, metalness: 0, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.25 });
  if (!glassMat.userData.inside) {
    // tinted glass is dark from the street and much clearer from a seat inside (a transparent two-sided
    // material is drawn back faces first with FLIP_SIDED set: that pass is the glass seen from within)
    glassMat.userData.inside = true;
    glassMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef FLIP_SIDED\n  diffuseColor.a *= 0.3;\n#endif');
    };
    glassMat.customProgramCacheKey = () => 'busGlassInside3';
  }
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
      const w = new THREE.Mesh(busWheelGeometry(TWIN_AXLE[type][ai], 0, type), pal);
      w.userData.axle = ai;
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
      const ai = w.userData.axle as number;
      mesh.geometry = busWheelGeometry(TWIN_AXLE[type][ai], l === 0 ? 0 : 1, type);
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
