// Draw-call housekeeping for the Maxwell hall group, run once after it is built (maxwellHall.ts).
// Nothing here changes what is drawn, only how many calls it takes:
//  - ceiling fans: every fan of one material in one mesh, turned in the vertex shader about its own
//    hub (44 meshes and 44 draw calls before, 2 now). The engine still turns `ceilingFans`: it gets one
//    stand-in object whose rotation drives every fan.
//  - multi-material boxes (the roof sheets: zinc top, painted underside) draw one call per face group;
//    faces of the same material are put together (6 calls a sheet before, 2 now).
//  - loose meshes that share a material (halal badges, skylight strips) are merged.
//  - interior parts under the roof cast no sun shadow: the roof shades the whole floor, and the hall is lit
//    by its own light field (maxwellLight.ts). Roof, trusses, columns and the outside keep casting.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface FanSpec {
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
  x: number;
  y: number;
  z: number;
  ry: number;
}

/**
 * All fans in as many meshes as they have materials. Returns the meshes and the object whose
 * rotation.y turns them (hand it to the engine's ceilingFans list).
 */
export function mergedFans(fans: FanSpec[]): { meshes: THREE.Mesh[]; driver: THREE.Object3D } {
  const driver = new THREE.Object3D();
  driver.name = 'mxFanDriver';
  const uAngle = { value: 0 };
  const byMat = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
  for (const f of fans) {
    const g = (f.geo.index ? f.geo.toNonIndexed() : f.geo.clone()) as THREE.BufferGeometry;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.rotateY(f.ry).translate(f.x, f.y, f.z);
    const n = g.attributes.position.count;
    const hub = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) hub.set([f.x, f.y, f.z, f.ry], i * 4);
    g.setAttribute('aFanHub', new THREE.BufferAttribute(hub, 4));
    let list = byMat.get(f.mat);
    if (!list) byMat.set(f.mat, (list = []));
    list.push(g);
  }
  const meshes: THREE.Mesh[] = [];
  for (const [base, geos] of byMat) {
    // the attributes every part has (a part without uvs would stop the merge)
    const common = Object.keys(geos[0].attributes).filter((k) => geos.every((g) => g.attributes[k]));
    for (const g of geos) for (const k of Object.keys(g.attributes)) if (!common.includes(k)) g.deleteAttribute(k);
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    geos.forEach((g) => g.dispose());
    const mat = base.clone();
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uFanA = uAngle;
      const rot = `
  {
    float fa = uFanA;
    float fc = cos(fa), fs = sin(fa);
    vec3 fr = transformed - aFanHub.xyz;
    transformed = aFanHub.xyz + vec3(fc * fr.x + fs * fr.z, fr.y, -fs * fr.x + fc * fr.z);
  }`;
      const nrot = `
  {
    float fc = cos(uFanA), fs = sin(uFanA);
    objectNormal = vec3(fc * objectNormal.x + fs * objectNormal.z, objectNormal.y, -fs * objectNormal.x + fc * objectNormal.z);
  }`;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aFanHub;\nuniform float uFanA;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + nrot)
        .replace('#include <begin_vertex>', '#include <begin_vertex>' + rot);
    };
    mat.customProgramCacheKey = () => 'mxFanSpin';
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'mxFans';
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    // the blades sweep: no per-mesh culling box to keep right, and the static batcher leaves it alone
    mesh.frustumCulled = false;
    mesh.onBeforeRender = () => {
      uAngle.value = driver.rotation.y;
    };
    meshes.push(mesh);
  }
  return { meshes, driver };
}

/** Put faces of the same material together: one group (draw call) per distinct material. */
export function collapseGroups(mesh: THREE.Mesh) {
  const mats = mesh.material as THREE.Material[];
  const g = mesh.geometry;
  if (!Array.isArray(mats) || !g.index || !g.groups.length) return;
  const uniq = [...new Set(g.groups.map((gr) => mats[gr.materialIndex ?? 0]))];
  if (uniq.length === g.groups.length) return;
  const src = g.index.array;
  const out: number[] = [];
  const groups: { start: number; count: number; materialIndex: number }[] = [];
  uniq.forEach((m, mi) => {
    const start = out.length;
    for (const gr of g.groups) if (mats[gr.materialIndex ?? 0] === m) for (let i = gr.start; i < gr.start + gr.count; i++) out.push(src[i]);
    groups.push({ start, count: out.length - start, materialIndex: mi });
  });
  g.setIndex(out);
  g.clearGroups();
  for (const gr of groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  mesh.material = uniq;
}

const plain = (o: THREE.Object3D) => {
  const m = o as THREE.Mesh;
  return (
    m.isMesh &&
    !(m as any).isInstancedMesh &&
    !Array.isArray(m.material) &&
    m.name === '' &&
    m.visible &&
    m.frustumCulled &&
    !Object.keys(m.userData).length &&
    m.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
    !m.children.length
  );
};

/** Merge the direct children of `group` that share a material (and order, shadow flags, vertex layout). */
export function mergeSameMaterial(group: THREE.Object3D): number {
  const sets = new Map<string, THREE.Mesh[]>();
  for (const o of group.children) {
    if (!plain(o)) continue;
    const m = o as THREE.Mesh;
    const g = m.geometry;
    const k = [(m.material as THREE.Material).uuid, m.renderOrder, m.castShadow ? 1 : 0, m.receiveShadow ? 1 : 0, Object.keys(g.attributes).sort().join(','), Object.keys(g.morphAttributes).length].join('|');
    let l = sets.get(k);
    if (!l) sets.set(k, (l = []));
    l.push(m);
  }
  let removed = 0;
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => {
      m.updateMatrix();
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()) as THREE.BufferGeometry;
      g.applyMatrix4(m.matrix);
      return g;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const first = list[0];
    const mesh = new THREE.Mesh(merged, first.material);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    for (const m of list) {
      group.remove(m);
      m.geometry.dispose();
    }
    group.add(mesh);
    removed += list.length - 1;
  }
  return removed;
}

/**
 * No sun shadow from meshes that lie wholly inside the hall's box (hall-local |x| < hx, |z| < hz) and
 * below `topY`: they are under the roof.
 */
export function interiorCastersOff(group: THREE.Object3D, hx: number, hz: number, topY: number): number {
  let n = 0;
  const box = new THREE.Box3();
  for (const o of group.children) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow) continue;
    m.updateMatrix();
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.copy(m.geometry.boundingBox!).applyMatrix4(m.matrix);
    if (Math.abs(box.min.x) < hx && Math.abs(box.max.x) < hx && Math.abs(box.min.z) < hz && Math.abs(box.max.z) < hz && box.max.y < topY) {
      m.castShadow = false;
      n++;
    }
  }
  return n;
}
