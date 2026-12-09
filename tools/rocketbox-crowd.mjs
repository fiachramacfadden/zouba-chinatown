// The wider Rocketbox crowd, second step: FBX bodies to compact GLBs (public/models/rb/x/<name>.glb).
//
//   python3 tools/rocketbox-crowd.py <avatars> <prep>          (first: maps, masks, close-up maps)
//   npm i --no-save puppeteer-core gltfpack @gltf-transform/core@4 @gltf-transform/extensions@4 \
//     @gltf-transform/functions@4 meshoptimizer sharp
//   node tools/rocketbox-crowd.mjs <avatars> <prep> [name,name...]
//
// Same conversion as the first sixteen bodies: three.js FBXLoader in headless Chrome, Biped bones renamed to the
// Mixamo names the engine uses, a HeadTop_End bone, centimetres scaled to metres under an 'rb_scale' group; then
// gltfpack (meshopt geometry, quantised attributes) and WebP colour maps. Body and head 512 px, hair 256 px.
// No normal maps in the GLB (src/game/peopleHd.ts gives every body a flat one until its close-up maps stream in).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const [SRC, PREP, ONLY] = process.argv.slice(2);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public/models/rb/x');
const TMP = path.join(PREP, '_glb');
fs.mkdirSync(TMP, { recursive: true });
const require = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = (await import(require.resolve('puppeteer-core'))).default;
const { NodeIO } = await import(require.resolve('@gltf-transform/core'));
const { ALL_EXTENSIONS } = await import(require.resolve('@gltf-transform/extensions'));
const { textureCompress } = await import(require.resolve('@gltf-transform/functions'));
const { MeshoptDecoder, MeshoptEncoder } = await import(require.resolve('meshoptimizer'));
const sharp = (await import(require.resolve('sharp'))).default;
const GLTFPACK = path.join(path.dirname(require.resolve('gltfpack/package.json')), 'cli.js');

const people = fs.readdirSync(PREP).filter((n) => fs.existsSync(path.join(PREP, n, 'meta.json')))
  .filter((n) => !ONLY || ONLY.split(',').includes(n));

