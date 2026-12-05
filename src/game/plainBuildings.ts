import * as THREE from 'three';
import { FACADE_COLOURS, weatherMaterial } from './shopfrontArt';
import { makeRoofTiles } from './shophouses';

// Clean procedural stand-ins for the low-rise blocks that are not shophouse rows (markets, clan
// halls, institutional blocks, podiums). Up close the Google photogrammetry of these is a smeared,
// melted shell, so they are masked out of the tiles and rebuilt here: plaster walls with window
// bands, a shuttered ground storey, and either an orange clay hip roof (compact rectangular
// footprints) or a flat roof behind a parapet.

type Ring = [number, number][];

const GROUND_H = 4.2;
const FLOOR_H = 3.6;
const BAY = 3.2;
const PARAPET = 0.9;
const CELL = 160;

function ringArea(r: Ring) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

function cleanRing(src: Ring): Ring {
  let ring: Ring = src.slice();
  const f = ring[0], l = ring[ring.length - 1];
  if (ring.length > 1 && f[0] === l[0] && f[1] === l[1]) ring = ring.slice(0, -1);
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

/** Minimum-area oriented rectangle: centre, unit long axis, half extents (long, short). */
function obb(r: Ring) {
  let best = { area: Infinity, cx: 0, cz: 0, ux: 1, uz: 0, hl: 0, hw: 0 };
  for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const [x, z] of r) {
      const u = x * ux + z * uz, v = -x * uz + z * ux;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const area = (maxU - minU) * (maxV - minV);
    if (area < best.area) {
      const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
      let hl = (maxU - minU) / 2, hw = (maxV - minV) / 2;
      let lx = ux, lz = uz;
      if (hw > hl) { [hl, hw] = [hw, hl]; lx = -uz; lz = ux; }
      best = { area, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux: lx, uz: lz, hl, hw };
    }
  }
  return best;
}

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** One bay x one storey of plaster with a timber-framed window (upper) or a shutter bay (ground). */
function facadeTexture(ground: boolean): THREE.Texture {
  const W = 128, H = 144;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, W, H);
  if (ground) {
    // roller shutter / recessed opening with a lintel band
    g.fillStyle = '#d9d4c8';
    g.fillRect(0, 0, W, 18);
    g.fillStyle = '#6f7378';
    g.fillRect(14, 30, W - 28, H - 30);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    for (let y = 32; y < H; y += 5) g.fillRect(14, y, W - 28, 1);
    g.fillStyle = '#4a4d52';
    g.fillRect(14, 30, W - 28, 4);
  } else {
    // canvas y runs top-down; v = 0 is the floor line
    g.fillStyle = '#e6e1d6';
    g.fillRect(0, 0, W, 8);
    g.fillStyle = '#ece7dc';
    g.fillRect(22, 94, W - 44, 8); // sill
    g.fillStyle = '#5b4a3a';
    g.fillRect(26, 30, W - 52, 64); // frame
    g.fillStyle = '#2d3a44';
    g.fillRect(30, 34, (W - 60) / 2 - 2, 56);
    g.fillRect(W / 2 + 1, 34, (W - 60) / 2 - 2, 56);
    g.fillStyle = 'rgba(190,215,230,0.25)';
    g.fillRect(30, 34, (W - 60) / 2 - 2, 20);
    g.fillRect(W / 2 + 1, 34, (W - 60) / 2 - 2, 20);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

class Bucket {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  cx: number[] = []; // per-triangle chunk key source
  tri(a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[], col: THREE.Color) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    this.pos.push(...a, ...b, ...c);
    this.nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.uv.push(...ua, ...ub, ...uc);
    for (let k = 0; k < 3; k++) this.col.push(col.r, col.g, col.b);
  }
  quad(a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[], col: THREE.Color) {
    this.tri(a, b, c, ua, ub, uc, col);
    this.tri(a, c, d, ua, uc, ud, col);
  }
  chunks(): { geo: THREE.BufferGeometry }[] {
    const by = new Map<string, number[]>();
    for (let t = 0; t < this.pos.length / 9; t++) {
      const x = (this.pos[t * 9] + this.pos[t * 9 + 3] + this.pos[t * 9 + 6]) / 3;
      const z = (this.pos[t * 9 + 2] + this.pos[t * 9 + 5] + this.pos[t * 9 + 8]) / 3;
      const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      if (!by.has(k)) by.set(k, []);
      by.get(k)!.push(t);
    }
    const out: { geo: THREE.BufferGeometry }[] = [];
    for (const tris of by.values()) {
      const n = tris.length * 3;
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3);
      tris.forEach((t, i) => {
        P.set(this.pos.slice(t * 9, t * 9 + 9), i * 9);
        N.set(this.nor.slice(t * 9, t * 9 + 9), i * 9);
        C.set(this.col.slice(t * 9, t * 9 + 9), i * 9);
        U.set(this.uv.slice(t * 6, t * 6 + 6), i * 6);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      out.push({ geo });
    }
    return out;
  }
}

export interface PlainBuildingInput {
  p: Ring;
  h: number;
  s?: string;
  n?: string;
  /** ground storey + one floor under a kept tower: flat roof, parapet */
  podium?: boolean;
  /** facade colour override */
  tint?: string;
}

/** Builds the procedural blocks; returns the cleaned rings (for the tile clip mask). */
export function buildPlainBuildings(scene: THREE.Scene, list: PlainBuildingInput[]): Ring[] {
  const ground = new Bucket(), upper = new Bucket(), plaster = new Bucket(), roofTile = new Bucket(), roofFlat = new Bucket();
  const rings: Ring[] = [];
  const white = new THREE.Color(1, 1, 1);

  for (const b of list) {
    let ring = cleanRing(b.p);
    if (ring.length < 3) continue;
    const area = ringArea(ring);
    if (Math.abs(area) < 12) continue;
    if (area < 0) ring = ring.slice().reverse(); // counter-clockwise in (x, z): outward normal = (dz, -dx)
    rings.push(ring);
    let cx = 0, cz = 0;
    for (const [x, z] of ring) { cx += x; cz += z; }
    cx /= ring.length; cz /= ring.length;
    const seed = cx * 0.37 + cz * 1.91;
    const h = b.h || 12;
    const floors = b.podium ? 1 : Math.max(1, Math.min(6, Math.round((h - GROUND_H) / FLOOR_H)));
    const top = GROUND_H + floors * FLOOR_H;
    const tint = new THREE.Color(b.tint ?? FACADE_COLOURS[Math.floor(hash(seed) * FACADE_COLOURS.length)]);
    if (!b.tint) tint.lerp(new THREE.Color('#efe9dc'), 0.35);
    const base = tint.clone().multiplyScalar(0.82);

    const box = obb(ring);
    const rect = Math.abs(ringArea(ring)) / (4 * box.hl * box.hw);
    const hip = !b.podium && rect > 0.82 && box.hw <= 16 && box.hl <= 45 && floors <= 3;
    const wallTop = hip ? top : top + PARAPET;

    // walls
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      // CCW ring in (x, z) with +z north: the triangle winding below faces outward
      const bays = Math.max(1, Math.round(len / BAY));
      const A = (y: number) => [ax, y, az], B = (y: number) => [bx, y, bz];
      const q = (bk: Bucket, y0: number, y1: number, v0: number, v1: number, col: THREE.Color) =>
        bk.quad(A(y0), A(y1), B(y1), B(y0), [0, v0], [0, v1], [bays, v1], [bays, v0], col);
      if (len < 1.6) {
        q(plaster, 0, wallTop, 0, 1, tint);
        continue;
      }
      q(ground, 0, GROUND_H, 0, 1, tint);
      q(upper, GROUND_H, top, 0, floors, tint);
      if (wallTop > top) q(plaster, top, wallTop, 0, 1, base);
    }

    if (hip) {
      // clay-tile hip roof over the footprint's oriented rectangle, 0.5 m eaves
      const ux = box.ux, uz = box.uz, vx = -uz, vz = ux;
      const L = box.hl + 0.5, Wd = box.hw + 0.5;
      const rise = Math.min(Wd * 0.62, 5.5);
      const ridge = L - Wd;
      const P = (u: number, v: number, y: number) => [box.cx + ux * u + vx * v, y, box.cz + uz * u + vz * v];
      const c0 = P(-L, -Wd, top), c1 = P(L, -Wd, top), c2 = P(L, Wd, top), c3 = P(-L, Wd, top);
      const r0 = P(-ridge, 0, top + rise), r1 = P(ridge, 0, top + rise);
      const uvOf = (p: number[]) => [p[0] / 3.4, p[2] / 3.4 + p[1] / 3.4];
      const roofCol = new THREE.Color().setHSL(0.04, 0.35, 0.55 + hash(seed + 3) * 0.12);
      // winding chosen so the normals face up / outward
      const face = (a: number[], b2: number[], c: number[], d?: number[]) => {
        if (d) roofTile.quad(a, b2, c, d, uvOf(a), uvOf(b2), uvOf(c), uvOf(d), roofCol);
        else roofTile.tri(a, b2, c, uvOf(a), uvOf(b2), uvOf(c), roofCol);
      };
      const up = (a: number[], b2: number[], c: number[]) => {
        const e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        return e1[2] * e2[0] - e1[0] * e2[2] > 0;
      };
      const addQuad = (a: number[], b2: number[], c: number[], d: number[]) => (up(a, b2, c) ? face(a, b2, c, d) : face(d, c, b2, a));
      const addTri = (a: number[], b2: number[], c: number[]) => (up(a, b2, c) ? face(a, b2, c) : face(c, b2, a));
      addQuad(c0, c1, r1, r0);
      addQuad(c2, c3, r0, r1);
      addTri(c1, c2, r1);
      addTri(c3, c0, r0);
      // soffit so the eaves are not see-through from below
      const s = new THREE.Color('#d8d2c4');
      roofFlat.quad(c0, c3, c2, c1, [0, 0], [0, 1], [1, 1], [1, 0], s);
    } else {
      const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      const roofCol = new THREE.Color('#a29f98').multiplyScalar(0.9 + hash(seed + 5) * 0.15);
      for (const [i0, i1, i2] of tris) {
        const a = [ring[i0][0], top, ring[i0][1]], b2 = [ring[i1][0], top, ring[i1][1]], c = [ring[i2][0], top, ring[i2][1]];
        const e1 = [b2[0] - a[0], b2[2] - a[2]], e2 = [c[0] - a[0], c[2] - a[2]];
        const upward = e1[1] * e2[0] - e1[0] * e2[1] > 0;
        if (upward) roofFlat.tri(a, b2, c, [0, 0], [1, 0], [0, 1], roofCol);
        else roofFlat.tri(c, b2, a, [0, 0], [1, 0], [0, 1], roofCol);
      }
    }
    void white;
  }

  const group = new THREE.Group();
  group.name = 'plain-buildings';
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
  const add = (bk: Bucket, mat: THREE.Material, name: string) => {
    for (const c of bk.chunks()) {
      const m = new THREE.Mesh(c.geo, mat);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      group.add(m);
    }
  };
  const wallSide = THREE.DoubleSide; // parapets are seen from both sides
  add(ground, weatherMaterial(std({ map: facadeTexture(true), vertexColors: true, side: wallSide }), { ground: 1.2 }), 'plain-ground');
  add(upper, weatherMaterial(std({ map: facadeTexture(false), vertexColors: true, side: wallSide }), { grime: 0.6, streaks: 1.2 }), 'plain-upper');
  add(plaster, weatherMaterial(std({ vertexColors: true, side: wallSide })), 'plain-plaster');
  const roofTex = makeRoofTiles();
  add(roofTile, weatherMaterial(std({ map: roofTex, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), { grime: 0, streaks: 0, blotch: 1.6 }), 'plain-roof');
  add(roofFlat, std({ vertexColors: true, side: THREE.DoubleSide }), 'plain-roof-flat');
  scene.add(group);
  return rings;
}
