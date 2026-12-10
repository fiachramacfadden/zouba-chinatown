// Browser check for the in-car radio (src/game/radio, src/components/RadioLayer.tsx).
// Needs a GPU machine (the city is WebGL). Runs muted: --mute-audio, and the game silences
// automated browsers itself (main.tsx).
//
//   npm i --no-save puppeteer-core
//   npm run build && PORT=8098 npm start      # or: npx vite --port 8098
//   PORT=8098 CHROME=/path/to/chrome node tests/radio_check.mjs
//
// Optional env: URL (overrides PORT), HEADLESS=0 to watch, OUT=dir for screenshots (default tests/out).
// Covers: no radio on foot (nothing loaded, nothing playing); getting in a car tunes in the last
// station; , and . cycle every station including Off; the audio element follows (source, paused,
// muted); the station is remembered; karaoke lyrics show only while the car is stopped, never
// while driving; volume and mute settings; getting out fades and muffles, then stops.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const PORT = process.env.PORT || 8098;
// ?title: start from the title screen, so ENTER is a real user gesture (as for a player).
const URL = process.env.URL || `http://localhost:${PORT}/?title`;
const CHROME =
  process.env.CHROME ||
  process.env.PUPPETEER_EXECUTABLE_PATH ||
  (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome');
const OUT = process.env.OUT || 'tests/out';
fs.mkdirSync(OUT, { recursive: true });

let fails = 0;
const results = [];
const ok = (cond, msg) => {
  results.push(`${cond ? 'PASS' : 'FAIL'} ${msg}`);
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`);
  if (!cond) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: process.env.HEADLESS === '0' ? false : 'new',
  args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900', '--no-sandbox'],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });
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
const R = () => ev(() => window.__radio?.debug());
const lyricsShown = () => ev(() => !!document.getElementById('karaoke-lyrics'));
const speed = () => ev(() => Math.abs(window.__zb?.activeVehicle?.vehicleState?.speed ?? 0));
const press = async (code) => {
  await page.keyboard.press(code);
  await sleep(350);
};

// Start from a known station so the cycle order is predictable.
await page.evaluateOnNewDocument(() => {
  try {
    localStorage.setItem('zb-radio-station', 'classic');
    localStorage.setItem('zb-radio-volume', '0.7');
    localStorage.setItem('zb-radio-muted', '0');
    localStorage.setItem('zb-radio-lyrics', '0');
  } catch {
    /* ignore */
  }
});
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120_000 });
// ready = the title shows its Start button (it is not rendered while the street is still loading)
await until(() => !!document.querySelector('[data-testid="title-start"]'), 180_000, 'title screen ready');
await page.keyboard.press('Enter');
await until(() => !!(window.__zbTitleGone && window.__prog && window.__radio && window.__zb), 60_000, 'title gone and hooks up');
await sleep(3000);
await ev(() => window.__prog.unlock());
// The course opens with a lesson (first-steps: the teacher's 走 step). While a lesson card is up the radio keeps
// its banner and lyrics back (App.tsx: RadioLayer suppressed), as it should: put the lesson away first, as a
// player stepping into a taxi would.
await ev(() => window.__prog.lessons?.quit?.());
await until(() => !window.__prog.lessons?.state()?.step, 10_000, 'the opening lesson put away');

// ---------------------------------------------------------------- on foot: silence
let r = await R();
ok(r && !r.inCar, 'on foot: not in a car');
ok(r && !r.loaded && r.el === null, `on foot: no radio audio loaded or created (loaded=${r?.loaded}, el=${JSON.stringify(r?.el)})`);
const mediaOnFoot = await ev(() => [...document.querySelectorAll('audio')].filter((a) => !a.paused).length);
ok(mediaOnFoot === 0, 'on foot: no <audio> playing');

// ---------------------------------------------------------------- into a car
await ev(() => window.__prog.tp('car-blue-taxi', 2.5));
await sleep(1000);
await ev(() => window.__prog.taxi());
await until(() => window.__radio.debug().inCar, 10_000, 'in a car');
// The banner shows for about 3 s on getting in, so look for it straight away, before the audio has buffered.
const bannerSeen = await page.waitForSelector('#radio-banner', { timeout: 4000 }).then(() => true, () => false);
await until(() => window.__radio.debug().el?.src && !window.__radio.debug().el.paused, 15_000, 'the radio to start');
r = await R();
ok(r.station === 'classic', `in car: last station tuned in (${r.station})`);
ok(r.loaded && r.item && /\/radio\/.+\.webm$/.test(r.el.src), `in car: audio element streams a station file (${r.el?.src})`);
ok(!r.el.paused, 'in car: audio element playing');
ok(r.el.muted, 'test browser: audio element muted');
ok(bannerSeen, 'in car: station banner shown');
await shot('radio-01-in-car');

// ---------------------------------------------------------------- cycle stations with . and ,
const order = ['karaoke', 'getai', 'lofi', 'off', 'classic'];
for (const want of order) {
  await press('Period');
  await sleep(600);
  r = await R();
  ok(r.station === want, `. cycles to ${want} (${r.station})`);
  if (want === 'off') ok(r.el.paused && r.item === null, 'Off: audio paused, nothing queued');
  else {
    await until((w) => { const d = window.__radio.debug(); return d.station === w && d.el && !d.el.paused; }, 8000, `${want} playing`, want);
    r = await R();
    const st = await ev((w) => window.__radio.stationInfo(w), want);
    const files = [st.jingle.file, ...st.tracks.map((t) => t.file)];
    ok(files.some((f) => r.el.src.endsWith('/' + f)), `${want}: element source belongs to the station (${r.el.src.replace(/^.*\//, '')})`);
  }
}
await press('Comma');
r = await R();
ok(r.station === 'off', `, goes back to off (${r.station})`);
await press('Period');
ok((await ev(() => localStorage.getItem('zb-radio-station'))) === (await R()).station, 'station remembered in localStorage');

// ---------------------------------------------------------------- karaoke: lyrics only when stopped
await ev(() => window.__radio.tune('karaoke'));
// jump the element into a sung part of a karaoke song so a line is current
await until(() => window.__radio.debug().el && !window.__radio.debug().el.paused, 8000, 'karaoke playing');
await until(() => window.__radio.isStopped(), 5000, 'the car to count as stopped');
ok(!(await lyricsShown()), 'karaoke: lyrics hidden until asked for (lyrics off)');
await press('KeyI');
const hasLyricsTrack = await ev(() => Boolean(window.__radio.nowPlaying()?.lyrics));
if (!hasLyricsTrack) {
  // between songs (jingle): wait for the next song
  await until(() => Boolean(window.__radio.nowPlaying()?.lyrics), 15_000, 'a karaoke song');
}
await until(() => !!document.getElementById('karaoke-lyrics'), 5000, 'lyrics while stopped');
ok(await lyricsShown(), 'karaoke: lyrics shown while stopped (I)');
const ly = await ev(() => {
  const el = document.getElementById('karaoke-lyrics');
  return el ? { text: el.innerText.slice(0, 80), ball: !!document.getElementById('karaoke-ball') } : null;
});
results.push(`INFO lyrics: ${JSON.stringify(ly)}`);
await shot('radio-02-karaoke-stopped');

await page.keyboard.down('KeyW');
let shownMoving = 0;
let moving = 0;
for (let i = 0; i < 16; i++) {
  await sleep(300);
  const sp = await speed();
  if (sp > 0.8) {
    moving++;
    if (await lyricsShown()) shownMoving++;
  }
  if (i === 10) await shot('radio-03-karaoke-driving');
}
await page.keyboard.up('KeyW');
ok(moving > 0, `drove off (${moving}/16 samples moving)`);
ok(shownMoving === 0, `driving: no lyrics on screen while moving (${shownMoving}/${moving})`);
r = await R();
ok(r.station === 'karaoke' && !r.el.paused, 'driving: karaoke keeps playing as audio only');
// brake to a stop
await page.keyboard.down('Space');
await page.keyboard.down('KeyS');
await sleep(600);
await page.keyboard.up('KeyS');
await until(() => Math.abs(window.__zb?.activeVehicle?.vehicleState?.speed ?? 9) < 0.3, 15_000, 'the car to stop');
await page.keyboard.up('Space');
await until(() => window.__radio.isStopped(), 4000, 'stopped');
if (await ev(() => Boolean(window.__radio.nowPlaying()?.lyrics))) {
  await until(() => !!document.getElementById('karaoke-lyrics'), 4000, 'lyrics back once stopped');
  ok(await lyricsShown(), 'stopped again: lyrics come back');
}
await press('KeyI');
ok(!(await lyricsShown()), 'I hides the lyrics');

// ---------------------------------------------------------------- volume + mute
await ev(() => window.__radio.setVolume(0.3));
r = await R();
ok(Math.abs(r.volume - 0.3) < 1e-6 && (await ev(() => localStorage.getItem('zb-radio-volume'))) === '0.3', 'volume set and remembered');
await ev(() => window.__radio.setMuted(true));
await sleep(1500);
r = await R();
ok(r.muted && (r.gain === null || r.gain < 0.02), `muted: radio gain at zero (${r.gain})`);
await ev(() => window.__radio.setMuted(false));
await ev(() => window.__radio.setVolume(0.7));

// ---------------------------------------------------------------- out of the car
await ev(() => window.__zb.exitVehicle(true));
await until(() => !window.__radio.debug().inCar, 5000, 'out of the car');
await sleep(1500);
r = await R();
ok(r.fade < 0.7, `out of the car: radio fades down / muffled (${r.fade})`);
ok(!(await lyricsShown()), 'out of the car: no lyrics');
// walk away: teleport well out of earshot
await ev(() => { const p = window.__prog.pos(); return window.__prog.tpXZ((p?.x ?? 0) + 60, (p?.z ?? 0) + 60); });
await until(() => window.__radio.debug().el?.paused, 15_000, 'radio to stop out of earshot');
r = await R();
ok(r.el.paused, 'out of earshot: radio stopped');
await sleep(1500);
ok((await R()).el.paused, 'on foot: radio does not restart by itself');

// ---------------------------------------------------------------- done
const real = errors.filter((e) => !/favicon|net::ERR|404|Failed to load resource|tts/i.test(e));
ok(real.length === 0, `no page errors (${real.slice(0, 3).join(' | ')})`);
fs.writeFileSync(path.join(OUT, 'radio_check.txt'), results.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} FAILED` : 'RADIO CHECK OK');
process.exit(fails ? 1 : 0);
