import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heroMaterial, type HeroMatOpts } from './heroMaterials';

/**
 * Collects a hero building's geometry by material and level of detail, then merges it: one draw
 * call per material per level, and one InstancedMesh per repeated part (tiles, bracket sets,
 * rafters, balusters). Geometry is in the building's own frame (metres, +z = the front, y up).
 *
 * Every geometry gets position, normal, uv and a colour attribute (the tint times a baked
 * occlusion), so merged and instanced meshes share the same few materials (heroMaterials.ts).
 */

export type MatKey = string; // a key into MATS
export const MATS: Record<string, HeroMatOpts> = {
  lacquer: { set: 'paint', rough: 1.0, dust: 0.3, fade: 0.28, chalk: 0.45, bird: 0.0, algae: 0.3, streaks: 0.25, drip: 0.35 }, // algae here = the grime splashed up the foot of the columns
  lacquerShade: { set: 'paint', rough: 1.0, dust: 1.0, fade: 0.0, washUnder: 2.0 }, // under eaves: no sun, dust on top faces; glows by night
  bars: { set: 'paint', rough: 1.1, dust: 0.25, fade: 0.15, washWall: 0.12, washUnder: 0.3 }, // window bars: dark against the lit window by night
  matte: { set: 'paint', rough: 2.2, dust: 0.2, algae: 0.25, bird: 0.35, fade: 0.1, streaks: 0.5, drip: 0.6, washWall: 0.6, washUnder: 0.8 }, // rendered walls, plaster: peach under the night wash
  fascia: { set: 'paint', rough: 2.2, dust: 0.25, bird: 0.3, fade: 0.1, streaks: 0.6, drip: 0.7, washWall: 0.05, washUnder: 0.3 }, // the white balcony fascias: the ledge lamps sit on top and aim up, so by night they stay dim (photographs)
  roofDeck: { set: 'paint', rough: 3.0, dust: 0.08, bird: 0.04, moss: 0.35, side: THREE.DoubleSide, washWall: 0.1, washUnder: 0.6 }, // near-level roof surface (and the dark bed under the tile pieces)
  glaze: { set: 'glaze', rough: 5.0, dust: 0.12, bird: 0.15, washWall: 0.1, washUnder: 0.4 }, // smoked (ibushi) tiles: satin, not glassy
  glazePan: { set: 'glaze', rough: 5.0, dust: 0.2, bird: 0.1, moss: 0.45, washWall: 0.1, washUnder: 0.4 }, // pan tiles: the channels hold dirt and a little moss
  gold: { set: 'gold', rough: 1.0, dust: 0.15 },
  cloth: { set: 'paint', rough: 3.0, side: THREE.DoubleSide, fade: 0.15, washWall: 0.5, washUnder: 0.5 }, // the porch curtain (dyed cotton)
  giltBronze: { set: 'paint', rough: 0.75, metal: 1, dust: 0.2, bird: 0.1, streaks: 0.3 }, // fire-gilt castings (chiwei, spire, finials, tile end discs): no leaf squares
  bronze: { set: 'gold', rough: 2.6, dust: 0.45, bird: 0.2 }, // cast bronze, darkened and dulled by incense smoke and handling
  stone: { set: 'stone', rough: 1.0, dust: 0.1, algae: 0.55, bird: 0.8, streaks: 0.5 },
  stonePave: { set: 'stone', rough: 1.0, dust: 0.15, algae: 0.15, bird: 0.06 }, // forecourt slabs: walked clean
  stoneClean: { set: 'stone', rough: 1.0, dust: 0.05, algae: 0.0, bird: 0.0 },
  lantern: { set: 'paint', rough: 1.6, glow: ['#ff6a2a', 2.6], dayGlow: 0.0, side: THREE.DoubleSide },
  lanternGold: { set: 'gold', rough: 1.0, glow: ['#ffb040', 0.6] },
  // the hall seen through the open doors: dark, a little warm lamplight far inside (2025-03-02 by day, 2024-05-14 at dusk)
  interior: { set: 'paint', rough: 1.4, glow: ['#ffb060', 0.07], dayGlow: 0.0, washWall: 0, washUnder: 0 },
  // lit windows by night: warm yellow (2024-05-14 19:29 photograph), the bars dark across them
  windowGlow: { set: 'paint', rough: 1.2, glow: ['#ffcf78', 1.5], dayGlow: 0.0, washWall: 0.0, washUnder: 0.0 },
};

