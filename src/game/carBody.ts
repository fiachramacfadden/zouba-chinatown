// Lofted car bodies with baked paint/livery textures.
//
// A body is a smooth loft of cross-sections along z (front +z). Each half-section runs from the
// top centreline (t = 0) over the roof / bonnet, down the glass to the beltline (t = TA), down the
// body side to the sill or wheel arch (t = TB), then in under the car (t = 1). Because every
// surface point has a (z, t) address, one texture per livery covers the whole shell: u = z,
// v = t (right half in the top half of the texture, left half below). The texture is baked
// on the CPU by visiting every texel's 3D point and normal and compositing:
//   - base regions (paint, glass, black frames, underside) from the section address;
//   - "side" layers drawn in side view (doors, shut lines, handles, livery, badges);
//   - "belt" layers drawn in a chart unrolled around the beltline (lamps, grilles, fascias);
//   - "top" layers drawn in plan view (bonnet shut lines, roof details).
// The colour map's alpha says where the paint colour shows through, so one bake serves every
// paint colour of a body style. A second map packs clearcoat / roughness / metalness (and doubles
// as the bump map, so shut lines read as real recessed gaps); a third holds lamp emission.
import * as THREE from 'three';
import { releaseDataAfterUpload } from './gpuMemory';

export type Key = [number, number][];

/** Monotone cubic interpolation (Fritsch-Carlson) through (x, y) keys; clamps outside. */
export function spline(keys: Key) {
  const k = [...keys].sort((a, b) => a[0] - b[0]);
  const n = k.length;
  const xs = k.map((p) => p[0]);
  const ys = k.map((p) => p[1]);
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1e-6));
  const m: number[] = new Array(n).fill(0);
  m[0] = d[0] ?? 0;
  m[n - 1] = d[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i], b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] > x) hi = mid;
      else lo = mid;
    }
    const h = xs[hi] - xs[lo];
    const t = (x - xs[lo]) / h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * h * m[lo] + (-2 * t3 + 3 * t2) * ys[hi] + (t3 - t2) * h * m[hi];
  };
}

export interface BodySpec {
  zMin: number;
  zMax: number;
  /** Centreline top: bumper top, bonnet, screen, roof, rear screen, boot. */
  top: Key;
  /** Beltline (bottom of the side glass; edge of the bonnet / boot elsewhere). */
  belt: Key;
  /** Sill / bumper bottom. */
  bot: Key;
  /** Half-width at the beltline. */
  hwBelt: Key;
  /** Half-width at the widest point of the body side, and its height. */
  hwMax: Key;
  yMax: Key;
  /** Half-width where the side tucks under. */
  hwBot: Key;
  /** Superellipse exponent of the top (roof, bonnet) section: higher = flatter with tighter corners. */
  nTop: Key;
  /** Plan-view rounding of the nose and tail: start z, exponent. */
  planF: { zc: number; n: number };
  planR: { zc: number; n: number };
  axles: number[];
  wheelR: number;
  archR: number;
  /** Fore-aft offset of a surface point at height y (raked noses, leaning tails). */
  deform?: (z: number, y: number) => number;
  /**
   * Surfacing on top of the loft: creases, flares, scallops. On the body side (`top` false) the value moves the
   * point outward (x) at height y; on the top segment (`top` true) it lifts the point (y) at half-width x.
   * Must fade to nothing at the beltline so the two segments still meet.
   */
  relief?: (z: number, y: number, x: number, top: boolean) => number;
  /**
   * Measure the belt chart and the texture's u by true arc length round the beltline, finely sampled where the
   * nose and tail close in. Artwork on the end faces then comes out to scale and the texture keeps its density
   * across them. (Without it both are sampled evenly in z, which squeezes a blunt end's whole face into the
   * last few millimetres of z.)
   */
  fineBelt?: boolean;
}

/** Fraction along the body (0 nose .. 1 tail) to the sampling parameter and back: even in z, or bunched at the ends. */
const toS = (fine: boolean, q: number) => (fine ? Math.acos(1 - 2 * Math.min(1, Math.max(0, q))) / Math.PI : q);
const fromS = (fine: boolean, s: number) => (fine ? (1 - Math.cos(Math.PI * s)) / 2 : s);

