// The food on the hawker tables as real geometry: noodles as strands with depth over a bed, broth
// with a meniscus and floating oil, rice as a grained mound, and what goes on top (fishballs,
// sliced fish cake, a halved egg, prawns, sliced chicken, char siew, greens, spring onion, fried
// shallots, sambal, lime). One merged, vertex-coloured mesh per dish and level of detail, drawn
// instanced; the broth is a separate glossy surface tinted per dish.
//
// Dish names are the game's own (hawkerArt DishKind). Triangles per dish: about 2 500 to 6 500 at
// lod 0 (strands are most of it), 150 to 450 at lod 1 (no strands: the bed's texture stands in).
import * as THREE from 'three';
import * as G from './propGeo';
import { SET, SET_SIZE, type Reg } from './tableTex';
import { bowlInnerR, flatUv, merge, planar, tint, toReg, PLATE_WELL_Y, type Lod } from './tableGeo';
import type { FoodClass } from './tableLayout';

function lcg(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function put(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.BufferGeometry {
  _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'));
  g.applyMatrix4(_m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)));
  return g;
}
const hex = (c: string) => new THREE.Color(c);

interface StrandOpts {
  n: number;
  len: number;
  /** radius of a round strand, or half-thickness of a flat one */
  r: number;
  /** flat noodles: full width */
  flat?: number;
  colour: string;
  /** heap radius, base height and height at the middle */
  R: number;
  base: number;
  h: number;
  cx?: number;
  cz?: number;
  /** how straight (bean sprouts, chives) */
  stiff?: number;
}

class Dish {
  parts: THREE.BufferGeometry[] = [];
  r: () => number;
  constructor(readonly lod: Lod, seed: number) {
    this.r = lcg(seed);
  }
  add(g: THREE.BufferGeometry) {
    this.parts.push(g);
    return g;
  }
  seg(hi: number, lo: number) {
    return this.lod ? lo : hi;
  }

  /** A bed for the heap: a low mound carrying the tangle texture, so there is no seeing through the strands. */
  bed(o: { R: number; base: number; h: number; colour: string; cx?: number; cz?: number; reg?: Reg; lump?: number; rep?: number }) {
    const rings = this.seg(6, 3), segs = this.seg(22, 9);
    const pos: number[] = [0, o.base + o.h, 0], idx: number[] = [];
    const lump = o.lump ?? 0.12;
    for (let i = 1; i <= rings; i++) {
      const q = i / rings;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const wob = 1 + (this.r() - 0.5) * lump;
        pos.push(Math.cos(a) * o.R * q * wob, o.base + o.h * Math.pow(1 - q * q, 0.75) * (1 + (this.r() - 0.5) * lump * 2) * (i === rings ? 0 : 1), Math.sin(a) * o.R * q * wob);
      }
    }
    for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
    for (let i = 1; i < rings; i++)
      for (let s = 0; s < segs; s++) {
        const a = 1 + (i - 1) * segs + s, b = 1 + (i - 1) * segs + ((s + 1) % segs), c = a + segs, d = b + segs;
        idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const k = o.rep ?? 1;
    planar(g, o.reg ?? SET.noodlebed, SET_SIZE, -o.R * k, o.R * k, -o.R * k, o.R * k);
    tint(g, o.colour);
    put(g, o.cx ?? 0, 0, o.cz ?? 0);
    return this.add(g);
  }

