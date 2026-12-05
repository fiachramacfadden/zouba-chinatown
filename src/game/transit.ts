// SG Bus "lush green" public buses, built procedurally: the Yutong E12 / BYD single-deck electrics
// and a three-axle double-decker (MAN A95 / Volvo B9TL style). Lime body, black front mask with an
// orange LED destination board, silver waist stripe, dark glazing, SG♥BUS sides, "SG____" plates.
// ~10 draw calls per bus; side/front textures are shared between buses of the same type and route.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
  { no: '61', dest: 'BT BATOK INT', via: 'S BRIDGE RD' },
  { no: '197', dest: 'BOON LAY INT', via: 'S BRIDGE RD' },
  { no: '961', dest: 'WOODLANDS INT', via: 'S BRIDGE RD' },
];

export const BUS_DIMS: Record<BusType, { L: number; W: number; H: number; axles: number[] }> = {
  single: { L: 12.0, W: 2.5, H: 3.2, axles: [3.45, -2.6] },
  double: { L: 11.4, W: 2.52, H: 4.35, axles: [3.2, -2.15, -3.55] },
};

const LIME = '#8fcf2f';
const WHEEL_R = 0.5;
const BOT = 0.32;

let paintMat: THREE.Material | null = null;
let wheelMat: THREE.Material | null = null;
let wheelGeo: THREE.BufferGeometry | null = null;
let wellMat: THREE.Material | null = null;
const sideMats = new Map<string, THREE.Material>();
const bodyGeos = new Map<BusType, THREE.BufferGeometry>();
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
  out.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = out.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return out;
}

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

function glass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.3, y + h);
  g.addColorStop(0, '#5d6d7a');
  g.addColorStop(0.3, '#26313b');
  g.addColorStop(0.7, '#1a222a');
  g.addColorStop(1, '#2c3640');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/**
 * One bus side. Canvas x runs front -> rear when `frontLeft`. The kerb (left) side has the
 * doors; the right side is plain. Wheel arches are cut out (alpha) so the wheels show.
 */
function sideMaterial(type: BusType, kerb: boolean) {
  const key = `${type}-${kerb}`;
  let m = sideMats.get(key);
  if (m) return m;
  const { L, H, axles } = BUS_DIMS[type];
  const PX = 170; // px per metre
  const w = Math.round(L * PX), h = Math.round((H - BOT) * PX);
  const { c, ctx } = canvas(w, h);
  // u = distance from the front when kerb side (plane faces +x); mirrored for the right side.
  const X = (zFromFront: number) => (kerb ? zFromFront : L - zFromFront) * PX;
  const Y = (y: number) => (H - y) * PX; // world height -> canvas y
  const span = (z0: number, z1: number) => [Math.min(X(z0), X(z1)), Math.abs(X(z1) - X(z0))] as const;

  ctx.fillStyle = LIME;
  ctx.fillRect(0, 0, w, h);
  // subtle panel shading
  const sh = ctx.createLinearGradient(0, 0, 0, h);
  sh.addColorStop(0, 'rgba(255,255,255,0.08)');
  sh.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, w, h);

  const bands: [number, number][] = type === 'single' ? [[1.2, 2.88]] : [[1.22, 2.2], [2.62, 4.08]];
  // black front mask wrapping round the front corner
  {
    const [x0, ww] = span(0, 0.55);
    ctx.fillStyle = '#0b0c0d';
    ctx.fillRect(x0, Y(H - 0.05), ww, Y(1.05) - Y(H - 0.05));
  }
  for (const [y0, y1] of bands) {
    const [x0, ww] = span(0.55, L - 0.5);
    glass(ctx, x0, Y(y1), ww, Y(y0) - Y(y1));
    // window pillars
    ctx.fillStyle = '#060708';
    for (let z = 0.55; z < L - 0.5; z += type === 'single' ? 1.55 : 1.3) {
      const [px] = span(z, z + 0.08);
      ctx.fillRect(px, Y(y1), 0.08 * PX, Y(y0) - Y(y1));
    }
  }
  // silver waist stripe
  ctx.fillStyle = '#b9c0c6';
  ctx.fillRect(0, Y(1.17), w, 0.08 * PX);
  if (kerb) {
    // front door (ahead of the front axle) and exit door mid-bus
    const doors = type === 'single' ? [[0.75, 1.95], [4.3, 5.5]] : [[0.75, 1.9], [3.9, 5.0]];
    for (const [d0, d1] of doors) {
      const [x0, ww] = span(d0, d1);
      ctx.fillStyle = '#1b1f23';
      ctx.fillRect(x0 - 6, Y(2.9), ww + 12, Y(BOT + 0.05) - Y(2.9));
      glass(ctx, x0, Y(2.82), ww / 2 - 3, Y(0.45) - Y(2.82));
      glass(ctx, x0 + ww / 2 + 3, Y(2.82), ww / 2 - 3, Y(0.45) - Y(2.82));
    }
  }
  // SG♥BUS between the axles, nearer the rear (as on the real buses)
  {
    // between the exit door and the rear wheels
    const z0 = type === 'single' ? 6.0 : 5.3;
    const lx = kerb ? X(z0) : X(z0 + 1.95);
    drawLogo(ctx, lx, Y(0.62), 0.52 * PX, true, true);
  }
  // rear corner lamps strip
  {
    const [x0] = span(L - 0.12, L);
    ctx.fillStyle = '#9b1218';
    ctx.fillRect(x0, Y(1.0), 0.12 * PX, 0.3 * PX);
  }
  // wheel arches: dark tyre well rim, then cut out
  for (const a of axles) {
    const zf = L / 2 - a; // from front
    const cx = X(zf);
    const r = (WHEEL_R + 0.1) * PX;
    ctx.fillStyle = '#121212';
    ctx.beginPath();
    ctx.arc(cx, Y(WHEEL_R), r + 8, Math.PI, 0);
    ctx.lineTo(cx + r + 8, h);
    ctx.lineTo(cx - r - 8, h);
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, Y(WHEEL_R), r, Math.PI, 0);
    ctx.lineTo(cx + r, h);
    ctx.lineTo(cx - r, h);
    ctx.fill();
    ctx.restore();
  }
  m = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.35, metalness: 0.1, alphaTest: 0.5 });
  sideMats.set(key, m);
  return m;
}

