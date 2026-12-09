// Shop merchandise: one shared packaging atlas painted in code (invented, brand-free products: printed
// labels in Chinese and English, fine print, barcodes, price stickers, wrap shading and worn edges) and
// real shapes (PET bottles, cans, jars, cups, tins, boxes, pillowed pouches, hanging cards, bak kwa
// sheets, T-shirts) merged into two meshes per room: opaque goods and glass. Placement is deliberately
// messy: random widths, gaps, small turns, items pulled forward or missing.
//
// The atlas is painted a few cells per idle callback from boot (behind the title), so rooms built later
// find it ready; a room built earlier just sees it fill in.
import * as THREE from 'three';
import { CN_FONT, EN_FONT, sharedMaterials } from './kit';

// ---------------------------------------------------------------- atlas

const SIZE = 2048;
const CELL = 128;
const COLS = SIZE / CELL;

export type GoodsKind =
  | 'drink' | 'drinkCold' | 'can' | 'canCold' | 'snack' | 'noodle' | 'box' | 'tonic' | 'tin' | 'jarLabel' | 'herb' | 'drawer'
  | 'magnet' | 'keychain' | 'postcard' | 'tshirt' | 'choc' | 'sign' | 'giftbox' | 'bakkwa' | 'paper' | 'blister' | 'warmer' | 'solid';

const COUNTS: [GoodsKind, number][] = [
  ['drink', 18], ['drinkCold', 10], ['can', 12], ['canCold', 8], ['snack', 20], ['noodle', 10], ['box', 16], ['tonic', 22], ['tin', 10],
  ['jarLabel', 8], ['herb', 8], ['drawer', 16], ['magnet', 14], ['keychain', 10], ['postcard', 14], ['tshirt', 8], ['choc', 6], ['sign', 4],
  ['giftbox', 4], ['bakkwa', 6], ['paper', 2], ['blister', 8], ['warmer', 4], ['solid', 8],
];

interface Cell { kind: GoodsKind; k: number; col: number; row: number }
const CELLS: Cell[] = [];
const BY_KIND = new Map<GoodsKind, Cell[]>();
{
  let i = 0;
  for (const [kind, n] of COUNTS)
    for (let k = 0; k < n; k++, i++) {
      const c = { kind, k, col: i % COLS, row: Math.floor(i / COLS) };
      CELLS.push(c);
      if (!BY_KIND.has(kind)) BY_KIND.set(kind, []);
      BY_KIND.get(kind)!.push(c);
    }
}

let canvas: HTMLCanvasElement | null = null;
let texture: THREE.CanvasTexture | null = null;
let painted = 0;

function rng(seed: number) {
  let s = (seed * 9301 + 49297) % 233280;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}
const pickR = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length) % a.length];

// Invented brands and product words (not real trademarks).
const BRAND_EN = ['Sunvale', 'Pagi Pagi', 'Lotus Bay', 'Kirana', 'Hoki Hoki', 'Seri Mas', 'Nanyang Gold', 'Bunga Rasa', 'Orchid Isle', 'Taman', 'Lumo', 'Pandanee', 'Rimba', 'Kembang'];
const BRAND_CN = ['日光', '莲湾', '好运', '金南洋', '花香', '椰林', '清凉', '福星', '南风', '甜心', '鸿福', '绿岛'];
const DRINKS: [string, string, string][] = [
  ['Green Tea', '绿茶', '#3f8f3a'], ['Soya Bean', '豆奶', '#d9b45a'], ['Chrysanthemum', '菊花茶', '#e8c23a'], ['Lychee', '荔枝', '#e27a8f'],
  ['Isotonic', '运动饮料', '#2f7fd1'], ['Coffee', '咖啡', '#6b3f22'], ['Mineral Water', '矿泉水', '#5aa9e6'], ['Lemon Tea', '柠檬茶', '#e3a21a'],
  ['Grass Jelly', '仙草', '#2b2a26'], ['Winter Melon', '冬瓜茶', '#9b6a2c'], ['Barley', '薏米水', '#d6c79a'], ['Peach Tea', '蜜桃茶', '#f08a5d'],
];
const SNACKS: [string, string][] = [['Prawn Crackers', '虾饼'], ['Potato Chips', '薯片'], ['Fish Skin', '鱼皮'], ['Cassava Chips', '木薯片'], ['Seaweed', '海苔'], ['Peanuts', '花生'], ['Corn Puffs', '玉米球']];
const TONICS: [string, string][] = [['Bird\'s Nest', '燕窝'], ['American Ginseng', '花旗参'], ['Cordyceps', '冬虫夏草'], ['Essence of Chicken', '鸡精'], ['Herbal Jelly', '龟苓膏'], ['Red Dates', '红枣'], ['Lingzhi', '灵芝'], ['Wolfberry', '枸杞']];
const HERBS: [string, string, string][] = [['枸杞', 'wolfberry', '#b5221b'], ['红枣', 'red dates', '#8e1d14'], ['人参', 'ginseng', '#d9b98a'], ['冬虫夏草', 'cordyceps', '#b9812f'], ['菊花', 'chrysanthemum', '#e6c25a'], ['花旗参', 'american ginseng', '#e8d6b0'], ['党参', 'codonopsis', '#9a7a52'], ['黄芪', 'astragalus', '#e9d79c']];
const DRAWER = ['当归', '川芎', '白芍', '熟地', '黄芪', '党参', '甘草', '茯苓', '白术', '陈皮', '枸杞', '红枣', '桂枝', '山药', '杜仲', '菊花'];
/** plain colours for lids, hooks, trays: gold, red, white, steel, black, kraft, wood, glossy black */
export const SOLIDS = ['#c9a24a', '#b3121f', '#f2f1ec', '#b9bdc0', '#1b1b1b', '#c9a77a', '#b98a58', '#3f6b2a'];
const POSTCARD_BG = ['#4a90c8', '#f2a33a', '#2c6e8f', '#d9483b', '#6bb36b', '#7a4fb0', '#16384f'];

