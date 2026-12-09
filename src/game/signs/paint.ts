import { FACES, fontCss, type FaceId } from './fonts';
import { clamp01, crack, fbm, h2, rnd, sstep, vnoise } from './noise';
import extra from './extraTexts.json';
import { boxDepth, ledBox, type SignSpec } from './spec';
import { bugAt, droppings, film, insects, lampField, mildew, scratches, splatAt, splatColour, streaks, sunFade } from './weather';

// Paints one sign face: the lettering set out as a signwriter would (optical centring, Chinese
// dominant, English secondary, margins, right-to-left on old boards), then the surface it is made
// of, per pixel: colour, height (turned into a normal map), roughness, metalness, cavity shading
// and, for lit signs, the lamp pattern behind the face.
//
// Texture convention (all three maps): row 0 is the TOP of the face, so faces are mapped with
// v = 0 at their top edge and the normal map's green follows +v (down).
//   albedo  RGB sRGB, A = lamp pattern (emission = albedo x A x night level)
//   normal  RGB
//   orm     R cavity occlusion, G roughness, B metalness

export interface FaceTex {
  w: number;
  h: number;
  albedo: Uint8ClampedArray;
  normal: Uint8ClampedArray;
  orm: Uint8ClampedArray;
}
export interface PaintOpts {
  /** pixels per metre */
  ppm: number;
  /** 'letters' signs: draw the letters into the face (far level; near levels build them as geometry) */
  flatLetters?: boolean;
  /** skip the normal and ORM maps (far atlas) */
  albedoOnly?: boolean;
}

interface Run {
  text: string;
  face: FaceId;
  /** em height, metres */
  em: number;
  /** centre, metres from the face's top-left */
  x: number;
  y: number;
  vertical?: boolean;
  rtl?: boolean;
  /** 0 main lettering, 1 secondary lettering and lines, 2 drawn straight in colour */
  layer: 0 | 1 | 2;
  /** gap between Chinese characters, em */
  gap?: number;
  /** tracking of Latin text, em */
  track?: number;
  /** extra stroke weight, em (brush characters cut heavier than the pen wrote them) */
  heavy?: number;
  color?: string;
}
interface Rule { x: number; y: number; w: number; h: number; layer: 0 | 1 | 2; color?: string; round?: number; stroke?: number }
export interface Layout { runs: Run[]; rules: Rule[] }

let mctx: CanvasRenderingContext2D | null = null;
const M = () => (mctx ??= document.createElement('canvas').getContext('2d')!);
const isWide = (ch: string) => /[⺀-鿿가-힯＀-￯]/.test(ch);
const REF = 200; // measuring size, px

interface Cluster { s: string; adv: number; ink: [number, number, number, number]; wide: boolean }
/** Chinese characters one by one, Latin words as units; advances and ink boxes in em. */
function clusters(text: string, face: FaceId): Cluster[] {
  const g = M();
  g.font = fontCss(face, REF);
  const parts: string[] = [];
  let lat = '';
  for (const ch of text) {
    if (isWide(ch)) { if (lat) parts.push(lat), (lat = ''); parts.push(ch); }
    else if (ch === ' ' && lat === '') parts.push(' ');
    else lat += ch;
  }
  if (lat) parts.push(lat.trimEnd());
  return parts.map((s) => {
    if (s === ' ') return { s, adv: 0.45, ink: [0, 0, 0, 0], wide: false };
    const m = g.measureText(s);
    const wide = isWide(s);
    return { s, adv: wide ? 1 : m.width / REF, ink: [-m.actualBoundingBoxLeft / REF, m.actualBoundingBoxRight / REF, m.actualBoundingBoxAscent / REF, m.actualBoundingBoxDescent / REF], wide };
  });
}
const hasWide = (t: string) => Array.from(t).some(isWide);

/** length of a run along its direction, metres */
export function runLength(r: Run): number {
  if (!hasWide(r.text)) {
    const g = M();
    g.font = fontCss(r.face, REF);
    (g as unknown as { letterSpacing: string }).letterSpacing = `${(r.track ?? 0) * REF}px`;
    const m = g.measureText(r.text);
    (g as unknown as { letterSpacing: string }).letterSpacing = '0px';
    return ((m.actualBoundingBoxLeft + m.actualBoundingBoxRight - (r.track ?? 0) * REF) / REF) * r.em;
  }
  const cl = clusters(r.text, r.face), gap = r.gap ?? 0.12;
  if (r.vertical) return cl.reduce((a, c) => a + (c.wide ? 1 : c.s === ' ' ? 0.4 : 0.9), 0) * r.em + (cl.length - 1) * gap * r.em;
  return cl.reduce((a, c) => a + c.adv, 0) * r.em + (cl.length - 1) * gap * r.em;
}
/** shrinks the run's em until it fits `max` metres */
function fit(r: Run, max: number): Run {
  const l = runLength(r);
  if (l > max) r.em *= max / l;
  return r;
}

function drawRun(g: CanvasRenderingContext2D, r: Run, ppm: number, fill: string) {
  const px = r.em * ppm;
  g.font = fontCss(r.face, px);
  g.fillStyle = fill;
  g.strokeStyle = fill;
  g.lineJoin = 'round';
  g.lineWidth = (r.heavy ?? 0) * px;
  g.textBaseline = 'alphabetic';
  const put = (s: string, x: number, y: number) => {
    if (r.heavy) g.strokeText(s, x, y);
    g.fillText(s, x, y);
  };
  if (!hasWide(r.text)) {
    (g as unknown as { letterSpacing: string }).letterSpacing = `${(r.track ?? 0) * px}px`;
    g.textAlign = 'left';
    const m = g.measureText(r.text);
    const inkW = m.actualBoundingBoxLeft + m.actualBoundingBoxRight - (r.track ?? 0) * px;
    // centred on the ink, and on the cap height / x-height band rather than the em box
    const cap = g.measureText('H');
    put(r.text, r.x * ppm - inkW / 2 + m.actualBoundingBoxLeft, r.y * ppm + cap.actualBoundingBoxAscent / 2);
    (g as unknown as { letterSpacing: string }).letterSpacing = '0px';
    return;
  }
  const cl = clusters(r.text, r.face), gap = (r.gap ?? 0.12) * px;
  if (r.rtl) cl.reverse();
  const len = runLength(r) * ppm;
  let t = -len / 2;
  g.textAlign = 'left';
  for (const c of cl) {
    const a = (r.vertical ? (c.wide ? 1 : c.s === ' ' ? 0.4 : 0.9) : c.adv) * px;
    if (c.s !== ' ') {
      // cell centre; the glyph's ink is pulled 60% of the way to it (optical centring)
      const cx = r.vertical ? r.x * ppm : r.x * ppm + t + a / 2, cy = r.vertical ? r.y * ppm + t + a / 2 : r.y * ppm;
      const inkCx = ((c.ink[0] + c.ink[1]) / 2) * px, inkCy = ((c.ink[3] - c.ink[2]) / 2) * px;
      const advC = (c.adv * px) / 2;
      let scale = 1;
      if (r.vertical && !c.wide && c.adv > 0.95) scale = 0.95 / c.adv; // a Latin word in a stacked sign narrows to the column
      const ox = cx - (advC + (inkCx - advC) * 0.6) * scale;
      const oy = c.wide ? cy - inkCy * 0.6 + 0 : cy + 0.35 * px * scale;
      if (scale !== 1) { g.save(); g.translate(ox, oy); g.scale(scale, scale); put(c.s, 0, 0); g.restore(); }
      else put(c.s, ox, c.wide ? oy : oy);
    }
    t += a + gap;
  }
}

// ---- distance transform (Felzenszwalb & Huttenlocher) ------------------------------------------
function edt1(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0;
  v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}
/** distance (px) from each pixel where on[k] is true to the nearest pixel where it is false */
function distInside(on: Uint8Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h), n = Math.max(w, h);
  const f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = on[y * w + x] ? 1e12 : 0;
    edt1(f, h, d, v, z);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out[y * w + x];
    edt1(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]);
  }
  return out;
}

