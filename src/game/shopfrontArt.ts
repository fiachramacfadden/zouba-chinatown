import * as THREE from 'three';
import { chalkMenu, menuLightbox } from './facadeKit';
import { REAL_SHOPFRONTS, UNIT_LOOKS, type UnitLook } from './shopfrontData';

// Canvas art for the Chinatown shophouse layer: a catalogue of 32 distinct shop units (signboard +
// shopfront), 64 upper-floor bay variants, five-foot-way floor tiles and cut-out goods for the
// walkway. Everything is painted once into a handful of atlases so the whole street is a few draw calls.

export function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const CN_SANS = '"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif';
const CN_SERIF = '"Songti SC","STSong","Noto Serif SC","SimSun",serif';
const CN_KAI = '"Kaiti SC","STKaiti","KaiTi","BiauKai",serif';
const TAMIL = '"Tamil Sangam MN","Noto Sans Tamil","Latha",sans-serif';
const ARABIC = '"Geeza Pro","Noto Naskh Arabic","Arial",serif';
const JP = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
const EN_SERIF = 'Georgia,"Times New Roman",serif';
const EN_SANS = '"Helvetica Neue",Arial,sans-serif';
const EN_COND = '"Avenir Next Condensed","Arial Narrow","Helvetica Neue",sans-serif';
const EN_DIDOT = 'Didot,"Bodoni 72",Georgia,serif';
const EN_ROUND = '"Avenir Next","Trebuchet MS",sans-serif';
const EN_TYPE = '"American Typewriter","Courier New",monospace';

type Front =
  | 'herbs' | 'kopitiam' | 'tailor' | 'counter' | 'souvenir' | 'mart' | 'textiles' | 'restaurant'
  | 'glass' | 'bakery' | 'bakkwa' | 'bar' | 'cafe' | 'tea' | 'hardware' | 'joss' | 'shutter'
  | 'hotel' | 'provision' | 'izakaya' | 'timber' | 'door' | 'wall';

export interface ShopEntry {
  kind: string;
  cn?: string;
  en?: string;
  sub?: string;
  alt?: string; // Tamil / Arabic / Japanese line
  altFont?: string;
  bg: string;
  fg: string;
  cnFont?: string;
  enFont?: string;
  layout: 'cnBig' | 'enBig' | 'cnOnly' | 'enOnly' | 'split' | 'mart' | 'blank' | 'none';
  front: Front;
  shutter?: string;
  lanterns?: boolean;
  goods?: number[]; // goods atlas tiles to stand on the five-foot way
  tables?: boolean;
  awning?: string; // awning stripe colour
  open?: boolean;
  /** front template index (real signboards point at the template whose front they use) */
  tpl?: number;
  /** a real business from OSM / Street View */
  real?: boolean;
  /** coloured band across the signboard (e.g. a white board with a blue stripe) */
  band?: string;
  /** text printed on the fabric awning's valance */
  awningText?: string;
  /** red couplets on a timber front (only where the real place has them) */
  couplets?: boolean;
  /** where the name is mounted: 'inner' | 'awning' | 'blade' | 'facade', '+'-joined (see RealShopfront) */
  signMount?: string;
  /** backlit / neon sign */
  lit?: boolean;
}

// Goods atlas tiles
const G_TSHIRT = 0, G_SOUVENIR = 1, G_SACKS = 2, G_FRUIT = 3, G_FABRIC = 4, G_MENU = 5, G_PLANTS = 6, G_STOOLS = 7, G_SLIPPERS = 8, G_PAPER = 9;

// ---------------------------------------------------------------- front templates
// The first entries are shopfront *templates* (one 512 px tile each in the shopfront and interior atlases):
// they carry no business name. Every real unit gets its own signboard entry appended after them, built from
// OpenStreetMap + Street View (shopfrontData.ts), pointing back at the template whose front it uses.
export const SHOPS: ShopEntry[] = [
  { kind: 'cafe', bg: '#f4efe4', fg: '#3b3a36', enFont: EN_SERIF, layout: 'blank', front: 'cafe', goods: [G_PLANTS], open: true },
  { kind: 'bar', bg: '#151311', fg: '#151311', layout: 'blank', front: 'bar', goods: [G_MENU], open: true },
  { kind: 'restaurant', bg: '#1d1d1b', fg: '#1d1d1b', layout: 'blank', front: 'restaurant', goods: [G_MENU], open: true },
  { kind: 'office', bg: '#ece6da', fg: '#ece6da', layout: 'none', front: 'glass', open: true },
  { kind: 'clinic', bg: '#ffffff', fg: '#00796b', layout: 'blank', front: 'glass', open: true },
  { kind: 'hotel', bg: '#1b1b1b', fg: '#d4af37', layout: 'blank', front: 'hotel', goods: [G_PLANTS], open: true },
  { kind: 'retail', bg: '#f7f7f5', fg: '#222222', layout: 'blank', front: 'glass', open: true },
  { kind: 'souvenir', bg: '#c8102e', fg: '#ffe680', enFont: EN_COND, layout: 'none', front: 'souvenir', goods: [G_TSHIRT, G_SOUVENIR], open: true },
  { kind: 'medical hall', bg: '#141210', fg: '#e8c25a', layout: 'blank', front: 'herbs', open: true },
  { kind: 'closed', bg: '#d9d2c3', fg: '#d9d2c3', layout: 'none', front: 'shutter', shutter: '#5f7fa0' },
  { kind: 'to let', bg: '#ffffff', fg: '#d0021b', enFont: EN_SANS, layout: 'none', front: 'shutter', shutter: '#9a9ea3' },
  { kind: 'eating house', bg: '#fbf3df', fg: '#b3261e', layout: 'blank', front: 'kopitiam', tables: true, open: true },
  { kind: 'bakery', bg: '#151311', fg: '#dcb65c', layout: 'blank', front: 'bakery', open: true },
  { kind: 'convenience', bg: '#ffffff', fg: '#14823c', layout: 'blank', front: 'mart', open: true },
  { kind: 'money changer', bg: '#ffd400', fg: '#c8102e', layout: 'blank', front: 'counter', open: true },
  { kind: 'tailor', bg: '#1d2a4a', fg: '#f1ede4', layout: 'blank', front: 'tailor', open: true },
  { kind: 'provision', bg: '#2a6e2a', fg: '#fff8dc', layout: 'blank', front: 'provision', goods: [G_SACKS, G_FRUIT], open: true },
  { kind: 'tea merchant', bg: '#121110', fg: '#d9b25a', layout: 'blank', front: 'tea', open: true },
  { kind: 'japanese', bg: '#f4efe6', fg: '#1a1a1a', layout: 'blank', front: 'izakaya', open: true },
  { kind: 'bak kwa', bg: '#d71920', fg: '#ffd700', layout: 'blank', front: 'bakkwa', open: true },
  { kind: 'beauty', bg: '#f5ece9', fg: '#5b2a3a', layout: 'blank', front: 'glass', open: true },
  { kind: 'religious goods', bg: '#a01818', fg: '#ffd34d', layout: 'blank', front: 'joss', goods: [G_PAPER], open: true },
  { kind: 'association', bg: '#121110', fg: '#d4af37', layout: 'blank', front: 'timber' },
  { kind: 'jeweller', bg: '#141414', fg: '#d4af37', layout: 'blank', front: 'counter', open: true },
  { kind: 'pharmacy', bg: '#ffffff', fg: '#0067b1', layout: 'blank', front: 'glass', open: true },
  { kind: 'textiles', bg: '#6d1a36', fg: '#f3c969', layout: 'blank', front: 'textiles', goods: [G_FABRIC], open: true },
  { kind: 'hardware', bg: '#1f3f7a', fg: '#ffffff', layout: 'blank', front: 'hardware', goods: [G_STOOLS], open: true },
  { kind: 'eatery', bg: '#ffffff', fg: '#c8102e', layout: 'blank', front: 'restaurant', tables: true, goods: [G_MENU], open: true },
  { kind: 'coworking', bg: '#222222', fg: '#ffffff', layout: 'none', front: 'glass', open: true },
  // more closed units, so a street of fillers isn't one colour of roller shutter
  { kind: 'closed', bg: '#d9d2c3', fg: '#d9d2c3', layout: 'none', front: 'shutter', shutter: '#a3a7ab' },
  { kind: 'closed', bg: '#d9d2c3', fg: '#d9d2c3', layout: 'none', front: 'shutter', shutter: '#4f6a58' },
  { kind: 'closed', bg: '#d9d2c3', fg: '#d9d2c3', layout: 'none', front: 'shutter', shutter: '#e4e2da' }, // pale: hoarding / white doors
];
/** number of front templates (tiles in the shopfront / interior atlases); real signboards follow */
export const TEMPLATE_COUNT = SHOPS.length;
const TPL = (k: string) => Math.max(0, SHOPS.findIndex((s) => s.kind === k));

const FONT_BY_STYLE: Record<string, string> = {
  serif: EN_SERIF, sans: EN_SANS, cond: EN_COND, didot: EN_DIDOT, round: EN_ROUND, type: EN_TYPE,
  script: '"Snell Roundhand","Brush Script MT","Savoye LET",cursive', mono: EN_TYPE,
};
const CN_BY_STYLE: Record<string, string> = { kai: CN_KAI, serif: CN_SERIF, sans: CN_SANS };

/** template used for each kind of real business */
const TPL_FOR_KIND: Record<string, string> = {
  cafe: 'cafe', bar: 'bar', pub: 'bar', restaurant: 'restaurant', eatery: 'eatery', office: 'office', coworking: 'coworking',
  clinic: 'clinic', dentist: 'clinic', hotel: 'hotel', hostel: 'hotel', retail: 'retail', souvenir: 'souvenir',
  'medical hall': 'medical hall', tcm: 'medical hall', closed: 'closed', 'to let': 'to let', 'eating house': 'eating house',
  kopitiam: 'eating house', bakery: 'bakery', convenience: 'convenience', 'money changer': 'money changer', tailor: 'tailor',
  provision: 'provision', tea: 'tea merchant', 'tea merchant': 'tea merchant', japanese: 'japanese', 'bak kwa': 'bak kwa',
  beauty: 'beauty', spa: 'beauty', massage: 'beauty', salon: 'beauty', 'religious goods': 'religious goods', association: 'association',
  jeweller: 'jeweller', pharmacy: 'pharmacy', textiles: 'textiles', hardware: 'hardware', gallery: 'retail', fitness: 'retail',
};

const realStart = SHOPS.length;
for (const r of REAL_SHOPFRONTS) {
  const tplKind = TPL_FOR_KIND[r.kind] || 'retail';
  const tpl = SHOPS[TPL(tplKind)];
  const hasCn = !!r.cn, hasEn = !!r.en;
  SHOPS.push({
    kind: r.kind,
    cn: r.cn,
    en: r.en,
    sub: r.sub,
    bg: r.bg,
    fg: r.fg,
    enFont: FONT_BY_STYLE[r.font || 'sans'] || EN_SANS,
    cnFont: CN_BY_STYLE[r.cnFont || 'sans'] || CN_SANS,
    layout: r.layout || (hasCn && hasEn ? 'split' : hasCn ? 'cnBig' : hasEn ? 'enOnly' : 'blank'),
    front: r.front ?? tpl.front,
    goods: tpl.goods,
    tables: r.tables ?? tpl.tables,
    open: tpl.open,
    shutter: tpl.shutter,
    awning: r.awning,
    band: r.band,
    awningText: r.awningText,
    signMount: r.signMount,
    lit: r.lit,
    tpl: TPL(tplKind),
    real: true,
  });
}

// Invented signboards for the Smith St food street's unsurveyed units (accuracy audit #12, round 2): the
// 2026-02-17 Commons photos show lit fascia boards, red lanterns and vertical name boards on every front,
// so a filler there is a named restaurant of the right type, never a blank fascia. The names are made
// up (no real brand); the types follow the street (Cantonese and zi char restaurants, roast meats,
// noodles, claypot, dim sum, bak kut teh, desserts, a tea house).
const SMITH_FNB: { kind: string; cn: string; en: string; bg: string; fg: string; cnFont?: string; font?: string; lit?: boolean; awning?: string }[] = [
  { kind: 'restaurant', cn: '福满楼', en: 'FOOK MOON LAU RESTAURANT', bg: '#7a1712', fg: '#f3cf6a', cnFont: 'kai', font: 'serif', lit: true },
  { kind: 'eatery', cn: '金记砂煲', en: 'KUM KEE CLAYPOT', bg: '#f6f1e4', fg: '#b3201b', lit: true },
  { kind: 'eatery', cn: '双喜鸡饭', en: 'SOONG HEI CHICKEN RICE', bg: '#ffffff', fg: '#c8102e', lit: true },
  { kind: 'eatery', cn: '顺发面家', en: 'SOON FATT NOODLE HOUSE', bg: '#f2c230', fg: '#7a1712', lit: true },
  { kind: 'restaurant', cn: '宝华点心', en: 'PO WAH DIM SUM', bg: '#1b1b1b', fg: '#e0b34c', cnFont: 'kai', font: 'serif', lit: true },
  { kind: 'eatery', cn: '鸿运烧腊', en: 'HUNG WAN ROAST MEAT', bg: '#b3201b', fg: '#ffffff', lit: true },
  { kind: 'eating house', cn: '老街肉骨茶', en: 'OLD STREET BAK KUT TEH', bg: '#2d2a26', fg: '#f1e3c2', cnFont: 'kai', lit: true },
  { kind: 'eatery', cn: '新月糖水', en: 'SUN YUET DESSERTS', bg: '#fbe9ee', fg: '#9c2747', lit: true },
  { kind: 'restaurant', cn: '海港小厨', en: 'HOI KONG ZI CHAR', bg: '#123e6b', fg: '#ffffff', lit: true },
  { kind: 'eatery', cn: '来来火锅', en: 'LOI LOI STEAMBOAT', bg: '#d71920', fg: '#ffe680', lit: true },
  { kind: 'restaurant', cn: '粤味轩', en: 'YUET MEI HIN CANTONESE', bg: '#241b12', fg: '#d9b25a', cnFont: 'kai', font: 'serif', lit: true },
  { kind: 'eatery', cn: '亚坤沙爹', en: 'AH KUN SATAY', bg: '#f4efe4', fg: '#2a6e2a', lit: true },
  { kind: 'cafe', cn: '南洋茶室', en: 'NANYANG TEA ROOM', bg: '#e9e1cf', fg: '#3b3a36', font: 'serif', lit: false },
  { kind: 'association', cn: '新声曲艺社', en: '', bg: '#121110', fg: '#d4af37', cnFont: 'kai' },
];
const smithStart = SHOPS.length;
for (const r of SMITH_FNB) {
  const tplKind = TPL_FOR_KIND[r.kind] || 'eatery';
  const tpl = SHOPS[TPL(tplKind)];
  SHOPS.push({
    kind: r.kind,
    cn: r.cn,
    en: r.en || undefined,
    bg: r.bg,
    fg: r.fg,
    enFont: FONT_BY_STYLE[r.font || 'sans'] || EN_SANS,
    cnFont: CN_BY_STYLE[r.cnFont || 'sans'] || CN_SANS,
    layout: r.en ? 'split' : 'cnBig',
    front: tpl.front,
    goods: tpl.goods,
    // no tables out front: they went with the food street (closed 2021-10-22); the 2026-02-17
    // photos show the street and five-foot ways clear under the canopy
    tables: false,
    open: tpl.open,
    lit: r.lit,
    signMount: 'facade',
    tpl: TPL(tplKind),
  });
}
const smithUsed = new Set<number>();

// ---------------------------------------------------------------- unit assignment

/** Real frontage records keyed by unit midpoint; matched to the nearest generated unit at build time. */
const usedReal = new Set<number>();
/** Units seen during the last build (debug / data tooling: window.__shopUnits). */
export const UNIT_LOG: { x: number; z: number; nx: number; nz: number; road: string; shop: number; rec: number; w?: number; ura?: number; L?: number; k?: number; b?: number }[] = [];
if (typeof window !== 'undefined') (window as unknown as { __shopUnits: typeof UNIT_LOG }).__shopUnits = UNIT_LOG;

/**
 * Fillers by street for units with no surveyed business. No invented signs: a filler is an unnamed
 * front of the right type. The trading streets get the mix seen in dated photos (accuracy audit #12):
 * the Smith St food street is restaurants, eateries and cafes with a tea house or society among them (2026 photos); Trengganu St zi char eateries and souvenir shops; Pagoda St
 * souvenirs with a few eateries, money changers and medical halls; Temple St dessert shops, restaurants,
 * budget hotels and medical halls; Sago St bakeries and pastry shops, restaurants, hotels and dried
 * goods. Vacant fronts there are rare, so no shuttered fillers.
 */
