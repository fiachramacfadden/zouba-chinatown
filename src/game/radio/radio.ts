// In-car radio, GTA-style. Getting into any car switches it on at the last station; `,` / `.` or
// the mouse wheel change station (Off is a station). Music lives in public/radio (rendered by
// tools/radio/render.ts: original arrangements of public-domain melodies and original tracks) and
// is fetched only the first time the player sits in a car.
//
// Each station runs on a virtual clock, so tuning away and back lands mid-song as if it had been
// playing all along. Music ducks under speech (teacher, TTS, the mic), fades in and out with the
// car, and is muffled from outside once the door is shut. It never starts outside a car.
import { ambientAudio } from '../ambientAudio';
import { playMandarinPronunciation } from '../../services/geminiClient';

export type StationId = 'classic' | 'karaoke' | 'getai' | 'lofi' | 'off';
export const STATION_ORDER: StationId[] = ['classic', 'karaoke', 'getai', 'lofi', 'off'];

export interface LyricLine {
  hz: string;
  py: string;
  en: string;
  t: number;
  end: number;
  syl: { t: number; d: number }[];
}
export interface Credit {
  melody: string;
  lyrics?: string;
  status: string;
  ref?: string;
  performer: string;
  arrangement: string;
}
export interface Track {
  id: string;
  title: string;
  cn: string;
  instruments: string;
  file: string;
  dur: number;
  credit: Credit;
  lyrics?: LyricLine[];
}
export interface Station {
  id: Exclude<StationId, 'off'>;
  cn: string;
  en: string;
  freq: string;
  ident: { hz: string; py: string; en: string };
  jingle: { file: string; dur: number };
  tracks: Track[];
}
interface Item {
  kind: 'track' | 'jingle';
  file: string;
  dur: number;
  track?: Track;
}

export const OFF_STATION = { id: 'off' as const, cn: '关', en: 'Radio Off', freq: '' };

const LS = { station: 'zb-radio-station', volume: 'zb-radio-volume', muted: 'zb-radio-muted', lyrics: 'zb-radio-lyrics', english: 'zb-radio-english' };
const lsGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};

type Zb = {
  playerPos?: { x: number; z: number };
  activeVehicle?: { vehicleState?: { speed: number; group?: { position: { x: number; z: number } } } } | null;
};

const STOP_SPEED = 0.35; // m/s: below this the car counts as stopped
const STOP_HOLD = 0.6; // seconds stopped before lyrics may show
const OUTSIDE_RANGE = 16; // metres: beyond this the parked car's radio is out of earshot
const OUTSIDE_MAX = 40; // seconds the radio keeps playing in a car you have left
const ANTI_SPAM = 45_000; // ms between DJ idents for the same station

class Radio {
  station: StationId = 'classic';
  volume = 0.7;
  muted = false;
  lyricsOn = true;
  english = true;

  private manifest: { stations: Station[] } | null = null;
  private loading: Promise<void> | null = null;
  private el: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private muffle: BiquadFilterNode | null = null;
  private item: Item | null = null;
  private itemIdx = -1;
  private inCar = false;
  private car: { x: number; z: number } | null = null;
  private outsideSince = 0;
  private stoppedFor = 0;
  private lastTick = performance.now();
  private fade = 0; // 0..1, follows the car (in / outside / away)
  private identAt: Record<string, number> = {};
  private identTimer = 0;
  private offsets: Record<string, number> = {};
  private listeners = new Set<() => void>();
  private ver = 0;
  private wheelAcc = 0;
  private wheelAt = 0;
  private everEntered = false;
  /** last station change or car entry, for the station banner */
  bannerAt = 0;
  /** the DJ's last ident line (shown with the banner, never while moving) */
  ident: { hz: string; py: string; en: string; at: number } | null = null;

  constructor() {
    const s = lsGet(LS.station) as StationId | null;
    if (s && STATION_ORDER.includes(s)) this.station = s;
    const v = parseFloat(lsGet(LS.volume) ?? '');
    if (Number.isFinite(v)) this.volume = Math.min(1, Math.max(0, v));
    this.muted = lsGet(LS.muted) === '1';
    this.lyricsOn = lsGet(LS.lyrics) !== '0';
    this.english = lsGet(LS.english) !== '0';
    // each station starts somewhere different in its playlist
    STATION_ORDER.forEach((id, i) => (this.offsets[id] = (i * 97.3 + Math.random() * 600) % 600));
    if (typeof window !== 'undefined') {
      window.setInterval(this.tick, 100);
      window.addEventListener('keydown', this.onKey);
      window.addEventListener('wheel', this.onWheel, { passive: true });
    }
  }

