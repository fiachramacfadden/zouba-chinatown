// The learnable lexicon: every word the world can teach. Simplified characters as written in
// Singapore; pinyin one syllable per character with tone marks (citation tones, except the
// conventional 一 / 不 changes, which are written as said). Checked by scripts/validate-lexicon.ts.
import { LESSON_WORDS } from '../lessons/words';
import { STORY_WORDS } from '../story/words';

export type LexCat = 'vehicle' | 'colour' | 'street' | 'shop' | 'food' | 'tree' | 'place' | 'people' | 'number' | 'time' | 'grammar';

export const CAT_LABEL: Record<LexCat, { en: string; cn: string }> = {
  vehicle: { en: 'Vehicles', cn: '车' },
  colour: { en: 'Colours', cn: '颜色' },
  street: { en: 'Street & traffic', cn: '马路' },
  shop: { en: 'Shops & signs', cn: '商店' },
  food: { en: 'Food & drink', cn: '吃喝' },
  tree: { en: 'Trees & nature', cn: '树' },
  place: { en: 'Places', cn: '地方' },
  people: { en: 'People & greetings', cn: '人' },
  number: { en: 'Numbers & money', cn: '数字' },
  time: { en: 'Time & weather', cn: '天气' },
  grammar: { en: 'Little words', cn: '语法' },
};

export interface LexEntry {
  id: string;
  hz: string;
  /** one syllable per character, space separated, tone marks */
  py: string;
  en: string;
  cat: LexCat;
  /** literal meaning of the parts, when it helps */
  lit?: string;
  /** "How it works": one grammar or usage note */
  how?: string;
  /** Singapore usage note (only where true) */
  sg?: string;
  /** measure word used to count it */
  mw?: string;
  /** an example sentence: hanzi, pinyin, English */
  ex?: [string, string, string];
}

const L: LexEntry[] = [];
const add = (cat: LexCat, list: Omit<LexEntry, 'cat'>[]) => list.forEach((e) => L.push({ ...e, cat }));

// ---------------------------------------------------------------- vehicles
add('vehicle', [
  { id: 'che', hz: '车', py: 'chē', en: 'car; vehicle', mw: 'liang', how: 'Count vehicles with 辆 liàng: 一辆车 yí liàng chē, "one car". 车 on its own covers almost anything on wheels.', ex: ['这辆车很新。', 'zhè liàng chē hěn xīn.', 'This car is very new.'] },
  { id: 'qiche', hz: '汽车', py: 'qì chē', en: 'motor car', lit: 'steam + vehicle', mw: 'liang', how: '汽 is steam or gas; the word dates from early motor cars. In speech most people just say 车.', ex: ['路上汽车很多。', 'lù shang qì chē hěn duō.', 'There are lots of cars on the road.'] },
  { id: 'chuzuche', hz: '出租车', py: 'chū zū chē', en: 'taxi', lit: 'out + rent + vehicle: a car for hire', mw: 'liang', sg: 'Singaporeans also say 德士 déshì, from the English "taxi". Both are understood.', how: '出租 means "to rent out". You will see 出租 on empty shops too: same word, "for rent".', ex: ['我们坐出租车去吧。', 'wǒ men zuò chū zū chē qù ba.', "Let's take a taxi."] },
  { id: 'deshi', hz: '德士', py: 'dé shì', en: 'taxi (Singapore)', sg: 'A Singapore and Malaysia word, a sound loan from English "taxi". Mainland speakers say 出租车.', how: 'The characters are chosen for sound, not meaning (德 virtue, 士 scholar).', mw: 'liang', ex: ['德士来了！', 'dé shì lái le!', "Here comes a taxi!"] },
  { id: 'bashi', hz: '巴士', py: 'bā shì', en: 'bus', sg: 'The everyday Singapore word, a sound loan from English "bus". In mainland China it is 公交车.', mw: 'liang', how: 'Like 德士, 巴士 is chosen for sound. 士 shows up in many loanwords.', ex: ['巴士到了，快上车！', 'bā shì dào le, kuài shàng chē!', 'The bus is here, get on quick!'] },
  { id: 'gongjiaoche', hz: '公交车', py: 'gōng jiāo chē', en: 'bus (mainland word)', lit: 'public + transport + vehicle', mw: 'liang', sg: 'Understood everywhere, but in Singapore you will mostly hear 巴士.', ex: ['公交车站在前面。', 'gōng jiāo chē zhàn zài qián mian.', 'The bus stop is just ahead.'] },
  { id: 'shuangceng', hz: '双层巴士', py: 'shuāng céng bā shì', en: 'double-decker bus', lit: 'double + storey + bus', mw: 'liang', sg: "Most of Singapore's bus fleet is double-deckers.", ex: ['我喜欢坐双层巴士的上层。', 'wǒ xǐ huan zuò shuāng céng bā shì de shàng céng.', 'I like sitting on the top deck of a double-decker.'] },
  { id: 'jingche', hz: '警车', py: 'jǐng chē', en: 'police car', lit: 'alert + vehicle', mw: 'liang', how: '警 is "alert, warn": 警察 police, 警车 police car.', ex: ['小心，后面有警车！', 'xiǎo xīn, hòu mian yǒu jǐng chē!', "Careful, there's a police car behind!"] },
  { id: 'huoche', hz: '货车', py: 'huò chē', en: 'lorry; goods vehicle', lit: 'goods + vehicle', mw: 'liang', how: 'Do not mix it up with 火车 huǒchē, "train" (fire + vehicle). Only the tone and the character differ.', ex: ['货车停在店门口。', 'huò chē tíng zài diàn mén kǒu.', 'The lorry is parked outside the shop.'] },
  { id: 'luoli', hz: '罗里', py: 'luó lǐ', en: 'lorry (Singapore)', sg: 'A Singapore and Malaysia sound loan from English "lorry" (also written 罗厘). Standard Mandarin says 货车 or 卡车.', mw: 'liang' },
  { id: 'mianbaoche', hz: '面包车', py: 'miàn bāo chē', en: 'van; minivan', lit: 'bread + vehicle: a loaf-shaped car', mw: 'liang', ex: ['那辆白色的面包车是送货的。', 'nà liàng bái sè de miàn bāo chē shì sòng huò de.', 'That white van is for deliveries.'] },
  { id: 'paoche', hz: '跑车', py: 'pǎo chē', en: 'sports car', lit: 'run + car', mw: 'liang', ex: ['哇，好漂亮的跑车！', 'wā, hǎo piào liang de pǎo chē!', 'Wow, what a beautiful sports car!'] },
  { id: 'motuoche', hz: '摩托车', py: 'mó tuō chē', en: 'motorbike', lit: 'sound loan "motor" + vehicle', mw: 'liang' },
  { id: 'zixingche', hz: '自行车', py: 'zì xíng chē', en: 'bicycle', lit: 'self + move + vehicle', mw: 'liang', sg: 'Many Singaporeans say 脚车 jiǎochē, "foot car".' },
  { id: 'siji', hz: '司机', py: 'sī jī', en: 'driver', lit: 'operate + machine', how: 'Polite and normal: call a taxi or bus driver 司机 when you talk to them.', ex: ['司机，请在这里停车。', 'sī jī, qǐng zài zhè lǐ tíng chē.', 'Driver, please stop here.'] },
  { id: 'kaiche', hz: '开车', py: 'kāi chē', en: 'to drive', lit: 'open / operate + car', how: '开 "open" also means to operate a vehicle: 开车 drive a car, 开船 sail a boat.', ex: ['你会开车吗？', 'nǐ huì kāi chē ma?', 'Can you drive?'] },
  { id: 'shangche', hz: '上车', py: 'shàng chē', en: 'get in (a vehicle)', lit: 'up + vehicle', how: '上 up / on and 下 down / off pair with vehicles: 上车 get on, 下车 get off.', ex: ['快上车！', 'kuài shàng chē!', 'Get in, quick!'] },
  { id: 'xiache', hz: '下车', py: 'xià chē', en: 'get out (of a vehicle)', lit: 'down + vehicle', ex: ['我在这里下车。', 'wǒ zài zhè lǐ xià chē.', "I'll get out here."] },
  { id: 'tingche', hz: '停车', py: 'tíng chē', en: 'to park; to stop the car', lit: 'stop + vehicle', ex: ['这里不可以停车。', 'zhè lǐ bù kě yǐ tíng chē.', "You can't park here."] },
  { id: 'chepai', hz: '车牌', py: 'chē pái', en: 'number plate', lit: 'vehicle + plate', sg: 'Singapore plates start with S (private cars) or SH (taxis).' },
  { id: 'ditie', hz: '地铁', py: 'dì tiě', en: 'MRT; underground train', lit: 'ground + iron (rail)', sg: 'The MRT is called 地铁 in Singapore Mandarin.', ex: ['我们坐地铁去吧。', 'wǒ men zuò dì tiě qù ba.', "Let's take the MRT."] },
  { id: 'ditiezhan', hz: '地铁站', py: 'dì tiě zhàn', en: 'MRT station', lit: 'MRT + station', ex: ['地铁站在哪里？', 'dì tiě zhàn zài nǎ lǐ?', 'Where is the MRT station?'] },
]);

// ---------------------------------------------------------------- colours
add('colour', [
  { id: 'yanse', hz: '颜色', py: 'yán sè', en: 'colour', how: 'Colours are usually said with 色 "colour": 红色 red. Before a noun, add 的: 红色的车.', ex: ['你喜欢什么颜色？', 'nǐ xǐ huan shén me yán sè?', 'What colour do you like?'] },
  { id: 'hongse', hz: '红色', py: 'hóng sè', en: 'red', how: 'Red is the lucky colour: red packets 红包 at Chinese New Year.', ex: ['红色的灯笼很漂亮。', 'hóng sè de dēng long hěn piào liang.', 'The red lanterns are beautiful.'] },
  { id: 'lanse', hz: '蓝色', py: 'lán sè', en: 'blue', ex: ['那辆车是蓝色的。', 'nà liàng chē shì lán sè de.', 'That car is blue.'] },
  { id: 'huangse', hz: '黄色', py: 'huáng sè', en: 'yellow', ex: ['黄色的德士很好认。', 'huáng sè de dé shì hěn hǎo rèn.', 'Yellow taxis are easy to spot.'] },
  { id: 'lvse', hz: '绿色', py: 'lǜ sè', en: 'green', how: 'lǜ has the ü sound: round your lips as for "oo" and say "ee".', ex: ['绿灯了，走吧！', 'lǜ dēng le, zǒu ba!', "It's green, let's go!"] },
  { id: 'baise', hz: '白色', py: 'bái sè', en: 'white', ex: ['白色的车最多。', 'bái sè de chē zuì duō.', 'White cars are the most common.'] },
  { id: 'heise', hz: '黑色', py: 'hēi sè', en: 'black' },
  { id: 'huise', hz: '灰色', py: 'huī sè', en: 'grey', lit: 'ash colour' },
  { id: 'yinse', hz: '银色', py: 'yín sè', en: 'silver', lit: 'silver colour' },
  { id: 'jinse', hz: '金色', py: 'jīn sè', en: 'gold (colour)', lit: 'gold colour' },
  { id: 'zise', hz: '紫色', py: 'zǐ sè', en: 'purple' },
  { id: 'chengse', hz: '橙色', py: 'chéng sè', en: 'orange (colour)', lit: 'orange (the fruit) colour' },
  { id: 'fenhongse', hz: '粉红色', py: 'fěn hóng sè', en: 'pink', lit: 'powder + red' },
]);

// ---------------------------------------------------------------- little words and measure words
add('grammar', [
  { id: 'de', hz: '的', py: 'de', en: 'links a description to a noun', how: 'Describer + 的 + noun: 蓝色的车 "blue car", 我的车 "my car". Always neutral tone, light and short.', ex: ['这是我的车。', 'zhè shì wǒ de chē.', 'This is my car.'] },
  { id: 'liang', hz: '辆', py: 'liàng', en: 'measure word for vehicles', how: 'Number + measure word + noun: 两辆巴士 liǎng liàng bāshì, "two buses". Use 辆 for anything with wheels.', ex: ['那里有三辆德士。', 'nà lǐ yǒu sān liàng dé shì.', 'There are three taxis over there.'] },
  { id: 'ke', hz: '棵', py: 'kē', en: 'measure word for trees and plants', how: '一棵树 yì kē shù "a tree". The 木 on the left tells you it is about wood and plants.', ex: ['这棵树很高。', 'zhè kē shù hěn gāo.', 'This tree is very tall.'] },
  { id: 'jia', hz: '家', py: 'jiā', en: 'home; measure word for shops', how: '家 means "home", and it counts businesses: 一家店 yì jiā diàn, "a shop".', ex: ['这家店很老。', 'zhè jiā diàn hěn lǎo.', 'This shop is very old.'] },
  { id: 'ge', hz: '个', py: 'gè', en: 'general measure word', how: 'The all-purpose counter: 一个人 yí ge rén, "one person". After a number it is often said lightly.', ex: ['我要一个包子。', 'wǒ yào yí gè bāo zi.', "I'd like one bun."] },
  { id: 'zuo-mw', hz: '座', py: 'zuò', en: 'measure word for buildings, bridges, temples', how: '一座庙 yí zuò miào "a temple", 一座桥 "a bridge": big, fixed things.', ex: ['这座庙很有名。', 'zhè zuò miào hěn yǒu míng.', 'This temple is famous.'] },
  { id: 'wan', hz: '碗', py: 'wǎn', en: 'bowl (also a measure word)', how: '一碗面 yì wǎn miàn "a bowl of noodles": containers count what is in them.', ex: ['老板，一碗粥！', 'lǎo bǎn, yì wǎn zhōu!', 'Boss, a bowl of porridge!'] },
  { id: 'bei', hz: '杯', py: 'bēi', en: 'cup (also a measure word)', ex: ['一杯咖啡，谢谢。', 'yì bēi kā fēi, xiè xie.', 'A coffee, please.'] },
  { id: 'zhe', hz: '这', py: 'zhè', en: 'this', how: '这 this / 那 that, then a measure word: 这辆车 "this car", 那棵树 "that tree".' },
  { id: 'na', hz: '那', py: 'nà', en: 'that' },
  { id: 'shi', hz: '是', py: 'shì', en: 'to be (am / is / are)', how: '是 links two nouns: 这是巴士站 "this is a bus stop". Adjectives do not need it: 车很新 "the car is new".', ex: ['这是巴士站。', 'zhè shì bā shì zhàn.', 'This is a bus stop.'] },
  { id: 'zai', hz: '在', py: 'zài', en: 'at; to be located at', how: 'Thing + 在 + place: 巴士站在前面 "the bus stop is ahead". 在哪里 asks "where?"', ex: ['你在哪里？', 'nǐ zài nǎ lǐ?', 'Where are you?'] },
  { id: 'you', hz: '有', py: 'yǒu', en: 'to have; there is', ex: ['这里有很多树。', 'zhè lǐ yǒu hěn duō shù.', 'There are lots of trees here.'] },
]);

