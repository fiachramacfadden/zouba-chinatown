// The six street side missions, action first (docs/learn/LEARN_UX.md §8, workstream f). Each one teaches
// 1-3 items in place, at the moment they are needed, and you use them as you do the thing: order and
// carry your tray, drive the fare, wave down the right bus, haggle, walk the tourist there, stop for
// the police. Lines are subtitles while you play; at most one brief choice per mission.
// Simplified Chinese as used in Singapore; pinyin one syllable per character, as in the lexicon.
import type { QuizDef } from '../game/progression';
import type { ChoiceDef, Line, MissionCtx, MissionDef, Pt, Scene } from './types';
import { opt } from './types';
import { choiceQuiz } from './runner';
import { INTERIOR_MISSIONS } from '../interiors/missions';
import { STORY_MISSIONS } from '../story/missions';

/** a line in Chinese (known or just-taught words only), English under it */
const L = (who: string, hz: string, py: string, en: string, showEn = true): Line => ({ who, hz, py, en, showEn });
/** an English line with the odd known or taught word in it */
const E = (who: string, en: string): Line => ({ who, hz: '', py: '', en });
/** something you used by doing it (a gate proof for the quiz gate) */
const did = (id: string, hz: string, py: string, en: string): QuizDef => ({ id, title: '', prompt: '', options: [opt(hz, py, en)], correctIndex: 0, tests: [hz] });

// ---------------------------------------------------------------- 1. Order chicken rice at Tian Tian
const AUNTIE_TT = 'Tian Tian auntie';
const S_CR = {
  order: {
    teach: ['hainanjifan', 'fen'],
    choice: true,
    lines: [
      E(AUNTIE_TT, '你好! 鸡饭?'),
      E(AUNTIE_TT, 'Our 海南鸡饭. The best in Maxwell.'),
      E(AUNTIE_TT, 'How many 份?'),
      E(AUNTIE_TT, 'Five 份? You are eating five by yourself?'),
      E(AUNTIE_TT, 'One 海南鸡饭. Five dollars.'),
    ],
  },
  tray: { lines: [E(AUNTIE_TT, 'Find a seat. Enjoy!'), E('', 'Every free table has a tissue packet on it. You find the one without. The rice is perfect.')] },
} satisfies Record<string, Scene>;
const crHowMany = (): ChoiceDef => ({
  id: 'm-fen',
  prompt: 'How many 份?',
  tests: ['份'],
  hint: '份 is a portion: one plate.',
  options: [
    { hz: '1 份', en: 'One plate', right: true },
    { hz: '5 份', en: 'Five plates', reply: S_CR.order.lines[3] },
  ],
});

const chickenRice: MissionDef = {
  id: 'chickenrice',
  cn: '点鸡饭',
  py: 'diǎn jī fàn',
  title: 'Order chicken rice',
  blurb: 'The lunch queue at Tian Tian, Maxwell. Order, pay, and find a seat.',
  glyph: '鸡',
  giver: 'Tian Tian auntie',
  startSpot: 'stall-tiantian',
  radius: 5.5,
  needs: ['jifan', 'nihao'],
  unlockHint: 'Learn 鸡饭 at Tian Tian',
  teach: ['hainanjifan', 'fen'],
  uses: ['jifan', 'nihao'],
  scenes: S_CR,
  reward: { cash: 30, face: 0.08, xp: 35, badge: 'diancai' },
  asks: () => [choiceQuiz(crHowMany())],
  async run(ctx) {
    const o = S_CR.order.lines;
    const stall = { spot: 'stall-tiantian' };
    await ctx.line(o[0]);
    await ctx.teach('hainanjifan', stall);
    await ctx.line(o[1]);
    await ctx.teach('fen', stall);
    await ctx.line(o[2]);
    await ctx.choose(crHowMany());
    ctx.heard('海南鸡饭', true);
    await ctx.line(o[4]);
    if (await ctx.prompt({ key: 'KeyE', verb: 'Pay', hz: '', en: '$5 note', recall: true, ms: 10000 })) ctx.bonus('Paid the auntie', -5);
    await ctx.line(S_CR.tray.lines[0]);
    const seat = ctx.host.spotXZ('seat-maxwell');
    if (seat) {
      ctx.objective('Carry your tray to a seat', { ...seat, caption: 'Seat' }, 'Seat');
      await ctx.until(() => {
        const t = ctx.host.tel();
        return Math.hypot(t.x - seat.x, t.z - seat.z) < 2.6;
      }, 120000);
      ctx.objective('', null);
    }
    await ctx.line(S_CR.tray.lines[1]);
  },
};

