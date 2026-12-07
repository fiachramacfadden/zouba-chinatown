import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { radio, LyricLine, StationId, STATION_ORDER } from '../game/radio/radio';
import { LEX_BY_HZ } from '../learn/lexicon';
import { phrasebook } from '../learn/phrasebook';
import { TONE_COLOR, isHan, zipHanPy } from '../learn/pinyin';
import { GTA_FONT, GtaKey, KEY_GREEN, KEY_YELLOW } from './GtaTopLeftMenu';

/*
 * The car radio's on-screen parts: the GTA-style station banner (station name and song when you
 * get in or change station), and karaoke mode. Lyrics (汉字 + pinyin, optional English, a
 * bouncing ball) only ever show while the car is STOPPED; while driving the karaoke station is
 * audio only. Words you already know from the lexicon are highlighted in green.
 */

const useRadio = () => useSyncExternalStore(radio.subscribe.bind(radio), () => radio.version());

const BANNER_MS = 3200;

/** Split a lyric line into lexicon words (greedy, longest first) so known words can be marked. */
function segment(hz: string): { text: string; lex?: string }[] {
  const chars = [...hz];
  const out: { text: string; lex?: string }[] = [];
  for (let i = 0; i < chars.length; ) {
    let hit = 0;
    if (isHan(chars[i]))
      for (let n = Math.min(5, chars.length - i); n >= 1; n--) {
        if (LEX_BY_HZ[chars.slice(i, i + n).join('')]) {
          hit = n;
          break;
        }
      }
    if (hit) {
      const text = chars.slice(i, i + hit).join('');
      out.push({ text, lex: LEX_BY_HZ[text].id });
      i += hit;
    } else out.push({ text: chars[i++] });
  }
  return out;
}

const BANNER_CSS = `
@keyframes zb-radio-in { 0% { opacity: 0; transform: translate(-50%, -8px) } 100% { opacity: 1; transform: translate(-50%, 0) } }
#radio-banner { animation: zb-radio-in .25s ease-out }
/* While karaoke lyrics are up they take the objective's place at the bottom centre; it comes back when they go. */
body.zb-karaoke #hud-objective { opacity: 0; transition: opacity .2s }
@media (prefers-reduced-motion: reduce) { #radio-banner, #karaoke-ball { animation: none !important; transition: none !important } }
`;

export const RadioLayer: React.FC<{ suppressed?: boolean }> = ({ suppressed }) => {
  useRadio();
  const [, force] = useState(0);
  // banner timer
  useEffect(() => {
    if (!radio.bannerAt) return;
    const left = BANNER_MS - (performance.now() - radio.bannerAt);
    if (left <= 0) return;
    const id = window.setTimeout(() => force((n) => n + 1), left + 30);
    return () => window.clearTimeout(id);
  }, [radio.bannerAt]);

  const inCar = radio.isInCar();
  const station = radio.stationInfo();
  const track = radio.nowPlaying();
  const showBanner = inCar && !suppressed && radio.bannerAt > 0 && performance.now() - radio.bannerAt < BANNER_MS;
  const stopped = radio.isStopped();
  const karaoke = inCar && radio.station === 'karaoke' && Boolean(track?.lyrics);

  return (
    <>
      <style>{BANNER_CSS}</style>
      {showBanner && station && (
        <div
          id="radio-banner"
          className="fixed left-1/2 top-[64px] z-[40] pointer-events-none text-center"
          style={{ transform: 'translateX(-50%)', fontFamily: GTA_FONT, textShadow: '0 2px 4px #000, 0 0 2px #000' }}
        >
          {station.freq && <div className="text-[11px] font-bold tracking-[0.25em] text-white/70">{station.freq}</div>}
          <div className="text-[26px] font-black leading-tight" style={{ color: KEY_YELLOW }}>
            {station.cn} <span className="text-white">{station.en}</span>
          </div>
          {track && radio.station !== 'off' && (
            <div className="text-[13px] text-white/90 font-semibold">
              {track.cn} · {track.title}
            </div>
          )}
        </div>
      )}
      {karaoke && !suppressed && stopped && !radio.lyricsOn && (
        <div id="karaoke-hint" className="fixed left-1/2 bottom-[118px] z-[40] -translate-x-1/2 pointer-events-none bg-black/80 px-3 py-1.5 text-[12px] text-white" style={{ fontFamily: GTA_FONT }}>
          <GtaKey>I</GtaKey> Show lyrics <span style={{ color: KEY_YELLOW }}>歌词 gēcí</span>
        </div>
      )}
      {radio.lyricsVisible() && !suppressed && track?.lyrics && <Karaoke lines={track.lyrics} />}
    </>
  );
};

