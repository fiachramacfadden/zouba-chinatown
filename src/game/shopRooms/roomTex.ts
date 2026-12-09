// Surfaces painted in code for the shop rooms: old coffee-shop floors (mosaic, terrazzo, cement tile) with
// matching normal and roughness maps, and the shared decal atlas every room draws its printed matter from
// (menu boards, clock, calendar, licences, labels, contact-shadow blobs). All original work: nothing here
// is traced or sampled from a photo. Sizes halve on the low tier.
import * as THREE from 'three';
import { releaseAfterUpload } from '../gpuMemory';
import { RoomAtlas, CN_FONT, EN_FONT, type AtlasRegion } from '../../interiors/kit';
import { KOPITIAM_DISHES, KOPITIAM_DRINKS } from '../../food/boards';

const lowTier = () => typeof location !== 'undefined' && /[?&](tier|gfx)=low\b/.test(location.search);

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

export interface SurfaceSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  /** mean albedo, for the simplified room */
  mean: string;
}

/** Tangent-space normal map from a height canvas (white = high), wrapping at the edges. */
function normalFromHeight(h: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = h.width, hh = h.height;
  const src = h.getContext('2d')!.getImageData(0, 0, w, hh).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = hh;
  const g = out.getContext('2d')!;
  const img = g.createImageData(w, hh);
  const H = (x: number, y: number) => src[(((y + hh) % hh) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < hh; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = 1 / Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = (-dx * l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy * l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return out;
}

function texOf(c: HTMLCanvasElement, srgb: boolean) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  // painted once and shared by every room: the canvas goes once it is on the GPU (nothing disposes these)
  releaseAfterUpload(t);
  return t;
}

function cv(n: number) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return { c, g: c.getContext('2d')! };
}

export type FloorKind = 'mosaic' | 'terrazzo' | 'cement';
/** Mean albedo of each floor (the simplified room and the far card use it without painting the texture). */
export const FLOOR_MEAN: Record<FloorKind, string> = { mosaic: '#b9ab90', terrazzo: '#a9a999', cement: '#a5ad9c' };
const floors = new Map<FloorKind, SurfaceSet>();

/**
 * Coffee-shop floors, one repeat = 1.2 m:
 *  mosaic    25 mm unglazed squares in creams, ochres and browns, scattered as the old tilers laid them
 *  terrazzo  poured grey-green terrazzo with fine marble chips and brass divider strips every 0.6 m
 *  cement    200 mm cement tiles, sage and cream checker, worn along the joints
 */
export function floorSurface(kind: FloorKind): SurfaceSet {
  const hit = floors.get(kind);
  if (hit) return hit;
  const N = lowTier() ? 512 : 1024;
  const a = cv(N), r = cv(N), h = cv(N);
  const R = rng(kind.length * 31 + 7);
  const mean = FLOOR_MEAN[kind];
  if (kind === 'mosaic') {
    const n = 48; // 25 mm tiles over 1.2 m
    const s = N / n;
    const pal = ['#d9cfb8', '#cfc3a6', '#e4dccb', '#b98f5e', '#8a5a3c', '#c9a877', '#d6c7a9', '#a67c52', '#e0d6c0', '#6f4a34'];
    const wts = [5, 5, 4, 2, 1, 2, 4, 1.5, 4, 0.7];
    const tot = wts.reduce((p, q) => p + q, 0);
    a.g.fillStyle = '#8f887a'; // grout
    a.g.fillRect(0, 0, N, N);
    r.g.fillStyle = '#e6e6e6';
    r.g.fillRect(0, 0, N, N);
    h.g.fillStyle = '#404040';
    h.g.fillRect(0, 0, N, N);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let k = R() * tot, i = 0;
        while (k > wts[i]) k -= wts[i++];
        const c = new THREE.Color(pal[i]);
        const v = 0.92 + R() * 0.14;
        a.g.fillStyle = `rgb(${Math.round(Math.min(1, c.r * v) ** (1 / 2.2) * 255)},${Math.round(Math.min(1, c.g * v) ** (1 / 2.2) * 255)},${Math.round(Math.min(1, c.b * v) ** (1 / 2.2) * 255)})`;
        const gx = 1.1 + R() * 0.5, o = (R() - 0.5) * 0.6;
        a.g.fillRect(x * s + gx / 2 + o, y * s + gx / 2 - o, s - gx, s - gx);
        const rr = 105 + R() * 50;
        r.g.fillStyle = `rgb(${rr},${rr},${rr})`;
        r.g.fillRect(x * s + gx / 2 + o, y * s + gx / 2 - o, s - gx, s - gx);
        const hv = 200 + R() * 40;
        h.g.fillStyle = `rgb(${hv},${hv},${hv})`;
        h.g.fillRect(x * s + gx / 2 + o, y * s + gx / 2 - o, s - gx, s - gx);
      }
  } else if (kind === 'terrazzo') {
    a.g.fillStyle = '#a9ab9c';
    a.g.fillRect(0, 0, N, N);
    r.g.fillStyle = '#6a6a6a';
    r.g.fillRect(0, 0, N, N);
    h.g.fillStyle = '#808080';
    h.g.fillRect(0, 0, N, N);
    const chips = ['#e9e6dc', '#d9d5c6', '#77796f', '#c2b9a0', '#f3f1ea', '#8d8b7c', '#b4aa94', '#5e6058'];
    for (let i = 0; i < (N * N) / 26; i++) {
      const x = R() * N, y = R() * N, s = 0.8 + R() * R() * 5, an = R() * Math.PI;
      a.g.fillStyle = chips[Math.floor(R() * chips.length)];
      a.g.beginPath();
      a.g.ellipse(x, y, s, s * (0.45 + R() * 0.5), an, 0, Math.PI * 2);
      a.g.fill();
    }
    // brass divider strips: a 0.6 m grid
    for (const p of [0, N / 2]) {
      a.g.fillStyle = '#8c7440';
      a.g.fillRect(p - 1.2, 0, 2.4, N);
      a.g.fillRect(0, p - 1.2, N, 2.4);
      r.g.fillStyle = '#4a4a4a';
      r.g.fillRect(p - 1.2, 0, 2.4, N);
      r.g.fillRect(0, p - 1.2, N, 2.4);
      h.g.fillStyle = '#707070';
      h.g.fillRect(p - 1.5, 0, 3, N);
      h.g.fillRect(0, p - 1.5, N, 3);
    }
  } else {
    const n = 6; // 200 mm tiles
    const s = N / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dark = (x + y) % 2 === 0;
        const v = 0.94 + R() * 0.1;
        const c = new THREE.Color(dark ? '#6f8f7c' : '#e2dcc8').multiplyScalar(v);
        a.g.fillStyle = `#${c.getHexString(THREE.SRGBColorSpace)}`;
        a.g.fillRect(x * s, y * s, s, s);
        // wear: a paler scuffed middle on the dark tiles, grey traffic dirt on the pale ones
        const gr = a.g.createRadialGradient(x * s + s / 2, y * s + s / 2, s * 0.1, x * s + s / 2, y * s + s / 2, s * 0.75);
        gr.addColorStop(0, dark ? 'rgba(255,255,255,0.07)' : 'rgba(90,80,60,0.05)');
        gr.addColorStop(1, 'rgba(40,36,30,0.16)');
        a.g.fillStyle = gr;
        a.g.fillRect(x * s, y * s, s, s);
        const rr = 120 + R() * 40;
        r.g.fillStyle = `rgb(${rr},${rr},${rr})`;
        r.g.fillRect(x * s, y * s, s, s);
        h.g.fillStyle = '#d0d0d0';
        h.g.fillRect(x * s, y * s, s, s);
      }
    for (let k = 0; k <= n; k++) {
      a.g.fillStyle = '#6d675b';
      a.g.fillRect(k * s - 1.3, 0, 2.6, N);
      a.g.fillRect(0, k * s - 1.3, N, 2.6);
      r.g.fillStyle = '#e0e0e0';
      r.g.fillRect(k * s - 1.3, 0, 2.6, N);
      r.g.fillRect(0, k * s - 1.3, N, 2.6);
      h.g.fillStyle = '#505050';
      h.g.fillRect(k * s - 1.6, 0, 3.2, N);
      h.g.fillRect(0, k * s - 1.6, N, 3.2);
    }
  }
  // years of mopping: soft darker patches and a fine grain over everything
  for (let i = 0; i < 26; i++) {
    const x = R() * N, y = R() * N, rad = N * (0.05 + R() * 0.14);
    for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
      const gr = a.g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      gr.addColorStop(0, `rgba(60,52,40,${0.03 + R() * 0.05})`);
      gr.addColorStop(1, 'rgba(60,52,40,0)');
      a.g.fillStyle = gr;
      a.g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  const set: SurfaceSet = { map: texOf(a.c, true), normalMap: texOf(normalFromHeight(h.c, kind === 'terrazzo' ? 0.6 : 2.2), false), roughnessMap: texOf(r.c, false), mean };
  floors.set(kind, set);
  return set;
}

