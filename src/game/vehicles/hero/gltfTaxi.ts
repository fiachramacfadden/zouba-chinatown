// The hero taxi built in Blender (tools/vehicles/blender/, docs/pipeline/BLENDER_VEHICLES.md), loaded from glTF
// behind the hero switch `?heroTaxi=1` (sedan.ts). `?heroTaxi=ts` keeps the earlier code-built car (game.ts).
//
// Three levels, each one GLB (meshopt geometry, KTX2 textures) in public/models/hero/:
//   prius_lod0  the one taxi nearest the camera within HERO_DIST
//   prius_lod1  to NEAR_DIST       prius_lod2  beyond
// Each GLB holds a node `body` (skin, glass, lamps, trim, cabin) and four wheel nodes (wheel_FL ...) whose
// origins are the wheel centres, so the engine rolls them about x and steers the fronts about y.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { SedanParts } from '../../sedan';
import { cockpitSpec, driverSeatOrigin, getStyle, shadowProxy } from '../../carModels';
import { cockpitLayout } from '../cockpit';
import { DOOR_OPEN_ANGLE, type DoorRig } from '../doorRig';
import type { Cockpit } from '../seatPose';
import { plateMaterial } from './game';
import { DRIVE } from './types';

export const HERO_DIST = 9, NEAR_DIST = 30;
const SLACK = 1.12;
const URL = (l: number) => `/models/hero/prius_lod${l}.glb`;
type Sign = 'TAXI' | 'HIRED' | 'BUSY';
const WHEELS = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'];

interface Level { scene: THREE.Group; tris: number; calls: number; textureBytes: number; geometryBytes: number }
const levels: (Level | null)[] = [null, null, null];

let shared: GLTFLoader | null = null;
function loader(): GLTFLoader {
  if (shared) return shared;
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder);
  const k = new KTX2Loader().setTranscoderPath('/libs/basis/');
  const r = (window as unknown as { __zb?: { renderer?: THREE.WebGLRenderer } }).__zb?.renderer;
  if (r) k.detectSupport(r);
  l.setKTX2Loader(k);
  return (shared = l);
}
/** A node by its Blender name; the exporter may have added a numeric suffix (wheel_FL001). */
function node(root: THREE.Object3D, name: string): THREE.Object3D | undefined {
  let hit: THREE.Object3D | undefined;
  root.traverse((o) => { if (!hit && o.name.startsWith(name) && /^\.?\d*$/.test(o.name.slice(name.length))) hit = o; });
  return hit;
}

function stats(scene: THREE.Object3D): Omit<Level, 'scene'> {
  let tris = 0, calls = 0, geometryBytes = 0, textureBytes = 0;
  const seen = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    calls += 1;
    for (const a of Object.values(g.attributes)) geometryBytes += (a as THREE.BufferAttribute).array.byteLength;
    if (g.index) geometryBytes += g.index.array.byteLength;
    for (const mat of ([] as THREE.Material[]).concat(m.material)) {
      for (const v of Object.values(mat)) {
        const t = v as THREE.Texture;
        if (t && (t as THREE.Texture).isTexture && !seen.has(t)) {
          seen.add(t);
          const im = t.image as { width?: number; height?: number } | undefined;
          // GPU size: compressed KTX2 transcodes to 1 byte per texel (BC7/ASTC) or 0.5 (ETC1/BC1); count 1 + mips
          if (im?.width && im?.height) textureBytes += im.width * im.height * ((t as THREE.CompressedTexture).isCompressedTexture ? 1 : 4) * 1.33;
        }
      }
    }
  });
  return { tris, calls, geometryBytes, textureBytes };
}

async function loadLevel(l: number) {
  const g = await loader().loadAsync(URL(l));
  const scene = g.scene;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = false;
    m.receiveShadow = true;
    for (const mat of ([] as THREE.Material[]).concat(m.material)) {
      const pm = mat as THREE.MeshPhysicalMaterial;
      if (pm.transparent) { pm.depthWrite = false; m.renderOrder = 1; }
      if (pm.name.startsWith('paint')) {
        // the base coat under the lacquer: little metal, satin, so the sky's clouds come from the clear coat only
        // (with Cycles' 0.5 metal the game's low-resolution sky map mottled the whole body)
        pm.metalness = 0.12;
        pm.roughness = 0.42;
        pm.envMapIntensity = 1.0;
      }
      // the clear coat's orange-peel map tiles in Blender through a Mapping node that the glTF export drops; on
      // the skin's one-island chart UVs a single tile spans the car and prints as marbling, so it is left off here
      // (Cycles keeps it)
      if (pm.clearcoatNormalMap) { pm.clearcoatNormalMap = null; pm.needsUpdate = true; }
    }
  });
  levels[l] = { scene, ...stats(scene) };
}

