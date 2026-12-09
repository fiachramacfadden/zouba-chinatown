import * as THREE from 'three';
import { lathe, Mesher, ObjectLod, rbox, RT, T, type DetailObject, type Rect } from './kit';
import { capRR, loftRR, smoothRings, type RRing } from './kitExtra';
import { objectMaterial } from './materials';

/**
 * Green public litter bin. NO reference photograph shows one (docs/objects/notes/litterBin.md):
 * the envelope is the earlier model's (0.5 m wide, 0.42 m deep, a little under 1 m tall, dark
 * green, a hood with a deposit opening front and back) and the parts are those such a serviced
 * street bin has: a one-piece moulded body on a recessed plinth, a separate hood whose skirt laps
 * over the body, openings with a returned lip and a moulded bead, a bagged inner container, a
 * front service door (seam, two hinges, a budget lock), a stainless stub-out dish on top, and one
 * printed label on the door.
 *
 * Local frame: centre of the footprint at the origin, door and label facing +z, y up.
 * Triangles (measured): LOD 0 7,710; LOD 1 698; LOD 2 164.
 * Textures: one 1024 set `lbin` (albedo, normal, ORM) and the shared plastic detail tile.
 */
export const LBIN_RECTS = {
  body: [0, 0, 1024, 372],
  hood: [0, 376, 1024, 250],
  hoodIn: [0, 630, 512, 60],
  liner: [516, 630, 508, 120],
  plinth: [0, 694, 512, 32],
  label: [0, 730, 340, 240],
  dish: [344, 754, 200, 200],
  lip: [548, 754, 200, 40],
  bead: [548, 798, 200, 40],
  hinge: [752, 754, 128, 64],
  rivet: [884, 754, 64, 64],
  lock: [952, 754, 64, 64],
} satisfies Record<string, Rect>;

export const LBIN = {
  /** deposit openings in the hood, front and back: half width and heights */
  slot: { half: 0.15, y0: 0.745, y1: 0.875 },
  /** printed label on the door */
  label: { w: 0.24, h: 0.17, y: 0.47 },
  /** service door outline on the front of the body */
  door: { half: 0.19, y0: 0.1, y1: 0.655 },
  hoodW: 0.512,
  hoodD: 0.432,
  top: 0.987,
};
type Q = 0 | 1 | 2;

const BODY: RRing[] = [
  [0.05, 0.44, 0.36, 0.05],
  [0.05, 0.472, 0.392, 0.062, 's'],
  [0.058, 0.48, 0.4, 0.066, 's'],
  [0.7, 0.5, 0.42, 0.07, 's'],
  [0.7, 0.458, 0.378, 0.054],
];
const HOOD_WALL: RRing[] = [
  [0.685, 0.502, 0.422, 0.071],
  [0.685, 0.512, 0.432, 0.076, 's'],
  [0.745, 0.512, 0.432, 0.076],
  [0.875, 0.512, 0.432, 0.076],
  [0.905, 0.512, 0.432, 0.076],
];
const HOOD_TOP: RRing[] = [
  [0.935, 0.506, 0.426, 0.086],
  [0.958, 0.484, 0.404, 0.1],
  [0.973, 0.44, 0.36, 0.11],
  [0.981, 0.36, 0.28, 0.105],
  [0.985, 0.22, 0.14, 0.066],
  [0.987, 0.02, 0.02, 0.0098],
];
/** the crown at the close-up level: the same rings rounded */
const HOOD_TOP0: RRing[] = smoothRings([HOOD_WALL[4], ...HOOD_TOP], 3).slice(1);
/** half depth of the body's front face at height y (it tapers a little towards the foot) */
export const lbinFrontZ = (y: number) => THREE.MathUtils.lerp(0.2, 0.21, (y - 0.058) / (0.7 - 0.058));

function quadFacing(m: Mesher, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, rect: Rect, toward: THREE.Vector3) {
  const n = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a), new THREE.Vector3().subVectors(d, a));
  if (n.dot(toward) >= 0) m.quad(a, b, c, d, rect);
  else m.quad(b, a, d, c, rect);
}

let hoodLen = 0, bodyLen = 0;
/** profile length (m) that the hood rect's height stands for; 0.0075 of it is the underside of the skirt */
export const lbinHoodLen = () => hoodLen || (hoodLen = loftRR(new Mesher(), [...HOOD_WALL, ...HOOD_TOP0], LBIN_RECTS.hood, { nCorner: 1, nW: 1, nD: 1 }));

