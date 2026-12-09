// Menus of the walk-in interiors, as plain data a generic ordering flow can use (src/food is building one
// for the hawker stalls). Prices and names are copied from the real menus (REFERENCE notes, Dec 2026):
// Ya Kuan's laminated menu and Far East Square board, Tong Ann's wall menu, Lim Chye Guan's price cards.
// `hz` is pure Chinese characters (validated: one pinyin syllable per character); `label` is what the
// board actually prints when that differs (e.g. 咖啡-O). `words` are lexicon ids an order of the item
// teaches or tests: the quiz gate only lets an order card test words in `words` the player was taught.
//
// HOOK for the ordering flow: `ORDER_POINTS` below lists every interior counter with its menu id;
// `interiors.counters()` (src/interiors/system.ts) gives each one's world position at runtime, and
// `interiors.spotXZ('interior-yakun')` resolves a counter like any other spot id.

export interface MenuItem {
  id: string;
  /** Chinese name, characters only */
  hz: string;
  /** tone-marked pinyin, one syllable per character */
  py: string;
  en: string;
  /** what the board prints, if not exactly hz */
  label?: string;
  /** S$ */
  price: number;
  /** iced / large price where the board has two columns */
  price2?: number;
  /** price unit: per item (default), per 100 g, per box... */
  unit?: string;
  /** lexicon ids an order of this item uses */
  words: string[];
}

export interface MenuSection {
  en: string;
  hz: string;
  items: MenuItem[];
}

export interface Menu {
  id: string;
  place: string;
  placeCn: string;
  /** who serves you, for dialogue */
  server: string;
  /** how it works here, one line for the order card */
  how: string;
  sections: MenuSection[];
}