// ---------------------------------------------------------------- 2. Taxi fares (Uncle Tan's taxi)
const FARES = [
  { dest: 'temple', id: 'foyasi', hz: '佛牙寺', py: 'fó yá sì', en: 'Buddha Tooth Relic Temple', who: 'An auntie with temple flowers' },
  { dest: 'maxwell', id: 'maishiwei', hz: '麦士威', py: 'mài shì wēi', en: 'Maxwell Food Centre', who: 'A hungry office worker' },
  { dest: 'pagoda', id: 'st-pagoda-street', hz: '宝塔街', py: 'bǎo tǎ jiē', en: 'Pagoda Street', who: 'A tourist with a camera' },
];
const S_TX = {
  temple: { teach: ['foyasi'], lines: [L(FARES[0].who, '去佛牙寺！', 'qù fó yá sì!', 'To the Buddha Tooth Relic Temple!'), E(FARES[0].who, 'Here already? My son takes forty minutes. He stops for every bubble tea.')] },
  maxwell: { teach: ['maishiwei'], lines: [L(FARES[1].who, '去麦士威！', 'qù mài shì wēi!', 'To Maxwell Food Centre!'), E(FARES[1].who, 'If the chicken-rice queue is short, five stars. If not, three.')] },
  pagoda: { teach: ['st-pagoda-street'], lines: [L(FARES[2].who, '去宝塔街！', 'qù bǎo tǎ jiē!', 'To Pagoda Street!'), E(FARES[2].who, 'Perfect. Can you take a photo? … Of me. Not of your thumb.')] },
  start: { lines: [E('Uncle Tan', 'Take my 车. Two fares. They tell you where: listen for 去.')] },
} satisfies Record<string, Scene>;

const taxi: MissionDef = {
  id: 'taxi',
  cn: '载客',
  py: 'zài kè',
  title: 'Taxi fares',
  blurb: 'Uncle Tan lends you his blue taxi. Pick up two fares and drive them where they say.',
  glyph: '德',
  giver: 'Uncle Tan',
  startSpot: 'car-blue-taxi',
  radius: 5,
  needs: ['qu', 'che'],
  unlockHint: 'Learn 去 from Uncle Tan',
  teach: ['foyasi', 'maishiwei', 'st-pagoda-street'],
  uses: ['qu', 'che'],
  scenes: S_TX,
  reward: { cash: 40, face: 0.08, xp: 40, badge: 'zaike' },
  asks: () => FARES.map((f) => did(`m-fare-${f.dest}`, f.hz, f.py, f.en)),
  async run(ctx) {
    await ctx.line(S_TX.start.lines[0]);
    const blue = () => ctx.host.spotXZ('car-blue-taxi');
    if (!ctx.host.tel().isDriving) {
      const p = blue();
      ctx.objective('Get in the taxi (F)', p ? { ...p, caption: 'Taxi' } : null, 'Taxi');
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
      const f = FARES[k];
      const sc = S_TX[f.dest as 'temple' | 'maxwell' | 'pagoda'].lines;
      ctx.objective('A passenger is waving: pull over', null);
      if (!(await ctx.until(() => ctx.host.tel().speedKmh < 3, 9000))) ctx.host.stopCar();
      ctx.objective('', null);
      // the place name is the tool: taught as they say it, then you drive there
      await ctx.line(sc[0]);
      await ctx.teach(f.id);
      let result: boolean | null = null;
      if (!ctx.host.fare(f.dest, (ok) => (result = ok))) ctx.fail('No fare could start. Get back in the taxi and try again.');
      await ctx.until(() => result !== null, 240000);
      if (result !== true) ctx.fail('The passenger got out before the ride was done.');
      ctx.heard(f.hz, true);
      ctx.host.stopCar();
      await ctx.line(sc[1]);
    }
  },
};

