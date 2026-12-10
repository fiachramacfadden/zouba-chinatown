import { CJK_SERIF } from '../signs/cjk';
import * as THREE from 'three';
import { releaseAfterUpload } from '../gpuMemory';

// Shop awnings, canopies and blinds as real structure. Every awning in the district shares one small
// woven-canvas texture, one bamboo and one PVC texture (tinted per awning through vertex colours) and
// one single-channel atlas for the names printed on valances. The earlier version painted a private
// 288 x 144 picture for each awning (about 96 MB on the GPU for the district).
//
// Kinds, as seen along Temple, Smith and Mosque St in dated photos (docs/realism/FACADES.md):
//  - fixed:   canvas laced over a welded tube frame (wall rail, front rail, rafters, raking struts);
//             the cloth bellies between the rafters, a straight or scalloped valance hangs in front;
//  - retract: folding-arm awning: cassette on the wall, taut cloth out to a front bar on two elbowed
//             arms, wavy valance;
//  - tin:     corrugated sheet on angle-iron brackets;
//  - blind:   split-bamboo chick or ribbed PVC sheet let down between the piers.

export interface AwningQ {
  ax: number; az: number; bx: number; bz: number;
  /** outward normal */
  ox: number; oz: number;
  /** height of the wall edge, projection and fall to the front edge */
  y: number; depth: number; drop: number;
  color: string;
  text?: string;
  font?: string;
  fg?: string;
  blind?: 'bamboo' | 'pvc';
  kind?: 'fixed' | 'retract' | 'tin';
  /** alternate stripes in this colour */
  stripe?: string;
}

const QUEUE: AwningQ[] = [];
export function queueAwning(q: AwningQ) {
  QUEUE.push(q);
}

function h(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

class Buf {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  /** quad a,b,c,d (in order round the face) with per-corner uv and one colour; flat normal from the corners */
  quad(p: number[][], uv: number[][], c: number[] | number[][]) {
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    const per = Array.isArray(c[0]);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(p[k][0], p[k][1], p[k][2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(uv[k][0], uv[k][1]);
      const cc = per ? (c as number[][])[k] : (c as number[]);
      this.col.push(cc[0], cc[1], cc[2]);
    }
  }
  /** square tube from a to b */
  tube(a: number[], b: number[], r: number, c: number[]) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const t = [d[0] / l, d[1] / l, d[2] / l];
    let p1 = Math.abs(t[1]) < 0.9 ? [t[2], 0, -t[0]] : [1, 0, 0];
    const pl = Math.hypot(p1[0], p1[1], p1[2]) || 1;
    p1 = [p1[0] / pl, p1[1] / pl, p1[2] / pl];
    const p2 = [t[1] * p1[2] - t[2] * p1[1], t[2] * p1[0] - t[0] * p1[2], t[0] * p1[1] - t[1] * p1[0]];
    const off = (k: number) => {
      const an = (k / 4) * Math.PI * 2 + Math.PI / 4, cs = Math.cos(an) * r, sn = Math.sin(an) * r;
      return [p1[0] * cs + p2[0] * sn, p1[1] * cs + p2[1] * sn, p1[2] * cs + p2[2] * sn];
    };
    for (let k = 0; k < 4; k++) {
      const u = off(k), v = off(k + 1);
      this.quad([[a[0] + v[0], a[1] + v[1], a[2] + v[2]], [a[0] + u[0], a[1] + u[1], a[2] + u[2]], [b[0] + u[0], b[1] + u[1], b[2] + u[2]], [b[0] + v[0], b[1] + v[1], b[2] + v[2]]], [[0, 0], [0, 0], [0, 0], [0, 0]], c);
    }
  }
  mesh(mat: THREE.Material, name: string): THREE.Mesh | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const c8 = new Uint8Array(this.col.length);
    for (let i = 0; i < c8.length; i++) c8[i] = Math.max(0, Math.min(255, Math.round(this.col[i] * 255)));
    g.setAttribute('color', new THREE.BufferAttribute(c8, 3, true));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    this.pos = []; this.nor = []; this.uv = []; this.col = [];
    return m;
  }
}

