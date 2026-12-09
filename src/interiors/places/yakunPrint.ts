// Ya Kuan: everything printed. Two 1024 atlases (room/setup.ts): LIT for the menu lightboxes, the
// number displays and the signs, PAPER for posters, notices, stickers and the newspaper. Both are
// transparent where nothing is painted, so shaped signs and window vinyl can be cut out.
// The shop, its wording and its artwork are invented (docs/licensing/NAMES.md); prices and menu lines
// are the room's own (menus.ts). Faces: room/fonts.ts.
import type { PrintAtlas, Reg } from '../room/bake';
import { ageSurface, fitText } from '../kit';
import { face, faceFn } from '../room/fonts';
import { lcg } from '../room/noise';
import { MAROON } from './yakunDims';

const R = (x: number, y: number, w: number, h: number): Reg => ({ x, y, w, h });
export const LIT = {
  menuL: R(0, 0, 740, 407),
  menuR: R(0, 411, 740, 407),
  sign: R(0, 822, 760, 180),
  ledDrink: R(744, 0, 270, 112),
  ledFood: R(744, 116, 270, 112),
  pickup: R(744, 232, 270, 104),
  trayRet: R(744, 340, 270, 104),
  seal: R(744, 448, 130, 200),
  order: R(744, 652, 270, 104),
  open: R(764, 822, 256, 128),
  num: R(878, 448, 140, 60),
};
export const PAPER = {
  posters: [R(0, 0, 240, 332), R(244, 0, 240, 332), R(488, 0, 240, 332), R(732, 0, 240, 332)],
  kopiGuide: R(0, 336, 300, 420),
  calendar: R(304, 336, 200, 300),
  licence1: R(508, 336, 150, 212),
  licence2: R(662, 336, 150, 212),
  grade: R(816, 336, 160, 202),
  staff: R(508, 552, 260, 86),
  hours: R(304, 640, 200, 280),
  noSmoking: R(508, 642, 96, 96),
  cctv: R(608, 642, 96, 96),
  cashless: R(708, 642, 96, 96),
  push: R(808, 642, 110, 96),
  newspaper: R(0, 760, 300, 220),
  promo: R(508, 742, 200, 280),
  trayCard: R(712, 742, 100, 140),
  fireSign: R(816, 742, 96, 96),
  wetFloor: R(712, 886, 120, 130),
  boxLabel: R(836, 842, 180, 120),
};
type C2 = CanvasRenderingContext2D;
const CREAM = '#fbf7ee', INK = '#2b1a14', BROWN = '#5a3a2a';
const mid = (c: C2) => { c.textAlign = 'center'; c.textBaseline = 'middle'; };

// ---------------------------------------------------------------- small drawings
/** A slice of kaya toast seen from the side: two browned slices, green-brown kaya, a slab of butter. */
function drawToast(c: C2, x: number, y: number, w: number, h: number) {
  c.save();
  c.translate(x, y);
  const rr = (yy: number, hh: number, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(0, yy, w, hh, hh * 0.35); c.fill(); };
  rr(0, h * 0.36, '#c98d48');
  rr(h * 0.64, h * 0.36, '#bf8440');
  c.fillStyle = '#6e6a2a';
  c.fillRect(w * 0.03, h * 0.36, w * 0.94, h * 0.12);
  c.fillStyle = '#f3e08a';
  c.fillRect(w * 0.1, h * 0.46, w * 0.7, h * 0.2);
  c.fillStyle = 'rgba(120,70,20,0.35)';
  for (let k = 0; k < 5; k++) c.fillRect(w * (0.1 + k * 0.18), h * 0.05, w * 0.05, h * 0.2);
  c.restore();
}
/** A kopi cup from the side on its saucer. */
function drawCup(c: C2, x: number, y: number, s: number, band = '#2f7a52') {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#fbfaf4';
  c.strokeStyle = 'rgba(60,40,30,0.5)';
  c.lineWidth = Math.max(1, s * 0.03);
  c.beginPath();
  c.ellipse(0, s * 0.5, s * 0.95, s * 0.14, 0, 0, 7);
  c.fill();
  c.stroke();
  c.beginPath();
  c.moveTo(-s * 0.55, -s * 0.45);
  c.lineTo(s * 0.55, -s * 0.45);
  c.quadraticCurveTo(s * 0.5, s * 0.4, s * 0.3, s * 0.45);
  c.lineTo(-s * 0.3, s * 0.45);
  c.quadraticCurveTo(-s * 0.5, s * 0.4, -s * 0.55, -s * 0.45);
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(s * 0.66, -s * 0.05, s * 0.2, s * 0.24, 0, -1.6, 1.6);
  c.stroke();
  c.fillStyle = band;
  c.fillRect(-s * 0.52, -s * 0.18, s * 1.04, s * 0.14);
  c.fillStyle = '#6a3d1f';
  c.beginPath();
  c.ellipse(0, -s * 0.45, s * 0.53, s * 0.09, 0, 0, 7);
  c.fill();
  c.restore();
}
function drawEggs(c: C2, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#fbfaf4';
  c.strokeStyle = 'rgba(60,40,30,0.5)';
  c.lineWidth = Math.max(1, s * 0.03);
  c.beginPath();
  c.ellipse(0, 0, s, s * 0.42, 0, 0, 7);
  c.fill();
  c.stroke();
  c.fillStyle = '#f4f0e2';
  c.beginPath();
  c.ellipse(0, -s * 0.03, s * 0.78, s * 0.28, 0, 0, 7);
  c.fill();
  c.fillStyle = '#f29a22';
  for (const dx of [-0.26, 0.24]) { c.beginPath(); c.ellipse(dx * s, -s * 0.04, s * 0.2, s * 0.12, 0, 0, 7); c.fill(); }
  c.strokeStyle = '#3a1c0a';
  c.lineWidth = s * 0.05;
  c.beginPath();
  c.moveTo(-s * 0.5, s * 0.06);
  c.quadraticCurveTo(0, -s * 0.16, s * 0.5, s * 0.08);
  c.stroke();
  c.restore();
}

