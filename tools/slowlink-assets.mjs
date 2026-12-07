// Slow-link asset pass (docs/perf/SLOWLINK.md). One-off and build-time only: the outputs are
// committed, nothing here runs at deploy time. Re-run after changing any source asset listed below.
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 \
//     meshoptimizer draco3dgltf sharp
//   node tools/slowlink-assets.mjs
//
// 1. car.glb / car_lod.glb: re-encoded Draco at the slowest (smallest) encoder setting with the
//    glTF-Transform default quantization (position 14 bit, normal 10 bit, texcoord 12 bit), which is
//    at or above the FBX2glTF source's own. Same node / mesh / material names. Written only if smaller.
// 2. models/rb/lo/*.glb: each Rocketbox avatar with its textures at a quarter of the pixels (geometry,
//    skin and materials untouched). On a slow link the crowd spawns with these and the full textures
//    replace them in place later (peopleLook.ts upgradeRocketbox).
// 3. textures/lo/**: half-size copies of the textures the city loads on the way to the title
//    (colour as WebP, normal maps as 4:4:4 JPEG, so chroma never smears the normals). On a slow link
//    src/game/textureUrls.ts loads these first and swaps in the originals once the network is idle.
//    The manifest is written to src/game/textureLo.ts.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PUB = path.join(ROOT, 'public');
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});
const kb = (n) => (n / 1024).toFixed(0) + ' KB';

// ---------------------------------------------------------------- 1. cars
for (const rel of ['models/car.glb', 'models/car_lod.glb']) {
  const file = path.join(PUB, rel);
  const before = fs.statSync(file).size;
  const doc = await io.read(file);
  doc
    .createExtension(KHRDracoMeshCompression)
    .setRequired(true)
    .setEncoderOptions({
      method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,
      encodeSpeed: 0,
      decodeSpeed: 0,
      quantizationBits: { POSITION: 14, NORMAL: 10, TEX_COORD: 12, COLOR: 8, GENERIC: 12 },
    });
  const out = await io.writeBinary(doc);
  if (out.byteLength < before * 0.97) {
    fs.writeFileSync(file, out);
    console.log(rel, kb(before), '->', kb(out.byteLength));
  } else console.log(rel, 'kept', kb(before));
}

// ---------------------------------------------------------------- 2. Rocketbox low-texture avatars
const RB = path.join(PUB, 'models/rb');
fs.mkdirSync(path.join(RB, 'lo'), { recursive: true });
let rbFull = 0, rbLo = 0, rbTex = 0;
for (const f of fs.readdirSync(RB)) {
  if (!f.endsWith('.glb') || f.startsWith('rb_')) continue;
  const doc = await io.read(path.join(RB, f));
  // Every texture at half its size each side (1024 px atlas -> 512, 512 px maps -> 256). Normal
  // maps stay JPEG at 4:4:4; colour maps WebP.
  const normals = new Set(doc.getRoot().listMaterials().map((m) => m.getNormalTexture()).filter(Boolean));
  for (const t of doc.getRoot().listTextures()) {
    const img = t.getImage();
    if (!img) continue;
    const meta = await sharp(img).metadata();
    const s = sharp(img).resize(Math.max(64, meta.width >> 1), Math.max(64, meta.height >> 1), { kernel: 'lanczos3' });
    if (normals.has(t)) t.setImage(await s.jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer()).setMimeType('image/jpeg');
    else t.setImage(await s.webp({ quality: 82, effort: 6, smartSubsample: true }).toBuffer()).setMimeType('image/webp');
  }
  // Geometry is kept exactly as gltfpack encoded it. (Re-encoding with glTF-Transform meshopt
  // 'high' is ~20% smaller after brotli but re-quantizes the skinned positions against this rig's
  // rb_scale node: tools/perf/check-glb.mjs measured the posed surface 0.2-1 m off. Not used.)
  const out = await io.writeBinary(doc);
  fs.writeFileSync(path.join(RB, 'lo', f), out);
  rbFull += fs.statSync(path.join(RB, f)).size;
  rbLo += out.byteLength;
  // The upgrade: the full-size materials and textures only (no geometry, skin or nodes), so the
  // slow link never downloads an avatar's mesh twice.
  const tex = await io.read(path.join(RB, f));
  const root = tex.getRoot();
  for (const s of root.listScenes()) s.dispose();
  for (const n of root.listNodes()) n.dispose();
  for (const s of root.listSkins()) s.dispose();
  for (const m of root.listMeshes()) m.dispose();
  for (const a of root.listAnimations()) a.dispose();
  for (const a of root.listAccessors()) a.dispose();
  fs.mkdirSync(path.join(RB, 'tex'), { recursive: true });
  const texOut = await io.writeBinary(tex);
  fs.writeFileSync(path.join(RB, 'tex', f), texOut);
  rbTex += texOut.byteLength;
}
console.log('rb avatars', kb(rbFull), '-> lo', kb(rbLo), '+ textures-only upgrade', kb(rbTex));

