// The hero taxi in the game, behind the opt-in switch `?heroTaxi=1` (src/game/sedan.ts fetches this module only
// when the switch is on). It gives the engine the same things the lofted taxi does: a group with the four road
// wheels as direct children (front / rear flags, steer about y, roll about x), the shared driving position
// (`userData.zbCockpit`, the steering wheel turning about its own z on a raked holder), the door description
// (`userData.zbDoorInfo`) and the two front doors as ready-made rigs on their real hinges.
//
// Levels of detail (lod.ts) are built once and shared by every hero taxi; a car only holds meshes that point
// at them. Which level a car shows is decided every frame from its distance to the camera:
//
//   hero  the one hero taxi nearest the camera, within HERO_DIST (the car the player sits in or stands beside)
//   near  to NEAR_DIST,  mid  to MID_DIST,  far  beyond
//
// Level 3 is built before the first taxi is made (prepareHeroTaxi); levels 2 and 1 follow in steps during the
// loading, and level 0 when a taxi first comes near (wantLevel0). Until a level is there a car shows the next one
// down. See docs/vehicles/README.md, "Hero taxi (opt-in)".
import * as THREE from 'three';
import type { SedanParts } from '../../sedan';
import { cockpitSpec, driverSeatOrigin, getStyle, shadowProxy } from '../../carModels';
import { cockpitLayout } from '../cockpit';
import type { DoorRig } from '../doorRig';
import { DOOR_OPEN_ANGLE } from '../doorRig';
import type { Cockpit } from '../seatPose';
import { HINGES, assemble, heroLevelSteps } from './index';
import { heroMaterial } from './materials';
import { levelStats, nodeMatrix, type HeroStats, type Lod } from './lod';
import { wheelMatrix } from './interior';
import { DRIVE, type HeroPart, type NodeKey } from './types';

export const HERO_DIST = 9, NEAR_DIST = 28, MID_DIST = 75;
/** Leaving a level takes a little more distance than entering it, so a car on the line does not flicker. */
const SLACK = 1.12;

type Sign = 'TAXI' | 'HIRED' | 'BUSY';
interface Level { parts: HeroPart[]; stats: HeroStats; plateMat: THREE.Material | null; signMat: THREE.Material | null }
const levels: (Level | null)[] = [null, null, null, null];
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

async function buildLevel(lod: Lod) {
  const it = heroLevelSteps({ lod, merge: true, shadows: false });
  for (;;) {
    const r = it.next();
    if (r.done) {
      const parts = r.value;
      const matOf = (name: string) => { const p = parts.find((q) => q.name === name || q.sources?.includes(name)); return p && typeof p.mat !== 'string' ? p.mat : null; };
      levels[lod] = { parts, stats: levelStats(lod, parts), plateMat: matOf('plateF_face'), signMat: matOf('sign_faces') };
      return;
    }
    await breathe(); // one builder per task: the page stays alive between them
  }
}

/**
 * Build level 3 (the far car, the smallest) and hand back the taxi builder; levels 2 and 1 follow in steps behind
 * it, off the fleet's path (the whole fleet used to wait for them), and the loading's warm-up waits for them
 * (heroNearLevels). Until a level is there a car shows the next one down, and takes the finer one as soon as it
 * is built (show() below).
 */
export async function prepareHeroTaxi(): Promise<(o: { plate: string; sign?: Sign }) => SedanParts> {
  const t0 = performance.now();
  await buildLevel(3);
  const t1 = performance.now();
  console.info(`hero taxi: level 3 built in ${((t1 - t0) / 1000).toFixed(1)} s`);
  void (async () => {
    for (const lod of [2, 1] as Lod[]) await buildLevel(lod);
    console.info(`hero taxi: levels 1 and 2 built ${((performance.now() - t1) / 1000).toFixed(1)} s after level 3`);
    nearDone();
  })();
  return buildHeroSedan;
}
// A level is used once its programs are compiled too (compileAsync on an assembled copy, in the background): shown
// straight after it is built, its materials would compile at its first draw and stall that frame for seconds.
// Level 3 is in the scene before the loading's warm-up, which compiles it.
const compiled = [false, false, false, true];
const compiling = [false, false, false, false];
const usable = (l: number) => !!levels[l] && compiled[l];
let compileQueued = false;
/** Compile every built level not yet compiled; resolves when those are done. */
export function compileHeroLevels(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera): Promise<void> {
  const waits: Promise<unknown>[] = [];
  for (let l = 0; l < 3; l++) {
    const lv = levels[l];
    if (!lv || compiled[l] || compiling[l]) continue;
    compiling[l] = true;
    const car = assemble(lv.parts);
    waits.push(renderer.compileAsync(car.group, camera, scene as THREE.Scene).catch(() => {}).then(() => { compiled[l] = true; }));
  }
  return Promise.all(waits).then(() => {});
}
let nearDone!: () => void;
const nearP = new Promise<void>((r) => (nearDone = r));
/** Resolves once levels 2 and 1 are built (the loading waits for them, so they are not built in play). */
export function heroNearLevels(): Promise<void> {
  return nearP;
}
/**
 * Level 0 (the one taxi within HERO_DIST) is built the first time a taxi comes within PREFETCH of the camera, a
 * step at a time and only while frames are quick, so neither the loading nor the first minutes of play carry it.
 * Until it is there that taxi shows level 1.
 */
