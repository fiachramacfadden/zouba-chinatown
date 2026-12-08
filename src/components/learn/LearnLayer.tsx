import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameEngine, HudTelemetry } from '../../game/GameEngine';
import { gameEvents } from '../../game/gameEvents';
import { progression } from '../../game/progression';
import { CHARS } from '../../learn/chars';
import { LEX } from '../../learn/lexicon';
import { hanOf, syllables } from '../../learn/pinyin';
import { phrasebook, reviewQuestion, type QKind, type ReviewQ } from '../../learn/phrasebook';
import { learnBus, type Lesson } from '../../learn/bus';
import { LearnScanner, type ScanTarget } from '../../learn/scanner';
import { buildStaticIndex, staticIndexSize, staticNear, type Candidate } from '../../learn/worldIndex';
import { subjectIds, type InspectSubject } from '../../learn/registry';
import { startRecording, type Recording } from '../../learn/recorder';
import { gradeSpeech, type SpeakResult } from '../../learn/speak';
import { canSpeakTest } from '../../learn/gate';
import { isTaught } from '../../learn/taught';
import { lessons } from '../../lessons/runner';
import { lessonStore } from '../../lessons/store';
import { goals } from '../../learn/goals';
import { Journal } from './Journal';
import { hear, hint, learnUi, learnUiStore, wordCard, type CardAction, type WordItem } from '../../ui/learnUi';
import { learnSettings } from '../../ui/settings';
import { T } from '../../ui/tokens';

/*
 * The learning layer: everything you can learn from the world, on your terms (docs/learn/LEARN_UX.md §5).
 *  - Look (hold Q): a quiet glyph label names the kind of thing ("Shop sign"); nothing is taught yet.
 *  - Word card (tap Q): one card above the thing (src/ui WordCard). Opening it is what teaches.
 *    Space hears it (never on its own), T says it (optional), K saves it for review, M shows more.
 *  - Review (J): only words you have been shown. Lessons: the quiz gate's "learn this first" card.
 * Nothing here plays audio unless the player asks.
 */

const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const SCAN_MS = 250;
/** Action prompts the approach tag must never cover or stack under. */
const PROMPT_IDS = ['vehicle-prompt', 'context-bubble', 'hud-head-prompt'];

const CSS = `
@keyframes ll-in { from { opacity: 0; transform: translate(-50%, calc(-100% + 6px)) } to { opacity: 1; transform: translate(-50%, -100%) } }
@keyframes ll-fade { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.ll-tag { animation: ll-in 180ms cubic-bezier(.2,.8,.2,1) both }
.ll-card { animation: ll-fade 180ms cubic-bezier(.2,.8,.2,1) both }
.ll-fade { animation: ll-fade 180ms cubic-bezier(.2,.8,.2,1) both }
@media (prefers-reduced-motion: reduce) { .ll-tag, .ll-card, .ll-fade { animation: none !important } }
`;

/** Explicit listens only (a key or a click). */
const say = (hz: string, py?: string) => {
  hear(hz, py);
};

/** "This is a bus stop" / "Greet them" / "This sign says". */
function leadFor(s: InspectSubject) {
  const en = s.phrase.en;
  const art = /^(a|an|the) /i.test(en) ? en : /^[aeiou]/i.test(en) ? `an ${en}` : `a ${en}`;
  switch (s.kind) {
    case 'person':
      return 'Greet them';
    case 'sign':
      return s.phraseIds[0]?.startsWith('st-') ? 'This street is' : 'This sign means';
    case 'stall': {
      // "Tian Tian Hainanese Chicken Rice · signature dish"
      const name = s.kicker.split(' · ').slice(1).join(' · ');
      return name ? `${name} · signature dish` : 'This stall sells';
    }
    case 'landmark':
    case 'mrt':
      return 'This is';
    case 'bus':
      return en.startsWith('bus ') ? 'This is' : `This is ${art}`;
    default:
      return `This is ${art}`;
  }
}

