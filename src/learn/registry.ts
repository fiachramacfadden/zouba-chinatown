// Learnable-object registry: maps a thing in the world to what it teaches (an "inspect subject").
// Each kind is one small resolver; adding a new learnable kind = one function + its lexicon words.
import { LEX, type LexEntry } from './lexicon';
import { maxwellFoodStalls } from '../food/stalls';
import { hanOf } from './pinyin';

export type LearnKind = 'vehicle' | 'bus' | 'shop' | 'stall' | 'tree' | 'sign' | 'signal' | 'crossing' | 'busstop' | 'taxistand' | 'landmark' | 'mrt' | 'person';

export interface Phrase {
  hz: string;
  py: string;
  en: string;
}

export interface InspectSubject {
  /** stable id of the thing (for "same target" checks) */
  key: string;
  kind: LearnKind;
  /** small line above the phrase, e.g. "Vehicle · ComfortDelGro taxi" */
  kicker: string;
  /** what you are looking at, in Mandarin */
  phrase: Phrase;
  /** lexicon ids shown in the phrase (taught by seeing the label) */
  phraseIds: string[];
  /** further lexicon words on the card (taught when the card is opened) */
  moreIds: string[];
  /** one example sentence about this thing */
  example?: [string, string, string];
  /** a factual line about this exact thing (survey data, sign text...) */
  fact?: string;
  /** the real sign text, shown as-is (no pinyin unless known) */
  sign?: { cn?: string; en?: string; focus?: { c: string; py: string; en: string } };
  /** bus service number, for the "read the bus number" mission */
  busNo?: string;
}

const E = (id: string): LexEntry => {
  const e = LEX[id];
  if (!e) throw new Error(`lexicon entry ${id} missing`);
  return e;
};

/** Join entries into one phrase (hanzi run together, pinyin spaced). */
function compose(ids: string[], en: string): Phrase {
  return { hz: ids.map((i) => E(i).hz).join(''), py: ids.map((i) => E(i).py).join(' '), en };
}

/** 一 before a measure word: yí before a 4th tone, yì otherwise. */
function yi(mwId: string) {
  const t = E(mwId).py.normalize('NFD');
  return /̀/.test(t) ? 'yí' : 'yì';
}

/** "这是一 + MW + X。" about the thing in front of you. */
function thisIsA(mwId: string, hz: string, py: string, en: string): [string, string, string] {
  const m = E(mwId);
  return [`这是一${m.hz}${hz}。`, `zhè shì ${yi(mwId)} ${m.py} ${py}.`, `This is ${en}.`];
}
const article = (en: string) => (/^[aeiou]/i.test(en) ? `an ${en}` : `a ${en}`);

// ---------------------------------------------------------------- colours

export type ColourId = 'hongse' | 'lanse' | 'huangse' | 'lvse' | 'baise' | 'heise' | 'huise' | 'yinse' | 'zise' | 'chengse' | 'fenhongse';
const COLOUR_EN: Record<ColourId, string> = { hongse: 'red', lanse: 'blue', huangse: 'yellow', lvse: 'green', baise: 'white', heise: 'black', huise: 'grey', yinse: 'silver', zise: 'purple', chengse: 'orange', fenhongse: 'pink' };

