// Stainless steel as it looks in a working kopitiam, and the room it has to mirror.
//
//   steelTile()   a 0.5 m repeating surface of brushed 304 sheet: grain along u, wiped arcs, fingerprints
//                 in clusters, dried water spots with mineral rims, scratches across the grain, a film
//                 of grease in patches, faint oil-canning. Albedo, roughness, normal, metalness (bake.ts).
//   roomEnv()     what a steel surface behind the counter reflects: a box room raytraced into a small
//                 HDR panorama (cream wall tiles with grout, a maroon band, shelves of coloured tins, the
//                 bright door to the street, fluorescent tubes in the ceiling, a red quarry floor). Without
//                 it a metal can only reflect the sky (wrong indoors) or nothing (grey plastic).
//   dent()        oil-canning and knocks in a part already in room space: positions pushed a fraction
//                 of a millimetre, normals bent by the slope of the same field, so the reflections wobble
//                 the way they do on real sheet.
//   steel()       add a part in the 'steel' material: room-space metres for uv (grain horizontal on
//                 fronts, along `grain` on tops), dents, a vertex shade for grime.
// The material ('steel', setup.ts) is physical with anisotropy along the grain and metalness 1.
import * as THREE from 'three';
import { bakeTile, type Surf } from './bake';
import { tint, type Geo, type RoomKit } from './geo';
import { fbm, hash2, lcg, mix, smooth, vnoise, vnoise2 } from './noise';

// ------------------------------------------------------------------ the surface
const live = new Map<number, { s: Surf; n: number }>();
/** Brushed stainless, 0.5 m repeat. Shared; give it back with releaseSteel(). */
export function steelTile(size = 512): Surf {
  let e = live.get(size);
  if (!e) live.set(size, (e = { s: bakeSteel(size), n: 0 }));
  e.n++;
  return e.s;
}
export function releaseSteel(s: Surf) {
  for (const [k, e] of live)
    if (e.s === s && --e.n <= 0) {
      s.map.dispose();
      s.normal.dispose();
      live.delete(k);
    }
}

