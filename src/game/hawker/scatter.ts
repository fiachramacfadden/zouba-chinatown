// Instanced prop scatter: every (geometry, material) pair becomes one InstancedMesh. Sets marked
// `near` only draw the instances within that many metres of the camera (re-picked a few times a
// second), so dense small props (bottles, condiments, cups) cost nothing across the hall.
import * as THREE from 'three';

export interface ScatterOpts {
  /** draw only within this many metres of the camera (0 = always) */
  near?: number;
  /** draw only from this many metres out (the coarse LOD of something with a close-up version) */
  from?: number;
  shadow?: boolean;
  /** atlas cell (needs an atlasInstanced material) */
  cell?: number;
  /** instance colour (multiplies the material colour) */
  color?: THREE.ColorRepresentation;
  renderOrder?: number;
}

interface Set {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  near: number;
  from: number;
  shadow: boolean;
  renderOrder: number;
  zones?: Int16Array;
  m: number[];
  cells: number[] | null;
  cols: number[] | null;
  mesh?: THREE.InstancedMesh;
  centres?: Float32Array;
  cellAttr?: THREE.InstancedBufferAttribute;
  allCells?: Float32Array;
  allMats?: Float32Array;
  allCols?: Float32Array;
}

const _c = new THREE.Color();
const _v = new THREE.Vector3();

export class Scatter {
  private sets = new Map<string, Set>();
  private list: Set[] = [];
  private tick = 0;
  private lastCam = new THREE.Vector3(1e9, 0, 0);
  private lastZones = '';
  /**
   * zoneOf: when given, every instance belongs to the zone of its position (parent space) and is
   * drawn only while that zone is active (see update); the owner shows a cheap stand-in elsewhere.
   */
  constructor(private zoneOf?: (x: number, z: number) => number) {}
  /** triangle share per set (name@near, triangles), largest first after build */
  top: [string, number][] = [];
  /** instances added so far */
  count = 0;

  add(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, o: ScatterOpts = {}) {
    const key = `${geo.uuid}|${mat.uuid}|${o.near ?? 0}|${o.from ?? 0}|${o.shadow ? 1 : 0}`;
    let s = this.sets.get(key);
    if (!s) {
      s = { geo, mat, near: o.near ?? 0, from: o.from ?? 0, shadow: !!o.shadow, renderOrder: o.renderOrder ?? 0, m: [], cells: null, cols: null };
      this.sets.set(key, s);
      this.list.push(s);
    }
    const idx = s.m.length / 16;
    for (let i = 0; i < 16; i++) s.m.push(m.elements[i]);
    if (o.cell !== undefined) {
      if (!s.cells) s.cells = new Array(idx).fill(0);
      s.cells.push(o.cell);
    } else if (s.cells) s.cells.push(0);
    if (o.color !== undefined) {
      if (!s.cols) s.cols = new Array(idx * 3).fill(1);
      _c.set(o.color);
      s.cols.push(_c.r, _c.g, _c.b);
    } else if (s.cols) s.cols.push(1, 1, 1);
    this.count++;
  }

