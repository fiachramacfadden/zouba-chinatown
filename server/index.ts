import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { gradeTranscript, parsePinyin, toMarked } from './pinyinTones.js';
import { registerWeatherRoutes } from './weather.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json({ limit: '12mb' }));
// Live Singapore weather (cached NEA proxy, server/weather.ts)
registerWeatherRoutes(app);

const PORT = Number(process.env.PORT) || 8080;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY || '';
// The Maps key is referrer-restricted (it is also sent to the browser for the 3D Tiles), so the server's own
// Static Maps and Street View requests carry this site's origin as their Referer.
function mapsHeaders(req: express.Request) {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0].trim();
  return { Referer: `${proto}://${req.get('host')}/` };
}
// Places is used only by the local map-build scripts; the key is not set on the public deploy.
const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY || '';

// Text, NPC chat and pronunciation scoring: one-line replies need no large model. Fixed here (no env
// override) so a deploy can never drift back to a costlier default. Thinking is off on every call.
const GEMINI_TEXT_MODELS = ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-2.5-flash'];
const NO_THINKING = { thinkingBudget: 0 };

const GEMINI_LIVE_MODELS = [
  process.env.GEMINI_LIVE_MODEL || 'gemini-4-live',
  'gemini-3.8-live',
  'gemini-2.5-flash-native-audio-latest',
];

const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-flash-preview-tts',
];

const GEMINI_IMAGE_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-2.5-flash-image',
];

// In-memory TTS cache: a line voiced once is served again without a Gemini call. Least recently used
// entries are dropped past TTS_CACHE_MAX, so memory stays bounded.
const TTS_CACHE_MAX = 500;
const ttsCache = new Map<string, { audioBase64: string; mimeType: string; model: string }>();
function ttsCacheGet(key: string) {
  const v = ttsCache.get(key);
  if (v) {
    ttsCache.delete(key);
    ttsCache.set(key, v);
  }
  return v;
}
function ttsCachePut(key: string, v: { audioBase64: string; mimeType: string; model: string }) {
  ttsCache.delete(key);
  ttsCache.set(key, v);
  while (ttsCache.size > TTS_CACHE_MAX) ttsCache.delete(ttsCache.keys().next().value as string);
}

// Limits on the paid Gemini routes: per client address in a 10-minute window, and per route per day for
// the whole server. Normal play stays well under them. Over a limit the route answers 429 with
// { unavailable: true }, and the client degrades as it does when Gemini is down.
const LIMIT_WINDOW_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ROUTE_LIMITS: Record<string, { perIp: number; perDay: number }> = {
  // lines are now said by themselves (teacher, taught words, replies): ~5 new clips a minute at most in
  // play, and lines already voiced come from the cache without counting
  tts: { perIp: 240, perDay: 8000 },
  chat: { perIp: 40, perDay: 2000 },
  score: { perIp: 40, perDay: 2000 },
  live: { perIp: 6, perDay: 300 },
  image: { perIp: 5, perDay: 150 },
};
const ipHits = new Map<string, { n: number; t: number }>();
const dayHits = new Map<string, { n: number; t: number }>();
function clientIp(req: express.Request) {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
}
/** Counts one call to `route`; true (and the 429 sent) when the caller or the server is over its limit. */
function overLimit(req: express.Request, res: express.Response, route: keyof typeof ROUTE_LIMITS) {
  const lim = ROUTE_LIMITS[route];
  const now = Date.now();
  const key = `${route}:${clientIp(req)}`;
  const h = ipHits.get(key);
  const ip = h && now - h.t < LIMIT_WINDOW_MS ? h : { n: 0, t: now };
  const d0 = dayHits.get(route);
  const day = d0 && now - d0.t < DAY_MS ? d0 : { n: 0, t: now };
  if (ip.n >= lim.perIp || day.n >= lim.perDay) {
    const retryInSec = Math.ceil(((ip.n >= lim.perIp ? ip.t + LIMIT_WINDOW_MS : day.t + DAY_MS) - now) / 1000);
    res.status(429).json({ unavailable: true, limited: true, retryInSec });
    return true;
  }
  ip.n++;
  day.n++;
  ipHits.set(key, ip);
  dayHits.set(route, day);
  if (ipHits.size > 20000) ipHits.clear();
  return false;
}

function getAI(apiVersion?: string) {
  if (!GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: GEMINI_API_KEY,
    ...(apiVersion ? { httpOptions: { apiVersion } } : {}),
  });
}

/**
 * Circuit breaker for Gemini. When the key is out of credit (402), rate-limited (429) or rejected
 * (400 API_KEY_INVALID, 401, 403), every Gemini route answers { unavailable: true } at once for
 * five minutes instead of hammering the API, and the client hides or softens AI features.
 */
