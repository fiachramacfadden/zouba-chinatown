import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DAY_HAZE, RenderPipeline, SUN_DIR } from '../../src/game/renderPipeline';
import { REGISTRY, type Shot } from './registry';

// One object, built by the game's own code, on a neutral ground under the game's sky, sun, tone
// curve and post chain. URL: viewer.html?obj=<id>&variant=after|before&lod=0|1|2&shot=<name>
//   &hud=0 hides the text; &night=1 switches the object's night state if it has one and
//   lights the scene as the game's night (dark sky, moonlight levels, night bloom).
// The page sets window.__ready when the frame is final and window.__stats with the numbers.

const q = new URLSearchParams(location.search);
const objId = q.get('obj') || Object.keys(REGISTRY)[0];
const variant = (q.get('variant') || 'after') as 'after' | 'before';
const lod = Number(q.get('lod') || 0);
const shotName = q.get('shot') || 'threeq';
const hud = document.getElementById('hud')!;
if (q.get('hud') === '0') hud.className = 'off';

// same constants as GameEngine.ts (day)
const DAY_SUN = 4.0, DAY_SUN_COLOR = '#fff2df', DAY_ENV = 1.0, DAY_HEMI = 0.3, DAY_HEMI_SKY = '#e6e9ea', DAY_HEMI_GROUND = '#b49a7a';

const W = window.innerWidth, H = window.innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.debug.checkShaderErrors = true;
renderer.debug.onShaderError = (gl, program, _vs, fs) => {
  const msg = `${gl.getProgramInfoLog(program) || ''} ${gl.getShaderInfoLog(fs) || ''}`.slice(0, 500);
  console.error('[shader] compile failed: ' + msg);
  (window as any).__shaderError = msg;
};
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = DAY_HAZE.clone();
const camera = new THREE.PerspectiveCamera(48, W / H, 0.05, 2000);
const pipeline = new RenderPipeline(renderer, scene, camera, W, H);
pipeline.setQuality('high');
scene.environmentIntensity = DAY_ENV;

const hemi = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, DAY_HEMI);
scene.add(hemi);
const DUSK = q.get('dusk') === '1';
const NIGHT = q.get('night') === '1' || DUSK;
const sun = new THREE.DirectionalLight(DAY_SUN_COLOR, DAY_SUN);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.004;
sun.shadow.radius = 2.5;
scene.add(sun, sun.target);

// neutral ground: fine mid-grey concrete (procedural), wide enough to meet the haze
function groundTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const id = g.createImageData(S, S);
  let s = 12345;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  // two octaves of value noise plus grain
  const lat = (n: number) => Array.from({ length: n * n }, r);
  const a = lat(8), b = lat(32);
  const samp = (l: number[], n: number, u: number, v: number) => {
    const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (i: number, j: number) => l[((j % n) + n) % n * n + (((i % n) + n) % n)];
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = 122 + (samp(a, 8, x / S, y / S) - 0.5) * 3 + (samp(b, 32, x / S, y / S) - 0.5) * 7 + (r() - 0.5) * 20;
      const i = (y * S + x) * 4;
      id.data[i] = v * 1.0;
      id.data[i + 1] = v * 1.0;
      id.data[i + 2] = v * 1.0;
      id.data[i + 3] = 255;
    }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(150, 150);
  t.anisotropy = 8;
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.93, metalness: 0 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
ground.name = 'workshopGround';
scene.add(ground);

function applyShot(s: Shot, box: THREE.Box3) {
  camera.fov = s.fov ?? 40;
  camera.position.set(...s.pos);
  camera.up.set(...(s.up ?? [0, 1, 0]));
  camera.lookAt(new THREE.Vector3(...s.target));
  camera.near = 0.02;
  camera.updateProjectionMatrix();
  // sun: the game's own direction unless the shot rakes (low, across the surface)
  const dir = s.sun ? new THREE.Vector3(Math.cos(s.sun.el) * Math.sin(s.sun.az), Math.sin(s.sun.el), Math.cos(s.sun.el) * Math.cos(s.sun.az)) : SUN_DIR.clone();
  const c = box.getCenter(new THREE.Vector3());
  const tgt = s.sun ? new THREE.Vector3(...s.target) : c;
  const half = s.sun ? Math.max(1.2, new THREE.Vector3(...s.pos).distanceTo(tgt) * 1.6) : Math.max(1.5, box.getSize(new THREE.Vector3()).length() * 0.62);
  sun.target.position.copy(tgt);
  sun.position.copy(tgt).addScaledVector(dir, 60);
  const sc = sun.shadow.camera;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = 130;
  sc.updateProjectionMatrix();
  sun.intensity = DAY_SUN * (s.sunScale ?? 1);
  scene.environmentIntensity = DAY_ENV * (s.envScale ?? 1);
  hemi.intensity = DAY_HEMI * (s.hemiScale ?? 1);
  if (NIGHT) applyNight();
}

