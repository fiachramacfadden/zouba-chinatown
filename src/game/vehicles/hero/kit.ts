// Small-part kit for the hero vehicles: turned parts, tubes, rounded boxes, extrusions, placement on a frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { P2, V3 } from './surf';

export const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

/** Matrix taking local (x, y, z) to a frame at p with local z along `n` and local x along `t` (made square to n). */
export function frame(p: V3, n: V3, t: V3): THREE.Matrix4 {
  const z = v3(n).normalize();
  const x = v3(t).addScaledVector(z, -v3(t).dot(z)).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(v3(p));
}
export const at = (g: THREE.BufferGeometry, m: THREE.Matrix4) => g.applyMatrix4(m);
export const move = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);

/** Merge geometries (all made non-indexed with position, normal, uv). */
export function merge(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const list = gs.filter(Boolean).map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    if (!n.getAttribute('normal')) n.computeVertexNormals();
    if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
    return n;
  });
  if (list.length === 0) return new THREE.BufferGeometry();
  return mergeGeometries(list, false)!;
}

/** Turned part about local z: profile of [radius, z]; consecutive equal points make a hard edge. */
export function lathe(profile: P2[], seg = 32, arc = Math.PI * 2, start = 0): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  // split into smooth runs at repeated points
  const runs: P2[][] = [[]];
  for (let i = 0; i < profile.length; i++) {
    const p = profile[i], q = profile[i - 1];
    if (q && Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9) runs.push([]);
    runs[runs.length - 1].push(p);
  }
  for (const run of runs) {
    if (run.length < 2) continue;
    const base = pos.length / 3;
    const n = run.length;
    for (let i = 0; i < n; i++) {
      const a = run[Math.max(0, i - 1)], b = run[Math.min(n - 1, i + 1)];
      // profile travels (dr, dz); outward normal is (dz, -dr) for a profile drawn with increasing z on the outside
      let nr = b[1] - a[1], nz = -(b[0] - a[0]);
      const l = Math.hypot(nr, nz) || 1;
      nr /= l; nz /= l;
      for (let k = 0; k <= seg; k++) {
        const th = start + (arc * k) / seg, c = Math.cos(th), s = Math.sin(th);
        pos.push(run[i][0] * c, run[i][0] * s, run[i][1]);
        nrm.push(nr * c, nr * s, nz);
        uv.push(k / seg, i / (n - 1));
      }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
      const a = base + i * (seg + 1) + k, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Round tube through points (smoothed). */
export function tube(points: V3[], r: number, seg = 10, closed = false, per = 6): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(points.map(v3), closed, 'centripetal');
  return new THREE.TubeGeometry(c, Math.max(4, points.length * per), r, seg, closed);
}
/** Box with rounded edges, centred. */
export const rbox = (w: number, h: number, d: number, r: number, seg = 3): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5, d / 2 - 1e-5));

/** Flat outline (CCW, in local xy) extruded along +z by `depth` with a rounded front edge of radius `bevel`. */
export function slab(pts: P2[], depth: number, bevel = 0.0008, holes: P2[][] = []): THREE.BufferGeometry {
  const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
  const b = Math.min(bevel, depth / 2.2);
  const g = new THREE.ExtrudeGeometry(sh, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, b);
  return g;
}
/** Ellipse outline points. */
export const ellipse = (rx: number, ry: number, n = 40): P2[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * rx, Math.sin((i / n) * Math.PI * 2) * ry] as P2);
/** Rounded rectangle outline points (CCW). */
export function rrect(w: number, h: number, r: number, n = 6): P2[] {
  const out: P2[] = [];
  const cs: [number, number, number][] = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, Math.PI * 1.5]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (Math.PI / 2); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return out;
}

/** Mirror image in the plane x = 0 (winding and normals kept right). */
export function mirrorX(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const m = (g.index ? g.toNonIndexed() : g.clone());
  const p = m.getAttribute('position') as THREE.BufferAttribute, n = m.getAttribute('normal') as THREE.BufferAttribute | undefined;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); if (n) n.setX(i, -n.getX(i)); }
  for (const name of Object.keys(m.attributes)) {
    const a = m.getAttribute(name) as THREE.BufferAttribute, k = a.itemSize, arr = a.array as Float32Array;
    for (let t = 0; t < a.count; t += 3) for (let c = 0; c < k; c++) { const x = arr[(t + 1) * k + c]; arr[(t + 1) * k + c] = arr[(t + 2) * k + c]; arr[(t + 2) * k + c] = x; }
  }
  return m;
}
