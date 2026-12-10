// Runs one activity at a time (a lesson, the walking tour, or an errand) as a small async script.
// The UI (components/lessons) renders `view` and calls cont() / pick() / quit(); the game side is
// reached through a host that App provides. Every ask goes through host.gate (the quiz gate), and
// any word an ask would test that has not been taught yet is taught first, on our own card.
import type { QuizDef } from '../game/progression';
import { LEX, LEX_BY_HZ } from '../learn/lexicon';
import { phrasebook } from '../learn/phrasebook';
import { isTaught, quizMissing } from '../learn/taught';
import { hanOf } from '../learn/pinyin';
import { LESSONS, LESSON_BY_ID, lessonTeachIds } from './content';
import { ERRANDS, ERRAND_BY_ID } from './errands';
import { lessonStore } from './store';
import { TEACHER, TEACHER_SAYS } from './teacher';
import { TOUR, TOUR_END } from './tour';
import { learnUi } from '../ui/learnUi';
import { REVIEW_MOMENTS, type ReviewMoment } from './review';
import type { Ask, Ctx, ErrandDef, LessonDef, Line, Place, Pt, Task, TourStop } from './types';

export interface LessonHost {
  tel(): { x: number; z: number; speedKmh: number; isDriving: boolean };
  spotXZ(id: string): Pt | null;
  /** the quiz gate: present() runs once every tested word is taught */
  gate(q: QuizDef, present: () => void): void;
  play(hz: string, py?: string): void;
  /** say a line out loud by itself (Gemini TTS): her opening, a word as it is taught, a reply, a model line */
  speak?(hz: string, py?: string, queue?: boolean): void;
  chime(): void;
  /** how many times a side mission has been completed / is one running */
  missionCompleted(id: string): number;
  missionRunning(): boolean;
  /** make a side mission available: teach the words it needs (badges) */
  ensureBadges(ids: string[]): void;
  reward(cash: number, label: string, xp: number): void;
  /** face / stop facing an NPC */
  engage(spot: string | null): void;
  /** something else (a card, a quiz, a mission card, the phone) is open */
  busy(): boolean;
  /** which spots are near (for "what am I doing now") */
  near(r: number): { id: string; d: number }[];
  /** wanted stars */
  stars(): number;
}

export type ActKind = 'lesson' | 'tour' | 'errand' | 'review';
export interface Act {
  kind: ActKind;
  id: string;
  cn: string;
  title: string;
  via: 'person' | 'phone';
}

export type Step =
  | { step: 'opening' }
  | { step: 'intro'; text: string }
  | { step: 'model'; lines: Line[] }
  | { step: 'teach'; ids: string[]; i: number; n: number; why?: string }
  | { step: 'focus'; focus: LessonDef['focus'] }
  | { step: 'line'; line: Line }
  | { step: 'ask'; ask: Ask; picked: number | null; tries: number; reply: Line | null; result: 'right' | 'wrong' | 'shown' | null }
  | { step: 'stop'; stop: TourStop; i: number; n: number }
  | { step: 'message'; e: ErrandDef }
  | { step: 'debrief'; locals: Line[]; note: string; asked: number; firstTry: number; words: string[]; next: LessonDef | null; extra?: string; replay: Line[] }
  | { step: 'done'; title: string; line: Line; note?: string; reward: number };

export interface View {
  act: Act;
  s: Step;
  /** input paused (sitting with her, or talking to someone in the world) */
  modal: boolean;
  /** step dots */
  phase: number;
  phases: number;
}

export interface Hud {
  objective: { text: string; hl?: string; target: (Pt & { caption: string }) | null; /** performance.now() after which the line fades (the map marker stays) */ until?: number } | null;
  /** the chunks you need for the current task (a cheat sheet) */
  sheet: string[];
}

export interface InboxMsg {
  id: string;
  from: string;
  fromCn: string;
  text: string;
  line?: Line;
  at: number;
  action?: { kind: ActKind; id: string; label: string };
  read: boolean;
}

class Abort extends Error {}

const PERSON_R = 6;
const NUDGE_GAP = 4 * 60_000;
const ERRAND_GAP = 5 * 60_000;

