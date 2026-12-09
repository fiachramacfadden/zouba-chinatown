import type { BakedImage } from '../core';
import { drawGoods, drawSoft, mapsFrom, mk, printFinish, rng, type G, type Surf } from '../kioskArt';
import { cardCell, magnetCell, snackCell, boxCell, teeCell, toteCell } from '../../../../src/game/objects/kioskGoods';
import { SG, SW } from '../../../../src/game/objects/shopfrontStock';
import type { Rect } from '../../../../src/game/objects/kit';

// Printed matter and loose things of the shop fronts (cells in src/game/objects/shopfrontStock.ts):
// 72 package labels, 20 wrap-round labels for cans and bottles, cartons, rice sacks, crates, menus,
// posters, a calendar, a clock face, door stickers, an opening-hours plate, six far pictures of
// stocked shelves and boards, price cards, a shelf-edge strip, chiller headers, marble, wood,
// stainless steel, plain swatches and a few small fittings. Albedo 2048; normal and ORM 1024.
// Every brand, shop and mark here is invented; no real logo, payment mark or product is drawn.
const SANS = '"DejaVu Sans", Arial, sans-serif', COND = '"DejaVu Sans Condensed", "DejaVu Sans", Arial, sans-serif', SERIF = '"DejaVu Serif", Georgia, serif';
const CJK = '"WenQuanYi Zen Hei", "Noto Sans CJK SC", sans-serif';
const BRANDS = ['TEMBUSU', 'RED KITE', 'OTTER', 'SAMPAN', 'PANDAN', 'FIVE STONES', 'ANGSANA', 'HORNBILL', 'TWIN CARP', 'MOONGATE', 'RAIN TREE', 'KETUPAT'];
const BRANDS_ZH = ['天宝', '红鸢', '金鲤', '福园', '南香', '和记', '永春', '月门', '雨树', '双鱼', '万兴', '顺发'];
const PAL: string[][] = [
  ['#c8202a', '#f6d04a', '#fff7e0', '#3a0d10'], ['#1f5fa8', '#f2f2ee', '#f6c634', '#0c2440'], ['#1c7a4a', '#f3e9c2', '#d8392b', '#0c2e1c'], ['#f08a1c', '#fff1cf', '#7a2a12', '#3b1606'],
  ['#f4d23a', '#d1232a', '#1b1b1b', '#fffbe6'], ['#6b2a86', '#f3d7f4', '#f2b632', '#2a0f36'], ['#0f8f96', '#eaf7f4', '#f25a3c', '#06383b'], ['#e8e2d2', '#b3161c', '#2b2118', '#c89b3c'],
  ['#d94f8a', '#fff0f5', '#2f7f6a', '#4a1630'], ['#2b2b2e', '#e9c46a', '#e76f51', '#f4f1e8'], ['#8a5a2b', '#f1e3c4', '#2f5d3a', '#2e1c0c'], ['#3f8fd8', '#ffffff', '#f2a03a', '#103a66'],
];
const BOXES: [string, string][] = [['TEA', '茶'], ['BISCUITS', '饼干'], ['INSTANT NOODLES', '快熟面'], ['CRACKERS', '苏打饼'], ['OAT CEREAL', '麦片'], ['GREEN TEA', '绿茶'], ['WAFERS', '威化饼'], ['COCONUT CANDY', '椰子糖'], ['EGG ROLLS', '蛋卷'], ['MOSQUITO COILS', '蚊香'], ['WASHING POWDER', '洗衣粉'], ['MATCHES', '火柴']];
const TINS: [string, string][] = [['SARDINES', '沙丁鱼'], ['CONDENSED MILK', '炼奶'], ['LUNCHEON MEAT', '午餐肉'], ['BAKED BEANS', '焗豆'], ['LYCHEES', '荔枝'], ['CURRY CHICKEN', '咖喱鸡'], ['KAYA', '咖椰'], ['CHILLI PASTE', '辣椒酱'], ['PEANUT BUTTER', '花生酱'], ['PICKLED LETTUCE', '香菜心'], ['MILK POWDER', '奶粉'], ['GHEE', '酥油']];
const BAGS: [string, string][] = [['PRAWN CRACKERS', '虾饼'], ['DRIED MUSHROOMS', '香菇'], ['RED DATES', '红枣'], ['IKAN BILIS', '江鱼仔'], ['PEANUTS', '花生'], ['RICE VERMICELLI', '米粉'], ['TAPIOCA CHIPS', '木薯片'], ['MUNG BEANS', '绿豆'], ['ROCK SUGAR', '冰糖'], ['DRIED LONGAN', '桂圆'], ['BARLEY', '薏米'], ['WOLFBERRIES', '枸杞']];
const MEDS: [string, string][] = [['HERBAL OIL', '药油'], ['COOLING TEA', '凉茶'], ['MEDICATED PLASTER', '药膏贴'], ['GINSENG', '人参'], ['COUGH PASTILLES', '润喉糖'], ['EIGHT TREASURES', '八珍'], ['BALM', '万金油膏'], ['BIRD NEST', '燕窝'], ['CHRYSANTHEMUM', '菊花晶'], ['LIVER TONIC', '养肝丸'], ['PEARL POWDER', '珍珠粉'], ['MUSCLE RUB', '风湿油']];
const DRINKS: [string, string][] = [['COLA', '可乐'], ['LIME', '酸柑水'], ['SOYA MILK', '豆奶'], ['CHRYSANTHEMUM TEA', '菊花茶'], ['GRASS JELLY', '仙草'], ['ISOTONIC', '运动饮料'], ['BARLEY', '薏米水'], ['ORANGE', '橙汁'], ['MINERAL WATER', '矿泉水'], ['GREEN TEA', '绿茶'], ['ICED LEMON TEA', '柠檬茶'], ['SUGAR CANE', '甘蔗水'], ['WINTER MELON', '冬瓜茶'], ['SPARKLING', '汽水'], ['COCONUT WATER', '椰子水'], ['ROOT BEER', '沙士'], ['SOY SAUCE', '酱油'], ['CHILLI SAUCE', '辣椒酱'], ['SESAME OIL', '麻油'], ['VINEGAR', '黑醋']];

function cell(g: G, r: Rect, fn: (g: G, w: number, h: number) => void, bleed = 2) {
  g.save();
  g.translate(r[0] - bleed, r[1] - bleed);
  g.beginPath(); g.rect(0, 0, r[2] + bleed * 2, r[3] + bleed * 2); g.clip();
  fn(g, r[2] + bleed * 2, r[3] + bleed * 2);
  g.restore();
}
function fit(g: G, text: string, x: number, y: number, maxW: number, px: number, font: string, weight = '700') {
  g.font = `${weight} ${px}px ${font}`;
  const w = g.measureText(text).width;
  if (w > maxW) g.font = `${weight} ${Math.max(6, (px * maxW) / w)}px ${font}`;
  g.fillText(text, x, y);
}
/** two lines if the name is long */
function name2(g: G, text: string, x: number, y: number, maxW: number, px: number, font: string) {
  const ws = text.split(' ');
  if (ws.length > 1 && text.length > 9) { const h = Math.ceil(ws.length / 2); fit(g, ws.slice(0, h).join(' '), x, y - px * 0.55, maxW, px, font); fit(g, ws.slice(h).join(' '), x, y + px * 0.55, maxW, px, font); }
  else fit(g, text, x, y, maxW, px * 1.15, font);
}
/** a small invented emblem: one of eight simple devices */
function emblem(g: G, k: number, cx: number, cy: number, s: number, a: string, b: string) {
  g.save(); g.translate(cx, cy);
  g.fillStyle = a; g.strokeStyle = b; g.lineWidth = Math.max(1, s * 0.08);
  switch (k % 8) {
    case 0: g.beginPath(); g.arc(0, 0, s, 0, 7); g.fill(); g.fillStyle = b; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-s * 0.06, -s * 0.85, s * 0.12, s * 0.5); } break; // sun wheel
    case 1: g.beginPath(); g.moveTo(-s, 0.3 * s); g.quadraticCurveTo(0, s, s, 0.3 * s); g.lineTo(s * 0.6, 0.3 * s); g.lineTo(0.1 * s, -s); g.lineTo(0, 0.3 * s); g.closePath(); g.fill(); break; // boat
    case 2: for (let i = 0; i < 5; i++) { g.rotate((Math.PI * 2) / 5); g.beginPath(); g.ellipse(0, -s * 0.55, s * 0.28, s * 0.5, 0, 0, 7); g.fill(); } g.fillStyle = b; g.beginPath(); g.arc(0, 0, s * 0.22, 0, 7); g.fill(); break; // flower
    case 3: g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.9, 0); g.lineTo(0, s); g.lineTo(-s * 0.9, 0); g.closePath(); g.fill(); g.stroke(); break; // lozenge
    case 4: g.beginPath(); g.ellipse(0, 0, s, s * 0.55, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(s * 0.8, 0); g.lineTo(s * 1.5, -s * 0.5); g.lineTo(s * 1.5, s * 0.5); g.closePath(); g.fill(); g.fillStyle = b; g.beginPath(); g.arc(-s * 0.5, -s * 0.1, s * 0.1, 0, 7); g.fill(); break; // fish
    case 5: g.beginPath(); g.moveTo(0, s); g.quadraticCurveTo(-s * 1.2, 0, 0, -s); g.quadraticCurveTo(s * 1.2, 0, 0, s); g.fill(); g.beginPath(); g.moveTo(0, s); g.lineTo(0, -s * 0.8); g.stroke(); break; // leaf
    case 6: g.beginPath(); g.arc(0, 0, s, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, s * 0.6, 0, 7); g.fill(); break; // ring
    default: g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s; g.lineTo(Math.sin((i * Math.PI) / 5) * r, -Math.cos((i * Math.PI) / 5) * r); } g.closePath(); g.fill(); // star
  }
  g.restore();
}

