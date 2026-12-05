import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Star, Volume2 } from 'lucide-react';
import { GameEngine, HudTelemetry } from './game/GameEngine';
import { CHINATOWN_ORIGIN, ChinatownSpot, MAXWELL_CENTER_X, MAXWELL_CENTER_Z, worldToMaxwellLocalXZ } from './game/chinatownGps';
import { MasteryState, VOCAB_LIST, VOCAB_MAP } from './data/vocab';
import { ViceMiniMap } from './components/ViceMiniMap';
import { ViceHud } from './components/ViceHud';
import { ActiveInteraction, GtaTopLeftMenu } from './components/GtaTopLeftMenu';
import { GtaPhone } from './components/GtaPhone';
import { GeminiLiveSession, playMandarinPronunciation } from './services/geminiClient';
import { ChoiceCard } from './components/ChoiceCard';
import { gameEvents } from './game/gameEvents';
import { progression, QUIZZES, QuizDef } from './game/progression';

const STORAGE_KEY = 'zouba_mastery_v3';

type MissionStep = 'walk' | 'greet' | 'run' | 'maxwell' | 'order' | 'shake' | 'car' | 'drive' | 'free';
const MISSION_ORDER: MissionStep[] = ['walk', 'greet', 'run', 'maxwell', 'order', 'shake', 'car', 'drive', 'free'];

/** Tactile 3D sculpted physical keycap (zero flat CSS badges!) */
export const PhysicalKeycap: React.FC<{ label: string }> = ({ label }) => (
  <span
    className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 mx-1 rounded-[4px] text-[11px] font-bold text-zinc-900 align-middle leading-none select-none"
    style={{
      background: 'linear-gradient(180deg, #fafafa 0%, #d4d4d8 100%)',
      boxShadow:
        '0 2px 0 #71717a, 0 3px 5px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.95)',
      border: '1px solid #a1a1aa',
    }}
  >
    {label}
  </span>
);

/**
 * Skeuomorphic Brushed-Chrome & Recessed Carbon Automotive Chronograph Speedometer
 * (Machined metal bezel, radial dial ticks, backlit LCD odometer, glowing pointer, curved glass reflection)
 */
const SkeuomorphicSpeedometer: React.FC<{ speedKmh: number; rpmRatio: number }> = ({
  speedKmh,
  rpmRatio,
}) => {
  const maxSpeed = 160;
  const clamped = Math.min(maxSpeed, Math.max(0, speedKmh));
  const needleDeg = -126 + (clamped / maxSpeed) * 252;
  const gear = speedKmh === 0 ? 'N' : speedKmh < 26 ? '1' : speedKmh < 56 ? '2' : speedKmh < 88 ? '3' : '4';

  const ticks = [];
  for (let i = 0; i <= 32; i++) {
    const frac = i / 32;
    const angle = -126 + frac * 252;
    const isMajor = i % 4 === 0;
    const isRedline = i >= 26;
    const rad = ((angle - 90) * Math.PI) / 180;
    const rOuter = 64;
    const rInner = isMajor ? 54 : 59;
    const x1 = 76 + Math.cos(rad) * rInner;
    const y1 = 76 + Math.sin(rad) * rInner;
    const x2 = 76 + Math.cos(rad) * rOuter;
    const y2 = 76 + Math.sin(rad) * rOuter;

    const labelVal = i * 5;
    const rLabel = 43;
    const lx = 76 + Math.cos(rad) * rLabel;
    const ly = 76 + Math.sin(rad) * rLabel;

    ticks.push(
      <g key={i}>
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={isRedline ? '#ef4444' : isMajor ? '#f4f4f5' : '#71717a'}
          strokeWidth={isMajor ? 2.1 : 1.1}
          strokeLinecap="round"
        />
        {isMajor && (
          <text
            x={lx}
            y={ly + 3}
            textAnchor="middle"
            fill={isRedline ? '#f87171' : '#d4d4d8'}
            fontSize="8.5"
            fontWeight="700"
            fontFamily="ui-sans-serif, -apple-system, sans-serif"
          >
            {labelVal}
          </text>
        )}
      </g>
    );
  }

  return (
    <div
      className="select-none"
      style={{ filter: 'drop-shadow(0 14px 28px rgba(0,0,0,0.82))' }}
    >
      {/* Brushed stainless / gunmetal machined outer bezel */}
      <div
        className="w-[156px] h-[156px] rounded-full p-[6px]"
        style={{
          background:
            'conic-gradient(from 210deg, #52525b, #a1a1aa, #27272a, #71717a, #18181b, #a1a1aa, #52525b)',
          boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.55), 0 2px 6px rgba(0,0,0,0.9)',
        }}
      >
        {/* Inner recessed dial housing */}
        <div
          className="w-full h-full rounded-full relative overflow-hidden flex items-center justify-center"
          style={{
            background: 'radial-gradient(circle at 50% 42%, #181a20 0%, #0b0d11 72%, #050608 100%)',
            boxShadow: 'inset 0 6px 16px rgba(0,0,0,0.95), inset 0 0 0 1.5px rgba(255,255,255,0.08)',
          }}
        >
          <svg viewBox="0 0 152 152" className="w-full h-full">
            {/* Subtle RPM halo ring */}
            <circle
              cx="76"
              cy="76"
              r="66"
              fill="none"
              stroke={rpmRatio > 0.78 ? 'rgba(239,68,68,0.4)' : 'rgba(255,255,255,0.06)'}
              strokeWidth="2"
            />
            {ticks}

            {/* Recessed Backlit LCD Odometer Window */}
            <rect
              x="47"
              y="98"
              width="58"
              height="27"
              rx="4"
              fill="#07090c"
              stroke="#27272a"
              strokeWidth="1.2"
            />
            <text
              x="68"
              y="115"
              textAnchor="middle"
              fill="#f4f4f5"
              fontSize="14"
              fontWeight="700"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              {String(speedKmh).padStart(3, ' ')}
            </text>
            <text
              x="93"
              y="114"
              textAnchor="middle"
              fill="#71717a"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="ui-sans-serif, sans-serif"
            >
              {gear}
            </text>
            <text
              x="76"
              y="134"
              textAnchor="middle"
              fill="#52525b"
              fontSize="6.5"
              fontWeight="700"
              letterSpacing="1.2"
            >
              KM/H
            </text>

            {/* Illuminated Tapered Automotive Pointer Needle */}
            <g
              transform={`translate(76,76) rotate(${needleDeg})`}
              style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.85))' }}
            >
              <polygon points="-2.2,14 -0.7,-57 0.7,-57 2.2,14" fill="#ef4444" />
              <line x1="0" y1="-55" x2="0" y2="-12" stroke="#fecaca" strokeWidth="0.7" />
            </g>

            {/* Machined Brushed-Aluminum Center Cap */}
            <circle cx="76" cy="76" r="8.5" fill="#27272a" stroke="#52525b" strokeWidth="1.2" />
            <circle cx="76" cy="76" r="4.5" fill="#a1a1aa" />
          </svg>

          {/* Curved Sapphire Glass Specular Reflection */}
          <div
            className="pointer-events-none absolute -top-10 -left-6 right-6 h-24 rounded-full opacity-20"
            style={{
              background: 'linear-gradient(180deg, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 100%)',
              transform: 'rotate(-14deg)',
            }}
          />
        </div>
      </div>
    </div>
  );
};

