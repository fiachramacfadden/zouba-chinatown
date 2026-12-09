// Every counter in the world you can order food at: all open stalls in Maxwell Food Centre (from the
// same layout the hall is built from, so the menu is the board above the counter) and the kopitiams
// (coffee shops) in the shophouses. Pure data: no three.js, no DOM.
import { maxwellLocalToWorldXZ } from '../game/chinatownGps';
import { maxwellStallLayout, type MaxwellUnit } from '../game/maxwellStalls';
import type { Cuisine, StallDef } from '../game/hawkerArt';
import { LEX } from '../learn/lexicon';
import { DRINK_BOARDS, drinkBoardOf, KOPITIAM_DISHES, KOPITIAM_DRINKS } from './boards';
import { BOARD_DISH } from './dishes';

export interface MenuItem {
  /** lexicon id of the dish */
  dish: string;
  /** price in cents */
  cents: number;
  /** the label as printed on the board */
  label: string;
  /** the dish as painted on the stall's board (hawkerArt.paintDish), for the menu's small picture */
  art?: string;
}

export interface FoodStall {
  /** stable id: 'tiantian', 'mx-14', 'kopitiam-203' */
  id: string;
  cn?: string;
  en: string;
  unit?: string;
  cuisine: Cuisine | 'kopitiam';
  /** where you stand to order (world x, z) and which way the counter faces */
  x: number;
  z: number;
  nx: number;
  nz: number;
  menu: MenuItem[];
  /** the hawker you talk to */
  owner: { female: boolean; call: string; py: string; en: string };
  /** a hero stall with its own invented name (Tian Xian, Zhen Zheng...) */
  real: boolean;
  /** board labels that are not dishes you can order (should be none; checked by the gate test) */
  unmapped: string[];
}

/** "$4.50" / "4.50" / "$10" -> 450 / 1000 cents */
export const parseCents = (p: string) => {
  const m = /(\d+)(?:\.(\d{1,2}))?/.exec(p);
  if (!m) return 0;
  return Number(m[1]) * 100 + (m[2] ? Number(m[2].padEnd(2, '0')) : 0);
};

const HERO_ID: Record<string, string> = {
  天鲜海南鸡饭: 'tiantian',
  南洋传统老咖啡: 'kopi',
  真正广东粥品: 'porridge',
  阿威福州蛎饼: 'oyster',
  福盛广式烧腊面: 'roast',
  '海滨炒福建虾面·叻沙': 'hokkien',
  '兴兴鲜榨甘蔗·泰国椰子': 'sugarcane',
  珍珠街传统五香虾饼: 'fritters',
};

function menuOf(def: StallDef): { menu: MenuItem[]; unmapped: string[] } {
  const rows: [string, string, string?][] = def.cuisine === 'drinks' ? DRINK_BOARDS[drinkBoardOf(def)].map(([l, p]) => [l, p]) : def.dishes.filter((d) => d[1]).map((d) => [d[1], d[2], d[0]]);
  const menu: MenuItem[] = [];
  const unmapped: string[] = [];
  for (const [label, price, art] of rows) {
    const id = BOARD_DISH[label.trim()] ?? (def.cuisine === 'drinks' ? DRINK_BOARDS[drinkBoardOf(def)].find((r) => r[0] === label)?.[2] : undefined);
    if (!id || !LEX[id]) {
      unmapped.push(label);
      continue;
    }
    if (menu.some((m) => m.dish === id)) continue;
    menu.push({ dish: id, cents: parseCents(price), label, art });
  }
  return { menu, unmapped };
}

// Uncles and aunties: Singapore customers call any hawker 老板 (boss) or 安哥 / 安娣.
const OWNER_F = { call: '安娣', py: 'ān dì', en: 'Auntie' };
const OWNER_M = { call: '安哥', py: 'ān gē', en: 'Uncle' };

function maxwellStall(u: MaxwellUnit, i: number): FoodStall | null {
  if (u.closed || u.provision) return null;
  const { menu, unmapped } = menuOf(u.def);
  if (!menu.length) return null;
  // You stand in the aisle ~1 m in front of the counter.
  const lx = u.row.frontX + u.row.facing * 1.0;
  const p = maxwellLocalToWorldXZ(lx, u.lz);
  const q = maxwellLocalToWorldXZ(lx + u.row.facing, u.lz);
  const nx = q.x - p.x;
  const nz = q.z - p.z;
  const female = u.hero ? u.hero.femaleCook : ((u.seed * 7) % 10) < 5;
  return {
    id: u.hero ? HERO_ID[u.hero.cnTitle] ?? `mx-${i}` : `mx-${i}`,
    cn: u.def.cn,
    en: u.def.en,
    unit: u.unit,
    cuisine: u.def.cuisine,
    x: p.x,
    z: p.z,
    nx,
    nz,
    menu,
    owner: { female, ...(female ? OWNER_F : OWNER_M) },
    real: Boolean(u.hero),
    unmapped,
  };
}

let maxwellCache: FoodStall[] | null = null;
/** All open Maxwell stalls with a menu. */
export function maxwellFoodStalls(): FoodStall[] {
  if (!maxwellCache) maxwellCache = maxwellStallLayout().map(maxwellStall).filter((s): s is FoodStall => !!s);
  return maxwellCache;
}

/** The menu inside every kopitiam: the drinks and dishes on its back-lit panel. */
export function kopitiamMenu(): { menu: MenuItem[]; unmapped: string[] } {
  const menu: MenuItem[] = [];
  const unmapped: string[] = [];
  for (const [cn, , price] of [...KOPITIAM_DRINKS, ...KOPITIAM_DISHES]) {
    const id = BOARD_DISH[cn];
    if (!id || !LEX[id]) unmapped.push(cn);
    else menu.push({ dish: id, cents: parseCents(price), label: cn });
  }
  return { menu, unmapped };
}

/** A kopitiam in a shophouse (sign position and outward normal), ordering at its counter from the five-foot way. */
export function kopitiamStall(signIdx: number, s: { x: number; z: number; nx: number; nz: number }, shop: { cn?: string; en?: string }): FoodStall {
  const { menu, unmapped } = kopitiamMenu();
  const female = signIdx % 2 === 0;
  return {
    id: `kopitiam-${signIdx}`,
    cn: shop.cn || '咖啡店',
    en: shop.en || 'Kopitiam',
    cuisine: 'kopitiam',
    x: s.x + s.nx * 1.6,
    z: s.z + s.nz * 1.6,
    nx: s.nx,
    nz: s.nz,
    menu,
    owner: { female, ...(female ? OWNER_F : OWNER_M) },
    real: Boolean(shop.cn || shop.en),
    unmapped,
  };
}

/** The signature dish: the first thing on the board. */
export const signatureOf = (s: FoodStall) => s.menu[0];
export const stallName = (s: FoodStall) => s.en || s.cn || 'Hawker stall';
