import * as THREE from 'three';
import { hexBolt, Mesher, ObjectLod, rbox, RT, T, type DetailObject, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Street-name blade, from the Maxwell Rd photograph (docs/objects/REFS.md, object 3): not a thin
 * plate but an aluminium box about 60 mm deep, green on both faces, with a grey edge band all
 * round. The end at the pole is square and the free end is rounded (the owner's rule for these
 * signs). The lettering, border line and the Chinese plate's text stay the game's sign-face
 * planes (ltaSignFaces.ts streetNameFace), which sit 1 mm off each face of the box.
 *
 * A blade of any length is two instanced pieces: `body` (1 m long from x = 0, scaled along x to
 * the straight length) and `cap` (the half-round end, moved to the end of the body). `cleat` is
 * the angle bracket with two bolts that fixes the square end to the pole's arm.
 * Heights: 0.22 m (English plate) and 0.20 m (Chinese plate): pass `h`.
 *
 * Triangles per blade (body + cap, measured): LOD 0 692; LOD 1 248; LOD 2 132. Cleat: 540 / 216 / 216.
 * Textures: one 512 set `ssign` (albedo, normal, ORM) and the shared powder-coat detail tile.
 */
export const SSIGN_RECTS = {
  body: [0, 0, 512, 232],
  capFace: [0, 236, 124, 124],
  capFaceB: [128, 236, 124, 124],
  capEdge: [256, 236, 256, 44],
  cleat: [256, 284, 256, 76],
  bolt: [0, 364, 64, 64],
} satisfies Record<string, Rect>;
export const SSIGN = { depth: 0.06, en: 0.22, cn: 0.2 };
type Q = 0 | 1 | 2;

function body(q: Q, h: number): THREE.BufferGeometry {
  const m = new Mesher(512);
  rbox(m, 1, h, SSIGN.depth, q === 2 ? 0.0005 : 0.005, SSIGN_RECTS.body, T(0.5, 0, 0), { seg: q === 0 ? 2 : 1 });
  return m.build();
}

function cap(q: Q, h: number): THREE.BufferGeometry {
  const m = new Mesher(512);
  const R = SSIGN_RECTS, r = h / 2, d = SSIGN.depth / 2, n = q === 0 ? 28 : q === 1 ? 10 : 4, e = q === 2 ? 0 : 0.005;
  // edge band with a small arris to each face
  const prof = e ? [[-d, r - e], [-d + e * 0.3, r - e * 0.3], [-d + e, r], [d - e, r], [d - e * 0.3, r - e * 0.3], [d, r - e]] : [[-d, r], [d, r]];
  m.grid(n, prof.length - 1, (u, v, out) => {
    const a = -Math.PI / 2 + Math.min(1, Math.max(0, u)) * Math.PI;
    const x = Math.min(prof.length - 1 - 1e-6, Math.max(0, v) * (prof.length - 1)), i = Math.floor(x), f = x - i;
    const z = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, rr = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f;
    out.set(Math.cos(a) * rr, -Math.sin(a) * rr, z);
  }, R.capEdge, Math.PI * r, SSIGN.depth, { flip: true });
  // the two half-disc faces
  for (const s of [1, -1]) {
    m.grid(n, 1, (u, v, out) => {
      const a = -Math.PI / 2 + Math.min(1, Math.max(0, u)) * Math.PI;
      out.set(Math.cos(a) * (r - e) * v, s * Math.sin(a) * (r - e) * v, s * d);
    }, s > 0 ? R.capFace : R.capFaceB, r, r, { flip: true, normal: (_u, _v, o) => o.set(0, 0, -s) });
  }
  return m.build();
}

function cleat(q: Q): THREE.BufferGeometry {
  const m = new Mesher(512);
  const R = SSIGN_RECTS;
  // angle cleat 40 x 40 x 4, 50 long: one leg on the blade's square end, one on the arm
  rbox(m, 0.004, 0.05, 0.044, 0.001, R.cleat, T(-0.002, 0, 0), { seg: 1 });
  rbox(m, 0.04, 0.05, 0.004, 0.001, R.cleat, T(-0.022, 0, -0.022), { seg: 1 });
  if (q === 2) return m.build();
  if (q === 0) {
    hexBolt(m, 0.013, 0.006, R.bolt, RT(-0.004, 0, 0.008, 0, 0, Math.PI / 2), { washer: 0.011 });
    hexBolt(m, 0.013, 0.006, R.bolt, RT(-0.024, 0, -0.024, -Math.PI / 2, 0, 0), { washer: 0.011, stud: 0.005 });
  }
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
export function streetSignGeometry(part: 'body' | 'cap' | 'cleat', q: Q, h = SSIGN.en): THREE.BufferGeometry {
  const k = part + q + h;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'body' ? body(q, h) : part === 'cap' ? cap(q, h) : cleat(q)));
  return g;
}

/** One instanced piece of the blade family. */
export function buildStreetSignPart(part: 'body' | 'cap' | 'cleat', h = SSIGN.en): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name: 'ssign' + part, geometry: streetSignGeometry(part, q, h), material: objectMaterial({ set: 'ssign', finish: 'powder', level: q, detailStrength: 0.5, farRoughness: 0.55 }) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [10, 36], setNight() {} };
}
