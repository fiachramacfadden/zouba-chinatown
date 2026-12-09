import { faceFor, type FaceId } from './fonts';
import extra from './extraTexts.json';

// What sign a shop carries. Pure data: the eight sign types of docs/signs/REFS.md, the rule that
// gives each shop record a type that fits its trade and age, and the lettering choices (typeface,
// traditional or simplified, reading direction). Shop names are never altered here.

export type SignType = 'carved' | 'fascia' | 'lightbox' | 'letters' | 'vertical' | 'pillar' | 'valance' | 'banner' | 'small';
export const SIGN_TYPES: SignType[] = ['carved', 'fascia', 'lightbox', 'letters', 'vertical', 'pillar', 'valance', 'banner', 'small'];

/** the fields of a shop record the sign system reads (ShopEntry in shopfrontArt.ts) */
export interface SignSource {
  kind: string;
  cn?: string;
  en?: string;
  sub?: string;
  bg: string;
  fg: string;
  band?: string;
  lit?: boolean;
  signMount?: string;
  /** the record's English lettering style: serif | sans | cond | didot | round | type | script */
  fontStyle?: string;
  /** the record's Chinese lettering style: kai | serif | sans */
  cnStyle?: string;
  layout?: string;
  awningText?: string;
}

export interface SignSpec {
  type: SignType;
  /** variant within the type: vertical 'box' | 'board'; pillar 'paint' | 'tile' | 'plaque'; small 'hours' | 'closed' | 'price' | 'stickers'; fascia 'paint' | 'vinyl'; letters 'brass' | 'black' | 'acrylic' | 'plaster' */
  variant: string;
  kind: string;
  cn?: string;
  en?: string;
  sub?: string;
  /** small inscription column on a carved board (date formula) and its seal */
  inscription?: string;
  seal?: string;
  script: 'trad' | 'simp' | 'neutral' | 'none';
  /** main line reads right to left (old boards) */
  rtl: boolean;
  cnFace: FaceId;
  enFace: FaceId;
  bg: string;
  fg: string;
  /** second colour: drop shade, border, band */
  accent: string;
  /** 0 new .. 1 very old */
  age: number;
  lit: boolean;
  /** a lamp batten over the board washes it at night */
  lamp?: boolean;
  /** exposed neon tube along the strokes of brass channel letters (old shops) */
  neon?: boolean;
  seed: number;
}

/** a light box lit by LED modules (newer boxes) rather than fluorescent tubes */
export const ledBox = (s: Pick<SignSpec, 'age' | 'seed'>) => s.age < 0.45 && hash01(s.seed * 5.3 + 0.7) < 0.75;
/** depth of a light box, front of the face to the wall (m): LED boxes are slimmer */
export const boxDepth = (s: Pick<SignSpec, 'age' | 'seed' | 'type'>) => (s.type === 'vertical' ? (ledBox(s) ? 0.12 : 0.16) : ledBox(s) ? 0.12 : 0.18);

// ---- traditional / simplified -------------------------------------------------------------------
// Only the characters that occur in the game's sign texts and differ between the two sets (checked
// by tools/signs/check.mjs against every string). 郷 and 焼 are the Japanese forms two real signs use.
const TRAD_ONLY = '劉園寶峽愛書會東業聯興華萬藥記語貿軒鄉郷醫銀陽雞飯鳳麵龍營穀歲焼國發樓館雲體餘雙廚參醫莊滿點燭燒貓紀紋線經緣縫腳艦藝蓮診說貨運醬鐘鋪鍋鏡韻順飾餃餅驗魚鮮鴻頭聲換無時機雜來氣粵亞親樂鄉豐買臨掃歡現碼間門廣';
const SIMP_ONLY = '东丰乐乡买亚亲会体发双厨参华医宝寿庄满点烛烧猫纪纹线经缘缝脚舰艺药莲记诊语说货跷轩运酱钟铺锅镜韵顺饭饰饺饼馆验鱼鲜鸡鸿园头声换无时机杂来楼气粤临扫欢现码营间业门国刘爱书联兴万贸银阳凤龙';
const tradSet = new Set(TRAD_ONLY), simpSet = new Set(SIMP_ONLY);
export function scriptOf(cn: string | undefined): 'trad' | 'simp' | 'neutral' | 'mixed' | 'none' {
  if (!cn) return 'none';
  let t = 0, s = 0;
  for (const ch of cn) {
    if (tradSet.has(ch)) t++;
    else if (simpSet.has(ch)) s++;
  }
  return t && s ? 'mixed' : t ? 'trad' : s ? 'simp' : 'neutral';
}

