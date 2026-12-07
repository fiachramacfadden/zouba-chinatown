// The learnable lexicon: every word the world can teach. Simplified characters as written in
// Singapore; pinyin one syllable per character with tone marks (citation tones, except the
// conventional 一 / 不 changes, which are written as said). Checked by scripts/validate-lexicon.ts.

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
  { id: 'jifan', hz: '鸡饭', py: 'jī fàn', en: 'chicken rice', sg: "Singapore's national dish: poached chicken on rice cooked in chicken stock.", ex: ['老板，一盘鸡饭！', 'lǎo bǎn, yì pán jī fàn!', 'Boss, one chicken rice!'] },
  { id: 'hainanjifan', hz: '海南鸡饭', py: 'hǎi nán jī fàn', en: 'Hainanese chicken rice', lit: 'Hainan + chicken + rice', how: '海南 is an island province of China; the dish came with Hainanese migrants.' },
  { id: 'shaoya', hz: '烧鸭', py: 'shāo yā', en: 'roast duck', lit: 'roast + duck' },
  { id: 'chashao', hz: '叉烧', py: 'chā shāo', en: 'char siu (barbecued pork)', lit: 'fork + roast: meat roasted on a fork' },
  { id: 'shaorou', hz: '烧肉', py: 'shāo ròu', en: 'roast pork', lit: 'roast + meat' },
  { id: 'yuntunmian', hz: '云吞面', py: 'yún tūn miàn', en: 'wonton noodles', lit: 'cloud + swallow + noodles', sg: '"Wanton mee" on Singapore menus.' },
  { id: 'zhou', hz: '粥', py: 'zhōu', en: 'porridge; congee', how: '米 rice in the middle, between two 弓 shapes.', ex: ['早上吃粥很舒服。', 'zǎo shang chī zhōu hěn shū fu.', 'Porridge is comforting in the morning.'] },
  { id: 'libing', hz: '蛎饼', py: 'lì bǐng', en: 'Fuzhou oyster cake', lit: 'oyster + cake' },
  { id: 'fujianmian', hz: '福建面', py: 'fú jiàn miàn', en: 'Hokkien mee', lit: 'Fujian + noodles', sg: 'Singapore Hokkien mee is prawn noodles fried in stock, with sambal and lime.' },
  { id: 'lasha', hz: '叻沙', py: 'lè shā', en: 'laksa', sg: 'Spicy coconut noodle soup; 叻沙 is a sound loan.' },
  { id: 'luobogao', hz: '萝卜糕', py: 'luó bo gāo', en: 'carrot cake (radish cake)', lit: 'radish + cake', sg: 'Singapore "carrot cake" is white radish cake fried with egg, white or black (with sweet sauce). No carrots.' },
  { id: 'ganzheshui', hz: '甘蔗水', py: 'gān zhè shuǐ', en: 'sugarcane juice', lit: 'sugarcane + water' },
  { id: 'yezi', hz: '椰子', py: 'yē zi', en: 'coconut' },
  { id: 'kafei', hz: '咖啡', py: 'kā fēi', en: 'coffee', sg: 'At a kopitiam, coffee is "kopi": with condensed milk by default. Kopi O is black with sugar.', ex: ['一杯咖啡，少糖。', 'yì bēi kā fēi, shǎo táng.', 'A coffee, less sugar.'] },
  { id: 'cha', hz: '茶', py: 'chá', en: 'tea', sg: 'At a kopitiam, tea is "teh"; teh tarik is pulled tea.' },
  { id: 'lacha', hz: '拉茶', py: 'lā chá', en: 'teh tarik (pulled tea)', lit: 'pull + tea' },
  { id: 'kayatusi', hz: '咖椰吐司', py: 'kā yē tǔ sī', en: 'kaya toast', sg: 'Toast with kaya (coconut egg jam) and butter, eaten with soft-boiled eggs and kopi.' },
  { id: 'banshoudan', hz: '半生熟蛋', py: 'bàn shēng shú dàn', en: 'soft-boiled eggs', lit: 'half + raw + cooked + egg' },
  { id: 'taocan', hz: '套餐', py: 'tào cān', en: 'set meal', lit: 'set + meal', sg: "Ya Kun's and Tong Ah's kaya toast sets come with two soft-boiled eggs and a kopi or teh.", ex: ['我要一份咖椰吐司套餐。', 'wǒ yào yí fèn kā yē tǔ sī tào cān.', 'One kaya toast set, please.'] },
  { id: 'naicha', hz: '奶茶', py: 'nǎi chá', en: 'milk tea (teh)', lit: 'milk + tea', sg: 'At a kopitiam this is "teh": tea with condensed milk. Teh-O is without milk.' },
  { id: 'kafeiwu', hz: '咖啡乌', py: 'kā fēi wū', en: 'kopi-O (black coffee with sugar)', lit: 'coffee + black', sg: 'O is Hokkien for "black": 乌 wū. Kopi-O has sugar but no milk; kopi-O kosong has no sugar either.' },
  { id: 'youtiao', hz: '油条', py: 'yóu tiáo', en: 'fried dough stick', lit: 'oil + strip', sg: 'Also called "you char kway"; dipped in porridge or soy milk.' },
  { id: 'chunjuan', hz: '春卷', py: 'chūn juǎn', en: 'spring roll', lit: 'spring + roll' },
  { id: 'wuxiang', hz: '五香', py: 'wǔ xiāng', en: 'ngoh hiang (five-spice rolls)', lit: 'five + fragrant', sg: 'Ngoh hiang is the Hokkien way of saying 五香: five-spice pork and prawn rolls, fried, usually served as a mixed platter of fritters.' },
  { id: 'doufu', hz: '豆腐', py: 'dòu fu', en: 'tofu', lit: 'bean + curd' },
  { id: 'yuwan', hz: '鱼丸', py: 'yú wán', en: 'fish ball', lit: 'fish + ball' },
  { id: 'juhuacha', hz: '菊花茶', py: 'jú huā chá', en: 'chrysanthemum tea', lit: 'chrysanthemum + flower + tea' },
  { id: 'gouqi', hz: '枸杞', py: 'gǒu qǐ', en: 'wolfberry (goji)', how: 'Two 3rd tones: say góu qǐ.', sg: 'Sold by weight at Chinatown medical halls; a handful goes into soups and herbal tea.' },
  { id: 'renshen', hz: '人参', py: 'rén shēn', en: 'ginseng', lit: 'person + root: the root looks like a little person', how: '参 is shēn here (ginseng) but cān in 参观 "visit".' },
  { id: 'douhuashui', hz: '豆花水', py: 'dòu huā shuǐ', en: 'soy milk', sg: 'The usual Singapore hawker name for soy milk (the mainland says 豆浆).' },
  { id: 'madishui', hz: '马蹄水', py: 'mǎ tí shuǐ', en: 'water chestnut drink', lit: 'horse + hoof + water: water chestnuts look like hooves' },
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

