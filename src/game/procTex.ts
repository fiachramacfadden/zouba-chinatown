import * as THREE from 'three';

// Small helpers for baking facade textures on a canvas: a seeded random source, value noise, a
// height canvas turned into a tangent-space normal map, and texture wrappers. Used by the
// Chinatown Complex front, People's Park Complex and the skyline towers.

export function rng(seed: number) {
  let s = (Math.floor(seed * 9301 + 49297) % 233280) + 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d', { willReadFrequently: false })! };
}

const P = new Uint8Array(512);
{
  const r = rng(11);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
}
function h2(x: number, y: number) {
  return P[(P[x & 255] + y) & 511] / 255;
}
/** smooth value noise in [0,1] */
export function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x: number, y: number, oct = 4) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * vnoise(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return v / (1 - Math.pow(0.5, oct));
}

/**
 * Multiplies the canvas by low-frequency mottling (paint fade, dirt) and adds fine grain.
 * `amt` is the strength of the mottling (0.1 = +-10 %), `grain` of the per-pixel speckle.
 */
export function weatherCanvas(g: CanvasRenderingContext2D, w: number, h: number, amt: number, grain: number, scale = 1, seed = 0) {
  const im = g.getImageData(0, 0, w, h);
  const d = im.data;
  const r = rng(seed + 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = fbm((x / 90) * scale + seed, (y / 90) * scale, 4) - 0.5;
      const k = 1 + n * 2 * amt + (r() - 0.5) * grain;
      d[i] = Math.min(255, d[i] * k);
      d[i + 1] = Math.min(255, d[i + 1] * k);
      d[i + 2] = Math.min(255, d[i + 2] * k);
    }
  g.putImageData(im, 0, 0);
}

/**
 * Draws dark run-off streaks hanging down from the given y lines (rain washing dirt off ledges).
 * `lines` are pixel rows where water sheds; streak length and density are in pixels.
 */
export function streaks(g: CanvasRenderingContext2D, w: number, lines: number[], len: number, density: number, alpha: number, seed = 1, color = '40,36,30') {
  const r = rng(seed);
  for (const y0 of lines) {
    const n = Math.round((w / 100) * density);
    for (let k = 0; k < n; k++) {
      const x = r() * w;
      const L = len * (0.3 + r());
      const wd = 1 + r() * 4;
      const gr = g.createLinearGradient(0, y0, 0, y0 + L);
      const a = alpha * (0.4 + r() * 0.6);
      gr.addColorStop(0, `rgba(${color},${a})`);
      gr.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = gr;
      g.fillRect(x, y0, wd, L);
    }
  }
}

/** Height canvas (grey = height) to an OpenGL-convention normal map canvas. */
export function heightToNormal(src: HTMLCanvasElement, strength = 2): HTMLCanvasElement {
  const w = src.width, h = src.height;
  const s = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const { c, g } = makeCanvas(w, h);
  const out = g.createImageData(w, h);
  const o = out.data;
  const H = (x: number, y: number) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      // canvas y runs down, texture v runs up: flip dy for the GL (y-up) convention
      let nx = -dx, ny = dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4;
      o[i] = (nx * 0.5 + 0.5) * 255;
      o[i + 1] = (ny * 0.5 + 0.5) * 255;
      o[i + 2] = (nz * 0.5 + 0.5) * 255;
      o[i + 3] = 255;
    }
  g.putImageData(out, 0, 0);
  return c;
}

