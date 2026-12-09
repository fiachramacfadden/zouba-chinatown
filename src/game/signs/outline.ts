import { layoutFace, mask } from './paint';
import type { SignSpec } from './spec';

// Outlines of a face's main lettering, traced from the same layout the face is painted with:
// raised letters (sign type 4) are built from these, so the geometry and the paint always agree.

export interface Outline { outer: [number, number][]; holes: [number, number][][] }

/** Douglas-Peucker on an open run */
function dp(pts: [number, number][], tol: number): [number, number][] {
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let md = 0, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / l; if (d > md) { md = d; mi = i; } }
    if (md > tol && mi > 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 8) return pts;
  let far = 0, fd = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
  const a = dp(pts.slice(0, far + 1), tol), b = dp(pts.slice(far).concat([pts[0]]), tol);
  return a.concat(b.slice(1, -1));
}
const areaOf = (p: [number, number][]) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
function inside(p: [number, number][], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}

/**
 * Outlines in metres from the face's top-left (y down). tol: how far (m) an outline may stray
 * from the glyph (smaller = more vertices).
 */
export function letterOutlines(s: SignSpec, wM: number, hM: number, tol: number): Outline[] {
  const L = layoutFace(s, wM, hM);
  const maxEm = Math.max(0.05, ...L.runs.filter((r) => r.layer === 0).map((r) => r.em));
  const ppm = Math.min(900, Math.max(120, 150 / maxEm)), W = Math.round(wM * ppm) + 2, H = Math.round(hM * ppm) + 2;
  const mk = mask(L, 0, W, H, ppm, 1, 1);
  const at = (x: number, y: number) => mk[y * W + x];
  // marching squares, the inside kept on the same hand of every segment.
  // edge ids: top of cell (x, y) = 2 (y W + x), left of cell (x, y) = 2 (y W + x) + 1
  const next = new Map<number, number>(), pt = new Map<number, [number, number]>();
  const ISO = 127.5;
  const lerp = (a: number, b: number) => (ISO - a) / (b - a || 1e-6);
  for (let y = 0; y < H - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), d = at(x, y + 1);
      const k = (a > ISO ? 8 : 0) | (b > ISO ? 4 : 0) | (c > ISO ? 2 : 0) | (d > ISO ? 1 : 0);
      if (k === 0 || k === 15) continue;
      const Te = 2 * (y * W + x), Be = 2 * ((y + 1) * W + x), Le = Te + 1, Re = 2 * (y * W + x + 1) + 1;
      const P = (e: number): [number, number] => (e === Te ? [x + lerp(a, b), y] : e === Be ? [x + lerp(d, c), y + 1] : e === Le ? [x, y + lerp(a, d)] : [x + 1, y + lerp(b, c)]);
      const seg = (f: number, t: number) => { next.set(f, t); pt.set(f, P(f)); };
      switch (k) {
        case 1: seg(Le, Be); break; case 2: seg(Be, Re); break; case 3: seg(Le, Re); break; case 4: seg(Re, Te); break;
        case 5: seg(Le, Te); seg(Re, Be); break; case 6: seg(Be, Te); break; case 7: seg(Le, Te); break; case 8: seg(Te, Le); break;
        case 9: seg(Te, Be); break; case 10: seg(Te, Re); seg(Be, Le); break; case 11: seg(Te, Re); break; case 12: seg(Re, Le); break;
        case 13: seg(Re, Be); break; case 14: seg(Be, Le); break;
      }
    }
  const loops: [number, number][][] = [];
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: [number, number][] = [];
    let e: number | undefined = start;
    while (e !== undefined && !seen.has(e)) {
      seen.add(e);
      loop.push(pt.get(e)!);
      e = next.get(e);
    }
    if (loop.length < 6) continue;
    const sp = simplify(loop, tol * ppm).map(([x, y]) => [(x - 1) / ppm, (y - 1) / ppm] as [number, number]);
    if (sp.length >= 3 && Math.abs(areaOf(sp)) > 4e-6) loops.push(sp);
  }
  loops.sort((p, q) => Math.abs(areaOf(q)) - Math.abs(areaOf(p)));
  const out: Outline[] = [], owner: (Outline | null)[] = [];
  loops.forEach((lp, i) => {
    let depth = 0, parent = -1;
    for (let j = i - 1; j >= 0; j--) if (inside(loops[j], lp[0][0], lp[0][1])) { depth++; if (parent < 0) parent = j; }
    if (depth % 2 === 0) { const o: Outline = { outer: lp, holes: [] }; out.push(o); owner.push(o); }
    else { owner.push(null); (owner[parent] ?? out[out.length - 1])?.holes.push(lp); }
  });
  return out;
}