const floorMats = new Map<FloorKind, THREE.MeshStandardMaterial>();
/** Floor material: UVs are box-mapped by the builder at 1.2 m per repeat. */
export function floorMaterial(kind: FloorKind): THREE.MeshStandardMaterial {
  let m = floorMats.get(kind);
  if (!m) {
    const s = floorSurface(kind);
    m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1, metalness: 0, vertexColors: true });
    m.normalScale.set(0.7, 0.7);
    m.envMapIntensity = 0.55;
    m.name = `shoproom:floor-${kind}`;
    floorMats.set(kind, m);
  }
  return m;
}
export const FLOOR_REPEAT = 1.2;

let brushed: THREE.MeshStandardMaterial | null = null;
/**
 * Brushed stainless sheet for worktops: fine grain along u, long scratches, a few dull ring marks where cups
 * and pots stand. Box-map it at 0.6 m per repeat. Kept dielectric: under a roof a true metal has nothing bright
 * to mirror and goes black.
 */
export function brushedSteelMaterial(): THREE.MeshStandardMaterial {
  if (brushed) return brushed;
  const N = lowTier() ? 256 : 512;
  const a = cv(N), r = cv(N);
  const R = rng(4241);
  a.g.fillStyle = '#c3c8cc';
  a.g.fillRect(0, 0, N, N);
  r.g.fillStyle = '#5c5c5c';
  r.g.fillRect(0, 0, N, N);
  // the grain: thousands of hair-fine streaks of slightly different brightness, wrapping in u
  for (let i = 0; i < N * 14; i++) {
    const y = R() * N, x = R() * N, len = N * (0.15 + R() * 0.6), v = R();
    a.g.fillStyle = v < 0.5 ? `rgba(255,255,255,${0.03 + R() * 0.07})` : `rgba(40,46,52,${0.03 + R() * 0.07})`;
    r.g.fillStyle = v < 0.5 ? `rgba(40,40,40,${0.06 + R() * 0.1})` : `rgba(200,200,200,${0.06 + R() * 0.1})`;
    for (const ox of [0, -N]) {
      a.g.fillRect(x + ox, y, len, 1);
      r.g.fillRect(x + ox, y, len, 1);
    }
  }
  // a few deeper scratches across the grain, and dull rings
  for (let i = 0; i < 14; i++) {
    a.g.strokeStyle = `rgba(250,252,255,${0.1 + R() * 0.12})`;
    r.g.strokeStyle = 'rgba(215,215,215,0.5)';
    a.g.lineWidth = r.g.lineWidth = 0.8;
    const x = R() * N, y = R() * N, dx = (R() - 0.5) * N * 0.3, dy = (R() - 0.5) * N * 0.3;
    for (const g of [a.g, r.g]) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + dx, y + dy);
      g.stroke();
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = N * (0.15 + R() * 0.7), y = N * (0.15 + R() * 0.7), rad = N * (0.035 + R() * 0.03);
    a.g.strokeStyle = 'rgba(70,74,78,0.1)';
    r.g.strokeStyle = 'rgba(225,225,225,0.55)';
    a.g.lineWidth = r.g.lineWidth = N * 0.006;
    for (const g of [a.g, r.g]) {
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.stroke();
    }
  }
  brushed = new THREE.MeshStandardMaterial({ map: texOf(a.c, true), roughnessMap: texOf(r.c, false), roughness: 1, metalness: 0, vertexColors: true });
  brushed.envMapIntensity = 1.3;
  brushed.name = 'shoproom:brushed-steel';
  return brushed;
}