function canvas(w: number, hh: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hh;
  return { c, g: c.getContext('2d')! };
}
function repeatTex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  releaseAfterUpload(t);
  return t;
}
/** Near-white woven canvas with soft soiling: 1 repeat = 0.5 m. The awning's colour comes from the vertices. */
function weaveTex() {
  const { c, g } = canvas(256, 256);
  g.fillStyle = '#e6e6e6';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const v = 214 + Math.floor(h(x * 0.37 + y * 1.91) * 34) + ((x + y) % 4 === 0 ? 8 : 0);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, y, 2, 2);
    }
  }
  // soiling in soft tileable patches
  for (let i = 0; i < 26; i++) {
    const x = h(i * 3.1) * 256, y = h(i * 7.7) * 256, r = 18 + h(i * 1.3) * 40;
    for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, `rgba(60,55,45,${0.05 + h(i * 5.3) * 0.07})`);
      gr.addColorStop(1, 'rgba(60,55,45,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 256, 256);
    }
  }
  return repeatTex(c);
}
/** Split-bamboo chick: slats 9 mm apart (v), binding cords every 0.5 m (u). 1 repeat = 0.5 m x 0.14 m. */
function bambooTex() {
  const { c, g } = canvas(256, 128);
  for (let s = 0; s < 16; s++) {
    const v = 0.78 + h(s * 3.7) * 0.22;
    const gr = g.createLinearGradient(0, s * 8, 0, s * 8 + 8);
    gr.addColorStop(0, `rgb(${Math.floor(120 * v)},${Math.floor(100 * v)},${Math.floor(70 * v)})`);
    gr.addColorStop(0.35, `rgb(${Math.floor(250 * v)},${Math.floor(240 * v)},${Math.floor(215 * v)})`);
    gr.addColorStop(1, `rgb(${Math.floor(150 * v)},${Math.floor(130 * v)},${Math.floor(95 * v)})`);
    g.fillStyle = gr;
    g.fillRect(0, s * 8, 256, 7);
    g.fillStyle = 'rgba(30,24,16,0.9)';
    g.fillRect(0, s * 8 + 7, 256, 1);
    for (let k = 0; k < 5; k++) { // nodes
      g.fillStyle = 'rgba(70,55,35,0.35)';
      g.fillRect(Math.floor(h(s * 9.1 + k) * 250), s * 8, 2, 7);
    }
  }
  g.fillStyle = 'rgba(40,34,26,0.75)';
  g.fillRect(126, 0, 3, 128);
  return repeatTex(c);
}
/** Ribbed translucent PVC sheet: ribs every 2.5 cm (v). 1 repeat = 0.5 m x 0.2 m. */
function pvcTex() {
  const { c, g } = canvas(64, 128);
  for (let s = 0; s < 8; s++) {
    const gr = g.createLinearGradient(0, s * 16, 0, s * 16 + 16);
    gr.addColorStop(0, '#c9c9c9');
    gr.addColorStop(0.3, '#ffffff');
    gr.addColorStop(1, '#bdbdbd');
    g.fillStyle = gr;
    g.fillRect(0, s * 16, 64, 16);
  }
  return repeatTex(c);
}

const lin = (hex: string) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const mulc = (c: number[], k: number) => [c[0] * k, c[1] * k, c[2] * k];

