import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { GameEngine, HudTelemetry } from '../../game/GameEngine';
import { gameEvents } from '../../game/gameEvents';
import { progression } from '../../game/progression';
import { playMandarinPronunciation } from '../../services/geminiClient';
import { CHARS } from '../../learn/chars';
import { LEX, type LexEntry } from '../../learn/lexicon';
import { hanOf, syllables, TONE_COLOR, TONE_NAME, TONE_SHAPE } from '../../learn/pinyin';
import { masteryOf, MASTERY_COLOR, phrasebook, reviewQuestion, type QKind, type ReviewQ } from '../../learn/phrasebook';
import { learnBus, type Lesson } from '../../learn/bus';
import { LearnScanner, type ScanTarget } from '../../learn/scanner';
import { buildStaticIndex, staticIndexSize, staticNear, type Candidate } from '../../learn/worldIndex';
import { subjectIds, type InspectSubject } from '../../learn/registry';
import { startRecording, type Recording } from '../../learn/recorder';
import { gradeSpeech, type SpeakResult } from '../../learn/speak';
import { canSpeakTest } from '../../learn/gate';
import { isTaught } from '../../learn/taught';
import { Keycap, ToneOverlay } from '../HeadCard';
import { ToneHanzi, TonePinyin, ToneMark } from './ToneText';
import { lessons } from '../../lessons/runner';
import { lessonStore } from '../../lessons/store';

/*
 * The learning layer: everything you can learn from the world, on your terms.
 *  - Approach label: walk up to something and a small tag names it in Mandarin (no input, no pause).
 *  - Inspect card (Q): what it is, how it is said, its characters, an example, related words.
 *  - Say it (hold T): optional, rewarded. Quiz me later (K). Listen (L).
 *  - Review (J): only words you have been shown. Lessons: the quiz gate's "learn this first" card.
 */

const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const BG = 'rgba(0,0,0,0.72)';
const SCAN_MS = 250;
/** Action prompts the approach tag must never cover or stack under. */
const PROMPT_IDS = ['vehicle-prompt', 'context-bubble', 'hud-head-prompt'];
const DWELL_MS = 800;

const CSS = `
@keyframes ll-in { from { opacity: 0; transform: translate(-50%, calc(-100% + 4px)) } to { opacity: 1; transform: translate(-50%, -100%) } }
@keyframes ll-card { from { opacity: 0; transform: translateX(10px) } to { opacity: 1; transform: none } }
@keyframes ll-fade { from { opacity: 0 } to { opacity: 1 } }
.ll-tag { animation: ll-in 160ms cubic-bezier(0.2,0.8,0.2,1) both }
.ll-card { animation: ll-card 180ms cubic-bezier(0.2,0.8,0.2,1) both }
.ll-fade { animation: ll-fade 200ms ease-out both }
.ll-scroll::-webkit-scrollbar { width: 4px } .ll-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.18); border-radius: 2px }
@media (prefers-reduced-motion: reduce) { .ll-tag, .ll-card, .ll-fade { animation: none !important } }
`;