function bakeSteel(N: number): Surf {
  const METRES = 0.5;
  const px = N / METRES; // texels per metre
  // marks are stamped into fields first (wrapping), then read per texel
  const rough = new Float32Array(N * N), dark = new Float32Array(N * N), mineral = new Float32Array(N * N), hgt = new Float32Array(N * N);
  const rnd = lcg(404);
  const stamp = (cx: number, cy: number, rad: number, f: (dx: number, dy: number, i: number) => void) => {
    const r = Math.ceil(rad);
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const ix = (((Math.round(cx) + x) % N) + N) % N, iy = (((Math.round(cy) + y) % N) + N) % N;
        f(Math.round(cx) + x - cx, Math.round(cy) + y - cy, iy * N + ix);
      }
  };
  // fingerprints: a hand laid flat or a thumb and two fingers, each print an ellipse of ridges, oily
  const prints = 9;
  for (let h = 0; h < prints; h++) {
    const hx = rnd() * N, hy = rnd() * N, ang = rnd() * Math.PI * 2, n = 2 + Math.floor(rnd() * 3);
    for (let f = 0; f < n; f++) {
      const a = ang + (f - n / 2) * 0.32, d = 0.03 * px;
      const cx = hx + Math.cos(a) * d, cy = hy + Math.sin(a) * d;
      const ra = (0.006 + rnd() * 0.003) * px, rb = ra * (1.4 + rnd() * 0.5), rot = a + Math.PI / 2 + (rnd() - 0.5) * 0.4, str = 0.25 + rnd() * 0.45;
      const ox = rnd() * 3;
      stamp(cx, cy, rb + 2, (dx, dy, i) => {
        const x = dx * Math.cos(rot) + dy * Math.sin(rot), y = -dx * Math.sin(rot) + dy * Math.cos(rot);
        const wob = 1 + 0.35 * (vnoise(x * 0.4 + ox * 9, y * 0.4, 0, 31) - 0.5);
        const q = Math.hypot(x / ra, y / rb) * wob;
        if (q > 1) return;
        const ridge = 0.5 + 0.5 * Math.sin(Math.hypot(x, y * 0.85) * 2.2 + ox);
        // a print is smeared, strongest at its ball and gone at its edge
        const fall = smooth(1, 0.2, q) * str * (0.6 + 0.4 * vnoise(x * 0.25, y * 0.25, 0, 33));
        rough[i] += 0.1 * fall * (0.6 + 0.4 * ridge);
        dark[i] += 0.015 * fall * ridge;
      });
    }
  }
  // wipes: arcs of a cloth swung from the wrist, leaving streaks of a different sheen
  for (let k = 0; k < 5; k++) {
    const cx = rnd() * N, cy = rnd() * N, R = (0.12 + rnd() * 0.2) * px, a0 = rnd() * 6.3, span = 0.8 + rnd() * 1.4, wdt = (0.04 + rnd() * 0.05) * px;
    const steps = Math.ceil(R * span / 2);
    for (let s = 0; s < steps; s++) {
      const a = a0 + (s / steps) * span;
      const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      // each wipe is a few thin streaks across its width
      for (let t = 0; t < 7; t++) {
        const o = (t / 6 - 0.5) * wdt, sx = x + Math.cos(a) * o, sy = y + Math.sin(a) * o, w = (hash2(k, t, 7) - 0.3) * 0.045;
        stamp(sx, sy, 1.2, (dx, dy, i) => {
          const f = Math.max(0, 1 - Math.hypot(dx, dy) / 1.6);
          rough[i] += w * f * 0.25;
        });
      }
    }
  }
  // water: dried drops and splash rings, a mineral rim and a matt patch inside
  for (let k = 0; k < 34; k++) {
    // drops fall in splashes: a few together
    const gx = rnd() * N, gy = rnd() * N, nn = 1 + Math.floor(rnd() * 4);
    for (let q = 0; q < nn; q++) {
      const cx = gx + (rnd() - 0.5) * 0.03 * px, cy = gy + (rnd() - 0.5) * 0.03 * px, r = (0.0008 + rnd() ** 3 * 0.005) * px, str = 0.25 + rnd() * 0.5;
      stamp(cx, cy, r * 1.5 + 2, (dx, dy, i) => {
        const a = Math.atan2(dy, dx);
        const d = Math.hypot(dx, dy) / (r * (1 + 0.3 * (vnoise(Math.cos(a) * 2 + k, Math.sin(a) * 2 + q, 0, 41) - 0.5)));
        if (d > 1.2) return;
        const rim = Math.exp(-(((d - 0.95) / 0.12) ** 2));
        mineral[i] += 0.3 * rim * str;
        rough[i] += (0.05 * smooth(1.05, 0.8, d) + 0.12 * rim) * str;
      });
    }
  }
  // a tide line where a puddle dried
  for (let k = 0; k < 0; k++) {
    const cx = rnd() * N, cy = rnd() * N, r = (0.03 + rnd() * 0.04) * px;
    stamp(cx, cy, r * 1.4, (dx, dy, i) => {
      const a = Math.atan2(dy, dx), wob = 1 + 0.18 * (vnoise(a * 3 + 10, k, 0, 5) - 0.5) + 0.06 * Math.sin(a * 7 + k);
      const d = Math.hypot(dx, dy) / (r * wob);
      const rim = Math.exp(-(((d - 1) / 0.03) ** 2));
      mineral[i] += 0.12 * rim;
      rough[i] += 0.03 * smooth(1.02, 0.6, d) + 0.06 * rim;
    });
  }
  // scratches across the grain: fine bright lines, a few deeper ones
  for (let k = 0; k < 110; k++) {
    const x0 = rnd() * N, y0 = rnd() * N, a = rnd() < 0.6 ? (rnd() - 0.5) * 0.5 : rnd() * Math.PI, len = (0.004 + rnd() ** 2 * 0.06) * px, deep = rnd() < 0.05;
    const n = Math.ceil(len * 2);
    for (let s = 0; s <= n; s++) {
      const t = s / n, x = x0 + Math.cos(a) * len * t + Math.sin(t * 9 + k) * 0.6, y = y0 + Math.sin(a) * len * t;
      const fade = Math.sin(t * Math.PI);
      stamp(x, y, 1, (dx, dy, i) => {
        const f = Math.max(0, 1 - Math.hypot(dx, dy)) * fade;
        rough[i] -= (deep ? 0.1 : 0.04) * f;
        hgt[i] -= (deep ? 0.00004 : 0.00001) * f;
        dark[i] += (deep ? 0.05 : 0) * f;
      });
    }
  }
  const cl = (x: number) => Math.max(0, Math.min(1, x));
  return bakeTile('steel', N, METRES, (u, v, p) => {
    const ix = Math.min(N - 1, Math.floor(u * N)), iy = Math.min(N - 1, Math.floor(v * N)), i = iy * N + ix;
    // grain: many thin lines along u at several scales, a long slow change of sheen between coils
    const g1 = vnoise2(u * 6, v * 700, 6, 700, 1), g2 = vnoise2(u * 18, v * 260, 18, 260, 2), g3 = vnoise2(u * 2, v * 90, 2, 90, 3);
    const grain = 0.5 * g1 + 0.3 * g2 + 0.2 * g3;
    const coil = fbm(u, v, 3, 3, 9);
    const grease = 0.35 * smooth(0.6, 0.88, fbm(u, v, 5, 4, 13));
    const dent = fbm(u, v, 4, 4, 21, 0.45);
    const tone = 0.74 + 0.05 * (coil - 0.5) + 0.07 * (grain - 0.5) - dark[i] - 0.05 * grease;
    const m = cl(mineral[i]);
    // stainless reads near neutral, a shade warm under grease; the mineral rims are chalky and not metal
    p.r = mix(tone * 1.0 * (1 + 0.01 * grease), 0.82, m);
    p.g = mix(tone * 1.005, 0.81, m);
    p.b = mix(tone * 1.0 * (1 - 0.02 * grease), 0.78, m);
    p.rough = cl(0.3 + 0.1 * (grain - 0.5) + 0.05 * (coil - 0.5) + rough[i] + 0.1 * grease);
    p.metal = 1 - 0.75 * m;
    p.h = 0.00025 * (dent - 0.5) + 0.000012 * (g1 - 0.5) + 0.000008 * (g2 - 0.5) + hgt[i];
  });
}

