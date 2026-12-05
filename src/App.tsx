import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Star, Volume2 } from 'lucide-react';
import { GameEngine, HudTelemetry } from './game/GameEngine';
import { CHINATOWN_ORIGIN, CHINATOWN_SPOTS, ChinatownSpot, MAXWELL_CENTER_X, MAXWELL_CENTER_Z, localXZToGps } from './game/chinatownGps';
import { MasteryState, VOCAB_LIST, VOCAB_MAP } from './data/vocab';
import { MapBlip, ViceMiniMap } from './components/ViceMiniMap';
import { ViceHud } from './components/ViceHud';
import { BadgesPanel } from './components/BadgesPanel';
import { ActiveInteraction, GTA_FONT, GtaKey, GtaTopLeftMenu, KEY_BLUE, KEY_YELLOW } from './components/GtaTopLeftMenu';
import { GtaPhone } from './components/GtaPhone';
import { GeminiLiveSession, playMandarinPronunciation } from './services/geminiClient';
import { ChoiceCard } from './components/ChoiceCard';
import { gameEvents } from './game/gameEvents';
import { CORE_WORDS, progression, QUIZZES, QuizDef } from './game/progression';
import { HANZI_COLLECTIBLES, HanziCollection } from './game/collectibles';
import { TitleScreen } from './components/TitleScreen';

const STORAGE_KEY = 'zouba_mastery_v3';

/** Errands run by named locals (each teaches one word, then tests it in context). */
type Errand = 'thanks' | 'ask' | 'price' | 'qu' | 'haochi' | 'bye';

/** Something in the world that teaches a word the first time you try it. */
interface Activity {
  id: string;
  hanzi: string;
  key: 'E' | 'F' | 'H' | 'C' | 'Shift';
  /** Named spot that runs it (for the "Press E" invite when you are in reach). */
  spotId?: string;
  /** Another word that has to come first (e.g. say 你好 before an errand). */
  needs?: string;
  who: string;
  where: string | (() => string);
  at: () => { x: number; z: number } | null;
}

/** MISSION PASSED line + XP for each word's first success. */
const PASSED: Record<string, { text: string; xp: number }> = {
  zou: { text: '走 zǒu · You can walk! Go anywhere you like', xp: 20 },
  pao: { text: '跑 pǎo · You can run!', xp: 20 },
  che: { text: '车 chē · You got in the car!', xp: 40 },
  xiache: { text: '下车 xià chē · The driver hops out!', xp: 40 },
  nihao: { text: '你好 nǐ hǎo · You made a friend!', xp: 30 },
  woshou: { text: '握手 wòshǒu · New friend!', xp: 30 },
  jifan: { text: '鸡饭 jīfàn · Chicken rice ordered!', xp: 40 },
  haochi: { text: '好吃 hǎochī · The auntie is so happy!', xp: 40 },
  xiexie: { text: '谢谢 xièxie · Master Wu bows back!', xp: 40 },
  zainali: { text: '在哪里 zài nǎlǐ · They pointed the way!', xp: 40 },
  duoshaoqian: { text: '多少钱 duōshao qián · Bak kwa bought!', xp: 50 },
  qu: { text: '去 qù · Taxi fares unlocked!', xp: 30 },
  zaijian: { text: '再见 zàijiàn · See you soon, Uncle Tan!', xp: 50 },
};

const PASSENGERS = ['An auntie', 'A schoolboy', 'An uncle', 'A tourist', 'A grandma'];

/** Taxi fare destinations (once 去 is learned, passers-by wave you down). */
const FARE_DESTS = [
  { id: 'maxwell', hanzi: '去麦士威', pinyin: 'qù Màishìwēi', name: 'Maxwell Food Centre', spot: null as string | null, x: MAXWELL_CENTER_X, z: MAXWELL_CENTER_Z },
  { id: 'temple', hanzi: '去佛牙寺', pinyin: 'qù Fóyá Sì', name: 'Buddha Tooth Relic Temple', spot: 'landmark-temple', x: 0, z: 0 },
  { id: 'bakkwa', hanzi: '去肉干店', pinyin: 'qù ròugān diàn', name: 'the bak kwa shop', spot: 'npc-bakkwa', x: 0, z: 0 },
  { id: 'pagoda', hanzi: '去宝塔街', pinyin: 'qù Bǎotǎ Jiē', name: 'Pagoda Street', spot: 'landmark-pagoda', x: 0, z: 0 },
  { id: 'smith', hanzi: '去史密斯街', pinyin: 'qù Shǐmìsī Jiē', name: 'Smith Street', spot: 'npc-river-guide', x: 0, z: 0 },
];