// ---------------------------------------------------------------- street and traffic
add('street', [
  { id: 'lu', hz: '路', py: 'lù', en: 'road', how: 'Road names end in 路 (Road) or 街 (Street): 桥南路 South Bridge Road.', ex: ['这条路很长。', 'zhè tiáo lù hěn cháng.', 'This road is very long.'] },
  { id: 'jie', hz: '街', py: 'jiē', en: 'street', ex: ['宝塔街很热闹。', 'bǎo tǎ jiē hěn rè nao.', 'Pagoda Street is very lively.'] },
  { id: 'malu', hz: '马路', py: 'mǎ lù', en: 'road (the street you cross)', lit: 'horse + road', how: 'Roads were once for horses. 过马路 guò mǎlù is "to cross the road".', ex: ['过马路要小心。', 'guò mǎ lù yào xiǎo xīn.', 'Be careful crossing the road.'] },
  { id: 'guomalu', hz: '过马路', py: 'guò mǎ lù', en: 'to cross the road', lit: 'pass + road' },
  { id: 'honglvdeng', hz: '红绿灯', py: 'hóng lǜ dēng', en: 'traffic lights', lit: 'red + green + light', how: 'A neat compound: name the colours, add 灯 light. 红灯 red light, 绿灯 green light.', ex: ['红灯停，绿灯行。', 'hóng dēng tíng, lǜ dēng xíng.', 'Red means stop, green means go.'] },
  { id: 'hongdeng', hz: '红灯', py: 'hóng dēng', en: 'red light' },
  { id: 'lvdeng', hz: '绿灯', py: 'lǜ dēng', en: 'green light' },
  { id: 'renxinghengdao', hz: '人行横道', py: 'rén xíng héng dào', en: 'pedestrian crossing', lit: 'people + walk + across + way', ex: ['请走人行横道。', 'qǐng zǒu rén xíng héng dào.', 'Please use the pedestrian crossing.'] },
  { id: 'banmaxian', hz: '斑马线', py: 'bān mǎ xiàn', en: 'zebra crossing', lit: 'zebra + line', how: '斑马 is "striped horse", a zebra. Add 线 line and you get the crossing.' },
  { id: 'xingren', hz: '行人', py: 'xíng rén', en: 'pedestrian', lit: 'walking + person' },
  { id: 'ting', hz: '停', py: 'tíng', en: 'stop', how: 'The 亻 person radical: a person resting at a pavilion (亭). 停车 stop the car, 停车场 car park.', sg: 'Singapore STOP signs read "STOP" in English; 停 is what you would say.' },
  { id: 'jinzhi', hz: '禁止', py: 'jìn zhǐ', en: 'forbidden; do not', lit: 'forbid + stop', how: '禁止 + verb is a ban on a sign: 禁止停车 no stopping, 禁止右转 no right turn.' },
  { id: 'jinzhijinru', hz: '禁止进入', py: 'jìn zhǐ jìn rù', en: 'no entry', lit: 'forbid + stop + advance + enter', how: '禁止 + verb = "do not ...": 禁止停车 no parking, 禁止吸烟 no smoking.' },
  { id: 'danxingdao', hz: '单行道', py: 'dān xíng dào', en: 'one-way street', lit: 'single + travel + way' },
  { id: 'xiansu', hz: '限速', py: 'xiàn sù', en: 'speed limit', lit: 'limit + speed', ex: ['这里限速五十公里。', 'zhè lǐ xiàn sù wǔ shí gōng lǐ.', 'The speed limit here is 50 km/h.'] },
  { id: 'xiangao', hz: '限高', py: 'xiàn gāo', en: 'height limit', lit: 'limit + height' },
  { id: 'diaotou', hz: '掉头', py: 'diào tóu', en: 'U-turn', lit: 'turn + head' },
  { id: 'ranglu', hz: '让路', py: 'ràng lù', en: 'give way', lit: 'yield + road' },
  { id: 'zuozhuan', hz: '左转', py: 'zuǒ zhuǎn', en: 'turn left', ex: ['前面左转。', 'qián mian zuǒ zhuǎn.', 'Turn left up ahead.'] },
  { id: 'youzhuan', hz: '右转', py: 'yòu zhuǎn', en: 'turn right', ex: ['在红绿灯右转。', 'zài hóng lǜ dēng yòu zhuǎn.', 'Turn right at the traffic lights.'] },
  { id: 'zhizou', hz: '直走', py: 'zhí zǒu', en: 'go straight', how: 'Two 3rd tones never sit together in speech, but here only 走 is 3rd: zhí zǒu, a rise then a dip.' },
  { id: 'kaozuo', hz: '靠左', py: 'kào zuǒ', en: 'keep left', lit: 'lean on + left', sg: 'Singapore drives on the left.' },
  { id: 'tingchechang', hz: '停车场', py: 'tíng chē chǎng', en: 'car park', lit: 'stop + car + ground' },
  { id: 'bashizhan', hz: '巴士站', py: 'bā shì zhàn', en: 'bus stop', lit: 'bus + station', sg: 'The usual Singapore word. In the mainland: 公交车站.', how: '站 means "stand" and "station": where you stand and wait.', ex: ['巴士站在对面。', 'bā shì zhàn zài duì miàn.', 'The bus stop is across the road.'] },
  { id: 'gongjiaochezhan', hz: '公交车站', py: 'gōng jiāo chē zhàn', en: 'bus stop (mainland word)', sg: 'Understood in Singapore, but people mostly say 巴士站.' },
  { id: 'dengche', hz: '等车', py: 'děng chē', en: 'to wait for a bus or car', lit: 'wait + vehicle', ex: ['我在巴士站等车。', 'wǒ zài bā shì zhàn děng chē.', "I'm waiting at the bus stop."] },
  { id: 'deshizhan', hz: '德士站', py: 'dé shì zhàn', en: 'taxi stand', sg: 'Singapore word (taxi stand); in the mainland 出租车站.' },
  { id: 'lupai', hz: '路牌', py: 'lù pái', en: 'street sign', lit: 'road + plate', sg: 'In the conservation area, street signs also carry the Chinese name.' },
  { id: 'ludeng', hz: '路灯', py: 'lù dēng', en: 'street lamp', lit: 'road + lamp' },
  { id: 'jiansudai', hz: '减速带', py: 'jiǎn sù dài', en: 'road hump', lit: 'reduce + speed + strip' },
  { id: 'manxing', hz: '慢行', py: 'màn xíng', en: 'go slow', lit: 'slow + go' },
  { id: 'zhan-station', hz: '站', py: 'zhàn', en: 'stop; station; to stand', how: '站 is both "to stand" and "a station": 巴士站, 地铁站, 德士站.' },
]);

// ---------------------------------------------------------------- shops and signs
add('shop', [
  { id: 'dian', hz: '店', py: 'diàn', en: 'shop', mw: 'jia', how: 'Add 店 to what is sold: 茶 tea → 茶店. Count shops with 家: 一家店.', ex: ['这家店卖什么？', 'zhè jiā diàn mài shén me?', 'What does this shop sell?'] },
  { id: 'shangdian', hz: '商店', py: 'shāng diàn', en: 'shop; store', lit: 'trade + shop', mw: 'jia' },
  { id: 'zhaopai', hz: '招牌', py: 'zhāo pai', en: 'shop signboard', lit: 'beckon + board' },
  { id: 'mai', hz: '卖', py: 'mài', en: 'to sell', how: '卖 mài sell vs 买 mǎi buy: same sound, different tone. The seller has the extra 十 on top.', ex: ['这家店卖茶叶。', 'zhè jiā diàn mài chá yè.', 'This shop sells tea leaves.'] },
  { id: 'maidong', hz: '买', py: 'mǎi', en: 'to buy', ex: ['我想买这个。', 'wǒ xiǎng mǎi zhè ge.', "I'd like to buy this."] },
  { id: 'zhongyaodian', hz: '中药店', py: 'zhōng yào diàn', en: 'Chinese medicine shop', lit: 'Chinese + medicine + shop', sg: 'In Singapore English these are "medical halls"; inside you will find ginseng, herbs and dried roots.', mw: 'jia' },
  { id: 'yao', hz: '药', py: 'yào', en: 'medicine', how: '艹 grass on top: medicine first came from plants.' },
  { id: 'yaofang', hz: '药房', py: 'yào fáng', en: 'pharmacy', lit: 'medicine + room', mw: 'jia' },
  { id: 'kafeidian', hz: '咖啡店', py: 'kā fēi diàn', en: 'coffee shop', sg: 'A Singapore coffee shop is a kopitiam (Hokkien: kopi + tiam "shop"): stalls round shared tables.', mw: 'jia' },
  { id: 'chazhuang', hz: '茶庄', py: 'chá zhuāng', en: 'tea merchant', lit: 'tea + house', sg: 'Chinatown has old tea houses where you can smell the leaves before you buy.', mw: 'jia' },
  { id: 'bingjia', hz: '饼家', py: 'bǐng jiā', en: 'pastry shop', lit: 'cake + house', how: '饼 is a round cake or biscuit: 月饼 mooncake.', mw: 'jia' },
  { id: 'mianbaodian', hz: '面包店', py: 'miàn bāo diàn', en: 'bakery', lit: 'bread + shop', mw: 'jia' },
  { id: 'rougan', hz: '肉干', py: 'ròu gān', en: 'bak kwa (sweet dried meat)', lit: 'meat + dry', sg: '"Bak kwa" is the Hokkien name; queues stretch down the street before Chinese New Year.', ex: ['肉干又香又甜。', 'ròu gān yòu xiāng yòu tián.', 'Bak kwa is fragrant and sweet.'] },
  { id: 'jindian', hz: '金店', py: 'jīn diàn', en: 'goldsmith', lit: 'gold + shop', sg: 'Gold jewellery is a traditional wedding gift.', mw: 'jia' },
  { id: 'zhubaodian', hz: '珠宝店', py: 'zhū bǎo diàn', en: 'jewellery shop', lit: 'pearl + treasure + shop', mw: 'jia' },
  { id: 'huanqian', hz: '换钱', py: 'huàn qián', en: 'to change money', lit: 'exchange + money', sg: 'Money changers in Chinatown often have the best rates in town.' },
  { id: 'jinianpin', hz: '纪念品', py: 'jì niàn pǐn', en: 'souvenir', lit: 'remember + item', ex: ['这个纪念品多少钱？', 'zhè ge jì niàn pǐn duō shao qián?', 'How much is this souvenir?'] },
  { id: 'bingxiangtie', hz: '冰箱贴', py: 'bīng xiāng tiē', en: 'fridge magnet', lit: 'ice + box + stick: something you stick on the fridge', how: '冰箱 "ice box" is a fridge; 贴 is to stick on.' },
  { id: 'yuweishi', hz: '鱼尾狮', py: 'yú wěi shī', en: 'Merlion', lit: 'fish + tail + lion', sg: "Singapore's lion-headed, fish-tailed mascot; the original statue spouts water at Merlion Park." },
  { id: 'huanyingguanglin', hz: '欢迎光临', py: 'huān yíng guāng lín', en: 'welcome (to our shop)', lit: 'happily + greet + light + arrive: your presence brightens the place', how: 'A shop greeting, said by staff or printed over the door. You do not answer it; a smile or 谢谢 is enough.' },
  { id: 'zahuodian', hz: '杂货店', py: 'zá huò diàn', en: 'provision shop', lit: 'mixed + goods + shop', sg: 'Old-style provision shops sell rice, dried goods and a bit of everything.', mw: 'jia' },
  { id: 'bianlidian', hz: '便利店', py: 'biàn lì diàn', en: 'convenience store', lit: 'convenient + shop', mw: 'jia' },
  { id: 'caifeng', hz: '裁缝', py: 'cái feng', en: 'tailor', lit: 'cut + sew' },
  { id: 'wujindian', hz: '五金店', py: 'wǔ jīn diàn', en: 'hardware shop', lit: 'five metals + shop', mw: 'jia' },
  { id: 'xiangzhudian', hz: '香烛店', py: 'xiāng zhú diàn', en: 'joss stick and candle shop', lit: 'incense + candle + shop', how: '香 is both "fragrant" and "incense".', mw: 'jia' },
  { id: 'huiguan', hz: '会馆', py: 'huì guǎn', en: 'clan association', lit: 'gather + hall', sg: 'Clan associations helped new arrivals who shared a surname or home town find work and a bed.' },
  { id: 'jiudian', hz: '酒店', py: 'jiǔ diàn', en: 'hotel', lit: 'wine + shop', how: 'Literally a wine shop, but today it means a hotel.', mw: 'jia' },
  { id: 'canguan', hz: '餐馆', py: 'cān guǎn', en: 'restaurant', lit: 'meal + hall', mw: 'jia' },
  { id: 'jiuba', hz: '酒吧', py: 'jiǔ bā', en: 'bar', lit: 'alcohol + loan sound "bar"', mw: 'jia' },
  { id: 'zhensuo', hz: '诊所', py: 'zhěn suǒ', en: 'clinic', lit: 'examine + place', mw: 'jia' },
  { id: 'meirongyuan', hz: '美容院', py: 'měi róng yuàn', en: 'beauty salon', lit: 'beautify + face + courtyard', mw: 'jia' },
  { id: 'budian', hz: '布店', py: 'bù diàn', en: 'fabric shop', lit: 'cloth + shop', mw: 'jia' },
  { id: 'chuzu', hz: '出租', py: 'chū zū', en: 'for rent', lit: 'out + rent', how: 'Same 出租 as in 出租车 "taxi", a car for hire.' },
  { id: 'kaimen', hz: '开门', py: 'kāi mén', en: 'open (for business)', lit: 'open + door' },
  { id: 'guanmen', hz: '关门', py: 'guān mén', en: 'closed', lit: 'shut + door' },
  { id: 'laozihao', hz: '老字号', py: 'lǎo zì hào', en: 'long-established brand', lit: 'old + name + mark' },
  { id: 'caidan', hz: '菜单', py: 'cài dān', en: 'menu', lit: 'dishes + list' },
]);

