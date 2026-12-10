import { CJK_SANS } from './signs/cjk';
import { pagoda2026SkipKiosk } from './pagoda2026';
import * as THREE from 'three';
import { addContactShadows } from './contactShadows';
import { textureLoader } from './ktx';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAVE_Y, ROAD_Y, SURFACE_CAR_PARKS, islandKerbTexture, type RoadLike } from './streetscape';
import { weatherGrass, weatherKerb } from './roadSurface';
import { addPalms, buildSpeciesTree, clippedBandSeg, leafCard, leafCardMaterial, shrubClump, speciesSize, SPECIES_ATLAS, type TreeSpecies } from './foliage';
import { LANDMARK_FOOTPRINTS } from './landmarks';
import { surveyCovers } from './surveyTrees';
import { inRing, insetRing, ringEdgeDist, type KerbIsland } from './kerbIslands';
import { buildKiosk, KIOSK, KIOSK_FOOTPRINT, KIOSK_SHUT } from './objects/kiosk';
import { addPosterCluster } from './chinatownKit';
import { buildKioskFascia, FASCIAS } from './objects/kioskFascia';
import { buildStallDressing, DRESS_CLOSED, DRESS_KITS } from './objects/stallDressing';
import { addInstancedLods } from './objects/lod';
import type { DetailObject } from './objects/kit';
import { heroObjectsEnabled, lowTierNow, registerNightObject } from './objects/switch';

// Landmark frontages stay open (Street View: no street trees in front of these): the Buddha Tooth
// Relic Temple forecourt, Sri Mariamman, Masjid Jamae. Axis-aligned bounds, padded at use.
const OPEN_FRONTAGES: [number, number, number, number][] = [
  [-9.3, 73.7, 25.8, 88.2], // Buddha Tooth Relic Temple
  [-99.3, -52.2, 175.3, 201.8], // Sri Mariamman Temple
  [-134.6, -68.8, 220.5, 266.0], // Masjid Jamae (Chulia)
  [-164.0, -152.0, 240.0, 254.0], // the corner across South Bridge Rd from it: open brick paving (Street View)
];
function nearRing(ring: [number, number][], x: number, z: number, pad: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside || nearestOnLine([...ring, ring[0]], x, z).d < pad;
}
function onOpenFrontage(x: number, z: number) {
  if (OPEN_FRONTAGES.some(([a, b, c, d]) => x > a - 12 && x < b + 12 && z > c - 12 && z < d + 12)) return true;
  return LANDMARK_FOOTPRINTS.some((r) => nearRing(r as [number, number][], x, z, 7));
}

// Roadside greenery for the main roads, as seen on Street View:
//  - raised kerbed median planters (black/white kerb, clipped hedge, red ixora) where a road
//    runs as two parallel carriageways (Maxwell Rd, the South Bridge Rd split by the MRT);
//  - continuous rain-tree / angsana planting on the footpath every ~13 m along primary and
//    secondary roads, kept clear of junctions, bus stops and shopfronts.
// Everything is instanced or merged: a handful of draw calls for the whole district.

export interface GreeneryOpts {
  roads: RoadLike[];
  onCarriageway: (x: number, z: number) => boolean;
  /** true when (x,z) is inside or within `pad` of a building footprint */
  insideBuilding: (x: number, z: number, pad: number) => boolean;
  leafMat: THREE.Material;
  barkMat: THREE.Material;
  /** existing hand-placed trees to keep clear of */
  avoid: [number, number][];
  busStops: [number, number][];
  radius: number;
  /**
   * LTA kerb islands (closed kerb lines) that the fitted carriageways had paved over and that are
   * cut out of the carriageway (streetscape.ts): planted along their length like the medians
   */
  islands?: KerbIsland[];
}

export interface GreeneryResult {
  /** planter footprints for collision */
  rings: [number, number][][];
  /** tree trunk positions for collision */
  trunks: [number, number][];
}

const MEDIAN_ROADS = new Set(['Maxwell Road', 'South Bridge Road', 'New Bridge Road', 'Eu Tong Sen Street']);

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** nearest point on a polyline: distance, point, unit tangent */
function nearestOnLine(p: [number, number][], x: number, z: number) {
  let best = Infinity, bx = 0, bz = 0, tx = 1, tz = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const ax = p[i][0], az = p[i][1];
    const dx = p[i + 1][0] - ax, dz = p[i + 1][1] - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const qx = ax + dx * t, qz = az + dz * t;
    const d = Math.hypot(qx - x, qz - z);
    if (d < best) {
      best = d;
      bx = qx;
      bz = qz;
      const l = Math.sqrt(l2);
      tx = dx / l;
      tz = dz / l;
    }
  }
  return { d: best, x: bx, z: bz, tx, tz };
}

/** Walk a polyline at a fixed step: position + unit tangent at each sample. */
function walk(p: [number, number][], step: number, start = 0) {
  const out: { x: number; z: number; tx: number; tz: number }[] = [];
  let carry = start;
  for (let i = 0; i < p.length - 1; i++) {
    const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1];
    const l = Math.hypot(dx, dz);
    if (l < 1e-3) continue;
    let s = carry;
    for (; s <= l; s += step) out.push({ x: p[i][0] + (dx * s) / l, z: p[i][1] + (dz * s) / l, tx: dx / l, tz: dz / l });
    carry = s - l;
  }
  return out;
}

// ---------------------------------------------------------------- medians

interface MedianSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
  w: number;
}

/**
 * Bed samples along a surveyed kerb island: sliced square to its long axis every metre, the bed
 * filling the kerb-to-kerb width. Stretches already planted from the road pairs, and the wide
 * paved island ends (over isl.maxBed, 5 m by default), are left as they are.
 */
function islandStrips(isl: KerbIsland, o: GreeneryOpts, taken: [number, number][], strips: MedianSample[][]) {
  const poly = isl.ring;
  const n = poly.length;
  if (n < 4) return;
  let cx = 0, cz = 0;
  for (const [x, z] of poly) { cx += x / n; cz += z / n; }
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of poly) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  const tx = Math.cos(ang), tz = Math.sin(ang), nx = -tz, nz = tx;
  let u0 = Infinity, u1 = -Infinity;
  for (const [x, z] of poly) { const u = (x - cx) * tx + (z - cz) * tz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
  let cur: MedianSample[] = [];
  const flush = () => {
    if (cur.length >= 6) strips.push(cur);
    cur = [];
  };
  for (let u = u0 + 0.5; u <= u1 - 0.5; u += 1.0) {
    let v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      const ua = (a[0] - cx) * tx + (a[1] - cz) * tz, ub = (b[0] - cx) * tx + (b[1] - cz) * tz;
      if ((ua - u) * (ub - u) > 0 || ua === ub) continue;
      const f = (u - ua) / (ub - ua);
      const v = ((a[0] - cx) * nx + (a[1] - cz) * nz) * (1 - f) + ((b[0] - cx) * nx + (b[1] - cz) * nz) * f;
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const w = v1 - v0, vm = (v0 + v1) / 2;
    const x = cx + tx * u + nx * vm, z = cz + tz * u + nz * vm;
    const near = taken.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < Math.max(1.2, w / 2 + 0.6) ** 2);
    if (!(w >= 1.0 && w <= isl.maxBed) || near || Math.hypot(x, z) > o.radius || o.insideBuilding(x, z, 0.3)) {
      flush();
      continue;
    }
    cur.push({ x, z, tx, tz, w });
  }
  flush();
}

function buildMedians(scene: THREE.Scene, o: GreeneryOpts, rings: [number, number][][]) {
  const car = o.roads.filter((r) => r.k !== 'pedestrian' && r.p.length >= 2);
  const strips: MedianSample[][] = [];
  const taken: [number, number][] = [];
  const nearTaken = (x: number, z: number) => taken.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 1.2);

  for (const a of car) {
    if (!a.n || !MEDIAN_ROADS.has(a.n)) continue;
    const others = car.filter((b) => b !== a && b.n === a.n);
    const cross = car.filter((b) => b.n !== a.n);
    let cur: MedianSample[] = [];
    const flush = () => {
      if (cur.length >= 6) strips.push(cur);
      cur = [];
    };
    for (const s of walk(a.p, 1.0, 0.5)) {
      if (Math.hypot(s.x, s.z) > o.radius) {
        flush();
        continue;
      }
      let best: { d: number; x: number; z: number; w: number } | null = null;
      for (const b of others) {
        const q = nearestOnLine(b.p, s.x, s.z);
        if (Math.abs(q.tx * s.tx + q.tz * s.tz) < 0.85) continue; // roughly parallel only
        const vx = q.x - s.x, vz = q.z - s.z;
        if (Math.abs((vx * s.tx + vz * s.tz) / (q.d || 1)) > 0.3) continue; // across, not along
        if (q.d < 6 || q.d > (a.w + b.w) / 2 + 16) continue;
        if (!best || q.d < best.d) best = { d: q.d, x: q.x, z: q.z, w: b.w };
      }
      if (!best) {
        flush();
        continue;
      }
      const nx = (best.x - s.x) / best.d, nz = (best.z - s.z) / best.d;
      const gap = best.d - (a.w + best.w) / 2;
      let cx: number, cz: number, w: number;
      if (gap < 1.5) {
        // carriageway centrelines drawn too close: planter on the midline
        cx = (s.x + best.x) / 2;
        cz = (s.z + best.z) / 2;
        w = 2.0;
      } else {
        cx = s.x + nx * (a.w / 2 + gap / 2);
        cz = s.z + nz * (a.w / 2 + gap / 2);
        w = gap > 7 ? 3.4 : Math.min(gap - 0.2, 5); // wide islands: a central bed, paving either side
      }
      // The carriageways are fitted to the LTA kerbs (kerbFit.ts) and no longer match their OSM
      // spacing: keep the bed inside the gap the asphalt actually leaves, 0.15 m clear each side.
      {
        const room = (sg: number) => {
          let d = 0;
          while (d < w / 2 + 0.15 && !o.onCarriageway(cx + nx * sg * d, cz + nz * sg * d)) d += 0.1;
          return d - 0.15;
        };
        const l = room(-1), r = room(1);
        const fit = Math.min(w, l + r);
        if (fit < 1.2) {
          flush();
          continue;
        }
        const sh = (r - l) / 2;
        cx += nx * Math.max(-(w - fit) / 2, Math.min((w - fit) / 2, sh));
        cz += nz * Math.max(-(w - fit) / 2, Math.min((w - fit) / 2, sh));
        w = fit;
      }
      // stop short of junctions: any other road's carriageway within 4 m of the nose
      let blocked = false;
      for (const c of cross) {
        const q = nearestOnLine(c.p, cx, cz);
        if (q.d < c.w / 2 + 4) {
          blocked = true;
          break;
        }
      }
      if (blocked || o.insideBuilding(cx, cz, 0.5) || nearTaken(cx, cz)) {
        flush();
        continue;
      }
      cur.push({ x: cx, z: cz, tx: s.tx, tz: s.tz, w });
    }
    flush();
    for (const st of strips) for (const p of st) taken.push([p.x, p.z]);
  }
  for (const isl of o.islands ?? []) if (isl.bed === 'median') islandStrips(isl, o, taken, strips);
  if (!strips.length) return;

  const kerbTex = islandKerbTexture();
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.8 });
  weatherKerb(kerbMat, true, 2);
  const soilMat = new THREE.MeshStandardMaterial({ color: '#46502f', roughness: 1 }); // low ground cover between the shrubs
  const shrubMat = leafCardMaterial('/textures/foliage/flowerbed_atlas.png', '#d8dccb');
  const kerbG: THREE.BufferGeometry[] = [];
  const soilG: THREE.BufferGeometry[] = [];
  const shrubG: THREE.BufferGeometry[] = [];
  const coreG: THREE.BufferGeometry[] = [];
  const KH = 0.32; // kerb height above the carriageway
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, yaw: number, uvLen = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (uvLen) {
      // u runs along the length (local z) in kerb-stripe units of 2 m
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (d / 2), uv.getY(i));
      // top face (vertices 8-11): along-kerb stripes, read as the top of the profile
      const pa = g.attributes.position as THREE.BufferAttribute;
      for (let i = 8; i < 12; i++) uv.setXY(i, (d / 2 - pa.getZ(i)) / 2, 1);
    }
    g.rotateY(yaw);
    g.translate(x, y, z);
    return g;
  };

  for (const st of strips) {
    // collision: one quad per ~6 m
    for (let i = 0; i < st.length - 1; i += 6) {
      const a = st[i], b = st[Math.min(st.length - 1, i + 6)];
      const ha = a.w / 2, hb = b.w / 2;
      rings.push([
        [a.x - a.tz * ha, a.z + a.tx * ha],
        [b.x - b.tz * hb, b.z + b.tx * hb],
        [b.x + b.tz * hb, b.z - b.tx * hb],
        [a.x + a.tz * ha, a.z - a.tx * ha],
      ]);
    }
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], b = st[i + 1];
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const len = Math.hypot(b.x - a.x, b.z - a.z) + 0.04;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const w = (a.w + b.w) / 2;
      const nx = Math.cos(yaw), nz = -Math.sin(yaw); // local +x in world
      for (const side of [-1, 1]) {
        const off = side * (w / 2 - 0.1);
        kerbG.push(box(0.2, KH, len, mx + nx * off, ROAD_Y + KH / 2, mz + nz * off, yaw, 1));
      }
      soilG.push(box(w - 0.38, 0.06, len, mx, ROAD_Y + KH - 0.06, mz, yaw));
      // clipped municipal bands (Street View): a low flowering band inside each kerb, a slightly
      // taller clipped green band down the middle of wider medians; no tall solid hedge
      const y0 = ROAD_Y + KH - 0.02;
      // mostly clipped green (Maxwell Rd median, pano BjAKQACcUylkwDxXtOouJg), flowering in some 25 m stretches
      const col = hash(Math.floor((mx + mz * 0.7) / 25) * 2.9 + 0.7) < 0.35 ? islandFlower(mx, mz, 0) : 3;
      const sd = mx * 2.3 + mz;
      const put = (r: ReturnType<typeof clippedBandSeg>) => {
        if (!r) return;
        shrubG.push(r.cards);
        coreG.push(r.core);
      };
      const inner = w - 0.4; // kerb face to kerb face
      if (hash(Math.floor((mx + mz) / 9) * 4.7 + 0.3) >= 0.04) {
        if (inner >= 1.9) {
          const bw = Math.min(0.75, inner * 0.3);
          for (const side of [-1, 1]) {
            const kx = side * (w / 2 - 0.2);
            put(clippedBandSeg(a.x + nx * kx, a.z + nz * kx, b.x + nx * kx, b.z + nz * kx, -side * nx, -side * nz, 0.06, bw, y0, 0.42, col, sd + side));
          }
          const kx = -(w / 2 - 0.2);
          put(clippedBandSeg(a.x + nx * kx, a.z + nz * kx, b.x + nx * kx, b.z + nz * kx, nx, nz, bw + 0.3, inner - bw - 0.3, y0, 0.58, 3, sd + 3));
        } else {
          const kx = -(w / 2 - 0.2);
          put(clippedBandSeg(a.x + nx * kx, a.z + nz * kx, b.x + nx * kx, b.z + nz * kx, nx, nz, 0.06, Math.max(0.36, inner - 0.06), y0, 0.45, col, sd));
        }
      }
    }
    // end caps (kerb noses)
    for (const e of [st[0], st[st.length - 1]]) {
      const yaw = Math.atan2(e.tx, e.tz);
      kerbG.push(box(e.w, KH, 0.2, e.x, ROAD_Y + KH / 2, e.z, yaw, 1));
    }
  }
  const add = (gs: THREE.BufferGeometry[], m: THREE.Material, cast: boolean) => {
    if (!gs.length) return;
    const g = mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)), false);
    gs.forEach((x) => x.dispose());
    if (!g) return;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.name = 'medianPlanter';
    scene.add(mesh);
  };
  add(kerbG, kerbMat, false);
  add(soilG, soilMat, false);
  add(coreG, new THREE.MeshStandardMaterial({ color: '#33482a', roughness: 1 }), false);
  add(shrubG, shrubMat, true);
}

