import { CJK_SANS } from './signs/cjk';
import { cjkFontsReady } from './signs/cjk';
import { buildPagoda2026, pagoda2026Covers, pagoda2026SkipBuilding, relayPagoda2026Fronts, pagoda2026Trees } from './pagoda2026';
import { dressStreetDetail } from './chinatownKitDetail';
import { lowTierNow } from './objects/switch';
import { resetObjectLods } from './objects/lod';
import * as THREE from 'three';
import { textureLoader } from './ktx';
import { buildStreetLanterns } from './streetLanterns';
import { ffwLights } from './shophouses';
import { heroShopfrontColliders } from './shopfrontHero';
import { addContactShadows } from './contactShadows';
import { addHallShafts } from './hallShafts';
import { SUN_OFFSET } from './renderPipeline';
import { bootMark } from './boot';
import type { Steam } from './hawker/steam';
import { buildMaxwellHall, buildMaxwellRailings, isBlockedInMaxwellHall } from './maxwellHall';
import { MAXWELL_HERO_STALLS } from './maxwellStalls';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildShophouseLayer } from './shophouses';
import { heroEnabled, installHeroUnits } from './facades/hero/place';
import { interiorBlocked, interiorFloorY } from '../interiors';
import { buildLtaBusStop } from './busStop';
import { heroGroundEnabled } from './ground/hero/switch';
import { buildStreetscape, createStreetGround, graniteSlabTexture, ROAD_Y, worldUvBox } from './streetscape';
import { loadLtaKerbs, loadLtaRoadData } from './ltaRoadPaint';
import { fitRoadsToKerbs, setFittedRoads, setRawRoads } from './kerbFit';
import { buildBuddhaToothTemple } from './buddhaTooth';
import { buildHeroTemple, heroTempleEnabled } from './landmarks/hero/buddhaToothHero';
import { loadSculptLib } from './landmarkSculpt';
import { buildPlainBuildings } from './plainBuildings';
import { applySkylineFixes, loadSkylineBlocks, SKY_INFO } from './skylineFixes';
import { buildChinatownComplexFront } from './chinatownComplex';
import { buildKeongSaikWedge, isKeongSaikWedge } from './keongSaikWedge';
import { setFoodLicencePoints } from './shopfrontArt';
import { buildSkyline, type SkylineInput, type SkyKind } from './skyline';
import { correctBuildingLines } from './buildingLines';
import { buildPearlsHill, pearlsHillStrip, PEARLS_CLIP_T } from './pearlsHill';
import { buildEdgeSites } from './edgeSites';
import { buildPagodaStalls, buildRoadGreenery, inPavilion } from './greenery';
import { buildLandmarks, isLandmarkSite, LANDMARK_FOOTPRINTS } from './landmarks';
import { EXIT1, EXIT2, EXIT3 } from './civicLandmarks';
import { buildLtaFurniture, lampLights, loadLtaFurnitureData } from './ltaFurniture';
import { buildStreetSigns, loadStreetNamesZh } from './streetSigns';
import { buildLampHaze } from './lampHaze';
import { applyHallLight } from './maxwellLight';
import { buildSurveyTrees, loadSurveyTrees, surveyCovers } from './surveyTrees';
import { heroTreesMode, registerHeroSpots, registerHeroGround } from './trees/hero/system';
import { bakedSpeciesFor, loadBakedIndex, registerBakedSpots } from './trees/baked/system';
import { heroSpeciesFor } from './trees/hero/species/index';
import { inRing, kerbIsland, ringEdgeDist, type IslandBed, type KerbIsland } from './kerbIslands';

import {
  createStreetSignTexture,
} from './pbrTextures';
import {
  MAXWELL_CENTER_X,
  MAXWELL_CENTER_Z,
  MAXWELL_ROT_Y,
  maxwellLocalToWorldXZ,
  worldToMaxwellLocalXZ,
} from './chinatownGps';

/** Low-rise footprints inside this radius are procedural; their Google tiles are cleared. */
const PLAIN_RADIUS = 450;
/** Widest gap between the player's car outline samples (drive/carPhysics.ts): thinner solids are widened to it. */
const CAR_SAMPLE_GAP = 0.55;

/**
 * How a car treats a collider: 'soft' = drives through it (shrub beds, hedges, planters), 'prop' = a
 * breakable prop the props layer handles (src/game/props). On foot both stay solid.
 */
export type CarPass = 'soft' | 'prop';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** what registered it (collision audit, prop claims) */
  src?: string;
  car?: CarPass;
  /** switched off (a knocked-over prop lying on the ground) */
  off?: boolean;
}

