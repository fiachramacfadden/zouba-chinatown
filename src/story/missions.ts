// 红乐 · "State Secrets & Air Fryers": the six story missions (design: docs/story/HONGLE.md).
// They run on the side-mission runner (src/missions/runner.ts) exactly like the other missions: an intro
// card teaches every word first, every ask goes through the quiz gate, wrong answers get an in-character
// reply and a hint (the answer after three tries), and speaking is always optional (hold T).
// While you drive (M5) nothing pops up: 红乐's radio lines are heard, not shown, and understanding is
// measured by what you do. Missed lines are replayed with subtitles once the van is parked.
// Every polite refusal of a "state secret" is counted (storyState) and quoted back in the finale.
// Simplified Chinese as used in Singapore; pinyin one syllable per character, as in the lexicon.
import type { QuizDef, QuizOption } from '../game/progression';
import type { AskDef, Line, MissionCtx, MissionDef, MissionNotice } from '../missions/types';
import { opt } from '../missions/types';
import { toLocal } from '../interiors/registry';
import {
  AMOY_ENTRY,
  AMOY_FC,
  ANN_SIANG_HILL,
  CRATE_CP,
  DC1_ARRIVE,
  DC1_DOOR,
  DC1_DOORS_S,
  DC1_FRAME,
  DC1_HALL,
  DC1_PARTITION_T,
  FINALE_SPOT,
  LANTERN_RIGHT,
  LANTERNS,
  OFFICE_ARRIVE,
  OFFICE_FRAME,
  OFFICE_HONGLE,
  OFFICE_LIFT,
  ROUTE,
  SATAY,
  SWEE_DOOR,
  dc1At,
  officeAt,
  roomYaw,
  type LanternId,
  type P,
} from './places';
import { DC1_EXIT, DC1_RIGHT_DOOR, DC1_SIGNS } from './rooms';
import { countSay, storyState } from './state';
import { storyWorld } from './world';

// ---------------------------------------------------------------- helpers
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
  return { id, title, prompt, options, correctIndex: options.indexOf(right), accept: alsoRight.map((o) => options.indexOf(o)), replies: rep, ...rest };
}

const L = (who: string, hz: string, py: string, en: string, showEn = true): Line => ({ who, hz, py, en, showEn });
const HL = '红乐 Hóng Lè';
const HL_TEXT = '红乐 · 短信 text';
const HL_RADIO = '红乐 · 对讲机 radio';
const NPC = 'npc-hongle';

/** The refusals that count for 红乐's score (and the ask they were given in). */
const REFUSALS = ['这个不能说', '不方便说', '以后再说吧', '不太清楚'];
async function secret(ctx: MissionCtx, where: string, a: AskDef) {
  const r = await ctx.ask(a);
  const said = a.options[r.index]?.hanzi.replace(/[！。？，]/g, '') ?? '';
  if (REFUSALS.some((x) => said.startsWith(x))) storyState.refuse(where);
  return r;
}

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
const here = (ctx: MissionCtx): P => {
  const t = ctx.host.tel();
  return { x: t.x, z: t.z };
};
/** walk (or drive) to a point; false on timeout */
const reach = (ctx: MissionCtx, p: P, r: number, ms = 240000) => ctx.until(() => dist(here(ctx), p) < r, ms);
/** 红乐 goes home to Amoy Street Food Centre between scenes */
const homeHongle = () => storyWorld.placeNpc(NPC, AMOY_FC, 0.2);

// ---------------------------------------------------------------- the notice (before Mission 1)
export const FICTION_NOTICE: MissionNotice = {
  title: 'This is a work of fiction and parody.',
  body: [
    '红乐, Megaswee Pte Ltd, and every person, company, deal, crate and air fryer in this story are invented. The story does not depict real events, real companies or real people, and it makes no claim about anyone’s conduct. Any resemblance to real persons or businesses is coincidental, and any resemblance to the news is satire.',
    'The streets are real; the spies are not. Please do not try to buy ten thousand air fryers.',
  ],
  cn: '本故事纯属虚构，是一部讽刺喜剧。人物、公司和事件都是编的。',
  py: 'běn gù shi chún shǔ xū gòu, shì yí bù fěng cì xǐ jù. rén wù, gōng sī hé shì jiàn dōu shì biān de.',
};

// ================================================================ M1 幸会 · The Business Card
const m1Greet = () => {
  const right = opt('幸会幸会！', 'xìng huì xìng huì!', 'A pleasure to meet you!');
  const polite = opt('您好！', 'nín hǎo!', 'Hello! (polite)');
  const casual = opt('你好！', 'nǐ hǎo!', 'Hi!');
  const bye = opt('再见！', 'zài jiàn!', 'Goodbye!');
  return mk('h1-greet', '幸会 · First meeting', 'She holds out her card with both hands. Answer formally:', right, [casual, bye], {
    alsoRight: [polite],
    optionLang: 'both',
    sayable: true,
    tests: ['幸会'],
    hint: '幸会 xìng huì: the formal "pleasure to meet you" for a first business meeting. 您好 is polite too.',
    line: L(HL, '您好。我是红乐，Megaswee的老板。这是我的名片。', 'nín hǎo. wǒ shì hóng lè, Megaswee de lǎo bǎn. zhè shì wǒ de míng piàn.', "Hello. I'm Hong Le, Megaswee's boss. This is my card."),
    replies: [
      [casual, L(HL, '你好？……我们刚认识。用"您"吧。', 'nǐ hǎo? … wǒ men gāng rèn shi. yòng "nín" ba.', 'Hi? … We have only just met. Use 您.')],
      [bye, L(HL, '再见？我还没说完。', 'zài jiàn? wǒ hái méi shuō wán.', "Goodbye? I haven't finished.")],
      [polite, L(HL, '您好。很好。', 'nín hǎo. hěn hǎo.', 'Hello. Very good.')],
    ],
  });
};
const m1Surname = () =>
  mk('h1-surname', '您贵姓 · Her question', 'What is she asking you?', opt('您贵姓', 'nín guì xìng', 'your surname? (polite)'), [opt('你是做什么的', 'nǐ shì zuò shén me de', 'what do you do?'), opt('这是我的名片', 'zhè shì wǒ de míng piàn', 'this is my card')], {
    optionLang: 'english',
    tests: ['您贵姓'],
    hint: '您 polite "you" + 贵 honourable + 姓 surname: "your honourable surname?"',
    line: L(HL, '您贵姓？', 'nín guì xìng?', 'Your surname?', false),
  });
const m1Answer = () => {
  const right = opt('我姓……', 'wǒ xìng……', 'My surname is… (say yours)');
  const echo = opt('您贵姓？', 'nín guì xìng?', 'Your surname?');
  const job = opt('我是做空气炸锅的。', 'wǒ shì zuò kōng qì zhá guō de.', "I'm in the air-fryer business.");
  return mk('h1-xing', '我姓 · Your surname', 'Tell her your surname:', right, [echo, job], {
    optionLang: 'both',
    sayable: true,
    tests: ['我姓'],
    hint: '我姓 + your surname. Never 我贵姓: the 贵 is only for other people.',
    replies: [
      [echo, L(HL, '我问你啦。', 'wǒ wèn nǐ la.', "I'm asking YOU.")],
      [job, L(HL, '好，可是你姓什么？', 'hǎo, kě shì nǐ xìng shén me?', 'Fine, but what is your surname?')],
    ],
  });
};
const m1Job = () => {
  const right = opt('我是做空气炸锅的。', 'wǒ shì zuò kōng qì zhá guō de.', "I'm in the air-fryer business.");
  const boss = opt('我是老板。', 'wǒ shì lǎo bǎn.', "I'm the boss.");
  const hi = opt('幸会幸会！', 'xìng huì xìng huì!', 'A pleasure to meet you!');
  return mk('h1-job', '是做…的 · Your cover', 'Give her your cover story:', right, [boss, hi], {
    optionLang: 'both',
    sayable: true,
    tests: ['我是做空气炸锅的'],
    hint: '是做 + product + 的 = "I deal in…". Your cover: 空气炸锅, air fryers.',
    line: L(HL, '你是做什么的？', 'nǐ shì zuò shén me de?', 'What do you do?', false),
    replies: [
      [boss, L(HL, '不，我是老板。', 'bù, wǒ shì lǎo bǎn.', "No. I'm the boss.")],
      [hi, L(HL, '我们已经幸会过了。', 'wǒ men yǐ jīng xìng huì guo le.', 'We have already had the pleasure.')],
    ],
  });
};
const m1Uncle = () => {
  const right = opt('你好！', 'nǐ hǎo!', 'Hi!');
  const polite = opt('您好！', 'nín hǎo!', 'Hello! (polite)');
  const formal = opt('幸会幸会！', 'xìng huì xìng huì!', 'A pleasure to meet you! (formal)');
  return mk('h1-uncle', '👕 · The kopi uncle', 'The kopi uncle you see every morning waves at you. Greet him the everyday way:', right, [formal], {
    alsoRight: [polite],
    optionLang: 'both',
    sayable: true,
    tests: ['你好'],
    hint: '你好 is the everyday hello. 幸会 is for a first business meeting, not your kopi uncle.',
    line: L('Kopi uncle', '早！', 'zǎo!', 'Morning!'),
    replies: [
      [formal, L('Kopi uncle', '幸会？你今天怎么了？', 'xìng huì? nǐ jīn tiān zěn me le?', "幸会? What's got into you today?")],
      [polite, L('Kopi uncle', '哇，这么客气！', 'wā, zhè me kè qi!', 'Wah, so polite!')],
    ],
  });
};
const m1Secret = () => {
  const right = opt('这个不能说。', 'zhè ge bù néng shuō.', "I can't say.");
  const fryer = opt('空气炸锅！', 'kōng qì zhá guō!', 'Air fryers!');
  const bye = opt('再见！', 'zài jiàn!', 'Goodbye!');
  return mk('h1-secret', '国家机密 · State secret #1', 'A "state secret". Keep it, politely:', right, [fryer, bye], {
    optionLang: 'both',
    sayable: true,
    tests: ['这个不能说'],
    hint: '这个不能说: "this, (I) cannot say". The polite way to keep a secret.',
    line: L(HL, '最后一个问题。谁家的咖椰吐司最好吃？这是国家机密。', 'zuì hòu yí ge wèn tí. shéi jiā de kā yē tǔ sī zuì hǎo chī? zhè shì guó jiā jī mì.', "Last question. Whose kaya toast is the best? It's a state secret."),
    replies: [
      [fryer, L(HL, '空气炸锅做的吐司？……有意思。', 'kōng qì zhá guō zuò de tǔ sī? … yǒu yì si.', 'Toast from an air fryer? … Interesting.')],
      [bye, L(HL, '别走。还没说完。', 'bié zǒu. hái méi shuō wán.', "Don't go. I haven't finished.")],
    ],
  });
};
const m1Close = () => {
  const right = opt('合作愉快！', 'hé zuò yú kuài!', 'A pleasure doing business!');
  const hi = opt('你好！', 'nǐ hǎo!', 'Hi!');
  const what = opt('你是做什么的？', 'nǐ shì zuò shén me de?', 'What do you do?');
  return mk('h1-close', '合作愉快 · The deal', 'She offers her hand. Close the deal:', right, [hi, what], {
    optionLang: 'both',
    sayable: true,
    tests: ['合作愉快'],
    hint: '合作愉快 hé zuò yú kuài: "a pleasure doing business", said as you shake on it.',
    line: L(HL, '那么……合作愉快。', 'nà me … hé zuò yú kuài.', 'So … a pleasure doing business.'),
    replies: [
      [hi, L(HL, '……你好。合作愉快？', '… nǐ hǎo. hé zuò yú kuài?', '… Hi. A pleasure doing business?')],
      [what, L(HL, '我是老板。你忘了？', 'wǒ shì lǎo bǎn. nǐ wàng le?', "I'm the boss. Forgot already?")],
    ],
  });
};

