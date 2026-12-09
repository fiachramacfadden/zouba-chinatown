import * as THREE from 'three';
import { ltaBusZoneNear } from './ltaRoadPaint';
import { canvasTex } from './hawkerArt';
import { BUSSTOP, buildBusPoleSign, buildBusShelter, buildBusStopFaces } from './objects/busStopKit';
import { addInstancedLods } from './objects/lod';

// Singapore LTA bus stop: the shelter, totem sign and printed faces are objects/busStopKit.ts
// (three levels of detail, instanced over every stop by finishBusStops); this file places them,
// with the standing pad, the bin, the BUS box, Maxwell's covered link and the colliders.

interface Box { minX: number; maxX: number; minZ: number; maxZ: number; src?: string }

// Static props built by modules that aren't handed the world collider list (Maxwell
// gateways/pavilions/palms, the Smith St canopy columns) queue their boxes here. The
// world builds those modules first, and the first bus stop built moves the queue into
// the shared collider list, which is the same array the movement check reads.
const staticColliderQueue: Box[] = [];
export function queueStaticCollider(x: number, z: number, half: number, src?: string) {
  const b = { minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half, src };
  staticColliderQueue.push(b);
  // The same object ends up in the shared list: collapsing it later removes the collider.
  return b;
}

const STOP_INFO: Record<string, { code: string; name: string; services: string[]; road?: string }> = {
  'Maxwell Station Exit 2': { code: '05049', name: 'Maxwell Stn Exit 2', services: ['61', '80', '145', '166', '197', '961'] },
  'Opposite Hong Lim Comple': { code: '05059', name: 'Opp Hong Lim Cplx', services: ['2', '12', '33', '54', '147', '190'] },
  'Opposite Sri Mariamman T': { code: '05069', name: 'Opp Sri Mariamman Tp', services: ['61', '80', '145', '166', '197', '961'] },
  'Chinatown Station Exit C': { code: '05013', name: 'Chinatown Stn Exit C', services: ['2', '12', '33', '54', '143', '190'] },
  'After Kreta Ayer Road': { code: '05271', name: 'Aft Kreta Ayer Rd', services: ['61', '80', '145', '166', '197'] },
  'New Bridge Centre': { code: '05023', name: 'New Bridge Ctr', services: ['2', '12', '33', '147', '190'] },
  'Opposite Fairfield Metho': { code: '05261', name: 'Opp Fairfield Meth', services: ['80', '145', '961'] },
};

// ---- the stops' shared objects (objects/busStopKit.ts), gathered while the stops are built
const PAD_Y = 0.07;
const stopShelters: THREE.Matrix4[] = [];
const stopSigns: THREE.Matrix4[] = [];
const stopFaces: { x: number; z: number; faces: ReturnType<typeof buildBusStopFaces> }[] = [];
const stopLamps: { x: number; z: number }[] = [];
/** Forget the stops of an earlier build (call before the first buildLtaBusStop of a world build). */
export function resetBusStops() {
  stopShelters.length = stopSigns.length = stopLamps.length = 0;
  for (const f of stopFaces) f.faces.dispose();
  stopFaces.length = 0;
}

/**
 * After every stop is built: the shelters and totem signs as instanced levels of detail, the night
 * hook (diffusers, lit poster and cased sheets, from the game's time of day) and the stop faces'
 * resolution by distance (full size within 25 m, half size beyond 40 m). Returns the light
 * fittings' world positions for the night-light pool.
 */
export function finishBusStops(scene: THREE.Scene): { lamps: { x: number; z: number }[] } {
  const shelter = buildBusShelter(), sign = buildBusPoleSign();
  const name = (p: string, lod: number) => p + (lod === 1 ? '' : 'L' + lod);
  let night: boolean | null = null;
  const cam = new THREE.Vector3();
  const hook = (_r: unknown, _s: unknown, camera: THREE.Camera) => {
    const n = (window as unknown as { __zb?: { timeOfDay?: string } }).__zb?.timeOfDay === 'night';
    if (n !== night) {
      night = n;
      shelter.setNight(n);
      for (const f of stopFaces) f.faces.setNight(n);
    }
    if (camera) {
      cam.setFromMatrixPosition(camera.matrixWorld);
      for (const f of stopFaces) {
        const d = Math.hypot(cam.x - f.x, cam.z - f.z);
        if (d < 25) f.faces.setScale(2);
        else if (d > 40) f.faces.setScale(1);
      }
    }
  };
  const meshes = [
    ...addInstancedLods({ scene, obj: shelter, matrices: stopShelters, name, cell: 12 }),
    ...addInstancedLods({ scene, obj: sign, matrices: stopSigns, name, cell: 12 }),
  ];
  // the far shelter roof is drawn from everywhere in the district: it carries the hook
  const far = meshes.find((m) => m.name === 'busShelterRoofL2') ?? meshes[0];
  if (far) far.onBeforeRender = hook as unknown as THREE.Object3D['onBeforeRender'];
  return { lamps: stopLamps.slice() };
}