// ------------------------------------------------------------------ the room it mirrors
/**
 * A small HDR panorama of a kopitiam seen from behind its counter, raytraced in a box (w across x,
 * d along z, origin at counter height, the floor `floor` below and the ceiling `ceil` above). The door
 * is at -z. `night` dims the door to the street. Equirectangular, float, 256 x 128.
 */
export function roomEnv(o: { w?: number; d?: number; floor?: number; ceil?: number; night?: boolean } = {}): THREE.DataTexture {
  const W = 256, H = 128;
  const hw = (o.w ?? 4.6) / 2, hd = (o.d ?? 16) / 2, fl = -(o.floor ?? 0.92), ce = o.ceil ?? 2.6;
  const data = new Float32Array(W * H * 4);
  const tins = ['#c8352b', '#f2e6c0', '#1f4e8c', '#e8c43a', '#2f7a52', '#f4f0e6', '#b3261e', '#7a1f2b'];
  const rgb = (h: string) => new THREE.Color(h).convertSRGBToLinear();
  const tinC = tins.map(rgb);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const phi = ((x + 0.5) / W) * Math.PI * 2, th = ((y + 0.5) / H) * Math.PI;
      // three's equirect convention: u = atan(dir.z, dir.x) / 2pi + 0.5, v = asin(dir.y) / pi + 0.5 (v up)
      const dy = Math.cos(th), s = Math.sin(th);
      const dx = -Math.cos(phi) * s, dz = -Math.sin(phi) * s;
      let t = Infinity, face = '';
      const hit = (tt: number, f: string) => {
        if (tt > 0 && tt < t) {
          t = tt;
          face = f;
        }
      };
      if (dy > 1e-4) hit(ce / dy, 'c');
      if (dy < -1e-4) hit(fl / dy, 'f');
      if (dx > 1e-4) hit(hw / dx, 'x+');
      if (dx < -1e-4) hit(-hw / dx, 'x-');
      if (dz > 1e-4) hit(hd / dz, 'z+');
      if (dz < -1e-4) hit(-hd / dz, 'z-');
      const px = dx * t, py = dy * t, pz = dz * t;
      let c = new THREE.Color(0.3, 0.3, 0.3);
      if (face === 'c') {
        // painted ceiling with two rows of tubes running along the room
        c.setRGB(0.42, 0.42, 0.4);
        for (const tx of [-hw * 0.45, hw * 0.45]) {
          const along = ((pz + 100) % 1.6) / 1.6;
          if (Math.abs(px - tx) < 0.045 && along > 0.1 && along < 0.85) c.setRGB(14, 13.5, 12.5);
          else if (Math.abs(px - tx) < 0.09 && along > 0.08 && along < 0.87) c.setRGB(1.1, 1.1, 1.05); // diffuser
        }
      } else if (face === 'f') {
        const gx = Math.abs(((px + 100) % 0.2) - 0.1), gz = Math.abs(((pz + 100) % 0.2) - 0.1);
        const grout = gx > 0.093 || gz > 0.093;
        c = grout ? new THREE.Color(0.05, 0.04, 0.035) : new THREE.Color(0.2, 0.085, 0.055).multiplyScalar(0.85 + 0.3 * hash2(Math.floor(px * 5), Math.floor(pz * 5), 3));
      } else {
        // walls: tiled dado to 1.5 m above the floor, plaster over; a maroon band; shelves of tins at counter height
        const along = face[0] === 'x' ? pz : px, hY = py - fl;
        const gu = Math.abs(((along + 100) % 0.1) - 0.05), gv = Math.abs(((hY + 100) % 0.1) - 0.05);
        if (hY < 1.5) c = gu > 0.046 || gv > 0.046 ? new THREE.Color(0.32, 0.3, 0.27) : new THREE.Color(0.62, 0.6, 0.55);
        else c = new THREE.Color(0.5, 0.49, 0.46);
        if (hY > 1.5 && hY < 1.62) c.setRGB(0.18, 0.025, 0.03);
        if (hY < 0.12) c.setRGB(0.12, 0.05, 0.03);
        // shelves on the long walls: a steel board and a row of tins above it
        if (face[0] === 'x' && Math.abs(hY - 1.55) < 0.012) c.setRGB(0.55, 0.55, 0.55);
        if (face[0] === 'x' && hY > 1.56 && hY < 1.66 && Math.abs(pz) < 3) {
          const k = Math.floor((pz + 100) / 0.085);
          c = tinC[k % tinC.length].clone().multiplyScalar(0.7);
          if (((pz + 100) % 0.085) < 0.006) c.multiplyScalar(0.3);
        }
        // the counter's maroon front and the dark kick across the room
        if (face === 'x-' && hY < 1.0 && Math.abs(pz) < 2) c.setRGB(0.22, 0.03, 0.035);
        // the door: daylight on the street (or the five-foot way's lamps at night)
        if (face === 'z-' && Math.abs(px) < 1.1 && hY < 2.4) {
          c = o.night ? new THREE.Color(0.25, 0.2, 0.14) : new THREE.Color(2.2, 2.25, 2.3);
          if (hY > 2.2 || Math.abs(px) > 1.02) c.setRGB(0.15, 0.02, 0.025);
        }
        if (face === 'z+' && Math.abs(px) < 0.7 && hY < 2.1) c.setRGB(0.08, 0.075, 0.07); // the dark kitchen door
      }
      const i = ((H - 1 - y) * W + x) * 4;
      data[i] = c.r;
      data[i + 1] = c.g;
      data[i + 2] = c.b;
      data[i + 3] = 1;
    }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.name = 'roomEnv';
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------ shape
const _n = new THREE.Vector3();
/**
 * Dents in a part already in room space: `amp` metres of push along the normal from a field with
 * features about `size` metres across, plus a few sharp knocks (`knocks` per square metre).
 */