export function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function lum(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}
function hue(hex: string): { h: number; s: number } {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: mx ? d / mx : 0 };
}
const isGoldish = (hex: string) => { const { h, s } = hue(hex); return h > 30 && h < 62 && s > 0.25 && lum(hex) > 0.45; };
const isRedish = (hex: string) => { const { h, s } = hue(hex); return (h < 18 || h > 340) && s > 0.5; };

/** trades whose boards are the old carved kind when the name allows it */
const OLD_TRADE = new Set(['association', 'medical hall', 'tcm', 'tea', 'tea merchant', 'jeweller', 'bakery', 'bak kwa', 'eating house', 'kopitiam', 'religious goods', 'provision', 'tailor', 'textiles']);
/** trades whose old boards still read right to left even when the name has no traditional-only character */
const RTL_TRADE = new Set(['association', 'medical hall', 'tcm', 'tea', 'tea merchant', 'jeweller']);
const BOX_TRADE = new Set(['convenience', 'clinic', 'dentist', 'pharmacy', 'beauty', 'spa', 'massage', 'salon', 'fitness', 'money changer', 'eatery']);
const LETTER_TRADE = new Set(['hotel', 'hostel', 'office', 'coworking', 'gallery', 'bar', 'pub', 'cafe', 'japanese', 'retail']);

const EN_BY_STYLE: Record<string, FaceId[]> = {
  serif: ['serif', 'roman'], sans: ['grot', 'gothic', 'cond'], cond: ['cond', 'gothic'], didot: ['didot'], round: ['grot'], type: ['slab'], mono: ['slab'], script: ['script', 'script2'],
};
const pick = <X>(list: X[], r: number): X => list[Math.min(list.length - 1, Math.floor(r * list.length))];

function faces(type: SignType, variant: string, src: SignSource, script: SignSpec['script'], seed: number): { cnFace: FaceId; enFace: FaceId } {
  const r = hash01(seed * 3.7 + 1.9), r2 = hash01(seed * 9.1 + 4.3);
  const cn = (src.cn ?? '') + (type === 'carved' ? '' : '');
  let cnPref: FaceId[];
  if (type === 'carved') cnPref = script === 'simp' ? ['brush', 'kai'] : r < 0.6 ? ['kaiTrad', 'antique', 'kai'] : ['antique', 'kaiTrad', 'kai'];
  else if (type === 'letters' && variant === 'plaster') cnPref = r < 0.5 ? ['antique', 'kaiTrad', 'kai'] : ['kaiTrad', 'antique', 'kai'];
  else if (type === 'letters') cnPref = script === 'trad' ? ['antique', 'song', 'kai'] : r < 0.5 ? ['song', 'hei'] : ['hei', 'song'];
  else if (type === 'lightbox' || (type === 'vertical' && variant === 'box') || type === 'banner') cnPref = r < 0.55 ? ['hei'] : r < 0.8 ? ['song'] : ['deco', 'hei'];
  else if (type === 'fascia' && variant === 'vinyl') cnPref = r < 0.5 ? ['hei'] : r < 0.8 ? ['song'] : ['brush', 'kai'];
  else if (type === 'small') cnPref = ['hei'];
  // hand-painted boards, pillars, valances, painted vertical boards: brush faces
  else cnPref = script === 'trad' ? (r < 0.6 ? ['kaiTrad', 'antique', 'kai'] : ['antique', 'kaiTrad', 'kai']) : src.cnStyle === 'serif' ? ['song'] : r < 0.6 ? ['brush', 'kai'] : r < 0.85 ? ['kai'] : ['xing', 'brush', 'kai'];
  if (src.cnStyle === 'kai' && script !== 'trad' && type !== 'carved') cnPref = ['brush', 'kai'];
  let enPref = EN_BY_STYLE[src.fontStyle ?? 'sans'] ?? ['grot'];
  // the record's style picks the family; the sign type picks within it
  if (type === 'carved') enPref = ['serif', 'roman'];
  else if (type === 'fascia' && variant === 'paint' && (src.fontStyle ?? 'sans') === 'sans') enPref = r2 < 0.6 ? ['gothic'] : ['cond'];
  else if (type === 'valance' && (src.fontStyle === 'serif' || src.fontStyle === 'didot')) enPref = ['roman', 'serif'];
  else if (type === 'pillar' || type === 'small') enPref = ['cond'];
  else enPref = [pick(enPref, r2), ...enPref];
  return { cnFace: faceFor(cn, cnPref), enFace: faceFor((src.en ?? '') + (src.sub ?? ''), enPref) };
}

