#!/usr/bin/env node
// GLB integrity check without a browser or GPU (docs/perf/SLOWLINK.md).
//
//   node tools/perf/check-glb.mjs [dist-or-public-dir]
//
// Loads every .glb under <dir>/models with three's own GLTFLoader in node (meshopt through three's
// MeshoptDecoder, Draco through the decoder the game ships in <dir>/draco, images stubbed: pixels
// are not decoded, only the container is checked), then checks:
//  - every file parses and has the meshes / materials / textures it should;
//  - each Rocketbox avatar (rb/*.glb and its rb/lo copy) has a skinned mesh with its bones, the lo
//    copy has the same mesh, skin and material names as the full one, and rb/tex has its materials;
//  - the shared clip files (rb_m/rb_f_anims) still carry walk / jog / idle / talk / phone, and every
//    animated bone exists in the avatars' skeletons (so the crowd still animates);
//  - car.glb keeps its named wheels and body meshes and its UVs (the paint bakes need them).
// Exit code 1 on any failure.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

// --- minimal browser surface for GLTFLoader's image path (never decodes pixels)
class FakeImage {
  constructor() {
    this.width = 1;
    this.height = 1;
    this._l = {};
  }
  addEventListener(t, f) {
    (this._l[t] ||= []).push(f);
  }
  removeEventListener() {}
  set src(v) {
    this._src = v;
    setTimeout(() => {
      (this._l.load || []).forEach((f) => f({}));
      this.onload?.({});
    }, 0);
  }
  get src() {
    return this._src;
  }
}
globalThis.document ||= { createElementNS: () => new FakeImage(), createElement: () => new FakeImage() };
globalThis.self ||= globalThis;
globalThis.Image ||= FakeImage; // EXT_texture_webp support probe

const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');

/** decodeDracoFile() on the main thread with the shipped Emscripten decoder (no workers in node). */
async function nodeDraco(dracoDir) {
  const wrapper = path.join(dracoDir, 'draco_wasm_wrapper.js');
  const wasm = path.join(dracoDir, 'draco_decoder.wasm');
  if (!fs.existsSync(wrapper) || !fs.existsSync(wasm)) return null;
  const ctx = { module: {}, console, WebAssembly, Promise, setTimeout, clearTimeout, TextDecoder, performance };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(wrapper, 'utf8'), ctx);
  const factory = ctx.DracoDecoderModule || ctx.module.exports;
  const draco = await new Promise((resolve) => factory({ wasmBinary: fs.readFileSync(wasm), onModuleLoaded: resolve }));
  return {
    decodeDracoFile(buffer, callback, attributeIDs, attributeTypes, _cs, onError = () => {}) {
      try {
        const decoder = new draco.Decoder();
        const array = new Int8Array(buffer);
        const mesh = new draco.Mesh();
        const status = decoder.DecodeArrayToMesh(array, array.byteLength, mesh);
        if (!status.ok() || mesh.ptr === 0) throw new Error('Draco decode failed: ' + status.error_msg());
        const geometry = new THREE.BufferGeometry();
        for (const name in attributeIDs) {
          const att = decoder.GetAttributeByUniqueId(mesh, attributeIDs[name]);
          const Type = globalThis[attributeTypes[name]];
          const n = mesh.num_points() * att.num_components();
          const bytes = n * Type.BYTES_PER_ELEMENT;
          const dt = { Float32Array: draco.DT_FLOAT32, Int8Array: draco.DT_INT8, Int16Array: draco.DT_INT16, Int32Array: draco.DT_INT32, Uint8Array: draco.DT_UINT8, Uint16Array: draco.DT_UINT16, Uint32Array: draco.DT_UINT32 }[attributeTypes[name]];
          const ptr = draco._malloc(bytes);
          decoder.GetAttributeDataArrayForAllPoints(mesh, att, dt, bytes, ptr);
          const arr = new Type(draco.HEAPF32.buffer, ptr, n).slice();
          draco._free(ptr);
          geometry.setAttribute(name, new THREE.BufferAttribute(arr, att.num_components()));
        }
        const ni = mesh.num_faces() * 3;
        const ip = draco._malloc(ni * 4);
        decoder.GetTrianglesUInt32Array(mesh, ni * 4, ip);
        geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(draco.HEAPF32.buffer, ip, ni).slice(), 1));
        draco._free(ip);
        draco.destroy(mesh);
        draco.destroy(decoder);
        callback(geometry);
      } catch (e) {
        onError(e);
      }
      return Promise.resolve();
    },
    preload() {
      return this;
    },
    dispose() {},
  };
}

