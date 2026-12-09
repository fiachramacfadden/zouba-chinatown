// Maxwell Food Centre's stalls as data (no three.js): the slot grid, the stall roster with each
// stall's signboard name and menu board, the eight named stalls, and which unit sells what. The
// hall builder (maxwellHall.ts) paints and builds exactly this; the ordering layer (src/food) reads
// it too, so every menu you can order from is the one on the board.
import type { DishKind, PropKind, SignStyle, StallDef } from './hawkerArt';

// ---- Layout constants (Maxwell-local metres; +lz = front entrance) ----
export const MX_FLOOR = 0.88;
export const MX_OUTER_FRONT = 11.5; // outer stall rows: |lx| 11.5..14.5, facing the aisle
export const MX_OUTER_BACK = 14.5;
export const MX_INNER_FRONT = 3.5; // central back-to-back block: |lx| < 3.5
export const MX_ROW_START = 1.6; // cross aisle |lz| < 1.6
export const MX_ROW_END = 33.0;
// 13 units per half-row x 2 halves x 4 rows = 104 units (NEA lists 103 stalls at Maxwell,
// public/data/open/hawker_centres.json); each unit about 2.4 m wide, the same rows as before
export const MX_SLOT_W = (MX_ROW_END - MX_ROW_START) / 13;

export function maxwellStallSlotCenters(): number[] {
  const out: number[] = [];
  for (let c = MX_ROW_START + MX_SLOT_W / 2; c + MX_SLOT_W / 2 <= MX_ROW_END + 0.01; c += MX_SLOT_W) out.push(c);
  return out;
}

export function snapMaxwellStallLz(lz: number): number {
  const slots = maxwellStallSlotCenters();
  const sgn = lz < 0 ? -1 : 1;
  let best = slots[0];
  for (const s of slots) if (Math.abs(s - Math.abs(lz)) < Math.abs(best - Math.abs(lz))) best = s;
  return sgn * best;
}

/** Same LCG as hawkerArt.rand (kept here so this module has no three.js import). */
function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A named ("hero") stall: invented name, unit and menu. */
export interface MaxwellStallConfig {
  side: -1 | 1;
  lz: number;
  unit: string;
  cnTitle: string;
  enTitle: string;
  dishes: string[];
  bgHex: string;
  accentHex: string;
  textHex: string;
  showcaseKind: string;
  femaleCook: boolean;
}

// ------------------------------------------------------------------
// Stall roster: a realistic Singapore hawker-centre mix. Of the open stalls
// (heroes included) roughly 55% Chinese, 15% Malay/Muslim, 10% Indian and 20%
// drinks / desserts / Western. Every stall gets its own sign layout, palette,
// typography, menu photos and counter props.
// ------------------------------------------------------------------
type D = [DishKind, string, string];
const S = (
  cuisine: StallDef['cuisine'],
  style: SignStyle,
  cn: string | undefined,
  en: string,
  bg: string,
  fg: string,
  accent: string,
  props: PropKind,
  dishes: D[],
  extra: Partial<StallDef> = {}
): StallDef => ({ cuisine, style, cn, en, bg, fg, accent, props, dishes, ...extra });

const HEI = '"Arial Black","Helvetica Neue",Arial,sans-serif';
const COND = '"Avenir Next Condensed","Arial Narrow",Arial,sans-serif';
const FUT = 'Futura,"Avenir Next","Trebuchet MS",sans-serif';
const GEO = 'Georgia,"Times New Roman",serif';
const TRE = '"Trebuchet MS","Avenir Next",Arial,sans-serif';
const IMP = 'Impact,"Arial Black",sans-serif';