function label(g: G, i: number, w: number, h: number) {
  const r = rng(i * 7 + 3), fam = Math.floor(i / 12), P = PAL[(i * 5 + fam * 3) % PAL.length];
  const [en, zh] = (fam < 2 ? BOXES : fam === 2 ? TINS : fam === 3 ? TINS : fam === 4 ? BAGS : MEDS)[(i + (fam === 3 ? 6 : 0)) % 12];
  const brand = BRANDS[(i * 7 + fam) % 12], bz = BRANDS_ZH[(i * 5 + fam * 2) % 12], layout = Math.floor(r() * 4);
  g.fillStyle = P[0]; g.fillRect(0, 0, w, h);
  if (fam === 5) {
    // medicine: pale ground, a band, small type, a seal
    g.fillStyle = '#f4efe2'; g.fillRect(0, 0, w, h);
    g.fillStyle = P[0]; g.fillRect(0, 0, w, h * 0.26); g.fillRect(0, h * 0.9, w, h * 0.1);
    g.fillStyle = P[2] === '#1b1b1b' ? '#fffbe6' : P[1]; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, bz + '牌', w / 2, h * 0.13, w * 0.86, 26, CJK);
    g.fillStyle = '#2b2118'; fit(g, zh, w / 2, h * 0.44, w * 0.84, 34, CJK);
    name2(g, en, w / 2, h * 0.67, w * 0.86, 11, SERIF);
    g.strokeStyle = '#b3161c'; g.lineWidth = 2; g.strokeRect(w * 0.08, h * 0.3, w * 0.84, h * 0.56);
    emblem(g, i, w * 0.82, h * 0.82, 7, '#b3161c', '#f4efe2');
    g.fillStyle = '#5b5148'; g.font = `400 6px ${SANS}`; g.fillText('60 ml · For external use', w / 2, h * 0.95);
    return;
  }
  // grounds
  if (layout === 0) { g.fillStyle = P[1]; g.fillRect(0, h * 0.36, w, h * 0.34); }
  else if (layout === 1) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, P[0]); gr.addColorStop(1, P[3]); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = P[1]; g.beginPath(); g.ellipse(w / 2, h * 0.56, w * 0.44, h * 0.26, 0, 0, 7); g.fill(); }
  else if (layout === 2) { g.fillStyle = P[1]; for (let k = -4; k < 12; k++) { g.beginPath(); g.moveTo(k * 22, 0); g.lineTo(k * 22 + 10, 0); g.lineTo(k * 22 + 10 + h * 0.3, h); g.lineTo(k * 22 + h * 0.3, h); g.fill(); } g.fillStyle = P[0]; g.fillRect(w * 0.06, h * 0.2, w * 0.88, h * 0.6); }
  else { g.fillStyle = P[1]; g.fillRect(w * 0.06, h * 0.05, w * 0.88, h * 0.9); g.fillStyle = P[0]; g.fillRect(w * 0.1, h * 0.08, w * 0.8, h * 0.3); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // brand at the top with its device
  const onTop = layout === 3 ? P[1] : P[2] === '#1b1b1b' ? P[3] : P[2];
  emblem(g, i * 3 + fam, w * 0.2, h * 0.17, h * 0.07, onTop, P[0]);
  g.fillStyle = onTop;
  fit(g, brand, w * 0.6, h * 0.14, w * 0.6, 15, COND);
  g.font = `700 13px ${CJK}`; g.fillText(bz, w * 0.6, h * 0.24);
  // the product
  const ink = layout === 0 || layout === 1 || layout === 3 ? P[3] : P[1];
  g.fillStyle = ink;
  fit(g, zh, w / 2, h * 0.5, w * 0.8, 30, CJK);
  name2(g, en, w / 2, h * 0.68, w * 0.8, 12, SANS);
  // a picture of sorts: dots, a bowl, leaves
  g.fillStyle = P[2];
  if (fam === 4) { for (let k = 0; k < 26; k++) { g.beginPath(); g.ellipse(w * (0.2 + r() * 0.6), h * (0.8 + r() * 0.12), 4 + r() * 3, 3 + r() * 2, r() * 3, 0, 7); g.fill(); } }
  else if (r() < 0.5) { g.beginPath(); g.ellipse(w / 2, h * 0.86, w * 0.26, h * 0.05, 0, 0, Math.PI); g.fill(); g.fillStyle = P[1]; g.beginPath(); g.ellipse(w / 2, h * 0.86, w * 0.24, h * 0.02, 0, 0, 7); g.fill(); }
  else emblem(g, i + 2, w / 2, h * 0.86, h * 0.055, P[2], P[0]);
  g.fillStyle = layout === 2 ? P[1] : P[3];
  g.font = `400 6px ${SANS}`;
  g.fillText(['NET WT 200 g', '净重 400 克', '12 × 30 g', 'NET 425 g', '500 g', '24 sachets'][i % 6], w / 2, h * 0.96);
}

function wrap(g: G, i: number, w: number, h: number) {
  const P = PAL[(i * 3 + 1) % PAL.length], [en, zh] = DRINKS[i % 20], brand = BRANDS[(i * 5 + 2) % 12];
  g.fillStyle = P[0]; g.fillRect(0, 0, w, h);
  g.fillStyle = P[1];
  g.beginPath(); g.moveTo(0, h * 0.7); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.68 + 0.1 * Math.sin((x / w) * Math.PI * 4 + i))); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // the front panel sits in the middle of the wrap; a smaller one on the back seam
  for (const [cx, s] of [[w * 0.5, 1], [w * 0.04, 0.6], [w * 0.96, 0.6]] as const) {
    g.fillStyle = P[2] === '#1b1b1b' ? P[3] : P[2];
    emblem(g, i * 5, cx - 34 * s, h * 0.3, 9 * s, g.fillStyle as string, P[0]);
    fit(g, brand, cx + 10 * s, h * 0.26, 70 * s, 13 * s, COND);
    g.fillStyle = P[3] === P[0] ? '#ffffff' : '#ffffff';
    g.font = `700 ${22 * s}px ${CJK}`; g.fillText(zh, cx, h * 0.56);
    fit(g, en, cx, h * 0.83, 100 * s, 9 * s, SANS);
  }
  // the small print panel
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(w * 0.2, h * 0.2, w * 0.14, h * 0.6);
  g.fillStyle = '#333'; for (let k = 0; k < 9; k++) g.fillRect(w * 0.21, h * (0.25 + k * 0.058), w * (0.06 + ((k * 37) % 5) * 0.012), 1.5);
  g.fillStyle = '#111'; for (let k = 0; k < 22; k++) g.fillRect(w * 0.7 + k * 2.2, h * 0.3, k % 3 ? 1 : 1.6, h * 0.34);
}