function fineprint(c: CanvasRenderingContext2D, x: number, y: number, w: number, rows: number, col = 'rgba(0,0,0,0.55)') {
  c.fillStyle = col;
  for (let i = 0; i < rows; i++) c.fillRect(x, y + i * 3.2, w * (0.6 + ((i * 37) % 10) / 25), 1.3);
}
function barcode(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number) {
  c.fillStyle = '#fff';
  c.fillRect(x - 1, y - 1, w + 2, h + 2);
  c.fillStyle = '#111';
  for (let p = x; p < x + w; p += 1 + Math.floor(r() * 2.5)) c.fillRect(p, y, r() < 0.5 ? 1 : 1.6, h);
}
function sticker(c: CanvasRenderingContext2D, x: number, y: number, txt: string, bg = '#ffe14d') {
  c.fillStyle = bg;
  c.beginPath();
  c.ellipse(x, y, 13, 8, -0.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#c8102e';
  c.font = `700 9px ${EN_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(txt, x, y + 0.5);
}
/** cylindrical wrap shading: bright in the middle (the front, u = 0.5), dark at the seams */
function wrapShade(c: CanvasRenderingContext2D, w: number, h: number, a = 0.45) {
  const g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(0.3, 'rgba(0,0,0,0.05)');
  g.addColorStop(0.47, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.52, 'rgba(255,255,255,0.05)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.05)');
  g.addColorStop(1, `rgba(0,0,0,${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}
function wear(c: CanvasRenderingContext2D, w: number, h: number, r: () => number, n = 30) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)';
    const e = Math.floor(r() * 4);
    const x = e === 0 ? r() * 4 : e === 1 ? w - r() * 4 : r() * w, y = e === 2 ? r() * 4 : e === 3 ? h - r() * 4 : r() * h;
    c.fillRect(x, y, 1 + r() * 3, 1 + r() * 3);
  }
}
function txt(c: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, px: number, font: string, col: string) {
  c.fillStyle = col;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let p = px;
  c.font = `${font.replace('$', String(p))}`;
  while (p > 5 && c.measureText(s).width > maxW) {
    p -= 1;
    c.font = `${font.replace('$', String(p))}`;
  }
  c.fillText(s, x, y);
}

