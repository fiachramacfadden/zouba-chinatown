import { lin, putLinear } from './core';
import { tfbm, tnoise } from './heroBark';

// Leaflet atlas for the hero trees: 8 cells (4 across x 2 down), each one leaflet drawn from the
// species' outline (widest point, acuminate tip), with its midrib, looping secondary veins and
// reticulate tertiary veins. Cells 0-4 healthy, 5 insect-chewed, 6 ageing (yellowing, necrotic
// spots), 7 dusty (roadside grime). Outputs:
//   albedo  (sRGB, the upper side; dilated past the outline so mip-maps keep the colour),
//   normal  (tangent space; veins impressed on the upper side),
//   aux     (R thickness for translucency, G alpha (the outline, holes), B gloss).
// The geometry maps a leaflet's length to the cell's height, base at the bottom.

export interface LeafletSpec {
  seed: number;
  /** widest point (0 base .. 1 tip), drawn-out tip as a fraction of length */
  widest: number;
  acumen: number;
  /** width / length of the leaflet (outline drawn to the cell aspect) */
  aspect: number;
  /** base shape: 0 cuneate (tapered) .. 1 rounded */
  baseRound: number;
  /** secondary vein pairs and their angle from the midrib (radians) */
  veins: number;
  veinAngle: number;
  colour: [string, string, string];
  vein: string;
  /** tip notch (retuse, yellow flame) depth as a fraction of width, 0 none */
  notch: number;
}

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** half-width of the leaflet at t (0 base .. 1 tip), as a fraction of the cell's half width */
export function halfWidth(t: number, sp: LeafletSpec) {
  if (t <= 0 || t >= 1) return 0;
  const c = sp.widest;
  if (t < c) {
    const q = (c - t) / c;
    const round = Math.sqrt(Math.max(0, 1 - q * q));
    const wedge = 1 - q;
    return round * sp.baseRound + wedge * (1 - sp.baseRound);
  }
  const s = (t - c) / (1 - c);
  // body tapering to a drawn-out (acuminate) tip: concave sides over the last `acumen`
  const body = (q: number) => Math.pow(Math.max(0, 1 - Math.pow(q, 1.8)), 0.9);
  const a = Math.min(0.6, sp.acumen / (1 - c));
  const s0 = 1 - a * 1.6;
  if (s <= s0) return body(s);
  // continuous with the body at s0, then concave to a fine point
  return body(s0) * Math.pow((1 - s) / (1 - s0), 1.5);
}

