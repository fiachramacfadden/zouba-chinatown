// Printed price lists of the drinks stalls (painted on the board by hawkerArt.paintMenuBoard, and the
// menu you order from at those stalls). [board label, price, lexicon id]. At most 12 lines a board.
export type DrinkBoard = 'kopi' | 'kopi_toast' | 'juice';

export const DRINK_BOARDS: Record<DrinkBoard, [string, string, string][]> = {
  kopi: [
    ['Kopi', '1.40', 'kafei'], ['Kopi O', '1.20', 'kopi-o'], ['Kopi C', '1.60', 'kopi-c'], ['Kopi Peng', '1.80', 'kopi-peng'],
    ['Teh', '1.40', 'cha'], ['Teh O', '1.20', 'teh-o'], ['Teh Tarik', '1.70', 'lacha'], ['Milo', '1.80', 'meilu'],
    ['Barley', '1.50', 'yimishui'], ['Bandung', '1.80', 'meiguilu'], ['Lime Juice', '1.80', 'suanganshui'], ['Yuan Yang', '1.60', 'yuanyang'],
  ],
  kopi_toast: [
    ['Kopi', '1.40', 'kafei'], ['Kopi O', '1.20', 'kopi-o'], ['Kopi C', '1.60', 'kopi-c'], ['Kopi Peng', '1.80', 'kopi-peng'],
    ['Teh', '1.40', 'cha'], ['Teh O', '1.20', 'teh-o'], ['Teh C', '1.60', 'teh-c'], ['Teh Peng', '1.80', 'teh-peng'],
    ['Teh Tarik', '1.70', 'lacha'], ['Yuan Yang', '1.60', 'yuanyang'], ['Kaya Toast', '2.20', 'kayatusi'], ['Soft-Boiled Eggs', '1.80', 'banshoudan'],
  ],
  juice: [
    ['Sugarcane', '2.00', 'ganzheshui'], ['+ Lemon', '2.30', 'ganzheningmeng'], ['Coconut', '3.50', 'yezi'], ['Lime Juice', '1.80', 'suanganshui'],
    ['Bandung', '1.80', 'meiguilu'], ['Chrysanthemum', '1.50', 'juhuacha'], ['Soya Bean', '1.50', 'douhuashui'], ['Can Drink', '1.60', 'qishui'],
    ['Mineral Water', '1.20', 'kuangquanshui'], ['Watermelon', '3.00', 'xiguazhi'], ['Orange', '3.00', 'chengzhi'], ['Carrot', '3.00', 'hongluobozhi'],
  ],
};

export const drinkBoardOf = (def: { board?: DrinkBoard; sub?: string }): DrinkBoard => def.board ?? (def.sub === 'kopi' ? 'kopi' : 'juice');

// The back-lit menu panel inside a kopitiam (facadeKit.menuLightbox): [Chinese, English, price, plate colour].
export const KOPITIAM_DISHES: [string, string, string, string][] = [
  ['鸡饭', 'CHICKEN RICE', '4.50', '#e9d6a8'],
  ['叉烧饭', 'CHAR SIEW RICE', '5.00', '#b5432c'],
  ['炒粿条', 'CHAR KWAY TEOW', '5.50', '#7a4a26'],
  ['云吞面', 'WANTON MEE', '5.00', '#c99a4a'],
  ['鱼片汤', 'FISH SOUP', '6.00', '#e8e2cf'],
  ['叻沙', 'LAKSA', '5.50', '#d9822b'],
  ['炒饭', 'FRIED RICE', '5.00', '#d8b25a'],
  ['虾面', 'PRAWN NOODLE', '6.00', '#b8532f'],
];
export const KOPITIAM_DRINKS: [string, string, string, string][] = [
  ['咖啡', 'KOPI', '1.60', '#6b4426'],
  ['咖啡乌', 'KOPI O', '1.40', '#3a2414'],
  ['茶', 'TEH', '1.60', '#b07a4a'],
  ['美禄', 'MILO', '2.20', '#5a3a22'],
  ['薏米水', 'BARLEY', '1.80', '#e6dcc0'],
  ['酸柑水', 'LIME JUICE', '2.00', '#b9cf6a'],
];
