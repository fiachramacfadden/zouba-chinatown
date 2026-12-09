// Runs one mission at a time, action first: a one-line briefing, then the script plays while you move.
// Lines are subtitles (the game never pauses for them; Enter skips, holding Enter fast-forwards), new
// words arrive as a word card above the speaker at the moment they are needed (that is when they count as
// taught), at most one brief choice goes through the quiz gate, and one-key prompts let you say or hand
// over the thing as you do it. Kind fail and retry, and the summary (words used, phrasebook update,
// rewards). No React here: components/missions/MissionLayer.tsx renders `view` and `hud`.
import { gameEvents } from '../game/gameEvents';
import { progression, type QuizDef } from '../game/progression';
import { LEX, type LexEntry } from '../learn/lexicon';
import { hanOf } from '../learn/pinyin';
import { BOX_WAIT, masteryOf, phrasebook, type Mastery } from '../learn/phrasebook';
import { MISSIONS, MISSION_BY_ID } from './content';
import type { Anchor, AskDef, Callout, ChoiceDef, Line, MissionDef, MissionHost, PromptDef, Pt } from './types';
import { storyState } from '../story/state';
import { choice as uiChoice, subtitle, wordCard } from '../ui/learnUi';
import type { Anchor as UiAnchor } from '../ui/anchor';

const REVIEW_SOON = 10 * 60_000;

export interface SummaryWord {
  e: LexEntry;
  /** tested in this run: right first time (true), needed help (false); undefined = taught, not tested */
  firstTry?: boolean;
  mastery: Mastery;
  /** ms until it comes up for review */
  dueIn: number;
}
export interface Summary {
  words: SummaryWord[];
  cash: number;
  face: number;
  xp: number;
  badge: string | null;
  bonuses: { label: string; cash: number }[];
  replay: boolean;
}

/** The only modal views left: the one-time fiction notice, the briefing, a fail card and the summary. */
export type View =
  | { kind: 'notice'; m: MissionDef }
  | { kind: 'intro'; m: MissionDef; words: LexEntry[]; replay: boolean }
  | { kind: 'fail'; m: MissionDef; reason: string }
  | { kind: 'summary'; m: MissionDef; s: Summary };

export interface Sub extends Line {
  key: number;
  /** hanzi to underline (items being taught right now, or tool words) */
  mark: string[];
}
export interface ChoiceView {
  c: ChoiceDef;
  tries: number;
  picked: number | null;
  ok: boolean | null;
  key: number;
}
export interface Hud {
  objective: { text: string; hl?: string; target: (Pt & { caption: string }) | null } | null;
  callout: (Callout & { key: number }) | null;
  sub: Sub | null;
  card: { e: LexEntry; at: Anchor | null; key: number } | null;
  choice: ChoiceView | null;
  prompt: (PromptDef & { stamp: number; pressed: boolean }) | null;
  keypad: { typed: string; len: number; key: number } | null;
}
const NO_HUD = (): Hud => ({ objective: null, callout: null, sub: null, card: null, choice: null, prompt: null, keypad: null });

/** Reading time for a subtitle: short lines go fast, nothing lingers past 6.5 s. */
export const readMs = (l: Line) => Math.max(2000, Math.min(6500, 1300 + 55 * (l.en?.length ?? 0) + 200 * [...(l.hz ?? '')].filter((c) => /\p{Script=Han}/u.test(c)).length));

class Abort extends Error {}
class Fail extends Error {}

const STORE = 'side:';

export class MissionRunner {
  view: View | null = null;
  hud: Hud = NO_HUD();
  private promptDone: ((ok: boolean) => void) | null = null;
  private keypadDone: ((ok: boolean) => void) | null = null;
  private chatterToken = { stopped: true };
  active: MissionDef | null = null;
  private host: MissionHost | null = null;
  private token = { aborted: false };
  private pending: { res: (v: { index: number; firstTry: boolean }) => void; rej: (e: Error) => void } | null = null;
  private lineDone: (() => void) | null = null;
  private results = new Map<string, boolean>();
  /** lexicon ids taught in place during this run */
  private taught = new Set<string>();
  private bonuses: { label: string; cash: number }[] = [];
  private bustFlag = false;
  /** dev/test: make the running stage fail at its next check (to show the fail card) */
  private forceFail: string | null = null;
  debugFail(reason = 'Test: the stage failed.') {
    const p = this.pending;
    if (p) {
      this.pending = null;
      this.lineDone = null;
      this.setView(null);
      p.rej(new Fail(reason));
    } else this.forceFail = reason;
  }
  private announced = new Set<string>();
  private listeners = new Set<() => void>();
  version = 0;