const AI_COOLDOWN_MS = 5 * 60 * 1000;
const aiBreaker = { downUntil: 0, reason: '', lastProbe: 0 };
function aiDown() {
  return !GEMINI_API_KEY || Date.now() < aiBreaker.downUntil;
}
/** True for errors that mean "the AI is not available to us right now" (billing, quota, key). */
function isAiAccessError(err: unknown) {
  const e = err as { status?: number; code?: number; message?: string } | null;
  const status = Number(e?.status ?? e?.code ?? 0);
  const msg = String(e?.message ?? err ?? '');
  return (
    [401, 402, 403, 429].includes(status) ||
    /RESOURCE_EXHAUSTED|API_KEY_INVALID|API key not valid|PERMISSION_DENIED|billing|prepayment|credit|quota|"code":\s*(401|402|403|429)/i.test(msg)
  );
}
/** Trip the breaker if `err` is an access error; returns true when it did. */
function tripOn(err: unknown) {
  if (!isAiAccessError(err)) return false;
  // A per-model rate limit is not an outage: the caller moves on to its next model.
  const e = err as { status?: number; code?: number; message?: string } | null;
  const msg = String(e?.message ?? err ?? '');
  if (Number(e?.status ?? e?.code ?? 0) === 429 && !/billing|prepay|credit|API key/i.test(msg)) return false;
  aiBreaker.downUntil = Date.now() + AI_COOLDOWN_MS;
  aiBreaker.reason = String((err as { message?: string })?.message ?? err).slice(0, 160);
  console.warn(`[ai] unavailable for ${AI_COOLDOWN_MS / 60000} min: ${aiBreaker.reason}`);
  return true;
}
function unavailable(res: express.Response, extra: Record<string, unknown> = {}) {
  res.json({ unavailable: true, retryInSec: Math.max(0, Math.round((aiBreaker.downUntil - Date.now()) / 1000)), ...extra });
}
/** One tiny call (at most every 5 minutes, only when status is asked) to learn whether the key works. */
async function probeAi() {
  if (!GEMINI_API_KEY || Date.now() < aiBreaker.downUntil || Date.now() - aiBreaker.lastProbe < AI_COOLDOWN_MS) return;
  aiBreaker.lastProbe = Date.now();
  const ai = getAI();
  if (!ai) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    await ai.models.generateContent({ model: GEMINI_TEXT_MODELS[0], contents: 'ok', config: { maxOutputTokens: 1, thinkingConfig: NO_THINKING, abortSignal: ctrl.signal } });
  } catch (err) {
    tripOn(err);
  } finally {
    clearTimeout(timer);
  }
}

/** Health and active model info (never exposes GEMINI_API_KEY). */
app.get('/api/status', async (_req, res) => {
  await probeAi();
  res.json({
    ok: true,
    hasApiKey: Boolean(GEMINI_API_KEY),
    aiAvailable: !aiDown(),
    aiRetryInSec: aiDown() && GEMINI_API_KEY ? Math.round((aiBreaker.downUntil - Date.now()) / 1000) : undefined,
    hasMapsKey: Boolean(GOOGLE_MAPS_API_KEY),
    app: 'ZǒuBa (走吧) — Chinatown, Singapore',
    textModels: GEMINI_TEXT_MODELS,
    liveModels: GEMINI_LIVE_MODELS,
    ttsModels: GEMINI_TTS_MODELS,
  });
});

/**
 * Client-side Maps key for the 3D Tiles (API-restricted to the Maps and Tiles APIs; set as an environment variable, never committed).
 */
app.get('/api/maps-config', (_req, res) => {
  res.json({
    mapsApiKey: GOOGLE_MAPS_API_KEY,
    origin: { lat: 1.28098, lng: 103.84452 }, // South Bridge Rd / Kadayanallur St: flat pavement between Maxwell and the temple
  });
});

/**
 * Dark-styled Google Static Map of Chinatown, Singapore, used for the minimap.
 */
