import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_Y, islandKerbTexture, type RoadLike } from './streetscape';
import { buildStreetTree, leafCardMaterial, shrubClump } from './foliage';
import { LANDMARK_FOOTPRINTS } from './landmarks';

// Landmark frontages stay open (Street View: no street trees in front of these): the Buddha Tooth
// Relic Temple forecourt, Sri Mariamman, Masjid Jamae. Axis-aligned bounds, padded at use.
const OPEN_FRONTAGES: [number, number, number, number][] = [
  [-9.3, 73.7, 25.8, 88.2], // Buddha Tooth Relic Temple
  [-99.3, -52.2, 175.3, 201.8], // Sri Mariamman Temple
  [-134.6, -68.8, 220.5, 266.0], // Masjid Jamae (Chulia)
];
function nearRing(ring: [number, number][], x: number, z: number, pad: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside || nearestOnLine([...ring, ring[0]], x, z).d < pad;
}
function onOpenFrontage(x: number, z: number) {
  if (OPEN_FRONTAGES.some(([a, b, c, d]) => x > a - 12 && x < b + 12 && z > c - 12 && z < d + 12)) return true;
  return LANDMARK_FOOTPRINTS.some((r) => nearRing(r as [number, number][], x, z, 7));
}

// Roadside greenery for the main roads, as seen on Street View:
//  - raised kerbed median planters (black/white kerb, clipped hedge, red ixora) where a road
//    runs as two parallel carriageways (Maxwell Rd, the South Bridge Rd split by the MRT);
//  - continuous rain-tree / angsana planting on the footpath every ~13 m along primary and
//    secondary roads, kept clear of junctions, bus stops and shopfronts.
// Everything is instanced or merged: a handful of draw calls for the whole district.

export interface GreeneryOpts {
  roads: RoadLike[];
  onCarriageway: (x: number, z: number) => boolean;
  /** true when (x,z) is inside or within `pad` of a building footprint */
  insideBuilding: (x: number, z: number, pad: number) => boolean;
  leafMat: THREE.Material;
  barkMat: THREE.Material;
  /** existing hand-placed trees to keep clear of */
  avoid: [number, number][];
  busStops: [number, number][];
  radius: number;
}

export interface GreeneryResult {
  /** planter footprints for collision */
  rings: [number, number][][];
  /** tree trunk positions for collision */
  trunks: [number, number][];
}

const MEDIAN_ROADS = new Set(['Maxwell Road', 'South Bridge Road', 'New Bridge Road', 'Eu Tong Sen Street']);

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** nearest point on a polyline: distance, point, unit tangent */
function nearestOnLine(p: [number, number][], x: number, z: number) {
  let best = Infinity, bx = 0, bz = 0, tx = 1, tz = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const ax = p[i][0], az = p[i][1];
    const dx = p[i + 1][0] - ax, dz = p[i + 1][1] - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const qx = ax + dx * t, qz = az + dz * t;
    const d = Math.hypot(qx - x, qz - z);
    if (d < best) {
      best = d;
      bx = qx;
      bz = qz;
      const l = Math.sqrt(l2);
      tx = dx / l;
      tz = dz / l;
    }
  }
  return { d: best, x: bx, z: bz, tx, tz };
}

/** Walk a polyline at a fixed step: position + unit tangent at each sample. */
function walk(p: [number, number][], step: number, start = 0) {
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

// ---------------------------------------------------------------- medians

interface MedianSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
  w: number;
}