export function leafletAtlas(S: number, sp: LeafletSpec) {
  const CW = S / 4, CH = S / 2;
  const N = S * S;
  const albedo = new Uint8ClampedArray(N * 4);
  const normal = new Uint8ClampedArray(N * 4);
  const aux = new Uint8ClampedArray(N * 4);
  const height = new Float32Array(N);
  const C = sp.colour.map(lin), V = lin(sp.vein);
  const yellow = lin('#b4a23c'), brown = lin('#5a3f22'), dust = lin('#8a8670');
  for (let cell = 0; cell < 8; cell++) {
    const ox = (cell % 4) * CW, oy = Math.floor(cell / 4) * CH;
    const seed = sp.seed + cell * 101;
    // per-leaflet asymmetry and curve of the midrib
    const bend = (tnoise(0.3, 0.7, 7, 7, seed) - 0.5) * 0.08;
    for (let py = 0; py < CH; py++)
      for (let px = 0; px < CW; px++) {
        const k = (oy + py) * S + ox + px;
        // leaflet frame: t along (0 base at the bottom of the cell), x across (-1..1)
        const t = 1 - (py + 0.5) / CH;
        const tt = (t - 0.03) / 0.94;
        const mid = bend * Math.sin(Math.PI * tt);
        const x = ((px + 0.5) / CW) * 2 - 1 - mid;
        const hw = halfWidth(tt, sp) * 0.94 * (1 + (x > 0 ? 0.03 : -0.03));
        const ax = Math.abs(x);
        // outline with a 1.5 px soft edge
        const edgeDist = (hw - ax) * CW * 0.5;
        let alpha = ss(-0.75, 0.75, edgeDist);
        // veins: midrib, secondaries leaving at veinAngle and curving to loop along the margin
        const u = ax / Math.max(0.02, hw); // 0 at midrib .. 1 at margin
        const midrib = Math.exp(-Math.pow((ax * CW * 0.5) / (1.6 * (1.2 - tt * 0.9)), 2));
        // secondary: lines of constant (tt - u * slope) spaced 1/veins; slope from the angle
        const slope = (hw * CW * 0.5 / CH) / Math.tan(sp.veinAngle) * (1 + u * 0.8);
        const phase = (tt - u * slope) * sp.veins + (x > 0 ? 0.5 : 0) + (tnoise(tt, u, 12, 3, seed + 3) - 0.5) * 0.25;
        const d2 = Math.abs(phase - Math.round(phase)) / sp.veins * CH; // px to nearest secondary
        const sec = Math.exp(-Math.pow(d2 / 0.9, 2)) * (1 - ss(0.82, 0.95, u)) * ss(0.02, 0.12, tt);
        const loop = Math.exp(-Math.pow(((0.86 - u) * hw * CW * 0.5) / 0.8, 2)) * 0.55 * ss(0.05, 0.2, tt) * (1 - ss(0.85, 0.97, tt));
        // tertiary: reticulate net from a ridged noise
        const ret = Math.pow(1 - Math.abs(2 * tnoise(px / CW, py / CH, 34, 68, seed + 5) - 1), 14) * 0.22;
        const vein = Math.min(1, Math.max(midrib, sec, loop) + ret * (1 - midrib));
        // colour: a gentle gradient, paler veins, mottling, slightly yellower margin
        const mott = tfbm(px / CW, py / CH, 6, 10, 3, seed + 7);
        let col = C[0].map((c, i) => c + (C[1][i] - c) * mott + (C[2][i] - c) * ss(0.7, 1, u) * 0.4);
        col = col.map((c, i) => c + (V[i] - c) * vein * (0.55 + midrib * 0.3));
        let gloss = 0.9 - vein * 0.15;
        let thick = 0.35 + 0.65 * Math.max(midrib, sec * 0.6);
        // damage and age variants
        if (cell === 5) {
          // insect feeding: holes and a scalloped bite out of the margin
          const hole = tnoise(px / CW, py / CH, 9, 18, seed + 11);
          if (hole > 0.78 && midrib < 0.3) alpha *= ss(0.83, 0.8, hole);
          const bite = Math.hypot((x - 0.9) / 0.5, (tt - 0.55) / 0.12);
          if (bite < 1) alpha *= ss(0.8, 1, bite);
          if (hole > 0.74 && hole <= 0.8) col = col.map((c, i) => c + (brown[i] - c) * 0.6);
        }
        if (cell === 6) {
          const yv = ss(0.3, 0.8, tfbm(px / CW, py / CH, 3, 5, 3, seed + 13));
          col = col.map((c, i) => c + (yellow[i] - c) * yv * 0.5);
          const spot = tnoise(px / CW, py / CH, 14, 28, seed + 17);
          if (spot > 0.82) col = col.map((c, i) => c + (brown[i] - c) * ss(0.82, 0.88, spot));
          gloss *= 0.8;
        }
        if (cell === 7) {
          const d = ss(0.35, 0.75, tfbm(px / CW, py / CH, 4, 6, 4, seed + 19));
          col = col.map((c, i) => c + (dust[i] - c) * d * 0.45);
          gloss *= 1 - 0.5 * d;
        }
        if (tt < 0 || tt > 1) alpha = 0;
        putLinear(albedo, k, col[0], col[1], col[2]);
        aux[k * 4] = Math.min(1, thick) * 255;
        aux[k * 4 + 1] = alpha * 255;
        aux[k * 4 + 2] = Math.min(1, gloss) * 255;
        aux[k * 4 + 3] = 255;
        // veins sit in grooves on the upper side; the blade arches gently between them
        height[k] = -vein * 0.00025 + (1 - u * u) * 0.00008;
      }
  }
  // dilate albedo colour outward from the outline so mip levels do not pull in black
  {
    const filled = new Uint8Array(N);
    for (let k = 0; k < N; k++) filled[k] = aux[k * 4 + 1] > 120 ? 1 : 0;
    for (let pass = 0; pass < 24; pass++) {
      const nf = filled.slice();
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const k = y * S + x;
          if (filled[k]) continue;
          let r = 0, g = 0, b = 0, n = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
            const kk = yy * S + xx;
            if (!filled[kk]) continue;
            r += albedo[kk * 4]; g += albedo[kk * 4 + 1]; b += albedo[kk * 4 + 2]; n++;
          }
          if (n) {
            albedo[k * 4] = r / n; albedo[k * 4 + 1] = g / n; albedo[k * 4 + 2] = b / n;
            nf[k] = 1;
          }
        }
      filled.set(nf);
    }
  }
  // leaflet length on the cell ~ 9 cm -> metres per pixel
  const mpp = 0.09 / CH;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      const l = height[y * S + Math.max(0, x - 1)], r = height[y * S + Math.min(S - 1, x + 1)];
      const up = height[Math.max(0, y - 1) * S + x], dn = height[Math.min(S - 1, y + 1) * S + x];
      const nx = -(r - l) / (2 * mpp), ny = (dn - up) / (2 * mpp);
      const il = 1 / Math.hypot(nx, ny, 1);
      normal[k * 4] = (nx * il * 0.5 + 0.5) * 255;
      normal[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255;
      normal[k * 4 + 2] = (il * 0.5 + 0.5) * 255;
      normal[k * 4 + 3] = 255;
    }
  return { albedo, normal, aux };
}