// ---- colour helpers ------------------------------------------------------------------------------
type RGB = [number, number, number];
export function rgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lumOf = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const scale = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const desat = (c: RGB, t: number): RGB => { const l = lumOf(c); return [c[0] + (l - c[0]) * t, c[1] + (l - c[1]) * t, c[2] + (l - c[2]) * t]; };

// ---- layouts ---------------------------------------------------------------------------------------
const upper = (s: string) => s.toUpperCase();
/** splits a long English name at the space nearest its middle */
function split2(s: string): [string, string] | null {
  const sp = [...s.matchAll(/ /g)].map((m) => m.index!);
  if (!sp.length) return null;
  const cut = sp.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a));
  return [s.slice(0, cut), s.slice(cut + 1)];
}
/** English set in one line, or two when one line would be smaller than `min` em */
function english(out: Run[], text: string, face: FaceId, em: number, x: number, y: number, maxW: number, layer: 0 | 1 | 2, track: number, min: number, color?: string): number {
  const one = fit({ text, face, em, x, y, layer, track, color }, maxW);
  const two = split2(text);
  if (one.em >= min || !two) { out.push(one); return one.em; }
  const e2 = Math.min(em * 0.78, fit({ text: two[0], face, em, x, y, layer, track }, maxW).em, fit({ text: two[1], face, em, x, y, layer, track }, maxW).em);
  out.push({ text: two[0], face, em: e2, x, y: y - e2 * 0.52, layer, track, color }, { text: two[1], face, em: e2, x, y: y + e2 * 0.52, layer, track, color });
  return e2 * 2;
}
const capsFace = (f: FaceId) => f !== 'script' && f !== 'script2';

