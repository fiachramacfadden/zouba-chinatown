// Ordering scenes at the walk-in interiors' counters (one side mission per place), action first: walk to
// the counter, the item you need is taught as the auntie or uncle names it, you say it (T) as you order,
// hand over the money (E), and collect. 1-3 new items each; at most one brief choice. Prices are the real
// ones on each menu (menus.ts), said in English: numbers belong to 黄老师's classes, not to a counter.
import type { QuizDef } from '../game/progression';
import type { ChoiceDef, Line, MissionCtx, MissionDef, Scene } from '../missions/types';
import { opt } from '../missions/types';
import { choiceQuiz } from '../missions/runner';

const L = (who: string, hz: string, py: string, en: string, showEn = true): Line => ({ who, hz, py, en, showEn });
const E = (who: string, en: string): Line => ({ who, hz: '', py: '', en });
const did = (id: string, hz: string, py: string, en: string): QuizDef => ({ id, title: '', prompt: '', options: [opt(hz, py, en)], correctIndex: 0, tests: [hz] });

/** order by saying it (T); the right line shows as yours when you do */
async function sayOrder(ctx: MissionCtx, hz: string, py: string, en: string, yours: Line) {
  const ok = await ctx.prompt({ key: 'KeyT', verb: 'Order', hz, py, en, ms: 10000 });
  ctx.heard(hz, ok);
  if (ok) await ctx.line(yours);
  return ok;
}
/** pay: hand the money over (E) */
async function pay(ctx: MissionCtx, en: string, cash: number) {
  await ctx.prompt({ key: 'KeyE', verb: 'Pay', hz: '', en, recall: true, ms: 10000 });
  ctx.bonus('Paid', -cash);
}

// ---------------------------------------------------------------- Ya Kun: a kaya toast set
const YK = 'Ya Kun counter auntie';
const S_YK = {
  counter: {
    teach: ['kayatusi', 'taocan'],
    choice: true,
    lines: [
      E(YK, '你好! Our 咖椰吐司 is famous.'),
      E(YK, 'The 套餐 comes with two soft eggs and a drink.'),
      L('You', '咖椰吐司套餐。', 'kā yē tǔ sī tào cān.', 'A kaya toast set.'),
      E(YK, 'Coffee or tea with the set?'),
      E(YK, 'Six thirty. Watch the board for your number.'),
      E('', 'Number 47. Your tray: toast, eggs, and your drink.'),
    ],
  },
} satisfies Record<string, Scene>;
const ykDrink = (): ChoiceDef => ({ id: 'yk-drink', prompt: 'Coffee or tea with the set?', tests: [], options: [{ hz: '', en: 'Kopi', right: true }, { hz: '', en: 'Teh', right: true }] });
const yakunMission: MissionDef = {
  id: 'yakun',
  cn: '点咖椰吐司',
  py: 'diǎn kā yē tǔ sī',
  title: 'Kaya toast at Ya Kun',
  blurb: 'Ya Kun Kaya Toast on South Bridge Road. Order the classic set at the counter.',
  glyph: '吐',
  giver: YK,
  startSpot: 'interior-yakun',
  radius: 2.6,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['kayatusi', 'taocan'],
  uses: ['nihao'],
  scenes: S_YK,
  reward: { cash: 20, face: 0.05, xp: 30, badge: 'diancai' },
  asks: () => [did('yk-order', '咖椰吐司套餐', 'kā yē tǔ sī tào cān', 'a kaya toast set')],
  async run(ctx) {
    const s = S_YK.counter.lines;
    const counter = { spot: 'interior-yakun' };
    await ctx.line(s[0]);
    await ctx.teach('kayatusi', counter);
    await ctx.line(s[1]);
    await ctx.teach('taocan', counter);
    await sayOrder(ctx, '咖椰吐司套餐', 'kā yē tǔ sī tào cān', 'A kaya toast set', s[2]);
    await ctx.line(s[3]);
    await ctx.choose(ykDrink());
    await ctx.line(s[4]);
    await pay(ctx, '$6.30', 6);
    await ctx.sleep(1500);
    await ctx.line(s[5]);
  },
};