  setHost(h: MissionHost) {
    this.host = h;
  }
  subscribe(f: () => void) {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }
  private changed() {
    this.version++;
    this.listeners.forEach((f) => f());
  }
  private setView(v: View | null) {
    this.view = v;
    this.changed();
  }

  // ---------------------------------------------------------------- availability
  completed = (id: string) => phrasebook.missionCount(STORE + id);
  unlocked = (m: MissionDef, has: (badge: string) => boolean) => m.needs.every(has);
  available(has: (badge: string) => boolean) {
    return MISSIONS.filter((m) => this.unlocked(m, has));
  }
  /** Missions that just became available (announce once each). */
  freshlyUnlocked(has: (badge: string) => boolean) {
    const out = this.available(has).filter((m) => !this.announced.has(m.id));
    out.forEach((m) => this.announced.add(m.id));
    return out;
  }
  /** The mission whose start point you are standing at, if any. */
  offerAt(p: Pt, has: (badge: string) => boolean) {
    if (this.active || !this.host) return null;
    let best: { m: MissionDef; d: number; at: Pt } | null = null;
    for (const m of this.available(has)) {
      const at = this.host.spotXZ(m.startSpot);
      if (!at) continue;
      const d = Math.hypot(at.x - p.x, at.z - p.z);
      if (d <= m.radius && (!best || d < best.d)) best = { m, d, at };
    }
    return best;
  }

  // ---------------------------------------------------------------- lifecycle
  get modal() {
    return this.view !== null;
  }

  start(id: string) {
    const m = MISSION_BY_ID[id];
    if (!m || this.active || !this.host) return false;
    this.active = m;
    this.results.clear();
    this.taught.clear();
    this.bonuses = [];
    this.bustFlag = false;
    if (m.notice && !storyState.noticeSeen()) this.setView({ kind: 'notice', m });
    else this.showIntro(m);
    return true;
  }

  private showIntro(m: MissionDef) {
    const replay = this.completed(m.id) > 0;
    this.setView({ kind: 'intro', m, words: m.teach.map((w) => LEX[w]).filter(Boolean), replay });
  }

  /** Continue: intro -> run, line -> next, fail -> retry, summary -> close. */
  cont() {
    const v = this.view;
    if (!v) return;
    if (v.kind === 'notice') {
      storyState.markNotice();
      this.showIntro(v.m);
    } else if (v.kind === 'intro') {
      // Nothing is taught up front: each word is taught in place, when it is needed.
      this.setView(null);
      this.run(v.m, v.replay);
    } else if (v.kind === 'fail') {
      this.setView(null);
      this.results.clear();
      this.bonuses = [];
      this.run(v.m, true);
    } else if (v.kind === 'summary') {
      this.setView(null);
      this.active = null;
      this.changed();
    }
  }

  /** Walk away: from the intro (no harm), mid-mission (it stops, kindly), or a fail card. */
  quit() {
    const v = this.view;
    if (v?.kind === 'summary') return this.cont();
    this.token.aborted = true;
    this.chatterToken.stopped = true;
    this.pending?.rej(new Abort());
    this.pending = null;
    this.lineDone = null;
    this.promptDone = this.keypadDone = null;
    this.cleanup();
    const m = this.active;
    this.active = null;
    this.setView(null);
    if (m && v?.kind !== 'intro' && v?.kind !== 'notice') gameEvents.emit({ type: 'notify', title: `Mission paused · ${m.cn}`, body: `No harm done. Come back to the ◆ marker any time to try ${m.title.toLowerCase()} again.`, hanzi: m.glyph });
  }

