/**
 * Frontend audio + Gemini 4 / Gemini 4 Live API service
 * - Native Mandarin TTS playback (Gemini 3.8 Flash TTS with Web Speech fallback)
 * - Hold-to-speak tone evaluation (blind Gemini transcription + pitch-contour tone check)
 * - Real-time bidirectional Gemini 4 Live API WebSocket with Ephemeral Token + Tool Calling
 */
import { learnSettings } from '../ui/settings';
import { aiStatus } from './aiStatus';
import { gameEvents } from '../game/gameEvents';

export interface SpeechEvalResult {
  passed: boolean;
  heard: string;
  toneScore: number;
  feedback: string;
  npcReplyCn?: string;
  npcReplyEn?: string;
  modelUsed?: string;
  latencyMs?: number;
  /** Per-syllable verdicts from the server tone check. */
  syllables?: { hanzi: string; target: string; heard: string | null; issue: 'ok' | 'tone' | 'sound' | 'near' | 'missing' }[];
  /** The learner's measured pitch track (client-side), for drawing their contour against the target. */
  pitch?: { f0: number[]; rms: number[]; speakerF0?: number };
}

/** One audio context for every voiced line, created and resumed by the player's first click or key
 * (the title screen's Start), so later lines can play without a gesture of their own. */
let voiceCtx: AudioContext | null = null;
function audioCtx(): AudioContext | null {
  if (voiceCtx) return voiceCtx;
  try {
    voiceCtx = new AudioContext({ sampleRate: 24000 });
  } catch {
    voiceCtx = null;
  }
  return voiceCtx;
}
if (typeof window !== 'undefined') {
  // Safari unlocks audio only inside a gesture: resume the context and play one silent sample in the
  // first click or key (the title screen's Start), so later lines can play on their own.
  let primed = false;
  const unlock = () => {
    const c = audioCtx();
    if (!c) return;
    if (c.state !== 'running') void c.resume().catch(() => undefined);
    if (primed) return;
    primed = true;
    try {
      const b = c.createBuffer(1, 1, 24000);
      const s = c.createBufferSource();
      s.buffer = b;
      s.connect(c.destination);
      s.start(0);
    } catch {
      /* ignore */
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

/** The line playing now: one at a time, a new line stops it. */
let current: { stop(): void } | null = null;
function stopCurrent() {
  const c = current;
  current = null;
  try {
    c?.stop();
  } catch {
    /* already stopped */
  }
}

/** Play raw 16-bit signed little-endian PCM (24kHz) returned by Gemini Audio / TTS */
function playPcm24k(base64: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const samples = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(samples.length);
      for (let i = 0; i < samples.length; i++) float32[i] = samples[i] / 32768;

      const ctx = audioCtx();
      if (!ctx) return resolve();
      if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
      const buffer = ctx.createBuffer(1, float32.length, 24000);
      buffer.getChannelData(0).set(float32);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      const handle = {
        stop: () => {
          src.onended = null;
          src.stop();
          resolve();
        },
      };
      src.onended = () => {
        if (current === handle) current = null;
        resolve();
      };
      current = handle;
      src.start();
      // a context that never got going (no gesture yet) must not hold the queue forever
      setTimeout(() => {
        if (current === handle) current = null;
        resolve();
      }, buffer.duration * 1000 + 600);
    } catch {
      resolve();
    }
  });
}

/** Set once the TTS endpoint says it is unavailable (out of credit, disabled): lines then play only from the cache. */
let ttsUnavailable = false;
aiStatus.subscribe(() => {
  if (aiStatus.available) ttsUnavailable = false;
});
type Clip = { audioBase64: string; mimeType?: string };
const clipCache = new Map<string, Clip>();

