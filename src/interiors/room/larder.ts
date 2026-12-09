// The larder atlas: food, packaging and the dirty working surfaces of a kopi and toast station, at a
// resolution the close-up cameras need (a 1024 atlas of its own, 'food' and 'foodLit' materials).
//   toast faces   raw crumb, half done, done over charcoal (the clamp's wire marks), spread with kaya
//   crusts        raw and toasted; butter (block skin, cut face), the foil it came in; kaya
//   tins          three invented brands of milk, each label printed twice round the tin; a punched lid
//   cloth         the kopi sock's cotton stained by years of coffee, wet terry, a grey rag
//   fire          charcoal, embers (lit), ash, mild steel black from the fire, cast iron, old aluminium
//                 with a sooted bottom, white enamel with chips
//   small         egg shell, egg-tray pulp, condensed milk, coffee, sugar, a bread bag, a charcoal sack,
//                 a palm-leaf fan, a chopping board
// Every brand is invented. Text that a camera can read is in a typeface bundled with the room
// (room/fonts.ts) with generic fallbacks.
import type { AtlasBake, Px, Reg } from './bake';
import { face } from './fonts';
import { fbm, hash2, lcg, mix, smooth, vnoise, vnoise2 } from './noise';

const R = (x: number, y: number, w: number, h: number): Reg => ({ x, y, w, h });
export const FOOD_SIZE = 1024;
export const FOOD = {
  toastRaw: R(0, 0, 256, 256),
  toastLight: R(256, 0, 256, 256),
  toastDone: R(512, 0, 256, 256),
  toastKaya: R(768, 0, 256, 256),
  crust: R(0, 256, 256, 64),
  crustToast: R(0, 320, 256, 64),
  butter: R(256, 256, 128, 128),
  butterCut: R(384, 256, 128, 128),
  foil: R(512, 256, 256, 128),
  kaya: R(768, 256, 128, 128),
  kayaLabel: R(896, 256, 128, 128),
  tinCondensed: R(0, 384, 384, 128),
  tinEvap: R(384, 384, 384, 128),
  tinLid: R(768, 384, 128, 128),
  milk: R(896, 384, 64, 64),
  coffee: R(960, 384, 64, 64),
  sugar: R(896, 448, 64, 64),
  steelDark: R(960, 448, 64, 64),
  tinCreamer: R(0, 512, 384, 128),
  sock: R(384, 512, 128, 128),
  terry: R(512, 512, 128, 128),
  rag: R(640, 512, 128, 128),
  loafBag: R(768, 512, 256, 128),
  charcoal: R(0, 640, 128, 128),
  charAsh: R(128, 640, 128, 128),
  ember: R(256, 640, 128, 128),
  ash: R(384, 640, 128, 128),
  sootMetal: R(512, 640, 128, 128),
  castIron: R(640, 640, 128, 128),
  aluOld: R(768, 640, 128, 128),
  enamel: R(896, 640, 128, 128),
  egg: R(0, 768, 128, 128),
  pulp: R(128, 768, 128, 128),
  sack: R(256, 768, 256, 128),
  fan: R(512, 768, 128, 128),
  board: R(640, 768, 256, 128),
  plasticRed: R(896, 768, 64, 64),
  plasticBlue: R(960, 768, 64, 64),
  plasticClear: R(896, 832, 64, 64),
  rubberBlack: R(960, 832, 64, 64),
  wood: R(0, 896, 256, 128),
  bread: R(256, 896, 128, 128),
  crumbBits: R(384, 896, 128, 128),
  powderLabel: R(512, 896, 256, 128),
  maltLabel: R(768, 896, 256, 128),
} as const;
export type FoodRegs = typeof FOOD;

const SANS = (px: number) => face('cond', px), SERIF = (px: number) => face('serif', px), CN = (px: number) => face('hei', px), CNB = (px: number) => face('heiBold', px);

// ------------------------------------------------------------------ noise
/** Cellular noise in a unit square tiled `n` cells across (wrapping): distance to nearest and second nearest feature, in cells. */
function worley(u: number, v: number, n: number, seed: number, stretch = 1): [number, number] {
  const x = u * n, y = v * n * stretch, ny = Math.round(n * stretch);
  const ix = Math.floor(x), iy = Math.floor(y);
  let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j;
      const wx = ((cx % n) + n) % n, wy = ((cy % ny) + ny) % ny;
      const fx = cx + hash2(wx, wy, seed), fy = cy + hash2(wx, wy, seed + 1);
      const d = Math.hypot(fx - x, (fy - y) / 1);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) d2 = d;
    }
  return [d1, d2];
}
const cl = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const set = (p: Px, r: number, g: number, b: number) => {
  p.r = r;
  p.g = g;
  p.b = b;
};

/**
 * The crumb of a sliced white loaf as a field: 0 in a pore, 1 on a cell wall; `tear` long tears that
 * run along the rise of the loaf (v). Wraps.
 */
function crumb(u: number, v: number, seed: number) {
  // fine pores (1 to 2 mm) everywhere, stretched along the rise; a few bigger holes; the odd tear
  const [a1, a2] = worley(u, v, 70, seed, 0.75);
  const [b1] = worley(u + 0.31, v + 0.17, 120, seed + 2, 0.8);
  const [c1] = worley(u + 0.7, v + 0.4, 16, seed + 4, 0.7);
  const big = hash2(Math.floor((u + 0.7) * 16), Math.floor((v + 0.4) * 16 * 0.7), seed + 5) > 0.82 ? smooth(0.1, 0.24, c1) : 1;
  const jitter = 0.1 * (fbm(u, v, 40, 2, seed + 6) - 0.5);
  const pore = Math.min(smooth(0.2, 0.42, a1 + jitter), 0.35 + 0.65 * smooth(0.14, 0.32, b1), big);
  const wall = smooth(0.04, 0.16, a2 - a1);
  const tear = smooth(0.93, 0.98, vnoise2(u * 30, v * 5, 30, 5, seed + 8)) * smooth(0.6, 0.8, fbm(u, v, 5, 2, seed + 9));
  return { pore: pore * (1 - 0.7 * tear), wall };
}