function frontMaterial(type: BusType, r: BusRoute, plate: string) {
  const key = `f-${type}-${r.no}-${plate}`;
  let m = endMats.get(key);
  if (m) return m;
  const { W, H } = BUS_DIMS[type];
  const PX = 200;
  const w = Math.round(W * PX), h = Math.round((H - BOT) * PX);
  const { c, ctx } = canvas(w, h);
  const glow = canvas(w, h);
  glow.ctx.fillStyle = '#000';
  glow.ctx.fillRect(0, 0, w, h);
  const Y = (y: number) => (H - y) * PX;
  ctx.fillStyle = LIME;
  ctx.fillRect(0, 0, w, h);
  // black mask over the whole glazed front
  ctx.fillStyle = '#0b0c0d';
  ctx.beginPath();
  ctx.roundRect(0, 0, w, Y(1.02), [30, 30, 10, 10]);
  ctx.fill();
  const led = (y0: number, y1: number) => {
    drawLed(ctx, 0.12 * PX, Y(y1), w - 0.24 * PX, Y(y0) - Y(y1), r);
    drawLed(glow.ctx, 0.12 * PX, Y(y1), w - 0.24 * PX, Y(y0) - Y(y1), r, true);
  };
  if (type === 'single') {
    led(H - 0.55, H - 0.12);
    glass(ctx, 0.08 * PX, Y(H - 0.62), w - 0.16 * PX, Y(1.25) - Y(H - 0.62));
  } else {
    glass(ctx, 0.08 * PX, Y(H - 0.14), w - 0.16 * PX, Y(2.75) - Y(H - 0.14));
    led(2.2, 2.62);
    glass(ctx, 0.08 * PX, Y(2.12), w - 0.16 * PX, Y(1.25) - Y(2.12));
  }
  // wiper
  ctx.strokeStyle = '#050505';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w * 0.3, Y(1.3));
  ctx.lineTo(w * 0.5, Y(1.75));
  ctx.stroke();
  drawLogo(ctx, w / 2 - 0.36 * PX, Y(1.07), 0.15 * PX, false);
  // silver brow and headlamps
  ctx.fillStyle = '#c3c9ce';
  ctx.beginPath();
  ctx.moveTo(0, Y(1.02));
  ctx.quadraticCurveTo(w / 2, Y(0.96), w, Y(1.02));
  ctx.lineTo(w, Y(0.96));
  ctx.quadraticCurveTo(w / 2, Y(0.9), 0, Y(0.96));
  ctx.fill();
  for (const sx of [0, 1]) {
    const x0 = sx ? w - 0.6 * PX : 0.08 * PX;
    ctx.fillStyle = '#dfe6ec';
    ctx.beginPath();
    ctx.roundRect(x0, Y(0.85), 0.52 * PX, 0.18 * PX, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x0 + (0.1 + i * 0.16) * PX, Y(0.76), 0.05 * PX, 0, Math.PI * 2);
      ctx.fill();
    }
    glow.ctx.fillStyle = '#9a9a9a';
    glow.ctx.fillRect(x0, Y(0.85), 0.52 * PX, 0.18 * PX);
  }
  // badge + plate
  ctx.fillStyle = '#1c1f22';
  ctx.beginPath();
  ctx.arc(w / 2, Y(0.74), 0.06 * PX, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4f4f2';
  ctx.fillRect(w / 2 - 0.3 * PX, Y(0.58), 0.6 * PX, 0.15 * PX);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 3;
  ctx.strokeRect(w / 2 - 0.3 * PX, Y(0.58), 0.6 * PX, 0.15 * PX);
  ctx.fillStyle = '#111';
  ctx.font = `800 ${Math.round(0.12 * PX)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, w / 2, Y(0.505), 0.56 * PX);
  // bumper
  ctx.fillStyle = '#2a2d30';
  ctx.fillRect(0, Y(0.4), w, 0.08 * PX);
  m = new THREE.MeshStandardMaterial({ map: tex(c), emissiveMap: tex(glow.c), emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.1 });
  endMats.set(key, m);
  return m;
}

function rearMaterial(type: BusType, r: BusRoute, plate: string) {
  const key = `r-${type}-${r.no}-${plate}`;
  let m = endMats.get(key);
  if (m) return m;
  const { W, H } = BUS_DIMS[type];
  const PX = 160;
  const w = Math.round(W * PX), h = Math.round((H - BOT) * PX);
  const { c, ctx } = canvas(w, h);
  const Y = (y: number) => (H - y) * PX;
  ctx.fillStyle = LIME;
  ctx.fillRect(0, 0, w, h);
  if (type === 'double') glass(ctx, 0.15 * PX, Y(H - 0.2), w - 0.3 * PX, Y(2.75) - Y(H - 0.2));
  // route number box and rear glass / engine-battery cover
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(w / 2 - 0.35 * PX, Y(type === 'single' ? H - 0.25 : 2.6), 0.7 * PX, 0.3 * PX);
  ctx.fillStyle = '#ff8c1a';
  ctx.font = `700 ${Math.round(0.24 * PX)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(r.no, w / 2, Y(type === 'single' ? H - 0.4 : 2.45));
  if (type === 'single') glass(ctx, 0.25 * PX, Y(H - 0.75), w - 0.5 * PX, Y(2.0) - Y(H - 0.75));
  ctx.fillStyle = '#b9c0c6';
  ctx.fillRect(0, Y(1.17), w, 0.08 * PX);
  drawLogo(ctx, w / 2 - 0.55 * PX, Y(1.45), 0.24 * PX, true);
  for (const sx of [0, 1]) {
    ctx.fillStyle = '#b3121c';
    ctx.fillRect(sx ? w - 0.2 * PX : 0.04 * PX, Y(1.1), 0.16 * PX, 0.55 * PX);
    ctx.fillStyle = '#f39c12';
    ctx.fillRect(sx ? w - 0.2 * PX : 0.04 * PX, Y(0.52), 0.16 * PX, 0.1 * PX);
  }
  ctx.fillStyle = '#f6c915';
  ctx.fillRect(w / 2 - 0.3 * PX, Y(0.62), 0.6 * PX, 0.15 * PX);
  ctx.fillStyle = '#111';
  ctx.font = `800 ${Math.round(0.12 * PX)}px 'Arial Narrow', 'Arial', sans-serif`;
  ctx.fillText(plate, w / 2, Y(0.545), 0.56 * PX);
  ctx.fillStyle = '#2a2d30';
  ctx.fillRect(0, Y(0.42), w, 0.1 * PX);
  m = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.35, metalness: 0.1 });
  endMats.set(key, m);
  return m;
}

