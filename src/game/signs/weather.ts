import { clamp01, fbm, h2, rnd, sstep, vnoise } from './noise';

// Weathering and lamp models shared by the sign surfaces (paint.ts). Everything is in metres on the
// face, x to the right and y DOWN from the face's top-left corner, deterministic from a seed.

type RGB = [number, number, number];

// ---- lamps behind a translucent face ------------------------------------------------------------
/**
 * Light reaching the inside of a light-box face, normalised so the face's mean is about 1.
 *
 * tubes: fluorescent tubes running the long way at a pitch of about 260 mm, D behind the face.
 *        An infinite line source lights a plane at perpendicular offset d as D / (D^2 + d^2), so the
 *        face is brightest over each tube and dims between them; the white inside of the box adds
 *        an even share. Tubes are 4 ft (1.2 m) or 2 ft long, end to end: dark at the lampholders,
 *        blackened at the electrodes on old tubes; one tube of an old box may be failing (dim, its
 *        ends glowing orange).
 * leds:  modules on strips about 150 mm apart; each a point source D^3 / (D^2 + r^2)^1.5. In the
 *        shallow boxes they come in, each module shows as a soft hot spot.
 * Near the frame the returns shade the face; stiffeners behind the sheet joints cast soft bars.
 */
export interface LampField {
  /** relative light at (x, y): about 1 on average, 0 dark */
  at(x: number, y: number): number;
  kind: 'tubes' | 'leds';
}
export function lampField(wM: number, hM: number, opt: { leds: boolean; depth: number; age: number; seed: number; joints: number[]; vert: boolean }): LampField {
  const { leds, age, seed } = opt;
  const vert = opt.vert;
  const long = vert ? hM : wM, short = vert ? wM : hM;
  const D = Math.max(0.03, opt.depth);
  const R = rnd(seed * 17 + 3);
  // ambient share of the white interior: deeper boxes even out more
  const amb = 0.35 + Math.min(0.3, D * 1.2);
  if (leds) {
    const sx = 0.15, sy = Math.min(0.16, short / Math.max(1, Math.round(short / 0.15)));
    const ny = Math.max(1, Math.round(short / sy)), py = short / ny;
    const nx = Math.max(1, Math.round(long / sx)), px = long / nx;
    // module output varies a little; an old box has a few dead modules
    const outp = (i: number, j: number) => {
      const r = h2(i, j, seed + 41);
      if (r < age * 0.05) return 0;
      return 0.85 + 0.3 * h2(i, j, seed + 42);
    };
    // the mean of the field, to normalise
    let mean = 0;
    for (let k = 0; k < 32; k++) mean += raw(R() * long, R() * short);
    mean = mean / 32 || 1;
    function raw(al: number, ac: number) {
      const i0 = Math.floor(al / px), j0 = Math.floor(ac / py);
      let e = 0;
      for (let j = j0 - 2; j <= j0 + 2; j++) {
        if (j < 0 || j >= ny) continue;
        for (let i = i0 - 3; i <= i0 + 3; i++) {
          if (i < 0 || i >= nx) continue;
          const dx = al - (i + 0.5) * px, dy = ac - (j + 0.5) * py, r2 = (dx * dx + dy * dy) / (D * D);
          const f = 1 / (1 + r2);
          e += outp(i, j) * f * Math.sqrt(f);
        }
      }
      return e;
    }
    return {
      kind: 'leds',
      at(x, y) {
        const al = vert ? y : x, ac = vert ? x : y;
        let e = raw(al, ac) / mean;
        e = e * (1 - amb) + amb;
        return e * frameShade(x, y) * jointShade(al);
      },
    };
  }
  // fluorescent tubes
  const rows = Math.max(1, Math.round(short / 0.26)), pitch = short / rows;
  const tubeL = long >= 1.15 ? 1.2 : 0.6;
  const segs = Math.max(1, Math.round(long / tubeL)), segL = long / segs;
  const dead = h2(seed, 3, 9) < age * 0.55 ? Math.floor(h2(seed, 4, 9) * rows * segs) : -1;
  const blackK = (i: number) => clamp01(age * 1.3 * h2(i, 7, seed + 5) - 0.2);
  function rowLight(r: number, al: number) {
    const s = Math.min(segs - 1, Math.floor(al / segL)), t = al - s * segL;
    const id = r * segs + s;
    // end of the glass at the holders, electrodes a few cm in
    const e = Math.min(t, segL - t);
    let k = sstep(0.01, 0.01 + D * 0.9, e) * 0.75 + 0.25 * sstep(0, 0.05, e);
    const bl = blackK(id);
    if (bl > 0) k *= 1 - bl * 0.55 * sstep(0.09, 0.03, e);
    if (id === dead) k *= 0.18 + 0.12 * sstep(0.1, 0.02, e);
    // each tube a little different in output
    return k * (0.88 + 0.22 * h2(id, 1, seed + 6));
  }
  let mean = 0;
  for (let k = 0; k < 48; k++) mean += rawT(R() * long, R() * short);
  mean = mean / 48 || 1;
  function rawT(al: number, ac: number) {
    let e = 0;
    for (let r = 0; r < rows; r++) {
      const d = ac - (r + 0.5) * pitch;
      e += (D * D) / (D * D + d * d) * rowLight(r, al);
    }
    return e;
  }
  return {
    kind: 'tubes',
    at(x, y) {
      const al = vert ? y : x, ac = vert ? x : y;
      let e = rawT(al, ac) / mean;
      e = e * (1 - amb) + amb;
      return e * frameShade(x, y) * jointShade(al);
    },
  };
  function frameShade(x: number, y: number) {
    const e = Math.min(x, y, wM - x, hM - y);
    return 1 - 0.38 * Math.exp(-e / (D * 0.7));
  }
  function jointShade(al: number) {
    let k = 1;
    for (const j of opt.joints) { const d = (al - j) / (D * 0.6); k *= 1 - 0.28 * Math.exp(-d * d); }
    return k;
  }
}

