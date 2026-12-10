import { CJK_SANS, CJK_SERIF } from './signs/cjk';
import * as THREE from 'three';
import { DRINK_BOARDS, drinkBoardOf, type DrinkBoard } from '../food/boards';
import { drawDishPhoto, dishPhotosReady, onDishPhotos } from './hawker/dishPhotos';
import { atlasCanvas, atlasTexture, hasBakedAtlas, isBaking } from './ktx';

// Procedural canvas art for the hawker centre: top-down food "photos", stall lightbox
// signs and menu boards. Everything is painted with the 2D canvas API so the hall
// needs no image assets, and the same dish painters feed the signs, the menus and
// the food on the diners' tables.

// (CJK text is set in the bundled faces, signs/cjk.ts: never a system fallback)
export const CN_FONT = CJK_SANS;
export const KAI_FONT = CJK_SERIF;
export const SONG_FONT = CJK_SERIF;
export const TAMIL_FONT = '"Tamil Sangam MN","Tamil MN","Noto Sans Tamil","Latha",sans-serif';

const TAU = Math.PI * 2;

export function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * photoCanvasTex for a canvas painted once from fixed data (an atlas the bake can keep, under `name`): the baked
 * KTX2 copy when this build has one, and nothing is painted; otherwise as photoCanvasTex. In a bake run the atlas
 * is handed to the bake only once the dish photos are in, so it is never kept without them.
 */
export function photoAtlasTex(name: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  if (hasBakedAtlas(name)) {
    const t = atlasTexture(atlasCanvas(name, w, h));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const into = (t: THREE.CanvasTexture) => {
    const c = atlasCanvas(name, w, h);
    draw(c.getContext('2d')!);
    t.image = c;
    (t.source as any).dataReady = true;
    t.needsUpdate = true;
    if (isBaking()) t.userData.zbBakeKeep = true; // as atlasTexture: kept for the bake script to read
  };
  // (painted at once without the photos if they are not in yet; the atlas canvas takes over when they are)
  const t = dishPhotosReady() ? canvasTex(1, 1, () => {}) : canvasTex(w, h, draw);
  if (dishPhotosReady()) into(t);
  else onDishPhotos(() => into(t));
  return t;
}

/** Canvases that show dish photos and were painted before the photos arrived: repainted once they do. */
const photoRepaints: { tex: THREE.CanvasTexture; w: number; h: number; draw: (g: CanvasRenderingContext2D) => void }[] = [];
onDishPhotos(() => {
  for (const r of photoRepaints.splice(0)) {
    const c = document.createElement('canvas');
    c.width = r.w;
    c.height = r.h;
    r.draw(c.getContext('2d')!);
    r.tex.image = c;
    (r.tex.source as any).dataReady = true;
    r.tex.needsUpdate = true;
  }
});
/** canvasTex for art that draws dish photos (menus, signs, the table food atlas). */
export function photoCanvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const t = canvasTex(w, h, draw);
  if (!dishPhotosReady()) photoRepaints.push({ tex: t, w, h, draw });
  return t;
}

