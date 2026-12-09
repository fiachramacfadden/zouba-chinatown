import * as THREE from 'three';
import { textureLoader } from './ktx';
import { weatherGrass } from './roadSurface';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { leafCardMaterial, shrubClump } from './foliage';

// Pearl's Hill along Park Crescent: a weathered concrete retaining wall at the back of the
// footpath, a chain-link fence on its coping, and a grassy embankment rising to the hilltop.
// The photogrammetry here is a shell torn by the street clip, so the wall and the lower slope
// are procedural; the tiles take over above the slope (see the mask notes in singaporeWorld).

type Ring = [number, number][];

/** Back-of-footpath line along the west side of Park Crescent (5.2 m off the centre line), S to N. */
const WALL: Ring = [
  [288.4, 306.8], [294.0, 316.2], [295.2, 323.7], [294.2, 353.3], [292.2, 384.2], [292.2, 393.0],
  [289.6, 399.4], [287.2, 403.0], [281.2, 411.0], [272.3, 424.0],
];
const WALL_H = 3.0;
/** slope profile across the bank: (distance from the wall face, height) */
const PROFILE: [number, number][] = [[0.35, WALL_H + 0.1], [4, 5.0], [9, 7.6], [13, 9.6]];
/** tiles inside this distance from the wall are cut below 8 m (mask G); beyond it they stay whole */
export const PEARLS_CLIP_T = 10;

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** wall line offset by t metres into the hill (mitred) */
function offsetLine(t: number): Ring {
  return WALL.map((p, i) => {
    const ns: [number, number][] = [];
    for (const [a, b] of [[WALL[i - 1], p], [p, WALL[i + 1]]] as const) {
      if (!a || !b) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      ns.push([dz / L, -dx / L]); // +x (west, into the hill) for a northbound line
    }
    let nx = ns.reduce((s, n) => s + n[0], 0), nz = ns.reduce((s, n) => s + n[1], 0);
    const L = Math.hypot(nx, nz);
    nx /= L; nz /= L;
    const c = Math.max(0.5, ns.reduce((s, n) => s + n[0] * nx + n[1] * nz, 0) / ns.length);
    return [p[0] + (nx * t) / c, p[1] + (nz * t) / c] as [number, number];
  });
}

/** strip polygon between two offsets (for the tile mask and collision) */
export function pearlsHillStrip(t0: number, t1: number): Ring {
  return [...offsetLine(t0), ...offsetLine(t1).reverse()];
}

