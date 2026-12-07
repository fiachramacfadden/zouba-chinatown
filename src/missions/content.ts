// The six side missions. Each one: an intro card teaches every word it will ask for (with audio),
// then a short scene asks for them in context through the quiz gate. Wrong answers are kind: the
// other person reacts, a hint appears, you try again (after three tries the answer is shown).
// Simplified Chinese as used in Singapore; pinyin one syllable per character, as in the lexicon.
import type { QuizDef, QuizOption } from '../game/progression';
import type { AskDef, Line, MissionCtx, MissionDef, Pt } from './types';
import { opt } from './types';
import { INTERIOR_MISSIONS } from '../interiors/missions';
import { STORY_MISSIONS } from '../story/missions';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Build an ask: options shuffled, the right one (and any equally right ones) found after the shuffle. */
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
  return {
    id,
    title,
    prompt,
    options,
    correctIndex: options.indexOf(right),
    accept: alsoRight.map((o) => options.indexOf(o)),
    replies: rep,
    ...rest,
  };
}

const L = (who: string, hz: string, py: string, en: string, showEn = true): Line => ({ who, hz, py, en, showEn });

// ---------------------------------------------------------------- 1. Order chicken rice at Tian Tian
const AUNTIE_TT = 'Tian Tian auntie';
const orderAsk = () => {
  const right = opt('我要一份海南鸡饭', 'wǒ yào yí fèn hǎi nán jī fàn', "I'd like one Hainanese chicken rice");
  // Wrong options use only the intro's words: a different meaning or a different order.
  const five = opt('我要五份海南鸡饭', 'wǒ yào wǔ fèn hǎi nán jī fàn', "I'd like FIVE plates of chicken rice");
  const money = opt('我要五块', 'wǒ yào wǔ kuài', 'I want five dollars');
  const eat = opt('我在这里吃鸡', 'wǒ zài zhè lǐ chī jī', 'I eat chicken here');
  return mk('m-order', '点鸡饭 · Order', 'Order one plate of Hainanese chicken rice:', right, [five, money, eat], {
    optionLang: 'both',
    sayable: true,
    tests: ['我要一份海南鸡饭'],
    hint: '我要 wǒ yào "I\'d like" + 一份 yí fèn "one portion" + 海南鸡饭.',
    line: L(AUNTIE_TT, '你好！要什么？', 'nǐ hǎo! yào shén me?', 'Hello! What would you like?'),
    replies: [
      [five, L(AUNTIE_TT, '五份？你一个人吃五份啊？', 'wǔ fèn? nǐ yí ge rén chī wǔ fèn a?', 'Five plates? You are eating five by yourself?')],
      [money, L(AUNTIE_TT, '你要五块？是你给我五块啦！', 'nǐ yào wǔ kuài? shì nǐ gěi wǒ wǔ kuài la!', "YOU want five dollars? You pay ME five dollars!")],
      [eat, L(AUNTIE_TT, '好啊，可是要几份？', 'hǎo a, kě shì yào jǐ fèn?', 'Sure, but how many plates?')],
    ],
  });
};
const hereAsk = () => {
  const here = opt('在这里吃', 'zài zhè lǐ chī', 'eat here');
  const pack = opt('打包', 'dǎ bāo', 'takeaway');
  const where = opt('五块', 'wǔ kuài', 'five dollars');
  return mk('m-here', '点鸡饭 · Eat in?', 'Eat here, or take it away? (either is fine)', here, [where], {
    alsoRight: [pack],
    optionLang: 'both',
    sayable: true,
    tests: ['在这里吃', '打包'],
    hint: '在这里吃 "eat here", 打包 dǎ bāo "takeaway". Both are fine answers.',
    line: L(AUNTIE_TT, '在这里吃还是打包？', 'zài zhè lǐ chī hái shi dǎ bāo?', 'Eat here or takeaway?', false),
    replies: [[where, L(AUNTIE_TT, '五块等一下给。在这里吃，还是打包？', 'wǔ kuài děng yí xià gěi. zài zhè lǐ chī, hái shi dǎ bāo?', 'Pay the five dollars in a moment. Eating here, or takeaway?')]],
  });
};
const chickenAsk = () => {
  const ji = opt('鸡', 'jī', 'chicken');
  const fan = opt('饭', 'fàn', 'rice');
  const chi = opt('吃', 'chī', 'eat');
  const kuai = opt('块', 'kuài', 'dollar');
  return mk('m-ji', '点鸡饭 · Auntie tests you', 'The auntie points at the counter: 哪个是鸡？ Which one is the chicken?', ji, [fan, chi, kuai], {
    tests: ['鸡'],
    hint: '鸡 jī, the 鸡 in 海南鸡饭. 饭 fàn is the rice, 吃 chī is "eat", 块 kuài is dollars.',
    line: L(AUNTIE_TT, '考考你！哪个是鸡？', 'kǎo kao nǐ! nǎ ge shì jī?', 'Let me test you! Which one is the chicken?'),
    replies: [
      [fan, L(AUNTIE_TT, '这个是饭，鸡在上面！', 'zhè ge shì fàn, jī zài shàng mian!', "That's the rice, the chicken goes on top!")],
      [chi, L(AUNTIE_TT, '吃？等一下才吃啦！哪个是鸡？', 'chī? děng yí xià cái chī la! nǎ ge shì jī?', 'Eat? You eat in a minute! Which one is the chicken?')],
      [kuai, L(AUNTIE_TT, '块是钱啦！鸡呢？', 'kuài shì qián la! jī ne?', "块 is money! Where's the chicken?")],
    ],
  });
};
const payAsk = () => {
  const five = opt('五块', 'wǔ kuài', '$5 note');
  const ten = opt('十块', 'shí kuài', '$10 note');
  const fifty = opt('五十块', 'wǔ shí kuài', '$50 note');
  const one = opt('一块', 'yí kuài', '$1 coin');
  return mk('m-pay', '点鸡饭 · Pay', 'Pay with the right note:', five, [one, ten, fifty], {
    optionLang: 'english',
    board: { kind: 'notes' },
    audio: '五块',
    tests: ['五块'],
    hint: '五 wǔ is five, 块 kuài is dollars. 十 is ten, 五十 is fifty.',
    line: L(AUNTIE_TT, '好，五块。', 'hǎo, wǔ kuài.', 'OK, five dollars.', false),
    replies: [
      [one, L(AUNTIE_TT, '一块？不够啦！', 'yí kuài? bú gòu la!', "One dollar? That's not enough!")],
      [ten, L(AUNTIE_TT, '十块？我没有零钱啦，五块就好。', 'shí kuài? wǒ méi yǒu líng qián la, wǔ kuài jiù hǎo.', "Ten? I've no change. Five is fine.")],
      [fifty, L(AUNTIE_TT, '哇，五十块？你请大家吃鸡饭吗？', 'wā, wǔ shí kuài? nǐ qǐng dà jiā chī jī fàn ma?', 'Whoa, fifty? Are you buying chicken rice for everyone?')],
    ],
  });
};

