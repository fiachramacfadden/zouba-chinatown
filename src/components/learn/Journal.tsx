// The journal (J): what to do next and how far you have come, in one small panel
// (docs/learn/LEARN_UX.md §6). Up front: how many words you know (Enter reviews the ones that are due),
// today's three goals and the street you are on. Every other street waits behind the Streets tab.
// Pauses nothing; Esc or J closes.
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { areaAt, areas, progressOf } from '../../learn/areas';
import { goals } from '../../learn/goals';
import { phrasebook } from '../../learn/phrasebook';
import { learnUi } from '../../ui/learnUi';
import { X } from 'lucide-react';
import { K, Pill } from '../../ui/kit';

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
  const [tab, setTab] = useState<'today' | 'streets'>('today');
  // the one street shown up front: where you stand, else the one you know best
  const lead = hereArea ? { a: hereArea, p: progressOf(hereArea) } : streets[0];
  const gl = goals.list();

  /** "Review 5 words (J)" -> the sentence, and its key as a key hint */
  const goalText = (t: string) => {
    const m = t.match(/^(.*?)\s*\(([A-Z])(?:,[^)]*)?\)\s*$/);
    return m ? (
      <>
        {m[1]} <K>{m[2]}</K>
      </>
    ) : (
      t
    );
  };
  const street = ({ a, p }: (typeof streets)[number], big?: boolean) => (
    <div key={a.name} className="zb-line" id={big ? 'journal-here' : undefined} data-here={a.name === here ? '' : undefined}>
      <span className="truncate">{a.name}</span>
      <span className="zb-line-fig">
        <Bar v={p.known / p.total} w={big ? 64 : 48} /> {p.known}/{p.total}
      </span>
    </div>
  );

  return (
    <div id="journal" className="zb-scrim z-[47]" style={{ ['--panel-w' as string]: '400px' }} onClick={onClose}>
      <div className="zb-panel" role="dialog" aria-label="Journal" onClick={(e) => e.stopPropagation()}>
        <div className="zb-bar">
          <div className="zb-bar-title" style={{ paddingLeft: 14 }}>
            <span className="zb-hz" lang="zh-Hans">日记</span>
            <span className="zb-en">Journal</span>
          </div>
          <div className="zb-tabs" role="tablist" style={{ padding: 0 }}>
            <button type="button" role="tab" className="zb-tab" aria-selected={tab === 'today'} onClick={() => setTab('today')}>Today</button>
            <button type="button" role="tab" className="zb-tab" aria-selected={tab === 'streets'} onClick={() => setTab('streets')}>Streets</button>
          </div>
          <button type="button" className="zb-tool" aria-label="Close (J)" onClick={onClose}>
            <X size={19} strokeWidth={1.75} />
          </button>
        </div>
        {tab === 'today' ? (
          <div className="zb-panel-body" style={{ paddingBottom: 12 }}>
            {/* the one number: words you know */}
            <div className="pn-count" id="journal-words">
              <span className="pn-count-n zb-num">{phrasebook.count()}</span>
              <span className="pn-count-of">
                <span className="zb-hz" lang="zh-Hans">个词</span> words
                {due > 0 && <span className="pn-count-due"> · {due} due</span>}
              </span>
              {due > 0 && <Pill id="journal-review" k="↵" hz="复习" py="fù xí" tone="acc" onClick={onReview} aria-label="Review now" style={{ animation: 'none', marginLeft: 'auto' }} />}
            </div>
            <div id="journal-goals">
              {gl.map((g) => (
                <div key={g.id} className="zb-line" data-goal={g.kind} data-done={g.have >= g.need ? '' : undefined}>
                  <span>{goalText(g.title)}</span>
                  <span className="zb-line-fig">
                    <Bar v={g.have / g.need} w={64} /> {g.have}/{g.need}
                  </span>
                </div>
              ))}
            </div>
            <div id="journal-streets" className="pn-lead">
              {lead ? street(lead, true) : <div className="zb-line zb-en" style={{ fontSize: 13 }}>Loading streets…</div>}
            </div>
          </div>
        ) : (
          <div className="zb-panel-body" style={{ paddingBottom: 12 }}>
            <div id="journal-streets">
              {streets.map((s2) => street(s2))}
              {!streets.length && <div className="zb-line zb-en" style={{ fontSize: 13 }}>Loading streets…</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