  // ---------------------------------------------------------------- public state

  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  version() {
    return this.ver;
  }
  private changed() {
    this.ver++;
    this.listeners.forEach((l) => l());
  }

  stations(): Station[] {
    return this.manifest?.stations ?? [];
  }
  stationInfo(id: StationId = this.station) {
    if (id === 'off') return OFF_STATION;
    return this.manifest?.stations.find((s) => s.id === id) ?? null;
  }
  isInCar() {
    return this.inCar;
  }
  /** The car is at a standstill (lyrics may show). */
  isStopped() {
    return this.inCar && this.stoppedFor >= STOP_HOLD;
  }
  nowPlaying(): Track | null {
    return this.item?.kind === 'track' ? this.item.track ?? null : null;
  }
  /** Seconds into the current item. */
  time() {
    return this.el?.currentTime ?? 0;
  }
  /** Lyrics may be drawn now: karaoke station, a song with lyrics, the car stopped, lyrics on. */
  lyricsVisible() {
    return this.station === 'karaoke' && this.lyricsOn && this.isStopped() && Boolean(this.nowPlaying()?.lyrics) && !this.el?.paused;
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    lsSet(LS.volume, String(this.volume));
    this.applyGain(0.05);
    this.changed();
  }
  setMuted(m: boolean) {
    this.muted = m;
    lsSet(LS.muted, m ? '1' : '0');
    this.applyGain(0.05);
    this.changed();
  }
  setEnglish(on: boolean) {
    this.english = on;
    lsSet(LS.english, on ? '1' : '0');
    this.changed();
  }
  setLyrics(on: boolean) {
    this.lyricsOn = on;
    lsSet(LS.lyrics, on ? '1' : '0');
    this.changed();
  }

  next(dir = 1) {
    const i = STATION_ORDER.indexOf(this.station);
    this.tune(STATION_ORDER[(i + dir + STATION_ORDER.length) % STATION_ORDER.length]);
  }

  tune(id: StationId) {
    if (!STATION_ORDER.includes(id)) return;
    this.station = id;
    lsSet(LS.station, id);
    this.bannerAt = performance.now();
    this.static();
    if (this.inCar) this.startStation();
    this.changed();
  }

  /** Snapshot for headless checks (tests/radio_check.mjs). */
  debug() {
    const el = this.el;
    return {
      station: this.station,
      inCar: this.inCar,
      stopped: this.isStopped(),
      loaded: Boolean(this.manifest),
      item: this.item ? { kind: this.item.kind, file: this.item.file, track: this.item.track?.id ?? null } : null,
      el: el ? { src: el.currentSrc || el.src, paused: el.paused, muted: el.muted, time: +el.currentTime.toFixed(2), readyState: el.readyState } : null,
      fade: +this.fade.toFixed(2),
      gain: this.gain ? +this.gain.gain.value.toFixed(3) : null,
      volume: this.volume,
      muted: this.muted,
      lyricsOn: this.lyricsOn,
      lyricsVisible: this.lyricsVisible(),
      ctx: this.ctx?.state ?? null,
    };
  }

  // ---------------------------------------------------------------- loading + audio graph

  /** Fetch the station list without playing anything (the credits screen). */
  loadManifest() {
    return this.load();
  }

  private load() {
    if (this.loading) return this.loading;
    this.loading = fetch('/radio/stations.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`radio manifest ${r.status}`))))
      .then((m: { stations: Station[] }) => {
        this.manifest = m;
        this.changed();
      })
      .catch((e) => {
        this.loading = null;
        console.warn('[radio] could not load stations', e);
      });
    return this.loading;
  }

  private ensureAudio() {
    if (this.el) return;
    const el = new Audio();
    (el as any).__zbRadio = true; // ambientAudio: music is not a voice, never duck the street for it
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    // automated test browsers stay silent (see main.tsx)
    if (typeof navigator !== 'undefined' && navigator.webdriver) el.muted = true;
    el.addEventListener('ended', () => this.advance());
    el.addEventListener('playing', () => this.changed());
    el.addEventListener('pause', () => this.changed());
    el.addEventListener('error', () => {
      // skip a broken file rather than stall the station
      if (this.inCar && this.station !== 'off') window.setTimeout(() => this.advance(), 1500);
    });
    this.el = el;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new AC();
      const src = ctx.createMediaElementSource(el);
      const muffle = ctx.createBiquadFilter();
      muffle.type = 'lowpass';
      muffle.frequency.value = 18000;
      muffle.Q.value = 0.5;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(muffle).connect(gain).connect(ctx.destination);
      this.ctx = ctx;
      this.gain = gain;
      this.muffle = muffle;
    } catch {
      // no WebAudio: fall back to the element's own volume (no muffling)
      this.ctx = null;
    }
  }