const chickenRice: MissionDef = {
  id: 'chickenrice',
  cn: '点鸡饭',
  py: 'diǎn jī fàn',
  title: 'Order chicken rice',
  blurb: 'The lunch queue at Tian Tian, stall #10, Maxwell. Order like a local and pay the auntie.',
  glyph: '鸡',
  giver: 'Tian Tian auntie',
  startSpot: 'stall-tiantian',
  radius: 5.5,
  needs: ['jifan'],
  unlockHint: 'Learn 鸡饭 at Tian Tian',
  teach: ['wo', 'yao-want', 'n1', 'fen', 'hainanjifan', 'ji', 'fan', 'zai', 'zheli', 'chi', 'dabao', 'n5', 'n10', 'kuai'],
  reward: { cash: 30, face: 0.08, xp: 35, badge: 'diancai' },
  asks: () => [orderAsk(), hereAsk(), chickenAsk(), payAsk()],
  async run(ctx) {
    await ctx.ask(orderAsk());
    await ctx.line(L(AUNTIE_TT, '一份海南鸡饭，好！', 'yí fèn hǎi nán jī fàn, hǎo!', 'One Hainanese chicken rice, OK!'));
    const here = hereAsk();
    const h = await ctx.ask(here);
    await ctx.line(
      here.options[h.index]?.hanzi === '打包'
        ? L(AUNTIE_TT, '好，打包！', 'hǎo, dǎ bāo!', 'OK, takeaway!')
        : L(AUNTIE_TT, '好，在这里吃。找个位子坐吧！', 'hǎo, zài zhè lǐ chī. zhǎo ge wèi zi zuò ba!', 'OK, eating in. Find yourself a seat!')
    );
    await ctx.ask(chickenAsk());
    await ctx.ask(payAsk());
    await ctx.line(L(AUNTIE_TT, '谢谢！慢慢吃！', 'xiè xie! màn man chī!', 'Thank you! Enjoy your meal!'));
  },
};

