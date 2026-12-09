import * as THREE from 'three';
import { FACADE_NIGHT, plasterize } from './facadeKit';
import { fbm, heightToNormal, makeCanvas, rng, streaks, tex } from './procTex';
import { SHOPS } from './shopfrontArt';
import { SHOP_SIGNS } from './shophouses';
import { reportShopOpening } from './shopRooms/openings';

// The Tong Ah Building (東亞), 36 Keong Saik Rd at the Teck Lim Rd fork: the triangular three-storey
// corner block that housed the eating house it is named after from 1939 to 2013 and a restaurant with a rooftop bar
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
// Surfaces: the street faces carry a plaster skin baked along the facade (floor-by-floor off-white, soot
// and rain streaks under every ledge, sill and coping, patch repairs, cracks) over the world-space plaster
// detail; trims are chipped white and red enamel. Windows are real openings with reveals, timber frames,
// glazing bars, reflective glass and sloping louvre slats. The restaurant front is timber-framed folding
// doors with an interior-mapped room behind (back wall, furniture layers, pendant-lit ceiling).
// Eight draw calls: skin, white trim, red trim, detail atlas, glass, front glass, floor tiles, room.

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

/** Replaces the uvs with world-space ones (metres / scale): walls by (along, up), floors and ceilings by (x, z). */
function worldUV(q: Soup, scale: number) {
  for (let i = 0; i < q.pos.length / 3; i++) {
    const x = q.pos[i * 3], y = q.pos[i * 3 + 1], z = q.pos[i * 3 + 2];
    const nx = q.nor[i * 3], ny = q.nor[i * 3 + 1], nz = q.nor[i * 3 + 2];
    if (Math.abs(ny) > 0.7) {
      q.uv[i * 2] = x / scale;
      q.uv[i * 2 + 1] = z / scale;
    } else {
      const l = Math.hypot(nx, nz) || 1;
      q.uv[i * 2] = (x * nz - z * nx) / l / scale;
      q.uv[i * 2 + 1] = y / scale;
    }
  }
}

// ------------------------------------------------------------------ textures

const CN_SERIF = '"Songti SC","STSong","Noto Serif SC","SimSun",serif';
const EN_SERIF = 'Georgia,"Times New Roman",serif';
const EN_HAND = '"Chalkboard SE","Marker Felt","Comic Sans MS",sans-serif';

/** Paints low-frequency mottling onto a canvas cheaply: noise on a small canvas, drawn up with multiply. */
function mottle(g: CanvasRenderingContext2D, W: number, H: number, amt: number, cell: number, seed: number) {
  const w = Math.max(8, Math.ceil(W / cell)), h = Math.max(8, Math.ceil(H / cell));
  const { c, g: sg } = makeCanvas(w, h);
  const im = sg.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = Math.round(255 * (1 - amt + amt * fbm(x / 9 + seed, y / 9 + seed * 0.7, 4)));
      const i = (y * w + x) * 4;
      im.data[i] = v;
      im.data[i + 1] = v;
      im.data[i + 2] = Math.min(255, v + 3);
      im.data[i + 3] = 255;
    }
  sg.putImageData(im, 0, 0);
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.imageSmoothingEnabled = true;
  g.drawImage(c, 0, 0, W, H);
  g.restore();
}