/** Body shell: a rounded box above the wheels, lower panels between the arches, roof pods. */
function bodyGeo(type: BusType) {
  let g = bodyGeos.get(type);
  if (g) return g;
  const { L, W, H, axles } = BUS_DIMS[type];
  const parts: THREE.BufferGeometry[] = [];
  const upperY0 = WHEEL_R * 2 + 0.14;
  parts.push(prep(new RoundedBoxGeometry(W - 0.04, H - upperY0, L, 2, 0.1).translate(0, (H + upperY0) / 2, 0), LIME));
  // lower panels between the wheel arches
  const archHalf = WHEEL_R + 0.12;
  const cuts = [...axles].sort((a, b) => b - a);
  // merge tandem axles into one cut
  const spans: [number, number][] = [];
  for (const a of cuts) {
    const s: [number, number] = [a - archHalf, a + archHalf];
    const last = spans[spans.length - 1];
    if (last && s[1] >= last[0] - 0.05) last[0] = s[0];
    else spans.push(s);
  }
  let zTop = L / 2;
  for (const [z0, z1] of spans) {
    if (zTop - z1 > 0.05) parts.push(prep(new THREE.BoxGeometry(W - 0.04, upperY0 - BOT + 0.02, zTop - z1).translate(0, (upperY0 + BOT) / 2, (zTop + z1) / 2), LIME));
    // dark wheel well behind the arch
    parts.push(prep(new THREE.BoxGeometry(W - 0.75, upperY0 - BOT, z1 - z0).translate(0, (upperY0 + BOT) / 2, (z0 + z1) / 2), '#0e0e0e'));
    zTop = z0;
  }
  if (zTop + L / 2 > 0.05) parts.push(prep(new THREE.BoxGeometry(W - 0.04, upperY0 - BOT + 0.02, zTop + L / 2).translate(0, (upperY0 + BOT) / 2, (zTop - L / 2) / 2), LIME));
  if (type === 'single') {
    // battery / aircon pods on the roof
    parts.push(prep(new RoundedBoxGeometry(W - 0.5, 0.26, 4.2, 2, 0.08).translate(0, H + 0.12, 2.6), LIME));
    parts.push(prep(new RoundedBoxGeometry(W - 0.6, 0.22, 3.0, 2, 0.08).translate(0, H + 0.1, -2.6), LIME));
  } else {
    parts.push(prep(new RoundedBoxGeometry(W - 0.8, 0.14, 2.2, 2, 0.05).translate(0, H + 0.06, -3.2), LIME));
  }
  // mirrors on stalks (Singapore: both sides, "rabbit ear" style)
  for (const sx of [-1, 1]) {
    parts.push(prep(new THREE.BoxGeometry(0.05, 0.05, 0.45).translate(sx * (W / 2 - 0.05), H - 0.55, L / 2 + 0.2), '#16181a'));
    parts.push(prep(new THREE.BoxGeometry(0.12, 0.5, 0.08).translate(sx * (W / 2 - 0.02), H - 0.85, L / 2 + 0.42), '#16181a'));
  }
  g = mergeGeometries(parts)!;
  bodyGeos.set(type, g);
  return g;
}