/** Cells: top 12% is the cap / lid / top colour band, right 12% (boxes) the side band. */
function paintCell(c: CanvasRenderingContext2D, cell: Cell) {
  const w = CELL, h = CELL;
  const r = rng(cell.k * 31 + cell.kind.length * 97 + 7);
  const bEn = pickR(r, BRAND_EN), bCn = pickR(r, BRAND_CN);
  const W = w;
  switch (cell.kind) {
    case 'drink':
    case 'drinkCold': {
      const [en, cn, col] = DRINKS[cell.k % DRINKS.length];
      const clear = en === 'Mineral Water';
      c.fillStyle = clear ? '#dfeef6' : col;
      c.fillRect(0, 0, w, h);
      c.fillStyle = pickR(r, ['#d62828', '#1d4ed8', '#16a34a', '#f4f4f4', '#f59e0b', '#111']);
      c.fillRect(0, 0, w, h * 0.12); // cap
      // the liquid above and below the label
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.fillRect(0, h * 0.12, w, h * 0.22);
      const ly = h * 0.36, lh = h * 0.42;
      c.fillStyle = pickR(r, ['#ffffff', '#f6f1e2', col]);
      c.fillRect(0, ly, w, lh);
      c.fillStyle = col;
      c.fillRect(0, ly + lh * 0.72, w, lh * 0.08);
      txt(c, bEn, W / 2, ly + lh * 0.2, W * 0.4, 12, `700 $px ${EN_FONT}`, '#222');
      txt(c, cn, W / 2, ly + lh * 0.48, W * 0.36, 17, `800 $px ${CN_FONT}`, clear ? '#1d5f9a' : col === '#ffffff' ? '#333' : '#c8102e');
      txt(c, en, W / 2, ly + lh * 0.86, W * 0.4, 8, `600 $px ${EN_FONT}`, '#333');
      fineprint(c, 4, ly + 6, w * 0.22, 6);
      barcode(c, w * 0.78, ly + 8, w * 0.16, lh * 0.4, r);
      wrapShade(c, w, h);
      if (cell.kind === 'drinkCold') for (let i = 0; i < 260; i++) {
        c.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.3})`;
        c.fillRect(r() * w, h * 0.12 + r() * h * 0.88, 1 + r() * 1.5, 1 + r() * 2);
      }
      break;
    }
    case 'can':
    case 'canCold': {
      const [en, cn, col] = DRINKS[(cell.k * 5 + 3) % DRINKS.length];
      c.fillStyle = '#b9bcbf';
      c.fillRect(0, 0, w, h);
      c.fillStyle = col;
      c.fillRect(0, h * 0.12, w, h * 0.82);
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath();
      c.arc(W / 2, h * 0.58, h * 0.2, 0, Math.PI * 2);
      c.fill();
      txt(c, cn, W / 2, h * 0.58, W * 0.3, 16, `800 $px ${CN_FONT}`, col);
      txt(c, bEn.toUpperCase(), W / 2, h * 0.24, W * 0.42, 12, `800 $px ${EN_FONT}`, '#fff');
      txt(c, en, W / 2, h * 0.86, W * 0.4, 8, `600 $px ${EN_FONT}`, '#fff');
      fineprint(c, 6, h * 0.3, w * 0.2, 8, 'rgba(255,255,255,0.6)');
      barcode(c, w * 0.8, h * 0.4, w * 0.12, h * 0.25, r);
      wrapShade(c, w, h, 0.55);
      if (cell.kind === 'canCold') for (let i = 0; i < 300; i++) {
        c.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.35})`;
        c.fillRect(r() * w, r() * h, 1 + r(), 1 + r() * 2);
      }
      break;
    }
    case 'snack': {
      const [en, cn] = SNACKS[cell.k % SNACKS.length];
      const col = pickR(r, ['#d62828', '#f59e0b', '#1d4ed8', '#16a34a', '#7c3aed', '#e36414', '#0e7490']);
      c.fillStyle = col;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.fillRect(0, h * 0.14, w * 0.88, h * 0.2);
      txt(c, bEn, W * 0.44, h * 0.24, W * 0.8, 16, `800 italic $px ${EN_FONT}`, col);
      // a "photo" of the contents
      for (let i = 0; i < 14; i++) {
        c.fillStyle = pickR(r, ['#e9c46a', '#f4a261', '#e76f51', '#f1e3b0', '#d4a373']);
        c.beginPath();
        c.ellipse(w * 0.2 + r() * w * 0.5, h * 0.55 + r() * h * 0.22, 8 + r() * 8, 5 + r() * 5, r() * 3, 0, Math.PI * 2);
        c.fill();
      }
      txt(c, cn, W * 0.44, h * 0.44, W * 0.5, 18, `800 $px ${CN_FONT}`, '#fff');
      txt(c, `${en} · ${40 + Math.floor(r() * 8) * 10}g`, W * 0.44, h * 0.92, W * 0.82, 8, `700 $px ${EN_FONT}`, '#fff');
      c.fillStyle = col;
      c.fillRect(w * 0.88, 0, w * 0.12, h);
      for (const y0 of [h * 0.12, h * 0.94]) for (let x = 0; x < w * 0.88; x += 3) {
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(x, y0, 1, h * 0.06);
      }
      // crinkle highlights
      for (let i = 0; i < 10; i++) {
        c.strokeStyle = 'rgba(255,255,255,0.25)';
        c.beginPath();
        const y = r() * h;
        c.moveTo(0, y);
        c.lineTo(w * 0.88, y + (r() - 0.5) * 20);
        c.stroke();
      }
      break;
    }
    case 'noodle': {
      const col = pickR(r, ['#c8102e', '#e36414', '#1f6f3a', '#f2b705', '#7a1d1d']);
      c.fillStyle = '#f7f3ea';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#e9e4d8';
      c.fillRect(0, 0, w, h * 0.12); // lid
      c.fillStyle = col;
      c.fillRect(0, h * 0.12, w, h * 0.3);
      txt(c, '面', W / 2, h * 0.27, W * 0.3, 26, `900 $px ${CN_FONT}`, '#fff');
      c.fillStyle = '#c98d48';
      c.beginPath();
      c.ellipse(W / 2, h * 0.64, w * 0.2, h * 0.12, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#e8b24a';
      for (let i = 0; i < 8; i++) c.fillRect(W / 2 - 20 + i * 5, h * 0.58, 2, 14);
      txt(c, `${bCn}${pickR(r, ['海鲜', '咖喱', '鸡汤', '辣味', '叻沙'])}`, W / 2, h * 0.84, W * 0.42, 12, `800 $px ${CN_FONT}`, col);
      txt(c, pickR(r, ['Seafood', 'Curry', 'Chicken', 'Spicy', 'Laksa']), W / 2, h * 0.94, W * 0.42, 8, `700 $px ${EN_FONT}`, '#444');
      wrapShade(c, w, h, 0.35);
      break;
    }
    case 'box':
    case 'tonic':
    case 'giftbox':
    case 'choc': {
      const tonic = cell.kind === 'tonic';
      const col = cell.kind === 'giftbox' ? '#b3121f' : cell.kind === 'choc' ? pickR(r, ['#5a2e16', '#c8102e', '#7a1d1d', '#1f4fa3']) : tonic ? pickR(r, ['#a5141a', '#7a1d1d', '#d9a531', '#1f5a3a', '#f1e6c8', '#5b2a12']) : pickR(r, ['#f59e0b', '#1d4ed8', '#16a34a', '#d62828', '#f4f4f2', '#7c3aed']);
      const ink = col === '#f1e6c8' || col === '#f4f4f2' || col === '#d9a531' ? '#7a1d1d' : '#fff';
      c.fillStyle = col;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,0.15)';
      c.fillRect(0, 0, w, h * 0.12); // top
      c.fillRect(w * 0.88, 0, w * 0.12, h); // side
      const fw = w * 0.88;
      if (cell.kind === 'giftbox') {
        c.strokeStyle = '#d4af37';
        c.lineWidth = 3;
        c.strokeRect(6, h * 0.16, fw - 12, h * 0.78);
        txt(c, '福', fw / 2, h * 0.45, fw * 0.5, 40, `900 $px ${CN_FONT}`, '#e9c35b');
        txt(c, '肉干 · 新年快乐', fw / 2, h * 0.8, fw * 0.8, 12, `700 $px ${CN_FONT}`, '#e9c35b');
      } else if (cell.kind === 'choc') {
        txt(c, 'I ♥ SINGAPORE', fw / 2, h * 0.24, fw * 0.9, 12, `800 $px ${EN_FONT}`, '#fff');
        txt(c, 'Chocolate', fw / 2, h * 0.38, fw * 0.8, 14, `italic 700 $px Georgia,serif`, '#f2d21b');
        c.fillStyle = '#3a1c0c';
        for (let i = 0; i < 6; i++) c.fillRect(10 + (i % 3) * 30, h * 0.5 + Math.floor(i / 3) * 22, 24, 18);
        sticker(c, fw - 18, h * 0.9, '$7.90');
      } else {
        const [en, cn] = tonic ? TONICS[cell.k % TONICS.length] : [pickR(r, ['Butter Cookies', 'Love Letters', 'Pineapple Tarts', 'Kaya Spread', 'Cream Crackers', 'Coffee Mix']), pickR(r, ['牛油饼干', '蛋卷', '黄梨挞', '咖椰', '饼干', '咖啡'])];
        if (tonic) {
          c.strokeStyle = '#d4af37';
          c.lineWidth = 2;
          c.strokeRect(5, h * 0.17, fw - 10, h * 0.76);
        }
        txt(c, cn, fw / 2, h * 0.38, fw * 0.8, 26, `800 $px ${tonic ? '"Songti SC","STSong",serif' : CN_FONT}`, tonic ? (ink === '#fff' ? '#f0d38a' : '#7a1d1d') : ink);
        txt(c, en, fw / 2, h * 0.58, fw * 0.85, 10, `700 $px ${EN_FONT}`, ink);
        txt(c, tonic ? `${bCn}堂` : bEn, fw / 2, h * 0.22, fw * 0.8, 10, `700 $px ${EN_FONT}`, ink);
        fineprint(c, 8, h * 0.7, fw * 0.4, 5, ink === '#fff' ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.5)');
        barcode(c, fw * 0.62, h * 0.74, fw * 0.3, h * 0.12, r);
        if (r() < 0.6) sticker(c, 18, h * 0.88, `$${(4 + Math.floor(r() * 40)).toFixed(0)}.${pickR(r, ['00', '50', '90'])}`);
      }
      wear(c, w, h, r);
      break;
    }
    case 'tin': {
      const col = pickR(r, ['#1f4f7a', '#c8102e', '#2a7a5a', '#e3a21a', '#5a2a6a']);
      c.fillStyle = col;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#d4af37';
      c.fillRect(0, 0, w, h * 0.12);
      // a Peranakan tile band
      for (let x = 0; x < w; x += 16) {
        c.fillStyle = '#f4efe2';
        c.fillRect(x + 1, h * 0.2, 14, 14);
        c.fillStyle = pickR(r, ['#e36414', '#2a7a5a', '#c8102e', '#1f4f7a']);
        c.beginPath();
        c.arc(x + 8, h * 0.2 + 7, 5, 0, Math.PI * 2);
        c.fill();
      }
      txt(c, 'Singapore', W / 2, h * 0.5, W * 0.4, 14, `italic 700 $px Georgia,serif`, '#f2d21b');
      txt(c, `${bCn}饼家`, W / 2, h * 0.66, W * 0.4, 14, `800 $px ${CN_FONT}`, '#fff');
      txt(c, 'Assorted Biscuits', W / 2, h * 0.8, W * 0.4, 8, `600 $px ${EN_FONT}`, '#fff');
      wrapShade(c, w, h, 0.5);
      break;
    }
    case 'jarLabel': {
      const [cn, en] = HERBS[cell.k % HERBS.length];
      // a handwritten paper label (the whole cell; stuck on the front of a jar as a plane)
      c.fillStyle = '#f3ead2';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        c.fillStyle = 'rgba(120,90,40,0.07)';
        c.fillRect(r() * w, r() * h, r() * 40, 1);
      }
      c.fillStyle = '#c8102e';
      c.fillRect(0, 0, w, 7);
      c.fillRect(0, h - 7, w, 7);
      txt(c, cn, W / 2, h * 0.38, W * 0.9, 44, `600 $px "Kaiti SC","STKaiti",${CN_FONT}`, '#1a1a1a');
      txt(c, `$${4 + (cell.k % 5) * 2} / 100g`, W / 2, h * 0.7, W * 0.85, 20, `500 italic $px "Bradley Hand","Segoe Print",cursive`, '#2a2a7a');
      txt(c, en, W / 2, h * 0.86, W * 0.85, 12, `500 italic $px "Bradley Hand","Segoe Print",cursive`, '#555');
      break;
    }
    case 'herb': {
      const [, , col] = HERBS[cell.k % HERBS.length];
      c.fillStyle = col;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 320; i++) {
        const sh = 0.6 + r() * 0.7;
        const base = new THREE.Color(col).multiplyScalar(sh);
        c.fillStyle = `#${base.getHexString()}`;
        const k = cell.k % HERBS.length;
        if (k === 2 || k === 3 || k === 6) {
          c.save();
          c.translate(r() * w, r() * h);
          c.rotate(r() * Math.PI);
          c.fillRect(-1, -8, 3 + r() * 2, 14 + r() * 8);
          c.restore();
        } else {
          c.beginPath();
          c.ellipse(r() * w, r() * h, 2 + r() * 3, 1.5 + r() * 2, r() * 3, 0, Math.PI * 2);
          c.fill();
        }
      }
      break;
    }
    case 'drawer': {
      c.fillStyle = '#b87a45';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) {
        c.fillStyle = `rgba(80,40,10,${0.05 + r() * 0.12})`;
        c.fillRect(0, y, w, 1);
      }
      c.fillStyle = '#efe3c4';
      c.fillRect(w * 0.22, h * 0.07, w * 0.56, h * 0.36);
      const name = DRAWER[cell.k % DRAWER.length];
      txt(c, name, W / 2, h * 0.25, W * 0.5, 26, `600 $px "Kaiti SC","STKaiti",${CN_FONT}`, '#1a1a1a');
      wear(c, w, h, r, 50);
      break;
    }
    case 'magnet':
    case 'keychain': {
      // a poly bag on a printed header card: the header (with the hang hole) on top, the item below
      const hdr = pickR(r, ['#c8102e', '#1f4fa3', '#c8102e', '#111111', '#2a7a5a']);
      const bg = cell.kind === 'magnet' ? pickR(r, ['#5fa8d8', '#f2a33a', '#f6f1e6', '#d9483b', '#2c6e8f', '#e7c35a']) : pickR(r, ['#f6f1e6', '#d4af37', '#c8102e', '#1b1b1b']);
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = hdr;
      c.fillRect(0, 0, w, 30);
      c.fillStyle = '#e9e6de';
      c.beginPath();
      c.ellipse(W / 2, 9, 8, 4, 0, 0, Math.PI * 2);
      c.fill();
      txt(c, pickR(r, ['SINGAPORE', 'I ♥ SG', 'SINGAPURA', '新加坡']), W / 2, 22, W * 0.86, 12, `800 $px ${CN_FONT}`, '#fff');
      const col = pickR(r, ['#f4f4f2', '#d4af37', '#e36414', '#1f4fa3', '#2a7a5a', '#c8102e']);
      if (cell.kind === 'magnet') {
        const v = cell.k % 3;
        if (v === 0) {
          // a resin Merlion spouting over the bay
          const sky = c.createLinearGradient(0, 30, 0, h);
          sky.addColorStop(0, '#7fc1ea');
          sky.addColorStop(1, '#2c6e8f');
          c.fillStyle = sky;
          c.fillRect(8, 36, w - 16, h - 44);
          c.fillStyle = '#f4f2ec';
          c.beginPath();
          c.arc(W / 2 - 6, 62, 15, 0, Math.PI * 2);
          c.fill();
          c.beginPath();
          c.moveTo(W / 2 - 18, 70);
          c.quadraticCurveTo(W / 2 - 22, 108, W / 2 - 4, 118);
          c.quadraticCurveTo(W / 2 + 30, 112, W / 2 + 22, 84);
          c.quadraticCurveTo(W / 2 + 6, 96, W / 2 + 4, 70);
          c.fill();
          c.strokeStyle = 'rgba(255,255,255,0.8)';
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(W / 2 + 8, 60);
          c.quadraticCurveTo(W / 2 + 40, 50, W / 2 + 50, 90);
          c.stroke();
          c.fillStyle = 'rgba(0,0,0,0.3)';
          c.fillRect(W / 2 - 10, 57, 3, 3);
        } else if (v === 1) {
          // a row of shophouse facades
          for (let i = 0; i < 4; i++) {
            const x = 8 + i * 28;
            c.fillStyle = pickR(r, ['#f2a33a', '#6bb36b', '#4a90c8', '#d9483b', '#f4a6c0', '#f2d21b']);
            c.fillRect(x, 44, 27, 76);
            c.fillStyle = '#b4532a';
            c.fillRect(x, 40, 27, 6);
            c.fillStyle = '#fff';
            for (const yy of [54, 80]) {
              c.fillRect(x + 4, yy, 8, 14);
              c.fillRect(x + 15, yy, 8, 14);
            }
            c.fillStyle = '#3a2a1a';
            c.fillRect(x + 9, 104, 9, 16);
          }
        } else {
          // the skyline: hotel towers with the ship on top, under a sunset
          const sky = c.createLinearGradient(0, 30, 0, h);
          sky.addColorStop(0, '#f6b26b');
          sky.addColorStop(1, '#7a3b6a');
          c.fillStyle = sky;
          c.fillRect(8, 36, w - 16, h - 44);
          c.fillStyle = '#20263a';
          for (const x of [34, 58, 82]) c.fillRect(x, 66, 14, 54);
          c.fillRect(28, 60, 74, 7);
          for (let x = 8; x < w - 8; x += 9) c.fillRect(x, 100 + r() * 10, 8, 30);
        }
        c.strokeStyle = '#fff';
        c.lineWidth = 3;
        c.strokeRect(9, 37, w - 18, h - 46);
      } else {
        c.strokeStyle = '#b8913f';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(W / 2, 46, 9, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(W / 2, 56);
        c.lineTo(W / 2 + 24, 86);
        c.lineTo(W / 2, 118);
        c.lineTo(W / 2 - 24, 86);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.25)';
        c.lineWidth = 2;
        c.stroke();
        txt(c, pickR(r, ['福', '狮', '城', '运']), W / 2, 87, 30, 22, `800 $px ${CN_FONT}`, col === '#d4af37' ? '#c8102e' : '#f2d21b');
      }
      // the bag's shine
      c.fillStyle = 'rgba(255,255,255,0.16)';
      c.fillRect(w * 0.12, 34, w * 0.12, h - 40);
      sticker(c, w - 18, h - 14, cell.kind === 'magnet' ? '3/$10' : '2/$10');
      break;
    }
    case 'postcard': {
      const bg = POSTCARD_BG[cell.k % POSTCARD_BG.length];
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, bg);
      g.addColorStop(1, '#f6d7a8');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(20,30,50,0.85)';
      for (let x = 0; x < w; x += 8 + r() * 10) c.fillRect(x, h * (0.4 + r() * 0.35), 6 + r() * 8, h);
      c.fillStyle = '#16384f';
      c.fillRect(0, h * 0.85, w, h * 0.15);
      txt(c, pickR(r, ['SINGAPORE', 'Chinatown', 'Greetings from SG', 'Merlion Park', 'Marina Bay']), W / 2, h * 0.15, W * 0.9, 16, `800 italic $px Georgia,serif`, '#fff');
      c.strokeStyle = '#fff';
      c.lineWidth = 4;
      c.strokeRect(2, 2, w - 4, h - 4);
      break;
    }
    case 'tshirt': {
      c.clearRect(0, 0, w, h);
      const col = pickR(r, ['#c8102e', '#ffffff', '#1f4fa3', '#111111', '#f2d21b', '#2a7a5a']);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(w * 0.32, h * 0.06);
      c.quadraticCurveTo(W / 2, h * 0.16, w * 0.68, h * 0.06);
      c.lineTo(w * 0.98, h * 0.22);
      c.lineTo(w * 0.86, h * 0.4);
      c.lineTo(w * 0.76, h * 0.34);
      c.lineTo(w * 0.76, h * 0.98);
      c.lineTo(w * 0.24, h * 0.98);
      c.lineTo(w * 0.24, h * 0.34);
      c.lineTo(w * 0.14, h * 0.4);
      c.lineTo(w * 0.02, h * 0.22);
      c.closePath();
      c.fill();
      const ink = col === '#ffffff' || col === '#f2d21b' ? '#c8102e' : '#fff';
      txt(c, pickR(r, ['I ♥ SG', 'SINGAPORE', '牛车水', 'CHINATOWN']), W / 2, h * 0.5, w * 0.46, 16, `900 $px ${CN_FONT}`, ink);
      c.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 4; i++) c.fillRect(w * 0.3, h * (0.62 + i * 0.08), w * 0.4, 1);
      break;
    }
    case 'sign': {
      c.fillStyle = cell.k % 2 ? '#c8102e' : '#ffffff';
      c.fillRect(0, 0, w, h);
      const ink = cell.k % 2 ? '#fff' : '#c8102e';
      const lines = [['I ♥ SINGAPORE', 'CHOCOLATE', '2 for $15'], ['3 FOR', '$10', 'magnets'], ['2 FOR', '$10', 'keychains'], ['1 for $4', '3 for $10', 'postcards']][cell.k % 4];
      txt(c, lines[0], W / 2, h * 0.2, W * 0.9, 14, `800 $px ${EN_FONT}`, ink);
      txt(c, lines[1], W / 2, h * 0.48, W * 0.9, 30, `900 $px ${EN_FONT}`, ink);
      txt(c, lines[2], W / 2, h * 0.8, W * 0.9, 18, `800 $px ${EN_FONT}`, ink);
      break;
    }
    case 'bakkwa': {
      // glossy lacquered sliced pork: deep red-brown, fibres, charred caramel edges
      const spicy = cell.k % 3 === 2;
      c.fillStyle = spicy ? '#8e2412' : '#b2421c';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) {
        c.fillStyle = `rgba(${170 + r() * 70},${50 + r() * 50},${15 + r() * 20},${0.25 + r() * 0.4})`;
        c.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 1.5);
      }
      for (let i = 0; i < 90; i++) {
        c.fillStyle = `rgba(60,12,4,${0.2 + r() * 0.4})`;
        c.fillRect(r() * w, r() * h, 3 + r() * 6, 2 + r() * 3);
      }
      const g = c.createRadialGradient(W / 2, h / 2, w * 0.25, W / 2, h / 2, w * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(45,10,2,0.8)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        c.fillStyle = `rgba(20,5,0,${0.4 + r() * 0.5})`;
        c.beginPath();
        c.arc(r() < 0.5 ? r() * 14 : w - r() * 14, r() * h, 2 + r() * 5, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = 'rgba(255,200,150,0.18)';
      c.fillRect(w * 0.3, h * 0.2, w * 0.2, h * 0.5);
      break;
    }
    case 'paper': {
      c.fillStyle = cell.k ? '#e9dcc0' : '#f4efe4';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        c.fillStyle = 'rgba(120,90,40,0.06)';
        c.fillRect(r() * w, r() * h, r() * 30, 1);
      }
      c.fillStyle = '#c8102e';
      txt(c, cell.k ? '多谢惠顾' : '', W / 2, h / 2, W * 0.6, 14, `700 $px ${CN_FONT}`, '#c8102e');
      break;
    }
    case 'blister': {
      c.fillStyle = pickR(r, ['#1d4ed8', '#d62828', '#16a34a', '#f59e0b']);
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.fillRect(W / 2 - 8, 6, 16, 6); // hang slot
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.fillRect(14, h * 0.3, w - 28, h * 0.5);
      c.fillStyle = pickR(r, ['#333', '#f4a6c0', '#e9c46a', '#7c3aed']);
      c.fillRect(30, h * 0.38, w - 60, h * 0.34);
      txt(c, pickR(r, ['Lip Balm', 'Cable', 'Gum', 'Plasters', 'Earphones']), W / 2, h * 0.9, W * 0.8, 12, `800 $px ${EN_FONT}`, '#fff');
      txt(c, bEn, W / 2, h * 0.2, W * 0.8, 12, `700 $px ${EN_FONT}`, '#fff');
      break;
    }
    case 'solid': {
      c.fillStyle = SOLIDS[cell.k % SOLIDS.length];
      c.fillRect(0, 0, w, h);
      break;
    }
    case 'warmer': {
      c.fillStyle = '#f1e3c4';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = pickR(r, ['#f3e5c8', '#e9c88e', '#d9a066']);
        c.beginPath();
        c.ellipse(20 + (i % 3) * 44, 40 + Math.floor(i / 3) * 50, 18, 16, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#c8102e';
        c.beginPath();
        c.arc(20 + (i % 3) * 44, 34 + Math.floor(i / 3) * 50, 2, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
  }
}

function ensureAtlas() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
}

