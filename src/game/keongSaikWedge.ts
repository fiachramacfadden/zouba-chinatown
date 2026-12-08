import * as THREE from 'three';
import { FACADE_NIGHT, plasterize } from './facadeKit';
import { fbm, heightToNormal, makeCanvas, rng, streaks, tex, weatherCanvas } from './procTex';
import { SHOPS } from './shopfrontArt';
import { SHOP_SIGNS } from './shophouses';

// The Tong Ah Building (東亞), 36 Keong Saik Rd at the Teck Lim Rd fork: the triangular three-storey
// corner block that housed Tong Ah Eating House from 1939 to 2013 and a restaurant with a rooftop bar
// since 2014. OSM building 771. Built to the dated Commons photos (look-only references, nothing copied):
//   "Dong Ya building, Chinatown.jpg" (Tonyndr, 2020-12-17, CC BY-SA 4.0)
//   "36 Keong Saik Road Singapore (2025) - img 01 / 03 / 05" (Chainwit., 2025-03-08, CC BY 4.0)
// What they show:
//  - white walls; the sharp end of the wedge is a rounded nose, not a corner
//  - a red-edged ledge at every floor, running the length of both streets and round the nose
//  - red-framed timber windows (louvred leaves under cross-barred glass) with red louvred vents over them
//  - a stepped parapet over the nose dated 1939 with a red mast on top
//  - 東亞 in red on the band over the ground floor at the nose
//  - white arcade columns with red caps over a tiled five-foot way; open dining fronts behind
// The footprint is OSM's; the nose radius is fitted so the curve passes through OSM's short end edge.

type Ring = [number, number][];

/** OSM building 771's centroid (singapore_osm.json) */
const CENTRE: [number, number] = [311.8, -60.6];

/** The wedge's OSM building (by centroid): the shophouse and plain-building layers leave it to this module. */
export function isKeongSaikWedge(cx: number, cz: number): boolean {
  return Math.hypot(cx - CENTRE[0], cz - CENTRE[1]) < 1.5;
}

// palette (photo colours pulled down to albedo)
const WHITE = '#ebeae5';
const RED = '#a3202e';
const SOFFIT = '#d8d5ce';
const GREY = '#8d8a84';
const ROOF = '#a9a7a0';

// heights (m)
const SLAB = 0.18; // five-foot way floor
const CEIL = 3.75; // arcade ceiling
const BAND_TOP = 5.2; // top of the 東亞 band = first ledge
const L1 = [5.2, 5.4, 0.3]; // ledge: bottom, top, projection
const L2 = [7.85, 8.07, 0.45];
const L3 = [11.1, 11.35, 0.68]; // eave
const PARAPET = 12.3;
const W2 = [5.65, 7.2]; // floor 2 window
const V2 = [7.28, 7.7]; // its vent
const W3 = [8.85, 10.4];
const V3 = [10.48, 10.9];
const FFW = 2.2; // five-foot way depth
const R_NOSE = 3.0;

interface PathPt { s: number; x: number; z: number; nx: number; nz: number }

/** The street outline: along Teck Lim Rd from the party wall, round the nose, down Keong Saik Rd. */
class StreetPath {
  pts: PathPt[] = [];
  L = 0;
  /** s range of the arc */
  a0 = 0;
  a1 = 0;
  constructor(A: [number, number], B: [number, number], apexTL: [number, number], apexKS: [number, number], r: number) {
    // Teck Lim line: from A towards the apex; Keong Saik line: from the apex down to B
    const u = norm([apexTL[0] - A[0], apexTL[1] - A[1]]);
    const w = norm([B[0] - apexKS[0], B[1] - apexKS[1]]);
    // outward normals: pointing away from the footprint centre
    let nTL: [number, number] = [-u[1], u[0]];
    if ((A[0] - CENTRE[0]) * nTL[0] + (A[1] - CENTRE[1]) * nTL[1] < 0) nTL = [-nTL[0], -nTL[1]];
    let nKS: [number, number] = [-w[1], w[0]];
    if ((B[0] - CENTRE[0]) * nKS[0] + (B[1] - CENTRE[1]) * nKS[1] < 0) nKS = [-nKS[0], -nKS[1]];
    // nose centre: r inside both lines
    const C = intersect([A[0] - nTL[0] * r, A[1] - nTL[1] * r], u, [B[0] - nKS[0] * r, B[1] - nKS[1] * r], w);
    const T1: [number, number] = [C[0] + nTL[0] * r, C[1] + nTL[1] * r];
    const T2: [number, number] = [C[0] + nKS[0] * r, C[1] + nKS[1] * r];
    const push = (x: number, z: number, nx: number, nz: number) => {
      const p = this.pts[this.pts.length - 1];
      const s = p ? p.s + Math.hypot(x - p.x, z - p.z) : 0;
      this.pts.push({ s, x, z, nx, nz });
    };
    push(A[0], A[1], nTL[0], nTL[1]);
    push(T1[0], T1[1], nTL[0], nTL[1]);
    this.a0 = this.pts[1].s;
    // the arc turns from nTL to nKS through the outside of the nose
    const g0 = Math.atan2(nTL[1], nTL[0]);
    let g1 = Math.atan2(nKS[1], nKS[0]);
    const mid = [u[0] - w[0], u[1] - w[1]]; // points from the nose centre towards the apex
    let dg = g1 - g0;
    while (dg > Math.PI) dg -= Math.PI * 2;
    while (dg < -Math.PI) dg += Math.PI * 2;
    const gm = g0 + dg / 2;
    if (Math.cos(gm) * mid[0] + Math.sin(gm) * mid[1] < 0) dg = dg > 0 ? dg - Math.PI * 2 : dg + Math.PI * 2;
    g1 = g0 + dg;
    const N = 22;
    for (let i = 1; i < N; i++) {
      const g = g0 + (dg * i) / N;
      push(C[0] + Math.cos(g) * r, C[1] + Math.sin(g) * r, Math.cos(g), Math.sin(g));
    }
    push(T2[0], T2[1], nKS[0], nKS[1]);
    this.a1 = this.pts[this.pts.length - 1].s;
    push(B[0], B[1], nKS[0], nKS[1]);
    this.L = this.pts[this.pts.length - 1].s;
  }
  /** point at s, offset o along the outward normal */
  at(s: number, o = 0): PathPt {
    const P = this.pts;
    let i = 0;
    while (i < P.length - 2 && P[i + 1].s < s) i++;
    const a = P[i], b = P[i + 1];
    const f = b.s > a.s ? Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s))) : 0;
    let nx = a.nx + (b.nx - a.nx) * f, nz = a.nz + (b.nz - a.nz) * f;
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f;
    return { s, x: x + nx * o, z: z + nz * o, nx, nz };
  }
  /** sample positions in [s0, s1]: the ends plus every path vertex between */
  samples(s0: number, s1: number): number[] {
    const out = [s0];
    for (const p of this.pts) if (p.s > s0 + 1e-4 && p.s < s1 - 1e-4) out.push(p.s);
    out.push(s1);
    return out;
  }
  /** unit tangent at s (direction of increasing s) */
  tangent(s: number): [number, number] {
    const p = this.at(s);
    // tangent = normal turned so that s increases to the viewer's right as seen from outside
    return this.rightHanded ? [p.nz, -p.nx] : [-p.nz, p.nx];
  }
  /** EdgeFrame.tRight: s grows to the viewer's right as seen from outside */
  get rightHanded() {
    const a = this.pts[0], b = this.pts[1];
    return (b.x - a.x) * a.nz - (b.z - a.z) * a.nx > 0;
  }
}