// ---------------------------------------------------------------- 2. Taxi fares (Uncle Tan's taxi)
const FARES = [
  { dest: 'temple', place: opt('佛牙寺', 'fó yá sì', 'Buddha Tooth Relic Temple'), who: 'An auntie with temple flowers' },
  { dest: 'maxwell', place: opt('麦士威', 'mài shì wēi', 'Maxwell Food Centre'), who: 'A hungry office worker' },
  { dest: 'pagoda', place: opt('宝塔街', 'bǎo tǎ jiē', 'Pagoda Street') , who: 'A tourist with a camera' },
];
const whereAsk = (k: number) => {
  const f = FARES[k];
  const others = FARES.filter((_, i) => i !== k).map((x) => x.place);
  return mk('m-fare', '载客 · Where to?', `${f.who} gets in. Where do they want to go?`, f.place, others, {
    optionLang: 'english',
    tests: ['去', f.place.hanzi],
    hint: `去 qù + a place = "go to". Listen for the place: ${f.place.hanzi} ${f.place.pinyin}.`,
    line: L(f.who, `安哥，去${f.place.hanzi}！`, `ān gē, qù ${f.place.pinyin}!`, `Uncle, to ${f.place.english}!`, false),
  });
};

const taxi: MissionDef = {
  id: 'taxi',
  cn: '载客',
  py: 'zài kè',
  title: 'Taxi fares',
  blurb: "Uncle Tan lends you his blue ComfortDelGro taxi. Pick up two fares: understand where they're going, then drive.",
  glyph: '德',
  giver: 'Uncle Tan',
  startSpot: 'car-blue-taxi',
  radius: 5,
  needs: ['qu'],
  unlockHint: 'Learn 去 from Uncle Tan',
  teach: ['qu', 'foyasi', 'maishiwei', 'st-pagoda-street', 'ange', 'daole', 'deshi'],
  reward: { cash: 40, face: 0.08, xp: 40, badge: 'zaike' },
  asks: () => FARES.map((_, k) => whereAsk(k)),
  async run(ctx) {
    const blue = () => ctx.host.spotXZ('car-blue-taxi');
    if (!ctx.host.tel().isDriving) {
      const p = blue();
      ctx.objective('Get in the taxi · 德士 (F)', p ? { ...p, caption: '德士' } : null, '德士');
      if (!(await ctx.until(() => ctx.host.tel().isDriving, 120000))) ctx.fail('The taxi stayed parked. Get in with F next time.');
    }
    // Two fares, in an order that sends you somewhere you are not.
    const near = (d: string) => {
      const t = ctx.host.tel();
      const p = ctx.host.spotXZ(d === 'temple' ? 'landmark-temple' : d === 'pagoda' ? 'landmark-pagoda' : 'stall-tiantian');
      return p ? Math.hypot(p.x - t.x, p.z - t.z) < 80 : false;
    };
    const order = [0, 1, 2].filter((k) => !near(FARES[k].dest));
    const picks = (order.length >= 2 ? order : [0, 1]).slice(0, 2);
    for (const k of picks) {
      ctx.objective('A passenger is waving: pull over', null);
      ctx.host.stopCar();
      await ctx.sleep(600);
      await ctx.ask(whereAsk(k));
      const f = FARES[k];
      await ctx.line(L(f.who, `对，去${f.place.hanzi}。谢谢安哥！`, `duì, qù ${f.place.pinyin}. xiè xie ān gē!`, `Yes, to ${f.place.english}. Thanks, uncle!`));
      ctx.objective('', null);
      let result: boolean | null = null;
      if (!ctx.host.fare(f.dest, (ok) => (result = ok))) ctx.fail('No fare could start. Get back in the taxi and try again.');
      await ctx.until(() => result !== null, 240000);
      if (result !== true) ctx.fail('The passenger got out before the ride was done.');
      // Stop the car before the passenger speaks: a mission line freezes input.
      ctx.host.stopCar();
      await ctx.sleep(400);
      await ctx.line(L(f.who, '到了！谢谢！', 'dào le! xiè xie!', "We're here! Thank you!"));
    }
  },
};

