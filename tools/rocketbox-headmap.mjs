// Puts repaired head colour maps into the crowd GLBs (rocketbox-hairfix.py writes them and <uv dir>/glb.json).
//   node tools/rocketbox-headmap.mjs <uv dir>/glb.json
// Only the rb_head base colour image changes; geometry keeps its meshopt compression.
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
const map = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const [glb, webp] of Object.entries(map)) {
  const before = fs.statSync(glb).size;
  const doc = await io.read(glb);
  let n = 0;
  for (const mat of doc.getRoot().listMaterials()) {
    if (mat.getName() !== 'rb_head') continue;
    const tex = mat.getBaseColorTexture();
    if (!tex) continue;
    tex.setImage(new Uint8Array(fs.readFileSync(webp))).setMimeType('image/webp');
    n++;
  }
  await io.write(glb, doc);
  console.log(glb.split('/').slice(-2).join('/'), n, 'map', before, '->', fs.statSync(glb).size);
}
