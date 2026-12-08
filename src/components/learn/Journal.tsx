// The journal (J): what to do next and how far you have come, in one calm panel
// (docs/learn/LEARN_UX.md §6). Three goals, the street you are on, every street's progress, and the
// words that are due (Enter reviews them). Pauses nothing; Esc or J closes.
import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import { areaAt, areas, progressOf } from '../../learn/areas';
import { goals } from '../../learn/goals';
import { LEX } from '../../learn/lexicon';
import { phrasebook } from '../../learn/phrasebook';
import { learnUi } from '../../ui/learnUi';
import { T } from '../../ui/tokens';

const Bar: React.FC<{ v: number; w?: number }> = ({ v, w = 120 }) => (
  <span style={{ display: 'inline-block', width: w, height: 4, borderRadius: 2, background: T.g3, overflow: 'hidden', verticalAlign: 'middle' }}>
    <span style={{ display: 'block', height: '100%', width: `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`, background: T.acc }} />
  </span>
);

const H: React.FC<{ children: React.ReactNode }> = ({ children }) => <div style={{ font: `600 12px ${T.ui}`, color: T.g2, margin: '18px 0 8px' }}>{children}</div>;

export const Journal: React.FC<{ at: { x: number; z: number }; onClose: () => void; onReview: () => void }> = ({ at, onClose, onReview }) => {
  useSyncExternalStore(goals.subscribe, () => JSON.stringify(goals.list()));
  useSyncExternalStore(phrasebook.subscribe as (f: () => void) => () => void, phrasebook.version);
  useEffect(() => {
    learnUi.claim('journal');
    return () => learnUi.release('journal');
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyJ') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && phrasebook.dueCount() > 0) {
        e.preventDefault();
        e.stopPropagation();
        onReview();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose, onReview]);

  const all = useMemo(() => [...areas().values()], []);
  const here = areaAt(at.x, at.z);
  const hereArea = here ? all.find((a) => a.name === here) : undefined;
  const streets = all
    .map((a) => ({ a, p: progressOf(a) }))
    .sort((x, y) => y.p.known / y.p.total - x.p.known / x.p.total || y.p.total - x.p.total)
    .slice(0, 8);
  const due = phrasebook.dueCount();
  const recent = Object.entries(phrasebook.all())
    .sort((a, b) => b[1].first - a[1].first)
    .slice(0, 8)
    .map(([id]) => LEX[id])
    .filter(Boolean);
  const gl = goals.list();

  return (
    <div id="journal" className="fixed inset-0 z-[47] flex items-center justify-center zb-ui" style={{ background: 'rgba(0,0,0,0.35)' }} onClick={onClose}>
      <div className="zb-card zb-in" style={{ width: 560, maxHeight: '80vh', overflowY: 'auto', textAlign: 'left', padding: '20px 24px 18px', borderRadius: T.r.panel, background: T.panel }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-baseline justify-between">
          <div className="flex items-baseline gap-3">
            <span className="zb-hz" style={{ fontSize: 26, fontWeight: 700 }}>日记</span>
            <span style={{ font: `600 15px ${T.ui}`, color: T.g1 }}>Journal</span>
          </div>
          <span style={{ font: `500 12px ${T.ui}`, color: T.g2 }} className="flex items-center gap-1.5">
            <span className="zb-key zb-key-dim">J</span> close
          </span>
        </div>

        <H>Goals</H>
        <div id="journal-goals" className="flex flex-col gap-2.5">
          {gl.map((g) => (
            <div key={g.id} className="flex items-center justify-between gap-4" data-goal={g.kind}>
              <span style={{ font: `500 14px ${T.ui}` }}>{g.title}</span>
              <span className="flex items-center gap-2 shrink-0" style={{ font: `500 12px ${T.ui}`, color: T.g2 }}>
                <Bar v={g.have / g.need} w={80} /> {g.have}/{g.need} · ${g.reward}
              </span>
            </div>
          ))}
        </div>

        {hereArea && (
          <>
            <H>You are on</H>
            <div id="journal-here" className="flex items-center justify-between">
              <span style={{ font: `600 15px ${T.ui}` }}>{hereArea.name}</span>
              <span className="flex items-center gap-2" style={{ font: `500 12px ${T.ui}`, color: T.g2 }}>
                <Bar v={progressOf(hereArea).known / progressOf(hereArea).total} /> {progressOf(hereArea).known} of {progressOf(hereArea).total} words
              </span>
            </div>
          </>
        )}

        <H>Streets</H>
        <div id="journal-streets" className="grid grid-cols-2 gap-x-6 gap-y-2">
          {streets.map(({ a, p }) => (
            <div key={a.name} className="flex items-center justify-between gap-3">
              <span style={{ font: `500 13px ${T.ui}`, color: a.name === here ? T.w : T.g1 }} className="truncate">
                {a.name}
              </span>
              <span className="flex items-center gap-1.5 shrink-0" style={{ font: `500 11px ${T.ui}`, color: T.g2 }}>
                <Bar v={p.known / p.total} w={50} /> {p.known}/{p.total}
              </span>
            </div>
          ))}
          {!streets.length && <div style={{ font: `500 13px ${T.ui}`, color: T.g2 }}>Streets fill in as the city loads.</div>}
        </div>

        <H>Words</H>
        <div className="flex items-center justify-between">
          <span style={{ font: `500 14px ${T.ui}` }}>
            {phrasebook.count()} learned · <span style={{ color: due ? T.acc : T.g2 }}>{due} due</span>
          </span>
          {due > 0 && (
            <button id="journal-review" onClick={onReview} className="flex items-center gap-1.5 cursor-pointer" style={{ font: `600 13px ${T.ui}` }}>
              <span className="zb-key">Enter</span> Review now
            </button>
          )}
        </div>
        {recent.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2.5">
            {recent.map((e) => (
              <span key={e.id} style={{ font: `500 12px ${T.ui}`, color: T.g2 }}>
                <span className="zb-hz" style={{ fontSize: 15, color: T.w }}>{e.hz}</span> {e.en.split(/[;(]/)[0].trim()}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