/** GTA-style key glyph (shared with the teaching card). */
export const PhysicalKeycap: React.FC<{ label: string }> = ({ label }) => <GtaKey>{label}</GtaKey>;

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

  const telRef = useRef(telemetry);
  telRef.current = telemetry;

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

  const has = (id: string) => progression.hasBadge(id);
  const busy = () => Boolean(quiz || activeInteraction);

  /** A word was learned (or first passed in context): MISSION PASSED banner, chime, XP. */
  const learnedRef = useRef<(vocabId: string) => void>(() => {});
  learnedRef.current = (vocabId) => {
    const p = PASSED[vocabId];
    if (!p) return;
    engineRef.current?.playSuccessChime();
    progression.missionPassed(p.text, p.xp);
  };

  const openCarQuiz = (vehicleId: string) => {
    openQuiz(QUIZZES.car(), (ok) => {
      if (ok) {
        progression.correct(20);
        markWord('che', 'practiced');
        engineRef.current?.playSuccessChime();
        engineRef.current?.enterVehicle(vehicleId);
        setUnlocked((u) => ({ ...u, che: true }));
        if (progression.awardBadge('che')) learnedRef.current('che');
        else gameEvents.emit({ type: 'banner', text: '车', sub: 'chē · car · You got in!', tone: 'success' });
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

  // Walking near a named local no longer pops a card: the top-centre prompt invites you instead.
  const npcNearRef = useRef<(spot: ChinatownSpot) => boolean>(() => false);
  npcNearRef.current = () => true;

  // ---------------------------------------------------------------- open world
  // Only 走 is forced. Every other word is taught the first time you meet the thing that uses it
  // (teaching card first, then a quiz later), in whatever order you wander into them.
  const short = (name: string) => name.replace(/\s*\(.*\)\s*$/, '');
  const ACTIVITIES: Activity[] = [
    { id: 'che', hanzi: '车', key: 'F', who: 'a parked car', where: 'a parked car', at: () => { const id = engineRef.current?.nearestVehicleId(); return id ? engineRef.current?.spotXZ(id) ?? null : null; } },
    { id: 'nihao', hanzi: '你好', key: 'E', who: 'a local', where: () => nearestNpc()?.name ?? 'a friendly local', at: () => nearestNpc()?.p ?? null },
    { id: 'pao', hanzi: '跑', key: 'Shift', who: '', where: 'anywhere (hold Shift while walking)', at: () => null },
    { id: 'woshou', hanzi: '握手', key: 'H', who: 'anyone on the street', where: 'anyone on the street (press H)', at: () => null },
    { id: 'jifan', hanzi: '鸡饭', key: 'E', spotId: 'stall-tiantian', who: 'Tian Tian', where: 'Maxwell Food Centre', at: () => engineRef.current?.spotXZ('stall-tiantian') ?? null },
    { id: 'haochi', hanzi: '好吃', key: 'C', spotId: 'seat-maxwell', who: 'the hawker auntie', where: 'a Maxwell hawker table', at: () => engineRef.current?.spotXZ('seat-maxwell') ?? null },
    { id: 'xiexie', hanzi: '谢谢', key: 'E', spotId: 'npc-master-wu', needs: 'nihao', who: 'Master Wu', where: 'Buddha Tooth Relic Temple', at: () => engineRef.current?.spotXZ('npc-master-wu') ?? null },
    { id: 'duoshaoqian', hanzi: '多少钱', key: 'E', spotId: 'npc-bakkwa', needs: 'nihao', who: 'Uncle Lim', where: 'the bak kwa shop', at: () => engineRef.current?.spotXZ('npc-bakkwa') ?? null },
    { id: 'qu', hanzi: '去', key: 'E', spotId: 'npc-uncle-tan', needs: 'nihao', who: 'Uncle Tan', where: "Uncle Tan's bus stop", at: () => engineRef.current?.spotXZ('npc-uncle-tan') ?? null },
    { id: 'zaijian', hanzi: '再见', key: 'E', spotId: 'npc-uncle-tan', needs: 'qu', who: 'Uncle Tan', where: "Uncle Tan's bus stop", at: () => engineRef.current?.spotXZ('npc-uncle-tan') ?? null },
    { id: 'zainali', hanzi: '在哪里', key: 'H', needs: 'woshou', who: 'a passer-by', where: 'any passer-by (press H, ask for bak kwa)', at: () => null },
    { id: 'xiache', hanzi: '下车', key: 'F', who: 'a driver', where: 'any car in traffic (press F next to it)', at: () => null },
  ];
  const nearestNpc = () => {
    const e = engineRef.current;
    const t = telRef.current;
    if (!e) return null;
    let best: { p: { x: number; z: number }; name: string } | null = null;
    let bd = Infinity;
    for (const s of CHINATOWN_SPOTS) {
      if (s.kind !== 'npc') continue;
      const p = e.spotXZ(s.id);
      if (!p) continue;
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      if (d < bd) {
        bd = d;
        best = { p, name: short(s.name) };
      }
    }
    return best;
  };
  const whereOf = (a: Activity) => (typeof a.where === 'function' ? a.where() : a.where);
  /** Activities you could start right now (not learned yet, prerequisites met). */
  const availableActs = () => (unlocked.zou || progressionMode === 'free-roam' ? ACTIVITIES.filter((a) => !has(a.id) && (!a.needs || has(a.needs))) : []);

  /** Next errand an NPC offers once you can say hello. */
  const errandFor = (spotId: string): Errand | null => {
    if (spotId === 'npc-master-wu' && !has('xiexie')) return 'thanks';
    if (spotId === 'npc-bakkwa' && !has('duoshaoqian')) return 'price';
    if (spotId === 'npc-uncle-tan') {
      if (!has('qu')) return 'qu';
      if (!has('zaijian')) return 'bye';
    }
    return null;
  };

  // Each errand teaches a word on the voice card (hanzi, pinyin, TTS, say it at 70%), then tests it
  // in context with a ChoiceCard. Wrong answers tease, cost 面子 and ask again.
  const lessonRef = useRef<{ entityId: string; onLearned: () => void } | null>(null);
  const taughtRef = useRef(new Set<string>());
  const teachThen = (vocabId: string, name: string, then: () => void) => {
    if (taughtRef.current.has(vocabId)) {
      then();
      return;
    }
    const item = VOCAB_MAP[vocabId];
    const entityId = `mission-${vocabId}`;
    lessonRef.current = {
      entityId,
      onLearned: () => {
        taughtRef.current.add(vocabId);
        then();
      },
    };
    gameEvents.emit({ type: 'notify', title: `New word · ${item.hanzi} ${item.pinyin}`, body: `${item.english}. ${item.singaporeNote}`, hanzi: item.hanzi });
    setActiveInteraction({ entityId, kind: 'prop', name, cnName: `${item.hanzi} (${item.pinyin})`, vocabIds: [vocabId], forcedVocabId: vocabId });
  };

  const missionQuizRef = useRef<(make: () => QuizDef, mission: string, speaker: string, onPass: (q: QuizDef) => void) => void>(() => {});
  missionQuizRef.current = (make, mission, speaker, onPass) => {
    const q = make();
    openQuiz(q, (ok) => {
      if (ok) onPass(q);
      else {
        progression.missionWrong(mission, speaker);
        setTimeout(() => missionQuizRef.current(make, mission, speaker, onPass), 1800);
      }
    });
  };

  /** Start an errand. Returns false if a card or quiz is already open. */
  const errandRef = useRef<(errand: Errand, who?: string) => boolean>(() => false);
  errandRef.current = (errand, who = 'Passer-by') => {
    if (busy()) return false;
    const pass = (vocabId: string, reply: { speaker: string; text: string; english: string }) => {
      markWord(vocabId, 'practiced');
      progression.correct(10);
      gameEvents.emit({ type: 'taunt', ...reply });
      if (progression.awardBadge(vocabId)) learnedRef.current(vocabId);
    };
    const quizThen = (make: () => QuizDef, speaker: string, onPass: (q: QuizDef) => void) =>
      missionQuizRef.current(make, errand, speaker, onPass);
    if (errand === 'thanks') {
      engineRef.current?.triggerHandshake('npc-master-wu');
      teachThen('xiexie', 'Master Wu · Temple volunteer', () =>
        quizThen(QUIZZES.thanks, 'Master Wu', () =>
          pass('xiexie', { speaker: 'Master Wu', text: '不客气！欢迎再来佛牙寺！', english: "You're welcome! Come back to the temple again!" })
        )
      );
    } else if (errand === 'ask') {
      teachThen('zainali', `${who} · Passer-by`, () =>
        quizThen(QUIZZES.ask, who, () =>
          pass('zainali', { speaker: who, text: '肉干？在那边！桥南路，一直走！', english: 'Bak kwa? Over there! Straight up South Bridge Rd!' })
        )
      );
    } else if (errand === 'price') {
      engineRef.current?.triggerHandshake('npc-bakkwa');
      teachThen('duoshaoqian', 'Uncle Lim · Bak kwa shop', () => {
        gameEvents.emit({ type: 'taunt', speaker: 'Uncle Lim', text: '肉干！又香又甜！', english: 'Bak kwa! Smoky and sweet!' });
        quizThen(
          () => {
            const q = QUIZZES.price();
            playMandarinPronunciation(`${q.priceHanzi}块`, undefined);
            return q;
          },
          'Uncle Lim',
          (q) => {
            const price = (q as ReturnType<typeof QUIZZES.price>).price ?? 10;
            progression.spend(price);
            setBonusMoney((m) => m - price);
            pass('duoshaoqian', { speaker: 'Uncle Lim', text: '谢谢！慢慢吃！', english: 'Thank you! Enjoy it slowly!' });
          }
        );
      });
    } else if (errand === 'qu') {
      engineRef.current?.triggerHandshake('npc-uncle-tan');
      teachThen('qu', 'Uncle Tan · Taxi driver · "去哪里?"', () =>
        quizThen(QUIZZES.qu, 'Uncle Tan', () => {
          pass('qu', { speaker: 'Uncle Tan', text: '对！有人叫车，你就载他们去！', english: 'Right! When people wave for a taxi, drive them there!' });
          gameEvents.emit({ type: 'notify', title: 'Taxi fares unlocked · 去 qù', body: 'While you drive, people may wave you down: "去麦士威!" Drive them there for cash.', hanzi: '去' });
        })
      );
    } else if (errand === 'haochi') {
      teachThen('haochi', 'Auntie · Maxwell hawker', () =>
        quizThen(QUIZZES.haochi, 'Auntie', () =>
          pass('haochi', { speaker: 'Auntie', text: '哈哈，谢谢！下次再来！', english: 'Haha, thank you! Come again next time!' })
        )
      );
    } else if (errand === 'bye') {
      engineRef.current?.triggerHandshake('npc-uncle-tan');
      teachThen('zaijian', 'Uncle Tan · Bus stop', () =>
        quizThen(QUIZZES.bye, 'Uncle Tan', () =>
          pass('zaijian', { speaker: 'Uncle Tan', text: '再见！你的中文很棒！', english: 'Goodbye! Your Chinese is great!' })
        )
      );
    } else return false;
    return true;
  };

  /** E on a named local: first one teaches 你好; then their errand; then a 你好 test; then a chat. */
  const greetTestedRef = useRef(new Set<string>());
  const talkToNpc = (spot: ChinatownSpot) => {
    if (busy()) return;
    const who = short(spot.name);
    if (!has('nihao')) {
      gameEvents.emit({ type: 'notify', title: `${who} says hi!`, body: 'Learn your first greeting: 你好 nǐ hǎo (hello)', hanzi: '你好' });
      setActiveInteraction({ entityId: spot.id, kind: 'npc', name: spot.name, cnName: spot.cnName, vocabIds: ['nihao'], forcedVocabId: 'nihao', persona: spot.persona });
      return;
    }
    const errand = errandFor(spot.id);
    if (errand) {
      errandRef.current(errand);
      return;
    }
    if (!greetTestedRef.current.has(spot.id)) {
      greetTestedRef.current.add(spot.id);
      engineRef.current?.triggerHandshake(spot.id);
      openQuiz(QUIZZES.greeting(), (ok) => {
        if (ok) {
          progression.correct(20);
          markWord('nihao', 'practiced');
          gameEvents.emit({ type: 'taunt', speaker: who, text: '你好你好！不错嘛！', english: 'Hello hello! Not bad!' });
        } else {
          greetTestedRef.current.delete(spot.id);
          progression.wrong();
        }
      });
      return;
    }
    setActiveInteraction({ entityId: spot.id, kind: spot.kind, name: spot.name, cnName: spot.cnName, vocabIds: spot.vocabIds, persona: spot.persona });
  };

  // Occupied traffic car: kid-friendly carjack. First time teaches 下车 on the voice card, then always a quiz.
  const carjackRef = useRef<(spot: ChinatownSpot) => void>(() => {});
  carjackRef.current = (spot) => {
    if (busy()) return;
    const driver = spot.driverName || 'The driver';
    teachThen('xiache', `${driver} · In the driver's seat`, () => {
      openQuiz(QUIZZES.carjack(driver), (ok) => {
        const engine = engineRef.current;
        if (ok) {
          markWord('xiache', 'practiced');
          progression.correct(25);
          engine?.enterVehicle(spot.id);
          if (progression.awardBadge('xiache')) learnedRef.current('xiache');
          else gameEvents.emit({ type: 'banner', text: '下车', sub: 'xià chē · The driver hops out!  +25 XP', tone: 'success' });
        } else {
          (engine as any)?.refuseCarjack?.(spot.id);
          progression.missionWrong('carjack', driver);
        }
      });
    });
  };

  // Handshake (H): the first one teaches 很高兴认识你; the next asks for the bak kwa shop (在哪里);
  // later ones test the handshake phrase (or a time-of-day greeting).
  const handshakeRef = useRef<(who: { name: string; kind: string; id?: string }) => void>(() => {});
  handshakeRef.current = (who) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (busy()) {
      engine.resolveHandshake(null);
      return;
    }
    if (!progression.handshakeTaught) {
      engine.resolveHandshake(true);
      markWord('woshou', 'practiced');
      progression.teachHandshake(who.name);
      learnedRef.current('woshou');
      return;
    }
    if (!has('zainali')) {
      // Ask this passer-by where the bak kwa shop is (they turn to face you).
      engine.resolveHandshake(null);
      errandRef.current('ask', who.name);
      return;
    }
    openQuiz(QUIZZES.handshake(who.name, shakeVariantRef.current++), (ok) => {
      engineRef.current?.resolveHandshake(ok);
      if (ok) {
        markWord('woshou', 'practiced');
        progression.handshakeSuccess(who.name);
        progression.awardBadge('woshou');
      } else progression.handshakeFail(who.name);
    });
  };

  const nearPersonRef = useRef<(name: string | null) => void>(() => {});
  nearPersonRef.current = (name) => {
    setNearPerson(name);
    if (name && !shakeHintShownRef.current && !activeInteraction && !quiz && unlocked.zou && !has('woshou')) {
      shakeHintShownRef.current = true;
      gameEvents.emit({
        type: 'notify',
        title: 'Press H to shake hands · 握手',
        body: 'Stand next to anyone and press H to learn 握手. Totally optional!',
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
    if (busy()) return;
    if (spot.kind === 'vehicle' && spot.occupied) {
      carjackRef.current(spot);
      return;
    }
    if (spot.kind === 'vehicle' && progressionMode === 'speak-unlock') {
      if (!has('che')) {
        // First car: learn 车 on the card, then a quick quiz, then you're in.
        teachThen('che', `${short(spot.name)} · 车`, () => openCarQuiz(spot.id));
        return;
      }
      // Once you've earned 车, just get in (GTA-style); a refresher quiz pops up 1 time in 5.
      if (Math.random() > 0.2) engineRef.current?.enterVehicle(spot.id);
      else openCarQuiz(spot.id);
      return;
    }
    if (spot.kind === 'vehicle' && progressionMode === 'free-roam') {
      engineRef.current?.enterVehicle(spot.id);
      return;
    }
    if (spot.kind === 'npc' && progressionMode === 'speak-unlock') {
      talkToNpc(spot);
      return;
    }
    if (spot.kind === 'seat' && !has('haochi') && progressionMode === 'speak-unlock') {
      engineRef.current?.sitOnSpot();
      showSubtitle('You sit down with a plate of 鸡饭… 好香! (smells so good)', 'The auntie comes over: "好吃吗?"');
      setTimeout(() => errandRef.current('haochi'), 1500);
      return;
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
    if (busy()) return;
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
    progression.objective('Say 走 zǒu to start walking', '走', null);
    try {
      const e = engine as any;
      if (e.scene) hanziRef.current = new HanziCollection(e.scene, (x: number, z: number) => (typeof e.floorY === 'function' ? e.floorY(x, z) : 0));
    } catch {
      hanziRef.current = null;
    }
    // Fast first unlock: open the 走 teaching card right away.
    const bootTeach = setTimeout(() => handleBlockedRef.current('walk'), 1500);
    return () => {
      clearTimeout(bootTeach);
      hanziRef.current?.dispose();
      hanziRef.current = null;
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
      /** Open-world state: activities you could start now, words learned, hanzi found, fare. */
      step: () => ({ acts: availableActs().map((a) => a.id), words: CORE_WORDS.filter((id) => progression.hasBadge(id)), hanzi: hanziRef.current?.found.size ?? 0, fare: fareRef.current?.dest.id ?? null, streak: progression.streak }),
      /** Current objective event (text + minimap target). */
      objective: () => gameEvents.latest('objective'),
      /** Unlock walking, running and cars (for jumping straight into later missions). */
      unlock: () => {
        setUnlocked((u) => ({ ...u, zou: true, pao: true, che: true }));
        engineRef.current?.setLocks({ canWalk: true, canRun: true, canDrive: true });
        return 'ok';
      },
      /** Mark words as learned (badges) to test later content: learn('nihao', 'qu'). */
      learn: (...ids: string[]) => {
        ids.forEach((id) => {
          if (id === 'nihao' || id === 'woshou') markWord(id, 'practiced');
          if (id === 'woshou') progression.handshakeTaught = true;
          progression.awardBadge(id);
        });
        return progression.getBadges().map((b) => b.id);
      },
      /** Start a taxi fare right now (must be driving with 去 learned for it to make sense). */
      fare: () => startFareRef.current(),
      /** Teleport onto hidden hanzi i (walk-through pickup). */
      hanzi: (i = 0) => {
        const c = HANZI_COLLECTIBLES[i];
        if (!c) return 'no hanzi ' + i;
        const g = localXZToGps(c.x, c.z);
        engineRef.current?.teleportToGps(g.lat, g.lng);
        return c.hanzi;
      },
      /** Interact with a spot by id (same as walking up and pressing E/F/C). */
      talk: (id: string) => {
        const sp = engineRef.current?.getSpotById(id);
        if (!sp) return 'no spot ' + id;
        handleInteractRef.current(sp);
        return 'ok';
      },
      /** Teleport next to a spot (NPC, seat, car). */
      tp: (id: string, d = 2.5) => {
        const e = engineRef.current;
        const p = e?.spotXZ(id);
        if (!e || !p) return 'no spot ' + id;
        const g = localXZToGps(p.x + d, p.z);
        e.teleportToGps(g.lat, g.lng);
        return 'ok';
      },
      /** Get into the nearest parked car. */
      taxi: () => {
        const e = engineRef.current;
        const id = e?.nearestVehicleId();
        if (e && id) e.enterVehicle(id);
        return id;
      },
      sit: () => {
        const sp = engineRef.current?.getSpotById('seat-maxwell');
        if (sp) handleInteractRef.current(sp);
        return sp ? 'ok' : 'no seat';
      },
      /** Simulate F on an occupied traffic car. */
      carjack: (id = 'car-blue-taxi', driverName = 'Ah Seng') => {
        const sp = engineRef.current?.getSpotById(id);
        if (!sp) return 'no car ' + id;
        handleInteractRef.current({ ...sp, occupied: true, driverName });
        return 'ok';
      },
    };
  });

  // ---------------------------------------------------------------- open-world tick
  // Light GTA-style guide: nearest optional activity (never forced), taxi fares, hidden hanzi.
  const lastObjRef = useRef('');
  const fareRef = useRef<{ dest: (typeof FARE_DESTS)[number]; x: number; z: number; start: number } | null>(null);
  const nextFareAtRef = useRef(0);
  const faresDoneRef = useRef(0);
  const wasDrivingRef = useRef(false);
  const fareXZ = (d: (typeof FARE_DESTS)[number]) => (d.spot ? engineRef.current?.spotXZ(d.spot) ?? null : { x: d.x, z: d.z });

  const startFareRef = useRef<() => boolean>(() => false);
  startFareRef.current = () => {
    const t = telRef.current;
    const options = FARE_DESTS.map((d) => ({ d, p: fareXZ(d) })).filter(
      (o): o is { d: (typeof FARE_DESTS)[number]; p: { x: number; z: number } } => Boolean(o.p) && Math.hypot(o.p!.x - t.x, o.p!.z - t.z) > 70
    );
    if (!options.length) return false;
    const o = options[Math.floor(Math.random() * options.length)];
    fareRef.current = { dest: o.d, x: o.p.x, z: o.p.z, start: performance.now() };
    const passenger = PASSENGERS[Math.floor(Math.random() * PASSENGERS.length)];
    gameEvents.emit({ type: 'taunt', speaker: `${passenger} waves you down`, text: `${o.d.hanzi}！`, english: `${o.d.pinyin} · To ${o.d.name}, please!` });
    gameEvents.emit({ type: 'notify', title: `Taxi fare · ${o.d.hanzi}`, body: `${o.d.pinyin}: "Go to ${o.d.name}". Drive there for cash! (Get out to cancel.)`, hanzi: '去' });
    playMandarinPronunciation(o.d.hanzi, o.d.pinyin);
    return true;
  };

  useEffect(() => {
    const now = performance.now();
    const t = telemetry;
    const engine = engineRef.current;
    if (!engine) return;

    // Taxi fares: once 去 is learned, people sometimes wave you down while you drive.
    if (t.isDriving && !wasDrivingRef.current) nextFareAtRef.current = Math.max(nextFareAtRef.current, now + 9000);
    const fare = fareRef.current;
    if (fare) {
      const d = Math.hypot(fare.x - t.x, fare.z - t.z);
      if (!t.isDriving) {
        fareRef.current = null;
        nextFareAtRef.current = now + 25000;
        gameEvents.emit({ type: 'taunt', speaker: 'Passenger', text: '哎呀，我自己走吧！', english: 'Aiya, I will just walk then!' });
      } else if (d < 24) {
        fareRef.current = null;
        faresDoneRef.current++;
        nextFareAtRef.current = now + 20000;
        const pay = 30 + Math.min(faresDoneRef.current, 5) * 5;
        engine.playSuccessChime();
        progression.reward(pay, 'FARE');
        progression.addXp(15);
        gameEvents.emit({ type: 'banner', text: 'FARE PAID', sub: `${fare.dest.hanzi} · ${fare.dest.name}  +$${pay}`, tone: 'success' });
        gameEvents.emit({ type: 'taunt', speaker: 'Passenger', text: '谢谢司机！开得真好！', english: 'Thank you, driver! Great driving!' });
      } else if (now - fare.start > 150000) {
        fareRef.current = null;
        nextFareAtRef.current = now + 20000;
      }
    } else if (t.isDriving && has('qu') && !busy() && now > nextFareAtRef.current && t.speedKmh > 5) {
      nextFareAtRef.current = now + 6000;
      if (Math.random() < 0.5) startFareRef.current();
    }
    wasDrivingRef.current = t.isDriving;

    // Objective line: a fare if you have one, else the nearest optional activity.
    let text = '';
    let hl: string | undefined;
    const live = fareRef.current;
    if (progressionMode === 'speak-unlock' && !unlocked.zou) {
      text = 'Say 走 zǒu to start walking';
      hl = '走';
    } else if (live) {
      const d = Math.round(Math.hypot(live.x - t.x, live.z - t.z) / 10) * 10;
      text = `Fare: drive to ${live.dest.name} · ${live.dest.hanzi} (${d} m)`;
      hl = live.dest.hanzi;
    } else {
      const acts = availableActs();
      let best: { a: Activity; d: number } | null = null;
      for (const a of acts) {
        const p = a.at();
        if (!p) continue;
        const d = Math.hypot(p.x - t.x, p.z - t.z);
        if (!best || d < best.d) best = { a, d };
      }
      if (best) {
        const m = Math.max(5, Math.round(best.d / 5) * 5);
        text = `Optional: ${best.a.hanzi} at ${whereOf(best.a)} (${m} m)`;
        hl = best.a.hanzi;
      } else if (acts.length) {
        text = `Optional: ${acts[0].hanzi} · ${whereOf(acts[0])}`;
        hl = acts[0].hanzi;
      } else {
        text = `Free roam · find hidden hanzi (${hanziFound}/${HANZI_COLLECTIBLES.length})${has('qu') ? ' · drive taxi fares' : ''}`;
      }
    }
    if (text !== lastObjRef.current) {
      lastObjRef.current = text;
      progression.objective(text, hl, null);
    }
  }, [telemetry]);

  // Hidden hanzi: bob the sprites and pick them up by distance (walking or driving through).
  const hanziRef = useRef<HanziCollection | null>(null);
  const [hanziFound, setHanziFound] = useState(0);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const col = hanziRef.current;
      if (!col) return;
      const t = telRef.current;
      const i = col.update(t.x, t.z, performance.now() / 1000, t.isDriving);
      if (i < 0) return;
      const c = HANZI_COLLECTIBLES[i];
      const n = col.found.size;
      setHanziFound(n);
      engineRef.current?.playSuccessChime();
      playMandarinPronunciation(c.hanzi, c.pinyin);
      progression.reward(15, 'HANZI');
      progression.addXp(10);
      gameEvents.emit({ type: 'banner', text: c.hanzi, sub: `${c.pinyin} · ${c.english}  ·  Hidden hanzi ${n}/${HANZI_COLLECTIBLES.length}`, tone: 'info' });
      gameEvents.emit({ type: 'notify', title: `Hidden hanzi · ${c.hanzi} ${c.pinyin}`, body: `${c.english}. ${c.note}`, hanzi: c.hanzi });
      if (n === HANZI_COLLECTIBLES.length) {
        setTimeout(() => gameEvents.emit({ type: 'banner', text: 'ALL HANZI FOUND', sub: `${HANZI_COLLECTIBLES.map((h) => h.hanzi).join(' ')}  ·  Chinatown explorer!`, tone: 'success' }), 2400);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Words tracker + ACT 1 COMPLETE whenever every core word is learned, in any order.
  const [, setBadgeTick] = useState(0);
  const act1Ref = useRef(false);
  useEffect(() => {
    const off = gameEvents.on((e) => {
      if (e.type !== 'badge') return;
      setBadgeTick((n) => n + 1);
      if (!act1Ref.current && CORE_WORDS.every((id) => progression.hasBadge(id))) {
        act1Ref.current = true;
        setTimeout(() => {
          engineRef.current?.playSuccessChime();
          progression.actComplete('ACT 1');
        }, 2600);
      }
    });
    return () => {
      off();
    };
  }, []);
  const wordsLearned = CORE_WORDS.filter((id) => progression.hasBadge(id)).length;

  // Cash pops (+$20) and combo streaks.
  const [cashPop, setCashPop] = useState<{ amount: number; streak: number; label?: string; key: number } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const off = gameEvents.on((e) => {
      if (e.type !== 'cash') return;
      setBonusMoney((m) => m + e.amount);
      setCashPop((prev) => ({
        amount: prev ? prev.amount + e.amount : e.amount,
        streak: e.streak,
        label: e.label,
        key: (prev?.key ?? 0) + 1,
      }));
      clearTimeout(timer);
      timer = setTimeout(() => setCashPop(null), 2200);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);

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
    const lesson = lessonRef.current;
    if (lesson && inter.entityId === lesson.entityId) {
      // Errand teaching card passed: now test the word in context.
      lessonRef.current = null;
      progression.correct(15);
      setTimeout(lesson.onLearned, 700);
      return;
    }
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
      if (progression.awardBadge('zou')) learnedRef.current('zou');
      setTimeout(
        () =>
          gameEvents.emit({
            type: 'notify',
            title: 'Chinatown is yours · 走吧!',
            body: 'Go anywhere. Hop in a car (F), talk to people (E), shake hands (H), eat at Maxwell. New words pop up as you go.',
            hanzi: '走',
          }),
        1600
      );
    }
    if (vocabId === 'pao' && !unlocked.pao) {
      setUnlocked((u) => ({ ...u, pao: true }));
      gameEvents.emit({
        type: 'notify',
        title: '跑 pǎo unlocked · Hold Shift to run',
        body: 'Walking is normal. Hold Shift to run, let go to walk again.',
        hanzi: '跑',
      });
      if (progression.awardBadge('pao')) learnedRef.current('pao');
      else gameEvents.emit({ type: 'banner', text: 'SUCCESS', sub: '跑 pǎo · Hold Shift to run', tone: 'success' });
    }
    if (inter.kind === 'npc' && vocabId === 'nihao') {
      if (progression.awardBadge('nihao')) learnedRef.current('nihao');
      progression.greetingTaught = true;
    }
    if (inter.kind === 'stall' && vocabId === 'jifan') {
      if (progression.awardBadge('jifan')) learnedRef.current('jifan');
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
      onStatus: (status) => setLiveStatus(status === 'disconnected' ? 'idle' : status),
      onTranscript: (text) => showSubtitle(text),
      onVolume: setMicVolume,
      onToolAction: (vocabId) => {
        const engine = engineRef.current;
        if (!engine) return;
        if (VOCAB_MAP[vocabId]) markWord(vocabId, 'practiced');
        if (vocabId === 'zou') engine.performVoiceStep(false);
        else if (vocabId === 'pao') engine.performVoiceStep(true);
        else if (vocabId === 'zuo') engine.sitOnSpot();
        else if (vocabId === 'zhan') engine.standUp();
        else if (vocabId === 'che' || vocabId === 'kaiche') engine.enterVehicle('car-blue-taxi');
        else if (vocabId === 'woshou') engine.triggerHandshake();
        engine.playSuccessChime();
      },
    });

    liveRef.current = session;
    const learnedWords = VOCAB_LIST.filter((v) => isLearned(v.id)).map((v) => v.hanzi);
    await session.connect(learnedWords, telemetry.zoneName);
  };

  // Top-centre invite: the nearest untried thing within ~12 m ("Press E to learn 你好 from Auntie Ling").
  type Invite = { key: string; hanzi: string; text: string; inReach: boolean; d: number; spotId?: string; onClick: () => void };
  const inviteBox: { best: Invite | null } = { best: null };
  if (engineRef.current && !telemetry.isDriving && !quiz && !activeInteraction && unlocked.zou && progressionMode === 'speak-unlock') {
    const e = engineRef.current;
    const consider = (c: Invite) => {
      if (c.d <= 12 && (!inviteBox.best || c.d < inviteBox.best.d)) inviteBox.best = c;
    };
    const clickSpot = (id: string) => () => {
      const sp = e.getSpotById(id);
      if (sp) handleInteractRef.current(sp);
    };
    for (const a of availableActs()) {
      if (a.key === 'H') {
        if (nearPerson)
          consider({
            key: 'H',
            hanzi: a.hanzi,
            d: 1,
            inReach: true,
            text: a.id === 'zainali' ? `· ask ${nearPerson} where the bak kwa is` : `· shake hands with ${nearPerson}`,
            onClick: () => e.requestHandshake(),
          });
      } else if (a.id === 'che') {
        const id = e.nearestVehicleId();
        const p = id ? e.spotXZ(id) : null;
        if (id && p) {
          const d = Math.hypot(p.x - telemetry.x, p.z - telemetry.z);
          consider({ key: 'F', hanzi: a.hanzi, d, inReach: d < 4.2, spotId: id, text: '· get in the car', onClick: clickSpot(id) });
        }
      } else if (a.id === 'nihao') {
        for (const sp of CHINATOWN_SPOTS) {
          if (sp.kind !== 'npc') continue;
          const p = e.spotXZ(sp.id);
          if (!p) continue;
          const d = Math.hypot(p.x - telemetry.x, p.z - telemetry.z);
          consider({ key: 'E', hanzi: a.hanzi, d, inReach: telemetry.nearest?.id === sp.id, spotId: sp.id, text: `from ${short(sp.name)}`, onClick: clickSpot(sp.id) });
        }
      } else if (a.spotId) {
        const p = e.spotXZ(a.spotId);
        if (!p) continue;
        const d = Math.hypot(p.x - telemetry.x, p.z - telemetry.z);
        const text = a.key === 'C' ? '· sit down and eat' : a.spotId.startsWith('stall') ? `at ${a.who}` : `from ${a.who}`;
        consider({ key: a.key, hanzi: a.hanzi, d, inReach: telemetry.nearest?.id === a.spotId, spotId: a.spotId, text, onClick: clickSpot(a.spotId) });
      }
    }
  }
  // One prompt at a time: a "walk up" invite yields to a direct action you can take right now.
  const inv = inviteBox.best && !inviteBox.best.inReach && telemetry.nearest && !telemetry.isDriving ? null : inviteBox.best;
  const inviteHidesNearest = Boolean(inv && inv.inReach && inv.spotId && telemetry.nearest?.id === inv.spotId);
  const inviteHidesShake = Boolean(inv && inv.key === 'H');

  // Minimap blips for every activity you could start now (hanzi labels; nearest one is bigger).
  const mapBlips: MapBlip[] = [];
  if (engineRef.current) {
    const fare = fareRef.current;
    if (fare) mapBlips.push({ x: fare.x, z: fare.z, label: '$', color: '#7cc576', big: true });
    for (const a of availableActs()) {
      const p = a.at();
      if (p) mapBlips.push({ x: p.x, z: p.z, label: a.hanzi.slice(0, 1), color: '#ff5fa2' });
    }
    if (!fare && mapBlips.length) {
      let bi = 0;
      let bd = Infinity;
      mapBlips.forEach((b, i) => {
        const d = Math.hypot(b.x - telemetry.x, b.z - telemetry.z);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
      mapBlips[bi].big = true;
    }
  }

  const learnedCount = VOCAB_LIST.filter((v) => isLearned(v.id)).length;
  const masteredCount = VOCAB_LIST.filter((v) => mastery[v.id] === 'mastered').length;
  const fluencyStars = Math.min(5, Math.floor(learnedCount / 4));
  const streetCred = 50 + learnedCount * 25 + masteredCount * 40 + bonusMoney;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black">
      {/* FULL-BLEED 3D CHINATOWN SINGAPORE CANVAS */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      <TitleScreen />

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
        <>
        {/* TOP-CENTRE: GTA help box for the nearby action, under the notification slot */}
        {(inv || (telemetry.nearest && !telemetry.isDriving) || (nearPerson && !telemetry.isDriving && !quiz)) && (
          <div
            className="fixed left-1/2 z-30 flex flex-col items-center gap-1.5 pointer-events-auto"
            style={{
              top: 'calc(112px / (var(--hud, 1.35) * 0.9))',
              transform: 'translateX(-50%)',
              zoom: 'calc(var(--hud, 1.35) * 0.9)' as unknown as number,
            }}
          >
            {inv && (
              <button
                onClick={inv.inReach ? inv.onClick : undefined}
                className="px-4 py-2.5 text-[16px] text-white whitespace-nowrap cursor-pointer hover:bg-black"
                style={{ background: 'rgba(0,0,0,0.82)', borderRadius: 2, fontFamily: GTA_FONT, borderBottom: `3px solid ${KEY_YELLOW}` }}
              >
                {inv.inReach ? 'Press' : 'Walk up and press'} <GtaKey>{inv.key}</GtaKey> to learn{' '}
                <span className="font-cn font-bold" style={{ color: KEY_YELLOW }}>{inv.hanzi}</span> {inv.text}
              </button>
            )}
            {telemetry.nearest && !telemetry.isDriving && !inviteHidesNearest ? (
              <button
                onClick={() => {
                  const spot = engineRef.current?.getSpotById(telemetry.nearest!.id);
                  if (spot) handleInteractRef.current(spot);
                }}
                className="px-4 py-2.5 text-[16px] text-white whitespace-nowrap cursor-pointer hover:bg-black"
                style={{ background: 'rgba(0,0,0,0.78)', borderRadius: 2, fontFamily: GTA_FONT }}
              >
                Press <GtaKey>{telemetry.nearest.kind === 'seat' ? 'C' : telemetry.nearest.kind === 'vehicle' ? 'F' : 'E'}</GtaKey>
                {telemetry.nearest.kind === 'vehicle' && (
                  <>
                    or <GtaKey>E</GtaKey>
                  </>
                )}
                {telemetry.nearest.kind === 'vehicle' ? (
                  <>
                    to get in <span style={{ color: KEY_BLUE }}>{telemetry.nearest.name}</span> ·{' '}
                    <span className="font-cn font-bold" style={{ color: KEY_YELLOW }}>车</span>
                  </>
                ) : telemetry.nearest.kind === 'stall' ? (
                  <>
                    to order at <span style={{ color: KEY_BLUE }}>{telemetry.nearest.name}</span>
                  </>
                ) : telemetry.nearest.kind === 'npc' ? (
                  <>
                    to speak with <span style={{ color: KEY_BLUE }}>{telemetry.nearest.name}</span>
                  </>
                ) : telemetry.nearest.kind === 'seat' ? (
                  <>to sit down</>
                ) : (
                  <>
                    to inspect <span style={{ color: KEY_BLUE }}>{telemetry.nearest.name}</span>
                  </>
                )}
              </button>
            ) : null}
            {nearPerson && !telemetry.isDriving && !quiz && !inviteHidesShake && (
              <button
                onClick={() => engineRef.current?.requestHandshake()}
                className="px-4 py-2.5 text-[16px] text-white whitespace-nowrap cursor-pointer hover:bg-black"
                style={{ background: 'rgba(0,0,0,0.78)', borderRadius: 2, fontFamily: GTA_FONT }}
              >
                Press <GtaKey>H</GtaKey> to shake hands with <span style={{ color: KEY_BLUE }}>{nearPerson}</span> ·{' '}
                <span className="font-cn font-bold" style={{ color: KEY_YELLOW }}>握手</span>
              </button>
            )}
          </div>
        )}
        <div
          className="fixed left-4 z-20 max-w-xs space-y-2 pointer-events-auto"
          style={{ top: 'calc((12px + 146px * var(--hud, 1.35)) / (var(--hud, 1.35) * 0.8))', zoom: 'calc(var(--hud, 1.35) * 0.8)' as unknown as number }}
        >
          {telemetry.nearest && !telemetry.isDriving ? null : showBootHint ? (
            <div
              className="px-3.5 py-2.5 text-[13px] text-white leading-relaxed"
              style={{ background: 'rgba(0,0,0,0.78)', borderRadius: 2, fontFamily: GTA_FONT }}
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
              style={{ background: 'rgba(0,0,0,0.78)', borderRadius: 2, fontFamily: GTA_FONT }}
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
        </>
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
        <div className="relative">
          {cashPop && (
            <div
              key={cashPop.key}
              className="absolute right-full top-0 mr-3 flex flex-col items-end leading-none whitespace-nowrap"
              style={{ fontFamily: '"Oswald", sans-serif', animation: 'ow-pop 2.2s ease-out both' }}
            >
              <span className="text-[20px] font-bold text-[#9ff2b0]">+${cashPop.amount}</span>
              {cashPop.streak >= 2 && <span className="text-[11px] font-bold tracking-wide text-[#ffd23f]">COMBO x{cashPop.streak}</span>}
            </div>
          )}
          <div
            className="text-[26px] font-bold tracking-tight text-[#7cc576] leading-none"
            style={{ fontFamily: '"Oswald", sans-serif' }}
          >
            ${streetCred.toLocaleString()}
          </div>
        </div>
        <style>{'@keyframes ow-pop { 0% { opacity: 0; transform: translateY(6px) scale(0.9) } 10% { opacity: 1; transform: none } 80% { opacity: 1 } 100% { opacity: 0; transform: translateY(-6px) } } @media (prefers-reduced-motion: reduce) { [style*="ow-pop"] { animation-duration: 1ms !important } }'}</style>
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
      <div className="fixed bottom-4 left-4 z-20 flex flex-col items-start gap-1.5">
        <div
          className="px-2.5 py-1 flex items-center gap-2 text-[13px] font-bold tracking-wide text-white select-none pointer-events-none"
          style={{ background: 'rgba(0,0,0,0.72)', borderRadius: 2, fontFamily: '"Oswald", sans-serif', zoom: 'var(--hud, 1.35)' as unknown as number }}
        >
          <span>
            WORDS <span className="text-[#ffd23f]">{wordsLearned}</span>/{CORE_WORDS.length}
          </span>
          <span className="text-white/40">·</span>
          <span>
            HANZI <span className="text-[#ffb347]">{hanziFound}</span>/{HANZI_COLLECTIBLES.length}
          </span>
        </div>
        <ViceMiniMap telemetry={telemetry} blips={mapBlips} />
      </div>
      <ViceHud />
      <BadgesPanel />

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
