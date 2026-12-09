// The hero person photographed in the live game: the real street, the game's own lights, shadows and post chain.
//   npm run build && npm run test:serve          (no maps key, no Gemini, no speech: tools/gates/serve.sh)
//   node tools/people/ingame.mjs [shots.json | set name] [--only a,b]
// A shot file is { "<shot>": { cam: {x, z, h, hdg, pitch, fov}, hero: {ahead, side, face, ...HeroPlace}, night, w, h,
// wait } }. `ahead` / `side` put her that many metres in front of / to the right of the camera; `face` turns her
// to the camera plus that many degrees. Without `hero` the frame is the empty street (the before). Everything else
// is passed to window.__zbHero.place (src/game/people/hero/heroDev.ts). Output: $ZB_OUT/hero/<set>/<shot>.png.
// GFX=low|medium|high picks the tier (default high). No GPU: ZB_SOFTWARE_GL=1 (slow, but the picture is the same).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const setArg = args[0] && !args[0].startsWith('--') ? args[0] : 'ingame';
const file = fs.existsSync(setArg) ? setArg : path.join(here, 'shots', setArg + '.json');
const set = path.basename(file, '.json');
const shots = JSON.parse(fs.readFileSync(file, 'utf8'));
const only = opt('only', '') ? opt('only').split(',') : null;
const OUT = outDir('hero/' + set);
const W = Number(opt('w', 1600)), H = Number(opt('h', 1000));

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 1800000, args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const p = await b.newPage();
await p.setViewport({ width: W, height: H });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 300)); });
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction('!!window.__zb && !!window.__prog && !!window.__zbHero', { timeout: 600000, polling: 1000 });
await new Promise((r) => setTimeout(r, Number(opt('boot', 30000))));
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
let failed = 0;
for (const [name, s] of Object.entries(shots)) {
  if (name.startsWith('_') || (only && !only.includes(name))) continue;
  const t0 = Date.now();
  await p.evaluate((n) => { const z = window.__zb; if ((z.timeOfDay === 'night') !== n) z.toggleTimeOfDay(); }, !!s.night);
  const info = await p.evaluate(async (s) => {
    const z = window.__zb, v = s.cam;
    const a = (v.hdg * Math.PI) / 180, hgt = v.h ?? 1.55;
    window.__view = { x: v.x, z: v.z, a, h: hgt, pitch: ((v.pitch ?? 0) * Math.PI) / 180 };
    z.playerPos.set(v.x, 0.12, v.z); z.cameraInitialized = false; z.playerRoot.visible = false;
    z.updateCamera = () => {
      const V = window.__view; const dx = -Math.sin(V.a), dz = Math.cos(V.a);
      z.playerPos.set(V.x, 0.12, V.z);
      z.camera.fov = v.fov ?? 40; z.camera.updateProjectionMatrix();
      z.camera.position.set(V.x, V.h, V.z);
      z.camera.lookAt(V.x + dx * 10, V.h + Math.tan(V.pitch) * 10, V.z + dz * 10);
      z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
      z.updateSunShadowFollow && z.updateSunShadowFollow();   // the sun's shadow box follows the camera from here
    };
    window.__zbHero.clear();
    if (!s.hero) return null;
    const dx = -Math.sin(a), dz = Math.cos(a);
    const h = { ...s.hero };
    h.x = v.x + dx * (h.ahead ?? 2) + dz * (h.side ?? 0);
    h.z = v.z + dz * (h.ahead ?? 2) - dx * (h.side ?? 0);
    if (h.face !== undefined) h.heading = (Math.atan2(-dx, -dz) * 180) / Math.PI + h.face;
    if (h.look === 'camera') h.lookAt = [v.x, hgt, v.z];
    return { ...(await window.__zbHero.place(h)), x: h.x, z: h.z, heading: h.heading };
  }, s).catch((e) => { failed++; return { error: String(e).slice(0, 300) }; });
  await new Promise((r) => setTimeout(r, s.wait ?? 15000));
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  await p.screenshot({ path: path.join(OUT, name + '.png') });
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log(name, ((Date.now() - t0) / 1000).toFixed(0) + ' s', JSON.stringify(info));
}
console.log(logs.slice(0, 30).join('\n'));
await b.close();
process.exit(failed ? 1 : 0);