/** Voiced lines are kept on this device (Cache Storage), so a word heard once still plays when the voice service is down. */
const CLIP_STORE = 'zb-voice-v1';
const clipUrl = (hz: string) => `/voice-cache/${encodeURIComponent(hz)}`;
async function storedClip(hz: string): Promise<Clip | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const r = await (await caches.open(CLIP_STORE)).match(clipUrl(hz));
    return r ? ((await r.json()) as Clip) : null;
  } catch {
    return null;
  }
}
function storeClip(hz: string, clip: Clip) {
  if (typeof caches === 'undefined') return;
  caches
    .open(CLIP_STORE)
    .then((c) => c.put(clipUrl(hz), new Response(JSON.stringify(clip), { headers: { 'Content-Type': 'application/json' } })))
    .catch(() => undefined);
}
async function playClip(c: Clip) {
  stopCurrent();
  if (c.mimeType && !c.mimeType.includes('L16') && !c.mimeType.includes('pcm')) {
    const a = new Audio(`data:${c.mimeType};base64,${c.audioBase64}`);
    await new Promise<void>((resolve) => {
      const handle = { stop: () => { a.pause(); resolve(); } };
      current = handle;
      a.onended = () => {
        if (current === handle) current = null;
        resolve();
      };
      a.play().catch(() => resolve());
    });
  } else await playPcm24k(c.audioBase64);
}
/** Said once per session when a "hear it" finds no voice to play: the subtitle carries the line. */
let voiceNoteShown = false;
function voiceOfflineNote() {
  if (voiceNoteShown) return;
  voiceNoteShown = true;
  gameEvents.emit({ type: 'notify', title: 'Voice offline', body: 'Read along for now.' });
}

/** True only within the user's own click or key press (Safari 16.4+, Chrome). Without the API, stay quiet. */
function voiceRequested(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  return Boolean(ua?.isActive);
}

/** Set by listen(): the one call that may play right now. */
let explicitUntil = 0;

/**
 * Play a word on request: call it from a "hear it" click or key (Space on a word card, L, a speaker
 * button). Lines the game says by itself (her opening, a word as it is taught, replies) use speak().
 * Respects the audio setting (src/ui/settings.ts).
 */
export function listen(hanzi: string, pinyin?: string): Promise<void> {
  if (learnSettings.get().audio === 'off' || !hanzi) return Promise.resolve();
  explicitUntil = performance.now() + 40;
  return playMandarinPronunciation(hanzi, pinyin);
}

/** Best zh voice for the browser fallback (Singapore or mainland Mandarin). */
function zhVoice(): SpeechSynthesisVoice | undefined {
  const vs = typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices() : [];
  return vs.find((v) => /zh[-_]SG/i.test(v.lang)) ?? vs.find((v) => /zh[-_]CN/i.test(v.lang)) ?? vs.find((v) => /^zh/i.test(v.lang) && !/HK|yue/i.test(v.lang));
}

/**
 * The clip for a line: from memory, this device's store, or Gemini TTS (/api/tts, cached on the
 * server too). Null when there is nothing to play (the subtitle carries the line).
 */
async function clipFor(hanzi: string, pinyin?: string, note = true): Promise<Clip | null> {
  const cached = clipCache.get(hanzi) ?? (await storedClip(hanzi));
  if (cached) {
    clipCache.set(hanzi, cached);
    return cached;
  }
  let aiOff = !aiStatus.available;
  if (!ttsUnavailable && !aiOff) {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: hanzi, pinyin }),
      });
      const data = res.ok || res.status === 429 ? await res.json().catch(() => null) : null;
      if (data?.unavailable && !data.limited) {
        ttsUnavailable = true;
        // a test server with TTS switched off is not "the AI is down"
        if (!data.ttsOnly) {
          aiOff = true;
          aiStatus.markUnavailable(data.retryInSec);
        }
      } else if (data?.audioBase64) {
        const clip = { audioBase64: data.audioBase64, mimeType: data.mimeType };
        if (clipCache.size > 200) clipCache.clear();
        clipCache.set(hanzi, clip);
        storeClip(hanzi, clip);
        return clip;
      }
    } catch {
      // silent below
    }
  }
  // Nothing to play: stay silent (the subtitle shows the line). Never the browser's robotic voice.
  if (aiOff && note) voiceOfflineNote();
  return null;
}

