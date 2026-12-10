// Bakes the game's static canvas atlases (shop signs, shopfronts...) to KTX2.
//
//   npm run build && npm run textures:bake
//
// Starts the built game on a free local port (no API keys), opens it in headless Chrome with
// ?bake=1, saves every canvas made with atlasCanvas() (src/game/ktx.ts), encodes each per tier and
// records them in tools/textures/baked.json under this source tree's key (bakekey.mjs). Run
// `npm run build` again afterwards so the manifest picks them up. A bake is tied to the exact
// state of src/: after any change the game paints its own canvases again until this is re-run.
//
// The atlases are painted with this machine's fonts (the game's look is defined on macOS: PingFang,
// Songti, Kaiti), so bake on a Mac. It cannot run in the deploy build; its outputs
// (public/baked/*.ktx2 and baked.json) are committed.
//
// Needs puppeteer-core (`npm i --no-save puppeteer-core`), Chrome (CHROME=/path/to/chrome) and the
// native Basis Universal encoder (`brew install basis_universal`).
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bakeKey } from './bakekey.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'public/baked');
const TMP = path.join(HERE, '.bake');
const INDEX = path.join(HERE, 'baked.json');
const ENCODER = 'basisu-native/1';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// How each atlas is encoded. Text and line art: UASTC. `floor`: smallest long side on the low tier.
const DEFAULT = { kind: 'color', mode: 'uastc', rdo: 3, flipY: true, low: 0.5, floor: 1024 };
const RULES = {
  // the far sign atlas (src/game/signs/layer.ts): raw texels of a DataTexture, row 0 at the bottom (as the car paint)
  'signs-far-2048x2048': { flipY: false },
  'signs-far-1024x2048': { flipY: false },
};

const key = bakeKey();
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const W = (ms) => new Promise((r) => setTimeout(r, ms));

