import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DAY_HAZE, DAY_FOG_DENSITY, RenderPipeline, SUN_DIR } from '../../../src/game/renderPipeline';
import { sgtDate, sunPosition } from '../../../src/game/env/sunPosition';
import { HERO_SPECIES } from '../../../src/game/trees/hero/species/index';
import { buildHeroTree, type HeroTreeOpts } from '../../../src/game/trees/hero/heroTree';
import { WIND } from '../../../src/game/trees/hero/wind';
import { SHOTS, type TreeShot } from './shots';

// Tree studio: one hero tree under the game's own light (the midday and blue-hour constants of
// GameEngine.ts, merged from the realism branch), on plain ground or in a street verge.
// studio.html?sp=angsana&shot=<name>&light=day|dusk&seed=1&level=0&clay=1&t=<wind time>&orbit=1

const q = new URLSearchParams(location.search);
const spId = q.get('sp') || 'angsana';
const shotName = q.get('shot') || 'whole';
const hud = document.getElementById('hud')!;
if (q.get('hud') === '0') hud.className = 'off';
const shot: TreeShot = SHOTS[shotName] ?? SHOTS.whole;
const light = q.get('light') || shot.light || 'day';

// GameEngine.ts day constants (am-realism)
const DAY_SUN = 3.6, DAY_SUN_COLOR = '#fffaf2', DAY_ENV = 1.0, DAY_HEMI = 0.1, DAY_HEMI_SKY = '#dfe6f0', DAY_HEMI_GROUND = '#b49a7a';

const W = window.innerWidth, H = window.innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.debug.checkShaderErrors = true;
renderer.debug.onShaderError = (gl, program, _vs, fs) => {
  const msg = `${gl.getProgramInfoLog(program) || ''} ${gl.getShaderInfoLog(fs) || ''}`.slice(0, 800);
  console.error('[shader] compile failed: ' + msg);
  (window as any).__shaderError = msg;
};
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = DAY_HAZE.clone();
scene.fog = new THREE.FogExp2(DAY_HAZE.clone(), DAY_FOG_DENSITY);
const camera = new THREE.PerspectiveCamera(40, W / H, 0.02, 3000);
const pipeline = new RenderPipeline(renderer, scene, camera, W, H);
pipeline.setQuality('high');
scene.environmentIntensity = DAY_ENV;
const hemi = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, DAY_HEMI);
scene.add(hemi);
const sun = new THREE.DirectionalLight(DAY_SUN_COLOR, DAY_SUN);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

function applyDusk() {
  // GameEngine.applyNightAmbient with dusk set: the blue hour, sun below the horizon
  scene.background = new THREE.Color('#5a6f9c');
  scene.environmentIntensity = 0.9;
  scene.fog = new THREE.FogExp2(new THREE.Color('#6c7ea6'), 0.0013);
  hemi.color.set('#8fa6d8');
  hemi.groundColor.set('#5b5048');
  hemi.intensity = 0.35;
  sun.intensity = 0;
  pipeline.setNight(true, true);
}

function sunDir(): THREE.Vector3 {
  if (shot.sunTime) {
    const [hh, mm] = shot.sunTime;
    const d = sunPosition(sgtDate(2026, 12, 8, hh, mm)).direction;
    return new THREE.Vector3(d.x, d.y, d.z).normalize();
  }
  if (shot.sun) return new THREE.Vector3(Math.cos(shot.sun.el) * Math.sin(shot.sun.az), Math.sin(shot.sun.el), Math.cos(shot.sun.el) * Math.cos(shot.sun.az));
  return SUN_DIR.clone();
}