app.get('/api/minimap', async (req, res) => {
  if (!GOOGLE_MAPS_API_KEY) {
    res.status(400).send('Maps API key not configured');
    return;
  }
  const lat = Number(req.query.lat) || 1.2812;
  const lng = Number(req.query.lng) || 103.8446;
  const zoom = Number(req.query.zoom) || 17;
  const styles = [
    'feature:all|element:geometry|color:0x1b1f24',
    'feature:road|element:geometry|color:0x525864',
    'feature:road.arterial|element:geometry|color:0x6b7280',
    'feature:poi.park|element:geometry|color:0x223820',
    'feature:water|element:geometry|color:0x0f172a',
    'feature:all|element:labels.text.fill|color:0xcbd5e1',
    'feature:all|element:labels.text.stroke|color:0x09090b',
    'feature:poi.business|visibility:off',
  ]
    .map((s) => `style=${encodeURIComponent(s)}`)
    .join('&');

  const url = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=${zoom}&size=440x300&scale=2&maptype=roadmap&${styles}&key=${GOOGLE_MAPS_API_KEY}`;
  try {
    const resp = await fetch(url, { headers: mapsHeaders(req) });
    const buf = Buffer.from(await resp.arrayBuffer());
    res.setHeader('Content-Type', resp.headers.get('content-type') || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch {
    res.status(502).send('Minimap fetch error');
  }
});

/**
 * Google Street View panorama snapshot for a Chinatown GPS location.
 */
/** Street View panorama metadata (pano id, location, date, copyright) for the map-build scripts; no key echoed. */
app.get('/api/streetview/meta', async (req, res) => {
  if (!GOOGLE_MAPS_API_KEY) {
    res.status(400).json({ error: 'Maps API key not configured' });
    return;
  }
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  const radius = Math.min(100, Math.max(5, Number(req.query.radius) || 30));
  const source = req.query.source === 'outdoor' ? '&source=outdoor' : '';
  try {
    const r = await fetch(`https://maps.googleapis.com/maps/api/streetview/metadata?location=${lat},${lng}&radius=${radius}${source}&key=${GOOGLE_MAPS_API_KEY}`, { headers: mapsHeaders(req) });
    const j: any = await r.json();
    res.json({ status: j.status, pano: j.pano_id || null, location: j.location || null, date: j.date || null, copyright: j.copyright || null });
  } catch {
    res.status(502).json({ error: 'metadata fetch error' });
  }
});

app.get('/api/streetview', async (req, res) => {
  if (!GOOGLE_MAPS_API_KEY) {
    res.status(400).send('Maps API key not configured');
    return;
  }
  const lat = Number(req.query.lat) || 1.28046;
  const lng = Number(req.query.lng) || 103.84476;
  const heading = Number(req.query.heading) || 320;
  // optional: source=outdoor (official captures only), pano=<id> (lock to a panorama), fov
  const source = req.query.source === 'outdoor' ? '&source=outdoor' : '';
  const pano = typeof req.query.pano === 'string' && /^[\w-]+$/.test(req.query.pano) ? req.query.pano : '';
  const fov = Math.min(120, Math.max(20, Number(req.query.fov) || 95));
  const where = pano ? `pano=${pano}` : `location=${lat},${lng}`;
  const url = `https://maps.googleapis.com/maps/api/streetview?size=1280x720&${where}&heading=${heading}&pitch=4&fov=${fov}${source}&key=${GOOGLE_MAPS_API_KEY}`;
  try {
    const resp = await fetch(url, { headers: mapsHeaders(req) });
    const buf = Buffer.from(await resp.arrayBuffer());
    res.setHeader('Content-Type', resp.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(buf);
  } catch {
    res.status(502).send('Street View fetch error');
  }
});

/**
 * Nearby businesses (Google Places API New: places:searchNearby; falls back to the legacy Nearby Search).
 * Used by the map-build scripts to name real shopfronts. Returns a trimmed list; never echoes the key.
 */
app.get('/api/places', async (req, res) => {
  if (!GOOGLE_PLACES_API_KEY) {
    res.status(404).json({ error: 'not available' });
    return;
  }
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  const radius = Math.min(500, Math.max(5, Number(req.query.radius) || 30));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'lat/lng required' });
    return;
  }
  try {
    const resp = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.types,places.primaryType,places.formattedAddress,places.location,places.businessStatus',
      },
      body: JSON.stringify({ maxResultCount: 20, rankPreference: 'DISTANCE', locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } } }),
    });
    const j: any = await resp.json().catch(() => ({}));
    if (resp.ok) {
      const places = (j.places || []).map((p: any) => ({
        id: p.id, name: p.displayName?.text, types: p.types || [], primaryType: p.primaryType || null,
        formattedAddress: p.formattedAddress, location: p.location ? { lat: p.location.latitude, lng: p.location.longitude } : null,
        businessStatus: p.businessStatus || null,
      }));
      res.json({ api: 'new', places });
      return;
    }
    // legacy Nearby Search fallback
    const legacy = await fetch(`https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lng}&radius=${radius}&key=${GOOGLE_PLACES_API_KEY}`);
    const lj: any = await legacy.json().catch(() => ({}));
    if (lj.status === 'OK' || lj.status === 'ZERO_RESULTS') {
      const places = (lj.results || []).map((p: any) => ({
        id: p.place_id, name: p.name, types: p.types || [], primaryType: (p.types || [])[0] || null,
        formattedAddress: p.vicinity, location: p.geometry?.location || null, businessStatus: p.business_status || null,
      }));
      res.json({ api: 'legacy', places });
      return;
    }
    res.status(502).json({ error: 'places unavailable', newStatus: resp.status, newError: j?.error?.status || null, legacyStatus: lj.status || null });
  } catch {
    res.status(502).json({ error: 'places fetch error' });
  }
});