/**
 * Centre lines of the main lettering, for neon tube bent to follow the strokes: the lettering mask
 * thinned to one pixel (Zhang-Suen), traced into runs between ends and junctions, simplified and
 * smoothed. Metres from the face's top-left (y down). Runs shorter than `minLen` are dropped; strokes
 * narrower than `minStroke` carry no tube (a tube cannot be bent that tight).
 */
export function letterSkeleton(s: SignSpec, wM: number, hM: number, minLen = 0.03, minStroke = 0.018): [number, number][][] {
  const L = layoutFace(s, wM, hM);
  const ppm = 220, W = Math.round(wM * ppm) + 2, H = Math.round(hM * ppm) + 2;
  const mk = mask(L, 0, W, H, ppm, 1, 1);
  const on = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) on[k] = mk[k] > 127 ? 1 : 0;
  // stroke half-width at every pixel (chamfer distance, good enough to judge width)
  const dist = new Float32Array(W * H);
  for (let k = 0; k < W * H; k++) dist[k] = on[k] ? 1e6 : 0;
  for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; if (dist[k]) dist[k] = Math.min(dist[k], dist[k - 1] + 1, dist[k - W] + 1, dist[k - W - 1] + 1.414, dist[k - W + 1] + 1.414); }
  for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x > 0; x--) { const k = y * W + x; if (dist[k]) dist[k] = Math.min(dist[k], dist[k + 1] + 1, dist[k + W] + 1, dist[k + W + 1] + 1.414, dist[k + W - 1] + 1.414); }
  // Zhang-Suen thinning
  const nb = (k: number) => [on[k - W], on[k - W + 1], on[k + 1], on[k + W + 1], on[k + W], on[k + W - 1], on[k - 1], on[k - W - 1]];
  for (let changed = true; changed; ) {
    changed = false;
    for (const step of [0, 1]) {
      const del: number[] = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const k = y * W + x;
        if (!on[k]) continue;
        const p = nb(k), b = p.reduce((a, v) => a + v, 0);
        if (b < 2 || b > 6) continue;
        let a = 0;
        for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) a++;
        if (a !== 1) continue;
        if (step === 0 ? p[0] * p[2] * p[4] || p[2] * p[4] * p[6] : p[0] * p[2] * p[6] || p[0] * p[4] * p[6]) continue;
        del.push(k);
      }
      for (const k of del) on[k] = 0;
      if (del.length) changed = true;
    }
  }
  const N8 = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
  const deg = (k: number) => N8.reduce((a, d) => a + on[k + d], 0);
  const seen = new Set<string>();
  const edge = (a: number, b: number) => (a < b ? a + ':' + b : b + ':' + a);
  const runs: number[][] = [];
  const walk = (start: number, first: number) => {
    const path = [start];
    let prev = start, cur = first;
    seen.add(edge(prev, cur));
    for (;;) {
      path.push(cur);
      if (deg(cur) !== 2) break;
      const nx = N8.map((d) => cur + d).find((k) => on[k] && k !== prev && !seen.has(edge(cur, k)));
      if (nx === undefined) break;
      seen.add(edge(cur, nx));
      prev = cur; cur = nx;
      if (cur === start) { path.push(cur); break; }
    }
    runs.push(path);
  };
  for (let k = 0; k < W * H; k++) if (on[k] && deg(k) !== 2) for (const d of N8) if (on[k + d] && !seen.has(edge(k, k + d))) walk(k, k + d);
  for (let k = 0; k < W * H; k++) if (on[k] && deg(k) === 2) for (const d of N8) if (on[k + d] && !seen.has(edge(k, k + d))) walk(k, k + d); // closed loops (O, 口)
  const out: [number, number][][] = [];
  for (const r of runs) {
    let pts: [number, number][] = r.map((k) => [((k % W) - 1) / ppm, (Math.floor(k / W) - 1) / ppm]);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (len < minLen) continue;
    const wid = (r.reduce((a, k) => a + dist[k], 0) / r.length) * 2 / ppm;
    if (wid < minStroke) continue;
    pts = dp(pts, 0.003);
    // one pass of corner cutting so the tube bends rather than kinks
    if (pts.length > 2) {
      const sm: [number, number][] = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        if (i > 0) sm.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
        if (i < pts.length - 2) sm.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
      }
      sm.push(pts[pts.length - 1]);
      pts = sm;
    }
    out.push(pts);
  }
  return out;
}