// ---------------------------------------------------------------- 3. Read the bus number (stop 05069)
// Services and destinations as the game's buses show them (src/game/transit.ts CHINATOWN_ROUTES).
const ROUTES = [
  { no: '80', dest: 'HARBOURFRONT INT', hz: '八十号', py: 'bā shí hào' },
  { no: '61', dest: 'BT BATOK INT', hz: '六十一号', py: 'liù shí yī hào' },
  { no: '197', dest: 'JURONG EAST INT', hz: '一百九十七号', py: 'yì bǎi jiǔ shí qī hào' },
  { no: '961', dest: 'WOODLANDS INT', hz: '九百六十一号', py: 'jiǔ bǎi liù shí yī hào' },
];
const AUNTIE_BUS = 'Auntie Koh';
const num = (hz: string, py: string, n: string) => opt(hz, py, `bus ${n}`);
const routeAsk = () =>
  mk('m-route', '坐巴士 · Read the board', 'Read the stop\'s board. Which bus goes to 港湾 HarbourFront?', num('八十号', 'bā shí hào', '80'), [num('十八号', 'shí bā hào', '18'), num('六十一号', 'liù shí yī hào', '61'), num('九百六十一号', 'jiǔ bǎi liù shí yī hào', '961')], {
    optionLang: 'both',
    sayable: true,
    board: { kind: 'route', stop: '05069 Opp Sri Mariamman Tp', rows: ROUTES.map((r) => ({ no: r.no, dest: r.dest })) },
    tests: ['八十号'],
    hint: '八十 is 8 × 10 = 80. 十八 is 10 + 8 = 18: the order matters.',
    line: L(AUNTIE_BUS, '年轻人，我的眼睛不好。去港湾，坐几号巴士？', 'nián qīng rén, wǒ de yǎn jing bù hǎo. qù gǎng wān, zuò jǐ hào bā shì?', "Young one, my eyes aren't good. Which bus goes to HarbourFront?"),
  });
const ledAsk = (no: '961' | '80') => {
  const r = ROUTES.find((x) => x.no === no)!;
  const wrong = no === '961' ? [num('九十六号', 'jiǔ shí liù hào', '96'), num('六十一号', 'liù shí yī hào', '61'), num('一百九十七号', 'yì bǎi jiǔ shí qī hào', '197')] : [num('十八号', 'shí bā hào', '18'), num('八百号', 'bā bǎi hào', '800'), num('六十一号', 'liù shí yī hào', '61')];
  return mk(`m-led-${no}`, '坐巴士 · A bus pulls in', 'Read the number on the front of the bus:', num(r.hz, r.py, r.no), wrong, {
    optionLang: 'both',
    sayable: true,
    board: { kind: 'led', no: r.no, dest: r.dest },
    tests: [r.hz],
    hint: no === '961' ? '九百 is 900, 六十 is 60, 一 is 1: 九百六十一.' : '八十 is 8 × 10 = 80.',
    line: L(AUNTIE_BUS, '巴士来了！这是几号？', 'bā shì lái le! zhè shì jǐ hào?', "A bus is coming! What number is it?"),
  });
};
const bus: MissionDef = {
  id: 'bus',
  cn: '坐巴士',
  py: 'zuò bā shì',
  title: 'Read the bus number',
  blurb: 'Auntie Koh at bus stop 05069 cannot read the numbers any more. Find her bus to HarbourFront.',
  glyph: '巴',
  giver: 'Auntie Koh',
  startSpot: 'npc-bus-auntie',
  radius: 4.5,
  needs: ['nihao', 'zaijian'],
  unlockHint: 'Say goodbye (再见) to Uncle Tan at his bus stop',
  teach: ['bashi', 'hao-number', 'ji-howmany', 'jihao', 'gangwan', 'n1', 'n6', 'n7', 'n8', 'n9', 'n10', 'n100', 'bus80', 'bus961'],
  reward: { cash: 25, face: 0.1, xp: 30, badge: 'zuobashi' },
  asks: () => [routeAsk(), ledAsk('961'), ledAsk('80')],
  async run(ctx) {
    await ctx.ask(routeAsk());
    await ctx.line(L(AUNTIE_BUS, '八十号，好。帮我看着！', 'bā shí hào, hǎo. bāng wǒ kàn zhe!', 'Number 80, good. Keep an eye out for me!'));
    await ctx.sleep(900);
    await ctx.ask(ledAsk('961'));
    await ctx.line(L(AUNTIE_BUS, '九百六十一号？不是我的。', 'jiǔ bǎi liù shí yī hào? bú shì wǒ de.', "961? That's not mine."));
    await ctx.sleep(900);
    await ctx.ask(ledAsk('80'));
    ctx.host.react('npc-bus-auntie', 'wave', 3000);
    await ctx.line(L(AUNTIE_BUS, '八十号！是我的巴士！谢谢你，年轻人！', 'bā shí hào! shì wǒ de bā shì! xiè xie nǐ, nián qīng rén!', "Number 80! That's my bus! Thank you, young one!"));
  },
};

