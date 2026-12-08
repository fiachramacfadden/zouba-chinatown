// Live Singapore weather, client side. Reads the server's cached NEA proxy (/api/weather/live,
// server/weather.ts); never talks to data.gov.sg directly and holds no key.
//
// This module only exposes STATE. Rendering (rain particles, wet roads, sky, puddles) belongs to
// the renderer, which can either poll `getLiveWeather()` each frame (cheap, synchronous) or
// `subscribeLiveWeather(cb)`. React UI can use `useLiveWeather()` from ./useLiveWeather.
//
// Overrides for testing and for players who want a fixed sky (no network needed):
//   ?weather=live|clear|partly-cloudy|cloudy|showers|rain|thunder|haze|fog
//   setWeatherOverride('rain') / setWeatherOverride(null)
// The default is 'live' only when liveWeatherEnabled() is true; the game decides whether to
// turn live mode on (e.g. a settings toggle) with setLiveWeatherEnabled().

export type WeatherCondition = 'clear' | 'partly-cloudy' | 'cloudy' | 'haze' | 'fog' | 'windy' | 'showers' | 'rain' | 'thunder';
export type RainIntensity = 'none' | 'light' | 'moderate' | 'heavy' | 'violent';

/** Same shape as the server's LiveWeatherResponse, plus `override` when forced locally. */
export interface LiveWeather {
  source: 'nea' | 'fallback' | 'override';
  stale: boolean;
  fetchedAt: string | null;
  observedAt: string | null;
  location: { name: string; lat: number; lng: number };
  condition: WeatherCondition;
  raining: boolean;
  /** 0..1 smooth wetness for particle density and road wetness. */
  rainAmount: number;
  rain: { intensity: RainIntensity; mmLast5min: number; mmPerHour: number; stations: { id: string; name: string; km: number; mm: number }[] };
  temperatureC: number | null;
  humidityPct: number | null;
  windKnots: number | null;
  windFromDeg: number | null;
  uvIndex: number | null;
  forecast2h: { area: string; text: string; condition: WeatherCondition; validFrom: string; validTo: string } | null;
  attribution: string;
}

const ENDPOINT = '/api/weather/live';
const POLL_MS = 5 * 60e3; // matches NEA's 5-minute rain gauge cadence and the server TTL
const RETRY_MS = 60e3;

const CONDITIONS: WeatherCondition[] = ['clear', 'partly-cloudy', 'cloudy', 'haze', 'fog', 'windy', 'showers', 'rain', 'thunder'];
const PRESET_RAIN: Record<WeatherCondition, { amount: number; intensity: RainIntensity; mmh: number }> = {
  clear: { amount: 0, intensity: 'none', mmh: 0 },
  'partly-cloudy': { amount: 0, intensity: 'none', mmh: 0 },
  cloudy: { amount: 0, intensity: 'none', mmh: 0 },
  haze: { amount: 0, intensity: 'none', mmh: 0 },
  fog: { amount: 0, intensity: 'none', mmh: 0 },
  windy: { amount: 0, intensity: 'none', mmh: 0 },
  showers: { amount: 0.35, intensity: 'light', mmh: 2 },
  rain: { amount: 0.7, intensity: 'heavy', mmh: 15 },
  thunder: { amount: 1, intensity: 'heavy', mmh: 40 },
};

function preset(c: WeatherCondition): LiveWeather {
  const r = PRESET_RAIN[c];
  return {
    source: 'override', stale: false, fetchedAt: null, observedAt: null,
    location: { name: 'Chinatown, Singapore', lat: 1.2805, lng: 103.8445 },
    condition: c, raining: r.amount > 0, rainAmount: r.amount,
    rain: { intensity: r.intensity, mmLast5min: r.mmh / 12, mmPerHour: r.mmh, stations: [] },
    temperatureC: r.amount > 0 ? 25.5 : 30, humidityPct: r.amount > 0 ? 94 : 75, windKnots: c === 'thunder' ? 14 : 5, windFromDeg: 20,
    uvIndex: null, forecast2h: null, attribution: '',
  };
}

/** Typical Chinatown weather, used until (or unless) live data arrives. */
const DEFAULT: LiveWeather = { ...preset('partly-cloudy'), source: 'fallback', stale: true, temperatureC: 28, humidityPct: 80 };

let current: LiveWeather = DEFAULT;
let live: LiveWeather | null = null;
let override: WeatherCondition | null = null;
let enabled = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<(w: LiveWeather) => void>();

(function readUrlOverride() {
  if (typeof location === 'undefined') return;
  const q = new URLSearchParams(location.search).get('weather');
  if (!q) return;
  if (q === 'live') enabled = true;
  else if ((CONDITIONS as string[]).includes(q)) override = q as WeatherCondition;
})();

function recompute() {
  const next = override ? preset(override) : enabled && live ? live : DEFAULT;
  if (next === current) return;
  current = next;
  for (const l of listeners) {
    try { l(current); } catch (e) { console.warn('[weather] listener', e); }
  }
}

async function fetchOnce(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const r = await fetch(ENDPOINT, { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = (await r.json()) as LiveWeather;
      if (j && typeof j.condition === 'string') {
        live = j;
        recompute();
      }
      schedule(j?.source === 'nea' ? POLL_MS : RETRY_MS);
    } catch {
      schedule(RETRY_MS); // keep the last good state; never throw into the game loop
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function schedule(ms: number) {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!enabled || override) return;
  timer = setTimeout(() => {
    if (typeof document !== 'undefined' && document.hidden) { schedule(RETRY_MS); return; }
    void fetchOnce();
  }, ms);
}

/** Current state, synchronous; safe to call every frame. */
export function getLiveWeather(): LiveWeather {
  return current;
}

/** Called with the new state whenever it changes (and once immediately). Returns unsubscribe. */
export function subscribeLiveWeather(cb: (w: LiveWeather) => void): () => void {
  listeners.add(cb);
  cb(current);
  if (enabled && !override && !live && !inflight) void fetchOnce();
  return () => { listeners.delete(cb); };
}

/** Turn live Singapore weather on/off. Off = the default fair-weather state (or the override). */
export function setLiveWeatherEnabled(on: boolean): void {
  enabled = on;
  if (on && !override) void fetchOnce();
  else if (timer) { clearTimeout(timer); timer = null; }
  recompute();
}

export function liveWeatherEnabled(): boolean {
  return enabled;
}

/** Force a condition (debug, photo mode, missions). null returns to live/default. */
export function setWeatherOverride(c: WeatherCondition | null): void {
  override = c;
  if (!c && enabled) void fetchOnce();
  recompute();
}

export function weatherOverride(): WeatherCondition | null {
  return override;
}