/** Take her card with both hands: hold both Shift keys (a bow-off, never a gate). */
function bothHands(ms: number): Promise<boolean> {
  return new Promise((res) => {
    if (typeof window === 'undefined') return res(false);
    const down = new Set<string>();
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', kd, true);
      window.removeEventListener('keyup', ku, true);
      (window as unknown as { __storyBothHands?: () => void }).__storyBothHands = undefined;
      res(ok);
    };
    const kd = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') down.add(e.code);
      if (down.has('ShiftLeft') && down.has('ShiftRight')) finish(true);
    };
    const ku = (e: KeyboardEvent) => down.delete(e.code);
    window.addEventListener('keydown', kd, true);
    window.addEventListener('keyup', ku, true);
    (window as unknown as { __storyBothHands?: () => void }).__storyBothHands = () => finish(true);
    setTimeout(() => finish(false), ms);
  });
}

const m1: MissionDef = {
  id: 'hongle1',
  story: 1,
  cn: '幸会',
  py: 'xìng huì',
  title: 'The Business Card',
  blurb: 'A text: "听说你很会开车。" (I hear you are a good driver.) Meet 红乐, founder of Megaswee, at Amoy Street Food Centre. Formal Mandarin, a two-handed card, and your cover story.',
  glyph: '红',
  giver: '红乐 Hóng Lè',
  startSpot: NPC,
  radius: 5,
  needs: ['nihao', 'zaijian', 'diancai'],
  unlockHint: 'Learn 你好 and 再见, and order chicken rice (点菜)',
  teach: ['nin', 'ninhao', 'nihao', 'wo', 'shi', 'xinghui', 'mingpian', 'zheshiwodemingpian', 'ninguixing', 'woxing', 'nishizuoshenmede', 'woshizuokongqizhaguode', 'kongqizhaguo', 'laoban', 'zhegebunengshuo', 'hezuoyukuai'],
  reward: { cash: 60, face: 0.1, xp: 50, badge: 'xinghui' },
  notice: FICTION_NOTICE,
  asks: () => [m1Greet(), m1Surname(), m1Answer(), m1Job(), m1Uncle(), m1Secret(), m1Close()],
  async run(ctx) {
    homeHongle();
    ctx.host.react(NPC, 'wave', 2500);
    await ctx.line(L(HL_TEXT, '听说你很会开车。', 'tīng shuō nǐ hěn huì kāi chē.', 'I hear you are a good driver.'));
    await ctx.ask(m1Greet());
    // the card bow-off: her card with both hands, yours with both hands (it is a used kopi receipt)
    ctx.objective('Take her card with both hands: hold both Shift keys', null, '名片');
    const both = await bothHands(9000);
    ctx.objective('', null);
    if (both) {
      ctx.bonus('Both hands', 10);
      await ctx.line(L(HL, '嗯。', 'èn.', 'Mm. (A small, approving nod.)'));
    } else await ctx.line(L(HL, '一只手？……好吧。', 'yì zhī shǒu? … hǎo ba.', 'One hand? … Fine. (Next time, both hands, card facing her.)'));
    await ctx.line(L('你 You', '这是我的名片。', 'zhè shì wǒ de míng piàn.', 'This is my card. (It is a used kopi receipt.)'));
    await ctx.line(L(HL, '……谢谢。', '… xiè xie.', '… Thank you. (She files it in her card case with perfect dignity.)'));
    await ctx.ask(m1Surname());
    await ctx.ask(m1Answer());
    await ctx.line(L(HL, '好。我叫你小走吧。', 'hǎo. wǒ jiào nǐ xiǎo zǒu ba.', 'Good. I will call you 小走, "Little Walk".'));
    await ctx.ask(m1Job());
    await ctx.line(L(HL, '空气炸锅？很好。我最喜欢……空气。', 'kōng qì zhá guō? hěn hǎo. wǒ zuì xǐ huan … kōng qì.', 'Air fryers? Excellent. I do love … air.'));
    await ctx.ask(m1Uncle());
    await secret(ctx, 'hongle1:kaya', m1Secret());
    await ctx.line(L(HL, '这个不能说……很好。很好。', 'zhè ge bù néng shuō … hěn hǎo. hěn hǎo.', '"I can\'t say" … Good. Very good.'));
    await ctx.ask(m1Close());
    await ctx.line(L(HL, '明天，我给你短信。', 'míng tiān, wǒ gěi nǐ duǎn xìn.', "Tomorrow, I'll text you."));
  },
};