function fillerFor(road: string, x: number): [string, number][] {
  if (/Telok Ayer|Amoy|Club Street|Ann Siang|Boon Tat|Cross Street|McCallum|Gemmill|Stanley|China Street|Pekin/.test(road))
    return [['office', 4], ['closed', 2.5]];
  // Chinatown Food Street: the pedestrian stretch of Smith St (South Bridge Rd to Chinatown Complex)
  if (/Smith/.test(road) && x < 106) return [['eatery', 5], ['restaurant', 3], ['eating house', 1], ['cafe', 0.7], ['association', 0.5]];
  if (/Smith/.test(road)) return [['eatery', 2], ['provision', 1], ['retail', 1], ['medical hall', 0.5]];
  if (/Trengganu/.test(road)) return [['souvenir', 3], ['eatery', 2.5], ['restaurant', 1], ['money changer', 0.4]];
  if (/Pagoda/.test(road)) return [['souvenir', 4], ['eatery', 1.2], ['money changer', 0.5], ['medical hall', 0.4]];
  if (/Temple Street/.test(road)) return [['restaurant', 1.5], ['eatery', 1.5], ['souvenir', 1.5], ['hotel', 0.8], ['medical hall', 0.6], ['provision', 0.4]];
  if (/Sago Street/.test(road)) return [['bakery', 2], ['eatery', 2], ['restaurant', 1.5], ['hotel', 1], ['provision', 1], ['souvenir', 1], ['medical hall', 0.5]];
  if (/Keong Saik|Neil|Tanjong Pagar|Duxton|Craig|Jiak Chuan|Teck Lim|Kreta Ayer/.test(road)) return [['closed', 2], ['office', 3.5]];
  return [['closed', 3.5], ['office', 3]];
}
/** The streets above where a shuttered survey record is replaced by the street's own mix. */
const TRADING = /Smith|Trengganu|Pagoda|Temple Street|Sago Street/;

/** Licensed food shops (NEA eating-establishment licences placed on OSM buildings; set before the build). */
let FOOD_PTS: [number, number][] = [];
export function setFoodLicencePoints(pts: [number, number][]) {
  FOOD_PTS = pts;
}
/** A food-shop licence on the building behind this unit's frontage. */
function licensedFood(x: number, z: number, nx: number, nz: number, halfW: number): boolean {
  if (halfW <= 0) return false;
  for (const [px, pz] of FOOD_PTS) {
    const dx = px - x, dz = pz - z;
    const out = dx * nx + dz * nz; // < 0 = behind the frontage
    if (out > 1.5 || out < -24) continue;
    if (Math.abs(dx * nz - dz * nx) <= halfW + 0.3) return true;
  }
  return false;
}

/**
 * Which business occupies the shophouse unit whose frontage midpoint is (x, z) with outward normal (nx, nz).
 * Returns `shop` (SHOPS index of its signboard, also what SHOP_SIGNS / the sign challenges read) and `tpl`
 * (the front template drawn in the shopfront / interior atlases).
 */
export function getShopForUnit(x: number, z: number, nx: number, nz: number, road: string, seed: number, halfW = 0): { shop: number; tpl: number } {
  let best = -1, bestD = 3.2;
  // a record whose surveyed position lies on this unit's frontage (between its party walls) belongs to it
  if (halfW > 0) {
    let ba = Infinity;
    for (let i = 0; i < REAL_SHOPFRONTS.length; i++) {
      if (usedReal.has(i)) continue;
      const r = REAL_SHOPFRONTS[i];
      if (r.nx * nx + r.nz * nz < 0.9) continue;
      const dx = r.x - x, dz = r.z - z;
      const along = Math.abs(dx * nz - dz * nx), perp = Math.abs(dx * nx + dz * nz);
      if (along <= halfW + 0.05 && perp < 1.2 && along < ba) { ba = along; best = i; }
    }
  }
  if (best < 0 && halfW <= 0)
    for (let i = 0; i < REAL_SHOPFRONTS.length; i++) {
      if (usedReal.has(i)) continue;
      const r = REAL_SHOPFRONTS[i];
      if (r.nx * nx + r.nz * nz < 0.7) continue;
      const d = Math.hypot(r.x - x, r.z - z);
      if (d < bestD) { bestD = d; best = i; }
    }
  // on the trading streets a shuttered survey record takes the street's mix instead
  if (best >= 0 && REAL_SHOPFRONTS[best].kind === 'closed' && TRADING.test(road)) {
    usedReal.add(best);
    best = -1;
  }
  let shop: number;
  if (best >= 0) {
    usedReal.add(best);
    shop = realStart + best;
  } else {
    // a unit whose building holds a food-shop licence is an eatery, whatever the street
    const mix: [string, number][] = licensedFood(x, z, nx, nz, halfW) && !/Telok Ayer|Amoy|Club Street|Ann Siang/.test(road) ? [['eatery', 2], ['restaurant', 1.5], ['eating house', 1]] : fillerFor(road, x);
    const tot = mix.reduce((a, m) => a + m[1], 0);
    let u = hash(seed * 13.7 + 0.31) * tot;
    let k = mix[0][0];
    for (const [kk, w] of mix) { if ((u -= w) <= 0) { k = kk; break; } }
    shop = TPL(k);
    // the food street: a named front of that type (invented names, see SMITH_FNB)
    if (/Smith/.test(road) && x < 106) {
      const cands = SMITH_FNB.map((e, i) => (e.kind === k && !smithUsed.has(i) ? i : -1)).filter((i) => i >= 0);
      const pool = cands.length ? cands : SMITH_FNB.map((e, i) => (e.kind === k ? i : -1)).filter((i) => i >= 0);
      if (pool.length) {
        const pick = pool[Math.floor(hash(seed * 5.1 + 0.9) * pool.length) % pool.length];
        smithUsed.add(pick);
        shop = smithStart + pick;
      }
    }
    if (k === 'closed') {
      const cl = SHOPS.map((s, i) => (s.kind === 'closed' && i < TEMPLATE_COUNT ? i : -1)).filter((i) => i >= 0);
      shop = cl[Math.floor(hash(seed * 3.3 + 0.7) * cl.length) % cl.length];
    }
  }
  UNIT_LOG.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, nx: Math.round(nx * 1000) / 1000, nz: Math.round(nz * 1000) / 1000, road, shop, rec: best });
  let tpl = SHOPS[shop].tpl ?? shop;
  if (SHOPS[tpl].kind === 'closed') {
    // a real closed front: the closed template whose shutter is nearest the surveyed colour (else vary by position)
    const look = getUnitLook(x, z, nx, nz, halfW);
    const cl = SHOPS.map((s, i) => (s.kind === 'closed' && i < TEMPLATE_COUNT ? i : -1)).filter((i) => i >= 0);
    if (look?.shutter && best >= 0) {
      const want = new THREE.Color(look.shutter);
      let bd = Infinity;
      for (const i of cl) {
        const c = new THREE.Color(SHOPS[i].shutter || '#888');
        const d = (c.r - want.r) ** 2 + (c.g - want.g) ** 2 + (c.b - want.b) ** 2;
        if (d < bd) { bd = d; tpl = i; }
      }
    } else if (best >= 0) tpl = cl[Math.floor(hash(x * 0.37 + z * 1.13) * cl.length) % cl.length];
  }
  return { shop, tpl };
}

/** reset per-build state (the layer can be rebuilt) */
export function resetShopAssignment() {
  usedReal.clear();
  smithUsed.clear();
  AWNINGS.length = 0;
  UNIT_LOG.length = 0;
}

/** signboard atlas grid: 4 columns of 512 x 64 px tiles */
export const SIGN_COLS = 4;
export const signRows = () => Math.max(16, Math.ceil(SHOPS.length / SIGN_COLS / 16) * 16);

function cv(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}