  /** The police stopped you while a mission is handling it (the chase). */
  onBust() {
    const m = this.active;
    if (!m || !(m.id === 'chase' || m.handlesBust) || this.view?.kind === 'intro' || this.view?.kind === 'notice') return false;
    this.bustFlag = true;
    return true;
  }

  // ---------------------------------------------------------------- input from the UI (keys, clicks, tests)
  /** Enter: skip the subtitle on screen (the shared UI owns the key; tests call this). */
  skip() {
    subtitle.skip();
  }
  /** pick an option of the open choice (number keys reach the shared UI first; tests call this). */
  pick(i: number) {
    if (this.hud.choice) uiChoice.pick(i);
  }
  /** the open one-key prompt was pressed */
  press() {
    const p = this.hud.prompt;
    if (!p || p.pressed) return;
    this.hud = { ...this.hud, prompt: { ...p, pressed: true } };
    this.changed();
    const f = this.promptDone;
    this.promptDone = null;
    if (this.promptCard) wordCard.hide(this.promptCard);
    this.promptCard = null;
    setTimeout(() => {
      if (this.hud.prompt?.stamp === p.stamp) {
        this.hud = { ...this.hud, prompt: null };
        this.changed();
      }
    }, 300);
    f?.(true);
  }
  private promptCard: string | null = null;
  /** our anchors in the shared UI's terms */
  uiAnchor(a: Anchor | null): UiAnchor | null {
    if (!a) return null;
    // the shared UI finds people by spot; a car, stall or counter is tracked by its position (cars move)
    if ('spot' in a && a.spot.startsWith('npc-')) return { spot: a.spot };
    if ('spot' in a) {
      const fallback = this.where(a);
      return fallback ? { get: () => this.where(a) ?? fallback } : null;
    }
    const w = this.where(a);
    return w ? { at: w } : null;
  }
  /** a digit on the keypad */
  digit(d: string) {
    const k = this.hud.keypad;
    if (!k) return;
    const typed = (k.typed + d).slice(0, k.len);
    this.hud = { ...this.hud, keypad: { ...k, typed } };
    this.changed();
    if (typed.length === k.len) {
      const f = this.keypadDone;
      this.keypadDone = null;
      f?.(typed === this.keypadCode);
    }
  }
  private keypadCode = '';
  /** where a word card's anchor is now (people move) */
  where(a: Anchor | null): (Pt & { y: number }) | null {
    if (!a || !this.host) return null;
    const p = 'spot' in a ? this.host.spotXZ(a.spot) : a;
    if (!p) return null;
    return { x: p.x, z: p.z, y: this.host.groundY(p.x, p.z) + ('spot' in a ? 2.15 : (a.h ?? 2.15)) };
  }

  bonus(label: string, cash: number) {
    this.bonuses.push({ label, cash });
    this.changed();
  }

  // ---------------------------------------------------------------- running a script
  private cleanup() {
    this.chatterToken.stopped = true;
    if (subtitle.current()) subtitle.clear();
    if (this.hud.card || this.promptCard) wordCard.hide();
    if (this.hud.choice) uiChoice.pick(-1);
    this.hud = NO_HUD();
    this.host?.follow(null);
    this.changed();
  }

