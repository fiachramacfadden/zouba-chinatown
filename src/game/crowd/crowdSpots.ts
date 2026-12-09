// Where the crowd stops (switch heroCrowd): stall fronts on Pagoda St, shop fronts, takeaway counters, shop doors and
// five-foot-way stools, from the game's own surveyed records (shopfrontData.ts REAL_SHOPFRONTS, the Pagoda St stall
// bays built by greenery.ts). Also the stools themselves: moulded plastic kopitiam stools as real geometry, one
// instanced mesh for the lot.
import * as THREE from 'three';
import { REAL_SHOPFRONTS } from '../shopfrontData';
import { rng } from './crowdPlan';
import type { CrowdSpot } from './crowdDirector';

const BROWSE = /retail|souvenir|bak kwa|medical hall|tea|provision|jeweller|tailor|convenience|bakery|hardware/;
const QUEUE = /bakery|bak kwa|cafe|eatery|eating house|convenience/;
const SIT = /eating house|cafe|restaurant|provision|medical hall|retail|hardware|tea/;
const KEEPER = /retail|souvenir|bak kwa|medical hall|tea|provision|jeweller|tailor|hardware|restaurant|eating house/;

export interface StallFront { x: number; z: number; fx: number; fz: number }

export function crowdSpots(stalls: StallFront[], blocked: (x: number, z: number, r: number) => boolean): { spots: CrowdSpot[]; stools: { x: number; z: number; yaw: number; colour: string }[] } {
  const spots: CrowdSpot[] = [];
  const stools: { x: number; z: number; yaw: number; colour: string }[] = [];
  const ok = (x: number, z: number, r = 0.3) => !blocked(x, z, r);
  // Pagoda St stall bays: 2.9 x 2.3 m, centre and the front's outward normal. The tiered racks stand on the paving
  // up to about 1.6 m out from the centre (greenery.ts); shoppers stand at arm's length from the racks, 2.2 m out, where they are
  // seen from the street (as in Pagoda 2025 (01) at the gift-shop racks)
  stalls.forEach((s) => {
    const l = Math.hypot(s.fx, s.fz) || 1;
    const fx = s.fx / l, fz = s.fz / l;
    for (const along of [-0.8, 0.8]) {
      const x = s.x + fx * 2.2 - fz * along, z = s.z + fz * 2.2 + fx * along;
      if (ok(x, z)) spots.push({ x, z, yaw: Math.atan2(-fx, -fz), kind: 'browse' });
    }
  });
  REAL_SHOPFRONTS.forEach((u, i) => {
    if (u.front === 'door' || u.kind === 'closed' || u.kind === 'to let') return;
    const r = rng(i * 131 + 7);
    const out = Math.atan2(u.nx, u.nz), inn = Math.atan2(-u.nx, -u.nz);
    // along the front (unit tangent)
    const tx = -u.nz, tz = u.nx;
    if (BROWSE.test(u.kind)) {
      const x = u.x + u.nx * 0.9, z = u.z + u.nz * 0.9;
      if (ok(x, z)) spots.push({ x, z, yaw: inn, kind: QUEUE.test(u.kind) && r() < 0.5 ? 'queue' : 'browse' });
    } else if (QUEUE.test(u.kind) && r() < 0.4) {
      const x = u.x + u.nx * 0.9, z = u.z + u.nz * 0.9;
      if (ok(x, z)) spots.push({ x, z, yaw: inn, kind: 'queue' });
    }
    if (KEEPER.test(u.kind) && r() < 0.45) {
      const x = u.x + u.nx * 0.45 + tx * 0.6, z = u.z + u.nz * 0.45 + tz * 0.6;
      if (ok(x, z)) spots.push({ x, z, yaw: out + (r() - 0.5) * 0.8, kind: 'keeper' });
    }
    if (SIT.test(u.kind) && r() < 0.35) {
      const side = r() < 0.5 ? -1 : 1;
      const x = u.x + u.nx * 0.55 + tx * side * 1.3, z = u.z + u.nz * 0.55 + tz * side * 1.3;
      if (ok(x, z, 0.35)) {
        // facing the street, turned a little along the five-foot way
        const yaw = out + side * (0.3 + r() * 0.5);
        spots.push({ x, z, yaw, kind: 'sit' });
        stools.push({ x, z, yaw, colour: (['#b3262d', '#1f4f99', '#2f7d4a', '#e9e5dc', '#b3262d', '#1f4f99'] as const)[Math.floor(r() * 6)] });
      }
    }
  });
  // restaurant terrace seats laid out by a street's own dressing (pagoda2026.ts): every seat a sit spot with a stool
  const terrace = (globalThis as unknown as { __terraceSeats?: { x: number; z: number; yaw: number }[] }).__terraceSeats ?? [];
  terrace.forEach((t, i) => {
    spots.push({ x: t.x, z: t.z, yaw: t.yaw, kind: 'sit', diner: true });
    stools.push({ x: t.x, z: t.z, yaw: t.yaw, colour: i % 3 === 0 ? '#e9e5dc' : '#b3262d' });
  });
  // standing spots a street's own dressing lays out (pagoda2026.ts: the terrace balustrade, booths, kerb racks)
  const front = (globalThis as unknown as { __browseSpots?: { x: number; z: number; yaw: number }[] }).__browseSpots ?? [];
  for (const t of front) if (ok(t.x, t.z, 0.25)) spots.push({ x: t.x, z: t.z, yaw: t.yaw, kind: 'browse' });
  return { spots, stools };
}

