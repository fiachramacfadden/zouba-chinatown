// Hero vehicle workshop: one car in a studio (or under the game's daylight), from any camera.
//
//   /tools/vehicles/hero/viewer.html?stage=surfaces&mat=zebra&cam=persp:-4,1.4,5,0,0.6,0,32
//
// stage: surfaces | full          mat: final | zebra | clay | normals
// lod:   0 | 1 | 2 | 3 (stage=full): that level of detail; left out, the studio build. __stats.lod has its numbers.
// cam:   persp:x,y,z,tx,ty,tz,fov   or   ortho:side|front|rear|top[,halfHeight[,cx,cy]]
// env:   studio | day             pts=1 draws the measured points (docs/vehicles/REFS.md) over the picture
// Sets window.__ready and window.__stats.
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { buildHeroSurfaces, buildHeroPanels, buildHeroTaxi } from '../../../src/game/vehicles/hero/index';
import { heroMaterial } from '../../../src/game/vehicles/hero/materials';
import type { HeroPart } from '../../../src/game/vehicles/hero/types';
import { MEASURED } from '../../../src/game/vehicles/hero/measured';
import { studioEnvironment, contactShadow } from './studio';
import { streetSet } from './street';

const q = new URLSearchParams(location.search);
const W = Number(q.get('w') ?? innerWidth), H = Number(q.get('h') ?? innerHeight);
const MAT = q.get('mat') ?? 'final', STAGE = q.get('stage') ?? 'full', ENV = q.get('env') ?? 'studio';
const CAM = q.get('cam') ?? 'persp:-4.2,1.5,5.2,0,0.62,0,30';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = Number(q.get('exp') ?? 1.0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();

function zebraMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { k: { value: Number(q.get('zk') ?? 26) }, ax: { value: q.get('zax') === 'x' ? 1 : 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float k; uniform float ax; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 n = normalize(vN); vec3 v = normalize(vP - cameraPosition); vec3 r = reflect(v, n);
        // light tubes running along the car (or, zax=x, across it): stripes by the reflection's angle about that axis
        float a = ax > 0.5 ? atan(r.y, r.z) : atan(r.y, r.x); float s = fract(a * k / 6.2831853);
        float w = fwidth(a * k / 6.2831853); float z = smoothstep(0.5 - w, 0.5 + w, abs(s - 0.5) * 2.0);
        float lam = 0.5 + 0.5 * dot(n, normalize(vec3(-0.3, 0.8, 0.5)));
        gl_FragColor = vec4(mix(vec3(0.03), vec3(0.96), z) * (0.75 + 0.25 * lam), 1.0); }`,
  });
}
function normalsMaterial() { return new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }); }

const clay = new THREE.MeshPhysicalMaterial({ color: '#8d9198', roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
const paint = new THREE.MeshPhysicalMaterial({ color: '#1f6ee8', roughness: 0.45, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });
const mat = MAT === 'zebra' ? zebraMaterial() : MAT === 'normals' ? normalsMaterial() : MAT === 'clay' ? clay : paint;

const t0 = performance.now();
let lodStats: unknown;
// stage=parts&mod=<file under src/game/vehicles/hero>&fn=<export>&args=<json array>: show the HeroPart[] one builder returns
async function partsPreview() {
  const mods = import.meta.glob('../../../src/game/vehicles/hero/*.ts');
  const mod = (await mods[`../../../src/game/vehicles/hero/${q.get('mod')}.ts`]()) as Record<string, (...a: unknown[]) => HeroPart[]>;
  const parts = mod[q.get('fn') ?? 'preview'](...JSON.parse(q.get('args') ?? '[]'));
  const g = new THREE.Group();
  for (const p of parts) {
    const m = new THREE.Mesh(p.geometry, MAT === 'final' ? (typeof p.mat === 'string' ? heroMaterial(p.mat) : p.mat) : mat);
    m.name = p.name;
    m.castShadow = p.castShadow ?? true;
    m.receiveShadow = true;
    if (p.transparent) m.renderOrder = 3;
    g.add(m);
  }
  return g;
}
const car = STAGE === 'parts' ? await partsPreview() : STAGE === 'surfaces' ? buildHeroSurfaces(mat, { tol: Number(q.get('tol') ?? 0.00015) })         : STAGE === 'full' ? (() => {
            // lod=0..3 builds that level of detail (src/game/vehicles/hero/lod.ts) at its own tolerance; without it
            // the studio build. merge=1 merges level 0 by node and material, as the game does.
            const lod = q.has('lod') ? (Number(q.get('lod')) as 0 | 1 | 2 | 3) : undefined;
            const c = buildHeroTaxi({ override: MAT === 'final' ? undefined : mat, lod, tol: q.has('tol') ? Number(q.get('tol')) : undefined, merge: q.has('merge') ? q.get('merge') === '1' : undefined });
            lodStats = c.stats;
            // open=doorFL:0.8,bonnet:1 swings opening panels (0 shut, 1 fully open)
            for (const kv of (q.get('open') ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split(':'); c.open(k as never, Number(v ?? 1)); }
            return c.group;
          })()
        : STAGE === 'panels' ? buildHeroPanels({ mat: MAT === 'final' ? undefined : mat, tol: Number(q.get('tol') ?? 0.00015) }) : buildHeroSurfaces(mat);
const buildMs = performance.now() - t0;
scene.add(car);

// camera
let camera: THREE.Camera;
{
  const [kind, rest] = CAM.split(':');
  if (kind === 'ortho') {
    const a = rest.split(',');
    const view = a[0], hh = Number(a[1] ?? 0.95), cx = Number(a[2] ?? 0), cy = Number(a[3] ?? (view === 'top' ? 0 : 0.74));
    const c = new THREE.OrthographicCamera(-hh * (W / H), hh * (W / H), hh, -hh, 0.1, 60);
    if (view === 'side') { c.position.set(20, cy, cx); c.lookAt(0, cy, cx); }
    else if (view === 'sideR') { c.position.set(-20, cy, cx); c.lookAt(0, cy, cx); }
    else if (view === 'front') { c.position.set(cx, cy, 20); c.lookAt(cx, cy, 0); }
    else if (view === 'rear') { c.position.set(cx, cy, -20); c.lookAt(cx, cy, 0); }
    else { c.position.set(cy, 20, cx); c.up.set(1, 0, 0); c.lookAt(cy, 0, cx); }
    camera = c;
  } else if (kind === 'photo') {
    // a solved photograph camera: f (pixels at the photo's height H0), H0, then R (row-major, 9) and t (3), OpenCV axes
    const n = rest.split(',').map(Number);
    const c = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(n[1] / 2 / n[0])), W / H, 0.05, 200);
    const R = n.slice(2, 11), t = n.slice(11, 14);
    const view = new THREE.Matrix4().set(R[0], R[1], R[2], t[0], -R[3], -R[4], -R[5], -t[1], -R[6], -R[7], -R[8], -t[2], 0, 0, 0, 1);
    c.matrixAutoUpdate = false;
    c.matrixWorld.copy(view).invert();
    c.matrixWorldInverse.copy(view);
    c.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    camera = c;
  } else {
    const n = rest.split(',').map(Number);
    const c = new THREE.PerspectiveCamera(n[6] ?? 30, W / H, 0.02, 200);
    c.position.set(n[0], n[1], n[2]);
    c.lookAt(n[3], n[4], n[5]);
    camera = c;
  }
  (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
}

if (q.get('pts')) {
  const view = CAM.startsWith('ortho:') ? CAM.slice(6).split(',')[0] : '';
  const pos: number[] = [], col: number[] = [];
  for (const m of MEASURED) {
    if (view && m.view !== view && !(view === 'sideR' && m.view === 'side')) continue;
    pos.push(view === 'sideR' ? -m.p[0] : m.p[0], m.p[1], m.p[2]);
    const c = new THREE.Color(m.grade === 'A' ? '#ff2a2a' : m.grade === 'B' ? '#ffd21f' : '#32e0ff');
    col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: Number(q.get('ptsize') ?? 7), sizeAttenuation: false, vertexColors: true, depthTest: false, toneMapped: false }));
  p.renderOrder = 10;
  scene.add(p);
}

(async () => {
  const errs: string[] = [];
  let street: THREE.Object3D | undefined;
  try {
    if (MAT === 'zebra' || MAT === 'normals') scene.background = new THREE.Color('#3a3d42');
    else if (ENV === 'day') {
      const hdr = await new RGBELoader().loadAsync('/textures/env_kloppenheim_03_1k.hdr');
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture;
      scene.background = hdr;
      scene.backgroundBlurriness = 0.06;
    } else if (ENV === 'street') {
      // a roadside built in code (street.ts): sun, asphalt, kerb, railing, trees; reflections photographed from the car's place.
      // sun=az,el,power (degrees from the car's nose toward its left, elevation)
      const hdr = await new RGBELoader().loadAsync('/textures/env_kloppenheim_03_1k.hdr');
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const s = (q.get('sun') ?? '').split(',').filter(Boolean).map(Number);
      const st = streetSet(renderer, scene, hdr, { sunAz: s[0], sunEl: s[1], sunPower: s[2] });
      scene.environmentIntensity = Number(q.get('envi') ?? 0.45);
      if (q.get('reflect') !== '0') st.reflect([car]);
      else scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture;
      street = st.set;
    } else studioEnvironment(renderer, scene);
    if (MAT !== 'zebra' && MAT !== 'normals' && q.get('ground') !== '0') scene.add(contactShadow(renderer, scene, car, { road: ENV !== 'street', skip: street }));
  } catch (e) { errs.push(String(e)); }
  renderer.render(scene, camera);
  let tris = 0;
  car.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3; });
  (window as unknown as Record<string, unknown>).__stats = { tris, buildMs: Math.round(buildMs), calls: renderer.info.render.calls, errs, lod: lodStats };
  (window as unknown as Record<string, unknown>).__redraw = () => renderer.render(scene, camera);
  // for probing from a capture script: what lies along a ray from the camera through pixel (px, py)
  (window as unknown as Record<string, unknown>).__probe = (px: number, py: number) => {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((px / W) * 2 - 1, 1 - (py / H) * 2), camera);
    return rc.intersectObject(car, true).slice(0, 14).map((h) => `${h.distance.toFixed(3)} ${h.object.name} [${((h.object as THREE.Mesh).material as THREE.Material).name}]`);
  };
  (window as unknown as Record<string, unknown>).__ready = true;
})();
