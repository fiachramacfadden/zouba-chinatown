import * as THREE from 'three';
import { clutterLayer } from './props/clutter';
import { addInstancedLods } from './objects/lod';
import { buildAFrame } from './objects/shopSigns';
import { buildPottedKumquat } from './objects/kumquat';
import { buildLanternTassel, buildRedLantern, RLANTERN, setRedLanternsNight } from './objects/redLantern';
import { heroObjectsEnabled, registerNightObject } from './objects/switch';
import { seasonFor } from './streetLanterns';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { leafCardMaterial, shrubClump } from './foliage';
import { SignLayer } from './signs/layer';
import { loadShopSignFonts } from './signs/fonts';
import { mainSign, secondarySigns, type SignSpec } from './signs/spec';
import { clayRoofMaterial, dayBounce, FACADE_LATE, FACADE_NIGHT, FACADE_TIME, interiorMaterial, louvreLeafGeometry, paintBackWall, peranakanTiles, plasterize, pollNight } from './facadeKit';
import type { UnitLook } from './shopfrontData';
import { buildCornerFeatures } from './cornerFeatures';
import { claimShopfront } from '../interiors/registry';
import { claimHeroShopfront, heroShopfrontEnabled, HERO_STREETS, resetHeroShopfronts } from './shopfrontHero';
import { reportShopOpening, resetShopOpenings, shopRoomsEnabled } from './shopRooms/openings';
import { BUILDING_LINE_TABLE } from './buildingLinesData';
import { URA_UNIT_RINGS } from './shopfrontUnitsData';
import { brickMaterial, BRICK_TILE_H, BRICK_TILE_W } from './shopfrontArt';
import { Pen, paint } from './facades/geo';
import { pier } from './facades/ffw';
import { buildAwnings, queueAwning } from './facades/awnings';
import { PART_FAR, partGeometry, type PartName } from './facades/parts';
import { buildUnitUpper, LIT_WINDOWS, type UnitSinks } from './facades/unit';
import { heroSpecsForFront, rearSpec, streetReturnSpec, specForUnit, streetAwning, styleFor } from './facades/specs';
import { heroClaims, heroEaveAt, heroMode, registerHeroFront, resetHeroUnits } from './facades/hero/place';
import { BLADE_COLS, BLADE_TILE, bladeRows, buildInteriorAtlas, buildInteriorMidAtlas, buildShopAtlases, FACADE_COLOURS, GARMENT_TILE0, getShopForUnit, interiorSlot, UNIT_LOG, resetShopAssignment, SHOPS, SIGN_COLS, signRows, TEMPLATE_COUNT, tileUV, VSIGN_COUNT, weatherMaterial } from './shopfrontArt';

// Procedural Singapore Chinatown shophouse layer drawn on real OSM footprints.
// Replaces the soft Google photogrammetry for low-rise buildings with crisp, GTA-style facades.
//
// Every street-facing edge gets a real five-foot way: the upper floors stay on the OSM outline
// (which traces the roof), the ground floor is set back FFW metres behind a row of square plastered
// columns, with a tiled floor, a ceiling and a fascia beam carrying each shop's signboard.
// Each facade is cut into 4.5-6 m units; every unit picks its own shop from the shopfrontArt
// catalogue (weighted by street), its own upper-floor colour/window variant, goods, signboards and
// plants. Everything is merged into one mesh per material (about a dozen draw calls).

type Ring = [number, number][];
interface OsmBuilding {
  p: Ring;
  h: number;
  s: string;
  c: [number, number];
  n?: string;
}
interface OsmRoad {
  p: [number, number][];
  w: number;
  k: string;
  n?: string;
}

const GROUND_H = 4.2; // ground storey (floor of the first upper storey)
const FLOOR_H = 3.6;
const FFW = 1.8; // five-foot way depth
const CEIL = 3.75; // walkway ceiling
const FRIEZE_H = 0.55; // plaster frieze between the top storey and the cornice
const PARAPET_TOP = 1.3; // parapet height above the top storey
const BEAM_B = 3.2; // underside of the fascia beam over the column line
const BEAM_D = 0.32; // beam depth
const COL = 0.5; // square column
const FLOOR_Y = 0.14; // walkway floor (footpath is 0.12)
/** where the photographed barrel-lantern strings hang: north side of Pagoda St at the MRT canopy's New Bridge Rd end (game frame) */
const LANTERN_SPOT: [number, number] = [104.4, 324.8];

/**
 * Kreta Ayer conservation core (South Bridge Rd both sides, Sago / Temple / Trengganu / Smith / Pagoda
 * St, out to New Bridge Rd), in local metres. Club St, Ann Siang, Boon Tat St and Keong Saik keep their
 * surveyed restaurant awnings.
 */
/** Five-foot-way ceiling tubes and open shop lights (world x, z, height, power): their night spill (worldAO.ts). */
export const ffwLights: { x: number; z: number; h: number; power: number }[] = [];

function inChinatownCore(x: number, z: number) {
  return x > -135 && x < 25 && z > -5 && z < 215;
}

/** Five-foot-way floor kind (shopfrontArt floorCanvas): terracotta quarry tiles dominate, encaustic next, the
 * red-and-cream checker is rare (accuracy AUDIT, five-foot-way tiles). */