/** The word card for a thing: the phrase, one line of context, and (M) its characters and an example. */
function itemFor(s: InspectSubject): WordItem {
  const head = s.phraseIds.map((id) => LEX[id]).filter(Boolean);
  const main = head.length === 1 ? head[0] : null;
  const sy = syllables(s.phrase.py);
  const hans = hanOf(s.phrase.hz);
  const chars = hans.length <= 6 ? [...new Set(hans)].map((c) => ({ c, py: sy[hans.indexOf(c)]?.text ?? '', en: CHARS[c]?.m ?? '' })) : undefined;
  const notes: string[] = [];
  if (head.length > 1) notes.push(head.map((e) => `${e.hz} ${e.en}`).join(' + '));
  if (main?.lit) notes.push(`Literally: ${main.lit}`);
  if (main?.how) notes.push(main.how);
  head.filter((e) => e.sg).forEach((e) => notes.push(`In Singapore: ${e.sg}`));
  if (s.sign?.cn) notes.push(`On the sign: ${s.sign.cn}${s.sign.en ? ` (${s.sign.en})` : ''}`);
  if (s.sign?.focus) notes.push(`Spot ${s.sign.focus.c} ${s.sign.focus.py}: ${s.sign.focus.en}`);
  if (s.fact) notes.push(s.fact);
  const example = s.example ? { hz: s.example[0], py: s.example[1], en: s.example[2] } : undefined;
  const hasMore = Boolean((chars && chars.length > 1) || example || notes.length);
  return {
    hz: s.phrase.hz,
    py: s.phrase.py,
    en: s.phrase.en,
    ids: s.phraseIds,
    ctx: leadFor(s),
    more: hasMore ? { chars: chars && chars.length > 1 ? chars : undefined, example, note: notes.slice(0, 3).join('\n') || undefined } : undefined,
  };
}

/** Short name for the kind of thing ("Shop sign", "Bus stop"), from the kicker. */
const kindLabel = (s: InspectSubject) => s.kicker.split(' · ')[0];

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
};

interface Props {
  engine: GameEngine | null;
  tel: () => HudTelemetry;
  /** another card, quiz or the phone is open: hide labels and ignore keys */
  blocked: boolean;
}

