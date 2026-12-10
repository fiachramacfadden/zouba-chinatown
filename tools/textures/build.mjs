// Converts every shipped texture to KTX2 (Basis Universal), one file per size a quality tier needs.
//
//   npm --prefix tools/textures ci        # once: sharp (image decoding and resizing)
//   npm run textures                      # convert what changed, rewrite the manifest and the report
//   npm run textures:check                # exit 1 if a shipped texture has no up-to-date KTX2
//
// Inputs   public/textures/**, public/models/rbhd/**, the images inside public/models/**/*.glb,
//          Canvas atlases baked by bake.mjs (tools/textures/baked.json) are added to the manifest.
// Outputs  public/ktx/<same path>.<width>.<hash>.ktx2     not in git: `npm run build` makes it, and it is its own cache. The hash covers the source
//                                                         bytes, the size and the encoder settings,
//                                                         so an unchanged texture is never re-encoded
//          src/game/ktxManifest.ts                        what the game loads per tier (generated)
//          docs/perf/TEXTURES_REPORT.md                   sizes on disk and on the GPU, before/after
// Rules    tools/textures/rules.mjs (mode, colour space, per-tier size).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ruleFor, TIERS } from './rules.mjs';
import { fetchPack, packKey } from './pack.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const PUB = path.join(ROOT, 'public');
// ZB_KTX_OUT=<dir>: encode into another folder and leave the manifest alone (timing a cold build)
const TRIAL = !!process.env.ZB_KTX_OUT;
const OUT = process.env.ZB_KTX_OUT || path.join(PUB, 'ktx');
const BAKED = path.join(HERE, 'baked.json'); // canvas atlases baked by bake.mjs (files in public/baked)
const MANIFEST = path.join(ROOT, 'src/game/ktxManifest.ts');
const REPORT = path.join(ROOT, 'docs/perf/TEXTURES_REPORT.md');
// bump to re-encode everything (encoder upgrade, or a change to how options are applied)
const ENCODER = 'basisu-1.60-wasm/1';

// ------------------------------------------------------------------------------------------ worker
if (!isMainThread) {
  const sharp = (await import('sharp')).default;
  const { loadBasis, psnr } = await import('./basis.mjs');
  const basis = await loadBasis();
  parentPort.on('message', async (job) => {
    try {
      const input = job.glb ? glbImage(job.glb, job.index) : fs.readFileSync(job.file);
      let img = sharp(input, { limitInputPixels: false }).ensureAlpha();
      const meta = await sharp(input, { limitInputPixels: false }).metadata();
      if (meta.width !== job.w || meta.height !== job.h) img = img.resize(job.w, job.h, { fit: 'fill', kernel: 'lanczos3' });
      const { data } = await img.raw().toBuffer({ resolveWithObject: true });
      const rgba = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const o = job.opts;
      if (job.native) {
        // Too big for the WebAssembly encoder (it runs out of memory above about 4 million texels): the native
        // encoder, as the canvas bake uses (same codec: `brew install basis_universal`, or BASISU=/path/to/basisu).
        const tmp = job.out + '.src.png';
        fs.mkdirSync(path.dirname(job.out), { recursive: true });
        await sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), { raw: { width: job.w, height: job.h, channels: 4 }, limitInputPixels: false }).png({ compressionLevel: 1 }).toFile(tmp);
        const args = ['-ktx2', ...(o.mips !== false ? ['-mipmap', ...(o.wrap ? [] : ['-mip_clamp'])] : []), '-no_status_output', ...(o.flipY ? ['-y_flip'] : []),
          o.kind === 'color' ? '-srgb' : '-linear', ...(o.kind === 'normal' ? ['-normal_map'] : []),
          ...(o.mode === 'uastc' ? ['-uastc', '-uastc_level', String(o.uastcLevel), ...(o.rdo > 0 ? ['-uastc_rdo_l', String(o.rdo)] : [])] : ['-q', String(o.quality), '-comp_level', String(o.effort)]),
          '-output_file', job.out, tmp];
        try { execFileSync(process.env.BASISU || 'basisu', args, { stdio: ['ignore', 'ignore', 'inherit'] }); } finally { fs.rmSync(tmp, { force: true }); }
        let alpha = false;
        for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) { alpha = true; break; }
        parentPort.postMessage({ id: job.id, ok: true, bytes: fs.statSync(job.out).size, alpha, levels: null, psnr: undefined });
        return;
      }
      const ktx = basis.encode(rgba, job.w, job.h, { mode: o.mode, srgb: o.kind === 'color', normal: o.kind === 'normal', wrap: !!o.wrap, flipY: !!o.flipY, mips: o.mips !== false, uastcLevel: o.uastcLevel ?? 2, rdo: o.rdo ?? 1, quality: o.quality ?? 200, effort: o.effort ?? 2 });
      const back = basis.decode(ktx);
      // compare against what was asked for (the encoder stored it flipped when flipY is set)
      let ref = rgba;
      if (o.flipY) {
        ref = new Uint8Array(rgba.length);
        const row = job.w * 4;
        for (let y = 0; y < job.h; y++) ref.set(rgba.subarray(y * row, y * row + row), (job.h - 1 - y) * row);
      }
      const db = psnr(ref, back.rgba, back.hasAlpha ? [0, 1, 2, 3] : [0, 1, 2]);
      fs.mkdirSync(path.dirname(job.out), { recursive: true });
      fs.writeFileSync(job.out, ktx);
      parentPort.postMessage({ id: job.id, ok: true, bytes: ktx.length, alpha: back.hasAlpha, levels: back.levels, psnr: +db.toFixed(1) });
    } catch (e) {
      parentPort.postMessage({ id: job.id, ok: false, error: String(e && e.stack || e) });
    }
  });
}

