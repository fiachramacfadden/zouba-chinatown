import React, { useState, useSyncExternalStore } from 'react';
import { lessons } from '../../lessons/runner';
import { lessonStore, type LabelMode, type SubMode } from '../../lessons/store';
import { LESSONS, LESSON_BY_ID, lessonTeachIds } from '../../lessons/content';
import { UNITS } from '../../lessons/curriculum';
import { TOUR } from '../../lessons/tour';
import { ERRANDS } from '../../lessons/errands';
import { TEACHER } from '../../lessons/teacher';
import { phrasebook } from '../../learn/phrasebook';
import { TeacherAvatar, SubLine } from './LessonsLayer';
import { STORIES, type Story } from '../../lessons/stories';
import { idsInText } from '../../lessons/runner';
import { playMandarinPronunciation } from '../../services/geminiClient';

/*
 * 黄老师 in your phone: a lesson about what you are doing now, the next lesson in the course, the
 * walking tour, errands from people in your life, the course map (units, can-do goals, progress),
 * and settings (subtitles, radio, world labels, teacher texts).
 */

const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const ACCENT = '#7fd1a8';

type Tab = 'chat' | 'read' | 'course' | 'settings';

const Row: React.FC<{ title: React.ReactNode; sub?: React.ReactNode; onClick?: () => void; right?: React.ReactNode; id?: string; tone?: 'primary' | 'plain' }> = ({ title, sub, onClick, right, id, tone = 'plain' }) => (
  <button
    id={id}
    onClick={onClick}
    disabled={!onClick}
    className="w-full flex items-center gap-2 text-left rounded-xl px-2.5 py-2 cursor-pointer disabled:cursor-default"
    style={{ background: tone === 'primary' ? 'rgba(127,209,168,0.16)' : 'rgba(255,255,255,0.06)', boxShadow: tone === 'primary' ? `inset 0 0 0 1px ${ACCENT}55` : undefined }}
  >
    <span className="min-w-0 flex-1">
      <span className="block text-[11.5px] font-semibold text-white leading-tight">{title}</span>
      {sub && <span className="block text-[10px] text-white/55 leading-snug mt-0.5">{sub}</span>}
    </span>
    {right}
  </button>
);