  /** Noodles: each strand a tube (or ribbon) wandering over the heap, its ends tucked in. Lod 0 only. */
  strands(o: StrandOpts) {
    if (this.lod) return;
    const K = o.stiff ? 5 : 22;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    const c0 = hex(o.colour);
    const T = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const reg = SET.noodle;
    for (let n = 0; n < o.n; n++) {
      const rho0 = Math.sqrt(this.r()) * o.R * 0.82, th = this.r() * 6.283;
      let x = Math.cos(th) * rho0, z = Math.sin(th) * rho0;
      let phi = this.r() * 6.283, curv = (this.r() - 0.5) * 70;
      const layer = 0.5 + this.r() * 0.55;
      const ds = (o.len * (0.7 + this.r() * 0.6)) / K;
      const pts: THREE.Vector3[] = [];
      const wob = this.r() * 6.28;
      for (let k = 0; k <= K; k++) {
        const rho = Math.hypot(x, z), q = Math.min(1, rho / o.R);
        const tuck = Math.min(k, K - k) < 2 ? (2 - Math.min(k, K - k)) * 0.003 : 0;
        const y = o.base + o.h * Math.pow(1 - q * q, 0.75) * layer + Math.sin(k * 0.8 + wob) * 0.0018 + o.r - tuck;
        pts.push(new THREE.Vector3(x, y, z));
        if (!o.stiff) {
          // curvature drifts slowly: long lazy loops, never a kink
          curv += (this.r() - 0.5) * 22;
          curv = Math.max(-75, Math.min(75, curv));
          // steer back toward the middle near the edge of the heap
          if (rho > o.R * 0.78) {
            const want = Math.atan2(-z, -x);
            let d = want - phi;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            phi += d * 0.3;
          }
          phi += curv * ds;
        } else phi += (this.r() - 0.5) * 0.25;
        x += Math.cos(phi) * ds;
        z += Math.sin(phi) * ds;
      }
      const v0 = pos.length / 3;
      const shade = 0.86 + this.r() * 0.2;
      const hw = o.flat ? o.flat / 2 : o.r, hh = o.r;
      for (let k = 0; k <= K; k++) {
        T.copy(pts[Math.min(K, k + 1)]).sub(pts[Math.max(0, k - 1)]).normalize();
        B.crossVectors(T, up).normalize();
        N.crossVectors(B, T).normalize();
        for (let s = 0; s < 4; s++) {
          // round: a diamond with smooth normals; flat: a rectangle
          const a = o.flat ? [[1, 1], [-1, 1], [-1, -1], [1, -1]][s] : [[1, 0], [0, 1], [-1, 0], [0, -1]][s];
          const p = pts[k];
          pos.push(p.x + B.x * a[0] * hw + N.x * a[1] * hh, p.y + B.y * a[0] * hw + N.y * a[1] * hh, p.z + B.z * a[0] * hw + N.z * a[1] * hh);
          const nx = B.x * a[0] * (o.flat ? 0.35 : 1) + N.x * a[1], ny = B.y * a[0] * (o.flat ? 0.35 : 1) + N.y * a[1], nz = B.z * a[0] * (o.flat ? 0.35 : 1) + N.z * a[1];
          const nl = Math.hypot(nx, ny, nz) || 1;
          nor.push(nx / nl, ny / nl, nz / nl);
          uv.push((reg.x + 2 + (k / K) * (reg.w - 4)) / SET_SIZE, 1 - (reg.y + 2 + (s / 4) * (reg.h - 4)) / SET_SIZE);
          col.push(c0.r * shade, c0.g * shade, c0.b * shade);
        }
      }
      for (let k = 0; k < K; k++)
        for (let s = 0; s < 4; s++) {
          const a = v0 + k * 4 + s, b = v0 + k * 4 + ((s + 1) % 4), c = a + 4, d = b + 4;
          idx.push(a, c, b, b, c, d);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    put(g, o.cx ?? 0, 0, o.cz ?? 0);
    this.add(g);
  }

  ball(r: number, colour: string, reg: Reg = SET.plain, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.SphereGeometry(r, this.seg(12, 6), this.seg(8, 4)).scale(sx, sy, sz);
    return tint(flatUv(g, reg, SET_SIZE), colour, 0.08, Math.floor(this.r() * 1e5));
  }
  /** Textured lump (fried chicken, begedil, wanton): a ball whose skin carries a region of the atlas. */
  lump(r: number, colour: string, reg: Reg, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.SphereGeometry(r, this.seg(12, 6), this.seg(8, 4));
    const p = g.getAttribute('position');
    const rr = lcg(Math.floor(this.r() * 1e6));
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
      if (!seen.has(key)) seen.set(key, 0.86 + rr() * 0.28);
      const f = seen.get(key)!;
      p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
    }
    g.computeVertexNormals();
    g.scale(sx, sy, sz);
    return tint(toReg(g, reg, SET_SIZE), colour);
  }
  /** A slice: thin, slightly arched, its top face carrying a region (fish cake, char siew, chicken, fish). */
  slab(w: number, d: number, t: number, reg: Reg, colour: string, arch = 0.15) {
    const g = new THREE.BoxGeometry(w, t, d, this.seg(4, 1), 1, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - (p.getX(i) * p.getX(i) * arch) / w);
    g.computeVertexNormals();
    // top and bottom faces take the whole region; the thin sides take its edge
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getZ(i) / d + 0.5);
    return tint(toReg(g, reg, SET_SIZE), colour);
  }
  /** Half a boiled egg, cut face up. */
  eggHalf(shell = '#fbf8ee') {
    const dome = new THREE.SphereGeometry(1, this.seg(14, 7), this.seg(6, 3), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.021, 0.019, 0.027);
    tint(flatUv(dome, SET.plain, SET_SIZE), shell);
    const face = new THREE.CircleGeometry(1, this.seg(18, 8)).rotateX(-Math.PI / 2).scale(0.021, 1, 0.027);
    tint(planar(face, SET.egg, SET_SIZE, -0.021, 0.021, -0.027, 0.027), '#ffffff');
    return merge([dome, face]).translate(0, 0.019, 0);
  }
  /** A leaf: long, cupped, bent over; both sides drawn. */
  leaf(len: number, wid: number, colour: string, curl = 0.3) {
    const nx = this.seg(3, 1), nz = this.seg(6, 2);
    const g = new THREE.PlaneGeometry(wid, len, nx, nz).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / wid, z = p.getZ(i) / len + 0.5;
      const taper = 0.35 + 0.65 * Math.sin(Math.min(1, z * 1.15) * Math.PI * 0.85 + 0.2);
      p.setX(i, p.getX(i) * taper);
      p.setY(i, x * x * wid * 0.9 + Math.sin(z * Math.PI) * len * curl * 0.25 + Math.sin(z * 9 + x * 5) * 0.0012);
    }
    g.computeVertexNormals();
    const back = g.clone();
    back.setIndex(Array.from(back.index!.array).reverse());
    const bn = back.getAttribute('normal');
    for (let i = 0; i < bn.count; i++) bn.setXYZ(i, -bn.getX(i), -bn.getY(i), -bn.getZ(i));
    return tint(toReg(merge([g, back]), SET.leaf, SET_SIZE), colour);
  }
  ring(R: number, t: number, colour: string) {
    const g = new THREE.TorusGeometry(R, t, 4, this.seg(9, 5)).rotateX(Math.PI / 2);
    return tint(flatUv(g, SET.gloss, SET_SIZE), colour, 0.15, Math.floor(this.r() * 1e5));
  }
  /** Scatter small flakes (fried shallots, minced meat, peanuts, egg bits) over a disc following `y(x, z)`. Lod 0 only. */
  bits(n: number, size: number, colours: string[], R: number, y: (x: number, z: number) => number, cx = 0, cz = 0, reg: Reg = SET.matte, flat = 0.45) {
    if (this.lod) n = Math.ceil(n / 6);
    for (let i = 0; i < n; i++) {
      const a = this.r() * 6.283, d = Math.sqrt(this.r()) * R;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const g = new THREE.TetrahedronGeometry(size * (0.6 + this.r() * 0.8));
      tint(flatUv(g, reg, SET_SIZE), colours[Math.floor(this.r() * colours.length)], 0.2, i + 3);
      this.add(put(g, x, y(x, z) + size * 0.3, z, this.r() * 3, this.r() * 6, this.r() * 3, 1, flat, 1 + this.r()));
    }
  }
  prawn() {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = -0.4 + (i / 8) * 4.2;
      const rad = 0.013 * (1 - i * 0.035);
      pts.push(new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), this.seg(12, 5), 0.0062, this.seg(7, 4), false);
    // taper toward the tail
    const p = g.getAttribute('position'), uv = g.getAttribute('uv');
    const centre = new THREE.CatmullRomCurve3(pts);
    const c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i);
      centre.getPoint(Math.min(1, Math.max(0, u)), c);
      const k = 1 - 0.62 * u * u;
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k);
    }
    g.computeVertexNormals();
    return tint(toReg(g, SET.prawn, SET_SIZE), '#ffffff').translate(0, 0.006, 0);
  }
  /** A grained or lumpy mound (rice, sambal, minced meat, cabbage). */
  mound(R: number, h: number, reg: Reg, colour: string, lump = 0.1, rep = 1) {
    const d = new Dish(this.lod, Math.floor(this.r() * 1e6) + 1);
    d.bed({ R, base: 0, h, colour, reg, lump, rep });
    return d.parts[0];
  }
  /** Half a calamansi lime, cut face up. */
  lime() {
    const dome = new THREE.SphereGeometry(0.013, this.seg(10, 6), this.seg(5, 3), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    tint(flatUv(dome, SET.plain, SET_SIZE), '#4f8a22');
    const face = new THREE.CircleGeometry(0.0125, this.seg(12, 6)).rotateX(-Math.PI / 2);
    tint(planar(face, SET.cucumber, SET_SIZE, -0.0125, 0.0125, -0.0125, 0.0125), '#f2f0a0');
    return merge([dome, face]).translate(0, 0.013, 0);
  }
  disc(r: number, t: number, reg: Reg, colour: string) {
    const g = new THREE.CylinderGeometry(r, r, t, this.seg(16, 7));
    return tint(planar(g, reg, SET_SIZE, -r, r, -r, r), colour).translate(0, t / 2, 0);
  }
  cube(w: number, h: number, d: number, reg: Reg, colour: string) {
    const g = this.lod ? new THREE.BoxGeometry(w, h, d) : G.roundBoxGeo(w, h, d, Math.min(w, h, d) * 0.18, 2).clone();
    return tint(planar(g, reg, SET_SIZE, -w / 2, w / 2, -d / 2, d / 2), colour).translate(0, h / 2, 0);
  }
  /** Fried egg: a thin ragged white with a glossy yolk. */
  friedEgg() {
    const white = this.mound(0.038, 0.004, SET.gloss, '#fbf8ee', 0.3);
    const yolk = this.ball(0.012, '#f0a21a', SET.gloss, 1, 0.5, 1).translate(0.004, 0.006, 0.002);
    return merge([white, yolk]);
  }
  build(): THREE.BufferGeometry {
    return merge(this.parts);
  }
}

