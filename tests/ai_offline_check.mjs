// AI offline: with the Gemini key out of credit (or invalid), nothing the player sees breaks.
// Server: every Gemini route answers { unavailable: true } fast, a 5-minute breaker stops retries,
// /api/status says aiAvailable:false. Client: no Live Call tile, the NPC says one friendly line (no
// spinner), a spoken attempt is accepted with "Voice check offline", no browser speech synthesis.
//
//   GEMINI_API_KEY=invalid GOOGLE_MAPS_API_KEY= PORT=8106 node dist-server/index.js
//   PORT=8106 node tests/ai_offline_check.mjs
//
// Env: PORT or URL, CHROME (a Chrome binary for puppeteer-core), OUT (screenshots, default tests/out/ai).
// Audio is muted (--mute-audio); the microphone is a voice-like tone generated in the page (test shim).
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8106);
const URL = process.env.URL || `http://localhost:${PORT}`;
const OUT = process.env.OUT || 'tests/out/ai';
fs.mkdirSync(OUT, { recursive: true });

let puppeteer;
try {
  puppeteer = (await import('puppeteer')).default;
} catch {
  puppeteer = (await import('puppeteer-core')).default;
}

let fails = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`);
  if (!cond) fails++;
  return cond;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- server: every Gemini route degrades cleanly and quickly
const post = async (route, body) => {
  const t0 = Date.now();
  const r = await fetch(`${URL}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j, ms: Date.now() - t0 };
};
console.log(`ai offline check · ${URL}`);
const st = await (await fetch(`${URL}/api/status`)).json();
ok(st.aiAvailable === false, `/api/status says aiAvailable:false (${st.aiAvailable}, retry in ${st.aiRetryInSec}s)`);
const routes = [
  ['/api/tts', { text: '你好', pinyin: 'nǐ hǎo' }],
  ['/api/evaluate-speech', { audioBase64: 'AAAA', targetHanzi: '你好', targetPinyin: 'nǐ hǎo' }],
  ['/api/npc-chat', { npcName: 'Uncle Tan', targetWord: { hanzi: '你好' }, knownWords: [] }],
  ['/api/generate-postcard', { zoneName: 'Chinatown' }],
  ['/api/imagine-word', { query: 'durian' }],
  ['/api/live-token', { knownWords: [] }],
];
for (const [route, body] of routes) {
  const r = await post(route, body);
  ok(r.status === 200 && r.j.unavailable === true && r.ms < 1500, `${route}: { unavailable: true } in ${r.ms} ms`);
}
const chat = await post('/api/npc-chat', { npcName: 'Uncle Tan' });
ok(Boolean(chat.j.cn && chat.j.en), `npc-chat still gives one friendly line (${chat.j.cn} / ${chat.j.en})`);

// ---- client
const browser = await puppeteer.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  headless: 'new',
  args: ['--mute-audio', '--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1440,900', '--no-sandbox', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await page.evaluateOnNewDocument(() => {
  // test shim: the microphone is a voice-like tone made in the page (two syllables, pitch dipping then
  // rising, repeating), so a spoken attempt has real sound and reaches the (unavailable) grader
  // the app suspends every AudioContext on local and automated builds (src/main.tsx); keep the
  // browser's own for the mic shim and for the card's level meter (output stays muted: --mute-audio)
  window.__RealAC = window.AudioContext;
  window.__RealResume = window.AudioContext.prototype.resume;
  if (navigator.mediaDevices) {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new window.__RealAC();
      await window.__RealResume.call(ctx).catch(() => undefined);
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const amp = ctx.createGain();
      amp.gain.value = 0;
      const dest = ctx.createMediaStreamDestination();
      osc.connect(lp).connect(amp).connect(dest);
      const t0 = ctx.currentTime;
      for (let k = 0; k < 20; k++) {
        const b = t0 + k * 2;
        osc.frequency.setValueAtTime(220, b);
        osc.frequency.linearRampToValueAtTime(170, b + 0.6);
        osc.frequency.linearRampToValueAtTime(240, b + 1.6);
        for (const [s0, s1] of [[0.1, 0.75], [0.95, 1.7]]) {
          amp.gain.setValueAtTime(0, b + s0);
          amp.gain.linearRampToValueAtTime(0.6, b + s0 + 0.04);
          amp.gain.setValueAtTime(0.6, b + s1 - 0.08);
          amp.gain.linearRampToValueAtTime(0, b + s1);
        }
      }
      osc.start();
      const stream = dest.stream;
      const stop = stream.getTracks()[0].stop.bind(stream.getTracks()[0]);
      stream.getTracks()[0].stop = () => {
        stop();
        osc.stop();
        ctx.close();
      };
      return stream;
    };
  }
  window.__speakCalls = 0;
  window.addEventListener('DOMContentLoaded', () =>
    setTimeout(() => {
      if (typeof speechSynthesis === 'undefined') return;
      const orig = speechSynthesis.speak.bind(speechSynthesis);
      speechSynthesis.speak = (u) => {
        window.__speakCalls++;
        return orig(u);
      };
    }, 0),
  );
});
const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) }).catch(() => undefined);
async function until(fn, ms, what, ...args) {
  const t0 = Date.now();
  for (;;) {
    try {
      const v = await page.evaluate(fn, ...args);
      if (v) return v;
    } catch {
      /* page busy */
    }
    if (Date.now() - t0 > ms) {
      ok(false, `timed out waiting for ${what}`);
      return null;
    }
    await sleep(250);
  }
}
const text = () => ev(() => document.body.innerText);