export const TA = 0.46;

/** Exponent of the top-segment parameter remap for a section exponent n. */
export const topPow = (n: number) => 1 + (n / 2 - 1) * 0.75;

/** Convert a top-segment t to the angle-linear t (theta / (pi / 2) * TA) used by region maps. */
export function linearT(n: number, t: number) {
  return t >= TA ? t : TA * Math.pow(t / TA, topPow(n));
}
export const TB = 0.9;
/** Texture row (t) every underside vertex uses; rows past SWATCH_T hold flat material swatches for inlaid parts. */
export const UNDER_T = TB + 0.012;
export const SWATCH_T = TB + 0.03;
/** Flat material swatches along the last texture rows: an inlaid part puts every vertex on one of them. */
export const N_SWATCH = 16;
export const SW = { gloss: 1, satin: 2, rubber: 3, chrome: 4, reflector: 5, led: 6, tub: 7, red: 8, amber: 9, projector: 10, silver: 11, gapFloor: 12, redLed: 13, white: 14, mesh: 15 } as const;
export function swatchUV(k: number): [number, number] {
  return [(k + 0.5) / N_SWATCH, ((SWATCH_T + 1) / 2) * 0.5];
}
/** Which swatch a texel of the swatch rows belongs to (-1 = not a swatch row). */
export function swatchAt(spec: BodySpec, z: number, t: number) {
  return t > SWATCH_T ? Math.min(N_SWATCH - 1, Math.floor(uOfZ(spec, z) * N_SWATCH)) : -1;
}

export interface Section {
  z: number;
  yT: number;
  yB: number;
  yS: number;
  yEnd: number;
  hB: number;
  hM: number;
  yM: number;
  hBot: number;
  nT: number;
}

export interface BodyShape {
  spec: BodySpec;
  section(z: number): Section;
  /** Half-section point (x >= 0) at parameter t. */
  point(s: Section, t: number, out: { x: number; y: number }): void;
  /** Arc length along the beltline from the nose, at z. */
  beltS(z: number): number;
  beltLen: number;
  archY(z: number): number;
}

