// Ordering scenes at the walk-in interiors' counters (one side mission per place). Same shape as the six
// in src/missions/content.ts: the intro card teaches every word first (teach), then each ask goes through
// the quiz gate. Prices are the real ones on each menu (menus.ts).
import type { QuizOption } from '../game/progression';
import type { AskDef, Line, MissionDef } from '../missions/types';
import { opt } from '../missions/types';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function mk(
  id: string,
  title: string,
  prompt: string,
  right: QuizOption,
  wrong: QuizOption[],
  extra: Omit<AskDef, 'id' | 'title' | 'prompt' | 'options' | 'correctIndex' | 'replies'> & { alsoRight?: QuizOption[]; replies?: [QuizOption, Line][] }
): AskDef {
  const { alsoRight = [], replies = [], ...rest } = extra;
  const options = shuffle([right, ...alsoRight, ...wrong]);
  const rep: Record<number, Line> = {};
  for (const [o, l] of replies) rep[options.indexOf(o)] = l;
  return { id, title, prompt, options, correctIndex: options.indexOf(right), accept: alsoRight.map((o) => options.indexOf(o)), replies: rep, ...rest };
}

const L = (who: string, hz: string, py: string, en: string, showEn = true): Line => ({ who, hz, py, en, showEn });

// ---------------------------------------------------------------- Ya Kun: a kaya toast set
const YK = 'Ya Kun counter auntie';
const ykOrder = () => {
  const right = opt('我要一份咖椰吐司套餐', 'wǒ yào yí fèn kā yē tǔ sī tào cān', "I'd like one kaya toast set");
  const six = opt('我要六份咖椰吐司套餐', 'wǒ yào liù fèn kā yē tǔ sī tào cān', "I'd like SIX kaya toast sets");
  const eggs = opt('我要一份半生熟蛋', 'wǒ yào yí fèn bàn shēng shú dàn', "I'd like one plate of soft-boiled eggs");
  const money = opt('我要六块', 'wǒ yào liù kuài', 'I want six dollars');
  return mk('yk-order', '点咖椰吐司 · Order', 'Order one kaya toast set (toast, two soft-boiled eggs and a drink):', right, [six, eggs, money], {
    optionLang: 'both',
    sayable: true,
    tests: ['我要一份咖椰吐司套餐'],
    hint: '我要 "I\'d like" + 一份 yí fèn "one portion" + 咖椰吐司 kaya toast + 套餐 tào cān "set meal".',
    line: L(YK, '你好！要什么？', 'nǐ hǎo! yào shén me?', 'Hello! What would you like?'),
    replies: [
      [six, L(YK, '六份？你们几个人？', 'liù fèn? nǐ men jǐ ge rén?', 'Six sets? How many of you are there?')],
      [eggs, L(YK, '只要蛋？套餐有蛋，也有吐司哦。', 'zhǐ yào dàn? tào cān yǒu dàn, yě yǒu tǔ sī o.', 'Just eggs? The set comes with eggs AND toast.')],
      [money, L(YK, '你要六块？是你给我啦！', 'nǐ yào liù kuài? shì nǐ gěi wǒ la!', 'YOU want six dollars? You pay ME!')],
    ],
  });
};
const ykDrink = () => {
  const kopi = opt('咖啡', 'kā fēi', 'kopi (coffee with condensed milk)');
  const teh = opt('奶茶', 'nǎi chá', 'teh (milk tea)');
  const eggs = opt('半生熟蛋', 'bàn shēng shú dàn', 'soft-boiled eggs');
  return mk('yk-drink', '点咖椰吐司 · Drink', 'The set comes with a drink. Coffee or tea? (either is fine)', kopi, [eggs], {
    alsoRight: [teh],
    optionLang: 'both',
    sayable: true,
    tests: ['咖啡', '奶茶'],
    hint: '咖啡 kā fēi is kopi, 奶茶 nǎi chá is teh. The eggs already come with the set.',
    line: L(YK, '套餐要咖啡还是奶茶？', 'tào cān yào kā fēi hái shi nǎi chá?', 'Coffee or tea with the set?', false),
    replies: [[eggs, L(YK, '蛋已经有了。喝什么？咖啡还是奶茶？', 'dàn yǐ jīng yǒu le. hē shén me? kā fēi hái shi nǎi chá?', 'The eggs are already in. To drink? Coffee or tea?')]],
  });
};
const ykHot = () => {
  const hot = opt('热', 'rè', 'hot');
  const iced = opt('冰', 'bīng', 'iced');
  const six = opt('六块', 'liù kuài', 'six dollars');
  return mk('yk-hot', '点咖椰吐司 · Hot or iced', 'Hot or iced? (the set price is for hot; either answer is fine)', hot, [six], {
    alsoRight: [iced],
    optionLang: 'hanzi',
    tests: ['热', '冰'],
    hint: '热 rè is hot (灬 is fire), 冰 bīng is ice.',
    line: L(YK, '热的还是冰的？', 'rè de hái shi bīng de?', 'Hot or iced?', false),
    replies: [[six, L(YK, '钱等一下。热的还是冰的？', 'qián děng yí xià. rè de hái shi bīng de?', 'Money in a moment. Hot or iced?')]],
  });
};
const ykPay = () => {
  const right = opt('六块三', 'liù kuài sān', '$6.30');
  const swap = opt('三块六', 'sān kuài liù', '$3.60');
  const six = opt('六块', 'liù kuài', '$6.00');
  const big = opt('六十三块', 'liù shí sān kuài', '$63');
  return mk('yk-pay', '点咖椰吐司 · Pay', 'How much is it? Listen to the auntie:', right, [swap, six, big], {
    optionLang: 'english',
    audio: '六块三',
    tests: ['六块三'],
    hint: '六块 is six dollars; a number after 块 is the tens of cents: 六块三 = $6.30.',
    line: L(YK, '一共六块三。', 'yí gòng liù kuài sān.', 'That will be six thirty.', false),
    replies: [
      [swap, L(YK, '不是三块六，是六块三！', 'bú shì sān kuài liù, shì liù kuài sān!', 'Not three sixty: six thirty!')],
      [big, L(YK, '六十三？我们的吐司没那么贵啦！', 'liù shí sān? wǒ men de tǔ sī méi nà me guì la!', 'Sixty-three? Our toast is not THAT expensive!')],
    ],
  });
};
const yakunMission: MissionDef = {
  id: 'yakun',
  cn: '点咖椰吐司',
  py: 'diǎn kā yē tǔ sī',
  title: 'Kaya toast at Ya Kun',
  blurb: 'Ya Kun Kaya Toast on South Bridge Road. Order the classic set at the counter: toast, soft-boiled eggs and kopi.',
  glyph: '吐',
  giver: YK,
  startSpot: 'interior-yakun',
  radius: 2.6,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['wo', 'yao-want', 'n1', 'fen', 'kayatusi', 'taocan', 'banshoudan', 'kafei', 'naicha', 're', 'bing', 'n3', 'n6', 'n10', 'kuai'],
  reward: { cash: 20, face: 0.05, xp: 30, badge: 'diancai' },
  asks: () => [ykOrder(), ykDrink(), ykHot(), ykPay()],
  async run(ctx) {
    await ctx.ask(ykOrder());
    await ctx.line(L(YK, '一份咖椰吐司套餐，好！', 'yí fèn kā yē tǔ sī tào cān, hǎo!', 'One kaya toast set, OK!'));
    const d = ykDrink();
    const r = await ctx.ask(d);
    const drink = d.options[r.index]?.hanzi === '奶茶' ? '奶茶' : '咖啡';
    await ctx.ask(ykHot());
    await ctx.ask(ykPay());
    await ctx.line(L(YK, `谢谢！看号码，等一下来拿。`, 'xiè xie! kàn hào mǎ, děng yí xià lái ná.', `Thank you! Watch for your number on the board, then collect your ${drink === '奶茶' ? 'teh' : 'kopi'} and toast.`));
  },
};

