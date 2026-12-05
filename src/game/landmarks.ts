import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from './hawkerArt';
import { graniteSlabTexture } from './streetscape';
import { makeRoofTiles } from './shophouses';

/**
 * Real structures that the Google photogrammetry is missing or has melted, rebuilt procedurally
 * from their OpenStreetMap footprints:
 *  - Maxwell MRT station (Thomson-East Coast Line, TE18): Exit 1 (Kreta Ayer Rd), Exit 2 (South
 *    Bridge Rd / Maxwell Rd junction), Exit 3 (Neil Rd) and the ventilation building beside the
 *    food centre car park.
 *  - The landscaped lawn between Exit 2 and Maxwell Food Centre, with its rain trees, benches,
 *    covered linkway and bicycle racks, plus the surface car park behind it.
 *
 * Everything is merged into one mesh per material. LANDMARK_FOOTPRINTS lists the rings whose
 * photogrammetry should be clipped (world XZ, metres).
 */

export type Ring = [number, number][];

// ---- footprints (world XZ, from OSM) ----------------------------------------------------------
const EXIT2: Ring = [[-32.7, 21.2], [-12.4, -8.8], [-34.9, -23.2], [-49.7, 0.4], [-38.3, 8.0], [-42.4, 14.7]];
const EXIT1: Ring = [[33.9, 21.1], [51.9, 4.1], [41.6, -7.4], [20.1, 13.3]];
const EXIT3: Ring = [
  [146.2, -87.9], [151.1, -78.1], [125.5, -65.4], [128.8, -58.9], [149.5, -69.1], [151.0, -66.2],
  [183.2, -82.2], [175.9, -96.9], [167.5, -92.7], [165.2, -97.3],
];
const EXIT3_CANOPY: Ring = [
  [139.3, -39.5], [147.0, -44.2], [150.8, -50.4], [155.8, -51.1], [160.1, -60.1], [153.3, -61.2],
  [149.3, -58.3], [143.4, -56.7], [137.5, -52.6], [133.4, -43.2],
];
// Jinrikisha Station (1903), 1 Neil Rd: red-brick wedge at the Neil Rd / Tanjong Pagar Rd fork
const JINRIKISHA: Ring = [[77.4, -104.7], [76.3, -96.3], [88.3, -77.3], [65.1, -63.2], [63.0, -62.5], [61.2, -63.2], [60.1, -65.2], [69.7, -105.7]];
// Sri Mariamman Temple (South Bridge Rd) and Masjid Jamae (Chulia): compound outlines from OSM
const MARIAMMAN: Ring = [[-57.91, 197.35], [-57.91, 198.05], [-58.11, 198.73], [-58.32, 199.1], [-58.58, 199.43], [-59.09, 199.82], [-59.86, 200.11], [-60.65, 200.13], [-61.37, 199.91], [-62.06, 200.11], [-62.23, 201.82], [-76.9, 200.36], [-76.56, 192.09], [-79.53, 191.85], [-82.42, 199.01], [-99.09, 192.64], [-96.87, 186.07], [-99.27, 185.65], [-98.81, 183.46], [-98.55, 181.29], [-98.27, 179.15], [-97.94, 177.92], [-95.41, 178.13], [-95.19, 175.28], [-59.9, 180.48], [-59.55, 180.22], [-59.16, 180.05], [-58.57, 179.91], [-58.27, 179.9], [-58.01, 179.93], [-57.72, 179.98], [-57.04, 180.27], [-56.64, 180.58], [-56.31, 180.95], [-56.08, 181.39], [-55.95, 181.85], [-55.9, 182.47], [-56.04, 183.12], [-56.32, 183.69], [-56.7, 184.12], [-56.4, 184.94], [-55.53, 184.86], [-54.92, 184.8], [-54.31, 184.88], [-53.44, 185.26], [-52.74, 185.91], [-52.31, 186.75], [-52.18, 187.42], [-52.24, 188.11], [-52.45, 188.76], [-52.83, 189.36], [-53.36, 189.84], [-54.1, 190.22], [-54.92, 190.35], [-55.74, 190.25], [-56.74, 191.39], [-56.78, 192.13], [-56.98, 192.79], [-57.42, 193.39], [-58.01, 193.83], [-58.75, 194.08], [-58.63, 195.97], [-58.34, 196.31], [-58.11, 196.7]];
const JAMAE: Ring = [[-68.83, 238.47], [-74.37, 262.06], [-74.75, 263.71], [-100.3, 257.62], [-94.63, 261.63], [-97.08, 265.99], [-109.33, 259.78], [-108.32, 256.2], [-119.72, 253.78], [-118.07, 245.31], [-125.1, 243.44], [-131.45, 239.91], [-134.61, 238.15], [-133.16, 235.59], [-131.69, 232.97], [-128.53, 234.73], [-116.52, 236.95], [-114.86, 227.72], [-105.48, 229.68], [-94.59, 231.96], [-90.18, 233.21], [-89.8, 231.35], [-94.13, 229.79], [-92.26, 220.54], [-84.95, 221.52], [-82.42, 223.05], [-84.34, 234.77]];
// Maxwell Chambers (28-32 Maxwell Rd, the 1929-32 former Traffic Police and Customs blocks)
const MAXWELL_CHAMBERS: Ring = [[-157.3, -373.7], [-163.4, -370.4], [-173.7, -362.0], [-174.9, -356.1], [-137.0, -308.4], [-134.3, -310.4], [-128.3, -302.1], [-130.1, -300.4], [-103.2, -264.7], [-77.5, -230.7], [-70.4, -236.0], [-66.8, -255.9], [-67.3, -257.7], [-65.5, -259.4], [-102.5, -303.5], [-99.5, -306.3], [-109.8, -320.1], [-112.3, -317.9]];
// Telok Ayer St: Thian Hock Keng block (temple + neighbours), Al-Abrar Mosque, Nagore Dargah,
// Far East Square (game outlines from chinatown_real.json)
const THK_BLOCK: Ring = [[-336.66, 35.26], [-340.34, 41.95], [-368.71, 26.52], [-354.57, 0.55], [-334.31, -36.64], [-313.73, -26.96], [-322.79, -5.97], [-302.76, 4.88], [-303.69, 7.01], [-305.46, 9.79], [-308.16, 14.67], [-310.24, 18.45], [-312.84, 23.18], [-314.99, 27.06], [-318.05, 32.63], [-321.16, 38.26], [-322.28, 40.29], [-323.46, 42.44]];
const AL_ABRAR: Ring = [[-312.99, -86.83], [-290.21, -76.03], [-297.07, -61.84], [-319.91, -72.61]];
const NAGORE: Ring = [[-385.23, 53.06], [-382.18, 47.65], [-379.25, 42.45], [-360.41, 52.92], [-366.38, 63.54]];
const FAR_EAST_SQ: Ring = [[-368.61, 244.69], [-364.58, 237.8], [-375.25, 230.98], [-386.67, 222.01], [-399.06, 208.6], [-393.83, 199.33], [-403.83, 194.21], [-394.13, 178.2], [-345.77, 204.88], [-330.47, 213.78], [-333.31, 218.53], [-329.73, 220.75], [-345.55, 248.69], [-350.1, 246.1], [-354.21, 253.37]];
const VENT: Ring = [[-67.4, -22.0], [-75.3, -29.1], [-70.1, -34.8], [-62.2, -27.6]];
const LAWN: Ring = [
  [-66.3, -58.2], [-59.1, -50.7], [-72.1, -39.1], [-63.4, -30.5], [-57.2, -36.2], [-44.0, -23.4],
  [-38.5, -28.1], [-26.6, -21.0], [-20.9, -30.4], [-53.9, -69.6],
];
const KADA_LAWN: Ring = [[-92.8, -61.5], [-90.6, -66.7], [-86.3, -70.5], [-81.5, -71.1], [-81.6, -76.0], [-77.1, -77.8], [-79.7, -82.5], [-95.9, -74.9]];
const CARPARK: Ring = [[-56.4, -5.8], [-69.7, -17.9], [-55.8, -33.0], [-42.5, -20.9]];

// Public parks in the play area (OSM leisure=park): lawn where it is clear of carriageways, and
// trees placed clear of roads, buildings and the park edge.
const PARKS: { ring: Ring; grass: boolean; trees: [number, number, number][] }[] = [
  // Ann Siang Hill Park
  { ring: [[-218.9, 24.9], [-242.7, 11.1], [-236.1, 0.1], [-228.1, -14.7], [-212.2, -54.8], [-210.2, -63.4], [-208.9, -75.8], [-207.5, -89.3], [-185.4, -78.7], [-187.7, -64.2], [-186.6, -58.4], [-204.4, -43.9], [-205.2, -28.1], [-189.3, -3.3], [-163.9, 24.1], [-148.7, 38.9], [-136.7, 44.0], [-116.7, 52.0], [-117.6, 57.6], [-144.5, 46.4], [-157.6, 37.2], [-172.8, 21.4], [-193.7, -7.9], [-206.3, -1.4], [-212.8, 11.1], [-211.6, 27.1]], grass: false, trees: [[-229.3, -4.6, 1.25], [-230.7, 4.8, 0.93], [-228.5, 13.1, 0.99], [-218.8, -31.2, 1.23], [-219.6, -20.2, 0.97], [-221.7, -13.1, 0.9], [-220.8, -1.5, 0.98], [-222.7, 2.9, 0.92], [-218.8, 13.5, 0.97], [-211.3, -50.1, 1.01], [-213.5, -40.2, 0.95], [-209.3, -29.1, 1.05], [-213.5, -23.0, 0.95], [-212.7, -14.1, 1.2], [-213.0, -6.0, 1.22], [-201.4, -83.3, 1.11], [-200.6, -75.7, 1.11], [-201.3, -68.0, 1.22], [-199.9, -59.9, 1.24], [-203.9, -12.1, 1.08], [-193.3, -75.7, 0.86], [-195.5, -66.3, 1.05], [-123.3, 52.6, 0.92]] },
  // Amoy St park
  { ring: [[-204.7, -206.6], [-212.0, -181.3], [-213.3, -177.0], [-203.5, -165.2], [-195.8, -155.9], [-177.3, -170.7], [-178.5, -172.4], [-196.4, -196.0]], grass: true, trees: [[-199.5, -192.3, 1.21], [-201.9, -182.4, 0.92], [-198.7, -177.5, 1.16], [-201.4, -167.6, 0.86], [-192.4, -185.5, 1.23], [-188.5, -174.2, 1.24], [-193.0, -164.1, 1.13], [-182.5, -173.9, 1.19]] },
  // Duxton park
  { ring: [[186.3, -227.3], [184.6, -250.1], [163.7, -258.9], [162.1, -255.7], [164.1, -226.0]], grass: false, trees: [[168.8, -236.4, 0.87], [175.0, -245.6, 0.99], [175.3, -238.2, 0.86]] },
  // Duxton park
  { ring: [[214.0, -217.0], [227.3, -230.2], [222.6, -235.5], [197.6, -233.4], [198.8, -215.9]], grass: true, trees: [[200.5, -230.4, 1.09], [202.6, -220.9, 0.86], [209.5, -223.1, 1.02], [218.5, -231.8, 1.12]] },
  // Duxton park
  { ring: [[190.8, -250.8], [192.9, -245.6], [222.9, -246.9], [214.8, -253.7]], grass: true, trees: [[206.2, -248.7, 1.25]] },
  // Duxton park
  { ring: [[206.5, -306.3], [201.2, -294.3], [179.1, -303.8], [184.4, -315.8], [188.4, -314.1]], grass: true, trees: [[185.2, -309.4, 0.88], [192.5, -300.5, 0.93]] },
  // Duxton Plain Park
  { ring: [[362.4, -274.6], [351.7, -266.4], [362.1, -242.0], [355.8, -236.4], [366.3, -200.4], [369.5, -149.7], [361.9, -85.7], [350.8, -56.1], [341.0, -25.6], [341.1, -12.7], [330.6, 14.5], [338.0, 17.6], [327.5, 47.1], [299.2, 46.5], [298.9, 64.0], [317.1, 100.7], [346.1, 66.9], [366.6, 44.1], [343.5, 15.3], [368.8, -23.6], [376.5, -58.8], [384.5, -67.1], [390.2, -119.9], [393.8, -152.4], [389.2, -197.9], [376.6, -196.1], [375.0, -207.1], [385.2, -209.7], [372.6, -249.9], [368.3, -247.7]], grass: true, trees: [[305.1, 52.3, 0.89], [305.9, 60.6, 0.85], [305.2, 69.4, 1.11], [313.6, 52.8, 0.91], [311.7, 61.7, 1.14], [312.7, 72.7, 1.24], [313.8, 82.4, 1.24], [323.2, 54.0, 1.19], [320.7, 63.2, 0.95], [322.1, 70.8, 0.85], [320.9, 81.2, 1.2], [320.3, 92.0, 1.17], [329.8, 52.3, 0.98], [331.0, 62.4, 0.92], [330.2, 72.7, 0.97], [329.3, 80.6, 1.13], [338.8, 6.7, 1.09], [337.4, 27.3, 0.89], [341.2, 34.8, 1.21], [337.5, 44.3, 1.16], [339.5, 53.6, 1.2], [337.7, 64.7, 1.06], [338.3, 71.1, 0.96], [348.9, -36.2, 0.9], [349.2, -27.6, 1.19], [346.6, -17.9, 0.97], [349.1, -7.5, 1.11], [348.8, 2.1, 0.94], [346.1, 25.2, 1.07], [347.1, 37.4, 0.91], [349.2, 46.9, 1.13], [350.5, 55.5, 1.19], [346.1, 63.0, 0.97], [356.7, -62.0, 0.96], [359.8, -55.5, 1.02], [356.7, -43.2, 1.14], [356.2, -37.4, 1.15], [357.1, -28.7, 0.9], [358.5, -17.3, 1.17], [355.3, -9.2, 0.91], [356.4, 46.3, 1.08], [364.9, -244.7, 1.04], [367.6, -235.6, 1.05], [366.1, -222.7, 1.05], [367.9, -217.4, 1.21], [367.9, -106.4, 1.24], [367.7, -100.6, 1.14], [366.8, -91.2, 1.17], [365.6, -79.4, 1.2], [365.9, -73.9, 1.18], [364.7, -65.0, 1.2], [365.1, -55.3, 1.01], [367.5, -46.6, 0.98], [364.2, -37.3, 1.15], [367.1, -26.6, 1.21], [373.8, -223.5, 0.85], [373.5, -218.1, 1.16], [373.4, -187.5, 1.0], [377.5, -179.1, 1.08], [375.2, -170.8, 1.08], [377.7, -163.5, 0.92], [377.9, -152.2, 1.1], [375.2, -146.5, 0.94], [376.9, -136.2, 1.09], [375.3, -127.7, 0.87], [373.2, -116.0, 0.95], [375.5, -107.7, 1.15], [373.7, -99.5, 1.15], [376.2, -90.2, 1.11], [376.8, -79.2, 1.06], [373.4, -74.0, 1.12], [376.3, -63.4, 1.13], [385.0, -186.6, 1.17], [386.2, -180.0, 0.9], [386.0, -173.1, 1.14], [383.4, -160.6, 1.11], [384.5, -153.2, 0.97], [386.9, -143.8, 1.23], [382.5, -137.5, 0.92], [383.5, -123.7, 0.9], [384.5, -115.3, 0.97], [383.4, -109.5, 0.87], [384.8, -98.8, 0.94], [384.7, -90.1, 1.13], [383.1, -82.5, 1.2]] },
  // Telok Ayer Green
  { ring: [[-368.7, 26.5], [-379.3, 42.4], [-360.4, 52.9], [-366.4, 63.5], [-359.4, 68.8], [-337.8, 83.9], [-321.9, 55.4], [-316.6, 46.0], [-323.5, 42.4], [-336.7, 35.3], [-340.3, 42.0]], grass: false, trees: [[-374.5, 40.6, 0.87], [-367.2, 40.6, 1.01], [-358.6, 40.9, 1.05], [-357.7, 48.9, 0.91], [-357.0, 58.3, 1.22], [-346.8, 41.1, 1.24], [-345.5, 47.1, 1.21], [-347.6, 58.5, 0.86], [-350.0, 68.5, 1.0], [-337.2, 42.4, 0.98], [-339.2, 48.5, 0.88], [-340.5, 56.4, 1.15], [-340.4, 67.5, 1.24], [-330.3, 41.4, 1.11], [-331.2, 46.8, 0.88], [-330.6, 58.2, 0.85]] },
];