// ---------------------------------------------------------------- trees + kerbside planting

// Per-street planting, from Street View along each road:
//  - royal / Manila palms in green-railed planter beds on the narrow shopfront footpaths of New
//    Bridge Rd, Neil Rd and Cecil St;
//  - no street trees at all on the shophouse (five-foot way) side of South Bridge Rd and along
//    Upper Cross St;
//  - elsewhere, wherever the footpath is wide (kerb to facade >= ~6 m), a dense waist-to-chest
//    high shrub belt along the kerb (mixed greens, red-leaf blocks, ixora), young staked trees in
//    it every 6-10 m, and mature trees of mixed species behind: rain tree, angsana, tembusu,
//    yellow flame, sea apple.
const PALM_STREETS = new Set(['New Bridge Road', 'Neil Road', 'Cecil Street']);
const NO_TREE_STREETS = new Set(['Upper Cross Street']);
/** minor streets that do have kerbside belts on Street View (car-park and HDB edges) */
const MINOR_PLANTED = new Set(['Spring Street', 'Kreta Ayer Road', 'Dickenson Hill Road']); // (Banda St: open coach-park tarmac, V105)
/** streets whose built side is continuous shophouse five-foot way: plant only where truly open */
const SHOPHOUSE_FRONT = new Set(['South Bridge Road', 'Upper Cross Street', 'New Bridge Road', 'Tanjong Pagar Road', 'Neil Road']);
// weighted mix: rain trees dominate Chinatown's main roads
const BIG: TreeSpecies[] = ['rain', 'angsana', 'rain', 'tembusu', 'flame', 'rain', 'seaapple', 'angsana'];
const FY = 0.12; // footpath level

// Planted-roof pedestrian pavilion on the island between New Bridge Rd and Eu Tong Sen St by
// People's Park (Street View V144): maroon columns, green fascia, rounded white planter roof with
// shrubs, small trees and cascading bougainvillea. Local frame: along New Bridge Rd from its
// (101, 374) node, offset towards Eu Tong Sen St.
const PAV = { ox: 101, oz: 374, ux: 0.646, uz: -0.763, s0: 12, s1: 45, o0: 7.4, o1: 14.6 };
export function inPavilion(x: number, z: number, pad = 0.6) {
  const dx = x - PAV.ox, dz = z - PAV.oz;
  const s = dx * PAV.ux + dz * PAV.uz, o = dx * PAV.uz * -1 + dz * PAV.ux;
  return s > PAV.s0 - pad && s < PAV.s1 + pad && o > PAV.o0 - pad && o < PAV.o1 + pad;
}

interface TreeSpot { x: number; z: number; s: number; sx: number; yaw: number; sp: TreeSpecies; v: number; grate: boolean }

let lawnMat: THREE.MeshStandardMaterial | null = null;
/** ambientCG grass (civ_grass_*), tinted per vertex for wear */
function lawnMaterial() {
  if (lawnMat) return lawnMat;
  const L = textureLoader;
  const map = L.load('/textures/pbr/civ_grass_diff.jpg');
  map.colorSpace = THREE.SRGBColorSpace;
  const nor = L.load('/textures/pbr/civ_grass_nor.jpg');
  for (const t of [map, nor]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  lawnMat = new THREE.MeshStandardMaterial({ map, normalMap: nor, normalScale: new THREE.Vector2(0.6, 0.6), vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  weatherGrass(lawnMat);
  return lawnMat;
}

/**
 * Shrub belt / verge filler: merges clumps into one mesh per material per 120 m cell, so the
 * belts cull per cell and cost a couple of draw calls per visible cell. Small, no shadows.
 */
class Planting {
  private cells = new Map<string, THREE.BufferGeometry[]>();
  private soil: THREE.BufferGeometry[] = [];
  private lawnPos: number[] = [];
  private lawnCol: number[] = [];
  mats: THREE.Material[];
  constructor() {
    this.mats = [
      leafCardMaterial('/textures/foliage/shrub_atlas.png', '#d6dcc8'),
      leafCardMaterial('/textures/foliage/shrubmix_atlas.png', '#d6dcc8'),
      new THREE.MeshStandardMaterial({ color: '#26361f', roughness: 1 }),
      leafCardMaterial('/textures/foliage/flowerbed_atlas.png', '#d8dccb'),
      new THREE.MeshStandardMaterial({ color: '#33482a', roughness: 1 }),
    ];
  }
  /** clipped bed band (see clippedBandSeg): leaf shell in the flowerbed material, core box in the dark core one */
  band(ax: number, az: number, bx: number, bz: number, nx: number, nz: number, o0: number, o1: number, h: number, tile: number, seed: number) {
    if (inPavilion((ax + bx) / 2 + nx * o0, (az + bz) / 2 + nz * o0)) return;
    const r = clippedBandSeg(ax, az, bx, bz, nx, nz, o0, o1, FY, h, tile, seed);
    if (!r) return;
    const cell = `${Math.floor(ax / 120)},${Math.floor(az / 120)}`;
    for (const [mi, g] of [[3, r.cards], [4, r.core]] as const) {
      let l = this.cells.get(`${mi}|${cell}`);
      if (!l) this.cells.set(`${mi}|${cell}`, (l = []));
      l.push(g);
    }
  }
  /** block types along a belt: 0 green, 1 ixora, 2 red-leaf, 3 variegated/dark */
  clump(x: number, z: number, r: number, h: number, seed: number, kind: number, yaw: number) {
    if (inPavilion(x, z)) return;
    const mi = kind >= 2 ? 1 : 0;
    const g = shrubClump(x, FY, z, r, h, seed, kind === 1 || kind === 2, yaw);
    const key = `${mi}|${Math.floor(x / 120)},${Math.floor(z / 120)}`;
    let l = this.cells.get(key);
    if (!l) this.cells.set(key, (l = []));
    l.push(g);
  }
  /** dark clipped-hedge core (box) along a belt segment, inset from the edges */
  core(ax: number, az: number, bx: number, bz: number, nx: number, nz: number, w: number, h: number) {
    const l = Math.hypot(bx - ax, bz - az) + 0.05;
    const g = new THREE.BoxGeometry(Math.max(0.3, w - 0.5), h, l).toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateY(Math.atan2(bx - ax, bz - az));
    g.translate((ax + bx) / 2 + nx * w / 2, FY + h / 2, (az + bz) / 2 + nz * w / 2);
    const key = `2|${Math.floor(ax / 120)},${Math.floor(az / 120)}`;
    let c = this.cells.get(key);
    if (!c) this.cells.set(key, (c = []));
    c.push(g);
  }
  /**
   * Grass verge strip between offsets o0..o1 from the kerb line a->b (normal n), split into
   * ~1.2 m columns so a vertex-colour pass can wear it: browner along the kerb and in patches.
   */
  lawn(ax: number, az: number, bx: number, bz: number, nx: number, nz: number, o0: number, o1: number) {
    if (o1 - o0 < 0.4) return;
    const y = PAVE_Y + 0.006;
    const cols = Math.max(1, Math.round((o1 - o0) / 1.2));
    const wear = (x: number, z: number, off: number) => {
      const n = hash(Math.floor(x / 2.3) * 3.1 + Math.floor(z / 2.3) * 7.7) * 0.6 + hash(Math.floor(x / 0.9) * 1.3 + Math.floor(z / 0.9) * 2.9) * 0.4;
      const edge = Math.max(0, 1 - (off - o0) / 0.8) * 0.5; // trampled kerb edge
      const w = Math.min(1, Math.max(0, (n - 0.62) * 2.2) + edge);
      // >1: the ambientCG grass map is dark in this light; worn patches go dry olive-brown
      return [1.5 + 0.15 * n + 0.25 * w, 1.6 + 0.1 * n - 0.2 * w, 1.15 - 0.45 * w];
    };
    for (let c = 0; c < cols; c++) {
      const f0 = o0 + ((o1 - o0) * c) / cols, f1 = o0 + ((o1 - o0) * (c + 1)) / cols;
      const P = [
        [ax + nx * f0, az + nz * f0, f0], [bx + nx * f0, bz + nz * f0, f0], [bx + nx * f1, bz + nz * f1, f1],
        [ax + nx * f0, az + nz * f0, f0], [bx + nx * f1, bz + nz * f1, f1], [ax + nx * f1, az + nz * f1, f1],
      ];
      for (const [x, z, off] of P) {
        this.lawnPos.push(x, y, z);
        this.lawnCol.push(...wear(x, z, off));
      }
    }
  }
  /** dark mulch/soil quad under a belt segment */
  bed(ax: number, az: number, bx: number, bz: number, nx: number, nz: number, w0: number, w1: number) {
    const g = new THREE.BufferGeometry();
    const y = PAVE_Y + 0.01;
    const p = [ax, y, az, bx, y, bz, bx + nx * w1, y, bz + nz * w1, ax, y, az, bx + nx * w1, y, bz + nz * w1, ax + nx * w0, y, az + nz * w0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    this.soil.push(g);
  }
  /** fill a polygon (e.g. a verge from STREETS) with a dense belt; returns young-tree spots */
  fillPoly(ring: [number, number][], seed = 0): [number, number][] {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of ring) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    const inside = (x: number, z: number) => {
      let c = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, zi] = ring[i], [xj, zj] = ring[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
      }
      return c;
    };
    const trees: [number, number][] = [];
    for (let x = minX + 0.35; x < maxX; x += 0.72)
      for (let z = minZ + 0.35; z < maxZ; z += 0.72) {
        const h = hash(x * 3.7 + z * 1.9 + seed);
        const px = x + (h - 0.5) * 0.35, pz = z + (hash(h * 31) - 0.5) * 0.35;
        if (!inside(px, pz)) continue;
        const kind = blockKind(px, pz, seed);
        this.clump(px, pz, 0.48 + h * 0.12, blockHeight(kind, px, pz) * (0.82 + hash(h * 7) * 0.36), h * 97, kind, h * 6.28);
      }
    for (let x = minX + 3; x < maxX - 2; x += 8)
      for (let z = minZ + 3; z < maxZ - 2; z += 8) {
        const h = hash(x * 1.3 + z * 2.9 + seed);
        const px = x + (h - 0.5) * 3, pz = z + (hash(h * 17) - 0.5) * 3;
        if (inside(px, pz) && inside(px + 1.5, pz) && inside(px - 1.5, pz) && inside(px, pz + 1.5) && inside(px, pz - 1.5)) trees.push([px, pz]);
      }
    return trees;
  }
  flush(scene: THREE.Object3D) {
    for (const [key, gs] of this.cells) {
      const mi = Number(key.split('|')[0]);
      const g = mergeGeometries(gs, false);
      gs.forEach((x) => x.dispose());
      if (!g) continue;
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mats[mi]);
      m.castShadow = false;
      m.receiveShadow = true;
      m.name = 'shrubBelt';
      scene.add(m);
      // merged in world space and never moved: no per-frame matrix work
      if ((scene as THREE.Scene).isScene) {
        m.updateMatrixWorld(true);
        m.matrixAutoUpdate = false;
        m.matrixWorldAutoUpdate = false;
      }
    }
    this.cells.clear();
    if (this.lawnPos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.lawnPos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.lawnCol, 3));
      const uv: number[] = [];
      for (let i = 0; i < this.lawnPos.length; i += 3) uv.push(this.lawnPos[i] / 2.5, this.lawnPos[i + 2] / 2.5);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const nrm = new Float32Array(this.lawnPos.length);
      for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, lawnMaterial());
      m.receiveShadow = true;
      m.name = 'vergeLawn';
      scene.add(m);
      this.lawnPos = [];
      this.lawnCol = [];
    }
    if (this.soil.length) {
      const g = mergeGeometries(this.soil, false);
      this.soil.forEach((x) => x.dispose());
      this.soil = [];
      if (g) {
        const m = new THREE.Mesh(
          g,
          new THREE.MeshStandardMaterial({ color: '#3a3026', roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
        );
        m.receiveShadow = true;
        m.name = 'shrubBeltSoil';
        scene.add(m);
      }
    }
  }
}

/**
 * Lawn and shrub-bed kerb islands, filled kerb to kerb inside their LTA kerb line (the kerb itself
 * is streetscape.ts's): a worn grass lawn (Telok Ayer St slip-road island, Street View heading
 * 297) or dense clipped municipal shrubs on dark soil (Maxwell Rd / Peck Seah St, heading 24).
 * The surveyed trees in them come from surveyTrees.ts.
 */