// ------------------------------------------------------------------ shared decal atlas

export interface RoomDecals {
  atlas: RoomAtlas;
  /** soft round shadow (alpha): under tables, chairs and anything standing on the floor */
  blob: AtlasRegion;
  /** hanging lightbox menu, three colourways: [white/red, yellow/red, green/white] */
  menu: AtlasRegion[];
  /** tall wall menu of dishes */
  dishes: AtlasRegion;
  clock: AtlasRegion;
  calendar: AtlasRegion;
  licence: AtlasRegion;
  grade: AtlasRegion;
  qr: AtlasRegion;
  /** juice dispenser labels: lemon tea, water chestnut, lime juice, barley */
  juice: AtlasRegion[];
  noSmoking: AtlasRegion;
  /** hand-written specials on fluorescent card */
  specials: AtlasRegion[];
  /** fridge header strip */
  fridge: AtlasRegion;
  tv: AtlasRegion;
  /** red paper with gold characters (fu, chu ru ping an) */
  redPaper: AtlasRegion[];
  /** loaf end / toast faces: [crust side, crumb face, kaya spread] */
  toast: AtlasRegion[];
  /** tin labels: condensed milk, evaporated milk, milo-style malt drink, tea dust (invented brands) */
  tins: AtlasRegion[];
  /** fan guard (alpha cut-out radial wires) */
  fanGuard: AtlasRegion;
  vent: AtlasRegion;
  /** a folded Chinese-language newspaper, front page up (invented masthead) */
  news: AtlasRegion;
  /** jar labels: pandan kaya, Hainanese kaya (invented brand) */
  kaya: AtlasRegion[];
  /** wrap-round labels for cans, packet drinks and bottles (invented brands): six colourways */
  drinks: AtlasRegion[];
  /** printed top and side of a tissue box */
  tissueBox: AtlasRegion;
  /** cash register keypad and display */
  till: AtlasRegion;
}