export function dent(g: Geo, amp = 0.0006, size = 0.12, seed = 1, knocks = 0): Geo {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const f = 1 / size;
  const field = (x: number, y: number, z: number) => vnoise(x * f + z * f * 0.7, y * f + z * f * 0.31, 0, seed) * 0.65 + vnoise(x * f * 2.3 - z * f * 1.9, y * f * 2.3 + z * 0.5, 0, seed + 1) * 0.35;
  const rnd = lcg(seed * 7 + 3);
  const box = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute);
  const sz = box.getSize(new THREE.Vector3());
  const area = sz.x * sz.y + sz.y * sz.z + sz.x * sz.z;
  const ks: [number, number, number, number][] = [];
  for (let k = 0; k < Math.round(knocks * area); k++) ks.push([box.min.x + rnd() * sz.x, box.min.y + rnd() * sz.y, box.min.z + rnd() * sz.z, 0.01 + rnd() * 0.025]);
  const e = 0.002;
  const F = (x: number, y: number, z: number) => {
    let v = (field(x, y, z) - 0.5) * amp;
    for (const [kx, ky, kz, r] of ks) {
      const d2 = ((x - kx) ** 2 + (y - ky) ** 2 + (z - kz) ** 2) / (r * r);
      if (d2 < 4) v -= amp * 2.2 * Math.exp(-d2 * 2);
    }
    return v;
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    _n.set(nor.getX(i), nor.getY(i), nor.getZ(i));
    const v = F(x, y, z);
    // slope of the field in the plane of the face bends the normal
    const gx = (F(x + e, y, z) - v) / e, gy = (F(x, y + e, z) - v) / e, gz = (F(x, y, z + e) - v) / e;
    const d = gx * _n.x + gy * _n.y + gz * _n.z;
    pos.setXYZ(i, x + _n.x * v, y + _n.y * v, z + _n.z * v);
    _n.set(_n.x - (gx - d * _n.x), _n.y - (gy - d * _n.y), _n.z - (gz - d * _n.z)).normalize();
    nor.setXYZ(i, _n.x, _n.y, _n.z);
  }
  return g;
}

