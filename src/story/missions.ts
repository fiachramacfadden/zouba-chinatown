// 红乐 · "State Secrets & Air Fryers": the six story chapters as action missions (design: docs/story/HONGLE.md,
// pacing: docs/learn/LEARN_UX.md §8). You are always doing something: picking her up, driving her across
// town, finding the lantern, carrying boxes, haggling on her round, driving the van, sneaking into DC1.
// Her lines play as subtitles while you act. Each chapter teaches 1-3 items, in place, at the moment they
// are needed, and you use them as tools (the 名片 the guard asks for, 左边/右边 to find the lantern and
// follow her calls, 八楼 in the lift, 这个不能说 at reception, 太贵了 at the stall, 停车 on the mark, 机房 on
// the door, the 出口 before the alarm). Everything else is mostly English with words you already know.
// At most one brief choice per chapter. Every polite refusal is counted and quoted back in the finale.
// Simplified Chinese as used in Singapore; pinyin one syllable per character, as in the lexicon.
import type { QuizDef } from '../game/progression';
import type { Anchor, ChoiceDef, Line, MissionCtx, MissionDef, MissionNotice, Scene } from '../missions/types';
import { opt } from '../missions/types';
import { choiceQuiz } from '../missions/runner';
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
  DC1_W,
  DC1_D,
  OFFICE_W,
  OFFICE_D,
  DC1_PARTITION_T,
  FINALE_SPOT,
  LANTERN_RIGHT,
  LANTERNS,
  OFFICE_ARRIVE,
  OFFICE_FRAME,
  OFFICE_HONGLE,
  OFFICE_LIFT,
  ROUTE,
  SWEE_DOOR,
  SWEE_FACADE,
  dc1At,
  officeAt,
  roomYaw,
  type LanternId,
  type P,
} from './places';
import { DC1_EXIT, DC1_RIGHT_DOOR, DC1_SIGNS } from './rooms';
import { storyState } from './state';
import { storyWorld } from './world';

// ---------------------------------------------------------------- helpers
/** a line in Chinese (taught or known words only), with English under it */
const L = (who: string, hz: string, py: string, en: string, showEn = true): Line => ({ who, hz, py, en, showEn });
/** a line in English, with the odd known or taught word in it */
const E = (who: string, en: string): Line => ({ who, hz: '', py: '', en });
const HL = '红乐';
const HL_PHONE = '红乐 · phone';
const HL_RADIO = '红乐 · radio';
const NPC = 'npc-hongle';
const HER: Anchor = { spot: NPC };

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
const here = (ctx: MissionCtx): P => {
  const t = ctx.host.tel();
  return { x: t.x, z: t.z };
};
/** walk (or drive) to a point; false on timeout */
const reach = (ctx: MissionCtx, p: P, r: number, ms = 240000) => ctx.until(() => dist(here(ctx), p) < r, ms);
/** 红乐 goes home to Amoy Street Food Centre between scenes, once you are out of sight */
const homeHongle = () => storyWorld.placeNpc(NPC, AMOY_FC, 0.2);
function homeWhenAway(ctx: MissionCtx) {
  const t = setInterval(() => {
    const me = ctx.host.tel();
    const her = ctx.host.spotXZ(NPC);
    if (!her || Math.hypot(me.x - her.x, me.z - her.z) > 45) {
      clearInterval(t);
      homeHongle();
    }
  }, 1500);
}
/** put 红乐 at a meeting point, clear of anyone standing there (and of you) */
const placeHer = (ctx: MissionCtx, p: P, yaw?: number) => storyWorld.placeNpc(NPC, ctx.host.clear(p, 1.3), yaw);
/** she "gets in" your car: she rides with you (out of sight until you both arrive) */
const herInCar = (ctx: MissionCtx, dest: P) => placeHer(ctx, dest);

/** Get a car: any parked or passing car (F). Fails kindly after 3 minutes. */
async function getCar(ctx: MissionCtx, why = 'Get a car (F)') {
  if (ctx.host.tel().isDriving) return;
  const c = ctx.host.nearCar();
  ctx.objective(why, c ? { ...c, caption: '车' } : null, '车');
  if (!(await ctx.until(() => ctx.host.tel().isDriving, 180000))) ctx.fail('No car, no driver. Any car will do: walk up to one and press F.');
  ctx.objective('', null);
}
/** Drive up to 红乐 and pick her up. */
/** pull up near her: 18 m, because her table at Amoy Street Food Centre is 12.6 m from the road's centre */
async function pickUp(ctx: MissionCtx) {
  const p = ctx.host.spotXZ(NPC) ?? AMOY_FC;
  ctx.objective('Pick up 红乐', { ...p, caption: '红乐' }, '红乐');
  if (!(await ctx.until(() => ctx.host.tel().isDriving && dist(here(ctx), p) < 18, 240000))) ctx.fail('红乐 got a taxi instead. Pick her up next time.');
  ctx.host.stopCar();
  ctx.objective('', null);
}
/** Stop the car (the barrier, the kerb). The script waits a little, then stops it for you. */
async function pullUp(ctx: MissionCtx, text: string) {
  ctx.objective(text, null);
  if (!(await ctx.until(() => ctx.host.tel().speedKmh < 3, 9000))) ctx.host.stopCar();
  ctx.objective('', null);
}

// ---------------------------------------------------------------- the notice (before Chapter 1)
export const FICTION_NOTICE: MissionNotice = {
  title: 'This is a work of fiction and parody.',
  body: [
    '红乐, Megaswee Pte Ltd, and every person, company, deal, crate and air fryer in this story are invented. The story does not depict real events, real companies or real people, and it makes no claim about anyone’s conduct. Any resemblance to real persons or businesses is coincidental, and any resemblance to the news is satire.',
    'The streets are real; the spies are not. Please do not try to buy ten thousand air fryers.',
  ],
  cn: '本故事纯属虚构，是一部讽刺喜剧。人物、公司和事件都是编的。',
  py: 'běn gù shi chún shǔ xū gòu, shì yí bù fěng cì xǐ jù. rén wù, gōng sī hé shì jiàn dōu shì biān de.',
};