/** Lexicon ids in a Mandarin string (greedy longest match), for encounter counts. */
export function idsInText(hz: string): string[] {
  const s = hanOf(hz).join('');
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    let j = Math.min(s.length, i + 8);
    while (j > i && !LEX_BY_HZ[s.slice(i, j)]) j--;
    if (j === i) {
      i++;
      continue;
    }
    out.push(LEX_BY_HZ[s.slice(i, j)].id);
    i = j;
  }
  return out;
}

/** how long a brief objective line stays up before it fades */
export const BRIEF_MS = 8000;

export class LessonRunner {
  view: View | null = null;
  hud: Hud = { objective: null, sheet: [] };
  act: Act | null = null;
  /** the NPC the player is facing for an exchange (App turns them to face each other) */
  engaged: string | null = null;
  inbox: InboxMsg[] = [];
  /** a toast for the newest unsolicited text */
  toast: InboxMsg | null = null;
  version = 0;
  private host: LessonHost | null = null;
  private ls = new Set<() => void>();
  private wake: ((v: unknown) => void) | null = null;
  private fail: ((e: Error) => void) | null = null;
  private lastNudge = -Infinity;
  private lastErrand = -Infinity;
  private actEnded = 0;
  private nudged = new Set<string>();
  private still = { x: 0, z: 0, since: 0 };
  private pendingDriving: string | null = null;
  /** the exchange in the world, as it happened (replayed in the debrief) */
  private transcript: Line[] | null = null;
  /**
   * The teacher's opening has not happened yet (a new player, before she calls). While it is due,
   * App does not award 走 for walking: she teaches it once, on her card, instead of twice.
   * LessonsLayer clears it when she calls, when the opening is skipped or already done.
   */
  openingDue = !lessonStore.state.opened && !lessonStore.isDone('first-steps');
  /** dev / tests: run task checks instantly */
  debugTeleport = false;

  setHost(h: LessonHost) {
    this.host = h;
  }
  subscribe(f: () => void) {
    this.ls.add(f);
    return () => this.ls.delete(f);
  }
  private emit() {
    this.version++;
    this.ls.forEach((f) => f());
  }
  /** input should be paused */
  get modal() {
    return Boolean(this.view?.modal);
  }

  // ---------------------------------------------------------------- waiting on the UI
  private wait<T = unknown>(): Promise<T> {
    return new Promise<T>((res, rej) => {
      this.wake = res as (v: unknown) => void;
      this.fail = rej;
    });
  }
  private async show(s: Step, modal: boolean, phase = 0, phases = 0): Promise<void> {
    if (!this.act) throw new Abort();
    this.view = { act: this.act, s, modal, phase, phases };
    this.emit();
    await this.wait();
  }
  /** Continue (Enter / click). */
  cont() {
    const w = this.wake;
    if (!w) return;
    this.wake = null;
    this.fail = null;
    w(undefined);
  }
  /** Leave the activity (Esc / Quit). It can be started again from the phone. */
  quit() {
    const f = this.fail;
    this.wake = null;
    this.fail = null;
    if (f) f(new Abort());
    else this.end();
  }
  private end() {
    if (this.act?.kind === 'lesson' && this.act.id === 'first-steps') lessonStore.setOpened();
    this.engageSpot(null);
    this.view = null;
    this.act = null;
    this.hud = { objective: null, sheet: [] };
    this.actEnded = performance.now();
    this.emit();
  }

  private engageSpot(spot: string | null) {
    this.engaged = spot;
    this.host?.engage(spot);
    this.emit();
  }

  // ---------------------------------------------------------------- teaching helpers
  private teachIds(ids: string[]) {
    for (const id of ids) if (LEX[id]) phrasebook.markSeen(id);
    lessonStore.encounter(ids.filter((id) => LEX[id]));
  }
  private heardLine(l: Line) {
    lessonStore.encounter(idsInText(l.hz));
  }