/** A run-off streak: dark, narrow, fading downwards from (x, y). */
function drip(g: CanvasRenderingContext2D, x: number, y: number, w: number, len: number, a: number, col = '52,46,38') {
  const gr = g.createLinearGradient(0, y, 0, y + len);
  gr.addColorStop(0, `rgba(${col},${a})`);
  gr.addColorStop(0.35, `rgba(${col},${a * 0.6})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.fillRect(x, y, w, len);
}

/**
 * The plaster skin of the street faces, baked in path space (u = s / L, v = height / SKIN_H): off-white that
 * varies a little from floor to floor, mottled; soot and rain streaks hanging under every ledge, sill and the
 * parapet coping; a few patch repairs; hairline cracks. Normal and roughness maps from the same features.
 */
const SKIN_H = 14.5;
function skinTextures(L: number, wins: { s0: number; s1: number; y0: number; y1: number }[]) {
  const W = 2048, H = 1024;
  const X = (s: number) => (s / L) * W, Y = (y: number) => (1 - y / SKIN_H) * H;
  const { c, g } = makeCanvas(W, H);
  const { c: hc, g: hg } = makeCanvas(W, H);
  const { c: rc, g: rg } = makeCanvas(W, H);
  const r = rng(36);
  // floor-by-floor off-white (repainted at different times)
  const bands: [number, number, string][] = [
    [0, L1[1], '#eeece6'],
    [L1[1], L2[1], '#ecebe4'],
    [L2[1], L3[1], '#efeee9'],
    [L3[1], SKIN_H, '#e9e8e2'],
  ];
  for (const [y0, y1, col] of bands) {
    g.fillStyle = col;
    g.fillRect(0, Y(y1), W, Y(y0) - Y(y1));
  }
  hg.fillStyle = '#808080';
  hg.fillRect(0, 0, W, H);
  rg.fillStyle = '#d8d8d8';
  rg.fillRect(0, 0, W, H);
  mottle(g, W, H, 0.1, 6, 3);
  mottle(rg, W, H, 0.25, 5, 8);
  // plaster relief: fine trowel noise in the height map
  {
    const w = W / 4, h = H / 4;
    const { c: nc, g: ng } = makeCanvas(w, h);
    const im = ng.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const x = i % w, y = (i / w) | 0;
      const v = 128 + (fbm(x / 3.1, y / 3.1, 3) - 0.5) * 70 + (r() - 0.5) * 30;
      im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
      im.data[i * 4 + 3] = 255;
    }
    ng.putImageData(im, 0, 0);
    hg.drawImage(nc, 0, 0, W, H);
  }
  // patch repairs: slightly whiter, crisp edges (raised a touch in the height map)
  for (let k = 0; k < 14; k++) {
    const s = r() * L, y = 4 + r() * 8.5;
    const w = (0.5 + r() * 1.6) * (W / L), h = (0.3 + r() * 0.9) * (H / SKIN_H);
    g.fillStyle = `rgba(250,249,244,${0.45 + r() * 0.3})`;
    g.fillRect(X(s), Y(y), w, h);
    hg.fillStyle = 'rgba(150,150,150,0.8)';
    hg.fillRect(X(s), Y(y), w, h);
    rg.fillStyle = 'rgba(170,170,170,0.8)';
    rg.fillRect(X(s), Y(y), w, h);
  }
  // hairline cracks from window corners
  g.strokeStyle = 'rgba(90,84,74,0.35)';
  hg.strokeStyle = 'rgba(40,40,40,0.9)';
  for (const wdw of wins) {
    if (r() > 0.45) continue;
    for (const ctx of [g, hg]) {
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      let x = X(r() < 0.5 ? wdw.s0 : wdw.s1), y = Y(r() < 0.5 ? wdw.y0 : wdw.y1);
      ctx.moveTo(x, y);
      for (let i = 0; i < 6; i++) {
        x += (r() - 0.5) * 10;
        y += (r() < 0.5 ? -1 : 1) * (4 + r() * 8);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  // soot and rain run-off: under each ledge (all along), under each sill, from the parapet coping
  for (const [y0] of [L1, L2, L3]) {
    for (let x = 0; x < W; x += 2 + r() * 9) drip(g, x, Y(y0), 1 + r() * 4, (0.4 + r() * 1.5) * (H / SKIN_H), 0.05 + r() * 0.12);
    // a grey wash right under the soffit
    const gr = g.createLinearGradient(0, Y(y0), 0, Y(y0 - 0.5));
    gr.addColorStop(0, 'rgba(70,64,56,0.22)');
    gr.addColorStop(1, 'rgba(70,64,56,0)');
    g.fillStyle = gr;
    g.fillRect(0, Y(y0), W, Y(y0 - 0.5) - Y(y0));
  }
  for (const wdw of wins) {
    const x0 = X(wdw.s0) - 6, x1 = X(wdw.s1) + 6;
    for (let x = x0; x < x1; x += 3 + r() * 7) drip(g, x, Y(wdw.y0 - 0.1), 1.5 + r() * 3.5, (0.5 + r() * 1.3) * (H / SKIN_H), 0.08 + r() * 0.16);
  }
  for (let x = 0; x < W; x += 3 + r() * 10) drip(g, x, Y(PARAPET + 0.6), 1 + r() * 3, (0.3 + r() * 0.8) * (H / SKIN_H), 0.06 + r() * 0.1);
  // the streaks are a touch rougher and sunk in the height map
  rg.globalAlpha = 0.5;
  rg.drawImage(c, 0, 0);
  rg.globalAlpha = 1;
  const map = tex(c, true);
  const normalMap = tex(heightToNormal(hc, 1.6), false);
  const roughnessMap = tex(rc, false);
  map.wrapS = map.wrapT = normalMap.wrapS = normalMap.wrapT = roughnessMap.wrapS = roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, normalMap, roughnessMap };
}

/**
 * Tiling paint for the trims (uv in metres / 1.5): `red` is the gloss-red enamel of the ledges, frames and mast,
 * faded and chipped to the grey render on the edges; otherwise a white masonry paint with dirt.
 */
function paintTextures(red: boolean) {
  const S = 512;
  const { c, g } = makeCanvas(S, S);
  const { c: hc, g: hg } = makeCanvas(S, S);
  const { c: rc, g: rg } = makeCanvas(S, S);
  const r = rng(red ? 21 : 22);
  g.fillStyle = red ? '#b02634' : '#f2f1ec';
  g.fillRect(0, 0, S, S);
  hg.fillStyle = '#909090';
  hg.fillRect(0, 0, S, S);
  rg.fillStyle = red ? '#6a6a6a' : '#d4d4d4';
  rg.fillRect(0, 0, S, S);
  mottle(g, S, S, red ? 0.16 : 0.08, 4, red ? 5 : 9);
  if (red) {
    // sun-faded patches: pinker
    for (let k = 0; k < 20; k++) {
      g.fillStyle = `rgba(214,120,122,${0.08 + r() * 0.12})`;
      g.beginPath();
      g.ellipse(r() * S, r() * S, 20 + r() * 60, 8 + r() * 30, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  // chips: the grey render shows through, sunk in the height map, matt
  for (let k = 0; k < (red ? 90 : 40); k++) {
    const x = r() * S, y = r() * S, w = 2 + r() * (red ? 10 : 6), h = 1.5 + r() * 5;
    g.fillStyle = red ? `rgba(196,190,178,${0.7 + r() * 0.3})` : `rgba(150,144,134,${0.3 + r() * 0.3})`;
    g.fillRect(x, y, w, h);
    hg.fillStyle = '#505050';
    hg.fillRect(x, y, w, h);
    rg.fillStyle = '#f0f0f0';
    rg.fillRect(x, y, w, h);
  }
  // brush marks
  for (let y = 0; y < S; y += 2) {
    hg.fillStyle = `rgba(${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 255 : 0},0.04)`;
    hg.fillRect(0, y, S, 1);
  }
  streaks(g, S, [0, S * 0.5], 90, 6, red ? 0.12 : 0.08, red ? 4 : 6);
  return { map: tex(c, true), normalMap: tex(heightToNormal(hc, 2.2), false), roughnessMap: tex(rc, false) };
}

/** atlas regions (u0, v0, u1, v1) in the 1024 x 1024 detail atlas, v up (canvas rows flipped) */
const px = (x0: number, y0: number, x1: number, y1: number) => [x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024] as const;
const RG = {
  leaf: px(0, 0, 512, 384), // louvred shutter leaf (red stiles, white louvres) for leaves swung open
  room: px(512, 0, 1024, 384), // dim room behind an open window
  name: px(0, 384, 1024, 640), // 東亞
  date: px(0, 640, 512, 768), // 1939
  plant: px(512, 640, 768, 896), // leafy plant (alpha)
  menu: px(768, 640, 1024, 1024), // chalk menu board
  sign: px(0, 896, 768, 1024), // the signboard
};

/** Detail atlas: shutter leaves, the room behind open windows, the red lettering, plants, menu, signboard. */
function detailAtlas(sign: { cn?: string; en?: string; sub?: string }) {
  const S = 1024;
  const { c, g } = makeCanvas(S, S);
  const { c: hc, g: hg } = makeCanvas(S, S);
  const { c: rc, g: rg } = makeCanvas(S, S);
  hg.fillStyle = '#808080';
  hg.fillRect(0, 0, S, S);
  rg.fillStyle = '#a0a0a0';
  rg.fillRect(0, 0, S, S);
  const r = rng(1939);
  // 1. louvred leaf: red stiles and rails, white louvres with shadowed undersides
  {
    g.fillStyle = RED;
    g.fillRect(0, 0, 512, 384);
    hg.fillStyle = '#c0c0c0';
    hg.fillRect(0, 0, 512, 384);
    const pad = 26;
    for (let y = pad; y < 384 - pad; y += 14) {
      g.fillStyle = '#e8e6e0';
      g.fillRect(pad, y, 512 - pad * 2, 10);
      g.fillStyle = 'rgba(40,30,25,0.55)';
      g.fillRect(pad, y + 10, 512 - pad * 2, 4);
      const gr = hg.createLinearGradient(0, y, 0, y + 14);
      gr.addColorStop(0, '#d0d0d0');
      gr.addColorStop(0.7, '#808080');
      gr.addColorStop(1, '#303030');
      hg.fillStyle = gr;
      hg.fillRect(pad, y, 512 - pad * 2, 14);
    }
    g.fillStyle = RED;
    g.fillRect(250, 0, 12, 384);
  }
  // 2. room behind an open window: dark, a pale curtain to one side, a lamp
  {
    const gr = g.createLinearGradient(0, 0, 0, 384);
    gr.addColorStop(0, '#2a2420');
    gr.addColorStop(1, '#14110f');
    g.fillStyle = gr;
    g.fillRect(512, 0, 512, 384);
    g.fillStyle = 'rgba(228,220,204,0.6)';
    g.fillRect(530, 0, 90, 384);
    g.fillStyle = 'rgba(228,220,204,0.35)';
    g.fillRect(930, 0, 70, 384);
    const lg = g.createRadialGradient(780, 60, 4, 780, 60, 120);
    lg.addColorStop(0, 'rgba(255,214,160,0.6)');
    lg.addColorStop(1, 'rgba(255,214,160,0)');
    g.fillStyle = lg;
    g.fillRect(650, 0, 260, 200);
    rg.fillStyle = '#f0f0f0';
    rg.fillRect(512, 0, 512, 384);
  }
  const letters = (text: string[], xs: number[], x0: number, y0: number, w: number, h: number, font: string) => {
    g.clearRect(x0, y0, w, h);
    for (const ctx of [g, hg]) {
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ctx === g ? RED : '#d0d0d0';
      text.forEach((t, i) => ctx.fillText(t, x0 + w * xs[i], y0 + h / 2 + 6));
    }
    // chipped edges
    for (let k = 0; k < 60; k++) {
      g.clearRect(x0 + r() * w, y0 + r() * h, 2 + r() * 4, 1 + r() * 3);
    }
  };
  // 3. 東亞: read right to left, so 亞 is on the left as seen from the street
  letters(['亞', '東'], [0.3, 0.7], 0, 384, 1024, 256, `900 210px ${CN_SERIF}`);
  // 4. the date
  letters(['1 9 3 9'], [0.5], 0, 640, 512, 128, `bold 104px ${EN_SERIF}`);
  // 5. plant: a leafy palm in a cut-out
  {
    g.clearRect(512, 640, 256, 256);
    for (let k = 0; k < 26; k++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 2.4;
      const L0 = 70 + r() * 70;
      const bx = 640, by = 890;
      const ex = bx + Math.cos(a) * L0 * 1.1, ey = by + Math.sin(a) * L0 * 1.6;
      g.strokeStyle = '#3d5a2a';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo((bx + ex) / 2 + (r() - 0.5) * 30, (by + ey) / 2, ex, ey);
      g.stroke();
      for (let t = 0.3; t < 1; t += 0.08) {
        const lx = bx + (ex - bx) * t, ly = by + (ey - by) * t;
        g.fillStyle = r() < 0.5 ? '#4f7a35' : '#3f6a2c';
        g.beginPath();
        g.ellipse(lx, ly, 14 * (1.1 - t), 4, a + (r() < 0.5 ? 0.9 : -0.9), 0, Math.PI * 2);
        g.fill();
      }
    }
    rg.fillStyle = '#b0b0b0';
    rg.fillRect(512, 640, 256, 256);
  }
  // 6. chalk menu board in a timber frame
  {
    const x0 = 768, y0 = 640, w = 256, h = 384;
    g.fillStyle = '#6b4a2e';
    g.fillRect(x0, y0, w, h);
    g.fillStyle = '#25282a';
    g.fillRect(x0 + 14, y0 + 14, w - 28, h - 28);
    g.fillStyle = 'rgba(240,236,226,0.9)';
    g.textAlign = 'center';
    g.font = `bold 28px ${EN_HAND}`;
    g.fillText('TODAY', x0 + w / 2, y0 + 52);
    g.font = `20px ${EN_HAND}`;
    const items = ['Laksa  12', 'Chilli crab bun  9', 'Kopi-O  3', 'Teh tarik  3.5', 'Kaya toast  4', 'Tiger  9'];
    items.forEach((t, i) => g.fillText(t, x0 + w / 2, y0 + 100 + i * 40));
    g.font = `16px ${EN_HAND}`;
    g.fillText('rooftop open 5pm', x0 + w / 2, y0 + h - 34);
    hg.fillStyle = '#b0b0b0';
    hg.fillRect(x0, y0, w, 14);
    hg.fillRect(x0, y0 + h - 14, w, 14);
    rg.fillStyle = '#e8e8e8';
    rg.fillRect(x0 + 14, y0 + 14, w - 28, h - 28);
  }
  // 7. signboard: white board, red border and letters (from the shop record)
  {
    const x0 = 0, y0 = 896, w = 768, h = 128;
    g.fillStyle = '#f1f0eb';
    g.fillRect(x0, y0, w, h);
    g.strokeStyle = RED;
    g.lineWidth = 6;
    g.strokeRect(x0 + 8, y0 + 8, w - 16, h - 16);
    g.fillStyle = RED;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const line = [sign.cn, sign.en].filter(Boolean).join('  ');
    g.font = `bold 54px ${CN_SERIF}`;
    g.fillText(line, x0 + w / 2, y0 + (sign.sub ? 50 : 64), w * 0.9);
    if (sign.sub) {
      g.font = `26px ${EN_SERIF}`;
      g.fillText(sign.sub, x0 + w / 2, y0 + 98, w * 0.8);
    }
    hg.fillStyle = '#b0b0b0';
    hg.font = `bold 54px ${CN_SERIF}`;
    hg.textAlign = 'center';
    hg.textBaseline = 'middle';
    hg.fillText(line, x0 + w / 2, y0 + (sign.sub ? 50 : 64), w * 0.9);
    rg.fillStyle = '#707070';
    rg.fillRect(x0, y0, w, h);
  }
  return { map: tex(c, true, false), normalMap: tex(heightToNormal(hc, 3), false, false), roughnessMap: tex(rc, false, false) };
}

/** Five-foot way tiles: 0.3 m grey-blue squares (uv in metres / 1.2), grimier towards the street. */
function tileTextures() {
  const S = 512, n = 4;
  const { c, g } = makeCanvas(S, S);
  const { c: hc, g: hg } = makeCanvas(S, S);
  const { c: rc, g: rg } = makeCanvas(S, S);
  const r = rng(5);
  const t = S / n;
  g.fillStyle = '#5f615d';
  g.fillRect(0, 0, S, S);
  hg.fillStyle = '#303030';
  hg.fillRect(0, 0, S, S);
  rg.fillStyle = '#e8e8e8';
  rg.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = 170 + Math.floor(r() * 22);
      g.fillStyle = `rgb(${v - 6},${v},${v + 2})`;
      g.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
      hg.fillStyle = '#a0a0a0';
      hg.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
      rg.fillStyle = `rgb(${110 + r() * 50},0,0)`;
      rg.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
      if (r() < 0.2) {
        // a cracked tile
        g.strokeStyle = 'rgba(60,60,58,0.6)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(i * t + 3 + r() * t, j * t + 3);
        g.lineTo(i * t + 3 + r() * t, j * t + t - 3);
        g.stroke();
      }
    }
  mottle(g, S, S, 0.2, 8, 3);
  return { map: tex(c, true), normalMap: tex(heightToNormal(hc, 2), false), roughnessMap: tex(rc, false) };
}

/**
 * The room behind the restaurant front, for the interior-mapped front plane: `back` is the back wall
 * (cream plaster over a timber dado, a bar with bottle shelves, framed prints, wall lamps) and `mid` the
 * furniture in a cut-out layer (timber tables and bistro chairs, bar stools, a few plants).
 */
function roomTextures(len: number) {
  const W = 2048, H = 256;
  const RH = ROOM_H;
  const sx = W / len, sy = H / RH;
  const Y = (y: number) => H - y * sy;
  const r = rng(36);
  const back = makeCanvas(W, H);
  {
    const g = back.g;
    g.fillStyle = '#d9cdb5';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#6a4329';
    g.fillRect(0, Y(1.05), W, Y(0) - Y(1.05));
    g.fillStyle = '#4c2f1d';
    g.fillRect(0, Y(1.08), W, 4);
    let x = 0;
    while (x < W) {
      const w = sx * (1.4 + r() * 2.2);
      const k = r();
      if (k < 0.3) {
        // bar: bottle shelves over a counter
        g.fillStyle = '#3a2618';
        g.fillRect(x, Y(2.6), w, Y(1.3) - Y(2.6));
        for (let sh = 1.55; sh < 2.5; sh += 0.33) {
          g.fillStyle = '#6b4a30';
          g.fillRect(x, Y(sh), w, 3);
          for (let bx = x + 3; bx < x + w - 6; bx += 6 + r() * 5) {
            g.fillStyle = ['#2f5d3a', '#7a4a1e', '#c9b46a', '#3a3a5a', '#b0352e'][Math.floor(r() * 5)];
            g.fillRect(bx, Y(sh + 0.22 + r() * 0.06), 4, Y(sh) - Y(sh + 0.25));
          }
        }
      } else if (k < 0.65) {
        // framed print
        const fw = sx * (0.4 + r() * 0.4), fh = sy * (0.45 + r() * 0.3);
        const fx = x + (w - fw) / 2, fy = Y(1.9) - fh / 2;
        g.fillStyle = '#2a1f18';
        g.fillRect(fx - 3, fy - 3, fw + 6, fh + 6);
        g.fillStyle = ['#c46b4a', '#7d9a8c', '#d8b765', '#8a6c9a'][Math.floor(r() * 4)];
        g.fillRect(fx, fy, fw, fh);
      } else {
        // doorway to the kitchen
        g.fillStyle = '#1a1512';
        g.fillRect(x + w * 0.3, Y(2.2), sx * 0.9, Y(0) - Y(2.2));
      }
      // wall lamp glow
      const lg = g.createRadialGradient(x + w / 2, Y(2.4), 2, x + w / 2, Y(2.4), sx * 0.7);
      lg.addColorStop(0, 'rgba(255,220,170,0.9)');
      lg.addColorStop(1, 'rgba(255,200,140,0)');
      g.fillStyle = lg;
      g.fillRect(x, Y(3.2), w, Y(1.4) - Y(3.2));
      x += w;
    }
  }
  const mid = makeCanvas(W, H);
  {
    const g = mid.g;
    g.clearRect(0, 0, W, H);
    for (let x = sx * 0.3; x < W - sx * 0.8; x += sx * (1.2 + r() * 0.6)) {
      const tw = sx * 0.7;
      // table: timber top, pedestal
      g.fillStyle = '#5a3820';
      g.fillRect(x, Y(0.76), tw, 8);
      g.fillStyle = '#2e1f14';
      g.fillRect(x + tw / 2 - 3, Y(0.76), 6, Y(0) - Y(0.76));
      g.fillRect(x + tw / 2 - 18, Y(0.04), 36, 4);
      // bistro chairs either side
      g.fillStyle = '#7a4e2c';
      for (const [cx, dir] of [[x - sx * 0.22, -1], [x + tw + sx * 0.06, 1]] as [number, number][]) {
        g.fillRect(cx, Y(0.46), sx * 0.16, 5);
        const backX = dir < 0 ? cx : cx + sx * 0.16 - 4;
        g.fillRect(backX, Y(0.92), 4, Y(0) - Y(0.92));
        g.fillRect(dir < 0 ? cx + sx * 0.16 - 3 : cx, Y(0.46), 3, Y(0) - Y(0.46));
      }
      // something on the table
      if (r() < 0.6) {
        g.fillStyle = r() < 0.5 ? '#efe9dc' : '#c58a3a';
        g.fillRect(x + tw * 0.3, Y(0.86), 8, Y(0.76) - Y(0.86));
      }
    }
  }
  return { back: tex(back.c, true), mid: tex(mid.c, true) };
}

const ROOM_H = 3.4;
const ROOM_D = 5.0;

/**
 * The restaurant seen through its front: an interior-mapped room (back wall, floor, ceiling with pendant
 * lamps, a furniture layer) drawn on the front plane. uv = (metres to the viewer's right, metres above the floor).
 */
function roomMaterial(len: number, back: THREE.Texture, mid: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1, metalness: 0, envMapIntensity: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rBack = { value: back };
    sh.uniforms.rMid = { value: mid };
    sh.uniforms.rNight = FACADE_NIGHT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRW;\nvarying vec3 vRN;\nvarying vec2 vRUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRN = normalize(mat3(modelMatrix) * objectNormal);\nvRUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRW;
varying vec3 vRN;
varying vec2 vRUv;
uniform sampler2D rBack;
uniform sampler2D rMid;
uniform float rNight;
float rHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 N = normalize(vec3(vRN.x, 0.0, vRN.z));
  vec3 R = vec3(N.z, 0.0, -N.x);
  vec3 V = normalize(vRW - cameraPosition);
  vec3 d = vec3(dot(V, R), V.y, dot(V, -N));
  d.z = max(d.z, 0.03);
  vec3 p = vec3(vRUv, 0.0);
  float H = ${ROOM_H.toFixed(2)}, D = ${ROOM_D.toFixed(2)}, LEN = ${len.toFixed(2)};
  float ty = d.y > 0.0 ? (H - p.y) / d.y : (0.0 - p.y) / min(d.y, -1e-4);
  float tz = D / d.z;
  float t = min(ty, tz);
  vec3 h = p + d * t;
  vec3 col;
  if (t == tz) col = texture2D(rBack, vec2(h.x / LEN, clamp(h.y / H, 0.01, 0.99))).rgb;
  else if (d.y < 0.0) {
    // terrazzo-grey and terracotta tiles
    vec2 f = floor(h.xz / 0.3);
    col = mix(vec3(0.55, 0.36, 0.27), vec3(0.5, 0.33, 0.25), mod(f.x + f.y, 2.0)) * (0.9 + 0.1 * rHash(f));
  } else {
    // timber-boarded ceiling with pendant lamps on a 1.6 m grid
    col = vec3(0.32, 0.22, 0.15) * (0.92 + 0.08 * step(0.5, fract(h.x / 0.15)));
    vec2 lp = vec2(fract(h.x / 1.6) - 0.5, h.z - 1.3);
    vec2 lp2 = vec2(fract(h.x / 1.6) - 0.5, h.z - 3.3);
    float lamp = exp(-dot(lp, lp) * 60.0) + exp(-dot(lp2, lp2) * 60.0);
    col += vec3(1.0, 0.8, 0.55) * lamp * 3.0;
  }
  // light falls off into the room; a warm pool under each pendant on the floor
  float fall = mix(1.0, 0.55, clamp(h.z / D, 0.0, 1.0));
  if (d.y < 0.0 && t != tz) {
    vec2 q = vec2(fract(h.x / 1.6) - 0.5, min(abs(h.z - 1.3), abs(h.z - 3.3)) / 1.6);
    fall *= 0.75 + 0.5 * exp(-dot(q, q) * 8.0);
  }
  // furniture layers at 1.4 m and 3.2 m in
  for (int k = 0; k < 2; k++) {
    float zm = k == 0 ? 1.4 : 3.2;
    float tm = zm / d.z;
    if (tm < t) {
      vec3 hm = p + d * tm;
      if (hm.y > 0.0 && hm.y < H) {
        vec4 mc = texture2D(rMid, vec2(hm.x / LEN + float(k) * 0.37, clamp(hm.y / H, 0.01, 0.99)));
        if (mc.a > 0.5) { col = mc.rgb; fall = k == 0 ? 0.95 : 0.75; t = tm; }
      }
    }
  }
  totalEmissiveRadiance = col * fall * vec3(1.0, 0.92, 0.82) * mix(0.55, 1.15, rNight);
}`
      );
  };
  m.customProgramCacheKey = () => `ksRoom_${len.toFixed(2)}`;
  return m;
}