function buildIslandBeds(scene: THREE.Scene, islands: KerbIsland[]) {
  const beds = islands.filter((i) => i.bed === 'lawn' || i.bed === 'shrubs');
  if (!beds.length) return;
  const plant = new Planting();
  const lawnPos: number[] = [], lawnCol: number[] = [], soilPos: number[] = [];
  for (const isl of beds) {
    // inside the kerb stones (0.3 m tops; less on a narrow island)
    const contour = insetRing(isl.ring, Math.min(0.28, isl.w / 2 - 0.05)).map(([x, z]) => new THREE.Vector2(x, z));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    const lawn = isl.bed === 'lawn';
    const y = PAVE_Y + (lawn ? 0.006 : 0.01);
    for (const t of tris)
      for (const k of t) {
        const { x, y: z } = contour[k];
        if (lawn) {
          const n = hash(Math.floor(x / 2.3) * 3.1 + Math.floor(z / 2.3) * 7.7);
          lawnPos.push(x, y, z);
          lawnCol.push(1.5 + 0.15 * n, 1.6 + 0.1 * n, 1.15 - 0.1 * n);
        } else soilPos.push(x, y, z);
      }
    if (lawn) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of isl.ring) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    for (let x = minX + 0.3; x < maxX; x += 0.62)
      for (let z = minZ + 0.3; z < maxZ; z += 0.62) {
        const h = hash(x * 3.7 + z * 1.9);
        const px = x + (h - 0.5) * 0.3, pz = z + (hash(h * 31) - 0.5) * 0.3;
        if (!inRing(isl.ring, px, pz) || ringEdgeDist(isl.ring, px, pz) < 0.42) continue;
        const kind = h < 0.7 ? 0 : 3;
        plant.clump(px, pz, 0.42 + h * 0.1, 0.55 * (0.85 + hash(h * 7) * 0.3), h * 97, kind, h * 6.28);
      }
  }
  plant.flush(scene);
  const mesh = (pos: number[], m: THREE.Material, name: string, col?: number[]) => {
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const uv: number[] = [];
    for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / 2.5, pos[i + 2] / 2.5);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const nrm = new Float32Array(pos.length);
    for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.computeBoundingSphere();
    const m2 = new THREE.Mesh(g, m);
    m2.receiveShadow = true;
    m2.name = name;
    scene.add(m2);
  };
  mesh(lawnPos, lawnMaterial(), 'islandLawn', lawnCol);
  mesh(soilPos, new THREE.MeshStandardMaterial({ color: '#3a3026', roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 'islandSoil');
}

/** planting blocks 3-8 m long along a belt, as municipal belts are planted */
function blockKind(x: number, z: number, seed = 0) {
  // ~88% mid/dark green, occasional ixora and red-leaf patches (Street View belts)
  const b = hash(Math.floor((x + z * 0.7) / 5.5) * 13.1 + seed);
  return b < 0.5 ? 0 : b < 0.88 ? 3 : b < 0.94 ? 1 : 2;
}
function blockHeight(kind: number, x: number, z: number) {
  const b = hash(Math.floor((x * 0.7 + z) / 5.5) * 7.3);
  return [0.8, 0.7, 0.9, 0.85][kind] * (0.88 + b * 0.25);
}

/**
 * Flower colour of an island bed (flowerbed_atlas tile), from Street View: the South Bridge Rd
 * island before the Jinrikisha junction is pink and white (pano wEYk1F1YjzgIU3zEjPZ6EA), the
 * Spring St end island orange-red ixora (gk0PQTktfqkLXa7wdtGTTQ); elsewhere mostly ixora.
 */
function islandFlower(x: number, z: number, h: number) {
  if (x > 28 && x < 52 && z > -60 && z < -40) return h < 0.62 ? 0 : 1;
  if (x > 10 && x < 34 && z > -40 && z < -20) return 2;
  // the median from the bus stop by the spawn: clipped green with orange-red ixora (Street View, heading 313)
  if (x > -4 && x < 20 && z > -25 && z < 8) return 2;
  const b = hash(Math.floor((x + z * 0.7) / 25) * 5.9);
  return b < 0.55 ? 2 : b < 0.85 ? 0 : 1;
}
/** the two railed islands (streetFurniture RAILED_ISLANDS): their kerbs read as islands even where the probe ends on a building */
const nearRailedIsland = (x: number, z: number) => (x - 42) ** 2 + (z + 47.6) ** 2 < 14 * 14 || (x - 24.7) ** 2 + (z + 29.8) ** 2 < 11 * 11;
/** the New Bridge / Eu Tong Sen island at V063 keeps its low clipped edge with lawn behind */
const inV063 = (x: number, z: number) => x > 228 && x < 268 && z > 200 && z < 248;

/**
 * Island bed along one kerb segment a->b, as NParks maintains them (Street View J3/J6/J8/V003):
 * a continuous clipped ~0.45 m band of one flowering species along the kerb, the railing line
 * (~1.9 m in from the kerb face) left clear over ground cover, and a clipped ~0.6 m green band
 * behind it.
 */
function islandBed(P: Planting, a: { x: number; z: number; nx: number; nz: number }, b: { x: number; z: number }, half: number) {
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  if (hash(Math.floor((mx + mz) / 9) * 4.7 + 0.3) < 0.04) return; // the odd replanting gap
  // kerb band: one species / colour per island, clipped flat at ~0.45 m
  P.band(a.x, a.z, b.x, b.z, a.nx, a.nz, 0.22, Math.min(1.15, half - 0.2), 0.45, islandFlower(mx, mz, 0), mx * 3.1 + mz);
  // behind the railing line: a slightly taller clipped green band
  if (half >= 3.3) P.band(a.x, a.z, b.x, b.z, a.nx, a.nz, 2.25, Math.min(3.15, half - 0.25), 0.62, 3, mx * 1.7 + mz * 2.9);
}

/** island bed from a radial scan of the kerb around (cx, cz): one clipped kerb band (radial depth is not island width, so no inner band) */
function plantRadialIsland(P: Planting, o: GreeneryOpts, cx: number, cz: number) {
  const N = 96;
  const onCar = o.onCarriageway;
  const kerb: ({ x: number; z: number; ux: number; uz: number; r: number } | null)[] = [];
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
    let r = 0;
    while (r < 25 && !o.onCarriageway(cx + ux * r, cz + uz * r)) r += 0.1;
    kerb.push(r >= 25 || r < 1.2 || o.insideBuilding(cx + ux * (r - 0.6), cz + uz * (r - 0.6), 0.3) ? null : { x: cx + ux * r, z: cz + uz * r, ux, uz, r });
  }
  for (let k = 0; k < N; k++) {
    const a = kerb[k], b = kerb[(k + 1) % N];
    if (!a || !b || Math.hypot(b.x - a.x, b.z - a.z) > 2.0) continue;
    // band normal square to the kerb chord (not radial: on a long island the radial direction is
    // oblique to the kerb and the face cards would stand like louvres), pointing into the island
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    let nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    if (nx * (cx - a.x) + nz * (cz - a.z) < 0) {
      nx = -nx;
      nz = -nz;
    }
    const r = Math.min(a.r, b.r);
    const sd = (a.x * 0.37 + a.z) * 2.3;
    // narrow noses: pull the inner edge back until the whole band is on the island
    const onRoad = (d: number) => [a, b].some((p) => onCar(p.x + nx * d, p.z + nz * d)) || onCar((a.x + b.x) / 2 + nx * d, (a.z + b.z) / 2 + nz * d);
    let o1 = Math.min(1.35, r - 0.3);
    while (o1 > 0.85 && onRoad(o1 + 0.1)) o1 -= 0.1;
    if (o1 <= 0.85 || onRoad(0.5)) continue;
    P.band(a.x, a.z, b.x, b.z, nx, nz, 0.5, o1, 0.45, islandFlower(a.x, a.z, 0), sd);
  }
}

/** railed planter bed (palm streets): green tubular railing round a soil bed with low shrubs */
function railedBed(rail: THREE.BufferGeometry[], P: Planting, ax: number, az: number, tx: number, tz: number, nx: number, nz: number, len: number, w: number) {
  const yaw = Math.atan2(tx, tz);
  const put = (gw: number, gh: number, gd: number, x: number, y: number, z: number, along: boolean) => {
    const g = new THREE.BoxGeometry(gw, gh, gd).toNonIndexed();
    g.rotateY(along ? yaw : yaw + Math.PI / 2);
    g.translate(x, y, z);
    rail.push(g);
  };
  const H = 0.75;
  // long sides (kerb side and footpath side), posts every ~1.6 m
  for (const off of [0.1, w - 0.1]) {
    const cx = ax + tx * len / 2 + nx * off, cz = az + tz * len / 2 + nz * off;
    put(0.05, 0.05, len, cx, FY + H, cz, true);
    put(0.03, 0.03, len, cx, FY + H * 0.45, cz, true);
    const n = Math.max(2, Math.round(len / 1.6));
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * len;
      put(0.05, H, 0.05, ax + tx * t + nx * off, FY + H / 2, az + tz * t + nz * off, true);
    }
  }
  for (const t of [0, len]) {
    const cx = ax + tx * t + nx * w / 2, cz = az + tz * t + nz * w / 2;
    put(0.05, 0.05, w - 0.2, cx, FY + H, cz, false);
    put(0.03, 0.03, w - 0.2, cx, FY + H * 0.45, cz, false);
  }
  P.bed(ax, az, ax + tx * len, az + tz * len, nx, nz, w, w);
  for (let t = 0.4; t < len - 0.3; t += 0.6)
    for (let k = 0; k < Math.max(1, Math.round((w - 0.3) / 0.65)); k++) {
      const off = 0.4 + k * 0.65;
      if (off > w - 0.3) break;
      const x = ax + tx * t + nx * off, z = az + tz * t + nz * off;
      const h = hash(x * 2.1 + z * 3.3);
      P.clump(x, z, 0.38 + h * 0.08, 0.55 + h * 0.3, h * 71, h < 0.3 ? 1 : h < 0.5 ? 2 : 0, h * 6.28);
    }
}