// ---------------------------------------------------------------- food and drink
add('food', [
  { id: 'jifan', hz: '鸡饭', py: 'jī fàn', en: 'chicken rice', sg: "Singapore's national dish: poached chicken on rice cooked in chicken stock.", ex: ['老板，一盘鸡饭！', 'lǎo bǎn, yì pán jī fàn!', 'Boss, one chicken rice!'] , mw: 'fen' },
  { id: 'hainanjifan', hz: '海南鸡饭', py: 'hǎi nán jī fàn', en: 'Hainanese chicken rice', lit: 'Hainan + chicken + rice', how: '海南 is an island province of China; the dish came with Hainanese migrants.' , mw: 'fen' },
  { id: 'shaoya', hz: '烧鸭', py: 'shāo yā', en: 'roast duck', lit: 'roast + duck' , mw: 'fen' },
  { id: 'chashao', hz: '叉烧', py: 'chā shāo', en: 'char siu (barbecued pork)', lit: 'fork + roast: meat roasted on a fork' , mw: 'fen' },
  { id: 'shaorou', hz: '烧肉', py: 'shāo ròu', en: 'roast pork', lit: 'roast + meat' , mw: 'fen' },
  { id: 'yuntunmian', hz: '云吞面', py: 'yún tūn miàn', en: 'wonton noodles', lit: 'cloud + swallow + noodles', sg: '"Wanton mee" on Singapore menus.' , mw: 'wan' },
  { id: 'zhou', hz: '粥', py: 'zhōu', en: 'porridge; congee', how: '米 rice in the middle, between two 弓 shapes.', ex: ['早上吃粥很舒服。', 'zǎo shang chī zhōu hěn shū fu.', 'Porridge is comforting in the morning.'] , mw: 'wan' },
  { id: 'libing', hz: '蛎饼', py: 'lì bǐng', en: 'Fuzhou oyster cake', lit: 'oyster + cake' , mw: 'ge' },
  { id: 'fujianmian', hz: '福建面', py: 'fú jiàn miàn', en: 'Hokkien mee', lit: 'Fujian + noodles', sg: 'Singapore Hokkien mee is prawn noodles fried in stock, with sambal and lime.' , mw: 'pan' },
  { id: 'lasha', hz: '叻沙', py: 'lè shā', en: 'laksa', sg: 'Spicy coconut noodle soup; 叻沙 is a sound loan.' , mw: 'wan' },
  { id: 'luobogao', hz: '萝卜糕', py: 'luó bo gāo', en: 'carrot cake (radish cake)', lit: 'radish + cake', sg: 'Singapore "carrot cake" is white radish cake fried with egg, white or black (with sweet sauce). No carrots.' , mw: 'pan' },
  { id: 'ganzheshui', hz: '甘蔗水', py: 'gān zhè shuǐ', en: 'sugarcane juice', lit: 'sugarcane + water' , mw: 'bei' },
  { id: 'yezi', hz: '椰子', py: 'yē zi', en: 'coconut' , mw: 'ge' },
  { id: 'kafei', hz: '咖啡', py: 'kā fēi', en: 'coffee', sg: 'At a kopitiam, coffee is "kopi" (the Malay word): strong, with condensed milk and sugar by default. Add-ons are Hokkien: O 乌 black, peng 冰 iced; C means evaporated milk.', ex: ['一杯咖啡，少糖。', 'yì bēi kā fēi, shǎo táng.', 'A coffee, less sugar.'] , mw: 'bei' },
  { id: 'cha', hz: '茶', py: 'chá', en: 'tea', sg: 'At a kopitiam, tea is "teh" (from Hokkien 茶 tê), with condensed milk by default. Teh tarik (Malay "pulled") is poured from a height to froth it.' , mw: 'bei' },
  { id: 'lacha', hz: '拉茶', py: 'lā chá', en: 'teh tarik (pulled tea)', lit: 'pull + tea' , mw: 'bei' },
  { id: 'kayatusi', hz: '咖椰吐司', py: 'kā yē tǔ sī', en: 'kaya toast', sg: 'Toast with kaya (coconut egg jam) and butter, eaten with soft-boiled eggs and kopi.' , mw: 'fen' },
  { id: 'banshoudan', hz: '半生熟蛋', py: 'bàn shēng shú dàn', en: 'soft-boiled eggs', lit: 'half + raw + cooked + egg' , mw: 'fen' },
  { id: 'youtiao', hz: '油条', py: 'yóu tiáo', en: 'fried dough stick', lit: 'oil + strip', sg: 'Also called "you char kway"; dipped in porridge or soy milk.' , mw: 'tiao' },
  { id: 'chunjuan', hz: '春卷', py: 'chūn juǎn', en: 'spring roll', lit: 'spring + roll' , mw: 'tiao' },
  { id: 'wuxiang', hz: '五香', py: 'wǔ xiāng', en: 'ngoh hiang (five-spice rolls)', lit: 'five + fragrant', sg: 'Ngoh hiang is the Hokkien way of saying 五香: five-spice pork and prawn rolls, fried, usually served as a mixed platter of fritters.' , mw: 'tiao' },
  { id: 'doufu', hz: '豆腐', py: 'dòu fu', en: 'tofu', lit: 'bean + curd' },
  { id: 'yuwan', hz: '鱼丸', py: 'yú wán', en: 'fish ball', lit: 'fish + ball' },
  { id: 'juhuacha', hz: '菊花茶', py: 'jú huā chá', en: 'chrysanthemum tea', lit: 'chrysanthemum + flower + tea' , mw: 'bei' },
  { id: 'douhuashui', hz: '豆花水', py: 'dòu huā shuǐ', en: 'soy milk', sg: 'The usual Singapore hawker name for soy milk (the mainland says 豆浆).' , mw: 'bei' },
  { id: 'madishui', hz: '马蹄水', py: 'mǎ tí shuǐ', en: 'water chestnut drink', lit: 'horse + hoof + water: water chestnuts look like hooves' , mw: 'bei' },
  { id: 'taocan', hz: '套餐', py: 'tào cān', en: 'set meal', lit: 'set + meal', sg: "Ya Kuan's and Tong Ann's kaya toast sets come with two soft-boiled eggs and a kopi or teh.", ex: ['我要一份咖椰吐司套餐。', 'wǒ yào yí fèn kā yē tǔ sī tào cān.', 'One kaya toast set, please.'] },
  { id: 'naicha', hz: '奶茶', py: 'nǎi chá', en: 'milk tea (teh)', lit: 'milk + tea', sg: 'At a kopitiam this is "teh": tea with condensed milk. Teh-O is without milk.' },
  { id: 'gouqi', hz: '枸杞', py: 'gǒu qǐ', en: 'wolfberry (goji)', how: 'Two 3rd tones: say góu qǐ.', sg: 'Sold by weight at Chinatown medical halls; a handful goes into soups and herbal tea.' },
  { id: 'renshen', hz: '人参', py: 'rén shēn', en: 'ginseng', lit: 'person + root: the root looks like a little person', how: '参 is shēn here (ginseng) but cān in 参观 "visit".' },
  { id: 'dianxin', hz: '点心', py: 'diǎn xin', en: 'dim sum', lit: 'touch + heart' },
  { id: 'mian', hz: '面', py: 'miàn', en: 'noodles', how: '面 also means "face" and "side": 前面 in front.' },
  { id: 'fan', hz: '饭', py: 'fàn', en: 'cooked rice; meal', how: '吃饭 "eat rice" means "have a meal". 饣 is the food radical.' },
  { id: 'tang', hz: '汤', py: 'tāng', en: 'soup', how: 'tāng soup vs táng sugar (糖): a tone pair worth hearing.' },
  { id: 'shui', hz: '水', py: 'shuǐ', en: 'water' },
  { id: 'bing', hz: '冰', py: 'bīng', en: 'ice', ex: ['加冰吗？', 'jiā bīng ma?', 'With ice?'] },
  { id: 'la', hz: '辣', py: 'là', en: 'spicy', ex: ['不要太辣。', 'bú yào tài là.', 'Not too spicy.'] },
  { id: 'haochi', hz: '好吃', py: 'hǎo chī', en: 'delicious', lit: 'good + eat', ex: ['这个鸡饭真好吃！', 'zhè ge jī fàn zhēn hǎo chī!', 'This chicken rice is really good!'] },
  { id: 'liulian', hz: '榴莲', py: 'liú lián', en: 'durian', sg: 'The "king of fruits". Not allowed on the MRT!' },
  { id: 'dabao', hz: '打包', py: 'dǎ bāo', en: 'takeaway', lit: 'make + package', sg: '"Da bao" is used in Singapore English too.', ex: ['老板，打包！', 'lǎo bǎn, dǎ bāo!', 'Boss, takeaway please!'] },
  { id: 'kuaizi', hz: '筷子', py: 'kuài zi', en: 'chopsticks', how: '⺮ bamboo on top: chopsticks were bamboo.' },
  { id: 'shushizhongxin', hz: '熟食中心', py: 'shú shí zhōng xīn', en: 'hawker centre', lit: 'cooked + food + centre', sg: 'The official Chinese name: Maxwell Food Centre is 麦士威熟食中心. You will also hear 小贩中心.' },
  { id: 'tanwei', hz: '摊位', py: 'tān wèi', en: 'stall', lit: 'stall + place' },
  { id: 'ji', hz: '鸡', py: 'jī', en: 'chicken' },
  { id: 'ya', hz: '鸭', py: 'yā', en: 'duck', how: '鸟 "bird" on the right; 甲 on the left gives the sound.' },
  { id: 'zhurou', hz: '猪肉', py: 'zhū ròu', en: 'pork', lit: 'pig + meat' },
  { id: 'niurou', hz: '牛肉', py: 'niú ròu', en: 'beef', lit: 'cow + meat' },
  { id: 'yu', hz: '鱼', py: 'yú', en: 'fish', how: '鱼 sounds like 余 "surplus", so fish is served at New Year.' },
  { id: 'xia', hz: '虾', py: 'xiā', en: 'prawn; shrimp' },
  { id: 'dan', hz: '蛋', py: 'dàn', en: 'egg' },
  { id: 'chi', hz: '吃', py: 'chī', en: 'to eat', how: '口 mouth on the left.', ex: ['你吃饭了吗？', 'nǐ chī fàn le ma?', 'Have you eaten? (a common hello)'] },
  { id: 'he', hz: '喝', py: 'hē', en: 'to drink', ex: ['你想喝什么？', 'nǐ xiǎng hē shén me?', 'What would you like to drink?'] },
]);

