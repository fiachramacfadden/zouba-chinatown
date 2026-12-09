// 黄老师 comes to you (docs/learn/LEARN_UX.md §7). Press Z anywhere on foot: a school desk appears where
// you stand, a whiteboard in front of you, and she walks over from down the street. One class is two
// or three items: each taught (her line, the board, a word card), then checked once in a format that
// rotates from class to class. Enter skips her lines, Esc leaves the class at any point. Nothing plays
// audio unless you ask (Space on a card, or in a listening check).
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { GameEngine, HudTelemetry } from '../../game/GameEngine';
import { buildSchoolDesk, buildWhiteboard, type Whiteboard } from '../../game/props/schoolDesk';
import { progression } from '../../game/progression';
import { gameEvents } from '../../game/gameEvents';
import { goals } from '../../learn/goals';
import { LEX } from '../../learn/lexicon';
import { phrasebook } from '../../learn/phrasebook';
import { CLASS_MAX, CLASSES, distractors, formatFor, nextClass, type ClassDef } from '../../lessons/classes';
import { TEACHER, teacherXZ } from '../../lessons/teacher';
import { choice, hear, learnUi, subtitle, wordCard } from '../../ui/learnUi';
import { learnSettings } from '../../ui/settings';
import { X } from 'lucide-react';
import { IconButton } from '../../ui/kit';

const INTRO_KEY = 'zb-teacher-intro';
const COUNT_KEY = 'zb-classes-taken';
const WHO = TEACHER.cn;

type Phase = 'idle' | 'arriving' | 'class' | 'leaving';

interface Props {
  engine: GameEngine | null;
  tel: () => HudTelemetry;
  /** what else is on screen (a quiz, a mission, the phone…), or false */
  blocked: string | false;
}