function buildTrees(scene: THREE.Scene, o: GreeneryOpts, trunks: [number, number][]) {
  const car = o.roads.filter((r) => r.k !== 'pedestrian' && r.p.length >= 2);
  const placed: TreeSpot[] = [];
  const palms: [number, number, number][] = [];
  const near = (x: number, z: number, r: number, pts: [number, number][]) => pts.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < r * r);
  const P = new Planting();
  const rail: THREE.BufferGeometry[] = [];
  const PROBES = [2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.5, 10, 12, 14];
  const STEP = 1.5;

  for (const r of car) {
    const main = r.k === 'primary' || r.k === 'secondary' || r.k === 'trunk';
    const name = r.n ?? '';
    if (NO_TREE_STREETS.has(name) || (!main && !MINOR_PLANTED.has(name))) continue;
    const palmSt = PALM_STREETS.has(name);
    for (const side of [-1, 1]) {
      // kerbside profile: clearance from the kerb to the first facade (or other carriageway)
      const prof: { x: number; z: number; tx: number; tz: number; nx: number; nz: number; clear: number; ok: boolean; isl: boolean }[] = [];
      for (const s of walk(r.p, STEP, 0.75)) {
        const nx = -s.tz * side, nz = s.tx * side;
        const kx = s.x + nx * (r.w / 2 + 0.3), kz = s.z + nz * (r.w / 2 + 0.3);
        let ok = Math.hypot(kx, kz) < o.radius;
        // on the footpath, not in a junction mouth / side street / driveway
        if (ok)
          for (const [dx, dz] of [[0, 0], [nx * 1.0, nz * 1.0], [s.tx * 4 + nx * 0.8, s.tz * 4 + nz * 0.8], [-s.tx * 4 + nx * 0.8, -s.tz * 4 + nz * 0.8]])
            if (o.onCarriageway(kx + dx, kz + dz)) ok = false;
        let clear = 0;
        let isl = false; // verge ends at another carriageway: a traffic island / median
        if (ok) {
          clear = 16;
          for (const d of PROBES) {
            const road = o.onCarriageway(kx + nx * d, kz + nz * d);
            if (road || o.insideBuilding(kx + nx * d, kz + nz * d, 0)) {
              clear = d - 0.5;
              isl = road;
              break;
            }
          }
        }
        if (ok && (near(kx, kz, 12, o.busStops) || onOpenFrontage(kx + nx, kz + nz))) ok = false;
        prof.push({ x: kx, z: kz, tx: s.tx, tz: s.tz, nx, nz, clear, ok, isl });
      }
      // runs of plantable kerb
      const minClear = palmSt ? 4.2 : SHOPHOUSE_FRONT.has(name) ? 7.0 : main ? 5.8 : 8.0;
      let run: typeof prof = [];
      const flushRun = () => {
        if (run.length * STEP >= 6) plantRun(run, name, palmSt, main);
        run = [];
      };
      for (const p of prof) {
        if (p.ok && p.clear >= minClear) run.push(p);
        else flushRun();
      }
      flushRun();
    }
  }

  function plantRun(run: { x: number; z: number; tx: number; tz: number; nx: number; nz: number; clear: number; isl: boolean }[], name: string, palmSt: boolean, main: boolean) {
    const len = run.length * STEP;
    const mid = run[run.length >> 1];
    // New Bridge Rd by People's Park Complex: railing-lined median and bare kerb, no planting
    if (name === 'New Bridge Road' && mid.x < 225 && mid.z > 240) return;
    // the palm beds are on the southern (Chinatown Point / Tung On) stretch of New Bridge Rd
    if (name === 'New Bridge Road' && mid.x < 225) palmSt = false;
    // islands between two carriageways (e.g. New Bridge Rd / Eu Tong Sen St, V063) are lawn with
    // a kerb hedge and broadleaf trees; the palm beds belong to the shopfront footpaths
    const island = run.filter((p) => p.isl).length > run.length / 2;
    if (island) palmSt = false;
    if (palmSt && name === 'Cecil Street') {
      // Cecil St: royal palms and young trees on a grass verge along the kerb (Street View V100)
      const vw = Math.min(2.6, Math.max(1.4, Math.min(...run.map((p) => p.clear)) - 3.0));
      for (let i = 0; i < run.length - 1; i++) {
        const a = run[i], b = run[i + 1];
        P.lawn(a.x, a.z, b.x, b.z, a.nx, a.nz, 0.05, vw);
        // low shrub clumps along the back of the verge, with gaps (V100)
        const l = Math.hypot(b.x - a.x, b.z - a.z);
        for (let t = 0.3; t < l; t += 0.7) {
          const x = a.x + (b.x - a.x) * (t / l) + a.nx * (vw - 0.45), z = a.z + (b.z - a.z) * (t / l) + a.nz * (vw - 0.45);
          const h = hash(x * 2.3 + z * 1.1);
          if (hash(Math.floor((x + z) / 6) * 3.7) < 0.3) continue;
          P.clump(x, z, 0.42, 0.6 + h * 0.25, h * 77, h < 0.1 ? 1 : 0, h * 6.28);
        }
      }
      for (let i = 3; i < run.length - 2; i += 6) {
        const p = run[i];
        const x = p.x + p.nx * vw * 0.5, z = p.z + p.nz * vw * 0.5;
        if (near(x, z, 6, o.avoid)) continue;
        palms.push([x, z, 1.2 + hash(x + z) * 0.35]);
        trunks.push([x, z]);
        // a young tree between each pair of palms
        const q = run[Math.min(run.length - 1, i + 3)];
        const yx = q.x + q.nx * vw * 0.5, yz = q.z + q.nz * vw * 0.5;
        if (i + 3 < run.length - 1 && !o.insideBuilding(yx, yz, 1.5)) placed.push({ x: yx, z: yz, s: 0.9 + hash(yx) * 0.2, sx: 1, yaw: hash(yz) * 6.28, sp: 'young', v: i % 2, grate: false });
      }
      return;
    }
    if (palmSt && run.filter((p) => p.clear < 12).length > run.length * 0.6) {
      // palm street with a shopfront footpath: railed beds ~6-9 m long, a palm in each
      const bedW = 1.3;
      for (let i = 0; i + 4 < run.length; i += 7) {
        const a = run[i], b = run[Math.min(run.length - 1, i + 5)];
        const l = Math.hypot(b.x - a.x, b.z - a.z);
        if (l < 4) continue;
        const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
        railedBed(rail, P, a.x, a.z, tx, tz, a.nx, a.nz, l, bedW);
        const mx = a.x + tx * l / 2 + a.nx * bedW / 2, mz = a.z + tz * l / 2 + a.nz * bedW / 2;
        if (!near(mx, mz, 6, o.avoid)) {
          palms.push([mx, mz, 1.15 + hash(mx + mz) * 0.35]);
          trunks.push([mx, mz]);
        }
      }
      return;
    }
    // shrub belt along the kerb, width from the clearance (leave >= ~3 m of footpath)
    const maxW = main ? (len > 30 && run.some((p) => p.clear >= 12) ? 3.6 : 2.4) : 1.8;
    // dense kerb hedge, then grass behind it (islands: a narrower hedge, lawn to the middle)
    const ws = run.map((p) => (p.isl ? THREE.MathUtils.clamp(p.clear * 0.5 - 2.4, 0, 1.6) : THREE.MathUtils.clamp(p.clear - 3.4, 0, maxW)));
    // layered island beds (not the V063 island): bed across the kerb band, lawn as ground cover behind
    const layered = (p: { x: number; z: number; isl: boolean }) => (p.isl && !inV063(p.x, p.z)) || nearRailedIsland(p.x, p.z);
    if (main)
      for (let i = 0; i < run.length - 1; i++) {
        const a = run[i], b = run[i + 1];
        const c = Math.min(a.clear, b.clear);
        // the island's far half is planted from the other carriageway's kerb
        const back = a.isl ? c * 0.5 : c - 2.8;
        const front = layered(a) ? 0.05 : Math.max(0.05, Math.max(ws[i], ws[i + 1]) - 0.1);
        if (back - front < 1.0 || (!a.isl && c < 8)) continue;
        if (inPavilion(a.x + a.nx * front, a.z + a.nz * front, 2) || inPavilion(a.x + a.nx * back, a.z + a.nz * back, 2)) continue;
        P.lawn(a.x, a.z, b.x, b.z, a.nx, a.nz, Math.max(0.05, front), back);
      }
    let along = 0;
    for (let i = 0; i < run.length - 1; i++) {
      const a = run[i], b = run[i + 1];
      if (layered(a) && layered(b)) {
        const half = Math.min(a.clear, b.clear) * 0.5;
        if (half >= 1.0) islandBed(P, a, b, half);
        continue;
      }
      const w0 = ws[i], w1 = ws[i + 1];
      if (w0 < 0.9 || w1 < 0.9) continue;
      P.bed(a.x, a.z, b.x, b.z, a.nx, a.nz, w0, w1);
      P.core(a.x, a.z, b.x, b.z, a.nx, a.nz, Math.min(w0, w1), 0.5 + hash(a.x * 0.3 + a.z) * 0.08);
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      for (along = along % 0.62; along < l; along += 0.62) {
        const t = along / l;
        const x0 = a.x + (b.x - a.x) * t, z0 = a.z + (b.z - a.z) * t;
        const w = w0 + (w1 - w0) * t;
        const rows = Math.max(1, Math.round(w / 0.7));
        for (let k = 0; k < rows; k++) {
          const off = (k + 0.5) * (w / rows);
          const h = hash(x0 * 3.1 + z0 * 1.7 + k * 5.3);
          const x = x0 + a.nx * off + (h - 0.5) * 0.25, z = z0 + a.nz * off + (hash(h * 9) - 0.5) * 0.25;
          const kind = blockKind(x0, z0, k > rows / 2 ? 3.3 : 0);
          // clipped kerb row ~0.6-0.9 m, taller shrubs only further back
          const hh = blockHeight(kind, x0, z0) * (0.9 + hash(h * 13) * 0.18) * (k === 0 ? 0.92 : 1 + 0.22 * k) * (a.isl && inV063(a.x, a.z) ? 0.65 : 1); // the New Bridge / Eu Tong Sen island at V063: low clipped edge, lawn behind
          P.clump(x, z, 0.45 + h * 0.12, hh, h * 97 + k, kind, h * 6.28);
        }
      }
      along -= l;
    }
    // trees: young staked trees in the belt every 6-10 m, mature trees behind where it's wide
    let next = 2 + hash(run[0].x + run[0].z) * 3;
    let walked = 0;
    const runSp = BIG[Math.floor(hash(Math.round(run[0].x / 40) * 7.7 + Math.round(run[0].z / 40) * 3.1) * BIG.length)];
    for (let i = 0; i < run.length; i++) {
      walked += STEP;
      if (walked < next) continue;
      const p = run[i];
      const w = ws[i];
      const h = hash(p.x * 0.37 + p.z * 1.13);
      next = walked + 6 + h * 4;
      // mature tree where the footpath behind the belt is deep enough for its crown
      const deep = (p.isl ? p.clear >= 7 : p.clear >= 9.5) && main;
      let sp: TreeSpecies;
      let off: number;
      // Eu Tong Sen St: big spreading rain trees over a grass-and-shrub bed (Street View)
      const rainSt = name === 'Eu Tong Sen Street';
      if (deep && hash(h * 5.1) < (rainSt ? 0.85 : island ? 0.6 : 0.55)) {
        sp = rainSt ? 'rain' : island ? (hash(h * 2.2) < 0.5 ? 'angsana' : 'seaapple') : hash(h * 3.3) < 0.6 ? runSp : BIG[Math.floor(hash(h * 8.8) * BIG.length)];
        off = p.isl ? Math.max(w + 1.2, p.clear * 0.5 - 0.5) : Math.min(p.clear - 2.5, w + 1.6);
        next = walked + 11 + h * 5;
      } else if (layered(p)) {
        if (p.clear * 0.5 < 3.2) continue;
        sp = 'young';
        off = 2.6 + h * 0.4;
      } else if (w >= 0.9) {
        sp = 'young';
        off = w * (0.4 + h * 0.2);
      } else continue;
      const x = p.x + p.nx * off, z = p.z + p.nz * off;
      // People's Park Complex frontage: only a low hedge behind the railing, no trees (Street View)
      if (x > 95 && x < 205 && z > 295 && z < 375) continue;
      if (near(x, z, sp === 'young' ? 4 : 8, o.avoid)) continue;
      if (o.insideBuilding(x, z, sp === 'young' ? 1.5 : 3)) continue;
      if (placed.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < (sp === 'young' ? 4.5 : 8) ** 2)) continue;
      const { R } = speciesSize(sp);
      // crown width from the clearance to the nearest facade
      let clear = 1.5;
      for (const c of [2.5, 3.5, 4.5, 5.5, 7]) if (!o.insideBuilding(x, z, c)) clear = c;
      placed.push({ x, z, s: 0.85 + h * 0.3, sx: Math.min(1.1, Math.max(0.55, (clear + 1.2) / R)), yaw: h * 6.28, sp, v: Math.floor(hash(h * 91) * 2), grate: sp !== 'young' });
    }
  }

  // the small railed island at the Spring St end (pano gk0PQTktfqkLXa7wdtGTTQ): no kerb run reaches
  // it, so plant it from a radial scan of its kerb, as streetFurniture places the railing
  plantRadialIsland(P, o, 24.7, -29.8);

  // Inside the NParks survey window the real trees are planted from the inventory (surveyTrees.ts):
  // the guessed ones here give way, the beds, lawns and railings stay.
  const keepTrees = placed.filter((p) => !surveyCovers(p.x, p.z));
  const keepPalms = palms.filter(([x, z]) => !surveyCovers(x, z));
  const keepTrunks = trunks.filter(([x, z]) => !surveyCovers(x, z));
  placed.splice(0, placed.length, ...keepTrees);
  palms.splice(0, palms.length, ...keepPalms);
  trunks.splice(0, trunks.length, ...keepTrunks);
  P.flush(scene);
  if (rail.length) {
    const g = mergeGeometries(rail, false);
    rail.forEach((x) => x.dispose());
    if (g) {
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#2b5a3a', roughness: 0.45, metalness: 0.35 }));
      m.castShadow = true;
      m.receiveShadow = true;
      m.name = 'planterRails';
      scene.add(m);
    }
  }
  if (palms.length) addPalms(scene, palms, FY, 'streetPalms');
  if (!placed.length) return;
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const species = [...new Set(placed.map((p) => p.sp))];
  for (const sp of species) {
    const atl = SPECIES_ATLAS[sp];
    const leafMat = leafCardMaterial(atl.url, atl.tint);
    const nVar = sp === 'young' || sp === 'rain' ? 2 : 1;
    for (let v = 0; v < nVar; v++) {
      const list = placed.filter((p) => p.sp === sp && p.v % nVar === v);
      if (!list.length) continue;
      const geo = buildSpeciesTree(3 + v * 17 + ['rain', 'angsana', 'tembusu', 'flame', 'seaapple', 'young'].indexOf(sp) * 5, sp);
      const parts: [THREE.BufferGeometry, THREE.Material][] = [
        [geo.bark, o.barkMat],
        [geo.leaves, leafMat],
      ];
      for (const [g, m] of parts) {
        const im = new THREE.InstancedMesh(g, m, list.length);
        list.forEach((p, i) => {
          q.setFromAxisAngle(up, p.yaw);
          mat.compose(new THREE.Vector3(p.x, FY, p.z), q, new THREE.Vector3(p.s * p.sx, p.s, p.s * p.sx));
          im.setMatrixAt(i, mat);
        });
        im.castShadow = true;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        im.name = 'roadsideTrees';
        scene.add(im);
      }
    }
  }
  for (const p of placed) trunks.push([p.x, p.z]);
  const gr = placed.filter((p) => p.grate);
  if (gr.length) {
    const grateMat = new THREE.MeshStandardMaterial({
      map: canvasTex(64, 64, (ctx) => {
        ctx.fillStyle = '#9a958c';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#2a2826';
        ctx.fillRect(6, 6, 52, 52);
        ctx.fillStyle = '#4a4540';
        for (let i = 10; i < 56; i += 6) ctx.fillRect(i, 8, 2, 48);
        ctx.fillStyle = '#1e1b18';
        ctx.beginPath();
        ctx.arc(32, 32, 9, 0, Math.PI * 2);
        ctx.fill();
      }),
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const grate = new THREE.PlaneGeometry(1.5, 1.5);
    grate.rotateX(-Math.PI / 2);
    const gi = new THREE.InstancedMesh(grate, grateMat, gr.length);
    gr.forEach((p, i) => {
      mat.makeRotationY(p.yaw);
      mat.setPosition(p.x, FY + 0.005, p.z);
      gi.setMatrixAt(i, mat);
    });
    gi.receiveShadow = true;
    gi.computeBoundingSphere();
    gi.name = 'treeGrates';
    scene.add(gi);
  }
}

/**
 * Planting for verge / island polygons defined elsewhere (STREETS): dense mixed shrub belt over
 * the whole polygon, with young trees about every 8 m. Returns the tree trunk positions.
 */
export function plantVerges(scene: THREE.Object3D, polys: [number, number][][], barkMat: THREE.Material): [number, number][] {
  const P = new Planting();
  const spots: [number, number][] = [];
  polys.forEach((ring, i) => spots.push(...P.fillPoly(ring, i * 1.37)));
  P.flush(scene);
  if (spots.length) {
    const atl = SPECIES_ATLAS.young;
    const leafMat = leafCardMaterial(atl.url, atl.tint);
    const geo = buildSpeciesTree(41, 'young');
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (const [g, m] of [[geo.bark, barkMat], [geo.leaves, leafMat]] as [THREE.BufferGeometry, THREE.Material][]) {
      const im = new THREE.InstancedMesh(g, m, spots.length);
      spots.forEach(([x, z], k) => {
        const h = hash(x * 0.37 + z * 1.13);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h * 6.28);
        im.setMatrixAt(k, mat.compose(new THREE.Vector3(x, FY, z), q, new THREE.Vector3(0.85 + h * 0.3, 0.85 + h * 0.3, 0.85 + h * 0.3)));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = 'vergeTrees';
      scene.add(im);
    }
  }
  return spots;
}

/** The planted-roof pavilion at People's Park (see PAV): one vertex-coloured mesh + roof planting. */
function buildPavilion(scene: THREE.Scene, trunks: [number, number][], barkMat: THREE.Material) {
  const nx = -PAV.uz, nz = PAV.ux;
  const W = (s: number, o: number): [number, number] => [PAV.ox + PAV.ux * s + nx * o, PAV.oz + PAV.uz * s + nz * o];
  const yaw = Math.atan2(PAV.ux, PAV.uz);
  const parts: THREE.BufferGeometry[] = [];
  const col = new THREE.Color();
  const tint = (g: THREE.BufferGeometry, c: string) => {
    col.set(c);
    const n = g.attributes.position.count;
    const ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) ca.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  // box spanning s0..s1 along and o0..o1 across, y0..y1
  const slab = (s0: number, s1: number, o0: number, o1: number, y0: number, y1: number, c: string) => {
    const g = new THREE.BoxGeometry(o1 - o0, y1 - y0, s1 - s0).toNonIndexed();
    g.rotateY(yaw);
    const [x, z] = W((s0 + s1) / 2, (o0 + o1) / 2);
    g.translate(x, (y0 + y1) / 2, z);
    tint(g, c);
  };
  const { s0, s1, o0, o1 } = PAV;
  const Y = PAVE_Y;
  const MAROON = '#74222a', GREEN = '#1d6a55', WHITE = '#e6e4dc';
  // columns, two rows
  for (let s = s0 + 1.6; s <= s1 - 1.5; s += 4.8)
    for (const o of [o0 + 1.0, o1 - 1.0]) {
      const [x, z] = W(s, o);
      const g = new THREE.CylinderGeometry(0.3, 0.32, 3.05, 14).toNonIndexed();
      g.translate(x, Y + 1.52, z);
      tint(g, MAROON);
      trunks.push([x, z]);
    }
  // green fascia beams round the edge, white soffit slab, white planter walls with rounded lips
  slab(s0, s1, o0, o0 + 0.35, Y + 3.0, Y + 3.55, GREEN);
  slab(s0, s1, o1 - 0.35, o1, Y + 3.0, Y + 3.55, GREEN);
  slab(s0, s0 + 0.35, o0, o1, Y + 3.0, Y + 3.55, GREEN);
  slab(s1 - 0.35, s1, o0, o1, Y + 3.0, Y + 3.55, GREEN);
  slab(s0, s1, o0 + 0.35, o1 - 0.35, Y + 3.35, Y + 3.55, WHITE);
  slab(s0, s1, o0 + 0.2, o1 - 0.2, Y + 3.55, Y + 3.75, WHITE);
  slab(s0, s1, o0 + 0.3, o1 - 0.3, Y + 3.75, Y + 4.25, '#d9d6cc');
  slab(s0 + 0.3, s1 - 0.3, o0 + 0.5, o1 - 0.5, Y + 4.25, Y + 4.32, '#3b3026');
  const L = s1 - s0;
  for (const o of [o0 + 0.42, o1 - 0.42]) {
    const g = new THREE.CylinderGeometry(0.42, 0.42, L, 16, 1).toNonIndexed();
    g.rotateX(Math.PI / 2);
    g.rotateY(yaw);
    const [x, z] = W((s0 + s1) / 2, o);
    g.translate(x, Y + 4.0, z);
    tint(g, WHITE);
  }
  for (const s of [s0 + 0.42, s1 - 0.42]) {
    const g = new THREE.CylinderGeometry(0.42, 0.42, o1 - o0 - 0.4, 16, 1).toNonIndexed();
    g.rotateZ(Math.PI / 2);
    g.rotateY(yaw);
    const [x, z] = W(s, (o0 + o1) / 2);
    g.translate(x, Y + 4.0, z);
    tint(g, WHITE);
  }
  const mg = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (mg) {
    const m = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = 'parkPavilion';
    scene.add(m);
  }
  // roof garden: shrubs over the whole bed, a few small trees, bougainvillea mounding over the
  // long edges and cascading down the rounded lips
  const top = Y + 4.3;
  const shrubs: THREE.BufferGeometry[] = [];
  const boug: THREE.BufferGeometry[] = [];
  for (let s = s0 + 0.9; s < s1 - 0.6; s += 0.85)
    for (let o = o0 + 1.0; o < o1 - 0.8; o += 0.9) {
      const h = hash(s * 3.1 + o * 7.3);
      const [x, z] = W(s + (h - 0.5) * 0.3, o);
      shrubs.push(shrubClump(x, top, z, 0.5, 0.7 + h * 0.6, h * 91, h < 0.1, h * 6.28));
    }
  for (const [o, out] of [[o0 + 0.45, -1], [o1 - 0.45, 1]] as [number, number][]) {
    for (let s = s0 + 0.6; s < s1 - 0.5; s += 0.7) {
      const h = hash(s * 5.7 + o * 1.3);
      if (h < 0.35) continue; // gaps between plants, as on the real roof
      const [x, z] = W(s, o);
      const centre = new THREE.Vector3(x, top, z);
      const sc = new THREE.Vector3(1.2, 1.0, 1.2);
      const sh = () => 0.85;
      // mound on top
      boug.push(leafCard(new THREE.Vector3(x, top - 0.1, z), new THREE.Vector3(nx * out * 0.4, 1, nz * out * 0.4), 1.3 + h * 0.6, h * 6.28, Math.floor(h * 40) % 4, centre, sc, sh));
      // cascade over the lip: card hangs outward and down
      if (h > 0.5) {
        const lip = new THREE.Vector3(x + nx * out * 0.5, top + 0.05, z + nz * out * 0.5);
        const dn = new THREE.Vector3(nx * out * 0.35, -1, nz * out * 0.35);
        boug.push(leafCard(lip, dn, 1.4 + h * 0.9, h * 3.1, Math.floor(h * 17) % 4, centre, sc, sh));
      }
    }
  }
  const addM = (gs: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
    if (!gs.length) return;
    const g = mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)), false);
    gs.forEach((x) => x.dispose());
    if (!g) return;
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.name = name;
    scene.add(m);
  };
  addM(shrubs, leafCardMaterial('/textures/foliage/shrub_atlas.png', '#c8cfba'), 'pavilionShrubs');
  addM(boug, leafCardMaterial('/textures/foliage/bougainvillea_atlas.png'), 'pavilionBougainvillea');
  // small trees in the roof bed
  const tg = buildSpeciesTree(71, 'seaapple');
  const mat4 = new THREE.Matrix4();
  const spots = [[s0 + 5, (o0 + o1) / 2 - 1], [s0 + 14, (o0 + o1) / 2 + 1.2], [s0 + 24, (o0 + o1) / 2 - 0.6]];
  for (const [g, m] of [[tg.bark, barkMat], [tg.leaves, leafCardMaterial(SPECIES_ATLAS.seaapple.url, SPECIES_ATLAS.seaapple.tint)]] as [THREE.BufferGeometry, THREE.Material][]) {
    const im = new THREE.InstancedMesh(g, m, spots.length);
    spots.forEach(([s, o], i) => {
      const [x, z] = W(s, o);
      im.setMatrixAt(i, mat4.compose(new THREE.Vector3(x, top, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 2.1), new THREE.Vector3(0.62, 0.62, 0.62)));
    });
    im.castShadow = true;
    im.computeBoundingSphere();
    im.name = 'pavilionTrees';
    scene.add(im);
  }
}