export function shade(hex: string, amt: number): string {
  const c = new THREE.Color(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255 + amt)));
  return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`;
}

// ------------------------------------------------------------------
// Dishes
// ------------------------------------------------------------------
export type DishKind =
  | 'chicken_rice' | 'roast_meat_rice' | 'char_kway_teow' | 'fishball_mee' | 'wanton_mee' | 'porridge'
  | 'popiah' | 'oyster_cake' | 'carrot_cake_white' | 'carrot_cake_black' | 'rojak' | 'laksa' | 'prawn_mee'
  | 'bak_chor_mee' | 'fish_soup' | 'economic_rice' | 'braised_duck' | 'yong_tau_foo' | 'hokkien_mee'
  | 'chwee_kueh' | 'fried_rice' | 'chee_cheong_fun' | 'curry_noodle' | 'ban_mian' | 'kway_chap' | 'orh_luak'
  | 'nasi_lemak' | 'mee_rebus' | 'mee_soto' | 'nasi_padang' | 'satay' | 'mee_goreng' | 'mee_siam'
  | 'ayam_penyet' | 'roti_john' | 'prata' | 'thosai' | 'biryani' | 'murtabak' | 'indian_rojak'
  | 'sup_kambing' | 'chapati' | 'teh_tarik' | 'kopi' | 'sugarcane' | 'coconut' | 'cans' | 'bandung'
  | 'lime_juice' | 'barley' | 'ice_kachang' | 'chendol' | 'tau_suan' | 'tau_huay' | 'chicken_chop'
  | 'fish_chips' | 'spaghetti' | 'kaya_toast' | 'fritters';

type G = CanvasRenderingContext2D;

function circ(g: G, x: number, y: number, r: number, fill: string | CanvasGradient) {
  g.beginPath();
  g.arc(x, y, Math.max(0.1, r), 0, TAU);
  g.fillStyle = fill;
  g.fill();
}
function ell(g: G, x: number, y: number, rx: number, ry: number, rot: number, fill: string | CanvasGradient) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  g.fillStyle = fill;
  g.fill();
}
function blob(g: G, x: number, y: number, r: number, fill: string, rnd: () => number, j = 0.3, n = 9) {
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (1 - j / 2 + rnd() * j);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
function clipCircle(g: G, x: number, y: number, r: number) {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.clip();
}
/** Scatter `n` small pieces inside a disc. */
function scatter(g: G, x: number, y: number, r: number, n: number, rnd: () => number, draw: (px: number, py: number, a: number) => void) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const d = Math.sqrt(rnd()) * r;
    draw(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd() * TAU);
  }
}
function dots(g: G, x: number, y: number, r: number, n: number, size: number, cols: string[], rnd: () => number) {
  scatter(g, x, y, r, n, rnd, (px, py, a) => ell(g, px, py, size * (0.7 + rnd() * 0.6), size * (0.5 + rnd() * 0.4), a, cols[Math.floor(rnd() * cols.length)]));
}
function noodles(g: G, x: number, y: number, r: number, n: number, width: number, cols: string[], rnd: () => number, curl = 1) {
  g.save();
  clipCircle(g, x, y, r);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const d = Math.sqrt(rnd()) * r;
    const sx = x + Math.cos(a) * d;
    const sy = y + Math.sin(a) * d;
    const L = r * (0.5 + rnd() * 0.8);
    const b = rnd() * TAU;
    g.beginPath();
    g.moveTo(sx, sy);
    g.bezierCurveTo(
      sx + Math.cos(b) * L * 0.5 + (rnd() - 0.5) * r * curl,
      sy + Math.sin(b) * L * 0.5 + (rnd() - 0.5) * r * curl,
      sx + Math.cos(b) * L * 0.8 + (rnd() - 0.5) * r * curl,
      sy + Math.sin(b) * L * 0.8 + (rnd() - 0.5) * r * curl,
      sx + Math.cos(b) * L,
      sy + Math.sin(b) * L
    );
    g.strokeStyle = cols[i % cols.length];
    g.lineWidth = width * (0.8 + rnd() * 0.4);
    g.stroke();
  }
  g.restore();
}
function plate(g: G, x: number, y: number, r: number, body = '#fbfaf6', rim?: string) {
  circ(g, x + r * 0.05, y + r * 0.07, r * 1.01, 'rgba(0,0,0,0.28)');
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  gr.addColorStop(0, body);
  gr.addColorStop(1, shade(body, -28));
  circ(g, x, y, r, gr);
  if (rim) {
    g.lineWidth = r * 0.07;
    g.strokeStyle = rim;
    g.beginPath();
    g.arc(x, y, r * 0.9, 0, TAU);
    g.stroke();
  }
  g.lineWidth = Math.max(1, r * 0.02);
  g.strokeStyle = 'rgba(0,0,0,0.08)';
  g.beginPath();
  g.arc(x, y, r * 0.78, 0, TAU);
  g.stroke();
}
/** Bowl seen from above; returns the inner (contents) radius. */
function bowl(g: G, x: number, y: number, r: number, body = '#f3f1ea', rim?: string): number {
  circ(g, x + r * 0.06, y + r * 0.08, r, 'rgba(0,0,0,0.3)');
  const gr = g.createRadialGradient(x + r * 0.2, y + r * 0.2, r * 0.6, x, y, r);
  gr.addColorStop(0, body);
  gr.addColorStop(1, shade(body, -35));
  circ(g, x, y, r, gr);
  if (rim) {
    g.lineWidth = r * 0.06;
    g.strokeStyle = rim;
    g.beginPath();
    g.arc(x, y, r * 0.93, 0, TAU);
    g.stroke();
  }
  return r * 0.84;
}
function liquid(g: G, x: number, y: number, r: number, col: string, rnd: () => number, oil?: string) {
  const gr = g.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.1, x, y, r);
  gr.addColorStop(0, shade(col, 22));
  gr.addColorStop(1, shade(col, -22));
  circ(g, x, y, r, gr);
  if (oil) dots(g, x, y, r * 0.9, Math.round(r * 0.6), r * 0.05, [oil], rnd);
}
function rice(g: G, x: number, y: number, r: number, rnd: () => number, col = '#f6f2e4') {
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.6, col);
  gr.addColorStop(1, shade(col, -40));
  circ(g, x, y, r, gr);
  dots(g, x, y, r * 0.9, Math.round(r * 1.4), r * 0.06, ['rgba(255,255,255,0.9)', 'rgba(200,190,160,0.5)'], rnd);
}
function friedEgg(g: G, x: number, y: number, r: number, rnd: () => number) {
  blob(g, x, y, r, '#fbf8ee', rnd, 0.35, 11);
  g.lineWidth = r * 0.1;
  g.strokeStyle = 'rgba(170,110,40,0.55)';
  g.stroke();
  const gr = g.createRadialGradient(x - r * 0.1, y - r * 0.1, 0, x, y, r * 0.38);
  gr.addColorStop(0, '#ffd34a');
  gr.addColorStop(1, '#f29a12');
  circ(g, x + r * 0.08, y, r * 0.36, gr);
}
function halfEgg(g: G, x: number, y: number, r: number, rot = 0, yolk = '#f3a51b') {
  ell(g, x, y, r, r * 0.72, rot, '#fbfaf3');
  ell(g, x, y, r * 0.5, r * 0.42, rot, yolk);
}
function cucumber(g: G, x: number, y: number, r: number) {
  circ(g, x, y, r, '#3f7a2a');
  circ(g, x, y, r * 0.84, '#d8eeb0');
  circ(g, x, y, r * 0.4, '#bcd98a');
}
function greensLeaf(g: G, x: number, y: number, s: number, a: number, col = '#3e8f2d') {
  ell(g, x, y, s, s * 0.45, a, col);
  g.strokeStyle = shade(col, 50);
  g.lineWidth = Math.max(1, s * 0.12);
  g.beginPath();
  g.moveTo(x - Math.cos(a) * s * 0.9, y - Math.sin(a) * s * 0.9);
  g.lineTo(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9);
  g.stroke();
}
function slices(g: G, x: number, y: number, len: number, wid: number, n: number, a: number, meat: string, edge: string) {
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * wid * 0.72;
    const px = x + Math.cos(a + Math.PI / 2) * o;
    const py = y + Math.sin(a + Math.PI / 2) * o;
    ell(g, px, py, len / 2, wid / 2, a, edge);
    ell(g, px - Math.sin(a) * wid * 0.08, py + Math.cos(a) * wid * 0.08, len / 2 - 1, wid / 2 - wid * 0.16, a, meat);
  }
}
function prawn(g: G, x: number, y: number, s: number, a: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.lineCap = 'round';
  g.strokeStyle = '#f08a5a';
  g.lineWidth = s * 0.55;
  g.beginPath();
  g.arc(0, 0, s, Math.PI * 0.1, Math.PI * 1.25);
  g.stroke();
  g.strokeStyle = '#ffd0b0';
  g.lineWidth = s * 0.15;
  g.stroke();
  g.restore();
}
function chilliSauceDish(g: G, x: number, y: number, r: number, sauce = '#c9301c') {
  circ(g, x + 1, y + 2, r, 'rgba(0,0,0,0.25)');
  circ(g, x, y, r, '#f5f3ee');
  circ(g, x, y, r * 0.72, sauce);
  circ(g, x - r * 0.2, y - r * 0.2, r * 0.18, 'rgba(255,255,255,0.35)');
}
function glassTop(g: G, x: number, y: number, r: number, drink: string, rnd: () => number, ice = true) {
  circ(g, x + r * 0.05, y + r * 0.08, r, 'rgba(0,0,0,0.22)');
  circ(g, x, y, r, 'rgba(230,240,245,0.9)');
  liquid(g, x, y, r * 0.88, drink, rnd);
  if (ice) for (let i = 0; i < 4; i++) {
    const a = rnd() * TAU;
    const d = rnd() * r * 0.45;
    g.save();
    g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
    g.rotate(rnd() * TAU);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(-r * 0.17, -r * 0.17, r * 0.34, r * 0.34);
    g.restore();
  }
  g.lineWidth = r * 0.07;
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.beginPath();
  g.arc(x, y, r * 0.95, Math.PI * 1.05, Math.PI * 1.6);
  g.stroke();
}
function straw(g: G, x: number, y: number, r: number, col: string) {
  g.lineCap = 'round';
  g.strokeStyle = col;
  g.lineWidth = r * 0.12;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + r * 0.9, y - r * 0.7);
  g.stroke();
}
function bananaLeaf(g: G, x: number, y: number, r: number, rnd: () => number) {
  g.save();
  clipCircle(g, x, y, r);
  const gr = g.createLinearGradient(x - r, y - r, x + r, y + r);
  gr.addColorStop(0, '#2f7d32');
  gr.addColorStop(1, '#1d5a22');
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.strokeStyle = 'rgba(160,210,120,0.35)';
  g.lineWidth = Math.max(1, r * 0.015);
  for (let i = -12; i <= 12; i++) {
    g.beginPath();
    g.moveTo(x - r, y + i * r * 0.09 - r * 0.3);
    g.lineTo(x + r, y + i * r * 0.09 + r * 0.3);
    g.stroke();
  }
  g.strokeStyle = 'rgba(200,230,150,0.6)';
  g.lineWidth = r * 0.04;
  g.beginPath();
  g.moveTo(x - r, y - r * 0.3 - rnd() * 2);
  g.lineTo(x + r, y + r * 0.3);
  g.stroke();
  g.restore();
}
function sambal(g: G, x: number, y: number, r: number, rnd: () => number) {
  blob(g, x, y, r, '#a3200f', rnd, 0.35);
  dots(g, x, y, r * 0.8, 10, r * 0.12, ['#d8401f', '#7c1508', 'rgba(255,180,120,0.5)'], rnd);
}
function ikanBilis(g: G, x: number, y: number, r: number, rnd: () => number) {
  scatter(g, x, y, r, 18, rnd, (px, py, a) => ell(g, px, py, r * 0.22, r * 0.05, a, rnd() < 0.5 ? '#a8742e' : '#c79145'));
  dots(g, x, y, r, 10, r * 0.09, ['#d6a466', '#b27a3a'], rnd); // peanuts
}
function crispyChicken(g: G, x: number, y: number, r: number, rnd: () => number, col = '#b8651f') {
  blob(g, x, y, r, shade(col, -25), rnd, 0.3);
  blob(g, x - r * 0.05, y - r * 0.05, r * 0.88, col, rnd, 0.35);
  dots(g, x, y, r * 0.8, 26, r * 0.08, [shade(col, 35), shade(col, -30), '#e0a04a'], rnd);
}
function skewers(g: G, x: number, y: number, r: number, n: number, rnd: () => number) {
  for (let i = 0; i < n; i++) {
    const a = -0.6 + (i / Math.max(1, n - 1)) * 1.2 + Math.PI * 0.95;
    const bx = x + Math.cos(a) * r * 0.85;
    const by = y + Math.sin(a) * r * 0.85;
    const ex = x - Math.cos(a) * r * 0.55;
    const ey = y - Math.sin(a) * r * 0.55;
    g.strokeStyle = '#d9b57a';
    g.lineWidth = r * 0.035;
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(ex, ey);
    g.stroke();
    for (let k = 0; k < 4; k++) {
      const t = 0.32 + k * 0.17;
      const px = bx + (ex - bx) * t;
      const py = by + (ey - by) * t;
      blob(g, px, py, r * 0.085, rnd() < 0.5 ? '#8a3f14' : '#a8541c', rnd, 0.4, 7);
      circ(g, px - r * 0.02, py - r * 0.02, r * 0.03, 'rgba(240,170,80,0.6)');
    }
  }
}
function fries(g: G, x: number, y: number, r: number, n: number, rnd: () => number) {
  scatter(g, x, y, r, n, rnd, (px, py, a) => {
    g.save();
    g.translate(px, py);
    g.rotate(a);
    g.fillStyle = rnd() < 0.3 ? '#e2a53a' : '#f3c75a';
    g.fillRect(-r * 0.35, -r * 0.05, r * 0.7, r * 0.1);
    g.restore();
  });
}
function crepeTexture(g: G, x: number, y: number, rx: number, ry: number, a: number, col: string, rnd: () => number) {
  ell(g, x, y, rx, ry, a, shade(col, -30));
  ell(g, x, y, rx * 0.95, ry * 0.88, a, col);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  for (let i = 0; i < 40; i++) {
    const px = (rnd() - 0.5) * rx * 1.7;
    const py = (rnd() - 0.5) * ry * 1.5;
    if ((px * px) / (rx * rx) + (py * py) / (ry * ry) > 0.8) continue;
    ell(g, px, py, rx * 0.06 * (0.5 + rnd()), ry * 0.05 * (0.5 + rnd()), rnd() * 3, rnd() < 0.6 ? shade(col, -45) : shade(col, 30));
  }
  g.restore();
}

/** Paints one dish, seen from above, centred on (x, y) inside radius r. */
export function paintDish(g: G, kind: DishKind, x: number, y: number, r: number, seed = 1) {
  {
    g.save();
    clipCircle(g, x, y, r);
    const ok = drawDishPhoto(g, kind, x - r, y - r, r * 2, r * 2, 1.06);
    g.restore();
    if (ok) return;
  }
  const rnd = rand(seed * 7919 + kind.length * 131 + 17);
  g.save();
  switch (kind) {
    case 'chicken_rice':
    case 'roast_meat_rice': {
      plate(g, x, y, r, '#fbfaf6', kind === 'chicken_rice' ? '#7bb6d9' : '#d88a3a');
      rice(g, x - r * 0.3, y + r * 0.05, r * 0.42, rnd, kind === 'chicken_rice' ? '#f3e9c6' : '#f6f2e4');
      if (kind === 'chicken_rice') {
        slices(g, x + r * 0.25, y - r * 0.05, r * 0.62, r * 0.2, 5, 1.2, '#f6e2ae', '#f2d27a');
        g.strokeStyle = 'rgba(110,60,20,0.6)';
        g.lineWidth = r * 0.03;
        for (let i = 0; i < 4; i++) {
          g.beginPath();
          g.moveTo(x + r * (0.05 + i * 0.1), y - r * 0.3);
          g.quadraticCurveTo(x + r * (0.15 + i * 0.1), y, x + r * (0.1 + i * 0.1), y + r * 0.25);
          g.stroke();
        }
        dots(g, x + r * 0.25, y - r * 0.05, r * 0.3, 10, r * 0.03, ['#3e8f2d'], rnd);
      } else {
        slices(g, x + r * 0.28, y - r * 0.12, r * 0.55, r * 0.19, 4, 1.1, '#a8331f', '#5e1608');
        slices(g, x + r * 0.15, y + r * 0.35, r * 0.45, r * 0.16, 3, 0.2, '#f1dcc0', '#9a4a1c');
      }
      for (let i = 0; i < 3; i++) cucumber(g, x - r * 0.45 + i * r * 0.18, y + r * 0.6, r * 0.11);
      chilliSauceDish(g, x - r * 0.55, y - r * 0.55, r * 0.16);
      break;
    }
    case 'char_kway_teow':
    case 'mee_goreng':
    case 'hokkien_mee':
    case 'mee_siam': {
      const base = kind === 'char_kway_teow' ? '#5b3518' : kind === 'mee_goreng' ? '#c2531f' : kind === 'mee_siam' ? '#d98a6a' : '#e6cf8a';
      const strand = kind === 'char_kway_teow' ? ['#6e4220', '#4a2a12', '#8a5a2c'] : kind === 'mee_goreng' ? ['#d8692a', '#b44418', '#e8873c'] : kind === 'mee_siam' ? ['#e6a080', '#d07658', '#f2c0a0'] : ['#f0d27a', '#f7f0dc', '#e0bc5a'];
      if (kind === 'char_kway_teow' && seed % 2 === 0) bananaLeaf(g, x, y, r, rnd);
      else plate(g, x, y, r, '#fbfaf6', kind === 'mee_goreng' ? '#2f8f5a' : undefined);
      blob(g, x, y, r * 0.66, base, rnd, 0.25, 12);
      noodles(g, x, y, r * 0.64, 40, kind === 'char_kway_teow' ? r * 0.07 : r * 0.035, strand, rnd);
      if (kind === 'char_kway_teow') {
        scatter(g, x, y, r * 0.5, 7, rnd, (px, py) => { circ(g, px, py, r * 0.06, '#b8463a'); circ(g, px + 1, py, r * 0.025, '#f0d0c0'); });
        noodles(g, x, y, r * 0.55, 10, r * 0.02, ['#f3eee0'], rnd, 0.3);
        dots(g, x, y, r * 0.55, 8, r * 0.05, ['#7a2a18'], rnd);
      } else if (kind === 'hokkien_mee') {
        for (let i = 0; i < 3; i++) prawn(g, x + (rnd() - 0.5) * r * 0.6, y + (rnd() - 0.5) * r * 0.6, r * 0.12, rnd() * 6);
        scatter(g, x, y, r * 0.45, 4, rnd, (px, py) => { g.strokeStyle = '#faf6ee'; g.lineWidth = r * 0.04; g.beginPath(); g.arc(px, py, r * 0.06, 0, TAU); g.stroke(); });
        circ(g, x + r * 0.6, y - r * 0.5, r * 0.12, '#6fae2c');
        circ(g, x + r * 0.6, y - r * 0.5, r * 0.08, '#c9e27a');
        sambal(g, x - r * 0.62, y + r * 0.45, r * 0.13, rnd);
      } else {
        halfEgg(g, x + r * 0.2, y - r * 0.15, r * 0.16, 0.4);
        dots(g, x, y, r * 0.55, 10, r * 0.05, ['#3e8f2d', '#d63a22'], rnd);
        circ(g, x - r * 0.55, y - r * 0.5, r * 0.11, '#7cb342');
      }
      break;
    }
    case 'fishball_mee':
    case 'bak_chor_mee':
    case 'wanton_mee': {
      plate(g, x, y, r, '#fbfaf6', kind === 'wanton_mee' ? '#c43a2a' : '#4a86c5');
      const noodleCol = kind === 'wanton_mee' ? ['#e8c35a', '#f1d47a', '#d6ab40'] : ['#f0cf6a', '#e6bc4c', '#f7df92'];
      blob(g, x, y, r * 0.62, '#d9a845', rnd, 0.2);
      noodles(g, x, y, r * 0.6, 50, kind === 'wanton_mee' ? r * 0.025 : r * 0.05, noodleCol, rnd);
      dots(g, x, y, r * 0.5, 14, r * 0.05, ['#b83a1c', '#8a2a14'], rnd);
      if (kind === 'fishball_mee') {
        scatter(g, x, y, r * 0.45, 5, rnd, (px, py) => {
          const gr = g.createRadialGradient(px - r * 0.03, py - r * 0.03, 0, px, py, r * 0.11);
          gr.addColorStop(0, '#ffffff');
          gr.addColorStop(1, '#d8d4c8');
          circ(g, px, py, r * 0.1, gr);
        });
        slices(g, x - r * 0.2, y + r * 0.3, r * 0.3, r * 0.1, 3, 0.4, '#fdf6ee', '#e9b0a0');
      } else if (kind === 'bak_chor_mee') {
        dots(g, x, y, r * 0.4, 30, r * 0.05, ['#8a6a58', '#6e5040'], rnd);
        scatter(g, x, y, r * 0.4, 4, rnd, (px, py, a) => ell(g, px, py, r * 0.1, r * 0.06, a, '#3a2416'));
        dots(g, x, y, r * 0.5, 8, r * 0.04, ['#f3e2b0'], rnd);
      } else {
        slices(g, x + r * 0.2, y - r * 0.15, r * 0.4, r * 0.15, 4, 0.9, '#d47864', '#8e1a12');
        for (let i = 0; i < 3; i++) greensLeaf(g, x - r * 0.3 + i * r * 0.12, y + r * 0.35, r * 0.18, 1.2 + i * 0.2);
        dots(g, x - r * 0.4, y - r * 0.3, r * 0.1, 6, r * 0.04, ['#9cbf3c'], rnd);
      }
      greensLeaf(g, x - r * 0.45, y - r * 0.1, r * 0.2, 0.3, '#5aa83a');
      break;
    }
    case 'laksa':
    case 'prawn_mee':
    case 'curry_noodle':
    case 'mee_rebus':
    case 'mee_soto':
    case 'fish_soup':
    case 'ban_mian':
    case 'yong_tau_foo':
    case 'sup_kambing':
    case 'kway_chap': {
      const soupCol: Record<string, string> = {
        laksa: '#d9772e', prawn_mee: '#a7502a', curry_noodle: '#d8992e', mee_rebus: '#a5652a', mee_soto: '#d9b55c',
        fish_soup: '#ece2c6', ban_mian: '#d9c79a', yong_tau_foo: '#cfc092', sup_kambing: '#6a3a1c', kway_chap: '#4f3018',
      };
      const bowlBody = kind === 'mee_soto' || kind === 'mee_rebus' || kind === 'sup_kambing' ? '#f2efe6' : kind === 'laksa' ? '#efe6d6' : '#f5f3ee';
      const ir = bowl(g, x, y, r, bowlBody, kind === 'laksa' || kind === 'prawn_mee' ? '#2d5b9a' : kind === 'mee_soto' ? '#2f7d4a' : '#b23a2a');
      const oil = kind === 'laksa' || kind === 'prawn_mee' ? 'rgba(230,80,30,0.55)' : kind === 'curry_noodle' ? 'rgba(230,140,40,0.5)' : 'rgba(255,240,200,0.35)';
      liquid(g, x, y, ir, soupCol[kind], rnd, oil);
      if (kind !== 'sup_kambing' && kind !== 'yong_tau_foo') {
        const nc = kind === 'laksa' || kind === 'fish_soup' ? ['#f4efe0', '#e8e0c8'] : kind === 'kway_chap' ? ['#efe6d0', '#d8cdb0'] : ['#efcd62', '#e2b84a', '#f5dc8a'];
        noodles(g, x, y, ir * 0.7, 26, kind === 'kway_chap' || kind === 'ban_mian' ? r * 0.08 : r * 0.035, nc, rnd);
      }
      if (kind === 'laksa' || kind === 'prawn_mee') {
        for (let i = 0; i < 3; i++) prawn(g, x + (rnd() - 0.5) * ir, y + (rnd() - 0.5) * ir, r * 0.11, rnd() * 6);
        slices(g, x - ir * 0.3, y + ir * 0.35, r * 0.25, r * 0.12, 3, 0.3, '#fbf6ee', '#e46a6a');
        if (kind === 'laksa') { sambal(g, x + ir * 0.4, y - ir * 0.4, r * 0.12, rnd); dots(g, x, y, ir * 0.6, 10, r * 0.035, ['#4a8a2a'], rnd); }
        else for (let i = 0; i < 3; i++) greensLeaf(g, x - ir * 0.4 + i * r * 0.1, y - ir * 0.3, r * 0.15, 2.2, '#3a7a26');
      } else if (kind === 'mee_rebus') {
        halfEgg(g, x + ir * 0.3, y - ir * 0.2, r * 0.17, 0.3);
        dots(g, x, y, ir * 0.6, 8, r * 0.05, ['#4f9a2c'], rnd);
        circ(g, x - ir * 0.4, y - ir * 0.4, r * 0.1, '#8fbf3c');
        circ(g, x - ir * 0.4, y - ir * 0.4, r * 0.065, '#e8f0a0');
        dots(g, x, y, ir * 0.7, 14, r * 0.035, ['#7a4a1c'], rnd);
        scatter(g, x - ir * 0.2, y + ir * 0.3, ir * 0.2, 4, rnd, (px, py) => g.fillRect(px, py, r * 0.08, r * 0.08));
      } else if (kind === 'mee_soto') {
        noodles(g, x, y, ir * 0.5, 16, r * 0.02, ['#f8f0dc'], rnd, 0.4);
        dots(g, x, y, ir * 0.6, 14, r * 0.04, ['#5aa53a', '#9a5a1c'], rnd);
        chilliSauceDish(g, x + ir * 0.75, y - ir * 0.75, r * 0.13, '#4a1a0a');
      } else if (kind === 'curry_noodle') {
        scatter(g, x, y, ir * 0.5, 5, rnd, (px, py) => blob(g, px, py, r * 0.1, rnd() < 0.5 ? '#c78a40' : '#e7c070', rnd));
        scatter(g, x, y, ir * 0.5, 3, rnd, (px, py) => blob(g, px, py, r * 0.09, '#8a5a24', rnd));
      } else if (kind === 'fish_soup' || kind === 'ban_mian') {
        slices(g, x + ir * 0.1, y - ir * 0.1, r * 0.3, r * 0.13, 4, 0.5, '#fbfaf4', '#e8dccc');
        if (kind === 'fish_soup') scatter(g, x, y, ir * 0.5, 3, rnd, (px, py) => { circ(g, px, py, r * 0.08, '#d8402a'); circ(g, px, py, r * 0.05, '#f0705a'); });
        else friedEgg(g, x - ir * 0.3, y + ir * 0.2, r * 0.17, rnd);
        for (let i = 0; i < 3; i++) greensLeaf(g, x - ir * 0.4, y - ir * 0.3 + i * r * 0.1, r * 0.16, 0.5, '#2e7a26');
        dots(g, x, y, ir * 0.6, 8, r * 0.04, ['#b8946a'], rnd);
      } else if (kind === 'yong_tau_foo') {
        scatter(g, x, y, ir * 0.6, 7, rnd, (px, py, a) => {
          const k = Math.floor(rnd() * 4);
          if (k === 0) { g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = '#fbf7ea'; g.fillRect(-r * 0.09, -r * 0.09, r * 0.18, r * 0.18); g.restore(); }
          else if (k === 1) { circ(g, px, py, r * 0.1, '#3f8a2a'); circ(g, px, py, r * 0.05, '#d8e8a8'); }
          else if (k === 2) circ(g, px, py, r * 0.09, '#f0ece0');
          else blob(g, px, py, r * 0.1, '#c48a3a', rnd);
        });
      } else if (kind === 'sup_kambing') {
        scatter(g, x, y, ir * 0.55, 6, rnd, (px, py) => blob(g, px, py, r * 0.1, '#4a2410', rnd));
        dots(g, x, y, ir * 0.7, 18, r * 0.035, ['#3f8f2a', '#c08a4a'], rnd);
      } else if (kind === 'kway_chap') {
        halfEgg(g, x + ir * 0.35, y + ir * 0.2, r * 0.15, 0.5, '#e8a020');
        scatter(g, x, y, ir * 0.5, 4, rnd, (px, py, a) => ell(g, px, py, r * 0.14, r * 0.07, a, '#6a3a1c'));
      }
      break;
    }
    case 'porridge':
    case 'tau_huay':
    case 'tau_suan': {
      const ir = bowl(g, x, y, r, '#f7f4ec', kind === 'porridge' ? '#2d5b9a' : '#9a6a3a');
      if (kind === 'porridge') {
        liquid(g, x, y, ir, '#efe8d6', rnd);
        slices(g, x + ir * 0.1, y, r * 0.28, r * 0.11, 3, 0.7, '#fbf9f2', '#ece4d4');
        scatter(g, x, y, ir * 0.6, 5, rnd, (px, py, a) => ell(g, px, py, r * 0.14, r * 0.05, a, '#c08a3a'));
        dots(g, x, y, ir * 0.7, 26, r * 0.03, ['#4f9f32', '#e8c87a'], rnd);
        circ(g, x - ir * 0.3, y + ir * 0.3, r * 0.12, '#2a2418');
      } else if (kind === 'tau_huay') {
        liquid(g, x, y, ir, '#f6f2e2', rnd);
        circ(g, x + ir * 0.1, y + ir * 0.1, ir * 0.5, 'rgba(200,150,60,0.35)');
      } else {
        liquid(g, x, y, ir, '#e6be5c', rnd, 'rgba(255,240,180,0.6)');
        dots(g, x, y, ir * 0.8, 50, r * 0.04, ['#f2d46a', '#e9c44a'], rnd);
        scatter(g, x, y, ir * 0.4, 4, rnd, (px, py, a) => ell(g, px, py, r * 0.16, r * 0.07, a, '#c4822e'));
      }
      break;
    }
    case 'popiah': {
      plate(g, x, y, r, '#fbfaf6', '#3a8a4a');
      for (let i = 0; i < 6; i++) {
        const px = x - r * 0.45 + (i % 3) * r * 0.45;
        const py = y - r * 0.22 + Math.floor(i / 3) * r * 0.44;
        circ(g, px, py, r * 0.2, '#f6f0de');
        circ(g, px, py, r * 0.16, '#b89060');
        dots(g, px, py, r * 0.14, 10, r * 0.03, ['#e4c24a', '#5aa83a', '#d8a868', '#b03a20', '#4a2a14'], rnd);
      }
      break;
    }
    case 'oyster_cake':
    case 'fritters': {
      plate(g, x, y, r, kind === 'fritters' ? '#f2ede0' : '#f8f4e8');
      const n = kind === 'oyster_cake' ? 1 : 5;
      for (let i = 0; i < n; i++) {
        const px = n === 1 ? x : x + Math.cos(i * 1.3) * r * 0.35;
        const py = n === 1 ? y : y + Math.sin(i * 1.3) * r * 0.35;
        const rr = n === 1 ? r * 0.62 : r * 0.24;
        const gr = g.createRadialGradient(px - rr * 0.3, py - rr * 0.3, rr * 0.1, px, py, rr);
        gr.addColorStop(0, '#f0b84a');
        gr.addColorStop(0.7, '#c27a26');
        gr.addColorStop(1, '#8a4a14');
        blob(g, px, py, rr, '#8a4a14', rnd, 0.15, 14);
        circ(g, px, py, rr * 0.93, gr);
        dots(g, px, py, rr * 0.8, Math.round(rr * 0.8), rr * 0.06, ['#e8a640', '#9a5a1a', '#f5d080'], rnd);
      }
      chilliSauceDish(g, x + r * 0.62, y - r * 0.6, r * 0.15);
      break;
    }
    case 'carrot_cake_white':
    case 'carrot_cake_black':
    case 'orh_luak': {
      plate(g, x, y, r, '#fbfaf6', kind === 'orh_luak' ? '#c87a2a' : '#6a9a3a');
      const dark = kind === 'carrot_cake_black';
      blob(g, x, y, r * 0.66, dark ? '#3b2412' : kind === 'orh_luak' ? '#e8d6a0' : '#efe2c0', rnd, 0.2, 12);
      scatter(g, x, y, r * 0.58, 26, rnd, (px, py, a) => {
        g.save(); g.translate(px, py); g.rotate(a);
        g.fillStyle = dark ? (rnd() < 0.5 ? '#4a2c14' : '#6a4220') : kind === 'orh_luak' ? (rnd() < 0.5 ? '#f3d27a' : '#c8b8a0') : (rnd() < 0.5 ? '#f3ead2' : '#f0c548');
        g.fillRect(-r * 0.07, -r * 0.06, r * 0.14, r * 0.12);
        g.restore();
      });
      if (kind === 'orh_luak') scatter(g, x, y, r * 0.5, 8, rnd, (px, py, a) => ell(g, px, py, r * 0.08, r * 0.05, a, '#8a8678'));
      dots(g, x, y, r * 0.6, 16, r * 0.035, ['#4f9f32'], rnd);
      if (kind === 'orh_luak') chilliSauceDish(g, x - r * 0.62, y + r * 0.6, r * 0.14, '#e05a2a');
      break;
    }
    case 'rojak':
    case 'indian_rojak': {
      plate(g, x, y, r, '#fbfaf6', kind === 'rojak' ? '#c43a2a' : '#c8902a');
      scatter(g, x, y, r * 0.55, 14, rnd, (px, py, a) => {
        g.save(); g.translate(px, py); g.rotate(a);
        const cs = kind === 'rojak' ? ['#f2d045', '#7ab648', '#d09a40', '#c08a3a', '#e9e2cc'] : ['#b8742a', '#a8622a', '#d09a4a', '#f6f2e6'];
        g.fillStyle = cs[Math.floor(rnd() * cs.length)];
        g.fillRect(-r * 0.1, -r * 0.08, r * 0.2, r * 0.16);
        g.restore();
      });
      if (kind === 'rojak') {
        blob(g, x, y, r * 0.42, 'rgba(45,25,12,0.82)', rnd, 0.5);
        dots(g, x, y, r * 0.5, 40, r * 0.035, ['#d9b47a', '#c49860'], rnd);
        dots(g, x, y, r * 0.3, 6, r * 0.04, ['#e05a8a'], rnd);
      } else {
        halfEgg(g, x - r * 0.3, y + r * 0.2, r * 0.14, 0.2);
        for (let i = 0; i < 3; i++) cucumber(g, x + r * 0.35, y - r * 0.3 + i * r * 0.16, r * 0.09);
        blob(g, x + r * 0.05, y - r * 0.05, r * 0.3, 'rgba(190,50,30,0.75)', rnd, 0.5);
      }
      break;
    }
    case 'economic_rice':
    case 'nasi_padang': {
      plate(g, x, y, r, '#fbfaf6', nasiPadRim(kind));
      rice(g, x - r * 0.32, y - r * 0.05, r * 0.38, rnd);
      if (kind === 'economic_rice') {
        blob(g, x + r * 0.3, y - r * 0.35, r * 0.25, '#3f8a2a', rnd); noodles(g, x + r * 0.3, y - r * 0.35, r * 0.24, 10, r * 0.03, ['#2f6a1c', '#6aa84a'], rnd);
        scatter(g, x + r * 0.35, y + r * 0.15, r * 0.2, 6, rnd, (px, py) => blob(g, px, py, r * 0.07, '#d8502a', rnd));
        friedEgg(g, x - r * 0.05, y + r * 0.45, r * 0.2, rnd);
        blob(g, x - r * 0.55, y + r * 0.45, r * 0.15, '#e0a83a', rnd);
      } else {
        scatter(g, x + r * 0.3, y - r * 0.35, r * 0.18, 5, rnd, (px, py) => blob(g, px, py, r * 0.08, '#4a2410', rnd));
        blob(g, x + r * 0.38, y + r * 0.15, r * 0.22, '#e8c46a', rnd); dots(g, x + r * 0.38, y + r * 0.15, r * 0.18, 8, r * 0.04, ['#4f8f2a', '#f6eed0'], rnd);
        g.fillStyle = '#c8a060'; g.fillRect(x - r * 0.1, y + r * 0.35, r * 0.25, r * 0.15); g.fillRect(x + r * 0.02, y + r * 0.5, r * 0.22, r * 0.13);
        halfEgg(g, x - r * 0.45, y + r * 0.45, r * 0.13, 0.4); sambal(g, x - r * 0.45, y + r * 0.45, r * 0.07, rnd);
        crispyChicken(g, x - r * 0.15, y - r * 0.55, r * 0.15, rnd, '#a85418');
      }
      break;
    }
    case 'braised_duck': {
      plate(g, x, y, r, '#fbfaf6', '#5a8a3a');
      rice(g, x - r * 0.35, y, r * 0.36, rnd, '#e8d8b8');
      slices(g, x + r * 0.25, y - r * 0.1, r * 0.6, r * 0.18, 5, 1.3, '#9a5a2c', '#5a2a10');
      halfEgg(g, x + r * 0.05, y + r * 0.5, r * 0.15, 0.2, '#d8901a');
      g.fillStyle = '#a86a34'; g.fillRect(x + r * 0.3, y + r * 0.35, r * 0.18, r * 0.18);
      blob(g, x, y, r * 0.5, 'rgba(70,35,12,0.3)', rnd);
      break;
    }
    case 'chwee_kueh': {
      plate(g, x, y, r, '#fbfaf6');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const px = x + Math.cos(a) * r * 0.42;
        const py = y + Math.sin(a) * r * 0.42;
        circ(g, px, py, r * 0.2, '#e9eef0');
        circ(g, px, py, r * 0.15, '#f8f6ee');
        dots(g, px, py, r * 0.08, 6, r * 0.035, ['#8a5a24', '#a8743a'], rnd);
      }
      chilliSauceDish(g, x, y, r * 0.15);
      break;
    }
    case 'fried_rice': {
      plate(g, x, y, r, '#fbfaf6', '#2d5b9a');
      blob(g, x, y, r * 0.64, '#d8a650', rnd, 0.2, 12);
      dots(g, x, y, r * 0.6, 90, r * 0.035, ['#e8bc66', '#c48a3a', '#f7e3a0', '#f2c43a', '#4f9f32', '#e8702a'], rnd);
      for (let i = 0; i < 3; i++) prawn(g, x + (rnd() - 0.5) * r * 0.6, y + (rnd() - 0.5) * r * 0.6, r * 0.1, rnd() * 6);
      break;
    }
    case 'chee_cheong_fun': {
      plate(g, x, y, r, '#f4f6f8', '#4a86c5');
      for (let i = 0; i < 4; i++) {
        g.save(); g.translate(x, y - r * 0.36 + i * r * 0.24); g.rotate(0.15);
        const rg = g.createLinearGradient(0, -r * 0.11, 0, r * 0.11);
        rg.addColorStop(0, '#d8d0bc'); rg.addColorStop(0.35, '#fbf8ee'); rg.addColorStop(0.75, '#e8e0cc'); rg.addColorStop(1, '#b8ac94');
        g.fillStyle = rg; roundRect(g, -r * 0.55, -r * 0.11, r * 1.1, r * 0.22, r * 0.1); g.fill();
        g.restore();
      }
      g.globalAlpha = 0.85;
      blob(g, x, y, r * 0.42, '#7a3a14', rnd, 0.6);
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(190,40,20,0.8)'; g.lineWidth = r * 0.04;
      g.beginPath(); for (let i = 0; i < 7; i++) g.lineTo(x - r * 0.45 + i * r * 0.15, y + (i % 2 ? -1 : 1) * r * 0.25); g.stroke();
      dots(g, x, y, r * 0.5, 40, r * 0.022, ['#f6ecc8', '#2a2418'], rnd);
      break;
    }
    case 'nasi_lemak': {
      plate(g, x, y, r, '#fbfaf6');
      bananaLeaf(g, x, y, r * 0.92, rnd);
      rice(g, x - r * 0.05, y - r * 0.05, r * 0.34, rnd, '#f4f0e2');
      sambal(g, x + r * 0.35, y - r * 0.35, r * 0.18, rnd);
      friedEgg(g, x - r * 0.42, y + r * 0.3, r * 0.24, rnd);
      ikanBilis(g, x + r * 0.42, y + r * 0.2, r * 0.18, rnd);
      for (let i = 0; i < 3; i++) cucumber(g, x - r * 0.48 + i * r * 0.13, y - r * 0.45, r * 0.09);
      if (seed % 3 === 0) crispyChicken(g, x + r * 0.05, y + r * 0.5, r * 0.22, rnd, '#9a3514');
      break;
    }
    case 'satay': {
      plate(g, x, y, r, '#f5f1e6', '#2a6a3a');
      skewers(g, x + r * 0.1, y - r * 0.05, r * 0.9, 7, rnd);
      const ir = bowl(g, x - r * 0.45, y + r * 0.4, r * 0.25, '#f2efe6');
      liquid(g, x - r * 0.45, y + r * 0.4, ir, '#9e5220', rnd, 'rgba(220,70,30,0.6)');
      dots(g, x - r * 0.45, y + r * 0.4, ir * 0.8, 12, r * 0.02, ['#d8a060'], rnd);
      for (let i = 0; i < 3; i++) { g.fillStyle = '#f2f0e4'; g.fillRect(x + r * 0.25 + i * r * 0.14, y + r * 0.42, r * 0.11, r * 0.11); g.fillStyle = '#7aa83a'; g.fillRect(x + r * 0.25 + i * r * 0.14, y + r * 0.42, r * 0.11, r * 0.025); }
      cucumber(g, x + r * 0.45, y + r * 0.2, r * 0.08);
      circ(g, x + r * 0.6, y + r * 0.08, r * 0.07, '#b06a9a');
      break;
    }
    case 'ayam_penyet': {
      plate(g, x, y, r, '#fbfaf6', '#c8902a');
      rice(g, x - r * 0.38, y - r * 0.15, r * 0.3, rnd);
      crispyChicken(g, x + r * 0.18, y + r * 0.05, r * 0.38, rnd, '#b8661f');
      dots(g, x + r * 0.18, y + r * 0.05, r * 0.4, 40, r * 0.03, ['#e8b860', '#9a5a1a'], rnd);
      sambal(g, x - r * 0.35, y + r * 0.42, r * 0.16, rnd);
      g.fillStyle = '#c89a52'; g.fillRect(x + r * 0.25, y - r * 0.6, r * 0.25, r * 0.14);
      g.fillStyle = '#f2ead2'; g.fillRect(x - r * 0.05, y - r * 0.62, r * 0.22, r * 0.18);
      for (let i = 0; i < 2; i++) cucumber(g, x + r * 0.55, y + r * 0.4 + i * r * 0.14, r * 0.08);
      break;
    }
    case 'roti_john': {
      plate(g, x, y, r, '#fbfaf6');
      for (let i = 0; i < 3; i++) {
        g.save(); g.translate(x, y - r * 0.32 + i * r * 0.32); g.rotate(-0.12);
        g.fillStyle = '#b87a34'; g.fillRect(-r * 0.6, -r * 0.13, r * 1.2, r * 0.26);
        g.fillStyle = '#f0c84a'; g.fillRect(-r * 0.58, -r * 0.1, r * 1.16, r * 0.2);
        g.strokeStyle = '#d8402a'; g.lineWidth = r * 0.025; g.beginPath();
        for (let k = 0; k < 9; k++) g.lineTo(-r * 0.55 + k * r * 0.14, (k % 2 ? -1 : 1) * r * 0.06);
        g.stroke();
        g.strokeStyle = '#fbf6e8'; g.beginPath();
        for (let k = 0; k < 9; k++) g.lineTo(-r * 0.5 + k * r * 0.13, (k % 2 ? 1 : -1) * r * 0.05);
        g.stroke();
        g.restore();
      }
      break;
    }
    case 'prata':
    case 'murtabak': {
      plate(g, x, y, r, '#e9ebee', '#b9bec4'); // stainless / melamine
      const n = kind === 'prata' ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const px = kind === 'prata' ? x + (i === 0 ? -r * 0.2 : r * 0.12) : x - r * 0.18 + (i % 2) * r * 0.36;
        const py = kind === 'prata' ? y + (i === 0 ? -r * 0.12 : r * 0.12) : y - r * 0.2 + Math.floor(i / 2) * r * 0.36;
        const s = kind === 'prata' ? r * 0.42 : r * 0.17;
        g.save(); g.translate(px, py); g.rotate(i * 0.6 + 0.3);
        g.fillStyle = '#9a5e22';
        g.beginPath(); g.moveTo(-s, -s * 0.8); g.quadraticCurveTo(0, -s * 1.05, s, -s * 0.85); g.quadraticCurveTo(s * 1.05, 0, s * 0.85, s); g.quadraticCurveTo(0, s * 1.05, -s * 0.9, s * 0.85); g.closePath(); g.fill();
        g.fillStyle = kind === 'prata' ? '#e3b25a' : '#d49a48';
        g.scale(0.9, 0.9); g.fill();
        g.restore();
        crepeTexture(g, px, py, s * 0.75, s * 0.7, i, kind === 'prata' ? '#e6b55c' : '#d9a04c', rnd);
        if (kind === 'murtabak') { g.fillStyle = '#f2e6c8'; g.fillRect(px - s * 0.7, py - s * 0.08, s * 1.4, s * 0.16); dots(g, px, py, s * 0.3, 5, s * 0.08, ['#7a4a2a', '#4f8f2a'], rnd); }
      }
      const ir = bowl(g, x + r * 0.55, y - r * 0.55, r * 0.3, '#dfe2e6');
      liquid(g, x + r * 0.55, y - r * 0.55, ir, '#c8501e', rnd, 'rgba(240,120,40,0.7)');
      dots(g, x + r * 0.55, y - r * 0.55, ir * 0.7, 4, r * 0.035, ['#e8d8b0', '#7a3a14'], rnd);
      break;
    }
    case 'thosai': {
      bananaLeaf(g, x, y, r, rnd);
      g.save(); g.translate(x, y + r * 0.05); g.rotate(-0.35);
      const grd = g.createLinearGradient(0, -r * 0.18, 0, r * 0.18);
      grd.addColorStop(0, '#b06a20'); grd.addColorStop(0.5, '#e8b050'); grd.addColorStop(1, '#a8601c');
      g.fillStyle = grd;
      g.beginPath(); g.moveTo(-r * 0.85, -r * 0.08); g.lineTo(r * 0.85, -r * 0.2); g.lineTo(r * 0.85, r * 0.2); g.lineTo(-r * 0.85, r * 0.08); g.closePath(); g.fill();
      g.restore();
      crepeTexture(g, x, y + r * 0.05, r * 0.7, r * 0.12, -0.35, '#e2a84a', rnd);
      for (const [dx, dy, col] of [[-0.45, -0.5, '#c8742a'], [0.05, -0.62, '#f2f0e4'], [0.5, -0.45, '#c8402a']] as [number, number, string][]) {
        const ir = bowl(g, x + r * dx, y + r * dy, r * 0.2, '#d8dce0');
        liquid(g, x + r * dx, y + r * dy, ir, col, rnd);
      }
      break;
    }
    case 'biryani': {
      plate(g, x, y, r, '#fbfaf6', '#c8902a');
      blob(g, x - r * 0.05, y, r * 0.55, '#e8b440', rnd, 0.2, 12);
      dots(g, x - r * 0.05, y, r * 0.5, 90, r * 0.03, ['#f4d070', '#e8902a', '#fbf2d6', '#d8601c'], rnd);
      crispyChicken(g, x + r * 0.2, y - r * 0.1, r * 0.24, rnd, '#8a2a12');
      circ(g, x - r * 0.45, y - r * 0.5, r * 0.28, '#f4dc8a');
      dots(g, x - r * 0.45, y - r * 0.5, r * 0.25, 20, r * 0.03, ['#e0b858', '#fbeec0'], rnd);
      const ir = bowl(g, x + r * 0.58, y + r * 0.5, r * 0.22, '#f2efe6');
      liquid(g, x + r * 0.58, y + r * 0.5, ir, '#f2efe4', rnd);
      dots(g, x + r * 0.58, y + r * 0.5, ir * 0.7, 8, r * 0.03, ['#5a9a3a', '#d8402a'], rnd);
      scatter(g, x - r * 0.4, y + r * 0.45, r * 0.15, 8, rnd, (px, py) => circ(g, px, py, r * 0.04, rnd() < 0.5 ? '#e8c43a' : '#d8402a'));
      break;
    }
    case 'chapati': {
      plate(g, x, y, r, '#e9ebee', '#b9bec4');
      for (let i = 0; i < 2; i++) { circ(g, x - r * 0.15 + i * r * 0.2, y + i * r * 0.15, r * 0.42, '#d6b078'); dots(g, x - r * 0.15 + i * r * 0.2, y + i * r * 0.15, r * 0.38, 20, r * 0.04, ['#8a5a2a', '#b88a50'], rnd); }
      const ir = bowl(g, x + r * 0.5, y - r * 0.5, r * 0.28, '#dfe2e6');
      liquid(g, x + r * 0.5, y - r * 0.5, ir, '#e0a83a', rnd);
      break;
    }
    case 'kopi':
    case 'teh_tarik': {
      plate(g, x + r * 0.05, y + r * 0.05, r * 0.95, '#fbfaf6', '#2f7d4a');
      const cr = r * 0.6;
      circ(g, x, y, cr, '#ffffff');
      g.lineWidth = r * 0.05; g.strokeStyle = '#2f7d4a'; g.beginPath(); g.arc(x, y, cr * 0.95, 0, TAU); g.stroke();
      if (kind === 'kopi') {
        const gr = g.createRadialGradient(x - cr * 0.2, y - cr * 0.2, 0, x, y, cr * 0.85);
        gr.addColorStop(0, '#a8683a'); gr.addColorStop(1, '#5a3014');
        circ(g, x, y, cr * 0.85, gr);
      } else {
        circ(g, x, y, cr * 0.85, '#caa070');
        dots(g, x, y, cr * 0.7, 40, r * 0.04, ['#e8cfa8', '#d8b88a', '#f2e2c4'], rnd);
      }
      g.fillStyle = '#ffffff'; g.fillRect(x + cr * 0.9, y - r * 0.08, r * 0.35, r * 0.16);
      g.save(); g.translate(x - r * 0.6, y + r * 0.55); g.rotate(-0.6); g.fillStyle = '#d8dce0'; g.fillRect(-r * 0.04, -r * 0.35, r * 0.08, r * 0.5); ell(g, 0, -r * 0.35, r * 0.09, r * 0.13, 0, '#d8dce0'); g.restore();
      break;
    }
    case 'sugarcane':
    case 'bandung':
    case 'lime_juice':
    case 'barley': {
      const col = kind === 'sugarcane' ? '#c7d27a' : kind === 'bandung' ? '#f2a2bc' : kind === 'lime_juice' ? '#c4e07a' : '#e8dcbc';
      glassTop(g, x, y, r * 0.75, col, rnd);
      if (kind === 'sugarcane' || kind === 'lime_juice') { circ(g, x + r * 0.25, y + r * 0.2, r * 0.2, '#e8f070'); circ(g, x + r * 0.25, y + r * 0.2, r * 0.16, '#f8fcd0'); }
      straw(g, x - r * 0.1, y, r, kind === 'bandung' ? '#e83a6a' : '#2a8ad8');
      break;
    }
    case 'coconut': {
      circ(g, x + r * 0.05, y + r * 0.08, r * 0.85, 'rgba(0,0,0,0.25)');
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r * 0.85);
      gr.addColorStop(0, '#9ccf5a'); gr.addColorStop(1, '#3f7a22');
      circ(g, x, y, r * 0.85, gr);
      circ(g, x, y, r * 0.42, '#f6f4ea');
      circ(g, x, y, r * 0.3, '#e8eedc');
      straw(g, x, y, r, '#e83a3a');
      break;
    }
    case 'cans': {
      const cols = ['#d8202a', '#f2c418', '#2a6ad8', '#1a9a4a', '#f07a1a', '#7a2ad8'];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.3;
        const px = x + Math.cos(a) * r * 0.48;
        const py = y + Math.sin(a) * r * 0.48;
        circ(g, px + 2, py + 3, r * 0.3, 'rgba(0,0,0,0.25)');
        circ(g, px, py, r * 0.3, cols[(i + seed) % cols.length]);
        circ(g, px, py, r * 0.24, '#c8ccd2');
        ell(g, px + r * 0.06, py, r * 0.08, r * 0.04, 0, '#8a9098');
      }
      break;
    }
    case 'ice_kachang': {
      const ir = bowl(g, x, y, r, '#f7f4ec', '#2a8ad8');
      const mg = g.createRadialGradient(x - ir * 0.2, y - ir * 0.25, ir * 0.05, x, y, ir);
      mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.7, '#eef2f6'); mg.addColorStop(1, '#c8d4de');
      circ(g, x, y, ir, mg);
      const syr = ['rgba(214,30,70,0.78)', 'rgba(40,170,95,0.75)', 'rgba(230,40,110,0.7)', 'rgba(120,60,20,0.7)', 'rgba(214,30,70,0.7)'];
      for (let i = 0; i < 7; i++) {
        const a = rnd() * TAU; const d = rnd() * ir * 0.45;
        blob(g, x + Math.cos(a) * d, y + Math.sin(a) * d, ir * (0.25 + rnd() * 0.18), syr[i % syr.length], rnd, 0.7, 10);
      }
      dots(g, x, y, ir * 0.85, 70, r * 0.03, ['rgba(255,255,255,0.75)'], rnd);
      dots(g, x, y, ir * 0.5, 14, r * 0.045, ['#f2c83a', '#e8b020'], rnd);
      g.strokeStyle = 'rgba(250,246,230,0.95)'; g.lineWidth = r * 0.045; g.beginPath();
      for (let i = 0; i < 26; i++) g.lineTo(x + Math.cos(i * 0.8) * ir * 0.03 * i, y + Math.sin(i * 0.8) * ir * 0.03 * i); g.stroke();
      dots(g, x, y, ir * 0.25, 6, r * 0.05, ['#5a1410'], rnd);
      break;
    }
    case 'chendol': {
      const ir = bowl(g, x, y, r, '#f7f4ec', '#2f7d4a');
      liquid(g, x, y, ir, '#f6f2e6', rnd);
      noodles(g, x, y, ir * 0.85, 30, r * 0.05, ['#3fae4a', '#5ac85a', '#2f8f3a'], rnd, 0.4);
      dots(g, x, y, ir * 0.6, 20, r * 0.05, ['#7a1f1a', '#5a1410'], rnd);
      g.globalAlpha = 0.85; blob(g, x + ir * 0.1, y - ir * 0.1, ir * 0.35, '#6a3410', rnd, 0.6); g.globalAlpha = 1;
      break;
    }
    case 'chicken_chop':
    case 'fish_chips':
    case 'spaghetti': {
      plate(g, x, y, r, '#fbfaf6', '#1a1a1a');
      if (kind === 'spaghetti') {
        blob(g, x, y, r * 0.6, '#e8c46a', rnd, 0.2);
        noodles(g, x, y, r * 0.58, 50, r * 0.025, ['#f2d47a', '#e8c060'], rnd, 2);
        blob(g, x, y, r * 0.35, '#b8341c', rnd, 0.4); dots(g, x, y, r * 0.3, 20, r * 0.04, ['#7a2a14', '#d8502a'], rnd);
        dots(g, x, y, r * 0.3, 10, r * 0.03, ['#f8f6e8', '#3a8a2a'], rnd);
        break;
      }
      if (kind === 'chicken_chop') {
        blob(g, x - r * 0.1, y - r * 0.05, r * 0.45, '#9a5a22', rnd, 0.25);
        g.strokeStyle = '#4a2410'; g.lineWidth = r * 0.04;
        for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x - r * 0.45, y + i * r * 0.14 - r * 0.15); g.lineTo(x + r * 0.25, y + i * r * 0.14 + r * 0.1); g.stroke(); }
        blob(g, x - r * 0.15, y + r * 0.05, r * 0.28, 'rgba(50,30,18,0.85)', rnd, 0.5);
        dots(g, x - r * 0.15, y + r * 0.05, r * 0.25, 30, r * 0.02, ['#111'], rnd);
      } else {
        g.save(); g.translate(x - r * 0.1, y - r * 0.05); g.rotate(-0.4); ell(g, 0, 0, r * 0.5, r * 0.22, 0, '#c8862a'); crepeTexture(g, 0, 0, r * 0.45, r * 0.18, 0, '#e2aa4a', rnd); g.restore();
        circ(g, x - r * 0.5, y + r * 0.45, r * 0.12, '#f6f2dc');
      }
      fries(g, x + r * 0.42, y - r * 0.3, r * 0.25, 16, rnd);
      blob(g, x + r * 0.4, y + r * 0.35, r * 0.2, '#f2eedc', rnd); dots(g, x + r * 0.4, y + r * 0.35, r * 0.18, 10, r * 0.03, ['#e8802a', '#6aa83a'], rnd);
      blob(g, x - r * 0.05, y + r * 0.55, r * 0.15, '#c8441c', rnd); dots(g, x - r * 0.05, y + r * 0.55, r * 0.12, 8, r * 0.035, ['#e0602a'], rnd);
      break;
    }
    case 'kaya_toast': {
      plate(g, x, y, r, '#fbfaf6', '#2f7d4a');
      for (let i = 0; i < 2; i++) {
        g.save(); g.translate(x - r * 0.15 + i * r * 0.08, y - r * 0.15 + i * r * 0.22); g.rotate(-0.3 + i * 0.15);
        g.fillStyle = '#8a4a1a'; g.fillRect(-r * 0.45, -r * 0.18, r * 0.9, r * 0.36);
        g.fillStyle = '#d8a058'; g.fillRect(-r * 0.42, -r * 0.15, r * 0.84, r * 0.3);
        g.fillStyle = '#7a8a2a'; g.fillRect(-r * 0.42, -r * 0.02, r * 0.84, r * 0.05);
        g.fillStyle = '#fbf2c8'; g.fillRect(-r * 0.15, -r * 0.03, r * 0.3, r * 0.06);
        g.restore();
      }
      circ(g, x + r * 0.5, y + r * 0.45, r * 0.25, '#ffffff');
      circ(g, x + r * 0.5, y + r * 0.45, r * 0.2, 'rgba(240,236,220,0.9)');
      circ(g, x + r * 0.45, y + r * 0.42, r * 0.08, '#f2a81a');
      circ(g, x + r * 0.56, y + r * 0.5, r * 0.07, '#f2a81a');
      break;
    }
  }
  g.restore();
}

function nasiPadRim(k: DishKind) {
  return k === 'nasi_padang' ? '#2f7d4a' : '#c43a2a';
}

/** A rectangular "food photo" with studio background and gloss. */
export function drawPhoto(g: G, kind: DishKind, x: number, y: number, w: number, h: number, bg: string, seed: number, radius = 6) {
  g.save();
  roundRect(g, x, y, w, h, radius);
  g.clip();
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, shade(bg, 35));
  gr.addColorStop(1, shade(bg, -35));
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  const r = Math.min(w, h) * 0.5 * 1.08;
  if (!drawDishPhoto(g, kind, x, y, w, h, 1.12)) paintDish(g, kind, x + w / 2, y + h / 2 + h * 0.02, r, seed);
  const vg = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = vg;
  g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(x, y, w, h * 0.18);
  g.restore();
}

export function drawPhotoCircle(g: G, kind: DishKind, x: number, y: number, r: number, ring: string, bg: string, seed: number) {
  circ(g, x + 2, y + 3, r + 3, 'rgba(0,0,0,0.35)');
  circ(g, x, y, r + Math.max(3, r * 0.08), ring);
  g.save();
  clipCircle(g, x, y, r);
  g.fillStyle = bg;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  paintDish(g, kind, x, y, r * 1.05, seed);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(x - r, y - r, r * 2, r * 0.5);
  g.restore();
}

export function roundRect(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function fitFont(g: G, text: string, maxW: number, size: number, font: (s: number) => string, min = 12): number {
  let s = size;
  g.font = font(s);
  while (g.measureText(text).width > maxW && s > min) {
    s -= 2;
    g.font = font(s);
  }
  return s;
}

function fitText(g: G, text: string, x: number, y: number, maxW: number, size: number, font: (s: number) => string, fill: string, stroke?: string, strokeW = 4) {
  fitFont(g, text, maxW, size, font);
  if (stroke) {
    g.lineJoin = 'round';
    g.lineWidth = strokeW;
    g.strokeStyle = stroke;
    g.strokeText(text, x, y);
  }
  g.fillStyle = fill;
  g.fillText(text, x, y);
}

/** Generic round green halal certificate sticker (not any specific body's logo). */
export function drawHalalBadge(g: G, x: number, y: number, r: number) {
  circ(g, x + 2, y + 2, r, 'rgba(0,0,0,0.3)');
  circ(g, x, y, r, '#ffffff');
  circ(g, x, y, r * 0.9, '#0f7a3a');
  g.strokeStyle = '#f5d76e';
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.arc(x, y, r * 0.75, 0, TAU);
  g.stroke();
  // crescent
  circ(g, x, y - r * 0.28, r * 0.24, '#ffffff');
  circ(g, x + r * 0.08, y - r * 0.32, r * 0.2, '#0f7a3a');
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.font = `bold ${Math.round(r * 0.36)}px "Arial Black", Arial, sans-serif`;
  g.fillText('HALAL', x, y + r * 0.2);
  g.font = `bold ${Math.round(r * 0.16)}px Arial, sans-serif`;
  g.fillStyle = '#f5d76e';
  g.fillText('CERTIFIED', x, y + r * 0.46);
}

function unitBadge(g: G, unit: string, x: number, y: number, bg = 'rgba(0,0,0,0.55)', fg = '#ffffff', align: CanvasTextAlign = 'left') {
  g.font = 'bold 15px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif';
  const w = g.measureText(unit).width + 14;
  const bx = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
  roundRect(g, bx, y - 15, w, 21, 5);
  g.fillStyle = bg;
  g.fill();
  g.fillStyle = fg;
  g.textAlign = 'left';
  g.fillText(unit, bx + 7, y + 1);
}

// ------------------------------------------------------------------
// Stall definitions
// ------------------------------------------------------------------
/** relative luminance of a #rrggbb colour, 0 to 1 */
function lum(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const v = parseInt(m[1], 16);
  return (0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255;
}

export type Cuisine = 'chinese' | 'malay' | 'indian' | 'drinks' | 'dessert' | 'western';
export type SignStyle =
  | 'cn_classic' | 'cn_red_gold' | 'photo_band' | 'side_photo' | 'white_box' | 'en_modern'
  | 'halal_green' | 'malay_banner' | 'indian' | 'indian_veg' | 'drinks' | 'dessert' | 'western';
export type PropKind =
  | 'wok' | 'noodle' | 'chicken' | 'porridge' | 'popiah' | 'rojak' | 'trays' | 'steamer' | 'oyster'
  | 'satay' | 'padang' | 'prata' | 'thosai' | 'biryani' | 'soup_pot'
  | 'kopi' | 'sugarcane' | 'coconut' | 'fridge_drinks' | 'shaved_ice' | 'dessert_pots' | 'grill' | 'toast';

export interface StallDef {
  cuisine: Cuisine;
  cn?: string;
  en: string;
  sub?: string; // Malay / Tamil / tagline
  subFont?: 'tamil';
  style: SignStyle;
  bg: string;
  fg: string;
  accent: string;
  font?: 'kai' | 'song' | 'hei';
  latin?: string; // css font family for the English name
  arch?: boolean; // rounded-top lightbox (true) or flat rectangular lightbox
  dishes: [DishKind, string, string][]; // kind, label, price
  props: PropKind;
  halal?: boolean;
  /** which printed price list a drinks stall shows (default: kopi if sub is 'kopi', else juice) */
  board?: DrinkBoard;
}

const fontCn = (f: StallDef['font']) => (f === 'kai' ? KAI_FONT : f === 'song' ? SONG_FONT : CN_FONT);

export const SIGN_W = 640;
export const SIGN_H = 214;

/** The lightbox artwork of a stall, drawn into a SIGN_W x SIGN_H box at the origin of `g` (scale the context to fit a cell). */
export function drawStallSign(g: G, def: StallDef, unit: string, seed: number) {
  {
    const W = SIGN_W;
    const H = SIGN_H;
    const latin = def.latin ?? '"Arial Black","Helvetica Neue",Arial,sans-serif';
    const cnF = fontCn(def.font);
    const d0 = def.dishes[0][0];
    const d1 = def.dishes[Math.min(1, def.dishes.length - 1)][0];
    const d2 = def.dishes[Math.min(2, def.dishes.length - 1)][0];
    const d3 = def.dishes[Math.min(3, def.dishes.length - 1)][0];
    const bgGrad = (a: number, b: number) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, shade(def.bg, a));
      gr.addColorStop(0.55, def.bg);
      gr.addColorStop(1, shade(def.bg, b));
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    };
    g.textBaseline = 'alphabetic';
    switch (def.style) {
      case 'cn_classic': {
        bgGrad(30, -30);
        g.fillStyle = 'rgba(255,255,255,0.16)';
        g.fillRect(0, 0, W, 26);
        drawPhotoCircle(g, d0, 82, 132, 56, '#ffffff', '#f2ead8', seed);
        drawPhotoCircle(g, d1, W - 82, 132, 56, '#ffffff', '#f2ead8', seed + 1);
        g.textAlign = 'center';
        fitText(g, def.cn ?? def.en, W / 2, 124, 340, 82, (s) => `900 ${s}px ${cnF}`, def.fg, 'rgba(0,0,0,0.35)', 6);
        fitText(g, def.en.toUpperCase(), W / 2, 166, 340, 24, (s) => `bold ${s}px ${latin}`, def.accent);
        unitBadge(g, unit, W / 2, 198, 'rgba(0,0,0,0.4)', '#fff', 'center');
        break;
      }
      case 'cn_red_gold': {
        bgGrad(20, -40);
        g.strokeStyle = def.accent;
        g.lineWidth = 5;
        roundRect(g, 16, 40, W - 32, H - 56, 10);
        g.stroke();
        g.lineWidth = 1.5;
        roundRect(g, 24, 48, W - 48, H - 72, 8);
        g.stroke();
        g.textAlign = 'center';
        fitText(g, def.cn ?? def.en, W / 2 - 60, 128, 380, 78, (s) => `bold ${s}px ${cnF}`, def.fg, 'rgba(60,0,0,0.6)', 4);
        fitText(g, def.en, W / 2 - 60, 170, 380, 22, (s) => `italic bold ${s}px Georgia, serif`, def.accent);
        drawPhoto(g, d0, W - 190, 62, 150, 112, '#2a1a10', seed, 8);
        unitBadge(g, unit, W - 44, 196, 'rgba(0,0,0,0.5)', def.accent, 'right');
        break;
      }
      case 'photo_band': {
        g.fillStyle = def.bg;
        g.fillRect(0, 0, W, H);
        const pw = (W - 50) / 4;
        [d0, d1, d2, d3].forEach((k, i) => drawPhoto(g, k, 10 + i * (pw + 10), 10, pw, 96, '#3a3a3a', seed + i, 4));
        g.fillStyle = def.accent;
        g.fillRect(0, 112, W, 6);
        g.textAlign = 'left';
        fitText(g, def.en.toUpperCase(), 22, 160, def.cn ? 400 : 560, 40, (s) => `${s}px ${latin}`, def.fg);
        if (def.cn) {
          g.textAlign = 'right';
          fitText(g, def.cn, W - 20, 162, 190, 46, (s) => `900 ${s}px ${cnF}`, def.accent);
        }
        g.textAlign = 'left';
        g.font = `bold 17px ${latin}`;
        g.fillStyle = shade(def.fg, -40);
        g.fillText(def.sub ?? def.dishes.slice(0, 3).map((d) => d[1]).filter(Boolean).join(' · '), 22, 194);
        unitBadge(g, unit, W - 20, 196, def.accent, def.bg, 'right');
        break;
      }
      case 'side_photo': {
        bgGrad(25, -25);
        drawPhoto(g, d0, 14, 40, 232, 160, '#efe6d2', seed, 10);
        g.textAlign = 'center';
        const cx = 250 + (W - 250) / 2;
        fitText(g, def.cn ?? def.en, cx, 112, 360, 72, (s) => `900 ${s}px ${cnF}`, def.fg, 'rgba(0,0,0,0.3)', 5);
        fitText(g, def.en, cx, 150, 360, 26, (s) => `bold ${s}px ${latin}`, def.accent);
        g.font = `15px ${CN_FONT}`;
        g.fillStyle = def.fg;
        g.fillText(def.dishes.slice(0, 3).map((d) => d[1]).filter(Boolean).join('  ·  '), cx, 178);
        unitBadge(g, unit, cx, 202, 'rgba(0,0,0,0.45)', '#fff', 'center');
        break;
      }
      case 'white_box': {
        g.fillStyle = '#fbfaf6';
        g.fillRect(0, 0, W, H);
        g.fillStyle = def.bg;
        g.fillRect(0, H - 52, W, 52);
        g.fillStyle = def.accent;
        g.fillRect(0, H - 56, W, 4);
        g.textAlign = 'left';
        fitText(g, def.cn ?? def.en, 40, 110, 360, 76, (s) => `900 ${s}px ${cnF}`, def.bg);
        fitText(g, def.en, 42, 146, 360, 24, (s) => `bold ${s}px ${latin}`, '#333');
        drawPhotoCircle(g, d0, W - 150, 96, 62, def.bg, '#f2ead8', seed);
        drawPhotoCircle(g, d1, W - 62, 120, 40, def.accent, '#f2ead8', seed + 1);
        g.font = `bold 18px ${CN_FONT}`;
        g.fillStyle = '#ffffff';
        g.fillText(def.dishes.slice(0, 4).map((d) => d[1]).filter(Boolean).join('   '), 26, H - 20);
        unitBadge(g, unit, W - 16, H - 18, 'rgba(255,255,255,0.9)', def.bg, 'right');
        break;
      }
      case 'en_modern': {
        g.fillStyle = def.bg;
        g.fillRect(0, 0, W, H);
        drawPhoto(g, d0, 0, 0, 300, H, '#222', seed, 0);
        const fade = g.createLinearGradient(220, 0, 310, 0);
        fade.addColorStop(0, 'rgba(0,0,0,0)');
        fade.addColorStop(1, def.bg);
        g.fillStyle = fade;
        g.fillRect(220, 0, 90, H);
        g.textAlign = 'left';
        const words = def.en.toUpperCase().split(' ');
        const half = Math.ceil(words.length / 2);
        fitText(g, words.slice(0, half).join(' '), 318, 96, 300, 44, (s) => `${s}px ${latin}`, def.fg);
        fitText(g, words.slice(half).join(' '), 318, 140, 300, 44, (s) => `${s}px ${latin}`, def.accent);
        if (def.cn) fitText(g, def.cn, 320, 180, 200, 26, (s) => `bold ${s}px ${cnF}`, def.fg);
        unitBadge(g, unit, W - 18, 196, def.accent, '#111', 'right');
        break;
      }
      case 'halal_green':
      case 'malay_banner': {
        if (def.style === 'halal_green') {
          bgGrad(30, -35);
          g.globalAlpha = 0.12;
          for (let i = 0; i < 14; i++) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.arc(W / 2, H + 60, 80 + i * 26, Math.PI, TAU); g.stroke(); }
          g.globalAlpha = 1;
          drawPhotoCircle(g, d0, 92, 128, 64, def.accent, '#f6efd8', seed);
          g.textAlign = 'center';
          fitText(g, def.en, W / 2 + 10, 112, 340, 52, (s) => `bold ${s}px ${latin}`, def.fg, 'rgba(0,0,0,0.4)', 5);
          fitText(g, def.sub ?? '', W / 2 + 10, 150, 340, 24, (s) => `italic bold ${s}px Georgia, serif`, def.accent);
          drawHalalBadge(g, W - 70, 120, 46);
          unitBadge(g, unit, W / 2 + 10, 192, 'rgba(0,0,0,0.4)', '#fff', 'center');
        } else {
          g.fillStyle = def.bg;
          g.fillRect(0, 0, W, H);
          g.fillStyle = def.accent;
          g.fillRect(0, 0, W, 64);
          g.textAlign = 'center';
          fitText(g, def.en.toUpperCase(), W / 2, 50, 560, 44, (s) => `${s}px ${latin}`, def.bg);
          const pw = 140;
          [d0, d1, d2].forEach((k, i) => drawPhoto(g, k, 22 + i * (pw + 12), 76, pw, 104, '#f4ecd8', seed + i, 6));
          g.textAlign = 'left';
          fitText(g, def.sub ?? '', 22, 204, 440, 20, (s) => `bold ${s}px ${latin}`, def.fg);
          drawHalalBadge(g, W - 90, 128, 52);
          unitBadge(g, unit, W - 20, 204, 'rgba(0,0,0,0.45)', '#fff', 'right');
        }
        break;
      }
      case 'indian':
      case 'indian_veg': {
        const gr = g.createLinearGradient(0, 0, W, H);
        gr.addColorStop(0, shade(def.bg, 30));
        gr.addColorStop(1, shade(def.bg, -30));
        g.fillStyle = gr;
        g.fillRect(0, 0, W, H);
        // kolam-style dotted border
        g.fillStyle = def.accent;
        for (let x = 30; x < W - 20; x += 14) { circ(g, x, 34, 2.5, def.accent); circ(g, x, H - 10, 2.5, def.accent); }
        g.strokeStyle = def.accent;
        g.lineWidth = 2;
        for (let x = 30; x < W - 30; x += 28) { g.beginPath(); g.arc(x + 7, 34, 7, 0, Math.PI); g.stroke(); }
        if (def.style === 'indian') {
          drawPhoto(g, d0, 18, 50, 190, 140, '#3a2412', seed, 10);
          g.textAlign = 'center';
          const cx = 218 + (W - 218 - (def.halal ? 100 : 10)) / 2;
          const mw = W - 238 - (def.halal ? 100 : 10);
          fitText(g, def.en.toUpperCase(), cx, 104, mw, 46, (s) => `bold ${s}px ${latin}`, def.fg, 'rgba(0,0,0,0.35)', 4);
          if (def.sub) fitText(g, def.sub, cx, 146, mw, 28, (s) => `bold ${s}px ${def.subFont === 'tamil' ? TAMIL_FONT : latin}`, def.accent);
          g.font = `bold 15px ${latin}`;
          g.fillStyle = def.fg;
          g.fillText(def.dishes.slice(0, 3).map((d) => d[1]).filter(Boolean).join(' · '), cx, 176);
          if (def.halal) drawHalalBadge(g, W - 62, 112, 42);
          unitBadge(g, unit, 222, 198, 'rgba(0,0,0,0.45)', '#fff', 'left');
        } else {
          g.textAlign = 'center';
          fitText(g, def.en, W / 2, 96, 420, 46, (s) => `bold ${s}px ${latin}`, def.fg);
          if (def.sub) fitText(g, def.sub, W / 2, 136, 420, 30, (s) => `bold ${s}px ${TAMIL_FONT}`, def.accent);
          drawPhotoCircle(g, d0, 70, 120, 52, def.accent, '#2a4a1a', seed);
          drawPhotoCircle(g, d1, W - 70, 120, 52, def.accent, '#2a4a1a', seed + 1);
          g.font = `bold 16px ${latin}`;
          g.fillStyle = def.fg;
          g.fillText('PURE VEGETARIAN', W / 2, 166);
          unitBadge(g, unit, W / 2, 196, 'rgba(0,0,0,0.4)', '#fff', 'center');
        }
        break;
      }
      case 'drinks': {
        g.fillStyle = '#f7fbff';
        g.fillRect(0, 0, W, H);
        g.fillStyle = def.bg;
        g.fillRect(0, 0, 14, H);
        g.fillRect(W - 14, 0, 14, H);
        g.fillRect(0, H - 40, W, 40);
        g.textAlign = 'left';
        fitText(g, def.en.toUpperCase(), 36, 96, 340, 56, (s) => `${s}px ${latin}`, def.bg);
        // the Chinese name sits on the pale panel: a pale accent (the sugarcane stall's is #f0fdf4) would vanish there
        if (def.cn) fitText(g, def.cn, 38, 144, 300, 40, (s) => `900 ${s}px ${cnF}`, lum(def.accent) > 0.7 ? def.bg : def.accent);
        const ks: DishKind[] = [d0, d1, d2];
        ks.forEach((k, i) => drawPhotoCircle(g, k, 410 + i * 82, 100 + (i % 2) * 16, 40, def.bg, '#e8f2fa', seed + i));
        g.font = `bold 17px ${latin}`;
        g.fillStyle = '#ffffff';
        g.fillText(def.sub ?? '', 30, H - 14);
        unitBadge(g, unit, W - 24, H - 14, '#ffffff', def.bg, 'right');
        break;
      }
      case 'dessert': {
        const gr = g.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, '#fff6fa');
        gr.addColorStop(1, def.bg);
        g.fillStyle = gr;
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 26; i++) circ(g, (i * 97) % W, 30 + ((i * 53) % (H - 40)), 4 + (i % 3) * 2, 'rgba(255,255,255,0.45)');
        drawPhotoCircle(g, d0, 110, 124, 70, '#ffffff', '#fdeef4', seed);
        g.textAlign = 'center';
        fitText(g, def.en, 400, 108, 380, 54, (s) => `bold ${s}px ${latin}`, def.fg, '#ffffff', 6);
        if (def.cn) fitText(g, def.cn, 400, 154, 360, 36, (s) => `bold ${s}px ${KAI_FONT}`, def.accent);
        g.font = `bold 15px "Avenir Next", Arial, sans-serif`;
        g.fillStyle = def.fg;
        g.fillText(def.dishes.slice(0, 3).map((d) => d[1]).filter(Boolean).join(' · '), 400, 184);
        unitBadge(g, unit, W - 24, 204, def.fg, '#fff', 'right');
        break;
      }
      case 'western': {
        g.fillStyle = '#141414';
        g.fillRect(0, 0, W, H);
        const sq = 16;
        for (let x = 0; x < W; x += sq) for (let y = H - 32; y < H; y += sq) { g.fillStyle = ((x + y) / sq) % 2 === 0 ? '#c8202a' : '#f4f4f4'; g.fillRect(x, y, sq, sq); }
        drawPhoto(g, d0, W - 230, 24, 210, 140, '#5a3a22', seed, 8);
        g.textAlign = 'left';
        fitText(g, 'WESTERN FOOD', 26, 82, 360, 58, (s) => `${s}px Impact, "Arial Black", sans-serif`, '#ffffff');
        fitText(g, def.en, 28, 124, 360, 30, (s) => `bold ${s}px ${latin}`, def.accent);
        g.font = `bold 16px "Avenir Next Condensed", Arial, sans-serif`;
        g.fillStyle = '#d8d8d8';
        g.fillText(def.dishes.slice(0, 4).map((d) => d[1]).filter(Boolean).join(' · '), 28, 156);
        unitBadge(g, unit, 26, 176, def.accent, '#111', 'left');
        break;
      }
    }
  }
}
export function paintStallSign(def: StallDef, unit: string, seed: number): THREE.CanvasTexture {
  return photoCanvasTex(SIGN_W, SIGN_H, (g) => drawStallSign(g, def, unit, seed));
}

// ------------------------------------------------------------------
// Menu boards (photo strip above the counter)
// ------------------------------------------------------------------
export const MENU_W = 640;
export const MENU_H = 162;

export function paintMenuBoard(def: StallDef, seed: number): THREE.CanvasTexture {
  return photoCanvasTex(MENU_W, MENU_H, (g) => {
    const W = MENU_W;
    const H = MENU_H;
    const items = def.dishes;
    const enLabel = def.cuisine !== 'chinese';
    if (def.cuisine === 'western') {
      // chalkboard
      g.fillStyle = '#1e2420';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#8a5a2a';
      g.lineWidth = 10;
      g.strokeRect(5, 5, W - 10, H - 10);
      const n = Math.min(3, items.length);
      for (let i = 0; i < n; i++) {
        const x = 18 + i * 208;
        drawPhoto(g, items[i][0], x, 18, 90, 90, '#3a3a3a', seed + i, 4);
        g.textAlign = 'left';
        fitText(g, items[i][1], x + 98, 52, 104, 20, (s) => `${s}px "Chalkboard SE","Marker Felt",cursive`, '#f2f2e8');
        g.font = `bold 24px "Chalkboard SE","Marker Felt",cursive`;
        g.fillStyle = '#f4d35e';
        g.fillText(items[i][2], x + 98, 90);
      }
      g.textAlign = 'center';
      g.font = `16px "Chalkboard SE","Marker Felt",cursive`;
      g.fillStyle = '#cfe8cf';
      g.fillText('All meals served with fries, coleslaw & baked beans  ·  Add egg $1', W / 2, 140);
      return;
    }
    if (def.cuisine === 'drinks') {
      g.fillStyle = '#fdfdf8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = def.bg;
      g.fillRect(0, 0, W, 30);
      g.fillStyle = '#ffffff';
      g.font = `bold 18px "Avenir Next", Arial, sans-serif`;
      g.textAlign = 'center';
      g.fillText(def.cn ? `${def.cn}  ·  PRICE LIST` : 'PRICE LIST', W / 2, 22);
      // The same lists are the menus you order from (src/food/boards.ts).
      const list = DRINK_BOARDS[drinkBoardOf(def)].map(([label, price]) => [label, price]);
      g.textAlign = 'left';
      for (let i = 0; i < list.length; i++) {
        const col = Math.floor(i / 4);
        const row = i % 4;
        const x = 16 + col * 210;
        const y = 56 + row * 29;
        // the price first, then the name in what is left: a long name (Chrysanthemum) is set narrower,
        // as a sign painter would, and never runs into its price
        g.font = `bold 18px "Avenir Next Condensed", Arial, sans-serif`;
        const priceW = g.measureText('$' + list[i][1]).width;
        const room = 196 - 34 - priceW - 6;
        const nameW = g.measureText(list[i][0]).width;
        g.fillStyle = '#222';
        if (nameW <= room) g.fillText(list[i][0], x + 34, y);
        else {
          g.save();
          g.translate(x + 34, y);
          g.scale(room / nameW, 1);
          g.fillText(list[i][0], 0, 0);
          g.restore();
        }
        g.textAlign = 'right';
        g.fillStyle = def.bg;
        g.fillText('$' + list[i][1], x + 196, y);
        g.textAlign = 'left';
        paintDish(g, items[i % items.length][0], x + 14, y - 6, 12, seed + i);
      }
      return;
    }
    // photo cards
    const n = def.cuisine === 'chinese' ? 5 : 4;
    const bg = def.cuisine === 'chinese' ? shade(def.bg, -40) : def.cuisine === 'malay' ? '#0d3d24' : def.cuisine === 'indian' ? '#4a1a0a' : '#5a2a4a';
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    const cw = (W - 12) / n;
    for (let i = 0; i < n; i++) {
      const it = items[i % items.length];
      const x = 6 + i * cw;
      g.fillStyle = def.cuisine === 'chinese' ? '#141414' : '#fbf6ea';
      roundRect(g, x + 3, 5, cw - 6, H - 10, 6);
      g.fill();
      drawPhoto(g, it[0], x + 7, 9, cw - 14, H - 62, def.cuisine === 'chinese' ? '#cfc2a8' : '#e9dcc0', seed + i * 3, 4);
      g.textAlign = 'center';
      fitText(g, it[1], x + cw / 2, H - 32, cw - 16, enLabel ? 16 : 19, (s) => (enLabel ? `bold ${s}px "Avenir Next Condensed", Arial, sans-serif` : `bold ${s}px ${CN_FONT}`), def.cuisine === 'chinese' ? '#ffffff' : '#222');
      g.font = `bold 20px "Arial Black", Arial, sans-serif`;
      g.fillStyle = def.cuisine === 'chinese' ? '#ffd84a' : '#c0281c';
      g.fillText(it[2], x + cw / 2, H - 11);
      if (i === 0 && def.cuisine === 'chinese') {
        g.save();
        g.translate(x + 26, 26);
        g.rotate(-0.4);
        g.fillStyle = '#e02a1a';
        g.fillRect(-30, -10, 60, 20);
        g.fillStyle = '#fff';
        g.font = `bold 13px ${CN_FONT}`;
        g.fillText('招牌', 0, 5);
        g.restore();
      }
    }
  });
}

/** Square atlas of top-down dish textures for the diners' tables. */
export function paintFoodAtlas(kinds: DishKind[], cell = 128): { tex: THREE.CanvasTexture; cols: number } {
  const cols = Math.ceil(Math.sqrt(kinds.length));
  const size = cols * cell;
  const tex = photoCanvasTex(size, size, (g) => {
    g.clearRect(0, 0, size, size);
    kinds.forEach((k, i) => {
      const cx = (i % cols) * cell + cell / 2;
      const cy = Math.floor(i / cols) * cell + cell / 2;
      g.save();
      clipCircle(g, cx, cy, cell / 2 - 1);
      g.fillStyle = '#f4f2ec';
      g.fillRect(cx - cell / 2, cy - cell / 2, cell, cell);
      paintDish(g, k, cx, cy, cell / 2 - 2, i + 3);
      g.restore();
    });
  });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return { tex, cols };
}