function norm(v: number[]): [number, number] {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}
function intersect(p: [number, number], d: [number, number], q: [number, number], e: [number, number]): [number, number] {
  const det = d[0] * -e[1] - d[1] * -e[0];
  const bx = q[0] - p[0], bz = q[1] - p[1];
  const s = (bx * -e[1] - bz * -e[0]) / det;
  return [p[0] + d[0] * s, p[1] + d[1] * s];
}
/** where the line p + t d crosses segment a-b (clamped to the segment) */
function hitSegment(p: [number, number], d: [number, number], a: [number, number], b: [number, number]): [number, number] {
  const e = norm([b[0] - a[0], b[1] - a[1]]);
  const X = intersect(p, d, a, e);
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t = Math.max(0, Math.min(L, (X[0] - a[0]) * e[0] + (X[1] - a[1]) * e[1]));
  return [a[0] + e[0] * t, a[1] + e[1] * t];
}

/** Triangle soup with smooth normals, uvs and vertex colours. */
class Soup {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  private c = new THREE.Color(1, 1, 1);
  color(hex: string) {
    this.c.set(hex);
    return this;
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(this.c.r, this.c.g, this.c.b);
  }
  /** quad a-b-c-d (each [x,y,z,nx,ny,nz,u,v]); flips winding so the face points along a's normal */
  quad(a: number[], b: number[], c: number[], d: number[]) {
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
    const fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
    const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    const ccw = nx * a[3] + ny * a[4] + nz * a[5] >= 0;
    const tri = ccw ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of tri) this.vert(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]);
  }
  get tris() {
    return this.pos.length / 9;
  }
  geom() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------------ textures

const CN_SERIF = '"Songti SC","STSong","Noto Serif SC","SimSun",serif';
const EN_SERIF = 'Georgia,"Times New Roman",serif';

/** atlas regions (u0, v0, u1, v1) in the 1024 x 1024 window atlas, v up */
const RG = {
  closed: [0, 0.5, 0.5, 1] as const,
  open: [0.5, 0.5, 1, 1] as const,
  vent: [0, 0.375, 0.5, 0.5] as const,
  date: [0.5, 0.375, 1, 0.5] as const,
  name: [0, 0.125, 1, 0.375] as const,
};