// ---------------------------------------------------------------- trees and nature
add('tree', [
  { id: 'shu', hz: '树', py: 'shù', en: 'tree', mw: 'ke', how: 'Count trees with 棵 kē: 一棵树. The 木 "wood" radical marks plants and timber.', sg: 'Singapore calls itself a "City in Nature"; NParks surveys and tags its street trees.', ex: ['这棵树很高。', 'zhè kē shù hěn gāo.', 'This tree is very tall.'] },
  { id: 'yushu', hz: '雨树', py: 'yǔ shù', en: 'rain tree', lit: 'rain + tree', how: 'Its leaves fold up before rain, and water drips from the crown after a storm, so the name is a translation.', mw: 'ke' },
  { id: 'dunzhumu', hz: '盾柱木', py: 'dùn zhù mù', en: 'yellow flame tree', lit: 'shield + pillar + wood', sg: 'One of the most planted roadside trees in Singapore; covered in yellow flowers after dry spells.', mw: 'ke' },
  { id: 'jidanhua', hz: '鸡蛋花', py: 'jī dàn huā', en: 'frangipani', lit: 'chicken + egg + flower: white petals with a yolk-yellow centre', mw: 'ke' },
  { id: 'zitan', hz: '印度紫檀', py: 'yìn dù zǐ tán', en: 'angsana', lit: 'India + purple + sandalwood', how: 'A tall shade tree with golden flowers that bloom all at once.', mw: 'ke' },
  { id: 'binglang', hz: '槟榔', py: 'bīng láng', en: 'areca palm (betel nut)', sg: 'Penang, 槟城 Bīngchéng, is named after this palm.', mw: 'ke' },
  { id: 'zonglvshu', hz: '棕榈树', py: 'zōng lǘ shù', en: 'palm tree', mw: 'ke' },
  { id: 'wangzong', hz: '王棕', py: 'wáng zōng', en: 'royal palm', lit: 'king + palm', mw: 'ke' },
  { id: 'fenghuangmu', hz: '凤凰木', py: 'fèng huáng mù', en: 'flame tree', lit: 'phoenix + wood', mw: 'ke' },
  { id: 'ziwei', hz: '紫薇', py: 'zǐ wēi', en: 'crape myrtle', lit: 'purple + small plant', mw: 'ke' },
  { id: 'dahuaziwei', hz: '大花紫薇', py: 'dà huā zǐ wēi', en: 'rose of India (giant crape myrtle)', lit: 'big + flower + crape myrtle', mw: 'ke' },
  { id: 'bailan', hz: '白兰', py: 'bái lán', en: 'white champaca', lit: 'white + orchid', how: 'Its flowers are very fragrant and often sold strung up as offerings.', mw: 'ke' },
  { id: 'roudoukou', hz: '肉豆蔻', py: 'ròu dòu kòu', en: 'nutmeg', how: 'The spice that once made these islands rich traders.', mw: 'ke' },
  { id: 'rongshu', hz: '榕树', py: 'róng shù', en: 'banyan; fig tree', mw: 'ke' },
  { id: 'putishu', hz: '菩提树', py: 'pú tí shù', en: 'bodhi tree', how: 'The Buddha found enlightenment under a bodhi tree, so temples plant them.', mw: 'ke' },
  { id: 'mangguo', hz: '芒果', py: 'máng guǒ', en: 'mango', mw: 'ke' },
  { id: 'fenglingmu', hz: '风铃木', py: 'fēng líng mù', en: 'trumpet tree', lit: 'wind + bell + wood', how: 'Its pink flowers bloom all at once, like cherry blossom, a few times a year.', mw: 'ke' },
  { id: 'jinputao', hz: '金蒲桃', py: 'jīn pú táo', en: 'golden penda', lit: 'gold + rose-apple', mw: 'ke' },
  { id: 'baiqianceng', hz: '白千层', py: 'bái qiān céng', en: 'gelam (paperbark)', lit: 'white + thousand + layers: its bark peels in papery sheets', mw: 'ke' },
  { id: 'lanrenshu', hz: '榄仁树', py: 'lǎn rén shù', en: 'sea almond', mw: 'ke' },
  { id: 'xiaoyelanren', hz: '小叶榄仁', py: 'xiǎo yè lǎn rén', en: 'Madagascar almond', lit: 'small + leaf + sea almond', how: 'Its branches grow out in neat flat tiers.', mw: 'ke' },
  { id: 'huangniumu', hz: '黄牛木', py: 'huáng niú mù', en: 'derum (Cratoxylum)', lit: 'yellow + cow + wood', mw: 'ke' },
  { id: 'yezishu', hz: '椰子树', py: 'yē zi shù', en: 'coconut palm', mw: 'ke' },
  { id: 'hua', hz: '花', py: 'huā', en: 'flower', how: '艹 grass on top, 化 "change" for the sound: plants that change.' },
  { id: 'yezi-leaf', hz: '叶子', py: 'yè zi', en: 'leaf' },
  { id: 'caodi', hz: '草地', py: 'cǎo dì', en: 'lawn; grass', lit: 'grass + ground' },
]);

// ---------------------------------------------------------------- places and buildings
add('place', [
  { id: 'he-river', hz: '河', py: 'hé', en: 'river', sg: 'The Singapore River is 新加坡河.' },
  { id: 'chuan', hz: '船', py: 'chuán', en: 'boat' },
  { id: 'chuanghu', hz: '窗户', py: 'chuāng hu', en: 'window', how: '户 is light here (neutral tone).' },
  { id: 'caise', hz: '彩色', py: 'cǎi sè', en: 'colourful' },
  { id: 'youju', hz: '邮局', py: 'yóu jú', en: 'post office' },
  { id: 'guohui', hz: '国会', py: 'guó huì', en: 'parliament' },
  { id: 'foyasi', hz: '佛牙寺', py: 'fó yá sì', en: 'Buddha Tooth Relic Temple', lit: 'Buddha + tooth + temple', sg: 'Its full name is 新加坡佛牙寺龙华院. It opened in 2007 and holds a tooth relic.', mw: 'zuo-mw', ex: ['佛牙寺在桥南路。', 'fó yá sì zài qiáo nán lù.', 'The Buddha Tooth Relic Temple is on South Bridge Road.'] },
  { id: 'si', hz: '寺', py: 'sì', en: 'Buddhist temple', how: '寺 is for Buddhist temples; 庙 for temples in general.' },
  { id: 'miao', hz: '庙', py: 'miào', en: 'temple', mw: 'zuo-mw', how: '广 is a roof; 由 underneath. Used for Chinese and Hindu temples alike.' },
  { id: 'mariamman', hz: '马里安曼兴都庙', py: 'mǎ lǐ ān màn xīng dū miào', en: 'Sri Mariamman Temple', sg: "Singapore's oldest Hindu temple, founded in 1827, right in Chinatown. 兴都 is how Singapore Mandarin writes \"Hindu\"." },
  { id: 'huijiaotang', hz: '回教堂', py: 'huí jiào táng', en: 'mosque', lit: 'Islam + hall', sg: 'Common in Singapore names (詹美回教堂 Jamae Mosque). 清真寺 is also used.' },
  { id: 'qingzhensi', hz: '清真寺', py: 'qīng zhēn sì', en: 'mosque', lit: 'pure + true + temple', how: '清真 also means halal: look for 清真 on hawker stalls.' },
  { id: 'jiamei', hz: '詹美回教堂', py: 'zhān měi huí jiào táng', en: 'Jamae Mosque (Chulia)', sg: 'Built in the 1830s by Tamil Muslims from the Coromandel coast.' },
  { id: 'zhenzhufang', hz: '珍珠坊', py: 'zhēn zhū fāng', en: "People's Park Complex", lit: 'pearl + lane', how: 'The area was once known as 珍珠巴刹, the Pearl market.' },
  { id: 'dianwu', hz: '店屋', py: 'diàn wū', en: 'shophouse', lit: 'shop + house', sg: 'Shop on the ground floor, home upstairs. Most of Chinatown is conserved shophouses.', ex: ['这排店屋很漂亮。', 'zhè pái diàn wū hěn piào liang.', 'This row of shophouses is beautiful.'] },
  { id: 'wujiaoji', hz: '五脚基', py: 'wǔ jiǎo jī', en: 'five-foot way', lit: 'five + foot + base', sg: 'The covered walkway in front of shophouses, from the Malay "kaki lima" (five feet).' },
  { id: 'niucheshui', hz: '牛车水', py: 'niú chē shuǐ', en: 'Chinatown (Singapore)', lit: 'ox + cart + water', sg: 'Ox carts once carried water here from wells. Singapore Chinatown has its own name, not 唐人街.' },
  { id: 'tangrenjie', hz: '唐人街', py: 'táng rén jiē', en: 'Chinatown (in general)', lit: 'Tang + people + street', how: 'The general word for Chinatowns abroad; in Singapore people say 牛车水.' },
  { id: 'dalou', hz: '大楼', py: 'dà lóu', en: 'large building', lit: 'big + storeyed building', mw: 'zuo-mw' },
  { id: 'baota', hz: '宝塔', py: 'bǎo tǎ', en: 'pagoda', lit: 'treasure + tower' },
  { id: 'denglong', hz: '灯笼', py: 'dēng long', en: 'lantern', lit: 'lamp + cage', ex: ['街上挂满了灯笼。', 'jiē shang guà mǎn le dēng long.', 'The street is hung with lanterns.'] },
  { id: 'xinjiapo', hz: '新加坡', py: 'xīn jiā pō', en: 'Singapore', how: 'A sound loan: 新 xīn also means "new".' },
  { id: 'maishiwei', hz: '麦士威', py: 'mài shì wēi', en: 'Maxwell', how: 'A sound loan for the English name: Maxwell Road, Maxwell Food Centre, Maxwell MRT.' },
  { id: 'qiao', hz: '桥', py: 'qiáo', en: 'bridge', how: '木 wood on the left: early bridges were timber.' },
  { id: 'menkou', hz: '门口', py: 'mén kǒu', en: 'entrance; doorway', lit: 'door + mouth' },
]);

// ---------------------------------------------------------------- people and greetings
add('people', [
  { id: 'nihao', hz: '你好', py: 'nǐ hǎo', en: 'hello', lit: 'you + good', how: 'Two 3rd tones in a row: the first one rises, so you say ní hǎo.', ex: ['你好！你吃饭了吗？', 'nǐ hǎo! nǐ chī fàn le ma?', 'Hi! Have you eaten?'] },
  { id: 'ninhao', hz: '您好', py: 'nín hǎo', en: 'hello (polite)', how: '您 is the polite "you": 你 with 心 "heart" underneath. Use it with older people.', sg: 'Singaporeans use 您 less than in Beijing; with older people a warm 你好 plus 安娣 or 安哥 is normal.' },
  { id: 'ayi', hz: '阿姨', py: 'ā yí', en: 'auntie', how: 'A friendly way to address an older woman, related or not.', sg: 'Singapore Mandarin also says 安娣 āndì, from the Singlish "auntie".' },
  { id: 'andi', hz: '安娣', py: 'ān dì', en: 'auntie (Singapore)', sg: 'From Singlish "auntie": a hawker, a neighbour, any older lady.' },
  { id: 'shushu', hz: '叔叔', py: 'shū shu', en: 'uncle', sg: 'In Singapore, older men are called 安哥 ānggē or just "uncle".' },
  { id: 'ange', hz: '安哥', py: 'ān gē', en: 'uncle (Singapore)', sg: 'From Singlish "uncle": the taxi driver, the kopi seller.' },
  { id: 'xiaopengyou', hz: '小朋友', py: 'xiǎo péng you', en: 'kid (friendly)', lit: 'little + friend', how: 'How adults talk to children: 小朋友，你好！' },
  { id: 'pengyou', hz: '朋友', py: 'péng you', en: 'friend' },
  { id: 'laoban', hz: '老板', py: 'lǎo bǎn', en: 'boss; shop owner', how: 'Two 3rd tones: say láo bǎn.', sg: 'In Singapore you call any hawker or shop owner 老板.', ex: ['老板，多少钱？', 'lǎo bǎn, duō shao qián?', 'Boss, how much?'] },
  { id: 'laobanniang', hz: '老板娘', py: 'lǎo bǎn niáng', en: "the boss's wife; lady boss" },
  { id: 'jingcha', hz: '警察', py: 'jǐng chá', en: 'police officer' },
  { id: 'tingxia', hz: '停下', py: 'tíng xià', en: 'stop! (halt)', lit: 'stop + down', how: 'What an officer shouts at someone on foot. For a driver it is 停车！', ex: ['警察！停下！', 'jǐng chá! tíng xià!', 'Police! Stop!'] },
  { id: 'buyaodong', hz: '不要动', py: 'bú yào dòng', en: "don't move!", lit: 'not + want + move', how: '不要 + a verb is a "don\'t" order. 不 is said bú before a 4th tone.', ex: ['举起手，不要动！', 'jǔ qǐ shǒu, bú yào dòng!', "Hands up, don't move!"] },
  { id: 'zhanzhu', hz: '站住', py: 'zhàn zhù', en: 'stop right there!', lit: 'stand + stay', how: 'A sharp order to someone walking or running away.' },
  { id: 'youke', hz: '游客', py: 'yóu kè', en: 'tourist', lit: 'travel + guest' },
  { id: 'ren', hz: '人', py: 'rén', en: 'person; people', how: 'A person walking: two legs.' },
  { id: 'xiexie', hz: '谢谢', py: 'xiè xie', en: 'thank you', how: 'The second 谢 is light (neutral tone).' },
  { id: 'zaijian', hz: '再见', py: 'zài jiàn', en: 'goodbye', lit: 'again + see' },
  { id: 'duibuqi', hz: '对不起', py: 'duì bu qǐ', en: 'sorry', how: 'For real apologies. For "excuse me", say 不好意思.' },
  { id: 'buhaoyisi', hz: '不好意思', py: 'bù hǎo yì si', en: 'excuse me; sorry (light)', sg: 'Heard all day in Singapore: squeezing past, calling a hawker, any small apology.' },
  { id: 'zaoshanghao', hz: '早上好', py: 'zǎo shang hǎo', en: 'good morning' },
  { id: 'xiawuhao', hz: '下午好', py: 'xià wǔ hǎo', en: 'good afternoon' },
  { id: 'wanshanghao', hz: '晚上好', py: 'wǎn shang hǎo', en: 'good evening' },
  { id: 'chifanlema', hz: '吃饭了吗', py: 'chī fàn le ma', en: 'have you eaten? (a greeting)', how: '了 marks it done, 吗 makes it a question. Answer 吃了 "I have".', sg: 'Older Singaporeans greet each other this way.' },
  { id: 'woshou', hz: '握手', py: 'wò shǒu', en: 'shake hands', lit: 'grip + hand' },
  { id: 'qing', hz: '请', py: 'qǐng', en: 'please', how: '请 goes first: 请坐 "please sit".' },
  { id: 'zuo-sit', hz: '坐', py: 'zuò', en: 'to sit; to ride (a bus, a train)', how: '坐 is for things you sit in: 坐巴士, 坐地铁. For a bicycle or motorbike, use 骑 qí.', ex: ['请坐。', 'qǐng zuò.', 'Please sit.'] },
  { id: 'nali', hz: '哪里', py: 'nǎ lǐ', en: 'where?', how: 'Two 3rd tones: say ná lǐ.' },
  { id: 'zainali', hz: '在哪里', py: 'zài nǎ lǐ', en: 'where is …?', how: 'Thing first, then 在哪里: 巴士站在哪里？ "Where is the bus stop?"', ex: ['巴士站在哪里？', 'bā shì zhàn zài nǎ lǐ?', 'Where is the bus stop?'] },
  { id: 'qu', hz: '去', py: 'qù', en: 'to go (to a place)', how: '去 + place: 去牛车水 "go to Chinatown". 走 is the walking itself.', ex: ['我要去牛车水。', 'wǒ yào qù niú chē shuǐ.', 'I want to go to Chinatown.'] },
  { id: 'kan', hz: '看', py: 'kàn', en: 'to look; to see; to read', how: 'A hand held over an eye.' },
  { id: 'ting-listen', hz: '听', py: 'tīng', en: 'to listen' },
  { id: 'han', hz: '喊', py: 'hǎn', en: 'to shout; to call out' },
  { id: 'jiangjia', hz: '讲价', py: 'jiǎng jià', en: 'to bargain', lit: 'talk + price' },
  { id: 'shengdiao', hz: '声调', py: 'shēng diào', en: 'tone (of a syllable)', lit: 'sound + tune', how: 'Mandarin has four tones and a light neutral one; the tone changes the word: 买 mǎi buy, 卖 mài sell.' },
  { id: 'zuoyou', hz: '左右', py: 'zuǒ yòu', en: 'left and right; about (a number)', how: 'After a number it means "about": 十块左右 "about ten dollars".' },
  { id: 'zou', hz: '走', py: 'zǒu', en: 'walk; go', how: '走吧 zǒu ba "let\'s go": the name of this game.' },
  { id: 'pao', hz: '跑', py: 'pǎo', en: 'run', how: '足 foot on the left: legs at work.' },
]);