function buildMedians(scene: THREE.Scene, o: GreeneryOpts, rings: [number, number][][]) {
  const car = o.roads.filter((r) => r.k !== 'pedestrian' && r.p.length >= 2);
  const strips: MedianSample[][] = [];
  const taken: [number, number][] = [];
  const nearTaken = (x: number, z: number) => taken.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 1.2);

  for (const a of car) {
    if (!a.n || !MEDIAN_ROADS.has(a.n)) continue;
    const others = car.filter((b) => b !== a && b.n === a.n);
    const cross = car.filter((b) => b.n !== a.n);
    let cur: MedianSample[] = [];
    const flush = () => {
      if (cur.length >= 6) strips.push(cur);
      cur = [];
    };
    for (const s of walk(a.p, 1.0, 0.5)) {
      if (Math.hypot(s.x, s.z) > o.radius) {
        flush();
        continue;
      }
      let best: { d: number; x: number; z: number; w: number } | null = null;
      for (const b of others) {
        const q = nearestOnLine(b.p, s.x, s.z);
        if (Math.abs(q.tx * s.tx + q.tz * s.tz) < 0.85) continue; // roughly parallel only
        const vx = q.x - s.x, vz = q.z - s.z;
        if (Math.abs((vx * s.tx + vz * s.tz) / (q.d || 1)) > 0.3) continue; // across, not along
        if (q.d < 6 || q.d > (a.w + b.w) / 2 + 16) continue;
        if (!best || q.d < best.d) best = { d: q.d, x: q.x, z: q.z, w: b.w };
      }
      if (!best) {
        flush();
        continue;
      }
      const nx = (best.x - s.x) / best.d, nz = (best.z - s.z) / best.d;
      const gap = best.d - (a.w + best.w) / 2;
      let cx: number, cz: number, w: number;
      if (gap < 1.5) {
        // carriageway centrelines drawn too close: planter on the midline
        cx = (s.x + best.x) / 2;
        cz = (s.z + best.z) / 2;
        w = 2.0;
      } else {
        cx = s.x + nx * (a.w / 2 + gap / 2);
        cz = s.z + nz * (a.w / 2 + gap / 2);
        w = gap > 7 ? 3.4 : Math.min(gap - 0.2, 5); // wide islands: a central bed, paving either side
      }
      // stop short of junctions: any other road's carriageway within 4 m of the nose
      let blocked = false;
      for (const c of cross) {
        const q = nearestOnLine(c.p, cx, cz);
        if (q.d < c.w / 2 + 4) {
          blocked = true;
          break;
        }
      }
      if (blocked || o.insideBuilding(cx, cz, 0.5) || nearTaken(cx, cz)) {
        flush();
        continue;
      }
      cur.push({ x: cx, z: cz, tx: s.tx, tz: s.tz, w });
    }
    flush();
    for (const st of strips) for (const p of st) taken.push([p.x, p.z]);
  }
  if (!strips.length) return;

  const kerbTex = islandKerbTexture();
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.8 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#4a3c2e', roughness: 1 });
  const shrubMat = leafCardMaterial('/textures/foliage/shrub_atlas.png');
  // dark understorey under the clumps so no soil shows through between cards
  const underMat = new THREE.MeshStandardMaterial({ color: '#243a1a', roughness: 1 });
  const kerbG: THREE.BufferGeometry[] = [];
  const soilG: THREE.BufferGeometry[] = [];
  const hedgeG: THREE.BufferGeometry[] = [];
  const shrubG: THREE.BufferGeometry[] = [];
  const KH = 0.32; // kerb height above the carriageway
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, yaw: number, uvLen = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (uvLen) {
      // u runs along the length (local z) in kerb-stripe units of 2 m
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (d / 2), uv.getY(i));
    }
    g.rotateY(yaw);
    g.translate(x, y, z);
    return g;
  };

  for (const st of strips) {
    let along = 0;
    // collision: one quad per ~6 m
    for (let i = 0; i < st.length - 1; i += 6) {
      const a = st[i], b = st[Math.min(st.length - 1, i + 6)];
      const ha = a.w / 2, hb = b.w / 2;
      rings.push([
        [a.x - a.tz * ha, a.z + a.tx * ha],
        [b.x - b.tz * hb, b.z + b.tx * hb],
        [b.x + b.tz * hb, b.z - b.tx * hb],
        [a.x + a.tz * ha, a.z - a.tx * ha],
      ]);
    }
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], b = st[i + 1];
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const len = Math.hypot(b.x - a.x, b.z - a.z) + 0.04;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const w = (a.w + b.w) / 2;
      const nx = Math.cos(yaw), nz = -Math.sin(yaw); // local +x in world
      for (const side of [-1, 1]) {
        const off = side * (w / 2 - 0.1);
        kerbG.push(box(0.2, KH, len, mx + nx * off, ROAD_Y + KH / 2, mz + nz * off, yaw, 1));
      }
      soilG.push(box(w - 0.38, 0.06, len, mx, ROAD_Y + KH - 0.06, mz, yaw));
      const hw = Math.max(0.6, w - 0.9);
      hedgeG.push(box(hw, 0.36, len, mx, ROAD_Y + KH + 0.12, mz, yaw));
      // clipped shrub clumps (tea / mock-orange) down the middle, red ixora along the edges
      along += len;
      while (along >= 0.62) {
        along -= 0.62;
        const px = b.x - Math.sin(yaw) * along, pz = b.z - Math.cos(yaw) * along;
        const h = hash(px * 1.7 + pz * 3.1);
        const across = w >= 1.9 ? [-(hw / 2 - 0.3), 0, hw / 2 - 0.3] : [(h - 0.5) * 0.3];
        across.forEach((so, k) => {
          const x = px + nx * so, z = pz + nz * so;
          const edge = across.length > 1 && k !== 1;
          const flowers = edge ? hash(h * 13 + k) < 0.75 : hash(h * 7 + k) < 0.2;
          shrubG.push(shrubClump(x, ROAD_Y + KH + 0.05, z, 0.42 + h * 0.08, edge ? 0.62 : 0.78 + h * 0.1, h * 97 + k, flowers, yaw));
        });
      }
    }
    // end caps (kerb noses)
    for (const e of [st[0], st[st.length - 1]]) {
      const yaw = Math.atan2(e.tx, e.tz);
      kerbG.push(box(e.w, KH, 0.2, e.x, ROAD_Y + KH / 2, e.z, yaw, 1));
    }
  }
  const add = (gs: THREE.BufferGeometry[], m: THREE.Material, cast: boolean) => {
    if (!gs.length) return;
    const g = mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)), false);
    gs.forEach((x) => x.dispose());
    if (!g) return;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.name = 'medianPlanter';
    scene.add(mesh);
  };
  add(kerbG, kerbMat, false);
  add(soilG, soilMat, false);
  add(hedgeG, underMat, false);
  add(shrubG, shrubMat, true);
}