/** Lays out a face of w x h metres. */
export function layoutFace(s: SignSpec, w: number, h: number): Layout {
  const runs: Run[] = [], rules: Rule[] = [];
  const R = rnd(s.seed * 7 + 3);
  const cn = s.cn ?? '', enRaw = s.en ?? '', sub = s.sub ?? '';
  const en = capsFace(s.enFace) && (s.type !== 'letters' || R() < 0.7) ? upper(enRaw) : enRaw;
  const n = Array.from(cn).length;
  const trackCaps = en === upper(en) ? 0.06 : 0.01;
  if (s.type === 'carved') {
    // side columns: date formula on the right (read first), seal on the left
    const side = s.inscription ? h * 0.2 : h * 0.1, mx = h * 0.16 + side;
    const hasEn = !!en && w / h > 2.2;
    const cy = hasEn ? h * 0.44 : h * 0.5;
    const main = fit({ text: cn, face: s.cnFace, em: h * (hasEn ? 0.56 : 0.64), x: w / 2, y: cy, layer: 0, rtl: s.rtl, gap: n <= 3 ? 0.34 : n <= 5 ? 0.2 : 0.1, heavy: s.cnFace === 'kai' ? 0.035 : 0.012 }, w - mx * 2);
    runs.push(main);
    if (hasEn) runs.push(fit({ text: upper(enRaw), face: s.enFace, em: h * 0.1, x: w / 2, y: h * 0.84, layer: 1, track: 0.14 }, w - mx * 2));
    if (s.inscription) {
      const ie = Math.min(h * 0.085, (h * 0.72) / (Array.from(s.inscription).length * 1.08));
      runs.push({ text: s.inscription, face: s.cnFace === 'antique' ? 'kaiTrad' : s.cnFace, em: ie, x: w - h * 0.2, y: h * 0.5, layer: 1, vertical: true, gap: 0.08 });
      if (s.seal) {
        const sz = h * 0.13, sx = h * 0.2, sy = h * 0.66;
        rules.push({ x: sx - sz / 2, y: sy - sz / 2, w: sz, h: sz, layer: 2, color: '#8e1b14', round: sz * 0.08 });
        runs.push({ text: s.seal, face: 'antique', em: sz * 0.44, x: sx, y: sy, layer: 2, vertical: true, gap: 0.02, color: '#e8d9b0' });
      }
    }
    return { runs, rules };
  }
  if (s.type === 'vertical' || (s.type === 'pillar' && s.variant !== 'plaque')) {
    const pad = w * (s.type === 'pillar' ? 0.2 : 0.14);
    const words = en ? en.split(/\s+/).filter(Boolean) : [];
    const showEn = s.type === 'vertical' && words.length > 0 && words.length <= 5;
    const enEm0 = w * 0.2, enH = showEn && cn ? words.length * enEm0 * 1.25 + w * 0.15 : 0;
    if (cn) {
      const availH = h - pad * 2 - enH;
      const r: Run = { text: cn, face: s.cnFace, em: w - pad * 2, x: w / 2, y: pad + availH / 2, layer: 0, vertical: true, gap: 0.1, heavy: s.cnFace === 'kai' ? 0.03 : 0 };
      fit(r, availH);
      // a short name on a tall board is spaced out rather than left in a clump
      const slack = availH - runLength(r);
      if (slack > 0 && n > 1) r.gap = Math.min(0.6, 0.1 + slack / ((n - 1) * r.em));
      runs.push(r);
      if (showEn) words.forEach((wd, i) => runs.push(fit({ text: wd, face: s.enFace, em: enEm0, x: w / 2, y: h - pad - enH + w * 0.15 + (i + 0.5) * enEm0 * 1.25, layer: 1, track: 0.02 }, w - pad * 1.6)));
    } else if (words.length) {
      // English only: the letters one under another, a gap between words
      const chars = Array.from(upper(enRaw)).filter((ch) => ch !== "'" && ch !== '.');
      const units = chars.reduce((a, ch) => a + (ch === ' ' ? 0.5 : 1), 0);
      const em = Math.min(w * 0.62, (h - pad * 2) / (units * 1.04));
      let y = h / 2 - (units * em * 1.04) / 2;
      for (const ch of chars) {
        const a = (ch === ' ' ? 0.5 : 1) * em * 1.04;
        if (ch !== ' ') runs.push(fit({ text: ch, face: s.enFace, em, x: w / 2, y: y + a / 2, layer: 0 }, w - pad * 1.6));
        y += a;
      }
    }
    const b = w * 0.05;
    rules.push({ x: b, y: b, w: w - b * 2, h: h - b * 2, layer: 1, stroke: w * 0.018 });
    return { runs, rules };
  }
  if (s.type === 'pillar') {
    // door plaque: name in two lines
    if (cn) runs.push(fit({ text: cn, face: s.cnFace, em: h * 0.3, x: w / 2, y: en ? h * 0.36 : h * 0.5, layer: 0, gap: 0.1 }, w * 0.8));
    if (en) english(runs, en, s.enFace, h * 0.14, w / 2, cn ? h * 0.72 : h * 0.5, w * 0.82, cn ? 1 : 0, 0.05, h * 0.09);
    return { runs, rules };
  }
  if (s.type === 'valance') {
    // name repeated along the valance: English in capitals, Chinese beside it
    const em = h * 0.42, unitTxt = en || cn;
    const unit: Run = { text: unitTxt, face: en ? s.enFace : s.cnFace, em, x: 0, y: h * 0.46, layer: 0, track: 0.08, gap: 0.2 };
    const ul = runLength(unit), cnRun: Run | null = en && cn ? { text: cn, face: s.cnFace, em: em * 1.05, x: 0, y: h * 0.46, layer: 0, gap: 0.2 } : null;
    const cl = cnRun ? runLength(cnRun) + em * 1.2 : 0;
    const pitch = Math.max(ul + cl + em * 3, 1.6), reps = Math.max(1, Math.round(w / pitch));
    for (let i = 0; i < reps; i++) {
      const cx = ((i + 0.5) / reps) * w;
      if (ul + cl > (w / reps) * 0.92) { const k = ((w / reps) * 0.92) / (ul + cl); unit.em *= k; if (cnRun) cnRun.em *= k; }
      const tot = runLength(unit) + (cnRun ? runLength(cnRun) + em * 1.2 : 0);
      runs.push({ ...unit, x: cx - tot / 2 + runLength(unit) / 2 });
      if (cnRun) runs.push({ ...cnRun, x: cx + tot / 2 - runLength(cnRun) / 2 });
    }
    return { runs, rules };
  }
  if (s.type === 'small') {
    const N = extra.notices;
    if (s.variant === 'closed') {
      runs.push(fit({ text: 'CLOSED', face: 'gothic', em: h * 0.34, x: w / 2, y: h * 0.34, layer: 0, track: 0.08 }, w * 0.8), fit({ text: '休息', face: 'hei', em: h * 0.26, x: w / 2, y: h * 0.72, layer: 0, gap: 0.3 }, w * 0.8));
    } else if (s.variant === 'hours') {
      const hrs = [N[10], N[11], N[12], N[13]][Math.floor(R() * 4)];
      runs.push(fit({ text: 'OPENING HOURS', face: 'cond', em: h * 0.13, x: w / 2, y: h * 0.14, layer: 0, track: 0.08 }, w * 0.84), fit({ text: '营业时间', face: 'hei', em: h * 0.12, x: w / 2, y: h * 0.31, layer: 0, gap: 0.2 }, w * 0.8));
      rules.push({ x: w * 0.1, y: h * 0.41, w: w * 0.8, h: h * 0.012, layer: 0 });
      runs.push(fit({ text: R() < 0.5 ? 'DAILY' : 'MON - SAT', face: 'cond', em: h * 0.12, x: w / 2, y: h * 0.53, layer: 0, track: 0.05 }, w * 0.8), fit({ text: hrs, face: 'gothic', em: h * 0.17, x: w / 2, y: h * 0.72, layer: 0, track: 0.02 }, w * 0.84));
      runs.push(fit({ text: R() < 0.5 ? 'CLOSED ON MONDAYS' : '每日营业', face: R() < 0.5 ? 'cond' : 'hei', em: h * 0.075, x: w / 2, y: h * 0.9, layer: 0, track: 0.04, gap: 0.2 }, w * 0.84));
    } else if (s.variant === 'price') {
      const p = ['$2.50', '$3.80', '$5', '$8.80', '$10', '$12.90'][Math.floor(R() * 6)];
      runs.push(fit({ text: R() < 0.5 ? '特价' : '今日特价', face: 'brush', em: h * 0.3, x: w / 2, y: h * 0.26, layer: 0, gap: 0.12 }, w * 0.84), fit({ text: p, face: 'slab', em: h * 0.36, x: w / 2, y: h * 0.68, layer: 1 }, w * 0.84));
    }
    return { runs, rules };
  }
  if (s.type === 'banner') {
    if (cn) runs.push(fit({ text: cn, face: 'hei', em: h * 0.46, x: w / 2, y: h * 0.36, layer: 0, gap: 0.16 }, w * 0.86));
    if (en) runs.push(fit({ text: upper(enRaw), face: 'gothic', em: h * 0.2, x: w / 2, y: cn ? h * 0.76 : h * 0.5, layer: cn ? 1 : 0, track: 0.05 }, w * 0.86));
    return { runs, rules };
  }
  // ---- horizontal boards: fascia, light box, raised letters -------------------------------------
  const m = Math.max(h * 0.13, 0.05), iw = w - m * 2;
  const heavy = s.type === 'fascia' && s.variant === 'paint' && (s.cnFace === 'kai' || s.cnFace === 'brush') ? 0.02 : 0;
  const plaster = s.type === 'letters' && s.variant === 'plaster';
  const subUp = sub && capsFace(s.enFace) ? upper(sub) : sub;
  if (cn && !en) {
    runs.push(fit({ text: cn, face: s.cnFace, em: h * (sub ? 0.56 : 0.66), x: w / 2, y: sub ? h * 0.42 : h * 0.5, layer: 0, rtl: s.rtl, gap: n <= 3 ? 0.4 : n <= 5 ? 0.24 : 0.1, heavy }, iw));
    if (sub) runs.push(fit({ text: sub, face: hasWide(sub) ? s.cnFace : s.enFace, em: h * 0.13, x: w / 2, y: h * 0.84, layer: 1, track: 0.06, gap: 0.2 }, iw));
  } else if (cn && en) {
    const side = !plaster && w / h > 5.2 && R() < 0.55;
    if (side) {
      // Chinese at the left, English and the trade line in a block at the right, a rule between
      const cr = fit({ text: cn, face: s.cnFace, em: h * 0.62, x: 0, y: h * 0.5, layer: 0, gap: n <= 3 ? 0.22 : 0.1, heavy }, iw * 0.5);
      const cl = runLength(cr);
      cr.x = m + cl / 2;
      runs.push(cr);
      const rx = m + cl + h * 0.26, rw = w - m - rx;
      rules.push({ x: rx - h * 0.13, y: h * 0.22, w: Math.max(0.004, h * 0.012), h: h * 0.56, layer: 1 });
      const eh = english(runs, en, s.enFace, h * (sub ? 0.26 : 0.3), rx + rw / 2, sub ? h * 0.42 : h * 0.5, rw, 1, trackCaps, h * 0.17);
      if (sub) runs.push(fit({ text: subUp, face: hasWide(sub) ? s.cnFace : s.enFace === 'didot' ? 'serif' : s.enFace, em: h * 0.12, x: rx + rw / 2, y: h * 0.42 + eh / 2 + h * 0.16, layer: 1, track: 0.1, gap: 0.2 }, rw));
    } else {
      // Chinese above, English beneath it at about a third of its height
      runs.push(fit({ text: cn, face: s.cnFace, em: h * 0.5, x: w / 2, y: h * 0.37, layer: 0, rtl: s.rtl, gap: n <= 3 ? 0.4 : n <= 5 ? 0.22 : 0.1, heavy }, iw));
      const line = sub ? `${en}  ·  ${subUp}` : en;
      runs.push(fit({ text: line, face: s.enFace, em: h * 0.17, x: w / 2, y: h * 0.79, layer: 1, track: trackCaps + 0.04 }, iw));
    }
  } else {
    const eh = english(runs, en, s.enFace, h * (sub ? 0.42 : 0.52), w / 2, sub ? h * 0.42 : h * 0.5, iw, 0, s.type === 'letters' ? trackCaps + 0.05 : trackCaps, h * 0.3);
    if (sub) runs.push(fit({ text: subUp, face: s.enFace === 'didot' || s.enFace === 'script' || s.enFace === 'script2' ? 'serif' : s.enFace, em: h * 0.13, x: w / 2, y: h * 0.42 + eh / 2 + h * 0.17, layer: 1, track: 0.16 }, iw));
  }
  // cut letters: the English is cut out too; only a small trade line is painted on the panel
  if (s.type === 'letters') for (const r of runs) if (r.layer === 1 && r.em > h * 0.15) r.layer = 0;
  if (s.type === 'fascia' && s.variant === 'paint') {
    const b = h * 0.07;
    rules.push({ x: b, y: b, w: w - b * 2, h: h - b * 2, layer: 1, stroke: Math.max(0.004, h * 0.014) });
  }
  return { runs, rules };
}

// ---- rasterising -----------------------------------------------------------------------------------
function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  return g;
}
function drawRule(g: CanvasRenderingContext2D, r: Rule, ppm: number, fill: string) {
  g.fillStyle = fill; g.strokeStyle = fill;
  if (r.stroke) { g.lineWidth = r.stroke * ppm; g.strokeRect(r.x * ppm, r.y * ppm, r.w * ppm, r.h * ppm); }
  else if (r.round) { g.beginPath(); g.roundRect(r.x * ppm, r.y * ppm, r.w * ppm, r.h * ppm, r.round * ppm); g.fill(); }
  else g.fillRect(r.x * ppm, r.y * ppm, r.w * ppm, r.h * ppm);
}
/** mask of one layer (0..255 in the red channel) */
export function mask(L: Layout, layer: 0 | 1, W: number, H: number, ppm: number, ox = 0, oy = 0): Uint8ClampedArray {
  const g = canvas(W, H);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.translate(ox, oy);
  for (const r of L.rules) if (r.layer === layer) drawRule(g, r, ppm, '#fff');
  for (const r of L.runs) if (r.layer === layer) drawRun(g, r, ppm, '#fff');
  const d = g.getImageData(0, 0, W, H).data, out = new Uint8ClampedArray(W * H);
  for (let k = 0; k < W * H; k++) out[k] = d[k * 4];
  return out;
}

