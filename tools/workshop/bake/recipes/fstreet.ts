import { clamp01, fbm3, lin, mix3, sstep, vnoise3, type BakedImage, type GBuf } from '../core';
import { compose, newLayers } from '../finishes';
import { paintCell, type Px, type RGB } from '../cells';
import { FS_RECTS as R } from '../../../../src/game/foodStreetHero';

// Surfaces of the Chinatown Food Street set (src/game/foodStreetHero.ts): one 1024 atlas of cells
// shared by every chair, table, cart, tarp, fan and fixture. Every part of these is repeated many
// times, so each cell is painted in its own coordinates (u along the cell, v down it).
// Colours were picked by eye from the 2018-10-05 Commons photos of Smith St (01 to 05) in shade and
// in sun, and set as linear albedo a little below the photo value (the photo includes the light):
//   chairs     dark grey PP armchairs (#3a3c3f in shade), red slat-back chairs (#c62a25, faded rose
//              on the seat front where the sun reaches)
//   tables     dark stained timber slats, brown-red (#56392a) with lighter worn tops and grey
//              weathered ends; dark grey steel frames
//   carts      orange-painted timber (#cf6b33), cream panels (#e6d9bf), galvanised corrugated hoods,
//              red canvas awning (#b02c24), teal tarp (#2a6b63)

function blank(S: number): GBuf {
  return {
    S, mask: new Uint8Array(S * S), pos: new Float32Array(S * S * 3), nor: new Float32Array(S * S * 3), mu: new Float32Array(S * S), mv: new Float32Array(S * S),
    ao: new Float32Array(S * S).fill(1), edge: new Float32Array(S * S).fill(Infinity), crease: new Float32Array(S * S).fill(Infinity), curv: new Float32Array(S * S),
  };
}
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