// ---------------------------------------------------------------- trees

function buildTrees(scene: THREE.Scene, o: GreeneryOpts, trunks: [number, number][]) {
  const car = o.roads.filter((r) => r.k !== 'pedestrian' && r.p.length >= 2);
  const main = car.filter((r) => r.k === 'primary' || r.k === 'secondary' || r.k === 'trunk');
  const placed: { x: number; z: number; s: number; sx: number; yaw: number; v: number }[] = [];
  const near = (x: number, z: number, r: number, pts: [number, number][]) => pts.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < r * r);
  const SPACING = 13;
  for (const r of main) {
    for (const side of [-1, 1]) {
      for (const s of walk(r.p, SPACING, 6)) {
        if (Math.hypot(s.x, s.z) > o.radius) continue;
        // footpath, 1.3 m in from the kerb
        const nx = -s.tz * side, nz = s.tx * side;
        const off = r.w / 2 + 1.3;
        const x = s.x + nx * off, z = s.z + nz * off;
        // on the footpath, clear of the kerb, side streets and junction mouths
        let bad = false;
        for (const [dx, dz] of [[0, 0], [nx * -0.9, nz * -0.9], [nx * 2.5, nz * 2.5], [s.tx * 5, s.tz * 5], [-s.tx * 5, -s.tz * 5]])
          if (o.onCarriageway(x + dx, z + dz)) bad = true;
        if (bad) continue;
        // keep shopfront doors and five-foot ways clear
        if (o.insideBuilding(x, z, 2.4)) continue;
        if (near(x, z, 9, o.avoid) || near(x, z, 8, o.busStops)) continue;
        if (onOpenFrontage(x, z)) continue;
        if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 10 * 10)) continue;
        // crown width from the clearance to the nearest facade
        let clear = 2.4;
        for (const c of [3.2, 4.0, 5.0]) if (!o.insideBuilding(x, z, c)) clear = c;
        const h = hash(x * 0.37 + z * 1.13);
        placed.push({ x, z, s: 0.85 + h * 0.3, sx: Math.min(1.15, (clear + 0.9) / 4.6), yaw: h * 6.28, v: Math.floor(hash(h * 91) * 4) });
      }
    }
  }
  if (!placed.length) return;
  const leafMat = leafCardMaterial('/textures/foliage/raintree_atlas.png', '#b8c8a4');
  const grateMat = new THREE.MeshStandardMaterial({
    map: canvasTex(64, 64, (ctx) => {
      ctx.fillStyle = '#9a958c';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#2a2826';
      ctx.fillRect(6, 6, 52, 52);
      ctx.fillStyle = '#4a4540';
      for (let i = 10; i < 56; i += 6) ctx.fillRect(i, 8, 2, 48);
      ctx.fillStyle = '#1e1b18';
      ctx.beginPath();
      ctx.arc(32, 32, 9, 0, Math.PI * 2);
      ctx.fill();
    }),
    roughness: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  // three rain-tree variants and one angsana
  const variants = [
    buildStreetTree(3, 'rain'),
    buildStreetTree(20, 'rain'),
    buildStreetTree(37, 'rain'),
    buildStreetTree(54, 'angsana'),
  ];
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let v = 0; v < variants.length; v++) {
    const list = placed.filter((p) => p.v === v);
    if (!list.length) continue;
    const parts: [THREE.BufferGeometry, THREE.Material, boolean][] = [
      [variants[v].bark, o.barkMat, true],
      [variants[v].leaves, leafMat, true],
    ];
    for (const [g, m, cast] of parts) {
      const im = new THREE.InstancedMesh(g, m, list.length);
      list.forEach((p, i) => {
        q.setFromAxisAngle(up, p.yaw);
        mat.compose(new THREE.Vector3(p.x, 0.12, p.z), q, new THREE.Vector3(p.s * p.sx, p.s, p.s * p.sx));
        im.setMatrixAt(i, mat);
      });
      im.castShadow = cast;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = 'roadsideTrees';
      scene.add(im);
    }
  }
  const grate = new THREE.PlaneGeometry(1.5, 1.5);
  grate.rotateX(-Math.PI / 2);
  const gi = new THREE.InstancedMesh(grate, grateMat, placed.length);
  placed.forEach((p, i) => {
    mat.makeRotationY(p.yaw);
    mat.setPosition(p.x, 0.125, p.z);
    gi.setMatrixAt(i, mat);
    trunks.push([p.x, p.z]);
  });
  gi.receiveShadow = true;
  gi.computeBoundingSphere();
  scene.add(gi);
}

