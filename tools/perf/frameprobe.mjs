// Frame-time and jitter probe. usage: ENGINE=chrome|webkit ZB_URL=... node tools/perf/frameprobe.mjs <scenario...> [--out file.json]
// Scenarios: walk (South Bridge Rd), bus (board, ride standing, walk aisle, get off), drive, crowd.
// Records per frame (inside the engine's own rAF): dt, player / camera / bus positions, the player's clip
// weights, section timings, program / texture / tile counters, heap. Prints a summary per scenario.
import { CHROME, ANGLE, url, loadWebkit } from '../lib/env.mjs';
import fs from 'fs';
const ENGINE = process.env.ENGINE || 'chrome';
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const args = process.argv.slice(2);
const outI = args.indexOf('--out');
const OUT = outI >= 0 ? args[outI + 1] : null;
const scen = args.filter((a, i) => !a.startsWith('--') && (outI < 0 || i !== outI + 1));
const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

let b, p;
if (ENGINE === 'webkit') {
  const webkit = await loadWebkit();
  b = await webkit.launch({ headless: true });
  p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: Number(process.env.DSF || 2) });
  await p.addInitScript(() => {
    if (window.speechSynthesis) window.speechSynthesis.speak = () => {};
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) AC.prototype.resume = function () { return Promise.resolve(); };
    HTMLMediaElement.prototype.play = function () { this.muted = true; return Promise.resolve(); };
    for (const key of ['AudioContext', 'webkitAudioContext']) {
      const AC0 = window[key];
      if (!AC0) continue;
      window[key] = class extends AC0 { constructor(...a) { super(...a); this.suspend?.(); } };
    }
  });
} else {
  const puppeteer = (await import('puppeteer-core')).default;
  b = await puppeteer.launch({ dumpio: !!process.env.DUMPIO, executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
  p = await b.newPage();
  await p.setViewport({ width: 1280, height: 800 });
}
const errs = [];
p.on('error', (e) => console.log('PAGE CRASH', String(e).slice(0, 200)));
p.on('close', () => console.log('PAGE CLOSED'));
p.on('crash', () => console.log('PAGE CRASH (content process)'));
p.on('framenavigated', (f) => { if (f === p.mainFrame?.()) console.log('NAVIGATED', f.url().slice(0, 120)); });
p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message || e).slice(0, 300)));
p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/Failed to load resource|favicon|net::ERR|503|api\/tts/.test(t)) errs.push('CONSOLE ' + t.slice(0, 200)); });
const ev = (js) => p.evaluate(js);
const waitFor = async (js, ms = 90000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(js).catch(() => false)) return true; await W(250); } return false; };
const keyDown = (k) => p.keyboard.down(k);
const keyUp = (k) => p.keyboard.up(k);
const press = (k) => p.keyboard.press(k);
let shotN = 0;
const shot = async (tag) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${String(shotN++).padStart(3, '0')}-${tag}.jpg`, type: 'jpeg', quality: 80 }); };

const t0 = Date.now();
await p.goto(url('skipTitle'), { waitUntil: 'domcontentloaded' });
await waitFor(`!!window.__zb && !!window.__prog`, 120000);
// silence guard (WebKit has no mute flag): the build mutes itself on localhost / under webdriver
if (!(await ev(`navigator.webdriver === true || location.hostname === 'localhost'`))) { console.log('NOT SILENT: abort'); await b.close(); process.exit(2); }
await ev(`window.__skipTitle && window.__skipTitle()`);
await waitFor(`!!document.getElementById('opening-card')`, 90000);
await press('Enter');
await waitFor(`!!window.__zb.gpuReady`, 60000);
await W(4000);
console.log(`[${ENGINE}] up in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('  gpu', JSON.stringify(await ev(`(() => { const z = window.__zb; const gl = z.renderer.getContext(); const dbg = gl.getExtension('WEBGL_debug_renderer_info'); return { r: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '', par: z.renderer.extensions.has('KHR_parallel_shader_compile'), timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'), tier: z.quality.tier, scale: z.quality.scale, dpr: z.renderer.getPixelRatio(), wdpr: devicePixelRatio, nw: z.nativeWalk, nj: z.nativeJog }; })()`)));