function ffwFloorKind(r: number): number {
  return r < 0.48 ? 1 : r < 0.7 ? 0 : r < 0.9 ? 2 : 3;
}
function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function grime(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(40,30,20,${0.02 + hash(seed + i * 7.7) * 0.05})`;
    ctx.fillRect(hash(seed + i) * w, hash(seed + i * 3.1) * h, 2 + hash(i) * 4, 2 + hash(i * 2) * 4);
  }
}

export function makeRoofTiles(): THREE.Texture {
  // Marseille interlocking clay tiles: 8 x 8 tiles per 3.4 m repeat, two ribs per tile, weathered
  const W = 256, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#9c4f32';
  ctx.fillRect(0, 0, W, H);
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const x = c * 32, y = r * 32;
      const tone = 0.85 + hash(r * 8.1 + c * 3.7) * 0.3;
      const col = new THREE.Color('#a45a3c').multiplyScalar(tone);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(x + 1, y + 2, 30, 28);
      ctx.fillStyle = 'rgba(255,210,170,0.18)';
      ctx.fillRect(x + 7, y + 3, 4, 26);
      ctx.fillRect(x + 19, y + 3, 4, 26);
      ctx.fillStyle = 'rgba(60,20,8,0.35)';
      ctx.fillRect(x + 11, y + 3, 2, 26);
      ctx.fillRect(x + 23, y + 3, 2, 26);
      ctx.fillStyle = 'rgba(40,15,5,0.45)';
      ctx.fillRect(x, y + 28, 32, 4); // overlap shadow
      if (hash(r * 2.3 + c * 9.1) < 0.2) {
        ctx.fillStyle = 'rgba(40,45,35,0.25)'; // lichen
        ctx.fillRect(x + 2, y + 4, 26, 22);
      }
    }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------- geometry buckets

type V3 = [number, number, number];

// The street's merged facade geometry runs to millions of vertices: normals as 16-bit and vertex colours
// as 8-bit normalised integers take 44 bytes a vertex down to 29, in the page and on the GPU, with no
// visible difference (1/32767 on a unit normal, 1/255 on a colour already quantised by the display).
function packNormals(src: ArrayLike<number>): THREE.BufferAttribute {
  const out = new Int16Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = Math.round(Math.max(-1, Math.min(1, src[i])) * 32767);
  return new THREE.BufferAttribute(out, 3, true);
}
function packColors(src: ArrayLike<number>): THREE.BufferAttribute {
  for (let i = 0; i < src.length; i++) if (src[i] > 1 || src[i] < 0) return new THREE.BufferAttribute(Float32Array.from(src), 3);
  const out = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = Math.round(src[i] * 255);
  return new THREE.BufferAttribute(out, 3, true);
}

class Bucket {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  /** Five-foot-way clutter id of each vertex (props/clutter.ts; -1 = fixed geometry). */
  items: number[] = [];
  item = -1;
  private c: [number, number, number] = [1, 1, 1];
  setColor(c: THREE.Color | string) {
    const cc = typeof c === 'string' ? new THREE.Color(c) : c;
    this.c = [cc.r, cc.g, cc.b];
    return this;
  }
  vert(p: V3, n: V3, u: number, v: number) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    this.col.push(this.c[0], this.c[1], this.c[2]);
    // tags are only kept once a bucket has some clutter (others stay untagged: no per-vertex cost)
    if (this.item >= 0 || this.items.length) {
      const nv = this.pos.length / 3;
      while (this.items.length < nv - 1) this.items.push(-1);
      this.items.push(this.item);
    }
  }
  /** Quad p0..p3 (in order around the face). Winding is fixed so the face looks along n. */
  quad(p: V3[], n: V3, uv: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const cx = e1[1] * e2[2] - e1[2] * e2[1];
    const cy = e1[2] * e2[0] - e1[0] * e2[2];
    const cz = e1[0] * e2[1] - e1[1] * e2[0];
    const ord = cx * n[0] + cy * n[1] + cz * n[2] >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of ord) this.vert(p[k], n, uv[k][0], uv[k][1]);
  }
  /** Vertical quad from (ax,az) to (bx,bz) facing (nx,nz); uv [u0,v0,u1,v1] with u0 at the viewer's left. */
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, nx: number, nz: number, uv: number[] = [0, 0, 1, 1]) {
    if (Math.hypot(bx - ax, bz - az) < 1e-3 || y1 <= y0) return;
    // viewer's right as seen from the normal side is (nz, -nx)
    if ((bx - ax) * nz - (bz - az) * nx < 0) [ax, az, bx, bz] = [bx, bz, ax, az];
    const [u0, v0, u1, v1] = uv;
    this.quad([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [nx, 0, nz], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  }
  /** Flat convex polygon at height y facing up or down; uvf maps (x,z) -> uv */
  flat(pts: [number, number][], y: number, up: boolean, uvf: (x: number, z: number) => [number, number] = (x, z) => [x, z]) {
    const n: V3 = [0, up ? 1 : -1, 0];
    for (let i = 1; i + 1 < pts.length; i++) {
      const tri = [pts[0], pts[i], pts[i + 1]];
      const e1 = [tri[1][0] - tri[0][0], tri[1][1] - tri[0][1]];
      const e2 = [tri[2][0] - tri[0][0], tri[2][1] - tri[0][1]];
      const cyy = e1[1] * e2[0] - e1[0] * e2[1];
      if (Math.abs(cyy) < 1e-6) continue;
      const ord = (cyy > 0) === up ? [0, 1, 2] : [0, 2, 1];
      for (const k of ord) {
        const [u, v] = uvf(tri[k][0], tri[k][1]);
        this.vert([tri[k][0], y, tri[k][1]], n, u, v);
      }
    }
  }
  /** Oriented box: centre (cx,cz), base y0, along-axis (ux,uz) of length w, depth d, height h. No bottom face. */
  box(cx: number, y0: number, cz: number, w: number, d: number, h: number, ux: number, uz: number, top = true) {
    const vx = -uz, vz = ux;
    const hw = w / 2, hd = d / 2, y1 = y0 + h;
    const P = (a: number, b: number): [number, number] => [cx + ux * a + vx * b, cz + uz * a + vz * b];
    const c00 = P(-hw, -hd), c10 = P(hw, -hd), c11 = P(hw, hd), c01 = P(-hw, hd);
    this.wall(c00[0], c00[1], c10[0], c10[1], y0, y1, -vx, -vz);
    this.wall(c10[0], c10[1], c11[0], c11[1], y0, y1, ux, uz);
    this.wall(c11[0], c11[1], c01[0], c01[1], y0, y1, vx, vz);
    this.wall(c01[0], c01[1], c00[0], c00[1], y0, y1, -ux, -uz);
    if (top) this.flat([c00, c10, c11, c01], y1, true, () => [0, 0]);
  }
  /** Surface of revolution around (cx,cz): profile [radius, y] from bottom to top. */
  lathe(cx: number, cz: number, prof: [number, number][], sides = 8, rot = 0, cap = true) {
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1];
      for (let i = 0; i < sides; i++) {
        const a0 = rot + (i / sides) * Math.PI * 2, a1 = rot + ((i + 1) / sides) * Math.PI * 2;
        const am = (a0 + a1) / 2;
        const dr = r0 - r1, dy = y1 - y0;
        const ln = Math.hypot(dr, dy) || 1;
        const n: V3 = [(Math.cos(am) * dy) / ln, dr / ln, (Math.sin(am) * dy) / ln];
        this.quad(
          [
            [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0],
            [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0],
            [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1],
            [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1],
          ],
          n
        );
      }
    }
    const [rt, yt] = prof[prof.length - 1];
    if (cap && rt > 0.001) {
      const pts: [number, number][] = [];
      for (let i = 0; i < sides; i++) {
        const a = rot + (i / sides) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * rt, cz + Math.sin(a) * rt]);
      }
      this.flat(pts, yt, true, () => [0, 0]);
    }
  }
  build(withColor: boolean): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', packNormals(this.nor));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (withColor) g.setAttribute('color', packColors(this.col));
    g.computeBoundingSphere();
    return g;
  }
  /**
   * Same triangles, split into square ground cells (by triangle centroid) so each chunk has a tight
   * bounding sphere: the renderer then frustum-culls them for the camera and the sun's shadow map.
   */
  buildChunks(withColor: boolean, cell: number): { geo: THREE.BufferGeometry; minX: number; maxX: number; minZ: number; maxZ: number; items?: Int32Array }[] {
    const P = this.pos;
    const nTri = P.length / 9;
    if (!nTri) return [];
    const cells = new Map<number, number[]>();
    for (let t = 0; t < nTri; t++) {
      const o = t * 9;
      const cx = (P[o] + P[o + 3] + P[o + 6]) / 3, cz = (P[o + 2] + P[o + 5] + P[o + 8]) / 3;
      const k = Math.floor(cx / cell) * 4096 + Math.floor(cz / cell);
      let l = cells.get(k);
      if (!l) cells.set(k, (l = []));
      l.push(t);
    }
    const out: { geo: THREE.BufferGeometry; minX: number; maxX: number; minZ: number; maxZ: number; items?: Int32Array }[] = [];
    const tagged = this.items.some((i) => i >= 0);
    for (const tris of cells.values()) {
      const n = tris.length * 3;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      const its = tagged ? new Int32Array(n) : undefined;
      const col = withColor ? new Float32Array(n * 3) : null;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      let v = 0;
      for (const t of tris) {
        for (let k = 0; k < 3; k++, v++) {
          const src = t * 3 + k;
          for (let c = 0; c < 3; c++) {
            pos[v * 3 + c] = P[src * 3 + c];
            nor[v * 3 + c] = this.nor[src * 3 + c];
            if (col) col[v * 3 + c] = this.col[src * 3 + c];
          }
          uv[v * 2] = this.uv[src * 2];
          uv[v * 2 + 1] = this.uv[src * 2 + 1];
          if (its) its[v] = this.items[src] ?? -1;
          const x = pos[v * 3], z = pos[v * 3 + 2];
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', packNormals(nor));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (col) g.setAttribute('color', packColors(col));
      g.computeBoundingSphere();
      out.push({ geo: g, minX, maxX, minZ, maxZ, items: its && its.some((i) => i >= 0) ? its : undefined });
    }
    return out;
  }
}

// ---------------------------------------------------------------- polygon helpers

function pointInRing(r: Ring, x: number, z: number) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function ringArea(r: Ring) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

// ---------------------------------------------------------------- real unit plots (URA conserved buildings)

/** URA Master Plan conserved-building footprints, one per shophouse plot, in a 16 m grid for point lookups. */
interface UraPlot { r: Ring; minX: number; maxX: number; minZ: number; maxZ: number }
let uraPlots: UraPlot[] | null = null;
const uraGrid = new Map<number, number[]>();
const URA_CELL = 16;
const uraKey = (i: number, j: number) => i * 100003 + j;
function uraIndex() {
  if (uraPlots) return uraPlots;
  uraPlots = [];
  for (const flat of URA_UNIT_RINGS) {
    const r: Ring = [];
    for (let i = 0; i + 1 < flat.length; i += 2) r.push([flat[i] / 10, flat[i + 1] / 10]);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of r) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
    const id = uraPlots.length;
    uraPlots.push({ r, minX, maxX, minZ, maxZ });
    for (let i = Math.floor(minX / URA_CELL); i <= Math.floor(maxX / URA_CELL); i++)
      for (let j = Math.floor(minZ / URA_CELL); j <= Math.floor(maxZ / URA_CELL); j++) {
        const k = uraKey(i, j);
        let l = uraGrid.get(k);
        if (!l) uraGrid.set(k, (l = []));
        l.push(id);
      }
  }
  return uraPlots;
}
/** index of the URA plot containing (x, z), or -1 */
function uraAt(x: number, z: number): number {
  const plots = uraIndex();
  const l = uraGrid.get(uraKey(Math.floor(x / URA_CELL), Math.floor(z / URA_CELL)));
  if (!l) return -1;
  for (const id of l) {
    const p = plots[id];
    if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
    if (pointInRing(p.r, x, z)) return id;
  }
  return -1;
}

/** One shophouse unit along a front: [s0, s1] along the edge, its URA plot (-1 = none), and whether s0 is a real party wall. */
interface UnitSpan { s0: number; s1: number; plot: number; wallL: boolean }

/**
 * Cut a street front of length L into units at the real party walls: the URA plot under each point just behind
 * the shopfront line (P(s, depth)) is sampled along the front and the plot changes are bisected to ~2 cm.
 * Stretches with no conserved plot (and very wide plots, e.g. the long side of a corner house) fall back to the
 * procedural ~5.4 m bays, so a front with no URA data splits exactly as before.
 */
function realUnitSpans(L: number, P: (s: number, t?: number) => [number, number], depth: number, ring: Ring): UnitSpan[] {
  const STEP = 0.3;
  // just behind the outline first (an oblique party wall drifts with depth), else behind the shopfront line
  const at = (s: number) => {
    const id = uraAt(...P(s, 0.7));
    return id >= 0 ? id : uraAt(...P(s, depth));
  };
  const plots = uraIndex();
  const own = (id: number) => {
    const p = plots[id];
    return pointInRing(ring, (p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2) || pointInRing(ring, p.r[0][0] * 0.5 + p.r[Math.floor(p.r.length / 2)][0] * 0.5, p.r[0][1] * 0.5 + p.r[Math.floor(p.r.length / 2)][1] * 0.5);
  };
  // plot sequence along the front, sampled a little past both ends so the plot walls nearest the ends are seen
  const EXT = 2.4;
  const n = Math.max(1, Math.ceil((L + 2 * EXT) / STEP));
  const sAt = (i: number) => -EXT + ((i + 0.5) * (L + 2 * EXT)) / n;
  const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(at(sAt(i)));
  const raw: { id: number; a: number; b: number }[] = [];
  for (let i = 0; i < n; i++) {
    const last = raw[raw.length - 1];
    if (last && last.id === ids[i]) continue;
    let a = -EXT;
    if (last) {
      // bisect the change between samples i-1 and i
      let lo = sAt(i - 1), hi = sAt(i);
      for (let k = 0; k < 5; k++) {
        const m = (lo + hi) / 2;
        if (at(m) === last.id) lo = m; else hi = m;
      }
      a = (lo + hi) / 2;
      last.b = a;
    }
    raw.push({ id: ids[i], a, b: L + EXT });
  }
  // The OSM outline and the URA plots can be offset along the street by a metre or two. Where a plot wall lies near
  // an end of this front (a party wall or the plot's corner), the plot walls are fitted to the outline ends by a
  // shift and stretch, so the units keep their real widths and order instead of leaving slivers at the ends.
  const walls = raw.slice(1).map((r) => r.a);
  const nearest = (s: number) => {
    let best = s, bd = 2.2;
    for (const w of walls) if (Math.abs(w - s) < bd) { bd = Math.abs(w - s); best = w; }
    return best;
  };
  let bL = nearest(0), bR = nearest(L);
  if (bR - bL < L * 0.75 || bR - bL > L * 1.33) { bL = 0; bR = L; }
  const map = (x: number) => ((x - bL) * L) / (bR - bL);
  const runs: { id: number; a: number; b: number }[] = [];
  for (const r of raw) {
    const ra = Math.max(0, map(r.a)), rb = Math.min(L, map(r.b));
    if (rb - ra > 0.01) runs.push({ id: r.id, a: ra, b: rb });
  }
  if (!runs.length) runs.push({ id: -1, a: 0, b: L });
  runs[0].a = 0;
  runs[runs.length - 1].b = L;
  // slivers (outline misfit at the ends, gaps between plots) join their neighbours; so does a short run at either
  // end that is a gap or the neighbouring building's plot (seen past an oblique party wall or a corner splay)
  const sliver = (i: number) => {
    const r = runs[i], w = r.b - r.a;
    if (w < 2.4) return true;
    return (i === 0 || i === runs.length - 1) && (w < 3 || (w < 3.6 && (r.id < 0 || !own(r.id))));
  };
  for (;;) {
    let si = -1;
    for (let i = 0; i < runs.length; i++) if (runs.length > 1 && sliver(i) && (si < 0 || runs[i].b - runs[i].a < runs[si].b - runs[si].a)) si = i;
    if (si < 0) break;
    const r = runs[si], pv = runs[si - 1], nx = runs[si + 1];
    if (pv && nx) {
      if (pv.id === nx.id) { pv.b = nx.b; runs.splice(si, 2); continue; }
      const m = (r.a + r.b) / 2;
      pv.b = m; nx.a = m;
    } else if (pv) pv.b = r.b;
    else nx.a = r.a;
    runs.splice(si, 1);
  }
  const out: UnitSpan[] = [];
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i], w = r.b - r.a;
    const k = r.id < 0 ? Math.max(1, Math.round(w / 5.4)) : w > 7.6 ? Math.max(2, Math.round(w / 5.2)) : 1;
    for (let j = 0; j < k; j++)
      out.push({ s0: r.a + (w * j) / k, s1: r.a + (w * (j + 1)) / k, plot: r.id, wallL: j === 0 && i > 0 && r.id >= 0 && runs[i - 1].id >= 0 });
  }
  return out;
}

/** Outward move (m) the building-line survey applied to the footprint edge a->b, 0 if none. */
function surveyMove(b: { p: Ring; c: [number, number] }, ax: number, az: number, bx: number, bz: number): number {
  const rows = BUILDING_LINE_TABLE[`${b.c[0]},${b.c[1]}`];
  if (!rows) return 0;
  const n = b.p.length;
  const near = (p: [number, number], x: number, z: number) => Math.abs(p[0] - x) < 0.05 && Math.abs(p[1] - z) < 0.05;
  for (const [ei, o] of rows[1]) {
    const pa = b.p[ei % n], pb = b.p[(ei + 1) % n];
    if (!pa || !pb) continue;
    if ((near(pa, ax, az) && near(pb, bx, bz)) || (near(pa, bx, bz) && near(pb, ax, az))) return o;
  }
  return 0;
}

function cleanRing(src: Ring): Ring {
  let ring: Ring = src.slice();
  const f = ring[0], l = ring[ring.length - 1];
  if (ring.length > 1 && f[0] === l[0] && f[1] === l[1]) ring = ring.slice(0, -1);
  // drop near-duplicate and collinear vertices
  let changed = true;
  while (changed && ring.length > 3) {
    changed = false;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[(i - 1 + ring.length) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
      const abx = b[0] - a[0], abz = b[1] - a[1], bcx = c[0] - b[0], bcz = c[1] - b[1];
      const lab = Math.hypot(abx, abz), lbc = Math.hypot(bcx, bcz);
      const cross = lab > 0 && lbc > 0 ? Math.abs(abx * bcz - abz * bcx) / (lab * lbc) : 0;
      if (lab < 0.25 || (cross < 0.035 && abx * bcx + abz * bcz > 0)) {
        ring.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return ring;
}

// ---------------------------------------------------------------- shop choice

const KIND = (k: string) => SHOPS.findIndex((s) => s.kind === k);
type Mix = [string, number][];
const MIX_SOUTH_BRIDGE: Mix = [
  ['medical hall', 3], ['money changer', 3], ['clinic', 2], ['goldsmith', 2], ['watches', 2], ['pharmacy', 2], ['optical', 2], ['convenience', 2],
  ['muslim restaurant', 2], ['indian textiles', 1.5], ['spices', 1.5], ['bar', 1.5], ['hotel', 1.5], ['clan association', 1], ['tailor', 2],
  ['kopitiam', 2], ['chicken rice', 2], ['to let', 1], ['closed', 1], ['dim sum', 1.5], ['bakery', 1.5], ['bak kwa', 1.5], ['phones', 1.5],
  ['reflexology', 1], ['provision', 1], ['hardware', 1], ['tea merchant', 1.5], ['joss', 1], ['souvenir', 1], ['cafe', 1], ['dumplings', 1],
];
const MIX_SOUVENIR: Mix = [
  ['souvenir', 5], ['tailor', 2], ['money changer', 1.5], ['bak kwa', 2], ['phones', 1], ['cafe', 1.5], ['dim sum', 1.5], ['dumplings', 1],
  ['medical hall', 1.5], ['joss', 0.6], ['to let', 0.8], ['clinic', 0.5], ['reflexology', 1.5], ['bakery', 1.5], ['convenience', 1], ['hotel', 1], ['tea merchant', 1],
  ['chicken rice', 1], ['watches', 0.6], ['izakaya', 0.6], ['muslim restaurant', 0.8], ['spices', 0.6], ['optical', 0.5],
];
const MIX_FOOD: Mix = [
  ['dim sum', 2], ['dumplings', 2], ['chicken rice', 2], ['kopitiam', 2], ['muslim restaurant', 2], ['izakaya', 1.5], ['bar', 2], ['cafe', 1.5],
  ['souvenir', 2], ['bakery', 1], ['bak kwa', 1], ['hotel', 1], ['reflexology', 1], ['tea merchant', 0.8], ['money changer', 0.6],
];
const MIX_QUIET: Mix = [
  ['souvenir', 2], ['cafe', 2], ['hotel', 2], ['bar', 1.5], ['izakaya', 1.5], ['tailor', 1], ['reflexology', 1], ['tea merchant', 1.5],
  ['joss', 1], ['provision', 1.5], ['dumplings', 1], ['closed', 1.5], ['to let', 1], ['clinic', 1], ['clan association', 1.5],
  ['hardware', 1], ['medical hall', 1], ['kopitiam', 1], ['chicken rice', 0.8], ['spices', 0.6], ['indian textiles', 0.5], ['optical', 0.5],
];
function mixFor(road: string): Mix {
  if (/South Bridge|New Bridge|Eu Tong Sen|Upper Cross|Neil Road|Tanjong Pagar|Maxwell/.test(road)) return MIX_SOUTH_BRIDGE;
  if (/Pagoda|Trengganu|Temple Street|Sago Street/.test(road)) return MIX_SOUVENIR;
  if (/Smith|Keong Saik|Club Street|Amoy|Boon Tat|Ann Siang/.test(road)) return MIX_FOOD;
  return MIX_QUIET;
}

// vertical signboards (details atlas index) that make sense for each shop
const VSIGN_FOR: Record<string, number[]> = {
  'medical hall': [1, 13, 28, 7, 10], clinic: [6, 0, 24], goldsmith: [2], 'tea merchant': [3, 7], hotel: [4], 'bak kwa': [5, 7],
  provision: [8], kopitiam: [20, 9], tailor: [11], joss: [12], 'dim sum': [14, 29], bakery: [15, 7], reflexology: [16],
  'money changer': [17], watches: [18], hardware: [19], 'chicken rice': [21], 'clan association': [22, 25], optical: [23],
  dumplings: [14], phones: [30], souvenir: [31],
};

// ---------------------------------------------------------------- layer

/** Every shop unit placed on the street (front-line midpoint, outward normal, SHOPS index): read by the HUD sign-reading prompt. */
export const SHOP_SIGNS: { x: number; z: number; nx: number; nz: number; shop: number }[] = [];

/**
 * Which builder owns each outline edge of every kit building, recorded as it is built:
 *  - row-front: the kit's shopfront units (specForUnit), hero-front: a hand-built hero unit (facades/hero)
 *  - street-return: an exposed edge the street sees, built as the row's front carried round the corner
 *  - rear: the plain rear type (rearSpec), party: a party wall, hero-rear: left to the hero unit's own rear block
 * The scene audit reads it (window.__zbEdgeOwners) and tools/audit/owners.json pins the owner of the edges that
 * matter, so a change that hands a street face to another builder fails gate:audit instead of passing silently.
 */
export type EdgeOwner = 'row-front' | 'hero-front' | 'street-return' | 'rear' | 'party' | 'hero-rear';
export const EDGE_OWNERS: { x: number; z: number; nx: number; nz: number; len: number; owner: EdgeOwner }[] = [];
(globalThis as any).__zbEdgeOwners = EDGE_OWNERS;
const own = (e: { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; len: number }, owner: EdgeOwner) =>
  EDGE_OWNERS.push({ x: +((e.ax + e.bx) / 2).toFixed(1), z: +((e.az + e.bz) / 2).toFixed(1), nx: +e.nx.toFixed(2), nz: +e.nz.toFixed(2), len: +e.len.toFixed(1), owner });

export interface ShophouseLayerResult {
  /** cleaned footprints that were replaced (for the tile clip mask) */
  replaced: Ring[];
  /** the original OSM rings (by reference) of every replaced building */
  replacedSrc: Ring[];
  /** collision rings: ground-floor footprints (behind the five-foot way) + columns */
  colliders: Ring[];
}

interface Edge {
  ax: number; az: number; bx: number; bz: number;
  len: number;
  nx: number; nz: number; // outward
  rx: number; rz: number; // viewer's right when facing the wall (= (nz,-nx))
  kind: 'front' | 'exposed' | 'party';
  road: string;
  pedestrian: boolean;
  /** an exposed edge the street sees (a corner return onto a pedestrian street, a minor road or an open
   * junction): built as a return of the row's front, not as a plain back wall */
  street?: boolean;
}

export async function buildShophouseLayer(
  scene: THREE.Scene,
  buildings: OsmBuilding[],
  skip: (cx: number, cz: number) => boolean,
  roads: OsmRoad[] = [],
  extraSolids: Ring[] = [],
  /** Called every ~60 ms of building work with the fraction done; the build waits for it, so the
   * loading screen, network callbacks and the tile traversal get the main thread in between. */
  pause?: (frac: number) => Promise<void>
): Promise<ShophouseLayerResult> {
  ffwLights.length = 0;
  resetHeroUnits();
  LIT_WINDOWS.length = 0;
  // ?heroObjects=1 (objects/switch.ts): A-frames for the menu cards, kumquats for the plant cards at
  // New Year, the photographed barrel-lantern strings at New Year; collected here, added after the loop
  const heroObj = heroObjectsEnabled();
  const heroCny = heroObj && seasonFor().season === 'cny';
  const aframeMats: THREE.Matrix4[] = [], kumquatMats: THREE.Matrix4[] = [];
  const heroAt: { aframe: number[][]; kumquat: number[][] } = { aframe: [], kumquat: [] }; // [x, z, nx, nz] for proof cameras
  const lanternCands: { d: number; ms: THREE.Matrix4[]; ts: THREE.Matrix4[] }[] = [];
  resetShopOpenings();
  resetHeroShopfronts();
  EDGE_OWNERS.length = 0;
  SHOP_SIGNS.length = 0;
  resetShopAssignment();
  const replaced: Ring[] = [];
  const replacedSrc: Ring[] = [];
  const colliders: Ring[] = [];
  // Shop signs (src/game/signs): real sign types with their own lettering. They need the bundled sign
  // typefaces; if those fail to load the old flat boards are drawn instead (a canvas would silently
  // letter the new signs in a fallback face).
  const newSigns = await loadShopSignFonts();
  const atl = buildShopAtlases(!newSigns);


  // ---- spatial lookups: every footprint (for party-wall tests) and every road segment
  const CELL = 24;
  const key = (i: number, j: number) => i * 100003 + j;
  const solids: { r: Ring; minX: number; maxX: number; minZ: number; maxZ: number; id: number }[] = [];
  const solidGrid = new Map<number, number[]>();
  const addSolid = (r: Ring, id: number) => {
    if (!r || r.length < 3) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of r) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    const si = solids.length;
    solids.push({ r, minX, maxX, minZ, maxZ, id });
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++)
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
        const k = key(i, j);
        if (!solidGrid.has(k)) solidGrid.set(k, []);
        solidGrid.get(k)!.push(si);
      }
  };
  buildings.forEach((b, i) => addSolid(b.p, i));
  extraSolids.forEach((r) => addSolid(r, -1));
  const inOther = (x: number, z: number, self: number) => {
    const l = solidGrid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!l) return false;
    for (const si of l) {
      const s = solids[si];
      if (s.id === self || x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
      if (pointInRing(s.r, x, z)) return true;
    }
    return false;
  };
  interface Seg { ax: number; az: number; bx: number; bz: number; w: number; name: string; ped: boolean; minor: boolean }
  const segs: Seg[] = [];
  const segGrid = new Map<number, number[]>();
  for (const r of roads) {
    const minor = r.k === 'service' && !r.n;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const si = segs.length;
      segs.push({ ax, az, bx, bz, w: r.w, name: r.n || '', ped: r.k === 'pedestrian', minor });
      for (let ci = Math.floor((Math.min(ax, bx) - 16) / CELL); ci <= Math.floor((Math.max(ax, bx) + 16) / CELL); ci++)
        for (let cj = Math.floor((Math.min(az, bz) - 16) / CELL); cj <= Math.floor((Math.max(az, bz) + 16) / CELL); cj++) {
          const k = key(ci, cj);
          if (!segGrid.has(k)) segGrid.set(k, []);
          segGrid.get(k)!.push(si);
        }
    }
  }
  /** nearest road that this facade faces: returns null when none within the frontage band */
  const facingRoad = (mx: number, mz: number, nx: number, nz: number, dx: number, dz: number) => {
    const l = segGrid.get(key(Math.floor(mx / CELL), Math.floor(mz / CELL)));
    if (!l) return null;
    let best: Seg | null = null, bestD = Infinity;
    for (const si of l) {
      const s = segs[si];
      const sx = s.bx - s.ax, sz = s.bz - s.az;
      const sl = Math.hypot(sx, sz);
      if (sl < 0.5) continue;
      const t = Math.max(0, Math.min(1, ((mx - s.ax) * sx + (mz - s.az) * sz) / (sl * sl)));
      const qx = s.ax + sx * t - mx, qz = s.az + sz * t - mz;
      const along = qx * nx + qz * nz; // distance in front of the facade
      const side = Math.abs(qx * dx + qz * dz);
      const par = Math.abs((sx * dx + sz * dz) / sl);
      if (along <= 0.5 || along > s.w / 2 + 9 || side > 6 || par < 0.5) continue;
      const d = along - s.w / 2 + (s.minor ? 6 : 0);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  };

  /** a road (of any kind) passes within its half width + 4 m of (x, z) */
  const roadNear = (x: number, z: number) => {
    const l = segGrid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!l) return false;
    for (const si of l) {
      const s = segs[si];
      const sx = s.bx - s.ax, sz = s.bz - s.az, sl2 = sx * sx + sz * sz;
      if (sl2 < 0.25) continue;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * sx + (z - s.az) * sz) / sl2));
      if (Math.hypot(s.ax + sx * t - x, s.az + sz * t - z) < s.w / 2 + 4) return true;
    }
    return false;
  };

  // ---- buckets (one per material)
  const shopB = new Bucket();
  const signB = new Bucket();
  const signLitB = new Bucket(); // backlit / neon boxes
  const bladeB = new Bucket(); // projecting blade signs (own atlas)
  const upperB = new Bucket();
  const goodsB = new Bucket();
  const floorB = [new Bucket(), new Bucket(), new Bucket(), new Bucket()];
  const plasterB = new Bucket(); // vertex coloured: columns, beams, ceilings, side walls, ledges, parapets
  const propB = new Bucket(); // vertex coloured furniture, pots, AC units
  /** Five-foot-way clutter the car can knock over (props/clutter.ts): tag the triangles built until the next call. */
  const tagItem = (x?: number, z?: number, r = 0.4, keep = 0.96, color = 0x777777) => {
    const id = x === undefined || z === undefined ? -1 : clutterLayer.register(x, z, r, keep, color);
    propB.item = id;
    goodsB.item = id;
  };
  const acB = new Bucket(); // AC units on upper floors: same material as props, but never distance-hidden
  const lanternB = new Bucket(); // emissive lanterns
  const detailB = new Bucket(); // plaster friezes + vertical signboards (details atlas)
  const roofTileB = new Bucket();
  const roofFlatB = new Bucket();
  const glassRoomB = new Bucket(); // interior-mapped upper-floor glass (colour = room code)
  const backlitB = new Bucket(); // backing behind shut louvres of lit rooms (uv = light kind, seed)
  const glassShopB = new Bucket(); // interior-mapped glazed shopfronts
  const openShopB = new Bucket(); // interior-mapped open shopfronts (no glass)
  const tileB = new Bucket(); // Peranakan glazed tiles
  const trimB = new Bucket(); // fine plaster mouldings (architraves, sills, hoods, capitals): hidden past ~90 m
  const brickB = new Bucket(); // exposed face-brick wall fields (surveyed units only)
  const tubeB = new Bucket(); // emissive tube lights and lamp lenses
  const leaves: { m: THREE.Matrix4; c: THREE.Color; x: number; z: number }[] = [];
  const potShrubs: { g: THREE.BufferGeometry; x: number; z: number }[] = []; // leaf-card shrubs in pots
  // facade system (src/game/facades): fine relief is left out on the low tier
  const lowTier = (() => {
    try {
      const q = new URLSearchParams(location.search);
      const t = q.get('tier') ?? q.get('gfx') ?? (localStorage.getItem('zb.gfx') !== 'auto' ? localStorage.getItem('zb.gfx') : null);
      if (t && t !== 'auto') return t === 'low';
      return (localStorage.getItem('zb.gfx.auto') ?? '').startsWith('low');
    } catch { return false; }
  })();
  const signLayer = newSigns ? new SignLayer({ low: lowTier }) : null;
  const partInst = new Map<PartName, { m: number[]; c: number[] }[]>();
  const unitSinks: UnitSinks = {
    plaster: plasterB, trim: trimB, glass: glassRoomB, tile: tileB, backlit: backlitB, prop: propB,
    plant: (x, y, z, size, seed) => potPlant(x, y, z, size, seed),
    leaf: (m, c, x, z) => leaves.push({ m, c: c.clone(), x, z }),
    part: (name, m, c) => {
      let l = partInst.get(name);
      if (!l) partInst.set(name, (l = []));
      l.push({ m, c });
    },
  };
  const SHUTTER_COLS = ['#5a3b26', '#6b4a2e', '#7a5532', '#4e3424', '#634632', '#80603f', '#2f4a3a', '#34483c', '#3a4f42', '#5f625f', '#6f6c66', '#4c5250'];

  const CREAM = new THREE.Color('#f3ecdc');
  const facade = (ci: number) => new THREE.Color(FACADE_COLOURS[ci]);
  const mixc = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, t);

  // placed units for no-repeat checks
  const placed: { x: number; z: number; shop: number; ci: number }[] = [];
  const placedGrid = new Map<number, number[]>();
  const PC = 30;
  const nearSame = (x: number, z: number, test: (p: { shop: number; ci: number }) => boolean, R: number) => {
    let best = Infinity;
    const i0 = Math.floor(x / PC), j0 = Math.floor(z / PC);
    const span = Math.ceil(R / PC);
    for (let i = i0 - span; i <= i0 + span; i++)
      for (let j = j0 - span; j <= j0 + span; j++) {
        const l = placedGrid.get(key(i, j));
        if (!l) continue;
        for (const pi of l) {
          const p = placed[pi];
          if (!test(p)) continue;
          const d = Math.hypot(p.x - x, p.z - z);
          if (d < best) best = d;
        }
      }
    return best;
  };
  const place = (x: number, z: number, shop: number, ci: number) => {
    const k = key(Math.floor(x / PC), Math.floor(z / PC));
    if (!placedGrid.has(k)) placedGrid.set(k, []);
    placedGrid.get(k)!.push(placed.length);
    placed.push({ x, z, shop, ci });
  };
  const pickShop = (x: number, z: number, road: string, seed: number) => {
    const mix = mixFor(road).map(([k, w]) => [KIND(k), w] as [number, number]).filter(([i]) => i >= 0);
    // deterministic weighted order: sample keys -log(u)/w
    const order = mix
      .map(([i, w], n) => ({ i, k: -Math.log(Math.max(1e-6, hash(seed * 13.7 + n * 3.1))) / w }))
      .sort((a, b) => a.k - b.k)
      .map((o) => o.i);
    let bestI = order[0], bestD = -1;
    for (const i of order) {
      const d = nearSame(x, z, (p) => p.shop === i, 70);
      if (d >= 70) return i;
      if (d > bestD) { bestD = d; bestI = i; }
    }
    return bestI;
  };
  const pickColour = (x: number, z: number, seed: number) => {
    let bestI = 0, bestD = -1;
    for (let n = 0; n < 32; n++) {
      const ci = Math.floor(hash(seed * 7.3 + n * 1.7) * FACADE_COLOURS.length);
      const d = nearSame(x, z, (p) => p.ci === ci, 22);
      if (d >= 22) return ci;
      if (d > bestD) { bestD = d; bestI = ci; }
    }
    return bestI;
  };

  // goods tile sizes (width, height) in metres
  const GOODS_SIZE: Record<number, [number, number]> = {
    0: [1.4, 1.9], 1: [1.2, 1.85], 2: [1.5, 1.05], 3: [1.4, 1.15], 4: [1.3, 2.0], 5: [0.55, 1.0], 6: [1.4, 1.25], 7: [1.2, 1.0], 8: [1.2, 0.95], 9: [1.1, 1.25],
  };
  const colKeys = new Set<string>();


  // ------------------------------------------------------------ per-building
  let lastPause = performance.now();
  for (let bi = 0; bi < buildings.length; bi++) {
    if (pause && performance.now() - lastPause > 60) {
      await pause(bi / buildings.length);
      lastPause = performance.now();
    }
    const b = buildings[bi];
    if (!b.p || b.p.length < 3) continue;
    const [cx, cz] = b.c;
    // 450 m build radius; the China St row past it carries Lai Huat (sign confirmed in Street View)
    if (Math.hypot(cx, cz) > 450 && Math.hypot(cx + 368.2, cz - 266.9) > 0.5) continue;
    const h = b.h || 12;
    // Taller buildings stay as the real Google photogrammetry
    // (OSM tags many 3-storey heritage rows at 16.2 m, so allow a little slack for those)
    if (h > (b.s === 'shophouse' ? 17 : 16)) continue;
    // Non-shophouse blocks (theatres, offices, malls, institutions) go to plainBuildings instead
    if (b.s !== 'shophouse') continue;
    if (skip(cx, cz)) continue;
    // Religious and heritage buildings keep their real photogrammetry
    if (b.n && /temple|mosque|kuil|masjid/i.test(b.n)) continue;
    // OSM block at the Maxwell MRT junction has no building in the real 3D scan
    if (b.s !== 'shophouse' && Math.hypot(cx + 31.7, cz + 2.2) < 3) continue;
    const ring = cleanRing(b.p);
    if (ring.length < 3) continue;
    // Ya Kuan Kaya Toast (Erskine Rd) is a plain gable-ended block, built in cornerFeatures: claim the outline so nothing else builds there
    if (Math.hypot(cx + 52.4, cz - 34.8) < 1.5) { replaced.push(ring); replacedSrc.push(b.p); colliders.push(ring); continue; }
    const area = Math.abs(ringArea(ring));
    if (area < 12) continue;

    const floors = Math.max(1, Math.min(2, Math.round((h - GROUND_H) / FLOOR_H)));
    let top = GROUND_H + floors * FLOOR_H;
    const N = ring.length;
    const bseed = cx * 0.37 + cz * 1.91;

    // ---- classify edges
    const edges: Edge[] = [];
    for (let i = 0; i < N; i++) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[(i + 1) % N];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      let nx = dz / len, nz = -dx / len;
      if (pointInRing(ring, (ax + bx) / 2 + nx * 0.15, (az + bz) / 2 + nz * 0.15)) { nx = -nx; nz = -nz; }
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      let kind: Edge['kind'] = 'exposed';
      let road = '', ped = false;
      // party wall: something else sits right against this edge (sample a few points)
      let blocked = 0;
      for (const t of [0.25, 0.5, 0.75]) if (inOther(ax + dx * t + nx * 0.9, az + dz * t + nz * 0.9, bi)) blocked++;
      if (blocked >= 2) kind = 'party';
      else {
        // an edge the building-line survey moved inward is still judged from where it stood, so a set-back
        // front keeps its shopfronts (otherwise e.g. Bee Hock Guan / Cang-Ai lose their units)
        const back = Math.max(0, -surveyMove(b, ax, az, bx, bz));
        const s = facingRoad(mx + nx * back, mz + nz * back, nx, nz, dx / len, dz / len);
        if (s && !s.minor) {
          kind = 'front';
          road = s.name;
          ped = s.ped;
        }
      }
      // A corner return: an exposed edge the street looks at. It faces a pedestrian street or a minor road with
      // nothing built within 11 m in front of it (a back lane has the next row 4-8 m away), or open ground.
      let street = false;
      if (kind === 'exposed' && len >= 3) {
        const s = facingRoad(mx, mz, nx, nz, dx / len, dz / len);
        let open = true;
        for (const t of [0.3, 0.5, 0.7]) for (const d of [2.5, 5, 8, 11]) if (inOther(ax + dx * t + nx * d, az + dz * t + nz * d, bi)) open = false;
        street = open && (!!s || roadNear(mx + nx * 6, mz + nz * 6));
      }
      edges.push({ ax, az, bx, bz, len, nx, nz, rx: nz, rz: -nx, kind, road, pedestrian: ped, street });
    }
    // fronts need a minimum length to carry a walkway (short jogs between two fronts keep it)
    for (let i = 0; i < N; i++) {
      const e = edges[i];
      if (e.kind === 'front' && e.len < 2.2) {
        const p = edges[(i - 1 + N) % N], n = edges[(i + 1) % N];
        if (!(p.kind === 'front' && n.kind === 'front')) e.kind = 'exposed';
      }
    }

    // ---- inset ring: front edges pushed in by the five-foot way depth
    const off = edges.map((e) => (e.kind === 'front' ? FFW : 0));
    const inset: [number, number][] = [];
    for (let i = 0; i < N; i++) {
      const e0 = edges[(i - 1 + N) % N], e1 = edges[i];
      const d0 = off[(i - 1 + N) % N], d1 = off[i];
      const [vx, vz] = ring[i];
      if (!d0 && !d1) { inset.push([vx, vz]); continue; }
      const c0 = vx * e0.nx + vz * e0.nz - d0;
      const c1 = vx * e1.nx + vz * e1.nz - d1;
      const det = e0.nx * e1.nz - e0.nz * e1.nx;
      let px: number, pz: number;
      if (Math.abs(det) < 0.25) {
        const d = Math.max(d0, d1);
        const nx = d1 ? e1.nx : e0.nx, nz = d1 ? e1.nz : e0.nz;
        px = vx - nx * d; pz = vz - nz * d;
      } else {
        px = (c0 * e1.nz - c1 * e0.nz) / det;
        pz = (e0.nx * c1 - e1.nx * c0) / det;
        if (Math.hypot(px - vx, pz - vz) > FFW * 2.6) {
          px = vx - (e0.nx * d0 + e1.nx * d1); pz = vz - (e0.nz * d0 + e1.nz * d1);
        }
      }
      inset.push([px, pz]);
    }
    let ffwOk = off.some((d) => d > 0);
    if (ffwOk) {
      const ia = ringArea(inset), oa = ringArea(ring);
      if (Math.sign(ia) !== Math.sign(oa) || Math.abs(ia) < Math.abs(oa) * 0.3) ffwOk = false;
      for (let i = 0; i < N && ffwOk; i++) {
        const a = inset[i], c = inset[(i + 1) % N], e = edges[i];
        const along = (c[0] - a[0]) * (e.bx - e.ax) + (c[1] - a[1]) * (e.bz - e.az);
        if (along < -0.05 * e.len) ffwOk = false;
      }
    }
    if (!ffwOk) for (let i = 0; i < N; i++) inset[i] = [ring[i][0], ring[i][1]];
    const D = ffwOk ? FFW : 0;

    // building-wide choices
    const floorKind = ffwFloorKind(hash(bseed * 3.3));
    const bci = pickColour(cx, cz, bseed);
    place(cx, cz, -1, bci);

    // The two-storey Tanjong Pagar Rd row is the early type (Street View): no parapet on the street
    // front; the clay-tile roof runs down to a projecting eave over the cornice.
    let mainFront: Edge | null = null;
    for (const e of edges) if (e.kind === 'front' && (!mainFront || e.len > mainFront.len)) mainFront = e;
    const rowStyle = styleFor(mainFront?.road ?? '', floors, bseed);
    const rowUniform = hash(bseed * 4.4) < 0.45; // a row repainted as one, or unit by unit
    let rowHero: ReturnType<typeof heroSpecsForFront>[number];
    if (mainFront) {
      const m = mainFront, la = (m.bx - m.ax) * m.rx + (m.bz - m.az) * m.rz > 0;
      rowHero = heroSpecsForFront([0, m.len], la ? m.ax : m.bx, la ? m.az : m.bz, m.rx, m.rz, m.nx, m.nz)[0];
    }
    const rowSpec = mainFront ? specForUnit(mainFront.road, floors, bseed, null, rowStyle, rowHero) : null;
    // Hero-method street (facades/hero, ?hero=street): a front edge whose units are all hero units. Where every
    // street front of the building is one, the units bring their own roofs, party walls and rear block, so
    // the kit's roof is left out and its side and rear walls end at the hero eave instead of the kit's storeys.
    const heroEdge = (e: Edge) => e.kind === 'front' && heroMode() === 'street' && heroClaims((e.ax + e.bx) / 2, (e.az + e.bz) / 2, e.nx, e.nz);
    const heroBld = heroMode() === 'street' && edges.some(heroEdge) && edges.every((e) => e.kind !== 'front' || heroEdge(e));
    if (heroBld && mainFront) {
      const he = heroEaveAt((mainFront.ax + mainFront.bx) / 2, (mainFront.az + mainFront.bz) / 2, mainFront.nx, mainFront.nz);
      if (he) top = he - FRIEZE_H;
    }
    // A building with only some hero fronts keeps the kit roof, but no kit plaster may stand above a hero front's own
    // eave: the kit top comes down to the lowest hero eave along those fronts (sampled every 2.5 m), or the kit's eave
    // fascia and gutter hang in the air over the lower hero fronts (golden frame v04: a 20 m strip at 11.8 m over the
    // Pagoda St south row, whose hero fronts end near 10 m)
    // (hero buildings too: their side walls and cornices end at the lowest of their units' eaves, not the middle one's)
    if (heroMode() === 'street') {
      let low = Infinity;
      for (const e of edges) {
        if (e.kind !== 'front') continue;
        for (let d = 1.2; d < e.len - 1.2; d += 2.5) {
          const x = e.ax + ((e.bx - e.ax) * d) / e.len, z = e.az + ((e.bz - e.az) * d) / e.len;
          if (!heroClaims(x, z, e.nx, e.nz)) continue;
          const he = heroEaveAt(x, z, e.nx, e.nz);
          if (he) low = Math.min(low, he);
        }
      }
      if (low < top + FRIEZE_H) top = Math.max(GROUND_H + FLOOR_H * 0.5, low - FRIEZE_H);
    }
    const eaves = heroBld || (!!rowSpec && rowSpec.top === 'eave');
    // side and end walls take the row's wall paint (colours come from the facade specs, never from the old street survey)
    const wallCol = rowSpec ? new THREE.Color().setRGB(...paint(rowSpec.wall)) : facade(bci);
    const eaveEdge = (e: Edge) => eaves && e.kind === 'front' && e.nx * mainFront!.nx + e.nz * mainFront!.nz > 0.9;
    // real party walls met on the street fronts (URA plot boundaries): carried up through the roof as fire walls
    const partyLines: [number, number][] = [];
    const partyNormals: [number, number][] = [];

    // ---- walls
    for (let i = 0; i < N; i++) {
      const e = edges[i];
      const ia = inset[i], ib = inset[(i + 1) % N];
      // Ownership: where every street front of the building is a hero unit, the units build their own rear
      // block up to the back of the plot (facades/hero/far.ts). The kit's rear wall stood 0.5-0.9 m in front
      // of it and hid it (scene audit, occluders): the hand-built unit owns the rear, the kit builds none.
      if (heroBld && e.kind === 'exposed' && mainFront && e.nx * mainFront.nx + e.nz * mainFront.nz < -0.5) { own(e, 'hero-rear'); continue; }
      own(e, e.kind === 'party' ? 'party' : e.kind === 'front' ? (heroEdge(e) ? 'hero-front' : 'row-front') : e.street ? 'street-return' : 'rear');
      if (e.kind !== 'front') {
        // ground storey on the inset line, upper storeys on the outline
        const col = e.kind === 'party' ? mixc(wallCol, CREAM, 0.35).multiplyScalar(0.92) : mixc(wallCol, CREAM, 0.2);
        plasterB.setColor(col);
        plasterB.wall(ia[0], ia[1], ib[0], ib[1], 0, CEIL, e.nx, e.nz);
        if (e.kind === 'party') {
          plasterB.wall(e.ax, e.az, e.bx, e.bz, CEIL, top, e.nx, e.nz);
        } else {
          plasterB.wall(e.ax, e.az, e.bx, e.bz, CEIL, GROUND_H, e.nx, e.nz);
          // exposed side/back elevation: windows from the upper atlas, ~5 m per bay
          const nb = Math.max(1, Math.round(e.len / 5));
          // side and rear elevations: plain rendered wall with shuttered openings, built like the fronts
          {
            const la = (e.bx - e.ax) * e.rx + (e.bz - e.az) * e.rz > 0;
            const sx = la ? e.ax : e.bx, sz = la ? e.az : e.bz;
            const penS = new Pen(sx, sz, e.rx, e.rz, e.nx, e.nz);
            const PS = (s: number, t = 0): [number, number] => [sx + e.rx * s - e.nx * t, sz + e.rz * s - e.nz * t];
            // a corner return the street sees is the row's front carried round the corner (its windows, pilasters,
            // courses and cornice, as the conserved corner shophouses have); a back wall is the plain rear type
            const row = rowSpec ?? specForUnit('', floors, bseed, null, rowStyle);
            const rear = e.street ? streetReturnSpec(row) : rearSpec(row, bseed + i * 3.1);
            for (let k = 0; k < nb; k++) buildUnitUpper(unitSinks, { pen: penS, P: PS, s0: (e.len * k) / nb, s1: (e.len * (k + 1)) / nb, y0: GROUND_H, storey: FLOOR_H, floors, frieze: FRIEZE_H, spec: rear, seed: bseed * 1.7 + i * 9.1 + k * 3.3, detail: lowTier ? 0 : 1, endL: !!e.street && k === 0, endR: !!e.street && k === nb - 1, plain: !e.street });
          }
          for (let k = 0; k < nb; k++) {
            const t0 = k / nb, t1 = (k + 1) / nb;
            const x0 = e.ax + (e.bx - e.ax) * t0, z0 = e.az + (e.bz - e.az) * t0;
            const x1 = e.ax + (e.bx - e.ax) * t1, z1 = e.az + (e.bz - e.az) * t1;
            // rear/side elevations carry most of the AC condensers
            if (hash(bseed + i * 3.7 + k * 1.3) < 0.55) {
              const f = Math.floor(hash(bseed + k * 9.1 + i) * floors);
              const t = 0.25 + hash(bseed * 1.7 + k) * 0.5;
              const ax2 = x0 + (x1 - x0) * t + e.nx * 0.2, az2 = z0 + (z1 - z0) * t + e.nz * 0.2;
              acUnit(ax2, GROUND_H + f * FLOOR_H + 0.35, az2, -e.nz, e.nx, e.nx, e.nz);
            }
          }
          // exposed end wall at street level: plinth, pilaster lines at the bay breaks, a barred
          // window or a louvred vent per bay, and a downpipe at one corner (not a blank plaster slab)
          const gl = Math.hypot(ib[0] - ia[0], ib[1] - ia[1]);
          // flush end wall (no walkway under an overhang): pilasters and pipe can run to the roof
          const flush = Math.abs((ia[0] - e.ax) * e.nx + (ia[1] - e.az) * e.nz) < 0.3;
          const vTop = flush ? top : CEIL;
          if (gl > 1.5) {
            const gx = (t: number, o = 0.03): [number, number] => [ia[0] + (ib[0] - ia[0]) * t + e.nx * o, ia[1] + (ib[1] - ia[1]) * t + e.nz * o];
            const ux = (ib[0] - ia[0]) / gl, uz = (ib[1] - ia[1]) / gl;
            const [mx, mz] = gx(0.5);
            plasterB.setColor(mixc(wallCol, new THREE.Color('#6f6a62'), 0.55));
            plasterB.box(mx, 0, mz, gl, 0.08, 0.45, ux, uz); // plinth
            const gb = Math.max(1, Math.round(gl / 3.2));
            plasterB.setColor(mixc(wallCol, CREAM, 0.6));
            for (let k = 0; k <= gb; k++) {
              const [px, pz] = gx(Math.min(0.98, Math.max(0.02, k / gb)), 0.05);
              plasterB.box(px, 0.45, pz, 0.32, 0.1, vTop - 0.45, ux, uz); // pilaster strip
            }
            for (let k = 0; k < gb; k++) {
              const t = (k + 0.5) / gb;
              const hv = hash(bseed * 2.9 + i * 5.3 + k);
              if (hv < 0.5) {
                // small barred window with a sill
                const [wx, wz] = gx(t, 0.04);
                propB.setColor('#c9c4b6'); // frame
                propB.box(wx, 1.3, wz, 1.0, 0.05, 1.1, ux, uz);
                propB.setColor('#3a454c'); // glass
                propB.box(wx + e.nx * 0.01, 1.35, wz + e.nz * 0.01, 0.9, 0.05, 1.0, ux, uz);
                propB.setColor('#7d8286');
                for (let b2 = 0; b2 < 5; b2++) {
                  const [bx3, bz3] = gx(t + ((b2 - 2) * 0.18) / gl, 0.09);
                  propB.box(bx3, 1.35, bz3, 0.025, 0.025, 1.0, ux, uz);
                }
                plasterB.setColor(CREAM);
                const [sx4, sz4] = gx(t, 0.08);
                plasterB.box(sx4, 1.27, sz4, 1.05, 0.14, 0.08, ux, uz);
              } else if (hv < 0.8) {
                // louvred vent grille high on the wall
                const [vx2, vz2] = gx(t, 0.04);
                propB.setColor('#5d6266');
                propB.box(vx2, 2.55, vz2, 0.6, 0.05, 0.45, ux, uz);
                propB.setColor('#2b2e31');
                for (let l = 0; l < 4; l++) propB.box(vx2 + e.nx * 0.03, 2.6 + l * 0.1, vz2 + e.nz * 0.03, 0.54, 0.02, 0.03, ux, uz);
              }
            }
            // downpipe at one end, roof gutter to the drain
            const [dpx, dpz] = gx(hash(bseed + i) < 0.5 ? 0.06 : 0.94, 0.12);
            propB.setColor('#5d625f');
            propB.lathe(dpx, dpz, [[0.05, 0.05], [0.05, flush ? top + FRIEZE_H : CEIL]], 6, 0, false);
          }
        }
      } else {
        buildFront(e, ia, ib, i);
      }
      // frieze band (fronts paint theirs per unit), moulded cornice, parapet with coping
      if (e.kind === 'party') {
        plasterB.setColor(mixc(wallCol, CREAM, 0.35).multiplyScalar(0.92));
        plasterB.wall(e.ax, e.az, e.bx, e.bz, top, top + FRIEZE_H, e.nx, e.nz);
      }
      if (e.kind === 'exposed' && !e.street) cornice(e.ax, e.az, e.bx, e.bz, e.nx, e.nz, top + FRIEZE_H); // fronts and street returns carry their own, unit by unit
      if (eaveEdge(e)) continue; // eaves front: the roof sits on the cornice
      plasterB.setColor(e.kind === 'party' ? mixc(wallCol, CREAM, 0.35).multiplyScalar(0.92) : mixc(wallCol, CREAM, 0.25));
      plasterB.wall(e.ax, e.az, e.bx, e.bz, top + FRIEZE_H, top + PARAPET_TOP, e.nx, e.nz);
      plasterB.setColor(mixc(CREAM, new THREE.Color('#8a8a84'), 0.35));
      plasterB.box((e.ax + e.bx) / 2 + e.nx * 0.04, top + PARAPET_TOP, (e.az + e.bz) / 2 + e.nz * 0.04, e.len + 0.08, 0.32, 0.07, -e.rx, -e.rz);
    }

    function buildFront(e: Edge, ia: [number, number], ib: [number, number], ei: number) {
      // left end (as seen from the street) and along-axis r
      const leftIsA = (e.bx - e.ax) * e.rx + (e.bz - e.az) * e.rz > 0;
      const Lx = leftIsA ? e.ax : e.bx, Lz = leftIsA ? e.az : e.bz;
      const L = e.len;
      const pen = new Pen(Lx, Lz, e.rx, e.rz, e.nx, e.nz);
      const P = (s: number, t = 0): [number, number] => [Lx + e.rx * s - e.nx * t, Lz + e.rz * s - e.nz * t];
      const sOf = (p: [number, number]) => (p[0] - Lx) * e.rx + (p[1] - Lz) * e.rz;
      const sa = sOf(ia), sb = sOf(ib);
      const sIn0 = Math.min(sa, sb), sIn1 = Math.max(sa, sb);
      const clampIn = (s: number) => Math.max(sIn0, Math.min(sIn1, s));
      const prevE = edges[(ei - 1 + N) % N], nextE = edges[(ei + 1) % N];
      const leftAdj = leftIsA ? prevE : nextE, rightAdj = leftIsA ? nextE : prevE;

      // units at the real URA party walls (procedural ~5.4 m bays where there is no conserved plot)
      const spans = L < 2.2 ? [] : realUnitSpans(L, P, Math.max(1.2, D + 0.6), ring);
      const nUnits = spans.length;
      const unitShops: number[] = [];
      const bounds: number[] = nUnits ? [...spans.map((u) => u.s0), L] : [0, L];
      if (nUnits) for (const u of spans) if (u.wallL) { partyLines.push(P(u.s0)); partyNormals.push([e.nx, e.nz]); }
      const heroSpecs = heroSpecsForFront(bounds, Lx, Lz, e.rx, e.rz, e.nx, e.nz);
      let grpPlot = -2, grpCi = bci;
      const heroSpan: [number, number][] = [];
      const flUV = (x: number, z: number): [number, number] => [((x - Lx) * e.rx + (z - Lz) * e.rz) / 0.8, ((x - Lx) * -e.nx + (z - Lz) * -e.nz) / 0.8];

      // real business for each unit (OSM + Street View), else a neutral filler: see getShopForUnit. The bays of one
      // wide plot (a double unit cut into two bays) are one business: a real record found in one runs across the other.
      // Long side elevations of deep corner plots keep their own fillers.
      const picks: { shop: number; tpl: number }[] = [];
      const logAt: number[] = [];
      for (let k = 0; k < nUnits; k++) {
        const s0 = bounds[k], s1 = bounds[k + 1], mid = P((s0 + s1) / 2);
        picks.push(getShopForUnit(mid[0], mid[1], e.nx, e.nz, e.road, bseed * 1.3 + ei * 17.1 + k * 5.7, (s1 - s0) / 2));
        logAt.push(UNIT_LOG.length - 1);
      }
      for (let k = 0; k < nUnits; k++) {
        if (spans[k].plot < 0 || SHOPS[picks[k].shop].real) continue;
        if (spans.filter((u) => u.plot === spans[k].plot).length !== 2) continue;
        for (const j of [k - 1, k + 1]) {
          if (j < 0 || j >= nUnits || spans[j].plot !== spans[k].plot || !SHOPS[picks[j].shop].real) continue;
          picks[k] = picks[j];
          UNIT_LOG[logAt[k]].shop = picks[j].shop;
          break;
        }
      }

      for (let k = 0; k < bounds.length - 1; k++) {
        const s0 = bounds[k], s1 = bounds[k + 1], w = s1 - s0;
        const mid = P((s0 + s1) / 2);
        const useed = bseed * 1.3 + ei * 17.1 + k * 5.7;
        const hasShop = nUnits > 0;
        const unitPick = hasShop ? picks[k] : { shop: KIND('closed'), tpl: KIND('closed') };
        const shop = unitPick.tpl; // front template (shopfront + interior atlases)
        const signShop = unitPick.shop; // signboard / SHOP_SIGNS entry
        // one colour per real plot (a wide plot's bays share it), else per unit
        const plot = nUnits ? spans[k].plot : -1;
        const ci = nUnits <= 1 ? bci : plot >= 0 && plot === grpPlot ? grpCi : pickColour(mid[0], mid[1], useed + 0.5);
        grpPlot = plot; grpCi = ci;
        // opt-in hero units (src/game/facades/hero): this unit's own front is left out and the hero model stands here
        const isHero = hasShop && e.kind === 'front' && heroClaims(mid[0], mid[1], e.nx, e.nz);
        place(mid[0], mid[1], hasShop ? shop : -1, ci);
        if (hasShop) { const lg = UNIT_LOG[logAt[k]]; lg.b = bi; lg.w = Math.round(w * 100) / 100; lg.ura = plot; lg.L = Math.round(L * 10) / 10; lg.k = k; }
        if (isHero) {
          const [hx, hz] = P((s0 + s1) / 2, 0);
          // depth of the plot behind the middle of the front
          let dep = 2;
          while (dep < 45 && pointInRing(ring, hx - e.nx * (dep + 0.5), hz - e.nz * (dep + 0.5))) dep += 0.5;
          const en = SHOPS[unitPick.shop];
          registerHeroFront({
            x: hx, z: hz, rx: e.rx, rz: e.rz, nx: e.nx, nz: e.nz, width: w, depth: dep,
            shop: en && en.layout !== 'none' && (en.cn || en.en) ? { cn: en.cn ?? '', en: en.en ?? '', bg: en.bg, fg: en.fg, kind: en.kind, shutter: en.front === 'shutter' } : undefined,
          });
          heroSpan.push([s0, s1]);
          unitShops.push(-1);
          continue;
        }
        if (hasShop && signShop >= 0) SHOP_SIGNS.push({ x: mid[0], z: mid[1], nx: e.nx, nz: e.nz, shop: signShop });
        // The unit's facade spec (src/game/facades): hero rows first, then the row's style and street palette.
        // The older street survey (UNIT_LOOKS) is no longer read here: colours come from dated Commons photos only.
        const look = null as UnitLook | null;
        const spec = specForUnit(e.road, floors, rowUniform ? bseed : useed, null, rowStyle, heroSpecs[k]);
        spec.top = eaves ? 'eave' : spec.top === 'eave' ? 'parapet' : spec.top;
        const fcol = new THREE.Color().setRGB(...paint(spec.wall));
        const entry = SHOPS[signShop];
        unitShops.push(-1); // no invented vertical signboards

        // --- walkway floor & ceiling (polygon between column line and shopfront line)
        if (D > 0) {
          const poly: [number, number][] = [P(s0), P(s1), P(clampIn(s1), D), P(clampIn(s0), D)];
          const fk = nUnits > 1 ? ffwFloorKind(hash(useed * 2.9)) : floorKind;
          floorB[fk].flat(poly, FLOOR_Y, true, flUV);
          plasterB.setColor(mixc(CREAM, new THREE.Color('#d8d2c4'), 0.5));
          plasterB.flat(poly, CEIL, false);
          // fascia beam: underside + inner face
          plasterB.setColor(mixc(fcol, CREAM, 0.55).multiplyScalar(0.9));
          plasterB.flat([P(s0), P(s1), P(s1, BEAM_D), P(s0, BEAM_D)], BEAM_B, false);
          const [b0x, b0z] = P(s0, BEAM_D), [b1x, b1z] = P(s1, BEAM_D);
          plasterB.wall(b0x, b0z, b1x, b1z, BEAM_B, CEIL, -e.nx, -e.nz);
        }
        // fascia front face, in the wall paint
        plasterB.setColor(fcol);
        const [f0x, f0z] = P(s0), [f1x, f1z] = P(s1);
        plasterB.wall(f0x, f0z, f1x, f1z, D > 0 ? BEAM_B : CEIL, GROUND_H, e.nx, e.nz);

        // --- shopfront on the inset line
        const c0 = clampIn(s0), c1 = clampIn(s1);
        // built by the hero shop fronts (shopfrontHero.ts): the opening and the five-foot way in front are theirs
        let heroUnit = false;
        // a plain wall drawn here on the shopfront line (what the letterbox and the number plate are fixed to)
        let wallAtD = false;
        if (c1 - c0 > 0.2) {
          const [q0x, q0z] = P(c0, D), [q1x, q1z] = P(c1, D);
          const wallFront = look?.front ?? (hasShop && (entry.front === 'door' || entry.front === 'wall') ? entry.front : undefined);
          // a walk-in interior (src/interiors) builds this unit's front and the room behind it
          if (hasShop && claimShopfront(mid[0], mid[1], e.nx, e.nz, [q0x, q0z], [q1x, q1z], D, CEIL, ring)) {
            /* left open */
          } else if (wallFront) {
            doorWall(e, P, c0, c1, D, fcol, look, wallFront === 'door', useed);
            wallAtD = true;
          } else if (hasShop && (entry.front === 'shutter' || entry.front === 'timber') && !(heroShopfrontEnabled() && HERO_STREETS.test(e.road) && c1 - c0 > 2.6 && D > 0)) {
            const [u0, v0, u1, v1] = tileUV(shop % 8, Math.floor(shop / 8), 8, 4);
            const fa = (c0 - s0) / w, fb = (c1 - s0) / w;
            shopB.wall(q0x, q0z, q1x, q1z, FLOOR_Y - 0.04, CEIL, e.nx, e.nz, [u0 + (u1 - u0) * fa, v0, u0 + (u1 - u0) * fb, v1]);
            wallAtD = true;
            if (entry.front === 'shutter') {
              // roller-shutter housing box over the opening
              const [hx, hz] = P((c0 + c1) / 2, D - 0.12);
              propB.setColor('#8d9096');
              propB.box(hx, CEIL - 0.42, hz, c1 - c0 - 0.1, 0.24, 0.32, e.rx, e.rz);
            }
          } else if (hasShop) {
            heroUnit = shopfront(e, P, c0, c1, s0, w, shop, useed, D, { ring, sign: signShop >= 0 ? SHOP_SIGNS.length - 1 : -1, signEntry: entry });
          } else {
            plasterB.setColor(mixc(fcol, CREAM, 0.3));
            plasterB.wall(q0x, q0z, q1x, q1z, 0, CEIL, e.nx, e.nz);
            wallAtD = true;
          }
        }

        // --- canopy over the five-foot way from Street View: glazed / clay tile pent roof on brackets
        if (look && (look.canopy === 'green_tile' || look.canopy === 'clay_tile' || look.canopy === 'blue_tile') && w > 1.5) tileCanopy(e, P, s0, s1, look.canopy !== 'clay_tile', useed, look.canopy === 'blue_tile');
        // --- shop name, mounted where Street View shows it (entry.signMount). Real shophouses carry no name on
        // the tile canopy, pilaster faces or upper floors: by default it is a board over the doors inside the
        // five-foot way, or the awning valance where there is an awning; 'facade' boards only where surveyed.
        // Awnings: a hero unit's own, else by the street's habit in dated photos (specs.ts streetAwning).
        const awn = spec.awning !== undefined ? spec.awning : hasShop ? streetAwning(e.road, useed) : null;
        let awningCol: string | undefined = awn?.color;
        const mounts = new Set((entry.signMount ?? 'inner').split('+'));
        if (!awn && mounts.delete('awning')) mounts.add('inner');
        // Kreta Ayer core: no sloped canvas awnings (the upper floor already shades the five-foot way).
        // Shops there hang roll-down bamboo chicks or PVC sun blinds at the column line, and the name
        // goes on the board over the doors instead of a valance.
        const [umx, umz] = P((s0 + s1) / 2, 0);
        // (roll-down bamboo and PVC blinds stay available in awnings.ts, but no dated photo of these streets shows one yet)
        const blind = undefined as 'bamboo' | 'pvc' | undefined;
        void umx; void umz;
        if (blind) {
          if (mounts.delete('awning')) mounts.add('inner');
          awningCol = D > 0 ? (blind === 'bamboo' ? ['#b8975e', '#a88552', '#c2a46c'][Math.floor(hash(useed * 5.1) * 3)] : ['#3d6b55', '#3f5f86', '#6f7a74'][Math.floor(hash(useed * 7.9) * 3)]) : undefined;
        }
        const named = hasShop && w > 2 && entry.layout !== 'none';
        const [su0, sv0, su1, sv1] = tileUV(signShop % SIGN_COLS, Math.floor(signShop / SIGN_COLS), SIGN_COLS, signRows(), 0.0005);
        const sB = entry.lit ? signLitB : signB;
        const oldSigns = !signLayer;
        if (oldSigns && named && (mounts.has('facade') || D === 0 || (mounts.has('inner') && c1 - c0 < 1.2))) {
          // board on the street face (surveyed facade signs; units without a five-foot way)
          const inset0 = D > 0 ? COL / 2 + 0.12 : 0.25;
          const sw = w - inset0 * 2;
          const sh = Math.min(0.8, (sw / 8) * 1.45);
          const yc = D > 0 ? (BEAM_B + GROUND_H) / 2 : CEIL + 0.22;
          const [g0x, g0z] = P(s0 + inset0, -0.05), [g1x, g1z] = P(s1 - inset0, -0.05);
          sB.wall(g0x, g0z, g1x, g1z, yc - sh / 2, yc + sh / 2, e.nx, e.nz, [su0, sv0, su1, sv1]);
          plasterB.setColor(new THREE.Color(entry.bg).multiplyScalar(0.6));
          plasterB.flat([P(s0 + inset0, 0), P(s1 - inset0, 0), P(s1 - inset0, -0.05), P(s0 + inset0, -0.05)], yc + sh / 2, true);
          plasterB.flat([P(s0 + inset0, 0), P(s1 - inset0, 0), P(s1 - inset0, -0.05), P(s0 + inset0, -0.05)], yc - sh / 2, false);
        } else if (oldSigns && named && mounts.has('inner')) {
          // inner fascia: on the recessed shopfront wall above the doors and transom, under the walkway soffit
          const iw = Math.min(c1 - c0 - 0.4, 4.4);
          const ih = Math.min(0.5, (iw / 8) * 1.45);
          // top just under the beam soffit line so the board reads from the street between the columns
          const sc = (c0 + c1) / 2, yT = BEAM_B - 0.05, yB = yT - ih, t = D - 0.07;
          const [g0x, g0z] = P(sc - iw / 2, t), [g1x, g1z] = P(sc + iw / 2, t);
          sB.wall(g0x, g0z, g1x, g1z, yB, yT, e.nx, e.nz, [su0, sv0, su1, sv1]);
          plasterB.setColor(new THREE.Color(entry.bg).multiplyScalar(0.55));
          plasterB.flat([P(sc - iw / 2, D), P(sc + iw / 2, D), P(sc + iw / 2, t), P(sc - iw / 2, t)], yB, false);
          plasterB.wall(...P(sc - iw / 2, D), ...P(sc - iw / 2, t), yB, yT, -e.rx, -e.rz);
          plasterB.wall(...P(sc + iw / 2, t), ...P(sc + iw / 2, D), yB, yT, e.rx, e.rz);
        }
        const bt = BLADE_TILE.get(signShop);
        if (oldSigns && named && D > 0 && mounts.has('blade') && bt !== undefined) {
          // projecting blade sign on the unit's left pilaster, double-sided, perpendicular to the street
          const [bu0, bv0, bu1, bv1] = tileUV(bt % BLADE_COLS, Math.floor(bt / BLADE_COLS), BLADE_COLS, bladeRows(), 0.002);
          // hangs clear of an awning's valance when the unit has one
          const sb = s0 + 0.32, tA = -0.1, tB = -0.95, yT = awningCol ? 2.42 : 2.95, yB = yT - 0.42;
          const [ax, az] = P(sb, tA), [bx, bz] = P(sb, tB);
          const ox = e.rx * 0.02, oz = e.rz * 0.02;
          bladeB.wall(ax + ox, az + oz, bx + ox, bz + oz, yB, yT, e.rx, e.rz, [bu0, bv0, bu1, bv1]);
          bladeB.wall(ax - ox, az - oz, bx - ox, bz - oz, yB, yT, -e.rx, -e.rz, [bu0, bv0, bu1, bv1]);
          propB.setColor('#2e2f31');
          const [mx, mz] = P(sb, (tA + tB) / 2);
          propB.box(mx, yT, mz, Math.abs(tB - tA) + 0.08, 0.04, 0.035, e.nx, e.nz);
        }
        let valanceAt: { s: number; t: number; y: number; w: number; color: string; fg?: string } | null = null;
        // --- awning / canopy where the real shop has one (colour from Street View); name on the valance if mounted there
        if (hasShop && awningCol && w > 2) {
          // sloped fabric awning (built as one mesh in shopfrontArt), hung from the canopy edge
          const yA = D > 0 ? BEAM_B - 0.06 : CEIL;
          // at a corner whose other face is also a shopfront, stop short of the corner so the two awnings
          // (each 1.5 m deep) don't run into each other and their valance text stays separate
          const cornerA = (adj: Edge) => adj.kind === 'front' && adj.nx * e.nx + adj.nz * e.nz < 0.85;
          let ia = k === 0 && cornerA(leftAdj) ? 1.62 : 0.12, ib = k === bounds.length - 2 && cornerA(rightAdj) ? 1.62 : 0.12;
          if (w - ia - ib < 1.4) { const f = Math.max(0, w - 1.4) / (ia + ib); ia *= f; ib *= f; }
          const [a0x, a0z] = P(s0 + ia, -0.08), [a1x, a1z] = P(s1 - ib, -0.08);
          if (blind) {
            // roll-down blind half lowered between the columns, just inside the column line
            const [b0x, b0z] = P(c0 + 0.05, COL / 2 + 0.03), [b1x, b1z] = P(c1 - 0.05, COL / 2 + 0.03);
            const drop = 0.7 + hash(useed * 9.7) * 0.9;
            queueAwning({ ax: b0x, az: b0z, bx: b1x, bz: b1z, ox: e.nx, oz: e.nz, y: BEAM_B - 0.02, depth: 0.04, drop, color: awningCol, blind });
          } else {
            const aText = awn?.text ?? (oldSigns && named && mounts.has('awning') ? entry.en || entry.cn : undefined);
            queueAwning({ ax: a0x, az: a0z, bx: a1x, bz: a1z, ox: e.nx, oz: e.nz, y: yA, depth: 1.5, drop: 0.55, color: awningCol, text: aText ?? undefined, fg: awn?.fg, kind: awn?.kind, stripe: awn?.stripe });
            valanceAt = { s: (s0 + ia + s1 - ib) / 2, t: -0.08 - 1.5 - 0.012, y: yA - 0.55 - 0.16, w: w - ia - ib, color: awningCol, fg: awn?.fg };
          }
        }

        // --- the shop's signs (src/game/signs): the name board where the survey puts it, a vertical sign on
        // the pier, the awning valance, the name down the column, and the small notices at the door
        if (signLayer && hasShop && w > 2) {
          const sseed = signShop * 5 + 1;
          const hasAwn = !!awningCol && !blind;
          const mainS = entry.layout === 'none' ? null : mainSign(entry, sseed);
          const more = secondarySigns(entry, mainS, sseed, { hasAwning: hasAwn, hasWalkway: D > 0, open: !!entry.open && SHOPS[shop].front !== 'shutter' });
          const at = (s: number, t: number, y: number, flip = false) => {
            const [px, pz] = P(s, t), q = flip ? -1 : 1;
            return new THREE.Matrix4().makeBasis(new THREE.Vector3(e.rx * q, 0, e.rz * q), new THREE.Vector3(0, 1, 0), new THREE.Vector3(e.nx * q, 0, e.nz * q)).setPosition(px, y, pz);
          };
          const nCn = Array.from(entry.cn ?? '').length;
          if (mainS) {
            const onFacade = mounts.has('facade') || D === 0 || (mounts.has('inner') && c1 - c0 < 1.2) || !mounts.has('inner');
            // the space the old board had: across the beam on the street face, or over the doors inside the five-foot way
            const inset0 = D > 0 ? COL / 2 + 0.12 : 0.25;
            const availW = onFacade ? w - inset0 * 2 : Math.min(c1 - c0 - 0.4, 4.4);
            const availH = onFacade ? Math.min(0.8, (availW / 8) * 1.45) : Math.min(0.5, (availW / 8) * 1.45);
            const sc = onFacade ? (s0 + s1) / 2 : (c0 + c1) / 2;
            const yc = onFacade ? (D > 0 ? (BEAM_B + GROUND_H) / 2 : CEIL + 0.22) : BEAM_B - 0.05 - availH / 2;
            const tw = onFacade ? 0 : D;
            let sw2 = availW, sh2 = availH;
            if (mainS.type === 'carved') { sh2 = Math.min(0.82, availH * 1.12); sw2 = Math.min(availW * 0.8, sh2 * (1.5 + 0.42 * Math.max(2, nCn))); }
            else if (mainS.type === 'banner') { sw2 = Math.min(availW, 2.6); sh2 = 0.75; }
            else if (mainS.type === 'fascia' || mainS.type === 'lightbox') sh2 = availH * 0.94;
            if (sw2 > 0.6 && sh2 > 0.15) {
              if (mainS.type === 'banner') signLayer.add({ spec: mainS, w: sw2, h: sh2, m: at((c0 + c1) / 2, D > 0 ? D - 0.03 : -0.02, 1.7) });
              else signLayer.add({ spec: mainS, w: sw2, h: sh2, m: at(sc, tw, yc) });
            }
          }
          for (const s2 of more) {
            if (s2.type === 'vertical') {
              // on the pier at second-storey height, or beside the door where there is no upper pier to carry it
              const tall = top > GROUND_H + 2.6;
              const vh = tall ? Math.min(2.3, 1.2 + 0.28 * Math.max(nCn, Array.from(entry.en ?? '').length * 0.3)) : 1.25;
              signLayer.add({ spec: s2, w: 0.5, h: vh, m: at(s0 + 0.32, 0, tall ? GROUND_H + 0.5 + vh / 2 : 2.55 + vh / 2 - (awningCol ? 0 : 0)) });
            } else if (s2.type === 'valance' && valanceAt) {
              const sp: SignSpec = { ...s2, bg: valanceAt.color, fg: valanceAt.fg ?? (new THREE.Color(valanceAt.color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.55 ? '#1a1a1a' : '#f4efe2') };
              signLayer.add({ spec: sp, w: valanceAt.w, h: 0.3, m: at(valanceAt.s, valanceAt.t, valanceAt.y) });
            } else if (s2.type === 'pillar' && D > 0) {
              const pc = k === 0 ? s0 + COL / 2 : s0;
              if (s2.variant === 'plaque') signLayer.add({ spec: s2, w: 0.3, h: 0.2, m: at(pc, COL + 0.002, 1.55, true) });
              else signLayer.add({ spec: s2, w: s2.variant === 'tile' ? 0.304 : 0.3, h: s2.variant === 'tile' ? 0.152 * Math.max(4, nCn + 2) : Math.min(1.5, 0.34 + 0.27 * nCn), m: at(pc, -0.002, 1.95) });
            } else if (s2.type === 'small' && D > 0) {
              const pr = k === bounds.length - 2 ? s1 - COL / 2 : s1;
              if (s2.variant === 'hours') signLayer.add({ spec: s2, w: 0.21, h: 0.297, m: at(pr - 0.08, COL + 0.002, 1.52, true) });
              else if (s2.variant === 'stickers') signLayer.add({ spec: s2, w: 0.2, h: 0.2, m: at(pr - 0.08, COL + 0.002, 1.16, true) });
              else if (s2.variant === 'price') signLayer.add({ spec: s2, w: 0.21, h: 0.15, m: at(pr + 0.1, COL + 0.002, 1.22, true) });
              else if (s2.variant === 'closed') signLayer.add({ spec: s2, w: 0.3, h: 0.21, m: at((c0 + c1) / 2, D - 0.03, 1.5) });
            }
          }
        }

        // --- upper storeys of this unit
        {
          // upper storeys from the unit's facade spec (src/game/facades): hero rows first, then the row's style
          const endOf = (adj: Edge) => adj.kind !== 'party' && adj.nx * e.nx + adj.nz * e.nz < 0.7;
          buildUnitUpper(unitSinks, {
            pen, P, s0, s1, y0: GROUND_H, storey: FLOOR_H, floors, frieze: FRIEZE_H, spec, seed: useed, detail: lowTier ? 0 : 1,
            endL: k === 0 && endOf(leftAdj), endR: k === bounds.length - 2 && endOf(rightAdj),
          });
          void ci; void fcol;
        }
        if (!hasShop) continue;

        // --- air-con condensers belong on the rear and side walls of conserved rows (as the dated photos of these
        // fronts show); a rare one sits on a street front, low beside the party wall
        if (hash(useed * 6.1) < 0.04) {
          const sx = hash(useed * 8.3) < 0.5 ? s0 + 1.0 : s1 - 1.0;
          const [ax2, az2] = P(sx, -0.2);
          acUnit(ax2, GROUND_H + Math.floor(hash(useed * 7.7) * floors) * FLOOR_H + 0.34, az2, e.rx, e.rz, e.nx, e.nz);
        }
        // --- potted plants on the cornice ledge
        if (hash(useed * 9.7) < 0.2) {
          const np = 2 + Math.floor(hash(useed * 3.9) * 3);
          for (let p = 0; p < np; p++) {
            const s = s0 + 0.5 + ((w - 1) * (p + 0.5)) / np;
            const [px2, pz2] = P(s, -0.1);
            potPlant(px2, GROUND_H + 0.2, pz2, 0.4 + hash(useed + p) * 0.25, useed + p);
          }
        }
        if (D <= 0) continue;

        // --- five-foot-way props
        const sIn = (s: number) => Math.max(c0 + 0.1, Math.min(c1 - 0.1, s));
        // lanterns hanging from the ceiling
        // a single pair at some clan associations, and nowhere else
        if (entry.lanterns && entry.kind === 'clan association' && hash(useed * 2.2) < 0.6) {
          const nl = 2;
          for (let l = 0; l < nl; l++) {
            const s = s0 + (w * (l + 1)) / (nl + 1);
            const [lx, lz] = P(s, 0.75);
            lantern(lx, lz, '#c8141c', 0.4);
          }
        }
        // barrel-lantern strings (objects/redLantern.ts): the only ones in the dated photographs hang on
        // the first north-side shophouse at the New Bridge Rd end of Pagoda St, two strings of five under
        // the eave, at New Year (Pagoda St entrance 2025-02-24 (01), (02); lamp_post_4). Candidates here,
        // the one nearest that spot is kept after the loop.
        if (heroCny && e.road === 'Pagoda Street' && e.nz < -0.3) {
          const [cx2, cz2] = P((s0 + s1) / 2, 0);
          const d = Math.hypot(cx2 - LANTERN_SPOT[0], cz2 - LANTERN_SPOT[1]);
          if (d < 14) {
            const ms: THREE.Matrix4[] = [], ts: THREE.Matrix4[] = [];
            for (const sl of [s0 + 0.35, s1 - 0.35]) {
              const [lx, lz] = P(sl, -0.25), top = 7.0;
              for (let i = 0; i < 5; i++) ms.push(new THREE.Matrix4().makeRotationY(i * 1.3 + sl).setPosition(lx, top - RLANTERN.h - 0.07 - i * RLANTERN.pitch - (i > 2 ? RLANTERN.tasselGap : 0), lz));
              ts.push(new THREE.Matrix4().setPosition(lx, top - RLANTERN.h - 0.07 - 2 * RLANTERN.pitch - 0.128, lz));
            }
            lanternCands.push({ d, ms, ts });
          }
        }
        // goods racks in front of the shop
        const goods = heroUnit ? [] : entry.goods || [];
        let gs = sIn(c0 + 0.25);
        for (let g = 0; g < goods.length; g++) {
          const kind = goods[g];
          const [gw, gh] = GOODS_SIZE[kind] || [1.2, 1.2];
          if (kind === 5) {
            // A-frame menu board out by the column line
            const s = s1 - COL - 0.5;
            const [mx2, mz2] = P(s, 0.6);
            if (heroObj) { aframeMats.push(new THREE.Matrix4().makeRotationY(Math.atan2(e.rx, e.rz) + (hash(useed * 3.7) - 0.5) * 0.5).setPosition(mx2, FLOOR_Y, mz2)); heroAt.aframe.push([mx2, mz2, e.nx, e.nz]); }
            else {
              tagItem(mx2, mz2, 0.35, 0.97, 0x6b5a44);
              goodsCard(mx2, mz2, e.rx, e.rz, gw, gh, kind);
              tagItem();
            }
            continue;
          }
          const reps = kind === 0 || kind === 1 ? Math.min(2, Math.floor((c1 - c0 - 1.6) / gw)) : 1;
          for (let r = 0; r < Math.max(1, reps); r++) {
            const s = Math.min(c1 - 0.1 - gw / 2, gs + gw / 2);
            if (s - gw / 2 < c0) break;
            const depth = D - 0.32 - (kind === 2 || kind === 3 ? 0.2 : 0);
            const [x2, z2] = P(s, depth);
            tagItem(x2, z2, Math.min(0.75, gw / 2), kind === 2 || kind === 3 ? 0.93 : 0.95, kind === 2 || kind === 3 ? 0x8a6a3c : 0x55585c);
            if (kind === 0 || kind === 1 || kind === 4) garmentRack(x2, z2, e.rx, e.rz, e.nx, e.nz, gw, gh, kind, useed + g * 3 + r);
            else if (kind === 2 || kind === 3) produceStand(x2, z2, e.rx, e.rz, gw, kind, useed + g * 5 + r);
            else if (kind === 6 && heroCny) { kumquatMats.push(new THREE.Matrix4().makeRotationY(hash(useed * 5.1 + r) * 6.28).setPosition(x2, FLOOR_Y, z2)); heroAt.kumquat.push([x2, z2, e.nx, e.nz]); }
            else goodsCard(x2, z2, e.rx, e.rz, gw, gh, kind);
            tagItem();
            gs = s + gw / 2 + 0.15;
          }
          // keep the door free
          gs = Math.max(gs, (c0 + c1) / 2 + 0.7);
        }
        // kopitiam / restaurant tables & stools
        // (a kopitiam with a real room sets out its own marble tables and stools: shopRooms/kopitiam.ts)
        if (entry.tables && !heroUnit && !(shopRoomsEnabled() && entry.front === 'kopitiam')) {
          const nt = w > 4.2 ? 2 : 1;
          for (let t = 0; t < nt; t++) {
            const s = s0 + (w * (t + 1)) / (nt + 1);
            const [tx, tz] = P(s, 0.95);
            tagItem(tx, tz, 0.75, 0.94, 0xe8d9b5);
            table(tx, tz, useed + t, hash(useed + t * 3) < 0.5);
            tagItem();
          }
          if (e.pedestrian) {
            // more tables out on the street
            for (let t = 0; t < nt; t++) {
              const s = s0 + (w * (t + 1)) / (nt + 1);
              const [tx, tz] = P(s, -1.6);
              tagItem(tx, tz, 0.75, 0.94, 0xecebe6);
              table(tx, tz, useed + t + 9, true);
              tagItem();
            }
          }
        }
        // potted plants by the columns
        if (hash(useed * 5.3) < 0.5) {
          const s = hash(useed * 1.9) < 0.5 ? s0 + COL / 2 + 0.35 : s1 - COL / 2 - 0.35;
          const [px2, pz2] = P(s, 0.4);
          // strap-leaved pots are all baked triangles and can be knocked over (leafy shrubs are separate clumps)
          const strap = hash(useed * 3 * 5.9) < 0.55;
          if (strap) tagItem(px2, pz2, 0.3, 0.97, 0xa8542f);
          potPlant(px2, FLOOR_Y, pz2, 0.8 + hash(useed * 4.4) * 0.6, useed * 3);
          tagItem();
        }
        // letterbox and house-number plate by the door, on a wall drawn here (a hero shop front has its own
        // plates; an open shop front or a walk-in's front has no wall there to fix them to)
        if (c1 - c0 > 1.6 && !heroUnit && wallAtD) {
          const ms = hash(useed * 6.6) < 0.5 ? c0 + 0.35 : c1 - 0.35;
          const [mbx, mbz] = P(ms, D - 0.09);
          // steel letterbox: body, overhanging lid, letter slot, name card and lock
          const lbc = new THREE.Color(['#5f6468', '#3d4a42', '#8a8d8f', '#6b3a2e', '#4a4f54'][Math.floor(hash(useed * 7.1) * 5)]);
          propB.setColor(lbc);
          propB.box(mbx, 1.05, mbz, 0.3, 0.16, 0.38, e.rx, e.rz);
          propB.setColor(lbc.clone().multiplyScalar(0.8));
          const [lx2, lz2] = P(ms, D - 0.1);
          propB.box(lx2, 1.43, lz2, 0.34, 0.19, 0.035, e.rx, e.rz);
          propB.setColor('#141414');
          const [sx3, sz3] = P(ms, D - 0.172);
          propB.box(sx3, 1.31, sz3, 0.2, 0.012, 0.022, e.rx, e.rz);
          propB.setColor('#e9e5da');
          propB.box(sx3, 1.16, sz3, 0.11, 0.008, 0.05, e.rx, e.rz);
          propB.setColor('#b9b2a0');
          const [kx3, kz3] = P(ms + 0.1, D - 0.172);
          propB.box(kx3, 1.1, kz3, 0.025, 0.012, 0.025, e.rx, e.rz);
          const [npx, npz] = P(c0 + 0.32, D - 0.02);
          propB.setColor('#1e3a5f');
          propB.box(npx, 2.35, npz, 0.26, 0.03, 0.18, e.rx, e.rz);
          propB.setColor('#f2f2f2');
          const [n2x, n2z] = P(c0 + 0.32, D - 0.036);
          propB.box(n2x, 2.39, n2z, 0.18, 0.01, 0.1, e.rx, e.rz);
        }
        // the odd bicycle parked against a column
        if (hash(useed * 12.3) < 0.1) {
          const bs = hash(useed * 4.9) < 0.5 ? s0 + COL / 2 + 1.0 : s1 - COL / 2 - 1.0;
          const [bx2, bz2] = P(bs, 0.62);
          tagItem(bx2, bz2, 0.55, 0.96, 0x2b2d30);
          bicycle(bx2, bz2, e.rx, e.rz, ['#2b2d30', '#1f2a3a', '#5b6064', '#33403a', '#6e2a26', '#c9c6be'][Math.floor(hash(useed * 3.3) * 6)]);
          tagItem();
        }
        // a stool and a crate by the door of older shops
        if (!entry.tables && hash(useed * 8.8) < 0.3) {
          const [sx2, sz2] = P(sIn(c1 - 0.6), D - 0.45);
          tagItem(sx2, sz2, 0.22, 0.99, 0xd62828);
          stool(sx2, sz2, ['#d62828', '#1d4ed8', '#16a34a'][Math.floor(hash(useed) * 3)]);
          tagItem();
        }
      }

      // --- columns at each unit boundary (shared by neighbours: deduped)
      if (D > 0 && nUnits > 0) {
        for (let k = 0; k < bounds.length; k++) {
          const s = bounds[k];
          const adj = k === 0 ? leftAdj : k === bounds.length - 1 ? rightAdj : null;
          // corner columns sit inside both column lines; party-wall columns straddle the boundary
          const sc = adj && adj.kind === 'front' ? (k === 0 ? s + COL / 2 : s - COL / 2) : s;
          const [qx, qz] = P(sc, COL / 2);
          const kk = `${Math.round(qx * 3)},${Math.round(qz * 3)}`;
          if (colKeys.has(kk)) continue;
          colKeys.add(kk);
          // a boundary of hero units only: they build their own piers; the kit keeps the collider
          const hL = heroSpan.some(([, b]) => Math.abs(b - s) < 0.01), hR = heroSpan.some(([a]) => Math.abs(a - s) < 0.01);
          const kitL = k > 0 && !hL, kitR = k < bounds.length - 1 && !hR;
          if ((hL || hR) && !kitL && !kitR) {
            const hc = (COL + 0.08) / 2;
            colliders.push([
              [qx - e.rx * hc - e.nx * hc, qz - e.rz * hc - e.nz * hc],
              [qx + e.rx * hc - e.nx * hc, qz + e.rz * hc - e.nz * hc],
              [qx + e.rx * hc + e.nx * hc, qz + e.rz * hc + e.nz * hc],
              [qx - e.rx * hc + e.nx * hc, qz - e.rz * hc + e.nz * hc],
            ]);
            continue;
          }
          const ccol = mixc(wallCol, CREAM, 0.6);
          plasterB.setColor(ccol);
          pier(plasterB, trimB, qx, qz, e.rx, e.rz, COL / 2, BEAM_B, [ccol.r, ccol.g, ccol.b], [ccol.r, ccol.g, ccol.b], [ccol.r * 0.78, ccol.g * 0.78, ccol.b * 0.78], !lowTier);
          // beam across the walkway ceiling from the pier to the shopfront wall
          {
            const [bx0, bz0] = P(sc, COL + (D - COL) / 2);
            plasterB.setColor(mixc(CREAM, new THREE.Color('#d8d2c4'), 0.5).multiplyScalar(0.9));
            plasterB.box(bx0, CEIL - 0.28, bz0, 0.26, D - COL, 0.28, e.rx, e.rz, false);
            plasterB.flat([P(sc - 0.13, COL), P(sc + 0.13, COL), P(sc + 0.13, D), P(sc - 0.13, D)], CEIL - 0.28, false);
          }
          // Peranakan glazed-tile dado on the street face of some columns
          if (hash(qx * 0.91 + qz * 1.37) < 0.18) {
            const [t0x, t0z] = P(sc - COL / 2 + 0.05, -0.004), [t1x, t1z] = P(sc + COL / 2 - 0.05, -0.004);
            tileB.wall(t0x, t0z, t1x, t1z, 0.42, 1.32, e.nx, e.nz, [0, 0, (COL - 0.1) / 0.15, 0.9 / 0.15]);
          }
          // vertical signboard hung on the column face
          const vshop = unitShops[Math.min(k, unitShops.length - 1)];
          const vlist = vshop >= 0 ? VSIGN_FOR[SHOPS[vshop].kind] : undefined;
          if (vlist && hash(qx * 1.7 + qz * 3.1) < 0.75) {
            const vi = vlist[Math.floor(hash(qx * 0.31 + qz * 0.77) * vlist.length)] % VSIGN_COUNT;
            const [u0, v0, u1, v1] = tileUV(vi % 16, 8 + Math.floor(vi / 16) * 4, 16, 16);
            const [g0x, g0z] = P(sc - 0.2, -0.04), [g1x, g1z] = P(sc + 0.2, -0.04);
            detailB.wall(g0x, g0z, g1x, g1z, 1.35, 1.35 + 1.6, e.nx, e.nz, [u0, v1 - (v1 - v0) * 4, u1, v1]);
          }
          // Street View: tall signboards hung edge-on from the upper-floor pilasters, readable along the street
          if (vlist && top > GROUND_H + 2.8 && hash(qx * 0.53 + qz * 2.3) < 0.4) {
            const vi = vlist[Math.floor(hash(qx * 0.71 + qz * 0.19) * vlist.length)] % VSIGN_COUNT;
            const [u0, v0, u1, v1] = tileUV(vi % 16, 8 + Math.floor(vi / 16) * 4, 16, 16);
            const [b0x, b0z] = P(sc, -0.12), [b1x, b1z] = P(sc, -0.62);
            const y0 = GROUND_H + 0.45, y1 = y0 + 2.0;
            detailB.wall(b0x, b0z, b1x, b1z, y0, y1, e.rx, e.rz, [u0, v1 - (v1 - v0) * 4, u1, v1]);
            detailB.wall(b0x, b0z, b1x, b1z, y0, y1, -e.rx, -e.rz, [u0, v1 - (v1 - v0) * 4, u1, v1]);
            propB.setColor('#3a3d40');
            const [hx, hz] = P(sc, -0.4);
            propB.box(hx, y1, hz, 0.04, 0.6, 0.05, e.rx, e.rz);
          }
          // rainwater downpipe from the roof gutter down the party-wall pilaster
          if (hash(qx * 2.9 + qz * 0.7) < 0.3) {
            const [dpx, dpz] = P(sc + 0.32, -0.07);
            propB.setColor('#5d625f');
            propB.lathe(dpx, dpz, [[0.05, 0.05], [0.05, top + FRIEZE_H]], 6, 0, false);
          }
          const hc = (COL + 0.08) / 2;
          colliders.push([
            [qx - e.rx * hc - e.nx * hc, qz - e.rz * hc - e.nz * hc],
            [qx + e.rx * hc - e.nx * hc, qz + e.rz * hc - e.nz * hc],
            [qx + e.rx * hc + e.nx * hc, qz + e.rz * hc + e.nz * hc],
            [qx - e.rx * hc + e.nx * hc, qz - e.rz * hc + e.nz * hc],
          ]);
        }
      }
    }

    // ---- pitched Marseille clay-tile roof behind the parapet, ridge parallel to the street
    if (!heroBld) {
      let main: Edge | null = null;
      for (const e of edges) if (e.kind === 'front' && (!main || e.len > main.len)) main = e;
      if (!main) for (const e of edges) if (!main || e.len > main.len) main = e;
      const m = main!;
      let mx = 0, mz = 0;
      for (const [x, z] of ring) { mx += x; mz += z; }
      mx /= N;
      mz /= N;
      const dOf = (x: number, z: number) => (x - mx) * m.nx + (z - mz) * m.nz;
      let dPos = 0.5, dNeg = 0.5;
      for (const [x, z] of ring) {
        const d = dOf(x, z);
        if (d > dPos) dPos = d;
        if (-d > dNeg) dNeg = -d;
      }
      const base = eaves ? top + FRIEZE_H + 0.14 : top + 1.0;
      const rise = eaves ? Math.min(4.8, 0.6 * Math.min(dPos, dNeg)) : Math.min(4.2, 0.42 * Math.min(dPos, dNeg) + 0.4); // early rows: ~31° pitch
      const hAt = (x: number, z: number) => {
        const d = dOf(x, z);
        return base + rise * (1 - (d >= 0 ? d / dPos : -d / dNeg));
      };
      const clip = (sign: number): [number, number][] => {
        const out: [number, number][] = [];
        for (let i = 0; i < N; i++) {
          const a = ring[i], c = ring[(i + 1) % N];
          const da = dOf(a[0], a[1]) * sign, dc = dOf(c[0], c[1]) * sign;
          if (da >= 0) out.push([a[0], a[1]]);
          if ((da >= 0) !== (dc >= 0)) {
            const t = da / (da - dc);
            out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]);
          }
        }
        return out;
      };
      let ok = true;
      for (const sign of [1, -1]) {
        const half = clip(sign);
        if (half.length < 3) continue;
        const contour = half.map(([x, z]) => new THREE.Vector2(x, z));
        let tris: number[][] = [];
        try {
          tris = THREE.ShapeUtils.triangulateShape(contour, []);
        } catch {
          ok = false;
        }
        // planar slope: normal from the gradient of hAt
        const g = sign > 0 ? rise / dPos : rise / dNeg;
        const nrm = new THREE.Vector3(m.nx * g * sign, 1, m.nz * g * sign).normalize();
        for (const t of tris) {
          const pts = t.map((k) => [contour[k].x, contour[k].y] as [number, number]);
          const P3 = pts.map(([x, z]) => [x, hAt(x, z), z] as V3);
          const e1 = [P3[1][0] - P3[0][0], P3[1][2] - P3[0][2]], e2 = [P3[2][0] - P3[0][0], P3[2][2] - P3[0][2]];
          const cyy = e1[1] * e2[0] - e1[0] * e2[1];
          const ord = cyy > 0 ? [0, 1, 2] : [0, 2, 1];
          for (const k of ord) {
            const q = P3[k];
            // u along the ridge, v down the slope (tile rows run parallel to the ridge)
            const along = (q[0] - mx) * m.rx + (q[2] - mz) * m.rz;
            const slope = Math.abs(dOf(q[0], q[2])) * Math.sqrt(1 + g * g);
            roofTileB.vert(q, [nrm.x, nrm.y, nrm.z], along / 2.0, slope / 2.0);
          }
        }
      }
      if (ok && eaves) {
        // the slope carried 0.7 m past each eaves front, with a timber fascia board under its edge
        const g = rise / dPos;
        const OV = 0.42;
        for (const e of edges) {
          if (!eaveEdge(e)) continue;
          const ha = hAt(e.ax, e.az), hb = hAt(e.bx, e.bz);
          const ox = e.nx * OV, oz = e.nz * OV, dy = g * OV * (e.nx * m.nx + e.nz * m.nz);
          const q: V3[] = [[e.ax, ha, e.az], [e.bx, hb, e.bz], [e.bx + ox, hb - dy, e.bz + oz], [e.ax + ox, ha - dy, e.az + oz]];
          const nrm = new THREE.Vector3(e.nx * g, 1, e.nz * g).normalize();
          const uvOf = (p: V3) => [((p[0] - mx) * m.rx + (p[2] - mz) * m.rz) / 2.0, (Math.abs(dOf(p[0], p[2])) * Math.sqrt(1 + g * g)) / 2.0];
          // winding: faces up
          const e1 = [q[1][0] - q[0][0], q[1][2] - q[0][2]], e2 = [q[2][0] - q[0][0], q[2][2] - q[0][2]];
          const up = e1[1] * e2[0] - e1[0] * e2[1] > 0;
          for (const tri of up ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]])
            for (const k of tri) roofTileB.vert(q[k], [nrm.x, nrm.y, nrm.z], uvOf(q[k])[0], uvOf(q[k])[1]);
          plasterB.setColor(new THREE.Color('#5a3a28'));
          plasterB.wall(q[3][0], q[3][2], q[2][0], q[2][2], Math.min(ha, hb) - dy - 0.14, Math.min(ha, hb) - dy, e.nx, e.nz);
          // eaves gutter hung on the fascia
          plasterB.setColor(new THREE.Color('#d9d6cc'));
          plasterB.box((q[3][0] + q[2][0]) / 2 + e.nx * 0.07, Math.min(ha, hb) - dy - 0.15, (q[3][2] + q[2][2]) / 2 + e.nz * 0.07, e.len, 0.13, 0.1, -e.rx, -e.rz, false);
        }
      }
      if (!ok) {
        const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
        let tris: number[][] = [];
        try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch { tris = []; }
        for (const t of tris) roofFlatB.flat(t.map((k) => [contour[k].x, contour[k].y] as [number, number]), base, true, (x, z) => [x / 4, z / 4]);
      } else {
        // party walls between real units rise just above the roof slope, front to back across the row
        const PW = 0.12;
        for (let q = 0; q < partyLines.length; q++) {
          const [px, pz] = partyLines[q], [qnx, qnz] = partyNormals[q];
          const inR = (t: number) => pointInRing(ring, px - qnx * t, pz - qnz * t);
          let t1 = 0.3;
          while (t1 < 60 && inR(t1 + 0.5)) t1 += 0.5;
          if (t1 < 2) continue;
          const ts = [0.25, t1 - 0.1];
          const d0 = dOf(px - qnx * ts[0], pz - qnz * ts[0]), d1 = dOf(px - qnx * ts[1], pz - qnz * ts[1]);
          if ((d0 > 0) !== (d1 > 0) && Math.abs(d0 - d1) > 1e-3) ts.splice(1, 0, ts[0] + ((ts[1] - ts[0]) * d0) / (d0 - d1));
          const rx = qnz, rz = -qnx;
          const yb = top + FRIEZE_H;
          plasterB.setColor(mixc(wallCol, CREAM, 0.35).multiplyScalar(0.88));
          for (let k = 0; k + 1 < ts.length; k++) {
            const xa = px - qnx * ts[k], za = pz - qnz * ts[k], xb = px - qnx * ts[k + 1], zb = pz - qnz * ts[k + 1];
            const ha = hAt(xa, za) + 0.3, hb = hAt(xb, zb) + 0.3;
            for (const sg of [1, -1]) {
              const ox = rx * PW * sg, oz = rz * PW * sg;
              plasterB.quad([[xa + ox, yb, za + oz], [xb + ox, yb, zb + oz], [xb + ox, hb, zb + oz], [xa + ox, ha, za + oz]], [rx * sg, 0, rz * sg]);
            }
            plasterB.quad([[xa - rx * PW, ha, za - rz * PW], [xa + rx * PW, ha, za + rz * PW], [xb + rx * PW, hb, zb + rz * PW], [xb - rx * PW, hb, zb - rz * PW]], [0, 1, 0]);
          }
          // end faces (street and rear)
          for (const [t, sg] of [[ts[0], 1], [ts[ts.length - 1], -1]] as [number, number][]) {
            const x = px - qnx * t, z = pz - qnz * t, h = hAt(x, z) + 0.3;
            plasterB.wall(x - rx * PW, z - rz * PW, x + rx * PW, z + rz * PW, yb, h, qnx * sg, qnz * sg);
          }
        }
        // gable/party walls up to the roof line
        plasterB.setColor(mixc(wallCol, CREAM, 0.35).multiplyScalar(0.9));
        for (let i = 0; i < N; i++) {
          const e = edges[i];
          const da = dOf(e.ax, e.az), db = dOf(e.bx, e.bz);
          const pts: [number, number][] = [[e.ax, e.az]];
          if ((da > 0) !== (db > 0) && Math.abs(da - db) > 1e-3) {
            const t = da / (da - db);
            pts.push([e.ax + (e.bx - e.ax) * t, e.az + (e.bz - e.az) * t]);
          }
          pts.push([e.bx, e.bz]);
          for (let k = 0; k + 1 < pts.length; k++) {
            const [x0, z0] = pts[k], [x1, z1] = pts[k + 1];
            const h0 = hAt(x0, z0), h1 = hAt(x1, z1);
            // Starts at the parapet top (no overlap with the parapet face: a coplanar strip in another
            // colour z-fought), and only the part above it: where the roof line dips below the parapet the
            // quad folded into a bow-tie whose second triangle faced inward and z-fought the neighbour's gable.
            const lo = top + PARAPET_TOP;
            if (Math.max(h0, h1) <= lo + 0.02) continue;
            if (h0 >= lo && h1 >= lo) {
              plasterB.quad([[x0, lo, z0], [x1, lo, z1], [x1, h1, z1], [x0, h0, z0]], [e.nx, 0, e.nz]);
            } else {
              const t = (lo - h0) / (h1 - h0);
              const xm = x0 + (x1 - x0) * t, zm = z0 + (z1 - z0) * t;
              const tri: V3[] = h0 > h1 ? [[x0, lo, z0], [xm, lo, zm], [x0, h0, z0]] : [[xm, lo, zm], [x1, lo, z1], [x1, h1, z1]];
              plasterB.quad([tri[0], tri[1], tri[2], tri[2]], [e.nx, 0, e.nz]);
            }
          }
        }
      }
    }
    replaced.push(ring);
    replacedSrc.push(b.p);
    colliders.push(inset.map(([x, z]) => [x, z] as [number, number]));
  }

  /** Pent roof of glazed (green) or clay tiles over the five-foot way, stepped courses with barrel rolls, eave board and brackets. */
  /** Ground floor as a plain rendered wall with one timber door (and louvred windows each side), or blank. */
  function doorWall(e: Edge, P: (s: number, t?: number) => [number, number], c0: number, c1: number, D: number, fcol: THREE.Color, look: UnitLook | null, door: boolean, useed: number) {
    const W2 = (a: number, b: number, ya: number, yb: number) => {
      const [ax, az] = P(a, D), [bx, bz] = P(b, D);
      plasterB.wall(ax, az, bx, bz, ya, yb, e.nx, e.nz);
    };
    plasterB.setColor(fcol);
    const mid = (c0 + c1) / 2, dw = Math.min(1.25, (c1 - c0) * 0.34), dh = 2.45;
    if (!door) { W2(c0, c1, 0, CEIL); return; }
    const dl = mid - dw / 2, dr = mid + dw / 2;
    const winW = 0.75, winY0 = 1.0, winY1 = 2.25;
    const wins = c1 - c0 > 3.2 ? [(c0 + dl) / 2, (dr + c1) / 2] : [];
    // wall field with the door and window openings
    W2(dl, dr, dh, CEIL);
    const cuts: [number, number][] = [[c0, c0]];
    for (const wx of wins) if (wx < mid) cuts.push([wx - winW / 2, wx + winW / 2]);
    cuts.push([dl, dr]);
    for (const wx of wins) if (wx > mid) cuts.push([wx - winW / 2, wx + winW / 2]);
    cuts.push([c1, c1]);
    for (let i = 0; i + 1 < cuts.length; i++) W2(cuts[i][1], cuts[i + 1][0], 0, CEIL);
    for (const wx of wins) {
      W2(wx - winW / 2, wx + winW / 2, 0, winY0);
      W2(wx - winW / 2, wx + winW / 2, winY1, CEIL);
      // louvred window leaves, set back in the reveal
      propB.setColor(look?.shutter ? new THREE.Color(look.shutter) : new THREE.Color('#e8e4da'));
      const [lx, lz] = P(wx, D + 0.12);
      propB.box(lx, winY0, lz, winW, 0.04, winY1 - winY0, e.rx, e.rz);
      propB.setColor(new THREE.Color(look?.shutter || '#e8e4da').multiplyScalar(0.75));
      for (let k = 1; k < 9; k++) {
        const [sx, sz] = P(wx, D + 0.1);
        propB.box(sx, winY0 + ((winY1 - winY0) * k) / 9, sz, winW - 0.06, 0.03, 0.015, e.rx, e.rz);
      }
      trimB.setColor(mixc(fcol, CREAM, 0.6));
      const [tx, tz] = P(wx, D - 0.03);
      trimB.box(tx, winY0 - 0.06, tz, winW + 0.16, 0.08, 0.06, e.rx, e.rz);
    }
    // door: reveal, two timber leaves, architrave
    plasterB.setColor(fcol.clone().multiplyScalar(0.88));
    {
      const [ax, az] = P(dl, D), [aix, aiz] = P(dl, D + 0.2), [bx, bz] = P(dr, D), [bix, biz] = P(dr, D + 0.2);
      plasterB.wall(ax, az, aix, aiz, 0, dh, e.rx, e.rz);
      plasterB.wall(bx, bz, bix, biz, 0, dh, -e.rx, -e.rz);
      plasterB.flat([P(dl, D), P(dr, D), P(dr, D + 0.2), P(dl, D + 0.2)], dh, false);
    }
    const timber = new THREE.Color(hash(useed * 4.3) < 0.5 ? '#4e3424' : '#5e4a3a');
    for (const side of [-1, 1]) {
      propB.setColor(timber);
      const [lx, lz] = P(mid + (side * dw) / 4, D + 0.18);
      propB.box(lx, 0.02, lz, dw / 2 - 0.02, 0.05, dh - 0.04, e.rx, e.rz);
      propB.setColor(timber.clone().multiplyScalar(0.8));
      for (const py of [0.25, 1.35]) {
        const [px, pz] = P(mid + (side * dw) / 4, D + 0.15);
        propB.box(px, py, pz, dw / 2 - 0.2, 0.02, 0.85, e.rx, e.rz);
      }
    }
    trimB.setColor(mixc(fcol, CREAM, 0.6));
    for (const sx of [dl - 0.06, dr + 0.06]) {
      const [fx, fz] = P(sx, D - 0.03);
      trimB.box(fx, 0, fz, 0.12, 0.06, dh + 0.1, e.rx, e.rz);
    }
    const [hx, hz] = P(mid, D - 0.05);
    trimB.box(hx, dh + 0.05, hz, dw + 0.36, 0.12, 0.14, e.rx, e.rz);
    // Peranakan tile dado either side of the door where surveyed
    if (look?.tiles) {
      for (const [a, b] of [[c0 + 0.1, dl - 0.15], [dr + 0.15, c1 - 0.1]] as [number, number][]) {
        if (b - a < 0.3) continue;
        const [t0x, t0z] = P(a, D - 0.006), [t1x, t1z] = P(b, D - 0.006);
        tileB.wall(t0x, t0z, t1x, t1z, 0.15, 0.95, e.nx, e.nz, [0, 0, (b - a) / 0.15, 0.8 / 0.15]);
      }
    }
  }
  function tileCanopy(e: Edge, P: (s: number, t?: number) => [number, number], s0: number, s1: number, green: boolean, useed: number, blue = false) {
    const W = s1 - s0, mid = (s0 + s1) / 2;
    const base = new THREE.Color(blue ? '#2c4f86' : green ? '#2f6b4a' : '#a4532f'), roll = new THREE.Color(blue ? '#3b66a6' : green ? '#3f8a5e' : '#bd6a3f');
    const yTop = GROUND_H + 0.6, yBot = GROUND_H + 0.12, tOut = -0.95, N = 4;
    for (let k = 0; k < N; k++) {
      const f = k / (N - 1);
      const t = -0.05 + (tOut + 0.05) * f, y = yTop + (yBot - yTop) * f;
      const [cx, cz] = P(mid, t - 0.1);
      plasterB.setColor(base.clone().multiplyScalar(0.9 + 0.1 * (1 - f)));
      plasterB.box(cx, y - 0.06, cz, W, 0.32, 0.07, e.rx, e.rz);
      plasterB.setColor(roll);
      const nr = Math.max(2, Math.floor(W / 0.22));
      for (let i = 0; i < nr; i++) {
        const s = s0 + (W * (i + 0.5)) / nr;
        const [rx2, rz2] = P(s, t - 0.1);
        plasterB.box(rx2, y + 0.01, rz2, 0.08, 0.32, 0.045, e.rx, e.rz);
      }
    }
    // eave board with drip tiles, ridge roll against the wall
    const [ex, ez] = P(mid, tOut - 0.22);
    plasterB.setColor(base.clone().multiplyScalar(0.75));
    plasterB.box(ex, yBot - 0.16, ez, W, 0.05, 0.16, e.rx, e.rz);
    const [rx3, rz3] = P(mid, -0.06);
    plasterB.setColor(roll);
    plasterB.box(rx3, yTop - 0.02, rz3, W, 0.12, 0.1, e.rx, e.rz);
    // brackets
    plasterB.setColor(CREAM.clone().multiplyScalar(0.92));
    for (const s of [s0 + 0.2, mid, s1 - 0.2]) {
      if (s === mid && W < 3) continue;
      for (let b = 0; b < 3; b++) {
        const [bx, bz] = P(s, -0.1 - b * 0.22);
        plasterB.box(bx, yBot - 0.5 + b * 0.12, bz, 0.08, 0.22, 0.5 - b * 0.16, e.rx, e.rz);
      }
    }
    void useed;
  }
  /**
   * Ground-floor shopfront on the inset line: the painted transom band from the shop atlas on top, plaster
   * reveals, then either a glazed aluminium/timber shopfront or an open front under a roller-shutter
   * housing, with an interior-mapped shop (shelves, counter, tube-lit ceiling) in parallax behind.
   */
  function shopfront(e: Edge, P: (s: number, t?: number) => [number, number], c0: number, c1: number, s0: number, w: number, shop: number, useed: number, D: number, unit?: { ring: [number, number][]; sign: number; signEntry?: { kind: string; en?: string; cn?: string; bg: string; fg: string } }): boolean {
    const entry = SHOPS[shop];
    const TB = 0.62;
    const yT = CEIL - TB;
    const nx = e.nx, nz = e.nz;
    const [u0, v0, u1, v1] = tileUV(shop % 8, Math.floor(shop / 8), 8, 4);
    const fa = (c0 - s0) / w, fb = (c0 - s0 + (c1 - c0)) / w;
    const [q0x, q0z] = P(c0, D), [q1x, q1z] = P(c1, D);
    shopB.wall(q0x, q0z, q1x, q1z, yT, CEIL, nx, nz, [u0 + (u1 - u0) * fa, v1 - (v1 - v0) * (92 / 512), u0 + (u1 - u0) * fb, v1]);
    const pier = 0.16;
    const a = c0 + pier, b = c1 - pier;
    if (b - a < 0.6) return false;
    const wallC = new THREE.Color('#e4dccb').multiplyScalar(0.92 + hash(useed * 3.3) * 0.08);
    plasterB.setColor(wallC);
    {
      const [p0x, p0z] = P(c0, D), [p1x, p1z] = P(a, D);
      plasterB.wall(p0x, p0z, p1x, p1z, 0, yT, nx, nz);
      const [p2x, p2z] = P(b, D), [p3x, p3z] = P(c1, D);
      plasterB.wall(p2x, p2z, p3x, p3z, 0, yT, nx, nz);
    }
    const H = yT - FLOOR_Y;
    const OW = b - a;
    const open = ['kopitiam', 'restaurant', 'provision', 'herbs', 'hardware', 'joss', 'bakkwa', 'souvenir'].includes(entry.front);
    const code = new THREE.Color((interiorSlot(shop, useed) + hash(useed * 8.1) * 0.99) / 64, OW / 8, H / 8);
    const [g0x, g0z] = P(a, D + (open ? 0.05 : 0.02)), [g1x, g1z] = P(b, D + (open ? 0.05 : 0.02));
    // A hero shop front takes the whole opening (shopfrontHero.ts, opt-in): shutter, room, stock and spill.
    let hero = false;
    if (unit && D > 0) {
      const dp = (f: number) => { const [x, z] = P(a + (b - a) * f, D); let best = Infinity; for (let i = 0, j = unit.ring.length - 1; i < unit.ring.length; j = i++) { const [ax, az] = unit.ring[j], [bx, bz] = unit.ring[i]; const ex = bx - ax, ez = bz - az, den = -nx * ez + nz * ex; if (Math.abs(den) < 1e-9) continue; const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * -nz - (az - z) * -nx) / den; if (t > 0.3 && u >= 0 && u <= 1) best = Math.min(best, t); } return best; };
      const depth = Math.min(dp(0.1), dp(0.5), dp(0.9));
      const hs = claimHeroShopfront({ road: e.road, p0: P(a, D), p1: P(b, D), nx, nz, floorY: FLOOR_Y, h: yT - FLOOR_Y, walkway: D, u0: P(c0, D), u1: P(c1, D), depth: isFinite(depth) ? depth : 0, front: entry.front, trade: unit.signEntry?.kind ?? entry.kind, seed: useed });
      hero = hs !== null;
    }
    // A real room behind the opening (shopRooms/): lit 3D geometry and real people instead of the painted fill.
    let room = -1;
    if (unit && !hero) {
      const pa = P(a, D), pb = P(b, D), ua = P(c0, D), ub = P(c1, D);
      const lr = (pb[0] - pa[0]) * -nz + (pb[1] - pa[1]) * nx >= 0; // a -> b runs left to right as seen from the street
      const se = unit.signEntry;
      room = reportShopOpening({
        p0: lr ? pa : pb, p1: lr ? pb : pa, u0: lr ? ua : ub, u1: lr ? ub : ua, nx, nz, floorY: FLOOR_Y, topY: yT,
        kind: open ? 'open' : 'glass', walkway: Math.max(0, D), front: entry.front, trade: se?.kind ?? entry.kind, sign: unit.sign,
        en: se?.en, cn: se?.cn, bg: se?.bg ?? entry.bg, fg: se?.fg ?? entry.fg, seed: useed, ring: unit.ring,
      });
    }
    if (hero) {
      /* left open */
    } else if (open) {
      if (room < 0) {
        openShopB.setColor(code);
        openShopB.wall(g0x, g0z, g1x, g1z, FLOOR_Y, yT, nx, nz, [0, 0, OW, H]);
      }
      // roller-shutter housing and guide rails
      propB.setColor('#7d8286');
      const [hx, hz] = P((a + b) / 2, D - 0.13);
      propB.box(hx, yT - 0.05, hz, OW + 0.1, 0.26, 0.34, e.rx, e.rz);
      propB.setColor('#5f6468');
      for (const s of [a + 0.03, b - 0.03]) {
        const [rx2, rz2] = P(s, D - 0.03);
        propB.box(rx2, FLOOR_Y, rz2, 0.06, 0.06, H, e.rx, e.rz);
      }
      // bare tube light just inside the opening
      const [lx, lz] = P((a + b) / 2, D + 0.4);
      // (a real room has its own tubes and spills its own light: the stand-in tube and its night pool are left out)
      if (room < 0) {
        tubeB.setColor('#ffffff');
        tubeB.box(lx, yT - 0.06, lz, Math.min(1.2, OW * 0.6), 0.05, 0.05, e.rx, e.rz);
        ffwLights.push({ x: lx, z: lz, h: yT, power: 0.9 });
      }
    } else {
      // glazed shopfront: kick plate, glass, mullions, door rails
      const alu = hash(useed * 5.5) < 0.55;
      const fc = alu ? '#a9adb0' : '#3f2c1e';
      plasterB.setColor(alu ? '#5b5f62' : '#4a3424');
      const [k0x, k0z] = P(a, D), [k1x, k1z] = P(b, D);
      plasterB.wall(k0x, k0z, k1x, k1z, FLOOR_Y - 0.04, FLOOR_Y + 0.3, nx, nz);
      if (room < 0) {
        glassShopB.setColor(code);
        glassShopB.wall(g0x, g0z, g1x, g1z, FLOOR_Y + 0.3, yT, nx, nz, [0, 0.3, OW, H]);
      }
      propB.setColor(fc);
      const nm = Math.max(1, Math.round(OW / 1.25));
      for (let i = 0; i <= nm; i++) {
        const s = a + (OW * i) / nm + (i === 0 ? 0.03 : i === nm ? -0.03 : 0);
        const [mx2, mz2] = P(s, D - 0.03);
        // the bars between panes come away with the glass when a car goes through (the two jambs stay)
        if (i > 0 && i < nm) tagItem(mx2, mz2, 0.12, 0.98, alu ? 0xa9adb0 : 0x3f2c1e);
        propB.box(mx2, FLOOR_Y + 0.3, mz2, 0.06, 0.08, H - 0.3, e.rx, e.rz);
        tagItem();
      }
      const [tx, tz] = P((a + b) / 2, D - 0.03);
      propB.box(tx, yT - 0.06, tz, OW, 0.08, 0.06, e.rx, e.rz);
      propB.box(tx, FLOOR_Y + 2.15, tz, OW, 0.07, 0.05, e.rx, e.rz);
      // door push bar in the middle bay
      propB.setColor('#c9ccce');
      const [dx2, dz2] = P((a + b) / 2 + 0.12, D - 0.1);
      propB.box(dx2, FLOOR_Y + 0.95, dz2, 0.03, 0.03, 0.5, e.rx, e.rz);
    }
    if (D <= 0) return hero;
    // --- five-foot-way ceiling: tube light, conduit, the odd CCTV dome and wall lamp
    const tl = hash(useed * 2.7);
    const [lx, lz] = P(s0 + w / 2, D * 0.55);
    propB.setColor('#e8e8e4');
    propB.box(lx, CEIL - 0.07, lz, 1.24, 0.12, 0.05, e.rx, e.rz);
    tubeB.setColor('#ffffff');
    tubeB.box(lx, CEIL - 0.1, lz, 1.18, 0.05, 0.03, e.rx, e.rz);
    ffwLights.push({ x: lx, z: lz, h: CEIL, power: 0.55 + 0.5 * hash(useed * 3.9) });
    // surface conduit running along the ceiling edge and down beside the door
    propB.setColor('#c9c6bd');
    const [cx2, cz2] = P(s0 + w / 2, D - 0.05);
    propB.box(cx2, CEIL - 0.04, cz2, w, 0.03, 0.03, e.rx, e.rz);
    if (tl < 0.5) {
      const [vx2, vz2] = P(c0 + 0.08, D - 0.05);
      propB.box(vx2, 1.1, vz2, 0.03, 0.03, CEIL - 1.1, e.rx, e.rz);
      propB.setColor('#9a978e');
      propB.box(vx2, 1.0, vz2, 0.12, 0.06, 0.16, e.rx, e.rz); // switch / meter box
    }
    if (tl > 0.75) {
      const [ccx, ccz] = P(c1 - 0.25, D - 0.25);
      propB.setColor('#f0f0f0');
      propB.lathe(ccx, ccz, [[0.0, CEIL - 0.16], [0.06, CEIL - 0.14], [0.07, CEIL - 0.06], [0.07, CEIL]], 8, 0, false);
      propB.setColor('#1c1c1c');
      propB.lathe(ccx, ccz, [[0.0, CEIL - 0.17], [0.045, CEIL - 0.15]], 8, 0, false);
    } else if (tl > 0.6) {
      // bracket lamp on the pier
      const [bx2, bz2] = P(c0 + 0.08, D - 0.12);
      propB.setColor('#2b2b2b');
      propB.box(bx2, 2.6, bz2, 0.1, 0.2, 0.12, e.rx, e.rz);
      tubeB.setColor('#ffe2a8');
      tubeB.lathe(bx2, bz2, [[0.06, 2.42], [0.08, 2.5], [0.06, 2.6]], 8);
    }
    return hero;
  }

  /** queue one louvre leaf instance between along-positions a..b, at t (negative = proud of the wall) */
  function leaf(e: Edge, P: (s: number, t?: number) => [number, number], a: number, b: number, ya: number, yb: number, t: number, c: THREE.Color, mirror: boolean) {
    const [ox, oz] = P(mirror ? b : a, t);
    const w = (b - a) * (mirror ? -1 : 1);
    const m = new THREE.Matrix4().set(
      e.rx * w, 0, -e.nx * 0 + e.nx, ox,
      0, yb - ya, 0, ya,
      e.rz * w, 0, e.nz, oz,
      0, 0, 0, 1
    );
    leaves.push({ m, c: c.clone(), x: ox, z: oz });
  }

  // ------------------------------------------------------------ prop helpers (hoisted)
  function goodsCard(x: number, z: number, rx: number, rz: number, w: number, h: number, kind: number) {
    const [u0, v0, u1, v1] = tileUV(kind % 8, Math.floor(kind / 8), 8, 2);
    // goods tiles are painted 256x256 with the item standing on the bottom edge
    goodsB.wall(x - rx * (w / 2), z - rz * (w / 2), x + rx * (w / 2), z + rz * (w / 2), FLOOR_Y, FLOOR_Y + h, -rz, rx, [u0, v0, u1, v1]);
  }
  /** chrome garment rail with hanging t-shirts / fabric bolts / souvenir fans, each a separate panel */
  function garmentRack(x: number, z: number, rx: number, rz: number, nx: number, nz: number, w: number, h: number, kind: number, seed: number) {
    const top = FLOOR_Y + Math.min(1.75, h);
    propB.setColor('#b8bcbf');
    for (const sd of [-1, 1]) propB.lathe(x + rx * sd * (w / 2), z + rz * sd * (w / 2), [[0.02, FLOOR_Y], [0.02, top]], 5, 0, false);
    propB.box(x, top - 0.02, z, w, 0.03, 0.03, rx, rz);
    propB.setColor('#7d8286');
    for (const sd of [-1, 1]) propB.box(x + rx * sd * (w / 2), FLOOR_Y, z + rz * sd * (w / 2), 0.05, 0.45, 0.03, rx, rz);
    // textured garments on hangers (goods atlas: printed tees, dresses / sarongs), hung face-on along the walkway
    const n = Math.max(3, Math.round(w / 0.11));
    for (let i = 0; i < n; i++) {
      const t = -w / 2 + 0.06 + ((w - 0.12) * (i + 0.5)) / n;
      const cx = x + rx * t, cz = z + rz * t;
      const gk = kind === 4 ? 4 + Math.floor(hash(seed * 3.1 + i * 1.7) * 2) : Math.floor(hash(seed * 3.1 + i * 1.7) * 4);
      const tile = GARMENT_TILE0 + gk;
      const [u0, v0, u1, v1] = tileUV(tile % 8, Math.floor(tile / 8), 8, 2);
      const gw = kind === 4 ? 0.5 : 0.52, gh = kind === 4 ? Math.min(1.4, h * 0.85) : 0.6;
      const sk = (hash(seed * 7.7 + i) - 0.5) * 0.12; // slight swing
      const ax = cx - nx * (gw / 2) + rx * sk, az = cz - nz * (gw / 2) + rz * sk;
      const bx = cx + nx * (gw / 2), bz = cz + nz * (gw / 2);
      goodsB.wall(ax, az, bx, bz, top - 0.02 - gh, top - 0.02, rx, rz, [u0, v0, u1, v1]);
    }
  }
  /** tiered timber stand of sacks / fruit crates */
  function produceStand(x: number, z: number, rx: number, rz: number, w: number, kind: number, seed: number) {
    propB.setColor('#6b4a2e');
    propB.box(x, FLOOR_Y, z, w, 0.7, 0.45, rx, rz);
    propB.box(x - rz * 0.2, FLOOR_Y + 0.45, z + rx * 0.2, w, 0.35, 0.3, rx, rz);
    const n = Math.max(2, Math.round(w / 0.4));
    for (let tier = 0; tier < 2; tier++)
      for (let i = 0; i < n; i++) {
        const t = -w / 2 + (w * (i + 0.5)) / n;
        const off = tier === 0 ? -0.15 : 0.2;
        const cx = x + rx * t - rz * off, cz = z + rz * t + rx * off;
        const y = FLOOR_Y + (tier === 0 ? 0.45 : 0.75);
        if (kind === 2) {
          propB.setColor(['#d8c7a0', '#c9b58a', '#e3d6b5'][Math.floor(hash(seed + i + tier * 9) * 3)]);
          propB.lathe(cx, cz, [[0.14, y], [0.17, y + 0.12], [0.15, y + 0.3], [0.1, y + 0.36]], 7, hash(seed + i), false);
          propB.setColor(['#7a3e1f', '#c97b2a', '#e6c35c', '#3a2a1a', '#a33a2a'][Math.floor(hash(seed * 2 + i + tier * 5) * 5)]);
          propB.lathe(cx, cz, [[0.1, y + 0.33], [0.06, y + 0.38], [0.0, y + 0.39]], 7, 0, false);
        } else {
          propB.setColor('#a07a4a');
          propB.box(cx, y, cz, w / n - 0.04, 0.3, 0.14, rx, rz);
          const fc = ['#e63946', '#f4a261', '#e9c46a', '#6a994e', '#f77f00'][Math.floor(hash(seed + i * 2.3 + tier) * 5)];
          propB.setColor(fc);
          for (let q = 0; q < 3; q++) propB.lathe(cx + rx * (q - 1) * 0.09, cz + rz * (q - 1) * 0.09, [[0.0, y + 0.1], [0.05, y + 0.14], [0.045, y + 0.19], [0.0, y + 0.21]], 6, 0, false);
        }
      }
  }
  function potPlant(x: number, y: number, z: number, size: number, seed: number) {
    const pot = ['#a8542f', '#3a3a3a', '#d8cfbd', '#2f4f6a', '#7a5230', '#b9b3a6'][Math.floor(hash(seed * 1.1) * 6)];
    propB.setColor(pot);
    const pr = 0.12 * size + 0.05;
    propB.lathe(x, z, [[pr * 0.72, y], [pr, y + pr * 1.5], [pr * 1.08, y + pr * 1.6]], 8, 0, false);
    const green = new THREE.Color('#3e6f34').offsetHSL(hash(seed * 2.3) * 0.08 - 0.04, 0, hash(seed * 3.7) * 0.1 - 0.05);
    const fy = y + pr * 1.4;
    if (hash(seed * 5.9) < 0.55) {
      // strap-leaved plant (dracaena / snake plant / palm): a fan of blades
      const nb = 7 + Math.floor(hash(seed * 6.1) * 5);
      for (let i = 0; i < nb; i++) {
        const a = hash(seed + i * 1.37) * Math.PI * 2;
        const lean = 0.15 + hash(seed + i * 2.11) * 0.45;
        const len = size * (0.45 + hash(seed + i * 0.7) * 0.4);
        const tx = x + Math.cos(a) * len * lean, tz = z + Math.sin(a) * len * lean, ty = fy + len;
        const wx = -Math.sin(a) * 0.035, wz = Math.cos(a) * 0.035;
        propB.setColor(green.clone().offsetHSL(0, 0, (hash(seed + i) - 0.5) * 0.1));
        const tri: V3[] = [[x - wx, fy, z - wz], [x + wx, fy, z + wz], [tx, ty, tz]];
        const n: V3 = [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3];
        for (const sg of [1, -1]) {
          const nn: V3 = [wx * sg * 20, 0.1, wz * sg * 20];
          const ord = sg > 0 ? [0, 1, 2] : [1, 0, 2];
          for (const k of ord) propB.vert(tri[k], nn, 0, 0);
        }
        void n;
      }
    } else {
      // leafy shrub (leaf-card clump from the street-planting kit; the occasional flowering one)
      const fr = pr * (1.2 + hash(seed) * 0.5);
      const fh = size * 0.55;
      propB.setColor(new THREE.Color('#3b2f24'));
      propB.lathe(x, z, [[pr * 0.95, fy - 0.02], [pr * 0.95, fy + 0.01]], 8); // soil
      potShrubs.push({ g: shrubClump(x, fy, z, fr * 1.15, fh, Math.abs(seed) % 1000, hash(seed * 8.1) < 0.3, hash(seed) * 6), x, z });
    }
  }
  function lantern(x: number, z: number, col: string, r: number, yc = CEIL - 0.75, hangTop = CEIL) {
    lanternB.setColor('#2a1a10');
    lanternB.lathe(x, z, [[0.008, yc + r * 0.55], [0.008, hangTop]], 3, 0, false);
    lanternB.setColor('#d4a017');
    lanternB.lathe(x, z, [[r * 0.32, yc + r * 0.48], [r * 0.32, yc + r * 0.58]], 8);
    lanternB.lathe(x, z, [[r * 0.32, yc - r * 0.58], [r * 0.32, yc - r * 0.48]], 8);
    lanternB.setColor(col);
    lanternB.lathe(x, z, [[r * 0.32, yc - r * 0.48], [r * 0.48, yc - r * 0.36], [r * 0.5, yc], [r * 0.48, yc + r * 0.36], [r * 0.32, yc + r * 0.48]], 10, 0, false);
    lanternB.setColor('#c1121f');
    lanternB.lathe(x, z, [[0.035, yc - r * 0.58 - 0.28], [0.015, yc - r * 0.58]], 4, 0, false);
  }
  function cornice(ax: number, az: number, bx: number, bz: number, nx: number, nz: number, y: number) {
    // stepped moulded cornice: bed moulding, corona, cymatium
    const tiers: [number, number, number, string][] = [
      [0.0, 0.07, 0.08, '#e6dfcf'],
      [0.07, 0.2, 0.18, '#f4eee0'],
      [0.2, 0.26, 0.28, '#ece5d4'],
    ];
    for (const [y0, y1, o, c] of tiers) {
      plasterB.setColor(c);
      plasterB.wall(ax + nx * o, az + nz * o, bx + nx * o, bz + nz * o, y + y0, y + y1, nx, nz);
      plasterB.flat([[ax, az], [bx, bz], [bx + nx * o, bz + nz * o], [ax + nx * o, az + nz * o]], y + y0, false);
      plasterB.flat([[ax, az], [bx, bz], [bx + nx * o, bz + nz * o], [ax + nx * o, az + nz * o]], y + y1, true);
    }
  }
  /** split air-con condenser on wall brackets with its pipe run (library part 'ac'); (x, z) is its centre on the wall face */
  function acUnit(x: number, y: number, z: number, ux: number, uz: number, nx: number, nz: number) {
    // along-axis as seen from outside: viewer's right is (nz, -nx)
    const rx = nz, rz = -nx;
    void ux; void uz;
    const ox = x - nx * 0.2 - rx * 0.4, oz = z - nz * 0.2 - rz * 0.4;
    unitSinks.part('ac', [rx, 0, nx, ox, 0, 1, 0, y, rz, 0, nz, oz, 0, 0, 0, 1], [0.86, 0.87, 0.86]);
  }
  /** thin 4-sided tube from a to b (bike frames, spokes, rails) */
  function rod(a: V3, b: V3, r: number) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const t = [d[0] / l, d[1] / l, d[2] / l];
    // any perpendicular pair
    let p1 = Math.abs(t[1]) < 0.9 ? [t[2], 0, -t[0]] : [1, 0, 0];
    const pl = Math.hypot(p1[0], p1[1], p1[2]) || 1;
    p1 = [p1[0] / pl, p1[1] / pl, p1[2] / pl];
    const p2 = [t[1] * p1[2] - t[2] * p1[1], t[2] * p1[0] - t[0] * p1[2], t[0] * p1[1] - t[1] * p1[0]];
    const off = (k: number): number[] => {
      const c = Math.cos((k * Math.PI) / 2), s2 = Math.sin((k * Math.PI) / 2);
      return [p1[0] * c + p2[0] * s2, p1[1] * c + p2[1] * s2, p1[2] * c + p2[2] * s2];
    };
    for (let k = 0; k < 4; k++) {
      const o0 = off(k), o1 = off(k + 1), om = off(k + 0.5);
      propB.quad(
        [
          [a[0] + o0[0] * r, a[1] + o0[1] * r, a[2] + o0[2] * r],
          [a[0] + o1[0] * r, a[1] + o1[1] * r, a[2] + o1[2] * r],
          [b[0] + o1[0] * r, b[1] + o1[1] * r, b[2] + o1[2] * r],
          [b[0] + o0[0] * r, b[1] + o0[1] * r, b[2] + o0[2] * r],
        ],
        [om[0], om[1], om[2]]
      );
    }
  }
  /** Parked bicycle: tyres, rims and spokes, a thin-tube diamond frame, bars, saddle, crank. */
  function bicycle(x: number, z: number, ux: number, uz: number, col: string) {
    const r = 0.34, wb = 0.52;
    const at = (a: number, y: number, side = 0): V3 => [x + ux * a - uz * side, y, z + uz * a + ux * side];
    const wheel = (a: number) => {
      const cy = FLOOR_Y + r;
      const ring = (rad: number, th: number, seg: number) => {
        for (let k = 0; k < seg; k++) {
          const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
          rod(at(a + Math.cos(a0) * rad, cy + Math.sin(a0) * rad), at(a + Math.cos(a1) * rad, cy + Math.sin(a1) * rad), th);
        }
      };
      propB.setColor('#1b1b1b');
      ring(r - 0.018, 0.02, 12); // tyre
      propB.setColor('#9a9ea2');
      ring(r - 0.045, 0.009, 12); // rim
      propB.setColor('#b8bcc0');
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const sd = k % 2 ? 0.02 : -0.02;
        rod(at(a, cy, sd), at(a + Math.cos(ang) * (r - 0.05), cy + Math.sin(ang) * (r - 0.05)), 0.0025);
      }
      propB.setColor('#5a5e62');
      rod(at(a, cy, -0.05), at(a, cy, 0.05), 0.022); // hub
    };
    wheel(-wb);
    wheel(wb);
    // diamond frame
    const rear = at(-wb, FLOOR_Y + r), bb = at(-0.02, FLOOR_Y + r - 0.04);
    const seatTop = at(-0.17, FLOOR_Y + r + 0.5), headTop = at(0.4, FLOOR_Y + r + 0.5), headBot = at(0.43, FLOOR_Y + r + 0.36);
    const front = at(wb, FLOOR_Y + r);
    propB.setColor(col);
    rod(seatTop, headTop, 0.016); // top tube
    rod(bb, headBot, 0.019); // down tube
    rod(bb, seatTop, 0.017); // seat tube
    for (const sd of [-0.045, 0.045]) {
      rod(at(-wb, FLOOR_Y + r, sd), bb, 0.009); // chain stays
      rod(at(-wb, FLOOR_Y + r, sd), at(-0.15, FLOOR_Y + r + 0.47, 0), 0.008); // seat stays
      rod(at(wb, FLOOR_Y + r, sd), headBot, 0.011); // fork
    }
    rod(headBot, headTop, 0.02); // head tube
    void rear;
    void front;
    // stem, bars, saddle, crank and chainring
    propB.setColor('#2a2c2e');
    const stem = at(0.39, FLOOR_Y + r + 0.62);
    rod(headTop, stem, 0.013);
    rod(at(0.36, FLOOR_Y + r + 0.63, -0.27), at(0.36, FLOOR_Y + r + 0.63, 0.27), 0.012);
    propB.setColor('#141414');
    for (const sd of [-0.27, 0.27]) rod(at(0.36, FLOOR_Y + r + 0.63, sd * 0.78), at(0.36, FLOOR_Y + r + 0.63, sd), 0.018); // grips
    rod(at(-0.17, FLOOR_Y + r + 0.5), at(-0.18, FLOOR_Y + r + 0.58), 0.011); // seat post
    const sp = at(-0.2, 0);
    propB.box(sp[0], FLOOR_Y + r + 0.58, sp[2], 0.25, 0.1, 0.05, ux, uz); // saddle
    propB.setColor('#55595d');
    const cyb = bb[1];
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
      rod(at(-0.02 + Math.cos(a0) * 0.09, cyb + Math.sin(a0) * 0.09, 0.05), at(-0.02 + Math.cos(a1) * 0.09, cyb + Math.sin(a1) * 0.09, 0.05), 0.008);
    }
    rod(at(-0.02 - 0.08, cyb - 0.12, 0.07), at(-0.02 + 0.08, cyb + 0.12, 0.07), 0.01); // crank arm
    propB.setColor('#2b2b2b');
    rod(at(-wb, FLOOR_Y + r + 0.02, 0.055), at(-0.02, cyb + 0.06, 0.055), 0.004); // chain top run
    rod(at(-wb, FLOOR_Y + r - 0.03, 0.055), at(-0.02, cyb - 0.08, 0.055), 0.004);
  }
  function stool(x: number, z: number, col: string) {
    propB.setColor(col);
    propB.lathe(x, z, [[0.17, FLOOR_Y], [0.13, FLOOR_Y + 0.44], [0.15, FLOOR_Y + 0.46]], 6);
  }
  function table(x: number, z: number, seed: number, marble: boolean) {
    propB.setColor('#6b6f73');
    propB.lathe(x, z, [[0.2, FLOOR_Y], [0.04, FLOOR_Y + 0.06], [0.03, FLOOR_Y + 0.7]], 6, 0, false);
    propB.setColor(marble ? '#ecebe6' : '#e8d9b5');
    // a moulded top, not a flat disc: underside step, rolled bullnose edge, a slightly raised face
    propB.lathe(x, z, [[0.3, FLOOR_Y + 0.705], [0.37, FLOOR_Y + 0.71], [0.385, FLOOR_Y + 0.725], [0.38, FLOOR_Y + 0.743], [0.362, FLOOR_Y + 0.75]], 16);
    const cols = ['#d62828', '#1d4ed8', '#16a34a', '#f4a261', '#e9e9e9'];
    const n = 3 + Math.floor(hash(seed * 1.7) * 2);
    for (let i = 0; i < n; i++) {
      const a = hash(seed) * 6 + (i / n) * Math.PI * 2;
      stool(x + Math.cos(a) * 0.62, z + Math.sin(a) * 0.62, cols[Math.floor(hash(seed * 3 + i) * cols.length)]);
    }
  }

  // ------------------------------------------------------------ meshes
  const group = new THREE.Group();
  group.name = 'shophouses';
  // Perf: the two heavy buckets are split into ground chunks so off-screen blocks are frustum-culled
  // (main view and shadow map). Street props also hide past `far` metres, where a stool or bicycle
  // is only a few pixels tall; AC units on the upper floors are kept in their own always-on bucket.
  const farChunks: { m: THREE.Mesh; minX: number; maxX: number; minZ: number; maxZ: number; far: number }[] = [];
  const add = (bucket: Bucket, mat: THREE.Material, withColor: boolean, shadow = true, name = '', far = 0, cell = 0) => {
    // Light buckets stay one mesh (one draw call); only the heavy ones are chunked.
    const chunks = cell
      ? bucket.buildChunks(withColor, cell)
      : [bucket.build(withColor)].filter((g): g is THREE.BufferGeometry => !!g).map((geo) => ({ geo, minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity, items: bucket.items.some((i) => i >= 0) ? Int32Array.from({ length: bucket.pos.length / 3 }, (_, i) => bucket.items[i] ?? -1) : undefined }));
    for (const c of chunks) {
      const m = new THREE.Mesh(c.geo, mat);
      if (c.items) {
        clutterLayer.attach(m, c.items);
        // a knocked item's triangles are read from and written back to this mesh's own arrays:
        // the page copy must stay (the engine drops the shophouse layer's arrays after upload)
        m.userData.keepArrays = true;
      }
      m.name = name;
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      group.add(m);
      if (far) farChunks.push({ m, minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ, far });
    }
    // The build arrays are plain JS number arrays (8 bytes a value) and this closure keeps every bucket
    // alive with the group: ~900 MB of page memory once the meshes have their typed copies.
    bucket.pos = [];
    bucket.nor = [];
    bucket.uv = [];
    bucket.col = [];
    bucket.items = [];
  };
  /** Called by the engine every few frames with the camera position. */
  group.userData.lodScale = 1; // set by the graphics tier (low tier draws street detail over a shorter range)
  if (signLayer) {
    signLayer.finish();
    group.add(signLayer.group);
  }
  group.userData.updateLod = (x: number, z: number) => {
    pollNight();
    const k = group.userData.lodScale as number;
    if (signLayer) {
      signLayer.setLodScale(k);
      signLayer.setNight((window as unknown as { __zb?: { timeOfDay?: string } }).__zb?.timeOfDay === 'night' ? 1 : 0);
      signLayer.update(x, z);
    }
    for (const c of farChunks) {
      const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ);
      const far = c.far * k;
      c.m.visible = dx * dx + dz * dz < far * far;
    }
  };
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
  add(shopB, dayBounce(std({ map: atl.shopfront, emissiveMap: atl.shopfront, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.32, roughness: 0.6 })), false, false, 'shopfronts');
  add(signB, dayBounce(std({ map: atl.signs, emissiveMap: atl.signs, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.18, roughness: 0.5 })), false, false, 'signs');
  add(signLitB, std({ map: atl.signs, emissiveMap: atl.signs, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.55, roughness: 0.4 }), false, false, 'signs-lit');
  add(bladeB, dayBounce(std({ map: atl.blades, emissiveMap: atl.blades, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.22, roughness: 0.5 })), false, false, 'signs-blade');
  add(upperB, plasterize(std({ map: atl.upper, vertexColors: true }), { detail: 0.6, base: 0 }), true, true, 'upper');
  add(goodsB, dayBounce(std({ map: atl.goods, alphaTest: 0.5, side: THREE.DoubleSide, emissiveMap: atl.goods, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.2 })), false, false, 'goods');
  floorB.forEach((fb, k) => add(fb, std({ map: atl.floors[k], roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), false, false, 'ffw-floor'));
  const plasterMat = plasterize(std({ vertexColors: true }));
  add(plasterB, plasterMat, true, true, 'plaster', 0, 240); // casts shadows
  add(brickB, brickMaterial(), true, true, 'brick', 0, 240);
  add(trimB, plasterMat, true, false, 'plaster-trim', 90, 96); // AO supplies the contact shadow; skipping the shadow pass keeps the cascades cheap
  const shopAtlas = buildInteriorAtlas(paintBackWall);
  add(glassRoomB, interiorMaterial('room'), true, false, 'win-glass', 0, 240);
  {
    // lit rooms behind shut louvres: the backing glows between the slats after dark
    const m = std({ vertexColors: true, roughness: 0.9 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.fkNight = FACADE_NIGHT;
      sh.uniforms.fkLate = FACADE_LATE;
      sh.uniforms.fkTime = FACADE_TIME;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBl = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vBl;\nuniform float fkNight;\nuniform float fkLate;\nuniform float fkTime;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float kind = vBl.x;
  vec3 lampC = kind < 1.5 ? vec3(1.0, 0.74, 0.42) : (kind < 2.5 ? vec3(0.8, 0.93, 1.0) : vec3(0.42, 0.58, 1.0));
  float on = fkNight * (1.0 - fkLate * step(0.2, fract(vBl.y * 43.0)));
  float flick = kind > 2.5 ? 0.4 + 0.6 * fract(sin(floor(fkTime * 6.0) * 12.9898 + vBl.y * 78.233) * 43758.5453) : 1.0;
  totalEmissiveRadiance += lampC * on * flick * (kind > 2.5 ? 0.16 : 0.34);
}`);
    };
    m.customProgramCacheKey = () => 'louvre-backlit';
    add(backlitB, m, true, false, 'win-backlit', 0, 240);
  }
  const midAtlas = buildInteriorMidAtlas();
  // LouLou (Keong Saik Rd) trades from the 1950s walk-up that plainBuildings builds as a 'panel' block;
  // its maroon canvas awning still comes from here, hung from the first-floor slab over the column line
  {
    const mx = 329.2, mz = -169.6, nx = 0.991, nz = -0.131, // bay placed from the matched-pose pano (V078), not the OSM point
      rx = nz, rz = -nx, hw = 2.1, t = 0.1;
    queueAwning({ ax: mx - rx * hw + nx * t, az: mz - rz * hw + nz * t, bx: mx + rx * hw + nx * t, bz: mz + rz * hw + nz * t, ox: nx, oz: nz, y: 3.55, depth: 1.5, drop: 0.55, color: '#7a1f2e', text: 'LOU LOU', fg: '#f4efe6' });
  }
  const awningMesh = buildAwnings(lowTier);
  if (awningMesh) scene.add(awningMesh);
  scene.add(buildCornerFeatures()); // rounded art deco corner of The Working Capitol
  add(glassShopB, interiorMaterial('shop', { atlas: shopAtlas, mid: midAtlas }), true, false, 'shop-glass', 0, 240);
  add(openShopB, interiorMaterial('shop', { atlas: shopAtlas, glass: false, mid: midAtlas }), true, false, 'shop-open', 0, 240);
  add(tileB, std({ map: peranakanTiles(), roughness: 0.25 }), false, false, 'tiles', 90, 128);
  add(tubeB, std({ vertexColors: true, emissive: new THREE.Color('#fff6e8'), emissiveIntensity: 1.6 }), true, false, 'tubes', 90, 128);
  // louvred shutter leaves: one instanced mesh per ground cell, hidden past LEAF_FAR (the dark
  // backing plate behind each closed pair carries the read at distance)
  {
    const geo = louvreLeafGeometry(16);
    const mat = std({ roughness: 0.72, side: THREE.DoubleSide });
    // same daytime bounce as the plaster, so painted (often white) louvres keep their colour in shade
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.fkNight = FACADE_NIGHT;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float fkNight;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * 0.13 * (1.0 - fkNight);');
    };
    const LCELL = 96;
    const cells = new Map<number, typeof leaves>();
    for (const l of leaves) {
      const k = Math.floor(l.x / LCELL) * 4096 + Math.floor(l.z / LCELL);
      let a = cells.get(k);
      if (!a) cells.set(k, (a = []));
      a.push(l);
    }
    for (const list of cells.values()) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      list.forEach((l, i) => {
        im.setMatrixAt(i, l.m);
        im.setColorAt(i, l.c);
        minX = Math.min(minX, l.x); maxX = Math.max(maxX, l.x); minZ = Math.min(minZ, l.z); maxZ = Math.max(maxZ, l.z);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.name = 'shutter-leaves';
      im.castShadow = false;
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      group.add(im);
      farChunks.push({ m: im, minX, maxX, minZ, maxZ, far: 60 });
    }
    // (the layer's closures outlive the build: let go of the per-leaf matrices and colours)
    leaves.length = 0;
  }
  // facade library parts (src/game/facades/parts.ts): one instanced mesh per part and 96 m ground cell
  {
    const partMat = plasterize(std({ vertexColors: true }), { streaks: 0.5, base: 0 });
    const PCELL = 96;
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (const [name, list] of partInst) {
      const src = partGeometry(name, lowTier);
      if (!src.pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(src.pos, 3));
      geo.setAttribute('normal', packNormals(src.nor));
      geo.setAttribute('color', packColors(src.col));
      const cells = new Map<number, typeof list>();
      for (const it of list) {
        const k = Math.floor(it.m[3] / PCELL) * 4096 + Math.floor(it.m[11] / PCELL);
        let a = cells.get(k);
        if (!a) cells.set(k, (a = []));
        a.push(it);
      }
      for (const items of cells.values()) {
        const im = new THREE.InstancedMesh(geo, partMat, items.length);
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        items.forEach((it, i) => {
          m4.set(it.m[0], it.m[1], it.m[2], it.m[3], it.m[4], it.m[5], it.m[6], it.m[7], it.m[8], it.m[9], it.m[10], it.m[11], 0, 0, 0, 1);
          im.setMatrixAt(i, m4);
          im.setColorAt(i, col.setRGB(it.c[0], it.c[1], it.c[2]));
          minX = Math.min(minX, it.m[3]); maxX = Math.max(maxX, it.m[3]); minZ = Math.min(minZ, it.m[11]); maxZ = Math.max(maxZ, it.m[11]);
        });
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.computeBoundingSphere();
        im.name = 'facade-parts';
        im.castShadow = false;
        im.receiveShadow = true;
        im.matrixAutoUpdate = false;
        group.add(im);
        farChunks.push({ m: im, minX, maxX, minZ, maxZ, far: PART_FAR[name] ?? 80 });
      }
    }
    partInst.clear();
  }
  const propMat = std({ vertexColors: true, roughness: 0.7 });
  // potted shrubs: merged per 96 m cell, hidden with the other street props past 110 m
  if (potShrubs.length) {
    const shrubMat = leafCardMaterial('/textures/foliage/shrub_atlas.png');
    const cells = new Map<number, typeof potShrubs>();
    for (const p of potShrubs) {
      const k = Math.floor(p.x / 96) * 4096 + Math.floor(p.z / 96);
      let a = cells.get(k);
      if (!a) cells.set(k, (a = []));
      a.push(p);
    }
    for (const list of cells.values()) {
      const g = mergeGeometries(list.map((p) => p.g), false);
      list.forEach((p) => p.g.dispose());
      if (!g) continue;
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      const m = new THREE.Mesh(g, shrubMat);
      m.name = 'pot-shrubs';
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
      farChunks.push({ m, minX: bb.min.x, maxX: bb.max.x, minZ: bb.min.z, maxZ: bb.max.z, far: 110 });
    }
  }
  add(propB, propMat, true, false, 'props', 110, 96); // ~300k triangles of street furniture
  add(acB, propMat, true, false, 'ac-units');
  add(detailB, std({ map: atl.details, roughness: 0.75 }), false, false, 'details');
  add(lanternB, std({ vertexColors: true, emissive: new THREE.Color('#ff3b1f'), emissiveIntensity: 0.35, roughness: 0.6 }), true, false, 'lanterns');
  add(roofTileB, weatherMaterial(clayRoofMaterial(), { grime: 0, streaks: 0, blotch: 1.6 }), false, true, 'roof');
  add(roofFlatB, std({ color: '#9a9a96' }), false, true, 'roof-flat');
  if (heroObj) {
    const nm = (part: string, lod: number) => (lod === 1 ? part : part + 'L' + lod);
    if (aframeMats.length) addInstancedLods({ scene: group, obj: buildAFrame(), matrices: aframeMats, name: nm });
    if (kumquatMats.length) addInstancedLods({ scene: group, obj: buildPottedKumquat(), matrices: kumquatMats, name: nm });
    const best = lanternCands.sort((a, b) => a.d - b.d)[0];
    if (best) {
      const lantern = buildRedLantern();
      registerNightObject({ setNight: setRedLanternsNight });
      addInstancedLods({ scene: group, obj: lantern, matrices: best.ms, name: nm });
      addInstancedLods({ scene: group, obj: buildLanternTassel(), matrices: best.ts, name: nm });
    }
    (window as unknown as { __heroShopObjects?: object }).__heroShopObjects = { aframes: aframeMats.length, kumquats: kumquatMats.length, lanterns: best ? best.ms.length : 0, lanternSpotDist: best?.d, at: { ...heroAt, lantern: best ? [best.ms[0].elements[12], best.ms[0].elements[14]] : null } };
  }
  // each range-hidden chunk's ground rectangle and range: out of range it can leave the GPU (worldCells.ts)
  const lodScale = () => group.userData.lodScale as number;
  for (const c of farChunks) c.m.userData.zbRange = { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ, far: c.far, scale: lodScale };
  scene.add(group);

  return { replaced, replacedSrc, colliders };
}