const say = (hz: string, py?: string) => {
  playMandarinPronunciation(hz, py).catch(() => undefined);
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
  const [labelSeen, setLabelSeen] = useState<{ key: string; fresh: string[] } | null>(null);
  const [card, setCard] = useState<InspectSubject | null>(null);
  const [review, setReview] = useState<{ q: ReviewQ; picked: number | null; left: number; done: number } | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(learnBus.current());
  const [nudge, setNudge] = useState(0);
  const [, force] = useState(0);
  const tagRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef<ScanTarget | null>(null);
  const dwellRef = useRef<{ key: string; since: number; taught: boolean }>({ key: '', since: 0, taught: false });
  const cardOrigin = useRef<{ x: number; z: number } | null>(null);
  const scannerRef = useRef<LearnScanner | null>(null);
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const cardRef = useRef(card);
  cardRef.current = card;
  const reviewRef = useRef(review);
  reviewRef.current = review;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  const nudgeAt = useRef(0);
  // Labels are opt-in and in context: when you stop and look, while you hold Q ("look"), or when the
  // thing is part of your current lesson task. Never while driving (the scanner returns nothing).
  const lookRef = useRef({ held: false, at: 0 });
  const rawRef = useRef<ScanTarget | null>(null);
  const moveRef = useRef({ x: 0, z: 0, at: 0 });

  useEffect(() => phrasebook.subscribe(() => force((n) => n + 1)) as unknown as () => void, []);
  useEffect(() => learnBus.on(setLesson) as unknown as () => void, []);
  useEffect(() => {
    learnBus.panelOpen = Boolean(card || review || lesson);
  }, [card, review, lesson]);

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
      // Dwell next to it: the phrase counts as shown (taught), new words pay a little.
      const now = performance.now();
      const d = dwellRef.current;
      if (!next || !next.isNear) {
        if (d.key && next?.cand.key !== d.key) dwellRef.current = { key: '', since: 0, taught: false };
      } else if (d.key !== next.cand.key) {
        dwellRef.current = { key: next.cand.key, since: now, taught: false };
      } else if (!d.taught && now - d.since > DWELL_MS) {
        d.taught = true;
        const fresh = next.subject.phraseIds.filter((id) => phrasebook.markSeen(id)?.isNew);
        setLabelSeen({ key: next.cand.key, fresh });
        if (fresh.length) {
          progression.reward(2 * fresh.length, 'NEW WORD');
          progression.addXp(2 * fresh.length);
          if (phrasebook.settings.autoplay) say(next.subject.phrase.hz, next.subject.phrase.py);
        }
      }
      // Walked away from an open card: close it.
      const o = cardOrigin.current;
      if (o && cardRef.current) {
        const p = t.isDriving ? { x: t.x, z: t.z } : { x: t.x, z: t.z };
        if (Math.hypot(p.x - o.x, p.z - o.z) > 14) closeCard();
      }
      if (cardRef.current && blockedRef.current) closeCard();
      // Gentle review nudge: at most every 4 minutes, only on foot and with 3+ words due.
      if (!blockedRef.current && !t.isDriving && !cardRef.current && !reviewRef.current && now - nudgeAt.current > 600000 && phrasebook.dueCount() >= 3) {
        nudgeAt.current = now;
        setNudge(now);
      }
    }, SCAN_MS);
    return () => {
      alive = false;
      clearInterval(boot);
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  useEffect(() => {
    if (!nudge) return;
    const t = setTimeout(() => setNudge(0), 9000);
    return () => clearTimeout(t);
  }, [nudge]);

  // Pin the tag above the thing every frame (cheap: one projection).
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
      let x = Math.max(box.width / 2 + 10, Math.min(W - box.width / 2 - 10, s.x));
      let y = Math.max(box.height + 70, Math.min(window.innerHeight - 140, s.y));
      // Never on top of (or stacked under) an action prompt: the prompt is what you press, the tag is
      // what it is called. Sit beside the prompt, top edges aligned; under it only if neither side fits.
      for (const id of PROMPT_IDS) {
        const vp = document.getElementById(id);
        if (!vp) continue;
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

  const openCard = useCallback((s: InspectSubject) => {
    const t = tel();
    cardOrigin.current = { x: t.x, z: t.z };
    setReview(null);
    setCard(s);
    const fresh = subjectIds(s).filter((id) => phrasebook.markSeen(id)?.isNew);
    if (fresh.length) progression.reward(2 * fresh.length, fresh.length > 1 ? `${fresh.length} NEW WORDS` : 'NEW WORD');
    say(s.phrase.hz, s.phrase.py);
  }, [tel]);

  const closeCard = () => {
    cardOrigin.current = null;
    setCard(null);
  };

  const startReview = useCallback(() => {
    const due = phrasebook.due();
    const pool = due.length ? due : [];
    if (!pool.length) {
      gameEvents.emit({ type: 'notify', title: 'Nothing to review yet', body: 'Walk up to things and press Q to learn them. Words come back here when they are due.', hanzi: '词' });
      return;
    }
    const kinds: QKind[] = ['recognise', 'recall', 'listen'];
    const e = pool[0];
    const q = reviewQuestion(e.id, kinds[(phrasebook.word(e.id)?.box ?? 0) % 3]);
    if (!q) {
      gameEvents.emit({ type: 'notify', title: 'Learn a few more words first', body: 'Reviews mix words you have seen. Explore a little, then come back.', hanzi: '词' });
      return;
    }
    setCard(null);
    setNudge(0);
    setReview({ q, picked: null, left: Math.min(pool.length, 6), done: 0 });
    if (q.kind !== 'recall') say(q.entry.hz, q.entry.py);
  }, []);

  const answerReview = (i: number) => {
    const r = reviewRef.current;
    if (!r || r.picked !== null) return;
    const ok = i === r.q.correct;
    const res = phrasebook.review(r.q.id, ok);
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
    say(r.q.entry.hz, r.q.entry.py);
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
      const kinds: QKind[] = ['recognise', 'recall', 'listen'];
      const q = reviewQuestion(next.id, kinds[(phrasebook.word(next.id)?.box ?? 0) % 3]);
      if (!q) {
        setReview(null);
        return;
      }
      setReview({ q, picked: null, left, done: cur.done + 1 });
      if (q.kind !== 'recall') say(q.entry.hz, q.entry.py);
    }, ok ? 900 : 2200);
  };

  useEffect(() => {
    learnBus.startReview = () => startReview();
  }, [startReview]);

  // ---------------------------------------------------------------- say it (optional)
  const [rec, setRec] = useState<{ phase: 'rec' | 'grading' | 'done' | 'err'; res?: SpeakResult; msg?: string; hz: string } | null>(null);
  const recRef = useRef<Recording | null>(null);
  useEffect(() => setRec(null), [card?.key]);
  const beginSay = async () => {
    const c = cardRef.current;
    if (!c || recRef.current) return;
    // Only words already shown can be spoken for points (they are: the card just showed it).
    if (!canSpeakTest(c.phrase.hz, isTaught)) return;
    try {
      setRec({ phase: 'rec', hz: c.phrase.hz });
      recRef.current = await startRecording();
    } catch {
      recRef.current = null;
      setRec({ phase: 'err', msg: 'Microphone unavailable. Allow the mic to try saying it; everything else works without it.', hz: c.phrase.hz });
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
      setRec({ phase: 'err', msg: 'No sound came through. Saying it is optional (bonus points only).', hz: c.phrase.hz });
      return;
    }
    setRec({ phase: 'grading', hz: c.phrase.hz });
    const res = await gradeSpeech(blob, c.phrase.hz, c.phrase.py, c.phrase.en);
    setRec({ phase: 'done', res, hz: c.phrase.hz });
    if (res.passed) {
      const firstEver = c.phraseIds.map((id) => phrasebook.word(id)?.said === 0).some(Boolean);
      c.phraseIds.forEach((id) => phrasebook.markSaid(id));
      progression.correct(5, res.toneScore);
      if (firstEver) progression.reward(5, 'SAID IT');
    }
  };

  // ---------------------------------------------------------------- keys
  // Registered once; the handlers read the latest state through a ref (see GtaTopLeftMenu).
  const keysRef = useRef<{ down: (e: KeyboardEvent) => void; up: (e: KeyboardEvent) => void } | null>(null);
  {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey) return;
      const ls = lessonRef.current;
      if (ls) {
        if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          continueLesson();
        } else if (e.code === 'KeyL') say(ls.words[0].hz, ls.words[0].py);
        return;
      }
      if (blockedRef.current) return;
      const c = cardRef.current;
      const r = reviewRef.current;
      if (r) {
        if (e.code === 'Escape' || e.code === 'KeyJ') setReview(null);
        else if (/^Digit[1-4]$/.test(e.code)) answerReview(Number(e.code.slice(5)) - 1);
        else if (e.code === 'KeyL') say(r.q.entry.hz, r.q.entry.py);
        return;
      }
      if (e.code === 'KeyQ' && !e.repeat) {
        // Tap Q: open the card for what you are looking at. Hold Q: "look" (labels while held).
        if (c) closeCard();
        else lookRef.current = { held: true, at: performance.now() };
        return;
      }
      if (e.code === 'KeyJ' && !e.repeat) {
        startReview();
        return;
      }
      if (!c) return;
      if (e.code === 'Escape') closeCard();
      else if (e.code === 'KeyL') say(c.phrase.hz, c.phrase.py);
      else if (e.code === 'KeyK' && !e.repeat) {
        c.phraseIds.forEach((id) => phrasebook.queue(id));
        gameEvents.emit({ type: 'notify', title: `Saved for review · ${c.phrase.hz}`, body: 'It will come back in a couple of minutes. Press J to review.', hanzi: c.phrase.hz.slice(0, 2) });
      } else if (e.code === 'KeyT' && !e.repeat) beginSay();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyT') endSay();
      if (e.code === 'KeyQ' && lookRef.current.held) {
        const tap = performance.now() - lookRef.current.at < 260;
        lookRef.current = { held: false, at: 0 };
        const t = targetRef.current ?? rawRef.current;
        if (tap && t && !blockedRef.current && !cardRef.current) openCard(t.subject);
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

  // Lesson: the words are taught the moment they are shown.
  useEffect(() => {
    if (!lesson) return;
    say(lesson.words[0]?.hz ?? '', lesson.words[0]?.py);
  }, [lesson]);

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
        openCard(t.subject);
        return t.subject.phrase.hz;
      },
      card: () => (cardRef.current ? { hz: cardRef.current.phrase.hz, kind: cardRef.current.kind } : null),
      close: () => closeCard(),
      /** Hold-to-look (as if Q were held): look(true) / look(false). */
      look: (on = true) => {
        lookRef.current = on ? { held: true, at: performance.now() - 1000 } : { held: false, at: 0 };
        return on;
      },
      review: () => startReview(),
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

  // Recall first: for a word you were already taught, the tag shows the meaning and asks you to
  // think of the Chinese for a moment before revealing it (a retrieval, not just another look).
  const [revealKey, setRevealKey] = useState<string | null>(null);
  const tKey = target ? `${target.cand.key}-${target.isNear ? 'n' : 'f'}` : null;
  useEffect(() => {
    if (!tKey) return;
    const t = setTimeout(() => setRevealKey(tKey), 1500);
    return () => clearTimeout(t);
  }, [tKey]);
  const hideTag = blocked || !target || !!card || !!review;
  const s = target?.subject;
  const near = !!target?.isNear;
  const fresh = labelSeen && labelSeen.key === target?.cand.key ? labelSeen.fresh : [];
  const driving = tel().isDriving;
  const recall = Boolean(s && near && !driving && s.phraseIds.length && s.phraseIds.every((id) => phrasebook.word(id)) && revealKey !== tKey);

  return (
    <>
      <style>{CSS}</style>
      {/* Approach tag: names the thing; never takes input except the optional listen button. */}
      {!hideTag && s && (
        <div
          ref={tagRef}
          key={`${target!.cand.key}-${near ? 'n' : 'f'}`}
          id="learn-tag"
          data-kind={s.kind}
          data-hanzi={s.phrase.hz}
          className="fixed z-30 ll-tag select-none"
          style={{ left: -999, top: -999, transform: 'translate(-50%, -100%)', fontFamily: SANS, pointerEvents: 'none', opacity: 0 }}
        >
          {near ? (
            <div style={{ background: BG, borderRadius: 8, padding: driving ? '6px 10px' : '8px 12px 7px', minWidth: 120, maxWidth: 280 }}>
              <div className="text-[10.5px] leading-tight text-white/55 truncate">{leadFor(s)}</div>
              {recall ? (
                <div data-recall="1" className="mt-0.5">
                  <div className="text-[13px] text-white/90">{s.phrase.en}</div>
                  <div className="text-[11px] leading-tight mt-0.5" style={{ color: '#7fd1a8' }}>You know this one. Say it in your head…</div>
                </div>
              ) : (
              <>
              <div className="flex items-center gap-2 mt-0.5">
                <ToneHanzi hz={s.phrase.hz} py={s.phrase.py} className="font-semibold" style={{ fontSize: driving ? 19 : 23, lineHeight: 1.15 }} />
                <button
                  onClick={() => say(s.phrase.hz, s.phrase.py)}
                  className="text-white/50 hover:text-white cursor-pointer"
                  style={{ pointerEvents: 'auto' }}
                  aria-label={`Listen: ${s.phrase.hz}`}
                  title="Listen"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <TonePinyin py={s.phrase.py} className="block text-[12px] leading-tight" />
              <div className="text-[11.5px] leading-tight text-white/80 mt-0.5 truncate">{s.phrase.en}</div>
              </>
              )}
              {!driving && (
                <div className="flex items-center justify-between gap-3 mt-1.5 text-[10.5px] text-white/45">
                  <span style={{ color: fresh.length ? '#ffd23f' : undefined }}>{fresh.length ? `New word · +$${2 * fresh.length}` : s.kicker.split(' · ')[0]}</span>
                  <span className="flex items-center gap-1">
                    <Keycap>Q</Keycap> more
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5" style={{ background: 'rgba(0,0,0,0.5)', borderRadius: 6, padding: '3px 7px 3px 6px' }}>
              <span style={{ width: 6, height: 6, transform: 'rotate(45deg)', background: phrasebook.word(s.phraseIds[0]) ? 'rgba(255,255,255,0.55)' : '#ffd23f', display: 'inline-block' }} />
              <span className="text-[11px] text-white/80">{s.kicker.split(' · ')[0]}</span>
              {!driving && <Keycap>Q</Keycap>}
            </div>
          )}
        </div>
      )}

      {card && !blocked && (
        <InspectCard
          s={card}
          rec={rec}
          onClose={closeCard}
          onSayDown={beginSay}
          onSayUp={endSay}
          onLater={() => {
            card.phraseIds.forEach((id) => phrasebook.queue(id));
            gameEvents.emit({ type: 'notify', title: `Saved for review · ${card.phrase.hz}`, body: 'It will come back in a couple of minutes. Press J to review.', hanzi: card.phrase.hz.slice(0, 2) });
          }}
        />
      )}

      {review && !blocked && <ReviewCard r={review} onPick={answerReview} onClose={() => setReview(null)} />}

      {lesson && <LessonCard lesson={lesson} onContinue={continueLesson} />}

      {nudge > 0 && !blocked && !card && !review && (
        <button
          onClick={startReview}
          className="fixed z-30 ll-fade flex items-center gap-2 cursor-pointer"
          style={{ left: 18, bottom: 250, background: BG, borderRadius: 8, padding: '6px 10px', fontFamily: SANS }}
        >
          <span className="text-[11.5px] text-white/85">{phrasebook.dueCount()} words to review</span>
          <Keycap>J</Keycap>
        </button>
      )}
    </>
  );
};

// ---------------------------------------------------------------- inspect card

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="mt-3 pt-2.5" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
    <div className="text-[10px] uppercase tracking-[0.08em] text-white/40 mb-1.5">{title}</div>
    {children}
  </div>
);