// ---------------------------------------------------------------- Tong Ah: kopi-O at the drinks stall
const TA = 'Tong Ah uncle';
const taOrder = () => {
  const right = opt('我要一杯咖啡乌', 'wǒ yào yì bēi kā fēi wū', "I'd like a kopi-O");
  const kopi = opt('我要一杯咖啡', 'wǒ yào yì bēi kā fēi', "I'd like a kopi (with milk)");
  const teh = opt('我要一杯奶茶', 'wǒ yào yì bēi nǎi chá', "I'd like a teh");
  const two = opt('我要两块', 'wǒ yào liǎng kuài', 'I want two dollars');
  return mk('ta-order', '叫咖啡乌 · Order', 'You want black coffee with sugar (kopi-O). Order one cup:', right, [kopi, teh, two], {
    optionLang: 'hanzi',
    sayable: true,
    tests: ['我要一杯咖啡乌'],
    hint: '乌 wū means black: it is the "O" in kopi-O. 一杯 yì bēi is "one cup".',
    line: L(TA, '喝什么？', 'hē shén me?', 'What are you drinking?'),
    replies: [
      [kopi, L(TA, '咖啡有牛奶哦。你要乌的，对吗？', 'kā fēi yǒu niú nǎi o. nǐ yào wū de, duì ma?', 'Kopi comes with milk. You want it black, right?')],
      [teh, L(TA, '奶茶是茶啊，不是咖啡！', 'nǎi chá shì chá a, bú shì kā fēi!', "Teh is tea, not coffee!")],
      [two, L(TA, '两块是你给我的啦！', 'liǎng kuài shì nǐ gěi wǒ de la!', "The two dollars is what YOU give ME!")],
    ],
  });
};
const taPay = () => {
  const right = opt('两块', 'liǎng kuài', '$2.00');
  const twenty = opt('二十块', 'èr shí kuài', '$20');
  const one = opt('一块', 'yí kuài', '$1.00');
  return mk('ta-pay', '叫咖啡乌 · Pay', 'How much? Listen:', right, [twenty, one], {
    optionLang: 'english',
    audio: '两块',
    tests: ['两块'],
    hint: '两 liǎng is "two (of something)": 两块 is two dollars. 二十 is twenty.',
    line: L(TA, '咖啡乌，两块。', 'kā fēi wū, liǎng kuài.', 'Kopi-O, two dollars.', false),
    replies: [[twenty, L(TA, '二十块？我们这里很便宜的！', 'èr shí kuài? wǒ men zhè lǐ hěn pián yi de!', "Twenty? We're cheap here!")]],
  });
};
const tongahMission: MissionDef = {
  id: 'tongah',
  cn: '叫咖啡乌',
  py: 'jiào kā fēi wū',
  title: 'Kopi-O at Tong Ah',
  blurb: 'Tong Ah Eating House, Keong Saik Road, since 1939. Order your kopi the local way at the drinks stall at the back.',
  glyph: '乌',
  giver: TA,
  startSpot: 'interior-tongah',
  radius: 2.6,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['wo', 'yao-want', 'n1', 'bei', 'kafeiwu', 'kafei', 'naicha', 'liang2', 'n2', 'n10', 'kuai'],
  reward: { cash: 15, face: 0.04, xp: 25, badge: 'diancai' },
  asks: () => [taOrder(), taPay()],
  async run(ctx) {
    await ctx.ask(taOrder());
    await ctx.line(L(TA, '一杯咖啡乌！', 'yì bēi kā fēi wū!', 'One kopi-O!'));
    await ctx.ask(taPay());
    await ctx.line(L(TA, '谢谢，坐坐坐！', 'xiè xie, zuò zuò zuò!', 'Thanks, sit, sit!'));
  },
};