/** Bumped by every line that cuts in: a clip that arrives after a newer line cut in is dropped. */
let lineGen = 0;
/** Lines waiting for the one playing now to finish (speak with queue). */
let queue: Promise<void> = Promise.resolve();

/** Speak a Mandarin word using Gemini TTS when the player asks (a click or key press). */
export async function playMandarinPronunciation(hanzi: string, pinyin?: string): Promise<void> {
  // Called from anywhere: plays only as the direct result of a click or key press (listen()).
  // Lines the game says by itself go through speak().
  if (!voiceRequested() || performance.now() > explicitUntil) return;
  explicitUntil = 0;
  const gen = ++lineGen;
  stopCurrent();
  const clip = await clipFor(hanzi, pinyin);
  if (!clip || gen !== lineGen) return;
  try {
    await playClip(clip);
  } catch {
    /* nothing to play */
  }
}

/**
 * A line the game says by itself, voiced by Gemini TTS: 黄老师's opening, a word as it is taught, a
 * character's reply, the model line before you repeat it. Not ambient shouts, toasts or quiz options.
 * One clip at a time: by default a new line stops the one playing; with queue it waits its turn.
 * The audio setting (Settings, audio off) silences it.
 */
export function speak(hanzi: string, pinyin?: string, opts: { queue?: boolean } = {}): Promise<void> {
  const text = (hanzi || '').replace(/……|…/g, '').trim();
  if (!text || learnSettings.get().audio === 'off') return Promise.resolve();
  const gen = opts.queue ? lineGen : ++lineGen;
  const run = async () => {
    const clip = await clipFor(text, pinyin, false);
    if (!clip || gen !== lineGen || learnSettings.get().audio === 'off') return;
    try {
      await playClip(clip);
    } catch {
      /* nothing to play */
    }
  };
  if (opts.queue) {
    // keep the line playing now; this one follows it (a newer line still cancels both)
    queue = queue.then(async () => {
      if (gen === lineGen) await run();
    });
    return queue;
  }
  stopCurrent();
  queue = run();
  return queue;
}

/**
 * Pitch (F0) track of a recording, 10 ms frames, 0 = unvoiced. A YIN-style tracker on 16 kHz mono.
 * Sent with the audio so the server can check tone contours (fall / rise / dip) itself rather
 * than trusting a language model's ear for tones.
 */
export function trackPitch(x: Float32Array, sr: number): { f0: number[]; rms: number[] } {
  const hop = Math.round(sr * 0.01);
  const win = Math.round(sr * 0.03);
  const minLag = Math.floor(sr / 450);
  const maxLag = Math.ceil(sr / 70);
  const f0: number[] = [];
  const rms: number[] = [];
  const d = new Float32Array(maxLag + 1);
  for (let s = 0; s + win + maxLag < x.length; s += hop) {
    let e = 0;
    for (let i = 0; i < win; i++) e += x[s + i] * x[s + i];
    rms.push(Math.round(Math.sqrt(e / win) * 10000) / 10000);
    for (let tau = 1; tau <= maxLag; tau++) {
      let sum = 0;
      for (let i = 0; i < win; i++) {
        const v = x[s + i] - x[s + i + tau];
        sum += v * v;
      }
      d[tau] = sum;
    }
    // cumulative-mean-normalised difference; first dip under 0.15, else the global minimum if it is periodic enough
    let run = 0;
    let best = -1;
    let gMin = Infinity;
    let gTau = -1;
    const cm = new Float32Array(maxLag + 1);
    for (let tau = 1; tau <= maxLag; tau++) {
      run += d[tau];
      cm[tau] = (d[tau] * tau) / (run || 1);
      if (tau >= minLag && cm[tau] < gMin) {
        gMin = cm[tau];
        gTau = tau;
      }
    }
    for (let tau = minLag; tau <= maxLag; tau++) {
      if (cm[tau] < 0.15) {
        while (tau + 1 <= maxLag && cm[tau + 1] < cm[tau]) tau++;
        best = tau;
        break;
      }
    }
    if (best < 0 && gMin < 0.4) best = gTau;
    f0.push(best > 0 ? Math.round(sr / best) : 0);
  }
  return { f0, rms };
}