// ---------------------------------------------------------------- Tong Ah: kopi-O at the drinks stall
const TA = 'Tong Ah uncle';
const S_TA = {
  counter: {
    teach: ['kopi-o', 'bei'],
    lines: [
      E(TA, 'Drink? Black with sugar is 咖啡乌. Kopi-O.'),
      E(TA, 'One 杯?'),
      L('You', '咖啡乌。', 'kā fēi wū.', 'A kopi-O.'),
      E(TA, 'Two dollars. Sit anywhere. Except there. And there. Those are choped.'),
    ],
  },
} satisfies Record<string, Scene>;
const tongahMission: MissionDef = {
  id: 'tongah',
  cn: '叫咖啡乌',
  py: 'jiào kā fēi wū',
  title: 'Kopi-O at Tong Ah',
  blurb: 'Tong Ah Eating House, Keong Saik Road, since 1939. Order your kopi the local way.',
  glyph: '乌',
  giver: TA,
  startSpot: 'interior-tongah',
  radius: 2.6,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['kopi-o', 'bei'],
  uses: [],
  scenes: S_TA,
  reward: { cash: 15, face: 0.04, xp: 25, badge: 'diancai' },
  asks: () => [did('ta-order', '咖啡乌', 'kā fēi wū', 'kopi-O')],
  async run(ctx) {
    const s = S_TA.counter.lines;
    const counter = { spot: 'interior-tongah' };
    await ctx.teach('kopi-o', counter);
    await ctx.line(s[0]);
    await ctx.teach('bei', counter);
    await ctx.line(s[1]);
    await sayOrder(ctx, '咖啡乌', 'kā fēi wū', 'A kopi-O', s[2]);
    await pay(ctx, '$2', 2);
    await ctx.line(s[3]);
  },
};

// ---------------------------------------------------------------- Lim Chee Guan: half a kilo of bak kwa
const LCG = 'Lim Chee Guan uncle';
const S_LCG = {
  counter: {
    teach: ['rougan', 'bangongjin'],
    lines: [
      E(LCG, '肉干? Sliced pork is our best.'),
      E(LCG, 'By weight. 半公斤 is the usual.'),
      L('You', '半公斤肉干。', 'bàn gōng jīn ròu gān.', 'Half a kilo of bak kwa.'),
      L('You', '多少钱？', 'duō shao qián?', 'How much?'),
      E(LCG, 'Forty dollars. Happy New Year!'),
    ],
  },
} satisfies Record<string, Scene>;
const lcgMission: MissionDef = {
  id: 'limcheeguan',
  cn: '买肉干',
  py: 'mǎi ròu gān',
  title: 'Bak kwa at Lim Chee Guan',
  blurb: 'Lim Chee Guan, New Bridge Road, since 1938. Queue, ask for your bak kwa by weight, pay.',
  glyph: '肉',
  giver: LCG,
  startSpot: 'interior-limcheeguan',
  radius: 2.6,
  needs: ['nihao', 'duoshaoqian'],
  unlockHint: 'Say 你好 and learn 多少钱 first',
  teach: ['rougan', 'bangongjin'],
  uses: ['duoshaoqian'],
  scenes: S_LCG,
  reward: { cash: 20, face: 0.05, xp: 30, badge: 'diancai' },
  asks: () => [did('lcg-order', '半公斤肉干', 'bàn gōng jīn ròu gān', 'half a kilo of bak kwa')],
  async run(ctx) {
    const s = S_LCG.counter.lines;
    const counter = { spot: 'interior-limcheeguan' };
    await ctx.teach('rougan', counter);
    await ctx.line(s[0]);
    await ctx.teach('bangongjin', counter);
    await ctx.line(s[1]);
    await sayOrder(ctx, '半公斤肉干', 'bàn gōng jīn ròu gān', 'Half a kilo of bak kwa', s[2]);
    const asked = await ctx.prompt({ key: 'KeyT', verb: 'Ask', hz: '多少钱', py: 'duō shao qián', en: 'How much?', recall: true, ms: 8000 });
    ctx.heard('多少钱', asked);
    if (asked) await ctx.line(s[3]);
    await ctx.line(s[4]);
    await pay(ctx, '$40', 40);
  },
};

// ---------------------------------------------------------------- Thye Shan Medical Hall: wolfberries
const MH = 'medical hall auntie';
const S_MH = {
  counter: {
    teach: ['gouqi'],
    choice: true,
    lines: [
      E(MH, '你好. For soup? You want 枸杞.'),
      E(MH, 'That one? That is ginseng. Very expensive!'),
      E(MH, 'A hundred grams, five dollars. Just a little in your soup.'),
    ],
  },
} satisfies Record<string, Scene>;
const mhJar = (): ChoiceDef => ({
  id: 'mh-jar',
  prompt: 'She points at the jars: 枸杞?',
  tests: ['枸杞'],
  hint: '枸杞 are the little red berries.',
  options: [
    { hz: '', en: 'Little red berries', right: true },
    { hz: '', en: 'A big pale root', reply: S_MH.counter.lines[1] },
    { hz: '', en: 'Dried yellow flowers', reply: E(MH, 'Those are flowers for tea. The red ones!') },
  ],
});
const medhallMission: MissionDef = {
  id: 'medhall',
  cn: '买枸杞',
  py: 'mǎi gǒu qǐ',
  title: 'Herbs at the medical hall',
  blurb: 'Thye Shan Medical Hall on New Bridge Road, since 1955. Buy wolfberries for soup.',
  glyph: '药',
  giver: MH,
  startSpot: 'interior-medhall',
  radius: 2.6,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['gouqi'],
  uses: ['nihao'],
  scenes: S_MH,
  reward: { cash: 15, face: 0.04, xp: 25, badge: 'diancai' },
  asks: () => [choiceQuiz(mhJar())],
  async run(ctx) {
    const s = S_MH.counter.lines;
    await ctx.teach('gouqi', { spot: 'interior-medhall' });
    await ctx.line(s[0]);
    await ctx.choose(mhJar());
    await ctx.line(s[2]);
    await pay(ctx, '$5', 5);
  },
};