export async function checkGlbs(dir = path.join(ROOT, 'dist')) {
  const modelsDir = path.join(dir, 'models');
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const draco = await nodeDraco(path.join(dir, 'draco'));
  if (draco) loader.setDRACOLoader(draco);
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.glb') && files.push(path.join(d, e.name))));
  walk(modelsDir);
  const parse = (f) =>
    new Promise((resolve, reject) => {
      const b = fs.readFileSync(f);
      loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', resolve, reject);
    });
  let fail = 0;
  const bad = (msg) => {
    fail = 1;
    console.log('  FAIL', msg);
  };
  const got = new Map();
  for (const f of files.sort()) {
    const rel = path.relative(modelsDir, f);
    try {
      const g = await parse(f);
      got.set(rel, g);
      let meshes = 0, skinned = 0, tris = 0;
      g.scene?.traverse((o) => {
        if (o.isMesh) {
          meshes++;
          const geo = o.geometry;
          tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
          if (!geo.attributes.position || geo.attributes.position.count === 0) bad(`${rel}: empty mesh ${o.name}`);
        }
        if (o.isSkinnedMesh) skinned++;
      });
      const mats = await g.parser.getDependencies('material');
      console.log(`  ok  ${rel.padEnd(44)} meshes ${String(meshes).padStart(3)}  skinned ${String(skinned).padStart(2)}  tris ${String(Math.round(tris)).padStart(7)}  materials ${mats.length}  clips ${g.animations.length}`);
    } catch (e) {
      bad(`${rel}: ${e?.message || e}`);
    }
  }

  // Rocketbox: skinning, lo/full parity, clips bind to bones
  const bones = new Set();
  for (const [rel, g] of got) {
    if (!/^rb\/(lo\/)?[^/]+\.glb$/.test(rel) || /rb_[mf]_anims/.test(rel)) continue;
    let sk = null;
    g.scene.traverse((o) => o.isSkinnedMesh && (sk = o));
    if (!sk) bad(`${rel}: no skinned mesh`);
    else sk.skeleton.bones.forEach((b) => bones.add(b.name));
    const lo = got.get('rb/lo/' + path.basename(rel));
    if (!rel.startsWith('rb/lo/') && lo) {
      const names = (x) => {
        const n = [];
        x.scene.traverse((o) => o.isMesh && n.push(o.name + '|' + (o.material?.name || '') + '|' + (o.isSkinnedMesh ? o.skeleton.bones.length : 0)));
        return n.sort().join(',');
      };
      if (names(g) !== names(lo)) bad(`${rel}: lo copy differs in meshes / materials / skin`);
      const tex = got.get('rb/tex/' + path.basename(rel));
      if (tex) {
        const tm = (await tex.parser.getDependencies('material')).map((m) => m.name).sort().join();
        const fm = (await g.parser.getDependencies('material')).map((m) => m.name).sort().join();
        if (tm !== fm) bad(`${rel}: rb/tex materials ${tm} != ${fm}`);
      }
    }
  }
  // Skinning: posed with the walk clip, the lo copy's skinned surface must sit on the full avatar's
  // (re-quantized positions come with re-computed inverse bind matrices).
  const clipsM = got.get('rb/rb_m_anims.glb')?.animations ?? [];
  const posed = (g, clip) => {
    const { SkeletonUtils } = globalThis.__su;
    const sc = SkeletonUtils.clone(g.scene);
    const mixer = new THREE.AnimationMixer(sc);
    if (clip) mixer.clipAction(clip).play();
    mixer.update(0.37);
    sc.updateMatrixWorld(true);
    const pts = [];
    const v = new THREE.Vector3();
    sc.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      o.skeleton.update();
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i);
        o.applyBoneTransform(i, v);
        pts.push(v.clone().applyMatrix4(o.matrixWorld));
      }
    });
    return pts;
  };
  globalThis.__su = { SkeletonUtils: await import('three/examples/jsm/utils/SkeletonUtils.js') };
  const walkClip = clipsM.find((c) => c.name === 'walk');
  for (const [rel, g] of got) {
    if (!/^rb\/[^/]+\.glb$/.test(rel) || /rb_[mf]_anims/.test(rel)) continue;
    const lo = got.get('rb/lo/' + path.basename(rel));
    if (!lo) continue;
    const A = posed(g, walkClip), B = posed(lo, walkClip);
    // one-sided distance from a sample of lo points to the nearest full point
    let worst = 0;
    for (let i = 0; i < B.length; i += 9) {
      let best = Infinity;
      for (const p of A) {
        const d = p.distanceToSquared(B[i]);
        if (d < best) best = d;
      }
      worst = Math.max(worst, Math.sqrt(best));
    }
    const h = A.reduce((m, p) => Math.max(m, p.y), 0);
    if (!(worst < 0.01)) bad(`${rel}: lo skinned surface off by ${(worst * 1000).toFixed(1)} mm (posed)`);
    else console.log(`  ok  ${rel.padEnd(44)} lo posed within ${(worst * 1000).toFixed(1)} mm (height ${h.toFixed(2)} m)`);
  }
  for (const a of ['rb/rb_m_anims.glb', 'rb/rb_f_anims.glb']) {
    const g = got.get(a);
    if (!g) {
      if (fs.existsSync(path.join(modelsDir, a))) bad(`${a}: did not load`);
      continue;
    }
    for (const c of ['walk', 'jog', 'idle', 'talk', 'phone']) {
      const clip = g.animations.find((x) => x.name === c);
      if (!clip || !clip.tracks.length || !(clip.duration > 0)) bad(`${a}: clip ${c} missing or empty`);
    }
    const unbound = new Set();
    for (const clip of g.animations) for (const t of clip.tracks) if (!bones.has(t.name.split('.')[0])) unbound.add(t.name.split('.')[0]);
    if (bones.size && unbound.size) bad(`${a}: tracks for bones no avatar has: ${[...unbound].slice(0, 6).join(', ')}`);
    else console.log(`  ok  ${a}: clips bind to the avatar skeletons (${bones.size} bones)`);
  }
  const car = got.get('car.glb');
  if (car) {
    let wheels = 0, uv = 0, meshes = 0;
    car.scene.traverse((o) => {
      if (o.name.toLowerCase().startsWith('wheel_')) wheels++;
      if (o.isMesh) {
        meshes++;
        if (o.geometry.attributes.uv) uv++;
      }
    });
    if (wheels < 4) bad(`car.glb: ${wheels} wheel nodes`);
    if (uv < meshes) bad(`car.glb: ${meshes - uv} meshes lost their UVs`);
    console.log(`  ok  car.glb: ${wheels} wheel nodes, UVs on ${uv}/${meshes} meshes`);
  }
  if (!draco) console.log('  note: no draco decoder in', dir, '- Draco files were not decoded');
  console.log(fail ? 'GLB check FAILED' : `GLB check passed (${got.size} files)`);
  return fail;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(await checkGlbs(path.resolve(process.argv[2] || path.join(ROOT, 'dist'))));
}