// ---- sun fade --------------------------------------------------------------------------------------
/**
 * Colour of a print or vinyl after years of equatorial sun: reds go to salmon and pink, yellows to
 * cream, blues lighter and greyer; all lose saturation and gain white. t 0..1.
 */
export function sunFade(c: RGB, t: number): RGB {
  if (t <= 0) return c;
  const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]);
  const sat = mx > 0 ? (mx - mn) / mx : 0;
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  // pigment loss: toward a pale, slightly warm white, weighted by how saturated the colour is
  const pale: RGB = [0.93, 0.9, 0.86];
  const k = clamp01(t) * (0.35 + 0.65 * sat);
  let o: RGB = [c[0] + (pale[0] - c[0]) * k * 0.55, c[1] + (pale[1] - c[1]) * k * 0.62, c[2] + (pale[2] - c[2]) * k * 0.6];
  // the dark end lifts too (dye fades, not only bleaches)
  const lift = clamp01(t) * 0.12 * (1 - l);
  o = [o[0] + lift, o[1] + lift, o[2] + lift];
  // red pigment shifts toward magenta-pink as the yellow component goes first
  if (c[0] > c[1] * 1.6 && c[0] > c[2] * 1.6) o = [o[0], o[1] * (1 - 0.12 * k), o[2] * (1 + 0.1 * k)];
  return [Math.min(1, o[0]), Math.min(1, o[1]), Math.min(1, o[2])];
}

// ---- bird droppings ---------------------------------------------------------------------------------
/**
 * Splats of pigeon and myna droppings: a chalky white body with a grey-green to dark core, an
 * irregular rim, and on a vertical face a short run below. They land under ledges and on the top
 * edge of whatever stands out from the wall, a few elsewhere.
 */
