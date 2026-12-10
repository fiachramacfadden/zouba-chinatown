import * as THREE from 'three';

/**
 * Soft contact shadows on the floor under furniture (Maxwell's tables and the stools round them):
 * one instanced, alpha-blended decal per spot. Under a roof the sky-visibility field (worldAO.ts)
 * only sees the roof and the GI probes are a metre apart, so neither darkens the floor where a table
 * meets it; this does, for one draw call. Spots come from the builders' public outputs (positions),
 * so the decals follow the furniture when it is rebuilt.
 */

let tex: THREE.Texture | null = null;
export function blobTexture() {
  if (tex) return tex;
  const N = 128;
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1;
      const r = Math.hypot(x, y);
      // wide soft penumbra (stools, table edge) plus a tighter core under the pedestal
      const wide = Math.pow(Math.max(0, 1 - r), 1.6);
      const core = Math.pow(Math.max(0, 1 - r / 0.32), 2);
      const a = Math.min(1, 0.62 * wide + 0.3 * core);
      const k = (j * N + i) * 4;
      data[k] = data[k + 1] = data[k + 2] = 0;
      data[k + 3] = Math.round(a * 255);
    }
  tex = new THREE.DataTexture(data, N, N);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export interface ContactSpot {
  x: number;
  z: number;
  /** Radius of the soft shadow (m). */
  r: number;
}

/** Adds the decals to `parent` (in its local space) on the floor at height y. */
export function addContactShadows(parent: THREE.Object3D, spots: ContactSpot[], y: number, darkness = 0.75, name = 'contactShadows') {
  if (!spots.length) return null;
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: '#0d0a08',
    map: blobTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    opacity: darkness,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4();
  spots.forEach((s, i) => {
    m.makeScale(s.r, 1, s.r).setPosition(s.x, y + 0.004, s.z);
    mesh.setMatrixAt(i, m);
  });
  mesh.name = name;
  mesh.renderOrder = 1;
  mesh.computeBoundingSphere();
  parent.add(mesh);
  return mesh;
}