const CHINESE_STALLS: StallDef[] = [
  S('chinese', 'white_box', '阿明海南鸡饭', 'Ah Ming Hainanese Chicken Rice', '#c0392b', '#fff', '#f2c12e', 'chicken',
    [['chicken_rice', '白鸡饭', '$4.50'], ['roast_meat_rice', '烧鸡饭', '$4.50'], ['fish_soup', '例汤', '$1.50'], ['chicken_rice', '油饭', '$1.00']]),
  S('chinese', 'cn_classic', '锦记炒粿条', 'Kim Kee Fried Kway Teow', '#1f3a5f', '#ffffff', '#ffd24a', 'wok',
    [['char_kway_teow', '炒粿条', '$4.00'], ['fried_rice', '炒饭', '$4.50'], ['carrot_cake_black', '菜头粿', '$4.00'], ['mee_goreng', '炒面', '$4.00']], { font: 'kai' }),
  S('chinese', 'photo_band', '潮州鱼圆面', 'Teochew Fishball Noodle', '#101820', '#ffffff', '#e8b62c', 'noodle',
    [['fishball_mee', '鱼圆面', '$4.00'], ['fish_soup', '鱼圆汤', '$4.00'], ['bak_chor_mee', '肉脞面', '$4.50']], { latin: COND, sub: 'Mee Pok · Mee Kia · Kway Teow · Bee Hoon' }),
  S('chinese', 'side_photo', '香港云吞面', 'Hong Kong Wanton Mee', '#8e1b1b', '#ffe9a8', '#ffffff', 'noodle',
    [['wanton_mee', '叉烧云吞面', '$4.50'], ['ban_mian', '水饺汤', '$5.00'], ['roast_meat_rice', '叉烧饭', '$4.50']], { font: 'song' }),
  S('chinese', 'cn_red_gold', '老街广东粥', 'Old Street Cantonese Porridge', '#7a1414', '#f6d36a', '#f6d36a', 'porridge',
    [['porridge', '鱼片粥', '$4.00'], ['porridge', '皮蛋瘦肉粥', '$4.00'], ['porridge', '猪杂粥', '$4.50'], ['fritters', '油条', '$1.20']], { font: 'song' }),
  S('chinese', 'white_box', '嘉庚薄饼', 'Kah Keng Popiah', '#1e7a3c', '#fff', '#e3402a', 'popiah',
    [['popiah', '薄饼', '$2.00'], ['rojak', '罗惹', '$4.00']], { font: 'kai' }),
  S('chinese', 'cn_classic', '和记菜头粿', 'Ho Kee Fried Carrot Cake', '#f2f2ee', '#c0281c', '#1a1a1a', 'wok',
    [['carrot_cake_white', '白菜头粿', '$3.50'], ['carrot_cake_black', '黑菜头粿', '$3.50'], ['orh_luak', '蚝煎', '$6.00']]),
  S('chinese', 'en_modern', '汕头罗惹', 'Swatow Rojak & Cuttlefish', '#1c1c1c', '#ffffff', '#ff8a2a', 'rojak',
    [['rojak', '罗惹', '$4.00'], ['popiah', '炸豆卜', '$3.00'], ['fritters', '油条', '$1.50']], { latin: FUT }),
  S('chinese', 'cn_classic', '加东叻沙', 'Katong-Style Laksa', '#e8711a', '#ffffff', '#3a1a0a', 'noodle',
    [['laksa', '叻沙', '$4.50'], ['curry_noodle', '咖喱鸡面', '$5.00'], ['fritters', '鱼饼', '$1.50']], { font: 'hei' }),
  S('chinese', 'side_photo', '大大虾面', 'Big Prawn Noodle', '#b32222', '#ffffff', '#ffe066', 'noodle',
    [['prawn_mee', '虾面汤', '$5.00'], ['prawn_mee', '大虾面', '$8.00'], ['prawn_mee', '排骨虾面', '$7.00']]),
  S('chinese', 'photo_band', '大发肉脞面', 'Dai Fatt Bak Chor Mee', '#f3e2b8', '#3a1a0a', '#b0281c', 'noodle',
    [['bak_chor_mee', '肉脞面', '$5.00'], ['fishball_mee', '鱼圆汤', '$4.00'], ['bak_chor_mee', '鲍鱼面', '$10']], { latin: GEO }),
  S('chinese', 'white_box', '鲜鱼片汤', 'Fresh Sliced Fish Soup', '#1d5f8a', '#fff', '#f2c12e', 'soup_pot',
    [['fish_soup', '鱼片汤', '$5.00'], ['fish_soup', '鱼头米粉', '$6.00'], ['fish_soup', '双鱼汤', '$6.50'], ['fish_soup', '鱼片米粉', '$5.50']]),
  S('chinese', 'cn_classic', '经济杂菜饭', 'Economic Mixed Rice', '#2e7d32', '#ffffff', '#ffeb3b', 'trays',
    [['economic_rice', '一肉两菜', '$4.00'], ['economic_rice', '两肉一菜', '$4.80'], ['braised_duck', '卤蛋', '$0.80']]),
  S('chinese', 'cn_red_gold', '明记烧腊', 'Ming Kee Roast Meat', '#4a0d0d', '#f4c542', '#f4c542', 'chicken',
    [['roast_meat_rice', '叉烧饭', '$4.50'], ['roast_meat_rice', '烧肉饭', '$5.00'], ['roast_meat_rice', '双拼饭', '$6.00'], ['wanton_mee', '烧腊面', '$5.00']], { font: 'kai' }),
  S('chinese', 'side_photo', '潮州卤鸭', 'Teochew Braised Duck', '#5d3a1a', '#fff3c4', '#ffd166', 'chicken',
    [['braised_duck', '卤鸭饭', '$5.00'], ['kway_chap', '粿汁', '$4.50'], ['braised_duck', '卤蛋', '$0.80'], ['porridge', '白粥', '$1.00']], { font: 'song' }),
  S('chinese', 'photo_band', '客家酿豆腐', 'Hakka Yong Tau Foo', '#0e6b5c', '#ffffff', '#ffd54a', 'trays',
    [['yong_tau_foo', '酿豆腐', '$5.00'], ['laksa', '叻沙酿豆腐', '$5.50']], { latin: TRE, sub: 'Choose any 6 pieces · Soup or Dry · Bee Hoon / Mee / Rice' }),
  S('chinese', 'cn_classic', '福建炒虾面', 'Hokkien Fried Prawn Mee', '#f6c90e', '#7a1010', '#1a1a1a', 'wok',
    [['hokkien_mee', '福建虾面', '$5.00'], ['carrot_cake_black', '菜头粿', '$4.00'], ['fried_rice', '炒饭', '$4.50']], { font: 'hei' }),
  S('chinese', 'white_box', '传统水粿', 'Traditional Chwee Kueh', '#6d4c41', '#fff', '#ff7043', 'steamer',
    [['chwee_kueh', '水粿', '$2.00'], ['chee_cheong_fun', '猪肠粉', '$3.00']], { font: 'kai' }),
  S('chinese', 'en_modern', '煮炒', 'Zi Char · Fried Rice & Hor Fun', '#0b1d33', '#ffffff', '#ffcf3a', 'wok',
    [['fried_rice', '扬州炒饭', '$5.00'], ['char_kway_teow', '滑蛋河粉', '$5.50'], ['fried_rice', '虾仁炒饭', '$6.50'], ['economic_rice', '咕噜肉饭', '$6.00']], { latin: HEI }),
  S('chinese', 'side_photo', '港式猪肠粉', 'HK Chee Cheong Fun', '#fdf6e3', '#b3261e', '#1a1a1a', 'steamer',
    [['chee_cheong_fun', '猪肠粉', '$3.00'], ['chee_cheong_fun', '叉烧肠粉', '$4.00'], ['chee_cheong_fun', '鲜虾肠粉', '$4.50'], ['porridge', '粥', '$3.50']], { font: 'song' }),
  S('chinese', 'cn_classic', '咖喱鸡面', 'Curry Chicken Noodle', '#d68910', '#ffffff', '#3a1a0a', 'soup_pot',
    [['curry_noodle', '咖喱鸡面', '$5.00'], ['curry_noodle', '咖喱鸡米粉', '$5.00'], ['curry_noodle', '咖喱鸡饭', '$5.50']]),
  S('chinese', 'photo_band', '手工板面', 'Handmade Ban Mian', '#2b2b2b', '#ffffff', '#e74c3c', 'noodle',
    [['ban_mian', '板面', '$4.50'], ['ban_mian', '面片', '$4.50'], ['bak_chor_mee', '干捞板面', '$5.00'], ['ban_mian', '鱼片板面', '$6.00']], { latin: IMP }),
  S('chinese', 'cn_red_gold', '粿汁', 'Kway Chap · Braised Pork', '#3e2723', '#ffd54f', '#ffd54f', 'soup_pot',
    [['kway_chap', '粿汁', '$4.50'], ['braised_duck', '卤肉', '$4.00'], ['braised_duck', '卤蛋', '$0.80']], { font: 'kai' }),
  S('chinese', 'white_box', '亚发蚝煎', 'Ah Huat Oyster Omelette', '#e67e22', '#fff', '#2c3e50', 'wok',
    [['orh_luak', '蚝煎', '$6.00'], ['carrot_cake_white', '菜头粿', '$4.00'], ['char_kway_teow', '炒粿条', '$4.00']]),
  S('chinese', 'side_photo', '炸鸡翅', 'Fried Chicken Wings · Ngoh Hiang', '#7b241c', '#ffffff', '#f7dc6f', 'oyster',
    [['fritters', '五香', '$5.00'], ['fritters', '炸鸡翅', '$1.80'], ['fritters', '虾饼', '$2.50'], ['rojak', '综合拼盘', '$8.00']]),
  S('chinese', 'cn_classic', '素食', 'Vegetarian Bee Hoon', '#3d8b37', '#ffffff', '#fff59d', 'trays',
    [['economic_rice', '素杂菜饭', '$3.50'], ['mee_goreng', '素炒米粉', '$2.50'], ['fried_rice', '素炒饭', '$3.50'], ['laksa', '素叻沙', '$4.00']], { font: 'kai' }),
];

