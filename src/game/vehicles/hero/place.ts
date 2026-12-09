// Finding places on the skin: by chart position (key row I, feature column J) or by casting a ray along a
// principal axis (the way a point is read off a side, front, rear or plan view).
import { priusSkin } from './skin';
import { cross, norm, sub, type V3 } from './surf';

export interface Frame { p: V3; /** outward normal */ n: V3; /** along the car, toward the tail */ t: V3; /** up the section */ b: V3; u: number; v: number }

function frameUV(u: number, v: number): Frame {
  const S = priusSkin().surface, h = 1e-4;
  const p = S.fn(u, v), n = S.normal(u, v);
  let t = norm(sub(S.fn(Math.min(1, u + h), v), S.fn(Math.max(0, u - h), v)));
  t = norm(sub(t, [n[0] * (t[0] * n[0] + t[1] * n[1] + t[2] * n[2]), n[1] * (t[0] * n[0] + t[1] * n[1] + t[2] * n[2]), n[2] * (t[0] * n[0] + t[1] * n[1] + t[2] * n[2])]));
  return { p, n, t, b: cross(n, t), u, v };
}
/** Frame of the skin at chart position (I, J). */
export function skinFrame(I: number, J: number): Frame {
  const net = priusSkin();
  return frameUV(net.uOf(I), net.vOf(J));
}

let samples: { u: number; v: number; p: V3; n: V3 }[] | null = null;
function grid() {
  if (samples) return samples;
  const S = priusSkin().surface;
  samples = [];
  const NU = 420, NV = 150;
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = i / NU, v = j / NV; samples.push({ u, v, p: S.fn(u, v), n: S.normal(u, v) }); }
  return samples;
}
/** Where a ray along -axis (seen from +axis; `sign` -1 looks from the other side) through the two given
 *  coordinates meets the left half of the skin. view 'side': (z, y) seen from +x; 'front': (x, y) from +z;
 *  'rear': (x, y) from -z; 'top': (x, z) from above. */
export function cast(view: 'side' | 'front' | 'rear' | 'top', a: number, b: number): Frame {
  const S = priusSkin().surface;
  const ax = view === 'side' ? 0 : view === 'top' ? 1 : 2, sg = view === 'rear' ? -1 : 1;
  const pa = view === 'side' ? 2 : 0, pb = view === 'top' ? 2 : 1;
  let best = -1, bd = Infinity;
  const g = grid();
  for (let k = 0; k < g.length; k++) {
    const s = g[k];
    if (s.n[ax] * sg < 0.05) continue;
    const d = (s.p[pa] - a) ** 2 + (s.p[pb] - b) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  let u = g[best].u, v = g[best].v;
  for (let it = 0; it < 12; it++) {
    const h = 1e-4, p = S.fn(u, v), pu = S.fn(Math.min(1, u + h), v), pv = S.fn(u, Math.min(1, v + h));
    const a11 = (pu[pa] - p[pa]) / h, a12 = (pv[pa] - p[pa]) / h, a21 = (pu[pb] - p[pb]) / h, a22 = (pv[pb] - p[pb]) / h;
    const r1 = a - p[pa], r2 = b - p[pb], det = a11 * a22 - a12 * a21;
    if (Math.abs(det) < 1e-12) break;
    const du = (r1 * a22 - r2 * a12) / det, dv = (a11 * r2 - a21 * r1) / det;
    u = Math.min(1, Math.max(0, u + Math.max(-0.02, Math.min(0.02, du))));
    v = Math.min(1, Math.max(0, v + Math.max(-0.04, Math.min(0.04, dv))));
    if (Math.abs(r1) + Math.abs(r2) < 2e-6) break;
  }
  return frameUV(u, v);
}
/** A point `depth` behind the skin at a frame. */
export const behind = (f: Frame, depth: number): V3 => [f.p[0] - f.n[0] * depth, f.p[1] - f.n[1] * depth, f.p[2] - f.n[2] * depth];