// ---------------------------------------------------------------- car-park verges

/**
 * Planting on the 3.5 m unpaved verge STREETS leaves between each surface car park and its road
 * (streetscape.ts SURFACE_CAR_PARKS), per official Street View:
 *  - Duxton Hill (V025 / V038): big rain trees whose crowns overhang the bays, a clipped hedge with
 *    red-leaf shrubs, a green steel fence along the road;
 *  - Erskine Rd: lawn, a hedge and young broadleaf trees; Amoy St: lawn, low hedge, a few trees;
 *  - Peck Seah St: lawn under tall angsanas, no hedge; Neil Rd (unverified): lawn and a low hedge.
 *  - Spring St is already planted by the kerbside belts.
 */
const CAR_PARK_VERGE: ({ tree: TreeSpecies | null; every: number; hedge: number; red: number; fence: boolean } | null)[] = [
  { tree: 'rain', every: 11, hedge: 1.0, red: 0.3, fence: true }, // Duxton Hill
  null, // Spring St
  { tree: null, every: 0, hedge: 0.7, red: 0, fence: false }, // Neil Rd
  { tree: 'angsana', every: 14, hedge: 0.6, red: 0, fence: false }, // Amoy St
  { tree: 'seaapple', every: 9, hedge: 0.95, red: 0.1, fence: false }, // Erskine Rd
  { tree: 'angsana', every: 12, hedge: 0, red: 0, fence: false }, // Peck Seah St
];

function buildCarParkVerges(scene: THREE.Scene, o: GreeneryOpts, trunks: [number, number][]) {
  const P = new Planting();
  const fence: THREE.BufferGeometry[] = [];
  const trees: TreeSpot[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, yaw: number) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.rotateY(yaw);
    g.translate(x, y, z);
    fence.push(g);
  };
  SURFACE_CAR_PARKS.forEach((poly, pi) => {
    const cfg = CAR_PARK_VERGE[pi];
    if (!cfg) return;
    const inside = (x: number, z: number) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i], [xj, zj] = poly[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
      }
      return c;
    };
    let treeAcc = cfg.every * 0.5;
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 3) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      let nx = -tz, nz = tx;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (!inside(mx + nx * 0.8, mz + nz * 0.8)) {
        nx = -nx;
        nz = -nz;
      }
      const yaw = Math.atan2(tx, tz);
      const STEP = 1.0;
      for (let d = 0.5; d < L - 0.5; d += STEP) {
        const x = ax + tx * d, z = az + tz * d;
        // road-facing edges only: a carriageway within 7 m outside the lot
        let road = false;
        for (const k of [0.5, 2, 3.5, 5, 7]) if (o.onCarriageway(x - nx * k, z - nz * k)) road = true;
        if (!road || o.onCarriageway(x + nx * 0.4, z + nz * 0.4)) continue;
        if (o.insideBuilding(x + nx * 1.7, z + nz * 1.7, 0.3)) continue;
        const x1 = x + tx * STEP, z1 = z + tz * STEP;
        P.lawn(x, z, x1, z1, nx, nz, 0.1, 3.3);
        const h = hash(x * 1.7 + z * 2.3);
        if (cfg.hedge > 0)
          for (const [off, f] of [[0.55, 0.9], [1.15, 1.0]] as [number, number][]) {
            for (const t of [0, 0.5]) {
              const cx = x + tx * t + nx * off, cz = z + tz * t + nz * off;
              const hh = hash(cx * 3.1 + cz * 5.7);
              const red = hash(Math.floor((cx + cz) / 3.5) * 9.1 + pi) < cfg.red;
              P.clump(cx, cz, 0.42, cfg.hedge * f * (0.9 + hh * 0.2), hh * 91, red ? 2 : hh < 0.5 ? 0 : 3, hh * 6.28);
            }
          }
        if (cfg.fence) {
          // green steel fence on the road edge: posts every 2 m, top and bottom rails
          const fx = x + nx * 0.15, fz = z + nz * 0.15;
          if (Math.round(d) % 2 === 0) box(0.05, 1.1, 0.05, fx, PAVE_Y + 0.55, fz, yaw);
          box(0.03, 0.04, STEP + 0.02, fx + tx * STEP * 0.5, PAVE_Y + 1.08, fz + tz * STEP * 0.5, yaw);
          box(0.03, 0.04, STEP + 0.02, fx + tx * STEP * 0.5, PAVE_Y + 0.15, fz + tz * STEP * 0.5, yaw);
          for (let k = 0; k < 5; k++) box(0.012, 0.92, 0.012, fx + tx * (k * 0.2), PAVE_Y + 0.6, fz + tz * (k * 0.2), yaw);
        }
        if (cfg.tree) {
          treeAcc += STEP;
          if (treeAcc >= cfg.every) {
            treeAcc = 0;
            const px = x + nx * 2.4, pz = z + nz * 2.4;
            if (!o.insideBuilding(px, pz, 2) && !trees.some((q) => (q.x - px) ** 2 + (q.z - pz) ** 2 < 36)) {
              // crowns may overhang the parking bays (no width clamp on the car-park side)
              trees.push({ x: px, z: pz, s: 0.9 + h * 0.25, sx: 1, yaw: h * 6.28, sp: cfg.tree, v: Math.floor(h * 2), grate: false });
            }
          }
        }
      }
    }
  });
  P.flush(scene);
  if (fence.length) {
    const g = mergeGeometries(fence, false);
    fence.forEach((f) => f.dispose());
    if (g) {
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#1f4a30', roughness: 0.5, metalness: 0.4 }));
      m.castShadow = true;
      m.receiveShadow = true;
      m.name = 'carParkFence';
      scene.add(m);
    }
  }
  trees.splice(0, trees.length, ...trees.filter((t) => !surveyCovers(t.x, t.z))); // survey trees replace these
  if (!trees.length) return;
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (const sp of [...new Set(trees.map((t) => t.sp))]) {
    const list = trees.filter((t) => t.sp === sp);
    const geo = buildSpeciesTree(sp === 'rain' ? 23 : 47, sp);
    const atl = SPECIES_ATLAS[sp];
    for (const [g, m] of [[geo.bark, o.barkMat], [geo.leaves, leafCardMaterial(atl.url, atl.tint)]] as [THREE.BufferGeometry, THREE.Material][]) {
      const im = new THREE.InstancedMesh(g, m, list.length);
      list.forEach((p, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
        im.setMatrixAt(i, mat.compose(new THREE.Vector3(p.x, FY, p.z), q, new THREE.Vector3(p.s, p.s, p.s)));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = 'carParkTrees';
      scene.add(im);
    }
  }
  for (const t of trees) trunks.push([t.x, t.z]);
}

export function buildRoadGreenery(scene: THREE.Scene, o: GreeneryOpts): GreeneryResult {
  const rings: [number, number][][] = [];
  const trunks: [number, number][] = [];
  buildMedians(scene, o, rings);
  buildIslandBeds(scene, o.islands ?? []);
  buildTrees(scene, o, trunks);
  buildPavilion(scene, trunks, o.barkMat);
  buildCarParkVerges(scene, o, trunks);
  // (no planters on the Buddha Tooth porch: Street View shows open stone steps)
  void buildTemplePlanters;
  return { rings, trunks };
}

/**
 * Buddha Tooth Relic Temple forecourt (Street View): open granite with a row of low planter boxes
 * framed in red-lacquered timber rails, each holding a clipped round shrub.
 */
function buildTemplePlanters(scene: THREE.Scene, o: GreeneryOpts, rings: [number, number][][]) {
  const A: [number, number] = [3.8, 25.8], B: [number, number] = [-9.3, 49.5];
  const ex = B[0] - A[0], ez = B[1] - A[1];
  const el = Math.hypot(ex, ez);
  const tx = ex / el, tz = ez / el;
  const nx = -tz, nz = tx; // away from the temple, towards South Bridge Rd
  const yaw = Math.atan2(tx, tz);
  const stone: THREE.BufferGeometry[] = [], rail: THREE.BufferGeometry[] = [], soil: THREE.BufferGeometry[] = [], shrub: THREE.BufferGeometry[] = [];
  const put = (arr: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.rotateY(yaw);
    g.translate(x, y, z);
    arr.push(g);
  };
  const Y = 0.13, S = 1.5;
  for (const t of [0.12, 0.31, 0.5, 0.69, 0.88]) {
    const x = A[0] + ex * t + nx * 3.4, z = A[1] + ez * t + nz * 3.4;
    if (o.onCarriageway(x, z) || o.onCarriageway(x + nx * 1.2, z + nz * 1.2)) continue;
    put(stone, S, 0.32, S, x, Y + 0.16, z);
    put(soil, S - 0.2, 0.04, S - 0.2, x, Y + 0.36, z);
    // red timber rail frame on stubby corner posts
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const ox = (a * (S / 2 - 0.05)), oz = (b * (S / 2 - 0.05));
      put(rail, 0.09, 0.42, 0.09, x + tx * oz + nx * ox, Y + 0.53, z + tz * oz + nz * ox);
    }
    for (const yy of [0.52, 0.7]) {
      for (const sd of [-1, 1]) {
        put(rail, S, 0.07, 0.07, x + nx * sd * (S / 2 - 0.05), Y + yy, z + nz * sd * (S / 2 - 0.05));
      }
      for (const sd of [-1, 1]) {
        const g = new THREE.BoxGeometry(0.07, 0.07, S).toNonIndexed();
        g.rotateY(yaw + Math.PI / 2);
        g.translate(x + tx * sd * (S / 2 - 0.05), Y + yy, z + tz * sd * (S / 2 - 0.05));
        rail.push(g);
      }
    }
    shrub.push(shrubClump(x, Y + 0.36, z, 0.62, 1.05, t * 40, false, yaw));
    const h = S / 2;
    rings.push([
      [x - tx * h - nx * h, z - tz * h - nz * h],
      [x + tx * h - nx * h, z + tz * h - nz * h],
      [x + tx * h + nx * h, z + tz * h + nz * h],
      [x - tx * h + nx * h, z - tz * h + nz * h],
    ]);
  }
  const add = (gs: THREE.BufferGeometry[], m: THREE.Material) => {
    if (!gs.length) return;
    const g = mergeGeometries(gs, false);
    gs.forEach((x) => x.dispose());
    if (!g) return;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'templePlanters';
    scene.add(mesh);
  };
  add(stone, new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.75 }));
  add(soil, new THREE.MeshStandardMaterial({ color: '#3b2f24', roughness: 1 }));
  add(rail, new THREE.MeshStandardMaterial({ color: '#2f5a3c', roughness: 0.5, metalness: 0.3 })); // low green-painted metal railing (Street View)
  add(shrub, leafCardMaterial('/textures/foliage/shrub_atlas.png'));
}