function paintSome(n: number) {
  ensureAtlas();
  const c = canvas!.getContext('2d')!;
  const end = Math.min(CELLS.length, painted + n);
  for (; painted < end; painted++) {
    const cell = CELLS[painted];
    c.save();
    c.translate(cell.col * CELL, cell.row * CELL);
    c.beginPath();
    c.rect(0, 0, CELL, CELL);
    c.clip();
    paintCell(c, cell);
    c.restore();
  }
  texture!.needsUpdate = true;
}

/** Start painting the packaging atlas in idle time (call once at boot, behind the title). */
export function prewarmGoods() {
  ensureAtlas();
  const ric = (window as unknown as { requestIdleCallback?: (f: (d: { timeRemaining(): number }) => void) => void }).requestIdleCallback;
  const step = (d?: { timeRemaining(): number }) => {
    do paintSome(4);
    while (painted < CELLS.length && d && d.timeRemaining() > 6);
    if (painted < CELLS.length) (ric ? ric(step) : setTimeout(step, 30));
  };
  if (ric) ric(step);
  else setTimeout(step, 200);
}

let goodsMat: THREE.MeshStandardMaterial | null = null;
let glassMat: THREE.MeshStandardMaterial | null = null;
function materials() {
  ensureAtlas();
  if (!goodsMat) {
    goodsMat = new THREE.MeshStandardMaterial({ map: texture!, roughness: 0.42, metalness: 0.05, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.8 });
    goodsMat.name = 'interior:goods';
    glassMat = new THREE.MeshStandardMaterial({ color: '#dfeef0', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.2, envMapIntensity: 1.2, depthWrite: false });
    glassMat.name = 'interior:goods-glass';
    sharedMaterials.add(goodsMat);
    sharedMaterials.add(glassMat);
  }
  return { goodsMat, glassMat: glassMat! };
}