/** Builds every queued awning; clears the queue. */
export function buildAwnings(low = false): THREE.Group | null {
  if (!QUEUE.length) return null;
  const cloth = new Buf(), bamboo = new Buf(), pvc = new Buf(), ink = new Buf();
  // names printed on valances: one single-channel atlas, 384 x 48 cells
  const texts = QUEUE.map((q, i) => (q.text && !q.blind ? i : -1)).filter((i) => i >= 0);
  const CW = low ? 256 : 384, CH = low ? 32 : 48, cols = Math.max(1, Math.floor(2048 / CW)), rows = Math.max(1, Math.ceil(texts.length / cols));
  const tc = canvas(cols * CW, rows * CH);
  tc.g.fillStyle = '#000';
  tc.g.fillRect(0, 0, tc.c.width, tc.c.height);
  const textCell = new Map<number, { u0: number; u1: number; v0: number; v1: number; aspect: number }>();
  texts.forEach((qi, n) => {
    const q = QUEUE[qi];
    const X = (n % cols) * CW, Y = Math.floor(n / cols) * CH;
    const g = tc.g;
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = CH * 0.78;
    const font = q.font || `Georgia,${CJK_SERIF}`;
    g.font = `bold ${size}px ${font}`;
    let w = g.measureText(q.text!).width;
    if (w > CW - 8) { size *= (CW - 8) / w; g.font = `bold ${size}px ${font}`; w = CW - 8; }
    g.fillText(q.text!, X + CW / 2, Y + CH / 2 + 1);
    const pad = 4;
    const x0 = X + CW / 2 - w / 2 - pad, x1 = X + CW / 2 + w / 2 + pad;
    textCell.set(qi, { u0: x0 / tc.c.width, u1: x1 / tc.c.width, v0: 1 - (Y + CH) / tc.c.height, v1: 1 - Y / tc.c.height, aspect: (x1 - x0) / CH });
  });

  const steel = lin('#6f7376'), steelDark = lin('#4a4d50');
  QUEUE.forEach((q, i) => {
    const L = Math.hypot(q.bx - q.ax, q.bz - q.az);
    if (L < 0.3) return;
    const ux = (q.bx - q.ax) / L, uz = (q.bz - q.az) / L;
    const P = (s: number, d: number, y: number) => [q.ax + ux * s + q.ox * d, q.y + y, q.az + uz * s + q.oz * d];
    const base = lin(q.color);
    const seed = i * 13.7 + q.ax * 0.31 + q.az * 0.17;
    const fade = 0.86 + h(seed) * 0.14; // sun-bleached to a different degree on every shop

    if (q.blind) {
      // roll-down blind: top roll, the sheet, a weighted bottom bar, two cords
      const B = q.blind === 'bamboo' ? bamboo : pvc;
      const rep = q.blind === 'bamboo' ? 0.14 : 0.2;
      const c = mulc(base, fade);
      B.quad([P(0, 0, -q.drop), P(L, 0, -q.drop), P(L, 0, 0), P(0, 0, 0)], [[0, 0], [L / 0.5, 0], [L / 0.5, q.drop / rep], [0, q.drop / rep]], [mulc(c, 0.92), mulc(c, 0.92), c, c]);
      B.quad([P(L, -0.004, -q.drop), P(0, -0.004, -q.drop), P(0, -0.004, 0), P(L, -0.004, 0)], [[0, 0], [L / 0.5, 0], [L / 0.5, q.drop / rep], [0, q.drop / rep]], mulc(c, 0.7));
      cloth.tube(P(0, 0, 0.03), P(L, 0, 0.03), 0.035, mulc(base, 0.8));
      cloth.tube(P(0, 0, -q.drop), P(L, 0, -q.drop), 0.016, q.blind === 'bamboo' ? mulc(base, 0.6) : steel);
      if (!low) for (const s of [L * 0.2, L * 0.8]) cloth.tube(P(s, 0.012, 0), P(s, 0.012, -q.drop), 0.004, lin('#d8d2c0'));
      return;
    }

    const kind = q.kind ?? (h(seed * 3.3) < 0.38 ? 'retract' : 'fixed');
    const D = q.depth, H = q.drop;
    const VAL = kind === 'tin' ? 0 : 0.24 + h(seed * 5.1) * 0.06;
    // dirt: darker along the wall edge where the wash from the facade lands, bleached toward the front
    const cTop = mulc(base, 0.74 * fade), cMid = mulc(base, 0.95 * fade), cFront = mulc(base, 1.0 * fade);
    const stripe = q.stripe ? lin(q.stripe) : null;

    if (kind === 'tin') {
      // corrugated sheet: 76 mm pitch
      const n = Math.max(4, Math.round(L / 0.076)) * (low ? 0.25 : 1) | 0;
      const c = mulc(base, fade);
      for (let k = 0; k < n; k++) {
        const s0 = (L * k) / n, s1 = (L * (k + 0.5)) / n, s2 = (L * (k + 1)) / n, a = 0.018;
        cloth.quad([P(s0, 0, -a), P(s0, D, -H - a), P(s1, D, -H + a), P(s1, 0, a)], [[0, 0], [0, 1], [0.1, 1], [0.1, 0]], [mulc(c, 0.8), c, c, mulc(c, 0.8)]);
        cloth.quad([P(s1, 0, a), P(s1, D, -H + a), P(s2, D, -H - a), P(s2, 0, -a)], [[0.1, 0], [0.1, 1], [0.2, 1], [0.2, 0]], [mulc(c, 0.66), mulc(c, 0.82), mulc(c, 0.82), mulc(c, 0.66)]);
      }
      // angle-iron brackets with a raking strut, and a purlin under the sheet
      const nb = Math.max(2, Math.round(L / 1.6) + 1);
      for (let k = 0; k < nb; k++) {
        const s = 0.08 + ((L - 0.16) * k) / (nb - 1);
        cloth.tube(P(s, 0.02, -0.04), P(s, D - 0.05, -H - 0.04), 0.02, steelDark);
        cloth.tube(P(s, 0.02, -H - 0.55), P(s, D * 0.72, -H * 0.72 - 0.05), 0.016, steelDark);
      }
      cloth.tube(P(0, D * 0.55, -H * 0.55 - 0.045), P(L, D * 0.55, -H * 0.55 - 0.045), 0.018, steelDark);
      return;
    }

    const fixed = kind === 'fixed';
    const nb = fixed ? Math.max(1, Math.round(L / 1.15)) : 1; // bays between rafters
    const sub = low ? 1 : fixed ? 3 : 4, along = low ? 1 : 3;
    const sagX = fixed ? 0.035 : 0.012, sagD = fixed ? 0.02 : 0.006;
    const surf = (s: number, d: number) => {
      const bay = Math.min(nb - 1, Math.floor((s / L) * nb)), t = (s / L) * nb - bay, f = d / D;
      const y = -H * f - sagD * Math.sin(Math.PI * f) - sagX * 4 * t * (1 - t) * Math.sin(Math.PI * Math.min(1, f * 1.15));
      return P(s, d, y);
    };
    const NS = nb * sub;
    for (let a = 0; a < NS; a++) {
      const s0 = (L * a) / NS, s1 = (L * (a + 1)) / NS;
      const sc = stripe && Math.floor(((s0 + s1) / 2) / 0.24) % 2 === 1 ? stripe : null;
      for (let b = 0; b < along; b++) {
        const d0 = (D * b) / along, d1 = (D * (b + 1)) / along;
        const col = (d: number) => {
          const f = d / D;
          const c = f < 0.5 ? [cTop[0] + (cMid[0] - cTop[0]) * f * 2, cTop[1] + (cMid[1] - cTop[1]) * f * 2, cTop[2] + (cMid[2] - cTop[2]) * f * 2] : [cMid[0] + (cFront[0] - cMid[0]) * (f - 0.5) * 2, cMid[1] + (cFront[1] - cMid[1]) * (f - 0.5) * 2, cMid[2] + (cFront[2] - cMid[2]) * (f - 0.5) * 2];
          return sc ? [sc[0] * (0.8 + 0.2 * f) * fade, sc[1] * (0.8 + 0.2 * f) * fade, sc[2] * (0.8 + 0.2 * f) * fade] : c;
        };
        cloth.quad([surf(s0, d0), surf(s0, d1), surf(s1, d1), surf(s1, d0)], [[s0 / 0.5, d0 / 0.5], [s0 / 0.5, d1 / 0.5], [s1 / 0.5, d1 / 0.5], [s1 / 0.5, d0 / 0.5]], [col(d0), col(d1), col(d1), col(d0)]);
      }
      // valance: hangs from the front edge, scalloped (fixed) or wavy (retractable) hem
      const e0 = surf(s0, D), e1 = surf(s1, D);
      const vc = sc ? mulc(sc, 0.9 * fade) : mulc(base, 0.9 * fade);
      const hem = (s: number) => VAL - (low ? 0 : fixed ? 0.035 * Math.abs(Math.sin((s / 0.3) * Math.PI)) : 0.02 * (0.5 + 0.5 * Math.cos((s / 0.22) * Math.PI * 2)));
      cloth.quad([[e0[0], e0[1] - hem(s0), e0[2]], [e1[0], e1[1] - hem(s1), e1[2]], e1, e0], [[s0 / 0.5, 0], [s1 / 0.5, 0], [s1 / 0.5, VAL / 0.5], [s0 / 0.5, VAL / 0.5]], [mulc(vc, 0.9), mulc(vc, 0.9), vc, vc]);
    }
    // closed ends on a fixed frame (triangular cheeks) on about half of them
    if (fixed && h(seed * 9.1) < 0.5) {
      for (const s of [0, L]) cloth.quad([P(s, 0, 0), P(s, 0, -H * 0.9), P(s, D, -H - VAL * 0.6), P(s, D, -H)], [[0, 0], [0, H / 0.5], [D / 0.5, H / 0.5], [D / 0.5, 0]], mulc(base, 0.82 * fade));
    }
    // printed name on the valance
    const cell = textCell.get(i);
    if (cell) {
      const th = VAL * 0.62, tw = Math.min(L * 0.86, th * cell.aspect), tH = tw / cell.aspect;
      const sm = L / 2, yv = -H - sagD * 0 - VAL * 0.46;
      const lum = base[0] * 0.3 + base[1] * 0.59 + base[2] * 0.11;
      const fg = q.fg ? lin(q.fg) : lum > 0.3 ? lin('#1a1a1a') : lin('#f4efe2');
      const o = D + 0.006;
      ink.quad([P(sm - tw / 2, o, yv - tH / 2), P(sm + tw / 2, o, yv - tH / 2), P(sm + tw / 2, o, yv + tH / 2), P(sm - tw / 2, o, yv + tH / 2)], [[cell.u0, cell.v0], [cell.u1, cell.v0], [cell.u1, cell.v1], [cell.u0, cell.v1]], fg);
    }
    // structure
    if (fixed) {
      const r = 0.016;
      cloth.tube(P(0, 0.02, -0.02), P(L, 0.02, -0.02), r, steel);
      cloth.tube(P(0, D, -H - 0.02), P(L, D, -H - 0.02), r, steel);
      for (let k = 0; k <= nb; k++) {
        const s = Math.min(L - 0.01, Math.max(0.01, (L * k) / nb));
        cloth.tube(P(s, 0.02, -0.02), P(s, D, -H - 0.02), r * 0.9, steel);
      }
      if (!low) for (const s of [0.03, L - 0.03]) cloth.tube(P(s, 0.02, -H - 0.5), P(s, D * 0.8, -H * 0.8 - 0.03), r * 0.9, steel); // raking struts back to the wall
    } else {
      // cassette, front bar, two folding arms
      const cas = lin('#e4e2dc');
      cloth.tube(P(0, 0.07, 0.01), P(L, 0.07, 0.01), 0.075, cas);
      cloth.tube(P(0, D, -H - 0.015), P(L, D, -H - 0.015), 0.028, cas);
      if (!low) for (const [s, dir] of [[L * 0.14, 1], [L * 0.86, -1]] as [number, number][]) {
        const sh = P(s, 0.1, -0.12), el = P(s + dir * Math.min(0.6, L * 0.2), D * 0.52, -H * 0.5 - 0.1), en = P(s, D - 0.03, -H - 0.05);
        cloth.tube(sh, el, 0.02, cas);
        cloth.tube(el, en, 0.018, cas);
      }
    }
  });
  QUEUE.length = 0;

  const group = new THREE.Group();
  group.name = 'shop-awnings';
  const std = (map: THREE.Texture, rough: number) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: rough, metalness: 0, side: THREE.DoubleSide });
  for (const [b, mat, name] of [[cloth, std(weaveTex(), 0.93), 'awning-cloth'], [bamboo, std(bambooTex(), 0.8), 'awning-bamboo'], [pvc, std(pvcTex(), 0.45), 'awning-pvc']] as [Buf, THREE.Material, string][]) {
    const m = b.mesh(mat, name);
    if (m) group.add(m);
  }
  if (ink.pos.length) {
    // the names: single-channel coverage (red) used as alpha
    const img = tc.g.getImageData(0, 0, tc.c.width, tc.c.height).data;
    const TW = tc.c.width, TH = tc.c.height;
    const red = new Uint8Array(TW * TH);
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) red[(TH - 1 - y) * TW + x] = img[(y * TW + x) * 4]; // bottom row first
    const t = new THREE.DataTexture(red, TW, TH, THREE.RedFormat);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ alphaMap: t, vertexColors: true, transparent: false, alphaTest: 0.42, roughness: 0.85, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).r;');
    };
    mat.customProgramCacheKey = () => 'awning-ink';
    const m = ink.mesh(mat, 'awning-ink');
    if (m) { m.castShadow = false; group.add(m); }
  }
  return group;
}