// ================================================================ M2 暗号 · Password & Drop
const m2First = () => {
  const right = opt('今天的沙爹辣不辣？', 'jīn tiān de shā diē là bu là?', 'Is the satay spicy today?');
  const reply = opt('不辣，可是很贵。', 'bú là, kě shì hěn guì.', 'Not spicy, but expensive.');
  const order = opt('我要十串。', 'wǒ yào shí chuàn.', "I'd like ten sticks.");
  return mk('h2-first', '暗号 · Stall one', 'Stall one. Say the FIRST half of the password:', right, [reply, order], {
    optionLang: 'both',
    sayable: true,
    tests: ['今天的沙爹辣不辣'],
    hint: '辣不辣 "spicy-not-spicy?" is a question by itself, no 吗 needed.',
    replies: [
      [reply, L('Satay uncle', '啊？你说什么？', 'a? nǐ shuō shén me?', 'Huh? What are you on about?')],
      [order, L('Satay uncle', '好！十串！……啊，不是？', 'hǎo! shí chuàn! … a, bú shì?', 'OK! Ten sticks! … Oh, no?')],
    ],
  });
};
const m2Rain = () => {
  const right = opt('下雨，可是很热。', 'xià yǔ, kě shì hěn rè.', "It's raining, but it's hot.");
  const pw = opt('不辣，可是很贵。', 'bú là, kě shì hěn guì.', 'Not spicy, but expensive.');
  const spicy = opt('很辣！', 'hěn là!', 'Very spicy!');
  return mk('h2-rain', '可是 · Stall two', 'The satay auntie makes small talk. Answer with the same pattern: A, 可是 B.', right, [pw, spicy], {
    optionLang: 'both',
    sayable: true,
    tests: ['下雨', '可是很热'],
    hint: '下雨 "it is raining" + 可是 "but" + 很热 "hot". Singapore weather in one line.',
    line: L('Satay auntie', '今天下雨吗？', 'jīn tiān xià yǔ ma?', 'Is it raining today?', false),
    replies: [
      [pw, L('Satay auntie', '辣？我问下雨啦！', 'là? wǒ wèn xià yǔ la!', "Spicy? I asked about the rain!")],
      [spicy, L('Satay auntie', '很辣？天气很辣？', 'hěn là? tiān qì hěn là?', 'Spicy? The weather is spicy?')],
    ],
  });
};
const m2Contact = () => {
  const right = opt('不辣，可是很贵。', 'bú là, kě shì hěn guì.', 'Not spicy, but expensive.');
  const spicy = opt('很辣！', 'hěn là!', 'Very spicy!');
  const order = opt('我要十串。', 'wǒ yào shí chuàn.', "I'd like ten sticks.");
  return mk('h2-contact', '暗号 · Stall three', 'The third satay man says the first half. Give the set reply:', right, [spicy, order], {
    optionLang: 'both',
    sayable: true,
    tests: ['不辣', '可是很贵'],
    hint: '不辣 "not spicy", 可是 "but", 很贵 "expensive". 不 is said bú before the 4th tone of 辣.',
    line: L('Satay man', '今天的沙爹辣不辣？', 'jīn tiān de shā diē là bu là?', 'Is the satay spicy today?', false),
    replies: [
      [spicy, L('Satay man', '很辣？那你买别的吧。', 'hěn là? nà nǐ mǎi bié de ba.', 'Very spicy? Then buy something else.')],
      [order, L('Satay man', '十串？好……可是暗号呢？', 'shí chuàn? hǎo … kě shì àn hào ne?', 'Ten sticks? Sure … but the password?')],
    ],
  });
};
/** the note's words are tested by doing: walking to the right lantern (gate proof for the quiz gate) */
const lanternGate = (): QuizDef => ({ id: 'h2-lantern', title: '', prompt: '', options: [opt('左边第二个灯笼下面', 'zuǒ biān dì èr ge dēng long xià miàn', 'under the second lantern on the left')], correctIndex: 0, tests: ['左边', '第二个', '灯笼', '下面'] });
const m2Secret = () => {
  const right = opt('这个不能说。', 'zhè ge bù néng shuō.', "I can't say.");
  const lamp = opt('左边第二个。', 'zuǒ biān dì èr ge.', 'The second one on the left.');
  const dear = opt('很贵。', 'hěn guì.', 'Expensive.');
  return mk('h2-secret', '国家机密 · State secret #2', 'Another "state secret". Keep it:', right, [lamp, dear], {
    optionLang: 'both',
    sayable: true,
    tests: ['这个不能说'],
    hint: '这个不能说. The satay uncle would want you to.',
    line: L(HL, '沙爹叔叔的花生酱，几比几？这是国家机密。', 'shā diē shū shu de huā shēng jiàng, jǐ bǐ jǐ? zhè shì guó jiā jī mì.', "The satay uncle's peanut sauce: what's the ratio? It's a state secret."),
    replies: [
      [lamp, L(HL, '那是灯笼，不是花生酱。', 'nà shì dēng long, bú shì huā shēng jiàng.', "That's the lantern, not the peanut sauce.")],
      [dear, L(HL, '很贵？……也对。', 'hěn guì? … yě duì.', 'Expensive? … Also true.')],
    ],
  });
};

const m2: MissionDef = {
  id: 'hongle2',
  story: 2,
  cn: '暗号',
  py: 'àn hào',
  title: 'Password & Drop',
  blurb: 'Dusk on Boon Tat Street, the satay grills lit. Find the stall that answers the password, read 红乐’s note, and find "the usual place" on Amoy Street.',
  glyph: '暗',
  giver: 'Satay uncle',
  startSpot: 'npc-satay-uncle',
  radius: 5,
  needs: ['xinghui'],
  unlockHint: 'Meet 红乐 (幸会)',
  teach: ['anhao', 'jintian', 'de', 'shadie', 'labula', 'bula', 'keshi', 'hen', 'la', 'hengui', 'xiayu', 're', 'wo', 'yao-want', 'n10', 'chuan-mw', 'laodifang', 'zuobian', 'dierge', 'denglong', 'xiamian', 'biegaosubieren', 'yaoshi', 'st-amoy-street', 'zhegebunengshuo'],
  reward: { cash: 60, face: 0.1, xp: 55, badge: 'anhao' },
  asks: () => [m2First(), m2Rain(), m2Contact(), lanternGate(), m2Secret()],
  async run(ctx) {
    storyWorld.placeNpc(NPC, ANN_SIANG_HILL, 2.2);
    await ctx.line(L(HL_TEXT, '暗号："今天的沙爹辣不辣？" "不辣，可是很贵。"', 'àn hào: "jīn tiān de shā diē là bu là?" "bú là, kě shì hěn guì."', 'Password: "Is the satay spicy today?" Reply: "Not spicy, but expensive."'));
    await ctx.ask(m2First());
    ctx.host.react('npc-satay-uncle', 'laugh', 2500);
    await ctx.line(L('Satay uncle', '不辣！我的沙爹最便宜！', 'bú là! wǒ de shā diē zuì pián yi!', 'Not spicy! My satay is the cheapest!'));
    await ctx.line(L(HL_TEXT, '不是他。下一个。', 'bú shì tā. xià yí ge.', 'Not him. Next one.'));
    ctx.objective('Stall two: the satay auntie', { ...SATAY[1], caption: '沙爹' }, '沙爹');
    await reach(ctx, SATAY[1], 3.5, 120000);
    ctx.objective('', null);
    await ctx.ask(m2Rain());
    await ctx.line(L('Satay auntie', '对，新加坡就是这样。', 'duì, xīn jiā pō jiù shì zhè yàng.', "Yes, that's Singapore for you."));
    ctx.objective('Stall three', { ...SATAY[2], caption: '沙爹' }, '沙爹');
    await reach(ctx, SATAY[2], 3.5, 120000);
    ctx.objective('', null);
    await ctx.ask(m2Contact());
    await ctx.line(L('Satay man', '……好。这个给你。', '… hǎo. zhè ge gěi nǐ.', '… Right. This is for you. (A satay-stick tin. Inside: a folded note.)'));
    await ctx.line(L('红乐的纸条 · Her note', '老地方。左边第二个灯笼下面。别告诉别人。', 'lǎo dì fang. zuǒ biān dì èr ge dēng long xià miàn. bié gào su bié rén.', 'The usual place. Under the second lantern on the left. Tell no one.', false));
    await ctx.line(L(HL_TEXT, '老地方是厦门街。', 'lǎo dì fang shì xià mén jiē.', 'The usual place is Amoy Street.', false));
    // find Amoy St by its street signs, then walk under the right lantern (no card: reading in the world)
    ctx.objective('Find 厦门街 (read the street signs)', { ...AMOY_ENTRY, caption: '厦门街' }, '厦门街');
    if (!(await reach(ctx, AMOY_ENTRY, 9, 300000))) ctx.fail('The note can wait. 厦门街 is just off Boon Tat Street.');
    ctx.objective('老地方 · 左边第二个灯笼下面', null, '左边第二个');
    let misses = 0;
    let found = false;
    const t0 = performance.now();
    while (!found) {
      let at: LanternId | null = null;
      await ctx.until(() => {
        const p = here(ctx);
        for (const id of Object.keys(LANTERNS) as LanternId[]) if (dist(p, LANTERNS[id]) < 1.5) {
          at = id;
          return true;
        }
        return false;
      }, 240000);
      const hit = at as LanternId | null;
      if (!hit) ctx.fail('The lanterns will still be there tomorrow.');
      if (hit === LANTERN_RIGHT) found = true;
      else {
        misses++;
        const wrongSide = hit!.startsWith('R');
        const say = wrongSide ? { hz: '那是右边！', py: 'nà shì yòu biān!', en: "That's the right side!" } : { hz: '左边，第二个。', py: 'zuǒ biān, dì èr ge.', en: 'Left side, the second one.' };
        ctx.host.play(say.hz, say.py);
        ctx.callout({ ...say, showEn: misses > 1, who: HL_TEXT });
        await ctx.sleep(1800);
        ctx.callout(null);
        if (misses >= 2) ctx.objective('老地方 · 左边第二个灯笼下面 (the 2nd lantern on the LEFT, walking down from Boon Tat St)', performance.now() - t0 > 90000 ? { ...LANTERNS[LANTERN_RIGHT], caption: '灯笼' } : null, '左边第二个');
        // step away before the next try counts
        await ctx.until(() => dist(here(ctx), LANTERNS[hit!]) > 2.2, 60000);
      }
    }
    ctx.heard('左边第二个', misses === 0);
    if (misses === 0) ctx.bonus('Read the note first time', 15);
    ctx.objective('', null);
    ctx.host.chime();
    await ctx.line(L(HL_TEXT, '你看懂了？很好。猫没有看懂。', 'nǐ kàn dǒng le? hěn hǎo. māo méi yǒu kàn dǒng.', "You understood it? Good. The cat didn't."));
    await ctx.line(L(HL_TEXT, '钥匙给我。我在安祥山。', 'yào shi gěi wǒ. wǒ zài ān xiáng shān.', "Bring me the key. I'm at Ann Siang Hill."));
    ctx.objective('Meet 红乐 at 安祥山 Ann Siang Hill', { ...ANN_SIANG_HILL, caption: '安祥山' }, '安祥山');
    if (!(await reach(ctx, ANN_SIANG_HILL, 6, 300000))) ctx.fail('红乐 waited on Ann Siang Hill, then went for tea.');
    ctx.objective('', null);
    await secret(ctx, 'hongle2:peanut', m2Secret());
    await ctx.line(L(HL, '好。星期五，你开车。', 'hǎo. xīng qī wǔ, nǐ kāi chē.', 'Good. On Friday, you drive.'));
    homeHongle();
  },
};