const PREFETCH = 25;
let heroBuild: 'no' | 'going' | 'done' = 'no';
function wantLevel0() {
  if (heroBuild !== 'no' || !levels[1]) return;
  heroBuild = 'going';
  const t0 = performance.now();
  const it = heroLevelSteps({ lod: 0, merge: true, shadows: false });
  let last = performance.now();
  const step = () => {
    const now = performance.now(), dt = now - last;
    last = now;
    // a step on a quick frame only (the one before took under 30 ms): the build waits while the game is busy
    if (dt < 30) {
      const r = it.next();
      if (r.done) {
        const parts = r.value;
        const matOf = (name: string) => { const p = parts.find((q) => q.name === name || q.sources?.includes(name)); return p && typeof p.mat !== 'string' ? p.mat : null; };
        levels[0] = { parts, stats: levelStats(0, parts), plateMat: matOf('plateF_face'), signMat: matOf('sign_faces') };
        heroBuild = 'done';
        console.info(`hero taxi: level 0 built in ${((performance.now() - t0) / 1000).toFixed(1)} s`, heroTaxiStats()[0]);
        return;
      }
      last = performance.now(); // the step's own time is not the frame's
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/** Triangles, draw calls and memory of the levels built so far (also `window.__heroTaxi` in the game). */
export function heroTaxiStats() {
  return levels.map((l) => (l ? { tris: Math.round(l.stats.tris), calls: l.stats.calls, geometryMB: +(l.stats.geometryBytes / 1048576).toFixed(2), textureMB: +(l.stats.textureBytes / 1048576).toFixed(2) } : null));
}

// ---------------------------------------------------------------- what differs from car to car
const plateMats = new Map<string, THREE.Material>(), signMats = new Map<string, THREE.Material>();
const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
/** The car's own registration on the hero plate (trim.ts lays the plate out the same way, at twice the size). */
function plateMaterial(base: THREE.Material, text: string) {
  let m = plateMats.get(text);
  if (m) return m;
  const W = 520, H = 110;
  const map = canvasTex(W, H, (c) => {
    c.fillStyle = '#0c0c0d';
    c.fillRect(0, 0, W, H);
    c.lineWidth = 4;
    c.strokeStyle = '#e9e9e6';
    c.strokeRect(6, 6, W - 12, H - 12);
    c.fillStyle = '#f4f4f1';
    c.font = "700 86px 'Arial Narrow', 'Liberation Sans Narrow', 'Arial', sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, W / 2, H / 2 + 4, W - 45);
  });
  m = base.clone();
  Object.assign(m, { map, bumpMap: null });
  plateMats.set(text, m);
  return m;
}
/** The roof sign's word (trim.ts draws the same two bands: the LED word above, the fleet name below). */
function signMaterial(base: THREE.Material, sign: Sign) {
  let m = signMats.get(sign);
  if (m) return m;
  const W = 1024, H = 96;
  const map = canvasTex(W, H * 2, (ctx) => {
    ctx.fillStyle = '#1f6ee8';
    ctx.fillRect(0, H, W, H);
    ctx.font = "700 62px 'Trebuchet MS', 'Arial', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ComfortDelGro', W / 2, H + H / 2 + 3, 900);
    ctx.fillStyle = '#060708';
    ctx.fillRect(0, 0, W, H);
    const g = document.createElement('canvas');
    g.width = W; g.height = H;
    const gc = g.getContext('2d')!;
    gc.fillStyle = '#fff';
    gc.font = "900 84px 'Arial Narrow', 'Arial', sans-serif";
    gc.textAlign = 'center';
    gc.textBaseline = 'middle';
    gc.fillText(sign, W / 2, H / 2 + 5);
    const d = gc.getImageData(0, 0, W, H).data;
    const on = sign === 'TAXI' ? '#35ff62' : '#ff3a2e', off = sign === 'TAXI' ? '#06210c' : '#250806';
    for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) {
      const lit = d[(y * W + x) * 4 + 3] > 120;
      ctx.fillStyle = lit ? on : off;
      ctx.beginPath();
      ctx.arc(x, y, lit ? 3.1 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  m = base.clone();
  Object.assign(m, { map, emissiveMap: map });
  signMats.set(sign, m);
  return m;
}

// ---------------------------------------------------------------- one taxi
/** The one car that may show level 0, and when it last said how far it is from the camera. */
let heroOwner: { d: number; frame: number } | null = null;

const WHEEL_KEYS: NodeKey[] = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'];
const HUB_KEYS: NodeKey[] = ['hubFL', 'hubFR', 'hubRL', 'hubRR'];

export function buildHeroSedan(o: { plate: string; sign?: Sign }): SedanParts {
  const group = new THREE.Group();
  const steering = wheelMatrix();
  // nothing of the hero car takes crash dents (its geometry is shared, and half a million triangles would be
  // copied on the first knock); the engine's damage code skips marked objects
  const mark = <T extends THREE.Object3D>(n: T) => { n.userData.zbNoDent = true; n.userData.zbDoorPart = true; return n; };

  // ---- road wheels: the engine rolls them about x and steers the fronts about y
  const wheels = WHEEL_KEYS.map((k) => {
    const w = new THREE.Group();
    w.name = 'hero_' + k;
    nodeMatrix(k, steering).decompose(w.position, w.quaternion, w.scale);
    w.rotation.order = 'YXZ';
    w.userData.front = k[5] === 'F';
    group.add(w);
    return w;
  });
  // brake parts steer with their wheel and do not roll
  const hubs = HUB_KEYS.map((k, i) => {
    const h = mark(new THREE.Group());
    h.name = 'hero_' + k;
    h.scale.copy(wheels[i].scale);
    const base = h.updateMatrix.bind(h);
    h.updateMatrix = () => { h.position.copy(wheels[i].position); h.rotation.set(0, wheels[i].rotation.y, 0); base(); };
    group.add(h);
    return h;
  });

  // ---- the driving position: exactly the game's own for this body (the hero cabin is built round it)
  const spec = cockpitSpec('prius'), L = cockpitLayout(spec);
  const column = mark(new THREE.Group());
  column.name = 'zbSteeringColumn';
  column.position.copy(L.hub);
  column.quaternion.copy(L.quat);
  const steer = new THREE.Group();
  steer.name = 'zbSteeringWheel';
  column.add(steer);
  group.add(column);
  const cockpit: Cockpit = { wheel: steer, rimR: DRIVE.rimR, tubeR: DRIVE.tubeR, hip: spec.hip.clone(), footR: L.footR, footL: L.footL, ratio: 14, recline: 0.2, grip: 0.1, roadWheel: wheels[0] };
  group.userData.zbCockpit = cockpit;

  // ---- front doors on their hinges, as the entry sequence expects them (pivot on the ground line under the hinge)
  const door = (k: 'doorFL' | 'doorFR'): DoorRig => {
    const h = HINGES[k]!, side = k === 'doorFR' ? -1 : 1;
    const pivot = mark(new THREE.Group());
    pivot.name = 'zbDoor';
    pivot.position.set(h.p[0], 0, h.p[2]);
    group.add(pivot);
    let open = 0;
    return {
      pivot, meshes: [], spec: { side, hingeZ: h.p[2], rearZ: -0.13, y0: 0.3, y1: 1.4, halfW: Math.abs(h.p[0]) },
      get open() { return open; },
      setOpen(v: number) { open = v; pivot.rotation.y = -side * v * DOOR_OPEN_ANGLE; },
    };
  };
  const doorR = door('doorFR'), doorL = door('doorFL');
  group.userData.zbDoorRig = doorR; // the driver's (right-hand drive)
  group.userData.zbDoorRigL = doorL;
  group.userData.zbDoorInfo = { halfW: 0.88, mat: heroMaterial('paint'), y0: 0.3, y1: 0.95, roof: 1.4, seat: driverSeatOrigin('prius') };
  group.userData.vehicleKind = 'prius';
  group.userData.heroTaxi = true;
  // the level on show (0 to 3), for the gates and the console
  Object.defineProperty(group.userData, 'heroLevel', { get: () => level, enumerable: false });

  // ---- the shadow: the lofted Prius's coarse body, unseen, so no hero triangle enters the shadow pass
  const caster = mark(shadowProxy(getStyle('prius')));
  group.add(caster);

  // ---- levels: meshes over the shared geometry, made when a level is first shown
  const shown: (THREE.Object3D[] | null)[] = [null, null, null, null];
  const make = (lod: Lod): THREE.Object3D[] | null => {
    const lv = levels[lod];
    if (!lv) return null;
    const car = assemble(lv.parts);
    const tops: THREE.Object3D[] = [mark(car.group)];
    car.group.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      if (lv.plateMat && mesh.material === lv.plateMat) mesh.material = plateMaterial(lv.plateMat, o.plate);
      if (lv.signMat && mesh.material === lv.signMat) mesh.material = signMaterial(lv.signMat, o.sign ?? 'TAXI');
    });
    const move = (k: NodeKey, to: THREE.Object3D, y = 0) => {
      const n = car.nodes[k];
      if (!n) return;
      n.position.set(0, y, 0);
      n.quaternion.identity();
      n.scale.set(1, 1, 1);
      to.add(n);
      tops.push(n);
    };
    WHEEL_KEYS.forEach((k, i) => move(k, wheels[i]));
    HUB_KEYS.forEach((k, i) => move(k, hubs[i]));
    move('steeringWheel', steer);
    move('doorFR', doorR.pivot, HINGES.doorFR!.p[1]);
    move('doorFL', doorL.pivot, HINGES.doorFL!.p[1]);
    group.add(car.group);
    return tops;
  };
  let level = -1, forced = -1, mine: { d: number; frame: number } | null = null;
  const show = (want: Lod) => {
    // a level not built yet (level 0 in the first seconds): the next one down
    let l = want;
    while (l < 3 && !usable(l)) l = (l + 1) as Lod;
    if (l === level) return;
    shown[l] ??= make(l);
    if (!shown[l]) return;
    for (let i = 0; i < 4; i++) for (const n of shown[i] ?? []) n.visible = i === l;
    level = l;
  };
  show(1);
  const wp = new THREE.Vector3();
  caster.onBeforeRender = (renderer, _scene, camera) => {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    // a level built since is compiled in the background, after this frame: renderer.compile() mid-render clears the
    // renderer's current render state, and the rest of the frame then fails on it
    if (!compileQueued && [0, 1, 2].some((l) => levels[l] && !compiled[l] && !compiling[l])) {
      compileQueued = true;
      setTimeout(() => { compileQueued = false; void compileHeroLevels(renderer, _scene, camera); }, 0);
    }
    const frame = renderer.info.render.frame;
    const d = group.getWorldPosition(wp).distanceTo(camera.position);
    if (d < PREFETCH) wantLevel0();
    // a pinned level (the engine's switch) is shown again each frame, so it takes the finer level once built
    if (forced >= 0) return show((forced + 1) as Lod);
    // level 0 belongs to one car: the nearest inside HERO_DIST; a car that has gone (or left the view) lets go
    const k = (enter: number, l: number) => (level >= 0 && level <= l ? enter * SLACK : enter);
    if (heroOwner && heroOwner !== mine && frame - heroOwner.frame > 20) heroOwner = null;
    if (mine && heroOwner === mine) { mine.d = d; mine.frame = frame; if (d > HERO_DIST * SLACK) heroOwner = null; }
    else if (d < HERO_DIST && (!heroOwner || d < heroOwner.d - 0.75)) heroOwner = mine = { d, frame };
    show(heroOwner === mine && mine ? 0 : d < k(NEAR_DIST, 1) ? 1 : d < k(MID_DIST, 2) ? 2 : 3);
  };
  // the engine's own switch (0 near, 1 mid, 2 far) pins a level
  const setLod = (l: 0 | 1 | 2) => { forced = l; show((l + 1) as Lod); };
  return { group, wheels, detail: [], small: [], taxi: true, near: [], far: [], setLod };
}

if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__heroTaxi = { stats: heroTaxiStats, levels };
