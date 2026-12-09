// Live Singapore weather for Chinatown: a small cached proxy over NEA's real-time feeds on
// data.gov.sg (https://data.gov.sg, Singapore Open Data Licence v1.0).
//
//   GET /api/weather/live   ->  LiveWeatherResponse (see below)
//
// Why a proxy: the client never talks to data.gov.sg, so there is no key in the browser, one
// upstream fetch serves every player, and the unkeyed rate limit (a handful of calls per ten
// seconds per IP) is never hit. Each feed is refreshed lazily, at most once per its TTL, one
// feed at a time with a pause between calls. On any upstream failure the last good state is
// served with `stale: true`; with no good state yet, a climate fallback (`source: 'fallback'`)
// is served so the game never waits on the network.
//
// An optional DATA_GOV_SG_API_KEY env var (server only) is sent as x-api-key for higher limits.

import type { Express, Request, Response } from 'express';

const BASE = 'https://api-open.data.gov.sg/v2/real-time/api';
const UA = 'zouba-build/1.0';
// Chinatown (Maxwell MRT). Stations are weighted by distance from here.
const LAT = 1.2805;
const LNG = 103.8445;
const KM_PER_DEG = 111.2;
const RAIN_RADIUS_KM = 5; // gauges further out than this are ignored for "is it raining here"

type FeedName = 'rainfall' | 'air-temperature' | 'relative-humidity' | 'wind-speed' | 'wind-direction' | 'two-hr-forecast' | 'uv';
// Order matters: a refresh stops at the first upstream error, so the feeds the game needs most
// (is it raining at Chinatown, what does the nowcast say) go first.
const TTL_MS: Record<FeedName, number> = {
  rainfall: 5 * 60e3, // NEA updates rain gauges every 5 minutes
  'two-hr-forecast': 15 * 60e3, // issued every 30 minutes
  'air-temperature': 10 * 60e3,
  'relative-humidity': 10 * 60e3,
  'wind-speed': 10 * 60e3,
  'wind-direction': 10 * 60e3,
  uv: 30 * 60e3, // hourly
};
const FEEDS = Object.keys(TTL_MS) as FeedName[];
const GAP_MS = 2500; // pause between upstream calls in one refresh
const BACKOFF_MS = 2 * 60e3; // after a 429 or network error
const FETCH_TIMEOUT_MS = 8000;

export type WeatherCondition = 'clear' | 'partly-cloudy' | 'cloudy' | 'haze' | 'fog' | 'windy' | 'showers' | 'rain' | 'thunder';
export type RainIntensity = 'none' | 'light' | 'moderate' | 'heavy' | 'violent';

export interface LiveWeatherResponse {
  /** 'nea' = live data; 'fallback' = no live data could be fetched yet (typical climate values). */
  source: 'nea' | 'fallback';
  /** True when the newest rain or nowcast fetch failed and older data is being served. */
  stale: boolean;
  /** When this server last refreshed anything (ISO). */
  fetchedAt: string | null;
  /** Upstream observation time of the rain reading (ISO, SGT offset), the most time-critical field. */
  observedAt: string | null;
  location: { name: string; lat: number; lng: number };
  /** The one-line summary the renderer should key on. */
  condition: WeatherCondition;
  raining: boolean;
  /** 0..1, a smooth "how wet" value for particle density / wet-road blend. */
  rainAmount: number;
  rain: {
    intensity: RainIntensity;
    /** Distance-weighted rain over the last 5 minutes at Chinatown, mm. */
    mmLast5min: number;
    /** The same as an hourly rate (mm/h), the unit rain intensity is classed in. */
    mmPerHour: number;
    stations: { id: string; name: string; km: number; mm: number }[];
  };
  temperatureC: number | null;
  humidityPct: number | null;
  windKnots: number | null;
  /** Direction the wind blows FROM, degrees clockwise from north. */
  windFromDeg: number | null;
  uvIndex: number | null;
  /** NEA 2-hour nowcast for the "City" area (which covers Chinatown). */
  forecast2h: { area: string; text: string; condition: WeatherCondition; validFrom: string; validTo: string } | null;
  attribution: string;
}

