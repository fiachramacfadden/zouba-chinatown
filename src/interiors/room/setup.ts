// One room's resources: the kit (geo.ts), its wear map, its object atlas, its print atlas, the shared
// repeating surfaces and the decal sheet, sized by level of detail, with the materials that read them.
//
//   level   surfaces   wear   objects   print (x2)   decals     texture bytes (with mipmaps)
//   0       512 (256)  1024   1024      1024         512        about 39 MB
//   1       256 (128)  512    256       512          none       about 7 MB
//   2       128 (64)   256    128       256          none       about 1.8 MB
//
// Materials (samplers of their own): plaster, tile, plank, quarry 3 each (albedo, normal, wear);
// set and setLit 2 (albedo, normal); print, printCut, sign and printLit 1; decal 1; glass, lamp, sky none.
import * as THREE from 'three';
import type { AOField } from '../kit';
import { AtlasBake, PrintAtlas, type Surf } from './bake';
import { bakeDecals } from './decals';
import { RoomKit, type RoomCounts } from './geo';
import { paintKit, SET_SIZE } from './kitAtlas';
import { roomMaterial } from './mat';
import { planks, plaster, quarry, releaseSurf, wallTile } from './surfaces';
import { WearMap } from './wear';
import { FOOD_SIZE, paintLarder } from './larder';
import { bakeSpills } from './spills';
import { releaseSteel, roomEnv, steelTile } from './stainless';

export const PRINT_SIZE = 1024;
/**
 * Strength of a room's own reflection (roomEnv) against its lamps. Set by eye in the workshop against the
 * photographs: at 1 a steel pot under the lamps came out the grey of wet slate, where the pot in the
 * photograph is as light as the wall behind it (the room's lamps are brighter than the panorama's tubes).
 */
export const ENV_K = 3.4;
export interface RoomPaint {
  /** paint the room's wear map (regions and marks) */
  wear(w: WearMap): void;
  /** paint the room's own regions of the object atlas (below row 384) */
  set(bk: AtlasBake): void;
  /** paint the two print atlases: `lit` (lightboxes, displays, signs) and `paper` (posters, notices, labels; transparent where unpainted) */
  print(lit: PrintAtlas, paper: PrintAtlas): void;
  /** a room with a working counter: the stainless surface, the larder atlas (larder.ts), wet marks (spills.ts) and the room's own reflection (stainless.ts) */
  counter?: boolean;
  /** extra regions of the larder atlas (below FOOD's, none yet) */
  larder?(bk: AtlasBake): void;
}
export interface RoomRes {
  kit: RoomKit;
  wear: WearMap;
  /** flush the kit into `root` and hang the disposer on it (root.userData.disposeRoom) */
  finish(root: THREE.Object3D): RoomCounts & { textureBytes: number; bakeMs: number };
}

const bytes = (px: number) => px * px * 4 * 1.333;