/** The game's night (GameEngine.toggleTimeOfDay): same sky colour, light levels, bloom and grade. */
function applyNight() {
  if (DUSK) {
    // the game's blue hour (GameEngine.applyNightAmbient with dusk set): the sky is the light, lamps are on
    scene.background = new THREE.Color('#5a6f9c');
    scene.environmentIntensity = 0.9;
    pipeline.setNight(true, true);
    scene.fog = new THREE.FogExp2('#6c7ea6', 0.0013);
    hemi.color.set('#8fa6d8');
    hemi.groundColor.set('#5b5048');
    hemi.intensity = 0.35;
    sun.intensity = 0;
    return;
  }
  scene.background = new THREE.Color('#121826');
  scene.environmentIntensity = 0.2;
  pipeline.setNight(true);
  scene.fog = new THREE.FogExp2('#26272d', 0.0018);
  hemi.color.set('#6f80a0');
  hemi.intensity = 0.5;
  sun.color.set('#a9bcd8');
  sun.intensity = 0.45;
}

function stats(root: THREE.Object3D) {
  let tris = 0, meshes = 0;
  const texAll = new Set<THREE.Texture>();
  let maxPerMat = 0;
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    meshes++;
    const g = m.geometry;
    const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    tris += n * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1);
    for (const mat of ([] as THREE.Material[]).concat(m.material)) mats.add(mat);
  });
  for (const mat of mats) {
    const own = new Set<THREE.Texture>();
    let samplers = 0;
    for (const v of Object.values(mat as unknown as Record<string, unknown>)) if ((v as THREE.Texture)?.isTexture) { own.add(v as THREE.Texture); samplers++; }
    const extra = (mat.userData.extraSamplers as THREE.Texture[] | undefined) ?? [];
    extra.forEach((t) => own.add(t));
    samplers += extra.length;
    own.forEach((t) => texAll.add(t));
    maxPerMat = Math.max(maxPerMat, samplers);
  }
  let texBytes = 0;
  const sizes: string[] = [];
  for (const t of texAll) {
    const im = t.image as { width?: number; height?: number } | undefined;
    const w = im?.width ?? 0, h = im?.height ?? 0;
    texBytes += w * h * 4 * (t.generateMipmaps ? 1.33 : 1);
    sizes.push(`${w}x${h}`);
  }
  return { tris: Math.round(tris), meshes, materials: mats.size, textures: texAll.size, maxSamplersPerMaterial: maxPerMat, textureSizes: sizes.sort(), textureMB: +(texBytes / 1048576).toFixed(1) };
}

async function main() {
  const entry = REGISTRY[objId];
  if (!entry) throw new Error(`unknown object "${objId}": ${Object.keys(REGISTRY).join(', ')}`);
  const t0 = performance.now();
  const obj = await entry.build({ variant, lod, night: NIGHT });
  const buildMs = Math.round(performance.now() - t0);
  // &clay=1: plain grey on every part, to judge the modelling without its surfaces
  const clay = q.get('clay') === '1' ? new THREE.MeshStandardMaterial({ color: '#9a9a96', roughness: 0.62, metalness: 0 }) : null;
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && clay) m.material = clay;
    if (m.isMesh) { if (m.userData.noShadow !== true) m.castShadow = true; m.receiveShadow = true; }
  });
  scene.add(obj);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const shot = entry.shots[shotName] ?? entry.shots.threeq;
  applyShot(shot, box);
  // an entry under a roof can ask for the game's eye adaptation (GameEngine: 1 + 0.9 under a roof by day)
  const adapt = obj.userData.adapt as number | undefined;
  if (adapt && !NIGHT) (pipeline as any).setAdapt?.(adapt);

  await new Promise<void>((res) => pipeline.loadDaySky(() => res(), () => res()));
  // the visible sky dome arrives separately
  for (let i = 0; i < 100 && !scene.getObjectByName('photoSky'); i++) await new Promise((r) => setTimeout(r, 100));
  if (NIGHT) { const sky = scene.getObjectByName('photoSky'); if (sky) sky.visible = false; applyNight(); }

  let controls: OrbitControls | null = null;
  if (q.get('orbit') === '1') {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...shot.target);
  }
  const st = { object: objId, variant, lod, shot: shotName, buildMs, ...stats(obj), ...((obj.userData.stats as Record<string, unknown> | undefined) ?? {}) };
  (window as any).__stats = st;
  hud.textContent = `${objId} · ${variant} · LOD${lod} · ${shotName}\n${st.tris} tris · ${st.meshes} draws · ${st.textures} textures (${st.textureMB} MB, max ${st.maxSamplersPerMaterial}/material)\nbuild ${buildMs} ms`;
  let frames = 0;
  const loop = () => {
    controls?.update();
    renderer.shadowMap.needsUpdate = true;
    pipeline.render(0.37); // fixed time: the film grain is the same in every capture
    if (++frames === 4) (window as any).__ready = true;
    if (controls || frames < 4) requestAnimationFrame(loop);
  };
  loop();
}
main().catch((e) => {
  console.error(e);
  hud.textContent = String(e?.stack || e);
  (window as any).__error = String(e?.message || e);
});
