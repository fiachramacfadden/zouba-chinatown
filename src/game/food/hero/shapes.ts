import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3 } from './noise';

// Shape helpers for the hero food. Sizes in millimetres in, metres out (MM).
export const MM = 0.001;

/**
 * A box with rounded edges whose surface is pushed about by smooth noise: pats of butter, a layer
 * of jam, an ice cube. `seg` is the lattice spacing in mm. `warp(p, n)` may move a point further.
 */
export function softBox(w: number, h: number, d: number, r: number, seg: number, amp: number, seed: number, freq = 0.12, warp?: (p: THREE.Vector3, n: THREE.Vector3) => void): THREE.BufferGeometry {
  const g0 = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / seg)), Math.max(1, Math.round(h / seg)), Math.max(1, Math.round(d / seg)));
  g0.deleteAttribute('uv');
  g0.deleteAttribute('normal');
  const g = mergeVertices(g0, 1e-4);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.min(hx, Math.max(-hx, v.x)), Math.min(hy, Math.max(-hy, v.y)), Math.min(hz, Math.max(-hz, v.z)));
    n.subVectors(v, c);
    if (n.lengthSq() > 1e-9) { n.normalize(); v.copy(c).addScaledVector(n, r); } else n.set(0, 1, 0);
    const k = (fbm3(v.x * freq + seed, v.y * freq, v.z * freq, 3, seed) - 0.5) * 2 * amp;
    v.addScaledVector(n, k);
    if (warp) warp(v, n);
    p.setXYZ(i, v.x * MM, v.y * MM, v.z * MM);
  }
  g.computeVertexNormals();
  return g;
}

/** Catmull-Rom through profile points [r, y] (mm), `sub` points per span; sharp corners where a point is repeated. */
export function smoothProfile(pts: [number, number][], sub = 6): [number, number][] {
  const out: [number, number][] = [];
  const P = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([Math.max(0, f(p0[0], p1[0], p2[0], p3[0])), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * A turned form from a profile [r, y] in mm (ordered so the outside faces out: walk the profile
 * with the solid on the left). Attributes: uv = (angle 0..1, arc length 0..1), aProf = (arc length
 * mm, radius mm, height mm). `wobble(a, r, y)` may return an offset [dr, dy] in mm (hand-made ware).
 */
export function lathe(profile: [number, number][], radial: number, wobble?: (a: number, r: number, y: number) => [number, number]): THREE.BufferGeometry {
  const n = profile.length;
  const pos = new Float32Array((radial + 1) * n * 3), uv = new Float32Array((radial + 1) * n * 2), prof = new Float32Array((radial + 1) * n * 3);
  const arc = [0];
  for (let i = 1; i < n; i++) arc.push(arc[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  const total = arc[n - 1] || 1;
  for (let j = 0; j <= radial; j++) {
    const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < n; i++) {
      let [r, y] = profile[i];
      if (wobble && r > 0) { const w = wobble(j === radial ? 0 : a, r, y); r += w[0]; y += w[1]; }
      const o = j * n + i;
      pos[o * 3] = r * c * MM; pos[o * 3 + 1] = y * MM; pos[o * 3 + 2] = r * s * MM;
      uv[o * 2] = j / radial; uv[o * 2 + 1] = arc[i] / total;
      prof[o * 3] = arc[i]; prof[o * 3 + 1] = profile[i][0]; prof[o * 3 + 2] = profile[i][1];
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < radial; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (profile[i][0] === 0 && profile[i + 1][0] === 0) continue;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aProf', new THREE.BufferAttribute(prof, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // the seam: the first and last column are the same points, so share their normals
  const nor = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) {
    const a = i, b = radial * n + i;
    const x = nor.getX(a) + nor.getX(b), y = nor.getY(a) + nor.getY(b), z = nor.getZ(a) + nor.getZ(b), l = Math.hypot(x, y, z) || 1;
    nor.setXYZ(a, x / l, y / l, z / l); nor.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

export function triCount(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.attributes.position.count) / 3;
}