export function buildRoadGreenery(scene: THREE.Scene, o: GreeneryOpts): GreeneryResult {
  const rings: [number, number][][] = [];
  const trunks: [number, number][] = [];
  buildMedians(scene, o, rings);
  buildTrees(scene, o, trunks);
  // (no planters on the Buddha Tooth porch: Street View shows open stone steps)
  void buildTemplePlanters;
  return { rings, trunks };
}

/**
 * Buddha Tooth Relic Temple forecourt (Street View): open granite with a row of low planter boxes
 * framed in red-lacquered timber rails, each holding a clipped round shrub.
 */
function buildTemplePlanters(scene: THREE.Scene, o: GreeneryOpts, rings: [number, number][][]) {
  const A: [number, number] = [3.8, 25.8], B: [number, number] = [-9.3, 49.5];
  const ex = B[0] - A[0], ez = B[1] - A[1];
  const el = Math.hypot(ex, ez);
  const tx = ex / el, tz = ez / el;
  const nx = -tz, nz = tx; // away from the temple, towards South Bridge Rd
  const yaw = Math.atan2(tx, tz);
  const stone: THREE.BufferGeometry[] = [], rail: THREE.BufferGeometry[] = [], soil: THREE.BufferGeometry[] = [], shrub: THREE.BufferGeometry[] = [];
  const put = (arr: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.rotateY(yaw);
    g.translate(x, y, z);
    arr.push(g);
  };
  const Y = 0.13, S = 1.5;
  for (const t of [0.12, 0.31, 0.5, 0.69, 0.88]) {
    const x = A[0] + ex * t + nx * 3.4, z = A[1] + ez * t + nz * 3.4;
    if (o.onCarriageway(x, z) || o.onCarriageway(x + nx * 1.2, z + nz * 1.2)) continue;
    put(stone, S, 0.32, S, x, Y + 0.16, z);
    put(soil, S - 0.2, 0.04, S - 0.2, x, Y + 0.36, z);
    // red timber rail frame on stubby corner posts
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const ox = (a * (S / 2 - 0.05)), oz = (b * (S / 2 - 0.05));
      put(rail, 0.09, 0.42, 0.09, x + tx * oz + nx * ox, Y + 0.53, z + tz * oz + nz * ox);
    }
    for (const yy of [0.52, 0.7]) {
      for (const sd of [-1, 1]) {
        put(rail, S, 0.07, 0.07, x + nx * sd * (S / 2 - 0.05), Y + yy, z + nz * sd * (S / 2 - 0.05));
      }
      for (const sd of [-1, 1]) {
        const g = new THREE.BoxGeometry(0.07, 0.07, S).toNonIndexed();
        g.rotateY(yaw + Math.PI / 2);
        g.translate(x + tx * sd * (S / 2 - 0.05), Y + yy, z + tz * sd * (S / 2 - 0.05));
        rail.push(g);
      }
    }
    shrub.push(shrubClump(x, Y + 0.36, z, 0.62, 1.05, t * 40, false, yaw));
    const h = S / 2;
    rings.push([
      [x - tx * h - nx * h, z - tz * h - nz * h],
      [x + tx * h - nx * h, z + tz * h - nz * h],
      [x + tx * h + nx * h, z + tz * h + nz * h],
      [x - tx * h + nx * h, z - tz * h + nz * h],
    ]);
  }
  const add = (gs: THREE.BufferGeometry[], m: THREE.Material) => {
    if (!gs.length) return;
    const g = mergeGeometries(gs, false);
    gs.forEach((x) => x.dispose());
    if (!g) return;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'templePlanters';
    scene.add(mesh);
  };
  add(stone, new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.75 }));
  add(soil, new THREE.MeshStandardMaterial({ color: '#3b2f24', roughness: 1 }));
  add(rail, new THREE.MeshStandardMaterial({ color: '#2f5a3c', roughness: 0.5, metalness: 0.3 })); // low green-painted metal railing (Street View)
  add(shrub, leafCardMaterial('/textures/foliage/shrub_atlas.png'));
}