/** Windows, vents and the red lettering: colour (alpha cut-out for the letters), normal, roughness. */
function windowAtlas() {
  const S = 1024;
  const { c, g } = makeCanvas(S, S);
  const { c: hc, g: hg } = makeCanvas(S, S);
  const { c: rc, g: rg } = makeCanvas(S, S);
  hg.fillStyle = '#808080';
  hg.fillRect(0, 0, S, S);
  rg.fillStyle = '#9a9a9a';
  rg.fillRect(0, 0, S, S);
  const r = rng(39);
  const both = (fill: string, h: string, rough: string, x: number, y: number, w: number, hh: number) => {
    g.fillStyle = fill;
    g.fillRect(x, y, w, hh);
    hg.fillStyle = h;
    hg.fillRect(x, y, w, hh);
    rg.fillStyle = rough;
    rg.fillRect(x, y, w, hh);
  };
  const red = (x: number, y: number, w: number, hh: number) => both(RED, '#c8c8c8', '#8c8c8c', x, y, w, hh);
  // louvre leaves: horizontal slats with a shadow under each
  const louvres = (x: number, y: number, w: number, hh: number, slat: string, pitch: number) => {
    both('#2a2622', '#404040', '#d0d0d0', x, y, w, hh);
    for (let yy = y + 2; yy < y + hh - 2; yy += pitch) {
      g.fillStyle = slat;
      g.fillRect(x, yy, w, pitch * 0.72);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x, yy + pitch * 0.55, w, pitch * 0.17);
      const gr = hg.createLinearGradient(0, yy, 0, yy + pitch * 0.72);
      gr.addColorStop(0, '#b0b0b0');
      gr.addColorStop(1, '#707070');
      hg.fillStyle = gr;
      hg.fillRect(x, yy, w, pitch * 0.72);
      rg.fillStyle = '#909090';
      rg.fillRect(x, yy, w, pitch * 0.72);
    }
  };
  // cross-barred glass pane (the upper third of each leaf)
  const pane = (x: number, y: number, w: number, hh: number) => {
    const gr = g.createLinearGradient(x, y, x + w, y + hh);
    gr.addColorStop(0, '#5d6b74');
    gr.addColorStop(0.55, '#2c3338');
    gr.addColorStop(1, '#4a555c');
    both('#000', '#3a3a3a', '#262626', x, y, w, hh);
    g.fillStyle = gr;
    g.fillRect(x, y, w, hh);
    g.strokeStyle = '#efeeea';
    hg.strokeStyle = '#b8b8b8';
    for (const ctx of [g, hg]) {
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + hh);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x, y + hh);
      ctx.stroke();
    }
    g.strokeStyle = RED;
    g.lineWidth = 8;
    g.strokeRect(x + 4, y + 4, w - 8, hh - 8);
  };
  // 1. closed window (512 x 512, left top): three leaves, red frame
  {
    const X = 0, Y = 0, W = 512, H = 512;
    red(X, Y, W, H);
    const fr = 30, mul = 14;
    const lw = (W - fr * 2 - mul * 2) / 3;
    for (let k = 0; k < 3; k++) {
      const lx = X + fr + k * (lw + mul);
      pane(lx, Y + fr, lw, (H - fr * 2) * 0.34);
      red(lx, Y + fr + (H - fr * 2) * 0.34, lw, 12);
      louvres(lx + 6, Y + fr + (H - fr * 2) * 0.34 + 12, lw - 12, (H - fr * 2) * 0.66 - 12, '#e4e2dc', 15);
    }
  }
  // 2. open window (512 x 512, right top): the leaves swung out, the room dark behind a pale curtain
  {
    const X = 512, Y = 0, W = 512, H = 512;
    red(X, Y, W, H);
    const fr = 30;
    const gr = g.createLinearGradient(0, Y + fr, 0, Y + H - fr);
    gr.addColorStop(0, '#1b1714');
    gr.addColorStop(1, '#2d241d');
    both('#000', '#303030', '#e0e0e0', X + fr, Y + fr, W - fr * 2, H - fr * 2);
    g.fillStyle = gr;
    g.fillRect(X + fr, Y + fr, W - fr * 2, H - fr * 2);
    // curtain bunched at one side, a little ceiling light
    g.fillStyle = 'rgba(226,218,200,0.55)';
    g.fillRect(X + fr + 8, Y + fr, 70, H - fr * 2);
    g.fillStyle = 'rgba(255,214,150,0.35)';
    g.beginPath();
    g.arc(X + W * 0.6, Y + fr + 40, 26, 0, Math.PI * 2);
    g.fill();
    // the open leaves seen edge-on at the jambs
    for (const lx of [X + fr - 4, X + W - fr - 26]) {
      red(lx, Y + fr, 30, H - fr * 2);
      louvres(lx + 6, Y + fr + 160, 18, H - fr * 2 - 170, '#d8d6d0', 13);
    }
    // centre mullion
    red(X + W / 2 - 7, Y + fr, 14, H - fr * 2);
  }
  // 3. vent (512 x 128): red frame, red horizontal slats over a dark slot
  {
    const X = 0, Y = 512, W = 512, H = 128;
    red(X, Y, W, H);
    both('#1d1715', '#303030', '#d0d0d0', X + 14, Y + 14, W - 28, H - 28);
    for (let yy = Y + 16; yy < Y + H - 18; yy += 14) {
      g.fillStyle = '#b02a37';
      g.fillRect(X + 14, yy, W - 28, 9);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(X + 14, yy + 7, W - 28, 2);
      hg.fillStyle = '#b8b8b8';
      hg.fillRect(X + 14, yy, W - 28, 9);
    }
    for (let k = 1; k < 4; k++) red(X + (W * k) / 4 - 5, Y + 14, 10, H - 28);
  }
  // 4. the date on the gable (512 x 128, transparent ground)
  {
    const X = 512, Y = 512, W = 512, H = 128;
    g.clearRect(X, Y, W, H);
    g.font = `bold 104px ${EN_SERIF}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = RED;
    g.fillText('1 9 3 9', X + W / 2, Y + H / 2 + 4);
    hg.font = g.font;
    hg.textAlign = 'center';
    hg.textBaseline = 'middle';
    hg.fillStyle = '#c0c0c0';
    hg.fillText('1 9 3 9', X + W / 2, Y + H / 2 + 4);
  }
  // 5. 東亞 over the arcade (1024 x 256, transparent ground). Seen from the street the characters
  //    read right to left: 亞 on the left, 東 on the right.
  {
    const X = 0, Y = 640, W = 1024, H = 256;
    g.clearRect(X, Y, W, H);
    g.font = `900 210px ${CN_SERIF}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = RED;
    g.fillText('亞', X + W * 0.3, Y + H / 2 + 6);
    g.fillText('東', X + W * 0.7, Y + H / 2 + 6);
    hg.font = g.font;
    hg.textAlign = 'center';
    hg.textBaseline = 'middle';
    hg.fillStyle = '#c4c4c4';
    hg.fillText('亞', X + W * 0.3, Y + H / 2 + 6);
    hg.fillText('東', X + W * 0.7, Y + H / 2 + 6);
  }
  // paint wear on everything opaque (keeps the letter tiles' alpha)
  {
    const im = g.getImageData(0, 0, S, 640);
    const d = im.data;
    for (let y = 0; y < 640; y++)
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const k = 1 + (fbm(x / 70, y / 70, 3) - 0.5) * 0.16 + (r() - 0.5) * 0.05;
        d[i] = Math.min(255, d[i] * k);
        d[i + 1] = Math.min(255, d[i + 1] * k);
        d[i + 2] = Math.min(255, d[i + 2] * k);
      }
    g.putImageData(im, 0, 0);
    // grime run-off from the window heads and vent sills
    streaks(g, S, [30, 512 + 120], 60, 5, 0.1, 7);
  }
  const map = tex(c, true, false);
  const normalMap = tex(heightToNormal(hc, 3), false, false);
  const roughnessMap = tex(rc, false, false);
  return { map, normalMap, roughnessMap };
}