interface StationReading { id: string; name: string; lat: number; lng: number; value: number }
interface FeedState {
  data: unknown;
  at: number; // ms when fetched OK
  failedAt: number; // ms of last failure
}

const feeds = new Map<FeedName, FeedState>();
let refreshing: Promise<void> | null = null;
let lastRefreshAt = 0;
let lastErrorAt = 0;

async function fetchFeed(name: FeedName): Promise<unknown> {
  const headers: Record<string, string> = { 'User-Agent': UA, Accept: 'application/json' };
  const key = process.env.DATA_GOV_SG_API_KEY;
  if (key) headers['x-api-key'] = key;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  try {
    const r = await fetch(`${BASE}/${name}`, { headers, signal: ctl.signal });
    if (!r.ok) throw new Error(`${name} HTTP ${r.status}`);
    const j = (await r.json()) as { code?: number; data?: unknown; errorMsg?: string };
    if (j.code !== 0 || !j.data) throw new Error(`${name} code ${j.code} ${j.errorMsg ?? ''}`);
    return j.data;
  } finally {
    clearTimeout(t);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Refresh whichever feeds are past their TTL, one at a time. Never throws. */
async function refresh(): Promise<void> {
  const now = Date.now();
  if (now - lastErrorAt < BACKOFF_MS) return;
  const due = FEEDS.filter((f) => {
    const s = feeds.get(f);
    return !s || now - s.at > TTL_MS[f];
  });
  let first = true;
  for (const f of due) {
    if (!first) await sleep(GAP_MS);
    first = false;
    try {
      const data = await fetchFeed(f);
      feeds.set(f, { data, at: Date.now(), failedAt: 0 });
    } catch (e) {
      const prev = feeds.get(f);
      feeds.set(f, { data: prev?.data ?? null, at: prev?.at ?? 0, failedAt: Date.now() });
      lastErrorAt = Date.now();
      console.warn('[weather]', (e as Error).message);
      break; // stop hammering; the rest wait for the next request after the backoff
    }
  }
  lastRefreshAt = Date.now();
}

function ensureFresh(): Promise<void> {
  if (!refreshing) refreshing = refresh().finally(() => { refreshing = null; });
  return refreshing;
}

// ---------- parsing ----------

interface StationFeed {
  stations?: { id: string; name: string; location: { latitude: number; longitude: number } }[];
  readings?: { timestamp: string; data: { stationId: string; value: number }[] }[];
}

function stationReadings(name: FeedName): { list: StationReading[]; timestamp: string | null } {
  const d = feeds.get(name)?.data as StationFeed | null | undefined;
  if (!d?.stations || !d.readings?.length) return { list: [], timestamp: null };
  const r = d.readings[0];
  const byId = new Map(d.stations.map((s) => [s.id, s]));
  const list: StationReading[] = [];
  for (const v of r.data) {
    const s = byId.get(v.stationId);
    if (!s || typeof v.value !== 'number' || !Number.isFinite(v.value)) continue;
    list.push({ id: s.id, name: s.name, lat: s.location.latitude, lng: s.location.longitude, value: v.value });
  }
  return { list, timestamp: r.timestamp ?? null };
}

const kmFrom = (lat: number, lng: number) => Math.hypot(lat - LAT, (lng - LNG) * Math.cos(LAT * Math.PI / 180)) * KM_PER_DEG;

/** Inverse-distance-squared mean of the nearest `k` stations within `maxKm`. */
function idw(list: StationReading[], k: number, maxKm: number): { value: number | null; used: (StationReading & { km: number })[] } {
  const near = list.map((s) => ({ ...s, km: kmFrom(s.lat, s.lng) })).filter((s) => s.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, k);
  if (!near.length) return { value: null, used: [] };
  let wsum = 0;
  let vsum = 0;
  for (const s of near) {
    const w = 1 / Math.max(0.5, s.km) ** 2;
    wsum += w;
    vsum += w * s.value;
  }
  return { value: vsum / wsum, used: near };
}

/** Circular mean for wind direction. */
function idwAngle(list: StationReading[], k: number, maxKm: number): number | null {
  const near = list.map((s) => ({ ...s, km: kmFrom(s.lat, s.lng) })).filter((s) => s.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, k);
  if (!near.length) return null;
  let x = 0;
  let y = 0;
  for (const s of near) {
    const w = 1 / Math.max(0.5, s.km) ** 2;
    x += w * Math.cos(s.value * Math.PI / 180);
    y += w * Math.sin(s.value * Math.PI / 180);
  }
  return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
}

/**
 * NEA 2-hour forecast wording -> condition. NEA's words: Fair (Day/Night), Fair and Warm, Partly
 * Cloudy (Day/Night), Cloudy, Hazy, Slightly Hazy, Windy, Mist, Fog, Light Rain, Moderate Rain,
 * Heavy Rain, Passing Showers, Light Showers, Showers, Heavy Showers, Thundery Showers, Heavy
 * Thundery Showers, Heavy Thundery Showers with Gusty Winds.
 */
export function forecastCondition(text: string): WeatherCondition {
  const t = text.toLowerCase();
  if (t.includes('thunder')) return 'thunder';
  if (t.includes('moderate rain') || t.includes('heavy rain') || t.includes('heavy showers')) return 'rain';
  if (t.includes('shower') || t.includes('drizzle') || t.includes('rain')) return 'showers';
  if (t.includes('haz')) return 'haze';
  if (t.includes('mist') || t.includes('fog')) return 'fog';
  if (t.includes('wind')) return 'windy';
  if (t.includes('partly cloudy')) return 'partly-cloudy';
  if (t.includes('cloudy') || t.includes('overcast')) return 'cloudy';
  if (t.includes('fair') || t.includes('sunny') || t.includes('clear')) return 'clear';
  return 'cloudy';
}

/** WMO / MSS-style rain-rate classes, mm/h. */
function rainClass(mmPerHour: number): RainIntensity {
  if (mmPerHour < 0.1) return 'none';
  if (mmPerHour < 2.5) return 'light';
  if (mmPerHour < 10) return 'moderate';
  if (mmPerHour < 50) return 'heavy';
  return 'violent';
}

interface ForecastFeed {
  items?: { valid_period?: { start: string; end: string }; forecasts?: { area: string; forecast: string }[] }[];
}
interface UvFeed { records?: { index?: { hour: string; value: number }[] }[] }

const ATTRIBUTION = 'Contains information from NEA real-time weather readings and 2-hour weather forecast accessed from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 https://data.gov.sg/open-data-licence';

/** December-ish typical afternoon in Chinatown, used only before any live data has arrived. */
function fallback(): LiveWeatherResponse {
  return {
    source: 'fallback', stale: true, fetchedAt: null, observedAt: null,
    location: { name: 'Chinatown, Singapore', lat: LAT, lng: LNG },
    condition: 'partly-cloudy', raining: false, rainAmount: 0,
    rain: { intensity: 'none', mmLast5min: 0, mmPerHour: 0, stations: [] },
    temperatureC: 28, humidityPct: 80, windKnots: 5, windFromDeg: 20, uvIndex: null,
    forecast2h: null, attribution: ATTRIBUTION,
  };
}

export function buildState(): LiveWeatherResponse {
  if (!FEEDS.some((f) => feeds.get(f)?.data)) return fallback();
  const rain = stationReadings('rainfall');
  const rIdw = idw(rain.list, 4, RAIN_RADIUS_KM);
  const mm5 = rIdw.value ?? 0;
  // Any gauge within ~2.5 km reading rain counts, even if the weighted mean is tiny (rain is patchy).
  const nearWet = rIdw.used.some((s) => s.km < 2.5 && s.value > 0);
  const mmh = mm5 * 12;
  const intensity = rainClass(mmh);

  const temp = idw(stationReadings('air-temperature').list, 3, 15).value;
  const rh = idw(stationReadings('relative-humidity').list, 3, 15).value;
  const wind = idw(stationReadings('wind-speed').list, 3, 15).value;
  const windDir = idwAngle(stationReadings('wind-direction').list, 3, 15);

  let forecast2h: LiveWeatherResponse['forecast2h'] = null;
  const fc = feeds.get('two-hr-forecast')?.data as ForecastFeed | undefined;
  const item = fc?.items?.[0];
  const f = item?.forecasts?.find((x) => x.area === 'City') ?? item?.forecasts?.find((x) => x.area === 'Bukit Merah');
  if (item && f) {
    forecast2h = { area: f.area, text: f.forecast, condition: forecastCondition(f.forecast), validFrom: item.valid_period?.start ?? '', validTo: item.valid_period?.end ?? '' };
  }

  const uvd = feeds.get('uv')?.data as UvFeed | undefined;
  const uvIdx = uvd?.records?.[0]?.index;
  const uvIndex = uvIdx?.length ? [...uvIdx].sort((a, b) => b.hour.localeCompare(a.hour))[0].value : null;

  const raining = intensity !== 'none' || nearWet;
  let condition: WeatherCondition;
  if (raining) {
    condition = forecast2h?.condition === 'thunder' ? 'thunder' : intensity === 'heavy' || intensity === 'violent' || intensity === 'moderate' ? 'rain' : 'showers';
  } else if (forecast2h && !['rain', 'showers', 'thunder'].includes(forecast2h.condition)) {
    condition = forecast2h.condition;
  } else {
    // The nowcast says rain but no gauge near Chinatown has any: show the sky, not the rain.
    condition = 'cloudy';
  }
  // 0..1: 0.5 mm/h -> ~0.15, 5 mm/h -> ~0.55, 25+ mm/h -> ~1
  const rainAmount = raining ? Math.min(1, Math.max(0.12, Math.log10(1 + Math.max(mmh, 0.3)) / Math.log10(26))) : 0;

  const fetchedAt = Math.max(0, ...FEEDS.map((x) => feeds.get(x)?.at ?? 0));
  const stale = (['rainfall', 'two-hr-forecast'] as FeedName[]).some((x) => (feeds.get(x)?.failedAt ?? 0) > (feeds.get(x)?.at ?? 0));
  const r1 = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10);
  return {
    source: 'nea', stale,
    fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
    observedAt: rain.timestamp,
    location: { name: 'Chinatown, Singapore', lat: LAT, lng: LNG },
    condition, raining, rainAmount: Math.round(rainAmount * 100) / 100,
    rain: {
      intensity, mmLast5min: Math.round(mm5 * 100) / 100, mmPerHour: Math.round(mmh * 10) / 10,
      stations: rIdw.used.map((s) => ({ id: s.id, name: s.name, km: Math.round(s.km * 100) / 100, mm: s.value })),
    },
    temperatureC: r1(temp), humidityPct: r1(rh), windKnots: r1(wind), windFromDeg: windDir == null ? null : Math.round(windDir),
    uvIndex, forecast2h, attribution: ATTRIBUTION,
  };
}

export function registerWeatherRoutes(app: Express): void {
  app.get('/api/weather/live', async (_req: Request, res: Response) => {
    try {
      // Wait for a refresh only when there is nothing to serve yet; otherwise refresh in the
      // background and answer at once with what we have.
      const haveAny = FEEDS.some((f) => feeds.get(f)?.data);
      const p = ensureFresh();
      if (!haveAny) await Promise.race([p, sleep(6000)]);
      res.set('Cache-Control', 'public, max-age=60');
      res.json(buildState());
    } catch (e) {
      console.warn('[weather] route', (e as Error).message);
      res.json(fallback());
    }
  });
}

/** For tests / status pages. */
export function weatherDebug() {
  return { lastRefreshAt, lastErrorAt, feeds: FEEDS.map((f) => ({ f, at: feeds.get(f)?.at ?? 0, failedAt: feeds.get(f)?.failedAt ?? 0 })) };
}