export function makeShape(spec: BodySpec): BodyShape {
  const top = spline(spec.top), belt = spline(spec.belt), bot = spline(spec.bot);
  const hwBelt = spline(spec.hwBelt), hwMax = spline(spec.hwMax), yMax = spline(spec.yMax), hwBot = spline(spec.hwBot), nTop = spline(spec.nTop);
  const plan = (z: number) => {
    const { zMax, zMin, planF, planR } = spec;
    if (z > planF.zc) {
      const t = Math.min(1, (z - planF.zc) / (zMax - planF.zc));
      return Math.pow(Math.max(0, 1 - Math.pow(t, planF.n)), 1 / planF.n);
    }
    if (z < planR.zc) {
      const t = Math.min(1, (planR.zc - z) / (planR.zc - zMin));
      return Math.pow(Math.max(0, 1 - Math.pow(t, planR.n)), 1 / planR.n);
    }
    return 1;
  };
  const archY = (z: number) => {
    let y = -1;
    for (const a of spec.axles) {
      const dz = z - a;
      if (Math.abs(dz) < spec.archR) y = Math.max(y, spec.wheelR + Math.sqrt(spec.archR * spec.archR - dz * dz));
    }
    return y;
  };
  const section = (z: number): Section => {
    const pf = plan(z);
    const yT = top(z);
    const yB = Math.min(belt(z), yT - 0.005);
    const yS = bot(z);
    const yEnd = Math.max(yS, archY(z));
    const yM = Math.max(yS + 0.06, Math.min(yMax(z), yB - 0.06));
    return { z, yT, yB, yS, yEnd, yM, hB: hwBelt(z) * pf, hM: hwMax(z) * pf, hBot: hwBot(z) * pf, nT: nTop(z) };
  };
  const sideX = (s: Section, y: number) => {
    if (y >= s.yM) {
      const k = Math.min(1, (s.yB - y) / Math.max(1e-4, s.yB - s.yM));
      return s.hB + (s.hM - s.hB) * Math.sin((Math.PI / 2) * k);
    }
    const k = Math.min(1, (s.yM - y) / Math.max(1e-4, s.yM - s.yS));
    return s.hM - (s.hM - s.hBot) * (1 - Math.cos((Math.PI / 2) * k));
  };
  const point = (s: Section, t: number, out: { x: number; y: number }) => {
    if (t <= TA) {
      // Remap so texels / vertices spread evenly across the flat top instead of bunching at the
      // centreline (the superellipse races outward near theta = 0).
      const th = (Math.PI / 2) * Math.pow(t / TA, topPow(s.nT));
      const e = 2 / s.nT;
      out.x = s.hB * Math.pow(Math.sin(th), e);
      out.y = s.yB + (s.yT - s.yB) * Math.pow(Math.max(0, Math.cos(th)), e);
      if (spec.relief) out.y += spec.relief(s.z, out.y, out.x, true);
    } else if (t <= TB) {
      const b = (t - TA) / (TB - TA);
      const y = s.yB + (s.yEnd - s.yB) * b;
      out.x = sideX(s, y);
      if (spec.relief) out.x += spec.relief(s.z, y, out.x, false) * Math.min(1, s.hM / 0.3);
      out.y = y;
    } else {
      const c = (t - TB) / (1 - TB);
      let x0 = sideX(s, s.yEnd);
      if (spec.relief) x0 += spec.relief(s.z, s.yEnd, x0, false) * Math.min(1, s.hM / 0.3);
      // Under-tuck: a short inward lip, then flat underbody (or the wheel-well roof over a wheel).
      out.x = x0 * (1 - c) - 0.0 * c;
      out.y = s.yEnd + (c < 0.25 ? 0 : 0.0);
    }
  };
  // Beltline arc length table.
  const N = 1200;
  const bz: number[] = [], bs: number[] = [];
  let acc = 0;
  let prev: [number, number, number] | null = null;
  const fine = Boolean(spec.fineBelt);
  for (let i = 0; i <= N; i++) {
    const z = spec.zMax - (spec.zMax - spec.zMin) * fromS(fine, i / N);
    const s = section(z);
    const p: [number, number, number] = [s.hB, s.yB, z];
    if (prev) acc += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    bz.push(z);
    bs.push(acc);
    prev = p;
  }
  const beltS = (z: number) => {
    const f = toS(fine, (spec.zMax - z) / (spec.zMax - spec.zMin)) * N;
    const i = Math.max(0, Math.min(N - 1, Math.floor(f)));
    const r = Math.min(1, Math.max(0, f - i));
    return bs[i] + (bs[i + 1] - bs[i]) * r;
  };
  return { spec, section, point, beltS, beltLen: acc, archY };
}

/**
 * Texture u along the body: denser at the nose and tail (where upright faces carry lamps and
 * grilles in a short run of z), slightly sparser along the sides. u(z) and its inverse.
 */
const uMaps = new WeakMap<BodySpec, { u: Float32Array; N: number }>();
function uTable(spec: BodySpec) {
  let m = uMaps.get(spec);
  if (m) return m;
  const N = 4096, w = 0.075, K = 3;
  const u = new Float32Array(N + 1);
  if (spec.fineBelt) {
    // u = arc length round the belt
    const sh = makeShape(spec);
    for (let i = 0; i <= N; i++) u[i] = sh.beltS(spec.zMax - (spec.zMax - spec.zMin) * fromS(true, i / N)) / sh.beltLen;
    u[0] = 0;
    u[N] = 1;
  } else {
    let acc = 0;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      u[i] = acc;
      acc += (1 + K * (Math.exp(-((s / w) ** 2)) + Math.exp(-(((1 - s) / w) ** 2)))) / N;
    }
    for (let i = 0; i <= N; i++) u[i] /= u[N] + 0;
  }
  m = { u, N };
  uMaps.set(spec, m);
  return m;
}
/** Texture u (0 at the nose, 1 at the tail) of body station z. */
export function uOfZ(spec: BodySpec, z: number) {
  const { u, N } = uTable(spec);
  const f = Math.min(N, Math.max(0, toS(Boolean(spec.fineBelt), (spec.zMax - z) / (spec.zMax - spec.zMin)) * N));
  const i = Math.min(N - 1, Math.floor(f));
  return u[i] + (u[i + 1] - u[i]) * (f - i);
}
/** Body station z at texture u. */
export function zOfU(spec: BodySpec, uu: number) {
  const { u, N } = uTable(spec);
  let lo = 0, hi = N;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (u[mid] <= uu) lo = mid;
    else hi = mid;
  }
  const f = lo + (uu - u[lo]) / Math.max(1e-9, u[hi] - u[lo]);
  return spec.zMax - (spec.zMax - spec.zMin) * fromS(Boolean(spec.fineBelt), Math.min(N, Math.max(0, f)) / N);
}