const F0_BASE_KEY = 'zouba_f0_baseline_v1';

/** Decode a recording and track its pitch; also keeps a rolling speaker baseline (median F0). */
export async function pitchOf(blob: Blob): Promise<{ f0: number[]; rms: number[]; speakerF0?: number } | undefined> {
  try {
    const AC = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    const ctx = new AC();
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    ctx.close().catch(() => undefined);
    const src = audio.getChannelData(0);
    const ratio = audio.sampleRate / 16000;
    const n = Math.floor(src.length / ratio);
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * ratio);
      const b = Math.max(a + 1, Math.floor((i + 1) * ratio));
      let sum = 0;
      for (let j = a; j < b && j < src.length; j++) sum += src[j];
      x[i] = sum / (b - a);
    }
    const track = trackPitch(x, 16000);
    let speakerF0: number | undefined;
    try {
      const voiced = track.f0.filter((v) => v > 0).sort((p, q) => p - q);
      const prev: number[] = JSON.parse(localStorage.getItem(F0_BASE_KEY) || '[]');
      if (prev.length >= 2) speakerF0 = [...prev].sort((p, q) => p - q)[Math.floor(prev.length / 2)];
      if (voiced.length > 8) localStorage.setItem(F0_BASE_KEY, JSON.stringify([...prev, voiced[Math.floor(voiced.length / 2)]].slice(-12)));
    } catch {
      /* storage unavailable */
    }
    return { ...track, speakerF0 };
  } catch {
    return undefined;
  }
}

/** The AI service is out of credit, rate-limited or not configured. */
export class AiUnavailableError extends Error {
  constructor() {
    super('AI unavailable');
  }
}

/** Send recorded learner audio to the server grader (blind transcription + tone check). */
export async function evaluateSpokenMandarin(params: {
  audioBlob: Blob;
  targetHanzi: string;
  targetPinyin: string;
  targetEnglish: string;
  context: string;
}): Promise<SpeechEvalResult> {
  // the grader is known to be down: say so at once rather than make the learner wait
  if (!aiStatus.available) throw new AiUnavailableError();
  const [base64, pitch] = await Promise.all([
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const str = String(reader.result || '');
        resolve(str.split(',')[1] || '');
      };
      reader.onerror = reject;
      reader.readAsDataURL(params.audioBlob);
    }),
    pitchOf(params.audioBlob),
  ]);

  const res = await fetch('/api/evaluate-speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64: base64,
      mimeType: params.audioBlob.type || 'audio/webm',
      targetHanzi: params.targetHanzi,
      targetPinyin: params.targetPinyin,
      targetEnglish: params.targetEnglish,
      context: params.context,
      pitch,
    }),
  });

  if (!res.ok) {
    throw new Error('Speech evaluation request failed');
  }
  const out = (await res.json()) as SpeechEvalResult & { unavailable?: boolean; retryInSec?: number };
  if (out.unavailable) {
    aiStatus.markUnavailable(out.retryInSec);
    throw new AiUnavailableError();
  }
  return pitch ? { ...out, pitch } : out;
}