// ================================================================ Ch1 幸会 · The Business Card
// Meet her at her table, take her 名片 with both hands, get a car, pick her up, drive her to Swee Tower
// while she talks, and hand the guard at the car-park barrier the right card.
const S1 = {
  meet: {
    teach: ['ninhao', 'mingpian'],
    lines: [
      L(HL, '您好。', 'nín hǎo.', 'Hello. (您好: the polite 你好.)'),
      E(HL, 'I hear you are a good driver. I am 红乐. I run Megaswee.'),
      E(HL, 'My 名片. Take it with both hands.'),
      E(HL, 'Mm. Both hands. Good.'),
      E(HL, 'One hand? … Fine.'),
      E('', 'You hand her yours. It is a used kopi receipt. She files it with perfect dignity.'),
      E(HL, 'I need a driver. Get a 车. 走!'),
    ],
  },
  drive: {
    lines: [
      E(HL, '去 Cecil Street. Swee Tower.'),
      E(HL, 'Megaswee makes air fryers. Ten thousand of them.'),
      E(HL, 'Our office is small. Ten desks, one cat.'),
      E(HL, 'The cat is Head of Sales.'),
      E(HL, 'My 名片 is also a USB stick. And a ruler. Do not put it in the toaster.'),
      E(HL, 'Air fryers… I do love air.'),
      E(HL, 'If anyone asks, we are a normal company. Normal. Very normal.'),
      E(HL, 'You drive well. I will call you 小走. Little Walk.'),
    ],
  },
  barrier: {
    choice: true,
    lines: [
      E('Car-park guard', '您好! Card, please.'),
      E('Car-park guard', 'A kopi receipt? Ha. The 名片, please.'),
      E('Car-park guard', 'Megaswee. OK, go in. Your boss choped the visitor bay with a tissue packet. Since March.'),
      L('You', '您好！', 'nín hǎo!', 'Hello!'),
      E('Car-park guard', 'Wah, so polite!'),
    ],
  },
  bye: {
    lines: [E(HL, 'Good driving, 小走. Tomorrow I will text you.'), L(HL, '再见。', 'zài jiàn.', 'Goodbye.')],
  },
} satisfies Record<string, Scene>;

const c1Card = (): ChoiceDef => ({
  id: 'h1-card',
  prompt: 'The guard holds out his hand. Give him…',
  tests: ['名片'],
  hint: '名片 is her business card.',
  options: [
    { hz: '名片', py: 'míng piàn', en: "红乐's business card", right: true },
    { hz: '', en: 'Your kopi receipt', reply: S1.barrier.lines[1] },
  ],
});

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
  blurb: 'A stranger in red wants a driver. Meet her at Amoy Street Food Centre.',
  glyph: '红',
  giver: '红乐 Hóng Lè',
  startSpot: NPC,
  radius: 5,
  needs: ['nihao', 'zaijian', 'diancai', 'zou', 'qu', 'che'],
  unlockHint: 'Learn 你好, 再见, 去 and 车, and order chicken rice (点菜)',
  teach: ['ninhao', 'mingpian'],
  uses: ['nihao', 'zou', 'qu', 'che', 'zaijian'],
  scenes: S1,
  reward: { cash: 60, face: 0.1, xp: 50, badge: 'xinghui' },
  notice: FICTION_NOTICE,
  asks: () => [choiceQuiz(c1Card())],
  async run(ctx) {
    const m = S1.meet.lines;
    homeHongle();
    ctx.host.react(NPC, 'wave', 2500);
    // 1. she greets you: 您好 is taught on the spot, above her
    await ctx.line(m[0]);
    await ctx.teach('ninhao', HER);
    await ctx.line(m[1]);
    // 2. the card: 名片 above her, and you take it with both hands
    await ctx.teach('mingpian', HER);
    await ctx.line(m[2]);
    ctx.objective('Take the 名片 with both hands: hold both Shift keys', null, '名片');
    const both = await bothHands(9000);
    ctx.objective('', null);
    if (both) ctx.bonus('Both hands', 10);
    await ctx.line(both ? m[3] : m[4]);
    await ctx.line(m[5]);
    await ctx.line(m[6]);
    // 3. a car, then her
    await getCar(ctx, 'Get a car (F): any car will do');
    await pickUp(ctx);
    herInCar(ctx, { x: SWEE_DOOR.x, z: SWEE_DOOR.z });
    // 4. the drive to Swee Tower: she talks while you drive
    ctx.objective('Drive 红乐 to Swee Tower, Cecil Street', { x: SWEE_DOOR.x, z: SWEE_DOOR.z, caption: 'Swee Tower' }, 'Swee Tower');
    const talk = ctx.chatter(S1.drive.lines, 2200);
    if (!(await reach(ctx, SWEE_DOOR, 24, 360000))) ctx.fail('红乐 got out at a red light and took a taxi. Swee Tower is on Cecil Street.');
    talk.stop();
    // 5. the car-park barrier: hand the guard the right card (the one choice)
    await pullUp(ctx, 'Stop at the barrier');
    const b = S1.barrier.lines;
    await ctx.line(b[0]);
    await ctx.choose(c1Card());
    ctx.heard('名片', true);
    await ctx.line(b[2]);
    // a one-key greeting back, optional
    if (await ctx.prompt({ key: 'KeyT', verb: 'Say', hz: '您好', py: 'nín hǎo', en: 'Hello (polite)', ms: 6000 })) {
      ctx.heard('您好', true);
      ctx.bonus('Polite', 5);
      await ctx.line(b[3]);
      await ctx.line(b[4]);
    }
    ctx.objective('', null);
    await ctx.play(S1.bye.lines);
    homeWhenAway(ctx);
  },
};

// ================================================================ Ch2 暗号 · Password & Drop
// The satay uncle passes on her photo of a note; walk Amoy St and stand under the right 灯笼 for the key;
// then get a car and drive it to Ann Siang Hill while she calls 左边！右边！ on the phone.
const S2 = {
  note: {
    teach: ['zuobian', 'denglong'],
    lines: [
      E('Satay uncle', '红乐 sent you? She left a photo for you.'),
      E(HL_PHONE, 'Amoy Street. On the 左边. The second 灯笼.'),
      E('Satay uncle', 'Amoy Street is that way. 走!'),
    ],
  },
  lanterns: {
    teach: ['youbian'],
    lines: [
      E(HL_PHONE, 'Two 灯笼 on the 左边, two on the 右边.'),
      E(HL_PHONE, 'No! That is the 右边!'),
      E(HL_PHONE, '左边. The second one.'),
      E('', 'A key, taped under the 灯笼. The tape says TOP SECRET KEY, in marker.'),
      E(HL_PHONE, 'You found it? Good. The cat did not.'),
      E(HL_PHONE, 'Now get a 车. Bring it to Ann Siang Hill. I will call the turns.'),
    ],
  },
  drive: {
    lines: [
      L(HL_PHONE, '左边！', 'zuǒ biān!', 'Left!'),
      L(HL_PHONE, '右边！', 'yòu biān!', 'Right!'),
      E(HL_PHONE, 'Straight on.'),
      E(HL_PHONE, 'Wrong way, 小走. Keep going and you reach Malaysia.'),
    ],
  },
  hill: {
    lines: [
      E('', '红乐 is standing in a parking space she has choped with a tissue packet.'),
      E(HL, 'The key. Good. It opens nothing. I wanted to see if you can read 左边.'),
      E(HL, 'Friday is the office party. You are my driver. 再见.'),
    ],
  },
} satisfies Record<string, Scene>;