  /** Ask through the gate. Untaught words are taught on our own card first. */
  private async ask(make: () => Ask, modal: boolean, phase = 0, phases = 0): Promise<boolean> {
    const q = make();
    const missing = quizMissing(q);
    if (missing.length) {
      const ids = missing.flatMap((m) => {
        const e = LEX_BY_HZ[m];
        return e ? [e.id] : idsInText(m);
      });
      const known = ids.filter((id, i) => LEX[id] && ids.indexOf(id) === i);
      if (known.length) {
        this.teachIds(known);
        this.say(known.map((id) => LEX[id].hz).join('，'), known.length === 1 ? LEX[known[0]].py : undefined);
        await this.show({ step: 'teach', ids: known, i: 0, n: 1, why: 'You will need these first' }, modal, phase, phases);
      }
      missing.forEach((m) => phrasebook.markTaughtText(m));
    }
    await new Promise<void>((res) => this.host!.gate(q, () => res()));
    if (q.line) {
      this.heardLine(q.line);
      this.say(q.line.hz, q.line.py);
    }
    if (q.audio) this.host?.play(q.audio);
    let tries = 0;
    let firstTry = true;
    let preset: number | undefined;
    for (;;) {
      let i = preset;
      preset = undefined;
      if (i === undefined) {
        this.view = { act: this.act!, s: { step: 'ask', ask: q, picked: null, tries, reply: null, result: null }, modal, phase, phases };
        this.emit();
        i = await this.wait<number>();
      }
      const ok = i === q.correctIndex || Boolean(q.accept?.includes(i));
      const reply = q.replies?.[i] ?? null;
      const picked = q.options[i];
      if (picked && hanOf(picked.hanzi).length) this.host?.play(picked.hanzi.replace(/……/g, ''), picked.pinyin);
      if (ok) phrasebook.used(q.options[q.correctIndex].hanzi, tries === 0);
      if (ok) {
        if (this.transcript && picked) {
          if (q.line) this.transcript.push(q.line);
          this.transcript.push({ who: 'You', hz: picked.hanzi, py: picked.pinyin, en: picked.english, showEn: true });
          if (reply) this.transcript.push(reply);
        }
        lessonStore.answered(firstTry);
        lessonStore.encounter(idsInText(picked.hanzi));
        this.host?.chime();
        if (reply) this.say(reply.hz, reply.py, true);
        this.view = { act: this.act!, s: { step: 'ask', ask: q, picked: i, tries, reply, result: 'right' }, modal, phase, phases };
        this.emit();
        await this.wait();
        return firstTry;
      }
      firstTry = false;
      tries++;
      const shown = tries >= 2;
      this.view = { act: this.act!, s: { step: 'ask', ask: q, picked: i, tries, reply, result: shown ? 'shown' : 'wrong' }, modal, phase, phases };
      this.emit();
      // After a wrong answer: Enter tries again, or pick another option straight away.
      const nxt = await this.wait<number | undefined>();
      if (shown) {
        lessonStore.answered(false);
        return false;
      }
      if (typeof nxt === 'number') preset = nxt;
    }
  }

  // ---------------------------------------------------------------- tasks in the world
  private placeXZ(p: Place): Pt | null {
    return 'spot' in p ? this.host?.spotXZ(p.spot) ?? null : p.at;
  }
  private setObjective(text: string, p: Place | null, hl?: string, sheet: string[] = [], brief = false) {
    const at = p ? this.placeXZ(p) : null;
    this.hud = { objective: { text, hl, target: at ? { ...at, caption: p!.caption } : null, until: brief ? performance.now() + BRIEF_MS : undefined }, sheet };
    this.view = null;
    this.emit();
  }
  private async until(pred: () => boolean): Promise<void> {
    while (!pred()) {
      await new Promise<void>((res, rej) => {
        const t = setTimeout(res, 250);
        this.fail = (e) => {
          clearTimeout(t);
          rej(e);
        };
      });
      this.fail = null;
      if (!this.act) throw new Abort();
    }
  }
  private near(p: Place) {
    const at = this.placeXZ(p);
    const t = this.host!.tel();
    if (!at) return false;
    // Not while the police want you: a task never completes (and never opens a sit-down card that
    // pauses input) in the middle of a chase, or right after you knocked someone down.
    return Math.hypot(at.x - t.x, at.z - t.z) <= (p.r ?? 6) && !this.host!.busy() && this.host!.stars() === 0;
  }
  /** Debug/tests: jump to the task's place. */
  taskPlace(): Pt | null {
    return this.hud.objective?.target ?? null;
  }