const Karaoke: React.FC<{ lines: LyricLine[] }> = ({ lines }) => {
  const [t, setT] = useState(radio.time());
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setT(radio.time());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    document.body.classList.add('zb-karaoke');
    return () => document.body.classList.remove('zb-karaoke');
  }, []);
  // current line: the last one that has started (shown a beat early), else the first
  let li = lines.findIndex((l, i) => t >= l.t - 1.2 && (i === lines.length - 1 || t < lines[i + 1].t - 1.2));
  if (li < 0) li = t < lines[0].t ? 0 : lines.length - 1;
  const line = lines[li];
  const next = lines[li + 1] && lines[li + 1].t - lines[li].t < 30 ? lines[li + 1] : null;
  const done = t > line.end + 1.5 && !next;
  return (
    <div
      id="karaoke-lyrics"
      className="fixed left-1/2 bottom-[96px] z-[40] -translate-x-1/2 pointer-events-none text-center px-6 py-3 max-w-[92vw]"
      style={{ fontFamily: GTA_FONT, background: 'linear-gradient(180deg, rgba(0,0,0,0.55), rgba(0,0,0,0.8))', borderRadius: 6, opacity: done ? 0.4 : 1 }}
    >
      <div className="flex items-center justify-center gap-2 text-[10px] tracking-[0.2em] text-white/60 mb-1">
        <span style={{ color: KEY_YELLOW }}>卡拉OK</span> KARAOKE <span className="text-white/40">·</span> <GtaKey small>I</GtaKey> hide
        <span className="text-white/40">·</span>
        <span style={{ color: KEY_GREEN }}>green</span> = words you know
      </div>
      <SungLine key={li} line={line} t={t} />
      {radio.english && <div className="text-[13px] text-white/85 mt-1 italic">{line.en}</div>}
      {next && (
        <div className="text-[15px] text-white/45 mt-1.5" style={{ letterSpacing: '0.08em' }}>
          {next.hz}
        </div>
      )}
    </div>
  );
};

const SungLine: React.FC<{ line: LyricLine; t: number }> = ({ line, t }) => {
  const cells = useMemo(() => {
    const zipped = zipHanPy(line.hz, line.py);
    const segs = segment(line.hz);
    // character → its word's lexicon id (if any)
    const lexOf: (string | undefined)[] = [];
    segs.forEach((s) => [...s.text].forEach(() => lexOf.push(s.lex)));
    let k = 0;
    return zipped.map((z, i) => {
      const lex = lexOf[i];
      const known = Boolean(lex && phrasebook.word(lex));
      return { c: z.c, py: z.s?.text, tone: z.s?.tone, syl: z.s ? k++ : -1, lex, known };
    });
  }, [line]);
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const wrap = useRef<HTMLDivElement | null>(null);
  // which syllable is being sung, and how far through it
  let cur = -1;
  for (let i = 0; i < line.syl.length; i++) if (t >= line.syl[i].t) cur = i;
  const s = line.syl[cur];
  const prog = s ? Math.min(1, (t - s.t) / Math.max(0.15, s.d)) : 0;
  // ball: hop from syllable to syllable
  let ball: { x: number; y: number } | null = null;
  const cellOf = (syl: number) => cells.findIndex((c) => c.syl === syl);
  const elA = refs.current[cellOf(Math.max(0, cur))];
  if (elA && wrap.current) {
    const xa = elA.offsetLeft + elA.offsetWidth / 2;
    const nextEl = refs.current[cellOf(cur + 1)];
    const hop = cur >= 0 && nextEl ? Math.min(1, Math.max(0, (prog - 0.55) / 0.45)) : 0;
    const xb = nextEl ? nextEl.offsetLeft + nextEl.offsetWidth / 2 : xa;
    const x = cur < 0 ? xa : xa + (xb - xa) * hop;
    const y = cur < 0 ? -10 : hop > 0 ? -Math.sin(Math.PI * hop) * 16 : -Math.sin(Math.PI * Math.min(1, prog / 0.55)) * 5;
    ball = { x, y };
  }
  return (
    <div ref={wrap} className="relative inline-flex flex-wrap justify-center items-end pt-4">
      {ball && (
        <div
          id="karaoke-ball"
          className="absolute top-0 w-[11px] h-[11px] rounded-full"
          style={{ left: ball.x - 5.5, transform: `translateY(${ball.y}px)`, background: KEY_YELLOW, boxShadow: '0 0 8px #ffd23f' }}
        />
      )}
      {cells.map((c, i) => {
        const sung = c.syl >= 0 && c.syl <= cur;
        const isNow = c.syl === cur;
        return (
          <span
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className="inline-flex flex-col items-center mx-[2px]"
            data-known={c.known ? '1' : undefined}
            title={c.lex ? (c.known ? 'You know this word' : 'In the lexicon') : undefined}
          >
            <span className="text-[12px] leading-none h-[14px]" style={{ color: c.tone ? TONE_COLOR[c.tone] : 'transparent', opacity: sung ? 1 : 0.6 }}>
              {c.py ?? ''}
            </span>
            <span
              className="text-[30px] leading-[1.15] font-bold"
              style={{
                color: sung ? (c.known ? KEY_GREEN : KEY_YELLOW) : c.known ? '#bfe9c4' : '#ffffff',
                textShadow: isNow ? '0 0 10px rgba(255,210,63,0.8)' : '0 2px 3px #000',
                borderBottom: c.known ? `2px solid ${KEY_GREEN}` : c.lex ? '1px dotted rgba(255,255,255,0.35)' : '2px solid transparent',
              }}
            >
              {c.c}
            </span>
          </span>
        );
      })}
    </div>
  );
};

