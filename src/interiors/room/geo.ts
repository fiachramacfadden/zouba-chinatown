// Geometry for room objects, and the collector that turns a room into a handful of draw calls.
// Every helper returns a non-indexed BufferGeometry with position, normal and uv; the uv helpers
// then point it at a region of an atlas (bake.ts) or lay it out in metres for a repeating surface.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as G from '../../game/hawker/propGeo';
import { aoAt, type AOField } from '../kit';
import type { Reg } from './bake';

export type Geo = THREE.BufferGeometry;
export type P2 = [number, number];

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
/** Place: translate, then yaw (ry), pitch (rx), roll (rz), then scale. */
export function M(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'));
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
const ni = (g: Geo) => (g.index ? g.toNonIndexed() : g);

/** Box centred on the origin. */
export const box = (w: number, h: number, d: number): Geo => ni(new THREE.BoxGeometry(w, h, d));
/** Box standing on y = 0. */
export const boxUp = (w: number, h: number, d: number): Geo => box(w, h, d).translate(0, h / 2, 0);
/** Box with its four long edges (those along x) rounded to radius r; centred. */
export function rbox(w: number, h: number, d: number, r: number, seg = 3): Geo {
  const g = G.sweepX(G.roundRectProfile(-d / 2, -h / 2, d / 2, h / 2, Math.min(r, h / 2 - 1e-4, d / 2 - 1e-4), seg), w);
  return g.translate(-w / 2, 0, 0);
}
/** The same, long edges along y (a post, a cabinet), standing on y = 0. */
export const rboxUp = (w: number, h: number, d: number, r: number, seg = 3): Geo => rbox(h, w, d, r, seg).rotateZ(Math.PI / 2).translate(0, h / 2, 0);
/** Lathe of a (radius, height) outline, smooth except at the listed points. */
export const lathe = (pts: P2[], segs = 24, creases: number[] = []): Geo => ni(G.lathe(pts, segs, creases));
/** A closed (z, y) outline swept along +x from 0 to len (mouldings, rails, edge strips). */
export const prism = (profile: P2[], len: number, creases: number[] = []): Geo => G.sweepX(profile, len, creases);
/** Cylinder standing on y = 0. */
export const cyl = (r: number, h: number, seg = 16, rTop = r, open = false): Geo => ni(new THREE.CylinderGeometry(rTop, r, h, seg, 1, open)).translate(0, h / 2, 0);
/** Tube through points. */
export function tube(pts: [number, number, number][], r: number, segs = 16, radial = 6, tension = 0.3): Geo {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', tension);
  return ni(new THREE.TubeGeometry(c, segs, r, radial, false));
}
/** Straight round bar from a to b. */
export function bar(a: [number, number, number], b: [number, number, number], r: number, radial = 6): Geo {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const g = ni(new THREE.CylinderGeometry(r, r, len, radial, 1, false));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}
/** Plane facing +z, centred; segments for vertex shading. */
export const quad = (w: number, h: number, sx = 1, sy = 1): Geo => ni(new THREE.PlaneGeometry(w, h, sx, sy));
/** Plane facing +y, centred (x across, z down the uv). */
export const flat = (w: number, d: number, sx = 1, sz = 1): Geo => quad(w, d, sx, sz).rotateX(-Math.PI / 2);
export const sphere = (r: number, seg = 12, sy = 1): Geo => ni(new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1))).scale(1, sy, 1);
export const torus = (R: number, r: number, radial = 6, tubular = 20, arc = Math.PI * 2): Geo => ni(new THREE.TorusGeometry(R, r, radial, tubular, arc));

export function merge(parts: Geo[]): Geo {
  const all = (k: string) => parts.every((p) => p.getAttribute(k));
  const keep = ['position', 'normal', 'uv', ...(all('color') ? ['color'] : []), ...(all('uv1') ? ['uv1'] : [])];
  const clean = parts.map((p) => {
    const g = ni(p);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    return g;
  });
  return mergeGeometries(clean, false)!;
}
export const tris = (g: Geo) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