const MALAY_STALLS: StallDef[] = [
  S('malay', 'halal_green', undefined, 'Nasi Lemak Ayam Taliwang', '#0b5d32', '#ffffff', '#ffd34d', 'padang',
    [['nasi_lemak', 'Nasi Lemak Ayam', '$5.50'], ['nasi_lemak', 'Nasi Lemak Biasa', '$3.50'], ['ayam_penyet', 'Ayam Goreng', '$3.00'], ['satay', 'Otah', '$1.50']], { latin: GEO, sub: 'Sambal Pedas · Ikan Bilis · Telur Mata', halal: true }),
  S('malay', 'malay_banner', undefined, 'Mee Rebus · Mee Soto', '#1a4d2e', '#ffffff', '#f5c542', 'soup_pot',
    [['mee_rebus', 'Mee Rebus', '$4.00'], ['mee_soto', 'Mee Soto', '$4.00'], ['mee_siam', 'Mee Siam', '$4.00']], { latin: IMP, sub: 'Warung Makcik Siti · Sejak 1987', halal: true }),
  S('malay', 'halal_green', undefined, 'Nasi Padang Minang', '#7b1e1e', '#fff4d6', '#f2b134', 'padang',
    [['nasi_padang', 'Nasi Padang', '$5.00'], ['nasi_padang', 'Rendang Daging', '$3.00'], ['ayam_penyet', 'Ayam Bakar', '$3.00']], { latin: GEO, sub: 'Masakan Padang Asli', halal: true }),
  S('malay', 'malay_banner', undefined, 'Satay Ayam · Kambing', '#2a1a0e', '#ffd9a0', '#e8b04a', 'satay',
    [['satay', 'Satay Ayam', '$8.00'], ['satay', 'Satay Kambing', '$10'], ['satay', 'Satay Daging', '$9.00'], ['satay', 'Ketupat', '$0.80']], { latin: HEI, sub: 'Bakar Arang · Kuah Kacang Istimewa', halal: true }),
  S('malay', 'photo_band', undefined, 'Mee Goreng · Nasi Goreng', '#0f6b3c', '#ffffff', '#ffe082', 'wok',
    [['mee_goreng', 'Mee Goreng', '$4.50'], ['fried_rice', 'Nasi Goreng Kampung', '$5.00'], ['mee_goreng', 'Maggi Goreng', '$4.50'], ['nasi_lemak', 'Telur Dadar', '$1.00']], { latin: COND, sub: 'Kedai Makan Nur · Halal', halal: true }),
  S('malay', 'halal_green', undefined, 'Ayam Penyet Sambal', '#1f6f43', '#fff8e1', '#ff7043', 'grill',
    [['ayam_penyet', 'Ayam Penyet', '$6.00'], ['nasi_padang', 'Tahu Tempe', '$2.00'], ['nasi_lemak', 'Nasi Putih', '$1.00']], { latin: TRE, sub: 'Sambal Terasi Pedas Gila', halal: true }),
  S('malay', 'malay_banner', undefined, 'Roti John · Burger', '#0a3d62', '#ffffff', '#f6b93b', 'grill',
    [['roti_john', 'Roti John', '$5.00'], ['chicken_chop', 'Burger Ayam', '$4.00'], ['roti_john', 'Roti Bakar', '$2.00']], { latin: IMP, sub: 'Roti Panas · Sos Cili', halal: true }),
  S('malay', 'halal_green', undefined, 'Soto Ayam · Lontong', '#2d6a4f', '#ffffff', '#ffd166', 'soup_pot',
    [['mee_soto', 'Soto Ayam', '$4.50'], ['mee_rebus', 'Mee Rebus', '$4.00'], ['mee_soto', 'Begedil', '$1.00']], { latin: GEO, sub: 'Masakan Jawa · Kuah Panas', halal: true }),
  S('malay', 'photo_band', undefined, 'Nasi Ambeng · Lauk Pauk', '#145a32', '#ffffff', '#f4d03f', 'padang',
    [['nasi_padang', 'Nasi Ambeng', '$6.00'], ['ayam_penyet', 'Ayam Masak Merah', '$3.00'], ['nasi_padang', 'Begedil', '$1.00']], { latin: FUT, sub: 'Dapur Kampung · Halal', halal: true }),
];