  private async task(t: Task, sheet: string[]) {
    if (t.kind === 'mission') {
      this.host!.ensureBadges(t.needs);
      const before = this.host!.missionCompleted(t.mission);
      this.setObjective(t.text, null, t.hl, sheet);
      await this.until(() => this.host!.missionCompleted(t.mission) > before);
      return;
    }
    const brief = t.kind === 'reach' && Boolean(t.brief);
    this.setObjective(t.text, t.place, t.hl, brief ? [] : sheet, brief);
    await this.until(() => this.near(t.place) && !this.host!.tel().isDriving);
    if (t.kind === 'reach') return;
    const spot = 'spot' in t.place ? t.place.spot : null;
    if (spot) this.engageSpot(spot);
    this.transcript = [];
    const beats = t.beats;
    const asks = beats.filter((b) => 'ask' in b).length;
    let k = 0;
    for (const b of beats) {
      if ('line' in b) {
        this.transcript?.push(b.line);
        this.heardLine(b.line);
        this.say(b.line.hz, b.line.py);
        await this.show({ step: 'line', line: b.line }, true, k, asks);
      } else {
        await this.ask(b.ask, true, k++, asks);
      }
    }
    this.engageSpot(null);
  }

  // ---------------------------------------------------------------- lessons
  isPerson() {
    const p = this.host?.spotXZ(TEACHER.spot);
    const t = this.host?.tel();
    return Boolean(p && t && !t.isDriving && Math.hypot(p.x - t.x, p.z - t.z) < PERSON_R);
  }

  /** Start a lesson. Returns a reason string when it cannot start right now. */
  startLesson(id: string, opts: { force?: boolean } = {}): true | string {
    const def = LESSON_BY_ID[id];
    if (!def || !this.host) return 'no such lesson';
    // her one-minute class on Z is under way: the full lesson waits until it is over
    if (learnUi.claimed('class') && !opts.force) return 'class';
    if (this.act && !opts.force) return 'busy';
    if (this.act) this.quit();
    if (this.host.tel().isDriving && id !== 'first-steps') {
      this.pendingDriving = id;
      this.text(TEACHER_SAYS.driving, { kind: 'lesson', id, label: `Start: ${def.cn} ${def.title}` });
      return 'driving';
    }
    const via = this.isPerson() ? 'person' : 'phone';
    this.act = { kind: 'lesson', id, cn: def.cn, title: def.title, via };
    void this.runLesson(def).catch((e) => {
      if (!(e instanceof Abort)) console.error(e);
      this.end();
    });
    return true;
  }

  /** Said out loud by itself (falls back to the on-request voice when the host has no speak). */
  private say(hz: string, py?: string, queue?: boolean) {
    if (this.host?.speak) this.host.speak(hz, py, queue);
    else this.host?.play(hz, py);
  }

