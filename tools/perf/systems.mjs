// Per-system frame cost at a fixed pose. usage:
//   ZB_URL=... TIER=high POSE=v04|maxwell|start node tools/perf/systems.mjs [--out f.json] [--hide]
// Measures, after the world has settled:
//   - fps, p95 frame time, the engine loop's CPU time and the render's CPU time (wrapped), GPU time of the
//     whole frame (EXT_disjoint_timer_query_webgl2 when the browser has it)
//   - per system (the scene's top-level groups, sorted into systems by name): draw calls and triangles in
//     the main pass and in the shadow passes, materials, programs, shadow casters
//   - with --hide: the frame cost of each of the biggest groups (hidden for 2.5 s, measured, shown again)
//   - startup: fps for each second from the first frame after the title to 60 s; seconds under 20 fps
//   - GPU-process and page memory (macOS footprint)
// Run through tools/perf/run.sh or withbrowser.sh with ZB_EXCLUSIVE=1: nothing else may be rendering.
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import { execFileSync } from 'child_process';

// RUNS=high:v04,high:maxwell,medium:v04 runs several in one browser (one exclusive slot); else TIER and POSE
const RUNS = (process.env.RUNS || `${process.env.TIER || 'high'}:${process.env.POSE || 'v04'}`).split(',').map((r) => r.split(':'));
const args = process.argv.slice(2);
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
const HIDE = args.includes('--hide');
const CPU = args.includes('--cpu');
const STARTCPU = args.includes('--startcpu');
// --title: start as a player does, through the title screen (startup from its Start press)
const TITLE = args.includes('--title');
const W = (ms) => new Promise((r) => setTimeout(r, ms));
// self and total ms per second of a CDP CPU profile, by function (name file:line:col)
const aggregate = (profile, ms, n = 40) => {
  const byId = new Map(profile.nodes.map((x) => [x.id, x])), dt = new Map();
  for (let i = 0; i < profile.samples.length; i++) dt.set(profile.samples[i], (dt.get(profile.samples[i]) || 0) + (profile.timeDeltas[i] || 0) / 1000);
  const parent = new Map(); for (const x of profile.nodes) for (const c of x.children || []) parent.set(c, x.id);
  const key = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').pop()}:${x.callFrame.lineNumber}:${x.callFrame.columnNumber}`;
  const self = new Map(), tot = new Map();
  for (const [id, t] of dt) { const x = byId.get(id); self.set(key(x), (self.get(key(x)) || 0) + t); const seen = new Set(); for (let q = id; q != null; q = parent.get(q)) { const k = key(byId.get(q)); if (seen.has(k)) continue; seen.add(k); tot.set(k, (tot.get(k) || 0) + t); } }
  const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, t]) => [k, +(t / (ms / 1000)).toFixed(2)]);
  return { selfMsPerSec: top(self), totalMsPerSec: top(tot) };
};

const tree = () => {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,command='], { maxBuffer: 1 << 26 }).toString().trim().split('\n').map((l) => { const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l); return m && { pid: +m[1], ppid: +m[2], cmd: m[3] }; }).filter(Boolean);
  const mine = new Set([process.pid]); let g = true;
  while (g) { g = false; for (const r of rows) if (!mine.has(r.pid) && mine.has(r.ppid)) { mine.add(r.pid); g = true; } }
  return rows.filter((r) => mine.has(r.pid));
};
const fp = (pid) => { try { const t = execFileSync('footprint', ['-p', String(pid)], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); const m = /Footprint:\s*([\d.]+)\s*(KB|MB|GB)/.exec(t); return m ? Math.round(+m[1] * (m[2] === 'GB' ? 1024 : m[2] === 'KB' ? 1 / 1024 : 1)) : null; } catch { return null; } };
const mem = () => { const ps = tree(); const gpu = ps.find((p) => /--type=gpu-process/.test(p.cmd)); const rs = ps.filter((p) => /--type=renderer/.test(p.cmd)).map((p) => fp(p.pid)).filter((x) => x != null); const r = { gpuMB: gpu ? fp(gpu.pid) : null, pageMB: rs.length ? Math.max(...rs) : null }; r.totalMB = (r.gpuMB || 0) + (r.pageMB || 0); return r; };