// --rekey: keep the existing bake and stamp it with the current tree's key, without painting anything.
// Only when the change since the bake cannot have touched what is painted (a comment, an unrelated file).
if (process.argv.includes('--rekey')) {
  const idx = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
  idx.key = key;
  for (const [url, e] of Object.entries(idx.entries)) if (e.b !== 'content') e.b = key; // content-keyed entries hold for any tree
  fs.writeFileSync(INDEX, JSON.stringify(idx, null, 1) + '\n');
  console.log(`bake: ${Object.keys(idx.entries).length} atlases re-keyed to ${key} (nothing was re-painted)`);
  process.exit(0);
}
if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) { console.error('bake: run "npm run build" first'); process.exit(1); }
const port = await freePort();
const server = spawn(process.execPath, ['dist-server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), GOOGLE_MAPS_API_KEY: '', GEMINI_API_KEY: '', ZB_NO_TTS: '1' }, stdio: 'ignore' });
let browser;
const done = async (code) => { try { await browser?.close(); } catch {} server.kill(); process.exit(code); };
try {
  await W(2500);
  fs.mkdirSync(TMP, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  const prev = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : { entries: {} };
  const entries = {};
  const entriesByName = {};
  const jobs = [];
  const sharp = (await import('sharp')).default;
  // Named atlases (atlasCanvas) are captured on the first tier. Content-keyed canvases (canvasBake.ts,
  // names starting with "h") are captured on every tier listed, since a tier can paint some canvases
  // differently, and at a few places, since some parts of the town are built only when the camera is near.
  // Safari lays text out a little differently, so a canvas with text in it hashes differently there:
  // WebKit gets its own pass for the content-keyed canvases (BAKE_ENGINES=chrome,webkit, the default).
  const TIERS = (process.env.BAKE_TIERS || 'high,low').split(',');
  const ENGINES = (process.env.BAKE_ENGINES || 'chrome,webkit').split(',');
  for (const engine of ENGINES) {
  if (engine === 'webkit') {
    const { webkit } = await import('playwright-core');
    browser = await webkit.launch({ headless: true });
  } else {
    const puppeteer = (await import('puppeteer-core')).default;
    browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
  }
  for (const tier of TIERS) {
  const page = await browser.newPage();
  if (engine === 'webkit') {
    await page.setViewportSize({ width: 1280, height: 800 });
    // no sound from a headless WebKit run
    await page.addInitScript('for (const k of ["AudioContext", "webkitAudioContext"]) { const C = window[k]; if (C) window[k] = class extends C { constructor(o) { super(o); this.suspend(); } resume() { return Promise.resolve(); } }; }');
  } else await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`http://localhost:${port}/?skipTitle&bake=1&tier=${tier}&gfx=${tier}`, { waitUntil: 'domcontentloaded' });
  const waitFor = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(js).catch(() => false)) return true; await W(300); } return false; };
  if (!(await waitFor('!!window.__zb && !!window.__zb.gpuReady', 180000))) throw new Error('the game did not come up');
  await W(3000);
  // walk the camera past the places built on demand (walk-in rooms, Maxwell's inside), then back
  const doors = await page.evaluate('(window.__interiors?.debug?.() || []).map((r) => r.door).filter(Boolean).map((d) => [d.x, d.z])').catch(() => []);
  for (const [x, z] of [...doors, [-60, 222], [-9.5, 4.5]]) {
    await page.evaluate(`(() => { const zb = window.__zb; zb.playerPos.set(${x}, 0.12, ${z}); zb.camera.position.set(${x}, 2.5, ${z}); zb.updateCamera = () => { zb.playerPos.set(${x}, 0.12, ${z}); zb.camera.position.set(${x}, 2.5, ${z}); }; })()`);
    await W(2500);
  }
  await page.evaluate('window.__zb.releaseStaticTextureCopies && window.__zb.releaseStaticTextureCopies()').catch(() => {});
  await W(1000);
  const names = (await page.evaluate('Object.keys(window.__zbBake || {})')).filter((n) => !(n in entriesByName) && ((tier === TIERS[0] && engine === ENGINES[0]) || n.startsWith('h')));
  // raw texels keyed by their content (car body bakes: carBody.bakeKeys), d<hash>-<w>x<h>-n<c|d>
  const dataNames = (await page.evaluate('Object.keys(window.__zbBakeData || {})')).filter((n) => !(n in entriesByName) && !names.includes(n));
  console.log(`bake: key ${key}, ${engine} ${tier}: ${names.length} canvases, ${dataNames.length} data textures`);
  for (const name of [...names, ...dataNames]) {
    const isData = dataNames.includes(name);
    const size = await page.evaluate(isData ? `(() => { const d = window.__zbBakeData[${JSON.stringify(name)}]; return [d.w, d.h]; })()` : `(() => { const c = window.__zbBake[${JSON.stringify(name)}]; return [c.width, c.height]; })()`);
    if (!size[0] || !size[1]) { console.warn(`bake: ${name} was released before it could be read, skipped`); continue; }
    // PNG (canvases) or raw RGBA texels (data) out of the page in 4 MB base64 pieces
    const len = await page.evaluate(isData
      ? `(() => { const d = window.__zbBakeData[${JSON.stringify(name)}]; window.__zbBakeBuf = new Uint8Array(d.data.buffer, d.data.byteOffset, d.data.byteLength); return d.data.byteLength; })()`
      : `(async () => { const c = window.__zbBake[${JSON.stringify(name)}]; const b = await new Promise((r) => c.toBlob(r, 'image/png')); const u = new Uint8Array(await b.arrayBuffer()); window.__zbBakeBuf = u; return u.length; })()`);
    const parts = [];
    for (let o = 0; o < len; o += 3 << 20) parts.push(Buffer.from(await page.evaluate(`(() => { const u = window.__zbBakeBuf.subarray(${o}, ${o} + (3 << 20)); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); })()`), 'base64'));
    const png = isData ? await sharp(Buffer.concat(parts), { raw: { width: size[0], height: size[1], channels: 4 } }).png({ compressionLevel: 1 }).toBuffer() : Buffer.concat(parts);
    const file = path.join(TMP, name + '.png');
    fs.writeFileSync(file, png);
    const raw = await sharp(png, { limitInputPixels: false }).ensureAlpha().raw().toBuffer();
    const pix = crypto.createHash('sha1').update(raw).digest('hex');
    // content-keyed canvases: <hash>-<w>x<h>-<f|n><c|d> (flipped or not, colour or data)
    const hm = /^([hd])[0-9a-f]{16}-\d+x\d+-([fn])([cd])$/.exec(name);
    // data textures (car paint, its clearcoat / roughness / metal map that is also the bump map, lamps):
    // full size on every tier, no rate-distortion trade, box-filtered mips like the GPU's own
    const rule = hm ? { ...DEFAULT, kind: hm[3] === 'c' ? 'color' : 'data', flipY: hm[2] === 'f', floor: 256, ...(hm[1] === 'd' ? { rdo: 0, low: 1, mipFilter: 'box', uastcLevel: 3 } : {}) } : { ...DEFAULT, ...(RULES[name] || {}) };
    const opts = { mode: rule.mode, kind: rule.kind, wrap: false, flipY: rule.flipY, uastcLevel: rule.uastcLevel ?? 2, rdo: rule.rdo, quality: rule.quality ?? 255, effort: 2, ...(rule.mipFilter ? { mipFilter: rule.mipFilter } : {}) };
    const [Wd, Ht] = size;
    const variants = [];
    const tierIndex = [];
    for (const k0 of [1, 1, rule.low]) {
      let k = k0;
      if (Math.max(Wd, Ht) * k < rule.floor) k = Math.min(1, rule.floor / Math.max(Wd, Ht));
      const w = Math.max(4, Math.round((Wd * k) / 4) * 4), h = Math.max(4, Math.round((Ht * k) / 4) * 4);
      let vi = variants.findIndex((v) => v.w === w && v.h === h);
      if (vi < 0) {
        const hash = crypto.createHash('sha1').update(JSON.stringify([pix, w, h, opts, ENCODER])).digest('hex').slice(0, 10);
        vi = variants.length;
        variants.push({ w, h, rel: `${name}.${w}.${hash}.ktx2` });
      }
      tierIndex.push(vi);
    }
    for (const v of variants) if (!fs.existsSync(path.join(OUT, v.rel))) jobs.push({ id: jobs.length, file, w: v.w, h: v.h, out: path.join(OUT, v.rel), opts, name });
    const thumb = (await sharp(png, { limitInputPixels: false }).ensureAlpha().resize(4, 4, { fit: 'fill' }).raw().toBuffer()).toString('base64');
    entries['/baked/' + name + '.png'] = { name, opts, variants, tierIndex, thumb, pix, prevAlpha: prev.entries?.['/baked/' + name + '.png']?.a };
    entriesByName[name] = true;
    console.log(`  ${name} ${Wd}x${Ht} png ${(png.length / 1048576).toFixed(1)} MB`);
  }
  await page.close();
  }
  await browser.close();
  browser = null;
  }
  server.kill();

  // Encode. The WebAssembly encoder stops at about 8 million texels per image, and the sign atlas is
  // 25 million, so the bake uses the native encoder (same codec, v2.50: `brew install basis_universal`).
  const results = new Map();
  if (jobs.length) {
    const { execFileSync } = await import('node:child_process');
    const BASISU = process.env.BASISU || 'basisu';
    try { execFileSync(BASISU, ['-version'], { stdio: 'ignore' }); } catch { throw new Error('basisu not found: brew install basis_universal (or set BASISU=/path/to/basisu)'); }
    console.log(`bake: encoding ${jobs.length} files`);
    for (const j of jobs) {
      const tmp = path.join(TMP, `${j.name}.${j.w}.png`);
      const img = sharp(j.file, { limitInputPixels: false }).ensureAlpha();
      const meta = await sharp(j.file, { limitInputPixels: false }).metadata();
      await (meta.width === j.w && meta.height === j.h ? img : img.resize(j.w, j.h, { fit: 'fill', kernel: 'lanczos3' })).png({ compressionLevel: 1 }).toFile(tmp);
      const st = await sharp(tmp, { limitInputPixels: false }).stats();
      const alpha = st.channels.length > 3 && st.channels[3].min < 255;
      const o = j.opts;
      const args = ['-ktx2', '-mipmap', ...(o.mipFilter ? ['-mip_filter', o.mipFilter] : []), '-no_status_output', ...(o.flipY ? ['-y_flip'] : []), o.kind === 'color' ? '-srgb' : '-linear',
        ...(o.mode === 'uastc' ? ['-uastc', '-uastc_level', String(o.uastcLevel), ...(o.rdo > 0 ? ['-uastc_rdo_l', String(o.rdo)] : [])] : ['-q', String(o.quality), '-comp_level', String(o.effort)]),
        '-output_file', j.out, tmp];
      execFileSync(BASISU, args, { stdio: ['ignore', 'ignore', 'inherit'] });
      fs.unlinkSync(tmp);
      results.set(j.id, { alpha });
      console.log(`  ${j.name} ${j.w}x${j.h} ${(fs.statSync(j.out).size / 1048576).toFixed(2)} MB`);
    }
  }
  const alphaOf = new Map();
  for (const j of jobs) alphaOf.set(j.name, alphaOf.get(j.name) || results.get(j.id).alpha);
  const out = { key, entries: {} };
  const wanted = new Set();
  for (const [url, e] of Object.entries(entries)) {
    const alpha = alphaOf.has(e.name) ? alphaOf.get(e.name) : !!e.prevAlpha;
    const bpp = 8;
    // content-keyed entries are valid for any source tree (the hash is of the drawing itself)
    out.entries[url] = { k: e.opts.kind === 'color' ? 'c' : 'd', m: e.opts.mode === 'uastc' ? 'u' : 'e', a: alpha ? 1 : 0, v: e.variants.map((v) => { wanted.add(v.rel); return [v.w, v.h, '/baked/' + v.rel, fs.statSync(path.join(OUT, v.rel)).size, Math.round((v.w * v.h * 4) / 3 * bpp / 8)]; }), t: e.tierIndex, p: e.thumb, b: /^[hd]/.test(e.name) ? 'content' : key };
  }
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.ktx2') && !wanted.has(f)) fs.unlinkSync(path.join(OUT, f));
  fs.writeFileSync(INDEX, JSON.stringify(out, null, 1) + '\n');
  fs.rmSync(TMP, { recursive: true, force: true });
  let tot = 0;
  for (const e of Object.values(out.entries)) tot += e.v[0][3];
  console.log(`bake: ${Object.keys(out.entries).length} atlases, ${(tot / 1048576).toFixed(1)} MB at full size. Now run "npm run build".`);
  process.exit(0);
} catch (e) {
  console.error('bake failed:', e);
  await done(1);
}
