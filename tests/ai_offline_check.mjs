// AI offline: with the Gemini key out of credit (or invalid), nothing the player sees breaks.
// Server: every Gemini route answers { unavailable: true } fast, a 5-minute breaker stops retries,
// /api/status says aiAvailable:false. Client: no Live Call tile, the NPC says one friendly line (no
// spinner), a spoken attempt is accepted with "Voice check offline", no browser speech synthesis.
//
//   GEMINI_API_KEY=invalid GOOGLE_MAPS_API_KEY= PORT=8106 node dist-server/index.js
//   PORT=8106 node tests/ai_offline_check.mjs
//
// Env: PORT or URL, CHROME (a Chrome binary for puppeteer-core), OUT (screenshots, default tests/out/ai).
// Audio is muted (--mute-audio); the microphone is Chrome's fake device (a tone).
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
  args: ['--mute-audio', '--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1440,900', '--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await page.evaluateOnNewDocument(() => {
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
  ok(/Teacher/.test(phone) && !/Live Call/.test(phone), 'phone: the Live Call app is hidden while the AI is down');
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
} catch (e) {
  ok(false, `crashed: ${e?.stack || e}`);
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