const POSES = {
  v04: { cam: [52.967, 1.6, 290.645], look: [27.13, 5.378, 275.398], fov: 42.389 },
  // the owner's Maxwell view: at Tian Tian's counter, as tools/ui/audit.mjs 'maxwell'
  maxwell: { order: 'tiantian' },
  start: {},
};

async function runOne(TIER, POSE) {
// a fresh browser for each run: the GPU process's memory is the run's own
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--window-size=1280,800'] });
const res = { tier: TIER, pose: POSE };
const p = await b.newPage();
try {
  await p.setViewport({ width: 1280, height: 800 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  // frame counter from the very first frame of the page
  await p.evaluateOnNewDocument(() => {
    const F = (window.__frames = { t: [] });
    const f = (t) => { F.t.push(t); requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  const t0 = Date.now();
  const ev = (js, ...a) => p.evaluate(js, ...a);
  if (TITLE) {
    // as a player: the title screen, Start as soon as it is offered (ready, or "good enough" after 25 s),
    // then Enter on the opening card; startup is counted from the Start press
    await p.goto(url(`title&tier=${TIER}&gfx=${TIER}`), { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-testid=title-start]', { visible: true, timeout: 200000 });
    res.titleReadyS = +((Date.now() - t0) / 1000).toFixed(1);
    res.loadedAtStart = await ev(() => window.__zb.getLoadState().ready);
    await p.click('[data-testid=title-start]');
    const tp = await ev(() => performance.now());
    await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 120000, polling: 250 }).catch(() => {});
    res.cardAfterS = +((Date.now() - t0) / 1000).toFixed(1);
    await p.keyboard.press('Enter');
    res.tStart = tp;
  } else {
    await p.goto(url(`skipTitle&tier=${TIER}&gfx=${TIER}`), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!window.__zb && !!window.__prog', { timeout: 150000, polling: 250 });
    await ev(() => window.__skipTitle && window.__skipTitle());
    await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 120000, polling: 250 }).catch(() => {});
    res.cardAfterS = +((Date.now() - t0) / 1000).toFixed(1);
    await p.keyboard.press('Enter');
  }
  // startup is measured from here: the opening card is the end of loading, Enter is the start of play
  const tPlay = res.tStart ?? (await ev(() => performance.now()));
  const tEnter = Date.now() - (res.tStart ? Math.round((await ev(() => performance.now())) - res.tStart) : 0);
  let scdp = null;
  if (STARTCPU) { scdp = await p.createCDPSession(); await scdp.send('Profiler.enable'); await scdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await scdp.send('Profiler.start'); }
  const tStartCpu = Date.now();
  await p.waitForFunction('!!window.__zb.gpuReady', { timeout: 120000, polling: 250 }).catch(() => {});
  if (scdp) { await W(Math.max(0, 30000 - (Date.now() - tEnter))); const { profile } = await scdp.send('Profiler.stop'); res.startCpu = aggregate(profile, Date.now() - tStartCpu, 60); }
  // startup: per second for 30 s from Enter
  await W(Math.max(0, 30000 - (Date.now() - tEnter)));
  res.startup = await ev((tp) => {
    const t = window.__frames.t.filter((x) => x >= tp);
    const per = [];
    for (let s = 0; s < 30; s++) per.push(t.filter((x) => x >= tp + s * 1000 && x < tp + (s + 1) * 1000).length);
    // the longest frame in each second as well (a 1 s hitch shows as one frame)
    const worst = [];
    for (let s = 0; s < 30; s++) { const k = t.filter((x) => x >= tp + s * 1000 && x < tp + (s + 1) * 1000); let m = 0; for (let i = 1; i < k.length; i++) m = Math.max(m, k[i] - k[i - 1]); worst.push(Math.round(m)); }
    return { fps: per, worstMs: worst };
  }, tPlay);
  // first second the game draws at all, then the seconds under 20 fps after it
  const first = res.startup.fps.findIndex((x) => x > 0);
  res.startup.under20 = res.startup.fps.slice(first).filter((x) => x < 20).length;

  // pose
  const pose = POSES[POSE];
  if (pose.order) {
    await ev(() => window.__prog.learn('nihao', 'zaijian', 'jifan'));
    await ev((id) => window.__prog.order.tp(id), pose.order);
    await W(14000);
  } else if (pose.cam) {
    await ev((r) => {
      const z = window.__zb; const orig = z.updateCamera.bind(z);
      z.updateCamera = (dt) => { if (!r) return orig(dt);
        z.playerPos.set(r.cam[0], 0.12, r.cam[2]);
        if (z.camera.fov !== r.fov) { z.camera.fov = r.fov; z.camera.updateProjectionMatrix(); }
        z.camera.position.set(...r.cam); z.camera.lookAt(...r.look); z.skyDome && z.skyDome.mesh.position.copy(z.camera.position); z.updateSunShadowFollow && z.updateSunShadowFollow(); };
      z.playerRoot.visible = false;
    }, pose);
    await W(14000);
  } else await W(6000);

  // instruments
  await ev(() => {
    const z = window.__zb, R = z.renderer, gl = R.getContext();
    const S = (window.__sys = { on: false, frames: 0, work: 0, render: 0, gpu: [], dts: [], by: {} });
    const sysOf = (o) => { let q = o, top = o; while (q && q.parent && q.parent !== z.scene) q = q.parent; top = q || o; let n = top.name || top.type; if (!top.name) { let c = o; while (c && !c.name && c !== top) c = c.parent; n = top.type + '~' + (c && c.name ? c.name.replace(/[:\-]?\d+.*$/, '') : (o.material?.name || o.material?.type || '?')); } if (n === 'hero:street' || n === 'heroShopfronts' || n === 'interiors' || n === 'shopRooms') { let c = o; while (c.parent && c.parent !== top) c = c.parent; n = n + '/' + ((c.name || c.type).replace(/[:\-]?\d+.*$/, '')); } return n; };
    const orig = R.renderBufferDirect.bind(R);
    R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (S.on && S.attr) {
        const k = sysOf(object), shadow = camera !== z.camera; // (the shadow maps are drawn from the lights' cameras)
        const e = (S.by[k] ||= { calls: 0, tris: 0, sCalls: 0, sTris: 0, mats: new Set(), progs: new Set(), meshes: new Set() });
        const idx = geometry.index, cnt = group ? group.count : idx ? idx.count : geometry.attributes.position?.count ?? 0;
        const dr = geometry.drawRange.count === Infinity ? cnt : Math.min(cnt, geometry.drawRange.count);
        const inst = object.isInstancedMesh ? object.count : object.isBatchedMesh ? (object._multiDrawCount ?? 1) : 1;
        const tris = object.isBatchedMesh ? (object._multiDrawCounts ? Array.from(object._multiDrawCounts.slice(0, object._multiDrawCount)).reduce((a, x) => a + x, 0) / 3 : dr / 3) : (dr / 3) * inst;
        if (shadow) { e.sCalls++; e.sTris += tris; } else { e.calls++; e.tris += tris; e.mats.add(material.uuid); const pr = R.properties.get(material).currentProgram; if (pr) e.progs.add(pr.id); e.meshes.add(object.uuid); }
      }
      return orig(camera, scene, geometry, material, object, group);
    };
    const wrap = (obj, name, key) => { const f = obj[name].bind(obj); obj[name] = function (...a) { const t = performance.now(); try { return f(...a); } finally { if (S.on) S[key] += performance.now() - t; } }; };
    wrap(z.pipeline, 'render', 'render');
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const pend = [];
    const anim = z.animate.bind(z);
    let last = 0;
    z.animate = function (ts) {
      const t = performance.now();
      let q = null;
      if (S.on && ext && pend.length < 6) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
      try { return anim(ts); } finally {
        if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); pend.push(q); }
        for (let i = pend.length - 1; i >= 0; i--) { const x = pend[i]; if (gl.getQueryParameter(x, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) S.gpu.push(gl.getQueryParameter(x, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(x); pend.splice(i, 1); } }
        if (S.on) { S.frames++; S.work += performance.now() - t; if (last) S.dts.push(t - last); }
        last = t;
      }
    };
    window.__sysGpu = !!ext;
  });
  // attr: attribute each draw to its system (costs a few ms a frame, so the timings come from a pass without it)
  const measure = async (ms, attr = false) => {
    await ev((attr) => { const S = window.__sys; Object.assign(S, { on: true, attr, frames: 0, work: 0, render: 0, gpu: [], dts: [], by: {} }); }, attr);
    await W(ms);
    return ev(() => {
      const S = window.__sys; S.on = false;
      const d = S.dts.slice().sort((a, b) => a - b), n = Math.max(1, S.frames);
      const g = S.gpu.slice().sort((a, b) => a - b);
      const by = {};
      for (const [k, e] of Object.entries(S.by)) by[k] = { calls: +(e.calls / n).toFixed(1), tris: Math.round(e.tris / n), sCalls: +(e.sCalls / n).toFixed(1), sTris: Math.round(e.sTris / n), mats: e.mats.size, progs: e.progs.size, meshes: e.meshes.size };
      return { frames: S.frames, fps: d.length ? +(1000 / (d.reduce((a, x) => a + x, 0) / d.length)).toFixed(1) : 0, p95: d.length ? Math.round(d[Math.floor(d.length * 0.95)]) : 0,
        workMs: +(S.work / n).toFixed(2), renderMs: +(S.render / n).toFixed(2), gpuMs: g.length ? +g[Math.floor(g.length / 2)].toFixed(2) : null, by };
    });
  };
  res.gpuTimer = await ev(() => window.__sysGpu);
  await W(6000); // let the first measured frames settle (programs, uploads) before the base
  // clean: frame times with every instrument off (only the page's own frame log)
  res.clean = await ev(async () => { const t0 = performance.now(); await new Promise((r) => setTimeout(r, 4000)); const t = window.__frames.t.filter((x) => x >= t0); const d = []; for (let i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]); d.sort((a, b) => a - b); return { fps: +(1000 / (d.reduce((a, x) => a + x, 0) / d.length)).toFixed(1), p95: Math.round(d[Math.floor(d.length * 0.95)]) }; });
  res.base = await measure(4000);
  res.base.by = (await measure(3000, true)).by;
  if (CPU) {
    // a CPU profile at the pose: self time by function, and the time under each of a few known entry points
    const cdp = await p.createCDPSession();
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await cdp.send('Profiler.start'); await W(4000);
    const { profile } = await cdp.send('Profiler.stop');
    res.cpu = aggregate(profile, 4000);
  }
  res.scene = await ev(() => {
    const z = window.__zb, R = z.renderer;
    let casters = 0, meshes = 0, castersTop = {};
    z.scene.traverseVisible((o) => { if (!o.isMesh) return; meshes++; if (o.castShadow) { casters++; let q = o; while (q.parent && q.parent !== z.scene) q = q.parent; castersTop[q.name || q.type] = (castersTop[q.name || q.type] || 0) + 1; } });
    return { meshesVisible: meshes, shadowCasters: casters, castersTop, programs: R.info.programs?.length ?? 0, geometries: R.info.memory.geometries, textures: R.info.memory.textures, pixelRatio: R.getPixelRatio(), heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576) };
  });
  Object.assign(res.scene, mem());
  if (HIDE) {
    const tops = Object.entries(res.base.by).map(([k, e]) => [k.split('/')[0], e.calls + e.sCalls]).reduce((m, [k, c]) => m.set(k, (m.get(k) || 0) + c), new Map());
    const list = [...tops].sort((a, b) => b[1] - a[1]).map(([k]) => k).filter((k) => !k.includes('~')).slice(0, 12);
    res.hide = {};
    for (const k of list) {
      await ev((k) => { window.__zb.scene.children.forEach((c) => { if ((c.name || c.type) === k) { c.userData.__wasVis = c.visible; c.visible = false; } }); }, k);
      await W(1500);
      const m = await measure(2500);
      delete m.by;
      res.hide[k] = m;
      await ev((k) => { window.__zb.scene.children.forEach((c) => { if ((c.name || c.type) === k) c.visible = c.userData.__wasVis ?? true; }); }, k);
      await W(800);
    }
  }
  if (HIDE) res.baseAfter = await measure(4000);
  res.errs = errs.slice(0, 5);
} finally { await b.close(); }
return res;
}

