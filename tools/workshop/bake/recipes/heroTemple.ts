import * as THREE from 'three';
import { toCanvas, type BakedImage } from '../core';
import { half, hash2, sat, smooth, tcell, tfbm, tnoise, writeSet, type Texel } from '../heroNoise';

// Shared surface sets of the hero landmarks (src/game/landmarks/hero/heroMaterials.ts):
//   hero_glaze  glazed roof-tile atlas (cover tile, pan tile, eave disc, drip tile, ridge course).
//               Albedo is the glaze's lightness (the tile colour comes per tile), except where the
//               glaze has chipped off and the buff biscuit shows; ORM blue = 1 glaze, 0 biscuit.
//   hero_paint  lacquer and paint over a putty ground: brush drag, hairline crazing, small flakes.
//               Albedo is near white, tinted per vertex; ORM blue = 1 paint, 0 ground showing.
//   hero_gold   gold leaf laid in 8 cm squares over red bole: overlaps, wrinkles, burnish, losses.
//   hero_stone  light grey granite, bush-hammered: biotite, feldspar and quartz grains.
//   hero_weather  shared low-frequency fields for the shader's weathering (dust, algae, bird marks).
// Each set also ships at half size (*.512.webp) for the low tier.

const L = (hex: string): [number, number, number] => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: readonly number[], s: number): [number, number, number] => [a[0] * s, a[1] * s, a[2] * s];

// ---------------------------------------------------------------- glaze atlas
const BISCUIT = L('#c4a27e'); // fired body under the glaze (buff, a little pink)
const BISCUIT_DK = L('#9c7a5c');

/** glaze over a tile face; (x, y) local 0..1, rim = distance to the nearest exposed edge (0..1 of the face), s = seed */
function glaze(x: number, y: number, rim: number, s: number, pool: number): Texel {
  // glaze thickness: pools in hollows and towards the lower rim, thins over arrises
  const thick = 0.55 + 0.25 * (tfbm(x, y, 3, 3, s) - 0.5) * 2 + 0.3 * pool;
  let lum = 0.86 - 0.16 * sat(thick - 0.5) + 0.05 * (tfbm(x, y, 9, 2, s + 4) - 0.5);
  let h = 0.00012 * (tfbm(x, y, 14, 3, s + 7) - 0.5) + 0.00025 * pool;
  // crazing: a fine network of cracks in the glaze, dirt in the cracks
  const [c1, c2] = tcell(x, y, 22, s + 9);
  const [e1, e2] = tcell(x, y, 57, s + 11);
  const craze = Math.max(1 - smooth(0, 0.035, c2 - c1), 0.6 * (1 - smooth(0, 0.05, e2 - e1))) * smooth(0.35, 0.6, tfbm(x, y, 2, 2, s + 13));
  lum *= 1 - 0.22 * craze;
  h -= craze * 0.00003;
  // pinholes from the firing
  const [p1] = tcell(x, y, 31, s + 17);
  const pin = (1 - smooth(0.04, 0.09, p1)) * (hash2(Math.floor(x * 31), Math.floor(y * 31), s + 19) > 0.7 ? 1 : 0);
  lum *= 1 - 0.3 * pin;
  h -= pin * 0.0002;
  let rough = 0.07 + 0.05 * tfbm(x, y, 6, 2, s + 21) + 0.18 * craze + 0.3 * pin;
  // chips along the exposed rims: a bite out of the glaze, buff body showing, broken glaze edge raised
  const along = tfbm(x * 0.7 + y * 0.3, y * 0.7 - x * 0.3, 7, 3, s + 23);
  const depth = 0.1 * smooth(0.62, 0.9, along);
  const chip = depth > 0.004 ? 1 - smooth(depth * 0.8, depth, rim) : 0;
  if (chip > 0.5) {
    const grain = tfbm(x, y, 60, 2, s + 29);
    return { col: mix(BISCUIT, BISCUIT_DK, 0.3 + 0.5 * grain), h: h - 0.0012 - 0.0004 * grain, rough: 0.85, b: 0, ao: 0.85 };
  }
  const bead = smooth(0.4, 0, Math.abs(rim - depth * 1.1) / 0.02) * smooth(0.62, 0.9, along);
  h += bead * 0.0002;
  lum *= 1 - 0.1 * bead;
  return { col: [lum, lum, lum], h, rough: sat(rough), b: 1 };
}

