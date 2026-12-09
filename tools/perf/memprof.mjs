// Memory breakdown of a running game tab. ENGINE=webkit|chrome ZB_URL=... DSF=2 node tools/perf/memprof.mjs [--walk] [--out f.json]
// In-page: textures (GPU estimate + CPU copy retained), geometry (CPU arrays; GPU ~ same), render targets,
// shadow maps, renderer.info; outside: process RSS (WebKit WebContent / GPU, or Chrome renderer / GPU).
import { CHROME, ANGLE, url, loadWebkit } from '../lib/env.mjs';
import fs from 'fs';
import { execSync } from 'child_process';
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const ENGINE = process.env.ENGINE || 'webkit';
const args = process.argv.slice(2);
const outI = args.indexOf('--out');
const OUT = outI >= 0 ? args[outI + 1] : null;
let b, p, cdp = null;
const throttle = async (rate) => { if (cdp) { await cdp.send('Emulation.setCPUThrottlingRate', { rate }); console.log('cpu throttle', rate); } };
const VW = Number(process.env.VW || 1280), VH = Number(process.env.VH || 800);
const THROTTLE = Number(process.env.THROTTLE || 1);
const TIER = process.env.TIER || 'medium'; // pinned: auto-adjust would move mid-run under machine load
if (ENGINE === 'webkit') {
  const webkit = await loadWebkit();
  b = await webkit.launch({ headless: true });
  p = await b.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: Number(process.env.DSF || 2) });
  await p.addInitScript(() => {
    if (window.speechSynthesis) window.speechSynthesis.speak = () => {};
    HTMLMediaElement.prototype.play = function () { this.muted = true; return Promise.resolve(); };
    for (const key of ['AudioContext', 'webkitAudioContext']) {
      const AC0 = window[key];
      if (!AC0) continue;
      AC0.prototype.resume = function () { return Promise.resolve(); };
      window[key] = class extends AC0 { constructor(...a) { super(...a); this.suspend?.(); } };
    }
  });
  p.on('crash', () => console.log('PAGE CRASH'));
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) console.log('NAV', f.url(), (performance.now()/1000).toFixed(1)); });
  p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' || /\[mem\]/.test(m.text())) console.log('CONSOLE', m.type(), m.text().slice(0, 300)); });
} else {
  const puppeteer = (await import('puppeteer-core')).default;
  b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 280000, args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800', '--enable-precise-memory-info'] });
  p = await b.newPage();
  await p.setViewport({ width: VW, height: VH, deviceScaleFactor: Number(process.env.DSF || 1) });
  if (THROTTLE > 1) cdp = await p.createCDPSession();
}
const ev = (js) => p.evaluate(js);
const waitFor = async (js, ms = 90000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(js).catch(() => false)) return true; await W(250); } return false; };
const rss = () => {
  try {
    const lines = execSync(`ps -eo pid,ppid,rss,command`).toString().split('\n');
    const me = b.process?.()?.pid;
    const out = {};
    for (const l of lines) {
      const m = l.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/);
      if (!m) continue;
      const cmd = m[4];
      let k = null;
      if (ENGINE === 'webkit') {
        if (/WebKit\.WebContent\.Development/.test(cmd)) k = 'WebContent';
        else if (/WebKit\.GPU\.Development/.test(cmd)) k = 'GPU';
      } else if (me && (+m[2] === me || +m[1] === me)) {
        if (/--type=renderer/.test(cmd) && !/extension/.test(cmd)) k = 'renderer';
        else if (/--type=gpu-process/.test(cmd)) k = 'GPU';
      }
      if (k) out[k] = Math.max(out[k] || 0, Math.round(+m[3] / 1024));
    }
    return out;
  } catch { return {}; }
};
// macOS phys_footprint (what memory pressure sees, GPU allocations included) and its top categories
const toMB = (v, u) => +v * ({ B: 1 / 1048576, KB: 1 / 1024, MB: 1, GB: 1024 }[u] || 1);
const footprints = () => {
  const out = {};
  try {
    const lines = execSync(`ps -eo pid,command`).toString().split('\n');
    const me = b.process?.()?.pid;
    // Chrome: only this browser's own processes (other Chromes may share the machine)
    const kids = new Set();
    if (me) { const pp = execSync(`ps -eo pid,ppid`).toString().split('\n').map((l) => l.trim().split(/\s+/).map(Number)); const q = [me]; while (q.length) { const x = q.pop(); for (const [a, c] of pp) if (c === x && !kids.has(a)) { kids.add(a); q.push(a); } } }
    for (const l of lines) {
      const m = l.trim().match(/^(\d+)\s+(.*)$/);
      if (!m) continue;
      let k = null;
      if (ENGINE === 'webkit') {
        if (/WebKit\.WebContent\.Development/.test(m[2])) k = 'WebContent';
        else if (/WebKit\.GPU\.Development/.test(m[2])) k = 'GPU';
      } else if (!kids.has(+m[1])) continue;
      else if (/--type=renderer/.test(m[2]) && !/extension/.test(m[2])) k = 'renderer';
      else if (/--type=gpu-process/.test(m[2])) k = 'GPU';
      if (!k) continue;
      const txt = execSync(`footprint ${m[1]} 2>/dev/null || true`).toString();
      const f = txt.match(/Footprint:\s+([\d.]+)\s+(B|KB|MB|GB)/);
      const cats = [];
      for (const row of txt.split('\n')) {
        const r = row.match(/^\s*([\d.]+)\s+(B|KB|MB|GB)\s+([\d.]+)\s+(B|KB|MB|GB)\s+([\d.]+)\s+(B|KB|MB|GB)\s+(\d+)\s+(.+)$/);
        if (r) cats.push([Math.round(toMB(r[1], r[2])), r[8].trim()]);
      }
      cats.sort((a, c) => c[0] - a[0]);
      const mb = f ? Math.round(toMB(f[1], f[2])) : null;
      if (out[k] && (out[k].footprintMB ?? 0) >= (mb ?? 0)) continue;
      out[k] = { footprintMB: mb, top: cats.slice(0, 8).map((c) => `${c[0]}MB ${c[1]}`) };
    }
  } catch (e) { out.err = String(e).slice(0, 100); }
  return out;
};
const BREAK = fs.readFileSync(new URL('./membreak.js', import.meta.url), 'utf8');
await p.goto(url(`skipTitle&tier=${TIER}&gfx=${TIER}${process.env.ZB_QUERY ? "&" + process.env.ZB_QUERY : ""}`), { waitUntil: 'domcontentloaded' });
await waitFor(`!!window.__zb && !!window.__prog`, 120000);
if (!(await ev(`navigator.webdriver === true || location.hostname === 'localhost'`))) { console.log('NOT SILENT'); await b.close(); process.exit(2); }
await ev(`window.__skipTitle && window.__skipTitle()`);
await waitFor(`!!document.getElementById('opening-card')`, 90000);
await p.keyboard.press('Enter');
await waitFor(`!!window.__zb.gpuReady`, 60000);
// the whole street built and the GPU warm-up done (it releases the page copies of static textures); slow
// machines and software GL take minutes (ZB_BUILD_WAIT ms, default 5 min): a sample before that measures half a city
const built = await waitFor(`(() => { const m = window.__zb.getLoadState?.().marks || {}; return !!(m.world && m.people && m.cars && m.batched && m.warm); })()`, Number(process.env.ZB_BUILD_WAIT || 300000));
if (!built) console.log('WARN street not fully built before the sample', await ev(`JSON.stringify(window.__zb.getLoadState?.().marks)`));
await W(8000);
if (process.env.VIEW) {
  // pinned hero view, as the WebGPU comparison: [x, z, heading deg, eye m], quality frozen at the tier
  const [x, z, h, y] = JSON.parse(process.env.VIEW);
  await ev(`(() => { const zb = window.__zb; const a = ${h} * Math.PI / 180; zb.quality.frozen = true; zb.playerRoot.visible = false; zb.playerPos.set(${x}, 0.12, ${z}); zb.cameraInitialized = false;
    zb.updateCamera = () => { const dx = -Math.sin(a), dz = Math.cos(a); zb.playerPos.set(${x}, 0.12, ${z}); zb.camera.position.set(${x}, ${y}, ${z}); zb.camera.lookAt(${x} + dx * 10, ${y} + 0.35, ${z} + dz * 10); }; return 1; })()`);
  await W(12000);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  if (process.env.FRAMES) {
    // frame times at the pinned view (rAF deltas over FRAMES seconds); on SwiftShader these are CPU
    // rasterisation times, useful only to compare two builds on the same machine
    const secs = Number(process.env.FRAMES) || 10;
    const ft = await ev(`new Promise((res) => { const f = []; let last = 0; const t0 = performance.now(); const tick = (t) => { if (last) f.push(t - last); last = t; if (t - t0 < ${secs * 1000}) requestAnimationFrame(tick); else { f.sort((a, b) => a - b); const q = (x) => f[Math.min(f.length - 1, Math.floor(x * f.length))]; res({ n: f.length, p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), mean: +(f.reduce((a, b) => a + b, 0) / f.length).toFixed(1) }); } }; requestAnimationFrame(tick); })`);
    console.log('frames-at-view', JSON.stringify(ft));
    globalThis.__viewFrames = ft;
  }
}
const res = { engine: ENGINE, samples: [], viewFrames: globalThis.__viewFrames ?? null, query: process.env.ZB_QUERY ?? '' };
const sample = async (tag) => {
  const r = rss();
  const fp = footprints();
  const inPage = await ev(BREAK);
  // draw calls and triangles over one whole frame (every pass: shadow, scene, post)
  inPage.frameStats = await ev(`new Promise((res) => requestAnimationFrame(() => { const i = window.__zb.renderer.info; const was = i.autoReset; i.autoReset = false; i.reset(); requestAnimationFrame(() => { const r = { calls: i.render.calls, triangles: i.render.triangles, frame: i.render.frame }; i.autoReset = was; res(r); }); }))`);
  console.log('frame', JSON.stringify(inPage.frameStats));
  res.samples.push({ tag, rss: r, fp, ...inPage });
  console.log(`== ${tag} rss ${JSON.stringify(r)} footprint ${JSON.stringify(fp)}`);
  console.log(JSON.stringify(inPage.summary, null, 0));
};
await sample('idle');
if (args.includes('--drac')) {
  const n = await ev(`(() => { const l = window.__zb.dracoLoader; const n = l.workerPool.length; const ids = l.workerNextTaskID; for (const w of l.workerPool) w.terminate(); l.workerPool.length = 0; return n + ' workers, ' + ids + ' tasks'; })()`);
  console.log('draco terminated', n);
  await W(4000);
  await sample('draco-off');
}
if (args.includes('--walk')) {
  // frame times over the walk (rAF timestamps), plus the tier the game settled on
  await throttle(THROTTLE); // the walk only: the memory walks below would crawl under it
  await ev(`(() => { const f = window.__mpFrames = []; let last = -1; const tick = (t) => { if (last >= 0) f.push(t - last); last = t; if (!window.__mpStop) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return 0; })()`);
  await p.keyboard.down('KeyW'); await W(6000); await p.keyboard.down('ShiftLeft'); await W(6000); await p.keyboard.up('ShiftLeft');
  await p.keyboard.down('KeyA'); await W(3000); await p.keyboard.up('KeyA'); await W(5000); await p.keyboard.up('KeyW');
  await W(3000);
  const ft = await ev(`(() => { window.__mpStop = true; const f = window.__mpFrames.slice().sort((a, b) => a - b); const q = (x) => f[Math.min(f.length - 1, Math.floor(x * f.length))]; const sum = f.reduce((a, b) => a + b, 0); return { n: f.length, fps: +(1000 * f.length / sum).toFixed(1), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1), over33: f.filter((x) => x > 33.4).length, tier: window.__zb.quality?.tier, scale: window.__zb.quality?.scale, dpr: window.__zb.renderer.getPixelRatio() }; })()`);
  await throttle(1);
  console.log('frames', JSON.stringify(ft));
  res.frames = ft;
  await sample('after-walk');
}
if (OUT) fs.writeFileSync(OUT, JSON.stringify(res));
await b.close();
