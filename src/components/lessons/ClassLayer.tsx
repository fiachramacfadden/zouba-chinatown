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
import { CLASSES, distractors, formatFor, nextClass, type ClassDef } from '../../lessons/classes';
import { TEACHER, teacherXZ } from '../../lessons/teacher';
import { choice, hear, learnUi, subtitle, wordCard } from '../../ui/learnUi';
import { learnSettings } from '../../ui/settings';
import { T } from '../../ui/tokens';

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
  const propsRef = useRef<{ root: THREE.Group; board: Whiteboard; boardAt: THREE.Vector3 } | null>(null);

  const cleanup = () => {
    const pr = propsRef.current;
    if (pr) pr.root.removeFromParent();
    propsRef.current = null;
    subtitle.clear();
    wordCard.hide();
    if (choice.current()) choice.pick(-1);
    learnUi.release('class');
    engine?.standUp();
  };

  const run = async (forced?: ClassDef) => {
    const e = engine;
    if (!e || phaseRef.current !== 'idle') return 'busy';
    const t = tel();
    if (t.isDriving) {
      gameEvents.emit({ type: 'notify', title: `${WHO} · park first`, body: 'Classes are on foot. Stop the car and press Z.', hanzi: '停' });
      return 'driving';
    }
    if (blockedRef.current) {
      gameEvents.emit({ type: 'notify', title: `${WHO} · after this`, body: 'Finish what you are doing first, then press Z.', hanzi: '等' });
      return `blocked: ${blockedRef.current}`;
    }
    const cls = forced ?? nextClass();
    if (!cls) {
      gameEvents.emit({ type: 'notify', title: `${WHO} · nothing new today`, body: 'You have learned everything in her course. Review comes back as words fall due.', hanzi: '好' });
      return 'none';
    }
    abortRef.current = false;
    learnUi.claim('class');
    setPhase('arriving');
    setInfo({ cls, step: 0, of: cls.items.length });

    // ---- the set: a desk just ahead of you, the board 4.2 m ahead, facing you
    const w = e.learnWorld();
    const P = new THREE.Vector3(w.player.x, 0, w.player.z);
    const fwd = new THREE.Vector3(w.player.x - w.camera.position.x, 0, w.player.z - w.camera.position.z);
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, 1);
    fwd.normalize();
    const yaw = Math.atan2(fwd.x, fwd.z);
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const root = new THREE.Group();
    root.name = 'class-set';
    const desk = buildSchoolDesk();
    // the chair just ahead of you and a little to the right, so your own body never hides the set
    // (the camera sits behind you); the board beyond it, she stands on its far side
    const D0 = P.clone().addScaledVector(fwd, 1.0).addScaledVector(side, -0.75);
    desk.position.set(D0.x, e.learnFloorY(D0.x, D0.z), D0.z);
    const board = buildWhiteboard();
    const B = P.clone().addScaledVector(fwd, 4.4).addScaledVector(side, -1.5);
    board.group.position.set(B.x, e.learnFloorY(B.x, B.z), B.z);
    board.group.rotation.y = Math.atan2(P.x - B.x, P.z - B.z); // the writing turns to you
    desk.rotation.y = Math.atan2(B.x - D0.x, B.z - D0.z); // the seat faces the board
    root.add(desk, board.group);
    e.learnScene().add(root);
    const boardAt = new THREE.Vector3(B.x, board.group.position.y + 1.35, B.z);
    propsRef.current = { root, board, boardAt };
    board.write(cls.cn, []);
    e.sitOnSpot();

    // ---- she walks over from down the street, to stand beside the board, facing you
    const homeYaw = e.learnPersonYaw(e.learnPersonIndex(TEACHER.spot));
    const stand = B.clone().addScaledVector(side, -1.05).addScaledVector(fwd, -0.35);
    const from = B.clone().addScaledVector(side, -6).addScaledVector(fwd, 4);
    const faceYou = Math.atan2(P.x - stand.x, P.z - stand.z);
    const arrived = e.learnWalkPerson(TEACHER.spot, { x: from.x, z: from.z }, stand.x, stand.z, faceYou);
    const firstTime = !localStorage.getItem(INTRO_KEY);
    await arrived;
    if (abortRef.current) return finish(false, homeYaw);
    setPhase('class');
    const anchor = { spot: TEACHER.spot };

    if (firstTime) {
      localStorage.setItem(INTRO_KEY, '1');
      await subtitle.say(WHO, '', '', "Hi, I'm your teacher. I'll come to you from time to time.", { anchor, ms: 3800 });
      if (abortRef.current) return finish(false, homeYaw);
      await subtitle.say(WHO, '', '', 'Press Z whenever you want a class.', { anchor, ms: 3000 });
      if (abortRef.current) return finish(false, homeYaw);
    }

    // ---- teach: the board fills in one item at a time; each gets her line and a word card
    const items = cls.items.filter((id) => LEX[id]);
    const written: { hz: string; py: string; en: string; ink: 'blue' | 'red' | 'black' }[] = [];
    for (let k = 0; k < items.length; k++) {
      const x = LEX[items[k]];
      setInfo({ cls, step: k + 1, of: items.length });
      written.push({ hz: x.hz, py: x.py, en: x.en.split(/[;(]/)[0].trim(), ink: k === 1 ? 'black' : 'blue' });
      board.write(cls.cn, written);
      await subtitle.say(WHO, x.hz, x.py, x.en, { target: [x.hz], anchor });
      if (abortRef.current) return finish(false, homeYaw);
      // the card: opening it is what teaches; Enter (or Esc) moves on
      phrasebook.markSeen(x.id);
      await new Promise<void>((resolve) => {
        wordCard.show(
          { at: { x: boardAt.x, y: boardAt.y + 0.55, z: boardAt.z } },
          { hz: x.hz, py: x.py, en: x.en, ids: [x.id], ctx: `On the board · ${k + 1} of ${items.length}`, more: x.how ? { note: x.how } : undefined },
          { actions: [{ code: 'Enter', key: 'Enter', label: 'Got it', run: () => undefined }], onClose: () => resolve(), maxDist: 30, closeCodes: ['Escape'] },
        );
      });
      if (abortRef.current) return finish(false, homeYaw);
    }

    // ---- check: one question per item, the format rotating from class to class
    const n = Number(localStorage.getItem(COUNT_KEY) || 0);
    const fmt = formatFor(n, learnSettings.get().audio !== 'off');
    let right = 0;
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
        i = await choice.ask(order.map((id) => ({ label: LEX[id].en.split(/[;(]/)[0].trim(), hz: LEX[id].hz })), 'Space: hear her say it, then pick');
        window.removeEventListener('keydown', onKey, true);
      }
      if (i < 0 || abortRef.current) return finish(false, homeYaw);
      const ok = i === correct;
      phrasebook.review(x.id, ok);
      if (ok) right++;
      await subtitle.say(WHO, ok ? '对！' : `是“${x.hz}”。`, ok ? 'duì!' : `shì “${x.py}”.`, ok ? 'Right!' : `It's ${x.hz}: ${x.en.split(/[;(]/)[0].trim()}.`, { anchor, ms: ok ? 1200 : 2600 });
      if (abortRef.current) return finish(false, homeYaw);
    }
    localStorage.setItem(COUNT_KEY, String(n + 1));
    progression.reward(5 + 5 * right, 'CLASS');
    goals.bump('class');
    await subtitle.say(WHO, '好，下课！', 'hǎo, xià kè!', 'Good. Class is over!', { anchor, target: ['下课'], ms: 2200 });
    return finish(true, homeYaw);
  };

  const finish = async (done: boolean, homeYaw: number) => {
    const e = engine;
    setPhase('leaving');
    wordCard.hide();
    subtitle.clear();
    if (choice.current()) choice.pick(-1);
    learnUi.release('class');
    e?.standUp();
    // she walks back out of shot, then is home at her Maxwell table; the set folds away
    if (e) {
      const w = e.learnWorld();
      const i = e.learnPersonIndex(TEACHER.spot);
      const p = e.learnPersonPos(i);
      if (p) {
        const away = { x: p.x + (p.x - w.player.x) * 1.5, z: p.z + (p.z - w.player.z) * 1.5 };
        await Promise.race([e.learnWalkPerson(TEACHER.spot, null, away.x, away.z, 0), new Promise((r) => setTimeout(r, 4000))]);
      }
      const h = teacherXZ();
      e.learnPlacePerson(TEACHER.spot, h.x, h.z, homeYaw);
    }
    cleanup();
    setPhase('idle');
    setInfo(null);
    return done ? 'done' : 'left';
  };

  // Z: summon. Esc: leave the class.
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      const tg = ev.target as HTMLElement | null;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
      if (ev.metaKey || ev.ctrlKey || ev.repeat) return;
      if (ev.code === 'KeyZ' && phaseRef.current === 'idle' && !learnUi.busy()) {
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
      if (c) gameEvents.emit({ type: 'notify', title: `${WHO} · one-minute class?`, body: `${c.title}: ${c.items.length} words. Press Z when you are ready.`, hanzi: '课' });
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
        return pr ? { desk: Boolean(pr.root.getObjectByName('school-desk')), board: Boolean(pr.root.getObjectByName('whiteboard')) } : null;
      },
      resetIntro: () => localStorage.removeItem(INTRO_KEY),
    };
  });

  // once the class is over the HUD steps aside (the reward and goal notices use the same spot)
  if (phase === 'idle' || phase === 'leaving' || !info) return null;
  return (
    <div id="class-hud" className="fixed top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none select-none zb-ui zb-shadow text-center">
      <div style={{ font: `700 13px ${T.ui}`, color: T.acc }}>
        {WHO} · {info.cls.title}
      </div>
      <div style={{ font: `500 12px ${T.ui}`, color: T.g1, marginTop: 2 }}>
        {phase === 'arriving' ? 'She is on her way…' : info.step ? `${info.step} of ${info.of}` : `${info.of} words today`}
        <span style={{ color: T.g2 }}> · Esc leave</span>
      </div>
    </div>
  );
};
