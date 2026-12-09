// Pinna atlas for bipinnate hero trees: 8 cells (4 x 2), each one pinna drawn on canvas: a rachis
// up the cell with opposite pairs of small oblong leaflets (rounded, notched tips) angled toward
// the pinna tip, smaller at both ends. Cells 0-4 healthy, 5 with missing leaflets, 6 yellowing,
// 7 dusty. Same outputs as heroLeaf.ts: albedo (opaque, the background painted the mean leaf
// colour so mip-maps keep it), normal, aux (R thickness, G alpha, B gloss).
import { lin } from './core';

export interface PinnaSpec {
  seed: number;
  pairs: [number, number];
  /** leaflet length as a fraction of the cell width's half, and width / length */
  leaflet: number;
  aspect: number;
  /** angle of the leaflets from the rachis toward the tip (radians) */
  angle: number;
  colour: [string, string, string];
  vein: string;
  rachis: string;
  notch: number;
}

function rnd(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const toS = (l: number) => (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055);

export function pinnaAtlas(S: number, sp: PinnaSpec) {
  const CW = S / 4, CH = S / 2;
  const col = document.createElement('canvas');
  col.width = col.height = S;
  const g = col.getContext('2d')!;
  const mask = document.createElement('canvas');
  mask.width = mask.height = S;
  const m = mask.getContext('2d')!;
  const C = sp.colour.map(lin);
  const mean = C[0].map((v) => toS(v));
  g.fillStyle = hex(mean);
  g.fillRect(0, 0, S, S);
  m.fillStyle = '#000';
  m.fillRect(0, 0, S, S);
  for (let cell = 0; cell < 8; cell++) {
    const r = rnd(sp.seed + cell * 977);
    const ox = (cell % 4) * CW + CW / 2, y0 = Math.floor(cell / 4) * CH + CH * 0.97, y1 = Math.floor(cell / 4) * CH + CH * 0.04;
    const n = sp.pairs[0] + Math.floor(r() * (sp.pairs[1] - sp.pairs[0] + 1));
    const bend = (r() - 0.5) * CW * 0.08;
    const rx = (t: number) => ox + bend * Math.sin(Math.PI * t);
    // rachis
    for (const [ctx, style] of [[g, hex(lin(sp.rachis).map(toS))], [m, '#999']] as [CanvasRenderingContext2D, string][]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = CW * 0.022;
      ctx.beginPath();
      ctx.moveTo(rx(0), y0);
      ctx.quadraticCurveTo(rx(0.5) + bend, (y0 + y1) / 2, rx(1), y1);
      ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      const t = (i + 0.6) / (n + 0.2);
      const y = y0 + (y1 - y0) * t;
      const size = 0.65 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.08));
      for (const side of [-1, 1]) {
        if (cell === 5 && r() < 0.18) continue; // shed leaflets
        const L = (CW / 2) * sp.leaflet * size * (0.92 + r() * 0.16);
        const W = L * sp.aspect;
        const a = -Math.PI / 2 + side * (Math.PI / 2 - sp.angle) * 1 + side * (r() - 0.5) * 0.12; // from +x, pointing out and up
        const dir = side > 0 ? a : Math.PI - a;
        const c = C[Math.floor(r() * 3)].map((v, k) => v * (0.9 + r() * 0.2) * (cell === 6 && r() < 0.5 ? [1.9, 1.5, 0.7][k] : 1) * (cell === 7 ? [1.15, 1.1, 1.25][k] : 1));
        for (const [ctx, fill] of [[g, hex(c.map(toS))], [m, '#fff']] as [CanvasRenderingContext2D, string][]) {
          ctx.save();
          ctx.translate(rx(t), y);
          ctx.rotate(side > 0 ? -(Math.PI / 2 - sp.angle) : -(Math.PI / 2 + sp.angle));
          // oblong: straight-ish sides, rounded ends, a small notch at the tip
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(L * 0.04, 0);
          ctx.bezierCurveTo(L * 0.1, -W * 0.62, L * 0.9, -W * 0.55, L, -W * 0.12);
          ctx.lineTo(L * (1 - sp.notch), 0);
          ctx.lineTo(L, W * 0.12);
          ctx.bezierCurveTo(L * 0.9, W * 0.55, L * 0.1, W * 0.62, L * 0.04, 0);
          ctx.fill();
          if (ctx === g) {
            // midrib, a little off-centre (leaflets of Peltophorum are asymmetric)
            ctx.strokeStyle = hex(lin(sp.vein).map(toS));
            ctx.lineWidth = Math.max(0.6, W * 0.06);
            ctx.beginPath();
            ctx.moveTo(L * 0.05, W * 0.05);
            ctx.lineTo(L * 0.92, -W * 0.03);
            ctx.stroke();
          }
          ctx.restore();
        }
        void dir;
      }
    }
  }
  const N = S * S;
  const cd = g.getImageData(0, 0, S, S).data;
  const md = m.getImageData(0, 0, S, S).data;
  const albedo = new Uint8ClampedArray(cd);
  const aux = new Uint8ClampedArray(N * 4);
  const normal = new Uint8ClampedArray(N * 4);
  // height: a soft dome over each leaflet from the blurred mask; rachis thicker
  const h = new Float32Array(N);
  for (let k = 0; k < N; k++) h[k] = md[k * 4] / 255;
  const blur = (src: Float32Array) => {
    const out = new Float32Array(N);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        let s = 0, c = 0;
        for (let d = -2; d <= 2; d++) {
          const xx = x + d;
          if (xx < 0 || xx >= S) continue;
          s += src[y * S + xx];
          c++;
        }
        out[y * S + x] = s / c;
      }
    const o2 = new Float32Array(N);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        let s = 0, c = 0;
        for (let d = -2; d <= 2; d++) {
          const yy = y + d;
          if (yy < 0 || yy >= S) continue;
          s += out[yy * S + x];
          c++;
        }
        o2[y * S + x] = s / c;
      }
    return o2;
  };
  const hb = blur(h);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      const a = md[k * 4] / 255;
      const rach = a > 0.3 && a < 0.7 ? 1 : 0;
      aux[k * 4] = (rach ? 0.95 : 0.3) * 255;
      aux[k * 4 + 1] = (a > 0.3 ? 1 : a / 0.3) * 255;
      aux[k * 4 + 2] = 0.8 * 255;
      aux[k * 4 + 3] = 255;
      const l = hb[y * S + Math.max(0, x - 1)], rr = hb[y * S + Math.min(S - 1, x + 1)];
      const u = hb[Math.max(0, y - 1) * S + x], d = hb[Math.min(S - 1, y + 1) * S + x];
      const nx = -(rr - l) * 1.5, ny = (d - u) * 1.5;
      const il = 1 / Math.hypot(nx, ny, 1);
      normal[k * 4] = (nx * il * 0.5 + 0.5) * 255;
      normal[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255;
      normal[k * 4 + 2] = (il * 0.5 + 0.5) * 255;
      normal[k * 4 + 3] = 255;
      albedo[k * 4 + 3] = 255;
    }
  return { albedo, normal, aux };
}