/** Phone > Settings: radio volume, mute, last station, karaoke English line. */
export const RadioSettings: React.FC = () => {
  useRadio();
  const names: Record<StationId, string> = { classic: '古韵 Classic FM', karaoke: '卡拉OK Karaoke 88', getai: '歌台 Getai Radio', lofi: '夜猫 Night Cat Lo-fi', off: 'Off' };
  return (
    <div id="radio-settings" className="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-left">
          <div className="text-xs font-bold text-white">Car radio 收音机</div>
          <div className="text-[10px] text-zinc-400">In a car: , / . or mouse wheel</div>
        </div>
        <button
          onClick={() => radio.setMuted(!radio.muted)}
          className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${radio.muted ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'}`}
        >
          {radio.muted ? 'Muted' : 'On'}
        </button>
      </div>
      <label className="flex items-center gap-2 text-[10px] text-zinc-300">
        Volume
        <input
          id="radio-volume"
          type="range"
          min={0}
          max={100}
          value={Math.round(radio.volume * 100)}
          onChange={(e) => radio.setVolume(Number(e.target.value) / 100)}
          className="flex-1 accent-amber-400"
          aria-label="Radio volume"
        />
        <span className="w-7 text-right">{Math.round(radio.volume * 100)}</span>
      </label>
      <label className="flex items-center gap-2 text-[10px] text-zinc-300">
        Station
        <select value={radio.station} onChange={(e) => radio.tune(e.target.value as StationId)} className="flex-1 bg-zinc-800 text-white rounded px-1 py-0.5">
          {STATION_ORDER.map((id) => (
            <option key={id} value={id}>
              {names[id]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-[10px] text-zinc-300 cursor-pointer">
        <input type="checkbox" checked={radio.english} onChange={(e) => radio.setEnglish(e.target.checked)} className="accent-amber-400" />
        Karaoke: show the English line
      </label>
      <MusicCredits />
    </div>
  );
};

/** Per-track credits: melody origin, lyrics, licence status, performer. */
const MusicCredits: React.FC = () => {
  useRadio();
  const [open, setOpen] = useState(false);
  return (
    <div className="text-[10px] text-zinc-400">
      <button
        onClick={() => {
          setOpen(!open);
          void radio.loadManifest();
        }}
        className="underline cursor-pointer"
      >
        {open ? 'Hide music credits' : 'Music credits'}
      </button>
      {open && (
        <div id="radio-credits" className="mt-1 max-h-48 overflow-y-auto space-y-1.5 pr-1">
          <div>All radio music is original to ZǒuBa: arrangements of public-domain melodies and new compositions, synthesised in code. No third-party recordings.</div>
          {radio.stations().map((st) => (
            <div key={st.id}>
              <div className="text-zinc-200 font-bold">
                {st.cn} {st.en}
              </div>
              {st.tracks.map((t) => (
                <div key={t.id} className="pl-2">
                  <span className="text-zinc-200">
                    {t.cn} {t.title}
                  </span>{' '}
                  ({t.instruments}). Melody: {t.credit.melody}.{t.credit.lyrics ? ` Lyrics: ${t.credit.lyrics}.` : ''}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