const INDIAN_STALLS: StallDef[] = [
  S('indian', 'indian', undefined, 'Roti Prata · Murtabak', '#c0392b', '#ffffff', '#ffd54f', 'prata',
    [['prata', 'Prata Kosong', '$1.30'], ['prata', 'Prata Telur', '$1.90'], ['murtabak', 'Murtabak Chicken', '$7.00'], ['teh_tarik', 'Teh Tarik', '$1.70']], { latin: FUT, sub: 'பரோட்டா · முர்தபா', subFont: 'tamil', halal: true }),
  S('indian', 'indian_veg', undefined, 'Thosai · Vadai · Idli', '#1e6b3a', '#fffbe6', '#ffcc33', 'thosai',
    [['thosai', 'Masala Thosai', '$3.50'], ['thosai', 'Plain Thosai', '$2.00'], ['chapati', 'Chapati', '$2.50'], ['teh_tarik', 'Masala Tea', '$1.80']], { latin: GEO, sub: 'தோசை · வடை · இட்லி', subFont: 'tamil' }),
  S('indian', 'indian', undefined, 'Dum Briyani House', '#5b1a6b', '#fff5d6', '#f5b041', 'biryani',
    [['biryani', 'Chicken Briyani', '$6.50'], ['biryani', 'Mutton Briyani', '$8.00'], ['biryani', 'Fish Briyani', '$7.00']], { latin: GEO, sub: 'பிரியாணி', subFont: 'tamil', halal: true }),
  S('indian', 'indian', undefined, 'Indian Rojak · Teh Tarik', '#d35400', '#ffffff', '#fff176', 'trays',
    [['indian_rojak', 'Indian Rojak', '$5.00'], ['teh_tarik', 'Teh Tarik', '$1.70'], ['fritters', 'Vadai', '$1.00'], ['kopi', 'Kopi', '$1.50']], { latin: COND, sub: 'இந்திய ரோஜாக் · தேநீர்', subFont: 'tamil', halal: true }),
  S('indian', 'indian', undefined, 'Sup Kambing · Mutton Soup', '#4e342e', '#ffe0b2', '#ffab40', 'soup_pot',
    [['sup_kambing', 'Sup Kambing', '$7.00'], ['sup_kambing', 'Sup Tulang', '$8.00'], ['roti_john', 'French Loaf', '$1.00'], ['teh_tarik', 'Teh Halia', '$1.80']], { latin: HEI, sub: 'ஆட்டு சூப்', subFont: 'tamil', halal: true }),
  S('indian', 'indian_veg', undefined, 'Chapati · Vegetarian Curry', '#8d2a0b', '#fff8e1', '#ffca28', 'prata',
    [['chapati', 'Chapati', '$2.50'], ['thosai', 'Vegetable Curry', '$3.50'], ['chapati', 'Dhal', '$1.00'], ['teh_tarik', 'Teh Tarik', '$1.70']], { latin: GEO, sub: 'சப்பாத்தி · சைவ உணவு', subFont: 'tamil' }),
];

