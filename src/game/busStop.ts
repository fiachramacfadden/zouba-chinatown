import { CJK_SANS } from './signs/cjk';
import * as THREE from 'three';
import { ltaBusZoneNear } from './ltaRoadPaint';
import { canvasTex } from './hawkerArt';
import { BUSSTOP, buildBusPoleSign, buildBusShelter, buildBusStopFaces } from './objects/busStopKit';
import type { DetailObject } from './objects/kit';
import { addInstancedLods } from './objects/lod';
import { heroObjectsEnabled, registerNightObject } from './objects/switch';

let sharedShelter: DetailObject | null = null, sharedSign: DetailObject | null = null, nightShared = false;

// Singapore LTA-style bus shelter: flat dark-grey canopy with a translucent panel on
// slim rear columns, perforated-metal bench, rear panel with an advertising lightbox
// at one end, and the pole sign (bus icon, 5-digit stop code, name, service plates).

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

const STOP_INFO: Record<string, { code: string; name: string; services: string[] }> = {
  'Maxwell Station Exit 2': { code: '05049', name: 'Maxwell Stn Exit 2', services: ['61', '80', '145', '166', '197', '961'] },
  'Opposite Hong Lim Comple': { code: '05059', name: 'Opp Hong Lim Cplx', services: ['2', '12', '33', '54', '147', '190'] },
  'Opposite Sri Mariamman T': { code: '05069', name: 'Opp Sri Mariamman Tp', services: ['61', '80', '145', '166', '197', '961'] },
  'Chinatown Station Exit C': { code: '05013', name: 'Chinatown Stn Exit C', services: ['2', '12', '33', '54', '143', '190'] },
  'After Kreta Ayer Road': { code: '05271', name: 'Aft Kreta Ayer Rd', services: ['61', '80', '145', '166', '197'] },
  'New Bridge Centre': { code: '05023', name: 'New Bridge Ctr', services: ['2', '12', '33', '147', '190'] },
  'Opposite Fairfield Metho': { code: '05261', name: 'Opp Fairfield Meth', services: ['80', '145', '961'] },
};

