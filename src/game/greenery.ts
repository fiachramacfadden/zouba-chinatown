import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_Y, islandKerbTexture, type RoadLike } from './streetscape';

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
  const hedgeTex = canvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#3d6428';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1400; i++) {
      const h = hash(i * 1.37);
      const g = 70 + Math.floor(hash(i * 2.11) * 80);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.45)},${g},${Math.floor(g * 0.3)})`;
      ctx.beginPath();
      ctx.ellipse(hash(i * 3.3) * 128, h * 128, 2 + hash(i * 5.1) * 3, 1.2 + hash(i * 7.7) * 2, hash(i) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const hedgeMat = new THREE.MeshStandardMaterial({ map: hedgeTex, roughness: 0.9 });
  const ixLeafMat = new THREE.MeshStandardMaterial({ color: '#2f5524', roughness: 0.85, flatShading: true });
  const ixFlowerMat = new THREE.MeshStandardMaterial({ color: '#d63a26', roughness: 0.7, flatShading: true });

  const kerbG: THREE.BufferGeometry[] = [];
  const soilG: THREE.BufferGeometry[] = [];
  const hedgeG: THREE.BufferGeometry[] = [];
  const leafG: THREE.BufferGeometry[] = [];
  const flowerG: THREE.BufferGeometry[] = [];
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
      hedgeG.push(box(hw, 0.62, len, mx, ROAD_Y + KH + 0.27, mz, yaw));
      // red ixora clumps: along both edges on wide planters, poking out of the hedge on narrow ones
      along += len;
      if (along >= 1.7) {
        along -= 1.7;
        const h = hash(mx * 1.7 + mz * 3.1);
        const spots = w >= 1.9 ? [-1, 1].map((sd) => sd * (w / 2 - 0.35)) : [(h - 0.5) * 0.5];
        for (const so of spots) {
          const x = mx + nx * so, z = mz + nz * so;
          const y = w >= 1.9 ? ROAD_Y + KH + 0.15 : ROAD_Y + KH + 0.6;
          const r = 0.34 + h * 0.1;
          const lf = new THREE.IcosahedronGeometry(r, 0);
          lf.scale(1.25, 0.7, 1.1);
          lf.translate(x, y, z);
          leafG.push(lf);
          for (let k = 0; k < 3; k++) {
            const fl = new THREE.IcosahedronGeometry(0.11 + hash(h + k) * 0.05, 0);
            const ang = h * 6 + k * 2.1;
            fl.translate(x + Math.cos(ang) * r * 0.6, y + r * 0.45, z + Math.sin(ang) * r * 0.6);
            flowerG.push(fl);
          }
        }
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
    const g = mergeGeometries(gs.map((x) => x.toNonIndexed()), false);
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
  add(hedgeG, hedgeMat, true);
  add(leafG, ixLeafMat, false);
  add(flowerG, ixFlowerMat, false);
}

// ---------------------------------------------------------------- trees

/** One rain-tree variant: bark, leaf cards and a dark inner canopy fill, in tree-local space. */
function treeVariant(seed: number) {
  const bark: THREE.BufferGeometry[] = [];
  const cards: THREE.BufferGeometry[] = [];
  const fill: THREE.BufferGeometry[] = [];
  const trunkH = 2.6 + hash(seed) * 0.8;
  const trunk = new THREE.CylinderGeometry(0.22, 0.34, trunkH, 8);
  trunk.translate(0, trunkH / 2, 0);
  bark.push(trunk);
  const limbs = 4 + Math.floor(hash(seed + 1) * 2);
  const tips: [number, number, number][] = [];
  for (let i = 0; i < limbs; i++) {
    const ang = (i / limbs) * Math.PI * 2 + hash(seed + i) * 0.8;
    const out = 2.2 + hash(seed + i * 3) * 1.2;
    const up = 2.4 + hash(seed + i * 5) * 1.0;
    const len = Math.hypot(out, up);
    const limb = new THREE.CylinderGeometry(0.07, 0.15, len, 6);
    limb.translate(0, len / 2, 0);
    limb.rotateZ(-Math.atan2(out, up));
    limb.rotateY(-ang);
    limb.translate(0, trunkH - 0.2, 0);
    bark.push(limb);
    tips.push([Math.cos(ang) * out, trunkH - 0.2 + up, Math.sin(ang) * out]);
  }
  // umbrella canopy: leaf cards on a flattened dome, densest at the rim
  const R = 4.6, top = trunkH + 4.4;
  const n = 56;
  for (let i = 0; i < n; i++) {
    const h1 = hash(seed * 13 + i), h2 = hash(seed * 7 + i * 1.3);
    const ang = i * 2.39996 + h1;
    const rr = R * Math.sqrt(0.15 + 0.85 * ((i + 0.5) / n));
    const y = top - 1.9 * (rr / R) ** 2 + (h2 - 0.5) * 0.6;
    const size = 2.0 + h2 * 1.3;
    const c = new THREE.PlaneGeometry(size, size * 0.8);
    c.rotateX(-Math.PI / 2 + (h1 - 0.5) * 0.9);
    c.rotateY(ang + h2 * 2);
    c.translate(Math.cos(ang) * rr, y, Math.sin(ang) * rr);
    cards.push(c);
    if (i % 3 === 0) {
      const v = new THREE.PlaneGeometry(size, size * 0.7);
      v.rotateY(ang);
      v.translate(Math.cos(ang) * rr * 0.9, y - 0.5, Math.sin(ang) * rr * 0.9);
      cards.push(v);
    }
  }
  // inner fill so the crown reads solid from below and at distance
  for (const [tx, ty, tz] of tips) {
    const b = new THREE.IcosahedronGeometry(1.05, 1);
    b.scale(1.2, 0.5, 1.2);
    b.translate(tx * 1.0, ty + 0.8, tz * 1.0);
    fill.push(b);
  }
  const top0 = new THREE.IcosahedronGeometry(1.9, 1);
  top0.scale(1.25, 0.4, 1.25);
  top0.translate(0, top - 0.9, 0);
  fill.push(top0);
  const m = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => g.toNonIndexed()), false)!;
  return { bark: m(bark), cards: m(cards), fill: m(fill) };
}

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
        if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 10 * 10)) continue;
        // crown width from the clearance to the nearest facade
        let clear = 2.4;
        for (const c of [3.2, 4.0, 5.0]) if (!o.insideBuilding(x, z, c)) clear = c;
        const h = hash(x * 0.37 + z * 1.13);
        placed.push({ x, z, s: 0.85 + h * 0.3, sx: Math.min(1.15, (clear + 0.9) / 4.6), yaw: h * 6.28, v: Math.floor(hash(h * 91) * 3) });
      }
    }
  }
  if (!placed.length) return;
  const fillMat = new THREE.MeshStandardMaterial({ color: '#557a36', roughness: 0.95 });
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
  const variants = [0, 1, 2].map((v) => treeVariant(v * 17 + 3));
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let v = 0; v < 3; v++) {
    const list = placed.filter((p) => p.v === v);
    if (!list.length) continue;
    const parts: [THREE.BufferGeometry, THREE.Material, boolean][] = [
      [variants[v].bark, o.barkMat, true],
      [variants[v].cards, o.leafMat, true],
      [variants[v].fill, fillMat, true],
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
  return { rings, trunks };
}

// ---------------------------------------------------------------- Pagoda St market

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
        // goods: a few coloured lots on the counter and a hanging rack at the back
        for (let k = 0; k < 4; k++) {
          const [gx, gz] = at(-W / 2 + 0.4 + k * 0.53, D / 2 - 0.35);
          box(0.42, 0.12 + hash(h + k) * 0.18, 0.45, gx, 0.12 + 0.9, gz, yaw, GOODS[Math.floor(hash(h * 7 + k) * GOODS.length)]);
        }
        for (let k = 0; k < 5; k++) {
          const [gx, gz] = at(-W / 2 + 0.3 + k * 0.45, -D / 2 + 0.15);
          box(0.32, 0.6, 0.05, gx, 0.12 + 1.55, gz, yaw, GOODS[Math.floor(hash(h * 3 + k) * GOODS.length)]);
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
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'pagodaStalls';
  scene.add(mesh);
  return rings;
}
