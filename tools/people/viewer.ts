import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RenderPipeline, SUN_DIR, DAY_HAZE } from '../../src/game/renderPipeline';
import { loadHero, type HeroPerson, type HeroLod } from '../../src/game/people/hero/heroPerson';
import { loadHeroImpostor } from '../../src/game/people/hero/heroLod';

// One character, built by the game's own code, under the game's tone curve and post chain.
//   viewer.html?name=auntie&lod=0&orbit=1&light=studio&clip=walk
// capture.mjs drives it through window.__shot(spec); by hand, the URL parameters give one shot.
// Lights: studio (soft key, fill, rim on a grey sweep), studioSide, studioTop, midday (the game's Pagoda St sun and
// sky), dusk (the game's blue hour plus a warm shop lamp), ffw (under a five-foot-way ceiling: no direct sun,
// bounced street light from one side).

export interface ShotSpec {
  cam: { pos: [number, number, number]; target: [number, number, number]; fov?: number };
  light?: 'studio' | 'studioSide' | 'studioTop' | 'midday' | 'dusk' | 'ffw';
  lod?: HeroLod;
  clay?: boolean;
  /** Turn her about the vertical (degrees). */
  yaw?: number;
  clip?: string | null;
  t?: number;
  expr?: Record<string, number>;
  /** 'street': stand her on the footway of the workshop's 30 m street set (kerbs, pavers, lamp posts, kiosk, bus stop). */
  scene?: 'street';
  /** Where she stands in the street set (x along the street, z across; the kerb face is z = 0, footway z < 0). */
  at?: [number, number];
  /** Eye direction: yaw, pitch, convergence (radians). */
  look?: [number, number, number?];
  /** Seconds of life (blink, breath, saccades) to run before the frame, deterministic. */
  life?: number;
  hide?: string[];
  flags?: Record<string, number | string | boolean>;
}

const q = new URLSearchParams(location.search);
const hud = document.getElementById('hud')!;
if (q.get('hud') === '0') hud.className = 'off';
const W = window.innerWidth, H = window.innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.debug.checkShaderErrors = true;
renderer.debug.onShaderError = (gl, program, _vs, fs) => {
  const msg = `${gl.getProgramInfoLog(program) || ''} ${gl.getShaderInfoLog(fs) || ''} ${gl.getShaderInfoLog(_vs) || ''}`.slice(0, 900);
  console.error('[shader] compile failed: ' + msg);
  (window as any).__shaderError = msg;
};
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.02, 500);
const pipeline = new RenderPipeline(renderer, scene, camera, W, H);
pipeline.setQuality('high');

const hemi = new THREE.HemisphereLight('#e6e9ea', '#b49a7a', 0.3);
const key = new THREE.DirectionalLight('#fff2df', 4);
key.castShadow = true;
key.shadow.mapSize.set(4096, 4096);
key.shadow.bias = -0.00015;
key.shadow.normalBias = 0.0025;
key.shadow.radius = 3;
const fill = new THREE.DirectionalLight('#dfe8ff', 0);
const rim = new THREE.DirectionalLight('#ffffff', 0);
const lamp = new THREE.PointLight('#ffb070', 0, 8, 2);
scene.add(hemi, key, key.target, fill, fill.target, rim, rim.target, lamp);

// floor and sweep
const floorMat = new THREE.MeshStandardMaterial({ color: '#8d8d8b', roughness: 0.9 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const ceiling = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 2.6), new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.9 }));
ceiling.position.set(0, 3.3, 0);
ceiling.castShadow = true;
const backWall = new THREE.Mesh(new THREE.BoxGeometry(8, 3.4, 0.2), new THREE.MeshStandardMaterial({ color: '#cfc6b2', roughness: 0.9 }));
backWall.position.set(0, 1.7, -1.4);
backWall.receiveShadow = true;
scene.add(ceiling, backWall);

let envDay: THREE.Texture | null = null;
let envStudio: THREE.Texture | null = null;
function studioEnv() {
  // a soft grey room with one large bright panel above-front: even, neutral reflections
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: '#5c5c5e', side: THREE.BackSide })));
  const p = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5), side: THREE.DoubleSide }));
  p.position.set(2, 7, 5);
  p.lookAt(0, 1.4, 0);
  s.add(p);
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.7, 1.9), side: THREE.DoubleSide }));
  p2.position.set(-8, 3, 2);
  p2.lookAt(0, 1.4, 0);
  s.add(p2);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return t;
}