// ---------------------------------------------------------------- 4. Ask the price and haggle (Pagoda St)
const SIEW = 'Auntie Siew';
const howMuchAsk = () => {
  const right = opt('这个多少钱？', 'zhè ge duō shao qián?', 'How much is this one?');
  const where = opt('这个太贵了！', 'zhè ge tài guì le!', 'This one is too expensive!');
  const want = opt('多少钱？十块！', 'duō shao qián? shí kuài!', 'How much? Ten dollars!');
  const hi = opt('这个便宜一点！', 'zhè ge pián yi yì diǎn!', 'This one, a bit cheaper!');
  return mk('m-howmuch', '还价 · Ask the price', 'You pick up a red lantern fridge magnet. Ask the price:', right, [where, want, hi], {
    optionLang: 'both',
    sayable: true,
    tests: ['这个', '多少钱'],
    hint: '这个 zhè ge "this one" + 多少钱 duō shao qián "how much money".',
    line: L(SIEW, '来来来，看看！纪念品，磁铁，都有！', 'lái lái lái, kàn kan! jì niàn pǐn, cí tiě, dōu yǒu!', 'Come, come, have a look! Souvenirs, magnets, I have it all!'),
    replies: [
      [where, L(SIEW, '太贵？你还不知道多少钱啦！', 'tài guì? nǐ hái bù zhī dao duō shao qián la!', "Too expensive? You don't even know the price yet!")],
      [want, L(SIEW, '十块？是我说多少钱啦！', 'shí kuài? shì wǒ shuō duō shao qián la!', "Ten dollars? I'm the one who says the price!")],
      [hi, L(SIEW, '先问多少钱啦！', 'xiān wèn duō shao qián la!', 'Ask the price first!')],
    ],
  });
};
const priceAsk = () =>
  mk('m-price', '还价 · How much?', 'How much did she say?', opt('二十块', 'èr shí kuài', '$20'), [opt('十二块', 'shí èr kuài', '$12'), opt('二十五块', 'èr shí wǔ kuài', '$25'), opt('五块', 'wǔ kuài', '$5')], {
    optionLang: 'english',
    audio: '二十块',
    tests: ['二十块'],
    hint: '二十 is 2 × 10 = 20; 十二 is 10 + 2 = 12. Listen again (R).',
    line: L(SIEW, '这个？二十块！', 'zhè ge? èr shí kuài!', 'This one? Twenty dollars!', false),
  });
const haggleAsk = () => {
  const right = opt('太贵了！便宜一点！', 'tài guì le! pián yi yì diǎn!', 'Too expensive! A bit cheaper!');
  const great = opt('太便宜了！贵一点！', 'tài pián yi le! guì yì diǎn!', 'Too cheap! A bit dearer!');
  const cheap = opt('太便宜了！', 'tài pián yi le!', 'Too cheap!');
  const tasty = opt('这个磁铁多少钱？', 'zhè ge cí tiě duō shao qián?', 'How much is this magnet?');
  return mk('m-haggle', '还价 · Haggle', 'Twenty dollars for a fridge magnet? Haggle:', right, [great, cheap, tasty], {
    optionLang: 'both',
    sayable: true,
    tests: ['太贵了', '便宜一点'],
    hint: '太贵了 tài guì le "too expensive!", then 便宜一点 pián yi yì diǎn "a bit cheaper".',
    replies: [
      [great, L(SIEW, '贵一点？好啊，三十块！哈哈，你说反了！', 'guì yì diǎn? hǎo a, sān shí kuài! hā hā, nǐ shuō fǎn le!', 'Dearer? Sure, thirty! Haha, you said it backwards!')],
      [cheap, L(SIEW, '太便宜？哈哈，那三十块！', 'tài pián yi? hā hā, nà sān shí kuài!', 'Too cheap? Haha, then thirty!')],
      [tasty, L(SIEW, '我说了，二十块啦！', 'wǒ shuō le, èr shí kuài la!', 'I told you, twenty dollars!')],
    ],
  });
};
const payDealAsk = () =>
  mk('m-paydeal', '还价 · Pay', 'Pay what you agreed:', opt('十五块', 'shí wǔ kuài', '$15'), [opt('五十块', 'wǔ shí kuài', '$50'), opt('五块', 'wǔ kuài', '$5'), opt('二十五块', 'èr shí wǔ kuài', '$25')], {
    optionLang: 'english',
    board: { kind: 'notes' },
    audio: '十五块',
    tests: ['十五块'],
    hint: '十五 is 10 + 5 = 15. 五十 is 5 × 10 = 50.',
    line: L(SIEW, '好啦好啦，十五块！', 'hǎo la hǎo la, shí wǔ kuài!', 'Fine, fine, fifteen dollars!', false),
  });