/** Station z values, denser at the nose, tail and wheel arches. */
function stations(spec: BodySpec, n: number) {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const f = s - (0.55 * Math.sin(2 * Math.PI * s)) / (2 * Math.PI);
    out.push(spec.zMax - (spec.zMax - spec.zMin) * f);
  }
  return out;
}

function tRows(nA: number, nB: number, nC: number) {
  const t: number[] = [];
  for (let i = 0; i < nA; i++) t.push((TA * i) / nA);
  for (let i = 0; i < nB; i++) t.push(TA + ((TB - TA) * i) / nB);
  for (let i = 0; i <= nC; i++) t.push(TB + ((1 - TB) * i) / nC);
  return t;
}

export interface BodyGeo {
  body: THREE.BufferGeometry;
  glass: THREE.BufferGeometry | null;
}

/**
 * Loft mesh, both halves, uv = (z, t) texture address. With `isGlass`, quads inside the glazing go
 * to a separate geometry (shared vertex buffers) so they can be drawn as real tinted glass.
 */
export function loftGeometry(shape: BodyShape, nz: number, rows: [number, number, number], isGlass?: (z: number, t: number) => boolean): BodyGeo {
  const spec = shape.spec;
  const zs = stations(spec, nz);
  const ts = tRows(...rows);
  const nt = ts.length;
  const pos: number[] = [], uv: number[] = [];
  const pt = { x: 0, y: 0 };
  for (const side of [1, -1]) {
    for (const z of zs) {
      const s = shape.section(z);
      for (const t of ts) {
        shape.point(s, t, pt);
        pos.push(side * pt.x, pt.y, z + (spec.deform ? spec.deform(z, pt.y) : 0));
        // the underside is one flat colour: hold its texture row just past the sill (the rows beyond carry swatches)
        const tv = Math.min(t, UNDER_T);
        uv.push(uOfZ(spec, z), side > 0 ? tv * 0.5 : 0.5 + tv * 0.5);
      }
    }
  }
  const bodyIdx: number[] = [], glassIdx: number[] = [];
  const half = zs.length * nt;
  for (let h = 0; h < 2; h++) {
    for (let i = 0; i < zs.length - 1; i++) {
      for (let j = 0; j < nt - 1; j++) {
        const a = h * half + i * nt + j, b = a + nt, c = b + 1, d = a + 1;
        // Outward winding: right half (x > 0) and left half mirror each other.
        const tri = h === 0 ? [a, d, b, d, c, b] : [a, b, d, d, b, c];
        const glass = isGlass?.((zs[i] + zs[i + 1]) / 2, (ts[j] + ts[j + 1]) / 2);
        (glass ? glassIdx : bodyIdx).push(...tri);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(bodyIdx.concat(glassIdx));
  g.computeVertexNormals(); // over every quad, so the glass edge shades smoothly
  g.setIndex(bodyIdx);
  let glass: THREE.BufferGeometry | null = null;
  if (glassIdx.length) {
    glass = new THREE.BufferGeometry();
    glass.setAttribute('position', g.getAttribute('position'));
    glass.setAttribute('normal', g.getAttribute('normal'));
    glass.setAttribute('uv', g.getAttribute('uv'));
    glass.setIndex(glassIdx);
  }
  return { body: g, glass };
}

// ---------------------------------------------------------------- baking

/** clearcoat, roughness, metalness (0..1). */
export type Orm = [number, number, number];

export interface Layer {
  kind: 'side' | 'belt' | 'top';
  /** side layers: which half (1 = +x, -1 = -x); belt/top: both. */
  side?: 1 | -1;
  a0: number;
  a1: number;
  b0: number;
  b1: number;
  ppm: number;
  color: ImageData;
  orm?: ImageData;
  emissive?: ImageData;
  /** Default ORM where `orm` is not given (blended by colour alpha). */
  defOrm: Orm;
  /** Skip texels whose normal points up more than this (keeps side livery off bonnets and lids). */
  maxNy?: number;
}

/**
 * Draw a layer in metric coordinates. Side layers: a runs along the car as seen from outside
 * (front on the left of the +x side... a = -z there, a = +z on the -x side), b = height.
 * Belt layers: a = arc length along the beltline from the nose (wrapping round the nose, sides
 * and tail), b = height. Top layers: a = x, b = z.
 */
export function makeLayer(
  kind: Layer['kind'],
  rect: [number, number, number, number],
  ppm: number,
  draw: (ctx: CanvasRenderingContext2D, pass: 'color' | 'orm' | 'emissive') => boolean | void,
  opts: { side?: 1 | -1; defOrm?: Orm; passes?: ('orm' | 'emissive')[] } = {},
): Layer {
  const [a0, a1, b0, b1] = rect;
  const w = Math.max(2, Math.ceil((a1 - a0) * ppm)), h = Math.max(2, Math.ceil((b1 - b0) * ppm));
  const yUp = true;
  const run = (pass: 'color' | 'orm' | 'emissive') => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    if (yUp) ctx.setTransform(ppm, 0, 0, -ppm, -a0 * ppm, b1 * ppm);
    else ctx.setTransform(ppm, 0, 0, ppm, -a0 * ppm, -b0 * ppm);
    draw(ctx, pass);
    return ctx.getImageData(0, 0, w, h);
  };
  return {
    kind,
    side: opts.side,
    a0, a1, b0, b1, ppm,
    color: run('color'),
    orm: opts.passes?.includes('orm') ? run('orm') : undefined,
    emissive: opts.passes?.includes('emissive') ? run('emissive') : undefined,
    defOrm: opts.defOrm ?? [0.6, 0.4, 0],
  };
}

export const ormStyle = (o: Orm, a = 1) => `rgba(${Math.round(o[0] * 255)},${Math.round(o[1] * 255)},${Math.round(o[2] * 255)},${a})`;

export interface Region {
  rgb: [number, number, number];
  a: number;
  orm: Orm;
  e?: [number, number, number];
}

export interface BakeInput {
  shape: BodyShape;
  width: number;
  height: number;
  /** Base region for a texel (before layers), from its address and 3D point. */
  region(z: number, t: number, x: number, y: number, r: number): Region;
  layers: Layer[];
  paintOrm: Orm;
}

export interface BakedTextures {
  map: THREE.Texture;
  orm: THREE.Texture;
  emissive: THREE.Texture;
}

function nearest(img: ImageData, fx: number, fy: number, out: Float32Array) {
  const w = img.width, h = img.height, d = img.data;
  const x = Math.max(0, Math.min(w - 1, fx | 0)), y = Math.max(0, Math.min(h - 1, fy | 0));
  const i = (y * w + x) * 4;
  out[0] = d[i] / 255;
  out[1] = d[i + 1] / 255;
  out[2] = d[i + 2] / 255;
  out[3] = d[i + 3] / 255;
}

function sample(img: ImageData, fx: number, fy: number, out: Float32Array) {
  const w = img.width, h = img.height, d = img.data;
  fx -= 0.5;
  fy -= 0.5;
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)));
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const tx = Math.min(1, Math.max(0, fx - x0)), ty = Math.min(1, Math.max(0, fy - y0));
  const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4, i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
  for (let k = 0; k < 4; k++) {
    const a = d[i00 + k] + (d[i10 + k] - d[i00 + k]) * tx;
    const b = d[i01 + k] + (d[i11 + k] - d[i01 + k]) * tx;
    out[k] = (a + (b - a) * ty) / 255;
  }
}