const OTHER_STALLS: StallDef[] = [
  S('drinks', 'drinks', '饮料', 'Kopi · Teh · Drinks', '#1565c0', '#1565c0', '#d84315', 'kopi',
    [['kopi', 'Kopi', '$1.40'], ['teh_tarik', 'Teh', '$1.40'], ['barley', 'Barley', '$1.50'], ['bandung', 'Bandung', '$1.80']], { latin: IMP, sub: 'kopi' }),
  S('drinks', 'drinks', '甘蔗水', 'Sugarcane Juice', '#2e7d32', '#2e7d32', '#827717', 'sugarcane',
    [['sugarcane', 'Sugarcane', '$2.00'], ['lime_juice', 'Lime', '$1.80'], ['coconut', 'Coconut', '$3.50'], ['sugarcane', 'Sugarcane Lemon', '$2.30']], { latin: FUT, sub: 'juice' }),
  S('drinks', 'side_photo', '鲜果汁', 'Fresh Coconut & Fruit Juice', '#00897b', '#ffffff', '#fff176', 'coconut',
    [['coconut', '椰子', '$3.50'], ['lime_juice', '酸柑水', '$1.80'], ['sugarcane', '甘蔗水', '$2.00'], ['bandung', '玫瑰露', '$1.80']], { latin: TRE, sub: 'juice' }),
  S('drinks', 'drinks', '汽水', 'Canned Drinks · Bandung', '#c62828', '#c62828', '#1a237e', 'fridge_drinks',
    [['cans', 'Can Drink', '$1.60'], ['bandung', 'Bandung', '$1.80'], ['lime_juice', 'Lime Juice', '$1.80'], ['barley', 'Barley', '$1.50']], { latin: HEI, sub: 'juice' }),
  S('dessert', 'dessert', '红豆冰 · 煎蕊', 'Ice Kachang · Chendol', '#f8bbd0', '#ad1457', '#6a1b9a', 'shaved_ice',
    [['ice_kachang', 'Ice Kachang', '$2.50'], ['chendol', 'Chendol', '$2.50'], ['ice_kachang', 'Durian Chendol', '$4.00'], ['tau_suan', 'Cheng Tng', '$2.00']], { latin: '"Avenir Next","Trebuchet MS",sans-serif' }),
  S('dessert', 'cn_classic', '豆爽·豆花', 'Tau Suan · Tau Huay', '#fff3e0', '#8d4a00', '#5d4037', 'dessert_pots',
    [['tau_suan', '豆爽', '$1.80'], ['tau_huay', '豆花', '$1.50'], ['barley', '豆奶', '$1.50']], { font: 'kai', latin: GEO }),
  S('dessert', 'halal_green', undefined, 'Chendol Melaka', '#33691e', '#ffffff', '#c6a15b', 'shaved_ice',
    [['chendol', 'Chendol', '$2.80'], ['ice_kachang', 'Ais Batu Campur', '$2.80'], ['tau_suan', 'Bubur Kacang', '$2.00']], { latin: GEO, sub: 'Gula Melaka Asli · Santan Segar', halal: true }),
  S('western', 'western', undefined, 'Chicken Chop', '#111111', '#ffffff', '#ffd54f', 'grill',
    [['chicken_chop', 'Chicken Chop', '$7.50'], ['fish_chips', 'Fish & Chips', '$7.50'], ['spaghetti', 'Spaghetti', '$6.00'], ['chicken_chop', 'Black Pepper Steak', '$11']], { latin: HEI }),
  S('western', 'western', undefined, 'Fish & Chips · Grill', '#111111', '#ffffff', '#ff7043', 'grill',
    [['fish_chips', 'Fish & Chips', '$7.00'], ['chicken_chop', 'Lamb Chop', '$12'], ['spaghetti', 'Carbonara', '$7.00'], ['chicken_chop', 'Mixed Grill', '$13']], { latin: TRE }),
  S('drinks', 'side_photo', '咖椰吐司', 'Kaya Toast · Soft Boiled Eggs', '#5d4037', '#fff8e1', '#ffcc80', 'toast',
    [['kaya_toast', '咖椰吐司', '$2.20'], ['kaya_toast', '半生熟蛋', '$1.80'], ['kopi', '咖啡', '$1.40'], ['teh_tarik', '茶', '$1.40']], { font: 'song', latin: GEO, board: 'kopi_toast' }),
];

