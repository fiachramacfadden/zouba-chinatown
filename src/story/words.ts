// Words and chunks the 红乐 storyline (src/story) teaches. Merged into the lexicon
// (src/learn/lexicon.ts) and the character notes (src/learn/chars.ts) the same way the lesson
// course's words are (src/lessons/words.ts), so the phrasebook, reviews and the quiz gate treat
// them exactly like every other word.
// Same rules as the lexicon: simplified characters as written in Singapore, one syllable per
// character, citation tones except the conventional 一 / 不 changes. Checked by validate-lexicon.
// Above-level chunks (幸会, 合作愉快, 几十亿, 国家机密) are taught whole and only ever recognised.
import type { LexEntry } from '../learn/lexicon';

type W = Omit<LexEntry, 'cat'> & { cat: LexEntry['cat'] };
const w = (cat: LexEntry['cat'], list: Omit<LexEntry, 'cat'>[]): W[] => list.map((e) => ({ ...e, cat }));

export const STORY_WORDS: W[] = [
  // ---------------------------------------------------------------- M1 幸会: business introductions
  ...w('people', [
    { id: 'hongle', hz: '红乐', py: 'hóng lè', en: 'Alice Hong (her Chinese name)', lit: '红 Hóng (surname) + 乐 Lè (given name)', how: 'Chinese puts the surname first: 红 Hóng, then 乐 Lè. English puts it last: Alice Hong.', sg: 'Many Singaporeans carry an English given name with their Chinese surname.' },
    { id: 'nin', hz: '您', py: 'nín', en: 'you (polite)', how: '您 is 你 with a 心 heart under it: the respectful "you" for a boss, a client or an elder. Use 你 with friends.', ex: ['您好，请坐。', 'nín hǎo, qǐng zuò.', 'Hello, please have a seat.'] },
    { id: 'xinghui', hz: '幸会', py: 'xìng huì', en: 'a pleasure to meet you (formal)', lit: 'fortunate + meeting', how: 'A formal set phrase for a first business meeting, often doubled: 幸会幸会！ Taught whole; you only need to recognise and say it.' },
    { id: 'mingpian', hz: '名片', py: 'míng piàn', en: 'business card', lit: 'name + slip', mw: 'zhang', sg: 'In Singapore offices a card is still offered and taken with both hands, text facing the other person.' },
    { id: 'zheshiwodemingpian', hz: '这是我的名片', py: 'zhè shì wǒ de míng piàn', en: 'this is my card', how: '这是 "this is" + 我的 "my" + 名片. Say it while holding the card out with both hands.' },
    { id: 'ninguixing', hz: '您贵姓', py: 'nín guì xìng', en: 'what is your surname? (polite)', lit: 'you + honourable + surname', how: 'The polite way to ask a name in business. Answer with 我姓 + your surname, never 我贵姓.' },
    { id: 'woxing', hz: '我姓', py: 'wǒ xìng', en: 'my surname is…', how: '我姓 + surname: 我姓王 "my surname is Wang".' },
    { id: 'gongsi', hz: '公司', py: 'gōng sī', en: 'company; firm', lit: 'public + manage' },
    { id: 'nishizuoshenmede', hz: '你是做什么的', py: 'nǐ shì zuò shén me de', en: 'what do you do (for a living)?', lit: 'you + are + do + what + (the kind who)', how: '是做…的 "am one who does…": the usual way to ask and say what line of work you are in.' },
    { id: 'woshizuokongqizhaguode', hz: '我是做空气炸锅的', py: 'wǒ shì zuò kōng qì zhá guō de', en: "I'm in the air-fryer business", how: '是做 + product + 的: "I deal in…". Your cover story. Keep it the same every time someone asks.' },
    { id: 'hezuoyukuai', hz: '合作愉快', py: 'hé zuò yú kuài', en: 'a pleasure doing business', lit: 'cooperation + pleasant', how: 'Said when a deal is agreed, with a handshake. Taught whole.' },
    { id: 'zhegebunengshuo', hz: '这个不能说', py: 'zhè ge bù néng shuō', en: "I can't say (that)", lit: 'this + cannot + say', how: '不能 "cannot" + 说 "say". A polite, firm way to keep a secret. 不 stays bù before the 2nd tone of 能.' },
    { id: 'diancai', hz: '点菜', py: 'diǎn cài', en: 'to order food', lit: 'point at + dish' },
  ]),
  ...w('shop', [
    { id: 'kongqizhaguo', hz: '空气炸锅', py: 'kōng qì zhá guō', en: 'air fryer', lit: 'air + fry + pot' },
    { id: 'kongqi', hz: '空气', py: 'kōng qì', en: 'air', lit: 'empty + air' },
  ]),
  // ---------------------------------------------------------------- M2 暗号: codes, places and notes
  ...w('food', [
    { id: 'shadie', hz: '沙爹', py: 'shā diē', en: 'satay', sg: 'The Singapore and Malaysia name, a sound loan from Malay "sate". Satay is grilled on sticks and eaten with peanut sauce.', mw: 'chuan-mw' },
    { id: 'chuan-mw', hz: '串', py: 'chuàn', en: 'stick; skewer (measure word)', how: 'A picture of two pieces on a skewer. 十串沙爹 "ten sticks of satay".' },
    { id: 'labula', hz: '辣不辣', py: 'là bu là', en: 'is it spicy?', how: 'Say the word, then 不 + the word: an A-not-A question, no 吗 needed. The 不 in the middle is light.' },
    { id: 'bula', hz: '不辣', py: 'bú là', en: 'not spicy', how: '不 is said bú before a 4th tone.' },
    { id: 'hengui', hz: '很贵', py: 'hěn guì', en: 'expensive', lit: 'very + dear' },
    { id: 'yaoshi', hz: '钥匙', py: 'yào shi', en: 'key' },
  ]),
  ...w('grammar', [
    { id: 'anhao', hz: '暗号', py: 'àn hào', en: 'password; code phrase', lit: 'secret + signal', how: 'A spy-film word: one person says a line, the other gives the set reply.' },
    { id: 'keshi', hz: '可是', py: 'kě shì', en: 'but', how: 'Joins two halves: 不辣，可是很贵 "not spicy, but expensive". 但是 dàn shì means the same.' },
    { id: 'laodifang', hz: '老地方', py: 'lǎo dì fang', en: 'the usual place', lit: 'old + place', how: '老 "old" also means "usual, familiar": 老朋友 an old friend, 老地方 our usual spot.' },
    { id: 'zuobian', hz: '左边', py: 'zuǒ biān', en: 'left side; on the left', lit: 'left + side' },
    { id: 'youbian', hz: '右边', py: 'yòu biān', en: 'right side; on the right', lit: 'right + side' },
    { id: 'lou', hz: '楼', py: 'lóu', en: 'floor (of a building); storey', how: 'Number + 楼: 八楼 bā lóu, the 8th floor. In a lift, 楼 is the floor you press.' },
    { id: 'dierge', hz: '第二个', py: 'dì èr ge', en: 'the second one', how: '第 + number makes an ordinal: 第一 first, 第二 second. Add 个 for "one": 第二个.' },
    { id: 'diyige', hz: '第一个', py: 'dì yī ge', en: 'the first one', how: 'In ordinals 一 keeps its first tone: dì yī.' },
    { id: 'xiamian', hz: '下面', py: 'xià miàn', en: 'under; below', lit: 'down + side', how: 'Goes after the thing: 灯笼下面 "under the lantern".' },
    { id: 'biegaosubieren', hz: '别告诉别人', py: 'bié gào su bié rén', en: "don't tell anyone", lit: "don't + tell + other people", how: '别 + verb is "don\'t…": 别走 "don\'t go". 别人 "other people" uses the same 别.' },
  ]),
  // ---------------------------------------------------------------- M3 不方便: small talk and polite refusal
  ...w('people', [
    { id: 'nizuoshenmegongzuo', hz: '你做什么工作', py: 'nǐ zuò shén me gōng zuò', en: "what's your job?", how: 'Small talk at any Singapore party. Your cover answer: 我是做空气炸锅的.' },
    { id: 'gongzuo', hz: '工作', py: 'gōng zuò', en: 'job; to work' },
    { id: 'nizhuzainali', hz: '你住在哪里', py: 'nǐ zhù zài nǎ lǐ', en: 'where do you live?', how: '住在 + place: "live in". The answer slots in where 哪里 was: 我住在牛车水.' },
    { id: 'wozhuzainiucheshui', hz: '我住在牛车水', py: 'wǒ zhù zài niú chē shuǐ', en: 'I live in Chinatown' },
    { id: 'jiehunlema', hz: '结婚了吗', py: 'jié hūn le ma', en: 'are you married?', how: 'A question aunties ask freely. You do not have to answer it: see the refusal ladder.' },
    { id: 'butaiqingchu', hz: '不太清楚', py: 'bú tài qīng chu', en: "I'm not too sure", lit: 'not + too + clear', how: 'The softest refusal: vague, friendly, no offence. 不太 + describer = "not very".' },
    { id: 'yihouzaishuoba', hz: '以后再说吧', py: 'yǐ hòu zài shuō ba', en: "let's talk about it later", lit: 'later + again + say + (suggestion)', how: 'Defers without saying no. 吧 keeps it soft.' },
    { id: 'bufangbian', hz: '不方便', py: 'bù fāng biàn', en: "it's not convenient (to say)", lit: 'not + convenient', how: 'Polite and firm: 不方便说 "not convenient to say". Good with a boss or a stranger.' },
    { id: 'mima', hz: '密码', py: 'mì mǎ', en: 'password', lit: 'secret + code' },
  ]),
  // ---------------------------------------------------------------- M4 成交: big numbers and the deal
  ...w('number', [
    { id: 'qian-1000', hz: '千', py: 'qiān', en: 'thousand', how: 'Not 钱 qián "money": a different tone and character. 九千 = 9,000.' },
    { id: 'wan-10k', hz: '万', py: 'wàn', en: 'ten thousand', how: 'Chinese counts in groups of four zeros: 一万 = 10,000, 十万 = 100,000. Think "how many 万?", not "how many thousand?".' },
    { id: 'yiwan', hz: '一万', py: 'yí wàn', en: '10,000', how: '一 is said yí before the 4th tone of 万.' },
    { id: 'liangwan', hz: '两万', py: 'liǎng wàn', en: '20,000', how: 'Before 万 and 千, "two" is 两, not 二.' },
    { id: 'yiwanwu', hz: '一万五', py: 'yí wàn wǔ', en: '15,000', how: 'Short for 一万五千: the last unit is dropped in speech.' },
    { id: 'jiuqianjiu', hz: '九千九', py: 'jiǔ qiān jiǔ', en: '9,900', how: 'Short for 九千九百. The hawker trick: just under ten thousand.' },
    { id: 'jishiyi', hz: '几十亿', py: 'jǐ shí yì', en: 'several billion', lit: 'a few + ten + hundred million', how: '亿 is a hundred million, so 几十亿 is "a few tens of hundreds of millions". Recognise it; nobody expects you to say it.' },
  ]),
  ...w('grammar', [
    { id: 'zuiduo', hz: '最多', py: 'zuì duō', en: 'at most', lit: 'most + many' },
    { id: 'keyima', hz: '可以吗', py: 'kě yǐ ma', en: 'is that OK?', how: 'Tack it on to any offer: 一万五，可以吗？' },
    { id: 'chengjiao', hz: '成交', py: 'chéng jiāo', en: 'deal!', lit: 'complete + exchange', how: 'What both sides say when the price is agreed.' },
  ]),
  // ---------------------------------------------------------------- M5 劫车: the van (radio words)
  ...w('street', [
    { id: 'kuaiyidian', hz: '快一点', py: 'kuài yì diǎn', en: 'faster! a bit quicker', how: 'Describer + 一点 "a bit more": 快一点 faster, 慢一点 slower.' },
    { id: 'xiaoxin', hz: '小心', py: 'xiǎo xīn', en: 'careful!', lit: 'small + heart: mind carefully' },
    { id: 'qianmianyoujingcha', hz: '前面有警察', py: 'qián miàn yǒu jǐng chá', en: 'police ahead', lit: 'in front + there are + police' },
    { id: 'zoulu', hz: '走路', py: 'zǒu lù', en: 'to walk; on foot', lit: 'walk + road' },
    { id: 'jieche', hz: '劫车', py: 'jié chē', en: 'to hijack a vehicle', lit: 'rob + vehicle' },
  ]),
  // ---------------------------------------------------------------- M6 机房: the server room and the finale
  ...w('place', [
    { id: 'jifang', hz: '机房', py: 'jī fáng', en: 'server room; machine room', lit: 'machine + room' },
    { id: 'weixian', hz: '危险', py: 'wēi xiǎn', en: 'danger; dangerous', how: 'On yellow warning signs. Do not open that door.' },
  ]),
  ...w('people', [
    { id: 'nishixinlaidema', hz: '你是新来的吗', py: 'nǐ shì xīn lái de ma', en: 'are you new here?', lit: 'you + are + newly + come + one + (question)' },
    { id: 'woshixinlaide', hz: '我是新来的', py: 'wǒ shì xīn lái de', en: "I'm new here" },
    { id: 'nijigele', hz: '你及格了', py: 'nǐ jí gé le', en: 'you passed', lit: 'you + reach + the standard + (done)' },
    { id: 'xiacihezuo', hz: '下次合作', py: 'xià cì hé zuò', en: 'work together next time', lit: 'next time + cooperate' },
  ]),
  ...w('food', [
    { id: 'lajiaojiang', hz: '辣椒酱', py: 'là jiāo jiàng', en: 'chilli sauce', sg: 'Chicken-rice chilli is its own art: chilli, ginger, garlic, lime. Every stall guards its own.' },
    { id: 'peifang', hz: '配方', py: 'pèi fāng', en: 'recipe; formula', lit: 'mix + method' },
  ]),
  ...w('grammar', [
    { id: 'guojiajimi', hz: '国家机密', py: 'guó jiā jī mì', en: 'state secret', lit: 'country + secret', how: '红乐 uses it for kaya toast, satay sauce and the office Wi-Fi. Taught whole.' },
  ]),
];