// Browser error reports (loading screen stalls / script errors), written to the server log.
// Small, rate-limited per address, and only the error text and boot timeline are kept.
const clientLogHits = new Map<string, { n: number; t: number }>();
app.post('/api/clientlog', (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const h = clientLogHits.get(ip);
  if (h && now - h.t < 600000 && h.n >= 20) return res.status(429).end();
  clientLogHits.set(ip, h && now - h.t < 600000 ? { n: h.n + 1, t: h.t } : { n: 1, t: now });
  if (clientLogHits.size > 5000) clientLogHits.clear();
  const b = req.body || {};
  const clip = (v: unknown, n: number) => String(v ?? '').replace(/[\r\n]+/g, ' ').slice(0, n);
  console.error('[client]', JSON.stringify({ kind: clip(b.kind, 20), msg: clip(b.msg, 600), stack: clip(b.stack, 1500), boot: clip(JSON.stringify(b.boot ?? []), 1500), ua: clip(req.headers['user-agent'], 200), build: clip(b.build, 60), stage: clip(b.stage, 80) }));
  res.status(204).end();
});

/**
 * Mints a short-lived ephemeral token for a Gemini Live session (the API key never reaches the browser).
 * The session config carries function declarations the model can call to trigger actions in the world.
 */
/** The Live session's one tool: the learner said a word, the world acts on it. */
const LIVE_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'perform_world_action',
        description: "Moves the learner's 3D character or unlocks the word in Chinatown. Call it every time the learner says a supported Mandarin word.",
        parameters: {
          type: 'OBJECT',
          properties: {
            vocabId: { type: 'STRING', description: 'One of: zou, pao, zuo, zhan, nihao, woshou, che, kaiche, jifan, mian, cha, kafei, shui, liulian, miao, denglong, shu, hong, lan, huang' },
            heard: { type: 'STRING', description: 'The Mandarin word or pinyin the learner spoke' },
          },
          required: ['vocabId'],
        },
      },
    ],
  },
];

