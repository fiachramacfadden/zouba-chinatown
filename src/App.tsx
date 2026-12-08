import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Star, Volume2 } from 'lucide-react';
import { GameEngine, HudTelemetry } from './game/GameEngine';
import { CHINATOWN_ORIGIN, CHINATOWN_SPOTS, ChinatownSpot, MAXWELL_CENTER_X, MAXWELL_CENTER_Z, localXZToGps, nearestRoadPoint } from './game/chinatownGps';
import { MasteryState, VOCAB_LIST, VOCAB_MAP } from './data/vocab';
import { MapBlip, ViceMiniMap } from './components/ViceMiniMap';
import { LearnUiRoot } from './ui/LearnUiRoot';
import { learnUi } from './ui/learnUi';
import { ClassLayer } from './components/lessons/ClassLayer';
import { approachPoint, nearestPersonGap } from './game/approach';
import { ViceHud } from './components/ViceHud';
import { BadgesPanel } from './components/BadgesPanel';
import { ActiveInteraction, GTA_FONT, GtaKey, GtaTopLeftMenu, KEY_BLUE, KEY_YELLOW } from './components/GtaTopLeftMenu';
import { GtaPhone } from './components/GtaPhone';
import { LearnLayer } from './components/learn/LearnLayer';
import { MissionLayer, type MarkerInfo } from './components/missions/MissionLayer';
import { missions } from './missions/runner';
import { OrderLayer } from './components/food/OrderLayer';
import { orders } from './food/order';
import { maxwellFoodStalls, kopitiamStall, signatureOf, type FoodStall } from './food/stalls';
import { MISSIONS, MISSION_BY_ID } from './missions/content';
import { phrasebook } from './learn/phrasebook';
import { LEX } from './learn/lexicon';
import { learnBus } from './learn/bus';
import { isTaught, quizMissing } from './learn/taught';
import { lessonWords } from './learn/lessonFor';
import { GeminiLiveSession, playMandarinPronunciation } from './services/geminiClient';
import { ChoiceCard } from './components/ChoiceCard';
import { gameEvents } from './game/gameEvents';
import { BADGES, CORE_WORDS, progression, QUIZZES, QuizDef } from './game/progression';
import { HANZI_COLLECTIBLES, HanziCollection } from './game/collectibles';
import { TitleScreen } from './components/TitleScreen';
import { STORY_MISSIONS } from './story/missions';
import { storySpotXZ, SWEE_DOOR, DC1_DOOR, LANTERNS, LANTERN_RIGHT, ROUTE, dc1At, DC1_DOORS_S, DC1_PARTITION_T } from './story/places';
import { DC1_EXIT, DC1_RIGHT_DOOR } from './story/rooms';
import { storyWorld } from './story/world';
import { storyState } from './story/state';
import { interiors } from './interiors';
import { Bubble, ContextBubble } from './components/ContextBubble';
import { ControlsHelp } from './components/ControlsHelp';
import { RadioLayer } from './components/RadioLayer';
import { VehiclePrompt } from './components/VehiclePrompt';
import { LessonsLayer } from './components/lessons/LessonsLayer';
import { lessons } from './lessons/runner';
import { TEACHER } from './lessons/teacher';
import { SHOP_SIGNS } from './game/shophouses';
import { SHOPS } from './game/shopfrontArt';
import {
  DIRECTIONS, Direction, haggleCost, haggleQuiz, listenQuiz, MENU_ITEMS, menuQuiz, OVERHEARD, Overheard,
  signFor, signQuiz, SNUB_LINES, STALL_REFUSE, TONE_PAIRS, toneQuiz, WRONG_DISHES,
} from './game/learning';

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

/** Text messages from friends, in Mandarin only: read them and go there (a hint with pinyin comes later). */
const SMS = [
  { from: '表哥 Cousin', text: '快来麦士威！我请你吃鸡饭！', dest: 'maxwell', hint: 'kuài lái Màishìwēi! Come to Maxwell quick, chicken rice is on me!' },
  { from: '妈妈 Mum', text: '去佛牙寺帮我上香。', dest: 'temple', hint: 'qù Fóyá Sì: go to the Buddha Tooth temple and light incense for me.' },
  { from: '朋友 Friend', text: '我在宝塔街，你来吗？', dest: 'pagoda', hint: "wǒ zài Bǎotǎ Jiē: I'm on Pagoda Street, coming?" },
  { from: '老板 Boss', text: '去肉干店买肉干！', dest: 'bakkwa', hint: 'qù ròugān diàn: go to the bak kwa shop and buy some!' },
];

/**
 * Random texts used to arrive on a timer, often with words nobody had taught yet. Texts now come
 * from the lesson course as errands (src/lessons/errands.ts) once their words are taught; the old
 * ones stay reachable for tests (__prog.sms()).
 */
