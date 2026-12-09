// Pack the baked pilot for the game: levels of detail, KTX2 textures, meshopt compression.
//
//   node tools/bakedpilot/pack.mjs <bake dir> <raw.glb> <out dir>
//
// Needs (outside the repo, see tools/bakedpilot/README.md): @gltf-transform/core, /extensions, /functions 4.x
// and meshoptimizer on NODE_PATH, and KTX-Software's `toktx` (4.3) on PATH.
//
// Writes <out>/pagoda_pilot.glb (meshes N, S, G at three levels, Nv, Sv small parts at two; the surface
// sets as KHR_texture_basisu: colour, ORM, normal on TEXCOORD_1) and <out>/<g>_lm_sky.ktx2,
// <g>_lm_sun.ktx2, <g>_bent.ktx2 (the lightmaps and bent normals, loaded by src/game/bakedPilot.ts), and
// <out>/pilot_manifest.json (sizes, triangle counts per level, encodings).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { NodeIO, Document } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRTextureBasisu, KHRMeshQuantization } from '@gltf-transform/extensions';
import { reorder, quantize, simplifyPrimitive, weld, dedup, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [, , BAKE, RAW, OUT] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const TMP = path.join(OUT, '.tmp');
fs.mkdirSync(TMP, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

// texture sizes shipped (the bake is at the larger size; toktx resizes)
const SIZES = {
  N: { albedo: 4096, normal: 2048, orm: 2048, lm_sky: 2048, lm_sun: 2048, bent: 1024 },
  S: { albedo: 4096, normal: 2048, orm: 2048, lm_sky: 2048, lm_sun: 2048, bent: 1024 },
  G: { albedo: 2048, normal: 2048, orm: 1024, lm_sky: 1024, lm_sun: 1024, bent: 512 },
};
// LOD ratios (fraction of triangles kept) and the distances the game switches at (metres from the stretch)
// LOD2 and a second small-parts level are left out: the simplifier is pinned by the atlas seams and got no
// further than LOD1 (see the manifest of the first run); a far proxy is the next step (docs/pipeline/BAKED.md)
const LODS = { big: (process.env.PILOT_LODS || '1,0.3').split(',').map(Number), small: [1] };
const LOD_ERR = { big: [0, 0.006, 0.03], small: [0] };

function pngSize(f) {
  const b = fs.readFileSync(f);
  return b.readUInt32BE(16);
}
function ktx(src, dst, size, srgb, quality = 2) {
  size = Math.min(size, pngSize(src));
  // UASTC (transcodes to BC7 / ASTC / ETC2 on the GPU), RDO for smaller files, Zstandard supercompression
  const args = ['--t2', '--encode', 'uastc', '--uastc_quality', String(quality), '--uastc_rdo_l', srgb ? '1.0' : '0.5', '--zcmp', '18',
    '--genmipmap', '--resize', `${size}x${size}`, '--assign_oetf', srgb ? 'srgb' : 'linear', '--target_type', 'RGBA', dst, src];
  execFileSync('toktx', args, { stdio: 'inherit' });
  return fs.readFileSync(dst);
}

const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRTextureBasisu, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(RAW);
const root = doc.getRoot();
// one scene only (a scratch scene in the .blend would otherwise become the default)
for (const sc of root.listScenes()) sc.dispose();
const scene = doc.createScene('pilot');
root.setDefaultScene(scene);
const basisu = doc.createExtension(KHRTextureBasisu).setRequired(true);
const manifest = { files: {}, lods: {}, encodings: { lightmap_format: 'KTX2 UASTC + Zstandard, sampled without mips', lightmap: 'rgb = sqrt(E / 8), E = irradiance in game units (DirectionalLight intensity)', lm_sun_alpha: 'direct sun at the baked time, sqrt(E / 8)', bent: 'rgb = world-frame bent normal * 0.5 + 0.5, a = occlusion' } };

// ---------------------------------------------------------------- textures on the big meshes
const matTex = {};
for (const g of ['N', 'S', 'G']) {
  const m = root.listMaterials().find((x) => x.getName() === 'bp_' + g);
  if (!m || !fs.existsSync(path.join(BAKE, `${g}_albedo.png`))) continue;
  const tex = (kind, srgb) => {
    const src = path.join(BAKE, `${g}_${kind}.png`);
    const dst = path.join(TMP, `${g}_${kind}.ktx2`);
    const data = ktx(src, dst, SIZES[g][kind], srgb, kind === 'albedo' ? 1 : 2);
    return doc.createTexture(`${g}_${kind}`).setImage(data).setMimeType('image/ktx2').setURI(`${g}_${kind}.ktx2`);
  };
  const albedo = tex('albedo', true);
  const orm = tex('orm', false);
  const normal = tex('normal', false);
  m.setBaseColorTexture(albedo).setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setNormalTexture(normal);
  m.setMetallicFactor(1).setRoughnessFactor(1);
  for (const info of [m.getBaseColorTextureInfo(), m.getMetallicRoughnessTextureInfo(), m.getOcclusionTextureInfo(), m.getNormalTextureInfo()]) info.setTexCoord(1);
  matTex[g] = true;
  // lightmaps and bent normals: separate KTX2 files next to the GLB
  for (const kind of ['lm_sky', 'lm_sun', 'bent']) {
    const src = path.join(BAKE, `${g}_${kind}.png`);
    const src8 = path.join(TMP, `${g}_${kind}_8.png`);
    // 16-bit -> 8-bit (UASTC is an 8-bit format)
    // straight 8-bit for toktx; PILOT_UNPREMULTIPLIED=1 repairs lm_sun and bent from the first bake.py (see lightmap8.py)
    const fix = [...(process.env.PILOT_UNPREMULTIPLIED === '1' && kind !== 'lm_sky' ? ['--unpremultiplied'] : []), ...(kind === 'lm_sun' ? ['--despeckle'] : [])];
    execFileSync('python3', [path.join(path.dirname(new URL(import.meta.url).pathname), 'lightmap8.py'), src, src8, ...fix], { stdio: 'inherit' });
    const dst = path.join(OUT, `${g}_${kind}.ktx2`);
    // UASTC + Zstandard; the game samples them without mips (charts would bleed into each other)
    const size = Math.min(SIZES[g][kind], pngSize(src8));
    execFileSync('toktx', ['--t2', '--encode', 'uastc', '--uastc_quality', '3', '--zcmp', '18', '--resize', `${size}x${size}`, '--assign_oetf', 'linear', '--target_type', 'RGBA', dst, src8], { stdio: 'inherit' });
    manifest.files[`${g}_${kind}.ktx2`] = fs.statSync(dst).size;
  }
}
for (const name of ['bp_glass', 'bp_glow', 'bp_vtx']) {
  const m = root.listMaterials().find((x) => x.getName() === name);
  if (m && name === 'bp_glass') m.setBaseColorFactor([0.03, 0.035, 0.04, 1]).setRoughnessFactor(0.06).setMetallicFactor(0);
  if (m && name === 'bp_glow') m.setEmissiveFactor([1, 0.97, 0.92]).setBaseColorFactor([0.9, 0.9, 0.9, 1]);
}

// ---------------------------------------------------------------- levels of detail
function cloneMesh(mesh, suffix) {
  const out = doc.createMesh(mesh.getName() + suffix);
  for (const p of mesh.listPrimitives()) {
    const q = doc.createPrimitive().setMode(p.getMode()).setMaterial(p.getMaterial());
    for (const sem of p.listSemantics()) q.setAttribute(sem, p.getAttribute(sem).clone());
    if (p.getIndices()) q.setIndices(p.getIndices().clone());
    out.addPrimitive(q);
  }
  return out;
}
const tris = (mesh) => mesh.listPrimitives().reduce((a, p) => a + (p.getIndices() ? p.getIndices().getCount() / 3 : 0), 0);
const groupRoot = doc.createNode('BakedPilot');
for (const node of [...root.listNodes()]) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const g = node.getName();
  const small = g.endsWith('v');
  const ratios = small ? LODS.small : LODS.big;
  manifest.lods[g] = [];
  ratios.forEach((r, li) => {
    const m = li === 0 ? mesh : cloneMesh(mesh, `_lod${li}`);
    if (r < 1) {
      for (const p of m.listPrimitives()) {
        // glass and glow quads are kept whole; everything else is simplified with the meshopt simplifier
        const mn = p.getMaterial()?.getName() ?? '';
        if (mn === 'bp_glass' || mn === 'bp_glow') continue;
        simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: r, error: (small ? LOD_ERR.small : LOD_ERR.big)[li], lockBorder: false });
      }
    }
    const n = doc.createNode(`${g}_lod${li}`).setMesh(m).setTranslation(node.getTranslation()).setRotation(node.getRotation()).setScale(node.getScale());
    groupRoot.addChild(n);
    manifest.lods[g].push(tris(m));
  });
  node.dispose();
}
scene.addChild(groupRoot);
await doc.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 10, quantizeGeneric: 10 }));
// prune() drops the tiling UVs (no material uses them yet) and renumbers the atlas UVs to TEXCOORD_0;
// the game takes the lightmaps' channel from the colour map's, so both cases work
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const outGlb = path.join(OUT, 'pagoda_pilot.glb');
await io.write(outGlb, doc);
manifest.files['pagoda_pilot.glb'] = fs.statSync(outGlb).size;
fs.writeFileSync(path.join(OUT, 'pilot_manifest.json'), JSON.stringify(manifest, null, 1));
fs.rmSync(TMP, { recursive: true, force: true });
console.log(JSON.stringify(manifest, null, 1));