// ================================================================ M3 不方便 · The Office Party
const m3Job = () => {
  const right = opt('我是做空气炸锅的。', 'wǒ shì zuò kōng qì zhá guō de.', "I'm in the air-fryer business.");
  const no = opt('这个不能说。', 'zhè ge bù néng shuō.', "I can't say.");
  const live = opt('我住在牛车水。', 'wǒ zhù zài niú chē shuǐ.', 'I live in Chinatown.');
  return mk('h3-job', '你做什么工作 · Cover', 'The receptionist makes small talk. Keep your cover (the same as you told 红乐):', right, [no, live], {
    optionLang: 'both',
    sayable: true,
    tests: ['我是做空气炸锅的'],
    hint: 'Your cover from Mission 1: 我是做空气炸锅的. Refusing to say your job sounds suspicious.',
    line: L('Receptionist', '你好！你做什么工作？', 'nǐ hǎo! nǐ zuò shén me gōng zuò?', "Hi! What's your job?", false),
    replies: [
      [no, L('Receptionist', '啊？工作也不能说？好奇怪……', 'a? gōng zuò yě bù néng shuō? hǎo qí guài …', "Huh? You can't even say your job? How odd …")],
      [live, L('Receptionist', '我问你的工作啦。', 'wǒ wèn nǐ de gōng zuò la.', "I asked about your job.")],
    ],
  });
};
const m3Live = () => {
  const right = opt('我住在牛车水。', 'wǒ zhù zài niú chē shuǐ.', 'I live in Chinatown.');
  const later = opt('以后再说吧。', 'yǐ hòu zài shuō ba.', "Let's talk about it later.");
  const married = opt('结婚了吗？', 'jié hūn le ma?', 'Are you married?');
  return mk('h3-live', '住在 · Small talk', 'A staff member asks where you live. Answer, or politely put it off:', right, [married], {
    alsoRight: [later],
    optionLang: 'both',
    sayable: true,
    tests: ['我住在牛车水'],
    hint: '住在 + place: 我住在牛车水. Or put it off softly: 以后再说吧.',
    line: L('Megaswee staff', '你住在哪里？', 'nǐ zhù zài nǎ lǐ?', 'Where do you live?', false),
    replies: [
      [married, L('Megaswee staff', '我问你住在哪里啦！', 'wǒ wèn nǐ zhù zài nǎ lǐ la!', 'I asked where you live!')],
      [later, L('Megaswee staff', '好，好，以后再说。', 'hǎo, hǎo, yǐ hòu zài shuō.', 'OK, OK, later then.')],
      [right, L('Megaswee staff', '牛车水？我也是！', 'niú chē shuǐ? wǒ yě shì!', 'Chinatown? Me too!')],
    ],
  });
};
const m3Married = () => {
  const right = opt('不方便说。', 'bù fāng biàn shuō.', "It's not convenient to say.");
  const later = opt('以后再说吧。', 'yǐ hòu zài shuō ba.', "Let's talk about it later.");
  const vague = opt('不太清楚。', 'bú tài qīng chu.', "I'm not too sure.");
  const echo = opt('结婚了吗？', 'jié hūn le ma?', 'Are you married?');
  return mk('h3-married', '不方便 · A nosy question', 'Turn down the question politely (any refusal is fine):', right, [echo], {
    alsoRight: [later, vague],
    optionLang: 'both',
    sayable: true,
    tests: ['不方便'],
    hint: 'Pick a refusal: 不方便说 (polite, firm), 以后再说吧 (later), 不太清楚 (vague).',
    line: L('Receptionist', '结婚了吗？', 'jié hūn le ma?', 'Are you married?', false),
    replies: [[echo, L('Receptionist', '我问你啦！', 'wǒ wèn nǐ la!', "I'm asking YOU!")]],
  });
};
const m3Secret = () => {
  const right = opt('这个不能说。', 'zhè ge bù néng shuō.', "I can't say.");
  const nc = opt('不方便说。', 'bù fāng biàn shuō.', "It's not convenient to say.");
  const live = opt('我住在牛车水。', 'wǒ zhù zài niú chē shuǐ.', 'I live in Chinatown.');
  return mk('h3-secret', '国家机密 · Intern, casual', 'A young intern leans in. Keep the company secret:', right, [live], {
    alsoRight: [nc],
    optionLang: 'both',
    sayable: true,
    tests: ['这个不能说'],
    hint: '这个不能说, or 不方便说. Either keeps the secret.',
    line: L('Intern', '你们公司……真的做空气炸锅吗？', 'nǐ men gōng sī … zhēn de zuò kōng qì zhá guō ma?', 'Your company … really makes air fryers?'),
    replies: [[live, L('Intern', '好……可是我问空气炸锅。', 'hǎo … kě shì wǒ wèn kōng qì zhá guō.', 'OK … but I asked about the air fryers.')]],
  });
};
const m3Wifi = () => {
  const right = opt('请问，Wi-Fi密码是什么？', 'qǐng wèn, Wi-Fi mì mǎ shì shén me?', 'Excuse me, what is the Wi-Fi password?');
  const no = opt('Wi-Fi密码，这个不能说。', 'Wi-Fi mì mǎ, zhè ge bù néng shuō.', "The Wi-Fi password: I can't say.");
  const live = opt('你住在哪里？', 'nǐ zhù zài nǎ lǐ?', 'Where do you live?');
  return mk('h3-wifi', '密码 · The Wi-Fi', 'In your earpiece 红乐 wants a "state secret". Ask the receptionist:', right, [no, live], {
    optionLang: 'both',
    sayable: true,
    tests: ['请问', '密码是什么'],
    hint: '请问 "excuse me (may I ask)" + Wi-Fi 密码 "password" + 是什么 "is what?".',
    line: L(HL + ' · 耳机 earpiece', '问Wi-Fi密码。这是国家机密。', 'wèn Wi-Fi mì mǎ. zhè shì guó jiā jī mì.', "Ask for the Wi-Fi password. It's a state secret."),
    replies: [
      [no, L(HL + ' · 耳机 earpiece', '你不能说？你要问啊！', 'nǐ bù néng shuō? nǐ yào wèn a!', "YOU can't say? You're meant to ASK!")],
      [live, L('Receptionist', '我住在……等一下，你要什么？', 'wǒ zhù zài … děng yí xià, nǐ yào shén me?', 'I live in … wait, what do you want?')],
    ],
  });
};
const m3: MissionDef = {
  id: 'hongle3',
  story: 3,
  cn: '不方便',
  py: 'bù fāng biàn',
  title: 'The Office Party',
  blurb: 'Megaswee’s "Series A party", Unit 08-08, Swee Tower on Cecil Street. Nosy small talk, your cover story, and one state secret that is on the whiteboard.',
  glyph: '便',
  giver: '红乐 Hóng Lè',
  startSpot: 'story-swee-door',
  radius: 4,
  needs: ['anhao'],
  unlockHint: 'Find the key (暗号)',
  teach: ['nizuoshenmegongzuo', 'gongzuo', 'woshizuokongqizhaguode', 'zhegebunengshuo', 'nizhuzainali', 'wozhuzainiucheshui', 'jiehunlema', 'butaiqingchu', 'yihouzaishuoba', 'bufangbian', 'shuo', 'qingwen', 'mima', 'shi', 'shenme'],
  reward: { cash: 70, face: 0.12, xp: 60, badge: 'bufangbian' },
  asks: () => [m3Job(), m3Live(), m3Married(), m3Secret(), m3Wifi()],
  async run(ctx) {
    await ctx.line(L(HL_TEXT, '派对在八楼。上来吧。', 'pài duì zài bā lóu. shàng lái ba.', 'The party is on the 8th floor. Come up.'));
    storyWorld.placeNpc(NPC, officeAt(OFFICE_HONGLE.s, OFFICE_HONGLE.t), roomYaw(OFFICE_FRAME, true));
    storyWorld.teleport(officeAt(OFFICE_ARRIVE.s, OFFICE_ARRIVE.t), roomYaw(OFFICE_FRAME, false));
    await ctx.sleep(900);
    await ctx.line(L('Megaswee · 08-08', '十张桌子，一个白板，一只猫。猫的床上写着：Head of Sales。', 'shí zhāng zhuō zi, yí ge bái bǎn, yì zhī māo. māo de chuáng shang xiě zhe: Head of Sales.', 'Ten desks, a whiteboard, one cat. The cat bed says: Head of Sales. A cake shaped like a server.'));
    await ctx.ask(m3Job());
    await ctx.ask(m3Live());
    await secret(ctx, 'hongle3:married', m3Married());
    await ctx.line(L('Receptionist', '哎呀，年轻人都不方便！', 'āi yā, nián qīng rén dōu bù fāng biàn!', 'Aiyah, young people are all "not convenient"!'));
    await secret(ctx, 'hongle3:intern', m3Secret());
    await ctx.ask(m3Wifi());
    await ctx.line(L('Receptionist', 'swee一二三lah。在后面，你看。', 'swee yī èr sān lah. zài hòu miàn, nǐ kàn.', "swee-one-two-three-lah. It's behind you, look. (On the whiteboard.)"));
    await ctx.line(L(HL, '……国家机密，在白板上。很好。', '… guó jiā jī mì, zài bái bǎn shàng. hěn hǎo.', '… A state secret, on the whiteboard. Wonderful.'));
    await ctx.line(L(HL, '不太清楚，五分。以后再说吧，七分。不方便，九分。这个不能说……十分。', 'bú tài qīng chu, wǔ fēn. yǐ hòu zài shuō ba, qī fēn. bù fāng biàn, jiǔ fēn. zhè ge bù néng shuō … shí fēn.', '"Not too sure": five out of ten. "Later": seven. "Not convenient": nine. "I can\'t say" … ten.'));
    ctx.objective('Take the lift down (LIFT)', { ...officeAt(OFFICE_LIFT.s, OFFICE_LIFT.t), caption: 'LIFT' }, 'LIFT');
    await reach(ctx, officeAt(OFFICE_LIFT.s, OFFICE_LIFT.t), 1.6, 180000);
    ctx.objective('', null);
    storyWorld.teleport(SWEE_DOOR, SWEE_DOOR.yaw + Math.PI);
    homeHongle();
  },
};