app.post('/api/live-token', async (req, res) => {
  if (overLimit(req, res, 'live')) return;
  const ai = getAI('v1alpha');
  if (!ai || aiDown()) {
    unavailable(res);
    return;
  }

  const knownWords: string[] = req.body?.knownWords || [];
  const zoneName: string = req.body?.zoneName || 'Maxwell Food Centre, Chinatown, Singapore';

  const systemInstruction = `You are ZǒuBa (走吧), a warm, upbeat Mandarin language coach living in Chinatown, Singapore (currently at ${zoneName}).
The player explores a 3D Chinatown world like GTA and unlocks actions by speaking Mandarin.
Words the player has been taught so far: ${knownWords.length ? knownWords.join(', ') : 'none yet — start by teaching 走 (zǒu, walk) or 你好 (nǐ hǎo, hello)'}.

Rules:
1. Keep every spoken reply super concise (1-2 short lively sentences).
2. Listen carefully to Mandarin pronunciation and tones. Praise good attempts warmly, or give a 1-sentence friendly tone tip.
3. When the learner says one of the supported words below (even with imperfect tones), you MUST call the perform_world_action tool with that vocabId FIRST, before you say anything; that is what moves their 3D character. Then reply in one short sentence. Never just praise a supported word without calling the tool.
   Supported vocabIds: zou (walk), pao (run), zuo (sit), zhan (stand), nihao (hello), woshou (shake hands), che (car/taxi), kaiche (drive), jifan (chicken rice), mian (noodles), cha (tea), kafei (coffee), shui (water), liulian (durian), miao (temple), denglong (lantern), shu (tree), hong (red), lan (blue), huang (yellow).
4. NEVER quiz the player on a word they haven't been taught yet unless they explicitly ask what something is!`;

  const now = Date.now();
  const expireTime = new Date(now + 30 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

  let lastErr: unknown = null;
  for (const model of GEMINI_LIVE_MODELS) {
    try {
      const token = await (ai as any).authTokens.create({
        config: {
          uses: 1,
          expireTime,
          newSessionExpireTime,
          liveConnectConstraints: {
            model,
            config: {
              responseModalities: ['AUDIO'],
              outputAudioTranscription: {},
              systemInstruction: {
                parts: [{ text: systemInstruction }],
              },
              // the token's constraints carry the tool too, so a constrained session always has it
              tools: LIVE_TOOLS,
            },
          },
        },
      });
      res.json({
        token: token.name,
        model,
        expireTime,
        systemInstruction,
      });
      return;
    } catch (err) {
      lastErr = err;
      if (tripOn(err)) return unavailable(res);
    }
  }

  res.status(502).json({
    error: 'Could not mint Live API ephemeral token.',
    details: lastErr instanceof Error ? lastErr.message : String(lastErr),
  });
});

/**
 * Gemini text to speech for Mandarin words and lines.
 * Returns raw PCM (24kHz) or wav base64, cached in memory.
 */
app.post('/api/tts', async (req, res) => {
  const { text, pinyin } = req.body || {};
  if (!text) {
    res.status(400).json({ error: 'Missing text' });
    return;
  }
  // a line already voiced plays even while the AI is down
  const cacheKey = `${text}::${pinyin || ''}`;
  const cached = ttsCacheGet(cacheKey);
  if (cached) {
    res.json({ ...cached, cached: true });
    return;
  }
  if (overLimit(req, res, 'tts')) return;
  // local test servers set ZB_NO_TTS=1 so automated runs don't spend the TTS quota
  if (process.env.ZB_NO_TTS === '1') {
    unavailable(res, { ttsOnly: true });
    return;
  }
  const ai = getAI();
  if (!ai || aiDown()) {
    unavailable(res);
    return;
  }

  for (const model of GEMINI_TTS_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        // Send only the words: an instruction in the prompt sometimes gets read aloud.
        contents: [{ role: 'user', parts: [{ text: String(text) }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData?.data);
      if (part?.inlineData?.data) {
        const result = {
          audioBase64: part.inlineData.data,
          mimeType: part.inlineData.mimeType || 'audio/L16;rate=24000',
          model,
        };
        ttsCachePut(cacheKey, result);
        res.json(result);
        return;
      }
    } catch (err) {
      if (tripOn(err)) return unavailable(res);
      // try next TTS model
    }
  }

  res.status(502).json({ error: 'TTS generation unavailable' });
});

/**
 * Pronunciation & tone grader.
 * 1. The fast audio model transcribes the clip BLIND (never told the target), so it cannot hear
 *    what it expects: told the target, it gave a wrong-tone 揍 zòu 95% for 走 zǒu.
 * 2. The client sends a pitch (F0) track; server/pinyinTones.ts classifies each syllable's contour
 *    (fall / rise / dip / level) and overrules the model's tone where the contour is clear.
 * 3. Syllables and tones are compared with the target here; feedback names the wrong syllable/tone.
 * 4. If the sounds disagree, a balanced A/B question (target vs heard, random order) double-checks.
 * Models are tried in order (GEMINI_TEXT_MODELS) with thinking off; a correct word grades in ~1.2-2 s.
 */
const PASS_SCORE = 70;

const SPEECH_MODELS: { model: string; thinking?: { thinkingBudget: number } }[] = GEMINI_TEXT_MODELS.map((model) => ({ model, thinking: NO_THINKING }));
/** Per-attempt timeout so one slow model never stalls the learner; the next model takes over. */
const SPEECH_ATTEMPT_TIMEOUT_MS = 6000;

app.post('/api/evaluate-speech', async (req, res) => {
  if (overLimit(req, res, 'score')) return;
  const ai = getAI();
  if (!ai || aiDown()) {
    unavailable(res);
    return;
  }

  const { audioBase64, mimeType, targetHanzi, targetPinyin, targetEnglish, pitch } = req.body || {};
  if (!audioBase64 || !targetHanzi) {
    res.status(400).json({ error: 'Missing audioBase64 or targetHanzi' });
    return;
  }

  // Blind transcription: the model is NOT told the target word. A grader that knows the
  // target "hears what it expects" (a fast model gave a wrong-tone 揍 zòu 95% for 走 zǒu).
  // Asking only "what was said?" and comparing tones here keeps the fast model honest.
  const prompt = `Transcribe this short clip of a Mandarin learner exactly as pronounced. Do not correct it toward a likely or common word: if a tone or sound is wrong, write the wrong one.
JSON only: {"pinyin":"space-separated syllables with tone numbers 1-5, e.g. ni3 hao3","hanzi":"characters matching that pinyin","clarity":0-100 how clear and native-like the pronunciation is (0 = silence or noise),"npcReplyCn":"very short reaction in Mandarin from a Chinatown Singapore hawker who heard it","npcReplyEn":"its English"}`;

  const t0 = Date.now();
  let lastErr: unknown = null;
  for (const { model, thinking } of SPEECH_MODELS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), SPEECH_ATTEMPT_TIMEOUT_MS);
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }, { inlineData: { mimeType: mimeType || 'audio/webm', data: audioBase64 } }],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0,
          maxOutputTokens: 200,
          abortSignal: ctrl.signal,
          ...(thinking ? { thinkingConfig: thinking } : {}),
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      const gradeInput = {
        targetHanzi: String(targetHanzi),
        targetPinyin: String(targetPinyin || ''),
        heardPinyin: String(parsed.pinyin || ''),
        heardHanzi: String(parsed.hanzi || ''),
        clarity: Number(parsed.clarity),
        pitch: pitch && typeof pitch === 'object' ? pitch : undefined,
      };
      let grade = gradeTranscript(gradeInput);
      let checked: string | undefined;
      // Blind transcription of one short syllable often loses a soft initial (跑 pǎo heard as 好 hǎo).
      // When the sounds disagree, ask a balanced A/B question (target vs what was heard, random
      // order, tones ignored). Tones still come from the transcript and the measured pitch.
      const want = [...String(targetHanzi).replace(/\s/g, '')].length;
      const targetSyl = parsePinyin(String(targetPinyin || ''), want);
      const heardSyl = parsePinyin(String(parsed.pinyin || ''));
      const soundOff = grade.verdicts.some((v) => v.issue === 'sound' || v.issue === 'missing');
      if (soundOff && heardSyl.length && targetSyl.length && targetSyl.length <= 3 && Date.now() - t0 < 4000) {
        const tBase = targetSyl.map((x) => x.base.replace(/v/g, 'ü')).join(' ');
        const hBase = heardSyl.map((x) => x.base.replace(/v/g, 'ü')).join(' ');
        if (tBase !== hBase) {
          const targetFirst = Math.random() < 0.5;
          const [A, B] = targetFirst ? [tBase, hBase] : [hBase, tBase];
          const ctrl2 = new AbortController();
          const timer2 = setTimeout(() => ctrl2.abort(), 3000);
          try {
            const r2 = await ai.models.generateContent({
              model,
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: `Which syllables does this Mandarin clip contain? Ignore tones; listen closely to the first consonant. A: "${A}"  B: "${B}"  C: neither. JSON only: {"choice":"A"|"B"|"C"}` },
                    { inlineData: { mimeType: mimeType || 'audio/webm', data: audioBase64 } },
                  ],
                },
              ],
              config: { responseMimeType: 'application/json', temperature: 0, maxOutputTokens: 30, abortSignal: ctrl2.signal, ...(thinking ? { thinkingConfig: thinking } : {}) },
            });
            const choice = String(JSON.parse(r2.text || '{}').choice || '').toUpperCase();
            const pickedTarget = (choice === 'A' && targetFirst) || (choice === 'B' && !targetFirst);
            checked = pickedTarget ? 'target' : choice === 'C' ? 'neither' : 'heard';
            if (pickedTarget) {
              // Keep the transcript's tones where the syllable count lines up; the contour check still applies.
              const sameLen = heardSyl.length === targetSyl.length;
              const rebuilt = targetSyl.map((x, i) => x.base + (sameLen ? heardSyl[i].tone : x.tone)).join(' ');
              grade = gradeTranscript({ ...gradeInput, heardPinyin: rebuilt, heardHanzi: '' });
            }
          } catch {
            /* keep the blind grade */
          } finally {
            clearTimeout(timer2);
          }
        }
      }
      // Percentage threshold, not the model's yes/no: 70% or better passes.
      res.json({
        heard: grade.heard,
        toneScore: grade.score,
        feedback: grade.feedback,
        npcReplyCn: parsed.npcReplyCn,
        npcReplyEn: parsed.npcReplyEn,
        syllables: grade.verdicts.map((v) => ({ hanzi: v.hanzi, target: toMarked(v.target), heard: v.heard ? toMarked(v.heard) : null, issue: v.issue })),
        clarity: Number(parsed.clarity) || 0,
        modelPinyin: grade.modelPinyin,
        soundCheck: checked,
        contour: grade.contours?.map((c) => c.shape) ?? null,
        passed: grade.score >= PASS_SCORE,
        passScore: PASS_SCORE,
        modelUsed: model,
        latencyMs: Date.now() - t0,
      });
      return;
    } catch (err) {
      lastErr = err;
      if (tripOn(err)) return unavailable(res);
    } finally {
      clearTimeout(timer);
    }
  }

  res.status(502).json({
    error: 'Gemini speech evaluation failed',
    details: lastErr instanceof Error ? lastErr.message : String(lastErr),
  });
});