function shade(hex: string, f: number) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return `#${c.getHexString()}`;
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, font: string, weight = 'bold') {
  let s = size;
  ctx.font = `${weight} ${s}px ${font}`;
  while (s > 8 && ctx.measureText(text).width > maxW) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${font}`;
  }
  return s;
}

function grime(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, amt = 1) {
  for (let i = 0; i < 160 * amt; i++) {
    ctx.fillStyle = `rgba(40,30,20,${0.02 + hash(seed + i * 7.7) * 0.05})`;
    ctx.fillRect(x + hash(seed + i) * w, y + hash(seed + i * 3.1) * h, 1 + hash(i) * 3, 1 + hash(i * 2) * 3);
  }
  for (let i = 0; i < 10 * amt; i++) {
    const sx = x + hash(seed * 2 + i) * w;
    const len = 10 + hash(seed + i * 5) * h * 0.5;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, 'rgba(50,40,30,0.10)');
    g.addColorStop(1, 'rgba(50,40,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, y, 1.5 + hash(i) * 2.5, len);
  }
}

// ------------------------------------------------------------------ signboards (1024 x 128)

function paintSign(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, e: ShopEntry, seed: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, W, H);
  ctx.clip();
  // board
  ctx.fillStyle = e.bg;
  ctx.fillRect(x, y, W, H);
  const lum = new THREE.Color(e.bg).getHSL({ h: 0, s: 0, l: 0 }).l;
  // subtle lightbox gradient / weathering
  const g = ctx.createLinearGradient(0, y, 0, y + H);
  g.addColorStop(0, 'rgba(255,255,255,0.10)');
  g.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, W, H);
  if (e.band) {
    ctx.fillStyle = e.band;
    ctx.fillRect(x, y + H * 0.7, W, H * 0.3);
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const cx = x + W / 2, cy = e.band ? y + H * 0.36 : y + H / 2;
  const emboss = (text: string, tx: number, ty: number) => {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillText(text, tx + 2, ty + 2);
    ctx.fillStyle = e.fg;
    ctx.fillText(text, tx, ty);
  };
  if (e.layout === 'mart') {
    // generic convenience store: white lightbox, green/orange/red stripes, no real logo
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, W, H);
    const stripes = ['#f28c28', '#14823c', '#d9262c'];
    stripes.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y + H - 34 + i * 11, W, 9);
    });
    ctx.fillStyle = '#14823c';
    fit(ctx, '24hr', 200, 74, EN_ROUND, '900');
    ctx.fillText('24hr', x + 170, cy - 14);
    ctx.fillStyle = '#f28c28';
    fit(ctx, 'MART', 300, 70, EN_ROUND, '900');
    ctx.fillText('MART', x + 420, cy - 14);
    ctx.fillStyle = '#333';
    fit(ctx, 'DRINKS · SNACKS · TOP-UP · ATM', 380, 26, EN_SANS, '600');
    ctx.fillText('DRINKS · SNACKS · TOP-UP · ATM', x + 780, cy - 14);
  } else if (e.layout === 'none') {
    // plain painted fascia, no board text (offices, residences)
  } else if (e.layout === 'blank') {
    // faded fascia where an old sign was removed: ghost rectangle + screw holes
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fillRect(x + 90, y + 18, W - 180, H - 36);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    for (const px of [x + 94, x + W - 98]) for (const py of [y + 22, y + H - 26]) ctx.fillRect(px, py, 4, 4);
  } else if (e.layout === 'cnOnly') {
    // carved/painted Chinese characters, wide spacing (only the characters on the real board)
    const chars = Array.from(e.cn || '');
    const step = Math.min(150, (W - 80) / chars.length);
    ctx.font = `bold ${Math.min(96, step * 0.92)}px ${e.cnFont || CN_KAI}`;
    chars.forEach((ch, i) => emboss(ch, cx + (i - (chars.length - 1) / 2) * step, cy + 4));
  } else if (e.layout === 'cnBig') {
    const cnS = fit(ctx, e.cn || '', W * 0.6, 84, e.cnFont || CN_SANS);
    ctx.textAlign = 'left';
    const cnW = ctx.measureText(e.cn || '').width;
    emboss(e.cn || '', x + 40, cy + 2);
    void cnS;
    ctx.textAlign = 'left';
    const rx = x + 70 + cnW;
    const remain = W - (rx - x) - 30;
    if (e.en) {
      fit(ctx, e.en, remain, 34, e.enFont || EN_SANS);
      emboss(e.en, rx, e.sub ? cy - 16 : cy);
    }
    if (e.sub) {
      fit(ctx, e.sub, remain, 22, EN_SANS, '600');
      ctx.fillStyle = e.fg;
      ctx.fillText(e.sub, rx, cy + 26);
    }
  } else if (e.layout === 'split') {
    // Chinese name centred big, English on a band underneath
    fit(ctx, e.cn || '', W * 0.7, 66, e.cnFont || CN_SANS);
    emboss(e.cn || '', cx, y + 42);
    ctx.fillStyle = e.fg;
    ctx.fillRect(x + 20, y + 80, W - 40, 2);
    fit(ctx, `${e.en || ''}${e.sub ? '   ·   ' + e.sub : ''}`, W - 60, 28, e.enFont || EN_SANS);
    ctx.fillText(`${e.en || ''}${e.sub ? '   ·   ' + e.sub : ''}`, cx, y + 104);
  } else {
    // enBig / enOnly : English name dominant, optional second script on the left
    let left = x + 30;
    if (e.alt || e.cn) {
      const t = e.alt || e.cn || '';
      fit(ctx, t, 300, 50, e.altFont || CN_SANS);
      ctx.textAlign = 'left';
      emboss(t, left, cy);
      left += ctx.measureText(t).width + 40;
      ctx.fillStyle = e.fg;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(left - 22, y + 20, 2, H - 40);
      ctx.globalAlpha = 1;
    }
    // leave room on the right for the halal badge / pharmacy cross
    const badge = e.kind === 'muslim restaurant' || e.kind === 'pharmacy' ? 120 : 0;
    const remain = x + W - 30 - left - badge;
    ctx.textAlign = 'center';
    const mid = left + remain / 2;
    const en = e.en || '';
    const one = fit(ctx, en, remain, e.sub ? 60 : 74, e.enFont || EN_SANS);
    const sp = [...en.matchAll(/ /g)].map((m) => m.index!);
    if (one < 46 && !e.sub && sp.length) {
      // a long name on a long board breaks onto two lines (as painted signs do) rather than shrinking
      const cut = sp.reduce((a, b) => (Math.abs(b - en.length / 2) < Math.abs(a - en.length / 2) ? b : a));
      const l1 = en.slice(0, cut), l2 = en.slice(cut + 1);
      const s2 = Math.min(fit(ctx, l1, remain, 48, e.enFont || EN_SANS), fit(ctx, l2, remain, 48, e.enFont || EN_SANS));
      ctx.font = `bold ${s2}px ${e.enFont || EN_SANS}`;
      emboss(l1, mid, cy - s2 * 0.5);
      emboss(l2, mid, cy + s2 * 0.5);
    } else emboss(en, mid, e.sub ? cy - 14 : cy);
    if (e.sub) {
      fit(ctx, e.sub, remain, 24, EN_SANS, '600');
      ctx.fillStyle = e.fg;
      ctx.fillText(e.sub, mid, cy + 36);
    }
    if (e.kind === 'muslim restaurant') {
      // round green-on-white halal badge
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + W - 60, cy, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f6b3a';
      ctx.font = `bold 15px ${EN_SANS}`;
      ctx.fillText('HALAL', x + W - 60, cy);
    }
    if (e.kind === 'pharmacy') {
      ctx.fillStyle = '#1aa34a';
      ctx.fillRect(x + W - 92, cy - 34, 22, 68);
      ctx.fillRect(x + W - 115, cy - 11, 68, 22);
    }
  }
  // frame + bolts; older boards get rust streaks
  ctx.strokeStyle = lum > 0.6 ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 4;
  ctx.strokeRect(x + 3, y + 3, W - 6, H - 6);
  if (hash(seed) < 0.5) grime(ctx, x, y, W, H, seed * 13, 0.6);
  ctx.restore();
}

// ------------------------------------------------------------------ shopfronts (512 x 512 = unit width x 4.0 m)

function plank(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x + w - 2, y, 2, h);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, 2, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 5, y + 8, w - 10, h * 0.4);
  ctx.strokeRect(x + 5, y + h * 0.5, w - 10, h * 0.42);
}

function items(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, kind: string, seed: number) {
  const rows = Math.max(2, Math.floor(h / 46));
  const rh = h / rows;
  const pal: Record<string, string[]> = {
    jars: ['#8a5a2b', '#a8743e', '#6b4423', '#c89b5c', '#5a3b1e'],
    boxes: ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#e9ecef', '#457b9d', '#9d4edd'],
    souvenir: ['#e63946', '#ffb703', '#219ebc', '#ffffff', '#fb8500', '#8ecae6', '#06d6a0'],
    cloth: ['#c1121f', '#ffb703', '#7209b7', '#2a9d8f', '#f72585', '#4361ee', '#ff6d00', '#2b9348'],
    tins: ['#8b0000', '#b8860b', '#2f4f4f', '#556b2f', '#800000', '#d4a017'],
    bottles: ['#3a5a40', '#a3b18a', '#dad7cd', '#6c757d', '#bc4749', '#f2e8cf'],
    gold: ['#d4af37', '#f5d76e', '#b8860b', '#fff1a8'],
    hardware: ['#adb5bd', '#e63946', '#1d3557', '#fca311', '#2a9d8f', '#6c757d'],
    sacks: ['#d4b483', '#c19a6b', '#e9d8a6', '#bb9457', '#7f5539'],
  };
  const P = pal[kind] || pal.boxes;
  for (let r = 0; r < rows; r++) {
    const sy = y + r * rh;
    // shelf board
    ctx.fillStyle = kind === 'jars' || kind === 'tins' ? '#4a2f1b' : '#cfd3d6';
    ctx.fillRect(x, sy + rh - 5, w, 5);
    let px = x + 3;
    let k = 0;
    while (px < x + w - 8) {
      const iw = kind === 'cloth' ? 10 + hash(seed + k * 1.3 + r) * 6 : 12 + hash(seed + k * 2.3 + r * 7) * 16;
      const ih = (kind === 'cloth' ? 0.9 : 0.45 + hash(seed + k + r * 3) * 0.45) * (rh - 8);
      const col = P[Math.floor(hash(seed * 3 + k * 7 + r * 11) * P.length)];
      ctx.fillStyle = col;
      if (kind === 'jars' || kind === 'bottles') {
        ctx.fillRect(px, sy + rh - 5 - ih, iw, ih);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(px + 2, sy + rh - 5 - ih + 3, 3, ih - 6);
        ctx.fillStyle = '#c62828';
        ctx.fillRect(px, sy + rh - 5 - ih - 4, iw, 4);
      } else if (kind === 'sacks') {
        ctx.beginPath();
        ctx.ellipse(px + iw / 2, sy + rh - 5 - ih / 2, iw / 2 + 3, ih / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(px, sy + rh - 5 - ih, iw, ih);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(px + iw - 2, sy + rh - 5 - ih, 2, ih);
      }
      px += iw + 2 + (kind === 'cloth' ? 0 : hash(k + seed) * 3);
      k++;
    }
  }
}

function interior(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, wall: string, warm: boolean) {
  ctx.fillStyle = wall;
  ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, warm ? 'rgba(255,220,160,0.25)' : 'rgba(230,245,255,0.3)');
  g.addColorStop(0.6, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // ceiling fluorescent tubes
  ctx.fillStyle = warm ? '#fff2cc' : '#f4fbff';
  for (let i = 0; i < 2; i++) ctx.fillRect(x + w * (0.2 + i * 0.4), y + 6, w * 0.22, 5);
  // floor
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x, y + h - 26, w, 26);
}

function glassOver(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frame: string) {
  ctx.fillStyle = 'rgba(170,200,215,0.18)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 14;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + w * (0.1 + i * 0.33), y + h);
    ctx.lineTo(x + w * (0.3 + i * 0.33), y);
    ctx.stroke();
  }
  ctx.fillStyle = frame;
  ctx.fillRect(x, y, w, 7);
  ctx.fillRect(x, y + h - 7, w, 7);
  for (const fx of [0, 0.33, 0.5, 0.67, 1]) ctx.fillRect(x + fx * (w - 6), y, 6, h);
  // door push bar
  ctx.fillRect(x + w * 0.44, y + h * 0.55, w * 0.04, 5);
}

function shutter(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, seed: number) {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
  for (let yy = y + 4; yy < y + h; yy += 9) {
    ctx.fillStyle = shade(col, 0.72);
    ctx.fillRect(x, yy, w, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, yy + 2, w, 1);
  }
  ctx.fillStyle = shade(col, 0.55);
  ctx.fillRect(x, y, w, 16); // shutter box
  ctx.fillRect(x, y + h - 10, w, 10); // bottom rail
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(x + w / 2 - 14, y + h - 22, 28, 6); // handle
  // a few notices / stickers
  if (hash(seed) < 0.7) {
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(x + w * 0.62, y + h * 0.45, 46, 58);
    // a printed notice: closing days / to let
    const nt = [['CLOSED', 'MON', '休息'], ['TO LET', '9123 4567', '招租'], ['SALE', 'ON NOW', '大减价'], ['NOTICE', 'BACK 2PM', '通告']][Math.floor(hash(seed * 3.7) * 4)];
    ctx.fillStyle = '#b3141b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 14px "PingFang SC","Hiragino Sans GB","Noto Sans SC",sans-serif';
    ctx.fillText(nt[2], x + w * 0.62 + 23, y + h * 0.45 + 14);
    ctx.fillStyle = '#222';
    ctx.font = 'bold 9px "Helvetica Neue",Arial,sans-serif';
    ctx.fillText(nt[0], x + w * 0.62 + 23, y + h * 0.45 + 32, 42);
    ctx.font = '7px "Helvetica Neue",Arial,sans-serif';
    ctx.fillText(nt[1], x + w * 0.62 + 23, y + h * 0.45 + 46, 42);
  }
  grime(ctx, x, y, w, h, seed * 7, 1.6);
  // dirt at the base
  const g = ctx.createLinearGradient(0, y + h - 60, 0, y + h);
  g.addColorStop(0, 'rgba(40,30,20,0)');
  g.addColorStop(1, 'rgba(40,30,20,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y + h - 60, w, 60);
}

function person(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, shirt: string) {
  ctx.fillStyle = '#2a2a2a';
  ctx.beginPath();
  ctx.arc(x, y - 52 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8a47f';
  ctx.beginPath();
  ctx.arc(x, y - 48 * s, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shirt;
  ctx.fillRect(x - 12 * s, y - 40 * s, 24 * s, 34 * s);
}

function paintShopfront(ctx: CanvasRenderingContext2D, X: number, Y: number, e: ShopEntry, seed: number) {
  const W = 512, H = 512;
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, W, H);
  ctx.clip();
  // wall surround (plaster, slightly darker inside the walkway)
  const wallCol = ['#e9e1d0', '#dcd4c2', '#efe6d6', '#d7d9d3', '#e6dccb'][Math.floor(hash(seed) * 5)];
  ctx.fillStyle = wallCol;
  ctx.fillRect(X, Y, W, H);
  // transom zone 0..90: timber fanlight / vent blocks / secondary lightbox
  const tr = Math.floor(hash(seed * 1.7) * 3);
  if (tr === 0) {
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(X + 30, Y + 18, W - 60, 60);
    ctx.strokeStyle = '#c9a66b';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.moveTo(X + 30 + i * ((W - 60) / 14), Y + 18);
      ctx.lineTo(X + 30 + (i + 1) * ((W - 60) / 14), Y + 78);
      ctx.moveTo(X + 30 + (i + 1) * ((W - 60) / 14), Y + 18);
      ctx.lineTo(X + 30 + i * ((W - 60) / 14), Y + 78);
      ctx.stroke();
    }
  } else if (tr === 1) {
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = '#cfc7b6';
      ctx.fillRect(X + 40 + i * 44, Y + 24, 38, 50);
      ctx.fillStyle = '#6f6a60';
      ctx.beginPath();
      ctx.arc(X + 59 + i * 44, Y + 49, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (e.cn || e.en) {
    ctx.fillStyle = e.bg;
    ctx.fillRect(X + 120, Y + 22, W - 240, 52);
    ctx.fillStyle = e.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const t = e.cn || e.alt || e.en || '';
    fit(ctx, t, W - 280, 34, e.cn ? CN_SANS : e.altFont || EN_SANS);
    ctx.fillText(t, X + W / 2, Y + 48);
  }
  // main opening
  const ox = X + 26, oy = Y + 92, ow = W - 52, oh = H - 92;
  const warm = !['mart', 'glass', 'hardware'].includes(e.front);
  const interiorWall: Record<string, string> = {
    herbs: '#6b4a2f', kopitiam: '#d9cfb8', tailor: '#e4dccf', counter: '#c8c3b8', souvenir: '#f0e6d0', mart: '#f4f6f6',
    textiles: '#7a2b2b', restaurant: '#b5402a', glass: '#eef2f4', bakery: '#f1dfbd', bakkwa: '#a52a1e', bar: '#2a1b12',
    cafe: '#e9e2d4', tea: '#5a3b22', hardware: '#bfc5c9', joss: '#a8321f', hotel: '#3a2f27', provision: '#cdbf9f', izakaya: '#3b2a1e',
  };
  if (e.front === 'shutter') {
    shutter(ctx, ox, oy, ow, oh, e.shutter || '#8d9096', seed);
  } else if (e.front === 'timber') {
    for (let i = 0; i < 6; i++) plank(ctx, ox + (i * ow) / 6, oy, ow / 6, oh, i % 2 ? '#6e3b1f' : '#7a4424');
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(ox + ow / 2 - 3, oy + oh * 0.5, 6, 18);
    // red couplets only where the real place has them
    if (e.couplets) {
    ctx.fillStyle = '#c1121f';
    ctx.fillRect(ox + 8, oy + 20, 22, oh - 60);
    ctx.fillRect(ox + ow - 30, oy + 20, 22, oh - 60);
    ctx.fillStyle = '#ffd34d';
    ctx.font = `bold 18px ${CN_KAI}`;
    ctx.textAlign = 'center';
    const cL = '春满乾坤福满门', cR = '天增岁月人增寿';
    for (let i = 0; i < 7; i++) {
      ctx.fillText(cL[i], ox + 19, oy + 40 + i * 24);
      ctx.fillText(cR[i], ox + ow - 19, oy + 40 + i * 24);
    }
    }
  } else {
    interior(ctx, ox, oy, ow, oh, interiorWall[e.front] || '#d8d0c0', warm);
    const ix = ox + 14, iw = ow - 28;
    switch (e.front) {
      case 'herbs':
        items(ctx, ix, oy + 24, iw, oh * 0.55, 'jars', seed);
        ctx.fillStyle = '#3b2412';
        ctx.fillRect(ix + 30, oy + oh - 120, iw - 60, 94);
        ctx.fillStyle = 'rgba(220,240,255,0.35)';
        ctx.fillRect(ix + 36, oy + oh - 116, iw - 72, 36);
        person(ctx, ix + iw * 0.6, oy + oh - 118, 1.1, '#f1f1f1');
        break;
      case 'kopitiam': {
        // drinks stall at the back, tables, wall menu
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ix + 20, oy + 24, iw - 40, 54);
        ctx.fillStyle = '#c1121f';
        ctx.font = `bold 20px ${CN_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText('咖啡 KOPI 1.60   茶 TEH 1.70   美禄 MILO 2.20', ix + iw / 2, oy + 52);
        ctx.fillStyle = '#9aa4ad';
        ctx.fillRect(ix + iw * 0.55, oy + oh - 150, iw * 0.42, 110);
        person(ctx, ix + iw * 0.75, oy + oh - 150, 1.1, '#ffffff');
        for (let t = 0; t < 3; t++) {
          const tx = ix + 50 + t * 110;
          ctx.fillStyle = '#e8e8e8';
          ctx.fillRect(tx - 34, oy + oh - 92, 68, 8);
          ctx.fillStyle = '#555';
          ctx.fillRect(tx - 3, oy + oh - 84, 6, 56);
          for (const s of [-1, 1]) {
            ctx.fillStyle = ['#d62828', '#1d4ed8', '#16a34a'][(t + (s > 0 ? 1 : 0)) % 3];
            ctx.fillRect(tx + s * 46 - 12, oy + oh - 62, 24, 34);
          }
        }
        break;
      }
      case 'tailor':
        items(ctx, ix, oy + 30, iw * 0.4, oh * 0.6, 'cloth', seed);
        for (let m = 0; m < 3; m++) {
          const mx = ix + iw * 0.5 + m * 70;
          ctx.fillStyle = ['#1f2937', '#4b5563', '#7c2d12'][m];
          ctx.fillRect(mx - 22, oy + oh - 250, 44, 120);
          ctx.fillStyle = '#e5e7eb';
          ctx.fillRect(mx - 6, oy + oh - 250, 12, 40);
          ctx.fillStyle = '#d1c4b0';
          ctx.beginPath();
          ctx.arc(mx, oy + oh - 262, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#6b7280';
          ctx.fillRect(mx - 2, oy + oh - 130, 4, 100);
        }
        break;
      case 'counter':
        ctx.fillStyle = '#20201e';
        ctx.fillRect(ix, oy + 28, iw, 70);
        ctx.fillStyle = '#ffcc00';
        ctx.font = `bold 15px ${EN_TYPE}`;
        ctx.textAlign = 'left';
        ['USD 1.34  1.36', 'MYR 0.29  0.30', 'RMB 0.18  0.19', 'EUR 1.45  1.48'].forEach((t, i) => ctx.fillText(t, ix + 10 + (i % 2) * 200, oy + 50 + Math.floor(i / 2) * 28));
        items(ctx, ix, oy + 110, iw, oh * 0.3, 'gold', seed);
        ctx.fillStyle = 'rgba(200,230,240,0.45)';
        ctx.fillRect(ix + 10, oy + oh - 130, iw - 20, 100);
        ctx.fillStyle = '#5b4636';
        ctx.fillRect(ix + 10, oy + oh - 40, iw - 20, 14);
        person(ctx, ix + iw * 0.3, oy + oh - 130, 1, '#1e3a8a');
        break;
      case 'souvenir':
        items(ctx, ix, oy + 20, iw, oh * 0.75, 'souvenir', seed);
        break;
      case 'mart':
        items(ctx, ix, oy + 30, iw * 0.65, oh * 0.6, 'boxes', seed);
        ctx.fillStyle = '#e0f2f1';
        ctx.fillRect(ix + iw * 0.7, oy + 30, iw * 0.3, oh - 70);
        items(ctx, ix + iw * 0.7 + 4, oy + 40, iw * 0.3 - 8, oh - 90, 'bottles', seed + 9);
        glassOver(ctx, ox, oy, ow, oh, '#c0c4c8');
        ctx.fillStyle = '#f28c28';
        ctx.fillRect(ox, oy + oh * 0.42, ow, 10);
        break;
      case 'textiles':
        items(ctx, ix, oy + 16, iw, oh * 0.8, 'cloth', seed);
        break;
      case 'restaurant':
        for (let t = 0; t < 2; t++) {
          const tx = ix + 90 + t * 200;
          ctx.fillStyle = '#f5f0e6';
          ctx.beginPath();
          ctx.ellipse(tx, oy + oh - 100, 70, 16, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(tx - 66, oy + oh - 100, 132, 50);
          person(ctx, tx - 40, oy + oh - 92, 0.9, '#2563eb');
          person(ctx, tx + 44, oy + oh - 92, 0.9, '#db2777');
        }
        ctx.fillStyle = '#ffe8b0';
        for (let i = 0; i < 4; i++) ctx.fillRect(ix + 20 + i * 110, oy + 30, 90, 60);
        ctx.fillStyle = '#7a1f1f';
        ctx.font = `bold 15px ${CN_SANS}`;
        ctx.textAlign = 'center';
        ['虾饺', '烧卖', '叉烧包', '肠粉'].forEach((d, i) => ctx.fillText(d, ix + 65 + i * 110, oy + 64));
        break;
      case 'glass':
        items(ctx, ix, oy + 30, iw, oh * 0.6, e.kind === 'pharmacy' ? 'boxes' : e.kind === 'optical' ? 'gold' : 'boxes', seed);
        glassOver(ctx, ox, oy, ow, oh, '#b8bcc0');
        // promo posters in the glass
        ctx.fillStyle = e.fg;
        ctx.fillRect(ox + 30, oy + oh * 0.48, 70, 90);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 16px ${EN_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText(e.kind === 'reflexology' ? '$28' : e.kind === 'clinic' ? 'OPEN' : 'SALE', ox + 65, oy + oh * 0.48 + 45);
        break;
      case 'bakery':
        ctx.fillStyle = '#7b3f00';
        ctx.fillRect(ix + 10, oy + oh - 140, iw - 20, 110);
        ctx.fillStyle = 'rgba(230,245,255,0.55)';
        ctx.fillRect(ix + 16, oy + oh - 136, iw - 32, 56);
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle = '#f2c14e';
          ctx.beginPath();
          ctx.ellipse(ix + 36 + (i % 9) * 46, oy + oh - 120 + Math.floor(i / 9) * 22, 15, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#c47f17';
          ctx.fillRect(ix + 22 + (i % 9) * 46, oy + oh - 118 + Math.floor(i / 9) * 22, 28, 4);
        }
        items(ctx, ix, oy + 24, iw, oh * 0.4, 'tins', seed);
        break;
      case 'bakkwa':
        ctx.fillStyle = '#1b1b1b';
        ctx.fillRect(ix + iw * 0.05, oy + oh - 110, iw * 0.4, 80);
        ctx.fillStyle = '#ff5a1f';
        ctx.fillRect(ix + iw * 0.05, oy + oh - 116, iw * 0.4, 8);
        for (let i = 0; i < 24; i++) {
          ctx.fillStyle = hash(i + seed) < 0.5 ? '#8b1e10' : '#a3271a';
          ctx.fillRect(ix + iw * 0.5 + (i % 6) * 36, oy + 60 + Math.floor(i / 6) * 50, 32, 40);
        }
        person(ctx, ix + iw * 0.25, oy + oh - 116, 1, '#ffffff');
        break;
      case 'bar':
        ctx.fillStyle = '#ffb347';
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(ix + 60 + i * 110, oy + 40, 10, 0, Math.PI * 2);
          ctx.fill();
        }
        items(ctx, ix + 20, oy + 70, iw - 40, oh * 0.35, 'bottles', seed);
        ctx.fillStyle = '#5c3a1e';
        ctx.fillRect(ix, oy + oh - 120, iw, 90);
        person(ctx, ix + 120, oy + oh - 118, 1, '#111827');
        person(ctx, ix + 300, oy + oh - 118, 1, '#7c3aed');
        break;
      case 'cafe':
        ctx.fillStyle = '#2f4f3e';
        ctx.fillRect(ix + 20, oy + 30, 150, 90);
        ctx.fillStyle = '#ffffff';
        ctx.font = `14px ${EN_ROUND}`;
        ctx.textAlign = 'left';
        ['flat white  5.5', 'long black  4.5', 'iced latte  6', 'kaya toast  4'].forEach((t, i) => ctx.fillText(t, ix + 32, oy + 54 + i * 18));
        ctx.fillStyle = '#c8b59a';
        ctx.fillRect(ix + 200, oy + oh - 120, iw - 210, 90);
        person(ctx, ix + 300, oy + oh - 118, 1, '#d4d4d4');
        glassOver(ctx, ox, oy, ow, oh, '#1f2a24');
        break;
      case 'tea':
        items(ctx, ix, oy + 20, iw, oh * 0.6, 'tins', seed);
        ctx.fillStyle = '#3b2412';
        ctx.fillRect(ix + 40, oy + oh - 110, iw - 80, 80);
        break;
      case 'hardware':
        items(ctx, ix, oy + 20, iw, oh * 0.7, 'hardware', seed);
        break;
      case 'joss':
        items(ctx, ix, oy + 20, iw, oh * 0.55, 'boxes', seed + 5);
        ctx.fillStyle = '#c1121f';
        for (let i = 0; i < 12; i++) ctx.fillRect(ix + 10 + i * 36, oy + oh - 140, 6, 110);
        break;
      case 'hotel':
        ctx.fillStyle = '#d4af37';
        ctx.fillRect(ix + iw * 0.35, oy + 40, iw * 0.3, 4);
        ctx.fillStyle = '#6b4f3a';
        ctx.fillRect(ix + iw * 0.25, oy + oh - 120, iw * 0.5, 90);
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(ix + iw / 2, oy + 60, 26, 0, Math.PI * 2);
        ctx.fill();
        glassOver(ctx, ox, oy, ow, oh, '#1a1a1a');
        break;
      case 'provision':
        items(ctx, ix, oy + 20, iw, oh * 0.45, 'boxes', seed);
        items(ctx, ix, oy + oh * 0.55, iw, oh * 0.35, 'sacks', seed + 3);
        break;
      case 'izakaya':
        // noren curtain across the door
        ctx.fillStyle = '#1f2d4a';
        for (let i = 0; i < 4; i++) ctx.fillRect(ix + 60 + i * 86, oy + 10, 80, 130);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 40px ${JP}`;
        ctx.textAlign = 'center';
        ['居', '酒', '屋', '風'].forEach((ch, i) => ctx.fillText(ch, ix + 100 + i * 86, oy + 90));
        ctx.fillStyle = '#4a3324';
        ctx.fillRect(ix, oy + oh - 110, iw, 80);
        break;
    }
    if (e.open && !['mart', 'glass', 'cafe', 'hotel'].includes(e.front)) {
      // folded-back timber/aluminium folding doors at both sides
      const dcol = hash(seed * 5) < 0.5 ? '#6e4a2e' : '#8b9196';
      plank(ctx, ox, oy, 26, oh, dcol);
      plank(ctx, ox + 26, oy, 26, oh, shade(dcol, 0.9));
      plank(ctx, ox + ow - 52, oy, 26, oh, shade(dcol, 0.9));
      plank(ctx, ox + ow - 26, oy, 26, oh, dcol);
      // rolled-up shutter box
      ctx.fillStyle = '#7d8187';
      ctx.fillRect(ox, oy, ow, 14);
    }
  }
  // door frame shadow + pilaster edges
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(ox, oy, ow, 6);
  ctx.fillRect(ox, oy, 5, oh);
  ctx.fillStyle = shade(wallCol, 0.85);
  ctx.fillRect(X, Y, 10, H);
  ctx.fillRect(X + W - 10, Y, 10, H);
  // base skirting
  ctx.fillStyle = '#6d6a63';
  ctx.fillRect(X, Y + H - 14, 26, 14);
  ctx.fillRect(X + W - 26, Y + H - 14, 26, 14);
  grime(ctx, X, Y, W, H, seed * 3, 0.8);
  ctx.restore();
}

// ------------------------------------------------------------------ upper floors (256 x 256 per unit-floor, 3.6 m)

// Muted heritage pastels of the URA conservation area (nothing candy-bright)
// muted Chinatown pastels (Street View): chalky creams, dusty pinks, pale mint, grey-blue
export const FACADE_COLOURS = [
  // warm creams and whites (the majority in Street View)
  '#f1e6cc', '#efe2c4', '#f4ecd8', '#ece0c2', '#f3e9d2', '#efe6d6', '#f6efe0', '#e9dcc0',
  // pastel yellows / ochres
  '#f0d98c', '#ead27e', '#f2df9e', '#e8c97a', '#f3e2a8',
  // peach, apricot and dusty pinks
  '#f0c9a8', '#ebbc9b', '#f2cfb6', '#e9b8a6', '#eec1b4', '#e6a99a',
  // mint and sage
  '#cfe3c8', '#c4dcc0', '#d6e6cf', '#bcd6c4', '#c9e0d2',
  // pale sky blue and duck-egg (a few)
  '#c6dde3', '#cde2e6', '#bfd8de',
  // terracotta red / deep salmon accents
  '#d98a72', '#e0957a',
  // more warm whites so they stay most common
  '#f2ead9', '#efe3cf', '#f5eddc', '#eadfc8', '#f0e4c8', '#eee5d3', '#f4e9cf',
];
// timber louvred shutters (Street View): mostly varnished timber browns, then dark green and grey
const SHUTTERS = ['#5a3b26', '#6b4a2e', '#7a5532', '#4e3424', '#634632', '#80603f', '#2f4a3a', '#34483c', '#3a4f42', '#5f625f', '#6f6c66', '#4c5250'];
const PLASTER = '#f4eee0';

/** One storey (3.6 m) of one shophouse unit. variant 0 = first storey (taller windows), 1 = second storey. */
function paintUpper(ctx: CanvasRenderingContext2D, X: number, Y: number, ci: number, variant: number) {
  const W = 256, H = 256;
  const useed = ci * 17; // unit-wide choices (same on both storeys)
  const seed = useed + variant * 101;
  const wall = FACADE_COLOURS[ci];
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, W, H);
  ctx.clip();
  ctx.fillStyle = wall;
  ctx.fillRect(X, Y, W, H);
  // style: 0 Early (2 plain windows), 1 First Transitional (3 windows), 2 Late (3 windows, rich plaster), 3 Art Deco
  const style = Math.floor(hash(useed + 4) * 4);
  const shutterCol = SHUTTERS[Math.floor(hash(useed + 2) * SHUTTERS.length)];
  const pilCol = hash(useed + 1) < 0.65 ? PLASTER : shade(wall, 0.88);
  const n = style === 0 ? 2 : 3;
  // party-wall pilasters with capitals
  const pilW = style === 3 ? 12 : 16;
  const pilaster = (px: number, pw: number) => {
    ctx.fillStyle = pilCol;
    ctx.fillRect(px, Y, pw, H);
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(px + pw - 3, Y, 3, H);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(px, Y, 2, H);
    if (style !== 3) {
      // moulded capital and base
      ctx.fillStyle = shade(pilCol, 0.93);
      ctx.fillRect(px - 2, Y + 30, pw + 4, 7);
      ctx.fillRect(px - 1, Y + 37, pw + 2, 4);
      ctx.fillRect(px - 2, Y + H - 20, pw + 4, 6);
    } else {
      // deco fluting
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let k = 2; k < pw - 2; k += 4) ctx.fillRect(px + k, Y + 40, 1.5, H - 70);
    }
  };
  pilaster(X, pilW);
  pilaster(X + W - pilW, pilW);
  const inner = W - pilW * 2;
  const ww = n === 3 ? 46 : 60;
  const gap = (inner - n * ww) / (n + 1);
  const tall = variant === 0;
  const wy = Y + (tall ? 70 : 78), wh = tall ? 140 : 124;
  const arched = style === 1 ? true : style === 2 ? hash(useed + 6) < 0.5 : style === 0 ? false : false;
  // inner pilasters between windows (Late / Transitional)
  if (style === 1 || style === 2) {
    for (let k = 1; k < n; k++) {
      const px = X + pilW + gap * k + ww * k - gap / 2 - 5;
      ctx.fillStyle = pilCol;
      ctx.fillRect(px, Y + 40, 10, H - 60);
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.fillRect(px + 8, Y + 40, 2, H - 60);
    }
  }
  const halfOpen = hash(seed + 31) < 0.35 ? Math.floor(hash(seed + 33) * n) : -1;
  for (let k = 0; k < n; k++) {
    const wx = X + pilW + gap * (k + 1) + ww * k;
    // moulded architrave
    ctx.fillStyle = PLASTER;
    ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(wx + ww + 3, wy - 5, 2, wh + 10);
    // fanlight
    if (arched) {
      ctx.fillStyle = PLASTER;
      ctx.beginPath();
      ctx.arc(wx + ww / 2, wy, ww / 2 + 5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#2b3138';
      ctx.beginPath();
      ctx.arc(wx + ww / 2, wy, ww / 2 - 1, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = PLASTER;
      ctx.lineWidth = 2;
      for (let sI = 1; sI < 4; sI++) {
        const a = Math.PI + (sI * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(wx + ww / 2, wy);
        ctx.lineTo(wx + ww / 2 + Math.cos(a) * ww * 0.5, wy + Math.sin(a) * ww * 0.5);
        ctx.stroke();
      }
      // keystone
      ctx.fillStyle = shade(PLASTER, 0.92);
      ctx.fillRect(wx + ww / 2 - 4, wy - ww / 2 - 6, 8, 9);
    } else {
      // rectangular transom with glazing bars
      ctx.fillStyle = '#2b3138';
      ctx.fillRect(wx, wy - 22, ww, 18);
      ctx.fillStyle = PLASTER;
      ctx.fillRect(wx - 5, wy - 4, ww + 10, 4);
      for (let gI = 1; gI < 3; gI++) ctx.fillRect(wx + (gI * ww) / 3 - 1, wy - 22, 2, 18);
      if (style === 3) {
        // deco hood
        ctx.fillStyle = shade(wall, 0.85);
        ctx.fillRect(wx - 8, wy - 30, ww + 16, 6);
      } else {
        ctx.fillStyle = PLASTER;
        ctx.fillRect(wx - 8, wy - 28, ww + 16, 6);
      }
    }
    if (k === halfOpen) {
      // louvres folded back: timber casement with glass panes behind
      ctx.fillStyle = '#4a3a2c';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = '#5d6a73';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) ctx.fillRect(wx + 4 + c * (ww / 2 - 2), wy + 4 + r * (wh / 4), ww / 2 - 6, wh / 4 - 6);
      ctx.fillStyle = 'rgba(255,240,220,0.25)';
      ctx.fillRect(wx + 4, wy + 4, ww / 2 - 6, wh - 8);
      ctx.fillStyle = shutterCol;
      ctx.fillRect(wx - 5 - ww * 0.3, wy, ww * 0.28, wh);
      ctx.fillRect(wx + ww + 5, wy, ww * 0.28, wh);
    } else {
      // closed timber louvred shutters, two leaves
      ctx.fillStyle = shutterCol;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = shade(shutterCol, 0.62);
      for (let yy = wy + 8; yy < wy + wh - 6; yy += 5) {
        ctx.fillRect(wx + 4, yy, ww / 2 - 6, 2);
        ctx.fillRect(wx + ww / 2 + 2, yy, ww / 2 - 6, 2);
      }
      ctx.fillStyle = shade(shutterCol, 0.45);
      ctx.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy, ww, 3);
      ctx.fillRect(wx, wy + wh - 3, ww, 3);
      ctx.fillRect(wx, wy + wh * 0.5 - 1, ww, 3); // mid rail
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(wx + 2, wy + 3, 2, wh - 6);
    }
    // sill
    ctx.fillStyle = PLASTER;
    ctx.fillRect(wx - 8, wy + wh + 4, ww + 16, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(wx - 8, wy + wh + 10, ww + 16, 3);
    // occasional pots on the sill
    if (hash(seed + k * 3.3) < 0.18) {
      for (let pI = 0; pI < 2; pI++) {
        const px = wx + 6 + pI * (ww / 2);
        ctx.fillStyle = '#a8542f';
        ctx.fillRect(px, wy + wh - 6, 11, 10);
        ctx.fillStyle = ['#3f6f36', '#557d3a', '#2f5a2c'][(pI + k) % 3];
        ctx.beginPath();
        ctx.arc(px + 5, wy + wh - 11, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // panel under the windows: plain recessed panels, or (Late style) glazed ceramic tiles
  const py = wy + wh + 18;
  if (style === 2 && hash(useed + 12) < 0.55) {
    for (let k = 0; k < n; k++) {
      const wx = X + pilW + gap * (k + 1) + ww * k;
      for (let t = 0; t < 4; t++) {
        const tx = wx + t * (ww / 4);
        ctx.fillStyle = '#e9e2cf';
        ctx.fillRect(tx, py, ww / 4 - 1, 16);
        ctx.fillStyle = ['#3d6f8e', '#6f9a6a', '#b65b4a'][Math.floor(hash(useed + 13) * 3)];
        ctx.beginPath();
        ctx.arc(tx + ww / 8, py + 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style !== 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    for (let k = 0; k < n; k++) {
      const wx = X + pilW + gap * (k + 1) + ww * k;
      ctx.strokeRect(wx + 2, py, ww - 4, 16);
    }
  }
  // air vents above the windows (Early style)
  if (style === 0) {
    for (let k = 0; k < 2; k++) {
      ctx.fillStyle = PLASTER;
      ctx.fillRect(X + 70 + k * 100, Y + 22, 18, 12);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (let v = 0; v < 3; v++) ctx.fillRect(X + 72 + k * 100, Y + 24 + v * 4, 14, 2);
    }
  }
  // string course at the floor line + AO underneath
  ctx.fillStyle = PLASTER;
  ctx.fillRect(X, Y, W, 10);
  ctx.fillStyle = '#d9d1bf';
  ctx.fillRect(X, Y + 10, W, 3);
  const ao = ctx.createLinearGradient(0, Y + 13, 0, Y + 36);
  ao.addColorStop(0, 'rgba(0,0,0,0.18)');
  ao.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ao;
  ctx.fillRect(X, Y + 13, W, 23);
  grime(ctx, X, Y, W, H, seed, 1.0);
  ctx.restore();
}

// ------------------------------------------------------------------ goods (alpha cut-outs, 256 x 256)

function paintGoods(ctx: CanvasRenderingContext2D, X: number, Y: number, kind: number) {
  const S = 256;
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, S, S);
  ctx.clip();
  ctx.clearRect(X, Y, S, S);
  const leg = (x: number, y0: number, y1: number, col = '#9aa0a6') => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y0, 5, y1 - y0);
  };
  switch (kind) {
    case G_TSHIRT: {
      leg(X + 10, Y + 30, Y + 256);
      leg(X + 240, Y + 30, Y + 256);
      ctx.fillStyle = '#9aa0a6';
      ctx.fillRect(X + 10, Y + 30, 235, 5);
      const cols = ['#e63946', '#ffffff', '#1d3557', '#ffb703', '#2a9d8f', '#f72585', '#000000'];
      for (let i = 0; i < 7; i++) {
        const tx = X + 22 + i * 31;
        ctx.fillStyle = cols[i];
        ctx.fillRect(tx, Y + 40, 28, 70);
        ctx.fillRect(tx - 5, Y + 40, 38, 18);
        ctx.fillStyle = i === 1 ? '#e63946' : '#ffffff';
        ctx.font = 'bold 9px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(i % 2 ? 'I♥SG' : 'SG', tx + 14, Y + 80);
      }
      ctx.fillStyle = '#9aa0a6';
      ctx.fillRect(X + 10, Y + 130, 235, 5);
      for (let i = 0; i < 7; i++) {
        const tx = X + 22 + i * 31;
        ctx.fillStyle = cols[(i + 3) % 7];
        ctx.fillRect(tx, Y + 140, 28, 70);
        ctx.fillRect(tx - 5, Y + 140, 38, 18);
      }
      break;
    }
    case G_SOUVENIR: {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(X + 20, Y + 40, 216, 216);
      for (let r = 0; r < 5; r++)
        for (let c = 0; c < 9; c++) {
          ctx.fillStyle = ['#e63946', '#ffb703', '#219ebc', '#ffffff', '#fb8500', '#06d6a0', '#d4af37'][Math.floor(hash(r * 9 + c) * 7)];
          ctx.fillRect(X + 28 + c * 23, Y + 50 + r * 40, 18, 28);
        }
      // paper fans on top
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = ['#c1121f', '#ffd166', '#118ab2', '#ef476f'][i];
        ctx.beginPath();
        ctx.moveTo(X + 50 + i * 52, Y + 40);
        ctx.arc(X + 50 + i * 52, Y + 40, 26, Math.PI, 0);
        ctx.fill();
      }
      break;
    }
    case G_SACKS: {
      ctx.fillStyle = '#8b6b45';
      ctx.fillRect(X + 10, Y + 150, 236, 14);
      leg(X + 14, Y + 164, Y + 256, '#6b4a2f');
      leg(X + 236, Y + 164, Y + 256, '#6b4a2f');
      for (let i = 0; i < 5; i++) {
        const sx = X + 34 + i * 46;
        ctx.fillStyle = ['#d4b483', '#c19a6b', '#e9d8a6', '#bb9457', '#f4e1b0'][i];
        ctx.beginPath();
        ctx.ellipse(sx, Y + 118, 22, 36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ['#7f4f24', '#e63946', '#f4a261', '#2a9d8f', '#3d2b1f'][i];
        ctx.beginPath();
        ctx.ellipse(sx, Y + 88, 18, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 10, Y + 124, 20, 12);
      }
      break;
    }
    case G_FRUIT: {
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const bx = X + 14 + c * 78, by = Y + 100 + r * 52;
          ctx.fillStyle = '#4b7bbf';
          ctx.fillRect(bx, by + 20, 72, 32);
          ctx.fillStyle = ['#ff8c00', '#f4d03f', '#e74c3c', '#7cb342', '#ffb74d'][(r * 3 + c) % 5];
          for (let k = 0; k < 6; k++) {
            ctx.beginPath();
            ctx.arc(bx + 8 + k * 11, by + 18 + (k % 2) * 4, 7, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      break;
    }
    case G_FABRIC: {
      leg(X + 10, Y + 20, Y + 256);
      leg(X + 240, Y + 20, Y + 256);
      ctx.fillStyle = '#9aa0a6';
      ctx.fillRect(X + 10, Y + 20, 235, 5);
      const cols = ['#c1121f', '#ffb703', '#7209b7', '#2a9d8f', '#f72585', '#4361ee', '#ff6d00', '#2b9348', '#e9c46a'];
      for (let i = 0; i < 9; i++) {
        const fx = X + 18 + i * 25;
        ctx.fillStyle = cols[i];
        ctx.fillRect(fx, Y + 25, 22, 190 - (i % 3) * 20);
        ctx.fillStyle = '#d4af37';
        ctx.fillRect(fx, Y + 25 + 170 - (i % 3) * 20, 22, 8);
      }
      break;
    }
    case G_MENU: {
      // A-frame chalk menu board
      ctx.fillStyle = '#5d4037';
      ctx.beginPath();
      ctx.moveTo(X + 70, Y + 256);
      ctx.lineTo(X + 92, Y + 70);
      ctx.lineTo(X + 164, Y + 70);
      ctx.lineTo(X + 186, Y + 256);
      ctx.fill();
      ctx.fillStyle = '#1f2a24';
      ctx.fillRect(X + 92, Y + 82, 72, 120);
      ctx.fillStyle = '#f1f1f1';
      ctx.font = 'bold 11px Arial';
      ctx.textAlign = 'center';
      ['TODAY', 'SET LUNCH', '$8.90', '☕ $2'].forEach((t, i) => ctx.fillText(t, X + 128, Y + 104 + i * 24));
      break;
    }
    case G_PLANTS: {
      for (let i = 0; i < 3; i++) {
        const px = X + 50 + i * 78;
        ctx.fillStyle = ['#b5532c', '#3c3c3c', '#d9c8a9'][i];
        ctx.fillRect(px - 24, Y + 196, 48, 60);
        ctx.fillStyle = ['#2f7d32', '#4caf50', '#1b5e20'][i];
        for (let k = 0; k < 9; k++) {
          ctx.beginPath();
          ctx.ellipse(px + Math.cos(k) * 26, Y + 150 - k * 9 + Math.sin(k * 2) * 10, 14, 28, Math.cos(k) * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case G_STOOLS: {
      for (let s = 0; s < 3; s++) {
        const sx = X + 50 + s * 76;
        for (let k = 0; k < 6; k++) {
          ctx.fillStyle = ['#d62828', '#1d4ed8', '#16a34a'][s];
          ctx.fillRect(sx - 26, Y + 236 - k * 22, 52, 10);
        }
        ctx.fillRect(sx - 24, Y + 236, 6, 20);
        ctx.fillRect(sx + 18, Y + 236, 6, 20);
      }
      // buckets & brooms
      ctx.fillStyle = '#ffb703';
      ctx.fillRect(X + 200, Y + 200, 40, 56);
      break;
    }
    case G_SLIPPERS: {
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(X + 20, Y + 180, 216, 10);
      ctx.fillRect(X + 20, Y + 230, 216, 10);
      leg(X + 22, Y + 180, Y + 256, '#6d4c41');
      leg(X + 230, Y + 180, Y + 256, '#6d4c41');
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = ['#1565c0', '#2e7d32', '#ad1457', '#f9a825'][i % 4];
        ctx.fillRect(X + 28 + i * 26, Y + 166, 18, 14);
        ctx.fillRect(X + 28 + i * 26, Y + 216, 18, 14);
      }
      break;
    }
    case G_PAPER: {
      // joss-paper offerings: paper houses, gold ingots, red packets
      ctx.fillStyle = '#8b5a2b';
      ctx.fillRect(X + 16, Y + 140, 224, 116);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = ['#d4af37', '#c1121f', '#f4d35e', '#e63946', '#ffd166', '#b5179e'][i];
        ctx.fillRect(X + 24 + i * 36, Y + 100 + (i % 2) * 10, 30, 40);
      }
      ctx.fillStyle = '#c1121f';
      ctx.beginPath();
      ctx.moveTo(X + 90, Y + 100);
      ctx.lineTo(X + 128, Y + 40);
      ctx.lineTo(X + 166, Y + 100);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ five-foot-way floors

function floorCanvas(kind: number) {
  const { c, ctx } = cv(256, 256);
  if (kind === 0) {
    // encaustic cement tiles, 200 mm, 4 x 4 per repeat (0.8 m)
    const pal = [['#2d6a8a', '#f2e3c0', '#b23a48'], ['#355e3b', '#efe6d0', '#c9a227'], ['#7a2e2e', '#f0e4cc', '#2f4858']][Math.floor(Math.random() * 0) + 0];
    for (let ty = 0; ty < 4; ty++)
      for (let tx = 0; tx < 4; tx++) {
        const x = tx * 64, y = ty * 64;
        ctx.fillStyle = pal[1];
        ctx.fillRect(x, y, 64, 64);
        ctx.fillStyle = pal[0];
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 4);
        ctx.lineTo(x + 60, y + 32);
        ctx.lineTo(x + 32, y + 60);
        ctx.lineTo(x + 4, y + 32);
        ctx.fill();
        ctx.fillStyle = pal[2];
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 10, 0, Math.PI * 2);
        ctx.fill();
        for (const [qx, qy] of [[0, 0], [64, 0], [0, 64], [64, 64]]) {
          ctx.beginPath();
          ctx.arc(x + qx, y + qy, 12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.strokeRect(x + 0.5, y + 0.5, 63, 63);
      }
  } else if (kind === 1) {
    // terracotta quarry tiles 300 mm (0.9 m repeat = 3 x 3)
    for (let ty = 0; ty < 3; ty++)
      for (let tx = 0; tx < 3; tx++) {
        ctx.fillStyle = ['#a65a3a', '#b0633f', '#9c5236', '#b86a45'][Math.floor(hash(tx * 3 + ty * 7) * 4)];
        ctx.fillRect(tx * 85.3 + 2, ty * 85.3 + 2, 81, 81);
      }
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#5e4033';
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalCompositeOperation = 'source-over';
  } else if (kind === 2) {
    // encaustic cement tiles, green/ochre four-petal motif
    for (let ty = 0; ty < 4; ty++)
      for (let tx = 0; tx < 4; tx++) {
        const x = tx * 64, y = ty * 64;
        ctx.fillStyle = '#eee4cc';
        ctx.fillRect(x, y, 64, 64);
        ctx.fillStyle = '#3f6b4a';
        for (const [qx, qy] of [[32, 14], [50, 32], [32, 50], [14, 32]]) {
          ctx.beginPath();
          ctx.ellipse(x + qx, y + qy, qx === 32 ? 7 : 13, qx === 32 ? 13 : 7, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#c9932e';
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8c3b2e';
        ctx.fillRect(x, y, 64, 5);
        ctx.fillRect(x, y, 5, 64);
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.strokeRect(x + 0.5, y + 0.5, 63, 63);
      }
  } else {
    // red & cream checker (100 mm)
    for (let ty = 0; ty < 8; ty++)
      for (let tx = 0; tx < 8; tx++) {
        ctx.fillStyle = (tx + ty) % 2 ? '#9e3b2c' : '#e9dcc0';
        ctx.fillRect(tx * 32, ty * 32, 32, 32);
      }
  }
  // wear
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = `rgba(40,30,20,${0.03 + hash(i * 9.1 + kind) * 0.06})`;
    ctx.fillRect(hash(i + kind * 7) * 256, hash(i * 1.9 + kind) * 256, 3 + hash(i) * 6, 3 + hash(i * 3) * 6);
  }
  return c;
}

// ------------------------------------------------------------------ details atlas (1024 x 1024)
// top half: 16 plaster friezes (512 x 64, one per unit width, sits under the top cornice)
// bottom half: 32 vertical signboards (64 x 256) hung on the five-foot-way columns

const VSIGNS: [string, string, string][] = [
  ['中医诊所', '#121110', '#d9b25a'], ['参茸药材', '#121110', '#d9b25a'], ['金铺', '#8b1a1a', '#f1cf6a'], ['茶庄', '#121110', '#d9b25a'],
  ['旅馆', '#1d3b5c', '#ffffff'], ['肉干', '#b3201c', '#ffd34d'], ['诊所', '#ffffff', '#00796b'], ['百年老店', '#121110', '#d9b25a'],
  ['杂货', '#2a6e2a', '#fff8dc'], ['茶室', '#4a2c17', '#e2b659'], ['跌打', '#121110', '#e8c25a'], ['裁缝', '#1d2a4a', '#f1ede4'],
  ['香烛', '#a01818', '#ffd34d'], ['中药', '#121110', '#d9b25a'], ['点心', '#8b0000', '#f5c542'], ['饼家', '#121110', '#dcb65c'],
  ['按摩', '#5b2a86', '#ffffff'], ['找换', '#ffd400', '#c8102e'], ['钟表', '#141414', '#d4af37'], ['五金', '#1f3f7a', '#ffffff'],
  ['咖啡', '#fbf3df', '#b3261e'], ['鸡饭', '#ffffff', '#c8102e'], ['宗亲会', '#3a2418', '#d4af37'], ['眼镜', '#f7f7f5', '#222222'],
  ['牙科', '#ffffff', '#1565c0'], ['会馆', '#121110', '#d9b25a'], ['云吞面', '#ffffff', '#b3261e'], ['布庄', '#3d6b5e', '#efe6c8'],
  ['药行', '#121110', '#d9b25a'], ['酒家', '#8b0000', '#f5c542'], ['手机', '#ff2d55', '#ffffff'], ['纪念品', '#c8102e', '#ffe680'],
];
export const VSIGN_COUNT = VSIGNS.length;

function paintFrieze(ctx: CanvasRenderingContext2D, X: number, Y: number, kind: number, tint: number) {
  const W = 512, H = 64;
  const base = tint ? '#ece6d8' : '#f3eddf';
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, W, H);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(X, Y, W, H);
  const sh = 'rgba(0,0,0,0.16)', hi = 'rgba(255,255,255,0.7)';
  // architrave mouldings top and bottom
  ctx.fillStyle = sh;
  ctx.fillRect(X, Y + 6, W, 2);
  ctx.fillRect(X, Y + H - 8, W, 2);
  ctx.fillStyle = hi;
  ctx.fillRect(X, Y + 4, W, 2);
  ctx.fillRect(X, Y + H - 10, W, 2);
  const k = kind % 8;
  if (k === 0 || k === 7) {
    // dentils
    for (let x = 6; x < W; x += 16) {
      ctx.fillStyle = sh;
      ctx.fillRect(X + x + 9, Y + 14, 3, 18);
      ctx.fillStyle = hi;
      ctx.fillRect(X + x, Y + 14, 9, 16);
    }
    if (k === 7) {
      for (let x = 8; x < W; x += 24) {
        ctx.fillStyle = sh;
        ctx.beginPath();
        ctx.ellipse(X + x + 6, Y + 44, 6, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (k === 1) {
    // floral relief panels with swags
    for (let p = 0; p < 3; p++) {
      const px = X + 24 + p * 162, pw = 140;
      ctx.strokeStyle = sh;
      ctx.lineWidth = 2;
      ctx.strokeRect(px, Y + 14, pw, 36);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.moveTo(px + 10, Y + 22);
      ctx.quadraticCurveTo(px + pw / 2, Y + 50, px + pw - 10, Y + 22);
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(px + pw / 2, Y + 30, 7, 0, Math.PI * 2);
      ctx.fill();
      for (const sx of [px + 30, px + pw - 30]) {
        ctx.beginPath();
        ctx.arc(sx, Y + 32, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (k === 2) {
    // glazed ceramic tile strip (Late style)
    for (let x = 10; x < W - 20; x += 22) {
      ctx.fillStyle = '#e9e2cf';
      ctx.fillRect(X + x, Y + 16, 20, 30);
      ctx.fillStyle = ['#3d6f8e', '#6f9a6a', '#b65b4a'][Math.floor(x / 22) % 3];
      ctx.beginPath();
      ctx.arc(X + x + 10, Y + 31, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8b65a';
      ctx.fillRect(X + x + 8, Y + 29, 4, 4);
    }
  } else if (k === 3) {
    // Greek key fret
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    for (let x = 8; x < W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(X + x, Y + 46);
      ctx.lineTo(X + x, Y + 18);
      ctx.lineTo(X + x + 20, Y + 18);
      ctx.lineTo(X + x + 20, Y + 38);
      ctx.lineTo(X + x + 10, Y + 38);
      ctx.lineTo(X + x + 10, Y + 28);
      ctx.stroke();
    }
  } else if (k === 4) {
    // rosettes in square panels
    for (let x = 12; x < W; x += 50) {
      ctx.strokeStyle = sh;
      ctx.lineWidth = 2;
      ctx.strokeRect(X + x, Y + 14, 38, 36);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      for (let pI = 0; pI < 6; pI++) {
        const a = (pI / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(X + x + 19 + Math.cos(a) * 7, Y + 32 + Math.sin(a) * 7, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (k === 5) {
    // art deco stepped lines
    ctx.fillStyle = sh;
    for (let i = 0; i < 4; i++) ctx.fillRect(X, Y + 16 + i * 8, W, 2);
    for (let x = 40; x < W; x += 110) {
      ctx.fillStyle = base;
      ctx.fillRect(X + x, Y + 14, 30, 36);
      ctx.fillStyle = sh;
      ctx.fillRect(X + x + 4, Y + 18, 2, 28);
      ctx.fillRect(X + x + 14, Y + 14, 2, 36);
      ctx.fillRect(X + x + 24, Y + 18, 2, 28);
    }
  } else {
    // three plain recessed panels
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = sh;
      ctx.fillRect(X + 20 + p * 166, Y + 16, 140, 2);
      ctx.fillRect(X + 20 + p * 166, Y + 16, 2, 32);
      ctx.fillStyle = hi;
      ctx.fillRect(X + 20 + p * 166, Y + 46, 140, 2);
      ctx.fillRect(X + 158 + p * 166, Y + 16, 2, 32);
    }
  }
  grime(ctx, X, Y, W, H, kind * 31 + tint, 0.4);
  ctx.restore();
}

function paintVSign(ctx: CanvasRenderingContext2D, X: number, Y: number, i: number) {
  const [txt, bg, fg] = VSIGNS[i];
  const W = 64, H = 256;
  ctx.fillStyle = bg;
  ctx.fillRect(X, Y, W, H);
  ctx.strokeStyle = fg;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  ctx.strokeRect(X + 5, Y + 5, W - 10, H - 10);
  ctx.globalAlpha = 1;
  const chars = Array.from(txt);
  const step = Math.min(56, (H - 24) / chars.length);
  ctx.font = `bold ${Math.floor(step * 0.82)}px ${bg === '#121110' ? CN_KAI : CN_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, k) => {
    const y = Y + H / 2 + (k - (chars.length - 1) / 2) * step;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillText(ch, X + W / 2 + 1.5, y + 1.5);
    ctx.fillStyle = fg;
    ctx.fillText(ch, X + W / 2, y);
  });
  grime(ctx, X, Y, W, H, i * 7 + 3, 0.5);
}

// ------------------------------------------------------------------ atlas builders

function tex(c: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export interface ShopAtlases {
  shopfront: THREE.Texture; // 8 x 4 tiles of 512
  signs: THREE.Texture; // SIGN_COLS x signRows() tiles of 512 x 64, one per SHOPS entry
  upper: THREE.Texture; // 8 x 8 tiles of 256 (colour * 2 + variant)
  goods: THREE.Texture; // 8 x 2 tiles of 256, alpha
  floors: THREE.Texture[];
  details: THREE.Texture; // 16 friezes (2 x 8 of 512x64, top half) + 32 vertical signs (16 x 2 of 64x256, bottom half)
  blades: THREE.Texture; // BLADE_COLS x bladeRows() tiles of 256 x 128, one per shop with a blade sign (BLADE_TILE)
}

/** SHOPS index -> tile in the blade-sign atlas (projecting signs perpendicular to the street) */
export const BLADE_TILE = new Map<number, number>();
export const BLADE_COLS = 4;
export const bladeRows = () => Math.max(1, Math.ceil(BLADE_TILE.size / BLADE_COLS));
SHOPS.forEach((e, i) => { if (e.signMount?.includes('blade')) BLADE_TILE.set(i, BLADE_TILE.size); });

export function buildShopAtlases(): ShopAtlases {
  const A = cv(4096, 2048);
  SHOPS.slice(0, Math.min(32, TEMPLATE_COUNT)).forEach((e, i) => paintShopfront(A.ctx, (i % 8) * 512, Math.floor(i / 8) * 512, e, i * 7 + 3));
  // signboards: one 512 x 64 tile per entry (painted at 1024 x 128 design size, scaled down)
  const S = cv(SIGN_COLS * 512, signRows() * 64);
  SHOPS.forEach((e, i) => {
    S.ctx.save();
    S.ctx.translate((i % SIGN_COLS) * 512, Math.floor(i / SIGN_COLS) * 64);
    S.ctx.scale(0.5, 0.5);
    paintSign(S.ctx, 0, 0, 1024, 128, e, i * 5 + 1);
    S.ctx.restore();
  });
  const U = cv(2048, 2048);
  for (let ci = 0; ci < 32; ci++) for (let v = 0; v < 2; v++) {
    const idx = ci * 2 + v;
    paintUpper(U.ctx, (idx % 8) * 256, Math.floor(idx / 8) * 256, ci, v);
  }
  const G = cv(2048, 512);
  for (let k = 0; k < 10; k++) paintGoods(G.ctx, (k % 8) * 256, Math.floor(k / 8) * 256, k);
  for (let k = 0; k < GARMENT_COUNT; k++) paintGarment(G.ctx, ((10 + k) % 8) * 256, Math.floor((10 + k) / 8) * 256, k);
  const Dt = cv(1024, 1024);
  for (let f = 0; f < 16; f++) paintFrieze(Dt.ctx, (f % 2) * 512, Math.floor(f / 2) * 64, f >> 1, f % 2);
  for (let v = 0; v < VSIGNS.length; v++) paintVSign(Dt.ctx, (v % 16) * 64, 512 + Math.floor(v / 16) * 256, v);
  const goods = tex(G.c);
  goods.premultiplyAlpha = false;
  const Bl = cv(BLADE_COLS * 256, bladeRows() * 128);
  for (const [i, t] of BLADE_TILE) {
    Bl.ctx.save();
    Bl.ctx.translate((t % BLADE_COLS) * 256, Math.floor(t / BLADE_COLS) * 128);
    Bl.ctx.scale(0.5, 0.5);
    paintSign(Bl.ctx, 0, 0, 512, 256, SHOPS[i], i * 5 + 1);
    Bl.ctx.restore();
  }
  return {
    shopfront: tex(A.c),
    signs: tex(S.c),
    upper: tex(U.c),
    goods,
    floors: [0, 1, 2, 3].map((k) => tex(floorCanvas(k), true)),
    details: tex(Dt.c),
    blades: tex(Bl.c),
  };
}

/** UV rectangle [u0, v0, u1, v1] (v measured upward) of tile (col,row) in a grid with rows counted from the top. */
export function tileUV(col: number, row: number, cols: number, rows: number, inset = 0.002): [number, number, number, number] {
  return [col / cols + inset, 1 - (row + 1) / rows + inset, (col + 1) / cols - inset, 1 - row / rows - inset];
}

/**
 * Cheap procedural weathering for a shared material, no extra textures: soft blotchy discolouration and
 * roughness variation, faint rain streaks down walls and darker splash grime on the bottom metre.
 * `grime` scales the ground-level darkening (0 for roofs).
 */
export function weatherMaterial<T extends THREE.MeshStandardMaterial>(mat: T, opts: { grime?: number; streaks?: number; blotch?: number; ground?: number } = {}): T {
  const grime = opts.grime ?? 1;
  const streaks = opts.streaks ?? 1;
  const blotch = opts.blotch ?? 1;
  const ground = opts.ground ?? 0;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWthW;\nvarying vec3 vWthN;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWthW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWthN = normalize(mat3(modelMatrix) * objectNormal);'
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWthW;
varying vec3 vWthN;
float wthHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wthNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wthHash(i), wthHash(i + vec2(1.0, 0.0)), f.x), mix(wthHash(i + vec2(0.0, 1.0)), wthHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float wthAmt;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 an = abs(vWthN);
  // wall-space coordinates: horizontal run along whichever axis the wall faces, height up
  vec2 wc = an.y > 0.7 ? vWthW.xz : vec2(an.x > an.z ? vWthW.z : vWthW.x, vWthW.y);
  float b = wthNoise(wc * 0.45) * 0.6 + wthNoise(wc * 1.7 + 7.3) * 0.4;
  diffuseColor.rgb *= 1.0 - ${(0.1 * blotch).toFixed(3)} * (b - 0.35);
  float vert = 1.0 - smoothstep(0.35, 0.7, an.y);
  float s = wthNoise(vec2(wc.x * 2.6, wc.y * 0.12 + 3.1));
  float streak = smoothstep(0.58, 0.95, s) * vert * ${(0.11 * streaks).toFixed(3)};
  float h = vWthW.y - ${ground.toFixed(3)};
  float g = (1.0 - smoothstep(0.05, 0.9 + 0.5 * b, h)) * vert * ${(0.3 * grime).toFixed(3)};
  diffuseColor.rgb *= 1.0 - streak;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.74, 0.66), g);
  wthAmt = b;
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.88 + 0.24 * wthAmt), 0.0, 1.0);'
      );
  };
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${prevKey()}|wth${grime}_${streaks}_${blotch}_${ground}`;
  mat.needsUpdate = true;
  return mat;
}

// ------------------------------------------------------------------ interiors (back walls seen through the glass)
// 8 x 8 atlas of 384 px tiles. Slot = template index for variant 0; extra variants for the common trades
// follow, so a street of restaurants / offices / cafés doesn't repeat one interior.

const INTERIOR_VARIANTS: Record<string, number> = {
  restaurant: 4, eatery: 3, cafe: 3, bar: 3, office: 3, retail: 3, clinic: 2, beauty: 2, japanese: 2, 'eating house': 2, coworking: 2, hotel: 2,
};
const interiorSlots: number[][] = [];
{
  let next = TEMPLATE_COUNT;
  for (let t = 0; t < TEMPLATE_COUNT; t++) {
    const l = [t];
    const n = INTERIOR_VARIANTS[SHOPS[t].kind] || 1;
    for (let v = 1; v < n && next < 64; v++) l.push(next++);
    interiorSlots.push(l);
  }
}
/** interior atlas slot for a unit using front template `tpl` */
export function interiorSlot(tpl: number, seed: number) {
  const l = interiorSlots[tpl] || [tpl];
  return l[Math.floor(hash(seed * 4.7 + 0.13) * l.length) % l.length];
}

type IPaint = (ctx: CanvasRenderingContext2D, X: number, Y: number, v: number, seed: number) => void;
const S512 = 512;
function iwall(ctx: CanvasRenderingContext2D, X: number, Y: number, col: string) {
  ctx.fillStyle = col;
  ctx.fillRect(X, Y, S512, S512);
  const g = ctx.createLinearGradient(0, Y, 0, Y + S512);
  g.addColorStop(0, 'rgba(0,0,0,0.18)');
  g.addColorStop(0.55, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = g;
  ctx.fillRect(X, Y, S512, S512);
}
function ifig(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, shirt: string, hair = '#1a1a1a') {
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y);
  ctx.lineTo(x - 10 * s, y - 40 * s);
  ctx.quadraticCurveTo(x, y - 48 * s, x + 10 * s, y - 40 * s);
  ctx.lineTo(x + 12 * s, y);
  ctx.fill();
  ctx.fillStyle = '#c99a78';
  ctx.beginPath();
  ctx.arc(x, y - 55 * s, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(x, y - 58 * s, 8 * s, Math.PI, 0);
  ctx.fill();
}
function pendants(ctx: CanvasRenderingContext2D, X: number, Y: number, n: number, col: string, warm = '#ffcf87') {
  for (let i = 0; i < n; i++) {
    const x = X + (S512 * (i + 0.5)) / n;
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, Y);
    ctx.lineTo(x, Y + 60);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - 18, Y + 82);
    ctx.lineTo(x - 8, Y + 60);
    ctx.lineTo(x + 8, Y + 60);
    ctx.lineTo(x + 18, Y + 82);
    ctx.fill();
    const g = ctx.createRadialGradient(x, Y + 86, 2, x, Y + 86, 60);
    g.addColorStop(0, warm);
    g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 60, Y + 82, 120, 80);
  }
}
function frames(ctx: CanvasRenderingContext2D, X: number, Y: number, seed: number, n: number, y0: number, frame: string) {
  for (let i = 0; i < n; i++) {
    const w = 50 + hash(seed + i) * 50, h = 40 + hash(seed * 2 + i) * 60;
    const x = X + 30 + (i * (S512 - 60)) / n;
    ctx.fillStyle = frame;
    ctx.fillRect(x, Y + y0, w, h);
    const hue = Math.floor(hash(seed * 3 + i) * 360);
    ctx.fillStyle = `hsl(${hue},25%,${45 + hash(i + seed) * 25}%)`;
    ctx.fillRect(x + 5, Y + y0 + 5, w - 10, h - 10);
  }
}
function plant(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#d8d2c4';
  ctx.fillRect(x - 14 * s, y - 30 * s, 28 * s, 30 * s);
  ctx.fillStyle = '#2f5a33';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(x + (i - 3) * 7 * s, y - (45 + (i % 3) * 18) * s, 8 * s, 22 * s, (i - 3) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}
function tableRow(ctx: CanvasRenderingContext2D, X: number, Y: number, n: number, top: string, leg: string, y: number) {
  for (let i = 0; i < n; i++) {
    const x = X + 40 + (i * (S512 - 80)) / Math.max(1, n - 1);
    ctx.fillStyle = leg;
    ctx.fillRect(x - 3, Y + y, 6, 60);
    ctx.fillStyle = top;
    ctx.fillRect(x - 36, Y + y - 6, 72, 8);
    ctx.fillStyle = leg;
    ctx.fillRect(x - 52, Y + y + 10, 4, 50);
    ctx.fillRect(x + 48, Y + y + 10, 4, 50);
    ctx.fillRect(x - 58, Y + y + 10, 16, 4);
    ctx.fillRect(x + 42, Y + y + 10, 16, 4);
  }
}
function bottles(ctx: CanvasRenderingContext2D, X: number, Y: number, y: number, w: number, rows: number, seed: number, backlit: boolean) {
  for (let r = 0; r < rows; r++) {
    const ry = Y + y + r * 62;
    if (backlit) {
      ctx.fillStyle = 'rgba(255,190,110,0.35)';
      ctx.fillRect(X + (S512 - w) / 2, ry, w, 56);
    }
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(X + (S512 - w) / 2, ry + 52, w, 5);
    for (let i = 0; i < w / 14; i++) {
      const c = ['#3a5a2a', '#8c4a1f', '#d4af37', '#5a2030', '#cfd8d0', '#6b3a1a'][Math.floor(hash(seed + r * 31 + i) * 6)];
      const bx = X + (S512 - w) / 2 + 4 + i * 14;
      const bh = 26 + hash(seed + i * 1.3 + r) * 18;
      ctx.fillStyle = c;
      ctx.fillRect(bx, ry + 52 - bh * 0.7, 9, bh * 0.7);
      ctx.fillRect(bx + 3, ry + 52 - bh, 3, bh * 0.3);
    }
  }
}
function counterTop(ctx: CanvasRenderingContext2D, X: number, Y: number, y: number, top: string, front: string) {
  ctx.fillStyle = front;
  ctx.fillRect(X + 10, Y + y, S512 - 20, S512 - y);
  ctx.fillStyle = top;
  ctx.fillRect(X + 4, Y + y - 8, S512 - 8, 10);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  for (let i = 1; i < 6; i++) ctx.fillRect(X + 10 + (i * (S512 - 20)) / 6, Y + y + 4, 2, S512 - y);
}

const IPAINT: Record<string, IPaint> = {
  restaurant: (ctx, X, Y, v, seed) => {
    const walls = ['#6b4a34', '#e9e4da', '#3b4a44', '#9a5a3c'];
    iwall(ctx, X, Y, walls[v % 4]);
    if (v === 1) {
      // white tiles + open kitchen pass with steel
      for (let ty = 0; ty < 14; ty++) for (let tx = 0; tx < 12; tx++) {
        ctx.fillStyle = (tx + ty) % 2 ? '#f2efe8' : '#e6e2d8';
        ctx.fillRect(X + tx * 43 + (ty % 2) * 20, Y + ty * 22, 41, 20);
      }
      ctx.fillStyle = '#1c1c1c';
      ctx.fillRect(X + 60, Y + 130, 392, 120);
      ctx.fillStyle = '#b9bec2';
      ctx.fillRect(X + 60, Y + 250, 392, 10);
      ifig(ctx, X + 180, Y + 250, 1.4, '#ffffff');
      ifig(ctx, X + 330, Y + 250, 1.4, '#ffffff');
    } else if (v === 2) {
      // banquette, framed prints, pendant lamps
      frames(ctx, X, Y, seed, 4, 120, '#c9b68a');
      ctx.fillStyle = '#2d5a4a';
      ctx.fillRect(X, Y + 300, S512, 90);
      pendants(ctx, X, Y, 3, '#c9a227');
    } else if (v === 3) {
      // exposed brick + plants
      for (let ty = 0; ty < 24; ty++) for (let tx = 0; tx < 9; tx++) {
        ctx.fillStyle = hash(seed + tx * 7 + ty * 13) < 0.5 ? '#9a4a32' : '#8a4029';
        ctx.fillRect(X + tx * 60 + (ty % 2) * 30 - 30, Y + ty * 20, 57, 17);
      }
      plant(ctx, X + 80, Y + 360, 1.3);
      plant(ctx, X + 430, Y + 360, 1.1);
      pendants(ctx, X, Y, 4, '#111');
    } else {
      // timber panelling, menu board, ceiling fans
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 ? '#5d3f2b' : '#674733';
        ctx.fillRect(X + i * 32, Y + 200, 32, 312);
      }
      chalkMenu(ctx, X + 120, Y + 70, 270, 110, seed);
      pendants(ctx, X, Y, 3, '#2a2a2a');
    }
    tableRow(ctx, X, Y, 3, v === 1 ? '#d9d4c8' : '#4a2f1c', '#222', 400);
    ifig(ctx, X + 140, Y + 470, 1.2, ['#3d5a80', '#c1121f', '#f2f2f2', '#6b6b6b'][v]);
  },
  eatery: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, ['#f4f1ea', '#f3e3c2', '#e7eef0'][v % 3]);
    menuLightbox(ctx, X + 30, Y + 60, 452, 130, false, seed + v);
    counterTop(ctx, X, Y, 320, '#b9bec2', '#d6d2c8');
    ifig(ctx, X + 260, Y + 320, 1.5, '#ffffff');
  },
  cafe: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, ['#efe9de', '#2f4a3a', '#d9d0c0'][v % 3]);
    if (v === 0) {
      for (let ty = 0; ty < 10; ty++) for (let tx = 0; tx < 11; tx++) {
        ctx.fillStyle = '#f7f6f2';
        ctx.fillRect(X + tx * 48 + (ty % 2) * 24 - 24, Y + 90 + ty * 24, 46, 22);
      }
    }
    // shelves with cups / beans, espresso machine on the counter
    ctx.fillStyle = '#7a5a3a';
    ctx.fillRect(X + 40, Y + 120, 200, 6);
    ctx.fillRect(X + 40, Y + 190, 200, 6);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = hash(seed + i) < 0.5 ? '#f2f2f2' : '#8a6a4a';
      ctx.fillRect(X + 46 + (i % 6) * 32, Y + 98 + Math.floor(i / 6) * 70, 20, 22);
    }
    ctx.fillStyle = '#222';
    ctx.fillRect(X + 290, Y + 80, 180, 110);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let l = 0; l < 6; l++) ctx.fillRect(X + 302, Y + 94 + l * 15, 70 + hash(seed + l) * 80, 3);
    counterTop(ctx, X, Y, 340, '#e9e4d8', v === 1 ? '#c9b68a' : '#6b4a2e');
    ctx.fillStyle = '#b9bec2';
    ctx.fillRect(X + 90, Y + 280, 110, 56);
    ctx.fillStyle = '#333';
    ctx.fillRect(X + 100, Y + 292, 90, 12);
    ifig(ctx, X + 330, Y + 340, 1.5, ['#2f2f2f', '#c9b68a', '#ffffff'][v % 3]);
    plant(ctx, X + 470, Y + 340, 0.9);
    pendants(ctx, X, Y, 3, '#111');
  },
  bar: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, ['#1c1410', '#14181c', '#3a1f18'][v % 3]);
    bottles(ctx, X, Y, 60, 420, 3, seed, v !== 2);
    if (v === 1) {
      ctx.strokeStyle = '#ff5fa2';
      ctx.lineWidth = 4;
      ctx.strokeRect(X + 150, Y + 16, 210, 30);
    }
    counterTop(ctx, X, Y, 330, '#0f0a07', v === 2 ? '#6b3a1a' : '#2a1b12');
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#111';
      ctx.fillRect(X + 60 + i * 95, Y + 420, 6, 92);
      ctx.fillRect(X + 44 + i * 95, Y + 416, 38, 8);
    }
    ifig(ctx, X + 256, Y + 330, 1.5, '#111111');
  },
  japanese: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, v ? '#2a201a' : '#e8dcc4');
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = v ? '#4a3626' : '#c9b48e';
      ctx.fillRect(X + i * 58, Y, 8, S512);
    }
    // noren curtain
    ctx.fillStyle = v ? '#1f2f4a' : '#7a1d1d';
    for (let i = 0; i < 4; i++) ctx.fillRect(X + 140 + i * 60, Y + 90, 54, 120);
    bottles(ctx, X, Y, 230, 300, 1, seed, false);
    counterTop(ctx, X, Y, 340, '#d8c09a', '#5a3a22');
    ifig(ctx, X + 256, Y + 340, 1.5, '#ffffff');
  },
  office: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, ['#d9d6cf', '#3a3d40', '#e8e2d6'][v % 3]);
    // reception desk, blank wall plaque, framed art, plant
    ctx.fillStyle = v === 1 ? '#c9c4b8' : '#4a4e52';
    ctx.fillRect(X + 170, Y + 120, 172, 46);
    frames(ctx, X, Y, seed, 2, 110, '#222');
    ctx.fillStyle = v === 1 ? '#1e1e1e' : '#f2efe8';
    ctx.fillRect(X + 120, Y + 330, 272, 182);
    ctx.fillStyle = v === 1 ? '#555' : '#b9b3a6';
    ctx.fillRect(X + 112, Y + 322, 288, 12);
    plant(ctx, X + 60, Y + 470, 1.4);
    plant(ctx, X + 450, Y + 470, 1.2);
    if (hash(seed) < 0.6) ifig(ctx, X + 300, Y + 330, 1.3, '#2f3d4f');
    ctx.fillStyle = 'rgba(255,255,240,0.25)';
    ctx.fillRect(X, Y, S512, 14);
  },
  coworking: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, v ? '#2b2b2b' : '#ece8e0');
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#111';
      ctx.fillRect(X + 60 + i * 150, Y + 260, 100, 64);
      ctx.fillStyle = '#7fb3d5';
      ctx.fillRect(X + 64 + i * 150, Y + 264, 92, 56);
    }
    tableRow(ctx, X, Y, 3, '#c9b68a', '#222', 380);
    plant(ctx, X + 470, Y + 480, 1.2);
    pendants(ctx, X, Y, 4, '#111', '#fff1d0');
  },
  clinic: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, v ? '#e4efec' : '#f2f4f5');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(X + 60, Y + 300, 260, 212);
    ctx.fillStyle = '#00796b';
    ctx.fillRect(X + 54, Y + 292, 272, 12);
    ctx.fillStyle = '#dfe6e8';
    ctx.fillRect(X + 360, Y + 80, 110, 150); // notice board
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = ['#fff', '#ffe9a8', '#cfe8ff'][i % 3];
      ctx.fillRect(X + 368 + (i % 2) * 52, Y + 90 + Math.floor(i / 2) * 46, 44, 38);
    }
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#5b7f95';
      ctx.fillRect(X + 350 + i * 52, Y + 430, 40, 12);
      ctx.fillRect(X + 350 + i * 52, Y + 400, 40, 30);
    }
    ifig(ctx, X + 190, Y + 300, 1.4, '#ffffff');
  },
  beauty: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, v ? '#f3e6e2' : '#2a2422');
    for (let i = 0; i < 3; i++) {
      const x = X + 40 + i * 160;
      ctx.fillStyle = '#c9b68a';
      ctx.fillRect(x - 4, Y + 96, 128, 168);
      ctx.fillStyle = '#b9c8d0';
      ctx.fillRect(x, Y + 100, 120, 160);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + 10, Y + 106, 20, 148);
      ctx.fillStyle = '#222';
      ctx.fillRect(x + 30, Y + 330, 60, 80);
      ctx.fillRect(x + 54, Y + 410, 12, 100);
    }
    ctx.fillStyle = v ? '#e8d6cf' : '#3a3230';
    ctx.fillRect(X, Y + 280, S512, 16);
  },
  retail: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, ['#f4f2ee', '#e6e0d4', '#d8dcdc'][v % 3]);
    // sparse display: a few objects on floating shelves and a central table
    for (let r = 0; r < 3; r++) {
      ctx.fillStyle = '#b9a98a';
      ctx.fillRect(X + 40, Y + 110 + r * 90, 432, 6);
      for (let i = 0; i < 5; i++) {
        if (hash(seed + r * 7 + i) < 0.35) continue;
        const hue = Math.floor(hash(seed * 2 + r + i) * 60) + 20;
        ctx.fillStyle = `hsl(${hue},${15 + v * 10}%,${40 + hash(i + r) * 30}%)`;
        const w = 24 + hash(seed + i) * 30, h = 20 + hash(seed + r + i) * 40;
        ctx.fillRect(X + 60 + i * 84, Y + 110 + r * 90 - h, w, h);
      }
    }
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(X + 150, Y + 400, 212, 14);
    ctx.fillRect(X + 160, Y + 414, 10, 98);
    ctx.fillRect(X + 342, Y + 414, 10, 98);
    ifig(ctx, X + 420, Y + 470, 1.3, '#2b2b2b');
  },
  hotel: (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, v ? '#ece6da' : '#2f2620');
    frames(ctx, X, Y, seed, 3, 100, '#c9a227');
    counterTop(ctx, X, Y, 340, '#d8c09a', v ? '#7a5a3a' : '#1a120c');
    ifig(ctx, X + 256, Y + 340, 1.5, '#1b1b1b');
    plant(ctx, X + 470, Y + 470, 1.3);
    pendants(ctx, X, Y, 2, '#c9a227');
  },
  'eating house': (ctx, X, Y, v, seed) => {
    iwall(ctx, X, Y, '#f2efe6');
    for (let ty = 0; ty < 8; ty++) for (let tx = 0; tx < 26; tx++) {
      ctx.fillStyle = (tx + ty) % 2 ? (v ? '#e6eef4' : '#e8efe9') : v ? '#cfdde8' : '#d6e2da';
      ctx.fillRect(X + tx * 20, Y + 352 + ty * 20, 19, 19);
    }
    // stall fronts with lightbox photos of dishes
    for (let s = 0; s < 2; s++) {
      ctx.fillStyle = s ? '#c8102e' : '#1f3f7a';
      ctx.fillRect(X + 30 + s * 240, Y + 110, 210, 40);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = `hsl(${25 + hash(seed + s * 3 + i) * 25},50%,55%)`;
        ctx.fillRect(X + 36 + s * 240 + i * 68, Y + 156, 62, 56);
      }
      ctx.fillStyle = '#b9bec2';
      ctx.fillRect(X + 30 + s * 240, Y + 220, 210, 130);
    }
    ifig(ctx, X + 140, Y + 350, 1.4, '#ffffff');
  },
};

/** Interior back-wall atlas (8 x 8 slots of 384 px); tile painters by trade, with variants. */
export function buildInteriorAtlas(legacy: (ctx: CanvasRenderingContext2D, X: number, Y: number, front: string, seed: number, gold: boolean) => void): THREE.Texture {
  const T = 384;
  const c = cv(8 * T, 8 * T);
  for (let t = 0; t < interiorSlots.length; t++) {
    const e = SHOPS[t];
    interiorSlots[t].forEach((slot, v) => {
      c.ctx.save();
      c.ctx.translate((slot % 8) * T, Math.floor(slot / 8) * T);
      c.ctx.scale(T / 512, T / 512);
      c.ctx.beginPath();
      c.ctx.rect(0, 0, 512, 512);
      c.ctx.clip();
      const p = IPAINT[e.kind];
      if (p) p(c.ctx, 0, 0, v, slot * 7.3 + 1);
      else legacy(c.ctx, 0, 0, e.front, slot * 7.3 + 1, e.kind === 'jeweller');
      c.ctx.restore();
    });
  }
  const t = tex(c.c);
  t.generateMipmaps = true;
  return t;
}

// ------------------------------------------------------------------ hanging garments (goods atlas tiles 10..15)
/** goods-atlas tiles holding single garments on hangers: 0-3 souvenir tees, 4-5 long fabric (dress, sarong) */
export const GARMENT_TILE0 = 10;
export const GARMENT_COUNT = 6;

function paintGarment(ctx: CanvasRenderingContext2D, X: number, Y: number, k: number) {
  const S = 256;
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, S, S);
  ctx.clip();
  ctx.clearRect(X, Y, S, S);
  const cx = X + S / 2;
  // hanger: hook + shoulders
  ctx.strokeStyle = '#8d9297';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, Y + 14, 9, Math.PI, Math.PI * 2.4);
  ctx.moveTo(cx, Y + 24);
  ctx.lineTo(cx - 80, Y + 44);
  ctx.moveTo(cx, Y + 24);
  ctx.lineTo(cx + 80, Y + 44);
  ctx.stroke();
  const long = k >= 4;
  const body = ['#f4f4f2', '#1d2f55', '#c8102e', '#f4f4f2', '#2a6f6b', '#7a2a3a'][k];
  ctx.fillStyle = body;
  ctx.beginPath();
  if (!long) {
    // t-shirt silhouette: shoulders, short sleeves, body
    ctx.moveTo(cx - 34, Y + 34);
    ctx.quadraticCurveTo(cx, Y + 50, cx + 34, Y + 34);
    ctx.lineTo(cx + 96, Y + 58);
    ctx.lineTo(cx + 82, Y + 104);
    ctx.lineTo(cx + 62, Y + 96);
    ctx.lineTo(cx + 64, Y + 248);
    ctx.lineTo(cx - 64, Y + 248);
    ctx.lineTo(cx - 62, Y + 96);
    ctx.lineTo(cx - 82, Y + 104);
    ctx.lineTo(cx - 96, Y + 58);
  } else {
    // long dress / sarong cloth, flaring to the hem
    ctx.moveTo(cx - 40, Y + 34);
    ctx.quadraticCurveTo(cx, Y + 46, cx + 40, Y + 34);
    ctx.lineTo(cx + 58, Y + 70);
    ctx.lineTo(cx + 80, Y + 254);
    ctx.lineTo(cx - 80, Y + 254);
    ctx.lineTo(cx - 58, Y + 70);
  }
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // prints
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (k === 0) {
    ctx.fillStyle = '#111';
    ctx.font = 'bold 34px "Helvetica Neue",Arial,sans-serif';
    ctx.fillText('I', cx - 34, Y + 140);
    ctx.fillStyle = '#d0021b';
    ctx.font = 'bold 40px "Apple Symbols","Arial Unicode MS",sans-serif';
    ctx.fillText('\u2665', cx, Y + 140);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 34px "Helvetica Neue",Arial,sans-serif';
    ctx.fillText('SG', cx + 40, Y + 140);
  } else if (k === 1) {
    ctx.fillStyle = '#f2f2f2';
    ctx.font = 'bold 22px "Helvetica Neue",Arial,sans-serif';
    ctx.fillText('SINGAPORE', cx, Y + 190);
    // merlion-ish lion head + fish tail, simplified line art
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, Y + 120, 24, 0, Math.PI * 2);
    ctx.moveTo(cx, Y + 144);
    ctx.quadraticCurveTo(cx + 30, Y + 160, cx + 10, Y + 172);
    ctx.stroke();
  } else if (k === 2) {
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 40px "PingFang SC","Hiragino Sans GB",sans-serif';
    ctx.fillText('牛车水', cx, Y + 140);
    ctx.font = 'bold 16px "Helvetica Neue",Arial,sans-serif';
    ctx.fillText('CHINATOWN', cx, Y + 180);
  } else if (k === 3) {
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = '#1f3f7a';
      ctx.fillRect(X, Y + 50 + i * 18, S, 8);
    }
  } else if (k === 4) {
    // floral print
    for (let i = 0; i < 40; i++) {
      const fx = cx - 80 + hash(i * 3.1) * 160, fy = Y + 50 + hash(i * 7.7) * 200;
      ctx.fillStyle = ['#f4a3b4', '#ffd166', '#ffffff'][i % 3];
      for (let p = 0; p < 5; p++) {
        ctx.beginPath();
        ctx.arc(fx + Math.cos(p * 1.256) * 6, fy + Math.sin(p * 1.256) * 6, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // batik bands
    for (let b = 0; b < 6; b++) {
      ctx.fillStyle = ['#d4a24c', '#3b1a12', '#e9d3a8'][b % 3];
      ctx.fillRect(X, Y + 60 + b * 34, S, 6);
      for (let i = 0; i < 10; i++) {
        ctx.beginPath();
        ctx.arc(X + 20 + i * 24, Y + 78 + b * 34, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // folds and shading: vertical soft creases, darker sides, collar
  for (let i = 0; i < 6; i++) {
    const fx = cx - 60 + i * 24 + hash(k * 9 + i) * 10;
    const g = ctx.createLinearGradient(fx - 10, 0, fx + 10, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.13)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 10, Y + (long ? 70 : 100), 20, S);
  }
  const side = ctx.createLinearGradient(cx - 100, 0, cx + 100, 0);
  side.addColorStop(0, 'rgba(0,0,0,0.25)');
  side.addColorStop(0.3, 'rgba(0,0,0,0)');
  side.addColorStop(0.7, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = side;
  ctx.fillRect(X, Y, S, S);
  ctx.restore();
  if (!long) {
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 30, Y + 36);
    ctx.quadraticCurveTo(cx, Y + 58, cx + 30, Y + 36);
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ per-unit facade look (Street View samples)

/** Real facade colours / canopy type for the unit whose frontage midpoint is (x, z), or null when not surveyed. */
export function getUnitLook(x: number, z: number, nx: number, nz: number, halfW = 0): UnitLook | null {
  if (halfW > 0) {
    // the surveyed sample lying on this unit's frontage (between its party walls), nearest its middle
    let hit: UnitLook | null = null, ha = Infinity;
    for (const l of UNIT_LOOKS) {
      if (l.nx * nx + l.nz * nz < 0.9) continue;
      const dx = l.x - x, dz = l.z - z;
      const along = Math.abs(dx * nz - dz * nx), perp = Math.abs(dx * nx + dz * nz);
      if (along <= halfW + 0.05 && perp < 1.2 && along < ha) { ha = along; hit = l; }
    }
    if (hit) return hit;
  }
  let best: UnitLook | null = null, bestD = 3.2;
  let near: UnitLook | null = null, nearD = 11;
  for (const l of UNIT_LOOKS) {
    const dot = l.nx * nx + l.nz * nz;
    if (dot < 0.7) continue;
    const d = Math.hypot(l.x - x, l.z - z);
    if (d < bestD) { bestD = d; best = l; }
    // the five-foot-way canopy usually runs along the whole row: lend it to an unsurveyed neighbour on the same frontage
    const along = Math.abs((l.x - x) * nz - (l.z - z) * nx);
    if (dot > 0.95 && Math.abs((l.x - x) * nx + (l.z - z) * nz) < 0.8 && along < nearD && (l.canopy === 'green_tile' || l.canopy === 'clay_tile')) { nearD = along; near = l; }
  }
  if (best) return best;
  return near ? { x, z, nx, nz, canopy: near.canopy, canopyColor: near.canopyColor } : null;
}

// ------------------------------------------------------------------ interior mid-ground (tables, chairs, diners) as alpha cut-outs

const FOOD = new Set(['restaurant', 'eatery', 'cafe', 'bar', 'japanese', 'eating house', 'bakery', 'bak kwa']);
const SHIRTS = ['#f2f2f2', '#2b2b2b', '#3d5a80', '#c1121f', '#6b8f71', '#e9c46a', '#8d6e63', '#b0bec5', '#ef8fa0', '#1f3f7a'];

/** While set, figures paint here (a per-tile layer composited at FIG_ALPHA so the shader can tell people from furniture). */
let FIG: CanvasRenderingContext2D | null = null;
const FIG_ALPHA = 0.7;
function seatedDiner(ctx: CanvasRenderingContext2D, x: number, yFloor: number, s: number, shirt: string, seed: number, facing: number) {
  ctx = FIG ?? ctx;
  // seated figure ~1.25 m: legs under the table, torso, head with hair
  ctx.fillStyle = '#2d2a28';
  ctx.fillRect(x - 9 * s, yFloor - 46 * s, 18 * s, 46 * s);
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.moveTo(x - 15 * s, yFloor - 44 * s);
  ctx.lineTo(x - 13 * s, yFloor - 92 * s);
  ctx.quadraticCurveTo(x, yFloor - 102 * s, x + 13 * s, yFloor - 92 * s);
  ctx.lineTo(x + 15 * s, yFloor - 44 * s);
  ctx.fill();
  ctx.fillStyle = ['#c99a78', '#a8785a', '#e0b896', '#8a5a3c'][Math.floor(hash(seed) * 4)];
  ctx.beginPath();
  ctx.arc(x + facing * 2 * s, yFloor - 112 * s, 10 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hash(seed * 3) < 0.2 ? '#8a8a8a' : '#151210';
  ctx.beginPath();
  ctx.arc(x, yFloor - 116 * s, 10.5 * s, Math.PI * (facing > 0 ? 0.9 : 1.1), Math.PI * (facing > 0 ? 2.0 : 2.2));
  ctx.fill();
  // arm reaching to the table
  ctx.fillStyle = shirt;
  ctx.fillRect(x + facing * 8 * s, yFloor - 80 * s, facing * 22 * s, 7 * s);
}
function tableSet(ctx: CanvasRenderingContext2D, cx: number, yFloor: number, s: number, top: string, leg: string, seed: number, busy: number) {
  // chairs behind
  ctx.fillStyle = leg;
  for (const sx of [-1, 1]) {
    const x = cx + sx * 46 * s;
    ctx.fillRect(x - 2 * s, yFloor - 90 * s, 4 * s, 90 * s);
    ctx.fillRect(x - 16 * s, yFloor - 46 * s, 32 * s, 5 * s);
    ctx.fillRect(x + sx * 14 * s, yFloor - 46 * s, 3 * s, 46 * s);
  }
  // diners
  let k = 0;
  for (const sx of [-1, 1]) {
    if (hash(seed + sx * 3.7) < busy) seatedDiner(ctx, cx + sx * 46 * s, yFloor, s, SHIRTS[Math.floor(hash(seed * 7 + k++) * SHIRTS.length)], seed + sx, -sx);
  }
  // table
  ctx.fillStyle = leg;
  ctx.fillRect(cx - 3 * s, yFloor - 70 * s, 6 * s, 70 * s);
  ctx.fillRect(cx - 18 * s, yFloor - 4 * s, 36 * s, 4 * s);
  ctx.fillStyle = top;
  ctx.fillRect(cx - 34 * s, yFloor - 74 * s, 68 * s, 6 * s);
  // plates / cups / bowls
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(cx - 22 * s, yFloor - 78 * s, 12 * s, 4 * s);
  ctx.fillRect(cx + 8 * s, yFloor - 80 * s, 9 * s, 6 * s);
}
function standing(ctx: CanvasRenderingContext2D, x: number, yFloor: number, s: number, shirt: string, seed: number) {
  ctx = FIG ?? ctx;
  ctx.fillStyle = '#2d2a28';
  ctx.fillRect(x - 8 * s, yFloor - 80 * s, 7 * s, 80 * s);
  ctx.fillRect(x + 1 * s, yFloor - 80 * s, 7 * s, 80 * s);
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.moveTo(x - 14 * s, yFloor - 78 * s);
  ctx.lineTo(x - 13 * s, yFloor - 138 * s);
  ctx.quadraticCurveTo(x, yFloor - 148 * s, x + 13 * s, yFloor - 138 * s);
  ctx.lineTo(x + 14 * s, yFloor - 78 * s);
  ctx.fill();
  ctx.fillStyle = '#c99a78';
  ctx.beginPath();
  ctx.arc(x, yFloor - 158 * s, 10 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#151210';
  ctx.beginPath();
  ctx.arc(x, yFloor - 162 * s, 10.5 * s, Math.PI, Math.PI * 2);
  ctx.fill();
  void seed;
}

/** Alpha atlas (8 x 8 slots, same layout as the interior atlas) of furniture and people seen in the shop's depth. */
export function buildInteriorMidAtlas(): THREE.Texture {
  const T = 256;
  const c = cv(8 * T, 8 * T);
  for (let t = 0; t < interiorSlots.length; t++) {
    const kind = SHOPS[t].kind;
    interiorSlots[t].forEach((slot, v) => {
      const ctx = c.ctx;
      ctx.save();
      ctx.translate((slot % 8) * T, Math.floor(slot / 8) * T);
      ctx.beginPath();
      ctx.rect(0, 0, T, T);
      ctx.clip();
      // tile spans the opening: ~4 m wide x ~3 m high -> ~64 px per metre horizontally, ~85 vertically
      const yF = T - 1, sc = 0.85;
      const seed = slot * 3.1 + 0.7;
      const fig = cv(T, T);
      FIG = fig.ctx;
      if (FOOD.has(kind)) {
        const tops = ['#5a3a22', '#e9e4d8', '#2a2a2a', '#c9b68a'];
        const top = tops[(v + slot) % tops.length], leg = kind === 'bar' ? '#111' : '#3a2a1c';
        if (kind === 'bar') {
          for (let i = 0; i < 3; i++) standing(ctx, 50 + i * 75 + hash(seed + i) * 20, yF, sc, SHIRTS[Math.floor(hash(seed * 5 + i) * SHIRTS.length)], seed + i);
        } else {
          const n = 2;
          for (let i = 0; i < n; i++) tableSet(ctx, 70 + i * 120, yF, sc, top, leg, seed + i * 11, 0.65);
          if (hash(seed * 9) < 0.5) standing(ctx, 128, yF, sc, '#ffffff', seed);
        }
      } else if (kind === 'office' || kind === 'coworking') {
        if (hash(seed) < 0.6) standing(ctx, 70 + hash(seed * 2) * 120, yF, sc, '#2f3d4f', seed);
      } else if (kind === 'retail' || kind === 'souvenir' || kind === 'beauty' || kind === 'clinic' || kind === 'tailor') {
        if (hash(seed * 1.3) < 0.7) standing(ctx, 60 + hash(seed * 4) * 140, yF, sc, SHIRTS[Math.floor(hash(seed * 6) * SHIRTS.length)], seed);
      }
      FIG = null;
      // people go behind the furniture at a marker alpha: the interior shader fades them out up close and shades them as silhouettes
      ctx.globalCompositeOperation = 'destination-over';
      ctx.globalAlpha = FIG_ALPHA;
      ctx.drawImage(fig.c, 0, 0);
      ctx.restore();
    });
  }
  const t = tex(c.c);
  t.premultiplyAlpha = false;
  return t;
}

// ------------------------------------------------------------------ sloped fabric awnings (Street View colour + printed name)

interface AwningQ {
  ax: number; az: number; bx: number; bz: number; ox: number; oz: number; y: number; depth: number; drop: number; color: string; text?: string; font?: string; fg?: string;
  /** roll-down sun blind hung at the column line instead of a sloped fabric awning: split bamboo chick or PVC */
  blind?: 'bamboo' | 'pvc';
}
const AWNINGS: AwningQ[] = [];
/** Queue a fabric awning along the top edge a->b (outward normal o), mounted at height y, projecting `depth` metres. */
export function queueAwning(q: AwningQ) {
  AWNINGS.push(q);
}

/** Roll-down blind: horizontal split-bamboo slats tied with cords, or a ribbed translucent PVC sheet. */
function paintBlind(ctx: CanvasRenderingContext2D, X: number, Y: number, q: AwningQ, seed: number) {
  const W = 512, H = 255;
  const base = new THREE.Color(q.color);
  ctx.fillStyle = q.color;
  ctx.fillRect(X, Y, W, H);
  if (q.blind === 'bamboo') {
    for (let y = 0; y < H; y += 4) {
      const k = 0.82 + hashN(seed + y * 1.7) * 0.3;
      ctx.fillStyle = `#${base.clone().multiplyScalar(k).getHexString()}`;
      ctx.fillRect(X, Y + y, W, 3);
      ctx.fillStyle = 'rgba(30,20,10,0.35)';
      ctx.fillRect(X, Y + y + 3, W, 1);
    }
    // tie cords
    ctx.fillStyle = 'rgba(60,40,24,0.7)';
    for (const fx of [0.12, 0.37, 0.63, 0.88]) ctx.fillRect(X + fx * W, Y, 3, H);
  } else {
    for (let x = 0; x < W; x += 32) {
      const g = ctx.createLinearGradient(X + x, 0, X + x + 32, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.12)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = g;
      ctx.fillRect(X + x, Y, 32, H);
    }
  }
  // weighted bottom rail
  ctx.fillStyle = 'rgba(20,20,20,0.75)';
  ctx.fillRect(X, Y + H - 14, W, 14);
  grime(ctx, X, Y, W, H, seed, 0.3);
}