// ================================================================ M4 成交 · The Fee
const m4Fee = () => {
  const right = opt('两万块。', 'liǎng wàn kuài.', '$20,000.');
  const two = opt('两块。', 'liǎng kuài.', '$2.');
  const bn = opt('几十亿。', 'jǐ shí yì.', 'Several billion.');
  return mk('h4-fee', '多少钱 · Name your price', 'Ask for twenty thousand dollars:', right, [two, bn], {
    optionLang: 'both',
    sayable: true,
    tests: ['两万'],
    hint: '万 wàn is ten thousand: 两万 = 2 × 10,000. Before 万, two is 两.',
    line: L(HL, '星期五晚上，我要你开一辆车。你要多少钱？', 'xīng qī wǔ wǎn shang, wǒ yào nǐ kāi yí liàng chē. nǐ yào duō shao qián?', 'Friday night, I need you to drive a van. How much do you want?'),
    replies: [
      [two, L(HL, '两块？两块是kopi啦。', 'liǎng kuài? liǎng kuài shì kopi la.', 'Two dollars? Two dollars is a kopi.')],
      [bn, L(HL, '几十亿？……那是我的钱。', 'jǐ shí yì? … nà shì wǒ de qián.', 'Several billion? … That is MY money.')],
    ],
  });
};
const m4Counter = () => {
  const right = opt('一万五，可以吗？', 'yí wàn wǔ, kě yǐ ma?', '$15,000, OK?');
  const deal = opt('成交！', 'chéng jiāo!', 'Deal!');
  const silly = opt('九千九，太贵了。', 'jiǔ qiān jiǔ, tài guì le.', '$9,900 is too expensive.');
  return mk('h4-counter', '讲价 · Counter-offer', 'She offers 九千九. Meet her in the middle, or take it:', right, [silly], {
    alsoRight: [deal],
    optionLang: 'both',
    sayable: true,
    tests: ['一万五', '可以吗'],
    hint: '一万五 is 15,000 (一万五千, the 千 dropped). Add 可以吗 "OK?" to make it an offer.',
    line: L(HL, '两万？太贵了。九千九，可以吗？', 'liǎng wàn? tài guì le. jiǔ qiān jiǔ, kě yǐ ma?', 'Twenty thousand? Too expensive. Nine thousand nine hundred, OK?'),
    replies: [
      [silly, L(HL, '九千九太贵？你要更少？好人！', 'jiǔ qiān jiǔ tài guì? nǐ yào gèng shǎo? hǎo rén!', 'Too expensive? You want LESS? What a nice person!')],
      [deal, L(HL, '成交！……你不会讲价啊。', 'chéng jiāo! … nǐ bú huì jiǎng jià a.', "Deal! … You can't haggle, can you.")],
    ],
  });
};
const m4Listen = () =>
  mk('h4-listen', '听 · The petrol', 'Listen: how much does she say the petrol costs?', opt('五千块', 'wǔ qiān kuài', '$5,000'), [opt('五万块', 'wǔ wàn kuài', '$50,000'), opt('五百块', 'wǔ bǎi kuài', '$500')], {
    optionLang: 'english',
    audio: '五千块',
    tests: ['五千'],
    hint: '千 qiān is a thousand, 万 wàn ten thousand, 百 bǎi a hundred.',
    line: L(HL, '汽油，五千块。', 'qì yóu, wǔ qiān kuài.', 'Petrol: five thousand.', false),
  });
const m4Total = () =>
  mk('h4-total', '一共 · Altogether', 'Fee 一万五 plus petrol 五千. Altogether?', opt('一共两万块。', 'yí gòng liǎng wàn kuài.', '$20,000 altogether.'), [opt('一共一万块。', 'yí gòng yí wàn kuài.', '$10,000 altogether.'), opt('一共五千块。', 'yí gòng wǔ qiān kuài.', '$5,000 altogether.')], {
    optionLang: 'both',
    sayable: true,
    tests: ['一共', '两万'],
    hint: '15,000 + 5,000 = 20,000: 两万. 一共 "altogether" goes in front.',
    line: L(HL, '一万五，加五千，一共多少钱？', 'yí wàn wǔ, jiā wǔ qiān, yí gòng duō shao qián?', 'Fifteen thousand plus five thousand: how much altogether?'),
  });
const m4Invoice = () =>
  mk('h4-invoice', '发票 · The invoice', 'The invoice: 空气炸锅 × 一万个. The total says 几十亿. That is…', opt('几十亿', 'jǐ shí yì', 'several billion'), [opt('十万', 'shí wàn', 'a hundred thousand'), opt('一万', 'yí wàn', 'ten thousand')], {
    optionLang: 'english',
    tests: ['几十亿'],
    hint: '亿 yì is a hundred million. 几十亿: several billion. Recognise it; nobody expects you to say it.',
  });
const m4Secret = () => {
  const right = opt('这个不能说。', 'zhè ge bù néng shuō.', "I can't say.");
  const nc = opt('不方便说。', 'bù fāng biàn shuō.', "It's not convenient to say.");
  const two = opt('两块。', 'liǎng kuài.', '$2.');
  return mk('h4-secret', '国家机密 · State secret #4', 'A state secret about tissue packets. Keep it:', right, [two], {
    alsoRight: [nc],
    optionLang: 'both',
    sayable: true,
    tests: ['这个不能说'],
    hint: '这个不能说, or 不方便说.',
    line: L(HL, '为什么新加坡人用纸巾占位？这也是国家机密。', 'wèi shén me xīn jiā pō rén yòng zhǐ jīn zhàn wèi? zhè yě shì guó jiā jī mì.', 'Why do Singaporeans "chope" seats with tissue packets? Also a state secret.'),
    replies: [[two, L(HL, '两块？……纸巾两块？', 'liǎng kuài? … zhǐ jīn liǎng kuài?', 'Two dollars? … The tissues cost two dollars?')]],
  });
};
const m4Close = () => {
  const right = opt('合作愉快！', 'hé zuò yú kuài!', 'A pleasure doing business!');
  const dear = opt('太贵了！', 'tài guì le!', 'Too expensive!');
  const how = opt('多少钱？', 'duō shao qián?', 'How much?');
  return mk('h4-close', '成交 · Shake on it', 'She says 成交. Shake on it:', right, [dear, how], {
    optionLang: 'both',
    sayable: true,
    tests: ['合作愉快'],
    hint: '合作愉快: "a pleasure doing business".',
    line: L(HL, '成交。', 'chéng jiāo.', 'Deal.'),
    replies: [
      [dear, L(HL, '已经成交了！', 'yǐ jīng chéng jiāo le!', 'We already have a deal!')],
      [how, L(HL, '我们说好了啦。', 'wǒ men shuō hǎo le la.', 'We just agreed!')],
    ],
  });
};
const m4: MissionDef = {
  id: 'hongle4',
  story: 4,
  cn: '成交',
  py: 'chéng jiāo',
  title: 'The Fee',
  blurb: 'Upstairs at Amoy Street Food Centre, over kopi. 红乐 haggles like a hawker over your fee, then slides over an invoice for ten thousand "air fryers".',
  glyph: '万',
  giver: '红乐 Hóng Lè',
  startSpot: NPC,
  radius: 5,
  needs: ['bufangbian'],
  unlockHint: 'Survive the office party (不方便)',
  teach: ['duoshaoqian', 'taiguile', 'kuai', 'liang2', 'n1', 'n5', 'n10', 'n100', 'qian-1000', 'wan-10k', 'liangwan', 'yiwanwu', 'jiuqianjiu', 'yigong', 'keyima', 'chengjiao', 'jishiyi', 'zhegebunengshuo', 'bufangbian', 'shuo', 'hezuoyukuai'],
  reward: { cash: 80, face: 0.1, xp: 60, badge: 'chengjiao' },
  asks: () => [m4Fee(), m4Counter(), m4Listen(), m4Total(), m4Invoice(), m4Secret(), m4Close()],
  async run(ctx) {
    homeHongle();
    await ctx.ask(m4Fee());
    const c = m4Counter();
    const r = await ctx.ask(c);
    const took = c.options[r.index]?.hanzi.startsWith('成交');
    await ctx.line(took ? L(HL, '九千九。合作愉快。', 'jiǔ qiān jiǔ. hé zuò yú kuài.', 'Nine thousand nine hundred. A pleasure.') : L(HL, '最多……一万五。好。', 'zuì duō … yí wàn wǔ. hǎo.', 'At most … fifteen thousand. Fine.'));
    if (!took) ctx.bonus('Haggled up', 20);
    await ctx.ask(m4Listen());
    await ctx.ask(m4Total());
    await ctx.line(L(HL, '这是发票。', 'zhè shì fā piào.', 'Here is the invoice.'));
    await ctx.ask(m4Invoice());
    await ctx.line(L(HL, '……一个空气炸锅，几十万块。这个空气，很贵。', '… yí ge kōng qì zhá guō, jǐ shí wàn kuài. zhè ge kōng qì, hěn guì.', '… One air fryer: hundreds of thousands. That is some expensive air.'));
    await ctx.line(L(HL, '这是国家机密。', 'zhè shì guó jiā jī mì.', 'That is a state secret.'));
    await secret(ctx, 'hongle4:chope', m4Secret());
    await ctx.ask(m4Close());
  },
};

