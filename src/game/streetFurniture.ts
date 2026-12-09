import { buildLitterBin } from './objects/litterBin';
import { addInstancedLods } from './objects/lod';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { RoadLike } from './streetscape';
import { queueStaticCollider } from './busStop';

// Kerbside street furniture seen along every Chinatown road on Street View:
//  - NEA green litter bins (rounded body, domed lid with two flap openings)
//  - SCDF fire hydrants (red pillar, chrome caps)
//  - steel bollards at the kerb by crossings and junction corners
// Each type is one vertex-coloured instanced mesh, plus one instanced soft contact-shadow decal.

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function tinted(g: THREE.BufferGeometry, color: string, ao = 1): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color);
  const pos = n.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // fake AO: darker toward the ground
    const k = ao < 1 ? THREE.MathUtils.lerp(ao, 1, Math.min(1, pos.getY(i) / 0.5)) : 1;
    col[i * 3] = c.r * k;
    col[i * 3 + 1] = c.g * k;
    col[i * 3 + 2] = c.b * k;
  }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (n.attributes.uv) n.deleteAttribute('uv');
  return n;
}

function litterBin(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const body = new RoundedBoxGeometry(0.5, 0.82, 0.42, 3, 0.07);
  body.translate(0, 0.43, 0);
  parts.push(tinted(body, '#2d6a3c', 0.55));
  const lid = new THREE.CylinderGeometry(0.21, 0.21, 0.5, 16, 1, false, 0, Math.PI);
  lid.rotateZ(Math.PI / 2);
  lid.rotateX(Math.PI / 2);
  lid.scale(1, 0.55, 1);
  lid.translate(0, 0.84, 0);
  parts.push(tinted(lid, '#2a6238'));
  // dark flap openings front and back
  for (const s of [-1, 1]) {
    const slot = new THREE.BoxGeometry(0.3, 0.1, 0.02);
    slot.translate(0, 0.86, s * 0.2);
    parts.push(tinted(slot, '#111512'));
  }
  // white NEA label band
  const band = new THREE.BoxGeometry(0.34, 0.08, 0.425);
  band.translate(0, 0.62, 0);
  parts.push(tinted(band, '#e8ece6'));
  // grey plinth
  const base = new THREE.BoxGeometry(0.44, 0.04, 0.36);
  base.translate(0, 0.02, 0);
  parts.push(tinted(base, '#4a4c4a'));
  return mergeGeometries(parts, false)!;
}

function hydrant(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const red = '#a3362c'; // faded SCDF red
  const flange = new THREE.CylinderGeometry(0.15, 0.17, 0.08, 14);
  flange.translate(0, 0.04, 0);
  parts.push(tinted(flange, '#7d1a15'));
  const body = new THREE.CylinderGeometry(0.11, 0.12, 0.62, 14);
  body.translate(0, 0.39, 0);
  parts.push(tinted(body, red, 0.6));
  const dome = new THREE.SphereGeometry(0.115, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.translate(0, 0.7, 0);
  parts.push(tinted(dome, red));
  const nut = new THREE.CylinderGeometry(0.03, 0.035, 0.06, 5);
  nut.translate(0, 0.83, 0);
  parts.push(tinted(nut, '#c9c9c4'));
  for (const a of [0, Math.PI]) {
    const out = new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12);
    out.rotateZ(Math.PI / 2);
    out.translate(0.15, 0.5, 0);
    out.rotateY(a);
    parts.push(tinted(out, red));
    const cap = new THREE.CylinderGeometry(0.065, 0.065, 0.04, 6);
    cap.rotateZ(Math.PI / 2);
    cap.translate(0.22, 0.5, 0);
    cap.rotateY(a);
    parts.push(tinted(cap, '#c8c8c2'));
  }
  return mergeGeometries(parts, false)!;
}