// ---- surfaces --------------------------------------------------------------------------------------
/** Strip at the bottom of every face texture holding the finish of raised-letter faces and returns. */
export const SWATCH = 0.08;

/**
 * Paints a face of wM x hM metres. The texture is the face plus, below it, the swatch strip
 * (SWATCH of the texture's height): left half the letter-face finish, right half the returns.
 */
export function paintFace(s: SignSpec, wM: number, hM: number, o: PaintOpts): FaceTex {
  const g = paintFaceSteps(s, wM, hM, o);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** The same in steps of a few milliseconds each, so a face can be painted across frames. */
export function* paintFaceSteps(s: SignSpec, wM: number, hM: number, o: PaintOpts): Generator<void, FaceTex, void> {
  const ppm = o.ppm;
  const W = Math.max(8, Math.round(wM * ppm)), Hf = Math.max(8, Math.round(hM * ppm));
  const Hs = Math.max(2, Math.round((Hf * SWATCH) / (1 - SWATCH))), H = Hf + Hs;
  const L = layoutFace(s, wM, hM);
  const raised = s.type === 'letters';
  const m1 = mask(L, 0, W, Hf, ppm), m2 = mask(L, 1, W, Hf, ppm);
  const col2 = canvas(W, Hf);
  let hasCol = false;
  for (const r of L.rules) if (r.layer === 2) { drawRule(col2, r, ppm, r.color ?? '#000'); hasCol = true; }
  for (const r of L.runs) if (r.layer === 2) { drawRun(col2, r, ppm, r.color ?? '#000'); hasCol = true; }
  if (s.type === 'small' && s.variant === 'stickers') { stickers(col2, W, Hf, s.seed); hasCol = true; }
  const cd = hasCol ? col2.getImageData(0, 0, W, Hf).data : null;
  const fine = !o.albedoOnly;
  const on = new Uint8Array(W * Hf);
  for (let k = 0; k < W * Hf; k++) on[k] = m1[k] > 127 ? 1 : 0;
  const needDist = fine && (s.type === 'carved' || (s.type === 'pillar' && s.variant === 'paint') || raised || s.type === 'fascia' || ((s.type === 'lightbox' || (s.type === 'vertical' && s.variant === 'box')) && !ledBox(s)));
  const din = needDist ? distInside(on, W, Hf) : null;
  let dout: Float32Array | null = null;
  if (raised || (s.type === 'fascia' && fine) || ((s.type === 'lightbox' || (s.type === 'vertical' && s.variant === 'box')) && fine)) {
    const off = new Uint8Array(W * Hf);
    for (let k = 0; k < W * Hf; k++) off[k] = on[k] ? 0 : 1;
    dout = distInside(off, W, Hf);
  }
  // drop shade of hand-painted lettering: the main mask shifted down and right
  const shadeOn = s.type === 'fascia' && s.variant === 'paint' && h2(s.seed, 5, 1) < 0.6;
  const ms = shadeOn ? mask(L, 0, W, Hf, ppm, hM * 0.022 * ppm, hM * 0.022 * ppm) : null;

  const albedo = new Uint8ClampedArray(W * H * 4), orm = fine ? new Uint8ClampedArray(W * H * 4) : new Uint8ClampedArray(0);
  const hgt = fine ? new Float32Array(W * H) : new Float32Array(0);
  const bg = rgb(s.bg), fg = rgb(s.fg), acc = s.accent ? rgb(s.accent) : mix(fg, bg, 0.5);
  const age = s.age, sd = (s.seed * 31) | 0;
  const P = surface(s, { bg, fg, acc, age, sd, wM, hM, ppm, flat: !!o.flatLetters });
  const px = { c: [0, 0, 0] as RGB, h: 0, rough: 0.5, metal: 0, ao: 1, emit: 0 };
  yield;
  for (let y = 0; y < H; y++) {
    if (y % 24 === 23) yield;
    const inSw = y >= Hf;
    for (let x = 0; x < W; x++) {
      const k = y * W + x, xm = x / ppm, ym = y / ppm;
      if (inSw) P.swatch(px, x / W, xm, ym);
      else {
        const a1 = m1[k] / 255, a2 = m2[k] / 255;
        P.pixel(px, xm, ym, a1, a2, din ? din[k] / ppm : a1 * 0.004, dout ? dout[k] / ppm : 1, ms ? ms[k] / 255 : 0);
        if (cd && cd[k * 4 + 3] > 8) {
          const a = cd[k * 4 + 3] / 255;
          px.c = mix(px.c, [cd[k * 4] / 255, cd[k * 4 + 1] / 255, cd[k * 4 + 2] / 255], a * P.overlay);
        }
      }
      if (s.lamp && !inSw) px.emit = Math.max(px.emit, 0.54 * (0.16 + 0.5 * Math.exp(-ym * 2.2 / Math.max(0.3, hM))) * (0.75 + 0.25 * Math.sin((xm / wM) * Math.PI)));
      albedo[k * 4] = px.c[0] * 255; albedo[k * 4 + 1] = px.c[1] * 255; albedo[k * 4 + 2] = px.c[2] * 255; albedo[k * 4 + 3] = clamp01(px.emit) * 255;
      if (fine) {
        hgt[k] = px.h;
        orm[k * 4] = clamp01(px.ao) * 255; orm[k * 4 + 1] = clamp01(px.rough) * 255; orm[k * 4 + 2] = clamp01(px.metal) * 255; orm[k * 4 + 3] = 255;
      }
    }
  }
  const normal = fine ? new Uint8ClampedArray(W * H * 4) : new Uint8ClampedArray(0);
  if (fine) {
    yield;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        const xl = x > 0 ? k - 1 : k, xr = x < W - 1 ? k + 1 : k;
        const yu = y > 0 && y !== Hf ? k - W : k, yd = y < H - 1 && y !== Hf - 1 ? k + W : k;
        let nx = -(hgt[xr] - hgt[xl]) * ppm * (xr - xl === 2 ? 0.5 : 1), ny = -(hgt[yd] - hgt[yu]) * ppm * (yd - yu === 2 * W ? 0.5 : 1);
        const l = Math.hypot(nx, ny);
        if (l > 3) { nx *= 3 / l; ny *= 3 / l; } // steeper than ~72 degrees reads as noise
        const inv = 1 / Math.hypot(nx, ny, 1);
        normal[k * 4] = (nx * inv * 0.5 + 0.5) * 255; normal[k * 4 + 1] = (ny * inv * 0.5 + 0.5) * 255; normal[k * 4 + 2] = (inv * 0.5 + 0.5) * 255; normal[k * 4 + 3] = 255;
      }
  }
  return { w: W, h: H, albedo, normal, orm };
}

interface Px { c: RGB; h: number; rough: number; metal: number; ao: number; emit: number }
interface Surf {
  /** x, y in metres from the top-left; a1/a2 ink coverage; din/dout distance inside / outside the main lettering (m); shade = drop-shade coverage */
  pixel(p: Px, x: number, y: number, a1: number, a2: number, din: number, dout: number, shade: number): void;
  swatch(p: Px, u: number, x: number, y: number): void;
  /** how strongly the colour layer (seals, stickers) covers */
  overlay: number;
}
interface SurfIn { bg: RGB; fg: RGB; acc: RGB; age: number; sd: number; wM: number; hM: number; ppm: number; flat: boolean }

const GOLD: RGB = [0.83, 0.64, 0.27], GOLD_DULL: RGB = [0.56, 0.43, 0.2], BOLE: RGB = [0.36, 0.13, 0.07];
const DUST: RGB = [0.5, 0.47, 0.42], RUST: RGB = [0.36, 0.17, 0.07], GRIME: RGB = [0.13, 0.115, 0.1];