const haggle: MissionDef = {
  id: 'haggle',
  cn: '还价',
  py: 'huán jià',
  title: 'Ask the price',
  blurb: 'Auntie Siew sells magnets on Pagoda Street, and her first price is never her last.',
  glyph: '价',
  giver: 'Auntie Siew',
  startSpot: 'npc-souvenir-auntie',
  radius: 4.5,
  needs: ['duoshaoqian'],
  unlockHint: 'Buy bak kwa from Uncle Lim (多少钱)',
  teach: ['zhege', 'duoshaoqian', 'citie', 'n2', 'n5', 'n10', 'kuai', 'tai', 'gui', 'le', 'taiguile', 'pianyi', 'yidian', 'pianyiyidian'],
  reward: { cash: 25, face: 0.1, xp: 35, badge: 'huanjia' },
  asks: () => [howMuchAsk(), priceAsk(), haggleAsk(), payDealAsk()],
  async run(ctx) {
    await ctx.ask(howMuchAsk());
    await ctx.ask(priceAsk());
    await ctx.ask(haggleAsk());
    ctx.host.react('npc-souvenir-auntie', 'laugh', 2400);
    await ctx.ask(payDealAsk());
    ctx.bonus('Haggled $5 off', 5);
    await ctx.line(L(SIEW, '你很会讲价嘛！下次再来！', 'nǐ hěn huì jiǎng jià ma! xià cì zài lái!', 'You really know how to haggle! Come again!'));
  },
};

// ---------------------------------------------------------------- 5. Lost tourist: walk him to the temple
const WANG = 'Mr Wang';
const TEMPLE: Pt = { x: -6.5, z: 42.0 };
const DIRS = [opt('左转', 'zuǒ zhuǎn', 'turn left'), opt('右转', 'yòu zhuǎn', 'turn right'), opt('直走', 'zhí zǒu', 'go straight')];
/** Which way the target lies from where you face: + = left (x is west, z north; forward = (sin yaw, cos yaw)). */
export function dirTo(from: Pt, yaw: number, to: Pt): { want: 0 | 1 | 2; alsoOk: (0 | 1 | 2)[]; deg: number } {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const lx = Math.cos(yaw), lz = -Math.sin(yaw);
  const dx = to.x - from.x, dz = to.z - from.z;
  const deg = (Math.atan2(dx * lx + dz * lz, dx * fx + dz * fz) * 180) / Math.PI;
  const a = Math.abs(deg);
  const side: 0 | 1 = deg > 0 ? 0 : 1;
  if (a < 30) return { want: 2, alsoOk: a > 20 ? [side] : [], deg };
  return { want: side, alsoOk: a < 40 ? [2] : [], deg };
}
const destAsk = () =>
  mk('m-dest', '带路 · Lost tourist', 'Where does Mr Wang want to go?', opt('佛牙寺', 'fó yá sì', 'Buddha Tooth Relic Temple'), [opt('麦士威', 'mài shì wēi', 'Maxwell Food Centre'), opt('宝塔街', 'bǎo tǎ jiē', 'Pagoda Street')], {
    optionLang: 'english',
    tests: ['佛牙寺'],
    hint: '佛牙寺 fó yá sì: Buddha (佛) + tooth (牙) + temple (寺).',
    line: L(WANG, '请问，佛牙寺怎么走？', 'qǐng wèn, fó yá sì zěn me zǒu?', 'Excuse me, how do I get to the Buddha Tooth Relic Temple?', false),
  });