/** the lanterns test 左边 by doing (standing under the right one): gate proof for the quiz gate */
const lanternGate = (): QuizDef => ({ id: 'h2-lantern', title: '', prompt: '', options: [opt('左边', 'zuǒ biān', 'on the left')], correctIndex: 0, tests: ['左边', '灯笼'] });
const turnGate = (): QuizDef => ({ id: 'h2-turns', title: '', prompt: '', options: [opt('右边', 'yòu biān', 'on the right')], correctIndex: 0, tests: ['左边', '右边'] });

/** which way is `to` from where the car faces: + left (x is west, z north; forward = (sin yaw, cos yaw)) */
/** the yaw that faces `to` from `from` (the convention the chapter jump uses) */
const faceTo = (from: P, to: P) => Math.atan2(to.x - from.x, to.z - from.z);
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

const m2: MissionDef = {
  id: 'hongle2',
  story: 2,
  cn: '暗号',
  py: 'àn hào',
  title: 'Password & Drop',
  blurb: 'Dusk on Boon Tat Street. The satay uncle has a message from 红乐.',
  glyph: '暗',
  giver: 'Satay uncle',
  startSpot: 'npc-satay-uncle',
  radius: 5,
  needs: ['xinghui'],
  unlockHint: 'Meet 红乐 (幸会)',
  teach: ['zuobian', 'denglong', 'youbian'],
  uses: ['zou', 'che', 'zaijian'],
  scenes: S2,
  reward: { cash: 60, face: 0.1, xp: 55, badge: 'anhao' },
  asks: () => [lanternGate(), turnGate()],
  async run(ctx) {
    const n = S2.note.lines;
    const s = S2.lanterns.lines;
    placeHer(ctx, ANN_SIANG_HILL, 2.2);
    ctx.host.react('npc-satay-uncle', 'wave', 2500);
    await ctx.line(n[0]);
    // the note: 左边 and 灯笼, taught as you read it
    await ctx.teach('zuobian', { spot: 'npc-satay-uncle' });
    await ctx.teach('denglong', { spot: 'npc-satay-uncle' });
    await ctx.line(n[1]);
    await ctx.line(n[2]);
    // walk to Amoy St
    ctx.objective('Walk to Amoy Street', { ...AMOY_ENTRY, caption: 'Amoy St' }, 'Amoy St');
    if (!(await reach(ctx, AMOY_ENTRY, 10, 300000))) ctx.fail('The note can wait. Amoy Street is just off Boon Tat Street.');
    // 右边 arrives here, with the lanterns in front of you
    await ctx.line(s[0]);
    await ctx.teach('youbian', { ...LANTERNS.R1, h: 3.2 });
    ctx.objective('左边 · the second 灯笼: stand under it', null, '左边');
    let misses = 0;
    const t0 = performance.now();
    for (;;) {
      let at: LanternId | null = null;
      await ctx.until(() => {
        const p = here(ctx);
        for (const id of Object.keys(LANTERNS) as LanternId[])
          if (dist(p, LANTERNS[id]) < 1.5) {
            at = id;
            return true;
          }
        return false;
      }, 240000);
      const hit = at as LanternId | null;
      if (!hit) ctx.fail('The lanterns will still be there tomorrow.');
      if (hit === LANTERN_RIGHT) break;
      misses++;
      void ctx.line(hit!.startsWith('R') ? s[1] : s[2]);
      if (misses >= 2 || performance.now() - t0 > 90000) ctx.objective('左边 · the second 灯笼 (on your left as you walk down from Boon Tat St)', { ...LANTERNS[LANTERN_RIGHT], caption: '灯笼' }, '左边');
      await ctx.until(() => dist(here(ctx), LANTERNS[hit!]) > 2.2, 60000);
    }
    ctx.heard('左边', misses === 0);
    ctx.heard('灯笼', true);
    if (misses === 0) ctx.bonus('Read the note first time', 15);
    ctx.objective('', null);
    ctx.host.chime();
    await ctx.play([s[3], s[4], s[5]]);
    // the drive: she calls 左边/右边 when a turn is coming; what the car does next is the answer
    await getCar(ctx);
    ctx.objective('Drive the key to Ann Siang Hill', { ...ANN_SIANG_HILL, caption: 'Ann Siang Hill' }, 'Ann Siang Hill');
    const d = S2.drive.lines;
    let lastCall = 0;
    const calls = new Map<string, boolean>();
    const arrived = await ctx.until(() => {
      const t = ctx.host.tel();
      const p = here(ctx);
      if (dist(p, ANN_SIANG_HILL) < 16) return true;
      const now = performance.now();
      if (t.isDriving && t.speedKmh > 8 && now - lastCall > 9000 && dist(p, ANN_SIANG_HILL) > 40) {
        const w = turnTo(p, t.yaw, ANN_SIANG_HILL);
        lastCall = now;
        if (w.want === 'zhi') ctx.callout({ ...d[2], showEn: true, who: HL_PHONE });
        else if (Math.abs(w.deg) > 140) ctx.callout({ ...d[3], showEn: true, who: HL_PHONE });
        else {
          const k = w.want === 'zuo' ? d[0] : d[1];
          const first = !calls.has(k.hz);
          ctx.callout({ ...k, showEn: first, who: HL_PHONE });
          const y0 = t.yaw;
          const hz = w.want === 'zuo' ? '左边' : '右边';
          void ctx
            .until(() => {
              const dy = yawDelta(y0, ctx.host.tel().yaw);
              return w.want === 'zuo' ? dy > 0.35 : dy < -0.35;
            }, 8000)
            .then((ok) => {
              if (!calls.has(k.hz)) calls.set(k.hz, ok);
              ctx.heard(hz, ok);
            })
            .catch(() => undefined);
        }
        setTimeout(() => ctx.callout(null), 2600);
      }
      return false;
    }, 360000);
    ctx.callout(null);
    if (!arrived) ctx.fail('红乐 waited on Ann Siang Hill, then went for tea.');
    await pullUp(ctx, 'Pull over');
    await ctx.play(S2.hill.lines);
    homeWhenAway(ctx);
  },
};