/** dirt that gathers under the top edge and runs down in streaks; 0..1 */
function runs(x: number, y: number, hM: number, sd: number): number {
  const top = sstep(0.09, 0, y) * (0.5 + 0.5 * vnoise(x * 60, 3, sd));
  const col = sstep(0.62, 0.9, fbm(x * 45, 0.3, 3, sd + 5));
  const len = (0.15 + 0.85 * vnoise(x * 9, 7, sd + 2)) * hM;
  return clamp01(top * 0.8 + col * sstep(len, 0, y) * 0.7);
}

function surface(s: SignSpec, I: SurfIn): Surf {
  const { bg, fg, acc, age, sd, wM, hM } = I;
  const swatchPlain = (p: Px, c: RGB, rough: number, metal: number, x: number, y: number) => {
    const n = fbm(x * 40, y * 40, 3, sd + 9);
    p.c = scale(c, 0.9 + n * 0.2); p.h = 0; p.rough = rough + (n - 0.5) * 0.2; p.metal = metal; p.ao = 1; p.emit = 0;
  };
  if (s.type === 'carved') {
    // lacquered board: near-black or oxblood ground, V-cut characters, gold leaf on a red bole
    const ground: RGB = lumOf(bg) < 0.12 ? [0.035, 0.028, 0.024] : mix(scale(bg, 0.4), [0.2, 0.025, 0.02], 0.35);
    const gold = mix(GOLD, fg, 0.25);
    const depth = Math.min(0.009, hM * 0.016); // cut depth, m
    return {
      overlay: 0.92,
      pixel(p, x, y, a1, a2, din) {
        // ground: lacquer over timber. Long grain telegraphing through, age crackle across it
        const grain = fbm(x * 6, y * 160, 3, sd) - 0.5;
        const cw = crack(x * 34 + grain * 2, y * 52, sd + 1), cw2 = crack(x * 11, y * 17, sd + 2);
        const crk = Math.max(sstep(0.028, 0.006, cw) * sstep(0.45, 0.8, fbm(x * 4, y * 4, 3, sd + 3) + age * 0.3 - 0.15) * 0.8, sstep(0.016, 0.004, cw2) * age * 0.7);
        const dull = fbm(x * 3, y * 3, 4, sd + 4);
        const dust = clamp01(sstep(0.08, 0.0, y) * 0.8 + sstep(hM - 0.05, hM, y) * 0.3) * (0.4 + 0.6 * vnoise(x * 30, y * 30, sd + 6)) * (0.4 + age * 0.6);
        let c = mix(ground, [ground[0] * 1.9 + 0.02, ground[1] * 1.6 + 0.012, ground[2] * 1.4 + 0.008], clamp01(dull * age));
        c = mix(c, scale(c, 0.35), crk);
        c = mix(c, DUST, dust * 0.5);
        let hh = grain * 0.00012 - crk * 0.00025, rough = 0.2 + age * 0.22 + dull * 0.18 + crk * 0.4 + dust * 0.4, metal = 0, ao = 1 - crk * 0.4;
        const ink = Math.max(a1, a2);
        if (ink > 0.02) {
          // the secondary lettering is cut shallower
          const dep = a1 >= a2 ? depth : depth * 0.3;
          const cut = Math.min(din, dep * 1.15); // 45 degree walls down to a flat-ish bottom
          const bottom = sstep(dep * 0.75, dep * 1.15, din);
          const wear = fbm(x * 70, y * 70, 4, sd + 11), patch = fbm(x * 9, y * 9, 3, sd + 12);
          // leaf survives in the cut, thins on the arrises and where the weather reaches
          const lost = clamp01(sstep(0.74 - age * 0.16, 0.98 - age * 0.1, wear * 0.45 + patch * 0.55 + sstep(dep * 0.25, 0, din) * 0.12)) * (a1 >= a2 ? 1 : 0.4);
          const tarn = clamp01(age * 0.75 * fbm(x * 6, y * 6, 3, sd + 13) + bottom * 0.2 * age);
          let g: RGB = mix(gold, GOLD_DULL, tarn);
          g = mix(g, BOLE, lost);
          g = mix(g, GRIME, bottom * (0.15 + age * 0.3) * (0.5 + 0.5 * wear));
          c = mix(c, g, ink);
          hh = hh * (1 - ink) - cut * ink + (wear - 0.5) * 0.00008 * ink;
          rough = rough * (1 - ink) + (0.3 + tarn * 0.25 + lost * 0.3 + bottom * 0.15) * ink;
          metal = (1 - lost) * ink;
          ao = Math.min(ao, 1 - ink * (0.25 + 0.45 * sstep(0, dep, din)));
        }
        p.c = c; p.h = hh; p.rough = rough; p.metal = metal; p.ao = ao; p.emit = 0;
      },
      swatch(p, u, x, y) { swatchPlain(p, ground, 0.3, 0, x, y); },
    };
  }
  if (s.type === 'lightbox' || (s.type === 'vertical' && s.variant === 'box')) {
    // Acrylic sheet over lamps (weather.ts lampField). Older boxes: fluorescent tubes, cut vinyl
    // lettering that has shrunk and lifts, sun-faded print; newer ones: LED modules close behind a
    // digitally printed face. Dirt runs from under the flashing, insects lie inside along the
    // bottom, birds have been on the flashing, cleaning has left hairline scratches.
    const vert = hM > wM;
    const long = vert ? hM : wM, short = vert ? wM : hM;
    const nSheet = long > 1.6 ? Math.round(long / 1.22) : 1, joint = long / nSheet;
    const joints = Array.from({ length: nSheet - 1 }, (_, i) => (i + 1) * joint);
    const leds = ledBox(s);
    const field = lampField(wM, hM, { leds, depth: boxDepth(s) - (leds ? 0.045 : 0.075), age, seed: sd, joints, vert });
    const band = s.accent ? acc : null;
    // each sheet weathered on its own; on an old box one may be a newer replacement
    const fresh = nSheet > 2 && h2(sd, 12, 3) < age * 0.4 ? Math.floor(h2(sd, 13, 3) * nSheet) : -1;
    const sheetFade = (i: number) => (i === fresh ? 0.45 : 0.8 + 0.4 * h2(i, 14, sd));
    const bugs = insects(wM, hM, age, sd, vert);
    const birds = droppings(wM, hM, age * 0.8, sd + 3, { topBias: 0.85 });
    const vinyl = !leds;
    return {
      overlay: 1,
      pixel(p, x, y, a1, a2, din, dout) {
        const al = vert ? y : x, ac = vert ? x : y;
        const sheet = Math.min(nSheet - 1, Math.floor(al / joint));
        let c = bg;
        let ink = Math.max(a1, a2), inkCol = fg;
        if (band && ac > short * 0.7) { c = band; inkCol = lumOf(band) > 0.55 ? [0.08, 0.08, 0.08] : [0.97, 0.97, 0.95]; }
        // cut vinyl shrinks with age: letters pull back from their edges, leaving a hairline of
        // adhesive that holds dirt; old vinyl crazes and chips
        let crk = 0, lift = 0;
        if (vinyl && ink > 0.02 && age > 0.4) {
          // pieces of old vinyl lost at the edges of strokes, a pale ghost of adhesive left behind
          crk = sstep(0.0035, 0.0005, din) * sstep(0.62, 0.78, fbm(x * 70, y * 70, 3, sd + 32) + (age - 0.6) * 0.3) * sstep(0.4, 0.9, age);
          ink *= 1 - crk;
        }
        if (vinyl) lift = sstep(0.0011, 0.0, dout) * (1 - a1) * age * sstep(0.45, 0.8, fbm(x * 25, y * 25, 2, sd + 8));
        // sun fade: strongest high up, by sheet
        const exp = clamp01(0.55 + 0.45 * (1 - y / hM)) * (0.75 + 0.5 * fbm(x * 1.2, y * 1.2, 3, sd));
        const fd = age * age * exp * sheetFade(sheet) * 0.75;
        c = sunFade(c, fd);
        inkCol = sunFade(inkCol, fd * 0.8);
        c = mix(c, inkCol, ink);
        // the acrylic itself yellows
        const yel = age * (0.35 + 0.65 * fbm(x * 1.5, y * 1.5, 3, sd)) * (sheet === fresh ? 0.3 : 1);
        c = [c[0] * (1 - yel * 0.03), c[1] * (1 - yel * 0.07), c[2] * (1 - yel * 0.24)];
        // dirt: a film over everything, streaks from under the flashing, dark lines at the joints
        const flm = film(x, y, wM, hM, sd) * age;
        const st = streaks(x, y, wM, hM, sd) * (0.25 + age * 0.75);
        c = mix(c, [0.4, 0.38, 0.35], flm * 0.26);
        c = mix(c, GRIME, clamp01(st * 0.55));
        // fade is never even: a cloudy mottle of paler and stronger patches
        c = mix(c, sunFade(c, 0.5), age * 0.35 * sstep(0.45, 0.8, fbm(x * 4, y * 6, 3, sd + 61)));
        let jn = 0;
        if (joints.length) { const d = Math.abs(((al + joint / 2) % joint) - joint / 2); jn = al > joint * 0.5 && al < long - joint * 0.5 ? sstep(0.004, 0.0012, d) : 0; }
        c = mix(c, scale(c, 0.42), jn);
        c = mix(c, GRIME, lift * 0.75);
        c = mix(c, mix(c, [0.75, 0.72, 0.66], 0.35), crk);
        const bug = bugAt(bugs, x, y);
        c = mix(c, scale(c, 0.55), bug * 0.45);
        const [sa, score, sh] = splatAt(birds, x, y);
        if (sa > 0) c = splatColour(c, sa, score, age);
        const scr = scratches(x, y, sd + 50, 0.25 + age * 0.5) * (0.3 + age * 0.7);
        c = mix(c, [0.8, 0.8, 0.8], scr * 0.05);
        p.c = c;
        p.h = (vinyl ? ink * 0.00009 + lift * 0.0004 : 0) - jn * 0.0008 + (fbm(x * 2.5, y * 2.5, 2, sd + 2) - 0.5) * 0.0007 + sh;
        p.rough = 0.07 + st * 0.45 + flm * 0.22 + (vinyl ? ink * 0.1 : 0) + jn * 0.3 + scr * 0.3 + sa * 0.75;
        p.metal = 0; p.ao = 1 - jn * 0.5 - lift * 0.3;
        // light through the sheet: the lamp field, blocked by insects and droppings and dirt
        let lamp = field.at(x, y);
        // by day the tubes are faint shadows against the white inside of the box
        c = scale(c, 1 - 0.05 * clamp01(lamp - 1));
        p.c = c;
        lamp *= (1 - bug * 0.9) * (1 - sa * 0.85) * (1 - st * 0.3) * (1 - flm * 0.1) * (1 - jn * 0.7);
        // (the colour the light passes through is the face material's: albedo squared, materials.ts)
        p.emit = Math.min(1, lamp * 0.6 * (1 - age * 0.12));
      },
      swatch(p, u, x, y) { swatchPlain(p, [0.62, 0.63, 0.64], 0.4, 1, x, y); },
    };
  }
  if (s.type === 'letters') {
    const plaster = s.variant === 'plaster';
    // the wall or panel behind the letters; the letters themselves are geometry near, paint far
    const capCol: RGB = s.variant === 'brass' ? mix([0.72, 0.56, 0.24], fg, 0.3) : s.variant === 'black' || plaster ? scale(fg, 0.9) : fg;
    const capMetal = s.variant === 'brass' ? 1 : 0, capRough = s.variant === 'brass' ? 0.32 : s.variant === 'acrylic' ? 0.14 : 0.45;
    return {
      overlay: 1,
      pixel(p, x, y, a1, a2, _din, dout) {
        const n = fbm(x * 4, y * 4, 4, sd), fnz = fbm(x * 90, y * 90, 3, sd + 1);
        let c: RGB = plaster ? mix(bg, scale(bg, 0.86), clamp01(n * 0.6 + (fnz - 0.5) * 0.3)) : mix(bg, desat(scale(bg, 1.08), 0.3), clamp01(age * n * 0.7));
        const dirt = (plaster ? runs(x, y, hM, sd) : streaks(x, y, wM, hM, sd + 4)) * (0.2 + age * 0.6);
        c = mix(c, GRIME, dirt * (plaster ? 0.35 : 0.4));
        // rain carries dirt and metal stain down from each letter; a clean shadow stays right behind it
        const stain = sstep(0.05, 0.0, dout) * (1 - a1) * age;
        c = mix(c, s.variant === 'brass' ? [0.3, 0.33, 0.2] : GRIME, stain * 0.3);
        c = mix(c, fg, a2 * 0.95);
        let hh = plaster ? (fnz - 0.5) * 0.0005 + (n - 0.5) * 0.001 : (fnz - 0.5) * 0.00006, rough = plaster ? 0.86 : 0.42 + age * 0.2 + dirt * 0.3, metal = 0;
        if (I.flat && a1 > 0.02) {
          c = mix(c, capCol, a1); rough = rough * (1 - a1) + capRough * a1; metal = capMetal * a1;
        } else if (!I.flat) {
          // contact shadow under a letter standing off the wall
          c = mix(c, scale(c, 0.72), Math.max(a1 * 0.5, sstep(0.012, 0, dout) * 0.25));
        }
        p.c = c; p.h = hh; p.rough = rough; p.metal = metal; p.ao = 1; p.emit = I.flat ? a1 * (s.variant === 'acrylic' ? 0.7 : 0) : 0;
        // metal letters are lit from the front by a spot lamp on the canopy edge: a soft wash over panel and letters
        if (s.variant === 'brass' || s.variant === 'black') p.emit = Math.max(p.emit, 0.22 * (0.6 + 0.4 * Math.sin((x / wM) * Math.PI)) * (1 - 0.4 * (y / hM)));
        // halo of back-lit letters on the panel (night)
        if (s.variant !== 'plaster' && s.variant !== 'acrylic') p.emit = Math.max(p.emit, sstep(0.07, 0.0, dout) * 0.42 * (I.flat ? 1 - a1 : 1));
      },
      swatch(p, u, x, y) {
        if (u < 0.5) {
          const n = fbm(x * 30, y * 30, 3, sd + 5), tar = s.variant === 'brass' ? clamp01(age * 1.2 * fbm(x * 8, y * 8, 3, sd + 6)) : 0;
          p.c = mix(scale(capCol, 0.92 + n * 0.16), [0.33, 0.27, 0.13], tar * 0.6);
          p.h = 0; p.rough = capRough + tar * 0.3 + (n - 0.5) * 0.1; p.metal = capMetal; p.ao = 1; p.emit = s.variant === 'acrylic' ? 0.7 : s.variant === 'plaster' ? 0 : 0.3;
        } else swatchPlain(p, s.variant === 'acrylic' ? [0.2, 0.2, 0.21] : scale(capCol, 0.7), s.variant === 'brass' ? 0.4 : 0.5, capMetal, x, y);
      },
    };
  }
  if (s.type === 'pillar' && s.variant !== 'plaque') {
    const tile = s.variant === 'tile';
    const T = 0.152; // tile pitch
    return {
      overlay: 1,
      pixel(p, x, y, a1, a2, din) {
        if (tile) {
          // glazed tiles with the characters fired in; grout lines, crazed glaze, the odd chipped corner
          const gx = Math.abs(((x + T / 2) % T) - T / 2), gy = Math.abs(((y + T / 2) % T) - T / 2);
          const grout = Math.max(sstep(0.0035, 0.0015, gx), sstep(0.0035, 0.0015, gy));
          const id = h2(Math.floor(x / T), Math.floor(y / T), sd);
          let c = mix(scale(bg, 0.94 + id * 0.1), fg, Math.max(a1, a2));
          const crz = sstep(0.04, 0.0, crack(x * 90, y * 90, sd + 3)) * age * 0.5;
          c = mix(c, scale(c, 0.6), crz);
          c = mix(c, [0.42, 0.4, 0.37], grout);
          p.c = mix(c, GRIME, sstep(hM - 0.4, hM, y) * 0.3 * age);
          p.h = -grout * 0.0012 - Math.min(gx, gy) * 0 + (id - 0.5) * 0.0003; p.rough = 0.08 + grout * 0.8 + crz * 0.2; p.metal = 0; p.ao = 1 - grout * 0.5; p.emit = 0;
          return;
        }
        // painted straight onto the plaster of the pier: thin paint over a rough ground, worn low down
        const fnz = fbm(x * 110, y * 110, 3, sd), n = fbm(x * 6, y * 6, 4, sd + 1);
        const wear = clamp01(sstep(0.5 - age * 0.25, 0.85, fbm(x * 38, y * 38, 4, sd + 2) * 0.75 + sstep(hM * 0.55, hM, y) * 0.35) * age * 1.3);
        const ground = mix(bg, scale(bg, 0.86), n * 0.7);
        let c = mix(ground, fg, Math.max(a1, a2 * 0.9) * (1 - wear * 0.85));
        c = mix(c, GRIME, clamp01(sstep(hM - 0.5, hM, y) * 0.35 + runs(x, y, hM, sd) * 0.25) * (0.3 + age * 0.6));
        p.c = c; p.h = (fnz - 0.5) * 0.0006 + (n - 0.5) * 0.0012 + a1 * 0.00006 * (1 - wear) - Math.min(din, 0) * 0; p.rough = 0.88 - a1 * 0.2 * (1 - wear); p.metal = 0; p.ao = 1; p.emit = 0;
      },
      swatch(p, u, x, y) { swatchPlain(p, bg, 0.8, 0, x, y); },
    };
  }
  if (s.type === 'valance' || s.type === 'banner') {
    // woven awning canvas / coated PVC banner sheet. Canvas: dyed through, fades in the sun toward
    // the top where it faces the sky, holds dirt and black mildew along the scalloped hem; PVC:
    // print fading, grime in the creases
    const banner = s.type === 'banner';
    const base: RGB = banner ? (s.variant === 'tolet' ? [0.96, 0.96, 0.94] : bg) : bg;
    const ink: RGB = banner && s.variant === 'tolet' ? [0.78, 0.06, 0.1] : fg;
    const birds = droppings(wM, hM, age * 0.7, sd + 17, { topBias: 0.5 });
    return {
      overlay: 1,
      pixel(p, x, y, a1, a2) {
        const wv = Math.sin(x * 2800) * Math.sin(y * 2800) * 0.5 + 0.5; // weave
        const n = fbm(x * 5, y * 9, 4, sd);
        // sun fade: patchy, stronger high up
        const fd = age * (0.7 + 0.3 * fbm(x * 1.5, y * 2, 3, sd + 5)) * (0.8 + 0.25 * (1 - y / hM));
        let c = sunFade(base, fd * (banner ? 0.35 : 0.45));
        const inkF = sunFade(ink, fd * 0.45);
        c = mix(c, inkF, Math.max(a1, a2 * 0.92));
        const dirt = clamp01(streaks(x, y, wM, hM, sd + 21) * 0.5 + sstep(hM * 0.7, hM, y) * 0.3 * vnoise(x * 12, 2, sd + 4)) * (0.3 + age * 0.7);
        c = mix(c, GRIME, dirt * 0.4);
        const mil = mildew(x, y, wM, hM, banner ? age * 0.6 : age, sd + 23);
        c = mix(c, [0.08, 0.08, 0.07], mil * 0.55);
        // creases where a banner was folded, holding grime
        const fold = banner ? sstep(0.006, 0.001, Math.abs(((x + 0.3) % 0.6) - 0.3)) * 0.5 : 0;
        c = mix(c, scale(c, 1.12), fold * 0.3);
        c = mix(c, GRIME, fold * age * 0.25);
        const [ba, bc, bh] = birds.length ? splatAt(birds, x, y) : [0, 0, 0];
        if (ba > 0) c = splatColour(c, ba, bc, age);
        p.c = c;
        p.h = (banner ? 0 : (wv - 0.5) * 0.00012) + fold * 0.0006 + (n - 0.5) * 0.0004 + bh;
        p.rough = banner ? 0.42 + dirt * 0.3 + fd * 0.2 : 0.9; p.metal = 0; p.ao = 1; p.emit = 0;
      },
      swatch(p, u, x, y) { swatchPlain(p, base, 0.8, 0, x, y); },
    };
  }
  if (s.type === 'small') {
    // paper, card and stickers
    const card = s.variant === 'closed', paper: RGB = card ? [0.62, 0.5, 0.36] : s.variant === 'price' ? [0.98, 0.9, 0.3] : [0.95, 0.94, 0.9];
    const ink: RGB = s.variant === 'price' ? [0.75, 0.06, 0.06] : card ? [0.1, 0.09, 0.09] : [0.1, 0.12, 0.2];
    return {
      overlay: 1,
      pixel(p, x, y, a1, a2) {
        const fnz = fbm(x * 300, y * 300, 2, sd), n = fbm(x * 14, y * 14, 3, sd + 1);
        let c = mix(paper, scale(paper, 0.86), n * (0.3 + age * 0.5));
        if (card) c = scale(c, 0.93 + 0.07 * Math.sin(y * 1500)); // corrugation showing through
        c = mix(c, sunFade(ink, age * (s.variant === 'stickers' ? 0.4 : 0.9)), Math.max(a1, a2));
        if (!card) c = sunFade(c, age * 0.35);
        p.c = c; p.h = (fnz - 0.5) * 0.00004 + (card ? Math.sin(y * 1500) * 0.00012 : 0); p.rough = s.variant === 'stickers' ? 0.25 : 0.8; p.metal = 0; p.ao = 1; p.emit = 0;
      },
      swatch(p, u, x, y) { swatchPlain(p, paper, 0.8, 0, x, y); },
    };
  }
  // ---- painted boards: fascia (hand-painted or vinyl on sheet), painted vertical boards, door plaques
  const vinyl = s.variant === 'vinyl' || s.variant === 'plaque';
  const shadeCol: RGB = lumOf(bg) > 0.5 ? scale(mix(fg, [0, 0, 0], 0.55), 1) : [0.03, 0.03, 0.03];
  const sheet = wM > 1.5 ? wM / Math.round(wM / 1.22) : 0;
  // fixings: a screw near each corner and along the top and bottom edges
  const screws: [number, number][] = [];
  if (s.type === 'fascia' || s.type === 'vertical') {
    const nx = Math.max(2, Math.round(wM / 0.6) + 1), e = Math.min(0.035, hM * 0.06);
    for (let i = 0; i < nx; i++) for (const yy of [e, hM - e]) screws.push([e + ((wM - 2 * e) * i) / (nx - 1), yy]);
    if (hM > 1) { const ny = Math.round(hM / 0.6); for (let j = 1; j < ny; j++) for (const xx of [e, wM - e]) screws.push([xx, (hM * j) / ny]); }
  }
  const band = s.accent && s.type === 'fascia' ? acc : null;
  const birds = s.type === 'fascia' || s.type === 'vertical' ? droppings(wM, hM, age, sd + 7, { topBias: 0.8 }) : [];
  return {
    overlay: 1,
    pixel(p, x, y, a1, a2, din, dout, shade) {
      const n = fbm(x * 3, y * 3, 4, sd), fnz = fbm(x * 120, y * 120, 3, sd + 1), brush = fbm(x * 8, y * 260, 2, sd + 2);
      // chalking: the binder weathers out, colour goes pale and flat in blotches from the top down
      const chalk = clamp01(age * (0.25 + 0.9 * sstep(0.3, 0.75, n) + 0.3 * sstep(hM * 0.6, 0, y))) * (vinyl ? 0.45 : 1);
      let base = bg;
      if (band && y > hM * 0.72) base = band;
      let c = mix(base, desat(mix(base, [0.9, 0.9, 0.88], 0.35), 0.35), chalk * 0.75);
      if (!vinyl) c = scale(c, 0.97 + (brush - 0.5) * 0.08);
      if (shade > 0.02) c = mix(c, shadeCol, shade * 0.9);
      let ink = a1, inkCol = band && y > hM * 0.72 ? (lumOf(band) > 0.55 ? ([0.08, 0.08, 0.08] as RGB) : ([0.97, 0.97, 0.95] as RGB)) : fg;
      if (a2 > ink) { ink = a2; }
      // hand lettering: one coat, the brush running thin at the ends of strokes
      const thin = vinyl ? 0 : clamp01((fbm(x * 55, y * 55, 3, sd + 3) - 0.55) * 2.2) * (0.25 + age * 0.5);
      inkCol = mix(inkCol, desat(mix(inkCol, [0.9, 0.9, 0.88], 0.3), 0.3), chalk * 0.6);
      // cut vinyl on an old board: pieces peeled away from stroke ends and edges, the paint under
      // them still unfaded (a ghost of the letter) with a rim of adhesive; a shrink line round the rest
      let peel = 0, ghost = 0, rim = 0;
      if (vinyl && age > 0.35 && s.type !== 'pillar') {
        const pn = fbm(x * 45, y * 45, 3, sd + 33) + (age - 0.6) * 0.35 + sstep(0.006, 0, din) * 0.12;
        peel = ink * sstep(0.72, 0.77, pn);
        ghost = peel;
        rim = sstep(0.0012, 0, dout) * (1 - a1) * age * 0.8 + ink * sstep(0.71, 0.725, pn) * (1 - sstep(0.725, 0.74, pn));
      }
      c = mix(c, inkCol, ink * (1 - thin) * (1 - peel));
      if (ghost > 0) c = mix(c, mix(base, scale(base, 0.94), 0.5), ghost * chalk * 0.9);
      if (rim > 0) c = mix(c, [0.32, 0.3, 0.26], clamp01(rim) * 0.6);
      // peeling at edges and around fixings on old boards
      const edgeD = Math.min(x, y, wM - x, hM - y);
      // paint lets go where water gets behind it: the edges, the sheet joints and round the fixings;
      // out in the field only the odd blister on a very old board
      let jd = 1;
      if (sheet) jd = Math.abs(((x + sheet / 2) % sheet) - sheet / 2);
      let sd2 = 1;
      for (const [sx, sy] of screws) { const dx = x - sx, dy = y - sy; if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) sd2 = Math.min(sd2, Math.hypot(dx, dy)); }
      const weak = Math.max(sstep(0.022, 0, edgeD), sstep(0.012, 0, jd) * 0.8, sstep(0.022, 0.004, sd2) * 0.9, sstep(0.9, 1, age) * 0.2);
      const flake = sstep(0.7, 0.76, fbm(x * 34, y * 34, 4, sd + 4) * 0.75 + weak * 0.28 * sstep(0.45, 0.65, fbm(x * 6, y * 6, 2, sd + 15)) + (age - 0.5) * 0.18) * sstep(0.35, 0.8, age) * (weak > 0.05 ? 1 : 0.15);
      let hh = (fnz - 0.5) * 0.00005 + (vinyl ? ink * 0.0001 : ink * 0.00004 + (brush - 0.5) * 0.00003), rough = vinyl ? 0.32 + chalk * 0.3 : 0.48 + chalk * 0.4, metal = 0, ao = 1;
      let rust = 0, head = 0;
      for (const [sx, sy] of screws) {
        const dx = x - sx, dy = y - sy;
        if (Math.abs(dx) > 0.04 || dy < -0.02 || dy > 0.4) continue;
        const r = Math.hypot(dx, dy);
        head = Math.max(head, sstep(0.0045, 0.0035, r));
        // bloom round the head and a streak below it
        const sdz = h2(Math.round(sx * 1000), Math.round(sy * 1000), sd);
        if (sdz > 1 - age * 0.9) rust = Math.max(rust, sstep(0.018 * sdz, 0.004, r) * 0.9, sstep(0.007 + dy * 0.03, 0, Math.abs(dx + (vnoise(y * 80, sx * 90, sd) - 0.5) * 0.004)) * sstep(0.06 + sdz * 0.3, 0, dy) * (dy > 0 ? 0.75 : 0));
      }
      if (flake > 0.01) { c = mix(c, mix([0.55, 0.55, 0.53], RUST, sstep(0.3, 0.8, fbm(x * 20, y * 20, 2, sd + 6))), flake); hh -= flake * 0.00018; rough = rough * (1 - flake) + 0.7 * flake; }
      c = mix(c, RUST, rust * (0.5 + 0.5 * fbm(x * 200, y * 200, 2, sd + 7)));
      rough += rust * 0.3;
      if (head > 0) { c = mix(c, [0.4, 0.38, 0.35], head); hh += head * 0.0012; metal = head * 0.8 * (1 - rust); rough = rough * (1 - head) + 0.45 * head; ao = 1 - sstep(0.0035, 0.006, Math.sqrt(head)) * 0; }
      let jn = 0;
      if (sheet) { const d = Math.abs(((x + sheet / 2) % sheet) - sheet / 2); jn = x > sheet * 0.5 && x < wM - sheet * 0.5 ? sstep(0.0025, 0.0008, d) : 0; }
      c = mix(c, scale(c, 0.5), jn);
      const dirt = Math.max(runs(x, y, hM, sd) * 0.6, streaks(x, y, wM, hM, sd + 9)) * (0.2 + age * 0.7);
      c = mix(c, GRIME, dirt * 0.45);
      const [ba, bcore, bh] = birds.length ? splatAt(birds, x, y) : [0, 0, 0];
      if (ba > 0) { c = splatColour(c, ba, bcore, age); hh += bh; rough = rough * (1 - ba) + 0.85 * ba; }
      if (peel > 0) hh -= peel * 0.00008;
      p.c = c; p.h = hh - jn * 0.0006 + (n - 0.5) * 0.0005; p.rough = rough + dirt * 0.25; p.metal = metal; p.ao = ao - jn * 0.4; p.emit = 0;
    },
    swatch(p, u, x, y) { swatchPlain(p, scale(bg, 0.8), 0.6, 0, x, y); },
  };
}