export const LearnLayer: React.FC<Props> = ({ engine, tel, blocked }) => {
  const [target, setTarget] = useState<ScanTarget | null>(null);
  const [card, setCard] = useState<InspectSubject | null>(null);
  const [review, setReview] = useState<{ q: ReviewQ; picked: number | null; left: number; done: number } | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(learnBus.current());
  const [journal, setJournal] = useState(false);
  const journalRef = useRef(journal);
  journalRef.current = journal;
  const [, force] = useState(0);
  const tagRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef<ScanTarget | null>(null);
  const cardIdRef = useRef<string | null>(null);
  const scannerRef = useRef<LearnScanner | null>(null);
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const cardRef = useRef(card);
  cardRef.current = card;
  const reviewRef = useRef(review);
  reviewRef.current = review;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  // Labels are opt-in and in context: when you stop and look, while you hold Q ("look"), or when the
  // thing is part of your current lesson task. Never while driving (the scanner returns nothing).
  const lookRef = useRef({ held: false, at: 0 });
  const rawRef = useRef<ScanTarget | null>(null);
  const moveRef = useRef({ x: 0, z: 0, at: 0 });
  const hintAt = useRef(0);
  const hintIds = useRef(new Set<string>());

  useEffect(() => phrasebook.subscribe(() => force((n) => n + 1)) as unknown as () => void, []);
  useEffect(() => learnBus.on(setLesson) as unknown as () => void, []);
  useEffect(() => {
    learnBus.panelOpen = Boolean(review || lesson);
    if (review || lesson) learnUi.claim('learn-panel');
    else learnUi.release('learn-panel');
  }, [review, lesson]);
  // The word card lives in src/ui; keep our copy in step when it closes there (Esc, Q, walking away).
  useEffect(
    () =>
      learnUiStore.subscribe(() => {
        if (cardIdRef.current && wordCard.current()?.id !== cardIdRef.current) {
          cardIdRef.current = null;
          setCard(null);
        }
      }),
    [],
  );

  // Story words (badges) count as taught too: the gate and the phrasebook stay in step.
  useEffect(() => {
    progression.getBadges().forEach((b) => phrasebook.markTaughtText(b.hanzi));
    return gameEvents.on((e) => {
      if (e.type === 'badge') phrasebook.markTaughtText(e.hanzi);
    }) as unknown as () => void;
  }, []);

  // Build the static index once the world is up; the scanner then runs at 4 Hz.
  useEffect(() => {
    if (!engine) return;
    scannerRef.current = new LearnScanner(engine);
    let alive = true;
    const boot = setInterval(() => {
      if ((window as unknown as { __surveyTrees?: unknown }).__surveyTrees || performance.now() > 40000) {
        clearInterval(boot);
        if (alive) buildStaticIndex(engine).catch(() => undefined);
      }
    }, 1000);
    const iv = setInterval(() => {
      const sc = scannerRef.current;
      if (!sc) return;
      const t = tel();
      const off = blockedRef.current || !phrasebook.settings.hints || t.isSitting;
      const raw = off ? null : sc.scan({ driving: t.isDriving, speedKmh: t.speedKmh });
      rawRef.current = raw;
      const nowMs = performance.now();
      const mv = moveRef.current;
      if (Math.hypot(t.x - mv.x, t.z - mv.z) > 0.5) Object.assign(mv, { x: t.x, z: t.z, at: nowMs });
      const look = lookRef.current.held && nowMs - lookRef.current.at > 200;
      const still = nowMs - mv.at > 900;
      const task = Boolean(raw && lessons.hud.sheet.length && raw.subject.phraseIds.some((id) => lessons.hud.sheet.includes(id)));
      const mode = lessonStore.settings.labels;
      const next = raw && (look || task || mode === 'always' || (mode === 'stop' && still)) ? raw : null;
      const prev = targetRef.current;
      targetRef.current = next;
      if (next?.cand.key !== prev?.cand.key || next?.isNear !== prev?.isNear) setTarget(next);
      if (cardRef.current && blockedRef.current) closeCard();
      if (journalRef.current && blockedRef.current) setJournal(false);
      // Notice: a small glyph over up to three new, nearby things (no words yet: those are on the card).
      if (nowMs - hintAt.current > 1000 || (next && hintIds.current.size)) {
        hintAt.current = nowMs;
        const want = new Set<string>();
        // (none while a look label is up: one marker per thing, one thing at a time)
        if (!off && !t.isDriving && !cardRef.current && !reviewRef.current && !next) {
          const out: Candidate[] = [];
          staticNear(t.x, t.z, 12, out);
          const fresh = out
            .map((c) => ({ c, d: Math.hypot(c.x - t.x, c.z - t.z) }))
            .sort((a, b) => a.d - b.d)
            .filter(({ c }) => {
              const sub = c.make();
              return Boolean(sub && sub.phraseIds.length && sub.phraseIds.some((id) => !phrasebook.word(id)));
            })
            .slice(0, 3);
          for (const { c } of fresh) {
            const id = `lh-${c.key}`;
            want.add(id);
            if (!hintIds.current.has(id)) hint.mark({ at: { x: c.x, y: c.y + 0.35, z: c.z } }, { id, key: 'Q', near: c.near, label: c.kind });
          }
        }
        for (const id of hintIds.current) if (!want.has(id)) hint.clear(id);
        hintIds.current = want;
      }
    }, SCAN_MS);
    return () => {
      alive = false;
      clearInterval(boot);
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  // Pin the label above the thing every frame (cheap: one projection).
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = tagRef.current;
      const t = targetRef.current;
      if (!el || !t || !engine) return;
      const p = LearnScanner.pos(t.cand);
      const s = engine.learnProject(p.x, p.y, p.z);
      if (!s.visible) {
        el.style.opacity = '0';
        return;
      }
      const W = window.innerWidth;
      const box = el.getBoundingClientRect();
      let x = Math.max(box.width / 2 + T.edge, Math.min(W - box.width / 2 - T.edge, s.x));
      let y = Math.max(box.height + 70, Math.min(window.innerHeight - 160, s.y));
      // Never on top of (or stacked under) an action prompt: the prompt is what you press, the label is
      // what it is. Sit beside the prompt, top edges aligned; under it only if neither side fits.
      for (const id of PROMPT_IDS) {
        const vp = document.getElementById(id);
        if (!vp || vp.style.visibility === 'hidden') continue;
        const r = vp.getBoundingClientRect();
        const gap = 14;
        const hits = (cx: number, cy: number) => cy > r.top - gap && cy - box.height < r.bottom + gap && Math.abs(cx - (r.left + r.width / 2)) < (r.width + box.width) / 2 + gap;
        if (r.height <= 0 || !hits(x, y)) continue;
        const right = r.right + gap + box.width / 2;
        const left = r.left - gap - box.width / 2;
        const top = Math.max(box.height + 70, r.top + box.height);
        if (right + box.width / 2 < W - 10 && (s.x >= r.left + r.width / 2 || left - box.width / 2 < 10)) [x, y] = [right, top];
        else if (left - box.width / 2 > 10) [x, y] = [left, top];
        else y = r.bottom + gap + box.height;
      }
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.opacity = '1';
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  // ---------------------------------------------------------------- say it (optional)
  const recRef = useRef<Recording | null>(null);
  const beginSay = async () => {
    const c = cardRef.current;
    if (!c || recRef.current) return;
    // Only words already shown can be spoken for points (they are: the card is showing it).
    if (!canSpeakTest(c.phrase.hz, isTaught)) return;
    try {
      wordCard.update({ foot: 'Listening…' });
      recRef.current = await startRecording();
    } catch {
      recRef.current = null;
      wordCard.update({ foot: 'Microphone unavailable. Saying it is optional.' });
    }
  };
  const endSay = async () => {
    const r = recRef.current;
    const c = cardRef.current;
    if (!r || !c) return;
    recRef.current = null;
    const blob = await r.stop();
    if (!blob) {
      // Speaking is optional: no sound just means no bonus, never a telling-off.
      wordCard.update({ foot: 'No sound came through. Saying it is optional.' });
      return;
    }
    wordCard.update({ foot: 'Checking…' });
    const res: SpeakResult = await gradeSpeech(blob, c.phrase.hz, c.phrase.py, c.phrase.en);
    wordCard.update({ foot: res.note ? `Nice · ${res.note}` : res.passed ? `Nice · ${res.toneScore}%` : `${res.toneScore}% · ${res.tip || 'Try once more.'}` });
    if (res.passed) {
      const firstEver = c.phraseIds.map((id) => phrasebook.word(id)?.said === 0).some(Boolean);
      c.phraseIds.forEach((id) => phrasebook.markSaid(id));
      goals.bump('say');
      progression.correct(5, res.toneScore);
      if (firstEver) progression.reward(5, 'SAID IT');
    }
  };

  // ---------------------------------------------------------------- the word card
  const openCard = useCallback(
    (t: ScanTarget | { subject: InspectSubject; cand?: Candidate }) => {
      const s = t.subject;
      const cand = t.cand;
      const pl = tel();
      const fixed = { x: pl.x, y: 1.9, z: pl.z };
      setReview(null);
      // Opening the card is what teaches: these words are now "taught" (shown, read, chosen).
      const fresh = subjectIds(s).filter((id) => phrasebook.markSeen(id)?.isNew);
      if (fresh.length) progression.reward(2 * fresh.length, fresh.length > 1 ? `${fresh.length} NEW WORDS` : 'NEW WORD');
      goals.bump('card');
      const item = itemFor(s);
      const actions: CardAction[] = [
        {
          code: 'KeyK',
          key: 'K',
          label: 'Later',
          keep: true,
          run: () => {
            s.phraseIds.forEach((id) => phrasebook.queue(id));
            wordCard.update({ foot: 'Saved: it will come back for review (J)' });
          },
        },
      ];
      if (canSpeakTest(s.phrase.hz, isTaught)) actions.unshift({ code: 'KeyT', key: 'T', label: 'Say it', keep: true, run: () => void beginSay() });
      if (item.more) actions.push({ code: 'KeyM', key: 'M', label: 'More', keep: true, run: () => wordCard.expand(!wordCard.current()?.expanded) });
      cardIdRef.current = wordCard.show(
        {
          get: () => {
            if (cand) {
              const p = LearnScanner.pos(cand);
              return { x: p.x, y: p.y, z: p.z };
            }
            return fixed;
          },
        },
        item,
        { actions, maxDist: 14 },
      );
      setCard(s);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tel],
  );

  const closeCard = () => {
    if (cardIdRef.current) wordCard.hide(cardIdRef.current);
    cardIdRef.current = null;
    setCard(null);
  };

  // ---------------------------------------------------------------- review (J)
  /** Listening questions only when audio is on (the player presses Space or L to hear them). */
  const kindsFor = (): QKind[] => (learnSettings.get().audio === 'off' ? ['recognise', 'recall'] : ['recognise', 'recall', 'listen']);
  const startReview = useCallback(() => {
    const due = phrasebook.due();
    const pool = due.length ? due : [];
    if (!pool.length) {
      gameEvents.emit({ type: 'notify', title: 'Nothing to review yet', body: 'Press Q on things around you to learn them. Words come back here when they are due.', hanzi: '词' });
      return;
    }
    const kinds = kindsFor();
    const e = pool[0];
    const q = reviewQuestion(e.id, kinds[(phrasebook.word(e.id)?.box ?? 0) % kinds.length]);
    if (!q) {
      gameEvents.emit({ type: 'notify', title: 'Learn a few more words first', body: 'Reviews mix words you have seen. Explore a little, then come back.', hanzi: '词' });
      return;
    }
    closeCard();
    setReview({ q, picked: null, left: Math.min(pool.length, 6), done: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answerReview = (i: number) => {
    const r = reviewRef.current;
    if (!r || r.picked !== null) return;
    const ok = i === r.q.correct;
    const res = phrasebook.review(r.q.id, ok);
    goals.bump('review');
    if (ok) {
      progression.reward(3, 'REVIEW');
      progression.addXp(3);
      engine?.playSuccessChime();
      if (res && res.after === 'mastered' && res.before !== 'mastered') {
        progression.reward(20, 'MASTERED');
        gameEvents.emit({ type: 'banner', text: '掌握', sub: `zhǎng wò · mastered: ${r.q.entry.hz} ${r.q.entry.py}`, tone: 'success' });
      }
    }
    setReview({ ...r, picked: i });
    setTimeout(() => {
      const cur = reviewRef.current;
      if (!cur || cur.q !== r.q) return;
      const left = cur.left - 1;
      const next = phrasebook.due().find((e) => e.id !== r.q.id);
      if (left <= 0 || !next) {
        setReview(null);
        gameEvents.emit({ type: 'notify', title: 'Review done', body: `${phrasebook.count()} words in your phrasebook · ${phrasebook.dueCount()} due later`, hanzi: '好' });
        return;
      }
      const kinds = kindsFor();
      const q = reviewQuestion(next.id, kinds[(phrasebook.word(next.id)?.box ?? 0) % kinds.length]);
      if (!q) {
        setReview(null);
        return;
      }
      setReview({ q, picked: null, left, done: cur.done + 1 });
    }, ok ? 900 : 2200);
  };

  useEffect(() => {
    learnBus.startReview = () => startReview();
  }, [startReview]);

  // ---------------------------------------------------------------- keys
  // Registered once; the handlers read the latest state through a ref (see GtaTopLeftMenu). An open
  // word card takes Space, Esc, Q and its action keys first (src/ui/LearnUiRoot, capture phase).
  const keysRef = useRef<{ down: (e: KeyboardEvent) => void; up: (e: KeyboardEvent) => void } | null>(null);
  {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey) return;
      const ls = lessonRef.current;
      if (ls) {
        if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          continueLesson();
        } else if (e.code === 'KeyL' || e.code === 'Space') {
          e.preventDefault();
          say(ls.words.map((w) => w.hz).join('，'));
        }
        return;
      }
      if (blockedRef.current) return;
      const c = cardRef.current;
      const r = reviewRef.current;
      if (r) {
        if (e.code === 'Escape' || e.code === 'KeyJ') setReview(null);
        else if (/^Digit[1-4]$/.test(e.code)) answerReview(Number(e.code.slice(5)) - 1);
        else if (e.code === 'KeyL' || (e.code === 'Space' && r.q.kind === 'listen')) {
          e.preventDefault();
          say(r.q.entry.hz, r.q.entry.py);
        }
        return;
      }
      if (e.code === 'KeyQ' && !e.repeat) {
        // Tap Q: open the card for what you are looking at. Hold Q: "look" (labels while held).
        if (c) closeCard();
        else lookRef.current = { held: true, at: performance.now() };
        return;
      }
      if (e.code === 'KeyJ' && !e.repeat && !journalRef.current) {
        closeCard();
        setJournal(true);
        return;
      }
      if (c && e.code === 'KeyL') say(c.phrase.hz, c.phrase.py);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyT') void endSay();
      if (e.code === 'KeyQ' && lookRef.current.held) {
        const tap = performance.now() - lookRef.current.at < 260;
        lookRef.current = { held: false, at: 0 };
        const t = targetRef.current ?? rawRef.current;
        if (tap && t && !blockedRef.current && !cardRef.current) openCard(t);
      }
    };
    keysRef.current = { down, up };
  }
  useLayoutEffect(() => {
    const down = (e: KeyboardEvent) => keysRef.current?.down(e);
    const up = (e: KeyboardEvent) => keysRef.current?.up(e);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const continueLesson = () => {
    const ls = lessonRef.current;
    if (!ls) return;
    learnBus.close();
    if (ls.then) setTimeout(ls.then, 250);
  };

  // Dev hooks for headless checks and screenshots.
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__learn = {
      target: () => {
        const t = targetRef.current;
        return t ? { key: t.cand.key, kind: t.cand.kind, near: t.isNear, d: +t.d.toFixed(1), hz: t.subject.phrase.hz, py: t.subject.phrase.py, en: t.subject.phrase.en } : null;
      },
      inspect: () => {
        const t = targetRef.current;
        if (!t) return 'no target';
        openCard(t);
        return t.subject.phrase.hz;
      },
      card: () => (cardRef.current && wordCard.current() ? { hz: cardRef.current.phrase.hz, kind: cardRef.current.kind, ids: subjectIds(cardRef.current) } : null),
      close: () => closeCard(),
      /** A test card on person i (placement checks: above the head, never on a face). */
      cardOn: (i: number) => wordCard.show({ person: i }, { hz: '老师', py: 'lǎoshī', en: 'teacher' }, { maxDist: 1000 }),
      /** Hold-to-look (as if Q were held): look(true) / look(false). */
      look: (on = true) => {
        lookRef.current = on ? { held: true, at: performance.now() - 1000 } : { held: false, at: 0 };
        return on;
      },
      review: () => startReview(),
      journal: (on = true) => {
        setJournal(on);
        return on;
      },
      journalOpen: () => journalRef.current,
      reviewState: () => (reviewRef.current ? { id: reviewRef.current.q.id, kind: reviewRef.current.q.kind, correct: reviewRef.current.q.correct } : null),
      answer: (i: number) => answerReview(i),
      lesson: () => (lessonRef.current ? lessonRef.current.words.map((w) => w.hz) : null),
      cont: () => continueLesson(),
      count: () => phrasebook.count(),
      size: () => staticIndexSize(),
      only: (k: string | null) => {
        if (scannerRef.current) scannerRef.current.only = k as never;
        return k;
      },
      /** Nearest static learnable of a kind (within 400 m). */
      nearest: (kind: string, skip = 0) => {
        const t = tel();
        const out: Candidate[] = [];
        staticNear(t.x, t.z, 400, out);
        const list = out.filter((c) => c.kind === kind && c.make()).sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z));
        const c = list[skip];
        return c ? { key: c.key, x: c.x, z: c.z, nx: c.nx ?? 0, nz: c.nz ?? 1, hz: c.make()!.phrase.hz } : null;
      },
      /** Stand at (px, pz) looking at (lx, lz). */
      place: (px: number, pz: number, lx: number, lz: number) => {
        const e = engine as unknown as { playerPos: { set: (x: number, y: number, z: number) => void }; floorY: (x: number, z: number) => number; playerYaw: number; camYawOffset: number; cameraInitialized: boolean } | null;
        if (!e) return 'no engine';
        e.playerPos.set(px, e.floorY(px, pz), pz);
        e.playerYaw = Math.atan2(lx - px, lz - pz);
        e.camYawOffset = 0;
        e.cameraInitialized = false;
        return 'ok';
      },
      /** Stand `back` metres from (x, z) facing it (screenshots, headless checks). */
      goto: (x: number, z: number, back = 4, side = 0) => {
        const e = engine as unknown as { playerPos: { set: (x: number, y: number, z: number) => void }; floorY: (x: number, z: number) => number; playerYaw: number; camYawOffset: number; cameraInitialized: boolean; activeVehicle: unknown; exitVehicle: () => void } | null;
        if (!e) return 'no engine';
        if (e.activeVehicle) e.exitVehicle();
        const ang = Math.atan2(side, back);
        const px = x + Math.sin(ang) * Math.hypot(back, side);
        const pz = z + Math.cos(ang) * Math.hypot(back, side);
        e.playerPos.set(px, e.floorY(px, pz), pz);
        e.playerYaw = Math.atan2(x - px, z - pz);
        e.camYawOffset = 0;
        e.cameraInitialized = false;
        return 'ok';
      },
    };
  });

  const hideTag = blocked || !target || !!card || !!review;
  const s = target?.subject;
  const near = !!target?.isNear;
  const driving = tel().isDriving;
  // Recall first: for a word you already know, the label gives the meaning, so you think of the
  // Chinese yourself before opening the card.
  const known = Boolean(s && s.phraseIds.length && s.phraseIds.every((id) => phrasebook.word(id)));

  return (
    <>
      <style>{CSS}</style>
      {/* Look label: what kind of thing this is. The Mandarin is on the card (Q), not here. */}
      {!hideTag && s && (
        <div
          ref={tagRef}
          key={`${target!.cand.key}-${near ? 'n' : 'f'}`}
          id="learn-tag"
          data-kind={s.kind}
          data-hanzi={s.phrase.hz}
          data-known={known ? '1' : '0'}
          className="fixed z-30 ll-tag select-none zb-ui"
          style={{ left: -999, top: -999, transform: 'translate(-50%, -100%)', pointerEvents: 'none', opacity: 0 }}
        >
          {/* a small frosted plate: the label sits on busy signage and must never mix with its letters */}
          <div className="flex items-center gap-2" style={{ whiteSpace: 'nowrap', background: T.ink, WebkitBackdropFilter: 'blur(12px)', backdropFilter: 'blur(12px)', borderRadius: 999, padding: '5px 8px 5px 6px', boxShadow: T.cardShadow }}>
            <span className="zb-glyph" style={known ? { borderColor: T.g2 } : undefined}>
              <i style={known ? { background: T.g2 } : undefined} />
            </span>
            <span style={{ font: `600 ${near ? 14 : 12}px ${T.ui}`, color: near ? T.w : T.g1 }}>{known && near ? s.phrase.en : kindLabel(s)}</span>
            {near && !driving && <span className="zb-key">Q</span>}
          </div>
        </div>
      )}

      {journal && !blocked && (
        <Journal
          at={{ x: tel().x, z: tel().z }}
          onClose={() => setJournal(false)}
          onReview={() => {
            setJournal(false);
            startReview();
          }}
        />
      )}

      {review && !blocked && <ReviewCard r={review} onPick={answerReview} onClose={() => setReview(null)} />}

      {lesson && <LessonCard lesson={lesson} onContinue={continueLesson} />}
    </>
  );
};

// ---------------------------------------------------------------- review

const ReviewCard: React.FC<{ r: { q: ReviewQ; picked: number | null; left: number; done: number }; onPick: (i: number) => void; onClose: () => void }> = ({ r, onPick, onClose }) => {
  const { q, picked } = r;
  const e = q.entry;
  const prompt =
    q.kind === 'recognise' ? (
      <>
        <div className="zb-hz" style={{ fontSize: 40, fontWeight: 700 }}>{e.hz}</div>
        <div style={{ font: `500 13px ${T.ui}`, color: T.g2, marginTop: 4 }}>What does it mean?</div>
      </>
    ) : q.kind === 'recall' ? (
      <>
        <div style={{ font: `600 20px ${T.ui}` }}>{e.en}</div>
        <div style={{ font: `500 13px ${T.ui}`, color: T.g2, marginTop: 4 }}>Which is it in Mandarin?</div>
      </>
    ) : (
      <>
        <button onClick={() => say(e.hz, e.py)} className="flex items-center justify-center gap-2 mx-auto cursor-pointer" style={{ font: `600 15px ${T.ui}` }}>
          <span className="zb-key">Space</span> Hear it
        </button>
        <div style={{ font: `500 13px ${T.ui}`, color: T.g2, marginTop: 6 }}>What did you hear?</div>
      </>
    );
  return (
    <div id="review-card" className="fixed z-40 ll-card zb-ui zb-card" style={{ left: '50%', top: '18%', marginLeft: -180, width: 360, padding: '16px 18px' }} role="dialog" aria-label="Review">
      <div className="flex items-center justify-between" style={{ font: `500 12px ${T.ui}`, color: T.g2 }}>
        <span>
          Review · {r.done + 1} of {r.done + r.left}
        </span>
        <button onClick={onClose} className="flex items-center gap-1.5 hover:text-white cursor-pointer">
          <span className="zb-key zb-key-dim">J</span> stop
        </button>
      </div>
      <div className="mt-3">{prompt}</div>
      <div className="grid grid-cols-1 gap-1.5 mt-4">
        {q.options.map((o, i) => {
          const right = picked !== null && i === q.correct;
          const wrong = picked === i && i !== q.correct;
          return (
            <button
              key={o.id}
              onClick={() => onPick(i)}
              className="flex items-center gap-3 text-left px-3 py-2 cursor-pointer"
              style={{ borderRadius: 8, background: right ? 'rgba(242,179,61,0.22)' : wrong ? 'rgba(255,255,255,0.04)' : T.g3, opacity: wrong ? 0.55 : 1 }}
            >
              <span className="zb-key">{i + 1}</span>
              {q.kind === 'recall' ? (
                <span className="flex items-baseline gap-2">
                  <span className="zb-hz" style={{ fontSize: 18 }}>{o.hz}</span>
                  {picked !== null && <span style={{ font: `500 12px ${T.ui}`, color: T.acc }}>{o.py}</span>}
                </span>
              ) : (
                <span style={{ font: `500 14px ${T.ui}`, color: T.g1 }}>{o.en}</span>
              )}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="mt-3 ll-fade" style={{ font: `500 13px ${T.ui}`, color: T.g1 }}>
          <span className="zb-hz" style={{ color: T.w }}>{e.hz}</span> <span style={{ color: T.acc }}>{e.py}</span> · {e.en}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- lesson (quiz gate)

const LessonCard: React.FC<{ lesson: Lesson; onContinue: () => void }> = ({ lesson, onContinue }) => (
  <div
    id="lesson-card"
    data-hanzi={lesson.words.map((w) => w.hz).join(',')}
    className="fixed z-50 ll-fade zb-ui zb-card"
    style={{ left: '50%', top: '16%', marginLeft: -180, width: 360, padding: '16px 18px' }}
    role="dialog"
    aria-label="New words"
  >
    <div style={{ font: `600 12px ${T.ui}`, color: T.acc }}>
      {lesson.words.length > 1 ? 'Two words first' : 'One word first'} · {lesson.title}
    </div>
    <div style={{ font: `500 13px ${T.ui}`, color: T.g1, marginTop: 4 }}>{lesson.why}</div>
    <div className="mt-3 flex flex-col gap-3">
      {lesson.words.slice(0, 3).map((w) => (
        <button key={w.hz} onClick={() => say(w.hz, w.py)} className="flex items-baseline justify-center gap-3 cursor-pointer" title="Hear it">
          <span className="zb-hz" style={{ fontSize: 34, fontWeight: 700 }}>{w.hz}</span>
          <span className="text-left">
            <span className="block" style={{ font: `600 15px ${T.ui}`, color: T.acc }}>{w.py}</span>
            <span className="block" style={{ font: `500 14px ${T.ui}`, color: T.g1 }}>{w.en}</span>
          </span>
        </button>
      ))}
    </div>
    <div className="mt-4 flex items-center justify-center gap-5" style={{ font: `500 12px ${T.ui}`, color: T.g2 }}>
      {learnSettings.get().audio !== 'off' && (
        <span className="flex items-center gap-1.5">
          <span className="zb-key zb-key-dim">L</span> Hear it
        </span>
      )}
      <button onClick={onContinue} className="flex items-center gap-1.5 cursor-pointer hover:text-white">
        <span className="zb-key">Enter</span> {lesson.then ? 'Got it, continue' : 'Got it'}
      </button>
    </div>
  </div>
);