  build(parent: THREE.Object3D): { meshes: number; instances: number; triangles: number } {
    let tris = 0;
    for (const s of this.list) {
      const n = s.m.length / 16;
      const geo = s.geo;
      if (s.cells) {
        // the atlas cell travels with each instance (a clone so each set owns its attribute)
        s.allCells = new Float32Array(s.cells);
        s.cellAttr = new THREE.InstancedBufferAttribute(new Float32Array(s.allCells), 1);
      }
      const g = s.cells ? geo.clone() : geo;
      if (s.cellAttr) g.setAttribute('aCell', s.cellAttr);
      else if ((s.mat as any).onBeforeCompile && /aCell/.test(String((s.mat as any).onBeforeCompile))) g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      const mesh = new THREE.InstancedMesh(g, s.mat, n);
      s.allMats = new Float32Array(s.m);
      mesh.instanceMatrix.array.set(s.allMats);
      if (s.cols) {
        s.allCols = new Float32Array(s.cols);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(s.allCols), 3);
      }
      mesh.castShadow = s.shadow;
      mesh.receiveShadow = true;
      mesh.renderOrder = s.renderOrder;
      mesh.matrixAutoUpdate = false;
      mesh.name = 'propSet';
      if (s.near || s.from || this.zoneOf) {
        s.centres = new Float32Array(n * 3);
        if (this.zoneOf) s.zones = new Int16Array(n);
        for (let i = 0; i < n; i++) {
          s.centres[i * 3] = s.m[i * 16 + 12];
          s.centres[i * 3 + 1] = s.m[i * 16 + 13];
          s.centres[i * 3 + 2] = s.m[i * 16 + 14];
          if (s.zones) s.zones[i] = this.zoneOf!(s.m[i * 16 + 12], s.m[i * 16 + 14]);
        }
        mesh.count = 0;
        mesh.frustumCulled = false;
      } else {
        mesh.computeBoundingSphere();
      }
      const idx = geo.index ? geo.index.count : geo.attributes.position.count;
      tris += (idx / 3) * n;
      this.top.push([`${geo.name || '?'}${s.near ? '@' + s.near : ''}`, Math.round((idx / 3) * n)]);
      s.mesh = mesh;
      s.m = [];
      s.cells = null;
      s.cols = null;
      parent.add(mesh);
    }
    this.top.sort((a, b) => b[1] - a[1]);
    return { meshes: this.list.length, instances: this.count, triangles: Math.round(tris) };
  }

  /** Re-pick the near sets' instances round `cam` (in the scatter's parent space). */
  update(cam: THREE.Vector3, zones?: Uint8Array, force = false) {
    const zk = zones ? zones.join('') : '';
    if (!force && zk === this.lastZones && ++this.tick % 8 !== 0 && cam.distanceToSquared(this.lastCam) < 1) return;
    this.lastCam.copy(cam);
    this.lastZones = zk;
    for (const s of this.list) {
      if (!s.mesh || !s.centres) continue;
      const r2 = s.near ? s.near * s.near : Infinity;
      const f2 = s.from * s.from;
      const sz = s.zones;
      const mesh = s.mesh;
      const dst = mesh.instanceMatrix.array as Float32Array;
      const cdst = mesh.instanceColor?.array as Float32Array | undefined;
      const adst = s.cellAttr?.array as Float32Array | undefined;
      let k = 0;
      const n = s.centres.length / 3;
      for (let i = 0; i < n; i++) {
        _v.set(s.centres[i * 3], s.centres[i * 3 + 1], s.centres[i * 3 + 2]);
        if (sz && zones && !zones[sz[i]]) continue;
        const d2 = _v.distanceToSquared(cam);
        if (d2 > r2 || d2 < f2) continue;
        dst.set(s.allMats!.subarray(i * 16, i * 16 + 16), k * 16);
        if (cdst) cdst.set(s.allCols!.subarray(i * 3, i * 3 + 3), k * 3);
        if (adst) adst[k] = s.allCells![i];
        k++;
      }
      {
        mesh.count = k;
        mesh.visible = k > 0; // empty sets cost a draw call (and one per shadow pass) otherwise
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        if (s.cellAttr) s.cellAttr.needsUpdate = true;
      }
    }
  }

  /** Triangles currently drawn by the scatter (before frustum culling), largest sets first. */
  live(): { tris: number; top: [string, number][] } {
    let tris = 0;
    const top: [string, number][] = [];
    for (const s of this.list) {
      if (!s.mesh) continue;
      const g = s.mesh.geometry;
      const t = ((g.index ? g.index.count : g.attributes.position.count) / 3) * s.mesh.count;
      tris += t;
      top.push([`${s.geo.name || '?'}${s.near ? '@' + s.near : ''}`, Math.round(t)]);
    }
    top.sort((a, b) => b[1] - a[1]);
    return { tris: Math.round(tris), top: top.slice(0, 14) };
  }

  dispose() {
    for (const s of this.list) {
      s.mesh?.removeFromParent();
      if (s.cellAttr) s.mesh?.geometry.dispose();
      s.mesh?.dispose();
    }
    this.list = [];
    this.sets.clear();
  }
}