// ---------------------------------------------------------------- Pagoda St market

/** Souvenir goods atlas, 4 x 2 tiles of 256 x 256: tees (0,1), magnets (2), fans (3), tote bags
 * (4), key chains (5), batik scarves (6), postcards (7). */
function souvenirAtlas() {
  return canvasTex(1024, 512, (g) => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tile = (i: number, f: () => void) => {
      g.save();
      g.translate((i % 4) * 256, Math.floor(i / 4) * 256);
      g.beginPath();
      g.rect(0, 0, 256, 256);
      g.clip();
      f();
      g.restore();
    };
    const tee = (body: string, ink: string, word: string, cn: string) => () => {
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(70, 30); g.lineTo(100, 20); g.quadraticCurveTo(128, 42, 156, 20); g.lineTo(186, 30);
      g.lineTo(240, 72); g.lineTo(212, 104); g.lineTo(190, 90); g.lineTo(190, 246); g.lineTo(66, 246);
      g.lineTo(66, 90); g.lineTo(44, 104); g.lineTo(16, 72); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 2; g.stroke();
      // fold shading
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(120, 60, 10, 180);
      g.fillStyle = ink; g.textAlign = 'center';
      g.font = 'bold 30px "Arial Black", Arial, sans-serif'; g.fillText(word, 128, 150);
      g.font = `bold 34px ${CJK_SANS}`; g.fillText(cn, 128, 196);
      g.beginPath(); g.arc(128, 100, 18, 0, Math.PI * 2); g.fill();
    };
    tile(0, tee('#f2f0ea', '#c62828', 'SINGAPORE', '狮城'));
    tile(1, tee('#1f3b63', '#f2d25a', 'I ♥ SG', '新加坡'));
    tile(2, () => {
      g.fillStyle = '#d9d4c6'; g.fillRect(0, 0, 256, 256);
      const cols = ['#c62828', '#f2b632', '#2e7d32', '#1565c0', '#ffffff', '#8e24aa'];
      for (let y = 10; y < 250; y += 40) for (let x = 10; x < 250; x += 40) {
        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        if (rnd() < 0.5) { g.beginPath(); g.arc(x + 16, y + 16, 15, 0, Math.PI * 2); g.fill(); }
        else g.fillRect(x + 2, y + 4, 30, 24);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 8, y + 12, 16, 4);
      }
    });
    tile(3, () => {
      g.fillStyle = '#5a1e1a'; g.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 4; k++) {
        const cx = 64 + (k % 2) * 128, cy = 110 + Math.floor(k / 2) * 110;
        for (let r = 0; r < 14; r++) {
          const a = Math.PI + (r / 13) * Math.PI;
          g.strokeStyle = r % 2 ? '#e8c36a' : '#c0392b'; g.lineWidth = 7;
          g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58); g.stroke();
        }
      }
    });
    tile(4, () => {
      g.fillStyle = '#e7dcc4'; g.fillRect(40, 70, 176, 180);
      g.strokeStyle = '#e7dcc4'; g.lineWidth = 10; g.beginPath(); g.arc(128, 70, 50, Math.PI, 0); g.stroke();
      g.fillStyle = '#b71c1c'; g.font = `bold 40px ${CJK_SANS}`; g.textAlign = 'center'; g.fillText('牛车水', 128, 160);
      g.fillStyle = '#333'; g.font = 'bold 20px Arial'; g.fillText('CHINATOWN', 128, 200);
    });
    tile(5, () => {
      g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, 256, 256);
      for (let y = 20; y < 256; y += 58) for (let x = 20; x < 256; x += 54) {
        g.strokeStyle = '#cfcfcf'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 14, y); g.lineTo(x + 14, y + 16); g.stroke();
        g.fillStyle = ['#e53935', '#fdd835', '#43a047', '#ffffff'][Math.floor(rnd() * 4)];
        g.beginPath(); g.arc(x + 14, y + 30, 13, 0, Math.PI * 2); g.fill();
      }
    });
    tile(6, () => {
      for (let y = 0; y < 256; y += 8) { g.fillStyle = y % 16 ? '#1b5e7a' : '#d98b2b'; g.fillRect(0, y, 256, 8); }
      for (let k = 0; k < 30; k++) { g.fillStyle = 'rgba(255,240,200,0.7)'; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 6 + rnd() * 10, 0, Math.PI * 2); g.fill(); }
    });
    tile(7, () => {
      g.fillStyle = '#b0a890'; g.fillRect(0, 0, 256, 256);
      const sk = ['#7fb3d5', '#f5b041', '#58d68d', '#ec7063', '#a569bd'];
      for (let y = 8; y < 250; y += 82) for (let x = 8; x < 250; x += 82) {
        g.fillStyle = '#fafafa'; g.fillRect(x, y, 76, 76);
        g.fillStyle = sk[Math.floor(rnd() * sk.length)]; g.fillRect(x + 5, y + 5, 66, 50);
        g.fillStyle = '#555'; g.fillRect(x + 8, y + 40, 60, 12);
      }
    });
  });
}