// ------------------------------------------------------------------ the dishes
export interface Served {
  food: THREE.BufferGeometry;
  /** the liquid surface: colour, level above the bowl's foot, extra roughness for thick gravies */
  broth?: { colour: string; level: number };
}
const BROTH = 0.053;
const GREEN = '#a9b690'; // leaves take their colour from the leaf texture
const SPRING = ['#3f8f2a', '#6fb24a', '#2f7a22'];
const SHALLOT = ['#8a4a18', '#a8621e', '#6a3410'];

type Recipe = (d: Dish) => { colour: string; level: number } | void;

/** Noodle soups share a shape: an island of noodles in broth with the toppings round and on it. */
function soup(d: Dish, o: { noodle?: Partial<StrandOpts> & { colour: string }; second?: Partial<StrandOpts> & { colour: string }; h?: number }) {
  const R = 0.056, base = BROTH - 0.012, h = o.h ?? 0.026;
  const top = (x: number, z: number) => {
    const q = Math.min(1, Math.hypot(x, z) / R);
    return Math.max(BROTH, base + h * Math.pow(1 - q * q, 0.75));
  };
  if (o.noodle) {
    d.bed({ R, base, h: h * 0.82, colour: o.noodle.colour });
    d.strands({ n: 34, len: 0.15, r: 0.0017, R, base: base + 0.002, h, ...o.noodle });
    if (o.second) d.strands({ n: 14, len: 0.13, r: 0.0012, R, base: base + 0.004, h, ...o.second });
  }
  return { R, top };
}
/**
 * Sliced meat as it is plated: slices side by side, each leaning on the one before, the row
 * running to the diner's right from (x0, z0). A slice's long edge lies across the row.
 */
function shingle(d: Dish, n: number, make: () => THREE.BufferGeometry, x0: number, y: number, z0: number, step: number) {
  for (let i = 0; i < n; i++) d.add(put(make(), x0 + i * step, y + 0.002 + (i === 0 ? -0.002 : 0), z0 + Math.sin(i * 1.7) * 0.003, 0, Math.PI / 2 + Math.sin(i * 2.3) * 0.07, i === 0 ? 0.12 : 0.5));
}
/** Round the bowl at radius rho, angle a. */
const polar = (rho: number, a: number): [number, number] => [Math.cos(a) * rho, Math.sin(a) * rho];