// ------------------------------------------------------------------ uv
const uvOf = (g: Geo) => {
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  return g.getAttribute('uv') as THREE.BufferAttribute;
};
/** The part's own uv (0..1) into an atlas region. */
export function uvReg(g: Geo, r: Reg, size: number, pad = 1.5): Geo {
  const uv = uvOf(g);
  for (let i = 0; i < uv.count; i++) {
    const u = Math.min(1, Math.max(0, uv.getX(i))), v = Math.min(1, Math.max(0, uv.getY(i)));
    uv.setXY(i, (r.x + pad + u * (r.w - pad * 2)) / size, 1 - (r.y + pad + (1 - v) * (r.h - pad * 2)) / size);
  }
  return g;
}
/** One uv for the whole part: the middle of a plain swatch. */
export function uvFlat(g: Geo, r: Reg, size: number): Geo {
  const uv = uvOf(g);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (r.x + r.w / 2) / size, 1 - (r.y + r.h / 2) / size);
  return g;
}
/**
 * Box-project the part onto a swatch at `ppm` texels per metre (grain runs along the swatch's x): each face
 * takes the two axes it lies in, wrapped by mirroring inside the region so grain never runs out.
 * `axis` picks which model axis the grain follows ('x', 'y' or 'z').
 */
export function uvSwatch(g: Geo, r: Reg, size: number, ppm: number, axis: 'x' | 'y' | 'z' = 'x', pad = 2): Geo {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const uv = uvOf(g);
  const fold = (t: number, n: number) => {
    t = ((t % (2 * n)) + 2 * n) % (2 * n);
    return t > n ? 2 * n - t : t;
  };
  const W = r.w - pad * 2, H = r.h - pad * 2;
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)], n = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
    const k = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    const o = [0, 1, 2].filter((a) => a !== k);
    // along the grain: the grain axis; across: whichever other axis the face does not face
    const across = n[o[0]] > n[o[1]] ? o[1] : o[0];
    const a = n[k] > 0.9 ? p[o[0]] : p[k], c = n[k] > 0.9 ? p[o[1]] : p[across];
    uv.setXY(i, (r.x + pad + fold(a * ppm + W / 2, W)) / size, 1 - (r.y + pad + fold(c * ppm + H / 2, H)) / size);
  }
  return g;
}
/** Planar from above into a region: x across, z down. */
export function uvTop(g: Geo, r: Reg, size: number, x0: number, x1: number, z0: number, z1: number, pad = 1.5): Geo {
  const pos = g.getAttribute('position');
  const uv = uvOf(g);
  for (let i = 0; i < pos.count; i++) {
    const fx = Math.min(1, Math.max(0, (pos.getX(i) - x0) / (x1 - x0))), fz = Math.min(1, Math.max(0, (pos.getZ(i) - z0) / (z1 - z0)));
    uv.setXY(i, (r.x + pad + fx * (r.w - pad * 2)) / size, 1 - (r.y + pad + fz * (r.h - pad * 2)) / size);
  }
  return g;
}
/** Planar from the front (+z) into a region: x across, y up. */
export function uvFront(g: Geo, r: Reg, size: number, x0: number, x1: number, y0: number, y1: number, pad = 1.5): Geo {
  const pos = g.getAttribute('position');
  const uv = uvOf(g);
  for (let i = 0; i < pos.count; i++) {
    const fx = Math.min(1, Math.max(0, (pos.getX(i) - x0) / (x1 - x0))), fy = Math.min(1, Math.max(0, (pos.getY(i) - y0) / (y1 - y0)));
    uv.setXY(i, (r.x + pad + fx * (r.w - pad * 2)) / size, 1 - (r.y + pad + (1 - fy) * (r.h - pad * 2)) / size);
  }
  return g;
}
/** Box mapping in metres for a repeating surface (call after the part is in room space). */
export function uvMetres(g: Geo, metres: number, turn = false): Geo {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const uv = uvOf(g);
  const s = 1 / metres;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    if (ay >= ax && ay >= az) turn ? uv.setXY(i, z * s, x * s) : uv.setXY(i, x * s, z * s);
    else if (ax >= az) uv.setXY(i, z * s, y * s);
    else uv.setXY(i, x * s, y * s);
  }
  return g;
}
const _c = new THREE.Color();
/** Vertex colour (multiplies the surface). Optional `shade(x, y, z, nx, ny, nz)` darkens per vertex (baked occlusion). */
export function tint(g: Geo, colour: THREE.ColorRepresentation, shade?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number): Geo {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const n = pos.count;
  const col = new Float32Array(n * 3);
  _c.set(colour);
  for (let i = 0; i < n; i++) {
    const k = shade ? shade(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i)) : 1;
    col[i * 3] = _c.r * k;
    col[i * 3 + 1] = _c.g * k;
    col[i * 3 + 2] = _c.b * k;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// ------------------------------------------------------------------ collector
interface Inst {
  geo: Geo;
  mat: string;
  m: THREE.Matrix4[];
  c: (THREE.Color | null)[];
}
export interface RoomCounts {
  draws: number;
  tris: number;
  instanced: number;
}

/**
 * Collects a room: add() merges a part into the one mesh of its material; inst() draws a shared
 * geometry many times (stools, tables, cups). flush() makes the meshes.
 */
export class RoomKit {
  private parts = new Map<string, Geo[]>();
  private insts = new Map<string, Inst>();
  readonly mats = new Map<string, THREE.Material>();
  /** uv1 is kept on these materials (they read the wear map) */
  readonly wearMats = new Set<string>();
  private afters: ((root: THREE.Object3D) => void)[] = [];
  constructor(readonly lod: number, readonly ao: AOField | null) {}

  /** Run `f` when the room's meshes are made: for parts that are objects of their own (the close-up table settings). */
  after(f: (root: THREE.Object3D) => void) {
    this.afters.push(f);
  }

  mat(key: string, m: THREE.Material, wear = false) {
    this.mats.set(key, m);
    if (wear) this.wearMats.add(key);
    return this;
  }
  /** A static part. The geometry is consumed. `colour` tints it if it has no colours of its own; `ao` adds the room's corner shading. */
  add(mat: string, g: Geo, m?: THREE.Matrix4 | null, colour?: THREE.ColorRepresentation, ao = false) {
    if (m) g.applyMatrix4(m);
    if (!g.getAttribute('color') || colour !== undefined) {
      if (!g.getAttribute('color')) tint(g, colour ?? '#ffffff');
      else if (colour !== undefined) {
        _c.set(colour);
        const c = g.getAttribute('color') as THREE.BufferAttribute;
        for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * _c.r, c.getY(i) * _c.g, c.getZ(i) * _c.b);
      }
    }
    if (ao && this.ao) {
      const pos = g.getAttribute('position'), c = g.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const a = aoAt(this.ao, pos.getX(i), pos.getY(i), pos.getZ(i));
        c.setXYZ(i, c.getX(i) * a, c.getY(i) * a, c.getZ(i) * a);
      }
    }
    uvOf(g);
    if (this.wearMats.has(mat) && !g.getAttribute('uv1')) g.setAttribute('uv1', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    let p = this.parts.get(mat);
    if (!p) this.parts.set(mat, (p = []));
    p.push(g);
  }
  /** One instance of a shared geometry (made once per id by `make`). */
  inst(id: string, mat: string, make: () => Geo, m: THREE.Matrix4, colour?: THREE.ColorRepresentation) {
    const key = id + '|' + mat;
    let e = this.insts.get(key);
    if (!e) {
      const g = make();
      uvOf(g);
      if (!g.getAttribute('color')) tint(g, '#ffffff');
      this.insts.set(key, (e = { geo: g, mat, m: [], c: [] }));
    }
    e.m.push(m);
    e.c.push(colour !== undefined ? new THREE.Color(colour) : null);
  }
  flush(root: THREE.Object3D): RoomCounts {
    const out: RoomCounts = { draws: 0, tris: 0, instanced: 0 };
    const matOf = (k: string) => {
      const m = this.mats.get(k);
      if (!m) throw new Error('room material not registered: ' + k);
      return m;
    };
    for (const [k, geos] of this.parts) {
      const keep = ['position', 'normal', 'uv', 'color', ...(this.wearMats.has(k) ? ['uv1'] : [])];
      for (const g of geos) for (const a of Object.keys(g.attributes)) if (!keep.includes(a)) g.deleteAttribute(a);
      const merged = mergeGeometries(geos.map(ni), false);
      geos.forEach((g) => g.dispose());
      if (!merged) throw new Error('room part merge failed: ' + k);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, matOf(k));
      mesh.name = 'room:' + k;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
      out.draws++;
      out.tris += tris(merged);
    }
    for (const [k, e] of this.insts) {
      const mesh = new THREE.InstancedMesh(e.geo, matOf(e.mat), e.m.length);
      mesh.name = 'room:' + k;
      e.m.forEach((m, i) => mesh.setMatrixAt(i, m));
      if (e.c.some(Boolean)) e.c.forEach((c, i) => mesh.setColorAt(i, c ?? _c.set('#ffffff')));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      root.add(mesh);
      out.draws++;
      out.instanced++;
      out.tris += tris(e.geo) * e.m.length;
    }
    this.parts.clear();
    this.insts.clear();
    for (const f of this.afters) f(root);
    this.afters = [];
    return out;
  }
}