// ---------------------------------------------------------------- 3. The bus number (stop 05069)
const AUNTIE_BUS = 'Auntie Koh';
const S_BUS = {
  stop: {
    teach: ['bashizhan', 'jihao'],
    choice: true,
    lines: [
      E(AUNTIE_BUS, '你好, young one. Is this the 巴士站 for HarbourFront?'),
      E(AUNTIE_BUS, 'My eyes are bad. 几号 goes to HarbourFront?'),
      E(AUNTIE_BUS, 'Number 80. Good. I choped the front of the queue with my umbrella. Watch for it with me.'),
      E(AUNTIE_BUS, '61? To Bukit Batok? No, no.'),
    ],
  },
  buses: {
    lines: [
      E('', 'A bus pulls in. The sign says 961.'),
      E(AUNTIE_BUS, '961? Not mine! Let it go.'),
      E('', 'Another bus. The sign says 80.'),
      E(AUNTIE_BUS, 'You let my bus go! … Never mind, the next 80 is close behind.'),
      E(AUNTIE_BUS, 'Number 80! My bus! Thank you, young one!'),
    ],
  },
} satisfies Record<string, Scene>;
const busWhich = (): ChoiceDef => ({
  id: 'm-route',
  prompt: '几号? The board: 80 HarbourFront · 61 Bt Batok · 961 Woodlands',
  tests: ['几号'],
  hint: 'Find HarbourFront on the board.',
  options: [
    { hz: '', en: '80', right: true },
    { hz: '', en: '61', reply: S_BUS.stop.lines[3] },
    { hz: '', en: '961', reply: S_BUS.buses.lines[1] },
  ],
});

const bus: MissionDef = {
  id: 'bus',
  cn: '坐巴士',
  py: 'zuò bā shì',
  title: 'Read the bus number',
  blurb: 'Auntie Koh at bus stop 05069 cannot read the numbers any more. Get her on the right bus.',
  glyph: '巴',
  giver: 'Auntie Koh',
  startSpot: 'npc-bus-auntie',
  radius: 4.5,
  needs: ['nihao', 'zaijian'],
  unlockHint: 'Say goodbye (再见) to Uncle Tan at his bus stop',
  teach: ['bashizhan', 'jihao'],
  uses: ['nihao'],
  scenes: S_BUS,
  reward: { cash: 25, face: 0.1, xp: 30, badge: 'zuobashi' },
  asks: () => [choiceQuiz(busWhich())],
  async run(ctx) {
    const s = S_BUS.stop.lines;
    const her = { spot: 'npc-bus-auntie' };
    await ctx.teach('bashizhan', her);
    await ctx.line(s[0]);
    await ctx.teach('jihao', her);
    await ctx.line(s[1]);
    await ctx.choose(busWhich());
    await ctx.line(s[2]);
    // the buses come in: wave down the right one (E), let the wrong one go
    const b = S_BUS.buses.lines;
    await ctx.sleep(1500);
    await ctx.line(b[0]);
    const wrong = await ctx.prompt({ key: 'KeyE', verb: 'Wave it down', hz: '', en: 'Bus 961', recall: true, ms: 4000 });
    if (wrong) await ctx.line(b[1]);
    await ctx.sleep(1500);
    await ctx.line(b[2]);
    const right = await ctx.prompt({ key: 'KeyE', verb: 'Wave it down', hz: '', en: 'Bus 80', recall: true, ms: 7000 });
    ctx.heard('几号', right && !wrong);
    if (!right) await ctx.line(b[3]);
    ctx.host.react('npc-bus-auntie', 'wave', 3000);
    await ctx.line(b[4]);
  },
};