const Dot: React.FC<{ id: string }> = ({ id }) => {
  const m = masteryOf(phrasebook.word(id));
  return <span title={m} style={{ width: 6, height: 6, borderRadius: 3, background: MASTERY_COLOR[m], display: 'inline-block', flex: 'none' }} />;
};

const WordLine: React.FC<{ e: LexEntry }> = ({ e }) => (
  <button onClick={() => say(e.hz, e.py)} className="w-full flex items-baseline gap-2 py-[3px] text-left cursor-pointer group" title="Listen">
    <Dot id={e.id} />
    <ToneHanzi hz={e.hz} py={e.py} className="text-[15px] shrink-0" />
    <TonePinyin py={e.py} className="text-[11.5px] shrink-0" />
    <span className="text-[11.5px] text-white/65 truncate group-hover:text-white/90">{e.en}</span>
  </button>
);

const InspectCard: React.FC<{
  s: InspectSubject;
  rec: { phase: 'rec' | 'grading' | 'done' | 'err'; res?: SpeakResult; msg?: string } | null;
  onClose: () => void;
  onSayDown: () => void;
  onSayUp: () => void;
  onLater: () => void;
}> = ({ s, rec, onClose, onSayDown, onSayUp, onLater }) => {
  const head = s.phraseIds.map((id) => LEX[id]).filter(Boolean);
  const main = head.length === 1 ? head[0] : null;
  const chars = [...new Set(hanOf(s.phrase.hz))];
  const sy = syllables(s.phrase.py);
  const more = s.moreIds.map((id) => LEX[id]).filter((e) => e && !s.phraseIds.includes(e.id));
  const tones = [...new Set(sy.map((x) => x.tone))].sort((a, b) => a - b);
  return (
    <div
      id="inspect-card"
      data-hanzi={s.phrase.hz}
      className="fixed z-40 ll-card ll-scroll overflow-y-auto"
      style={{ right: 18, top: 92, width: 340, maxHeight: 'calc(100vh - 300px)', background: 'rgba(0,0,0,0.8)', borderRadius: 10, padding: '12px 14px 12px', fontFamily: SANS, color: 'white' }}
      role="dialog"
      aria-label={`${s.phrase.hz}: ${s.phrase.en}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] text-white/50 truncate">{s.kicker}</span>
        <button onClick={onClose} className="flex items-center gap-1 text-[10.5px] text-white/45 hover:text-white cursor-pointer shrink-0">
          <Keycap>Q</Keycap> close
        </button>
      </div>
      <div className="flex items-end gap-2.5 mt-1.5">
        <ToneHanzi hz={s.phrase.hz} py={s.phrase.py} className="font-semibold" style={{ fontSize: s.phrase.hz.length > 6 ? 26 : 34, lineHeight: 1.1 }} />
        <button onClick={() => say(s.phrase.hz, s.phrase.py)} className="mb-1.5 text-white/55 hover:text-white cursor-pointer" aria-label="Listen" title="Listen (L)">
          <Volume2 className="w-4 h-4" />
        </button>
      </div>
      <TonePinyin py={s.phrase.py} className="block text-[15px] mt-0.5" />
      <div className="text-[13px] text-white/85 mt-0.5">{s.phrase.en}</div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5">
        {tones.map((t) => (
          <span key={t} className="flex items-center gap-1 text-[10.5px] text-white/50">
            <ToneMark tone={t} size={12} />
            <span style={{ color: TONE_COLOR[t] }}>{TONE_NAME[t]}</span>: {TONE_SHAPE[t]}
          </span>
        ))}
      </div>

      {(main?.lit || main?.how || main?.sg || head.length > 1) && (
        <Section title="How it works">
          {head.length > 1 && (
            <div className="text-[12px] text-white/75 leading-snug mb-1">
              {head.map((e, i) => (
                <span key={e.id}>
                  {i > 0 && <span className="text-white/35"> + </span>}
                  <ToneHanzi hz={e.hz} py={e.py} /> <span className="text-white/55">{e.en}</span>
                </span>
              ))}
            </div>
          )}
          {head.filter((e) => e.id === 'de').map((e) => (
            <div key={e.id} className="text-[12px] text-white/75 leading-snug">{e.how}</div>
          ))}
          {main?.lit && <div className="text-[12px] text-white/75 leading-snug">Literally: {main.lit}</div>}
          {main?.how && <div className="text-[12px] text-white/75 leading-snug mt-0.5">{main.how}</div>}
          {head.filter((e) => e.sg).map((e) => (
            <div key={e.id} className="text-[12px] leading-snug mt-1" style={{ color: '#ffd9a0' }}>
              Singapore: {e.sg}
            </div>
          ))}
        </Section>
      )}

      {chars.length <= 6 && (
        <Section title="The characters">
          {chars.map((c) => {
            const ci = CHARS[c];
            const i = hanOf(s.phrase.hz).indexOf(c);
            const t = sy[i]?.tone ?? 5;
            return (
              <div key={c} className="flex gap-2.5 py-[3px]">
                <span className="font-cn text-[22px] leading-none w-6 text-center" style={{ color: TONE_COLOR[t] }} lang="zh-Hans">
                  {c}
                </span>
                <div className="min-w-0">
                  <div className="text-[11.5px] text-white/85 leading-tight">
                    <span style={{ color: TONE_COLOR[t] }}>{sy[i]?.text}</span> · {ci?.m ?? ''}
                  </div>
                  {ci?.parts && <div className="text-[11px] text-white/50 leading-snug">{ci.parts}</div>}
                </div>
              </div>
            );
          })}
        </Section>
      )}

      {s.example && (
        <Section title="Example">
          <button onClick={() => say(s.example![0])} className="text-left cursor-pointer group w-full">
            <ToneHanzi hz={s.example[0]} py={s.example[1]} className="text-[15px]" />
            <TonePinyin py={s.example[1]} className="block text-[11.5px] mt-0.5" />
            <div className="text-[11.5px] text-white/60 group-hover:text-white/85">{s.example[2]}</div>
          </button>
        </Section>
      )}

      {(s.sign || s.fact) && (
        <Section title={s.sign ? 'On the sign' : 'About this one'}>
          {s.sign?.cn && (
            <div className="font-cn text-[15px] text-white/90" lang="zh-Hans">
              {s.sign.cn}
            </div>
          )}
          {s.sign?.en && <div className="text-[11.5px] text-white/55">{s.sign.en}</div>}
          {s.sign?.focus && (
            <div className="text-[11.5px] text-white/75 mt-1">
              Spot <span className="font-cn text-[13px]" style={{ color: '#ffd23f' }}>{s.sign.focus.c}</span> {s.sign.focus.py}: {s.sign.focus.en}
            </div>
          )}
          {s.fact && <div className="text-[11.5px] text-white/60 leading-snug mt-1">{s.fact}</div>}
        </Section>
      )}

      {more.length > 0 && (
        <Section title="Related words">
          {more.map((e) => (
            <WordLine key={e.id} e={e} />
          ))}
        </Section>
      )}

      <div className="mt-3 pt-2.5 flex flex-col gap-1.5" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <button
          onMouseDown={onSayDown}
          onMouseUp={onSayUp}
          onMouseLeave={() => rec?.phase === 'rec' && onSayUp()}
          className="flex items-center justify-between text-[12px] text-white/80 hover:text-white cursor-pointer"
          title="Optional: hold T (or hold here) and say it"
        >
          <span className="flex items-center gap-1.5">
            {rec?.phase === 'rec' ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#ff7b6b', animation: 'hc-dot 0.9s ease-in-out infinite' }} /> Listening…
              </>
            ) : rec?.phase === 'grading' ? (
              'Checking…'
            ) : (
              <>
                Hold <Keycap>T</Keycap> try saying it
              </>
            )}
          </span>
          <span className="text-[10.5px] text-white/40">optional · +$5</span>
        </button>
        {rec?.phase === 'err' && <div className="text-[11.5px]" style={{ color: '#ff9b8b' }}>{rec.msg}</div>}
        {rec?.phase === 'done' && rec.res && (
          <div>
            <div className="text-[11.5px]" style={{ color: rec.res.passed ? '#5fd38a' : '#ffb347' }}>
              {rec.res.passed ? `Nice: ${rec.res.toneScore}%` : `${rec.res.toneScore}% · ${rec.res.tip || 'Listen once more and try again.'}`}
              {rec.res.offline && <span className="text-white/35"> (tone check on this device)</span>}
            </div>
            {rec.res.pitch && <ToneOverlay pinyin={s.phrase.py} count={hanOf(s.phrase.hz).length} pitch={rec.res.pitch} passed={rec.res.passed} />}
          </div>
        )}
        <div className="flex items-center justify-between">
          <button onClick={onLater} className="flex items-center gap-1.5 text-[12px] text-white/70 hover:text-white cursor-pointer">
            <Keycap>K</Keycap> quiz me later
          </button>
          <span className="flex items-center gap-1.5 text-[10.5px] text-white/40">
            <Keycap>L</Keycap> listen
          </span>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- review

const ReviewCard: React.FC<{ r: { q: ReviewQ; picked: number | null; left: number; done: number }; onPick: (i: number) => void; onClose: () => void }> = ({ r, onPick, onClose }) => {
  const { q, picked } = r;
  const e = q.entry;
  const prompt =
    q.kind === 'recognise' ? (
      <>
        <ToneHanzi hz={e.hz} py={e.py} className="font-semibold" style={{ fontSize: 34 }} />
        <div className="text-[12px] text-white/55 mt-1">What does it mean?</div>
      </>
    ) : q.kind === 'recall' ? (
      <>
        <div className="text-[18px] text-white font-semibold">{e.en}</div>
        <div className="text-[12px] text-white/55 mt-1">Which is it in Mandarin?</div>
      </>
    ) : (
      <>
        <button onClick={() => say(e.hz, e.py)} className="flex items-center gap-2 text-white/85 hover:text-white cursor-pointer">
          <Volume2 className="w-5 h-5" /> <span className="text-[14px]">Play again</span> <Keycap>L</Keycap>
        </button>
        <div className="text-[12px] text-white/55 mt-1">What did you hear?</div>
      </>
    );
  return (
    <div id="review-card" className="fixed z-40 ll-card" style={{ right: 18, top: 92, width: 340, background: 'rgba(0,0,0,0.8)', borderRadius: 10, padding: '12px 14px', fontFamily: SANS, color: 'white' }} role="dialog" aria-label="Review">
      <div className="flex items-center justify-between text-[10.5px] text-white/50">
        <span>
          Review · {r.done + 1} of {r.done + r.left}
        </span>
        <button onClick={onClose} className="flex items-center gap-1 hover:text-white cursor-pointer">
          <Keycap>J</Keycap> stop
        </button>
      </div>
      <div className="mt-2">{prompt}</div>
      <div className="grid grid-cols-1 gap-1.5 mt-3">
        {q.options.map((o, i) => {
          const right = picked !== null && i === q.correct;
          const wrong = picked === i && i !== q.correct;
          return (
            <button
              key={o.id}
              onClick={() => onPick(i)}
              className="flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-md cursor-pointer"
              style={{ background: right ? 'rgba(95,211,138,0.22)' : wrong ? 'rgba(255,123,107,0.22)' : 'rgba(255,255,255,0.06)' }}
            >
              <Keycap>{i + 1}</Keycap>
              {q.kind === 'recall' ? (
                <span className="flex items-baseline gap-2">
                  <ToneHanzi hz={o.hz} py={o.py} className="text-[16px]" />
                  {picked !== null && <TonePinyin py={o.py} className="text-[11px]" />}
                </span>
              ) : (
                <span className="text-[12.5px] text-white/85">{o.en}</span>
              )}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="mt-2 text-[11.5px] text-white/70 ll-fade">
          <ToneHanzi hz={e.hz} py={e.py} /> <TonePinyin py={e.py} /> · {e.en}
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
    className="fixed z-50 ll-fade"
    style={{ left: '50%', top: '16%', transform: 'translateX(-50%)', width: 360, background: 'rgba(0,0,0,0.82)', borderRadius: 10, padding: '12px 14px', fontFamily: SANS, color: 'white' }}
    role="dialog"
    aria-label="New words"
  >
    <div className="text-[10.5px] uppercase tracking-[0.08em] text-white/45">New {lesson.words.length > 1 ? 'words' : 'word'} · {lesson.title}</div>
    <div className="text-[11.5px] text-white/60 mt-0.5">{lesson.why}</div>
    <div className="mt-2 flex flex-col gap-2">
      {lesson.words.map((w) => (
        <button key={w.hz} onClick={() => say(w.hz, w.py)} className="flex items-baseline gap-2.5 text-left cursor-pointer group" title="Listen">
          <ToneHanzi hz={w.hz} py={w.py} className="font-semibold text-[24px] shrink-0" />
          <span className="min-w-0">
            <TonePinyin py={w.py} className="block text-[12.5px]" />
            <span className="block text-[12px] text-white/70 group-hover:text-white/90">{w.en}</span>
            {w.entry?.how && <span className="block text-[11px] text-white/45 leading-snug">{w.entry.how}</span>}
          </span>
        </button>
      ))}
    </div>
    <button onClick={onContinue} className="mt-3 w-full flex items-center justify-between px-2.5 py-1.5 rounded-md cursor-pointer" style={{ background: 'rgba(255,255,255,0.08)' }}>
      <span className="text-[12.5px] text-white/90">{lesson.then ? 'Got it, continue' : 'Got it'}</span>
      <Keycap>Enter</Keycap>
    </button>
  </div>
);