try {
  await page.goto(`${URL}/?skipTitle`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await until(() => Boolean(window.__ui && window.__prog?.lessons && window.__ai), 120000, 'the UI hooks');
  await until(() => {
    const s = window.__zb?.getLoadState?.();
    return Boolean(s && (s.ready || (s.marks?.people > 0 && s.marks?.cars > 0)));
  }, 400000, 'the city');
  await ev(() => window.__prog.lessons.skipOpening?.());
  await sleep(2000);
  ok(await until(() => window.__ai.state().available === false, 8000, 'the client to learn the AI is down'), 'the client knows the AI is down');

  // the phone: no Live Call tile
  await page.keyboard.press('Tab');
  await sleep(1200);
  await shot('ai-phone');
  const phone = await text();
  const callRow = await page.evaluate(() => Boolean(document.querySelector('#phone [data-app="call"]')));
  const phoneRows = await page.evaluate(() => document.querySelectorAll('#phone [data-app]').length);
  ok(/Teacher/.test(phone) && phoneRows >= 3 && !callRow && !/Live call/i.test(phone), `phone: the Live call app is hidden while the AI is down (${phoneRows} apps listed)`);
  await page.keyboard.press('Escape');
  await sleep(800);
  if (/Street View/.test(await text())) {
    await page.keyboard.press('Tab');
    await sleep(800);
  }

  // a chat moment: walk up to Uncle Tan; he says one friendly line at once
  await ev(() => {
    window.__prog.tpFront?.('npc-uncle-tan');
    return window.__prog.talk('npc-uncle-tan');
  });
  const line = await until(() => /欢迎来到牛车水/.test(document.body.innerText), 5000, 'the NPC line');
  await sleep(500);
  await shot('ai-chat');
  ok(Boolean(line), 'chat: the NPC says one friendly line, no endless spinner');

  // a speaking moment: hold Space, say it, let go: accepted with a small note
  await ev(() => {
    window.AudioContext = window.__RealAC;
    window.AudioContext.prototype.resume = window.__RealResume;
  });
  await page.keyboard.down('Space');
  await sleep(1600);
  await page.keyboard.up('Space');
  const counted = await until(() => /Voice check offline/.test(document.body.innerText), 6000, 'the offline verdict');
  await shot('ai-speak');
  ok(Boolean(counted), 'speaking: the attempt is accepted with "Voice check offline"');
  ok(!/TRY AGAIN/.test(await text()), 'speaking: never "try again" because the checker is down');
  await sleep(2500);
  ok(await ev(() => !/Checking…/.test(document.body.innerText)), 'no "Checking…" left hanging');

  // hearing a word with the voice down: silent, the subtitle stays, no robotic voice
  ok((await ev(() => window.__speakCalls || 0)) === 0, 'no browser speech synthesis (the robotic voice) anywhere');
  ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);

  // ---- the network drops mid-game: one short line that fades, then one more when it is back (src/ui/states.tsx)
  let dialogs = 0;
  page.on('dialog', (d) => {
    dialogs++;
    d.dismiss().catch(() => undefined);
  });
  const note = () =>
    ev(() => {
      const el = document.getElementById('zs-note');
      if (!el) return null;
      const en = el.innerText.replace(/[\u3400-\u9fff]+/g, ' ').split(/\s+/).filter((t) => /[A-Za-z0-9]/.test(t));
      return { kind: el.dataset.kind, words: en.length, lines: Math.round(el.getBoundingClientRect().height) };
    });
  await page.setOfflineMode(true);
  const off = await until(() => document.getElementById('zs-note')?.dataset.kind === 'offline', 4000, 'the offline note');
  const offNote = await note();
  await shot('net-offline');
  ok(Boolean(off) && offNote && offNote.words <= 10 && offNote.lines < 48, `network drop: one short line (${offNote?.words} words, ${offNote?.lines}px tall)`);
  await page.setOfflineMode(false);
  const on = await until(() => document.getElementById('zs-note')?.dataset.kind === 'online', 4000, 'the back-online note');
  ok(Boolean(on), 'network back: says so once');
  ok(await until(() => !document.getElementById('zs-note'), 6000, 'the note to fade'), 'the note takes itself away');

  // ---- the graphics context is lost: a still screen with one line and a reload, gone again if the context returns
  const lose = await ev(() => {
    const cv = document.querySelector('#root canvas');
    const gl = cv && (cv.getContext('webgl2') || cv.getContext('webgl'));
    const ext = gl && gl.getExtension('WEBGL_lose_context');
    if (!ext) return false;
    window.__lose = ext;
    ext.loseContext();
    return true;
  });
  if (lose) {
    const stop = await until(() => Boolean(document.getElementById('zs-stop')), 4000, 'the stop screen');
    await shot('gpu-lost');
    const st = await ev(() => {
      const el = document.getElementById('zs-stop');
      return el ? { words: el.innerText.replace(/[\u3400-\u9fff]+/g, ' ').split(/\s+/).filter((t) => /[A-Za-z]/.test(t)).length, reload: Boolean(el.querySelector('button')), trace: /Error|at \w+ \(|\.js:\d/.test(el.innerText) } : null;
    });
    ok(Boolean(stop) && st && st.reload && st.words <= 12 && !st.trace, `graphics lost: one line and a reload, no error text (${st?.words} words)`);
    await ev(() => window.__lose.restoreContext());
    ok(await until(() => !document.getElementById('zs-stop'), 6000, 'the stop screen to clear'), 'graphics back: the stop screen clears itself');
  } else ok(true, 'graphics-loss check skipped: this GPU has no WEBGL_lose_context');
  ok(dialogs === 0, 'never a browser alert');
} catch (e) {
  ok(false, `crashed: ${e?.stack || e}`);
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
