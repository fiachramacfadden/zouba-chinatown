// Real flights of steps on the relief: every OSM highway=steps way in the play area (Ann Siang Hill
// Park, the Club St / Ann Siang junction, Duxton Plain Park, Pearl's Hill City Park...) becomes a
// stair of 15 cm risers between the ground heights at its two ends. Where OSM gives step_count it is
// used (and the bake made the ground agree, see tools/terrain/anchors.json); otherwise the count
// follows the relief. Flights below 30 cm of rise are left to the smooth ground. Underground
// (layer/level < 0) and bridge (layer > 0) flights are skipped.
//
// Built in world space after the drape, so it is never draped itself.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleGrid, terrainActive } from './heightfield';
import { markNoDrape } from './drape';

interface OsmLine {
  p: [number, number][];
  id: number;
  tags: Record<string, string>;
}

export const STEP_RISE = 0.15;
const MIN_RISE = 0.3;
const DEFAULT_WIDTH = 1.8;

export interface StepFlight {
  id: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  h0: number;
  h1: number;
  steps: number;
}

/** flights computed from the relief (exposed for the audit and debug) */
export const builtFlights: StepFlight[] = [];

function polyLen(p: [number, number][]) {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return L;
}

/** point at arc length s along the polyline, with its unit direction */
function along(p: [number, number][], s: number) {
  for (let i = 1; i < p.length; i++) {
    const ax = p[i - 1][0], az = p[i - 1][1], bx = p[i][0], bz = p[i][1];
    const L = Math.hypot(bx - ax, bz - az);
    if (s <= L || i === p.length - 1) {
      const t = L > 0 ? Math.min(1, s / L) : 0;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / (L || 1), dz: (bz - az) / (L || 1) };
    }
    s -= L;
  }
  return { x: p[0][0], z: p[0][1], dx: 1, dz: 0 };
}

export async function buildTerrainSteps(scene: THREE.Scene): Promise<THREE.Mesh | null> {
  if (!terrainActive()) return null;
  let data: { items: Record<string, OsmLine[]> };
  try {
    data = await (await fetch('/data/open/osm_lines.json')).json();
  } catch {
    return null;
  }
  const ways = data.items.steps ?? [];
  const parts: THREE.BufferGeometry[] = [];
  builtFlights.length = 0;
  for (const w of ways) {
    const layer = parseFloat(w.tags.layer ?? '0'), level = parseFloat(w.tags.level ?? '0');
    if (layer < 0 || level < 0 || layer > 0) continue;
    // always built from the low end up: each tread then stands half a riser above the graded ramp
    // under it (tools/terrain/bake_dtm.py burn_steps), its back edge flush, never buried
    let p = w.p;
    if (p.length < 2) continue;
    if (sampleGrid(p[p.length - 1][0], p[p.length - 1][1]) < sampleGrid(p[0][0], p[0][1])) p = [...p].reverse();
    const L = polyLen(p);
    if (L < 1) continue;
    const h0 = sampleGrid(p[0][0], p[0][1]), h1 = sampleGrid(p[p.length - 1][0], p[p.length - 1][1]);
    const rise = h1 - h0;
    const tagged = parseInt(w.tags.step_count ?? '', 10);
    if (Math.abs(rise) < MIN_RISE && !(tagged > 1)) continue;
    const n = tagged > 1 ? tagged : Math.max(2, Math.round(Math.abs(rise) / STEP_RISE));
    const width = parseFloat(w.tags.width ?? '') || DEFAULT_WIDTH;
    const run = L / n;
    builtFlights.push({ id: w.id, x0: p[0][0], z0: p[0][1], x1: p[p.length - 1][0], z1: p[p.length - 1][1], h0, h1, steps: n });
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) * run;
      const a = along(p, s);
      // tread k is k + 1 risers above the lower end; the last one is level with the top landing
      const top = h0 + (rise * (k + 1)) / n;
      // bottom: below the lowest ground under the tread (no gap on a cross-slope)
      const px = -a.dz, pz = a.dx;
      let g = Infinity;
      for (const [u, v] of [[-run / 2, -width / 2], [-run / 2, width / 2], [run / 2, -width / 2], [run / 2, width / 2]])
        g = Math.min(g, sampleGrid(a.x + a.dx * u + px * v, a.z + a.dz * u + pz * v));
      const bottom = Math.min(g, top) - 0.25;
      const hgt = top - bottom;
      const box = new THREE.BoxGeometry(width, hgt, run + 0.02);
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(a.dx, a.dz));
      m.setPosition(a.x, bottom + hgt / 2, a.z);
      box.applyMatrix4(m);
      parts.push(box.toNonIndexed());
      box.dispose();
    }
  }
  if (!parts.length) return null;
  const geo = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  if (!geo) return null;
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a968d, roughness: 0.88, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrainSteps';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  markNoDrape(mesh);
  mesh.userData.zbDraped = true;
  scene.add(mesh);
  return mesh;
}
