// Draw calls, triangles, GPU memory and frame times at a fixed start, then over a scripted walk.
// ZB_URL=... TIER=low|medium|high THROTTLE=4 START=order:kopitiam-124|spot:landmark-pagoda|xz:x,z HEAD=deg OUT=f.json node tools/perf/walkperf.mjs
// Headless Chrome, muted. The walk is real key input (W, then Shift+W), so collision, camera and streaming all run.
import { CHROME, ANGLE, url, BASE } from '../lib/env.mjs';
import fs from 'fs';
import { execSync } from 'child_process';
import puppeteer from 'puppeteer-core';
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const TIER = process.env.TIER || 'medium', THROTTLE = Number(process.env.THROTTLE || 1);
const START = process.env.START || 'order:kopitiam-124', OUT = process.env.OUT;
const VW = Number(process.env.VW || 1280), VH = Number(process.env.VH || 720);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 280000, args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${VW},${VH}`, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const p = await b.newPage();
await p.setViewport({ width: VW, height: VH, deviceScaleFactor: 1 });
const cdp = await p.createCDPSession();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 200)));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|net::ERR/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)); });
const ev = (js) => p.evaluate(js);
const waitFor = async (js, ms = 90000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(js).catch(() => false)) return true; await W(250); } return false; };
const BREAK = fs.readFileSync(new URL('./membreak.js', import.meta.url), 'utf8');
await p.goto(url(`skipTitle&tier=${TIER}&gfx=${TIER}${process.env.Q || ''}`), { waitUntil: 'domcontentloaded' });
await waitFor(`!!window.__zb && !!window.__prog`, 120000);
await ev(`window.__skipTitle && window.__skipTitle()`);
const T0 = Date.now();
const lap = (m) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
// the teacher's opening card (if it comes): OK it; do not wait a minute for one that will not come
const card = await waitFor(`!!document.getElementById('opening-card')`, 20000);
lap('opening card ' + (card ? 'shown' : 'not shown'));
await p.keyboard.press('Enter');
await waitFor(`!!window.__zb.gpuReady`, 60000);
lap('gpu ready');
await W(8000);
const [kind, arg] = START.split(/:(.*)/);
if (kind === 'order') await ev(`window.__prog.order.tp('${arg}')`);
else if (kind === 'spot') await ev(`window.__prog.tp('${arg}')`);
else { const [x, z] = arg.split(',').map(Number); await ev(`window.__prog.tpXZ(${x}, ${z})`); }
await W(3000);
// Which way to walk: HEAD=street turns a quarter turn from the way order.tp left the camera (it faces the shop, so
// that is along the street); TOWARD=<spot id> faces another landmark (Pagoda St runs from the MRT end to Sri Mariamman).
let yaw = null;
if (process.env.HEAD === 'street') yaw = await ev(`(() => { const c = window.__zb.camera; const d = new c.position.constructor(); c.getWorldDirection(d); return Math.atan2(d.z, -d.x); })()`);
else if (process.env.TOWARD) yaw = await ev(`(() => { const z = window.__zb; const t = z.spotXZ('${process.env.TOWARD}'); return t ? Math.atan2(t.x - z.playerPos.x, t.z - z.playerPos.z) : null; })()`);
else if (process.env.HEAD !== undefined) yaw = Number(process.env.HEAD) * Math.PI / 180;
if (yaw !== null) await ev(`(() => { const z = window.__zb; z.playerYaw = ${yaw}; z.camYawOffset = 0; z.camPitchOffset = 0; z.cameraInitialized = false; })()`);
console.log('yaw', yaw);
await W(9000); // rooms build, people arrive, textures upload
const gpuFootprint = () => {
  try {
    const me = b.process()?.pid;
    for (const l of execSync('ps -eo pid,ppid,command').toString().split('\n')) {
      const m = l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
      if (m && +m[2] === me && /--type=gpu-process/.test(m[3])) {
        const f = execSync(`footprint ${m[1]} 2>/dev/null || true`).toString().match(/Footprint:\s+([\d.]+)\s+(B|KB|MB|GB)/);
        if (f) return Math.round(+f[1] * ({ B: 1 / 1048576, KB: 1 / 1024, MB: 1, GB: 1024 })[f[2]]);
      }
    }
  } catch { /* no footprint tool */ }
  return null;
};
const sample = async (tag) => {
  const frame = await ev(`new Promise((res) => requestAnimationFrame(() => { const i = window.__zb.renderer.info; const was = i.autoReset; i.autoReset = false; i.reset(); requestAnimationFrame(() => { const r = { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : null }; i.autoReset = was; res(r); }); }))`);
  const mem = (await ev(BREAK).catch(() => null))?.summary ?? null;
  const rooms = await ev(`window.__zbRooms ? (() => { const d = window.__zbRooms.debug(); return { rooms: d.rooms, states: d.states, built: d.built, people: d.people, tris: d.tris, calls: d.calls }; })() : null`);
  const pos = await ev(`(() => { const z = window.__zb; return [+z.playerPos.x.toFixed(1), +z.playerPos.z.toFixed(1)]; })()`);
  const s = { tag, pos, frame, mem, gpuProcMB: gpuFootprint(), rooms, people: await ev(`(window.__zb.people || []).filter((q) => q.obj.visible).length`) };
  console.log(JSON.stringify(s));
  return s;
};
const res = { url: BASE, tier: TIER, throttle: THROTTLE, start: START, samples: [] };
lap('settled');
res.samples.push(await sample('start'));
lap('sampled');
// the walk, under CPU throttling
if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
await ev(`(() => { const f = window.__mpFrames = []; window.__mpStop = false; let last = -1; const tick = (t) => { if (last >= 0) f.push(t - last); last = t; if (!window.__mpStop) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return 0; })()`);
await W(4000); // standing at the start, looking at the shops
await p.keyboard.down('KeyW'); await W(7000);
await p.keyboard.down('ShiftLeft'); await W(6000); await p.keyboard.up('ShiftLeft');
await p.keyboard.up('KeyW'); await W(2000);
res.frames = await ev(`(() => { window.__mpStop = true; const f = window.__mpFrames.slice().sort((a, b) => a - b); const q = (x) => f[Math.min(f.length - 1, Math.floor(x * f.length))]; const sum = f.reduce((a, b) => a + b, 0); return { n: f.length, fps: +(1000 * f.length / sum).toFixed(1), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1), max: +f[f.length - 1].toFixed(1), over33: f.filter((x) => x > 33.4).length, over50: f.filter((x) => x > 50).length }; })()`);
if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
console.log('frames', JSON.stringify(res.frames));
await W(1500);
res.samples.push(await sample('after-walk'));
res.errs = errs.slice(0, 10);
if (errs.length) console.log('ERRS', errs.slice(0, 6).join('\n'));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
await b.close();