function print(res) {

// print
console.log(`clean (no instruments): ${res.clean.fps} fps, p95 ${res.clean.p95} ms`);
const by = Object.entries(res.base.by).sort((a, b) => b[1].calls + b[1].sCalls - (a[1].calls + a[1].sCalls));
console.log(`${res.tier} ${res.pose}: ${res.base.fps} fps, p95 ${res.base.p95} ms, loop ${res.base.workMs} ms (render ${res.base.renderMs}), GPU ${res.base.gpuMs ?? 'n/a'} ms; ${res.scene.programs} programs, ${res.scene.shadowCasters} casters / ${res.scene.meshesVisible} meshes; mem gpu ${res.scene.gpuMB} + page ${res.scene.pageMB} = ${res.scene.totalMB} MB; px ${res.scene.pixelRatio}`);
console.log(`startup${res.titleReadyS != null ? ` (title Start offered at ${res.titleReadyS} s, loaded then: ${res.loadedAtStart})` : ""}: ${res.startup.under20} s under 20 fps; fps ${res.startup.fps.join(' ')}`);
const tot = by.reduce((a, [, e]) => [a[0] + e.calls, a[1] + e.tris, a[2] + e.sCalls, a[3] + e.sTris], [0, 0, 0, 0]);
console.log(`total calls ${tot[0].toFixed(0)} tris ${(tot[1] / 1e6).toFixed(2)}M | shadow calls ${tot[2].toFixed(0)} tris ${(tot[3] / 1e6).toFixed(2)}M`);
for (const [k, e] of by.slice(0, 40)) console.log(`  ${k.padEnd(44).slice(0, 44)} calls ${String(e.calls).padStart(6)} tris ${String(Math.round(e.tris / 1000)).padStart(6)}k | shadow ${String(e.sCalls).padStart(6)} ${String(Math.round(e.sTris / 1000)).padStart(6)}k | mats ${e.mats} progs ${e.progs}`);
if (res.baseAfter) console.log(`base again after the hides: ${res.baseAfter.fps} fps, loop ${res.baseAfter.workMs} ms, render ${res.baseAfter.renderMs} ms, GPU ${res.baseAfter.gpuMs} ms`);
if (res.cpu) { console.log('cpu self ms per s:'); for (const [k, t] of res.cpu.selfMsPerSec.slice(0, 25)) console.log(`  ${t}  ${k}`); console.log('cpu total ms per s:'); for (const [k, t] of res.cpu.totalMsPerSec.slice(0, 40)) console.log(`  ${t}  ${k}`); }
if (res.startCpu) { console.log('startup cpu self ms per s (first 30 s of play):'); for (const [k, t] of res.startCpu.selfMsPerSec.slice(0, 30)) console.log(`  ${t}  ${k}`); console.log('startup cpu total ms per s:'); for (const [k, t] of res.startCpu.totalMsPerSec.slice(0, 60)) console.log(`  ${t}  ${k}`); }
if (res.hide) for (const [k, m] of Object.entries(res.hide)) console.log(`  hide ${k.padEnd(36).slice(0, 36)} -> ${m.fps} fps, loop ${m.workMs} ms, render ${m.renderMs} ms, GPU ${m.gpuMs ?? 'n/a'} ms`);
}

const all = [];
{
  for (const [tier, pose] of RUNS) {
    const res = await runOne(tier, pose);
    print(res);
    all.push(res);
    if (OUT) fs.writeFileSync(OUT, JSON.stringify(RUNS.length > 1 ? all : res, null, 1));
  }
}
