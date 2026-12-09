import type { BakedImage } from './core';
import type { Rect } from '../../../src/game/objects/kit';
import {
  boxCell, cardCell, charmCell, charmShape, fanCell, furCell, FURS, GOODS_COUNTS as NC, GS, GSW, lanternCell, magnetAspect, magnetCell, magnetShape,
  outline, pendantCell, pendantShape, PLUSH, PLUSH_SPECIES, plushCell, priceCell, snackCell, SSW, teeCell, toteCell, type Item,
} from '../../../src/game/objects/kioskGoods';

// The artwork of the kiosk's stock, drawn with the 2D canvas: 190 designs in two atlases (cells in
// src/game/objects/kioskGoods.ts) and the sprites of the far-level panels. Everything is invented:
// place names and generic motifs (skyline, shophouses, pagoda, lion-dance head, orchid, koi,
// dragon, lanterns, bumboat, durian, teapot, crane, big wheel, panda, toast, the character for
// luck); no real shop, brand, logo or mascot. Prints are finished as prints: ink mottle, grain,
// a soft edge, cellophane glare on the bags.

export type G = CanvasRenderingContext2D;
export const mk = (w: number, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function rng(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const SANS = '"DejaVu Sans", Arial, sans-serif', COND = '"DejaVu Sans Condensed", "DejaVu Sans", Arial, sans-serif', SERIF = '"DejaVu Serif", Georgia, serif';
const CJK = '"Noto Sans CJK SC", "Noto Sans SC", "WenQuanYi Zen Hei", sans-serif';
const TAU = Math.PI * 2;

/** [sky top, sky bottom, main, accent, dark, light] */
const PALS: string[][] = [
  ['#f7a94a', '#f25d6b', '#2b3a67', '#ffe08a', '#1b1f3b', '#fff6dc'],
  ['#7fd3e6', '#d8f3f0', '#e8505b', '#f9d56e', '#14406b', '#ffffff'],
  ['#ff9ec4', '#ffd9a0', '#7a3fa0', '#36c9c6', '#3a1c4e', '#fff0f6'],
  ['#1c2a5e', '#5a3d8a', '#f2c14e', '#ff6f59', '#0c1030', '#f6e9ff'],
  ['#bfe8c9', '#f7f3c4', '#1f8a70', '#f08a4b', '#0f3b33', '#fffbe8'],
  ['#fbe3b0', '#f6b26b', '#b3261e', '#2f6f9f', '#4a1a12', '#fff8ea'],
  ['#a9d4ff', '#e6d0ff', '#ff5a8a', '#ffd23f', '#2a2f7a', '#ffffff'],
  ['#102a43', '#1f6f8b', '#99e2b4', '#ffb703', '#06141f', '#e8fbff'],
  ['#f4f1e8', '#e2d8c0', '#b3161c', '#c89b3c', '#2b2118', '#ffffff'],
  ['#ffcf56', '#ff8c42', '#3d2c8d', '#00a6a6', '#241a52', '#fff5d6'],
];
const PLACE = ['SINGAPORE', 'CHINATOWN', 'LION CITY', 'PAGODA ST', 'TEMPLE ST', 'SMITH ST', 'SG', 'NANYANG', 'GARDEN CITY', 'KRETA AYER'];
const PLACE_ZH = ['新加坡', '牛车水', '狮城', '南洋', '宝塔街', '吉祥', '平安', '福'];

function cell(g: G, r: Rect, fn: (g: G, w: number, h: number) => void) {
  g.save();
  g.translate(r[0], r[1]);
  g.beginPath(); g.rect(0, 0, r[2], r[3]); g.clip();
  fn(g, r[2], r[3]);
  g.restore();
}
function grad(g: G, x0: number, y0: number, x1: number, y1: number, ...stops: string[]) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s));
  return gr;
}
/** outline path of a die-cut piece, centred in (w, h); canvas y runs down */
export function outlinePath(g: G, shape: number, w: number, h: number, k = 0.94, n = 44) {
  const o = outline(shape, n);
  g.beginPath();
  o.pts.forEach(([x, y], i) => { const px = w / 2 + x * w * k, py = h / 2 - y * h * k; if (i) g.lineTo(px, py); else g.moveTo(px, py); });
  g.closePath();
}
function label(g: G, t: string, x: number, y: number, size: number, fill: string, stroke?: string, font = COND, weight = 700, maxW?: number) {
  g.font = `${weight} ${size}px ${/[一-鿿]/.test(t) ? CJK : font}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (stroke) { g.lineJoin = 'round'; g.lineWidth = Math.max(1.5, size * 0.22); g.strokeStyle = stroke; g.strokeText(t, x, y, maxW); }
  g.fillStyle = fill;
  g.fillText(t, x, y, maxW);
}

// ---- sixteen small pictures ----------------------------------------------------------------------

export function scene(g: G, k: number, w: number, h: number, r: () => number, P: string[]) {
  const [s0, s1, main, acc, dark, light] = P;
  g.save();
  g.fillStyle = grad(g, 0, 0, 0, h, s0, s1); g.fillRect(0, 0, w, h);
  const u = Math.min(w, h);
  switch (((k % 16) + 16) % 16) {
    case 0: { // skyline over water
      g.fillStyle = light; g.globalAlpha = 0.8; g.beginPath(); g.arc(w * (0.25 + r() * 0.5), h * 0.34, u * 0.16, 0, TAU); g.fill(); g.globalAlpha = 1;
      for (let i = 0; i < 11; i++) {
        const bw = w * (0.06 + r() * 0.06), bh = h * (0.18 + r() * 0.42), x = (i / 11) * w + r() * 3;
        g.fillStyle = i % 3 ? main : dark; g.fillRect(x, h * 0.72 - bh, bw, bh);
        g.fillStyle = acc; for (let y = h * 0.72 - bh + 2; y < h * 0.7; y += 4) for (let xx = x + 1.5; xx < x + bw - 1; xx += 3) if (r() < 0.5) g.fillRect(xx, y, 1.2, 1.6);
      }
      g.fillStyle = grad(g, 0, h * 0.72, 0, h, main, dark); g.fillRect(0, h * 0.72, w, h * 0.28);
      g.strokeStyle = light; g.globalAlpha = 0.5; g.lineWidth = 1; for (let i = 0; i < 9; i++) { const y = h * (0.76 + r() * 0.22), x = r() * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.14, y); g.stroke(); }
      break;
    }
    case 1: { // shophouse row
      const cols = ['#f4c6c0', '#bfe3d0', '#f7e3a1', '#c9d8f0', '#f2b784', '#e7c8ee'];
      const n = 4, fw = w / n;
      for (let i = 0; i < n; i++) {
        const x = i * fw, top = h * (0.22 + r() * 0.06);
        g.fillStyle = '#a3472e'; g.beginPath(); g.moveTo(x - 1, top); g.lineTo(x + fw + 1, top); g.lineTo(x + fw, top - h * 0.1); g.lineTo(x, top - h * 0.1); g.fill();
        g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, top, fw - 0.6, h);
        g.fillStyle = dark; g.globalAlpha = 0.75;
        for (const fy of [0.32, 0.52]) for (let c = 0; c < 3; c++) g.fillRect(x + fw * (0.12 + c * 0.28), h * fy, fw * 0.2, h * 0.14);
        g.globalAlpha = 1; g.fillStyle = main; g.fillRect(x, h * 0.7, fw, h * 0.035);
        g.fillStyle = dark; g.beginPath(); g.ellipse(x + fw / 2, h, fw * 0.3, h * 0.24, 0, Math.PI, TAU); g.fill();
      }
      break;
    }
    case 2: { // pagoda
      g.fillStyle = light; g.globalAlpha = 0.7; g.beginPath(); g.arc(w * 0.72, h * 0.28, u * 0.18, 0, TAU); g.fill(); g.globalAlpha = 1;
      for (let i = 0; i < 5; i++) {
        const cy = h * (0.9 - i * 0.16), hw2 = w * (0.36 - i * 0.055);
        g.fillStyle = light; g.fillRect(w / 2 - hw2 * 0.6, cy - h * 0.1, hw2 * 1.2, h * 0.1);
        g.fillStyle = i % 2 ? acc : main; g.beginPath(); g.moveTo(w / 2 - hw2 * 1.15, cy - h * 0.085); g.quadraticCurveTo(w / 2 - hw2 * 0.7, cy - h * 0.11, w / 2 - hw2 * 0.55, cy - h * 0.15); g.lineTo(w / 2 + hw2 * 0.55, cy - h * 0.15); g.quadraticCurveTo(w / 2 + hw2 * 0.7, cy - h * 0.11, w / 2 + hw2 * 1.15, cy - h * 0.085); g.closePath(); g.fill();
      }
      g.fillStyle = acc; g.fillRect(w / 2 - 1, h * 0.04, 2, h * 0.12);
      g.fillStyle = dark; g.fillRect(0, h * 0.9, w, h * 0.1);
      break;
    }
    case 3: { // lion-dance head
      const cx = w / 2, cy = h * 0.52, R = u * 0.36;
      g.fillStyle = main; g.beginPath(); g.ellipse(cx, cy, R * 1.1, R, 0, 0, TAU); g.fill();
      g.strokeStyle = light; g.lineWidth = R * 0.22; g.setLineDash([R * 0.08, R * 0.07]); g.beginPath(); g.ellipse(cx, cy, R * 1.1, R, 0, 0, TAU); g.stroke(); g.setLineDash([]);
      g.fillStyle = acc; g.beginPath(); g.moveTo(cx, cy - R * 1.35); g.lineTo(cx - R * 0.2, cy - R * 0.7); g.lineTo(cx + R * 0.2, cy - R * 0.7); g.fill();
      for (const s of [-1, 1]) {
        g.fillStyle = light; g.beginPath(); g.ellipse(cx + s * R * 0.42, cy - R * 0.2, R * 0.28, R * 0.32, 0, 0, TAU); g.fill();
        g.fillStyle = dark; g.beginPath(); g.arc(cx + s * R * 0.42, cy - R * 0.14, R * 0.15, 0, TAU); g.fill();
        g.fillStyle = acc; g.beginPath(); g.arc(cx + s * R * 1.05, cy - R * 0.75, R * 0.17, 0, TAU); g.fill();
      }
      g.fillStyle = dark; g.beginPath(); g.ellipse(cx, cy + R * 0.2, R * 0.16, R * 0.1, 0, 0, TAU); g.fill();
      g.fillStyle = light; g.beginPath(); g.ellipse(cx, cy + R * 0.62, R * 0.6, R * 0.2, 0, 0, Math.PI); g.fill();
      g.strokeStyle = dark; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - R * 0.6, cy + R * 0.62); g.lineTo(cx + R * 0.6, cy + R * 0.62); g.stroke();
      break;
    }
    case 4: { // orchid spray
      g.strokeStyle = '#2e7d32'; g.lineWidth = u * 0.03; g.beginPath(); g.moveTo(w * 0.15, h); g.quadraticCurveTo(w * 0.3, h * 0.4, w * 0.85, h * 0.2); g.stroke();
      for (let i = 0; i < 4; i++) {
        const t = 0.25 + i * 0.22, cx = w * (0.2 + t * 0.62), cy = h * (0.82 - t * 0.62) + (i % 2 ? 6 : -4) * u / 96, R = u * (0.15 - i * 0.012);
        for (let p = 0; p < 5; p++) { g.save(); g.translate(cx, cy); g.rotate((p / 5) * TAU + i); g.fillStyle = p % 2 ? main : acc; g.beginPath(); g.ellipse(0, -R * 0.7, R * 0.42, R * 0.8, 0, 0, TAU); g.fill(); g.restore(); }
        g.fillStyle = light; g.beginPath(); g.arc(cx, cy, R * 0.28, 0, TAU); g.fill();
        g.fillStyle = dark; g.beginPath(); g.arc(cx, cy + R * 0.1, R * 0.12, 0, TAU); g.fill();
      }
      break;
    }
    case 5: { // koi
      g.strokeStyle = light; g.globalAlpha = 0.45; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(w * r(), h * r(), u * 0.2, u * 0.08, 0, 0, TAU); g.stroke(); } g.globalAlpha = 1;
      for (const [cx, cy, a, c1, c2] of [[w * 0.38, h * 0.4, 0.6, light, acc], [w * 0.62, h * 0.66, 3.6, acc, main]] as [number, number, number, string, string][]) {
        g.save(); g.translate(cx, cy); g.rotate(a);
        g.fillStyle = c1; g.beginPath(); g.ellipse(0, 0, u * 0.24, u * 0.1, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(-u * 0.2, 0); g.lineTo(-u * 0.38, -u * 0.12); g.lineTo(-u * 0.32, 0); g.lineTo(-u * 0.38, u * 0.12); g.fill();
        g.fillStyle = c2; g.beginPath(); g.ellipse(u * 0.05, -u * 0.02, u * 0.08, u * 0.06, 0.4, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-u * 0.1, u * 0.02, u * 0.05, u * 0.04, 0, 0, TAU); g.fill();
        g.fillStyle = dark; g.beginPath(); g.arc(u * 0.17, -u * 0.03, u * 0.014, 0, TAU); g.fill();
        g.restore();
      }
      break;
    }
    case 6: { // dragon
      g.lineCap = 'round';
      const pts: [number, number][] = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([w * (0.1 + t * 0.78), h * (0.55 + 0.26 * Math.sin(t * 7.5 + 1))]); }
      for (const [col, lw] of [[dark, u * 0.19], [main, u * 0.15]] as [string, number][]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
      g.strokeStyle = acc; g.lineWidth = 1.2; pts.forEach(([x, y], i) => { if (i % 2) { g.beginPath(); g.arc(x, y, u * 0.05, 0.3, 2.6); g.stroke(); } });
      const [hx, hy] = pts[24];
      g.fillStyle = main; g.beginPath(); g.ellipse(hx, hy, u * 0.13, u * 0.1, 0, 0, TAU); g.fill();
      g.fillStyle = light; g.beginPath(); g.arc(hx + u * 0.03, hy - u * 0.03, u * 0.03, 0, TAU); g.fill();
      g.strokeStyle = acc; g.lineWidth = 1.5; g.beginPath(); g.moveTo(hx + u * 0.1, hy); g.quadraticCurveTo(hx + u * 0.2, hy - u * 0.1, hx + u * 0.12, hy - u * 0.2); g.stroke();
      break;
    }
    case 7: { // string of lanterns
      g.strokeStyle = dark; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h * 0.14); g.quadraticCurveTo(w / 2, h * 0.3, w, h * 0.12); g.stroke();
      for (let i = 0; i < 4; i++) {
        const cx = w * (0.14 + i * 0.24), cy = h * (0.42 + (i % 2) * 0.1), R = u * 0.12;
        g.strokeStyle = dark; g.beginPath(); g.moveTo(cx, h * 0.2); g.lineTo(cx, cy - R); g.stroke();
        g.fillStyle = grad(g, cx - R, 0, cx + R, 0, '#8e0f14', '#e2262c', '#a21318'); g.beginPath(); g.ellipse(cx, cy, R, R * 1.15, 0, 0, TAU); g.fill();
        g.fillStyle = acc; g.fillRect(cx - R * 0.5, cy - R * 1.25, R, R * 0.2); g.fillRect(cx - R * 0.5, cy + R * 1.05, R, R * 0.2);
        g.fillRect(cx - 0.6, cy + R * 1.2, 1.2, R * 1.1);
      }
      break;
    }
    case 8: { // bumboat
      g.fillStyle = grad(g, 0, h * 0.6, 0, h, main, dark); g.fillRect(0, h * 0.6, w, h * 0.4);
      for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? dark : acc; g.globalAlpha = 0.5; g.fillRect(i * w / 7, h * (0.6 - 0.1 - r() * 0.22), w / 8, h * 0.4); } g.globalAlpha = 1;
      g.fillStyle = '#5b3a22'; g.beginPath(); g.moveTo(w * 0.1, h * 0.6); g.lineTo(w * 0.92, h * 0.56); g.lineTo(w * 0.8, h * 0.74); g.lineTo(w * 0.2, h * 0.74); g.fill();
      g.fillStyle = '#c8202b'; g.fillRect(w * 0.14, h * 0.6, w * 0.74, h * 0.035); g.fillStyle = '#1f8a4c'; g.fillRect(w * 0.16, h * 0.64, w * 0.7, h * 0.03);
      g.fillStyle = light; g.fillRect(w * 0.28, h * 0.42, w * 0.42, h * 0.16); g.fillStyle = dark; g.fillRect(w * 0.26, h * 0.39, w * 0.46, h * 0.05);
      g.fillStyle = light; g.beginPath(); g.arc(w * 0.84, h * 0.63, u * 0.03, 0, TAU); g.fill();
      break;
    }
    case 9: { // durian
      const cx = w / 2, cy = h * 0.54;
      g.fillStyle = '#7a8f2a'; g.beginPath(); for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU, rr = u * (i % 2 ? 0.3 : 0.4); g.lineTo(cx + Math.cos(a) * rr * 1.1, cy + Math.sin(a) * rr); } g.fill();
      g.fillStyle = '#a5b83a'; g.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU + 0.1, rr = u * (i % 2 ? 0.16 : 0.24); g.lineTo(cx + Math.cos(a) * rr * 1.1, cy + Math.sin(a) * rr); } g.fill();
      g.fillStyle = '#f4d35e'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * u * 0.1, cy, u * 0.085, u * 0.14, s * 0.3, 0, TAU); g.fill(); }
      g.fillStyle = '#5b3a22'; g.fillRect(cx - 2, cy - u * 0.48, 4, u * 0.1);
      break;
    }
    case 10: { // teapot and cups
      const cx = w * 0.46, cy = h * 0.56;
      g.strokeStyle = light; g.lineWidth = 1.5; g.globalAlpha = 0.7; for (const dx of [-0.06, 0.04]) { g.beginPath(); g.moveTo(cx + w * dx, cy - u * 0.3); g.bezierCurveTo(cx + w * dx - 5, cy - u * 0.38, cx + w * dx + 5, cy - u * 0.42, cx + w * dx, cy - u * 0.5); g.stroke(); } g.globalAlpha = 1;
      g.strokeStyle = main; g.lineWidth = u * 0.05; g.beginPath(); g.arc(cx - u * 0.27, cy, u * 0.12, 1.2, 5.1); g.stroke();
      g.fillStyle = main; g.beginPath(); g.ellipse(cx, cy, u * 0.27, u * 0.2, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(cx + u * 0.2, cy + u * 0.04); g.lineTo(cx + u * 0.42, cy - u * 0.14); g.lineTo(cx + u * 0.38, cy - u * 0.18); g.lineTo(cx + u * 0.18, cy - u * 0.08); g.fill();
      g.fillStyle = acc; g.fillRect(cx - u * 0.14, cy - u * 0.24, u * 0.28, u * 0.05); g.beginPath(); g.arc(cx, cy - u * 0.26, u * 0.04, 0, TAU); g.fill();
      g.fillStyle = light; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(cx - u * 0.08, cy - u * 0.07, u * 0.1, u * 0.05, -0.4, 0, TAU); g.fill(); g.globalAlpha = 1;
      g.fillStyle = light; g.fillRect(w * 0.76, h * 0.68, u * 0.14, u * 0.1); g.fillStyle = dark; g.fillRect(0, h * 0.8, w, h * 0.2);
      break;
    }
    case 11: { // crane and sun
      g.fillStyle = '#d7262b'; g.beginPath(); g.arc(w * 0.66, h * 0.36, u * 0.26, 0, TAU); g.fill();
      g.fillStyle = light; g.beginPath(); g.ellipse(w * 0.42, h * 0.56, u * 0.2, u * 0.1, -0.3, 0, TAU); g.fill();
      g.strokeStyle = light; g.lineWidth = u * 0.035; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.56, h * 0.5); g.quadraticCurveTo(w * 0.68, h * 0.4, w * 0.6, h * 0.26); g.stroke();
      g.fillStyle = dark; g.beginPath(); g.moveTo(w * 0.26, h * 0.6); g.lineTo(w * 0.1, h * 0.72); g.lineTo(w * 0.3, h * 0.66); g.fill();
      g.fillStyle = '#d7262b'; g.beginPath(); g.arc(w * 0.6, h * 0.25, u * 0.025, 0, TAU); g.fill();
      g.strokeStyle = dark; g.lineWidth = 1.2; for (const dx of [0.4, 0.46]) { g.beginPath(); g.moveTo(w * dx, h * 0.64); g.lineTo(w * (dx + 0.02), h * 0.92); g.stroke(); }
      g.strokeStyle = '#2e5d34'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h * 0.9); g.quadraticCurveTo(w * 0.3, h * 0.82, w * 0.3, h); g.stroke();
      break;
    }
    case 12: { // big wheel and bridge
      const cx = w * 0.6, cy = h * 0.46, R = u * 0.32;
      g.strokeStyle = light; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
      g.lineWidth = 0.8; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); g.fillStyle = i % 2 ? acc : main; g.beginPath(); g.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, u * 0.03, 0, TAU); g.fill(); }
      g.strokeStyle = dark; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - R * 0.5, h * 0.86); g.lineTo(cx, cy); g.lineTo(cx + R * 0.5, h * 0.86); g.stroke();
      g.strokeStyle = main; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h * 0.8); g.quadraticCurveTo(w * 0.22, h * 0.56, w * 0.44, h * 0.8); g.stroke();
      g.fillStyle = dark; g.fillRect(0, h * 0.82, w, h * 0.18);
      break;
    }
    case 13: { // panda in bamboo
      g.strokeStyle = '#2e7d32'; g.lineWidth = u * 0.05; for (let i = 0; i < 5; i++) { const x = w * (0.08 + i * 0.22 + r() * 0.04); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 3, h); g.stroke(); }
      const cx = w / 2, cy = h * 0.56, R = u * 0.3;
      g.fillStyle = '#1b1b1b'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * R * 0.75, cy - R * 0.75, R * 0.32, 0, TAU); g.fill(); }
      g.fillStyle = '#f7f5ee'; g.beginPath(); g.ellipse(cx, cy, R * 1.05, R, 0, 0, TAU); g.fill();
      g.fillStyle = '#1b1b1b'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * R * 0.42, cy - R * 0.05, R * 0.22, R * 0.3, s * 0.4, 0, TAU); g.fill(); }
      g.beginPath(); g.ellipse(cx, cy + R * 0.3, R * 0.12, R * 0.08, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * R * 0.4, cy - R * 0.08, R * 0.07, 0, TAU); g.fill(); }
      break;
    }
    case 14: { // toast and a cup
      for (let i = 0; i < 3; i++) { const y = h * (0.62 - i * 0.12); g.fillStyle = '#c98a3c'; g.fillRect(w * 0.12, y, w * 0.5, h * 0.1); g.fillStyle = i % 2 ? '#6fae4c' : '#f3e2a0'; g.fillRect(w * 0.12, y + h * 0.1, w * 0.5, h * 0.025); }
      g.fillStyle = light; g.beginPath(); g.moveTo(w * 0.66, h * 0.5); g.lineTo(w * 0.94, h * 0.5); g.lineTo(w * 0.9, h * 0.76); g.lineTo(w * 0.7, h * 0.76); g.fill();
      g.fillStyle = '#4a2c17'; g.beginPath(); g.ellipse(w * 0.8, h * 0.5, w * 0.14, h * 0.035, 0, 0, TAU); g.fill();
      g.fillStyle = main; g.fillRect(w * 0.68, h * 0.6, w * 0.24, h * 0.04);
      g.fillStyle = dark; g.fillRect(0, h * 0.8, w, h * 0.2);
      break;
    }
    default: { // the character for luck on a red diamond
      g.fillStyle = '#c4171d'; g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillRect(-u * 0.33, -u * 0.33, u * 0.66, u * 0.66); g.strokeStyle = '#f1c75b'; g.lineWidth = 2; g.strokeRect(-u * 0.28, -u * 0.28, u * 0.56, u * 0.56); g.restore();
      label(g, ['福', '吉', '喜', '寿'][Math.floor(r() * 4)], w / 2, h / 2 + 1, u * 0.44, '#f6d67a', undefined, CJK);
    }
  }
  g.restore();
}

// ---- kgoods ----------------------------------------------------------------------------------------

function drawCard(g: G, w: number, h: number, i: number) {
  const r = rng(i * 7 + 3);
  const hues = ['#c8202b', '#6b3fa0', '#1c5fb0', '#0f7a5a', '#e0762b', '#d2317f', '#22313f', '#b8892b'];
  const col = hues[i % 8], type = Math.floor(i / 8); // 0 white card with coloured edges, 1 coloured card, 2 kraft
  g.fillStyle = '#c9c7cf'; g.fillRect(0, 0, w, h); // the bag's own margin
  const cx0 = 3, cy0 = 5, cw = w - 6, ch = h - 9;
  g.fillStyle = type === 1 ? col : type === 2 ? '#c9a777' : '#f3f1ec'; g.fillRect(cx0, cy0, cw, ch);
  if (type === 0) { g.fillStyle = col; g.fillRect(cx0, cy0, 5, ch); g.fillRect(cx0 + cw - 5, cy0, 5, ch); g.fillRect(cx0, cy0 + ch - 20, cw, 20); }
  // header: a strip with a small picture and a slogan
  g.save(); g.translate(cx0 + (type === 0 ? 5 : 2), cy0 + 12); const hw2 = cw - (type === 0 ? 10 : 4);
  scene(g, i * 5 + 1, hw2, 20, r, PALS[(i * 3) % PALS.length]);
  g.restore();
  g.fillStyle = type === 1 ? '#f6f3ea' : '#fbfaf6'; g.fillRect(cx0 + (type === 0 ? 5 : 3), cy0 + 34, cw - (type === 0 ? 10 : 6), 68);
  label(g, ['LOVE SG', 'SG', 'LION CITY', 'CHINATOWN', '牛车水', 'I ♥ SG', 'NANYANG', '新加坡'][(i * 3 + type) % 8], w / 2, cy0 + 6.5, 7.5, type === 0 ? col : '#fff', undefined, COND, 700, cw - 12);
  label(g, PLACE[i % 4], w / 2, cy0 + ch - 10, 7.5, type === 2 ? '#3a2a18' : '#ffffff', undefined, COND, 700, cw - 6);
  // euro slot
  g.fillStyle = '#17171a'; g.beginPath(); g.roundRect(w / 2 - 7, cy0 + 1.2, 14, 3.6, 1.8); g.fill();
  // price sticker on some
  if (r() < 0.35) { g.fillStyle = '#f6e04a'; g.beginPath(); g.arc(cx0 + cw - 9, cy0 + 44, 5.5, 0, TAU); g.fill(); label(g, '$' + (2 + Math.floor(r() * 4)), cx0 + cw - 9, cy0 + 44.5, 6, '#111', undefined, SANS); }
  // cellophane: seams, a crease, glare
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(1.5, 0); g.lineTo(1.5, h); g.moveTo(w - 1.5, 0); g.lineTo(w - 1.5, h); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, h - 4, w, 4);
  const gl = g.createLinearGradient(0, 0, w, h * 0.6);
  const p = 0.25 + r() * 0.5;
  gl.addColorStop(Math.max(0, p - 0.12), 'rgba(255,255,255,0)'); gl.addColorStop(p, 'rgba(255,255,255,0.42)'); gl.addColorStop(Math.min(1, p + 0.05), 'rgba(255,255,255,0.05)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gl; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.moveTo(w * r(), h * 0.3); g.lineTo(w * r(), h * 0.95); g.stroke();
}

function drawCharm(g: G, w: number, h: number, i: number) {
  const r = rng(i * 13 + 1), gold = i % 5 === 3 ? '#c9ccd2' : '#d9b24c';
  g.fillStyle = gold; g.fillRect(0, 0, w, h);
  g.save(); outlinePath(g, charmShape(i), w, h, 0.8); g.clip();
  scene(g, i * 3 + 2, w, h, r, PALS[(i * 7 + 2) % PALS.length]);
  g.restore();
  outlinePath(g, charmShape(i), w, h, 0.8); g.strokeStyle = gold; g.lineWidth = 3; g.stroke();
  g.strokeStyle = 'rgba(70,45,0,0.55)'; g.lineWidth = 0.8; outlinePath(g, charmShape(i), w, h, 0.84); g.stroke();
  label(g, ['SG', '福', 'LION', '♥'][i % 4], w / 2, h * 0.82, 8, '#fff', '#3a2a10');
  g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(w * 0.32, h * 0.28, w * 0.14, h * 0.05, -0.6, 0, TAU); g.fill();
}

function drawMagnet(g: G, w: number, h: number, i: number) {
  const r = rng(i * 11 + 5), P = PALS[(i * 3 + Math.floor(i / 10)) % PALS.length], shape = magnetShape(i);
  const rim = ['#f6f3ea', '#e8c75a', '#d9dce2', '#6c3fb5', '#1e7fd0', '#e33b6a'][i % 6];
  g.fillStyle = rim; g.fillRect(0, 0, w, h);
  g.save(); outlinePath(g, shape, w, h, 0.86); g.clip();
  scene(g, i + Math.floor(i / 16) * 5, w, h, r, P);
  // a name band, arched or straight, the way moulded resin magnets carry it
  const name = i % 5 === 3 ? PLACE_ZH[i % PLACE_ZH.length] : PLACE[(i * 3) % PLACE.length];
  const by = shape === 4 ? h * 0.52 : h * (0.78 - (i % 3 === 0 ? 0.6 : 0));
  g.fillStyle = i % 2 ? P[4] : P[2]; g.globalAlpha = 0.88; g.beginPath(); g.roundRect(w * 0.12, by - 8, w * 0.76, 17, 5); g.fill(); g.globalAlpha = 1;
  label(g, name, w / 2, by + 1, name.length > 9 ? 10 : 12, P[5], P[4], i % 4 === 1 ? SERIF : COND, 700, w * (shape === 3 || shape === 0 || shape === 2 ? 0.6 : 0.68));
  g.restore();
  outlinePath(g, shape, w, h, 0.86); g.strokeStyle = 'rgba(20,20,30,0.6)'; g.lineWidth = 1; g.stroke();
  // glitter in the rim
  for (let k = 0; k < 60; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.18)'; g.fillRect(r() * w, r() * h, 1, 1); }
  // resin dome highlight
  g.save(); outlinePath(g, shape, w, h, 0.86); g.clip();
  g.fillStyle = grad(g, 0, 0, w * 0.7, h, 'rgba(255,255,255,0.28)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.12)'); g.fillRect(0, 0, w, h);
  g.restore();
}

const SNACKS = ['KAYA CRISPS', 'DURIAN PUFFS', 'PANDAN COOKIES', 'CHILLI CRAB CHIPS', 'COCONUT CANDY', 'SALTED EGG SKIN', 'MILK TEA ROLLS', 'PINEAPPLE TARTS', 'LAKSA NUTS', 'PRAWN ROLLS', 'MANGO GUMMIES', 'GINGER CHEWS', 'SESAME SNAPS', 'LYCHEE JELLY', 'PEANUT BRITTLE', 'KOPI CANDY'];
const BRANDS = ['Golden Lantern', 'Lucky Koi', 'Pagoda Pantry', "Ah Mei's", 'Nanyang Treats', 'Red Dot Bites'];
function drawSnack(g: G, w: number, h: number, i: number) {
  const r = rng(i * 17 + 9), P = PALS[(i * 3 + 1) % PALS.length];
  const base = ['#d62828', '#f4a300', '#1f8a4c', '#e85d04', '#6a3fa0', '#f2c230', '#0f6fb0', '#c2185b', '#7a4a1e', '#00897b', '#f06292', '#8d6e63', '#283593', '#ef5350', '#9e7b2f', '#3e2723'][i % 16];
  g.fillStyle = grad(g, 0, 0, w, 0, base, '#ffffff', base, base); g.globalAlpha = 1; g.fillRect(0, 0, w, h);
  g.fillStyle = base; g.globalAlpha = 0.78; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  // picture window
  g.save(); g.beginPath(); g.ellipse(w / 2, h * 0.6, w * 0.36, h * 0.2, 0, 0, TAU); g.clip(); g.translate(w * 0.14, h * 0.4); scene(g, [14, 9, 4, 5, 13, 10, 10, 14, 0, 8, 4, 6, 15, 7, 2, 10][i % 16], w * 0.72, h * 0.4, r, P); g.restore();
  g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(w / 2, h * 0.6, w * 0.36, h * 0.2, 0, 0, TAU); g.stroke();
  label(g, BRANDS[i % BRANDS.length], w / 2, h * 0.17, 8, '#fff', undefined, SERIF, 700, w * 0.8);
  const words = SNACKS[i % 16].split(' ');
  const l1 = words.length > 2 ? words.slice(0, 2).join(' ') : words[0], l2 = words.length > 2 ? words[2] : words[1] ?? '';
  label(g, l1, w / 2, h * 0.27, 12, '#fff8d6', 'rgba(0,0,0,0.6)', COND, 700, w * 0.86);
  label(g, l2, w / 2, h * 0.37, 12, '#fff8d6', 'rgba(0,0,0,0.6)', COND, 700, w * 0.86);
  label(g, `${60 + (i % 5) * 20} g`, w * 0.8, h * 0.85, 6.5, '#fff', undefined, SANS, 400);
  g.fillStyle = '#f6e04a'; g.beginPath(); for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, rr = k % 2 ? 8 : 11; g.lineTo(w * 0.2 + Math.cos(a) * rr, h * 0.84 + Math.sin(a) * rr); } g.fill();
  label(g, i % 2 ? 'NEW' : 'YUM', w * 0.2, h * 0.845, 6, '#b3161c', undefined, SANS);
  // crimped seals top and bottom
  for (const y0 of [0, h - 10]) { g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(0, y0, w, 10); g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 0.7; for (let x = 1; x < w; x += 2.5) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + 10); g.stroke(); } }
  // film glare
  g.fillStyle = grad(g, 0, 0, w, h * 0.4, 'rgba(255,255,255,0)', 'rgba(255,255,255,0.34)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0)'); g.fillRect(0, 0, w, h);
}

const SWEETS = ['MILK CANDY', 'PANDAN KAYA', 'COCONUT ROLL', 'TEA COOKIES', 'DURIAN MOCHI', 'ALMOND CRISP', 'PEANUT CANDY', 'LYCHEE SWEETS'];
function drawBox(g: G, w: number, h: number, i: number) {
  const r = rng(i * 19 + 2), P = PALS[(i * 4 + 5) % PALS.length];
  const base = ['#b3161c', '#f1c232', '#0f5c4a', '#f08aa8', '#1c3f8f', '#e9762b', '#6e3aa8', '#d9d2c2'][i % 8], ink = i % 8 === 1 || i % 8 === 7 ? '#3a1d0a' : '#fff6dc';
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.save(); g.translate(8, 6); scene(g, [15, 14, 4, 10, 9, 2, 11, 5][i % 8], w - 16, 42, r, P); g.restore();
  g.strokeStyle = ink; g.lineWidth = 1; g.strokeRect(5, 3, w - 10, 62);
  label(g, SWEETS[i % 8], w / 2, 57, 9, ink, undefined, COND, 700, w - 16);
  g.fillStyle = ink; g.fillRect(0, 68, w, 28);
  label(g, SWEETS[i % 8], w / 2, 82, 10, base, undefined, COND, 700, w - 10);
}

const PRICES = ['$5', '3 FOR $10', '1 FOR $3', '2 FOR $15'];
function drawPrice(g: G, w: number, h: number, i: number) {
  const r = rng(i * 23 + 4);
  if (i < 4) {
    g.fillStyle = ['#f6e04a', '#ffffff', '#ff5a7a', '#f6e04a'][i]; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b3161c'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    const parts = PRICES[i].split(' FOR ');
    if (parts.length === 1) { label(g, parts[0], w / 2, h * 0.45, 34, '#b3161c', undefined, SANS); label(g, 'EACH', w / 2, h * 0.76, 12, '#111', undefined, COND); }
    else { label(g, parts[0], w / 2, h * 0.24, 26, '#111', undefined, SANS); label(g, 'FOR', w / 2, h * 0.46, 11, '#111', undefined, COND); label(g, parts[1], w / 2, h * 0.7, 26, i === 2 ? '#fff' : '#b3161c', undefined, SANS); }
    return;
  }
  // toppers: a leafy printed board with the offer and the shop's (invented) name
  g.fillStyle = grad(g, 0, 0, 0, h, '#eef6e2', '#d6ecd0'); g.fillRect(0, 0, w, h);
  for (let k = 0; k < 14; k++) { g.save(); g.translate(k % 2 ? r() * w * 0.28 : w - r() * w * 0.28, r() * h); g.rotate(r() * TAU); g.fillStyle = ['#2e7d32', '#66a05a', '#f08aa8', '#1f6b4a'][k % 4]; g.beginPath(); g.ellipse(0, 0, 5 + r() * 5, 16 + r() * 12, 0, 0, TAU); g.fill(); g.restore(); }
  g.strokeStyle = '#1a1a1a'; g.lineWidth = 5; g.strokeRect(2.5, 2.5, w - 5, h - 5);
  const big = i < 6;
  const [l1, l2] = [['1 FOR $3', '5 FOR $10'], ['1 FOR $2', '6 FOR $10'], ['MAGNETS', '3 FOR $10'], ['KEYRINGS', '1 FOR $2']][i - 4];
  label(g, l1, w / 2, h * (big ? 0.34 : 0.3), big ? 30 : 17, '#c4171d', '#ffffff', SANS, 700, w * 0.86);
  label(g, l2, w / 2, h * (big ? 0.62 : 0.58), big ? 30 : 20, '#c4171d', '#ffffff', SANS, 700, w * 0.86);
  label(g, 'Nanyang Gift House', w / 2, h * 0.87, big ? 11 : 8, '#1f3b2a', undefined, SERIF, 700, w * 0.8);
  if (big) { g.fillStyle = '#e0222e'; g.beginPath(); for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU, rr = k % 2 ? 13 : 18; g.lineTo(24 + Math.cos(a) * rr, 22 + Math.sin(a) * rr); } g.fill(); label(g, 'HOT', 24, 19, 8, '#fff', undefined, SANS); label(g, 'SALE', 24, 27, 7, '#fff', undefined, SANS); }
}

let goodsCanvas: HTMLCanvasElement | null = null;
export function drawGoods(): HTMLCanvasElement {
  if (goodsCanvas) return goodsCanvas;
  const c = mk(1024), g = c.getContext('2d')!;
  g.fillStyle = '#202024'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < NC.card; i++) cell(g, cardCell(i), (g2, w, h) => drawCard(g2, w, h, i));
  for (let i = 0; i < NC.charm; i++) cell(g, charmCell(i), (g2, w, h) => drawCharm(g2, w, h, i));
  for (let i = 0; i < NC.magnet; i++) cell(g, magnetCell(i), (g2, w, h) => drawMagnet(g2, w, h, i));
  for (let i = 0; i < NC.snack; i++) cell(g, snackCell(i), (g2, w, h) => drawSnack(g2, w, h, i));
  for (let i = 0; i < NC.box; i++) cell(g, boxCell(i), (g2, w, h) => drawBox(g2, w, h, i));
  for (let i = 0; i < NC.price; i++) cell(g, priceCell(i), (g2, w, h) => drawPrice(g2, w, h, i));
  const sw: Record<keyof typeof GSW, string> = { chrome: '#b9bcc2', gold: '#c9a445', white: '#ecebe6', black: '#141416', bag: '#d5d3da', card: '#efede6', foil: '#c9ccd2', magnetEdge: '#2a2a30' };
  for (const k of Object.keys(GSW) as (keyof typeof GSW)[]) cell(g, GSW[k], (g2, w, h) => { g2.fillStyle = sw[k]; g2.fillRect(0, 0, w, h); });
  printFinish(c, 31, 0.5);
  return (goodsCanvas = c);
}

// ---- ksoft -----------------------------------------------------------------------------------------

function blossom(g: G, x: number, y: number, R: number, col: string, mid: string) {
  for (let p = 0; p < 5; p++) { const a = (p / 5) * TAU - 1.57; g.fillStyle = col; g.beginPath(); g.arc(x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, R * 0.5, 0, TAU); g.fill(); }
  g.fillStyle = mid; g.beginPath(); g.arc(x, y, R * 0.28, 0, TAU); g.fill();
}
/** fan leaf: x runs across the open span, the top edge is the rim */
function drawFan(g: G, w: number, h: number, i: number) {
  const r = rng(i * 29 + 7), type = i % 8, alt = i >= 8;
  const grounds = [['#f4c531', '#f0a51c'], ['#15141a', '#2a2330'], ['#f7b9cd', '#fde5ea'], ['#f3efe2', '#e6dfc8'], ['#c4171d', '#8d0f16'], ['#5b3a8c', '#2e1d54'], ['#1d7f86', '#bfe9e2'], ['#f08a3c', '#fbd9a0']];
  const [g0, g1] = alt ? [grounds[type][1], grounds[(type + 3) % 8][0]] : grounds[type];
  g.fillStyle = grad(g, 0, 0, 0, h, g0, g1); g.fillRect(0, 0, w, h);
  const ink = type === 1 || type === 5 || type === 4 ? '#f1cf6a' : '#5a1a1a';
  if (type === 0 || type === 4 || type === 7) { // peonies
    for (let k = 0; k < 5; k++) { const x = w * (0.12 + k * 0.19 + r() * 0.05), y = h * (0.3 + r() * 0.4), R = 13 + r() * 9; for (let ring = 3; ring > 0; ring--) blossom(g, x, y, (R * ring) / 3, ['#e8334a', '#f06a7c', '#f9b0b8'][3 - ring], '#f6d24a'); g.fillStyle = '#2e7d32'; g.beginPath(); g.ellipse(x + R, y + R * 0.6, R * 0.6, R * 0.25, 0.5, 0, TAU); g.fill(); }
  } else if (type === 1 || type === 5) { // gold blossom branch on dark
    g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h * 0.8); g.bezierCurveTo(w * 0.3, h * 0.2, w * 0.6, h * 0.9, w, h * 0.3); g.stroke();
    for (let k = 0; k < 16; k++) blossom(g, w * r(), h * (0.15 + r() * 0.7), 4 + r() * 5, k % 3 ? ink : '#f6a6b8', '#fff3c0');
  } else if (type === 2) { // cranes over water
    for (let k = 0; k < 4; k++) { const x = w * (0.12 + k * 0.25), y = h * (0.3 + (k % 2) * 0.25); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 16, 6, -0.3, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x - 26, y - 14); g.lineTo(x - 2, y - 3); g.fill(); g.fillStyle = '#1b1b1b'; g.beginPath(); g.moveTo(x - 14, y + 2); g.lineTo(x - 28, y + 8); g.lineTo(x - 10, y + 5); g.fill(); g.fillStyle = '#d7262b'; g.beginPath(); g.arc(x + 17, y - 5, 2, 0, TAU); g.fill(); }
    g.fillStyle = '#d7262b'; g.beginPath(); g.arc(w * 0.86, h * 0.3, 13, 0, TAU); g.fill();
  } else if (type === 3) { // ink bamboo and a line of verse
    for (let k = 0; k < 7; k++) { const x = w * (0.05 + k * 0.1 + r() * 0.04); g.strokeStyle = k % 2 ? '#3d5c3a' : '#22301f'; g.lineWidth = 2 + r() * 2; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 8, 0); g.stroke(); for (let l = 0; l < 4; l++) { g.fillStyle = '#2f4a2c'; g.beginPath(); g.ellipse(x + 10 + r() * 14, h * r(), 9, 2.4, r() * 2 - 1, 0, TAU); g.fill(); } }
    for (let k = 0; k < 4; k++) label(g, ['清', '风', '明', '月'][k], w * 0.86, h * (0.18 + k * 0.2), 13, '#1b1b1b', undefined, CJK);
    g.fillStyle = '#c4171d'; g.fillRect(w * 0.92, h * 0.7, 9, 9);
  } else { // landscape bands
    scene(g, i * 3, w, h, r, PALS[(i * 3) % PALS.length]);
    for (let k = 0; k < 9; k++) blossom(g, w * r(), h * r() * 0.5, 4 + r() * 4, '#fff', '#f6d24a');
  }
  // rim binding and an inner line
  g.fillStyle = type === 1 || type === 5 ? '#d9b24c' : type === 3 ? '#2a2a2a' : '#7a1016'; g.fillRect(0, 0, w, 4);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 3, w, 3);
  // pleats: light falls on one flank of each fold
  const pl = 36;
  for (let k = 0; k < pl; k++) { g.fillStyle = k % 2 ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.1)'; g.fillRect((k / pl) * w, 0, w / pl, h); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect((k / pl) * w, 0, 0.7, h); }
}

const SLOGANS = ['CHINATOWN', 'LION CITY', 'KOPI FIRST', 'SG WITH LOVE', 'PAGODA ST', 'MAKAN TIME', '牛车水', 'STAY SHIOK', 'GARDEN CITY', 'TEH TARIK CLUB', 'LITTLE RED DOT', '吉祥如意'];
function drawTote(g: G, w: number, h: number, i: number) {
  const r = rng(i * 31 + 6);
  const ground = ['#e6dcc4', '#e6dcc4', '#1c1c20', '#e6dcc4', '#1f3a66', '#e6dcc4', '#b3261e', '#e9e2cf', '#22443a', '#e6dcc4', '#f1b9c6', '#e6dcc4'][i % 12], dk = ['#1c1c20', '#1f3a66', '#b3261e', '#22443a'].includes(ground);
  g.fillStyle = ground; g.fillRect(0, 0, w, h);
  // canvas weave flecks
  for (let k = 0; k < 900; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'; g.fillRect(r() * w, r() * h, 1.4, 0.7); }
  const ink = dk ? '#f4efe2' : ['#1c1c20', '#b3261e', '#1f3a66', '#22443a'][i % 4];
  const style = i % 4;
  if (style === 0) { g.save(); g.translate(w * 0.16, h * 0.2); g.beginPath(); g.roundRect(0, 0, w * 0.68, h * 0.46, 6); g.clip(); scene(g, i * 2 + 1, w * 0.68, h * 0.46, r, PALS[(i * 2 + 1) % PALS.length]); g.restore(); label(g, SLOGANS[i % 12], w / 2, h * 0.78, 13, ink, undefined, COND, 700, w * 0.8); }
  else if (style === 1) { label(g, SLOGANS[i % 12], w / 2, h * 0.36, 20, ink, undefined, SERIF, 700, w * 0.82); g.fillStyle = ink; g.fillRect(w * 0.2, h * 0.47, w * 0.6, 2); label(g, 'SINGAPORE', w / 2, h * 0.56, 10, ink, undefined, SANS, 400, w * 0.7); g.save(); g.translate(w * 0.34, h * 0.64); g.beginPath(); g.arc(w * 0.16, w * 0.16, w * 0.16, 0, TAU); g.clip(); scene(g, i + 3, w * 0.32, w * 0.32, r, PALS[(i + 4) % PALS.length]); g.restore(); }
  else if (style === 2) { g.save(); g.translate(w * 0.1, h * 0.16); scene(g, i * 5, w * 0.8, h * 0.62, r, [ground, ground, ink, dk ? '#f2c14e' : '#e8505b', ink, ground]); g.restore(); label(g, SLOGANS[i % 12], w / 2, h * 0.88, 11, ink, undefined, COND, 700, w * 0.8); }
  else { for (let k = 0; k < 3; k++) label(g, SLOGANS[(i + k) % 12], w / 2, h * (0.3 + k * 0.19), 15, k === 1 ? (dk ? '#f2c14e' : '#e8505b') : ink, undefined, SANS, 700, w * 0.84); }
  // hem and handle stitching at the mouth
  g.strokeStyle = dk ? 'rgba(255,255,255,0.35)' : 'rgba(60,40,20,0.4)'; g.setLineDash([3, 2]); g.lineWidth = 1; g.beginPath(); g.moveTo(0, 7); g.lineTo(w, 7); g.stroke();
  for (const x of [w * 0.29, w * 0.71]) g.strokeRect(x - 5, 1, 10, 12);
  g.setLineDash([]);
  g.fillStyle = grad(g, 0, 0, 0, h, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.12)'); g.fillRect(0, 0, w, h);
}

function drawTee(g: G, w: number, h: number, i: number) {
  const r = rng(i * 37 + 8);
  const ground = ['#f4f2ec', '#16161a', '#c4171d', '#f4f2ec', '#1d3f73', '#9aa3a8', '#f4f2ec', '#24604a', '#f1c232', '#16161a', '#f29cb4', '#f4f2ec'][i % 12], dk = ['#16161a', '#c4171d', '#1d3f73', '#24604a'].includes(ground);
  g.fillStyle = ground; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 500; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; g.fillRect(r() * w, r() * h, 1, 2); }
  const ink = dk ? '#f6f1e4' : ['#16161a', '#c4171d', '#1d3f73'][i % 3];
  // chest print
  const px = w * 0.27, py = h * 0.3, pw = w * 0.46, phh = h * 0.34;
  if (i % 3 === 0) { g.save(); g.translate(px, py); g.beginPath(); g.rect(0, 0, pw, phh * 0.8); g.clip(); scene(g, i * 3 + 2, pw, phh * 0.8, r, PALS[(i * 5 + 2) % PALS.length]); g.restore(); label(g, SLOGANS[(i + 5) % 12], w / 2, py + phh * 0.95, 9, ink, undefined, COND, 700, pw); }
  else if (i % 3 === 1) { label(g, 'I', w * 0.36, py + phh * 0.3, 22, ink, undefined, SANS); label(g, '♥', w * 0.5, py + phh * 0.3, 24, '#e0222e', undefined, SANS); label(g, 'SG', w * 0.66, py + phh * 0.3, 22, ink, undefined, SANS); label(g, SLOGANS[(i + 2) % 12], w / 2, py + phh * 0.72, 9, ink, undefined, COND, 700, pw); }
  else { g.save(); g.translate(w / 2 - pw * 0.4, py); g.beginPath(); g.arc(pw * 0.4, pw * 0.4, pw * 0.4, 0, TAU); g.clip(); scene(g, i * 7 + 3, pw * 0.8, pw * 0.8, r, PALS[(i * 3 + 7) % PALS.length]); g.restore(); label(g, SLOGANS[(i + 8) % 12], w / 2, py + pw * 0.95, 10, ink, undefined, SERIF, 700, pw * 1.2); }
  // collar rib and shoulder seams, sleeve hems
  g.strokeStyle = dk ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)'; g.lineWidth = 3; g.beginPath(); g.ellipse(w / 2, 0, w * 0.13, h * 0.085, 0, 0, Math.PI); g.stroke();
  g.lineWidth = 0.8; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + s * w * 0.3, h * 0.02); g.lineTo(w / 2 + s * w * 0.36, h * 0.3); g.stroke(); g.beginPath(); g.moveTo(w / 2 + s * w * 0.5, h * 0.22); g.lineTo(w / 2 + s * w * 0.4, h * 0.3); g.stroke(); }
  g.setLineDash([2, 2]); g.beginPath(); g.moveTo(0, h - 5); g.lineTo(w, h - 5); g.stroke(); g.setLineDash([]);
  // a size sticker, as stock carries
  if (i % 2) { g.fillStyle = '#fff'; g.fillRect(w * 0.6, h * 0.12, 3, 16); label(g, ['S', 'M', 'L', 'XL'][i % 4], w * 0.6 + 1.5, h * 0.12 + 8, 3, '#111', undefined, SANS); }
}

function drawPlush(g: G, w: number, h: number, i: number) {
  const P = PLUSH[i], sp = PLUSH_SPECIES[P.sp], fur = FURS[P.fur];
  g.fillStyle = fur; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.5, darkFur = P.fur === 6;
  const eye = (x: number, y: number, R: number) => { g.fillStyle = '#121212'; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - R * 0.3, y - R * 0.35, R * 0.35, 0, TAU); g.fill(); };
  if (sp === 'panda') for (const s of [-1, 1]) { g.fillStyle = '#1b1b1b'; g.beginPath(); g.ellipse(cx + s * 8, cy - 4, 5, 6.5, s * 0.4, 0, TAU); g.fill(); }
  // muzzle
  g.fillStyle = darkFur ? '#d8d2c8' : sp === 'lion' ? '#f3e1b6' : 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(cx, cy + 5, 9, 6.5, 0, 0, TAU); g.fill();
  for (const s of [-1, 1]) {
    g.fillStyle = 'rgba(240,110,130,0.55)'; g.beginPath(); g.ellipse(cx + s * 13, cy + 3, 3.4, 2.2, 0, 0, TAU); g.fill();
    if (sp === 'cat') { g.strokeStyle = 'rgba(40,40,40,0.6)'; g.lineWidth = 0.6; for (const dy of [-1, 2]) { g.beginPath(); g.moveTo(cx + s * 7, cy + 5 + dy); g.lineTo(cx + s * 18, cy + 4 + dy * 2); g.stroke(); } }
  }
  g.strokeStyle = '#2a1c16'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(cx, cy + 4); g.lineTo(cx, cy + 6.5); g.moveTo(cx - 3.5, cy + 7.5); g.quadraticCurveTo(cx, cy + 9.5, cx + 3.5, cy + 7.5); g.stroke();
  if (sp === 'dog') { g.fillStyle = 'rgba(90,60,40,0.55)'; g.beginPath(); g.ellipse(cx - 9, cy - 5, 6, 7, 0.3, 0, TAU); g.fill(); }
  // an embroidered patch on the belly of some
  if (i % 3 === 0) { g.fillStyle = '#c4171d'; g.beginPath(); g.moveTo(cx, cy + 26); g.bezierCurveTo(cx - 9, cy + 18, cx - 5, cy + 12, cx, cy + 17); g.bezierCurveTo(cx + 5, cy + 12, cx + 9, cy + 18, cx, cy + 26); g.fill(); label(g, 'SG', cx, cy + 19, 4.5, '#fff', undefined, SANS); }
}

function drawPendant(g: G, w: number, h: number, i: number) {
  const r = rng(i * 41 + 3), shape = pendantShape(i);
  const red = i % 3 !== 1;
  g.fillStyle = red ? '#c4171d' : '#d9b24c'; g.fillRect(0, 0, w, h);
  g.save(); outlinePath(g, shape, w, h, 0.9); g.clip();
  g.fillStyle = red ? grad(g, 0, 0, w, h, '#d9242b', '#9c0f15') : grad(g, 0, 0, w, h, '#f1d47a', '#b58a2a'); g.fillRect(0, 0, w, h);
  const ink = red ? '#f6d67a' : '#b3161c';
  const what = i % 10;
  if (what === 0 || what === 4 || what === 8) label(g, ['福', '囍', '吉'][what / 4], w / 2, h / 2, 26, ink, undefined, CJK);
  else if (what === 1) { g.strokeStyle = ink; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h / 2, 14, 0, TAU); g.stroke(); g.strokeRect(w / 2 - 5, h / 2 - 5, 10, 10); }
  else if (what === 2) { g.fillStyle = ink; g.beginPath(); g.ellipse(w / 2, h / 2, 17, 8, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(w / 2 + 14, h / 2); g.lineTo(w / 2 + 22, h / 2 - 8); g.lineTo(w / 2 + 22, h / 2 + 8); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(w / 2 - 10, h / 2 - 2, 1.5, 0, TAU); g.fill(); }
  else if (what === 3) { g.fillStyle = ink; g.beginPath(); g.arc(w / 2, h * 0.38, 8, 0, TAU); g.fill(); g.beginPath(); g.arc(w / 2, h * 0.62, 13, 0, TAU); g.fill(); }
  else if (what === 5) { for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#f6d67a' : '#fff'; g.beginPath(); g.ellipse(w / 2 + (k - 2) * 5, h / 2 + Math.abs(k - 2) * 3, 3, 14, (k - 2) * 0.2, 0, TAU); g.fill(); } }
  else if (what === 6) { g.fillStyle = ink; g.beginPath(); g.moveTo(w * 0.2, h * 0.6); g.quadraticCurveTo(w / 2, h * 0.2, w * 0.8, h * 0.6); g.lineTo(w * 0.68, h * 0.72); g.lineTo(w * 0.32, h * 0.72); g.fill(); }
  else if (what === 7) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w / 2, h * 0.56, 12, 14, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(w / 2, h * 0.34, 9, 0, TAU); g.fill(); g.fillStyle = '#111'; for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 3.5, h * 0.33, 1.3, 0, TAU); g.fill(); } g.fillStyle = '#c4171d'; g.fillRect(w / 2 - 7, h * 0.43, 14, 2.5); }
  else blossom(g, w / 2, h / 2, 15, ink, '#fff');
  for (let k = 0; k < 30; k++) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(r() * w, r() * h, 1, 1); }
  g.restore();
  outlinePath(g, shape, w, h, 0.9); g.strokeStyle = red ? '#f1c75b' : '#8d0f16'; g.lineWidth = 2; g.stroke();
}

function drawLantern(g: G, w: number, h: number, i: number) {
  const ground = [['#d9242b', '#a01218'], ['#e0262d', '#7c0d12'], ['#f29cb4', '#e0607f'], ['#e2b33a', '#b8811c']][i % 4];
  g.fillStyle = grad(g, 0, 0, 0, h, ground[1], ground[0], ground[0], ground[1]); g.fillRect(0, 0, w, h);
  const ink = i === 3 ? '#b3161c' : '#f6d67a';
  for (let k = 0; k < 4; k++) {
    const x = (k + 0.5) * (w / 4);
    if (i % 2 === 0) label(g, ['福', '春', '吉', '喜'][(k + i) % 4], x, h / 2, 22, ink, undefined, CJK);
    else blossom(g, x, h / 2, 11, ink, '#fff');
  }
  g.fillStyle = ink; g.fillRect(0, 5, w, 3); g.fillRect(0, h - 8, w, 3);
  // paper ribs
  for (let k = 0; k < 12; k++) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect((k / 12) * w, 0, 1, h); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect((k / 12) * w + 1.5, 0, 2, h); }
}

let softCanvas: HTMLCanvasElement | null = null;
export function drawSoft(): HTMLCanvasElement {
  if (softCanvas) return softCanvas;
  const c = mk(1024), g = c.getContext('2d')!;
  g.fillStyle = '#3a3030'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < NC.fan; i++) cell(g, fanCell(i), (g2, w, h) => drawFan(g2, w, h, i));
  for (let i = 0; i < NC.tote; i++) cell(g, toteCell(i), (g2, w, h) => drawTote(g2, w, h, i));
  for (let i = 0; i < NC.tee; i++) cell(g, teeCell(i), (g2, w, h) => drawTee(g2, w, h, i));
  for (let i = 0; i < NC.plush; i++) cell(g, plushCell(i), (g2, w, h) => drawPlush(g2, w, h, i));
  for (let i = 0; i < NC.pendant; i++) cell(g, pendantCell(i), (g2, w, h) => drawPendant(g2, w, h, i));
  for (let i = 0; i < NC.lantern; i++) cell(g, lanternCell(i), (g2, w, h) => drawLantern(g2, w, h, i));
  FURS.forEach((f, i) => cell(g, furCell(i), (g2, w, h) => { g2.fillStyle = f; g2.fillRect(0, 0, w, h); }));
  const sw: Record<keyof typeof SSW, string> = { knot: '#c4171d', gold: '#d2a93f', cord: '#b3161c', bamboo: '#b98f52', hanger: '#1f1f22', strap: '#d8d2c4', thread: '#cc1d24', threadGold: '#d9b040', tag: '#f2f0ea' };
  for (const k of Object.keys(SSW) as (keyof typeof SSW)[]) cell(g, SSW[k], (g2, w, h) => {
    g2.fillStyle = sw[k]; g2.fillRect(0, 0, w, h);
    if (k === 'knot') { g2.strokeStyle = 'rgba(0,0,0,0.3)'; g2.lineWidth = 1; for (let d = -h; d < w; d += 5) { g2.beginPath(); g2.moveTo(d, 0); g2.lineTo(d + h, h); g2.moveTo(d + h, 0); g2.lineTo(d, h); g2.stroke(); } }
    if (k === 'thread' || k === 'threadGold') { for (let x = 0; x < w; x += 2) { g2.fillStyle = x % 4 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.14)'; g2.fillRect(x, 0, 1, h); } }
    if (k === 'bamboo') { for (let y = 0; y < h; y += 3) { g2.fillStyle = 'rgba(60,30,0,0.12)'; g2.fillRect(0, y, w, 1); } }
  });
  printFinish(c, 57, 0.35);
  return (softCanvas = c);
}

// ---- finishing: ink mottle, grain, a soft edge --------------------------------------------------------

function vn(x: number, y: number, s: number) {
  const h = (i: number, j: number) => { let t = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177)) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (h(x0, y0) * (1 - sx) + h(x0 + 1, y0) * sx) * (1 - sy) + (h(x0, y0 + 1) * (1 - sx) + h(x0 + 1, y0 + 1) * sx) * sy;
}
export function printFinish(c: HTMLCanvasElement, seed: number, soften: number) {
  const g = c.getContext('2d')!, S = c.width;
  // the soft edge of offset print: a part of the image laid back over itself, blurred
  const t = mk(S); const tg = t.getContext('2d')!; tg.filter = 'blur(0.7px)'; tg.drawImage(c, 0, 0);
  g.globalAlpha = soften; g.drawImage(t, 0, 0); g.globalAlpha = 1;
  const id = g.getImageData(0, 0, S, S), d = id.data;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4;
      const mott = (vn(x / 19, y / 19, seed) - 0.5) * 0.1 + (vn(x / 5, y / 5, seed + 1) - 0.5) * 0.06;
      const grain = (vn(x * 1.7, y * 1.7, seed + 2) - 0.5) * 12;
      const lum = d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11;
      for (let ch = 0; ch < 3; ch++) {
        // ink never reaches full saturation or pure white on cheap stock
        let v = d[k + ch] * 0.9 + lum * 0.1;
        v = 8 + v * 0.93;
        d[k + ch] = Math.max(0, Math.min(255, v * (1 + mott) + grain));
      }
    }
  g.putImageData(id, 0, 0);
}

export interface Surf { emboss: number; wrinkle: number; fuzz: number; rough: number; metal: number }
/** Normal and ORM maps at half size from the albedo: relief from the print itself, film wrinkles, fur fuzz. */
export function mapsFrom(a: HTMLCanvasElement, set: string, at: (x: number, y: number) => Surf, quality = 0.9): BakedImage[] {
  const S = a.width, d = a.getContext('2d')!.getImageData(0, 0, S, S).data;
  const H = new Float32Array(S * S), R = new Float32Array(S * S), M = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x, s = at(x, y);
      const lum = (d[k * 4] * 0.3 + d[k * 4 + 1] * 0.59 + d[k * 4 + 2] * 0.11) / 255;
      const wr = vn(x / 15 + y / 40, y / 24 - x / 55, 7) * 0.8 + vn(x / 6, y / 7.5, 8) * 0.2;
      H[k] = s.emboss * lum + s.wrinkle * wr + s.fuzz * vn(x * 0.9, y * 0.9, 9);
      R[k] = Math.max(0.04, Math.min(1, s.rough + (vn(x / 6, y / 6, 11) - 0.5) * 0.12));
      M[k] = s.metal;
    }
  const h = S / 2, n = new Uint8ClampedArray(h * h * 4), o = new Uint8ClampedArray(h * h * 4);
  const at2 = (x: number, y: number) => H[Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < h; x++) {
      const X = x * 2, Y = y * 2, k = (y * h + x) * 4;
      const dx = at2(X + 2, Y) + at2(X + 2, Y + 1) - at2(X - 1, Y) - at2(X - 1, Y + 1), dy = at2(X, Y + 2) + at2(X + 1, Y + 2) - at2(X, Y - 1) - at2(X + 1, Y - 1);
      const nx = -dx * 2.2, ny = dy * 2.2, il = 1 / Math.hypot(nx, ny, 1);
      n[k] = (nx * il * 0.5 + 0.5) * 255; n[k + 1] = (ny * il * 0.5 + 0.5) * 255; n[k + 2] = (il * 0.5 + 0.5) * 255; n[k + 3] = 255;
      const kk = Y * S + X;
      o[k] = 255; o[k + 1] = ((R[kk] + R[kk + 1] + R[kk + S] + R[kk + S + 1]) / 4) * 255; o[k + 2] = M[kk] * 255; o[k + 3] = 255;
    }
  const put = (px: Uint8ClampedArray) => { const c = mk(h); c.getContext('2d')!.putImageData(new ImageData(px, h, h), 0, 0); return c; };
  return [{ file: `${set}_a.webp`, canvas: a, quality }, { file: `${set}_n.webp`, canvas: put(n), quality: 0.9 }, { file: `${set}_o.webp`, canvas: put(o), quality: 0.9 }];
}
const inR = (r: Rect, x: number, y: number) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
export function goodsSurf(x: number, y: number): Surf {
  if (y < 280) {
    if (y >= 140 && x >= 336 && x < 912) return { emboss: 1.1, wrinkle: 0, fuzz: 0, rough: 0.22, metal: 0.75 }; // enamel in metal
    if (x >= 912 && y >= 140) return inR(GSW.chrome, x, y) || inR(GSW.gold, x, y) || inR(GSW.foil, x, y) ? { emboss: 0, wrinkle: 0, fuzz: 0, rough: 0.28, metal: 1 } : { emboss: 0, wrinkle: 0, fuzz: 0, rough: 0.5, metal: 0 };
    return { emboss: 0.15, wrinkle: 1.3, fuzz: 0, rough: 0.14, metal: 0 }; // cellophane over card
  }
  if (y < 664) return x < 960 ? { emboss: 1.6, wrinkle: 0, fuzz: 0.08, rough: 0.3, metal: 0 } : { emboss: 0, wrinkle: 0.2, fuzz: 0, rough: 0.6, metal: 0 }; // resin magnets / price cards
  if (y < 904) return (y < 784 || x < 576) ? { emboss: 0.2, wrinkle: 1.9, fuzz: 0, rough: 0.24, metal: 0.25 } : { emboss: 0, wrinkle: 0.1, fuzz: 0, rough: 0.45, metal: 0 }; // foil bags / toppers
  return { emboss: 0.1, wrinkle: 0.15, fuzz: 0, rough: x < 768 ? 0.42 : 0.5, metal: 0 };
}
export function softSurf(x: number, y: number): Surf {
  if (y < 384) return { emboss: 0.1, wrinkle: 0.12, fuzz: 0.04, rough: 0.62, metal: 0 }; // fan paper / silk
  if (y >= 528 && y < 672 && x >= 512) return { emboss: 0.15, wrinkle: 0, fuzz: 0, rough: 0.95, metal: 0 }; // plush faces
  if (y >= 976) {
    if (x < 480) return { emboss: 0, wrinkle: 0, fuzz: 0, rough: 0.96, metal: 0 }; // fur (its pile is the detail tile)
    if (inR(SSW.gold, x, y)) return { emboss: 0, wrinkle: 0.3, fuzz: 0, rough: 0.35, metal: 0.8 };
    if (inR(SSW.hanger, x, y)) return { emboss: 0, wrinkle: 0, fuzz: 0, rough: 0.35, metal: 0 };
    return { emboss: 0.8, wrinkle: 0, fuzz: 0.3, rough: 0.7, metal: 0 };
  }
  if (y >= 824 && x >= 512) return y < 900 ? { emboss: 0.9, wrinkle: 0, fuzz: 0.1, rough: 0.4, metal: 0.3 } : { emboss: 0.5, wrinkle: 0.4, fuzz: 0, rough: 0.5, metal: 0 }; // pendants / lantern paper
  return { emboss: 0.05, wrinkle: 0.07, fuzz: 0.08, rough: 0.9, metal: 0 }; // cotton (its weave is the detail tile)
}

// ---- sprites for the far panels -----------------------------------------------------------------------

function blit(g: G, src: HTMLCanvasElement, r: Rect, x: number, y: number, w: number, h: number) { g.drawImage(src, r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, x, y, w, h); }
/**
 * Draws one item as seen from in front, at `ppm` pixels a metre. The context is already at the
 * item's origin, turned to its roll, y down.
 */
export function sprite(g: G, it: Item, ppm: number, A: HTMLCanvasElement, S: HTMLCanvasElement) {
  const m = (v: number) => v * ppm, s = it.s ?? 1;
  switch (it.f) {
    case 'card': {
      const n = it.n ?? 1; if (!n) return;
      for (let k = Math.min(n - 1, 3); k >= 0; k--) { blit(g, A, cardCell(it.d), m(-GS.cardW / 2 + k * 0.006), m(-0.009 + k * 0.002), m(GS.cardW), m(GS.cardH)); }
      if (it.d2 !== undefined) {
        g.strokeStyle = '#c8cbd0'; g.lineWidth = Math.max(0.6, m(0.0016)); g.beginPath(); g.arc(0, m(0.052), m(GS.ringR), 0, TAU); g.stroke();
        blit(g, A, charmCell(it.d2), m(-GS.charmW / 2), m(0.052 + GS.ringR + 0.01), m(GS.charmW), m(GS.charmH));
      }
      return;
    }
    case 'magnet': {
      const w = m(GS.magnet * s * magnetAspect(it.d)), h = m(GS.magnet * s);
      g.save(); g.translate(-w / 2, -h / 2); outlinePath(g, magnetShape(it.d), w, h, 1, 24); g.clip(); blit(g, A, magnetCell(it.d), 0, 0, w, h); g.restore();
      return;
    }
    case 'snack': blit(g, A, snackCell(it.d), m(-GS.snackW / 2), m(-GS.snackH), m(GS.snackW), m(GS.snackH)); return;
    case 'box': { const c = boxCell(it.d); g.drawImage(A, c[0] + 2, c[1] + 70, c[2] - 4, 24, m(-0.065), m(-0.05), m(0.13), m(0.05)); return; }
    case 'price': { const c = priceCell(it.d), w = m(s * (it.d < 4 ? 0.085 : it.d < 6 ? 0.36 : 0.24)), h = w * (c[3] / c[2]), lift = it.d < 4 ? m(0.05) : 0; blit(g, A, c, -w / 2, -lift - h, w, h); return; }
    case 'plush': {
      const r = m(GS.plush * s), P = PLUSH[it.d % NC.plush], sp = PLUSH_SPECIES[P.sp];
      g.fillStyle = FURS[P.fur];
      for (const sx of [-1, 1]) { g.beginPath(); if (sp === 'rabbit') g.ellipse(sx * r * 0.36, -r * 1.35, r * 0.2, r * 0.6, 0, 0, TAU); else g.arc(sx * r * 0.72, -r * 0.72, r * 0.32, 0, TAU); g.fill(); g.beginPath(); g.ellipse(sx * r * 0.5, r * 0.7, r * 0.3, r * 0.24, 0, 0, TAU); g.fill(); }
      g.beginPath(); g.ellipse(0, 0, r * 1.08, r * 0.95, 0, 0, TAU); g.fill();
      g.save(); g.beginPath(); g.ellipse(0, 0, r * 0.95, r * 0.85, 0, 0, TAU); g.clip(); blit(g, S, plushCell(it.d % NC.plush), -r * 1.5, -r * 1.5, r * 3, r * 3); g.restore();
      g.fillStyle = '#141414'; for (const sx of [-1, 0, 1]) { g.beginPath(); g.arc(sx * r * 0.36, sx ? -r * 0.13 : r * 0.08, r * 0.085, 0, TAU); g.fill(); }
      return;
    }
    case 'tote': {
      g.strokeStyle = 'rgba(200,190,170,0.9)'; g.lineWidth = Math.max(1, m(0.02)); g.beginPath(); g.moveTo(m(-0.07), m(GS.toteDrop)); g.quadraticCurveTo(0, m(-0.02), m(0.07), m(GS.toteDrop)); g.stroke();
      blit(g, S, toteCell(it.d), m(-GS.toteW / 2), m(GS.toteDrop), m(GS.toteW), m(GS.toteH));
      return;
    }
    case 'tee': {
      const W = m(GS.teeW), H = m(GS.teeH), y0 = m(0.085);
      g.save(); g.beginPath();
      g.moveTo(-W * 0.14, y0); g.lineTo(W * 0.14, y0); g.lineTo(W / 2, y0 + H * 0.25); g.lineTo(W * 0.4, y0 + H * 0.32); g.lineTo(W * 0.4, y0 + H); g.lineTo(-W * 0.4, y0 + H); g.lineTo(-W * 0.4, y0 + H * 0.32); g.lineTo(-W / 2, y0 + H * 0.25); g.closePath(); g.clip();
      blit(g, S, teeCell(it.d), -W / 2, y0, W, H); g.restore();
      return;
    }
    case 'fan': {
      const R = m(GS.fanR * s), span = it.n ?? 2.6, c = fanCell(it.d), r0 = R * 0.4, N = span < 0.5 ? 2 : 30;
      g.strokeStyle = '#a8804a'; g.lineWidth = Math.max(0.6, m(0.004));
      for (let k = 0; k <= 8; k++) { const a = (k / 8 - 0.5) * span; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a) * r0, -Math.cos(a) * r0); g.stroke(); }
      for (let k = 0; k < N; k++) {
        const a = ((k + 0.5) / N - 0.5) * span, wd = (span / N) * R * 1.1;
        g.save(); g.rotate(a); g.drawImage(S, c[0] + 1 + (k / N) * (c[2] - 2), c[1] + 1, (c[2] - 2) / N, c[3] - 2, -wd / 2, -R, wd, R - r0); g.restore();
      }
      return;
    }
    case 'charm': {
      g.strokeStyle = '#b3161c'; g.lineWidth = Math.max(0.6, m(0.003)); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, m(0.18 * s)); g.stroke();
      g.fillStyle = '#c4171d'; g.save(); g.translate(0, m(0.07 * s)); g.rotate(Math.PI / 4); g.fillRect(m(-0.018 * s), m(-0.018 * s), m(0.036 * s), m(0.036 * s)); g.restore();
      blit(g, S, pendantCell(it.d % NC.pendant), m(-0.023 * s), m(0.102 * s), m(0.046 * s), m(0.066 * s));
      g.fillStyle = it.d % 3 === 1 ? '#d9b040' : '#cc1d24'; g.fillRect(m(-0.009 * s), m(0.178 * s), m(0.018 * s), m(0.12 * s));
      return;
    }
    case 'lantern': {
      const R = m(GS.lanternR * s), H = m(GS.lanternH * s), c = lanternCell(it.d), y0 = m(0.07);
      g.strokeStyle = '#7c0d12'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, y0); g.stroke();
      g.save(); g.beginPath(); g.ellipse(0, y0 + H / 2, R, H / 2, 0, 0, TAU); g.clip(); g.drawImage(S, c[0] + 20, c[1] + 1, 64, c[3] - 2, -R, y0, R * 2, H); g.restore();
      g.fillStyle = '#d2a93f'; g.fillRect(-R * 0.45, y0 - 1, R * 0.9, 2); g.fillRect(-R * 0.45, y0 + H - 1, R * 0.9, 2);
      g.fillStyle = it.d % 2 ? '#d9b040' : '#cc1d24'; g.fillRect(-1, y0 + H, 2, m(0.09));
      return;
    }
  }
}