let decals: RoomDecals | null = null;

function fit(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, font: (px: number) => string, px: number) {
  g.font = font(px);
  while (px > 6 && g.measureText(text).width > maxW) {
    px -= 1;
    g.font = font(px);
  }
  g.fillText(text, x, y);
}

function paintMenu(g: CanvasRenderingContext2D, w: number, h: number, way: number) {
  const bg = ['#fbfaf3', '#ffe14a', '#0f6b43'][way], ink = ['#1a1a1a', '#1a1a1a', '#ffffff'][way], red = ['#c8141e', '#c8141e', '#ffe14a'][way];
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // header band
  g.fillStyle = way === 2 ? '#0a4a2f' : '#c8141e';
  g.fillRect(0, 0, w, h * 0.2);
  g.fillStyle = way === 2 ? '#ffe14a' : '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(h * 0.13)}px ${CN_FONT}`;
  g.fillText('饮料  DRINKS', w / 2, h * 0.105);
  // drinks in columns of 4: Chinese (big), English, price
  const list = KOPITIAM_DRINKS;
  const rows = 3, cols = Math.ceil(list.length / rows);
  const cw = (w - 24) / cols, rh = (h * 0.78) / rows;
  for (let i = 0; i < list.length; i++) {
    const [cn, en, price] = list[i];
    const c = Math.floor(i / rows), r = i % rows;
    const x = 12 + c * cw, y = h * 0.21 + r * rh;
    g.textAlign = 'left';
    g.fillStyle = red;
    fit(g, cn, x + 8, y + rh * 0.36, cw * 0.62, (px) => `800 ${px}px ${CN_FONT}`, Math.round(rh * 0.42));
    g.fillStyle = ink;
    fit(g, en, x + 8, y + rh * 0.76, cw * 0.66, (px) => `600 ${px}px ${EN_FONT}`, Math.round(rh * 0.24));
    g.textAlign = 'right';
    g.fillStyle = ink;
    g.font = `800 ${Math.round(rh * 0.34)}px ${EN_FONT}`;
    g.fillText('$' + price, x + cw - 10, y + rh * 0.5);
    if (c > 0 && r === 0) {
      g.fillStyle = way === 2 ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.18)';
      g.fillRect(x, h * 0.24, 2, h * 0.7);
    }
  }
}

function paintDishes(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#fffdf4';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8141e';
  g.fillRect(0, 0, w, h * 0.11);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(h * 0.07)}px ${CN_FONT}`;
  g.fillText('今日美食', w / 2, h * 0.058);
  const list = KOPITIAM_DISHES;
  const rh = (h * 0.87) / list.length;
  list.forEach(([cn, en, price], i) => {
    const y = h * 0.12 + i * rh;
    g.textAlign = 'left';
    g.fillStyle = '#c8141e';
    fit(g, cn, 14, y + rh * 0.36, w * 0.66, (px) => `800 ${px}px ${CN_FONT}`, Math.round(rh * 0.4));
    g.fillStyle = '#222';
    fit(g, en, 14, y + rh * 0.76, w * 0.68, (px) => `600 ${px}px ${EN_FONT}`, Math.round(rh * 0.23));
    g.textAlign = 'right';
    g.font = `800 ${Math.round(rh * 0.32)}px ${EN_FONT}`;
    g.fillText('$' + price, w - 12, y + rh * 0.5);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(10, y + rh - 1, w - 20, 1);
  });
}

function paintClock(g: CanvasRenderingContext2D, w: number) {
  const c = w / 2;
  g.clearRect(0, 0, w, w);
  g.fillStyle = '#fbfbf6';
  g.beginPath();
  g.arc(c, c, c * 0.98, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.round(w * 0.12)}px ${EN_FONT}`;
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.fillText(String(i), c + Math.sin(a) * c * 0.76, c - Math.cos(a) * c * 0.76);
  }
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, r0 = c * (i % 5 ? 0.92 : 0.89);
    g.lineWidth = i % 5 ? 1 : 2.5;
    g.strokeStyle = '#111';
    g.beginPath();
    g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0);
    g.lineTo(c + Math.sin(a) * c * 0.96, c - Math.cos(a) * c * 0.96);
    g.stroke();
  }
  // 11:05, the hour the game opens at
  const hand = (a: number, len: number, lw: number, col: string) => {
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(c - Math.sin(a) * len * 0.15, c + Math.cos(a) * len * 0.15);
    g.lineTo(c + Math.sin(a) * len, c - Math.cos(a) * len);
    g.stroke();
  };
  hand(((11 + 5 / 60) / 12) * Math.PI * 2, c * 0.48, w * 0.035, '#111');
  hand((5 / 60) * Math.PI * 2, c * 0.72, w * 0.024, '#111');
  hand((38 / 60) * Math.PI * 2, c * 0.78, w * 0.008, '#c8141e');
  g.fillStyle = '#111';
  g.beginPath();
  g.arc(c, c, w * 0.03, 0, Math.PI * 2);
  g.fill();
}