// ---------------------------------------------------------------- numbers and money
add('number', [
  { id: 'n1', hz: '一', py: 'yī', en: 'one', how: '一 changes tone: yí before a 4th tone (一辆), yì before the others (一棵). On its own: yī.' },
  { id: 'n2', hz: '二', py: 'èr', en: 'two', how: 'For "two of something" use 两 liǎng: 两辆车.' },
  { id: 'n3', hz: '三', py: 'sān', en: 'three' },
  { id: 'n4', hz: '四', py: 'sì', en: 'four', how: '四 sì sounds like 死 sǐ "die", so many buildings skip floor 4.' },
  { id: 'n5', hz: '五', py: 'wǔ', en: 'five' },
  { id: 'n6', hz: '六', py: 'liù', en: 'six' },
  { id: 'n7', hz: '七', py: 'qī', en: 'seven' },
  { id: 'n8', hz: '八', py: 'bā', en: 'eight', how: '八 bā sounds like 发 fā "prosper": the luckiest number.' },
  { id: 'n9', hz: '九', py: 'jiǔ', en: 'nine' },
  { id: 'n10', hz: '十', py: 'shí', en: 'ten', how: 'Build numbers like blocks: 十一 11, 二十 20, 二十五 25.' },
  { id: 'n100', hz: '百', py: 'bǎi', en: 'hundred' },
  { id: 'bangongjin', hz: '半公斤', py: 'bàn gōng jīn', en: 'half a kilo (500 g)', lit: 'half + public + catty: half a metric kilogram', how: '公斤 is a kilogram; 斤 alone is the old catty (about 600 g). Bak kwa is sold by 公斤 and 克 (grams).' },
  { id: 'liang2', hz: '两', py: 'liǎng', en: 'two (of something)' },
  { id: 'kuai', hz: '块', py: 'kuài', en: 'dollar (spoken)', how: 'Prices: number + 块: 五块 five dollars.', sg: 'Singapore dollars are 新币 xīnbì; in speech, just 块.' },
  { id: 'qian', hz: '钱', py: 'qián', en: 'money' },
  { id: 'duoshaoqian', hz: '多少钱', py: 'duō shao qián', en: 'how much (money)?', lit: 'many + few + money', ex: ['这个多少钱？', 'zhè ge duō shao qián?', 'How much is this?'] },
  { id: 'pianyi', hz: '便宜', py: 'pián yi', en: 'cheap', how: '便 is pián here, not biàn as in 便利店.' },
  { id: 'gui', hz: '贵', py: 'guì', en: 'expensive', ex: ['太贵了！便宜一点吧。', 'tài guì le! pián yi yì diǎn ba.', 'Too expensive! A bit cheaper?'] },
  { id: 'hao-number', hz: '号', py: 'hào', en: 'number (in a series)', how: 'Bus services, house numbers, dates: 八十号巴士 "bus 80".', sg: 'In Singapore buses go by 号 (八十号); in China by 路 (八十路).' },
  { id: 'bus80', hz: '八十号', py: 'bā shí hào', en: 'number 80 (bus service 80)' },
  { id: 'bus61', hz: '六十一号', py: 'liù shí yī hào', en: 'number 61 (bus service 61)' },
  { id: 'bus197', hz: '一百九十七号', py: 'yì bǎi jiǔ shí qī hào', en: 'number 197 (bus service 197)' },
  { id: 'bus961', hz: '九百六十一号', py: 'jiǔ bǎi liù shí yī hào', en: 'number 961 (bus service 961)' },
]);

// ---------------------------------------------------------------- time and weather
add('time', [
  { id: 'tianqi', hz: '天气', py: 'tiān qì', en: 'weather', lit: 'sky + air', ex: ['今天天气很热。', 'jīn tiān tiān qì hěn rè.', "It's very hot today."] },
  { id: 're', hz: '热', py: 'rè', en: 'hot', how: '灬 at the bottom is fire.', ex: ['好热啊！', 'hǎo rè a!', "So hot!"] },
  { id: 'xiayu', hz: '下雨', py: 'xià yǔ', en: 'to rain', lit: 'fall + rain', ex: ['下雨了，快走！', 'xià yǔ le, kuài zǒu!', "It's raining, hurry!"] },
  { id: 'taiyang', hz: '太阳', py: 'tài yáng', en: 'the sun' },
  { id: 'yusan', hz: '雨伞', py: 'yǔ sǎn', en: 'umbrella', lit: 'rain + umbrella', how: '伞 is a picture of an umbrella. Two 3rd tones: say yú sǎn.' },
  { id: 'jintian', hz: '今天', py: 'jīn tiān', en: 'today' },
  { id: 'zaoshang', hz: '早上', py: 'zǎo shang', en: 'morning' },
  { id: 'wanshang', hz: '晚上', py: 'wǎn shang', en: 'evening; night' },
  { id: 'xianzai', hz: '现在', py: 'xiàn zài', en: 'now', ex: ['现在几点？', 'xiàn zài jǐ diǎn?', 'What time is it now?'] },
]);

// ---------------------------------------------------------------- side missions (src/missions): ordering, haggling, buses, directions
add('grammar', [
  { id: 'wo', hz: '我', py: 'wǒ', en: 'I; me', how: '我要 wǒ yào "I would like": the everyday way to order.' },
  { id: 'yao-want', hz: '要', py: 'yào', en: 'to want; would like', how: '要 + thing: 我要一份鸡饭 "one chicken rice, please". Same sound as 药 yào (medicine), different character.', ex: ['我要一份海南鸡饭。', 'wǒ yào yí fèn hǎi nán jī fàn.', "I'd like one Hainanese chicken rice."] },
  { id: 'fen', hz: '份', py: 'fèn', en: 'portion; serving (measure word)', how: '一份 yí fèn "one portion": a plate of hawker food. 一 is said yí before a 4th tone.', ex: ['老板，两份鸡饭！', 'lǎo bǎn, liǎng fèn jī fàn!', 'Boss, two chicken rice!'] },
  { id: 'haishi', hz: '还是', py: 'hái shi', en: 'or (in a question)', how: 'A 还是 B? asks you to choose: 鸡还是鸭？ "chicken or duck?"' },
  { id: 'zheli', hz: '这里', py: 'zhè lǐ', en: 'here', how: '这里 here, 那里 there, 哪里 where. 在这里吃 "eat here".' },
  { id: 'zhege', hz: '这个', py: 'zhè ge', en: 'this one', how: '个 is said lightly after 这: zhè ge.', ex: ['这个多少钱？', 'zhè ge duō shao qián?', 'How much is this one?'] },
  { id: 'tai', hz: '太', py: 'tài', en: 'too (much)', how: '太 … 了 frames it: 太贵了 "too expensive!", 太好了 "great!"' },
  { id: 'le', hz: '了', py: 'le', en: '(particle: a change, or emphasis)', how: 'Light and short. After 太 + adjective it adds the "!": 太贵了.' },
  { id: 'yidian', hz: '一点', py: 'yì diǎn', en: 'a little; a bit', how: 'After an adjective: 便宜一点 "a bit cheaper", 快一点 "a bit faster". 一 is said yì before a 3rd tone.' },
  { id: 'ji-howmany', hz: '几', py: 'jǐ', en: 'how many; which (number)', how: 'For small numbers and numbered things: 几号？ "which number?", 几点？ "what time?"' },
  { id: 'qingwen', hz: '请问', py: 'qǐng wèn', en: 'excuse me, may I ask…', lit: 'please + ask', how: 'The polite way to stop a stranger: 请问，佛牙寺在哪里？' },
  { id: 'zenmezou', hz: '怎么走', py: 'zěn me zǒu', en: 'how do I get there?', lit: 'how + walk', how: 'Place + 怎么走: 佛牙寺怎么走？ "How do I get to the temple?"' },
  { id: 'daole', hz: '到了', py: 'dào le', en: "we're here", lit: 'arrive + (done)', ex: ['安哥，到了！谢谢！', 'ān gē, dào le! xiè xie!', "Uncle, we're here! Thanks!"] },
]);
add('number', [
  { id: 'taiguile', hz: '太贵了', py: 'tài guì le', en: 'too expensive!', how: "The haggler's opening line. Follow it with 便宜一点 \"a bit cheaper\".", ex: ['太贵了！便宜一点吧。', 'tài guì le! pián yi yì diǎn ba.', 'Too expensive! A bit cheaper?'] },
  { id: 'pianyiyidian', hz: '便宜一点', py: 'pián yi yì diǎn', en: 'a bit cheaper (please)', how: 'Add 吧 ba to soften it: 便宜一点吧？' },
  { id: 'jihao', hz: '几号', py: 'jǐ hào', en: 'which number?', sg: 'Singapore buses go by 号: 几号巴士？ "which bus?" (in China, 几路).', ex: ['去港湾坐几号巴士？', 'qù gǎng wān zuò jǐ hào bā shì?', 'Which bus goes to HarbourFront?'] },
]);
add('place', [
  { id: 'gangwan', hz: '港湾', py: 'gǎng wān', en: 'HarbourFront', lit: 'harbour + bay', sg: 'The Chinese name of HarbourFront (MRT station and bus interchange), where bus 80 ends.' },
]);
add('shop', [
  { id: 'citie', hz: '磁铁', py: 'cí tiě', en: 'magnet', lit: 'magnetic + iron', how: '冰箱磁铁 bīng xiāng cí tiě, a fridge magnet: the classic Chinatown souvenir.' },
]);

