// What each label on a menu board is, as a dish you can order: board label -> lexicon id. The
// dish's hanzi, pinyin, English, notes and measure word (mw) all live in the lexicon
// (src/learn/lexicon.ts), so a dish is taught exactly like any other word.
import { LEX, type LexEntry } from '../learn/lexicon';

export const BOARD_DISH: Record<string, string> = {
  // chicken rice, roast meat
  海南鸡饭: 'hainanjifan', 白鸡饭: 'baijifan', 烧鸡饭: 'shaojifan', 油饭: 'youfan', 例汤: 'litang', 蚝油青菜: 'haoyouqingcai',
  烧鸭饭: 'shaoyafan', 叉烧饭: 'chashaofan', 烧肉饭: 'shaoroufan', 双拼饭: 'shuangpinfan', 烧腊面: 'shaolamian',
  叉烧云吞面: 'chashaoyuntunmian', 水饺汤: 'shuijiaotang', 炸鸡扒饭: 'zhajipafan',
  // porridge
  鱼片粥: 'yupianzhou', 皮蛋瘦肉粥: 'pidanshourouzhou', 鸡丝粥: 'jisizhou', 猪杂粥: 'zhuzazhou', 白粥: 'baizhou', 粥: 'zhou', 油条: 'youtiao',
  // fried and noodles
  炒粿条: 'chaoguotiao', 炒饭: 'chaofan', 炒面: 'chaomian', 菜头粿: 'caitougui', 白菜头粿: 'baicaitougui', 黑菜头粿: 'heicaitougui', 蚝煎: 'haojian',
  鱼圆面: 'yuyuanmian', 鱼圆汤: 'yuyuantang', 肉脞面: 'rouchuomian', 鲍鱼面: 'baoyumian',
  虾面汤: 'xiamiantang', 大虾面: 'daxiamian', 排骨虾面: 'paiguxiamian', 福建虾面: 'fujianxiamian',
  叻沙: 'lasha', 咖喱鸡面: 'galijimian', 咖喱鸡米粉: 'galijimifen', 咖喱鸡饭: 'galijifan', 素叻沙: 'sulasha',
  板面: 'banmian', 面片: 'mianpian', 干捞板面: 'ganlaobanmian', 鱼片板面: 'yupianbanmian',
  鸭肉粿条: 'yarouguotiao', 沙爹米粉: 'shadiemifen', 炸酱面: 'zhajiangmian', 云南米线: 'yunnanmixian', 面粉粿: 'mianfenguo',
  炒米粉: 'chaomifen', 素炒米粉: 'suchaomifen', 滑蛋河粉: 'huadanhefen', 扬州炒饭: 'yangzhouchaofan', 虾仁炒饭: 'xiarenchaofan', 素炒饭: 'suchaofan',
  // soups
  鱼片汤: 'yupiantang', 鱼头米粉: 'yutoumifen', 双鱼汤: 'shuangyutang', 鱼片米粉: 'yupianmifen', 鱼头炉: 'yutoulu', 猪杂汤: 'zhuzatang', 肉骨茶: 'rouguchao',
  // rice plates, braised
  一肉两菜: 'yirouliangcai', 两肉一菜: 'liangrouyicai', 素杂菜饭: 'suzacaifan', 咕噜肉饭: 'gulaoroufan', 海南咖喱饭: 'hainangalifan',
  卤鸭饭: 'luyafan', 卤肉: 'lurou', 卤蛋: 'ludan', 粿汁: 'guozhi', 酿豆腐: 'niangdoufu', 叻沙酿豆腐: 'lashaniangdoufu',
  水粿: 'shuiguo', 猪肠粉: 'zhuchangfen', 叉烧肠粉: 'chashaochangfen', 鲜虾肠粉: 'xianxiachangfen', 白饭: 'baifan',
  // snacks
  蛎饼: 'libing', 薄饼: 'baobing', 罗惹: 'luore', 炸豆卜: 'zhadoubu', 鱼饼: 'yubing', 五香: 'wuxiang', 虾饼: 'xiabing', 五香拼盘: 'wuxiangpinpan',
  炸鸡翅: 'zhajichi', 综合拼盘: 'zonghepinpan', 虾饺: 'xiajiao', 烧卖: 'shaomai', 叉烧包: 'chashaobao', 荷包蛋: 'hebaodan',
  // drinks and desserts with Chinese boards
  鸡饭: 'jifan', 云吞面: 'yuntunmian', 虾面: 'xiamiantang', 咖啡乌: 'kopi-o', 美禄: 'meilu', 薏米水: 'yimishui',
  咖啡: 'kafei', 茶: 'cha', 拉茶: 'lacha', 咖椰吐司: 'kayatusi', 半生熟蛋: 'banshoudan', 甘蔗水: 'ganzheshui', 椰子: 'yezi', 酸柑水: 'suanganshui',
  玫瑰露: 'meiguilu', 豆爽: 'doushuang', 豆花: 'douhua', 豆奶: 'dounai', 红豆汤: 'hongdoutang', 清汤: 'qingtang',
  // English / Malay boards
  'Ice Kachang': 'hongdoubing', 'Ais Batu Campur': 'hongdoubing', Chendol: 'jianrui', 'Durian Chendol': 'liulianjianrui', 'Cheng Tng': 'qingtang', 'Bubur Kacang': 'lvdoutang',
  Kopi: 'kafei', Teh: 'cha', 'Teh Tarik': 'lacha', Barley: 'yimishui', Bandung: 'meiguilu', Sugarcane: 'ganzheshui', 'Sugarcane Lemon': 'ganzheningmeng',
  Lime: 'suanganshui', 'Lime Juice': 'suanganshui', Coconut: 'yezi', 'Can Drink': 'qishui', 'Masala Tea': 'mashalacha', 'Teh Halia': 'jiangcha',
  'Nasi Lemak Ayam': 'zhajiyejiangfan', 'Nasi Lemak Biasa': 'yejiangfan', 'Ayam Goreng': 'zhaji', Otah: 'wuda',
  'Mee Rebus': 'lumian', 'Mee Soto': 'jitangmian', 'Mee Siam': 'mixian-siam', 'Nasi Padang': 'badongfan', 'Rendang Daging': 'rendangniurou', 'Ayam Bakar': 'kaoji',
  'Satay Ayam': 'jiroushadie', 'Satay Kambing': 'yangroushadie', 'Satay Daging': 'niuroushadie', Ketupat: 'malaizong',
  'Mee Goreng': 'malaichaomian', 'Nasi Goreng Kampung': 'malaichaofan', 'Maggi Goreng': 'meijichaomian', 'Telur Dadar': 'jiandan',
  'Ayam Penyet': 'yinnizhaji', 'Tahu Tempe': 'doufutianbei', 'Nasi Putih': 'baifan', 'Roti John': 'yuehanmianbao', 'Burger Ayam': 'jirouhanbao', 'Roti Bakar': 'kaomianbao',
  'Soto Ayam': 'zhaowajitang', Begedil: 'malingshubing', 'Nasi Ambeng': 'zhaowapinpanfan', 'Ayam Masak Merah': 'hongjiangji', 'Nasi Kandar': 'biandanfan', 'Ikan Bakar': 'kaoyu',
  'Prata Kosong': 'yindujianbing', 'Prata Telur': 'jidanjianbing', 'Murtabak Chicken': 'jiroujianbing', 'Masala Thosai': 'tudouyindubaobing', 'Plain Thosai': 'yindubaobing',
  Chapati: 'qiabati', 'Chicken Briyani': 'jirouhuangjiangfan', 'Mutton Briyani': 'yangrouhuangjiangfan', 'Fish Briyani': 'yurouhuangjiangfan',
  'Indian Rojak': 'yinduluore', Vadai: 'yinduzhabing', 'Sup Kambing': 'yangroutang', 'Sup Tulang': 'hongzhigutou', 'French Loaf': 'faguomianbao',
  'Vegetable Curry': 'galizacai', Dhal: 'biandougali', Appam: 'yindumibing', 'Putu Mayam': 'yesimixian',
  'Chicken Chop': 'jipa', 'Fish & Chips': 'zhayushutiao', Spaghetti: 'yidalimian', 'Black Pepper Steak': 'heijiaoniupa', 'Lamb Chop': 'yangpa', Carbonara: 'naiyouyidalimian', 'Mixed Grill': 'shijinpa',
};

/** Measure words a dish can take, and what each is for (shown when it is taught). */
export const MW_USE: Record<string, string> = {
  fen: 'a portion: rice plates and sets',
  wan: 'a bowl: soup, porridge, noodles in soup, desserts',
  pan: 'a plate: fried dishes',
  bei: 'a cup or glass: drinks',
  ge: 'one piece (the all-purpose counter)',
  tiao: 'long things: rolls, dough sticks, loaves',
  zhang: 'flat things: prata, thosai',
  guan: 'a can',
  ping: 'a bottle',
  long: 'a steamer basket of dim sum',
};

export const isDrink = (e: LexEntry) => e.mw === 'bei' || e.mw === 'guan' || e.mw === 'ping';
export const dishMw = (e: LexEntry) => LEX[e.mw ?? 'fen'] ?? LEX.fen;