// ------------------------------------------------------------------ in-page recorder
await ev(`(() => {
  const z = window.__zb;
  if (window.__rec) return;
  const R = window.__rec = { on: false, f: [], mark: '', sec: {}, lt: [] };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) R.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: false }); } catch (e) {}
  const wrap = (obj, name, key) => {
    const f = obj && obj[name];
    if (typeof f !== 'function') return;
    obj[name] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { R.sec[key] = (R.sec[key] || 0) + performance.now() - t; } };
  };
  for (const n of ['updatePlayer', 'updateVehicle', 'updateEntry', 'updateAmbient', 'updateCamera', 'uploadTileTextures', 'cullClippedTiles', 'applySeatedPoses', 'emitTelemetry', 'updateAdaptiveResolution']) wrap(z, n, n);
  wrap(z.crowd, 'steer', 'crowdSteer');
  wrap(z.crowd, 'rebuild', 'crowdRebuild');
  wrap(z.chaos, 'update', 'chaos');
  wrap(z.life, 'apply', 'life');
  if (z.tiles) wrap(z.tiles, 'update', 'tiles');
  wrap(z.pipeline, 'render', 'render');
  wrap(z.renderer, 'compile', 'compile');
  wrap(z.renderer, 'initTexture', 'initTexture');
  const gl = z.renderer.getContext();
  let texUp = 0, comp = 0;
  for (const n of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'texStorage2D']) { const f = gl[n]; if (f) gl[n] = function (...a) { texUp++; const t = performance.now(); try { return f.apply(this, a); } finally { R.sec.gltex = (R.sec.gltex || 0) + performance.now() - t; } }; }
  { const f = gl.linkProgram; gl.linkProgram = function (...a) { comp++; return f.apply(this, a); }; }
  { const f = gl.getProgramParameter; gl.getProgramParameter = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { R.sec.progParam = (R.sec.progParam || 0) + performance.now() - t; } }; }
  const orig = z.animate;
  let last = 0;
  const v = z.playerPos.clone(), sc = z.playerPos.clone();
  z.animate = function (ts) {
    const t0 = performance.now();
    const t = typeof ts === 'number' ? ts : t0;
    R.sec = {};
    const tx0 = texUp, c0 = comp;
    orig(ts);
    const work = performance.now() - t0;
    if (!R.on) { last = t; return; }
    const pr = z.playerRoot; pr.updateMatrixWorld();
    v.setFromMatrixPosition(pr.matrixWorld);
    sc.copy(v); sc.y += 1.2; sc.project(z.camera);
    const c = z.camera.position;
    const veh = z.activeVehicle?.vehicleState?.group;
    const ride = z.busSys?.ride;
    const bg = ride ? ride.bus.group : null;
    const w = [z.idleAction, z.walkAction, z.runAction].map((a) => a ? +a.getEffectiveWeight().toFixed(3) : -1);
    const heap = performance.memory ? performance.memory.usedJSHeapSize : 0;
    R.f.push({
      t: +t.toFixed(2), dt: +(t - last).toFixed(2), work: +work.toFixed(2), mark: R.mark,
      p: [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)], vis: pr.visible ? 1 : 0,
      c: [+c.x.toFixed(4), +c.y.toFixed(4), +c.z.toFixed(4)],
      s: [+((sc.x + 1) * 640).toFixed(2), +((1 - sc.y) * 400).toFixed(2)],
      veh: veh ? [+veh.position.x.toFixed(4), +veh.position.z.toFixed(4)] : null,
      bus: bg ? [+bg.position.x.toFixed(4), +bg.position.y.toFixed(4), +bg.position.z.toFixed(4), +bg.rotation.y.toFixed(5)] : null,
      rs: ride ? ride.state : null,
      w, loco: z.activeLocoState, spd: +(z.currentMoveSpeed || 0).toFixed(3),
      sec: Object.fromEntries(Object.entries(R.sec).map(([k, x]) => [k, +x.toFixed(2)])),
      lt: +R.lt.filter((x) => x[0] + x[1] > last && x[0] < t0 && !(x[0] >= t0 - 1)).reduce((a, x) => a + x[1], 0).toFixed(1),
      tex: texUp - tx0, prog: comp - c0, heap, tilesLoaded: z.tiles?.stats?.loaded ?? 0, dpr: +z.renderer.getPixelRatio().toFixed(3),
    });
    last = t;
  };
})()`);
const rec = (on, mark) => ev(`(window.__rec.on = ${on}, window.__rec.mark = ${JSON.stringify(mark || '')})`);
const take = async () => { const f = await ev(`(() => { const f = window.__rec.f; window.__rec.f = []; return f; })()`); return f; };

