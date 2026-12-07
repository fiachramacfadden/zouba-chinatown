// One pass that sets the finished (flat-built) city onto the relief.
//
// The city is built at y = 0 as before. When it is complete, drapeWorld() walks every static
// object the city added and:
//  - the footpath ground plane is rebuilt as a grid that follows the ground;
//  - small objects (lamps, bins, signs, stalls, planters, bus stops...) and every instance of an
//    instanced mesh move up rigidly to the ground (or plot floor) under them: nothing shears;
//  - large meshes are displaced per vertex: inside a building plot to the plot's level floor (so
//    rows of shophouses step), outside to the ground. A building's base vertices on the low side
//    of its plot reach down to the ground, so no plot floats over the street;
//  - every displaced vertex records its lift in a `zbLift` attribute, and custom shaders that read
//    world height (facade storey lines, damp bases) are patched to subtract it.
// Then the relief is switched on for gameplay queries (feet, wheels, NPCs, cameras).
import * as THREE from 'three';
import { heightAt, sampleGrid, setTerrainActive, terrainGrid, terrainActive } from './heightfield';
import { finalizePlots, plotCount, plotFloor, plotIndexAt, plotNearAt, plotRasterAt } from './plots';
import { buildGroundGrid } from './ground';

/** Objects the pass must leave alone (the player, dynamic actors, tiles, sky) */
export function markNoDrape(o: THREE.Object3D) {
  o.userData.zbNoDrape = true;
}

/** Ground height to stand on at a world point: the plot floor inside a footprint, else the ground. */
export function liftAt(x: number, z: number): number {
  if (!terrainActive()) return 0;
  const id = plotIndexAt(x, z);
  if (id >= 0) return plotFloor(id);
  return heightAt(x, z);
}

/** Same, before the relief is switched on (used while draping) */
function liftRaw(x: number, z: number): number {
  const id = plotRasterAt(x, z);
  if (id >= 0) return plotFloor(id);
  return sampleGrid(x, z);
}

const BASE_Y = 0.06;
function vertexLift(x: number, z: number, y: number, building: boolean): number {
  let id = plotRasterAt(x, z);
  if (id < 0 && building) id = plotNearAt(x, z);
  if (id >= 0) {
    const ph = plotFloor(id);
    if (building && y < BASE_Y) return Math.min(ph, sampleGrid(x, z));
    return ph;
  }
  return sampleGrid(x, z);
}

export interface DrapeStats {
  ms: number;
  roots: number;
  rigid: number;
  instances: number;
  vertexMeshes: number;
  buildingMeshes: number;
  vertices: number;
  cloned: number;
  subdivided: number;
  plots: number;
  shaderPatched: number;
  skipped: string[];
}

const _box = new THREE.Box3();
const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _mi = new THREE.Matrix4();
const _n3 = new THREE.Matrix3();
const _n3i = new THREE.Matrix3();
const _q = new THREE.Vector3();

function isExcluded(o: THREE.Object3D): boolean {
  const any = o as any;
  if (o.userData.zbNoDrape || o.userData.zbDraped) return true;
  if (any.isLight || any.isCamera || any.isTilesGroup || any.isSkinnedMesh || any.isSprite) return true;
  if (o.name === 'TilesRenderer.TilesGroup') return true;
  return false;
}

function hasSkinned(o: THREE.Object3D): boolean {
  let s = false;
  o.traverse((c) => {
    if ((c as any).isSkinnedMesh) s = true;
  });
  return s;
}

function hasInstanced(o: THREE.Object3D): boolean {
  let s = false;
  o.traverse((c) => {
    if ((c as any).isInstancedMesh || (c as any).isBatchedMesh) s = true;
  });
  return s;
}