/** A box w x h x d centred on the origin, cut into faces of about `step` metres so dents and shade have vertices to live on. */
export function panel(w: number, h: number, d: number, step = 0.04): Geo {
  const s = (a: number) => Math.max(1, Math.min(40, Math.round(a / step)));
  const g = new THREE.BoxGeometry(w, h, d, s(w), s(h), s(d));
  return g.toNonIndexed();
}

/** uv in metres of room space, grain along u: horizontal on fronts and sides, along `top` on faces looking up or down. */
export function uvSteel(g: Geo, top: 'x' | 'z' = 'x', ox = 0): Geo {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  let uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) g.setAttribute('uv', (uv = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2)));
  const s = 1 / 0.5;
  for (let i = 0; i < pos.count; i += 3) {
    // one projection per triangle, so a face never tears along its diagonal
    let ax = 0, ay = 0, az = 0;
    for (let k = i; k < i + 3; k++) {
      ax += Math.abs(nor.getX(k));
      ay += Math.abs(nor.getY(k));
      az += Math.abs(nor.getZ(k));
    }
    for (let k = i; k < i + 3; k++) {
      const x = pos.getX(k) + ox, y = pos.getY(k), z = pos.getZ(k);
      if (ay >= ax && ay >= az) top === 'z' ? uv.setXY(k, z * s, x * s) : uv.setXY(k, x * s, z * s);
      else if (ax >= az) uv.setXY(k, z * s, y * s);
      else uv.setXY(k, x * s, y * s);
    }
  }
  return g;
}

export interface SteelOpts {
  /** grain on faces looking up */
  top?: 'x' | 'z';
  /** dent amplitude (m), feature size (m), knocks per square metre */
  dent?: [number, number, number?];
  seed?: number;
  /** grime: multiply per vertex (room space) */
  shade?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number;
  colour?: THREE.ColorRepresentation;
}
/** Add a part in brushed stainless. `m` places it in the room. */
export function steel(kit: RoomKit, g: Geo, m: THREE.Matrix4 | null, o: SteelOpts = {}) {
  if (g.index) g = g.toNonIndexed();
  if (m) g.applyMatrix4(m);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (o.dent && kit.lod === 0) dent(g, o.dent[0], o.dent[1], o.seed ?? 1, o.dent[2] ?? 0);
  uvSteel(g, o.top ?? 'x', (o.seed ?? 0) * 0.37);
  tint(g, o.colour ?? '#ffffff', o.shade);
  kit.add('steel', g);
}
/** A typical grime shade for steel near a floor: darker toward the kick and in the bottom 10 cm. */
export const floorGrime = (floor = 0) => (_x: number, y: number) => 0.72 + 0.28 * smooth(floor, floor + 0.14, y);