// ---------------------------------------------------------------- hawker menus (src/food): every dish you can order
// mw = the measure word you order it with: 份 a portion (rice plates, sets), 碗 a bowl (soup,
// noodles in soup, porridge, desserts), 盘 a plate (fried dishes), 杯 a cup (drinks), 个 one piece,
// 条 a long thing (rolls, dough sticks), 张 a flat thing (prata, thosai), 罐 a can, 瓶 a bottle, 笼 a steamer basket.
add('grammar', [
  { id: 'pan', hz: '盘', py: 'pán', en: 'plate (also a measure word)', how: '一盘 yì pán "a plate of": fried dishes such as 炒粿条 and 菜头粿 come on a plate.', ex: ['老板，一盘炒粿条！', 'lǎo bǎn, yì pán chǎo guǒ tiáo!', 'Boss, a plate of char kway teow!'] },
  { id: 'tiao', hz: '条', py: 'tiáo', en: 'measure word for long, thin things', how: 'Roads, fish, rolls and dough sticks: 一条油条 yì tiáo yóu tiáo, 一条薄饼.', ex: ['两条油条。', 'liǎng tiáo yóu tiáo.', 'Two dough sticks.'] },
  { id: 'zhang', hz: '张', py: 'zhāng', en: 'measure word for flat things', how: 'Paper, tables, tickets and flatbreads: 一张印度煎饼 "one prata".', sg: 'In Singlish you will hear "one piece kosong" for a plain prata.' },
  { id: 'guan', hz: '罐', py: 'guàn', en: 'can; jar (measure word)', how: '缶 is an old word for an earthen jar: 一罐汽水 "a can of soft drink".' },
  { id: 'ping', hz: '瓶', py: 'píng', en: 'bottle (measure word)', how: '瓦 pottery on the right: bottles were clay. 一瓶水 "a bottle of water".' },
  { id: 'long', hz: '笼', py: 'lóng', en: 'steamer basket (measure word)', how: '⺮ bamboo on top: dim sum comes in bamboo baskets, 一笼虾饺.' },
  { id: 'chi-here', hz: '在这里吃', py: 'zài zhè lǐ chī', en: 'eat here', lit: 'at + here + eat', how: 'The hawker asks 在这里吃还是打包？ "Eating here or takeaway?"', sg: 'Many Singaporeans just say "here" or "dabao". Takeaway in Singapore is 打包 dǎbāo.' },
  { id: 'he-here', hz: '在这里喝', py: 'zài zhè lǐ hē', en: 'drink it here', lit: 'at + here + drink', how: 'For a drink: 在这里喝 or 打包. A takeaway kopi comes in a plastic bag with a string handle.' },
  { id: 'woyao', hz: '我要', py: 'wǒ yào', en: "I'd like …", lit: 'I + want', how: 'The everyday way to order: 我要 + number + measure word + dish. Add 老板 first to be friendly: 老板，我要……', ex: ['我要一碗鱼片粥。', 'wǒ yào yì wǎn yú piàn zhōu.', "I'd like a bowl of sliced-fish porridge."] },
  { id: 'laoyangzi', hz: '老样子', py: 'lǎo yàng zi', en: 'the usual', lit: 'old + way', how: 'Say it to a hawker who knows you: 老样子！ "The usual!"', ex: ['老板，老样子！', 'lǎo bǎn, lǎo yàng zi!', 'Boss, the usual!'] },
  { id: 'yigong', hz: '一共', py: 'yí gòng', en: 'altogether; in total', how: 'The hawker tells you the total: 一共十块 "ten dollars altogether". 一 is yí before the 4th tone 共.' },
  { id: 'manmanchi', hz: '慢慢吃', py: 'màn man chī', en: 'enjoy your meal', lit: 'slowly + slowly + eat', how: 'What the hawker says as they hand you the plate. The second 慢 is light.' },
]);
add('number', [
  { id: 'mao', hz: '毛', py: 'máo', en: 'ten cents (spoken)', how: 'Spoken money: 块 dollars, 毛 ten-cent units. $4.50 is 四块五毛, and the last 毛 is usually dropped: 四块五. $0.80 is 八毛.', sg: 'Written menus say 元 and 角; nobody says them at a hawker stall.' },
]);
add('food', [
  // chicken rice and roast meats
  { id: 'baijifan', hz: '白鸡饭', py: 'bái jī fàn', en: 'steamed (white) chicken rice', lit: 'white + chicken + rice', mw: 'fen', how: '白鸡 is poached chicken, pale and silky; 烧鸡 is roasted.' },
  { id: 'shaojifan', hz: '烧鸡饭', py: 'shāo jī fàn', en: 'roast chicken rice', lit: 'roast + chicken + rice', mw: 'fen' },
  { id: 'youfan', hz: '油饭', py: 'yóu fàn', en: 'chicken rice (the rice only)', lit: 'oil + rice', mw: 'wan', how: 'The fragrant rice cooked in chicken fat and stock, on its own.' },
  { id: 'litang', hz: '例汤', py: 'lì tāng', en: 'soup of the day', lit: 'routine + soup', mw: 'wan', sg: 'A Cantonese word: the slow-boiled soup that comes with a roast-meat or chicken-rice set.' },
  { id: 'haoyouqingcai', hz: '蚝油青菜', py: 'háo yóu qīng cài', en: 'greens in oyster sauce', lit: 'oyster + oil + green + vegetable', mw: 'pan', how: '蚝油 is oyster sauce; 青菜 is any leafy green.' },
  { id: 'shaoyafan', hz: '烧鸭饭', py: 'shāo yā fàn', en: 'roast duck rice', mw: 'fen' },
  { id: 'chashaofan', hz: '叉烧饭', py: 'chā shāo fàn', en: 'char siu rice', mw: 'fen' },
  { id: 'shaoroufan', hz: '烧肉饭', py: 'shāo ròu fàn', en: 'roast pork rice', mw: 'fen', how: '烧肉 is crispy-skinned roast pork belly.' },
  { id: 'shuangpinfan', hz: '双拼饭', py: 'shuāng pīn fàn', en: 'two-meat rice', lit: 'double + put together + rice', mw: 'fen', how: 'Any two roast meats on one plate of rice: 叉烧 and 烧肉 is the classic.' },
  { id: 'shaolamian', hz: '烧腊面', py: 'shāo là miàn', en: 'roast meat noodles', lit: 'roast + cured meat + noodles', mw: 'fen', how: '烧腊 is the Cantonese word for the whole roast-meat counter: duck, char siu, roast pork.' },
  { id: 'chashaoyuntunmian', hz: '叉烧云吞面', py: 'chā shāo yún tūn miàn', en: 'wanton mee with char siu', mw: 'fen', sg: 'Singapore wanton mee is usually dry, tossed in chilli and sauce, with soup on the side.' },
  { id: 'shuijiaotang', hz: '水饺汤', py: 'shuǐ jiǎo tāng', en: 'dumpling soup', lit: 'water + dumpling + soup', mw: 'wan' },
  // porridge
  { id: 'yupianzhou', hz: '鱼片粥', py: 'yú piàn zhōu', en: 'sliced fish porridge', lit: 'fish + slice + porridge', mw: 'wan', sg: 'Cantonese porridge is cooked until the rice breaks down and is silky.' },
  { id: 'pidanshourouzhou', hz: '皮蛋瘦肉粥', py: 'pí dàn shòu ròu zhōu', en: 'century egg and lean pork porridge', lit: 'skin + egg + lean + meat + porridge', mw: 'wan', how: '皮蛋 is a preserved "century" egg; 瘦肉 is lean pork.' },
  { id: 'jisizhou', hz: '鸡丝粥', py: 'jī sī zhōu', en: 'shredded chicken porridge', lit: 'chicken + thread + porridge', mw: 'wan', how: '丝 is silk or a thread: anything cut into thin strips.' },
  { id: 'zhuzazhou', hz: '猪杂粥', py: 'zhū zá zhōu', en: "pig's offal porridge", lit: 'pig + mixed + porridge', mw: 'wan' },
  { id: 'baizhou', hz: '白粥', py: 'bái zhōu', en: 'plain porridge', lit: 'white + porridge', mw: 'wan' },
  // noodles and fried dishes
  { id: 'chaoguotiao', hz: '炒粿条', py: 'chǎo guǒ tiáo', en: 'char kway teow', lit: 'stir-fry + rice cake + strips', mw: 'pan', sg: '"Char kway teow" is the Hokkien / Teochew reading of 炒粿条: flat rice noodles fried in dark soy, lard, cockles and Chinese sausage.' },
  { id: 'chaofan', hz: '炒饭', py: 'chǎo fàn', en: 'fried rice', mw: 'pan' },
  { id: 'chaomian', hz: '炒面', py: 'chǎo miàn', en: 'fried noodles', mw: 'pan' },
  { id: 'caitougui', hz: '菜头粿', py: 'cài tóu guǒ', en: 'fried carrot cake', lit: 'radish + cake (Teochew)', mw: 'pan', sg: 'Hawkers write the Teochew / Hokkien name 菜头粿 "chai tow kway": 菜头 is white radish. Mandarin speakers also say 萝卜糕.' },
  { id: 'baicaitougui', hz: '白菜头粿', py: 'bái cài tóu guǒ', en: 'white carrot cake', mw: 'pan', how: 'Fried with egg until crisp, no sweet sauce.' },
  { id: 'heicaitougui', hz: '黑菜头粿', py: 'hēi cài tóu guǒ', en: 'black carrot cake', mw: 'pan', how: 'Fried with sweet dark soy sauce.' },
  { id: 'haojian', hz: '蚝煎', py: 'háo jiān', en: 'oyster omelette (orh luak)', lit: 'oyster + pan-fry', mw: 'pan', sg: '"Orh luak" is the Hokkien name: small oysters fried in a starchy egg batter.' },
  { id: 'yuyuanmian', hz: '鱼圆面', py: 'yú yuán miàn', en: 'fishball noodles', lit: 'fish + round + noodles', mw: 'wan', sg: 'Teochew stalls write 鱼圆 for fish balls (Mandarin also says 鱼丸).' },
  { id: 'yuyuantang', hz: '鱼圆汤', py: 'yú yuán tāng', en: 'fishball soup', mw: 'wan' },
  { id: 'rouchuomian', hz: '肉脞面', py: 'ròu cuǒ miàn', en: 'bak chor mee (minced meat noodles)', lit: 'meat + minced + noodles', mw: 'wan', sg: '"Bak chor mee" is the Teochew name; 脞 here means minced.' },
  { id: 'baoyumian', hz: '鲍鱼面', py: 'bào yú miàn', en: 'abalone noodles', mw: 'wan' },
  { id: 'xiamiantang', hz: '虾面汤', py: 'xiā miàn tāng', en: 'prawn noodle soup', mw: 'wan' },
  { id: 'daxiamian', hz: '大虾面', py: 'dà xiā miàn', en: 'big prawn noodles', mw: 'wan' },
  { id: 'paiguxiamian', hz: '排骨虾面', py: 'pái gǔ xiā miàn', en: 'pork rib prawn noodles', lit: 'rib + bone + prawn + noodles', mw: 'wan' },
  { id: 'fujianxiamian', hz: '福建虾面', py: 'fú jiàn xiā miàn', en: 'Hokkien prawn mee', mw: 'pan', sg: 'Fried yellow noodles and bee hoon in prawn stock, with sambal and a lime.' },
  { id: 'galijimian', hz: '咖喱鸡面', py: 'gā lí jī miàn', en: 'curry chicken noodles', mw: 'wan', how: '咖喱 is a sound loan of "curry". 咖 is gā here, not the kā of 咖啡.' },
  { id: 'galijimifen', hz: '咖喱鸡米粉', py: 'gā lí jī mǐ fěn', en: 'curry chicken bee hoon', mw: 'wan', how: '米粉 rice vermicelli is "bee hoon", the Hokkien reading.' },
  { id: 'galijifan', hz: '咖喱鸡饭', py: 'gā lí jī fàn', en: 'curry chicken rice', mw: 'fen' },
  { id: 'sulasha', hz: '素叻沙', py: 'sù lè shā', en: 'vegetarian laksa', lit: 'plain + laksa', mw: 'wan', how: '素 means vegetarian on a menu.' },
  { id: 'banmian', hz: '板面', py: 'bǎn miàn', en: 'ban mian (handmade noodles)', lit: 'board + noodles', mw: 'wan' },
  { id: 'mianpian', hz: '面片', py: 'miàn piàn', en: 'torn noodle sheets in soup', lit: 'noodle + slice', mw: 'wan' },
  { id: 'ganlaobanmian', hz: '干捞板面', py: 'gān lāo bǎn miàn', en: 'dry ban mian', lit: 'dry + scoop up + ban mian', mw: 'fen', how: '干捞 "dry-tossed": noodles served without soup, sauce at the bottom.' },
  { id: 'yupianbanmian', hz: '鱼片板面', py: 'yú piàn bǎn miàn', en: 'sliced fish ban mian', mw: 'wan' },
  { id: 'yarouguotiao', hz: '鸭肉粿条', py: 'yā ròu guǒ tiáo', en: 'duck kway teow', mw: 'wan' },
  { id: 'shadiemifen', hz: '沙爹米粉', py: 'shā diē mǐ fěn', en: 'satay bee hoon', mw: 'wan', how: 'Bee hoon drowned in satay peanut sauce, with cuttlefish and kangkong.' },
  { id: 'zhajiangmian', hz: '炸酱面', py: 'zhá jiàng miàn', en: 'zha jiang mian (noodles in fried bean sauce)', lit: 'fried + sauce + noodles', mw: 'wan', how: '炸 is zhá here (deep-fry, fry in oil).' },
  { id: 'yunnanmixian', hz: '云南米线', py: 'yún nán mǐ xiàn', en: 'Yunnan rice noodles', mw: 'wan' },
  { id: 'mianfenguo', hz: '面粉粿', py: 'miàn fěn guǒ', en: 'mee hoon kueh (hand-torn dough soup)', lit: 'flour + cake', mw: 'wan', sg: '"Mee hoon kueh" is the Hokkien name.' },
  { id: 'chaomifen', hz: '炒米粉', py: 'chǎo mǐ fěn', en: 'fried bee hoon', mw: 'fen', sg: 'The breakfast "economic bee hoon": plain fried noodles plus whatever toppings you point at.' },
  { id: 'suchaomifen', hz: '素炒米粉', py: 'sù chǎo mǐ fěn', en: 'vegetarian fried bee hoon', mw: 'fen' },
  { id: 'huadanhefen', hz: '滑蛋河粉', py: 'huá dàn hé fěn', en: 'hor fun in egg gravy', lit: 'smooth + egg + river + noodles', mw: 'pan', how: '河粉 are wide rice noodles; 滑蛋 is a silky egg gravy.' },
  { id: 'yangzhouchaofan', hz: '扬州炒饭', py: 'yáng zhōu chǎo fàn', en: 'Yangzhou fried rice', mw: 'pan' },
  { id: 'xiarenchaofan', hz: '虾仁炒饭', py: 'xiā rén chǎo fàn', en: 'shrimp fried rice', lit: 'shrimp + kernel + fried rice', mw: 'pan' },
  { id: 'suchaofan', hz: '素炒饭', py: 'sù chǎo fàn', en: 'vegetarian fried rice', mw: 'pan' },
  // soups and fish
  { id: 'yupiantang', hz: '鱼片汤', py: 'yú piàn tāng', en: 'sliced fish soup', mw: 'wan' },
  { id: 'yutoumifen', hz: '鱼头米粉', py: 'yú tóu mǐ fěn', en: 'fish head bee hoon', mw: 'wan' },
  { id: 'shuangyutang', hz: '双鱼汤', py: 'shuāng yú tāng', en: 'double fish soup (sliced and fried fish)', mw: 'wan' },
  { id: 'yupianmifen', hz: '鱼片米粉', py: 'yú piàn mǐ fěn', en: 'sliced fish bee hoon', mw: 'wan' },
  { id: 'yutoulu', hz: '鱼头炉', py: 'yú tóu lú', en: 'fish head steamboat', lit: 'fish + head + stove', mw: 'fen' },
  { id: 'zhuzatang', hz: '猪杂汤', py: 'zhū zá tāng', en: "pig's organ soup", mw: 'wan' },
  { id: 'rouguchao', hz: '肉骨茶', py: 'ròu gǔ chá', en: 'bak kut teh (pork rib soup)', lit: 'meat + bone + tea', mw: 'wan', sg: '"Bak kut teh" is the Hokkien reading. There is no tea in it; it is drunk with Chinese tea. Singapore\'s is the peppery Teochew kind.' },
  // rice plates and braised
  { id: 'yirouliangcai', hz: '一肉两菜', py: 'yí ròu liǎng cài', en: 'mixed rice: one meat, two veg', mw: 'fen', sg: 'At the economic rice (杂菜饭) stall you point at what you want and the price is set by how many dishes.' },
  { id: 'liangrouyicai', hz: '两肉一菜', py: 'liǎng ròu yí cài', en: 'mixed rice: two meats, one veg', mw: 'fen' },
  { id: 'suzacaifan', hz: '素杂菜饭', py: 'sù zá cài fàn', en: 'vegetarian mixed rice', mw: 'fen' },
  { id: 'gulaoroufan', hz: '咕噜肉饭', py: 'gū lū ròu fàn', en: 'sweet and sour pork rice', lit: 'gulu (a sound) + pork + rice', mw: 'fen', how: '咕噜 imitates a gurgling sound: one story says the name is from the rumbling of a hungry stomach.' },
  { id: 'hainangalifan', hz: '海南咖喱饭', py: 'hǎi nán gā lí fàn', en: 'Hainanese curry rice', mw: 'fen', sg: 'Rice drenched in curry and braising sauce, with pork chop and cabbage: a Singapore Hainanese classic.' },
  { id: 'zhajipafan', hz: '炸鸡扒饭', py: 'zhá jī pá fàn', en: 'chicken cutlet rice', lit: 'fried + chicken + chop + rice', mw: 'fen' },
  { id: 'luyafan', hz: '卤鸭饭', py: 'lǔ yā fàn', en: 'braised duck rice', lit: 'braise + duck + rice', mw: 'fen', how: '卤 is to braise in a dark soy and spice liquid.' },
  { id: 'lurou', hz: '卤肉', py: 'lǔ ròu', en: 'braised pork', mw: 'fen' },
  { id: 'ludan', hz: '卤蛋', py: 'lǔ dàn', en: 'braised egg', mw: 'ge' },
  { id: 'guozhi', hz: '粿汁', py: 'guǒ zhī', en: 'kway chap', lit: 'rice cake + juice', mw: 'fen', sg: 'Teochew: flat rice sheets in herbal soy broth, with braised pork, offal, egg and tofu.' },
  { id: 'niangdoufu', hz: '酿豆腐', py: 'niàng dòu fu', en: 'yong tau foo', lit: 'stuffed + tofu', mw: 'fen', sg: '"Yong tau foo" is the Hakka reading. You pick your pieces, then soup or dry.' },
  { id: 'lashaniangdoufu', hz: '叻沙酿豆腐', py: 'lè shā niàng dòu fu', en: 'yong tau foo in laksa gravy', mw: 'fen' },
  { id: 'shuiguo', hz: '水粿', py: 'shuǐ guǒ', en: 'chwee kueh (steamed rice cakes)', lit: 'water + rice cake', mw: 'fen', sg: 'Small steamed rice cakes topped with chai poh (preserved radish). One portion is four.' },
  { id: 'zhuchangfen', hz: '猪肠粉', py: 'zhū cháng fěn', en: 'chee cheong fun (rice rolls)', lit: 'pig + intestine + noodle', mw: 'pan', how: 'No pork in it: the rolled rice sheets look like pig intestines.' },
  { id: 'chashaochangfen', hz: '叉烧肠粉', py: 'chā shāo cháng fěn', en: 'char siu rice rolls', mw: 'pan' },
  { id: 'xianxiachangfen', hz: '鲜虾肠粉', py: 'xiān xiā cháng fěn', en: 'prawn rice rolls', mw: 'pan' },
  // fritters, snacks
  { id: 'baobing', hz: '薄饼', py: 'báo bǐng', en: 'popiah (fresh spring roll)', lit: 'thin + pancake', mw: 'tiao', sg: '"Popiah" is the Hokkien reading of 薄饼: a thin crepe rolled round turnip, egg and peanuts.' },
  { id: 'luore', hz: '罗惹', py: 'luó rě', en: 'rojak', mw: 'fen', sg: 'From Malay "rojak", a mixture: fruit, vegetables and fried dough in black prawn-paste sauce with peanuts.' },
  { id: 'zhadoubu', hz: '炸豆卜', py: 'zhá dòu bǔ', en: 'fried tofu puffs', mw: 'fen', how: '炸 zhá is to deep-fry. 豆卜 is the Singapore name for the puffs (Hokkien "tau pok").' },
  { id: 'yubing', hz: '鱼饼', py: 'yú bǐng', en: 'fishcake', mw: 'fen' },
  { id: 'xiabing', hz: '虾饼', py: 'xiā bǐng', en: 'prawn fritter', mw: 'ge' },
  { id: 'wuxiangpinpan', hz: '五香拼盘', py: 'wǔ xiāng pīn pán', en: 'ngoh hiang platter', lit: 'five-spice + put together + plate', mw: 'fen' },
  { id: 'zhajichi', hz: '炸鸡翅', py: 'zhá jī chì', en: 'fried chicken wing', mw: 'ge' },
  { id: 'zonghepinpan', hz: '综合拼盘', py: 'zōng hé pīn pán', en: 'mixed fritter platter', mw: 'fen' },
  { id: 'xiajiao', hz: '虾饺', py: 'xiā jiǎo', en: 'har gow (prawn dumplings)', mw: 'long' },
  { id: 'shaomai', hz: '烧卖', py: 'shāo mài', en: 'siew mai (pork dumplings)', mw: 'long' },
  { id: 'chashaobao', hz: '叉烧包', py: 'chā shāo bāo', en: 'char siu bun', mw: 'ge' },
  { id: 'hebaodan', hz: '荷包蛋', py: 'hé bāo dàn', en: 'fried egg', lit: 'purse + egg: a folded egg looks like a little purse', mw: 'ge' },
  { id: 'baifan', hz: '白饭', py: 'bái fàn', en: 'plain rice', mw: 'wan' },
  // Malay and Indonesian (Singapore Mandarin names)
  { id: 'yejiangfan', hz: '椰浆饭', py: 'yē jiāng fàn', en: 'nasi lemak', lit: 'coconut + milk + rice', mw: 'fen', sg: 'Malay "nasi lemak", rich rice: cooked in coconut milk, with sambal, ikan bilis, peanuts, egg and cucumber.' },
  { id: 'zhajiyejiangfan', hz: '炸鸡椰浆饭', py: 'zhá jī yē jiāng fàn', en: 'nasi lemak with fried chicken (nasi lemak ayam)', mw: 'fen' },
  { id: 'zhaji', hz: '炸鸡', py: 'zhá jī', en: 'fried chicken (ayam goreng)', mw: 'fen' },
  { id: 'wuda', hz: '乌打', py: 'wū dǎ', en: 'otah (spiced fish cake)', mw: 'tiao', sg: 'A sound loan of Malay "otak-otak": spiced fish paste grilled in a leaf.' },
  { id: 'lumian', hz: '卤面', py: 'lǔ miàn', en: 'mee rebus', lit: 'gravy + noodles', mw: 'wan', sg: 'Malay "mee rebus", boiled noodles: yellow noodles in a thick sweet potato gravy. Also called 马来卤面.' },
  { id: 'jitangmian', hz: '鸡汤面', py: 'jī tāng miàn', en: 'mee soto (chicken soup noodles)', mw: 'wan', sg: 'Malay "soto": spiced chicken broth.' },
  { id: 'mixian-siam', hz: '米暹', py: 'mǐ xiān', en: 'mee siam', lit: 'rice (noodles) + Siam', mw: 'pan', sg: '"Mee siam", Siamese noodles: bee hoon in a sour-sweet tamarind gravy. 暹 is the old name for Thailand (暹罗 Siam).' },
  { id: 'badongfan', hz: '巴东饭', py: 'bā dōng fàn', en: 'nasi padang', lit: 'Padang + rice', mw: 'fen', sg: 'Rice with dishes from Padang in West Sumatra. 巴东 is a sound loan of "Padang".' },
  { id: 'rendangniurou', hz: '仁当牛肉', py: 'rén dāng niú ròu', en: 'beef rendang', mw: 'fen', sg: '仁当 is a sound loan of Malay "rendang": beef slow-cooked in coconut and spices until dry.' },
  { id: 'kaoji', hz: '烤鸡', py: 'kǎo jī', en: 'grilled chicken (ayam bakar)', mw: 'fen' },
  { id: 'hongjiangji', hz: '红酱鸡', py: 'hóng jiàng jī', en: 'chicken in red chilli-tomato sauce (ayam masak merah)', mw: 'fen' },
  { id: 'zhaowapinpanfan', hz: '爪哇拼盘饭', py: 'zhǎo wā pīn pán fàn', en: 'nasi ambeng (Javanese rice platter)', mw: 'fen', sg: 'A Javanese platter of rice and many dishes, meant for sharing. 爪哇 is Java.' },
  { id: 'jiroushadie', hz: '鸡肉沙爹', py: 'jī ròu shā diē', en: 'chicken satay (10 sticks)', mw: 'fen', sg: '沙爹 is a sound loan of "satay". It is sold by the stick; a portion is ten.' },
  { id: 'yangroushadie', hz: '羊肉沙爹', py: 'yáng ròu shā diē', en: 'mutton satay (10 sticks)', mw: 'fen' },
  { id: 'niuroushadie', hz: '牛肉沙爹', py: 'niú ròu shā diē', en: 'beef satay (10 sticks)', mw: 'fen' },
  { id: 'malaizong', hz: '马来粽', py: 'mǎ lái zòng', en: 'ketupat (rice cake)', lit: 'Malay + rice dumpling', mw: 'ge', how: 'Rice pressed in a woven palm-leaf pouch, eaten with satay.' },
  { id: 'malaichaomian', hz: '马来炒面', py: 'mǎ lái chǎo miàn', en: 'mee goreng', mw: 'pan', sg: 'Malay "mee goreng", fried noodles. At an Indian-Muslim stall it is 印度炒面.' },
  { id: 'malaichaofan', hz: '马来炒饭', py: 'mǎ lái chǎo fàn', en: 'nasi goreng', mw: 'pan' },
  { id: 'meijichaomian', hz: '美极炒面', py: 'měi jí chǎo miàn', en: 'Maggi goreng', mw: 'pan', how: '美极 is the brand Maggi: instant noodles fried mamak-style.' },
  { id: 'jiandan', hz: '煎蛋', py: 'jiān dàn', en: 'omelette (telur dadar)', mw: 'ge' },
  { id: 'yinnizhaji', hz: '印尼炸鸡', py: 'yìn ní zhá jī', en: 'ayam penyet (smashed fried chicken)', lit: 'Indonesia + fried chicken', mw: 'fen', sg: 'Javanese "penyet", smashed: fried chicken pressed into sambal.' },
  { id: 'doufutianbei', hz: '豆腐天贝', py: 'dòu fu tiān bèi', en: 'tahu tempe (tofu and tempeh)', mw: 'fen', how: '天贝 is a sound loan of "tempe" (tempeh), fermented soybean cake.' },
  { id: 'yuehanmianbao', hz: '约翰面包', py: 'yuē hàn miàn bāo', en: 'roti John (omelette baguette)', lit: 'John + bread', mw: 'fen', sg: 'Said to be named after an English customer in 1970s Singapore: "roti" is Malay for bread.' },
  { id: 'jirouhanbao', hz: '鸡肉汉堡', py: 'jī ròu hàn bǎo', en: 'chicken burger (burger ayam)', mw: 'ge' },
  { id: 'kaomianbao', hz: '烤面包', py: 'kǎo miàn bāo', en: 'toast (roti bakar)', mw: 'fen' },
  { id: 'zhaowajitang', hz: '爪哇鸡汤', py: 'zhǎo wā jī tāng', en: 'soto ayam (Javanese chicken soup)', mw: 'wan' },
  { id: 'malingshubing', hz: '马铃薯饼', py: 'mǎ líng shǔ bǐng', en: 'begedil (potato cutlet)', lit: 'horse + bell + potato + cake', mw: 'ge' },
  { id: 'kaoyu', hz: '烤鱼', py: 'kǎo yú', en: 'ikan bakar (grilled fish)', mw: 'fen' },
  // Indian
  { id: 'yindujianbing', hz: '印度煎饼', py: 'yìn dù jiān bǐng', en: 'roti prata (plain, "kosong")', lit: 'India + pan-fried + pancake', mw: 'zhang', sg: 'Kosong is Malay for "empty": a plain prata. Telur is with egg.' },
  { id: 'jidanjianbing', hz: '鸡蛋煎饼', py: 'jī dàn jiān bǐng', en: 'egg prata (prata telur)', mw: 'zhang' },
  { id: 'jiroujianbing', hz: '鸡肉煎饼', py: 'jī ròu jiān bǐng', en: 'chicken murtabak', mw: 'fen', how: 'Murtabak is a prata stuffed with spiced minced meat, egg and onion.' },
  { id: 'yindubaobing', hz: '印度薄饼', py: 'yìn dù báo bǐng', en: 'thosai (plain)', mw: 'zhang', how: 'A thin, crisp fermented rice-and-lentil crepe from South India, eaten with chutney and sambar.' },
  { id: 'tudouyindubaobing', hz: '土豆印度薄饼', py: 'tǔ dòu yìn dù báo bǐng', en: 'masala thosai (with spiced potato)', mw: 'zhang' },
  { id: 'qiabati', hz: '恰巴提', py: 'qià bā tí', en: 'chapati', mw: 'fen', how: 'A sound loan: whole-wheat flatbread, two to a plate.' },
  { id: 'mashalacha', hz: '马沙拉茶', py: 'mǎ shā lā chá', en: 'masala tea', mw: 'bei', how: '马沙拉 is a sound loan of "masala", a spice mix.' },
  { id: 'jirouhuangjiangfan', hz: '鸡肉黄姜饭', py: 'jī ròu huáng jiāng fàn', en: 'chicken briyani', lit: 'chicken + turmeric + rice', mw: 'fen', sg: 'Singapore Mandarin often calls briyani 黄姜饭, "turmeric rice".' },
  { id: 'yangrouhuangjiangfan', hz: '羊肉黄姜饭', py: 'yáng ròu huáng jiāng fàn', en: 'mutton briyani', mw: 'fen' },
  { id: 'yurouhuangjiangfan', hz: '鱼肉黄姜饭', py: 'yú ròu huáng jiāng fàn', en: 'fish briyani', mw: 'fen' },
  { id: 'yinduluore', hz: '印度罗惹', py: 'yìn dù luó rě', en: 'Indian rojak', mw: 'fen', how: 'Fritters, potato, egg and tofu you pick, with a sweet-spicy dip.' },
  { id: 'yinduzhabing', hz: '印度炸饼', py: 'yìn dù zhá bǐng', en: 'vadai (lentil fritter)', mw: 'ge' },
  { id: 'yangroutang', hz: '羊肉汤', py: 'yáng ròu tāng', en: 'sup kambing (mutton soup)', mw: 'wan' },
  { id: 'hongzhigutou', hz: '红汁骨头', py: 'hóng zhī gǔ tou', en: 'sup tulang (bones in red sauce)', lit: 'red + juice + bone', mw: 'fen', how: 'Mutton bones in a red chilli-tomato sauce; you suck out the marrow with a straw.' },
  { id: 'faguomianbao', hz: '法国面包', py: 'fǎ guó miàn bāo', en: 'French loaf', mw: 'tiao' },
  { id: 'jiangcha', hz: '姜茶', py: 'jiāng chá', en: 'teh halia (ginger tea)', mw: 'bei' },
  { id: 'galizacai', hz: '咖喱杂菜', py: 'gā lí zá cài', en: 'vegetable curry', mw: 'fen' },
  { id: 'biandougali', hz: '扁豆咖喱', py: 'biǎn dòu gā lí', en: 'dhal (lentil curry)', mw: 'fen' },
  { id: 'biandanfan', hz: '扁担饭', py: 'biǎn dan fàn', en: 'nasi kandar', lit: 'carrying pole + rice', mw: 'fen', sg: '"Kandar" is the shoulder pole hawkers once carried their rice and curries on; 扁担 is that pole.' },
  { id: 'yindumibing', hz: '印度米饼', py: 'yìn dù mǐ bǐng', en: 'appam (rice pancake)', mw: 'ge' },
  { id: 'yesimixian', hz: '椰丝米线', py: 'yē sī mǐ xiàn', en: 'putu mayam (string hoppers with coconut)', mw: 'fen' },
  // Western stalls
  { id: 'jipa', hz: '鸡扒', py: 'jī pá', en: 'chicken chop', lit: 'chicken + chop', mw: 'fen', sg: '扒 pá is the Cantonese way of writing a steak or chop: 牛扒 steak, 羊扒 lamb chop.' },
  { id: 'zhayushutiao', hz: '炸鱼薯条', py: 'zhá yú shǔ tiáo', en: 'fish and chips', lit: 'fried + fish + potato + strips', mw: 'fen' },
  { id: 'yidalimian', hz: '意大利面', py: 'yì dà lì miàn', en: 'spaghetti', lit: 'Italy + noodles', mw: 'pan' },
  { id: 'naiyouyidalimian', hz: '奶油意大利面', py: 'nǎi yóu yì dà lì miàn', en: 'carbonara', lit: 'cream + spaghetti', mw: 'pan' },
  { id: 'heijiaoniupa', hz: '黑椒牛扒', py: 'hēi jiāo niú pá', en: 'black pepper steak', mw: 'fen' },
  { id: 'yangpa', hz: '羊扒', py: 'yáng pá', en: 'lamb chop', mw: 'fen' },
  { id: 'shijinpa', hz: '什锦扒', py: 'shí jǐn pá', en: 'mixed grill', lit: 'assorted + grill', mw: 'fen' },
  // desserts
  { id: 'hongdoubing', hz: '红豆冰', py: 'hóng dòu bīng', en: 'ice kachang (ABC)', lit: 'red + bean + ice', mw: 'wan', sg: 'Shaved ice over red beans, jelly and sweetcorn, with syrups. Malay "air batu campur" (ABC), mixed ice.' },
  { id: 'jianrui', hz: '煎蕊', py: 'jiān ruǐ', en: 'chendol', mw: 'wan', sg: 'A sound loan of "chendol": green pandan jelly, coconut milk and gula melaka palm sugar over ice.' },
  { id: 'liulianjianrui', hz: '榴莲煎蕊', py: 'liú lián jiān ruǐ', en: 'durian chendol', mw: 'wan' },
  { id: 'qingtang', hz: '清汤', py: 'qīng tāng', en: 'cheng tng (clear sweet soup)', lit: 'clear + soup', mw: 'wan', sg: '"Cheng tng" is the Hokkien reading of 清汤: longan, barley and white fungus in a light syrup, hot or iced.' },
  { id: 'lvdoutang', hz: '绿豆汤', py: 'lǜ dòu tāng', en: 'green bean soup (bubur kacang)', mw: 'wan' },
  { id: 'hongdoutang', hz: '红豆汤', py: 'hóng dòu tāng', en: 'red bean soup', mw: 'wan' },
  { id: 'doushuang', hz: '豆爽', py: 'dòu shuǎng', en: 'tau suan (split mung beans)', lit: 'bean + refreshing', mw: 'wan', sg: '"Tau suan" is the Teochew reading: split mung beans in a thick sweet syrup, with you tiao on top.' },
  { id: 'douhua', hz: '豆花', py: 'dòu huā', en: 'tau huay (soft tofu pudding)', lit: 'bean + flower', mw: 'wan' },
  { id: 'dounai', hz: '豆奶', py: 'dòu nǎi', en: 'soy milk', mw: 'bei' },
  // kopitiam drinks: Singapore ordering terms. Kopi is Malay for coffee; the add-ons are Hokkien.
  { id: 'kopi-o', hz: '咖啡乌', py: 'kā fēi wū', en: 'kopi O (black coffee with sugar)', mw: 'bei', sg: '"O" is Hokkien 乌 (o͘), black: no milk, but sugar unless you add "kosong" (Malay "empty", no sugar).' },
  { id: 'kopi-c', hz: '咖啡西', py: 'kā fēi xī', en: 'kopi C (with evaporated milk)', mw: 'bei', sg: '"C" is usually traced to Hainanese "si" (鲜, fresh), the evaporated milk, and is often linked to the Carnation brand. Plain "kopi" has condensed milk.' },
  { id: 'kopi-peng', hz: '咖啡冰', py: 'kā fēi bīng', en: 'kopi peng (iced coffee)', mw: 'bei', sg: '"Peng" is Hokkien 冰, ice. It usually costs 20 to 40 cents more.' },
  { id: 'teh-o', hz: '茶乌', py: 'chá wū', en: 'teh O (tea with sugar, no milk)', mw: 'bei', sg: '"Teh" is Hokkien 茶 (tê); O is 乌, black.' },
  { id: 'teh-c', hz: '茶西', py: 'chá xī', en: 'teh C (tea with evaporated milk)', mw: 'bei' },
  { id: 'teh-peng', hz: '茶冰', py: 'chá bīng', en: 'teh peng (iced milk tea)', mw: 'bei' },
  { id: 'yuanyang', hz: '鸳鸯', py: 'yuān yāng', en: 'yuan yang (coffee and tea mixed)', lit: 'mandarin ducks: a pair', mw: 'bei', how: 'Mandarin ducks are always seen in pairs: two drinks in one cup.' },
  { id: 'meilu', hz: '美禄', py: 'měi lù', en: 'Milo (malted chocolate drink)', mw: 'bei', sg: 'The brand name, a sound loan. Iced "Milo dinosaur" has a heap of Milo powder on top.' },
  { id: 'yimishui', hz: '薏米水', py: 'yì mǐ shuǐ', en: 'barley water', mw: 'bei', how: '薏米 is strictly Job\'s tears; hawkers use the name for the pearl-barley drink.' },
  { id: 'meiguilu', hz: '玫瑰露', py: 'méi gui lù', en: 'bandung (rose syrup milk)', lit: 'rose + dew', mw: 'bei', sg: 'Pink rose syrup with evaporated or condensed milk. "Bandung" is usually traced to the Indonesian city.' },
  { id: 'suanganshui', hz: '酸柑水', py: 'suān gān shuǐ', en: 'lime juice', lit: 'sour + citrus + water', mw: 'bei', how: '酸柑 is the small calamansi lime.' },
  { id: 'ganzheningmeng', hz: '甘蔗柠檬', py: 'gān zhè níng méng', en: 'sugarcane with lemon', mw: 'bei' },
  { id: 'qishui', hz: '汽水', py: 'qì shuǐ', en: 'soft drink (can)', lit: 'gas + water', mw: 'guan' },
  { id: 'kuangquanshui', hz: '矿泉水', py: 'kuàng quán shuǐ', en: 'mineral water', lit: 'mineral + spring + water', mw: 'ping' },
  { id: 'xiguazhi', hz: '西瓜汁', py: 'xī guā zhī', en: 'watermelon juice', lit: 'west + melon + juice', mw: 'bei' },
  { id: 'chengzhi', hz: '橙汁', py: 'chéng zhī', en: 'orange juice', mw: 'bei' },
  { id: 'hongluobozhi', hz: '红萝卜汁', py: 'hóng luó bo zhī', en: 'carrot juice', lit: 'red + radish + juice', mw: 'bei', sg: 'Singapore and Malaysia call the carrot 红萝卜 "red radish"; the mainland says 胡萝卜.' },
]);