function cartonArt(g: G, i: number, w: number, h: number) {
  // sides below (72%), flaps and tape above
  const kraft = ['#b08a5a', '#a98352', '#b89468', '#9e7a4c'][i % 4], ink = ['#1f4f8f', '#b3261e', '#1c6a3c', '#2b2b2b'][i % 4];
  g.fillStyle = kraft; g.fillRect(0, 0, w, h);
  const r = rng(i + 31);
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,40,20' : '230,200,160'},${0.04 + r() * 0.05})`; g.fillRect(r() * w, r() * h, 1 + r() * 14, 1); }
  const top = h * 0.28;
  // flaps: the join down the middle, a band of brown tape, its creases
  g.fillStyle = 'rgba(40,25,10,0.5)'; g.fillRect(0, top * 0.5 - 1, w, 2);
  g.fillStyle = 'rgba(150,110,60,0.9)'; g.fillRect(0, top * 0.5 - 13, w, 26);
  g.fillStyle = 'rgba(255,240,200,0.16)'; g.fillRect(0, top * 0.5 - 13, w, 5);
  g.fillStyle = 'rgba(40,25,10,0.35)'; g.fillRect(0, top - 1.5, w, 3);
  // print on the side, one colour
  g.save(); g.translate(0, top);
  const sh = h - top;
  g.fillStyle = ink; g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3;
  const [en, zh] = [DRINKS[(i * 3) % 16], BOXES[(i * 5 + 2) % 12], TINS[(i * 7 + 1) % 12], DRINKS[(i * 3 + 8) % 16]][i % 4];
  emblem(g, i * 3 + 1, w * 0.16, sh * 0.3, sh * 0.13, ink, kraft);
  fit(g, BRANDS[(i * 5 + 3) % 12], w * 0.6, sh * 0.2, w * 0.6, 30, COND);
  g.font = `700 34px ${CJK}`; g.fillText(BRANDS_ZH[(i * 3 + 1) % 12] + zh, w * 0.6, sh * 0.46);
  fit(g, en, w * 0.5, sh * 0.7, w * 0.8, 20, SANS);
  g.font = `400 11px ${SANS}`; g.fillText(['24 × 500 ml', '48 × 85 g', '24 × 425 g', '12 × 1.5 L'][i % 4] + '   ↑↑  THIS WAY UP', w * 0.5, sh * 0.88);
  g.strokeRect(w * 0.04, sh * 0.05, w * 0.92, sh * 0.9);
  g.restore();
  // scuffs and a strip of packing tape across the side
  for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(240,225,200,${0.1 + r() * 0.2})`; g.fillRect(r() * w, top + r() * (h - top), 4 + r() * 30, 1 + r() * 2); }
}

function sackArt(g: G, i: number, w: number, h: number) {
  const r = rng(i + 77);
  g.fillStyle = i ? '#e9e2cf' : '#f1eee6'; g.fillRect(0, 0, w, h);
  // woven polypropylene: a fine cross weave
  for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(120,110,90,${0.05 + 0.05 * ((y / 2) % 2)})`; g.fillRect(0, y, w, 1); }
  for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(255,255,255,${0.1 * ((x / 2) % 2)})`; g.fillRect(x, 0, 1, h); }
  const ink = i ? '#1f6a3c' : '#b3161c', ink2 = i ? '#b3161c' : '#1f4f8f';
  g.fillStyle = ink; g.fillRect(0, h * 0.08, w, h * 0.06); g.fillRect(0, h * 0.86, w, h * 0.06);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  emblem(g, i ? 5 : 0, w / 2, h * 0.3, h * 0.1, ink2, '#fff');
  g.fillStyle = ink; g.font = `700 54px ${CJK}`; g.fillText(i ? '香米' : '白米', w / 2, h * 0.52);
  fit(g, i ? 'FRAGRANT RICE' : 'WHITE RICE', w / 2, h * 0.68, w * 0.8, 24, COND);
  g.fillStyle = ink2; fit(g, (i ? 'ANGSANA' : 'TWIN CARP') + ' BRAND · 25 kg', w / 2, h * 0.78, w * 0.8, 13, SANS);
  for (let k = 0; k < 30; k++) { g.fillStyle = `rgba(90,80,60,${0.05 + r() * 0.08})`; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 16, 2 + r() * 8, r() * 3, 0, 7); g.fill(); }
}

function crateArt(g: G, i: number, w: number, h: number) {
  const c = i ? '#2c5fa8' : '#c22a25', d = i ? '#1c3f74' : '#7e1815';
  g.fillStyle = d; g.fillRect(0, 0, w, h);
  g.fillStyle = c;
  for (const [y, t] of [[0.02, 0.2], [0.34, 0.12], [0.6, 0.12], [0.84, 0.14]]) g.fillRect(0, h * y, w, h * t);
  g.fillRect(0, 0, w * 0.07, h); g.fillRect(w * 0.93, 0, w * 0.07, h); g.fillRect(w * 0.47, 0, w * 0.06, h);
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, i ? 'SAMPAN' : 'RED KITE', w * 0.5, h * 0.12, w * 0.7, 26, COND);
  // bottle tops seen through the slots
  g.fillStyle = 'rgba(240,240,235,0.5)'; for (let k = 0; k < 6; k++) g.fillRect(w * (0.1 + k * 0.14), h * 0.24, w * 0.07, h * 0.09);
}

const MENU: [string, string, string][][] = [
  [['Kopi', '咖啡', '1.60'], ['Kopi O', '咖啡乌', '1.40'], ['Kopi C', '咖啡稀', '1.70'], ['Teh', '奶茶', '1.60'], ['Teh O', '茶乌', '1.40'], ['Teh C', '茶稀', '1.70'], ['Cham', '鸳鸯', '1.80'], ['Barley', '薏米水', '1.80'], ['Iced + 0.50', '冰 + 0.50', '']],
  [['Kaya Toast', '咖椰吐司', '2.40'], ['Butter Toast', '牛油吐司', '2.20'], ['Soft Eggs (2)', '半熟蛋', '2.00'], ['Toast Set', '吐司套餐', '5.50'], ['French Toast', '法式吐司', '3.20'], ['Steamed Bread', '蒸面包', '2.40'], ['Mee Siam', '米暹', '4.50'], ['Lontong', '龙冻', '4.50']],
  [['Chicken Rice', '鸡饭', '5.00'], ['Wanton Mee', '云吞面', '5.00'], ['Laksa', '叻沙', '5.50'], ['Fishball Noodle', '鱼圆面', '4.50'], ['Char Kway Teow', '炒粿条', '5.50'], ['Hokkien Mee', '福建面', '6.00'], ['Carrot Cake', '菜头粿', '4.00'], ['Porridge', '粥', '4.00']],
  [['Lime Juice', '酸柑汁', '2.20'], ['Sugar Cane', '甘蔗水', '2.50'], ['Soya Bean', '豆浆', '1.80'], ['Grass Jelly', '仙草水', '1.80'], ['Coconut', '椰子', '4.00'], ['Can Drinks', '罐装饮料', '1.80'], ['Mineral Water', '矿泉水', '1.20'], ['Chrysanthemum', '菊花茶', '1.80']],
];
function menuArt(g: G, i: number, w: number, h: number) {
  const bg = ['#fdf6e3', '#b3161c', '#fffdf5', '#1c5a3a'][i], fg = ['#3a1d10', '#fff4d6', '#1b1b1b', '#f7f3df'][i], ac = ['#b3161c', '#f6d04a', '#c8202a', '#f6d04a'][i];
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = ac; g.fillRect(0, 0, w, h * 0.15);
  g.fillStyle = i === 1 || i === 3 ? '#3a0d10' : '#fff8e6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 24px ${CJK}`; g.fillText(['饮料', '吐司 · 早餐', '煮炒 · 面食', '冷饮'][i], w * 0.3, h * 0.078);
  fit(g, ['DRINKS', 'TOAST · BREAKFAST', 'NOODLES · RICE', 'COLD DRINKS'][i], w * 0.72, h * 0.078, w * 0.5, 14, COND);
  const rows = MENU[i], rh = (h * 0.8) / rows.length;
  rows.forEach(([en, zh, p], k) => {
    const y = h * 0.2 + rh * (k + 0.5);
    g.fillStyle = fg; g.textAlign = 'left';
    g.font = `700 17px ${CJK}`; g.fillText(zh, w * 0.05, y - 5);
    g.font = `400 9.5px ${SANS}`; g.fillText(en, w * 0.05, y + 11);
    g.textAlign = 'right'; g.fillStyle = i === 0 || i === 2 ? ac : '#fff4d6'; g.font = `700 19px ${COND}`; if (p) g.fillText('$' + p, w * 0.95, y);
    g.fillStyle = 'rgba(128,128,128,0.35)'; g.fillRect(w * 0.05, y + rh / 2 - 1, w * 0.9, 1);
  });
}
function posterArt(g: G, i: number, w: number, h: number) {
  const P = PAL[(i * 4 + 2) % PAL.length];
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, P[0]); gr.addColorStop(1, P[3]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = P[1]; g.beginPath(); g.ellipse(w / 2, h * 0.5, w * 0.36, w * 0.36, 0, 0, 7); g.fill();
  g.fillStyle = P[2]; g.beginPath(); g.ellipse(w / 2, h * 0.52, w * 0.28, w * 0.16, 0, 0, Math.PI); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 30px ${CJK}`; g.fillText(['招牌叻沙', '新品上市', '每日特价'][i], w / 2, h * 0.13);
  fit(g, ['HOUSE LAKSA', 'NEW THIS MONTH', 'TODAY\'S SPECIAL'][i], w / 2, h * 0.23, w * 0.84, 15, COND);
  g.font = `700 34px ${COND}`; g.fillStyle = '#ffe36a'; g.fillText(['$5.50', '$3.80', '2 FOR $5'][i], w / 2, h * 0.86);
}
function calendarArt(g: G, w: number, h: number) {
  g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#b3161c'; g.fillRect(0, 0, w, h * 0.3);
  g.fillStyle = '#f6d04a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 30px ${CJK}`; g.fillText('万兴', w / 2, h * 0.1);
  fit(g, 'RAIN TREE TRADING', w / 2, h * 0.21, w * 0.86, 10, SANS);
  g.fillStyle = '#b3161c'; g.font = `700 92px ${SERIF}`; g.fillText('9', w / 2, h * 0.52);
  g.fillStyle = '#2b2118'; g.font = `700 14px ${CJK}`; g.fillText('十二月 · 星期三', w / 2, h * 0.72);
  g.font = `400 9px ${SANS}`; g.fillText('DECEMBER 2026 · WEDNESDAY', w / 2, h * 0.79);
  g.fillStyle = '#8a8172'; for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) g.fillRect(w * (0.1 + c * 0.12), h * (0.85 + r * 0.04), 8, 3);
}
function clockArt(g: G, w: number, h: number) {
  g.fillStyle = '#1e1e20'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f6f4ec'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.45, 0, 7); g.fill();
  g.fillStyle = '#1b1b1b';
  for (let k = 0; k < 12; k++) { g.save(); g.translate(w / 2, h / 2); g.rotate((k * Math.PI) / 6); g.fillRect(-2, -w * 0.42, 4, k % 3 ? 8 : 16); g.restore(); }
  g.strokeStyle = '#1b1b1b'; g.lineCap = 'round';
  g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 - w * 0.13, h / 2 - w * 0.2); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + w * 0.3, h / 2 + w * 0.06); g.stroke();
  g.fillStyle = '#b3161c'; g.beginPath(); g.arc(w / 2, h / 2, 5, 0, 7); g.fill();
}
function stickerArt(g: G, i: number, w: number, h: number) {
  const round = (c: string) => { g.fillStyle = c; g.beginPath(); (g as any).roundRect(3, 3, w - 6, h - 6, 9); g.fill(); };
  g.fillStyle = '#d9dcd9'; g.fillRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (i === 0) { round('#1f5fa8'); g.fillStyle = '#fff'; fit(g, 'CARDS', w / 2, h * 0.36, w * 0.8, 20, COND); fit(g, 'WELCOME · 欢迎刷卡', w / 2, h * 0.7, w * 0.8, 10, CJK); }
  else if (i === 1) { round('#ffffff'); g.fillStyle = '#111'; for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if ((x * 7 + y * 13 + x * y) % 3 === 0 || ((x < 2 || x > 4) && (y < 2 || y > 4) && !(x > 4 && y > 4))) g.fillRect(8 + x * 6, 12 + y * 6, 5, 5); g.fillStyle = '#1c7a4a'; fit(g, 'SCAN', w * 0.74, h * 0.34, w * 0.36, 13, COND); fit(g, '扫码付款', w * 0.74, h * 0.62, w * 0.4, 11, CJK); }
  else if (i === 2) { round('#f6d04a'); g.fillStyle = '#1b1b1b'; fit(g, 'CCTV', w / 2, h * 0.36, w * 0.8, 24, COND); fit(g, 'IN OPERATION · 电眼监视', w / 2, h * 0.72, w * 0.84, 9, CJK); }
  else if (i === 3) { round('#ffffff'); g.strokeStyle = '#c8202a'; g.lineWidth = 6; g.beginPath(); g.arc(w * 0.28, h / 2, h * 0.3, 0, 7); g.stroke(); g.beginPath(); g.moveTo(w * 0.28 - h * 0.2, h / 2 - h * 0.2); g.lineTo(w * 0.28 + h * 0.2, h / 2 + h * 0.2); g.stroke(); g.fillStyle = '#333'; g.fillRect(w * 0.16, h * 0.47, w * 0.2, 5); g.fillStyle = '#c8202a'; fit(g, 'NO SMOKING', w * 0.72, h * 0.38, w * 0.46, 10, COND); fit(g, '禁止吸烟', w * 0.72, h * 0.64, w * 0.4, 11, CJK); }
  else if (i === 4) { round('#c8202a'); g.fillStyle = '#fff'; fit(g, 'CASH ONLY', w / 2, h * 0.36, w * 0.82, 17, COND); fit(g, '只收现金', w / 2, h * 0.7, w * 0.6, 14, CJK); }
  else { round('#1c7a4a'); g.fillStyle = '#fff'; fit(g, 'TAP & GO', w / 2, h * 0.36, w * 0.82, 17, COND); g.strokeStyle = '#fff'; g.lineWidth = 2.5; for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(w * 0.38, h * 0.72, k * 5, -0.8, 0.8); g.stroke(); } }
}
function hoursArt(g: G, w: number, h: number) {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1c5a3a'; g.fillRect(0, 0, w, h * 0.3);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 22px ${CJK}`; g.fillText('营业时间', w / 2, h * 0.11);
  fit(g, 'OPENING HOURS', w / 2, h * 0.23, w * 0.86, 10, COND);
  g.fillStyle = '#1b1b1b'; g.font = `700 22px ${COND}`; g.fillText('10:00', w / 2, h * 0.45); g.fillText('22:00', w / 2, h * 0.68);
  g.font = `400 10px ${SANS}`; g.fillText('to · 至', w / 2, h * 0.565);
  g.fillStyle = '#b3161c'; g.font = `700 11px ${CJK}`; g.fillText('每日营业 DAILY', w / 2, h * 0.88);
}