// ---------------------------------------------------------------- 4. Ask the price and haggle (Pagoda St)
const SIEW = 'Auntie Siew';
const S_HG = {
  stall: {
    teach: ['taiguile', 'pianyiyidian'],
    lines: [
      E(SIEW, 'Come, come! Magnets, lanterns, all got!'),
      L('You', '多少钱？', 'duō shao qián?', 'How much?'),
      E(SIEW, 'This one? Twenty dollars!'),
      L('You', '太贵了！', 'tài guì le!', 'Too expensive!'),
      E(SIEW, 'Too expensive? OK, eighteen.'),
      L('You', '便宜一点！', 'pián yi yì diǎn!', 'A bit cheaper!'),
      E(SIEW, 'Aiyoh. Fifteen. Last price! … Today’s last price. Tomorrow got another one.'),
      E(SIEW, 'You really know how to haggle! Come again!'),
      E(SIEW, 'Twenty is a good price, you know!'),
    ],
  },
} satisfies Record<string, Scene>;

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
  teach: ['taiguile', 'pianyiyidian'],
  uses: ['duoshaoqian'],
  scenes: S_HG,
  reward: { cash: 25, face: 0.1, xp: 35, badge: 'huanjia' },
  asks: () => [did('m-taiguile', '太贵了', 'tài guì le', 'too expensive'), did('m-pianyi', '便宜一点', 'pián yi yì diǎn', 'a bit cheaper')],
  async run(ctx) {
    const s = S_HG.stall.lines;
    const her = { spot: 'npc-souvenir-auntie' };
    await ctx.line(s[0]);
    await ctx.prompt({ key: 'KeyE', verb: 'Pick up', hz: '', en: 'a red lantern magnet', recall: true, ms: 10000 });
    // 多少钱 is yours already: the cue is in English, the hanzi shows when you say it
    const asked = await ctx.prompt({ key: 'KeyT', verb: 'Ask', hz: '多少钱', py: 'duō shao qián', en: 'How much?', recall: true, ms: 9000 });
    ctx.heard('多少钱', asked);
    if (asked) await ctx.line(s[1]);
    ctx.host.react('npc-souvenir-auntie', 'laugh', 2000);
    await ctx.line(s[2]);
    await ctx.teach('taiguile', her);
    const t1 = await ctx.prompt({ key: 'KeyT', verb: 'Say', hz: '太贵了', py: 'tài guì le', en: 'Too expensive!', ms: 9000 });
    ctx.heard('太贵了', t1);
    if (!t1) {
      await ctx.line(s[8]);
      ctx.bonus('Paid full price', -20);
      return;
    }
    await ctx.play([s[3], s[4]]);
    await ctx.teach('pianyiyidian', her);
    const t2 = await ctx.prompt({ key: 'KeyT', verb: 'Say', hz: '便宜一点', py: 'pián yi yì diǎn', en: 'A bit cheaper!', ms: 9000 });
    ctx.heard('便宜一点', t2);
    if (t2) await ctx.play([s[5], s[6]]);
    await ctx.prompt({ key: 'KeyE', verb: 'Pay', hz: '', en: t2 ? '$15' : '$18', recall: true, ms: 9000 });
    ctx.bonus(t2 ? 'Haggled $5 off' : 'Haggled $2 off', t2 ? 5 : 2);
    await ctx.line(s[7]);
  },
};

// ---------------------------------------------------------------- 5. Lost tourist: walk him to the temple
const WANG = 'Mr Wang';
const TEMPLE: Pt = { x: -6.5, z: 42.0 };
const DIR_HZ = ['左转', '右转', '直走'] as const;
const DIR_PY = ['zuǒ zhuǎn', 'yòu zhuǎn', 'zhí zǒu'];
const DIR_EN = ['turn left', 'turn right', 'go straight'];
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
const S_TO = {
  meet: {
    teach: ['zuozhuan', 'youzhuan', 'zhizou'],
    choice: true,
    lines: [
      E(WANG, 'Excuse me! The Buddha Tooth temple, 在哪里?'),
      E('', 'He shows you a paper map. It is upside down.'),
      E(WANG, 'Tell me in Mandarin, please. I am practising too.'),
      E(WANG, 'That way? But the minimap says… never mind. Which way?'),
      E(WANG, 'OK, lead the way!'),
    ],
  },
  walk: {
    lines: [
      E(WANG, 'And now? Face the way and tell me.'),
      L('You', '直走。', 'zhí zǒu.', 'Straight on.'),
      E(WANG, '直走? That way is a wall!'),
      E(WANG, 'Here! The temple is beautiful! … Ah. My map was for a different city.'),
    ],
  },
} satisfies Record<string, Scene>;
const wayChoice = (want: 0 | 1 | 2, alsoOk: (0 | 1 | 2)[]): ChoiceDef => ({
  id: 'm-way',
  prompt: 'From where you face, which way is the temple? (your minimap)',
  tests: [DIR_HZ[want]],
  hint: 'Look at the 佛 marker on your minimap.',
  options: DIR_HZ.map((hz, i) => ({ hz, py: DIR_PY[i], en: DIR_EN[i], right: i === want || alsoOk.includes(i as 0 | 1 | 2), reply: S_TO.meet.lines[3] })),
});