// ---------------------------------------------------------------- shape templates (indexed, uv in 0..1, base at y = 0)

type Tpl = { pos: ArrayLike<number>; nor: ArrayLike<number>; uv: ArrayLike<number>; idx: ArrayLike<number> };
const TPL = new Map<string, Tpl>();

function fromGeo(g: THREE.BufferGeometry): Tpl {
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const n = g.getAttribute('position').count;
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  return { pos: Array.from(g.getAttribute('position').array), nor: Array.from(g.getAttribute('normal').array), uv: Array.from(g.getAttribute('uv').array), idx };
}

/** Lathe of unit height: u wraps with the front (u = 0.5) facing +z, v = height (top band = cap / lid). */
function lathe(profile: [number, number][], seg = 12): Tpl {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.rotateY(Math.PI);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  const top = Math.max(...profile.map((q) => q[1]));
  for (let i = 0; i < p.count; i++) uv.setY(i, Math.min(1, p.getY(i) / top));
  return fromGeo(g);
}

/** Box with the front (+z) on the label area and the other faces on the side / top bands. */
function boxTpl(segs = 1, pillow = 0): Tpl {
  const g = new THREE.BoxGeometry(1, 1, 1, segs, segs, 1);
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const u = uv.getX(i), v = uv.getY(i);
    if (nz > 0.5) uv.setXY(i, u * 0.88, v * 0.88);
    else if (nz < -0.5) uv.setXY(i, 0.88 - u * 0.88, v * 0.88);
    else if (ny > 0.5 || ny < -0.5) uv.setXY(i, u, 0.89 + v * 0.1);
    else uv.setXY(i, 0.89 + u * 0.1, v * 0.88);
    void nx;
    if (pillow) {
      const x = p.getX(i) * 2, y = p.getY(i) * 2;
      const k = Math.sqrt(Math.max(0, 1 - x * x)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(y) * 1.08), 4)));
      p.setZ(i, p.getZ(i) * (0.06 + 0.94 * k) + Math.sin(x * 9 + y * 5) * 0.025 * pillow * k);
    }
  }
  if (pillow) g.computeVertexNormals();
  g.translate(0, 0.5, 0);
  return fromGeo(g);
}