// ---------------------------------------------------------------- Pagoda St market

/** Souvenir goods atlas, 4 x 2 tiles of 256 x 256: tees (0,1), magnets (2), fans (3), tote bags
 * (4), key chains (5), batik scarves (6), postcards (7). */
function souvenirAtlas() {
  return canvasTex(1024, 512, (g) => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tile = (i: number, f: () => void) => {
      g.save();
      g.translate((i % 4) * 256, Math.floor(i / 4) * 256);
      g.beginPath();
      g.rect(0, 0, 256, 256);
      g.clip();
      f();
      g.restore();
    };
    const tee = (body: string, ink: string, word: string, cn: string) => () => {
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(70, 30); g.lineTo(100, 20); g.quadraticCurveTo(128, 42, 156, 20); g.lineTo(186, 30);
      g.lineTo(240, 72); g.lineTo(212, 104); g.lineTo(190, 90); g.lineTo(190, 246); g.lineTo(66, 246);
      g.lineTo(66, 90); g.lineTo(44, 104); g.lineTo(16, 72); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 2; g.stroke();
      // fold shading
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(120, 60, 10, 180);
      g.fillStyle = ink; g.textAlign = 'center';
      g.font = 'bold 30px "Arial Black", Arial, sans-serif'; g.fillText(word, 128, 150);
      g.font = 'bold 34px "PingFang SC","Hiragino Sans GB",sans-serif'; g.fillText(cn, 128, 196);
      g.beginPath(); g.arc(128, 100, 18, 0, Math.PI * 2); g.fill();
    };
    tile(0, tee('#f2f0ea', '#c62828', 'SINGAPORE', '狮城'));
    tile(1, tee('#1f3b63', '#f2d25a', 'I ♥ SG', '新加坡'));
    tile(2, () => {
      g.fillStyle = '#d9d4c6'; g.fillRect(0, 0, 256, 256);
      const cols = ['#c62828', '#f2b632', '#2e7d32', '#1565c0', '#ffffff', '#8e24aa'];
      for (let y = 10; y < 250; y += 40) for (let x = 10; x < 250; x += 40) {
        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        if (rnd() < 0.5) { g.beginPath(); g.arc(x + 16, y + 16, 15, 0, Math.PI * 2); g.fill(); }
        else g.fillRect(x + 2, y + 4, 30, 24);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 8, y + 12, 16, 4);
      }
    });
    tile(3, () => {
      g.fillStyle = '#5a1e1a'; g.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 4; k++) {
        const cx = 64 + (k % 2) * 128, cy = 110 + Math.floor(k / 2) * 110;
        for (let r = 0; r < 14; r++) {
          const a = Math.PI + (r / 13) * Math.PI;
          g.strokeStyle = r % 2 ? '#e8c36a' : '#c0392b'; g.lineWidth = 7;
          g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58); g.stroke();
        }
      }
    });
    tile(4, () => {
      g.fillStyle = '#e7dcc4'; g.fillRect(40, 70, 176, 180);
      g.strokeStyle = '#e7dcc4'; g.lineWidth = 10; g.beginPath(); g.arc(128, 70, 50, Math.PI, 0); g.stroke();
      g.fillStyle = '#b71c1c'; g.font = 'bold 40px "PingFang SC",sans-serif'; g.textAlign = 'center'; g.fillText('牛车水', 128, 160);
      g.fillStyle = '#333'; g.font = 'bold 20px Arial'; g.fillText('CHINATOWN', 128, 200);
    });
    tile(5, () => {
      g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, 256, 256);
      for (let y = 20; y < 256; y += 58) for (let x = 20; x < 256; x += 54) {
        g.strokeStyle = '#cfcfcf'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 14, y); g.lineTo(x + 14, y + 16); g.stroke();
        g.fillStyle = ['#e53935', '#fdd835', '#43a047', '#ffffff'][Math.floor(rnd() * 4)];
        g.beginPath(); g.arc(x + 14, y + 30, 13, 0, Math.PI * 2); g.fill();
      }
    });
    tile(6, () => {
      for (let y = 0; y < 256; y += 8) { g.fillStyle = y % 16 ? '#1b5e7a' : '#d98b2b'; g.fillRect(0, y, 256, 8); }
      for (let k = 0; k < 30; k++) { g.fillStyle = 'rgba(255,240,200,0.7)'; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 6 + rnd() * 10, 0, Math.PI * 2); g.fill(); }
    });
    tile(7, () => {
      g.fillStyle = '#b0a890'; g.fillRect(0, 0, 256, 256);
      const sk = ['#7fb3d5', '#f5b041', '#58d68d', '#ec7063', '#a569bd'];
      for (let y = 8; y < 250; y += 82) for (let x = 8; x < 250; x += 82) {
        g.fillStyle = '#fafafa'; g.fillRect(x, y, 76, 76);
        g.fillStyle = sk[Math.floor(rnd() * sk.length)]; g.fillRect(x + 5, y + 5, 66, 50);
        g.fillStyle = '#555'; g.fillRect(x + 8, y + 40, 60, 12);
      }
    });
  });
}

