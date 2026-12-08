// Geometry pen for shophouse facades: everything is described in the facade's own frame
//   s = metres along the front (viewer's left to right), y = up, o = metres proud of the wall plane
// and written as flat-shaded triangles into the caller's buckets. Mouldings are swept profiles with
// mitred returns, so cornices, string courses, capitals and sills have real sections instead of boxes.
// A little ambient occlusion is baked into the vertex colours (undersides, reveals, recesses): it costs
// nothing at run time and is what makes plaster relief read in flat light.

export interface Sink {
  pos: number[];
  nor: number[];
  uv: number[];
  col: number[];
}
export type RGB = [number, number, number];
export type L3 = [number, number, number]; // s, y, o
/** Profile point: [o, y]. Ordered from the wall at the bottom, out and up, back to the wall. */
export type Prof = [number, number][];

export const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  // sRGB -> linear, as THREE.Color does for hex strings
  const f = (v: number) => {
    const c = v / 255;
    return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
  };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
};
/**
 * A paint colour as it should be handed to the renderer. Specs record colours as they look in the
 * photographs; the game's tone curve and grade deepen and saturate mid-tones, so a paint is eased
 * toward its own grey and lifted a little to land where it was seen.
 */
export const paint = (hex: string): RGB => {
  const c = rgb(hex);
  const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const k = 0.24, g = 1.14;
  return [Math.min(1, (c[0] + (l - c[0]) * k) * g), Math.min(1, (c[1] + (l - c[1]) * k) * g), Math.min(1, (c[2] + (l - c[2]) * k) * g)];
};
export const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Pen {
  constructor(
    /** world x,z of the front's left end on the wall plane */
    private Lx: number,
    private Lz: number,
    /** along (viewer's right) and outward unit vectors */
    readonly rx: number,
    readonly rz: number,
    readonly nx: number,
    readonly nz: number
  ) {}
  w(p: L3): L3 {
    return [this.Lx + this.rx * p[0] + this.nx * p[2], p[1], this.Lz + this.rz * p[0] + this.nz * p[2]];
  }
  /** local normal (along, up, out) to world */
  n(ns: number, ny: number, no: number): L3 {
    return [this.rx * ns + this.nx * no, ny, this.rz * ns + this.nz * no];
  }
  /** Instance matrix for a library part placed at (s, y, o), scaled along, up and outward. Elements in row-major order. */
  mat(s: number, y: number, o: number, sx = 1, sy = 1, so = 1): number[] {
    const p = this.w([s, y, o]);
    return [this.rx * sx, 0, this.nx * so, p[0], 0, sy, 0, p[1], this.rz * sx, 0, this.nz * so, p[2], 0, 0, 0, 1];
  }
  tri(b: Sink, p: L3[], nl: L3, c: RGB[] | RGB) {
    const P = p.map((q) => this.w(q));
    const n = this.n(nl[0], nl[1], nl[2]);
    const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]];
    const e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
    const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
    const ord = cx * n[0] + cy * n[1] + cz * n[2] >= 0 ? [0, 1, 2] : [0, 2, 1];
    const cs = Array.isArray(c[0]) ? (c as RGB[]) : null;
    for (const k of ord) {
      b.pos.push(P[k][0], P[k][1], P[k][2]);
      b.nor.push(n[0], n[1], n[2]);
      b.uv.push(p[k][0], p[k][1]);
      const cc = cs ? cs[k] : (c as RGB);
      b.col.push(cc[0], cc[1], cc[2]);
    }
  }
  /** Quad p0..p3 in order round the face, local normal nl; one colour or one per corner. */
  quad(b: Sink, p: L3[], nl: L3, c: RGB[] | RGB) {
    const cs = Array.isArray(c[0]) ? (c as RGB[]) : null;
    this.tri(b, [p[0], p[1], p[2]], nl, cs ? [cs[0], cs[1], cs[2]] : c);
    this.tri(b, [p[0], p[2], p[3]], nl, cs ? [cs[0], cs[2], cs[3]] : c);
  }
  /** Street-facing rectangle at offset o. */
  rect(b: Sink, s0: number, s1: number, y0: number, y1: number, o: number, c: RGB | RGB[]) {
    if (s1 - s0 < 1e-4 || y1 - y0 < 1e-4) return;
    this.quad(b, [[s0, y0, o], [s1, y0, o], [s1, y1, o], [s0, y1, o]], [0, 0, 1], c);
  }
  /** Box standing proud of (or sunk into) the wall: front at o1, sides back to o0. No back face. */
  box(b: Sink, s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, c: RGB, f = { l: true, r: true, t: true, b: true, front: true }) {
    const d = mul(c, 0.86), u = mul(c, 0.72);
    if (f.front) this.rect(b, s0, s1, y0, y1, o1, c);
    if (f.l) this.quad(b, [[s0, y0, o0], [s0, y0, o1], [s0, y1, o1], [s0, y1, o0]], [-1, 0, 0], d);
    if (f.r) this.quad(b, [[s1, y0, o0], [s1, y0, o1], [s1, y1, o1], [s1, y1, o0]], [1, 0, 0], d);
    if (f.t) this.quad(b, [[s0, y1, o0], [s1, y1, o0], [s1, y1, o1], [s0, y1, o1]], [0, 1, 0], c);
    if (f.b) this.quad(b, [[s0, y0, o0], [s1, y0, o0], [s1, y0, o1], [s0, y0, o1]], [0, -1, 0], u);
  }
  /**
   * Horizontal moulding: `prof` swept from s0 to s1 on a backing plane at o0, optionally returned
   * (mitred) into the wall at either end. Undersides are darkened.
   */
  mould(b: Sink, s0: number, s1: number, o0: number, prof: Prof, c: RGB, retL = true, retR = true, yOff = 0, back = 0) {
    for (let i = 0; i + 1 < prof.length; i++) {
      const [oa, ya0] = prof[i], [ob, yb0] = prof[i + 1];
      const ya = ya0 + yOff, yb = yb0 + yOff;
      const dO = ob - oa, dY = yb - ya;
      const l = Math.hypot(dO, dY);
      if (l < 1e-5) continue;
      const no = dY / l, ny = -dO / l;
      const k = ny < 0 ? 1 + 0.3 * ny : 1; // underside
      const cc = k === 1 ? c : mul(c, k);
      const la = retL ? oa : 0, lb = retL ? ob : 0, ra = retR ? oa : 0, rb = retR ? ob : 0;
      this.quad(b, [[s0 - la, ya, o0 + oa], [s1 + ra, ya, o0 + oa], [s1 + rb, yb, o0 + ob], [s0 - lb, yb, o0 + ob]], [0, ny, no], cc);
      const cs = mul(cc, 0.9);
      if (retL) this.quad(b, [[s0 - oa, ya, o0 - back], [s0 - oa, ya, o0 + oa], [s0 - ob, yb, o0 + ob], [s0 - ob, yb, o0 - back]], [-no, ny, 0], cs);
      else if (i === 0) this.cap(b, s0, o0, prof, c, -1, yOff);
      if (retR) this.quad(b, [[s1 + oa, ya, o0 - back], [s1 + oa, ya, o0 + oa], [s1 + ob, yb, o0 + ob], [s1 + ob, yb, o0 - back]], [no, ny, 0], cs);
      else if (i === 0) this.cap(b, s1, o0, prof, c, 1, yOff);
    }
  }
  /** One face of a moulding that runs round a free-standing pier: mitred at both ends, no return faces. */
  mitre(b: Sink, s0: number, s1: number, o0: number, prof: Prof, c: RGB, yOff = 0) {
    for (let i = 0; i + 1 < prof.length; i++) {
      const [oa, ya] = prof[i], [ob, yb] = prof[i + 1];
      const dO = ob - oa, dY = yb - ya;
      const l = Math.hypot(dO, dY);
      if (l < 1e-5) continue;
      const no = dY / l, ny = -dO / l;
      this.quad(b, [[s0 - oa, ya + yOff, o0 + oa], [s1 + oa, ya + yOff, o0 + oa], [s1 + ob, yb + yOff, o0 + ob], [s0 - ob, yb + yOff, o0 + ob]], [0, ny, no], ny < 0 ? mul(c, 1 + 0.3 * ny) : c);
    }
  }
  /** Flat end of a moulding (profile outline as a fan). */
  private cap(b: Sink, s: number, o0: number, prof: Prof, c: RGB, dir: number, yOff: number) {
    const cc = mul(c, 0.88);
    for (let i = 1; i + 1 < prof.length; i++) this.tri(b, [[s, prof[0][1] + yOff, o0 + prof[0][0]], [s, prof[i][1] + yOff, o0 + prof[i][0]], [s, prof[i + 1][1] + yOff, o0 + prof[i + 1][0]]], [dir, 0, 0], cc);
  }
  /** Vertical moulding (pilaster shaft sections, jamb architraves): profile [o, ds] swept from y0 to y1, centred on s. */
  vmould(b: Sink, sc: number, y0: number, y1: number, o0: number, prof: Prof, c: RGB) {
    for (let i = 0; i + 1 < prof.length; i++) {
      const [oa, sa] = prof[i], [ob, sb] = prof[i + 1];
      const dO = ob - oa, dS = sb - sa;
      const l = Math.hypot(dO, dS);
      if (l < 1e-5) continue;
      // profile runs left to right across the front: outward normal is (dS, -dO) rotated into (o, s)
      const no = dS / l, ns = -dO / l;
      const k = 1 - 0.12 * Math.abs(ns);
      this.quad(b, [[sc + sa, y0, o0 + oa], [sc + sb, y0, o0 + ob], [sc + sb, y1, o0 + ob], [sc + sa, y1, o0 + oa]], [ns, 0, no], mul(c, k));
    }
  }
  /**
   * Arch moulding: profile [o, dr] (dr = radial distance outside the intrados radius r) swept round a
   * semicircle (or a segment from a0 to a1, radians) centred at (sc, yc).
   */
  arch(b: Sink, sc: number, yc: number, r: number, o0: number, prof: Prof, c: RGB, seg = 10, a0 = 0, a1 = Math.PI) {
    for (let k = 0; k < seg; k++) {
      const ta = a0 + ((a1 - a0) * k) / seg, tb = a0 + ((a1 - a0) * (k + 1)) / seg, tm = (ta + tb) / 2;
      for (let i = 0; i + 1 < prof.length; i++) {
        const [oa, ra] = prof[i], [ob, rb] = prof[i + 1];
        const dO = ob - oa, dR = rb - ra;
        const l = Math.hypot(dO, dR);
        if (l < 1e-5) continue;
        const no = dR / l, nr = -dO / l;
        const pt = (t: number, rr: number, o: number): L3 => [sc + Math.cos(t) * (r + rr), yc + Math.sin(t) * (r + rr), o0 + o];
        const kk = nr < 0 ? 1 + 0.25 * nr : 1;
        this.quad(b, [pt(ta, ra, oa), pt(tb, ra, oa), pt(tb, rb, ob), pt(ta, rb, ob)], [Math.cos(tm) * nr, Math.sin(tm) * nr, no], kk === 1 ? c : mul(c, kk));
      }
    }
  }
  /** Round bar from a to b (local coordinates), `sides` faces. */
  rod(b: Sink, a: L3, e: L3, r: number, c: RGB, sides = 6) {
    const d = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const t = [d[0] / l, d[1] / l, d[2] / l];
    let p1 = Math.abs(t[1]) < 0.9 ? [t[2], 0, -t[0]] : [1, 0, 0];
    const pl = Math.hypot(p1[0], p1[1], p1[2]) || 1;
    p1 = [p1[0] / pl, p1[1] / pl, p1[2] / pl];
    const p2 = [t[1] * p1[2] - t[2] * p1[1], t[2] * p1[0] - t[0] * p1[2], t[0] * p1[1] - t[1] * p1[0]];
    const off = (k: number): number[] => {
      const an = (k / sides) * Math.PI * 2;
      const cs = Math.cos(an), sn = Math.sin(an);
      return [p1[0] * cs + p2[0] * sn, p1[1] * cs + p2[1] * sn, p1[2] * cs + p2[2] * sn];
    };
    for (let k = 0; k < sides; k++) {
      const u = off(k), v = off(k + 1), m = off(k + 0.5);
      this.quad(b, [[a[0] + u[0] * r, a[1] + u[1] * r, a[2] + u[2] * r], [a[0] + v[0] * r, a[1] + v[1] * r, a[2] + v[2] * r], [e[0] + v[0] * r, e[1] + v[1] * r, e[2] + v[2] * r], [e[0] + u[0] * r, e[1] + u[1] * r, e[2] + u[2] * r]], [m[0], m[1], m[2]], mul(c, 0.82 + 0.18 * Math.max(0, m[2] * 0.7 + m[1] * 0.5)));
    }
  }
  /** Turned piece (baluster, pipe collar): profile [radius, y] round a vertical axis at (s, o). */
  lathe(b: Sink, s: number, o: number, prof: [number, number][], c: RGB, sides = 6) {
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1];
      const dr = r0 - r1, dy = y1 - y0, ln = Math.hypot(dr, dy) || 1;
      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2, am = (a0 + a1) / 2;
        const sh = 0.8 + 0.2 * Math.max(0, Math.sin(am));
        this.quad(b, [[s + Math.cos(a0) * r0, y0, o + Math.sin(a0) * r0], [s + Math.cos(a1) * r0, y0, o + Math.sin(a1) * r0], [s + Math.cos(a1) * r1, y1, o + Math.sin(a1) * r1], [s + Math.cos(a0) * r1, y1, o + Math.sin(a0) * r1]], [(Math.cos(am) * dy) / ln, dr / ln, (Math.sin(am) * dy) / ln], mul(c, sh));
      }
    }
  }
}