function aim(l: THREE.DirectionalLight, dir: THREE.Vector3, target: THREE.Vector3, half = 1.3) {
  l.target.position.copy(target);
  l.position.copy(target).addScaledVector(dir.clone().normalize(), 20);
  const c = l.shadow.camera;
  c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 1; c.far = 40;
  c.updateProjectionMatrix();
}

function setLight(mode: NonNullable<ShotSpec['light']>, target: THREE.Vector3, half = 1.3) {
  const sky = scene.getObjectByName('photoSky');
  const studio = mode.startsWith('studio');
  pipeline.setNight(mode === 'dusk', mode === 'dusk');
  if (sky) sky.visible = mode === 'midday' || mode === 'ffw';
  ceiling.visible = backWall.visible = mode === 'ffw';
  scene.fog = null;
  fill.intensity = rim.intensity = lamp.intensity = 0;
  key.castShadow = true;
  if (studio) {
    scene.environment = envStudio;
    scene.environmentIntensity = 0.55;
    scene.background = new THREE.Color('#77777a');
    floorMat.color.set('#77777a');
    hemi.color.set('#ffffff'); hemi.groundColor.set('#8a8580'); hemi.intensity = 0.25;
    key.color.set('#fff6ea');
    const dir = mode === 'studio' ? new THREE.Vector3(0.55, 0.75, 0.9) : mode === 'studioSide' ? new THREE.Vector3(1, 0.25, 0.15) : new THREE.Vector3(0.05, 1, 0.25);
    key.intensity = 2.6;
    aim(key, dir, target);
    fill.intensity = mode === 'studio' ? 0.5 : 0.25;
    aim(fill, new THREE.Vector3(-1, 0.3, 0.6), target);
    rim.intensity = mode === 'studio' ? 1.2 : 0.6;
    aim(rim, new THREE.Vector3(-0.5, 0.6, -1), target);
  } else if (mode === 'midday') {
    scene.environment = envDay;
    scene.environmentIntensity = 1.0;
    scene.background = DAY_HAZE.clone();
    floorMat.color.set('#9a958c');
    // the game's own day constants (GameEngine.ts: DAY_SUN, DAY_SUN_COLOR, DAY_HEMI*, DAY_ENV)
    hemi.color.set('#dfe6f0'); hemi.groundColor.set('#b49a7a'); hemi.intensity = 0.1;
    key.color.set('#fffaf2'); key.intensity = 3.6;
    aim(key, SUN_DIR, target, half);
  } else if (mode === 'dusk') {
    scene.environment = envDay;
    scene.environmentIntensity = 0.9 * 0.12; // the day sky stands in for the blue-hour dome, dimmed to its level
    scene.background = new THREE.Color('#5a6f9c');
    floorMat.color.set('#8a8780');
    hemi.color.set('#8fa6d8'); hemi.groundColor.set('#5b5048'); hemi.intensity = 0.35;
    key.intensity = 0;
    key.castShadow = false;
    lamp.intensity = 9; // a shopfront lamp to one side, as on Pagoda St at the blue hour
    lamp.position.set(target.x + 1.6, 2.5, target.z + 1.3);
  } else {
    // five-foot way: sky and sun blocked overhead; light comes in low from the street side and bounces off the floor
    scene.environment = envDay;
    scene.environmentIntensity = 0.28;
    scene.background = DAY_HAZE.clone();
    floorMat.color.set('#a39a8a');
    hemi.color.set('#dcd6c8'); hemi.groundColor.set('#b9a88c'); hemi.intensity = 0.55;
    key.color.set('#fff2df'); key.intensity = 4.0;
    aim(key, SUN_DIR, target, 6); // the ceiling slab shades her; the sunlit street lies beyond
    fill.color.set('#fff0dc'); fill.intensity = 0.9; // street bounce from the open side
    aim(fill, new THREE.Vector3(0.3, 0.12, 1), target);
  }
}

const heroes = new Map<string, HeroPerson>();
let shown: HeroPerson | null = null;
async function hero(name: string, lod: HeroLod, clay: boolean, flags: Record<string, number | string | boolean> = {}) {
  const k = `${name}:${lod}:${clay}:${flags.clothes !== false}:${flags.props !== false}:${flags.hair !== false}`;
  let h = heroes.get(k);
  if (!h) {
    h = await loadHero({ name, lod, clay, clothes: flags.clothes !== false, props: flags.props !== false, hair: flags.hair !== false });
    heroes.set(k, h);
  }
  if (shown && shown !== h) scene.remove(shown.group);
  if (shown !== h) scene.add(h.group);
  shown = h;
  return h;
}