// ------------------------------------------------------------------ painters
type Tone = { r: number; g: number; b: number };
/** A slice face: `toast` 0 raw, 1 done; `char` how much charcoal grill marking; `kaya` spread over it. */
function sliceFace(bk: AtlasBake, r: Reg, seed: number, toast: number, char: number, kaya: number) {
  bk.fill(r, '#e9dcc0', 0.9, 0);
  const raw: Tone = { r: 0.9, g: 0.85, b: 0.74 }, done: Tone = { r: 0.7, g: 0.52, b: 0.34 }, deep: Tone = { r: 0.44, g: 0.28, b: 0.15 };
  bk.texel(r, (x, y, p, u, v) => {
    const { pore, wall } = crumb(u, v, seed);
    // the slice face is the whole region: the outline of the slice sits 4% in (the geometry maps its outline to that)
    const ex = Math.min(u, 1 - u), ey = Math.min(v, 1 - v), e = Math.min(ex, ey);
    // toast colour is never even: it browns from the edges in, in blotches where the slice sat closest to the heat
    const blotch = fbm(u, v, 4, 4, seed + 11), fine = fbm(u, v, 18, 3, seed + 12);
    let t = toast * (0.66 + 0.8 * (blotch - 0.5) + 0.3 * (fine - 0.5) + 0.4 * smooth(0.1, 0.0, e));
    // the clamp's wires: a grid on a 14 mm pitch, the bars that touched hardest darkest
    if (char > 0) {
      const gu = Math.abs(((u * 8.3 + 0.2) % 1) - 0.5), gv = Math.abs(((v * 8.3 + 0.45) % 1) - 0.5);
      const bar = Math.max(Math.exp(-(((0.5 - gu) / 0.05) ** 2)), Math.exp(-(((0.5 - gv) / 0.05) ** 2)));
      // a wire marks only where the slice touched it: broken lines, soft
      t += char * 0.22 * bar * smooth(0.35, 0.7, vnoise(u * 14, v * 14, 0, seed + 3));
      // char specks where a crumb stood proud
      if (wall > 0.6 && hash2(x, y, seed + 5) > 0.985) t += char * 0.8;
    }
    t = cl(t);
    const base = t < 0.7 ? { r: mix(raw.r, done.r, t / 0.7), g: mix(raw.g, done.g, t / 0.7), b: mix(raw.b, done.b, t / 0.7) } : { r: mix(done.r, deep.r, (t - 0.7) / 0.3), g: mix(done.g, deep.g, (t - 0.7) / 0.3), b: mix(done.b, deep.b, (t - 0.7) / 0.3) };
    // pores are in shade, and less browned inside
    const sh = mix(0.8, 1, pore) * (0.98 + 0.03 * wall);
    let cr = base.r * sh, cg = base.g * sh, cb = base.b * sh;
    p.h = 0.7 * (pore - 0.5) + 0.15 * wall + 0.25 * (fine - 0.5);
    p.rough = 0.86 + 0.08 * (1 - pore);
    if (kaya > 0) {
      // kaya scraped on with a knife: a thin glossy coat, thicker in broad strokes, the crumb's holes
      // filled and its walls showing through where the knife pressed hardest
      const stroke = fbm(u * 0.6 + 0.3 * fbm(u, v, 2, 2, seed + 30), v * 1.4, 3, 3, seed + 31);
      const thick = cl(0.35 + 1.1 * (stroke - 0.45) + 0.35 * (1 - pore));
      const cover = cl(kaya * (0.75 + 0.6 * (stroke - 0.4)) * smooth(0.0, 0.06, e));
      const kr = mix(0.66, 0.42, thick), kg = mix(0.5, 0.27, thick), kb = mix(0.22, 0.09, thick);
      cr = mix(cr, kr, cover);
      cg = mix(cg, kg, cover);
      cb = mix(cb, kb, cover);
      p.rough = mix(p.rough, 0.22 + 0.2 * (1 - thick), cover);
      p.h = mix(p.h, 0.25 * thick, cover * 0.85);
    }
    set(p, cr, cg, cb);
  });
}

/** The crust round a slice: a band across u, the outer skin at v = 0. */
function crustBand(bk: AtlasBake, r: Reg, seed: number, toast: number) {
  bk.fill(r, '#8a5a2c', 0.75, 0);
  bk.texel(r, (x, y, p, u, v) => {
    const n = fbm(u, v, 12, 4, seed), s = vnoise2(u * 60, v * 3, 60, 3, seed + 1);
    const skin = smooth(0.55, 0.15, v); // the outer skin is darker and smoother
    const k = 0.85 + 0.3 * (n - 0.5) + 0.1 * (s - 0.5);
    const rr = mix(0.7, 0.5, skin) * k * (1 - 0.18 * toast), gg = mix(0.52, 0.32, skin) * k * (1 - 0.22 * toast), bb = mix(0.32, 0.16, skin) * k * (1 - 0.28 * toast);
    set(p, rr, gg, bb);
    p.h = 0.4 * (n - 0.5) + 0.2 * (s - 0.5) - 0.3 * (1 - skin) * smooth(0.6, 0.9, hash2(x, y, seed));
    p.rough = mix(0.88, 0.62, skin);
  });
}