/** Raw baked texels (premultiplied colour, ORM, half-size emissive): what a bake worker returns. */
export interface BakedArrays {
  col: Uint8ClampedArray;
  orm: Uint8ClampedArray;
  emi: Uint8ClampedArray;
  W: number;
  H: number;
  ms: number;
  /** bake keys of col, orm, emi (bakeKeys), when the baker worked them out */
  keys?: [string, string, string];
}

/**
 * Content keys of a bake's three maps, for the compressed copies `npm run textures:bake` keeps of
 * them (public/baked/<key>.ktx2, the same store as the painted canvases: canvasBake.ts). The key is a
 * hash of the texels themselves, so a change to the bake code that changes the picture misses the
 * old file and the texels are used as they are. Shaped like a canvas key, with a `d` in front:
 * d<hash>-<w>x<h>-n<c|d> (never flipped; colour or data).
 */
export function bakeKeys(a: BakedArrays): [string, string, string] {
  const one = (data: Uint8ClampedArray, w: number, h: number, colour: boolean) => {
    const u = new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2);
    let x = 0x811c9dc5, y = 0x9747b28c;
    for (let i = 0; i < u.length; i++) {
      const v = u[i];
      x = Math.imul(x ^ v, 0x01000193);
      y = Math.imul(y ^ (v + i), 0x5bd1e995);
      y ^= y >>> 13;
    }
    const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
    return `d${hex(x)}${hex(y)}-${w}x${h}-n${colour ? 'c' : 'd'}`;
  };
  return [one(a.col, a.W, a.H, true), one(a.orm, a.W, a.H, false), one(a.emi, a.W / 2, a.H / 2, true)];
}