function plane(): Tpl {
  const g = new THREE.PlaneGeometry(1, 1);
  g.translate(0, 0.5, 0);
  return fromGeo(g);
}

function sheetTpl(): Tpl {
  // an irregular flat slice: a jittered disc-ish square
  const s = new THREE.Shape();
  const pts = 10;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2 + Math.PI / 4;
    const r = 0.62 + Math.sin(i * 2.3) * 0.06;
    const x = Math.max(-0.5, Math.min(0.5, Math.cos(a) * r)), y = Math.max(-0.5, Math.min(0.5, Math.sin(a) * r));
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getZ(i) * -1 + 0.5);
  return fromGeo(g);
}

function tpl(name: string): Tpl {
  let t = TPL.get(name);
  if (t) return t;
  switch (name) {
    case 'bottle': t = lathe([[0, 0], [0.86, 0.01], [1, 0.05], [1, 0.58], [0.92, 0.68], [0.5, 0.8], [0.4, 0.86], [0.42, 0.88], [0.42, 1], [0, 1]], 10); break;
    case 'bun': t = lathe([[0, 0], [0.9, 0], [1, 0.2], [0.92, 0.55], [0.62, 0.88], [0.2, 1], [0, 1]], 10); break;
    case 'can': t = lathe([[0, 0], [0.86, 0], [1, 0.04], [1, 0.92], [0.86, 0.99], [0.8, 1], [0, 1]], 10); break;
    case 'jar': t = lathe([[0, 0], [0.95, 0], [1, 0.05], [1, 0.84], [0.9, 0.88], [0.92, 0.88], [0.92, 1], [0, 1]], 12); break;
    case 'cup': t = lathe([[0, 0], [0.78, 0], [1, 0.92], [1.03, 0.94], [1.03, 1], [0, 1]], 10); break;
    case 'tin': t = lathe([[0, 0], [1, 0], [1, 0.88], [1.03, 0.9], [1.03, 1], [0, 1]], 18); break;
    case 'box': t = boxTpl(1); break;
    case 'pouch': t = boxTpl(6, 1); break;
    case 'plane': t = plane(); break;
    case 'sheet': t = sheetTpl(); break;
    case 'glass': t = lathe([[1.02, 0], [1.04, 0.05], [1.04, 0.86], [0.94, 0.9], [0.94, 0.92]], 16); break;
    default: throw new Error(name);
  }
  TPL.set(name, t);
  return t;
}