/** The main sign of a shop (the one mounted on the facade beam or over the doors). */
export function mainSign(src: SignSource, seed: number): SignSpec | null {
  if (src.layout === 'none' || src.layout === 'blank' || (!src.cn && !src.en)) return null;
  const sc0 = scriptOf(src.cn);
  const script: SignSpec['script'] = sc0 === 'mixed' ? 'trad' : sc0;
  const r = hash01(seed * 1.31 + 0.77), bgL = lum(src.bg), k = src.kind;
  const mount = src.signMount ?? '';
  let type: SignType, variant = '';
  const oldName = script === 'trad' || (script === 'neutral' && OLD_TRADE.has(k));
  if (k === 'to let' || k === 'closed') { type = 'banner'; }
  else if (src.layout === 'mart') { type = 'lightbox'; }
  else if (src.lit) { type = 'lightbox'; }
  // the bak kwa fascia of the 2013 photograph (docs/signs/REFS.md): brass channel letters carrying
  // exposed neon on a dark red board under the awning
  else if (k === 'bak kwa' && src.cn && mount.includes('awning') && isRedish(src.bg) && isGoldish(src.fg)) { type = 'letters'; variant = 'brass'; }
  else if (src.cn && oldName && bgL > 0.6 && mount.includes('facade') && k !== 'japanese') { type = 'letters'; variant = 'plaster'; }
  else if (src.cn && oldName && (bgL < 0.3 || isRedish(src.bg)) && (isGoldish(src.fg) || (script === 'trad' && lum(src.fg) > 0.75)) && OLD_TRADE.has(k)) { type = 'carved'; }
  else if (src.cn && script === 'trad' && bgL < 0.3) { type = 'carved'; }
  else if (src.cn && src.cnStyle === 'kai' && isGoldish(src.fg) && bgL < 0.35) { type = 'carved'; }
  else if (BOX_TRADE.has(k)) { type = r < 0.75 ? 'lightbox' : 'fascia'; if (type === 'fascia') variant = 'vinyl'; }
  else if (OLD_TRADE.has(k) || k === 'hardware') { type = 'fascia'; variant = 'paint'; }
  else if (LETTER_TRADE.has(k)) {
    if (!src.cn) { type = r < 0.55 ? 'letters' : r < 0.8 ? 'fascia' : 'lightbox'; }
    else { type = r < 0.4 ? 'letters' : r < 0.75 ? 'lightbox' : 'fascia'; }
  } else if (src.cn) {
    // restaurants with a Chinese name: printed light boxes and vinyl boards (Mosque St), some cut letters, some painted
    type = r < 0.42 ? 'lightbox' : r < 0.74 ? 'fascia' : r < 0.9 ? 'letters' : 'fascia';
    if (type === 'fascia') variant = r < 0.74 ? 'vinyl' : 'paint';
  } else {
    type = r < 0.42 ? 'letters' : r < 0.78 ? 'fascia' : 'lightbox';
  }
  if (type === 'fascia' && !variant) variant = hash01(seed * 5.3) < 0.5 ? 'paint' : 'vinyl';
  if (type === 'letters' && !variant) {
    const q = hash01(seed * 7.7 + 2.1);
    variant = isGoldish(src.fg) ? 'brass' : lum(src.fg) < 0.25 ? 'black' : q < 0.6 ? 'acrylic' : 'brass';
  }
  if (type === 'banner') variant = k === 'to let' ? 'tolet' : 'closed';
  const ageBase: Record<SignType, [number, number]> = { carved: [0.45, 0.95], fascia: [0.3, 0.9], lightbox: [0.15, 0.7], letters: [0.1, 0.5], vertical: [0.2, 0.8], pillar: [0.4, 0.95], valance: [0.3, 0.8], banner: [0.1, 0.6], small: [0.1, 0.7] };
  let [a0, a1] = ageBase[type];
  if (type === 'fascia' && variant === 'vinyl') [a0, a1] = [0.1, 0.55];
  if (type === 'letters' && variant === 'plaster') [a0, a1] = [0.5, 0.9];
  const neon = type === 'letters' && variant === 'brass' && (OLD_TRADE.has(k) || k === 'bak kwa');
  if (neon) [a0, a1] = [0.5, 0.85];
  const age = a0 + (a1 - a0) * hash01(seed * 2.17 + 5.5);
  const f = faces(type, variant, src, script, seed);
  const spec: SignSpec = {
    type, variant, kind: k, cn: src.cn, en: src.en, sub: src.sub, script,
    rtl: (type === 'carved' || (type === 'letters' && variant === 'plaster')) && !!src.cn && (script === 'trad' || (script === 'neutral' && RTL_TRADE.has(k))),
    ...f, bg: src.bg, fg: src.fg, accent: src.band ?? '', age, lit: !!src.lit || type === 'lightbox' || neon, seed,
  };
  if (neon) spec.neon = true;
  if ((type === 'carved' || (type === 'fascia' && variant === 'paint')) && hash01(seed * 8.9 + 3.3) < 0.6) spec.lamp = true;
  if (type === 'carved') {
    spec.inscription = pick(extra.dateLines, hash01(seed * 4.9 + 0.3));
    spec.seal = pick(extra.sealWords, hash01(seed * 6.1 + 0.9));
    if (spec.script === 'simp') spec.inscription = undefined; // the date formulas are written in traditional characters
  }
  return spec;
}