const tourist: MissionDef = {
  id: 'tourist',
  cn: '带路',
  py: 'dài lù',
  title: 'Lost tourist',
  blurb: 'Mr Wang is turned around on Smith Street with a paper map. Walk him to the temple.',
  glyph: '路',
  giver: 'Mr Wang',
  startSpot: 'npc-lost-tourist',
  radius: 4.5,
  needs: ['zainali'],
  unlockHint: 'Ask a passer-by the way (在哪里)',
  teach: ['zuozhuan', 'youzhuan', 'zhizou'],
  uses: ['zainali'],
  scenes: S_TO,
  reward: { cash: 30, face: 0.12, xp: 35, badge: 'dailu' },
  asks: (): QuizDef[] => [...[wayChoice(0, []), wayChoice(1, []), wayChoice(2, []), wayChoice(2, [0]), wayChoice(1, [2])].map(choiceQuiz), did('m-way2', '直走', 'zhí zǒu', 'go straight')],
  async run(ctx) {
    const m = S_TO.meet.lines;
    const him = { spot: 'npc-lost-tourist' };
    await ctx.play([m[0], m[1], m[2]]);
    await ctx.teach('zuozhuan', him);
    await ctx.teach('youzhuan', him);
    await ctx.teach('zhizou', him);
    const target = () => ctx.host.spotXZ('landmark-temple') ?? TEMPLE;
    const mark = () => ({ ...target(), caption: '佛' });
    ctx.objective('Show Mr Wang the way to the temple', mark(), '佛');
    const t = ctx.host.tel();
    const d = dirTo(t, t.yaw, target());
    await ctx.choose(wayChoice(d.want, d.alsoOk));
    await ctx.line(m[4]);
    ctx.host.follow('npc-lost-tourist');
    ctx.objective('Walk Mr Wang to the temple (he follows you)', mark(), '佛');
    const dist = () => {
      const q = ctx.host.tel();
      const p = target();
      return Math.hypot(p.x - q.x, p.z - q.z);
    };
    const start = dist();
    const half = await ctx.until(() => dist() < Math.max(22, start * 0.55) && !ctx.host.tel().isDriving, 240000);
    if (!half) {
      ctx.host.follow(null);
      ctx.fail('Mr Wang got tired of waiting and asked someone else.');
    }
    if (dist() > 22) {
      // halfway: face the temple and say 直走 (doing it is the answer)
      const w = S_TO.walk.lines;
      await ctx.line(w[0]);
      let ok = false;
      for (let k = 0; k < 2 && !ok; k++) {
        if (!(await ctx.prompt({ key: 'KeyT', verb: 'Face the temple and say', hz: '直走', py: 'zhí zǒu', en: 'Straight on', ms: 15000 }))) break;
        const q = ctx.host.tel();
        ok = dirTo(q, q.yaw, target()).want === 2;
        await ctx.line(ok ? w[1] : w[2]);
      }
      ctx.heard('直走', ok);
    }
    const there = await ctx.until(() => dist() < 16, 240000);
    ctx.host.follow(null);
    if (!there) ctx.fail('Mr Wang got tired of waiting and asked someone else.');
    ctx.objective('', null);
    ctx.host.react('npc-lost-tourist', 'wave', 3000);
    await ctx.line(S_TO.walk.lines[3]);
  },
};