// ---------------------------------------------------------------- the batch

export type Shape = 'bottle' | 'bun' | 'can' | 'jar' | 'cup' | 'tin' | 'box' | 'pouch' | 'plane' | 'sheet' | 'glass';

export class Goods {
  private P: number[] = [];
  private N: number[] = [];
  private U: number[] = [];
  private C: number[] = [];
  private I: number[] = [];
  private GP: number[] = [];
  private GN: number[] = [];
  private GI: number[] = [];
  private m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private v = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();
  readonly r: () => number;
  constructor(seed = 1) {
    this.r = rng(seed);
  }
  cell(kind: GoodsKind, k?: number): Cell {
    const list = BY_KIND.get(kind)!;
    return list[(k ?? Math.floor(this.r() * list.length)) % list.length];
  }
  /** Add a shape: base centre (x, y, z), size (sx wide, sy tall, sz deep), turned ry (and rx, rz). */
  add(shape: Shape, cell: Cell | null, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, rx = 0, rz = 0, shade = 1) {
    const t = tpl(shape);
    const glass = shape === 'glass';
    this.e.set(rx, ry, rz, 'YXZ');
    this.q.setFromEuler(this.e);
    // lathes have radius 1 and height 1: sx, sz are diameters
    const lat = shape === 'bottle' || shape === 'bun' || shape === 'can' || shape === 'jar' || shape === 'cup' || shape === 'tin' || glass;
    this.m.compose(this.v.set(x, y, z), this.q, this.s.set(lat ? sx / 2 : sx, sy, lat ? sz / 2 : sz));
    this.nm.getNormalMatrix(this.m);
    const P = glass ? this.GP : this.P, N = glass ? this.GN : this.N, I = glass ? this.GI : this.I;
    const base = P.length / 3;
    for (let i = 0; i < t.idx.length; i++) I.push(base + t.idx[i]);
    const u0 = cell ? (cell.col * CELL + 1) / SIZE : 0, uw = (CELL - 2) / SIZE;
    const v1 = cell ? 1 - (cell.row * CELL + 1) / SIZE : 0, vh = (CELL - 2) / SIZE;
    const tv = new THREE.Vector3();
    const tn = new THREE.Vector3();
    for (let i = 0; i < t.pos.length / 3; i++) {
      tv.set(t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2]).applyMatrix4(this.m);
      tn.set(t.nor[i * 3], t.nor[i * 3 + 1], t.nor[i * 3 + 2]).applyMatrix3(this.nm).normalize();
      P.push(tv.x, tv.y, tv.z);
      N.push(tn.x, tn.y, tn.z);
      if (glass) continue;
      this.U.push(u0 + t.uv[i * 2] * uw, v1 - vh + t.uv[i * 2 + 1] * vh);
      // a little shading: the base of each item darker, per-item brightness
      const ao = shade * (0.82 + 0.18 * Math.min(1, t.pos[i * 3 + 1] * 3 + (shape === 'sheet' || shape === 'plane' ? 1 : 0)));
      this.C.push(ao, ao, ao);
    }
  }
  /** Build into `parent`: one opaque mesh and (if any) one glass mesh. Returns the draw calls added. */
  flush(parent: THREE.Object3D): number {
    const { goodsMat, glassMat } = materials();
    if (painted < CELLS.length) paintSome(CELLS.length);
    let n = 0;
    if (this.P.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
      g.setIndex(this.I);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, goodsMat);
      mesh.name = 'goods';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      n++;
    }
    if (this.GP.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.GP, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.GN, 3));
      g.setIndex(this.GI);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, glassMat);
      mesh.name = 'goods-glass';
      mesh.renderOrder = 2;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      n++;
    }
    this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; this.GP = []; this.GN = []; this.GI = [];
    return n;
  }

  // ------------------------------------------------------------ helpers for shelves and displays

  /**
   * Fill a shelf that runs along z (front edge at x = xFront, items set back toward the wall by `facing`)
   * from z0 to z1 at height y, with up to `hMax` of headroom. `mix` picks what goes on it.
   */
  shelfZ(z0: number, z1: number, xFront: number, facing: 1 | -1, depth: number, y: number, hMax: number, mix: (g: Goods) => Item, maxRows = 2) {
    let z = z0 + 0.02 + this.r() * 0.04;
    while (z < z1 - 0.04) {
      const it = mix(this);
      const wd = it.w;
      if (z + wd > z1) break;
      if (this.r() < 0.08) {
        z += wd + 0.02; // a gap where something sold out
        continue;
      }
      const rows = Math.max(1, Math.min(maxRows, Math.floor((depth - 0.02) / (it.d + 0.01))));
      for (let k = 0; k < rows; k++) {
        const pull = k === 0 ? this.r() * 0.03 + (this.r() < 0.12 ? 0.04 : 0) : 0;
        const xc = xFront - facing * (0.02 + it.d / 2 + k * (it.d + 0.01) - pull);
        this.place(it, xc, y, z + wd / 2, facing > 0 ? Math.PI / 2 : -Math.PI / 2, hMax);
      }
      z += wd + 0.004 + this.r() * 0.012;
    }
  }
  /** Fill a shelf running along x (front edge at z = zFront, facing -z if facing < 0). */
  shelfX(x0: number, x1: number, zFront: number, facing: 1 | -1, depth: number, y: number, hMax: number, mix: (g: Goods) => Item, maxRows = 2) {
    let x = x0 + 0.02 + this.r() * 0.04;
    while (x < x1 - 0.04) {
      const it = mix(this);
      if (x + it.w > x1) break;
      if (this.r() < 0.08) {
        x += it.w + 0.02;
        continue;
      }
      const rows = Math.max(1, Math.min(maxRows, Math.floor((depth - 0.02) / (it.d + 0.01))));
      for (let k = 0; k < rows; k++) {
        const pull = k === 0 ? this.r() * 0.03 : 0;
        const zc = zFront - facing * (0.02 + it.d / 2 + k * (it.d + 0.01) - pull);
        this.place(it, x + it.w / 2, y, zc, facing > 0 ? 0 : Math.PI, hMax);
      }
      x += it.w + 0.004 + this.r() * 0.012;
    }
  }
  /** Place one item (stacking boxes / cups / tins two or three high when there is room). */
  place(it: Item, x: number, y: number, z: number, ry: number, hMax: number) {
    const turn = (this.r() - 0.5) * 0.25;
    const stack = it.stack ? Math.max(1, Math.min(it.stack, Math.floor(hMax / it.h))) : 1;
    for (let s = 0; s < stack; s++) {
      if (s > 0 && this.r() < 0.25) break;
      this.add(it.shape, it.cell, x + (this.r() - 0.5) * 0.008, y + s * it.h, z, it.w * (it.lathe ? 1 : 0.98), it.h, it.d, ry + turn + (s ? (this.r() - 0.5) * 0.2 : 0), 0, 0, 0.9 + this.r() * 0.15);
    }
  }
}