// ================================================================ Ch3 不方便 · The Office Party
// Carry a box of "air fryers" from the van through nosy staff, take the lift to 八楼, and get past the
// receptionist with the polite refusal she taught you on the way.
const S3 = {
  boxes: {
    lines: [
      E(HL_PHONE, 'The party is today. Bring a box of air fryers up.'),
      E('', 'You lift a box. It is very heavy for an air fryer.'),
      E('Megaswee staff', 'New guy? Where do you live?'),
      E('Megaswee staff', 'Married? Girlfriend? How much is your salary?'),
      E('Megaswee staff', 'So shy!'),
    ],
  },
  lift: {
    teach: ['n8', 'lou'],
    choice: true,
    lines: [L(HL_PHONE, '八楼。', 'bā lóu.', 'The eighth floor.'), E('', 'Ding. A dentist’s waiting room. Wrong floor.'), E('', 'Ding. 八楼. Megaswee.')],
  },
  reception: {
    teach: ['zhegebunengshuo'],
    lines: [
      E('', 'Ten desks, one cat, and a tissue packet choping every chair. Nobody is sitting down.'),
      E('Receptionist', '您好! And what do you do?'),
      E(HL_PHONE, 'Say it: 这个不能说. “That, I cannot say.”'),
      L('You', '这个不能说。', 'zhè ge bù néng shuō.', 'That, I cannot say.'),
      E('Receptionist', 'Wah. So mysterious. Go in.'),
      E('You', 'Air fryers! I… sell air.'),
      E('Receptionist', 'Air? … OK. Go in.'),
    ],
  },
  boss: {
    lines: [
      L(HL, '这个不能说……', 'zhè ge bù néng shuō……', '“That, I cannot say”… Very good. Very good.'),
      E(HL, 'The Wi-Fi password is a state secret. It is also on the whiteboard.'),
      E(HL, 'The cat is employee of the month again. Twelve months in a row. I have spoken to HR.'),
      E(HL, 'Take the lift down. Next time, we talk money.'),
    ],
  },
} satisfies Record<string, Scene>;

const c3Lift = (): ChoiceDef => ({
  id: 'h3-lift',
  prompt: 'The lift. Press 八楼.',
  tests: ['八楼'],
  hint: '八 is eight. 楼 is the floor.',
  options: [
    { hz: '', en: '6', reply: S3.lift.lines[1] },
    { hz: '', en: '8', right: true },
    { hz: '', en: '10', reply: S3.lift.lines[1] },
  ],
});

const m3: MissionDef = {
  id: 'hongle3',
  story: 3,
  cn: '不方便',
  py: 'bù fāng biàn',
  title: 'The Office Party',
  blurb: 'Megaswee’s party in Swee Tower, Cecil Street. Bring the boxes up.',
  glyph: '便',
  giver: '红乐 Hóng Lè',
  startSpot: 'car-swee-van',
  radius: 4.5,
  needs: ['anhao'],
  unlockHint: 'Find the key (暗号)',
  teach: ['n8', 'lou', 'zhegebunengshuo'],
  uses: ['ninhao'],
  scenes: S3,
  reward: { cash: 70, face: 0.12, xp: 60, badge: 'bufangbian' },
  asks: () => [choiceQuiz(c3Lift())],
  async run(ctx) {
    const bx = S3.boxes.lines;
    await ctx.line(bx[0]);
    // 1. a box from the van, carried to the lobby while the staff pry
    const van = ctx.host.spotXZ('car-swee-van') ?? SWEE_DOOR;
    ctx.objective('Grab a box from the white van', { ...van, caption: 'Van' }, 'Van');
    if (!(await reach(ctx, van, 4.5, 180000))) ctx.fail('The boxes are still in the van on Cecil Street.');
    await ctx.line(bx[1]);
    ctx.objective('Carry it into Swee Tower', { x: SWEE_DOOR.x, z: SWEE_DOOR.z, caption: 'Swee Tower' }, 'Swee Tower');
    const talk = ctx.chatter([bx[2], bx[3], bx[4]], 900);
    if (!(await reach(ctx, SWEE_DOOR, 2.6, 180000))) ctx.fail('You put the box down on Cecil Street. It is still there.');
    talk.stop();
    ctx.objective('', null);
    // 2. the lift: 八 and 楼, then press the right button (the one choice)
    const lf = S3.lift.lines;
    // in the lobby, facing the lift: the buttons are where the cards appear
    storyWorld.teleport(SWEE_DOOR, SWEE_DOOR.yaw);
    const panel: Anchor = { x: SWEE_MID_DOOR.x, z: SWEE_MID_DOOR.z, h: 2.1 };
    await ctx.line(lf[0]);
    await ctx.teach('n8', panel);
    await ctx.teach('lou', panel);
    await ctx.choose(c3Lift());
    await ctx.line(lf[2]);
    // 3. up: the office, the receptionist, the refusal
    storyWorld.placeNpc(NPC, officeAt(OFFICE_HONGLE.s, OFFICE_HONGLE.t), roomYaw(OFFICE_FRAME, true));
    // out of the lift, looking down the office: desks, the window, the cat's poster; reception to your right
    const arrive = officeAt(OFFICE_W - 3.0, OFFICE_D - 1.6);
    storyWorld.teleport(arrive, faceTo(arrive, officeAt(5.0, 2.0)));
    await ctx.sleep(900);
    const rc = S3.reception.lines;
    const desk: Anchor = { ...officeAt(9.9, 10.9), h: 1.95 };
    await ctx.line(rc[0]);
    await ctx.line(rc[1]);
    await ctx.teach('zhegebunengshuo', desk);
    await ctx.line(rc[2]);
    if (await ctx.prompt({ key: 'KeyT', verb: 'Say', hz: '这个不能说', py: 'zhè ge bù néng shuō', en: 'That, I cannot say', ms: 9000 })) {
      storyState.refuse('hongle3:reception');
      ctx.heard('这个不能说', true);
      await ctx.play([rc[3], rc[4]]);
    } else {
      ctx.heard('这个不能说', false);
      await ctx.play([rc[5], rc[6]]);
    }
    // 4. walk over to her
    const her = officeAt(OFFICE_HONGLE.s, OFFICE_HONGLE.t);
    ctx.objective('Go and see 红乐', { ...her, caption: '红乐' }, '红乐');
    await reach(ctx, her, 2.4, 120000);
    ctx.objective('', null);
    await ctx.play(S3.boss.lines);
    // 5. back down
    const lift = officeAt(OFFICE_LIFT.s, OFFICE_LIFT.t);
    ctx.objective('Take the lift down', { ...lift, caption: 'Lift' }, 'Lift');
    await reach(ctx, lift, 1.6, 180000);
    ctx.objective('', null);
    storyWorld.teleport(SWEE_DOOR, SWEE_DOOR.yaw + Math.PI);
    homeHongle();
  },
};