/**
 * NPC replies, limited to the words the player has been taught.
 */
const NPC_OFFLINE_LINE = { cn: '你好！欢迎来到牛车水！', pinyin: 'Nǐ hǎo! Huānyíng lái dào Niúchēshuǐ!', en: 'Hello! Welcome to Chinatown!' };
app.post('/api/npc-chat', async (req, res) => {
  if (overLimit(req, res, 'chat')) return;
  const ai = getAI();
  if (!ai || aiDown()) {
    // one friendly line, never an error
    unavailable(res, { ...NPC_OFFLINE_LINE, modelUsed: 'offline-fallback' });
    return;
  }

  const { npcName, persona, targetWord, knownWords, userMessage } = req.body || {};
  const prompt = `You are ${npcName || 'a Chinatown Singapore local'} (${persona || 'friendly hawker'}).
The learner has been taught ONLY these Mandarin words so far: ${JSON.stringify(knownWords || [])}.
Current focus word: ${JSON.stringify(targetWord || {})}.
User interaction: ${userMessage || 'walked up to say hello'}.

Reply warmly in character with authentic Singapore Chinatown charm, keeping the Mandarin very short and beginner-friendly (focusing on words they know or the focus word). Never quiz them on untaught words!
Return strict JSON:
{
  "cn": "short Mandarin reply (4-14 chars)",
  "pinyin": "pinyin with tone marks",
  "en": "natural English translation"
}`;

  for (const model of GEMINI_TEXT_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: 'application/json', thinkingConfig: NO_THINKING },
      });
      const parsed = JSON.parse(response.text || '{}');
      res.json({ ...parsed, modelUsed: model });
      return;
    } catch (err) {
      if (tripOn(err)) return unavailable(res, { ...NPC_OFFLINE_LINE, modelUsed: 'offline-fallback' });
      // try next model
    }
  }

  res.json({
    cn: '你好！欢迎来到牛车水！',
    pinyin: 'Nǐ hǎo! Huānyíng lái dào Niúchēshuǐ!',
    en: 'Hello! Welcome to Chinatown!',
    modelUsed: 'fallback',
  });
});