const SMS_AUTO = false;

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
const SkeuomorphicSpeedometer: React.FC<{ speedKmh: number; rpmRatio: number; gear?: string }> = ({
  speedKmh,
  rpmRatio,
  gear: gearIn,
}) => {
  const maxSpeed = 160;
  const clamped = Math.min(maxSpeed, Math.max(0, speedKmh));
  const needleDeg = -126 + (clamped / maxSpeed) * 252;
  const gear = gearIn ?? (speedKmh === 0 ? 'N' : speedKmh < 26 ? '1' : speedKmh < 56 ? '2' : speedKmh < 88 ? '3' : '4');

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


/** Turn the player to a yaw after a teleport (the same fields the learn-layer debug hooks set). */
function faceYaw(e: GameEngine, yaw: number) {
  const x = e as unknown as { playerYaw: number; camYawOffset: number; cameraInitialized: boolean };
  x.playerYaw = yaw;
  x.camYawOffset = 0;
  x.cameraInitialized = false;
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
  const [quiz, setQuiz] = useState<(QuizDef & { onDone: (ok: boolean, index?: number) => void }) | null>(null);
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
    if (state !== 'unseen' && VOCAB_MAP[vocabId]) phrasebook.markTaughtText(VOCAB_MAP[vocabId].hanzi);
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
  const offerRef = useRef<ReturnType<typeof missions.offerAt>>(null);
  const startMissionRef = useRef<(id: string) => boolean>(() => false);
  const handleBlockedRef = useRef<(action: 'walk' | 'run' | 'drive', autoRecord?: boolean) => void>(() => {});

  // Words taught before this session's phrasebook existed (saved mastery) count as taught.
  useEffect(() => {
    Object.entries(mastery).forEach(([id, st]) => st !== 'unseen' && VOCAB_MAP[id] && phrasebook.markTaughtText(VOCAB_MAP[id].hanzi));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Every quiz goes through here, and through the quiz gate: a quiz whose words have not been
   * taught is never shown. Instead the words are taught (a lesson card), then:
   *  'now'   the quiz follows when the player presses Continue (errands, police, carjack, duels);
   *  'later' the quiz is dropped for now (ambient challenges); onTaught runs.
   */
  const openQuiz = (q: QuizDef, onDone: (ok: boolean, index?: number) => void, mode: 'now' | 'later' = 'now', onTaught?: () => void, present?: () => void) => {
    // present: a side mission shows its own card for the quiz (the gate is the same).
    const show = present ?? (() => setQuiz({ ...q, onDone }));
    const missing = quizMissing(q);
    if (!missing.length) {
      show();
      return true;
    }
    const { words, mark } = lessonWords(missing, q, isTaught);
    mark.forEach((m) => phrasebook.markTaughtText(m));
    missing.forEach((m) => phrasebook.markTaughtText(m));
    learnBus.lesson({
      title: q.title.split(' · ').pop() ?? q.title,
      why: mode === 'now' ? 'Learn this first. The test comes next.' : 'Learn this now. You can be tested on it next time.',
      words,
      then: mode === 'now' ? show : onTaught,
    });
    return false;
  };
  const [lessonOpen, setLessonOpen] = useState(false);
  useEffect(() => learnBus.on((l) => setLessonOpen(Boolean(l))) as unknown as () => void, []);

  const has = (id: string) => progression.hasBadge(id);
  const busy = () => Boolean(quiz || activeInteraction || learnBus.current() || missions.modal || orders.modal || lessons.modal);
  const missionVersion = useSyncExternalStore((f) => missions.subscribe(f) as unknown as () => void, () => missions.version);
  const orderVersion = useSyncExternalStore((f) => orders.subscribe(f) as unknown as () => void, () => orders.version);
  // The lesson course (src/lessons): re-render when a lesson card opens, closes or moves on.
  const lessonsVersion = useSyncExternalStore((f) => lessons.subscribe(f) as unknown as () => void, () => lessons.version);

  /** A word was learned (or first passed in context): MISSION PASSED banner, chime, XP. */
  const learnedRef = useRef<(vocabId: string) => void>(() => {});
  learnedRef.current = (vocabId) => {
    const p = PASSED[vocabId];
    if (!p) return;
    engineRef.current?.playSuccessChime();
    progression.missionPassed(p.text, p.xp);
  };

  const openCarQuiz = (vehicleId: string) => {
    openQuiz({ ...QUIZZES.car(), stakes: 'Wrong: the engine stalls · -$5' }, (ok) => {
      if (ok) {
        progression.correct(20);
        markWord('che', 'practiced');
        engineRef.current?.playSuccessChime();
        engineRef.current?.enterVehicle(vehicleId);
        setUnlocked((u) => ({ ...u, che: true }));
        if (progression.awardBadge('che')) learnedRef.current('che');
        else gameEvents.emit({ type: 'banner', text: '车', sub: 'chē · car · You got in!', tone: 'success' });
      } else {
        // The car won't start for you: find another one (or come back in 20 s).
        punishRef.current({
          speaker: 'The engine',
          line: { text: '咔…咔…咔……', english: '*cough* *splutter* The engine stalls.' },
          cost: 5,
          banner: '熄火',
          sub: 'xīhuǒ · The engine stalls · try another car',
          cool: [`car:${vehicleId}`],
          coolMs: 20000,
        });
      }
    });
  };

  // Police stop: each wrong answer adds a wanted star and a fine. After three tries they write you a ticket.
  const policeTriesRef = useRef(0);
  const openPoliceQuiz = () => {
    const q = { ...QUIZZES.police(), stakes: 'Wrong: +1 wanted star · -$20', timeLimit: 12 };
    openQuiz(q, (ok) => {
      if (ok) {
        policeTriesRef.current = 0;
        if (q.options[q.correctIndex].hanzi === '对不起') progression.awardBadge('duibuqi');
        progression.correct(25);
        progression.clearStars();
      } else {
        const n = ++policeTriesRef.current;
        progression.stars = Math.min(5, progression.stars + 1);
        gameEvents.emit({ type: 'wanted', stars: progression.stars });
        progression.punish({ speaker: '警察 Police', line: { text: '你说什么？再说一次！', english: 'What did you say? Say it again!' }, cost: 20, banner: '警察', sub: 'jǐngchá · +1 wanted star' });
        if (n < 3) setTimeout(() => openPoliceQuizRef.current(), 2200);
        else {
          policeTriesRef.current = 0;
          setTimeout(() => {
            progression.fine(50, 'TICKET');
            gameEvents.emit({ type: 'banner', text: 'TICKET', sub: '罚单 fádān · -$50 · the stars stay on you', tone: 'fail' });
            gameEvents.emit({ type: 'taunt', speaker: '警察 Police', text: '罚单！回去学中文！', english: 'Ticket! Go and study your Chinese!' });
          }, 1800);
        }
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

  // A wrong answer in an errand is not re-asked: the local reacts (walks off, refuses to serve,
  // charges you), and you have to come back later or find someone else. The lesson itself is kept.
  const ERRAND_FAIL: Record<string, { cool: string[]; cost: number; sub: string; refuse?: boolean; snub?: string }> = {
    thanks: { cool: ['spot:npc-master-wu'], cost: 5, sub: 'Master Wu walks off · back in 60s', snub: 'npc-master-wu' },
    price: { cool: ['spot:npc-bakkwa'], cost: 5, sub: "Uncle Lim won't sell to you · 60s", refuse: true, snub: 'npc-bakkwa' },
    qu: { cool: ['spot:npc-uncle-tan'], cost: 10, sub: 'The meter was running! Uncle Tan drives off · 60s', snub: 'npc-uncle-tan' },
    haochi: { cool: ['spot:seat-maxwell', 'spot:stall-tiantian'], cost: 5, sub: 'The auntie takes your plate away · 60s', refuse: true },
    bye: { cool: ['spot:npc-uncle-tan'], cost: 5, sub: 'Uncle Tan turns his back · 60s', snub: 'npc-uncle-tan' },
    ask: { cool: [], cost: 5, sub: 'They walk off · ask someone else' },
  };
  const missionQuizRef = useRef<(make: () => QuizDef, mission: string, speaker: string, onPass: (q: QuizDef) => void) => void>(() => {});
  missionQuizRef.current = (make, mission, speaker, onPass) => {
    const q = make();
    const f = ERRAND_FAIL[mission];
    if (f && !q.stakes) q.stakes = `Wrong: ${f.sub.split(' · ')[0].toLowerCase()} · -$${f.cost} · -面子`;
    openQuiz(q, (ok) => {
      if (ok) onPass(q);
      else {
        const cool = mission === 'ask' ? [`person:${speaker}`] : f?.cool ?? [];
        punishRef.current({
          speaker,
          line: progression.teaseFor(mission),
          cost: f?.cost ?? 5,
          banner: '没面子',
          sub: f?.sub ?? 'Not quite!',
          cool,
          snub: mission === 'ask' ? speaker : f?.snub,
          after: f?.refuse ? () => gameEvents.emit({ type: 'taunt', speaker, ...STALL_REFUSE }) : undefined,
        });
        if (mission === 'haochi') engineRef.current?.standUp();
      }
    });
  };

  // ---------------------------------------------------------------- consequences
  // Cooldowns: an offended local (spot:/person:), a stall that won't serve you, a stalled car, a sign.
  const coolRef = useRef(new Map<string, number>());
  const cool = (key: string, ms = 60000) => coolRef.current.set(key, performance.now() + ms);
  const coolLeft = (key: string) => Math.max(0, Math.ceil(((coolRef.current.get(key) ?? 0) - performance.now()) / 1000));

  /** A failed test: cost, 面子, the local reacts; repeated failures stack (crowd laughs, then a relative or the police). */
  type Punish = {
    speaker: string;
    line: { text: string; english: string };
    cost?: number;
    banner: string;
    sub: string;
    cool?: string[];
    coolMs?: number;
    snub?: number | string;
    after?: () => void;
  };
  const punishRef = useRef<(o: Punish) => number>(() => 0);
  punishRef.current = (o) => {
    const engine = engineRef.current;
    const lvl = progression.punish({ speaker: o.speaker, line: o.line, cost: o.cost, banner: o.banner, sub: o.sub });
    (o.cool ?? []).forEach((k) => cool(k, o.coolMs ?? 60000));
    if (o.snub !== undefined) engine?.learnReact(o.snub, 'snub', 4000);
    if (o.after) setTimeout(o.after, 1500);
    // A run of misses gets help, not public shame or the police: laughter and wanted stars for
    // wrong answers make players stop guessing, which is exactly what a learner needs to do.
    if (lvl === 3) {
      setTimeout(() => {
        gameEvents.emit({ type: 'notify', title: 'Tricky run · 没关系', body: 'Wrong answers cost nothing extra. Press J to review the words you have seen, or Q on anything nearby to see it again.', hanzi: '加油' });
      }, o.after ? 3100 : 1700);
    }
    return lvl;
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
    const left = coolLeft(`spot:${spot.id}`);
    if (left > 0) {
      engineRef.current?.learnReact(spot.id, 'snub', 2500);
      const l = SNUB_LINES[left % SNUB_LINES.length];
      gameEvents.emit({ type: 'taunt', speaker: who, ...l });
      showSubtitle(`${who} is still offended.`, `Come back in ${left}s, or practise with someone else.`);
      return;
    }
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
      openQuiz({ ...QUIZZES.greeting(), stakes: `Wrong: ${who} walks off · -$5 · -面子` }, (ok) => {
        if (ok) {
          progression.correct(20);
          markWord('nihao', 'practiced');
          gameEvents.emit({ type: 'taunt', speaker: who, text: '你好你好！不错嘛！', english: 'Hello hello! Not bad!' });
        } else {
          greetTestedRef.current.delete(spot.id);
          punishRef.current({ speaker: who, line: SNUB_LINES[0], cost: 5, banner: '没面子', sub: `${who} is offended · back in 60s`, cool: [`spot:${spot.id}`], snub: spot.id });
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
      openQuiz({ ...QUIZZES.carjack(driver), stakes: 'Wrong: they lock the doors and drive off · -$10' }, (ok) => {
        const engine = engineRef.current;
        if (ok) {
          markWord('xiache', 'practiced');
          progression.correct(25);
          engine?.enterVehicle(spot.id);
          if (progression.awardBadge('xiache')) learnedRef.current('xiache');
          else gameEvents.emit({ type: 'banner', text: '下车', sub: 'xià chē · The driver hops out!  +25 XP', tone: 'success' });
        } else {
          (engine as any)?.refuseCarjack?.(spot.id);
          punishRef.current({ speaker: driver, line: progression.teaseFor('carjack'), cost: 10, banner: '没面子', sub: `${driver} locks the doors and drives off` });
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
    const left = coolLeft(`person:${who.name}`);
    if (left > 0) {
      engine.resolveHandshake(null);
      engine.learnReact(who.name, 'snub', 2500);
      gameEvents.emit({ type: 'taunt', speaker: who.name, ...SNUB_LINES[left % SNUB_LINES.length] });
      showSubtitle(`${who.name} doesn't want to talk to you right now.`, `Try someone else (or wait ${left}s).`);
      return;
    }
    if (!progression.handshakeTaught) {
      engine.resolveHandshake(true);
      markWord('woshou', 'practiced');
      progression.teachHandshake(who.name);
      phrasebook.markTaughtText('很高兴认识你');
      learnedRef.current('woshou');
      return;
    }
    if (!has('zainali')) {
      // Ask this passer-by where the bak kwa shop is (they turn to face you).
      engine.resolveHandshake(null);
      errandRef.current('ask', who.name);
      return;
    }
    openQuiz({ ...QUIZZES.handshake(who.name, shakeVariantRef.current++), stakes: 'Wrong: left hanging · -$5 · -面子' }, (ok) => {
      engineRef.current?.resolveHandshake(ok);
      if (ok) {
        markWord('woshou', 'practiced');
        progression.handshakeSuccess(who.name);
        progression.awardBadge('woshou');
      } else {
        punishRef.current({ speaker: who.name, line: progression.teaseFor('handshake'), cost: 5, banner: '没面子', sub: `Left hanging! ${who.name} walks off`, cool: [`person:${who.name}`] });
      }
    }, 'later');
    // Not taught yet: you shake hands and learn the greeting instead of being tested on it.
    if (learnBus.current()) engine.resolveHandshake(true);
  };

  const nearPersonRef = useRef<(name: string | null) => void>(() => {});
  nearPersonRef.current = (name) => {
    setNearPerson(name);
    // Never next to a mission start (walking up to 红乐) or during one: the HUD holds a toast behind a
    // mission card and shows it after, so a tip fired here would land in the middle of the chapter.
    const quiet = () => Boolean(activeInteraction || quiz || missions.active || missions.view || offerRef.current || engineRef.current?.storyIsDriving());
    if (name && !shakeHintShownRef.current && !quiet() && unlocked.zou && !has('woshou')) {
      setTimeout(() => {
        if (shakeHintShownRef.current || quiet()) return;
        shakeHintShownRef.current = true;
        gameEvents.emit({
          type: 'notify',
          title: 'Press H to shake hands · 握手',
          body: 'Stand next to anyone and press H to learn 握手. Totally optional!',
          hanzi: '握手',
        });
      }, 1200);
    }
  };

  const pedHitRef = useRef<() => void>(() => {});
  // Hitting people never opens a quiz (no tests while driving): it only adds wanted stars and the police chase.
  // The 对不起 police quiz runs only when you are BUSTED (stopped and boxed in, or caught on foot).
  pedHitRef.current = () => {
    progression.pedestrianHit();
  };

  // Police chase BUSTED: the 对不起 quiz decides between a warning (small fine) and an impounded car.
  const bustedRef = useRef<() => boolean>(() => false);
  bustedRef.current = () => {
    // The police chase mission handles its own stop (下车, then the officer's question).
    if (missions.onBust()) return true;
    if (busy()) return false;
    const q = QUIZZES.police();
    openQuiz(q, (ok) => {
      if (ok) {
        if (q.options[q.correctIndex].hanzi === '对不起') progression.awardBadge('duibuqi');
        progression.correct(25);
      } else {
        progression.wrong();
      }
      engineRef.current?.resolveBusted(ok);
    });
    return true;
  };

  // GTA-style: F/E on ANY vehicle just takes it (door, pull the driver out, drive). No quiz, no card, no gate.
  // The words are taught passively afterwards with a toast and a badge.
  const takeVehicle = (spot: ChinatownSpot) => {
    const engine = engineRef.current;
    if (!engine) return;
    const jacked = Boolean(spot.occupied);
    engine.enterVehicle(spot.id);
    setUnlocked((u) => ({ ...u, che: true }));
    setTimeout(() => {
      if (jacked) {
        markWord('xiache', 'practiced');
        progression.awardBadge('xiache');
        gameEvents.emit({ type: 'notify', title: '下车 xià chē · get out (of the car)', body: 'What you yelled as you pulled the driver out!', hanzi: '下车' });
      } else {
        markWord('che', 'practiced');
        progression.awardBadge('che');
        gameEvents.emit({ type: 'notify', title: '车 chē · car', body: 'You took a 车. 开车 kāichē = to drive.', hanzi: '车' });
      }
    }, 2300);
  };

  handleInteractRef.current = (spot: ChinatownSpot) => {
    if (spot.kind === 'vehicle') {
      takeVehicle(spot);
      return;
    }
    if (busy()) return;
    if (spot.id === TEACHER.spot) {
      // during her class on Z, E at her is not a second lesson
      if (learnUi.claimed('class')) return;
      // 黄老师: a lesson about what you are doing (in person), or a word if one is under way.
      const r = lessons.act ? 'busy' : lessons.startNow();
      if (r === 'busy') showSubtitle(`${TEACHER.cn}: "Finish what you are doing first. I will wait."`, lessons.act ? `${lessons.act.cn} · ${lessons.act.title}` : undefined);
      return;
    }
    if ((spot.kind === 'stall' || spot.kind === 'seat') && coolLeft(`spot:${spot.id}`) > 0) {
      gameEvents.emit({ type: 'taunt', speaker: short(spot.name), ...STALL_REFUSE });
      showSubtitle(`${short(spot.name)} won't serve you.`, `Come back in ${coolLeft(`spot:${spot.id}`)}s.`);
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

  handleBlockedRef.current = (action: 'walk' | 'run' | 'drive', autoRecord?: boolean) => {
    if (busy()) return;
    const mapId = action === 'walk' ? 'zou' : action === 'run' ? 'pao' : 'che';
    const item = VOCAB_MAP[mapId];
    setActiveInteraction({
      entityId: `unlock-${mapId}`,
      kind: action === 'drive' ? 'vehicle' : 'prop',
      name: `Unlock ${item.english}`,
      cnName: '',
      vocabIds: [mapId],
      forcedVocabId: mapId,
      autoRecord,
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
      onBusted: () => bustedRef.current(),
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
    try {
      const e = engine as any;
      if (e.scene) hanziRef.current = new HanziCollection(
          e.scene,
          (x: number, z: number) => (typeof e.floorY === 'function' ? e.floorY(x, z) : 0),
          e.city?.isPointBlocked ? (x: number, z: number) => e.city.isPointBlocked(x, z, 0) : undefined
        );
    } catch {
      hanziRef.current = null;
    }
    // No boot 走 card: the teacher's opening (src/lessons) teaches 走 once, then gets out of the way.
    return () => {
      hanziRef.current?.dispose();
      hanziRef.current = null;
      liveRef.current?.stop();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Nothing is locked behind speaking: you can walk, run and drive from the start. 走 and 跑 are
  // taught by doing them (a passive toast), and the boot 走 card is an invitation, not a gate.
  useEffect(() => {
    engineRef.current?.setLocks({ canWalk: true, canRun: true, canDrive: true });
  }, [progressionMode, unlocked]);

  // Passive lessons for movement: walking away from the boot card teaches 走; running teaches 跑.
  const moveTeachRef = useRef<{ x: number; z: number } | null>(null);
  // On-foot speed from telemetry (m/s, smoothed): walking is ~4.4, running ~8.8.
  const footRef = useRef({ x: 0, z: 0, t: 0, v: 0, fastSince: 0 });
  const footSpeed = (t: HudTelemetry) => {
    const f = footRef.current;
    const now = performance.now();
    const dt = (now - f.t) / 1000;
    if (dt > 0.05) {
      const d = Math.hypot(t.x - f.x, t.z - f.z);
      const v = dt < 1 && d < 10 ? d / dt : 0;
      f.v = f.v * 0.6 + v * 0.4;
      f.x = t.x;
      f.z = t.z;
      f.t = now;
      // Running = a sustained run speed (a teleport is one huge jump, not a run).
      if (v > 6.4 && v < 13) f.fastSince ||= now;
      else f.fastSince = 0;
    }
    return f.fastSince && now - f.fastSince > 600 ? f.v : 0;
  };
  useEffect(() => {
    const t = telemetry;
    if (progressionMode !== 'speak-unlock') return;
    const inter = activeInteraction;
    if (!unlocked.zou) {
      // Measure from where you stand once the world is up; a spawn or teleport resets it.
      const o = moveTeachRef.current;
      if (!t.tilesLoaded || t.isDriving || !o || Math.hypot(t.x - o.x, t.z - o.z) > 12) {
        moveTeachRef.current = { x: t.x, z: t.z };
        return;
      }
      // A new player: 黄老师's opening card is about to teach 走 (walking off it is the proof). Don't
      // teach it here first and then again on her card. Never wait on her for more than 40 s of play.
      const goneAt = (window as unknown as { __zbTitleGoneAt?: number }).__zbTitleGoneAt;
      const waitForTeacher = lessons.openingDue && (goneAt === undefined || performance.now() - goneAt < 40000);
      if (waitForTeacher) {
        moveTeachRef.current = { x: t.x, z: t.z };
        return;
      }
      if (Math.hypot(t.x - o.x, t.z - o.z) > 3 && t.speedKmh > 3) {
        moveTeachRef.current = null;
        if (inter?.entityId === 'unlock-zou') setActiveInteraction(null);
        markWord('zou', 'taught');
        setUnlocked((u) => ({ ...u, zou: true }));
        if (progression.awardBadge('zou')) {
          // The teacher's opening card already taught 走 and 走吧; only a returning player gets this toast.
          if (lessons.act?.id !== 'first-steps') gameEvents.emit({ type: 'notify', title: '走 zǒu · walk', body: "That's what you're doing. 走吧 zǒu ba = let's go! (the name of this game). Hold Shift to run.", hanzi: '走' });
          progression.addXp(10);
        }
      }
    } else if (!unlocked.pao && !t.isDriving && !t.isSitting && !inter && footSpeed(t) > 6.4) {
      markWord('pao', 'taught');
      setUnlocked((u) => ({ ...u, pao: true }));
      if (progression.awardBadge('pao')) {
        gameEvents.emit({ type: 'notify', title: '跑 pǎo · run', body: '足 on the left is a foot: legs at work. Let go of Shift to 走 again.', hanzi: '跑' });
        progression.addXp(10);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telemetry]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    // Any card or quiz freezes movement (and clears held keys, so Shift can't get stuck). The 走
    // invitation and the lesson card do not: you can always just walk off.
    engine.setInputPaused(Boolean(quiz || missions.modal || orders.modal || lessons.modal || (activeInteraction && !activeInteraction.entityId.startsWith('unlock-'))));
    const mnpc = missions.modal && missions.active?.startSpot.startsWith('npc-') && !telRef.current.isDriving ? missions.active.startSpot : null;
    const lnpc = lessons.engaged && !telRef.current.isDriving ? lessons.engaged : null;
    if (activeInteraction?.kind === 'npc') engine.engageWith(activeInteraction.entityId);
    else if (mnpc) engine.engageWith(mnpc);
    else if (lnpc) engine.engageWith(lnpc);
    else if (!quiz) engine.disengage();
  }, [activeInteraction, quiz, missionVersion, orderVersion, lessonsVersion]);

  // ---------------------------------------------------------------- the lesson course (src/lessons)
  // 黄老师's lessons, the walking tour and errands. Every ask goes through openQuiz (the quiz gate).
  const lessonBusyRef = useRef<() => boolean>(() => false);
  lessonBusyRef.current = () => Boolean(quiz || activeInteraction || learnBus.current() || missions.modal || orders.modal || phoneOpen);
  useEffect(() => {
    lessons.setHost({
      tel: () => {
        const t = telRef.current;
        return { x: t.x, z: t.z, speedKmh: t.speedKmh, isDriving: t.isDriving };
      },
      spotXZ: (id) => engineRef.current?.spotXZ(id) ?? null,
      gate: (q, present) => missionGateRef.current(q, present),
      play: (hz, py) => void playMandarinPronunciation(hz, py)?.catch?.(() => undefined),
      chime: () => engineRef.current?.playSuccessChime(),
      missionCompleted: (id) => missions.completed(id),
      missionRunning: () => Boolean(missions.active),
      ensureBadges: (ids) => ids.forEach((id) => progression.hasBadge(id) || progression.awardBadge(id)),
      reward: (cash, label, xp) => {
        progression.reward(cash, label);
        progression.addXp(xp);
      },
      engage: () => undefined,
      busy: () => lessonBusyRef.current(),
      near: (r) => {
        const e = engineRef.current;
        const t = telRef.current;
        if (!e) return [];
        const out: { id: string; d: number }[] = [];
        for (const sp of CHINATOWN_SPOTS) {
          const p = e.spotXZ(sp.id);
          const d = p ? Math.hypot(p.x - t.x, p.z - t.z) : Infinity;
          if (d < r) out.push({ id: sp.id, d });
        }
        return out.sort((a, b) => a.d - b.d);
      },
      stars: () => progression.stars,
    });
  }, []);


  // ---------------------------------------------------------------- side missions (src/missions)
  // Optional story beats that use taught words: start at a yellow ◆ marker with E. Every ask goes
  // through openQuiz (the quiz gate); the mission card presents it.
  const missionGateRef = useRef<(q: QuizDef, present: () => void) => void>(() => {});
  missionGateRef.current = (q, present) => {
    openQuiz(q, () => undefined, 'now', undefined, present);
  };
  const missionDbgRef = useRef({ copNear: false });
  useEffect(() => {
    missions.setHost({
      tel: () => {
        const t = telRef.current;
        return { x: t.x, z: t.z, yaw: t.yaw, speedKmh: t.speedKmh, isDriving: t.isDriving, drivingVehicleId: t.drivingVehicleId };
      },
      spotXZ: (id) => storySpotXZ(id) ?? engineRef.current?.spotXZ(id) ?? null,
      gate: (q, present) => missionGateRef.current(q, present),
      play: (hz, py) => void playMandarinPronunciation(hz, py)?.catch?.(() => undefined),
      chime: () => engineRef.current?.playSuccessChime(),
      fare: (dest, done) => startFareRef.current(dest, done),
      follow: (id) => void engineRef.current?.missionFollow(id),
      policeNear: (r) => missionDbgRef.current.copNear || Boolean(engineRef.current?.missionPoliceNear(r)),
      wanted: (n, why) => void engineRef.current?.missionWanted(n, why),
      stars: () => progression.stars,
      stopCar: () => engineRef.current?.learnStallCar(),
      resolveBusted: (ok) => {
        const e = engineRef.current;
        if (!e) return;
        if ((e.debugChaos() as { state?: string }).state === 'busted') e.resolveBusted(ok);
        else if (progression.stars > 0) progression.clearStars();
      },
      react: (t, mood, ms) => engineRef.current?.learnReact(t, mood, ms),
      nearCar: () => {
        const e = engineRef.current;
        const id = e?.nearestVehicleId();
        return e && id && id !== 'car-swee-van' ? e.spotXZ(id) : null;
      },
      groundY: (x, z) => engineRef.current?.storyGroundY(x, z) ?? 0,
      clear: (p, r = 1.2) => engineRef.current?.storyClearPoint(p.x, p.z, r) ?? p,
    });
  }, []);
  startMissionRef.current = (id) => {
    if (busy() || !missions.start(id)) return false;
    engineRef.current?.playSuccessChime();
    return true;
  };
  // ---------------------------------------------------------------- the 红乐 storyline (src/story)
  // Props go into the world once its people and cars are in; a story room is never a trap (outside a
  // story mission you are walked back out to its door); jump into any chapter with __prog.story(n) or ?story=n.
  const storyJumpRef = useRef<(n: number) => string>(() => 'not ready');
  storyJumpRef.current = (n: number) => {
    const e = engineRef.current;
    const m = STORY_MISSIONS[n - 1];
    if (!e || !m) return `no chapter ${n}`;
    if (missions.active) missions.quit();
    setUnlocked((u) => ({ ...u, zou: true, pao: true, che: true }));
    e.setLocks({ canWalk: true, canRun: true, canDrive: true });
    // the basics and the earlier chapters, as if played (every chapter's needs, and what each taught)
    const needs = new Set(['zou', 'nihao', 'zaijian', 'jifan', 'diancai', ...STORY_MISSIONS.slice(0, n).flatMap((x) => x.needs), ...STORY_MISSIONS.slice(0, n - 1).map((x) => x.reward.badge)]);
    for (const b of needs) if (BADGES[b]) progression.awardBadge(b);
    for (const id of needs) if (LEX[id]) phrasebook.markSeen(id);
    for (const x of STORY_MISSIONS.slice(0, n - 1)) [...x.teach, ...(x.uses ?? [])].forEach((id) => phrasebook.markSeen(id));
    if (n > 1) storyState.markNotice();
    // In front of the person you meet (you see their face), a little off square so your back does not
    // hide them, never inside anyone. A car or a door: a clear point beside it, facing it.
    const ap = approachPoint(e, m.startSpot, 2.2);
    const p = storySpotXZ(m.startSpot) ?? e.spotXZ(m.startSpot);
    if (ap) {
      const g = localXZToGps(ap.x, ap.z);
      e.teleportToGps(g.lat, g.lng);
      faceYaw(e, ap.yaw + 0.35);
    } else if (p) {
      const q = e.storyClearPoint(p.x + (m.startSpot.startsWith('car-') ? 2.6 : 2.2), p.z, 1.2);
      const g = localXZToGps(q.x, q.z);
      e.teleportToGps(g.lat, g.lng);
      faceYaw(e, Math.atan2(p.x - q.x, p.z - q.z) + 0.35);
    }
    setTimeout(() => startMissionRef.current(m.id), 700);
    return m.id;
  };
  useEffect(() => {
    const want = Number(new URLSearchParams(window.location.search).get('story') || 0);
    let jumped = !want;
    const t = setInterval(() => {
      const e = engineRef.current;
      if (!e) return;
      if (!e.storySpotMesh('car-swee-van')) return; // people and cars are not in yet
      storyWorld.attach(e);
      if (!jumped && !busy()) {
        jumped = true;
        storyJumpRef.current(want);
      }
      // never stuck in a sealed story room
      // the sealed story rooms belong to the chapter that takes you up there (3: the office, 6: DC1); anyone
      // else who ends up inside the footprint (a car nosed into the tower) is put back on the street
      const room = interiors.current();
      const owner = room === 'megaswee' ? 'hongle3' : room === 'swee-dc1' ? 'hongle6' : null;
      if (owner && missions.active?.id !== owner) {
        const d = room === 'megaswee' ? SWEE_DOOR : DC1_DOOR;
        const r = nearestRoadPoint(d.x, d.z, 30);
        if (e.storyIsDriving() && r) e.storyWarpVehicle(r.x, r.z);
        else storyWorld.teleport(d, d.yaw + Math.PI);
      }
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // E at a mission marker starts it (before the engine sees E: a parked car or a stall would take it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyE' || e.repeat || e.metaKey || e.ctrlKey) return;
      const o = offerRef.current;
      if (!o || missions.active) return;
      if (!startMissionRef.current(o.m.id)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // ---------------------------------------------------------------- ordering food (src/food)
  // Every open Maxwell stall and every kopitiam: E at the counter opens the order card.
  const kopitiamRef = useRef<{ n: number; list: FoodStall[] }>({ n: -1, list: [] });
  const foodStalls = (): FoodStall[] => {
    const k = kopitiamRef.current;
    if (k.n !== SHOP_SIGNS.length) {
      k.n = SHOP_SIGNS.length;
      k.list = SHOP_SIGNS.flatMap((sg, i) => (SHOPS[sg.shop]?.front === 'kopitiam' ? [kopitiamStall(i, sg, SHOPS[sg.shop])] : []));
    }
    return [...maxwellFoodStalls(), ...k.list];
  };
  /** The counter you are standing at: Maxwell stalls from the aisle in front, kopitiams under their sign. */
  const nearestFood = (): { s: FoodStall; d: number } | null => {
    const t = telRef.current;
    if (t.isDriving) return null;
    let best: { s: FoodStall; d: number } | null = null;
    for (const s of foodStalls()) {
      const dx = t.x - s.x;
      const dz = t.z - s.z;
      const d = Math.hypot(dx, dz);
      const kopi = s.cuisine === 'kopitiam';
      if (d > (kopi ? 3.2 : 1.9)) continue;
      // in the aisle, not behind the counter: along the outward normal no further back than the counter
      if (!kopi && dx * s.nx + dz * s.nz < -0.9) continue;
      if (!best || d < best.d) best = { s, d };
    }
    return best;
  };
  const SPOT_FOOD: Record<string, string> = { 'stall-tiantian': 'tiantian', 'stall-roast': 'roast', 'stall-kopi': 'kopi' };
  const foodById = (id: string) => foodStalls().find((s) => s.id === (SPOT_FOOD[id] ?? id));
  const foodRef = useRef<FoodStall | null>(null);
  const openFoodRef = useRef<(s: FoodStall) => boolean>(() => false);
  openFoodRef.current = (s) => {
    // A mission's own E (pay, wave) must never also open a stall menu underneath it.
    if (busy() || missions.active) return false;
    const spotId = Object.keys(SPOT_FOOD).find((k) => SPOT_FOOD[k] === s.id);
    const left = coolLeft(spotId ? `spot:${spotId}` : `food:${s.id}`);
    if (left > 0) {
      gameEvents.emit({ type: 'taunt', speaker: s.en, ...STALL_REFUSE });
      return false;
    }
    return orders.open(s);
  };
  const cashRef = useRef(0);
  useEffect(() => {
    orders.setHost({
      gate: (q, present) => missionGateRef.current(q, present),
      isTaught,
      teach: (id) => phrasebook.markSeen(id),
      play: (hz, py) => void playMandarinPronunciation(hz, py)?.catch?.(() => undefined),
      chime: () => engineRef.current?.playSuccessChime(),
      money: () => cashRef.current,
      pay: (cents) => {
        const paid = Math.min(cents, Math.max(0, Math.round(cashRef.current * 100)));
        if (paid > 0) {
          progression.money -= paid / 100;
          gameEvents.emit({ type: 'cash', amount: -paid / 100, streak: 0, label: '付钱' });
        }
        return paid;
      },
      energy: (delta) => {
        const before = progression.qi;
        progression.qi = Math.max(0, Math.min(1, progression.qi + delta));
        progression.emitStats();
        return progression.qi - before;
      },
      xp: (n) => progression.addXp(n),
      cash: (amount, label) => progression.reward(amount, label),
      count: (key) => phrasebook.missionCount(key),
      bump: (key) => {
        phrasebook.bumpMission(key);
        return phrasebook.missionCount(key);
      },
      served: (s, dish) => {
        // Ordering Tian Tian's chicken rice counts as learning 鸡饭 (the old teaching card's badge).
        if (s.id === 'tiantian' && (dish === 'hainanjifan' || dish === 'jifan') && progression.awardBadge('jifan')) {
          markWord('jifan', 'practiced');
          learnedRef.current('jifan');
        }
      },
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyE' || e.repeat || e.metaKey || e.ctrlKey || orders.modal || missions.active) return;
      const s = foodRef.current;
      if (!s || offerRef.current) return;
      if (!openFoodRef.current(s)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // 走 learned through the teacher's opening (or any other path): the world opens up the same way.
  useEffect(() => {
    if (!unlocked.zou && has('zou')) setUnlocked((u) => ({ ...u, zou: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progression.badges.length]);
  // A mission unlocks as the story goes: announce it once, with its marker on the map.
  useEffect(() => {
    if (!unlocked.zou) return;
    const fresh = missions.freshlyUnlocked(has);
    // never over a running mission (its word cards sit where the toast would): wait until it is over
    const announce = (m: (typeof fresh)[number]) => {
      if (missions.active || missions.view) return void setTimeout(() => announce(m), 4000);
      gameEvents.emit({ type: 'notify', title: m.story ? `Story · 红乐 chapter ${m.story} · ${m.cn} ${m.title}` : `New side mission · ${m.cn} ${m.title}`, body: `${m.blurb} Find the yellow ◆ ${m.glyph} on your map and press E.`, hanzi: m.glyph });
    };
    fresh.forEach((m, i) => setTimeout(() => announce(m), 3500 + i * 4000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked.zou, progression.badges.length]);
  const missionMarkers = useCallback((): MarkerInfo[] => {
    const e = engineRef.current;
    if (!e || missions.active) return [];
    const out: MarkerInfo[] = [];
    for (const m of missions.available((id) => progression.hasBadge(id))) {
      const p = storySpotXZ(m.startSpot) ?? e.spotXZ(m.startSpot);
      if (p) out.push({ id: m.id, glyph: m.glyph, cn: m.cn, title: m.title, x: p.x, y: m.startSpot.startsWith('car-') ? 2.2 : m.startSpot.startsWith('stall-') ? 3.3 : 2.75, z: p.z, done: missions.completed(m.id) > 0 });
    }
    return out;
  }, []);
  const playerXZ = useCallback(() => ({ x: telRef.current.x, z: telRef.current.z }), []);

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
      /** The lesson course (src/lessons): see window.__lessons in LessonsLayer. */
      get lessons() {
        return (window as any).__lessons;
      },
      /** World labels (src/components/learn): target(), look(on). */
      get labels() {
        return (window as any).__learn;
      },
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
      /** Stand in front of a person (by spot id or name), facing them, with room. */
      tpFront: (id: string) => {
        const e = engineRef.current;
        const ap = e ? approachPoint(e, id) : null;
        if (!e || !ap) return 'no person ' + id;
        const g = localXZToGps(ap.x, ap.z);
        e.teleportToGps(g.lat, g.lng);
        faceYaw(e, ap.yaw);
        return 'ok';
      },
      /** Distance from the player to the nearest person (m). */
      gap: () => (engineRef.current ? nearestPersonGap(engineRef.current) : null),
      tp: (id: string, d = 2.5) => {
        const e = engineRef.current;
        const p = e?.spotXZ(id);
        if (!e || !p) return 'no spot ' + id;
        const g = localXZToGps(p.x + d, p.z);
        e.teleportToGps(g.lat, g.lng);
        return 'ok';
      },
      /** Teleport to a point in the local frame (lesson task targets: __prog.lessons.target()). */
      tpXZ: (x: number, z: number) => {
        const g = localXZToGps(x, z);
        engineRef.current?.teleportToGps(g.lat, g.lng);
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
      /** Current contextual prompt (world bubble), and pressing its R / G action. */
      bubble: () => {
        const c = ctxRef.current;
        const vp = c ? null : engineRef.current?.vehiclePrompt();
        if (vp) return { id: `vehicle-${vp.kind}`, title: vp.what, muted: undefined, lines: [`F ${vp.verb} ${vp.cn}`], r: false, g: false };
        return c ? { id: c.bubble.id, title: c.bubble.title, muted: c.bubble.muted, lines: c.bubble.lines.map((l) => `${l.key} ${l.verb} ${l.hanzi ?? ''} ${l.rest ?? ''}`.trim()), r: Boolean(c.r), g: Boolean(c.g) } : null;
      },
      r: () => (ctxRef.current?.r ? (ctxRef.current.r(), 'ok') : 'no r'),
      g: () => (ctxRef.current?.g ? (ctxRef.current.g(), 'ok') : 'no g'),
      /** Cooldowns (offended locals, stalls, cars, signs): list, or clear them all. */
      cools: () => Object.fromEntries([...coolRef.current.keys()].map((k) => [k, coolLeft(k)]).filter(([, v]) => (v as number) > 0)),
      clearCools: () => {
        coolRef.current.clear();
        shoutNextAtRef.current = 0;
        return 'ok';
      },
      /** Fail the open speaking test (as if all tries missed). */
      failSay: () => {
        const t = devRef.current.activeInteraction?.test;
        if (!t) return 'no test';
        t.onFail();
        return 'ok';
      },
      /** Stand in front of a readable shop sign (optionally of a kind, e.g. 'souvenir'). */
      sign: (kind?: string, nth = 0) => {
        // Souvenir shops haggle without a readable Chinese sign (most only have English boards).
        const list = SHOP_SIGNS.map((s, k) => ({ s, k })).filter(({ s }) => (kind === 'souvenir' ? SHOPS[s.shop].kind === 'souvenir' : signFor(s.shop) && (!kind || SHOPS[s.shop].kind === kind)));
        const it = list[nth];
        if (!it) return 'no sign';
        const g = localXZToGps(it.s.x + it.s.nx * 2.2, it.s.z + it.s.nz * 2.2);
        engineRef.current?.teleportToGps(g.lat, g.lng);
        return `${SHOPS[it.s.shop].kind} ${SHOPS[it.s.shop].cn ?? SHOPS[it.s.shop].en ?? ''} #${it.k}`;
      },
      /** Start a tone duel with the nearest passer-by. */
      duel: () => {
        const c = engineRef.current?.learnPeopleNear(15, 8).find((q) => q.kind !== 'npc' && q.kind !== 'diner');
        if (!c) return 'nobody near';
        duelRef.current = { i: c.i, name: c.name, pair: 0, until: performance.now() + 60000 };
        return c.name;
      },
      /** Make the passenger call a direction now: dir('left' | 'right' | 'straight'). */
      dir: (id: Direction['id'] = 'left') => {
        forceDirRef.current = id;
        return 'ok';
      },
      /** Send the next text message now. */
      sms: () => sendSmsRef.current(),
      smsState: () => (smsRef.current ? { text: smsRef.current.m.text, hinted: smsRef.current.hinted, x: smsRef.current.x, z: smsRef.current.z } : null),
      dirState: () => ({ call: dirRef.current ? { id: dirRef.current.d.id, practice: dirRef.current.practice } : null, fare: fareRef.current ? { tip: fareRef.current.tip, cut: fareRef.current.cut, wrong: fareRef.current.wrong } : null }),
      /** Ordering food (headless checks): every counter, open one, read and drive the card. */
      order: {
        stalls: () => foodStalls().map((s) => ({ id: s.id, cn: s.cn, en: s.en, unit: s.unit, cuisine: s.cuisine, x: s.x, z: s.z, menu: s.menu.map((m) => ({ dish: m.dish, hz: LEX[m.dish]?.hz, cents: m.cents })) })),
        /** stand at the counter (in the aisle, facing it) */
        tp: (id: string) => {
          const s = foodById(id);
          const e = engineRef.current;
          if (!s || !e) return 'no stall ' + id;
          const g = localXZToGps(s.x, s.z);
          e.teleportToGps(g.lat, g.lng, Math.atan2(-s.nx, -s.nz));
          return 'ok';
        },
        near: () => nearestFood()?.s.id ?? null,
        prompt: () => foodRef.current?.id ?? null,
        open: (id: string) => {
          const s = foodById(id);
          return s ? openFoodRef.current(s) : 'no stall ' + id;
        },
        view: () => {
          const v = orders.view;
          if (!v) return null;
          const base = { kind: v.kind, stall: v.stall.id };
          if (v.kind === 'menu') return { ...base, greet: v.greet.hz, usual: v.usual ? v.usual.item.dish : null, menu: v.stall.menu.map((m) => m.dish) };
          if (v.kind === 'teach') return { ...base, step: v.step, phrase: v.phrase.hz, words: v.words.map((w) => w.e.hz) };
          if (v.kind === 'ask') return { ...base, step: v.step, ask: v.ask.id, correct: v.ask.correctIndex, accept: v.ask.accept ?? [], tests: v.ask.tests, options: v.ask.options.map((o) => o.hanzi), ok: v.ok, tries: v.tries, reveal: v.reveal };
          if (v.kind === 'pay') return { ...base, cents: v.cents, line: v.line.hz, usual: v.usual };
          return { ...base, dish: v.dish.id, qty: v.qty, takeaway: v.takeaway, cents: v.cents, paid: v.paid, qi: v.qi, times: v.times, first: v.first };
        },
        choose: (i: number) => (orders.choose(i), 'ok'),
        pick: (i: number) => (orders.pick(i), 'ok'),
        cont: () => (orders.cont(), 'ok'),
        quit: () => (orders.quit(), 'ok'),
        said: () => (orders.saidRight(), 'ok'),
        fast: (on = true) => ((orders.fast = on), 'ok'),
        untaught: (hz: string) => !isTaught(hz),
        stats: () => ({ qi: progression.qi, cash: cashRef.current, money: progression.money }),
      },
      /** Side missions: list, start, answer, continue (headless checks). */
      missions: {
        list: () => MISSIONS.map((m) => ({ id: m.id, unlocked: missions.unlocked(m, (b) => progression.hasBadge(b)), done: missions.completed(m.id), at: engineRef.current?.spotXZ(m.startSpot) })),
        start: (id: string) => startMissionRef.current(id),
        offer: () => offerRef.current?.m.id ?? null,
        view: () => {
          const v = missions.view;
          if (!v) return null;
          if (v.kind === 'intro') return { kind: v.kind, mission: v.m.id, words: v.words.map((w) => w.hz) };
          if (v.kind === 'fail') return { kind: v.kind, mission: v.m.id, reason: v.reason };
          if (v.kind === 'notice') return { kind: v.kind, mission: v.m.id };
          return { kind: v.kind, mission: v.m.id, cash: v.s.cash, badge: v.s.badge, words: v.s.words.map((w) => ({ hz: w.e.hz, firstTry: w.firstTry, mastery: w.mastery, dueIn: w.dueIn })) };
        },
        /** the in-play layer: subtitle, word card, choice, prompt, keypad, objective */
        hud: () => {
          const h = missions.hud;
          return {
            objective: h.objective,
            callout: h.callout,
            active: missions.active?.id ?? null,
            sub: h.sub ? { who: h.sub.who, hz: h.sub.hz, en: h.sub.en } : null,
            card: h.card ? { hz: h.card.e.hz, id: h.card.e.id, at: missions.where(h.card.at) } : null,
            choice: h.choice ? { id: h.choice.c.id, prompt: h.choice.c.prompt, options: h.choice.c.options.map((o) => o.hz || o.en), right: h.choice.c.options.findIndex((o) => o.right), tries: h.choice.tries, ok: h.choice.ok } : null,
            prompt: h.prompt ? { key: h.prompt.key, verb: h.prompt.verb, hz: h.prompt.hz, pressed: h.prompt.pressed } : null,
            keypad: h.keypad ? { typed: h.keypad.typed, len: h.keypad.len } : null,
          };
        },
        cont: () => (missions.cont(), 'ok'),
        skip: () => (missions.skip(), 'ok'),
        ff: (on = true) => ((window as any).__ui?.subtitle.fastForward(on), 'ok'),
        pick: (i: number) => (missions.pick(i), 'ok'),
        /** pick the right option (or a wrong one) on the open choice */
        answer: (right = true) => {
          const c = missions.hud.choice;
          if (!c) return 'no choice';
          const i = c.c.options.findIndex((o) => Boolean(o.right) === right);
          missions.pick(i);
          return 'ok';
        },
        press: () => (missions.hud.prompt ? (missions.press(), 'ok') : 'no prompt'),
        keypad: (code: string) => {
          for (const d of code) missions.digit(d);
          return 'ok';
        },
        /** spawn clearance: the nearest person to the player (metres) */
        clearance: () => {
          const e = engineRef.current;
          const me = e?.debugPlayer() as { x: number; z: number } | undefined;
          if (!e || !me) return null;
          let d = Infinity;
          for (const q of e.storyPeopleXZ()) d = Math.min(d, Math.hypot(q.x - me.x, q.z - me.z));
          return d;
        },
        quit: () => (missions.quit(), 'ok'),
        /** the gates that decide whether a side mission is offered where you stand */
        gates: () => gateRef.current,
        copNear: (on = true) => (missionDbgRef.current.copNear = on),
        fail: (reason?: string) => (missions.debugFail(reason), 'ok'),
      },
      /**
       * The 红乐 storyline: story(n) grants the basics and chapters 1..n-1, puts you at chapter n's start
       * and opens it. story.state() for tests; story.warp(x, z, yaw) moves the car you drive;
       * story.bothHands() is the two-handed card take; story.points() lists the targets each chapter uses.
       */
      story: Object.assign((n: number) => storyJumpRef.current(n), {
        state: () => ({ refusals: storyState.refusals, notice: storyState.noticeSeen(), room: interiors.current(), active: missions.active?.id ?? null, chapters: STORY_MISSIONS.map((m) => ({ id: m.id, unlocked: missions.unlocked(m, (b) => progression.hasBadge(b)), done: missions.completed(m.id) })) }),
        /** test warp for the car you drive: onto the nearest street (a raw point can be inside a building) */
        warp: (x: number, z: number, yaw?: number) => {
          nearestRoadPoint(0, 0); // loads the street data on first use
          const r = nearestRoadPoint(x, z, 10);
          return engineRef.current?.storyWarpVehicle(r?.x ?? x, r?.z ?? z, yaw) ?? false;
        },
        bothHands: () => {
          const f = (window as unknown as { __storyBothHands?: () => void }).__storyBothHands;
          if (!f) return 'no card offered';
          f();
          return 'ok';
        },
        points: () => ({ lanterns: LANTERNS, right: LANTERN_RIGHT, route: ROUTE, sweeDoor: SWEE_DOOR, dc1Door: DC1_DOOR, dc1RightDoor: dc1At(DC1_DOORS_S[DC1_RIGHT_DOOR], DC1_PARTITION_T - 0.7), dc1Exit: dc1At(DC1_EXIT.s, DC1_EXIT.t) }),
        /** get out of the vehicle (as F does) */
        exit: () => (engineRef.current?.exitVehicle(), 'ok'),
        refusals: (n?: number) => (n === undefined ? storyState.refusals : (storyState.set(n), n)),
        reset: () => (storyState.reset(), 'ok'),
      }),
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
  const seenActsRef = useRef(new Set<string>());
  const flashRef = useRef<{ text: string; hl?: string; until: number } | null>(null);
  const fareRef = useRef<{ dest: (typeof FARE_DESTS)[number]; x: number; z: number; start: number; tip: number; cut: number; wrong: number; done?: (ok: boolean) => void } | null>(null);
  /** A fare ended: paid (true) or lost (false). Side missions listen. */
  const endFare = (ok: boolean) => {
    const f = fareRef.current;
    fareRef.current = null;
    f?.done?.(ok);
  };
  // Back-seat directions during a fare: 左转 / 右转 / 直走. The first calls are practice (English shown).
  const dirRef = useRef<{ d: Direction; start: number; h0: number; practice: boolean } | null>(null);
  const nextDirAtRef = useRef(0);
  const forceDirRef = useRef<Direction['id'] | null>(null);
  const dirCallsRef = useRef(0);
  const dirWinsRef = useRef(0);
  const smsRef = useRef<{ m: (typeof SMS)[number]; x: number; z: number; start: number; hinted: boolean } | null>(null);
  const nextSmsAtRef = useRef(performance.now() + 150000);
  const smsIdxRef = useRef(0);
  const sendSmsRef = useRef<() => boolean>(() => false);
  sendSmsRef.current = () => {
    const t = telRef.current;
    for (let k = 0; k < SMS.length; k++) {
      const m = SMS[(smsIdxRef.current + k) % SMS.length];
      const d = FARE_DESTS.find((f) => f.id === m.dest);
      const p = d ? fareXZ(d) : null;
      if (!p || Math.hypot(p.x - t.x, p.z - t.z) < 60) continue;
      smsIdxRef.current += k + 1;
      smsRef.current = { m, x: p.x, z: p.z, start: performance.now(), hinted: false };
      engineRef.current?.playSuccessChime();
      gameEvents.emit({ type: 'notify', title: `SMS · ${m.from}`, body: `${m.text}  (Can you read it? Go there for a bonus. Pinyin hint in 45 s.)`, hanzi: '短信' });
      return true;
    }
    return false;
  };
  const [dirCall, setDirCall] = useState<{ d: Direction; practice: boolean; result?: 'ok' | 'bad'; key: number } | null>(null);
  const nextFareAtRef = useRef(0);
  const faresDoneRef = useRef(0);
  const wasDrivingRef = useRef(false);
  const fareXZ = (d: (typeof FARE_DESTS)[number]) => (d.spot ? engineRef.current?.spotXZ(d.spot) ?? null : { x: d.x, z: d.z });

  const startFareRef = useRef<(destId?: string, done?: (ok: boolean) => void) => boolean>(() => false);
  startFareRef.current = (destId, done) => {
    const t = telRef.current;
    const options = FARE_DESTS.map((d) => ({ d, p: fareXZ(d) })).filter(
      (o): o is { d: (typeof FARE_DESTS)[number]; p: { x: number; z: number } } => Boolean(o.p) && (destId ? o.d.id === destId : Math.hypot(o.p!.x - t.x, o.p!.z - t.z) > 70)
    );
    if (!options.length) return false;
    const o = options[Math.floor(Math.random() * options.length)];
    fareRef.current = { dest: o.d, x: o.p.x, z: o.p.z, start: performance.now(), tip: 0, cut: 0, wrong: 0, done };
    nextDirAtRef.current = performance.now() + 7000;
    if (dirCallsRef.current === 0)
      setTimeout(
        () =>
          gameEvents.emit({
            type: 'notify',
            title: 'Back-seat directions · 左右',
            body: '左转 zuǒ zhuǎn = turn left · 右转 yòu zhuǎn = turn right · 直走 zhí zǒu = go straight. Follow them for tips; get them wrong and the fare drops.',
            hanzi: '左',
          }),
        2500
      );
    if (!done) {
      // A side mission already played the passenger's line on its card.
      const passenger = PASSENGERS[Math.floor(Math.random() * PASSENGERS.length)];
      gameEvents.emit({ type: 'taunt', speaker: `${passenger} waves you down`, text: `${o.d.hanzi}！`, english: `${o.d.pinyin} · To ${o.d.name}, please!` });
      playMandarinPronunciation(o.d.hanzi, o.d.pinyin);
    }
    gameEvents.emit({ type: 'notify', title: `Taxi fare · ${o.d.hanzi}`, body: `${o.d.pinyin}: "Go to ${o.d.name}". Drive there for cash! (Get out to cancel.)`, hanzi: '去' });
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
        endFare(false);
        dirRef.current = null;
        setDirCall(null);
        nextFareAtRef.current = now + 25000;
        gameEvents.emit({ type: 'taunt', speaker: 'Passenger', text: '哎呀，我自己走吧！', english: 'Aiya, I will just walk then!' });
      } else if (d < 24) {
        endFare(true);
        faresDoneRef.current++;
        nextFareAtRef.current = now + 20000;
        dirRef.current = null;
        setDirCall(null);
        const pay = Math.max(5, 30 + Math.min(faresDoneRef.current, 5) * 5 + fare.tip - fare.cut);
        engine.playSuccessChime();
        progression.reward(pay, 'FARE');
        progression.addXp(15);
        gameEvents.emit({ type: 'banner', text: 'FARE PAID', sub: `${fare.dest.hanzi} · ${fare.dest.name}  +$${pay}`, tone: 'success' });
        gameEvents.emit({ type: 'taunt', speaker: 'Passenger', text: '谢谢司机！开得真好！', english: 'Thank you, driver! Great driving!' });
      } else if (now - fare.start > (fare.done ? 240000 : 150000)) {
        endFare(false);
        dirRef.current = null;
        setDirCall(null);
        nextFareAtRef.current = now + 20000;
      } else {
        // Directions from the back seat.
        const h = engine.learnCarHeading();
        const dr = dirRef.current;
        if (h !== null && !dr && !busy() && (forceDirRef.current || (now > nextDirAtRef.current && t.speedKmh > 8))) {
          const d = DIRECTIONS.find((x) => x.id === forceDirRef.current) ?? DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
          forceDirRef.current = null;
          const practice = dirCallsRef.current < 2 || !isTaught(d.hanzi);
          if (practice) phrasebook.markTaughtText(d.hanzi);
          dirCallsRef.current++;
          dirRef.current = { d, start: now, h0: h, practice };
          setDirCall({ d, practice, key: now });
          playMandarinPronunciation(d.hanzi, d.pinyin);
        } else if (h !== null && dr) {
          let dh = h - dr.h0;
          while (dh > Math.PI) dh -= 2 * Math.PI;
          while (dh < -Math.PI) dh += 2 * Math.PI;
          const el = now - dr.start;
          const T = 0.85;
          let res: 'ok' | 'bad' | null = null;
          if (dr.d.id === 'left') res = dh > T ? 'ok' : dh < -T ? 'bad' : el > 11000 ? 'bad' : null;
          else if (dr.d.id === 'right') res = dh < -T ? 'ok' : dh > T ? 'bad' : el > 11000 ? 'bad' : null;
          else res = Math.abs(dh) > T ? 'bad' : el > 6000 ? 'ok' : null;
          if (res) {
            dirRef.current = null;
            nextDirAtRef.current = now + 10000;
            setDirCall((c) => (c ? { ...c, result: res! } : c));
            setTimeout(() => setDirCall((c) => (c && c.result ? null : c)), 1600);
            if (res === 'ok') {
              fare.tip += 5;
              progression.reward(5, 'TIP');
              gameEvents.emit({ type: 'taunt', speaker: 'Passenger', text: '对对对！', english: 'Yes, yes, yes!' });
              if (!dr.practice && ++dirWinsRef.current >= 2) skillWin('zuoyou', '左右 zuǒ yòu · You follow directions!');
            } else if (dr.practice) {
              progression.breakStreak();
              gameEvents.emit({ type: 'taunt', speaker: 'Passenger', text: `不是这边啦！${dr.d.hanzi}！`, english: `Not this way! ${dr.d.pinyin} = ${dr.d.english}!` });
            } else {
              fare.wrong++;
              fare.cut += 10;
              if (fare.wrong >= 3) {
                // Three wrong turns: the passenger gets out without paying.
                endFare(false);
                setDirCall(null);
                nextFareAtRef.current = now + 25000;
                engine.learnStallCar();
                punishRef.current({ speaker: 'Passenger', line: { text: '停车！我自己下车！不给钱！', english: "Stop! I'm getting out! Not paying!" }, cost: 0, banner: 'NO FARE', sub: 'The passenger jumped out without paying' });
              } else {
                progression.breakStreak();
                progression.loseFace(0.04);
                gameEvents.emit({ type: 'banner', text: '错了', sub: `cuò le · ${dr.d.hanzi} ${dr.d.pinyin} = ${dr.d.english}  ·  fare -$10`, tone: 'fail' });
                gameEvents.emit({ type: 'taunt', speaker: 'Passenger', text: `错了！我说${dr.d.hanzi}！`, english: `Wrong! I said ${dr.d.english}!` });
              }
            }
          }
        }
      }
    } else if (t.isDriving && /taxi/i.test(t.drivingVehicleName ?? '') && has('qu') && !busy() && !missions.active && now > nextFareAtRef.current && t.speedKmh > 5) {
      // Fares only come to a player who chose to drive a taxi: joyriding in any other car stays a joyride.
      nextFareAtRef.current = now + 6000;
      if (Math.random() < 0.5) startFareRef.current();
    }
    wasDrivingRef.current = t.isDriving;

    // Text messages: read the hanzi, go to the place. No minimap help until the hint arrives.
    const sms = smsRef.current;
    if (sms) {
      const d = Math.hypot(sms.x - t.x, sms.z - t.z);
      if (d < 25) {
        smsRef.current = null;
        nextSmsAtRef.current = now + 150000;
        const pay = sms.hinted ? 20 : 40;
        engine.playSuccessChime();
        progression.reward(pay, 'SMS');
        progression.addXp(sms.hinted ? 10 : 25);
        gameEvents.emit({ type: 'banner', text: '到了！', sub: `dào le · You made it${sms.hinted ? '' : ' without the hint'}  +$${pay}`, tone: 'success' });
        gameEvents.emit({ type: 'taunt', speaker: sms.m.from, text: '你来了！太好了！', english: "You're here! Great!" });
      } else if (!sms.hinted && now - sms.start > 45000) {
        sms.hinted = true;
        gameEvents.emit({ type: 'notify', title: `SMS · ${sms.m.from} (hint)`, body: `${sms.m.text} = ${sms.m.hint} It's on your minimap now.`, hanzi: '短信' });
      } else if (now - sms.start > 200000) {
        smsRef.current = null;
        nextSmsAtRef.current = now + 150000;
        // Ignoring an optional text costs nothing: the friend just gives up.
        gameEvents.emit({ type: 'taunt', speaker: sms.m.from, text: '算了，不等你了！', english: "Forget it, I'm not waiting any more!" });
      }
    } else if (SMS_AUTO && has('qu') && !t.isDriving && !busy() && !missions.active && !fareRef.current && now > nextSmsAtRef.current) {
      // Never arrives while driving: reading hanzi is a stop-and-look moment.
      nextSmsAtRef.current = now + 30000;
      sendSmsRef.current();
    }

    // Tone duels: now and then a passer-by challenges you (on foot, nothing else going on).
    const duel = duelRef.current;
    if (duel && now > duel.until) duelRef.current = null;
    if (!t.isDriving && !duelRef.current && unlocked.zou && !busy() && !missions.active && now > nextDuelAtRef.current) {
      nextDuelAtRef.current = now + 9000;
      const c = engine.learnPeopleNear(9, 8).find((q) => q.kind !== 'npc' && q.kind !== 'diner' && q.d > 2.2 && coolLeft(`person:${q.name}`) === 0);
      if (c && !t.nearest) {
        duelRef.current = { i: c.i, name: c.name, pair: Math.floor(Math.random() * TONE_PAIRS.length), until: now + 12000 };
        nextDuelAtRef.current = now + 45000;
        engine.learnReact(c.i, 'wave', 3000);
      }
    }

    // Objective line: only the 走 gate and a live fare stay on screen. Anything newly unlocked is
    // announced for a few seconds and then fades; everything else is a contextual world prompt.
    let text = '';
    let hl: string | undefined;
    const live = fareRef.current;
    const mo = missions.hud.objective;
    if (progressionMode === 'speak-unlock' && !unlocked.zou) {
      // The 走 gate is the word card above the player's head; no objective line.
    } else if (mo && !live) {
      text = mo.text;
      hl = mo.hl;
    } else if (missions.active && !live) {
      // a mission owns the strip while it runs, even between its objectives (no lesson line under it)
    } else if (lessons.hud.objective && !live) {
      const lo = lessons.hud.objective;
      // A brief line (the teacher's opening) fades after a few seconds; her marker stays on the map.
      if (!lo.until || now < lo.until) {
        text = lo.text;
        hl = lo.hl;
      }
      // What unlocked meanwhile is on the map: no "New: ..." flash over her line or after it.
      availableActs().forEach((a) => seenActsRef.current.add(a.id));
    } else if (live) {
      const d = Math.round(Math.hypot(live.x - t.x, live.z - t.z) / 10) * 10;
      text = `Fare: drive to ${live.dest.name} · ${live.dest.hanzi} (${d} m)`;
      hl = live.dest.hanzi;
    } else {
      const ids = availableActs().map((a) => a.id);
      const fresh = ids.filter((id) => !seenActsRef.current.has(id));
      if (fresh.length) {
        const first = seenActsRef.current.size === 0;
        fresh.forEach((id) => seenActsRef.current.add(id));
        const a = ACTIVITIES.find((x) => x.id === fresh[0]);
        flashRef.current = first
          ? { text: 'Explore Chinatown', hl: undefined, until: now + 7000 }
          : a
            ? { text: `New: ${a.hanzi} · ${whereOf(a)}`, hl: a.hanzi, until: now + 6000 }
            : null;
      }
      const f = flashRef.current;
      if (f && now < f.until) {
        text = f.text;
        hl = f.hl;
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
  const heldHanziRef = useRef<number[]>([]);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const col = hanziRef.current;
      if (!col) return;
      const t = telRef.current;
      // Picked up from a car: the word card waits until you are on foot (no word popups while driving).
      if (!t.isDriving && heldHanziRef.current.length) {
        for (const h of heldHanziRef.current.splice(0)) {
          const c = HANZI_COLLECTIBLES[h];
          gameEvents.emit({ type: 'notify', title: `Hidden hanzi · ${c.hanzi} ${c.pinyin}`, body: `${c.english}. ${c.note}`, hanzi: c.hanzi });
        }
      }
      const i = col.update(t.x, t.z, performance.now() / 1000, t.isDriving);
      if (i < 0) return;
      const c = HANZI_COLLECTIBLES[i];
      const n = col.found.size;
      setHanziFound(n);
      engineRef.current?.playSuccessChime();
      progression.reward(15, 'HANZI');
      progression.addXp(10);
      if (t.isDriving) {
        heldHanziRef.current.push(i);
      } else {
        playMandarinPronunciation(c.hanzi, c.pinyin);
        gameEvents.emit({ type: 'banner', text: c.hanzi, sub: `${c.pinyin} · ${c.english}  ·  Hidden hanzi ${n}/${HANZI_COLLECTIBLES.length}`, tone: 'info' });
        gameEvents.emit({ type: 'notify', title: `Hidden hanzi · ${c.hanzi} ${c.pinyin}`, body: `${c.english}. ${c.note}`, hanzi: c.hanzi });
      }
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
      if ((e.code === 'KeyR' || e.code === 'KeyG') && !e.repeat && !e.metaKey && !e.ctrlKey) {
        const c = ctxRef.current;
        const fn = e.code === 'KeyR' ? c?.r : c?.g;
        if (fn) {
          e.preventDefault();
          fn();
        }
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
    const test = speechTestRef.current;
    if (test && inter.entityId === test.entityId) {
      speechTestRef.current = null;
      test.onPass();
      return;
    }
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

  // ---------------------------------------------------------------- street challenges (R / G)
  // Each one is contextual (it only shows up where it makes sense), teaches on first contact and
  // tests later. A failed test costs something that fits the scene.
  const learnedSignsRef = useRef(new Set<string>());
  const heardRef = useRef<Overheard[]>([]);
  const lastOverhearTeachRef = useRef(false);
  const tonePracticedRef = useRef(new Set<number>());
  const menuTaughtRef = useRef(false);
  const shoutNextAtRef = useRef(0);
  const duelRef = useRef<{ i: number; name: string; pair: number; until: number } | null>(null);
  const nextDuelAtRef = useRef(performance.now() + 60000);
  const speechTestRef = useRef<{ entityId: string; onPass: () => void } | null>(null);
  const skillWin = (id: string, text: string, xp = 40) => {
    if (progression.awardBadge(id)) {
      engineRef.current?.playSuccessChime();
      progression.missionPassed(text, xp);
    }
  };

  /** Readable shop sign nearest the player (within maxD), skipping ones on cooldown. */
  const nearestSign = (maxD = 6.5) => {
    const t = telRef.current;
    let best: { idx: number; d: number } | null = null;
    for (let k = 0; k < SHOP_SIGNS.length; k++) {
      const s = SHOP_SIGNS[k];
      const d = Math.hypot(s.x - t.x, s.z - t.z);
      if (d > maxD || (best && d >= best.d)) continue;
      if (!signFor(s.shop) || coolLeft(`sign:${k}`) > 0) continue;
      best = { idx: k, d };
    }
    return best;
  };

  /** Souvenir shopfront nearest the player: haggling needs no readable sign (most have English-only boards). */
  const nearestSouvenir = (maxD = 6.5) => {
    const t = telRef.current;
    let best: { idx: number; d: number } | null = null;
    for (let k = 0; k < SHOP_SIGNS.length; k++) {
      const s = SHOP_SIGNS[k];
      if (SHOPS[s.shop]?.kind !== 'souvenir') continue;
      const d = Math.hypot(s.x - t.x, s.z - t.z);
      if (d > maxD || (best && d >= best.d) || coolLeft(`sign:${k}`) > 0) continue;
      best = { idx: k, d };
    }
    return best;
  };

  const readSignRef = useRef<(idx: number) => void>(() => {});
  readSignRef.current = (idx) => {
    const s = SHOP_SIGNS[idx];
    const f = s && signFor(s.shop);
    if (!f || busy()) return;
    const w = f.word;
    const shopName = f.shop.en ?? f.shop.cn ?? 'Shopkeeper';
    if (!learnedSignsRef.current.has(w.focus)) {
      // First time: just teach the character (never punished).
      learnedSignsRef.current.add(w.focus);
      phrasebook.markTaughtText(w.focus);
      cool(`sign:${idx}`, 25000);
      playMandarinPronunciation(w.focus, w.pinyin);
      progression.addXp(5);
      gameEvents.emit({ type: 'banner', text: w.focus, sub: `${w.pinyin} · ${w.english}  ·  new sign word`, tone: 'info' });
      gameEvents.emit({ type: 'notify', title: `Sign · ${f.shop.cn}`, body: `${w.focus} ${w.pinyin} = ${w.english}. ${w.note} Find another ${w.focus} sign to test yourself.`, hanzi: w.focus });
      return;
    }
    const q = signQuiz(s.shop);
    if (!q) return;
    openQuiz(q, (ok) => {
      cool(`sign:${idx}`, 45000);
      if (ok) {
        progression.correct(15);
        playMandarinPronunciation(w.focus, w.pinyin);
        gameEvents.emit({ type: 'taunt', speaker: shopName, text: '对！你会看中文！', english: 'Right! You can read Chinese!' });
        skillWin('kan', '看 kàn · You can read the street!');
      } else {
        punishRef.current({
          speaker: shopName,
          line: { text: '哈哈，看不懂吧？', english: "Haha, can't read it, eh?" },
          cost: 5,
          banner: '看不懂',
          sub: `kàn bù dǒng · ${w.focus} ${w.pinyin} = ${w.english}`,
        });
      }
    }, 'later');
  };

  const haggleRef = useRef<(idx: number) => void>(() => {});
  haggleRef.current = (idx) => {
    if (busy()) return;
    const q = haggleQuiz();
    gameEvents.emit({ type: 'taunt', speaker: 'Souvenir auntie', text: `磁铁！${q.audio}！`, english: `Fridge magnet! $${q.ask}!` });
    openQuiz(q, (ok, i) => {
      cool(`sign:${idx}`, 60000);
      if (ok) {
        progression.correct(15);
        progression.reward(q.ask - q.offer, 'BARGAIN');
        gameEvents.emit({ type: 'taunt', speaker: 'Souvenir auntie', text: `好啦好啦，${q.options[q.correctIndex].hanzi}！`, english: `Fine, fine, $${q.offer}!` });
        skillWin('jiangjia', '讲价 jiǎngjià · Haggled like a local!');
      } else {
        const paid = i !== undefined && i >= 0 ? haggleCost(q, i) : q.ask;
        punishRef.current({
          speaker: 'Souvenir auntie',
          line: paid > q.ask ? { text: '哇，你要多给？好啊！谢谢老板！', english: 'Wow, you want to pay MORE? Sure! Thanks, boss!' } : { text: `不讲价？好，${q.audio}！`, english: `No haggling? OK, full price!` },
          cost: Math.max(5, paid - q.offer),
          banner: '被宰了',
          sub: `bèi zǎi le · Ripped off! You paid $${paid} (could have paid $${q.offer})`,
        });
      }
    }, 'later', () => cool(`sign:${idx}`, 20000));
  };

  const menuRef = useRef<(spotId: string) => void>(() => {});
  menuRef.current = (spotId) => {
    if (busy()) return;
    const who = short(engineRef.current?.getSpotById(spotId)?.name ?? 'Hawker');
    if (!menuTaughtRef.current) {
      menuTaughtRef.current = true;
      MENU_ITEMS.forEach((m) => phrasebook.markTaughtText(m.hanzi));
      progression.addXp(5);
      playMandarinPronunciation(MENU_ITEMS.map((m) => m.hanzi).join('，'));
      gameEvents.emit({ type: 'banner', text: '菜单', sub: 'càidān · menu', tone: 'info' });
      gameEvents.emit({ type: 'notify', title: 'Menu · 菜单 càidān', body: MENU_ITEMS.map((m) => `${m.hanzi} ${m.pinyin} ${m.english}`).join(' · ') + '. Next time, order from the menu!', hanzi: '菜' });
      return;
    }
    const q = menuQuiz();
    openQuiz(q, (ok) => {
      const want = q.options[q.correctIndex];
      if (ok) {
        progression.correct(15);
        showSubtitle(`${who}: "${want.hanzi}，好！" (${want.pinyin})`, `Served: ${want.english}. +$ and XP`);
        skillWin('caidan', '菜单 càidān · You read the menu!');
      } else {
        const dish = WRONG_DISHES[Math.floor(Math.random() * WRONG_DISHES.length)];
        const lvl = punishRef.current({
          speaker: who,
          line: { text: '你点的嘛！', english: 'You ordered it!' },
          cost: 4,
          banner: '点错了',
          sub: `diǎn cuò le · You got ${dish.english} (${dish.hanzi}). ${want.english} = ${want.hanzi}`,
        });
        if (lvl >= 2) {
          cool(`spot:${spotId}`, 45000);
          setTimeout(() => gameEvents.emit({ type: 'taunt', speaker: who, ...STALL_REFUSE }), 3200);
        }
      }
    }, 'later');
  };

  const overhearRef = useRef<(i: number, name: string) => void>(() => {});
  overhearRef.current = (i, name) => {
    if (busy()) return;
    const pkey = `person:${name}`;
    const unheard = OVERHEARD.filter((o) => !heardRef.current.includes(o));
    if ((!lastOverhearTeachRef.current || heardRef.current.length < 1) && unheard.length) {
      // Overhear with subtitles (the lesson).
      const line = unheard[0];
      heardRef.current.push(line);
      phrasebook.markTaughtText(line.cn);
      lastOverhearTeachRef.current = true;
      engineRef.current?.learnReact(i, 'laugh', 3000);
      playMandarinPronunciation(line.cn);
      showSubtitle(`${name}: "${line.cn}"  ${line.pinyin}`, line.english);
      progression.ear = Math.min(1, progression.ear + 0.03);
      progression.emitStats();
      progression.addXp(5);
      cool(pkey, 8000);
      return;
    }
    lastOverhearTeachRef.current = false;
    const line = heardRef.current[Math.floor(Math.random() * heardRef.current.length)];
    openQuiz(listenQuiz(line), (ok) => {
      if (ok) {
        progression.correct(15);
        progression.ear = Math.min(1, progression.ear + 0.06);
        progression.emitStats();
        gameEvents.emit({ type: 'taunt', speaker: name, text: '你也听得懂啊？厉害！', english: 'You understand us too? Impressive!' });
        skillWin('ting', '听 tīng · You understood the locals!');
      } else {
        punishRef.current({
          speaker: name,
          line: { text: '你在偷听吗？！', english: 'Are you eavesdropping?!' },
          cost: 5,
          banner: '被发现了',
          sub: `bèi fāxiàn le · Caught snooping! They said "${line.english}"`,
          cool: [pkey],
          snub: i,
        });
      }
    }, 'later');
  };

  const duelGoRef = useRef<() => void>(() => {});
  duelGoRef.current = () => {
    const d = duelRef.current;
    if (!d || busy()) return;
    duelRef.current = null;
    const pair = TONE_PAIRS[d.pair];
    const practice = !tonePracticedRef.current.has(d.pair);
    tonePracticedRef.current.add(d.pair);
    const q = toneQuiz(pair, practice);
    engineRef.current?.learnReact(d.i, 'laugh', 4000);
    gameEvents.emit({ type: 'taunt', speaker: d.name, text: '来！比赛！听好了！', english: 'Come on, a duel! Listen carefully!' });
    openQuiz(q, (ok) => {
      if (ok) {
        progression.correct(practice ? 5 : 20);
        if (!practice) progression.reward(10, 'DUEL');
        gameEvents.emit({ type: 'taunt', speaker: d.name, text: '哇，你赢了！', english: 'Whoa, you won!' });
        if (!practice) skillWin('shengdiao', '声调 shēngdiào · Tone duel won!');
      } else if (practice) {
        progression.breakStreak();
        showSubtitle(`It was ${q.said.hanzi} ${q.said.pinyin}: ${q.said.english}.`, 'Practice round, no penalty. The next duel counts!');
      } else {
        punishRef.current({
          speaker: d.name,
          line: { text: `哈哈！是${q.said.hanzi}，不是那个！`, english: `Haha! It was ${q.said.pinyin}, not that one!` },
          cost: 5,
          banner: '输了',
          sub: `shū le · You lost the duel: it was ${q.said.hanzi} ${q.said.pinyin} (${q.said.english})`,
          cool: [`person:${d.name}`],
          coolMs: 30000,
        });
      }
    });
  };

  /** Shout 你好 out of the car window at a pedestrian (speaking test; 3 tries; first time it is a lesson). */
  const shoutRef = useRef<(i: number, name: string) => void>(() => {});
  shoutRef.current = (i, name) => {
    if (busy()) return;
    shoutNextAtRef.current = performance.now() + 15000;
    engineRef.current?.learnStallCar();
    const wave = () => {
      engineRef.current?.learnReact(i, 'wave', 3200);
      gameEvents.emit({ type: 'taunt', speaker: name, text: '你好你好！', english: 'Hello, hello!' });
    };
    if (!has('nihao')) {
      const entityId = 'mission-shout-nihao';
      lessonRef.current = {
        entityId,
        onLearned: () => {
          markWord('nihao', 'practiced');
          progression.greetingTaught = true;
          if (progression.awardBadge('nihao')) learnedRef.current('nihao');
          wave();
        },
      };
      setActiveInteraction({ entityId, kind: 'prop', name: `${name} · on the pavement`, cnName: '你好 (nǐ hǎo)', vocabIds: ['nihao'], forcedVocabId: 'nihao' });
      return;
    }
    const entityId = `shout-${Date.now()}`;
    speechTestRef.current = {
      entityId,
      onPass: () => {
        wave();
        progression.correct(15);
        progression.reward(10, 'HELLO');
        skillWin('han', '喊 hǎn · Drive-by hello!');
      },
    };
    setActiveInteraction({
      entityId,
      kind: 'prop',
      name: `${name} · on the pavement`,
      cnName: 'Shout out of the window',
      vocabIds: ['nihao'],
      forcedVocabId: 'nihao',
      test: {
        maxTries: 3,
        title: 'SHOUT 你好 OUT THE WINDOW!',
        onFail: () => {
          // Speaking is optional and only ever rewarded: a miss just means they didn't hear you.
          speechTestRef.current = null;
          setActiveInteraction(null);
          cool(`person:${name}`, 20000);
          gameEvents.emit({ type: 'taunt', speaker: name, text: '……啊？', english: "…Huh? (they didn't catch it)" });
          showSubtitle(`${name} didn't catch it.`, 'No penalty. Listen to 你好 again and try someone else.');
        },
      },
    });
  };

  // ---------------------------------------------------------------- contextual world prompt
  // One prompt at a time, pinned over the person or thing it is about, only when it is relevant.
  type Ctx = { bubble: Bubble; r?: () => void; g?: () => void };
  const ctxRef = useRef<Ctx | null>(null);
  /** why a mission is (not) offered: the gates above, for tests (__prog.gates()) */
  const gateRef = useRef<Record<string, unknown>>({});
  let ctx: Ctx | null = null;
  const eng = engineRef.current;
  // Side missions: the one whose start marker you are standing at (on foot, nothing else open).
  const offer = eng && unlocked.zou && !telemetry.isDriving && !quiz && !activeInteraction && !phoneOpen && !lessonOpen && !missions.active ? missions.offerAt(telemetry, has) : null;
  gateRef.current = { zou: unlocked.zou, driving: telemetry.isDriving, quiz: Boolean(quiz), interaction: activeInteraction?.entityId ?? null, phone: phoneOpen, lesson: Boolean(lessonOpen), mission: missions.active?.id ?? null, tx: Math.round(telemetry.x * 10) / 10, tz: Math.round(telemetry.z * 10) / 10, offer: offer?.m.id ?? null, at: performance.now() | 0 };
  offerRef.current = null;
  foodRef.current = null;
  // An "E Order" line for a food counter: the stall name and its signature dish.
  const orderLine = (s: FoodStall, open: () => void) => {
    const sig = signatureOf(s);
    const d = sig ? LEX[sig.dish] : undefined;
    return { key: 'E', verb: 'Order', hanzi: d?.hz ?? '', rest: d ? `· ${d.en} $${(sig.cents / 100).toFixed(2)}` : '', onClick: open };
  };
  if (eng && !quiz && !activeInteraction && !phoneOpen && !lessonOpen && unlocked.zou && progressionMode === 'speak-unlock') {
    const t = telemetry;
    const now = performance.now();
    const actFor = (spotId: string) => availableActs().find((a) => a.spotId === spotId);
    if (t.isDriving) {
      // Not mid-chase: with the police on you, a "shout hello" prompt is noise.
      // Only a greeting you already know: never a "new word" prompt while driving, never mid-mission.
      if (t.speedKmh < 32 && has('nihao') && !missions.active && now > shoutNextAtRef.current && !t.police?.length) {
        const ped = eng.learnPeopleNear(15, 8).find((q) => q.d > 2 && coolLeft(`person:${q.name}`) === 0);
        if (ped) {
          const g = () => shoutRef.current(ped.i, ped.name);
          ctx = {
            bubble: { id: `shout-${ped.i}`, anchor: { person: ped.i }, title: has('nihao') ? 'Drive-by hello' : 'New word', accent: '#ff7eb6', lines: [{ key: 'G', verb: 'Shout', hanzi: '你好!', rest: has('nihao') ? `at ${ped.name}` : '· learn it', onClick: g }] },
            g,
          };
        }
      }
    } else {
      // Next to a vehicle the head-height VehiclePrompt (F) shows. Anything else you could do here
      // (talk with E, read a sign, listen in, a duel) still gets its prompt when it is about as close
      // as the car is: a taxi queued at the kerb must not hide the person you walked up to.
      const vp = eng.vehiclePrompt();
      const vpd = vp ? (vp.dist ?? 0) + 1.5 : Infinity;
      const closer = (d: number) => !vp || d < vpd;
      // A side mission starts here. At a person or a stall it is the first thing offered; at a parked
      // car (the taxi job, the chase) it comes after people and signs nearby, which the car would hide.
      const missionCtx = (): Ctx | null => {
        if (!offer) return null;
        const o = offer;
        const done = missions.completed(o.m.id) > 0;
        const start = () => startMissionRef.current(o.m.id);
        const b: Bubble = { id: `mission-${o.m.id}`, anchor: { x: o.at.x, y: o.m.startSpot.startsWith('car-') ? 2.0 : 2.7, z: o.at.z }, title: done ? 'Side mission · replay' : 'Side mission', accent: KEY_YELLOW, lines: [{ key: 'E', verb: done ? 'Replay' : 'Start', hanzi: o.m.cn, rest: `· ${o.m.title}`, onClick: start }] };
        let r: (() => void) | undefined;
        let g: (() => void) | undefined;
        if (o.m.startSpot === 'stall-tiantian' && has('jifan')) {
          r = () => menuRef.current('stall-tiantian');
          b.lines.push({ key: 'R', verb: menuTaughtRef.current ? 'Order from the menu' : 'Read the menu', hanzi: '菜单', onClick: r });
          // Any dish on the board, any time: G orders (E is the mission here).
          const fs = foodById('stall-tiantian');
          if (fs) {
            g = () => void openFoodRef.current(fs);
            b.lines.push({ ...orderLine(fs, g), key: 'G' });
          }
        }
        return { bubble: b, r, g };
      };
      const carStart = Boolean(offer?.m.startSpot.startsWith('car-'));
      if (!carStart) ctx = missionCtx();
      const n = t.nearest;
      const spot = n ? eng.getSpotById(n.id) : undefined;
      // Landmarks ("Look at") are big and generic: they only prompt when nothing closer does (below).
      const generic = spot && (spot.kind === 'landmark' || spot.kind === 'prop');
      // A food counter right in front of you (any Maxwell stall, any kopitiam). A story stall spot
      // (Tian Tian, Fu Shun, the kopi stall) is wide: the counter you actually stand at wins.
      const food = nearestFood();
      const spotFood = n?.kind === 'stall' ? SPOT_FOOD[n.id] : undefined;
      if (!ctx && food && !missions.active && food.s.id !== spotFood && closer(food.d)) {
        const fs = food.s;
        const open = () => void openFoodRef.current(fs);
        const left = coolLeft(`food:${fs.id}`);
        const kopi = fs.cuisine === 'kopitiam';
        const b: Bubble = { id: `food-${fs.id}`, anchor: { x: fs.x - fs.nx * (kopi ? 0 : 1.0), y: kopi ? 3.4 : 2.6, z: fs.z - fs.nz * (kopi ? 0 : 1.0) }, title: fs.cn && fs.cn !== fs.en ? `${fs.cn} · ${fs.en}` : fs.en, accent: '#ffb347', lines: [] };
        if (left > 0) b.muted = `不卖给你！ Won't serve you · ${left}s`;
        else {
          b.lines.push(orderLine(fs, open));
          foodRef.current = fs;
        }
        ctx = { bubble: b };
      }
      if (!ctx && n && spot && spot.kind !== 'vehicle' && !generic) {
        const p = eng.spotXZ(n.id);
        const anchor = p ? { x: p.x, y: n.kind === 'vehicle' ? 1.9 : 2.5, z: p.z } : null;
        const who = short(n.name);
        const act = actFor(n.id);
        const open = () => handleInteractRef.current(spot);
        const left = coolLeft(n.kind === 'vehicle' ? `car:${n.id}` : `spot:${n.id}`);
        const b: Bubble = { id: `spot-${n.id}`, anchor, lines: [] };
        let r: (() => void) | undefined;
        if (left > 0) {
          b.muted = n.kind === 'vehicle' ? `Engine flooded · try again in ${left}s` : n.kind === 'npc' ? `${who} is offended · back in ${left}s` : `不卖给你！ Won't serve you · ${left}s`;
          b.title = who;
        } else if (n.kind === 'vehicle') {
          b.lines.push({ key: 'F', verb: has('che') ? 'Get in' : 'Learn', hanzi: '车', rest: who, onClick: open });
        } else if (n.kind === 'stall') {
          b.title = who;
          // A word to learn here first (鸡饭 at Tian Tian) keeps its teaching card; then E orders anything on the board.
          const fs = act ? undefined : foodById(n.id);
          if (fs) {
            b.lines.push(orderLine(fs, () => void openFoodRef.current(fs)));
            foodRef.current = fs;
          } else b.lines.push(act ? { key: 'E', verb: 'Order', hanzi: act.hanzi, rest: '· new word', onClick: open } : { key: 'E', verb: 'Order food', onClick: open });
          if (has('jifan')) {
            r = () => menuRef.current(n.id);
            b.lines.push({ key: 'R', verb: menuTaughtRef.current ? 'Order from the menu' : 'Read the menu', hanzi: '菜单', onClick: r });
          }
        } else if (n.kind === 'npc' && n.id === TEACHER.spot) {
          b.title = `${TEACHER.cn} · ${TEACHER.name}`;
          b.accent = '#7fd1a8';
          const f = lessons.lessonForNow();
          b.lines.push(lessons.act ? { key: 'E', verb: 'Talk to', hanzi: TEACHER.cn, onClick: open } : { key: 'E', verb: 'Lesson', hanzi: f?.lesson.cn ?? '上课', rest: f ? `· ${f.lesson.title}` : '', onClick: open });
        } else if (n.kind === 'npc') {
          b.title = who;
          const learn = !has('nihao') ? '你好' : act?.hanzi;
          b.lines.push(learn ? { key: 'E', verb: 'Learn', hanzi: learn, rest: `from ${who}`, onClick: open } : { key: 'E', verb: 'Talk to', rest: who, onClick: open });
        } else if (n.kind === 'seat') {
          b.lines.push({ key: 'C', verb: 'Sit down and eat', hanzi: act ? act.hanzi : '', onClick: open });
        } else {
          b.lines.push({ key: 'E', verb: 'Look at', rest: who, onClick: open });
        }
        ctx = { bubble: b, r };
      }
      // A kid or auntie challenges you to a tone duel.
      const duel = duelRef.current;
      const duelP = duel ? eng.learnPersonPos(duel.i) : null;
      if (!ctx && duel && now < duel.until && (!duelP || closer(Math.hypot(duelP.x - t.x, duelP.z - t.z)))) {
        const pair = TONE_PAIRS[duel.pair];
        ctx = {
          bubble: { id: `duel-${duel.i}`, anchor: { person: duel.i }, title: `${duel.name}: 来比赛！`, accent: '#5db6e5', lines: [{ key: 'R', verb: 'Tone duel', hanzi: `${pair.a.hanzi} / ${pair.b.hanzi}`, rest: '?', onClick: () => duelGoRef.current() }] },
          r: () => duelGoRef.current(),
        };
      }
      // Someone right next to you: shake hands / ask the way / eavesdrop.
      if (!ctx && nearPerson) {
        const ped = eng.learnPeopleNear(3.2, 1)[0];
        if (ped && closer(ped.d)) {
          const left = coolLeft(`person:${ped.name}`);
          const shake = () => eng.requestHandshake();
          const b: Bubble = { id: `ped-${ped.i}`, anchor: { person: ped.i }, title: ped.name, lines: [] };
          let r: (() => void) | undefined;
          if (left > 0) b.muted = `Not talking to you · ${left}s`;
          else {
            if (!has('woshou')) b.lines.push({ key: 'H', verb: 'Learn', hanzi: '握手', rest: '· shake hands', onClick: shake });
            else if (!has('zainali')) b.lines.push({ key: 'H', verb: 'Ask the way', hanzi: '在哪里', rest: '?', onClick: shake });
            else b.lines.push({ key: 'H', verb: 'Shake hands', hanzi: '握手', onClick: shake });
            if (ped.kind === 'chat') {
              r = () => overhearRef.current(ped.i, ped.name);
              b.lines.push({ key: 'R', verb: 'Eavesdrop', hanzi: '听', onClick: r });
            }
          }
          ctx = { bubble: b, r };
        }
      }
      // A souvenir shop: haggle (once you can ask 多少钱).
      if (!ctx && has('duoshaoqian')) {
        const sv = nearestSouvenir();
        if (sv && closer(sv.d)) {
          const s = SHOP_SIGNS[sv.idx];
          const r = () => haggleRef.current(sv.idx);
          ctx = { bubble: { id: `sign-${sv.idx}`, anchor: { x: s.x, y: 4.3, z: s.z }, title: 'Souvenir shop', accent: '#7cc576', lines: [{ key: 'R', verb: 'Haggle', hanzi: '讲价', rest: '· fridge magnet', onClick: r }] }, r };
        }
      }
      // A shop sign you can read (or haggle at the souvenir shop).
      if (!ctx) {
        const sg = nearestSign();
        if (sg && closer(sg.d)) {
          const s = SHOP_SIGNS[sg.idx];
          const f = signFor(s.shop)!;
          const anchor = { x: s.x, y: 4.3, z: s.z };
          if (SHOPS[s.shop].kind === 'souvenir' && has('duoshaoqian')) {
            const r = () => haggleRef.current(sg.idx);
            ctx = { bubble: { id: `sign-${sg.idx}`, anchor, title: 'Souvenir shop', accent: '#7cc576', lines: [{ key: 'R', verb: 'Haggle', hanzi: '讲价', rest: '· fridge magnet', onClick: r }] }, r };
          } else {
            const known = learnedSignsRef.current.has(f.word.focus);
            const r = () => readSignRef.current(sg.idx);
            ctx = { bubble: { id: `sign-${sg.idx}`, anchor, title: 'Shop sign', accent: '#ffb347', lines: [{ key: 'R', verb: known ? 'Read the sign:' : 'Read the sign', hanzi: known ? `${f.word.focus}?` : f.word.focus, rest: known ? '' : '· new word', onClick: r }] }, r };
          }
        }
      }
      // People chatting nearby: listen in.
      if (!ctx) {
        const chat = eng.learnPeopleNear(7, 6).find((q) => q.kind === 'chat' && coolLeft(`person:${q.name}`) === 0);
        if (chat && closer(chat.d)) {
          const r = () => overhearRef.current(chat.i, chat.name);
          ctx = { bubble: { id: `chat-${chat.i}`, anchor: { person: chat.i }, title: 'Locals chatting', accent: '#5db6e5', lines: [{ key: 'R', verb: 'Eavesdrop', hanzi: '听', rest: '· what are they saying?', onClick: r }] }, r };
        }
      }
      if (carStart) {
        // At a parked car the mission shares the bubble with whatever else is here (other keys).
        const mc = missionCtx();
        if (!ctx) ctx = mc;
        else if (mc && !ctx.bubble.lines.some((l) => l.key === 'E')) ctx.bubble.lines.push(mc.bubble.lines[0]);
      }
      // A landmark you are standing at: look at it.
      if (!ctx && !vp && n && spot && generic) {
        const p = eng.spotXZ(n.id);
        const open = () => handleInteractRef.current(spot);
        ctx = { bubble: { id: `spot-${n.id}`, anchor: p ? { x: p.x, y: 2.5, z: p.z } : null, lines: [{ key: 'E', verb: 'Look at', rest: short(n.name), onClick: open }] } };
      }
      // Walking towards something new: a quieter "walk up" prompt over it.
      if (!ctx && !vp) {
        let best: { a: Activity; d: number; p: { x: number; z: number } } | null = null;
        for (const a of availableActs()) {
          if (a.key === 'H' || a.key === 'Shift') continue;
          const p = a.at();
          if (!p) continue;
          const d = Math.hypot(p.x - t.x, p.z - t.z);
          if (d < 14 && (!best || d < best.d)) best = { a, d, p };
        }
        if (best) {
          ctx = { bubble: { id: `walkup-${best.a.id}`, anchor: { x: best.p.x, y: 2.6, z: best.p.z }, title: 'Walk up', lines: [{ key: best.a.key, verb: 'Learn', hanzi: best.a.hanzi, rest: `· ${best.a.who}` }] } };
        }
      }
    }
  }
  // A side-mission card is open: no world prompts behind or around it.
  if (missions.modal || orders.modal) ctx = null;
  if (gateRef.current) Object.assign(gateRef.current, { bubble: ctx?.bubble.id ?? null, keys: ctx?.bubble.lines.map((l) => l.key + ':' + (l.hanzi ?? l.verb)).join(',') ?? '', modal: Boolean(missions.modal), orderModal: orders.view ? orders.view.kind + '@' + (orders.stall?.id ?? '?') : false });
  if (!ctx?.bubble.lines.some((l) => l.key === 'E' && l.verb === 'Order')) foodRef.current = null;
  ctxRef.current = ctx;
  // E starts the mission only when its prompt is the one showing.
  offerRef.current = offer && (ctx?.bubble.id === `mission-${offer.m.id}` || ctx?.bubble.lines.some((l) => l.key === 'E' && l.hanzi === offer.m.cn)) ? offer : null;

  // Minimap blips for every activity you could start now (hanzi labels; nearest one is bigger).
  const mapBlips: MapBlip[] = [];
  if (engineRef.current) {
    const fare = fareRef.current;
    if (fare) mapBlips.push({ x: fare.x, z: fare.z, label: '$', color: '#7cc576', big: true });
    const sms = smsRef.current;
    if (sms?.hinted) mapBlips.push({ x: sms.x, z: sms.z, label: '信', color: '#5db6e5', big: true });
    // Side missions: yellow diamonds at each start; while one runs, its target with the place name.
    const mt = missions.hud.objective?.target;
    if (mt) mapBlips.push({ x: mt.x, z: mt.z, label: mt.caption.slice(0, 1), color: KEY_YELLOW, big: true, caption: mt.caption });
    // A lesson, tour stop or errand: where to go next.
    const lt = !mt && !missions.active ? lessons.hud.objective?.target : null;
    if (lt) mapBlips.push({ x: lt.x, z: lt.z, label: lt.caption.slice(0, 1), color: '#7fd1a8', big: true, caption: lt.caption });
    if (fare) mapBlips[0].caption = fare.dest.hanzi.replace(/^去/, '');
    if (!missions.active)
      for (const m of missionMarkers()) mapBlips.push({ x: m.x, z: m.z, label: m.glyph, color: m.done ? '#a3a3a3' : KEY_YELLOW, diamond: true });
    for (const a of availableActs()) {
      const p = a.at();
      if (p) mapBlips.push({ x: p.x, z: p.z, label: a.hanzi.slice(0, 1), color: '#ff5fa2' });
    }
    if (!fare && !mt && !lt && mapBlips.length) {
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
    // Police cars: flashing red/blue blips.
    const copFlash = Math.floor(Date.now() / 250) % 2 === 0;
    for (const c of telemetry.police ?? []) mapBlips.push({ x: c.x, z: c.z, label: '警', color: copFlash ? '#ef4444' : '#3b82f6' });
  }

  const learnedCount = VOCAB_LIST.filter((v) => isLearned(v.id)).length;
  const masteredCount = VOCAB_LIST.filter((v) => mastery[v.id] === 'mastered').length;
  const fluencyStars = Math.min(5, Math.floor(learnedCount / 4));
  const streetCred = 50 + learnedCount * 25 + masteredCount * 40 + bonusMoney;
  cashRef.current = streetCred;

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
        {/* CONTEXT PROMPT: pinned over whoever / whatever you can act on right now */}
        {ctx && <ContextBubble key={ctx.bubble.id} engine={engineRef.current} bubble={ctx.bubble} />}
        <VehiclePrompt engine={engineRef.current} hidden={Boolean(quiz || phoneOpen || lessonOpen || missions.modal || orders.modal)} />
        {dirCall && (
          <div
            key={dirCall.key}
            id="dir-call"
            className="fixed z-50 left-1/2 flex flex-col items-center pointer-events-none select-none zb-ui zb-shadow"
            style={{ bottom: 150, translate: '-50% 0', animation: 'zb-in 180ms cubic-bezier(.2,.8,.2,1) both' }}
          >
            <div className="flex items-baseline gap-3">
              <span className="zb-hz font-bold text-white leading-none" style={{ fontSize: 44 }}>{dirCall.d.hanzi}！</span>
              <span className="text-[18px] font-semibold" style={{ color: dirCall.result === 'bad' ? 'rgba(255,255,255,0.55)' : '#F2B33D' }}>{dirCall.d.pinyin}</span>
              {(dirCall.practice || dirCall.result) && <span className="text-[15px] text-white/80">{dirCall.d.english}</span>}
            </div>
            <div className="mt-1.5 text-[13px] text-white/80">
              {dirCall.result === 'ok' ? '对！ +$5 tip' : dirCall.result === 'bad' ? (dirCall.practice ? 'Practice: no penalty' : 'Wrong turn · fare −$10') : dirCall.practice ? 'Practice round' : ''}
            </div>
          </div>
        )}
        <div className="fixed left-1/2 z-20 pointer-events-none select-none" style={{ bottom: 120, transform: 'translateX(-50%)' }}>
          {telemetry.nearest && !telemetry.isDriving ? null : showBootHint && !lessons.view ? (
            <div id="boot-hint" className="zb-ui zb-shadow zb-in text-[14px] text-white/85 leading-relaxed text-center">
              Use <PhysicalKeycap label="W" />
              <PhysicalKeycap label="A" />
              <PhysicalKeycap label="S" />
              <PhysicalKeycap label="D" /> to walk South Bridge Rd, or press{' '}
              <PhysicalKeycap label="Tab" /> for your phone.
            </div>
          ) : null}

        </div>
        </>
      )}

      {/* =================================================================
          TOP-RIGHT: PURE UNDERSTATED GTA V CASH & ACTIVE STARS ONLY
          (Zero logo spam, zero wireframe stars, zero floating yellow buttons!)
          ================================================================= */}
      <div
        className="fixed right-4 z-20 flex flex-col items-end gap-1 pointer-events-none select-none"
        style={{
          top: 'calc((12px + 52px * var(--hudq, 1)) / var(--hudq, 1))',
          zoom: 'var(--hudq, 1)' as unknown as number,
          textShadow: '0 1px 2px rgba(0,0,0,0.85), 0 0 8px rgba(0,0,0,0.35)',
        }}
      >
        {fluencyStars > 0 && (
          <div className="flex items-center gap-1">
            {Array.from({ length: fluencyStars }).map((_, idx) => (
              <Star key={idx} className="w-3 h-3 fill-white text-white" />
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
              <span className="text-[20px] font-bold" style={{ color: cashPop.amount < 0 ? '#ff6b6b' : '#9ff2b0' }}>
                {(() => { const m = Math.abs(cashPop.amount); const t = Number.isInteger(Math.round(m * 100) / 100) ? String(Math.round(m)) : m.toFixed(2); return cashPop.amount < 0 ? `-$${t}` : `+$${t}`; })()}
              </span>
              {cashPop.amount > 0 && cashPop.streak >= 2 && <span className="text-[11px] font-bold tracking-wide text-[#ffd23f]">COMBO x{cashPop.streak}</span>}
            </div>
          )}
          <div
            className="text-[17px] font-bold tracking-tight text-[#8fd39a] leading-none tabular-nums"
            style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            ${streetCred.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(Math.round(streetCred * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 })}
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
        <ViceMiniMap telemetry={telemetry} blips={mapBlips} />
      </div>
      <ViceHud />
      <LearnUiRoot engine={engineRef.current} />
      <BadgesPanel />
      <LearnLayer engine={engineRef.current} tel={() => telRef.current} blocked={Boolean(quiz || activeInteraction || phoneOpen || lessonOpen || missions.modal || orders.modal || lessons.view)} />
      <ClassLayer engine={engineRef.current} tel={() => telRef.current} blocked={quiz ? 'quiz' : activeInteraction ? 'talking' : phoneOpen ? 'phone' : lessonOpen ? 'lesson card' : missions.modal || missions.active ? 'mission' : orders.modal ? 'order' : lessons.view ? `lesson ${lessons.view.s.step}` : false} />
      <ControlsHelp driving={telemetry.isDriving} suppressed={Boolean(quiz || activeInteraction || phoneOpen || lessonOpen || missions.modal || orders.modal || lessons.view)} />
      <RadioLayer suppressed={Boolean(quiz || activeInteraction || phoneOpen || lessonOpen || missions.modal || orders.modal || lessons.view)} />
      <MissionLayer engine={engineRef.current} markers={missionMarkers} player={playerXZ} hideMarkers={Boolean(phoneOpen || quiz || activeInteraction || orders.modal || lessons.modal)} />
      <LessonsLayer
        engine={engineRef.current}
        tel={() => telRef.current}
        blocked={Boolean(quiz || activeInteraction || phoneOpen || lessonOpen || missions.modal || orders.modal)}
        ready={Boolean(telemetry.tilesLoaded && (window as unknown as { __zbTitleGone?: boolean }).__zbTitleGone)}
        zouKnown={Boolean(progression.hasBadge('zou') && !lessons.act)}
        missionIds={() => missions.available((id) => progression.hasBadge(id)).map((m) => m.id)}
      />
      <OrderLayer cash={() => cashRef.current} />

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
                gear={telemetry.gear}
              />
            </div>
          ) : (
            <div
              className="pointer-events-none text-right pb-1 select-none"
              style={{ textShadow: '0 2px 8px rgba(0,0,0,0.92), 0 1px 2px rgba(0,0,0,0.95)' }}
            >
              <div className="text-[15px] font-semibold tracking-tight text-white/90 leading-snug" style={{ zoom: 'calc(var(--hudq, 1) / var(--hud, 1.35))' as unknown as number }}>
                {toNaturalTitle(telemetry.zoneName)}
              </div>
              <div className="text-[11px] font-cn text-zinc-300/85 tracking-wide" style={{ zoom: 'calc(var(--hudq, 1) / var(--hud, 1.35))' as unknown as number }}>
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
          onAnswer={(ok, i) => {
            const done = quiz.onDone;
            setQuiz(null);
            done(ok, i);
          }}
          onClose={() => {
            const done = quiz.onDone;
            const staked = Boolean(quiz.stakes && !quiz.stakes.startsWith('Practice'));
            setQuiz(null);
            // Walking away from a test counts as failing it (no free re-rolls).
            if (staked) done(false, -1);
            else engineRef.current?.resolveHandshake(null);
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