/** The board rocks on its stand when she taps it (a few degrees, settling in half a second). */
function wobble(g: THREE.Object3D) {
  const t0 = performance.now();
  const base = g.rotation.x;
  const step = () => {
    const k = (performance.now() - t0) / 520;
    if (k >= 1) {
      g.rotation.x = base;
      return;
    }
    g.rotation.x = base + Math.sin(k * Math.PI * 4) * 0.035 * (1 - k);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const shuffle = <X,>(a: X[], seed: number) => {
  const out = [...a];
  let s = seed + 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

export const ClassLayer: React.FC<Props> = ({ engine, tel, blocked }) => {
  const [phase, setPhase] = useState<Phase>('idle');
  const [info, setInfo] = useState<{ cls: ClassDef; step: number; of: number } | null>(null);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const abortRef = useRef(false);
  const lastEndRef = useRef(-Infinity);
  const [fade, setFade] = useState(false);
  const [asideText, setAside] = useState<string | null>(null);
  const asideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** A dry one-liner under the class header: never blocks, never queues. */
  const aside = (text: string) => {
    setAside(text);
    if (asideTimer.current) clearTimeout(asideTimer.current);
    asideTimer.current = setTimeout(() => setAside(null), 2600);
  };
  const propsRef = useRef<{ root: THREE.Group; board: Whiteboard; boardAt: THREE.Vector3; eye: THREE.Vector3 } | null>(null);

  const cleanup = () => {
    const pr = propsRef.current;
    if (pr) pr.root.removeFromParent();
    propsRef.current = null;
    subtitle.clear();
    wordCard.hide();
    if (choice.current()) choice.pick(-1);
    learnUi.release('class');
    engine?.standUp();
    engine?.learnShot(null);
    engine?.learnHoldTraffic(null);
  };

  /**
   * Where the class goes: the player's spot (or the nearest one) where the player, the desk, the
   * board, her place and the camera are all on open ground, never in a traffic lane or a wall.
   * side() points to the screen's left when the camera looks along fwd.
   */
  const findSet = async (e: GameEngine, P0: THREE.Vector3, f0: THREE.Vector3) => {
    const lay = (P: THREE.Vector3, f: THREE.Vector3) => {
      const s = new THREE.Vector3(f.z, 0, -f.x);
      const D = P.clone().addScaledVector(f, 0.9);
      const B = P.clone().addScaledVector(f, 3.6);
      const stand = B.clone().addScaledVector(s, -1.2).addScaledVector(f, -0.25);
      const cam = P.clone().addScaledVector(f, -1.6).addScaledVector(s, -1.5);
      return { P, f, s, D, B, stand, cam };
    };
    const clear = (L: ReturnType<typeof lay>) => {
      const pts = [L.P, L.D, L.B, L.stand, L.B.clone().addScaledVector(L.s, 0.75), L.B.clone().addScaledVector(L.s, -0.75), L.P.clone().lerp(L.B, 0.5)];
      return pts.every((q) => e.learnSpotClear(q.x, q.z, 0.4)) && e.learnSpotClear(L.cam.x, L.cam.z, 0.3, true) && seen(L) && solid(L, pts);
    };
    /**
     * The real test, in 3D (only for layouts that pass the cheap ones): nothing waist-high where you,
     * the desk, the board, she and the camera stand (no shrub bed, bench or planter), and clear sight
     * from the camera to the board, the word card, the desk and her.
     */
    const solid = (L: ReturnType<typeof lay>, pts: THREE.Vector3[]) => {
      if (![...pts, L.cam].every((q) => e.learnHeadroom(q.x, q.z) === 0)) return false;
      const y = (q: THREE.Vector3, h: number) => ({ x: q.x, y: e.learnFloorY(q.x, q.z) + h, z: q.z });
      const eye = y(L.cam, 1.7);
      const aims = [
        y(L.B, 1.35),
        y(L.B.clone().addScaledVector(L.s, 0.55), 1.65),
        y(L.B.clone().addScaledVector(L.s, -0.55), 1.65),
        y(L.B.clone().addScaledVector(L.s, 1.45), 1.55),
        y(L.D, 0.78),
        y(L.stand, 1.5),
      ];
      return aims.every((a) => e.learnSightClear(eye, a));
    };
    /**
     * The camera must see the whole board, the desk and her place: no pillar, pole or hydrant on the
     * sight lines. The shot is near eye level, so footprints along each line are a fair test.
     */
    const seen = (L: ReturnType<typeof lay>) => {
      const targets = [L.B, L.B.clone().addScaledVector(L.s, 0.8), L.B.clone().addScaledVector(L.s, -0.8), L.B.clone().addScaledVector(L.s, 1.45), L.D, L.stand];
      return targets.every((t) => {
        const n = Math.max(2, Math.ceil(L.cam.distanceTo(t) / 0.25));
        for (let i = 1; i < n; i++) {
          const q = L.cam.clone().lerp(t, i / n);
          if (!e.learnSpotClear(q.x, q.z, 0.12, true)) return false;
        }
        return true;
      });
    };
    const turn = (f: THREE.Vector3, a: number) => new THREE.Vector3(f.x * Math.cos(a) + f.z * Math.sin(a), 0, -f.x * Math.sin(a) + f.z * Math.cos(a));
    const yaws = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, Math.PI];
    await e.learnPrepareSight(P0.x, P0.z);
    // the 3D checks cost a little: spread the search over frames so the game never hitches
    let slice = performance.now();
    let longest = 0;
    const done = <T,>(v: T) => {
      (window as unknown as { __classSliceMs?: number }).__classSliceMs = Math.round(Math.max(longest, performance.now() - slice, e.learnSliceMs));
      return v;
    };
    for (const r of [0, 2, 4, 6, 8, 11, 14, 18, 22]) {
      const rings = r === 0 ? [0] : Array.from({ length: 12 }, (_, k) => (k * Math.PI) / 6);
      for (const a of rings) {
        const P = P0.clone().add(new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
        for (const y of yaws) {
          if (performance.now() - slice > 8) {
            longest = Math.max(longest, performance.now() - slice);
            await new Promise((res) => requestAnimationFrame(() => res(null)));
            slice = performance.now();
          }
          const L = lay(P, turn(f0, y));
          if (clear(L)) return done(L);
        }
      }
    }
    return done(null);
  };

  /** A short dip to black while the class is staged somewhere else (as in a cutscene). */
  const dip = (on: boolean) =>
    new Promise<void>((r) => {
      setFade(on);
      setTimeout(r, 280);
    });

  const run = async (forced?: ClassDef) => {
    const e = engine;
    if (!e) return 'busy';
    if (phaseRef.current !== 'idle') {
      aside('Already here, you know. Eyes on the board.');
      return 'busy';
    }
    const t = tel();
    if (t.isDriving) {
      gameEvents.emit({ type: 'notify', title: WHO, body: 'Park first. Safety.', hanzi: '停' });
      return 'driving';
    }
    if (blockedRef.current) {
      gameEvents.emit({ type: 'notify', title: WHO, body: 'Finish that first. I wait.', hanzi: '等' });
      return `blocked: ${blockedRef.current}`;
    }
    const base = forced ?? nextClass();
    if (!base) {
      gameEvents.emit({ type: 'notify', title: WHO, body: 'Nothing new. You finished my course. Wah.', hanzi: '好' });
      return 'none';
    }
    // her two classroom words come first, inside the same 3-item budget (what is left waits for next time)
    const extra = !phrasebook.word('shangke') ? 'shangke' : !phrasebook.word('xiake') ? 'xiake' : null;
    const cls: ClassDef = extra && LEX[extra] ? { ...base, items: [extra, ...base.items.filter((x) => x !== extra)].slice(0, CLASS_MAX) } : base;
    const again = performance.now() - lastEndRef.current < 90_000;
    abortRef.current = false;
    learnUi.claim('class');
    setPhase('arriving');
    setInfo({ cls, step: 0, of: cls.items.length });

    // ---- stage the set on open ground: the pavement, a square, never a traffic lane
    const w = e.learnWorld();
    const P0 = new THREE.Vector3(w.player.x, 0, w.player.z);
    const f0 = new THREE.Vector3(w.player.x - w.camera.position.x, 0, w.player.z - w.camera.position.z);
    if (f0.lengthSq() < 1e-4) f0.set(0, 0, 1);
    f0.normalize();
    const t0 = performance.now();
    const L = await findSet(e, P0, f0);
    if (abortRef.current) {
      learnUi.release('class');
      setPhase('idle');
      setInfo(null);
      return 'left';
    }
    (window as unknown as { __classFindMs?: number }).__classFindMs = Math.round(performance.now() - t0);
    if (!L) {
      learnUi.release('class');
      setPhase('idle');
      setInfo(null);
      e.learnReleaseSight();
      gameEvents.emit({ type: 'notify', title: WHO, body: 'No room for a desk here. Try a pavement.', hanzi: '地' });
      return 'no space';
    }
    const { P, s: side, D: D0, B, stand } = L;
    const moved = P.distanceTo(P0) > 0.6;
    if (moved) await dip(true);
    e.learnPlacePlayer(P.x, P.z, B.x, B.z);
    const root = new THREE.Group();
    root.name = 'class-set';
    const desk = buildSchoolDesk();
    desk.position.set(D0.x, e.learnFloorY(D0.x, D0.z), D0.z);
    desk.rotation.y = Math.atan2(B.x - D0.x, B.z - D0.z); // the seat faces the board
    const board = buildWhiteboard();
    board.group.position.set(B.x, e.learnFloorY(B.x, B.z), B.z);
    board.group.rotation.y = Math.atan2(P.x - B.x, P.z - B.z); // the writing turns to you
    root.add(desk, board.group);
    e.learnScene().add(root);
    const by = board.group.position.y;
    // the word card's anchor, for its range check; where it shows is worked out on screen each frame
    // (keepClear below) so it never covers the writing, whatever the camera and the screen size
    const cardAt = B.clone().addScaledVector(side, 1.45);
    propsRef.current = { root, board, boardAt: new THREE.Vector3(cardAt.x, by + 1.55, cardAt.z), eye: new THREE.Vector3(L.cam.x, e.learnFloorY(L.cam.x, L.cam.z) + 1.7, L.cam.z) };
    board.write('上课！', []);
    // a staged shot: from behind your right shoulder, the board in the middle, desk and teacher in frame
    const look = D0.clone().lerp(B, 0.6).addScaledVector(side, 0.35);
    e.learnShot({ pos: { x: L.cam.x, y: by + 1.7, z: L.cam.z }, look: { x: look.x, y: by + 1.1, z: look.z }, fov: 40 });
    e.learnHoldTraffic({ x: (P.x + B.x) / 2, z: (P.z + B.z) / 2, r: 16, walk: { x: (P.x + B.x) / 2, z: (P.z + B.z) / 2, r: 3.6 } });
    e.sitOnSpot();
    if (moved) await dip(false);

    // ---- she walks over from down the street, to stand beside the board, facing you
    const homeYaw = e.learnPersonYaw(e.learnPersonIndex(TEACHER.spot));
    const fromCands = [B.clone().addScaledVector(side, -6).addScaledVector(L.f, 2), B.clone().addScaledVector(L.f, 6), B.clone().addScaledVector(side, 6).addScaledVector(L.f, 2)];
    const from = fromCands.find((q) => e.learnSpotClear(q.x, q.z, 0.3, true)) ?? fromCands[0];
    const faceYou = Math.atan2(P.x - stand.x, P.z - stand.z);
    const arrived = e.learnWalkPerson(TEACHER.spot, { x: from.x, z: from.z }, stand.x, stand.z, faceYou);
    const firstTime = !localStorage.getItem(INTRO_KEY);
    await arrived;
    if (abortRef.current) return finish(false, homeYaw, 0, 0);
    setPhase('class');
    const anchor = { spot: TEACHER.spot };

    if (firstTime) {
      localStorage.setItem(INTRO_KEY, '1');
      await subtitle.say(WHO, '', '', "Hi, I'm your teacher. I'll come to you from time to time.", { anchor, ms: 3800 });
      if (abortRef.current) return finish(false, homeYaw, 0, 0);
      await subtitle.say(WHO, '', '', 'Press Z whenever you want a class.', { anchor, ms: 3000 });
      if (abortRef.current) return finish(false, homeYaw, 0, 0);
    } else if (again) aside('Again? Wah, so hardworking.');
    // she taps the board: 上课！
    e.learnReact(TEACHER.spot, 'wave', 1200);
    wobble(board.group);
    await subtitle.say(WHO, '上课！', 'shàng kè!', 'Class!', { anchor, target: ['上课'], ms: 1600 });
    if (abortRef.current) return finish(false, homeYaw, 0, 0);

    // ---- teach: the board fills in one item at a time; each gets her line and a word card
    const items = cls.items.filter((id) => LEX[id]);
    const written: { hz: string; py: string; en: string; ink: 'blue' | 'red' | 'black' }[] = [];
    for (let k = 0; k < items.length; k++) {
      const x = LEX[items[k]];
      setInfo({ cls, step: k + 1, of: items.length });
      written.push({ hz: x.hz, py: x.py, en: x.en.split(/[;(]/)[0].trim(), ink: k === 1 ? 'black' : 'blue' });
      board.write('上课！', written);
      await subtitle.say(WHO, x.hz, x.py, x.en, { target: [x.hz], anchor });
      if (abortRef.current) return finish(false, homeYaw, 0, 0);
      // the card: opening it is what teaches; Enter (or Esc) moves on
      phrasebook.markSeen(x.id);
      const at = propsRef.current!.boardAt;
      await new Promise<void>((resolve) => {
        wordCard.show(
          { at: { x: at.x, y: at.y, z: at.z } },
          { hz: x.hz, py: x.py, en: x.en, ids: [x.id], more: x.how ? { note: x.how } : undefined },
          { actions: [{ code: 'Enter', key: '↵', label: '好', run: () => undefined }], onClose: () => resolve(), maxDist: 40, closeCodes: ['Escape'], keepClear: board.corners },
        );
      });
      if (abortRef.current) return finish(false, homeYaw, 0, 0);
    }

    // ---- check: one question per item, the format rotating from class to class
    const n = Number(localStorage.getItem(COUNT_KEY) || 0);
    const fmt = formatFor(n, learnSettings.get().audio !== 'off');
    let right = 0;
    let sighs = 0;
    for (let k = 0; k < items.length; k++) {
      const x = LEX[items[k]];
      const wrong = distractors(x.id, CLASSES.flatMap((c) => c.items));
      const order = shuffle([x.id, ...wrong], n * 7 + k);
      const correct = order.indexOf(x.id);
      let i: number;
      if (fmt === 'meaning') {
        i = await choice.ask(order.map((id) => ({ label: LEX[id].en.split(/[;(]/)[0].trim() })), `${x.hz} means…`);
      } else if (fmt === 'which') {
        i = await choice.ask(order.map((id) => ({ label: LEX[id].py, hz: LEX[id].hz })), `Which one is “${x.en.split(/[;(]/)[0].trim()}”?`);
      } else {
        const onKey = (ev: KeyboardEvent) => {
          if (ev.code === 'Space' && !ev.repeat) {
            ev.preventDefault();
            hear(x.hz, x.py);
          }
        };
        window.addEventListener('keydown', onKey, true);
        i = await choice.ask(order.map((id) => ({ label: LEX[id].en.split(/[;(]/)[0].trim(), hz: LEX[id].hz })), 'Space to hear it, then pick');
        window.removeEventListener('keydown', onKey, true);
      }
      if (i < 0 || abortRef.current) return finish(false, homeYaw, right, k);
      const ok = i === correct;
      phrasebook.review(x.id, ok);
      if (ok) right++;
      else sighs++;
      const en = x.en.split(/[;(]/)[0].trim();
      if (ok) await subtitle.say(WHO, '对！', 'duì!', 'Right!', { anchor, ms: 1100 });
      // a wrong answer gets a sigh first (the second one is a longer sigh), then the answer
      else await subtitle.say(WHO, `唉……是“${x.hz}”。`, `ài… shì “${x.py}”.`, sighs > 1 ? `Aiyo… again? It's ${x.hz}: ${en}.` : `Aiyo… It's ${x.hz}: ${en}.`, { anchor, ms: 2800 });
      if (abortRef.current) return finish(false, homeYaw, right, k + 1);
    }
    localStorage.setItem(COUNT_KEY, String(n + 1));
    progression.reward(5 + 5 * right, 'CLASS');
    goals.bump('class');
    wobble(board.group);
    await subtitle.say(WHO, '下课！', 'xià kè!', 'Class over!', { anchor, target: ['下课'], ms: 1500 });
    const verdict = right === items.length ? 'Full marks. Don’t get proud ah.' : right * 2 >= items.length ? 'Not bad. Can go.' : 'Go home and revise, OK? Can go.';
    await subtitle.say(WHO, '', '', verdict, { anchor, ms: 2200 });
    return finish(true, homeYaw, right, items.length);
  };

  const finish = async (done: boolean, homeYaw: number, _right: number, answered: number) => {
    const e = engine;
    setPhase('leaving');
    wordCard.hide();
    subtitle.clear();
    if (choice.current()) choice.pick(-1);
    learnUi.release('class');
    e?.standUp();
    e?.learnReleaseSight();
    lastEndRef.current = performance.now();
    // leaving early gets a dry line on her way out (never blocking)
    if (!done) void subtitle.say(WHO, '', '', answered ? 'Leaving already? Never mind. Next time.' : 'OK, OK. Another time.', { anchor: { spot: TEACHER.spot }, ms: 2200 });
    // she walks back out of shot, then is home at her Maxwell table; the set folds away
    if (e) {
      const w = e.learnWorld();
      const i = e.learnPersonIndex(TEACHER.spot);
      const p = e.learnPersonPos(i);
      if (p) {
        const away = { x: p.x + (p.x - w.player.x) * 1.5, z: p.z + (p.z - w.player.z) * 1.5 };
        await Promise.race([e.learnWalkPerson(TEACHER.spot, null, away.x, away.z, 0), new Promise((r) => setTimeout(r, 3000))]);
      }
      e.learnShot(null);
      e.learnHoldTraffic(null);
      const h = teacherXZ();
      e.learnPlacePerson(TEACHER.spot, h.x, h.z, homeYaw);
    }
    cleanup();
    setPhase('idle');
    setInfo(null);
    return done ? 'done' : 'left';
  };

  /** Leave the class (Esc, or the close button): the same as the key. */
  const leave = () => {
    if ((phaseRef.current !== 'class' && phaseRef.current !== 'arriving') || wordCard.current() || choice.current()) return;
    abortRef.current = true;
    subtitle.skip();
  };

  // Z: summon. Esc: leave the class.
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      const tg = ev.target as HTMLElement | null;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
      if (ev.metaKey || ev.ctrlKey || ev.repeat) return;
      if (ev.code === 'KeyZ' && (phaseRef.current !== 'idle' || !learnUi.busy())) {
        ev.preventDefault();
        void run();
      } else if (ev.code === 'Escape' && (phaseRef.current === 'class' || phaseRef.current === 'arriving') && !wordCard.current() && !choice.current()) {
        abortRef.current = true;
        subtitle.skip();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  // Pop-ins: now and then, on foot and idle, she offers a class (settings can turn this off).
  useEffect(() => {
    let last = performance.now();
    const iv = setInterval(() => {
      const now = performance.now();
      if (!learnSettings.get().popins || phaseRef.current !== 'idle' || blockedRef.current || learnUi.busy() || tel().isDriving) return;
      if (now - last < 9 * 60_000 || !localStorage.getItem(INTRO_KEY)) return;
      last = now;
      const c = nextClass();
      if (c) gameEvents.emit({ type: 'notify', title: WHO, body: `${c.items.length} words? Press Z.`, hanzi: '课' });
    }, 30_000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Test hooks.
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__class = {
      start: (id?: string) => run(id ? CLASSES.find((c) => c.id === id) : undefined),
      state: () => ({ phase: phaseRef.current, cls: info?.cls.id ?? null, items: info?.cls.items ?? [], step: info?.step ?? 0 }),
      leave: () => {
        abortRef.current = true;
        subtitle.skip();
        if (choice.current()) choice.pick(-1);
        wordCard.hide();
      },
      classes: () => CLASSES.map((c) => ({ id: c.id, n: c.items.length })),
      props: () => {
        const pr = propsRef.current;
        if (!pr) return null;
        const d = pr.root.getObjectByName('school-desk');
        const b = pr.root.getObjectByName('whiteboard');
        // on open ground: neither prop stands in a traffic lane or a wall
        const clear = [d, b].every((o) => o && engine?.learnSpotClear(o.position.x, o.position.z, 0.1));
        // nothing waist-high under the set, and the staged camera sees the board and the desk
        const open = [d, b].every((o) => o && engine?.learnHeadroom(o.position.x, o.position.z) === 0);
        const seen = [b && { x: b.position.x, y: b.position.y + 1.35, z: b.position.z }, d && { x: d.position.x, y: d.position.y + 0.78, z: d.position.z }].every((q) => q && engine?.learnSightClear(pr.eye, q));
        return { desk: Boolean(d), board: Boolean(b), clear, open, seen };
      },
      resetIntro: () => localStorage.removeItem(INTRO_KEY),
      /** the board's writing on screen, [left, top, right, bottom] in CSS px (null with no class set) */
      boardRect: () => {
        const pr = propsRef.current;
        if (!pr || !engine) return null;
        const q = pr.board.corners().map((p) => engine.learnProject(p.x, p.y, p.z));
        return [Math.min(...q.map((p) => p.x)), Math.min(...q.map((p) => p.y)), Math.max(...q.map((p) => p.x)), Math.max(...q.map((p) => p.y))].map(Math.round);
      },
    };
  });

  const veil = (
    <div
      id="class-fade"
      className="fixed inset-0 z-[60] pointer-events-none"
      style={{ background: '#000', opacity: fade ? 1 : 0, transition: 'opacity 260ms cubic-bezier(.4,0,.2,1)' }}
    />
  );
  // once the class is over the HUD steps aside (the reward and goal notices use the same spot)
  if (phase === 'idle' || phase === 'leaving' || !info) return veil;
  return (
    <>
      {veil}
      {/* top centre: how far through the class you are, and the way out; her asides under it */}
      <div id="class-hud" className="cl-hud">
        <div className="cl-bar" aria-label={`${WHO}: ${info.cls.title}`}>
          <span className="zb-hz" lang="zh-Hans">{WHO}</span>
          <span className="ls-dots" aria-label={info.step ? `${info.step} of ${info.of}` : `${info.of} words`}>
            {Array.from({ length: info.of }).map((_, k) => (
              <i key={k} data-on={k < info.step ? '' : undefined} />
            ))}
          </span>
          <IconButton label="Leave the class (Esc)" quiet small onClick={leave}>
            <X size={16} strokeWidth={1.75} />
          </IconButton>
        </div>
        {asideText && (
          <div id="class-aside" className="zb-note">
            {asideText}
          </div>
        )}
      </div>
    </>
  );
};
