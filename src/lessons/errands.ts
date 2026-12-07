// Errands: text messages from people in your life that need Mandarin to finish (task-based
// teaching: the language is the tool, the job is the point). Each one is offered only after the
// lessons that teach its words, and every ask goes through the quiz gate.
import type { ErrandDef } from './types';
import { L, opt } from './types';
import { mk } from './content';
import { TEACHER } from './teacher';

const T = TEACHER.cn;

export const ERRANDS: ErrandDef[] = [
  {
    id: 'teacher-kopi',
    from: 'Mdm Ng',
    fromCn: T,
    msg: L(T, '帮我打包一杯咖啡乌，不要糖。谢谢！', 'bāng wǒ dǎ bāo yì bēi kā fēi wū, bú yào táng. xiè xie!', 'Get me a kopi-o takeaway, no sugar. Thanks!'),
    after: ['kopi'],
    uses: ['dabao', 'yibei', 'kafeiwu', 'buyaotang', 'xiexie'],
    task: {
      kind: 'talk',
      who: 'Kopi auntie',
      place: { spot: 'stall-kopi', caption: 'Kopi stall #18', r: 6 },
      text: "Buy 黄老师's kopi at the kopi stall",
      hl: '咖啡乌',
      beats: [
        { line: L('Kopi auntie', '要什么？', 'yào shén me?', 'What would you like?', false) },
        {
          ask: () =>
            mk('e-kopi-1', '短信 · 黄老师\'s kopi', 'Order exactly what she asked for:', opt('一杯咖啡乌，不要糖，打包', 'yì bēi kā fēi wū, bú yào táng, dǎ bāo', 'one kopi-o, no sugar, takeaway'), [opt('一杯咖啡乌，少甜，打包', 'yì bēi kā fēi wū, shǎo tián, dǎ bāo', 'one kopi-o, LESS sweet, takeaway'), opt('一杯咖啡乌，不要糖', 'yì bēi kā fēi wū, bú yào táng', 'one kopi-o, no sugar (to drink here)')], { tests: ['一杯咖啡乌', '不要糖', '打包'], hint: 'She said 不要糖 (no sugar) and 打包 (takeaway).' }),
        },
        { line: L('Kopi auntie', '咖啡乌，不要糖，打包。一块六。', 'kā fēi wū, bú yào táng, dǎ bāo. yí kuài liù.', 'Kopi-o, no sugar, takeaway. $1.60.', false) },
        { ask: () => mk('e-kopi-2', '短信 · 黄老师\'s kopi', 'How much?', opt('一块六', 'yí kuài liù', '$1.60'), [opt('六块一', 'liù kuài yī', '$6.10'), opt('十六块', 'shí liù kuài', '$16')], { tests: ['一块六'], hint: '一块六 = one dollar sixty.', optionLang: 'english' }) },
      ],
    },
    then: { kind: 'reach', place: { spot: TEACHER.spot, caption: '黄老师', r: 4 }, text: 'Bring the kopi to 黄老师', hl: '黄老师' },
    done: L(T, '谢谢！不要糖，对了！', 'xiè xie! bú yào táng, duì le!', 'Thank you! No sugar, exactly right!'),
    reward: 15,
  },
  {
    id: 'mum-bakkwa',
    from: 'Mum',
    fromCn: '妈妈',
    msg: L('妈妈', '你在牛车水吗？肉干多少钱？', 'nǐ zài niú chē shuǐ ma? ròu gān duō shao qián?', 'Are you in Chinatown? How much is bak kwa?'),
    after: ['numbers'],
    teach: ['mama'],
    uses: ['duoshaoqian', 'zhege', 'kuai', 'mama'],
    task: {
      kind: 'talk',
      who: 'Uncle Lim',
      place: { spot: 'npc-bakkwa', caption: 'Uncle Lim · bak kwa', r: 5 },
      text: "Find out the price of bak kwa at Uncle Lim's for Mum",
      hl: '多少钱',
      beats: [
        { line: L('Uncle Lim', '你好！', 'nǐ hǎo!', 'Hello!') },
        { ask: () => mk('e-bk-1', '短信 · Mum', 'Ask the price:', opt('这个多少钱？', 'zhè ge duō shao qián?', 'how much is this?'), [opt('这是什么？', 'zhè shì shén me?', 'what is this?'), opt('两个', 'liǎng ge', 'two of them')], { tests: ['这个多少钱'], hint: '这个多少钱？' }) },
        { line: L('Uncle Lim', '这个三十块。', 'zhè ge sān shí kuài.', 'This one is thirty dollars.', false) },
        { ask: () => mk('e-bk-2', '短信 · Reply to Mum', 'Text Mum the price:', opt('三十块', 'sān shí kuài', '$30'), [opt('十三块', 'shí sān kuài', '$13'), opt('三块', 'sān kuài', '$3')], { tests: ['三十块'], hint: '三十 = 3 × 10.', optionLang: 'both' }) },
      ],
    },
    done: L('妈妈', '三十块？好，买两个！谢谢！', 'sān shí kuài? hǎo, mǎi liǎng ge! xiè xie!', 'Thirty? OK, buy two! Thanks!'),
    reward: 15,
  },
  {
    id: 'cousin-chickenrice',
    from: 'Cousin Wei',
    fromCn: '表哥',
    msg: L('表哥', '我在麦士威。帮我打包一份鸡饭！', 'wǒ zài mài shì wēi. bāng wǒ dǎ bāo yí fèn jī fàn!', "I'm at Maxwell. Get me a chicken rice to take away!"),
    after: ['chickenrice'],
    uses: ['dabao', 'fen', 'jifan', 'woyao'],
    task: {
      kind: 'talk',
      who: 'Tian Tian auntie',
      place: { spot: 'stall-tiantian', caption: 'Tian Tian #10', r: 6.5 },
      text: 'Order a takeaway chicken rice at Tian Tian for your cousin',
      hl: '打包',
      beats: [
        { line: L('Tian Tian auntie', '要什么？', 'yào shén me?', 'What would you like?', false) },
        { ask: () => mk('e-cr-1', '短信 · Cousin Wei', 'Order for your cousin:', opt('我要一份鸡饭，打包', 'wǒ yào yí fèn jī fàn, dǎ bāo', "I'd like one chicken rice, takeaway"), [opt('我要一份鸡饭，在这里吃', 'wǒ yào yí fèn jī fàn, zài zhè lǐ chī', "I'd like one chicken rice, to eat here"), opt('我要一杯鸡饭', 'wǒ yào yì bēi jī fàn', "I'd like a CUP of chicken rice")], { tests: ['我要一份鸡饭', '打包'], hint: 'Your cousin is waiting: 打包.' }) },
        { line: L('Tian Tian auntie', '好，五块。', 'hǎo, wǔ kuài.', 'OK, five dollars.') },
      ],
    },
    then: { kind: 'reach', place: { spot: 'seat-maxwell', caption: 'Cousin Wei · Maxwell tables', r: 5 }, text: 'Bring it to your cousin at the Maxwell tables', hl: '表哥' },
    done: L('表哥', '好吃！谢谢你！', 'hǎo chī! xiè xie nǐ!', 'Delicious! Thank you!'),
    reward: 20,
  },
  {
    id: 'friend-temple',
    from: 'Jas',
    fromCn: '朋友',
    msg: L('朋友', '我在佛牙寺前面。你在哪里？', 'wǒ zài fó yá sì qián mian. nǐ zài nǎ lǐ?', "I'm in front of the Buddha Tooth temple. Where are you?"),
    after: ['directions'],
    teach: ['pengyou'],
    uses: ['foyasi', 'qianmian', 'zainali', 'zai', 'pengyou'],
    task: { kind: 'reach', place: { spot: 'landmark-temple', caption: 'Jas · Buddha Tooth temple', r: 14 }, text: 'Meet Jas in front of the Buddha Tooth temple', hl: '佛牙寺' },
    done: L('朋友', '你来了！我们走吧！', 'nǐ lái le! wǒ men zǒu ba!', "You're here! Let's go!"),
    reward: 15,
  },
  {
    id: 'teacher-bus',
    from: 'Mdm Ng',
    fromCn: T,
    msg: L(T, '明天我去港湾。我坐几号巴士？你看看巴士站。', 'míng tiān wǒ qù gǎng wān. wǒ zuò jǐ hào bā shì? nǐ kàn kan bā shì zhàn.', "Tomorrow I'm going to HarbourFront. Which bus do I take? Have a look at the bus stop."),
    after: ['bus'],
    uses: ['gangwan', 'jihao', 'bashi', 'bashizhan', 'bus80'],
    task: {
      kind: 'talk',
      who: '黄老师 (by text)',
      place: { spot: 'npc-bus-auntie', caption: 'Bus stop · South Bridge Rd', r: 7 },
      text: 'Read the route board at the South Bridge Road bus stop',
      hl: '几号',
      beats: [
        { line: L('Route board', '八十号：港湾', 'bā shí hào: gǎng wān', 'Service 80: HarbourFront') },
        { ask: () => mk('e-bus-1', '短信 · Reply to 黄老师', 'Text 黄老师 which bus goes to 港湾:', opt('八十号', 'bā shí hào', 'number 80'), [opt('十八号', 'shí bā hào', 'number 18'), opt('八号', 'bā hào', 'number 8')], { tests: ['八十号'], hint: 'The board says 八十号.', optionLang: 'both' }) },
      ],
    },
    done: L(T, '八十号，好！谢谢你。你的华语进步了！', 'bā shí hào, hǎo! xiè xie nǐ. nǐ de huá yǔ jìn bù le!', 'Number 80, great! Thank you. Your Mandarin is improving!'),
    reward: 15,
  },
  {
    id: 'ling-tea',
    from: 'Auntie Ling',
    fromCn: '玲姐',
    msg: L('玲姐', '今天很热！来我的店喝茶吧。', 'jīn tiān hěn rè! lái wǒ de diàn hē chá ba.', "It's hot today! Come to my shop for some tea."),
    after: ['smalltalk', 'kopi'],
    teach: ['cha'],
    uses: ['jintianhenre', 'he', 'cha'],
    task: {
      kind: 'talk',
      who: 'Auntie Ling',
      place: { spot: 'npc-auntie-ling', caption: 'Auntie Ling · Pagoda St', r: 5 },
      text: "Visit Auntie Ling's tea shop on Pagoda Street",
      hl: '喝茶',
      beats: [
        { line: L('Auntie Ling', '你来了！喝茶吗？', 'nǐ lái le! hē chá ma?', "You came! Tea?", false) },
        { ask: () => mk('e-ling-1', '短信 · Auntie Ling', 'Accept the tea:', opt('好的，谢谢', 'hǎo de, xiè xie', 'OK, thank you'), [opt('不可以', 'bù kě yǐ', 'not allowed'), opt('再见', 'zài jiàn', 'goodbye')], { tests: ['好的', '谢谢'], hint: '好的，谢谢.' }) },
        { line: L('Auntie Ling', '好喝吗？', 'hǎo hē ma?', 'Is it good?', false) },
        { ask: () => mk('e-ling-2', '短信 · Auntie Ling', 'Tell her you like it:', opt('很喜欢！', 'hěn xǐ huan!', 'I like it a lot!'), [opt('听不懂', 'tīng bu dǒng', "I don't understand"), opt('吃了', 'chī le', "I've eaten")], { tests: ['很喜欢'], hint: '很喜欢！' }) },
      ],
    },
    done: L('玲姐', '下次再来！', 'xià cì zài lái!', 'Come again next time!'),
    reward: 15,
  },
];
export const ERRAND_BY_ID: Record<string, ErrandDef> = Object.fromEntries(ERRANDS.map((e) => [e.id, e]));