const wayAsk = (want: 0 | 1 | 2, alsoOk: (0 | 1 | 2)[] = [], first = true) => {
  const others = DIRS.filter((_, i) => i !== want && !alsoOk.includes(i as 0 | 1 | 2));
  return mk(first ? 'm-way' : 'm-way2', '带路 · Which way?', first ? 'Look at your minimap: from where you are facing, which way is the temple?' : 'Mr Wang asks again. From where you face now, which way?', DIRS[want], others, {
    alsoRight: alsoOk.map((i) => DIRS[i]),
    optionLang: 'both',
    sayable: true,
    tests: [DIRS[want].hanzi],
    hint: '左 zuǒ left, 右 yòu right, 直走 zhí zǒu straight on. The 佛 marker on your minimap shows where the temple is.',
    line: first ? L(WANG, '往哪边走？', 'wǎng nǎ biān zǒu?', 'Which way do I go?') : L(WANG, '然后呢？', 'rán hòu ne?', 'And then?'),
  });
};
const tourist: MissionDef = {
  id: 'tourist',
  cn: '带路',
  py: 'dài lù',
  title: 'Lost tourist',
  blurb: 'Mr Wang is turned around on Smith Street with a paper map. Tell him the way, then walk him there.',
  glyph: '路',
  giver: 'Mr Wang',
  startSpot: 'npc-lost-tourist',
  radius: 4.5,
  needs: ['zainali'],
  unlockHint: 'Ask a passer-by the way (在哪里)',
  teach: ['qingwen', 'foyasi', 'maishiwei', 'st-pagoda-street', 'zenmezou', 'zuozhuan', 'youzhuan', 'zhizou', 'daole'],
  reward: { cash: 30, face: 0.12, xp: 35, badge: 'dailu' },
  asks: () => [destAsk(), wayAsk(0), wayAsk(1), wayAsk(2), wayAsk(2, [0]), wayAsk(1, [2], false)],
  async run(ctx) {
    await ctx.ask(destAsk());
    const target = () => ctx.host.spotXZ('landmark-temple') ?? TEMPLE;
    const mark = () => ({ ...target(), caption: '佛牙寺' });
    ctx.objective('Show Mr Wang the way to 佛牙寺', mark(), '佛牙寺');
    const askWay = async (first: boolean) => {
      const t = ctx.host.tel();
      const d = dirTo(t, t.yaw, target());
      await ctx.ask(wayAsk(d.want, d.alsoOk, first));
    };
    await askWay(true);
    await ctx.line(L(WANG, '好，你带我去吧！', 'hǎo, nǐ dài wǒ qù ba!', 'OK, lead the way!'));
    ctx.host.follow('npc-lost-tourist');
    ctx.objective('Walk Mr Wang to 佛牙寺 (he follows you)', mark(), '佛牙寺');
    const dist = () => {
      const t = ctx.host.tel();
      const p = target();
      return Math.hypot(p.x - t.x, p.z - t.z);
    };
    const start = dist();
    // Halfway there he checks again.
    const half = await ctx.until(() => dist() < Math.max(22, start * 0.55) && !ctx.host.tel().isDriving, 240000);
    if (!half) {
      ctx.host.follow(null);
      ctx.fail('Mr Wang got tired of waiting and asked someone else.');
    }
    if (dist() > 22) {
      ctx.objective('', null);
      await askWay(false);
      ctx.objective('Walk Mr Wang to 佛牙寺 (he follows you)', mark(), '佛牙寺');
    }
    const there = await ctx.until(() => dist() < 16, 240000);
    ctx.host.follow(null);
    if (!there) ctx.fail('Mr Wang got tired of waiting and asked someone else.');
    ctx.objective('', null);
    ctx.host.react('npc-lost-tourist', 'wave', 3000);
    await ctx.line(L(WANG, '到了！佛牙寺好漂亮！太谢谢你了！', 'dào le! fó yá sì hǎo piào liang! tài xiè xie nǐ le!', "We're here! The temple is beautiful! Thank you so much!"));
  },
};

// ---------------------------------------------------------------- 6. Police chase: understand the callouts
export const CALLOUTS = {
  stop: { hz: '停车！', py: 'tíng chē!', en: 'Stop the car!' },
  out: { hz: '下车！', py: 'xià chē!', en: 'Get out of the car!' },
};
/** The callouts are tests of understanding (you act on them), so they go through the gate too. */
export const calloutGate = (k: keyof typeof CALLOUTS): QuizDef => ({ id: `m-callout-${k}`, title: '', prompt: '', options: [opt(CALLOUTS[k].hz, CALLOUTS[k].py, CALLOUTS[k].en)], correctIndex: 0, tests: [k === 'stop' ? '停车' : '下车'] });
// The officer's question, with options from the mission's own words (QUIZZES.police has untaught ones).
const policeAsk = (): QuizDef => {
  const sorry = opt('对不起', 'duì bu qǐ', 'sorry');
  const police = opt('警察', 'jǐng chá', 'police');
  const car = opt('警车', 'jǐng chē', 'police car');
  const stop = opt('停车', 'tíng chē', 'stop the car');
  const out = opt('下车', 'xià chē', 'get out of the car');
  const q =
    Math.random() < 0.5
      ? mk('police', '警察 · Police stop!', 'The officer is waiting. How do you say sorry?', sorry, [police, stop, out], { tests: ['对不起'], hint: '' })
      : mk('police', '警察 · Police stop!', 'Who just pulled you over? Which word means police (the officer)?', police, [car, sorry, out], { tests: ['警察'], hint: '' });
  return { ...q, timeLimit: undefined, stakes: 'Right first time: a warning. Needed help: a $20 ticket too' };
};