function label(bk: AtlasBake, r: Reg, draw: (c: CanvasRenderingContext2D, w: number, h: number, x0: number) => void, opts: { paper?: boolean; seed: number; drips?: string }) {
  bk.fill(r, '#ffffff', opts.paper ? 0.55 : 0.3, 0);
  bk.col(r, (c, w, h) => {
    for (const x0 of [0, w / 2]) {
      c.save();
      c.beginPath();
      c.rect(x0, 0, w / 2, h);
      c.clip();
      draw(c, w / 2, h, x0);
      c.restore();
    }
  });
  // the tin's own ends show above and below the paper
  bk.mtl(r, (c, w, h) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h * 0.045);
    c.fillRect(0, h * 0.955, w, h * 0.045);
  });
  bk.col(r, (c, w, h) => {
    c.fillStyle = '#b8bab8';
    c.fillRect(0, 0, w, h * 0.045);
    c.fillRect(0, h * 0.955, w, h * 0.045);
    // a rib rolled into the can at a third and two thirds is felt through the paper: a soft line
    c.fillStyle = 'rgba(0,0,0,0.06)';
    c.fillRect(0, h * 0.33, w, 1.2);
    c.fillRect(0, h * 0.66, w, 1.2);
  });
  bk.rgh(r, (c, w, h) => {
    c.fillStyle = 'rgb(90,90,90)';
    c.fillRect(0, 0, w, h * 0.045);
    c.fillRect(0, h * 0.955, w, h * 0.045);
  });
  if (opts.drips) {
    // sweet milk has run down from the punched hole and dried: glossy, a shade darker, picks up dust
    const rnd = lcg(opts.seed);
    const runs: [number, number, number][] = [];
    for (let k = 0; k < 5; k++) runs.push([0.18 + rnd() * 0.1 + (k > 2 ? 0.5 : 0), 0.3 + rnd() * 0.6, 0.004 + rnd() * 0.006]);
    bk.texel(r, (x, y, p, u, v) => {
      let a = 0;
      for (const [cu, len, wd] of runs) {
        const wob = 0.004 * Math.sin(v * 40 + cu * 50);
        const d = Math.abs(u - cu - wob);
        const ww = wd * (1 + 0.6 * smooth(len - 0.08, len, v));
        if (v > 0.04 && v < len + 0.02 && d < ww) a = Math.max(a, smooth(ww, ww * 0.4, d) * smooth(len + 0.02, len - 0.01, v));
      }
      if (a > 0) {
        p.r = mix(p.r, 0.86, a * 0.8);
        p.g = mix(p.g, 0.78, a * 0.8);
        p.b = mix(p.b, 0.58, a * 0.8);
        p.rough = mix(p.rough, 0.12, a);
        p.h += 0.6 * a;
        p.metal *= 1 - a;
      }
    });
  }
  bk.texel(r, (x, y, p, u, v) => {
    // paper: a little fibre, scuffs where tins rub in the crate, a bloom of fingermarks round the middle
    const n = fbm(u, v, 24, 3, opts.seed, 0.5), sc = smooth(0.82, 0.95, fbm(u, v, 9, 3, opts.seed + 1));
    const k = 1 + 0.04 * (n - 0.5) - 0.12 * sc;
    p.r *= k;
    p.g *= k;
    p.b *= k * 0.98;
    p.rough = cl(p.rough + 0.08 * (n - 0.5) + 0.3 * sc);
    p.h += 0.15 * (n - 0.5);
  });
}