/** A sign of a given type for a shop, whatever the rules above would pick (workshop, tests). */
export function signOfType(src: SignSource, seed: number, type: SignType, variant: string): SignSpec {
  const main = mainSign(src, seed);
  const sc0 = scriptOf(src.cn);
  const script: SignSpec['script'] = main?.script ?? (sc0 === 'mixed' ? 'trad' : sc0);
  const f = faces(type, variant, src, script, seed);
  return { type, variant, kind: src.kind, cn: src.cn, en: src.en, sub: src.sub, script, rtl: false, ...f, bg: src.bg, fg: src.fg, accent: src.band ?? '', age: 0.2 + 0.6 * hash01(seed * 3.3 + 1.1), lit: type === 'lightbox' || (type === 'vertical' && variant === 'box'), seed };
}

/** The other signs a shop carries, from its surveyed mounts and its trade. */
export function secondarySigns(src: SignSource, main: SignSpec | null, seed: number, o: { hasAwning: boolean; hasWalkway: boolean; open: boolean }): SignSpec[] {
  const out: SignSpec[] = [];
  const mounts = new Set((src.signMount ?? 'inner').split('+'));
  const base = (type: SignType, variant: string, s: number): SignSpec => {
    const script = main?.script ?? 'none';
    const f = faces(type, variant, src, script, s);
    return { type, variant, kind: src.kind, cn: src.cn, en: src.en, sub: src.sub, script, rtl: false, ...f, bg: src.bg, fg: src.fg, accent: src.band ?? '', age: 0.2 + 0.6 * hash01(s * 3.3 + 1.1), lit: false, seed: s };
  };
  if (main && main.type !== 'banner') {
    if (mounts.has('blade')) {
      const box = main.lit || main.type === 'lightbox' || (main.type !== 'carved' && hash01(seed * 8.3) < 0.55);
      const v = base('vertical', box ? 'box' : 'board', seed + 11);
      v.lit = box;
      out.push(v);
    }
    if (mounts.has('awning') && o.hasAwning) out.push(base('valance', '', seed + 23));
    // name down the five-foot-way column: the old trades with a Chinese name
    if (o.hasWalkway && src.cn && Array.from(src.cn).length <= 6 && (main.type === 'carved' || (OLD_TRADE.has(src.kind) && hash01(seed * 6.7) < 0.5))) {
      const p = base('pillar', main.script === 'simp' && hash01(seed * 2.9) < 0.4 ? 'tile' : 'paint', seed + 37);
      p.age = 0.5 + 0.45 * hash01(seed * 1.7);
      out.push(p);
    } else if (o.hasWalkway && hash01(seed * 4.1 + 0.2) < 0.35) out.push(base('pillar', 'plaque', seed + 41));
  }
  if (o.open && src.kind !== 'office') {
    out.push(base('small', 'hours', seed + 53));
    if (hash01(seed * 5.9 + 0.4) < 0.6) out.push(base('small', 'stickers', seed + 59));
    if (/provision|bak kwa|bakery|souvenir|eating house|eatery|convenience|medical hall|tea/.test(src.kind) && hash01(seed * 3.1 + 0.8) < 0.7) out.push(base('small', 'price', seed + 61));
  } else if (src.kind === 'closed') out.push(base('small', 'closed', seed + 67));
  return out;
}