// ---------------------------------------------------------------- classical profiles (metres)

/** Scale a unit profile: o by ko, y by ky. */
export const scaleProf = (p: Prof, ko: number, ky: number): Prof => p.map(([o, y]) => [o * ko, y * ky]);

/** Quarter-round steps between two points (ovolo if convex, cavetto if concave). */
function curve(o0: number, y0: number, o1: number, y1: number, convex: boolean, n = 3): Prof {
  const out: Prof = [];
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2);
    const u = convex ? Math.sin(a) : 1 - Math.cos(a), v = convex ? 1 - Math.cos(a) : Math.sin(a);
    out.push([o0 + (o1 - o0) * u, y0 + (y1 - y0) * v]);
  }
  return out;
}
/** Cyma (S-curve) between two points. */
function cyma(o0: number, y0: number, o1: number, y1: number, n = 4): Prof {
  const out: Prof = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    out.push([o0 + (o1 - o0) * (t - Math.sin(t * Math.PI * 2) / (Math.PI * 2) * 0.9), y0 + (y1 - y0) * t]);
  }
  return out;
}

/**
 * Main cornice, unit size (projection 1, height 1): bed mould (cavetto + fillet), corona with a drip,
 * cyma crown and a weathered top falling back to the wall.
 */
export const CORNICE: Prof = [
  [0, 0], [0.08, 0], [0.08, 0.1], ...curve(0.08, 0.1, 0.34, 0.36, false), [0.34, 0.42], [0.78, 0.42], [0.78, 0.4], [0.84, 0.4], [0.84, 0.66],
  ...cyma(0.84, 0.66, 1.0, 0.9), [1.0, 0.96], [0.0, 1.0],
];
/** Lighter string course between storeys. */
export const STRING: Prof = [[0, 0], [0.25, 0], ...curve(0.25, 0, 0.7, 0.4, false), [0.7, 0.48], [1, 0.48], [1, 0.82], [0.85, 0.82], [0, 1]];
/** Sill: weathered top, square nose, drip underneath. */
export const SILL: Prof = [[0, 0], [0.55, 0], [0.55, 0.3], [1, 0.3], [1, 0.9], [0, 1]];
/** Capital of a square pilaster (Tuscan/Doric): astragal, necking, ovolo, abacus. */
export const CAPITAL: Prof = [[0, 0], [0.3, 0], [0.3, 0.07], [0, 0.07], [0, 0.3], [0.18, 0.3], [0.18, 0.36], ...curve(0.18, 0.36, 0.72, 0.68, true), [1, 0.68], [1, 1], [0, 1]];
/** Attic base: plinth, torus, scotia, torus. */
export const BASE: Prof = [[0, 0], [1, 0], [1, 0.42], [0.8, 0.42], ...curve(0.8, 0.42, 0.55, 0.62, true, 2), [0.4, 0.62], [0.4, 0.74], ...curve(0.4, 0.74, 0.2, 0.92, true, 2), [0, 1]];
/** Architrave band round an opening. */
export const ARCHITRAVE: Prof = [[0, 0], [0.5, 0], [0.5, 0.55], [1, 0.62], [1, 1], [0, 1]];