/** payment and notice stickers on a glass door: generic marks with invented names */
function stickers(g: CanvasRenderingContext2D, W: number, H: number, seed: number) {
  const R = rnd(seed * 13 + 5);
  const u = W / 4;
  const items: [string, string, string, FaceId][] = [['TAPGO', '#0a6e5c', '#ffffff', 'grot'], ['LIONCARD', '#b3201c', '#ffe7a0', 'cond'], ['QuikQR', '#f2b21c', '#1a1a1a', 'grot'], ['PUSH', '#1f3f7a', '#ffffff', 'gothic'], ['SCAN TO PAY', '#ffffff', '#222222', 'cond'], ['扫码付款', '#ffffff', '#c8102e', 'hei']];
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#222'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = fontCss('cond', u * 0.34);
  g.fillText('WE ACCEPT', W / 2, u * 0.32);
  let x = u * 0.15, y = u * 0.62;
  for (let i = 0; i < 6 && y + u * 0.6 < H; i++) {
    const it = items[Math.floor(R() * items.length)], w = u * (1.3 + R() * 0.5), h = u * (0.5 + R() * 0.25);
    if (x + w > W) { x = u * 0.15 + R() * u * 0.2; y += u * 0.95; if (y + h > H) break; }
    g.save();
    g.translate(x + w / 2, y + h / 2); g.rotate((R() - 0.5) * 0.06);
    g.fillStyle = it[1]; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h * 0.12); g.fill();
    g.fillStyle = it[2]; g.textAlign = 'center'; g.textBaseline = 'middle';
    let px = h * 0.5; g.font = fontCss(it[3], px);
    const tw = g.measureText(it[0]).width; if (tw > w * 0.84) { px *= (w * 0.84) / tw; g.font = fontCss(it[3], px); }
    g.fillText(it[0], 0, h * 0.04);
    g.restore();
    x += w + u * 0.2;
  }
}

/** every character the painter itself adds (for the font subset check) */
export const PAINTER_FACES = Object.keys(FACES);