function paintCalendar(g: CanvasRenderingContext2D, w: number, h: number) {
  // the tear-off day calendar every coffee shop hangs: red cardboard back, white day sheet
  g.fillStyle = '#c41420';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffd66b';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(h * 0.1)}px ${CN_FONT}`;
  g.fillText('恭喜发财', w / 2, h * 0.09);
  g.fillStyle = '#fdfcf5';
  g.fillRect(w * 0.08, h * 0.18, w * 0.84, h * 0.78);
  g.fillStyle = '#157a3c';
  g.font = `800 ${Math.round(h * 0.06)}px ${EN_FONT}`;
  g.fillText('DECEMBER 十二月', w / 2, h * 0.24);
  g.fillStyle = '#157a3c';
  g.font = `900 ${Math.round(h * 0.4)}px ${EN_FONT}`;
  g.fillText('8', w / 2, h * 0.52);
  g.font = `800 ${Math.round(h * 0.07)}px ${CN_FONT}`;
  g.fillText('星期二 TUESDAY', w / 2, h * 0.78);
  g.fillStyle = '#333';
  g.font = `600 ${Math.round(h * 0.045)}px ${CN_FONT}`;
  g.fillText('农历十月廿九', w / 2, h * 0.88);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 5; i++) g.fillRect(w * 0.08, h * (0.955 - i * 0.004), w * 0.84, 1);
}

function paintLicence(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#f6f3ea';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2a4a7a';
  g.lineWidth = 3;
  g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#2a4a7a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(h * 0.085)}px ${EN_FONT}`;
  g.fillText('FOOD SHOP LICENCE', w / 2, h * 0.13);
  g.fillStyle = '#333';
  for (let i = 0; i < 9; i++) g.fillRect(w * 0.12, h * (0.26 + i * 0.07), w * (0.5 + ((i * 37) % 26) / 100), 2);
  g.fillStyle = '#b01b1b';
  g.beginPath();
  g.arc(w * 0.76, h * 0.8, h * 0.09, 0, Math.PI * 2);
  g.fill();
}

function paintGrade(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f7a3d';
  g.fillRect(0, 0, w, h * 0.2);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(h * 0.1)}px ${EN_FONT}`;
  g.fillText('HYGIENE GRADE', w / 2, h * 0.105);
  g.fillStyle = '#1f7a3d';
  g.font = `900 ${Math.round(h * 0.62)}px ${EN_FONT}`;
  g.fillText('A', w / 2, h * 0.6);
}

function paintQr(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#7a1fa0';
  g.fillRect(0, 0, w, h * 0.2);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(h * 0.1)}px ${EN_FONT}`;
  g.fillText('SCAN TO PAY 扫码付款', w / 2, h * 0.105, w - 10);
  const R = rng(91);
  const n = 21, s = (w * 0.7) / n, x0 = w * 0.15, y0 = h * 0.26;
  g.fillStyle = '#111';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (R() < 0.48) g.fillRect(x0 + x * s, y0 + y * s, s + 0.4, s + 0.4);
  for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    g.fillStyle = '#fff';
    g.fillRect(x0 + fx * s - 1, y0 + fy * s - 1, 7 * s + 2, 7 * s + 2);
    g.fillStyle = '#111';
    g.fillRect(x0 + fx * s, y0 + fy * s, 7 * s, 7 * s);
    g.fillStyle = '#fff';
    g.fillRect(x0 + (fx + 1) * s, y0 + (fy + 1) * s, 5 * s, 5 * s);
    g.fillStyle = '#111';
    g.fillRect(x0 + (fx + 2) * s, y0 + (fy + 2) * s, 3 * s, 3 * s);
  }
}