// The lesson course's own words (src/lessons/words.ts): the glue of survival Mandarin.
for (const e of LESSON_WORDS) if (!L.some((x) => x.id === e.id || x.hz === e.hz)) L.push(e);
// The 红乐 storyline's words (src/story/words.ts), merged the same way.
for (const e of STORY_WORDS) if (!L.some((x) => x.id === e.id || x.hz === e.hz)) L.push(e);

export const LEXICON: LexEntry[] = L;
export const LEX: Record<string, LexEntry> = Object.fromEntries(L.map((e) => [e.id, e]));
// A lesson word already in the lexicon under another id (same characters) answers to both ids.
for (const e of [...LESSON_WORDS, ...STORY_WORDS]) if (!LEX[e.id]) { const same = L.find((x) => x.hz === e.hz); if (same) LEX[e.id] = same; }
/** headword -> entry (first wins) */
export const LEX_BY_HZ: Record<string, LexEntry> = {};
for (const e of L) LEX_BY_HZ[e.hz] ??= e;

// ---------------------------------------------------------------- street names (from the LTA plates)

/** Pinyin of the Chinese street names on the conservation-area plates (ltaSignFaces STREET_CN). */
export const STREET_PY: Record<string, [string, string, string?]> = {
  'South Bridge Road': ['桥南路', 'qiáo nán lù', 'bridge + south + road'],
  'New Bridge Road': ['新桥路', 'xīn qiáo lù', 'new + bridge + road'],
  'Eu Tong Sen Street': ['余东旋街', 'yú dōng xuán jiē', 'named after the tycoon Eu Tong Sen (余东旋)'],
  'Upper Cross Street': ['克罗士街上段', 'kè luó shì jiē shàng duàn', 'Cross Street + 上段 "upper section"'],
  'Cross Street': ['克罗士街', 'kè luó shì jiē', 'sound loan of "Cross"'],
  'Maxwell Road': ['麦士威路', 'mài shì wēi lù', 'sound loan of "Maxwell"'],
  'Neil Road': ['尼路', 'ní lù', 'sound loan of "Neil"'],
  'Tanjong Pagar Road': ['丹戎巴葛路', 'dān róng bā gé lù', 'sound loan of the Malay "Tanjong Pagar"'],
  'Keong Saik Road': ['恭锡路', 'gōng xī lù', 'named after Tan Keong Saik'],
  'Smith Street': ['史密斯街', 'shǐ mì sī jiē', 'sound loan of "Smith"'],
  'Temple Street': ['登婆街', 'dēng pó jiē', 'sound loan of "Temple"'],
  'Pagoda Street': ['宝塔街', 'bǎo tǎ jiē', 'pagoda + street'],
  'Mosque Street': ['摩士街', 'mó shì jiē', 'sound loan of "Mosque"'],
  'Trengganu Street': ['丁加奴街', 'dīng jiā nú jiē', 'sound loan of "Trengganu"'],
  'Sago Street': ['硕莪街', 'shuò é jiē', 'sago (硕莪) + street'],
  'Sago Lane': ['硕莪巷', 'shuò é xiàng', 'sago + lane'],
  'Club Street': ['客纳街', 'kè nà jiē', 'sound loan of "Club"'],
  'Ann Siang Road': ['安祥路', 'ān xiáng lù', 'named after Chia Ann Siang'],
  'Ann Siang Hill': ['安祥山', 'ān xiáng shān', 'Ann Siang + hill'],
  'Amoy Street': ['厦门街', 'xià mén jiē', 'Amoy is Xiamen (厦门), the Fujian port'],
  'Telok Ayer Street': ['直落亚逸街', 'zhí luò yà yì jiē', 'sound loan of the Malay "Telok Ayer" (bay water)'],
  'Duxton Road': ['达士敦路', 'dá shì dūn lù', 'sound loan of "Duxton"'],
};
for (const [en, [hz, py, lit]] of Object.entries(STREET_PY)) {
  const id = 'st-' + en.toLowerCase().replace(/[^a-z]+/g, '-');
  if (LEX[id] || Object.values(LEX).some((e) => e.hz === hz && e.cat === 'street' && e.id.startsWith('st-'))) continue;
  const how = hz.endsWith('上段')
    ? 'An "Upper" road keeps the name of the road it continues and adds 上段 (upper section) at the end.'
    : `Street names put the type last: ${hz.slice(-1)} = ${hz.endsWith('路') ? 'Road' : hz.endsWith('街') ? 'Street' : hz.endsWith('巷') ? 'Lane' : 'Hill'}.`;
  const e: LexEntry = { id, hz, py, en, cat: 'street', lit, how };
  L.push(e);
  LEX[id] = e;
  LEX_BY_HZ[hz] ??= e;
}
export const streetEntryId = (en: string) => {
  const hz = STREET_PY[en]?.[0];
  return hz ? L.find((e) => e.hz === hz && e.id.startsWith('st-'))?.id ?? null : null;
};

if (typeof window !== 'undefined') (window as unknown as { __LEX: typeof LEX }).__LEX = LEX;