function getWheel() {
  if (wheelGeo) return wheelGeo;
  const parts = [
    prep(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.3, 20).rotateZ(Math.PI / 2), '#141414'),
    prep(new THREE.CylinderGeometry(0.31, 0.31, 0.31, 16).rotateZ(Math.PI / 2), '#c4c9ce'),
    prep(new THREE.CylinderGeometry(0.17, 0.2, 0.34, 10).rotateZ(Math.PI / 2), '#8a9097'),
    prep(new THREE.CylinderGeometry(0.07, 0.07, 0.37, 8).rotateZ(Math.PI / 2), '#2b2f33'),
  ];
  // wheel nuts
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push(prep(new THREE.BoxGeometry(0.36, 0.035, 0.035).translate(0, Math.cos(a) * 0.12, Math.sin(a) * 0.12), '#3a3f45'));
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
  const { L, W, H, axles } = BUS_DIMS[type];
  paintMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.12 });
  wheelMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 });
  wellMat ??= paintMat;
  const group = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  add(bodyGeo(type), paintMat, true);
  const sideH = H - BOT - 0.02;
  const sideGeo = new THREE.PlaneGeometry(L, sideH);
  const kerb = add(sideGeo, sideMaterial(type, true));
  kerb.rotation.y = Math.PI / 2;
  kerb.position.set(W / 2 + 0.005, BOT + sideH / 2, 0);
  const off = add(sideGeo, sideMaterial(type, false));
  off.rotation.y = -Math.PI / 2;
  off.position.set(-W / 2 - 0.005, BOT + sideH / 2, 0);
  const endGeo = new THREE.PlaneGeometry(W - 0.12, sideH);
  const front = add(endGeo, frontMaterial(type, route, plate));
  front.position.set(0, BOT + sideH / 2, L / 2 + 0.006);
  const rear = add(endGeo, rearMaterial(type, route, plate));
  rear.rotation.y = Math.PI;
  rear.position.set(0, BOT + sideH / 2, -L / 2 - 0.006);

  const wheels: THREE.Object3D[] = [];
  const wg = getWheel();
  for (const z of axles) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wg, wheelMat);
      w.castShadow = true;
      w.position.set(sx * (W / 2 - 0.2), WHEEL_R, z);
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