  private async runLesson(def: LessonDef) {
    const via = this.act!.via;
    const modal = via === 'person';
    if (via === 'person') this.engageSpot(TEACHER.spot);
    lessonStore.markStarted(def.id);
    const teachN = def.teach.length;
    const N = 3 + teachN + def.checks().length + 2;
    let ph = 0;
    const asked0 = lessonStore.state.asked;
    const first0 = lessonStore.state.firstTry;
    if (def.id === 'first-steps') {
      // The opening: one card that teaches 走 and gets out of the way the moment you walk.
      this.teachIds(lessonTeachIds(def));
      this.view = { act: this.act!, s: { step: 'opening' }, modal: false, phase: 0, phases: 0 };
      this.emit();
      // her line, out loud as the card shows: hello, I am your teacher, and the word
      this.say('你好！我是黄老师。走！', 'nǐ hǎo! wǒ shì huáng lǎo shī. zǒu!');
      await this.wait();
      // Walking off (or OK) is the proof: 走 is learned by doing it.
      this.host!.ensureBadges(['zou']);
    } else {
      await this.show({ step: 'intro', text: def.intro }, modal, ph++, N);
      if (def.model.length) {
        def.model.forEach((l) => this.heardLine(l));
        this.say(def.model.map((l) => l.hz.replace(/……|…/g, '')).join('，'));
        await this.show({ step: 'model', lines: def.model }, modal, ph++, N);
      }
      for (let i = 0; i < teachN; i++) {
        const t = def.teach[i];
        const ids = Array.isArray(t) ? t : [t];
        this.teachIds(ids);
        const said = ids.map((id) => LEX[id]).filter(Boolean);
        if (said.length) this.say(said.map((e) => e.hz).join('，'), said.length === 1 ? said[0].py : undefined);
        await this.show({ step: 'teach', ids, i, n: teachN }, modal, ph++, N);
      }
      this.teachIds(def.focus.words ?? []);
      // Reused words count as encounters only once they have been taught (otherwise they are just input).
      lessonStore.encounter((def.reuse ?? []).filter((id) => LEX[id] && isTaught(LEX[id].hz)));
      await this.show({ step: 'focus', focus: def.focus }, modal, ph++, N);
      for (const c of def.checks()) await this.ask(() => c, modal, ph++, N);
    }
    const sheet = lessonTeachIds(def).filter((id) => LEX[id]);
    this.transcript = null;
    await this.task(def.task, sheet);
    const replay = this.transcript ?? [];
    this.transcript = null;
    lessonStore.markDone(def.id);
    this.host!.reward(def.id === 'first-steps' ? 10 : 25, 'LESSON', 20);
    const next = this.nextLesson();
    // Back with the teacher (or still on the phone) for the debrief.
    this.act!.via = this.isPerson() ? 'person' : 'phone';
    def.debrief.locals.forEach((l) => this.heardLine(l));
    await this.show(
      { step: 'debrief', locals: def.debrief.locals, note: def.debrief.note, asked: lessonStore.state.asked - asked0, firstTry: lessonStore.state.firstTry - first0, words: sheet, next, replay },
      this.act!.via === 'person',
      N - 1,
      N
    );
    this.end();
    if (this.chainNext && next) {
      const n = next;
      this.chainNext = false;
      setTimeout(() => this.startLesson(n.id), 50);
    }
  }
  /** set by the debrief's "Next lesson" button */
  chainNext = false;

  /** The earliest unfinished lesson this one builds on (depth-first through `after`). */
  firstMissing(l: LessonDef, seen = new Set<string>()): LessonDef | null {
    for (const a of l.after ?? []) {
      if (seen.has(a) || lessonStore.isDone(a)) continue;
      seen.add(a);
      const d = LESSON_BY_ID[a];
      if (!d) continue;
      return this.firstMissing(d, seen) ?? d;
    }
    return null;
  }
  /** The next lesson in the course: the first not done whose "after" lessons are done (or just the first not done). */
  nextLesson(): LessonDef | null {
    const open = LESSONS.filter((l) => !lessonStore.isDone(l.id));
    return open.find((l) => (l.after ?? []).every((a) => lessonStore.isDone(a))) ?? open[0] ?? null;
  }

