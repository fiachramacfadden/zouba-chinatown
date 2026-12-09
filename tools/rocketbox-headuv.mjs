// UV triangles of each GLB's rb_head (and rb_hair) primitives, with the texture transform applied: <out>/<name>.json
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
const [out, ...files] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of files) {
  const doc = await io.read(f);
  const res = {};
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial(); const name = mat?.getName();
    if (name !== 'rb_head' && name !== 'rb_hair') continue;
    const info = mat.getBaseColorTextureInfo();
    const tt = info?.getExtension('KHR_texture_transform');
    const off = tt ? tt.getOffset() : [0, 0], sc = tt ? tt.getScale() : [1, 1];
    const uv = prim.getAttribute('TEXCOORD_0'); const idx = prim.getIndices();
    const n = uv.getCount(); const el = [0, 0];
    const U = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { uv.getElement(i, el); U[i * 2] = el[0] * sc[0] + off[0]; U[i * 2 + 1] = el[1] * sc[1] + off[1]; }
    const ix = idx ? Array.from(idx.getArray()) : [...Array(n).keys()];
    // (world position too, bind pose: where on the body each texel sits, the chest below the chin or hair behind)
    let node = null;
    for (const nd of doc.getRoot().listNodes()) if (nd.getMesh() === mesh) node = nd;
    const M = node ? node.getWorldMatrix() : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const pa = prim.getAttribute('POSITION'); const e3 = [0, 0, 0]; const P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pa.getElement(i, e3); for (let r = 0; r < 3; r++) P[i * 3 + r] = M[r] * e3[0] + M[4 + r] * e3[1] + M[8 + r] * e3[2] + M[12 + r]; }
    (res[name] ??= []).push({ uv: Array.from(U, (v) => +v.toFixed(5)), ix, pos: Array.from(P, (v) => +v.toFixed(4)) });
  }
  fs.writeFileSync(path.join(out, path.basename(f, '.glb') + '.json'), JSON.stringify(res));
  console.log(path.basename(f), Object.keys(res).map((k) => k + ':' + res[k].reduce((a, p) => a + p.ix.length / 3, 0)).join(' '));
}