function bollard(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const post = new THREE.CylinderGeometry(0.075, 0.08, 0.85, 14);
  post.translate(0, 0.425, 0);
  parts.push(tinted(post, '#8e9398', 0.6));
  const top = new THREE.SphereGeometry(0.075, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  top.translate(0, 0.85, 0);
  parts.push(tinted(top, '#9aa0a5'));
  // reflective band
  const band = new THREE.CylinderGeometry(0.078, 0.078, 0.06, 14, 1, true);
  band.translate(0, 0.72, 0);
  parts.push(tinted(band, '#d7dadc'));
  return mergeGeometries(parts, false)!;
}

/** Bike-share bicycle (the white/blue fleet parked loose on Chinatown footpaths): step-through
 *  frame, blue rims, black tyres, front basket, kickstand. Built along +z, origin at the ground. */
function shareBike(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const R = 0.33, WB = 0.54;
  const tube = (a: [number, number, number], b: [number, number, number], r: number, col: string) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const l = va.distanceTo(vb);
    const g = new THREE.CylinderGeometry(r, r, l, 6, 1);
    g.translate(0, l / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()));
    g.translate(...a);
    parts.push(tinted(g, col));
  };
  for (const zc of [-WB, WB]) {
    const tyre = new THREE.TorusGeometry(R - 0.025, 0.025, 6, 20);
    tyre.rotateY(Math.PI / 2);
    tyre.translate(0, R, zc);
    parts.push(tinted(tyre, '#161616'));
    const rim = new THREE.CylinderGeometry(R - 0.05, R - 0.05, 0.03, 18, 1);
    rim.rotateZ(Math.PI / 2);
    rim.translate(0, R, zc);
    parts.push(tinted(rim, '#2f5fa8')); // solid blue wheel covers
  }
  const W = '#e9ecee', B = '#2f5fa8', K = '#1c1d1f';
  const bb: [number, number, number] = [0, R - 0.02, -0.04];
  const head: [number, number, number] = [0, R + 0.48, 0.38];
  tube(bb, [0, R + 0.12, 0.3], 0.03, W); // low step-through down tube
  tube([0, R + 0.12, 0.3], head, 0.03, W);
  tube(bb, [0, R + 0.5, -0.17], 0.028, W); // seat tube
  for (const x of [-0.05, 0.05]) {
    tube([x, R, -WB], bb, 0.012, W);
    tube([x, R, -WB], [0, R + 0.42, -0.15], 0.012, W);
    tube([x, R, WB], [0, R + 0.4, 0.4], 0.016, B); // fork
  }
  tube([0, R + 0.5, -0.17], [0, R + 0.62, -0.2], 0.016, K); // seat post
  const saddle = new THREE.BoxGeometry(0.15, 0.07, 0.27);
  saddle.translate(0, R + 0.66, -0.21);
  parts.push(tinted(saddle, K));
  tube(head, [0, R + 0.66, 0.34], 0.018, K); // stem
  tube([-0.3, R + 0.68, 0.32], [0.3, R + 0.68, 0.32], 0.012, K); // bars
  // front basket on the head tube
  const bk = new THREE.BoxGeometry(0.34, 0.2, 0.26);
  bk.translate(0, R + 0.48, 0.6);
  parts.push(tinted(bk, '#202224'));
  const lock = new THREE.BoxGeometry(0.1, 0.12, 0.16);
  lock.translate(0, R + 0.32, -0.46);
  parts.push(tinted(lock, B)); // rear wheel smart lock
  tube([0, R - 0.02, -0.1], [0.18, 0.0, -0.22], 0.01, K); // kickstand
  const g = mergeGeometries(parts, false)!;
  // stood on its kickstand
  g.rotateZ(0.09);
  return g;
}

/** green traffic-island railing: two rails on posts, close vertical bars (~0.9 m) */
function islandRailing(pts: [number, number][], out: THREE.BufferGeometry[], y0: number) {
  const H = 0.9, col = '#2c5e37';
  const put = (w: number, h: number, d: number, x: number, y: number, z: number, yaw: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateY(yaw);
    g.translate(x, y, z);
    out.push(tinted(g, col));
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 0.3) continue;
    const yaw = Math.atan2(bx - ax, bz - az);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    put(0.05, 0.035, l + 0.03, mx, y0 + H, mz, yaw);
    put(0.035, 0.03, l, mx, y0 + 0.12, mz, yaw);
    put(0.06, H + 0.02, 0.06, ax, y0 + (H + 0.02) / 2, az, yaw);
    const n = Math.max(1, Math.round(l / 0.13));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      put(0.016, H - 0.12, 0.016, ax + (bx - ax) * t, y0 + 0.12 + (H - 0.12) / 2, az + (bz - az) * t, yaw);
    }
  }
  const [lx, lz] = pts[pts.length - 1];
  put(0.06, H + 0.02, 0.06, lx, y0 + (H + 0.02) / 2, lz, 0);
}