/** Five-foot way tiles: 0.3 m grey-blue squares (uv in metres / 1.2). */
function tileTextures() {
  const S = 512, n = 4; // 4 x 4 tiles per repeat
  const { c, g } = makeCanvas(S, S);
  const { c: hc, g: hg } = makeCanvas(S, S);
  const { c: rc, g: rg } = makeCanvas(S, S);
  const r = rng(5);
  const t = S / n;
  g.fillStyle = '#6f716d';
  g.fillRect(0, 0, S, S);
  hg.fillStyle = '#303030';
  hg.fillRect(0, 0, S, S);
  rg.fillStyle = '#e0e0e0';
  rg.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = 176 + Math.floor(r() * 18);
      g.fillStyle = `rgb(${v - 6},${v},${v + 2})`;
      g.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
      hg.fillStyle = '#a0a0a0';
      hg.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
      rg.fillStyle = `rgb(${120 + r() * 40},0,0)`;
      rg.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
    }
  weatherCanvas(g, S, S, 0.12, 0.05, 1.5, 3);
  const map = tex(c, true);
  const normalMap = tex(heightToNormal(hc, 2), false);
  const roughnessMap = tex(rc, false);
  return { map, normalMap, roughnessMap };
}

/**
 * The open dining fronts behind the arcade, one long strip over the five-foot way's inner line:
 * red timber posts and louvred transoms, a warm room with tables, chairs, pendant lamps and a tiled bar,
 * and the signboard (from the shop record) over the Keong Saik Rd bays.
 */
function diningStrip(len: number, signAt: [number, number], sign: { cn?: string; en?: string; sub?: string }) {
  const pxm = 64;
  const W = Math.min(4096, Math.ceil((len * pxm) / 256) * 256);
  const H = 384;
  const sx = W / len, sy = H / (CEIL - SLAB);
  const { c, g } = makeCanvas(W, H);
  const { c: ec, g: eg } = makeCanvas(W, H);
  const r = rng(1939);
  const Y = (y: number) => H - (y - SLAB) * sy; // metres above the slab -> canvas row
  // the room: warm back wall, darker below
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#5a4636');
  bg.addColorStop(0.55, '#3a2b20');
  bg.addColorStop(1, '#1e1712');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, W, H);
  // back-wall shelves and framed pictures
  for (let x = 0; x < W; x += sx * (1.2 + r() * 1.4)) {
    g.fillStyle = r() < 0.5 ? '#6b5642' : '#2c2520';
    g.fillRect(x, Y(2.6), sx * (0.4 + r() * 0.5), sy * 0.35);
  }
  // pendant lamps: a glow on the colour map, brighter on the emissive map
  for (let x = sx * 0.7; x < W; x += sx * (1.6 + r() * 0.5)) {
    const ly = Y(2.85);
    g.strokeStyle = '#1a1512';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, ly);
    g.stroke();
    for (const [ctx, a] of [[g, 0.55], [eg, 1]] as [CanvasRenderingContext2D, number][]) {
      const gr = ctx.createRadialGradient(x, ly + 6, 2, x, ly + 6, sx * 0.6);
      gr.addColorStop(0, `rgba(255,210,150,${a})`);
      gr.addColorStop(0.25, `rgba(255,180,110,${a * 0.45})`);
      gr.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(x - sx * 0.6, ly - sx * 0.55, sx * 1.2, sx * 1.2);
    }
    g.fillStyle = '#d9b27a';
    g.beginPath();
    g.arc(x, ly + 4, 7, Math.PI, 0);
    g.fill();
  }
  // tables and timber chairs (stacked on some, as in the 2020 photo)
  for (let x = sx * 0.4; x < W - sx * 0.6; x += sx * (1.1 + r() * 0.5)) {
    const tw = sx * 0.75;
    g.fillStyle = '#5b3a24';
    g.fillRect(x, Y(0.78), tw, 7);
    g.fillRect(x + tw * 0.45, Y(0.78), 6, Y(0) - Y(0.78));
    g.fillStyle = '#8a5a34';
    for (const cx of [x - sx * 0.18, x + tw + sx * 0.02]) {
      g.fillRect(cx, Y(0.46), sx * 0.16, 5);
      g.fillRect(cx + (cx < x ? 0 : sx * 0.13), Y(0.95), 4, Y(0) - Y(0.95));
      g.fillRect(cx + (cx < x ? sx * 0.13 : 0), Y(0.46), 4, Y(0) - Y(0.46));
    }
  }
  // the floor seen through the openings
  g.fillStyle = '#4a4440';
  g.fillRect(0, Y(0.12), W, H - Y(0.12));
  // red timber front: posts every ~1.4 m, a transom beam at 2.75 m and red louvred transoms above,
  // a green-tiled dado under the bar windows on a few bays
  const postEvery = sx * 1.42;
  for (let x = 0; x < W; x += postEvery) {
    g.fillStyle = RED;
    g.fillRect(x, 0, sx * 0.09, H);
    eg.fillStyle = '#000';
    eg.fillRect(x, 0, sx * 0.09, H);
    if (r() < 0.35) {
      // bar counter with a green tiled front
      g.fillStyle = '#4f6b5c';
      g.fillRect(x + sx * 0.09, Y(1.0), postEvery - sx * 0.09, Y(0) - Y(1.0));
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (let yy = Y(1.0); yy < Y(0); yy += 10) g.fillRect(x + sx * 0.09, yy, postEvery - sx * 0.09, 1);
      g.fillStyle = '#7a4e2e';
      g.fillRect(x + sx * 0.09, Y(1.05), postEvery - sx * 0.09, 6);
      eg.fillStyle = '#000';
      eg.fillRect(x + sx * 0.09, Y(1.05), postEvery - sx * 0.09, Y(0) - Y(1.05));
    }
  }
  g.fillStyle = RED;
  g.fillRect(0, Y(2.78), W, sy * 0.1);
  for (let yy = 0; yy < Y(2.82); yy += 9) {
    g.fillStyle = '#9c1f2c';
    g.fillRect(0, yy, W, 6);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, yy + 6, W, 3);
  }
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, W, Y(2.7));
  // the signboard over the Keong Saik Rd bays: white board, red letters
  if (sign.en || sign.cn) {
    const x0 = signAt[0] * sx, x1 = signAt[1] * sx;
    const y0 = Y(3.55), y1 = Y(2.88);
    g.fillStyle = '#efeeea';
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = RED;
    g.lineWidth = 5;
    g.strokeRect(x0 + 6, y0 + 6, x1 - x0 - 12, y1 - y0 - 12);
    g.fillStyle = RED;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cx = (x0 + x1) / 2, hh = y1 - y0;
    const line = [sign.cn, sign.en].filter(Boolean).join('  ');
    g.font = `bold ${Math.round(hh * 0.42)}px ${CN_SERIF}`;
    g.fillText(line, cx, y0 + hh * 0.38, (x1 - x0) * 0.9);
    if (sign.sub) {
      g.font = `${Math.round(hh * 0.2)}px ${EN_SERIF}`;
      g.fillText(sign.sub, cx, y0 + hh * 0.78, (x1 - x0) * 0.8);
    }
    // a soft spot of light on the board at night
    eg.fillStyle = 'rgba(120,110,95,1)';
    eg.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  weatherCanvas(g, W, H, 0.08, 0.04, 2, 11);
  const map = tex(c, true, false);
  const emissiveMap = tex(ec, true, false);
  return { map, emissiveMap };
}