function build(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = LBIN_RECTS;
  const S = LBIN.slot;
  const seg = q === 0 ? { nCorner: 8, nW: 12, nD: 8 } : q === 1 ? { nCorner: 2, nW: 2, nD: 1 } : { nCorner: 1, nW: 1, nD: 1 };
  // plinth and body
  loftRR(m, [[0, 0.44, 0.36, 0.05], [0.05, 0.44, 0.36, 0.05]], R.plinth, seg);
  if (!bodyLen) bodyLen = loftRR(new Mesher(), BODY, R.body, { nCorner: 1, nW: 1, nD: 1 });
  loftRR(m, BODY, R.body, { ...seg, total: bodyLen });
  // hood: skirt and wall with the two openings, shoulder and crown
  const inSlot = (c: THREE.Vector3) => Math.abs(c.x) < S.half && c.y > S.y0 && c.y < S.y1 && Math.abs(c.z) > 0.15;
  const hoodRings = q === 2 ? [HOOD_WALL[1], HOOD_WALL[4], HOOD_TOP[1], HOOD_TOP[3], HOOD_TOP[5]] : q === 1 ? [...HOOD_WALL, HOOD_TOP[0], HOOD_TOP[1], HOOD_TOP[3], HOOD_TOP[5]] : [...HOOD_WALL, ...HOOD_TOP0];
  lbinHoodLen();
  // (level 2 starts above the 5 mm underside of the skirt: its rows are placed with that offset)
  loftRR(m, hoodRings, [R.hood[0], R.hood[1], R.hood[2], q === 2 ? R.hood[3] * (1 - 0.0075 / hoodLen) : R.hood[3]], { ...seg, nW: q === 2 ? 1 : 12, skip: q === 2 ? undefined : inSlot, total: q === 2 ? hoodLen - 0.0075 : hoodLen });
  // the label on the door, 1 mm proud, following the slight batter of the front
  {
    const L = LBIN.label, y0 = L.y - L.h / 2, y1 = L.y + L.h / 2;
    m.quad(new THREE.Vector3(-L.w / 2, y0, lbinFrontZ(y0) + 0.001), new THREE.Vector3(L.w / 2, y0, lbinFrontZ(y0) + 0.001), new THREE.Vector3(L.w / 2, y1, lbinFrontZ(y1) + 0.001), new THREE.Vector3(-L.w / 2, y1, lbinFrontZ(y1) + 0.001), R.label);
  }
  if (q === 2) return m.build();

  const zf = LBIN.hoodD / 2;
  for (const s of [1, -1]) {
    // returned lip of the opening, 22 mm deep
    const z0 = s * zf, z1 = s * (zf - 0.022);
    const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const mid = new THREE.Vector3(0, (S.y0 + S.y1) / 2, (z0 + z1) / 2);
    const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => quadFacing(m, a, b, c, d, R.lip, new THREE.Vector3().subVectors(mid, a.clone().add(c).multiplyScalar(0.5)));
    face(P(-S.half, S.y0, z0), P(S.half, S.y0, z0), P(S.half, S.y0, z1), P(-S.half, S.y0, z1));
    face(P(-S.half, S.y1, z0), P(S.half, S.y1, z0), P(S.half, S.y1, z1), P(-S.half, S.y1, z1));
    face(P(-S.half, S.y0, z0), P(-S.half, S.y1, z0), P(-S.half, S.y1, z1), P(-S.half, S.y0, z1));
    face(P(S.half, S.y0, z0), P(S.half, S.y1, z0), P(S.half, S.y1, z1), P(S.half, S.y0, z1));
    if (q === 0) {
      // moulded bead round the opening
      const bw = 0.012, bt = 0.007, zc = s * (zf + bt / 2 - 0.002);
      rbox(m, S.half * 2 + bw * 2, bw, bt, 0.003, R.bead, T(0, S.y1 + bw / 2, zc), { seg: 1 });
      rbox(m, S.half * 2 + bw * 2, bw, bt, 0.003, R.bead, T(0, S.y0 - bw / 2, zc), { seg: 1 });
      rbox(m, bw, S.y1 - S.y0, bt, 0.003, R.bead, T(-S.half - bw / 2, (S.y0 + S.y1) / 2, zc), { seg: 1 });
      rbox(m, bw, S.y1 - S.y0, bt, 0.003, R.bead, T(S.half + bw / 2, (S.y0 + S.y1) / 2, zc), { seg: 1 });
    }
  }
  if (q === 1) {
    // dark inside seen through the openings: the back of the far wall and the bag below
    capRR(m, 0.7, 0.5, 0.42, 0.07, R.hoodIn, { nCorner: 1 });
    loftRR(m, [[0.715, 0.5, 0.42, 0.07], [0.9, 0.5, 0.42, 0.07]], R.hoodIn, { nCorner: 1, nW: 12, nD: 1, flip: true, skip: inSlot });
    capRR(m, 0.9, 0.5, 0.42, 0.07, R.hoodIn, { nCorner: 1, flip: true });
    return m.build();
  }
  // inside of the hood
  loftRR(m, [[0.7, 0.502, 0.422, 0.071], [S.y0, 0.502, 0.422, 0.071], [S.y1, 0.502, 0.422, 0.071], [0.9, 0.502, 0.422, 0.071]], R.hoodIn, { nCorner: 3, nW: 12, nD: 2, flip: true, skip: inSlot });
  capRR(m, 0.9, 0.502, 0.422, 0.071, R.hoodIn, { nCorner: 3, flip: true });
  // inner container with its bag folded over the rim, and the bag's floor well below
  loftRR(m, [[0.672, 0.452, 0.372, 0.052], [0.7, 0.456, 0.376, 0.054], [0.709, 0.452, 0.372, 0.052], [0.713, 0.444, 0.364, 0.048], [0.709, 0.434, 0.354, 0.044], [0.62, 0.424, 0.344, 0.04], [0.42, 0.41, 0.33, 0.04]], R.liner, { nCorner: 4, nW: 6, nD: 4 });
  capRR(m, 0.42, 0.41, 0.33, 0.04, [R.liner[0] + 8, R.liner[1] + R.liner[3] * 0.7, 60, R.liner[3] * 0.25], { nCorner: 4 });

  // service door furniture: two butt hinges on the left, a budget lock on the right
  const D = LBIN.door;
  for (const hy of [0.22, 0.54]) {
    const z = lbinFrontZ(hy);
    let f = m.vertexCount;
    lathe(m, [[0.0005, -0.034], [0.0062, -0.034, 's'], [0.0066, -0.031], [0.0066, 0.031], [0.0062, 0.034, 's'], [0.0005, 0.034]], R.hinge, { seg: 12, sub: 1 });
    m.transform(f, T(-D.half, hy, z + 0.0058));
    for (const sx of [-1, 1]) {
      rbox(m, 0.026, 0.062, 0.003, 0.001, R.hinge, T(-D.half + sx * 0.0165, hy, z + 0.0018), { seg: 1 });
      for (const sy of [-1, 1]) {
        f = m.vertexCount;
        lathe(m, [[0.0042, 0, 's'], [0.004, 0.0012], [0.0026, 0.0022], [0.0004, 0.0025]], R.rivet, { seg: 10, sub: 1 });
        m.transform(f, RT(-D.half + sx * 0.019, hy + sy * 0.02, z + 0.0033, Math.PI / 2, 0, 0));
      }
    }
  }
  {
    // lock: a round escutcheon with a sunk triangular spindle (drawn in the texture)
    const y = 0.4, f = m.vertexCount;
    lathe(m, [[0.017, 0, 's'], [0.017, 0.003], [0.0155, 0.005], [0.011, 0.005, 's'], [0.0105, 0.0015, 's'], [0.0005, 0.0015]], R.lock, { seg: 20, sub: 1 });
    m.transform(f, RT(D.half - 0.03, y, lbinFrontZ(y), Math.PI / 2, 0, 0));
  }
  // stub-out dish on the crown: pressed stainless, a perforated plate inside a rolled rim
  lathe(m, [[0.09, -0.006, 's'], [0.092, 0.002], [0.0905, 0.0075], [0.087, 0.0095], [0.082, 0.008], [0.0795, 0.004, 's'], [0.078, 0.0015, 's'], [0.0005, 0.0015]], R.dish, { seg: 40, sub: 2, at: [0, 0.9868, 0] });
  return m.build();
}

const cache = new Map<Q, THREE.BufferGeometry>();
export function litterBinGeometry(q: Q): THREE.BufferGeometry {
  let g = cache.get(q);
  if (!g) cache.set(q, (g = build(q)));
  return g;
}

export function buildLitterBin(): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name: 'litterBin', geometry: litterBinGeometry(q), material: objectMaterial({ set: 'lbin', finish: 'plastic', level: q, detailStrength: 0.7, farRoughness: 0.62 }) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [9, 30], setNight() {} };
}