/** the lobby doors of Swee Tower (where the lift panel is drawn), just inside the approach point */
const SWEE_MID_DOOR = { x: SWEE_FACADE.mid.x, z: SWEE_FACADE.mid.z };

// ================================================================ Ch4 成交 · The Fee
// Her "collections" round: drive her to two stalls, ask what she owes, get the bak kwa price down with
// 太贵了, keep her secret, then shake on your fee (成交) and drive her home.
const S4 = {
  start: { lines: [E(HL, 'Today we do my collections. Get a 车. 走.')] },
  drive1: {
    lines: [E(HL, 'First stop: the kopi stall at Maxwell.'), E(HL, 'They have a bill for me. Twelve kopi.'), E(HL, 'Do not ask why twelve.')],
  },
  kopi: {
    lines: [E('Kopi uncle', 'Fifty people in the queue and she sends you to the front. 红乐 again? Her bill.'), L('You', '多少钱？', 'duō shao qián?', 'How much?'), E('Kopi uncle', 'Twelve dollars. She never pays herself.')],
  },
  drive2: { lines: [E(HL, 'Next: bak kwa, for the office. The cat likes it.'), E(HL, 'The cat also has a fee. It is paid in bak kwa. It is a better negotiator than you.')] },
  bakkwa: {
    teach: ['taiguile'],
    lines: [
      E('Bak kwa uncle', 'Half a kilo for 红乐? Two hundred dollars.'),
      E(HL, 'Two hundred? Tell him: 太贵了!'),
      L('You', '太贵了！', 'tài guì le!', 'Too expensive!'),
      E('Bak kwa uncle', 'Aiyoh. Forty, can or not?'),
      E('', 'You pay forty. 红乐 calls it daylight robbery and eats a slice anyway.'),
      E('Bak kwa uncle', 'So much air fryer… What does she really make?'),
      L('You', '这个不能说。', 'zhè ge bù néng shuō.', 'That, I cannot say.'),
      E('Bak kwa uncle', 'Aiyoh, so secret.'),
    ],
  },
  fee: {
    teach: ['chengjiao'],
    choice: true,
    lines: [
      E(HL, 'Now your fee. Ten thousand dollars. To drive one van.'),
      E(HL, 'Say 成交 and it is a deal.'),
      E(HL, '太贵了? For ME to pay YOU? You are a very nice person. … Try again.'),
      L(HL, '成交。', 'chéng jiāo.', 'Deal.'),
      E(HL, 'Drive me home.'),
    ],
  },
  drive3: {
    lines: [E(HL, 'The invoice says ten thousand air fryers.'), E(HL, 'Each one costs more than a car. Very expensive air.'), E(HL, 'That is a state secret.')],
  },
  home: { lines: [E(HL, 'Friday. The white van. Do not be late.'), L(HL, '再见。', 'zài jiàn.', 'Goodbye.')] },
} satisfies Record<string, Scene>;

const c4Fee = (): ChoiceDef => ({
  id: 'h4-fee',
  prompt: 'Her offer: ten thousand dollars.',
  tests: ['成交'],
  hint: '成交: deal!',
  options: [
    { hz: '成交', py: 'chéng jiāo', en: 'Deal!', right: true },
    { hz: '太贵了', py: 'tài guì le', en: 'Too expensive!', reply: S4.fee.lines[2] },
  ],
});
const secretGate = (id: string): QuizDef => ({ id, title: '', prompt: '', options: [opt('这个不能说', 'zhè ge bù néng shuō', 'that, I cannot say')], correctIndex: 0, tests: ['这个不能说'] });

/** walk from the car to a stall, then back to driving */
async function stallStop(ctx: MissionCtx, spot: string, label: string) {
  const p = ctx.host.spotXZ(spot);
  if (!p) return;
  ctx.objective(`Drive to ${label}`, { ...p, caption: label }, label);
  if (!(await reach(ctx, p, 30, 300000))) ctx.fail(`红乐 walked to ${label} herself. Try again.`);
  ctx.objective(`Park and walk to the stall`, { ...p, caption: label }, label);
  if (!(await ctx.until(() => !ctx.host.tel().isDriving && dist(here(ctx), p) < 3.2, 180000))) ctx.fail(`The stall closed for the day.`);
  ctx.objective('', null);
}