function hashN(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function paintAwning(ctx: CanvasRenderingContext2D, X: number, Y: number, q: AwningQ, seed: number) {
  if (q.blind) return paintBlind(ctx, X, Y, q, seed);
  const W = 512, SL = 168, VL = 88;
  const base = new THREE.Color(q.color);
  // slope: cloth with soft folds along its fall line and light seams
  ctx.fillStyle = q.color;
  ctx.fillRect(X, Y, W, SL);
  for (let i = 0; i < 14; i++) {
    const g = ctx.createLinearGradient(X + i * 37, 0, X + i * 37 + 37, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.10)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = g;
    ctx.fillRect(X + i * 37, Y, 37, SL);
  }
  const sh = ctx.createLinearGradient(0, Y, 0, Y + SL);
  sh.addColorStop(0, 'rgba(0,0,0,0.18)');
  sh.addColorStop(1, 'rgba(255,255,255,0.05)');
  ctx.fillStyle = sh;
  ctx.fillRect(X, Y, W, SL);
  // valance with scalloped hem and the printed name
  ctx.fillStyle = `#${base.clone().multiplyScalar(0.88).getHexString()}`;
  ctx.fillRect(X, Y + SL, W, VL);
  ctx.clearRect(X, Y + SL + VL - 1, W, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(X, Y + SL, W, 3);
  if (q.text) {
    const lum = base.getHSL({ h: 0, s: 0, l: 0 }).l;
    ctx.fillStyle = q.fg || (lum > 0.55 ? '#1a1a1a' : '#f4efe2');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fit(ctx, q.text, W - 60, 52, q.font || EN_SERIF);
    ctx.fillText(q.text, X + W / 2, Y + SL + VL / 2 + 2);
  }
  grime(ctx, X, Y, W, SL + VL, seed, 0.4);
}

/** One mesh for every queued awning (sloped cloth + valance + side cheeks); clears the queue. */
export function buildAwningMesh(): THREE.Mesh | null {
  if (!AWNINGS.length) return null;
  const cols = 4, rows = Math.ceil(AWNINGS.length / cols);
  const c = cv(cols * 512, rows * 256);
  AWNINGS.forEach((q, i) => paintAwning(c.ctx, (i % cols) * 512, Math.floor(i / cols) * 256, q, i * 13 + 5));
  const pos: number[] = [], uv: number[] = [];
  const tri = (a: number[], b: number[], d: number[], ua: number[], ub: number[], ud: number[]) => {
    pos.push(...a, ...b, ...d);
    uv.push(...ua, ...ub, ...ud);
  };
  AWNINGS.forEach((q, i) => {
    const u0 = (i % cols) / cols, u1 = (i % cols + 1) / cols;
    const rowTop = 1 - Math.floor(i / cols) / rows, rowH = 1 / rows;
    const vSlopeTop = rowTop, vSlopeBot = rowTop - rowH * (168 / 256), vValBot = rowTop - rowH * (255 / 256);
    const VAL = q.blind ? 0.02 : 0.32;
    const A = [q.ax, q.y, q.az], B = [q.bx, q.y, q.bz];
    const A2 = [q.ax + q.ox * q.depth, q.y - q.drop, q.az + q.oz * q.depth], B2 = [q.bx + q.ox * q.depth, q.y - q.drop, q.bz + q.oz * q.depth];
    const A3 = [A2[0], A2[1] - VAL, A2[2]], B3 = [B2[0], B2[1] - VAL, B2[2]];
    // slope (a->b runs to the viewer's right seen from outside)
    tri(A, A2, B2, [u0, vSlopeTop], [u0, vSlopeBot], [u1, vSlopeBot]);
    tri(A, B2, B, [u0, vSlopeTop], [u1, vSlopeBot], [u1, vSlopeTop]);
    // valance
    tri(A2, A3, B3, [u0, vSlopeBot], [u0, vValBot], [u1, vValBot]);
    tri(A2, B3, B2, [u0, vSlopeBot], [u1, vValBot], [u1, vSlopeBot]);
    // side cheeks
    tri(A, A3, A2, [u0, vSlopeTop], [u0, vValBot], [u0 + 0.01, vSlopeBot]);
    tri(B, B2, B3, [u1, vSlopeTop], [u1 - 0.01, vSlopeBot], [u1, vValBot]);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const t = tex(c.c);
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'shop-awnings';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  AWNINGS.length = 0;
  return mesh;
}

/** Brick wall texture: one tile = BRICK_TILE_W x BRICK_TILE_H metres of stretcher bond with lime mortar. */
export const BRICK_TILE_W = 1.2, BRICK_TILE_H = 0.85;
let brickMat: THREE.MeshStandardMaterial | null = null;
export function brickMaterial(): THREE.MeshStandardMaterial {
  if (brickMat) return brickMat;
  const W = 512, H = 362, cols = 5, rows = 11;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c9c1b2'; g.fillRect(0, 0, W, H);
  const bw = W / cols, bh = H / rows, m = 3;
  let r = 1;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < rows; y++) {
    const off = (y % 2) * bw / 2;
    for (let x = -1; x <= cols; x++) {
      const t = rnd();
      const base = t < 0.12 ? [122, 52, 38] : t < 0.3 ? [168, 82, 56] : [146, 66, 46];
      const v = 0.88 + rnd() * 0.22;
      g.fillStyle = `rgb(${base.map((k) => Math.min(255, Math.round(k * v))).join(',')})`;
      g.fillRect(x * bw + off + m / 2, y * bh + m / 2, bw - m, bh - m);
      // fired-face speckle
      for (let k = 0; k < 14; k++) {
        g.fillStyle = `rgba(${rnd() < 0.5 ? '60,24,16' : '200,120,90'},${0.15 + rnd() * 0.2})`;
        g.fillRect(x * bw + off + rnd() * bw, y * bh + rnd() * bh, 2 + rnd() * 3, 1 + rnd() * 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  brickMat = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.92, metalness: 0 });
  return brickMat;
}

/** Surveyed wall colour of the unit nearest a building centre (for its side and end walls), or null. */
export function nearestWallLook(x: number, z: number, maxD = 9): string | null {
  let best: string | null = null, bd = maxD;
  for (const l of UNIT_LOOKS) {
    if (!l.wall) continue;
    const d = Math.hypot(l.x - x, l.z - z);
    if (d < bd) { bd = d; best = l.wall; }
  }
  return best;
}

/** Surveyed Peranakan-tile flag for the unit nearest (x, z) on a frontage facing (nx, nz); undefined if unsurveyed. */
export function tilesAt(x: number, z: number, nx: number, nz: number): boolean | undefined {
  let best: UnitLook | null = null, bd = 3.6;
  for (const l of UNIT_LOOKS) {
    if (l.tiles === undefined || l.nx * nx + l.nz * nz < 0.7) continue;
    const d = Math.hypot(l.x - x, l.z - z);
    if (d < bd) { bd = d; best = l; }
  }
  return best ? !!best.tiles : undefined;
}

/** Surveyed wall colour for a whole building: the look nearest its centre among those lying on its outline (within 2.5 m). */
export function buildingWallLook(ring: [number, number][], cx: number, cz: number): string | null {
  let best: string | null = null, bd = Infinity;
  for (const l of UNIT_LOOKS) {
    if (!l.wall) continue;
    let dmin = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((l.x - ax) * dx + (l.z - az) * dz) / L2));
      dmin = Math.min(dmin, Math.hypot(ax + dx * t - l.x, az + dz * t - l.z));
    }
    if (dmin > 2.5) continue;
    const d = Math.hypot(l.x - cx, l.z - cz);
    if (d < bd) { bd = d; best = l.wall; }
  }
  return best;
}
