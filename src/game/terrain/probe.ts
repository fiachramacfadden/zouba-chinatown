// In-browser terrain probe (window.__zbTerrain, installed once the world is draped). Used by
// tests/terrain_check.mjs on a GPU machine; handy from the console too:
//   __zbTerrain.heightAt(x, z)  __zbTerrain.liftAt(x, z)  __zbTerrain.probe(120)
// probe(r) checks, within r metres of the player:
//   - the drawn footpath ground (ray cast down onto the draped ground mesh) against the floor feet
//     use (getWalkableFloorY), outside building plots;
//   - every ground follower (traffic, parked cars, cops): its body origin against the ground;
//   - the player's feet against getWalkableFloorY;
//   - small static props draped rigidly: the bottom of their bounds against the ground under them.
// Anything off by more than 5 cm is listed (floating > 0, buried < 0).
import * as THREE from 'three';
import { heightAt, normalAt, sampleGrid, terrainActive } from './heightfield';
import { liftAt } from './drape';
import { plotIndexAt } from './plots';
import { followerCount } from './follow';
import { builtFlights } from './steps';

const TOL = 0.05;

interface Hit {
  kind: string;
  name: string;
  x: number;
  z: number;
  off: number;
}

export function installTerrainProbe(scene: THREE.Scene, stats: unknown, getFloor: (x: number, z: number) => number, player: () => THREE.Vector3 | null) {
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const probe = (r = 120) => {
    const out: Hit[] = [];
    const p = player() ?? new THREE.Vector3();
    let ground: THREE.Mesh | null = null;
    scene.traverse((o) => { if (!ground && o.userData.zbGroundPlane && (o as THREE.Mesh).isMesh) ground = o as THREE.Mesh; });
    // 1. drawn ground vs walkable floor
    let groundChecked = 0;
    if (ground) {
      for (let k = 0; k < 400; k++) {
        const a = (k * 2.399963) % (Math.PI * 2), d = Math.sqrt((k + 0.5) / 400) * r;
        const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
        if (plotIndexAt(x, z) >= 0) continue;
        ray.set(new THREE.Vector3(x, 500, z), down);
        const h = ray.intersectObject(ground, false)[0];
        if (!h) continue;
        groundChecked++;
        // the paving top sits PAVE_Y (0.135) above the ground; footpath feet at 0.12 above it
        const off = h.point.y - 0.135 - liftAt(x, z);
        if (Math.abs(off) > TOL) out.push({ kind: 'ground', name: 'footpath plane', x, z, off });
      }
    }
    // 2. followers and other dynamic actors at the top level
    let actors = 0;
    for (const o of scene.children) {
      const st = o.userData.zbFollow;
      if (!st || !o.visible || o.position.distanceTo(p) > r || o.userData.zbDriven) continue;
      actors++;
      // owners place vehicles at 0.04 and people at 0.06 / 0.12 above a flat street
      const flatOff = st.tilt ? 0.04 : 0.12;
      const g = st.tilt ? heightAt(o.position.x, o.position.z) : liftAt(o.position.x, o.position.z);
      const off = o.position.y - flatOff - g;
      if (Math.abs(off) > 0.15) out.push({ kind: st.tilt ? 'vehicle' : 'walker', name: o.name || o.type, x: o.position.x, z: o.position.z, off });
    }
    // 3. the player
    const pf = p.y - getFloor(p.x, p.z);
    if (Math.abs(pf) > TOL) out.push({ kind: 'player', name: 'player', x: p.x, z: p.z, off: pf });
    // 4. small static props draped rigidly
    const box = new THREE.Box3();
    let props = 0;
    scene.traverse((o) => {
      if (!o.userData.zbDraped || o.userData.zbNoDrape || (o as THREE.InstancedMesh).isInstancedMesh) return;
      if (!(o as THREE.Mesh).isMesh && !(o as THREE.Group).isGroup) return;
      box.setFromObject(o);
      if (box.isEmpty()) return;
      const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z, sy = box.max.y - box.min.y;
      if (Math.max(sx, sz) > 6 || sy < 0.3) return;
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
      if (Math.hypot(cx - p.x, cz - p.z) > r) return;
      props++;
      let g = liftAt(cx, cz);
      if (sx > 0.4 || sz > 0.4) for (const [x, z] of [[box.min.x, box.min.z], [box.max.x, box.min.z], [box.min.x, box.max.z], [box.max.x, box.max.z]]) g = Math.min(g, liftAt(x, z));
      // props were authored on the paving (0.135) or the road (0): float = bottom above the higher
      const off = box.min.y - g;
      if (off > 0.135 + TOL || off < -0.5) out.push({ kind: 'prop', name: o.name || o.type, x: cx, z: cz, off });
    });
    out.sort((a, b) => Math.abs(b.off) - Math.abs(a.off));
    return {
      active: terrainActive(),
      checked: { ground: groundChecked, actors, props },
      followers: followerCount(),
      flights: builtFlights.length,
      problems: out.length,
      worst: out.slice(0, 40).map((h) => ({ ...h, x: +h.x.toFixed(1), z: +h.z.toFixed(1), off: +h.off.toFixed(3) })),
    };
  };
  (window as unknown as { __zbTerrain: unknown }).__zbTerrain = { stats, heightAt, liftAt, normalAt, sampleGrid, probe, flights: builtFlights };
}