async function main() {
  const sp = HERO_SPECIES[spId];
  if (!sp) throw new Error('unknown species ' + spId);
  const seed = Number(q.get('seed') || shot.seed || 1);
  const t0 = performance.now();
  const opts: HeroTreeOpts = {
    level: Number(q.get('level') ?? shot.level ?? 0) as 0 | 1 | 2 | 3,
    leaves: q.get('leaves') !== '0' && shot.leaves !== false,
    season: (q.get('season') as HeroTreeOpts['season']) || shot.season,
    evening: light === 'dusk' || q.get('evening') === '1',
    verge: q.get('verge') !== '0' && shot.verge !== false,
    epiphytes: q.get('epi') !== '0',
  };
  const tree = await buildHeroTree(sp, seed, opts, renderer);
  const buildMs = Math.round(performance.now() - t0);
  if (q.get('clay') === '1') {
    const clay = new THREE.MeshStandardMaterial({ color: '#9a9a96', roughness: 0.7 });
    tree.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.bark) m.material = clay; });
  }
  if (q.get('sil') === '1') {
    // silhouette: the tree black on white, to compare outlines with photographs
    tree.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      m.material = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: src.alphaMap, alphaTest: src.alphaTest, side: src.side });
    });
  }
  scene.add(tree.group);
  if (shot.street) {
    const { buildStudioStreet } = await import('./street');
    scene.add(buildStudioStreet(tree, spId));
  } else {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: '#8d8a83', roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);
  }
  // camera from the shot, scaled to this tree
  const Ht = tree.height;
  const trunkR = tree.build.sk.trunkR;
  const P = (v: [number, number, number] | ((h: number, r: number, tr: number) => [number, number, number])) => (typeof v === 'function' ? v(Ht, tree.crownR, trunkR) : v);
  camera.fov = shot.fov ?? 40;
  camera.position.set(...P(shot.pos));
  camera.lookAt(new THREE.Vector3(...P(shot.target)));
  camera.near = shot.near ?? 0.05;
  camera.updateProjectionMatrix();
  // sun and its shadow box round the tree
  let dir = sunDir();
  let leafSpot: THREE.Vector3 | null = null;
  if (shot.leafAt) {
    // the lowest leaf on the outer crown, seen from outside at the shot's distance
    let best: THREE.Vector3 | null = null;
    let bestScore = -1e9;
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    tree.group.traverse((o) => {
      const im = o as THREE.InstancedMesh;
      if (!im.isInstancedMesh || im.name !== 'heroLeaves') return;
      const ao = im.geometry.attributes.leafAO as THREE.InstancedBufferAttribute;
      for (let i = 0; i < im.count; i += 2) {
        im.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        if (p.y < 3.2 || p.y > 6.5 || Math.hypot(p.x, p.z) < tree.crownR * 0.7) continue;
        // sunlit, open, on the rim, low enough to reach
        const score = ao.getX(i) * 3 - p.y * 0.2 + Math.hypot(p.x, p.z) / tree.crownR;
        if (score > bestScore) { bestScore = score; best = p.clone(); }
      }
    });
    leafSpot = best ?? new THREE.Vector3(tree.crownR * 0.8, 4, 0);
    const outward = new THREE.Vector3(leafSpot.x, 0, leafSpot.z).normalize();
    const camP = leafSpot.clone().addScaledVector(outward, shot.leafAt.dist).add(new THREE.Vector3(0, -shot.leafAt.dist * 0.35, 0));
    camera.position.copy(camP);
    camera.lookAt(leafSpot);
    // sun from behind the camera (front-lit) or behind the leaves (back-lit), 45 degrees up
    const toCam = camP.clone().sub(leafSpot).setY(0).normalize();
    const az = shot.leafAt.sun === 'front' ? toCam : toCam.clone().negate();
    dir = new THREE.Vector3(az.x * 0.7, 0.72, az.z * 0.7).normalize();
  }
  const half = shot.shadowHalf ?? Math.max(8, tree.crownR * 1.6 + 6);
  const ctr = leafSpot ? leafSpot.clone() : new THREE.Vector3(...(shot.shadowAt ? P(shot.shadowAt) : [0, Ht * 0.4, 0]));
  sun.target.position.copy(ctr);
  sun.position.copy(ctr).addScaledVector(dir, 80);
  const sc = sun.shadow.camera;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = 200;
  sc.updateProjectionMatrix();
  sun.intensity = DAY_SUN * (shot.sunScale ?? 1);

  await new Promise<void>((res) => pipeline.loadDaySky(() => res(), () => res()));
  for (let i = 0; i < 100 && !scene.getObjectByName('photoSky'); i++) await new Promise((r) => setTimeout(r, 100));
  if (light === 'dusk') {
    const sky = scene.getObjectByName('photoSky');
    if (sky) sky.visible = false;
    applyDusk();
  }
  if (q.get('sil') === '1') {
    const sky = scene.getObjectByName('photoSky');
    if (sky) sky.visible = false;
    scene.background = new THREE.Color('#ffffff');
    scene.fog = null;
    scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !tree.group.getObjectById(m.id)) m.visible = false; });
  }
  WIND.uTime.value = Number(q.get('t') || 0);
  const ws = Number(q.get('wind') ?? shot.wind ?? 0.6);
  WIND.uWind.value.set(0.9, 0.4).normalize().multiplyScalar(ws);
  let controls: OrbitControls | null = null;
  if (q.get('orbit') === '1') {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(new THREE.Vector3(...P(shot.target)));
  }
  const st = { species: spId, shot: shotName, seed, light, buildMs, ...tree.stats };
  (window as any).__stats = st;
  hud.textContent = Object.entries(st).map(([k, v]) => `${k}: ${v}`).join('\n');
  let frames = 0;
  const loop = () => {
    controls?.update();
    if (q.get('anim') === '1') WIND.uTime.value = performance.now() / 1000;
    renderer.shadowMap.needsUpdate = true;
    pipeline.render(0.37);
    if (++frames === 3) (window as any).__ready = true;
    if (controls || q.get('anim') === '1' || frames < 3) requestAnimationFrame(loop);
  };
  loop();
}
main().catch((e) => {
  console.error(e);
  hud.textContent = String(e?.stack || e);
  (window as any).__error = String(e?.message || e);
});