function stats(root: THREE.Object3D) {
  let tris = 0, meshes = 0;
  const tex = new Set<THREE.Texture>();
  let maxPerMat = 0;
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    meshes++;
    const g = m.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    for (const mat of ([] as THREE.Material[]).concat(m.material)) mats.add(mat);
  });
  for (const mat of mats) {
    let n = 0;
    const seen = new Set<THREE.Texture>();
    const add = (v: unknown) => { const t = v as THREE.Texture; if (t?.isTexture && !seen.has(t)) { seen.add(t); tex.add(t); n++; } };
    for (const v of Object.values(mat as unknown as Record<string, unknown>)) add(v);
    for (const t of (mat.userData.ownTextures as THREE.Texture[] | undefined) ?? []) add(t);
    maxPerMat = Math.max(maxPerMat, n);
  }
  let bytes = 0;
  for (const t of tex) {
    const im = t.image as { width?: number; height?: number } | undefined;
    bytes += (im?.width ?? 0) * (im?.height ?? 0) * 4 * (t.generateMipmaps ? 1.33 : 1);
  }
  let geo = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    for (const a of Object.values(m.geometry.attributes)) geo += (a as THREE.BufferAttribute).array.byteLength;
    for (const list of Object.values(m.geometry.morphAttributes)) for (const a of list) geo += (a as THREE.BufferAttribute).array.byteLength;
    if (m.geometry.index) geo += m.geometry.index.array.byteLength;
  });
  const parts: Record<string, number> = {};
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; const k = m.name.replace(/^[a-z]+_/, '').replace(/\d+$/, '') || 'other'; parts[k] = (parts[k] ?? 0) + Math.round((g.index ? g.index.count : g.attributes.position.count) / 3); } });
  return { parts, tris: Math.round(tris), draws: meshes, materials: mats.size, textures: tex.size, maxTexturesPerMaterial: maxPerMat, textureMB: +(bytes / 1048576).toFixed(1), geometryMB: +(geo / 1048576).toFixed(1) };
}

// the street set of the object workshop, by day and lit for dusk
const streets = new Map<boolean, THREE.Object3D>();
let kerbH = 0.125;
async function street(night: boolean) {
  let g = streets.get(night);
  if (!g) {
    const [{ default: build }, K] = await Promise.all([import('../workshop/entries/street_set'), import('../../src/game/objects/groundKit')]);
    kerbH = K.KERB.h;
    g = await build({ variant: 'after', lod: 0, night });
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.receiveShadow = true; m.castShadow = !m.userData.noShadow; } });
    streets.set(night, g);
    scene.add(g);
  }
  for (const [k, v] of streets) v.visible = k === night;
  return g;
}