// Character notes for the characters above that no other list covers (checked by validate-lexicon).
export const STORY_CHARS: Record<string, [string, string, string]> = {
  乐: ['lè/yuè', 'happy; music', 'Once a picture of bells on a wooden stand: music, and the joy it brings.'],
  您: ['nín', 'you (polite)', '你 you + 心 heart: "you", said with respect.'],
  幸: ['xìng', 'fortunate', 'Once a picture of handcuffs: lucky to escape them.'],
  姓: ['xìng', 'surname', '女 woman + 生 birth: family names once passed through the mother.'],
  做: ['zuò', 'do; make', '亻 person + 故 (sound): a person at work.'],
  空: ['kōng', 'empty; sky', '穴 cave + 工 (sound): a hollow.'],
  锅: ['guō', 'pot; wok', '钅 metal + 呙 (sound).'],
  作: ['zuò', 'do; work', '亻 person + 乍 (sound).'],
  愉: ['yú', 'pleased', '忄 heart + 俞 (sound).'],
  快: ['kuài', 'fast; happy', '忄 heart + 夬 (sound): a quick, light heart.'],
  能: ['néng', 'can; be able', 'Once a picture of a bear: strength, ability.'],
  暗: ['àn', 'dark; secret', '日 sun + 音 (sound): no sun.'],
  串: ['chuàn', 'string; skewer', 'A picture of two pieces on a stick.'],
  方: ['fāng', 'square; side; method', 'An old picture of a plough.'],
  边: ['biān', 'side; edge', '辶 walking + 力: the edge you walk along.'],
  第: ['dì', '(makes ordinals)', '⺮ bamboo + 弟 (sound): bamboo slips kept in order.'],
  别: ['bié', "don't; other", '另 separate + 刂 knife: to cut apart.'],
  告: ['gào', 'tell', '牛 ox + 口 mouth: announcing an offering.'],
  诉: ['sù', 'tell; complain', '讠 speech + 斥 (sound).'],
  钥: ['yào', 'key', '钅 metal + 月 (sound).'],
  匙: ['shi/chí', 'key (in 钥匙); spoon', '是 (sound) + 匕 spoon.'],
  工: ['gōng', 'work', "A carpenter's square."],
  住: ['zhù', 'live; stay', '亻 person + 主 (sound): where a person stays.'],
  结: ['jié', 'tie; knot', '纟 silk + 吉 (sound).'],
  婚: ['hūn', 'marriage', '女 woman + 昏 dusk (sound): weddings were once held at dusk.'],
  楚: ['chǔ/chu', 'clear (in 清楚)', '林 woods + 疋 (sound).'],
  码: ['mǎ', 'code; number', '石 stone + 马 (sound).'],
  万: ['wàn', 'ten thousand', 'A simple form; the old character was a scorpion, borrowed for its sound.'],
  最: ['zuì', 'most', '曰 + 取 take: to take the most.'],
  成: ['chéng', 'become; complete', 'A weapon 戈 with a mark: something achieved.'],
  亿: ['yì', 'hundred million', '亻 person + 乙 (sound).'],
  危: ['wēi', 'danger', 'A person on a cliff edge.'],
  险: ['xiǎn', 'dangerous; steep', '阝 hill + 佥 (sound).'],
  配: ['pèi', 'match; mix', '酉 wine jar + 己: mixing wine.'],
  及: ['jí', 'reach; in time', 'A hand catching a person from behind.'],
  格: ['gé', 'grid; standard', '木 wood + 各 (sound): a wooden frame.'],
  劫: ['jié', 'rob', '去 go + 力 force: taking by force.'],
  密: ['mì', 'secret; dense', '宀 roof + 必 + 山: hidden under a roof.'],
};
