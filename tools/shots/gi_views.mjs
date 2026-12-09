// usage: node tools/shots/gi_views.mjs <out dir> [views.json] [photo samples]
// The baked-GI comparison (docs/render/BAKED_GI.md): for every view, the same fixed camera three ways:
//   <view>_off.png    the live game as shipped (no baked probes)
//   <view>_gi.png     the live game with ?gi=baked
//   <view>_photo.png  path-traced photo mode (taken from the ?gi=off page)
// plus <view>_gionly.png (probe light alone: __pgP.z = 1) and stats.json (frame times, GI memory).
// ONLY=view,view limits the views. GFX=low|medium|high (default high). PHOTO_OPTS='{"scale":0.5}' passes photo-mode tuning (window.__photoOpts). Needs public/gi/*.bin in the build (dist/gi).
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
const [, , outDir, viewsFile, photoSamples] = process.argv;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const views = JSON.parse(fs.readFileSync(viewsFile || path.join(HERE, 'views.gi.json'), 'utf8')).filter((v) => !process.env.ONLY || process.env.ONLY.split(',').includes(v.n));
const SPP = Number(photoSamples || 64);
fs.mkdirSync(outDir, { recursive: true });
const stats = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function session(mode) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 0, args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 800 });
  p.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' || /\[gi\]|\[photo\]/.test(m.text())) console.log(mode, m.type(), m.text().slice(0, 300)); });
  await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}&gi=${mode === 'gi' ? 'baked' : 'off'}`), { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction('!!window.__zb && !!window.__prog', { timeout: 0, polling: 1000 });
  await sleep(Number(process.env.BOOT_WAIT || 20000));
  await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
  for (const v of views) {
    await p.evaluate((n) => { const z = window.__zb; if (z.lightState !== n) z.setTimeOfDay(n); }, v.state || 'day');
    await p.evaluate((v) => {
      const z = window.__zb; const a = (v.hdg * Math.PI) / 180;
      window.__view = { x: v.x, z: v.z, a, h: v.h ?? 1.6, pitch: ((v.pitch ?? 0) * Math.PI) / 180 };
      z.playerPos.set(v.x, 0.12, v.z); z.cameraInitialized = false; z.playerRoot.visible = false;
      z.updateCamera = () => {
        const V = window.__view; const dx = -Math.sin(V.a), dz = Math.cos(V.a);
        z.playerPos.set(V.x, 0.12, V.z);
        z.camera.fov = v.fov ?? 70; z.camera.updateProjectionMatrix();
        z.camera.position.set(V.x, V.h, V.z);
        z.camera.lookAt(V.x + dx * 10, V.h + Math.tan(V.pitch) * 10, V.z + dz * 10);
        z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
        z.updateSunShadowFollow && z.updateSunShadowFollow();
      };
    }, v);
    await sleep(v.wait ?? 15000);
    if (mode === 'gi') {
      // zones stream in over a few frames (slow ones on software GL): wait until they are bound and faded in
      await p.waitForFunction((z) => window.__giProbes && (z ? window.__giProbes.stats.zones.includes(z) : window.__giProbes.stats.zones.length > 0), { timeout: 240000, polling: 1000 }, v.zone || '').catch(() => console.log(v.n, 'zone not bound'));
      await sleep(8000);
      const st = await p.evaluate(() => window.__giProbes && { ...window.__giProbes.stats, tier: window.__giProbes.tier });
      stats[v.n] = { ...(stats[v.n] || {}), gi: st };
      console.log(v.n, 'gi', JSON.stringify(st));
    }
    await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
    await p.screenshot({ path: path.join(outDir, `${v.n}_${mode}.png`) });
    if (mode === 'gi') {
      await p.evaluate(() => (window.__pgP.z = 1));
      await sleep(1500);
      await p.screenshot({ path: path.join(outDir, `${v.n}_gionly.png`) });
      await p.evaluate(() => (window.__pgP.z = 0));
    } else if (SPP > 0) {
      const t0 = Date.now();
      await p.evaluate((o) => { if (o) window.__photoOpts = JSON.parse(o); window.__zb.photoMode(true); }, process.env.PHOTO_OPTS || '');
      await sleep(3000); // let the previous view's stats go
      await p.waitForFunction((n) => { const ph = window.__zb.photo; return ph && ph.phase === 'tracing' && ph.stats && ph.stats.samples >= n; }, { timeout: 0, polling: 2000 }, SPP);
      await sleep(1000);
      await p.screenshot({ path: path.join(outDir, `${v.n}_photo.png`) });
      const ps = await p.evaluate(() => window.__zb.photo.stats);
      stats[v.n] = { ...(stats[v.n] || {}), photo: { ...ps, wallS: Math.round((Date.now() - t0) / 1000) } };
      await p.evaluate(() => window.__zb.photoMode(false));
      await sleep(3000);
    }
    await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
    console.log(mode, v.n, 'done');
  }
  await b.close();
}
for (const m of (process.env.MODES || 'gi,off').split(',')) await session(m);
const sf = path.join(outDir, 'stats.json');
const prev = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : {};
for (const [k, v] of Object.entries(stats)) prev[k] = { ...(prev[k] || {}), ...v };
fs.writeFileSync(sf, JSON.stringify(prev, null, 1));
