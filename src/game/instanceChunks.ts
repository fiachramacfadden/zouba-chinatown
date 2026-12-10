import * as THREE from 'three';

/**
 * Splits big world-spanning InstancedMeshes (street trees, bins, bollards, hydrants...) into one
 * InstancedMesh per ground cell. A single InstancedMesh is culled as a whole, so 300 trees all over
 * Chinatown were drawn (and shadow-cast) every frame even with only ten on screen; per-cell chunks
 * let the main camera and the shadow camera cull everything out of view.
 *
 * Geometry and material are shared, so the extra cost is a handful of draw calls for the cells
 * actually in view. Only meshes whose instance matrices stayed put between two snapshots are split.
 */
export interface InstanceSnapshot {
  mesh: THREE.InstancedMesh;
  matrices: Float32Array;
}

const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;

export function collectChunkableInstances(root: THREE.Object3D, excluded: Set<THREE.Object3D>, minTris = 40000): InstanceSnapshot[] {
  const out: InstanceSnapshot[] = [];
  const walk = (o: THREE.Object3D) => {
    if (excluded.has(o) || o.userData.noBatch) return; // noBatch: objects that switch their own parts (hero landmarks)
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh && im.count >= 8 && im.frustumCulled && !im.morphTexture && triCount(im.geometry) * im.count >= minTris) {
      out.push({ mesh: im, matrices: (im.instanceMatrix.array as Float32Array).slice(0, im.count * 16) });
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return out;
}

export function chunkInstancedMeshes(snaps: InstanceSnapshot[], cell = 120): { split: number; chunks: number } {
  let split = 0;
  let chunks = 0;
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  for (const { mesh: im, matrices } of snaps) {
    const parent = im.parent;
    if (!parent || im.count * 16 !== matrices.length) continue;
    const arr = im.instanceMatrix.array as Float32Array;
    let moved = false;
    for (let i = 0; i < matrices.length; i++) if (arr[i] !== matrices[i]) { moved = true; break; }
    if (moved) continue;
    im.updateWorldMatrix(true, false);
    const buckets = new Map<string, number[]>();
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m);
      p.setFromMatrixPosition(m).applyMatrix4(im.matrixWorld);
      const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
      let l = buckets.get(key);
      if (!l) buckets.set(key, (l = []));
      l.push(i);
    }
    if (buckets.size < 2) continue;
    for (const ids of buckets.values()) {
      const c = new THREE.InstancedMesh(im.geometry, im.material, ids.length);
      c.name = im.name;
      c.castShadow = im.castShadow;
      c.receiveShadow = im.receiveShadow;
      c.renderOrder = im.renderOrder;
      c.layers.mask = im.layers.mask;
      c.customDepthMaterial = im.customDepthMaterial;
      c.customDistanceMaterial = im.customDistanceMaterial;
      c.onBeforeRender = im.onBeforeRender;
      c.userData = { ...im.userData };
      c.position.copy(im.position);
      c.quaternion.copy(im.quaternion);
      c.scale.copy(im.scale);
      c.matrixAutoUpdate = im.matrixAutoUpdate;
      c.matrix.copy(im.matrix);
      ids.forEach((src, j) => {
        im.getMatrixAt(src, m);
        c.setMatrixAt(j, m);
      });
      if (im.instanceColor) {
        const col = new THREE.Color();
        ids.forEach((src, j) => {
          im.getColorAt(src, col);
          c.setColorAt(j, col);
        });
      }
      c.computeBoundingSphere();
      parent.add(c);
      // A chunk straight under the scene never moves (its source's instances stayed put, and nothing holds the
      // chunk): its world matrix is worked out once, and the per-frame matrix pass skips it.
      if ((parent as THREE.Scene).isScene) {
        c.updateMatrixWorld(true);
        c.matrixAutoUpdate = false;
        c.matrixWorldAutoUpdate = false;
      }
      chunks++;
    }
    im.removeFromParent();
    split++;
  }
  return { split, chunks };
}