/** Building footprints rebuilt here: the tile mask clips the photogrammetry inside them. */
export const LANDMARK_FOOTPRINTS: Ring[] = [EXIT2, EXIT1, EXIT3, EXIT3_CANOPY, VENT, JINRIKISHA, MARIAMMAN, JAMAE, MAXWELL_CHAMBERS, THK_BLOCK, AL_ABRAR, NAGORE, FAR_EAST_SQ];

// OSM building centroids (as stored in chinatown_real.json) that these landmarks replace, so the
// shophouse / plain-building layers and the kept-tile set leave them alone.
const SITE_CENTRES: [number, number][] = [
  [-31.7, -2.2], // Exit 2
  [36.7, 7.6], // Exit 1
  [157.9, -79.9], // Exit 3
  [145.9, -50.9], // Exit 3 canopy
  [-68.8, -28.4], // ventilation building
  [72.6, -82.4], // Jinrikisha Station
  [-76.56, 188.07], // Sri Mariamman Temple (hero outline centre)
  [-96.85, 244.44], // Masjid Jamae (Chulia) (hero outline centre)
  [-117.9, -304.1], // Maxwell Chambers
  [-334.6, 7.6], // Thian Hock Keng block
  [-305.1, -74.3], // Masjid Al-Abrar
  [-372.8, 53.0], // Nagore Dargah
  [-365.9, 215.2], // Far East Square
];
const disabled = () => typeof window !== 'undefined' && !!(window as any).__zbTune?.noLandmarks;
export function isLandmarkSite(cx: number, cz: number): boolean {
  if (disabled()) return false;
  return SITE_CENTRES.some(([x, z]) => Math.hypot(cx - x, cz - z) < 3);
}

// ---- geometry helpers -------------------------------------------------------------------------
class Bucket {
  geos: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry) {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((n.attributes.position.count) * 2), 2));
    this.geos.push(n);
  }
}

function signedArea(r: Ring) {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x0, z0] = r[i], [x1, z1] = r[(i + 1) % r.length];
    a += x0 * z1 - x1 * z0;
  }
  return a / 2;
}
/** outward unit normal of edge i -> i+1 */
function edgeNormal(r: Ring, i: number): [number, number] {
  const [x0, z0] = r[i], [x1, z1] = r[(i + 1) % r.length];
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1;
  return signedArea(r) > 0 ? [dz / L, -dx / L] : [-dz / L, dx / L];
}
function offsetRing(r: Ring, d: number): Ring {
  const n = r.length;
  return r.map((p, i) => {
    const a = edgeNormal(r, (i - 1 + n) % n), b = edgeNormal(r, i);
    let mx = a[0] + b[0], mz = a[1] + b[1];
    const L = Math.hypot(mx, mz) || 1;
    mx /= L; mz /= L;
    const k = Math.min(2.5, 1 / Math.max(0.2, mx * a[0] + mz * a[1]));
    return [p[0] + mx * d * k, p[1] + mz * d * k] as [number, number];
  });
}
function centroid(r: Ring): [number, number] {
  let x = 0, z = 0;
  for (const p of r) { x += p[0]; z += p[1]; }
  return [x / r.length, z / r.length];
}

/** one quad, wound so its front faces `n` */
function quad(b: Bucket, p: THREE.Vector3[], uv: [number, number][], n: THREE.Vector3) {
  const e1 = p[1].clone().sub(p[0]), e2 = p[2].clone().sub(p[0]);
  const flip = e1.cross(e2).dot(n) < 0;
  const idx = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
  const pos: number[] = [], nor: number[] = [], uvs: number[] = [];
  for (const i of idx) {
    pos.push(p[i].x, p[i].y, p[i].z);
    nor.push(n.x, n.y, n.z);
    uvs.push(uv[i][0], uv[i][1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  b.add(g);
}
/** vertical wall along a -> b (outward normal n), uv in metres / (tu, tv) */
function wall(b: Bucket, a: [number, number], c: [number, number], y0: number, y1: number, n: [number, number], tu = 1, tv = 1, u0 = 0) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
  quad(
    b,
    [new THREE.Vector3(a[0], y0, a[1]), new THREE.Vector3(c[0], y0, c[1]), new THREE.Vector3(c[0], y1, c[1]), new THREE.Vector3(a[0], y1, a[1])],
    [[u0 / tu, y0 / tv], [(u0 + L) / tu, y0 / tv], [(u0 + L) / tu, y1 / tv], [u0 / tu, y1 / tv]],
    new THREE.Vector3(n[0], 0, n[1])
  );
}
/** horizontal cap over a ring, facing up (or down) */
function cap(b: Bucket, r: Ring, y: number, up = true, tm = 1) {
  const s = new THREE.Shape(r.map(([x, z]) => new THREE.Vector2(x, up ? -z : z)));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
  g.translate(0, y, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tm, uv.getY(i) / tm);
  b.add(g);
}
/** all walls of a ring between y0 and y1 */
function prismWalls(b: Bucket, r: Ring, y0: number, y1: number, tu = 1, tv = 1, skip?: (i: number) => boolean) {
  let u = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], c = r[(i + 1) % r.length];
    if (!skip || !skip(i)) wall(b, a, c, y0, y1, edgeNormal(r, i), tu, tv, u);
    u += Math.hypot(c[0] - a[0], c[1] - a[1]);
  }
}
function box(b: Bucket, w: number, h: number, d: number, x: number, y: number, z: number, rotY = 0, rep = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rep > 0) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++)
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uv.setXY(i, (uv.getX(i) * dims[f][0]) / rep, (uv.getY(i) * dims[f][1]) / rep);
      }
  }
  g.rotateY(rotY);
  g.translate(x, y, z);
  b.add(g);
}
function cyl(b: Bucket, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 8) {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg);
  g.translate(x, y, z);
  b.add(g);
}
/** hipped roof: sloping planes from the eaves ring up to an inset ridge ring, ridge capped flat */
function hipRoof(b: Bucket, r: Ring, y: number, inset: number, rise: number, tm = 3.4) {
  const top = offsetRing(r, -inset);
  let u = 0;
  for (let i = 0; i < r.length; i++) {
    const j = (i + 1) % r.length;
    const a = r[i], c = r[j], ta = top[i], tc = top[j];
    const n = edgeNormal(r, i);
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const slope = Math.hypot(inset, rise);
    const nn = new THREE.Vector3(n[0] * rise, inset, n[1] * rise).normalize();
    quad(
      b,
      [new THREE.Vector3(a[0], y, a[1]), new THREE.Vector3(c[0], y, c[1]), new THREE.Vector3(tc[0], y + rise, tc[1]), new THREE.Vector3(ta[0], y + rise, ta[1])],
      [[u / tm, 0], [(u + L) / tm, 0], [(u + L) / tm, slope / tm], [u / tm, slope / tm]],
      nn
    );
    u += L;
  }
  cap(b, top, y + rise, true, tm);
}
/** box spanning from (ax,az) to (bx,bz) */
function beam(b: Bucket, ax: number, az: number, bx: number, bz: number, w: number, h: number, y: number, rep = 0) {
  const L = Math.hypot(bx - ax, bz - az);
  box(b, L, h, w, (ax + bx) / 2, y, (az + bz) / 2, -Math.atan2(bz - az, bx - ax), rep);
}

// ---- textures ---------------------------------------------------------------------------------
// Aluminium vertical fins (one repeat = 1.2 m x 1.2 m)
const louvreTex = () =>
  canvasTex(128, 128, (c) => {
    c.fillStyle = '#8e959b';
    c.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 16) {
      const g = c.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, '#5d646a');
      g.addColorStop(0.35, '#c9ced2');
      g.addColorStop(0.7, '#9aa1a7');
      g.addColorStop(1, '#4f565c');
      c.fillStyle = g;
      c.fillRect(x, 0, 16, 128);
    }
    c.fillStyle = 'rgba(40,45,50,0.6)';
    c.fillRect(0, 0, 128, 3);
  });
// Curtain wall (one repeat = 1.5 m wide x 5 m tall): tinted glass, slim dark mullions, transom
const glassTex = () =>
  canvasTex(128, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#9fb8c4');
    g.addColorStop(0.45, '#4f6874');
    g.addColorStop(1, '#2c3c45');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 256);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.beginPath();
    c.moveTo(20, 0); c.lineTo(70, 0); c.lineTo(10, 256); c.lineTo(-40, 256);
    c.fill();
    c.fillStyle = '#2b3136';
    c.fillRect(0, 0, 6, 256);
    c.fillRect(122, 0, 6, 256);
    c.fillRect(0, 0, 128, 6);
    c.fillRect(0, 160, 128, 5);
    c.fillRect(0, 250, 128, 6);
  });
// Jinrikisha Station facade bay (3.6 m wide x 9.2 m tall): red brick, white plaster plinth,
// string course and cornice, arched ground-floor window, upper window with keystone surround.
const brickBayTex = () =>
  canvasTex(256, 640, (c) => {
    const W = 256, H = 640, m = H / 9.2; // px per metre (vertical)
    const yy = (metres: number) => H - metres * m;
    c.fillStyle = '#9a3d27';
    c.fillRect(0, 0, W, H);
    // brick courses
    for (let y = 0; y < H; y += 6) {
      c.fillStyle = 'rgba(225,200,180,0.35)';
      c.fillRect(0, y, W, 1);
      const off = (y / 6) % 2 ? 0 : 9;
      for (let x = off; x < W; x += 18) c.fillRect(x, y, 1, 6);
    }
    let s = 5;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(120,40,25,0.35)' : 'rgba(180,90,60,0.3)';
      c.fillRect(rnd() * W, Math.floor(rnd() * 106) * 6 + 1, 17, 5);
    }
    // white quoins at the bay edges
    c.fillStyle = '#efe9dc';
    for (let y = yy(8.4); y < yy(0.6); y += 26) {
      c.fillRect(0, y, 14, 20);
      c.fillRect(W - 14, y, 14, 20);
    }
    // plinth, string course, cornice + parapet
    c.fillRect(0, yy(0.6), W, 0.6 * m);
    c.fillRect(0, yy(4.5), W, 0.35 * m);
    c.fillRect(0, yy(9.2), W, 0.8 * m);
    c.fillStyle = '#d8d0c0';
    c.fillRect(0, yy(8.45), W, 6);
    // ground-floor arched window: white surround, dark green timber louvres
    const gx0 = 62, gx1 = 194, gyb = yy(0.9), gyt = yy(3.4);
    c.fillStyle = '#efe9dc';
    c.beginPath();
    c.moveTo(gx0 - 10, gyb);
    c.lineTo(gx0 - 10, gyt);
    c.arc((gx0 + gx1) / 2, gyt, (gx1 - gx0) / 2 + 10, Math.PI, 0);
    c.lineTo(gx1 + 10, gyb);
    c.fill();
    c.fillStyle = '#23402f';
    c.beginPath();
    c.moveTo(gx0, gyb);
    c.lineTo(gx0, gyt);
    c.arc((gx0 + gx1) / 2, gyt, (gx1 - gx0) / 2, Math.PI, 0);
    c.lineTo(gx1, gyb);
    c.fill();
    c.fillStyle = 'rgba(160,200,170,0.35)';
    for (let y = gyt; y < gyb; y += 8) c.fillRect(gx0 + 4, y, gx1 - gx0 - 8, 2);
    c.fillStyle = '#efe9dc';
    c.fillRect((gx0 + gx1) / 2 - 3, gyt - 66, 6, gyb - gyt + 66);
    // upper window: tall sash with white architrave and keystone
    const ux0 = 76, ux1 = 180, uyb = yy(5.2), uyt = yy(7.7);
    c.fillStyle = '#efe9dc';
    c.fillRect(ux0 - 12, uyt - 14, ux1 - ux0 + 24, uyb - uyt + 26);
    c.fillStyle = '#23402f';
    c.fillRect(ux0, uyt, ux1 - ux0, uyb - uyt);
    c.fillStyle = 'rgba(170,205,215,0.45)';
    c.fillRect(ux0 + 8, uyt + 8, (ux1 - ux0) / 2 - 12, uyb - uyt - 16);
    c.fillRect((ux0 + ux1) / 2 + 4, uyt + 8, (ux1 - ux0) / 2 - 12, uyb - uyt - 16);
    c.fillStyle = '#efe9dc';
    c.fillRect((ux0 + ux1) / 2 - 10, uyt - 22, 20, 24);
  });