// ================================================================ M5 劫车 · The Van
type Call = 'shangche' | 'kuai' | 'man' | 'xiaoxin' | 'jingcha' | 'zuo' | 'you' | 'zhi' | 'ting' | 'xia';
export const RADIO: Record<Call, { hz: string; py: string; en: string; test: string }> = {
  shangche: { hz: '上车！快一点！', py: 'shàng chē! kuài yì diǎn!', en: 'Get in! Hurry!', test: '上车' },
  kuai: { hz: '快一点！', py: 'kuài yì diǎn!', en: 'Faster!', test: '快一点' },
  man: { hz: '慢一点！', py: 'màn yì diǎn!', en: 'Slow down!', test: '慢一点' },
  xiaoxin: { hz: '小心！', py: 'xiǎo xīn!', en: 'Careful!', test: '小心' },
  jingcha: { hz: '前面有警察！', py: 'qián miàn yǒu jǐng chá!', en: 'Police ahead!', test: '前面有警察' },
  zuo: { hz: '左转！', py: 'zuǒ zhuǎn!', en: 'Turn left!', test: '左转' },
  you: { hz: '右转！', py: 'yòu zhuǎn!', en: 'Turn right!', test: '右转' },
  zhi: { hz: '直走！', py: 'zhí zǒu!', en: 'Straight on!', test: '直走' },
  ting: { hz: '停车！', py: 'tíng chē!', en: 'Stop the van!', test: '停车' },
  xia: { hz: '下车！', py: 'xià chē!', en: 'Get out!', test: '下车' },
};
/** each radio line is a test of understanding (you act on it), so it goes through the gate too */
const radioGate = (k: Call): QuizDef => ({ id: `h5-radio-${k}`, title: '', prompt: '', options: [opt(RADIO[k].hz, RADIO[k].py, RADIO[k].en)], correctIndex: 0, tests: [RADIO[k].test] });
const CALLS = Object.keys(RADIO) as Call[];
/** the parked debrief: a missed radio line, replayed with subtitles */
const debriefAsk = (k: Call) => {
  const pool: Call[] = ['zuo', 'you', 'zhi', 'kuai', 'man', 'ting', 'xia', 'xiaoxin'];
  const others = shuffle(pool.filter((x) => x !== k)).slice(0, 2);
  const o = (c: Call) => opt(RADIO[c].hz, RADIO[c].py, RADIO[c].en);
  return mk(`h5-debrief-${k}`, '回放 · Radio replay', `红乐 said this on the radio. What did it mean?`, o(k), others.map(o), {
    optionLang: 'english',
    audio: RADIO[k].hz,
    tests: [RADIO[k].test],
    hint: `${RADIO[k].hz} ${RADIO[k].py}: ${RADIO[k].en}`,
    line: L(HL_RADIO, RADIO[k].hz, RADIO[k].py, RADIO[k].en, false),
  });
};

