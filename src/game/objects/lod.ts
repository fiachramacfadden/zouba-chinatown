import * as THREE from 'three';
import type { DetailObject } from './kit';

// Levels of detail for instanced street objects.
//
// LOD 2 (far) is one InstancedMesh per part holding every instance: a handful of draw calls for
// the whole district. LOD 0 and LOD 1 are InstancedMeshes per ground cell, shown or hidden as a
// whole by the camera's distance to the cell; while a cell shows LOD 0 or 1, its instances are
// scaled to nothing in the far mesh. Matrices never move between slots, so the prop system
// (src/game/props) can find and hide an instance by name and position as before.

interface Cell {
  cx: number;
  cz: number;
  r: number;
  /** [lod 0 meshes, lod 1 meshes] */
  near: [THREE.InstancedMesh[], THREE.InstancedMesh[]];
  /** instance indices in the far meshes */
  ids: number[];
  level: number;
}
interface LodSet {
  obj: DetailObject;
  cells: Cell[];
  far: THREE.InstancedMesh[];
  matrices: THREE.Matrix4[];
}

const sets: LodSet[] = [];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4();

export interface InstancedLodOpts {
  scene: THREE.Object3D;
  obj: DetailObject;
  matrices: THREE.Matrix4[];
  /** mesh name for a part at a level, e.g. (part, lod) => part + 'L' + lod */
  name: (part: string, lod: number) => string;
  /** ground cell size in metres */
  cell?: number;
  onBeforeRender?: () => void;
}

export function addInstancedLods(o: InstancedLodOpts): THREE.InstancedMesh[] {
  const all: THREE.InstancedMesh[] = [];
  if (!o.matrices.length) return all;
  const make = (lod: number, list: THREE.Matrix4[]) =>
    o.obj.lods[lod].parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = p.castShadow !== false;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = o.name(p.name, lod);
      if (o.onBeforeRender) im.onBeforeRender = o.onBeforeRender;
      o.scene.add(im);
      // Straight under the scene, the mesh never moves (the instances carry the placement): no per-frame matrix
      // work for it. (Under a group it keeps the default: a frozen world matrix would not follow the group.)
      if ((o.scene as THREE.Scene).isScene) {
        im.updateMatrixWorld(true);
        im.matrixAutoUpdate = false;
        im.matrixWorldAutoUpdate = false;
      }
      all.push(im);
      return im;
    });
  const far = make(2, o.matrices);
  const size = o.cell ?? 24;
  const buckets = new Map<string, number[]>();
  const p = new THREE.Vector3();
  o.matrices.forEach((m, i) => {
    p.setFromMatrixPosition(m);
    const k = `${Math.floor(p.x / size)},${Math.floor(p.z / size)}`;
    let l = buckets.get(k);
    if (!l) buckets.set(k, (l = []));
    l.push(i);
  });
  const cells: Cell[] = [];
  for (const ids of buckets.values()) {
    const list = ids.map((i) => o.matrices[i]);
    let cx = 0, cz = 0;
    list.forEach((m) => { p.setFromMatrixPosition(m); cx += p.x; cz += p.z; });
    cx /= list.length;
    cz /= list.length;
    let r = 0;
    list.forEach((m) => { p.setFromMatrixPosition(m); r = Math.max(r, Math.hypot(p.x - cx, p.z - cz)); });
    const near: Cell['near'] = [make(0, list), make(1, list)];
    near.flat().forEach((im) => (im.visible = false));
    cells.push({ cx, cz, r, near, ids, level: 2 });
  }
  sets.push({ obj: o.obj, cells, far, matrices: o.matrices });
  return all;
}

let frame = 0;
/** Call once per frame with the camera position. */
export function updateObjectLods(cam: THREE.Vector3) {
  if (frame++ % 4) return;
  for (const s of sets) {
    const [d0, d1] = s.obj.lodDistances;
    let dirty = false;
    for (const c of s.cells) {
      const d = Math.hypot(cam.x - c.cx, cam.z - c.cz) - c.r;
      // a little hysteresis so a cell on the boundary does not flicker
      const level = d < (c.level === 0 ? d0 + 1.5 : d0) ? 0 : d < (c.level <= 1 ? d1 + 3 : d1) ? 1 : 2;
      if (level === c.level) continue;
      c.near[0].forEach((im) => (im.visible = level === 0));
      c.near[1].forEach((im) => (im.visible = level === 1));
      if ((level === 2) !== (c.level === 2)) {
        for (const im of s.far) {
          for (const i of c.ids) {
            if (level === 2) {
              // back to the far mesh, unless something else (a knocked-over prop) hid the near one
              c.near[1][0].getMatrixAt(c.ids.indexOf(i), _m);
              im.setMatrixAt(i, _m.elements[0] === 0 && _m.elements[5] === 0 ? ZERO : s.matrices[i]);
            } else im.setMatrixAt(i, ZERO);
          }
          im.instanceMatrix.needsUpdate = true;
        }
        dirty = true;
      }
      c.level = level;
    }
    void dirty;
  }
}

/** Forget every set (the world is being rebuilt). */
export function resetObjectLods() {
  sets.length = 0;
}