// static files: /three -> node_modules/three, /src -> Rocketbox avatars, /prep -> prepared maps
const roots = { three: path.join(ROOT, 'node_modules/three'), src: SRC, prep: PREP };
const MIME = { '.js': 'text/javascript', '.png': 'image/png', '.html': 'text/html' };
const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
window.THREE = THREE; window.GLTFExporter = GLTFExporter;
window.loadFbx = (url, dir, swap) => new Promise((res, rej) => {
  const mgr = new THREE.LoadingManager();
  mgr.addHandler(/\\.tga$/i, new TGALoader(mgr));
  mgr.setURLModifier((u) => {
    if (!/\\.(tga|png|jpg)$/i.test(u)) return u;
    const b = u.split(/[\\\\/]/).pop();
    // the prepared colour maps are loaded below: FBXLoader picks its loader from the original .tga name
    for (const [re] of swap) if (new RegExp(re, 'i').test(b)) return 'data:,';
    return /normal|specular/i.test(b) ? 'data:,' : dir + '/' + b;
  });
  let obj = null, done = false;
  const finish = async (o) => {
    const img = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
    const imgs = await Promise.all(swap.map(([, to]) => img(to)));
    o.traverse((c) => {
      if (!c.isMesh) return;
      for (const m of [].concat(c.material)) {
        const k = swap.findIndex(([re]) => new RegExp(re.replace('_color', ''), 'i').test(m.name) && !/opacity/i.test(m.name));
        if (k < 0) continue;
        const t = new THREE.Texture(imgs[k]); t.flipY = false; t.userData.prepared = true; t.needsUpdate = true;
        m.map = t;
      }
    });
    res(o);
  };
  mgr.onLoad = () => { done = true; if (obj) finish(obj); };
  new FBXLoader(mgr).load(url, (o) => { obj = o; if (done) finish(o); }, undefined, rej);
});
window.ready = true;
</script>`;
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/' || u === '/index.html') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
  const [, root, ...rest] = u.split('/');
  const base = roots[root];
  const f = base && path.join(base, ...rest);
  if (!f || !f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(8109, '127.0.0.1', r));

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', args: ['--use-angle=metal', '--mute-audio'], protocolTimeout: 600000,
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
page.on('console', (m) => { if (/missing|warn/i.test(m.text())) console.log(m.text().slice(0, 200)); });
await page.goto('http://127.0.0.1:8109/');
await page.waitForFunction('window.ready');

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;

for (const name of people) {
  const meta = JSON.parse(fs.readFileSync(path.join(PREP, name, 'meta.json'), 'utf8'));
  const b64 = await page.evaluate(async (name, body) => {
    const MAP = { Spine: 'Spine', Spine1: 'Spine1', Spine2: 'Spine2', Neck: 'Neck', Head: 'Head', Pelvis: 'Pelvis',
      R_Clavicle: 'RightShoulder', R_UpperArm: 'RightArm', R_Forearm: 'RightForeArm', R_Hand: 'RightHand',
      L_Clavicle: 'LeftShoulder', L_UpperArm: 'LeftArm', L_Forearm: 'LeftForeArm', L_Hand: 'LeftHand',
      R_Thigh: 'RightUpLeg', R_Calf: 'RightLeg', R_Foot: 'RightFoot', R_Toe0: 'RightToeBase',
      L_Thigh: 'LeftUpLeg', L_Calf: 'LeftLeg', L_Foot: 'LeftFoot', L_Toe0: 'LeftToeBase' };
    // children's skeletons are Bip02: the shared clips drive Bip01
    const rename = (n) => { n = n.replace(/^Bip02/, 'Bip01'); return MAP[n.replace(/^Bip01_/, '')] ?? n; };
    const o = await loadFbx(`/src/${body}/${body}.fbx`, `/src/${body}`,
      [['body_color', `/prep/${name}/body.png`], ['head_color', `/prep/${name}/head.png`]]);
    for (let w = 0; w < 200; w++) {
      let pending = false;
      o.traverse((c) => { if (c.isMesh) for (const m of [].concat(c.material)) if (m.map && m.map.image && !(m.map.image.data || m.map.image instanceof HTMLImageElement)) pending = true; });
      if (!pending) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const shrink = (tex, size, mime) => {
      const img = tex.image;
      if (!img || (!img.data && !(img instanceof HTMLImageElement))) { console.log('missing tex', tex.name); return null; }
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d');
      if (img instanceof HTMLImageElement) g.drawImage(img, 0, 0, size, size); // prepared maps: already glTF orientation
      else {
        const s = document.createElement('canvas'); s.width = img.width; s.height = img.height;
        s.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, img.width * img.height * 4), img.width, img.height), 0, 0);
        g.save(); if (tex.flipY) { g.translate(0, size); g.scale(1, -1); } g.drawImage(s, 0, 0, size, size); g.restore();
      }
      const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.userData.mimeType = mime;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    };
    o.animations = [];
    let mesh = null;
    o.traverse((c) => { if (c.isBone) c.name = rename(c.name); if (c.isSkinnedMesh) mesh = c; });
    const head = o.getObjectByName('Head');
    o.updateMatrixWorld(true);
    const top = new THREE.Bone(); top.name = 'HeadTop_End';
    const hw = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld);
    top.position.copy(head.worldToLocal(hw.clone().add(new THREE.Vector3(0, 18, 0))));
    head.children.unshift(top); top.parent = head;
    const mats = [].concat(mesh.material);
    mesh.material = mats.map((m) => {
      const isHead = /head/i.test(m.name), isOp = /opacity/i.test(m.name), isBody = /body/i.test(m.name);
      const kind = isOp ? 'hair' : isHead ? 'head' : isBody ? 'body' : 'extra';
      const sm = new THREE.MeshStandardMaterial({ name: 'rb_' + kind, roughness: isOp ? 0.6 : 0.8, metalness: 0 });
      // heads at 512 px (not the first sixteen's 1024): within 15 m peopleHd.ts streams the 2048 px face in, and this
      // keeps each body near 3 MB of GPU memory instead of 7
      if (m.map) sm.map = shrink(m.map, kind === 'hair' ? 256 : 512, isOp ? 'image/png' : 'image/jpeg');
      if (isOp) { sm.alphaTest = 0.4; sm.side = THREE.DoubleSide; }
      return sm;
    });
    const root = new THREE.Group(); root.name = 'RB_' + name;
    o.scale.setScalar(0.01); o.name = 'rb_scale';
    root.add(o);
    const buf = await new Promise((res, rej) => new GLTFExporter().parse(root, res, rej, { binary: true }));
    const u = new Uint8Array(buf); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { glb: btoa(s), mats: mats.map((m) => m.name) };
  }, name, meta.body);
  const raw = path.join(TMP, name + '.raw.glb'), packed = path.join(TMP, name + '.packed.glb');
  fs.writeFileSync(raw, Buffer.from(b64.glb, 'base64'));
  execFileSync('node', [GLTFPACK, '-i', raw, '-o', packed, '-cc', '-kn', '-km'], { stdio: 'pipe' });
  const doc = await io.read(packed);
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88, effort: 100 }));
  fs.writeFileSync(path.join(OUT, name + '.glb'), await io.writeBinary(doc));
  console.log(name.padEnd(22), b64.mats.join(','), (fs.statSync(path.join(OUT, name + '.glb')).size / 1024).toFixed(0) + ' KB');
}
await browser.close();
server.close();