// condensed milk: 'Twin Swallow' brand, cream paper, red, a pair of swallows over a cup
function drawCondensed(c: CanvasRenderingContext2D, w: number, h: number, x0: number) {
  c.translate(x0, 0);
  c.fillStyle = '#f2e6c4';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#b5221b';
  c.fillRect(0, h * 0.045, w, h * 0.17);
  c.fillRect(0, h * 0.82, w, h * 0.135);
  c.fillStyle = '#e0b43a';
  c.fillRect(0, h * 0.215, w, h * 0.018);
  c.fillRect(0, h * 0.8, w, h * 0.018);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#fff6dc';
  c.font = SANS(h * 0.1);
  c.fillText('SWEETENED CONDENSED CREAMER', w / 2, h * 0.13);
  // the cup and the birds
  const cx = w * 0.34, cy = h * 0.52;
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#6a2a14';
  c.lineWidth = 1.3;
  c.beginPath();
  c.ellipse(cx, cy, w * 0.11, h * 0.2, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#7a4420';
  c.beginPath();
  c.moveTo(cx - w * 0.06, cy - h * 0.03);
  c.lineTo(cx + w * 0.06, cy - h * 0.03);
  c.lineTo(cx + w * 0.05, cy + h * 0.1);
  c.lineTo(cx - w * 0.05, cy + h * 0.1);
  c.closePath();
  c.fill();
  c.fillStyle = '#d9c09a';
  c.beginPath();
  c.ellipse(cx, cy - h * 0.03, w * 0.06, h * 0.025, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#1c2a4a';
  for (const [dx, dy, s, rot] of [[-0.05, -0.13, 1, -0.3], [0.06, -0.08, 0.8, 0.2]]) {
    const bx = cx + w * dx, by = cy + h * dy;
    c.save();
    c.translate(bx, by);
    c.rotate(rot);
    c.scale(s, s);
    c.beginPath();
    c.moveTo(-w * 0.05, 0);
    c.quadraticCurveTo(-w * 0.02, -h * 0.07, 0, -h * 0.005);
    c.quadraticCurveTo(w * 0.025, -h * 0.07, w * 0.05, -h * 0.01);
    c.quadraticCurveTo(w * 0.02, h * 0.01, w * 0.004, h * 0.03);
    c.lineTo(-w * 0.004, h * 0.03);
    c.quadraticCurveTo(-w * 0.02, h * 0.01, -w * 0.05, 0);
    c.fill();
    c.restore();
  }
  c.fillStyle = '#b5221b';
  c.font = SERIF(h * 0.17);
  c.textAlign = 'left';
  c.fillText('Twin', w * 0.52, h * 0.4);
  c.fillText('Swallow', w * 0.5, h * 0.57);
  c.font = CNB(h * 0.12);
  c.fillStyle = '#1c2a4a';
  c.fillText('双燕牌', w * 0.54, h * 0.72);
  c.textAlign = 'center';
  c.fillStyle = '#fff6dc';
  c.font = SANS(h * 0.07);
  c.fillText('NET WT 390 g · PRODUCT OF MALAYSIA', w / 2, h * 0.86);
  c.font = CN(h * 0.055);
  c.fillText('甜炼奶 · 开罐后请冷藏', w / 2, h * 0.92);
  // the side panel: ingredients and a barcode
  c.fillStyle = 'rgba(60,30,20,0.85)';
  c.font = SANS(h * 0.04);
  c.textAlign = 'left';
  const lines = ['INGREDIENTS: SUGAR, SKIMMED', 'MILK POWDER, PALM OLEIN,', 'LACTOSE, EMULSIFIER (322)', 'BEST BEFORE: SEE LID'];
  lines.forEach((t, i) => c.fillText(t, w * 0.02, h * (0.3 + i * 0.05)));
  c.fillStyle = '#111';
  for (let k = 0; k < 30; k++) if (hash2(k, 3, 1) > 0.35) c.fillRect(w * 0.03 + k * 1.6, h * 0.55, hash2(k, 4, 1) > 0.6 ? 1.3 : 0.7, h * 0.12);
}
// evaporated: 'Golden Bell', blue, a bell, cream lettering
function drawEvap(c: CanvasRenderingContext2D, w: number, h: number, x0: number) {
  c.translate(x0, 0);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#163a72');
  g.addColorStop(1, '#22528f');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#f2e3b0';
  c.fillRect(0, h * 0.045, w, h * 0.06);
  c.fillRect(0, h * 0.9, w, h * 0.055);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  // bell
  const bx = w * 0.3, by = h * 0.5;
  const bg = c.createLinearGradient(bx - w * 0.08, 0, bx + w * 0.08, 0);
  bg.addColorStop(0, '#9c7420');
  bg.addColorStop(0.45, '#f4d77a');
  bg.addColorStop(1, '#8a6418');
  c.fillStyle = bg;
  c.beginPath();
  c.moveTo(bx - w * 0.09, by + h * 0.18);
  c.quadraticCurveTo(bx - w * 0.07, by - h * 0.02, bx - w * 0.05, by - h * 0.14);
  c.quadraticCurveTo(bx, by - h * 0.26, bx + w * 0.05, by - h * 0.14);
  c.quadraticCurveTo(bx + w * 0.07, by - h * 0.02, bx + w * 0.09, by + h * 0.18);
  c.closePath();
  c.fill();
  c.beginPath();
  c.arc(bx, by + h * 0.22, h * 0.04, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#f2e3b0';
  c.font = SERIF(h * 0.16);
  c.textAlign = 'left';
  c.fillText('Golden', w * 0.46, h * 0.35);
  c.fillText('Bell', w * 0.5, h * 0.52);
  c.font = CNB(h * 0.1);
  c.fillText('金钟牌 淡奶', w * 0.47, h * 0.68);
  c.textAlign = 'center';
  c.fillStyle = '#163a72';
  c.font = SANS(h * 0.045);
  c.fillText('EVAPORATED CREAMER · 淡奶', w / 2, h * 0.076);
  c.fillText('NET WT 390 g', w / 2, h * 0.928);
  c.fillStyle = 'rgba(242,227,176,0.8)';
  c.font = SANS(h * 0.045);
  c.fillText('FOR KOPI & TEH · 咖啡 茶 专用', w / 2, h * 0.82);
}
// a cheaper creamer in a white tin, 'Red Lantern'
function drawCreamer(c: CanvasRenderingContext2D, w: number, h: number, x0: number) {
  c.translate(x0, 0);
  c.fillStyle = '#f7f4ec';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#d23a1e';
  c.beginPath();
  c.moveTo(0, h * 0.62);
  c.bezierCurveTo(w * 0.3, h * 0.52, w * 0.6, h * 0.75, w, h * 0.6);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.closePath();
  c.fill();
  c.fillStyle = '#e8a820';
  c.fillRect(0, h * 0.045, w, h * 0.08);
  // lantern
  const lx = w * 0.24, ly = h * 0.38;
  c.fillStyle = '#d23a1e';
  c.beginPath();
  c.ellipse(lx, ly, w * 0.06, h * 0.15, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#e8a820';
  c.fillRect(lx - w * 0.03, ly - h * 0.18, w * 0.06, h * 0.035);
  c.fillRect(lx - w * 0.03, ly + h * 0.145, w * 0.06, h * 0.035);
  c.strokeStyle = 'rgba(120,20,10,0.6)';
  for (const k of [-0.03, 0, 0.03]) {
    c.beginPath();
    c.ellipse(lx, ly, Math.abs(w * (0.06 - Math.abs(k))) + 0.1, h * 0.15, 0, 0, Math.PI * 2);
    c.stroke();
  }
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillStyle = '#d23a1e';
  c.font = SANS(h * 0.14);
  c.fillText('RED LANTERN', w * 0.36, h * 0.3);
  c.font = CNB(h * 0.11);
  c.fillText('红灯牌 炼奶', w * 0.37, h * 0.45);
  c.fillStyle = '#f7f4ec';
  c.textAlign = 'center';
  c.font = SANS(h * 0.065);
  c.fillText('FILLED MILK · 500 g', w / 2, h * 0.86);
  c.fillStyle = '#7a1a0c';
  c.font = SANS(h * 0.05);
  c.fillText('HALAL · NO. 1 FOR KOPI', w / 2, h * 0.086);
}

export function paintLarder(bk: AtlasBake) {
  const F = FOOD;
  sliceFace(bk, F.toastRaw, 3, 0, 0, 0);
  sliceFace(bk, F.toastLight, 5, 0.42, 0.25, 0);
  sliceFace(bk, F.toastDone, 7, 0.85, 0.9, 0);
  sliceFace(bk, F.toastKaya, 9, 0.85, 0.8, 1);
  crustBand(bk, F.crust, 13, 0);
  crustBand(bk, F.crustToast, 15, 1);

  // butter: cold, pale, a waxy skin with the faint print of the wrapper's folds; cut faces smoother, the knife's drag in them
  bk.fill(F.butter, '#efe0a4', 0.5, 0);
  bk.texel(F.butter, (x, y, p, u, v) => {
    const n = fbm(u, v, 6, 4, 41), f = fbm(u, v, 30, 2, 42), crease = smooth(0.96, 0.995, vnoise2(u * 2, v * 9, 2, 9, 43));
    const k = 0.97 + 0.05 * (n - 0.5) + 0.02 * (f - 0.5) - 0.04 * crease;
    set(p, 0.95 * k, 0.9 * k, 0.72 * k);
    p.h = 0.25 * (n - 0.5) + 0.12 * (f - 0.5) - 0.5 * crease;
    p.rough = 0.46 + 0.1 * (n - 0.5) + 0.08 * (f - 0.5);
  });
  bk.fill(F.butterCut, '#f2e2a2', 0.4, 0);
  bk.texel(F.butterCut, (x, y, p, u, v) => {
    const drag = vnoise2(u * 2, v * 70, 2, 70, 44), chat = smooth(0.7, 0.9, vnoise2(u * 3, v * 14, 3, 14, 45)), n = fbm(u, v, 5, 3, 46);
    const k = 0.98 + 0.03 * (drag - 0.5) + 0.03 * (n - 0.5);
    set(p, 0.96 * k, 0.9 * k, 0.7 * k);
    p.h = 0.3 * (drag - 0.5) - 0.4 * chat;
    p.rough = 0.32 + 0.12 * (drag - 0.5) + 0.12 * chat;
  });
  // foil wrapper: gold foil printed with a blue band, creased all over
  bk.fill(F.foil, '#c9a85a', 0.25, 1);
  bk.col(F.foil, (c, w, h) => {
    c.fillStyle = '#1d3f7a';
    c.fillRect(0, h * 0.36, w, h * 0.3);
    c.fillStyle = '#f2e7c2';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = SERIF(h * 0.14);
    c.fillText('Hillcrest', w * 0.5, h * 0.47);
    c.font = SANS(h * 0.07);
    c.fillText('PURE CREAMERY BUTTER · SALTED · 454 g', w * 0.5, h * 0.59);
    c.fillStyle = '#7a1f1f';
    c.font = CNB(h * 0.06);
    c.fillText('牛油 · 含盐', w * 0.5, h * 0.25);
  });
  bk.mtl(F.foil, (c, w, h) => {
    c.fillStyle = '#3a3a3a';
    c.fillRect(0, h * 0.36, w, h * 0.3);
  });
  bk.texel(F.foil, (x, y, p, u, v) => {
    // crumpled foil: sharp facets of creases
    const [d1, d2] = worley(u, v, 9, 47, 1);
    const ridge = smooth(0.0, 0.08, d2 - d1);
    p.h += 1.2 * ridge + 0.3 * d1;
    p.rough = cl(p.rough + 0.25 * (1 - ridge) * 0.5 + 0.05 * (fbm(u, v, 20, 2, 48) - 0.5));
    // grease from the butter has soaked the paper side in places
    const gr = smooth(0.55, 0.75, fbm(u, v, 4, 3, 49));
    p.r *= 1 - 0.1 * gr;
    p.g *= 1 - 0.1 * gr;
  });
  // kaya: Hainanese, caramel-dark; glossy, a skin where it has stood, swirls from the knife
  bk.fill(F.kaya, '#6a3c16', 0.22, 0);
  bk.texel(F.kaya, (x, y, p, u, v) => {
    const sw = vnoise2(u * 3 + 2 * fbm(u, v, 3, 2, 51), v * 18, 3, 18, 52), n = fbm(u, v, 6, 3, 53);
    const k = 0.85 + 0.35 * (n - 0.5) + 0.2 * (sw - 0.5);
    set(p, 0.55 * k, 0.33 * k, 0.12 * k);
    p.h = 0.6 * (sw - 0.5) + 0.3 * (n - 0.5);
    p.rough = 0.18 + 0.2 * smooth(0.6, 0.8, n);
  });
  bk.fill(F.kayaLabel, '#f4ead0', 0.5, 0);
  bk.col(F.kayaLabel, (c, w, h) => {
    c.fillStyle = '#7a1f2b';
    c.fillRect(0, 0, w, h * 0.14);
    c.fillRect(0, h * 0.86, w, h * 0.14);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#7a1f2b';
    c.font = SERIF(h * 0.24);
    c.fillText('KAYA', w / 2, h * 0.36);
    c.font = CNB(h * 0.16);
    c.fillText('咖椰', w / 2, h * 0.56);
    c.fillStyle = '#5a3a2a';
    c.font = SANS(h * 0.08);
    c.fillText('YA KUAN · 280 g', w / 2, h * 0.73);
  });

  label(bk, F.tinCondensed, drawCondensed, { seed: 61, drips: 'milk' });
  label(bk, F.tinEvap, drawEvap, { seed: 63 });
  label(bk, F.tinCreamer, drawCreamer, { seed: 65, drips: 'milk' });
  // a lid seen from above: rings pressed in it, two punched holes, milk dried round them
  bk.fill(F.tinLid, '#c3c5c3', 0.3, 1);
  bk.texel(F.tinLid, (x, y, p, u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const rings = Math.sin(d * 34) * smooth(0.85, 0.6, d) * smooth(0.15, 0.3, d);
    const rim = smooth(0.88, 0.95, d) * smooth(1.0, 0.97, d);
    p.h = 0.35 * rings + 0.8 * rim;
    let k = 0.78 + 0.08 * (fbm(u, v, 12, 3, 66) - 0.5);
    for (const [hx, hy] of [[0.5, 0.2], [0.5, 0.8]]) {
      const dh = Math.hypot(u - hx, (v - hy) * 1.4);
      if (dh < 0.05) {
        k = 0.06;
        p.metal = 0;
        p.rough = 0.9;
      } else if (dh < 0.16) {
        const a = smooth(0.16, 0.06, dh);
        p.r = mix(k, 0.86, a);
        p.g = mix(k, 0.79, a);
        p.b = mix(k, 0.6, a);
        p.metal = 1 - a;
        p.rough = mix(0.3, 0.15, a);
        p.h += 0.4 * a;
        return;
      }
    }
    set(p, k, k * 1.005, k);
  });
  // liquids and sugar
  bk.fill(F.milk, '#ecdcb4', 0.08, 0);
  bk.texel(F.milk, (x, y, p, u, v) => {
    const n = fbm(u, v, 4, 3, 71);
    set(p, 0.9 + 0.04 * (n - 0.5), 0.83 + 0.04 * (n - 0.5), 0.63);
    p.h = 0.2 * (n - 0.5);
  });
  bk.fill(F.coffee, '#2a160b', 0.05, 0);
  bk.fill(F.sugar, '#f4f1ea', 0.7, 0);
  bk.texel(F.sugar, (x, y, p) => {
    const s = hash2(x, y, 73);
    const k = 0.9 + 0.15 * s;
    set(p, k * 0.96, k * 0.95, k * 0.92);
    p.h = 0.8 * (s - 0.5);
    p.rough = 0.35 + 0.4 * hash2(x, y, 74);
  });
  bk.fill(F.steelDark, '#5d5f5f', 0.45, 1);

  // the sock: cotton flannel, cream where it is tied to the ring, coffee-black at the toe, mottled between
  bk.fill(F.sock, '#3a2414', 0.7, 0);
  bk.texel(F.sock, (x, y, p, u, v) => {
    // v = 0 at the ring, 1 at the toe
    const n = fbm(u, v, 6, 4, 81), f = fbm(u, v, 40, 2, 82), weave = Math.sin(x * 2.1) * Math.sin(y * 2.1);
    const stain = cl(smooth(0.0, 0.55, v + 0.25 * (n - 0.5)) + 0.15 * (f - 0.5));
    const tide = Math.exp(-(((v - 0.18 - 0.08 * (n - 0.5)) / 0.025) ** 2)) * 0.5;
    const r0 = mix(0.5, 0.16, stain), g0 = mix(0.38, 0.09, stain), b0 = mix(0.24, 0.04, stain);
    const k = (1 - tide * 0.4) * (0.95 + 0.06 * weave);
    set(p, r0 * k, g0 * k, b0 * k);
    p.h = 0.4 * weave + 0.4 * (f - 0.5) + 0.6 * (n - 0.5);
    // wet: the lower part still drips
    p.rough = mix(0.88, 0.45, smooth(0.4, 0.9, v));
  });
  // a wet terry cloth: once white, grey and tea-stained, darker where it is soaked
  bk.fill(F.terry, '#cfcbc0', 0.9, 0);
  bk.texel(F.terry, (x, y, p, u, v) => {
    const loop = hash2(x, y, 91), n = fbm(u, v, 5, 4, 92), wet = smooth(0.45, 0.7, fbm(u, v, 3, 3, 93)), st = smooth(0.6, 0.8, fbm(u, v, 7, 3, 94));
    const k = (0.82 + 0.14 * loop) * (1 - 0.32 * wet) * (0.96 + 0.08 * (n - 0.5));
    set(p, k * (0.9 - 0.05 * st), k * (0.87 - 0.12 * st), k * (0.8 - 0.22 * st));
    p.h = 1.2 * (loop - 0.5);
    p.rough = mix(0.95, 0.55, wet);
  });
  // the grey rag: an old cotton vest cut down, a blue stripe, dirty
  bk.fill(F.rag, '#9da1a4', 0.92, 0);
  bk.texel(F.rag, (x, y, p, u, v) => {
    const knit = Math.sin(x * 2.6) * 0.5 + Math.sin(y * 1.3 + Math.sin(x * 2.6) * 0.8) * 0.5, n = fbm(u, v, 5, 4, 95);
    const stripe = smooth(0.02, 0.0, Math.abs(((u * 3) % 1) - 0.2) - 0.03);
    const k = (0.9 + 0.08 * knit) * (0.88 + 0.22 * (n - 0.5));
    set(p, mix(0.58, 0.2, stripe) * k, mix(0.6, 0.3, stripe) * k, mix(0.62, 0.55, stripe) * k);
    p.h = 0.8 * knit;
    p.rough = 0.9 - 0.25 * smooth(0.5, 0.75, n);
  });
  bk.fill(F.loafBag, '#efe4cc', 0.22, 0);
  bk.col(F.loafBag, (c, w, h) => {
    // a printed film bag: a clear window down the middle shows the loaf
    c.fillStyle = '#e4cfa4';
    c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(150,96,46,0.9)');
    g.addColorStop(0.25, 'rgba(150,96,46,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1f5fa8';
    c.fillRect(0, h * 0.62, w, h * 0.3);
    c.fillStyle = '#f2d23c';
    c.fillRect(0, h * 0.6, w, h * 0.03);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = SANS(h * 0.14);
    c.fillText('SUNRISE 朝阳', w * 0.35, h * 0.74);
    c.font = SANS(h * 0.075);
    c.fillText('KOPITIAM SANDWICH LOAF · 600 g', w * 0.35, h * 0.85);
    c.fillStyle = '#f2d23c';
    c.beginPath();
    c.arc(w * 0.82, h * 0.77, h * 0.12, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#1f5fa8';
    c.font = SANS(h * 0.06);
    c.fillText('NO', w * 0.82, h * 0.73);
    c.fillText('PRESERV.', w * 0.82, h * 0.8);
  });
  bk.texel(F.loafBag, (x, y, p, u, v) => {
    // film creases catch the light
    const cr = smooth(0.92, 0.99, vnoise2(u * 30, v * 4, 30, 4, 97));
    p.rough = cl(0.18 + 0.4 * cr + 0.1 * (fbm(u, v, 9, 2, 98) - 0.5));
    p.h += 0.8 * cr;
  });

  // fire: charcoal (hardwood, split along the grain, glassy black), ash-grey on top, embers, ash
  bk.fill(F.charcoal, '#1a1816', 0.6, 0);
  bk.texel(F.charcoal, (x, y, p, u, v) => {
    const grain = vnoise2(u * 4, v * 40, 4, 40, 101), cr = smooth(0.93, 0.99, vnoise2(u * 30, v * 3, 30, 3, 102)), n = fbm(u, v, 8, 3, 103);
    const k = 0.09 + 0.05 * grain + 0.04 * (n - 0.5) - 0.06 * cr;
    set(p, k * 1.05, k, k * 0.95);
    p.h = 0.5 * (grain - 0.5) - 1.0 * cr;
    p.rough = 0.42 + 0.3 * (n - 0.5) + 0.3 * cr; // fresh charcoal has a sheen along the grain
  });
  bk.fill(F.charAsh, '#77726c', 0.95, 0);
  bk.texel(F.charAsh, (x, y, p, u, v) => {
    const grain = vnoise2(u * 4, v * 40, 4, 40, 104), a = smooth(0.35, 0.65, fbm(u, v, 7, 4, 105)), cr = smooth(0.92, 0.99, vnoise2(u * 30, v * 3, 30, 3, 106));
    const ash = 0.62 + 0.15 * hash2(x, y, 107);
    const k = mix(0.1 + 0.05 * grain, ash, a * (1 - cr));
    set(p, k * 1.02, k, k * 0.96);
    p.h = 0.4 * (grain - 0.5) - 0.9 * cr + 0.3 * a;
    p.rough = mix(0.5, 0.97, a);
  });
  bk.fill(F.ember, '#200a04', 0.9, 0);
  bk.texel(F.ember, (x, y, p, u, v) => {
    // glowing cracks under a skin of ash: the 'foodLit' material shows this colour as light
    const [d1, d2] = worley(u, v, 7, 108, 1.5);
    const crack = Math.exp(-(((d2 - d1) / 0.06) ** 2));
    const heat = smooth(0.3, 0.7, fbm(u, v, 3, 3, 109));
    const g = crack * heat;
    const ash = smooth(0.5, 0.8, fbm(u, v, 9, 3, 110)) * (1 - crack);
    set(p, mix(0.05 + 0.9 * g, 0.4, ash), mix(0.02 + 0.32 * g * g, 0.39, ash), mix(0.01 + 0.04 * g * g * g, 0.37, ash));
    p.h = -0.6 * crack + 0.3 * ash;
    p.rough = 0.9;
  });
  bk.fill(F.ash, '#8e8984', 0.98, 0);
  bk.texel(F.ash, (x, y, p, u, v) => {
    const n = fbm(u, v, 9, 4, 111), s = hash2(x, y, 112), lump = smooth(0.85, 0.95, fbm(u, v, 16, 2, 113));
    const k = 0.48 + 0.2 * (n - 0.5) + 0.1 * (s - 0.5) - 0.35 * lump * (s > 0.5 ? 1 : 0);
    set(p, k * 1.02, k, k * 0.97);
    p.h = 0.6 * (n - 0.5) + 0.5 * lump;
  });
  bk.fill(F.sootMetal, '#2b2522', 0.75, 0.2);
  bk.texel(F.sootMetal, (x, y, p, u, v) => {
    const n = fbm(u, v, 5, 4, 121), rust = 0.7 * smooth(0.66, 0.82, fbm(u, v, 7, 4, 122)), ash = smooth(0.62, 0.82, fbm(u, v, 10, 3, 123)), pit = hash2(x, y, 124);
    let r = 0.13 + 0.06 * (n - 0.5), g = 0.115 + 0.05 * (n - 0.5), b = 0.105 + 0.04 * (n - 0.5);
    r = mix(r, 0.26, rust);
    g = mix(g, 0.13, rust);
    b = mix(b, 0.07, rust);
    r = mix(r, 0.5, ash * 0.6);
    g = mix(g, 0.48, ash * 0.6);
    b = mix(b, 0.45, ash * 0.6);
    set(p, r, g, b);
    p.h = 0.3 * (n - 0.5) + 0.4 * rust * (pit - 0.5);
    p.rough = 0.65 + 0.3 * rust + 0.2 * ash;
    p.metal = 0.25 * (1 - rust) * (1 - ash);
  });
  bk.fill(F.castIron, '#1c1b1a', 0.7, 0.3);
  bk.texel(F.castIron, (x, y, p, u, v) => {
    const n = fbm(u, v, 14, 3, 131), rust = smooth(0.66, 0.8, fbm(u, v, 6, 4, 132)), sand = hash2(x, y, 133);
    set(p, mix(0.1, 0.3, rust) + 0.02 * (n - 0.5), mix(0.095, 0.14, rust), mix(0.09, 0.07, rust));
    p.h = 0.5 * (sand - 0.5) + 0.3 * (n - 0.5);
    p.rough = 0.62 + 0.2 * rust + 0.1 * (sand - 0.5);
    p.metal = 0.3 * (1 - rust);
  });
  // old aluminium, v = 0 at the top: dull, scoured in circles, sooted up from the bottom
  bk.fill(F.aluOld, '#a9aba9', 0.42, 1);
  bk.texel(F.aluOld, (x, y, p, u, v) => {
    const n = fbm(u, v, 6, 4, 141), sc = vnoise2(u * 40, v * 3, 40, 3, 142), soot = smooth(0.72, 0.98, v + 0.1 * (n - 0.5)), heat = smooth(0.55, 0.75, v) * (1 - soot);
    const k = 0.66 + 0.06 * (n - 0.5) + 0.04 * (sc - 0.5);
    set(p, mix(k * (1 + 0.04 * heat), 0.06, soot), mix(k * (1 - 0.02 * heat), 0.055, soot), mix(k * (1 - 0.08 * heat), 0.05, soot));
    p.rough = mix(0.38 + 0.12 * (n - 0.5) + 0.06 * (sc - 0.5), 0.92, soot);
    p.metal = 1 - soot;
    p.h = 0.2 * (sc - 0.5) + 0.4 * soot * (hash2(x, y, 143) - 0.5);
  });
  bk.fill(F.enamel, '#f1efe8', 0.18, 0);
  bk.texel(F.enamel, (x, y, p, u, v) => {
    const chip = smooth(0.86, 0.9, fbm(u, v, 8, 3, 151)), n = fbm(u, v, 5, 3, 152);
    if (chip > 0) {
      set(p, mix(p.r, 0.12, chip), mix(p.g, 0.1, chip), mix(p.b, 0.12, chip));
      p.rough = mix(0.18, 0.7, chip);
      p.h = -0.8 * chip;
    } else {
      const k = 0.97 + 0.03 * (n - 0.5);
      p.r *= k;
      p.g *= k;
      p.b *= k * 0.98;
    }
  });
  // eggs and the tray
  bk.fill(F.egg, '#c8956a', 0.55, 0);
  bk.texel(F.egg, (x, y, p, u, v) => {
    const sp = hash2(x, y, 161), n = fbm(u, v, 6, 3, 162);
    const k = 0.94 + 0.12 * (n - 0.5) - (sp > 0.94 ? 0.12 : 0);
    p.r *= k;
    p.g *= k;
    p.b *= k * 0.97;
    p.h = 0.2 * (sp - 0.5);
    p.rough = 0.5 + 0.1 * (n - 0.5);
  });
  bk.fill(F.pulp, '#a9a498', 0.97, 0);
  bk.texel(F.pulp, (x, y, p, u, v) => {
    const s = hash2(x, y, 163), n = fbm(u, v, 30, 2, 164);
    const k = 0.9 + 0.2 * (n - 0.5) + 0.08 * (s - 0.5);
    p.r *= k;
    p.g *= k;
    p.b *= k;
    p.h = 0.7 * (n - 0.5);
  });
  // a sack of charcoal: woven polypropylene, printed in red
  bk.fill(F.sack, '#e8e2d2', 0.85, 0);
  bk.col(F.sack, (c, w, h) => {
    c.fillStyle = '#b02a20';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = CNB(h * 0.2);
    c.fillText('木炭', w * 0.5, h * 0.36);
    c.font = SANS(h * 0.12);
    c.fillText('MANGROVE CHARCOAL', w * 0.5, h * 0.58);
    c.font = SANS(h * 0.08);
    c.fillStyle = '#2a2a2a';
    c.fillText('HENG LEE TRADING · 10 KG', w * 0.5, h * 0.74);
    // black dust where it has been handled
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(30,28,26,0.5)');
    g.addColorStop(0.3, 'rgba(30,28,26,0.05)');
    g.addColorStop(1, 'rgba(30,28,26,0.35)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  bk.texel(F.sack, (x, y, p) => {
    const wv = ((x >> 1) + (y >> 1)) % 2 ? 1 : -1;
    p.h = 0.5 * wv;
    const k = 1 + 0.04 * wv;
    p.r *= k;
    p.g *= k;
    p.b *= k;
  });
  // a palm-leaf fan for the coals: woven strips, a bound rim
  bk.fill(F.fan, '#c9a868', 0.8, 0);
  bk.texel(F.fan, (x, y, p, u, v) => {
    const a = Math.atan2(v - 1, u - 0.5), d = Math.hypot(u - 0.5, v - 1);
    const rib = Math.abs(Math.sin(a * 24)), weave = Math.sin(d * 120) * 0.5;
    const n = fbm(u, v, 8, 3, 171), scorch = smooth(0.6, 0.85, fbm(u, v, 4, 3, 172)) * smooth(0.6, 0.9, d);
    const k = (0.86 + 0.12 * rib + 0.05 * weave) * (0.95 + 0.1 * (n - 0.5)) * (1 - 0.6 * scorch);
    p.r *= k;
    p.g *= k * (1 - 0.1 * scorch);
    p.b *= k * (1 - 0.2 * scorch);
    p.h = 0.5 * rib + 0.3 * weave;
  });
  // the chopping board: white polyethylene gone grey, scored by the knife, stained by kaya and coffee
  bk.fill(F.board, '#e6e2d8', 0.6, 0);
  bk.texel(F.board, (x, y, p, u, v) => {
    const cuts = smooth(0.975, 0.996, vnoise2(u * 260, v * 2.5, 260, 2.5, 183)) + smooth(0.975, 0.996, vnoise2(v * 200 + 0.3, u * 2, 200, 2, 184)) + 0.6 * smooth(0.98, 0.997, vnoise2((u + v) * 180, (u - v) * 2, 180, 2, 187));
    const stain = smooth(0.5, 0.85, fbm(u, v, 4, 4, 185)), grey = fbm(u, v, 3, 3, 188), n = fbm(u, v, 12, 3, 186);
    const k = (0.86 + 0.06 * (n - 0.5) - 0.08 * grey) * (1 - 0.18 * cl(cuts));
    set(p, k * mix(1, 0.78, stain), k * mix(0.99, 0.66, stain), k * mix(0.95, 0.5, stain));
    p.h = 0.1 * (n - 0.5) - 0.9 * cl(cuts);
    p.rough = 0.62 + 0.1 * cl(cuts) - 0.1 * stain;
  });
  // plain plastics and rubber
  for (const [r, col, rough] of [[F.plasticRed, '#c32c22', 0.4], [F.plasticBlue, '#2d63b4', 0.42], [F.plasticClear, '#e8ece8', 0.15], [F.rubberBlack, '#1b1a1a', 0.8]] as [Reg, string, number][]) {
    bk.fill(r, col, rough, 0);
    bk.texel(r, (x, y, p, u, v) => {
      const n = fbm(u, v, 6, 3, 191), s = hash2(x, y, 192);
      const k = 0.96 + 0.06 * (n - 0.5) + 0.03 * (s - 0.5);
      p.r *= k;
      p.g *= k;
      p.b *= k;
      p.rough = cl(p.rough + 0.15 * (n - 0.5) + 0.2 * smooth(0.8, 0.95, fbm(u, v, 10, 2, 193)));
      p.h = 0.1 * (s - 0.5);
    });
  }
  // dark timber (knife and tong handles): oiled, worn pale where held
  bk.fill(F.wood, '#4a2e1c', 0.55, 0);
  bk.texel(F.wood, (x, y, p, u, v) => {
    const grain = vnoise2(u * 3, v * 80, 3, 80, 201), n = fbm(u, v, 5, 3, 202), wear = smooth(0.5, 0.8, fbm(u, v, 3, 2, 203));
    const k = (0.85 + 0.25 * (grain - 0.5)) * (1 + 0.35 * wear) * (0.95 + 0.1 * (n - 0.5));
    set(p, 0.3 * k, 0.19 * k, 0.12 * k);
    p.h = 0.3 * (grain - 0.5);
    p.rough = 0.5 - 0.15 * wear;
  });
  // the crumb of an untoasted loaf, end-on (the cut end of a loaf on the board)
  sliceFace(bk, F.bread, 17, 0, 0, 0);
  // a square tin of kopi powder from the roaster: a paper label pasted on, greasy, torn at a corner
  bk.fill(F.powderLabel, '#e9d9a8', 0.7, 0);
  bk.col(F.powderLabel, (c, w, h) => {
    c.fillStyle = '#7a1a12';
    c.fillRect(0, 0, w, h * 0.2);
    c.fillRect(0, h * 0.86, w, h * 0.14);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#f2dfa0';
    c.font = CNB(h * 0.13);
    c.fillText('合发咖啡粉厂', w / 2, h * 0.1);
    c.fillStyle = '#3a1a0c';
    c.font = SERIF(h * 0.17);
    c.fillText('HAP FATT', w / 2, h * 0.34);
    c.font = SANS(h * 0.1);
    c.fillText('KOPI POWDER · ROASTED WITH BUTTER & SUGAR', w / 2, h * 0.5);
    c.font = CNB(h * 0.16);
    c.fillStyle = '#7a1a12';
    c.fillText('特级咖啡粉', w / 2, h * 0.68);
    c.fillStyle = '#f2dfa0';
    c.font = SANS(h * 0.07);
    c.fillText('NETT 5 KG · SINGAPORE', w / 2, h * 0.93);
  });
  bk.texel(F.powderLabel, (x, y, p, u, v) => {
    const g = smooth(0.5, 0.8, fbm(u, v, 4, 4, 221)), torn = u > 0.88 && v > 0.75 + 0.1 * vnoise(u * 30, 0, 0, 3) ? 1 : 0;
    p.r *= 1 - 0.25 * g;
    p.g *= 1 - 0.3 * g;
    p.b *= 1 - 0.4 * g;
    p.rough = mix(p.rough, 0.4, g);
    if (torn) set(p, 0.55, 0.56, 0.56), (p.metal = 1), (p.rough = 0.4);
  });
  // a tin of malted chocolate drink powder, an invented brand (deliberately not green: no one's trade dress)
  bk.fill(F.maltLabel, '#6a2a1a', 0.35, 0);
  bk.col(F.maltLabel, (c, w, h, ) => {
    for (const x0 of [0, w / 2]) {
      c.fillStyle = '#f4e9cf';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = SERIF(h * 0.2);
      c.fillText('SUNBEAM', x0 + w / 4, h * 0.35);
      c.font = SANS(h * 0.08);
      c.fillText('CHOCOLATE MALT DRINK', x0 + w / 4, h * 0.52);
      c.fillStyle = '#e8c23a';
      c.beginPath();
      c.ellipse(x0 + w / 4, h * 0.72, w * 0.08, h * 0.1, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#5a2a12';
      c.font = SANS(h * 0.07);
      c.fillText('1.5 kg', x0 + w / 4, h * 0.72);
    }
  });
  // crumbs scattered: brown and pale grains
  bk.fill(F.crumbBits, '#a57a46', 0.85, 0);
  bk.texel(F.crumbBits, (x, y, p, u, v) => {
    const n = fbm(u, v, 10, 3, 211), s = hash2(x >> 2, y >> 2, 212);
    const k = 0.7 + 0.5 * s;
    set(p, mix(0.66, 0.9, n) * k, mix(0.5, 0.84, n) * k, mix(0.32, 0.7, n) * k);
    p.h = 0.5 * (s - 0.5);
  });
}