/** Lit kiosk fascias (2 x 4 cells), invented shop names in the street's real sign styles. */
function kioskSignAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  const signs: [string, string, string, string][] = [
    ['The Lucky Merlion', 'Souvenir · Magnet · Gift', '#c8161d', '#ffffff'],
    ['牛车水礼品', 'Chinatown Gifts', '#1f6b3a', '#ffffff'],
    ['Pagoda Souvenir', 'Keychain · T-shirt · Fan', '#b5121b', '#ffe9a8'],
    ['Kopi & Kaya Gifts', 'Local snacks · Postcards', '#7a1f14', '#f6d36a'],
    ['SG Memories', 'Souvenir · Chocolate', '#0f4c81', '#ffffff'],
    ['红灯笼工艺', 'Red Lantern Crafts', '#d0141c', '#ffd75e'],
    ['Little Red Dot', 'Gifts · Tees · Magnets', '#e2231a', '#ffffff'],
    ['Ah Kong Trading', 'Fans · Chopsticks · Tea', '#2b2b2b', '#f2c14e'],
  ];
  signs.forEach(([a, b, bg, fg], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128;
    g.fillStyle = bg;
    g.fillRect(x, y, 512, 128);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(x, y, 512, 10);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let fs = 54;
    const font = (n: number) => `bold ${n}px ${CJK_SANS}`;
    g.font = font(fs);
    while (g.measureText(a).width > 470 && fs > 20) g.font = font(--fs);
    g.fillText(a, x + 256, y + 50);
    g.font = '22px Arial,sans-serif';
    g.fillText(b, x + 256, y + 100);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Pagoda Street market (Street View): a row of small stalls with shed canopies along both
 * shopfront sides of the pedestrian mall, leaving the middle clear. One merged vertex-coloured mesh.
 */
/**
 * Hero kiosks (?heroObjects=1): every kiosk is one of KIOSK_VARIANTS (stands, stock and how full
 * it is), one of DRESS_KITS (cartons, trolley, tarps, stool, crate, the stall-holder's things; kit
 * DRESS_CLOSED is shut with its tarp drawn), and its own one of FASCIAS (names are dealt out in a
 * shuffled order, so no name comes round again until every other has been used; the baked print is
 * never left showing). Neighbours along a side never share a variant or a kit. Every set is
 * instanced through objects/lod.ts with 6 m cells so only the kiosks next to the camera reach LOD 0.
 * Low tier: three variants, LOD 0 only within 7 m.
 */
export const heroKioskStats: { kiosks: number; variants: number[]; kits: number[]; names: number[]; nNames?: number; near?: string[] } = { kiosks: 0, variants: [], kits: [], names: [] };
export const heroKioskObjects: DetailObject[] = [];
function addHeroKiosks(scene: THREE.Scene, list: { m: THREE.Matrix4; side: number }[]) {
  if (!list.length) return;
  const low = lowTierNow();
  const nVar = low ? 3 : KIOSK_SHUT;
  const byVar = new Map<number, THREE.Matrix4[]>(), byKit = new Map<number, THREE.Matrix4[]>(), byName = new Map<number, THREE.Matrix4[]>();
  const push = (map: Map<number, THREE.Matrix4[]>, k: number, m: THREE.Matrix4) => { let l = map.get(k); if (!l) map.set(k, (l = [])); l.push(m); };
  const nNames = FASCIAS.length;
  // a fixed shuffle of the names, dealt in order along the street
  const deal = [...Array(nNames).keys()];
  for (let i = nNames - 1, sd = 11; i > 0; i--) {
    sd = (sd * 16807) % 2147483647;
    const j = sd % (i + 1);
    [deal[i], deal[j]] = [deal[j], deal[i]];
  }
  let pv = -1, pk = -1, prevSide = 0;
  list.forEach((e, i) => {
    if (e.side !== prevSide) { pv = pk = -1; prevSide = e.side; }
    const h = (s: number) => hash(e.m.elements[12] * 0.731 + e.m.elements[14] * 1.913 + s);
    let v = Math.floor(h(1) * nVar) % nVar;
    if (v === pv) v = (v + 1) % nVar;
    // about one in twelve kiosks is shut at midday (photo 02); the rest pick a kit, never the neighbour's
    let k = h(2) < 0.08 ? DRESS_CLOSED : Math.floor(h(3) * (DRESS_KITS - 1)) % (DRESS_KITS - 1);
    if (k === pk) k = k === DRESS_CLOSED ? 0 : (k + 1) % (DRESS_KITS - 1);
    const n = deal[i % nNames];
    if (k === DRESS_CLOSED) v = KIOSK_SHUT;
    pv = v; pk = k;
    push(byVar, v, e.m); push(byKit, k, e.m);
    push(byName, n, e.m);
    heroKioskStats.variants[v] = (heroKioskStats.variants[v] ?? 0) + 1;
    heroKioskStats.kits[k] = (heroKioskStats.kits[k] ?? 0) + 1;
    heroKioskStats.names[n] = (heroKioskStats.names[n] ?? 0) + 1;
  });
  heroKioskStats.kiosks = list.length;
  heroKioskStats.nNames = nNames;
  // pairs of kiosks closer than 60 m with the same fascia (the gate tools/gates/kiosk_names.mjs reads this)
  heroKioskStats.near = [];
  for (const [n, ms] of byName)
    for (let i = 0; i < ms.length; i++)
      for (let j = i + 1; j < ms.length; j++)
        if (Math.hypot(ms[i].elements[12] - ms[j].elements[12], ms[i].elements[14] - ms[j].elements[14]) < 60) heroKioskStats.near.push(FASCIAS[n].name);
  const add = (obj: DetailObject, matrices: THREE.Matrix4[], tag: string) => {
    if (low) obj.lodDistances = [7, obj.lodDistances[1]];
    heroKioskObjects.push(obj);
    registerNightObject(obj);
    addInstancedLods({ scene, obj, matrices, name: (part, lod) => part + tag + (lod === 1 ? '' : 'L' + lod), cell: 6 });
  };
  // the side panels carry the stall-holders' own signs: hand-lettered prices, taped notices, old posters (photo:
  // no kiosk side in Pagoda St is bare). Twelve looks dealt round; not on the low tier (texture memory)
  if (!low) {
    const posters = new THREE.Group();
    posters.name = 'kioskPosters';
    const hw = KIOSK.W / 2 + 0.02, hd = KIOSK.D / 2 - 0.25;
    const P = new THREE.Vector3();
    const w = (m: THREE.Matrix4, x: number, z: number): [number, number] => {
      P.set(x, 0, z).applyMatrix4(m);
      return [P.x, P.z];
    };
    list.forEach((e, i) => {
      const h = hash(e.m.elements[12] * 1.37 + e.m.elements[14] * 0.53 + 9);
      addPosterCluster(posters, { a: w(e.m, hw, hd), b: w(e.m, hw, -hd), yBottom: 0.75 + h * 0.2, yTop: 2.05, seed: (i * 2) % 12 });
      addPosterCluster(posters, { a: w(e.m, -hw, -hd), b: w(e.m, -hw, hd), yBottom: 0.8, yTop: 1.9 - h * 0.2, seed: (i * 2 + 1) % 12 });
    });
    scene.add(posters);
  }
  for (const [v, ms] of byVar) add(buildKiosk(v), ms, 'V' + v);
  for (const [k, ms] of byKit) add(buildStallDressing(k), ms, 'K' + k);
  for (const [n, ms] of byName) add(buildKioskFascia(n), ms, 'N' + n);
  (window as unknown as { __heroKiosks?: typeof heroKioskStats }).__heroKiosks = heroKioskStats;
}

export function buildPagodaStalls(
  scene: THREE.Scene,
  roads: RoadLike[],
  insideBuilding: (x: number, z: number, pad: number) => boolean
): [number, number][][] {
  const rings: [number, number][][] = [];
  const street = roads.filter((r) => r.n === 'Pagoda Street' && r.p.length >= 2);
  const others = roads.filter((r) => r.n !== 'Pagoda Street' && r.p.length >= 2);
  const parts: THREE.BufferGeometry[] = [];
  const col = new THREE.Color();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, yaw: number, c: string, tilt = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (tilt) g.rotateX(tilt);
    g.rotateY(yaw);
    g.translate(x, y, z);
    col.set(c);
    const n = g.attributes.position.count;
    const ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      ca[i * 3] = col.r;
      ca[i * 3 + 1] = col.g;
      ca[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const goodsPos: number[] = [], goodsUv: number[] = [];
  /** textured quad facing the stall front (local +z), tilted back by `tilt` radians, atlas tile 0..7 */
  const goodsQuad = (x: number, y: number, z: number, yaw: number, w: number, h: number, tilt: number, tile: number) => {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
    g.rotateX(tilt);
    g.rotateY(yaw);
    g.translate(x, y, z);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const ox = (tile % 4) * 0.25, oy = 0.5 - Math.floor(tile / 4) * 0.5;
    for (let i = 0; i < uv.count; i++) goodsUv.push(ox + uv.getX(i) * 0.25, oy + uv.getY(i) * 0.5);
    goodsPos.push(...(g.attributes.position.array as Float32Array));
  };
  const signPos: number[] = [], signUv: number[] = [];
  /** lit fascia quad, atlas cell 0..7 (2 x 4 cells), pushed `out` m in front of its board */
  const signQuad = (x: number, y: number, z: number, yaw: number, w: number, h: number, out: number, cell: number) => {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
    g.translate(0, 0, out);
    g.rotateY(yaw);
    g.translate(x, y, z);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const ox = (cell % 2) * 0.5, oy = 0.75 - Math.floor(cell / 2) * 0.25;
    for (let i = 0; i < uv.count; i++) signUv.push(ox + uv.getX(i) * 0.5, oy + uv.getY(i) * 0.25);
    signPos.push(...(g.attributes.position.array as Float32Array));
  };
  const glassPos: number[] = [];
  const glassQuad = (x: number, y: number, z: number, yaw: number, w: number, h: number) => {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
    g.rotateY(yaw);
    g.translate(x, y, z);
    glassPos.push(...(g.attributes.position.array as Float32Array));
  };
  const stallsOut: { x: number; z: number; fx: number; fz: number }[] = [];
  const MAGNET = ['#c62828', '#1f6fb2', '#f2c14e', '#2e8b57', '#ffffff', '#e07a3a', '#7b3fa0', '#e8b4c8'];
  const POSTCARD = ['#5fa8d3', '#f2d16b', '#e86a5a', '#7dbb7d', '#f4f1e8', '#c58fd1'];
  const TEE_COLS = ['#f2f0ea', '#1f3b63', '#c62828', '#2b2b2b', '#e8d24a', '#9fc6e0', '#e07a9b', '#3f7d4f'];
  const colored = (g0: THREE.BufferGeometry, c: string) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    col.set(c);
    const n = g.attributes.position.count;
    const ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) ca.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    parts.push(g);
  };
  const shirtShape = (() => {
    const sh = new THREE.Shape();
    const P: [number, number][] = [[-0.09, 0], [-0.24, -0.08], [-0.3, -0.2], [-0.2, -0.24], [-0.17, -0.18], [-0.17, -0.62], [0.17, -0.62], [0.17, -0.18], [0.2, -0.24], [0.3, -0.2], [0.24, -0.08], [0.09, 0], [0.05, -0.04], [-0.05, -0.04]];
    sh.moveTo(...P[0]);
    for (const q of P.slice(1)) sh.lineTo(...q);
    return sh;
  })();
  /** a tee hanging on a hanger, its collar at (x, y, z), facing yaw */
  const shirt = (x: number, y: number, z: number, yaw: number, c: string) => {
    const g = new THREE.ExtrudeGeometry(shirtShape, { depth: 0.015, bevelEnabled: false }).translate(0, -0.03, -0.0075).scale(0.85, 0.85, 1);
    g.rotateY(yaw);
    g.translate(x, y, z);
    colored(g, c);
    const hg = new THREE.TorusGeometry(0.17, 0.006, 3, 12, Math.PI).rotateZ(0).translate(0, -0.06, 0);
    hg.rotateY(yaw);
    hg.translate(x, y, z);
    colored(hg, '#2a2a2a');
  };
  /** white board of fridge magnets, cols x rows, on a wall facing yaw */
  const magnetBoard = (x: number, z: number, y: number, yaw: number, cols: number, rows: number, seed: number) => {
    const bw = cols * 0.075 + 0.04, bh = rows * 0.075 + 0.04;
    box(bw, bh, 0.015, x, y, z, yaw, '#f4f4f2');
    const MAG = ['#c62828', '#1f6fb2', '#f2c14e', '#2e8b57', '#ffffff', '#e07a3a', '#7b3fa0', '#e8b4c8', '#2b2b2b'];
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        if (hash(seed + i * 7.1 + j * 3.3) < 0.06) continue;
        const ox = -bw / 2 + 0.057 + i * 0.075, oy = -bh / 2 + 0.057 + j * 0.075;
        const g = new THREE.BoxGeometry(0.058 + (hash(seed + i + j * 5) - 0.5) * 0.012, 0.05 + (hash(seed * 2 + i + j) - 0.5) * 0.014, 0.012);
        g.translate(ox, oy, 0.013);
        g.rotateY(yaw);
        g.translate(x, y, z);
        colored(g, MAG[Math.floor(hash(seed + i * 13 + j * 17) * MAG.length)]);
      }
  };
  const lightPos: number[] = [];
  const lightQuad = (x: number, z: number, y: number, yaw: number, w: number, d: number) => {
    const g = new THREE.PlaneGeometry(w, d).toNonIndexed();
    g.rotateX(Math.PI / 2);
    g.rotateY(yaw);
    g.translate(x, y, z);
    lightPos.push(...(g.attributes.position.array as Float32Array));
  };
  const GOODS = ['#b5342a', '#d8b04a', '#3d6e8f', '#e6e0d0', '#5f8a3f', '#9b5a8a', '#c9772f'];
  // ?heroObjects=1: the hero kiosk (objects/kiosk.ts) in its variants, with its dressing and its own
  // fascia, instanced; the bay is the kiosk's 4.2 m (4.4 m with the deck) at a 4.5 m pitch
  const hero = heroObjectsEnabled();
  const heroKiosks: { m: THREE.Matrix4; side: number }[] = [];
  const W = hero ? 4.5 : 2.9, D = hero ? 2.4 : 2.3;
  for (const r of street) {
    for (const side of [-1, 1]) {
      for (const s of walk(r.p, W, 1.5)) {
        const nx = -s.tz * side, nz = s.tx * side; // towards this side's shopfronts
        // back the stall onto the shopfront line on this side
        // (deepest of three parallel probes, so a colonnade column doesn't count as the facade)
        let edge = 0;
        for (const a of [-0.9, 0, 0.9]) {
          for (let d = 1.5; d < 16; d += 0.25)
            if (insideBuilding(s.x + s.tx * a + nx * d, s.z + s.tz * a + nz * d, 0)) {
              edge = Math.max(edge, d);
              break;
            }
        }
        // stalls stand out on the paving, clear of the five-foot way (~2.2 m deep)
        const off = edge - 2.5 - D / 2;
        // keep a clear centre aisle of ~4 m (Street View: stalls on the edges only); the hero kiosk's
        // deck runs 0.9 m further out in front (racks and stands stand on it), so it needs 0.4 m more
        if (!edge || off < (hero ? 3.5 : 3.1)) continue;
        const x = s.x + nx * off, z = s.z + nz * off;
        if (pagoda2026SkipKiosk(x, z)) continue; // the 2026 terrace and the giant cup stand here (pagoda2026.ts)
        // keep junction mouths and side streets open, and the whole stall against a frontage
        // (the South Bridge Rd mouth stays open for ~10 m, V117)
        if (others.some((o) => o.k !== 'pedestrian' && nearestOnLine(o.p, x, z).d < o.w / 2 + (o.n === 'South Bridge Road' ? 10 : 2))) continue;
        if (insideBuilding(x, z, 0.15)) continue;
        // Chinatown MRT Exit A (escalator well and glass canopy, civicLandmarks) fills the New Bridge Rd end
        {
          const ax = x - 70.77, az = z - 297.19;
          const ea = ax * 0.853 + az * 0.523, eo = -ax * 0.523 + az * 0.853;
          if (ea > 3 && ea < 43 && eo > -8 && eo < 8) continue;
        }
        // the Chinatown Heritage Centre frontage (48-52 Pagoda St) is kept clear of stalls, as on Street View
        if (Math.hypot(x - 22.6, z - 276.1) < 8.5) continue;
        let flush = true;
        for (const a of [-W / 2, W / 2]) {
          const bx = x + s.tx * a + nx * (D / 2 + 2.5), bz = z + s.tz * a + nz * (D / 2 + 2.5);
          if (!insideBuilding(bx, bz, 0.9) || insideBuilding(bx - nx * 2.4, bz - nz * 2.4, 0)) flush = false;
        }
        if (!flush) continue;
        const h = hash(x * 0.71 + z * 1.37);
        // facing the walkway: local +z is the stall front
        const yaw = Math.atan2(-nx, -nz);
        const fx = -nx, fz = -nz;
        const at = (a: number, f: number): [number, number] => [x + s.tx * a + fx * f, z + s.tz * a + fz * f];
        if (hero) {
          heroKiosks.push({ m: new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z), side });
          stallsOut.push({ x, z, fx, fz });
          const [x0, z0, x1, z1] = KIOSK_FOOTPRINT;
          rings.push([at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)]);
          continue;
        }
        // Chinatown Street Market kiosks as rebuilt in 2017-18 (Commons: Pagoda St 2019-11-04 and
        // 2025-02-24): enclosed kiosks with a dark grey steel frame, glass display sides, a flat roof
        // with a projecting canopy and a lit fascia, packed with magnets, key chains and tees, and
        // white tiered racks of goods spilling onto the paving in front. Almost every bay trades.
        const Y0 = 0.12, H = 2.6, FR = '#3b3e41';
        for (const a of [-W / 2 + 0.05, W / 2 - 0.05])
          for (const f of [-D / 2 + 0.05, D / 2 - 0.05]) {
            const [px, pz] = at(a, f);
            box(0.09, H, 0.09, px, Y0 + H / 2, pz, yaw, FR);
          }
        // roof slab and the canopy over the front, with the fascia under its lip
        {
          // Roof as built (Commons, Pagoda St 2025-02-24): a thin metal deck inside a steel channel frame that
          // carries on 0.75 m past the front as the canopy, a raised glazed lantern over the back half, a
          // gutter along the rear edge, and the fascia sign hung under the canopy lip.
          const RC = '#6c7073', DK = '#a9acad';
          const [rx, rz] = at(0, 0.25);
          box(W + 0.02, 0.035, D + 0.46, rx, Y0 + H + 0.05, rz, yaw, DK); // deck
          for (const a of [-W / 2 - 0.02, W / 2 + 0.02]) { const [ex, ez] = at(a, 0.25); box(0.05, 0.14, D + 0.5, ex, Y0 + H + 0.03, ez, yaw, RC); } // side channels
          for (const f of [-D / 2, D / 2 + 0.5]) { const [ex, ez] = at(0, f); box(W + 0.09, 0.14, 0.05, ex, Y0 + H + 0.03, ez, yaw, RC); } // front and rear channels
          for (let q = 1; q < 3; q++) { const [ex, ez] = at(-W / 2 + (W * q) / 3, 0.25); box(0.04, 0.08, D + 0.44, ex, Y0 + H - 0.01, ez, yaw, RC); } // purlins under the deck
          { const [gx2, gz2] = at(0, -D / 2 - 0.07); box(W + 0.09, 0.09, 0.1, gx2, Y0 + H - 0.04, gz2, yaw, '#8e9294'); } // rear gutter
          // lantern: low glazed box that lets daylight into the kiosk
          {
            const LW = W - 0.7, LD = D * 0.42, LH = 0.34;
            const [lx, lz] = at(0, -D * 0.12);
            for (const a of [-LW / 2, LW / 2]) for (const f of [-LD / 2, LD / 2]) { const [qx, qz] = at(a, -D * 0.12 + f); box(0.05, LH, 0.05, qx, Y0 + H + 0.07 + LH / 2, qz, yaw, RC); }
            box(LW + 0.14, 0.04, LD + 0.14, lx, Y0 + H + 0.09 + LH, lz, yaw, DK);
            for (const f of [-LD / 2, LD / 2]) { const [qx, qz] = at(0, -D * 0.12 + f); glassQuad(qx, Y0 + H + 0.07 + LH / 2, qz, yaw, LW - 0.06, LH - 0.04); }
            for (const a of [-LW / 2, LW / 2]) { const [qx, qz] = at(a, -D * 0.12); glassQuad(qx, Y0 + H + 0.07 + LH / 2, qz, yaw + Math.PI / 2, LD - 0.06, LH - 0.04); }
          }
          // two canopy brackets back to the front posts
          for (const a of [-W / 2 + 0.05, W / 2 - 0.05]) { const [qx, qz] = at(a, D / 2 + 0.24); box(0.05, 0.05, 0.5, qx, Y0 + H - 0.06, qz, yaw, RC); }
          const [cx, cz] = at(0, D / 2 + 0.47);
          box(W + 0.08, 0.36, 0.06, cx, Y0 + H - 0.14, cz, yaw, FR);
          signQuad(cx, Y0 + H - 0.14, cz, yaw, W - 0.1, 0.3, 0.032, Math.floor(hash(h * 5.3) * 8));
        }
        // solid back (against the five-foot way) and side walls: dark plinth, glass above. The back is a light
        // silver-grey aluminium panel as on the kiosks in the Commons photographs of Pagoda St (2025-02-24); the old
        // dark grey (#5b5e61) left a black wall down the length of the five-foot way
        {
          const [bx, bz] = at(0, -D / 2 + 0.03);
          box(W - 0.1, H - 0.1, 0.05, bx, Y0 + (H - 0.1) / 2, bz, yaw, '#b4b7b8');
          for (const a of [-W / 2 + 0.05, W / 2 - 0.05]) {
            const [sx, sz] = at(a, 0);
            box(0.05, 0.55, D - 0.1, sx, Y0 + 0.275, sz, yaw, FR);
            glassQuad(sx, Y0 + 0.55 + (H - 0.75) / 2, sz, yaw + Math.PI / 2, D - 0.12, H - 0.75);
          }
          // front: a display window on one side of the counter opening
          const [gx, gz] = at(-W / 4, D / 2 - 0.05);
          box(W / 2 - 0.1, 0.55, 0.05, gx, Y0 + 0.275, gz, yaw, FR);
          glassQuad(gx, Y0 + 0.55 + (H - 0.75) / 2, gz, yaw, W / 2 - 0.12, H - 0.75);
        }
        // inside, lit from a ceiling panel: hanging tees along the back, magnet boards and key-chain
        // hooks on the side walls, and a low glass display counter at the front
        lightQuad(...at(0, -0.1), Y0 + H - 0.06, yaw, W - 0.5, D - 0.6);
        {
          const [rx, rz] = at(0, -D / 2 + 0.22);
          box(W - 0.3, 0.025, 0.025, rx, Y0 + 2.2, rz, yaw, '#9a9da0');
          const nT = 5;
          for (let k = 0; k < nT; k++) {
            const a = -W / 2 + 0.45 + k * ((W - 0.9) / (nT - 1));
            const [tx, tz] = at(a, -D / 2 + 0.22 + k * 0.004);
            const c = TEE_COLS[Math.floor(hash(h * 31 + k) * TEE_COLS.length)];
            shirt(tx, Y0 + 2.2, tz, yaw + (hash(h * 7 + k) - 0.5) * 0.12, c);
            if (hash(h * 3 + k) < 0.7) goodsQuad(tx + Math.sin(yaw) * 0.014, Y0 + 1.86, tz + Math.cos(yaw) * 0.014, yaw, 0.2, 0.2, 0, hash(h + k) < 0.5 ? 0 : 1);
          }
          // a lower row of folded tees in cubbies
          const [cx, cz] = at(0, -D / 2 + 0.25);
          box(W - 0.3, 0.9, 0.4, cx, Y0 + 0.45, cz, yaw, '#e4e1da');
          for (let k = 0; k < 8; k++) {
            const [fx2, fz2] = at(-W / 2 + 0.33 + k * ((W - 0.66) / 7), -D / 2 + 0.46);
            for (let j = 0; j < 3; j++) box(0.26, 0.035, 0.03, fx2, Y0 + 0.62 + j * 0.04, fz2, yaw, TEE_COLS[Math.floor(hash(h * 11 + k * 3 + j) * TEE_COLS.length)]);
          }
        }
        for (const side of [-1, 1]) {
          const a = side * (W / 2 - 0.08);
          const ry = yaw - side * Math.PI / 2;
          magnetBoard(...at(a, -0.15), Y0 + 1.45, ry, 9, 11, h * 19 + side);
          // key chains on a row of hooks under the board
          for (let k = 0; k < 10; k++) {
            const [kx, kz] = at(a - side * 0.03, -0.55 + k * 0.09);
            box(0.004, 0.07, 0.004, kx, Y0 + 0.93, kz, yaw, '#b8b8b8');
            box(0.035, 0.035, 0.008, kx, Y0 + 0.87, kz, ry, GOODS[Math.floor(hash(h * 5 + k + side) * GOODS.length)]);
          }
        }
        {
          // glass display counter: dark frame, glass top and front, trinket boxes inside
          const [kx, kz] = at(W / 4, D / 2 - 0.4);
          box(W / 2 - 0.2, 0.08, 0.5, kx, Y0 + 0.04, kz, yaw, FR);
          box(W / 2 - 0.2, 0.03, 0.5, kx, Y0 + 0.95, kz, yaw, FR);
          glassQuad(kx, Y0 + 0.97, kz, yaw, W / 2 - 0.24, 0.0001);
          const [gx2, gz2] = at(W / 4, D / 2 - 0.16);
          glassQuad(gx2, Y0 + 0.5, gz2, yaw, W / 2 - 0.24, 0.84);
          for (let j = 0; j < 2; j++)
            for (let k = 0; k < 6; k++) {
              const [bx2, bz2] = at(W / 4 - (W / 2 - 0.4) / 2 + k * ((W / 2 - 0.4) / 5), D / 2 - 0.4);
              box(0.09, 0.06, 0.12, bx2, Y0 + 0.2 + j * 0.38, bz2, yaw, GOODS[Math.floor(hash(h * 23 + k + j * 7) * GOODS.length)]);
            }
        }
        // white tiered racks out front (1 or 2 per kiosk), stocked with boxed snacks, magnets and
        // key-chain cards; a postcard spinner at the other corner; tote bags hung from the canopy
        const nRacks = hash(h * 9.1) < 0.6 ? 2 : 1;
        for (let k = 0; k < nRacks; k++) {
          const a = nRacks === 1 ? -W / 4 : -W / 4 + (k - 0.5) * 0.75;
          for (let t = 0; t < 4; t++) {
            const ty = Y0 + 0.35 + (3 - t) * 0.3, tf = D / 2 + 0.2 + t * 0.07;
            const [rx, rz] = at(a, tf);
            box(0.62, 0.02, 0.2, rx, ty, rz, yaw, '#f3f3f0');
            { const [qx, qz] = at(a, tf + 0.1); box(0.62, 0.04, 0.01, qx, ty + 0.02, qz, yaw, '#f3f3f0'); } // lip
            let u = -0.28;
            while (u < 0.27) {
              const kind = hash(h * 41 + k * 9 + t * 3 + u * 17);
              const wv = kind < 0.4 ? 0.09 : kind < 0.75 ? 0.055 : 0.07;
              const [ix, iz] = at(a + u + wv / 2, tf);
              const c = GOODS[Math.floor(hash(h * 7 + k * 5 + t + u * 31) * GOODS.length)];
              if (kind < 0.4) box(wv - 0.008, 0.12, 0.14, ix, ty + 0.07, iz, yaw, c); // boxed snacks
              else if (kind < 0.75) for (let j = 0; j < 3; j++) { const [mx, mz] = at(a + u + wv / 2, tf - 0.05 + j * 0.045); box(wv - 0.006, 0.045, 0.012, mx, ty + 0.035, mz, yaw, MAGNET[Math.floor(hash(h + u * 7 + j + t) * MAGNET.length)], -0.5); } // magnets leaning back
              else box(wv - 0.008, 0.1, 0.01, ix, ty + 0.06, iz, yaw, c, -0.25); // key-chain card
              u += wv;
            }
          }
          for (const e of [-0.31, 0.31]) {
            const [lx, lz] = at(a + e, D / 2 + 0.3);
            box(0.02, 1.4, 0.32, lx, Y0 + 0.7, lz, yaw, '#f3f3f0');
          }
        }
        {
          // postcard spinner
          const [px, pz] = at(W / 2 - 0.35, D / 2 + 0.35);
          box(0.03, 1.55, 0.03, px, Y0 + 0.78, pz, yaw, '#9a9da0');
          box(0.3, 0.03, 0.3, px, Y0 + 0.015, pz, yaw, '#5b5e61');
          for (let t = 0; t < 5; t++)
            for (let j = 0; j < 6; j++) {
              const ang = yaw + (j / 6) * Math.PI * 2 + t * 0.3;
              const cx = px + Math.sin(ang) * 0.11, cz = pz + Math.cos(ang) * 0.11;
              box(0.1, 0.15, 0.012, cx, Y0 + 0.55 + t * 0.2, cz, ang, POSTCARD[Math.floor(hash(h * 3 + t * 6 + j) * POSTCARD.length)], -0.08);
            }
        }
        if (hash(h * 2.7) < 0.7) {
          // tote bags and caps hanging from the canopy edge
          for (let k = 0; k < 3; k++) {
            const [bx, bz] = at(-W / 2 + 0.3 + k * 0.4, D / 2 + 0.38);
            const c = ['#f1ece0', '#c62828', '#1f3b63', '#2b2b2b'][Math.floor(hash(h * 5 + k) * 4)];
            box(0.3, 0.34, 0.03, bx, Y0 + H - 0.62, bz, yaw + (hash(h + k) - 0.5) * 0.2, c);
            const hg = new THREE.TorusGeometry(0.07, 0.008, 3, 10, Math.PI).translate(0, Y0 + H - 0.45, 0);
            hg.rotateY(yaw);
            hg.translate(bx, 0, bz);
            colored(hg, c);
          }
          for (let k = 0; k < 3; k++) {
            const [cx, cz] = at(W / 2 - 0.3 - k * 0.3, D / 2 + 0.38);
            const c = ['#c62828', '#2b2b2b', '#f2f0ea', '#1f3b63'][Math.floor(hash(h * 13 + k) * 4)];
            const crown = new THREE.SphereGeometry(0.09, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1.1);
            const brim = new THREE.CylinderGeometry(0.075, 0.075, 0.008, 10, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.3).translate(0, 0, 0.09);
            for (const gm of [crown, brim]) {
              gm.rotateX(-Math.PI / 2 + 0.2);
              gm.rotateY(yaw);
              gm.translate(cx, Y0 + H - 0.55, cz);
              colored(gm, c);
            }
          }
        }
        stallsOut.push({ x, z, fx, fz });
        // Collision follows what stands in the bay (the open frame is walk-in): the four posts, plus the
        // counter and rack of a trading bay or the A-frame board of an empty one. (It used to block
        // the whole 2.9 x 2.3 m bay: an invisible box round every open stall.)
        const sq = (a: number, f: number, h: number) => {
          const [cx, cz] = at(a, f);
          rings.push([[cx - h, cz - h], [cx + h, cz - h], [cx + h, cz + h], [cx - h, cz + h]]);
        };
        // the kiosk is enclosed: collide with its footprint and the racks out front
        rings.push([at(-W / 2, -D / 2), at(W / 2, -D / 2), at(W / 2, D / 2 + 0.55), at(-W / 2, D / 2 + 0.55)]);
        void sq;
      }
    }
  }
  // contact shadows: the kiosk's base and the racks standing out on the paving in front of it
  {
    const cs: { x: number; z: number; r: number }[] = [];
    for (const st of stallsOut) {
      const l = Math.hypot(st.fx, st.fz) || 1;
      const fx = st.fx / l, fz = st.fz / l;
      cs.push({ x: st.x, z: st.z, r: 1.9 });
      for (const al of [-0.8, 0.8]) cs.push({ x: st.x + fx * 1.1 - fz * al, z: st.z + fz * 1.1 + fx * al, r: 0.75 });
    }
    addContactShadows(scene, cs, 0.12, 0.5, 'pagodaStallContact');
  }
  if (hero) {
    addHeroKiosks(scene, heroKiosks);
    (window as unknown as { __pagodaStalls?: typeof stallsOut }).__pagodaStalls = stallsOut;
    return rings;
  }
  if (!parts.length) return rings;
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!g) return rings;
  if (goodsPos.length) {
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(goodsPos, 3));
    gg.setAttribute('uv', new THREE.Float32BufferAttribute(goodsUv, 2));
    gg.computeVertexNormals();
    const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: souvenirAtlas(), roughness: 0.7, side: THREE.DoubleSide, alphaTest: 0.5 }));
    gm.castShadow = true;
    gm.receiveShadow = true;
    gm.name = 'pagodaGoods';
    scene.add(gm);
  }
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'pagodaStalls';
  scene.add(mesh);
  if (signPos.length) {
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(signPos, 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(signUv, 2));
    sg.computeVertexNormals();
    const tex = kioskSignAtlas();
    const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.4 }));
    sm.name = 'pagodaFascias';
    scene.add(sm);
  }
  if (lightPos.length) {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lightPos, 3));
    const lm = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: '#fff4e2', side: THREE.DoubleSide }));
    lm.name = 'pagodaKioskLights';
    scene.add(lm);
  }
  if (glassPos.length) {
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(glassPos, 3));
    gg.computeVertexNormals();
    const gm = new THREE.Mesh(gg, new THREE.MeshPhysicalMaterial({ color: '#cfe0e4', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false }));
    gm.name = 'pagodaGlass';
    gm.renderOrder = 2;
    scene.add(gm);
  }
  (window as unknown as { __pagodaStalls?: typeof stallsOut }).__pagodaStalls = stallsOut;
  return rings;
}