export async function fetchNpcChat(params: {
  npcName: string;
  persona?: string;
  targetWord: { hanzi: string; pinyin: string; english: string };
  knownWords: string[];
  userMessage: string;
}): Promise<{ cn: string; pinyin: string; en: string; modelUsed?: string }> {
  // AI down: one friendly line, no waiting
  const offline = { cn: '你好！欢迎来到牛车水！', pinyin: 'Nǐ hǎo! Huānyíng lái dào Niúchēshuǐ!', en: 'Hello! Welcome to Chinatown!', modelUsed: 'offline-fallback' };
  if (!aiStatus.available) return offline;
  try {
    const res = await fetch('/api/npc-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const j = await res.json();
    if (j.unavailable) aiStatus.markUnavailable(j.retryInSec);
    return j.cn ? j : offline;
  } catch {
    return offline;
  }
}

/**
 * Real-time bidirectional Gemini Live session.
 * Streams 16kHz PCM microphone audio directly to Gemini Live via server-minted ephemeral token,
 * plays 24kHz native voice replies in real time, and invokes tool calls to mutate the 3D world
 */
export interface LiveSessionCallbacks {
  onStatus: (status: 'connecting' | 'live' | 'disconnected' | 'error', detail?: string) => void;
  onToolAction: (vocabId: string, heard: string) => void;
  onTranscript?: (text: string) => void;
  onVolume?: (level: number) => void;
}

export class GeminiLiveSession {
  private ws: WebSocket | null = null;
  private mediaStream: MediaStream | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private nextPlayTime = 0;
  private callbacks: LiveSessionCallbacks;
  public modelName = '';

  constructor(callbacks: LiveSessionCallbacks) {
    this.callbacks = callbacks;
  }

  public async connect(knownWords: string[], zoneName: string) {
    this.callbacks.onStatus('connecting', 'Minting Gemini Live token...');

    try {
      const tokenRes = await fetch('/api/live-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ knownWords, zoneName }),
      });

      if (!tokenRes.ok) {
        const err = await tokenRes.json().catch(() => ({}));
        throw new Error(err.error || 'Could not obtain Gemini Live token');
      }

      const tok = await tokenRes.json();
      if (tok.unavailable) {
        aiStatus.markUnavailable(tok.retryInSec);
        this.callbacks.onStatus('error', 'The call line is resting. Try later.');
        return;
      }
      const { token, model, systemInstruction } = tok;
      this.modelName = model;

      // Request microphone access
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      const host = 'generativelanguage.googleapis.com';
      const uri = `wss://${host}/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(
        token
      )}`;

      this.outputCtx = new AudioContext({ sampleRate: 24000 });
      this.nextPlayTime = this.outputCtx.currentTime;

      this.ws = new WebSocket(uri);

      this.ws.onopen = () => {
        // Handshake with tool declarations for live voice-driven 3D world actions
        const setupMsg = {
          setup: {
            model: `models/${model}`,
            generationConfig: {
              responseModalities: ['AUDIO'],
            },
            // subtitles of what Gemini says
            outputAudioTranscription: {},
            systemInstruction: {
              parts: [{ text: systemInstruction }],
            },
            tools: [
              {
                functionDeclarations: [
                  {
                    name: 'perform_world_action',
                    description:
                      'Triggers an action or unlocks a Mandarin word in the 3D Chinatown world immediately when the learner speaks that word clearly.',
                    parameters: {
                      type: 'OBJECT',
                      properties: {
                        vocabId: {
                          type: 'STRING',
                          description:
                            'One of: zou, pao, zuo, zhan, nihao, woshou, che, kaiche, jifan, mian, cha, kafei, shui, liulian, miao, denglong, shu, hong, lan, huang',
                        },
                        heard: {
                          type: 'STRING',
                          description: 'The Mandarin word or pinyin the learner spoke',
                        },
                      },
                      required: ['vocabId'],
                    },
                  },
                ],
              },
            ],
          },
        };
        this.ws?.send(JSON.stringify(setupMsg));
        this.startMicStreaming();
        this.callbacks.onStatus('live', `Live on ${model}`);
      };

      this.ws.onmessage = async (event) => {
        try {
          const text = event.data instanceof Blob ? await event.data.text() : String(event.data);
          const msg = JSON.parse(text);

          // Handle Gemini Live Tool Calls
          if (msg.toolCall?.functionCalls) {
            const responses = [];
            for (const fc of msg.toolCall.functionCalls) {
              if (fc.name === 'perform_world_action') {
                const vocabId = String(fc.args?.vocabId || '');
                const heard = String(fc.args?.heard || vocabId);
                this.callbacks.onToolAction(vocabId, heard);
                responses.push({
                  id: fc.id,
                  name: fc.name,
                  response: { success: true, unlocked: vocabId },
                });
              }
            }
            if (responses.length && this.ws?.readyState === WebSocket.OPEN) {
              this.ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
            }
          }

          // Handle incoming native 24kHz audio chunks
          const parts = msg.serverContent?.modelTurn?.parts || [];
          for (const part of parts) {
            if (part.inlineData?.data && part.inlineData?.mimeType?.includes('audio')) {
              this.enqueueAudioChunk(part.inlineData.data);
            }
            if (part.text) {
              this.callbacks.onTranscript?.(part.text);
            }
          }
          const said = msg.serverContent?.outputTranscription?.text;
          if (said) this.callbacks.onTranscript?.(said);
        } catch {
          // ignore malformed frame
        }
      };

      this.ws.onerror = () => {
        this.callbacks.onStatus('error', 'Live WebSocket connection error');
        this.disconnect();
      };

      this.ws.onclose = () => {
        this.callbacks.onStatus('disconnected');
        this.cleanupAudio();
      };
    } catch (err) {
      this.callbacks.onStatus('error', err instanceof Error ? err.message : 'Failed to connect');
      this.disconnect();
    }
  }

  /** Send a quick text prompt to the live voice coach (e.g., when walking up to a landmark) */
  public sendContextHint(text: string) {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        clientContent: {
          turns: [{ role: 'user', parts: [{ text }] }],
          turnComplete: true,
        },
      })
    );
  }

  private startMicStreaming() {
    if (!this.mediaStream) return;
    this.inputCtx = new AudioContext({ sampleRate: 16000 });
    const source = this.inputCtx.createMediaStreamSource(this.mediaStream);
    this.processor = this.inputCtx.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (e) => {
      if (this.ws?.readyState !== WebSocket.OPEN) return;
      const inputData = e.inputBuffer.getChannelData(0);

      // Compute RMS volume for live visualizer
      let sum = 0;
      const int16 = new Int16Array(inputData.length);
      for (let i = 0; i < inputData.length; i++) {
        const s = Math.max(-1, Math.min(1, inputData[i]));
        sum += s * s;
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      this.callbacks.onVolume?.(Math.min(1, Math.sqrt(sum / inputData.length) * 6));

      // Encode PCM16 to base64
      const bytes = new Uint8Array(int16.buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);

      this.ws.send(
        JSON.stringify({
          // the Live API's audio input field (it ignores the older mediaChunks)
          realtimeInput: {
            audio: {
              mimeType: 'audio/pcm;rate=16000',
              data: base64,
            },
          },
        })
      );
    };

    source.connect(this.processor);
    this.processor.connect(this.inputCtx.destination);
  }

  private enqueueAudioChunk(base64: string) {
    if (!this.outputCtx) return;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const samples = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) float32[i] = samples[i] / 32768;

    const buffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    const src = this.outputCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.outputCtx.destination);

    const start = Math.max(this.outputCtx.currentTime, this.nextPlayTime);
    src.start(start);
    this.nextPlayTime = start + buffer.duration;
  }

  private cleanupAudio() {
    this.processor?.disconnect();
    this.processor = null;
    this.inputCtx?.close().catch(() => {});
    this.inputCtx = null;
    this.outputCtx?.close().catch(() => {});
    this.outputCtx = null;
    this.mediaStream?.getTracks().forEach((t) => t.stop());
    this.mediaStream = null;
  }

  /** Alias used by App.tsx. */
  public stop() {
    this.disconnect();
  }

  public disconnect() {
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
      this.ws.close();
    }
    this.ws = null;
    this.cleanupAudio();
  }
}
