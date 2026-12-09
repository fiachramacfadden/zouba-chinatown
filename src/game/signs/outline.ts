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
