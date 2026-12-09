import * as THREE from 'three';
import { textureLoader } from './ktx';
import { FACADE_NIGHT, plasterize } from './facadeKit';
import { EdgeFrame, Quads, fbm, heightToNormal, makeCanvas, rng, streaks, tex, weatherCanvas } from './procTex';

// Chinatown Complex (Blk 335 Smith St, 1983): the main front on Kreta Ayer Square. The rest of the
// market and car-park podium is the plain 'carpark' block (plainBuildings.ts); this builds the front
// to the dated Commons photos (CC BY-SA 4.0, look-only):
//   Chinatown Complex 09-11-2023 (1) to (6)  and  Chinatown, Singapore 24 September 2024 01
//   Singapore (2026) - 192 (the name board, 2026-11-23)
// Measured off the 2024 frontal photo (34 px per metre at the entrance):
//  - four rows of pastel panels (1.7 m x 2.7 m) above the canopy, in the photographed arrangement:
//    faded blue, teal green, pale yellow and salmon, with dark joints and a brown coping
//  - a white cantilevered canopy, its front a Warren truss whose top follows a long wave, curling up
//    at the south end; cable-stayed from a pink mast standing at the foot of the steps
//  - a yellow band under it; the open hawker floor (level 2) behind a terracotta lattice
//    balustrade on a white slab edge; the market floor (level 1) behind
//  - terracotta columns with lantern lamps; the black name board with gold 牛车水大厦 /
//    CHINATOWN COMPLEX in the middle bay
//  - at the north end a deep-blue steel grid frame (bolted head band, two tiers of openings, white
//    slab band) over a yellow perforated screen with a blue moon gate; a blue pilaster carrying
//    牛 车 水 大 厦 in silver roundels
//  - broad granite steps (eight risers) with three handrails and a tactile strip.
// Footprint and height (about 16.6 m) from HDB open data via skylineFixes.ts.

type Ring = [number, number][];

/** Kreta Ayer Square, in front of the main entrance (game frame). The front is the footprint's long edge facing it. */
const SQUARE: [number, number] = [100, 86];

// palette: photo medians (2023 and 2024, overcast) pulled down to albedo
const C = {
  blue: '#6489c8',
  green: '#88ccb6',
  yellow: '#e7dfa6',
  salmon: '#e8b8a2',
  band: '#dcc251', // yellow band and walls (photographed in shade)
  terracotta: '#c65f4a', // coral-red columns (2023-11-09 photos)
  frameBlue: '#33619f', // painted steel-blue, chalky in the 2023 photos
  slab: '#d6d7d9',
  mast: '#eaa9ad',
  rail: '#8a3e34',
  coping: '#7e4b3a',
};

// heights (m above the square)
const STEP = 1.05; // level 1 floor
const SLAB0 = 3.6, SLAB1 = 5.0; // level 2 slab edge
const L2TOP = 8.05; // level 2 ceiling
const BAND1 = 9.5; // top of the yellow band, foot of the panels
const ROWS = 4;

/** literal panel arrangement, rows top to bottom, columns right to left from the 25 m line (see header) */
const PANELS = [
  'BSGSGYBSG'.split('').reverse(),
  'GYBYBSGYB'.split('').reverse(),
  'SGSGSBYGS'.split('').reverse(),
  'YBYBYGSBY'.split('').reverse(),
];

function panelColour(k: string) {
  return k === 'B' ? C.blue : k === 'G' ? C.green : k === 'Y' ? C.yellow : C.salmon;
}

/**
 * The patchwork: t from tA (right) to tB (left) along the front, BAND1 .. top. Columns are 2.7 m,
 * aligned so a joint falls on t = 25 (the photographed panels sit between t = 0.7 and 25).
 */