export function tex(c: HTMLCanvasElement, srgb: boolean, wrap = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Merges a list of non-indexed or indexed geometries with position/normal/uv into one. */
export function mergeGeoms(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

/** Quad soup builder: quads with explicit corners, normal and uv rectangle. */
export class Quads {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uv: [number, number, number, number] = [0, 0, 1, 1]) {
    // a = bottom-left, b = top-left, c = top-right, d = bottom-right (as seen from the front)
    const [u0, v0, u1, v1] = uv;
    // wind counter-clockwise about n whatever order the corners come in
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
    const fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
    const ccw = (ey * fz - ez * fy) * n[0] + (ez * fx - ex * fz) * n[1] + (ex * fy - ey * fx) * n[2] >= 0;
    const UA = [u0, v0], UB = [u0, v1], UC = [u1, v1], UD = [u1, v0];
    const Pp = ccw ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    const U = ccw ? [UA, UB, UC, UA, UC, UD] : [UA, UC, UB, UA, UD, UC];
    for (let i = 0; i < 6; i++) {
      this.pos.push(Pp[i][0], Pp[i][1], Pp[i][2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(U[i][0], U[i][1]);
    }
  }
  geom() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat: THREE.Material, name: string) {
    const m = new THREE.Mesh(this.geom(), mat);
    m.name = name;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    return m;
  }
  get empty() {
    return this.pos.length === 0;
  }
}

/**
 * Frame along a straight edge: t = metres along the edge from `a`, y = height, o = metres out along
 * the outward normal. Gives facing quads and boxes in that frame.
 */
export class EdgeFrame {
  ax: number; az: number; dx: number; dz: number; nx: number; nz: number; L: number;
  constructor(a: [number, number], b: [number, number], out: [number, number]) {
    this.ax = a[0];
    this.az = a[1];
    this.L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.dx = (b[0] - a[0]) / this.L;
    this.dz = (b[1] - a[1]) / this.L;
    this.nx = out[0];
    this.nz = out[1];
  }
  P(t: number, y: number, o = 0) {
    return [this.ax + this.dx * t + this.nx * o, y, this.az + this.dz * t + this.nz * o];
  }
  get N() {
    return [this.nx, 0, this.nz];
  }
  /** true when t increases to the right as seen from outside */
  get tRight() {
    return this.dx * this.nz - this.dz * this.nx > 0;
  }
  /** a quad facing out; u runs left to right and v bottom to top as seen from outside */
  face(q: Quads, t0: number, t1: number, y0: number, y1: number, o: number, uv: [number, number, number, number] = [0, 0, 1, 1]) {
    const [l, r] = this.tRight ? [t0, t1] : [t1, t0];
    q.quad(this.P(l, y0, o), this.P(l, y1, o), this.P(r, y1, o), this.P(r, y0, o), this.N, uv);
  }
  /** viewer-left-to-right coordinate: converts a distance from the left end (as seen) into t */
  tFromLeft(s: number) {
    return this.tRight ? s : this.L - s;
  }
  /** box in the edge frame; uv per face in metres / uvScale */
  box(q: Quads, t0: number, t1: number, y0: number, y1: number, o0: number, o1: number, uvScale = 1) {
    const s = 1 / uvScale;
    const T = [this.dx, 0, this.dz], Tb = [-this.dx, 0, -this.dz], Nb = [-this.nx, 0, -this.nz];
    const P = (t: number, y: number, o: number) => this.P(t, y, o);
    const lt = (t1 - t0) * s, ly = (y1 - y0) * s, lo = (o1 - o0) * s;
    q.quad(P(t1, y0, o1), P(t1, y1, o1), P(t0, y1, o1), P(t0, y0, o1), this.N, [0, 0, lt, ly]);
    q.quad(P(t0, y0, o0), P(t0, y1, o0), P(t1, y1, o0), P(t1, y0, o0), Nb, [0, 0, lt, ly]);
    q.quad(P(t0, y0, o1), P(t0, y1, o1), P(t0, y1, o0), P(t0, y0, o0), Tb, [0, 0, lo, ly]);
    q.quad(P(t1, y0, o0), P(t1, y1, o0), P(t1, y1, o1), P(t1, y0, o1), T, [0, 0, lo, ly]);
    q.quad(P(t1, y1, o1), P(t1, y1, o0), P(t0, y1, o0), P(t0, y1, o1), [0, 1, 0], [0, 0, lt, lo]);
    q.quad(P(t0, y0, o1), P(t0, y0, o0), P(t1, y0, o0), P(t1, y0, o1), [0, -1, 0], [0, 0, lt, lo]);
  }
}
