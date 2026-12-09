import * as THREE from 'three';
import { hexBolt, Mesher, ObjectLod, rbox, RT, T, type DetailObject, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Street-name plate, to the owner's measurements of three photographs (docs/objects/REFS.md,
 * object 3): a flat green plate of constant height whose length follows the name. The end at the
 * post is square; the free end is NOT a half-round: its two corners are rounded with a radius of
 * `SSIGN.corner` x plate height (0.30), which leaves a short straight vertical edge between them
 * (0.40 of the height). The plate is thin sheet with a folded edge, 22 mm deep, with a pale grey
 * edge band. English above, Chinese beneath, the same height and length, `SSIGN.gap` apart. The
 * lettering, border line and green of each face are the game's sign-face planes
 * (ltaSignFaces.ts streetNameFace), 1 mm off each face of the plate.
 *
 * A plate of any length is two instanced pieces: `body` (1 m long from x = 0, scaled along x to
 * the straight length, which is length - corner x height) and `cap` (the free end with its two
 * rounded corners, moved to the end of the body). `cleat` is the holder: a pale box-section
 * sleeve, `SSIGN.holder` long, that the square end of the plate slides into, with two fixings a
 * side, fixed to the side of the post by the arm and bands the sign system already draws.
 *
 * Triangles per plate (body + cap, measured): LOD 0 374; LOD 1 178; LOD 2 38. Holder: 636 / 108 / 108.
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
/**
 * Metres, except `corner` (free-end corner radius as a fraction of the plate height: the one
 * number to tune the shape of the free end; 0.5 would be the old half-round).
 */
export const SSIGN = { depth: 0.022, en: 0.22, cn: 0.22, gap: 0.033, corner: 0.3, holder: 0.045 };
type Q = 0 | 1 | 2;

/** the edge band's section: [z, half-height], with a small arris to each face at the near levels */
function edgeProfile(q: Q, h: number): number[][] {
  const r = h / 2, d = SSIGN.depth / 2, e = q === 2 ? 0 : 0.003;
  return e ? [[-d, r - e], [-d + e * 0.3, r - e * 0.3], [-d + e, r], [d - e, r], [d - e * 0.3, r - e * 0.3], [d, r - e]] : [[-d, r], [d, r]];
}

/**
 * The straight length: two faces and the top and bottom edge bands, in the same section as the
 * free end so the two pieces meet without a step. Open at both ends (the holder covers one, the
 * free-end piece the other).
 */
function body(q: Q, h: number): THREE.BufferGeometry {
  const m = new Mesher(512);
  const B = SSIGN_RECTS.body, d = SSIGN.depth / 2, e = q === 2 ? 0 : 0.003, prof = edgeProfile(q, h);
  const at = (v: number) => {
    const x = Math.min(prof.length - 1 - 1e-6, Math.max(0, v) * (prof.length - 1)), i = Math.floor(x), f = x - i;
    return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f];
  };
  [1, -1].forEach((s, k) => {
    m.grid(1, prof.length - 1, (u, v, out) => { const [z, rr] = at(v); out.set(s > 0 ? u : 1 - u, s * rr, z); }, [B[0] + k * 256, B[1] + 208, 256, 24], 1, SSIGN.depth, { flip: true });
    m.grid(1, 1, (u, v, out) => out.set(v, -s * (u - 0.5) * (h - 2 * e), s * d), [B[0], B[1] + k * 104, 512, 100], h, 1, { flip: true, normal: (_u, _v, o) => o.set(0, 0, -s) });
  });
  return m.build();
}

/**
 * The free end's outline at parameter u (0 top, 1 bottom), set in by `inset`: a quarter arc, the
 * straight vertical edge, a quarter arc. With n = 2k + 1 segments the two joins fall on vertices.
 */
function capOutline(u: number, k: number, h: number, inset: number, out: THREE.Vector2): THREE.Vector2 {
  const n = 2 * k + 1, R = SSIGN.corner * h, yc = h / 2 - R, t = Math.min(1, Math.max(0, u)) * n;
  if (t <= k) { const a = (t / k) * Math.PI / 2; return out.set(Math.sin(a) * (R - inset), yc + Math.cos(a) * (R - inset)); }
  if (t >= k + 1) { const a = ((n - t) / k) * Math.PI / 2; return out.set(Math.sin(a) * (R - inset), -yc - Math.cos(a) * (R - inset)); }
  return out.set(R - inset, yc - (t - k) * 2 * yc);
}

function cap(q: Q, h: number): THREE.BufferGeometry {
  const m = new Mesher(512);
  const R = SSIGN_RECTS, r = h / 2, d = SSIGN.depth / 2, k = q === 0 ? 12 : q === 1 ? 5 : 2, n = 2 * k + 1, e = q === 2 ? 0 : 0.003;
  const rad = SSIGN.corner * h, p = new THREE.Vector2(), prof = edgeProfile(q, h);
  m.grid(n, prof.length - 1, (u, v, out) => {
    const x = Math.min(prof.length - 1 - 1e-6, Math.max(0, v) * (prof.length - 1)), i = Math.floor(x), f = x - i;
    const z = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, rr = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f;
    capOutline(u, k, h, r - rr, p);
    out.set(p.x, p.y, z);
  }, R.capEdge, Math.PI * rad + h - 2 * rad, SSIGN.depth, { flip: true });
  // the two faces, fanned from the middle of the square side
  for (const s of [1, -1]) {
    m.grid(n, 1, (u, v, out) => {
      capOutline(u, k, h, e, p);
      out.set(p.x * v, -s * p.y * v, s * d);
    }, s > 0 ? R.capFace : R.capFaceB, r, r, { flip: true, normal: (_u, _v, o) => o.set(0, 0, -s) });
  }
  return m.build();
}

/** The holder: a box-section sleeve over the square end of the plate, proud of it by 6 mm all round. */
function cleat(q: Q, h: number): THREE.BufferGeometry {
  const m = new Mesher(512);
  const R = SSIGN_RECTS, L = SSIGN.holder, lip = 0.006, back = 0.004;
  rbox(m, L + back, h + lip * 2, SSIGN.depth + lip * 2, q === 2 ? 0.0005 : 0.002, R.cleat, T((L - back) / 2, 0, 0), { seg: 1 });
  if (q === 0) {
    const z = SSIGN.depth / 2 + lip;
    for (const y of [h * 0.27, -h * 0.27]) {
      hexBolt(m, 0.011, 0.004, R.bolt, RT(L * 0.5, y, z, Math.PI / 2, 0, 0), { washer: 0.009 });
      hexBolt(m, 0.011, 0.004, R.bolt, RT(L * 0.5, y, -z, -Math.PI / 2, 0, 0), { washer: 0.009 });
    }
  }
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
export function streetSignGeometry(part: 'body' | 'cap' | 'cleat', q: Q, h = SSIGN.en): THREE.BufferGeometry {
  const k = part + q + h;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'body' ? body(q, h) : part === 'cap' ? cap(q, h) : cleat(q, h)));
  return g;
}

/** One instanced piece of the blade family. */
export function buildStreetSignPart(part: 'body' | 'cap' | 'cleat', h = SSIGN.en): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name: 'ssign' + part, geometry: streetSignGeometry(part, q, h), material: objectMaterial({ set: 'ssign', finish: 'powder', level: q, detailStrength: 0.5, farRoughness: 0.55 }) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [10, 36], setNight() {} };
}