function patchworkTex(tA: number, tB: number, top: number, tRight: boolean) {
  const pxm = 48;
  const wM = tB - tA, hM = top - BAND1;
  const W = Math.min(4096, Math.ceil((wM * pxm) / 256) * 256), H = Math.ceil((hM * pxm) / 32) * 32;
  const sx = W / wM, sy = H / hM;
  const { c, g } = makeCanvas(W, H);
  const { c: hc, g: hg } = makeCanvas(W, H);
  const { c: rc, g: rg } = makeCanvas(W, H);
  hg.fillStyle = '#c0c0c0';
  hg.fillRect(0, 0, W, H);
  rg.fillStyle = '#b4b4b4';
  rg.fillRect(0, 0, W, H);
  const r = rng(91);
  const CW = 2.7;
  const rowH = (hM - 0.3) / ROWS; // coping 0.3 m at the top
  // canvas x runs left to right as seen = from t = tB down to tA
  const xOf = (t: number) => (tRight ? t - tA : tB - t) * sx;
  const extra: string[][] = [[], [], [], []];
  for (let k = Math.floor((tA - 25) / CW) - 1; k * CW + 25 < tB + CW; k++) {
    // column k spans t in [25 + k*CW, 25 + (k+1)*CW] ... k < 0 are the photographed ones (index -k-1)
    const t0 = 25 + k * CW, t1 = t0 + CW;
    for (let row = 0; row < ROWS; row++) {
      let key: string;
      const idx = -k - 1;
      if (idx >= 0 && idx < PANELS[row].length) key = PANELS[row][PANELS[row].length - 1 - idx];
      else {
        // continue round the corner: no two neighbours alike
        const prevRow = row > 0 ? extra[row - 1][k] : '';
        const left = extra[row][k - 1] ?? (k === 0 ? PANELS[row][PANELS[row].length - 1] : '');
        let pick = 'B';
        for (let tries = 0; tries < 12; tries++) {
          pick = 'BGYS'[Math.floor(r() * 4)];
          if (pick !== prevRow && pick !== left) break;
        }
        key = pick;
      }
      extra[row][k] = key;
      const y0 = (0.3 + row * rowH) * sy, y1 = y0 + rowH * sy;
      const x0 = Math.min(xOf(t0), xOf(t1)), x1 = Math.max(xOf(t0), xOf(t1));
      const base = new THREE.Color(panelColour(key));
      // fade: sun-bleached upper rows, a little hue drift panel to panel
      const fade = 1 + (r() - 0.5) * 0.06 + (ROWS - row) * 0.012;
      base.multiplyScalar(fade);
      g.fillStyle = '#' + base.getHexString();
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      // repainted patch on some panels
      if (r() < 0.25) {
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fillRect(x0 + (x1 - x0) * r() * 0.5, y0 + 4, (x1 - x0) * (0.3 + r() * 0.4), (y1 - y0) * 0.6);
      }
      // grime gathering along the bottom edge of each panel
      const gr = g.createLinearGradient(0, y1 - (y1 - y0) * 0.35, 0, y1);
      gr.addColorStop(0, 'rgba(60,55,45,0)');
      gr.addColorStop(1, 'rgba(60,55,45,0.22)');
      g.fillStyle = gr;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      rg.fillStyle = `rgb(${150 + r() * 40},${150},${150})`;
      rg.fillRect(x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4);
      // each panel is three cladding sheets: fine joints, fixing screws, a slight shade step per sheet
      for (let k2 = 1; k2 < 3; k2++) {
        const xs = x0 + ((x1 - x0) * k2) / 3;
        g.fillStyle = 'rgba(30,28,26,0.35)';
        g.fillRect(xs - 0.6, y0, 1.2, y1 - y0);
        hg.fillStyle = '#909090';
        hg.fillRect(xs - 1, y0, 2, y1 - y0);
      }
      for (let k2 = 0; k2 < 3; k2++) {
        const xa = x0 + ((x1 - x0) * k2) / 3;
        g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.02 + r() * 0.03})`;
        g.fillRect(xa + 1, y0 + 1, (x1 - x0) / 3 - 2, y1 - y0 - 2);
        g.fillStyle = 'rgba(70,64,56,0.45)';
        for (const fy of [0.08, 0.5, 0.92]) for (const fx of [0.12, 0.88]) g.fillRect(xa + ((x1 - x0) / 3) * fx - 1, y0 + (y1 - y0) * fy - 1, 2, 2);
      }
      // rust bleed from some fixings, a blotchy water stain on a few
      if (r() < 0.35) {
        const fx = x0 + (x1 - x0) * (0.1 + r() * 0.8);
        const sg = g.createLinearGradient(0, y0, 0, y0 + (y1 - y0) * (0.4 + r() * 0.5));
        sg.addColorStop(0, 'rgba(110,70,40,0.28)');
        sg.addColorStop(1, 'rgba(110,70,40,0)');
        g.fillStyle = sg;
        g.fillRect(fx - 1.5, y0, 3, y1 - y0);
      }
      if (r() < 0.3) {
        g.fillStyle = 'rgba(70,66,58,0.08)';
        g.beginPath();
        g.ellipse(x0 + (x1 - x0) * r(), y0 + (y1 - y0) * (0.5 + r() * 0.4), (x1 - x0) * (0.15 + r() * 0.25), (y1 - y0) * (0.1 + r() * 0.2), 0, 0, Math.PI * 2);
        g.fill();
      }
      // joints: 20 mm dark recess with a light lip below
      g.fillStyle = 'rgba(40,38,36,0.85)';
      g.fillRect(x0 - 1.5, y0, 3, y1 - y0);
      g.fillRect(x0, y0 - 1.5, x1 - x0, 3);
      hg.fillStyle = '#404040';
      hg.fillRect(x0 - 2, y0, 4, y1 - y0);
      hg.fillRect(x0, y0 - 2, x1 - x0, 4);
    }
  }
  // brown coping and its drip shadow
  g.fillStyle = C.coping;
  g.fillRect(0, 0, W, 0.3 * sy);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, 0.3 * sy, W, 4);
  hg.fillStyle = '#ffffff';
  hg.fillRect(0, 0, W, 0.3 * sy - 2);
  // run-off: long streaks from the coping, short ones from each horizontal joint
  streaks(g, W, [0.3 * sy + 3], H * 0.6, 9, 0.22, 3, '55,50,42');
  const joints: number[] = [];
  for (let row = 1; row < ROWS; row++) joints.push((0.3 + row * rowH) * sy + 2);
  streaks(g, W, joints, rowH * sy * 0.55, 6, 0.13, 8, '55,50,42');
  weatherCanvas(g, W, H, 0.09, 0.07, 1.4, 2);
  // render texture in the height map: fine stipple
  {
    const im = hg.getImageData(0, 0, W, H);
    const d = im.data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const n = (fbm(x / 6, y / 6, 2) - 0.5) * 26;
        d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, d[i] + n));
      }
    hg.putImageData(im, 0, 0);
  }
  const map = tex(c, true, false), normalMap = tex(heightToNormal(hc, 2.2), false, false), roughnessMap = tex(rc, false, false);
  return { map, normalMap, roughnessMap };
}

function nameBoard() {
  const W = 1024, H = 300;
  const { c, g } = makeCanvas(W, H);
  const { c: mc, g: mg } = makeCanvas(W, H);
  const { c: hc, g: hg } = makeCanvas(W, H);
  g.fillStyle = '#141619';
  g.fillRect(0, 0, W, H);
  mg.fillStyle = '#000';
  mg.fillRect(0, 0, W, H);
  hg.fillStyle = '#808080';
  hg.fillRect(0, 0, W, H);
  // frame
  g.strokeStyle = '#2b2e33';
  g.lineWidth = 10;
  g.strokeRect(5, 5, W - 10, H - 10);
  const text = (ctx: CanvasRenderingContext2D, fill: string) => {
    ctx.fillStyle = fill;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 150px "Xingkai SC","Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
    ctx.fillText('牛车水大厦', W / 2, 118);
    ctx.font = '700 58px "Times New Roman",Georgia,serif';
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '6px';
    ctx.fillText('CHINATOWN COMPLEX', W / 2, 238);
  };
  text(g, '#c9a24a');
  text(mg, '#ffffff');
  text(hg, '#e0e0e0');
  weatherCanvas(g, W, H, 0.08, 0.06, 2, 6);
  streaks(g, W, [12], H * 0.8, 10, 0.08, 4, '160,150,130');
  const map = tex(c, true, false), metalnessMap = tex(mc, false, false), normalMap = tex(heightToNormal(hc, 3), false, false);
  return { map, metalnessMap, normalMap };
}

/** The five roundels: silver rings and glyphs on the frame blue, stacked top to bottom. */
function roundels(chars: string[]) {
  const S = 192;
  const { c, g } = makeCanvas(S, S * chars.length);
  const { c: mc, g: mg } = makeCanvas(S, S * chars.length);
  g.fillStyle = C.frameBlue;
  g.fillRect(0, 0, S, S * chars.length);
  mg.fillStyle = '#000';
  mg.fillRect(0, 0, S, S * chars.length);
  chars.forEach((ch, i) => {
    const y0 = i * S;
    for (const [ctx, col] of [[g, '#c9cdd2'], [mg, '#ffffff']] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(S / 2, y0 + S / 2, S * 0.43, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `500 ${Math.round(S * 0.56)}px "Songti SC","STSong","SimSun",serif`;
      ctx.fillText(ch, S / 2, y0 + S / 2 + 6);
    }
  });
  return { map: tex(c, true, false), metalnessMap: tex(mc, false, false) };
}

/** Terracotta balustrade panels: pierced fretwork between posts (alpha), 2 m x 0.95 m per repeat. */
function lattice() {
  const W = 256, H = 122;
  const { c, g } = makeCanvas(W, H);
  g.clearRect(0, 0, W, H);
  g.fillStyle = C.rail;
  g.fillRect(0, 0, W, 12); // handrail
  g.fillRect(0, H - 10, W, 10); // bottom rail
  g.fillRect(0, 0, 9, H); // post
  g.fillStyle = '#7d372f';
  // key-fret pattern: rectangles and short bars
  for (let x = 16; x < W - 8; x += 30) {
    g.fillRect(x, 22, 22, 4);
    g.fillRect(x, 22, 4, 30);
    g.fillRect(x + 18, 22, 4, 30);
    g.fillRect(x + 6, 40, 10, 4);
    g.fillRect(x, 60, 22, 4);
    g.fillRect(x, 60, 4, 42);
    g.fillRect(x + 18, 60, 4, 42);
    g.fillRect(x, 98, 22, 4);
    g.fillRect(x + 9, 66, 4, 26);
  }
  g.fillRect(9, 56, W - 9, 3);
  const t = tex(c, true);
  return t;
}

/** Yellow perforated screen with the moon-gate opening cut out (alpha), 5.2 m x 3.1 m. */
function moonScreen(wM: number, hM: number, gateR: number, gateCx: number) {
  const W = 512, H = Math.round((512 * hM) / wM);
  const sx = W / wM, sy = H / hM;
  const { c, g } = makeCanvas(W, H);
  const { c: hc, g: hg } = makeCanvas(W, H);
  g.fillStyle = '#e3cf63';
  g.fillRect(0, 0, W, H);
  hg.fillStyle = '#fff';
  hg.fillRect(0, 0, W, H);
  for (let y = 3; y < H; y += 6)
    for (let x = 3 + ((y / 6) % 2) * 3; x < W; x += 6) {
      g.fillStyle = 'rgba(70,55,15,0.55)';
      g.fillRect(x, y, 2.4, 2.4);
      hg.fillStyle = '#333';
      hg.fillRect(x, y, 2.4, 2.4);
    }
  weatherCanvas(g, W, H, 0.06, 0.04, 2, 17);
  // gate: circle whose bottom runs into a straight-sided opening down to the ground
  g.globalCompositeOperation = 'destination-out';
  const cy = H - (gateR + 0.2) * sy;
  g.beginPath();
  g.ellipse(gateCx * sx, cy, gateR * sx, gateR * sy, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect((gateCx - gateR * 0.82) * sx, cy, gateR * 1.64 * sx, H - cy);
  g.globalCompositeOperation = 'source-over';
  return { map: tex(c, true, false), normalMap: tex(heightToNormal(hc, 1.5), false, false), cy: (H - cy) / sy };
}

/** Interior back walls and cut-outs, 4 x 2 tiles of 512 px, each 8 m x 3.2 m. */
function hallAtlas() {
  const T = 512;
  const { c, g } = makeCanvas(T * 4, T * 2);
  const r = rng(303);
  const px = T / 8; // per metre (x); y: T / 3.2
  const py = T / 3.2;
  const Y = (tile: number, m: number) => (tile >= 4 ? T : 0) + T - m * py;
  const X = (tile: number, m: number) => (tile % 4) * T + m * px;
  // tile 0: level-1 market back wall: stalls with hanging clothes and bags, shutters, signs
  {
    g.fillStyle = '#d9d2c0';
    g.fillRect(X(0, 0), Y(0, 3.2), T, T);
    for (let s = 0; s < 3; s++) {
      const x0 = s * 2.7;
      if (r() < 0.3) {
        // shuttered unit
        g.fillStyle = '#9da1a3';
        g.fillRect(X(0, x0 + 0.1), Y(0, 2.6), 2.5 * px, 2.6 * py);
        g.fillStyle = 'rgba(0,0,0,0.18)';
        for (let k = 0; k < 2.6; k += 0.08) g.fillRect(X(0, x0 + 0.1), Y(0, k), 2.5 * px, 1.5);
        g.fillStyle = '#7d2a24';
        g.fillRect(X(0, x0 + 0.1), Y(0, 1.5), 2.5 * px, 6);
      } else {
        g.fillStyle = '#4b4741';
        g.fillRect(X(0, x0 + 0.1), Y(0, 2.6), 2.5 * px, 2.6 * py);
        // racks of garments and bags
        for (let row = 0; row < 2; row++) {
          const yb = row === 0 ? 1.15 : 2.25;
          g.fillStyle = '#b8b8b8';
          g.fillRect(X(0, x0 + 0.15), Y(0, yb + 0.05), 2.4 * px, 2);
          for (let k = 0; k < 9; k++) garment(g, X(0, x0 + 0.15 + k * 0.26), Y(0, yb), 0.3 * px, (0.6 + r() * 0.2) * py, r);
        }
      }
      // fascia sign
      g.fillStyle = ['#f3efe6', '#c8302b', '#2f5f9e', '#f2d04a'][Math.floor(r() * 4)];
      g.fillRect(X(0, x0 + 0.1), Y(0, 3.0), 2.5 * px, 0.34 * py);
      g.fillStyle = 'rgba(20,20,20,0.75)';
      g.fillRect(X(0, x0 + 0.4), Y(0, 2.9), (0.8 + r()) * px, 0.12 * py);
    }
  }
  // tile 1: level-2 hawker row: stall fronts with lightbox signboards over steel counters
  {
    const dishes = ['鸡饭', '炒粿条', '云吞面', '鱼片米粉', '叻沙', '卤面', '炒饭', '糖水', '咖啡', '粥', '煎蕊', '烧腊', '肉脞面', '虾面', '饮料', '豆花'];
    g.fillStyle = '#cfc8b8';
    g.fillRect(X(1, 0), Y(1, 3.2), T, T);
    for (let s = 0; s < 3; s++) {
      const x0 = s * 2.67;
      // stall back: tiled walls, shelves, steam
      g.fillStyle = '#e9e7e0';
      g.fillRect(X(1, x0 + 0.08), Y(1, 2.3), 2.5 * px, 2.3 * py);
      g.fillStyle = 'rgba(0,0,0,0.06)';
      for (let k = 0; k < 2.3; k += 0.15) g.fillRect(X(1, x0 + 0.08), Y(1, k), 2.5 * px, 1);
      g.fillStyle = '#8a8f93';
      g.fillRect(X(1, x0 + 0.2), Y(1, 1.75), 2.2 * px, 4);
      for (let k = 0; k < 6; k++) {
        g.fillStyle = `hsl(${Math.floor(r() * 50)},50%,${40 + r() * 30}%)`;
        g.fillRect(X(1, x0 + 0.3 + k * 0.33), Y(1, 1.95), 0.22 * px, 0.2 * py);
      }
      // menu photos
      for (let k = 0; k < 4; k++) {
        g.fillStyle = '#f6f1e6';
        g.fillRect(X(1, x0 + 0.25 + k * 0.55), Y(1, 2.25), 0.45 * px, 0.32 * py);
        g.fillStyle = `hsl(${20 + Math.floor(r() * 30)},60%,${45 + r() * 15}%)`;
        g.fillRect(X(1, x0 + 0.3 + k * 0.55), Y(1, 2.2), 0.35 * px, 0.18 * py);
      }
      // steel counter with glass display
      g.fillStyle = '#a9adb0';
      g.fillRect(X(1, x0 + 0.08), Y(1, 1.0), 2.5 * px, 1.0 * py);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(X(1, x0 + 0.15), Y(1, 1.0), 2.36 * px, 0.06 * py);
      g.fillStyle = 'rgba(200,220,230,0.35)';
      g.fillRect(X(1, x0 + 0.2), Y(1, 1.45), 2.2 * px, 0.45 * py);
      // lightbox signboard
      const style = Math.floor(r() * 4);
      const bg = ['#f5f1e6', '#1f3f8f', '#c42a26', '#f0d24a'][style];
      const fg = ['#c42a26', '#f6d24a', '#ffffff', '#1f1f1f'][style];
      g.fillStyle = bg;
      g.fillRect(X(1, x0 + 0.05), Y(1, 3.05), 2.57 * px, 0.62 * py);
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 ${Math.round(0.36 * py)}px "PingFang SC","Heiti SC","Songti SC",sans-serif`;
      g.fillText(dishes[Math.floor(r() * dishes.length)], X(1, x0 + 1.33), Y(1, 2.76));
      g.fillStyle = '#5a5d60';
      g.fillRect(X(1, x0 + 2.6), Y(1, 3.2), 0.07 * px, 3.2 * py);
    }
  }
  // tile 4: level-1 mid layer (cut-out): a clothes rack and souvenir stand in front of the stalls
  {
    g.clearRect(X(4, 0), Y(4, 3.2), T, T);
    for (let k = 0; k < 3; k++) {
      const x0 = 0.4 + k * 2.6 + r() * 0.5;
      g.fillStyle = '#9aa0a4';
      g.fillRect(X(4, x0), Y(4, 1.65), 1.5 * px, 3);
      g.fillRect(X(4, x0), Y(4, 1.65), 3, 1.65 * py);
      g.fillRect(X(4, x0 + 1.5), Y(4, 1.65), 3, 1.65 * py);
      for (let j = 0; j < 6; j++) garment(g, X(4, x0 + j * 0.24), Y(4, 1.6), 0.3 * px, (0.65 + r() * 0.2) * py, r);
    }
  }
  // tile 5: level-2 mid layer (cut-out): tables with red tops and round stools, a few diners
  {
    g.clearRect(X(5, 0), Y(5, 3.2), T, T);
    for (let k = 0; k < 3; k++) {
      const x0 = 0.5 + k * 2.6 + r() * 0.4;
      g.fillStyle = '#b6332c';
      g.fillRect(X(5, x0), Y(5, 0.78), 1.2 * px, 0.05 * py);
      g.fillStyle = '#7c7f82';
      g.fillRect(X(5, x0 + 0.55), Y(5, 0.74), 0.08 * px, 0.74 * py);
      for (const sxm of [x0 - 0.25, x0 + 1.25]) {
        g.fillStyle = '#c23a33';
        g.fillRect(X(5, sxm), Y(5, 0.46), 0.3 * px, 0.05 * py);
        g.fillStyle = '#7c7f82';
        g.fillRect(X(5, sxm + 0.12), Y(5, 0.42), 0.05 * px, 0.42 * py);
      }
      if (r() < 0.6) {
        // a seated diner (soft silhouette): alpha 0.8 marks a person
        g.fillStyle = `rgba(${60 + r() * 60},${55 + r() * 40},${50 + r() * 40},0.8)`;
        const dx = x0 - 0.2 + r() * 1.4;
        g.beginPath();
        g.ellipse(X(5, dx + 0.15), Y(5, 1.2), 0.11 * px, 0.13 * py, 0, 0, Math.PI * 2);
        g.fill();
        g.fillRect(X(5, dx), Y(5, 1.05), 0.32 * px, 0.6 * py);
      }
    }
  }
  const t = tex(c, true, false);
  return t;
}