export function bake(inp: BakeInput): BakedTextures {
  const t = bakedTextures(bakeArrays(inp));
  // written once: the arrays go after the first upload
  releaseDataAfterUpload(t.map);
  releaseDataAfterUpload(t.orm);
  releaseDataAfterUpload(t.emissive);
  return t;
}

const NO_LAYERS: Layer[] = [];
/** The bake itself: plain arrays, no DOM or WebGL, so it can run in a worker (carBakeWorker.ts). */
export function bakeArrays(inp: BakeInput): BakedArrays {
  const { shape, width: W, height: H } = inp;
  const spec = shape.spec;
  const half = H / 2;
  const col = new Uint8ClampedArray(W * H * 4);
  const orm = new Uint8ClampedArray(W * H * 4);
  const EW = W / 2, EH = H / 2;
  const emi = new Uint8ClampedArray(EW * EH * 4);
  const px = new Float32Array(half), py = new Float32Array(half);
  const arc = new Float32Array(half);
  const pxP = new Float32Array(half), pyP = new Float32Array(half), pxN = new Float32Array(half), pyN = new Float32Array(half);
  const pt = { x: 0, y: 0 };
  const s4 = new Float32Array(4), o4 = new Float32Array(4), e4 = new Float32Array(4);
  const dz = 0.004; // normal estimate step
  const fillCol = (z: number, X: Float32Array, Y: Float32Array) => {
    const s = shape.section(z);
    for (let j = 0; j < half; j++) {
      shape.point(s, (j + 0.5) / half, pt);
      X[j] = pt.x;
      Y[j] = pt.y;
    }
  };
  const iBelt = Math.round(TA * half - 0.5);
  const t0 = performance.now();
  const cx = px, cy = py, ppx = pxP, ppy = pyP, nnx = pxN, nny = pyN;
  for (let iu = 0; iu < W; iu++) {
    const z = zOfU(spec, (iu + 0.5) / W);
    fillCol(z + dz, ppx, ppy);
    fillCol(z, cx, cy);
    fillCol(z - dz, nnx, nny);
    const px = cx, py = cy, pxP = ppx, pyP = ppy, pxN = nnx, pyN = nny;
    // arc length from the beltline (positive downwards)
    arc[iBelt] = 0;
    for (let j = iBelt + 1; j < half; j++) arc[j] = arc[j - 1] + Math.hypot(px[j] - px[j - 1], py[j] - py[j - 1]);
    for (let j = iBelt - 1; j >= 0; j--) arc[j] = arc[j + 1] - Math.hypot(px[j] - px[j + 1], py[j] - py[j + 1]);
    const bs = shape.beltS(z);
    for (let j = 0; j < half; j++) {
      const t = (j + 0.5) / half;
      const x = px[j], y = py[j];
      // normal (right half): d/dt x d/dz
      const j0 = Math.max(0, j - 1), j1 = Math.min(half - 1, j + 1);
      const tx = px[j1] - px[j0], ty = py[j1] - py[j0];
      const zx = pxN[j] - pxP[j], zy = pyN[j] - pyP[j], zz = -2 * dz;
      // n = t x z-tangent (t = (tx, ty, 0))
      let nx = ty * zz - 0 * zy, ny = 0 * zx - tx * zz, nz = tx * zy - ty * zx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      if (nx * x + ny * (y - 0.7) < 0 && Math.abs(nz) < 0.99) { nx = -nx; ny = -ny; nz = -nz; }
      const zd = z + (spec.deform ? spec.deform(z, y) : 0);
      const base = inp.region(z, t, x, y, arc[j]);
      for (const side of [1, -1] as const) {
        let r = base.rgb[0], g = base.rgb[1], b = base.rgb[2], a = base.a;
        let oc = base.orm[0], or = base.orm[1], om = base.orm[2];
        let er = base.e?.[0] ?? 0, eg = base.e?.[1] ?? 0, eb = base.e?.[2] ?? 0;
        for (const L of t > SWATCH_T ? NO_LAYERS : inp.layers) {
          let la: number, lb: number;
          if (L.kind === 'side') {
            if (L.side !== side || nx < 0.25) continue;
            la = side > 0 ? -zd : zd;
            lb = y;
          } else if (L.kind === 'belt') {
            if (L.maxNy !== undefined && ny > L.maxNy) continue;
            la = bs;
            lb = y;
          } else {
            if (ny < 0.35) continue;
            la = x * side;
            lb = zd;
          }
          if (la < L.a0 || la > L.a1 || lb < L.b0 || lb > L.b1) continue;
          const fx = (la - L.a0) * L.ppm;
          const fy = (L.b1 - lb) * L.ppm;
          sample(L.color, fx, fy, s4);
          const al = s4[3];
          if (al > 0.002) {
            // "over" compositing on straight colour: a texel that was bare paint (a = 0) takes the
            // layer colour outright, not a blend with the region's placeholder rgb
            const na = a + (1 - a) * al;
            const kb = (a * (1 - al)) / na, kl = al / na;
            r = r * kb + s4[0] * kl;
            g = g * kb + s4[1] * kl;
            b = b * kb + s4[2] * kl;
            a = na;
            if (L.orm) {
              nearest(L.orm, fx, fy, o4);
              const k = o4[3];
              oc += (o4[0] - oc) * k;
              or += (o4[1] - or) * k;
              om += (o4[2] - om) * k;
            } else {
              oc += (L.defOrm[0] - oc) * al;
              or += (L.defOrm[1] - or) * al;
              om += (L.defOrm[2] - om) * al;
            }
          }
          if (L.emissive && al > 0.002) {
            nearest(L.emissive, fx, fy, e4);
            const k = e4[3];
            er += (e4[0] - er) * k;
            eg += (e4[1] - eg) * k;
            eb += (e4[2] - eb) * k;
          }
        }
        const row = side > 0 ? j : half + j;
        const o = (row * W + iu) * 4;
        // premultiplied, so texture filtering at paint / decal edges never pulls in the bare-paint rgb
        col[o] = r * a * 255; col[o + 1] = g * a * 255; col[o + 2] = b * a * 255; col[o + 3] = a * 255;
        orm[o] = oc * 255; orm[o + 1] = or * 255; orm[o + 2] = om * 255; orm[o + 3] = 255;
        if (!(iu & 1) && !(row & 1)) {
          const eo = ((row >> 1) * EW + (iu >> 1)) * 4;
          emi[eo] = er * 255; emi[eo + 1] = eg * 255; emi[eo + 2] = eb * 255; emi[eo + 3] = 255;
        }
      }
    }
  }
  return { col, orm, emi, W, H, ms: Math.round(performance.now() - t0) };
}

