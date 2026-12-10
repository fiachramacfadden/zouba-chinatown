import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Volume2, X } from 'lucide-react';
import type { GameEngine, HudTelemetry } from '../../game/GameEngine';
import { listen } from '../../services/geminiClient';
import { learnUi, learnUiStore } from '../../ui/learnUi';
import { LEX } from '../../learn/lexicon';
import { hanOf, syllables } from '../../learn/pinyin';
import { phrasebook, reviewQuestion, type ReviewQ } from '../../learn/phrasebook';
import { quizAllowed } from '../../learn/taught';
import { lessons, idsInText, type View } from '../../lessons/runner';
import { lessonStore, type SubMode } from '../../lessons/store';
import { LESSONS, LESSON_BY_ID, lessonTeachIds } from '../../lessons/content';
import { TOUR } from '../../lessons/tour';
import { OVERHEARD, RADIO, RADIO_STATION } from '../../lessons/listening';
import { REVIEW_MOMENTS } from '../../lessons/review';
import { TEACHER, TEACHER_SAYS } from '../../lessons/teacher';
import type { Line } from '../../lessons/types';
import { IconButton, K, More, Pill, Row, Speech, isFresh, pager, usePages } from '../../ui/kit';
import { BUDGET, brief, countWords } from '../../ui/words';
import { ToneHanzi, TonePinyin, ToneMark, ToneScope } from '../learn/ToneText';
import { SayGate, sayGateState } from './SayGate';

/*
 * The lesson layer (src/lessons): 黄老师's lessons, the walking tour, phone errands, and the
 * listening content (overheard conversations, the car radio), plus context review moments.
 *  - Nothing here ever pops up while you drive except the radio (which you can turn off).
 *  - The teacher texts at natural moments only; a text is a small toast, never a modal.
 *  - Keys while a lesson card is open: Enter continue, 1-4 answer, L listen again, Esc leave.
 *    Y takes the action in a text from the teacher.
 */

const say = (hz: string, py?: string) => {
  const t = hz.replace(/……|…/g, '').trim();
  if (t) listen(t, py).catch(() => undefined);
};

function useLessons() {
  return useSyncExternalStore(
    (f) => lessons.subscribe(f) as unknown as () => void,
    () => lessons.version
  );
}
function useStore() {
  return useSyncExternalStore(
    (f) => lessonStore.subscribe(f) as unknown as () => void,
    () => lessonStore.version()
  );
}

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
};