/**
 * Eave disc: raised rim, a ring of 20 beads and the Sanskrit syllable OM in Siddham script at the
 * centre (the temple's discs carry OM, not the usual lotus). The syllable is drawn as brush strokes
 * on a canvas and turned into relief: a mask, blurred twice for the rounded stroke section.
 */
let omMask: Float32Array | null = null;
const OMS = 256;
function omRelief(): Float32Array {
  if (omMask) return omMask;
  const c = document.createElement('canvas');
  c.width = c.height = OMS;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, OMS, OMS);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const S = OMS / 100;
  g.save(); g.scale(S, S);
  // body: an upper bowl and a larger lower bowl opening to the left, joined on the right (Siddham "o")
  g.lineWidth = 7.5;
  g.beginPath(); g.moveTo(36, 40); g.bezierCurveTo(44, 30, 62, 30, 63, 41); g.bezierCurveTo(64, 50, 54, 53, 47, 53); g.stroke();
  g.beginPath(); g.moveTo(47, 53); g.bezierCurveTo(62, 53, 70, 61, 67, 71); g.bezierCurveTo(64, 82, 46, 84, 35, 75); g.stroke();
  // the tail sweeping out to the right and down
  g.lineWidth = 6;
  g.beginPath(); g.moveTo(63, 66); g.bezierCurveTo(72, 62, 80, 66, 79, 76); g.bezierCurveTo(78, 82, 74, 86, 70, 87); g.stroke();
  // the head stroke (a short flared bar) at the top left
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(31, 40); g.lineTo(40, 38); g.stroke();
  // crescent and dot (anusvara) above
  g.lineWidth = 4.5;
  g.beginPath(); g.arc(52, 17, 10, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
  g.beginPath(); g.arc(52, 14, 4.2, 0, Math.PI * 2); g.fill();
  g.restore();
  const d = g.getImageData(0, 0, OMS, OMS).data;
  let m = new Float32Array(OMS * OMS);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4] / 255;
  for (let pass = 0; pass < 3; pass++) {
    const n = new Float32Array(m.length);
    for (let y = 0; y < OMS; y++) for (let x = 0; x < OMS; x++) {
      let s = 0, k = 0;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < OMS && yy < OMS) { s += m[yy * OMS + xx]; k++; } }
      n[y * OMS + x] = s / k;
    }
    m = n;
  }
  omMask = m;
  return m;
}
function wadang(x: number, y: number): Texel {
  const dx = x - 0.5, dy = y - 0.5, r = Math.hypot(dx, dy) / 0.47, a = Math.atan2(dy, dx);
  let h = 0;
  if (r > 0.86) h = 0.003 * smooth(1.0, 0.95, r); // outer rim
  else if (r > 0.68) {
    const k = Math.round((a / (2 * Math.PI)) * 20);
    const ba = (k / 20) * 2 * Math.PI;
    const bd = Math.hypot(r * Math.cos(a) - 0.77 * Math.cos(ba), r * Math.sin(a) - 0.77 * Math.sin(ba));
    h = 0.0022 * Math.sqrt(sat(1 - (bd / 0.07) ** 2));
    // a fine line ring inside the beads
    h += 0.0008 * sat(1 - Math.abs(r - 0.66) / 0.015);
  } else {
    // OM: the disc's inner field (r < 0.66) maps onto the canvas
    const m = omRelief();
    const fx = sat(0.5 + dx / (0.47 * 1.36)) * (OMS - 1.001), fy = sat(0.5 - dy / (0.47 * 1.36)) * (OMS - 1.001);
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const at = (i: number, j: number) => m[Math.min(OMS - 1, j) * OMS + Math.min(OMS - 1, i)];
    const v = (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
    h = 0.0028 * Math.sqrt(sat(v * 1.6)) + 0.0008 * sat(1 - Math.abs(r - 0.66) / 0.015);
  }
  const g = glaze(x, y, r > 1.0 ? 1 : (1 - r) * 4, 101, 0);
  const pool = sat((0.0025 - h) / 0.0025) * (r < 0.86 ? 1 : 0);
  g.col = mul(g.col, 1 - 0.18 * pool);
  g.h += h;
  g.ao = (g.ao ?? 1) * (1 - 0.25 * pool);
  return g;
}

/** drip tile face: pointed lobed apron with a raised rim and a scrolled flower */
export function dripOutline(x: number) {
  // bottom edge height (0..1 of the face) at x: a point at the centre, two lobes either side
  const t = Math.abs(x - 0.5) * 2;
  return 0.04 + 0.5 * t + 0.07 * Math.sin(t * Math.PI * 2) * (1 - t);
}
function dishui(x: number, y: number): Texel {
  const yb = dripOutline(x), inside = y - yb;
  const rimD = Math.min(inside, 1 - y, x, 1 - x);
  let h = 0.0022 * smooth(0.07, 0.03, rimD) * smooth(-0.01, 0.02, rimD);
  // central flower and two scrolls
  const cx = x - 0.5, cy = y - (yb + 1) / 2 - 0.05;
  const r = Math.hypot(cx * 1.2, cy) / 0.18, a = Math.atan2(cy, cx);
  if (r < 1) h += 0.002 * Math.sqrt(1 - r * r) * (0.75 + 0.25 * Math.cos(a * 5));
  for (const sx of [-1, 1]) {
    const qx = x - 0.5 - sx * 0.26, qy = y - 0.62, qr = Math.hypot(qx, qy), qa = Math.atan2(qy, qx * sx);
    const spiral = Math.abs(((qr / 0.11 - qa / (2 * Math.PI)) % 1 + 1) % 1 - 0.5);
    if (qr < 0.12) h += 0.0012 * sat(1 - spiral / 0.18);
  }
  const g = glaze(x, y, Math.max(0, rimD), 131, 0);
  g.h += h;
  return g;
}

function glazeAtlas(u: number, v: number): Texel {
  if (u < 0.5) {
    // cover tile: x round the half-round, y along it (0 = the exposed lower end)
    const x = u / 0.5, y = v;
    const rim = Math.min(y * 3, x * 4, (1 - x) * 4);
    // a thicker glaze bead drips along the lower rim
    return glaze(x, y, rim, 11, smooth(0.08, 0.0, y));
  }
  if (v >= 0.5) {
    const x = (u - 0.5) / 0.5, y = (v - 0.5) / 0.5;
    const rim = Math.min(y * 2.5, x * 3, (1 - x) * 3);
    // the pan tile's hollow: glaze pools along the channel's centre
    return glaze(x, y, rim, 41, 0.6 * (1 - Math.abs(x - 0.5) * 2) ** 2);
  }
  if (v >= 0.25) return u < 0.75 ? wadang((u - 0.5) / 0.25, (v - 0.25) / 0.25) : dishui((u - 0.75) / 0.25, (v - 0.25) / 0.25);
  // ridge courses: long glazed bricks, joints every 0.4 of the region
  const x = (u - 0.5) / 0.5, y = v / 0.25;
  const jx = Math.abs(((x * 2.5) % 1) - 0.5);
  const g = glaze(x * 2, y, Math.min((0.5 - jx) * 6, y * 8, (1 - y) * 8), 61, 0);
  if (jx > 0.485) { g.h -= 0.001; g.col = mul(L('#8d8a84'), 1); g.rough = 0.9; g.b = 0; }
  return g;
}

// ---------------------------------------------------------------- paint and lacquer
const PUTTY = L('#9e968a');
function paint(u: number, v: number): Texel {
  const drag = tnoise(u, v, 6, 3, 90) - 0.5; // brush drag along u
  const body = tfbm(u, v, 5, 4, 7);
  let lum = 0.9 + 0.08 * (body - 0.5) + 0.03 * drag;
  let h = 0.00004 * drag + 0.00006 * (tfbm(u, v, 40, 3, 9) - 0.5);
  // hairline crazing: two networks (3 cm and 1.2 cm), stronger in patches
  const amt = smooth(0.38, 0.66, tfbm(u, v, 3, 3, 15));
  const [a1, a2] = tcell(u, v, 30, 17);
  const [b1, b2] = tcell(u, v, 80, 19);
  const crack = amt * Math.max(1 - smooth(0, 0.03, a2 - a1), 0.7 * (1 - smooth(0, 0.045, b2 - b1)) * smooth(0.5, 0.7, tfbm(u, v, 6, 2, 21)));
  lum *= 1 - 0.28 * crack;
  h -= 0.00012 * crack;
  // the paint film lifts a hair at the crack edges (cupping)
  h += 0.00002 * amt * smooth(0.03, 0.08, a2 - a1) * (1 - smooth(0.08, 0.2, a2 - a1));
  let rough = 0.3 + 0.06 * (body - 0.5) + 0.25 * crack;
  // small flakes where the film has let go: putty ground shows
  const [f1, , fid] = tcell(u, v, 18, 23);
  const flakeR = 0.05 + 0.25 * smooth(0.6, 0.95, tfbm(u, v, 4, 2, 25));
  if (fid > 0.975 && f1 < (flakeR + 0.1) * (0.6 + 0.8 * tfbm(u, v, 120, 2, 27))) {
    return { col: mul(PUTTY, 0.9 + 0.15 * tfbm(u, v, 90, 2, 29)), h: h - 0.0003, rough: 0.8, b: 0, ao: 0.9 };
  }
  return { col: [lum, lum, lum * 0.995], h, rough: sat(rough), b: 1 };
}

// ---------------------------------------------------------------- gold leaf
const GOLD = L('#f3c25a'), GOLD_PALE = L('#f6d58b'), BOLE = L('#8a3523');
function gold(u: number, v: number): Texel {
  // 3 x 3 leaves of 8 cm per 24 cm tile, rows offset like brickwork
  const row = Math.floor(v * 3), x = u * 3 + (row % 2) * 0.5;
  const col = Math.floor(x), lx = x - col, ly = v * 3 - row;
  const id = hash2(((col % 3) + 3) % 3, row, 5);
  const seam = Math.min(lx, 1 - lx, ly, 1 - ly);
  const overlap = 1 - smooth(0.0, 0.03, seam);
  const wrinkle = (tfbm(u, v, 24, 3, 7 + Math.floor(id * 9)) - 0.5) * smooth(0.6, 0.9, id);
  let c = mix(GOLD, GOLD_PALE, 0.25 * id + 0.2 * overlap);
  c = mul(c, 0.92 + 0.08 * tfbm(u, v, 6, 2, 3));
  const h = 0.000025 * overlap + 0.00004 * wrinkle + 0.00002 * (tfbm(u, v, 60, 2, 11) - 0.5);
  const rough = 0.16 + 0.12 * id + 0.12 * Math.abs(wrinkle) + 0.08 * overlap;
  // losses: leaf missing in small patches, red bole beneath
  const loss = tfbm(u, v, 5, 4, 31);
  if (loss > 0.8 && seam < 0.12) return { col: mul(BOLE, 0.9 + 0.2 * tfbm(u, v, 50, 2, 33)), h: h - 0.00004, rough: 0.55, b: 0 };
  return { col: c, h, rough, b: 1 };
}

// ---------------------------------------------------------------- granite
const GR_BASE = L('#bab6b0'), GR_DARK = L('#4e4c4b'), GR_FELD = L('#d9d3cb'), GR_QTZ = L('#9c9da2');
function stone(u: number, v: number): Texel {
  // groundmass grains of 3-6 mm, then feldspar phenocrysts of 1-2.5 cm scattered through it
  const [d1, d2, id] = tcell(u, v, 340, 41, 0.9);
  const grainEdge = smooth(0, 0.12, d2 - d1);
  let c: [number, number, number];
  let rough = 0.7;
  if (id < 0.06) { c = GR_DARK; rough = 0.5; } // biotite flakes
  else if (id < 0.32) { c = mix(GR_QTZ, GR_BASE, 0.3 * hash2(Math.floor(id * 977), 3, 5)); rough = 0.42; } // quartz, glassy grey
  else c = mix(GR_BASE, GR_FELD, 0.25 + 0.5 * hash2(Math.floor(id * 1000), 1, 3)); // plagioclase and feldspar
  c = mul(c, 0.93 + 0.07 * grainEdge);
  // phenocrysts: elongated whitish crystals with a faint pink cast, sharp edges
  const [p1, p2, pid] = tcell(u, v, 70, 53, 0.95);
  const ragged = 0.08 * (tnoise(u, v, 700, 57) - 0.5);
  if (pid > 0.88 && p1 + ragged < 0.2 + 0.08 * hash2(Math.floor(pid * 991), 7, 9)) {
    c = mix(c, mix(GR_FELD, L('#ddd2c8'), hash2(Math.floor(pid * 991), 2, 4)), 0.55);
    rough = 0.6;
    c = mul(c, 0.96 + 0.04 * smooth(0, 0.1, p2 - p1));
  }
  // tonal drift across the block
  c = mul(c, 0.95 + 0.07 * tfbm(u, v, 3, 3, 43));
  // flamed / bush-hammered surface: pits where grains spalled, slight relief between minerals
  const [q1] = tcell(u, v, 150, 47);
  const pit = 1 - smooth(0.08, 0.3, q1);
  const h = 0.00035 * (tfbm(u, v, 90, 3, 49) - 0.5) - 0.0005 * pit + 0.0001 * grainEdge + (id < 0.32 ? 0.00008 : 0);
  return { col: c, h, rough: rough + 0.15 * pit, b: 1 };
}

function weather(S: number): BakedImage {
  const px = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S, v = 1 - (y + 0.5) / S, k = (y * S + x) * 4;
      // R: low fbm (patches), G: fine fbm (grain of dust and algae), B: bird-mark splats
      const [d1, , id] = tcell(u, v, 14, 71);
      const blob = id > 0.82 ? 1 - smooth(0.12, 0.2 + 0.12 * tfbm(u, v, 60, 2, 73), d1 * (0.8 + 0.6 * tnoise(u, v, 40, 77))) : 0;
      const [s1, , sid] = tcell(u, v, 40, 79);
      const speck = sid > 0.75 ? 1 - smooth(0.05, 0.12, s1) : 0;
      px[k] = tfbm(u, v, 4, 4, 61) * 255;
      px[k + 1] = tfbm(u, v, 24, 3, 67) * 255;
      px[k + 2] = Math.max(blob, speck * 0.7) * 255;
      px[k + 3] = 255;
    }
  return { file: 'hero_weather.webp', canvas: toCanvas(px, S), quality: 0.95 };
}

export function bake(): BakedImage[] {
  const out: BakedImage[] = [];
  const add = (ims: BakedImage[]) => { for (const im of ims) out.push(im, half(im)); };
  add(writeSet('hero_glaze', 1024, 0.42, glazeAtlas, { wrap: false, aoFromHeight: 0.0015 }));
  add(writeSet('hero_paint', 1024, 1.0, paint, { aoFromHeight: 0.0002 }));
  add(writeSet('hero_gold', 512, 0.24, gold));
  add(writeSet('hero_stone', 1024, 2.0, stone, { aoFromHeight: 0.0005 }));
  out.push(weather(512));
  return out;
}
