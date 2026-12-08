import React, { useEffect, useState } from 'react';
import { listen } from '../../services/geminiClient';
import { CAT_LABEL, LEXICON, type LexCat } from '../../learn/lexicon';
import { dishMw } from '../../food/dishes';
import { masteryOf, MASTERY_COLOR, phrasebook, type Mastery } from '../../learn/phrasebook';
import { Pill } from '../../ui/kit';

/** Collector ranks: by words met. */
export const RANKS: [number, string, string][] = [
  [0, '游客', 'yóu kè · visitor'],
  [10, '新朋友', 'xīn péng you · new friend'],
  [30, '街坊', 'jiē fang · neighbour'],
  [60, '老街坊', 'lǎo jiē fang · old neighbour'],
  [120, '牛车水通', 'niú chē shuǐ tōng · Chinatown expert'],
  [200, '本地人', 'běn dì rén · local'],
];
export const rankOf = (n: number) => [...RANKS].reverse().find((r) => n >= r[0]) ?? RANKS[0];

const ORDER: LexCat[] = ['people', 'street', 'vehicle', 'food', 'shop', 'place', 'tree', 'colour', 'number', 'time', 'grammar'];
const MLABEL: Record<Mastery, string> = { new: 'New', learning: 'Learning', familiar: 'Familiar', mastered: 'Mastered' };
const gloss = (en: string) => en.split(/[;(]/)[0].trim();

/** 我的词典 on the phone: every word you have met, by topic, with its mastery; review from here. */
export const PhrasebookApp: React.FC<{ onReview: () => void }> = ({ onReview }) => {
  const [, force] = useState(0);
  useEffect(() => phrasebook.subscribe(() => force((n) => n + 1)) as unknown as () => void, []);
  const [cat, setCat] = useState<LexCat | 'all' | 'dishes'>('all');
  const words = phrasebook.all();
  const met = LEXICON.filter((e) => words[e.id]);
  const due = phrasebook.dueCount();
  const total = LEXICON.length;
  const rank = rankOf(met.length);
  const next = RANKS.find((r) => r[0] > met.length);
  // Dishes you have ordered at a stall (src/food/order.ts counts them), most eaten first.
  const dishes = LEXICON.filter((e) => e.cat === 'food' && phrasebook.missionCount(`dish:${e.id}`) > 0).sort((a, b) => phrasebook.missionCount(`dish:${b.id}`) - phrasebook.missionCount(`dish:${a.id}`));
  const list = met.filter((e) => cat === 'all' || e.cat === cat).sort((a, b) => (words[b.id]?.last ?? 0) - (words[a.id]?.last ?? 0));
  const cats = ORDER.filter((c) => met.some((e) => e.cat === c));

  const tabs = ['all', ...(dishes.length ? ['dishes'] : []), ...cats] as (LexCat | 'all' | 'dishes')[];
  return (
    <div id="phrasebook-app" className="zb-panel-body" style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '2px 14px 10px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <span title={next ? `${next[0] - met.length} more to ${next[1]}` : undefined}>
            <span className="zb-hz" lang="zh-Hans" style={{ fontSize: 18 }}>{rank[1]}</span> <span className="zb-en" style={{ fontSize: 13 }}>{rank[2].split(' · ')[1]}</span>
          </span>
          <span className="zb-en zb-num" style={{ fontSize: 13 }}>
            {met.length}/{total}
          </span>
        </div>
        <span className="zb-meter" style={{ marginTop: 8 }}>
          <i style={{ transform: `scaleX(${(met.length / Math.max(1, total)).toFixed(3)})` }} />
        </span>
        {due > 0 && (
          <div style={{ marginTop: 12 }}>
            <Pill id="phrasebook-review" hz="复习" py="fù xí" tail={String(due)} tone="acc" onClick={onReview} aria-label={`Review ${due} due word${due > 1 ? 's' : ''}`} style={{ animation: 'none' }} />
          </div>
        )}
      </div>
      {met.length === 0 ? (
        <div className="zb-en" style={{ padding: '6px 14px 14px', fontSize: 13, lineHeight: 1.5 }}>
          Words you meet are kept here. Press Q near a sign, a taxi or a tree.
        </div>
      ) : (
        <>
          {tabs.length > 2 && (
            <div className="zb-tabs" role="tablist">
              {tabs.map((c) => (
                <button key={c} type="button" role="tab" aria-selected={cat === c} className="zb-tab" onClick={() => setCat(c)}>
                  {c === 'all' ? 'All' : c === 'dishes' ? 'Dishes' : CAT_LABEL[c].en}
                </button>
              ))}
            </div>
          )}
          {cat === 'dishes' && (
            <div id="phrasebook-dishes">
              {dishes.map((e) => {
                const mw = dishMw(e);
                const n = phrasebook.missionCount(`dish:${e.id}`);
                return (
                  <button key={e.id} type="button" className="zb-item" onClick={() => listen(`一${mw.hz}${e.hz}`)} aria-label={`Hear ${e.en}`}>
                    <span className="zb-item-text">
                      <span className="zb-item-hz" lang="zh-Hans">一{mw.hz}{e.hz}</span>
                      <span className="zb-item-sub">{gloss(e.en)}</span>
                    </span>
                    <span className="zb-item-fig">×{n}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div style={{ display: cat === 'dishes' ? 'none' : undefined }}>
            {list.map((e) => {
              const m = masteryOf(words[e.id]);
              return (
                <button key={e.id} type="button" className="zb-item" onClick={() => listen(e.hz, e.py)} title={MLABEL[m]} aria-label={`Hear ${e.en}`}>
                  <span className="zb-item-text">
                    <span className="zb-item-hz" lang="zh-Hans">{e.hz}</span>
                    <span className="zb-item-sub">
                      {e.py} · {gloss(e.en)}
                    </span>
                  </span>
                  <span aria-hidden style={{ width: 6, height: 6, borderRadius: 3, background: MASTERY_COLOR[m], flex: 'none' }} />
                </button>
              );
            })}
          </div>
        </>
      )}
      <div style={{ marginTop: 'auto', paddingTop: 8 }}>
        <label className="zb-row-ctl">
          <span>Name things nearby</span>
          <input type="checkbox" checked={phrasebook.settings.hints} onChange={(e) => phrasebook.setSetting('hints', e.target.checked)} />
        </label>
        <label className="zb-row-ctl">
          <span>Say new words aloud</span>
          <input type="checkbox" checked={phrasebook.settings.autoplay} onChange={(e) => phrasebook.setSetting('autoplay', e.target.checked)} />
        </label>
      </div>
    </div>
  );
};