export function bake(): BakedImage[] {
  const S = 1024;
  const gb = blank(S);
  const L = newLayers(gb);
  const cell = (r: readonly [number, number, number, number], wm: number, hm: number, fn: (x: number, y: number, u: number, v: number) => Px) =>
    paintCell(gb, L, r, wm / r[2], hm / r[3], (u, v) => fn(u * wm, v * hm, u, v));

  // moulded polypropylene: mould-flow swirl, fine texture, scuffs on the high points, dust in hollows
  const plastic = (r: typeof R.plasticDark, base: RGB, faded: RGB, seed: number) =>
    cell(r, 0.5, 0.5, (x, y) => {
      const flow = fbm3(x * 9, y * 9, seed, 3, seed);
      const scuff = sstep(0.62, 0.8, fbm3(x * 40, y * 6, seed + 3, 3, seed + 1));
      const fade = sstep(0.35, 0.75, fbm3(x * 2.5, y * 2.5, seed + 7, 3, seed + 2));
      let c = mix3(base, faded, fade * 0.55);
      c = shade(c, 0.94 + 0.1 * flow);
      c = mix3(c, mix3(c, [0.3, 0.29, 0.28], 0.5), scuff * 0.18);
      const dust = sstep(0.55, 0.85, fbm3(x * 14, y * 14, seed + 9, 4, seed + 4)) * 0.25;
      c = mix3(c, [0.28, 0.26, 0.23], dust);
      return { c, rough: 0.5 + 0.12 * flow + scuff * 0.15 + dust * 0.2, h: 0.00004 * vnoise3(x * 300, y * 300, seed, seed) };
    });
  plastic(R.plasticDark, lin('#34363a'), lin('#4a4b4d'), 11);
  plastic(R.plasticRed, lin('#b3221d'), lin('#c8605a'), 23);

  // dark powder-coated steel with chipped arrises and a little rust at the feet
  cell(R.steel, 0.5, 0.25, (x, y) => {
    const n = fbm3(x * 20, y * 20, 1, 3, 31);
    const chip = sstep(0.78, 0.84, fbm3(x * 60, y * 60, 2, 3, 33));
    let c = shade(lin('#25272a'), 0.92 + 0.12 * n);
    c = mix3(c, lin('#6b6157'), chip * 0.7);
    return { c, rough: 0.42 + 0.1 * n + chip * 0.3, h: -0.00008 * chip };
  });
  cell(R.rubber, 0.5, 0.12, (x, y) => {
    const n = fbm3(x * 30, y * 30, 3, 3, 41);
    return { c: mix3(lin('#151515'), lin('#2c2a27'), 0.3 * n + 0.25 * sstep(0.6, 0.9, y / 0.12)), rough: 0.82 + 0.1 * n, h: 0.00005 * Math.sin(x * 900) };
  });
  cell(R.chrome, 0.5, 0.12, (x, y) => {
    const rust = sstep(0.7, 0.82, fbm3(x * 50, y * 50, 4, 3, 51));
    return { c: mix3(lin('#c4c7ca'), lin('#6e4a33'), rust * 0.8), rough: 0.3 + rust * 0.6, metal: 0.6 - rust * 0.5 };
  });
  cell(R.stainless, 0.6, 0.3, (x, y) => {
    const streak = fbm3(x * 2, y * 120, 5, 3, 61);
    const spots = sstep(0.75, 0.85, fbm3(x * 25, y * 25, 6, 3, 63));
    return { c: mix3(shade(lin('#c2c5c8'), 0.92 + 0.12 * streak), lin('#8d8a83'), spots * 0.4), rough: 0.32 + 0.12 * streak + spots * 0.2, metal: 0.45 };
  });
  cell(R.plateWhite, 0.4, 0.2, (x, y) => {
    const n = fbm3(x * 40, y * 40, 7, 2, 71);
    return { c: shade(lin('#ecebe6'), 0.96 + 0.05 * n), rough: 0.18 + 0.06 * n };
  });

  // stained hardwood slats: eight bands, each its own board (grain offset, tone, wear)
  cell(R.wood, 1.6, 0.8, (x, y, _u, v) => {
    const band = Math.floor(v * 8);
    const bt = hashf(band * 7.1);
    const gx = x + bt * 13;
    const grain = fbm3(gx * 1.4, y * 60 + band * 3, band, 4, 81);
    const fine = vnoise3(gx * 6, y * 900, band, 83);
    const ring = 0.5 + 0.5 * Math.sin((y * 60 + grain * 6) * Math.PI * 2 / 3.2);
    let c = mix3(lin('#2f1c13'), lin('#4a3022'), 0.35 * ring + 0.25 * grain + 0.25 * bt);
    c = shade(c, 0.9 + 0.12 * fine);
    // the top is rubbed lighter by arms and wiping, darker again where drinks stood (rings)
    const worn = sstep(0.4, 0.8, fbm3(x * 3, y * 3, band + 9, 3, 85));
    c = mix3(c, lin('#5e4636'), worn * 0.22);
    const wet = sstep(0.8, 0.86, fbm3(x * 12, y * 12, band + 11, 2, 87));
    c = mix3(c, lin('#2e1d14'), wet * 0.35);
    // grey weathering at the board ends
    const ends = Math.max(sstep(0.12, 0.0, x / 1.6), sstep(0.88, 1.0, x / 1.6));
    c = mix3(c, lin('#6d655d'), ends * 0.35);
    return { c, rough: 0.5 + 0.15 * grain - worn * 0.1 + ends * 0.15, h: 0.00025 * ring + 0.0001 * fine };
  });

  // orange paint on timber: brush marks along the board, grime and scuffed edges, grease
  cell(R.cartPaint, 1.2, 0.3, (x, y) => {
    const brush = fbm3(x * 4, y * 80, 9, 3, 91);
    const grime = sstep(0.45, 0.85, fbm3(x * 3, y * 6, 10, 4, 93));
    const chip = sstep(0.8, 0.86, fbm3(x * 40, y * 40, 11, 3, 95));
    let c = shade(lin('#b45a2e'), 0.88 + 0.12 * brush);
    c = mix3(c, lin('#6e4530'), grime * 0.45);
    c = mix3(c, lin('#8a6a4c'), chip * 0.8);
    return { c, rough: 0.5 + 0.1 * brush + grime * 0.15, h: 0.00005 * brush - chip * 0.0002 };
  });
  cell(R.cartCream, 1.2, 0.3, (x, y) => {
    const n = fbm3(x * 5, y * 30, 12, 3, 101);
    const grime = sstep(0.5, 0.9, fbm3(x * 2.5, y * 8, 13, 4, 103));
    const c = mix3(shade(lin('#e2d4b8'), 0.93 + 0.08 * n), lin('#a8916f'), grime * 0.35);
    return { c, rough: 0.55 + grime * 0.2 };
  });
  // galvanised corrugated sheet: spangle, white rust in the troughs, grime runs down from the top
  cell(R.galv, 1.0, 0.5, (x, y) => {
    const spangle = vnoise3(x * 140, y * 140, 14, 111);
    const mottle = fbm3(x * 6, y * 6, 15, 3, 113);
    const runs = sstep(0.55, 0.85, fbm3(x * 40, y * 3, 16, 3, 115));
    let c = mix3(lin('#8e9396'), lin('#a8adb0'), 0.4 * spangle + 0.4 * mottle);
    c = mix3(c, lin('#5b5750'), runs * 0.45);
    return { c, rough: 0.45 + 0.2 * mottle + runs * 0.2, metal: 0.55 - runs * 0.3 };
  });
  // red canvas: weave, sun-faded top, dirt runs from the front edge
  cell(R.awning, 1.2, 0.6, (x, y) => {
    const weave = 0.5 + 0.25 * (Math.sin(x * 2200) + Math.sin(y * 2200));
    const fade = sstep(0.2, 0.9, fbm3(x * 1.5, y * 1.5, 16, 3, 121));
    const runs = sstep(0.55, 0.9, fbm3(x * 25, y * 2, 17, 3, 123)) * (y / 0.6);
    let c = mix3(lin('#a8251f'), lin('#c2554a'), fade * 0.45);
    c = shade(c, 0.94 + 0.06 * weave);
    c = mix3(c, lin('#4c2a22'), runs * 0.35);
    return { c, rough: 0.78 + 0.08 * weave, h: 0.00008 * weave };
  });
  cell(R.tarp, 1.2, 0.6, (x, y) => {
    const weave = 0.5 + 0.25 * (Math.sin(x * 1600) + Math.sin(y * 1600));
    const crease = sstep(0.7, 0.9, Math.abs(fbm3(x * 6, y * 1.5, 18, 3, 131) - 0.5) * 2);
    let c = shade(lin('#236059'), 0.9 + 0.1 * weave);
    c = mix3(c, lin('#4f8a82'), crease * 0.35);
    c = mix3(c, lin('#3b3a33'), sstep(0.6, 0.95, fbm3(x * 3, y * 3, 19, 3, 133)) * 0.3);
    return { c, rough: 0.7 + 0.1 * weave - crease * 0.1, h: 0.0003 * crease };
  });
  cell(R.fanBlack, 0.6, 0.3, (x, y) => {
    const dust = sstep(0.4, 0.9, fbm3(x * 8, y * 8, 20, 3, 141));
    return { c: mix3(lin('#161616'), lin('#4a4743'), dust * 0.25), rough: 0.45 + dust * 0.3 };
  });
  cell(R.fixture, 0.4, 0.2, (x, y) => {
    const n = fbm3(x * 20, y * 20, 21, 3, 151);
    return { c: shade(lin('#2b2c2e'), 0.9 + 0.15 * n), rough: 0.45 + 0.1 * n, metal: 0.3 };
  });
  cell(R.board, 1.2, 0.3, () => ({ c: lin('#121212'), rough: 0.4 }));
  return compose(gb, L, 'fstreet');
}

function hashf(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
void clamp01;