  private async run(m: MissionDef, replay: boolean) {
    const host = this.host!;
    const token = { aborted: false };
    this.token = token;
    const check = () => {
      if (token.aborted) throw new Abort();
      if (this.forceFail) {
        const r = this.forceFail;
        this.forceFail = null;
        throw new Fail(r);
      }
    };
    // one subtitle at a time: a line resolves after its reading time (Enter skips, held Enter fast-forwards)
    const sayRaw = async (l: Line, live: () => boolean, mark: string[] = []) => {
      if (!live()) return;
      const key = performance.now();
      this.hud = { ...this.hud, sub: { ...l, key, mark } };
      this.changed();
      // English-led lines (a few known words inside) show the English as the main line
      const zh = Boolean(l.hz);
      const main = zh ? l.hz : l.en;
      const target = mark.filter((m) => m && main.includes(m));
      const p = subtitle.say(l.who, main, zh ? l.py : '', zh ? l.en : '', { target, noEnglish: zh && l.showEn === false });
      // stop with the mission (abort) or the chatter (stop)
      const watch = setInterval(() => {
        if (!live() && subtitle.current()?.hz === main) subtitle.clear();
      }, 150);
      await p;
      clearInterval(watch);
      if (this.hud.sub?.key === key) {
        this.hud = { ...this.hud, sub: null };
        this.changed();
      }
    };
    const stopChatter = () => {
      this.chatterToken.stopped = true;
    };
    const marks = () => [...this.taught].map((id) => LEX[id]?.hz).filter(Boolean) as string[];
    const line = async (l: Line) => {
      check();
      stopChatter();
      await sayRaw(l, () => !token.aborted, marks());
      check();
    };
    const ctx = {
      host,
      replay,
      line,
      play: async (ls: Line[]) => {
        for (const l of ls) await line(l);
      },
      chatter: (ls: Line[], gapMs = 700) => {
        stopChatter();
        const ct = { stopped: false };
        this.chatterToken = ct;
        const live = () => !ct.stopped && !token.aborted;
        const done = (async () => {
          for (const l of ls) {
            if (!live()) break;
            await sayRaw(l, live, marks());
            const t0 = performance.now();
            while (live() && performance.now() - t0 < gapMs) await new Promise((r) => setTimeout(r, 100));
          }
        })();
        return { stop: () => (ct.stopped = true), done };
      },
      teach: async (id: string, at?: Anchor | null) => {
        check();
        const e = LEX[id];
        if (!e) return;
        // shown at the moment it is needed: that is when it counts as taught
        phrasebook.markSeen(id);
        this.taught.add(id);
        const key = performance.now();
        this.hud = { ...this.hud, card: { e, at: at ?? null, key } };
        this.changed();
        const anchor = this.uiAnchor(at ?? null) ?? { get: () => { const t = host.tel(); return { x: t.x, y: host.groundY(t.x, t.z) + 2.3, z: t.z }; } };
        // hold Q for more (opt-in): how it works and the Singapore note, when the lexicon has them
        const note = [e.how, e.sg].filter(Boolean).join('\n');
        const cid = wordCard.show(anchor, { hz: e.hz, py: e.py, en: e.en, ids: [id], ...(note ? { more: { note } } : {}) }, {
          maxDist: 40,
          onClose: () => {
            if (this.hud.card?.key === key) {
              this.hud = { ...this.hud, card: null };
              this.changed();
            }
          },
        });
        setTimeout(() => wordCard.hide(cid), 6500);
        // nothing stays up at the wheel: getting in (or out of) a car closes the card
        const drove = host.tel().isDriving;
        const watch = setInterval(() => {
          if (host.tel().isDriving !== drove) wordCard.hide(cid);
          if (host.tel().isDriving !== drove || this.hud.card?.key !== key) clearInterval(watch);
        }, 200);
        setTimeout(() => clearInterval(watch), 7000);
        // the script carries on after a short beat; the card stays up a little longer
        await new Promise((r) => setTimeout(r, 1500));
        check();
      },
      choose: (c: ChoiceDef) =>
        new Promise<{ index: number; firstTry: boolean }>((res, rej) => {
          check();
          this.pending = { res, rej };
          const present = async () => {
            if (token.aborted) return;
            let tries = 0;
            for (;;) {
              this.hud = { ...this.hud, choice: { c, tries, picked: null, ok: null, key: performance.now() } };
              this.changed();
              const i = await uiChoice.ask(c.options.map((o) => ({ label: o.en, hz: o.hz || undefined, py: o.py })), c.prompt);
              if (token.aborted || !this.pending) return;
              const o = c.options[i];
              if (o?.right) {
                const firstTry = tries === 0;
                for (const t of c.tests) if (!this.results.has(t)) this.results.set(t, firstTry);
                for (const t of c.tests) phrasebook.used(t, firstTry); // recycling (LEARN_UX b): a use counts
                this.hud = { ...this.hud, choice: null };
                this.changed();
                host.chime();
                this.pending = null;
                res({ index: i, firstTry });
                return;
              }
              tries++;
              // wrong: an in-character reply, then the same choice again (no red, no penalty)
              this.hud = { ...this.hud, choice: null };
              this.changed();
              const reply = o?.reply ?? (c.hint ? { who: '', hz: '', py: '', en: c.hint } : null);
              if (reply) await sayRaw(tries >= 2 && c.hint ? { ...reply, en: `${reply.en} (${c.hint})` } : reply, () => !token.aborted);
            }
          };
          // a choice that tests words goes through the quiz gate (never quiz what was not taught)
          if (c.tests.length) host.gate(choiceQuiz(c), () => void present());
          else void present();
        }),
      prompt: (pd: PromptDef) =>
        new Promise<boolean>((res, rej) => {
          check();
          const key = performance.now();
          this.pending = { res: () => res(true), rej };
          this.promptDone = (ok) => {
            this.pending = null;
            res(ok);
          };
          this.hud = { ...this.hud, prompt: { ...pd, stamp: key, pressed: false } };
          this.changed();
          // a plain prompt card above you: the keycap and the word (recall-first: the English cue)
          const me = { get: () => { const t = host.tel(); return { x: t.x, y: host.groundY(t.x, t.z) + 2.3, z: t.z }; } };
          const k = pd.key === 'KeyT' ? 'T' : 'E';
          this.promptCard = wordCard.show(me, pd.recall ? { hz: `“${pd.en}”`, py: '', en: '', ctx: pd.verb } : { hz: pd.hz, py: pd.py ?? '', en: pd.en, ctx: pd.verb }, {
            word: false,
            maxDist: 1e6,
            closeCodes: [],
            actions: [{ code: pd.key, key: k, label: pd.verb, run: () => this.press(), keep: true }],
          });
          setTimeout(() => {
            if (this.hud.prompt?.stamp !== key || this.hud.prompt.pressed) return;
            if (this.promptCard) wordCard.hide(this.promptCard);
            this.promptCard = null;
            this.hud = { ...this.hud, prompt: null };
            this.changed();
            const f = this.promptDone;
            this.promptDone = null;
            f?.(false);
          }, pd.ms ?? 8000);
        }),
      keypad: (code: string, ms = 30000) =>
        new Promise<boolean>((res, rej) => {
          check();
          const key = performance.now();
          this.keypadCode = code;
          this.pending = { res: () => res(true), rej };
          const close = (ok: boolean) => {
            this.pending = null;
            setTimeout(() => {
              if (this.hud.keypad?.key === key) {
                this.hud = { ...this.hud, keypad: null };
                this.changed();
              }
            }, ok ? 700 : 900);
            res(ok);
          };
          this.keypadDone = close;
          this.hud = { ...this.hud, keypad: { typed: '', len: code.length, key } };
          this.changed();
          setTimeout(() => {
            if (this.keypadDone === close) {
              this.keypadDone = null;
              close(false);
            }
          }, ms);
        }),
      ask: (): Promise<{ index: number; firstTry: boolean }> => {
        throw new Error('modal asks are retired: use ctx.choose or an action');
      },
      objective: (text: string, target?: (Pt & { caption: string }) | null, hl?: string) => {
        this.hud = { ...this.hud, objective: text ? { text, hl, target: target ?? null } : null };
        this.changed();
      },
      callout: (c: Callout | null) => {
        this.hud = { ...this.hud, callout: c ? { ...c, key: performance.now() } : null };
        this.changed();
        // a radio or loudspeaker call is a subtitle like any other line
        if (c) {
          const zh = Boolean(c.hz);
          void subtitle.say(c.who ?? '警察 Police', zh ? c.hz : c.en, zh ? c.py : '', zh ? c.en : '', { noEnglish: zh && !c.showEn, ms: 2600, target: marks().filter((m) => (zh ? c.hz : c.en).includes(m)) });
        }
      },
      until: async (pred: () => boolean, timeoutMs = 60000) => {
        const t0 = performance.now();
        for (;;) {
          check();
          if (pred()) return true;
          if (performance.now() - t0 > timeoutMs) return false;
          await new Promise((r) => setTimeout(r, 150));
        }
      },
      sleep: async (ms: number) => {
        await new Promise((r) => setTimeout(r, ms));
        check();
      },
      fail: (reason: string): never => {
        throw new Fail(reason);
      },
      bonus: (label: string, cash: number) => this.bonus(label, cash),
      heard: (hz: string, understood: boolean) => {
        if (!this.results.has(hz)) {
          this.results.set(hz, understood);
          phrasebook.used(hz, understood); // you used it (said it, acted on it): it counts as a review
        }
      },
      busted: () => this.bustFlag,
    };
    try {
      await m.run(ctx);
      check();
      this.cleanup();
      this.finish(m, replay);
    } catch (e) {
      if (e instanceof Abort || token.aborted) return;
      this.cleanup();
      if (e instanceof Fail) {
        progression.breakStreak();
        this.setView({ kind: 'fail', m, reason: e.message });
        return;
      }
      console.error('mission error', e);
      this.active = null;
      this.setView(null);
    }
  }