// ---------------------------------------------------------------- Lim Chee Guan: half a kilo of bak kwa
const LCG = 'Lim Chee Guan uncle';
const lcgOrder = () => {
  const right = opt('我要半公斤招牌肉干', 'wǒ yào bàn gōng jīn zhāo pai ròu gān', "I'd like half a kilo of the signature bak kwa");
  const chilli = opt('我要半公斤辣肉干', 'wǒ yào bàn gōng jīn là ròu gān', "I'd like half a kilo of the chilli bak kwa");
  const forty = opt('我要四十块', 'wǒ yào sì shí kuài', 'I want forty dollars');
  return mk('lcg-order', '买肉干 · Order', 'Ask for half a kilo of the signature sliced pork (招牌, the house speciality):', right, [chilli, forty], {
    optionLang: 'hanzi',
    sayable: true,
    tests: ['我要半公斤招牌肉干'],
    hint: '半公斤 bàn gōng jīn is half a kilo; 招牌 "signboard" also means the house speciality; 肉干 is bak kwa.',
    line: L(LCG, '要什么？', 'yào shén me?', 'What would you like?'),
    replies: [
      [chilli, L(LCG, '辣的？好，可是你说要招牌的，对吗？', 'là de? hǎo, kě shì nǐ shuō yào zhāo pai de, duì ma?', 'Chilli? Sure, but you said the signature one, right?')],
      [forty, L(LCG, '四十块是肉干的钱啦！', 'sì shí kuài shì ròu gān de qián la!', "Forty dollars is what the bak kwa COSTS!")],
    ],
  });
};
const lcgAsk = () => {
  const right = opt('多少钱', 'duō shao qián', 'how much?');
  const half = opt('半公斤', 'bàn gōng jīn', 'half a kilo');
  const hot = opt('辣', 'là', 'spicy');
  return mk('lcg-price', '买肉干 · Price', 'He weighs and wraps it. Ask how much it is:', right, [half, hot], {
    optionLang: 'hanzi',
    sayable: true,
    tests: ['多少钱'],
    hint: '多少钱 duō shao qián: "how much money?"',
    line: L(LCG, '好了，半公斤。', 'hǎo le, bàn gōng jīn.', 'There you go, half a kilo.'),
  });
};
const lcgPay = () => {
  const right = opt('四十块', 'sì shí kuài', '$40');
  const fourteen = opt('十四块', 'shí sì kuài', '$14');
  const four = opt('四块', 'sì kuài', '$4');
  return mk('lcg-pay', '买肉干 · Pay', 'Listen to the price:', right, [fourteen, four], {
    optionLang: 'english',
    audio: '四十块',
    tests: ['四十块'],
    hint: '四十 sì shí is four tens, forty. 十四 shí sì is ten and four, fourteen.',
    line: L(LCG, '四十块。', 'sì shí kuài.', 'Forty dollars.', false),
    replies: [[four, L(LCG, '四块？半公斤肉干四块？哈哈，不可能！', 'sì kuài? bàn gōng jīn ròu gān sì kuài? hā ha, bù kě néng!', 'Four dollars for half a kilo? Ha, impossible!')]],
  });
};
const lcgMission: MissionDef = {
  id: 'limcheeguan',
  cn: '买肉干',
  py: 'mǎi ròu gān',
  title: 'Bak kwa at Lim Chee Guan',
  blurb: 'Lim Chee Guan, New Bridge Road, since 1938. Queue, ask for your bak kwa by weight, pay the uncle.',
  glyph: '肉',
  giver: LCG,
  startSpot: 'interior-limcheeguan',
  radius: 2.6,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['wo', 'yao-want', 'bangongjin', 'zhaopai', 'rougan', 'la', 'duoshaoqian', 'n4', 'n10', 'kuai'],
  reward: { cash: 20, face: 0.05, xp: 30, badge: 'diancai' },
  asks: () => [lcgOrder(), lcgAsk(), lcgPay()],
  async run(ctx) {
    await ctx.ask(lcgOrder());
    await ctx.ask(lcgAsk());
    await ctx.ask(lcgPay());
    await ctx.line(L(LCG, '谢谢！新年快乐！', 'xiè xie! xīn nián kuài lè!', 'Thank you! Happy New Year!'));
  },
};

