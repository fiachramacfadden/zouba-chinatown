import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Volume2 } from 'lucide-react';
import type { GameEngine, HudTelemetry } from '../../game/GameEngine';
import { listen } from '../../services/geminiClient';
import { learnUi, learnUiStore } from '../../ui/learnUi';
import { CHARS } from '../../learn/chars';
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
import { Keycap } from '../HeadCard';
import { ToneHanzi, TonePinyin, ToneMark, ToneScope, toneTint } from '../learn/ToneText';

/*
 * The lesson layer (src/lessons): 黄老师's lessons, the walking tour, phone errands, and the
 * listening content (overheard conversations, the car radio), plus context review moments.
 *  - Nothing here ever pops up while you drive except the radio (which you can turn off).
 *  - The teacher texts at natural moments only; a text is a small toast, never a modal.
 *  - Keys while a lesson card is open: Enter continue, 1-4 answer, L listen again, Esc leave.
 *    Y takes the action in a text from the teacher.
 */

const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const PANEL = 'rgba(14,14,16,0.86)';
const ACCENT = '#F2B33D';
const QUIET = 'rgba(255,255,255,0.55)';

const CSS = `
@keyframes ls-in { from { opacity: 0; transform: translateX(10px) } to { opacity: 1; transform: none } }
@keyframes ls-up { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.ls-in { animation: ls-in 200ms cubic-bezier(0.2,0.8,0.2,1) both }
.ls-up { animation: ls-up 200ms cubic-bezier(0.2,0.8,0.2,1) both }
.ls-scroll::-webkit-scrollbar { width: 4px } .ls-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.18); border-radius: 2px }
@media (prefers-reduced-motion: reduce) { .ls-in, .ls-up { animation: none !important } }
`;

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

/** The teacher's avatar: a plain monogram, like a contact photo placeholder. */
export const TeacherAvatar: React.FC<{ size?: number; live?: boolean }> = ({ size = 34, live }) => (
  <span
    className="font-cn inline-flex items-center justify-center shrink-0"
    style={{ width: size, height: size, borderRadius: size / 2, background: 'linear-gradient(160deg,#2f5d50,#1d3a33)', color: '#e9f5ef', fontSize: size * 0.48, boxShadow: live ? `0 0 0 2px ${ACCENT}` : 'inset 0 0 0 1px rgba(255,255,255,0.18)' }}
    lang="zh-Hans"
    aria-hidden
  >
    黄
  </span>
);

/** A line of Mandarin with the subtitle mode applied (hanzi + pinyin + English, … , off). */
export const SubLine: React.FC<{ l: Line; mode?: SubMode; size?: number; forceEn?: boolean; speaker?: boolean }> = ({ l, mode = 'all', size = 18, forceEn, speaker = true }) => {
  if (mode === 'off') return null;
  const showPy = mode === 'all' || mode === 'hzpy';
  const showEn = forceEn || (mode === 'all' && l.showEn !== false);
  return (
    <div>
      {speaker && <div className="text-[10.5px] uppercase tracking-[0.08em]" style={{ color: QUIET }}>{l.who}</div>}
      <button onClick={() => say(l.hz, l.py)} className="text-left cursor-pointer group" title="Listen">
        <ToneHanzi hz={l.hz} py={l.py} style={{ fontSize: size, lineHeight: 1.25 }} />
      </button>
      {showPy && <TonePinyin py={l.py} className="block text-[12px] mt-0.5" />}
      {showEn && <div className="text-[12px] text-white/70 mt-0.5">{l.en}</div>}
    </div>
  );
};

const Dots: React.FC<{ i: number; n: number }> = ({ i, n }) =>
  n > 1 ? (
    <div className="flex gap-1" aria-label={`step ${i + 1} of ${n}`}>
      {Array.from({ length: n }).map((_, k) => (
        <span key={k} style={{ width: k === i ? 12 : 5, height: 5, borderRadius: 3, background: k < i ? ACCENT : k === i ? 'white' : 'rgba(255,255,255,0.2)', transition: 'width 160ms' }} />
      ))}
    </div>
  ) : null;

