// Runs one side mission at a time: the intro card (teach first), the scene (lines, asks through the
// quiz gate, open-world stages with an objective and a minimap target), kind fail and retry, and the
// summary (words used, phrasebook update, review scheduling, rewards). No React here: the UI
// (components/missions/MissionLayer.tsx) renders `view` and `hud` and calls cont / pick / quit.
import { gameEvents } from '../game/gameEvents';
import { progression } from '../game/progression';
import { LEX, type LexEntry } from '../learn/lexicon';
import { hanOf } from '../learn/pinyin';
import { BOX_WAIT, masteryOf, phrasebook, type Mastery } from '../learn/phrasebook';
import { MISSIONS, MISSION_BY_ID } from './content';
import type { AskDef, Callout, Line, MissionDef, MissionHost, Pt } from './types';
import { storyState } from '../story/state';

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

export type View =
  | { kind: 'notice'; m: MissionDef }
  | { kind: 'intro'; m: MissionDef; words: LexEntry[]; replay: boolean }
  | { kind: 'line'; m: MissionDef; line: Line }
  | { kind: 'ask'; m: MissionDef; ask: AskDef; tries: number; picked: number | null; ok: boolean | null; reply: Line | null; reveal: boolean }
  | { kind: 'fail'; m: MissionDef; reason: string }
  | { kind: 'summary'; m: MissionDef; s: Summary };

export interface Hud {
  objective: { text: string; hl?: string; target: (Pt & { caption: string }) | null } | null;
  callout: (Callout & { key: number }) | null;
}

class Abort extends Error {}
class Fail extends Error {}

const STORE = 'side:';

export class MissionRunner {
  view: View | null = null;
  hud: Hud = { objective: null, callout: null };
  active: MissionDef | null = null;
  private host: MissionHost | null = null;
  private token = { aborted: false };
  private pending: { res: (v: { index: number; firstTry: boolean }) => void; rej: (e: Error) => void } | null = null;
  private lineDone: (() => void) | null = null;
  private results = new Map<string, boolean>();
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
      // Teach first: every word the mission will ask for is now shown, heard and in the phrasebook.
      v.words.forEach((e) => phrasebook.markSeen(e.id));
      this.setView(null);
      this.run(v.m, v.replay);
    } else if (v.kind === 'line') {
      const f = this.lineDone;
      this.lineDone = null;
      this.setView(null);
      f?.();
    } else if (v.kind === 'ask' && v.reveal) {
      const p = this.pending;
      this.pending = null;
      this.setView(null);
      p?.res({ index: v.ask.correctIndex, firstTry: false });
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
    this.pending?.rej(new Abort());
    this.pending = null;
    this.lineDone = null;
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

  // ---------------------------------------------------------------- ask / line answers from the UI
  pick(i: number) {
    const v = this.view;
    if (!v || v.kind !== 'ask' || v.ok || v.reveal) return;
    const a = v.ask;
    const ok = i === a.correctIndex || Boolean(a.accept?.includes(i));
    if (ok) {
      const firstTry = v.tries === 0;
      for (const t of a.tests?.length ? a.tests : [a.options[a.correctIndex].hanzi]) if (!this.results.has(t)) this.results.set(t, firstTry);
      phrasebook.used(a.options[a.correctIndex].hanzi, firstTry);
      this.setView({ ...v, picked: i, ok: true, reply: a.replies?.[i] ?? null });
      this.host?.chime();
      const p = this.pending;
      this.pending = null;
      setTimeout(() => {
        if (this.view === null || this.view.kind !== 'ask' || this.view.ask !== a) return;
        this.setView(null);
        p?.res({ index: i, firstTry });
      }, 750);
      return;
    }
    const tries = v.tries + 1;
    const reply = a.replies?.[i] ?? null;
    if (reply) this.host?.play(reply.hz, reply.py);
    this.setView({ ...v, tries, picked: i, ok: false, reply, reveal: tries >= 3 });
  }

  /** Spoken answer (hold T) graded as a pass: counts as picking the right option, plus a small bonus. */
  saidRight() {
    const v = this.view;
    if (!v || v.kind !== 'ask' || v.ok) return;
    this.bonus('Said it aloud', 5);
    this.pick(v.ask.correctIndex);
  }

  bonus(label: string, cash: number) {
    this.bonuses.push({ label, cash });
    this.changed();
  }

  // ---------------------------------------------------------------- running a script
  private cleanup() {
    this.hud = { objective: null, callout: null };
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
    const ctx = {
      host,
      replay,
      line: (l: Line) =>
        new Promise<void>((res, rej) => {
          check();
          host.play(l.hz, l.py);
          this.lineDone = res;
          this.pending = { res: () => res(), rej };
          this.setView({ kind: 'line', m, line: l });
        }).then(() => {
          this.pending = null;
          check();
        }),
      ask: (a: AskDef) =>
        new Promise<{ index: number; firstTry: boolean }>((res, rej) => {
          check();
          this.pending = { res, rej };
          host.gate(a, () => {
            if (token.aborted) return;
            if (a.line) host.play(a.line.hz, a.line.py);
            this.setView({ kind: 'ask', m, ask: a, tries: 0, picked: null, ok: null, reply: null, reveal: false });
          });
        }),
      objective: (text: string, target?: (Pt & { caption: string }) | null, hl?: string) => {
        this.hud = { ...this.hud, objective: text ? { text, hl, target: target ?? null } : null };
        this.changed();
      },
      callout: (c: Callout | null) => {
        this.hud = { ...this.hud, callout: c ? { ...c, key: performance.now() } : null };
        this.changed();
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
        if (!this.results.has(hz)) this.results.set(hz, understood);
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
    for (const id of m.teach) {
      const e = LEX[id];
      if (!e) continue;
      // A word counts as tested if a tested phrase contains it (十五块 tests 十, 五 and 块).
      const hit = tested.filter(([t]) => hanOf(t).join('').includes(e.hz));
      const firstTry = hit.length ? hit.every(([, ok]) => ok) : undefined;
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

export const missions = new MissionRunner();
if (typeof window !== 'undefined') (window as unknown as { __missionRunner: MissionRunner }).__missionRunner = missions;