const RECIPES: Record<string, Recipe> = {
  fishball_mee(d) {
    const { top } = soup(d, { noodle: { colour: '#e7c456' } });
    for (let i = 0; i < 4; i++) {
      const [x, z] = polar(0.047 + d.r() * 0.008, 0.3 + i * 0.62);
      d.add(put(d.ball(0.0135, '#e6dfcc', SET.gloss), x, BROTH + 0.003, z, 0, 0, 0, 1, 0.92, 1));
    }
    for (let i = 0; i < 3; i++) {
      const [x, z] = polar(0.04, 3.1 + i * 0.42);
      d.add(put(d.slab(0.036, 0.02, 0.0045, SET.fishcake, '#ffffff'), x, BROTH + 0.004 + i * 0.002, z, 0.25, -3.1 - i * 0.42 + 1.57, 0.1));
    }
    for (let i = 0; i < 2; i++) {
      const [x, z] = polar(0.04, 4.7 + i * 0.6);
      d.add(put(d.leaf(0.055, 0.022, GREEN), x, BROTH + 0.004, z, 0, 4.7 + i * 0.6 + 1.2, 0.15));
    }
    for (let i = 0; i < d.seg(9, 3); i++) {
      const [x, z] = polar(d.r() * 0.04, d.r() * 6.28);
      d.add(put(d.ring(0.0024, 0.0008, SPRING[i % 3]), x, top(x, z) + 0.004, z, d.r() * 0.6, d.r() * 3, d.r() * 0.6));
    }
    d.bits(26, 0.0022, SHALLOT, 0.04, top);
    for (let i = 0; i < d.seg(3, 1); i++) {
      const [x, z] = polar(0.02 + d.r() * 0.02, 1 + i * 2);
      d.add(put(d.ring(0.0035, 0.0011, '#c9201a'), x, top(x, z) + 0.004, z, 0.3, 0, 0.3));
    }
    return { colour: '#d8c38e', level: BROTH };
  },
  prawn_mee(d) {
    const { top } = soup(d, { noodle: { colour: '#e2b84c' }, second: { colour: '#f1ead6' } });
    for (let i = 0; i < 3; i++) {
      const [x, z] = polar(0.036, 0.4 + i * 0.75);
      d.add(put(d.prawn(), x, top(x, z) + 0.002, z, 0.2, i * 1.3, 0.1));
    }
    for (let i = 0; i < 3; i++) {
      const [x, z] = polar(0.04, 3.4 + i * 0.4);
      d.add(put(d.slab(0.034, 0.02, 0.004, SET.chicken, '#d9b9a2'), x, BROTH + 0.004 + i * 0.002, z, 0.2, -3.4 - i * 0.4 + 1.57, 0));
    }
    d.add(put(d.leaf(0.06, 0.02, GREEN), -0.01, BROTH + 0.005, 0.045, 0, 0.3, 0.1));
    d.strands({ n: 9, len: 0.035, r: 0.0011, colour: '#f3efe2', R: 0.03, base: BROTH, h: 0.022, cx: -0.02, cz: -0.02, stiff: 1 });
    d.bits(34, 0.0022, SHALLOT, 0.042, top);
    return { colour: '#9a5524', level: BROTH };
  },
  laksa(d) {
    const { top } = soup(d, { noodle: { colour: '#f2ead4', r: 0.0023, n: 26 }, h: 0.022 });
    for (let i = 0; i < 3; i++) {
      const [x, z] = polar(0.045, 0.2 + i * 0.7);
      d.add(put(d.cube(0.024, 0.016, 0.024, SET.tofu, '#ffffff'), x, BROTH - 0.006, z, 0.2, i, 0.15));
    }
    d.add(put(d.eggHalf(), -0.036, BROTH - 0.008, 0.026, 0.12, 0.8, 0.1));
    for (let i = 0; i < 2; i++) {
      const [x, z] = polar(0.036, 3.9 + i * 0.6);
      d.add(put(d.prawn(), x, BROTH + 0.002, z, 0.2, i * 2, 0));
    }
    for (let i = 0; i < 2; i++) {
      const [x, z] = polar(0.045, 5.1 + i * 0.4);
      d.add(put(d.slab(0.034, 0.02, 0.0045, SET.fishcake, '#ffffff'), x, BROTH + 0.004, z, 0.25, -5.1 + 1.57, 0.1));
    }
    d.add(put(d.mound(0.014, 0.009, SET.sauce, '#9a1c12', 0.3), 0.004, top(0.004, 0) + 0.002, 0));
    d.bits(40, 0.0026, ['#2f5a1e', '#3f6a22', '#27481a'], 0.05, top, 0, 0, SET.matte, 0.2);
    return { colour: '#d9772c', level: BROTH + 0.001 };
  },
  fish_soup(d) {
    const { top } = soup(d, { noodle: { colour: '#f3eedc', r: 0.0021, n: 14 }, h: 0.012 });
    for (let i = 0; i < 5; i++) {
      const [x, z] = polar(0.03 + (i % 2) * 0.014, 0.3 + i * 1.1);
      d.add(put(d.slab(0.04, 0.024, 0.007, SET.chicken, '#fbf7ee', 0.3), x, BROTH + 0.002 + (i % 2) * 0.003, z, 0.15, i * 1.3, 0.1));
    }
    for (let i = 0; i < 2; i++) {
      const [x, z] = polar(0.046, 2.2 + i * 2.6);
      d.add(put(d.ball(0.014, '#d9321e', SET.gloss, 1.25, 0.7, 0.8), x, BROTH + 0.003, z, 0, i * 2, 0.3));
    }
    for (let i = 0; i < 3; i++) {
      const [x, z] = polar(0.042, 4.2 + i * 0.5);
      d.add(put(d.leaf(0.05, 0.03, '#dff0b8', 0.5), x, BROTH + 0.004, z, 0, 4.2 + i * 0.5 + 1.4, 0.2));
    }
    d.bits(22, 0.0022, SHALLOT, 0.04, top);
    for (let i = 0; i < d.seg(8, 2); i++) {
      const [x, z] = polar(d.r() * 0.045, d.r() * 6.28);
      d.add(put(d.ring(0.0024, 0.0008, SPRING[i % 3]), x, top(x, z) + 0.003, z, d.r() * 0.5, 0, d.r() * 0.5));
    }
    return { colour: '#e6dfca', level: BROTH };
  },
  ban_mian(d) {
    const { top } = soup(d, { noodle: { colour: '#eadfb4', flat: 0.0055, r: 0.0008, n: 26 } });
    d.add(put(d.eggHalf(), 0.03, BROTH - 0.007, -0.028, 0.1, 2, 0.1));
    d.add(put(d.mound(0.02, 0.01, SET.sauce, '#8a6248', 0.35), -0.03, BROTH - 0.002, -0.022));
    for (let i = 0; i < 3; i++) {
      const [x, z] = polar(0.044, 1.6 + i * 0.55);
      d.add(put(d.leaf(0.055, 0.024, GREEN), x, BROTH + 0.004, z, 0, 1.6 + i * 0.55 + 1.3, 0.15));
    }
    d.bits(18, 0.004, ['#b9853a', '#a06a26', '#c99a4a'], 0.022, top, 0.01, 0.03, SET.fried, 0.3);
    for (let i = 0; i < 3; i++) d.add(put(d.slab(0.022, 0.012, 0.003, SET.matte, '#3a2618'), -0.004 + i * 0.012, top(0, 0.01) + 0.003, 0.012 - i * 0.008, 0.2, i, 0));
    return { colour: '#d8caa0', level: BROTH };
  },
  yong_tau_foo(d) {
    const { top } = soup(d, { noodle: { colour: '#f2eede', r: 0.0011, n: 26, len: 0.12 }, h: 0.012 });
    const cols = ['#f6f1e2', '#e0b060', '#f6f1e2', '#d9a04a'];
    for (let i = 0; i < 4; i++) {
      const [x, z] = polar(0.042, 0.3 + i * 0.8);
      d.add(put(d.cube(0.026, 0.016, 0.022, i % 2 ? SET.tofu : SET.plain, cols[i]), x, BROTH - 0.005, z, 0.15, i * 0.9, 0.1));
    }
    for (let i = 0; i < 2; i++) {
      const [x, z] = polar(0.04, 3.7 + i * 0.6);
      d.add(put(d.ball(0.01, i ? '#2f7a2a' : '#c9241a', SET.gloss, 2.6, 0.8, 0.9), x, BROTH + 0.003, z, 0, 3.7 + i, 0.1));
    }
    for (let i = 0; i < 2; i++) {
      const [x, z] = polar(0.045, 5 + i * 0.55);
      d.add(put(d.ball(0.013, '#e6dfcc', SET.gloss), x, BROTH + 0.003, z));
    }
    d.add(put(d.leaf(0.06, 0.02, GREEN), 0, top(0, 0) + 0.003, 0.01, 0, 0.5, 0.1));
    d.bits(14, 0.0022, SHALLOT, 0.04, top);
    return { colour: '#e0d2a2', level: BROTH };
  },
  porridge(d) {
    const top = () => BROTH + 0.004;
    d.add(put(d.ball(0.016, '#2c2a26', SET.gloss, 1.2, 0.6, 0.8), 0.022, BROTH + 0.003, -0.02, 0.2, 0.6, 0));
    d.add(put(d.ball(0.016, '#3a3428', SET.gloss, 1.2, 0.6, 0.8), -0.004, BROTH + 0.003, -0.034, 0.2, 2.1, 0));
    for (let i = 0; i < 4; i++) d.add(put(d.cube(0.022, 0.012, 0.012, SET.fried, '#ffffff'), -0.03 + i * 0.007, BROTH + 0.002, 0.018 + (i % 2) * 0.014, 0.2, i * 0.8, 0.2));
    d.strands({ n: 12, len: 0.03, r: 0.0013, colour: '#efe4cc', R: 0.02, base: BROTH + 0.002, h: 0.008, cx: 0.026, cz: 0.024, stiff: 1 });
    for (let i = 0; i < d.seg(12, 3); i++) {
      const [x, z] = polar(d.r() * 0.05, d.r() * 6.28);
      d.add(put(d.ring(0.0024, 0.0008, SPRING[i % 3]), x, BROTH + 0.006, z, d.r() * 0.5, 0, d.r() * 0.5));
    }
    d.bits(30, 0.0022, SHALLOT, 0.045, top);
    return { colour: '#efe8d6', level: BROTH + 0.004 };
  },
  mee_rebus(d) {
    const { top } = soup(d, { noodle: { colour: '#e0b040', n: 22 }, h: 0.02 });
    d.add(put(d.eggHalf(), 0.03, BROTH - 0.006, 0.022, 0.1, 0.4, 0.12));
    d.add(put(d.lime(), -0.04, BROTH - 0.002, 0.03, 0.2, 0, 0.1));
    for (let i = 0; i < 3; i++) d.add(put(d.cube(0.014, 0.012, 0.014, SET.tofu, '#ffffff'), -0.03 + i * 0.016, BROTH - 0.003, -0.036 + (i % 2) * 0.006, 0.1, i, 0.1));
    for (let i = 0; i < d.seg(7, 2); i++) {
      const [x, z] = polar(0.01 + d.r() * 0.035, d.r() * 6.28);
      d.add(put(d.ring(0.0034, 0.001, '#4f9a2a'), x, top(x, z) + 0.004, z, d.r() * 0.6, 0, d.r() * 0.6));
    }
    d.bits(34, 0.0024, SHALLOT, 0.04, top);
    return { colour: '#a86a24', level: BROTH + 0.002 };
  },
  mee_soto(d) {
    const { top } = soup(d, { noodle: { colour: '#e6c450' } });
    d.strands({ n: 16, len: 0.035, r: 0.0016, colour: '#f1e6cc', R: 0.022, base: BROTH + 0.004, h: 0.02, cx: 0.012, cz: -0.012, stiff: 1 });
    d.strands({ n: 10, len: 0.035, r: 0.0011, colour: '#f6f3e8', R: 0.026, base: BROTH + 0.002, h: 0.016, cx: -0.022, cz: 0.02, stiff: 1 });
    d.add(put(d.lump(0.017, '#ffffff', SET.fried, 1, 0.6, 1), 0.036, BROTH, 0.03));
    d.add(put(d.mound(0.011, 0.006, SET.sauce, '#3a1a10', 0.3), -0.036, BROTH + 0.001, -0.026));
    for (let i = 0; i < d.seg(9, 3); i++) {
      const [x, z] = polar(d.r() * 0.045, d.r() * 6.28);
      d.add(put(d.ring(0.0024, 0.0008, SPRING[i % 3]), x, top(x, z) + 0.004, z, d.r() * 0.5, 0, d.r() * 0.5));
    }
    d.bits(26, 0.0022, SHALLOT, 0.04, top);
    return { colour: '#d2a834', level: BROTH };
  },
  bak_chor_mee(d) {
    // dry: flat mee pok tossed in chilli and vinegar, heaped in the bowl
    const R = 0.062, base = 0.02, h = 0.04;
    const top = (x: number, z: number) => base + h * Math.pow(1 - Math.min(1, Math.hypot(x, z) / R) ** 2, 0.75);
    d.bed({ R, base, h: h * 0.85, colour: '#c98f3c' });
    d.strands({ n: 36, len: 0.15, r: 0.0009, flat: 0.0045, colour: '#dba648', R, base: base + 0.002, h });
    d.add(put(d.mound(0.022, 0.011, SET.sauce, '#7a5236', 0.4), 0.012, top(0.012, -0.01) - 0.002, -0.01));
    for (let i = 0; i < 3; i++) d.add(put(d.slab(0.03, 0.018, 0.004, SET.chicken, '#c9a890'), -0.03 + i * 0.01, top(-0.025, 0.02) + 0.002 + i * 0.002, 0.02, 0.2, 0.5 + i * 0.3, 0));
    for (let i = 0; i < 3; i++) d.add(put(d.slab(0.022, 0.014, 0.004, SET.matte, '#33221a'), 0.03, top(0.03, 0.02) + 0.002 + i * 0.002, 0.016 + i * 0.008, 0.25, i, 0.1));
    d.add(put(d.ball(0.0135, '#e6dfcc', SET.gloss), -0.012, top(-0.012, -0.036) + 0.006, -0.036));
    d.add(put(d.leaf(0.05, 0.03, '#dff0b8', 0.5), -0.04, top(-0.04, -0.01) + 0.002, -0.01, 0, 1, 0.2));
    d.bits(16, 0.004, ['#d9b46a', '#c99a4a'], 0.03, top, 0, 0, SET.fried, 0.5);
    for (let i = 0; i < d.seg(7, 2); i++) {
      const [x, z] = polar(d.r() * 0.04, d.r() * 6.28);
      d.add(put(d.ring(0.0024, 0.0008, SPRING[i % 3]), x, top(x, z) + 0.004, z, d.r() * 0.5, 0, d.r() * 0.5));
    }
  },
  wanton_mee(d) {
    const R = 0.07, base = PLATE_WELL_Y, h = 0.03;
    const top = (x: number, z: number) => base + h * Math.pow(1 - Math.min(1, Math.hypot(x + 0.012, z) / R) ** 2, 0.75);
    d.bed({ R, base, h: h * 0.85, colour: '#c99a3a', cx: -0.012 });
    d.strands({ n: 54, len: 0.16, r: 0.0012, colour: '#e0b44a', R, base: base + 0.002, h, cx: -0.012 });
    for (let i = 0; i < 5; i++) d.add(put(d.slab(0.04, 0.022, 0.005, SET.meat, '#ffffff'), -0.035 + i * 0.013, top(-0.03 + i * 0.013, -0.01) + 0.003 + i * 0.0015, -0.012 + i * 0.004, 0.35, 0.3, 0.05));
    for (let i = 0; i < 3; i++) d.add(put(d.lump(0.014, '#ead7a4', SET.plain, 1.2, 0.7, 1), 0.062 + (i % 2) * 0.012, base + 0.008, -0.03 + i * 0.03, 0, i, 0));
    for (let i = 0; i < 3; i++) d.add(put(d.leaf(0.07, 0.022, GREEN), -0.02 + i * 0.012, top(0, 0.045) + 0.002, 0.045 + i * 0.006, 0, 1.4 + i * 0.15, 0.1));
  },
  char_kway_teow(d) {
    const R = 0.082, base = PLATE_WELL_Y, h = 0.028;
    const top = (x: number, z: number) => base + h * Math.pow(1 - Math.min(1, Math.hypot(x, z) / R) ** 2, 0.75);
    d.bed({ R, base, h: h * 0.85, colour: '#6a3e1c' });
    d.strands({ n: 34, len: 0.14, r: 0.0009, flat: 0.008, colour: '#8a5426', R, base: base + 0.002, h });
    d.strands({ n: 14, len: 0.14, r: 0.0017, colour: '#a8742e', R, base: base + 0.003, h });
    d.strands({ n: 16, len: 0.04, r: 0.0012, colour: '#f1ead8', R: 0.06, base: base + 0.004, h, stiff: 1 });
    d.strands({ n: 10, len: 0.035, r: 0.001, colour: '#3f8a2a', R: 0.06, base: base + 0.005, h, stiff: 1 });
    for (let i = 0; i < 5; i++) {
      const [x, z] = polar(0.02 + d.r() * 0.04, i * 1.3);
      d.add(put(d.disc(0.01, 0.003, SET.meat, '#d94a3a'), x, top(x, z) + 0.002, z, 0.3, i, 0.2));
    }
    for (let i = 0; i < 5; i++) {
      const [x, z] = polar(0.02 + d.r() * 0.04, 0.6 + i * 1.25);
      d.add(put(d.ball(0.007, '#b9642a', SET.gloss, 1.2, 0.7, 1), x, top(x, z) + 0.004, z));
    }
    d.bits(22, 0.005, ['#f0c84a', '#f6dc7a', '#e9b83a'], 0.06, top, 0, 0, SET.matte, 0.5);
  },
  hokkien_mee(d) {
    const R = 0.08, base = PLATE_WELL_Y, h = 0.026;
    const top = (x: number, z: number) => base + h * Math.pow(1 - Math.min(1, Math.hypot(x, z) / R) ** 2, 0.75);
    d.bed({ R, base, h: h * 0.85, colour: '#d8bf7a' });
    d.strands({ n: 30, len: 0.15, r: 0.0018, colour: '#e6c760', R, base: base + 0.002, h });
    d.strands({ n: 22, len: 0.14, r: 0.0013, colour: '#f3ecd6', R, base: base + 0.003, h });
    for (let i = 0; i < 3; i++) {
      const [x, z] = polar(0.036, 0.5 + i * 1.1);
      d.add(put(d.prawn(), x, top(x, z) + 0.002, z, 0.2, i * 1.7, 0.1));
    }
    for (let i = 0; i < 3; i++) {
      const [x, z] = polar(0.045, 3.6 + i * 0.7);
      d.add(put(d.ring(0.009, 0.0028, '#f6f1e6'), x, top(x, z) + 0.004, z, 0.4, i, 0.2));
    }
    d.add(put(d.lime(), 0.085, base + 0.006, 0.03, 0.3, 0, 0.2));
    d.add(put(d.mound(0.016, 0.01, SET.sauce, '#8a1a10', 0.3), -0.082, base + 0.004, 0.03));
    d.strands({ n: 10, len: 0.035, r: 0.001, colour: '#3f8a2a', R: 0.06, base: base + 0.005, h, stiff: 1 });
  },
  mee_goreng(d) {
    const R = 0.08, base = PLATE_WELL_Y, h = 0.03;
    const top = (x: number, z: number) => base + h * Math.pow(1 - Math.min(1, Math.hypot(x, z) / R) ** 2, 0.75);
    d.bed({ R, base, h: h * 0.85, colour: '#a8401c' });
    d.strands({ n: 48, len: 0.15, r: 0.0018, colour: '#c8552a', R, base: base + 0.002, h });
    for (let i = 0; i < 5; i++) {
      const [x, z] = polar(0.02 + d.r() * 0.04, i * 1.3);
      d.add(put(d.cube(0.014, 0.011, 0.014, i % 2 ? SET.tofu : SET.fried, '#ffffff'), x, top(x, z) - 0.002, z, 0.2, i, 0.2));
    }
    d.bits(18, 0.005, ['#f0c84a', '#f6dc7a'], 0.06, top, 0, 0, SET.matte, 0.5);
    d.bits(10, 0.004, ['#4f9a2a', '#6fb24a'], 0.06, top, 0, 0, SET.gloss, 0.9);
    d.add(put(d.lime(), 0.086, base + 0.006, -0.02, 0.3, 0, 0.2));
    for (let i = 0; i < 2; i++) d.add(put(d.disc(0.017, 0.004, SET.cucumber, '#ffffff'), -0.08 + i * 0.008, base + 0.008 + i * 0.002, 0.03 - i * 0.02, 0.25, 0, 0.2));
  },
  chicken_rice(d) {
    const base = PLATE_WELL_Y;
    d.add(put(d.mound(0.058, 0.036, SET.rice, '#f4ecd2', 0.06, 1), -0.022, base, 0.02));
    // sliced poached chicken, overlapping, skin side up, with a spoon of its dressing
    shingle(d, 6, () => d.slab(0.062, 0.026, 0.011, SET.chicken, '#ffffff', 0.25), 0.018, base + 0.011, 0.012, 0.0135);
    d.add(put(d.mound(0.045, 0.002, SET.gloss, '#6a4420', 0.4), 0.046, base + 0.0006, 0));
    for (let i = 0; i < 4; i++) d.add(put(d.disc(0.017, 0.0035, SET.cucumber, '#ffffff'), -0.07 + i * 0.016, base + 0.006 + i * 0.002, -0.058 + i * 0.004, 0.3, 0, 0.12));
    d.add(put(d.leaf(0.035, 0.022, '#9fd070', 0.6), 0.046, base + 0.03, 0.012, 0.2, 0.6, 0.2));
  },
  roast_meat_rice(d) {
    const base = PLATE_WELL_Y;
    d.add(put(d.mound(0.058, 0.036, SET.rice, '#f6f1e2', 0.06), -0.022, base, 0.02));
    shingle(d, 5, () => d.slab(0.05, 0.024, 0.007, SET.meat, '#ffffff', 0.2), 0.03, base + 0.009, 0.03, 0.012);
    for (let i = 0; i < 4; i++) {
      d.add(put(d.cube(0.02, 0.014, 0.014, SET.chicken, '#e9c8a8'), 0.03 + (i % 2) * 0.022, base + 0.002, -0.04 - Math.floor(i / 2) * 0.016, 0, 0.2 * i, 0));
      d.add(put(d.cube(0.02, 0.005, 0.014, SET.fried, '#ffffff'), 0.03 + (i % 2) * 0.022, base + 0.016, -0.04 - Math.floor(i / 2) * 0.016, 0, 0.2 * i, 0));
    }
    d.add(put(d.mound(0.05, 0.002, SET.gloss, '#4a2410', 0.4), 0.044, base + 0.0006, 0));
    for (let i = 0; i < 3; i++) d.add(put(d.disc(0.017, 0.0035, SET.cucumber, '#ffffff'), -0.07 + i * 0.016, base + 0.006 + i * 0.002, -0.056, 0.3, 0, 0.12));
  },
  economic_rice(d) {
    const base = PLATE_WELL_Y;
    d.add(put(d.mound(0.056, 0.034, SET.rice, '#f6f1e2', 0.06), -0.026, base, 0.018));
    d.add(put(d.mound(0.036, 0.022, SET.leaf, '#e6dc8a', 0.4), 0.046, base, 0.04));
    d.add(put(d.eggHalf('#8a5a2a'), 0.026, base + 0.002, -0.05, 0.1, 0.6, 0.1));
    for (let i = 0; i < 5; i++) {
      const [x, z] = polar(0.016, i * 1.3);
      d.add(put(d.lump(0.013, '#d2552a', SET.sauce), 0.06 + x, base + 0.008 + (i % 2) * 0.008, -0.018 + z));
    }
    for (let i = 0; i < 3; i++) d.add(put(d.leaf(0.06, 0.022, GREEN), -0.05 + i * 0.012, base + 0.004, -0.058 + i * 0.008, 0, 0.3 + i * 0.3, 0.1));
    d.add(put(d.mound(0.04, 0.003, SET.gloss, '#7a4a1c', 0.4), -0.01, base + 0.03, 0.02));
  },
  nasi_lemak(d) {
    const base = PLATE_WELL_Y;
    d.add(put(d.mound(0.05, 0.04, SET.rice, '#f8f5ea', 0.05), -0.02, base, 0.012));
    d.add(put(d.friedEgg(), 0.05, base + 0.001, 0.04, 0, 0.4, 0));
    const top = () => base + 0.004;
    d.bits(26, 0.006, ['#b9853a', '#8a5a22', '#c99a4a'], 0.024, top, 0.05, -0.036, SET.fried, 0.35);
    d.bits(12, 0.005, ['#c9a26a', '#b98a4a'], 0.022, top, 0.05, -0.036, SET.plain, 0.9);
    for (let i = 0; i < 3; i++) d.add(put(d.disc(0.017, 0.0035, SET.cucumber, '#ffffff'), -0.07 + i * 0.015, base + 0.006 + i * 0.002, -0.052 + i * 0.004, 0.3, 0, 0.12));
    d.add(put(d.mound(0.024, 0.012, SET.sauce, '#8a1a10', 0.35), -0.004, base, -0.066));
    d.add(put(d.lump(0.03, '#ffffff', SET.fried, 1.3, 0.6, 0.8), -0.04, base + 0.014, 0.07, 0, 0.5, 0.1));
  },
  fried_rice(d) {
    const base = PLATE_WELL_Y;
    const top = (x: number, z: number) => base + 0.036 * Math.pow(1 - Math.min(1, Math.hypot(x, z) / 0.07) ** 2, 0.75);
    d.add(put(d.mound(0.07, 0.036, SET.rice, '#dcb46a', 0.08), 0, base, 0));
    d.bits(26, 0.005, ['#f0c84a', '#f6dc7a'], 0.055, top, 0, 0, SET.matte, 0.5);
    d.bits(16, 0.004, ['#4f9a2a', '#6fb24a', '#d9442a', '#e98a2a'], 0.055, top, 0, 0, SET.gloss, 0.9);
    for (let i = 0; i < 3; i++) d.add(put(d.disc(0.017, 0.0035, SET.cucumber, '#ffffff'), 0.07 + i * 0.006, base + 0.006 + i * 0.002, -0.04 + i * 0.017, 0.3, 0, -0.2));
    d.add(put(d.friedEgg(), -0.006, top(0, 0) + 0.001, 0.004, 0, 1, 0));
  },
  biryani(d) {
    const base = PLATE_WELL_Y;
    d.add(put(d.mound(0.064, 0.038, SET.rice, '#eab440', 0.08), -0.014, base, 0.012));
    d.add(put(d.mound(0.03, 0.012, SET.rice, '#f8f0d8', 0.1), -0.03, base + 0.028, 0.0));
    d.add(put(d.lump(0.032, '#8a3418', SET.sauce, 1.5, 0.7, 0.85), 0.056, base + 0.018, 0.03, 0, 0.5, 0.1));
    d.add(put(d.cube(0.05, 0.007, 0.007, SET.plain, '#e6dcc0'), 0.086, base + 0.026, 0.012, 0, 0.5, 0.25));
    d.add(put(d.eggHalf(), 0.03, base + 0.002, -0.056, 0.1, 0.3, 0.1));
    const top = () => base + 0.004;
    d.bits(14, 0.007, ['#cfe0a0', '#e98a2a', '#d9c060'], 0.02, top, -0.05, -0.062, SET.gloss, 0.6);
    const pap = d.mound(0.045, 0.008, SET.fried, '#f0d08a', 0.5);
    d.add(put(pap, -0.07, base + 0.03, 0.06, 0.5, 0, 0.6));
  },
  braised_duck(d) {
    const base = PLATE_WELL_Y;
    d.add(put(d.mound(0.058, 0.034, SET.rice, '#cfa66a', 0.06), -0.022, base, 0.02));
    shingle(d, 6, () => d.slab(0.058, 0.024, 0.008, SET.meat, '#9a6a48', 0.2), 0.02, base + 0.009, 0.014, 0.0125);
    d.add(put(d.eggHalf('#7a4a22'), -0.01, base + 0.002, -0.06, 0.1, 0.9, 0.1));
    d.add(put(d.cube(0.03, 0.012, 0.022, SET.tofu, '#b98a52'), 0.05, base + 0.002, -0.055, 0, 0.3, 0));
    d.add(put(d.mound(0.07, 0.002, SET.gloss, '#3a1c0c', 0.4), 0.02, base + 0.0006, 0));
    d.add(put(d.leaf(0.035, 0.022, '#9fd070', 0.6), 0.05, base + 0.03, 0.01, 0.2, 0.6, 0.2));
    for (let i = 0; i < 3; i++) d.add(put(d.disc(0.017, 0.0035, SET.cucumber, '#ffffff'), -0.072 + i * 0.016, base + 0.006 + i * 0.002, -0.044, 0.3, 0, 0.12));
  },
};

