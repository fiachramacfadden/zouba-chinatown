import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json({ limit: '12mb' }));

const PORT = Number(process.env.PORT) || 8080;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY || '';

// Confirmed active on hackathon key!
const GEMINI_TEXT_MODELS = [
  process.env.GEMINI_TEXT_MODEL || 'gemini-4-neon',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
];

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

// Simple in-memory TTS cache so repeated pronunciations are instant & save quota!
const ttsCache = new Map<string, { audioBase64: string; mimeType: string; model: string }>();

function getAI(apiVersion?: string) {
  if (!GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: GEMINI_API_KEY,
    ...(apiVersion ? { httpOptions: { apiVersion } } : {}),
  });
}

/** Health + active model info (never exposes GEMINI_API_KEY!) */
app.get('/api/status', (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(GEMINI_API_KEY),
    hasMapsKey: Boolean(GOOGLE_MAPS_API_KEY),
    app: 'ZǒuBa (走吧) — Chinatown, Singapore',
    textModels: GEMINI_TEXT_MODELS,
    liveModels: GEMINI_LIVE_MODELS,
    ttsModels: GEMINI_TTS_MODELS,
  });
});

/**
 * Restricted client-side Maps 3D Tiles key (locked to Maps/Tiles APIs only, stored in env var — never in GitHub!)
 */
app.get('/api/maps-config', (_req, res) => {
  res.json({
    mapsApiKey: GOOGLE_MAPS_API_KEY,
    origin: { lat: 1.28098, lng: 103.84452 }, // South Bridge Rd / Kadayanallur St flat pavement right between Maxwell & Temple!
  });
});

/**
 * Real dark GTA V-styled Google Static Map of Chinatown, Singapore for the bottom-left radar minimap!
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
    const resp = await fetch(url);
    const buf = Buffer.from(await resp.arrayBuffer());
    res.setHeader('Content-Type', resp.headers.get('content-type') || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch {
    res.status(502).send('Minimap fetch error');
  }
});

/**
 * Real Google Street View panorama snapshot at any Chinatown GPS location!
 */
app.get('/api/streetview', async (req, res) => {
  if (!GOOGLE_MAPS_API_KEY) {
    res.status(400).send('Maps API key not configured');
    return;
  }
  const lat = Number(req.query.lat) || 1.28046;
  const lng = Number(req.query.lng) || 103.84476;
  const heading = Number(req.query.heading) || 320;
  const url = `https://maps.googleapis.com/maps/api/streetview?size=1280x720&location=${lat},${lng}&heading=${heading}&pitch=4&fov=95&key=${GOOGLE_MAPS_API_KEY}`;
  try {
    const resp = await fetch(url);
    const buf = Buffer.from(await resp.arrayBuffer());
    res.setHeader('Content-Type', resp.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(buf);
  } catch {
    res.status(502).send('Street View fetch error');
  }
});

/**
 * Mint a short-lived ephemeral token for Gemini 4 Live API WebSocket!
 * Includes live function declarations so Gemini can directly trigger 3D world actions!
 */
app.post('/api/live-token', async (req, res) => {
  const ai = getAI('v1alpha');
  if (!ai) {
    res.status(400).json({ error: 'GEMINI_API_KEY not configured on server yet.' });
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
3. Whenever the learner clearly says a Mandarin action/object word, IMMEDIATELY call the perform_world_action tool with the matching vocabId so their 3D character acts in Chinatown right away!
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
              systemInstruction: {
                parts: [{ text: systemInstruction }],
              },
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
    }
  }

  res.status(502).json({
    error: 'Could not mint Live API ephemeral token.',
    details: lastErr instanceof Error ? lastErr.message : String(lastErr),
  });
});

/**
 * Gemini Native TTS — authentic Mandarin tone pronunciation!
 * Returns raw PCM (24kHz) or wav base64, cached in memory.
 */
