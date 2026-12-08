// The journal (J): what to do next and how far you have come, in one calm panel
// (docs/learn/LEARN_UX.md §6). Three goals, the street you are on, every street's progress, and the
// words that are due (Enter reviews them). Pauses nothing; Esc or J closes.
import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import { areaAt, areas, progressOf } from '../../learn/areas';
import { goals } from '../../learn/goals';
import { LEX } from '../../learn/lexicon';
import { phrasebook } from '../../learn/phrasebook';
import { learnUi } from '../../ui/learnUi';
import { X } from 'lucide-react';
import { Pill } from '../../ui/kit';

const Bar: React.FC<{ v: number; w?: number }> = ({ v, w = 96 }) => (
  <span className="zb-meter" style={{ width: w }}>
    <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})` }} />
  </span>
);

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
    <div id="journal" className="zb-scrim z-[47]" style={{ ['--panel-w' as string]: '520px' }} onClick={onClose}>
      <div className="zb-panel" role="dialog" aria-label="Journal" onClick={(e) => e.stopPropagation()}>
        <div className="zb-bar">
          <div className="zb-bar-title" style={{ paddingLeft: 14 }}>
            <span className="zb-hz" lang="zh-Hans">日记</span>
            <span className="zb-en">Journal</span>
          </div>
          <button type="button" className="zb-tool" aria-label="Close (J)" onClick={onClose}>
            <X size={19} strokeWidth={1.75} />
          </button>
        </div>
        <div className="zb-panel-body" style={{ paddingBottom: 14 }}>
          <div id="journal-goals">
            {gl.map((g) => (
              <div key={g.id} className="zb-line" data-goal={g.kind}>
                <span>{g.title}</span>
                <span className="zb-line-fig">
                  <Bar v={g.have / g.need} w={64} /> {g.have}/{g.need}
                </span>
              </div>
            ))}
          </div>

          <div className="zb-label">Streets</div>
          {hereArea && (
            <div id="journal-here" className="zb-line" style={{ fontWeight: 600 }}>
              <span>{hereArea.name}</span>
              <span className="zb-line-fig">
                <Bar v={progressOf(hereArea).known / progressOf(hereArea).total} /> {progressOf(hereArea).known}/{progressOf(hereArea).total}
              </span>
            </div>
          )}
          <div id="journal-streets" className="zb-streets">
            {streets.map(({ a, p }) => (
              <div key={a.name} className="zb-line" style={{ fontSize: 13, color: a.name === here ? 'var(--zb-text)' : 'var(--zb-text-2)' }}>
                <span className="truncate">{a.name}</span>
                <span className="zb-line-fig">
                  <Bar v={p.known / p.total} w={40} /> {p.known}/{p.total}
                </span>
              </div>
            ))}
            {!streets.length && <div className="zb-line zb-en" style={{ fontSize: 13 }}>Loading streets…</div>}
          </div>

          <div className="zb-label">Words</div>
          <div className="zb-line">
            <span className="zb-num">
              {phrasebook.count()}
              {due > 0 && <span style={{ color: 'var(--zb-acc)' }}> · {due} due</span>}
            </span>
            {due > 0 && <Pill id="journal-review" k="↵" hz="复习" py="fù xí" tone="acc" onClick={onReview} aria-label="Review now" style={{ animation: 'none' }} />}
          </div>
          {recent.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 16px', padding: '6px 14px 0' }}>
              {recent.map((e) => (
                <span key={e.id} className="zb-en" style={{ fontSize: 13 }}>
                  <span className="zb-hz" lang="zh-Hans" style={{ fontSize: 16, color: 'var(--zb-text)' }}>{e.hz}</span> {e.en.split(/[;(]/)[0].trim()}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