  // ---------------------------------------------------------------- "a lesson about what I'm doing now"
  contextNow(): Ctx[] {
    const h = this.host;
    if (!h) return [];
    const t = h.tel();
    const out: Ctx[] = [];
    if (h.stars() > 0) out.push('police');
    if (t.isDriving) out.push('driving', 'taxi');
    const near = h.near(16).map((n) => n.id);
    const has = (p: string) => near.some((id) => id.startsWith(p));
    if (has('stall-kopi')) out.push('kopi');
    if (has('stall-') || has('seat-')) out.push('stall');
    if (has(TEACHER.spot) || has('stall-') || has('seat-')) out.push('maxwell');
    if (has('landmark-temple') || has('npc-master-wu') || has('landmark-mariamman') || has('landmark-jamae')) out.push('temple');
    if (has('npc-bus-auntie')) out.push('busstop', 'bus');
    if (has('npc-souvenir-auntie') || has('landmark-pagoda')) out.push('souvenir', 'shop');
    if (has('npc-bakkwa')) out.push('shop');
    if (has('npc-lost-tourist')) out.push('lost');
    if (has('npc-uncle-tan')) out.push('mrt');
    if (!out.length) out.push('street');
    return out;
  }
  /** Best lesson for right now: an unfinished one about this place, else a refresher, else the next one. */
  lessonForNow(): { lesson: LessonDef; why: 'here' | 'refresh' | 'next' | 'first'; for?: LessonDef } | null {
    const ctx = this.contextNow();
    const order = LESSONS.filter((l) => l.id !== 'first-steps');
    const match = (l: LessonDef) => l.ctx.some((c) => ctx.includes(c));
    const ready = (l: LessonDef) => (l.after ?? []).every((a) => lessonStore.isDone(a));
    const fresh = order.find((l) => match(l) && !lessonStore.isDone(l.id) && ready(l));
    if (fresh) return { lesson: fresh, why: 'here' };
    // A lesson about this place exists but needs an earlier one first: offer that one (the course
    // builds on itself, and its questions only use words taught so far).
    const wanted = order.find((l) => match(l) && !lessonStore.isDone(l.id));
    if (wanted) {
      const first = this.firstMissing(wanted);
      if (first) return { lesson: first, why: 'first', for: wanted };
    }
    const next = this.nextLesson();
    if (next && next.id !== 'first-steps') return { lesson: next, why: 'next' };
    const again = order.find(match);
    return again ? { lesson: again, why: 'refresh' } : null;
  }
  startNow(): true | string {
    const f = this.lessonForNow();
    return f ? this.startLesson(f.lesson.id) : 'no lesson';
  }

  // ---------------------------------------------------------------- the walking tour
  startTour(): true | string {
    if (!this.host) return 'no host';
    if (this.act) return 'busy';
    this.act = { kind: 'tour', id: TOUR.id, cn: TOUR.cn, title: TOUR.title, via: this.isPerson() ? 'person' : 'phone' };
    void this.runTour().catch((e) => {
      if (!(e instanceof Abort)) console.error(e);
      this.end();
    });
    return true;
  }
  private async runTour() {
    const stops = TOUR.stops;
    let i = lessonStore.state.tourStop % stops.length;
    if (i === 0) await this.show({ step: 'intro', text: `${TOUR.blurb} Walk with me: the next stop is always on your map.` }, false, 0, stops.length);
    for (; i < stops.length; i++) {
      const st = stops[i];
      this.setObjective(`Tour stop ${i + 1}/${stops.length}: ${st.title} · ${st.cn}`, st.place, st.cn, st.teach);
      await this.until(() => this.near(st.place));
      this.teachIds(st.teach);
      st.story.forEach((l) => this.heardLine(l));
      this.say(st.story.map((l) => l.hz).join(''));
      await this.show({ step: 'stop', stop: st, i, n: stops.length }, false, i, stops.length);
      await this.ask(st.ask, false, i, stops.length);
      lessonStore.setTour(i + 1 < stops.length ? i + 1 : 0, i + 1 === stops.length);
    }
    this.heardLine(TOUR_END.line);
    this.host!.reward(40, 'TOUR', 40);
    await this.show({ step: 'done', title: `${TOUR.cn} · ${TOUR.title}`, line: TOUR_END.line, note: TOUR_END.note, reward: 40 }, false);
    this.end();
  }

  // ---------------------------------------------------------------- errands
  /** Errands you could be sent on now: their lessons are done, not done before (or done long ago). */
  errandsOpen(): ErrandDef[] {
    return ERRANDS.filter((e) => e.after.every((a) => lessonStore.isDone(a)) && !lessonStore.state.errandsDone[e.id]);
  }
  /** Send an errand as a text (it waits in the phone until you take it). */
  sendErrand(id: string) {
    const e = ERRAND_BY_ID[id];
    if (!e || this.inbox.some((m) => m.action?.id === id && !m.read)) return false;
    this.text(e.msg.hz, { kind: 'errand', id, label: 'Do it' }, e.from, e.fromCn, e.msg);
    return true;
  }
  startErrand(id: string): true | string {
    const e = ERRAND_BY_ID[id];
    if (!e || !this.host) return 'no such errand';
    if (this.act) return 'busy';
    this.inbox.forEach((m) => m.action?.id === id && (m.read = true));
    this.act = { kind: 'errand', id, cn: e.fromCn, title: `Errand for ${e.from}`, via: 'phone' };
    void this.runErrand(e).catch((err) => {
      if (!(err instanceof Abort)) console.error(err);
      this.end();
    });
    return true;
  }
  private async runErrand(e: ErrandDef) {
    if (e.teach?.length) this.teachIds(e.teach);
    this.heardLine(e.msg);
    lessonStore.encounter(e.uses);
    this.host!.play(e.msg.hz, e.msg.py);
    await this.show({ step: 'message', e }, false);
    await this.task(e.task, e.uses);
    if (e.then) await this.task(e.then, e.uses);
    lessonStore.errandDone(e.id);
    this.host!.reward(e.reward, 'ERRAND', 15);
    this.heardLine(e.done);
    this.host!.play(e.done.hz, e.done.py);
    await this.show({ step: 'done', title: `${e.fromCn} ${e.from}`, line: e.done, reward: e.reward }, false);
    this.end();
  }