const m4: MissionDef = {
  id: 'hongle4',
  story: 4,
  cn: '成交',
  py: 'chéng jiāo',
  title: 'The Fee',
  blurb: '红乐 has “collections” to do, and a fee to agree. Pick her up at Amoy Street.',
  glyph: '万',
  giver: '红乐 Hóng Lè',
  startSpot: NPC,
  radius: 5,
  needs: ['bufangbian', 'duoshaoqian'],
  unlockHint: 'Survive the office party (不方便) and learn 多少钱',
  teach: ['taiguile', 'chengjiao'],
  uses: ['duoshaoqian', 'zhegebunengshuo', 'che', 'zou', 'zaijian'],
  scenes: S4,
  reward: { cash: 80, face: 0.1, xp: 60, badge: 'chengjiao' },
  asks: () => [choiceQuiz(c4Fee()), secretGate('h4-secret')],
  async run(ctx) {
    homeHongle();
    await ctx.play(S4.start.lines);
    await getCar(ctx);
    await pickUp(ctx);
    // stop 1: the kopi stall. You ask the bill (recycled 多少钱, recall-first)
    const kopi = ctx.host.spotXZ('stall-kopi');
    herInCar(ctx, kopi ? { x: kopi.x + 2.5, z: kopi.z + 2.5 } : AMOY_FC);
    const t1 = ctx.chatter(S4.drive1.lines, 2200);
    await stallStop(ctx, 'stall-kopi', 'Maxwell kopi stall');
    t1.stop();
    const k = S4.kopi.lines;
    await ctx.line(k[0]);
    const asked = await ctx.prompt({ key: 'KeyT', verb: 'Ask', hz: '多少钱', py: 'duō shao qián', en: 'How much?', recall: true, ms: 8000 });
    ctx.heard('多少钱', asked);
    if (asked) await ctx.line(k[1]);
    await ctx.line(k[2]);
    ctx.bonus('Paid her kopi bill', -12);
    // stop 2: bak kwa. 太贵了 gets the price down
    await getCar(ctx, 'Back to the car (F)');
    const bk = ctx.host.spotXZ('npc-bakkwa');
    herInCar(ctx, bk ? { x: bk.x + 2.2, z: bk.z - 1.8 } : AMOY_FC);
    const t2 = ctx.chatter(S4.drive2.lines, 2200);
    await stallStop(ctx, 'npc-bakkwa', 'the bak kwa shop');
    t2.stop();
    const b = S4.bakkwa.lines;
    await ctx.line(b[0]);
    await ctx.teach('taiguile', { spot: 'npc-bakkwa' });
    await ctx.line(b[1]);
    if (await ctx.prompt({ key: 'KeyT', verb: 'Say', hz: '太贵了', py: 'tài guì le', en: 'Too expensive!', ms: 9000 })) {
      ctx.heard('太贵了', true);
      ctx.host.react('npc-bakkwa', 'laugh', 2200);
      await ctx.play([b[2], b[3]]);
      ctx.bonus('Bak kwa, haggled', -40);
    } else {
      ctx.heard('太贵了', false);
      await ctx.line(b[4]);
      ctx.bonus('Bak kwa, full price', -80);
    }
    // the uncle pries: keep her secret (recycled 这个不能说, recall-first)
    await ctx.line(b[5]);
    if (await ctx.prompt({ key: 'KeyT', verb: 'Keep it secret', hz: '这个不能说', py: 'zhè ge bù néng shuō', en: 'That, I cannot say', recall: true, ms: 8000 })) {
      storyState.refuse('hongle4:bakkwa');
      ctx.heard('这个不能说', true);
      await ctx.play([b[6], b[7]]);
    }
    // the fee, on the pavement by the car: 成交 (the one choice)
    const f = S4.fee.lines;
    await ctx.line(f[0]);
    await ctx.teach('chengjiao', HER);
    await ctx.line(f[1]);
    await ctx.choose(c4Fee());
    await ctx.play([f[3], f[4]]);
    // drive her home
    await getCar(ctx, 'Back to the car (F)');
    herInCar(ctx, AMOY_FC);
    ctx.objective('Drive 红乐 home to Amoy Street Food Centre', { ...AMOY_FC, caption: 'Amoy St' }, 'Amoy St');
    const t3 = ctx.chatter(S4.drive3.lines, 2400);
    if (!(await reach(ctx, AMOY_FC, 22, 300000))) ctx.fail('红乐 took the bus home. Try again.');
    t3.stop();
    await pullUp(ctx, 'Pull over');
    await ctx.play(S4.home.lines);
    homeWhenAway(ctx);
  },
};

// ================================================================ Ch5 劫车 · The Van
// Take the van and don't stop: she calls the turns over the radio (subtitles, nothing to click), nags
// 快一点 when you dawdle, and you stop on the mark when she says 停车. No debrief quiz.
type Call = 'shangche' | 'kuai' | 'man' | 'xiaoxin' | 'jingcha' | 'zuo' | 'you' | 'zhi' | 'ting' | 'xia';
export const RADIO: Record<Call, { hz: string; py: string; en: string; test: string }> = {
  shangche: { hz: '', py: '', en: 'In! Go, go!', test: '' },
  kuai: { hz: '快一点！', py: 'kuài yì diǎn!', en: 'Faster!', test: '快一点' },
  man: { hz: '', py: '', en: 'Slow down!', test: '' },
  xiaoxin: { hz: '', py: '', en: 'Careful!', test: '' },
  jingcha: { hz: '', py: '', en: 'Police ahead! Look normal!', test: '' },
  zuo: { hz: '左边！', py: 'zuǒ biān!', en: 'Left!', test: '左边' },
  you: { hz: '右边！', py: 'yòu biān!', en: 'Right!', test: '右边' },
  zhi: { hz: '', py: '', en: 'Straight on!', test: '' },
  ting: { hz: '停车！', py: 'tíng chē!', en: 'Stop the van!', test: '停车' },
  xia: { hz: '下车！', py: 'xià chē!', en: 'Get out!', test: '下车' },
};
const S5 = {
  van: {
    teach: ['kuaiyidian', 'tingche'],
    lines: [
      E(HL_PHONE, 'The white van. Take it. And drive 快一点.'),
      E(HL_PHONE, 'When I say 停车, you stop. Not before.'),
    ],
  },
  radio: { lines: Object.values(RADIO).map((r) => (r.hz ? L(HL_RADIO, r.hz, r.py, r.en) : E(HL_RADIO, r.en))) },
  bust: {
    lines: [
      L('Police', '下车！', 'xià chē!', 'Get out of the van!'),
      E(HL_PHONE, 'Officer, that van is mine. … Yes, mine. No problem.'),
      E('Police', 'Any durian inside?'),
      E('Police', 'Only air fryers? … OK, can go.'),
    ],
  },
  end: {
    lines: [
      E(HL_RADIO, 'Good. Leave the van. We walk.'),
      E(HL, 'The crates? If anyone asks, those are very small air fryers.'),
      E(HL, 'Next: DC1.'),
    ],
  },
} satisfies Record<string, Scene>;
/** each radio call is a test of understanding (you act on it), so it goes through the gate too */
const radioGate = (k: Call): QuizDef => ({ id: `h5-radio-${k}`, title: '', prompt: '', options: [opt(RADIO[k].hz, RADIO[k].py, RADIO[k].en)], correctIndex: 0, tests: [RADIO[k].test] });
const TESTED_CALLS = (Object.keys(RADIO) as Call[]).filter((k) => RADIO[k].test);