/**
 * Pagoda Street market (Street View): a row of small stalls with shed canopies along both
 * shopfront sides of the pedestrian mall, leaving the middle clear. One merged vertex-coloured mesh.
 */
export function buildPagodaStalls(
  scene: THREE.Scene,
  roads: RoadLike[],
  insideBuilding: (x: number, z: number, pad: number) => boolean
): [number, number][][] {
  const rings: [number, number][][] = [];
  const street = roads.filter((r) => r.n === 'Pagoda Street' && r.p.length >= 2);
  const others = roads.filter((r) => r.n !== 'Pagoda Street' && r.p.length >= 2);
  const parts: THREE.BufferGeometry[] = [];
  const col = new THREE.Color();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, yaw: number, c: string, tilt = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (tilt) g.rotateX(tilt);
    g.rotateY(yaw);
    g.translate(x, y, z);
    col.set(c);
    const n = g.attributes.position.count;
    const ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      ca[i * 3] = col.r;
      ca[i * 3 + 1] = col.g;
      ca[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const goodsPos: number[] = [], goodsUv: number[] = [];
  /** textured quad facing the stall front (local +z), tilted back by `tilt` radians, atlas tile 0..7 */
  const goodsQuad = (x: number, y: number, z: number, yaw: number, w: number, h: number, tilt: number, tile: number) => {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
    g.rotateX(tilt);
    g.rotateY(yaw);
    g.translate(x, y, z);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const ox = (tile % 4) * 0.25, oy = 0.5 - Math.floor(tile / 4) * 0.5;
    for (let i = 0; i < uv.count; i++) goodsUv.push(ox + uv.getX(i) * 0.25, oy + uv.getY(i) * 0.5);
    goodsPos.push(...(g.attributes.position.array as Float32Array));
  };
  const CANOPY = ['#e9e6dd', '#e9e6dd', '#2f5d46', '#e9e6dd', '#7e2f29', '#d9d2c0'];
  const GOODS = ['#b5342a', '#d8b04a', '#3d6e8f', '#e6e0d0', '#5f8a3f', '#9b5a8a', '#c9772f'];
  const W = 2.4, D = 1.7;
  for (const r of street) {
    for (const side of [-1, 1]) {
      for (const s of walk(r.p, W + 0.35, 1.5)) {
        const nx = -s.tz * side, nz = s.tx * side; // towards this side's shopfronts
        // back the stall onto the shopfront line on this side
        // (deepest of three parallel probes, so a colonnade column doesn't count as the facade)
        let edge = 0;
        for (const a of [-0.9, 0, 0.9]) {
          for (let d = 1.5; d < 16; d += 0.25)
            if (insideBuilding(s.x + s.tx * a + nx * d, s.z + s.tz * a + nz * d, 0)) {
              edge = Math.max(edge, d);
              break;
            }
        }
        // stalls stand out on the paving, clear of the five-foot way (~2.2 m deep)
        const off = edge - 2.5 - D / 2;
        if (!edge || off < 1.6) continue;
        const x = s.x + nx * off, z = s.z + nz * off;
        // keep junction mouths and side streets open, and the whole stall against a frontage
        if (others.some((o) => o.k !== 'pedestrian' && nearestOnLine(o.p, x, z).d < o.w / 2 + 2)) continue;
        if (insideBuilding(x, z, 0.15)) continue;
        let flush = true;
        for (const a of [-W / 2, W / 2]) {
          const bx = x + s.tx * a + nx * (D / 2 + 2.5), bz = z + s.tz * a + nz * (D / 2 + 2.5);
          if (!insideBuilding(bx, bz, 0.9) || insideBuilding(bx - nx * 2.4, bz - nz * 2.4, 0)) flush = false;
        }
        if (!flush) continue;
        const h = hash(x * 0.71 + z * 1.37);
        // facing the walkway: local +z is the stall front
        const yaw = Math.atan2(-nx, -nz);
        const fx = -nx, fz = -nz;
        const at = (a: number, f: number): [number, number] => [x + s.tx * a + fx * f, z + s.tz * a + fz * f];
        // posts
        for (const a of [-W / 2 + 0.05, W / 2 - 0.05])
          for (const f of [-D / 2 + 0.05, D / 2 - 0.05]) {
            const [px, pz] = at(a, f);
            box(0.06, 2.55, 0.06, px, 0.12 + 1.27, pz, yaw, '#6f7377');
          }
        // shed canopy, high at the back, overhanging the front
        const [cx, cz] = at(0, 0.25);
        box(W + 0.25, 0.06, D + 0.75, cx, 0.12 + 2.62, cz, yaw, CANOPY[Math.floor(h * CANOPY.length)], 0.16);
        // valance strip along the front edge
        const [vx, vz] = at(0, D / 2 + 0.6);
        box(W + 0.25, 0.22, 0.03, vx, 0.12 + 2.38, vz, yaw, h < 0.5 ? '#7e2f29' : '#2f5d46');
        // back panel and counter
        const [bx, bz] = at(0, -D / 2 + 0.04);
        box(W - 0.1, 2.0, 0.05, bx, 0.12 + 1.15, bz, yaw, h < 0.3 ? '#8a8f93' : '#bfc3c4');
        const [tx, tz] = at(0, D / 2 - 0.35);
        box(W - 0.15, 0.85, 0.6, tx, 0.12 + 0.43, tz, yaw, '#8b6a4a');
        // goods (textured atlas): trays of magnets / fans / key chains / postcards tilted on the
        // counter, printed tees, bags and batik scarves hanging on the back rack
        for (let k = 0; k < 4; k++) {
          const [gx, gz] = at(-W / 2 + 0.4 + k * 0.53, D / 2 - 0.4);
          box(0.46, 0.05, 0.46, gx, 0.12 + 0.88, gz, yaw, '#e8e4da');
          goodsQuad(gx, 0.12 + 0.98, gz, yaw, 0.44, 0.42, -1.05, [2, 3, 5, 7][Math.floor(hash(h * 7 + k) * 4)]);
        }
        {
          const [rx, rz] = at(0, -D / 2 + 0.2);
          box(W - 0.2, 0.03, 0.03, rx, 0.12 + 1.88, rz, yaw, '#6f7377');
        }
        for (let k = 0; k < 5; k++) {
          const [gx, gz] = at(-W / 2 + 0.3 + k * 0.45, -D / 2 + 0.22);
          goodsQuad(gx, 0.12 + 1.55, gz, yaw, 0.42, 0.62, 0, [0, 1, 4, 6][Math.floor(hash(h * 3 + k) * 4)]);
        }
        const c = [at(-W / 2, -D / 2), at(W / 2, -D / 2), at(W / 2, D / 2), at(-W / 2, D / 2)];
        rings.push(c);
      }
    }
  }
  if (!parts.length) return rings;
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!g) return rings;
  if (goodsPos.length) {
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(goodsPos, 3));
    gg.setAttribute('uv', new THREE.Float32BufferAttribute(goodsUv, 2));
    gg.computeVertexNormals();
    const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: souvenirAtlas(), roughness: 0.7, side: THREE.DoubleSide, alphaTest: 0.5 }));
    gm.castShadow = true;
    gm.receiveShadow = true;
    gm.name = 'pagodaGoods';
    scene.add(gm);
  }
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'pagodaStalls';
  scene.add(mesh);
  return rings;
}
