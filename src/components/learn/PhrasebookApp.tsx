import React, { useEffect, useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { playMandarinPronunciation } from '../../services/geminiClient';
import { CAT_LABEL, LEXICON, type LexCat } from '../../learn/lexicon';
import { dishMw } from '../../food/dishes';
import { masteryOf, MASTERY_COLOR, phrasebook, type Mastery } from '../../learn/phrasebook';
import { ToneHanzi, TonePinyin } from './ToneText';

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
  const counts = useMemo(() => {
    const c: Record<Mastery, number> = { new: 0, learning: 0, familiar: 0, mastered: 0 };
    met.forEach((e) => c[masteryOf(words[e.id])]++);
    return c;
  }, [met, words]);
  // Dishes you have ordered at a stall (src/food/order.ts counts them), most eaten first.
  const dishes = LEXICON.filter((e) => e.cat === 'food' && phrasebook.missionCount(`dish:${e.id}`) > 0).sort((a, b) => phrasebook.missionCount(`dish:${b.id}`) - phrasebook.missionCount(`dish:${a.id}`));
  const list = met.filter((e) => cat === 'all' || e.cat === cat).sort((a, b) => (words[b.id]?.last ?? 0) - (words[a.id]?.last ?? 0));
  const cats = ORDER.filter((c) => met.some((e) => e.cat === c));

  return (
    <div id="phrasebook-app" className="flex-1 overflow-y-auto bg-[#0d0d0f] text-white" style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <div className="px-3.5 pt-3 pb-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-baseline justify-between">
          <span className="font-cn text-[17px] font-semibold">我的词典</span>
          <span className="text-[10.5px] text-white/45">
            {met.length} of {total} words met
          </span>
        </div>
        <div className="mt-1 text-[11px] text-white/60">
          <span className="font-cn text-white/85">{rank[1]}</span> {rank[2]}
          {next && <span className="text-white/35"> · {next[0] - met.length} more to {next[1]}</span>}
        </div>
        <div className="flex h-1.5 rounded-full overflow-hidden mt-2 bg-white/10">
          {(['mastered', 'familiar', 'learning', 'new'] as Mastery[]).map((m) => (
            <div key={m} style={{ width: `${(counts[m] / Math.max(1, total)) * 100}%`, background: MASTERY_COLOR[m] }} />
          ))}
        </div>
        <div className="flex gap-2.5 mt-1.5 text-[9.5px] text-white/50">
          {(['new', 'learning', 'familiar', 'mastered'] as Mastery[]).map((m) => (
            <span key={m} className="flex items-center gap-1">
              <span style={{ width: 5, height: 5, borderRadius: 3, background: MASTERY_COLOR[m] }} />
              {MLABEL[m]} {counts[m]}
            </span>
          ))}
        </div>
        <button
          onClick={onReview}
          disabled={!due}
          className="mt-2.5 w-full py-1.5 rounded-md text-[11.5px] font-semibold cursor-pointer disabled:cursor-default"
          style={{ background: due ? 'rgba(255,210,63,0.16)' : 'rgba(255,255,255,0.05)', color: due ? '#ffd23f' : 'rgba(255,255,255,0.35)' }}
        >
          {due ? `Review ${due} due word${due > 1 ? 's' : ''} (J)` : 'Nothing due · keep exploring'}
        </button>
      </div>
      {met.length === 0 ? (
        <div className="p-4 text-[12px] text-white/55 leading-relaxed">
          Walk up to things in the street (a taxi, a bus stop, a shop sign, a tree) and their Mandarin names appear. Press Q to look closer. Every word you meet is kept here.
        </div>
      ) : (
        <>
          <div className="flex gap-1 px-3 py-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
            {(['all', ...(dishes.length ? ['dishes'] : []), ...cats] as (LexCat | 'all' | 'dishes')[]).map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className="px-2 py-0.5 rounded-full text-[10.5px] whitespace-nowrap cursor-pointer"
                style={{ background: cat === c ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.05)', color: cat === c ? 'white' : 'rgba(255,255,255,0.55)' }}
              >
                {c === 'all' ? 'All' : c === 'dishes' ? `Dishes ordered ${dishes.length}` : CAT_LABEL[c].en}
              </button>
            ))}
          </div>
          {cat === 'dishes' && (
            <div id="phrasebook-dishes" className="px-2 pb-3">
              <div className="px-1.5 pb-1 text-[10.5px] text-white/45">Every dish you have ordered, with the measure word you order it by.</div>
              {dishes.map((e) => {
                const mw = dishMw(e);
                const n = phrasebook.missionCount(`dish:${e.id}`);
                return (
                  <button key={e.id} onClick={() => playMandarinPronunciation(`一${mw.hz}${e.hz}`)} className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-md text-left hover:bg-white/5 cursor-pointer" title="Listen">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <ToneHanzi hz={e.hz} py={e.py} className="text-[16px] shrink-0" />
                        <TonePinyin py={e.py} className="text-[10.5px] truncate" />
                      </span>
                      <span className="block text-[10.5px] text-white/55 truncate">
                        <span className="font-cn text-white/75">一{mw.hz}</span> {mw.py} · {e.en}
                      </span>
                    </span>
                    <span className="text-[10.5px] text-white/50 shrink-0">×{n}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="px-2 pb-3" style={{ display: cat === 'dishes' ? 'none' : undefined }}>
            {list.map((e) => {
              const m = masteryOf(words[e.id]);
              return (
                <button
                  key={e.id}
                  onClick={() => playMandarinPronunciation(e.hz, e.py)}
                  className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-md text-left hover:bg-white/5 cursor-pointer"
                  title={`${MLABEL[m]} · listen`}
                >
                  <span style={{ width: 6, height: 6, borderRadius: 3, background: MASTERY_COLOR[m], flex: 'none' }} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <ToneHanzi hz={e.hz} py={e.py} className="text-[16px] shrink-0" />
                      <TonePinyin py={e.py} className="text-[10.5px] truncate" />
                    </span>
                    <span className="block text-[10.5px] text-white/55 truncate">{e.en}</span>
                  </span>
                  <Volume2 className="w-3.5 h-3.5 text-white/30 shrink-0" />
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="px-3.5 py-2.5 flex flex-col gap-1.5 text-[11px] text-white/65" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <label className="flex items-center justify-between cursor-pointer">
          Show names of things nearby
          <input type="checkbox" checked={phrasebook.settings.hints} onChange={(e) => phrasebook.setSetting('hints', e.target.checked)} />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          Say new words aloud
          <input type="checkbox" checked={phrasebook.settings.autoplay} onChange={(e) => phrasebook.setSetting('autoplay', e.target.checked)} />
        </label>
      </div>
    </div>
  );
};