// ---------------------------------------------------------------- 6. Police chase: understand the callouts
export const CALLOUTS = {
  stop: { hz: '停车！', py: 'tíng chē!', en: 'Stop the car!' },
  out: { hz: '下车！', py: 'xià chē!', en: 'Get out of the car!' },
};
export const calloutGate = (k: keyof typeof CALLOUTS): QuizDef => did(`m-callout-${k}`, k === 'stop' ? '停车' : '下车', CALLOUTS[k].py, CALLOUTS[k].en);
const POLICE = '警察 Police';
const S_CH = {
  car: { teach: ['tingche'], lines: [E('', 'The police here shout in Mandarin. 停车: stop the car.'), E('', 'Now floor it.')] },
  stop: {
    teach: ['duibuqi'],
    lines: [
      E(POLICE, 'You were driving much too fast.'),
      E('', 'Say sorry: 对不起.'),
      L('You', '对不起。', 'duì bu qǐ.', 'Sorry.'),
      E(POLICE, 'OK. A warning this time. And please signal. In Singapore we believe in signals.'),
      E(POLICE, 'No sorry? Twenty-dollar fine. Drive carefully!'),
      E('Police radio', 'He got away! Next time!'),
    ],
  },
} satisfies Record<string, Scene>;

const chase: MissionDef = {
  id: 'chase',
  cn: '听懂',
  py: 'tīng dǒng',
  title: 'Police chase',
  blurb: 'Take the red saloon on Sago Street for a fast spin. When the police shout, do what they say.',
  glyph: '警',
  giver: 'The red saloon',
  startSpot: 'car-red-gt',
  radius: 5,
  needs: ['che', 'xiache'],
  unlockHint: 'Drive a car (车) and pull a driver out (下车)',
  teach: ['tingche', 'duibuqi'],
  uses: ['xiache', 'che'],
  scenes: S_CH,
  reward: { cash: 35, face: 0.06, xp: 45, badge: 'tingdong' },
  asks: () => [calloutGate('stop'), calloutGate('out'), did('m-sorry', '对不起', 'duì bu qǐ', 'sorry')],
  async run(ctx) {
    const h = ctx.host;
    const car = () => h.spotXZ('car-red-gt');
    // 停车 before you drive: nothing is taught at the wheel
    await ctx.line(S_CH.car.lines[0]);
    await ctx.teach('tingche', { spot: 'car-red-gt' });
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
    let stopped = false;
    let stopRounds = 0;
    for (let round = 0; round < 3 && !stopped; round++) {
      stopRounds = round + 1;
      if (h.stars() === 0) break;
      ctx.callout({ ...CALLOUTS.stop, showEn: round > 0, who: POLICE });
      stopped = await ctx.until(() => h.tel().speedKmh < 3 || ctx.busted(), 12000);
      if (stopped && round === 0) ctx.bonus('Understood 停车', 30);
    }
    ctx.callout(null);
    if (stopRounds) ctx.heard('停车', stopped && stopRounds === 1);
    const s = S_CH.stop.lines;
    if (!stopped || h.stars() === 0) {
      if (h.stars() > 0) {
        ctx.objective('Lose the police (stay out of sight)', null);
        await ctx.until(() => h.stars() === 0, 120000);
      }
      ctx.objective('', null);
      await ctx.line(s[5]);
      return;
    }
    let out = false;
    for (let round = 0; round < 2 && !out; round++) {
      ctx.callout({ ...CALLOUTS.out, showEn: round > 0, who: POLICE });
      out = await ctx.until(() => !h.tel().isDriving, 12000);
      if (out && round === 0) ctx.bonus('Understood 下车', 30);
      if (out || round === 1) ctx.heard('下车', out && round === 0);
    }
    ctx.callout(null);
    ctx.objective('', null);
    await ctx.line(s[0]);
    await ctx.teach('duibuqi');
    await ctx.line(s[1]);
    const sorry = await ctx.prompt({ key: 'KeyT', verb: 'Say', hz: '对不起', py: 'duì bu qǐ', en: 'Sorry', ms: 9000 });
    ctx.heard('对不起', sorry);
    h.resolveBusted(true);
    if (sorry) await ctx.play([s[2], s[3]]);
    else {
      ctx.bonus('Fine', -20);
      await ctx.line(s[4]);
    }
  },
};

// + the ordering scenes at the walk-in interiors (Ya Kun, Tong Ah, Lim Chee Guan, the medical hall, Giftmaster, 7-Eleven)
// + the six chapters of the 红乐 storyline (src/story/missions.ts), unlocked after the basics and chicken rice
export const MISSIONS: MissionDef[] = [chickenRice, taxi, bus, haggle, tourist, chase, ...INTERIOR_MISSIONS, ...STORY_MISSIONS];
export const MISSION_BY_ID: Record<string, MissionDef> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export type { MissionCtx };