app.post('/api/tts', async (req, res) => {
  const ai = getAI();
  const { text, pinyin } = req.body || {};
  if (!ai || !text) {
    res.status(400).json({ error: 'Missing API key or text' });
    return;
  }

  const cacheKey = `${text}::${pinyin || ''}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    res.json({ ...cached, cached: true });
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
        ttsCache.set(cacheKey, result);
        res.json(result);
        return;
      }
    } catch {
      // try next TTS model
    }
  }

  res.status(502).json({ error: 'TTS generation unavailable' });
});

/**
 * Native-audio pronunciation & tone grader.
 * Speed: models are tried fastest-first with thinking switched off (measured on a 1 s clip:
 * gemini-3.6-flash ~2.0 s, gemini-4-hydrogen ~2.6 s, vs ~5 s for gemini-4-neon with default thinking).
 * Every candidate below scored a correct 走 at 90+ and a wrong word (跑) under 40 in that test.
 */
const PASS_SCORE = 70;

const SPEECH_MODELS: { model: string; thinking?: { thinkingBudget: number } }[] = [
  ...(process.env.GEMINI_SPEECH_MODEL ? [{ model: process.env.GEMINI_SPEECH_MODEL, thinking: { thinkingBudget: 0 } }] : []),
  { model: 'gemini-3.6-flash', thinking: { thinkingBudget: 0 } },
  { model: 'gemini-4-hydrogen', thinking: { thinkingBudget: 0 } },
  { model: 'gemini-3.8-flash', thinking: { thinkingBudget: 0 } },
  { model: 'gemini-4-neon' },
];
/** Per-attempt timeout so one slow model never stalls the learner; the next model takes over. */
const SPEECH_ATTEMPT_TIMEOUT_MS = 6000;

app.post('/api/evaluate-speech', async (req, res) => {
  const ai = getAI();
  if (!ai) {
    res.status(400).json({ error: 'GEMINI_API_KEY not configured' });
    return;
  }

  const { audioBase64, mimeType, targetHanzi, targetPinyin, targetEnglish } = req.body || {};
  if (!audioBase64 || !targetHanzi) {
    res.status(400).json({ error: 'Missing audioBase64 or targetHanzi' });
    return;
  }

  // Short prompt = fewer input tokens and a faster first token.
  const prompt = `Strict Mandarin pronunciation grader. The learner tried to say "${targetHanzi}" (${targetPinyin}, "${targetEnglish}").
Score the audio 0-100 on syllables, initials/finals and every tone: 90+ native-like; 70-89 correct, slight accent; 40-69 recognisable but a wrong tone or sound; <40 wrong word, silence or noise. 70+ passes, so stay calibrated.
JSON only: {"heard":"pinyin/hanzi you heard","toneScore":0-100,"feedback":"one short sentence naming the syllable or tone to fix, or praise (max 16 words)","npcReplyCn":"short Mandarin reaction from a Chinatown local","npcReplyEn":"its English"}`;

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
          temperature: 0.2,
          maxOutputTokens: 300,
          abortSignal: ctrl.signal,
          ...(thinking ? { thinkingConfig: thinking } : {}),
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      const toneScore = Math.max(0, Math.min(100, Math.round(Number(parsed.toneScore) || 0)));
      // Percentage threshold, not the model's yes/no: 70% or better passes.
      res.json({
        ...parsed,
        toneScore,
        passed: toneScore >= PASS_SCORE,
        passScore: PASS_SCORE,
        modelUsed: model,
        latencyMs: Date.now() - t0,
      });
      return;
    } catch (err) {
      lastErr = err;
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
 * Gemini 4 Contextual NPC Banter — strictly grounded in taught words!
 */
app.post('/api/npc-chat', async (req, res) => {
  const ai = getAI();
  if (!ai) {
    res.json({
      cn: '你好！欢迎来到麦士威熟食中心！',
      pinyin: 'Nǐ hǎo! Huānyíng lái dào Màishìwēi!',
      en: 'Hello! Welcome to Maxwell Food Centre!',
      modelUsed: 'offline-fallback',
    });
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
        config: { responseMimeType: 'application/json' },
      });
      const parsed = JSON.parse(response.text || '{}');
      res.json({ ...parsed, modelUsed: model });
      return;
    } catch {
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
 * Gemini 3.1 Flash Image — Instant GTA V Loading-Screen Art / Chinatown Snapmatic Postcard!
 */
app.post('/api/generate-postcard', async (req, res) => {
  const ai = getAI();
  if (!ai) {
    res.status(400).json({ error: 'GEMINI_API_KEY not configured' });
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
    }
  }

  res.status(502).json({
    error: 'Image generation failed',
    details: lastErr instanceof Error ? lastErr.message : String(lastErr),
  });
});

/**
 * Imagine Any Mandarin Word (Gemini 4 Neon + Gemini 3.1 Flash Image!)
 * User types anything they're curious about -> instant custom Mandarin lesson + GTA art!
 */
app.post('/api/imagine-word', async (req, res) => {
  const ai = getAI();
  const { query, zoneName } = req.body || {};
  if (!ai || !query) {
    res.status(400).json({ error: 'Missing query or API key' });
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
        config: { responseMimeType: 'application/json' },
      });
      lesson = JSON.parse(resp.text || '{}');
      lesson.modelUsed = model;
      break;
    } catch {
      // try next
    }
  }

  if (!lesson?.hanzi) {
    res.status(502).json({ error: 'Could not generate custom lesson' });
    return;
  }

  // Generate matching GTA-style illustration in parallel / immediately!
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
    } catch {
      // try next
    }
  }

  res.json({ ...lesson, imageBase64, imageMime });
});

// Serve built Vite frontend in production (Cloud Run!)
const distDir = path.resolve(__dirname, '../dist');
app.use(express.static(distDir));
app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🏮 ZǒuBa (走吧) server running on http://0.0.0.0:${PORT}`);
  console.log(`   Gemini API Key configured: ${Boolean(GEMINI_API_KEY)}`);
});
