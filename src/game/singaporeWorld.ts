import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createHeritagePlaqueTexture,
  createStreetSignTexture,
} from './pbrTextures';
import {
  MAXWELL_CENTER_X,
  MAXWELL_CENTER_Z,
  MAXWELL_ROT_Y,
  maxwellLocalToWorldXZ,
  worldToMaxwellLocalXZ,
} from './chinatownGps';

export interface ColliderBox {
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
  steamParticles: { mesh: THREE.Mesh; origin: THREE.Vector3; phase: number; speed: number }[];
  trafficPaths: PolylineTrafficPath[];
  strollerPaths: PolylineStrollerPath[];
  chatPairs: { x: number; z: number; outfitA: number; outfitB: number }[];
  hawkerCooks: HawkerCookSpawn[];
  hawkerDiners: HawkerDinerSpawn[];
  hawkerStanding: (HawkerCookSpawn & { talk: boolean })[];
  readyPromise: Promise<void>;
}

interface ChinatownOsmData {
  heroes: Record<string, { p: [number, number][]; c: [number, number] }>;
  buildings: { p: [number, number][]; h: number; s: string; c: [number, number]; n?: string }[];
  roads: { p: [number, number][]; w: number; k: string; n?: string; ow?: number }[];
  parks: [number, number][][];
  busStops: [number, number, string][];
}

function loadTex(
  loader: THREE.TextureLoader,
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

/** Builds TWO raised granite sidewalk strips strictly OUTSIDE the road carriageway with clean world-meter UVs */
function createSidewalkFlanksGeometry(
  pts: [number, number][],
  roadWidth: number,
  flankWidth = 3.2,
  y = 0.115
): THREE.BufferGeometry | null {
  if (pts.length < 2) return null;
  const innerHalf = roadWidth * 0.5;
  const outerHalf = innerHalf + flankWidth;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let vCursor = 0;
  let cumDist = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    const nx = -dz / len;
    const nz = dx / len;
    const v0 = cumDist / 2.4;
    const v1 = (cumDist + len) / 2.4;
    cumDist += len;

    for (const side of [-1, 1]) {
      const inOff = side * innerHalf;
      const outOff = side * outerHalf;
      const aOff = side < 0 ? outOff : inOff;
      const bOff = side < 0 ? inOff : outOff;

      positions.push(
        x1 + nx * aOff, y, z1 + nz * aOff,
        x1 + nx * bOff, y, z1 + nz * bOff,
        x2 + nx * aOff, y, z2 + nz * aOff,
        x2 + nx * bOff, y, z2 + nz * bOff
      );
      for (let k = 0; k < 4; k++) normals.push(0, 1, 0);
      uvs.push(0, v0, flankWidth / 2.4, v0, 0, v1, flankWidth / 2.4, v1);
      indices.push(
        vCursor, vCursor + 1, vCursor + 2,
        vCursor + 1, vCursor + 3, vCursor + 2
      );
      vCursor += 4;
    }
  }
  if (!positions.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Builds a continuous UV-mapped 3D ribbon + vertex discs along an arbitrary curved polyline */
function createPolylineRibbonGeometry(
  pts: [number, number][],
  width: number,
  y: number,
  uvRepeatLen = 4.5,
  addJointDiscs = true
): THREE.BufferGeometry | null {
  if (pts.length < 2) return null;
  const halfW = width * 0.5;
  const uMax = Math.max(1, width / uvRepeatLen);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let vCursor = 0;
  let cumDist = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    const nx = -dz / len;
    const nz = dx / len;
    const v0 = cumDist / uvRepeatLen;
    const v1 = (cumDist + len) / uvRepeatLen;
    cumDist += len;

    positions.push(
      x1 - nx * halfW, y, z1 - nz * halfW,
      x1 + nx * halfW, y, z1 + nz * halfW,
      x2 - nx * halfW, y, z2 - nz * halfW,
      x2 + nx * halfW, y, z2 + nz * halfW
    );
    for (let k = 0; k < 4; k++) normals.push(0, 1, 0);
    uvs.push(0, v0, uMax, v0, 0, v1, uMax, v1);

    indices.push(
      vCursor, vCursor + 1, vCursor + 2,
      vCursor + 1, vCursor + 3, vCursor + 2
    );
    vCursor += 4;
  }

  if (addJointDiscs) {
    const segs = 12;
    for (let i = 0; i < pts.length; i++) {
      const [cx, cz] = pts[i];
      const centerIdx = vCursor;
      positions.push(cx, y, cz);
      normals.push(0, 1, 0);
      uvs.push(cx / uvRepeatLen, cz / uvRepeatLen);
      vCursor++;

      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const px = cx + Math.cos(a) * halfW;
        const pz = cz + Math.sin(a) * halfW;
        positions.push(px, y, pz);
        normals.push(0, 1, 0);
        uvs.push(px / uvRepeatLen, pz / uvRepeatLen);
      }
      for (let s = 0; s < segs; s++) {
        indices.push(centerIdx, centerIdx + 1 + s + 1, centerIdx + 1 + s);
      }
      vCursor += segs + 1;
    }
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Builds weathered Singapore LTA concrete kerb strips along both sides of a road polyline */
function createRoadKerbGeometry(
  pts: [number, number][],
  roadWidth: number,
  kerbWidth = 0.28,
  kerbHeight = 0.125
): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const halfR = roadWidth * 0.5 + kerbWidth * 0.5;

  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) continue;
    const ang = Math.atan2(dx, dz);
    const nx = -dz / len;
    const nz = dx / len;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;

    for (const side of [-1, 1]) {
      const box = new THREE.BoxGeometry(kerbWidth, kerbHeight, len + 0.12);
      const uv = box.attributes.uv as THREE.BufferAttribute;
      const norm = box.attributes.normal as THREE.BufferAttribute;
      for (let u = 0; u < uv.count; u++) {
        // On top face (ny > 0.5), V runs along Z; on side faces (|nx| > 0.5), U runs along Z!
        if (Math.abs(norm.getX(u)) > 0.5) {
          uv.setY(u, uv.getX(u) * (len / 1.6));
          uv.setX(u, 0.5);
        } else {
          uv.setY(u, uv.getY(u) * (len / 1.6));
        }
      }
      box.rotateY(ang);
      box.translate(mx + side * nx * halfR, kerbHeight * 0.5 + 0.02, mz + side * nz * halfR);
      parts.push(box);
    }
  }
  if (!parts.length) return null;
  return mergeGeometries(parts, false);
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
  ctx.font = '900 68px "PingFang SC", "Noto Sans SC", sans-serif';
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
    ctx.font = '700 21px "PingFang SC", sans-serif';
    ctx.fillText(dish, x + 12, 218);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Creates weathered matte off-white & charcoal Singapore LTA concrete kerb texture */
function createWeatheredLtaKerbTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Sun-bleached off-white concrete half
  ctx.fillStyle = '#cfc9be';
  ctx.fillRect(0, 0, 128, 128);
  // Muted matte charcoal LTA half (not pure pitch black)
  ctx.fillStyle = '#35363b';
  ctx.fillRect(0, 128, 128, 128);

  // Subtle tropical concrete grain & monsoon dirt speckles
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 128;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Mortar joint lines
  ctx.fillStyle = 'rgba(20,20,20,0.35)';
  ctx.fillRect(0, 0, 128, 3);
  ctx.fillRect(0, 127, 128, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  const loader = new THREE.TextureLoader();
  const colliders: ColliderBox[] = [];
  const swayingLanterns: { mesh: THREE.Object3D; phase: number }[] = [];
  const ceilingFans: THREE.Object3D[] = [];
  const riverBoats: RiverBoat[] = [];
  const nightLights: THREE.PointLight[] = [];
  const skyscraperMaterials: THREE.MeshStandardMaterial[] = [];
  const steamParticles: { mesh: THREE.Mesh; origin: THREE.Vector3; phase: number; speed: number }[] = [];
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

  // Deterministic walkable ground & Maxwell step elevation function!
  const getWalkableFloorY = (x: number, z: number): number => {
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
    return 0.12;
  };

  // Real OSM building footprints for collision (point-in-polygon + distance to walls)
  const buildingPolys: { p: [number, number][]; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  const registerBuildingPoly = (ring: [number, number][]) => {
    if (ring.length < 3) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of ring) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    buildingPolys.push({ p: ring, minX, maxX, minZ, maxZ });
  };
  const insideBuilding = (x: number, z: number, pad: number): boolean => {
    for (const b of buildingPolys) {
      if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) continue;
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
  const isPointBlocked = (x: number, z: number, pad: number): boolean => {
    if (x < -1400 || x > 1400 || z < -1400 || z > 1400) return true;

    const { lx, lz } = worldToMaxwellLocalXZ(x, z);
    if (Math.abs(lx) < 22.5 && Math.abs(lz) < 44.5) {
      // Inside Maxwell Food Centre plot: ONLY collide against the 8 stall counter blocks & side retaining ledges!
      // Left & Right stall banks (with open cross-aisle in the middle |lz| < 2.2 and ends |lz| > 31.5!)
      for (const t of maxwellTables) {
        const dx = lx - t.lx, dz = lz - t.lz;
        if (dx * dx + dz * dz < (0.95 + pad) * (0.95 + pad)) return true;
      }
      const inStallZ = (lz > 2.2 && lz < 31.5) || (lz < -2.2 && lz > -31.5);
      if (inStallZ && Math.abs(lx) > 9.4 - pad && Math.abs(lx) < 15.8 + pad) {
        return true;
      }
      // Raised platform side drop-offs where there are no stairs
      if (Math.abs(lz) < 38.5 && lx < -19.5 + pad && lx > -21.2 - pad) {
        return true;
      }
      if (Math.abs(lz) > 9.0 && Math.abs(lz) < 38.5 && lx > 19.5 - pad && lx < 21.2 + pad) {
        return true;
      }
      return false;
    }

    for (const c of colliders) {
      if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) {
        return true;
      }
    }
    return insideBuilding(x, z, pad * 0.5);
  };

  // ============================================================================
  // 1. LASER-SCANNED 1K CC0 PBR MATERIALS (DIFFUSE + NORMAL + ROUGHNESS!)
  // ============================================================================
  const asphaltDiff = loadTex(loader, '/textures/pbr/asphalt_diffuse.jpg', true, 1, 1);
  const asphaltNor = loadTex(loader, '/textures/pbr/asphalt_nor_gl.jpg', false, 1, 1);
  const asphaltRough = loadTex(loader, '/textures/pbr/asphalt_rough.jpg', false, 1, 1);

  // Separate repeat instances so pedestrian ribbons never inherit 520x ground repeats!
  const groundBrickDiff = loadTex(loader, '/textures/pbr/brick_walk_diffuse.jpg', true, 320, 320);
  const groundBrickNor = loadTex(loader, '/textures/pbr/brick_walk_nor_gl.jpg', false, 320, 320);
  const groundBrickRough = loadTex(loader, '/textures/pbr/brick_walk_rough.jpg', false, 320, 320);

  const pedBrickDiff = loadTex(loader, '/textures/pbr/brick_walk_diffuse.jpg', true, 1, 1);
  const pedBrickNor = loadTex(loader, '/textures/pbr/brick_walk_nor_gl.jpg', false, 1, 1);
  const pedBrickRough = loadTex(loader, '/textures/pbr/brick_walk_rough.jpg', false, 1, 1);

  const granDiff = loadTex(loader, '/textures/pbr/granite_walk_diffuse.jpg', true, 1, 1);
  const granNor = loadTex(loader, '/textures/pbr/granite_walk_nor_gl.jpg', false, 1, 1);
  const granRough = loadTex(loader, '/textures/pbr/granite_walk_rough.jpg', false, 1, 1);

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

  // Base Urban Pedestrian Paver Ground Plane (sits cleanly under all 3D Tiles buildings & roads!)
  const brickGround = new THREE.Mesh(
    new THREE.PlaneGeometry(1200, 1200),
    new THREE.MeshStandardMaterial({
      map: groundBrickDiff,
      normalMap: groundBrickNor,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: groundBrickRough,
      color: '#cdb2a4',
      roughness: 0.88,
    })
  );
  brickGround.rotation.x = -Math.PI / 2;
  brickGround.position.y = 0.01;
  brickGround.receiveShadow = true;
  scene.add(brickGround);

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
    [1.1, 1.7],
    [10.0, -7.5],
    [29.0, -25.1],
    [65.1, -52.1],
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
    const stepGranite = new THREE.MeshStandardMaterial({
      map: granDiff,
      normalMap: granNor,
      normalScale: new THREE.Vector2(0.4, 0.4),
      color: '#d1cdc5',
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
    const platform = new THREE.Mesh(new THREE.BoxGeometry(39.2, 0.86, 78.4), stepGranite);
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
      const step = new THREE.Mesh(new THREE.BoxGeometry(30.0, stepH, 0.82), stepGranite);
      step.position.set(0, stepH * 0.5 + st * 0.135, 43.4 - st * 0.78);
      step.receiveShadow = true;
      mg.add(step);
    }
    // 3 sets of twin looped stainless-steel stair handrails (exact match to 01_maxwell_front.jpg!)
    for (const rx of [-8.2, 0, 8.2]) {
      for (const subX of [-0.22, 0.22]) {
        const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 4.9, 8), stainlessMat);
        topRail.rotation.x = Math.PI / 2 - 0.18;
        topRail.position.set(rx + subX, 1.32, 41.5);
        mg.add(topRail);

        for (const postZ of [39.4, 41.5, 43.6]) {
          const postY = 0.88 - ((postZ - 39.2) / 4.8) * 0.76;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.9, 8), stainlessMat);
          post.position.set(rx + subX, postY + 0.45, postZ);
          mg.add(post);
        }
      }
    }

    // Back SE & Side NE secondary stairs so every side looks grounded & architectural
    for (let st = 0; st < 5; st++) {
      const backStep = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.16, 0.78), stepGranite);
      backStep.position.set(0, 0.08 + st * 0.16, -42.8 + st * 0.74);
      mg.add(backStep);

      const sideStep = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 16.0), stepGranite);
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

    // 3. THREE OPEN-AIR HERITAGE BAYS + RAISED CLERESTORY JACK-ROOFS + STEEL TRUSSES + CEILING FANS!
    //    (ZERO solid exterior wall blocking entry — you see & walk straight inside!)
    const bayCenters = [-12.0, 0, 12.0];
    const bayW = 12.0;
    const hallLen = 74.0;
    const eaveY = 5.65;
    const ridgeRise = 2.25;

    for (const bx of bayCenters) {
      // A) Main Pitched Roof Slopes (thin architectural roof deck so interior ceiling is high & open!)
      const slopeLen = Math.hypot(bayW * 0.5 + 0.55, ridgeRise);
      const slopeAngle = Math.atan2(ridgeRise, bayW * 0.5 + 0.55);

      for (const side of [-1, 1]) {
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(slopeLen, 0.14, hallLen + 1.6),
          zincRoofMat
        );
        deck.position.set(
          bx + side * (bayW * 0.25 + 0.18),
          eaveY + ridgeRise * 0.5,
          0
        );
        deck.rotation.z = -side * slopeAngle;
        deck.castShadow = true;
        deck.receiveShadow = true;
        mg.add(deck);

        // White overhanging soffit eave trim
        const fascia = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.26, hallLen + 1.7),
          whiteSoffitMat
        );
        fascia.position.set(bx + side * (bayW * 0.5 + 0.45), eaveY - 0.05, 0);
        mg.add(fascia);
      }

      // B) Authentic Raised Central Clerestory Ventilation "Jack-Roof" (01_maxwell_front.jpg ridge!)
      const louverMat = new THREE.MeshStandardMaterial({ color: '#3f3f46', roughness: 0.7 });
      for (const side of [-1, 1]) {
        const louverWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, hallLen - 1.0), louverMat);
        louverWall.position.set(bx + side * 1.45, eaveY + ridgeRise - 0.1, 0);
        mg.add(louverWall);

        const jackDeck = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.1, hallLen + 1.2), zincRoofMat);
        jackDeck.position.set(bx + side * 0.88, eaveY + ridgeRise + 0.56, 0);
        jackDeck.rotation.z = -side * 0.38;
        jackDeck.castShadow = true;
        mg.add(jackDeck);
      }
      // White triangular jack-roof front/back end gables
      for (const gz of [-hallLen * 0.5 - 0.4, hallLen * 0.5 + 0.4]) {
        const jShape = new THREE.Shape();
        jShape.moveTo(-1.65, 0);
        jShape.lineTo(1.65, 0);
        jShape.lineTo(0, 0.72);
        jShape.closePath();
        const jEnd = new THREE.Mesh(new THREE.ShapeGeometry(jShape), whiteSoffitMat);
        jEnd.position.set(bx, eaveY + ridgeRise + 0.22, gz);
        if (gz < 0) jEnd.rotation.y = Math.PI;
        mg.add(jEnd);
      }

      // C) Terracotta-Ochre Wavy Scalloped Heritage Gable Valance + Round Maxwell Crest at Front & Back!
      for (const endDir of [1, -1]) {
        const gz = endDir * (hallLen * 0.5);
        const valShape = new THREE.Shape();
        valShape.moveTo(-bayW * 0.5, 0.15);
        // Scalloped heritage wave along bottom edge (01_maxwell_front.jpg!)
        valShape.quadraticCurveTo(-bayW * 0.28, -0.45, -bayW * 0.12, 0.05);
        valShape.quadraticCurveTo(0, 0.38, bayW * 0.12, 0.05);
        valShape.quadraticCurveTo(bayW * 0.28, -0.45, bayW * 0.5, 0.15);
        valShape.lineTo(0, ridgeRise);
        valShape.closePath();

        const valGeo = new THREE.ExtrudeGeometry(valShape, { depth: 0.24, bevelEnabled: false });
        valGeo.translate(0, 0, -0.12);
        const valance = new THREE.Mesh(valGeo, ochreWaveTrim);
        valance.position.set(bx, eaveY - 0.1, gz);
        mg.add(valance);

        // Cream gable rake bargeboards
        for (const side of [-1, 1]) {
          const rake = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.2, 0.22, 0.34), whiteSoffitMat);
          rake.position.set(bx + side * (bayW * 0.25 + 0.15), eaveY + ridgeRise * 0.5 + 0.06, gz);
          rake.rotation.z = -side * slopeAngle;
          mg.add(rake);
        }

        // Round heritage medallion crest in the gable peak
        const crestRing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.3, 20), whiteSoffitMat);
        crestRing.rotation.x = Math.PI / 2;
        crestRing.position.set(bx, eaveY + 1.15, gz + endDir * 0.08);
        mg.add(crestRing);
        const crestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 20), ochreWaveTrim);
        crestCore.rotation.x = Math.PI / 2;
        crestCore.position.set(bx, eaveY + 1.15, gz + endDir * 0.09);
        mg.add(crestCore);
      }

      // D) Interior Exposed Steel Pratt Roof Trusses + Spinning Ceiling Fans + Linear Warm Market Tubes!
      for (let tz = -32; tz <= 32; tz += 10.6) {
        const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.4, 0.14, 0.14), darkTrussSteel);
        tieBeam.position.set(bx, eaveY - 0.08, tz);
        mg.add(tieBeam);

        const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, ridgeRise - 0.1, 0.12), darkTrussSteel);
        kingPost.position.set(bx, eaveY + ridgeRise * 0.5, tz);
        mg.add(kingPost);

        // Warm linear fluorescent light fixture along truss
        const tube = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, 0.06, 0.12),
          new THREE.MeshStandardMaterial({
            color: '#fffbeb',
            emissive: '#fef3c7',
            emissiveIntensity: 1.6,
          })
        );
        tube.position.set(bx, eaveY - 0.18, tz);
        mg.add(tube);
      }

      // Spinning industrial ceiling fans down each aisle!
      for (let fz = -24; fz <= 24; fz += 16) {
        const downrod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 8), darkTrussSteel);
        downrod.position.set(bx, eaveY - 0.42, fz);
        mg.add(downrod);

        const fanHub = new THREE.Group();
        fanHub.position.set(bx, eaveY - 0.74, fz);
        const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12), darkTrussSteel);
        fanHub.add(motor);
        for (let b = 0; b < 3; b++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.02, 0.16), whiteSoffitMat);
          blade.rotation.y = (b * Math.PI * 2) / 3;
          blade.position.set(Math.cos(blade.rotation.y) * 0.62, 0, -Math.sin(blade.rotation.y) * 0.62);
          fanHub.add(blade);
        }
        mg.add(fanHub);
        ceilingFans.push(fanHub);
      }
    }

    // Center bay Maxwell Food Centre Heritage Archway Signboard on NW Front Portal!
    const maxwellPlaque = createHeritagePlaqueTexture(
      '麦士威熟食中心',
      'MAXWELL FOOD CENTRE · EST. 1928',
      '#7c2d12',
      '#fef3c7'
    );
    const frontSign = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.92, 0.18),
      new THREE.MeshStandardMaterial({ map: maxwellPlaque, roughness: 0.4 })
    );
    frontSign.position.set(0, 4.95, 37.1);
    mg.add(frontSign);

    // 4. Slender Cream-and-Ochre Heritage Colonnade Pillars (completely open bays!)
    for (const px of [-18.0, -6.0, 6.0, 18.0]) {
      for (let pz = -36; pz <= 36; pz += 12) {
        // Keep central dining concourse unobstructed while framing outer colonnade & stall rows
        if (Math.abs(px) === 6.0 && Math.abs(pz) < 34) continue;
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, 4.85, 0.62), creamPlaster);
        col.position.set(px, 0.88 + 2.42, pz);
        col.castShadow = true;
        col.receiveShadow = true;
        mg.add(col);

        const base = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.85, 0.74), ochreWaveTrim);
        base.position.set(px, 0.88 + 0.42, pz);
        mg.add(base);
      }
    }

    // Warm interior ambient PointLights illuminating the hawker stalls & tables
    for (const lz of [-20, 0, 22]) {
      const pl = new THREE.PointLight('#fff4d6', 18, 32, 1.4);
      pl.position.set(0, 4.9, lz);
      mg.add(pl);
      nightLights.push(pl);
    }

    // ============================================================================
    // 5. EIGHT ULTRA-DETAILED 3D SINGAPORE HAWKER STALLS + WOK FIRES + HANGING DUCKS/CHICKENS!
    // ============================================================================
    const stallConfigs = [
      // LEFT BANK (lx = -12.6, facing +X into central concourse!)
      {
        side: -1 as const,
        lz: 22.0,
        unit: '#01-10',
        cnTitle: '天天海南鸡饭',
        enTitle: 'Tian Tian Hainanese Chicken Rice',
        dishes: ['香滑白斩鸡饭 $5.00', '烧鸡腿饭 $6.00', '油菜蚝油 $4.00', '酸柑水 $2.00'],
        bgHex: '#0284c7', // Iconic Tian Tian bright blue signboard!
        accentHex: '#e0f2fe',
        textHex: '#ffffff',
        showcaseKind: 'poached_chicken' as const,
        femaleCook: false,
      },
      {
        side: -1 as const,
        lz: 7.5,
        unit: '#01-18',
        cnTitle: '南洋传统老咖啡',
        enTitle: 'Maxwell Nanyang Kopi & Kaya Toast',
        dishes: ['南洋咖啡 Kopi $1.60', '拉茶 Teh Tarik $1.70', '咖椰牛油吐司 $2.60', '半生熟蛋 $1.80'],
        bgHex: '#14532d',
        accentHex: '#fef3c7',
        textHex: '#fde68a',
        showcaseKind: 'kopi_pots' as const,
        femaleCook: true,
      },
      {
        side: -1 as const,
        lz: -8.5,
        unit: '#01-07',
        cnTitle: '真真广东粥品',
        enTitle: 'Zhen Zhen Cantonese Porridge',
        dishes: ['招牌鱼生粥 $4.50', '皮蛋瘦肉滑鸡粥 $4.50', '香脆油条 $1.50', '热中国茶 $1.50'],
        bgHex: '#065f46',
        accentHex: '#ecfdf5',
        textHex: '#ffffff',
        showcaseKind: 'porridge_pots' as const,
        femaleCook: true,
      },
      {
        side: -1 as const,
        lz: -22.5,
        unit: '#01-05',
        cnTitle: '麦士威福州蛎饼',
        enTitle: 'Maxwell Fuzhou Oyster Cake',
        dishes: ['传统鲜蚝花生蛎饼 $3.00', '手工鲜虾五香饼 $3.00', '炸春卷 $2.00', '冰豆花水 $1.80'],
        bgHex: '#9a3412',
        accentHex: '#ffedd5',
        textHex: '#fef08a',
        showcaseKind: 'fritters' as const,
        femaleCook: true,
      },
      // RIGHT BANK (lx = +12.6, facing -X into central concourse!)
      {
        side: 1 as const,
        lz: 22.0,
        unit: '#01-12',
        cnTitle: '福顺广式烧腊面',
        enTitle: 'Fu Shun Shao La Roast Duck & Noodle',
        dishes: ['明炉脆皮烧鸭饭 $5.50', '蜜汁叉烧云吞面 $5.00', '脆皮烧肉双拼 $6.50', '老火例汤 $2.00'],
        bgHex: '#991b1b',
        accentHex: '#fef2f2',
        textHex: '#fde047',
        showcaseKind: 'roast_duck' as const,
        femaleCook: false,
      },
      {
        side: 1 as const,
        lz: 7.5,
        unit: '#01-22',
        cnTitle: '滨海炒福建虾面·叻沙',
        enTitle: 'Marina South Hokkien Mee & Laksa',
        dishes: ['炭炒福建鲜虾面 $5.50', '浓汤鲜蛤椰浆叻沙 $5.00', '黑甜酱炒萝卜糕 $4.50', '鲜榨甘蔗水 $2.20'],
        bgHex: '#c2410c',
        accentHex: '#fff7ed',
        textHex: '#ffffff',
        showcaseKind: 'wok_noodles' as const,
        femaleCook: false,
      },
      {
        side: 1 as const,
        lz: -8.5,
        unit: '#01-28',
        cnTitle: '兴兴鲜榨甘蔗·泰国椰子',
        enTitle: 'Heng Heng Sugarcane & Fresh Coconut',
        dishes: ['冰镇柠檬甘蔗汁 $2.20', '原粒泰国香水椰 $4.50', '清凉马蹄水 $1.80', '仙草豆奶 $2.00'],
        bgHex: '#15803d',
        accentHex: '#f0fdf4',
        textHex: '#fef08a',
        showcaseKind: 'coconuts' as const,
        femaleCook: true,
      },
      {
        side: 1 as const,
        lz: -22.5,
        unit: '#01-31',
        cnTitle: '中国街传统五香贯肠',
        enTitle: 'China Street Heritage Fritters',
        dishes: ['手工灌肠拼盘 $6.00', '脆炸豆腐鱼饼 $4.50', '百年秘制甜辣酱 $0.50', '冰镇菊花茶 $1.80'],
        bgHex: '#7f1d1d',
        accentHex: '#fef3c7',
        textHex: '#fde68a',
        showcaseKind: 'fritters' as const,
        femaleCook: false,
      },
    ];

    const whiteTileWallMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.35,
      metalness: 0.08,
    });
    const glassCaseMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.34,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    const poachedChickenMat = new THREE.MeshStandardMaterial({
      color: '#f3c668',
      roughness: 0.28,
      metalness: 0.05,
    });
    const roastDuckMat = new THREE.MeshStandardMaterial({
      color: '#8c2d19',
      roughness: 0.22,
      metalness: 0.1,
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: '#f97316' });
    const wokIronMat = new THREE.MeshStandardMaterial({ color: '#1c1917', metalness: 0.72, roughness: 0.4 });
    const steamMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    stallConfigs.forEach((sc, sIdx) => {
      const sg = new THREE.Group();
      // Place stall counter front at |lx| = 9.8, stall depth 4.8m back to |lx| = 14.6
      sg.position.set(sc.side * 12.2, 0.88, sc.lz);
      // Local +Z of sg faces INTO the central concourse!
      sg.rotation.y = sc.side < 0 ? Math.PI / 2 : -Math.PI / 2;
      mg.add(sg);

      const stallW = 12.6;

      // Back tiled kitchen wall & side partition walls
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(stallW, 3.85, 0.22), whiteTileWallMat);
      backWall.position.set(0, 1.92, -2.2);
      backWall.castShadow = true;
      backWall.receiveShadow = true;
      sg.add(backWall);

      for (const px of [-stallW * 0.5, stallW * 0.5]) {
        const partWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.85, 4.6), creamPlaster);
        partWall.position.set(px, 1.92, 0);
        sg.add(partWall);
      }

      // Stainless-steel exhaust hood at back kitchen ceiling
      const hood = new THREE.Mesh(new THREE.BoxGeometry(stallW - 0.5, 0.75, 1.35), stainlessMat);
      hood.position.set(0, 3.3, -1.55);
      sg.add(hood);

      // Front Stainless-Steel Prep & Ordering Counter (at local z = +1.95 -> |lx| = 10.25!)
      const counterBase = new THREE.Mesh(new THREE.BoxGeometry(stallW - 0.25, 0.98, 0.95), stainlessMat);
      counterBase.position.set(0, 0.49, 1.9);
      counterBase.castShadow = true;
      counterBase.receiveShadow = true;
      sg.add(counterBase);

      const counterTop = new THREE.Mesh(new THREE.BoxGeometry(stallW - 0.15, 0.07, 1.08), stainlessMat);
      counterTop.position.set(0, 1.01, 1.9);
      sg.add(counterTop);

      // Backlit Overhead Hawker Signboard + Menu Strip (at local y = 3.22, z = +2.22!)
      const signTex = createHawkerSignboardTexture(sc);
      const signBox = new THREE.Mesh(
        new THREE.BoxGeometry(stallW - 0.25, 1.18, 0.22),
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissive: '#ffffff',
          emissiveMap: signTex,
          emissiveIntensity: 0.48,
          roughness: 0.28,
        })
      );
      signBox.position.set(0, 3.28, 2.18);
      sg.add(signBox);

      // Glass Food Display Showcase on left half of front counter!
      const caseFrame = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 0.78), glassCaseMat);
      caseFrame.position.set(-2.6, 1.62, 1.92);
      sg.add(caseFrame);

      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.9, 8), stainlessMat);
      topBar.rotation.z = Math.PI / 2;
      topBar.position.set(-2.6, 2.02, 1.92);
      sg.add(topBar);

      if (sc.showcaseKind === 'poached_chicken' || sc.showcaseKind === 'roast_duck') {
        const birdMat = sc.showcaseKind === 'poached_chicken' ? poachedChickenMat : roastDuckMat;
        for (let b = 0; b < 6; b++) {
          const bx = -4.1 + b * 0.58;
          const bird = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.22, 8, 10), birdMat);
          bird.position.set(bx, 1.72, 1.92);
          sg.add(bird);
          const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), stainlessMat);
          hook.position.set(bx, 1.94, 1.92);
          sg.add(hook);
        }
      } else if (sc.showcaseKind === 'kopi_pots') {
        const brassMat = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.82, roughness: 0.22 });
        for (let p = 0; p < 4; p++) {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.44, 12), p % 2 === 0 ? stainlessMat : brassMat);
          pot.position.set(-3.8 + p * 0.75, 1.26, 1.92);
          sg.add(pot);
        }
      } else if (sc.showcaseKind === 'coconuts') {
        const cocoMat = new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.65 });
        for (let c = 0; c < 8; c++) {
          const coco = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), cocoMat);
          coco.position.set(-4.1 + (c % 4) * 0.55, 1.18 + Math.floor(c / 4) * 0.24, 1.92);
          sg.add(coco);
        }
      } else {
        // Stainless soup stockpots & trays of golden fritters
        for (let p = 0; p < 3; p++) {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.36, 14), stainlessMat);
          pot.position.set(-3.8 + p * 1.1, 1.22, 1.92);
          sg.add(pot);
        }
      }

      // Wooden Butcher Block + Stacked Melamine Bowls + Sizzling Wok Range on right half of counter!
      const chopBlock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.12, 14),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 })
      );
      chopBlock.position.set(0.6, 1.1, 1.88);
      sg.add(chopBlock);

      // Glowing gas burner + cast-iron wok right in front of the cook!
      const burnerRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 16), flameMat);
      burnerRing.rotation.x = Math.PI / 2;
      burnerRing.position.set(2.35, 1.07, 1.65);
      sg.add(burnerRing);

      const wok = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45),
        wokIronMat
      );
      wok.position.set(2.35, 1.28, 1.65);
      sg.add(wok);

      // Compute exact world-space position of the wok for rising 3D steam plumes & cook spawn!
      const cookLocalInMaxwellX = sc.side * 12.2 + (sc.side < 0 ? 0.65 : -0.65);
      const cookLocalInMaxwellZ = sc.lz + (sc.side < 0 ? -2.1 : 2.1);
      const cookWorld = maxwellLocalToWorldXZ(cookLocalInMaxwellX, cookLocalInMaxwellZ);
      const cookHeading = MAXWELL_ROT_Y + (sc.side < 0 ? Math.PI / 2 : -Math.PI / 2);

      hawkerCooks.push({
        x: cookWorld.x,
        y: 0.88,
        z: cookWorld.z,
        heading: cookHeading,
        female: sc.femaleCook,
        outfit: sIdx,
      });

      // Stall assistant beside the cook
      const asstWorld = maxwellLocalToWorldXZ(cookLocalInMaxwellX, cookLocalInMaxwellZ + (sc.side < 0 ? 1.7 : -1.7));
      hawkerStanding.push({ x: asstWorld.x, y: 0.88, z: asstWorld.z, heading: cookHeading, female: !sc.femaleCook, outfit: sIdx + 11, talk: true });

      // Customers queueing at the counter (Tian Tian always has the longest line)
      const qLen = sIdx === 0 ? 7 : 1 + (sIdx % 3);
      for (let q = 0; q < qLen; q++) {
        const qx = sc.side * (8.5 - (q > 2 ? 0 : 0)) ;
        const qz = sc.lz + (sc.side < 0 ? -2.1 : 2.1) + (q * 0.78) * (sc.lz >= 0 ? -1 : 1);
        const qWorld = maxwellLocalToWorldXZ(qx, qz);
        hawkerStanding.push({
          x: qWorld.x,
          y: 0.88,
          z: qWorld.z,
          heading: MAXWELL_ROT_Y + (sc.side < 0 ? -Math.PI / 2 : Math.PI / 2),
          female: (q + sIdx) % 2 === 0,
          outfit: sIdx * 5 + q + 20,
          talk: false,
        });
      }

      const wokWorld = maxwellLocalToWorldXZ(
        sc.side * 12.2 + (sc.side < 0 ? 1.65 : -1.65),
        sc.lz + (sc.side < 0 ? -2.35 : 2.35)
      );
      for (let st = 0; st < 3; st++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22 + st * 0.07, 8, 8), steamMat);
        const origin = new THREE.Vector3(wokWorld.x, 2.08, wokWorld.z);
        puff.position.copy(origin);
        scene.add(puff);
        steamParticles.push({
          mesh: puff,
          origin,
          phase: sIdx * 1.3 + st * 2.1,
          speed: 0.75 + st * 0.18,
        });
      }
    });

    // ============================================================================
    // 6. ROUND SINGAPORE HAWKER TABLES, FIXED STOOLS, PLATED DISHES & SEATED DINERS!
    // ============================================================================
    const tableMat = new THREE.MeshStandardMaterial({ color: '#e8762a', roughness: 0.4 });
    const stoolMat = new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.45 });
    const plateWhiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25 });
    const kopiCupMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.3 });
    const chiliDishMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });

    let dinerCount = 0;
    for (let rowZ = -29.4; rowZ <= 29.5; rowZ += 4.2) {
      if (Math.abs(rowZ) < 2.5) continue; // Keep center cross-aisle open
      for (const tx of [-6.3, -2.4, 2.4, 6.3]) {
        maxwellTables.push({ lx: tx, lz: rowZ });
        const tg = new THREE.Group();
        tg.position.set(tx, 0.88, rowZ);
        mg.add(tg);

        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.06, 18), tableMat);
        top.position.y = 0.76;
        top.castShadow = true;
        top.receiveShadow = true;
        tg.add(top);

        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.75, 10), stainlessMat);
        ped.position.y = 0.375;
        tg.add(ped);

        // Plated Hainanese Chicken Rice / Laksa Bowl + Green Kopi Cup + Tissue Packet on tabletop!
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.03, 12), plateWhiteMat);
        plate.position.set(0.24, 0.805, 0.18);
        tg.add(plate);
        const riceMound = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), whiteSoffitMat);
        riceMound.scale.y = 0.55;
        riceMound.position.set(0.24, 0.83, 0.18);
        tg.add(riceMound);

        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 10), kopiCupMat);
        cup.position.set(-0.22, 0.84, -0.2);
        tg.add(cup);

        const tissue = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.07), chiliDishMat);
        tissue.position.set(-0.18, 0.805, 0.24);
        tg.add(tissue);

        // 4 Fixed Round Hawker Stools around each table
        for (let s = 0; s < 4; s++) {
          const ang = (s * Math.PI) / 2 + 0.4;
          const sx = Math.cos(ang) * 1.06;
          const sz = Math.sin(ang) * 1.06;
          const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 14), stoolMat);
          stoolTop.position.set(sx, 0.48, sz);
          stoolTop.castShadow = true;
          tg.add(stoolTop);
          const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.48, 8), stainlessMat);
          stoolLeg.position.set(sx, 0.24, sz);
          tg.add(stoolLeg);

          // Populate 10 lively seated diners across the front & mid tables!
          const seatHash = Math.abs(Math.sin(rowZ * 12.9898 + tx * 78.233 + s * 37.719) * 43758.5453) % 1;
          if (dinerCount < 36 && seatHash < 0.42) {
            const dWorld = maxwellLocalToWorldXZ(tx + sx, rowZ + sz);
            const faceCenterYaw = MAXWELL_ROT_Y + Math.atan2(-sx, -sz);
            hawkerDiners.push({
              x: dWorld.x,
              y: 0.88,
              z: dWorld.z,
              heading: faceCenterYaw,
              female: dinerCount % 2 === 1,
              outfit: dinerCount + 2,
            });
            dinerCount++;
          }
        }
      }
    }
  }

  // ============================================================================
  // 3. LOAD REAL CHINATOWN OSM POLYGONS -> RASTERIZE 3D-TILES MASK + BUILD GTA STREETS!
  // ============================================================================
  const readyPromise = fetch('/data/chinatown_real.json')
    .then((r) => r.json())
    .then((data: ChinatownOsmData) => {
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

      for (const b of data.buildings) {
        // Skip any sub-polygon overlapping Maxwell Food Centre
        const mTest = worldToMaxwellLocalXZ(b.c[0], b.c[1]);
        if (Math.abs(mTest.lx) < 23 && Math.abs(mTest.lz) < 43) continue;

        erasePoly(ctxR, b.p, 1.85); // Keep 3.25m carriageway clip safely away from building walls!
        erasePoly(ctxB, b.p, 0.35);

        paintPoly(ctxA, b.p, 3.0);
        registerBuildingPoly(b.p);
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
        } else {
          // Keep Buddha Tooth Relic Temple, Sri Mariamman & Jamae Mosque 100% unclipped in Google 3D Tiles!
          erasePoly(ctxR, heroObj.p, 2.2);
          erasePoly(ctxB, heroObj.p, 0.5);

          paintPoly(ctxA, heroObj.p, 2.0);
          registerBuildingPoly(heroObj.p);
        }
      }

      const imgR = ctxR.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const imgG = ctxG.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const imgB = ctxB.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const imgA = ctxA.getImageData(0, 0, MASK_RES, MASK_RES).data;
      for (let p = 0; p < MASK_RES * MASK_RES; p++) {
        const i4 = p * 4;
        maskData[i4] = imgR[i4];
        maskData[i4 + 1] = imgG[i4];
        maskData[i4 + 2] = imgB[i4];
        maskData[i4 + 3] = imgA[i4];
      }
      maskTexture.needsUpdate = true;

      // --- STEP B: ALL 411 REAL CURVING CHINATOWN STREETS, GRANITE SIDEWALKS & WEATHERED LTA KERBS! ---
      const sidewalkGeos: THREE.BufferGeometry[] = [];
      const asphaltGeos: THREE.BufferGeometry[] = [];
      const pedBrickGeos: THREE.BufferGeometry[] = [];
      const kerbGeos: THREE.BufferGeometry[] = [];

      for (const road of data.roads) {
        if (road.k === 'pedestrian') {
          const pGeo = createPolylineRibbonGeometry(road.p, road.w + 2.2, 0.032, 2.5, true);
          if (pGeo) pedBrickGeos.push(pGeo);
          continue;
        }

        if (road.k === 'primary' || road.k === 'secondary' || road.n === 'South Bridge Road') {
          const swGeo = createSidewalkFlanksGeometry(road.p, road.w + 0.55, 3.2, 0.115);
          if (swGeo) sidewalkGeos.push(swGeo);
        }

        const rGeo = createPolylineRibbonGeometry(road.p, road.w, 0.048, 4.5, true);
        if (rGeo) asphaltGeos.push(rGeo);

        if (road.k === 'primary' || road.k === 'secondary' || road.n === 'South Bridge Road') {
          const kGeo = createRoadKerbGeometry(road.p, road.w, 0.28, 0.12);
          if (kGeo) kerbGeos.push(kGeo);
        }
      }

      const kerbTex = createWeatheredLtaKerbTexture();

      if (sidewalkGeos.length) {
        const swMesh = new THREE.Mesh(
          mergeGeometries(sidewalkGeos, false),
          new THREE.MeshStandardMaterial({
            map: granDiff,
            normalMap: granNor,
            normalScale: new THREE.Vector2(0.55, 0.55),
            roughnessMap: granRough,
            color: '#c9c4bc',
            roughness: 0.84,
          })
        );
        swMesh.receiveShadow = true;
        scene.add(swMesh);
      }

      if (pedBrickGeos.length) {
        const pedMesh = new THREE.Mesh(
          mergeGeometries(pedBrickGeos, false),
          new THREE.MeshStandardMaterial({
            map: pedBrickDiff,
            normalMap: pedBrickNor,
            normalScale: new THREE.Vector2(0.6, 0.6),
            roughnessMap: pedBrickRough,
            color: '#c58772',
            roughness: 0.85,
          })
        );
        pedMesh.receiveShadow = true;
        scene.add(pedMesh);
      }

      if (asphaltGeos.length) {
        const roadMesh = new THREE.Mesh(
          mergeGeometries(asphaltGeos, false),
          new THREE.MeshStandardMaterial({
            map: asphaltDiff,
            normalMap: asphaltNor,
            normalScale: new THREE.Vector2(0.95, 0.95),
            roughnessMap: asphaltRough,
            color: '#9498a0', // Sun-baked medium grey Singapore asphalt (matches 01 & 02 Street View & GTA V!)
            roughness: 0.81,
            metalness: 0.04,
          })
        );
        roadMesh.receiveShadow = true;
        scene.add(roadMesh);
      }

      if (kerbGeos.length) {
        const kerbMesh = new THREE.Mesh(
          mergeGeometries(kerbGeos, false),
          new THREE.MeshStandardMaterial({
            map: kerbTex,
            bumpMap: granNor,
            bumpScale: 0.025,
            roughness: 0.84,
          })
        );
        kerbMesh.castShadow = true;
        kerbMesh.receiveShadow = true;
        scene.add(kerbMesh);
      }

      // --- STEP C: REAL GOOGLE STREET VIEW ROAD MARKINGS, BUS BAY & Y-FORK CHEVRON ISLAND! ---
      const ltaWhite = new THREE.MeshStandardMaterial({ color: '#e6e8ec', roughness: 0.74 });
      const ltaYellow = new THREE.MeshStandardMaterial({ color: '#dba92c', roughness: 0.76 });
      const tarCrackMat = new THREE.MeshBasicMaterial({
        color: '#27292e',
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      });
      const manholeMat = new THREE.MeshStandardMaterial({ color: '#44403c', metalness: 0.65, roughness: 0.5 });

      // Concrete Bus-Bay Slab + Yellow Bus Box right outside Maxwell MRT Exit 2 (02_south_bridge_ne.jpg right lane!)
      {
        const busBay = new THREE.Mesh(
          new THREE.PlaneGeometry(3.4, 28),
          new THREE.MeshStandardMaterial({
            map: granDiff,
            color: '#c2bdb4',
            roughness: 0.82,
          })
        );
        busBay.rotation.x = -Math.PI / 2;
        busBay.rotation.z = -0.58;
        busBay.position.set(-14.2, 0.051, 7.5);
        busBay.receiveShadow = true;
        scene.add(busBay);

        const yBorder = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.35), ltaYellow);
        yBorder.rotation.x = -Math.PI / 2;
        yBorder.rotation.z = -0.58;
        yBorder.position.set(-6.5, 0.054, -3.5);
        scene.add(yBorder);
      }

      // Iconic White Chevron-Hatched Gore Island (>>>) at the South Bridge Rd / Neil Rd / Maxwell Y-Fork!
      {
        const goreCanvas = document.createElement('canvas');
        goreCanvas.width = 256;
        goreCanvas.height = 1024;
        const gctx = goreCanvas.getContext('2d')!;
        gctx.clearRect(0, 0, 256, 1024);
        gctx.strokeStyle = '#e7e9ee';
        gctx.lineWidth = 13;
        gctx.beginPath();
        gctx.moveTo(128, 20);
        gctx.lineTo(24, 1004);
        gctx.moveTo(128, 20);
        gctx.lineTo(232, 1004);
        gctx.stroke();

        gctx.lineWidth = 11;
        for (let y = 110; y < 980; y += 92) {
          const halfSpan = ((y - 20) / 984) * 100;
          gctx.beginPath();
          gctx.moveTo(128 - halfSpan, y + 36);
          gctx.lineTo(128, y - 22);
          gctx.lineTo(128 + halfSpan, y + 36);
          gctx.stroke();
        }
        const goreTex = new THREE.CanvasTexture(goreCanvas);
        goreTex.colorSpace = THREE.SRGBColorSpace;
        const goreMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(3.6, 26),
          new THREE.MeshBasicMaterial({ map: goreTex, transparent: true, depthWrite: false })
        );
        goreMesh.rotation.x = -Math.PI / 2;
        goreMesh.rotation.z = -0.62;
        goreMesh.position.set(-14.5, 0.055, 18.0);
        scene.add(goreMesh);
      }

      const spineStats = buildCumLengths(sbMainSpine);
      for (let d = 8; d < spineStats.totalLength - 12; d += 11) {
        const s = samplePolyline(sbMainSpine, spineStats.cumLengths, d);
        const nx = -Math.cos(s.heading);
        const nz = Math.sin(s.heading);

        for (const latOff of [-1.85, 1.85]) {
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 4.0), ltaWhite);
          dash.rotation.x = -Math.PI / 2;
          dash.rotation.z = -s.heading;
          dash.position.set(s.x + nx * latOff, 0.053, s.z + nz * latOff);
          scene.add(dash);
        }

        for (const side of [-1, 1]) {
          for (const gOff of [5.15, 5.32]) {
            const yl = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 10.8), ltaYellow);
            yl.rotation.x = -Math.PI / 2;
            yl.rotation.z = -s.heading;
            yl.position.set(s.x + nx * side * gOff, 0.052, s.z + nz * side * gOff);
            scene.add(yl);
          }
        }

        if (Math.round(d) % 33 < 11) {
          const ag = new THREE.Group();
          ag.position.set(s.x, 0.054, s.z);
          ag.rotation.y = s.heading;
          const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 2.7), ltaWhite);
          shaft.rotation.x = -Math.PI / 2;
          ag.add(shaft);
          const head = new THREE.Mesh(new THREE.ConeGeometry(0.54, 1.3, 3), ltaWhite);
          head.rotation.x = Math.PI / 2;
          head.scale.y = 0.02;
          head.position.set(0, 0, 1.8);
          ag.add(head);
          scene.add(ag);

          const mh = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), manholeMat);
          mh.rotation.x = -Math.PI / 2;
          mh.position.set(s.x + nx * 1.1, 0.053, s.z + nz * 1.1);
          scene.add(mh);

          const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 9.5), tarCrackMat);
          crack.rotation.x = -Math.PI / 2;
          crack.rotation.z = -s.heading + 0.06;
          crack.position.set(s.x - nx * 2.4, 0.051, s.z - nz * 2.4);
          scene.add(crack);
        }
      }

      // Red Chinatown Heritage Gateway Arch at Pagoda Street Mouth (08_sb_mariamman_road.jpg!)
      {
        const arch = new THREE.Group();
        arch.position.set(-108.5, 0, 194.5);
        arch.rotation.y = -0.52;
        const archRed = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.42 });
        const archGold = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.7, roughness: 0.3 });

        for (const pz of [-4.2, 4.2]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.62, 6.2, 0.62), archRed);
          post.position.set(0, 3.1, pz);
          post.castShadow = true;
          arch.add(post);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.92, 9.6), archRed);
        lintel.position.set(0, 6.1, 0);
        arch.add(lintel);

        const plaque = createHeritagePlaqueTexture('宝塔街 · 牛车水', 'PAGODA STREET · CHINATOWN', '#7f1d1d', '#fde68a');
        const pMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.86, 0.72, 4.6),
          new THREE.MeshStandardMaterial({ map: plaque })
        );
        pMesh.position.set(0, 6.12, 0);
        arch.add(pMesh);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.32, 10.6), archGold);
        roof.position.set(0, 6.72, 0);
        arch.add(roof);
        scene.add(arch);
      }

      // Maxwell MRT Exit 2 Covered Commuter Walkway Canopy along South Bridge Rd sidewalk (01 & 02 Street View!)
      {
        const mrt = new THREE.Group();
        mrt.position.set(-20.5, 0, -1.5);
        mrt.rotation.y = -0.56;
        const steelGrey = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.68, roughness: 0.32 });
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 26), steelGrey);
        canopy.position.set(0, 3.65, 2);
        canopy.castShadow = true;
        mrt.add(canopy);
        for (let pz = -9; pz <= 13; pz += 5.5) {
          for (const px of [-1.8, 1.8]) {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 3.65, 10), steelGrey);
            p.position.set(px, 1.82, pz);
            p.castShadow = true;
            mrt.add(p);
          }
        }
        scene.add(mrt);
      }

      // --- STEP D: AUTHENTIC SINGAPORE STREETLAMPS (BOTH LTA GALVANIZED LED & CHINATOWN HANGING CARRIAGE LANTERN!) ---
      const galvSteelMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.76, roughness: 0.3 });
      const bronzeLampMat = new THREE.MeshStandardMaterial({ color: '#27241f', metalness: 0.65, roughness: 0.36 });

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
      const spawnLtaCobraLamp = (x: number, z: number, roadFaceYaw: number) => {
        const lg = new THREE.Group();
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

      for (let d = 14; d < spineStats.totalLength - 18; d += 28) {
        const s = samplePolyline(sbMainSpine, spineStats.cumLengths, d);
        const nx = -Math.cos(s.heading);
        const nz = Math.sin(s.heading);

        for (const side of [-1, 1]) {
          const lx = s.x + nx * side * 6.45;
          const lz = s.z + nz * side * 6.45;
          const faceRoad = s.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
          // South of Buddha Tooth / Maxwell Y-junction uses modern LTA galvanized cobra-heads; Chinatown shophouse spine uses heritage hanging carriage lamps!
          if (lz < 18) {
            spawnLtaCobraLamp(lx, lz, faceRoad);
          } else {
            spawnChinatownCarriageLamp(lx, lz, faceRoad);
          }
        }
      }

      // --- STEP E: ANGSANA TREES, GREEN CAST-IRON RAILINGS, NEA BINS, RED FIRE HYDRANTS & LTA BUS STOPS! ---
      const spawnPhotorealisticAngsanaTree = (tx: number, tz: number, scale = 1.0, seed = 0) => {
        const tg = new THREE.Group();
        tg.position.set(tx, 0.09, tz);
        tg.rotation.y = seed * 2.1;
        tg.scale.setScalar(scale);

        const pit = new THREE.Mesh(
          new THREE.CylinderGeometry(1.05, 1.1, 0.22, 12),
          new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.84 })
        );
        pit.position.y = 0.11;
        tg.add(pit);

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
        [-4.5, 34.0, 1.1],
        [-32.5, 74.0, 1.08],
        [-74.0, 142.0, 1.1],
        [-132.0, 236.0, 1.12],
        [-38.0, 26.0, 1.02],
        [-92.0, 122.0, 1.1],
      ];
      treePlacements.forEach(([tx, tz, sc], i) => spawnPhotorealisticAngsanaTree(tx, tz, sc, i + 1));

      // Dark-Green Cast-Iron Singapore Pedestrian Railings + Green NEA Litter Bins + Red Fire Hydrants (02_south_bridge_ne.jpg!)
      const darkGreenIron = new THREE.MeshStandardMaterial({ color: '#143824', metalness: 0.5, roughness: 0.45 });
      const neaGreenMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.55 });
      const hydrantRedMat = new THREE.MeshStandardMaterial({ color: '#dc2626', metalness: 0.35, roughness: 0.4 });

      for (let d = 240; d < 355; d += 5.2) {
        const s = samplePolyline(sbMainSpine, spineStats.cumLengths, d);
        const nx = -Math.cos(s.heading);
        const nz = Math.sin(s.heading);
        const rg = new THREE.Group();
        rg.position.set(s.x + nx * 6.1, 0.12, s.z + nz * 6.1);
        rg.rotation.y = s.heading;

        const top = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 4.9), darkGreenIron);
        top.position.y = 0.92;
        rg.add(top);
        for (let bz = -2.2; bz <= 2.2; bz += 0.55) {
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.92, 6), darkGreenIron);
          bar.position.set(0, 0.46, bz);
          rg.add(bar);
        }
        scene.add(rg);
      }

      // Red Fire Hydrant & Green NEA Bins outside Maxwell MRT Exit 2 & Buddha Tooth (exact match to 02_south_bridge_ne.jpg!)
      for (const [hx, hz] of [[-16.2, 12.2], [-62.0, 108.0]]) {
        const hyd = new THREE.Group();
        hyd.position.set(hx, 0.12, hz);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.72, 10), hydrantRedMat);
        body.position.y = 0.36;
        body.castShadow = true;
        hyd.add(body);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), hydrantRedMat);
        cap.position.y = 0.72;
        hyd.add(cap);
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 8), hydrantRedMat);
        nozzle.rotation.z = Math.PI / 2;
        nozzle.position.y = 0.52;
        hyd.add(nozzle);
        scene.add(hyd);
      }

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
      for (const [sx, sz, en, cn] of cornerSigns) {
        const sg = new THREE.Group();
        sg.position.set(sx, 0.12, sz);
        sg.rotation.y = -0.52;

        for (const lx of [-0.62, 0.62]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.95, 8), galvSteelMat);
          leg.position.set(lx, 0.97, 0);
          sg.add(leg);
        }
        const stTex = createStreetSignTexture(en, cn);
        const plate = new THREE.Mesh(
          new THREE.BoxGeometry(1.48, 0.42, 0.04),
          new THREE.MeshStandardMaterial({ map: stTex, roughness: 0.35 })
        );
        plate.position.set(0, 1.78, 0);
        sg.add(plate);

        const nePost = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 2.45, 8), galvSteelMat);
        nePost.position.set(1.35, 1.22, 0.4);
        sg.add(nePost);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), noEntryMat);
        disc.position.set(1.35, 2.32, 0.43);
        sg.add(disc);

        scene.add(sg);
      }

      // Real OSM Sheltered LTA Bus Stops!
      const darkSteel = new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.55, roughness: 0.42 });
      for (const [bx, bz, bName] of data.busStops) {
        const bg = new THREE.Group();
        bg.position.set(bx - 2.2, 0.12, bz);
        bg.rotation.y = -0.55;

        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.13, 6.6), darkSteel);
        roof.position.set(0, 2.75, 0);
        roof.castShadow = true;
        bg.add(roof);
        for (const pz of [-2.7, 0, 2.7]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.75, 0.1), darkSteel);
          p.position.set(-0.75, 1.37, pz);
          bg.add(p);
        }
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 3.4), galvSteelMat);
        bench.position.set(-0.35, 0.48, 0);
        bg.add(bench);

        const bSign = createStreetSignTexture(bName, 'Bus Stop · 巴士站');
        const ad = new THREE.Mesh(
          new THREE.BoxGeometry(1.18, 1.62, 0.11),
          new THREE.MeshStandardMaterial({ map: bSign })
        );
        ad.position.set(-0.1, 1.28, 3.15);
        bg.add(ad);
        scene.add(bg);
      }
    })
    .catch((err) => {
      console.error('Failed to build real Chinatown street layer:', err);
    });

  return {
    colliders,
    isPointBlocked,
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
    steamParticles,
    trafficPaths,
    strollerPaths,
    chatPairs,
    hawkerCooks,
    hawkerDiners,
    hawkerStanding,
    readyPromise,
  };
}