/** Closed stalls still show their lightbox signs above the roller shutters. */
export const CLOSED_STALLS: StallDef[] = [
  S('chinese', 'cn_classic', '沙爹米粉', 'Satay Bee Hoon', '#6c3483', '#fff', '#f9e79f', 'wok', [['satay', '沙爹米粉', '$5.00']]),
  S('chinese', 'white_box', '炸酱面', 'Zha Jiang Mian', '#283747', '#fff', '#f5b041', 'noodle', [['bak_chor_mee', '炸酱面', '$5.00']]),
  S('malay', 'halal_green', undefined, 'Nasi Briyani Dum', '#1b5e20', '#fff', '#ffd54f', 'biryani', [['biryani', 'Chicken Briyani', '$6.00'], ['biryani', 'Mutton Briyani', '$7.50']], { latin: GEO, sub: 'Kambing · Ayam', halal: true }),
  S('chinese', 'cn_red_gold', '海南咖喱饭', 'Hainanese Curry Rice', '#6e2c00', '#f7dc6f', '#f7dc6f', 'trays', [['economic_rice', '海南咖喱饭', '$5.00'], ['braised_duck', '卤蛋', '$0.80']], { font: 'kai' }),
  S('chinese', 'photo_band', '鸭肉粿条', 'Duck Kway Teow', '#1b2631', '#fff', '#e59866', 'noodle', [['braised_duck', '鸭肉粿条', '$4.50'], ['braised_duck', '卤鸭饭', '$5.00']], { latin: COND }),
  S('indian', 'indian', undefined, 'Nasi Kandar', '#b03a2e', '#fff', '#f9e79f', 'padang', [['nasi_padang', 'Nasi Kandar', '$6.00'], ['biryani', 'Chicken Briyani', '$6.50']], { latin: FUT, sub: 'நாசி கண்டார்', subFont: 'tamil', halal: true }),
  S('chinese', 'side_photo', '猪杂汤', 'Pig Organ Soup', '#7e5109', '#fff', '#f8c471', 'soup_pot', [['kway_chap', '猪杂汤', '$5.00'], ['porridge', '白饭', '$0.60']], { font: 'song' }),
  S('dessert', 'dessert', '糖水', 'Dessert House', '#d7bde2', '#6c3483', '#1a5276', 'dessert_pots', [['tau_huay', '豆花', '$1.50'], ['tau_suan', '红豆汤', '$2.00'], ['chendol', '清汤', '$2.00']], { latin: TRE }),
  S('chinese', 'cn_classic', '肉骨茶', 'Bak Kut Teh', '#4a235a', '#fff', '#f4d03f', 'soup_pot', [['kway_chap', '肉骨茶', '$8.00'], ['porridge', '白饭', '$0.60'], ['fritters', '油条', '$1.50']], { font: 'kai' }),
  S('malay', 'malay_banner', undefined, 'Mee Siam · Lontong', '#145a32', '#fff', '#f7dc6f', 'soup_pot', [['mee_siam', 'Mee Siam', '$4.00'], ['mee_rebus', 'Mee Rebus', '$4.00']], { latin: IMP, sub: 'Kuah Asam Manis', halal: true }),
  S('chinese', 'en_modern', '炸鸡饭', 'Hong Kong Roast & Chicken Cutlet', '#17202a', '#fff', '#f39c12', 'chicken', [['roast_meat_rice', '叉烧饭', '$4.50'], ['chicken_rice', '炸鸡扒饭', '$5.50']], { latin: FUT }),
  S('chinese', 'white_box', '鱼头炉', 'Fish Head Steamboat', '#a93226', '#fff', '#f5cba7', 'soup_pot', [['fish_soup', '鱼头炉', '$22'], ['fish_soup', '鱼片汤', '$5.50']]),
  S('western', 'western', undefined, 'Grill & Pasta', '#111', '#fff', '#5dade2', 'grill', [['spaghetti', 'Spaghetti', '$6.00'], ['chicken_chop', 'Chicken Chop', '$7.50']], { latin: TRE }),
  S('chinese', 'cn_classic', '云南米线', 'Yunnan Rice Noodle', '#117864', '#fff', '#f9e79f', 'noodle', [['ban_mian', '云南米线', '$6.00']], { font: 'hei' }),
  S('drinks', 'drinks', '饮料', 'Drinks Stall', '#0e6655', '#0e6655', '#b9770e', 'kopi', [['kopi', 'Kopi', '$1.40'], ['barley', 'Barley', '$1.50'], ['cans', 'Can Drink', '$1.60']], { latin: HEI, sub: 'kopi' }),
  S('chinese', 'side_photo', '面粉粿', 'Mee Hoon Kueh', '#784212', '#fff', '#f8c471', 'noodle', [['ban_mian', '面粉粿', '$5.00']], { font: 'kai' }),
  S('chinese', 'cn_red_gold', '烧腊', 'Roast Pork & Char Siew', '#641e16', '#f4d03f', '#f4d03f', 'chicken', [['roast_meat_rice', '叉烧饭', '$4.50'], ['roast_meat_rice', '烧肉饭', '$5.00']], { font: 'song' }),
  S('indian', 'indian_veg', undefined, 'Appam · Putu Mayam', '#196f3d', '#fff', '#f7dc6f', 'thosai', [['thosai', 'Appam', '$1.50'], ['chapati', 'Putu Mayam', '$2.00']], { latin: GEO, sub: 'ஆப்பம் · புட்டு மாயம்', subFont: 'tamil' }),
  S('chinese', 'photo_band', '虾饺烧卖', 'Dim Sum & Pau', '#922b21', '#fff', '#f9e79f', 'steamer', [['chee_cheong_fun', '虾饺', '$4.50'], ['chwee_kueh', '烧卖', '$4.00'], ['fritters', '叉烧包', '$1.50']], { latin: GEO }),
  S('chinese', 'cn_classic', '炒米粉', 'Economic Bee Hoon', '#a04000', '#fff', '#fdebd0', 'trays', [['mee_goreng', '炒米粉', '$2.50'], ['fritters', '荷包蛋', '$0.80']]),
  S('malay', 'halal_green', undefined, 'Ikan Bakar', '#0b5345', '#fff', '#f8c471', 'grill', [['ayam_penyet', 'Ikan Bakar', '$12'], ['nasi_padang', 'Nasi Putih', '$1.00']], { latin: GEO, sub: 'Sambal Belacan', halal: true }),
];

/** Spread each cuisine evenly through the open-stall sequence so no aisle is single-cuisine. */
function interleaveStalls(groups: StallDef[][]): StallDef[] {
  const keyed: { k: number; d: StallDef }[] = [];
  groups.forEach((grp, gi) => grp.forEach((d, i) => keyed.push({ k: (i + 0.5) / grp.length + gi * 0.0137, d })));
  keyed.sort((a, b) => a.k - b.k);
  return keyed.map((e) => e.d);
}
export const OPEN_STALLS = interleaveStalls([CHINESE_STALLS, MALAY_STALLS, INDIAN_STALLS, OTHER_STALLS]);

