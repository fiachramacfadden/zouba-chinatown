import * as THREE from 'three';
import { buildShopAtlases, FACADE_COLOURS, SHOPS, tileUV, VSIGN_COUNT, weatherMaterial } from './shopfrontArt';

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

class Bucket {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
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
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (withColor) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
  /**
   * Same triangles, split into square ground cells (by triangle centroid) so each chunk has a tight
   * bounding sphere: the renderer then frustum-culls them for the camera and the sun's shadow map.
   */
  buildChunks(withColor: boolean, cell: number): { geo: THREE.BufferGeometry; minX: number; maxX: number; minZ: number; maxZ: number }[] {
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
    const out: { geo: THREE.BufferGeometry; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
    for (const tris of cells.values()) {
      const n = tris.length * 3;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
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
          const x = pos[v * 3], z = pos[v * 3 + 2];
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeBoundingSphere();
      out.push({ geo: g, minX, maxX, minZ, maxZ });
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
}

export function buildShophouseLayer(
  scene: THREE.Scene,
  buildings: OsmBuilding[],
  skip: (cx: number, cz: number) => boolean,
  roads: OsmRoad[] = [],
  extraSolids: Ring[] = []
): ShophouseLayerResult {
  SHOP_SIGNS.length = 0;
  const replaced: Ring[] = [];
  const replacedSrc: Ring[] = [];
  const colliders: Ring[] = [];
  const atl = buildShopAtlases();
  const roofTex = makeRoofTiles();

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

  // ---- buckets (one per material)
  const shopB = new Bucket();
  const signB = new Bucket();
  const upperB = new Bucket();
  const goodsB = new Bucket();
  const floorB = [new Bucket(), new Bucket(), new Bucket(), new Bucket()];
  const plasterB = new Bucket(); // vertex coloured: columns, beams, ceilings, side walls, ledges, parapets
  const propB = new Bucket(); // vertex coloured furniture, pots, AC units
  const acB = new Bucket(); // AC units on upper floors: same material as props, but never distance-hidden
  const lanternB = new Bucket(); // emissive lanterns
  const detailB = new Bucket(); // plaster friezes + vertical signboards (details atlas)
  const roofTileB = new Bucket();
  const roofFlatB = new Bucket();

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
  for (let bi = 0; bi < buildings.length; bi++) {
    const b = buildings[bi];
    if (!b.p || b.p.length < 3) continue;
    const [cx, cz] = b.c;
    if (Math.hypot(cx, cz) > 450) continue;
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
    const area = Math.abs(ringArea(ring));
    if (area < 12) continue;

    const floors = Math.max(1, Math.min(2, Math.round((h - GROUND_H) / FLOOR_H)));
    const top = GROUND_H + floors * FLOOR_H;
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
        const s = facingRoad(mx, mz, nx, nz, dx / len, dz / len);
        if (s && !s.minor) {
          kind = 'front';
          road = s.name;
          ped = s.ped;
        }
      }
      edges.push({ ax, az, bx, bz, len, nx, nz, rx: nz, rz: -nx, kind, road, pedestrian: ped });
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
    const floorKind = Math.floor(hash(bseed * 3.3) * 4);
    const bci = pickColour(cx, cz, bseed);
    place(cx, cz, -1, bci);
    const wallCol = facade(bci);

    // ---- walls
    for (let i = 0; i < N; i++) {
      const e = edges[i];
      const ia = inset[i], ib = inset[(i + 1) % N];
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
          for (let k = 0; k < nb; k++) {
            const t0 = k / nb, t1 = (k + 1) / nb;
            const x0 = e.ax + (e.bx - e.ax) * t0, z0 = e.az + (e.bz - e.az) * t0;
            const x1 = e.ax + (e.bx - e.ax) * t1, z1 = e.az + (e.bz - e.az) * t1;
            for (let f = 0; f < floors; f++) {
              const idx = bci * 2 + (f % 2);
              const [u0, v0, u1, v1] = tileUV(idx % 8, Math.floor(idx / 8), 8, 8);
              upperB.wall(x0, z0, x1, z1, GROUND_H + f * FLOOR_H, GROUND_H + (f + 1) * FLOOR_H, e.nx, e.nz, [u0, v0, u1, v1]);
            }
            // rear/side elevations carry most of the AC condensers
            if (hash(bseed + i * 3.7 + k * 1.3) < 0.55) {
              const f = Math.floor(hash(bseed + k * 9.1 + i) * floors);
              const t = 0.25 + hash(bseed * 1.7 + k) * 0.5;
              const ax2 = x0 + (x1 - x0) * t + e.nx * 0.2, az2 = z0 + (z1 - z0) * t + e.nz * 0.2;
              acUnit(ax2, GROUND_H + f * FLOOR_H + 0.35, az2, -e.nz, e.nx, e.nx, e.nz);
            }
          }
        }
      } else {
        buildFront(e, ia, ib, i);
      }
      // frieze band (fronts paint theirs per unit), moulded cornice, parapet with coping
      if (e.kind !== 'front') {
        plasterB.setColor(e.kind === 'party' ? mixc(wallCol, CREAM, 0.35).multiplyScalar(0.92) : mixc(wallCol, CREAM, 0.5));
        plasterB.wall(e.ax, e.az, e.bx, e.bz, top, top + FRIEZE_H, e.nx, e.nz);
      }
      if (e.kind !== 'party') cornice(e.ax, e.az, e.bx, e.bz, e.nx, e.nz, top + FRIEZE_H);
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
      const P = (s: number, t = 0): [number, number] => [Lx + e.rx * s - e.nx * t, Lz + e.rz * s - e.nz * t];
      const sOf = (p: [number, number]) => (p[0] - Lx) * e.rx + (p[1] - Lz) * e.rz;
      const sa = sOf(ia), sb = sOf(ib);
      const sIn0 = Math.min(sa, sb), sIn1 = Math.max(sa, sb);
      const clampIn = (s: number) => Math.max(sIn0, Math.min(sIn1, s));
      const prevE = edges[(ei - 1 + N) % N], nextE = edges[(ei + 1) % N];
      const leftAdj = leftIsA ? prevE : nextE, rightAdj = leftIsA ? nextE : prevE;

      const nUnits = L < 2.2 ? 0 : Math.max(1, Math.round(L / 5.4));
      const unitShops: number[] = [];
      const bounds: number[] = [];
      for (let k = 0; k <= Math.max(1, nUnits); k++) bounds.push((k * L) / Math.max(1, nUnits));
      const flUV = (x: number, z: number): [number, number] => [((x - Lx) * e.rx + (z - Lz) * e.rz) / 0.8, ((x - Lx) * -e.nx + (z - Lz) * -e.nz) / 0.8];

      for (let k = 0; k < bounds.length - 1; k++) {
        const s0 = bounds[k], s1 = bounds[k + 1], w = s1 - s0;
        const mid = P((s0 + s1) / 2);
        const useed = bseed * 1.3 + ei * 17.1 + k * 5.7;
        const hasShop = nUnits > 0;
        const shop = hasShop ? pickShop(mid[0], mid[1], e.road, useed) : KIND('closed');
        const ci = nUnits > 1 ? pickColour(mid[0], mid[1], useed + 0.5) : bci;
        place(mid[0], mid[1], hasShop ? shop : -1, ci);
        if (hasShop && shop >= 0) SHOP_SIGNS.push({ x: mid[0], z: mid[1], nx: e.nx, nz: e.nz, shop });
        const fcol = facade(ci);
        const entry = SHOPS[shop];
        unitShops.push(hasShop ? shop : -1);

        // --- walkway floor & ceiling (polygon between column line and shopfront line)
        if (D > 0) {
          const poly: [number, number][] = [P(s0), P(s1), P(clampIn(s1), D), P(clampIn(s0), D)];
          const fk = nUnits > 1 ? Math.floor(hash(useed * 2.9) * 4) : floorKind;
          floorB[fk].flat(poly, FLOOR_Y, true, flUV);
          plasterB.setColor(mixc(CREAM, new THREE.Color('#d8d2c4'), 0.5));
          plasterB.flat(poly, CEIL, false);
          // fascia beam: underside + inner face
          plasterB.setColor(mixc(fcol, CREAM, 0.55).multiplyScalar(0.9));
          plasterB.flat([P(s0), P(s1), P(s1, BEAM_D), P(s0, BEAM_D)], BEAM_B, false);
          const [b0x, b0z] = P(s0, BEAM_D), [b1x, b1z] = P(s1, BEAM_D);
          plasterB.wall(b0x, b0z, b1x, b1z, BEAM_B, CEIL, -e.nx, -e.nz);
        }
        // fascia front face
        plasterB.setColor(mixc(fcol, CREAM, 0.45));
        const [f0x, f0z] = P(s0), [f1x, f1z] = P(s1);
        plasterB.wall(f0x, f0z, f1x, f1z, D > 0 ? BEAM_B : CEIL, GROUND_H, e.nx, e.nz);

        // --- shopfront on the inset line
        const c0 = clampIn(s0), c1 = clampIn(s1);
        if (c1 - c0 > 0.2) {
          const [q0x, q0z] = P(c0, D), [q1x, q1z] = P(c1, D);
          if (hasShop) {
            const [u0, v0, u1, v1] = tileUV(shop % 8, Math.floor(shop / 8), 8, 4);
            const fa = (c0 - s0) / w, fb = (c1 - s0) / w;
            shopB.wall(q0x, q0z, q1x, q1z, FLOOR_Y - 0.04, CEIL, e.nx, e.nz, [u0 + (u1 - u0) * fa, v0, u0 + (u1 - u0) * fb, v1]);
          } else {
            plasterB.setColor(mixc(fcol, CREAM, 0.3));
            plasterB.wall(q0x, q0z, q1x, q1z, 0, CEIL, e.nx, e.nz);
          }
        }

        // --- signboard on the fascia
        if (hasShop && w > 2) {
          const inset0 = D > 0 ? COL / 2 + 0.12 : 0.25;
          const sw = w - inset0 * 2;
          const sh = Math.min(0.8, (sw / 8) * 1.45);
          const yc = D > 0 ? (BEAM_B + GROUND_H) / 2 : CEIL + 0.22;
          const [g0x, g0z] = P(s0 + inset0, -0.05), [g1x, g1z] = P(s1 - inset0, -0.05);
          const [u0, v0, u1, v1] = tileUV(shop % 2, Math.floor(shop / 2), 2, 16);
          signB.wall(g0x, g0z, g1x, g1z, yc - sh / 2, yc + sh / 2, e.nx, e.nz, [u0, v0, u1, v1]);
          // board edges
          plasterB.setColor(new THREE.Color(entry.bg).multiplyScalar(0.6));
          plasterB.flat([P(s0 + inset0, 0), P(s1 - inset0, 0), P(s1 - inset0, -0.05), P(s0 + inset0, -0.05)], yc + sh / 2, true);
          plasterB.flat([P(s0 + inset0, 0), P(s1 - inset0, 0), P(s1 - inset0, -0.05), P(s0 + inset0, -0.05)], yc - sh / 2, false);
        }

        // --- upper storeys of this unit
        for (let f = 0; f < floors; f++) {
          const idx = ci * 2 + (f % 2);
          const [u0, v0, u1, v1] = tileUV(idx % 8, Math.floor(idx / 8), 8, 8);
          upperB.wall(f0x, f0z, f1x, f1z, GROUND_H + f * FLOOR_H, GROUND_H + (f + 1) * FLOOR_H, e.nx, e.nz, [u0, v0, u1, v1]);
          if (f > 0) {
            // string course between upper floors
            plasterB.setColor(CREAM);
            const [a0x, a0z] = P(s0, -0.06), [a1x, a1z] = P(s1, -0.06);
            const y = GROUND_H + f * FLOOR_H;
            plasterB.wall(a0x, a0z, a1x, a1z, y - 0.06, y + 0.06, e.nx, e.nz);
            plasterB.flat([P(s0), P(s1), P(s1, -0.06), P(s0, -0.06)], y + 0.06, true);
          }
        }
        // plaster frieze under the top cornice
        {
          const fr = Math.floor(hash(useed * 2.7 + ci) * 16);
          const [u0, v0, u1, v1] = tileUV(fr % 2, Math.floor(fr / 2), 2, 16);
          detailB.wall(f0x, f0z, f1x, f1z, top, top + FRIEZE_H, e.nx, e.nz, [u0, v0, u1, v1]);
        }
        // projecting cornice over the five-foot way, then a ledge with plants
        plasterB.setColor(CREAM);
        {
          const [a0x, a0z] = P(s0, -0.22), [a1x, a1z] = P(s1, -0.22);
          plasterB.wall(a0x, a0z, a1x, a1z, GROUND_H - 0.02, GROUND_H + 0.2, e.nx, e.nz);
          plasterB.flat([P(s0), P(s1), P(s1, -0.22), P(s0, -0.22)], GROUND_H + 0.2, true);
          plasterB.flat([P(s0), P(s1), P(s1, -0.22), P(s0, -0.22)], GROUND_H - 0.02, false);
        }
        if (!hasShop) continue;

        // --- AC condenser on the facade
        if (hash(useed * 6.1) < 0.15) {
          const f = Math.floor(hash(useed * 7.7) * floors);
          const sx = hash(useed * 8.3) < 0.5 ? s0 + 0.75 : s1 - 0.75;
          const [ax2, az2] = P(sx, -0.2);
          const y = GROUND_H + f * FLOOR_H + 1.0;
          propB.setColor('#d9dcdc');
          propB.box(ax2, y, az2, 0.82, 0.34, 0.56, e.rx, e.rz);
          propB.setColor('#555a5e');
          const [g0x, g0z] = P(sx - 0.18, -0.375), [g1x, g1z] = P(sx + 0.18, -0.375);
          propB.wall(g0x, g0z, g1x, g1z, y + 0.1, y + 0.46, e.nx, e.nz);
          propB.setColor('#8a8f92');
          propB.box(ax2, y - 0.05, az2, 0.9, 0.42, 0.05, e.rx, e.rz);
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
        // goods racks in front of the shop
        const goods = entry.goods || [];
        let gs = sIn(c0 + 0.25);
        for (let g = 0; g < goods.length; g++) {
          const kind = goods[g];
          const [gw, gh] = GOODS_SIZE[kind] || [1.2, 1.2];
          if (kind === 5) {
            // A-frame menu board out by the column line
            const s = s1 - COL - 0.5;
            const [mx2, mz2] = P(s, 0.6);
            goodsCard(mx2, mz2, e.rx, e.rz, gw, gh, kind);
            continue;
          }
          const reps = kind === 0 || kind === 1 ? Math.min(2, Math.floor((c1 - c0 - 1.6) / gw)) : 1;
          for (let r = 0; r < Math.max(1, reps); r++) {
            const s = Math.min(c1 - 0.1 - gw / 2, gs + gw / 2);
            if (s - gw / 2 < c0) break;
            const depth = D - 0.32 - (kind === 2 || kind === 3 ? 0.2 : 0);
            const [x2, z2] = P(s, depth);
            goodsCard(x2, z2, e.rx, e.rz, gw, gh, kind);
            gs = s + gw / 2 + 0.15;
          }
          // keep the door free
          gs = Math.max(gs, (c0 + c1) / 2 + 0.7);
        }
        // kopitiam / restaurant tables & stools
        if (entry.tables) {
          const nt = w > 4.2 ? 2 : 1;
          for (let t = 0; t < nt; t++) {
            const s = s0 + (w * (t + 1)) / (nt + 1);
            const [tx, tz] = P(s, 0.95);
            table(tx, tz, useed + t, hash(useed + t * 3) < 0.5);
          }
          if (e.pedestrian) {
            // more tables out on the street
            for (let t = 0; t < nt; t++) {
              const s = s0 + (w * (t + 1)) / (nt + 1);
              const [tx, tz] = P(s, -1.6);
              table(tx, tz, useed + t + 9, true);
            }
          }
        }
        // potted plants by the columns
        if (hash(useed * 5.3) < 0.5) {
          const s = hash(useed * 1.9) < 0.5 ? s0 + COL / 2 + 0.35 : s1 - COL / 2 - 0.35;
          const [px2, pz2] = P(s, 0.4);
          potPlant(px2, FLOOR_Y, pz2, 0.8 + hash(useed * 4.4) * 0.6, useed * 3);
        }
        // letterbox and house-number plate by the door
        if (c1 - c0 > 1.6) {
          const ms = hash(useed * 6.6) < 0.5 ? c0 + 0.35 : c1 - 0.35;
          const [mbx, mbz] = P(ms, D - 0.09);
          propB.setColor(['#7a1f1f', '#2f4a32', '#5f6468', '#1f3550'][Math.floor(hash(useed * 7.1) * 4)]);
          propB.box(mbx, 1.05, mbz, 0.3, 0.16, 0.38, e.rx, e.rz);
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
          bicycle(bx2, bz2, e.rx, e.rz, ['#1d4ed8', '#111', '#b91c1c', '#e5e5e5', '#2f6b3f'][Math.floor(hash(useed * 3.3) * 5)]);
        }
        // a stool and a crate by the door of older shops
        if (!entry.tables && hash(useed * 8.8) < 0.3) {
          const [sx2, sz2] = P(sIn(c1 - 0.6), D - 0.45);
          stool(sx2, sz2, ['#d62828', '#1d4ed8', '#16a34a'][Math.floor(hash(useed) * 3)]);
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
          const ccol = mixc(wallCol, CREAM, 0.6);
          plasterB.setColor(ccol);
          plasterB.box(qx, 0, qz, COL, COL, BEAM_B, e.rx, e.rz, false);
          // moulded base: plinth + torus
          plasterB.setColor(ccol.clone().multiplyScalar(0.8));
          plasterB.box(qx, 0, qz, COL + 0.12, COL + 0.12, 0.3, e.rx, e.rz);
          plasterB.setColor(ccol.clone().multiplyScalar(0.92));
          plasterB.box(qx, 0.3, qz, COL + 0.06, COL + 0.06, 0.08, e.rx, e.rz);
          // moulded capital: necking band, echinus, abacus
          plasterB.setColor(CREAM);
          plasterB.box(qx, BEAM_B - 0.5, qz, COL + 0.03, COL + 0.03, 0.05, e.rx, e.rz);
          plasterB.box(qx, BEAM_B - 0.22, qz, COL + 0.06, COL + 0.06, 0.1, e.rx, e.rz);
          plasterB.setColor(mixc(CREAM, ccol, 0.3));
          plasterB.box(qx, BEAM_B - 0.12, qz, COL + 0.14, COL + 0.14, 0.12, e.rx, e.rz);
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
    {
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
      const base = top + 1.0;
      const rise = Math.min(4.2, 0.42 * Math.min(dPos, dNeg) + 0.4);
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
            roofTileB.vert(q, [nrm.x, nrm.y, nrm.z], along / 3.4, slope / 3.4);
          }
        }
      }
      if (!ok) {
        const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
        let tris: number[][] = [];
        try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch { tris = []; }
        for (const t of tris) roofFlatB.flat(t.map((k) => [contour[k].x, contour[k].y] as [number, number]), base, true, (x, z) => [x / 4, z / 4]);
      } else {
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
            if (Math.max(h0, h1) <= top + PARAPET_TOP + 0.02) continue;
            plasterB.quad([[x0, top + PARAPET_TOP - 0.05, z0], [x1, top + PARAPET_TOP - 0.05, z1], [x1, h1, z1], [x0, h0, z0]], [e.nx, 0, e.nz]);
          }
        }
      }
    }
    replaced.push(ring);
    replacedSrc.push(b.p);
    colliders.push(inset.map(([x, z]) => [x, z] as [number, number]));
  }

  // ------------------------------------------------------------ prop helpers (hoisted)
  function goodsCard(x: number, z: number, rx: number, rz: number, w: number, h: number, kind: number) {
    const [u0, v0, u1, v1] = tileUV(kind % 8, Math.floor(kind / 8), 8, 2);
    // goods tiles are painted 256x256 with the item standing on the bottom edge
    goodsB.wall(x - rx * (w / 2), z - rz * (w / 2), x + rx * (w / 2), z + rz * (w / 2), FLOOR_Y, FLOOR_Y + h, -rz, rx, [u0, v0, u1, v1]);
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
      // clipped shrub
      propB.setColor(green);
      const fr = pr * (1.2 + hash(seed) * 0.5);
      const fh = size * 0.55;
      propB.lathe(x, z, [[pr * 0.9, fy], [fr * 1.05, fy + fh * 0.3], [fr, fy + fh * 0.6], [fr * 0.6, fy + fh * 0.88], [0.0, fy + fh]], 9, hash(seed) * 2, false);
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
  function acUnit(x: number, y: number, z: number, ux: number, uz: number, nx: number, nz: number) {
    acB.setColor('#dcdedc');
    acB.box(x, y, z, 0.82, 0.34, 0.56, ux, uz);
    acB.setColor('#4e5357');
    acB.wall(x + nx * 0.175 - ux * 0.05, z + nz * 0.175 - uz * 0.05, x + nx * 0.175 + ux * 0.3, z + nz * 0.175 + uz * 0.3, y + 0.1, y + 0.46, nx, nz);
    acB.setColor('#8a8f92');
    acB.box(x - nx * 0.02, y - 0.05, z - nz * 0.02, 0.9, 0.42, 0.05, ux, uz);
  }
  function disc(x: number, y: number, z: number, ux: number, uz: number, r: number) {
    // vertical disc in the plane spanned by (ux,uz) and up, both faces
    const pts: V3[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pts.push([x + ux * Math.cos(a) * r, y + Math.sin(a) * r, z + uz * Math.cos(a) * r]);
    }
    for (const sgn of [1, -1]) {
      const n: V3 = [-uz * sgn, 0, ux * sgn];
      for (let i = 1; i + 1 < pts.length; i += 2) propB.quad([pts[0], pts[i], pts[i + 1], pts[Math.min(i + 2, pts.length - 1)]], n);
    }
  }
  function bicycle(x: number, z: number, ux: number, uz: number, col: string) {
    const r = 0.33, wb = 0.52;
    propB.setColor('#1c1c1c');
    disc(x - ux * wb, FLOOR_Y + r, z - uz * wb, ux, uz, r);
    disc(x + ux * wb, FLOOR_Y + r, z + uz * wb, ux, uz, r);
    propB.setColor('#bdbdbd');
    disc(x - ux * wb + -uz * 0.004, FLOOR_Y + r, z - uz * wb + ux * 0.004, ux, uz, r * 0.82);
    disc(x + ux * wb + -uz * 0.004, FLOOR_Y + r, z + uz * wb + ux * 0.004, ux, uz, r * 0.82);
    propB.setColor(col);
    propB.box(x, FLOOR_Y + r + 0.32, z, wb * 1.5, 0.04, 0.04, ux, uz); // top tube
    propB.box(x - ux * 0.18, FLOOR_Y + r - 0.05, z - uz * 0.18, 0.05, 0.04, 0.42, ux, uz); // seat tube
    propB.box(x + ux * 0.45, FLOOR_Y + r - 0.05, z + uz * 0.45, 0.05, 0.04, 0.5, ux, uz); // head tube
    propB.box(x, FLOOR_Y + r - 0.02, z, wb * 1.3, 0.04, 0.04, ux, uz); // down tube (flattened)
    propB.setColor('#111');
    propB.box(x - ux * 0.2, FLOOR_Y + r + 0.4, z - uz * 0.2, 0.24, 0.1, 0.05, ux, uz); // saddle
    propB.box(x + ux * 0.47, FLOOR_Y + r + 0.45, z + uz * 0.47, 0.06, 0.5, 0.03, ux, uz); // handlebar
  }
  function stool(x: number, z: number, col: string) {
    propB.setColor(col);
    propB.lathe(x, z, [[0.17, FLOOR_Y], [0.13, FLOOR_Y + 0.44], [0.15, FLOOR_Y + 0.46]], 6);
  }
  function table(x: number, z: number, seed: number, marble: boolean) {
    propB.setColor('#6b6f73');
    propB.lathe(x, z, [[0.2, FLOOR_Y], [0.04, FLOOR_Y + 0.06], [0.03, FLOOR_Y + 0.7]], 6, 0, false);
    propB.setColor(marble ? '#ecebe6' : '#e8d9b5');
    propB.lathe(x, z, [[0.38, FLOOR_Y + 0.7], [0.38, FLOOR_Y + 0.75]], 10);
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
      : [bucket.build(withColor)].filter((g): g is THREE.BufferGeometry => !!g).map((geo) => ({ geo, minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity }));
    for (const c of chunks) {
      const m = new THREE.Mesh(c.geo, mat);
      m.name = name;
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      group.add(m);
      if (far) farChunks.push({ m, minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ, far });
    }
  };
  /** Called by the engine every few frames with the camera position. */
  group.userData.updateLod = (x: number, z: number) => {
    for (const c of farChunks) {
      const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ);
      c.m.visible = dx * dx + dz * dz < c.far * c.far;
    }
  };
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
  add(shopB, std({ map: atl.shopfront, emissiveMap: atl.shopfront, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.32, roughness: 0.6 }), false, false, 'shopfronts');
  add(signB, std({ map: atl.signs, emissiveMap: atl.signs, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.18, roughness: 0.5 }), false, false, 'signs');
  add(upperB, weatherMaterial(std({ map: atl.upper }), { grime: 0, streaks: 1.4 }), false, true, 'upper');
  add(goodsB, std({ map: atl.goods, alphaTest: 0.5, side: THREE.DoubleSide, emissiveMap: atl.goods, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.2 }), false, false, 'goods');
  floorB.forEach((fb, k) => add(fb, std({ map: atl.floors[k], roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), false, false, 'ffw-floor'));
  add(plasterB, weatherMaterial(std({ vertexColors: true })), true, true, 'plaster', 0, 160); // ~250k triangles, casts shadows
  const propMat = std({ vertexColors: true, roughness: 0.7 });
  add(propB, propMat, true, false, 'props', 110, 96); // ~300k triangles of street furniture
  add(acB, propMat, true, false, 'ac-units');
  add(detailB, std({ map: atl.details, roughness: 0.75 }), false, false, 'details');
  add(lanternB, std({ vertexColors: true, emissive: new THREE.Color('#ff3b1f'), emissiveIntensity: 0.35, roughness: 0.6 }), true, false, 'lanterns');
  add(roofTileB, weatherMaterial(std({ map: roofTex, roughness: 0.75 }), { grime: 0, streaks: 0, blotch: 1.6 }), false, true, 'roof');
  add(roofFlatB, std({ color: '#9a9a96' }), false, true, 'roof-flat');
  scene.add(group);

  return { replaced, replacedSrc, colliders };
}