export interface Part {
  geo: THREE.BufferGeometry;
}

/** Ensure indexed geometry with position, normal, uv, color. */
export function normalise(g: THREE.BufferGeometry, tint?: THREE.Color, ao?: number | ((p: THREE.Vector3, n: THREE.Vector3) => number)): THREE.BufferGeometry {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.index) {
    const n = g.attributes.position.count;
    const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute;
  const n = P.count;
  let col = g.attributes.color as THREE.BufferAttribute | undefined;
  if (!col || col.itemSize !== 3) {
    col = new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3);
    g.setAttribute('color', col);
  }
  if (tint || ao !== undefined) {
    const p = new THREE.Vector3(), nn = new THREE.Vector3();
    const c = tint ?? new THREE.Color(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const a = typeof ao === 'function' ? (p.fromBufferAttribute(P, i), nn.fromBufferAttribute(N, i), ao(p, nn)) : ao ?? 1;
      col.setXYZ(i, col.getX(i) * c.r * a, col.getY(i) * c.g * a, col.getZ(i) * c.b * a);
    }
  }
  return g;
}

/** Box-projected metric uv (u, v in metres), by each vertex's normal. */
export function metricUV(g: THREE.BufferGeometry, scale = 1, off = 0) {
  const P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
    let u: number, v: number;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u * scale + off;
    uv[i * 2 + 1] = v * scale + off * 0.7;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

interface Inst { key: string; geo: THREE.BufferGeometry; mat: MatKey; m: THREE.Matrix4[]; c: THREE.Color[]; shadow: boolean }

export class Batch {
  private lists = new Map<string, THREE.BufferGeometry[]>();
  private insts = new Map<string, Inst>();
  tris = 0;
  instTris = 0;
  private seed = 1;

  /** add geometry (building frame) with a tint (sRGB hex or Color) and occlusion */
  /** `mat` may carry a cull key after '|' (e.g. 'roofDeck|strips:front'): those pieces merge into their own
   *  meshes, hidden like instanced parts while the camera is behind every plane recorded for that key */
  add(mat: MatKey, g: THREE.BufferGeometry, tint: string | THREE.Color = '#ffffff', ao?: number | ((p: THREE.Vector3, n: THREE.Vector3) => number), uv: 'metric' | 'keep' = 'metric') {
    if (uv === 'metric') metricUV(g);
    let c = typeof tint === 'string' ? new THREE.Color(tint) : tint;
    // varied reds: each lacquered piece was painted (and touched up) on its own, so its red drifts a little
    // in value and between crimson and brick (about +-5 %, photographs 2017-05-03 and 2025-03-02)
    if (mat === 'lacquer' || mat === 'lacquerShade') c = varyRed(c, this.seed++);
    normalise(g, c, ao);
    let l = this.lists.get(mat);
    if (!l) this.lists.set(mat, (l = []));
    l.push(g);
    this.tris += g.index!.count / 3;
  }

  /** register a repeated part; returns a function placing one copy */
  proto(key: string, mat: MatKey, geo: THREE.BufferGeometry, shadow = true, ao?: (p: THREE.Vector3, n: THREE.Vector3) => number) {
    let r = this.insts.get(key);
    if (!r) {
      normalise(geo, undefined, ao);
      r = { key, geo, mat, m: [], c: [], shadow };
      this.insts.set(key, r);
    }
    const rec = r;
    return (m: THREE.Matrix4, tint: THREE.Color = WHITE) => {
      rec.m.push(m.clone());
      rec.c.push(tint);
      this.instTris += rec.geo.index!.count / 3;
    };
  }

  private planes = new Map<string, number[]>();
  /** a plane (point, normal; building frame) from which the part `key` can be seen: the level hides the
   *  part's instanced mesh while the camera is behind every plane recorded for it */
  cullPlane(key: string, p: THREE.Vector3, n: THREE.Vector3) {
    let l = this.planes.get(key);
    if (!l) this.planes.set(key, (l = []));
    l.push(p.x, p.y, p.z, n.x, n.y, n.z);
  }

  count(key: string) { return this.insts.get(key)?.m.length ?? 0; }

  /** move everything of another batch into this one through a matrix (e.g. a roof built turned 90 degrees) */
  absorb(o: Batch, m: THREE.Matrix4) {
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (const [mat, list] of o.lists) {
      let l = this.lists.get(mat);
      if (!l) this.lists.set(mat, (l = []));
      for (const g of list) {
        g.applyMatrix4(m);
        void nm;
        l.push(g);
      }
    }
    const nm3 = new THREE.Matrix3().getNormalMatrix(m), pv = new THREE.Vector3(), nv = new THREE.Vector3();
    for (const [k, l] of o.planes) for (let i = 0; i < l.length; i += 6) {
      pv.set(l[i], l[i + 1], l[i + 2]).applyMatrix4(m);
      nv.set(l[i + 3], l[i + 4], l[i + 5]).applyMatrix3(nm3).normalize();
      this.cullPlane(k, pv, nv);
    }
    for (const [k, r] of o.insts) {
      let mine = this.insts.get(k);
      if (!mine) { mine = { ...r, m: [], c: [] }; this.insts.set(k, mine); }
      for (let i = 0; i < r.m.length; i++) { mine.m.push(r.m[i].clone().premultiply(m)); mine.c.push(r.c[i]); }
    }
    this.tris += o.tris;
    this.instTris += o.instTris;
  }

  build(level: 0 | 1 | 2, opts: { shadows?: boolean; slot?: number } = {}): THREE.Group {
    const it = this.buildSteps(level, opts);
    for (;;) { const r = it.next(); if (r.done) return r.value; }
  }

  /**
   * The same as build(), one mesh per step: merging a material's pieces is the slow part of building
   * the hero level, so the game spreads it over frames (buddhaToothHero.ts, heroLod.ts).
   * shadows: false = nothing casts (the building's shadow proxy casts for this level).
   */
  *buildSteps(level: 0 | 1 | 2, opts: { shadows?: boolean; slot?: number } = {}): Generator<void, THREE.Group> {
    const g = new THREE.Group();
    const slot = opts.slot ?? level;
    for (const [key, list] of this.lists) {
      if (!list.length) continue;
      const [mat, cullKey] = key.split('|');
      // merged in runs of up to 65,535 vertices: each run is one short step (a few ms), takes 16-bit
      // indices (half the index memory) and culls on its own
      let i = 0;
      while (i < list.length) {
        const run: THREE.BufferGeometry[] = [];
        let nv = 0;
        while (i < list.length && (run.length === 0 || nv + list[i].attributes.position.count <= 65535)) { nv += list[i].attributes.position.count; run.push(list[i++]); }
        const geo = mergeGeometries(run, false);
        for (const p of run) p.dispose();
        if (!geo) continue;
        if (nv <= 65535 && geo.index && !(geo.index.array instanceof Uint16Array)) geo.setIndex(new THREE.BufferAttribute(new Uint16Array(geo.index.array), 1));
        const mesh = new THREE.Mesh(geo, heroMaterial({ ...MATS[mat], level, slot }));
        mesh.name = `hero:${mat}`;
        const pl = cullKey ? this.planes.get(cullKey) : undefined;
        if (pl) mesh.userData.cullPlanes = new Float32Array(pl);
        mesh.castShadow = opts.shadows !== false && !MATS[mat].glow;
        mesh.receiveShadow = true;
        g.add(mesh);
        yield;
      }
      list.length = 0;
    }
    for (const r of this.insts.values()) {
      if (!r.m.length) continue;
      const im = new THREE.InstancedMesh(r.geo, heroMaterial({ ...MATS[r.mat], level, slot }), r.m.length);
      r.m.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, r.c[i]); });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.name = `hero:${r.key}`;
      const pl = this.planes.get(r.key);
      if (pl) im.userData.cullPlanes = new Float32Array(pl);
      im.castShadow = opts.shadows !== false && r.shadow;
      im.receiveShadow = true;
      g.add(im);
      yield;
    }
    return g;
  }

  /** geometry and instance numbers for the sheets */
  stats() {
    const inst: Record<string, { n: number; tris: number }> = {};
    for (const r of this.insts.values()) inst[r.key] = { n: r.m.length, tris: (r.geo.index!.count / 3) * r.m.length };
    let bytes = 0;
    for (const list of this.lists.values()) for (const g of list) bytes += g.attributes.position.count * (3 + 3 + 2 + 3) * 4 + g.index!.count * 4;
    for (const r of this.insts.values()) bytes += r.geo.attributes.position.count * 44 + r.geo.index!.count * 2 + r.m.length * (64 + 12);
    return { mergedTris: Math.round(this.tris), instancedTris: Math.round(this.instTris), instances: inst, geometryMB: +(bytes / 1048576).toFixed(1) };
  }
}
const WHITE = new THREE.Color(1, 1, 1);
/** a lacquered piece's own red: value +-5 %, a slight drift towards brick or crimson; greys and creams untouched */
export function varyRed(c: THREE.Color, seed: number): THREE.Color {
  if (c.r < c.g * 1.6) return c;
  const h = (n: number) => { const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  const v = 0.95 + 0.1 * h(1), t = (h(2) - 0.5) * 0.12;
  return new THREE.Color(c.r * v, c.g * v * (1 + t), c.b * v * (1 - t));
}

// ------------------------------------------------------------------ primitives

export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

/** Turned part from a profile [[r, y], ...] (bottom to top), cylindrical metric uv. */
export function lathe(profile: [number, number][], seg = 16, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const pts = profile.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h));
  const g = new THREE.LatheGeometry(pts, seg);
  // metric uv: u = arc length at the mean radius, v = distance along the profile
  const P = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const rMean = profile.reduce((s, p) => s + p[0], 0) / profile.length;
  const along: number[] = [0];
  for (let i = 1; i < profile.length; i++) along.push(along[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  for (let i = 0; i < P.count; i++) {
    const j = i % profile.length;
    uv.setXY(i, uv.getX(i) * 2 * Math.PI * rMean, along[j]);
  }
  g.translate(x, y, z);
  return g;
}

/**
 * Sweep a closed or open 2D profile (x across, y up, in the path's frame) along a 3D path.
 * `up` gives the frame's up vector at each point (default world up). uv: u = profile length, v = path length.
 */
export function sweep(profile: [number, number][], path: THREE.Vector3[], o: { closed?: boolean; up?: (i: number) => THREE.Vector3; caps?: boolean } = {}): THREE.BufferGeometry {
  const np = profile.length, nq = path.length;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const plen: number[] = [0];
  for (let i = 1; i < np; i++) plen.push(plen[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  let s = 0;
  const T = new THREE.Vector3(), U = new THREE.Vector3(), X = new THREE.Vector3();
  for (let q = 0; q < nq; q++) {
    if (q > 0) s += path[q].distanceTo(path[q - 1]);
    T.subVectors(path[Math.min(nq - 1, q + 1)], path[Math.max(0, q - 1)]).normalize();
    U.copy(o.up ? o.up(q) : new THREE.Vector3(0, 1, 0));
    X.crossVectors(T, U).normalize();
    U.crossVectors(X, T).normalize();
    for (let i = 0; i < np; i++) {
      const [px, py] = profile[i];
      pos.push(path[q].x + X.x * px + U.x * py, path[q].y + X.y * px + U.y * py, path[q].z + X.z * px + U.z * py);
      uv.push(plen[i], s);
    }
  }
  const segs = o.closed ? np : np - 1;
  for (let q = 0; q < nq - 1; q++)
    for (let i = 0; i < segs; i++) {
      const a = q * np + i, b = q * np + ((i + 1) % np), c = (q + 1) * np + i, d = (q + 1) * np + ((i + 1) % np);
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Extrude a 2D shape (x, y) by depth along +z, centred on z = 0, with an optional bevel. */
export function slab(shape: THREE.Shape, depth: number, bevel = 0, curveSegments = 12): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return g;
}

export const M4 = () => new THREE.Matrix4();
/** matrix from position, yaw (about y), pitch (about local x), roll, uniform scale */
export function place(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0, s = 1): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
}
/** matrix from an origin and basis vectors (x across, y normal, z along) */
export function basis(o: THREE.Vector3, X: THREE.Vector3, Y: THREE.Vector3, Z: THREE.Vector3, s = 1): THREE.Matrix4 {
  return new THREE.Matrix4().makeBasis(X.clone().multiplyScalar(s), Y.clone().multiplyScalar(s), Z.clone().multiplyScalar(s)).setPosition(o);
}
