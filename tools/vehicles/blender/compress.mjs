// Compress the Blender exports for the game: meshopt geometry (EXT_meshopt_compression, quantised) and KTX2
// textures (Basis: UASTC for normal maps, ETC1S for colour and occlusion).
//   (once) npm i --prefix /opt/kt ktx2-encoder@0.6.0 @gltf-transform/core@4 @gltf-transform/extensions@4 \
//            @gltf-transform/functions@4 meshoptimizer sharp
//   cp tools/vehicles/blender/compress.mjs /opt/kt/ && node /opt/kt/compress.mjs <in dir> <out dir>
//   (run from beside its node_modules: ES modules resolve packages next to the script)
// Prints per level: triangles, primitives (draw calls), file size and GPU texture memory.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, quantize, reorder, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { ktx2 } from 'ktx2-encoder/gltf-transform';
import sharp from 'sharp';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const [inDir, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const imageDecoder = async (buffer) => { const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const report = {};
for (const f of fs.readdirSync(inDir).filter((f) => /^prius_lod\d\.glb$/.test(f)).sort()) {
  const doc = await io.read(path.join(inDir, f));
  await doc.transform(dedup(), prune(), weld(), reorder({ encoder: MeshoptEncoder }), quantize());
  const root = doc.getRoot();
  // Blender's duplicate-name suffixes off the node and mesh names (body.002 -> body)
  for (const n of [...root.listNodes(), ...root.listMeshes()]) n.setName(n.getName().replace(/\.\d+$/, ''));
  const normals = new Set(), others = new Set();
  for (const m of root.listMaterials()) {
    if (m.getNormalTexture()) normals.add(m.getNormalTexture());
    for (const t of [m.getBaseColorTexture(), m.getOcclusionTexture(), m.getEmissiveTexture()]) if (t) others.add(t);
    const cc = m.getExtension('KHR_materials_clearcoat');
    if (cc?.getClearcoatNormalTexture()) normals.add(cc.getClearcoatNormalTexture());
  }
  // smaller levels carry smaller colour and occlusion maps (their normal map is baked at its own size)
  const cap = { prius_lod1: 1024, prius_lod2: 512 }[f.replace('.glb', '')];
  if (cap) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'png', resize: [cap, cap], slots: /^(?!normalTexture).*$/ }));
  // the Basis encoder takes at most ~12.6 Mpix per image: the hero level's 4096 normal map goes in at 3072
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'png', resize: [3072, 3072], slots: /^normalTexture$/ }));
  // GPU memory before encoding (texels x bytes after transcoding, with mips)
  let texMB = 0;
  for (const t of root.listTextures()) { const s = t.getSize(); if (s) texMB += (s[0] * s[1] * (normals.has(t) ? 1 : 0.5) * 1.333) / 1048576; }
  // the encoder marks textures sRGB by default: data maps (normals, occlusion) must be linear, or the game
  // decodes them as colour and bends every normal
  const linear = { isInputSRGB: false, isSetKTX2SRGBTransferFunc: false };
  await doc.transform(
    ktx2({ isUASTC: true, generateMipmap: true, isNormalMap: true, ...linear, imageDecoder, slots: /normalTexture|clearcoatNormalTexture/ }),
    ktx2({ isUASTC: false, generateMipmap: true, qualityLevel: 160, ...linear, imageDecoder, slots: /occlusionTexture/ }),
    ktx2({ isUASTC: false, generateMipmap: true, qualityLevel: 160, imageDecoder, slots: /^(?!normalTexture|clearcoatNormalTexture|occlusionTexture).*$/ }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  let tris = 0, prims = 0;
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) { prims++; const ix = p.getIndices(); tris += (ix ? ix.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
  const out = path.join(outDir, f);
  await io.write(out, doc);
  report[f.replace('.glb', '')] = { triangles: tris, drawCalls: prims, fileKB: Math.round(fs.statSync(out).size / 1024), textureMB_gpu: +texMB.toFixed(2), textures: root.listTextures().map((t) => `${t.getName() || t.getURI()} ${t.getSize()?.join('x') ?? ''}`) };
  console.log(f, JSON.stringify(report[f.replace('.glb', '')]));
}
fs.writeFileSync(path.join(outDir, 'prius_lods.json'), JSON.stringify(report, null, 1));