/** Converts ALL-CAPS zone strings to natural Title Case (like GTA V 'South Bridge Rd') */
function toNaturalTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bSt\b/g, 'St')
    .replace(/\bRd\b/g, 'Rd');
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const liveRef = useRef<GeminiLiveSession | null>(null);

  const [telemetry, setTelemetry] = useState<HudTelemetry>({
    x: 0,
    z: 0,
    lat: CHINATOWN_ORIGIN.lat,
    lng: CHINATOWN_ORIGIN.lng,
    yaw: -0.54,
    speedKmh: 0,
    rpmRatio: 0,
    isDriving: false,
    drivingVehicleName: null,
    drivingVehicleId: null,
    isSitting: false,
    cameraMode: 'third-person',
    timeOfDay: 'day',
    tilesLoaded: false,
    nearest: null,
    vehicles: [],
    zoneName: 'MAXWELL · SOUTH BRIDGE RD',
    zoneCn: '麦士威熟食中心 · 桥南路',
  });

  const [mastery, setMastery] = useState<Record<string, MasteryState>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [progressionMode, setProgressionMode] = useState<'free-roam' | 'speak-unlock'>('speak-unlock');
  // Session-only unlocks so every demo run starts locked (speak 走 to walk).
  const [unlocked, setUnlocked] = useState<Record<string, boolean>>({});
  const [quiz, setQuiz] = useState<(QuizDef & { onDone: (ok: boolean) => void }) | null>(null);
  const [bonusMoney, setBonusMoney] = useState(0);
  const [nearPerson, setNearPerson] = useState<string | null>(null);
  const shakeHintShownRef = useRef(false);
  const shakeVariantRef = useRef(0);
  const stepRef = useRef<MissionStep>('walk');
  const doneStepsRef = useRef(new Set<MissionStep>());
  const [activeInteraction, setActiveInteraction] = useState<ActiveInteraction | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [subtitle, setSubtitle] = useState<{ main: string; sub?: string } | null>(null);
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [micVolume, setMicVolume] = useState(0);
  const [showBootHint, setShowBootHint] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setShowBootHint(false), 4500);
    return () => clearTimeout(t);
  }, []);

  const showSubtitle = useCallback((main: string, sub?: string) => {
    setSubtitle({ main, sub });
  }, []);

  useEffect(() => {
    if (!subtitle) return;
    const t = setTimeout(() => setSubtitle(null), 3600);
    return () => clearTimeout(t);
  }, [subtitle]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mastery));
    } catch {
      // ignore
    }
  }, [mastery]);

  const markWord = useCallback((vocabId: string, state: MasteryState) => {
    setMastery((prev) => {
      const order: MasteryState[] = ['unseen', 'taught', 'practiced', 'mastered'];
      const curr = prev[vocabId] || 'unseen';
      if (order.indexOf(state) <= order.indexOf(curr)) return prev;
      return { ...prev, [vocabId]: state };
    });
  }, []);

  const isLearned = useCallback(
    (vocabId: string) => Boolean(mastery[vocabId] && mastery[vocabId] !== 'unseen'),
    [mastery]
  );

  const handleInteractRef = useRef<(spot: ChinatownSpot) => void>(() => {});
  const handleBlockedRef = useRef<(action: 'walk' | 'run' | 'drive') => void>(() => {});

  const openQuiz = (q: QuizDef, onDone: (ok: boolean) => void) => setQuiz({ ...q, onDone });

  const openCarQuiz = (vehicleId: string) => {
    openQuiz(QUIZZES.car(), (ok) => {
      if (ok) {
        progression.correct(20);
        markWord('che', 'practiced');
        engineRef.current?.playSuccessChime();
        engineRef.current?.enterVehicle(vehicleId);
        setUnlocked((u) => ({ ...u, che: true }));
        progression.awardBadge('che');
        if (!completeStepRef.current('car')) {
          gameEvents.emit({ type: 'banner', text: '车', sub: 'chē · car · You got in!', tone: 'success' });
        }
      } else {
        progression.wrong();
      }
    });
  };

  const openPoliceQuiz = () => {
    const q = QUIZZES.police();
    openQuiz(q, (ok) => {
      if (ok) {
        if (q.options[q.correctIndex].hanzi === '对不起') progression.awardBadge('duibuqi');
        progression.correct(25);
        progression.clearStars();
      } else {
        progression.wrong();
        gameEvents.emit({ type: 'taunt', speaker: '警察 Police', text: '你说什么？再说一次！', english: 'What did you say? Say it again!' });
        setTimeout(() => openPoliceQuizRef.current(), 1600);
      }
    });
  };
  const openPoliceQuizRef = useRef(openPoliceQuiz);
  openPoliceQuizRef.current = openPoliceQuiz;

  const npcNearRef = useRef<(spot: ChinatownSpot) => boolean>(() => false);
  npcNearRef.current = (spot: ChinatownSpot) => {
    if (progressionMode !== 'speak-unlock') return true;
    // Busy (card/quiz open, driving, or still frozen before 走): try again later.
    if (activeInteraction || quiz || telemetry.isDriving || !unlocked.zou) return false;
    if (!progression.greetingTaught) {
      progression.greetingTaught = true;
      gameEvents.emit({ type: 'notify', title: `${spot.name} says hi!`, body: 'Learn your first greeting: 你好 nǐ hǎo (hello)', hanzi: '你好' });
      setActiveInteraction({
        entityId: spot.id,
        kind: 'npc',
        name: spot.name,
        cnName: spot.cnName,
        vocabIds: ['nihao'],
        forcedVocabId: 'nihao',
        persona: spot.persona,
      });
    } else {
      engineRef.current?.triggerHandshake(spot.id);
      openQuiz(QUIZZES.greeting(), (ok) => {
        if (ok) {
          progression.correct(20);
          progression.awardBadge('nihao');
          completeStepRef.current('greet');
          gameEvents.emit({ type: 'taunt', speaker: spot.name.replace(/\s*\(.*\)\s*$/, ''), text: '你好你好！不错嘛！', english: 'Hello hello! Not bad!' });
        } else progression.wrong();
      });
    }
    return true;
  };

  // ---------------------------------------------------------------- mission chain
  // 走 -> 你好 -> 跑 -> Maxwell -> 鸡饭 -> 握手 -> 车 -> drive -> free roam.
  // Steps finished early are remembered and skipped, so the player always has exactly one goal.
  const MISSIONS: Record<MissionStep, { text: string; highlight?: string; next: string; how: string; hanzi?: string; passed: string; xp: number; target: () => { x: number; z: number } | null }> = {
    walk: { text: 'Say 走 zǒu to start walking', highlight: '走', next: 'Say 走 to walk', how: 'Hold Space and say 走 zǒu on the card.', hanzi: '走', passed: '走 zǒu · You can walk! (W A S D)', xp: 20, target: () => null },
    greet: { text: 'Meet Uncle Tan at the bus stop and say 你好', highlight: '你好', next: 'Say hello · 你好', how: 'Walk to Uncle Tan (pink ! on the map) and greet him.', hanzi: '你好', passed: '你好 nǐ hǎo · You made a friend!', xp: 30, target: () => engineRef.current?.spotXZ('npc-uncle-tan') ?? null },
    run: { text: 'Hold Shift to learn 跑 pǎo (run)', highlight: 'Shift', next: 'Learn to run · 跑', how: 'Hold Shift while walking and say 跑 pǎo.', hanzi: '跑', passed: '跑 pǎo · You can run!', xp: 20, target: () => ({ x: MAXWELL_CENTER_X, z: MAXWELL_CENTER_Z }) },
    maxwell: { text: 'Run to Maxwell Food Centre · hold Shift to run · 跑', highlight: 'Maxwell Food Centre', next: 'Go to Maxwell Food Centre', how: 'Hold Shift to run · 跑. Let go of Shift to walk.', hanzi: '跑', passed: 'Arrived at Maxwell Food Centre · 麦士威', xp: 30, target: () => ({ x: MAXWELL_CENTER_X, z: MAXWELL_CENTER_Z }) },
    order: { text: 'Order 鸡饭 jīfàn at Tian Tian · walk up and press E', highlight: '鸡饭', next: 'Order chicken rice · 鸡饭', how: 'Find Tian Tian (pink !) and press E to order 鸡饭 jīfàn.', hanzi: '鸡饭', passed: '鸡饭 jīfàn · Chicken rice ordered!', xp: 40, target: () => engineRef.current?.spotXZ('stall-tiantian') ?? null },
    shake: { text: 'Shake hands with a diner · press H · 握手', highlight: '握手', next: 'Shake hands · 握手', how: 'Stand next to someone eating and press H.', hanzi: '握手', passed: '握手 wòshǒu · New friend at Maxwell!', xp: 30, target: () => engineRef.current?.nearestPersonXZ('diner') ?? null },
    car: { text: 'Find a taxi and press F · say or pick 车', highlight: '车', next: 'Find a taxi · 车', how: 'Walk to the nearest car (pink !) and press F.', hanzi: '车', passed: '车 chē · You got in the car!', xp: 40, target: () => { const id = engineRef.current?.nearestVehicleId(); return id ? engineRef.current?.spotXZ(id) ?? null : null; } },
    drive: { text: 'Drive safely to the Buddha Tooth Relic Temple · 小心', highlight: '小心', next: 'Drive safely · 小心', how: 'W to drive, A/D to steer, Space to brake. Mind the people!', hanzi: '小心', passed: 'Arrived safely · 小心 xiǎoxīn', xp: 50, target: () => engineRef.current?.spotXZ('landmark-temple') ?? null },
    free: { text: 'Free roam · E to chat, H to shake hands, explore Chinatown!', next: 'Explore Chinatown', how: 'Talk to people, shake hands and learn more words.', hanzi: '玩', passed: '', xp: 0, target: () => null },
  };

  const setStepRef = useRef<(s: MissionStep, announce?: boolean) => void>(() => {});
  setStepRef.current = (step: MissionStep, announce = true) => {
    stepRef.current = step;
    const m = MISSIONS[step];
    progression.objective(m.text, m.highlight, m.target());
    if (announce) gameEvents.emit({ type: 'notify', title: `NEXT: ${m.next}`, body: m.how, hanzi: m.hanzi });
  };

  /** Mark a step done. Returns true if it was the current step (banner + XP + next goal shown). */
  const completeStepRef = useRef<(s: MissionStep) => boolean>(() => false);
  completeStepRef.current = (step: MissionStep) => {
    if (doneStepsRef.current.has(step)) return false;
    doneStepsRef.current.add(step);
    if (stepRef.current !== step) return false;
    const m = MISSIONS[step];
    engineRef.current?.playSuccessChime();
    progression.missionPassed(m.passed, m.xp);
    let i = MISSION_ORDER.indexOf(step) + 1;
    while (i < MISSION_ORDER.length - 1 && doneStepsRef.current.has(MISSION_ORDER[i])) i++;
    const next = MISSION_ORDER[i];
    // Let the MISSION PASSED banner breathe before the next goal pops in.
    setTimeout(() => setStepRef.current(next), 900);
    return true;
  };

  // Handshake (H): the first one teaches 很高兴认识你, later ones test it (or a time-of-day greeting).
  const handshakeRef = useRef<(who: { name: string; kind: string; id?: string }) => void>(() => {});
  handshakeRef.current = (who) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (quiz || activeInteraction) {
      engine.resolveHandshake(null);
      return;
    }
    if (!progression.handshakeTaught) {
      engine.resolveHandshake(true);
      markWord('woshou', 'practiced');
      progression.teachHandshake(who.name);
      completeStepRef.current('shake');
      return;
    }
    openQuiz(QUIZZES.handshake(who.name, shakeVariantRef.current++), (ok) => {
      engineRef.current?.resolveHandshake(ok);
      if (ok) {
        markWord('woshou', 'practiced');
        progression.handshakeSuccess(who.name);
        progression.awardBadge('woshou');
        completeStepRef.current('shake');
      } else progression.handshakeFail(who.name);
    });
  };

  const nearPersonRef = useRef<(name: string | null) => void>(() => {});
  nearPersonRef.current = (name) => {
    setNearPerson(name);
    if (name && !shakeHintShownRef.current && !activeInteraction && !quiz) {
      shakeHintShownRef.current = true;
      gameEvents.emit({
        type: 'notify',
        title: 'Press H to shake hands · 握手',
        body: 'Stand next to anyone and press H to shake hands. Say the right greeting!',
        hanzi: '握手',
      });
    }
  };

  const pedHitRef = useRef<() => void>(() => {});
  pedHitRef.current = () => {
    progression.pedestrianHit();
    if (!quiz) setTimeout(() => openPoliceQuizRef.current(), 1400);
  };

  handleInteractRef.current = (spot: ChinatownSpot) => {
    if (spot.kind === 'vehicle' && progressionMode === 'speak-unlock' && !unlocked.zou) {
      engineRef.current?.blockedFeedback('drive');
      handleBlockedRef.current('walk');
      return;
    }
    if (spot.kind === 'vehicle' && progressionMode === 'speak-unlock') {
      // Once you've earned 车, just get in (GTA-style); a refresher quiz pops up 1 time in 5.
      if (unlocked.che && Math.random() > 0.2) {
        engineRef.current?.enterVehicle(spot.id);
        return;
      }
      openCarQuiz(spot.id);
      return;
    }
    if (spot.kind === 'vehicle') {
      if (progressionMode === 'free-roam' && isLearned('che')) {
        engineRef.current?.enterVehicle(spot.id);
        return;
      }
    }
    setActiveInteraction({
      entityId: spot.id,
      kind: spot.kind,
      name: spot.name,
      cnName: spot.cnName,
      vocabIds: spot.vocabIds,
      menuVocabIds: spot.menuVocabIds,
      persona: spot.persona,
      colorVocabId: spot.colorVocabId,
    });
  };

  handleBlockedRef.current = (action: 'walk' | 'run' | 'drive') => {
    const mapId = action === 'walk' ? 'zou' : action === 'run' ? 'pao' : 'che';
    const item = VOCAB_MAP[mapId];
    setActiveInteraction({
      entityId: `unlock-${mapId}`,
      kind: action === 'drive' ? 'vehicle' : 'prop',
      name: `Unlock ${item.english}`,
      cnName: `${item.hanzi} (${item.pinyin})`,
      vocabIds: [mapId],
      forcedVocabId: mapId,
    });
  };

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GameEngine(mountRef.current, {
      onTelemetry: setTelemetry,
      onInteractRequest: (spot) => handleInteractRef.current(spot),
      onBlockedAction: (act) => handleBlockedRef.current(act),
      onNpcFirstNear: (spot) => npcNearRef.current(spot),
      onPedestrianHit: () => pedHitRef.current(),
      onHandshakeRequest: (who) => handshakeRef.current(who),
      onNearPersonChange: (name) => nearPersonRef.current(name),
    });
    engineRef.current = engine;
    progression.onLevel = (def) => {
      engine.runSpeedMul = def.runMul;
      engine.carSpeedMul = def.carMul;
      setBonusMoney((m) => m + def.reward);
      engine.playSuccessChime();
    };
    progression.emitAll();
    setStepRef.current('walk', false);
    // Fast first unlock: open the 走 teaching card right away.
    const bootTeach = setTimeout(() => handleBlockedRef.current('walk'), 1500);
    return () => {
      clearTimeout(bootTeach);
      liveRef.current?.stop();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const free = progressionMode === 'free-roam';
    engineRef.current?.setLocks({
      canWalk: free || Boolean(unlocked.zou),
      canRun: free || Boolean(unlocked.pao),
      canDrive: free || Boolean(unlocked.zou),
    });
  }, [progressionMode, unlocked]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    // Any card or quiz freezes movement (and clears held keys, so Shift can't get stuck).
    engine.setInputPaused(Boolean(quiz || activeInteraction));
    if (activeInteraction?.kind === 'npc') engine.engageWith(activeInteraction.entityId);
    else if (!quiz) engine.disengage();
  }, [activeInteraction, quiz]);

  // Dev hook: record gameplay events (window.__ev) for headless checks.
  useEffect(() => {
    const w = window as any;
    w.__ev = [];
    const off = gameEvents.on((e) => {
      w.__ev.push({ t: Math.round(performance.now()), ...e });
      if (w.__ev.length > 400) w.__ev.shift();
    });
    return () => {
      off();
    };
  }, []);

  // Dev hook: simulate a correct utterance / answers headlessly.
  const devRef = useRef({ activeInteraction, quiz, handleCompleteAction: (_i: ActiveInteraction, _v: string) => {} });
  useEffect(() => {
    (window as any).__prog = {
      progression,
      /** Simulate saying the word on the open teaching card correctly. */
      say: (vocabId?: string) => {
        const inter = devRef.current.activeInteraction;
        if (!inter) return 'no card open';
        const v = vocabId || inter.forcedVocabId || inter.vocabIds[0];
        markWord(v, 'practiced');
        devRef.current.handleCompleteAction(inter, v);
        return 'ok ' + v;
      },
      quiz: () => devRef.current.quiz,
      answer: (correct = true) => {
        const q = devRef.current.quiz;
        if (!q) return 'no quiz';
        setQuiz(null);
        q.onDone(correct);
        return 'ok';
      },
      hitPed: () => pedHitRef.current(),
      carQuiz: (id = 'car-blue-taxi') => openCarQuiz(id),
      /** Offer a handshake to the nearest person (same as pressing H). */
      shake: () => engineRef.current?.requestHandshake(),
      /** Put the player next to a person: (index, distance, kind?) */
      near: (i = 0, d = 2, kind?: string) => engineRef.current?.debugPlaceNearPerson(i, d, kind),
      people: () => engineRef.current?.debugPeopleNear(),
      pos: () => engineRef.current?.debugPlayer(),
      getBadges: () => progression.getBadges(),
      step: () => stepRef.current,
    };
  });

  // Arrival checks for the location steps of the mission chain.
  useEffect(() => {
    const step = stepRef.current;
    if (step === 'maxwell' && !telemetry.isDriving) {
      const { lx, lz } = worldToMaxwellLocalXZ(telemetry.x, telemetry.z);
      if (Math.abs(lx) < 15 && Math.abs(lz) < 34) completeStepRef.current('maxwell');
    } else if (step === 'drive' && telemetry.isDriving) {
      const t = engineRef.current?.spotXZ('landmark-temple');
      if (t && Math.hypot(t.x - telemetry.x, t.z - telemetry.z) < 30) completeStepRef.current('drive');
    }
  }, [telemetry.x, telemetry.z, telemetry.isDriving]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setPhoneOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleCompleteAction = (inter: ActiveInteraction, vocabId: string) => {
    const engine = engineRef.current;
    const item = VOCAB_MAP[vocabId];
    setActiveInteraction(null);
    engine?.playSuccessChime();
    progression.correct(25);
    if ((vocabId === 'zou' && !unlocked.zou) || (vocabId === 'pao' && !unlocked.pao)) {
      // Open the engine locks right now (the React effect lands a frame later) so the
      // celebratory voice step below isn't treated as a blocked move.
      engine?.setLocks({
        canWalk: true,
        canRun: vocabId === 'pao' || Boolean(unlocked.pao) || progressionMode === 'free-roam',
        canDrive: true,
      });
    }
    if (vocabId === 'zou' && !unlocked.zou) {
      setUnlocked((u) => ({ ...u, zou: true }));
      progression.awardBadge('zou');
      completeStepRef.current('walk');
    }
    if (vocabId === 'pao' && !unlocked.pao) {
      setUnlocked((u) => ({ ...u, pao: true }));
      progression.awardBadge('pao');
      gameEvents.emit({
        type: 'notify',
        title: '跑 pǎo unlocked · Hold Shift to run',
        body: 'Walking is normal. Hold Shift to run, let go to walk again.',
        hanzi: '跑',
      });
      if (!completeStepRef.current('run')) {
        gameEvents.emit({ type: 'banner', text: 'SUCCESS', sub: '跑 pǎo · Hold Shift to run', tone: 'success' });
      }
    }
    if (inter.kind === 'npc' && vocabId === 'nihao') {
      progression.awardBadge('nihao');
      completeStepRef.current('greet');
    }
    if (inter.kind === 'stall') {
      if (vocabId === 'jifan') {
        progression.awardBadge('jifan');
        completeStepRef.current('order');
      } else if (stepRef.current === 'order') {
        gameEvents.emit({
          type: 'notify',
          title: `Nice! ${item.hanzi} ordered`,
          body: 'Your mission is 鸡饭 jīfàn (chicken rice). Order it at Tian Tian!',
          hanzi: '鸡饭',
        });
      }
    }

    if (inter.kind === 'vehicle') {
      engine?.enterVehicle(inter.entityId);
    } else if (inter.kind === 'seat') {
      engine?.sitOnSpot();
    } else if (inter.kind === 'npc') {
      engine?.triggerHandshake(inter.entityId);
      showSubtitle(`${inter.name}: "${item.hanzi}!" (${item.pinyin})`);
    } else if (inter.kind === 'stall') {
      showSubtitle(`Ordered ${item.english} — ${item.hanzi} (${item.pinyin})`);
    } else {
      if (vocabId === 'zou') engine?.performVoiceStep(false);
      if (vocabId === 'pao') engine?.performVoiceStep(true);
    }
  };

  devRef.current = { activeInteraction, quiz, handleCompleteAction };

  const toggleLiveVoice = async () => {
    if (liveRef.current) {
      liveRef.current.stop();
      liveRef.current = null;
      setLiveStatus('idle');
      setMicVolume(0);
      return;
    }

    const session = new GeminiLiveSession({
      onStatus: setLiveStatus,
      onTranscript: (text) => showSubtitle(text),
      onVolume: setMicVolume,
      onWorldAction: (action, wordHanzi) => {
        const engine = engineRef.current;
        if (!engine) return;
        const found = VOCAB_LIST.find((v) => wordHanzi?.includes(v.hanzi));
        if (found) markWord(found.id, 'practiced');

        if (action === 'walk') {
          markWord('zou', 'practiced');
          engine.performVoiceStep(false);
        } else if (action === 'run') {
          markWord('pao', 'practiced');
          engine.performVoiceStep(true);
        } else if (action === 'sit') {
          markWord('zuo', 'practiced');
          engine.sitOnSpot();
        } else if (action === 'stand') {
          markWord('zhan', 'practiced');
          engine.standUp();
        } else if (action === 'enter_car') {
          markWord('che', 'practiced');
          engine.enterVehicle('car-blue-taxi');
        } else if (action === 'exit_car') {
          engine.exitVehicle();
        } else if (action === 'shake_hands') {
          markWord('woshou', 'practiced');
          engine.triggerHandshake();
        }
        engine.playSuccessChime();
      },
    });

    liveRef.current = session;
    const learnedWords = VOCAB_LIST.filter((v) => isLearned(v.id)).map((v) => v.hanzi);
    await session.start(
      `Player is at ${telemetry.zoneName} in Chinatown, Singapore. Known Mandarin: ${
        learnedWords.join(', ') || 'none yet'
      }.`
    );
  };

  const learnedCount = VOCAB_LIST.filter((v) => isLearned(v.id)).length;
  const masteredCount = VOCAB_LIST.filter((v) => mastery[v.id] === 'mastered').length;
  const fluencyStars = Math.min(5, Math.floor(learnedCount / 4));
  const streetCred = 50 + learnedCount * 25 + masteredCount * 40 + bonusMoney;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black">
      {/* FULL-BLEED 3D CHINATOWN SINGAPORE CANVAS */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* =================================================================
          TOP-LEFT: AUTHENTIC ROCKSTAR GTA V HELP BOX OR TACTILE MENU
          (Zero permanent clutter, zero yellow borders, physical 3D keycaps!)
          ================================================================= */}
      {activeInteraction ? (
        <GtaTopLeftMenu
          interaction={activeInteraction}
          mastery={mastery}
          onMarkWord={markWord}
          onCompleteAction={handleCompleteAction}
          onClose={() => setActiveInteraction(null)}
        />
      ) : (
        <div className="fixed top-[124px] left-4 z-20 max-w-xs space-y-2 pointer-events-auto">
          {telemetry.nearest && !telemetry.isDriving ? (
            <button
              onClick={() => {
                const spot = engineRef.current?.getSpotById(telemetry.nearest!.id);
                if (spot) handleInteractRef.current(spot);
              }}
              className="text-left px-3.5 py-2.5 transition cursor-pointer"
              style={{
                background: 'rgba(10, 12, 16, 0.84)',
                boxShadow: '0 8px 24px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              <div className="text-[13px] font-normal text-zinc-100 leading-relaxed">
                Press
                <PhysicalKeycap
                  label={
                    telemetry.nearest.kind === 'vehicle'
                      ? 'F'
                      : telemetry.nearest.kind === 'seat'
                        ? 'C'
                        : 'E'
                  }
                />
                to{' '}
                {telemetry.nearest.kind === 'vehicle'
                  ? `enter ${telemetry.nearest.name}`
                  : telemetry.nearest.kind === 'stall'
                    ? `order at ${telemetry.nearest.name}`
                    : telemetry.nearest.kind === 'npc'
                      ? `speak with ${telemetry.nearest.name}`
                      : telemetry.nearest.kind === 'seat'
                        ? `sit down`
                        : `inspect ${telemetry.nearest.name}`}
                .
              </div>
            </button>
          ) : null}
          {nearPerson && !telemetry.isDriving && !quiz && (
            <button
              onClick={() => engineRef.current?.requestHandshake()}
              className="block text-left px-3.5 py-2.5 transition cursor-pointer"
              style={{
                background: 'rgba(10, 12, 16, 0.84)',
                boxShadow: '0 8px 24px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              <div className="text-[13px] font-normal text-zinc-100 leading-relaxed">
                Press
                <PhysicalKeycap label="H" />
                to shake hands with {nearPerson} · <span className="font-cn">握手</span>
              </div>
            </button>
          )}
          {telemetry.nearest && !telemetry.isDriving ? null : showBootHint ? (
            <div
              className="px-3.5 py-2.5 text-[12.5px] text-zinc-200 leading-relaxed"
              style={{
                background: 'rgba(10, 12, 16, 0.78)',
                boxShadow: '0 8px 20px rgba(0,0,0,0.55)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              Use <PhysicalKeycap label="W" />
              <PhysicalKeycap label="A" />
              <PhysicalKeycap label="S" />
              <PhysicalKeycap label="D" /> to walk South Bridge Rd, or press{' '}
              <PhysicalKeycap label="Tab" /> for your phone.
            </div>
          ) : null}

          {progressionMode === 'speak-unlock' && !unlocked.zou && (
            <div
              className="px-3.5 py-3 space-y-2"
              style={{
                background: 'rgba(12, 14, 18, 0.88)',
                border: '1px solid rgba(255,255,255,0.12)',
                boxShadow: '0 10px 24px rgba(0,0,0,0.7)',
              }}
            >
              <div className="text-xs text-zinc-100">
                Say <span className="font-cn text-base font-bold text-white">走</span> (zǒu) to unlock walking.
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => playMandarinPronunciation('走', 'zǒu')}
                  className="px-2.5 py-1 bg-white/10 hover:bg-white/15 text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Listen
                </button>
                <button
                  onClick={() => handleBlockedRef.current('walk')}
                  className="px-3 py-1 bg-white text-black text-[11px] font-semibold cursor-pointer"
                >
                  Speak 走
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          TOP-RIGHT: PURE UNDERSTATED GTA V CASH & ACTIVE STARS ONLY
          (Zero logo spam, zero wireframe stars, zero floating yellow buttons!)
          ================================================================= */}
      <div
        className="fixed top-[176px] right-6 z-20 flex flex-col items-end gap-1 pointer-events-none select-none"
        style={{
          zoom: 'var(--hud, 1.35)' as unknown as number,
          textShadow: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 3px 8px rgba(0,0,0,0.85)',
        }}
      >
        {fluencyStars > 0 && (
          <div className="flex items-center gap-1">
            {Array.from({ length: fluencyStars }).map((_, idx) => (
              <Star key={idx} className="w-4 h-4 fill-white text-white" />
            ))}
          </div>
        )}
        <div
          className="text-[26px] font-bold tracking-tight text-[#7cc576] leading-none"
          style={{ fontFamily: '"Oswald", sans-serif' }}
        >
          ${streetCred.toLocaleString()}
        </div>
      </div>

      {/* BOTTOM-CENTER: CLEAN CINEMATIC SUBTITLES */}
      {subtitle && (
        <div
          className="fixed bottom-9 left-1/2 -translate-x-1/2 z-30 max-w-xl text-center pointer-events-none px-4"
          style={{ textShadow: '0 1px 3px #000, 0 2px 10px rgba(0,0,0,0.95)' }}
        >
          <div className="text-[15px] font-medium text-white leading-snug">{subtitle.main}</div>
          {subtitle.sub && <div className="text-xs text-zinc-300 mt-0.5">{subtitle.sub}</div>}
        </div>
      )}

      {/* BOTTOM-LEFT: LIVE SINGAPORE GOOGLE MAPS RADAR */}
      <div className="fixed bottom-4 left-4 z-20">
        <ViceMiniMap telemetry={telemetry} />
      </div>
      <ViceHud />

      {/* =================================================================
          BOTTOM-RIGHT: SKEUOMORPHIC SPEEDOMETER OR SUBTLE GTA STREET NAME
          + HOLSTERED TITANIUM SMARTPHONE PEEKING AT BOTTOM EDGE!
          ================================================================= */}
      {!phoneOpen && (
        <div className="fixed bottom-4 right-5 z-20 flex items-end gap-4" style={{ zoom: 'var(--hud, 1.35)' as unknown as number }}>
          {telemetry.isDriving ? (
            <div className="pointer-events-none">
              <SkeuomorphicSpeedometer
                speedKmh={telemetry.speedKmh}
                rpmRatio={telemetry.rpmRatio}
              />
            </div>
          ) : (
            <div
              className="pointer-events-none text-right pb-1 select-none"
              style={{ textShadow: '0 2px 8px rgba(0,0,0,0.92), 0 1px 2px rgba(0,0,0,0.95)' }}
            >
              <div className="text-[19px] font-semibold tracking-tight text-white/95 leading-snug">
                {toNaturalTitle(telemetry.zoneName)}
              </div>
              <div className="text-[12px] font-cn text-zinc-300/90 tracking-wide">
                {telemetry.zoneCn}
              </div>
            </div>
          )}

          {/* Skeuomorphic Holstered Titanium Smartphone Top Edge — Click or Press [Tab] to Slide Up! */}
          <button
            onClick={() => setPhoneOpen(true)}
            title="Pull out Smartphone (Tab)"
            className="pointer-events-auto group -mb-4 pt-1 cursor-pointer transition-transform duration-200 hover:-translate-y-1.5"
          >
            <div
              className="w-[74px] h-[28px] rounded-t-[16px] p-[3px] transition-shadow"
              style={{
                background: 'linear-gradient(180deg, #71717a 0%, #27272a 100%)',
                boxShadow:
                  liveStatus === 'live'
                    ? '0 -4px 16px rgba(34,197,94,0.5), inset 0 1px 1px rgba(255,255,255,0.5)'
                    : '0 -4px 14px rgba(0,0,0,0.85), inset 0 1px 1px rgba(255,255,255,0.45)',
              }}
            >
              <div className="w-full h-full rounded-t-[13px] bg-[#09090b] flex flex-col items-center justify-center gap-1 relative overflow-hidden">
                <div className="w-6 h-[3px] rounded-full bg-zinc-700" />
                <span className="text-[8px] font-semibold tracking-wider text-zinc-400 group-hover:text-white">
                  {liveStatus === 'live' ? 'LIVE' : 'TAB'}
                </span>
              </div>
            </div>
          </button>
        </div>
      )}

      {quiz && (
        <ChoiceCard
          quiz={quiz}
          onAnswer={(ok) => {
            const done = quiz.onDone;
            setQuiz(null);
            done(ok);
          }}
          onClose={() => {
            setQuiz(null);
            engineRef.current?.resolveHandshake(null);
          }}
        />
      )}

      {/* GTA SMARTPHONE (SKEUOMORPHIC BEZEL, ZERO TYPING BOXES!) */}
      <GtaPhone
        isOpen={phoneOpen}
        onClose={() => setPhoneOpen(false)}
        lat={telemetry.lat}
        lng={telemetry.lng}
        yaw={telemetry.yaw}
        zoneName={telemetry.zoneName}
        zoneCn={telemetry.zoneCn}
        timeOfDay={telemetry.timeOfDay}
        cameraMode={telemetry.cameraMode}
        progressionMode={progressionMode}
        liveStatus={liveStatus}
        micVolume={micVolume}
        mastery={mastery}
        onToggleLive={toggleLiveVoice}
        onToggleTimeOfDay={() => engineRef.current?.toggleTimeOfDay()}
        onToggleCamera={() => engineRef.current?.toggleCameraMode()}
        onToggleProgression={() => {
          const next = progressionMode === 'free-roam' ? 'speak-unlock' : 'free-roam';
          setProgressionMode(next);
          showSubtitle(
            next === 'speak-unlock'
              ? 'Speak-to-Unlock enabled — speak Mandarin to unlock actions.'
              : 'Free Roam enabled.'
          );
        }}
        onFastTravel={(lat, lng, label, targetYaw) => {
          engineRef.current?.teleportToGps(lat, lng, targetYaw);
          showSubtitle(`Arrived at ${toNaturalTitle(label)}.`);
        }}
        onPracticeWord={(vocabId) => {
          const item = VOCAB_MAP[vocabId];
          setPhoneOpen(false);
          setActiveInteraction({
            entityId: `passport-${vocabId}-${Date.now()}`,
            kind: 'prop',
            name: item.english,
            cnName: `${item.hanzi} (${item.pinyin})`,
            vocabIds: [vocabId],
            forcedVocabId: vocabId,
          });
        }}
      />
    </div>
  );
}