/**
 * Planted traffic islands that carry the low green railing on Street View (pano
 * wEYk1F1YjzgIU3zEjPZ6EA, 2024-06: the South Bridge Rd island before the Jinrikisha junction;
 * gk0PQTktfqkLXa7wdtGTTQ, 2024-06: the island at the Spring St end).
 * Centre of the island; the railing follows its outline ~1.9 m in from the kerb, behind the kerbside bed.
 */
const RAILED_ISLANDS: [number, number][] = [[42, -47.6], [24.7, -29.8]];
/** bike-share bicycles parked by the Jinrikisha Station corner (pano HGqeusiaZEENrr7D_PYqog) */
const SHARE_BIKES: { x: number; z: number; yaw: number }[] = [{ x: 56.2, z: -67.3, yaw: Math.atan2(-0.23, 0.97) }];

function contactShadowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function walk(p: [number, number][], step: number, start: number) {
  const out: { x: number; z: number; tx: number; tz: number }[] = [];
  let carry = start;
  for (let i = 0; i < p.length - 1; i++) {
    const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1];
    const l = Math.hypot(dx, dz);
    if (l < 1e-3) continue;
    let s = carry;
    for (; s <= l; s += step) out.push({ x: p[i][0] + (dx * s) / l, z: p[i][1] + (dz * s) / l, tx: dx / l, tz: dz / l });
    carry = s - l;
  }
  return out;
}