export function openRoom(lod: number, ao: AOField | null, paint: RoomPaint): RoomRes {
  const t0 = performance.now();
  const L = Math.min(2, Math.max(0, lod));
  const surfSize = [512, 256, 128][L], wearSize = [1024, 512, 256][L], setSize = [1024, 256, 128][L], printSize = [1024, 512, 256][L];
  const wear = new WearMap(wearSize);
  paint.wear(wear);
  const wearTex = wear.finish();
  const bk = new AtlasBake(setSize, 'roomSet', SET_SIZE);
  paintKit(bk);
  paint.set(bk);
  const set = bk.finish(2);
  const pa = new PrintAtlas(printSize, 'roomPrintLit', false, PRINT_SIZE), pb = new PrintAtlas(printSize, 'roomPrint', true, PRINT_SIZE);
  paint.print(pa, pb);
  const printLit = pa.finish(), print = pb.finish();
  const decals = L === 0 ? bakeDecals() : null;
  const surfs: Record<string, Surf> = { plaster: plaster(surfSize), tile: wallTile(surfSize), plank: planks(surfSize), quarry: quarry(surfSize / 2) };
  const kit = new RoomKit(L, ao);
  const own: THREE.Material[] = [];
  const reg = (k: string, m: THREE.Material, w = false) => {
    own.push(m);
    kit.mat(k, m, w);
  };
  const near = L === 0;
  reg('plaster', roomMaterial({ name: 'plaster', surf: surfs.plaster, wear: wearTex, normalScale: 1.0, detail: near ? 0.1 : 0, detailRep: 5.3 }), true);
  reg('tile', roomMaterial({ name: 'tile', surf: surfs.tile, wear: wearTex, normalScale: 1.0, envMapIntensity: 0.7 }), true);
  reg('plank', roomMaterial({ name: 'plank', surf: surfs.plank, wear: wearTex, normalScale: 1.0, detail: near ? 0.12 : 0, detailRep: 4.7, envMapIntensity: 0.7 }), true);
  reg('quarry', roomMaterial({ name: 'quarry', surf: surfs.quarry, wear: wearTex, normalScale: 1.0, detail: near ? 0.1 : 0, detailRep: 3.1 }), true);
  reg('set', roomMaterial({ name: 'set', surf: set, metal: true, normalScale: 1.0, envMapIntensity: 0.8 }));
  reg('setLit', roomMaterial({ name: 'setLit', surf: set, metal: true, emissive: '#ffffff', emissiveIntensity: 1.0, emissiveMap: true }));
  reg('print', roomMaterial({ name: 'print', map: print, roughness: 0.55 }));
  reg('printLit', roomMaterial({ name: 'printLit', map: printLit, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 1.0, emissiveMap: true }));
  reg('sign', roomMaterial({ name: 'sign', map: printLit, roughness: 0.5 }));
  reg('sky', roomMaterial({ name: 'sky', color: '#eef5ff', emissive: '#eaf3ff', emissiveIntensity: 1.6 }));
  reg('printCut', roomMaterial({ name: 'printCut', map: print, roughness: 0.5, alphaTest: 0.5, side: THREE.DoubleSide }));
  reg('glass', roomMaterial({ name: 'glass', color: '#5f7272', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.13, depthWrite: false, envMapIntensity: 1.2, side: THREE.DoubleSide }));
  reg('lamp', roomMaterial({ name: 'lamp', color: '#ffffff', emissive: '#fff3dc', emissiveIntensity: 2.2 }));
  if (decals) reg('decal', roomMaterial({ name: 'decal', map: decals, roughness: 0.9, decal: true }));
  else reg('decal', roomMaterial({ name: 'decal', roughness: 0.9, decal: true }));
  // a working counter: brushed stainless that mirrors a room, food and packaging, wet marks
  let counterTex: THREE.Texture[] = [], steelSurf: Surf | null = null, counterBytes = 0;
  if (paint.counter && L < 2) {
    const env = roomEnv();
    steelSurf = steelTile(near ? 512 : 128);
    const foodSize = near ? FOOD_SIZE : 256;
    const fb = new AtlasBake(foodSize, 'roomLarder', FOOD_SIZE);
    paintLarder(fb);
    paint.larder?.(fb);
    const food = fb.finish(2);
    const spills = near ? bakeSpills() : null;
    reg('steel', roomMaterial({ name: 'steel', surf: steelSurf, metal: true, metalK: 1, envMap: env, envMapIntensity: ENV_K, anisotropy: near ? 0.55 : undefined, normalScale: 1, detail: near ? 0.15 : 0, detailRep: 3.7 }));
    reg('food', roomMaterial({ name: 'food', surf: food, metal: true, metalK: 1, envMap: env, envMapIntensity: ENV_K * 0.85, normalScale: 1 }));
    reg('foodLit', roomMaterial({ name: 'foodLit', surf: food, metal: true, emissive: '#ffffff', emissiveIntensity: 2.4, emissiveMap: true }));
    reg('wet', roomMaterial({ name: 'wet', map: spills ?? undefined, roughness: 0.07, envMap: env, envMapIntensity: ENV_K * 0.7, decal: true }));
    counterTex = [env, food.map, food.normal, ...(spills ? [spills] : [])];
    // env: 256 x 128 float, prefiltered by the renderer into a 256 cube-uv target (about 1.5 MB at half float)
    counterBytes = 256 * 128 * 16 + 1.5e6 + 2 * bytes(foodSize) + (spills ? bytes(512) : 0) + 2 * bytes(steelSurf.size);
  } else if (paint.counter) {
    // from the street: plain stand-ins with no textures of their own
    reg('steel', roomMaterial({ name: 'steel', color: '#a9acad', roughness: 0.45, metalness: 0.6 }));
    reg('food', roomMaterial({ name: 'food', color: '#9a8a74', roughness: 0.7 }));
    reg('foodLit', roomMaterial({ name: 'foodLit', color: '#ff7a30', emissive: '#ff5a10', emissiveIntensity: 1 }));
    reg('wet', roomMaterial({ name: 'wet', roughness: 0.1, decal: true }));
  }
  const bakeMs = performance.now() - t0;
  const textureBytes = counterBytes + Math.round(3 * 2 * bytes(surfSize) + 2 * bytes(surfSize / 2) + bytes(wearSize) + 2 * bytes(setSize) + 2 * bytes(printSize) + (decals ? bytes(512) : 0));
  return {
    kit,
    wear,
    finish(root) {
      const counts = kit.flush(root);
      const geos: THREE.BufferGeometry[] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.name.startsWith('room:')) geos.push(m.geometry);
      });
      root.userData.disposeRoom = () => {
        for (const g of geos) g.dispose();
        for (const m of own) m.dispose();
        for (const s of Object.values(surfs)) releaseSurf(s);
        for (const t of [wearTex, set.map, set.normal, print, printLit, decals, ...counterTex]) t?.dispose();
        if (steelSurf) releaseSteel(steelSurf);
      };
      return { ...counts, textureBytes, bakeMs };
    },
  };
}