/** The eight named stalls configured in singaporeWorld keep their names and colours. */
export function heroStallDef(h: MaxwellStallConfig): StallDef {
  const parse = (k: DishKind[]): D[] =>
    h.dishes.map((d, i) => {
      const m = d.match(/^(.*?)\s*(\$[\d.]+)\s*$/);
      return [k[i % k.length], (m ? m[1] : d).replace(/\s*[A-Za-z][A-Za-z ]*$/, '') || d, m ? m[2] : ''] as D;
    });
  const base = { bg: h.bgHex, fg: h.textHex, accent: h.accentHex, cn: h.cnTitle, en: h.enTitle };
  switch (h.showcaseKind) {
    case 'poached_chicken':
      return { ...base, cuisine: 'chinese', style: 'cn_classic', props: 'chicken', dishes: parse(['chicken_rice', 'roast_meat_rice', 'economic_rice']), accent: '#fff59d' };
    case 'roast_duck':
      return { ...base, cuisine: 'chinese', style: 'cn_red_gold', font: 'kai', props: 'chicken', dishes: parse(['roast_meat_rice', 'wanton_mee', 'roast_meat_rice', 'fish_soup']) };
    case 'kopi_pots':
      return { ...base, cuisine: 'drinks', style: 'side_photo', font: 'song', props: 'kopi', board: 'kopi_toast', dishes: parse(['kopi', 'teh_tarik', 'kaya_toast', 'kaya_toast']) };
    case 'porridge_pots':
      return { ...base, cuisine: 'chinese', style: 'cn_red_gold', font: 'song', props: 'porridge', dishes: parse(['porridge', 'porridge', 'porridge', 'fritters']) };
    case 'wok_noodles':
      return { ...base, cuisine: 'chinese', style: 'photo_band', props: 'wok', dishes: parse(['hokkien_mee', 'laksa', 'carrot_cake_black']), latin: COND };
    case 'coconuts':
      return { ...base, cuisine: 'drinks', style: 'drinks', props: 'sugarcane', dishes: parse(['sugarcane', 'coconut', 'lime_juice']), latin: FUT, sub: 'juice' };
    default:
      return { ...base, cuisine: 'chinese', style: h.side < 0 ? 'white_box' : 'side_photo', props: 'oyster', dishes: parse(['oyster_cake', 'fritters', 'fritters']) };
  }
}


// ------------------------------------------------------------------
// The eight named stalls, with invented names (docs/licensing/NAMES.md) and signature dishes. Menus and prices follow
// published reviews where they exist (see src/food/SOURCES in the order report); the menu board
// over each counter is painted from these strings.
// ------------------------------------------------------------------
export const MAXWELL_HERO_STALLS: MaxwellStallConfig[] = [
  // LEFT BANK (lx = -12.6, facing +X into the central concourse)
  {
    side: -1,
    lz: 22.0,
    unit: '#01-10',
    cnTitle: '天鲜海南鸡饭',
    enTitle: 'Tian Xian Hainanese Chicken Rice',
    dishes: ['海南鸡饭 $5.00', '烧鸡饭 $5.00', '蚝油青菜 $4.00'],
    bgHex: '#0284c7', // bright blue signboard
    accentHex: '#e0f2fe',
    textHex: '#ffffff',
    showcaseKind: 'poached_chicken',
    femaleCook: false,
  },
  {
    side: -1,
    lz: 7.5,
    unit: '#01-18',
    cnTitle: '南洋传统老咖啡',
    enTitle: 'Maxwell Nanyang Kopi & Kaya Toast',
    dishes: ['咖啡 Kopi $1.40', '拉茶 Teh Tarik $1.70', '咖椰吐司 $2.20', '半生熟蛋 $1.80'],
    bgHex: '#14532d',
    accentHex: '#fef3c7',
    textHex: '#fde68a',
    showcaseKind: 'kopi_pots',
    femaleCook: true,
  },
  {
    side: -1,
    lz: -8.5,
    unit: '#01-54',
    cnTitle: '真正广东粥品',
    enTitle: 'Zhen Zheng Cantonese Porridge',
    dishes: ['鱼片粥 $4.00', '皮蛋瘦肉粥 $4.00', '鸡丝粥 $4.00', '油条 $1.50'],
    bgHex: '#065f46',
    accentHex: '#ecfdf5',
    textHex: '#ffffff',
    showcaseKind: 'porridge_pots',
    femaleCook: true,
  },
  {
    side: -1,
    lz: -22.5,
    unit: '#01-05',
    cnTitle: '阿威福州蛎饼',
    enTitle: 'Ah Wei Fuzhou Oyster Cake',
    dishes: ['蛎饼 $2.50'],
    bgHex: '#9a3412',
    accentHex: '#ffedd5',
    textHex: '#fef08a',
    showcaseKind: 'fritters',
    femaleCook: true,
  },
  // RIGHT BANK (lx = +12.6, facing -X into the central concourse)
  {
    side: 1,
    lz: 22.0,
    unit: '#01-12',
    cnTitle: '福盛广式烧腊面',
    enTitle: 'Fu Sheng Shao La Roast Duck & Noodle',
    dishes: ['烧鸭饭 $5.50', '叉烧云吞面 $5.00', '双拼饭 $6.50', '例汤 $2.00'],
    bgHex: '#991b1b',
    accentHex: '#fef2f2',
    textHex: '#fde047',
    showcaseKind: 'roast_duck',
    femaleCook: false,
  },
  {
    side: 1,
    lz: 7.5,
    unit: '#01-22',
    cnTitle: '海滨炒福建虾面·叻沙',
    enTitle: 'Marina Shore Hokkien Mee & Laksa',
    dishes: ['福建虾面 $5.50', '叻沙 $5.00', '黑菜头粿 $4.50'],
    bgHex: '#c2410c',
    accentHex: '#fff7ed',
    textHex: '#ffffff',
    showcaseKind: 'wok_noodles',
    femaleCook: false,
  },
  {
    side: 1,
    lz: -8.5,
    unit: '#01-28',
    cnTitle: '兴兴鲜榨甘蔗·泰国椰子',
    enTitle: 'Heng Heng Sugarcane & Fresh Coconut',
    dishes: ['甘蔗水 $2.00', '椰子 $3.50', '酸柑水 $1.80'],
    bgHex: '#15803d',
    accentHex: '#f0fdf4',
    textHex: '#fef08a',
    showcaseKind: 'coconuts',
    femaleCook: true,
  },
  {
    side: 1,
    lz: -22.5,
    unit: '#01-31',
    cnTitle: '珍珠街传统五香虾饼',
    enTitle: 'Chin Chew Street Fritters',
    dishes: ['五香 $1.50', '虾饼 $1.50', '五香拼盘 $6.00'],
    bgHex: '#7f1d1d',
    accentHex: '#fef3c7',
    textHex: '#fde68a',
    showcaseKind: 'fritters',
    femaleCook: false,
  },
];