const m5: MissionDef = {
  id: 'hongle5',
  story: 5,
  cn: '劫车',
  py: 'jié chē',
  title: 'The Van',
  blurb: 'Friday, 10 p.m. A white van idles outside Swee Tower. Take it, and don’t stop.',
  glyph: '劫',
  giver: 'The white van',
  startSpot: 'car-swee-van',
  radius: 6,
  needs: ['chengjiao', 'xiache'],
  unlockHint: 'Agree your fee (成交)',
  teach: ['kuaiyidian', 'tingche'],
  uses: ['zuobian', 'youbian', 'xiache'],
  scenes: S5,
  reward: { cash: 100, face: 0.08, xp: 80, badge: 'jieche' },
  handlesBust: true,
  asks: () => TESTED_CALLS.map(radioGate),
  async run(ctx) {
    const h = ctx.host;
    const heard = new Map<Call, boolean>();
    const mark = (k: Call, ok: boolean) => {
      if (!RADIO[k].test) return;
      if (!heard.has(k)) heard.set(k, ok);
      ctx.heard(RADIO[k].test, ok);
    };
    const said = new Set<Call>();
    // her calls are subtitles (English shown the first time for a taught word, then the hanzi alone)
    const radio = (k: Call) => {
      const r = RADIO[k];
      ctx.callout({ hz: r.hz, py: r.py, en: r.en, showEn: !r.hz || !said.has(k), who: HL_RADIO });
      said.add(k);
      setTimeout(() => ctx.callout(null), 2400);
    };
    storyWorld.clearCrates();
    homeHongle();
    const van = () => h.spotXZ('car-swee-van');
    const inVan = () => h.tel().isDriving && (h.tel().drivingVehicleId === 'car-swee-van' || !h.tel().drivingVehicleId);
    // on foot at the van: the two words you will need, before you get in
    await ctx.line(S5.van.lines[0]);
    await ctx.teach('kuaiyidian', { spot: 'car-swee-van' });
    await ctx.line(S5.van.lines[1]);
    await ctx.teach('tingche', { spot: 'car-swee-van' });
    if (!inVan()) {
      const p = van();
      ctx.objective('Take the van (F)', p ? { ...p, caption: 'Van' } : null, 'Van');
      if (!(await ctx.until(inVan, 180000))) ctx.fail('The van is still idling on Cecil Street. Take it with F.');
    }
    radio('shangche');
    h.wanted(Math.max(2, h.stars()), 'A stolen van on Cecil Street!');
    let busted = false;
    let slowSince = 0;
    let warnedCops = false;
    for (let i = 0; i < ROUTE.length && !busted; i++) {
      const cp = ROUTE[i];
      ctx.objective(cp.en, { x: cp.x, z: cp.z, caption: cp.en }, cp.en);
      const t = h.tel();
      const d = turnTo(here(ctx), t.yaw, cp);
      if (dist(here(ctx), cp) > 25) {
        radio(d.want);
        const y0 = t.yaw;
        const ok = await ctx.until(() => {
          const dy = yawDelta(y0, h.tel().yaw);
          return d.want === 'zhi' ? dist(here(ctx), cp) < 30 : d.want === 'zuo' ? dy > 0.35 : dy < -0.35;
        }, 9000);
        mark(d.want, ok);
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
          void ctx.until(() => h.tel().speedKmh > 28, 6000).then((ok) => mark('kuai', ok)).catch(() => undefined);
        }
        if (!warnedCops && h.policeNear(45)) {
          warnedCops = true;
          radio('jingcha');
        }
        if (i === CRATE_CP && dist(here(ctx), cp) < 26 && !crashed) {
          crashed = true;
          storyWorld.burstCrates(tel.x, tel.z, tel.yaw);
          radio(tel.speedKmh > 45 ? 'man' : 'xiaoxin');
        }
        return dist(here(ctx), cp) < 16;
      }, 240000);
      if (!h.tel().isDriving && !busted) break;
      if (performance.now() - t0 > 239000) ctx.fail('红乐 lost you on the radio. The van is wherever you left it.');
    }
    ctx.objective('', null);
    if (busted) {
      await ctx.play(S5.bust.lines);
      h.resolveBusted(true);
    } else if (h.tel().isDriving) {
      // 停车 / 下车: understanding them is doing them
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
    await ctx.play(S5.end.lines);
  },
};

// ================================================================ Ch6 机房 · The Server Room (and the finale)
// Key in the luckiest code, sneak past the night guard, read the doors to the 机房, get out through the
// 出口 before the alarm, then Maxwell: the twist, and who gets the printout.
const S6 = {
  door: {
    lines: [E(HL_RADIO, 'The door code is the luckiest number in Singapore. 八八八八.'), E(HL_RADIO, 'No. 八, 八, 八, 八.')],
  },
  sneak: {
    lines: [
      E(HL_RADIO, 'A night guard. When he looks at his phone, move. When he looks up, freeze. Be a coat stand.'),
      E('Night guard', '…Hm?'),
      E('Night guard', 'Hello? Anyone there? … Must be the cat.'),
    ],
  },
  doors: {
    teach: ['jifang'],
    lines: [
      E(HL_RADIO, 'Find the 机房. The server room. Read the doors.'),
      E(HL_RADIO, 'That one says danger! Not that one!'),
      E(HL_RADIO, 'That is the exit. Not yet.'),
      E(HL_RADIO, 'No entry. Try another.'),
    ],
  },
  hall: {
    lines: [
      E('', 'Ten thousand GPUs, kept warm by one tray of kaya toast. One giant screen.'),
      E('Screen', 'Chicken-rice chilli sauce recipe · 99.9%'),
      E(HL_RADIO, 'Print it. Then out.'),
      E('', 'An alarm starts to whoop.'),
    ],
  },
  exit: {
    teach: ['chukou'],
    lines: [E(HL_RADIO, 'The 出口! Fast!'), E(HL_RADIO, 'Too slow. … It is fine. It is my alarm. It plays my ringtone.')],
  },
  finale: {
    choice: true,
    lines: [
      E(HL_RADIO, 'Come to Maxwell. The chicken-rice stall.'),
      E(HL, 'Sit. That van? Mine. That 机房? Also mine.'),
      E(HL, 'There was nobody else. Only me. It was a test.'),
      E(HL, 'You said 这个不能说 every time it mattered. You passed.'),
      E(HL, 'You never once said 这个不能说… but you are very honest. You passed too.'),
      E(HL, 'Ten thousand “air fryers”, one question: the chicken-rice chilli recipe.'),
      E('Printout', 'Recipe: chilli, ginger, garlic and… Auntie’s mood.'),
      E('Chicken-rice auntie', 'Correct. Bad mood today. Not selling!'),
      E(HL, '… One hundred percent.'),
      E('Chicken-rice auntie', 'My recipe? From a computer? Wrong. It forgot my mood.'),
      E('Chicken-rice auntie', 'Bad mood today. Not selling!'),
      E(HL, '… She is right. One hundred percent.'),
      E(HL, 'A pleasure, 小走. Next time, I will text you.'),
    ],
  },
} satisfies Record<string, Scene>;