export const LEXICON: LexEntry[] = L;
export const LEX: Record<string, LexEntry> = Object.fromEntries(L.map((e) => [e.id, e]));
/** headword -> entry (first wins) */
export const LEX_BY_HZ: Record<string, LexEntry> = {};
for (const e of L) LEX_BY_HZ[e.hz] ??= e;

// ---------------------------------------------------------------- street names (from the LTA plates)

/** Pinyin of the Chinese street names on the conservation-area plates (ltaSignFaces STREET_CN). */
export const STREET_PY: Record<string, [string, string, string?]> = {
  'South Bridge Road': ['桥南路', 'qiáo nán lù', 'bridge + south + road'],
  'New Bridge Road': ['新桥路', 'xīn qiáo lù', 'new + bridge + road'],
  'Eu Tong Sen Street': ['余东旋街', 'yú dōng xuán jiē', 'named after the tycoon Eu Tong Sen (余东旋)'],
  'Upper Cross Street': ['克罗士街', 'kè luó shì jiē', 'sound loan of "Cross"'],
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
  const e: LexEntry = { id, hz, py, en, cat: 'street', lit, how: `Street names put the type last: ${hz.slice(-1)} = ${hz.endsWith('路') ? 'Road' : hz.endsWith('街') ? 'Street' : hz.endsWith('巷') ? 'Lane' : 'Hill'}.` };
  L.push(e);
  LEX[id] = e;
  LEX_BY_HZ[hz] ??= e;
}
export const streetEntryId = (en: string) => {
  const hz = STREET_PY[en]?.[0];
  return hz ? L.find((e) => e.hz === hz && e.id.startsWith('st-'))?.id ?? null : null;
};