/**
 * Moulded plastic stool (kopitiam pattern): 0.30 m round seat with a turned-down rim and a finger hole, four
 * splayed legs of channel section joined by a ring 0.12 m up. 0.45 m tall. About 900 triangles.
 */
export function stoolGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const H = 0.45;
  // seat: slightly dished top, rounded edge, 3 cm skirt, open underneath
  const prof: THREE.Vector2[] = [
    new THREE.Vector2(0.0, H - 0.004), new THREE.Vector2(0.05, H - 0.006), new THREE.Vector2(0.11, H - 0.004),
    new THREE.Vector2(0.142, H), new THREE.Vector2(0.152, H - 0.008), new THREE.Vector2(0.155, H - 0.03),
    new THREE.Vector2(0.147, H - 0.034), new THREE.Vector2(0.146, H - 0.012), new THREE.Vector2(0.12, H - 0.016),
  ];
  parts.push(new THREE.LatheGeometry(prof, 28));
  // legs: tapered, splayed, a channel (two thin walls) each
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const top = new THREE.Vector3(Math.cos(a) * 0.105, H - 0.02, Math.sin(a) * 0.105);
    const bot = new THREE.Vector3(Math.cos(a) * 0.175, 0.0, Math.sin(a) * 0.175);
    const len = top.distanceTo(bot);
    const leg = new THREE.CylinderGeometry(0.016, 0.022, len, 8, 1, true);
    const foot = new THREE.CylinderGeometry(0.024, 0.024, 0.012, 8).translate(0, -len / 2 + 0.006, 0);
    const g = mergeSimple([leg, foot]);
    const mid = top.clone().add(bot).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize());
    g.applyQuaternion(q);
    g.translate(mid.x, mid.y, mid.z);
    parts.push(g);
  }
  // stretcher ring
  const ring = new THREE.TorusGeometry(0.158, 0.009, 6, 28).rotateX(Math.PI / 2).translate(0, 0.12, 0);
  parts.push(ring);
  return mergeSimple(parts);
}

function mergeSimple(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  for (const g0 of gs) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    g.computeVertexNormals();
    pos.push(...(g.attributes.position.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

/** Every stool as one instanced mesh, coloured per instance. */
export function buildStools(stools: { x: number; z: number; yaw: number; colour: string }[], floorY: (x: number, z: number) => number): THREE.InstancedMesh | null {
  if (!stools.length) return null;
  const geo = stoolGeometry();
  // moulded polypropylene: satin, a little scuffed
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.48, metalness: 0 });
  const m = new THREE.InstancedMesh(geo, mat, stools.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  stools.forEach((s, i) => {
    M.compose(new THREE.Vector3(s.x, floorY(s.x, s.z), s.z), q.setFromAxisAngle(up, s.yaw), new THREE.Vector3(1, 1, 1));
    m.setMatrixAt(i, M);
    m.setColorAt(i, c.set(s.colour));
  });
  m.castShadow = true;
  m.receiveShadow = true;
  m.name = 'crowdStools';
  m.computeBoundingSphere();
  return m;
}