// Gopuram tier: cream band of niches, each holding a painted figure in muted temple colours,
// gold trim above and below (one repeat = one tier face)
const gopuramTierTex = () =>
  canvasTex(512, 96, (c) => {
    c.fillStyle = '#efe4c8';
    c.fillRect(0, 0, 512, 96);
    const cols = ['#5f86b0', '#d4a03e', '#c46f74', '#78a374', '#b8623a', '#8a6fa8', '#3f8f8c'];
    let s = 21;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 12; i++) {
      const x = 6 + i * 42;
      c.fillStyle = '#d9c9a0';
      c.fillRect(x, 16, 34, 62);
      c.fillStyle = '#6d4a2a';
      c.beginPath();
      c.moveTo(x, 30); c.quadraticCurveTo(x + 17, 6, x + 34, 30); c.lineTo(x + 34, 78); c.lineTo(x, 78);
      c.fill();
      // figure
      const col = cols[Math.floor(rnd() * cols.length)];
      c.fillStyle = col;
      c.fillRect(x + 10, 42, 14, 30);
      c.beginPath(); c.arc(x + 17, 36, 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#d4a03e';
      c.fillRect(x + 12, 27, 10, 4);
      c.fillStyle = cols[Math.floor(rnd() * cols.length)];
      c.fillRect(x + 4, 50, 6, 18);
      c.fillRect(x + 24, 50, 6, 18);
    }
    c.fillStyle = '#c9a045';
    c.fillRect(0, 0, 512, 8);
    c.fillRect(0, 84, 512, 12);
    c.fillStyle = '#9c3b2a';
    c.fillRect(0, 8, 512, 4);
  });
// Gopuram base: cream granite-look storey with the dark timber temple door and pilasters
const gopuramBaseTex = () =>
  canvasTex(256, 128, (c) => {
    c.fillStyle = '#e8dcc0';
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#cdbf9e';
    for (let x = 8; x < 256; x += 32) c.fillRect(x, 10, 6, 112);
    c.fillStyle = '#4a2c18';
    c.fillRect(100, 34, 56, 94);
    c.fillStyle = '#c9a045';
    c.fillRect(96, 30, 64, 5);
    c.fillRect(126, 36, 4, 92);
    c.fillStyle = '#9c3b2a';
    c.fillRect(0, 0, 256, 6);
    c.fillStyle = '#c9a045';
    c.fillRect(0, 6, 256, 3);
  });
// Temple boundary wall: cream render, red-ochre plinth band
const templeWallTex = () =>
  canvasTex(128, 128, (c) => {
    c.fillStyle = '#f1efe8';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#9e2a22';
    c.fillRect(0, 0, 128, 12);
    c.fillStyle = 'rgba(120,110,95,0.25)';
    c.fillRect(0, 120, 128, 8);
    c.fillStyle = '#d8cdb4';
    c.fillRect(0, 0, 128, 6);
    c.fillRect(0, 60, 128, 3);
  });
// Jamae Mosque wall bay (3 m x 6.5 m): white, green arched shutters, green string course
const mosqueWallTex = () =>
  canvasTex(128, 256, (c) => {
    c.fillStyle = '#a8d8bd';
    c.fillRect(0, 0, 128, 256);
    c.fillStyle = '#f4f6f0';
    c.fillRect(0, 118, 128, 6);
    c.fillRect(0, 0, 128, 8);
    for (const [y0, y1] of [[150, 236], [34, 104]] as [number, number][]) {
      c.fillStyle = '#2f7d4a';
      c.beginPath();
      c.moveTo(40, y1); c.lineTo(40, y0 + 16); c.arc(64, y0 + 16, 24, Math.PI, 0); c.lineTo(88, y1);
      c.fill();
      c.fillStyle = '#1f5533';
      for (let y = y0 + 10; y < y1; y += 7) c.fillRect(44, y, 40, 2);
    }
    c.fillStyle = '#e2ddd0';
    c.fillRect(0, 246, 128, 10);
  });
// Jamae gatehouse face: white with a tall green pointed-arch doorway and two small windows
const mosqueGateTex = () =>
  canvasTex(256, 256, (c) => {
    c.fillStyle = '#a8d8bd';
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#f4f6f0';
    c.fillRect(0, 0, 256, 10);
    c.fillRect(0, 96, 256, 5);
    c.beginPath();
    c.moveTo(92, 256); c.lineTo(92, 160); c.quadraticCurveTo(128, 100, 164, 160); c.lineTo(164, 256);
    c.fill();
    c.fillStyle = '#5a3a22';
    c.fillRect(100, 168, 56, 88);
    c.fillStyle = '#2f7d4a';
    for (const x of [30, 196]) {
      c.beginPath(); c.moveTo(x, 200); c.lineTo(x, 150); c.arc(x + 15, 150, 15, Math.PI, 0); c.lineTo(x + 30, 200); c.fill();
      c.beginPath(); c.moveTo(x, 80); c.lineTo(x, 40); c.arc(x + 15, 40, 15, Math.PI, 0); c.lineTo(x + 30, 80); c.fill();
    }
    c.fillStyle = '#2f7d4a';
    for (let x = 100; x < 160; x += 20) { c.beginPath(); c.moveTo(x, 40); c.lineTo(x, 22); c.arc(x + 7, 22, 7, Math.PI, 0); c.lineTo(x + 14, 40); c.fill(); }
  });
// Maxwell Chambers facade bay (4 m x 17 m): white render, rusticated ground storey with arched
// openings, three upper floors of dark-framed windows between giant pilasters, deep cornice.
const chambersBayTex = () =>
  canvasTex(256, 1024, (c) => {
    const W = 256, H = 1024, m = H / 17;
    const yy = (metres: number) => H - metres * m;
    c.fillStyle = '#f3f1ea';
    c.fillRect(0, 0, W, H);
    // ground storey: plain base course
    c.fillStyle = '#e6e3da';
    c.fillRect(0, yy(0.9), W, 0.9 * m);
    // giant pilasters
    c.fillStyle = '#ffffff';
    c.fillRect(0, yy(15.2), 22, 10.6 * m);
    c.fillRect(W - 22, yy(15.2), 22, 10.6 * m);
    c.fillStyle = 'rgba(120,115,105,0.25)';
    c.fillRect(22, yy(15.2), 3, 10.6 * m);
    c.fillRect(W - 25, yy(15.2), 3, 10.6 * m);
    // upper windows
    // multi-pane casements with timber shutters folded back either side
    for (const f of [1.6, 5.4, 8.7, 12.0]) {
      c.fillStyle = '#e2ded3';
      c.fillRect(70, yy(f + 2.3), 116, 2.3 * m + 10);
      c.fillStyle = '#5a4a36';
      c.fillRect(48, yy(f + 2.1), 24, 2.0 * m);
      c.fillRect(184, yy(f + 2.1), 24, 2.0 * m);
      c.fillStyle = '#2a2f2c';
      c.fillRect(78, yy(f + 2.2), 100, 2.1 * m);
      c.fillStyle = 'rgba(200,215,220,0.55)';
      for (let px = 82; px < 176; px += 24) for (let py = yy(f + 2.1); py < yy(f + 0.2); py += 26) c.fillRect(px, py, 20, 22);
    }
    // string course + cornice + parapet
    c.fillStyle = '#dcd8cc';
    c.fillRect(0, yy(4.9), W, 0.3 * m);
    c.fillRect(0, yy(15.9), W, 0.7 * m);
    c.fillStyle = 'rgba(90,85,80,0.35)';
    c.fillRect(0, yy(15.2), W, 6);
  });
// Jamae boundary wall (3 m x 3 m repeat): mint-green render, round pierced vents, white coping
const mintWallTex = () =>
  canvasTex(128, 128, (c) => {
    c.fillStyle = '#a8d8bd';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#f4f6f0';
    c.fillRect(0, 0, 128, 9);
    c.fillRect(0, 118, 128, 10);
    c.fillStyle = '#f4f6f0';
    c.beginPath(); c.arc(64, 50, 20, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#5d7d6b';
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) if (i * i + k * k <= 5) { c.beginPath(); c.arc(64 + i * 6.5, 50 + k * 6.5, 2.2, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.4)';
    c.fillRect(0, 0, 4, 128);
  });
// Thian Hock Keng front hall bay (4 m x 5 m): dark lacquered timber between red columns, gold
// carved friezes, granite dado, a moon window with lattice
const thkBayTex = () =>
  canvasTex(256, 320, (c) => {
    // near-black lacquered timber with gold-leaf carved panels
    c.fillStyle = '#1c100c';
    c.fillRect(0, 0, 256, 320);
    c.fillStyle = '#8f8a80';
    c.fillRect(0, 262, 256, 58);
    c.fillStyle = 'rgba(60,58,54,0.5)';
    for (let x = 0; x < 256; x += 64) c.fillRect(x, 262, 2, 58);
    c.fillStyle = '#2b1812';
    c.fillRect(0, 0, 18, 262);
    c.fillRect(238, 0, 18, 262);
    // gold carved friezes: scrolls and lattice
    const gold = (a: number) => `rgba(201,160,69,${a})`;
    c.fillStyle = gold(0.95);
    c.fillRect(18, 8, 220, 8);
    c.fillRect(18, 60, 220, 5);
    c.fillRect(18, 236, 220, 5);
    let sd = 9;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let x = 22; x < 234; x += 14) {
      c.strokeStyle = gold(0.85);
      c.lineWidth = 2;
      c.beginPath(); c.arc(x + 6, 38, 6 + rnd() * 3, 0, Math.PI * 1.6); c.stroke();
      c.beginPath(); c.arc(x + 6, 250, 4, Math.PI, Math.PI * 2.4); c.stroke();
    }
    // moon window: gold ring, lattice of gold-edged frets
    c.strokeStyle = gold(1);
    c.lineWidth = 9;
    c.beginPath(); c.arc(128, 150, 62, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#0d0806';
    c.beginPath(); c.arc(128, 150, 57, 0, Math.PI * 2); c.fill();
    c.save();
    c.beginPath(); c.arc(128, 150, 57, 0, Math.PI * 2); c.clip();
    c.strokeStyle = gold(0.7);
    c.lineWidth = 2.5;
    for (let k = -56; k <= 56; k += 11) { c.beginPath(); c.moveTo(128 + k, 90); c.lineTo(128 + k, 210); c.stroke(); c.beginPath(); c.moveTo(68, 150 + k); c.lineTo(188, 150 + k); c.stroke(); }
    c.restore();
    // carved brackets in the corners
    c.fillStyle = gold(0.8);
    for (const x of [22, 200]) { c.beginPath(); c.moveTo(x, 66); c.quadraticCurveTo(x + 18, 70, x + 34, 96); c.lineTo(x, 96); c.fill(); }
  });
// Central doors: only the leaves are red; painted door gods in armour with halberds, gold studs,
// black name board with gold characters, carved gold lintel
const thkDoorTex = () =>
  canvasTex(512, 640, (c) => {
    c.fillStyle = '#1c100c';
    c.fillRect(0, 0, 512, 640);
    c.fillStyle = '#8f8a80';
    c.fillRect(0, 590, 512, 50);
    c.fillStyle = '#0c0c0c';
    c.fillRect(110, 14, 292, 80);
    c.strokeStyle = '#c9a045';
    c.lineWidth = 6;
    c.strokeRect(110, 14, 292, 80);
    c.fillStyle = '#e0b85a';
    c.font = 'bold 58px "PingFang SC","Heiti SC",sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('天福宫', 256, 56);
    c.fillStyle = '#c9a045';
    c.fillRect(40, 108, 432, 10);
    // door leaves
    c.fillStyle = '#8c1a14';
    c.fillRect(56, 128, 196, 462);
    c.fillRect(260, 128, 196, 462);
    const god = (x0: number, flip: number, robe: string, face: string) => {
      const cx = x0 + 98;
      // halo + helmet plume
      c.fillStyle = 'rgba(230,190,90,0.5)';
      c.beginPath(); c.arc(cx, 200, 46, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#c9a045';
      c.beginPath(); c.moveTo(cx - 34, 186); c.quadraticCurveTo(cx, 140, cx + 34, 186); c.fill();
      c.fillStyle = '#d23a2a';
      c.beginPath(); c.arc(cx, 150, 9, 0, Math.PI * 2); c.fill();
      // face, beard, eyes
      c.fillStyle = face;
      c.beginPath(); c.ellipse(cx, 212, 26, 30, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#111';
      c.fillRect(cx - 14, 204, 9, 4);
      c.fillRect(cx + 5, 204, 9, 4);
      c.beginPath(); c.moveTo(cx - 20, 228); c.quadraticCurveTo(cx, 290, cx + 20, 228); c.fill();
      // armoured torso, shoulder guards, belt
      c.fillStyle = robe;
      c.beginPath(); c.moveTo(cx - 62, 268); c.lineTo(cx + 62, 268); c.lineTo(cx + 54, 470); c.lineTo(cx - 54, 470); c.fill();
      c.fillStyle = '#c9a045';
      c.beginPath(); c.ellipse(cx - 58, 276, 22, 14, -0.3, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(cx + 58, 276, 22, 14, 0.3, 0, Math.PI * 2); c.fill();
      c.fillRect(cx - 56, 368, 112, 14);
      c.strokeStyle = 'rgba(201,160,69,0.8)';
      c.lineWidth = 2;
      for (let y = 290; y < 365; y += 10) for (let x = cx - 50; x < cx + 50; x += 12) { c.beginPath(); c.arc(x, y, 5, 0, Math.PI); c.stroke(); }
      // skirt + boots
      c.fillStyle = '#2c6a5a';
      c.beginPath(); c.moveTo(cx - 54, 470); c.lineTo(cx + 54, 470); c.lineTo(cx + 64, 560); c.lineTo(cx - 64, 560); c.fill();
      c.fillStyle = '#1a1a1a';
      c.fillRect(cx - 44, 560, 30, 24);
      c.fillRect(cx + 14, 560, 30, 24);
      // halberd
      const hx = cx + flip * 76;
      c.fillStyle = '#5a3a1a';
      c.fillRect(hx - 3, 150, 6, 430);
      c.fillStyle = '#cfd4d8';
      c.beginPath(); c.moveTo(hx, 128); c.lineTo(hx + 10, 160); c.lineTo(hx - 10, 160); c.fill();
      c.beginPath(); c.moveTo(hx, 168); c.quadraticCurveTo(hx + flip * 30, 178, hx, 196); c.fill();
    };
    god(56, -1, '#2a4f86', '#e7c79e');
    god(260, 1, '#6b2a5a', '#c96a4a');
    c.fillStyle = '#d8a630';
    for (let y = 140; y < 585; y += 30) { c.beginPath(); c.arc(64, y, 4, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(448, y, 4, 0, Math.PI * 2); c.fill(); }
  });
// Green glazed half-round roof tiles in rows down the slope (one repeat = 1.6 m)
const greenTileTex = () =>
  canvasTex(128, 128, (c) => {
    c.fillStyle = '#244a36';
    c.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 16) {
      const g = c.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, '#1e3f2e');
      g.addColorStop(0.45, '#5c9a72');
      g.addColorStop(0.7, '#3f7a56');
      g.addColorStop(1, '#1b3828');
      c.fillStyle = g;
      c.fillRect(x + 1, 0, 14, 128);
    }
    c.fillStyle = 'rgba(15,35,25,0.55)';
    for (let y = 0; y < 128; y += 16) c.fillRect(0, y, 128, 2);
    c.fillStyle = 'rgba(200,235,210,0.18)';
    for (let y = 3; y < 128; y += 16) c.fillRect(0, y, 128, 2);
  });
// Al-Abrar Mosque facade bay (3.2 m x 8 m): cream, ground-floor arch, upper arched window, white
// balustraded parapet
const abrarBayTex = () =>
  canvasTex(128, 320, (c) => {
    c.fillStyle = '#efe3c4';
    c.fillRect(0, 0, 128, 320);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 128, 40);
    c.fillStyle = '#d8c9a2';
    for (let x = 6; x < 128; x += 12) c.fillRect(x, 10, 6, 26);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 150, 128, 12);
    c.fillStyle = '#3a3a34';
    c.beginPath(); c.moveTo(24, 320); c.lineTo(24, 228); c.arc(64, 228, 40, Math.PI, 0); c.lineTo(104, 320); c.fill();
    c.fillStyle = '#5a7a6a';
    c.beginPath(); c.moveTo(40, 136); c.lineTo(40, 86); c.arc(64, 86, 24, Math.PI, 0); c.lineTo(88, 136); c.fill();
    c.fillStyle = '#ffffff';
    c.fillRect(0, 40, 8, 280);
    c.fillRect(120, 40, 8, 280);
  });
// Nagore Dargah facade bay (3 m x 8 m): salmon-pink render, white pilasters, arched windows,
// pierced parapet
const nagoreBayTex = () =>
  canvasTex(128, 320, (c) => {
    c.fillStyle = '#e8c3ae';
    c.fillRect(0, 0, 128, 320);
    c.fillStyle = '#f6efe6';
    c.fillRect(0, 0, 128, 44);
    c.fillStyle = '#c99c86';
    for (let x = 8; x < 128; x += 16) { c.beginPath(); c.arc(x + 4, 22, 5, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#f6efe6';
    c.fillRect(0, 44, 10, 276);
    c.fillRect(118, 44, 10, 276);
    c.fillRect(0, 160, 128, 10);
    for (const [y0, y1] of [[200, 300], [70, 145]] as [number, number][]) {
      c.fillStyle = '#f6efe6';
      c.beginPath(); c.moveTo(30, y1 + 4); c.lineTo(30, y0); c.arc(64, y0, 34, Math.PI, 0); c.lineTo(98, y1 + 4); c.fill();
      c.fillStyle = '#4a3a34';
      c.beginPath(); c.moveTo(38, y1); c.lineTo(38, y0); c.arc(64, y0, 26, Math.PI, 0); c.lineTo(90, y1); c.fill();
    }
  });
// Far East Square: green glass louvre skin (one repeat = 3 m x 3 m)
const fesGlassTex = () =>
  canvasTex(128, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#5fa79a');
    g.addColorStop(1, '#2f6f68');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 10) {
      c.fillStyle = 'rgba(210,240,230,0.35)';
      c.fillRect(0, y, 128, 3);
      c.fillStyle = 'rgba(20,50,45,0.35)';
      c.fillRect(0, y + 7, 128, 2);
    }
    c.fillStyle = '#3d4a48';
    c.fillRect(0, 0, 4, 128);
  });
// Vertical garden: ferns and creepers on a trellis (one repeat = 2 m)
const greenWallTex = () =>
  canvasTex(256, 256, (c) => {
    c.fillStyle = '#2f4a25';
    c.fillRect(0, 0, 256, 256);
    let s = 11;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 3 + rnd() * 7;
      const g = 90 + rnd() * 90;
      c.fillStyle = `rgb(${Math.round(g * 0.45)},${Math.round(g)},${Math.round(g * 0.35)})`;
      c.beginPath();
      c.ellipse(x, y, r, r * 0.55, rnd() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = 'rgba(60,64,68,0.85)';
    for (let x = 0; x < 256; x += 128) c.fillRect(x, 0, 4, 256);
    c.fillRect(0, 0, 256, 4);
  });
// Warm timber-look aluminium slats for the canopy soffit (one repeat = 2 m)
const soffitTex = () =>
  canvasTex(128, 128, (c) => {
    c.fillStyle = '#6b4a2e';
    c.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      c.fillStyle = y % 16 ? '#b98a5a' : '#a97a4c';
      c.fillRect(0, y, 128, 6);
    }
  });
// Lawn (one repeat = 4 m)
const grassTex = () =>
  canvasTex(256, 256, (c) => {
    c.fillStyle = '#4f7d34';
    c.fillRect(0, 0, 256, 256);
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * 256, y = rnd() * 256;
      c.fillStyle = rnd() < 0.5 ? 'rgba(120,160,70,0.5)' : 'rgba(40,70,25,0.45)';
      c.fillRect(x, y, 2 + rnd() * 3, 2 + rnd() * 3);
    }
  });