// ---------------------------------------------------------------- menu
const SETS: [string, string, string, string, string][] = [
  ['A', 'Kaya Toast with Butter Set', '咖椰牛油吐司套餐', '6.3', '3.0'],
  ['B', 'Kaya Toast with Peanut Set', '咖椰花生吐司套餐', '6.3', '3.0'],
  ['C', 'Butter Sugar Toast Set', '牛油糖吐司套餐', '6.3', '3.0'],
  ['D', 'French Toast with Kaya Set', '法式咖椰吐司套餐', '6.3', '3.0'],
  ['E', 'Smoked Cheese French Toast with Kaya Set', '法式咖椰芝士吐司套餐', '6.7', '3.5'],
  ['F', 'Steamed Bread Set (Kaya Butter / Kaya Peanut)', '蒸面包套餐', '6.4', '3.2'],
];
const DRINKS: [string, string, string, string][] = [
  ['Coffee / Tea', '咖啡 / 奶茶', '2.2', '3.2'],
  ['Coffee-O / Tea-O', '咖啡-O / 茶-O', '2.0', '3.1'],
  ['Coffee-C / Tea-C', '咖啡-C / 奶茶-C', '2.4', '3.4'],
  ['Iced Soya Milk Coffee', '冰豆浆咖啡', '', '4.0'],
  ['Milo', '美禄', '2.6', '3.5'],
];
const SIDES: [string, string, string][] = [
  ['Kaya Toast with Butter', '咖椰牛油吐司', '3.0'],
  ['Soft-Boiled Eggs (2 eggs)', '养生鸡蛋 (两粒)', '2.2'],
  ['Banana Leaf Fish Otah', '香蕉叶鱼乌打', '2.5'],
];
function panelBase(c: C2, w: number, h: number, en: string, cn: string) {
  c.fillStyle = CREAM;
  c.fillRect(0, 0, w, h);
  c.fillStyle = MAROON;
  c.fillRect(0, 0, w, h * 0.135);
  c.fillStyle = '#fff';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.font = face('grot', h * 0.072);
  c.fillText(en, w * 0.025, h * 0.07);
  c.textAlign = 'right';
  c.font = face('heiBold', h * 0.072);
  c.fillText(cn, w * 0.975, h * 0.07);
}
function menuSets(c: C2, w: number, h: number) {
  panelBase(c, w, h, 'Value Set Meals', '超值套餐');
  c.textAlign = 'left';
  c.fillStyle = BROWN;
  c.font = face('hei', h * 0.036);
  c.fillText('Set includes 2 Soft-Boiled Eggs & 1 Hot Coffee / Coffee-O / Tea / Tea-O (Reg)', w * 0.025, h * 0.17);
  c.fillText('套餐包括两粒养生鸡蛋和一杯(中杯)热咖啡/咖啡-O/奶茶/奶茶-O', w * 0.025, h * 0.212);
  const top = h * 0.245, rowH = (h - top - h * 0.015) / SETS.length;
  SETS.forEach(([k, en, cn, p, alc], i) => {
    const y = top + i * rowH;
    if (i % 2 === 0) { c.fillStyle = 'rgba(122,31,43,0.045)'; c.fillRect(0, y, w, rowH); }
    drawToast(c, w * 0.025, y + rowH * 0.2, rowH * 1.05, rowH * 0.6);
    if (i === 0 || i === 3) drawCup(c, w * 0.025 + rowH * 1.35, y + rowH * 0.52, rowH * 0.3);
    else drawEggs(c, w * 0.025 + rowH * 1.38, y + rowH * 0.55, rowH * 0.3);
    c.fillStyle = MAROON;
    c.beginPath();
    c.arc(w * 0.025 + rowH * 2.1, y + rowH / 2, rowH * 0.27, 0, 7);
    c.fill();
    c.fillStyle = '#fff';
    mid(c);
    c.font = face('grot', rowH * 0.36);
    c.fillText(k, w * 0.025 + rowH * 2.1, y + rowH / 2 + 1);
    c.textAlign = 'left';
    c.fillStyle = INK;
    const tx = w * 0.025 + rowH * 2.55, tw = w * 0.8 - tx;
    fitText(c, en, tx, y + rowH * 0.3, tw, faceFn('heiBold'), Math.round(rowH * 0.3));
    c.fillStyle = '#4a2a1f';
    fitText(c, cn, tx, y + rowH * 0.71, tw, faceFn('hei'), Math.round(rowH * 0.32));
    c.textAlign = 'right';
    c.fillStyle = MAROON;
    c.font = face('grot', rowH * 0.42);
    c.fillText(`$${p}`, w * 0.975, y + rowH * 0.38);
    c.fillStyle = '#6b5246';
    c.font = face('hei', rowH * 0.2);
    c.fillText(`单点 a la carte $${alc}`, w * 0.975, y + rowH * 0.78);
  });
}
function menuDrinks(c: C2, w: number, h: number) {
  panelBase(c, w, h, 'Ya Kuan Beverages', '亚宽饮料');
  const cx1 = w * 0.74, cx2 = w * 0.9;
  c.fillStyle = BROWN;
  mid(c);
  c.font = face('heiBold', h * 0.04);
  c.fillText('Hot 热', cx1, h * 0.185);
  c.fillText('Cold 冷', cx2, h * 0.185);
  c.textAlign = 'left';
  c.font = face('hei', h * 0.034);
  c.fillText('Regular 中杯', w * 0.025, h * 0.185);
  const top = h * 0.225, rowH = h * 0.098;
  DRINKS.forEach(([en, cn, hot, cold], i) => {
    const y = top + i * rowH;
    if (i % 2 === 0) { c.fillStyle = 'rgba(122,31,43,0.045)'; c.fillRect(0, y, w, rowH); }
    c.textAlign = 'left';
    c.fillStyle = INK;
    c.font = face('heiBold', rowH * 0.42);
    c.fillText(en, w * 0.025, y + rowH * 0.52);
    c.fillStyle = '#4a2a1f';
    c.font = face('hei', rowH * 0.42);
    c.fillText(cn, w * 0.36, y + rowH * 0.52);
    mid(c);
    c.fillStyle = MAROON;
    c.font = face('grot', rowH * 0.46);
    c.fillText(hot ? `$${hot}` : '–', cx1, y + rowH * 0.52);
    c.fillText(cold ? `$${cold}` : '–', cx2, y + rowH * 0.52);
  });
  // all day sides
  const sy = top + DRINKS.length * rowH + h * 0.02;
  c.fillStyle = MAROON;
  c.fillRect(0, sy, w, h * 0.085);
  c.fillStyle = '#fff';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.font = face('grot', h * 0.05);
  c.fillText('All Day Sides', w * 0.025, sy + h * 0.045);
  c.textAlign = 'right';
  c.font = face('heiBold', h * 0.05);
  c.fillText('全天小吃', w * 0.975, sy + h * 0.045);
  SIDES.forEach(([en, cn, p], i) => {
    const y = sy + h * 0.085 + i * rowH * 0.92;
    c.textAlign = 'left';
    c.fillStyle = INK;
    c.font = face('heiBold', rowH * 0.4);
    c.fillText(en, w * 0.025, y + rowH * 0.48);
    c.fillStyle = '#4a2a1f';
    c.font = face('hei', rowH * 0.4);
    c.fillText(cn, w * 0.46, y + rowH * 0.48);
    c.textAlign = 'right';
    c.fillStyle = MAROON;
    c.font = face('grot', rowH * 0.46);
    c.fillText(`$${p}`, w * 0.975, y + rowH * 0.48);
  });
}