/**
 * Interior-mapped hall behind an opening: back wall from the atlas, tiled floor, ceiling with
 * fluorescent tubes and ducts, one cut-out layer of furniture. uv = metres from the opening's
 * lower-left corner as seen from outside.
 */
// souvenir-stall garments: mostly navy, white, black, grey and red tees, a few bright prints; each
// drawn as a hanging shirt with shoulders, side shading and a printed chest motif
const GARMENTS = ['#1f2a44', '#f1efe8', '#1b1b1d', '#8d9094', '#b3262a', '#2f5d8a', '#e9e4d2', '#3d5a3a', '#c9b48a', '#d9822b', '#6a2c3e', '#f2f2f2'];
function garment(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number) {
  const c = GARMENTS[Math.floor(r() * GARMENTS.length)];
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x + w * 0.3, y);
  g.lineTo(x + w * 0.7, y);
  g.lineTo(x + w, y + h * 0.12);
  g.lineTo(x + w * 0.88, y + h * 0.3);
  g.lineTo(x + w * 0.84, y + h);
  g.lineTo(x + w * 0.16, y + h);
  g.lineTo(x + w * 0.12, y + h * 0.3);
  g.lineTo(x, y + h * 0.12);
  g.closePath();
  g.fill();
  const sh = g.createLinearGradient(x, 0, x + w, 0);
  sh.addColorStop(0, 'rgba(0,0,0,0.35)');
  sh.addColorStop(0.35, 'rgba(0,0,0,0)');
  sh.addColorStop(0.7, 'rgba(255,255,255,0.06)');
  sh.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = sh;
  g.fill();
  if (r() < 0.6) {
    g.fillStyle = r() < 0.5 ? 'rgba(200,40,40,0.8)' : r() < 0.5 ? 'rgba(240,235,220,0.8)' : 'rgba(30,30,30,0.7)';
    g.fillRect(x + w * 0.3, y + h * 0.3, w * 0.4, h * 0.22);
  }
}