  private schedule(st: Station): Item[] {
    const out: Item[] = [];
    st.tracks.forEach((t) => {
      out.push({ kind: 'track', file: t.file, dur: t.dur, track: t });
      out.push({ kind: 'jingle', file: st.jingle.file, dur: st.jingle.dur });
    });
    return out;
  }

  /** Where the station's virtual clock is right now: item index + offset into it. */
  private clockPos(st: Station): { idx: number; offset: number } {
    const items = this.schedule(st);
    const total = items.reduce((a, i) => a + i.dur, 0);
    let t = (Date.now() / 1000 + (this.offsets[st.id] ?? 0)) % total;
    for (let i = 0; i < items.length; i++) {
      if (t < items[i].dur) return { idx: i, offset: Math.max(0, Math.min(t, items[i].dur - 3)) };
      t -= items[i].dur;
    }
    return { idx: 0, offset: 0 };
  }

  private startStation() {
    const el = this.el;
    if (!el) return;
    const st = this.stationInfo();
    if (!st || st.id === 'off' || !('tracks' in st)) {
      el.pause();
      this.item = null;
      this.changed();
      return;
    }
    const { idx, offset } = this.clockPos(st);
    this.playItem(st, idx, offset);
    this.queueIdent(st);
  }

  private playItem(st: Station, idx: number, offset: number) {
    const el = this.el!;
    const items = this.schedule(st);
    this.itemIdx = idx % items.length;
    this.item = items[this.itemIdx];
    const url = '/' + this.item.file.replace(/^\//, '');
    const fresh = !el.src.endsWith(url);
    if (fresh) el.src = url;
    const seek = () => {
      try {
        if (Math.abs(el.currentTime - offset) > 0.5) el.currentTime = offset;
      } catch {
        /* not seekable yet */
      }
    };
    // a new source resets to 0 once its metadata arrives: seek then, not before
    if (!fresh && el.readyState >= 1) seek();
    else if (offset > 0) el.addEventListener('loadedmetadata', seek, { once: true });
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => undefined);
    el.play().catch(() => {
      /* autoplay refused until the next gesture: the tick retries */
    });
    this.changed();
  }

  private advance() {
    if (!this.inCar && this.fade <= 0.01) return;
    const st = this.stationInfo();
    if (!st || !('tracks' in st)) return;
    this.playItem(st, this.itemIdx + 1, 0);
  }