// ---------------------------------------------------------------- Thye Shan Medical Hall: wolfberries
const MH = 'medical hall auntie';
const mhOrder = () => {
  const right = opt('我要枸杞', 'wǒ yào gǒu qǐ', "I'd like wolfberries");
  const ginseng = opt('我要人参', 'wǒ yào rén shēn', "I'd like ginseng");
  const chrys = opt('我要菊花茶', 'wǒ yào jú huā chá', "I'd like chrysanthemum tea");
  return mk('mh-order', '买枸杞 · Order', 'You want the little red berries for soup (wolfberries). Ask for them:', right, [ginseng, chrys], {
    optionLang: 'hanzi',
    sayable: true,
    tests: ['我要枸杞'],
    hint: '枸杞 gǒu qǐ: wolfberries (goji). 人参 is ginseng, the root in the glass case.',
    line: L(MH, '你好，要什么？', 'nǐ hǎo, yào shén me?', 'Hello, what do you need?'),
    replies: [[ginseng, L(MH, '人参很贵哦！你要的是红红的小果子吧？', 'rén shēn hěn guì o! nǐ yào de shì hóng hóng de xiǎo guǒ zi ba?', 'Ginseng is expensive! You mean the little red berries, right?')]],
  });
};
const mhPay = () => {
  const right = opt('五块', 'wǔ kuài', '$5');
  const fifteen = opt('十五块', 'shí wǔ kuài', '$15');
  const fifty = opt('五十块', 'wǔ shí kuài', '$50');
  return mk('mh-pay', '买枸杞 · Pay', 'She weighs a small bag on the scale. Listen to the price:', right, [fifteen, fifty], {
    optionLang: 'english',
    audio: '五块',
    tests: ['五块'],
    hint: '五 wǔ is five: 五块 $5. 五十 is fifty.',
    line: L(MH, '一百克，五块。', 'yì bǎi kè, wǔ kuài.', 'A hundred grams, five dollars.', false),
  });
};
const medhallMission: MissionDef = {
  id: 'medhall',
  cn: '买枸杞',
  py: 'mǎi gǒu qǐ',
  title: 'Herbs at the medical hall',
  blurb: 'Thye Shan Medical Hall on New Bridge Road, since 1955. Buy wolfberries, weighed on the scale and wrapped.',
  glyph: '药',
  giver: MH,
  startSpot: 'interior-medhall',
  radius: 2.6,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['wo', 'yao-want', 'gouqi', 'renshen', 'juhuacha', 'n5', 'n10', 'kuai'],
  reward: { cash: 15, face: 0.04, xp: 25, badge: 'diancai' },
  asks: () => [mhOrder(), mhPay()],
  async run(ctx) {
    await ctx.ask(mhOrder());
    await ctx.ask(mhPay());
    await ctx.line(L(MH, '谢谢。煮汤放一点就好。', 'xiè xie. zhǔ tāng fàng yì diǎn jiù hǎo.', 'Thank you. Just a little in your soup is enough.'));
  },
};