/** A registered collision footprint (box or ring) as the audit and the props layer see it. */
export interface ColliderEntry {
  src?: string;
  car?: CarPass;
  off?: boolean;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RiverBoat {
  group: THREE.Group;
  xMin: number;
  xMax: number;
  dir: number;
  speed: number;
}

export interface PolylineTrafficPath {
  points: [number, number][];
  cumLengths: number[];
  totalLength: number;
  speed: number;
  kind: 'taxi_blue' | 'taxi_yellow' | 'taxi_red' | 'sedan_white' | 'sedan_silver' | 'sedan_black' | 'sedan_navy';
  initialDist: number;
}

export interface PolylineStrollerPath {
  points: [number, number][];
  cumLengths: number[];
  totalLength: number;
  speed: number;
  initialDist: number;
  dir: 1 | -1;
  female: boolean;
  outfit: number;
}

export interface HawkerCookSpawn {
  x: number;
  y: number;
  z: number;
  heading: number;
  female: boolean;
  outfit: number;
}

export interface HawkerDinerSpawn {
  x: number;
  y: number;
  z: number;
  heading: number;
  female: boolean;
  outfit: number;
}

export interface SingaporeCityResult {
  colliders: ColliderBox[];
  isPointBlocked: (x: number, z: number, pad: number) => boolean;
  /** The player's car: skips 'soft' (drive-through) and 'prop' (breakable) colliders. */
  isCarBlocked: (x: number, z: number, pad: number) => boolean;
  /**
   * What stops the player's car at (x, z): the footprint or box in the way, its source tag and whether it is
   * a small solid (a column, a post: under 1.2 m across). null = nothing (props and vehicles not included).
   */
  carSurfaceAt: (x: number, z: number) => { src: string; small: boolean; poly: boolean } | null;
  /**
   * A shopfront the car has smashed into: building footprints stop blocking the car inside this
   * rectangle (centre (cx, cz) on the front wall, inward normal (-nx, -nz), depth into the shop, half width
   * along the wall). Columns and boxes stay solid.
   */
  addCarHole: (cx: number, cz: number, nx: number, nz: number, depth: number, halfW: number) => void;
  inCarHole: (x: number, z: number) => boolean;
  /** Collision audit: the sources of every collider covering (x, z). */
  colliderTagsAt: (x: number, z: number, pad: number) => string[];
  /** Small colliders whose centre lies within r of (x, z) (props layer: claim a prop's footprint). */
  collidersNear: (x: number, z: number, r: number, maxSize: number) => ColliderEntry[];
  /** Every ring footprint with its source tag (collision audit, drive-through marking). */
  colliderRings: () => (ColliderEntry & { p: [number, number][] })[];
  getWalkableFloorY: (x: number, z: number) => number;
  maskTexture: THREE.DataTexture;
  maskBounds: { minX: number; minZ: number; size: number };
  waterUniforms: { uTime: { value: number }; uNight: { value: number } };
  swayingLanterns: { mesh: THREE.Object3D; phase: number }[];
  ceilingFans: THREE.Object3D[];
  riverBoats: RiverBoat[];
  nightLights: THREE.PointLight[];
  lanternMaterial: THREE.MeshStandardMaterial;
  skyscraperMaterials: THREE.MeshStandardMaterial[];
  /** Maxwell's steam seen from afar (hidden while hawker/maxwellDressing.ts is built, which has its own) */
  readonly hallSteam: Steam | null;
  /** Maxwell's simple stall props and table food: hidden while hawker/maxwellDressing.ts is built */
  maxwellStallLod: THREE.Group | null;
  /** everything under Maxwell's roof: freed from across town, rebuilt on the way back (GameEngine.updateMaxwellInside) */
  maxwellInside: THREE.Group | null;
  /** Maxwell's inside again, in steps (run a few a frame); the new group starts hidden. */
  rebuildMaxwellInside(): Generator<string, THREE.Group, void> | null;
  trafficPaths: PolylineTrafficPath[];
  /** Built LTA bus stops (shelter centre), filled once the OSM layer loads. */
  busStops: { x: number; z: number; code: string }[];
  strollerPaths: PolylineStrollerPath[];
  chatPairs: { x: number; z: number; outfitA: number; outfitB: number }[];
  hawkerCooks: HawkerCookSpawn[];
  hawkerDiners: HawkerDinerSpawn[];
  hawkerStanding: (HawkerCookSpawn & { talk: boolean })[];
  readyPromise: Promise<void>;
  /** Progress of the city build (0..1) and what it is doing, for the loading screen. */
  buildStage: { frac: number; label: string };
}

interface ChinatownOsmData {
  heroes: Record<string, { p: [number, number][]; c: [number, number] }>;
  buildings: { p: [number, number][]; h: number; s: string; c: [number, number]; n?: string }[];
  roads: { p: [number, number][]; w: number; k: string; n?: string; ow?: number }[];
  parks: [number, number][][];
  busStops: [number, number, string][];
}

function loadTex(
  loader: { load(url: string): THREE.Texture },
  path: string,
  srgb = true,
  rx = 1,
  ry = 1
): THREE.Texture {
  const tex = loader.load(path);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 8;
  return tex;
}

/** Creates an authentic backlit Singapore Hawker Stall Signboard + Menu Strip */
function createHawkerSignboardTexture(opts: {
  unit: string;
  cnTitle: string;
  enTitle: string;
  dishes: string[];
  bgHex: string;
  accentHex: string;
  textHex: string;
}): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Rich backlit acrylic gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, opts.bgHex);
  grad.addColorStop(0.5, opts.bgHex);
  grad.addColorStop(1, '#111827');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Outer extruded aluminum frame & accent stripe
  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 1016, 248);

  ctx.fillStyle = opts.accentHex;
  ctx.fillRect(10, 174, 1004, 72);

  // Stall unit circle badge (left)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(84, 92, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 34px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(opts.unit, 84, 104);

  // Main Chinese & English stall name
  ctx.fillStyle = opts.textHex;
  ctx.textAlign = 'left';
  ctx.font = `900 68px ${CJK_SANS}`;
  ctx.fillText(opts.cnTitle, 162, 96);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(opts.enTitle.toUpperCase(), 164, 146);

  // NEA Grade 'A' Hygiene Certificate Plaque (right)
  ctx.fillStyle = '#15803d';
  ctx.fillRect(908, 24, 86, 126);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(912, 28, 78, 118);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '700 16px sans-serif';
  ctx.fillText('NEA GRADE', 951, 52);
  ctx.font = '900 64px sans-serif';
  ctx.fillText('A', 951, 118);

  // Menu dishes & Singapore Dollar prices along lower strip
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111827';
  opts.dishes.forEach((dish, idx) => {
    const x = 28 + idx * 246;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(x, 184, 232, 52);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 21px ${CJK_SANS}`;
    ctx.fillText(dish, x + 12, 218);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildCumLengths(pts: [number, number][]): { cumLengths: number[]; totalLength: number } {
  const cumLengths = [0];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    cumLengths.push(total);
  }
  return { cumLengths, totalLength: total };
}

export function samplePolyline(
  pts: [number, number][],
  cumLengths: number[],
  dist: number
): { x: number; z: number; heading: number } {
  const total = cumLengths[cumLengths.length - 1] || 1;
  const d = ((dist % total) + total) % total;
  let idx = 0;
  while (idx < cumLengths.length - 2 && cumLengths[idx + 1] < d) idx++;
  const segStart = cumLengths[idx];
  const segLen = Math.max(0.01, cumLengths[idx + 1] - segStart);
  const t = (d - segStart) / segLen;
  const [x1, z1] = pts[idx];
  const [x2, z2] = pts[idx + 1];
  return {
    x: x1 + (x2 - x1) * t,
    z: z1 + (z2 - z1) * t,
    heading: Math.atan2(x2 - x1, z2 - z1),
  };
}

/**
 * Builds the Hybrid Singapore GTA Streetscape + Surgical 3D-Tiles Ground/Maxwell Mask
 * + Fully Walkable Bustling Interior 3D Maxwell Food Centre!
 * (All surrounding Singapore buildings/temples/shophouses/skyscrapers stream from Google Maps Photorealistic 3D Tiles!)
 */
export function buildPhotorealisticSingapore(scene: THREE.Scene): SingaporeCityResult {
  // the world is being built afresh: forget every instanced level-of-detail set (objects/lod.ts)
  resetObjectLods();
  const loader = textureLoader;
  const colliders: ColliderBox[] = [];
  /** NParks survey tree trunks (surveyTrees.ts), a grid lookup */
  let treeTrunkBlocked: ((x: number, z: number, pad: number) => boolean) | null = null;
  /** the same for the player's car: saplings and young trees are breakable props, not walls */
  let treeTrunkCarBlocked: ((x: number, z: number, pad: number) => boolean) | null = null;
  const swayingLanterns: { mesh: THREE.Object3D; phase: number }[] = [];
  const ceilingFans: THREE.Object3D[] = [];
  const riverBoats: RiverBoat[] = [];
  const nightLights: THREE.PointLight[] = [];
  const skyscraperMaterials: THREE.MeshStandardMaterial[] = [];
  const maxwellOut: { stallLod?: THREE.Group; steam?: Steam } = {};
  const trafficPaths: PolylineTrafficPath[] = [];
  const strollerPaths: PolylineStrollerPath[] = [];
  const hawkerCooks: HawkerCookSpawn[] = [];
  const hawkerDiners: HawkerDinerSpawn[] = [];
  const hawkerStanding: (HawkerCookSpawn & { talk: boolean })[] = [];
  const maxwellTables: { lx: number; lz: number }[] = [];

  // ============================================================================
  // 0. SURGICAL WORLD-SPACE MASK TEXTURE FOR GOOGLE MAPS 3D TILES (1024x1024)
  //    R = Road carriageway (clip y < 3.25m to remove melty cars & blurry roads)
  //    G = Maxwell Food Centre polygon (clip all y < 48m to replace sealed roof!)
  //    B = Sidewalks & plazas (clip y < 0.75m so bumpy Earth ground stays below pavers)
  // ============================================================================
  const MASK_RES = 1024;
  const maskBounds = { minX: -600, minZ: -600, size: 1200 };
  const maskData = new Uint8Array(MASK_RES * MASK_RES * 4);
  const maskTexture = new THREE.DataTexture(maskData, MASK_RES, MASK_RES, THREE.RGBAFormat);
  maskTexture.flipY = false;
  maskTexture.minFilter = THREE.LinearFilter;
  maskTexture.magFilter = THREE.LinearFilter;
  maskTexture.wrapS = THREE.ClampToEdgeWrapping;
  maskTexture.wrapT = THREE.ClampToEdgeWrapping;
  maskTexture.needsUpdate = true;

  let streetOnCarriageway: ((x: number, z: number) => boolean) | null = null;

  // Deterministic walkable ground & Maxwell step elevation function!
  const getWalkableFloorY = (x: number, z: number): number => {
    const roomY = interiorFloorY(x, z);
    if (roomY !== undefined) return roomY;
    const { lx, lz } = worldToMaxwellLocalXZ(x, z);
    // Inside Maxwell Food Centre's raised granite hall
    if (Math.abs(lx) <= 19.6 && Math.abs(lz) <= 39.2) {
      return 0.88;
    }
    // Front NW 6-step granite stairs (lz in 39.2 .. 44.0)
    if (Math.abs(lx) <= 15.5 && lz > 39.2 && lz <= 44.2) {
      const t = 1 - (lz - 39.2) / (44.2 - 39.2);
      return 0.12 + Math.max(0, Math.min(1, t)) * 0.76;
    }
    // Back SE & Side NE stairs
    if (Math.abs(lx) <= 12.0 && lz < -39.2 && lz >= -43.5) {
      const t = 1 - (-39.2 - lz) / (43.5 - 39.2);
      return 0.12 + Math.max(0, Math.min(1, t)) * 0.76;
    }
    if (lx > 19.6 && lx <= 23.6 && Math.abs(lz) <= 9.0) {
      const t = 1 - (lx - 19.6) / 4.0;
      return 0.12 + Math.max(0, Math.min(1, t)) * 0.76;
    }
    // Carriageways sit one kerb (15 cm) below the footpath
    if (streetOnCarriageway && streetOnCarriageway(x, z)) return ROAD_Y;
    return 0.12;
  };

  // Real OSM building footprints for collision (point-in-polygon + distance to walls)
  const buildingPolys: { p: [number, number][]; minX: number; maxX: number; minZ: number; maxZ: number; stamp: number; src?: string; car?: CarPass; off?: boolean }[] = [];
  /** source tag given to the footprints registered by the current build step (collision audit) */
  let polySrc = 'osm';
  const tagBoxes = (src: string) => {
    for (const c of colliders) if (!c.src) c.src = src;
  };
  const registerBuildingPoly = (ring: [number, number][], src = polySrc) => {
    if (ring.length < 3) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of ring) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    buildingPolys.push({ p: ring, minX, maxX, minZ, maxZ, stamp: 0, src });
    polyGridDirty = true;
  };
  // Uniform grid over the footprints: the build asks insideBuilding() hundreds of thousands of
  // times, and scanning every footprint each time cost ~1.5 s at startup.
  const POLY_CELL = 24;
  let polyGridDirty = true;
  let polyGridLen = 0;
  let polyStamp = 0;
  const polyGrid = new Map<number, typeof buildingPolys>();
  const cellKey = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  const rebuildPolyGrid = () => {
    polyGrid.clear();
    for (const b of buildingPolys) {
      const x0 = Math.floor(b.minX / POLY_CELL), x1 = Math.floor(b.maxX / POLY_CELL);
      const z0 = Math.floor(b.minZ / POLY_CELL), z1 = Math.floor(b.maxZ / POLY_CELL);
      for (let cx = x0; cx <= x1; cx++)
        for (let cz = z0; cz <= z1; cz++) {
          const k = cellKey(cx, cz);
          let a = polyGrid.get(k);
          if (!a) polyGrid.set(k, (a = []));
          a.push(b);
        }
    }
    polyGridDirty = false;
    polyGridLen = buildingPolys.length;
  };
  const insideBuilding = (x: number, z: number, pad: number, forCar = false): boolean => {
    if (polyGridDirty || polyGridLen !== buildingPolys.length) rebuildPolyGrid();
    const stamp = ++polyStamp;
    const pp = Math.max(0, pad);
    const x0 = Math.floor((x - pp) / POLY_CELL), x1 = Math.floor((x + pp) / POLY_CELL);
    const z0 = Math.floor((z - pp) / POLY_CELL), z1 = Math.floor((z + pp) / POLY_CELL);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const cell = polyGrid.get(cellKey(cx, cz));
        if (cell) for (const b of cell) {
          if (b.stamp === stamp) continue;
          b.stamp = stamp;
          if (b.off || (forCar && b.car)) continue;
          if (insidePoly(b, x, z, pad)) return true;
        }
      }
    return false;
  };
  const insidePoly = (b: (typeof buildingPolys)[number], x: number, z: number, pad: number): boolean => {
    {
      if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) return false;
      const r = b.p;
      let inside = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
        if (pad > 0) {
          const dx = xj - xi, dz = zj - zi;
          const len2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - xi) * dx + (z - zi) * dz) / len2));
          const ex = xi + t * dx - x, ez = zi + t * dz - z;
          if (ex * ex + ez * ez < pad * pad) return true;
        }
      }
      if (inside) return true;
    }
    return false;
  };

  // Oriented collision check: lets player walk freely up the steps & down every aisle of Maxwell Food Centre!
  const isPointBlocked = (x: number, z: number, pad: number, forCar = false): boolean => {
    if (x < -1400 || x > 1400 || z < -1400 || z > 1400) return true;
    // walk-in interiors own their rooms, doorways and five-foot ways (src/interiors)
    const inRoom = interiorBlocked(x, z, pad);
    if (inRoom !== undefined) return inRoom;

    const { lx, lz } = worldToMaxwellLocalXZ(x, z);
    if (Math.abs(lx) < 22.5 && Math.abs(lz) < 44.5) {
      if (isBlockedInMaxwellHall(lx, lz, pad, maxwellTables)) return true;
      // Raised platform side drop-offs where there are no stairs
      // (a 0.5 m band at the platform edge: it used to run 1.6 m out past the drawn edge)
      if (Math.abs(lz) < 38.5 && lx < -19.4 + pad && lx > -19.9 - pad) {
        return true;
      }
      if (Math.abs(lz) > 9.0 && Math.abs(lz) < 38.5 && lx > 19.4 - pad && lx < 19.9 + pad) {
        return true;
      }
      return false;
    }

    for (const c of colliders) {
      // for the car, thin solids (posts, trunks) are widened so they can't slip between its outline samples
      const p = forCar ? pad + Math.min(0.25, Math.max(0, (CAR_SAMPLE_GAP - Math.min(c.maxX - c.minX, c.maxZ - c.minZ)) / 2)) : pad;
      if (x > c.minX - p && x < c.maxX + p && z > c.minZ - p && z < c.maxZ + p) {
        if (c.off || (forCar && c.car)) continue;
        return true;
      }
    }
    if (treeTrunkBlocked && (forCar ? treeTrunkCarBlocked ?? treeTrunkBlocked : treeTrunkBlocked)(x, z, pad)) return true;
    return insideBuilding(x, z, pad * 0.5, forCar);
  };
  // smashed shopfronts (the car only): footprints give way inside these rectangles
  const carHoles: { cx: number; cz: number; nx: number; nz: number; depth: number; halfW: number }[] = [];
  const inCarHole = (x: number, z: number) => {
    for (const h of carHoles) {
      const dx = x - h.cx, dz = z - h.cz;
      const into = -(dx * h.nx + dz * h.nz);
      if (into < -0.6 || into > h.depth) continue;
      if (Math.abs(dx * h.nz - dz * h.nx) <= h.halfW) return true;
    }
    return false;
  };
  const addCarHole = (cx: number, cz: number, nx: number, nz: number, depth: number, halfW: number) => {
    carHoles.push({ cx, cz, nx, nz, depth, halfW });
    if (carHoles.length > 48) carHoles.shift();
  };
  const carSurfaceAt = (x: number, z: number): { src: string; small: boolean; poly: boolean } | null => {
    if (interiorBlocked(x, z, 0.05) !== undefined) return interiorBlocked(x, z, 0.05) ? { src: 'interior', small: false, poly: false } : null;
    for (const c of colliders) {
      if (c.off || c.car) continue;
      if (x > c.minX - 0.1 && x < c.maxX + 0.1 && z > c.minZ - 0.1 && z < c.maxZ + 0.1) return { src: c.src ?? '?', small: Math.max(c.maxX - c.minX, c.maxZ - c.minZ) < 1.2, poly: false };
    }
    if (polyGridDirty || polyGridLen !== buildingPolys.length) rebuildPolyGrid();
    const cell = polyGrid.get(cellKey(Math.floor(x / POLY_CELL), Math.floor(z / POLY_CELL)));
    if (cell) for (const b of cell) {
      if (b.off || b.car) continue;
      if (insidePoly(b, x, z, 0.08)) return { src: b.src ?? '?', small: Math.max(b.maxX - b.minX, b.maxZ - b.minZ) < 1.2, poly: true };
    }
    return null;
  };
  const isCarBlocked = (x: number, z: number, pad: number) => {
    if (carHoles.length && inCarHole(x, z)) {
      // inside a smashed shopfront: only boxes (columns registered as boxes, posts) and small rings stay solid
      for (const c of colliders) {
        const p = pad + Math.min(0.25, Math.max(0, (CAR_SAMPLE_GAP - Math.min(c.maxX - c.minX, c.maxZ - c.minZ)) / 2));
        if (x > c.minX - p && x < c.maxX + p && z > c.minZ - p && z < c.maxZ + p && !c.off && !c.car) return true;
      }
      if (polyGridDirty || polyGridLen !== buildingPolys.length) rebuildPolyGrid();
      const cell = polyGrid.get(cellKey(Math.floor(x / POLY_CELL), Math.floor(z / POLY_CELL)));
      if (cell) for (const b of cell) if (!b.off && !b.car && Math.max(b.maxX - b.minX, b.maxZ - b.minZ) < 1.2 && insidePoly(b, x, z, pad * 0.5)) return true;
      return false;
    }
    return isPointBlocked(x, z, pad, true);
  };
  const colliderTagsAt = (x: number, z: number, pad: number): string[] => {
    const out: string[] = [];
    const { lx, lz } = worldToMaxwellLocalXZ(x, z);
    if (Math.abs(lx) < 22.5 && Math.abs(lz) < 44.5) {
      if (isPointBlocked(x, z, pad)) out.push('maxwellHall');
      return out;
    }
    for (const c of colliders) if (!c.off && x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) out.push('box:' + (c.src ?? '?'));
    if (treeTrunkBlocked && treeTrunkBlocked(x, z, pad)) out.push('surveyTree');
    for (const b of buildingPolys) if (!b.off && insidePoly(b, x, z, pad * 0.5)) out.push('ring:' + (b.src ?? '?'));
    return out;
  };
  const collidersNear = (x: number, z: number, r: number, maxSize: number): ColliderEntry[] => {
    const out: ColliderEntry[] = [];
    const near = (c: ColliderEntry) =>
      c.maxX - c.minX <= maxSize && c.maxZ - c.minZ <= maxSize && Math.hypot((c.minX + c.maxX) / 2 - x, (c.minZ + c.maxZ) / 2 - z) <= r;
    for (const c of colliders) if (near(c)) out.push(c);
    if (polyGridDirty || polyGridLen !== buildingPolys.length) rebuildPolyGrid();
    const cell = polyGrid.get(cellKey(Math.floor(x / POLY_CELL), Math.floor(z / POLY_CELL)));
    if (cell) for (const b of cell) if (near(b)) out.push(b);
    return out;
  };
  const colliderRings = () => buildingPolys;

  // ============================================================================
  // 1. LASER-SCANNED 1K CC0 PBR MATERIALS (DIFFUSE + NORMAL + ROUGHNESS!)
  // ============================================================================
  // carriageway asphalt textures are loaded by roadSurface.ts


  const hallFloorDiff = loadTex(loader, '/textures/pbr/granite_walk_diffuse.jpg', true, 18, 36);
  const hallFloorNor = loadTex(loader, '/textures/pbr/granite_walk_nor_gl.jpg', false, 18, 36);

  const plasterNor = loadTex(loader, '/textures/pbr/plaster_nor_gl.jpg', false, 2, 2);

  // Real Photographic Alpha-Cutout Broadleaf Foliage Atlas
  const leafAtlas = loadTex(loader, '/textures/foliage_atlas.png', true, 0.47, 0.47);
  leafAtlas.wrapS = THREE.ClampToEdgeWrapping;
  leafAtlas.wrapT = THREE.ClampToEdgeWrapping;
  leafAtlas.offset.set(0.01, 0.01);
  const realLeafMat = new THREE.MeshStandardMaterial({
    map: leafAtlas,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    color: '#7da85c',
    roughness: 0.78,
  });

  const treeBarkTex = loadTex(loader, '/textures/tree_bark.jpg', true, 2, 3);
  const realBarkMat = new THREE.MeshStandardMaterial({
    map: treeBarkTex,
    bumpMap: treeBarkTex,
    bumpScale: 0.08,
    color: '#9c958b',
    roughness: 0.9,
  });

  // Paved footpath plane at kerb height; the road mask cuts the carriageways out of it (streetscape.ts)
  const streetGround = createStreetGround(scene);

  const lanternMaterial = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#b91c1c',
    emissiveIntensity: 0.88,
    roughness: 0.32,
  });

  const waterUniforms = { uTime: { value: 0 }, uNight: { value: 0 } };

  // Real One-Way Southbound South Bridge Road Continuous Traffic Spine (NE -> SW -> Neil Rd / Maxwell Rd!)
  const sbMainSpine: [number, number][] = [
    [-231.9, 390.2],
    [-206.5, 348.5],
    [-176.2, 293.3],
    [-147.3, 245.7],
    [-127.7, 210.2],
    [-118.7, 194.5],
    [-102.2, 165.2],
    [-60.3, 90.6],
    [-54.8, 81.0],
    [-33.2, 46.0],
    [-24.5, 32.9],
    [-15.0, 23.5],
    [-5.9, 10.7],
    // south of the bus stop the street splits round the planted median (LTA kerb island): the
    // southbound carriageway is the east one (Street View at the spawn, heading 223, and at the
    // Maxwell Rd beds, heading 300), on to the Maxwell Rd / Tanjong Pagar Rd junction
    [-2.1, -2.1],
    [4.5, -12.4],
    [10.4, -23.3],
    [25.4, -42.1],
    [39.8, -61.6],
    [48.0, -64.0],
  ];

  const offsetPolyline = (pts: [number, number][], lateralOffset: number): [number, number][] =>
    pts.map(([x, z], idx) => {
      const pPrev = pts[Math.max(0, idx - 1)];
      const pNext = pts[Math.min(pts.length - 1, idx + 1)];
      const dx = pNext[0] - pPrev[0];
      const dz = pNext[1] - pPrev[1];
      const l = Math.max(0.01, Math.hypot(dx, dz));
      return [x + (-dz / l) * lateralOffset, z + (dx / l) * lateralOffset];
    });

  const laneLeft = offsetPolyline(sbMainSpine, -2.5);
  const laneRight = offsetPolyline(sbMainSpine, 2.5);
  const cLeft = buildCumLengths(laneLeft);
  const cRight = buildCumLengths(laneRight);

  const laneSpecs: [boolean, PolylineTrafficPath['kind'], number, number][] = [
    [true, 'taxi_blue', 55, 11.2],
    [true, 'sedan_white', 145, 11.2],
    [true, 'taxi_yellow', 245, 11.2],
    [true, 'sedan_silver', 345, 11.2],
    [true, 'taxi_red', 435, 11.2],
    [false, 'sedan_silver', 25, 12.4],
    [false, 'taxi_blue', 115, 12.4],
    [false, 'sedan_black', 205, 12.4],
    [false, 'sedan_white', 305, 12.4],
    [false, 'sedan_navy', 405, 12.4],
  ];
  for (const [isLeft, kind, initD, spd] of laneSpecs) {
    trafficPaths.push({
      points: isLeft ? laneLeft : laneRight,
      cumLengths: isLeft ? cLeft.cumLengths : cRight.cumLengths,
      totalLength: isLeft ? cLeft.totalLength : cRight.totalLength,
      speed: spd,
      kind,
      initialDist: initD,
    });
  }

  // Sidewalk Stroller Paths hugging BOTH real sidewalks of South Bridge Rd!
  const walkEast = offsetPolyline(sbMainSpine, -7.6);
  const walkWest = offsetPolyline(sbMainSpine, 7.6);
  const cwEast = buildCumLengths(walkEast);
  const cwWest = buildCumLengths(walkWest);
  for (let i = 0; i < 18; i++) {
    const east = i % 2 === 0;
    strollerPaths.push({
      points: east ? walkEast : walkWest,
      cumLengths: east ? cwEast.cumLengths : cwWest.cumLengths,
      totalLength: east ? cwEast.totalLength : cwWest.totalLength,
      speed: 1.32 + (i % 3) * 0.16,
      initialDist: 28 + i * 24,
      dir: i % 3 === 0 ? -1 : 1,
      female: i % 2 === 1,
      outfit: i,
    });
  }

  // The spine above is the old OSM centre line. Once the carriageway is fitted to the LTA kerbs
  // (kerbFit.ts) South Bridge Rd is up to 17 m wide and the spine runs well off its middle: the left
  // lane rode the kerb and the bus-lane line, and the walks at a fixed ±7.6 m ended up in the road.
  // So once the street layer exists, both lanes and both walks are re-laid from the real kerbs:
  // the left lane (buses, which pull in at the stops) 2.3 m off the left kerb, the right lane one
  // lane further over, and the walks on the footpath just behind each kerb.
  const refitSpinePaths = (onC: (x: number, z: number) => boolean, blocked: (x: number, z: number, pad: number) => boolean, islands: KerbIsland[] = []) => {
    // samples every 2 m with unit tangent; +n is the drivers' right (this frame has x pointing west)
    const S: { x: number; z: number; nx: number; nz: number }[] = [];
    for (let i = 0; i < sbMainSpine.length - 1; i++) {
      const [ax, az] = sbMainSpine[i], [bx, bz] = sbMainSpine[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      const tx = (bx - ax) / l, tz = (bz - az) / l;
      for (let s = 0; s < l; s += 2) S.push({ x: ax + tx * s, z: az + tz * s, nx: -tz, nz: tx });
    }
    const last = sbMainSpine[sbMainSpine.length - 1];
    S.push({ ...S[S.length - 1], x: last[0], z: last[1] });
    const N = S.length;
    // Across each sample the carriageway is a set of runs (two where an island splits it), so the
    // paths keep to one carriageway and do not hop over a traffic island the old centre line follows.
    const raw: (number | null)[][] = [[], []];
    const R = 16, STEPD = 0.2;
    for (const s of S) {
      const runs: [number, number][] = [];
      let r0: number | null = null;
      for (let d = -R; d <= R + 1e-6; d += STEPD) {
        const on = onC(s.x + s.nx * d, s.z + s.nz * d);
        if (on && r0 === null) r0 = d;
        if ((!on || d + STEPD > R) && r0 !== null) {
          runs.push([r0, on ? d : d - STEPD]);
          r0 = null;
        }
      }
      // the run under the spine; where the spine runs along an island, the carriageway on the
      // drivers' left (-n: Singapore drives on the left, so that is the one going this way)
      let run: [number, number] | null = runs.find((q) => q[0] <= 0 && q[1] >= 0) ?? null;
      let best = run ? 0 : Infinity;
      if (!run) {
        const neg = runs.filter((q) => q[1] < 0 && q[1] > -6).pop();
        const pos = runs.find((q) => q[0] > 0 && q[0] < 6);
        run = neg ?? pos ?? null;
        best = run ? Math.min(Math.abs(run[0]), Math.abs(run[1])) : Infinity;
      }
      if (!run || best > 6) {
        raw[0].push(null);
        raw[1].push(null);
        continue;
      }
      const eA = run[0] <= -R + 0.01 ? null : run[0] - STEPD / 2;
      const eB = run[1] >= R - 0.01 ? null : run[1] + STEPD / 2;
      raw[0].push(eA);
      raw[1].push(eB);
    }
    // a junction mouth or a side street reads as a far edge: running median, then bridge the gaps
    const edge = raw.map((r) => {
      const med = r.map((v, i) => {
        if (v === null) return null;
        const w: number[] = [];
        for (let j = Math.max(0, i - 4); j <= Math.min(N - 1, i + 4); j++) if (r[j] !== null) w.push(r[j]!);
        if (w.length < 3) return null;
        w.sort((a, b) => a - b);
        return w[w.length >> 1];
      });
      const e = med.slice();
      for (let i = 0; i < N; i++) {
        if (e[i] !== null) continue;
        let a = i - 1, b = i + 1;
        while (a >= 0 && med[a] === null) a--;
        while (b < N && med[b] === null) b++;
        e[i] = a >= 0 && b < N ? med[a]! + ((med[b]! - med[a]!) * (i - a)) / (b - a) : a >= 0 ? med[a]! : b < N ? med[b]! : 0;
      }
      return e.map((_, i) => {
        let s = 0, n = 0;
        for (let j = Math.max(0, i - 4); j <= Math.min(N - 1, i + 4); j++) { s += e[j]!; n++; }
        return s / n;
      });
    });
    const at = (i: number, d: number): [number, number] => [S[i].x + S[i].nx * d, S[i].z + S[i].nz * d];
    const left: [number, number][] = [], right: [number, number][] = [];
    const walks: [number, number][][] = [[], []];
    const offs: number[][] = [[], []];
    const laneOff: number[][] = [[], []];
    const fitOff: number[][] = [[], []];
    for (let i = 0; i < N; i++) {
      // lanes keep to the narrowest carriageway within ±6 m (an island nose comes up fast)
      let eA = -Infinity, eB = Infinity;
      for (let j = Math.max(0, i - 3); j <= Math.min(N - 1, i + 3); j++) {
        eA = Math.max(eA, edge[0][j]);
        eB = Math.min(eB, edge[1][j]);
      }
      let oL = eA + 2.3, oR = oL + 3.4;
      if (oR > eB - 2.0) {
        const c = (eA + eB) / 2;
        oL = Math.min(oL, c - 1.6);
        oR = Math.max(oL + 3.0, Math.min(oR, eB - 1.8));
      }
      laneOff[0].push(oL);
      laneOff[1].push(oR);
      // walks: on the footpath 1.1..3.2 m behind the kerb, clear of buildings
      for (let k = 0; k < 2; k++) {
        const sg = k === 0 ? -1 : 1, e = edge[k][i];
        let o = 2.0;
        for (const off of [2.0, 1.5, 2.6, 1.1, 3.2]) {
          const q = at(i, e + sg * off);
          if (!onC(q[0], q[1]) && !blocked(q[0], q[1], 0.35)) {
            o = off;
            break;
          }
        }
        offs[k].push(o);
      }
    }
    // a lane steers round what stands in it (island noses, railings, planters): the nearest clear
    // lateral shift, spread over the neighbouring samples so the car eases across
    for (let k = 0; k < 2; k++) {
      // per sample the smallest clear shift each way (0 when the lane is clear)
      const need = laneOff[k].map((o, i) => {
        const ok = (d: number) => {
          // the sample and the way on to the next one (a lane crossing a junction moves sideways fast)
          const q = at(i, o + d), r = i + 1 < N ? at(i + 1, laneOff[k][i + 1] + d) : q;
          for (const t of [0, 0.5]) {
            const x = q[0] + (r[0] - q[0]) * t, z = q[1] + (r[1] - q[1]) * t;
            if (!onC(x, z) || blocked(x, z, 1.1)) return false;
          }
          return true;
        };
        if (ok(0)) return [0, 0];
        let p = 3, m = 3;
        for (let d = 0.4; d <= 2.8; d += 0.4) if (ok(d)) { p = d; break; }
        for (let d = 0.4; d <= 2.8; d += 0.4) if (ok(-d)) { m = d; break; }
        return [p, m];
      });
      // over a stretch, one side (the nearer) and the largest shift it needs
      const wide = need.map((_, i) => {
        let p = 0, m = 0;
        for (let j = Math.max(0, i - 5); j <= Math.min(N - 1, i + 5); j++) { p = Math.max(p, need[j][0]); m = Math.max(m, need[j][1]); }
        return p <= m ? Math.min(p, 2.8) : -Math.min(m, 2.8);
      });
      for (let i = 0; i < N; i++) {
        let a = 0, n = 0;
        for (let j = Math.max(0, i - 2); j <= Math.min(N - 1, i + 2); j++) { a += wide[j]; n++; }
        fitOff[k].push(laneOff[k][i] + a / n);
      }
    }
    // Where the hand-drawn lanes (±2.5 m off the spine) still sit well inside the carriageway, clear
    // of everything, they stay: through the Maxwell junction they were drawn round the islands. The
    // refitted lanes take over, blended over ~10 m, wherever either old lane fails.
    const oldOk = (i: number, o: number) => {
      for (const d of [0, -1.3, 1.3]) {
        const q = at(i, o + d);
        if (!onC(q[0], q[1])) return false;
      }
      const q = at(i, o);
      return !blocked(q[0], q[1], 1.1);
    };
    const bad = S.map((_, i) => (oldOk(i, -2.5) && oldOk(i, 2.5) ? 0 : 1));
    const grow = bad.map((_, i) => {
      let m = 0;
      for (let j = Math.max(0, i - 4); j <= Math.min(N - 1, i + 4); j++) m = Math.max(m, bad[j]);
      return m;
    });
    for (let i = 0; i < N; i++) {
      let a = 0, n = 0;
      for (let j = Math.max(0, i - 3); j <= Math.min(N - 1, i + 3); j++) { a += grow[j]; n++; }
      const w = a / n;
      left.push(at(i, -2.5 * (1 - w) + fitOff[0][i] * w));
      right.push(at(i, 2.5 * (1 - w) + fitOff[1][i] * w));
    }
    // a walker keeps a steady line: median of the chosen setbacks
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < N; i++) {
        const w = offs[k].slice(Math.max(0, i - 3), i + 4).sort((a, b) => a - b);
        const sg = k === 0 ? -1 : 1;
        // across a side-street mouth the walk passes round a kerb island standing in it
        let o = edge[k][i] + sg * w[w.length >> 1];
        for (const d of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4]) {
          const q = at(i, o + d);
          if (!islands.some((isl) => inRing(isl.ring, q[0], q[1]) || ringEdgeDist(isl.ring, q[0], q[1]) < 0.9)) {
            o += d;
            break;
          }
        }
        walks[k].push(at(i, o));
      }
    const thin = (p: [number, number][]) => p.filter((_, i) => i % 2 === 0 || i === p.length - 1);
    const swap = (old: [number, number][], pts: [number, number][]) => {
      const c = buildCumLengths(pts);
      for (const tp of trafficPaths) if (tp.points === old) Object.assign(tp, { points: pts, cumLengths: c.cumLengths, totalLength: c.totalLength });
      for (const sp of strollerPaths) if (sp.points === old) Object.assign(sp, { points: pts, cumLengths: c.cumLengths, totalLength: c.totalLength });
    };
    swap(laneLeft, left);
    swap(laneRight, right);
    // Where the far side of a walk is carriageway again it is out on a traffic island (the Maxwell
    // junction): the walk keeps its longest stretch without such a run (short ones are side-street
    // mouths, crossed at the kerb line).
    const keep = (k: number) => {
      const sg = k === 0 ? -1 : 1;
      const bad = walks[k].map(([x, z], i) => {
        if (onC(x, z)) return true;
        for (let d = 1; d <= 6; d += 1) if (onC(x + S[i].nx * sg * d, z + S[i].nz * sg * d)) return true;
        return false;
      });
      // stretches split by bad runs longer than 12 samples; keep the longest
      let best: [number, number] = [0, -1], a = 0;
      for (let i = 0; i <= N; i++) {
        if (i < N && !bad[i]) continue;
        let j = i;
        while (j < N && bad[j]) j++;
        if (j - i > 12 || j >= N) {
          const b = j >= N && j - i <= 12 ? N - 1 : i - 1;
          if (b - a > best[1] - best[0]) best = [a, b];
          a = j;
        }
        i = j;
      }
      if (best[1] - best[0] < 20) best = [0, N - 1];
      return walks[k].slice(best[0], best[1] + 1);
    };
    swap(walkEast, thin(keep(0)));
    swap(walkWest, thin(keep(1)));
  };

  const chatPairs = [
    { x: -17.2, z: 9.5, outfitA: 2, outfitB: 5 },    // Outside Maxwell MRT / Bus Stop
    { x: -10.5, z: 38.0, outfitA: 1, outfitB: 6 },   // Outside Buddha Tooth Relic Temple
    { x: -58.0, z: 102.0, outfitA: 3, outfitB: 7 },  // Smith St sidewalk
    { x: -104.0, z: 188.0, outfitA: 4, outfitB: 2 }, // Pagoda St & Sri Mariamman Arch
  ];

  // ============================================================================
  // 2. BUILD WALKABLE, BUSTLING INTERIOR 3D MAXWELL FOOD CENTRE IMMEDIATELY!
  //    (Modeled 1:1 from real Maxwell Street View 01_maxwell_front.jpg!)
  // ============================================================================
  {
    const mg = new THREE.Group();
    mg.name = 'maxwellHall';
    mg.position.set(MAXWELL_CENTER_X, 0, MAXWELL_CENTER_Z);
    mg.rotation.y = MAXWELL_ROT_Y;
    scene.add(mg);

    const creamPlaster = new THREE.MeshStandardMaterial({
      color: '#f2ece1',
      normalMap: plasterNor,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.76,
    });
    const ochreWaveTrim = new THREE.MeshStandardMaterial({
      color: '#d98245',
      roughness: 0.62,
    });
    // Sun-faded green corrugated roof, as at the real Maxwell
    const zincRoofMat = new THREE.MeshStandardMaterial({
      color: '#6f9a7c',
      emissive: '#243f30',
      emissiveIntensity: 0.55,
      metalness: 0.25,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    const whiteSoffitMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const darkTrussSteel = new THREE.MeshStandardMaterial({
      color: '#334155',
      metalness: 0.65,
      roughness: 0.42,
    });
    // Flamed granite with real-metre UVs (the old paver map was stretched 30 m across each step)
    const stepGranite = new THREE.MeshStandardMaterial({
      map: graniteSlabTexture(),
      color: '#e2ded6',
      roughness: 0.8,
    });
    const hallTileMat = new THREE.MeshStandardMaterial({
      map: hallFloorDiff,
      normalMap: hallFloorNor,
      normalScale: new THREE.Vector2(0.35, 0.35),
      color: '#c4bfb6',
      roughness: 0.68,
    });
    const stainlessMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.86,
      roughness: 0.22,
    });
    const darkIronMat = new THREE.MeshStandardMaterial({
      color: '#18181b',
      metalness: 0.58,
      roughness: 0.4,
    });

    // 1. Raised Granite Market Platform (39.2m wide x 78.4m long, top at y = 0.88m!)
    const platform = new THREE.Mesh(worldUvBox(39.2, 0.86, 78.4), stepGranite);
    platform.position.set(0, 0.43, 0);
    platform.receiveShadow = true;
    mg.add(platform);

    // Non-slip speckled ceramic hawker hall floor slab at y = 0.88m
    const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(37.6, 76.8), hallTileMat);
    hallFloor.rotation.x = -Math.PI / 2;
    hallFloor.position.set(0, 0.88, 0);
    hallFloor.receiveShadow = true;
    mg.add(hallFloor);

    // 2. Wide 6-Step Granite Entrance Stairs + Twin Brushed Stainless Handrails (NW Main Entrance!)
    for (let st = 0; st < 6; st++) {
      const stepH = 0.145;
      const step = new THREE.Mesh(worldUvBox(30.0, stepH, 0.82), stepGranite);
      step.position.set(0, stepH * 0.5 + st * 0.135, 43.4 - st * 0.78);
      step.receiveShadow = true;
      mg.add(step);
    }
    buildMaxwellRailings(mg);

    // Back SE & Side NE secondary stairs so every side looks grounded & architectural
    for (let st = 0; st < 5; st++) {
      const backStep = new THREE.Mesh(worldUvBox(22.0, 0.16, 0.78), stepGranite);
      backStep.position.set(0, 0.08 + st * 0.16, -42.8 + st * 0.74);
      mg.add(backStep);

      const sideStep = new THREE.Mesh(worldUvBox(0.78, 0.16, 16.0), stepGranite);
      sideStep.position.set(23.0 - st * 0.74, 0.08 + st * 0.16, 0);
      mg.add(sideStep);
    }

    // Vintage black globe lamp posts flanking Maxwell's front terrace (01_maxwell_front.jpg!)
    const warmGlobeMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fde68a',
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    for (const lx of [-5.2, 5.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 3.3, 10), darkIronMat);
      post.position.set(lx, 0.88 + 1.65, 38.6);
      post.castShadow = true;
      mg.add(post);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), warmGlobeMat);
      globe.position.set(lx, 0.88 + 3.42, 38.6);
      mg.add(globe);
    }

    // ============================================================================
    // 5. EIGHT ULTRA-DETAILED 3D SINGAPORE HAWKER STALLS + WOK FIRES + HANGING DUCKS/CHICKENS!
    // ============================================================================
    // Names, units and menus of the eight named stalls live in maxwellStalls.ts (shared with ordering).
    const stallConfigs = MAXWELL_HERO_STALLS;

    buildMaxwellHall(mg, stallConfigs, {
      get stallLod() {
        return maxwellOut.stallLod;
      },
      set stallLod(g) {
        maxwellOut.stallLod = g;
      },
      get steam() {
        return maxwellOut.steam;
      },
      set steam(st) {
        maxwellOut.steam = st;
      },
      ceilingFans,
      nightLights,
      hawkerCooks,
      hawkerDiners,
      hawkerStanding,
      maxwellTables,
    });
    // (the memory branch's per-distance rebuild of the hall's inside is off: the second-pass hall from
    // am-maxwell shares its zoned far batches between the roof and the stalls, so it has no separate inside part)
    // soft contact shadows under the tables and their ring of stools (contactShadows.ts)
    addContactShadows(mg, maxwellTables.map((t) => ({ x: t.lx, z: t.lz, r: 1.25 })), 0.88, 0.7, 'contactShadowsMaxwell');
    // sun shafts through the four ridge skylight strips (hallShafts.ts); strip geometry from maxwellHall.ts
    {
      const sunLocal = SUN_OFFSET.clone().normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), -MAXWELL_ROT_Y);
      const strips = [-7.75, 7.75].flatMap((bx) => [-1, 1].map((s) => ({ x: bx + s * 0.8, hw: 0.6, z0: -35.6, z1: 35.6, y: 8.8 })));
      addHallShafts(mg, strips, 0.88, sunLocal);
    }
    // tube rows, skylight daylight and a neutralised truss bounce, as one field in the hall's materials
    applyHallLight(mg);
  }

  // ============================================================================
  // 3. LOAD REAL CHINATOWN OSM POLYGONS -> RASTERIZE 3D-TILES MASK + BUILD GTA STREETS!
  // ============================================================================
  const builtBusStops: { x: number; z: number; code: string }[] = [];
  // surveyed LTA street furniture (ltaFurniture.ts): fetched now, built in the last step
  const ltaFurnitureData = loadLtaFurnitureData();
  const streetNamesZh = loadStreetNamesZh();
  // the CJK faces every Chinese character on a canvas is set in (signs/cjk.ts): in before anything is painted
  const cjkFaces = cjkFontsReady();
  // The build runs in steps with a short break between them, so the loading screen keeps painting
  // (one 6+ s block froze it at 0% on slower machines). A hidden tab gets no animation frames, so
  // the break also ends on a timer.
  const buildStage = { frac: 0, label: 'Building Chinatown' };
  const buildStep = (frac: number, label: string) =>
    new Promise<void>((resolve) => {
      bootMark(buildStage.label);
      buildStage.frac = frac;
      buildStage.label = label;
      let done = false;
      const go = () => {
        if (!done) {
          done = true;
          resolve();
        }
      };
      requestAnimationFrame(() => setTimeout(go, 0));
      setTimeout(go, 60);
    });
  loadSurveyTrees(); // NParks tree inventory, fetched alongside the city data
  if (heroTreesMode() === 'baked') loadBakedIndex();
  const ltaKerbs = loadLtaKerbs(); // LTA kerb lines, then the paint layers and URA lots, fetched alongside
  const ltaRoad = loadLtaRoadData();
  const skyBlocks = loadSkylineBlocks(); // HDB / OSM heights for the big blocks (skylineFixes.ts)
  // the CBD, Marina Bay and Tanjong Pagar towers past the edge of the building list (OSM footprints and heights,
  // tools/opendata/build_cbd_towers.py): the cluster behind Pagoda St in the v04 photo
  const cbdTowers: Promise<{ towers: { p: [number, number][]; h: number; base: number; kind: 'office' | 'block' }[]; heights?: [number, number, number][] } | null> = fetch('/data/open/cbd_towers.json')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  // NEA food-shop licences (eating_establishments.json): which shophouse units are eateries
  const foodLicences = fetch('/data/open/eating_establishments.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { items: [number, number, ...unknown[]][] } | null) => setFoodLicencePoints((d?.items ?? []).map((r) => [r[0], r[1]] as [number, number])))
    .catch(() => undefined);
  const readyPromise = fetch('/data/chinatown_real.json')
    .then((r) => r.json())
    .then(async (data: ChinatownOsmData) => {
      // street fronts moved onto the real building lines (buildingLines.ts) before any layer uses them
      correctBuildingLines(data.buildings);
      // Pagoda St's south row on the straight line the 2026-01-10 photo shows (pagoda2026.ts)
      relayPagoda2026Fronts(data.buildings as never);
      await cjkFaces;
      // Amoy Street Food Centre is a two-storey hawker centre (the 红乐 storyline's meeting place); the
      // OSM extract carries a neighbouring tower's 207 m height on its footprint.
      for (const b of data.buildings as { n?: string; h: number; s: string }[]) if (b.n === 'Amoy Street Food Centre' && b.h > 40) Object.assign(b, { h: 11, s: 'midrise' });
      // Real heights for the big blocks (Chinatown Complex, Kreta Ayer, Hong Lim, Cecil St) and the
      // towers the extract missed (The Pinnacle@Duxton, Tanjong Pagar Plaza), from HDB and OSM open data
      {
        const rep = applySkylineFixes(data.buildings, await skyBlocks);
        console.info(`[skyline] heights ${rep.changed.length} changed, ${rep.added.length} blocks added, ${rep.dropped} duplicates dropped`, rep);
      }
      // carriageways re-centred and re-widened onto the LTA kerb lines (kerbFit.ts), before the tile
      // mask, kerbs, paint, trees and bus stops are laid from them
      const kerbs = await ltaKerbs;
      // each road keeps its OSM index through the fit (the traffic lane graph joins the fitted pieces
      // back onto the OSM junctions: traffic/laneGraph.ts)
      data.roads.forEach((r, i) => ((r as { src?: number }).src = i));
      setRawRoads(data.roads.slice());
      if (kerbs) {
        const tFit = performance.now();
        const fit = fitRoadsToKerbs(data.roads, kerbs, data.buildings);
        data.roads = fit.roads;
        setFittedRoads(fit.roads);
        console.info(`[kerbFit] ${fit.stats.roads} roads -> ${fit.stats.pieces} pieces; samples both/one/none ${fit.stats.samplesBoth}/${fit.stats.samplesOne}/${fit.stats.samplesNone}; held back by buildings ${fit.stats.capped}; ${(performance.now() - tFit).toFixed(0)} ms`);
      }
      // --- STEP A: RASTERIZE SURGICAL 3D TILES MASK (R = Carriageway, G = Maxwell, B = Sidewalks) ---
      const makeMaskCanvas = () => {
        const c = document.createElement('canvas');
        c.width = MASK_RES;
        c.height = MASK_RES;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, MASK_RES, MASK_RES);
        return { c, ctx };
      };
      const pxPerMeter = MASK_RES / maskBounds.size;
      const toPxX = (x: number) => ((x - maskBounds.minX) / maskBounds.size) * MASK_RES;
      const toPxY = (z: number) => ((z - maskBounds.minZ) / maskBounds.size) * MASK_RES;

      const { ctx: ctxR } = makeMaskCanvas();
      const { ctx: ctxG } = makeMaskCanvas();
      const { ctx: ctxB } = makeMaskCanvas();
      const { ctx: ctxA } = makeMaskCanvas(); // A = real building footprints (keep all tile geometry here)
      const paintPoly = (ctx: CanvasRenderingContext2D, ring: [number, number][], padMeters: number) => {
        if (ring.length < 3) return;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineJoin = 'round';
        ctx.lineWidth = padMeters * 2 * pxPerMeter;
        ctx.beginPath();
        ctx.moveTo(toPxX(ring[0][0]), toPxY(ring[0][1]));
        for (let i = 1; i < ring.length; i++) ctx.lineTo(toPxX(ring[i][0]), toPxY(ring[i][1]));
        ctx.closePath();
        ctx.fill();
        if (padMeters > 0) ctx.stroke();
      };

      // 1. Paint road carriageways on R & wider road+sidewalks on B
      for (const road of data.roads) {
        if (road.p.length < 2) continue;
        const drawPath = (ctx: CanvasRenderingContext2D) => {
          ctx.beginPath();
          ctx.moveTo(toPxX(road.p[0][0]), toPxY(road.p[0][1]));
          for (let i = 1; i < road.p.length; i++) {
            ctx.lineTo(toPxX(road.p[i][0]), toPxY(road.p[i][1]));
          }
          ctx.stroke();
        };

        ctxB.strokeStyle = '#ffffff';
        ctxB.lineCap = 'round';
        ctxB.lineJoin = 'round';
        ctxB.lineWidth = (road.w + 8.0) * pxPerMeter;
        drawPath(ctxB);

        if (road.k !== 'pedestrian') {
          ctxR.strokeStyle = '#ffffff';
          ctxR.lineCap = 'round';
          ctxR.lineJoin = 'round';
          ctxR.lineWidth = (road.w + 0.6) * pxPerMeter;
          drawPath(ctxR);
        }
      }

      const isOpenSite = (c: [number, number]) => Math.hypot(c[0] - 214.4, c[1] + 27.3) < 3;
      // N: the bare carriageway, ignoring building outlines. Where a kept real building's wall stands
      // in the road (the scan and the OSM centre lines disagree by a few metres, e.g. the Fairfield
      // church on Maxwell Rd) its smeared ground floor is cut to NEAR_ROAD_CLIP_H (R = mid-grey).
      const { ctx: ctxN } = makeMaskCanvas();
      ctxN.strokeStyle = '#ffffff';
      ctxN.lineCap = 'round';
      ctxN.lineJoin = 'round';
      for (const road of data.roads) {
        if (road.p.length < 2 || road.k === 'pedestrian') continue;
        ctxN.lineWidth = (road.w + 1.0) * pxPerMeter;
        ctxN.beginPath();
        ctxN.moveTo(toPxX(road.p[0][0]), toPxY(road.p[0][1]));
        for (let i = 1; i < road.p.length; i++) ctxN.lineTo(toPxX(road.p[i][0]), toPxY(road.p[i][1]));
        ctxN.stroke();
      }

      // A: the photogrammetry is only cleared along the streets and plazas the player uses
      // (carriageway + 20 m either side). Block interiors, yards and construction sites keep their
      // tiles whole: clipping them at an arbitrary line left sliced trees and cranes floating.
      ctxA.fillStyle = '#ffffff';
      ctxA.fillRect(0, 0, MASK_RES, MASK_RES);
      // Inside the play area everything that is not a kept tower is cleared (procedural city).
      ctxA.fillStyle = '#000000';
      ctxA.beginPath();
      ctxA.arc(toPxX(0), toPxY(0), PLAIN_RADIUS * pxPerMeter, 0, Math.PI * 2);
      ctxA.fill();
      // ...except unmapped ground: places more than 25 m from any mapped building or park (e.g. the
      // blocks and slopes off New Bridge Rd towards Outram that have no footprints in our data).
      // Nothing procedural stands there, and wiping them left their parts outside the disc as torn
      // ribbons and an empty field, so their tiles stay whole. Road corridors are cleared below.
      {
        const { c: uc, ctx: u } = makeMaskCanvas();
        u.fillStyle = '#ffffff';
        u.beginPath();
        u.arc(toPxX(0), toPxY(0), PLAIN_RADIUS * pxPerMeter, 0, Math.PI * 2);
        u.fill();
        u.fillStyle = '#000000';
        u.strokeStyle = '#000000';
        u.lineJoin = 'round';
        u.lineWidth = 50 * pxPerMeter;
        for (const ring of [...data.buildings.map((b) => b.p), ...data.parks]) {
          if (ring.length < 3) continue;
          u.beginPath();
          u.moveTo(toPxX(ring[0][0]), toPxY(ring[0][1]));
          for (let i = 1; i < ring.length; i++) u.lineTo(toPxX(ring[i][0]), toPxY(ring[i][1]));
          u.closePath();
          u.fill();
          u.stroke();
        }
        ctxA.globalCompositeOperation = 'lighten';
        ctxA.drawImage(uc, 0, 0);
        ctxA.globalCompositeOperation = 'source-over';
      }
      ctxA.strokeStyle = '#000000';
      ctxA.lineCap = 'round';
      ctxA.lineJoin = 'round';
      for (const road of data.roads) {
        if (road.p.length < 2) continue;
        ctxA.lineWidth = (road.w + 40.0) * pxPerMeter;
        ctxA.beginPath();
        ctxA.moveTo(toPxX(road.p[0][0]), toPxY(road.p[0][1]));
        for (let i = 1; i < road.p.length; i++) ctxA.lineTo(toPxX(road.p[i][0]), toPxY(road.p[i][1]));
        ctxA.stroke();
      }
      // Open plazas: around Maxwell Food Centre and the MRT junction block
      {
        const corners = [
          [-36, -56],
          [36, -56],
          [36, 56],
          [-36, 56],
        ].map(([lx, lz]) => maxwellLocalToWorldXZ(lx, lz));
        ctxA.fillStyle = '#000000';
        ctxA.beginPath();
        ctxA.moveTo(toPxX(corners[0].x), toPxY(corners[0].z));
        for (const c of corners.slice(1)) ctxA.lineTo(toPxX(c.x), toPxY(c.z));
        ctxA.closePath();
        ctxA.fill();
        ctxA.beginPath();
        ctxA.arc(toPxX(-31.7), toPxY(-2.2), 22 * pxPerMeter, 0, Math.PI * 2);
        ctxA.fill();
      }
      // B: the 0.7 m low clip covers everything outside building footprints, so bumpy draped
      // ground in the kept block interiors stays under the footpath plane.
      ctxB.fillStyle = '#ffffff';
      ctxB.fillRect(0, 0, MASK_RES, MASK_RES);

      // 2. Erase all real OSM building & landmark footprints (except Maxwell!) from R & B so ZERO 3D-Tiles building walls get clipped!
      const erasePoly = (ctx: CanvasRenderingContext2D, ring: [number, number][], padMeters: number) => {
        if (ring.length < 3) return;
        ctx.fillStyle = '#000000';
        ctx.strokeStyle = '#000000';
        ctx.lineJoin = 'round';
        ctx.lineWidth = padMeters * 2 * pxPerMeter;
        ctx.beginPath();
        ctx.moveTo(toPxX(ring[0][0]), toPxY(ring[0][1]));
        for (let i = 1; i < ring.length; i++) {
          ctx.lineTo(toPxX(ring[i][0]), toPxY(ring[i][1]));
        }
        ctx.closePath();
        ctx.fill();
        if (padMeters > 0) ctx.stroke();
      };

      const pointInPoly = (r: [number, number][], x: number, z: number) => {
        let inside = false;
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
          if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
        }
        return inside;
      };
      const buddhaHero = Object.entries(data.heroes).find(([n]) => /buddha tooth/i.test(n));
      const buddhaRing = buddhaHero ? buddhaHero[1].p : null;

      for (const b of data.buildings) {
        // Skip any sub-polygon overlapping Maxwell Food Centre
        const mTest = worldToMaxwellLocalXZ(b.c[0], b.c[1]);
        if (Math.abs(mTest.lx) < 23 && Math.abs(mTest.lz) < 43) continue;
        // Maxwell MRT junction block: no real building in the scan, only a pale ground blob.
        // Leave it out of the kept set (and collision) so it reads as open pavement.
        if (Math.hypot(b.c[0] + 31.7, b.c[1] + 2.2) < 3) continue;
        // Neil Rd / Kreta Ayer Rd construction site: the 50 m outline is still an open site in the scan
        // (cranes, hoarding, overhanging roadside trees), so its tiles get the open-ground treatment.
        if (isOpenSite(b.c)) {
          registerBuildingPoly(b.p, 'openSite');
          // ...but the new block's top storeys and crane jib stand above the 52 m line that open
          // ground keeps, and floated as a white-and-red fragment over Maxwell Rd once the rest was
          // cut: clip the site at every height (A = mid-grey)
          ctxA.fillStyle = '#808080';
          ctxA.strokeStyle = '#808080';
          ctxA.lineJoin = 'round';
          ctxA.lineWidth = 7 * 2 * pxPerMeter; // the crown overhangs the outline by up to ~5 m
          ctxA.beginPath();
          ctxA.moveTo(toPxX(b.p[0][0]), toPxY(b.p[0][1]));
          for (let i = 1; i < b.p.length; i++) ctxA.lineTo(toPxX(b.p[i][0]), toPxY(b.p[i][1]));
          ctxA.closePath();
          ctxA.fill();
          ctxA.stroke();
          continue;
        }
        // Footprints inside the Buddha Tooth block are covered by the procedural temple
        if (buddhaRing && pointInPoly(buddhaRing, b.c[0], b.c[1])) continue;

        erasePoly(ctxR, b.p, 1.85); // Keep 3.25m carriageway clip safely away from building walls!
        erasePoly(ctxB, b.p, 0.35);

        paintPoly(ctxA, b.p, 3.0);
        // A landmark rebuilt in landmarks.ts / civicLandmarks.ts collides on what it draws; its OSM
        // outline only keeps the build's placement passes off the site (switched off once built).
        registerBuildingPoly(b.p, isLandmarkSite(b.c[0], b.c[1]) ? 'landmarkSite' : 'osm');
      }

      for (const [heroName, heroObj] of Object.entries(data.heroes)) {
        if (heroName.includes('Maxwell')) {
          // Paint G = 255 across Maxwell Food Centre's exact polygon (+3m margin) to excise the sealed photogrammetry shell!
          ctxG.fillStyle = '#ffffff';
          ctxG.strokeStyle = '#ffffff';
          ctxG.lineJoin = 'round';
          ctxG.lineWidth = 6.0 * pxPerMeter;
          ctxG.beginPath();
          ctxG.moveTo(toPxX(heroObj.p[0][0]), toPxY(heroObj.p[0][1]));
          for (let i = 1; i < heroObj.p.length; i++) {
            ctxG.lineTo(toPxX(heroObj.p[i][0]), toPxY(heroObj.p[i][1]));
          }
          ctxG.closePath();
          ctxG.fill();
          ctxG.stroke();
        } else if (heroObj.p === buddhaRing) {
          // Buddha Tooth Relic Temple: procedural model; its tiles get clipped (grey A) below
          erasePoly(ctxR, heroObj.p, 2.2);
          erasePoly(ctxB, heroObj.p, 0.5);
          // collide on the temple as built (podium, porch, steps, forecourt), not the wider OSM outline
          // opt-in hero landmark (?heroTemple=1 or localStorage zb.heroTemple = '1'), same placement and footprint
          const temple = (heroTempleEnabled() ? buildHeroTemple : buildBuddhaToothTemple)(scene, heroObj.p);
          for (const r of (temple.userData.collide as [number, number][][] | undefined) ?? [heroObj.p]) registerBuildingPoly(r, 'buddhaTooth');
        } else {
          // Keep Sri Mariamman & Jamae Mosque 100% unclipped in Google 3D Tiles!
          erasePoly(ctxR, heroObj.p, 2.2);
          erasePoly(ctxB, heroObj.p, 0.5);

          paintPoly(ctxA, heroObj.p, 2.0);
          registerBuildingPoly(heroObj.p, 'hero:' + heroName);
        }
      }

      await buildStep(0.15, 'Raising the shophouses');
      await foodLicences;
      // GTA-style procedural shophouses replace the soft photogrammetry for low-rise blocks.
      // Their footprints get A = mid-grey so the tile shader clips the photogrammetry underneath.
      const heroCentres = Object.values(data.heroes).map((hh) => hh.c);
      const shopLayer = await buildShophouseLayer(
        scene,
        data.buildings,
        (cx, cz) => {
          const m = worldToMaxwellLocalXZ(cx, cz);
          if (Math.abs(m.lx) < 23 && Math.abs(m.lz) < 43) return true;
          if (buddhaRing && pointInPoly(buddhaRing, cx, cz)) return true;
          if (isLandmarkSite(cx, cz)) return true;
          if (isKeongSaikWedge(cx, cz)) return true; // its own module (keongSaikWedge.ts)
          if (pagoda2026SkipBuilding(cx, cz)) return true; // the single-storey shop under the 2026 mural gable (pagoda2026.ts)
          return heroCentres.some(([hx, hz]) => Math.hypot(cx - hx, cz - hz) < 25);
        },
        data.roads,
        Object.values(data.heroes).map((hh) => hh.p),
        (f) => {
          buildStage.frac = 0.15 + 0.15 * f;
          return new Promise((r) => setTimeout(r, 0));
        }
      );
      const { replaced } = shopLayer;
      // opt-in hero shophouse units (?hero=1): built where the layer left their plots open
      if (heroEnabled()) await installHeroUnits(scene, false, () => new Promise((r) => setTimeout(r, 0)));
      // Replaced shophouses collide on their ground-floor footprint (behind the five-foot way)
      // plus one small square per column, so the covered walkway is walkable.
      {
        const src = new Set(shopLayer.replacedSrc);
        for (let i = buildingPolys.length - 1; i >= 0; i--) if (src.has(buildingPolys[i].p)) buildingPolys.splice(i, 1);
        polyGridDirty = true;
        for (const ring of shopLayer.colliders) registerBuildingPoly(ring, 'shophouse');
        // what the open hero shop fronts stand on the five-foot way (shopfrontHero.ts; nothing when the switch is off)
        heroShopfrontColliders((ring) => { registerBuildingPoly(ring, 'heroShopfront'); return buildingPolys[buildingPolys.length - 1]; });
      }
      // Every other low-rise block in the play area (markets, clan halls, institutional blocks,
      // podiums) is rebuilt procedurally as well: up close their photogrammetry is a melted shell.
      // Only towers / slabs over 45 m and the two hero temples keep their Google tiles.
      const plainSrc = new Set<[number, number][]>();
      {
        const shopSrc = new Set(shopLayer.replacedSrc);
        const keepRings = Object.entries(data.heroes)
          .filter(([n, hh]) => !n.includes('Maxwell') && hh.p !== buddhaRing)
          .map(([, hh]) => hh.p);
        const list = data.buildings.filter((b) => {
          if (shopSrc.has(b.p) || b.p.length < 3) return false;
          // towers keep their tiles; mid-rise blocks up to 40 m are rebuilt too (their scanned upper
          // floors float as smeared shells over a podium; up to 45 m), as are temples (Sri Layan Sithi Vinayagar's 38 m gopuram tag)
          if ((b.h || 12) > 45 && !(b.n && /temple|vinayagar/i.test(b.n))) return false;
          if (Math.hypot(b.c[0], b.c[1]) > PLAIN_RADIUS) return false;
          const m = worldToMaxwellLocalXZ(b.c[0], b.c[1]);
          if (Math.abs(m.lx) < 23 && Math.abs(m.lz) < 43) return false;
          if (Math.hypot(b.c[0] + 31.7, b.c[1] + 2.2) < 3) return false;
          if (isOpenSite(b.c)) return false;
          if (isLandmarkSite(b.c[0], b.c[1])) return false;
          if (isKeongSaikWedge(b.c[0], b.c[1])) return false;
          if (pagoda2026SkipBuilding(b.c[0], b.c[1])) return false; // pagoda2026.ts builds a single-storey shop there
          if (buddhaRing && pointInPoly(buddhaRing, b.c[0], b.c[1])) return false;
          if (keepRings.some((r) => pointInPoly(r, b.c[0], b.c[1]))) return false;
          if (b.n && /mariamman temple|jamae|chulia/i.test(b.n)) return false;
          return true;
        });
        for (const b of list) plainSrc.add(b.p);
        // Sri Mariamman and Jamae: low whitewashed compounds, melted in the scan at street level
        const heroList = Object.entries(data.heroes)
          .filter(([n, hh]) => !n.includes('Maxwell') && hh.p !== buddhaRing && Math.hypot(hh.c[0], hh.c[1]) <= PLAIN_RADIUS && !isLandmarkSite(hh.c[0], hh.c[1]))
          .map(([, hh]) => ({ p: hh.p, h: 9, tint: '#f3efe6' }));
        const rings = buildPlainBuildings(scene, [...list, ...heroList]);
        for (const r of rings) replaced.push(r);
        // Chinatown Complex: its front on Kreta Ayer Square (patchwork squares, wavy canopy, name board)
        const ctc = list.find((b) => b.n === 'Chinatown Complex');
        if (ctc) buildChinatownComplexFront(scene, ctc.p, 16.5, (r) => registerBuildingPoly(r, 'chinatownComplex'));
        // the Tong Ah Building (36 Keong Saik Rd): collides on its room behind the arcade and its columns
        const ksw = data.buildings.find((b) => b.p.length >= 3 && isKeongSaikWedge(b.c[0], b.c[1]));
        if (ksw) {
          for (let i = buildingPolys.length - 1; i >= 0; i--) if (buildingPolys[i].p === ksw.p) buildingPolys.splice(i, 1);
          polyGridDirty = true;
          buildKeongSaikWedge(scene, ksw.p, (r) => registerBuildingPoly(r, 'keongSaikWedge'));
          replaced.push(ksw.p);
        }
      }
      // Maxwell MRT exits, vent building, lawn, linkway (landmarks.ts): clip the tiles under them
      await buildStep(0.35, 'Building the landmarks');
      await loadSculptLib('mariamman');
      polySrc = 'landmarks';
      for (const r of buildLandmarks(scene, { collide: (r, src) => registerBuildingPoly(r, src ?? 'landmarks'), leafMat: realLeafMat, barkMat: realBarkMat })) replaced.push(r);
      for (const ring of replaced) {
        if (ring.length < 3) continue;
        ctxA.fillStyle = '#808080';
        ctxA.strokeStyle = '#808080';
        ctxA.lineJoin = 'round';
        ctxA.lineWidth = 3.5 * 2 * pxPerMeter; // wider than the 3 m white pad so no photogrammetry band survives
        ctxA.beginPath();
        ctxA.moveTo(toPxX(ring[0][0]), toPxY(ring[0][1]));
        for (let i = 1; i < ring.length; i++) ctxA.lineTo(toPxX(ring[i][0]), toPxY(ring[i][1]));
        ctxA.closePath();
        ctxA.fill();
        ctxA.stroke();
      }
      // Clip the Buddha Tooth photogrammetry under the procedural temple
      if (buddhaRing) {
        ctxA.fillStyle = '#808080';
        ctxA.strokeStyle = '#808080';
        ctxA.lineJoin = 'round';
        ctxA.lineWidth = 2.5 * 2 * pxPerMeter;
        ctxA.beginPath();
        ctxA.moveTo(toPxX(buddhaRing[0][0]), toPxY(buddhaRing[0][1]));
        for (let i = 1; i < buddhaRing.length; i++) ctxA.lineTo(toPxX(buddhaRing[i][0]), toPxY(buddhaRing[i][1]));
        ctxA.closePath();
        ctxA.fill();
        ctxA.stroke();
      }
      // Taller real buildings stay as Google tiles: re-assert them as kept (white) so a
      // neighbouring shophouse's clip pad never bites into their walls. Near the play area their
      // kept pad is tightened from 3 m to 1.5 m, so the draped ground and tree photogrammetry
      // around their bases doesn't show as dark shards on the pavement.
      const tallKept = data.buildings.filter((b) => {
        if ((b.h || 12) <= (b.s === 'shophouse' ? 17 : 16) || b.p.length < 3) return false;
        const mTest = worldToMaxwellLocalXZ(b.c[0], b.c[1]);
        if (Math.abs(mTest.lx) < 23 && Math.abs(mTest.lz) < 43) return false;
        if (Math.hypot(b.c[0] + 31.7, b.c[1] + 2.2) < 3) return false;
        if (isOpenSite(b.c)) return false;
        if (isLandmarkSite(b.c[0], b.c[1])) return false;
        if (buddhaRing && pointInPoly(buddhaRing, b.c[0], b.c[1])) return false;
        if (plainSrc.has(b.p)) return false;
        return true;
      });
      // The photogrammetry walls sit up to ~4 m off the OSM outlines and lean, so a tight pad
      // slices facades into floating ribbons. Keep a generous pad, then hand the cores of any
      // neighbouring procedural shophouses back to the clip, then re-assert the tall cores.
      for (const b of tallKept) paintPoly(ctxA, b.p, 4.5);
      // The outer band of that pad (beyond 3 m) only keeps tiles above 16 m (G = light grey): the
      // upper facades that lean out stay whole, the street trees and awnings at their feet go.
      const { ctx: ctxT } = makeMaskCanvas();
      for (const b of tallKept) {
        if (b.p.length < 3) continue;
        ctxT.fillStyle = '#aaaaaa';
        ctxT.strokeStyle = '#aaaaaa';
        ctxT.lineJoin = 'round';
        ctxT.lineWidth = 4.5 * 2 * pxPerMeter;
        ctxT.beginPath();
        ctxT.moveTo(toPxX(b.p[0][0]), toPxY(b.p[0][1]));
        for (let i = 1; i < b.p.length; i++) ctxT.lineTo(toPxX(b.p[i][0]), toPxY(b.p[i][1]));
        ctxT.closePath();
        ctxT.fill();
        ctxT.stroke();
      }
      // Towers in the play area stand on a clean procedural podium (plainBuildings, top 7.8 m +
      // parapet): their tiles inside the 3 m core are cut below 8 m (G = dark grey), which removes
      // the melted void decks, arcades and street clutter at their feet.
      // (out to 80 m past the play disc: the Cecil St / Robinson Rd towers face the edge streets)
      const podiums = tallKept.filter((b) => Math.hypot(b.c[0], b.c[1]) <= PLAIN_RADIUS + 80);
      for (const b of tallKept) erasePoly(ctxT, b.p, 3.0);
      // Big complexes (Chinatown Complex, People's Park, Hong Lim) get a 4-storey shop / corridor
      // podium: their scan is rough well above street level. Tiles there are cut below 16 m.
      const ringArea2 = (r: [number, number][]) => {
        let a = 0;
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
        return Math.abs(a / 2);
      };
      const bigPodium = (b: { p: [number, number][]; n?: string }) => ringArea2(b.p) > 2500 || /complex/i.test(b.n || '');
      for (const b of podiums) {
        const grey = bigPodium(b) ? '#aaaaaa' : '#555555';
        ctxT.fillStyle = grey;
        ctxT.strokeStyle = grey;
        ctxT.lineJoin = 'round';
        ctxT.lineWidth = 3.0 * 2 * pxPerMeter;
        ctxT.beginPath();
        ctxT.moveTo(toPxX(b.p[0][0]), toPxY(b.p[0][1]));
        for (let i = 1; i < b.p.length; i++) ctxT.lineTo(toPxX(b.p[i][0]), toPxY(b.p[i][1]));
        ctxT.closePath();
        ctxT.fill();
        ctxT.stroke();
      }
      // Tokio Marine Centre stands on raking columns over an open plaza: its base is built in
      // civicLandmarks.ts, so it gets no podium block (its tiles are still cut below 8 m)
      buildPlainBuildings(scene, podiums.filter((b) => b.n !== 'Tokio Marine Centre').map((b) => ({ p: b.p, h: bigPodium(b) ? 16.6 : 7.8, podium: true, n: b.n, s: b.s, c: b.c })));
      // No-tiles skyline (skyline.ts): massing for the towers kept as tiles, on top of their podium,
      // and for everything past the procedural town's edge. Shown only when the tiles are off.
      {
        const podiumH = new Map(podiums.filter((b) => b.n !== 'Tokio Marine Centre').map((b) => [b, bigPodium(b) ? 16.6 : 7.8] as const));
        const shopSrc = new Set(shopLayer.replacedSrc);
        const heroRings = Object.values(data.heroes).map((hh) => hh.p);
        const sky: SkylineInput[] = [];
        const ct = await cbdTowers;
        const osmH: [number, number, number][] = ct?.heights ?? [];
        for (const b of data.buildings) {
          if (b.p.length < 3 || plainSrc.has(b.p) || shopSrc.has(b.p)) continue;
          // Blk 333 Kreta Ayer Rd (19 storeys, 1981; HDB Property Information, data to 2025-12-31) still
          // stands: the scan shows it under works (crane, hoarding) and is clipped there, so the block
          // is built here whether or not the tiles are on
          if (isOpenSite(b.c)) {
            if (SKY_INFO.get(b)?.kind === 'hdb') sky.push({ p: b.p, h: b.h, base: 0, kind: 'hdb', label: SKY_INFO.get(b)!.label, always: true });
            continue;
          }
          const far = Math.hypot(b.c[0], b.c[1]) > PLAIN_RADIUS;
          if (!far && !tallKept.includes(b)) continue;
          const m = worldToMaxwellLocalXZ(b.c[0], b.c[1]);
          if (Math.abs(m.lx) < 23 && Math.abs(m.lz) < 43) continue;
          if (isLandmarkSite(b.c[0], b.c[1])) continue;
          if (heroRings.some((r) => pointInPoly(r, b.c[0], b.c[1]))) continue;
          // OSM's height where it has one for a far block (cbd_towers.json heights: the town extract carries
          // placeholder heights on some CBD blocks, e.g. Robinson Square 155 m against OSM's 23 m)
          if (far && osmH.length) {
            let hh = 0;
            for (const [px, pz, ph] of osmH) if (ph > hh && pointInPoly(b.p, px, pz)) hh = ph;
            if (hh > 0) b.h = hh;
          }
          const info = SKY_INFO.get(b);
          const kind: SkyKind = info?.kind === 'pinnacle' ? 'pinnacle' : info?.kind === 'hdb' ? 'hdb' : b.s === 'cbd' ? 'office' : b.h > 30 ? 'block' : 'low';
          sky.push({ p: b.p, h: b.h, base: podiumH.get(b) ?? 0, kind, label: info?.label });
        }
        if (ct) for (const t of ct.towers) sky.push({ p: t.p, h: t.h, base: t.base, kind: t.kind });
        buildSkyline(scene, sky);
      }
      // Mondrian Duxton: the rain tree at its foot on Duxton Hill (Street View heading 190) and the
      // old shophouse fronts reach 10-25 m into the outline's pad, and were left as torn shards
      // hanging over the rebuilt street. Outside a 1.75 m skin round its walls (1.5 mask texels)
      // the pad is cut below 40 m (G white); the walls and the tower above stay as scanned.
      const fillPad = (ctx: CanvasRenderingContext2D, ring: [number, number][], w: number, col: string) => {
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        ctx.lineJoin = 'round';
        ctx.lineWidth = w * 2 * pxPerMeter;
        ctx.beginPath();
        ctx.moveTo(toPxX(ring[0][0]), toPxY(ring[0][1]));
        for (let i = 1; i < ring.length; i++) ctx.lineTo(toPxX(ring[i][0]), toPxY(ring[i][1]));
        ctx.closePath();
        ctx.fill();
        if (w > 0) ctx.stroke();
      };
      const mondrian = tallKept.find((b) => b.n === 'Mondrian Singapore Duxton');
      if (mondrian) {
        fillPad(ctxT, mondrian.p, 5.0, '#ffffff');
        fillPad(ctxT, mondrian.p, 1.75, '#555555');
      }
      for (const ring of replaced) {
        if (ring.length < 3) continue;
        ctxA.fillStyle = '#808080';
        ctxA.beginPath();
        ctxA.moveTo(toPxX(ring[0][0]), toPxY(ring[0][1]));
        for (let i = 1; i < ring.length; i++) ctxA.lineTo(toPxX(ring[i][0]), toPxY(ring[i][1]));
        ctxA.closePath();
        ctxA.fill();
      }
      for (const b of tallKept) paintPoly(ctxA, b.p, 0.5);
      // Kreta Ayer HDB slab (Banda St): its photogrammetry walls and void deck stand up to ~4 m
      // outside the zig-zag OSM outline, so the tight pad sliced the lower storeys off. Keep a
      // wider pad, and drop everything below 0.7 m across it (B) so the draped ground between the
      // staggered blocks and the stray low fragments go, while the walls stay.
      for (const b of tallKept) {
        if (Math.hypot(b.c[0] - 121.5, b.c[1] - 23) > 3) continue;
        paintPoly(ctxA, b.p, 4.5);
        paintPoly(ctxB, b.p, 5.0);
      }
      for (const [heroName, heroObj] of Object.entries(data.heroes)) {
        if (heroName.includes('Maxwell') || heroObj.p === buddhaRing) continue;
        if (Math.hypot(heroObj.c[0], heroObj.c[1]) <= PLAIN_RADIUS) continue; // rebuilt procedurally
        paintPoly(ctxA, heroObj.p, 2.0);
      }
      // Pearl's Hill (Park Crescent): the street clip used to slice the embankment into torn
      // ribbons. A procedural retaining wall and lower bank replace the scan up to PEARLS_CLIP_T
      // into the hill (tiles cut below 8 m there, G dark grey); beyond it the hill stays whole.
      {
        const hill = buildPearlsHill(scene);
        registerBuildingPoly(hill.collide, 'pearlsHill');
        const fillRing = (ctx: CanvasRenderingContext2D, ring: [number, number][], col: string) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(toPxX(ring[0][0]), toPxY(ring[0][1]));
          for (let i = 1; i < ring.length; i++) ctx.lineTo(toPxX(ring[i][0]), toPxY(ring[i][1]));
          ctx.closePath();
          ctx.fill();
        };
        fillRing(ctxA, pearlsHillStrip(-1.0, 60), '#ffffff');
        fillRing(ctxT, pearlsHillStrip(-1.5, PEARLS_CLIP_T), '#555555');
        // Duxton Plain Park courts (Craig Rd) and Chinatown MRT Exit E (Upper Cross St plaza):
        // procedural replacements; their tiles are cut at every height (A grey)
        const edge = buildEdgeSites(scene, realBarkMat);
        for (const r of edge.collide) registerBuildingPoly(r, 'edgeSites');
        for (const r of edge.clip) fillRing(ctxA, r, '#808080');
      }

      await buildStep(0.45, 'Fitting the city to the map');
      const imgR = ctxR.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const imgN = ctxN.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const imgG = ctxG.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const imgT = ctxT.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const imgB = ctxB.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const imgA = ctxA.getImageData(0, 0, MASK_RES, MASK_RES).data;
      for (let p = 0; p < MASK_RES * MASK_RES; p++) {
        const i4 = p * 4;
        maskData[i4] = Math.max(imgR[i4], imgN[i4] >> 1);
        maskData[i4 + 1] = Math.max(imgG[i4], imgT[i4]);
        maskData[i4 + 2] = imgB[i4];
        maskData[i4 + 3] = imgA[i4];
      }
      maskTexture.needsUpdate = true;

      await buildStep(0.5, 'Laying the streets');
      const furnData = await ltaFurnitureData;
      // --- STEP B: ALL 411 REAL CURVING CHINATOWN STREETS: SUNKEN ASPHALT, RAISED PAVED FOOTPATHS, GRANITE KERBS ---
      // (streetscape.ts) carriageway mask -> footpath plane holes, kerbs, drain covers, road paint,
      // signalised & zebra crossings with tactile paving, manholes.
      const lta = kerbs ? await ltaRoad : null;
      // Kerb islands the fitted carriageways pave over, each the closed LTA kerb line round the
      // given point, checked against Street View (headings from the nearest road):
      const KERB_ISLANDS: { at: [number, number]; bed?: IslandBed; maxBed?: number }[] = [
        // the median between South Bridge Rd's two carriageways from its nose by the bus stop
        // (spawn, headings 223 and 313: a kerbed bed of clipped ixora with a railing and lamp posts
        // in it) to the Maxwell Rd beds
        { at: [10.9, -10.0], bed: 'median' },
        // Telok Ayer St's south end, the island splitting the slip road (Keep Left / Pass Either
        // Side signs): a long kerbed lawn with two young street trees and a drain cover (headings
        // 119, 297)
        { at: [-286.2, -329.2], bed: 'lawn' },
        // Maxwell Rd / Peck Seah St corner: a planted channelising island round a rain tree and a
        // lamp column (headings 24, 304)
        { at: [-71.7, -221.0], bed: 'shrubs' },
        // paved refuges: Keong Saik Rd / Kreta Ayer Rd (yellow-black object marker and Keep Left
        // post, heading 25), Telok Ayer St / McCallum St (Keep Left post between bollards, heading 23)
        // and the Pass Either Side sign island at South Bridge Rd / Chin Chew St
        { at: [288.4, 38.1] },
        { at: [-289.5, -141.7] },
        { at: [-213.5, 338.4] },
        // narrow black-and-white kerb dividers with yellow-black posts at their ends: Smith St
        // between the Food Street and the traffic lane (heading 280), Craig Rd (headings 326),
        // Kadayanallur St (heading 51) and Spring St (heading 311)
        { at: [151.8, 211.4] },
        { at: [271.4, -312.3] },
        { at: [252.2, -341.6] },
        { at: [-62.2, -104.4] },
        { at: [57.7, -13.0] },
        // (the 80 m loop down Maxwell Rd at (-52, -175) is not there: Street View shows one open
        // carriageway, heading 336)
      ];
      const kerbIslands: KerbIsland[] = [];
      for (const k of kerbs ?? []) {
        if (k.length < 4 || Math.hypot(k[0][0] - k[k.length - 1][0], k[0][1] - k[k.length - 1][1]) > 0.5) continue;
        const spec = KERB_ISLANDS.find(({ at }) => inRing(k, at[0], at[1]));
        if (spec) kerbIslands.push(kerbIsland(k, spec.bed, spec.maxBed));
      }
      const beforeStreet = new Set(scene.children);
      const street = buildStreetscape(
        scene,
        data.roads,
        streetGround,
        (x, z) => insideBuilding(x, z, 0),
        data.busStops.map(([bx, bz]) => [bx, bz] as [number, number]),
        lta,
        furnData ? { signalNear: (x, z) => furnData.signals.some(([sx, sz]) => (sx - x) ** 2 + (sz - z) ** 2 < 15 * 15) } : undefined,
        kerbIslands
      );
      streetOnCarriageway = street.onCarriageway;
      // Hero ground (opt-in, ?heroGround=1): photographic street floor on the stretches in
      // public/data/hero_ground/stretches.json; the floor built above is hidden inside them
      if (heroGroundEnabled()) {
        const added = scene.children.filter((c) => !beforeStreet.has(c));
        const tier = (/[?&]gfx=(low|medium|high)/.exec(location.search)?.[1] ?? 'medium') as 'low' | 'medium' | 'high';
        void import('./ground/hero/game').then((m) => m.startHeroGround(scene, added, streetGround.mesh, tier)).catch((e) => console.warn('[hero] ground failed', e));
      }
      // Maxwell Food Centre forecourt: one clean field of flamed granite slabs from the steps to the kerb
      {
        const f = maxwellLocalToWorldXZ(0, 52);
        streetGround.setPlaza(0, f.x, f.z, 23.5, 8.2, MAXWELL_ROT_Y);
      }
      await buildStep(0.62, 'Parking the cars');
      street.buildParked();
      await buildStep(0.75, 'Lighting the streets');
      const spineStats = buildCumLengths(sbMainSpine);


      // --- STEP D: AUTHENTIC SINGAPORE STREETLAMPS (BOTH LTA GALVANIZED LED & CHINATOWN HANGING CARRIAGE LANTERN!) ---
      const galvSteelMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.76, roughness: 0.3 });
      // Street View: the heritage lamps along South Bridge Rd are painted mid-grey, not black
      const bronzeLampMat = new THREE.MeshStandardMaterial({ color: '#6c7075', metalness: 0.45, roughness: 0.42 });

      const hazardCanvas = document.createElement('canvas');
      hazardCanvas.width = 64;
      hazardCanvas.height = 64;
      const hctx = hazardCanvas.getContext('2d')!;
      hctx.fillStyle = '#eab308';
      hctx.fillRect(0, 0, 64, 64);
      hctx.strokeStyle = '#18181b';
      hctx.lineWidth = 10;
      for (let i = -64; i < 128; i += 22) {
        hctx.beginPath();
        hctx.moveTo(i, 0);
        hctx.lineTo(i + 64, 64);
        hctx.stroke();
      }
      const hazardMat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(hazardCanvas), roughness: 0.5 });
      const ledEmitterMat = new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#fef3c7',
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });

      // Helper 1: Authentic Singapore LTA Tapered Galvanized-Steel Cobra-Head LED Streetlamp (01_maxwell_front.jpg left!)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const spawnLtaCobraLamp = (x: number, z: number, roadFaceYaw: number) => {
        const lg = new THREE.Group();
        lg.name = 'streetLamp';
        lg.position.set(x, 0.12, z);
        lg.rotation.y = roadFaceYaw;

        // Octagonal tapered galvanized pole
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.125, 7.6, 8), galvSteelMat);
        pole.position.y = 3.8;
        pole.castShadow = true;
        lg.add(pole);

        // Electrical service box & yellow-black LTA reflective sleeve near base (01_maxwell_front.jpg!)
        const ctrlBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.24), galvSteelMat);
        ctrlBox.position.set(-0.12, 0.92, 0);
        lg.add(ctrlBox);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.122, 0.68, 8), hazardMat);
        band.position.y = 1.55;
        lg.add(band);

        // Swept outreach arm tilting 16° out over the carriageway
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.05, 8), galvSteelMat);
        arm.rotation.z = -1.28;
        arm.position.set(0.92, 7.82, 0);
        arm.castShadow = true;
        lg.add(arm);

        // Streamlined flat die-cast grey LTA LED luminaire head
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.3), galvSteelMat);
        head.rotation.z = 0.08;
        head.position.set(2.05, 8.1, 0);
        head.castShadow = true;
        lg.add(head);

        const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.22), ledEmitterMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(2.08, 8.03, 0);
        lg.add(lens);

        scene.add(lg);
      };

      // Helper 2: Authentic Chinatown Conservation S-Scroll Hanging Carriage Lantern (02_south_bridge_ne.jpg top-right!)
      const spawnChinatownCarriageLamp = (x: number, z: number, roadFaceYaw: number) => {
        const lg = new THREE.Group();
        lg.name = 'streetLamp';
        lg.position.set(x, 0.12, z);
        lg.rotation.y = roadFaceYaw;

        // Stepped conservation bronze base + slender fluted shaft
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.75, 10), bronzeLampMat);
        base.position.y = 0.375;
        lg.add(base);

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.095, 6.2, 10), bronzeLampMat);
        shaft.position.y = 3.45;
        shaft.castShadow = true;
        lg.add(shaft);

        // Graceful arching top arm extending +1.35m out over the kerb (lantern hangs BELOW arm tip, NEVER on top of pole!)
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.032, 8, 18, Math.PI), bronzeLampMat);
        arch.position.set(0.68, 6.5, 0);
        lg.add(arch);

        // Decorative wrought-iron spiral scroll brace under the bracket
        const scrollBrace = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 6, 14), bronzeLampMat);
        scrollBrace.position.set(0.34, 6.18, 0);
        lg.add(scrollBrace);

        // Hanging chain + 6-sided black-framed glass carriage lantern suspended BELOW (1.36, 6.5)
        const dropRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 6), bronzeLampMat);
        dropRod.position.set(1.36, 6.38, 0);
        lg.add(dropRod);

        const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.2, 6), bronzeLampMat);
        canopy.position.set(1.36, 6.18, 0);
        lg.add(canopy);

        const glassCore = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.11, 0.34, 6), ledEmitterMat);
        glassCore.position.set(1.36, 5.93, 0);
        lg.add(glassCore);

        const bottomFinial = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 6), bronzeLampMat);
        bottomFinial.rotation.x = Math.PI;
        bottomFinial.position.set(1.36, 5.7, 0);
        lg.add(bottomFinial);

        scene.add(lg);
      };

      // (the guessed lantern posts every 28 m along South Bridge Rd gave way to the surveyed LTA lamp
      // posts, built with the same lantern model by ltaFurniture.ts)
      void spawnChinatownCarriageLamp;
      void spineStats;

      await buildStep(0.82, 'Planting the trees');
      // --- STEP E: ANGSANA TREES, GREEN CAST-IRON RAILINGS, NEA BINS, RED FIRE HYDRANTS & LTA BUS STOPS! ---
      const spawnPhotorealisticAngsanaTree = (tx: number, tz: number, scale = 1.0, seed = 0) => {
        if (surveyCovers(tx, tz)) return; // the NParks survey plants the real trees here
        const tg = new THREE.Group();
        tg.name = 'angsanaTree';
        tg.position.set(tx, 0.12, tz);
        tg.rotation.y = seed * 2.1;
        tg.scale.setScalar(scale);

        // Square cast-iron tree grate in a granite surround, flush with the footpath
        street.treeGrate(tx, tz, 1.5 * Math.min(1.3, scale));

        const mainTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 3.2, 10), realBarkMat);
        mainTrunk.position.y = 1.6;
        mainTrunk.rotation.z = 0.04;
        mainTrunk.castShadow = true;
        tg.add(mainTrunk);

        const forks: [number, number, number, number][] = [
          [-0.95, 4.2, 0.65, 4.7],
          [0.95, 4.4, -0.65, 4.9],
          [0.55, 4.1, 0.95, 4.5],
          [-0.65, 4.3, -0.85, 4.5],
          [0.0, 5.3, 0.0, 5.1],
        ];
        forks.forEach(([fx, fy, fz, boughSize], fi) => {
          if (fi < 4) {
            const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 2.3, 8), realBarkMat);
            limb.position.set(fx * 0.55, 3.5, fz * 0.55);
            limb.rotation.z = -fx * 0.36;
            limb.rotation.x = fz * 0.36;
            limb.castShadow = true;
            tg.add(limb);
          }
          for (let c = 0; c < 4; c++) {
            const card = new THREE.Mesh(new THREE.PlaneGeometry(boughSize, boughSize), realLeafMat);
            card.position.set(fx, fy + (c % 2) * 0.42, fz);
            card.rotation.y = (c * Math.PI) / 4 + fi * 0.7;
            card.rotation.x = c === 3 ? 1.15 : c % 2 === 0 ? 0.32 : -0.32;
            card.castShadow = true;
            tg.add(card);
          }
        });
        scene.add(tg);
      };

      // Signature giant Angsana tree right beside Maxwell Food Centre (01_maxwell_front.jpg center!)
      spawnPhotorealisticAngsanaTree(-22.0, -18.5, 1.75, 7);
      const treePlacements: [number, number, number][] = [
        // (-4.5, 34) sat on the Buddha Tooth steps and (-132, 236) inside Masjid Jamae: removed
        [-32.5, 74.0, 1.08],
        [-74.0, 142.0, 1.1],
        [-38.0, 26.0, 1.02],
        [-92.0, 122.0, 1.1],
      ];
      treePlacements.forEach(([tx, tz, sc], i) => spawnPhotorealisticAngsanaTree(tx, tz, sc, i + 1));

      // Continuous rain-tree planting and kerbed median planters along the main roads (greenery.ts)
      {
        const green = buildRoadGreenery(scene, {
          roads: data.roads,
          onCarriageway: street.onCarriageway,
          insideBuilding,
          leafMat: realLeafMat,
          barkMat: realBarkMat,
          avoid: [[-22.0, -18.5], ...treePlacements.map(([tx, tz]) => [tx, tz] as [number, number])],
          busStops: data.busStops.map(([bx, bz]) => [bx, bz] as [number, number]),
          radius: PLAIN_RADIUS + 60,
          islands: kerbIslands.filter((k) => k.bed),
        });
        // NParks Trees.SG inventory: every surveyed street and park tree where the tiles are cleared
        const survey = await loadSurveyTrees();
        // street trees: the Blender-built set (?herotrees=1), the procedural heroes (?herotrees=proc) or the batches
        const treeMode = heroTreesMode();
        if (treeMode === 'baked') await loadBakedIndex();
        if (survey) {
          const t0 = performance.now();
          const maxwellSite = (x: number, z: number) => {
            const { lx, lz } = worldToMaxwellLocalXZ(x, z);
            return Math.abs(lx) < 23.5 && Math.abs(lz) < 45;
          };
          const inRing = (r: [number, number][], x: number, z: number) => {
            let c = false;
            for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
              const [xi, zi] = r[i], [xj, zj] = r[j];
              if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
            }
            return c;
          };
          // Shophouse outlines: the ground-floor collision stops at the back of the five-foot way,
          // so a trunk could stand under the arcade with its crown through the upper floors
          const shopGrid = new Map<number, [number, number][][]>();
          for (const b of data.buildings) {
            if (b.s !== 'shophouse' || b.p.length < 3) continue;
            let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (const [x, z] of b.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
            for (let cx = Math.floor(x0 / 16); cx <= Math.floor(x1 / 16); cx++)
              for (let cz = Math.floor(z0 / 16); cz <= Math.floor(z1 / 16); cz++) {
                const k = (cx + 4096) * 8192 + cz + 4096;
                let a = shopGrid.get(k);
                if (!a) shopGrid.set(k, (a = []));
                a.push(b.p);
              }
          }
          const inShophouse = (x: number, z: number) => (shopGrid.get((Math.floor(x / 16) + 4096) * 8192 + Math.floor(z / 16) + 4096) ?? []).some((r) => inRing(r, x, z));
          // trees in the street's own planters that the NParks inventory does not list (pagoda2026.ts)
          if (!survey.items.some((it) => it[10] === 'pagoda2026-0')) survey.items.push(...pagoda2026Trees());
          const st = buildSurveyTrees(scene, survey, {
            parks: data.parks,
            planters: green.rings,
            onCarriageway: street.onCarriageway,
            insideBuilding,
            siteBlocked: (x, z) => maxwellSite(x, z) || inShophouse(x, z) || inPavilion(x, z, 1) || LANDMARK_FOOTPRINTS.some((r) => inRing(r as [number, number][], x, z)) || (!!buddhaRing && inRing(buddhaRing, x, z)),
            treeGrate: street.treeGrate,
            barkMat: realBarkMat,
            tilesCleared: (x, z) => {
              const px = Math.floor(toPxX(x)), py = Math.floor(toPxY(z));
              if (px < 0 || py < 0 || px >= MASK_RES || py >= MASK_RES) return false;
              return maskData[(py * MASK_RES + px) * 4 + 3] < 200;
            },
            // opt-in hero trees (src/game/trees/hero): those species are drawn by the hero system
            hero: treeMode === 'baked' ? bakedSpeciesFor : treeMode === 'proc' ? heroSpeciesFor : undefined,
            heroPalms: treeMode === 'baked',
          });
          if (st.heroSpots.length && treeMode === 'baked') {
            registerBakedSpots(st.heroSpots, { y: (x, z) => (street.onCarriageway(x, z) ? 0 : 0.135), road: street.onCarriageway });
          } else if (st.heroSpots.length) {
            // fallen leaves lie on the footpath (PAVE_Y, 0.135 m) or the road; the gutter is where the kerb stops them
            registerHeroGround({ y: (x, z) => (street.onCarriageway(x, z) ? 0 : 0.135), road: street.onCarriageway });
            registerHeroSpots(st.heroSpots);
          }
          treeTrunkBlocked = st.blocked;
          treeTrunkCarBlocked = st.carBlocked;
          (window as any).__surveyTrees = st;
          console.info(`[trees] NParks survey (${(performance.now() - t0).toFixed(0)} ms): ${st.placed} placed (${st.nudged} nudged), skipped ${JSON.stringify(st.skipped)}, grates ${st.grates}, ${JSON.stringify(st.byArchetype)}`);
        }
        for (const ring of green.rings) registerBuildingPoly(ring, 'greeneryBed');
        for (const ring of buildPagodaStalls(scene, data.roads, insideBuilding)) registerBuildingPoly(ring, 'pagodaStalls');
        buildPagoda2026(scene, { low: lowTierNow() }); // Pagoda St's 2026 dressing: terrace, cup, netting, medallions
        // cables, cameras, aircon, aerials and drain grates along every heritage mall (chinatownKitDetail.ts)
        dressStreetDetail(scene, data.roads as never, insideBuilding, pagoda2026Covers, { low: lowTierNow() });
        for (const [tx, tz] of green.trunks) colliders.push({ minX: tx - 0.35, maxX: tx + 0.35, minZ: tz - 0.35, maxZ: tz + 0.35, src: 'greeneryTrunk' });
      }

      // Dark-Green Cast-Iron Singapore Pedestrian Railings + Green NEA Litter Bins + Red Fire Hydrants (02_south_bridge_ne.jpg!)
      const darkGreenIron = new THREE.MeshStandardMaterial({ color: '#143824', metalness: 0.5, roughness: 0.45 });
      const neaGreenMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.55 });
      const hydrantRedMat = new THREE.MeshStandardMaterial({ color: '#dc2626', metalness: 0.35, roughness: 0.4 });

      // (The dark cast-iron kerb railings on South Bridge Rd's west side, spine d 240–355, were
      // removed: Street View along that stretch shows an open kerb with bollards and cycle racks.)
      void darkGreenIron;

      // Red Fire Hydrant & Green NEA Bins outside Maxwell MRT Exit 2 & Buddha Tooth (exact match to 02_south_bridge_ne.jpg!)
      // (hand-placed glossy hydrants removed: streetFurniture.ts places SCDF hydrants on the footpath)
      void hydrantRedMat;

      for (const [bx, bz] of [[-17.8, 16.5], [-6.8, 28.0], [-102.0, 184.0]]) {
        const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.92, 12), neaGreenMat);
        bin.position.set(bx, 0.58, bz);
        bin.castShadow = true;
        scene.add(bin);
      }

      // Ground-Level Singapore Bilingual Street Name Signs + Circular Red Commonwealth No-Entry Signs!
      const noEntryCanvas = document.createElement('canvas');
      noEntryCanvas.width = 128;
      noEntryCanvas.height = 128;
      const nectx = noEntryCanvas.getContext('2d')!;
      nectx.fillStyle = '#ffffff';
      nectx.beginPath();
      nectx.arc(64, 64, 60, 0, Math.PI * 2);
      nectx.fill();
      nectx.fillStyle = '#dc2626';
      nectx.beginPath();
      nectx.arc(64, 64, 54, 0, Math.PI * 2);
      nectx.fill();
      nectx.fillStyle = '#ffffff';
      nectx.fillRect(24, 54, 80, 20);
      const noEntryMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(noEntryCanvas), side: THREE.DoubleSide });

      const cornerSigns: [number, number, string, string][] = [
        [-16.5, 46.5, 'Sago Street', '硕莪街'],
        [-50.5, 99.0, 'Smith Street', '史密斯街'],
        [-78.5, 147.0, 'Temple Street', '登婆街'],
        [-105.0, 195.0, 'Pagoda Street', '宝塔街'],
        [-136.5, 249.0, 'Mosque Street', '摩士街'],
        [-3.5, -15.5, 'Maxwell Road', '麦士威路'],
      ];
      // (hand-placed corner signs replaced by the surveyed LTA street name and no-entry signs)
      void cornerSigns;
      void noEntryMat;

      // Real OSM LTA bus stops (shelter, pole sign, BUS box, colliders)
      await buildStep(0.95, 'Putting up the bus stops');
      for (const [bx, bz, bName] of data.busStops) builtBusStops.push(buildLtaBusStop(scene, colliders, data.roads, bx, bz, bName));
      tagBoxes('busShelter');

      // Surveyed LTA kerbside furniture: lamp posts, signals, signs, bollards, controller boxes,
      // mirrors, railings, guardrails, covered linkways (ltaFurniture.ts)
      await buildStep(0.97, 'Putting up the signs and signals');
      const zhNames = await streetNamesZh;
      if (furnData) {
        const t0 = performance.now();
        const furn = buildLtaFurniture({
          scene,
          data: furnData,
          zh: zhNames,
          roads: data.roads,
          outlines: [...data.buildings.map((b) => b.p), ...Object.values(data.heroes).map((hh) => hh.p), ...(LANDMARK_FOOTPRINTS as [number, number][][])],
          onCarriageway: street.onCarriageway,
          insideSolid: insideBuilding,
          addSolid: (r, src) => registerBuildingPoly(r, src ?? 'lta'),
          colliders,
          linkwaysBuilt: [
            [[-32.7, 21.2], [-12.4, -8.8]],
            [[-29.0, -21.2], [-26.8, -27.0], [-24.6, -32.6]],
          ],
          radius: PLAIN_RADIUS,
          existingRailings: ['islandRailings', 'planterRails'],
          // (the spawn median keeps its kerbside placement: its posts and lamps were checked there)
          islands: kerbIslands.filter((k) => k.bed !== 'median'),
          // the surveyed bollards along Maxwell Exit 2's covered walk stand inside its outline, on
          // the station's granite plinth (top 0.35 m, civicLandmarks.ts), not sunk into it
          bollardY: (x, z) => ([EXIT1, EXIT2, EXIT3] as [number, number][][]).some((r) => pointInPoly(r, x, z)) ? 0.35 : null,
        });
        (window as unknown as { __ltaFurn: unknown }).__ltaFurn = { ...furn, ms: Math.round(performance.now() - t0) };
        // humid-air glow round each lamp head at night (lampHaze.ts)
        buildLampHaze(scene, lampLights);
      }
      // Overhead street decorations by season: LED curtains, garlands, medallions, lanterns (streetLanterns.ts)
      {
        const sl = buildStreetLanterns({
          scene,
          roads: data.roads as { p: [number, number][]; n?: string }[],
          insideSolid: (x, z) => insideBuilding(x, z, 0),
          shopLights: ffwLights,
          colliders,
        });
        (window as unknown as { __streetLanterns: unknown }).__streetLanterns = { lanterns: sl.lanterns, wires: sl.wires, season: sl.season, fair: sl.fair, zodiac: sl.zodiac };
      }
      // Street-level signage: blade signs, round signs, A-frames, wall name plates and NHB plaques (streetSigns.ts)
      {
        const ss = buildStreetSigns({
          scene,
          roads: data.roads as { p: [number, number][]; n?: string }[],
          insideSolid: (x, z) => insideBuilding(x, z, 0),
          zh: await streetNamesZh,
        });
        (window as unknown as { __streetSigns: unknown }).__streetSigns = ss;
      }
      // South Bridge Rd traffic lanes and walks onto the fitted carriageway, clear of everything now
      // standing (see refitSpinePaths)
      if (kerbs) refitSpinePaths(street.onCarriageway, isPointBlocked, kerbIslands);
      // Collision audit (props/barrierAudit.ts): outlines with nothing drawn on them stop blocking the
      // player now that every placement pass has used them. Landmark sites collide on their rebuilt
      // geometry; the Kreta Ayer Rd site keeps its outline, as Blk 333 is built on it (skyline.ts).
      for (const b of buildingPolys) if (b.src === 'landmarkSite') b.off = true;
    })
    .catch((err) => {
      console.error('Failed to build real Chinatown street layer:', err);
    });

  return {
    colliders,
    isPointBlocked: (x: number, z: number, pad: number) => isPointBlocked(x, z, pad),
    isCarBlocked,
    carSurfaceAt,
    addCarHole,
    inCarHole,
    colliderTagsAt,
    collidersNear,
    colliderRings,
    getWalkableFloorY,
    maskTexture,
    maskBounds,
    waterUniforms,
    swayingLanterns,
    ceilingFans,
    riverBoats,
    nightLights,
    lanternMaterial,
    skyscraperMaterials,
    get hallSteam() {
      return maxwellOut.steam ?? null;
    },
    get maxwellStallLod() {
      return maxwellOut.stallLod ?? null;
    },
    get maxwellInside() {
      return null; // the second-pass hall has no separate inside part (see the hall build above)
    },
    rebuildMaxwellInside() {
      return null;
    },
    trafficPaths,
    busStops: builtBusStops,
    strollerPaths,
    chatPairs,
    hawkerCooks,
    hawkerDiners,
    hawkerStanding,
    readyPromise,
    buildStage,
  };
}