  /** Words used, phrasebook update (spaced review), rewards, badge. */
  private finish(m: MissionDef, replay: boolean) {
    const now = Date.now();
    const tested = [...this.results.entries()];
    const words: SummaryWord[] = [];
    for (const id of [...m.teach, ...(m.uses ?? [])]) {
      const e = LEX[id];
      if (!e) continue;
      // a recycled tool word only shows when it was actually used; a taught one only when it was taught
      const isNew = m.teach.includes(id);
      if (isNew && !this.taught.has(id) && !phrasebook.word(id)) continue;
      // A word counts as tested if a tested phrase contains it (十五块 tests 十, 五 and 块).
      const hit = tested.filter(([t]) => hanOf(t).join('').includes(e.hz));
      const firstTry = hit.length ? hit.every(([, ok]) => ok) : undefined;
      if (!isNew && firstTry === undefined) continue;
      if (firstTry !== undefined) phrasebook.review(id, firstTry, now);
      else phrasebook.queue(id, REVIEW_SOON);
      const w = phrasebook.word(id);
      words.push({ e, firstTry, mastery: masteryOf(w), dueIn: w ? Math.max(0, w.due - now) : BOX_WAIT[0] });
    }
    const runs = phrasebook.bumpMission(STORE + m.id);
    const base = runs > 1 ? Math.round(m.reward.cash / 2) : m.reward.cash;
    const extra = this.bonuses.reduce((a, b) => a + b.cash, 0);
    const cash = Math.max(0, base + extra);
    const face = runs > 1 ? m.reward.face / 2 : m.reward.face;
    const xp = runs > 1 ? Math.round(m.reward.xp / 2) : m.reward.xp;
    this.host?.chime();
    progression.reward(cash, 'MISSION');
    progression.face = Math.min(1, progression.face + face);
    progression.emitStats();
    progression.missionPassed(`${m.cn} ${m.py} · ${m.title}`, xp);
    const badge = progression.awardBadge(m.reward.badge) ? m.reward.badge : null;
    this.setView({ kind: 'summary', m, s: { words, cash, face, xp, badge, bonuses: [...this.bonuses], replay: runs > 1 } });
  }
}

/** The gate's view of a choice: what it tests, with its options (for the quiz-gate proof too). */
export function choiceQuiz(c: ChoiceDef): QuizDef & { accept: number[] } {
  return {
    id: c.id,
    title: '',
    prompt: c.prompt,
    options: c.options.map((o) => ({ hanzi: o.hz, pinyin: o.py ?? '', english: o.en })),
    correctIndex: Math.max(0, c.options.findIndex((o) => o.right)),
    accept: c.options.map((o, i) => (o.right ? i : -1)).filter((i) => i >= 0),
    tests: c.tests,
  };
}

export const missions = new MissionRunner();
if (typeof window !== 'undefined') (window as unknown as { __missionRunner: MissionRunner }).__missionRunner = missions;
