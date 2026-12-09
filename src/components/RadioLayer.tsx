import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { openCredits } from '../ui/credits';
import { radio, LyricLine, StationId, STATION_ORDER } from '../game/radio/radio';
import { LEX_BY_HZ } from '../learn/lexicon';
import { phrasebook } from '../learn/phrasebook';
import { isHan, zipHanPy } from '../learn/pinyin';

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
      {showBanner && station && (
        <div id="radio-banner" className="zb-radio">
          <div key={station.en}>
            <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.3 }}>
              <span className="zb-hz" lang="zh-Hans">{station.cn}</span> <span style={{ color: 'var(--zb-text-2)', fontSize: 15 }}>{station.en}</span>
            </div>
            {track && radio.station !== 'off' && (
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--zb-text-2)' }}>
                <span className="zb-hz" lang="zh-Hans">{track.cn}</span>
              </div>
            )}
          </div>
        </div>
      )}
      {karaoke && !suppressed && stopped && !radio.lyricsOn && (
        <div id="karaoke-hint" className="zb-ui zb-halo fixed left-1/2 z-[40] -translate-x-1/2 pointer-events-none" style={{ bottom: 118, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="zb-key">I</span>
          <span className="zb-hz" lang="zh-Hans" style={{ fontSize: 18 }}>歌词</span>
          <span className="zb-en" style={{ fontSize: 13, color: 'var(--zb-text-2)' }}>lyrics</span>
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
    <div id="karaoke-lyrics" className="zb-ui zb-halo fixed left-1/2 z-[40] -translate-x-1/2 pointer-events-none text-center" style={{ bottom: 70, padding: '0 24px', maxWidth: '92vw', opacity: done ? 0.4 : 1 }}>
      <SungLine key={li} line={line} t={t} />
      {radio.english && <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--zb-text-2)', marginTop: 4 }}>{line.en}</div>}
      {next && (
        <div className="zb-hz" lang="zh-Hans" style={{ fontSize: 17, color: 'var(--zb-text-3)', marginTop: 6 }}>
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
          style={{ left: ball.x - 5.5, transform: `translateY(${ball.y}px)`, background: 'var(--zb-acc)' }}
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
          >
            <span style={{ fontSize: 12, fontWeight: 500, lineHeight: 1, height: 14, color: c.py ? 'var(--zb-text-2)' : 'transparent', opacity: sung ? 1 : 0.6 }}>
              {c.py ?? ''}
            </span>
            <span className={`zb-hz${c.known ? ' zb-u-thin' : ''}`} lang="zh-Hans" style={{ fontSize: 30, lineHeight: 1.25, color: sung ? 'var(--zb-acc)' : 'var(--zb-text)' }}>
              {c.c}
            </span>
          </span>
        );
      })}
    </div>
  );
};

/** Phone > Settings: radio on or muted, volume, station, the karaoke English line, and the music credits. */
export const RadioSettings: React.FC = () => {
  useRadio();
  const names: Record<StationId, string> = { classic: '古韵 Classic FM', karaoke: '卡拉OK Karaoke 88', getai: '歌台 Getai Radio', lofi: '夜猫 Night Cat Lo-fi', off: 'Off' };
  return (
    <div id="radio-settings">
      <div className="zb-label">
        <span className="zb-hz" lang="zh-Hans">收音机</span> Radio
      </div>
      <button type="button" className="zb-row-ctl" onClick={() => radio.setMuted(!radio.muted)}>
        <span>Sound</span>
        <span className="zb-row-val">{radio.muted ? 'Muted' : 'On'}</span>
      </button>
      <label className="zb-row-ctl">
        <span>Volume</span>
        <input id="radio-volume" type="range" min={0} max={100} value={Math.round(radio.volume * 100)} onChange={(e) => radio.setVolume(Number(e.target.value) / 100)} style={{ flex: 1, maxWidth: 160 }} aria-label="Radio volume" />
      </label>
      <label className="zb-row-ctl">
        <span>
          Station <span className="zb-k">,</span>
          <span className="zb-k">.</span>
        </span>
        <select value={radio.station} onChange={(e) => radio.tune(e.target.value as StationId)}>
          {STATION_ORDER.map((id) => (
            <option key={id} value={id}>
              {names[id]}
            </option>
          ))}
        </select>
      </label>
      <label className="zb-row-ctl">
        <span>Karaoke in English</span>
        <input type="checkbox" checked={radio.english} onChange={(e) => radio.setEnglish(e.target.checked)} />
      </label>
      <MusicCredits />
      <button type="button" id="open-credits" className="zb-row-ctl" onClick={openCredits}>
        <span>Credits and licences</span>
        <span className="zb-row-val">›</span>
      </button>
    </div>
  );
};

/** Per-track credits: melody origin, lyrics, licence status, performer. */
const MusicCredits: React.FC = () => {
  useRadio();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="zb-row-ctl"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          void radio.loadManifest();
        }}
      >
        <span>Music credits</span>
        <span className="zb-row-val">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div id="radio-credits" className="zb-en" style={{ padding: '0 14px 12px', fontSize: 12, lineHeight: 1.5, userSelect: 'text' }}>
          <div>All radio music is original to ZǒuBa: arrangements of public-domain melodies and new compositions, synthesised in code. No third-party recordings.</div>
          {radio.stations().map((st) => (
            <div key={st.id} style={{ marginTop: 8 }}>
              <div style={{ color: 'var(--zb-text)', fontWeight: 600 }}>
                {st.cn} {st.en}
              </div>
              {st.tracks.map((t) => (
                <div key={t.id}>
                  <span style={{ color: 'var(--zb-text-2)' }}>
                    {t.cn} {t.title}
                  </span>{' '}
                  ({t.instruments}). Melody: {t.credit.melody}.{t.credit.lyrics ? ` Lyrics: ${t.credit.lyrics}.` : ''}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
};