/** Load the far and near levels, then the hero level in the background; hand back the taxi builder. */
export async function prepareHeroTaxi(): Promise<(o: { plate: string; sign?: Sign }) => SedanParts> {
  const t0 = performance.now();
  // never hold the fleet back for long: past 90 s the game keeps its standard taxi (sedan.ts catches this)
  const late = new Promise<never>((_, no) => setTimeout(() => no(new Error('hero taxi glTF not loaded after 90 s')), 90000));
  await Promise.race([loadLevel(2).then(() => loadLevel(1)), late]);
  void loadLevel(0).then(() => console.info('hero taxi (Blender): level 0 ready', heroTaxiStats()[0]));
  console.info(`hero taxi (Blender): levels 1 and 2 loaded in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return buildHeroSedan;
}
export function heroTaxiStats() {
  return levels.map((l) => (l ? { tris: Math.round(l.tris), calls: l.calls, geometryMB: +(l.geometryBytes / 1048576).toFixed(2), textureMB: +(l.textureBytes / 1048576).toFixed(2) } : null));
}

let heroOwner: { d: number; frame: number } | null = null;

export function buildHeroSedan(o: { plate: string; sign?: Sign }): SedanParts {
  const group = new THREE.Group();
  const mark = <T extends THREE.Object3D>(n: T) => { n.userData.zbNoDent = true; n.userData.zbDoorPart = true; return n; };
  const wheels = WHEELS.map((k) => {
    const w = new THREE.Group();
    w.name = 'hero_' + k;
    const src = node(levels.find((l) => l)!.scene, k);
    if (!src) throw new Error(`hero taxi glTF: no node ${k}`);
    w.position.copy(src.position);
    w.rotation.order = 'YXZ';
    w.userData.front = k[6] === 'F';
    group.add(w);
    return w;
  });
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
  // the doors are part of the one body mesh in this build: the rigs keep the entry sequence working (they move
  // nothing yet)
  const door = (side: 1 | -1): DoorRig => {
    const pivot = mark(new THREE.Group());
    pivot.name = 'zbDoor';
    pivot.position.set(side * 0.86, 0, 1.06);
    group.add(pivot);
    let open = 0;
    return { pivot, meshes: [], spec: { side, hingeZ: 1.06, rearZ: -0.13, y0: 0.3, y1: 1.4, halfW: 0.86 }, get open() { return open; }, setOpen(v: number) { open = v; pivot.rotation.y = -side * v * DOOR_OPEN_ANGLE; } };
  };
  group.userData.zbDoorRig = door(-1);
  group.userData.zbDoorRigL = door(1);
  group.userData.vehicleKind = 'prius';
  group.userData.heroTaxi = 'blender';
  const caster = mark(shadowProxy(getStyle('prius')));
  group.add(caster);

  const shown: (THREE.Object3D[] | null)[] = [null, null, null];
  const make = (l: number): THREE.Object3D[] | null => {
    const lv = levels[l];
    if (!lv) return null;
    const car = lv.scene.clone(true);
    const tops: THREE.Object3D[] = [];
    car.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      mark(mesh);
      mesh.material = ([] as THREE.Material[]).concat(mesh.material).map((mt) => (mt.name.startsWith('plate') ? plateMaterial(mt, o.plate) : mt)) as unknown as THREE.Material;
      if (Array.isArray(mesh.material) && mesh.material.length === 1) mesh.material = mesh.material[0];
    });
    WHEELS.forEach((k, i) => {
      const n = node(car, k);
      if (!n) return;
      n.position.set(0, 0, 0);
      wheels[i].add(n);
      tops.push(n);
    });
    group.add(car);
    tops.push(car);
    return tops;
  };
  let level = -1, forced = -1, mine: { d: number; frame: number } | null = null;
  const show = (want: number) => {
    let l = want;
    while (l < 2 && !levels[l]) l++;
    if (l === level) return;
    shown[l] ??= make(l);
    if (!shown[l]) return;
    for (let i = 0; i < 3; i++) for (const n of shown[i] ?? []) n.visible = i === l;
    level = l;
  };
  show(1);
  Object.defineProperty(group.userData, 'heroLevel', { get: () => level, enumerable: false });
  const wp = new THREE.Vector3();
  caster.onBeforeRender = (renderer, _scene, camera) => {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera || forced >= 0) return;
    const frame = renderer.info.render.frame;
    const d = group.getWorldPosition(wp).distanceTo(camera.position);
    if (heroOwner && heroOwner !== mine && frame - heroOwner.frame > 20) heroOwner = null;
    if (mine && heroOwner === mine) { mine.d = d; mine.frame = frame; if (d > HERO_DIST * SLACK) heroOwner = null; }
    else if (d < HERO_DIST && (!heroOwner || d < heroOwner.d - 0.75)) heroOwner = mine = { d, frame };
    show(heroOwner === mine && mine ? 0 : d < (level >= 0 && level <= 1 ? NEAR_DIST * SLACK : NEAR_DIST) ? 1 : 2);
  };
  const setLod = (l: 0 | 1 | 2) => { forced = l; show(l); };
  return { group, wheels, detail: [], small: [], taxi: true, near: [], far: [], setLod };
}

if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__heroTaxi = { stats: heroTaxiStats, levels };