// Surface car park: asphalt, two facing rows of 5 m bays across a 6 m aisle (one repeat = 2.5 m x 16 m)
const bayTex = () =>
  canvasTex(64, 512, (c) => {
    c.fillStyle = '#3d3f42';
    c.fillRect(0, 0, 64, 512);
    let s = 3;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 700; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(90,92,95,0.5)' : 'rgba(25,26,28,0.5)';
      c.fillRect(rnd() * 64, rnd() * 512, 2, 2);
    }
    const m = 512 / 16;
    c.fillStyle = '#e8e8e0';
    c.fillRect(0, 0, 3, 5 * m);
    c.fillRect(0, 11 * m, 3, 5 * m);
    c.fillRect(0, 5 * m - 2, 64, 3);
    c.fillRect(0, 11 * m - 1, 64, 3);
  });
// Station name pylon (TEL brown band, TE18 code, trilingual name, exit number)
const pylonTex = (exit: string) =>
  canvasTex(256, 1024, (c) => {
    c.fillStyle = '#2f3438';
    c.fillRect(0, 0, 256, 1024);
    c.fillStyle = '#734538';
    c.fillRect(0, 0, 256, 120);
    // MRT mark
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(128, 60, 40, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#c8102e';
    c.font = 'bold 40px Arial';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('M', 128, 62);
    c.fillStyle = '#734538';
    c.beginPath();
    c.roundRect(58, 160, 140, 64, 16);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = 'bold 44px Arial';
    c.fillText('TE18', 128, 193);
    c.font = 'bold 50px Arial';
    c.fillText('Maxwell', 128, 300);
    c.font = 'bold 54px "PingFang SC","Heiti SC","Noto Sans SC",sans-serif';
    c.fillText('麦士威', 128, 380);
    c.font = '30px "Tamil Sangam MN","Noto Sans Tamil",sans-serif';
    c.fillText('மேக்ஸ்வெல்', 128, 450);
    c.fillStyle = '#f2c230';
    c.fillRect(48, 560, 160, 160);
    c.fillStyle = '#1f2326';
    c.font = 'bold 34px Arial';
    c.fillText('EXIT', 128, 600);
    c.font = 'bold 84px Arial';
    c.fillText(exit, 128, 670);
    c.fillStyle = '#ffffff';
    c.font = '26px Arial';
    c.fillText('Thomson-East', 128, 820);
    c.fillText('Coast Line', 128, 852);
  });
// White fascia lettering on the station's dark name band (transparent background)
const fasciaTex = () => {
  const t = canvasTex(1024, 128, (c) => {
    c.clearRect(0, 0, 1024, 128);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 76px Arial';
    c.fillText('Maxwell', 330, 66);
    c.font = 'bold 76px "PingFang SC","Heiti SC","Noto Sans SC",sans-serif';
    c.fillText('麦士威', 700, 66);
    c.fillStyle = '#734538';
    c.beginPath();
    c.roundRect(880, 30, 120, 70, 14);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = 'bold 44px Arial';
    c.fillText('TE18', 940, 66);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};
// Entrance mouth: lit soffit, escalators heading down, faregate glow
const mouthTex = () =>
  canvasTex(256, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#f2efe6');
    g.addColorStop(0.25, '#bfc3c4');
    g.addColorStop(1, '#3a3f44');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = 'rgba(255,255,240,0.9)';
      c.fillRect(10 + i * 31, 8, 20, 4);
    }
    // two escalators + stair
    for (const x0 of [30, 110, 180]) {
      c.fillStyle = '#5b6166';
      c.beginPath();
      c.moveTo(x0, 128); c.lineTo(x0 + 60, 128); c.lineTo(x0 + 45, 60); c.lineTo(x0 + 15, 60);
      c.fill();
      c.strokeStyle = '#2a2e31';
      c.lineWidth = 2;
      for (let y = 66; y < 128; y += 6) { c.beginPath(); c.moveTo(x0 + 15 - (y - 60) * 0.22, y); c.lineTo(x0 + 45 + (y - 60) * 0.22, y); c.stroke(); }
      c.fillStyle = '#1d2124';
      c.fillRect(x0 - 2, 60, 4, 68);
      c.fillRect(x0 + 58, 60, 4, 68);
    }
    c.fillStyle = '#f2c230';
    c.fillRect(0, 44, 256, 3);
  });

// ---- the builder ------------------------------------------------------------------------------
export interface LandmarkOptions {
  /** register a solid footprint for player / NPC collision */
  collide: (ring: Ring) => void;
  /** foliage card + bark materials shared with the street trees */
  leafMat?: THREE.Material;
  barkMat?: THREE.Material;
}

export function buildLandmarks(scene: THREE.Scene, opts: LandmarkOptions): Ring[] {
  if (disabled()) return [];
  const root = new THREE.Group();
  root.name = 'landmarks';

  const tLouvre = louvreTex();
  const tGlass = glassTex();
  const tSoffit = soffitTex();
  const tGrass = grassTex();
  const tBay = bayTex();
  const tGranite = graniteSlabTexture();

  const B = {
    glass: new Bucket(),
    louvre: new Bucket(),
    greenwall: new Bucket(),
    brick: new Bucket(),
    plaster: new Bucket(),
    terracotta: new Bucket(),
    dome: new Bucket(),
    windowDark: new Bucket(),
    gopuram: new Bucket(),
    gopuramBase: new Bucket(),
    templeWall: new Bucket(),
    gold: new Bucket(),
    mosqueWall: new Bucket(),
    mosqueGate: new Bucket(),
    mosqueGreen: new Bucket(),
    concrete: new Bucket(),
    thkBay: new Bucket(),
    thkDoor: new Bucket(),
    thkRed: new Bucket(),
    thkGreen: new Bucket(),
    thkTile: new Bucket(),
    thkWood: new Bucket(),
    ridgeGrey: new Bucket(),
    darkStone: new Bucket(),
    dragon: new Bucket(),
    teal: new Bucket(),
    abrar: new Bucket(),
    nagore: new Bucket(),
    fesGlass: new Bucket(),
    tiles: new Bucket(),
    domeGreen: new Bucket(),
    mint: new Bucket(),
    mintWall: new Bucket(),
    redCoping: new Bucket(),
    chambers: new Bucket(),
    white: new Bucket(), // fascia, roof edges, column casings
    steel: new Bucket(), // dark grey steel columns, frames, bins
    soffit: new Bucket(),
    roof: new Bucket(), // light grey metal roof decks
    green: new Bucket(), // planted green roof
    granite: new Bucket(),
    grass: new Bucket(),
    bay: new Bucket(),
    link: new Bucket(), // linkway roof (dark green metal)
    linkPost: new Bucket(),
    galv: new Bucket(), // galvanised bike racks, railings
    timber: new Bucket(),
    brown: new Bucket(), // TEL brown accents
    mouth: new Bucket(),
    bark: new Bucket(),
    leaf: new Bucket(),
  };

  const mats: Record<keyof typeof B, THREE.Material> = {
    glass: new THREE.MeshStandardMaterial({ map: tGlass, metalness: 0.35, roughness: 0.12, color: '#ffffff' }),
    louvre: new THREE.MeshStandardMaterial({ map: tLouvre, metalness: 0.45, roughness: 0.45 }),
    greenwall: new THREE.MeshStandardMaterial({ map: greenWallTex(), roughness: 0.9 }),
    brick: new THREE.MeshStandardMaterial({ map: brickBayTex(), roughness: 0.85 }),
    plaster: new THREE.MeshStandardMaterial({ color: '#eee8da', roughness: 0.75 }),
    terracotta: new THREE.MeshStandardMaterial({ color: '#a4553a', roughness: 0.85 }),
    dome: new THREE.MeshStandardMaterial({ color: '#8f4a34', roughness: 0.6, metalness: 0.1 }),
    windowDark: new THREE.MeshStandardMaterial({ color: '#23402f', roughness: 0.6 }),
    gopuram: new THREE.MeshStandardMaterial({ map: gopuramTierTex(), roughness: 0.75 }),
    gopuramBase: new THREE.MeshStandardMaterial({ map: gopuramBaseTex(), roughness: 0.8 }),
    templeWall: new THREE.MeshStandardMaterial({ map: templeWallTex(), roughness: 0.85, side: THREE.DoubleSide }),
    gold: new THREE.MeshStandardMaterial({ color: '#c9a045', metalness: 0.65, roughness: 0.35 }),
    mosqueWall: new THREE.MeshStandardMaterial({ map: mosqueWallTex(), roughness: 0.8 }),
    mosqueGate: new THREE.MeshStandardMaterial({ map: mosqueGateTex(), roughness: 0.8 }),
    mosqueGreen: new THREE.MeshStandardMaterial({ color: '#2f7d4a', roughness: 0.6 }),
    concrete: new THREE.MeshStandardMaterial({ map: tGranite, color: '#a9aeae', roughness: 0.85 }),
    thkBay: new THREE.MeshStandardMaterial({ map: thkBayTex(), roughness: 0.6 }),
    thkDoor: new THREE.MeshStandardMaterial({ map: thkDoorTex(), roughness: 0.6 }),
    thkRed: new THREE.MeshStandardMaterial({ color: '#8e1c18', roughness: 0.55 }),
    thkGreen: new THREE.MeshStandardMaterial({ color: '#3b7a55', roughness: 0.35, metalness: 0.1 }),
    thkTile: new THREE.MeshStandardMaterial({ map: greenTileTex(), roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide }),
    thkWood: new THREE.MeshStandardMaterial({ color: '#2a1712', roughness: 0.55 }),
    ridgeGrey: new THREE.MeshStandardMaterial({ color: '#a7a69d', roughness: 0.6 }),
    darkStone: new THREE.MeshStandardMaterial({ color: '#3a3733', roughness: 0.7 }),
    dragon: new THREE.MeshStandardMaterial({ color: '#4f8a6e', roughness: 0.4, metalness: 0.15 }),
    teal: new THREE.MeshStandardMaterial({ color: '#2c8c8c', roughness: 0.4 }),
    abrar: new THREE.MeshStandardMaterial({ map: abrarBayTex(), roughness: 0.8 }),
    nagore: new THREE.MeshStandardMaterial({ map: nagoreBayTex(), roughness: 0.8 }),
    fesGlass: new THREE.MeshStandardMaterial({ map: fesGlassTex(), roughness: 0.2, metalness: 0.3 }),
    tiles: new THREE.MeshStandardMaterial({ map: makeRoofTiles(), roughness: 0.75, side: THREE.DoubleSide }),
    domeGreen: new THREE.MeshStandardMaterial({ color: '#86b9a0', roughness: 0.45, metalness: 0.15 }),
    mint: new THREE.MeshStandardMaterial({ color: '#a8d8bd', roughness: 0.75 }),
    mintWall: new THREE.MeshStandardMaterial({ map: mintWallTex(), roughness: 0.8, side: THREE.DoubleSide }),
    redCoping: new THREE.MeshStandardMaterial({ color: '#9e2a22', roughness: 0.6 }),
    chambers: new THREE.MeshStandardMaterial({ map: chambersBayTex(), roughness: 0.8 }),
    white: new THREE.MeshStandardMaterial({ color: '#eceff1', metalness: 0.2, roughness: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ color: '#3b4248', metalness: 0.55, roughness: 0.4 }),
    soffit: new THREE.MeshStandardMaterial({ map: tSoffit, roughness: 0.7, side: THREE.DoubleSide }),
    roof: new THREE.MeshStandardMaterial({ color: '#b9bec2', metalness: 0.4, roughness: 0.5 }),
    green: new THREE.MeshStandardMaterial({ map: tGrass, color: '#a7c08a', roughness: 0.95 }),
    granite: new THREE.MeshStandardMaterial({ map: tGranite, color: '#d6d2ca', roughness: 0.8 }),
    grass: new THREE.MeshStandardMaterial({ map: tGrass, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    bay: new THREE.MeshStandardMaterial({ map: tBay, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    link: new THREE.MeshStandardMaterial({ color: '#2f5f3e', metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide }),
    linkPost: new THREE.MeshStandardMaterial({ color: '#c9ced1', metalness: 0.4, roughness: 0.45 }),
    galv: new THREE.MeshStandardMaterial({ color: '#a8afb5', metalness: 0.7, roughness: 0.35 }),
    timber: new THREE.MeshStandardMaterial({ color: '#8a5d38', roughness: 0.7 }),
    brown: new THREE.MeshStandardMaterial({ color: '#734538', roughness: 0.55 }),
    mouth: new THREE.MeshStandardMaterial({ map: mouthTex(), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.18, emissiveMap: null }),
    bark: opts.barkMat ?? new THREE.MeshStandardMaterial({ color: '#6b5a48', roughness: 0.9 }),
    leaf: opts.leafMat ?? new THREE.MeshStandardMaterial({ color: '#4c7a33', roughness: 0.8, side: THREE.DoubleSide }),
  };
  (mats.mouth as THREE.MeshStandardMaterial).emissiveMap = (mats.mouth as THREE.MeshStandardMaterial).map;

  const GROUND = 0.135;
  const footprints: Ring[] = [];
  const extras: THREE.Object3D[] = [];

  // ---------------------------------------------------------------------------------------------
  // Station entrance: glass entrance face(s), aluminium louvre walls, a broad overhanging flat
  // canopy (white fascia, timber-look soffit, planted roof), escalator mouth, name pylon.
  const station = (
    ring: Ring,
    o: {
      h: number;
      glassEdges: number[];
      greenEdges?: number[];
      mouthEdge: number;
      overhang: number;
      exit: string;
      greenRoof?: boolean;
      /** set the enclosed hall back from the outline, leaving an open colonnade under the canopy */
      inset?: number;
      vent?: { x: number; z: number; w: number; d: number; h: number; rot: number };
    }
  ) => {
    footprints.push(ring);
    const outline = ring;
    if (o.inset) ring = offsetRing(ring, -o.inset);
    opts.collide(ring);
    // granite plinth
    const plinth = offsetRing(outline, 0.6);
    prismWalls(B.granite, plinth, GROUND, 0.35, 2.4, 2.4);
    cap(B.granite, plinth, 0.35, true, 2.4);
    // walls
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const n = edgeNormal(ring, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (i === o.mouthEdge) {
        // open mouth in the middle of the glass face: glass | mouth | glass
        const m = Math.min(8, L * 0.45);
        const t0 = (L - m) / 2 / L, t1 = 1 - t0;
        const p0: [number, number] = [a[0] + (c[0] - a[0]) * t0, a[1] + (c[1] - a[1]) * t0];
        const p1: [number, number] = [a[0] + (c[0] - a[0]) * t1, a[1] + (c[1] - a[1]) * t1];
        wall(B.glass, a, p0, 0.35, o.h, n, 1.5, 5);
        wall(B.glass, p1, c, 0.35, o.h, n, 1.5, 5);
        // mouth (recess look) + yellow-edged threshold
        wall(B.mouth, [p0[0] + n[0] * 0.05, p0[1] + n[1] * 0.05], [p1[0] + n[0] * 0.05, p1[1] + n[1] * 0.05], 0.35, Math.min(o.h, 4.2), n, m, Math.min(o.h, 4.2) - 0.35, 0);
        // mouth uv: one image across the opening
        const last = B.mouth.geos[B.mouth.geos.length - 1];
        const uv = last.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) > 0.5 ? 1 : 0, uv.getY(k) > 0.5 ? 1 : 0);
        if (o.h > 4.4) wall(B.glass, p0, p1, 4.2, o.h, n, 1.5, 5);
        // jamb fins
        for (const p of [p0, p1]) box(B.steel, 0.3, o.h - 0.35, 0.6, p[0] + n[0] * 0.3, (o.h + 0.35) / 2, p[1] + n[1] * 0.3, -Math.atan2(c[1] - a[1], c[0] - a[0]));
        // name pylon in front of the mouth
        const po = (o.inset ?? 0) + o.overhang + 1.8;
        const mx = (p0[0] + p1[0]) / 2 + n[0] * po, mz = (p0[1] + p1[1]) / 2 + n[1] * po;
        const off = (m / 2 + 1.6) / L;
        const px = mx + (c[0] - a[0]) * off, pz = mz + (c[1] - a[1]) * off;
        const pyl = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 4.4, 0.35),
          [mats.steel, mats.steel, mats.steel, mats.steel, new THREE.MeshStandardMaterial({ map: pylonTex(o.exit), roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.12, emissiveMap: null }), new THREE.MeshStandardMaterial({ map: pylonTex(o.exit), roughness: 0.5 })]
        );
        const pm = pyl.material as THREE.MeshStandardMaterial[];
        pm[4].emissiveMap = pm[4].map;
        pyl.position.set(px, GROUND + 2.2, pz);
        pyl.rotation.y = Math.atan2(n[0], n[1]);
        pyl.castShadow = true;
        extras.push(pyl);
        opts.collide([[px - 0.6, pz - 0.6], [px + 0.6, pz - 0.6], [px + 0.6, pz + 0.6], [px - 0.6, pz + 0.6]]);
        // fascia lettering over the mouth
        const fl = new THREE.Mesh(
          new THREE.PlaneGeometry(8, 1),
          new THREE.MeshStandardMaterial({ map: fasciaTex(), transparent: true, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.25, emissiveMap: null, depthWrite: false })
        );
        (fl.material as THREE.MeshStandardMaterial).emissiveMap = (fl.material as THREE.MeshStandardMaterial).map;
        const fo = (o.inset ?? 0) + o.overhang + 0.03;
        const fx = (p0[0] + p1[0]) / 2 + n[0] * fo, fz = (p0[1] + p1[1]) / 2 + n[1] * fo;
        fl.position.set(fx, o.h + 0.42, fz);
        fl.rotation.y = Math.atan2(n[0], n[1]);
        extras.push(fl);
      } else if (o.glassEdges.includes(i)) {
        wall(B.glass, a, c, 0.35, o.h, n, 1.5, 5);
      } else if (o.greenEdges?.includes(i)) {
        // vertical garden on a steel trellis, louvred strip above
        wall(B.greenwall, a, c, 0.35, o.h - 1.0, n, 2, 2);
        wall(B.louvre, a, c, o.h - 1.0, o.h, n, 1.2, 1.2);
      } else {
        wall(B.louvre, a, c, 0.35, o.h, n, 1.2, 1.2);
      }
    }
    // corner columns
    for (const p of ring) cyl(B.steel, 0.22, 0.22, o.h - 0.35, p[0], (o.h + 0.35) / 2, p[1], 10);
    // canopy: soffit, white fascia band, planted (or metal) deck
    const can = offsetRing(outline, o.overhang);
    cap(B.soffit, can, o.h, false, 2);
    prismWalls(B.white, can, o.h, o.h + 0.85, 1, 1);
    cap(o.greenRoof ? B.green : B.roof, offsetRing(can, -0.04), o.h + 0.78, true, 4);
    // slim white columns along the canopy edge, about every 6 m
    const colRing = o.inset ? offsetRing(outline, Math.min(0.4, o.overhang - 0.3)) : can;
    for (let i = 0; i < colRing.length; i++) {
      const a = colRing[i], c = colRing[(i + 1) % colRing.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const n = o.inset ? Math.max(1, Math.round(L / 6)) : 1;
      for (let k = 0; k < n; k++) {
        const x = a[0] + ((c[0] - a[0]) * k) / n, z = a[1] + ((c[1] - a[1]) * k) / n;
        cyl(o.inset ? B.white : B.steel, 0.16, 0.16, o.h - GROUND, x, (o.h + GROUND) / 2, z, 10);
        if (o.inset) opts.collide([[x - 0.25, z - 0.25], [x + 0.25, z - 0.25], [x + 0.25, z + 0.25], [x - 0.25, z + 0.25]]);
      }
    }
    // ventilation shaft rising through the canopy
    if (o.vent) {
      const v = o.vent;
      // grey precast services block, louvred band and dark glazed clerestory on top
      box(B.concrete, v.w, v.h - 2.4, v.d, v.x, (v.h - 2.4) / 2, v.z, v.rot, 2.4);
      box(B.louvre, v.w, 1.2, v.d, v.x, v.h - 1.8, v.z, v.rot, 1.2);
      box(B.glass, v.w - 0.2, 1.2, v.d - 0.2, v.x, v.h - 0.6, v.z, v.rot, 0);
      box(B.white, v.w + 0.3, 0.3, v.d + 0.3, v.x, v.h + 0.15, v.z, v.rot);
    }
  };

  // Maxwell Exit 2: South Bridge Rd / Maxwell Rd junction, beside the bus stop
  station(EXIT2, {
    h: 5.2,
    glassEdges: [0, 5, 1],
    greenEdges: [2, 4],
    mouthEdge: 0,
    overhang: 1.2,
    inset: 4.5,
    exit: '2',
    greenRoof: false,
    vent: { x: -36.5, z: 0.5, w: 13, d: 8, h: 10.5, rot: -0.56 },
  });
  // Maxwell Exit 1: Kreta Ayer Rd side, by the Buddha Tooth Relic Temple
  station(EXIT1, { h: 4.8, glassEdges: [3, 0], mouthEdge: 2, overhang: 1.2, inset: 2.5, exit: '1', greenRoof: false });
  // Maxwell Exit 3: Neil Rd. Long low station block with the entrance at its west end.
  station(EXIT3, {
    h: 5.0,
    glassEdges: [8, 9, 0],
    mouthEdge: 9,
    overhang: 1.6,
    exit: '3',
    greenRoof: true,
    vent: { x: 170, z: -86, w: 10, d: 6, h: 10, rot: 0.46 },
  });

  // Exit 3 forecourt canopy (OSM building=roof): white columns under a flat metal canopy
  {
    const r = EXIT3_CANOPY;
    footprints.push(r);
    cap(B.soffit, r, 4.4, false, 2);
    prismWalls(B.white, r, 4.4, 4.9, 1, 1);
    cap(B.roof, r, 4.9, true, 4);
    const [cx, cz] = centroid(r);
    for (const p of r) {
      const x = p[0] + (cx - p[0]) * 0.12, z = p[1] + (cz - p[1]) * 0.12;
      cyl(B.white, 0.18, 0.18, 4.3, x, 2.25, z, 10);
      opts.collide([[x - 0.25, z - 0.25], [x + 0.25, z - 0.25], [x + 0.25, z + 0.25], [x - 0.25, z + 0.25]]);
    }
  }

  // Jinrikisha Station: two-storey red-brick wedge, white plaster dressings, octagonal corner
  // tower at the apex facing the junction, with a drum, dome, lantern and finial.
  {
    const r = JINRIKISHA;
    footprints.push(r);
    opts.collide(r);
    const H = 9.2;
    prismWalls(B.brick, r, 0, H, 3.6, H);
    prismWalls(B.plaster, offsetRing(r, 0.15), H - 0.9, H - 0.5, 1, 1); // projecting cornice
    // orange clay hipped roof over the wedge (the tower hides the pinched apex)
    hipRoof(B.tiles, offsetRing(r, 0.55), H - 0.5, 3.2, 2.3);
    // tower at the apex (vertices 4..6 form the rounded tip)
    const tip = r[5];
    const [ccx, ccz] = centroid(r);
    const dl = Math.hypot(ccx - tip[0], ccz - tip[1]);
    const tx = tip[0] + ((ccx - tip[0]) / dl) * 3.0, tz = tip[1] + ((ccz - tip[1]) / dl) * 3.0;
    const R = 3.5;
    const oct = (rad: number, h: number, y: number, b: Bucket, uRep = 8, vRep = 1) => {
      const g = new THREE.CylinderGeometry(rad, rad, h, 8, 1, true);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uRep, uv.getY(i) * vRep);
      g.rotateY(Math.PI / 8);
      g.translate(tx, y + h / 2, tz);
      b.add(g);
    };
    oct(R, H, 0, B.brick, 8, 1);
    // cornice ring and parapet at roof level
    oct(R + 0.25, 0.5, H - 0.9, B.plaster, 8, 1);
    // white upper stage with arched openings
    oct(R - 0.4, 3.0, H, B.plaster, 8, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8 + Math.PI / 8;
      const ox = tx + Math.cos(a) * (R - 0.35), oz = tz - Math.sin(a) * (R - 0.35);
      box(B.windowDark, 1.0, 1.8, 0.1, ox, H + 1.4, oz, a + Math.PI / 2);
    }
    oct(R - 0.1, 0.35, H + 3.0, B.plaster, 8, 1);
    // dome
    {
      const g = new THREE.SphereGeometry(R - 0.45, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      g.scale(1, 0.95, 1);
      g.translate(tx, H + 3.35, tz);
      B.domeGreen.add(g);
    }
    // lantern + finial
    oct(0.55, 1.1, H + 3.35 + (R - 0.45) * 0.92, B.plaster, 8, 1);
    {
      const y0 = H + 3.35 + (R - 0.45) * 0.92 + 1.1;
      const g = new THREE.ConeGeometry(0.7, 0.9, 8);
      g.translate(tx, y0 + 0.45, tz);
      B.domeGreen.add(g);
      cyl(B.steel, 0.04, 0.06, 1.2, tx, y0 + 1.4, tz, 6);
    }
    // name panel over the apex entrance
    const dir = Math.atan2(tip[0] - ccx, tip[1] - ccz);
    const sx = tx + Math.sin(dir) * (R + 0.08), sz = tz + Math.cos(dir) * (R + 0.08);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.7),
      new THREE.MeshStandardMaterial({
        map: canvasTex(512, 138, (c) => {
          c.fillStyle = '#efe9dc';
          c.fillRect(0, 0, 512, 138);
          c.fillStyle = '#5a2a1c';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.font = 'bold 44px Georgia, serif';
          c.fillText('JINRIKISHA STATION', 256, 50);
          c.font = '30px Georgia, serif';
          c.fillText('1903', 256, 105);
        }),
        roughness: 0.7,
      })
    );
    sign.position.set(sx, 4.95, sz);
    sign.rotation.y = dir;
    extras.push(sign);
  }

  // Ventilation building beside the car park: granite base, louvred upper walls, brown band
  {
    const r = VENT;
    footprints.push(r);
    opts.collide(r);
    prismWalls(B.granite, r, GROUND, 2.4, 2.4, 2.4);
    prismWalls(B.louvre, r, 2.4, 8.4, 1.2, 1.2);
    prismWalls(B.brown, offsetRing(r, 0.05), 6.4, 7.0, 1, 1);
    prismWalls(B.white, offsetRing(r, 0.15), 8.4, 9.0, 1, 1);
    cap(B.roof, r, 8.9, true, 4);
    cap(B.white, offsetRing(r, 0.15), 9.0, true, 1);
  }

  // ---------------------------------------------------------------------------------------------
  // Lawns: granite kerb band, grass just above it
  const lawnSimple = (r: Ring) => {
    const outer = offsetRing(r, 0.18);
    prismWalls(B.granite, outer, GROUND - 0.02, 0.26, 2.4, 2.4);
    cap(B.granite, outer, 0.26, true, 2.4);
    cap(B.grass, r, 0.265, true, 4);
  };
  lawnSimple(LAWN);
  lawnSimple(KADA_LAWN);

  // Trees: rain trees on the Maxwell lawn, smaller trees around the exits
  const rnd = (() => {
    let s = 12345;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  const tree = (x: number, z: number, sc: number) => {
    const trunkH = 3.4 * sc;
    cyl(B.bark, 0.15 * sc, 0.26 * sc, trunkH, x, trunkH / 2 + 0.2, z, 9);
    // limbs fanning out from the top of the trunk into the canopy
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rnd();
      const len = 2.8 * sc;
      const tilt = 0.75 + rnd() * 0.3;
      const g = new THREE.CylinderGeometry(0.06 * sc, 0.13 * sc, len, 6);
      g.rotateZ(-tilt);
      g.rotateY(a);
      const r = Math.sin(tilt) * len * 0.5;
      g.translate(x + Math.cos(a) * r, trunkH + 0.2 + Math.cos(tilt) * len * 0.5, z - Math.sin(a) * r);
      B.bark.add(g);
    }
    // rain-tree umbrella: two rings of foliage clumps plus a crown, each three crossed cards
    const R = 3.9 * sc;
    const clumps: [number, number, number][] = [[0, 0, 1]];
    for (let i = 0; i < 6; i++) clumps.push([(i / 6) * Math.PI * 2 + rnd() * 0.4, 0.45 + rnd() * 0.15, 0.6]);
    for (let i = 0; i < 9; i++) clumps.push([(i / 9) * Math.PI * 2 + rnd() * 0.4, 0.8 + rnd() * 0.2, 0.15]);
    for (const [a, f, lift] of clumps) {
      const rr = R * f * (f > 0 ? 1 : 0);
      const cx = x + Math.cos(a) * rr, cz = z - Math.sin(a) * rr;
      const cy = trunkH + 1.6 * sc + lift * 1.1 * sc + rnd() * 0.4;
      const size = (3.0 + rnd() * 1.4) * sc;
      for (let k = 0; k < 3; k++) {
        const g = new THREE.PlaneGeometry(size, size * 0.75);
        if (k === 2) g.rotateX(-Math.PI / 2 + 0.2);
        else g.rotateX(k ? 0.35 : -0.35);
        g.rotateY(a + k * 1.25);
        g.translate(cx, cy, cz);
        B.leaf.add(g);
      }
    }
    const t = 0.45 * sc;
    opts.collide([[x - t, z - t], [x + t, z - t], [x + t, z + t], [x - t, z + t]]);
  };
  // Maxwell lawn: trees spread along its length (avoid the big street tree already at (-22,-18.5))
  for (const [x, z, s] of [
    [-33.5, -32.0, 1.25], [-42.0, -41.5, 1.35], [-50.5, -52.0, 1.2], [-57.5, -60.0, 1.1],
    [-49.5, -34.5, 1.0], [-62.0, -44.0, 1.05], [-30.0, -26.5, 0.85],
    [-87.5, -73.5, 1.1], [-90.5, -66.5, 0.9],
  ] as [number, number, number][])
    tree(x, z, s);

  // Exit 1 forecourt: two raised planters of clipped shrubs and small trees either side of the
  // entrance path, between the station and South Bridge Rd (as on the street today)
  {
    const a0 = EXIT1[2], a1 = EXIT1[3];
    const n = edgeNormal(EXIT1, 2);
    const P = (t: number, off: number): [number, number] => [a0[0] + (a1[0] - a0[0]) * t + n[0] * off, a0[1] + (a1[1] - a0[1]) * t + n[1] * off];
    for (const [t0, t1] of [[0.03, 0.33], [0.67, 0.97]]) {
      const bed: Ring = [P(t0, 4.0), P(t1, 4.0), P(t1, 10.5), P(t0, 10.5)];
      prismWalls(B.granite, bed, GROUND - 0.02, 0.5, 2.4, 2.4);
      const hedge = offsetRing(bed, -0.25);
      prismWalls(B.greenwall, hedge, 0.5, 1.15, 2, 2);
      cap(B.greenwall, hedge, 1.15, true, 2);
      opts.collide(bed);
      for (const t of [t0 + 0.07, (t0 + t1) / 2, t1 - 0.07]) {
        const [x, z] = P(t, 7.2 + (t === (t0 + t1) / 2 ? 1.2 : -0.6));
        tree(x, z, 0.75);
      }
    }
  }

  // Palm: slim ringed trunk, crown of drooping fronds (foliage cards)
  const palm = (x: number, z: number, h: number) => {
    cyl(B.bark, 0.11, 0.15, h, x, h / 2 + 0.2, z, 7);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + rnd() * 0.3;
      const g = new THREE.PlaneGeometry(2.6, 0.9);
      g.translate(1.3, 0, 0);
      g.rotateX(Math.PI / 2 - 0.3);
      g.rotateZ(-0.35 - rnd() * 0.25);
      g.rotateY(a);
      g.translate(x, h + 0.2, z);
      B.leaf.add(g);
    }
  };
  // Jinrikisha Station: palms in the planting strip along both street fronts
  for (const ei of [6, 2]) {
    const a0 = JINRIKISHA[ei], a1 = JINRIKISHA[(ei + 1) % JINRIKISHA.length];
    const n = edgeNormal(JINRIKISHA, ei);
    const L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
    for (let d = 5; d < L - 3; d += 4.2) {
      const t = d / L;
      palm(a0[0] + (a1[0] - a0[0]) * t + n[0] * 2.4, a0[1] + (a1[1] - a0[1]) * t + n[1] * 2.4, 2.6 + rnd() * 1.2);
    }
  }
  // Maxwell Chambers: mature rain trees in the verge along Maxwell Rd
  for (const ei of [3, 7, 8]) {
    const r = MAXWELL_CHAMBERS;
    const a0 = r[ei], a1 = r[(ei + 1) % r.length];
    const n = edgeNormal(r, ei);
    const L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
    for (let d = 6; d < L - 4; d += 14) {
      const t = d / L;
      tree(a0[0] + (a1[0] - a0[0]) * t + n[0] * 5.5, a0[1] + (a1[1] - a0[1]) * t + n[1] * 5.5, 1.5);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Thian Hock Keng (Telok Ayer St): Hokkien temple on a granite plinth. Front hall with a raised
  // centre bay, lacquered timber and moon windows, door-god doors, stone lions; main hall behind a
  // courtyard; glazed-edged clay roofs with curved swallowtail ridges, dragons and figurines.
  // The rest of the OSM block (white three-storey on the north, shophouse and clan house on the
  // south) is filled with plain rendered blocks so nothing is left empty.
  {
    footprints.push(THK_BLOCK);
    const C0: [number, number] = [-355.5, 2.0];
    const U: [number, number] = [-0.478, 0.878]; // along Telok Ayer St, south -> north
    const W: [number, number] = [0.878, 0.478]; // inward, away from the street
    const FORE = 6.0; // granite forecourt with bollards between the kerb and the steps
    const C: [number, number] = [C0[0] + W[0] * FORE, C0[1] + W[1] * FORE];
    const L = (sAl: number, d: number): [number, number] => [C[0] + U[0] * sAl + W[0] * d, C[1] + U[1] * sAl + W[1] * d];
    const rect = (s0: number, s1: number, d0: number, d1: number): Ring => [L(s0, d0), L(s1, d0), L(s1, d1), L(s0, d1)];
    const rotU = -Math.atan2(U[1], U[0]); // box local x along U
    const V3 = (sAl: number, d: number, y: number) => { const [x, z] = L(sAl, d); return new THREE.Vector3(x, y, z); };
    // gable roof over s0..s1, d0..d1; eaves at y0, ridge at y1 (ridge along s)
    const gable = (s0: number, s1: number, d0: number, d1: number, y0: number, y1: number) => {
      const o = 0.9;
      const dm = (d0 + d1) / 2;
      const run = (d1 - d0) / 2 + o;
      const slope = Math.hypot(run, y1 - y0);
      for (const [da, sign] of [[d0 - o, -1], [d1 + o, 1]] as [number, number][]) {
        const n = new THREE.Vector3(W[0] * sign * (y1 - y0), run, W[1] * sign * (y1 - y0)).normalize();
        quad(B.thkTile, [V3(s0 - o, da, y0), V3(s1 + o, da, y0), V3(s1 + o, dm, y1), V3(s0 - o, dm, y1)],
          [[0, 0], [(s1 - s0 + 2 * o) / 3.4, 0], [(s1 - s0 + 2 * o) / 3.4, slope / 3.4], [0, slope / 3.4]], n);
        // eave: a glazed roll along the edge that sweeps up at both corners
        {
          const pts: THREE.Vector3[] = [];
          const sa = s0 - o - 0.4, sb = s1 + o + 0.4, mid = (s0 + s1) / 2, half = (sb - sa) / 2;
          for (let k = 0; k <= 16; k++) {
            const sv = sa + ((sb - sa) * k) / 16;
            const f = Math.abs(sv - mid) / half;
            pts.push(V3(sv, da + sign * (0.05 + Math.pow(f, 6) * 0.3), y0 + 0.06 + Math.pow(f, 6) * 0.6));
          }
          B.ridgeGrey.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.09, 6, false));
        }
      }
      // gable ends: dark timber
      for (const sv of [s0 - o, s1 + o]) {
        const n = new THREE.Vector3(U[0] * Math.sign(sv - (s0 + s1) / 2), 0, U[1] * Math.sign(sv - (s0 + s1) / 2));
        const g = new THREE.BufferGeometry();
        const a = V3(sv, d0 - o, y0), b = V3(sv, d1 + o, y0), t = V3(sv, dm, y1);
        g.setFromPoints([a, b, t]);
        g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
        g.computeVertexNormals();
        if (g.attributes.normal.getX(0) * n.x + g.attributes.normal.getZ(0) * n.z < 0) { g.setFromPoints([a, t, b]); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0.5, 1, 1, 0], 2)); g.computeVertexNormals(); }
        B.thkWood.add(g);
      }
      // ridge: one smooth grey roll, level in the middle, sweeping up into curled swallowtails
      const half = (s1 - s0) / 2 + o;
      const mid = (s0 + s1) / 2;
      const rise = Math.min(1.8, 0.6 + half * 0.12);
      {
        const pts: THREE.Vector3[] = [];
        pts.push(V3(mid - half - 0.2, dm, y1 + 0.25 + rise * 1.35));
        pts.push(V3(mid - half - 0.55, dm, y1 + 0.25 + rise * 1.05));
        for (let k = 0; k <= 12; k++) {
          const sv = mid - half + (2 * half * k) / 12;
          const f = Math.abs(sv - mid) / half;
          pts.push(V3(sv, dm, y1 + 0.25 + Math.pow(f, 4) * rise));
        }
        pts.push(V3(mid + half + 0.55, dm, y1 + 0.25 + rise * 1.05));
        pts.push(V3(mid + half + 0.2, dm, y1 + 0.25 + rise * 1.35));
        B.ridgeGrey.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.24, 8, false));
        // ridge base course
        const [x, z] = L(mid, dm);
        box(B.ridgeGrey, 2 * half - 0.6, 0.3, 0.55, x, y1 + 0.1, z, rotU);
      }
      // twin dragons (sinuous glazed bodies, gold heads) chasing a flaming pearl at the centre
      const [px, pz] = L(mid, dm);
      const pearl = new THREE.SphereGeometry(0.3, 10, 8);
      pearl.translate(px, y1 + 1.2, pz);
      B.gold.add(pearl);
      if (half > 4) {
        for (const sg of [-1, 1]) {
          const pts: THREE.Vector3[] = [];
          for (let k = 0; k <= 10; k++) {
            const sv = mid + sg * (0.7 + k * 0.32);
            pts.push(V3(sv, dm + Math.sin(k * 0.9) * 0.18, y1 + 0.75 + Math.sin(k * 1.1) * 0.3 + k * 0.03));
          }
          B.dragon.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.14, 6, false));
          const [hx, hz] = L(mid + sg * 0.62, dm);
          const hd = new THREE.SphereGeometry(0.24, 8, 6);
          hd.scale(1.4, 1, 1);
          hd.translate(hx, y1 + 0.85, hz);
          B.gold.add(hd);
        }
      }
      // small glazed figurines standing along the ridge
      for (const sg of [-1, 1])
        for (let k = 1; k <= 2; k++) {
          const sv = mid + sg * half * (0.45 + k * 0.17);
          const [fx, fz] = L(sv, dm);
          const f = Math.abs(sv - mid) / half;
          box(k % 2 ? B.teal : B.gold, 0.2, 0.45, 0.2, fx, y1 + 0.55 + Math.pow(f, 4) * rise, fz, rotU);
        }
    };
    // granite plinth + steps
    const plinth = rect(-17, 17, -0.5, 40);
    prismWalls(B.granite, plinth, GROUND, 0.75, 2.4, 2.4);
    cap(B.granite, plinth, 0.75, true, 2.4);
    for (let k = 0; k < 3; k++) {
      const st = rect(-5, 5, -0.5 - 0.4 * (k + 1), -0.5);
      cap(B.granite, st, 0.75 - 0.2 * (k + 1), true, 2.4);
      prismWalls(B.granite, st, GROUND, 0.75 - 0.2 * (k + 1), 2.4, 2.4);
    }
    // front hall: centre bay (doors) + side bays (moon windows), flanking lower wings
    const bayWall = (s0: number, s1: number, d0: number, d1: number, h: number, front: Bucket) => {
      const r = rect(s0, s1, d0, d1);
      wall(front, r[0], r[1], 0.75, h, [-W[0], -W[1]], 4, h - 0.75 + 0.75, 0);
      wall(B.thkWood, r[1], r[2], 0.75, h, [U[0], U[1]], 1, 1);
      wall(B.thkWood, r[2], r[3], 0.75, h, [W[0], W[1]], 1, 1);
      wall(B.thkWood, r[3], r[0], 0.75, h, [-U[0], -U[1]], 1, 1);
      opts.collide(r);
    };
    // centre door bay: one texture across 6 m
    {
      const r = rect(-3, 3, 1.5, 12);
      quad(B.thkDoor, [V3(-3, 1.5, 0.75), V3(3, 1.5, 0.75), V3(3, 1.5, 6.2), V3(-3, 1.5, 6.2)], [[0, 0], [1, 0], [1, 1], [0, 1]], new THREE.Vector3(-W[0], 0, -W[1]));
      wall(B.thkWood, r[1], r[2], 0.75, 6.2, [U[0], U[1]], 1, 1);
      wall(B.thkWood, r[3], r[0], 0.75, 6.2, [-U[0], -U[1]], 1, 1);
      opts.collide(rect(-3, 3, 2.0, 12));
    }
    bayWall(-11, -3, 1.5, 12, 5.0, B.thkBay);
    bayWall(3, 11, 1.5, 12, 5.0, B.thkBay);
    bayWall(-17, -11, 2.5, 11, 4.2, B.thkBay);
    bayWall(11, 17, 2.5, 11, 4.2, B.thkBay);
    // verandah columns along the front
    for (const sv of [-10.5, -7, -3.5, 3.5, 7, 10.5]) {
      const [x, z] = L(sv, 0.4);
      cyl(B.darkStone, 0.26, 0.28, 5.0, x, 3.25, z, 12);
      cyl(B.darkStone, 0.4, 0.4, 0.35, x, 0.92, z, 8); // base
      if (Math.abs(sv) < 5) {
        // carved dragon coiling up the two door columns
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 40; k++) {
          const a = k * 0.42;
          pts.push(new THREE.Vector3(x + Math.cos(a) * 0.31, 1.2 + k * 0.095, z + Math.sin(a) * 0.31));
        }
        B.dragon.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.09, 6, false));
        const hd = new THREE.SphereGeometry(0.16, 8, 6);
        hd.translate(pts[40].x, pts[40].y + 0.1, pts[40].z);
        B.gold.add(hd);
      }
      opts.collide([[x - 0.3, z - 0.3], [x + 0.3, z - 0.3], [x + 0.3, z + 0.3], [x - 0.3, z + 0.3]]);
    }
    // tiered front: tall centre roof, lower roofs over the side bays, lowest over the wings
    gable(-5, 5, -0.2, 12.5, 6.6, 9.6);
    gable(-11.5, -5.2, 0.2, 12.2, 5.3, 7.6);
    gable(5.2, 11.5, 0.2, 12.2, 5.3, 7.6);
    gable(-17, -11.6, 1.6, 11.6, 4.5, 6.2);
    gable(11.6, 17, 1.6, 11.6, 4.5, 6.2);
    // dark timber clerestory between the centre roof and the side roofs
    wall(B.thkBay, L(-5, 1.0), L(5, 1.0), 5.6, 6.7, [-W[0], -W[1]], 4, 5, 0);
    // red lanterns along the front eave
    for (const sv of [-6.5, -1.6, 1.6, 6.5]) {
      const [x, z] = L(sv, -0.2);
      const g = new THREE.SphereGeometry(0.28, 8, 6);
      g.scale(1, 0.85, 1);
      g.translate(x, 4.7, z);
      B.thkRed.add(g);
    }
    // stone lions either side of the steps
    for (const sg of [-1, 1]) {
      const [x, z] = L(sg * 4.3, -1.0);
      box(B.granite, 0.9, 0.7, 0.9, x, GROUND + 0.35, z, rotU, 0);
      box(B.granite, 0.7, 0.8, 0.6, x, GROUND + 1.1, z, rotU, 0);
      const hd = new THREE.SphereGeometry(0.42, 10, 8);
      hd.translate(x - W[0] * 0.15, GROUND + 1.8, z - W[1] * 0.15);
      B.granite.add(hd);
      opts.collide([[x - 0.6, z - 0.6], [x + 0.6, z - 0.6], [x + 0.6, z + 0.6], [x - 0.6, z + 0.6]]);
    }
    // main hall behind the courtyard, and the rear hall
    bayWall(-12, 12, 16, 27, 6.0, B.thkBay);
    gable(-12, 12, 16, 27, 6.4, 10.2);
    gable(-6, 6, 16.5, 26.5, 8.8, 11.6);
    bayWall(-14, 14, 30, 39.5, 5.2, B.thkBay);
    gable(-14, 14, 30, 39.5, 5.6, 8.6);
    // courtyard paving
    cap(B.granite, rect(-12, 12, 12, 16), 0.77, true, 2.4);
    // forecourt: granite slabs and a row of bollards along the kerb, green iron railing at the verandah
    cap(B.granite, rect(-20, 20, -FORE, -0.6), GROUND + 0.012, true, 2.4);
    for (let sv = -18; sv <= 18; sv += 2.4) {
      const [x, z] = L(sv, -FORE + 0.6);
      cyl(B.granite, 0.13, 0.15, 0.85, x, GROUND + 0.42, z, 10);
    }
    for (const [a0, a1] of [[-10.5, -7], [-7, -3.5], [3.5, 7], [7, 10.5]] as [number, number][]) {
      const [ax, az] = L(a0 + 0.3, 0.4), [bx, bz] = L(a1 - 0.3, 0.4);
      beam(B.mosqueGreen, ax, az, bx, bz, 0.06, 0.07, 2.05);
      beam(B.mosqueGreen, ax, az, bx, bz, 0.05, 0.05, 0.95);
      for (let t = 0; t <= 1.0001; t += 0.07) {
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        cyl(B.mosqueGreen, 0.022, 0.022, 1.25, x, 1.4, z, 5);
        const sp = new THREE.ConeGeometry(0.045, 0.14, 5);
        sp.translate(x, 2.12, z);
        B.mosqueGreen.add(sp);
      }
      opts.collide([L(a0, 0.25), L(a1, 0.25), L(a1, 0.55), L(a0, 0.55)]);
    }
    // neighbours in the same OSM block
    const plain = (r: Ring, h: number, bucket: Bucket, tv: number) => {
      prismWalls(bucket, r, 0, h, 4, tv);
      prismWalls(B.plaster, offsetRing(r, 0.15), h - 0.5, h, 1, 1);
      cap(B.roof, r, h - 0.05, true, 4);
      opts.collide(r);
    };
    plain(rect(17.5, 28.5, -FORE, 31 - FORE), 11.5, B.chambers, 17); // white three-storey on the north
    plain(rect(-44, -18, -FORE, 22 - FORE), 10.0, B.chambers, 17); // shophouse + clan house frontage on the south
  }

  // Masjid Al-Abrar (Telok Ayer St): cream two-storey facade, arched colonnade, balustraded
  // parapet, two slender white minarets at the front corners, clay hip roof behind
  {
    const r = AL_ABRAR;
    footprints.push(r);
    opts.collide(r);
    prismWalls(B.abrar, r, 0, 8, 3.2, 8);
    hipRoof(B.tiles, offsetRing(r, -0.6), 7.6, 3.0, 1.8);
    for (const p of [r[3], r[0]]) {
      const [cx, cz] = centroid(r);
      const dl = Math.hypot(cx - p[0], cz - p[1]);
      const x = p[0] + ((cx - p[0]) / dl) * 0.7, z = p[1] + ((cz - p[1]) / dl) * 0.7;
      cyl(B.plaster, 0.55, 0.6, 12.5, x, 6.25, z, 8);
      cyl(B.gold, 0.7, 0.7, 0.18, x, 8.2, z, 8);
      cyl(B.plaster, 0.75, 0.75, 0.3, x, 12.6, z, 8);
      const d = new THREE.SphereGeometry(0.55, 10, 8);
      d.scale(1, 1.3, 1);
      d.translate(x, 13.3, z);
      B.plaster.add(d);
      cyl(B.gold, 0.03, 0.04, 0.9, x, 14.4, z, 6);
    }
  }

  // Nagore Dargah (Telok Ayer St): salmon-pink and white Indo-Islamic shrine, pierced parapet,
  // tiered "wedding cake" minarets at the corners and small turrets along the parapet
  {
    const r = NAGORE;
    footprints.push(r);
    opts.collide(r);
    prismWalls(B.nagore, r, 0, 8, 3, 8);
    cap(B.plaster, r, 7.95, true, 2);
    const minaret = (x: number, z: number, big: boolean) => {
      const tiers = big ? 6 : 3;
      let y = 0, rad = big ? 1.1 : 0.55;
      for (let k = 0; k < tiers; k++) {
        const h = k === 0 ? (big ? 7.5 : 8.2) : 1.6;
        const g = new THREE.CylinderGeometry(rad, rad, h, 8);
        g.translate(x, y + h / 2, z);
        B.nagore.add(g);
        y += h;
        cyl(B.plaster, rad + 0.18, rad + 0.18, 0.25, x, y + 0.12, z, 8);
        y += 0.25;
        rad *= 0.88;
      }
      const d = new THREE.ConeGeometry(rad, 1.2, 8);
      d.translate(x, y + 0.6, z);
      B.plaster.add(d);
    };
    minaret(r[0][0], r[0][1], true);
    minaret(r[2][0], r[2][1], true);
    minaret(r[3][0], r[3][1], false);
    minaret(r[4][0], r[4][1], false);
    // small turrets along the street parapet
    for (const [a, c] of [[r[0], r[1]], [r[1], r[2]]] as [[number, number], [number, number]][])
      for (let t = 0.25; t < 1; t += 0.25) cyl(B.plaster, 0.22, 0.25, 1.6, a[0] + (c[0] - a[0]) * t, 8.8, a[1] + (c[1] - a[1]) * t, 8);
  }

  // Far East Square: Cross St frontage of green glass louvres over a colonnade of round columns
  {
    const r = FAR_EAST_SQ;
    footprints.push(r);
    const inner = offsetRing(r, -3.0);
    opts.collide(inner);
    prismWalls(B.glass, inner, 0, 5, 1.5, 5);
    prismWalls(B.fesGlass, r, 5, 18, 3, 3);
    cap(B.soffit, r, 5, false, 2);
    prismWalls(B.white, offsetRing(r, 0.1), 18, 18.6, 1, 1);
    cap(B.roof, r, 18.5, true, 4);
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const Lr = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const n = edgeNormal(r, i);
      const cnt = Math.max(1, Math.round(Lr / 6.5));
      for (let k = 0; k < cnt; k++) {
        const t = (k + 0.5) / cnt;
        const x = a[0] + (c[0] - a[0]) * t - n[0] * 0.6, z = a[1] + (c[1] - a[1]) * t - n[1] * 0.6;
        cyl(B.white, 0.35, 0.35, 5, x, 2.5, z, 12);
        opts.collide([[x - 0.4, z - 0.4], [x + 0.4, z - 0.4], [x + 0.4, z + 0.4], [x - 0.4, z + 0.4]]);
      }
    }
    // street trees along Cross St (edges 7, 8)
    for (const ei of [7, 8]) {
      const a = r[ei], c = r[(ei + 1) % r.length];
      const n = edgeNormal(r, ei);
      const Lr = Math.hypot(c[0] - a[0], c[1] - a[1]);
      for (let d = 4; d < Lr - 3; d += 9) {
        const t = d / Lr;
        tree(a[0] + (c[0] - a[0]) * t + n[0] * 3.4, a[1] + (c[1] - a[1]) * t + n[1] * 3.4, 1.15);
      }
    }
  }

  for (const pk of PARKS) {
    if (pk.grass) lawnSimple(pk.ring);
    for (const [x, z, sc] of pk.trees) tree(x, z, sc);
  }

  // Benches (timber slats on steel legs) along the lawn edges
  const bench = (x: number, z: number, rot: number) => {
    box(B.timber, 1.8, 0.07, 0.45, x, 0.47, z, rot);
    box(B.timber, 1.8, 0.35, 0.06, x - Math.sin(rot) * 0.0, 0.75, z, rot);
    for (const s of [-0.75, 0.75]) box(B.steel, 0.06, 0.45, 0.45, x + Math.cos(rot) * s, 0.36, z - Math.sin(rot) * s, rot);
  };
  const along = (a: [number, number], b: [number, number], out: number, fn: (x: number, z: number, rot: number) => void, step: number, r: Ring, i: number) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = edgeNormal(r, i);
    const rot = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let d = step / 2; d < L; d += step) {
      const t = d / L;
      fn(a[0] + (b[0] - a[0]) * t + n[0] * out, a[1] + (b[1] - a[1]) * t + n[1] * out, rot);
    }
  };
  // lawn edge facing the car park / Exit 2 (edge 5: (-57.2,-36.2)->(-44,-23.4)) and (7: -38.5,-28.1 -> -26.6,-21.0)
  along(LAWN[5], LAWN[6], 1.0, bench, 6, LAWN, 5);
  along(LAWN[7], LAWN[8], 1.0, bench, 7, LAWN, 7);

  // Covered linkway from Exit 2 to the food centre: grey posts, dark green metal roof, gutter
  const linkway = (pts: [number, number][], w = 2.8, h = 3.0) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      const nx = -dz, nz = dx;
      // roof (slight cross-fall) + white edge beam
      beam(B.link, ax, az, bx, bz, w + 0.4, 0.12, h + 0.15);
      beam(B.linkPost, ax + nx * (w / 2), az + nz * (w / 2), bx + nx * (w / 2), bz + nz * (w / 2), 0.12, 0.25, h - 0.05);
      beam(B.linkPost, ax - nx * (w / 2), az - nz * (w / 2), bx - nx * (w / 2), bz - nz * (w / 2), 0.12, 0.25, h - 0.05);
      const nPost = Math.max(1, Math.round(L / 4.5));
      for (let k = 0; k <= nPost; k++) {
        if (k === 0 && i > 0) continue;
        const t = k / nPost;
        const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        for (const s of [-1, 1]) {
          const qx = px + nx * s * (w / 2), qz = pz + nz * s * (w / 2);
          cyl(B.linkPost, 0.07, 0.07, h - GROUND, qx, (h + GROUND) / 2, qz, 8);
        }
      }
    }
  };
  linkway([[-29.0, -21.2], [-26.8, -27.0], [-24.6, -32.6]]);

  // Bicycle racks (galvanised hoops) on Exit 2's north side and by Exit 1
  const rack = (a: [number, number], b: [number, number], r: Ring, i: number, out: number) =>
    along(a, b, out, (x, z, rot) => {
      const g = new THREE.TorusGeometry(0.38, 0.03, 6, 12, Math.PI);
      g.rotateY(rot + Math.PI / 2);
      g.translate(x, GROUND + 0.42, z);
      B.galv.add(g);
      for (const s of [-0.38, 0.38]) cyl(B.galv, 0.03, 0.03, 0.42, x + Math.sin(rot) * s, GROUND + 0.21, z + Math.cos(rot) * s, 6);
    }, 0.9, r, i);
  rack(EXIT2[4], EXIT2[5], EXIT2, 4, 3.4);
  rack(EXIT1[0], EXIT1[1], EXIT1, 0, 3.0);

  // Surface car park behind Exit 2: asphalt with white bays, wheel stops
  {
    const r = CARPARK;
    const g = new THREE.Shape(r.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ShapeGeometry(g);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, GROUND + 0.012, 0);
    // bays aligned with the long edge (-56.4,-5.8)->(-69.7,-17.9)
    const ax = r[1][0] - r[0][0], az = r[1][1] - r[0][1];
    const L = Math.hypot(ax, az), ux = ax / L, uz = az / L;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) - r[0][0], z = pos.getZ(i) - r[0][1];
      uv.setXY(i, (x * ux + z * uz) / 2.5, (x * -uz + z * ux) / 16);
    }
    B.bay.add(geo);
  }

  // ---------------------------------------------------------------------------------------------
  // Sri Mariamman Temple: cream boundary wall with reclining Nandi bulls along its top, the
  // six-storey gopuram over the South Bridge Rd entrance (painted figures in tiered niches,
  // barrel-vaulted crown with gold kalasams), the mandapam hall and vimanam domes behind.
  {
    const r = MARIAMMAN;
    footprints.push(r);
    const WALL = 4.2;
    prismWalls(B.templeWall, r, 0, WALL, 4, WALL);
    prismWalls(B.redCoping, offsetRing(r, 0.18), WALL - 0.45, WALL, 1, 1);
    cap(B.granite, r, GROUND + 0.01, true, 2.4);
    // Nandi bulls every ~3.5 m along the wall top
    {
      let acc = 1.5;
      for (let i = 0; i < r.length; i++) {
        const a = r[i], c = r[(i + 1) % r.length];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
        while (acc < L) {
          const t = acc / L;
          const x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t;
          // reclining white bull with a red saddle cloth
          box(B.plaster, 1.5, 0.62, 0.7, x, WALL + 0.31, z, rot);
          box(B.redCoping, 0.6, 0.64, 0.74, x, WALL + 0.32, z, rot);
          box(B.plaster, 0.42, 0.5, 0.4, x + Math.cos(rot) * 0.85, WALL + 0.85, z - Math.sin(rot) * 0.85, rot);
          box(B.plaster, 0.4, 0.38, 0.42, x - Math.cos(rot) * 0.15, WALL + 0.78, z + Math.sin(rot) * 0.15, rot); // hump
          acc += 5.0;
        }
        acc -= L;
      }
    }
    // Gopuram straddling the east (South Bridge Rd) wall
    const f0: [number, number] = [-95.19, 175.28], f1: [number, number] = [-99.09, 192.64];
    const fl = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]);
    const ux = (f1[0] - f0[0]) / fl, uz = (f1[1] - f0[1]) / fl;
    let nx = uz, nz = -ux; // outward (toward the road, -X)
    if (nx > 0) { nx = -nx; nz = -nz; }
    const gx = (f0[0] + f1[0]) / 2 - nx * 2.0, gz = (f0[1] + f1[1]) / 2 - nz * 2.0;
    const rot = -Math.atan2(uz, ux);
    box(B.gopuramBase, 11, 5.6, 7, gx, 2.8, gz, rot);
    let y = 5.6, w = 11, d = 7;
    for (let k = 0; k < 5; k++) {
      box(B.gold, w + 0.5, 0.25, d + 0.5, gx, y + 0.12, gz, rot); // cornice
      w -= 1.15; d -= 0.55;
      box(B.gopuram, w, 1.75, d, gx, y + 0.25 + 0.875, gz, rot);
      y += 2.0;
    }
    box(B.gold, w + 0.4, 0.25, d + 0.4, gx, y + 0.12, gz, rot);
    // barrel-vault crown (shala) along the frontage, five gold kalasams
    {
      const g = new THREE.CylinderGeometry(1.25, 1.25, w, 12, 1, false, 0, Math.PI);
      g.rotateZ(Math.PI / 2);
      g.rotateY(rot);
      g.translate(gx, y + 0.25, gz);
      B.gopuram.add(g);
      for (let k = -2; k <= 2; k++) {
        const kx = gx + ux * k * (w / 5.5), kz = gz + uz * k * (w / 5.5);
        cyl(B.gold, 0.05, 0.2, 0.9, kx, y + 1.9, kz, 8);
        const s = new THREE.SphereGeometry(0.22, 8, 6);
        s.translate(kx, y + 1.7, kz);
        B.gold.add(s);
      }
    }
    // mandapam hall + vimanam domes over the sanctums (west, behind the gopuram)
    const hx = -73, hz = 188.5;
    box(B.templeWall, 24, 6.5, 13, hx, 3.25, hz, rot + Math.PI / 2, 4);
    box(B.plaster, 24.6, 0.5, 13.6, hx, 6.6, hz, rot + Math.PI / 2);
    const vimanam = (vx: number, vz: number, base: number) => {
      let yy = 6.85, s = base;
      for (let k = 0; k < 3; k++) {
        box(B.gopuram, s, 1.2, s, vx, yy + 0.6, vz, rot);
        box(B.gold, s + 0.3, 0.18, s + 0.3, vx, yy + 1.29, vz, rot);
        yy += 1.38;
        s *= 0.72;
      }
      const dome = new THREE.SphereGeometry(s * 0.75, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.translate(vx, yy, vz);
      B.gold.add(dome);
      cyl(B.gold, 0.04, 0.16, 0.8, vx, yy + s * 0.75 + 0.35, vz, 8);
    };
    vimanam(-66.5, 189.0, 5.2);
    vimanam(-77.5, 194.0, 3.4);
    vimanam(-77.5, 183.0, 3.4);
  }

  // Masjid Jamae (Chulia): mint-green compound. Low boundary wall with round pierced vents,
  // prayer hall under orange clay hipped roofs, and the South Bridge Rd gatehouse: an arched
  // gate between two slender tiered minarets, a miniature palace facade above the arch.
  {
    const r = JAMAE;
    footprints.push(r);
    prismWalls(B.mintWall, r, 0, 3.2, 3, 3);
    prismWalls(B.plaster, offsetRing(r, 0.1), 3.2, 3.45, 1, 1);
    const hall = offsetRing(r, -3.0);
    prismWalls(B.mosqueWall, hall, 0, 6.0, 3, 6.5);
    hipRoof(B.tiles, offsetRing(hall, 0.6), 6.0, 2.6, 2.0);
    // gate on the South Bridge Rd frontage
    const gcx = -133.16, gcz = 235.59;
    const ux = -0.48, uz = 0.877; // along the road
    const nx = -0.877, nz = -0.48; // toward the road
    const rot = -Math.atan2(uz, ux);
    const bx = gcx - nx * 2.6, bz = gcz - nz * 2.6;
    {
      const g = new THREE.BoxGeometry(6, 8, 4.5);
      const mat = [B.mosqueWall, B.mosqueWall, B.plaster, B.plaster, B.mosqueGate, B.mosqueGate];
      for (const grp of g.groups) {
        const sub = new THREE.BufferGeometry();
        const idx = g.index!.array.slice(grp.start, grp.start + grp.count);
        sub.setAttribute('position', g.attributes.position);
        sub.setAttribute('normal', g.attributes.normal);
        sub.setAttribute('uv', g.attributes.uv);
        sub.setIndex(Array.from(idx));
        sub.rotateY(rot);
        sub.translate(bx, 4.0, bz);
        mat[grp.materialIndex ?? 0].add(sub);
      }
    }
    box(B.plaster, 6.4, 0.35, 4.9, bx, 8.15, bz, rot);
    // miniature palace facade over the gate: tiny storey with arched windows, white balustrade
    box(B.mosqueWall, 4.4, 2.2, 1.2, bx - nx * 1.2, 9.4, bz - nz * 1.2, rot, 1.4);
    box(B.plaster, 4.8, 0.25, 1.6, bx - nx * 1.2, 10.6, bz - nz * 1.2, rot);
    for (let k = -4; k <= 4; k++) cyl(B.plaster, 0.05, 0.05, 0.6, bx - nx * 0.6 + ux * k * 0.5, 8.6, bz - nz * 0.6 + uz * k * 0.5, 6);
    // minarets: slender octagonal shafts in stages with white rings, pointed caps
    for (const sd of [-1, 1]) {
      const mx = gcx + ux * sd * 3.7 - nx * 2.4, mz = gcz + uz * sd * 3.7 - nz * 2.4;
      const oct = (rad: number, h: number, y0: number, b: Bucket) => {
        const g = new THREE.CylinderGeometry(rad, rad, h, 8);
        g.translate(mx, y0 + h / 2, mz);
        b.add(g);
      };
      const stages: [number, number][] = [[0.95, 6.0], [0.85, 3.2], [0.75, 3.0], [0.65, 2.8], [0.55, 2.4]];
      let y = 0;
      for (const [rad, h] of stages) {
        oct(rad, h, y, B.mint);
        oct(rad + 0.15, 0.22, y + h, B.plaster);
        y += h + 0.22;
        // arched niches on alternate faces
        for (let k = 0; k < 8; k += 2) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          box(B.mosqueGreen, 0.28, Math.min(1.2, h * 0.45), 0.05, mx + Math.cos(a) * rad * 0.95, y - h * 0.55, mz - Math.sin(a) * rad * 0.95, a + Math.PI / 2);
        }
      }
      const tip = new THREE.ConeGeometry(0.62, 2.0, 8);
      tip.translate(mx, y + 1.0, mz);
      B.mint.add(tip);
      cyl(B.gold, 0.03, 0.04, 0.8, mx, y + 2.4, mz, 6);
      const t = 1.0;
      opts.collide([[mx - t, mz - t], [mx + t, mz - t], [mx + t, mz + t], [mx - t, mz + t]]);
    }
  }

  // Maxwell Chambers: long white neoclassical block along Maxwell Rd
  {
    const r = MAXWELL_CHAMBERS;
    footprints.push(r);
    opts.collide(r);
    const H = 17;
    prismWalls(B.chambers, r, 0, H, 4, H);
    prismWalls(B.plaster, offsetRing(r, 0.25), H - 1.1, H - 0.6, 1, 1); // cornice
    cap(B.plaster, offsetRing(r, 0.25), H - 0.6, true, 1);
    cap(B.roof, offsetRing(r, -0.3), H - 0.05, true, 4);
    prismWalls(B.plaster, offsetRing(r, -0.3), H - 0.6, H, 1, 1);
  }

  // ---- merge per material
  for (const k of Object.keys(B) as (keyof typeof B)[]) {
    const geos = B[k].geos;
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mats[k]);
    mesh.castShadow = k !== 'grass' && k !== 'bay' && k !== 'mouth';
    mesh.receiveShadow = true;
    mesh.name = 'landmark_' + k;
    root.add(mesh);
    for (const g of geos) g.dispose();
  }
  for (const e of extras) root.add(e);
  scene.add(root);
  return footprints;
}