export function drawShopGoods(): HTMLCanvasElement {
  const c = mk(2048), g = c.getContext('2d')!;
  g.fillStyle = '#18181a'; g.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 72; i++) cell(g, SG.label(i), (g2, w, h) => label(g2, i, w, h));
  for (let i = 0; i < 20; i++) cell(g, SG.wrap(i), (g2, w, h) => wrap(g2, i, w, h));
  for (let i = 0; i < 4; i++) cell(g, SG.carton(i), (g2, w, h) => cartonArt(g2, i, w, h));
  for (let i = 0; i < 2; i++) { cell(g, SG.sack(i), (g2, w, h) => sackArt(g2, i, w, h)); cell(g, SG.crate(i), (g2, w, h) => crateArt(g2, i, w, h)); }
  for (let i = 0; i < 4; i++) cell(g, SG.menu(i), (g2, w, h) => menuArt(g2, i, w, h));
  for (let i = 0; i < 3; i++) cell(g, SG.poster(i), (g2, w, h) => posterArt(g2, i, w, h));
  cell(g, SG.calendar, calendarArt); cell(g, SG.clock, clockArt); cell(g, SG.hours, hoursArt);
  for (let i = 0; i < 6; i++) cell(g, SG.sticker(i), (g2, w, h) => stickerArt(g2, i, w, h), 2);
  // price cards: fluorescent card, a hand-written price
  for (let i = 0; i < 8; i++) cell(g, SG.price(i), (g2, w, h) => {
    g2.fillStyle = ['#f9ee4a', '#ff7fb0', '#8be36a', '#ffffff', '#ffb347', '#f9ee4a', '#ffffff', '#ff7fb0'][i]; g2.fillRect(0, 0, w, h);
    g2.fillStyle = i % 3 === 0 ? '#c8202a' : '#16161a'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.font = `700 ${i % 2 ? 24 : 28}px ${COND}`; g2.save(); g2.translate(w / 2, h * 0.55); g2.rotate(-0.06 + (i % 3) * 0.04); g2.fillText(['$1.20', '$2', '3/$5', '$0.90', '$4.50', '$1.80', '$6', '2/$3'][i], 0, 0); g2.restore();
    g2.font = `700 10px ${CJK}`; g2.fillText(['特价', '', '优惠', '', '新货', '', '', '特价'][i], w / 2, h * 0.16);
  }, 1);
  // shelf-edge strip: a white ticket rail with little price tickets
  cell(g, SG.strip, (g2, w, h) => {
    g2.fillStyle = '#d9d8d2'; g2.fillRect(0, 0, w, h);
    const r = rng(5);
    for (let x = 6; x < w - 30;) { const tw = 22 + r() * 12; g2.fillStyle = r() < 0.2 ? '#f9ee4a' : '#fbfbf6'; g2.fillRect(x, 4, tw, h - 8); g2.fillStyle = '#222'; g2.font = `700 9px ${COND}`; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText((0.8 + r() * 6).toFixed(2), x + tw / 2, h / 2 + 1); x += tw + 8 + r() * 26; }
  }, 2);
  for (let i = 0; i < 2; i++) cell(g, SG.header(i), (g2, w, h) => {
    const gr = g2.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, i ? '#0f8f96' : '#1f5fa8'); gr.addColorStop(1, i ? '#1c7a4a' : '#3f8fd8'); g2.fillStyle = gr; g2.fillRect(0, 0, w, h);
    g2.fillStyle = '#fff'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    emblem(g2, i ? 5 : 0, w * 0.12, h / 2, h * 0.3, '#fff', '#1f5fa8');
    fit(g2, i ? 'PANDAN  ·  ICE COLD' : 'SAMPAN  ·  COLD DRINKS', w * 0.52, h * 0.4, w * 0.7, 19, COND);
    g2.font = `700 13px ${CJK}`; g2.fillText(i ? '冰凉饮料' : '冷饮', w * 0.52, h * 0.78);
  });
  // marble, wood, stainless
  cell(g, SG.marble, (g2, w, h) => { g2.fillStyle = '#e9e6de'; g2.fillRect(0, 0, w, h); const r = rng(9); g2.strokeStyle = 'rgba(110,110,115,0.35)'; for (let k = 0; k < 26; k++) { g2.lineWidth = 0.5 + r() * 1.6; g2.beginPath(); let x = r() * w, y = r() * h; g2.moveTo(x, y); for (let s = 0; s < 6; s++) { x += (r() - 0.3) * 40; y += (r() - 0.5) * 22; g2.lineTo(x, y); } g2.stroke(); } });
  cell(g, SG.wood, (g2, w, h) => { g2.fillStyle = '#7a5433'; g2.fillRect(0, 0, w, h); const r = rng(11); for (let y = 0; y < h; y++) { g2.fillStyle = `rgba(${r() < 0.5 ? '40,24,10' : '190,150,100'},${0.05 + r() * 0.12})`; g2.fillRect(0, y, w, 1); } });
  cell(g, SG.steel, (g2, w, h) => { g2.fillStyle = '#b4b7b8'; g2.fillRect(0, 0, w, h); const r = rng(13); for (let y = 0; y < h; y++) { g2.fillStyle = `rgba(${r() < 0.5 ? '60,60,64' : '245,245,250'},${0.04 + r() * 0.08})`; g2.fillRect(0, y, w, 1); } });
  // swatches
  const SWC: Record<number, string> = { [SW.white]: '#e7e5dd', [SW.red]: '#c22a25', [SW.blue]: '#2c5fa8', [SW.yellow]: '#e2b21c', [SW.green]: '#2f8a4e', [SW.black]: '#1d1d20', [SW.chrome]: '#c9cbcc', [SW.steel]: '#9a9d9f', [SW.card]: '#b08a5a', [SW.glassGreen]: '#3d6b45', [SW.glassAmber]: '#7a4a1c', [SW.water]: '#cfe3ea', [SW.cola]: '#2a140c', [SW.tea]: '#a8641e', [SW.orange]: '#f0912a', [SW.cap]: '#f1f0ea' };
  for (let i = 0; i < 16; i++) { const r = SG.sw(i); g.fillStyle = SWC[i]; g.fillRect(r[0] - 8, r[1] - 8, 64, 64); }
  cell(g, SG.batten, (g2, w, h) => { g2.fillStyle = '#e6e5df'; g2.fillRect(0, 0, w, h); g2.fillStyle = 'rgba(0,0,0,0.12)'; g2.fillRect(0, h * 0.46, w, 2); g2.fillStyle = '#bdbcb4'; g2.fillRect(w * 0.02, h * 0.2, 5, h * 0.6); g2.fillRect(w * 0.97, h * 0.2, 5, h * 0.6); });
  cell(g, SG.switch, (g2, w, h) => { g2.fillStyle = '#ecebe5'; g2.fillRect(0, 0, w, h); g2.strokeStyle = 'rgba(0,0,0,0.25)'; g2.lineWidth = 1.5; g2.strokeRect(4, 4, w - 8, h - 8); g2.fillStyle = '#dcdbd4'; g2.fillRect(w * 0.2, h * 0.3, w * 0.22, h * 0.4); g2.fillRect(w * 0.58, h * 0.3, w * 0.22, h * 0.4); g2.fillStyle = 'rgba(90,80,60,0.25)'; g2.beginPath(); g2.ellipse(w * 0.3, h * 0.5, 14, 18, 0, 0, 7); g2.fill(); });
  cell(g, SG.fanBlade, (g2, w, h) => { const gr = g2.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#6a4a2c'); gr.addColorStop(0.5, '#8a6238'); gr.addColorStop(1, '#5e4126'); g2.fillStyle = gr; g2.fillRect(0, 0, w, h); g2.fillStyle = 'rgba(160,150,140,0.5)'; g2.fillRect(0, 0, w * 0.14, h); });
  for (let i = 0; i < 3; i++) cell(g, SG.caddy(i), (g2, w, h) => {
    if (i === 0) { g2.fillStyle = '#f4f0f6'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#d94f8a'; g2.fillRect(0, h * 0.6, w, h * 0.4); g2.fillStyle = '#6b2a86'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; fit(g2, 'MOONGATE tissues', w / 2, h * 0.3, w * 0.86, 14, SANS); g2.fillStyle = '#fff'; g2.font = `700 13px ${CJK}`; g2.fillText('面巾纸 200 抽', w / 2, h * 0.8); }
    else if (i === 1) { g2.fillStyle = '#a9acae'; g2.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 3) { g2.fillStyle = `rgba(255,255,255,${0.05 + 0.1 * ((x / 3) % 2)})`; g2.fillRect(x, 0, 1, h); } }
    else { g2.fillStyle = '#c22a25'; g2.fillRect(0, 0, w, h); }
  });
  cell(g, SG.aframe, (g2, w, h) => {
    g2.fillStyle = '#1b1d1c'; g2.fillRect(0, 0, w, h);
    g2.fillStyle = 'rgba(255,255,255,0.05)'; const r = rng(21); for (let k = 0; k < 60; k++) g2.fillRect(r() * w, r() * h, 20 + r() * 60, 2 + r() * 5);
    g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillStyle = '#f6e27a';
    g2.font = `700 34px ${CJK}`; g2.fillText('今日推荐', w / 2, h * 0.12);
    g2.fillStyle = '#f4f2ea'; fit(g2, "TODAY'S SET", w / 2, h * 0.24, w * 0.8, 20, SERIF);
    const rows: [string, string][] = [['咖椰吐司 + 咖啡', '$4.80'], ['叻沙', '$5.50'], ['鸡饭', '$5.00'], ['冰薏米水', '$2.30']];
    rows.forEach(([a, p], k) => { g2.textAlign = 'left'; g2.fillStyle = k % 2 ? '#bfe3ff' : '#ffd0e0'; g2.font = `700 20px ${CJK}`; g2.fillText(a, w * 0.08, h * (0.4 + k * 0.13)); g2.textAlign = 'right'; g2.fillStyle = '#f6e27a'; g2.font = `700 22px ${COND}`; g2.fillText(p, w * 0.94, h * (0.4 + k * 0.13)); });
    g2.strokeStyle = '#f4f2ea'; g2.lineWidth = 2; g2.beginPath(); g2.moveTo(w * 0.1, h * 0.31); g2.lineTo(w * 0.9, h * 0.31); g2.stroke();
  });
  cell(g, SG.bin, (g2, w, h) => { const gr = g2.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#3c4a52'); gr.addColorStop(0.5, '#56666f'); gr.addColorStop(1, '#3c4a52'); g2.fillStyle = gr; g2.fillRect(0, 0, w, h); g2.fillStyle = 'rgba(20,20,20,0.5)'; g2.fillRect(0, h * 0.12, w, 3); g2.fillStyle = 'rgba(30,25,20,0.3)'; g2.fillRect(0, h * 0.8, w, h * 0.2); });
  cell(g, SG.ext, (g2, w, h) => { g2.fillStyle = '#c21f1c'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#1b1b1b'; g2.fillRect(0, 0, w, h * 0.14); g2.fillStyle = '#f4f2ea'; g2.fillRect(w * 0.3, h * 0.4, w * 0.4, h * 0.26); g2.fillStyle = '#1b1b1b'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.font = `700 9px ${COND}`; g2.fillText('DRY POWDER', w / 2, h * 0.46); g2.font = `700 9px ${CJK}`; g2.fillText('干粉灭火器', w / 2, h * 0.56); });
  cell(g, SG.ac, (g2, w, h) => { g2.fillStyle = '#e9e8e2'; g2.fillRect(0, 0, w, h); g2.fillStyle = 'rgba(0,0,0,0.07)'; for (let k = 0; k < 9; k++) g2.fillRect(w * 0.03, h * (0.1 + k * 0.055), w * 0.94, 1.5); g2.fillStyle = '#2a2c2e'; g2.fillRect(w * 0.04, h * 0.76, w * 0.92, h * 0.12); g2.fillStyle = '#9fa3a4'; g2.font = `700 9px ${SANS}`; g2.textAlign = 'left'; g2.textBaseline = 'middle'; g2.fillText('HORNBILL inverter', w * 0.05, h * 0.67); g2.fillStyle = '#58e06a'; g2.fillRect(w * 0.9, h * 0.65, 5, 4); g2.fillStyle = 'rgba(110,100,70,0.2)'; g2.fillRect(0, h * 0.9, w, h * 0.1); });
  cell(g, SG.card, (g2, w, h) => { g2.fillStyle = '#b08a5a'; g2.fillRect(0, 0, w, h); const r = rng(41); for (let k = 0; k < 300; k++) { g2.fillStyle = `rgba(60,40,20,${0.04 + r() * 0.05})`; g2.fillRect(r() * w, r() * h, 1 + r() * 12, 1); } });

  // ---- cells of the trades (shopfrontTrades.ts) ----
  // the money changer's board: currency codes with buy and sell rates in amber on black (invented figures)
  cell(g, SG.rates, (g2, w, h) => {
    g2.fillStyle = '#0c0c0e'; g2.fillRect(0, 0, w, h);
    g2.fillStyle = '#b3161c'; g2.fillRect(0, 0, w, h * 0.13);
    g2.fillStyle = '#fff'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.font = `700 13px ${COND}`; g2.fillText('WE BUY          RATES TODAY          WE SELL', w / 2, h * 0.07);
    const cur: [string, string, number][] = [['USD', '美元', 1.342], ['EUR', '欧元', 1.455], ['GBP', '英镑', 1.698], ['AUD', '澳元', 0.871], ['JPY 100', '日元', 0.892], ['MYR', '马币', 0.301], ['CNY', '人民币', 0.185], ['HKD', '港币', 0.172], ['THB 100', '泰铢', 3.87], ['IDR 1000', '印尼盾', 0.083]];
    cur.forEach(([c, zh, v], k) => {
      const y = h * (0.2 + k * 0.08);
      g2.fillStyle = k % 2 ? '#141417' : '#1b1b20'; g2.fillRect(0, y - h * 0.04, w, h * 0.08);
      g2.textAlign = 'left'; g2.fillStyle = '#f4f2ea'; g2.font = `700 11px ${COND}`; g2.fillText(c, w * 0.04, y);
      g2.font = `700 10px ${CJK}`; g2.fillStyle = '#b9b6ac'; g2.fillText(zh, w * 0.27, y);
      g2.font = `700 12px "DejaVu Sans Mono", monospace`; g2.fillStyle = '#ffb02e'; g2.textAlign = 'right';
      g2.fillText((v * 0.994).toFixed(v < 1 ? 4 : 3), w * 0.7, y); g2.fillStyle = '#ff5a36'; g2.fillText((v * 1.006).toFixed(v < 1 ? 4 : 3), w * 0.96, y);
    });
  });
  // a 2 x 2 tile of herb drawers: dark timber fronts, a brass ring, a paper label with two herbs
  cell(g, SG.drawer, (g2, w, h) => {
    const HERBS = ['当归', '黄芪', '枸杞', '陈皮', '甘草', '党参', '茯苓', '白术'];
    g2.fillStyle = '#3d2414'; g2.fillRect(0, 0, w, h);
    const r = rng(77);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const x = i * w / 2, y = j * h / 2, dw = w / 2, dh = h / 2;
      const gr = g2.createLinearGradient(x, y, x, y + dh); gr.addColorStop(0, '#7a4a26'); gr.addColorStop(1, '#5c3519'); g2.fillStyle = gr; g2.fillRect(x + 3, y + 3, dw - 6, dh - 6);
      for (let k = 0; k < 26; k++) { g2.fillStyle = `rgba(${r() < 0.5 ? '30,16,6' : '170,120,70'},${0.05 + r() * 0.1})`; g2.fillRect(x + 3, y + 3 + r() * (dh - 6), dw - 6, 1); }
      g2.strokeStyle = 'rgba(20,10,4,0.7)'; g2.lineWidth = 2; g2.strokeRect(x + 3, y + 3, dw - 6, dh - 6);
      // worn round the pull
      g2.fillStyle = 'rgba(190,150,100,0.18)'; g2.beginPath(); g2.ellipse(x + dw / 2, y + dh * 0.52, dw * 0.2, dh * 0.2, 0, 0, 7); g2.fill();
      g2.strokeStyle = '#c9a24a'; g2.lineWidth = 2.5; g2.beginPath(); g2.arc(x + dw / 2, y + dh * 0.56, 5, 0, 7); g2.stroke();
      g2.fillStyle = '#c9a24a'; g2.beginPath(); g2.arc(x + dw / 2, y + dh * 0.47, 2.5, 0, 7); g2.fill();
      for (const sx of [0.24, 0.76]) { g2.fillStyle = '#e9dfc4'; g2.fillRect(x + dw * sx - 8, y + dh * 0.2, 16, dh * 0.6); g2.fillStyle = '#2b1a10'; g2.font = `700 12px ${CJK}`; g2.textAlign = 'center'; g2.textBaseline = 'middle'; const t = HERBS[(i * 2 + j * 4 + (sx > 0.5 ? 1 : 0)) % 8]; g2.fillText(t[0], x + dw * sx, y + dh * 0.36); g2.fillText(t[1], x + dw * sx, y + dh * 0.63); }
    }
  }, 0);
  // notices taped up: hand-written or laser-printed on A4, creased, one yellowed
  for (let i = 0; i < 4; i++) cell(g, SG.notice(i), (g2, w, h) => {
    g2.fillStyle = ['#f3f1ea', '#f6efd2', '#f3f1ea', '#ffe9a8'][i]; g2.fillRect(0, 0, w, h);
    g2.fillStyle = 'rgba(0,0,0,0.06)'; g2.fillRect(0, h * 0.5, w, 1); g2.fillRect(w * 0.5, 0, 1, h);
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    if (i === 0) { g2.fillStyle = '#c8202a'; g2.font = `700 15px ${CJK}`; g2.fillText('请勿拍照', w / 2, h * 0.24); g2.fillStyle = '#1b1b1b'; g2.font = `700 11px ${SANS}`; g2.fillText('NO PHOTOS', w / 2, h * 0.5); g2.font = `400 8px ${SANS}`; g2.fillText('Please ask first', w / 2, h * 0.72); g2.strokeStyle = '#c8202a'; g2.lineWidth = 2; g2.strokeRect(5, 5, w - 10, h - 10); }
    else if (i === 1) { g2.fillStyle = '#1b1b1b'; g2.font = `700 10px ${SANS}`; g2.fillText('STAFF ONLY', w / 2, h * 0.2); g2.font = `700 15px ${CJK}`; g2.fillText('闲人免进', w / 2, h * 0.48); g2.font = `400 7px ${SANS}`; g2.fillText('Deliveries: ring bell', w / 2, h * 0.78); }
    else if (i === 2) { g2.save(); g2.translate(w / 2, h / 2); g2.rotate(-0.05); g2.fillStyle = '#1f3fa8'; g2.font = `italic 700 13px ${SERIF}`; g2.fillText('Cash only', 0, -h * 0.24); g2.fillStyle = '#c8202a'; g2.font = `700 14px ${CJK}`; g2.fillText('只收现金', 0, 0); g2.fillStyle = '#1f3fa8'; g2.font = `italic 400 9px ${SERIF}`; g2.fillText('below $10 — thank you', 0, h * 0.27); g2.restore(); }
    else { g2.fillStyle = '#1b1b1b'; g2.font = `700 12px ${CJK}`; g2.fillText('休息时间', w / 2, h * 0.18); g2.font = `700 9px ${SANS}`; g2.fillText('Back in 10 min', w / 2, h * 0.4); g2.font = `400 7px ${SANS}`; ['Mon–Sat 10–9', 'Sun 11–8', 'CNY eve till 5'].forEach((t, k) => g2.fillText(t, w / 2, h * (0.58 + k * 0.13))); }
    // a torn corner and a stain
    g2.fillStyle = 'rgba(120,90,40,0.12)'; g2.beginPath(); g2.arc(w * (0.2 + i * 0.2), h * 0.8, 9 + i * 2, 0, 7); g2.fill();
  }, 1);
  // cloth prints: a floral, a batik-like diamond, a check, a stripe
  for (let i = 0; i < 4; i++) cell(g, SG.cloth(i), (g2, w, h) => {
    const P = PAL[[0, 6, 2, 9][i]], r = rng(200 + i);
    g2.fillStyle = P[0]; g2.fillRect(0, 0, w, h);
    if (i === 0) for (let k = 0; k < 40; k++) { const x = r() * w, y = r() * h; g2.fillStyle = k % 3 ? P[1] : P[2]; for (let a = 0; a < 5; a++) { g2.beginPath(); g2.ellipse(x + Math.cos(a * 1.257) * 4, y + Math.sin(a * 1.257) * 4, 3, 2, a * 1.257, 0, 7); g2.fill(); } g2.fillStyle = P[3]; g2.beginPath(); g2.arc(x, y, 1.5, 0, 7); g2.fill(); }
    else if (i === 1) { g2.strokeStyle = P[1]; g2.lineWidth = 1.5; for (let y = -8; y < h + 8; y += 12) for (let x = -8; x < w + 8; x += 12) { g2.beginPath(); g2.moveTo(x, y + 6); g2.lineTo(x + 6, y); g2.lineTo(x + 12, y + 6); g2.lineTo(x + 6, y + 12); g2.closePath(); g2.stroke(); g2.fillStyle = P[2]; g2.fillRect(x + 5, y + 5, 2, 2); } }
    else if (i === 2) { for (let x = 0; x < w; x += 10) { g2.fillStyle = 'rgba(255,255,255,0.28)'; g2.fillRect(x, 0, 4, h); } for (let y = 0; y < h; y += 10) { g2.fillStyle = 'rgba(0,0,0,0.25)'; g2.fillRect(0, y, w, 4); } }
    else for (let x = 0; x < w;) { const sw2 = 2 + Math.floor(r() * 7); g2.fillStyle = [P[1], P[2], P[3], P[0]][Math.floor(r() * 4)]; g2.fillRect(x, 0, sw2, h); x += sw2; }
  }, 0);
  // cellophane and foil: a slanting sheen across every bag, a softer one on the boxes that are shrink-wrapped
  for (let i = 0; i < 72; i++) {
    const r = SG.label(i), fam = Math.floor(i / 12);
    if (fam !== 4 && i % 3) continue;
    g.save(); g.beginPath(); g.rect(r[0], r[1], r[2], r[3]); g.clip();
    const x0 = r[0] + r[2] * (0.15 + 0.5 * ((i * 37) % 10) / 10), gr = g.createLinearGradient(x0 - 30, r[1], x0 + 30, r[1] + 22);
    const a = fam === 4 ? 0.34 : 0.16;
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.45, `rgba(255,255,255,${a})`); gr.addColorStop(0.55, `rgba(255,255,255,${a * 0.5})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(r[0], r[1], r[2], r[3]);
    if (fam === 4) { g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(r[0], r[1], r[2], 5); g.fillRect(r[0], r[1] + r[3] - 6, r[2], 6); for (let x = r[0]; x < r[0] + r[2]; x += 3) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, r[1], 1, 5); g.fillRect(x, r[1] + r[3] - 6, 1, 6); } }
    g.restore();
  }

  // far pictures, drawn from the same artwork in miniature (three rows each)
  const K = drawGoods(), S = drawSoft();
  const blit = (src: HTMLCanvasElement, r: Rect, x: number, y: number, w: number, h: number) => g.drawImage(src, r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, x, y, w, h);
  const rr = rng(101);
  const far = (i: number, bg: string, fn: (x0: number, y0: number, w: number, h: number) => void) => { const r = SG.far(i); g.fillStyle = bg; g.fillRect(r[0] - 1, r[1] - 1, 256, 256); g.save(); g.beginPath(); g.rect(r[0], r[1], r[2], r[3]); g.clip(); fn(r[0], r[1], r[2], r[3]); g.restore(); };
  far(0, '#1b1b1d', (x0, y0, w, h) => { for (let r = 0; r < 9; r++) { let d = 0, run = 0; for (let c = 0; c < 13; c++) { if (run-- <= 0) { run = 1 + Math.floor(rr() * 3); d = Math.floor(rr() * 24); } blit(K, cardCell(d), x0 + 4 + c * (w / 13.2), y0 + 2 + r * (h / 9.1), w / 15, h / 10.2); } } });
  far(1, '#222224', (x0, y0, w, h) => { for (let r = 0; r < 10; r++) for (let c = 0; c < 7; c++) if (rr() > 0.07) blit(K, magnetCell(Math.floor(rr() * 40)), x0 + 6 + c * (w / 7.2), y0 + 2 + r * (h / 10.1), w / 8.6, h / 11.4); });
  far(2, '#c9c6bc', (x0, y0, w, h) => { for (let r = 0; r < 3; r++) { g.fillStyle = '#8f8b80'; g.fillRect(x0, y0 + (r + 1) * (h / 3) - 4, w, 4); for (let c = 0; c < 9; c++) { if (r === 1) blit(K, snackCell(Math.floor(rr() * 16)), x0 + c * (w / 9), y0 + r * (h / 3) + 6, w / 9.6, h / 3 - 12); else for (let k = 0; k < 1 + Math.floor(rr() * 3); k++) blit(K, [boxCell(Math.floor(rr() * 8))[0], boxCell(0)[1] + 68, 96, 26], x0 + c * (w / 9), y0 + (r + 1) * (h / 3) - 6 - (k + 1) * 20, w / 9.5, 19); } } });
  far(3, '#d8d5cc', (x0, y0, w, h) => { for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) (r ? blit(S, toteCell(Math.floor(rr() * 12)), x0 + 4 + c * (w / 6), y0 + h / 2 + 6, w / 6.6, h / 2 - 12) : blit(S, teeCell(Math.floor(rr() * 12)), x0 + 2 + c * (w / 6), y0 + 4, w / 5.6, h / 2 - 8)); });
  const shelfRow = (x0: number, y: number, w: number, h: number, kinds: number[]) => {
    g.fillStyle = '#d5d3cb'; g.fillRect(x0, y, w, h); g.fillStyle = '#8e8c84'; g.fillRect(x0, y + h - 5, w, 5);
    for (let x = x0 + 2; x < x0 + w - 12;) {
      const kind = kinds[Math.floor(rr() * kinds.length)], n = 1 + Math.floor(rr() * 4);
      const d = kind === 0 ? Math.floor(rr() * 24) : kind === 1 ? 24 + Math.floor(rr() * 24) : kind === 2 ? 48 + Math.floor(rr() * 12) : 60 + Math.floor(rr() * 12), bw = kind === 3 ? 12 : 16 + Math.floor(rr() * 8), bh = Math.min(h - 10, kind === 4 ? h - 12 : 30 + rr() * 30);
      for (let k = 0; k < n && x < x0 + w - bw; k++, x += bw + 1) { if (kind === 4) { g.fillStyle = ['#2a140c', '#a8641e', '#cfe3ea', '#f0912a'][d % 4]; g.fillRect(x + 2, y + h - 5 - bh, bw - 4, bh); const wr = SG.wrap(8 + (d % 8)); g.drawImage(c, wr[0] + 80, wr[1], 90, wr[3], x + 2, y + h - 5 - bh * 0.6, bw - 4, bh * 0.3); g.fillStyle = '#f1f0ea'; g.fillRect(x + bw / 2 - 2, y + h - 5 - bh - 3, 4, 4); } else { const lr = SG.label(d); g.drawImage(c, lr[0], lr[1], lr[2], lr[3], x, y + h - 5 - bh, bw, bh); } }
      x += 2 + rr() * 5;
    }
  };
  far(4, '#d5d3cb', (x0, y0, w, h) => { shelfRow(x0, y0, w, h / 3, [4, 4, 1]); shelfRow(x0, y0 + h / 3, w, h / 3, [0, 1, 2]); shelfRow(x0, y0 + (2 * h) / 3, w, h / 3, [4, 1, 1]); });
  far(5, '#d5d3cb', (x0, y0, w, h) => { shelfRow(x0, y0, w, h / 3, [3, 3, 1]); shelfRow(x0, y0 + h / 3, w, h / 3, [0, 3]); shelfRow(x0, y0 + (2 * h) / 3, w, h / 3, [1, 2, 0]); });
  printFinish(c, 61, 0.3);
  return c;
}

const inR = (r: Rect, x: number, y: number) => x >= r[0] - 8 && x < r[0] + r[2] + 8 && y >= r[1] - 8 && y < r[1] + r[3] + 8;
export function shopSurf(x: number, y: number): Surf {
  if (y < 960) return x < 1536 ? (y < 320 || y >= 800 ? { emboss: 0.12, wrinkle: 0.08, fuzz: 0, rough: 0.42, metal: 0 } : y < 640 ? { emboss: 0.1, wrinkle: 0, fuzz: 0, rough: 0.3, metal: 0 } : { emboss: 0.2, wrinkle: 2.2, fuzz: 0, rough: 0.16, metal: 0.42 }) : { emboss: 0.08, wrinkle: 0.25, fuzz: 0, rough: 0.2, metal: 0 };
  if (y < 1216) return x < 1024 ? { emboss: 0.15, wrinkle: 0.3, fuzz: 0.25, rough: 0.86, metal: 0 } : x < 1536 ? { emboss: 0.2, wrinkle: 0.9, fuzz: 0.5, rough: 0.72, metal: 0 } : { emboss: 0.8, wrinkle: 0, fuzz: 0, rough: 0.38, metal: 0 };
  if (y < 1536) return { emboss: 0.05, wrinkle: 0.1, fuzz: 0, rough: x >= 1760 && y >= 1376 ? 0.25 : 0.45, metal: 0 };
  if (y < 1792) {
    if (inR(SG.marble, x, y)) return { emboss: 0.05, wrinkle: 0, fuzz: 0, rough: 0.16, metal: 0 };
    if (inR(SG.steel, x, y)) return { emboss: 0.3, wrinkle: 0, fuzz: 0, rough: 0.34, metal: 1 };
    if (inR(SG.wood, x, y)) return { emboss: 0.6, wrinkle: 0, fuzz: 0, rough: 0.6, metal: 0 };
    return { emboss: 0.06, wrinkle: 0.05, fuzz: 0, rough: 0.5, metal: 0 };
  }
  if (y < 1860 && x < 1024) {
    const i = Math.floor(x / 64);
    if (i === SW.chrome) return { emboss: 0, wrinkle: 0, fuzz: 0, rough: 0.18, metal: 1 };
    if (i === SW.steel) return { emboss: 0, wrinkle: 0, fuzz: 0, rough: 0.4, metal: 1 };
    if (i >= SW.glassGreen && i <= SW.orange) return { emboss: 0, wrinkle: 0, fuzz: 0, rough: 0.08, metal: 0 };
    if (i === SW.card) return { emboss: 0, wrinkle: 0.2, fuzz: 0.3, rough: 0.85, metal: 0 };
    return { emboss: 0, wrinkle: 0, fuzz: 0.05, rough: 0.36, metal: 0 };
  }
  if (inR(SG.rates, x, y)) return { emboss: 0.02, wrinkle: 0, fuzz: 0, rough: 0.18, metal: 0 };
  if (inR(SG.drawer, x, y)) return { emboss: 0.7, wrinkle: 0, fuzz: 0, rough: 0.5, metal: 0 };
  if (y >= 1954 && x >= 640 && x < 1024) return { emboss: 0.02, wrinkle: 0.5, fuzz: 0.2, rough: 0.8, metal: 0 };
  if (y >= 1924 && x >= 1856) return { emboss: 0.05, wrinkle: 0.3, fuzz: 0.7, rough: 0.85, metal: 0 };
  if (inR(SG.caddy(1), x, y)) return { emboss: 0.2, wrinkle: 0, fuzz: 0, rough: 0.3, metal: 1 };
  if (inR(SG.card, x, y)) return { emboss: 0.1, wrinkle: 0.2, fuzz: 0.3, rough: 0.85, metal: 0 };
  return { emboss: 0.1, wrinkle: 0, fuzz: 0.05, rough: 0.45, metal: 0 };
}

/** half-size copies for the low tier */
export function loCopies(images: BakedImage[]): BakedImage[] {
  return images.map((im) => {
    const c = mk(im.canvas.width / 2);
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
    g.drawImage(im.canvas, 0, 0, c.width, c.height);
    return { file: im.file.replace(/_([ano])\.webp$/, '.lo_$1.webp').replace(/^([a-z]+)\.lo/, '$1.lo'), canvas: c, quality: im.quality };
  });
}

export function bake(): BakedImage[] {
  const images = mapsFrom(drawShopGoods(), 'sgoods', shopSurf, 0.92);
  return [...images, ...loCopies(images)];
}
