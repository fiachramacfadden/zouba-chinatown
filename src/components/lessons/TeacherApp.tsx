import React, { useState, useSyncExternalStore } from 'react';
import { lessons } from '../../lessons/runner';
import { lessonStore, type LabelMode, type SubMode } from '../../lessons/store';
import { LESSONS, LESSON_BY_ID, lessonTeachIds } from '../../lessons/content';
import { UNITS } from '../../lessons/curriculum';
import { TOUR } from '../../lessons/tour';
import { ERRANDS } from '../../lessons/errands';
import { phrasebook } from '../../learn/phrasebook';
import { SubLine } from './LessonsLayer';
import { STORIES, type Story } from '../../lessons/stories';
import { idsInText } from '../../lessons/runner';
import { listen } from '../../services/geminiClient';

/*
 * 黄老师 in your phone: a lesson about what you are doing now, the next lesson in the course, the
 * walking tour, errands from people in your life, the course map (units, can-do goals, progress),
 * and settings (subtitles, radio, world labels, teacher texts).
 */

type Tab = 'chat' | 'read' | 'course' | 'settings';
const TABS: [Tab, string][] = [['chat', 'Lessons'], ['read', 'Read'], ['course', 'Course'], ['settings', 'Settings']];

/** A row you can tap: a title (hanzi first when there is one), a quiet line under it, a figure on the right. */
const Row: React.FC<{ title: React.ReactNode; sub?: React.ReactNode; onClick?: () => void; right?: React.ReactNode; id?: string; tone?: 'primary' | 'plain' }> = ({ title, sub, onClick, right, id, tone = 'plain' }) => (
  <button type="button" id={id} onClick={onClick} disabled={!onClick} className="ta-row" data-on={tone === 'primary' ? '' : undefined} data-dim={!onClick && !right ? '' : undefined}>
    <span style={{ minWidth: 0, flex: 1 }}>
      <span className="ta-row-hz" style={{ display: 'block' }}>{title}</span>
      {sub && <span className="ta-row-sub" style={{ display: 'block' }}>{sub}</span>}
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
    else setNote(r === 'busy' ? 'Finish what you are doing first.' : r === 'driving' ? 'Park first.' : r);
  };
  const now = lessons.lessonForNow();
  const next = lessons.nextLesson();
  const act = lessons.act;
  const st = lessonStore.state;
  const open = lessons.errandsOpen();
  const doneCount = LESSONS.filter((l) => lessonStore.isDone(l.id)).length;

  return (
    <div className="ta-app flex-1 min-h-0 flex flex-col">
      <div className="zb-tabs" role="tablist">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" role="tab" className="zb-tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto" style={{ padding: '8px 10px 12px' }} id="teacher-app">
        {note && <div className="ta-row-sub" style={{ padding: '6px 10px', color: 'var(--zb-acc)' }}>{note}</div>}
        {tab === 'chat' && (
          <>
            {act ? (
              <Row title={act.cn} sub={lessons.hud.objective?.text ?? act.title} onClick={() => { lessons.quit(); }} right={<span className="ta-row-fig">Stop</span>} tone="primary" />
            ) : (
              <>
                {now && (
                  <button type="button" id="teacher-now" className="pn-hero" onClick={() => go(lessons.startLesson(now.lesson.id))}>
                    <span className="pn-hero-hz zb-hz" lang="zh-Hans">{now.lesson.cn}</span>
                    <span className="pn-hero-sub">
                      {now.lesson.title}
                      {now.why === 'here' ? ' · for where you are' : now.why === 'refresh' ? ' · again' : ''}
                    </span>
                    <span className="pn-hero-go">
                      <span className="zb-hz" lang="zh-Hans">开始</span> Start
                    </span>
                  </button>
                )}
                {next && next.id !== now?.lesson.id && <Row title={next.cn} sub={`${next.title} · next`} onClick={() => go(lessons.startLesson(next.id))} />}
                <Row id="teacher-tour" title={TOUR.cn} sub={st.tourStop ? `Walking tour · stop ${st.tourStop + 1} of ${TOUR.stops.length}` : `Walking tour · ${TOUR.stops.length} stops`} onClick={() => go(lessons.startTour())} />
                {open.length > 0 && <div className="ta-label">Errands</div>}
                {open.slice(0, 2).map((e) => <Row key={e.id} title={e.msg.hz} sub={`${e.fromCn} · ${e.msg.en}`} onClick={() => go(lessons.startErrand(e.id))} />)}
                {!open.length && ERRANDS.length - Object.keys(st.errandsDone).length === 0 && <div className="ta-label">All errands done. 很好！</div>}
              </>
            )}
            {lessons.inbox.length > 0 && <div className="ta-label">Messages</div>}
            {[...lessons.inbox].reverse().slice(0, 3).map((m) => (
              <Row
                key={m.id}
                title={<span className="pn-clamp">{m.text}</span>}
                sub={m.line ? `${m.fromCn} · ${m.line.en}` : m.fromCn}
                onClick={m.action && !m.read ? () => go(lessons.act_on(m)) : undefined}
                right={m.action && !m.read ? <span className="ta-row-fig" data-acc="">{m.action.label}</span> : <span />}
              />
            ))}
          </>
        )}
        {tab === 'read' && !story && (
          <>
            {STORIES.map((s) => {
              const open = s.after === 'tour' ? st.tourDone > 0 : lessonStore.isDone(s.after);
              return <Row key={s.id} id={`story-${s.id}`} title={s.cn} sub={open ? s.title : s.after === 'tour' ? 'After the walking tour' : `After ${LESSON_BY_ID[s.after]?.cn ?? 'a lesson'}`} right={open ? <span className="ta-row-fig">{s.lines.length}</span> : undefined} onClick={open ? () => { setStory(s); lessonStore.encounter(s.uses); s.lines.forEach((l) => lessonStore.encounter(idsInText(l.hz))); } : undefined} />;
            })}
          </>
        )}
        {tab === 'read' && story && (
          <>
            <Row title={story.cn} sub={story.title} onClick={() => setStory(null)} right={<span className="ta-row-fig">All stories</span>} />
            {story.lines.map((l, i) => (
              <button key={i} type="button" className="ta-row" onClick={() => void listen(l.hz, l.py)?.catch?.(() => undefined)}>
                <SubLine l={l} mode={lessonStore.settings.subs === 'off' ? 'hz' : lessonStore.settings.subs} size={16} speaker={i === 0 || story.lines[i - 1].who !== l.who} />
              </button>
            ))}
          </>
        )}
        {tab === 'course' && (
          <>
            <div className="pn-figs" id="course-figs">
              <span><b className="zb-num">{doneCount}<i>/{LESSONS.length}</i></b> lessons</span>
              <span><b className="zb-num">{phrasebook.count()}</b> words</span>
              <span><b className="zb-num">{st.asked ? Math.round((100 * st.firstTry) / st.asked) : 0}<i>%</i></b> first try</span>
            </div>
            {UNITS.map((u) => {
              const ls = u.lessons.map((id) => LESSON_BY_ID[id]).filter(Boolean);
              const ids = [...new Set(ls.flatMap((l) => lessonTeachIds(l)))];
              const strong = ids.filter((id) => lessonStore.spaced(id) >= 8).length;
              return (
                <div key={u.id} style={{ padding: '8px 10px' }} title={`${u.cando}\nGrammar: ${u.grammar}\nTones: ${u.tones}`}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span className="ta-row-hz" lang="zh-Hans">{u.cn}</span>
                    <span className="ta-row-sub" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.title}</span>
                    <span className="ta-row-fig">{strong}/{ids.length}</span>
                  </div>
                  <div className="pn-chips">
                    {ls.map((l) => (
                      <button key={l.id} type="button" onClick={() => go(lessons.startLesson(l.id))} data-on={lessonStore.isDone(l.id) ? '' : undefined} lang="zh-Hans" title={l.title}>
                        {l.cn}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </>
        )}
        {tab === 'settings' && (
          <>
            <Setting
              label="Subtitles"
              value={lessonStore.settings.subs}
              opts={[['all', 'All'], ['hzpy', '汉字 pinyin'], ['hz', '汉字'], ['off', 'Off']] as [SubMode, string][]}
              set={(v) => lessonStore.set('subs', v)}
            />
            <Setting
              label="Word labels"
              value={lessonStore.settings.labels}
              opts={[['stop', 'When I stop'], ['look', 'Hold Q'], ['always', 'Always']] as [LabelMode, string][]}
              set={(v) => lessonStore.set('labels', v)}
            />
            <Setting label="Car radio" value={lessonStore.settings.radio ? 'on' : 'off'} opts={[['on', 'On'], ['off', 'Off']]} set={(v) => lessonStore.set('radio', v === 'on')} />
            <Setting label="Texts from 黄老师" value={lessonStore.settings.nudges ? 'on' : 'off'} opts={[['on', 'On'], ['off', 'When I ask']]} set={(v) => lessonStore.set('nudges', v === 'on')} />
          </>
        )}
      </div>
    </div>
  );
};

function Setting<T extends string>({ label, value, opts, set }: { label: string; value: T; opts: [T, string][]; set: (v: T) => void }) {
  return (
    <div className="pn-setting">
      <div className="ta-label">{label}</div>
      <div className="pn-seg" role="radiogroup" aria-label={label}>
        {opts.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => set(v)} data-on={value === v ? '' : undefined}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