// ---------------------------------------------------------------- Giftmaster: fridge magnets, 3 for $10
const SV = 'souvenir shop auntie';
const svWhat = () => {
  const right = opt('鱼尾狮', 'yú wěi shī', 'Merlion');
  const magnet = opt('冰箱贴', 'bīng xiāng tiē', 'fridge magnet');
  const three = opt('三个', 'sān ge', 'three of them');
  return mk('sv-what', '买纪念品 · Listen', 'The auntie holds up a figurine and says its name. What is it?', right, [magnet, three], {
    optionLang: 'english',
    audio: '鱼尾狮',
    tests: ['鱼尾狮'],
    hint: '鱼尾狮 yú wěi shī: fish + tail + lion, the Merlion.',
    line: L(SV, '鱼尾狮，很漂亮哦！', 'yú wěi shī, hěn piào liang o!', 'A Merlion, very pretty!', false),
  });
};
const svOrder = () => {
  const right = opt('我要三个冰箱贴', 'wǒ yào sān ge bīng xiāng tiē', "I'd like three fridge magnets");
  const lions = opt('我要三个鱼尾狮', 'wǒ yào sān ge yú wěi shī', "I'd like three Merlions");
  const ten = opt('我要十个冰箱贴', 'wǒ yào shí ge bīng xiāng tiē', "I'd like TEN fridge magnets");
  return mk('sv-order', '买纪念品 · Order', 'The sign says magnets are 3 FOR $10. Ask for three fridge magnets:', right, [lions, ten], {
    optionLang: 'hanzi',
    sayable: true,
    tests: ['我要三个冰箱贴'],
    hint: '三个 sān ge "three (things)" + 冰箱贴 bīng xiāng tiē "fridge magnet".',
    line: L(SV, '还要什么？', 'hái yào shén me?', 'Anything else?'),
    replies: [[ten, L(SV, '十个？好啊，可是三个十块比较划算！', 'shí ge? hǎo a, kě shì sān ge shí kuài bǐ jiào huá suàn!', 'Ten? Sure, but three for ten dollars is the deal!')]],
  });
};
const svPay = () => {
  const right = opt('十块', 'shí kuài', '$10');
  const three = opt('三块', 'sān kuài', '$3');
  const thirty = opt('三十块', 'sān shí kuài', '$30');
  return mk('sv-pay', '买纪念品 · Pay', 'How much for the three? Listen:', right, [three, thirty], {
    optionLang: 'english',
    audio: '十块',
    tests: ['十块'],
    hint: '三个十块: three for ten dollars.',
    line: L(SV, '三个十块。', 'sān ge shí kuài.', 'Three for ten dollars.', false),
  });
};
const souvenirMission: MissionDef = {
  id: 'souvenir',
  cn: '买纪念品',
  py: 'mǎi jì niàn pǐn',
  title: 'Magnets on Pagoda Street',
  blurb: 'Giftmaster, 70 Pagoda Street. Fridge magnets are 3 FOR $10: buy three to take home.',
  glyph: '贴',
  giver: SV,
  startSpot: 'interior-souvenir',
  radius: 2.6,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['jinianpin', 'yuweishi', 'bingxiangtie', 'wo', 'yao-want', 'n3', 'ge', 'n10', 'kuai'],
  reward: { cash: 15, face: 0.04, xp: 25, badge: 'diancai' },
  asks: () => [svWhat(), svOrder(), svPay()],
  async run(ctx) {
    await ctx.ask(svWhat());
    await ctx.ask(svOrder());
    await ctx.ask(svPay());
    await ctx.line(L(SV, '谢谢！欢迎再来！', 'xiè xie! huān yíng zài lái!', 'Thank you! Come again!'));
  },
};