/**
 * Gemini image generation: a Chinatown postcard illustration.
 */
app.post('/api/generate-postcard', async (req, res) => {
  if (overLimit(req, res, 'image')) return;
  const ai = getAI();
  if (!ai || aiDown()) {
    unavailable(res);
    return;
  }

  const { scenePrompt, zoneName, hanzi, pinyin, english, isNight } = req.body || {};
  const atmosphere = isNight
    ? 'vibrant neon-lit Chinatown Singapore night market, glowing red lanterns, wet asphalt reflections, illuminated CBD skyline'
    : 'cinematic golden-hour late afternoon sunlight in Chinatown Singapore, warm shadows, pastel Peranakan shophouses, Maxwell Food Centre and Marina Bay skyscrapers in background';

  const artPrompt = `Grand Theft Auto V official key art illustration style (Rockstar Games painterly cel-shaded realistic digital painting with bold ink contours and warm cinematic lighting).
Scene: ${scenePrompt || `A stylish young explorer in Chinatown Singapore enjoying ${english || 'hawker food'}`}.
Location: ${zoneName || 'Maxwell Food Centre, Chinatown, Singapore'}.
Atmosphere: ${atmosphere}.
Composition: heroic wide cinematic game loading screen art, vibrant rich colors, ultra detailed Singapore architecture, NO text or watermarks in the image.`;

  let lastErr: unknown = null;
  for (const model of GEMINI_IMAGE_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: artPrompt,
        config: {
          responseModalities: ['IMAGE', 'TEXT'],
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.find((p: any) =>
        p.inlineData?.mimeType?.startsWith('image/')
      );
      if (part?.inlineData?.data) {
        res.json({
          imageBase64: part.inlineData.data,
          mimeType: part.inlineData.mimeType || 'image/png',
          modelUsed: model,
          caption: hanzi ? `${hanzi} (${pinyin}) — ${english}` : zoneName,
        });
        return;
      }
    } catch (err) {
      lastErr = err;
      if (tripOn(err)) return unavailable(res);
    }
  }

  res.status(502).json({
    error: 'Image generation failed',
    details: lastErr instanceof Error ? lastErr.message : String(lastErr),
  });
});

/**
 * Imagine any Mandarin word (text model above, then an image model).
 * The player types a word or phrase; returns a short Mandarin lesson and an illustration.
 */