// ---------------------------------------------------------------- Giftmaster: fridge magnets, 3 for $10
const SV = 'souvenir shop auntie';
const S_SV = {
  counter: {
    teach: ['bingxiangtie'],
    lines: [
      E(SV, 'Magnets! 冰箱贴, three for ten dollars.'),
      L('You', '冰箱贴。', 'bīng xiāng tiē.', 'Fridge magnets.'),
      E(SV, 'Three? Good choice. Thank you, come again!'),
    ],
  },
} satisfies Record<string, Scene>;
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
  teach: ['bingxiangtie'],
  uses: [],
  scenes: S_SV,
  reward: { cash: 15, face: 0.04, xp: 25, badge: 'diancai' },
  asks: () => [did('sv-order', '冰箱贴', 'bīng xiāng tiē', 'fridge magnets')],
  async run(ctx) {
    const s = S_SV.counter.lines;
    await ctx.teach('bingxiangtie', { spot: 'interior-souvenir' });
    await ctx.line(s[0]);
    await ctx.prompt({ key: 'KeyE', verb: 'Pick', hz: '', en: 'three magnets off the rack', recall: true, ms: 10000 });
    await sayOrder(ctx, '冰箱贴', 'bīng xiāng tiē', 'Fridge magnets', s[1]);
    await pay(ctx, '$10', 10);
    await ctx.line(s[2]);
  },
};

// ---------------------------------------------------------------- 7-Eleven Club St: a drink at the counter
const SE = '7-Eleven cashier';
const S_SE = {
  door: { teach: ['huanyingguanglin'], lines: [L(SE, '欢迎光临！', 'huān yíng guāng lín!', 'Welcome!')] },
  fridge: {
    teach: ['juhuacha'],
    choice: true,
    lines: [E('', 'The drinks fridge. You want the 菊花茶.'), E('', 'That is plain water. Look for the flowers on the pack.'), E(SE, 'One sixty. Thank you!')],
  },
} satisfies Record<string, Scene>;
const seFridge = (): ChoiceDef => ({
  id: 'se-fridge',
  prompt: 'Take the 菊花茶:',
  tests: ['菊花茶'],
  hint: '菊花 are chrysanthemum flowers: the yellow pack.',
  options: [
    { hz: '', en: 'Yellow pack with flowers', right: true },
    { hz: '', en: 'Clear bottle', reply: S_SE.fridge.lines[1] },
  ],
});
const sevenMission: MissionDef = {
  id: 'seven',
  cn: '便利店',
  py: 'biàn lì diàn',
  title: 'A drink at 7-Eleven',
  blurb: '7-Eleven, 50 Club Street, open 24 hours. Buy a chrysanthemum tea.',
  glyph: '便',
  giver: SE,
  startSpot: 'interior-seven',
  radius: 2.4,
  needs: ['nihao'],
  unlockHint: 'Say 你好 to someone first',
  teach: ['huanyingguanglin', 'juhuacha'],
  uses: [],
  scenes: S_SE,
  reward: { cash: 10, face: 0.03, xp: 20, badge: 'diancai' },
  asks: () => [choiceQuiz(seFridge())],
  async run(ctx) {
    await ctx.line(S_SE.door.lines[0]);
    await ctx.teach('huanyingguanglin', { spot: 'interior-seven' });
    ctx.heard('欢迎光临', true);
    await ctx.line(S_SE.fridge.lines[0]);
    await ctx.teach('juhuacha');
    await ctx.choose(seFridge());
    await ctx.line(S_SE.fridge.lines[2]);
    await pay(ctx, '$1.60', 2);
  },
};

/** The interior ordering scenes, appended to MISSIONS in src/missions/content.ts. */
export const INTERIOR_MISSIONS: MissionDef[] = [yakunMission, tongahMission, lcgMission, medhallMission, souvenirMission, sevenMission];