// ---------------------------------------------------------------- 3. half-size textures
// Requested URL (as the code names it; textureUrls.ts may serve a WebP sibling of the same pixels).
const TEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/perf/title-textures.json'), 'utf8'));
const WEBP = new Set([...fs.readFileSync(path.join(ROOT, 'src/game/textureUrls.ts'), 'utf8').matchAll(/'(\/textures\/[^']+)'/g)].map((m) => m[1]));
const manifest = {};
let tFull = 0, tLo = 0;
for (const url of TEX) {
  const served = WEBP.has(url) ? url.replace(/\.(jpg|png)$/, '.webp') : url;
  const src = path.join(PUB, served);
  if (!fs.existsSync(src)) { console.log('missing', served); continue; }
  const meta = await sharp(src).metadata();
  if (meta.width < 1024) continue; // already small: served as-is
  const w = meta.width >> 1, h = meta.height >> 1;
  const normal = /_nor/.test(url);
  const alpha = Boolean(meta.hasAlpha);
  const grey = meta.channels === 1;
  const img = sharp(src).resize(w, h, { kernel: 'lanczos3' });
  const ext = normal || grey ? '.jpg' : '.webp';
  const buf = normal
    ? await img.jpeg({ quality: 82, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer()
    : grey
      ? await img.toColourspace('b-w').jpeg({ quality: 88, mozjpeg: true }).toBuffer()
      : await img.webp({ quality: alpha ? 88 : 82, alphaQuality: 100, effort: 6, smartSubsample: true, exact: alpha }).toBuffer();
  const loRel = '/textures/lo/' + url.replace(/^\/textures\//, '').replace(/\.(jpg|png|webp)$/, ext);
  fs.mkdirSync(path.dirname(path.join(PUB, loRel)), { recursive: true });
  fs.writeFileSync(path.join(PUB, loRel), buf);
  manifest[url] = [loRel, meta.width, meta.height];
  tFull += fs.statSync(src).size;
  tLo += buf.length;
}
console.log('title textures', kb(tFull), '-> lo', kb(tLo), Object.keys(manifest).length, 'files');
fs.writeFileSync(
  path.join(ROOT, 'src/game/textureLo.ts'),
  `// Generated by tools/slowlink-assets.mjs: do not edit by hand.\n` +
    `// Requested texture URL -> [half-size copy, full width, full height]. Used on slow links only (textureUrls.ts).\n` +
    `export const LO_TEXTURES: Record<string, [string, number, number]> = ${JSON.stringify(manifest, null, 1)};\n`,
);

// ---------------------------------------------------------------- 4. half-size daytime HDRI
// The IBL for the first minute on a slow link (renderPipeline.loadDaySky); the 1k original replaces
// it at net idle. Pixels are clamped the way the runtime clamps them (max channel 5) before the 2x2
// average, so the sun's energy matches; written as flat (uncompressed) RGBE, which brotli packs.
{
  const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader.js');
  const THREE = await import('three');
  const src = path.join(PUB, 'textures/env_kloppenheim_03_1k.hdr');
  const buf = fs.readFileSync(src);
  const l = new RGBELoader();
  l.setDataType(THREE.FloatType);
  const hdr = l.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const { width: W, height: H, data } = hdr;
  const w = W >> 1, h = H >> 1;
  const MAX = 5.0;
  const px = (x, y) => {
    const i = (y * W + x) * 4;
    let r = data[i], g = data[i + 1], b = data[i + 2];
    const m = Math.max(r, g, b);
    if (m > MAX) (r *= MAX / m), (g *= MAX / m), (b *= MAX / m);
    return [r, g, b];
  };
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = [0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) px(2 * x + dx, 2 * y + dy).forEach((v, k) => (s[k] += v / 4));
      const m = Math.max(...s);
      const o = (y * w + x) * 4;
      if (m < 1e-32) continue;
      const e = Math.ceil(Math.log2(m) + 1e-9);
      const f = 256 / 2 ** e;
      out[o] = Math.min(255, Math.floor(s[0] * f));
      out[o + 1] = Math.min(255, Math.floor(s[1] * f));
      out[o + 2] = Math.min(255, Math.floor(s[2] * f));
      out[o + 3] = e + 128;
    }
  const head = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`, 'ascii');
  const dst = path.join(PUB, 'textures/lo/env_kloppenheim_03_512.hdr');
  fs.writeFileSync(dst, Buffer.concat([head, out]));
  console.log('HDRI', kb(buf.length), '->', kb(fs.statSync(dst).size), '(raw; brotli at build)');
}