export const TeacherApp: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useSyncExternalStore((f) => lessons.subscribe(f) as unknown as () => void, () => lessons.version);
  useSyncExternalStore((f) => lessonStore.subscribe(f) as unknown as () => void, () => lessonStore.version());
  const [tab, setTab] = useState<Tab>('chat');
  const [note, setNote] = useState<string | null>(null);
  const [story, setStory] = useState<Story | null>(null);
  const go = (r: true | string) => {
    if (r === true) onClose();
    else setNote(r === 'busy' ? 'Finish what you are doing first (or stop it below).' : r === 'driving' ? "You're driving: she'll text you when you've parked." : r);
  };
  const now = lessons.lessonForNow();
  const next = lessons.nextLesson();
  const act = lessons.act;
  const st = lessonStore.state;
  const open = lessons.errandsOpen();
  const doneCount = LESSONS.filter((l) => lessonStore.isDone(l.id)).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col" style={{ fontFamily: SANS, background: '#0d1110' }}>
      <div className="px-3 pt-2.5 pb-2 flex items-center gap-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
        <TeacherAvatar size={32} live={lessons.isPerson()} />
        <div className="min-w-0">
          <div className="text-[12px] font-bold text-white leading-tight">{TEACHER.full}</div>
          <div className="text-[9.5px] text-white/50 leading-tight truncate">{lessons.isPerson() ? 'Right here at her table' : 'Your Mandarin teacher · Maxwell'}</div>
        </div>
      </div>
      <div className="flex px-2 pt-1.5 gap-1">
        {(['chat', 'read', 'course', 'settings'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className="flex-1 text-[10.5px] font-bold py-1 rounded-lg cursor-pointer" style={{ background: tab === t ? 'rgba(255,255,255,0.12)' : 'transparent', color: tab === t ? 'white' : 'rgba(255,255,255,0.5)' }}>
            {t === 'chat' ? '老师 Lessons' : t === 'read' ? '读 Read' : t === 'course' ? '课程 Course' : '设置 Settings'}
          </button>
        ))}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-1.5" id="teacher-app">
        {note && <div className="text-[10.5px] rounded-lg px-2 py-1.5" style={{ background: 'rgba(255,200,120,0.12)', color: '#ffd9a0' }}>{note}</div>}
        {tab === 'chat' && (
          <>
            {act ? (
              <Row title={`Now: ${act.cn} · ${act.title}`} sub={lessons.hud.objective?.text ?? 'In progress'} onClick={() => { lessons.quit(); }} right={<span className="text-[10px] text-white/60">Stop</span>} tone="primary" />
            ) : (
              <>
                {now && (
                  <Row id="teacher-now" tone="primary" title={`Lesson about what I'm doing now`} sub={`${now.lesson.cn} ${now.lesson.title} · ${now.why === 'here' ? 'right where you are' : now.why === 'first' ? `first, so "${now.for?.title ?? ''}" makes sense` : now.why === 'next' ? 'next in the course' : 'a refresher'}`} onClick={() => go(lessons.startLesson(now.lesson.id))} />
                )}
                {next && next.id !== now?.lesson.id && <Row title={`Next in the course: ${next.cn}`} sub={next.title} onClick={() => go(lessons.startLesson(next.id))} />}
                <Row id="teacher-tour" title={`Walking tour · ${TOUR.cn}`} sub={st.tourStop ? `Carry on from stop ${st.tourStop + 1} of ${TOUR.stops.length}` : `${TOUR.stops.length} stops, Pagoda Street to Maxwell · ${TOUR.title}`} onClick={() => go(lessons.startTour())} />
                <div className="pt-1 text-[9.5px] uppercase tracking-wider text-white/40">Errands</div>
                {open.length ? (
                  open.slice(0, 3).map((e) => <Row key={e.id} title={`${e.fromCn} ${e.from}: ${e.msg.hz}`} sub={e.msg.en} onClick={() => go(lessons.startErrand(e.id))} />)
                ) : (
                  <div className="text-[10px] text-white/45 px-1">{ERRANDS.length - Object.keys(st.errandsDone).length > 0 ? 'People will text you jobs once you have learned what they need.' : 'All errands done. 很好！'}</div>
                )}
              </>
            )}
            <div className="pt-1 text-[9.5px] uppercase tracking-wider text-white/40">Messages</div>
            {[...lessons.inbox].reverse().slice(0, 10).map((m) => (
              <div key={m.id} className="rounded-xl px-2.5 py-2" style={{ background: 'rgba(255,255,255,0.05)' }}>
                <div className="text-[9.5px] text-white/45">{m.fromCn} · {m.from}</div>
                <div className="text-[11px] text-white/90 leading-snug font-cn">{m.text}</div>
                {m.line && <div className="text-[10px] text-white/55">{m.line.py} · {m.line.en}</div>}
                {m.action && !m.read && (
                  <button onClick={() => go(lessons.act_on(m))} className="mt-1 text-[10.5px] font-bold cursor-pointer" style={{ color: ACCENT }}>
                    {m.action.label} →
                  </button>
                )}
              </div>
            ))}
            {!lessons.inbox.length && <div className="text-[10px] text-white/45 px-1">"{TEACHER.bio}"</div>}
          </>
        )}
        {tab === 'read' && !story && (
          <>
            <div className="text-[10px] text-white/60 px-0.5 leading-snug">Short stories made of words you have learned. Read along, tap a line to hear it. Re-reading the easy ones is how reading gets fast.</div>
            {STORIES.map((s) => {
              const open = s.after === 'tour' ? st.tourDone > 0 : lessonStore.isDone(s.after);
              return <Row key={s.id} id={`story-${s.id}`} title={<span className="font-cn">{s.cn} <span className="font-sans text-white/60 font-normal">· {s.title}</span></span>} sub={open ? `${s.lines.length} lines · ${s.py}` : s.after === 'tour' ? 'After the walking tour' : `After the lesson ${LESSON_BY_ID[s.after]?.cn ?? ''} ${LESSON_BY_ID[s.after]?.title ?? ''}`} onClick={open ? () => { setStory(s); lessonStore.encounter(s.uses); s.lines.forEach((l) => lessonStore.encounter(idsInText(l.hz))); } : undefined} />;
            })}
          </>
        )}
        {tab === 'read' && story && (
          <>
            <button onClick={() => setStory(null)} className="text-[10.5px] cursor-pointer" style={{ color: ACCENT }}>← All stories</button>
            <div className="font-cn text-[16px] text-white">{story.cn}</div>
            <div className="text-[10px] text-white/55 -mt-1">{story.py} · {story.title}</div>
            {story.lines.map((l, i) => (
              <button key={i} className="block w-full text-left rounded-lg px-2 py-1 cursor-pointer hover:bg-white/5" onClick={() => void playMandarinPronunciation(l.hz, l.py)?.catch?.(() => undefined)}>
                <SubLine l={l} mode={lessonStore.settings.subs === 'off' ? 'hz' : lessonStore.settings.subs} size={15} />
              </button>
            ))}
          </>
        )}
        {tab === 'course' && (
          <>
            <div className="text-[10px] text-white/60 px-0.5 leading-snug">
              {doneCount}/{LESSONS.length} lessons · {phrasebook.count()} words met · {st.asked ? Math.round((100 * st.firstTry) / st.asked) : 0}% right first time
            </div>
            {UNITS.map((u) => {
              const ls = u.lessons.map((id) => LESSON_BY_ID[id]).filter(Boolean);
              const ids = [...new Set(ls.flatMap((l) => lessonTeachIds(l)))];
              const strong = ids.filter((id) => lessonStore.spaced(id) >= 8).length;
              const allDone = ls.every((l) => lessonStore.isDone(l.id));
              return (
                <div key={u.id} className="rounded-xl px-2.5 py-2" style={{ background: 'rgba(255,255,255,0.05)', boxShadow: allDone ? `inset 3px 0 0 ${ACCENT}` : undefined }}>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-cn text-[13px] text-white">{u.cn}</span>
                    <span className="text-[10.5px] font-semibold text-white/85 truncate">{u.title}</span>
                  </div>
                  <div className="text-[9.5px] text-white/55 leading-snug">{u.cando}</div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {ls.map((l) => (
                      <button key={l.id} onClick={() => go(lessons.startLesson(l.id))} className="text-[9.5px] rounded-md px-1.5 py-0.5 cursor-pointer" style={{ background: lessonStore.isDone(l.id) ? 'rgba(127,209,168,0.2)' : 'rgba(255,255,255,0.08)', color: lessonStore.isDone(l.id) ? ACCENT : 'white' }}>
                        {lessonStore.isDone(l.id) ? '✓ ' : ''}
                        {l.cn}
                      </button>
                    ))}
                  </div>
                  <div className="text-[9px] text-white/40 mt-1">Grammar: {u.grammar} · Tones: {u.tones} · {strong}/{ids.length} words met 8+ times, spaced</div>
                </div>
              );
            })}
          </>
        )}
        {tab === 'settings' && (
          <>
            <Setting
              label="Subtitles (lessons, overheard, radio)"
              value={lessonStore.settings.subs}
              opts={[['all', '汉字 + pinyin + English'], ['hzpy', '汉字 + pinyin'], ['hz', '汉字 only'], ['off', 'Off (listen only)']] as [SubMode, string][]}
              set={(v) => lessonStore.set('subs', v)}
            />
            <Setting
              label="Word labels in the world"
              value={lessonStore.settings.labels}
              opts={[['stop', 'When I stop and look'], ['look', 'Only when I hold Q'], ['always', 'Always (on foot)']] as [LabelMode, string][]}
              set={(v) => lessonStore.set('labels', v)}
            />
            <Setting label="Car radio (狮城电台)" value={lessonStore.settings.radio ? 'on' : 'off'} opts={[['on', 'On'], ['off', 'Off']]} set={(v) => lessonStore.set('radio', v === 'on')} />
            <Setting label="Texts from 黄老师 (suggestions)" value={lessonStore.settings.nudges ? 'on' : 'off'} opts={[['on', 'At natural moments'], ['off', 'Only when I ask']]} set={(v) => lessonStore.set('nudges', v === 'on')} />
            <div className="text-[9.5px] text-white/40 px-0.5 leading-snug pt-1">Words never pop up while you drive. Hold Q on foot to look at anything and learn its name.</div>
          </>
        )}
      </div>
    </div>
  );
};

function Setting<T extends string>({ label, value, opts, set }: { label: string; value: T; opts: [T, string][]; set: (v: T) => void }) {
  return (
    <div className="rounded-xl px-2.5 py-2" style={{ background: 'rgba(255,255,255,0.05)' }}>
      <div className="text-[10.5px] font-semibold text-white/85 mb-1">{label}</div>
      <div className="flex flex-wrap gap-1">
        {opts.map(([v, l]) => (
          <button key={v} onClick={() => set(v)} className="text-[9.5px] rounded-md px-1.5 py-0.5 cursor-pointer" style={{ background: value === v ? ACCENT : 'rgba(255,255,255,0.08)', color: value === v ? '#0b1a14' : 'white' }}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