/** Vertex colour with alpha (decals: three reads a 4-component colour as colour and opacity). */
export function tintA(g: Geo, colour: THREE.ColorRepresentation, alpha: number): Geo {
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 4);
  _c.set(colour);
  for (let i = 0; i < n; i++) {
    col[i * 4] = _c.r;
    col[i * 4 + 1] = _c.g;
    col[i * 4 + 2] = _c.b;
    col[i * 4 + 3] = alpha;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

/** A flat slab w x d, t thick, lying on y = 0 (top at y = t), with rounded corners (r) and eased edges (bevel). */
export function slab(w: number, d: number, t: number, r: number, bevel = 0.003, seg = 4): Geo {
  const s = new THREE.Shape();
  const hw = w / 2 - bevel, hd = d / 2 - bevel, rr = Math.max(0.0005, r - bevel);
  s.moveTo(-hw + rr, -hd);
  s.lineTo(hw - rr, -hd);
  s.absarc(hw - rr, -hd + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(hw, hd - rr);
  s.absarc(hw - rr, hd - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(-hw + rr, hd);
  s.absarc(-hw + rr, hd - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(-hw, -hd + rr);
  s.absarc(-hw + rr, -hd + rr, rr, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: seg });
  g.rotateX(-Math.PI / 2).translate(0, bevel, 0);
  const out = ni(g);
  out.computeVertexNormals();
  return out;
}
/** uv by face: faces looking up take `top(x, z)`, down `bottom`, the rest `side` (each sets the uv of one vertex). */
export function uvBySide(g: Geo, top: (g: Geo) => Geo, side: (g: Geo) => Geo, bottom: (g: Geo) => Geo = side): Geo {
  const nor = g.getAttribute('normal');
  const n = nor.count;
  const a = top(g.clone()).getAttribute('uv'), b = side(g.clone()).getAttribute('uv'), c = bottom(g.clone()).getAttribute('uv');
  const uv = uvOf(g);
  for (let i = 0; i < n; i += 3) {
    // decide per triangle so a face never straddles two regions
    const ny = (nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) / 3;
    const src = ny > 0.75 ? a : ny < -0.75 ? c : b;
    for (let k = i; k < i + 3; k++) uv.setXY(k, src.getX(k), src.getY(k));
  }
  return g;
}