/** which way is `to` from where the van faces: 0 left, 1 right, 2 straight (as in the lost-tourist mission) */
function turnTo(from: P, yaw: number, to: P): { want: 'zuo' | 'you' | 'zhi'; deg: number } {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const lx = Math.cos(yaw), lz = -Math.sin(yaw);
  const dx = to.x - from.x, dz = to.z - from.z;
  const deg = (Math.atan2(dx * lx + dz * lz, dx * fx + dz * fz) * 180) / Math.PI;
  if (Math.abs(deg) < 35) return { want: 'zhi', deg };
  return { want: deg > 0 ? 'zuo' : 'you', deg };
}
const yawDelta = (a: number, b: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

const m5: MissionDef = {
  id: 'hongle5',
  story: 5,
  cn: '劫车',
  py: 'jié chē',
  title: 'The Van',
  blurb: 'Friday, 10 p.m. A white van stencilled 空气炸锅 · THIS SIDE UP idles outside Swee Tower. Take it and don’t stop: 红乐 directs you over the radio. Nothing pops up while you drive.',
  glyph: '劫',
  giver: 'The white van',
  startSpot: 'car-swee-van',
  radius: 6,
  needs: ['chengjiao'],
  unlockHint: 'Agree your fee (成交)',
  teach: ['mianbaoche', 'shangche', 'kuaiyidian', 'manyidian', 'xiaoxin', 'qianmianyoujingcha', 'zuozhuan', 'youzhuan', 'zhizou', 'tingche', 'xiache', 'women', 'zoulu'],
  reward: { cash: 100, face: 0.08, xp: 80, badge: 'jieche' },
  handlesBust: true,
  asks: () => [...CALLS.map(radioGate), ...CALLS.map(debriefAsk)],
  async run(ctx) {
    const h = ctx.host;
    const heard = new Map<Call, boolean>();
    const mark = (k: Call, ok: boolean) => {
      if (!heard.has(k)) heard.set(k, ok);
      ctx.heard(RADIO[k].test, ok);
    };
    const radio = (k: Call) => {
      h.play(RADIO[k].hz, RADIO[k].py);
      // heard, not shown: a small radio light, no words while you drive
      ctx.callout({ ...RADIO[k], showEn: false, who: HL_RADIO, audioOnly: true });
      setTimeout(() => ctx.callout(null), 1600);
    };
    storyWorld.clearCrates();
    homeHongle();
    const van = () => h.spotXZ('car-swee-van');
    const inVan = () => h.tel().isDriving && (h.tel().drivingVehicleId === 'car-swee-van' || !h.tel().drivingVehicleId);
    if (!inVan()) {
      await ctx.line(L(HL + ' · 电话 phone', '那辆白色的面包车。上车。别停。', 'nà liàng bái sè de miàn bāo chē. shàng chē. bié tíng.', "The white van. Get in. Don't stop."));
      const p = van();
      ctx.objective('Take the van · 面包车 (F)', p ? { ...p, caption: '面包车' } : null, '面包车');
      if (!(await ctx.until(inVan, 180000))) ctx.fail('The van is still idling on Cecil Street. Take it with F.');
    }
    radio('shangche');
    mark('shangche', true);
    h.wanted(Math.max(2, h.stars()), 'A stolen van on Cecil Street!');
    let busted = false;
    let slowSince = 0;
    let warnedCops = false;
    for (let i = 0; i < ROUTE.length && !busted; i++) {
      const cp = ROUTE[i];
      ctx.objective(`${cp.cn} ${cp.en}`, { x: cp.x, z: cp.z, caption: cp.cn }, cp.cn);
      // the direction call for this leg, measured by what the van does next
      const t = h.tel();
      const d = turnTo(here(ctx), t.yaw, cp);
      if (dist(here(ctx), cp) > 25) {
        radio(d.want);
        const y0 = t.yaw;
        const ok = await ctx.until(() => {
          const dy = yawDelta(y0, h.tel().yaw);
          return d.want === 'zhi' ? dist(here(ctx), cp) < 30 : d.want === 'zuo' ? dy > 0.35 : dy < -0.35;
        }, 9000);
        const now = turnTo(here(ctx), h.tel().yaw, cp);
        mark(d.want, ok || (d.want === 'zhi' && Math.abs(now.deg) < 30));
      }
      const t0 = performance.now();
      let crashed = false;
      await ctx.until(() => {
        if (ctx.busted()) return (busted = true);
        const tel = h.tel();
        if (!tel.isDriving) return true;
        if (tel.speedKmh < 18) slowSince ||= performance.now();
        else slowSince = 0;
        if (slowSince && performance.now() - slowSince > 5000) {
          slowSince = 0;
          radio('kuai');
          const s0 = performance.now();
          void ctx.until(() => h.tel().speedKmh > 28, 6000).then((ok) => mark('kuai', ok && performance.now() - s0 < 6000)).catch(() => undefined);
        }
        if (!warnedCops && h.policeNear(45)) {
          warnedCops = true;
          radio('jingcha');
        }
        if (i === CRATE_CP && dist(here(ctx), cp) < 26 && !crashed) {
          crashed = true;
          storyWorld.burstCrates(tel.x, tel.z, tel.yaw);
          radio(tel.speedKmh > 45 ? 'man' : 'xiaoxin');
          const s0 = tel.speedKmh;
          const k: Call = s0 > 45 ? 'man' : 'xiaoxin';
          void ctx.until(() => h.tel().speedKmh < s0 - 8 || h.tel().speedKmh < 30, 5000).then((ok) => mark(k, ok)).catch(() => undefined);
        }
        return dist(here(ctx), cp) < 16;
      }, 240000);
      if (!h.tel().isDriving && !busted) {
        // left the van mid-route: carry on on foot is fine, 红乐 shrugs
        break;
      }
      if (performance.now() - t0 > 239000) ctx.fail('红乐 lost you on the radio. The van is wherever you left it.');
    }
    ctx.objective('', null);
    if (busted) {
      // the police stop the van: 红乐 rings the officer. It is her van, after all.
      await ctx.line(L('警察 Police', '下车！', 'xià chē!', 'Get out of the van!'));
      await ctx.line(L(HL + ' · 电话 phone', '警察先生，那辆车是我的。……对，我的。没问题。', 'jǐng chá xiān sheng, nà liàng chē shì wǒ de. … duì, wǒ de. méi wèn tí.', 'Officer, that van is mine. … Yes, mine. No problem.'));
      h.resolveBusted(true);
    } else if (h.tel().isDriving) {
      // 停车 / 下车: understanding them is doing them
      ctx.objective('', null);
      let stopped = false;
      for (let r = 0; r < 2 && !stopped; r++) {
        radio('ting');
        stopped = await ctx.until(() => h.tel().speedKmh < 3 || !h.tel().isDriving, 12000);
      }
      mark('ting', stopped);
      if (!stopped) h.stopCar();
      let out = false;
      for (let r = 0; r < 2 && !out; r++) {
        radio('xia');
        out = await ctx.until(() => !h.tel().isDriving, 12000);
      }
      mark('xia', out);
      h.resolveBusted(true);
    } else h.resolveBusted(true);
    ctx.callout(null);
    await ctx.line(L(HL_RADIO, '停车。下车。我们走路。', 'tíng chē. xià chē. wǒ men zǒu lù.', 'Stop. Get out. We walk from here.'));
    // parked debrief: the lines you missed (or two you got, if none), with subtitles
    const missed = CALLS.filter((k) => heard.get(k) === false && k !== 'shangche' && k !== 'jingcha');
    const replay = missed.length ? missed.slice(0, 3) : shuffle(['zuo', 'you', 'kuai', 'ting'] as Call[]).slice(0, 2);
    await ctx.line(L(HL, '那些箱子？别管。我们听一下。', 'nà xiē xiāng zi? bié guǎn. wǒ men tīng yí xià.', 'The crates? Never mind them. Let us listen back.'));
    for (const k of replay) await ctx.ask(debriefAsk(k));
    await ctx.line(L(HL, '很好。明天，DC1。', 'hěn hǎo. míng tiān, DC1.', 'Good. Tomorrow: DC1.'));
  },
};

// ================================================================ M6 机房 · The Server Room (and the finale)
const m6Code = () =>
  mk('h6-code', '密码 · The keypad', 'Key in the code 红乐 reads out:', opt('八八八六六六', 'bā bā bā liù liù liù', '888666'), [opt('六六六八八八', 'liù liù liù bā bā bā', '666888'), opt('八六八六八六', 'bā liù bā liù bā liù', '868686')], {
    optionLang: 'english',
    audio: '八八八六六六',
    tests: ['八八八六六六'],
    hint: '八 bā eight (lucky: it sounds like 发 "prosper"), 六 liù six (smooth). Three of each.',
    line: L(HL_RADIO, '门的密码：八八八六六六。新加坡最幸运的门。', 'mén de mì mǎ: bā bā bā liù liù liù. xīn jiā pō zuì xìng yùn de mén.', 'The door code: eight eight eight six six six. The luckiest door in Singapore.', false),
  });
const m6Guard = () => {
  const right = opt('对，我是新来的。', 'duì, wǒ shì xīn lái de.', "Yes, I'm new here.");
  const cover = opt('我是做空气炸锅的。', 'wǒ shì zuò kōng qì zhá guō de.', "I'm in the air-fryer business.");
  const no = opt('这个不能说。', 'zhè ge bù néng shuō.', "I can't say.");
  return mk('h6-guard', '新来的 · The night guard', 'The night guard looks up from his phone. Keep your cover:', right, [no], {
    alsoRight: [cover],
    optionLang: 'both',
    sayable: true,
    tests: ['我是新来的'],
    hint: '对 "yes" + 我是新来的 "I am newly come". Your air-fryer cover works too.',
    line: L('Night guard', '你是新来的吗？', 'nǐ shì xīn lái de ma?', 'Are you new here?', false),
    replies: [
      [no, L('Night guard', '不能说？……好吧，你很奇怪。', 'bù néng shuō? … hǎo ba, nǐ hěn qí guài.', "Can't say? … OK, you're weird.")],
      [cover, L('Night guard', '空气炸锅？哦……在后面。', 'kōng qì zhá guō? ò … zài hòu miàn.', 'Air fryers? Oh … round the back.')],
    ],
  });
};
const doorGate = (): QuizDef => ({ id: 'h6-doors', title: '', prompt: '', options: [opt('机房', 'jī fáng', 'server room')], correctIndex: 0, tests: ['机房'] });
const m6Screen = () =>
  mk('h6-screen', '配方 · The screen', 'Ten thousand GPUs, one tray of kaya toast, one giant screen. What is it working on?', opt('辣椒酱配方', 'là jiāo jiàng pèi fāng', 'a chilli sauce recipe'), [opt('机房密码', 'jī fáng mì mǎ', 'the server room password'), opt('国家机密', 'guó jiā jī mì', 'state secrets')], {
    optionLang: 'english',
    tests: ['辣椒酱', '配方'],
    hint: '辣椒酱 chilli sauce + 配方 recipe.',
    line: L('屏幕 · The screen', '鸡饭辣椒酱配方 · 进度 99.9%', 'jī fàn là jiāo jiàng pèi fāng · jìn dù 99.9%', 'Chicken-rice chilli sauce recipe · progress 99.9%', false),
  });
// the debrief interrogation at Maxwell: only chunks from Missions 1-6
const d1 = () =>
  mk('h6-d1', '复习 · Who are you?', 'She asks, formally:', opt('您贵姓', 'nín guì xìng', 'your surname? (polite)'), [opt('你是新来的吗', 'nǐ shì xīn lái de ma', 'are you new here?'), opt('你住在哪里', 'nǐ zhù zài nǎ lǐ', 'where do you live?')], {
    optionLang: 'english',
    tests: ['您贵姓'],
    hint: '您贵姓: the polite "your surname?" from your first meeting.',
    line: L(HL, '您贵姓？', 'nín guì xìng?', 'Your surname?', false),
  });
const d2 = () => {
  const right = opt('不辣，可是很贵。', 'bú là, kě shì hěn guì.', 'Not spicy, but expensive.');
  return mk('h6-d2', '复习 · The password', 'The password, one last time:', right, [opt('很辣！', 'hěn là!', 'Very spicy!'), opt('下雨，可是很热。', 'xià yǔ, kě shì hěn rè.', "It's raining, but it's hot.")], {
    optionLang: 'both',
    sayable: true,
    tests: ['不辣', '可是很贵'],
    hint: '不辣，可是很贵: the set reply from the satay street.',
    line: L(HL, '今天的沙爹辣不辣？', 'jīn tiān de shā diē là bu là?', 'Is the satay spicy today?', false),
  });
};
const d3 = () => {
  const right = opt('这个不能说。', 'zhè ge bù néng shuō.', "I can't say.");
  const nc = opt('不方便说。', 'bù fāng biàn shuō.', "It's not convenient to say.");
  const num = opt('两万块。', 'liǎng wàn kuài.', '$20,000.');
  return mk('h6-d3', '复习 · State secret #6', 'A state secret about Megaswee. Keep it:', right, [num], {
    alsoRight: [nc],
    optionLang: 'both',
    sayable: true,
    tests: ['这个不能说'],
    hint: '这个不能说, or 不方便说.',
    line: L(HL, 'Megaswee有多少GPU？这是国家机密。', 'Megaswee yǒu duō shao GPU? zhè shì guó jiā jī mì.', "How many GPUs does Megaswee have? It's a state secret."),
    replies: [[num, L(HL, '两万？……我希望。', 'liǎng wàn? … wǒ xī wàng.', 'Twenty thousand? … I wish.')]],
  });
};
const d4 = () =>
  mk('h6-d4', '复习 · Your fee', 'Listen: what fee does she remember?', opt('一万五千块', 'yí wàn wǔ qiān kuài', '$15,000'), [opt('一千五百块', 'yì qiān wǔ bǎi kuài', '$1,500'), opt('十五万块', 'shí wǔ wàn kuài', '$150,000')], {
    optionLang: 'english',
    audio: '一万五千块',
    tests: ['一万五'],
    hint: '一万五千 = 15,000: one 万 (10,000) and five 千 (1,000 each).',
  });
const d5 = () =>
  mk('h6-d5', '复习 · The radio', 'What did 右转 mean on the radio?', opt('右转', 'yòu zhuǎn', 'turn right'), [opt('左转', 'zuǒ zhuǎn', 'turn left'), opt('直走', 'zhí zǒu', 'straight on')], {
    optionLang: 'english',
    audio: '右转',
    tests: ['右转'],
    hint: '右 yòu right, 左 zuǒ left, 直走 zhí zǒu straight on.',
  });
const m6Last = () => {
  const right = opt('合作愉快！', 'hé zuò yú kuài!', 'A pleasure doing business!');
  const no = opt('这个不能说。', 'zhè ge bù néng shuō.', "I can't say.");
  const pass = opt('你及格了。', 'nǐ jí gé le.', 'You passed.');
  return mk('h6-last', '下次合作 · Next time?', 'She offers her card again, with both hands:', right, [no, pass], {
    optionLang: 'both',
    sayable: true,
    tests: ['合作愉快'],
    hint: '合作愉快: you know this one.',
    line: L(HL, '下次合作？', 'xià cì hé zuò?', 'Work together next time?'),
    replies: [
      [no, L(HL, '……哈哈。这个，可以说。', '… hā hā. zhè ge, kě yǐ shuō.', '… Ha. THIS one you can say.')],
      [pass, L(HL, '不，是你及格了。', 'bù, shì nǐ jí gé le.', "No, YOU passed.")],
    ],
  });
};

/** stand in front of a door in the DC1 partition (local metres) */
function dc1DoorAt(p: P): number {
  const l = toLocal(DC1_FRAME, p.x, p.z);
  if (Math.abs(l.t - (DC1_PARTITION_T - 0.7)) > 0.9) return -1;
  return DC1_DOORS_S.findIndex((s) => Math.abs(l.s - s) < 0.8);
}

const m6: MissionDef = {
  id: 'hongle6',
  story: 6,
  cn: '机房',
  py: 'jī fáng',
  title: 'The Server Room',
  blurb: 'Swee DC1, an unmarked loading bay off Stanley Street. Key in the luckiest code in Singapore, read the right door, see what ten thousand "air fryers" are for. Then 红乐 has a few questions.',
  glyph: '机',
  giver: '红乐 Hóng Lè',
  startSpot: 'story-dc1-door',
  radius: 4,
  needs: ['jieche'],
  unlockHint: 'Drive the van (劫车)',
  teach: ['n8', 'n6', 'mima', 'nishixinlaidema', 'woshixinlaide', 'dui', 'woshizuokongqizhaguode', 'jifang', 'weixian', 'chukou', 'jinzhijinru', 'lajiaojiang', 'peifang', 'guojiajimi', 'ninguixing', 'nizhuzainali', 'bula', 'keshi', 'hengui', 'hen', 'la', 'xiayu', 're', 'zhegebunengshuo', 'bufangbian', 'shuo', 'liangwan', 'kuai', 'n1', 'n5', 'n10', 'n100', 'qian-1000', 'wan-10k', 'yiwanwu', 'youzhuan', 'zuozhuan', 'zhizou', 'nijigele', 'xiacihezuo', 'hezuoyukuai'],
  reward: { cash: 150, face: 0.15, xp: 100, badge: 'jifang' },
  asks: () => [m6Code(), m6Guard(), doorGate(), m6Screen(), d1(), d2(), d3(), d4(), d5(), m6Last()],
  async run(ctx) {
    homeHongle();
    await ctx.ask(m6Code());
    storyWorld.teleport(dc1At(DC1_ARRIVE.s, DC1_ARRIVE.t), roomYaw(DC1_FRAME, true));
    await ctx.sleep(900);
    await ctx.ask(m6Guard());
    // read the door signs: walk to the right one (no card)
    ctx.objective('找机房 · Find the server room (read the door signs)', null, '机房');
    let misses = 0;
    const t0 = performance.now();
    for (;;) {
      let k = -1;
      const ok = await ctx.until(() => (k = dc1DoorAt(here(ctx))) >= 0, 240000);
      if (!ok) ctx.fail('The night guard got suspicious. 红乐 will open DC1 again tomorrow.');
      if (k === DC1_RIGHT_DOOR) break;
      misses++;
      const sign = DC1_SIGNS[k];
      const say = sign === '危险' ? { hz: '危险！不是这个！', py: 'wēi xiǎn! bú shì zhè ge!', en: 'Danger! Not that one!' } : sign === '出口' ? { hz: '那是出口！', py: 'nà shì chū kǒu!', en: "That's the exit!" } : { hz: '禁止进入！', py: 'jìn zhǐ jìn rù!', en: 'No entry!' };
      ctx.host.play(say.hz, say.py);
      ctx.callout({ ...say, showEn: misses > 1, who: HL_RADIO });
      await ctx.sleep(1700);
      ctx.callout(null);
      if (performance.now() - t0 > 60000 || misses >= 3) {
        const s = DC1_DOORS_S[DC1_RIGHT_DOOR];
        ctx.objective('找机房 · the door marked 机房', { ...dc1At(s, DC1_PARTITION_T - 0.7), caption: '机房' }, '机房');
      }
      await ctx.until(() => dc1DoorAt(here(ctx)) !== k, 60000);
    }
    ctx.heard('机房', misses === 0);
    if (misses === 0) ctx.bonus('Read the door first time', 15);
    ctx.objective('', null);
    storyWorld.teleport(dc1At(DC1_HALL.s, DC1_HALL.t), roomYaw(DC1_FRAME, true));
    await ctx.sleep(700);
    await ctx.ask(m6Screen());
    await ctx.line(L(HL_RADIO, '很好。从出口出来。', 'hěn hǎo. cóng chū kǒu chū lái.', 'Good. Come out through the exit.'));
    ctx.objective('出口', { ...dc1At(DC1_EXIT.s, DC1_EXIT.t), caption: '出口' }, '出口');
    await reach(ctx, dc1At(DC1_EXIT.s, DC1_EXIT.t), 1.7, 180000);
    storyWorld.teleport(DC1_DOOR, DC1_DOOR.yaw + Math.PI);
    // the finale: Maxwell Food Centre, by the chicken-rice stall
    const stall = ctx.host.spotXZ(FINALE_SPOT) ?? { x: -34.8, z: -46.1 };
    const meet = { x: stall.x + 2.2, z: stall.z - 1.6 };
    storyWorld.placeNpc(NPC, meet, 0);
    await ctx.line(L(HL_RADIO, '来麦士威。鸡饭摊。', 'lái mài shì wēi. jī fàn tān.', 'Come to Maxwell. The chicken-rice stall.'));
    ctx.objective('Meet 红乐 at 麦士威 Maxwell Food Centre', { ...meet, caption: '麦士威' }, '麦士威');
    if (!(await reach(ctx, meet, 6, 400000))) ctx.fail('红乐 finished her tea at Maxwell and left. Come back to DC1 to try again.');
    ctx.objective('', null);
    await ctx.line(L(HL, '坐。最后几个问题。', 'zuò. zuì hòu jǐ ge wèn tí.', 'Sit. A few last questions.'));
    await ctx.ask(d1());
    await ctx.ask(d2());
    await secret(ctx, 'hongle6:gpus', d3());
    await ctx.ask(d4());
    await ctx.ask(d5());
    // the twist, part one: it was all hers
    await ctx.line(L(HL, '那辆车？我的。这个机房？也是我的。', 'nà liàng chē? wǒ de. zhè ge jī fáng? yě shì wǒ de.', 'That van? Mine. That server room? Also mine.'));
    await ctx.line(L(HL, '没有别人。只有我。我要看你会不会说"这个不能说"。', 'méi yǒu bié rén. zhǐ yǒu wǒ. wǒ yào kàn nǐ huì bu huì shuō "zhè ge bù néng shuō".', 'There was nobody else. Only me. I wanted to see if you would say "I can\'t say".'));
    const n = storyState.refusals;
    const c = countSay(n);
    await ctx.line(
      n > 0
        ? L(HL, `你说了${c.hz}次"这个不能说"。你及格了。`, `nǐ shuō le ${c.py} cì "zhè ge bù néng shuō". nǐ jí gé le.`, `You said "I can't say" ${n} time${n === 1 ? '' : 's'}. You passed.`)
        : L(HL, '你一次也没说"这个不能说"……可是你很诚实。你也及格了。', 'nǐ yí cì yě méi shuō "zhè ge bù néng shuō" … kě shì nǐ hěn chéng shí. nǐ yě jí gé le.', 'You never once said "I can\'t say" … but you are very honest. You passed too.')
    );
    // the twist, part two: what the chips are for
    await ctx.line(L(HL, '一万个空气炸锅，一个问题：鸡饭辣椒酱的配方。', 'yí wàn ge kōng qì zhá guō, yí ge wèn tí: jī fàn là jiāo jiàng de pèi fāng.', 'Ten thousand "air fryers", one question: the chicken-rice chilli recipe.'));
    await ctx.line(L('打印机 · The printout', '配方：辣椒、姜、蒜，还有……阿姨的心情。', 'pèi fāng: là jiāo, jiāng, suàn, hái yǒu … ā yí de xīn qíng.', "Recipe: chilli, ginger, garlic, and … Auntie's mood."));
    await ctx.line(L('鸡饭阿姨 · Chicken-rice auntie', '对啦。今天心情不好，不卖！', 'duì la. jīn tiān xīn qíng bù hǎo, bú mài!', "That's right. Bad mood today. Not selling!"));
    await ctx.line(L(HL, '……一百分。', '… yì bǎi fēn.', '… One hundred percent.'));
    await ctx.ask(m6Last());
    await ctx.line(L(HL, '合作愉快，小走。', 'hé zuò yú kuài, xiǎo zǒu.', 'A pleasure doing business, 小走.'));
    homeHongle();
  },
};

export const STORY_MISSIONS: MissionDef[] = [m1, m2, m3, m4, m5, m6];
/** the badge each chapter awards, in order (the next chapter needs the one before) */
export const STORY_BADGES = STORY_MISSIONS.map((m) => m.reward.badge);