// ------------------------------------------------------------------ build

export interface WedgeResult {
  group: THREE.Group;
  /** collision: the ground floor behind the five-foot way, plus one square per column */
  colliders: Ring[];
  /** draw calls and triangles (for the budget log) */
  stats: { draws: number; tris: number };
}

const REV = 0.18; // window reveal depth
const FB = 0.07; // window frame bar
const TRANS = 2.75; // restaurant front: top of the doors / foot of the transom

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
  const sIn0 = Math.max(0.05, (hitA[0] - inA.x) * dA[0] + (hitA[1] - inA.z) * dA[1]);
  const sIn1 = Math.min(L - 0.05, L + (hitB[0] - inB.x) * dB[0] + (hitB[1] - inB.z) * dB[1]);

  const skin = new Soup(); // street-face plaster, baked in path space
  const white = new Soup(); // white-painted trims (vertex-tinted): ledge tops and soffits, columns, louvres, party walls, roof
  const red = new Soup(); // red enamel: ledge edges, frames, caps, coping, mast, the restaurant's timber
  const det = new Soup(); // detail atlas: shutter leaves, rooms behind open windows, lettering, plants, menu, sign
  const glassUp = new Soup(); // upper-floor window glass
  const glassFront = new Soup(); // the restaurant's glazed doors
  const floor = new Soup(); // five-foot way tiles
  const room = new Soup(); // interior-mapped restaurant front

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
    if (s1 - s0 < 1e-4) return;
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
  /** the street-face skin: like ribbon, uv = (s / L, y / SKIN_H) */
  const skinRibbon = (s0: number, s1: number, y0: number, y1: number, o = 0) => {
    if (s1 - s0 < 1e-4) return;
    const ss = path.samples(s0, s1);
    for (let i = 0; i < ss.length - 1; i++) {
      const a = ss[i], b = ss[i + 1];
      skin.quad(V(a, y0, o, out(a), a / L, y0 / SKIN_H), V(a, y1, o, out(a), a / L, y1 / SKIN_H), V(b, y1, o, out(b), b / L, y1 / SKIN_H), V(b, y0, o, out(b), b / L, y0 / SKIN_H));
    }
  };
  /** horizontal ribbon between offsets o0 and o1 at height y, facing up or down */
  const flat = (q: Soup, s0: number, s1: number, o0: number, o1: number, y: number, up: boolean, uvm = 1) => {
    if (s1 - s0 < 1e-4) return;
    const ss = path.samples(s0, s1);
    const nrm: [number, number, number] = [0, up ? 1 : -1, 0];
    const P = (s: number, o: number) => {
      const p = path.at(s, o);
      return q === skin ? [p.x, y, p.z, nrm[0], nrm[1], nrm[2], s / L, y / SKIN_H] : [p.x, y, p.z, nrm[0], nrm[1], nrm[2], p.x / uvm, p.z / uvm];
    };
    for (let i = 0; i < ss.length - 1; i++) {
      const a = ss[i], b = ss[i + 1];
      q.quad(P(a, o0), P(a, o1), P(b, o1), P(b, o0));
    }
  };
  /** face across the path at s, facing -tangent (towardsStart) or +tangent */
  const cap = (q: Soup, s: number, y0: number, y1: number, o0: number, o1: number, towardsStart: boolean) => {
    const t = path.tangent(s);
    const k = towardsStart ? -1 : 1;
    const nrm: [number, number, number] = [t[0] * k, 0, t[1] * k];
    const u = s / L;
    q.quad(V(s, y0, o0, nrm, u, y0 / SKIN_H), V(s, y1, o0, nrm, u, y1 / SKIN_H), V(s, y1, o1, nrm, u + 0.002, y1 / SKIN_H), V(s, y0, o1, nrm, u + 0.002, y0 / SKIN_H));
  };
  /**
   * box on the path: s0..s1 along, y0..y1 up, o0..o1 out. `back` adds the back face; `hide` drops faces that
   * butt against something: 'v' = top and bottom (a post between rails), 'h' = the two ends (a rail between posts)
   */
  const box = (q: Soup, s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, back = false, hide: '' | 'v' | 'h' = '') => {
    ribbon(q, s0, s1, y0, y1, o1, 1);
    if (back) ribbon(q, s0, s1, y0, y1, o0, -1);
    if (hide !== 'h') {
      cap(q, s0, y0, y1, o0, o1, true);
      cap(q, s1, y0, y1, o0, o1, false);
    }
    if (hide !== 'v') {
      flat(q, s0, s1, o0, o1, y1, true);
      flat(q, s0, s1, o0, o1, y0, false);
    }
  };

  // ---------------------------------------------------------------- the window plan
  interface Win { s: number; ww: number; w: number[]; v: number[]; open: boolean }
  const wins: Win[] = [];
  {
    const winS: number[] = [];
    for (let s = 2.4; s < path.a0 - 1.0; s += 3.9) winS.push(s);
    winS.push(path.a0 + 0.9, sMid, path.a1 - 0.9);
    for (let s = path.a1 + 2.0; s < L - 1.4; s += 3.6) winS.push(s);
    const rw = rng(77);
    for (const [w, v, fl] of [[W2, V2, 2], [W3, V3, 3]] as [number[], number[], number][]) {
      for (const s of winS) {
        const onNose = s > path.a0 && s < path.a1;
        const mid = Math.abs(s - sMid) < 0.1;
        const ww = onNose && !mid ? 1.25 : 1.6;
        // open leaves fold back against the wall, so only where there is room: the middle of the nose on
        // floor 2 (as photographed) and some of the straight runs
        const open = onNose ? fl === 2 && mid : rw() < (fl === 2 ? 0.4 : 0.15);
        wins.push({ s, ww, w, v, open });
      }
    }
  }

  // ---------------------------------------------------------------- ground floor
  floor.color('#ffffff');
  flat(floor, sIn0, sIn1, -FFW, 0.12, SLAB, true, 1.2);
  white.color('#8f8b83');
  ribbon(white, 0, L, 0, SLAB, 0.12);
  white.color(SOFFIT);
  flat(white, sIn0, sIn1, -FFW, 0, CEIL, false);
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
    // grimy tiled base, a splash-darkened foot to the shaft, white shaft, red cap with a moulded neck
    white.color('#6f6c66');
    box(white, s - 0.26, s + 0.26, SLAB, SLAB + 0.32, -0.52, 0.02, true);
    white.color('#cfcbc1');
    box(white, s - 0.21, s + 0.21, SLAB + 0.32, SLAB + 0.9, -0.46, -0.04, true);
    white.color(WHITE);
    box(white, s - 0.21, s + 0.21, SLAB + 0.9, CEIL - 0.5, -0.46, -0.04, true);
    box(red, s - 0.23, s + 0.23, CEIL - 0.5, CEIL - 0.42, -0.48, -0.02, true);
    box(red, s - 0.26, s + 0.26, CEIL - 0.42, CEIL, -0.52, 0.02, true);
    const a = path.at(s - 0.25, -0.5), b = path.at(s + 0.25, -0.5), c = path.at(s + 0.25, 0), d = path.at(s - 0.25, 0);
    colliders.push([[a.x, a.z], [b.x, b.z], [c.x, c.z], [d.x, d.z]]);
  }

  // ---------------------------------------------------------------- street-face skin with window openings
  {
    const rows: [number, number][] = [[W2[0], V2[1]], [W3[0], V3[1]]];
    const cuts = [CEIL, W2[0], V2[1], W3[0], V3[1], PARAPET];
    for (let i = 0; i < cuts.length - 1; i++) {
      const y0 = cuts[i], y1 = cuts[i + 1];
      const row = rows.find(([a]) => a === y0);
      if (!row) {
        skinRibbon(0, L, y0, y1);
        continue;
      }
      const holes = wins.filter((w) => w.w[0] === y0).map((w) => [w.s - w.ww / 2, w.s + w.ww / 2]).sort((a, b) => a[0] - b[0]);
      let s = 0;
      for (const [h0, h1] of holes) {
        skinRibbon(s, h0, y0, y1);
        s = h1;
      }
      skinRibbon(s, L, y0, y1);
    }
  }
  // party walls, full height
  for (let i = 0; i < party.length - 1; i++) {
    const [ax, az] = party[i], [bx, bz] = party[i + 1];
    let nx = bz - az, nz = -(bx - ax);
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    if (((ax + bx) / 2 - CENTRE[0]) * nx + ((az + bz) / 2 - CENTRE[1]) * nz < 0) { nx = -nx; nz = -nz; }
    white.color('#cdc9bf');
    white.quad([ax, 0, az, nx, 0, nz, 0, 0], [ax, 1.2, az, nx, 0, nz, 0, 1], [bx, 1.2, bz, nx, 0, nz, 1, 1], [bx, 0, bz, nx, 0, nz, 1, 0]);
    white.color('#dedad1');
    white.quad([ax, 1.2, az, nx, 0, nz, 0, 0], [ax, PARAPET, az, nx, 0, nz, 0, 1], [bx, PARAPET, bz, nx, 0, nz, 1, 1], [bx, 1.2, bz, nx, 0, nz, 1, 0]);
  }

  // ---------------------------------------------------------------- windows: reveals, frames, glass, louvres, vents
  const leafAt = (s0: number, s1: number, y0: number, y1: number) => {
    // a louvred leaf swung open flat against the wall: red edges (box) with the louvre face on it
    box(red, s0, s1, y0, y1, 0.0, 0.04);
    ribbon(det, s0 + 0.01, s1 - 0.01, y0 + 0.01, y1 - 0.01, 0.042, 1, RG.leaf);
  };
  for (const wdw of wins) {
    const s0 = wdw.s - wdw.ww / 2, s1 = wdw.s + wdw.ww / 2;
    const [y0, wTop] = wdw.w, [vBot, y1] = wdw.v;
    // reveals (skin): jambs facing into the opening, head soffit, sill
    cap(skin, s0, y0, y1, -REV, 0, false);
    cap(skin, s1, y0, y1, -REV, 0, true);
    flat(skin, s0, s1, -REV, 0, y1, false);
    flat(skin, s0, s1, -REV, 0, y0, true);
    // projecting sill, white, with a drip edge
    white.color(WHITE);
    box(white, s0 - 0.08, s1 + 0.08, y0 - 0.1, y0 - 0.01, 0, 0.1);
    // frame: jambs, head, sill rail, transom under the vent
    const fo0 = -REV, fo1 = -REV + 0.07;
    box(red, s0, s0 + FB, y0, y1, fo0, fo1, false, 'v');
    box(red, s1 - FB, s1, y0, y1, fo0, fo1, false, 'v');
    box(red, s0 + FB, s1 - FB, y1 - FB, y1, fo0, fo1, false, 'h');
    box(red, s0 + FB, s1 - FB, y0, y0 + FB, fo0, fo1, false, 'h');
    box(red, s0 + FB, s1 - FB, wTop, vBot, fo0, fo1, false, 'h');
    // vent: red slats sloping out over a dark slot
    white.color('#1f1a17');
    ribbon(white, s0, s1, vBot, y1, -REV - 0.05);
    for (let y = vBot + 0.03; y < y1 - FB - 0.02; y += 0.075) {
      const a = path.at(s0 + FB, -REV - 0.03), b = path.at(s1 - FB, -REV - 0.03);
      const c = path.at(s1 - FB, -REV + 0.05), d = path.at(s0 + FB, -REV + 0.05);
      const nn = out(wdw.s);
      const N = [nn[0] * 0.6, 0.8, nn[2] * 0.6];
      red.quad([a.x, y + 0.06, a.z, ...N, 0, 0], [b.x, y + 0.06, b.z, ...N, 1, 0], [c.x, y, c.z, ...N, 1, 1], [d.x, y, d.z, ...N, 0, 1]);
    }
    const inner0 = s0 + FB, inner1 = s1 - FB, ih0 = y0 + FB, ih1 = wTop;
    if (wdw.open) {
      // leaves swung out flat against the wall either side; the room shows through the casement
      const lw = wdw.ww / 2;
      leafAt(s0 - lw - 0.06, s0 - 0.06, y0 + 0.02, wTop);
      leafAt(s1 + 0.06, s1 + lw + 0.06, y0 + 0.02, wTop);
      ribbon(det, inner0, inner1, ih0, ih1, -REV - 0.08, 1, RG.room);
      // glazed casements opened inwards: thin glass at the jambs, a centre mullion
      box(red, wdw.s - 0.025, wdw.s + 0.025, ih0, ih1, fo0, fo1, false, 'v');
      ribbon(glassUp, inner0, inner0 + 0.3, ih0 + (ih1 - ih0) * 0.62, ih1, -REV - 0.02);
      ribbon(glassUp, inner1 - 0.3, inner1, ih0 + (ih1 - ih0) * 0.62, ih1, -REV - 0.02);
      continue;
    }
    // closed: three leaves; glass over the top third, timber louvres below
    const rail = ih0 + (ih1 - ih0) * 0.64;
    for (let k = 1; k < 3; k++) {
      const m = inner0 + ((inner1 - inner0) * k) / 3;
      box(red, m - 0.025, m + 0.025, ih0, ih1, fo0, fo1, false, 'v');
    }
    box(red, inner0, inner1, rail - 0.025, rail + 0.025, fo0, fo1 - 0.01, false, 'h');
    ribbon(glassUp, inner0, inner1, rail, ih1, -REV - 0.01);
    // glazing bars: a cross in each pane
    for (let k = 0; k < 3; k++) {
      const a = inner0 + ((inner1 - inner0) * k) / 3, b = inner0 + ((inner1 - inner0) * (k + 1)) / 3;
      ribbon(red, (a + b) / 2 - 0.012, (a + b) / 2 + 0.012, rail, ih1, -REV + 0.015);
      ribbon(red, a, b, (rail + ih1) / 2 - 0.012, (rail + ih1) / 2 + 0.012, -REV + 0.015);
    }
    // louvres: white slats sloping out, over a dark back
    white.color('#2a2420');
    ribbon(white, inner0, inner1, ih0, rail, -REV - 0.06);
    white.color('#ebe9e3');
    for (let y = ih0 + 0.02; y < rail - 0.06; y += 0.085) {
      const a = path.at(inner0, -REV - 0.035), b = path.at(inner1, -REV - 0.035);
      const c = path.at(inner1, -REV + 0.035), d = path.at(inner0, -REV + 0.035);
      const nn = out(wdw.s);
      const N = [nn[0] * 0.55, 0.83, nn[2] * 0.55];
      white.quad([a.x, y + 0.065, a.z, ...N, 0, 0], [b.x, y + 0.065, b.z, ...N, 1, 0], [c.x, y, c.z, ...N, 1, 1], [d.x, y, d.z, ...N, 0, 1]);
    }
  }

  // ---------------------------------------------------------------- ledges, pilasters, parapet
  for (const [y0, y1, pr] of [L1, L2, L3]) {
    white.color(WHITE);
    flat(white, 0, L, 0, pr, y1, true);
    flat(white, 0, L, 0, pr, y0, false);
    ribbon(red, 0, L, y0, y1, pr);
    cap(red, 0, y0, y1, 0, pr, true);
    cap(red, L, y0, y1, 0, pr, false);
  }
  for (const [s0, s1] of [[0.0, 0.9], [L - 0.9, L]]) {
    white.color(WHITE);
    ribbon(white, s0 + 0.1, s1 - 0.1, BAND_TOP, PARAPET + 0.25, 0.12);
    ribbon(red, s0, s0 + 0.1, BAND_TOP, PARAPET + 0.25, 0.12);
    ribbon(red, s1 - 0.1, s1, BAND_TOP, PARAPET + 0.25, 0.12);
    cap(red, s0, BAND_TOP, PARAPET + 0.25, 0, 0.12, true);
    cap(red, s1, BAND_TOP, PARAPET + 0.25, 0, 0.12, false);
  }
  const STEPS: [number, number][] = [[3.9, 12.8], [2.7, 13.3], [1.5, 13.9]];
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
      skinRibbon(a, b, PARAPET, h - 0.1);
      white.color('#dcd8ce');
      ribbon(white, a, b, L3[1], h, -0.25, -1);
      ribbon(red, a, b, h - 0.1, h, 0.02);
      flat(red, a, b, -0.25, 0.02, h, true);
    }
    for (const [hw, t] of STEPS) {
      const below = topAt(sMid + hw + 0.01);
      cap(red, sMid - hw, below, t, -0.25, 0.02, true);
      cap(red, sMid + hw, below, t, -0.25, 0.02, false);
    }
    for (const [hw, t] of STEPS) ribbon(red, sMid - hw + 0.1, sMid + hw - 0.1, t - 0.5, t - 0.42, 0.015);
    const m = path.at(sMid, -0.3);
    const top = STEPS[STEPS.length - 1][1];
    lathe(red, m.x, m.z, [[0.26, top], [0.26, top + 0.55], [0.12, top + 0.6], [0.07, top + 3.2], [0.0, top + 3.3]], 10);
  }
  // roof slab and the rooftop bar's planters
  {
    const inner: Ring = [];
    for (const s of path.samples(0, L)) {
      const p = path.at(s, -0.25);
      inner.push([p.x, p.z]);
    }
    for (let i = 1; i < party.length - 1; i++) inner.push(party[i]);
    const tris = THREE.ShapeUtils.triangulateShape(inner.map(([x, z]) => new THREE.Vector2(x, z)), []);
    white.color(ROOF);
    for (const [a, b, c] of tris) {
      const pa = inner[a], pb = inner[b], pc = inner[c];
      const cross = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]);
      const tri = cross < 0 ? [pa, pb, pc] : [pa, pc, pb];
      for (const p of tri) white.vert(p[0], L3[1], p[1], 0, 1, 0, 0, 0);
    }
    white.color('#4d6b3a');
    for (let s = 2; s < L - 2; s += 3.2) {
      if (Math.abs(s - sMid) < 2.2) continue;
      box(white, s - 0.7, s + 0.7, L3[1], L3[1] + 0.75 + (s % 2) * 0.3, -1.1, -0.4, true);
    }
  }
  // lettering
  ribbon(det, sMid - 1.9, sMid + 1.9, 4.05, 5.05, 0.025, 1, RG.name);
  ribbon(det, sMid - 0.85, sMid + 0.85, STEPS[1][1] + 0.08, STEPS[1][1] + 0.5, 0.025, 1, RG.date);

  // ---------------------------------------------------------------- the restaurant front under the arcade
  const recI = SHOPS.findIndex((e) => e.real && e.en === 'SAM KOK LAU');
  const recE = recI >= 0 ? SHOPS[recI] : null;
  const signMid = Math.min(L - 2.4, path.a1 + (L - path.a1) * 0.5);
  // The whole ground floor behind the arcade is one real room (shopRooms/wedgeRoom.ts) cut to this ring: seen from
  // both streets, so no mapped plane is drawn anywhere and every bay on the Keong Saik side stands open.
  let realA = Infinity, realB = -Infinity;
  if (recE) {
    const rm0: Ring = [hitA];
    for (const s of path.samples(sIn0, sIn1)) {
      const q = path.at(s, -FFW);
      rm0.push([q.x, q.z]);
    }
    rm0.push(hitB);
    for (let i = 1; i < party.length - 1; i++) rm0.push(party[i]);
    const depthAt = (s: number) => {
      const q = path.at(s, -FFW - 0.05);
      let best = 0;
      for (let i = 0, j = rm0.length - 1; i < rm0.length; j = i++) {
        const [ax, az] = rm0[j], [bx, bz] = rm0[i];
        const ex = bx - ax, ez = bz - az, dx = -q.nx, dz = -q.nz;
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - q.x) * ez - (az - q.z) * ex) / den, u = ((ax - q.x) * dz - (az - q.z) * dx) / den;
        if (t > 0.05 && u >= 0 && u <= 1) best = Math.max(best, t);
      }
      return best;
    };
    // one room for the whole ground floor, cut to the ring: its frame is the Keong Saik straight
    const a = path.a1 + 0.05, b = sIn1 - 0.06;
    const pa = path.at(a, -FFW), pb = path.at(b, -FFW);
    const pA: [number, number] = [pa.x, pa.z], pB: [number, number] = [pb.x, pb.z];
    const lr = (pB[0] - pA[0]) * -pa.nz + (pB[1] - pA[1]) * pa.nx >= 0;
    let deep = 0;
    for (let s = path.a1 + 0.5; s < sIn1; s += 0.5) deep = Math.max(deep, depthAt(s));
    // the ring pulled in a hand's width from the door line, so floor and tables stay behind the timber posts
    const wallFrom = rm0.length - (party.length - 2);
    const id = reportShopOpening({
      p0: lr ? pA : pB, p1: lr ? pB : pA, u0: lr ? pA : pB, u1: lr ? pB : pA, nx: pa.nx, nz: pa.nz, floorY: SLAB, topY: TRANS,
      kind: 'open', walkway: FFW, front: 'wedge', trade: recE.kind ?? 'restaurant', sign: SHOP_SIGNS.length, en: recE.en, cn: recE.cn,
      bg: recE.bg ?? '#efeeea', fg: recE.fg ?? '#a8283a', seed: 771, ring: rm0, fixedDepth: Math.max(3, deep), shape: rm0, shapeWall: wallFrom, pinned: true,
    });
    if (id >= 0) {
      realA = -Infinity;
      realB = Infinity;
    }
  }
  {
    const F = -FFW;
    // interior-mapped room behind the doors: uv = metres to the viewer's right, metres above the floor
    const ss = realB === Infinity ? [] : path.samples(sIn0, sIn1);
    const ux = (s: number) => (right ? s - sIn0 : sIn1 - s);
    for (let i = 0; i < ss.length - 1; i++) {
      const a = ss[i], b = ss[i + 1];
      room.quad(V(a, SLAB, F - 0.04, out(a), ux(a), 0), V(a, TRANS, F - 0.04, out(a), ux(a), TRANS - SLAB), V(b, TRANS, F - 0.04, out(b), ux(b), TRANS - SLAB), V(b, SLAB, F - 0.04, out(b), ux(b), 0));
    }
    // transom: beam, red louvres over a dark slot, up to the arcade ceiling
    box(red, sIn0, sIn1, TRANS, TRANS + 0.12, F - 0.06, F + 0.06);
    white.color('#1f1a17');
    ribbon(white, sIn0, sIn1, TRANS + 0.12, CEIL, F - 0.1);
    for (let y = TRANS + 0.16; y < CEIL - 0.06; y += 0.09) {
      const ss2 = path.samples(sIn0, sIn1);
      for (let i = 0; i < ss2.length - 1; i++) {
        const a0 = path.at(ss2[i], F - 0.08), b0 = path.at(ss2[i + 1], F - 0.08), a1 = path.at(ss2[i], F + 0.0), b1 = path.at(ss2[i + 1], F + 0.0);
        const N = [a0.nx * 0.6, 0.8, a0.nz * 0.6];
        red.quad([a0.x, y + 0.07, a0.z, ...N, 0, 0], [b0.x, y + 0.07, b0.z, ...N, 1, 0], [b1.x, y, b1.z, ...N, 1, 1], [a1.x, y, a1.z, ...N, 0, 1]);
      }
    }
    // bays between timber posts: most are open (doors folded back), the rest glazed
    const bayN = Math.max(1, Math.round((sIn1 - sIn0) / 1.55));
    const bw = (sIn1 - sIn0) / bayN;
    const rb = rng(14);
    for (let k = 0; k <= bayN; k++) {
      const s = sIn0 + k * bw;
      box(red, Math.max(sIn0, s - 0.06), Math.min(sIn1, s + 0.06), SLAB, TRANS, F - 0.06, F + 0.06, false, 'v');
    }
    for (let k = 0; k < bayN; k++) {
      const a = sIn0 + k * bw + 0.06, b = sIn0 + (k + 1) * bw - 0.06;
      // in front of the real room every bay stands open (the draw is still taken, so the other bays keep their pattern)
      if (rb() < 0.6 || (a >= realA && b <= realB)) {
        // folded leaves stacked against the post: three thin glazed panels standing out from the line
        for (let j = 0; j < 3; j++) box(red, a + j * 0.05, a + j * 0.05 + 0.04, SLAB + 0.02, TRANS - 0.02, F - 0.02, F + 0.32, false, 'v');
      } else {
        // closed glazed leaves: glass with a timber mid-rail and kick plate
        ribbon(glassFront, a, b, SLAB + 0.25, TRANS, F + 0.0);
        box(red, a, b, SLAB, SLAB + 0.25, F - 0.03, F + 0.03, false, 'h');
        box(red, a, b, 1.05, 1.11, F - 0.02, F + 0.03, false, 'h');
        box(red, (a + b) / 2 - 0.03, (a + b) / 2 + 0.03, SLAB + 0.25, TRANS, F - 0.02, F + 0.03, false, 'v');
      }
    }
    // the signboard over the Keong Saik Rd bays (from the shop record)
    if (recE) {
      box(red, signMid - 2.15, signMid + 2.15, 2.95, 3.6, F + 0.06, F + 0.14);
      ribbon(det, signMid - 2.08, signMid + 2.08, 3.0, 3.55, F + 0.145, 1, RG.sign);
      const p = path.at(signMid);
      SHOP_SIGNS.push({ x: p.x, z: p.z, nx: p.nx, nz: p.nz, shop: recI });
    }
    // chalk menu on a stand by the Keong Saik door, potted palms between the columns
    {
      const ms = Math.min(sIn1 - 0.8, signMid + 2.8), mo = F + 0.55;
      box(red, ms - 0.34, ms + 0.34, 0.5, 1.45, mo - 0.03, mo + 0.01, true);
      ribbon(det, ms - 0.32, ms + 0.32, 0.52, 1.43, mo + 0.012, 1, RG.menu);
      for (const d of [-0.3, 0.3]) box(red, ms + d - 0.02, ms + d + 0.02, SLAB, 0.5, mo - 0.03, mo + 0.01, true);
    }
    const plantAt: number[] = [];
    for (let i = 0; i < cols.length - 1; i++) if (i % 2 === 0 && cols[i + 1] - cols[i] > 2.5) plantAt.push(cols[i] + 0.75);
    for (const s of plantAt) {
      const p = path.at(s, -0.75);
      white.color('#9a5a3c');
      lathe(white, p.x, p.z, [[0.16, SLAB], [0.24, SLAB + 0.45], [0.26, SLAB + 0.5], [0.0, SLAB + 0.5]], 10);
      // two crossed leaf cards
      const t = path.tangent(s);
      for (const [dx, dz] of [[t[0], t[1]], [p.nx, p.nz]]) {
        const N = [-dz, 0, dx];
        const a = [p.x - dx * 0.55, SLAB + 0.4, p.z - dz * 0.55], b = [p.x + dx * 0.55, SLAB + 0.4, p.z + dz * 0.55];
        det.quad([a[0], a[1], a[2], ...N, RG.plant[0], RG.plant[1]], [a[0], a[1] + 1.15, a[2], ...N, RG.plant[0], RG.plant[3]], [b[0], b[1] + 1.15, b[2], ...N, RG.plant[2], RG.plant[3]], [b[0], b[1], b[2], ...N, RG.plant[2], RG.plant[1]]);
      }
    }
  }

  // ---------------------------------------------------------------- collision: the room behind the five-foot way
  {
    const rm: Ring = [hitA];
    for (const s of path.samples(sIn0, sIn1)) {
      const p = path.at(s, -FFW);
      rm.push([p.x, p.z]);
    }
    rm.push(hitB);
    for (let i = 1; i < party.length - 1; i++) rm.push(party[i]);
    colliders.unshift(rm.filter((p, i) => i === 0 || Math.hypot(p[0] - rm[i - 1][0], p[1] - rm[i - 1][1]) > 1e-3));
  }

  // ---------------------------------------------------------------- materials and meshes
  worldUV(white, 1.5);
  worldUV(red, 1.5);
  const g = new THREE.Group();
  g.name = 'keong-saik-wedge';
  const skinT = skinTextures(L, wins.map((w) => ({ s0: w.s - w.ww / 2, s1: w.s + w.ww / 2, y0: w.w[0], y1: w.v[1] })));
  // the skin and the white paint carry their own normal and roughness maps: the plaster adds only its
  // colour and grime (five textures of their own, under the limit the engine's own samplers leave)
  const plasterOpts = { detail: 0.7, streaks: 0, base: 0.9, floor0: L1[1], storey: L2[1] - L1[1], scale: 2.2, ownSurface: true };
  const skinMat = plasterize(new THREE.MeshStandardMaterial({ map: skinT.map, normalMap: skinT.normalMap, roughnessMap: skinT.roughnessMap, roughness: 1, metalness: 0 }), plasterOpts);
  skinMat.normalScale.set(1.1, 1.1);
  const wp = paintTextures(false);
  const whiteMat = plasterize(new THREE.MeshStandardMaterial({ map: wp.map, normalMap: wp.normalMap, roughnessMap: wp.roughnessMap, vertexColors: true, roughness: 1, metalness: 0 }), { ...plasterOpts, detail: 0.5 });
  const rp = paintTextures(true);
  const redMat = new THREE.MeshStandardMaterial({ map: rp.map, normalMap: rp.normalMap, roughnessMap: rp.roughnessMap, roughness: 0.75, metalness: 0 });
  const da = detailAtlas({ cn: recE?.cn, en: recE?.en, sub: recE?.sub });
  const detMat = new THREE.MeshStandardMaterial({ map: da.map, normalMap: da.normalMap, roughnessMap: da.roughnessMap, roughness: 1, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
  const glassUpMat = new THREE.MeshStandardMaterial({ color: '#1d2427', roughness: 0.06, metalness: 0.1, envMapIntensity: 1.4 });
  const glassFrontMat = new THREE.MeshStandardMaterial({ color: '#2a3134', roughness: 0.04, metalness: 0, envMapIntensity: 1.2, transparent: true, opacity: 0.22, depthWrite: false });
  const tiles = tileTextures();
  const floorMat = new THREE.MeshStandardMaterial({ map: tiles.map, normalMap: tiles.normalMap, roughnessMap: tiles.roughnessMap, roughness: 1, metalness: 0 });
  const rt = roomTextures(sIn1 - sIn0);
  const roomMat = roomMaterial(sIn1 - sIn0, rt.back, rt.mid);
  let tris = 0;
  // These two already use every texture unit the GPU guarantees (their own maps plus the city's light fields):
  // they leave out the shop rooms' light field, which would be the seventeenth.
  for (const m of [skinMat, whiteMat] as THREE.Material[]) {
    m.defines = { ...(m.defines ?? {}), ZB_NO_ROOMLIGHT: '' };
    m.needsUpdate = true;
  }
  const meshes: [Soup, THREE.Material, string, boolean][] = [
    [skin, skinMat, 'ksw-skin', true],
    [white, whiteMat, 'ksw-white', true],
    [red, redMat, 'ksw-red', true],
    [det, detMat, 'ksw-detail', true],
    [glassUp, glassUpMat, 'ksw-glass', false],
    [glassFront, glassFrontMat, 'ksw-glass-front', false],
    [floor, floorMat, 'ksw-floor', false],
    [room, roomMat, 'ksw-room', false],
  ];
  for (const [q, mat, name, cast] of meshes) {
    if (!q.pos.length) continue;
    const m = new THREE.Mesh(q.geom(), mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = name !== 'ksw-room';
    if (name === 'ksw-glass-front') m.renderOrder = 2;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    g.add(m);
    tris += q.tris;
  }
  scene.add(g);
  if (collide) for (const r of colliders) collide(r);
  return { group: g, colliders, stats: { draws: g.children.length, tris } };
}

/** Solid of revolution about the vertical axis at (x, z): profile [radius, y] bottom to top. */
function lathe(q: Soup, x: number, z: number, prof: [number, number][], seg: number) {
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
    const dr = r1 - r0, dy = y1 - y0;
    const l = Math.hypot(dr, dy) || 1;
    const ny = -dr / l, nh = dy / l;
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
      const P = (r: number, y: number, a: number) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * nh, ny, Math.sin(a) * nh, 0, 0];
      q.quad(P(r0, y0, a0), P(r1, y1, a0), P(r1, y1, a1), P(r0, y0, a1));
    }
  }
}