// ------------------------------------------------------------------
// Which unit sells what
// ------------------------------------------------------------------
export interface MaxwellRow {
  frontX: number;
  /** +1 = the counter faces +lx */
  facing: 1 | -1;
  heroSide?: -1 | 1;
}
export const MAXWELL_ROWS: MaxwellRow[] = [
  { frontX: -MX_OUTER_FRONT, facing: 1, heroSide: -1 },
  { frontX: MX_OUTER_FRONT, facing: -1, heroSide: 1 },
  { frontX: -MX_INNER_FRONT, facing: -1 },
  { frontX: MX_INNER_FRONT, facing: 1 },
];

export interface MaxwellUnit {
  row: MaxwellRow;
  /** Maxwell-local centre of the unit along the hall */
  lz: number;
  unit: string;
  def: StallDef;
  hero?: MaxwellStallConfig;
  /** shuttered (no counter) */
  closed: boolean;
  /** a provision shop (biscuits and jars, no cooked food) */
  provision: boolean;
  seed: number;
}

/**
 * Every unit of the hall, in build order. Of the open stalls, the non-hero ones take the cuisine mix
 * (OPEN_STALLS) and the spare units the second list (some shuttered, some provision shops).
 */
export function maxwellStallLayout(heroes: MaxwellStallConfig[] = MAXWELL_HERO_STALLS): MaxwellUnit[] {
  const slots = maxwellStallSlotCenters();
  const heroAt = new Map<string, MaxwellStallConfig>();
  for (const sc of heroes) heroAt.set(`${sc.side}:${snapMaxwellStallLz(sc.lz).toFixed(2)}`, sc);
  const genericKeys: string[] = [];
  for (const row of MAXWELL_ROWS)
    for (const half of [-1, 1])
      for (const c of slots) {
        const lz = half * c;
        const hero = row.heroSide !== undefined ? heroAt.get(`${row.heroSide}:${lz.toFixed(2)}`) : undefined;
        if (!hero) genericKeys.push(`${row.frontX}:${lz.toFixed(2)}`);
      }
  const nClosed = Math.max(0, genericKeys.length - OPEN_STALLS.length);
  const closedKeys = new Set<string>();
  {
    const r = rand(4242);
    const pool = [...genericKeys];
    while (closedKeys.size < nClosed && pool.length) closedKeys.add(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  }
  let openIdx = 0;
  let closedIdx = 0;
  let unitNo = 1;
  const heroUnits = new Set(heroes.map((h) => h.unit));
  const out: MaxwellUnit[] = [];
  for (const row of MAXWELL_ROWS)
    for (const half of [-1, 1])
      for (const c of slots) {
        const lz = half * c;
        const hero = row.heroSide !== undefined ? heroAt.get(`${row.heroSide}:${lz.toFixed(2)}`) : undefined;
        // generic units are numbered in build order, skipping the numbers the named stalls hold
        while (!hero && heroUnits.has(`#01-${String(unitNo).padStart(2, '0')}`)) unitNo++;
        const unit = hero ? hero.unit : `#01-${String(unitNo).padStart(2, '0')}`;
        if (!hero) unitNo++;
        const spare = !hero && closedKeys.has(`${row.frontX}:${lz.toFixed(2)}`);
        const def: StallDef = hero ? heroStallDef(hero) : spare ? CLOSED_STALLS[closedIdx++ % CLOSED_STALLS.length] : OPEN_STALLS[openIdx++ % OPEN_STALLS.length];
        // at lunch most units trade: the spare units open with their own lightbox and menu
        // (CLOSED_STALLS), three in eight of them shuttered under their signs, which is 17 of the
        // hall's 104 units (16%); the 2024 photographs, taken at 2 pm, show a quarter to a third
        // shut. More shut in the evening (maxwellHall.setMaxwellNight). No provision shops (round 2:
        // their stacked boxes and blank fascias read as empty units)
        out.push({
          row,
          lz,
          unit,
          def,
          hero,
          closed: spare && [1, 3, 6].includes(closedIdx % 8),
          provision: false,
          seed: unitNo * 13 + (row.frontX > 0 ? 7 : 0),
        });
      }
  return out;
}

/**
 * Whether an open unit shuts for the evening: none of the named stalls, 45% of the others, which is 32 units, so
 * that with the 17 shut all day 47% of the hall is shuttered at night (stall hours
 * published for the real centre run from mid-morning to between 2.30 pm and 8 pm).
 */
export function shutsInEvening(u: MaxwellUnit): boolean {
  if (u.closed || u.hero) return false;
  return ((u.seed * 2654435761) >>> 0) / 4294967296 < 0.45;
}