/** Ry that turns an item's front (+z) to face the direction (fx, fz). */
export const faceTo = (fx: number, fz: number) => Math.atan2(fx, fz);

/** A glass apothecary jar of dried herbs with a gold lid and a handwritten label, front facing ry. */
export function herbJarG(g: Goods, x: number, y: number, z: number, k: number, d = 0.2, h = 0.3, ry = 0) {
  const fx = Math.sin(ry), fz = Math.cos(ry);
  g.add('can', g.cell('herb', k), x, y + 0.005, z, d * 0.9, h * (0.55 + g.r() * 0.25), d * 0.9, g.r() * 6);
  g.add('glass', null, x, y, z, d * 1.0, h, d * 1.0);
  g.add('tin', g.cell('solid', 0), x, y + h * 0.92, z, d * 0.98, h * 0.12, d * 0.98, 0, 0, 0, 1.1);
  g.add('can', g.cell('solid', 0), x, y + h * 1.03, z, d * 0.2, 0.03, d * 0.2);
  g.add('plane', g.cell('jarLabel', k), x + fx * (d * 0.53), y + h * 0.3, z + fz * (d * 0.53), d * 0.55, h * 0.36, 0.01, ry + (g.r() - 0.5) * 0.08, 0, (g.r() - 0.5) * 0.06);
}

/** A hanging card on a pegboard hook (magnet, keychain, blister pack), front facing ry. */
export function hangCard(g: Goods, kind: GoodsKind, x: number, y: number, z: number, w: number, h: number, ry: number, hook = 0.12) {
  const fx = Math.sin(ry), fz = Math.cos(ry);
  // the steel prong
  g.add('box', g.cell('solid', 3), x + fx * hook * 0.5, y + h - 0.02, z + fz * hook * 0.5, 0.006, 0.006, hook, ry);
  const n = 2 + Math.floor(g.r() * 3);
  for (let i = 0; i < n; i++) {
    const o = hook * (0.25 + (i / n) * 0.7);
    g.add('plane', g.cell(kind), x + fx * o, y - 0.004 * i, z + fz * o, w, h, 0.01, ry + (g.r() - 0.5) * 0.12, 0, (g.r() - 0.5) * 0.1, 0.92 + i * 0.03);
  }
}

export interface Item {
  shape: Shape;
  cell: Cell;
  w: number;
  h: number;
  d: number;
  stack?: number;
  lathe?: boolean;
}

// ---------------------------------------------------------------- item recipes

export const ITEMS = {
  bottle: (g: Goods, cold = false): Item => {
    const big = g.r() < 0.3;
    const d = big ? 0.085 : 0.066;
    return { shape: 'bottle', cell: g.cell(cold ? 'drinkCold' : 'drink'), w: d, h: big ? 0.3 : 0.22, d, lathe: true };
  },
  can: (g: Goods, cold = false): Item => ({ shape: 'can', cell: g.cell(cold ? 'canCold' : 'can'), w: 0.066, h: 0.122, d: 0.066, stack: 2, lathe: true }),
  snack: (g: Goods): Item => ({ shape: 'pouch', cell: g.cell('snack'), w: 0.16 + g.r() * 0.06, h: 0.24 + g.r() * 0.06, d: 0.085, lathe: false }),
  noodle: (g: Goods): Item => ({ shape: 'cup', cell: g.cell('noodle'), w: 0.1, h: 0.1, d: 0.1, stack: 3, lathe: true }),
  box: (g: Goods): Item => ({ shape: 'box', cell: g.cell('box'), w: 0.12 + g.r() * 0.12, h: 0.14 + g.r() * 0.14, d: 0.06 + g.r() * 0.06, stack: 2 }),
  tonic: (g: Goods): Item => {
    const k = g.r();
    return k < 0.4
      ? { shape: 'box', cell: g.cell('tonic'), w: 0.14 + g.r() * 0.08, h: 0.1 + g.r() * 0.08, d: 0.1, stack: 3 }
      : k < 0.75
        ? { shape: 'box', cell: g.cell('tonic'), w: 0.22 + g.r() * 0.1, h: 0.16 + g.r() * 0.1, d: 0.16, stack: 2 }
        : { shape: 'jar', cell: g.cell('jarLabel'), w: 0.1, h: 0.14, d: 0.1, lathe: true };
  },
  tin: (g: Goods): Item => ({ shape: 'tin', cell: g.cell('tin'), w: 0.17, h: 0.09, d: 0.17, stack: 3, lathe: true }),
  choc: (g: Goods): Item => ({ shape: 'box', cell: g.cell('choc'), w: 0.18, h: 0.04, d: 0.12, stack: 4 }),
  giftbox: (g: Goods): Item => ({ shape: 'box', cell: g.cell('giftbox'), w: 0.3, h: 0.1, d: 0.22, stack: 4 }),
};

/** A weighted mix of recipes. */
export function mixOf(...parts: [number, (g: Goods) => Item][]) {
  const tot = parts.reduce((a, p) => a + p[0], 0);
  return (g: Goods) => {
    let u = g.r() * tot;
    for (const [w, f] of parts) if ((u -= w) <= 0) return f(g);
    return parts[0][1](g);
  };
}