export interface Splat { x: number; y: number; r: number; run: number; seed: number }
export function droppings(wM: number, hM: number, age: number, seed: number, opt: { topBias?: number; count?: number } = {}): Splat[] {
  const R = rnd(seed * 29 + 11);
  const n = opt.count ?? Math.floor(age * age * (1.5 + wM * 0.9) * (0.4 + R() * 1.1));
  const out: Splat[] = [];
  for (let i = 0; i < n; i++) {
    const top = R() < (opt.topBias ?? 0.7);
    const y = top ? Math.pow(R(), 2.2) * Math.min(0.18, hM * 0.3) : R() * hM;
    out.push({ x: 0.03 + R() * (wM - 0.06), y, r: 0.004 + Math.pow(R(), 2) * 0.014, run: R() < 0.7 ? 0.01 + R() * 0.07 : 0, seed: (seed * 13 + i * 7) | 0 });
  }
  return out;
}
/** coverage of the droppings at (x, y): [white body, dark core, raised height m] */
export function splatAt(list: Splat[], x: number, y: number): [number, number, number] {
  let a = 0, core = 0, hh = 0;
  for (const s of list) {
    const dx = x - s.x, dy = y - s.y;
    if (dx > 0.04 || dx < -0.04 || dy < -0.04 || dy > s.run + 0.04) continue;
    const ang = Math.atan2(dy, dx);
    // ragged rim: radius varies with angle and fine noise
    const rr = s.r * (0.75 + 0.45 * vnoise(Math.cos(ang) * 2 + 5, Math.sin(ang) * 2 + 5, s.seed) + 0.2 * vnoise(Math.cos(ang) * 7 + 9, Math.sin(ang) * 7, s.seed + 1));
    const d = Math.hypot(dx, dy * 1.15);
    let k = sstep(rr, rr * 0.82, d);
    // satellite flecks thrown out of the main splat
    if (k < 0.5 && d < rr * 2.2) k = Math.max(k, sstep(0.72, 0.8, vnoise(x * 900, y * 900, s.seed + 2)) * sstep(rr * 2.2, rr * 1.2, d) * 0.9);
    // the run: a narrowing trickle straight down
    if (s.run > 0 && dy > 0 && dy < s.run) {
      const wv = s.r * 0.35 * (1 - dy / s.run) + 0.0006;
      const cx = (vnoise(dy * 60, s.seed, s.seed + 3) - 0.5) * 0.003;
      k = Math.max(k, sstep(wv, wv * 0.5, Math.abs(dx - cx)) * (0.55 + 0.45 * (1 - dy / s.run)));
    }
    if (k <= 0) continue;
    const cd = d / (rr * 0.55);
    const c = sstep(1, 0.4, cd) * sstep(0.35, 0.65, vnoise(x * 400, y * 400, s.seed + 4));
    a = Math.max(a, k);
    core = Math.max(core, c * k);
    hh = Math.max(hh, k * (0.0004 + 0.0006 * sstep(1.2, 0, d / rr)));
  }
  return [a, core, hh];
}
/** colour of droppings over a ground colour */
export function splatColour(c: RGB, a: number, core: number, age: number): RGB {
  // fresh: bright white with a dark olive core; old: greyed, washed thin
  const white: RGB = [0.86 - age * 0.12, 0.85 - age * 0.12, 0.8 - age * 0.12];
  const dark: RGB = [0.17, 0.17, 0.12];
  let o: RGB = [c[0] + (white[0] - c[0]) * a * 0.92, c[1] + (white[1] - c[1]) * a * 0.92, c[2] + (white[2] - c[2]) * a * 0.92];
  o = [o[0] + (dark[0] - o[0]) * core * 0.8, o[1] + (dark[1] - o[1]) * core * 0.8, o[2] + (dark[2] - o[2]) * core * 0.8];
  return o;
}

// ---- insects in a light box -------------------------------------------------------------------------
/** Dead insects lying on the bottom of the box and stuck inside the face: silhouettes seen through the sheet. */
export interface Bug { x: number; y: number; l: number; a: number; seed: number }
export function insects(wM: number, hM: number, age: number, seed: number, vert: boolean): Bug[] {
  const R = rnd(seed * 31 + 5);
  const n = Math.floor(age * (vert ? hM : wM) * (6 + R() * 10));
  const out: Bug[] = [];
  for (let i = 0; i < n; i++) {
    // most lie along the bottom edge; some stuck higher up, a few moths spread wide
    const low = R() < 0.82;
    const y = low ? hM - 0.005 - Math.pow(R(), 1.7) * 0.06 : R() * hM;
    out.push({ x: 0.01 + R() * (wM - 0.02), y, l: 0.005 + Math.pow(R(), 2) * (low ? 0.012 : 0.024), a: R() * Math.PI, seed: (seed + i * 3) | 0 });
  }
  return out;
}
/** coverage of insect silhouettes at (x, y), softened by the sheet they are seen through */
export function bugAt(list: Bug[], x: number, y: number): number {
  let k = 0;
  for (const b of list) {
    const dx = x - b.x, dy = y - b.y;
    if (Math.abs(dx) > b.l * 1.3 || Math.abs(dy) > b.l * 1.3) continue;
    const c = Math.cos(b.a), s = Math.sin(b.a);
    const u = dx * c + dy * s, v = -dx * s + dy * c;
    // body: an elongated ellipse; wings: a fainter wider one; legs: a few thin strokes
    const body = sstep(1, 0.7, Math.hypot(u / (b.l * 0.5), v / (b.l * 0.16)));
    const wing = sstep(1, 0.6, Math.hypot((u + b.l * 0.08) / (b.l * 0.42), v / (b.l * 0.38))) * 0.45;
    const legs = sstep(b.l * 0.035, 0, Math.abs(Math.abs(v) - Math.abs(u) * 0.9 - b.l * 0.02)) * sstep(b.l * 0.55, b.l * 0.2, Math.hypot(u, v)) * 0.6;
    k = Math.max(k, body, wing, legs);
  }
  return k;
}