  // ---------------------------------------------------------------- context review moments
  /** A due word, and you are standing where it belongs: someone there needs it. Returns the moment, or null. */
  reviewMomentHere(dueIds: Set<string>, near: (spot: string, r: number) => boolean, now = Date.now()): ReviewMoment | null {
    for (const m of REVIEW_MOMENTS) {
      if (!m.after.every((a) => (a === 'tour' ? lessonStore.state.tourDone > 0 : lessonStore.isDone(a)))) continue;
      if (now - (this.reviewedAt[m.id] ?? -Infinity) < 20 * 60_000) continue;
      if (!m.reviews.some((id) => dueIds.has(id) && LEX[id] && isTaught(LEX[id].hz))) continue;
      if (near(m.spot, m.r)) return m;
    }
    return null;
  }
  private reviewedAt: Record<string, number> = {};
  startReview(id: string): true | string {
    const m = REVIEW_MOMENTS.find((x) => x.id === id);
    if (!m || !this.host) return 'no such review';
    if (this.act) return 'busy';
    if (this.host.tel().isDriving) return 'driving';
    this.reviewedAt[m.id] = Date.now();
    this.act = { kind: 'review', id, cn: '复习', title: 'Quick review', via: 'person' };
    void this.runReview(m).catch((e) => {
      if (!(e instanceof Abort)) console.error(e);
      this.end();
    });
    return true;
  }
  private async runReview(m: ReviewMoment) {
    const spot = m.spot.startsWith('npc-') ? m.spot : null;
    if (spot) this.engageSpot(spot);
    for (const l of m.lines) {
      this.heardLine(l);
      this.host!.play(l.hz, l.py);
    }
    // Non-modal: you can walk away (Esc) at any time; a miss only brings the word back sooner.
    for (const a of m.asks()) {
      const ok = await this.ask(() => a, false);
      for (const id of m.reviews) if (LEX[id] && isTaught(LEX[id].hz)) phrasebook.review(id, ok);
    }
    this.end();
  }

  // ---------------------------------------------------------------- texts from the teacher (and others)
  text(text: string, action?: InboxMsg['action'], from = TEACHER.name, fromCn = TEACHER.cn, line?: Line) {
    const m: InboxMsg = { id: `m${Date.now()}-${this.inbox.length}`, from, fromCn, text, line, at: Date.now(), action, read: false };
    this.inbox.push(m);
    if (this.inbox.length > 40) this.inbox.shift();
    this.toast = m;
    this.emit();
    setTimeout(() => {
      if (this.toast === m) {
        this.toast = null;
        this.emit();
      }
    }, 9000);
    return m;
  }
  dismissToast() {
    this.toast = null;
    this.emit();
  }
  /** Take the action on a message (Start the lesson / Do the errand). */
  act_on(m: InboxMsg): true | string {
    m.read = true;
    this.toast = null;
    this.emit();
    if (!m.action) return 'no action';
    if (m.action.kind === 'lesson') return this.startLesson(m.action.id);
    if (m.action.kind === 'errand') return this.startErrand(m.action.id);
    return this.startTour();
  }