function paintJuice(g: CanvasRenderingContext2D, w: number, h: number, k: number) {
  const names: [string, string, string, string][] = [
    ['柠檬茶', 'Lemon Tea', '#3f8f3a', '#f2e36b'],
    ['马蹄水', 'Water Chestnut', '#6b4a2a', '#f1e3c0'],
    ['酸柑水', 'Lime Juice', '#2f8f4a', '#d9f06b'],
    ['薏米水', 'Barley', '#b98a2a', '#fbf3d6'],
  ];
  const [cn, en, c1, c2] = names[k % names.length];
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, c2);
  gr.addColorStop(1, '#ffffff');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.fillStyle = c1;
  g.beginPath();
  g.ellipse(w / 2, h * 0.3, w * 0.42, h * 0.2, -0.12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(h * 0.17)}px ${CN_FONT}`;
  g.fillText(cn, w / 2, h * 0.3);
  g.fillStyle = c1;
  fit(g, en, w / 2, h * 0.6, w - 12, (px) => `800 ${px}px ${EN_FONT}`, Math.round(h * 0.13));
  // a few fruit rounds
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? c1 : c2;
    g.strokeStyle = c1;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(w * (0.2 + i * 0.2), h * 0.83, h * 0.07, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}

function paintSpecial(g: CanvasRenderingContext2D, w: number, h: number, k: number) {
  const cards: [string, string, string, string][] = [
    // only what the order card sells (food/boards.ts): a card never advertises something you cannot order
    ['#f6ff4a', '咖啡', 'KOPI', '$1.60'],
    ['#ff8ad0', '美禄', 'MILO', '$2.20'],
    ['#7dffb0', '薏米水', 'BARLEY', '$1.80'],
    ['#ffb347', '只收现金', 'CASH ONLY', ''],
  ];
  const [bg, cn, en, pr] = cards[k % cards.length];
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8141e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fit(g, cn, w / 2, h * 0.3, w - 14, (px) => `900 ${px}px ${CN_FONT}`, Math.round(h * 0.3));
  g.fillStyle = '#111';
  fit(g, en, w / 2, h * 0.6, w - 14, (px) => `800 ${px}px ${EN_FONT}`, Math.round(h * 0.15));
  if (pr) {
    g.fillStyle = '#c8141e';
    g.font = `900 ${Math.round(h * 0.24)}px ${EN_FONT}`;
    g.fillText(pr, w / 2, h * 0.84);
  }
}

function paintTin(g: CanvasRenderingContext2D, w: number, h: number, k: number) {
  // invented brands: no real trade dress
  const tins: [string, string, string, string, string][] = [
    ['#f4f1e6', '#1f5fae', '炼奶', 'SWEETENED CREAMER', 'Dua Lembu'],
    ['#c8141e', '#ffffff', '淡奶', 'EVAPORATED', 'Kampong Gold'],
    ['#1f7a3d', '#ffe14a', '麦芽饮品', 'MALT DRINK', 'Juara'],
    ['#7a3b1c', '#ffd66b', '茶粉', 'TEA DUST', 'Bukit Teh'],
  ];
  const [bg, fg, cn, en, brand] = tins[k % tins.length];
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.fillRect(0, h * 0.06, w, h * 0.05);
  g.fillRect(0, h * 0.89, w, h * 0.05);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const cx of [w * 0.25, w * 0.75]) {
    g.fillStyle = fg;
    g.font = `900 ${Math.round(h * 0.2)}px ${EN_FONT}`;
    g.fillText(brand, cx, h * 0.3, w * 0.44);
    g.font = `900 ${Math.round(h * 0.22)}px ${CN_FONT}`;
    g.fillText(cn, cx, h * 0.55, w * 0.44);
    g.font = `700 ${Math.round(h * 0.1)}px ${EN_FONT}`;
    g.fillText(en, cx, h * 0.76, w * 0.44);
  }
}

/** The shared decal atlas, painted on first use. */
export function roomDecals(): RoomDecals {
  if (decals) return decals;
  const low = lowTier();
  const atlas = new RoomAtlas(low ? 1024 : 2048);
  const k = low ? 0.5 : 1;
  // unused area stays transparent (alpha-tested decals rely on it)
  atlas.ctx.clearRect(0, 0, atlas.size, atlas.size);
  const P = (w: number, h: number, f: (g: CanvasRenderingContext2D, w: number, h: number) => void) => atlas.paint(Math.round(w * k), Math.round(h * k), f);
  const menu = [0, 1, 2].map((way) => P(1020, 300, (g, w, h) => paintMenu(g, w, h, way)));
  const dishes = P(360, 560, paintDishes);
  const clock = P(256, 256, (g, w) => paintClock(g, w));
  const calendar = P(200, 300, paintCalendar);
  const licence = P(200, 150, paintLicence);
  const grade = P(150, 190, paintGrade);
  const qr = P(150, 190, paintQr);
  const juice = [0, 1, 2, 3].map((i) => P(160, 200, (g, w, h) => paintJuice(g, w, h, i)));
  const specials = [0, 1, 2, 3].map((i) => P(240, 160, (g, w, h) => paintSpecial(g, w, h, i)));
  const tins = [0, 1, 2, 3].map((i) => P(256, 96, (g, w, h) => paintTin(g, w, h, i)));
  const blob = P(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.62)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.3)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const noSmoking = P(128, 128, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d0141e';
    g.lineWidth = w * 0.09;
    g.beginPath();
    g.arc(w / 2, h * 0.44, w * 0.3, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(w * 0.29, h * 0.23);
    g.lineTo(w * 0.71, h * 0.65);
    g.stroke();
    g.fillStyle = '#222';
    g.fillRect(w * 0.32, h * 0.41, w * 0.3, h * 0.06);
    g.fillStyle = '#111';
    g.textAlign = 'center';
    g.font = `800 ${Math.round(h * 0.11)}px ${CN_FONT}`;
    g.fillText('禁止吸烟', w / 2, h * 0.92);
  });
  const fridge = P(360, 90, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, '#0b5fb8');
    gr.addColorStop(1, '#19a3e0');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 italic ${Math.round(h * 0.6)}px ${EN_FONT}`;
    g.fillText('冰凉 ICE COLD', w / 2, h * 0.54, w - 16);
  });
  const tv = P(320, 180, (g, w, h) => {
    // a noon variety show: soft studio colours, a lower-third caption bar
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#3b5f9a');
    gr.addColorStop(0.5, '#d8a070');
    gr.addColorStop(1, '#7a3b5a');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(245,214,190,0.95)';
    g.beginPath();
    g.ellipse(w * 0.38, h * 0.42, w * 0.07, h * 0.16, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(40,40,60,0.9)';
    g.fillRect(w * 0.27, h * 0.56, w * 0.22, h * 0.44);
    g.fillStyle = 'rgba(200,20,30,0.92)';
    g.fillRect(0, h * 0.8, w, h * 0.13);
    g.fillStyle = '#fff';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = `800 ${Math.round(h * 0.085)}px ${CN_FONT}`;
    g.fillText('午间新闻  今天天气：下午有雷阵雨', w * 0.03, h * 0.868, w * 0.94);
  });
  const redPaper = ['福', '出入平安'].map((t, i) =>
    P(i ? 96 : 160, i ? 320 : 160, (g, w, h) => {
      g.fillStyle = '#c8141e';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#f2c94c';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (i) {
        g.font = `900 ${Math.round(w * 0.7)}px ${CN_FONT}`;
        [...t].forEach((ch, j) => g.fillText(ch, w / 2, h * (0.14 + j * 0.24)));
      } else {
        g.font = `900 ${Math.round(w * 0.72)}px ${CN_FONT}`;
        g.fillText(t, w / 2, h * 0.53);
      }
    }),
  );
  const toast = [0, 1, 2].map((i) =>
    P(96, 96, (g, w, h) => {
      const R = rng(40 + i);
      g.fillStyle = i === 0 ? '#9a6a35' : i === 1 ? '#efdcae' : '#8a7a2a';
      g.fillRect(0, 0, w, h);
      for (let n = 0; n < 500; n++) {
        const v = R();
        g.fillStyle = i === 0 ? `rgba(60,30,8,${v * 0.25})` : i === 1 ? `rgba(${150 + v * 60},${100 + v * 50},40,${0.12 + v * 0.2})` : `rgba(${90 + v * 60},${110 + v * 50},20,${v * 0.3})`;
        g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3);
      }
      if (i === 1) {
        // grill marks
        g.fillStyle = 'rgba(90,50,14,0.45)';
        for (let n = 0; n < 5; n++) g.fillRect(w * 0.08, h * (0.12 + n * 0.19), w * 0.84, h * 0.045);
        g.strokeStyle = '#a8763b';
        g.lineWidth = 5;
        g.strokeRect(2, 2, w - 4, h - 4);
      }
    }),
  );
  const fanGuard = P(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#c9ccd0';
    g.lineWidth = 2;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      g.beginPath();
      g.moveTo(w / 2 + Math.cos(a) * w * 0.07, h / 2 + Math.sin(a) * h * 0.07);
      g.lineTo(w / 2 + Math.cos(a) * w * 0.49, h / 2 + Math.sin(a) * h * 0.49);
      g.stroke();
    }
    g.lineWidth = 4;
    for (const r of [0.49, 0.3]) {
      g.beginPath();
      g.arc(w / 2, h / 2, w * r, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = '#e9ebee';
    g.beginPath();
    g.arc(w / 2, h / 2, w * 0.09, 0, Math.PI * 2);
    g.fill();
  });
  const vent = P(128, 128, (g, w, h) => {
    g.fillStyle = '#8f959a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      g.fillStyle = '#2a2d30';
      g.fillRect(w * 0.06, h * (0.07 + i * 0.075), w * 0.88, h * 0.035);
      g.fillStyle = '#c4c9cd';
      g.fillRect(w * 0.06, h * (0.105 + i * 0.075), w * 0.88, h * 0.012);
    }
  });
  const news = P(300, 210, (g, w, h) => {
    const R = rng(77);
    g.fillStyle = '#e9e6dc';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#b3141d';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = `900 ${Math.round(h * 0.17)}px ${CN_FONT}`;
    g.fillText('南洋晨报', w * 0.04, h * 0.12);
    g.fillStyle = '#222';
    g.fillRect(w * 0.04, h * 0.23, w * 0.92, 2);
    g.font = `900 ${Math.round(h * 0.1)}px ${CN_FONT}`;
    g.fillText('今天下午有雷阵雨', w * 0.04, h * 0.33, w * 0.6);
    g.fillStyle = '#9aa3a8';
    g.fillRect(w * 0.66, h * 0.27, w * 0.3, h * 0.3);
    g.fillStyle = 'rgba(40,40,40,0.55)';
    for (let c = 0; c < 5; c++) for (let r = 0; r < 26; r++) {
      const y = h * 0.42 + r * (h * 0.021);
      if (c >= 3 && y < h * 0.6) continue;
      g.fillRect(w * (0.04 + c * 0.19), y, w * 0.17 * (0.7 + R() * 0.3), 1.2);
    }
  });
  atlas.texture.needsUpdate = true;
  const kaya = [0, 1].map((i) =>
    P(200, 110, (g, w, h) => {
      g.fillStyle = i ? '#f6ecd2' : '#eef4dc';
      g.fillRect(0, 0, w, h);
      g.fillStyle = i ? '#8a4a1c' : '#2f7a3d';
      g.fillRect(0, 0, w, h * 0.16);
      g.fillRect(0, h * 0.84, w, h * 0.16);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const cx of [w * 0.25, w * 0.75]) {
        fit(g, '咖椰', cx, h * 0.4, w * 0.4, (px) => `900 ${px}px ${CN_FONT}`, Math.round(h * 0.34));
        fit(g, i ? 'HAINANESE KAYA' : 'PANDAN KAYA', cx, h * 0.68, w * 0.44, (px) => `800 ${px}px ${EN_FONT}`, Math.round(h * 0.14));
      }
    }),
  );
  const drinks = [0, 1, 2, 3, 4, 5].map((i) =>
    P(192, 96, (g, w, h) => {
      // invented brands: no real trade dress
      const d: [string, string, string, string][] = [
        ['#1f7a3d', '#ffffff', '菊花茶', 'CHRYSANTHEMUM'],
        ['#f2c230', '#7a1a1a', '柠檬茶', 'LEMON TEA'],
        ['#c8141e', '#ffffff', '汽水', 'COLA'],
        ['#f4f1e6', '#1f5fae', '豆奶', 'SOYA MILK'],
        ['#e36a1c', '#ffffff', '橙汁', 'ORANGE'],
        ['#2aa1a1', '#ffffff', '100', 'ISOTONIC'],
      ];
      const [bg, fg, cn, en] = d[i];
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.globalAlpha = 0.25;
      g.beginPath();
      g.ellipse(w * 0.25, h * 0.5, w * 0.2, h * 0.42, 0, 0, Math.PI * 2);
      g.ellipse(w * 0.75, h * 0.5, w * 0.2, h * 0.42, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const cx of [w * 0.25, w * 0.75]) {
        fit(g, cn, cx, h * 0.38, w * 0.4, (px) => `900 ${px}px ${CN_FONT}`, Math.round(h * 0.36));
        fit(g, en, cx, h * 0.72, w * 0.42, (px) => `800 ${px}px ${EN_FONT}`, Math.round(h * 0.16));
      }
    }),
  );
  const tissueBox = P(180, 96, (g, w, h) => {
    g.fillStyle = '#dbe9f4';
    g.fillRect(0, 0, w, h);
    const R = rng(91);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = ['#b9d3ea', '#f4f8fb', '#9cc0e0', '#f2c9d2'][i % 4];
      g.beginPath();
      g.arc(R() * w, R() * h, h * (0.04 + R() * 0.07), 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#1f4f8a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fit(g, 'SOFT TISSUE', w / 2, h * 0.5, w * 0.8, (px) => `800 ${px}px ${EN_FONT}`, Math.round(h * 0.2));
  });
  const till = P(200, 200, (g, w, h) => {
    g.fillStyle = '#2b2d30';
    g.fillRect(0, 0, w, h);
    // display window
    g.fillStyle = '#0c1a12';
    g.fillRect(w * 0.08, h * 0.06, w * 0.84, h * 0.2);
    g.fillStyle = '#5dff9a';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.round(h * 0.14)}px "Courier New",monospace`;
    g.fillText('3.20', w * 0.88, h * 0.165);
    // keys: number pad in pale grey, a column of coloured function keys
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 6; c++) {
        g.fillStyle = c >= 4 ? ['#c8141e', '#e0a21c', '#2f7a3d', '#1f5fae', '#7a7d82'][r] : c === 3 ? '#8d9196' : '#d9dbdd';
        g.fillRect(w * (0.08 + c * 0.143), h * (0.34 + r * 0.125), w * 0.12, h * 0.1);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(w * (0.08 + c * 0.143), h * (0.34 + r * 0.125) + h * 0.085, w * 0.12, h * 0.015);
      }
  });
  decals = { atlas, blob, menu, dishes, clock, calendar, licence, grade, qr, juice, noSmoking, specials, fridge, tv, redPaper, toast, tins, fanGuard, vent, news, kaya, drinks, tissueBox, till };
  return decals;
}