/** Textures for baked arrays (all zero = bare paint until the real texels arrive). */
export function bakedTextures(a: BakedArrays): BakedTextures {
  const { col, orm, emi, W, H } = a;
  const EW = W / 2, EH = H / 2;
  (globalThis as { __zbBakeMs?: number[] }).__zbBakeMs ??= [];
  (globalThis as { __zbBakeMs?: number[] }).__zbBakeMs!.push(a.ms);
  const mk = (data: Uint8ClampedArray, w: number, h: number, srgb: boolean) => {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(col, W, H, true), orm: mk(orm, W, H, false), emissive: mk(emi, EW, EH, true) };
}

/**
 * Car paint that takes its colour from `color` where the baked map is transparent, and from the
 * map elsewhere. Clearcoat / roughness / metalness come from the ORM map (r / g / b), which is
 * also the bump map.
 */
export function bodyMaterial(
  color: string,
  tex: BakedTextures,
  paint: { roughness: number; metalness: number },
  fleet?: { hideAttr: boolean },
) {
  const m = new THREE.MeshPhysicalMaterial({
    color,
    map: tex.map,
    roughness: 1,
    metalness: 1,
    roughnessMap: tex.orm,
    metalnessMap: tex.orm,
    clearcoat: 1,
    clearcoatMap: tex.orm,
    clearcoatRoughness: 0.05,
    bumpMap: tex.orm,
    bumpScale: 0.12,
    emissive: '#ffffff',
    emissiveMap: tex.emissive,
    emissiveIntensity: 0.0,
    envMapIntensity: 1.0,
  });
  void paint;
  // Fleet variant (instanced parked cars): the paint comes from the instance colour and tints
  // only the bare paint, not the baked lamps / trim; with `hideAttr`, instances whose zbHide is 1
  // are dropped from the colour pass but still cast shadows (the depth material ignores it).
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        vec3 zbPaint = diffuseColor.rgb;
        ${fleet ? '#ifdef USE_COLOR\n zbPaint *= vColor.rgb;\n #endif' : ''}
        diffuseColor.rgb = zbPaint * ( 1.0 - sampledDiffuseColor.a ) + sampledDiffuseColor.rgb;
      #endif`,
    );
    if (fleet) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '');
    // orange peel: the lacquer's surface is never quite flat, so its reflections wobble finely (no texture: a
    // value noise over the map's own coordinates, a few millimetres a cell)
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `float zbCarHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float zbCarNoise( vec2 p ) {
        vec2 i = floor( p ), f = fract( p );
        f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( zbCarHash( i ), zbCarHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( zbCarHash( i + vec2( 0.0, 1.0 ) ), zbCarHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
      }
      void main() {`)
      .replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
      #if defined( USE_CLEARCOAT ) && defined( USE_MAP )
        vec2 zbQ = vMapUv * vec2( 1500.0, 620.0 );
        clearcoatNormal = normalize( clearcoatNormal + 0.013 * vec3( zbCarNoise( zbQ ) + 0.5 * zbCarNoise( zbQ * 2.3 ) - 0.75, zbCarNoise( zbQ + 37.0 ) + 0.5 * zbCarNoise( zbQ * 2.3 + 11.0 ) - 0.75, 0.0 ) );
      #endif`);
    if (fleet?.hideAttr) {
      sh.vertexShader = sh.vertexShader
        .replace('void main() {', 'attribute float zbHide;\nvoid main() {')
        .replace('#include <project_vertex>', '#include <project_vertex>\n if ( zbHide > 0.5 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );');
    }
  };
  const key = fleet ? (fleet.hideAttr ? 'zbCarBodyFleetH2' : 'zbCarBodyFleet2') : 'zbCarBodyPm2';
  m.customProgramCacheKey = () => key;
  return m;
}
