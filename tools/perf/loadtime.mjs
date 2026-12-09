// usage: ZB_URL=... node tools/perf/loadtime.mjs tag  -> time to title "ready", engine marks, long tasks, tiles at ready, then screenshot 300ms after Start
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const tag = process.argv[2] || 'run';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.evaluateOnNewDocument(() => {
  window.__lt = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });
});
let bytes = 0; p.on('response', async r => { const l = +(r.headers()['content-length'] || 0); bytes += l; });
const t0 = Date.now();
await p.goto(url('title'), { waitUntil: 'domcontentloaded' });
const dcl = Date.now() - t0;
let readyAt = 0, last = '';
for (let i = 0; i < 300; i++) {
  const st = await p.evaluate(() => ({ txt: /press enter/i.test(document.body.innerText) , label: document.querySelector('.zbt-load-row span')?.textContent || '', zb: !!window.__zb }));
  if (st.label !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', st.label); last = st.label; }
  if (st.txt) { readyAt = Date.now() - t0; break; }
  await new Promise(r => setTimeout(r, 100));
}
const info = await p.evaluate(() => { const z = window.__zb; const s = z.tiles?.stats || {}; return { marks: z.getLoadState?.().marks, tiles: { loaded: s.loaded, queued: s.queued, downloading: s.downloading, parsing: s.parsing }, longTasks: window.__lt.filter(x => x[1] > 100), ltTotal: window.__lt.reduce((a, x) => a + x[1], 0), ltMax: Math.max(0, ...window.__lt.map(x => x[1])) }; });
await p.keyboard.press('Enter'); await new Promise(r => setTimeout(r, 1200));
const shot = `${outDir('perf/loadtime')}/load_${tag}.png`;
await p.screenshot({ path: shot });
// Hitches in the first 3 s of play: frames > 50 ms
const hitch = await p.evaluate(() => new Promise(res => { const t = []; let last = performance.now(); const t0 = last; const f = () => { const n = performance.now(); t.push(n - last); last = n; if (n - t0 < 3000) requestAnimationFrame(f); else res({ frames: t.length, over50: t.filter(x => x > 50).length, max: Math.round(Math.max(...t)) }); }; requestAnimationFrame(f); }));
console.log(JSON.stringify({ tag, dcl, readyAt, ...info, hitch, MBtransferred: +(bytes / 1e6).toFixed(1), errs: errs.slice(0, 3) }));
await b.close();