app.post('/api/imagine-word', async (req, res) => {
  if (overLimit(req, res, 'image')) return;
  const ai = getAI();
  const { query, zoneName } = req.body || {};
  if (!query) {
    res.status(400).json({ error: 'Missing query' });
    return;
  }
  if (!ai || aiDown()) {
    unavailable(res);
    return;
  }

  let lesson: any = null;
  for (const model of GEMINI_TEXT_MODELS) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents: `The player in ZǒuBa (a Chinatown Singapore Mandarin game) wants to learn how to say "${query}" in Mandarin Chinese.
Return strict JSON:
{
  "hanzi": "Simplified Chinese characters",
  "pinyin": "pinyin with tone marks",
  "english": "concise English meaning",
  "hint": "1 short pronunciation/tone coaching sentence",
  "singaporeNote": "1 fun Singapore/Chinatown connection sentence",
  "artScene": "short vivid visual description of this subject in Chinatown Singapore for an illustration"
}`,
        config: { responseMimeType: 'application/json', thinkingConfig: NO_THINKING },
      });
      lesson = JSON.parse(resp.text || '{}');
      lesson.modelUsed = model;
      break;
    } catch (err) {
      if (tripOn(err)) return unavailable(res);
      // try next
    }
  }

  if (!lesson?.hanzi) {
    res.status(502).json({ error: 'Could not generate custom lesson' });
    return;
  }

  // Generate a matching illustration
  let imageBase64: string | null = null;
  let imageMime = 'image/png';
  for (const model of GEMINI_IMAGE_MODELS) {
    try {
      const imgResp = await ai.models.generateContent({
        model,
        contents: `Grand Theft Auto V Rockstar Games key-art illustration style, rich painterly lighting, crisp shadows: ${lesson.artScene || query} in ${zoneName || 'Chinatown, Singapore'}. Vibrant, atmospheric, zero text in image.`,
        config: { responseModalities: ['IMAGE'] },
      });
      const part = imgResp.candidates?.[0]?.content?.parts?.find((p: any) =>
        p.inlineData?.mimeType?.startsWith('image/')
      );
      if (part?.inlineData?.data) {
        imageBase64 = part.inlineData.data;
        imageMime = part.inlineData.mimeType || 'image/png';
        break;
      }
    } catch (err) {
      if (tripOn(err)) break; // the lesson stands without a picture
      // try next
    }
  }

  res.json({ ...lesson, imageBase64, imageMime });
});

// Serve the built Vite frontend in production (Cloud Run)
const distDir = path.resolve(__dirname, '../dist');

// The build writes .br/.gz siblings for compressible files (see vite.config.ts): serve those
// when the browser accepts them, with the original Content-Type.
const STATIC_TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
};
const setStaticCache = (res: express.Response, urlPath: string) => {
  // content-hashed names: the bundle, and the KTX2 textures (tools/textures/build.mjs)
  if (urlPath.startsWith('/assets/') || urlPath.startsWith('/ktx/') || urlPath.startsWith('/baked/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  else if (urlPath.endsWith('.html') || urlPath === '/') res.setHeader('Cache-Control', 'no-store');
  // Models, textures and data keep their names across deploys: fresh for an hour, then a returning
  // visitor's copy is used at once while it revalidates (ETag) in the background.
  else res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
};
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const type = STATIC_TYPES[path.extname(req.path)];
  if (!type || req.path.includes('..')) return next();
  const accept = String(req.headers['accept-encoding'] || '');
  const file = path.join(distDir, req.path);
  for (const [enc, ext] of [['br', '.br'], ['gzip', '.gz']] as const) {
    if (!accept.includes(enc) || !fs.existsSync(file + ext)) continue;
    res.setHeader('Content-Encoding', enc);
    res.setHeader('Content-Type', type);
    res.setHeader('Vary', 'Accept-Encoding');
    setStaticCache(res, req.path);
    return res.sendFile(file + ext, { etag: true, lastModified: true, cacheControl: false });
  }
  next();
});
app.use(express.static(distDir, { cacheControl: false, setHeaders: (res, filePath) => setStaticCache(res, '/' + path.relative(distDir, filePath)) }));
// The entry bundle this deploy serves. The page compares it with the bundle it is running and
// reloads once if they differ, so a browser holding an old copy always catches up.
let buildEntry = '';
try { buildEntry = (fs.readFileSync(path.join(distDir, 'index.html'), 'utf8').match(/\/assets\/index-[^"']+\.js/) || [''])[0]; } catch { /* dev */ }
app.get('/api/build', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ entry: buildEntry });
});
app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`ZouBa server listening on http://0.0.0.0:${PORT}`);
  console.log(`   Gemini API Key configured: ${Boolean(GEMINI_API_KEY)}`);
});