// ---------------------------------------------------------------- signs
function cloudPath(c: C2, x: number, y: number, w: number, h: number, bumps: number) {
  const r = h * 0.18;
  c.beginPath();
  c.moveTo(x + r, y + r);
  for (let i = 0; i < bumps; i++) {
    const x0 = x + r + ((w - 2 * r) * i) / bumps, x1 = x + r + ((w - 2 * r) * (i + 1)) / bumps;
    c.quadraticCurveTo((x0 + x1) / 2, y - r * (0.5 + 0.35 * Math.sin(i * 1.7)), x1, y + r);
  }
  c.quadraticCurveTo(x + w + r * 0.6, y + h / 2, x + w - r, y + h - r);
  for (let i = bumps; i > 0; i--) {
    const x0 = x + r + ((w - 2 * r) * i) / bumps, x1 = x + r + ((w - 2 * r) * (i - 1)) / bumps;
    c.quadraticCurveTo((x0 + x1) / 2, y + h + r * (0.4 + 0.3 * Math.cos(i * 1.3)), x1, y + h - r);
  }
  c.quadraticCurveTo(x - r * 0.6, y + h / 2, x + r, y + r);
  c.closePath();
}
function shopSign(c: C2, w: number, h: number) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#4a1219';
  cloudPath(c, 22, 26, w - 44, h - 44, 9);
  c.fill();
  c.fillStyle = '#6e1c27';
  cloudPath(c, 16, 16, w - 44, h - 44, 9);
  c.fill();
  c.fillStyle = '#fbf8f2';
  mid(c);
  fitText(c, 'Ya Kuan Kaya Toast', w * 0.4, h / 2 - 4, w * 0.58, faceFn('serif'), Math.round(h * 0.34));
  fitText(c, '亚宽咖椰吐司', w * 0.83, h / 2 - 4, w * 0.24, faceFn('song'), Math.round(h * 0.26));
}
function ledBoard(c: C2, w: number, h: number, label: string, big: string, s1: string, s2: string, labelBg: string, labelFg: string) {
  c.fillStyle = '#0d0d0e';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#1a0605';
  c.fillRect(w * 0.04, h * 0.06, w * 0.92, h * 0.6);
  // seven-segment numerals drawn as segments, so no display typeface is needed
  const seg = (x: number, y: number, s: number, d: string) => {
    const on: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
    const t = s * 0.16, W2 = s * 0.56, H2 = s;
    const bar = (k: string, lit: boolean) => {
      c.fillStyle = lit ? '#ff2b1c' : 'rgba(90,16,10,0.55)';
      const hz = (yy: number) => c.fillRect(x + t * 0.6, yy, W2 - t * 1.2, t);
      const vt = (xx: number, yy: number) => c.fillRect(xx, yy + t * 0.6, t, H2 / 2 - t * 1.2);
      if (k === 'a') hz(y);
      if (k === 'g') hz(y + H2 / 2 - t / 2);
      if (k === 'd') hz(y + H2 - t);
      if (k === 'f') vt(x, y);
      if (k === 'b') vt(x + W2 - t, y);
      if (k === 'e') vt(x, y + H2 / 2);
      if (k === 'c') vt(x + W2 - t, y + H2 / 2);
    };
    for (const k of 'abcdefg') bar(k, (on[d] ?? '').includes(k));
  };
  c.shadowColor = '#ff3a20';
  c.shadowBlur = 6;
  [...big].forEach((d, i) => seg(w * 0.08 + i * h * 0.36, h * 0.12, h * 0.48, d));
  [...s1].forEach((d, i) => seg(w * 0.66 + i * h * 0.165, h * 0.11, h * 0.22, d));
  [...s2].forEach((d, i) => seg(w * 0.66 + i * h * 0.165, h * 0.39, h * 0.22, d));
  c.shadowBlur = 0;
  c.fillStyle = labelBg;
  c.fillRect(0, h * 0.7, w, h * 0.3);
  c.fillStyle = labelFg;
  mid(c);
  fitText(c, label, w / 2, h * 0.855, w * 0.94, faceFn('heiBold'), Math.round(h * 0.17));
}
function hangingSign(c: C2, w: number, h: number, en: string, cn: string) {
  c.fillStyle = '#f8f7f3';
  c.fillRect(0, 0, w, h);
  c.fillStyle = MAROON;
  c.fillRect(w * 0.04, h * 0.09, w * 0.92, h * 0.44);
  c.fillStyle = '#fff';
  mid(c);
  fitText(c, en, w / 2, h * 0.315, w * 0.86, faceFn('grot'), Math.round(h * 0.27));
  c.fillStyle = '#3a2a24';
  fitText(c, cn, w / 2, h * 0.76, w * 0.86, faceFn('heiBold'), Math.round(h * 0.29));
  c.strokeStyle = '#d9d6cf';
  c.lineWidth = 4;
  c.strokeRect(2, 2, w - 4, h - 4);
}
function sealBox(c: C2, w: number, h: number) {
  c.fillStyle = '#fbfbf8';
  c.fillRect(0, 0, w, h);
  const s = w * 0.62;
  c.fillStyle = MAROON;
  c.fillRect((w - s) / 2, h * 0.1, s, s);
  c.fillStyle = '#fff';
  mid(c);
  c.font = face('song', s * 0.42);
  c.fillText('亚', w / 2, h * 0.1 + s * 0.29);
  c.fillText('宽', w / 2, h * 0.1 + s * 0.73);
  c.fillStyle = MAROON;
  fitText(c, 'Ya Kuan Kaya Toast', w / 2, h * 0.1 + s + h * 0.1, w * 0.9, faceFn('grot'), Math.round(w * 0.1));
  fitText(c, 'Established 1944', w / 2, h * 0.1 + s + h * 0.19, w * 0.9, faceFn('serif'), Math.round(w * 0.07));
}