/** move an object up by `lift` metres in world space */
function translateWorldY(o: THREE.Object3D, lift: number) {
  if (!lift) return;
  if (o.parent) {
    o.parent.updateMatrixWorld();
    _mi.copy(o.parent.matrixWorld).invert();
    // world +y expressed in the parent's frame (the inverse's y column, scale included)
    const e = _mi.elements;
    _q.set(e[4] * lift, e[5] * lift, e[6] * lift);
  } else _q.set(0, lift, 0);
  o.position.add(_q);
  o.updateMatrixWorld(true);
}

export function drapeObjectRigid(o: THREE.Object3D): number {
  _box.setFromObject(o);
  if (_box.isEmpty()) return 0;
  const cx = (_box.min.x + _box.max.x) / 2, cz = (_box.min.z + _box.max.z) / 2;
  // a pole stands on the ground under its centre; anything with a real base (a control box, a
  // bench, a stall) on the lowest ground under its footprint: on a slope its uphill edge beds into
  // the paving a little, as a plinth does, and no edge ever floats
  let lift = liftRaw(cx, cz);
  if (_box.max.x - _box.min.x > 0.4 || _box.max.z - _box.min.z > 0.4)
    for (const [x, z] of [[_box.min.x, _box.min.z], [_box.max.x, _box.min.z], [_box.min.x, _box.max.z], [_box.max.x, _box.max.z]]) lift = Math.min(lift, liftRaw(x, z));
  translateWorldY(o, lift);
  return lift;
}