  /**
   * Called about once a second by the layer. The teacher speaks up only at natural moments, at
   * most every few minutes, never while you drive, and never in the middle of something.
   */
  tick(now: number, missionIds: string[]) {
    const h = this.host;
    if (!h || this.act || h.busy() || h.missionRunning() || learnUi.claimed('class')) return;
    const t = h.tel();
    if (t.isDriving) return;
    // A lesson asked for while driving starts once you are out of the car.
    if (this.pendingDriving) {
      const id = this.pendingDriving;
      this.pendingDriving = null;
      this.text("You've parked. Ready when you are.", { kind: 'lesson', id, label: `Start: ${LESSON_BY_ID[id]?.cn ?? ''}` });
      return;
    }
    const s = this.still;
    if (Math.hypot(t.x - s.x, t.z - s.z) > 1.5) {
      s.x = t.x;
      s.z = t.z;
      s.since = now;
    }
    const standing = now - s.since;
    if (!lessonStore.settings.nudges || !lessonStore.state.opened || now - this.actEnded < 60_000 || now - this.lastNudge < NUDGE_GAP) return;
    // (a) A side mission is available and its lesson is not done: offer the lesson, once.
    for (const mid of missionIds) {
      const l = LESSONS.find((x) => x.task.kind === 'mission' && x.task.mission === mid);
      if (!l || lessonStore.isDone(l.id) || this.nudged.has(l.id)) continue;
      this.nudged.add(l.id);
      this.lastNudge = now;
      this.text(`Before you try the ${l.cn} job, want three minutes on what to say? 先学一下 (learn it first)?`, { kind: 'lesson', id: l.id, label: `Lesson: ${l.cn} ${l.title}` });
      return;
    }
    // (b) Standing at a place a lesson is about, and that lesson is not done.
    if (standing > 4000) {
      const f = this.lessonForNow();
      if (f && f.why === 'here' && !this.nudged.has(f.lesson.id)) {
        this.nudged.add(f.lesson.id);
        this.lastNudge = now;
        this.text(`You're right where we could do "${f.lesson.title}". Want a short lesson now?`, { kind: 'lesson', id: f.lesson.id, label: `Lesson: ${f.lesson.cn} ${f.lesson.title}` });
        return;
      }
    }
    // (c) Idle on foot: someone sends you an errand that uses what you have learned.
    if (standing > 20000 && now - this.lastErrand > ERRAND_GAP) {
      const e = this.errandsOpen().find((x) => !this.inbox.some((m) => m.action?.id === x.id));
      if (e) {
        this.lastErrand = now;
        this.lastNudge = now;
        this.sendErrand(e.id);
      }
    }
  }

  /** Dev: jump the player to the task's place (tests). */
  debugState() {
    return {
      act: this.act,
      step: this.view?.s.step ?? null,
      modal: this.modal,
      objective: this.hud.objective?.text ?? null,
      target: this.hud.objective?.target ?? null,
      ask: this.view?.s.step === 'ask' ? { id: this.view.s.ask.id, correct: this.view.s.ask.correctIndex, result: this.view.s.result } : null,
      inbox: this.inbox.map((m) => ({ from: m.fromCn, text: m.text, action: m.action, read: m.read })),
      toast: this.toast?.text ?? null,
    };
  }
  /** Dev: answer the open ask (right or wrong). */
  debugAnswer(right = true) {
    const v = this.view;
    if (!v || v.s.step !== 'ask') return 'no ask';
    if (v.s.result) {
      this.cont();
      return 'continued';
    }
    const q = v.s.ask;
    const i = right ? q.correctIndex : q.options.findIndex((_, k) => k !== q.correctIndex && !q.accept?.includes(k));
    this.pick(i);
    return 'picked ' + i;
  }
  pick(i: number) {
    const v = this.view;
    if (!v || v.s.step !== 'ask' || v.s.result === 'right' || v.s.result === 'shown') return;
    this.cont_with(i);
  }
  private cont_with(v: unknown) {
    const w = this.wake;
    if (!w) return;
    this.wake = null;
    this.fail = null;
    w(v);
  }
}

export const lessons = new LessonRunner();
export { isTaught };
if (typeof window !== 'undefined') (window as unknown as { __lessonRunner: LessonRunner }).__lessonRunner = lessons;