export function buildLtaBusStop(
  scene: THREE.Scene,
  colliders: Box[],
  roads: { p: [number, number][]; w: number; k: string }[],
  sx: number,
  sz: number,
  rawName: string
): { x: number; z: number; code: string } {
  if (staticColliderQueue.length) colliders.push(...staticColliderQueue.splice(0));
  const info: { code: string; name: string; services: string[]; road?: string } = STOP_INFO[rawName] ?? { code: '05' + String(Math.abs(Math.round(sx * 7 + sz * 3)) % 1000).padStart(3, '0'), name: rawName, services: ['61', '145', '197'] };

  // snap to the nearest carriageway edge (ignore footpaths and service lanes)
  let best = { d: Infinity, px: sx, pz: sz, dx: 1, dz: 0, w: 8 };
  for (const r of roads) {
    if (r.k === 'pedestrian' || r.k === 'service' || r.k === 'footway') continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [x0, z0] = r.p[i];
      const [x1, z1] = r.p[i + 1];
      const ex = x1 - x0, ez = z1 - z0;
      const L2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((sx - x0) * ex + (sz - z0) * ez) / L2));
      const px = x0 + ex * t, pz = z0 + ez * t;
      const d = Math.abs(Math.hypot(sx - px, sz - pz) - r.w / 2);
      if (d < best.d) {
        const L = Math.sqrt(L2);
        best = { d, px, pz, dx: ex / L, dz: ez / L, w: r.w };
      }
    }
  }
  if (best.d > 12) best = { d: 0, px: sx, pz: sz - 6, dx: 1, dz: 0, w: 8 };
  // unit normal from the road centreline toward the stop
  let nx = -best.dz, nz = best.dx;
  if ((sx - best.px) * nx + (sz - best.pz) * nz < 0) { nx = -nx; nz = -nz; }
  const off = best.w / 2 + 0.28 + 0.6 + 1.25; // kerb + set-back + half the shelter depth to the front edge
  const ox = best.px + nx * off;
  const oz = best.pz + nz * off;
  // local +z points toward the road, local +x along it
  const theta = Math.atan2(-nx, -nz);
  const grp = new THREE.Group();
  grp.position.set(ox, 0.05, oz);
  grp.rotation.y = theta;
  const toWorld = (lx: number, lz: number) => {
    const c = Math.cos(theta), s = Math.sin(theta);
    return { x: ox + lx * c + lz * s, z: oz - lx * s + lz * c };
  };
  const block = (ax: number, az: number, bx: number, bz: number, half = 0.16) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3));
    for (let i = 0; i <= n; i++) {
      const p = toWorld(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
      colliders.push({ minX: p.x - half, maxX: p.x + half, minZ: p.z - half, maxZ: p.z + half });
    }
  };

  const frame = new THREE.MeshStandardMaterial({ color: '#3a3d42', metalness: 0.6, roughness: 0.4 });
  const silver = new THREE.MeshStandardMaterial({ color: '#b8bcc2', metalness: 0.8, roughness: 0.3 });
  const paving = new THREE.MeshStandardMaterial({ color: '#b9b5ad', roughness: 0.85 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
    return m;
  };

  const L = BUSSTOP.L; // shelter length along the road
  // standing pad, flush with the walkable pavement height
  add(new THREE.BoxGeometry(L + 1.6, 0.07, 3.0), paving, 0, 0.035, 0.05);
  // Shelter and totem sign (objects/busStopKit.ts): instanced at three levels of detail for every stop
  // by finishBusStops(); here only their world matrices. The pieces stand on the pad (0.07 m).
  grp.updateMatrixWorld(true);
  const onPad = new THREE.Matrix4().makeTranslation(0, PAD_Y, 0);
  stopShelters.push(grp.matrixWorld.clone().multiply(onPad));
  stopSigns.push(grp.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(BUSSTOP.pole.x, PAD_Y, BUSSTOP.pole.z)));
  // the stop's printed faces (totem sign, name plate, route panels, poster): its own canvases, drawn
  // at half size until the player is close (see finishBusStops)
  const faces = buildBusStopFaces({ code: info.code, name: info.name, services: info.services, road: info.road }, 1);
  faces.group.position.y = PAD_Y;
  grp.add(faces.group);
  stopFaces.push({ x: ox, z: oz, faces });
  for (const lx of BUSSTOP.lamps.x) stopLamps.push(toWorld(lx, BUSSTOP.lamps.z));
  // dustbin
  add(new THREE.CylinderGeometry(0.24, 0.22, 0.9, 14), new THREE.MeshStandardMaterial({ color: '#1f6f45', roughness: 0.5 }), -4.9, 0.45, -0.7);
  add(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), silver, -4.9, 0.93, -0.7);

  // yellow "BUS" box on the carriageway in front of the stop
  const busTex = canvasTex(512, 128, (g) => {
    g.strokeStyle = '#e8b62c';
    g.lineWidth = 8;
    g.strokeRect(6, 6, 500, 116);
    g.fillStyle = '#e8b62c';
    g.font = 'bold 80px Arial';
    g.textAlign = 'center';
    g.fillText('BUS', 256, 94);
  });
  // (where LTA surveyed the bus zone its own box and words are painted instead: ltaRoadPaint.ts)
  const ltaZone = ltaBusZoneNear(ox, oz);
  const busBox = new THREE.Mesh(new THREE.PlaneGeometry(12, 3.0), new THREE.MeshBasicMaterial({ map: busTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  busBox.rotation.x = -Math.PI / 2;
  busBox.position.set(0, 0.01, 1.25 + 0.6 + 0.28 + 1.6);
  if (!ltaZone) grp.add(busBox);

  if (info.code === '05049') {
    // Covered link from the shelter back to Maxwell Exit 2's canopy (the stop sits right
    // in front of the station mouth). Exit 2 mouth edge, as drawn in landmarks.ts:
    const ax = -32.7, az = 21.2, bx = -12.4, bz = -8.8;
    const el = Math.hypot(bx - ax, bz - az);
    const dist = Math.abs(((ox - ax) * (bz - az) - (oz - az) * (bx - ax)) / el);
    let depth = Math.max(2.0, Math.min(8.0, dist - 1.0));
    // stop short of the slip lane behind the island (its kerb comes from the LTA survey)
    const inRoad = (p: { x: number; z: number }) => roads.some((r) => r.k !== 'footway' && r.k !== 'pedestrian' && r.p.some((q, i) => {
      const e = r.p[i + 1]; if (!e) return false;
      const ex = e[0] - q[0], ez = e[1] - q[1], t = Math.max(0, Math.min(1, ((p.x - q[0]) * ex + (p.z - q[1]) * ez) / (ex * ex + ez * ez || 1)));
      return Math.hypot(p.x - q[0] - ex * t, p.z - q[1] - ez * t) < r.w / 2 + 0.4;
    }));
    while (depth > 2.0 && [-L / 2, 0, L / 2].some((px) => inRoad(toWorld(px, -depth + 0.2)))) depth -= 0.25;
    const linkRoof = new THREE.MeshStandardMaterial({ color: '#e9ebec', roughness: 0.6, side: THREE.DoubleSide });
    add(new THREE.BoxGeometry(L + 1.2, 0.18, depth - 1.25 + 0.2), linkRoof, 0, 3.02, -(1.25 + depth) / 2);
    add(new THREE.BoxGeometry(L + 1.2, 0.32, 0.12), frame, 0, 2.95, -depth);
    for (const px of [-L / 2, 0, L / 2]) add(new THREE.BoxGeometry(0.16, 2.95, 0.16), frame, px, 1.47, -depth + 0.2);
    for (const px of [-L / 2, 0, L / 2]) block(px, -depth + 0.2, px, -depth + 0.2, 0.12);
    add(new THREE.BoxGeometry(L + 1.6, 0.07, depth - 1.0), paving, 0, 0.035, -(1.25 + depth) / 2);
    // yellow "PICK UP" bay marking on the carriageway just upstream of the bus box
    const puTex = canvasTex(512, 128, (g) => {
      g.strokeStyle = '#e8b62c';
      g.lineWidth = 8;
      g.strokeRect(6, 6, 500, 116);
      g.fillStyle = '#e8b62c';
      g.font = 'bold 76px Arial';
      g.textAlign = 'center';
      g.fillText('PICK UP', 256, 92);
    });
    const pu = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshBasicMaterial({ map: puTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    pu.rotation.x = -Math.PI / 2;
    pu.position.set(-12.5, 0.01, 1.25 + 0.6 + 0.28 + 1.4);
    if (!ltaZone) grp.add(pu);
  }

  scene.add(grp);

  // collision matching what's drawn: columns, rear panel + ad box, bench, bin, pole
  block(-4.2, -1.25, 4.0, -1.25, 0.12); // columns, screens, poster case
  block(-3.0, -0.95, 0.6, -0.95, 0.2); // the two benches
  block(-4.9, -0.7, -4.9, -0.7, 0.25);
  block(4.95, 0.76, 4.95, 1.44, 0.06); // the totem, 0.74 m wide across the pavement
  return { x: ox, z: oz, code: info.code };
}