// ------------------------------------------------------------------------------------------ GLB
function glbJson(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB: ' + file);
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  return { b, json, bin: 20 + jl + 8 };
}
function glbImage(file, index) {
  const { b, json, bin } = glbJson(file);
  const bv = json.bufferViews[json.images[index].bufferView];
  return b.subarray(bin + (bv.byteOffset || 0), bin + (bv.byteOffset || 0) + bv.byteLength);
}
/** Images of a GLB with the slot each is used in (color, normal, orm, emissive). */
function glbImages(file) {
  const { json } = glbJson(file);
  const slotOf = new Map();
  const src = (t) => { const tx = json.textures[t.index]; return tx.source ?? tx.extensions?.EXT_texture_webp?.source ?? tx.extensions?.KHR_texture_basisu?.source; };
  const note = (t, slot) => { if (t) { const s = src(t); if (s !== undefined && (!slotOf.has(s) || slot === 'color')) slotOf.set(s, slot); } };
  for (const m of json.materials || []) {
    note(m.pbrMetallicRoughness?.baseColorTexture, 'color');
    note(m.emissiveTexture, 'color');
    note(m.normalTexture, 'normal');
    note(m.pbrMetallicRoughness?.metallicRoughnessTexture, 'orm');
    note(m.occlusionTexture, 'orm');
  }
  return (json.images || []).map((im, index) => ({ index, slot: slotOf.get(index) || null, mime: im.mimeType })).filter((i) => i.slot && i.mime !== 'image/ktx2');
}

/**
 * The GLB without its embedded images (the game loads their KTX2 copies instead, so the JPG, PNG
 * and WebP bytes would be downloaded for nothing). Image entries stay, so indices do not move.
 */
function stripGlbImages(file) {
  const { b, json, bin } = glbJson(file);
  const binLen = b.readUInt32LE(bin - 8);
  const data = b.subarray(bin, bin + binLen);
  const drop = new Set((json.images || []).map((im) => im.bufferView).filter((v) => v !== undefined));
  if (!drop.size) return null;
  // every byte range of buffer 0 that something other than an image uses (meshopt keeps its own range)
  const refs = [];
  json.bufferViews.forEach((bv, i) => {
    if (drop.has(i)) return;
    const m = bv.extensions?.EXT_meshopt_compression;
    if (m && (m.buffer ?? 0) === 0) refs.push(m);
    if ((bv.buffer ?? 0) === 0 && !(m && json.buffers[0].extensions?.EXT_meshopt_compression?.fallback)) refs.push(bv);
  });
  const parts = [];
  let at = 0;
  const moved = new Map(); // old offset -> new offset
  for (const r of [...refs].sort((x, y) => (x.byteOffset || 0) - (y.byteOffset || 0))) {
    const o = r.byteOffset || 0;
    if (!moved.has(o + ':' + r.byteLength)) {
      const pad = (4 - (at % 4)) % 4;
      if (pad) { parts.push(Buffer.alloc(pad)); at += pad; }
      moved.set(o + ':' + r.byteLength, at);
      parts.push(data.subarray(o, o + r.byteLength));
      at += r.byteLength;
    }
  }
  for (const r of refs) r.byteOffset = moved.get((r.byteOffset || 0) + ':' + r.byteLength);
  // image views shrink to nothing; the image itself becomes an external reference nobody follows
  for (const i of drop) { json.bufferViews[i].byteOffset = 0; json.bufferViews[i].byteLength = 0; }
  for (const im of json.images) { delete im.bufferView; delete im.mimeType; im.uri = 'ktx2-only'; }
  const pad = (4 - (at % 4)) % 4;
  if (pad) parts.push(Buffer.alloc(pad));
  const newBin = Buffer.concat(parts);
  json.buffers[0].byteLength = newBin.length;
  let j = Buffer.from(JSON.stringify(json), 'utf8');
  if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - (j.length % 4), 0x20)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + newBin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(newBin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, j, bh, newBin]);
}