// ---------------------------------------------------------------- posters and notices
/** Retro illustrated wall posters, printed in two or three flat inks on cream stock. */
function poster(c: C2, w: number, h: number, k: number) {
  const bg = ['#f3e3c3', '#d8553f', '#2f6b5e', '#f2c14e'][k], fg = ['#7a1f2b', '#fff4dc', '#fbeed3', '#5a2a1a'][k];
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = fg;
  c.lineWidth = 2;
  c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = fg;
  mid(c);
  if (k === 0) {
    c.font = face('serif', w * 0.15);
    c.fillText('KAYA', w / 2, h * 0.15);
    c.fillText('TOAST', w / 2, h * 0.28);
    c.font = face('song', w * 0.11);
    c.fillText('咖椰吐司', w / 2, h * 0.4);
    drawToast(c, w * 0.2, h * 0.5, w * 0.6, h * 0.2);
    c.fillStyle = fg;
    c.font = face('serif', w * 0.06);
    c.fillText('toasted over charcoal since 1944', w / 2, h * 0.84);
    c.font = face('hei', w * 0.055);
    c.fillText('炭烤 · 现涂 · 现吃', w / 2, h * 0.91);
  } else if (k === 1) {
    c.font = face('grot', w * 0.1);
    c.fillText('HOW DO YOU', w / 2, h * 0.12);
    c.fillText('LIKE YOUR EGGS?', w / 2, h * 0.21);
    c.font = face('heiBold', w * 0.09);
    c.fillText('你的鸡蛋要几分熟?', w / 2, h * 0.31);
    drawEggs(c, w / 2, h * 0.56, w * 0.36);
    c.fillStyle = fg;
    c.font = face('hei', w * 0.062);
    c.fillText('dark soy · white pepper', w / 2, h * 0.82);
    c.fillText('黑酱油 · 白胡椒粉', w / 2, h * 0.89);
  } else if (k === 2) {
    c.font = face('serif', w * 0.2);
    c.fillText('KOPI', w / 2, h * 0.17);
    c.font = face('song', w * 0.12);
    c.fillText('咖啡', w / 2, h * 0.31);
    drawCup(c, w * 0.48, h * 0.56, w * 0.24, '#fbeed3');
    c.fillStyle = fg;
    c.font = face('hei', w * 0.07);
    c.fillText('pulled through a sock,', w / 2, h * 0.8);
    c.fillText('the way you like it', w / 2, h * 0.87);
  } else {
    c.fillStyle = MAROON;
    c.fillRect(w * 0.3, h * 0.1, w * 0.4, w * 0.4);
    c.fillStyle = '#fff';
    c.font = face('song', w * 0.16);
    c.fillText('亚', w / 2, h * 0.1 + w * 0.115);
    c.fillText('宽', w / 2, h * 0.1 + w * 0.29);
    c.fillStyle = fg;
    c.font = face('grot', w * 0.078);
    c.fillText('Ya Kuan Coffeestall', w / 2, h * 0.6);
    c.font = face('hei', w * 0.062);
    c.fillText('first stall by the river, 1944', w / 2, h * 0.7);
    c.fillText('this shophouse since 1998', w / 2, h * 0.77);
    c.fillText('老字号 · 八十年如一日', w / 2, h * 0.86);
  }
  ageSurface(c, w, h, 0.14, k + 11);
}
/** How to order kopi: the words that go after "kopi", in two languages. */
function kopiGuide(c: C2, w: number, h: number) {
  c.fillStyle = '#f6efdf';
  c.fillRect(0, 0, w, h);
  c.fillStyle = MAROON;
  c.fillRect(0, 0, w, h * 0.13);
  c.fillStyle = '#fff';
  mid(c);
  c.font = face('grot', h * 0.052);
  c.fillText('HOW TO ORDER KOPI', w / 2, h * 0.045);
  c.font = face('heiBold', h * 0.045);
  c.fillText('怎样点咖啡', w / 2, h * 0.098);
  const rows: [string, string, string, number, number][] = [
    ['Kopi', '咖啡', 'coffee, condensed milk', 0.55, 0.45],
    ['Kopi-O', '咖啡乌', 'black, with sugar', 1, 0],
    ['Kopi-C', '咖啡稀', 'evaporated milk, sugar', 0.6, 0.4],
    ['Kopi-O Kosong', '咖啡乌无糖', 'black, no sugar', 1, 0],
    ['Kopi Siew Dai', '咖啡少甜', 'less sweet', 0.62, 0.38],
    ['Kopi Gau', '咖啡厚', 'extra strong', 0.75, 0.25],
    ['Kopi Po', '咖啡薄', 'weaker', 0.35, 0.3],
    ['Kopi Peng', '咖啡冰', 'iced', 0.5, 0.4],
  ];
  const top = h * 0.155, rh = (h * 0.8) / rows.length;
  rows.forEach(([en, cn, what, coffee, milk], i) => {
    const y = top + i * rh;
    // a glass in section: milk at the bottom, coffee over it, water or ice above
    const gx = w * 0.06, gw = w * 0.11, gh = rh * 0.78;
    c.fillStyle = '#fff';
    c.fillRect(gx, y + rh * 0.1, gw, gh);
    c.fillStyle = '#f1e6c8';
    c.fillRect(gx, y + rh * 0.1 + gh * (1 - milk * 0.7), gw, gh * milk * 0.7);
    c.fillStyle = milk ? '#8a5a2e' : '#3a2010';
    c.fillRect(gx, y + rh * 0.1 + gh * (1 - milk * 0.7 - coffee * 0.6), gw, gh * coffee * 0.6);
    c.strokeStyle = BROWN;
    c.lineWidth = 1.2;
    c.strokeRect(gx, y + rh * 0.1, gw, gh);
    c.textAlign = 'left';
    c.fillStyle = INK;
    c.font = face('heiBold', rh * 0.34);
    c.fillText(en, w * 0.22, y + rh * 0.32);
    c.fillStyle = MAROON;
    c.font = face('heiBold', rh * 0.32);
    c.textAlign = 'right';
    c.fillText(cn, w * 0.95, y + rh * 0.32);
    c.textAlign = 'left';
    c.fillStyle = BROWN;
    c.font = face('hei', rh * 0.26);
    c.fillText(what, w * 0.22, y + rh * 0.72);
    c.strokeStyle = 'rgba(122,31,43,0.2)';
    c.beginPath();
    c.moveTo(w * 0.05, y + rh);
    c.lineTo(w * 0.95, y + rh);
    c.stroke();
  });
  ageSurface(c, w, h, 0.1, 5);
}
function licence(c: C2, w: number, h: number, title: string, cn: string, no: string, lines: string[]) {
  c.fillStyle = '#f6f2e6';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#2f5d8a';
  c.lineWidth = 3;
  c.strokeRect(6, 6, w - 12, h - 12);
  c.lineWidth = 0.8;
  c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = '#1e3a5c';
  mid(c);
  fitText(c, title, w / 2, h * 0.14, w - 30, faceFn('serif'), 11);
  fitText(c, cn, w / 2, h * 0.215, w - 30, faceFn('heiBold'), 10);
  c.fillStyle = '#2a2a2a';
  c.textAlign = 'left';
  c.font = face('hei', 6.4);
  lines.forEach((t, i) => c.fillText(t, 18, h * 0.34 + i * 10.5));
  c.font = face('heiBold', 6.6);
  c.fillText(no, 18, h * 0.285);
  c.strokeStyle = 'rgba(170,40,40,0.75)';
  c.lineWidth = 1.5;
  for (const r of [15, 11]) { c.beginPath(); c.arc(w * 0.72, h * 0.8, r, 0, 7); c.stroke(); }
  c.strokeStyle = '#1a2a6a';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(20, h * 0.84);
  c.bezierCurveTo(32, h * 0.76, 40, h * 0.9, 52, h * 0.8);
  c.bezierCurveTo(58, h * 0.76, 62, h * 0.86, 74, h * 0.82);
  c.stroke();
  ageSurface(c, w, h, 0.1, title.length);
}
function gradeCard(c: C2, w: number, h: number) {
  c.fillStyle = '#f7f6f0';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#1f7a4a';
  c.fillRect(0, 0, w, h * 0.2);
  c.fillStyle = '#ffffff';
  mid(c);
  fitText(c, 'FOOD HYGIENE GRADE', w / 2, h * 0.07, w - 16, faceFn('grot'), 12);
  fitText(c, '食品卫生等级', w / 2, h * 0.15, w - 16, faceFn('heiBold'), 11);
  c.fillStyle = '#1f7a4a';
  c.font = face('serif', h * 0.5);
  c.fillText('A', w / 2, h * 0.52);
  c.fillStyle = '#2a2a2a';
  fitText(c, 'Ya Kuan Kaya Toast · 297 South Bridge Rd', w / 2, h * 0.84, w - 16, faceFn('hei'), 8);
  fitText(c, 'Valid to 有效期至 30 / 06 / 2027', w / 2, h * 0.91, w - 16, faceFn('hei'), 7.5);
  ageSurface(c, w, h, 0.08, 4);
}
/** A month-to-view wall calendar from a supplier: a picture band, the month in two languages, the grid with Sundays in red. */
function calendar(c: C2, w: number, h: number) {
  c.fillStyle = '#fbfaf5';
  c.fillRect(0, 0, w, h);
  const g = c.createLinearGradient(0, 0, 0, h * 0.3);
  g.addColorStop(0, '#c4392e');
  g.addColorStop(1, '#e8a23a');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h * 0.3);
  c.fillStyle = '#fff6da';
  mid(c);
  c.font = face('song', h * 0.085);
  c.fillText('恭喜发财', w / 2, h * 0.11);
  c.font = face('grot', h * 0.036);
  c.fillText('Hock Seng Provisions 福成杂货', w / 2, h * 0.215);
  c.font = face('hei', h * 0.028);
  c.fillText('Coffee powder · sugar · eggs 咖啡粉 · 糖 · 鸡蛋', w / 2, h * 0.265);
  c.fillStyle = '#b3261e';
  c.textAlign = 'left';
  c.font = face('grot', h * 0.075);
  c.fillText('12', w * 0.06, h * 0.375);
  c.font = face('heiBold', h * 0.04);
  c.fillText('DECEMBER 十二月 2026', w * 0.25, h * 0.378);
  const days = ['日', '一', '二', '三', '四', '五', '六'];
  const x0 = w * 0.06, cw = (w * 0.88) / 7, y0 = h * 0.45, ch = h * 0.085;
  mid(c);
  days.forEach((d, i) => { c.fillStyle = i === 0 ? '#b3261e' : '#444'; c.font = face('heiBold', h * 0.034); c.fillText(d, x0 + (i + 0.5) * cw, y0); });
  // 1 December 2026 is a Tuesday
  for (let d = 1; d <= 31; d++) {
    const k = d + 1, col = k % 7, row = Math.floor(k / 7);
    c.fillStyle = col === 0 || d === 25 ? '#b3261e' : '#222';
    c.font = face('grot', h * 0.042);
    c.fillText(String(d), x0 + (col + 0.5) * cw, y0 + (row + 1) * ch);
    if (d === 9) { c.strokeStyle = '#1a3a9a'; c.lineWidth = 1.5; c.beginPath(); c.arc(x0 + (col + 0.5) * cw, y0 + (row + 1) * ch - 1, ch * 0.42, 0, 7); c.stroke(); }
  }
  c.strokeStyle = 'rgba(0,0,0,0.15)';
  for (let r = 0; r <= 5; r++) { c.beginPath(); c.moveTo(x0, y0 + (r + 0.5) * ch); c.lineTo(x0 + 7 * cw, y0 + (r + 0.5) * ch); c.stroke(); }
  ageSurface(c, w, h, 0.07, 9);
}
/** Opening hours as white vinyl lettering on the door glass (transparent ground). */
function hoursVinyl(c: C2, w: number, h: number) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,0.96)';
  mid(c);
  c.font = face('serif', h * 0.085);
  c.fillText('Ya Kuan', w / 2, h * 0.07);
  c.font = face('song', h * 0.075);
  c.fillText('亚宽咖椰吐司', w / 2, h * 0.165);
  c.fillRect(w * 0.1, h * 0.225, w * 0.8, 2);
  c.font = face('grot', h * 0.06);
  c.fillText('OPENING HOURS', w / 2, h * 0.3);
  c.font = face('heiBold', h * 0.058);
  c.fillText('营业时间', w / 2, h * 0.375);
  const rows: [string, string][] = [['Mon – Fri 星期一至五', '7.30 am – 7.00 pm'], ['Sat 星期六', '7.30 am – 5.30 pm'], ['Sun & PH 星期日及假日', '8.00 am – 3.00 pm']];
  rows.forEach(([d, t], i) => {
    c.font = face('hei', h * 0.046);
    c.fillText(d, w / 2, h * (0.47 + i * 0.135));
    c.font = face('grot', h * 0.05);
    c.fillText(t, w / 2, h * (0.525 + i * 0.135));
  });
  c.font = face('hei', h * 0.04);
  c.fillText('Last order 30 min before closing', w / 2, h * 0.89);
  c.fillText('打烊前三十分钟停止点单', w / 2, h * 0.945);
}
function roundSticker(c: C2, w: number, h: number, ring: string, draw: (c: C2, r: number) => void, l1: string, l2: string) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(2, 2, w - 4, h - 4, 8);
  c.fill();
  c.save();
  c.translate(w / 2, h * 0.38);
  const r = h * 0.27;
  draw(c, r);
  c.strokeStyle = ring;
  c.lineWidth = r * 0.2;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.stroke();
  c.restore();
  c.fillStyle = '#222';
  mid(c);
  fitText(c, l1, w / 2, h * 0.76, w - 10, faceFn('grot'), 9);
  fitText(c, l2, w / 2, h * 0.89, w - 10, faceFn('heiBold'), 9);
}
/** The front page of an invented morning paper, folded once. */
function newspaper(c: C2, w: number, h: number) {
  c.fillStyle = '#e9e5d8';
  c.fillRect(0, 0, w, h);
  const rnd = lcg(1944);
  c.fillStyle = '#16161a';
  mid(c);
  c.font = face('serif', h * 0.11);
  c.fillText('The Straits Morning Post', w / 2, h * 0.075);
  c.fillRect(w * 0.03, h * 0.14, w * 0.94, 1.5);
  c.font = face('hei', h * 0.03);
  c.fillText('WEDNESDAY, 9 DECEMBER 2026  ·  星期三  ·  $1.20', w / 2, h * 0.175);
  c.fillRect(w * 0.03, h * 0.205, w * 0.94, 0.8);
  c.textAlign = 'left';
  c.font = face('serif', h * 0.07);
  c.fillText('Hawker rents to be', w * 0.03, h * 0.27);
  c.fillText('frozen for two years', w * 0.03, h * 0.345);
  // a halftone photograph and columns of text
  c.fillStyle = '#8f8c82';
  c.fillRect(w * 0.56, h * 0.235, w * 0.41, h * 0.3);
  c.fillStyle = '#6a675f';
  for (let k = 0; k < 6; k++) c.fillRect(w * (0.58 + k * 0.065), h * (0.42 - rnd() * 0.12), w * 0.045, h * (0.11 + rnd() * 0.05));
  c.fillStyle = '#3a3a3c';
  const col = (x: number, y: number, cw: number, n: number) => { for (let k = 0; k < n; k++) c.fillRect(x, y + k * h * 0.021, cw * (0.82 + rnd() * 0.18), h * 0.008); };
  col(w * 0.03, h * 0.4, w * 0.24, 26);
  col(w * 0.29, h * 0.4, w * 0.24, 26);
  col(w * 0.56, h * 0.57, w * 0.2, 18);
  col(w * 0.78, h * 0.57, w * 0.19, 18);
  c.fillStyle = '#16161a';
  c.font = face('heiBold', h * 0.04);
  c.fillText('小贩中心租金冻结两年', w * 0.56, h * 0.555 - h * 0.0);
  // the fold
  const g = c.createLinearGradient(0, h * 0.47, 0, h * 0.53);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, h * 0.47, w, h * 0.06);
}
/** The standing poster by the door: this month's set. */
function promo(c: C2, w: number, h: number) {
  c.fillStyle = '#f6efe1';
  c.fillRect(0, 0, w, h);
  c.fillStyle = MAROON;
  c.fillRect(0, 0, w, h * 0.2);
  c.fillStyle = '#fff';
  mid(c);
  c.font = face('grot', h * 0.06);
  c.fillText('BREAKFAST SET', w / 2, h * 0.07);
  c.font = face('heiBold', h * 0.06);
  c.fillText('早餐套餐', w / 2, h * 0.145);
  drawToast(c, w * 0.14, h * 0.27, w * 0.5, h * 0.14);
  drawCup(c, w * 0.76, h * 0.36, w * 0.13);
  drawEggs(c, w * 0.36, h * 0.52, w * 0.2);
  c.fillStyle = '#c4392e';
  c.beginPath();
  c.arc(w * 0.74, h * 0.6, w * 0.19, 0, 7);
  c.fill();
  c.fillStyle = '#fff';
  c.font = face('grot', h * 0.085);
  c.fillText('$6.30', w * 0.74, h * 0.6);
  c.fillStyle = INK;
  c.font = face('heiBold', h * 0.042);
  c.fillText('Kaya toast, 2 eggs, kopi or teh', w / 2, h * 0.76);
  c.font = face('hei', h * 0.045);
  c.fillText('咖椰吐司 · 两粒鸡蛋 · 咖啡或茶', w / 2, h * 0.83);
  c.fillStyle = BROWN;
  c.font = face('hei', h * 0.035);
  c.fillText('All day 全天供应 · order at the counter 请到柜台点餐', w / 2, h * 0.93);
  ageSurface(c, w, h, 0.06, 3);
}