function hallMaterial(atlas: THREE.Texture, o: { w: number; h: number; depth: number; back: number; mid: number; floor: 'market' | 'hawker'; right: THREE.Vector3; out: THREE.Vector3 }) {
  const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1, metalness: 0, envMapIntensity: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.hAtlas = { value: atlas };
    sh.uniforms.hNight = FACADE_NIGHT;
    sh.uniforms.hR = { value: o.right };
    sh.uniforms.hN = { value: o.out };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHW;\nvarying vec2 vHUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vHW;
varying vec2 vHUv;
uniform sampler2D hAtlas;
uniform float hNight;
uniform vec3 hR;
uniform vec3 hN;
float hHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 hTile(float tile, vec2 m) {
  vec2 a = vec2(fract(m.x / 8.0), clamp(m.y / 3.2, 0.002, 0.998));
  vec2 tl = vec2(mod(tile, 4.0), floor(tile / 4.0));
  return texture2D(hAtlas, vec2((tl.x + a.x) / 4.0, 1.0 - (tl.y + 1.0 - a.y) / 2.0)).rgb;
}
vec4 hTileA(float tile, vec2 m) {
  vec2 a = vec2(fract(m.x / 8.0), clamp(m.y / 3.2, 0.002, 0.998));
  vec2 tl = vec2(mod(tile, 4.0), floor(tile / 4.0));
  return texture2D(hAtlas, vec2((tl.x + a.x) / 4.0, 1.0 - (tl.y + 1.0 - a.y) / 2.0));
}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 V = normalize(vHW - cameraPosition);
  vec3 d = vec3(dot(V, hR), V.y, dot(V, -hN));
  d.z = max(d.z, 0.02);
  vec3 p = vec3(vHUv, 0.0);
  float W = ${o.w.toFixed(2)}, H = ${o.h.toFixed(2)}, D = ${o.depth.toFixed(2)};
  float tx = d.x > 0.0 ? (W + 0.2 - p.x) / d.x : (-0.2 - p.x) / min(d.x, -1e-4);
  float ty = d.y > 0.0 ? (H - p.y) / d.y : (0.0 - p.y) / min(d.y, -1e-4);
  float tz = D / d.z;
  float t = min(min(tx, ty), tz);
  vec3 h = p + d * t;
  vec3 col;
  if (t == tz) col = hTile(${o.back.toFixed(1)}, h.xy);
  else if (t == tx) col = vec3(0.62, 0.6, 0.56);
  else if (d.y < 0.0) {
    vec2 f = floor(h.xz / ${o.floor === 'hawker' ? '0.3' : '0.4'});
    float chk = mod(f.x + f.y, 2.0);
    col = ${o.floor === 'hawker' ? 'mix(vec3(0.78, 0.72, 0.62), vec3(0.72, 0.66, 0.57), chk)' : 'mix(vec3(0.66, 0.66, 0.64), vec3(0.6, 0.6, 0.58), chk)'};
    col *= 0.9 + 0.1 * hHash(f);
  } else {
    // ceiling: grey slab with beams every 4 m, fluorescent tubes every 2 m, a silver duct
    col = vec3(0.36, 0.36, 0.37);
    if (fract(h.x / 4.0) < 0.06) col *= 0.7;
    float tz2 = fract(h.z / 2.0 + 0.25);
    if (abs(tz2 - 0.5) < 0.04 && fract(h.x / 2.4) < 0.5) col = vec3(5.0, 5.0, 4.8);
    if (abs(h.z - D * 0.55) < 0.3) col = vec3(0.62, 0.63, 0.64);
  }
  float fall = mix(1.0, 0.6, clamp(h.z / D, 0.0, 1.0));
  // cut-out layer (furniture) at about 2.2 m in
  float zm = 2.2;
  float tm = zm / d.z;
  if (tm < t) {
    vec3 hm = p + d * tm;
    if (hm.y > 0.0 && hm.y < H && hm.x > -0.2 && hm.x < W + 0.2) {
      vec4 mc = hTileA(${o.mid.toFixed(1)}, hm.xy);
      if (mc.a > 0.5) {
        if (mc.a < 0.9) col = mix(vec3(dot(mc.rgb, vec3(0.3, 0.59, 0.11))), mc.rgb, 0.3) * 0.6;
        else col = mc.rgb;
        fall = 0.95;
      }
    }
  }
  vec3 lightC = vec3(1.0, 0.96, 0.9);
  totalEmissiveRadiance = col * fall * lightC * mix(0.62, 1.0, hNight);
}`
      );
  };
  m.customProgramCacheKey = () => `ccHall_${o.w}_${o.h}_${o.depth}_${o.back}_${o.mid}_${o.floor}`;
  return m;
}

/** a tube between two points, merged into a list of geometries */
function tube(list: THREE.BufferGeometry[], a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6) {
  const len = a.distanceTo(b);
  if (len < 1e-3) return;
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q);
  g.translate(mid.x, mid.y, mid.z);
  list.push(g.toNonIndexed());
}

function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  for (const g of list) {
    pos.push(...(g.getAttribute('position').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.computeBoundingSphere();
  return out;
}

/** monotone cubic through (s, v) knots */
function spline(knots: [number, number][], s: number) {
  if (s <= knots[0][0]) return knots[0][1];
  for (let i = 0; i < knots.length - 1; i++) {
    const [s0, v0] = knots[i], [s1, v1] = knots[i + 1];
    if (s <= s1) {
      const u = (s - s0) / (s1 - s0);
      const k = u * u * (3 - 2 * u);
      return v0 + (v1 - v0) * k;
    }
  }
  return knots[knots.length - 1][1];
}

const texLoader = textureLoader;
function pbrTex(file: string, srgb: boolean, rep = 1) {
  const t = texLoader.load('/textures/pbr/' + file);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.repeat.set(rep, rep);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Builds the front onto the Chinatown Complex footprint `ring` (podium roof at `top`).
 * `collide` receives the steps' outline. Returns the group, or null if no front edge was found.
 */
/**
 * Light spilling out of the open, tube-lit market floors onto the forecourt and up the front at night (the
 * night light field bakes these as pools; GameEngine.bakeWorldAO). No floodlights are assumed: only what the
 * lit floors themselves throw out.
 */
export const ccSpillLights: { x: number; z: number; h: number; power: number }[] = [];

export function buildChinatownComplexFront(scene: THREE.Scene, ringIn: Ring, top: number, collide: (r: Ring) => void): THREE.Group | null {
  const ring = ringIn.slice();
  // the long edge nearest Kreta Ayer Square, facing it
  let best = -1, bd = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 30) continue;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const d = Math.hypot(SQUARE[0] - mx, SQUARE[1] - mz);
    if (d < bd) { bd = d; best = i; }
  }
  if (best < 0 || bd > 30) return null;
  // t runs from the edge's north end (the blue frame, on the right as seen from the square)
  let [ax, az] = ring[best], [bx, bz] = ring[(best + 1) % ring.length];
  if (az < bz) [ax, az, bx, bz] = [bx, bz, ax, az];
  const L0 = Math.hypot(bx - ax, bz - az);
  let nx = (bz - az) / L0, nz = -(bx - ax) / L0;
  if ((SQUARE[0] - ax) * nx + (SQUARE[1] - az) * nz < 0) { nx = -nx; nz = -nz; }
  const F = new EdgeFrame([ax, az], [bx, bz], [nx, nz]);
  const L = F.L;
  const V3 = (t: number, y: number, o: number) => new THREE.Vector3(...(F.P(t, y, o) as [number, number, number]));
  const right = new THREE.Vector3(F.tRight ? F.dx : -F.dx, 0, F.tRight ? F.dz : -F.dz);
  const outV = new THREE.Vector3(nx, 0, nz);

  ccSpillLights.length = 0;
  for (let t = 3; t < L - 2; t += 6) {
    const q = F.P(t, 0, 3.2) as [number, number, number];
    ccSpillLights.push({ x: q[0], z: q[2], h: 8, power: 0.62 });
  }
  const g = new THREE.Group();
  g.name = 'chinatown-complex-front';
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o });
  const paint = (color: string, rough = 0.8, k = 1) => plasterize(std({ color, roughness: rough }), { detail: 0.8 * k, streaks: 0.9 * k, base: 0.7, floor0: 3.6, storey: 4.45, scale: 2.2 });

  // the car-park block's deck upstands stand up to 0.85 m proud: the skin goes just in front
  const SKIN = 0.95, FRONT = 2.75;
  const FR0 = 3.0, PIL1 = 4.9, FR1 = 10.6; // blue frame: pilaster 3-4.9, grid to 10.6
  const COLS = [11.3, 18.7, 26.0];
  for (let t = 33.0; t < L - 2; t += 7.2) COLS.push(t);
  const CAN0 = 4.5, CAN1 = 25.6; // canopy span (south end curls up)
  const STEPS0 = 6.0, STEPS1 = 25.6, RISERS = 8, TREAD = 0.35;
  const stepOut = FRONT + 0.8;

  // 1. patchwork panels over the upper storeys (t 0.7 .. L)
  {
    const tA = 0.7, tB = L;
    const pw = patchworkTex(tA, tB, top, F.tRight);
    const q = new Quads();
    F.face(q, tA, tB, BAND1, top, SKIN);
    // return at the north end back to the wall
    q.quad(F.P(tA, BAND1, 0), F.P(tA, top, 0), F.P(tA, top, SKIN), F.P(tA, BAND1, SKIN), [F.tRight ? -F.dx : F.dx, 0, F.tRight ? -F.dz : F.dz]);
    const mat = std({ map: pw.map, normalMap: pw.normalMap, roughnessMap: pw.roughnessMap, roughness: 1 });
    mat.normalScale.set(0.9, 0.9);
    g.add(q.mesh(mat, 'ccx-patchwork'));
    // the coping's top
    const cq = new Quads();
    cq.quad(F.P(tA, top, 0), F.P(tA, top, SKIN + 0.12), F.P(tB, top, SKIN + 0.12), F.P(tB, top, 0), [0, 1, 0]);
    g.add(cq.mesh(std({ color: C.coping, roughness: 0.9 }), 'ccx-coping'));
  }

  // 2. yellow band under the canopy (a fascia brought forward to the column line), side walls of the wings
  const yellow = paint(C.band, 0.8, 1.8);
  {
    const q = new Quads();
    // (starts at the blue frame's edge: behind the frame's openings the photos show glazing, not yellow)
    F.face(q, FR1, L, L2TOP, BAND1, FRONT);
    F.box(q, FR1, L, BAND1 - 0.08, BAND1, SKIN, FRONT); // its top, closing back to the panels
    // north wing (t 0-3): yellow wall down to the ground beside the frame
    F.face(q, 0, FR0, STEP, L2TOP, FRONT - 0.6);
    F.box(q, 0, FR0, 0, STEP, SKIN, FRONT - 0.6);
    g.add(q.mesh(yellow, 'ccx-yellow'));
    // the band's underside and the level-2 ceiling edge
    const s = new Quads();
    s.quad(F.P(0, L2TOP, SKIN), F.P(0, L2TOP, FRONT), F.P(L, L2TOP, FRONT), F.P(L, L2TOP, SKIN), [0, -1, 0]);
    s.quad(F.P(0, SLAB0, SKIN), F.P(0, SLAB0, FRONT), F.P(L, SLAB0, FRONT), F.P(L, SLAB0, SKIN), [0, -1, 0]);
    g.add(s.mesh(std({ color: '#7c7b78', roughness: 0.95 }), 'ccx-soffits'));
  }

  // 3. interiors: level 1 market and level 2 hawker centre, seen through the open front
  {
    const atlas = hallAtlas();
    const l1 = new Quads(), l2 = new Quads();
    const t0 = PIL1, t1 = L - 0.3;
    const w = t1 - t0;
    F.face(l1, t0, t1, STEP, SLAB0, SKIN, [0, 0, w, SLAB0 - STEP]);
    F.face(l2, t0, t1, SLAB1, L2TOP, SKIN, [0, 0, w, L2TOP - SLAB1]);
    g.add(l1.mesh(hallMaterial(atlas, { w, h: SLAB0 - STEP, depth: 9, back: 0, mid: 4, floor: 'market', right, out: outV }), 'ccx-hall-l1'));
    g.add(l2.mesh(hallMaterial(atlas, { w, h: L2TOP - SLAB1, depth: 14, back: 1, mid: 5, floor: 'hawker', right, out: outV }), 'ccx-hall-l2'));
  }

  // 4. white slab edge at level 2, terracotta lattice balustrade on it, columns with lamps
  {
    const slab = new Quads();
    F.box(slab, FR1, L, SLAB0, SLAB1, SKIN, FRONT);
    F.box(slab, PIL1, FR1, SLAB0 + 0.1, SLAB1 - 0.1, SKIN, FRONT - 1.0);
    g.add(slab.mesh(paint(C.slab, 0.85), 'ccx-slab'));
    const bal = new Quads();
    F.face(bal, FR1 + 0.2, L, SLAB1, SLAB1 + 0.95, FRONT - 0.15, [0, 0, (L - FR1) / 2, 1]);
    g.add(bal.mesh(std({ map: lattice(), transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7 }), 'ccx-balustrade'));
    const cols = new Quads();
    for (const t of COLS) F.box(cols, t - 0.55, t + 0.55, STEP, L2TOP, FRONT - 1.1, FRONT + 0.02, 1);
    const colMat = paint(C.terracotta, 0.75, 1.7);
    g.add(cols.mesh(colMat, 'ccx-columns'));
    // lantern lamps on the columns (fixtures only)
    const lampG: THREE.BufferGeometry[] = [], lampTop: THREE.BufferGeometry[] = [];
    for (const t of COLS.slice(0, 3)) {
      const p = V3(t, 3.1, FRONT + 0.35);
      const body = new THREE.CylinderGeometry(0.17, 0.13, 0.45, 6);
      body.translate(p.x, p.y, p.z);
      lampG.push(body.toNonIndexed());
      const cap = new THREE.ConeGeometry(0.26, 0.2, 6);
      cap.translate(p.x, p.y + 0.32, p.z);
      lampTop.push(cap.toNonIndexed());
      tube(lampG, V3(t, 3.45, FRONT + 0.02), V3(t, 3.45, FRONT + 0.35), 0.025, 4);
    }
    g.add(new THREE.Mesh(merge(lampG), std({ color: '#2a2622', roughness: 0.5, metalness: 0.5, emissive: new THREE.Color('#ffcf8a'), emissiveIntensity: 0.05 })));
    g.add(new THREE.Mesh(merge(lampTop), std({ color: '#8f2a22', roughness: 0.6 })));
  }

  // 5. name board in the middle bay
  {
    const nb = nameBoard();
    const mid = (COLS[0] + COLS[1]) / 2, w = 6.0;
    const q = new Quads();
    F.face(q, mid - w / 2, mid + w / 2, 3.65, 5.4, FRONT + 0.25);
    const back = new Quads();
    F.box(back, mid - w / 2 - 0.05, mid + w / 2 + 0.05, 3.6, 5.45, FRONT - 0.05, FRONT + 0.24);
    g.add(back.mesh(std({ color: '#191a1c', roughness: 0.6 }), 'ccx-nameboard-box'));
    g.add(q.mesh(std({ map: nb.map, metalnessMap: nb.metalnessMap, metalness: 1, roughness: 0.45, normalMap: nb.normalMap }), 'ccx-nameboard'));
  }

  // 6. canopy: cantilevered white roof sheet, wave-topped Warren truss, ribs, south-end curl, cables
  {
    const knots: [number, number][] = [[0, 0.55], [0.1, 0.7], [0.3, 0.05], [0.56, 0.62], [0.82, 0.0], [1, 0.15]];
    const yTop = (t: number) => 9.75 + spline(knots, (CAN1 - t) / (CAN1 - CAN0));
    const OUT = FRONT + 1.7;
    const roof = new Quads(), steel: THREE.BufferGeometry[] = [];
    const n = 60;
    let prev: THREE.Vector3[] | null = null;
    for (let i = 0; i <= n; i++) {
      const t = CAN0 + ((CAN1 - CAN0) * i) / n;
      const y = yTop(t);
      const pts = [V3(t, 10.55, SKIN), V3(t, y + 0.12, OUT)];
      if (prev) {
        // sheet from the wall to the truss's top chord
        roof.quad([prev[0].x, prev[0].y, prev[0].z], [prev[1].x, prev[1].y, prev[1].z], [pts[1].x, pts[1].y, pts[1].z], [pts[0].x, pts[0].y, pts[0].z], [0, 1, 0]);
      }
      prev = pts;
    }
    // south-end curl: the top chord's tip sweeps up like a roof ridge end
    const curlSteel: THREE.BufferGeometry[] = [];
    {
      const m = 8;
      let pa: THREE.Vector3[] | null = null;
      for (let i = 0; i <= m; i++) {
        const k = i / m;
        const t = CAN1 + k * 2.2;
        const lift = k * k * 1.7;
        const w = 1 - k * 0.85;
        const pts = [V3(t, 10.55 + lift * 0.4, OUT - (OUT - SKIN) * w), V3(t, yTop(CAN1) + 0.12 + lift, OUT + k * 0.3)];
        // the curl is open steel (the photos show the truss sweeping up, not a sheet)
        if (pa) tube(curlSteel, pa[1], pts[1], 0.12);
        pa = pts;
      }
    }
    g.add(roof.mesh(std({ color: '#eeeeea', roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide }), 'ccx-canopy'));
    // the yellow band rises behind the truss to meet the sheet, so its top edge follows the wave
    // (2023-11-09 and 2024-09-24 photos: no panels show between the band and the canopy)
    {
      const yq = new Quads();
      const hAt = (t: number) => 10.55 + (yTop(t) + 0.12 - 10.55) * ((FRONT - SKIN) / (OUT - SKIN)) - 0.02;
      for (let i = 0; i < n; i++) {
        const ta = CAN0 + ((CAN1 - CAN0) * i) / n, tb = CAN0 + ((CAN1 - CAN0) * (i + 1)) / n;
        yq.quad(F.P(ta, BAND1, FRONT), F.P(ta, hAt(ta), FRONT), F.P(tb, hAt(tb), FRONT), F.P(tb, BAND1, FRONT), F.N);
      }
      g.add(yq.mesh(yellow, 'ccx-yellow-wave'));
    }
    // truss: top chord on the wave, bottom chord a gentler curve 0.6-1.0 m below, diagonals every 0.75 m
    const top = (t: number) => V3(t, yTop(t), OUT);
    const bot = (t: number) => V3(t, 9.0 + (yTop(t) - 9.75) * 0.45, OUT - 0.25);
    const step = 0.75;
    for (let t = CAN0; t < CAN1 - 1e-3; t += step) {
      const t2 = Math.min(CAN1, t + step);
      tube(steel, top(t), top(t2), 0.14);
      tube(steel, bot(t), bot(t2), 0.11);
      tube(steel, top(t), bot((t + t2) / 2), 0.06, 6);
      tube(steel, bot((t + t2) / 2), top(t2), 0.06, 6);
    }
    // cantilever ribs back to the wall every ~3.5 m
    for (let t = CAN0 + 0.5; t < CAN1; t += 3.5) {
      tube(steel, V3(t, 10.45, SKIN), top(t), 0.07);
      tube(steel, V3(t, 9.55, SKIN), bot(t), 0.06);
    }
    // north wing canopy segment (t 0-3)
    const top2 = (t: number) => V3(t, 9.9 + 0.25 * Math.sin((t / 3) * Math.PI), FRONT + 1.0);
    for (let t = 0; t < 3; t += 0.75) {
      tube(steel, top2(t), top2(t + 0.75), 0.07);
      tube(steel, V3(t, 10.4, FRONT - 0.6), top2(t), 0.05, 5);
    }
    const sheet2 = new Quads();
    for (let t = 0; t < 3; t += 0.5) {
      const a = top2(t), b = top2(t + 0.5);
      sheet2.quad(F.P(t, 10.45, FRONT - 0.6), [a.x, a.y + 0.1, a.z], [b.x, b.y + 0.1, b.z], F.P(t + 0.5, 10.45, FRONT - 0.6), [0, 1, 0]);
    }
    g.add(sheet2.mesh(std({ color: '#eeeeea', roughness: 0.5, side: THREE.DoubleSide }), 'ccx-canopy-north'));
    const steelMat = std({ color: '#efefec', roughness: 0.45, metalness: 0.2 });
    const sm = new THREE.Mesh(merge([...steel, ...curlSteel]), steelMat);
    sm.name = 'ccx-truss';
    g.add(sm);
    // pink mast at the foot of the steps, cables to the canopy's south half
    const mastT = 19.1, mastO = stepOut + RISERS * TREAD + 0.6;
    const base = V3(mastT, 0, mastO), head = V3(mastT, 13.4, mastO);
    const mastG = new THREE.CylinderGeometry(0.13, 0.19, 13.4, 14);
    mastG.translate(base.x, 6.7, base.z);
    const mastTip = new THREE.ConeGeometry(0.13, 0.7, 12);
    mastTip.translate(head.x, 13.75, head.z);
    const cables: THREE.BufferGeometry[] = [];
    for (const t of [21.0, 22.6, 24.2, 25.4]) tube(cables, V3(mastT, 13.1, mastO), top(t), 0.018, 4);
    // base: a square plate on a low plinth with four bolts, a welded flange, gusset plates; a collar
    // and cable lugs at the head
    const fix: THREE.BufferGeometry[] = [];
    const add = (geo: THREE.BufferGeometry, y: number, x = 0, z = 0) => { geo.translate(base.x + x, y, base.z + z); fix.push(geo.toNonIndexed()); };
    add(new THREE.BoxGeometry(0.8, 0.12, 0.8), 0.06);
    add(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 16), 0.145);
    for (const [bx, bz] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.09, 6), 0.165, bx, bz);
    for (let k = 0; k < 4; k++) {
      const gus = new THREE.BoxGeometry(0.02, 0.4, 0.22);
      gus.translate(0, 0, 0.27);
      gus.rotateY((k * Math.PI) / 2);
      add(gus, 0.37);
    }
    add(new THREE.CylinderGeometry(0.19, 0.19, 0.25, 14), 12.95);
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 14), 9.0);
    const mastMat = plasterize(std({ color: C.mast, roughness: 0.5, metalness: 0.15 }), { detail: 0.6, streaks: 1.2, base: 0.4, scale: 1.5 });
    g.add(new THREE.Mesh(merge([mastG.toNonIndexed(), mastTip.toNonIndexed(), ...fix.slice(6)]), mastMat));
    g.add(new THREE.Mesh(merge(fix.slice(0, 6)), std({ color: '#6f7173', roughness: 0.55, metalness: 0.6 })));
    g.add(new THREE.Mesh(merge(cables), std({ color: '#d9d9d6', roughness: 0.4, metalness: 0.6 })));
    collide([[base.x - 0.3, base.z - 0.3], [base.x + 0.3, base.z - 0.3], [base.x + 0.3, base.z + 0.3], [base.x - 0.3, base.z + 0.3]]);
  }

  // 7. blue steel grid frame at the north end, moon-gate screen, roundel pilaster
  {
    const blue = new Quads();
    const o0 = FRONT - 1.0, o1 = FRONT;
    const head0 = 8.85, fy = FR1;
    const m = 0.45;
    // head band (solid, bolted), posts, rails
    F.box(blue, PIL1, FR1, head0, fy, o0, o1 + 0.05);
    const posts = [PIL1, PIL1 + (FR1 - PIL1) / 3, PIL1 + (2 * (FR1 - PIL1)) / 3, FR1 - m / 2];
    for (const t of posts) F.box(blue, t - m / 2, t + m / 2, 0, head0, o0, o1);
    for (const y of [7.05, 5.2, 3.15]) F.box(blue, PIL1, FR1, y, y + m, o0, o1);
    // pilaster
    F.box(blue, FR0, PIL1, 0, fy, SKIN, FRONT + 0.35);
    const frameMat = plasterize(std({ color: C.frameBlue, roughness: 0.62, metalness: 0.05 }), { detail: 0.8, streaks: 1.0, base: 0.8, floor0: 3.6, storey: 4.45 });
    g.add(blue.mesh(frameMat, 'ccx-blueframe'));
    // bolt heads on the head band and pilaster
    const bolts: THREE.BufferGeometry[] = [];
    for (let t = PIL1 + 0.4; t < FR1 - 0.2; t += 0.9)
      for (const y of [head0 + 0.35, fy - 0.35]) {
        const p = V3(t, y, o1 + 0.06);
        const b = new THREE.CylinderGeometry(0.07, 0.07, 0.08, 8);
        b.rotateX(Math.PI / 2);
        b.lookAt(outV);
        b.translate(p.x, p.y, p.z);
        bolts.push(b.toNonIndexed());
      }
    g.add(new THREE.Mesh(merge(bolts), frameMat));
    // white slab panels behind the grid at level 2 floor, glazing in the openings above
    const wp = new Quads();
    F.face(wp, PIL1, FR1, 3.6, 5.2, FRONT - 1.05);
    g.add(wp.mesh(paint(C.slab), 'ccx-frame-panels'));
    // dark glazing and the stair void behind the grid's upper openings (2023 photos), so the band
    // behind no longer shows through as flat yellow blocks
    const gz = new Quads();
    F.face(gz, PIL1, FR1, 5.2, head0, FRONT - 1.08);
    g.add(gz.mesh(std({ color: '#2a3134', roughness: 0.15, metalness: 0.3 }), 'ccx-frame-glazing'));
    // screen with the moon gate, at ground level
    const scrW = FR1 - PIL1 - m, scrH = 3.15;
    const gateR = 1.35, gateC = scrW * 0.5;
    const ms = moonScreen(scrW, scrH, gateR, gateC);
    const sq = new Quads();
    F.face(sq, PIL1 + m / 2, FR1 - m / 2, 0, scrH, FRONT - 0.45);
    g.add(sq.mesh(std({ map: ms.map, normalMap: ms.normalMap, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }), 'ccx-moonscreen'));
    // blue ring round the gate (open at the bottom)
    const ringT = new THREE.TorusGeometry(gateR + 0.1, 0.17, 8, 36, Math.PI * 1.6);
    ringT.rotateZ(-Math.PI * 0.3);
    const gateCentreS = PIL1 + m / 2 + (F.tRight ? gateC : scrW - gateC);
    const gp = V3(gateCentreS, ms.cy, FRONT - 0.35);
    const yaw = Math.atan2(nx, nz);
    ringT.rotateY(yaw);
    ringT.translate(gp.x, gp.y, gp.z);
    g.add(new THREE.Mesh(ringT, frameMat));
    // roundels
    const chars = ['牛', '车', '水', '大', '厦'];
    const rd = roundels(chars);
    const q = new Quads();
    chars.forEach((_, i) => {
      const yc = fy - 1.05 - i * 1.62;
      F.face(q, FR0 + 0.2, PIL1 - 0.2, yc - 0.75, yc + 0.75, FRONT + 0.37, [0, 1 - (i + 1) / chars.length, 1, 1 - i / chars.length]);
    });
    g.add(q.mesh(std({ map: rd.map, metalnessMap: rd.metalnessMap, metalness: 1, roughness: 0.35 }), 'ccx-roundels'));
  }

  // 8. granite steps, nosings, tactile strip, handrails
  {
    const q = new Quads(), nose = new Quads();
    for (let i = 0; i < RISERS; i++) {
      const y = (STEP * (i + 1)) / RISERS;
      const o = stepOut + TREAD * (RISERS - 1 - i);
      F.box(q, STEPS0, STEPS1, 0, y, 0, o + TREAD, 1);
      F.box(nose, STEPS0, STEPS1, y - 0.012, y + 0.004, o + TREAD - 0.05, o + TREAD + 0.004);
    }
    // landing between the steps and the hall
    F.box(q, PIL1, L - 0.3, 0, STEP, 0, stepOut, 1);
    const gran = std({ map: pbrTex('tpl_granite_diff.jpg', true), normalMap: pbrTex('tpl_granite_nor.jpg', false), roughnessMap: pbrTex('tpl_granite_rough.jpg', false), color: '#d9d6d0', roughness: 1 });
    g.add(q.mesh(gran, 'ccx-steps'));
    g.add(nose.mesh(std({ color: '#5d5a55', roughness: 0.7 }), 'ccx-nosings'));
    const tq = new Quads();
    const oFoot = stepOut + TREAD * RISERS;
    tq.quad(F.P(STEPS0, 0.012, oFoot + 0.05), F.P(STEPS0, 0.012, oFoot + 0.65), F.P(STEPS1, 0.012, oFoot + 0.65), F.P(STEPS1, 0.012, oFoot + 0.05), [0, 1, 0], [0, 0, (STEPS1 - STEPS0) / 0.3, 2]);
    g.add(tq.mesh(std({ color: '#e0b72e', roughness: 0.7 }), 'ccx-tactile'));
    const rails: THREE.BufferGeometry[] = [];
    for (const t of [STEPS0 + (STEPS1 - STEPS0) * 0.2, STEPS0 + (STEPS1 - STEPS0) * 0.52, STEPS1 - 1.2]) {
      const a = V3(t, 0.95, oFoot - 0.1), b = V3(t, STEP + 0.95, stepOut + 0.1);
      tube(rails, a, b, 0.025, 8);
      for (const k of [0, 0.5, 1]) {
        const pt = a.clone().lerp(b, k);
        tube(rails, pt, pt.clone().setY(pt.y - 0.95), 0.022, 6);
      }
    }
    g.add(new THREE.Mesh(merge(rails), std({ color: '#c8cbcd', roughness: 0.25, metalness: 0.9 })));
    const P0 = F.P(STEPS0, 0, 0), P1 = F.P(STEPS1, 0, 0), P2 = F.P(STEPS1, 0, oFoot), P3 = F.P(STEPS0, 0, oFoot);
    collide([[P0[0], P0[2]], [P1[0], P1[2]], [P2[0], P2[2]], [P3[0], P3[2]]]);
  }

  // 9. rooftop: air-con condensers along the parapet
  {
    const ac = new Quads();
    for (let t = 2; t < L - 2; t += 3.1) F.box(ac, t, t + 1.0, top, top + 0.85, -1.4, -0.75);
    g.add(ac.mesh(std({ color: '#cfd0cc', roughness: 0.55, metalness: 0.2 }), 'ccx-aircon'));
  }

  for (const c of g.children) {
    c.castShadow = true;
    c.receiveShadow = true;
    c.matrixAutoUpdate = false;
    c.updateMatrix();
  }
  scene.add(g);
  return g;
}