// ------------------------------------------------------------------ build

export interface WedgeResult {
  group: THREE.Group;
  /** collision: the ground floor behind the five-foot way, plus one square per column */
  colliders: Ring[];
  /** draw calls and triangles (for the budget log) */
  stats: { draws: number; tris: number };
}

/**
 * Builds the wedge on its OSM footprint ring (game frame) and adds it to the scene.
 * `collide` gets the ground-floor ring behind the arcade and the column squares.
 */
export function buildKeongSaikWedge(scene: THREE.Scene, ring: Ring, collide?: (r: Ring) => void): WedgeResult {
  // identify the edges: the two street faces are the long edges meeting at the short end nearest the apex
  const n = ring.length;
  const len = (i: number) => Math.hypot(ring[(i + 1) % n][0] - ring[i][0], ring[(i + 1) % n][1] - ring[i][1]);
  // the short end: the shortest edge whose neighbours are both long (> 8 m)
  let end = -1;
  for (let i = 0; i < n; i++) {
    if (len((i - 1 + n) % n) > 8 && len((i + 1) % n) > 8 && (end < 0 || len(i) < len(end))) end = i;
  }
  const iTLa = (end - 1 + n) % n; // edge before the end: Teck Lim face (from its far end A to the nose)
  const iKS = (end + 1) % n; // edge after: Keong Saik face (from the nose to its far end B)
  let A = ring[iTLa], apexTL = ring[end], apexKS = ring[(end + 1) % n], B = ring[(iKS + 1) % n];
  // keep Teck Lim the longer face (the path starts there), whichever way the ring winds
  if (len(iTLa) < len(iKS)) [A, apexTL, apexKS, B] = [B, apexKS, apexTL, A];
  const path = new StreetPath(A, B, apexTL, apexKS, R_NOSE);
  const L = path.L;
  const sMid = (path.a0 + path.a1) / 2;
  const right = path.rightHanded;

  // party walls: the rest of the ring from B back to A
  const party: Ring = [];
  {
    const iB = ring.findIndex((p) => p === B), iA = ring.findIndex((p) => p === A);
    const dir = ring[(iB + 1) % n] === apexKS || ring[(iB + 1) % n] === apexTL ? -1 : 1;
    for (let i = iB; ; i = (i + dir + n) % n) {
      party.push(ring[i]);
      if (i === iA) break;
      if (party.length > n) break;
    }
  }

  // where the inner line of the five-foot way meets the party walls at each end
  const inA = path.at(0, -FFW), inB = path.at(L, -FFW);
  const dA = path.tangent(0), dB = path.tangent(L);
  const hitA = hitSegment([inA.x, inA.z], dA, party[party.length - 2], party[party.length - 1]);
  const hitB = hitSegment([inB.x, inB.z], dB, party[0], party[1]);
  // s of those points along the street faces
  const sIn0 = Math.max(0.05, (hitA[0] - inA.x) * dA[0] + (hitA[1] - inA.z) * dA[1]);
  const sIn1 = Math.min(L - 0.05, L + (hitB[0] - inB.x) * dB[0] + (hitB[1] - inB.z) * dB[1]);

  const wall = new Soup(); // plaster (vertex colours): walls, bands, ledges, columns, parapets, mast
  const win = new Soup(); // window atlas
  const floor = new Soup(); // five-foot way tiles
  const dine = new Soup(); // dining strip
  const V = (s: number, y: number, o: number, nrm: [number, number, number], u: number, v: number) => {
    const p = path.at(s, o);
    return [p.x, y, p.z, nrm[0], nrm[1], nrm[2], u, v];
  };
  const out = (s: number, sign = 1): [number, number, number] => {
    const p = path.at(s);
    return [p.nx * sign, 0, p.nz * sign];
  };
  /** vertical ribbon along the path at offset o, facing out (sign 1) or in (-1); u runs left to right as seen */
  const ribbon = (q: Soup, s0: number, s1: number, y0: number, y1: number, o: number, sign = 1, uv: readonly [number, number, number, number] = [0, 0, 1, 1]) => {
    const ss = path.samples(s0, s1);
    const U = (s: number) => {
      const f = (s - s0) / (s1 - s0);
      const fl = right === sign > 0 ? f : 1 - f;
      return uv[0] + (uv[2] - uv[0]) * fl;
    };
    for (let i = 0; i < ss.length - 1; i++) {
      const a = ss[i], b = ss[i + 1];
      q.quad(V(a, y0, o, out(a, sign), U(a), uv[1]), V(a, y1, o, out(a, sign), U(a), uv[3]), V(b, y1, o, out(b, sign), U(b), uv[3]), V(b, y0, o, out(b, sign), U(b), uv[1]));
    }
  };
  /** horizontal ribbon between offsets o0 and o1 at height y, facing up or down; uv = world xz / uvm */
  const flat = (q: Soup, s0: number, s1: number, o0: number, o1: number, y: number, up: boolean, uvm = 1) => {
    const ss = path.samples(s0, s1);
    const nrm: [number, number, number] = [0, up ? 1 : -1, 0];
    const P = (s: number, o: number) => {
      const p = path.at(s, o);
      return [p.x, y, p.z, nrm[0], nrm[1], nrm[2], p.x / uvm, p.z / uvm];
    };
    for (let i = 0; i < ss.length - 1; i++) {
      const a = ss[i], b = ss[i + 1];
      q.quad(P(a, o0), P(a, o1), P(b, o1), P(b, o0));
    }
  };
  /** end cap across the path at s (facing along -tangent at s0 ends, +tangent at s1 ends) */
  const cap = (q: Soup, s: number, y0: number, y1: number, o0: number, o1: number, towardsStart: boolean) => {
    const t = path.tangent(s);
    const k = (towardsStart ? -1 : 1) * (right ? 1 : 1);
    const nrm: [number, number, number] = [t[0] * k, 0, t[1] * k];
    q.quad(V(s, y0, o0, nrm, 0, 0), V(s, y1, o0, nrm, 0, 1), V(s, y1, o1, nrm, 1, 1), V(s, y0, o1, nrm, 1, 0));
  };
  /** box standing on the path at s (a column, a pilaster), w wide along the path, between offsets o0..o1 */
  const post = (q: Soup, s: number, w: number, y0: number, y1: number, o0: number, o1: number) => {
    ribbon(q, s - w / 2, s + w / 2, y0, y1, o1, 1);
    ribbon(q, s - w / 2, s + w / 2, y0, y1, o0, -1);
    cap(q, s - w / 2, y0, y1, o0, o1, true);
    cap(q, s + w / 2, y0, y1, o0, o1, false);
  };

  // ---- ground floor: five-foot way slab with its step, arcade ceiling, columns
  floor.color('#ffffff');
  flat(floor, sIn0, sIn1, -FFW, 0.12, SLAB, true, 1.2);
  wall.color(GREY);
  ribbon(wall, 0, L, 0, SLAB, 0.12);
  wall.color(SOFFIT);
  flat(wall, sIn0, sIn1, -FFW, 0, CEIL, false);
  // columns: at the Teck Lim end, every ~4.2 m, at both ends of the nose, and down Keong Saik Rd
  const cols: number[] = [];
  {
    const tl = path.a0 - 0.6;
    const nTL = Math.max(1, Math.round(tl / 4.2));
    for (let i = 0; i <= nTL; i++) cols.push(0.5 + ((tl - 0.5) * i) / nTL);
    const ks0 = path.a1 + 0.6, ks1 = L - 0.45;
    const nKS = Math.max(1, Math.round((ks1 - ks0) / 4.2));
    for (let i = 0; i <= nKS; i++) cols.push(ks0 + ((ks1 - ks0) * i) / nKS);
  }
  const colliders: Ring[] = [];
  for (const s of cols) {
    wall.color(GREY);
    post(wall, s, 0.5, SLAB, SLAB + 0.32, -0.5, 0.0);
    wall.color(WHITE);
    post(wall, s, 0.42, SLAB + 0.32, CEIL - 0.42, -0.46, -0.04);
    wall.color(RED);
    post(wall, s, 0.5, CEIL - 0.42, CEIL, -0.5, 0.0);
    const a = path.at(s - 0.25, -0.5), b = path.at(s + 0.25, -0.5), c = path.at(s + 0.25, 0), d = path.at(s - 0.25, 0);
    colliders.push([[a.x, a.z], [b.x, b.z], [c.x, c.z], [d.x, d.z]]);
  }

  // ---- the band over the arcade (beam to the first ledge) and the upper walls
  wall.color(WHITE);
  ribbon(wall, 0, L, CEIL, PARAPET, 0);
  // party walls, full height, plain
  for (let i = 0; i < party.length - 1; i++) {
    const [ax, az] = party[i], [bx, bz] = party[i + 1];
    let nx = bz - az, nz = -(bx - ax);
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    if (((ax + bx) / 2 - CENTRE[0]) * nx + ((az + bz) / 2 - CENTRE[1]) * nz < 0) { nx = -nx; nz = -nz; }
    wall.color(mixHex(WHITE, '#b8b4aa', 0.35));
    wall.quad([ax, 0, az, nx, 0, nz, 0, 0], [ax, PARAPET, az, nx, 0, nz, 0, 1], [bx, PARAPET, bz, nx, 0, nz, 1, 1], [bx, 0, bz, nx, 0, nz, 1, 0]);
  }

  // ---- ledges: white top and soffit, red edge, round the nose and the length of both faces
  for (const [y0, y1, pr] of [L1, L2, L3]) {
    wall.color(WHITE);
    flat(wall, 0, L, 0, pr, y1, true);
    flat(wall, 0, L, 0, pr, y0, false);
    wall.color(RED);
    ribbon(wall, 0, L, y0, y1, pr);
    cap(wall, 0, y0, y1, 0, pr, true);
    cap(wall, L, y0, y1, 0, pr, false);
  }
  // red end pilasters where each street face meets its neighbour (red-edged strips, first ledge to the parapet)
  for (const [s0, s1] of [[0.0, 0.9], [L - 0.9, L]]) {
    wall.color(WHITE);
    ribbon(wall, s0 + 0.1, s1 - 0.1, BAND_TOP, PARAPET + 0.25, 0.12);
    wall.color(RED);
    ribbon(wall, s0, s0 + 0.1, BAND_TOP, PARAPET + 0.25, 0.12);
    ribbon(wall, s1 - 0.1, s1, BAND_TOP, PARAPET + 0.25, 0.12);
    cap(wall, s0, BAND_TOP, PARAPET + 0.25, 0, 0.12, true);
    cap(wall, s1, BAND_TOP, PARAPET + 0.25, 0, 0.12, false);
  }

  // ---- parapet: straight runs at PARAPET, stepping up over the nose to the dated gable
  const STEPS: [number, number][] = [[3.9, 12.8], [2.7, 13.3], [1.5, 13.9]]; // half-width from the nose middle, top
  const topAt = (s: number) => {
    let h = PARAPET;
    for (const [hw, t] of STEPS) if (Math.abs(s - sMid) <= hw) h = t;
    return h;
  };
  {
    const cuts = [0, L, ...STEPS.flatMap(([hw]) => [sMid - hw, sMid + hw])].sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1];
      if (b - a < 1e-3) continue;
      const h = topAt((a + b) / 2);
      wall.color(WHITE);
      ribbon(wall, a, b, PARAPET, h - 0.1, 0);
      ribbon(wall, a, b, L3[1], h, -0.25, -1);
      wall.color(RED);
      ribbon(wall, a, b, h - 0.1, h, 0.02);
      flat(wall, a, b, -0.25, 0.02, h, true);
    }
    // risers of the steps (the side faces of each raised block), red-edged
    for (const [hw, t] of STEPS) {
      const below = topAt(sMid + hw + 0.01);
      for (const [s, start] of [[sMid - hw, true], [sMid + hw, false]] as [number, boolean][]) {
        wall.color(RED);
        cap(wall, s, below, t, -0.25, 0.02, start);
      }
    }
    // the red outline under the gable: a thin line following the steps 0.35 m below their tops
    wall.color(RED);
    for (const [hw, t] of STEPS) ribbon(wall, sMid - hw + 0.1, sMid + hw - 0.1, t - 0.5, t - 0.42, 0.015);
    // the mast: a red block and a slender pole on the top step
    const m = path.at(sMid, -0.3);
    const top = STEPS[STEPS.length - 1][1];
    lathe(wall, m.x, m.z, [[0.26, top], [0.26, top + 0.55], [0.12, top + 0.6], [0.07, top + 3.2], [0.0, top + 3.3]], 10);
  }
  // roof slab behind the parapets (the rooftop terrace)
  {
    const inner: Ring = [];
    for (const s of path.samples(0, L)) {
      const p = path.at(s, -0.25);
      inner.push([p.x, p.z]);
    }
    for (let i = 1; i < party.length - 1; i++) inner.push(party[i]);
    const shape = inner.map(([x, z]) => new THREE.Vector2(x, z));
    const tris = THREE.ShapeUtils.triangulateShape(shape, []);
    wall.color(ROOF);
    for (const [a, b, c] of tris) {
      const P = (i: number) => [inner[i][0], L3[1], inner[i][1], 0, 1, 0, 0, 0];
      // up-facing; Soup.quad needs four corners, so emit the triangle directly with consistent winding
      const pa = P(a), pb = P(b), pc = P(c);
      const cross = (pb[0] - pa[0]) * (pc[2] - pa[2]) - (pb[2] - pa[2]) * (pc[0] - pa[0]);
      const tri = cross < 0 ? [pa, pb, pc] : [pa, pc, pb];
      for (const p of tri) wall.vert(p[0], p[1], p[2], 0, 1, 0, 0, 0);
    }
    // planters and a pergola edge on the terrace (the rooftop bar; greenery shows over the parapet in 2025)
    wall.color('#4d6b3a');
    for (let s = 2; s < L - 2; s += 3.2) {
      if (Math.abs(s - sMid) < 2.2) continue;
      post(wall, s, 1.4, L3[1], L3[1] + 0.75 + (s % 2) * 0.3, -1.1, -0.4);
    }
  }

  // ---- windows and vents, floors 2 and 3
  const winS: number[] = [];
  {
    const tlEnd = path.a0 - 0.4;
    for (let s = 2.4; s < tlEnd - 0.6; s += 3.9) winS.push(s);
    winS.push(path.a0 + 0.9, sMid, path.a1 - 0.9);
    for (let s = path.a1 + 2.0; s < L - 1.4; s += 3.6) winS.push(s);
  }
  const rw = rng(77);
  for (const [w, v, fl] of [[W2, V2, 2], [W3, V3, 3]] as [number[], number[], number][]) {
    for (const s of winS) {
      const onNose = s > path.a0 && s < path.a1;
      const ww = onNose && Math.abs(s - sMid) > 0.1 ? 1.25 : 1.6;
      const open = fl === 2 ? rw() < (Math.abs(s - sMid) < 0.1 ? 1 : 0.4) : rw() < 0.2;
      ribbon(win, s - ww / 2, s + ww / 2, w[0], w[1], 0.03, 1, open ? RG.open : RG.closed);
      ribbon(win, s - ww / 2, s + ww / 2, v[0], v[1], 0.03, 1, RG.vent);
      // white sill under each window
      wall.color(WHITE);
      flat(wall, s - ww / 2 - 0.08, s + ww / 2 + 0.08, 0, 0.1, w[0] - 0.02, true);
      ribbon(wall, s - ww / 2 - 0.08, s + ww / 2 + 0.08, w[0] - 0.1, w[0] - 0.02, 0.1);
    }
  }
  // 東亞 on the band at the nose, the date on the gable
  ribbon(win, sMid - 1.9, sMid + 1.9, 4.05, 5.05, 0.025, 1, RG.name);
  ribbon(win, sMid - 0.85, sMid + 0.85, STEPS[1][1] + 0.08, STEPS[1][1] + 0.5, 0.025, 1, RG.date);

  // ---- the dining fronts
  const rec = SHOPS.findIndex((e) => e.real && e.en === 'SAM KOK LAU');
  const recE = rec >= 0 ? SHOPS[rec] : null;
  // the record sits on the Keong Saik face; its board spans the bays around it
  const signMid = Math.min(L - 2.2, path.a1 + (L - path.a1) * 0.5);
  const strip = diningStrip(sIn1 - sIn0, [signMid - 2.1 - sIn0, signMid + 2.1 - sIn0], { cn: recE?.cn, en: recE?.en, sub: recE?.sub });
  ribbon(dine, sIn0, sIn1, SLAB, CEIL, -FFW, 1);
  if (rec >= 0) {
    const p = path.at(signMid);
    SHOP_SIGNS.push({ x: p.x, z: p.z, nx: p.nx, nz: p.nz, shop: rec });
  }

  // ---- collision: the room behind the five-foot way
  {
    const room: Ring = [hitA];
    for (const s of path.samples(sIn0, sIn1)) {
      const p = path.at(s, -FFW);
      room.push([p.x, p.z]);
    }
    room.push(hitB);
    for (let i = 1; i < party.length - 1; i++) room.push(party[i]);
    // drop repeated corners (the ends of the inner line coincide with the party-wall hits)
    const clean = room.filter((p, i) => i === 0 || Math.hypot(p[0] - room[i - 1][0], p[1] - room[i - 1][1]) > 1e-3);
    colliders.unshift(clean);
  }

  // ---- materials and meshes
  const g = new THREE.Group();
  g.name = 'keong-saik-wedge';
  const plaster = plasterize(new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.88, metalness: 0 }), { detail: 0.9, streaks: 1.1, base: 0.8, floor0: L1[1], storey: L2[1] - L1[1], scale: 2.2 });
  const atlas = windowAtlas();
  const winMat = new THREE.MeshStandardMaterial({ map: atlas.map, normalMap: atlas.normalMap, roughnessMap: atlas.roughnessMap, roughness: 1, metalness: 0, alphaTest: 0.5 });
  winMat.normalScale.set(1.2, 1.2);
  const tiles = tileTextures();
  const floorMat = new THREE.MeshStandardMaterial({ map: tiles.map, normalMap: tiles.normalMap, roughnessMap: tiles.roughnessMap, roughness: 1, metalness: 0 });
  const dineMat = new THREE.MeshStandardMaterial({ map: strip.map, emissiveMap: strip.emissiveMap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1, roughness: 0.9, metalness: 0 });
  // the room's lamps: a faint glow by day, lit at night
  dineMat.onBeforeCompile = (sh) => {
    sh.uniforms.ksNight = FACADE_NIGHT;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float ksNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix(0.22, 1.5, ksNight);');
  };
  dineMat.customProgramCacheKey = () => 'ksWedgeDine';
  let tris = 0;
  for (const [q, mat, name] of [[wall, plaster, 'ksw-plaster'], [win, winMat, 'ksw-windows'], [floor, floorMat, 'ksw-floor'], [dine, dineMat, 'ksw-dining']] as [Soup, THREE.Material, string][]) {
    if (!q.pos.length) continue;
    const m = new THREE.Mesh(q.geom(), mat);
    m.name = name;
    m.castShadow = name !== 'ksw-floor' && name !== 'ksw-dining';
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    g.add(m);
    tris += q.tris;
  }
  scene.add(g);
  if (collide) for (const r of colliders) collide(r);
  return { group: g, colliders, stats: { draws: g.children.length, tris } };
}

function mixHex(a: string, b: string, f: number) {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), f).getHexString()}`;
}

/** Solid of revolution about the vertical axis at (x, z): profile [radius, y] bottom to top. */
function lathe(q: Soup, x: number, z: number, prof: [number, number][], seg: number) {
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
    const dr = r1 - r0, dy = y1 - y0;
    const l = Math.hypot(dr, dy) || 1;
    const ny = -dr / l, nh = dy / l; // profile normal (outwards, up)
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
      const P = (r: number, y: number, a: number) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * nh, ny, Math.sin(a) * nh, 0, 0];
      q.quad(P(r0, y0, a0), P(r1, y1, a0), P(r1, y1, a1), P(r0, y0, a1));
    }
  }
}