export const MENUS: Record<string, Menu> = {
  yakun: {
    id: 'yakun',
    place: 'Ya Kuan Kaya Toast',
    placeCn: '亚宽',
    server: 'Ya Kuan counter auntie',
    how: 'Order and pay at the counter, take your receipt number, watch the red board, collect your tray.',
    sections: [
      {
        en: 'Value Set Meals',
        hz: '超值套餐',
        items: [
          { id: 'yk-set-a', hz: '咖椰牛油吐司套餐', py: 'kā yē niú yóu tǔ sī tào cān', en: 'Set A: Kaya Toast with Butter, 2 soft-boiled eggs, hot coffee or tea', price: 6.3, words: ['kayatusi', 'taocan'] },
          { id: 'yk-set-b', hz: '咖椰花生吐司套餐', py: 'kā yē huā shēng tǔ sī tào cān', en: 'Set B: Kaya Toast with Peanut', price: 6.3, words: ['taocan'] },
          { id: 'yk-set-c', hz: '牛油糖吐司套餐', py: 'niú yóu táng tǔ sī tào cān', en: 'Set C: Butter Sugar Toast', price: 6.3, words: ['taocan'] },
          { id: 'yk-set-d', hz: '法式咖椰吐司套餐', py: 'fǎ shì kā yē tǔ sī tào cān', en: 'Set D: French Toast with Kaya', price: 6.3, words: ['taocan'] },
          { id: 'yk-set-f', hz: '蒸面包套餐', py: 'zhēng miàn bāo tào cān', en: 'Set F: Steamed Bread', price: 6.4, words: ['taocan'] },
        ],
      },
      {
        en: 'All Day Sides',
        hz: '全天小吃',
        items: [
          { id: 'yk-toast', hz: '咖椰牛油吐司', py: 'kā yē niú yóu tǔ sī', en: 'Kaya Toast with Butter', price: 3.0, words: ['kayatusi'] },
          { id: 'yk-eggs', hz: '养生鸡蛋', py: 'yǎng shēng jī dàn', label: '养生鸡蛋 (两粒)', en: 'Soft-Boiled Eggs (2 eggs)', price: 2.2, words: ['banshoudan', 'dan'] },
          { id: 'yk-otah', hz: '香蕉叶鱼乌打', py: 'xiāng jiāo yè yú wū dǎ', en: 'Banana Leaf Fish Otah', price: 2.5, words: ['yu'] },
        ],
      },
      {
        en: 'Ya Kuan Beverages (hot / cold)',
        hz: '亚宽饮料',
        items: [
          { id: 'yk-kopi', hz: '咖啡', py: 'kā fēi', en: 'Coffee (kopi, with condensed milk)', price: 2.2, price2: 3.2, words: ['kafei'] },
          { id: 'yk-teh', hz: '奶茶', py: 'nǎi chá', en: 'Tea (teh, with condensed milk)', price: 2.2, price2: 3.2, words: ['naicha'] },
          { id: 'yk-kopi-o', hz: '咖啡', py: 'kā fēi', label: '咖啡-O', en: 'Coffee-O (black, with sugar)', price: 2.0, price2: 3.1, words: ['kafei'] },
          { id: 'yk-kopi-c', hz: '咖啡', py: 'kā fēi', label: '咖啡-C', en: 'Coffee-C (evaporated milk)', price: 2.4, price2: 3.4, words: ['kafei'] },
          { id: 'yk-milo', hz: '美禄', py: 'měi lù', label: '冰美禄', en: 'Milo', price: 2.6, price2: 3.5, words: [] },
        ],
      },
    ],
  },
  tongah: {
    id: 'tongah',
    place: 'Tong Ann Eating House',
    placeCn: '东安餐室',
    server: 'Tong Ann uncle',
    how: 'Sit down, order at the drinks counter at the back, pay when it comes.',
    sections: [
      {
        en: 'Set Meal (+ coffee or tea)',
        hz: '套餐',
        items: [
          { id: 'ta-combo-a', hz: '传统咖椰吐司套餐', py: 'chuán tǒng kā yē tǔ sī tào cān', en: 'Combo A: Traditional Kaya Toast', price: 6.5, words: ['kayatusi', 'taocan'] },
          { id: 'ta-combo-b', hz: '酥脆薄片吐司套餐', py: 'sū cuì báo piàn tǔ sī tào cān', en: 'Combo B: Crispy Thin Toast Kaya', price: 7.1, words: ['taocan'] },
        ],
      },
      {
        en: 'A la carte',
        hz: '单点',
        items: [
          { id: 'ta-toast', hz: '传统咖椰吐司', py: 'chuán tǒng kā yē tǔ sī', en: 'Traditional Kaya Toast', price: 2.8, words: ['kayatusi'] },
          { id: 'ta-eggs', hz: '鸡蛋', py: 'jī dàn', en: 'Eggs', price: 2.4, words: ['dan'] },
        ],
      },
      {
        en: 'Beverage',
        hz: '饮料',
        items: [
          { id: 'ta-kopi-o', hz: '咖啡乌', py: 'kā fēi wū', en: 'Kopi-O (black, sugar)', price: 2.0, words: ['kopi-o'] },
          { id: 'ta-kopi', hz: '咖啡', py: 'kā fēi', en: 'Kopi (condensed milk)', price: 2.1, words: ['kafei'] },
          { id: 'ta-teh', hz: '奶茶', py: 'nǎi chá', en: 'Teh (condensed milk)', price: 2.1, words: ['naicha'] },
          { id: 'ta-yuanyang', hz: '鸳鸯', py: 'yuān yāng', en: 'Yuan Yang (coffee + tea)', price: 2.1, words: [] },
          { id: 'ta-ice', hz: '加冰', py: 'jiā bīng', en: 'Add ice', price: 0.5, words: ['bing'] },
        ],
      },
    ],
  },
  limcheeguan: {
    id: 'limcheeguan',
    place: 'Lim Chye Guan',
    placeCn: '林才源',
    server: 'Lim Chye Guan uncle',
    how: 'Queue, say which bak kwa and how much: it is weighed, wrapped and paid for at the counter.',
    sections: [
      {
        en: 'BBQ dried meat (per 500 g)',
        hz: '肉干',
        items: [
          { id: 'lcg-signature', hz: '招牌肉干', py: 'zhāo pai ròu gān', label: '招牌 肉乾', en: 'Signature Sliced Pork', price: 40, unit: '500 g', words: ['zhaopai', 'rougan'] },
          { id: 'lcg-chilli', hz: '辣味肉干', py: 'là wèi ròu gān', label: '辣味 肉乾', en: 'BBQ Chilli Pork', price: 42, unit: '500 g', words: ['la', 'rougan'] },
          { id: 'lcg-coin', hz: '金钱肉干', py: 'jīn qián ròu gān', label: '金錢 肉乾', en: 'Gold Coin Pork', price: 37, unit: '500 g', words: ['rougan'] },
        ],
      },
    ],
  },
  medhall: {
    id: 'medhall',
    place: 'Thye Shen Medical Hall',
    placeCn: '泰生药行',
    server: 'medical hall auntie',
    how: 'Say what you need; herbs are weighed on the scale and wrapped in paper.',
    sections: [
      {
        en: 'Herbs and tonics',
        hz: '药材',
        items: [
          { id: 'mh-chrysanthemum', hz: '菊花', py: 'jú huā', en: 'Chrysanthemum flowers (for tea)', price: 6, unit: '100 g', words: ['juhuacha'] },
          { id: 'mh-wolfberry', hz: '枸杞', py: 'gǒu qǐ', en: 'Wolfberries (goji)', price: 5, unit: '100 g', words: ['gouqi'] },
          { id: 'mh-ginseng', hz: '人参', py: 'rén shēn', en: 'Ginseng', price: 38, unit: '100 g', words: ['renshen'] },
        ],
      },
    ],
  },
  souvenir: {
    id: 'souvenir',
    place: 'Giftmaker Souvenirs',
    placeCn: '纪念品店',
    server: 'souvenir shop auntie',
    how: 'Pick it off the rack and pay at the CASHIER sign. Multi-buy deals: 3 FOR $10.',
    sections: [
      {
        en: 'Souvenirs',
        hz: '纪念品',
        items: [
          { id: 'sv-magnet', hz: '冰箱贴', py: 'bīng xiāng tiē', label: '3 FOR $10', en: 'Fridge magnet', price: 4, words: ['bingxiangtie'] },
          { id: 'sv-merlion', hz: '鱼尾狮', py: 'yú wěi shī', label: '2 FOR $10', en: 'Merlion figurine', price: 5, words: ['yuweishi'] },
          { id: 'sv-keychain', hz: '钥匙扣', py: 'yào shi kòu', label: '3 FOR $10', en: 'Keychain', price: 4, words: [] },
        ],
      },
    ],
  },
  seven: {
    id: 'seven',
    place: '8-Twelve',
    placeCn: '便利店',
    server: '8-Twelve cashier',
    how: 'Grab a drink from the fridge, pay at the counter by the door.',
    sections: [
      {
        en: 'Drinks',
        hz: '饮料',
        items: [
          { id: '7-water', hz: '水', py: 'shuǐ', en: 'Bottled water', price: 1.5, words: ['shui'] },
          { id: '7-chrys', hz: '菊花茶', py: 'jú huā chá', en: 'Chrysanthemum tea (packet)', price: 1.6, words: ['juhuacha'] },
        ],
      },
    ],
  },
};

/** Every interior counter that is an ordering point (spot id -> menu id). */
export const ORDER_POINTS: { spot: string; menu: string }[] = [
  { spot: 'interior-yakun', menu: 'yakun' },
  { spot: 'interior-tongah', menu: 'tongah' },
  { spot: 'interior-limcheeguan', menu: 'limcheeguan' },
  { spot: 'interior-medhall', menu: 'medhall' },
  { spot: 'interior-souvenir', menu: 'souvenir' },
  { spot: 'interior-seven', menu: 'seven' },
];