export function buildStreetFurniture(
  scene: THREE.Scene,
  roads: RoadLike[],
  onCarriageway: (x: number, z: number) => boolean,
  isInsideBuilding: (x: number, z: number) => boolean,
  footY: number,
  radius = 420,
  busStops: [number, number][] = [],
  /** guessed corner bollards off when the surveyed LTA bollards are placed instead */
  cornerBollards = true
) {
  type P = { x: number; z: number; yaw: number };
  const bins: P[] = [], hyd: P[] = [], bol: P[] = [];
  const taken: [number, number][] = [];
  const free = (x: number, z: number, r: number) => !taken.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < r * r);
  const car = roads.filter((r) => r.k !== 'pedestrian' && r.k !== 'service' && r.p.length >= 2);
  for (const r of car) {
    const major = r.k === 'primary' || r.k === 'secondary' || r.k === 'tertiary';
    for (const side of [-1, 1]) {
      const pts = walk(r.p, major ? 23 : 31, 7 + side * 3);
      pts.forEach((s, i) => {
        if (Math.hypot(s.x, s.z) > radius) return;
        const nx = -s.tz * side, nz = s.tx * side;
        const off = r.w / 2 + 0.75; // ~0.5 m behind the kerb face
        const x = s.x + nx * off, z = s.z + nz * off;
        // on the footpath, with paving behind (not a five-foot way or a wall), clear of junctions
        if (onCarriageway(x, z) || onCarriageway(x - nx * 0.35, z - nz * 0.35) === false && onCarriageway(x - nx * 1.2, z - nz * 1.2) === false) return;
        if (isInsideBuilding(x, z) || isInsideBuilding(x + nx * 1.0, z + nz * 1.0)) return;
        // not out on a median or traffic island (carriageway again just beyond): with the kerb-fitted
        // widths the island between Maxwell Rd's carriageways got a hydrant in its flower bed
        for (let d = 2; d <= 9; d++) if (onCarriageway(x + nx * d, z + nz * d)) return;
        for (const k of [4, -4]) if (onCarriageway(x + s.tx * k, z + s.tz * k)) return;
        if (!free(x, z, 3)) return;
        // bus bays are indented carriageway that the road mask doesn't know about
        if (busStops.some(([bx, bz]) => (bx - x) ** 2 + (bz - z) ** 2 < 16 * 16)) return;
        const yaw = Math.atan2(nx, nz);
        const h = hash(x * 0.31 + z * 0.77 + i);
        if (i % 4 === 1 && major) {
          hyd.push({ x, z, yaw });
        } else if (h < 0.6) {
          bins.push({ x, z, yaw });
          // corner bollards where the footpath meets a side road just ahead
          if (cornerBollards) for (const k of [6, -6]) {
            if (onCarriageway(x + s.tx * k, z + s.tz * k) && !onCarriageway(x + s.tx * (k * 0.6), z + s.tz * (k * 0.6))) {
              for (let b = 0; b < 3; b++) {
                const bx = x + s.tx * k * (0.55 + b * 0.09) - nx * 0.05, bz = z + s.tz * k * (0.55 + b * 0.09) - nz * 0.05;
                if (!onCarriageway(bx, bz) && free(bx, bz, 0.8)) bol.push({ x: bx, z: bz, yaw: 0 });
              }
            }
          }
        } else return;
        taken.push([x, z]);
      });
    }
  }
  // island railings: radial scan of the island outline, inset from the kerb
  const railG: THREE.BufferGeometry[] = [];
  for (const [cx, cz] of RAILED_ISLANDS) {
    const ring: ([number, number] | null)[] = [];
    const N = 120;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
      let r = 0;
      while (r < 40 && !onCarriageway(cx + ux * r, cz + uz * r)) r += 0.1;
      // open sides (no carriageway close by) and building edges get no railing
      if (r >= 40 || r < 2.8 || isInsideBuilding(cx + ux * (r - 1.9), cz + uz * (r - 1.9))) ring.push(null);
      else ring.push([cx + ux * (r - 1.9), cz + uz * (r - 1.9)]);
    }
    // split into runs, break at sharp radius jumps (nose tips) and leave the path gaps
    let run: [number, number][] = [];
    const flush = () => {
      if (run.length >= 3) islandRailing(run, railG, footY);
      run = [];
    };
    for (let k = 0; k <= N; k++) {
      const p = ring[k % N];
      if (!p) { flush(); continue; }
      const q = run[run.length - 1];
      if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) > 2.5) flush();
      run.push(p);
    }
    flush();
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.15 });
  if (railG.length) {
    const rm = new THREE.Mesh(mergeGeometries(railG, false)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }));
    rm.name = 'islandRailings';
    rm.castShadow = true;
    rm.receiveShadow = true;
    scene.add(rm);
  }
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.7 });
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, list: P[], name: string) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((p, i) => {
      q.setFromAxisAngle(up, p.yaw);
      im.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, footY, p.z), q, one));
    });
    im.castShadow = true;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    im.name = name;
    scene.add(im);
  };
  // litter bins at three levels of detail (objects/litterBin.ts); the street level keeps the mesh name
  addInstancedLods({
    scene,
    obj: buildLitterBin(),
    matrices: bins.map((p) => new THREE.Matrix4().compose(new THREE.Vector3(p.x, footY, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.yaw), one)),
    name: (_p, lod) => 'litterBins' + (lod === 1 ? '' : 'L' + lod),
  });
  // hydrants: matte, sun-faded paint, ~0.75 m tall
  const hydMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
  const hg = hydrant();
  hg.scale(0.88, 0.88, 0.88);
  inst(hg, hydMat, hyd, 'fireHydrants');
  inst(bollard(), steel, bol, 'kerbBollards');
  inst(shareBike(), mat, SHARE_BIKES, 'shareBikes');
  // soft contact shadows under everything (fake AO where it meets the paving)
  const all = [...bins.map((p) => [p, 0.95] as const), ...hyd.map((p) => [p, 0.6] as const), ...bol.map((p) => [p, 0.35] as const)];
  if (all.length) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const sm = new THREE.MeshBasicMaterial({ map: contactShadowTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const im = new THREE.InstancedMesh(g, sm, all.length);
    all.forEach(([p, s], i) => im.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, footY + 0.004, p.z), q.identity(), new THREE.Vector3(s, 1, s))));
    im.computeBoundingSphere();
    im.name = 'furnitureContactShadows';
    scene.add(im);
  }
  for (const p of bins) queueStaticCollider(p.x, p.z, 0.3, 'bin');
  for (const p of hyd) queueStaticCollider(p.x, p.z, 0.2, 'hydrant');
  return { bins: bins.length, hydrants: hyd.length, bollards: bol.length };
}