const chase: MissionDef = {
  id: 'chase',
  cn: '听懂',
  py: 'tīng dǒng',
  title: 'Police chase',
  blurb: 'Take the red saloon on Sago Street for a fast spin. The Singapore Police will shout at you in Mandarin: understand them and do what they say for a bonus.',
  glyph: '警',
  giver: 'The red saloon',
  startSpot: 'car-red-gt',
  radius: 5,
  needs: ['che', 'xiache'],
  unlockHint: 'Drive a car (车) and pull a driver out (下车)',
  teach: ['jingcha', 'jingche', 'tingche', 'xiache', 'duibuqi'],
  reward: { cash: 35, face: 0.06, xp: 45, badge: 'tingdong' },
  asks: () => [calloutGate('stop'), calloutGate('out'), ...Array.from({ length: 6 }, policeAsk)],
  async run(ctx) {
    const h = ctx.host;
    const car = () => h.spotXZ('car-red-gt');
    if (!h.tel().isDriving) {
      const p = car();
      ctx.objective('Get in the red saloon (F)', p ? { ...p, caption: '车' } : null, '车');
      if (!(await ctx.until(() => h.tel().isDriving, 120000))) ctx.fail('You never got in. The red saloon is still on Sago Street.');
    }
    ctx.objective('Floor it: get up to 60 km/h', null);
    let fastSince = 0;
    await ctx.until(() => {
      const t = h.tel();
      if (t.speedKmh >= 58) fastSince ||= performance.now();
      else fastSince = 0;
      return Boolean(fastSince && performance.now() - fastSince > 700);
    }, 90000);
    h.wanted(Math.max(2, h.stars()), 'Speeding through Chinatown!');
    ctx.objective('The police are coming. Listen to them!', null);
    await ctx.until(() => h.policeNear(55), 25000);
    // 停车: stop the car. Understanding it the first time pays a bonus.
    let stopped = false;
    let stopRounds = 0;
    for (let round = 0; round < 3 && !stopped; round++) {
      stopRounds = round + 1;
      if (h.stars() === 0) break;
      const help = round > 0;
      ctx.callout({ ...CALLOUTS.stop, showEn: help, note: help ? 'Stop the car: brake (S) and stay still' : '警察 on the loudspeaker' });
      h.play(CALLOUTS.stop.hz, CALLOUTS.stop.py);
      stopped = await ctx.until(() => h.tel().speedKmh < 3 || ctx.busted(), 12000);
      if (stopped && !help) ctx.bonus('Understood 停车', 30);
    }
    ctx.callout(null);
    if (stopRounds) ctx.heard('停车', stopped && stopRounds === 1);
    if (!stopped || h.stars() === 0) {
      // You got away: still a pass, the callouts are on the summary.
      if (h.stars() > 0) {
        ctx.objective('Lose the police (stay out of sight)', null);
        await ctx.until(() => h.stars() === 0, 120000);
      }
      ctx.objective('', null);
      await ctx.line(L('警察 Police (radio)', '他跑了！下次再抓他！', 'tā pǎo le! xià cì zài zhuā tā!', "He got away! We'll get him next time!"));
      return;
    }
    // 下车: get out.
    let out = false;
    for (let round = 0; round < 2 && !out; round++) {
      const help = round > 0;
      ctx.callout({ ...CALLOUTS.out, showEn: help, note: help ? 'Get out of the car: press F' : '警察 at your window' });
      h.play(CALLOUTS.out.hz, CALLOUTS.out.py);
      out = await ctx.until(() => !h.tel().isDriving, 12000);
      if (out && !help) ctx.bonus('Understood 下车', 30);
      if (out || round === 1) ctx.heard('下车', out && !help);
    }
    ctx.callout(null);
    ctx.objective('', null);
    await ctx.line(L('警察 Police', '你知道你开得太快了吗？', 'nǐ zhī dao nǐ kāi de tài kuài le ma?', 'Do you know you were driving too fast?'));
    const r = await ctx.ask({ ...(policeAsk() as AskDef), hint: '对不起 duìbuqǐ is "sorry"; 警察 jǐngchá is "police".' });
    // Kind either way: a warning. Needing help costs a small ticket, never the car.
    h.resolveBusted(true);
    if (!r.firstTry) ctx.bonus('Ticket (needed help)', -20);
    await ctx.line(
      r.firstTry
        ? L('警察 Police', '好。这次警告你，下次小心开车！', 'hǎo. zhè cì jǐng gào nǐ, xià cì xiǎo xīn kāi chē!', 'OK. A warning this time. Drive carefully next time!')
        : L('警察 Police', '好，罚款二十块。下次小心开车！', 'hǎo, fá kuǎn èr shí kuài. xià cì xiǎo xīn kāi chē!', 'OK, a twenty-dollar fine. Drive carefully next time!')
    );
  },
};

// + the ordering scenes at the walk-in interiors (Ya Kun, Tong Ah, Lim Chee Guan, the medical hall, Giftmaster, 7-Eleven)
// + the six chapters of the 红乐 storyline (src/story/missions.ts), unlocked after the basics and chicken rice
export const MISSIONS: MissionDef[] = [chickenRice, taxi, bus, haggle, tourist, chase, ...INTERIOR_MISSIONS, ...STORY_MISSIONS];
export const MISSION_BY_ID: Record<string, MissionDef> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export type { MissionCtx };