export function buildLtaBusStop(
  scene: THREE.Scene,
  colliders: Box[],
  roads: { p: [number, number][]; w: number; k: string }[],
  sx: number,
  sz: number,
  rawName: string
): { x: number; z: number; code: string } {
  if (staticColliderQueue.length) colliders.push(...staticColliderQueue.splice(0));
  const info = STOP_INFO[rawName] ?? { code: '05' + String(Math.abs(Math.round(sx * 7 + sz * 3)) % 1000).padStart(3, '0'), name: rawName, services: ['61', '145', '197'] };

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
  const translucent = new THREE.MeshStandardMaterial({ color: '#dfe9ef', transparent: true, opacity: 0.55, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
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

  const L = 9.0; // shelter length along the road
  // standing pad, flush with the walkable pavement height
  add(new THREE.BoxGeometry(L + 1.6, 0.07, 3.0), paving, 0, 0.035, 0.05);
  const hero = heroObjectsEnabled();
  if (hero) {
    // ?heroObjects=1: shelter, totem sign and printed faces of objects/busStopKit.ts (three levels, by
    // distance); the pad, the bin, the BUS box, the Maxwell link and the colliders stay as they were
    const W = new THREE.Matrix4().makeRotationY(theta).setPosition(ox, 0.05, oz).multiply(new THREE.Matrix4().makeTranslation(0, 0.07, 0));
    const nm = (_p: string, lod: number) => _p + (lod === 1 ? '' : 'L' + lod);
    const shelter = (sharedShelter ??= buildBusShelter()), sign = (sharedSign ??= buildBusPoleSign());
    addInstancedLods({ scene, obj: shelter, matrices: [W], name: nm, cell: 40 });
    addInstancedLods({ scene, obj: sign, matrices: [W.clone().multiply(new THREE.Matrix4().makeTranslation(BUSSTOP.pole.x, 0, BUSSTOP.pole.z))], name: nm, cell: 40 });
    const faces = buildBusStopFaces({ code: info.code, name: info.name, services: info.services });
    faces.group.position.y = 0.07;
    grp.add(faces.group);
    if (!nightShared) { registerNightObject(shelter); nightShared = true; }
    registerNightObject(faces);
  } else {
    // canopy: dark frame with a translucent centre panel, front edge slightly higher
    add(new THREE.BoxGeometry(L, 0.12, 0.18), frame, 0, 2.95, 1.25);
    add(new THREE.BoxGeometry(L, 0.14, 0.18), frame, 0, 2.8, -1.25);
    for (const ex of [-L / 2, L / 2]) add(new THREE.BoxGeometry(0.12, 0.14, 2.7), frame, ex, 2.875, 0, Math.atan2(0.15, 2.5));
    for (let i = -3; i <= 3; i += 1.5) add(new THREE.BoxGeometry(0.06, 0.08, 2.6), frame, i, 2.86, 0, Math.atan2(0.15, 2.5));
    add(new THREE.BoxGeometry(L - 0.2, 0.03, 2.4), translucent, 0, 2.89, 0, Math.atan2(0.15, 2.5));
    // slim rear columns (the roof cantilevers forward)
    const colX = [-3.9, -1.3, 1.3, 3.9];
    for (const cx of colX) add(new THREE.BoxGeometry(0.12, 2.8, 0.12), frame, cx, 1.4, -1.25);
    // rear perforated panels
    const perfTex = canvasTex(128, 128, (g) => {
      g.fillStyle = '#9aa0a6';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#2a2d31';
      for (let y = 4; y < 128; y += 8) for (let x = (y / 8) % 2 ? 8 : 4; x < 128; x += 8) { g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill(); }
    });
    perfTex.repeat.set(6, 2);
    const perf = new THREE.MeshStandardMaterial({ map: perfTex, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide });
    add(new THREE.BoxGeometry(6.4, 1.9, 0.03), perf, -0.6, 1.25, -1.28);
    // advertising lightbox at the downstream end (double-sided, lit)
    // public-service poster (tray-return / table-cleanliness notice), no invented brands
    const adTex = canvasTex(256, 384, (g) => {
      g.fillStyle = '#f4f6f2';
      g.fillRect(0, 0, 256, 384);
      g.fillStyle = '#0d6b4a';
      g.fillRect(0, 0, 256, 96);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = 'bold 26px "Helvetica Neue", Arial, sans-serif';
      g.fillText('Return your tray', 128, 42);
      g.font = '18px "Helvetica Neue", Arial, sans-serif';
      g.fillText('Keep our tables clean', 128, 74);
      // tray with bowl and cup, flat pictogram
      g.fillStyle = '#1f73b7';
      g.fillRect(48, 214, 160, 16);
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#1b2a36';
      g.lineWidth = 4;
      g.beginPath(); g.arc(104, 196, 30, 0, Math.PI); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(74, 196); g.lineTo(134, 196); g.stroke();
      g.fillRect(150, 160, 34, 50); g.strokeRect(150, 160, 34, 50);
      // arrow to a rack
      g.strokeStyle = '#0d6b4a'; g.lineWidth = 8;
      g.beginPath(); g.moveTo(128, 246); g.lineTo(128, 286); g.stroke();
      g.fillStyle = '#0d6b4a';
      g.beginPath(); g.moveTo(112, 282); g.lineTo(144, 282); g.lineTo(128, 300); g.fill();
      g.fillStyle = '#1b2a36';
      g.font = `bold 22px ${CJK_SANS}`;
      g.fillText('请归还托盘', 128, 332);
      g.font = '13px "Helvetica Neue", Arial, sans-serif';
      g.fillText('Kembalikan dulang anda', 128, 356);
      g.fillText('உங்கள் தட்டை திருப்பி வைக்கவும்', 128, 374);
    });
    add(new THREE.BoxGeometry(1.25, 1.9, 0.14), frame, 3.35, 1.25, -1.25);
    const adMat = new THREE.MeshBasicMaterial({ map: adTex });
    add(new THREE.PlaneGeometry(1.1, 1.75), adMat, 3.35, 1.25, -1.17);
    add(new THREE.PlaneGeometry(1.1, 1.75), adMat, 3.35, 1.25, -1.33, 0, Math.PI);
    // route information panel on the rear wall
    const infoTex = canvasTex(256, 192, (g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 256, 192);
      g.fillStyle = '#1f2a44';
      g.fillRect(0, 0, 256, 30);
      g.fillStyle = '#fff';
      g.font = 'bold 15px Arial';
      g.fillText(`${info.code}  ${info.name}`, 8, 21);
      info.services.forEach((s, i) => {
        g.fillStyle = '#1f2a44';
        g.fillRect(8, 38 + i * 25, 40, 20);
        g.fillStyle = '#fff';
        g.font = 'bold 14px Arial';
        g.fillText(s, 14, 53 + i * 25);
        g.fillStyle = '#333';
        g.font = '11px Arial';
        g.fillText('Chinatown · Outram · Tanjong Pagar', 56, 52 + i * 25);
      });
    });
    add(new THREE.PlaneGeometry(1.0, 0.75), new THREE.MeshBasicMaterial({ map: infoTex }), -3.2, 1.55, -1.25);
    // perforated metal bench with armrest dividers
    add(new THREE.BoxGeometry(3.6, 0.05, 0.45), perf, -1.2, 0.46, -0.95);
    for (const lx of [-2.9, -1.2, 0.5]) {
      add(new THREE.BoxGeometry(0.05, 0.44, 0.38), silver, lx, 0.22, -0.95);
      add(new THREE.BoxGeometry(0.04, 0.2, 0.3), silver, lx, 0.58, -0.95);
    }
  }
  // dustbin
  add(new THREE.CylinderGeometry(0.24, 0.22, 0.9, 14), new THREE.MeshStandardMaterial({ color: '#1f6f45', roughness: 0.5 }), -4.9, 0.45, -0.7);
  add(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), silver, -4.9, 0.93, -0.7);

  if (!hero) {
    // pole sign at the head of the stop, near the kerb
    const plateCount = info.services.length;
    const signTex = canvasTex(256, 256 + plateCount * 56, (g) => {
      const H = 256 + plateCount * 56;
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 256, H);
      g.fillStyle = '#1f2a44';
      g.fillRect(0, 0, 256, 96);
      // bus pictogram
      g.fillStyle = '#ffffff';
      g.fillRect(70, 18, 116, 56);
      g.fillStyle = '#1f2a44';
      g.fillRect(80, 26, 44, 22);
      g.fillRect(132, 26, 44, 22);
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(92, 78, 9, 0, Math.PI * 2); g.arc(164, 78, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1f2a44';
      g.textAlign = 'center';
      g.font = 'bold 56px Arial';
      g.fillText(info.code, 128, 160);
      g.font = 'bold 24px Arial';
      g.fillText(info.name, 128, 205, 240);
      info.services.forEach((s, i) => {
        g.fillStyle = '#20242a';
        g.fillRect(28, 236 + i * 56, 200, 46);
        g.fillStyle = '#ffffff';
        g.font = 'bold 36px Arial';
        g.fillText(s, 128, 272 + i * 56);
      });
    });
    const flagH = (256 + plateCount * 56) / 256 * 0.55;
    add(new THREE.CylinderGeometry(0.04, 0.045, 3.3, 10), silver, 4.95, 1.65, 1.1);
    add(new THREE.BoxGeometry(0.56, flagH + 0.04, 0.04), frame, 4.95, 3.2 - flagH / 2, 1.1);
    const flag = new THREE.MeshBasicMaterial({ map: signTex });
    add(new THREE.PlaneGeometry(0.55, flagH), flag, 4.95, 3.2 - flagH / 2, 1.125);
    add(new THREE.PlaneGeometry(0.55, flagH), flag, 4.95, 3.2 - flagH / 2, 1.075, 0, Math.PI);
  }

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
  block(-4.2, -1.25, 4.0, -1.25, 0.12);
  block(-3.0, -0.95, 0.6, -0.95, 0.2);
  block(-4.9, -0.7, -4.9, -0.7, 0.25);
  // the hero totem is 0.74 m wide across the pavement (docs/objects/notes/busStop.md)
  if (hero) block(4.95, 0.76, 4.95, 1.44, 0.06);
  else block(4.95, 1.1, 4.95, 1.1, 0.08);
  return { x: ox, z: oz, code: info.code };
}