export function chainLinkTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(150,156,150,1)';
  g.lineWidth = 2;
  for (let k = -64; k < 128; k += 16) {
    g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 64, 64); g.stroke();
    g.beginPath(); g.moveTo(k + 64, 0); g.lineTo(k, 64); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildPearlsHill(scene: THREE.Scene): { collide: Ring } {
  const group = new THREE.Group();
  group.name = 'pearls-hill';
  const tl = textureLoader;
  const load = (u: string, srgb: boolean) => {
    const t = tl.load(u);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  // ---- wall face + coping: concrete, darkened by weep stains and a damp foot
  const wp: number[] = [], wn: number[] = [], wu: number[] = [], wc: number[] = [];
  const face = (a: number[], b: number[], c: number[], d: number[], n: number[], ua: number[], ub: number[], uc: number[], ud: number[], ca: number, cb: number, cc: number, cd: number) => {
    for (const [p, u, k] of [[a, ua, ca], [b, ub, cb], [c, uc, cc], [a, ua, ca], [c, uc, cc], [d, ud, cd]] as [number[], number[], number][]) {
      wp.push(...p); wn.push(...n); wu.push(...u);
      wc.push(0.78 * k, 0.8 * k, 0.74 * k);
    }
  };
  const inner = offsetLine(0.35);
  let s = 0;
  for (let i = 0; i < WALL.length - 1; i++) {
    const [ax, az] = WALL[i], [bx, bz] = WALL[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    const n = [-(bz - az) / L, 0, (bx - ax) / L]; // faces the road
    const steps = Math.max(1, Math.round(L / 1.6));
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps, t1 = (k + 1) / steps;
      const p0 = [ax + (bx - ax) * t0, az + (bz - az) * t0], p1 = [ax + (bx - ax) * t1, az + (bz - az) * t1];
      const u0 = (s + L * t0) / 3, u1 = (s + L * t1) / 3;
      // weep stains: some panels run darker from the top, all are damp at the foot
      const st0 = 0.48 + hash(i * 31 + k) * 0.34, st1 = 0.48 + hash(i * 31 + k + 1) * 0.34;
      face([p0[0], 0, p0[1]], [p0[0], WALL_H, p0[1]], [p1[0], WALL_H, p1[1]], [p1[0], 0, p1[1]], n, [u0, 0], [u0, WALL_H / 3], [u1, WALL_H / 3], [u1, 0], 0.4, st0, st1, 0.4);
    }
    // coping
    const ia = inner[i], ib = inner[i + 1];
    face([ax, WALL_H, az], [ia[0], WALL_H + 0.1, ia[1]], [ib[0], WALL_H + 0.1, ib[1]], [bx, WALL_H, bz], [0, 1, 0], [s / 3, 0], [s / 3, 0.1], [(s + L) / 3, 0.1], [(s + L) / 3, 0], 0.95, 0.95, 0.95, 0.95);
    s += L;
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  wg.setAttribute('normal', new THREE.Float32BufferAttribute(wn, 3));
  wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2));
  wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  const wallMat = new THREE.MeshStandardMaterial({
    map: load('/textures/pbr/civ_concrete_diff.jpg', true),
    normalMap: load('/textures/pbr/civ_concrete_nor.jpg', false),
    roughnessMap: load('/textures/pbr/civ_concrete_rough.jpg', false),
    vertexColors: true,
    color: '#a3a59c', // old, rain-darkened concrete
    side: THREE.DoubleSide,
  });
  const wall = new THREE.Mesh(wg, wallMat);
  wall.name = 'pearls-wall';
  wall.receiveShadow = true;
  wall.castShadow = true;
  group.add(wall);

  // ---- grass embankment: rows of the profile, a little ground noise, world-space UVs
  const rows = PROFILE.map(([t, y]) => ({ line: offsetLine(t), y }));
  const gp: number[] = [], gu: number[] = [];
  const vtx = (x: number, y: number, z: number) => {
    const yy = y + (hash(Math.round(x * 3) * 0.71 + Math.round(z * 3) * 1.37) - 0.5) * 0.25;
    gp.push(x, yy, z);
    gu.push(x / 3, z / 3);
  };
  for (let r = 0; r < rows.length - 1; r++)
    for (let i = 0; i < WALL.length - 1; i++) {
      const a = rows[r].line[i], b = rows[r].line[i + 1], c = rows[r + 1].line[i + 1], d = rows[r + 1].line[i];
      const ya = rows[r].y, yc = rows[r + 1].y;
      vtx(a[0], ya, a[1]); vtx(c[0], yc, c[1]); vtx(b[0], ya, b[1]);
      vtx(a[0], ya, a[1]); vtx(d[0], yc, d[1]); vtx(c[0], yc, c[1]);
    }
  // end caps down to the street where the bank meets the corner plots
  for (const i of [0, WALL.length - 1]) {
    for (let r = 0; r < rows.length - 1; r++) {
      const a = rows[r].line[i], b = rows[r + 1].line[i];
      vtx(a[0], 0, a[1]); vtx(a[0], rows[r].y, a[1]); vtx(b[0], rows[r + 1].y, b[1]);
      vtx(a[0], 0, a[1]); vtx(b[0], rows[r + 1].y, b[1]); vtx(b[0], 0, b[1]);
    }
  }
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2));
  gg.computeVertexNormals();
  const grassMat = new THREE.MeshStandardMaterial({
    map: load('/textures/pbr/civ_grass_diff.jpg', true),
    normalMap: load('/textures/pbr/civ_grass_nor.jpg', false),
    roughness: 1,
    color: '#9cb27e',
    side: THREE.DoubleSide,
  });
  weatherGrass(grassMat);
  const grass = new THREE.Mesh(gg, grassMat);
  grass.name = 'pearls-slope';
  grass.receiveShadow = true;
  group.add(grass);

  // ---- chain-link fence on the coping: galvanised posts, top rail, mesh
  const fenceH = 1.8;
  const posts: THREE.BufferGeometry[] = [];
  const fp: number[] = [], fu: number[] = [];
  const top = offsetLine(0.2);
  let fs = 0;
  // (only the southern run, by the low annex; further north the grass runs straight off the coping)
  for (let i = 0; i < top.length - 1; i++) {
    const [ax, az] = top[i], [bx, bz] = top[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    const y0 = WALL_H + 0.1;
    if (bz > 330) break;
    fp.push(ax, y0, az, bx, y0, bz, bx, y0 + fenceH, bz, ax, y0, az, bx, y0 + fenceH, bz, ax, y0 + fenceH, az);
    fu.push(fs / 0.5, 0, (fs + L) / 0.5, 0, (fs + L) / 0.5, fenceH / 0.5, fs / 0.5, 0, (fs + L) / 0.5, fenceH / 0.5, fs / 0.5, fenceH / 0.5);
    const n = Math.max(1, Math.round(L / 2.5));
    for (let k = 0; k <= n; k++) {
      if (k === n && i < top.length - 2) continue;
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      const pg = new THREE.CylinderGeometry(0.03, 0.03, fenceH + 0.05, 6);
      pg.translate(x, y0 + fenceH / 2, z);
      posts.push(pg);
    }
    const rail = new THREE.CylinderGeometry(0.02, 0.02, L, 5);
    rail.rotateZ(Math.PI / 2);
    rail.rotateY(-Math.atan2(bz - az, bx - ax));
    rail.translate((ax + bx) / 2, y0 + fenceH, (az + bz) / 2);
    posts.push(rail);
    fs += L;
  }
  const steel = new THREE.MeshStandardMaterial({ color: '#9da29e', metalness: 0.6, roughness: 0.5 });
  const pm = new THREE.Mesh(mergeGeometries(posts.map((g) => g.toNonIndexed())), steel);
  pm.name = 'pearls-fence-posts';
  group.add(pm);
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  mg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
  mg.computeVertexNormals();
  const mesh = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ map: chainLinkTexture(), alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.6, color: '#c4c8c4' }));
  mesh.name = 'pearls-fence-mesh';
  group.add(mesh);

  // ---- shrubs and ferns along the top of the wall and scattered up the bank
  const shrubs: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 3; r++) {
    const t = [1.4, 5.5, 10][r];
    const line = offsetLine(t);
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      for (let d = 1; d < L; d += r === 0 ? 3.2 : 6.5) {
        const h0 = hash(i * 17.3 + d * 3.1 + r * 101);
        if (h0 < (r === 0 ? 0.25 : 0.45)) continue;
        const x = ax + ((bx - ax) * d) / L, z = az + ((bz - az) * d) / L;
        const y = PROFILE.reduce((acc, [pt, py], k) => (k > 0 && t >= PROFILE[k - 1][0] && t <= pt ? PROFILE[k - 1][1] + ((py - PROFILE[k - 1][1]) * (t - PROFILE[k - 1][0])) / (pt - PROFILE[k - 1][0]) : acc), WALL_H);
        shrubs.push(shrubClump(x, y, z, 0.9 + h0 * 0.9, 1.0 + h0 * 1.1, i * 7 + d + r * 13, false, h0 * 6));
      }
    }
  }
  if (shrubs.length) {
    const sm = new THREE.Mesh(mergeGeometries(shrubs), leafCardMaterial('/textures/foliage/shrub_atlas.png', '#c8d6b0'));
    sm.name = 'pearls-shrubs';
    group.add(sm);
  }

  scene.add(group);
  return { collide: pearlsHillStrip(-0.1, 13) };
}
