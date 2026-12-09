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
// ---- street walk: the game's level system (HeroTreeSystem) on a street of surveyed-size trees.
// studio.html?walk=1&tier=high|medium|low[&stops=a,b,c][&wire=1]
// A row of angsanas 25 m apart on one side and yellow flames 15 m apart on the other (the spacing
// on Maxwell Rd and South Bridge Rd); the camera walks the footpath. Every stop records the
// renderer's own counts for the whole frame (camera passes and shadow map), the system's counts and
// its GPU memory estimate. window.__walk(i) moves to stop i and renders; window.__fadeAt(i, t)
// freezes the dissolve of the stop's nearest change at progress t (for the fade sheet).
const WALK_STOPS: Record<string, { pos: [number, number, number]; look: [number, number, number] }> = {
  // a single angsana (x = 0) from ~18 m (hero), ~41 m (level 1), ~100 m (level 2) and ~185 m (level 3 on
  // high, past the 176 m hysteresis)
  tree16: { pos: [10, 1.7, -12], look: [0, 8, 0] },
  tree40: { pos: [4, 1.7, -40], look: [0, 8, 0] },
  tree100: { pos: [3, 1.7, -100], look: [0, 8, 0] },
  tree185: { pos: [2, 1.7, -185], look: [0, 8, 0] },
  under: { pos: [1.5, 1.7, 3.2], look: [14, 6.5, 1] },
  underUp: { pos: [0.8, 1.7, 2.6], look: [4, 9, -2] },
  street: { pos: [-60, 1.7, 7], look: [40, 5, 6] },
  across: { pos: [-20, 1.7, 13], look: [10, 6, 0] },
  far: { pos: [-260, 1.7, 7], look: [0, 6, 6] },
  approach30: { pos: [-31, 1.7, 3.2], look: [0, 7, 1] },
  approach24: { pos: [-25, 1.7, 3.2], look: [0, 7, 1] },
};
async function walk() {
  const { HeroTreeSystem, HERO_TIERS } = await import('../../../src/game/trees/hero/system');
  const tier = (q.get('tier') || 'high') as 'low' | 'medium' | 'high';
  pipeline.setQuality(tier);
  const T = HERO_TIERS[tier];
  sun.shadow.mapSize.set(...((tier === 'high' ? [4096, 4096] : tier === 'medium' ? [2048, 2048] : [1024, 1024]) as [number, number]));
  const half = tier === 'high' ? 66 : tier === 'medium' ? 58 : 46;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 500), new THREE.MeshStandardMaterial({ color: '#8f8a82', roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(1200, 8), new THREE.MeshStandardMaterial({ color: '#45464a', roughness: 0.9 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.01, 9.5);
  road.receiveShadow = true;
  scene.add(road);
  const spots = [];
  for (let x = -300; x <= 300; x += 25) spots.push({ x, y: 0, z: 0, species: 'angsana', height: 18 + ((x * 7) % 5 + 5) % 5 * 0.8, girth: 3, yaw: x * 0.37 });
  for (let x = -297; x <= 300; x += 15) spots.push({ x, y: 0, z: 19, species: 'yellowFlame', height: 12 + ((x * 3) % 4 + 4) % 4 * 0.7, girth: 1.4, yaw: x * 0.53 });
  const sys = new HeroTreeSystem(scene, renderer, tier);
  await sys.build(spots);
  (window as any).__sys = sys;
  await new Promise<void>((res) => pipeline.loadDaySky(() => res(), () => res()));
  const dir = SUN_DIR.clone();
  const ws = Number(q.get('wind') ?? 0.6);
  WIND.uWind.value.set(0.9, 0.4).normalize().multiplyScalar(ws);
  renderer.info.autoReset = false;
  let time = 10;
  const place = (name: string) => {
    const st = WALK_STOPS[name];
    camera.fov = 60;
    camera.aspect = W / H;
    camera.near = 0.1;
    camera.position.set(...st.pos);
    camera.lookAt(new THREE.Vector3(...st.look));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // the game's shadow box: centred ahead of the camera, the tier's half-size
    const fwd = new THREE.Vector3(...st.look).sub(camera.position).setY(0).normalize();
    const ctr = camera.position.clone().addScaledVector(fwd, half * 0.5).setY(0);
    sun.target.position.copy(ctr);
    sun.position.copy(ctr).addScaledVector(dir, 150);
    const sc = sun.shadow.camera;
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 5; sc.far = 300;
    sc.updateProjectionMatrix();
  };
  const frame = (dt = 1 / 30) => {
    time += dt;
    sys.update(camera, time);
    renderer.info.reset();
    renderer.shadowMap.needsUpdate = true;
    pipeline.render(time);
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  };
  const tick = (dt: number) => {
    time += dt;
    sys.update(camera, time);
  };
  const settle = async () => {
    // let the dissolves finish and the heroes arrive from the worker (no rendering needed: the
    // levels and dissolves run on the clock)
    for (let i = 0; i < 4; i++) tick(0.4);
    for (let k = 0; k < 600; k++) {
      const pend = [...(sys as any).sets.values()].some((s: any) => [...s.heroes.values()].some((h: unknown) => h === 'pending'));
      if (!pend) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    for (let i = 0; i < 4; i++) tick(0.4);
  };
  (window as any).__walk = async (name: string) => {
    place(name);
    await settle();
    const r = frame(0);
    const st = { stop: name, tier, rendererCalls: r.calls, rendererTris: r.tris, ...sys.stats, memoryMB: +sys.memory().toFixed(1), levels: sys.levels().filter((l) => l.d < 80).map((l) => `${l.sp[0]}${l.v}:L${l.level}@${l.d}`).join(' ') };
    (window as any).__stats = st;
    hud.textContent = JSON.stringify(st, null, 1);
    return st;
  };
  // run to a stop, then step the camera to another and stop the clock part-way through the dissolve
  (window as any).__fadeAt = async (from: string, to: string, t: number) => {
    place(from);
    await settle();
    place(to);
    // first update starts the dissolves; then advance the clock to progress t and draw once
    tick(1e-4);
    const r = frame(t * 0.6);
    const st = { stop: `${from}->${to}@${t}`, tier, rendererCalls: r.calls, rendererTris: r.tris, ...sys.stats };
    (window as any).__stats = st;
    return st;
  };
  // the nearest tree to a stop, held part-way through a dissolve from level `prev` to its own level
  (window as any).__fadeSet = async (name: string, prev: number, t: number) => {
    place(name);
    await settle();
    const trees = (sys as any).trees as { level: number; prev: number; t: number; dist: number; spot: { x: number; z: number } }[];
    const tr = trees.slice().sort((a, b) => a.dist - b.dist)[0];
    tr.prev = prev;
    tr.t = t;
    const r = frame(0);
    const st = { stop: `${name}:L${prev}->L${tr.level}@${t}`, tier, tree: [tr.spot.x, tr.spot.z], rendererCalls: r.calls, rendererTris: r.tris, ...sys.stats };
    (window as any).__stats = st;
    tr.prev = -1;
    tr.t = 1;
    return st;
  };
  (window as any).__ready = true;
}

(q.get('walk') ? walk() : main()).catch((e) => {
  console.error(e);
  hud.textContent = String(e?.stack || e);
  (window as any).__error = String(e?.message || e);
});