let controls: OrbitControls | null = null;
let farCard: THREE.Mesh | null = null;
async function shot(s: ShotSpec) {
  if (s.lod === 3) {
    // the far level is a card: show it alone
    farCard ??= await loadHeroImpostor(q.get('name') || 'auntie');
    if (shown) { scene.remove(shown.group); shown = null; }
    scene.add(farCard);
    farCard.userData.yaw = ((s.yaw ?? 0) * Math.PI) / 180;
    for (const v of streets.values()) v.visible = false;
    floor.visible = true;
    camera.fov = s.cam.fov ?? 40;
    camera.position.set(...s.cam.pos);
    const t3 = new THREE.Vector3(...s.cam.target);
    camera.lookAt(t3);
    camera.updateProjectionMatrix();
    setLight(s.light ?? 'studio', new THREE.Vector3(0, t3.y, 0));
    for (let i = 0; i < 3; i++) { pipeline.render(0.37); await new Promise((r) => requestAnimationFrame(() => r(null))); }
    return { tris: 2, draws: 1, materials: 1, textures: 1, maxTexturesPerMaterial: 1, textureMB: +(((farCard.material as THREE.MeshBasicMaterial).map!.image.width * (farCard.material as THREE.MeshBasicMaterial).map!.image.height * 4 * 1.33) / 1048576).toFixed(1), geometryMB: 0 };
  }
  if (farCard) scene.remove(farCard);
  const h = await hero(q.get('name') || 'auntie', (s.lod ?? 0) as HeroLod, !!s.clay, s.flags);
  h.group.rotation.y = ((s.yaw ?? 0) * Math.PI) / 180;
  const inStreet = s.scene === 'street';
  if (inStreet) await street(s.light === 'dusk');
  else for (const v of streets.values()) v.visible = false;
  const off = inStreet ? new THREE.Vector3(s.at?.[0] ?? -0.2, kerbH, s.at?.[1] ?? -1.6) : new THREE.Vector3();
  h.group.position.copy(off);
  floor.visible = !inStreet;
  h.play(s.clip ?? null, 0);
  if (s.clip) h.seek(s.t ?? 0);
  h.setExpression(s.expr ?? {});
  if (s.look && h.eyes) h.eyes.look(s.look[0], s.look[1], s.look[2] ?? 0);
  (h as any).applyShot?.(s);
  h.update(0); // life stands her on her soles and settles what she carries
  if (s.life && h.life) { const n = Math.round(s.life * 60); for (let i = 0; i < n; i++) h.update(1 / 60); }
  h.group.traverse((o) => { if (s.hide) o.visible = !s.hide.some((n) => o.name.includes(n)) || !(o as THREE.Mesh).isMesh; });
  // flags.xray: draw the parts whose name contains this string in red over everything (to find buried geometry)
  h.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const hit = typeof s.flags?.xray === 'string' && m.name.includes(s.flags.xray as string);
    if (hit && !m.userData.xray) { m.userData.xray = m.material; m.material = new THREE.MeshBasicMaterial({ color: '#ff2020', depthTest: false }); m.renderOrder = 99; }
    else if (!hit && m.userData.xray) { m.material = m.userData.xray; m.userData.xray = null; }
  });
  // flags.skinScatter 'r,g,b', flags.skinThrough n: the skin shader's knobs, for tuning shots
  h.group.traverse((o) => {
    const u = ((o as THREE.Mesh).material as THREE.Material | undefined)?.userData?.skin;
    if (!u) return;
    u.base ??= { s: u.skScatter.value.clone(), t: u.skTranslucency.value };
    u.skScatter.value.copy(u.base.s);
    u.skTranslucency.value = u.base.t;
    if (typeof s.flags?.skinScatter === 'string') u.skScatter.value.fromArray((s.flags.skinScatter as string).split(',').map(Number));
    if (typeof s.flags?.skinThrough === 'number') u.skTranslucency.value = s.flags.skinThrough as number;
  });
  h.group.updateMatrixWorld(true);
  camera.fov = s.cam.fov ?? 40;
  camera.position.set(...s.cam.pos).add(off);
  const tgt = new THREE.Vector3(...s.cam.target).add(off);
  camera.lookAt(tgt);
  camera.updateProjectionMatrix();
  pipeline.setQuality(((s.flags?.quality as string) ?? 'high') as 'high');
  setLight(s.light ?? 'studio', new THREE.Vector3(off.x, tgt.y, off.z), inStreet ? 9 : 1.3);
  if (inStreet) { ceiling.visible = backWall.visible = false; }
  if (typeof s.flags?.bg === 'string') {
    // a flat backdrop and no floor, for cutting her out (the impostor bake renders on black and on white)
    scene.background = new THREE.Color(s.flags.bg as string);
    floor.visible = false;
  }
  if (controls) controls.target.copy(tgt);
  for (let i = 0; i < 4; i++) {
    renderer.shadowMap.needsUpdate = true;
    pipeline.render(0.37);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }
  const st = stats(h.group);
  hud.textContent = `${h.name} LOD${h.lod}\n${st.tris} tris, ${st.draws} draws, ${st.textures} textures (${st.textureMB} MB, max ${st.maxTexturesPerMaterial}/material)`;
  return st;
}

async function main() {
  envStudio = studioEnv();
  await new Promise<void>((res) => pipeline.loadDaySky((t) => { envDay = t; res(); }, () => res()));
  for (let i = 0; i < 100 && !scene.getObjectByName('photoSky'); i++) await new Promise((r) => setTimeout(r, 100));
  (window as any).__shot = shot;
  (window as any).__ready = true;
  if (q.get('auto') !== '0') {
    const dist = Number(q.get('dist') || 2.6);
    const y = Number(q.get('y') || 0.85);
    await shot({ cam: { pos: [0, y + 0.1, dist], target: [0, y, 0], fov: 40 }, light: (q.get('light') as ShotSpec['light']) || 'studio', lod: Number(q.get('lod') || 0) as HeroLod, clay: q.get('clay') === '1', clip: q.get('clip') });
  }
  if (q.get('orbit') === '1') {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, Number(q.get('y') || 0.85), 0);
    let last = performance.now();
    const loop = () => {
      const now = performance.now();
      shown?.update((now - last) / 1000);
      last = now;
      controls!.update();
      renderer.shadowMap.needsUpdate = true;
      pipeline.render(now / 1000);
      requestAnimationFrame(loop);
    };
    loop();
  }
}
main().catch((e) => {
  console.error(e);
  hud.textContent = String(e?.stack || e);
  (window as any).__error = String(e?.message || e);
});