const c6Printout = (): ChoiceDef => ({
  id: 'h6-printout',
  prompt: 'The printout. Give it to…',
  tests: [],
  options: [
    { hz: '红乐', en: '红乐', right: true },
    { hz: '', en: 'The chicken-rice auntie', right: true },
  ],
});
const doorGate = (): QuizDef => ({ id: 'h6-doors', title: '', prompt: '', options: [opt('机房', 'jī fáng', 'server room')], correctIndex: 0, tests: ['机房'] });
const exitGate = (): QuizDef => ({ id: 'h6-exit', title: '', prompt: '', options: [opt('出口', 'chū kǒu', 'exit')], correctIndex: 0, tests: ['出口'] });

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
  blurb: 'Swee DC1, an unmarked loading bay off Stanley Street. Get in, find the room, get out.',
  glyph: '机',
  giver: '红乐 Hóng Lè',
  startSpot: 'story-dc1-door',
  radius: 4,
  needs: ['jieche'],
  unlockHint: 'Drive the van (劫车)',
  teach: ['jifang', 'chukou'],
  uses: ['n8', 'zhegebunengshuo'],
  scenes: S6,
  reward: { cash: 150, face: 0.15, xp: 100, badge: 'jifang' },
  asks: () => [doorGate(), exitGate()],
  async run(ctx) {
    homeHongle();
    // 1. the keypad: type what she says
    const dr = S6.door.lines;
    await ctx.line(dr[0]);
    let opened = false;
    for (let k = 0; k < 3 && !opened; k++) {
      opened = await ctx.keypad('8888', 30000);
      if (!opened && k < 2) await ctx.line(dr[1]);
    }
    ctx.heard('八', opened);
    storyWorld.teleport(dc1At(DC1_ARRIVE.s, DC1_ARRIVE.t), roomYaw(DC1_FRAME, true));
    await ctx.sleep(900);
    // 2. the sneak: move while he looks at his phone, freeze when he looks up
    const sn = S6.sneak.lines;
    await ctx.line(sn[0]);
    const start = dc1At(DC1_ARRIVE.s, DC1_ARRIVE.t);
    const atDoors = () => toLocal(DC1_FRAME, here(ctx).x, here(ctx).z).t > DC1_PARTITION_T - 1.6;
    const tSneak = performance.now();
    let caught = 0;
    while (!atDoors() && performance.now() - tSneak < 90000) {
      ctx.objective('Move: he is on his phone', null);
      await ctx.until(atDoors, 3500 + Math.random() * 1500);
      if (atDoors()) break;
      ctx.objective('Freeze: he is looking up', null);
      ctx.callout({ ...sn[1], showEn: true });
      const p0 = here(ctx);
      const moved = await ctx.until(() => dist(here(ctx), p0) > 0.6, 2600);
      ctx.callout(null);
      if (moved) {
        caught++;
        await ctx.line(sn[2]);
        storyWorld.teleport(start, roomYaw(DC1_FRAME, true));
        await ctx.sleep(700);
      }
    }
    if (caught === 0) ctx.bonus('Unseen', 15);
    ctx.objective('', null);
    // 3. read the doors: 机房
    const ds = S6.doors.lines;
    await ctx.line(ds[0]);
    await ctx.teach('jifang');
    ctx.objective('Find the 机房: read the door signs', null, '机房');
    let misses = 0;
    const t0 = performance.now();
    for (;;) {
      let k = -1;
      const ok = await ctx.until(() => (k = dc1DoorAt(here(ctx))) >= 0, 240000);
      if (!ok) ctx.fail('The night guard got suspicious. 红乐 will open DC1 again tomorrow.');
      if (k === DC1_RIGHT_DOOR) break;
      misses++;
      const sign = DC1_SIGNS[k];
      void ctx.line(sign === '危险' ? ds[1] : sign === '出口' ? ds[2] : ds[3]);
      if (performance.now() - t0 > 60000 || misses >= 3) {
        const s = DC1_DOORS_S[DC1_RIGHT_DOOR];
        ctx.objective('Find the 机房: the door marked 机房', { ...dc1At(s, DC1_PARTITION_T - 0.7), caption: '机房' }, '机房');
      }
      await ctx.until(() => dc1DoorAt(here(ctx)) !== k, 60000);
    }
    ctx.heard('机房', misses === 0);
    if (misses === 0) ctx.bonus('Read the door first time', 15);
    ctx.objective('', null);
    // in the hall, looking down the rack aisle at the screen (deep enough that the camera clears the partition)
    const hall = dc1At(DC1_HALL.s, DC1_HALL.t + 1.5);
    storyWorld.teleport(hall, faceTo(hall, dc1At(DC1_W / 2, DC1_D)));
    await ctx.sleep(700);
    await ctx.play(S6.hall.lines);
    // 4. out through the 出口 before the alarm: the sign is the only guide for the first seconds
    const ex = S6.exit.lines;
    await ctx.line(ex[0]);
    await ctx.teach('chukou', { ...dc1At(DC1_EXIT.s, DC1_EXIT.t), h: 2.7 });
    const exit = dc1At(DC1_EXIT.s, DC1_EXIT.t);
    ctx.objective('Get out: the 出口', null, '出口');
    const tEx = performance.now();
    let out = await ctx.until(() => dist(here(ctx), exit) < 1.7, 12000);
    if (!out) {
      ctx.objective('Get out: the 出口', { ...exit, caption: '出口' }, '出口');
      out = await ctx.until(() => dist(here(ctx), exit) < 1.7, 40000);
    }
    ctx.heard('出口', out && performance.now() - tEx < 12500);
    if (!out) await ctx.line(ex[1]);
    ctx.objective('', null);
    storyWorld.teleport(DC1_DOOR, DC1_DOOR.yaw + Math.PI);
    // 5. Maxwell: the twist, and the one choice (who gets the printout)
    const fn = S6.finale.lines;
    const stall = ctx.host.spotXZ(FINALE_SPOT) ?? { x: -34.8, z: -46.1 };
    const meet = { x: stall.x + 2.2, z: stall.z - 1.6 };
    placeHer(ctx, meet, 0);
    await ctx.line(fn[0]);
    ctx.objective('Meet 红乐 at Maxwell Food Centre', { ...meet, caption: 'Maxwell' }, 'Maxwell');
    if (!(await reach(ctx, meet, 4, 400000))) ctx.fail('红乐 finished her tea at Maxwell and left. Come back to DC1 to try again.');
    ctx.objective('', null);
    await ctx.play([fn[1], fn[2]]);
    await ctx.line(storyState.refusals > 0 ? fn[3] : fn[4]);
    await ctx.line(fn[5]);
    const r = await ctx.choose(c6Printout());
    await ctx.play(r.index === 0 ? [fn[6], fn[7], fn[8]] : [fn[9], fn[10], fn[11]]);
    await ctx.line(fn[12]);
    homeWhenAway(ctx);
  },
};

export const STORY_MISSIONS: MissionDef[] = [m1, m2, m3, m4, m5, m6];
/** the badge each chapter awards, in order (the next chapter needs the one before) */
export const STORY_BADGES = STORY_MISSIONS.map((m) => m.reward.badge);
