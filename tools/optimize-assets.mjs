// One-off build-time asset compression. The outputs are committed; nothing here runs at deploy time.
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 \
//     meshoptimizer draco3dgltf sharp
//   node tools/optimize-assets.mjs            # rewrites public/models in place, adds .webp textures
//
// Models
//   rb/<avatar>.glb   colour textures to WebP q88 (normal maps untouched), sizes unchanged; geometry stays
//                     meshopt-compressed as it was.
//   anims/*.glb       keyframes resampled (1e-4 tolerance, drops only redundant keys), meshopt.
//   casual_male*.glb  colour textures to WebP, at most 1024 px (one 2048 px texture was oversized).
//   Skipped: car.glb / car_lod.glb (Draco already beats meshopt here), casual_female.glb and
//   rb/rb_*_anims.glb (WebP / meshopt came out larger).
// Textures
//   A WebP sibling is written for each listed JPG/PNG only when it is at most 80% of the original
//   (colour and roughness q90, alpha kept lossless; normal maps are never converted, see above). src/game/textureUrls.ts lists
//   the ones that exist and rewrites the URLs at load time; the originals stay as the source files.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, meshopt, textureCompress } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const PUB = process.env.ZB_PUBLIC || path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public');
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});

const kb = (n) => (n / 1024).toFixed(0) + ' KB';

async function model(rel, mode) {
  const file = path.join(PUB, rel);
  const before = fs.statSync(file).size;
  const doc = await io.read(file);
  const tx = [dedup(), prune({ keepAttributes: true, keepLeaves: true, keepSolidTextures: true })];
  if (mode === 'anim') tx.push(resample({ tolerance: 1e-4 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  if (mode === 'avatar' || mode === 'rig') {
    const resize = mode === 'rig' ? { resize: [1024, 1024] } : {};
    // Colour textures only: lossy WebP is always 4:2:0, and on normal maps the halved chroma
    // shows as blotchy skin shading up close, so normals keep their original JPEG/PNG.
    tx.push(textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!normalTexture).*$/, quality: 88, effort: 100, ...resize }));
  }
  await doc.transform(...tx);
  const out = await io.writeBinary(doc);
  if (out.byteLength >= before) return console.log('skip (no gain)', rel);
  fs.writeFileSync(file, out);
  console.log(rel, kb(before), '->', kb(out.byteLength));
}

for (const f of fs.readdirSync(path.join(PUB, 'models/rb'))) if (f.endsWith('.glb') && !f.startsWith('rb_')) await model('models/rb/' + f, 'avatar');
for (const f of fs.readdirSync(path.join(PUB, 'models/anims'))) if (f.endsWith('.glb')) await model('models/anims/' + f, 'anim');
for (const f of ['casual_male', 'casual_male_2']) await model(`models/${f}.glb`, 'rig');

// Textures loaded on the way to the title screen (see src/game/textureUrls.ts).
const TEXTURES = [
  'textures/foliage_atlas.png', 'textures/tree_bark.jpg', 'textures/foliage/palm_trunk.jpg',
  ...['brick_walk_diffuse', 'brick_walk_nor_gl', 'brick_walk_rough', 'granite_walk_diffuse', 'granite_walk_nor_gl',
    'plaster_nor_gl', 'asphalt_fine', 'asphalt_fine_nor', 'clay_roof_diff', 'clay_roof_nor_gl', 'clay_roof_rough',
    'facade_plaster_diff', 'facade_plaster_nor_gl', 'facade_plaster_rough', 'tpl_tile_glaze_nor']
    .map((n) => `textures/pbr/${n}.jpg`),
  ...['brick', 'concrete', 'grass', 'metal', 'render', 'terrazzo'].flatMap((s) => ['diff', 'nor', 'rough'].map((k) => `textures/pbr/civ_${s}_${k}.jpg`)),
  ...['goldleaf', 'granite', 'lacquer_dark', 'paint', 'render', 'terracotta', 'timber'].flatMap((s) => ['diff', 'nor', 'rough'].map((k) => `textures/pbr/tpl_${s}_${k}.jpg`)),
];
const kept = [];
for (const rel of TEXTURES) {
  const src = path.join(PUB, rel);
  if (!fs.existsSync(src) || /_nor/.test(rel)) continue;
  const dst = src.replace(/\.(jpg|png)$/, '.webp');
  const meta = await sharp(src).metadata();
  const q = 90;
  const buf = await sharp(src).webp({ quality: q, alphaQuality: 100, effort: 6, smartSubsample: true, exact: Boolean(meta.hasAlpha) }).toBuffer();
  const before = fs.statSync(src).size;
  if (buf.length > before * 0.8) {
    if (fs.existsSync(dst)) fs.unlinkSync(dst);
    continue;
  }
  fs.writeFileSync(dst, buf);
  kept.push('/' + rel);
  console.log(rel, kb(before), '->', kb(buf.length));
}
console.log('\nWebP textures (paste into src/game/textureUrls.ts):\n' + JSON.stringify(kept, null, 2));