export function paintPrint(lit: PrintAtlas, paper: PrintAtlas) {
  lit.paint(LIT.menuL, (c, w, h) => { menuSets(c, w, h); ageSurface(c, w, h, 0.03, 3); });
  lit.paint(LIT.menuR, (c, w, h) => { menuDrinks(c, w, h); ageSurface(c, w, h, 0.03, 4); });
  lit.paint(LIT.sign, shopSign);
  lit.paint(LIT.ledDrink, (c, w, h) => ledBoard(c, w, h, 'DRINK COLLECTION 饮料', '525', '526', '528', '#efe6cf', '#3a2a1a'));
  lit.paint(LIT.ledFood, (c, w, h) => ledBoard(c, w, h, 'FOOD COLLECTION 食物', '524', '525', '522', MAROON, '#ffffff'));
  lit.paint(LIT.pickup, (c, w, h) => hangingSign(c, w, h, 'PICK UP HERE', '取餐处'));
  lit.paint(LIT.trayRet, (c, w, h) => hangingSign(c, w, h, 'TRAY RETURN POINT', '托盘回收处'));
  lit.paint(LIT.order, (c, w, h) => hangingSign(c, w, h, 'ORDER & PAY HERE', '点餐付款处'));
  lit.paint(LIT.seal, sealBox);
  lit.paint(LIT.open, (c, w, h) => {
    c.fillStyle = '#101012';
    c.fillRect(0, 0, w, h);
    c.shadowColor = '#ff5a3a';
    c.shadowBlur = 8;
    c.strokeStyle = '#ff5a3a';
    c.lineWidth = 3;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#ffe9d8';
    mid(c);
    c.font = face('grot', h * 0.36);
    c.fillText('OPEN', w * 0.33, h * 0.5);
    c.font = face('heiBold', h * 0.26);
    c.fillText('营业中', w * 0.75, h * 0.5);
  });
  lit.paint(LIT.num, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#222'; mid(c); c.font = face('grot', h * 0.6); c.fillText('297 / 297A', w / 2, h / 2); });

  PAPER.posters.forEach((r, k) => paper.paint(r, (c, w, h) => poster(c, w, h, k)));
  paper.paint(PAPER.kopiGuide, kopiGuide);
  paper.paint(PAPER.calendar, calendar);
  paper.paint(PAPER.licence1, (c, w, h) => licence(c, w, h, 'FOOD SHOP LICENCE', '食品店执照', 'No. FS-2026-029744', ['Licensee: Ya Kuan Kaya Toast Pte Ltd', 'Premises: 297 South Bridge Road', 'Class: Eating house, 40 seats', 'Valid: 01 Jul 2026 to 30 Jun 2027', 'To be displayed at the premises.']));
  paper.paint(PAPER.licence2, (c, w, h) => licence(c, w, h, 'BUSINESS REGISTRATION', '商业注册证书', 'Reg. 201944297K', ['Name: Ya Kuan Kaya Toast Pte Ltd', 'Activity: Cafes and coffee houses', 'Registered: 14 Mar 1998', 'Address: 297 South Bridge Road', 'This is a computer-generated copy.']));
  paper.paint(PAPER.grade, gradeCard);
  paper.paint(PAPER.staff, (c, w, h) => {
    c.fillStyle = '#f1efe8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = MAROON;
    mid(c);
    fitText(c, 'STAFF ONLY', w / 2, h * 0.33, w * 0.9, faceFn('grot'), 30);
    fitText(c, '员工专用 · 闲人免进', w / 2, h * 0.74, w * 0.9, faceFn('heiBold'), 22);
  });
  paper.paint(PAPER.hours, hoursVinyl);
  paper.paint(PAPER.noSmoking, (c, w, h) => roundSticker(c, w, h, '#c4161c', (cc, r) => {
    cc.fillStyle = '#222';
    cc.fillRect(-r * 0.6, -r * 0.1, r * 0.95, r * 0.2);
    cc.fillStyle = '#c4161c';
    cc.fillRect(r * 0.38, -r * 0.1, r * 0.2, r * 0.2);
    cc.save();
    cc.rotate(-0.78);
    cc.fillRect(-r, -r * 0.1, 2 * r, r * 0.2);
    cc.restore();
  }, 'NO SMOKING', '禁止吸烟'));
  paper.paint(PAPER.cctv, (c, w, h) => roundSticker(c, w, h, '#1e3f8f', (cc, r) => {
    cc.fillStyle = '#1e3f8f';
    cc.fillRect(-r * 0.55, -r * 0.3, r * 0.8, r * 0.42);
    cc.beginPath();
    cc.moveTo(r * 0.25, -r * 0.1); cc.lineTo(r * 0.6, -r * 0.32); cc.lineTo(r * 0.6, r * 0.14);
    cc.closePath();
    cc.fill();
    cc.fillRect(-r * 0.2, r * 0.12, r * 0.12, r * 0.4);
  }, 'CCTV IN OPERATION', '闭路电视监控中'));
  paper.paint(PAPER.cashless, (c, w, h) => roundSticker(c, w, h, '#2f8a4a', (cc, r) => {
    cc.fillStyle = '#2f8a4a';
    cc.beginPath();
    cc.roundRect(-r * 0.6, -r * 0.38, r * 1.2, r * 0.76, r * 0.1);
    cc.fill();
    cc.fillStyle = '#fff';
    cc.fillRect(-r * 0.6, -r * 0.2, r * 1.2, r * 0.14);
  }, 'CARDS & QR WELCOME', '欢迎刷卡扫码'));
  paper.paint(PAPER.push, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = MAROON;
    c.beginPath();
    c.roundRect(2, 2, w - 4, h - 4, 10);
    c.fill();
    c.fillStyle = '#fff';
    mid(c);
    c.font = face('grot', h * 0.34);
    c.fillText('PUSH', w / 2, h * 0.33);
    c.font = face('heiBold', h * 0.36);
    c.fillText('推', w / 2, h * 0.72);
  });
  paper.paint(PAPER.newspaper, newspaper);
  paper.paint(PAPER.promo, promo);
  paper.paint(PAPER.trayCard, (c, w, h) => {
    c.fillStyle = '#f6e7a1';
    c.fillRect(0, 0, w, h);
    c.fillStyle = MAROON;
    mid(c);
    fitText(c, 'PLEASE RETURN', w / 2, h * 0.18, w * 0.9, faceFn('grot'), 13);
    fitText(c, 'YOUR TRAY', w / 2, h * 0.32, w * 0.9, faceFn('grot'), 13);
    fitText(c, '请归还托盘', w / 2, h * 0.56, w * 0.9, faceFn('heiBold'), 17);
    fitText(c, '谢谢合作', w / 2, h * 0.78, w * 0.9, faceFn('hei'), 14);
  });
  paper.paint(PAPER.fireSign, (c, w, h) => {
    c.fillStyle = '#c4161c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    // an extinguisher pictogram
    c.fillRect(w * 0.4, h * 0.22, w * 0.2, h * 0.36);
    c.fillRect(w * 0.44, h * 0.12, w * 0.12, h * 0.1);
    c.fillRect(w * 0.56, h * 0.14, w * 0.16, h * 0.04);
    mid(c);
    fitText(c, 'FIRE EXTINGUISHER', w / 2, h * 0.72, w - 8, faceFn('grot'), 9);
    fitText(c, '灭火器', w / 2, h * 0.87, w - 8, faceFn('heiBold'), 12);
  });
  paper.paint(PAPER.wetFloor, (c, w, h) => {
    c.fillStyle = '#f5c518';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#16161a';
    c.beginPath();
    c.moveTo(w / 2, h * 0.1); c.lineTo(w * 0.82, h * 0.52); c.lineTo(w * 0.18, h * 0.52);
    c.closePath();
    c.fill();
    c.fillStyle = '#f5c518';
    mid(c);
    c.font = face('grot', h * 0.26);
    c.fillText('!', w / 2, h * 0.37);
    c.fillStyle = '#16161a';
    fitText(c, 'CAUTION', w / 2, h * 0.64, w - 10, faceFn('grot'), 17);
    fitText(c, 'WET FLOOR', w / 2, h * 0.77, w - 10, faceFn('grot'), 13);
    fitText(c, '小心地滑', w / 2, h * 0.9, w - 10, faceFn('heiBold'), 15);
  });
  paper.paint(PAPER.boxLabel, (c, w, h) => {
    c.fillStyle = '#f4f2ea';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#16161a';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.font = face('grot', h * 0.13);
    c.fillText('HOCK SENG PROVISIONS', 6, h * 0.12);
    c.font = face('hei', h * 0.1);
    c.fillText('To: Ya Kuan Kaya Toast 亚宽', 6, h * 0.3);
    c.fillText('297 South Bridge Rd', 6, h * 0.43);
    c.fillText('24 x evaporated creamer 淡奶', 6, h * 0.58);
    for (let k = 0; k < 34; k++) c.fillRect(6 + k * 5, h * 0.7, k % 3 ? 2 : 3.4, h * 0.22);
  });
}