function patchShader(mat: THREE.Material, stats: DrapeStats) {
  const m = mat as any;
  if (m.__zbLiftPatched) return;
  m.__zbLiftPatched = true;
  const prev = m.onBeforeCompile as ((s: any, r: any) => void) | undefined;
  if (!prev || prev === THREE.Material.prototype.onBeforeCompile) return;
  const src = prev.toString();
  if (!/modelMatrix\s*\*\s*vec4\(\s*transformed/.test(src)) return;
  stats.shaderPatched++;
  m.onBeforeCompile = function (shader: any, renderer: any) {
    prev.call(this, shader, renderer);
    let vs: string = shader.vertexShader;
    // world positions handed to the fragment stage measure height above the plot/ground
    vs = vs.replace(/(\n\s*)(v[A-Za-z0-9_]+)\s*=\s*\(\s*modelMatrix\s*\*\s*vec4\(\s*transformed\s*,\s*1\.0\s*\)\s*\)\.xyz\s*;/g, (all: string, ws: string, name: string) => `${all}${ws}${name}.y -= zbLift;`);
    if (vs !== shader.vertexShader) {
      vs = vs.replace('#include <common>', '#include <common>\nattribute float zbLift;');
      shader.vertexShader = vs;
    }
  };
  const prevKey = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|zbLift';
  m.needsUpdate = true;
}

/** longest edge (metres, world) a ground-hugging triangle may keep before it is split */
const MAX_EDGE = 2.5;
const MAX_TRIS = 400000;

/**
 * Split the long triangles of a flat, ground-hugging mesh (road ribbons, kerbs, paint, footpath
 * strips are built with vertices only at the polyline points) until no edge spans more than
 * MAX_EDGE in world x/z, so per-vertex displacement follows the relief. Every attribute is
 * interpolated; groups are kept. Returns a non-indexed geometry, or the input when nothing is long.
 */
export function subdivideForRelief(g: THREE.BufferGeometry, world: THREE.Matrix4): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const pos = src.getAttribute('position');
  if (!pos || (pos as any).isInterleavedBufferAttribute) return g;
  const e = world.elements;
  const wx = (k: number) => e[0] * pos.getX(k) + e[4] * pos.getY(k) + e[8] * pos.getZ(k) + e[12];
  const wz = (k: number) => e[2] * pos.getX(k) + e[6] * pos.getY(k) + e[10] * pos.getZ(k) + e[14];
  const triCount = pos.count / 3;
  let long = false;
  for (let t = 0; t < triCount && !long; t++) {
    for (let a = 0; a < 3; a++) {
      const i = t * 3 + a, j = t * 3 + ((a + 1) % 3);
      if (Math.hypot(wx(i) - wx(j), wz(i) - wz(j)) > MAX_EDGE) { long = true; break; }
    }
  }
  if (!long) return g;
  const names = Object.keys(src.attributes).filter((n) => !(src.getAttribute(n) as any).isInterleavedBufferAttribute);
  const attrs = names.map((n) => src.getAttribute(n) as THREE.BufferAttribute);
  const sizes = attrs.map((a) => a.itemSize);
  const out: number[][] = names.map(() => []);
  // a vertex is a flat record of every attribute, plus its world x/z for the edge test
  type V = { d: number[][]; x: number; z: number };
  const vert = (k: number): V => ({ d: attrs.map((a, n) => { const r: number[] = []; for (let c = 0; c < sizes[n]; c++) r.push(a.array[k * sizes[n] + c] as number); return r; }), x: wx(k), z: wz(k) });
  const mid = (a: V, b: V): V => ({ d: a.d.map((r, n) => r.map((v, c) => (v + b.d[n][c]) / 2)), x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  let emitted = 0;
  const emit = (a: V, b: V, c: V, depth: number) => {
    const ab = Math.hypot(a.x - b.x, a.z - b.z), bc = Math.hypot(b.x - c.x, b.z - c.z), ca = Math.hypot(c.x - a.x, c.z - a.z);
    const m = Math.max(ab, bc, ca);
    if (m > MAX_EDGE && depth < 14 && emitted < MAX_TRIS) {
      // split the longest edge: two triangles, same winding
      if (m === ab) { const p = mid(a, b); emit(a, p, c, depth + 1); emit(p, b, c, depth + 1); }
      else if (m === bc) { const p = mid(b, c); emit(a, b, p, depth + 1); emit(a, p, c, depth + 1); }
      else { const p = mid(c, a); emit(a, b, p, depth + 1); emit(p, b, c, depth + 1); }
      return;
    }
    emitted++;
    for (const v of [a, b, c]) for (let n = 0; n < names.length; n++) out[n].push(...v.d[n]);
  };
  const groups = src.groups.length ? src.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
  const newGroups: { start: number; count: number; materialIndex?: number }[] = [];
  for (const gr of groups) {
    const before = out[0].length / sizes[0];
    for (let k = gr.start; k + 2 < gr.start + gr.count; k += 3) emit(vert(k), vert(k + 1), vert(k + 2), 0);
    newGroups.push({ start: before, count: out[0].length / sizes[0] - before, materialIndex: gr.materialIndex });
  }
  const ng = new THREE.BufferGeometry();
  names.forEach((n, i) => {
    const a = attrs[i];
    const Ctor = (a.array as any).constructor as { new (n: number[]): ArrayLike<number> };
    ng.setAttribute(n, new THREE.BufferAttribute(new (Ctor as any)(out[i]), sizes[i], a.normalized));
  });
  if (src.groups.length) for (const gr of newGroups) ng.addGroup(gr.start, gr.count, gr.materialIndex);
  ng.userData = { ...g.userData };
  return ng;
}

function drapeVertices(mesh: THREE.Mesh, building: boolean, stats: DrapeStats, geoUse: Map<THREE.BufferGeometry, number>) {
  let g = mesh.geometry as THREE.BufferGeometry;
  const pos0 = g.getAttribute('position') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  if (!pos0) return;
  if ((geoUse.get(g) ?? 0) > 1) {
    g = g.clone();
    mesh.geometry = g;
    stats.cloned++;
  }
  mesh.updateMatrixWorld(true);
  if (!building) {
    // ground-hugging (under 2 m tall) meshes get enough vertices to follow the relief
    _box.setFromObject(mesh);
    if (_box.max.y - _box.min.y < 2) {
      const sg = subdivideForRelief(g, mesh.matrixWorld);
      if (sg !== g) {
        g.dispose(); // a clone, or used by this mesh only (shared geometry was cloned above)
        g = sg;
        mesh.geometry = g;
        stats.subdivided++;
      }
    }
  }
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  _m.copy(mesh.matrixWorld);
  _mi.copy(_m).invert();
  const e = _m.elements, ei = _mi.elements;
  // local direction of world +y (not normalised: includes the inverse scale)
  const cx = ei[4], cy = ei[5], cz = ei[6];
  _n3.getNormalMatrix(_m);
  _n3i.copy(_n3).invert();
  const n = pos.count;
  const lifts = new Float32Array(n);
  const gl = terrainGrid();
  const cell = gl ? gl.cell : 2;
  for (let k = 0; k < n; k++) {
    const lx = pos.getX(k), ly = pos.getY(k), lz = pos.getZ(k);
    const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
    const wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
    const wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
    const lift = vertexLift(wx, wz, wy, building);
    lifts[k] = lift;
    if (lift) pos.setXYZ(k, lx + cx * lift, ly + cy * lift, lz + cz * lift);
    if (nrm) {
      // ground-following vertices: shear the normal with the ground slope (plot floors are level)
      const inPlot = plotRasterAt(wx, wz) >= 0 || (building && plotNearAt(wx, wz) >= 0);
      if (!inPlot) {
        const gx = (sampleGrid(wx + cell, wz) - sampleGrid(wx - cell, wz)) / (2 * cell);
        const gz = (sampleGrid(wx, wz + cell) - sampleGrid(wx, wz - cell)) / (2 * cell);
        if (gx || gz) {
          _v.fromBufferAttribute(nrm, k).applyMatrix3(_n3);
          const ny = _v.y;
          _v.x -= gx * ny;
          _v.z -= gz * ny;
          _v.applyMatrix3(_n3i).normalize();
          nrm.setXYZ(k, _v.x, _v.y, _v.z);
        }
      }
    }
  }
  pos.needsUpdate = true;
  if (nrm) nrm.needsUpdate = true;
  g.setAttribute('zbLift', new THREE.BufferAttribute(lifts, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  stats.vertices += n;
  stats.vertexMeshes++;
  if (building) stats.buildingMeshes++;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mt of mats) patchShader(mt, stats);
}

const _im = new THREE.Matrix4();
const _iw = new THREE.Matrix4();
const _t = new THREE.Matrix4();
function drapeInstances(mesh: THREE.InstancedMesh, stats: DrapeStats) {
  mesh.updateMatrixWorld(true);
  _mi.copy(mesh.matrixWorld).invert();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, _im);
    _iw.multiplyMatrices(mesh.matrixWorld, _im);
    _v.setFromMatrixPosition(_iw);
    const lift = liftRaw(_v.x, _v.z);
    if (!lift) continue;
    // world translate, back into the mesh's frame
    _t.makeTranslation(0, lift, 0);
    _iw.premultiply(_t);
    _im.multiplyMatrices(_mi, _iw);
    mesh.setMatrixAt(i, _im);
    stats.instances++;
  }
  mesh.instanceMatrix.needsUpdate = true;
  if ((mesh as any).computeBoundingBox) (mesh as any).computeBoundingBox();
  if ((mesh as any).computeBoundingSphere) (mesh as any).computeBoundingSphere();
}

function buildingFraction(mesh: THREE.Mesh): number {
  const pos = mesh.geometry.getAttribute('position');
  if (!pos) return 0;
  const e = mesh.matrixWorld.elements;
  const step = Math.max(1, Math.floor(pos.count / 400));
  let n = 0, inside = 0;
  for (let k = 0; k < pos.count; k += step) {
    const lx = pos.getX(k), ly = pos.getY(k), lz = pos.getZ(k);
    const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
    const wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
    n++;
    if (plotRasterAt(wx, wz) >= 0) inside++;
  }
  return n ? inside / n : 0;
}

/** Small enough to move as one piece (footprint across, metres) */
const RIGID_SIZE = 6;

function visit(o: THREE.Object3D, stats: DrapeStats, geoUse: Map<THREE.BufferGeometry, number>, depth: number) {
  if (isExcluded(o)) return;
  const any = o as any;
  if (o.userData.zbGroundPlane && any.isMesh) {
    buildGroundGrid(o as THREE.Mesh);
    o.userData.zbDraped = true;
    return;
  }
  if (any.isInstancedMesh) {
    drapeInstances(o as THREE.InstancedMesh, stats);
    o.userData.zbDraped = true;
    return;
  }
  if (any.isBatchedMesh) {
    stats.skipped.push(`batched:${o.name}`);
    return;
  }
  _box.setFromObject(o);
  if (_box.isEmpty()) return;
  const sx = _box.max.x - _box.min.x, sz = _box.max.z - _box.min.z;
  // huge things (sky domes, far backdrops) stay where they are
  if (sx > 3000 || sz > 3000) {
    stats.skipped.push(`huge:${o.name || o.type}`);
    return;
  }
  // small and flat (a tree grate, a manhole, a mat of paint): follows the slope vertex by vertex
  const flat = any.isMesh && _box.max.y - _box.min.y < 0.3 && Math.max(sx, sz) > 0.4;
  if (Math.max(sx, sz) <= RIGID_SIZE && !hasInstanced(o) && !flat) {
    drapeObjectRigid(o);
    o.userData.zbDraped = true;
    stats.rigid++;
    return;
  }
  if (any.isMesh || any.isLine || any.isPoints) {
    const mesh = o as THREE.Mesh;
    const building = any.isMesh && buildingFraction(mesh) >= 0.4;
    drapeVertices(mesh, building, stats, geoUse);
    o.userData.zbDraped = true;
  }
  for (const c of [...o.children]) visit(c, stats, geoUse, depth + 1);
  o.userData.zbDraped = true;
}

/**
 * Drape the static world onto the relief and switch the relief on. `roots` are the scene's
 * top-level objects the city built; anything marked with markNoDrape is skipped.
 */
export function drapeWorld(scene: THREE.Scene, roots?: THREE.Object3D[]): DrapeStats {
  const t0 = performance.now();
  const stats: DrapeStats = { ms: 0, roots: 0, rigid: 0, instances: 0, vertexMeshes: 0, buildingMeshes: 0, vertices: 0, cloned: 0, subdivided: 0, plots: 0, shaderPatched: 0, skipped: [] };
  if (!terrainGrid()) {
    stats.ms = performance.now() - t0;
    return stats;
  }
  finalizePlots();
  stats.plots = plotCount();
  scene.updateMatrixWorld(true);
  const list = (roots ?? scene.children).filter((o) => !isExcluded(o) && !hasSkinned(o));
  const geoUse = new Map<THREE.BufferGeometry, number>();
  for (const r of list)
    r.traverse((c) => {
      const g = (c as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (g && (c as any).isMesh && !(c as any).isInstancedMesh) geoUse.set(g, (geoUse.get(g) ?? 0) + 1);
    });
  for (const r of list) {
    stats.roots++;
    visit(r, stats, geoUse, 0);
  }
  setTerrainActive(true);
  stats.ms = Math.round(performance.now() - t0);
  return stats;
}

/**
 * Lift one late-built static object (built flat after the world was draped) onto the relief.
 * Safe to call more than once: an object is only ever draped once.
 */
export function drapeLate(o: THREE.Object3D) {
  if (!terrainActive() || o.userData.zbDraped || o.userData.zbNoDrape) return;
  const stats: DrapeStats = { ms: 0, roots: 1, rigid: 0, instances: 0, vertexMeshes: 0, buildingMeshes: 0, vertices: 0, cloned: 0, subdivided: 0, plots: 0, shaderPatched: 0, skipped: [] };
  o.updateMatrixWorld(true);
  visit(o, stats, new Map(), 0);
}