const cache = new Map<string, Served>();
/** The dish `kind`, as served. */
export function dishGeo(kind: string, lod: Lod): Served {
  const key = `${kind}:${lod}`;
  let s = cache.get(key);
  if (!s) {
    const d = new Dish(lod, 1000 + [...kind].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
    const broth = (RECIPES[kind] ?? RECIPES.chicken_rice)(d) || undefined;
    const food = d.build();
    food.name = `food:${kind}:${lod}`;
    s = { food, broth };
    cache.set(key, s);
  }
  return s;
}
/** What is left when the meal is finished: a little broth and a few strands, or smears and scraps. */
export function leftoverGeo(food: FoodClass, lod: Lod): Served {
  const key = `left:${food}:${lod}`;
  let s = cache.get(key);
  if (!s) {
    const d = new Dish(lod, 4242 + food.length);
    let broth: Served['broth'];
    if (food === 'soup') {
      const lvl = 0.021;
      d.strands({ n: 7, len: 0.08, r: 0.0017, colour: '#e2c060', R: 0.035, base: lvl - 0.002, h: 0.004 });
      d.bits(14, 0.003, [...SHALLOT, ...SPRING], 0.04, () => lvl);
      d.add(put(d.leaf(0.04, 0.018, GREEN), 0.02, lvl + 0.001, -0.012, 0, 1, 0.1));
      broth = { colour: '#c9a868', level: lvl };
    } else if (food === 'dry') {
      const y = () => PLATE_WELL_Y + 0.0008;
      d.add(put(d.mound(0.06, 0.0012, SET.gloss, '#7a4a20', 0.5), 0.004, PLATE_WELL_Y + 0.0004, 0));
      d.strands({ n: 6, len: 0.07, r: 0.0015, colour: '#a8702c', R: 0.05, base: PLATE_WELL_Y, h: 0.003 });
      d.bits(18, 0.004, ['#f0c84a', '#3f8a2a', '#8a5426'], 0.06, y, 0, 0, SET.matte, 0.4);
    } else {
      const y = () => PLATE_WELL_Y + 0.0008;
      d.add(put(d.mound(0.05, 0.0012, SET.gloss, '#6a4420', 0.5), 0.01, PLATE_WELL_Y + 0.0004, 0.006));
      d.add(put(d.mound(0.022, 0.008, SET.rice, '#f4ecd2', 0.3), -0.03, PLATE_WELL_Y, 0.02));
      d.bits(30, 0.0028, ['#f6f1e2', '#f4ecd2'], 0.07, y, 0, 0, SET.plain, 0.6);
      // chicken bones pushed to the side
      for (let i = 0; i < 3; i++) d.add(put(d.cube(0.03, 0.006, 0.007, SET.plain, '#e6dcc4'), 0.04 + i * 0.004, PLATE_WELL_Y + i * 0.003, -0.04 + i * 0.012, 0, i * 0.9, 0.1));
    }
    s = { food: d.build(), broth };
    s.food.name = key;
    cache.set(key, s);
  }
  return s;
}
/** Surface of the broth at height `level` in the noodle bowl: disc with a meniscus climbing the wall. */
export function brothGeo(level: number, lod: Lod): THREE.BufferGeometry {
  return G.cached(`tbl:broth:${level.toFixed(4)}:${lod}`, () => {
    const R = bowlInnerR(level) - 0.0002;
    const g = G.lathe([[R, level + 0.0014], [R - 0.0025, level + 0.0003], [R - 0.007, level], [0.0005, level]], lod ? 12 : 36);
    g.name = 'broth';
    return planar(g, SET.broth, SET_SIZE, -R, R, -R, R);
  });
}
export function disposeFood() {
  for (const s of cache.values()) s.food.dispose();
  cache.clear();
}