// ---- fine scratches from cleaning ---------------------------------------------------------------------
/** hairline scratches: 0..1 near a scratch. Cells of 40 mm, one or two short straight strokes in each. */
export function scratches(x: number, y: number, seed: number, density = 0.6): number {
  const C = 0.04;
  const ci = Math.floor(x / C), cj = Math.floor(y / C);
  let k = 0;
  for (let j = cj - 1; j <= cj + 1; j++)
    for (let i = ci - 1; i <= ci + 1; i++) {
      if (h2(i, j, seed) > density) continue;
      const cx = (i + h2(i, j, seed + 1)) * C, cy = (j + h2(i, j, seed + 2)) * C;
      // mostly horizontal wiping strokes
      const a = (h2(i, j, seed + 3) - 0.5) * 1.2 + (h2(i, j, seed + 7) < 0.2 ? Math.PI / 2 : 0);
      const L = C * (0.4 + 1.4 * h2(i, j, seed + 4));
      const dx = x - cx, dy = y - cy, c = Math.cos(a), s = Math.sin(a);
      const u = dx * c + dy * s, v = -dx * s + dy * c;
      if (Math.abs(u) > L / 2) continue;
      const w = 0.00025 * (1 - Math.abs(u) / (L / 2));
      k = Math.max(k, sstep(w, 0, Math.abs(v)) * (0.4 + 0.6 * h2(i, j, seed + 5)));
    }
  return k;
}

// ---- grime streaks ---------------------------------------------------------------------------------------
/**
 * Rain-carried dirt below a top edge: a dark band where water sits under the edge, then streaks of
 * different lengths and widths, heavier below fixings and at the corners. 0..1
 */
export function streaks(x: number, y: number, wM: number, hM: number, seed: number, from = 0): number {
  const yy = y - from;
  if (yy < 0) return 0;
  const lip = sstep(0.025, 0, yy) * (0.45 + 0.55 * vnoise(x * 40, 3, seed));
  // streaks: sparse and clustered (where water finds a low point of the edge), each its own width,
  // strength and length, wandering a little as it runs
  const wob = (vnoise(yy * 9, x * 3, seed + 9) - 0.5) * 0.012;
  const xs = x + wob;
  const cluster = sstep(0.25, 0.65, vnoise(xs * 5, 0.5, seed + 4));
  const col = vnoise(xs * 55, 0.5, seed + 5) * 0.65 + vnoise(xs * 160, 0.5, seed + 6) * 0.35;
  const len = (0.06 + 0.94 * Math.pow(vnoise(xs * 13, 7, seed + 2), 2.5)) * hM;
  const st = sstep(0.55, 0.82, col) * cluster * sstep(len, len * 0.15, yy) * (0.35 + 0.65 * vnoise(xs * 23, yy * 6, seed + 7)) * (0.4 + 0.6 * vnoise(xs * 17, 1.5, seed + 8));
  // corners collect and shed most
  const corner = Math.max(sstep(0.12, 0, x), sstep(wM - 0.12, wM, x)) * sstep(hM * 0.7, 0, yy) * 0.5;
  return clamp01(lip * 0.8 + st * 0.75 + corner * 0.6);
}

/** an even film of dust and traffic soot, more on the lower part and toward the edges */
export function film(x: number, y: number, wM: number, hM: number, seed: number): number {
  const e = Math.min(x, wM - x) / Math.max(0.2, wM);
  return clamp01(0.35 + 0.35 * fbm(x * 3, y * 3, 3, seed) + 0.2 * (y / Math.max(0.1, hM)) + 0.2 * sstep(0.15, 0, e));
}

// ---- mildew ----------------------------------------------------------------------------------------------
/**
 * Black mould on fabric and paint in the tropics: colonies of fine dark specks gathering in patches,
 * heaviest low down and along hems where water lingers. 0..1
 */
export function mildew(x: number, y: number, wM: number, hM: number, age: number, seed: number): number {
  if (age < 0.25) return 0;
  const low = sstep(hM * 0.35, hM, y);
  const patch = sstep(0.68, 0.9, fbm(x * 4, y * 6, 3, seed) + low * 0.2 + (age - 0.7) * 0.25) * (0.3 + 0.7 * low);
  if (patch <= 0) return 0;
  const speck = sstep(0.68, 0.82, vnoise(x * 700, y * 700, seed + 1)) * 0.8 + sstep(0.6, 0.75, vnoise(x * 260, y * 260, seed + 2)) * 0.35;
  return clamp01(patch * speck * (0.25 + age * 0.5));
}