/** Name a paint colour (hex) the way a person would. */
export function colourOf(hex?: string | null): ColourId | null {
  if (!hex || !/^#?[0-9a-f]{6}$/i.test(hex)) return null;
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
  if (s < 0.18 || max - min < 0.08) return l > 0.88 ? 'baise' : l > 0.62 ? 'yinse' : l > 0.16 ? 'huise' : 'heise';
  if (l < 0.1) return 'heise';
  let h = 0;
  if (max === r) h = ((g - b) / (max - min)) % 6;
  else if (max === g) h = (b - r) / (max - min) + 2;
  else h = (r - g) / (max - min) + 4;
  h = (h * 60 + 360) % 360;
  if (h < 18 || h >= 345) return l > 0.75 ? 'fenhongse' : 'hongse';
  if (h < 42) return 'chengse';
  if (h < 70) return 'huangse';
  if (h < 170) return 'lvse';
  if (h < 260) return 'lanse';
  if (h < 320) return 'zise';
  return 'fenhongse';
}

// ---------------------------------------------------------------- vehicles

export interface VehicleInfo {
  key: string;
  /** fleet kind: sedan, suv, taxi, premium, hatch, mpv, van, lorry, exotic; or police / sports */
  type: string;
  color?: string | null;
  livery?: string;
  plate?: string;
  name?: string;
}

const TAXI_LIVERY: Record<string, { colour: ColourId; who: string }> = {
  cdg: { colour: 'lanse', who: 'ComfortDelGro taxi' },
  cdg_yellow: { colour: 'huangse', who: 'CityCab taxi' },
};

export function vehicleSubject(v: VehicleInfo): InspectSubject {
  let typeId = 'che';
  let typeEn = 'car';
  let kicker = 'Car';
  const more: string[] = ['liang', 'kaiche', 'siji'];
  let colour = colourOf(v.color);
  if (v.type === 'taxi') {
    typeId = 'chuzuche';
    typeEn = 'taxi';
    const tl = v.livery ? TAXI_LIVERY[v.livery] : undefined;
    if (tl) colour = tl.colour;
    kicker = tl?.who ?? 'Taxi';
    more.unshift('deshi', 'chuzu');
  } else if (v.type === 'police') {
    typeId = 'jingche';
    typeEn = 'police car';
    kicker = 'Police car';
    more.unshift('jingcha');
    colour = null;
  } else if (v.type === 'lorry') {
    typeId = 'huoche';
    typeEn = 'lorry';
    kicker = 'Lorry';
    more.unshift('luoli');
  } else if (v.type === 'van') {
    typeId = 'mianbaoche';
    typeEn = 'van';
    kicker = 'Van';
  } else if (v.type === 'sports' || v.type === 'exotic') {
    typeId = 'paoche';
    typeEn = 'sports car';
    kicker = 'Sports car';
  } else {
    kicker = { suv: 'SUV', mpv: 'MPV', hatch: 'Hatchback', premium: 'Saloon', sedan: 'Saloon' }[v.type] ?? 'Car';
    more.unshift('qiche');
  }
  const ids = colour ? [colour, 'de', typeId] : [typeId];
  const en = colour ? `a ${COLOUR_EN[colour]} ${typeEn}` : article(typeEn);
  const ph = compose(ids, en);
  const ex = thisIsA('liang', ph.hz, ph.py, en.replace(/^an? /, (a) => a));
  return {
    key: v.key,
    kind: 'vehicle',
    kicker: v.plate ? `${kicker} · ${v.plate}` : kicker,
    phrase: ph,
    phraseIds: ids,
    moreIds: [...more, 'shangche', 'xiache', 'chepai'],
    example: ex,
  };
}

const BUS_NO: Record<string, string> = { '80': 'bus80', '61': 'bus61', '197': 'bus197', '961': 'bus961' };

export function busSubject(key: string, no: string | undefined, dest: string | undefined, double: boolean): InspectSubject {
  const typeId = double ? 'shuangceng' : 'bashi';
  const noId = no ? BUS_NO[no] : undefined;
  const ids = noId ? [noId, typeId] : [typeId];
  const en = noId ? `bus ${no}${double ? ' (a double-decker)' : ''}` : double ? 'a double-decker bus' : 'a bus';
  const ph = compose(ids, en);
  return {
    key,
    kind: 'bus',
    kicker: `SBS Transit bus${no ? ` · service ${no}` : ''}${dest ? ` to ${dest.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}` : ''}`,
    phrase: ph,
    phraseIds: ids,
    moreIds: [noId ? typeId : 'hao-number', 'gongjiaoche', 'bashizhan', 'hao-number', 'liang', 'shangche', 'xiache'].filter((x, i, a) => a.indexOf(x) === i && !ids.includes(x)),
    example: noId ? [`我坐${E(noId).hz}巴士。`, `wǒ zuò ${E(noId).py} bā shì.`, `I take bus ${no}.`] : thisIsA('liang', ph.hz, ph.py, en),
    busNo: no,
  };
}

// ---------------------------------------------------------------- shops

/** shop kind (shopfrontArt / shopfrontData) -> lexicon word for what the shop is */
export const SHOP_KIND_WORD: Record<string, string> = {
  'medical hall': 'zhongyaodian', tcm: 'zhongyaodian', souvenir: 'jinianpin', 'to let': 'chuzu', 'eating house': 'kafeidian', kopitiam: 'kafeidian',
  bakery: 'bingjia', convenience: 'bianlidian', 'money changer': 'huanqian', tailor: 'caifeng', provision: 'zahuodian', tea: 'chazhuang',
  'tea merchant': 'chazhuang', 'bak kwa': 'rougan', beauty: 'meirongyuan', salon: 'meirongyuan', spa: 'meirongyuan', 'religious goods': 'xiangzhudian',
  joss: 'xiangzhudian', association: 'huiguan', 'clan association': 'huiguan', jeweller: 'zhubaodian', goldsmith: 'jindian', pharmacy: 'yaofang',
  textiles: 'budian', hardware: 'wujindian', eatery: 'canguan', restaurant: 'canguan', japanese: 'canguan', 'dim sum': 'dianxin', 'chicken rice': 'jifan',
  cafe: 'kafeidian', bar: 'jiuba', pub: 'jiuba', hotel: 'jiudian', hostel: 'jiudian', clinic: 'zhensuo', dentist: 'zhensuo', closed: 'guanmen', retail: 'shangdian',
  gallery: 'shangdian', fitness: 'shangdian', dumplings: 'dianxin', 'medical': 'zhongyaodian',
};
const SHOP_KIND_EN: Record<string, string> = { closed: 'Closed shophouse', 'to let': 'Shophouse for rent', 'eating house': 'Kopitiam', kopitiam: 'Kopitiam', tcm: 'Medical hall' };

export function shopSubject(key: string, kind: string, cn?: string, en?: string, focus?: { c: string; py: string; en: string }): InspectSubject | null {
  if (kind === 'office' || kind === 'coworking') return null;
  const wid = SHOP_KIND_WORD[kind] ?? 'dian';
  const w = E(wid);
  const shopLike = w.mw === 'jia' || wid === 'dian';
  const kick = SHOP_KIND_EN[kind] ?? kind.replace(/\b\w/g, (c) => c.toUpperCase());
  let phrase: Phrase = { hz: w.hz, py: w.py, en: w.en };
  let ids = [wid];
  let example = w.ex;
  if (kind === 'closed') {
    phrase = compose(['dianwu'], 'a shophouse (closed now)');
    ids = ['dianwu'];
  } else if (shopLike) example = thisIsA('jia', w.hz, w.py, article(w.en));
  return {
    key,
    kind: 'shop',
    kicker: `Shop · ${en || kick}`,
    phrase,
    phraseIds: ids,
    moreIds: ['dian', 'jia', 'zhaopai', ...(kind === 'closed' ? ['guanmen', 'wujiaoji'] : ['mai', 'maidong', 'dianwu'])].filter((x) => !ids.includes(x)),
    example,
    sign: cn || en ? { cn, en, focus } : undefined,
  };
}

// ---------------------------------------------------------------- hawker stalls (Maxwell Food Centre)

export interface StallDef {
  id: string;
  /** Maxwell-local position: side -1 / +1 row, lz along the hall */
  side: -1 | 1;
  lz: number;
  cn: string;
  en: string;
  dishes: string[];
}

/** The eight hero stalls (singaporeWorld.ts stallConfigs: names and real menus) and what they teach. */
export const MAXWELL_STALLS: StallDef[] = [
  { id: 'tiantian', side: -1, lz: 22, cn: '天鲜海南鸡饭', en: 'Tian Xian Hainanese Chicken Rice', dishes: ['hainanjifan', 'jifan', 'ji'] },
  { id: 'kopi', side: -1, lz: 7.5, cn: '南洋传统老咖啡', en: 'Maxwell Nanyang Kopi & Kaya Toast', dishes: ['kafei', 'lacha', 'kayatusi', 'banshoudan'] },
  { id: 'porridge', side: -1, lz: -8.5, cn: '真正广东粥品', en: 'Zhen Zheng Cantonese Porridge', dishes: ['zhou', 'youtiao', 'yu'] },
  { id: 'oyster', side: -1, lz: -22.5, cn: '阿威福州蛎饼', en: 'Ah Wei Fuzhou Oyster Cake', dishes: ['libing', 'chunjuan', 'douhuashui'] },
  { id: 'roast', side: 1, lz: 22, cn: '福盛广式烧腊面', en: 'Fu Sheng Roast Duck & Noodle', dishes: ['shaoya', 'chashao', 'yuntunmian', 'shaorou'] },
  { id: 'hokkien', side: 1, lz: 7.5, cn: '海滨炒福建虾面·叻沙', en: 'Marina Shore Hokkien Mee & Laksa', dishes: ['fujianmian', 'lasha', 'luobogao', 'xia'] },
  { id: 'sugarcane', side: 1, lz: -8.5, cn: '兴兴鲜榨甘蔗·泰国椰子', en: 'Heng Heng Sugarcane & Fresh Coconut', dishes: ['ganzheshui', 'yezi', 'madishui'] },
  { id: 'fritters', side: 1, lz: -22.5, cn: '珍珠街传统五香贯肠', en: 'Chin Chew Street Heritage Fritters', dishes: ['wuxiang', 'chunjuan', 'doufu'] },
];

export function stallSubject(s: StallDef): InspectSubject {
  const main = E(s.dishes[0]);
  return {
    key: `stall-${s.id}`,
    kind: 'stall',
    kicker: `Hawker stall · ${s.en}`,
    phrase: { hz: main.hz, py: main.py, en: main.en },
    phraseIds: [s.dishes[0]],
    moreIds: [...s.dishes.slice(1), 'tanwei', 'laoban', 'dabao', 'haochi', 'shushizhongxin'],
    example: main.ex ?? [`老板，我要${main.hz}。`, `lǎo bǎn, wǒ yào ${main.py}.`, `Boss, I'd like ${main.en}.`],
    sign: { cn: s.cn, en: s.en },
  };
}

/**
 * Any other open stall in the hall (src/food/stalls.ts, built from the same layout as the boards):
 * its signature dish first (the top of its board), then the rest of the menu.
 */
export function foodStallSubject(fs: { id: string; cn?: string; en: string; menu: { dish: string }[] }): InspectSubject {
  const ids = fs.menu.map((m) => m.dish).filter((i) => LEX[i]);
  const main = E(ids[0]);
  return {
    key: `stall-${fs.id}`,
    kind: 'stall',
    kicker: `Hawker stall · ${fs.en}`,
    phrase: { hz: main.hz, py: main.py, en: main.en },
    phraseIds: [main.id],
    moreIds: [...ids.slice(1, 4), 'tanwei', 'laoban', 'dabao'],
    example: [`老板，我要${main.hz}。`, `lǎo bǎn, wǒ yào ${main.py}.`, `Boss, I'd like ${main.en}.`],
    sign: { cn: fs.cn ?? '', en: fs.en },
  };
}

// ---------------------------------------------------------------- trees (NParks survey species)

/** scientific name -> lexicon id, most specific first */
const TREE_SPECIES: [RegExp, string][] = [
  [/^Samanea/, 'yushu'],
  [/^Peltophorum/, 'dunzhumu'],
  [/^Plumeria/, 'jidanhua'],
  [/^Pterocarpus indicus/, 'zitan'],
  [/^Areca/, 'binglang'],
  [/^Roystonea/, 'wangzong'],
  [/^Delonix/, 'fenghuangmu'],
  [/^Lagerstroemia speciosa/, 'dahuaziwei'],
  [/^Lagerstroemia/, 'ziwei'],
  [/^Magnolia × alba/, 'bailan'],
  [/^Myristica/, 'roudoukou'],
  [/^Ficus religiosa/, 'putishu'],
  [/^Ficus/, 'rongshu'],
  [/^Mangifera/, 'mangguo'],
  [/^Tabebuia/, 'fenglingmu'],
  [/^Xanthostemon/, 'jinputao'],
  [/^Melaleuca/, 'baiqianceng'],
  [/^Terminalia catappa/, 'lanrenshu'],
  [/^Terminalia mantaly/, 'xiaoyelanren'],
  [/^Cratoxylum cochinchinense/, 'huangniumu'],
  [/^Cocos/, 'yezishu'],
  [/^(Adonidia|Bentinckia|Wodyetia|Drymophloeus|Brassiophoenix|Satakentia|Dictyosperma|Livistona|Calyptrocalyx|Actinorhytis|Archontophoenix|Washingtonia|Veitchia|Ptychosperma|Cyrtostachys|Dypsis|Pritchardia|Licuala|Elaeis|Caryota)/, 'zonglvshu'],
];

export function treeSpeciesId(scientific: string): string | null {
  for (const [re, id] of TREE_SPECIES) if (re.test(scientific)) return id;
  return null;
}

export interface TreeInfo {
  key: string;
  scientific: string;
  english: string;
  heightMin?: number | null;
  heightMax?: number | null;
  age?: number | null;
  heritage?: boolean;
}

export function treeSubject(t: TreeInfo): InspectSubject {
  const sid = treeSpeciesId(t.scientific);
  const name = t.english || t.scientific.split(' (')[0];
  const sci = t.scientific.replace(/\s+\(.*$/, '').replace(/\s+[A-Z][a-z]*\.?(\s|$).*$/, '');
  const bits = [`${name} (${sci})`];
  if (t.heightMin && t.heightMax) bits.push(`${t.heightMin}–${t.heightMax} m tall`);
  if (t.age) bits.push(`about ${t.age} years old`);
  const fact = `NParks survey: ${bits.join(' · ')}${t.heritage ? ' · Heritage Tree' : ''}`;
  if (sid) {
    const e = E(sid);
    return {
      key: t.key,
      kind: 'tree',
      kicker: `Tree · ${name}`,
      phrase: { hz: e.hz, py: e.py, en: e.en },
      phraseIds: [sid],
      moreIds: ['shu', 'ke', 'hua', 'yezi-leaf'].filter((x) => x !== sid),
      example: thisIsA('ke', e.hz, e.py, article(e.en)),
      fact,
    };
  }
  return {
    key: t.key,
    kind: 'tree',
    kicker: `Tree · ${name}`,
    phrase: { hz: '树', py: 'shù', en: `tree (this one is a ${name})` },
    phraseIds: ['shu'],
    moreIds: ['ke', 'hua', 'yezi-leaf', 'caodi'],
    example: thisIsA('ke', '树', 'shù', 'a tree'),
    fact,
  };
}

// ---------------------------------------------------------------- LTA signs, signals, crossings

/** LTA sign code -> phrase ids + English. Codes from public/data/open/traffic_signs.json. */
const SIGN_CODE: Record<string, { ids: string[]; en: string; more?: string[] }> = {
  '5001': { ids: ['ting'], en: 'stop', more: ['tingche'] },
  '1003': { ids: ['jinzhijinru'], en: 'no entry', more: ['jinzhi'] },
  '3124': { ids: ['jinzhijinru'], en: 'no entry (authorised vehicles only)', more: ['jinzhi'] },
  '3005': { ids: ['renxinghengdao'], en: 'pedestrian crossing', more: ['guomalu', 'xingren'] },
  '3439': { ids: ['renxinghengdao'], en: 'pedestrian crossing', more: ['guomalu', 'xingren'] },
  '2025': { ids: ['renxinghengdao'], en: 'pedestrian crossing ahead', more: ['manxing'] },
  '2053': { ids: ['banmaxian'], en: 'raised zebra crossing ahead', more: ['renxinghengdao', 'manxing'] },
  '1014': { ids: ['jinzhi', 'guomalu'], en: 'no crossing here', more: ['renxinghengdao'] },
  '3006': { ids: ['danxingdao'], en: 'one-way street', more: ['zuozhuan'] },
  '3080': { ids: ['danxingdao'], en: 'one-way street', more: ['youzhuan'] },
  '5005': { ids: ['zuozhuan'], en: 'turn left' },
  '5006': { ids: ['youzhuan'], en: 'turn right' },
  '5007': { ids: ['kaozuo'], en: 'keep left' },
  '3012': { ids: ['tingchechang'], en: 'car park', more: ['tingche'] },
  '1004': { ids: ['xiansu'], en: 'speed limit', more: ['manxing'] },
  '1007': { ids: ['xiangao'], en: 'height limit' },
  '3008': { ids: ['diaotou'], en: 'U-turn' },
  '5002': { ids: ['ranglu'], en: 'give way' },
  '3010': { ids: ['deshizhan'], en: 'taxi stand', more: ['deshi', 'chuzuche'] },
  '2043': { ids: ['manxing'], en: 'slow down' },
  '2036': { ids: ['jiansudai'], en: 'road hump ahead', more: ['manxing'] },
  '1001': { ids: ['jinzhi', 'youzhuan'], en: 'no right turn' },
  '1002': { ids: ['jinzhi', 'zuozhuan'], en: 'no left turn' },
  '1008': { ids: ['jinzhi', 'tingche'], en: 'no waiting' },
  '1009': { ids: ['jinzhi', 'tingche'], en: 'no stopping' },
};
const STREET_NAME_CODES = new Set(['6001', '6002', '6003', '6004']);

export function signCodeOf(desc: string) {
  return /\[(\d+)\]/.exec(desc)?.[1] ?? null;
}
export const signIsLearnable = (desc: string) => {
  const c = signCodeOf(desc);
  return !!c && (!!SIGN_CODE[c] || STREET_NAME_CODES.has(c));
};

export function signSubject(key: string, desc: string, streetId: string | null): InspectSubject | null {
  const code = signCodeOf(desc);
  if (!code) return null;
  if (STREET_NAME_CODES.has(code)) {
    if (!streetId) {
      return { key, kind: 'sign', kicker: 'LTA street name plate', phrase: compose(['lupai'], 'street sign'), phraseIds: ['lupai'], moreIds: ['lu', 'jie'], example: ['这是路牌。', 'zhè shì lù pái.', 'This is a street sign.'] };
    }
    const s = E(streetId);
    return {
      key,
      kind: 'sign',
      kicker: `Street name plate · ${s.en}`,
      phrase: { hz: s.hz, py: s.py, en: s.en },
      phraseIds: [streetId],
      moreIds: ['lupai', s.hz.endsWith('街') ? 'jie' : 'lu', 'zai'],
      example: [`我在${s.hz}。`, `wǒ zài ${s.py}.`, `I'm on ${s.en}.`],
      fact: s.lit ? `The name: ${s.lit}.` : undefined,
    };
  }
  const d = SIGN_CODE[code];
  if (!d) return null;
  const ph = compose(d.ids, d.en);
  return {
    key,
    kind: 'sign',
    kicker: `LTA road sign · ${desc.replace(/\s*\[\d+\]$/, '')}`,
    phrase: ph,
    phraseIds: d.ids,
    moreIds: [...(d.more ?? []), 'lupai'].filter((x) => !d.ids.includes(x)),
    example: E(d.ids[d.ids.length - 1]).ex,
  };
}

export function signalSubject(key: string, type: string): InspectSubject {
  const ped = /pedestrian/i.test(type);
  return {
    key,
    kind: 'signal',
    kicker: `Traffic signal · ${type}`,
    phrase: compose(['honglvdeng'], 'traffic lights'),
    phraseIds: ['honglvdeng'],
    moreIds: ped ? ['hongdeng', 'lvdeng', 'xingren', 'guomalu'] : ['hongdeng', 'lvdeng', 'ting', 'youzhuan'],
    example: E('honglvdeng').ex,
  };
}

export function crossingSubject(key: string): InspectSubject {
  return {
    key,
    kind: 'crossing',
    kicker: 'Pedestrian crossing',
    phrase: compose(['renxinghengdao'], 'pedestrian crossing'),
    phraseIds: ['renxinghengdao'],
    moreIds: ['guomalu', 'xingren', 'banmaxian', 'honglvdeng'],
    example: E('malu').ex,
  };
}

/** Services at the two South Bridge Rd stops in the game (transit.ts CHINATOWN_ROUTES). */
const STOP_SERVICES: Record<string, string[]> = { '05049': ['80', '61', '197', '961'], '05069': ['80', '61', '197', '961'] };

export function busStopSubject(key: string, code: string): InspectSubject {
  const svc = STOP_SERVICES[code];
  return {
    key,
    kind: 'busstop',
    kicker: `Bus stop · LTA ${code}`,
    phrase: compose(['bashizhan'], 'bus stop'),
    phraseIds: ['bashizhan'],
    moreIds: ['dengche', 'bashi', 'gongjiaochezhan', 'zhan-station', 'hao-number', 'shangche'],
    example: E('bashizhan').ex,
    fact: svc ? `Buses here: ${svc.join(', ')}. Say the number + 号: 八十号 is bus 80.` : 'This is a bus stop: this is where you wait for the bus.',
  };
}

export function taxiStandSubject(key: string, desc: string, lots: number): InspectSubject {
  return {
    key,
    kind: 'taxistand',
    kicker: `Taxi stand · ${desc.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}`,
    phrase: compose(['deshizhan'], 'taxi stand'),
    phraseIds: ['deshizhan'],
    moreIds: ['deshi', 'chuzuche', 'dengche'],
    example: ['我在德士站等车。', 'wǒ zài dé shì zhàn děng chē.', "I'm waiting at the taxi stand."],
    fact: lots ? `Room for ${lots} taxi${lots > 1 ? 's' : ''}.` : undefined,
  };
}

// ---------------------------------------------------------------- landmarks

export const LANDMARK_WORDS: Record<string, { ids: string[]; more: string[]; kicker: string }> = {
  'landmark-temple': { ids: ['foyasi'], more: ['si', 'miao', 'zuo-mw', 'denglong'], kicker: 'Landmark · Buddha Tooth Relic Temple' },
  'landmark-mariamman': { ids: ['mariamman'], more: ['miao', 'zuo-mw'], kicker: 'Landmark · Sri Mariamman Temple' },
  'landmark-jamae-mosque': { ids: ['jiamei'], more: ['huijiaotang', 'qingzhensi'], kicker: 'Landmark · Jamae Mosque' },
  'landmark-pagoda': { ids: ['st-pagoda-street'], more: ['baota', 'denglong', 'niucheshui', 'jinianpin'], kicker: 'Pagoda Street · Chinatown market' },
  'landmark-peoples-park': { ids: ['zhenzhufang'], more: ['dalou', 'zuo-mw'], kicker: "Landmark · People's Park Complex" },
  maxwell: { ids: ['shushizhongxin'], more: ['maishiwei', 'tanwei', 'jifan', 'dabao'], kicker: 'Maxwell Food Centre · 麦士威熟食中心' },
  shophouses: { ids: ['dianwu'], more: ['wujiaoji', 'niucheshui'], kicker: 'Shophouses' },
};

export function landmarkSubject(id: string, key = id): InspectSubject | null {
  const d = LANDMARK_WORDS[id];
  if (!d) return null;
  const e = E(d.ids[0]);
  return { key, kind: 'landmark', kicker: d.kicker, phrase: { hz: e.hz, py: e.py, en: e.en }, phraseIds: d.ids, moreIds: d.more, example: e.ex ?? (e.mw ? thisIsA(e.mw, e.hz, e.py, e.en) : undefined), fact: e.sg };
}

export function mrtSubject(key: string, station: string, exit: string): InspectSubject {
  const maxwell = /MAXWELL/.test(station);
  const ids = maxwell ? ['maishiwei', 'ditiezhan'] : ['ditiezhan'];
  const name = station.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/Mrt/, 'MRT');
  return {
    key,
    kind: 'mrt',
    kicker: `${name} · ${exit}`,
    phrase: compose(ids, maxwell ? 'Maxwell MRT station' : 'MRT station'),
    phraseIds: ids,
    moreIds: ['ditie', 'zhan-station', 'menkou'],
    example: E('ditiezhan').ex,
  };
}

// ---------------------------------------------------------------- people

export function personSubject(key: string, name: string, archetype: string | undefined, female: boolean, hour: number): InspectSubject {
  const elder = archetype === 'uncle' || archetype === 'auntie';
  const timeId = hour < 12 ? 'zaoshanghao' : hour < 18 ? 'xiawuhao' : 'wanshanghao';
  if (elder) {
    const kinId = female ? 'ayi' : 'shushu';
    const k = E(kinId);
    return {
      key,
      kind: 'person',
      kicker: `${name} · ${female ? 'an auntie' : 'an uncle'}`,
      phrase: { hz: `${k.hz}好`, py: `${k.py} hǎo`, en: `hello, ${female ? 'auntie' : 'uncle'}` },
      phraseIds: [kinId],
      moreIds: [female ? 'andi' : 'ange', 'nihao', 'ninhao', timeId, 'chifanlema'],
      example: [`${k.hz}，${E(timeId).hz}！`, `${k.py}, ${E(timeId).py}!`, `${E(timeId).en[0].toUpperCase()}${E(timeId).en.slice(1)}, ${female ? 'auntie' : 'uncle'}!`],
      fact: 'Greet older people by what they are to you, then 好: 阿姨好, 叔叔好.',
    };
  }
  const kid = archetype === 'student' || archetype === 'studentF';
  const tourist = archetype === 'tourist' || archetype === 'touristF';
  return {
    key,
    kind: 'person',
    kicker: `${name}${tourist ? ' · a tourist' : kid ? ' · a student' : ''}`,
    phrase: compose(['nihao'], 'hello'),
    phraseIds: ['nihao'],
    moreIds: [timeId, tourist ? 'youke' : 'pengyou', 'buhaoyisi', 'zaijian', 'ren'],
    example: ['你好！你吃饭了吗？', 'nǐ hǎo! nǐ chī fàn le ma?', 'Hi! Have you eaten?'],
  };
}

// ---------------------------------------------------------------- validation support

/** Every lexicon id the resolvers can point at (scripts/validate-lexicon.ts checks they exist). */
export function registryTargets(): string[] {
  const s = new Set<string>([
    'che', 'qiche', 'chuzuche', 'deshi', 'chuzu', 'jingche', 'jingcha', 'huoche', 'luoli', 'mianbaoche', 'paoche', 'liang', 'kaiche', 'siji', 'shangche', 'xiache', 'chepai', 'de',
    'bashi', 'shuangceng', 'gongjiaoche', 'bashizhan', 'hao-number', 'dengche', 'zhan-station', 'deshizhan', 'lupai', 'lu', 'jie', 'zai',
    'honglvdeng', 'hongdeng', 'lvdeng', 'xingren', 'guomalu', 'ting', 'youzhuan', 'renxinghengdao', 'banmaxian', 'malu',
    'dian', 'jia', 'zhaopai', 'mai', 'maidong', 'dianwu', 'guanmen', 'wujiaoji', 'shu', 'ke', 'hua', 'yezi-leaf', 'caodi',
    'tanwei', 'laoban', 'dabao', 'haochi', 'shushizhongxin', 'ditiezhan', 'ditie', 'menkou', 'maishiwei',
    'ayi', 'shushu', 'andi', 'ange', 'nihao', 'ninhao', 'zaoshanghao', 'xiawuhao', 'wanshanghao', 'chifanlema', 'youke', 'pengyou', 'buhaoyisi', 'zaijian', 'ren',
    ...Object.keys(COLOUR_EN), ...Object.values(BUS_NO), ...Object.values(SHOP_KIND_WORD), ...TREE_SPECIES.map((t) => t[1]),
    ...MAXWELL_STALLS.flatMap((s) => s.dishes),
    ...maxwellFoodStalls().flatMap((s) => s.menu.map((m) => m.dish)),
  ]);
  for (const d of Object.values(SIGN_CODE)) [...d.ids, ...(d.more ?? [])].forEach((i) => s.add(i));
  for (const d of Object.values(LANDMARK_WORDS)) [...d.ids, ...d.more].forEach((i) => s.add(i));
  return [...s];
}

/** Every headword the subject teaches (phrase first). */
export const subjectIds = (s: InspectSubject) => [...s.phraseIds, ...s.moreIds.filter((i) => !s.phraseIds.includes(i))];
export const phraseHan = (s: InspectSubject) => hanOf(s.phrase.hz).length;