// ------------------------------------------------------------------ analysis
import { analyse } from './analyse.mjs';

// ------------------------------------------------------------------ scenarios
const results = [];
const held = new Set();
const setKeys = async (want) => { for (const k of [...held]) if (!want.includes(k)) { await keyUp(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await keyDown(k); held.add(k); } };

async function walk() {
  // South Bridge Rd from the start: walk, run, turn, stop, walk back (the owner's "walking around")
  await ev(`(() => { const z = window.__zb; z.playerYaw = -0.52; z.camYawOffset = 0; })()`);
  await W(800);
  await rec(true, 'walk');
  await setKeys(['KeyW']); await W(3500); await shot('walk');
  await setKeys(['KeyW', 'ShiftLeft']); await W(2500);
  await setKeys(['KeyW', 'KeyA']); await W(900);
  await setKeys(['KeyW']); await W(1500);
  await setKeys([]); await W(900);
  await setKeys(['KeyW', 'KeyD']); await W(1800);
  await setKeys(['KeyW']); await W(2000);
  await setKeys([]); await W(800);
  await rec(false);
  return take();
}

async function crowd() {
  // the densest knot of people within 120 m: stand off it and walk through
  const at = await ev(`(() => { const z = window.__zb; const P = z.people.map((q) => q.obj.position); const me = z.playerPos; let best = null, bn = -1; for (const a of P) { if (Math.hypot(a.x - me.x, a.z - me.z) > 160) continue; let n = 0; for (const c of P) if (Math.hypot(a.x - c.x, a.z - c.z) < 8) n++; if (n > bn) { bn = n; best = a; } } if (!best) return null; return [best.x, best.z, bn]; })()`);
  if (!at) return [];
  await ev(`window.__prog.tpXZ(${at[0] - 7}, ${at[1]})`);
  await W(2500);
  await ev(`(() => { const z = window.__zb; z.playerYaw = Math.PI / 2; z.camYawOffset = 0; z.cameraInitialized = false; })()`);
  await W(1200);
  await rec(true, 'crowd');
  await setKeys(['KeyW']); await W(3000); await shot('crowd');
  await setKeys(['KeyW', 'KeyA']); await W(1200);
  await setKeys(['KeyW']); await W(2500);
  await setKeys([]); await W(800);
  await setKeys(['KeyW', 'KeyD']); await W(1500);
  await setKeys(['KeyW']); await W(2000);
  await setKeys([]); await W(500);
  await rec(false);
  console.log('  crowd knot', JSON.stringify(at));
  return take();
}

async function drive() {
  const id = await ev(`window.__prog.taxi()`);
  await W(4500);
  const inCar = await ev(`!!window.__zb.activeVehicle`);
  console.log('  drive: car', id, 'in', inCar);
  await rec(true, 'drive');
  await setKeys(['KeyW']); await W(4000); await shot('drive');
  await setKeys(['KeyW', 'KeyA']); await W(1200);
  await setKeys(['KeyW']); await W(3000);
  await setKeys(['KeyW', 'KeyD']); await W(1200);
  await setKeys(['KeyS']); await W(2000);
  await setKeys([]); await W(1000);
  await rec(false);
  const F = await take();
  await press('KeyE'); await W(2500);
  return F;
}

async function bus() {
  const pick = `(() => { const z = window.__zb; const me = z.playerPos; const bs = z.transitBuses.filter((t) => t.type === 'single').sort((a, c) => Math.hypot(a.group.position.x - me.x, a.group.position.z - me.z) - Math.hypot(c.group.position.x - me.x, c.group.position.z - me.z)); const bus = bs[0] || z.transitBuses[0]; z.busSys.debugHold = bus; window.__bus = bus; return bus.type; })()`;
  const ty = await ev(pick);
  for (let i = 0; i < 30; i++) { await W(300); if (await ev(`window.__bus.v < 0.2`)) break; }
  await W(1200);
  // stand a few metres back from the front door, facing it: walk up, then G
  await ev(`(() => { const z = window.__zb; const bus = window.__bus; const g = bus.group; const h = g.rotation.y; const lx = bus.halfWid + 3.2, lz = bus.halfLen - 1.4; const x = g.position.x + lx * Math.cos(h) + lz * Math.sin(h); const zz = g.position.z - lx * Math.sin(h) + lz * Math.cos(h); window.__prog.tpXZ(x, zz); })()`);
  await W(1800);
  await ev(`(() => { const z = window.__zb; const g = window.__bus.group; z.playerYaw = g.rotation.y - Math.PI / 2; z.camYawOffset = 0; z.cameraInitialized = false; })()`);
  await W(800);
  await rec(true, 'approach');
  await setKeys(['KeyW']); await W(500); await setKeys([]); await W(400);
  await shot('bus-approach');
  await rec(true, 'board');
  await press('KeyG');
  await W(1200); await shot('bus-board');
  await W(2400);
  const boarded = await ev(`window.__zb.busSys.debug()`);
  console.log('  bus', ty, 'boarded', JSON.stringify(boarded));
  await ev(`window.__zb.busSys.debugHold = null`);
  await rec(true, 'ride-stand');
  for (let i = 0; i < 25; i++) { await W(300); if (await ev(`window.__bus.v > 3`)) break; }
  await W(2500); await shot('bus-stand');
  await W(3000); await shot('bus-stand2');
  await rec(true, 'ride-aisle');
  await setKeys(['KeyW']); await W(1100); await setKeys([]);
  await W(2500); await shot('bus-aisle');
  await rec(true, 'ride-bell');
  await press('KeyG');
  await W(1500);
  await ev(`window.__zb.busSys.debugHold = window.__bus, 0`);
  for (let i = 0; i < 30; i++) { await W(300); if ((await ev(`window.__zb.busSys.debug().doors`)) > 0.9) break; }
  await rec(true, 'to-door');
  // walk to the exit door by hand: place near it, then step (debugPlace kept as the fallback the gate uses)
  await ev(`(() => { const r = window.__zb.busSys.ride; const d = r.plan.doors[1]; window.__zb.busSys.debugPlace(r.plan.W / 2 - 0.7, (d.z0 + d.z1) / 2, 0); })()`);
  await W(600);
  await rec(true, 'alight');
  await press('KeyF');
  await W(1000); await shot('bus-alight');
  await W(2000); await shot('bus-off');
  const off = await ev(`window.__zb.busSys.debug()`);
  console.log('  off', JSON.stringify(off));
  await ev(`window.__zb.busSys.debugHold = null`);
  await rec(false);
  return take();
}

const FN = { walk, crowd, drive, bus };
const all = {};
for (const s of scen) {
  const F = await FN[s]();
  all[s] = F;
  const r = analyse(s, F);
  results.push(r);
  if (s === 'bus') {
    const marks = [...new Set(F.map((f) => f.mark))];
    for (const m of marks) results.push(analyse(`bus:${m}`, F.filter((f) => f.mark === m)));
  }
  await setKeys([]);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ engine: ENGINE, results, frames: all }));
}
for (const r of results) console.log(JSON.stringify(r));
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ engine: ENGINE, results, frames: all }));
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 5).join(' | ') : 'no page errors');
await b.close();
