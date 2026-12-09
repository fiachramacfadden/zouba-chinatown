// Shared helpers for the play-through gates and probes (headless Chrome, muted).
import { CHROME, ANGLE } from './env.mjs';
import puppeteer from 'puppeteer-core';
export const W = (ms) => new Promise((r) => setTimeout(r, ms));
export async function launch(w = 1280, h = 800) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${w},${h}`, '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h });
  const errs = [];
  p.on('error', (e) => console.log('  !! PAGE CRASHED', String(e).slice(0, 200)));
  p.on('framenavigated', (f) => { if (f === p.mainFrame() && p.__nav++) console.log('  !! PAGE NAVIGATED', f.url().slice(0, 160)); });
  p.__nav = 0;
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|net::ERR/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)); });
  return { b, p, errs, ev: (js) => p.evaluate(js) };
}
// In-page: HUD prompt overlap sampler + frame-time logger.
export const SAMPLER = `(() => {
  if (window.__play) return;
  const SEL = ['#vehicle-prompt', '#context-bubble', '#learn-tag', '#head-card', '#inspect-card', '#hud-banner', '#hud-notify', '#hud-head-prompt', '#lesson-card', '#review-card', '#controls-help', '#controls-hint'];
  const P = window.__play = { over: [], dts: [], t0: performance.now(), mark: 'start', marks: [] };
  const vis = (el) => { if (!el) return null; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity < 0.2 || cs.display === 'none') return null; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return null; return r; };
  setInterval(() => {
    const rs = SEL.map((s) => [s, vis(document.querySelector(s))]).filter((x) => x[1]);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i][1], b = rs[j][1];
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 4 && oy > 4) P.over.push({ t: Math.round(performance.now() - P.t0), mark: P.mark, a: rs[i][0], b: rs[j][0], area: Math.round(ox * oy) });
    }
  }, 200);
  let last = performance.now();
  const tick = (now) => { P.dts.push([now - last, P.mark]); last = now; if (P.dts.length > 200000) P.dts.length = 0; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`;
export function frameStats(dts) {
  const v = dts.map((d) => d[0]).filter((x) => x < 2000).sort((a, b) => a - b);
  if (!v.length) return null;
  const pct = (q) => v[Math.min(v.length - 1, Math.floor(q * v.length))];
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  return { n: v.length, fps: +(1000 / mean).toFixed(1), p50: +pct(0.5).toFixed(1), p95: +pct(0.95).toFixed(1), p99: +pct(0.99).toFixed(1), max: +v[v.length - 1].toFixed(1), over50: v.filter((x) => x > 50).length, over100: v.filter((x) => x > 100).length };
}