// ------------------------------------------------------------------------------------------ main
if (isMainThread) await main();

async function main() {
  const CHECK = process.argv.includes('--check');
  const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
  // sharp is this folder's own dependency: fetch it on first use (a fresh clone, the deploy build)
  if (!fs.existsSync(path.join(HERE, 'node_modules/sharp'))) {
    console.log('textures: installing tools/textures dependencies');
    (await import('node:child_process')).execSync('npm ci --no-audit --no-fund', { cwd: HERE, stdio: 'inherit' });
  }
  const sharp = (await import('sharp')).default;

  const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])) : []);
  const IMG = /\.(jpg|jpeg|png|webp)$/i;
  // -- sources: [url, file | {glb,index}, slot, shippedBytes]
  const sources = [];
  const files = [...walk(path.join(PUB, 'textures')), ...walk(path.join(PUB, 'models'))].filter((f) => IMG.test(f));
  const set = new Set(files);
  for (const f of files) {
    // X.webp next to X.jpg/X.png is a transport copy of the same picture: the original is the source
    if (/\.webp$/.test(f) && (set.has(f.replace(/\.webp$/, '.jpg')) || set.has(f.replace(/\.webp$/, '.png')))) continue;
    const webp = f.replace(/\.(jpg|png)$/, '.webp');
    sources.push({ url: '/' + path.relative(PUB, f).split(path.sep).join('/'), file: f, shipped: fs.statSync(webp !== f && set.has(webp) ? webp : f).size });
  }
  const glbFiles = [];
  for (const f of walk(path.join(PUB, 'models')).filter((f) => f.endsWith('.glb'))) {
    const { json } = glbJson(f);
    glbFiles.push(f);
    for (const im of glbImages(f)) sources.push({ url: '/' + path.relative(PUB, f).split(path.sep).join('/') + '#' + im.index, glb: f, index: im.index, slot: im.slot, shipped: json.bufferViews[json.images[im.index].bufferView].byteLength });
  }
  sources.sort((a, b) => (a.url < b.url ? -1 : 1));

  // -- jobs
  const manifest = {};
  const jobs = [];
  const wanted = new Set();
  const rows = [];
  // the native encoder, for rules marked `native` (images too big for the WebAssembly one): without it those
  // images ship as they are, as before
  let nativeOk = null;
  const hasNative = () => {
    if (nativeOk === null) {
      try { execFileSync(process.env.BASISU || 'basisu', ['-version'], { stdio: 'ignore' }); nativeOk = true; } catch { nativeOk = false; }
    }
    return nativeOk;
  };
  for (const s of sources) {
    if (ONLY && !s.url.includes(ONLY)) continue;
    const rule = ruleFor(s.url, s.slot);
    if (!rule) continue;
    if (rule.native && !hasNative()) { console.warn(`textures: ${s.url} needs the native encoder (brew install basis_universal): shipped as it is`); continue; }
    const input = s.glb ? glbImage(s.glb, s.index) : fs.readFileSync(s.file);
    const meta = await sharp(input, { limitInputPixels: false }).metadata();
    const W = meta.width, H = meta.height;
    const opts = { mode: rule.mode, kind: rule.kind, wrap: !!rule.wrap, flipY: rule.flipY !== false, ...(rule.mips === false ? { mips: false } : {}), uastcLevel: rule.uastcLevel ?? 2, rdo: rule.rdo ?? 1, quality: rule.quality ?? 200, effort: rule.effort ?? 2 };
    const srcHash = crypto.createHash('sha1').update(input).digest('hex');
    const variants = [];
    const tierIndex = [];
    for (const tier of TIERS) {
      // block formats want multiples of 4; never upscale; keep the aspect
      let k = Math.min(1, rule.scale[tier]);
      const long = Math.max(W, H);
      if (long * k < rule.floor) k = Math.min(1, rule.floor / long);
      // the encoder (basis_universal in wasm) fails above about 4 Mpx: halve until under (a 2048 x 4096 map
      // ships as 1024 x 2048; the source stays as it is for a later encoder)
      // (rules marked `native` go through the native encoder instead, at any size)
      if (!rule.native) while (W * k * H * k > 4.2e6) k /= 2;
      const w = Math.max(4, Math.round((W * k) / 4) * 4), h = Math.max(4, Math.round((H * k) / 4) * 4);
      let vi = variants.findIndex((v) => v.w === w && v.h === h);
      if (vi < 0) {
        const hash = crypto.createHash('sha1').update(JSON.stringify([srcHash, w, h, opts, ENCODER])).digest('hex').slice(0, 10);
        const base = s.url.replace(/^\//, '').replace(/#(\d+)$/, '.$1').replace(/\.(jpg|jpeg|png|webp)$/i, '');
        const rel = `${base}.${w}.${hash}.ktx2`;
        vi = variants.length;
        variants.push({ w, h, rel, out: path.join(OUT, rel) });
      }
      tierIndex.push(vi);
    }
    for (const v of variants) {
      wanted.add(v.out);
      if (!fs.existsSync(v.out)) jobs.push({ id: jobs.length, url: s.url, file: s.file, glb: s.glb, index: s.index, w: v.w, h: v.h, out: v.out, opts, native: !!rule.native && v.w * v.h > 4.2e6 });
    }
    // 4x4 thumbnail: photo mode averages a map's colour and coverage from it
    const thumb = (await sharp(input, { limitInputPixels: false }).ensureAlpha().resize(4, 4, { fit: 'fill' }).raw().toBuffer()).toString('base64');
    rows.push({ s, rule, opts, W, H, variants, tierIndex, thumb });
  }

  // -- baked canvas atlases (bake.mjs): files in public/baked, listed in baked.json
  const baked = fs.existsSync(BAKED) ? JSON.parse(fs.readFileSync(BAKED, 'utf8')).entries : {};
  const bakedRels = Object.values(baked).flatMap((e) => e.v.map((v) => v[2].replace(/^\//, '')));
  const rels = [...[...wanted].map((f) => 'ktx/' + path.relative(OUT, f).split(path.sep).join('/')), ...bakedRels];
  // -- the prebuilt pack (pack.mjs): fetched when something is missing, before encoding the rest
  if (!CHECK && !ONLY && !TRIAL && (jobs.length || bakedRels.some((r) => !fs.existsSync(path.join(PUB, r))))) {
    if (await fetchPack(packKey(rels.filter((r) => r.endsWith('.ktx2'))))) for (let i = jobs.length - 1; i >= 0; i--) if (fs.existsSync(jobs[i].out)) jobs.splice(i, 1);
    jobs.forEach((j, i) => (j.id = i));
  }

  if (CHECK) {
    const stale = walk(OUT).filter((f) => f.endsWith('.ktx2') && !wanted.has(f));
    if (jobs.length || (!ONLY && stale.length)) {
      console.error(`textures: ${jobs.length} to convert, ${stale.length} stale. Run: npm run textures`);
      for (const j of jobs.slice(0, 20)) console.error('  missing', j.url, j.w + 'x' + j.h);
      process.exit(1);
    }
    console.log(`textures: ${rows.length} sources, all KTX2 files up to date`);
    return;
  }

  // -- encode
  const t0 = Date.now();
  const results = new Map();
  if (jobs.length) {
    const n = Math.max(1, Math.min(jobs.length, Number(process.env.JOBS) || Math.min(8, Math.floor(os.cpus().length / 2))));
    console.log(`textures: encoding ${jobs.length} files on ${n} threads`);
    let next = 0, done = 0, failed = 0;
    await new Promise((resolve) => {
      for (let i = 0; i < n; i++) {
        const w = new Worker(fileURLToPath(import.meta.url));
        const feed = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else w.terminate(); };
        w.on('message', (r) => {
          results.set(r.id, r);
          done++;
          const j = jobs[r.id];
          if (!r.ok) { failed++; console.error('FAILED', j.url, r.error); }
          else console.log(`  [${done}/${jobs.length}] ${j.url} ${j.w}x${j.h} ${j.opts.mode} ${(r.bytes / 1024).toFixed(0)} KB psnr ${r.psnr}`);
          if (done === jobs.length) resolve();
          feed();
        });
        w.on('error', (e) => { console.error('worker error', e); process.exit(1); });
        feed();
      }
    });
    if (failed) process.exit(1);
    console.log(`textures: encoded in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }

  // -- GLBs without their images, for when every image has a KTX2 copy
  const glbMap = {};
  if (!ONLY) for (const f of glbFiles) {
    const url = '/' + path.relative(PUB, f).split(path.sep).join('/');
    const imgs = glbImages(f);
    const { json } = glbJson(f);
    if (!imgs.length || imgs.length !== (json.images || []).length || !imgs.every((im) => rows.some((r) => r.s.url === url + '#' + im.index))) continue;
    const hash = crypto.createHash('sha1').update(fs.readFileSync(f)).update('strip/1').digest('hex').slice(0, 10);
    const rel = url.replace(/^\//, '').replace(/\.glb$/, `.${hash}.glb`);
    const out = path.join(OUT, rel);
    wanted.add(out);
    if (!fs.existsSync(out)) {
      const stripped = stripGlbImages(f);
      if (!stripped) continue;
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, stripped);
    }
    glbMap[url] = ['/ktx/' + rel, fs.statSync(out).size, fs.statSync(f).size];
  }

  // what a pack of this tree holds (pack.mjs)
  if (!ONLY && !TRIAL) fs.writeFileSync(path.join(HERE, '.texpack.list'), [...[...wanted].map((f) => 'ktx/' + path.relative(OUT, f).split(path.sep).join('/')), ...bakedRels].sort().join('\n') + '\n');

  // -- stale outputs
  if (!ONLY) for (const f of walk(OUT)) if (/\.(ktx2|glb)$/.test(f) && !wanted.has(f)) fs.unlinkSync(f);

  // -- manifest and report. PSNR and alpha are remembered across runs in the sidecar index.
  const INDEX = path.join(HERE, 'index.json');
  const index = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : {};
  for (const j of jobs) { const r = results.get(j.id); index[path.relative(OUT, j.out)] = { alpha: r.alpha, psnr: r.psnr, levels: r.levels }; }
  const newIndex = {};
  const groups = new Map();
  const groupOf = (url) => (url.startsWith('/models/rbhd/') ? 'People: close-up maps (rbhd)' : /^\/models\/rb\//.test(url) ? 'People: crowd bodies (GLB images)' : url.startsWith('/models/') ? 'People: rigs (GLB images)' : url.startsWith('/textures/foliage') || url.includes('tree_bark') ? 'Foliage' : url.startsWith('/textures/interior/') ? 'Interiors: PBR sets' : /\/pbr\/(tpl_|civ_)/.test(url) ? 'Landmarks: temple and civic PBR sets' : /\/pbr\/(asphalt|brick_walk|granite_walk|road_damage)/.test(url) ? 'Paving and roads' : url.startsWith('/textures/pbr/') ? 'Facades and roofs: PBR sets' : url.startsWith('/baked/') ? 'Baked canvas atlases' : 'Sky and other');
  const mipped = (w, h, mips = true) => Math.round(mips ? (w * h * 4) / 3 : w * h);
  for (const r of rows) {
    const vs = r.variants.map((v) => { const e = index[v.rel] || {}; newIndex[v.rel] = e; return { ...v, bytes: fs.statSync(v.out).size, alpha: !!e.alpha, psnr: e.psnr }; });
    const alpha = vs.some((v) => v.alpha);
    // bits per pixel once transcoded: UASTC -> ASTC 4x4 or BC7 (8); ETC1S -> ETC2 RGB (4) or RGBA (8)
    const bpp = r.opts.mode === 'uastc' || alpha ? 8 : 4;
    manifest[r.s.url] = { k: r.opts.kind === 'color' ? 'c' : r.opts.kind === 'normal' ? 'n' : 'd', m: r.opts.mode === 'uastc' ? 'u' : 'e', a: alpha ? 1 : 0, v: vs.map((v) => [v.w, v.h, '/ktx/' + v.rel, v.bytes, Math.round(mipped(v.w, v.h, r.opts.mips !== false) * bpp / 8)]), t: r.tierIndex, p: r.thumb };
    const g = groupOf(r.s.url);
    const acc = groups.get(g) || { n: 0, shipped: 0, gpuBefore: 0, disk: [0, 0, 0], gpu: [0, 0, 0], minPsnr: 99 };
    acc.n++;
    acc.shipped += r.s.shipped;
    acc.gpuBefore += mipped(r.W, r.H) * 4;
    TIERS.forEach((t, i) => { const v = vs[r.tierIndex[i]]; acc.disk[i] += v.bytes; acc.gpu[i] += mipped(v.w, v.h, r.opts.mips !== false) * bpp / 8; });
    for (const v of vs) if (v.psnr !== undefined) acc.minPsnr = Math.min(acc.minPsnr, v.psnr);
    groups.set(g, acc);
  }
  // baked canvas atlases: listed as they are, but only if their files are here (they cannot be
  // encoded in this build; without them the game paints its own canvases)
  for (const [url, e] of Object.entries(baked)) {
    if (e.v.every((v) => fs.existsSync(path.join(PUB, v[2])))) manifest[url] = e;
    else console.warn(`textures: baked atlas ${url} is missing its files (no pack?): the game will paint it`);
  }
  if (!ONLY && !TRIAL) {
    fs.writeFileSync(INDEX, JSON.stringify(newIndex, null, 1) + '\n');
    const body = Object.entries(manifest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n');
    fs.writeFileSync(MANIFEST, `// Generated by "npm run textures" (tools/textures/build.mjs). Do not edit.\n// url -> { k: colour|normal|data, m: uastc|etc1s, a: alpha, v: [width, height, file, file bytes, GPU bytes][], t: variant for [high, medium, low], p: 4x4 thumbnail }\nexport const KTX_MANIFEST: Record<string, unknown> = {\n${body}\n};\n// GLB url -> [the same GLB without its images, its bytes, the original's bytes]\nexport const KTX_GLB: Record<string, [string, number, number]> = ${JSON.stringify(glbMap, null, 1)};\n`);
  }
  const MB = (n) => (n / 1048576).toFixed(1);
  const lines = [
    '# Texture report',
    '',
    'Written by `npm run textures` (tools/textures/build.mjs). Do not edit by hand.',
    '',
    'Disk is what the browser downloads if it needs every texture of the group. GPU is the memory the',
    'group takes once uploaded with full mip chains: before as RGBA8 (what a JPG, PNG or WebP becomes),',
    'after as ASTC 4x4 / BC7 (UASTC) or ETC2 (ETC1S; 8 bits per pixel instead of 4 where the GPU has only BC7).',
    '',
    '| Group | Textures | Disk before | Disk high | Disk medium | Disk low | GPU before | GPU high | GPU medium | GPU low | Lowest PSNR |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  const tot = { n: 0, shipped: 0, gpuBefore: 0, disk: [0, 0, 0], gpu: [0, 0, 0] };
  for (const [g, a] of [...groups].sort()) {
    lines.push(`| ${g} | ${a.n} | ${MB(a.shipped)} MB | ${a.disk.map((d) => MB(d) + ' MB').join(' | ')} | ${MB(a.gpuBefore)} MB | ${a.gpu.map((d) => MB(d) + ' MB').join(' | ')} | ${a.minPsnr === 99 ? '' : a.minPsnr + ' dB'} |`);
    tot.n += a.n; tot.shipped += a.shipped; tot.gpuBefore += a.gpuBefore;
    for (let i = 0; i < 3; i++) { tot.disk[i] += a.disk[i]; tot.gpu[i] += a.gpu[i]; }
  }
  lines.push(`| **All** | ${tot.n} | ${MB(tot.shipped)} MB | ${tot.disk.map((d) => MB(d) + ' MB').join(' | ')} | ${MB(tot.gpuBefore)} MB | ${tot.gpu.map((d) => MB(d) + ' MB').join(' | ')} | |`);
  lines.push('', 'Not every texture is loaded in one session (the 2048 px people maps stream onto the three nearest', 'bodies, interiors load at the door), so the totals are an upper bound for both columns.', '');
  console.log(lines.slice(8).join('\n'));
  if (!ONLY && !TRIAL) fs.writeFileSync(REPORT, lines.join('\n'));
}