  /** Short burst of tuning static between stations. */
  private static() {
    if (!this.ctx || !this.inCar || this.muted) return;
    try {
      const ctx = this.ctx;
      const n = Math.floor(ctx.sampleRate * 0.22);
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) * 0.12;
      const s = ctx.createBufferSource();
      s.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = this.volume;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2200;
      s.connect(bp).connect(g).connect(ctx.destination);
      s.start();
    } catch {
      /* ignore */
    }
  }

  /** The DJ's station ident (Mandarin, through the game's TTS), once the player settles on a station. */
  private queueIdent(st: Station) {
    window.clearTimeout(this.identTimer);
    this.identTimer = window.setTimeout(() => {
      if (!this.inCar || this.station !== st.id || this.muted || this.volume < 0.05) return;
      const now = Date.now();
      if (now - (this.identAt[st.id] ?? 0) < ANTI_SPAM) return;
      if (ambientAudio.voiceActive()) return; // never talk over the teacher or a passenger
      this.identAt[st.id] = now;
      this.ident = { ...st.ident, at: performance.now() };
      this.changed();
      void playMandarinPronunciation(st.ident.hz).catch(() => undefined);
    }, 1600);
  }

  // ---------------------------------------------------------------- per-tick mix

  private target() {
    if (this.muted || this.station === 'off') return 0;
    return this.fade * this.volume * (ambientAudio.voiceActive() ? 0.22 : 1);
  }

  private applyGain(tc = 0.25) {
    const v = this.target();
    if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(v, this.ctx.currentTime, tc);
    else if (this.el) this.el.volume = Math.min(1, v);
  }

  private tick = () => {
    const now = performance.now();
    const dt = Math.min(0.5, (now - this.lastTick) / 1000);
    this.lastTick = now;
    const zb = (window as unknown as { __zb?: Zb }).__zb;
    const av = zb?.activeVehicle;
    const vs = av?.vehicleState;
    const inCar = Boolean(vs);
    const p = zb?.playerPos;

    if (inCar !== this.inCar) {
      this.inCar = inCar;
      if (inCar) this.enterCar();
      else this.exitCar();
      this.changed();
    }
    if (inCar && vs?.group?.position) this.car = { x: vs.group.position.x, z: vs.group.position.z };

    // stopped / moving (lyrics only ever show at a standstill)
    const wasStopped = this.isStopped();
    if (inCar && Math.abs(vs?.speed ?? 0) < STOP_SPEED) this.stoppedFor += dt;
    else this.stoppedFor = 0;
    if (wasStopped !== this.isStopped()) this.changed();

    if (!this.el) return;
    // fade: 1 in the car; outside, muffled and falling off with distance, then off
    let fadeTarget = 0;
    if (inCar) fadeTarget = 1;
    else if (this.car && p && this.outsideSince) {
      const d = Math.hypot(p.x - this.car.x, p.z - this.car.z);
      const away = (now - this.outsideSince) / 1000;
      const near = Math.max(0, Math.min(1, (OUTSIDE_RANGE - d) / (OUTSIDE_RANGE - 2)));
      fadeTarget = away > OUTSIDE_MAX ? 0 : 0.6 * near * near;
    }
    const k = 1 - Math.exp(-dt / (fadeTarget > this.fade ? 0.6 : 0.35));
    this.fade += (fadeTarget - this.fade) * k;
    if (this.muffle && this.ctx) {
      const doorShut = !inCar && this.outsideSince && now - this.outsideSince > 700;
      this.muffle.frequency.setTargetAtTime(doorShut ? 520 : 18000, this.ctx.currentTime, doorShut ? 0.12 : 0.05);
    }
    this.applyGain();

    // out of earshot: stop for real (it does not start again until you sit in a car)
    if (!inCar && fadeTarget === 0 && this.fade < 0.01 && !this.el.paused) {
      this.el.pause();
      this.car = null;
      this.outsideSince = 0;
      this.changed();
    }
    // in a car, on a station, but paused (autoplay refused, stalled): retry
    if (inCar && this.station !== 'off' && this.item && this.el.paused && this.manifest) {
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => undefined);
      this.el.play().catch(() => undefined);
    }
  };

  private enterCar() {
    this.outsideSince = 0;
    this.bannerAt = performance.now();
    this.everEntered = true;
    this.load().then(() => {
      if (!this.inCar) return;
      this.ensureAudio();
      // already playing (back in the car before it stopped): carry on, else tune in
      if (this.el && !this.el.paused && this.item && this.station !== 'off') return;
      this.startStation();
    });
  }

  private exitCar() {
    this.outsideSince = performance.now();
    window.clearTimeout(this.identTimer);
  }

  // ---------------------------------------------------------------- input

  private typing(e: Event) {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  private onKey = (e: KeyboardEvent) => {
    if (!this.inCar || e.repeat || e.metaKey || e.ctrlKey || e.altKey || this.typing(e)) return;
    if (e.code === 'Period') this.next(1);
    else if (e.code === 'Comma') this.next(-1);
    else if (e.code === 'KeyI' && this.station === 'karaoke') this.setLyrics(!this.lyricsOn);
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.inCar || this.typing(e)) return;
    // only the game view: phone, menus and panels scroll normally
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [role="dialog"], .overflow-y-auto, .overflow-auto, .overflow-y-scroll')) return;
    const now = performance.now();
    if (now - this.wheelAt > 400) this.wheelAcc = 0;
    this.wheelAcc += e.deltaY;
    if (Math.abs(this.wheelAcc) >= 80 && now - this.wheelAt > 250) {
      this.next(this.wheelAcc > 0 ? 1 : -1);
      this.wheelAcc = 0;
      this.wheelAt = now;
    }
  };

  get entered() {
    return this.everEntered;
  }
}

export const radio = new Radio();
(window as unknown as { __radio?: Radio }).__radio = radio;