// ---------------------------------------------------------------- small pieces
const QUIET = { color: 'var(--zb-text-2)' } as const;
const gloss = (en: string) => en.split(/[;(]/)[0].trim();

/** The teacher's avatar: a plain monogram, like a contact photo placeholder. */
export const TeacherAvatar: React.FC<{ size?: number; live?: boolean }> = ({ size = 34, live }) => (
  <span className="ls-avatar zb-hz" data-live={live ? '' : undefined} style={{ width: size, height: size, fontSize: size * 0.48 }} lang="zh-Hans" aria-hidden>
    黄
  </span>
);

/** A line of Mandarin with the subtitle mode applied (hanzi + pinyin + English, … , off). Tap to hear it. */
export const SubLine: React.FC<{ l: Line; mode?: SubMode; size?: number; forceEn?: boolean; speaker?: boolean }> = ({ l, mode = 'all', size = 18, forceEn, speaker = true }) => {
  // a whole sentence shows hanzi and pinyin; its English comes on a tap (which also plays it). A word
  // or a two-word phrase keeps its gloss.
  const [asked, setAsked] = useState(false);
  const last = useRef(l.hz);
  if (last.current !== l.hz) {
    last.current = l.hz;
    if (asked) setAsked(false);
  }
  if (mode === 'off') return null;
  const showPy = mode === 'all' || mode === 'hzpy';
  const sentence = hanOf(l.hz).length > 4;
  const showEn = forceEn || asked || (mode === 'all' && l.showEn !== false && !sentence);
  return (
    <div className="ls-line">
      {speaker && <div className="ls-who">{l.who}</div>}
      <button
        type="button"
        onClick={() => {
          say(l.hz, l.py);
          if (l.showEn !== false || forceEn) setAsked(true);
        }}
        className="ls-line-hz"
        title="Listen, and see it in English"
        aria-label={`Listen: ${l.en}`}
      >
        <ToneHanzi hz={l.hz} py={l.py} style={{ fontSize: size, lineHeight: 1.3 }} />
      </button>
      {showPy && <TonePinyin py={l.py} className="ls-line-py" style={QUIET} />}
      {showEn && <div className="ls-line-en">{l.en}</div>}
    </div>
  );
};

/** A dialogue: the speaker's name only where it changes. */
const Lines: React.FC<{ lines: Line[]; mode: SubMode; size?: number; max?: number }> = ({ lines, mode, size = 17, max = 6 }) => (
  <div className="ls-lines">
    {lines.slice(0, max).map((l, i) => (
      <SubLine key={i} l={l} mode={mode} size={size} speaker={i === 0 ? lines.some((x) => x.who !== l.who) : lines[i - 1].who !== l.who} />
    ))}
  </div>
);

/** A dialogue shown `per` lines at a time (one exchange): Enter turns the page before it moves on. */
const PagedLines: React.FC<{ lines: Line[]; mode: SubMode; per: number; size?: number; id: string }> = ({ lines, mode, per, size = 18, id }) => {
  const { page, i, n } = usePages(lines, per, id);
  const named = lines.some((x) => x.who !== lines[0].who);
  return (
    <div className="ls-lines" key={i} data-page={`${i + 1}/${n}`}>
      {page.map((l, k) => (
        <SubLine key={k} l={l} mode={mode} size={size} speaker={named} />
      ))}
    </div>
  );
};

const Dots: React.FC<{ i: number; n: number }> = ({ i, n }) =>
  n > 8 ? (
    <div className="zb-en zb-num zb-halo" style={{ fontSize: 12 }}>
      {i + 1}/{n}
    </div>
  ) : n > 1 ? (
    <div className="ls-dots" aria-label={`step ${i + 1} of ${n}`}>
      {Array.from({ length: n }).map((_, k) => (
        <i key={k} data-on={k <= i ? '' : undefined} />
      ))}
    </div>
  ) : null;

/** The continue pill: 好 (or another short word), Enter. */
const Go: React.FC<{ hz?: string; py?: string; label: string; onClick?: () => void }> = ({ hz = '好', py = 'hǎo', label, onClick }) => (
  <Pill id="ls-continue" k="↵" hz={hz} py={py} tone="acc" aria-label={label} onClick={() => { if (!pager.step?.()) (onClick ?? (() => lessons.cont()))(); }} />
);
const Leave: React.FC<{ label: string; onClick?: () => void; i?: number }> = ({ label, onClick, i = 2 }) => (
  <IconButton label={`${label} (Esc)`} quiet small i={i} onClick={onClick ?? (() => lessons.quit())} style={{ alignSelf: 'center' }}>
    <X size={18} strokeWidth={1.75} />
  </IconButton>
);
const Play: React.FC<{ onClick: () => void; id?: string; i?: number }> = ({ onClick, id, i = 1 }) => (
  <IconButton id={id} label="Listen (L)" i={i} onClick={onClick}>
    <Volume2 size={20} strokeWidth={1.75} />
  </IconButton>
);

/** One word: hanzi, pinyin, English; alone on the card it also gets its one usage note. Tap to hear it. */
const WordCard: React.FC<{ id: string; big?: boolean }> = ({ id, big }) => {
  const e = LEX[id];
  if (!e) return null;
  const sy = syllables(e.py);
  const full = big ? e.sg ?? e.how : null;
  // one short usage note sits on the card; a longer one waits behind "More"
  const note = full && countWords(full) <= BUDGET.bubble ? full : null;
  return (
    <button type="button" className="ls-word" data-big={big ? '' : undefined} onClick={() => say(e.hz, e.py)} title="Listen (L)">
      <ToneHanzi hz={e.hz} py={e.py} className="ls-word-hz" />
      <span className="ls-word-py">
        <TonePinyin py={e.py} style={QUIET} />
        <span className="flex gap-0.5">{sy.map((x, i) => <ToneMark key={i} tone={x.tone} size={13} />)}</span>
      </span>
      <span className="ls-word-en">{big ? e.en : gloss(e.en)}</span>
      {note && <span className="ls-word-note">{note}</span>}
    </button>
  );
};
const wordMore = (id: string) => {
  const e = LEX[id];
  const full = e?.sg ?? e?.how;
  return full && countWords(full) > BUDGET.bubble ? full : null;
};

/** A word as a chip: hanzi and a short gloss. Tap to hear it. */
const WordRow: React.FC<{ id: string }> = ({ id }) => {
  const e = LEX[id];
  if (!e) return null;
  return (
    <button type="button" onClick={() => say(e.hz, e.py)} className="zb-chip" title={`${e.py} · listen`}>
      <ToneHanzi hz={e.hz} py={e.py} className="zb-hz" />
      <span className="zb-en">{gloss(e.en)}</span>
    </button>
  );
};

const SignArt: React.FC<{ sign: NonNullable<import('../../game/progression').QuizDef['sign']> }> = ({ sign }) => (
  <div className="ls-sign zb-hz" style={{ background: sign.bg, color: sign.fg }} lang="zh-Hans">
    {sign.text}
  </div>
);

// ---------------------------------------------------------------- the lesson card

/**
 * A lesson step: a compact dock at the bottom centre (the world stays in view). Progress is a row of
 * dots, the step itself one small card, and what you can do a row of pills (Enter, 1-4, L, Esc).
 */
const LessonCard: React.FC<{ v: View; subs: SubMode }> = ({ v, subs }) => {
  const s = v.s;
  const a = v.act;
  const mode = subs === 'off' ? 'hz' : subs;
  const py = (l: Line) => (mode === 'hz' ? undefined : l.py);
  const en = (l: Line, force?: boolean) => (force ? true : mode === 'all' && l.showEn !== false ? undefined : false);
  let body: React.ReactNode = null;
  let note: React.ReactNode = null;
  let acts: React.ReactNode = <Go label="Continue" />;
  if (s.step === 'intro') {
    const b = brief(s.text);
    body = (
      <>
        <p className="ls-text" data-words="brief">{b.head}</p>
        <More text={b.rest} />
      </>
    );
    acts = (
      <>
        <Go label="Start" />
        <Leave label="Not now" />
      </>
    );
  } else if (s.step === 'model') {
    body = <PagedLines lines={s.lines} mode={mode} per={2} id={`${a.id}-model`} />;
    acts = (
      <>
        <Go label="Got it" />
        <Play onClick={() => playLines(s.lines)} />
      </>
    );
  } else if (s.step === 'teach') {
    body =
      s.ids.length > 3 ? (
        <div className="zb-row">{s.ids.map((id) => <WordRow key={id} id={id} />)}</div>
      ) : (
        <>
          <div className="ls-words">{s.ids.map((id) => <WordCard key={id} id={id} big={s.ids.length === 1} />)}</div>
          {s.ids.length === 1 && <More text={wordMore(s.ids[0])} />}
        </>
      );
  } else if (s.step === 'focus') {
    // the one place tone colours show: a focus card that is about tones, opened by the player, in muted tints
    body = (
      <ToneScope.Provider value={/tone/i.test(s.focus.title)}>
        <div className="ls-title">{s.focus.title}</div>
        {!s.focus.examples?.length && <p className="ls-text" data-words="brief">{brief(s.focus.body).head}</p>}
        {s.focus.examples?.slice(0, 2).map((x, i) => (
          <button key={i} type="button" onClick={() => say(x[0], x[1])} className="ls-example">
            <ToneHanzi hz={x[0]} py={x[1]} style={{ fontSize: 17 }} /> <TonePinyin py={x[1]} style={{ ...QUIET, fontSize: 13 }} /> <span className="zb-en" style={{ fontSize: 13 }}>{x[2]}</span>
          </button>
        ))}
        {s.focus.words?.length ? <div className="zb-row" style={{ marginTop: 8, justifyContent: 'flex-start' }}>{s.focus.words.slice(0, 3).map((id) => <WordRow key={id} id={id} />)}</div> : null}
        <More label="Why" text={s.focus.examples?.length ? s.focus.body : brief(s.focus.body).rest} />
      </ToneScope.Provider>
    );
  } else if (s.step === 'line') {
    body = (
      <Speech key={s.line.hz} hz={s.line.hz} py={py(s.line)} en={s.line.en} showEn={en(s.line)} onHear={() => say(s.line.hz, s.line.py)}>
        <span className="zb-bubble-ctx" style={{ marginTop: 4, marginBottom: 0 }}>{s.line.who}</span>
      </Speech>
    );
  } else if (s.step === 'ask') {
    const q = s.ask;
    const lang = q.optionLang ?? 'both';
    const reveal = s.result === 'right' || s.result === 'shown';
    const said = s.reply ?? q.line;
    body = (
      <>
        {said && <Speech key={said.hz} hz={said.hz} py={py(said)} en={said.en} showEn={en(said, Boolean(s.reply))} onHear={() => say(said.hz, said.py)} />}
        {q.sign && <SignArt sign={q.sign} />}
      </>
    );
    note = brief(s.result === 'wrong' || s.result === 'shown' ? q.hint : q.prompt, BUDGET.note).head;
    acts = (
      <>
        {q.options.map((o, i) => {
          const right = i === q.correctIndex || q.accept?.includes(i);
          const state = s.picked === i ? (right ? 'yes' : 'no') : reveal && i === q.correctIndex ? 'yes' : s.result ? 'off' : undefined;
          return lang === 'english' ? (
            <Pill key={i} data-opt={i} i={i} k={String(i + 1)} state={state} en={o.english} py={reveal ? `${o.hanzi} ${o.pinyin}` : undefined} onClick={() => lessons.pick(i)} />
          ) : (
            <Pill key={i} data-opt={i} i={i} k={String(i + 1)} state={state} hz={o.hanzi} py={o.pinyin} en={reveal || (lang !== 'hanzi' && isFresh(o.hanzi)) ? gloss(o.english) : undefined} onClick={() => lessons.pick(i)} />
          );
        })}
        {q.audio && <Play i={q.options.length} onClick={() => say(q.audio!)} />}
        {s.result && (s.result === 'wrong' ? <Go hz="再来" py="zài lái" label="Try again" /> : <Go label="Continue" />)}
      </>
    );
  } else if (s.step === 'stop') {
    const st = s.stop;
    body = (
      <>
        <div className="ls-title">
          <span className="zb-hz" lang="zh-Hans">{st.cn}</span> <span style={QUIET}>{st.title}</span>
        </div>
        <PagedLines lines={st.story.slice(0, 3)} mode={mode} per={1} size={18} id={`${st.id}-story`} />
        <div className="zb-row" style={{ marginTop: 10, justifyContent: 'flex-start' }}>{st.teach.slice(0, 3).map((id) => <WordRow key={id} id={id} />)}</div>
        <More label="History" text={st.background} />
      </>
    );
    acts = (
      <>
        <Go label="Your task" />
        <Play onClick={() => playLines(st.story)} />
      </>
    );
  } else if (s.step === 'message') {
    body = (
      <>
        <div className="ls-who">{s.e.fromCn}</div>
        <SubLine l={s.e.msg} mode={mode} size={18} speaker={false} />
        {s.e.teach?.length ? <div className="zb-row" style={{ marginTop: 8, justifyContent: 'flex-start' }}>{s.e.teach.slice(0, 3).map((id) => <WordRow key={id} id={id} />)}</div> : null}
      </>
    );
    acts = (
      <>
        <Go label="On it" />
        <Leave label="Later" />
      </>
    );
  } else if (s.step === 'debrief') {
    body = (
      <>
        {s.asked > 0 && (
          <div className="ls-title zb-num">
            {s.firstTry}/{s.asked}
            {s.firstTry === s.asked && <span className="zb-hz" lang="zh-Hans"> 很好！</span>}
          </div>
        )}
        <Lines lines={s.locals} mode="all" size={18} max={1} />
        <More label="Why" text={s.note} />
      </>
    );
    acts = (
      <>
        {s.next ? (
          <Go
            hz={s.next.cn}
            py=""
            label={`Next: ${s.next.cn}`}
            onClick={() => {
              lessons.chainNext = true;
              lessons.cont();
            }}
          />
        ) : (
          <Go label="Done" />
        )}
        {s.replay.length > 0 && <Play id="ls-replay" onClick={() => playLines(s.replay)} />}
        {s.next && <Leave label="Go explore" onClick={() => lessons.cont()} />}
      </>
    );
  } else if (s.step === 'done') {
    body = (
      <>
        <SubLine l={s.line} mode="all" size={18} speaker={false} />
        <More text={s.note} />
      </>
    );
    note = <span className="zb-num">+${s.reward}</span>;
  }
  // a bare bubble or sign needs no card around it
  const bare = s.step === 'line' || s.step === 'ask';
  return (
    <div id="lesson-card" data-step={s.step} className="zb-dock ls-dock" role="dialog" aria-label={`${a.cn} ${a.title}`}>
      <Dots i={v.phase} n={v.phases} />
      {body && (bare ? body : <div key={`${s.step}-${v.phase}`} className="zb-card ls-card zb-in">{body}</div>)}
      {note && <div className="zb-note" style={{ animation: 'none' }}>{note}</div>}
      <Row>{acts}</Row>
    </div>
  );
};

/** L on a dialogue: one explicit request, so the lines play as one clip. */
function playLines(lines: Line[]) {
  say(lines.map((l) => l.hz).join('，'));
}

// ---------------------------------------------------------------- the opening (first steps)

/**
 * The teacher's first text: one word to get you moving. A small dock at the bottom centre. A new player
 * starts frozen: hold Space and say 走 (Gemini scores it) to walk. Once walking is open, walking off
 * closes it.
 */
const OpeningCard: React.FC<{ locked: boolean; onZou?: (how: 'said' | 'anyway') => void }> = ({ locked, onZou }) => (
  <div id="opening-card" className="zb-dock ls-dock" data-locked={locked ? '' : undefined}>
    <div className="zb-note" style={{ display: 'flex', alignItems: 'center', gap: 8, animation: 'none' }}>
      <TeacherAvatar size={22} live />
      <span>{locked ? <>Say <span className="zb-hz" lang="zh-Hans">走</span> to walk. Then find me at Maxwell.</> : 'Find me at Maxwell.'}</span>
    </div>
    <button type="button" className="zb-card ls-word zb-in" data-big="" onClick={() => say('走', 'zǒu')} title="Hear it">
      <span className="ls-word-hz zb-hz" lang="zh-Hans">走</span>
      <span className="ls-word-py" style={QUIET}>zǒu</span>
      <span className="ls-word-en">walk; go</span>
    </button>
    {locked && onZou ? (
      <Row>
        <SayGate
          hz="走"
          py="zǒu"
          en="walk; go"
          verb="walk"
          onPass={() => {
            onZou('said');
            setTimeout(() => lessons.view?.s.step === 'opening' && lessons.cont(), 1400);
          }}
          onAnyway={() => {
            onZou('anyway');
            lessons.cont();
          }}
        />
        <Leave label="Skip lessons" />
      </Row>
    ) : (
      <Row>
        <Pill k="↵" hz="好" py="hǎo" tone="acc" aria-label="OK" onClick={() => lessons.cont()} />
        <span className="ls-keys" aria-label="Walk with W A S D">
          <K>W</K>
          <K>A</K>
          <K>S</K>
          <K>D</K>
        </span>
        <Leave label="Skip lessons" />
      </Row>
    )}
  </div>
);

// ---------------------------------------------------------------- the layer

interface Props {
  engine: GameEngine | null;
  tel: () => HudTelemetry;
  /** another card, quiz, mission card or the phone is open */
  blocked: boolean;
  /** the world is up and the title screen gone */
  ready: boolean;
  /** the player has already learned 走 (a returning player): no opening */
  zouKnown: boolean;
  /** side missions available now (for the teacher's "before you try it" text) */
  missionIds: () => string[];
  /** a new player cannot walk yet: her opening asks them to say 走 */
  zouLocked?: boolean;
  /** 走 said (Gemini passed it) or the "walk anyway" fallback taken: open walking */
  onZou?: (how: 'said' | 'anyway') => void;
}

export const LessonsLayer: React.FC<Props> = ({ engine, tel, blocked: blockedIn, ready, zouKnown, missionIds, zouLocked = false, onZou }) => {
  // the teacher's class on Z owns the screen: her other cards and ambient moments wait
  const classUp = useSyncExternalStore(learnUiStore.subscribe, () => learnUi.claimed('class'));
  const blocked = blockedIn || classUp;
  useLessons();
  useStore();
  const v = lessons.view;
  const subs = lessonStore.settings.subs;
  const [sub, setSub] = useState<{ l: Line; key: number; radio?: boolean } | null>(null);
  const [qc, setQc] = useState<{ q: ReviewQ; picked: number | null; at: { x: number; z: number } } | null>(null);
  const qcRef = useRef(qc);
  qcRef.current = qc;
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const openAt = useRef<{ x: number; z: number } | null>(null);

  // The opening: teach 走 once, then get out of the way.
  useEffect(() => {
    if (!ready) return;
    if (lessonStore.state.opened || zouKnown || lessonStore.isDone('first-steps')) {
      if (!lessonStore.state.opened) lessonStore.setOpened();
      lessons.openingDue = false;
      return;
    }
    // Wait until the street is actually playable (people and cars in), then a short beat.
    // Playable also means smooth: what streams in just after the people and cars (the crowd, the shop
    // fronts) can hold the frame rate down for a few seconds, and her card is a walking lesson.
    const t0 = performance.now();
    let fired = false;
    let frame = 1000, last = performance.now(), raf = 0;
    const tick = () => { const now = performance.now(); frame += (now - last - frame) * 0.15; last = now; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const iv = setInterval(() => {
      const m = (engine as unknown as { loadMarks?: Record<string, number> } | null)?.loadMarks;
      const playable = (Boolean(m?.world && m?.people && m?.cars) && frame < 50) || performance.now() - t0 > 25_000;
      if (!playable || fired) return;
      fired = true;
      clearInterval(iv);
      cancelAnimationFrame(raf);
      setTimeout(() => {
        lessons.openingDue = false;
        if (lessons.act) return;
        const p = tel();
        openAt.current = { x: p.x, z: p.z };
        lessons.startLesson('first-steps');
      }, 1500);
    }, 400);
    return () => { clearInterval(iv); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Walk away from the opening card: that is "OK, I've got it" (走 learned by doing).
  useEffect(() => {
    const iv = setInterval(() => {
      const view = lessons.view;
      if (view?.s.step !== 'opening') return;
      const p = tel();
      const o = openAt.current;
      if (!o || Math.hypot(p.x - o.x, p.z - o.z) > 12) openAt.current = { x: p.x, z: p.z };
      else if (Math.hypot(p.x - o.x, p.z - o.z) > 3) lessons.cont();
    }, 250);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Skipping the opening: one quiet line, then the teacher waits in the phone.
  const prevAct = useRef(lessons.act);
  useEffect(() => {
    const was = prevAct.current;
    prevAct.current = lessons.act;
    if (was?.id === 'first-steps' && !lessons.act && !lessonStore.isDone('first-steps')) lessons.text(TEACHER_SAYS.skipped);
  });

  // Keys: only while one of our cards is up (and nothing else is on top).
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey) return;
      const view = lessons.view;
      const quick = qcRef.current;
      if (e.code === 'KeyY' && !e.repeat && lessons.toast?.action && !blockedRef.current) {
        lessons.act_on(lessons.toast);
        e.preventDefault();
        return;
      }
      if (quick && !view && /^Digit[1-4]$/.test(e.code)) {
        answerQc(Number(e.code.slice(5)) - 1);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (!view || blockedRef.current) return;
      const s = view.s;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        if (s.step === 'ask' && !s.result) return;
        if (s.step === 'opening' && sayGateState.up) {
          // frozen until 走 is said: Enter is only "walk anyway", once the card offers it
          if (sayGateState.fallback) sayGateState.anyway();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (pager.step?.()) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (s.step === 'debrief' && s.next) lessons.chainNext = true;
        lessons.cont();
      } else if (e.code === 'Escape') {
        if (s.step === 'debrief') lessons.cont();
        else lessons.quit();
      } else if (/^Digit[1-4]$/.test(e.code) && s.step === 'ask') {
        lessons.pick(Number(e.code.slice(5)) - 1);
      } else if (e.code === 'KeyL') {
        if (s.step === 'ask') say(s.ask.audio ?? s.ask.line?.hz ?? '');
        else if (s.step === 'line') say(s.line.hz, s.line.py);
        else if (s.step === 'model') playLines(s.lines);
        else if (s.step === 'stop') playLines(s.stop.story);
        else if (s.step === 'teach') s.ids.slice(0, 1).forEach((id) => LEX[id] && say(LEX[id].hz, LEX[id].py));
        else if (s.step === 'opening') say('走', 'zǒu');
        else return;
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------- the 1 Hz world loop
  const lastQc = useRef(performance.now() + 60_000);
  const heardAt = useRef<Record<string, number>>({});
  const radio = useRef({ next: 0, i: 0, playing: false });
  const stillRef = useRef({ x: 0, z: 0, since: 0 });
  const busyPlaying = useRef(false);
  useEffect(() => {
    const iv = setInterval(() => {
      const t = tel();
      const now = performance.now();
      lessons.tick(now, missionIds());
      const st = stillRef.current;
      if (Math.hypot(t.x - st.x, t.z - st.z) > 0.8) Object.assign(st, { x: t.x, z: t.z, since: now });
      const still = now - st.since;
      const free = !blockedRef.current && !lessons.view;
      // A quick check is dismissed by walking away from where it came up.
      const q = qcRef.current;
      if (q && Math.hypot(t.x - q.at.x, t.z - q.at.z) > 8) setQc(null);

      // Car radio: short segments, only while driving and only if it is on.
      if (t.isDriving && lessonStore.settings.radio && !blockedRef.current) {
        const r = radio.current;
        if (!r.next) r.next = now + 20_000;
        if (now > r.next && !busyPlaying.current) {
          const pool = RADIO.filter((x) => !x.after || lessonStore.isDone(x.after));
          const seg = pool[r.i++ % pool.length];
          r.next = now + 70_000 + Math.random() * 40_000;
          if (seg) playSegment(seg.lines, true, seg.uses);
        }
      } else if (!t.isDriving) radio.current.next = 0;

      if (t.isDriving || !free || busyPlaying.current) return;
      // Overheard: stand near a stall, a bus stop or a temple for a moment and you hear people.
      if (still > 2500) {
        for (const o of OVERHEARD) {
          if (o.after && !lessonStore.isDone(o.after)) continue;
          if (now - (heardAt.current[o.id] ?? -Infinity) < 8 * 60_000) continue;
          const p = engine?.spotXZ(o.spot);
          if (!p || Math.hypot(p.x - t.x, p.z - t.z) > o.r) continue;
          heardAt.current[o.id] = now;
          lessonStore.heard(o.id);
          playSegment(o.lines, false, o.uses);
          return;
        }
      }
      // Context review: something you learned is due, and you are standing right where it belongs.
      // Rare: at most one every six minutes, only for due words that were taught, never driving.
      if (still > 2000 && !qcRef.current && now - lastQc.current > 6 * 60_000) {
        const ids = contextIds(t);
        const due = new Set(phrasebook.due().map((e) => e.id));
        // First choice: an authored moment (someone here needs the word). Else a plain recognise card.
        const nearSpot = (spot: string, r: number) => {
          const p = engine?.spotXZ(spot);
          return Boolean(p && Math.hypot(p.x - t.x, p.z - t.z) < r);
        };
        const moment = lessons.reviewMomentHere(due, nearSpot);
        if (moment && lessons.startReview(moment.id) === true) {
          lastQc.current = now;
          return;
        }
        for (const id of ids) {
          if (!due.has(id)) continue;
          const rq = reviewQuestion(id, 'recognise');
          if (!rq) continue;
          // The gate, as for every question: only taught words, as target and as options.
          const asQuiz = { options: rq.options.map((o) => ({ hanzi: o.hz, pinyin: o.py, english: o.en })), correctIndex: rq.correct, tests: [rq.entry.hz] };
          if (!quizAllowed(asQuiz)) continue;
          lastQc.current = now;
          setQc({ q: rq, picked: null, at: { x: t.x, z: t.z } });
          break;
        }
      }
    }, 1000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  /** Words that belong to where you are standing: the lessons, overheard lines and tour stops here. */
  const contextIds = (t: HudTelemetry) => {
    const out: string[] = [];
    const near = (spot: string, r: number) => {
      const p = engine?.spotXZ(spot);
      return Boolean(p && Math.hypot(p.x - t.x, p.z - t.z) < r);
    };
    for (const l of LESSONS) if (l.task.kind === 'talk' && 'spot' in l.task.place && near(l.task.place.spot, 12)) out.push(...lessonTeachIds(l));
    for (const o of OVERHEARD) if (near(o.spot, o.r + 4)) out.push(...o.uses);
    for (const s of TOUR.stops) if ('spot' in s.place && near(s.place.spot, (s.place.r ?? 10) + 4)) out.push(...s.teach);
    return [...new Set(out)].filter((id) => LEX[id]);
  };

  const answerQc = (i: number) => {
    const q = qcRef.current;
    if (!q || q.picked !== null) return;
    const ok = i === q.q.correct;
    phrasebook.review(q.q.id, ok);
    lessonStore.encounter([q.q.id]);
    setQc({ ...q, picked: i });
    setTimeout(() => setQc((c) => (c && c.q === q.q ? null : c)), ok ? 1600 : 3200);
  };
  useEffect(() => {
    if (!qc || qc.picked !== null) return;
    const t = setTimeout(() => setQc((c) => (c === qc ? null : c)), 14_000);
    return () => clearTimeout(t);
  }, [qc]);

  const playSegment = (lines: Line[], isRadio: boolean, uses: string[]) => {
    busyPlaying.current = true;
    lessonStore.encounter(uses);
    let t = 0;
    lines.forEach((l, k) => {
      setTimeout(() => {
        lessonStore.encounter(idsInText(l.hz));
        setSub({ l, key: Date.now() + k, radio: isRadio });
      }, t);
      t += 1800 + hanOf(l.hz).length * 330;
    });
    setTimeout(() => {
      setSub(null);
      busyPlaying.current = false;
    }, t + 400);
  };

  // ---------------------------------------------------------------- render
  const t = tel();
  const hud = lessons.hud;
  const toast = lessons.toast;
  const opening = v?.s.step === 'opening';
  const showCard = v && !opening && !blocked;
  const showSheet = !v && hud.objective && !blocked && !t.isDriving && hud.sheet.length > 0;
  return (
    <>
      {opening && !blocked && <OpeningCard locked={zouLocked} onZou={onZou} />}
      {showCard && <LessonCard v={v} subs={subs} />}

      {/* top right, under the clock: what the task needs, and a text from the teacher */}
      {((showSheet) || (toast && !blocked && !v)) && (
        <div className="ls-side">
          {showSheet && (
            <div id="lesson-sheet" className="ls-side-card zb-in">
              {hud.sheet.slice(0, 3).map((id) => <WordRow key={id} id={id} />)}
              <IconButton label={`Stop this ${lessons.act?.kind ?? 'lesson'}`} quiet small onClick={() => lessons.quit()} style={{ background: 'none', animation: 'none' }}>
                <X size={16} strokeWidth={1.75} />
              </IconButton>
            </div>
          )}
          {toast && !blocked && !v && (
            <div id="teacher-toast" className="ls-side-card ls-toast zb-in">
              <div className="ls-who" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {toast.fromCn === TEACHER.cn ? <TeacherAvatar size={22} /> : null}
                <span className="zb-hz" lang="zh-Hans">{toast.fromCn}</span>
              </div>
              {toast.line ? <SubLine l={toast.line} mode={subs === 'off' ? 'hz' : subs} size={16} speaker={false} /> : <div className="ls-text" data-words="brief">{brief(toast.text ?? '').head}</div>}
              {toast.action && (
                <div className="zb-row" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                  <Pill k="Y" en={toast.action.label} tone="acc" onClick={() => lessons.act_on(toast)} style={{ animation: 'none' }} />
                </div>
              )}
              <IconButton className="zb-icon ls-toast-x" label="Later (it stays in your phone)" quiet small onClick={() => lessons.dismissToast()} style={{ background: 'none', animation: 'none' }}>
                <X size={16} strokeWidth={1.75} />
              </IconButton>
            </div>
          )}
        </div>
      )}

      {qc && !blocked && !v && !t.isDriving && (
        <div id="quick-check" className="zb-dock ls-dock" style={{ bottom: 'calc(84px + var(--zb-safe-b))' }}>
          <Speech hz={qc.q.entry.hz} py={qc.picked !== null ? qc.q.entry.py : undefined} onHear={() => say(qc.q.entry.hz, qc.q.entry.py)} />
          <Row>
            {qc.q.options.map((o, i) => (
              <Pill key={o.id} i={i} k={String(i + 1)} en={gloss(o.en)} state={qc.picked === null ? undefined : i === qc.q.correct ? 'yes' : qc.picked === i ? 'no' : 'off'} onClick={() => answerQc(i)} />
            ))}
          </Row>
        </div>
      )}

      {sub && subs !== 'off' && (
        <div id={sub.radio ? 'radio-sub' : 'overheard-sub'} key={sub.key} className="zb-sub zb-in" style={{ translate: '-50% 0', transform: 'none' /* the entrance animates transform */, width: 'min(760px, 90vw)' }}>
          <div className="zb-sub-who">
            {sub.l.who}
            {sub.radio ? <span className="zb-hz" lang="zh-Hans"> {RADIO_STATION.cn}</span> : null}
          </div>
          <SubLine l={sub.l} mode={subs} size={24} speaker={false} />
        </div>
      )}
    </>
  );
};

// Dev / test hooks.
if (typeof window !== 'undefined') {
  (window as unknown as { __lessons: unknown }).__lessons = {
    state: () => lessons.debugState(),
    view: () => (lessons.view ? { step: lessons.view.s.step, modal: lessons.view.modal, act: lessons.view.act } : null),
    cont: () => lessons.cont(),
    quit: () => lessons.quit(),
    answer: (right = true) => lessons.debugAnswer(right),
    start: (id: string) => lessons.startLesson(id),
    now: () => lessons.lessonForNow()?.lesson.id ?? null,
    startNow: () => lessons.startNow(),
    tour: () => lessons.startTour(),
    errand: (id: string) => lessons.startErrand(id),
    sendErrand: (id: string) => lessons.sendErrand(id),
    errands: () => lessons.errandsOpen().map((e) => e.id),
    target: () => lessons.taskPlace(),
    done: (id: string) => lessonStore.isDone(id),
    markDone: (...ids: string[]) => ids.forEach((id) => LESSON_BY_ID[id] && lessonStore.markDone(id)),
    /** As if these lessons had been taken: their words taught and the lessons marked done. */
    complete: (...ids: string[]) =>
      ids.forEach((id) => {
        const l = LESSON_BY_ID[id];
        if (!l) return;
        lessonTeachIds(l).forEach((w) => LEX[w] && phrasebook.markSeen(w));
        lessonStore.markDone(id);
      }),
    skipOpening: () => {
      if (lessons.view?.s.step === 'opening') lessons.quit();
      lessonStore.setOpened();
      lessons.openingDue = false;
    },
    store: () => lessonStore.state,
    ctx: () => lessons.contextNow(),
    review: (id: string) => lessons.startReview(id),
    reviewIds: () => REVIEW_MOMENTS.map((m) => m.id),
    /** the HUD objective and its map target, the task cheat sheet */
    hud: () => ({ objective: lessons.hud.objective, sheet: lessons.hud.sheet }),
    /** what is on screen right now (DOM ids), for headless checks */
    onScreen: () => ['opening-card', 'lesson-card', 'lesson-sheet', 'radio-sub', 'overheard-sub', 'teacher-toast', 'quick-check'].filter((id) => document.getElementById(id)),
    text: (s: string) => lessons.text(s),
  };
}