// ---------------------------------------------------------------- 7-Eleven Club St: a drink at the counter
const SE = '7-Eleven cashier';
const seSign = () => {
  const right = opt('欢迎光临', 'huān yíng guāng lín', 'Welcome!');
  const store = opt('便利店', 'biàn lì diàn', 'convenience store');
  const tea = opt('菊花茶', 'jú huā chá', 'chrysanthemum tea');
  return mk('se-sign', '便利店 · Read', 'The sign over the door, and what the cashier calls out as you come in. What does it mean?', right, [store, tea], {
    optionLang: 'english',
    audio: '欢迎光临',
    sign: { text: '欢迎光临', focus: '欢迎光临', bg: '#ffffff', fg: '#0e6a3a', en: 'WELCOME' },
    tests: ['欢迎光临'],
    hint: '欢迎 huān yíng "welcome" + 光临 guāng lín "your presence": a shop greeting. No answer needed!',
    line: L(SE, '欢迎光临！', 'huān yíng guāng lín!', 'Welcome!', false),
  });
};
const seOrder = () => {
  const right = opt('我要菊花茶', 'wǒ yào jú huā chá', "I'd like chrysanthemum tea");
  const water = opt('我要水', 'wǒ yào shuǐ', "I'd like water");
  const ice = opt('我要冰', 'wǒ yào bīng', "I'd like ice");
  return mk('se-order', '便利店 · Buy', 'You want the chrysanthemum tea packet. Tell the cashier:', right, [water, ice], {
    optionLang: 'hanzi',
    sayable: true,
    tests: ['我要菊花茶'],
    hint: '菊花茶 jú huā chá: chrysanthemum (菊花) tea (茶).',
    line: L(SE, '要什么？', 'yào shén me?', 'What can I get you?'),
  });
};
const sePay = () => {
  const right = opt('一块六', 'yí kuài liù', '$1.60');
  const swap = opt('六块一', 'liù kuài yī', '$6.10');
  const sixteen = opt('十六块', 'shí liù kuài', '$16');
  return mk('se-pay', '便利店 · Pay', 'Listen to the price:', right, [swap, sixteen], {
    optionLang: 'english',
    audio: '一块六',
    tests: ['一块六'],
    hint: '一块 one dollar, then 六 for sixty cents: 一块六 = $1.60.',
    line: L(SE, '一块六。', 'yí kuài liù.', 'One sixty.', false),
  });
};
const sevenMission: MissionDef = {
  id: 'seven',
  cn: '便利店',
  py: 'biàn lì diàn',
  title: 'A drink at 7-Eleven',
  blurb: '7-Eleven, 50 Club Street, open 24 hours. Read the welcome sign and buy a chrysanthemum tea.',
  glyph: '便',
  giver: SE,
  startSpot: 'interior-seven',
  radius: 2.4,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['huanyingguanglin', 'bianlidian', 'juhuacha', 'shui', 'bing', 'wo', 'yao-want', 'n1', 'n6', 'n10', 'kuai'],
  reward: { cash: 10, face: 0.03, xp: 20, badge: 'diancai' },
  asks: () => [seSign(), seOrder(), sePay()],
  async run(ctx) {
    await ctx.ask(seSign());
    await ctx.ask(seOrder());
    await ctx.ask(sePay());
    await ctx.line(L(SE, '谢谢！', 'xiè xie!', 'Thank you!'));
  },
};

/** The interior ordering scenes, appended to MISSIONS in src/missions/content.ts. */
export const INTERIOR_MISSIONS: MissionDef[] = [yakunMission, tongahMission, lcgMission, medhallMission, souvenirMission, sevenMission];