const Btn: React.FC<{ k?: string; onClick: () => void; children: React.ReactNode; primary?: boolean; id?: string }> = ({ k, onClick, children, primary, id }) => (
  <button
    id={id}
    onClick={onClick}
    className="inline-flex items-center gap-1.5 cursor-pointer text-[12px] font-semibold"
    style={{ padding: '6px 10px', borderRadius: 7, background: primary ? ACCENT : 'rgba(255,255,255,0.08)', color: primary ? '#0b1a14' : 'rgba(255,255,255,0.85)' }}
  >
    {children}
    {k && <Keycap>{k}</Keycap>}
  </button>
);

/** One word: hanzi, pinyin, English, its characters and notes (tone tints only inside a tone lesson). */
const WordCard: React.FC<{ id: string; big?: boolean }> = ({ id, big }) => {
  const tones = React.useContext(ToneScope);
  const e = LEX[id];
  if (!e) return null;
  const sy = syllables(e.py);
  const chars = [...new Set(hanOf(e.hz))].slice(0, 4);
  return (
    <div className="py-1.5">
      <div className="flex items-end gap-2">
        <ToneHanzi hz={e.hz} py={e.py} className="font-semibold" style={{ fontSize: big ? 38 : 26, lineHeight: 1.1 }} />
        <button onClick={() => say(e.hz, e.py)} className="mb-1 text-white/55 hover:text-white cursor-pointer" aria-label="Listen" title="Listen (L)">
          <Volume2 className="w-4 h-4" />
        </button>
      </div>
      <div className="flex items-center gap-2 mt-0.5">
        <TonePinyin py={e.py} className="text-[15px]" />
        <span className="flex gap-0.5">{sy.map((s, i) => <ToneMark key={i} tone={s.tone} size={13} />)}</span>
      </div>
      <div className="text-[13px] text-white/90 mt-0.5">{e.en}</div>
      {e.lit && <div className="text-[11.5px] text-white/55 mt-1">Literally: {e.lit}</div>}
      {e.how && <div className="text-[12px] text-white/75 leading-snug mt-1">{e.how}</div>}
      {e.sg && <div className="text-[12px] leading-snug mt-1" style={{ color: '#ffd9a0' }}>Singapore: {e.sg}</div>}
      {big && chars.length > 0 && (
        <div className="mt-2 pt-2" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          {chars.map((c) => {
            const ci = CHARS[c];
            const k = hanOf(e.hz).indexOf(c);
            const t = sy[k]?.tone ?? 5;
            return (
              <div key={c} className="flex gap-2.5 py-[2px]">
                <span className="font-cn text-[20px] leading-none w-6 text-center" style={{ color: tones ? toneTint(t) : 'white' }} lang="zh-Hans">{c}</span>
                <div className="text-[11px] leading-snug text-white/60 min-w-0">
                  <span className="text-white/85">{ci?.m}</span>
                  {ci?.parts ? ` · ${ci.parts}` : ''}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {big && e.ex && (
        <button onClick={() => say(e.ex![0], e.ex![1])} className="mt-2 text-left cursor-pointer w-full group">
          <ToneHanzi hz={e.ex[0]} py={e.ex[1]} className="text-[14px]" />
          <TonePinyin py={e.ex[1]} className="block text-[11px]" />
          <div className="text-[11px] text-white/55 group-hover:text-white/80">{e.ex[2]}</div>
        </button>
      )}
    </div>
  );
};

/** A compact list row for a word (cheat sheet, debrief). */
const WordRow: React.FC<{ id: string }> = ({ id }) => {
  const e = LEX[id];
  if (!e) return null;
  return (
    <button onClick={() => say(e.hz, e.py)} className="w-full flex items-baseline gap-2 py-[2px] text-left cursor-pointer group" title="Listen">
      <ToneHanzi hz={e.hz} py={e.py} className="text-[14.5px] shrink-0" />
      <TonePinyin py={e.py} className="text-[11px] shrink-0" />
      <span className="text-[11px] text-white/60 truncate group-hover:text-white/90">{e.en}</span>
    </button>
  );
};

const SignArt: React.FC<{ sign: NonNullable<import('../../game/progression').QuizDef['sign']> }> = ({ sign }) => (
  <div className="my-2 inline-flex flex-col items-center" style={{ background: sign.bg, color: sign.fg, borderRadius: 4, padding: '8px 18px', boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.25)' }}>
    <span className="font-cn text-[30px] font-bold leading-none" lang="zh-Hans">{sign.text}</span>
    {sign.en && <span className="text-[11px] font-bold tracking-wider mt-1 opacity-90">{sign.en}</span>}
  </div>
);

// ---------------------------------------------------------------- the lesson card

const LessonCard: React.FC<{ v: View; subs: SubMode }> = ({ v, subs }) => {
  const s = v.s;
  const a = v.act;
  const head = (
    <div className="flex items-center gap-2.5 mb-2">
      <TeacherAvatar live={a.via === 'person'} />
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-semibold text-white leading-tight truncate">
          {a.kind === 'errand' ? a.title : TEACHER.full}
        </div>
        <div className="text-[10.5px] leading-tight truncate" style={{ color: QUIET }}>
          {a.kind === 'lesson' ? `${a.via === 'person' ? 'At her table' : 'On the phone'} · ${a.cn} ${a.title}` : a.kind === 'tour' ? `Walking tour · ${a.cn}` : 'Text message'}
        </div>
      </div>
      <Dots i={v.phase} n={v.phases} />
    </div>
  );
  let body: React.ReactNode = null;
  let foot: React.ReactNode = <Btn k="Enter" primary onClick={() => lessons.cont()} id="ls-continue">Continue</Btn>;
  if (s.step === 'intro') {
    body = <p className="text-[13.5px] text-white/90 leading-relaxed">{s.text}</p>;
    foot = (
      <>
        <Btn k="Enter" primary onClick={() => lessons.cont()} id="ls-continue">Start</Btn>
        <Btn k="Esc" onClick={() => lessons.quit()}>Not now</Btn>
      </>
    );
  } else if (s.step === 'model') {
    body = (
      <>
        <div className="text-[11px] mb-1.5" style={{ color: QUIET }}>Listen first. Tap any line to hear it again.</div>
        <div className="space-y-2">{s.lines.map((l, i) => <SubLine key={i} l={l} mode={subs === 'off' ? 'hz' : subs} size={17} />)}</div>
      </>
    );
    foot = (
      <>
        <Btn k="Enter" primary onClick={() => lessons.cont()} id="ls-continue">Got it</Btn>
        <Btn k="L" onClick={() => playLines(s.lines)}>Play all</Btn>
      </>
    );
  } else if (s.step === 'teach') {
    body = (
      <>
        <div className="text-[11px] mb-0.5" style={{ color: QUIET }}>{s.why ?? `New words · ${s.i + 1} of ${s.n}`}</div>
        {s.ids.length > 3 ? (
          <div className="grid grid-cols-5 gap-x-2 gap-y-1 mt-1">
            {s.ids.map((id) => {
              const e = LEX[id];
              return e ? (
                <button key={id} onClick={() => say(e.hz, e.py)} className="flex flex-col items-center py-1 rounded cursor-pointer hover:bg-white/5">
                  <ToneHanzi hz={e.hz} py={e.py} style={{ fontSize: 24 }} />
                  <TonePinyin py={e.py} className="text-[11px]" />
                  <span className="text-[10px] text-white/50">{e.en.split(/[;(]/)[0].trim()}</span>
                </button>
              ) : null;
            })}
          </div>
        ) : (
          s.ids.map((id) => <WordCard key={id} id={id} big={s.ids.length === 1} />)
        )}
      </>
    );
  } else if (s.step === 'focus') {
    // the one place tone colours show: a focus card that is about tones, opened by the player, in muted tints
    body = (
      <ToneScope.Provider value={/tone/i.test(s.focus.title)}>
        <div className="text-[10.5px] uppercase tracking-[0.08em]" style={{ color: ACCENT }}>How it works</div>
        <div className="text-[14px] font-semibold text-white mt-0.5">{s.focus.title}</div>
        <p className="text-[12.5px] text-white/80 leading-relaxed mt-1">{s.focus.body}</p>
        {s.focus.examples?.map((x, i) => (
          <button key={i} onClick={() => say(x[0], x[1])} className="block text-left mt-1.5 cursor-pointer">
            <ToneHanzi hz={x[0]} py={x[1]} className="text-[16px]" /> <TonePinyin py={x[1]} className="text-[11.5px] ml-1" /> <span className="text-[11.5px] text-white/55 ml-1">{x[2]}</span>
          </button>
        ))}
        {s.focus.words?.length ? <div className="mt-2">{s.focus.words.map((id) => <WordRow key={id} id={id} />)}</div> : null}
      </ToneScope.Provider>
    );
  } else if (s.step === 'line') {
    body = <SubLine l={s.line} mode={subs === 'off' ? 'hz' : subs} size={22} />;
    foot = (
      <>
        <Btn k="Enter" primary onClick={() => lessons.cont()} id="ls-continue">Continue</Btn>
        <Btn k="L" onClick={() => say(s.line.hz, s.line.py)}>Again</Btn>
      </>
    );
  } else if (s.step === 'ask') {
    const q = s.ask;
    const lang = q.optionLang ?? 'both';
    body = (
      <>
        {q.line && <div className="mb-2"><SubLine l={q.line} mode={subs === 'off' ? 'hz' : subs} size={20} /></div>}
        {q.sign && <SignArt sign={q.sign} />}
        {q.audio && (
          <button onClick={() => say(q.audio!)} className="mb-2 inline-flex items-center gap-1.5 text-[12px] cursor-pointer" style={{ color: ACCENT }}>
            <Volume2 className="w-4 h-4" /> Listen again <Keycap>L</Keycap>
          </button>
        )}
        <div className="text-[13px] text-white font-semibold mb-1.5">{q.prompt}</div>
        <div className="space-y-1.5">
          {q.options.map((o, i) => {
            const right = i === q.correctIndex || q.accept?.includes(i);
            const reveal = s.result === 'right' || s.result === 'shown';
            const bg = s.picked === i ? (right ? 'rgba(127,209,168,0.22)' : 'rgba(255,107,107,0.2)') : reveal && i === q.correctIndex ? 'rgba(127,209,168,0.14)' : 'rgba(255,255,255,0.06)';
            return (
              <button
                key={i}
                data-opt={i}
                onClick={() => lessons.pick(i)}
                className="w-full flex items-center gap-2.5 text-left cursor-pointer"
                style={{ background: bg, borderRadius: 7, padding: '7px 9px', boxShadow: s.picked === i ? `inset 0 0 0 1px ${right ? ACCENT : '#ff6b6b'}` : undefined }}
              >
                <Keycap>{i + 1}</Keycap>
                <span className="min-w-0">
                  {lang !== 'english' && <ToneHanzi hz={o.hanzi} py={o.pinyin} className="text-[16px] block leading-tight" />}
                  {(lang !== 'english' || reveal) && <TonePinyin py={o.pinyin} className="text-[11px] block" />}
                  {(lang !== 'hanzi' || reveal) && <span className="text-[11.5px] text-white/70 block">{o.english}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {s.reply && <div className="mt-2.5"><SubLine l={s.reply} mode={subs === 'off' ? 'hz' : subs} size={16} forceEn /></div>}
        {s.result === 'wrong' && <div className="mt-2 text-[12px]" style={{ color: '#ffb4a8' }}>Not quite. {q.hint} Try again.</div>}
        {s.result === 'shown' && <div className="mt-2 text-[12px]" style={{ color: '#ffd9a0' }}>{q.hint} It comes back in your reviews.</div>}
        {s.result === 'right' && <div className="mt-2 text-[12px]" style={{ color: ACCENT }}>{s.tries === 0 ? '对！ Right first time.' : '对！'}</div>}
      </>
    );
    foot = s.result ? <Btn k="Enter" primary onClick={() => lessons.cont()} id="ls-continue">{s.result === 'wrong' ? 'Try again' : 'Continue'}</Btn> : <span className="text-[11px]" style={{ color: QUIET }}>Pick with 1-{q.options.length}, or click</span>;
  } else if (s.step === 'stop') {
    const st = s.stop;
    body = (
      <>
        <div className="text-[11px] mb-1" style={{ color: QUIET }}>Stop {s.i + 1} of {s.n}</div>
        <div className="text-[15px] font-semibold text-white">{st.title} · <span className="font-cn">{st.cn}</span></div>
        <div className="space-y-1.5 mt-2">{st.story.map((l, i) => <SubLine key={i} l={l} mode={subs === 'off' ? 'hz' : subs} size={16} speaker={false} />)}</div>
        <p className="text-[11.5px] text-white/60 leading-snug mt-2">{st.background}</p>
        <div className="mt-2 pt-1.5" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>{st.teach.map((id) => <WordRow key={id} id={id} />)}</div>
      </>
    );
    foot = (
      <>
        <Btn k="Enter" primary onClick={() => lessons.cont()} id="ls-continue">Your task</Btn>
        <Btn k="L" onClick={() => playLines(st.story)}>Play</Btn>
      </>
    );
  } else if (s.step === 'message') {
    body = (
      <>
        <div className="text-[11px] mb-1" style={{ color: QUIET }}>Text from {s.e.fromCn} · {s.e.from}</div>
        <div className="rounded-lg p-2.5" style={{ background: 'rgba(255,255,255,0.07)' }}>
          <SubLine l={s.e.msg} mode={subs === 'off' ? 'hz' : subs} size={18} speaker={false} />
        </div>
        {s.e.teach?.length ? <div className="text-[10.5px] uppercase tracking-[0.08em] mt-2" style={{ color: ACCENT }}>New word</div> : null}
        {(s.e.teach ?? []).map((id) => <WordRow key={id} id={id} />)}
        <div className="text-[10.5px] uppercase tracking-[0.08em] mt-2" style={{ color: QUIET }}>You know these</div>
        <div>{s.e.uses.filter((id) => !(s.e.teach ?? []).includes(id)).slice(0, 5).map((id) => <WordRow key={id} id={id} />)}</div>
      </>
    );
    foot = (
      <>
        <Btn k="Enter" primary onClick={() => lessons.cont()} id="ls-continue">On it</Btn>
        <Btn k="Esc" onClick={() => lessons.quit()}>Later</Btn>
      </>
    );
  } else if (s.step === 'debrief') {
    body = (
      <>
        <div className="text-[10.5px] uppercase tracking-[0.08em]" style={{ color: ACCENT }}>How it went</div>
        {s.asked > 0 && (
          <div className="text-[13px] text-white mt-0.5">
            {s.firstTry} of {s.asked} right first time{s.firstTry === s.asked ? '. 很好！' : '. The misses come back in your reviews.'}
          </div>
        )}
        {s.replay.length > 0 && (
          <>
            <div className="flex items-center gap-2 mt-2.5">
              <div className="text-[10.5px] uppercase tracking-[0.08em]" style={{ color: QUIET }}>Your exchange, replayed</div>
              <button id="ls-replay" onClick={() => playLines(s.replay)} className="text-white/55 hover:text-white cursor-pointer" aria-label="Play your exchange"><Volume2 className="w-3.5 h-3.5" /></button>
            </div>
            <div className="space-y-1 mt-1 max-h-40 overflow-y-auto pr-1">{s.replay.map((l, i) => <SubLine key={i} l={l} mode="all" size={14} />)}</div>
          </>
        )}
        <div className="text-[10.5px] uppercase tracking-[0.08em] mt-2.5" style={{ color: QUIET }}>What locals actually say</div>
        <div className="space-y-1.5 mt-1">{s.locals.map((l, i) => <SubLine key={i} l={l} mode="all" size={16} />)}</div>
        <p className="text-[12.5px] text-white/80 leading-relaxed mt-2">{s.note}</p>
        {s.words.length > 0 && (
          <div className="mt-2 pt-1.5" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="text-[10.5px] uppercase tracking-[0.08em] mb-0.5" style={{ color: QUIET }}>In your phrasebook, back for review soon</div>
            {s.words.slice(0, 8).map((id) => <WordRow key={id} id={id} />)}
          </div>
        )}
      </>
    );
    foot = s.next ? (
      <>
        <Btn k="Enter" primary onClick={() => { lessons.chainNext = true; lessons.cont(); }} id="ls-continue">Next: {s.next.cn}</Btn>
        <Btn k="Esc" onClick={() => lessons.cont()}>Go explore</Btn>
      </>
    ) : (
      <Btn k="Enter" primary onClick={() => lessons.cont()} id="ls-continue">Done</Btn>
    );
  } else if (s.step === 'done') {
    body = (
      <>
        <div className="text-[10.5px] uppercase tracking-[0.08em]" style={{ color: ACCENT }}>Done · +${s.reward}</div>
        <div className="mt-1"><SubLine l={s.line} mode="all" size={18} /></div>
        {s.note && <p className="text-[12.5px] text-white/80 leading-relaxed mt-2">{s.note}</p>}
      </>
    );
  }
  return (
    <div
      id="lesson-card"
      data-step={s.step}
      className="fixed z-40 ls-in ls-scroll overflow-y-auto"
      style={{ right: 18, top: 92, width: 360, maxHeight: 'calc(100vh - 230px)', background: PANEL, borderRadius: 12, padding: '12px 14px', fontFamily: SANS, color: 'white', boxShadow: '0 12px 32px rgba(0,0,0,0.45)' }}
      role="dialog"
      aria-label={`${a.cn} ${a.title}`}
    >
      {head}
      {body}
      <div className="flex flex-wrap items-center gap-2 mt-3">{foot}</div>
    </div>
  );
};

/** L on a dialogue: one explicit request, so the lines play as one clip. */
function playLines(lines: Line[]) {
  say(lines.map((l) => l.hz).join('，'));
}

// ---------------------------------------------------------------- the opening (first steps)

/** Keep a fixed screen card off people's faces: slide it sideways (or down) while a face is under it. */
function useOffFaces(engine: GameEngine | null, ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!engine) return;
    let raf = 0;
    let dx = 0;
    let dy = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = ref.current;
      if (!el) return;
      const faces = engine.learnFacesOnScreen();
      const r = el.getBoundingClientRect();
      const home = { x0: r.left - dx, x1: r.right - dx, y0: r.top - dy, y1: r.bottom - dy };
      const W = window.innerWidth;
      const H = window.innerHeight;
      const hit = (b: typeof home) => faces.some((f) => b.x0 < f.x1 + 8 && b.x1 > f.x0 - 8 && b.y0 < f.y1 + 8 && b.y1 > f.y0 - 8);
      let nx = 0;
      let ny = 0;
      if (hit(home)) {
        const w = home.x1 - home.x0;
        const cands: [number, number][] = [];
        for (const f of faces) {
          cands.push([f.x1 + 16 - home.x0, 0], [f.x0 - 16 - home.x1, 0], [0, f.y1 + 16 - home.y0]);
        }
        const ok = cands
          .filter(([x, y]) => home.x0 + x >= 12 && home.x0 + x + w <= W - 12 && home.y1 + y <= H - 150)
          .filter(([x, y]) => !hit({ x0: home.x0 + x, x1: home.x1 + x, y0: home.y0 + y, y1: home.y1 + y }))
          .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
        if (ok.length) [nx, ny] = ok[0];
      }
      if (nx !== dx || ny !== dy) {
        dx = nx;
        dy = ny;
        el.style.marginLeft = `${dx}px`;
        el.style.marginTop = `${dy}px`;
        el.dataset.offFace = dx || dy ? '1' : '0';
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [engine, ref]);
}

const OpeningCard: React.FC<{ engine: GameEngine | null }> = ({ engine }) => {
  const ref = useRef<HTMLDivElement>(null);
  useOffFaces(engine, ref);
  return (
  <div ref={ref} id="opening-card" className="fixed z-30 ls-up zb-ui" style={{ left: '50%', top: '11%', translate: '-50% 0' /* not transform: the ls-up entrance animates transform */, width: 380, background: PANEL, borderRadius: 12, padding: '14px 18px 12px', color: 'white', boxShadow: '0 8px 30px rgba(0,0,0,0.35)', textAlign: 'center' }}>
    <div className="flex items-center justify-center gap-2">
      <TeacherAvatar size={24} live />
      <span style={{ font: `700 13px ${SANS}`, color: ACCENT }}>{TEACHER.cn} · on the phone</span>
    </div>
    <p style={{ font: `500 14px ${SANS}`, color: 'rgba(255,255,255,0.85)', lineHeight: 1.45, marginTop: 8 }}>Hi, I'm your teacher. Come and find me at Maxwell Food Centre. One word to get you there:</p>
    <button onClick={() => say('走', 'zǒu')} className="cursor-pointer mt-2 block mx-auto" title="Hear it">
      <span className="font-cn" style={{ fontSize: 46, fontWeight: 700, lineHeight: 1.1 }}>走</span>
    </button>
    <div style={{ font: `600 16px ${SANS}`, color: ACCENT }}>zǒu</div>
    <div style={{ font: `500 14px ${SANS}`, color: 'rgba(255,255,255,0.78)' }}>walk; go</div>
    <div className="mt-3 flex items-center justify-center gap-4 text-[12px]" style={{ color: QUIET }}>
      <span className="flex items-center gap-1">Walk: <Keycap>W</Keycap><Keycap>A</Keycap><Keycap>S</Keycap><Keycap>D</Keycap></span>
      <button className="cursor-pointer hover:text-white flex items-center gap-1" onClick={() => lessons.cont()}><Keycap>Enter</Keycap> OK</button>
      <button className="cursor-pointer hover:text-white flex items-center gap-1" onClick={() => lessons.quit()}><Keycap>Esc</Keycap> Skip lessons</button>
    </div>
  </div>
  );
};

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
}

export const LessonsLayer: React.FC<Props> = ({ engine, tel, blocked: blockedIn, ready, zouKnown, missionIds }) => {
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
    const t0 = performance.now();
    let fired = false;
    const iv = setInterval(() => {
      const m = (engine as unknown as { loadMarks?: Record<string, number> } | null)?.loadMarks;
      const playable = Boolean(m?.world && m?.people && m?.cars) || performance.now() - t0 > 25_000;
      if (!playable || fired) return;
      fired = true;
      clearInterval(iv);
      setTimeout(() => {
        lessons.openingDue = false;
        if (lessons.act) return;
        const p = tel();
        openAt.current = { x: p.x, z: p.z };
        lessons.startLesson('first-steps');
      }, 1500);
    }, 400);
    return () => clearInterval(iv);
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
      <style>{CSS}</style>
      {opening && !blocked && <OpeningCard engine={engine} />}
      {showCard && <LessonCard v={v} subs={subs} />}

      {showSheet && (
        <div id="lesson-sheet" className="fixed z-20 ls-up" style={{ right: 18, top: 64, width: 250, background: 'rgba(8,10,12,0.7)', borderRadius: 10, padding: '8px 10px', fontFamily: SANS, color: 'white' }}>
          <div className="flex items-center gap-2 mb-1">
            <TeacherAvatar size={20} />
            <span className="text-[10.5px] uppercase tracking-[0.08em]" style={{ color: QUIET }}>{lessons.act?.cn} · you need</span>
          </div>
          {hud.sheet.slice(0, 3).map((id) => <WordRow key={id} id={id} />)}
          <button onClick={() => lessons.quit()} className="mt-1 text-[10.5px] cursor-pointer hover:text-white" style={{ color: QUIET }}>Stop this {lessons.act?.kind}</button>
        </div>
      )}

      {toast && !blocked && !v && (
        <div id="teacher-toast" className="fixed z-30 ls-in" style={{ right: 18, top: 120, width: 300, background: PANEL, borderRadius: 12, padding: '10px 12px', fontFamily: SANS, color: 'white', boxShadow: '0 10px 28px rgba(0,0,0,0.4)' }}>
          <div className="flex items-start gap-2.5">
            {toast.fromCn === TEACHER.cn ? <TeacherAvatar size={28} /> : <span className="font-cn inline-flex items-center justify-center shrink-0 text-[13px]" style={{ width: 28, height: 28, borderRadius: 14, background: '#3a3f4a' }}>{toast.fromCn.slice(0, 1)}</span>}
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold">{toast.fromCn} · {toast.from}</div>
              {toast.line ? <SubLine l={toast.line} mode={subs === 'off' ? 'hz' : subs} size={15} speaker={false} /> : <div className="text-[12px] text-white/85 leading-snug">{toast.text}</div>}
              <div className="flex items-center gap-2 mt-1.5">
                {toast.action && <Btn k="Y" primary onClick={() => lessons.act_on(toast)}>{toast.action.label}</Btn>}
                <button onClick={() => lessons.dismissToast()} className="text-[11px] cursor-pointer hover:text-white" style={{ color: QUIET }}>Later · in your phone</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {qc && !blocked && !v && !t.isDriving && (
        <div id="quick-check" className="fixed z-30 ls-up" style={{ left: '50%', translate: '-50% 0' /* not transform: the ls-up entrance animates transform */, bottom: 96, background: PANEL, borderRadius: 12, padding: '9px 12px', fontFamily: SANS, color: 'white', minWidth: 320 }}>
          <div className="flex items-center gap-2">
            <span className="text-[10.5px] uppercase tracking-[0.08em]" style={{ color: ACCENT }}>Quick check</span>
            <span className="text-[10.5px]" style={{ color: QUIET }}>you learned this here · no stakes, ignore it if you like</span>
          </div>
          <div className="flex items-center gap-3 mt-1">
            <button onClick={() => say(qc.q.entry.hz, qc.q.entry.py)} className="cursor-pointer"><ToneHanzi hz={qc.q.entry.hz} py={qc.q.entry.py} style={{ fontSize: 26 }} /></button>
            <span className="text-[12px] text-white/70">means…</span>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {qc.q.options.map((o, i) => (
              <button key={o.id} onClick={() => answerQc(i)} className="flex items-center gap-1.5 cursor-pointer text-[12px]" style={{ padding: '5px 8px', borderRadius: 7, background: qc.picked === null ? 'rgba(255,255,255,0.07)' : i === qc.q.correct ? 'rgba(127,209,168,0.25)' : qc.picked === i ? 'rgba(255,107,107,0.25)' : 'rgba(255,255,255,0.04)' }}>
                <Keycap>{i + 1}</Keycap>
                {o.en.split(/[;(]/)[0].trim()}
              </button>
            ))}
          </div>
          {qc.picked !== null && <TonePinyin py={qc.q.entry.py} className="block text-[12px] mt-1" />}
        </div>
      )}

      {sub && subs !== 'off' && (
        <div id={sub.radio ? 'radio-sub' : 'overheard-sub'} className="fixed z-20 pointer-events-none ls-up zb-ui zb-shadow text-center" style={{ left: '50%', translate: '-50% 0' /* not transform: the ls-up entrance animates transform */, bottom: 70, maxWidth: 'min(760px, 90vw)', color: 'white' }}>
          <div style={{ font: `700 13px ${SANS}`, color: ACCENT, marginBottom: 4 }}>{sub.l.who}{sub.radio ? ` · ${RADIO_STATION.cn}` : ''}</div>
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
