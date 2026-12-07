// The footpath ground plane (streetscape.createStreetGround), rebuilt as a grid that follows the
// relief. Its shader works from world position, so only the geometry changes.
//
// - 2.5 m cells over the play area, coarser towards the 600 m edge of the street mask;
// - inside a building plot the plane drops to the plot floor where the ground is higher (cut into
//   the slope under the building), so it never pokes up through a floor;
// - past the 450 m disc the Google tiles carry the ground: there the plane eases a little below the
//   relief so the tiles' own ground wins wherever the two disagree, and the clip in the tile shader
//   (which is relative to this same relief) removes tile ground only where ours is on top.
import * as THREE from 'three';
import { sampleGrid } from './heightfield';
import { plotFloor, plotRasterAt } from './plots';

const EDGE = 600;
const CORE = 480;
const DISC = 455;

function axis(): number[] {
  const v: number[] = [];
  for (let x = -EDGE; x < -CORE; x += 8) v.push(x);
  for (let x = -CORE; x < CORE; x += 2.5) v.push(x);
  for (let x = CORE; x <= EDGE; x += 8) v.push(x);
  if (v[v.length - 1] < EDGE) v.push(EDGE);
  return v;
}

/** Height of the ground plane's surface below its PAVE_Y offset. */
export function groundPlaneY(x: number, z: number): number {
  let h = sampleGrid(x, z);
  const id = plotRasterAt(x, z);
  if (id >= 0) h = Math.min(h, plotFloor(id) - 0.02);
  const r = Math.hypot(x, z);
  if (r > DISC) h -= Math.min(1.2, ((r - DISC) / 60) * 1.2);
  return h;
}

export function buildGroundGrid(mesh: THREE.Mesh) {
  const xs = axis(), zs = axis();
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3);
  const uv = new Float32Array(nx * nz * 2);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const o = j * nx + i;
      pos[o * 3] = xs[i];
      pos[o * 3 + 1] = groundPlaneY(xs[i], zs[j]);
      pos[o * 3 + 2] = zs[j];
      uv[o * 2] = (xs[i] + EDGE) / (2 * EDGE);
      uv[o * 2 + 1] = (zs[j] + EDGE) / (2 * EDGE);
    }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let k = 0;
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      // counter-clockwise seen from above (+y): a, c, b and b, c, d
      idx[k++] = a; idx[k++] = c; idx[k++] = b;
      idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const y = mesh.position.y;
  mesh.geometry.dispose();
  mesh.geometry = g;
  mesh.rotation.set(0, 0, 0);
  mesh.position.set(0, y, 0);
  mesh.updateMatrixWorld(true);
}
