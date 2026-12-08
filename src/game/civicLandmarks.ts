import * as THREE from 'three';
import { weatherGrass } from './roadSurface';
import { addPalms, buildStreetTree, leafCardMaterial, shrubClump } from './foliage';
import { surveyCovers } from './surveyTrees';
import { mergeGeometries as mergeShrubs } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from './hawkerArt';
import { graniteSlabTexture } from './streetscape';
import { makeRoofTiles } from './shophouses';

/**
 * Civic landmarks rebuilt procedurally from their OSM footprints: Maxwell MRT (TE18) Exits 1-3, the
 * ventilation building, lawns, linkway and car park; Jinrikisha Station; Masjid Jamae, Al-Abrar and
 * Nagore Dargah; Maxwell Chambers; Far East Square; and the public parks.
 */
export type Ring = [number, number][];
// ---- footprints (world XZ, from OSM) ----------------------------------------------------------
export const EXIT2: Ring = [[-32.7, 21.2], [-12.4, -8.8], [-34.9, -23.2], [-49.7, 0.4], [-38.3, 8.0], [-42.4, 14.7]];
export const EXIT1: Ring = [[33.9, 21.1], [51.9, 4.1], [41.6, -7.4], [20.1, 13.3]];
export const EXIT3: Ring = [
  [146.2, -87.9], [151.1, -78.1], [125.5, -65.4], [128.8, -58.9], [149.5, -69.1], [151.0, -66.2],
  [183.2, -82.2], [175.9, -96.9], [167.5, -92.7], [165.2, -97.3],
];
export const EXIT3_CANOPY: Ring = [
  [139.3, -39.5], [147.0, -44.2], [150.8, -50.4], [155.8, -51.1], [160.1, -60.1], [153.3, -61.2],
  [149.3, -58.3], [143.4, -56.7], [137.5, -52.6], [133.4, -43.2],
];
// Jinrikisha Station (1903), 1 Neil Rd: red-brick wedge at the Neil Rd / Tanjong Pagar Rd fork
export const JINRIKISHA: Ring = [[77.4, -104.7], [76.3, -96.3], [88.3, -77.3], [65.1, -63.2], [63.0, -62.5], [61.2, -63.2], [60.1, -65.2], [69.7, -105.7]];
// Sri Mariamman Temple (South Bridge Rd) and Masjid Jamae (Chulia): compound outlines from OSM
const MARIAMMAN: Ring = [[-57.91, 197.35], [-57.91, 198.05], [-58.11, 198.73], [-58.32, 199.1], [-58.58, 199.43], [-59.09, 199.82], [-59.86, 200.11], [-60.65, 200.13], [-61.37, 199.91], [-62.06, 200.11], [-62.23, 201.82], [-76.9, 200.36], [-76.56, 192.09], [-79.53, 191.85], [-82.42, 199.01], [-99.09, 192.64], [-96.87, 186.07], [-99.27, 185.65], [-98.81, 183.46], [-98.55, 181.29], [-98.27, 179.15], [-97.94, 177.92], [-95.41, 178.13], [-95.19, 175.28], [-59.9, 180.48], [-59.55, 180.22], [-59.16, 180.05], [-58.57, 179.91], [-58.27, 179.9], [-58.01, 179.93], [-57.72, 179.98], [-57.04, 180.27], [-56.64, 180.58], [-56.31, 180.95], [-56.08, 181.39], [-55.95, 181.85], [-55.9, 182.47], [-56.04, 183.12], [-56.32, 183.69], [-56.7, 184.12], [-56.4, 184.94], [-55.53, 184.86], [-54.92, 184.8], [-54.31, 184.88], [-53.44, 185.26], [-52.74, 185.91], [-52.31, 186.75], [-52.18, 187.42], [-52.24, 188.11], [-52.45, 188.76], [-52.83, 189.36], [-53.36, 189.84], [-54.1, 190.22], [-54.92, 190.35], [-55.74, 190.25], [-56.74, 191.39], [-56.78, 192.13], [-56.98, 192.79], [-57.42, 193.39], [-58.01, 193.83], [-58.75, 194.08], [-58.63, 195.97], [-58.34, 196.31], [-58.11, 196.7]];
export const JAMAE: Ring = [[-68.83, 238.47], [-74.37, 262.06], [-74.75, 263.71], [-100.3, 257.62], [-94.63, 261.63], [-97.08, 265.99], [-109.33, 259.78], [-108.32, 256.2], [-119.72, 253.78], [-118.07, 245.31], [-125.1, 243.44], [-131.45, 239.91], [-134.61, 238.15], [-133.16, 235.59], [-131.69, 232.97], [-128.53, 234.73], [-116.52, 236.95], [-114.86, 227.72], [-105.48, 229.68], [-94.59, 231.96], [-90.18, 233.21], [-89.8, 231.35], [-94.13, 229.79], [-92.26, 220.54], [-84.95, 221.52], [-82.42, 223.05], [-84.34, 234.77]];
// Maxwell Chambers (28-32 Maxwell Rd, the 1929-32 former Traffic Police and Customs blocks)
export const MAXWELL_CHAMBERS: Ring = [[-157.3, -373.7], [-163.4, -370.4], [-173.7, -362.0], [-174.9, -356.1], [-137.0, -308.4], [-134.3, -310.4], [-128.3, -302.1], [-130.1, -300.4], [-103.2, -264.7], [-77.5, -230.7], [-70.4, -236.0], [-66.8, -255.9], [-67.3, -257.7], [-65.5, -259.4], [-102.5, -303.5], [-99.5, -306.3], [-109.8, -320.1], [-112.3, -317.9]];
// Telok Ayer St: Thian Hock Keng block (temple + neighbours), Al-Abrar Mosque, Nagore Dargah,
// Far East Square (game outlines from chinatown_real.json)
const THK_BLOCK: Ring = [[-336.66, 35.26], [-340.34, 41.95], [-368.71, 26.52], [-354.57, 0.55], [-334.31, -36.64], [-313.73, -26.96], [-322.79, -5.97], [-302.76, 4.88], [-303.69, 7.01], [-305.46, 9.79], [-308.16, 14.67], [-310.24, 18.45], [-312.84, 23.18], [-314.99, 27.06], [-318.05, 32.63], [-321.16, 38.26], [-322.28, 40.29], [-323.46, 42.44]];
export const AL_ABRAR: Ring = [[-312.99, -86.83], [-290.21, -76.03], [-297.07, -61.84], [-319.91, -72.61]];
export const NAGORE: Ring = [[-385.23, 53.06], [-382.18, 47.65], [-379.25, 42.45], [-360.41, 52.92], [-366.38, 63.54]];
export const FAR_EAST_SQ: Ring = [[-368.61, 244.69], [-364.58, 237.8], [-375.25, 230.98], [-386.67, 222.01], [-399.06, 208.6], [-393.83, 199.33], [-403.83, 194.21], [-394.13, 178.2], [-345.77, 204.88], [-330.47, 213.78], [-333.31, 218.53], [-329.73, 220.75], [-345.55, 248.69], [-350.1, 246.1], [-354.21, 253.37]];
// People's Park Complex (1973), Eu Tong Sen St / Park Rd: podium outline from chinatown_real.json; the
// 31-storey slab from its OpenStreetMap building:part (way 326926558, ODbL: height 102 m, levels 4-31;
// podium height 25 m on way 44414589), as in public/data/open/skyline_blocks.json
export const PPC: Ring = [[225.33, 273.95], [248.57, 292.94], [282.1, 320.35], [264.33, 342.72], [281.98, 357.23], [275.86, 364.57], [282.16, 370.1], [282.53, 382.11], [277.76, 388.69], [247.28, 364.24], [204.02, 416.16], [191.69, 406.06], [149.94, 372.44], [147.62, 370.49], [159.4, 355.81], [198.88, 306.63], [207.66, 296.11]];
// Hong Lim Complex (1978-80), Upper Cross St: podium outline from chinatown_real.json. Its towers keep
// their photogrammetry above the 16.6 m procedural podium; the podium gets its white arched skin here.
export const HONG_LIM: Ring = [[-97.93, 465.51], [-107.07, 460.05], [-146.17, 436.77], [-218.0, 393.98], [-180.76, 332.3], [-161.85, 343.56], [-152.46, 328.02], [-121.26, 346.61], [-132.54, 365.28], [-119.09, 373.3], [-117.78, 371.11], [-94.95, 384.71], [-84.5, 367.39], [-42.32, 392.53], [-54.58, 412.83], [-80.95, 456.5], [-89.43, 451.45], [-96.46, 463.07]];
// Tung On Wui Kun (東安會館, 1966), New Bridge Rd: the shophouse plot it stands on (chinatown_real.json)
export const TUNG_ON: Ring = [[249.21, 118.39], [253.33, 112.16], [280.17, 135.33], [276.19, 140.14]];
// Chinese Weekly Entertainment Club, 76 Club St (OSM footprint); edge 0 is the Club St frontage
export const CLUB76: Ring = [[-191.67, 151.14], [-209.06, 158.71], [-212.84, 150.14], [-208.92, 148.43], [-210.44, 144.97], [-200.04, 140.45], [-198.39, 144.19], [-195.33, 142.86]];
// Tokio Marine Centre, Cecil St / McCallum St (chinatown_real.json): tower tiles kept above 8 m
export const TOKIO_MARINE: Ring = [[-408.34, -146.37], [-393.28, -173.32], [-385.15, -175.61], [-357.41, -159.19], [-355.88, -146.9], [-369.02, -123.32]];
export const VENT: Ring = [[-67.4, -22.0], [-75.3, -29.1], [-70.1, -34.8], [-62.2, -27.6]];
export const LAWN: Ring = [
  [-66.3, -58.2], [-59.1, -50.7], [-72.1, -39.1], [-63.4, -30.5], [-57.2, -36.2], [-44.0, -23.4],
  [-38.5, -28.1], [-26.6, -21.0], [-20.9, -30.4], [-53.9, -69.6],
];
export const KADA_LAWN: Ring = [[-92.8, -61.5], [-90.6, -66.7], [-86.3, -70.5], [-81.5, -71.1], [-81.6, -76.0], [-77.1, -77.8], [-79.7, -82.5], [-95.9, -74.9]];
export const CARPARK: Ring = [[-56.4, -5.8], [-69.7, -17.9], [-55.8, -33.0], [-42.5, -20.9]];

// Public parks in the play area (OSM leisure=park): lawn where it is clear of carriageways, and
// trees placed clear of roads, buildings and the park edge.
export const PARKS: { ring: Ring; grass: boolean; trees: [number, number, number][] }[] = [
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
  { ring: [[-368.7, 26.5], [-379.3, 42.4], [-360.4, 52.9], [-366.4, 63.5], [-359.4, 68.8], [-337.8, 83.9], [-321.9, 55.4], [-316.6, 46.0], [-323.5, 42.4], [-336.7, 35.3], [-340.3, 42.0]], grass: true, trees: [[-374.5, 40.6, 0.87], [-367.2, 40.6, 1.01], [-358.6, 40.9, 1.05], [-357.7, 48.9, 0.91], [-357.0, 58.3, 1.22], [-346.8, 41.1, 1.24], [-345.5, 47.1, 1.21], [-347.6, 58.5, 0.86], [-350.0, 68.5, 1.0], [-337.2, 42.4, 0.98], [-339.2, 48.5, 0.88], [-340.5, 56.4, 1.15], [-340.4, 67.5, 1.24], [-330.3, 41.4, 1.11], [-331.2, 46.8, 0.88], [-330.6, 58.2, 0.85]] },
];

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
    c.fillStyle = '#9d5b25';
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
    c.fillStyle = '#9d5b25';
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
    c.fillStyle = '#9d5b25';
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

// ---- PBR materials ------------------------------------------------------------------------------
// CC0 ambientCG sets in /textures/pbr/civ_* (see CREDITS.md). UVs from the helpers above are in
// metres divided by the tile size, so each texture lands at its real-world scale.
const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
function pbrTex(file: string, srgb: boolean) {
  let t = texCache.get(file);
  if (!t) {
    t = texLoader.load('/textures/pbr/' + file);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(file, t);
  }
  return t;
}
interface PbrOpts {
  color?: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  normal?: number;
  side?: THREE.Side;
  /** world-space grime: darker splash-back at the base, rain streaks, blotches */
  grime?: number;
}
function pbr(set: 'brick' | 'render' | 'concrete' | 'metal' | 'grass' | 'terrazzo', o: PbrOpts = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: pbrTex(`civ_${set}_diff.jpg`, true),
    normalMap: pbrTex(`civ_${set}_nor.jpg`, false),
    roughnessMap: pbrTex(`civ_${set}_rough.jpg`, false),
    color: o.color ?? '#ffffff',
    roughness: o.roughness ?? 1,
    metalness: o.metalness ?? 0,
    side: o.side ?? THREE.FrontSide,
  });
  m.normalScale.setScalar(o.normal ?? 1);
  if (o.grime) weather(m, o.grime);
  return m;
}
/**
 * Tropical weathering in the shader, from world position: a darker damp band along the base
 * (splash-back and algae), vertical rain streaks fading down from every 3.5 m, low-frequency
 * blotchy discolouration. `k` scales the whole effect.
 */
function weather(m: THREE.MeshStandardMaterial, k = 1) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrime = { value: k };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGW;
uniform float uGrime;
float gH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(gH(i), gH(i+vec2(1,0)), f.x), mix(gH(i+vec2(0,1)), gH(i+vec2(1,1)), f.x), f.y); }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  float y = vGW.y;
  float u = vGW.x * 0.83 + vGW.z * 1.27;
  float base = 1.0 - 0.30 * (1.0 - smoothstep(0.05, 1.3, y)) * (0.75 + 0.5 * gN(vec2(u * 0.7, 3.1)));
  float band = fract(y / 3.5);
  float st = smoothstep(0.55, 0.92, gN(vec2(u * 3.3, floor(y / 3.5) * 7.0))) * (1.0 - band) * 0.22;
  float blot = (gN(vGW.xz * 0.11 + y * 0.07) - 0.5) * 0.16 + (gN(vec2(u * 1.7, y * 1.3)) - 0.5) * 0.06;
  float g = clamp(base * (1.0 - st) * (1.0 + blot), 0.0, 1.2);
  diffuseColor.rgb *= mix(1.0, g, uGrime);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.96, 0.86), uGrime * (1.0 - smoothstep(0.0, 0.9, y)) * 0.6);
}`
      );
  };
  m.customProgramCacheKey = () => 'civicGrime' + k;
}

// ---- facades with real openings -----------------------------------------------------------------
/** an opening in a wall: u along the wall (m from its start), v height (m); arch = round head */
interface Hole {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  shape?: 'rect' | 'arch' | 'round';
}
function holePath(h: Hole): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  if (h.shape === 'round') {
    const cx = (h.u0 + h.u1) / 2, cy = (h.v0 + h.v1) / 2, r = (h.u1 - h.u0) / 2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    return pts;
  }
  pts.push(new THREE.Vector2(h.u0, h.v0), new THREE.Vector2(h.u1, h.v0));
  if (h.shape === 'arch') {
    const r = (h.u1 - h.u0) / 2, cx = h.u0 + r, cy = h.v1 - r;
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
  } else pts.push(new THREE.Vector2(h.u1, h.v1), new THREE.Vector2(h.u0, h.v1));
  return pts;
}
/** frame of a wall: start point, unit direction along it, outward normal, mapping local (u,v,w) */
interface WallFrame {
  o: [number, number];
  d: [number, number];
  n: [number, number];
  L: number;
}
function wallFrame(a: [number, number], c: [number, number], n: [number, number]): WallFrame {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
  return { o: a, d: [(c[0] - a[0]) / L, (c[1] - a[1]) / L], n, L };
}
const wp = (f: WallFrame, u: number, v: number, w: number) =>
  new THREE.Vector3(f.o[0] + f.d[0] * u + f.n[0] * w, v, f.o[1] + f.d[1] * u + f.n[1] * w);
/** flat polygon (with holes) in the wall plane at offset w, facing out; uv = metres / tm (or 0..1 over the bounds) */
function wallShape(b: Bucket, f: WallFrame, outer: THREE.Vector2[], holes: THREE.Vector2[][], w: number, tm: number, fit = false) {
  const s = new THREE.Shape(outer);
  for (const h of holes) s.holes.push(new THREE.Path(h));
  const g = new THREE.ShapeGeometry(s, 4);
  const pos = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const p of outer) { minU = Math.min(minU, p.x); maxU = Math.max(maxU, p.x); minV = Math.min(minV, p.y); maxV = Math.max(maxV, p.y); }
  const out = new Float32Array(pos.count * 3), nor = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = pos.getY(i);
    const P = wp(f, u, v, w);
    out.set([P.x, P.y, P.z], i * 3);
    nor.set([f.n[0], 0, f.n[1]], i * 3);
    if (fit) uv.setXY(i, (u - minU) / (maxU - minU || 1), (v - minV) / (maxV - minV || 1));
    else uv.setXY(i, u / tm, v / tm);
  }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  // ShapeGeometry is wound for +Z; (d, up, n) is left-handed when d x up != n, so flip the winding
  const cross = -f.d[1] * f.n[0] + f.d[0] * f.n[1];
  if (cross < 0 && g.index) {
    const idx = g.index.array as Uint16Array | Uint32Array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  b.add(g);
}
/** side quads of an outline extruded from w0 to w1 (normals pointing toward `inward` centre if inward) */
function extrudeSides(b: Bucket, f: WallFrame, path: THREE.Vector2[], w0: number, w1: number, inward: boolean, tm: number) {
  let cx = 0, cy = 0;
  for (const p of path) { cx += p.x; cy += p.y; }
  cx /= path.length; cy /= path.length;
  let acc = 0;
  for (let i = 0; i < path.length; i++) {
    const p = path[i], q = path[(i + 1) % path.length];
    const sx = q.x - p.x, sy = q.y - p.y, sl = Math.hypot(sx, sy);
    if (sl < 1e-4) continue;
    let nx = -sy / sl, ny = sx / sl;
    const mx = (p.x + q.x) / 2 - cx, my = (p.y + q.y) / 2 - cy;
    if ((nx * mx + ny * my > 0) === inward) { nx = -nx; ny = -ny; }
    const N = new THREE.Vector3(f.d[0] * nx, ny, f.d[1] * nx);
    quad(b, [wp(f, p.x, p.y, w0), wp(f, q.x, q.y, w0), wp(f, q.x, q.y, w1), wp(f, p.x, p.y, w1)],
      [[acc / tm, w0 / tm], [(acc + sl) / tm, w0 / tm], [(acc + sl) / tm, w1 / tm], [acc / tm, w1 / tm]], N);
    acc += sl;
  }
}
interface FacadeOpts {
  wall: Bucket;
  tm: number;
  /** reveals (recess sides): a darker clone of the wall material reads as ambient occlusion */
  reveal?: Bucket;
  depth?: number;
  pane?: Bucket;
  /** projecting surround (architrave / voussoir band) */
  frame?: Bucket;
  frameW?: number;
  frameOut?: number;
  sill?: Bucket;
  keystone?: boolean;
}
/** a wall from a to c (outward n) between y0 and y1 with real recessed openings */
function facade(a: [number, number], c: [number, number], n: [number, number], y0: number, y1: number, holes: Hole[], o: FacadeOpts) {
  const f = wallFrame(a, c, n);
  const outer = [new THREE.Vector2(0, y0), new THREE.Vector2(f.L, y0), new THREE.Vector2(f.L, y1), new THREE.Vector2(0, y1)];
  const paths = holes.filter((h) => h.u0 > 0.05 && h.u1 < f.L - 0.05).map((h) => ({ h, p: holePath(h) }));
  wallShape(o.wall, f, outer, paths.map((x) => x.p), 0, o.tm);
  const D = o.depth ?? 0.3;
  for (const { h, p } of paths) {
    extrudeSides(o.reveal ?? o.wall, f, p, 0, -D, true, o.tm);
    if (o.pane) wallShape(o.pane, f, p, [], -D, 1, true);
    if (o.frame) {
      const fw = o.frameW ?? 0.18, fo = o.frameOut ?? 0.06;
      const big: Hole = { ...h, u0: h.u0 - fw, u1: h.u1 + fw, v0: h.shape === 'round' ? h.v0 - fw : h.v0, v1: h.v1 + fw };
      const bp = holePath(big);
      if (h.shape === 'round') {
        wallShape(o.frame, f, bp, [p], fo, o.tm);
        extrudeSides(o.frame, f, bp, 0, fo, false, o.tm);
      } else {
        // open at the bottom: surround drops to the sill line
        wallShape(o.frame, f, bp, [p], fo, o.tm);
        extrudeSides(o.frame, f, bp, 0, fo, false, o.tm);
      }
      if (o.keystone && h.shape === 'arch') {
        const kc = (h.u0 + h.u1) / 2;
        const P = wp(f, kc, h.v1 + fw * 0.3, fo + 0.05);
        box(o.frame, 0.32, fw * 2.2, 0.16, P.x, P.y, P.z, -Math.atan2(f.d[1], f.d[0]));
      }
    }
    if (o.sill && h.shape !== 'round') {
      const P = wp(f, (h.u0 + h.u1) / 2, h.v0 - 0.06, 0.08);
      box(o.sill, h.u1 - h.u0 + 0.3, 0.12, 0.22, P.x, P.y, P.z, -Math.atan2(f.d[1], f.d[0]));
    }
  }
}
/** a projecting horizontal band (string course / cornice) along a ring */
function band(b: Bucket, r: Ring, y: number, h: number, out: number, tm = 1) {
  const o = offsetRing(r, out);
  prismWalls(b, o, y, y + h, tm, tm);
  // top and underside so it reads as solid from above and below
  const top: Ring = o, inner = r;
  for (let i = 0; i < r.length; i++) {
    const j = (i + 1) % r.length;
    for (const [yy, up] of [[y + h, true], [y, false]] as [number, boolean][])
      quad(b, [new THREE.Vector3(inner[i][0], yy, inner[i][1]), new THREE.Vector3(inner[j][0], yy, inner[j][1]), new THREE.Vector3(top[j][0], yy, top[j][1]), new THREE.Vector3(top[i][0], yy, top[i][1])],
        [[0, 0], [1, 0], [1, out], [0, out]], new THREE.Vector3(0, up ? 1 : -1, 0));
  }
}
/** evenly spaced openings along a wall of length L: n bays, each `w` wide, centred in its bay */
function bays(L: number, bayW: number, w: number, v0: number, v1: number, shape: Hole['shape'] = 'rect', margin = 0.6): Hole[] {
  const n = Math.max(1, Math.floor((L - margin * 2) / bayW));
  const pitch = (L - margin * 2) / n;
  const out: Hole[] = [];
  for (let k = 0; k < n; k++) {
    const cu = margin + pitch * (k + 0.5);
    out.push({ u0: cu - w / 2, u1: cu + w / 2, v0, v1, shape });
  }
  return out;
}

// ---- window / glazing textures ----------------------------------------------------------------
/** timber casement: white frame, glazing bars, dark reflective glass (fit to the opening) */
const sashTex = (cols: number, rows: number, frame = '#f1eee6', glassTop = '#3e4c55', glassBot = '#1b2328') =>
  canvasTex(128, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, glassTop);
    g.addColorStop(1, glassBot);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 256);
    // faint sky reflection streak
    c.fillStyle = 'rgba(200,215,225,0.10)';
    c.beginPath(); c.moveTo(20, 0); c.lineTo(70, 0); c.lineTo(10, 256); c.lineTo(-40, 256); c.fill();
    c.strokeStyle = frame;
    c.lineWidth = 9;
    c.strokeRect(4, 4, 120, 248);
    c.lineWidth = 4;
    for (let i = 1; i < cols; i++) { c.beginPath(); c.moveTo((128 * i) / cols, 0); c.lineTo((128 * i) / cols, 256); c.stroke(); }
    for (let i = 1; i < rows; i++) { c.beginPath(); c.moveTo(0, (256 * i) / rows); c.lineTo(128, (256 * i) / rows); c.stroke(); }
    c.lineWidth = 7;
    c.beginPath(); c.moveTo(64, 0); c.lineTo(64, 256); c.stroke();
  });
/** green timber louvred shutters, slightly weathered */
const shutterTex = (col = '#2f5a45') =>
  canvasTex(128, 256, (c) => {
    c.fillStyle = col;
    c.fillRect(0, 0, 128, 256);
    for (let y = 8; y < 248; y += 7) {
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(8, y, 112, 2);
      c.fillStyle = 'rgba(255,255,255,0.10)';
      c.fillRect(8, y + 2, 112, 2);
    }
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.fillRect(62, 0, 4, 256);
    c.strokeStyle = 'rgba(0,0,0,0.4)';
    c.lineWidth = 6;
    c.strokeRect(3, 3, 122, 250);
  });
/** deep shaded interior seen through an arcade (dark at the top, a little floor light) */
const voidTex = () =>
  canvasTex(64, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#120f0c');
    g.addColorStop(0.7, '#2a2520');
    g.addColorStop(1, '#4a4239');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 128);
  });
/** pierced balustrade panel (white render with a row of turned-baluster openings) */
const balustradeTex = (bg = '#f3efe4') =>
  canvasTex(256, 64, (c) => {
    c.clearRect(0, 0, 256, 64);
    c.fillStyle = bg;
    c.fillRect(0, 0, 256, 10);
    c.fillRect(0, 54, 256, 10);
    for (let x = 0; x < 256; x += 16) {
      c.beginPath();
      c.ellipse(x + 8, 32, 5, 14, 0, 0, Math.PI * 2);
      c.fill();
      c.fillRect(x + 5, 10, 6, 44);
    }
  });

/** clipped flowering shrubs (ixora / bougainvillea): dense leaf mottling with pink flower heads */
const shrubTex = () =>
  canvasTex(256, 256, (c) => {
    c.fillStyle = '#2f5a24';
    c.fillRect(0, 0, 256, 256);
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const v = r();
      c.fillStyle = v < 0.3 ? '#1d3d17' : v < 0.7 ? '#3f7030' : '#5c8c3c';
      c.beginPath(); c.ellipse(r() * 256, r() * 256, 2 + r() * 3, 1 + r() * 2, r() * 3, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 160; i++) {
      const x = r() * 256, y = r() * 256;
      for (let k = 0; k < 6; k++) {
        c.fillStyle = r() < 0.5 ? '#e0508a' : '#f07aa8';
        c.beginPath(); c.arc(x + (r() - 0.5) * 7, y + (r() - 0.5) * 7, 1.6, 0, Math.PI * 2); c.fill();
      }
    }
  });
/** MRT concourse seen through the glass (one repeat = 6 m x 5 m): pale panelled walls, TE-brown
 * band with wayfinding, back-lit ad panels, LED ceiling strips, faregate silhouettes */
const stationInteriorTex = () =>
  canvasTex(256, 214, (c) => {
    c.fillStyle = '#dcdad3';
    c.fillRect(0, 0, 256, 214);
    c.fillStyle = '#f4f2ec';
    c.fillRect(0, 0, 256, 26);
    for (let x = 10; x < 256; x += 60) { c.fillStyle = '#fffbe8'; c.fillRect(x, 8, 40, 5); }
    c.strokeStyle = 'rgba(0,0,0,0.12)';
    for (let x = 0; x < 256; x += 32) { c.beginPath(); c.moveTo(x, 26); c.lineTo(x, 214); c.stroke(); }
    c.fillStyle = '#9d5b25';
    c.fillRect(0, 52, 256, 16);
    c.fillStyle = '#ffffff';
    c.font = 'bold 11px Arial';
    c.fillText('TE18  Maxwell  麦士威  ← Exit', 8, 64);
    c.fillStyle = '#f7f3e4';
    c.fillRect(150, 82, 70, 58);
    c.fillStyle = '#c33b2e';
    c.fillRect(156, 88, 58, 24);
    c.fillStyle = '#4a4f55';
    for (let x = 18; x < 130; x += 26) c.fillRect(x, 150, 14, 64);
    c.fillStyle = '#8f9499';
    c.fillRect(0, 196, 256, 18);
  });
/** back wall of the Jinrikisha arcade seen through an arch (fit to the opening): shaded white
 * plaster, a varnished timber door with a glazed fanlight, terracotta floor line */
const arcadeBackTex = () =>
  canvasTex(128, 192, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 192);
    g.addColorStop(0, '#8d8a84');
    g.addColorStop(1, '#c9c4ba');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 192);
    c.fillStyle = '#5a3a22';
    c.fillRect(38, 70, 52, 112);
    c.fillStyle = '#3e2716';
    c.fillRect(62, 70, 4, 112);
    c.fillStyle = '#2a3a42';
    c.beginPath(); c.arc(64, 70, 26, Math.PI, 0); c.fill();
    c.strokeStyle = '#efe9dc'; c.lineWidth = 3;
    c.beginPath(); c.arc(64, 70, 26, Math.PI, 0); c.stroke();
    c.fillStyle = '#9a4d33';
    c.fillRect(0, 182, 128, 10);
  });
/** Tung On Wui Kun parapet: 東安會館 in raised dark characters over the date 1966, on grey render */
// green-glazed barrel tiles (one repeat = 8 rows across x 8 courses up the slope, 1.6 m)
const barrelTileTex = () =>
  canvasTex(256, 256, (c) => {
    c.fillStyle = '#10261b';
    c.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      const g = c.createLinearGradient(x, 0, x + 32, 0);
      g.addColorStop(0, '#163626');
      g.addColorStop(0.3, '#3f7a57');
      g.addColorStop(0.5, '#7fb894');
      g.addColorStop(0.7, '#3a7252');
      g.addColorStop(1, '#122c1f');
      c.fillStyle = g;
      c.fillRect(x + 3, 0, 26, 256);
    }
    // course joints: each tile laps the one below, with a dark shadow line and a lit lip
    for (let y = 0; y < 256; y += 32) {
      c.fillStyle = 'rgba(5,15,10,0.6)';
      c.fillRect(0, y, 256, 4);
      c.fillStyle = 'rgba(190,230,200,0.22)';
      c.fillRect(0, y + 4, 256, 3);
    }
    let sd = 7;
    const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = `rgba(${rr() < 0.5 ? '20,30,20' : '200,220,190'},${0.05 + rr() * 0.12})`;
      c.fillRect(rr() * 256, rr() * 256, 1 + rr() * 3, 1 + rr() * 3);
    }
  });
const barrelTileNor = () =>
  canvasTex(256, 256, (c) => {
    const img = c.createImageData(256, 256);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const t = (x % 32) / 32;
        const ty = (y % 32) / 32;
        let nx = -Math.cos(Math.PI * t) * 0.85; // rounded barrel across the slope
        let ny = ty < 0.14 ? 0.6 : 0; // step at each course lap
        const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
        const k = (y * 256 + x) * 4;
        img.data[k] = 128 + nx * 127;
        img.data[k + 1] = 128 + ny * 127;
        img.data[k + 2] = 128 + nz * 127;
        img.data[k + 3] = 255;
      }
    c.putImageData(img, 0, 0);
  }, false);
// pebble-dash render: stippled grit over beige (one repeat = 2 m)
const pebbleTex = () =>
  canvasTex(512, 512, (c) => {
    c.fillStyle = '#c2b38e';
    c.fillRect(0, 0, 512, 512);
    let sd = 11;
    const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26000; i++) {
      const v = rr();
      c.fillStyle = v < 0.45 ? `rgba(92,80,58,${0.25 + rr() * 0.35})` : v < 0.8 ? `rgba(236,226,200,${0.3 + rr() * 0.4})` : `rgba(150,136,106,0.5)`;
      const s = 1 + rr() * 2.2;
      c.fillRect(rr() * 512, rr() * 512, s, s);
    }
    // weathering streaks
    for (let i = 0; i < 40; i++) {
      const x = rr() * 512;
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, 'rgba(60,55,40,0.08)');
      g.addColorStop(1, 'rgba(60,55,40,0)');
      c.fillStyle = g;
      c.fillRect(x, 0, 2 + rr() * 8, 512);
    }
  });
// Chinese geometric window fretwork (white timber lattice, alpha-cut)
const fretTex = () =>
  canvasTex(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.strokeStyle = '#f2efe6';
    c.lineWidth = 10;
    c.strokeRect(5, 5, 118, 118);
    c.lineWidth = 8;
    c.strokeRect(30, 30, 68, 68);
    for (const [x0, y0, x1, y1] of [[64, 3, 64, 30], [64, 98, 64, 125], [3, 64, 30, 64], [98, 64, 125, 64], [30, 47, 98, 47], [30, 81, 98, 81], [47, 30, 47, 98], [81, 30, 81, 98], [14, 3, 14, 30], [114, 98, 114, 125], [3, 114, 30, 114], [98, 14, 125, 14]]) {
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.stroke();
    }
  });
// bamboo foliage card: slender drooping leaves on fine stems (alpha-cut), 1 x 2 m
const bambooLeafTex = () =>
  canvasTex(128, 256, (c) => {
    c.clearRect(0, 0, 128, 256);
    let sd = 5;
    const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 7; k++) {
      const sx = 30 + rr() * 68;
      c.strokeStyle = '#7d8a3c';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(sx, 256);
      c.quadraticCurveTo(sx + (rr() - 0.5) * 30, 120, sx + (rr() - 0.5) * 50, 10 + rr() * 30);
      c.stroke();
    }
    for (let i = 0; i < 170; i++) {
      const y = 8 + Math.pow(rr(), 0.8) * 200;
      const spread = 20 + (y / 256) * 40;
      const x = 64 + (rr() - 0.5) * 2 * spread;
      const a = (rr() - 0.5) * 1.6 + Math.PI / 2 + (x < 64 ? 0.5 : -0.5);
      const g = 70 + rr() * 70;
      c.fillStyle = `rgb(${Math.round(g * 0.55)},${Math.round(g + 20)},${Math.round(g * 0.35)})`;
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.beginPath();
      c.ellipse(9, 0, 10, 2.2, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  });
const clubSignTex = (txt = 'NO ENTRY') =>
  canvasTex(512, 64, (c) => {
    c.fillStyle = '#1d4636';
    c.fillRect(0, 0, 512, 64);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(0, 58, 512, 6);
    c.fillStyle = '#f1ede2';
    c.font = 'italic bold 30px Georgia, "Times New Roman", serif';
    c.textBaseline = 'middle';
    c.fillText(txt, 26, 32);
  });
const tungNameTex = () =>
  canvasTex(512, 160, (c) => {
    c.fillStyle = '#a9aeac';
    c.fillRect(0, 0, 512, 160);
    c.fillStyle = '#2a2c2c';
    c.font = 'bold 84px "Noto Serif SC","Songti SC","STSong",serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    ['館', '會', '安', '東'].forEach((ch, i) => c.fillText(ch, 80 + i * 118, 62)); // read right to left, as on the building
    c.font = 'bold 34px "Helvetica Neue",Arial,sans-serif';
    c.fillText('1 9 6 6', 256, 132);
  });
/** Hong Lim Complex arcade arch seen through (fit to the hole): shopfronts at the back of the arcade,
 * the white mezzanine slab edge and balcony railing across the arch, dark recess above */
const hlArchTex = () =>
  canvasTex(256, 320, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 170);
    g.addColorStop(0, '#2a2b2b');
    g.addColorStop(1, '#4b4c4a');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 170);
    c.fillStyle = '#e6e3db';
    c.fillRect(0, 168, 256, 16); // mezzanine slab edge
    c.fillStyle = '#b9b9b4';
    c.fillRect(0, 132, 256, 4);
    for (let x = 4; x < 256; x += 9) c.fillRect(x, 134, 2, 34); // balcony railing
    c.fillStyle = '#3a3e40';
    c.fillRect(0, 184, 256, 136); // shop level
    const cols = ['#c8302b', '#2d7d4f', '#e8c840', '#f1efe8', '#2f5f9e'];
    for (let k = 0; k < 3; k++) {
      const x = 6 + k * 84;
      c.fillStyle = cols[(k * 3 + 1) % cols.length];
      c.fillRect(x, 192, 76, 18);
      c.fillStyle = 'rgba(205,200,185,0.45)';
      c.fillRect(x + 4, 216, 32, 96); c.fillRect(x + 40, 224, 32, 88);
    }
    c.fillStyle = '#d9d6ce';
    c.fillRect(120, 184, 16, 136); // column inside the arcade
  });
/** Chinatown MRT Exit A escalator well seen from above: two escalators and a stair descending into
 * the dark (u across the well, v from the top landing (1) down to the bottom (0)) */
const wellTex = () =>
  canvasTex(128, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0b0c0d');
    g.addColorStop(0.55, '#26292b');
    g.addColorStop(1, '#5a5e60');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 512);
    for (const [x0, x1] of [[6, 40], [46, 80], [88, 122]]) {
      for (let y = 0; y < 512; y += 9) {
        const k = y / 512;
        c.fillStyle = `rgba(${150 + 60 * k},${152 + 60 * k},${150 + 60 * k},${0.1 + 0.45 * k})`;
        c.fillRect(x0, y, x1 - x0, 2);
      }
      c.fillStyle = 'rgba(15,15,15,0.9)';
      c.fillRect(x0 - 4, 0, 4, 512); c.fillRect(x1, 0, 4, 512);
    }
  }, true);
/** People's Park Complex slab: 4 bays x 4 storeys (14.4 m x 11.6 m) of beige frames round dark
 * balcony recesses, pale balustrades, the odd lit window, laundry poles and air-con units */
const ppcSlabTex = () =>
  canvasTex(512, 412, (c) => {
    c.fillStyle = '#c4ad82';
    c.fillRect(0, 0, 512, 412);
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let fy = 0; fy < 4; fy++)
      for (let bx = 0; bx < 4; bx++) {
        const x = bx * 128, y = fy * 103;
        c.fillStyle = '#b39b70';
        c.fillRect(x, y + 96, 128, 7); // floor slab edge
        const dark = ['#2c2f31', '#34373a', '#3b3c3a', '#4a4a46'][Math.floor(r() * 4)];
        c.fillStyle = dark;
        c.fillRect(x + 10, y + 12, 108, 70);
        if (r() < 0.25) { c.fillStyle = '#8d8a7c'; c.fillRect(x + 14 + r() * 50, y + 18, 34, 40); }
        c.fillStyle = '#d3c19a';
        c.fillRect(x + 8, y + 62, 112, 26); // balustrade
        c.fillStyle = 'rgba(0,0,0,0.18)';
        for (let k = 0; k < 9; k++) c.fillRect(x + 12 + k * 12, y + 64, 2, 22);
        if (r() < 0.45) { c.fillStyle = '#9a9a92'; c.fillRect(x + 6, y + 30, 116, 3); for (let k = 0; k < 4; k++) { c.fillStyle = ['#b04a3a', '#3f6aa8', '#e8e3d6', '#c9a640'][Math.floor(r() * 4)]; c.fillRect(x + 14 + r() * 90, y + 33, 10, 22); } }
        if (r() < 0.35) { c.fillStyle = '#cfcfc9'; c.fillRect(x + 92, y + 66, 22, 16); }
        c.fillStyle = 'rgba(90,70,40,0.12)';
        c.fillRect(x, y + 88, 128, 10);
      }
  });
/** People's Park Complex podium: pea-green mosaic tile with a dark ribbon window per storey (6 m x 4.5 m) */
const ppcPodiumTex = () =>
  canvasTex(256, 192, (c) => {
    c.fillStyle = '#9fc79a';
    c.fillRect(0, 0, 256, 192);
    c.fillStyle = 'rgba(40,70,40,0.12)';
    for (let x = 0; x < 256; x += 6) c.fillRect(x, 0, 1, 192);
    for (let y = 0; y < 192; y += 6) c.fillRect(0, y, 256, 1);
    c.fillStyle = '#3d4a4a';
    c.fillRect(0, 70, 256, 52);
    c.fillStyle = 'rgba(200,220,225,0.25)';
    for (let x = 0; x < 256; x += 42) c.fillRect(x + 4, 74, 34, 44);
    c.fillStyle = '#8fb98b';
    c.fillRect(0, 122, 256, 10);
  });
/** People's Park Complex shopfronts: glazed bays under coloured signboards (8 m x 4.6 m) */
const ppcShopTex = () =>
  canvasTex(256, 148, (c) => {
    c.fillStyle = '#5c5f5e';
    c.fillRect(0, 0, 256, 148);
    const cols = ['#c8302b', '#e8c840', '#2f5f9e', '#f1efe8', '#2d7d4f', '#d96b2b'];
    for (let k = 0; k < 4; k++) {
      const x = k * 64;
      c.fillStyle = cols[(k * 7 + 3) % cols.length];
      c.fillRect(x + 2, 6, 60, 26);
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.fillRect(x + 10, 15, 44, 3); c.fillRect(x + 14, 22, 36, 3);
      c.fillStyle = '#2b3236';
      c.fillRect(x + 4, 40, 56, 108);
      c.fillStyle = 'rgba(210,200,170,0.35)';
      c.fillRect(x + 8, 48, 22, 70); c.fillRect(x + 34, 56, 22, 62);
      c.fillStyle = '#9a9c98';
      c.fillRect(x, 34, 4, 114);
    }
  });
/** People's Park Complex south-west end wall: beige, with 珍珠坊 in tall red characters */
const ppcEndTex = () =>
  canvasTex(256, 1024, (c) => {
    c.fillStyle = '#cdb98e';
    c.fillRect(0, 0, 256, 1024);
    c.fillStyle = 'rgba(80,60,30,0.08)';
    for (let y = 0; y < 1024; y += 41) c.fillRect(0, y, 256, 3);
    c.fillStyle = '#c8452c';
    c.font = 'bold 150px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    ['珍', '珠', '坊'].forEach((ch, i) => c.fillText(ch, 128, 140 + i * 175));
  });
/** Nagore arcade bay (fit to the arch): brown panelled timber double doors, semicircular fanlight
 * with radiating glazing bars in the arch head */
const nagDoorTex = () =>
  canvasTex(128, 256, (c) => {
    c.fillStyle = '#7a6a5c';
    c.fillRect(0, 0, 128, 256);
    c.fillStyle = '#3a4448';
    c.fillRect(0, 0, 128, 70);
    c.strokeStyle = '#efe7da'; c.lineWidth = 4;
    for (let k = 0; k <= 6; k++) { const a = Math.PI + (k / 6) * Math.PI; c.beginPath(); c.moveTo(64, 70); c.lineTo(64 + Math.cos(a) * 70, 70 + Math.sin(a) * 70); c.stroke(); }
    c.fillStyle = '#efe7da'; c.fillRect(0, 68, 128, 6);
    c.fillStyle = '#6b5a4c';
    c.fillRect(8, 82, 54, 170); c.fillRect(66, 82, 54, 170);
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 3;
    for (const x of [8, 66]) for (const y of [90, 170]) c.strokeRect(x + 8, y, 38, 70);
  });
/** ceramic frit on glazing: fine white dot band fading downward (transparent) */
const fritTex = () =>
  canvasTex(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 6)
      for (let x = (y / 6) % 2 ? 3 : 0; x < 128; x += 6) {
        const a = Math.max(0, 0.85 - y / 110);
        c.fillStyle = `rgba(240,242,240,${a.toFixed(3)})`;
        c.beginPath(); c.arc(x, y, 1.9, 0, Math.PI * 2); c.fill();
      }
  });

export interface CivicOptions {
  collide: (ring: Ring, src?: string) => void;
  leafMat?: THREE.Material;
  barkMat?: THREE.Material;
}

export function buildCivicLandmarks(scene: THREE.Scene, opts: CivicOptions): Ring[] {
  if (typeof window !== 'undefined' && (window as any).__zbTune?.noCivic) return [];
  const root = new THREE.Group();
  root.name = 'civicLandmarks';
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
    cBrick: new Bucket(),
    cBrickShade: new Bucket(),
    cRender: new Bucket(),
    cRenderShade: new Bucket(),
    cSash: new Bucket(),
    cSashArch: new Bucket(),
    cShutter: new Bucket(),
    cSashDark: new Bucket(),
    cVoid: new Bucket(),
    cMetal: new Bucket(),
    cMetalDark: new Bucket(),
    cGrass: new Bucket(),
    cConcrete: new Bucket(),
    cTerrazzo: new Bucket(),
    cMint: new Bucket(),
    cMintShade: new Bucket(),
    cCream: new Bucket(),
    cCreamShade: new Bucket(),
    cPink: new Bucket(),
    cPinkShade: new Bucket(),
    cBalu: new Bucket(),
    cGlass: new Bucket(),
    cFrit: new Bucket(),
    cLight: new Bucket(),
    cTeBrown: new Bucket(),
    cRubber: new Bucket(),
    cShrub: new Bucket(),
    cNagTrim: new Bucket(),
    cTile: new Bucket(),
    ppcSlab: new Bucket(),
    ppcPodium: new Bucket(),
    ppcShop: new Bucket(),
    ppcGreen: new Bucket(),
    ppcEnd: new Bucket(),
    graniteBrown: new Bucket(),
    wellFloor: new Bucket(),
    hlArch: new Bucket(),
    bridgeOrange: new Bucket(),
    louvreGreen: new Bucket(),
    tungGrey: new Bucket(),
    tmConcrete: new Bucket(),
    shutterDark: new Bucket(),
    tungBlue: new Bucket(),
    tungName: new Bucket(),
    clubRender: new Bucket(),
    clubGreen: new Bucket(),
    clubCol: new Bucket(),
    clubSign: new Bucket(),
    clubTile: new Bucket(),
    clubFret: new Bucket(),
    clubSignIn: new Bucket(),
    clubBamboo: new Bucket(),
    clubBambooLeaf: new Bucket(),
    clubSoffit: new Bucket(),
    cGuardGreen: new Bucket(),
    cNagTrimShade: new Bucket(),
    cNagDoor: new Bucket(),
    cArcadeBack: new Bucket(),
    cPave: new Bucket(),
    cTactile: new Bucket(),
    cInterior: new Bucket(),
    cPath: new Bucket(),
    cBaluGreen: new Bucket(),
    cStep: new Bucket(),
    leaf: new Bucket(),
  };

  const mats: Record<keyof typeof B, THREE.Material> = {
    glass: new THREE.MeshStandardMaterial({ map: tGlass, metalness: 0.35, roughness: 0.12, color: '#ffffff' }),
    louvre: new THREE.MeshStandardMaterial({ map: tLouvre, metalness: 0.45, roughness: 0.45 }),
    greenwall: new THREE.MeshStandardMaterial({ map: greenWallTex(), roughness: 0.9 }),
    brick: new THREE.MeshStandardMaterial({ map: brickBayTex(), roughness: 0.85 }),
    plaster: new THREE.MeshStandardMaterial({ color: '#eee8da', roughness: 0.75 }),
    terracotta: new THREE.MeshStandardMaterial({ color: '#a4553a', roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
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
    domeGreen: new THREE.MeshStandardMaterial({ color: '#7d9a8a', roughness: 0.55, metalness: 0.25 }),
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
    grass: weatherGrass(Object.assign(pbr('grass', { color: '#d8e6c0' }), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    bay: new THREE.MeshStandardMaterial({ map: tBay, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    link: new THREE.MeshStandardMaterial({ color: '#2f5f3e', metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide }),
    linkPost: new THREE.MeshStandardMaterial({ color: '#c9ced1', metalness: 0.4, roughness: 0.45 }),
    galv: new THREE.MeshStandardMaterial({ color: '#a8afb5', metalness: 0.7, roughness: 0.35 }),
    timber: new THREE.MeshStandardMaterial({ color: '#8a5d38', roughness: 0.7 }),
    brown: new THREE.MeshStandardMaterial({ color: '#9d5b25', roughness: 0.55 }),
    mouth: new THREE.MeshStandardMaterial({ map: mouthTex(), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.18, emissiveMap: null }),
    bark: opts.barkMat ?? new THREE.MeshStandardMaterial({ color: '#6b5a48', roughness: 0.9 }),
    cBrick: (() => { const m = pbr('brick', { grime: 0.45, normal: 1.3 }); m.color.setRGB(1.5, 0.88, 0.6, THREE.LinearSRGBColorSpace); return m; })(),
    cBrickShade: (() => { const m = pbr('brick', { normal: 1.3 }); m.color.setRGB(0.9, 0.55, 0.4, THREE.LinearSRGBColorSpace); return m; })(),
    cRender: pbr('render', { color: '#fff8ec', grime: 0.3, normal: 0.7 }),
    cRenderShade: pbr('render', { color: '#c9c5bc', normal: 0.8 }),
    cSash: new THREE.MeshStandardMaterial({ map: sashTex(2, 3), roughness: 0.16, metalness: 0.3, envMapIntensity: 1.4 }),
    cSashArch: new THREE.MeshStandardMaterial({ map: sashTex(2, 4), roughness: 0.16, metalness: 0.3, envMapIntensity: 1.4 }),
    cShutter: new THREE.MeshStandardMaterial({ map: shutterTex(), roughness: 0.7 }),
    cSashDark: new THREE.MeshStandardMaterial({ map: sashTex(3, 4, '#f2efe8', '#4a5a63', '#1c2428'), roughness: 0.16, metalness: 0.3, envMapIntensity: 1.4 }),
    cVoid: new THREE.MeshStandardMaterial({ map: voidTex(), roughness: 0.9 }),
    cMetal: pbr('metal', { color: '#c9ced3', metalness: 0.85, roughness: 1, normal: 0.6 }),
    cMetalDark: pbr('metal', { color: '#4a5258', metalness: 0.7, roughness: 1, normal: 0.6 }),
    cGrass: pbr('grass', { color: '#d8e6c0', normal: 1.0 }),
    cConcrete: pbr('concrete', { color: '#cfcdc6', grime: 0.8 }),
    cTerrazzo: pbr('terrazzo', { color: '#e6e2da', roughness: 0.7 }),
    cMint: pbr('render', { color: '#c6ead2', grime: 0.4, normal: 0.8 }),
    cMintShade: pbr('render', { color: '#93b9a2', normal: 0.8 }),
    cCream: pbr('render', { color: '#faf2dc', grime: 0.7, normal: 0.8 }),
    cCreamShade: pbr('render', { color: '#9a917c', normal: 0.8 }),
    cPink: pbr('render', { color: '#f4ead8', grime: 0.8, normal: 0.8 }),
    cPinkShade: pbr('render', { color: '#a8937e', normal: 0.8 }),
    cBalu: new THREE.MeshStandardMaterial({ map: balustradeTex(), alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide }),
    cGlass: new THREE.MeshPhysicalMaterial({ color: '#7f99a3', roughness: 0.04, metalness: 0.15, envMapIntensity: 2.0, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.42, depthWrite: false }),
    cInterior: new THREE.MeshStandardMaterial({ map: stationInteriorTex(), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.35, emissiveMap: null }),
    cFrit: new THREE.MeshStandardMaterial({ map: fritTex(), transparent: true, roughness: 0.3, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    cLight: new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fff6e6', emissiveIntensity: 2.2, roughness: 0.4 }),
    cTeBrown: new THREE.MeshStandardMaterial({ color: '#9d5b25', roughness: 0.45, metalness: 0.2 }),
    cRubber: new THREE.MeshStandardMaterial({ color: '#1d1f21', roughness: 0.5 }),
    cShrub: new THREE.MeshStandardMaterial({ map: shrubTex(), roughness: 0.85 }),
    cNagTrim: pbr('render', { color: '#eab79c', grime: 0.3, normal: 0.7 }),
    // TEL station cladding: large-format light terracotta tiles (as on Maxwell Exits 1 and 3)
    cTile: (() => { const m = pbr('brick', { grime: 0.25, normal: 0.6 }); m.color.setRGB(1.75, 1.12, 0.82, THREE.LinearSRGBColorSpace); return m; })(),
    ppcSlab: new THREE.MeshStandardMaterial({ map: ppcSlabTex(), roughness: 0.85 }),
    ppcPodium: new THREE.MeshStandardMaterial({ map: ppcPodiumTex(), roughness: 0.8 }),
    ppcShop: new THREE.MeshStandardMaterial({ map: ppcShopTex(), roughness: 0.6 }),
    ppcGreen: pbr('render', { color: '#79b08a', grime: 0.5, normal: 0.6 }),
    ppcEnd: new THREE.MeshStandardMaterial({ map: ppcEndTex(), roughness: 0.85 }),
    graniteBrown: pbr('concrete', { color: '#7a6253', roughness: 0.45, normal: 0.5 }),
    wellFloor: new THREE.MeshBasicMaterial({ map: wellTex() }),
    hlArch: new THREE.MeshStandardMaterial({ map: hlArchTex(), roughness: 0.8 }),
    bridgeOrange: pbr('metal', { color: '#c25632', metalness: 0.5, roughness: 0.55, normal: 0.4 }),
    shutterDark: new THREE.MeshStandardMaterial({ color: '#4c4238', roughness: 0.75 }),
    tmConcrete: (() => { const m = pbr('concrete', { color: '#b3b0a8', grime: 0.6, normal: 0.8 }); m.roughnessMap = null; m.roughness = 0.92; m.envMapIntensity = 0.35; return m; })(),
    tungGrey: pbr('render', { color: '#a9aeac', grime: 0.7, normal: 0.7 }),
    tungBlue: new THREE.MeshStandardMaterial({ color: '#3d6ea3', roughness: 0.45, metalness: 0.3 }),
    tungName: new THREE.MeshStandardMaterial({ map: tungNameTex(), roughness: 0.85 }),
    // 76 Club St: beige pebble-dash render, deep green joinery, cream gate columns
    clubRender: (() => {
      const m = pbr('render', { color: '#ffffff', grime: 0.5, normal: 2.6 });
      m.map = pebbleTex();
      m.roughness = 0.97;
      return m;
    })(),
    clubFret: new THREE.MeshStandardMaterial({ map: fretTex(), alphaTest: 0.5, roughness: 0.7, side: THREE.DoubleSide }),
    clubSignIn: new THREE.MeshStandardMaterial({ map: clubSignTex('IN'), roughness: 0.6 }),
    clubBamboo: new THREE.MeshStandardMaterial({ color: '#8a9a48', roughness: 0.6 }),
    clubBambooLeaf: new THREE.MeshStandardMaterial({ map: bambooLeafTex(), alphaTest: 0.45, roughness: 0.7, side: THREE.DoubleSide }),
    // deep green glazed roof tiles (darker than the temple set) and dark timber soffits
    clubTile: new THREE.MeshStandardMaterial({ map: barrelTileTex(), normalMap: barrelTileNor(), normalScale: new THREE.Vector2(1.6, 1.6), color: '#c4dccb', roughness: 0.32, metalness: 0.05, side: THREE.DoubleSide }),
    clubSoffit: new THREE.MeshStandardMaterial({ color: '#5a5246', roughness: 0.8 }),
    clubGreen: new THREE.MeshStandardMaterial({ color: '#1f4a39', roughness: 0.5, metalness: 0.1 }),
    clubCol: pbr('render', { color: '#eee3c8', grime: 0.3, normal: 0.6 }),
    clubSign: new THREE.MeshStandardMaterial({ map: clubSignTex(), roughness: 0.6 }),
    louvreGreen: pbr('metal', { color: '#2f6e5e', metalness: 0.45, roughness: 0.5, normal: 0.4 }),
    cGuardGreen: new THREE.MeshStandardMaterial({ color: '#3f7f5e', roughness: 0.5, metalness: 0.2 }),
    cNagTrimShade: pbr('render', { color: '#a9806c', normal: 0.7 }),
    cNagDoor: new THREE.MeshStandardMaterial({ map: nagDoorTex(), roughness: 0.75 }),
    cArcadeBack: new THREE.MeshStandardMaterial({ map: arcadeBackTex(), roughness: 0.8 }),
    // red clay brick pavers (Poly Haven brick_walk set already in public/textures/pbr)
    cPave: (() => {
      const m = new THREE.MeshStandardMaterial({ map: pbrTex('brick_walk_diffuse.jpg', true), normalMap: pbrTex('brick_walk_nor_gl.jpg', false), roughnessMap: pbrTex('brick_walk_rough.jpg', false), color: '#e8b8a0', roughness: 1 });
      weather(m, 0.3);
      return m;
    })(),
    cTactile: new THREE.MeshStandardMaterial({ color: '#d9a21b', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    cPath: Object.assign(pbr('concrete', { color: '#b7b0a4' }), { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    cBaluGreen: new THREE.MeshStandardMaterial({ map: balustradeTex('#2f6b4a'), alphaTest: 0.5, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
    cStep: new THREE.MeshStandardMaterial({ color: '#8e959a', metalness: 0.8, roughness: 0.35 }),
    leaf: opts.leafMat ?? new THREE.MeshStandardMaterial({ color: '#4c7a33', roughness: 0.8, side: THREE.DoubleSide }),
  };
  (mats.mouth as THREE.MeshStandardMaterial).emissiveMap = (mats.mouth as THREE.MeshStandardMaterial).map;
  (mats.cInterior as THREE.MeshStandardMaterial).emissiveMap = (mats.cInterior as THREE.MeshStandardMaterial).map;

  const B_clock = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    map: canvasTex(128, 128, (c) => {
      c.fillStyle = '#f4f1e8'; c.beginPath(); c.arc(64, 64, 63, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1d1d1d';
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; c.fillRect(64 + Math.cos(a) * 50 - 2, 64 + Math.sin(a) * 50 - 2, 4, 4); }
      c.strokeStyle = '#1d1d1d'; c.lineWidth = 5; c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 28); c.moveTo(64, 64); c.lineTo(90, 72); c.stroke();
    }),
  });
  const GROUND = 0.135;
  const footprints: Ring[] = [];
  const extras: THREE.Object3D[] = [];

  /**
   * South Indian "miniature palace" minaret: a broad square (or octagonal) shaft rising in setback
   * tiers, every tier pierced by a row of small round-arched openings, a moulded cornice and a
   * crenellated lip at each setback, topped by a small onion dome and finial.
   */
  const tierTower = (x: number, z: number, rot: number, o: { w: number; tiers: number; baseH: number; tierH: number; wall: Bucket; shade: Bucket; oct?: boolean; shrink?: number; trim?: Bucket; plainBase?: boolean }) => {
    const ring = (hw: number): Ring => {
      const out: Ring = [];
      const nS = o.oct ? 8 : 4;
      const R = o.oct ? hw / Math.cos(Math.PI / 8) : hw * Math.SQRT2;
      for (let k = 0; k < nS; k++) {
        const a = rot + (k / nS) * Math.PI * 2 + Math.PI / nS;
        out.push([x + Math.cos(a) * R, z + Math.sin(a) * R]);
      }
      return out;
    };
    let y = 0, w = o.w;
    for (let t = 0; t < o.tiers; t++) {
      const h = t === 0 ? o.baseH : o.tierH;
      const r = ring(w / 2);
      for (let i = 0; i < r.length; i++) {
        const a = r[i], c = r[(i + 1) % r.length];
        const n = edgeNormal(r, i);
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        let holes: Hole[];
        if (t === 0) holes = o.plainBase ? [] : [{ u0: L / 2 - 0.3, u1: L / 2 + 0.3, v0: y + 1.2, v1: y + h - 1.0, shape: 'arch' }];
        else {
          const cnt = Math.max(1, Math.floor((L - 0.2) / 0.55));
          holes = bays(L, (L - 0.3) / cnt, Math.min(0.3, ((L - 0.3) / cnt) * 0.55), y + 0.3, y + h - 0.32, 'arch', 0.15);
        }
        facade(a, c, n, y, y + h, holes, { wall: o.wall, tm: 2, reveal: o.shade, depth: 0.22, pane: B.cVoid, frame: B.cRender, frameW: 0.05, frameOut: 0.02 });
      }
      // cornice: moulded band plus a crenellated lip of little merlons
      band(o.trim ?? B.cRender, r, y + h - 0.06, 0.16, 0.1, 2);
      band(B.cRender, r, y + h + 0.1, 0.1, 0.18, 2);
      for (let i = 0; i < r.length; i++) {
        const a = r[i], c = r[(i + 1) % r.length];
        const n = edgeNormal(r, i);
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        const cnt = Math.max(2, Math.round(L / 0.4));
        for (let k = 0; k < cnt; k++) {
          const tt = (k + 0.5) / cnt;
          box(B.cRender, 0.14, 0.24, 0.1, a[0] + (c[0] - a[0]) * tt + n[0] * 0.12, y + h + 0.32, a[1] + (c[1] - a[1]) * tt + n[1] * 0.12, -Math.atan2(c[1] - a[1], c[0] - a[0]));
        }
      }
      y += h + 0.2;
      w *= o.shrink ?? 0.9;
    }
    const dR = w * 0.42;
    const d = new THREE.SphereGeometry(dR, 14, 10);
    d.scale(1, 1.3, 1);
    d.translate(x, y + dR * 0.9, z);
    o.wall.add(d);
    cyl(B.cRender, dR * 0.9, dR * 1.05, 0.2, x, y + 0.1, z, 12);
    cyl(B.gold, 0.03, 0.05, 1.0, x, y + dR * 2.2 + 0.4, z, 6);
    const t = o.w / 2 + 0.1;
    opts.collide([[x - t, z - t], [x + t, z - t], [x + t, z + t], [x - t, z + t]]);
    return y;
  };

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
      /** solid walls clad in terracotta tile under a dark grey horizontal-louvre band */
      tile?: boolean;
      /** no name pylon in front of the mouth */
      noPylon?: boolean;
    }
  ) => {
    footprints.push(ring);
    // glazed bay: clear-coated glass, steel mullions every 1.5 m, a transom, ceramic frit at the head
    const glazed = (a: [number, number], c: [number, number], n: [number, number], y0: number, y1: number) => {
      wall(B.cGlass, a, c, y0, y1, n, 1.5, 5);
      wall(B.cFrit, [a[0] + n[0] * 0.03, a[1] + n[1] * 0.03], [c[0] + n[0] * 0.03, c[1] + n[1] * 0.03], Math.max(y0, y1 - 1.6), y1, n, 1.5, 1.6);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      const k = Math.max(1, Math.round(L / 1.5));
      for (let q = 0; q <= k; q++) {
        const t = q / k;
        box(B.cMetalDark, 0.07, y1 - y0, 0.14, a[0] + (c[0] - a[0]) * t + n[0] * 0.05, (y0 + y1) / 2, a[1] + (c[1] - a[1]) * t + n[1] * 0.05, rot);
      }
      for (const yy of [y0 + 0.05, Math.min(y1, 2.7), y1 - 0.05]) beam(B.cMetalDark, a[0] + n[0] * 0.05, a[1] + n[1] * 0.05, c[0] + n[0] * 0.05, c[1] + n[1] * 0.05, 0.14, 0.09, yy);
    };
    // aluminium cladding with real vertical fins every 0.3 m
    const finned = (a: [number, number], c: [number, number], n: [number, number], y0: number, y1: number) => {
      wall(B.cMetalDark, a, c, y0, y1, n, 1, 1);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      const k = Math.max(1, Math.round(L / 0.3));
      for (let q = 0; q <= k; q++) {
        const t = q / k;
        box(B.cMetal, 0.05, y1 - y0, 0.22, a[0] + (c[0] - a[0]) * t + n[0] * 0.11, (y0 + y1) / 2, a[1] + (c[1] - a[1]) * t + n[1] * 0.11, rot);
      }
      beam(B.cMetal, a[0] + n[0] * 0.12, a[1] + n[1] * 0.12, c[0] + n[0] * 0.12, c[1] + n[1] * 0.12, 0.25, 0.12, y1 - 0.06);
    };
    // terracotta tile cladding with a dark grey band of horizontal louvres along the top
    const tiled = (a: [number, number], c: [number, number], n: [number, number], y0: number, y1: number) => {
      const yl = y1 - 1.5;
      wall(B.cTile, a, c, y0, yl, n, 2.6, 2.6);
      wall(B.cMetalDark, a, c, yl, y1, n, 1, 1);
      for (let yy = yl + 0.12; yy < y1 - 0.05; yy += 0.18) beam(B.cMetalDark, a[0] + n[0] * 0.06, a[1] + n[1] * 0.06, c[0] + n[0] * 0.06, c[1] + n[1] * 0.06, 0.1, 0.05, yy);
      beam(B.cMetal, a[0] + n[0] * 0.04, a[1] + n[1] * 0.04, c[0] + n[0] * 0.04, c[1] + n[1] * 0.04, 0.08, 0.06, yl);
    };
    const outline = ring;
    if (o.inset) ring = offsetRing(ring, -o.inset);
    opts.collide(ring);
    // granite plinth
    const plinth = offsetRing(outline, 0.6);
    prismWalls(B.cConcrete, plinth, GROUND, 0.35, 2, 2);
    cap(B.cTerrazzo, plinth, 0.35, true, 1.2);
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
        glazed(a, p0, n, 0.35, o.h);
        glazed(p1, c, n, 0.35, o.h);
        // mouth (recess look) + yellow-edged threshold
        wall(B.mouth, [p0[0] + n[0] * 0.05, p0[1] + n[1] * 0.05], [p1[0] + n[0] * 0.05, p1[1] + n[1] * 0.05], 0.35, Math.min(o.h, 4.2), n, m, Math.min(o.h, 4.2) - 0.35, 0);
        // mouth uv: one image across the opening
        const last = B.mouth.geos[B.mouth.geos.length - 1];
        const uv = last.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) > 0.5 ? 1 : 0, uv.getY(k) > 0.5 ? 1 : 0);
        if (o.h > 4.4) glazed(p0, p1, n, 4.2, o.h);
        // jamb fins
        for (const p of [p0, p1]) box(B.steel, 0.3, o.h - 0.35, 0.6, p[0] + n[0] * 0.3, (o.h + 0.35) / 2, p[1] + n[1] * 0.3, -Math.atan2(c[1] - a[1], c[0] - a[0]));
        // name pylon in front of the mouth
        if (!o.noPylon) {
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
          // collide on the pylon itself (1.1 x 0.35 m, turned to face out), not a 1.2 m square round it
          {
            const ry = pyl.rotation.y, ca = Math.cos(ry), sa = Math.sin(ry);
            const P = (lx: number, lz: number): [number, number] => [px + lx * ca + lz * sa, pz - lx * sa + lz * ca];
            opts.collide([P(-0.6, -0.22), P(0.6, -0.22), P(0.6, 0.22), P(-0.6, 0.22)]);
          }
        }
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
        glazed(a, c, n, 0.35, o.h);
      } else if (o.greenEdges?.includes(i)) {
        // vertical garden on a steel trellis, louvred strip above
        wall(B.greenwall, a, c, 0.35, o.h - 1.0, n, 2, 2);
        finned(a, c, n, o.h - 1.0, o.h);
      } else if (o.tile) {
        tiled(a, c, n, 0.35, o.h);
      } else {
        finned(a, c, n, 0.35, o.h);
      }
    }
    // lit concourse behind the glass: inward-facing walls, terrazzo floor, ceiling
    {
      const inn = offsetRing(ring, -1.6);
      for (let i = 0; i < inn.length; i++) {
        const a = inn[i], c = inn[(i + 1) % inn.length];
        const n = edgeNormal(inn, i);
        wall(B.cInterior, a, c, 0.36, o.h - 0.05, [-n[0], -n[1]], 6, 5);
      }
      cap(B.cTerrazzo, ring, 0.37, true, 1.2);
      cap(B.cInterior, ring, o.h - 0.06, false, 6);
    }
    // corner columns
    for (const p of ring) cyl(B.steel, 0.22, 0.22, o.h - 0.35, p[0], (o.h + 0.35) / 2, p[1], 10);
    // canopy: soffit, white fascia band, planted (or metal) deck
    const can = offsetRing(outline, o.overhang);
    cap(B.soffit, can, o.h, false, 2);
    {
      const strip = offsetRing(outline, Math.max(0.3, o.overhang - 0.5));
      for (let i = 0; i < strip.length; i++) {
        const a = strip[i], c = strip[(i + 1) % strip.length];
        beam(B.cLight, a[0], a[1], c[0], c[1], 0.12, 0.04, o.h - 0.03);
      }
    }
    prismWalls(B.cConcrete, can, o.h, o.h + 0.85, 1.5, 1.5);
    cap(o.greenRoof ? B.cGrass : B.roof, offsetRing(can, -0.04), o.h + 0.78, true, 4);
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
      box(B.cConcrete, v.w, v.h - 2.4, v.d, v.x, (v.h - 2.4) / 2, v.z, v.rot, 2);
      box(B.cMetal, v.w, 1.2, v.d, v.x, v.h - 1.8, v.z, v.rot, 1);
      box(B.cGlass, v.w - 0.2, 1.2, v.d - 0.2, v.x, v.h - 0.6, v.z, v.rot, 0);
      box(B.white, v.w + 0.3, 0.3, v.d + 0.3, v.x, v.h + 0.15, v.z, v.rot);
    }
  };

  // Maxwell Exit 2: South Bridge Rd / Maxwell Rd junction, beside the bus stop
  station(EXIT2, {
    h: 5.2,
    glassEdges: [],
    greenEdges: [2, 4],
    tile: true,
    mouthEdge: 0,
    overhang: 1.2,
    inset: 4.5,
    exit: '2',
    // Street View in front of the mouth: a covered walk with a small sign post, and the bus stop
    // service road with its zebra where the pylon stood (it was out in that road)
    noPylon: true,
    greenRoof: false,
    vent: { x: -36.5, z: 0.5, w: 13, d: 8, h: 10.5, rot: -0.56 },
  });
  // Maxwell Exit 1: Kreta Ayer Rd side, by the Buddha Tooth Relic Temple
  station(EXIT1, { h: 4.8, glassEdges: [3], mouthEdge: 2, overhang: 1.2, inset: 2.5, exit: '1', greenRoof: false, tile: true });
  // Maxwell Exit 3: Neil Rd. Long low station block with the entrance at its west end.
  station(EXIT3, {
    h: 5.0,
    glassEdges: [8, 9, 0],
    mouthEdge: 9,
    overhang: 1.6,
    exit: '3',
    greenRoof: true,
    tile: true,
    vent: { x: 170, z: -86, w: 10, d: 6, h: 10, rot: 0.46 },
  });

  // Exit 3 forecourt: on the street today this is a kerbed island densely planted with shrubs and
  // young trees (no canopy); planting is added with the other station shrubs below
  footprints.push(EXIT3_CANOPY);

  // Jinrikisha Station (1903): two-storey red brick (Flemish bond) with white plaster dressings.
  // Ground floor: round-arched openings with plaster voussoir surrounds and keystones; first floor:
  // white-framed casements with sills; plaster string course, cornice and parapet; clay hip roof.
  // Octagonal corner tower at the apex: brick lower stages, white arcaded belvedere, ribbed dome,
  // columned lantern and finial.
  {
    const r = JINRIKISHA;
    footprints.push(r);
    opts.collide(r);
    const H = 9.2, F1 = 4.7, P0 = 0.4;
    // open arcade: arches on brick piers, a 2.4 m covered walkway behind them (white soffit and
    // sides) and the back wall with timber doors and fanlights
    const ground = { wall: B.cBrick, tm: 1, reveal: B.cRender, depth: 2.4, pane: B.cArcadeBack, frame: B.cRender, frameW: 0.3, frameOut: 0.05, keystone: true };
    const upper = { wall: B.cBrick, tm: 1, reveal: B.cBrickShade, depth: 0.28, pane: B.cSash, frame: B.cRender, frameW: 0.16, frameOut: 0.05, sill: B.cRender };
    // skip the tower's edges (4,5) so it can be built as its own octagon
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 4) { wall(B.cBrick, a, c, P0, H - 0.5, n, 1, 1); continue; }
      facade(a, c, n, P0, F1, bays(L, 3.7, 2.1, P0 + 0.05, 3.9, 'arch', 1.2), ground);
      facade(a, c, n, F1, H - 0.5, bays(L, 3.7, 1.25, F1 + 0.95, F1 + 3.0, 'rect', 1.2), upper);
    }
    // rendered plinth, string course at the first floor, sill band, cornice, parapet with coping
    prismWalls(B.cRenderShade, offsetRing(r, 0.06), GROUND - 0.02, P0, 2, 2);
    band(B.cRender, r, F1 - 0.15, 0.4, 0.1, 2);
    band(B.cRender, r, F1 + 0.82, 0.1, 0.05, 2);
    band(B.cRender, r, H - 1.25, 0.18, 0.12, 2);
    band(B.cRender, r, H - 1.07, 0.32, 0.26, 2);
    band(B.cRender, r, H - 0.75, 0.25, 0.08, 2);
    // brick quoin-like pilasters at the corners in plaster
    for (let i = 0; i < r.length; i++) {
      const p = r[i];
      const n0 = edgeNormal(r, (i - 1 + r.length) % r.length), n1 = edgeNormal(r, i);
      const mx = (n0[0] + n1[0]) / 2, mz = (n0[1] + n1[1]) / 2;
      box(B.cRender, 0.55, H - 1.3 - P0, 0.55, p[0] + mx * 0.12, (H - 1.3 + P0) / 2, p[1] + mz * 0.12, -Math.atan2(n1[1], n1[0]), 1);
    }
    hipRoof(B.tiles, offsetRing(r, 0.6), H - 0.5, 3.2, 2.3);
    // white pilasters between the bays, both storeys
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 4) continue;
      const nb = Math.max(1, Math.floor((L - 2.4) / 3.7)), pitch = (L - 2.4) / nb;
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      for (let k = 0; k <= nb; k++) {
        const t = (1.2 + pitch * k) / L;
        const x = a[0] + (c[0] - a[0]) * t + n[0] * 0.08, z = a[1] + (c[1] - a[1]) * t + n[1] * 0.08;
        box(B.cRender, 0.5, F1 - 0.15 - P0, 0.16, x, (F1 - 0.15 + P0) / 2, z, rot, 1);
        box(B.cRender, 0.36, H - 1.25 - F1 - 0.25, 0.12, x, (H - 1.25 + F1 + 0.25) / 2, z, rot, 1);
      }
    }
    // ---- apex: white two-storey portico with a great arch, square brick clock tower above it,
    // white octagonal belvedere and small green cupola
    const tip = r[5];
    const [ccx, ccz] = centroid(r);
    const dl = Math.hypot(ccx - tip[0], ccz - tip[1]);
    const ex = (tip[0] - ccx) / dl, ez = (tip[1] - ccz) / dl; // facing out of the apex
    const tx = tip[0] - ex * 3.0, tz = tip[1] - ez * 3.0;
    const sq = (half: number, fwd = 0): Ring => {
      const px = -ez, pz = ex;
      const o: Ring = [];
      for (const [s1, s2] of [[1, 1], [1, -1], [-1, -1], [-1, 1]])
        o.push([tx + ex * (half * s1 + fwd) + px * half * s2, tz + ez * (half * s1 + fwd) + pz * half * s2]);
      return o;
    };
    const port = sq(2.9, 0.6);
    // stacked classical layers: arched portico with coupled columns, entablature, balcony with
    // balustrade, upper storey with an arched window between paired pilasters, cornice, pediment
    const PF = 4.8;
    const pg = { wall: B.cBrick, tm: 1, reveal: B.cRenderShade, depth: 0.9, pane: B.cSashArch, frame: B.cRender, frameW: 0.3, frameOut: 0.08, keystone: true };
    const pu = { wall: B.cBrick, tm: 1, reveal: B.cBrickShade, depth: 0.35, pane: B.cSashArch, frame: B.cRender, frameW: 0.16, frameOut: 0.06, keystone: true, sill: B.cRender };
    for (let i = 0; i < 4; i++) {
      const a = port[i], c = port[(i + 1) % 4];
      const n = edgeNormal(port, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const back = n[0] * ex + n[1] * ez < -0.5;
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      const at = (u: number, off: number): [number, number] => [a[0] + ((c[0] - a[0]) * u) / L + n[0] * off, a[1] + ((c[1] - a[1]) * u) / L + n[1] * off];
      facade(a, c, n, P0, PF, back ? [] : [{ u0: L / 2 - 1.2, u1: L / 2 + 1.2, v0: P0 + 0.05, v1: 4.0, shape: 'arch' }], pg);
      facade(a, c, n, PF, H - 0.3, back ? [] : [{ u0: L / 2 - 0.65, u1: L / 2 + 0.65, v0: PF + 0.75, v1: H - 1.2, shape: 'arch' }], pu);
      if (back) continue;
      // coupled Tuscan columns either side of the arch, on plinths, with capitals
      for (const du of [-2.2, -1.6, 1.6, 2.2]) {
        const [x, z] = at(L / 2 + du, 0.6);
        box(B.cRender, 0.66, 0.75, 0.66, x, P0 + 0.37, z, rot);
        cyl(B.cRender, 0.24, 0.28, PF - 0.3 - P0 - 0.75, x, (P0 + 0.75 + PF - 0.3) / 2, z, 16);
        box(B.cRender, 0.62, 0.3, 0.62, x, PF - 0.45, z, rot);
      }
      // paired pilasters on the upper storey
      for (const du of [-1.65, -1.2, 1.2, 1.65]) {
        const [x, z] = at(L / 2 + du, 0.1);
        box(B.cRender, 0.3, H - 0.6 - PF - 0.45, 0.2, x, (PF + 0.45 + H - 0.6) / 2, z, rot);
        box(B.cRender, 0.42, 0.2, 0.3, x, H - 0.75, z, rot);
      }
    }
    // white quoins at the corners of the brick upper storey
    for (const p of port)
      for (let y = PF + 0.25; y < H - 0.7; y += 0.5) {
        const big = Math.round((y - PF) / 0.5) % 2 === 0;
        box(B.cRender, big ? 0.7 : 0.5, 0.42, big ? 0.7 : 0.5, p[0], y + 0.21, p[1], -Math.atan2(ez, ex), 2);
      }
    prismWalls(B.cRenderShade, offsetRing(port, 0.08), GROUND - 0.02, P0, 2, 2);
    band(B.cRender, port, PF - 0.3, 0.3, 0.9, 2);
    band(B.cRender, port, PF, 0.18, 1.0, 2);
    band(B.cRender, port, H - 0.55, 0.25, 0.2, 2);
    band(B.cRender, port, H - 0.3, 0.45, 0.4, 2);
    // balcony on the apex face: slab on brackets, turned-baluster railing on three sides
    {
      const a = port[0], c = port[1];
      const n = edgeNormal(port, 0);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L;
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      const D = 1.0, W = 3.4;
      const rot = -Math.atan2(uz, ux);
      box(B.cRender, W, 0.22, D, mx + n[0] * D / 2, PF + 0.29, mz + n[1] * D / 2, rot);
      const q = (s1: number, d: number): [number, number] => [mx + ux * s1 * W / 2 + n[0] * d, mz + uz * s1 * W / 2 + n[1] * d];
      const rail: [[number, number], [number, number]][] = [[q(-1, D - 0.05), q(1, D - 0.05)], [q(-1, 0), q(-1, D - 0.05)], [q(1, 0), q(1, D - 0.05)]];
      for (const [p0, p1] of rail) {
        const nn: [number, number] = [-(p1[1] - p0[1]), p1[0] - p0[0]];
        const nl = Math.hypot(nn[0], nn[1]);
        wall(B.cBaluGreen, p0, p1, PF + 0.4, PF + 1.3, [nn[0] / nl, nn[1] / nl], 0.8, 0.9);
        beam(B.cRender, p0[0], p0[1], p1[0], p1[1], 0.2, 0.1, PF + 1.35);
      }
      for (const s1 of [-1, -0.33, 0.33, 1]) {
        const [x, z] = q(s1, D - 0.1);
        box(B.cRender, 0.18, 0.95, 0.18, x, PF + 0.85, z, rot);
      }
    }
    // pediment over the outward face
    {
      const a = port[0], c = port[1];
      const f = wallFrame(a, c, edgeNormal(port, 0));
      const tri: THREE.Vector2[] = [];
      for (let q = 0; q <= 16; q++) { const t = Math.PI * (1 - q / 16); tri.push(new THREE.Vector2(f.L / 2 + Math.cos(t) * (f.L / 2 + 0.3), H + 0.15 + Math.sin(t) * 1.5)); }
      wallShape(B.cRender, f, tri, [], 0.32, 2);
      extrudeSides(B.cRender, f, tri, 0.0, 0.32, false, 2);
    }
    // square brick tower rising above the roofs, white quoins, clock faces, cornice
    const tw = sq(1.9);
    const T0 = H - 0.3, T1 = H + 4.6;
    prismWalls(B.cBrick, tw, T0, T1, 1, 1);
    for (const p of tw) box(B.cRender, 0.45, T1 - T0, 0.45, p[0], (T0 + T1) / 2, p[1], -Math.atan2(ez, ex), 1);
    band(B.cRender, tw, T1 - 0.1, 0.45, 0.25, 2);
    for (let i = 0; i < 4; i++) {
      const a = tw[i], c = tw[(i + 1) % 4];
      const n = edgeNormal(tw, i);
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), B_clock);
      m.position.set((a[0] + c[0]) / 2 + n[0] * 0.05, T1 - 1.4, (a[1] + c[1]) / 2 + n[1] * 0.05);
      m.rotation.y = Math.atan2(n[0], n[1]);
      extras.push(m);
      const ring = new THREE.TorusGeometry(0.66, 0.07, 6, 24);
      ring.rotateY(Math.atan2(n[0], n[1]));
      ring.translate(m.position.x, m.position.y, m.position.z);
      B.cRender.add(ring);
    }
    // belvedere: octagon of arched openings and pilasters
    const octRing = (rad: number): Ring => {
      const o: Ring = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
        o.push([tx + Math.cos(a) * rad, tz + Math.sin(a) * rad]);
      }
      return o;
    };
    const bR = octRing(1.45);
    const BY0 = T1 + 0.35, BY1 = BY0 + 2.2;
    for (let i = 0; i < 8; i++) {
      const a = bR[i], c = bR[(i + 1) % 8];
      const n = edgeNormal(bR, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      facade(a, c, n, BY0, BY1, [{ u0: L / 2 - 0.3, u1: L / 2 + 0.3, v0: BY0 + 0.35, v1: BY1 - 0.3, shape: 'arch' }],
        { wall: B.cRender, tm: 2, reveal: B.cRenderShade, depth: 0.25, pane: B.cVoid });
      cyl(B.cRender, 0.11, 0.13, BY1 - BY0, a[0] + n[0] * 0.15, (BY0 + BY1) / 2, a[1] + n[1] * 0.15, 12);
    }
    band(B.cRender, bR, BY0 - 0.35, 0.35, 0.25, 2);
    band(B.cRender, bR, BY1, 0.22, 0.18, 2);
    {
      const DR = 1.35, DY = BY1 + 0.22;
      const d = new THREE.SphereGeometry(DR, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      d.scale(1, 1.15, 1);
      d.translate(tx, DY, tz);
      B.domeGreen.add(d);
      for (let k = 0; k < 8; k++) {
        const rib = new THREE.TorusGeometry(DR, 0.05, 4, 14, Math.PI / 2);
        rib.scale(1, 1.15, 1);
        rib.rotateY((k / 8) * Math.PI * 2 + Math.PI / 8);
        rib.translate(tx, DY, tz);
        B.cRender.add(rib);
      }
      cyl(B.cRender, 0.22, 0.3, 0.5, tx, DY + DR * 1.15 + 0.15, tz, 8);
      cyl(B.gold, 0.025, 0.05, 1.3, tx, DY + DR * 1.15 + 1.0, tz, 6);
    }
    const R = 2.9;
    // name lettering on the portico entablature (fitted to the plate so nothing is clipped)
    const dir = Math.atan2(ex, ez);
    const so = 3.5 + 0.92 - 3.0; // portico face (3.5 from the tower centre) + entablature projection
    const sx = tip[0] + ex * so, sz = tip[1] + ez * so;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.27),
      new THREE.MeshStandardMaterial({
        map: canvasTex(1024, 86, (c) => {
          c.fillStyle = '#f4f1ea';
          c.fillRect(0, 0, 1024, 86);
          c.fillStyle = '#2e2620';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          let fs = 64;
          c.font = `bold ${fs}px Georgia, serif`;
          const w = c.measureText('JINRIKISHA STATION').width;
          if (w > 940) { fs = Math.floor((fs * 940) / w); c.font = `bold ${fs}px Georgia, serif`; }
          c.fillText('JINRIKISHA STATION', 512, 46);
        }),
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    sign.position.set(sx, PF - 0.15, sz);
    sign.rotation.y = dir;
    extras.push(sign);
  }

  // Car-park guardhouse (the VENT outline): on Street View a small single-storey white block with a
  // green fascia band and a flat roof, beside the barrier gantry at the car-park entrance
  {
    const r = offsetRing(VENT, -1.5);
    footprints.push(VENT);
    opts.collide(r);
    prismWalls(B.cConcrete, offsetRing(r, 0.05), GROUND, 0.4, 2, 2);
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const holes: Hole[] = i % 2 === 0 ? bays(L, 2.4, 1.2, 1.1, 2.3, 'rect', 1.0) : [{ u0: L / 2 - 0.5, u1: L / 2 + 0.5, v0: 0.4, v1: 2.4, shape: 'rect' }];
      facade(a, c, n, 0.4, 3.0, holes, { wall: B.cRender, tm: 2, reveal: B.cRenderShade, depth: 0.12, pane: i % 2 === 0 ? B.cGlass : B.cGuardGreen, frame: B.cRender, frameW: 0.06, frameOut: 0.02 });
    }
    prismWalls(B.cGuardGreen, offsetRing(r, 0.35), 3.0, 3.75, 1, 1);
    cap(B.cRenderShade, offsetRing(r, 0.35), 3.0, false, 2);
    cap(B.roof, offsetRing(r, 0.35), 3.75, true, 4);
    // barrier gantry at the car-park mouth: two white posts, a height-limit beam, a striped arm
    const e0 = CARPARK[0], e1 = CARPARK[1];
    const d = [e1[0] - e0[0], e1[1] - e0[1]], L = Math.hypot(d[0], d[1]);
    const u = [d[0] / L, d[1] / L];
    const m = [(e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2];
    const rot = -Math.atan2(d[1], d[0]);
    for (const s2 of [-2.6, 2.6]) cyl(B.cRender, 0.12, 0.12, 2.9, m[0] + u[0] * s2, GROUND + 1.45, m[1] + u[1] * s2, 10);
    box(B.cRender, 5.6, 0.45, 0.15, m[0], GROUND + 2.9, m[1], rot);
    box(B.cRender, 0.35, 1.0, 0.35, m[0] - u[0] * 1.9, GROUND + 0.5, m[1] - u[1] * 1.9, rot);
    box(B.cLight, 3.4, 0.08, 0.06, m[0] - u[0] * 0.1, GROUND + 0.95, m[1] - u[1] * 0.1, rot);
  }

  // ---------------------------------------------------------------------------------------------
  // Lawns: granite kerb band, grass just above it
  const lawnSimple = (r: Ring) => {
    const outer = offsetRing(r, 0.18);
    prismWalls(B.granite, outer, GROUND - 0.02, 0.26, 2.4, 2.4);
    cap(B.granite, outer, 0.26, true, 2.4);
    cap(B.grass, r, 0.265, true, 2);
  };
  lawnSimple(LAWN);
  lawnSimple(KADA_LAWN);

  // Trees: rain trees on the Maxwell lawn, smaller trees around the exits
  const rnd = (() => {
    let s = 12345;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  // Trees: the shared modelled street tree (foliage.ts: tapered limbs, leaf-scan crowns, crown
  // normals and baked AO), instanced once all positions are known. sc is relative to a ~8 m crown.
  const civicTrees: [number, number, number, number][] = [];
  const tree = (x: number, z: number, sc: number, kind = 0) => {
    if (surveyCovers(x, z)) return; // planted from the NParks survey instead (surveyTrees.ts)
    civicTrees.push([x, z, sc, kind]);
    const t = 0.45 * sc;
    opts.collide([[x - t, z - t], [x + t, z - t], [x + t, z + t], [x - t, z + t]]);
  };
  // Maxwell lawn: trees spread along its length (avoid the big street tree already at (-22,-18.5))
  for (const [x, z, s] of [
    [-33.5, -32.0, 1.25], [-42.0, -41.5, 1.35], [-50.5, -52.0, 1.2], [-57.5, -60.0, 1.1],
    [-49.5, -34.5, 1.0], [-62.0, -44.0, 1.05], [-30.0, -26.5, 0.85],
    [-87.5, -73.5, 1.1], [-93.5, -69.5, 0.9], // second tree kept 5 m off the curved block (crown pierced it at the lawn corner)
  ] as [number, number, number][])
    tree(x, z, s);

  // Exit 1 forecourt: two raised planters of clipped shrubs and small trees either side of the
  // entrance path, between the station and South Bridge Rd (as on the street today)
  const exit1Shrubs: THREE.BufferGeometry[] = [];
  {
    const a0 = EXIT1[2], a1 = EXIT1[3];
    const n = edgeNormal(EXIT1, 2);
    const P = (t: number, off: number): [number, number] => [a0[0] + (a1[0] - a0[0]) * t + n[0] * off, a0[1] + (a1[1] - a0[1]) * t + n[1] * off];
    for (const [t0, t1] of [[0.03, 0.33], [0.67, 0.97]]) {
      const bed: Ring = [P(t0, 4.0), P(t1, 4.0), P(t1, 10.5), P(t0, 10.5)];
      prismWalls(B.granite, bed, GROUND - 0.02, 0.5, 2.4, 2.4);
      const hedge = offsetRing(bed, -0.25);
      // dark understorey, then clipped shrubs modelled as leaf-spray clumps (foliage.ts)
      prismWalls(B.greenwall, hedge, 0.5, 0.8, 2, 2);
      cap(B.greenwall, hedge, 0.8, true, 2);
      for (let u = t0 + 0.012; u < t1 - 0.008; u += 0.6 / Math.hypot(a1[0] - a0[0], a1[1] - a0[1])) {
        for (let off = 4.6; off < 10.0; off += 0.62) {
          const [hx, hz] = P(u, off);
          const k = hx * 3.7 + hz * 1.3;
          exit1Shrubs.push(shrubClump(hx, 0.72, hz, 0.42, 0.62 + (Math.sin(k) * 0.5 + 0.5) * 0.15, k, Math.sin(k * 2.3) > 0.55));
        }
      }
      opts.collide(bed);
      for (const t of [t0 + 0.07, (t0 + t1) / 2, t1 - 0.07]) {
        const [x, z] = P(t, 7.2 + (t === (t0 + t1) / 2 ? 1.2 : -0.6));
        tree(x, z, 0.75);
      }
    }
  }
  // station planting, as on Street View: lawns, shrub belts and trees screen the tile-clad boxes
  {
    const belt = (r: Ring, i: number, off: number, w: number, treeStep: number) => {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      for (let d = 1; d < L - 1; d += 0.7)
        for (let o2 = off; o2 < off + w; o2 += 0.7) {
          const t = d / L, x = a[0] + (c[0] - a[0]) * t + n[0] * o2, z = a[1] + (c[1] - a[1]) * t + n[1] * o2;
          const k = x * 2.1 + z * 3.3;
          exit1Shrubs.push(shrubClump(x, GROUND, z, 0.5, 0.8 + (Math.sin(k) * 0.5 + 0.5) * 0.5, k, Math.sin(k * 1.7) > 0.6));
        }
      for (let d = treeStep / 2; d < L; d += treeStep) {
        const t = d / L;
        tree(a[0] + (c[0] - a[0]) * t + n[0] * (off + w + 1.2), a[1] + (c[1] - a[1]) * t + n[1] * (off + w + 1.2), 0.8);
      }
    };
    belt(EXIT1, 0, 2.2, 1.6, 7);
    belt(EXIT3, 2, 2.4, 1.6, 6);
    belt(EXIT3, 3, 2.4, 1.6, 7);
    // Exit 3 forecourt island: kerb, soil, dense shrubs and young trees
    const isl = EXIT3_CANOPY;
    prismWalls(B.granite, isl, GROUND - 0.02, 0.3, 2.4, 2.4);
    cap(B.greenwall, offsetRing(isl, -0.2), 0.3, true, 2);
    const [cx, cz] = centroid(isl);
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [x, z] of isl) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    const inIsl = (x: number, z: number) => {
      let c = false;
      for (let i = 0, j = isl.length - 1; i < isl.length; j = i++) {
        const [xi, zi] = isl[i], [xj, zj] = isl[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
      }
      return c;
    };
    const inner = offsetRing(isl, -0.6);
    for (let x = minx; x < maxx; x += 0.75)
      for (let z = minz; z < maxz; z += 0.75) {
        if (!inIsl(x, z)) continue;
        let edge = Infinity;
        for (let i = 0; i < inner.length; i++) {
          const a = inner[i], c = inner[(i + 1) % inner.length];
          const dx = c[0] - a[0], dz = c[1] - a[1], l2 = dx * dx + dz * dz;
          const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
          edge = Math.min(edge, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
        }
        if (edge < 0.3) continue;
        const k = x * 1.9 + z * 2.7;
        exit1Shrubs.push(shrubClump(x, 0.3, z, 0.5, 0.7 + (Math.sin(k) * 0.5 + 0.5) * 0.6, k, Math.sin(k * 1.3) > 0.7));
      }
    for (const [f, g] of [[0.0, 0.0], [0.45, 0.2], [-0.4, -0.25], [0.2, -0.45], [-0.2, 0.4]]) {
      const x = cx + (maxx - minx) * 0.4 * f, z = cz + (maxz - minz) * 0.4 * g;
      if (inIsl(x, z)) tree(x, z, 0.7);
    }
    opts.collide(isl, 'landmarks:bed'); // kerbed shrub island: cars drive through (src/game/props)
  }
  if (exit1Shrubs.length) {
    const sm = new THREE.Mesh(mergeShrubs(exit1Shrubs, false)!, leafCardMaterial('/textures/foliage/shrub_atlas.png'));
    exit1Shrubs.forEach((g) => g.dispose());
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.name = 'exit1Shrubs';
    scene.add(sm);
  }

  // Palms: shared modelled palm (foliage.ts) – ringed curved trunk, crownshaft, arching fronds
  const civicPalms: [number, number, number][] = [];
  const palm = (x: number, z: number, h: number) => {
    if (surveyCovers(x, z)) return;
    civicPalms.push([x, z, (h + 0.2) / 5.3]);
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
  addPalms(scene, civicPalms, 0.12, 'civicPalms');
  const ixora: THREE.BufferGeometry[] = [];
  // Jinrikisha Station: low clipped shrub beds with pink flowers along both street fronts, in a
  // granite kerb, between the palms
  for (const ei of [6, 2]) {
    const a0 = JINRIKISHA[ei], a1 = JINRIKISHA[(ei + 1) % JINRIKISHA.length];
    const n = edgeNormal(JINRIKISHA, ei);
    const L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
    const P = (d: number, off: number): [number, number] => [a0[0] + ((a1[0] - a0[0]) * d) / L + n[0] * off, a0[1] + ((a1[1] - a0[1]) * d) / L + n[1] * off];
    const bedR: Ring = [P(3, 1.0), P(L - 2, 1.0), P(L - 2, 3.8), P(3, 3.8)];
    // red clay-tile walkway along the arcade
    cap(B.terracotta, [P(0, 0.05), P(L, 0.05), P(L, 1.0), P(0, 1.0)], 0.16, true, 1);
    // green steel railing along the outer edge of the bed
    {
      const [x0, z0] = P(3, 4.0), [x1, z1] = P(L - 2, 4.0);
      for (const yy of [0.55, 1.0]) beam(B.link, x0, z0, x1, z1, 0.05, 0.05, yy);
      const cnt = Math.round((L - 5) / 1.8);
      for (let q = 0; q <= cnt; q++) {
        const t = q / cnt;
        cyl(B.link, 0.03, 0.03, 1.0, x0 + (x1 - x0) * t, 0.5 + GROUND / 2, z0 + (z1 - z0) * t, 6);
      }
    }
    // low granite kerb, then loose flowering ixora clumps spilling over it (foliage.ts sprays)
    prismWalls(B.granite, bedR, GROUND - 0.02, 0.3, 2.4, 2.4);
    for (let d = 3.4; d < L - 2.3; d += 0.75)
      for (let off = 1.35; off < 3.6; off += 0.55) {
        const [x, z] = P(d + ((off * 13) % 0.4), off);
        const k = x * 2.7 + z * 1.9;
        ixora.push(shrubClump(x, 0.28, z, 0.65 + (Math.sin(k) * 0.5 + 0.5) * 0.25, 0.95 + (Math.cos(k * 1.7) * 0.5 + 0.5) * 0.4, k, Math.sin(k * 3.1) > -0.6));
      }
  }
  if (ixora.length) {
    const im = new THREE.Mesh(mergeShrubs(ixora, false)!, leafCardMaterial('/textures/foliage/shrub_atlas.png'));
    ixora.forEach((g) => g.dispose());
    im.castShadow = true;
    im.receiveShadow = true;
    im.name = 'jinrikishaIxora';
    root.add(im);
  }
  // Jinrikisha: footpath band round the building (concrete slabs, granite kerb), yellow tactile
  // strip at the apex crossing, a heritage lamp post on the corner
  {
    const r = JINRIKISHA;
    const outer = offsetRing(r, 5.6);
    const sh = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
    sh.holes.push(new THREE.Path(r.map(([x, z]) => new THREE.Vector2(x, -z))));
    const g = new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.152, 0);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.0, uv.getY(i) / 2.0);
    B.cPave.add(g);
    prismWalls(B.granite, outer, 0, 0.152, 2.4, 2.4);
    const tip = r[5];
    const [ccx, ccz] = centroid(r);
    const dl = Math.hypot(tip[0] - ccx, tip[1] - ccz);
    const ex = (tip[0] - ccx) / dl, ez = (tip[1] - ccz) / dl;
    const cx = tip[0] + ex * 4.6, cz = tip[1] + ez * 4.6;
    box(B.cTactile, 3.0, 0.01, 0.6, cx, 0.158, cz, Math.atan2(-ex, -ez));
    // lamp post: tapered green-black pole, swan-neck arm, lantern head
    const lx = tip[0] + ex * 4.0 - ez * 3.2, lz = tip[1] + ez * 4.0 + ex * 3.2;
    cyl(B.steel, 0.07, 0.12, 6.2, lx, 3.25, lz, 10);
    cyl(B.steel, 0.16, 0.18, 0.6, lx, 0.45, lz, 10);
    beam(B.steel, lx, lz, lx + ex * 0.9, lz + ez * 0.9, 0.06, 0.06, 6.2);
    cyl(B.steel, 0.18, 0.1, 0.35, lx + ex * 0.9, 5.95, lz + ez * 0.9, 8);
    cyl(B.cLight, 0.13, 0.13, 0.25, lx + ex * 0.9, 5.72, lz + ez * 0.9, 8);
    opts.collide([[lx - 0.2, lz - 0.2], [lx + 0.2, lz - 0.2], [lx + 0.2, lz + 0.2], [lx - 0.2, lz + 0.2]]);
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
  // Maxwell Chambers frontage beds: ferns and dense ground cover along the foot of the walls and
  // round the verge trees, as on Street View
  {
    const under: THREE.BufferGeometry[] = [];
    for (const ei of [3, 7, 8]) {
      const r = MAXWELL_CHAMBERS;
      const a0 = r[ei], a1 = r[(ei + 1) % r.length];
      const n = edgeNormal(r, ei);
      const L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
      for (let d = 1.5; d < L - 1.5; d += 1.1) {
        const t = d / L;
        for (const off of [1.0, 1.8]) {
          const x = a0[0] + (a1[0] - a0[0]) * t + n[0] * off, z = a0[1] + (a1[1] - a0[1]) * t + n[1] * off;
          const k = x * 1.7 + z * 2.3;
          under.push(shrubClump(x, GROUND, z, 0.7, 0.55 + (Math.sin(k) * 0.5 + 0.5) * 0.45, k, false));
        }
      }
      for (let d = 6; d < L - 4; d += 14) {
        const t = d / L;
        for (let q = 0; q < 5; q++) {
          const an = q * 1.26 + d;
          const x = a0[0] + (a1[0] - a0[0]) * t + n[0] * 5.5 + Math.cos(an) * 1.3, z = a0[1] + (a1[1] - a0[1]) * t + n[1] * 5.5 + Math.sin(an) * 1.3;
          under.push(shrubClump(x, GROUND, z, 0.6, 0.5 + (q % 3) * 0.15, x + z * 3, false));
        }
      }
    }
    const um = new THREE.Mesh(mergeShrubs(under, false)!, leafCardMaterial('/textures/foliage/shrub_atlas.png'));
    under.forEach((g) => g.dispose());
    um.castShadow = true;
    um.receiveShadow = true;
    um.name = 'chambersUnderstorey';
    scene.add(um);
  }

  // Masjid Al-Abrar (Telok Ayer St): cream two-storey facade. Ground floor an arcade of round
  // arches on square piers, upper storey with small arched windows under a pierced balustrade,
  // two slender white minarets with onion caps at the front corners, clay hip roof behind.
  {
    const r = AL_ABRAR;
    footprints.push(r);
    opts.collide(r);
    const H = 8.2, F1 = 4.2;
    const arc = { wall: B.cCream, tm: 2, reveal: B.cCreamShade, depth: 1.6, pane: B.cVoid, frame: B.cRender, frameW: 0.14, frameOut: 0.04 };
    const up = { wall: B.cCream, tm: 2, reveal: B.cCreamShade, depth: 0.25, pane: B.cSashArch, frame: B.cRender, frameW: 0.12, frameOut: 0.04, sill: B.cRender };
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const front = i === 3;
      facade(a, c, n, 0.3, F1, front ? bays(L, 2.9, 2.2, 0.32, 3.6, 'arch', 1.4) : bays(L, 3.5, 1.1, 1.0, 3.0, 'arch', 1.0), front ? arc : up);
      facade(a, c, n, F1, H, bays(L, front ? 2.9 : 3.5, 0.9, F1 + 0.9, F1 + 2.7, 'arch', 1.4), up);
    }
    prismWalls(B.cCreamShade, offsetRing(r, 0.05), GROUND - 0.02, 0.3, 2, 2);
    band(B.cRender, r, F1 - 0.15, 0.3, 0.12, 2);
    band(B.cRender, r, H - 0.3, 0.3, 0.2, 2);
    // pierced balustrade parapet with solid posts
    {
      const pr = offsetRing(r, 0.05);
      prismWalls(B.cBalu, pr, H, H + 0.9, 1.6, 0.9);
      band(B.cRender, r, H + 0.9, 0.15, 0.12, 2);
      for (let i = 0; i < pr.length; i++) {
        const a = pr[i], c = pr[(i + 1) % pr.length];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        for (let d = 0; d <= L; d += 2.9) {
          const t = d / L;
          box(B.cRender, 0.3, 1.05, 0.3, a[0] + (c[0] - a[0]) * t, H + 0.52, a[1] + (c[1] - a[1]) * t, 0);
        }
      }
    }
    // free-standing colonnade of round white columns in front of the arcade, lintel above
    {
      const a = r[3], c = r[0];
      const n = edgeNormal(r, 3);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const nb = Math.max(1, Math.floor((L - 2.8) / 2.9)), pitch = (L - 2.8) / nb;
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      const P = (u: number, off: number): [number, number] => [a[0] + ((c[0] - a[0]) * u) / L + n[0] * off, a[1] + ((c[1] - a[1]) * u) / L + n[1] * off];
      for (let k = 0; k <= nb; k++) {
        const [x, z] = P(1.4 + pitch * k, 0.75);
        box(B.cRender, 0.6, 0.5, 0.6, x, 0.25 + GROUND, z, rot);
        cyl(B.cRender, 0.2, 0.24, F1 - 0.9, x, (F1 - 0.4 + 0.5) / 2, z, 14);
        box(B.cRender, 0.55, 0.3, 0.55, x, F1 - 0.3, z, rot);
        opts.collide([[x - 0.35, z - 0.35], [x + 0.35, z - 0.35], [x + 0.35, z + 0.35], [x - 0.35, z + 0.35]]);
      }
      const [x0, z0] = P(1.1, 0.75), [x1, z1] = P(L - 1.1, 0.75);
      beam(B.cRender, x0, z0, x1, z1, 0.7, 0.45, F1);
      beam(B.cRender, x0, z0, x1, z1, 0.85, 0.12, F1 + 0.26);
      // name plaques on the lintel: Arabic and English
      const plaque = (txt: string, u: number, arabic: boolean) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.42), new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(512, 68, (g) => {
          g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 512, 68);
          g.strokeStyle = '#b89a5a'; g.lineWidth = 4; g.strokeRect(3, 3, 506, 62);
          g.fillStyle = '#5b4a2a'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.font = arabic ? 'bold 40px "Geeza Pro", "Noto Naskh Arabic", serif' : 'bold 38px Georgia, serif';
          g.fillText(txt, 256, 36);
        }) }));
        const [x, z] = P(u, 0.75 + 0.36);
        m.position.set(x, F1, z);
        m.rotation.y = Math.atan2(n[0], n[1]);
        extras.push(m);
      };
      plaque('\u0645\u0633\u062c\u062f \u0627\u0644\u0623\u0628\u0631\u0627\u0631', L * 0.28, true);
      plaque('AL-ABRAR MOSQUE', L * 0.72, false);
    }
    hipRoof(B.tiles, offsetRing(r, -0.9), H + 0.2, 3.0, 1.8);
    for (const p of [r[3], r[0]]) {
      const [cx, cz] = centroid(r);
      const dl = Math.hypot(cx - p[0], cz - p[1]);
      const x = p[0] + ((cx - p[0]) / dl) * 0.5, z = p[1] + ((cz - p[1]) / dl) * 0.5;
      cyl(B.cRender, 0.75, 0.75, 1.2, x, 0.6, z, 8);
      cyl(B.cRender, 0.5, 0.58, 11.5, x, 6.95, z, 8);
      for (const yy of [4.1, 8.3, 11.0]) cyl(B.cRender, 0.72, 0.62, 0.3, x, yy, z, 8);
      // small gallery with arched openings near the top
      cyl(B.cVoid, 0.42, 0.42, 1.4, x, 12.0, z, 8);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        cyl(B.cRender, 0.06, 0.06, 1.4, x + Math.cos(a) * 0.5, 12.0, z + Math.sin(a) * 0.5, 5);
      }
      cyl(B.cRender, 0.62, 0.62, 0.22, x, 12.8, z, 10);
      const d = new THREE.SphereGeometry(0.55, 14, 10);
      d.scale(1, 1.35, 1);
      d.translate(x, 13.45, z);
      B.cRender.add(d);
      cyl(B.gold, 0.03, 0.05, 1.0, x, 14.5, z, 6);
      const s = new THREE.SphereGeometry(0.08, 8, 6);
      s.translate(x, 14.25, z);
      B.gold.add(s);
    }
  }

  // Nagore Dargah (Telok Ayer St), matched to Street View (Telok Ayer / Boon Tat St): bright white
  // render with salmon-peach trim. Ground floor an arcade of round arches with brown timber doors
  // and fanlights between white pilasters; above the cornice a tall pierced parapet of three rows of
  // tiny "doll's house" openings, crowned by a row of sawtooth gables with little domed finials.
  // Slim tiered minarets at the corners, only modestly taller than the facade.
  {
    const r = NAGORE;
    footprints.push(r);
    opts.collide(r);
    const F1 = 4.7, PT = 7.15; // cornice, top of the pierced parapet
    const arc = { wall: B.cRender, tm: 2, reveal: B.cRenderShade, depth: 0.35, pane: B.cNagDoor, frame: B.cNagTrim, frameW: 0.12, frameOut: 0.04 };
    const pierce = { wall: B.cRender, tm: 2, reveal: B.cNagTrimShade, depth: 0.12, pane: B.cVoid };
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      facade(a, c, n, 0.3, F1, bays(L, 2.7, 1.6, 0.32, 3.9, 'arch', 1.3), arc);
      // white pilasters with peach capitals between the arches
      const nb = Math.max(1, Math.floor((L - 2.6) / 2.7)), pitch = (L - 2.6) / nb;
      for (let k = 0; k <= nb; k++) {
        const t = (1.3 + pitch * k) / L;
        const x = a[0] + (c[0] - a[0]) * t + n[0] * 0.1, z = a[1] + (c[1] - a[1]) * t + n[1] * 0.1;
        box(B.cRender, 0.36, F1 - 0.3, 0.18, x, 0.3 + (F1 - 0.3) / 2, z, rot);
        box(B.cNagTrim, 0.46, 0.2, 0.26, x, F1 - 0.35, z, rot);
      }
      // impost blocks at the arch springing line on every pilaster
      for (let k = 0; k <= nb; k++) {
        const t = (1.3 + pitch * k) / L;
        box(B.cNagTrim, 0.5, 0.12, 0.24, a[0] + (c[0] - a[0]) * t + n[0] * 0.12, 3.1, a[1] + (c[1] - a[1]) * t + n[1] * 0.12, rot);
      }
      // pierced parapet: two tight rows of tiny arched openings with peach banding between
      const holes: Hole[] = [];
      for (const [v0, v1] of [[F1 + 0.45, F1 + 1.1], [F1 + 1.4, F1 + 2.05]]) holes.push(...bays(L, 0.42, 0.22, v0, v1, 'arch', 0.3));
      facade(a, c, n, F1, PT, holes, pierce);
      // crest of small triangular pediments (~0.9 m), each pierced by a tiny round window, with a
      // little domed finial at every apex and every valley
      const f = wallFrame(a, c, n);
      const cnt = Math.max(1, Math.round(L / 0.9)), gw = L / cnt;
      for (let k = 0; k < cnt; k++) {
        const u0 = k * gw, u1 = u0 + gw, um = (u0 + u1) / 2;
        const tri = [new THREE.Vector2(u0, PT), new THREE.Vector2(u1, PT), new THREE.Vector2(um, PT + 0.62)];
        const hole: THREE.Vector2[] = [];
        for (let q = 0; q < 10; q++) { const an = -(q / 10) * Math.PI * 2; hole.push(new THREE.Vector2(um + Math.cos(an) * 0.08, PT + 0.24 + Math.sin(an) * 0.08)); }
        wallShape(B.cRender, f, tri, [hole], 0.02, 2);
        wallShape(B.cVoid, f, [new THREE.Vector2(um - 0.12, PT + 0.12), new THREE.Vector2(um + 0.12, PT + 0.12), new THREE.Vector2(um + 0.12, PT + 0.36), new THREE.Vector2(um - 0.12, PT + 0.36)], [], -0.06, 1);
        extrudeSides(B.cNagTrim, f, tri, -0.12, 0.05, false, 2);
        for (const [u, v, sc] of [[um, PT + 0.62, 1], [u1, PT, 0.8]] as const) {
          if (u >= L - 0.01 && v === PT) continue;
          const P = wp(f, u, v, 0.0);
          cyl(B.cRender, 0.05 * sc, 0.06 * sc, 0.16 * sc, P.x, v + 0.08 * sc, P.z, 6);
          const d = new THREE.SphereGeometry(0.085 * sc, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
          d.scale(1, 1.6, 1);
          d.translate(P.x, v + 0.16 * sc, P.z);
          B.cNagTrim.add(d);
        }
      }
    }
    prismWalls(B.cNagTrimShade, offsetRing(r, 0.05), GROUND - 0.02, 0.3, 2, 2);
    band(B.cNagTrim, r, F1 - 0.1, 0.22, 0.14, 2);
    band(B.cRender, r, F1 + 0.12, 0.14, 0.2, 2);
    band(B.cNagTrim, r, F1 + 1.2, 0.12, 0.06, 2);
    band(B.cNagTrim, r, F1 + 2.15, 0.1, 0.06, 2);
    band(B.cNagTrim, r, PT - 0.12, 0.12, 0.1, 2);
    cap(B.cRender, offsetRing(r, -0.2), PT - 0.2, true, 2);
    // corner minarets: slim, square, tiered, white with peach bands, domed and finialled
    const nrot = Math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0]);
    tierTower(r[0][0], r[0][1], nrot, { w: 2.0, tiers: 12, baseH: F1, tierH: 0.82, wall: B.cRender, shade: B.cRenderShade, trim: B.cNagTrim, shrink: 0.965, plainBase: true });
    tierTower(r[2][0], r[2][1], nrot, { w: 2.0, tiers: 12, baseH: F1, tierH: 0.82, wall: B.cRender, shade: B.cRenderShade, trim: B.cNagTrim, shrink: 0.965, plainBase: true });
    // peach string courses up the plain lower shafts, as on the real minarets
    for (const [k, hw] of [[0, 1.0], [2, 1.0], [3, 0.65], [4, 0.65]] as const) {
      const sq: Ring = [];
      for (let q = 0; q < 4; q++) { const a = nrot + (q / 4) * Math.PI * 2 + Math.PI / 4; sq.push([r[k][0] + Math.cos(a) * hw * Math.SQRT2, r[k][1] + Math.sin(a) * hw * Math.SQRT2]); }
      for (let y = 1.0; y < F1 - 0.4; y += 1.05) band(B.cNagTrim, sq, y, 0.1, 0.05, 2);
    }
    tierTower(r[3][0], r[3][1], nrot, { w: 1.3, tiers: 7, baseH: F1, tierH: 0.75, wall: B.cRender, shade: B.cRenderShade, trim: B.cNagTrim, shrink: 0.92, plainBase: true });
    tierTower(r[4][0], r[4][1], nrot, { w: 1.3, tiers: 7, baseH: F1, tierH: 0.75, wall: B.cRender, shade: B.cRenderShade, trim: B.cNagTrim, shrink: 0.92, plainBase: true });
  }

  // Chinatown MRT Exit A (Pagoda St, New Bridge Rd end), as on Street View V135: an escalator well
  // in the street behind a brown granite parapet with glass balustrade, under a long glass barrel
  // vault on white tubular columns
  {
    const O: [number, number] = [70.77, 297.19], u: [number, number] = [0.853, 0.523], n: [number, number] = [-0.523, 0.853];
    const P = (a: number, o: number): [number, number] => [O[0] + u[0] * a + n[0] * o, O[1] + u[1] * a + n[1] * o];
    const rot = -Math.atan2(u[1], u[0]);
    const a0 = 9, a1 = 29, w0 = 1.1, w1 = 4.5;
    const well: Ring = [P(a0, w0), P(a1, w0), P(a1, w1), P(a0, w1)];
    opts.collide(well);
    {
      const [p0, p1, p2, p3] = well;
      const nUp = new THREE.Vector3(0, 1, 0);
      quad(B.wellFloor, [new THREE.Vector3(p0[0], 0.21, p0[1]), new THREE.Vector3(p1[0], 0.21, p1[1]), new THREE.Vector3(p2[0], 0.21, p2[1]), new THREE.Vector3(p3[0], 0.21, p3[1])], [[0, 1], [0, 0], [1, 0], [1, 1]], nUp);
    }
    // parapet on three sides (the top landing end at a1 stays open), glass balustrade and rail
    const sides: [number, number, number, number][] = [[a0, w0 - 0.2, a1, w0 - 0.2], [a0, w1 + 0.2, a1, w1 + 0.2], [a0 - 0.2, w0 - 0.4, a0 - 0.2, w1 + 0.4]];
    for (const [sa, so, ea, eo] of sides) {
      const p = P(sa, so), q = P(ea, eo);
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const r2 = -Math.atan2(q[1] - p[1], q[0] - p[0]);
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      box(B.graniteBrown, L, 1.0, 0.4, mx, 0.5, mz, r2, 1);
      box(B.cGlass, L, 0.5, 0.03, mx, 1.25, mz, r2);
      box(B.steel, L, 0.05, 0.08, mx, 1.52, mz, r2);
    }
    // top landing: steel comb plates and the escalator handrails curving down into the well
    for (const o of [0, 1, 2].map((k) => w0 + ((k + 0.5) * (w1 - w0)) / 3)) {
      const [x, z] = P(a1 - 0.6, o);
      box(B.steel, 1.2, 0.04, 0.95, x, 0.23, z, rot);
      for (const side of [-0.52, 0.52]) {
        const [hx, hz] = P(a1 - 2.6, o + side);
        const g = new THREE.BoxGeometry(4.0, 0.9, 0.03);
        g.translate(0, 0.45, 0);
        g.rotateZ(-0.52);
        g.rotateY(rot);
        g.translate(hx, 0.2, hz);
        B.cGlass.add(g);
        const hr = new THREE.BoxGeometry(4.0, 0.07, 0.09);
        hr.translate(0, 0.93, 0);
        hr.rotateZ(-0.52);
        hr.rotateY(rot);
        hr.translate(hx, 0.2, hz);
        B.cMetalDark.add(hr);
      }
    }
    // glass barrel vault on white tubular columns
    const c0 = 5, c1 = 41, oL = -3.9, oR = 5.4, yE = 5.0, yC = 6.3;
    const half = (oR - oL) / 2, mid = (oL + oR) / 2, sag = yC - yE;
    const R = (half * half + sag * sag) / (2 * sag), th0 = Math.asin(half / R), yc = yC - R;
    const arc = (k: number, N: number) => { const t = -th0 + (2 * th0 * k) / N; return [mid + R * Math.sin(t), yc + R * Math.cos(t), t] as const; };
    const N = 10;
    for (let k = 0; k < N; k++) {
      const [o0, y0, t0] = arc(k, N), [o1, y1, t1] = arc(k + 1, N);
      const tm = (t0 + t1) / 2;
      const nrm = new THREE.Vector3(n[0] * Math.sin(tm), Math.cos(tm), n[1] * Math.sin(tm));
      const A0 = P(c0, o0), A1 = P(c1, o0), B0 = P(c0, o1), B1 = P(c1, o1);
      quad(B.cGlass, [new THREE.Vector3(A0[0], y0, A0[1]), new THREE.Vector3(A1[0], y0, A1[1]), new THREE.Vector3(B1[0], y1, B1[1]), new THREE.Vector3(B0[0], y1, B0[1])], [[0, 0], [1, 0], [1, 1], [0, 1]], nrm);
    }
    for (let a = c0; a <= c1 + 0.01; a += 3) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 12; k++) { const [o, y] = arc(k, 12); const q = P(a, o); pts.push(new THREE.Vector3(q[0], y, q[1])); }
      B.white.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.07, 6));
    }
    for (const o of [oL, mid, oR]) {
      const y = o === mid ? yC : yE;
      const p = P(c0, o), q = P(c1, o);
      beam(B.white, p[0], p[1], q[0], q[1], 0.25, 0.3, y);
    }
    for (let a = c0; a <= c1 + 0.01; a += 6) {
      for (const o of [oL + 0.2, oR - 0.2]) {
        const [x, z] = P(a, o);
        cyl(B.white, 0.2, 0.22, yE - 0.12, x, (yE + 0.12) / 2, z, 12);
        opts.collide([[x - 0.3, z - 0.3], [x + 0.3, z - 0.3], [x + 0.3, z + 0.3], [x - 0.3, z + 0.3]]);
        // short raking struts up to the vault edge
        const [sx, sz] = P(a, o + (o < mid ? 0.9 : -0.9));
        B.white.add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x, yE - 1.4, z), new THREE.Vector3(sx, yE, sz)), 1, 0.06, 6));
      }
    }
  }

  // Covered pedestrian overhead bridge over New Bridge Rd and Eu Tong Sen St (OSM 1174586416; Street
  // View V129 is taken from its deck): orange steel frame, green horizontal-louvre side screens, white
  // soffit under a metal roof, railings with bougainvillea planters, steel piers, stair flights
  {
    const P0: [number, number] = [203.6, 228.2], P1: [number, number] = [246.1, 262.8];
    const Lb = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
    const u: [number, number] = [(P1[0] - P0[0]) / Lb, (P1[1] - P0[1]) / Lb], n: [number, number] = [-u[1], u[0]];
    const P = (a: number, o: number): [number, number] => [P0[0] + u[0] * a + n[0] * o, P0[1] + u[1] * a + n[1] * o];
    const rot = -Math.atan2(u[1], u[0]);
    const D = 6.0, hw = 1.7; // deck level, half width
    const [mx, mz] = P(Lb / 2, 0);
    // deck: steel box girders either side, concrete slab
    box(B.cConcrete, Lb, 0.25, hw * 2, mx, D - 0.12, mz, rot, 2);
    for (const o of [-hw, hw]) {
      const [gx, gz] = P(Lb / 2, o);
      box(B.bridgeOrange, Lb, 0.7, 0.3, gx, D - 0.45, gz, rot, 2);
    }
    // portal frames every 3 m: posts, roof beam, louvred screens between them
    for (let a = 0; a <= Lb + 0.01; a += Lb / Math.round(Lb / 3)) {
      for (const o of [-hw, hw]) {
        const [px, pz] = P(a, o);
        box(B.bridgeOrange, 0.16, 3.1, 0.16, px, D + 1.55, pz, rot);
      }
      const [bx, bz] = P(a, 0);
      box(B.bridgeOrange, 0.14, 0.22, hw * 2 + 0.6, bx, D + 3.15, bz, rot);
    }
    for (const o of [-hw - 0.05, hw + 0.05]) {
      for (let k = 0; k < 7; k++) {
        const [lx, lz] = P(Lb / 2, o);
        const g = new THREE.BoxGeometry(Lb, 0.24, 0.02);
        g.rotateX(o < 0 ? -0.3 : 0.3);
        g.rotateY(rot);
        g.translate(lx, D + 1.55 + k * 0.21, lz);
        B.louvreGreen.add(g);
      }
      const [rx, rz] = P(Lb / 2, o);
      box(B.steel, Lb, 0.05, 0.05, rx, D + 1.05, rz, rot);
      box(B.steel, Lb, 0.04, 0.04, rx, D + 0.55, rz, rot);
    }
    // roof: white soffit, shallow metal roof with orange fascia
    const roofR: Ring = [P(-0.3, -hw - 0.35), P(Lb + 0.3, -hw - 0.35), P(Lb + 0.3, hw + 0.35), P(-0.3, hw + 0.35)];
    cap(B.white, roofR, D + 3.05, false, 2);
    cap(B.roof, roofR, D + 3.3, true, 4);
    prismWalls(B.bridgeOrange, roofR, D + 3.05, D + 3.32, 2, 2);
    // piers: pairs of round steel columns on the verges and the median, with a cross-head
    for (const a of [3.5, 26, 48.5]) {
      for (const o of [-1.1, 1.1]) {
        const [px, pz] = P(a, o);
        cyl(B.bridgeOrange, 0.28, 0.3, D - 0.8, px, (D - 0.8) / 2, pz, 12);
        opts.collide([[px - 0.4, pz - 0.4], [px + 0.4, pz - 0.4], [px + 0.4, pz + 0.4], [px - 0.4, pz + 0.4]]);
      }
      const [cx, cz] = P(a, 0);
      box(B.bridgeOrange, 0.6, 0.6, hw * 2 + 0.4, cx, D - 1.0, cz, rot);
    }
    // stair flights: down the OSM footway at the Smith St end, straight on at the Park Crescent end
    const stair = (A: [number, number], Bq: [number, number]) => {
      const L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
      const sx = (Bq[0] - A[0]) / L, sz = (Bq[1] - A[1]) / L;
      const r2 = -Math.atan2(sz, sx);
      const steps = Math.round(D / 0.16);
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps, y = D - (k + 1) * (D / steps);
        box(B.cConcrete, L / steps + 0.02, 0.16, 2.4, A[0] + sx * L * t, y + 0.08, A[1] + sz * L * t, r2);
      }
      // stringers, handrails, a roof over the flight
      for (const o of [-1.25, 1.25]) {
        const ox = -sz * o, oz = sx * o;
        const g = new THREE.BoxGeometry(L, 0.4, 0.12);
        g.rotateZ(-Math.atan2(D, L));
        g.rotateY(r2);
        g.translate((A[0] + Bq[0]) / 2 + ox, D / 2 - 0.1, (A[1] + Bq[1]) / 2 + oz);
        B.bridgeOrange.add(g);
        const h = new THREE.BoxGeometry(L, 0.05, 0.05);
        h.rotateZ(-Math.atan2(D, L));
        h.rotateY(r2);
        h.translate((A[0] + Bq[0]) / 2 + ox, D / 2 + 0.95, (A[1] + Bq[1]) / 2 + oz);
        B.steel.add(h);
      }
      for (const t of [0.15, 0.55, 0.95]) {
        for (const o of [-1.25, 1.25]) {
          const x = A[0] + sx * L * t - sz * o, z = A[1] + sz * L * t + sx * o;
          const y0 = D * (1 - t);
          cyl(B.bridgeOrange, 0.09, 0.09, y0 + 3.0, x, (y0 + 3.0) / 2, z, 8);
        }
      }
      const rr: Ring = [[A[0] - sz * 1.6, A[1] + sx * 1.6], [Bq[0] - sz * 1.6, Bq[1] + sx * 1.6], [Bq[0] + sz * 1.6, Bq[1] - sx * 1.6], [A[0] + sz * 1.6, A[1] - sx * 1.6]];
      const g = new THREE.BufferGeometry();
      // sloping roof over the flight: a tilted plane following the stair
      const pts = rr.map((p, i) => new THREE.Vector3(p[0], (i === 0 || i === 3 ? D : 0.4) + 3.1, p[1]));
      quad(B.roof, pts, [[0, 0], [1, 0], [1, 1], [0, 1]], new THREE.Vector3(0, 1, 0));
      quad(B.white, pts.map((p) => p.clone().setY(p.y - 0.05)), [[0, 0], [1, 0], [1, 1], [0, 1]], new THREE.Vector3(0, -1, 0));
      g.dispose();
      opts.collide([[A[0] + sx * L * 0.35 - sz * 1.3, A[1] + sz * L * 0.35 + sx * 1.3], [Bq[0] - sz * 1.3, Bq[1] + sx * 1.3], [Bq[0] + sz * 1.3, Bq[1] - sx * 1.3], [A[0] + sx * L * 0.35 + sz * 1.3, A[1] + sz * L * 0.35 - sx * 1.3]]);
    };
    stair(P0, [188.9, 219.0]);
    stair(P1, P(Lb + 13, 0));
    // bougainvillea in planter troughs hung outside both railings
    const flowers: THREE.BufferGeometry[] = [];
    for (const o of [-hw - 0.45, hw + 0.45]) {
      const [tx, tz] = P(Lb / 2, o);
      box(B.cConcrete, Lb - 1, 0.4, 0.5, tx, D + 0.15, tz, rot);
      for (let a = 1.2; a < Lb - 1; a += 1.1) {
        const [fx, fz] = P(a, o);
        flowers.push(shrubClump(fx, D + 0.3, fz, 0.55, 0.7 + ((a * 7) % 3) * 0.15, a * 3.1 + o, true));
      }
    }
    const fm = new THREE.Mesh(mergeShrubs(flowers, false)!, leafCardMaterial('/textures/foliage/shrub_atlas.png'));
    flowers.forEach((g) => g.dispose());
    fm.castShadow = true;
    fm.name = 'footbridgeFlowers';
    scene.add(fm);
  }

  // Tokio Marine Centre base (Street View V094): the tower is carried on massive raking grey concrete
  // columns round its edge over an open granite plaza, with a dark glazed lobby set well back
  {
    const r = TOKIO_MARINE;
    const TOP = 8.6; // the kept tower tiles start at 8 m
    cap(B.granite, r, GROUND + 0.012, true, 2.4);
    const lobby = offsetRing(r, -6.5);
    opts.collide(lobby);
    for (let i = 0; i < lobby.length; i++) {
      const a = lobby[i], c = lobby[(i + 1) % lobby.length];
      const n = edgeNormal(lobby, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      wall(B.cVoid, [a[0] - n[0] * 0.3, a[1] - n[1] * 0.3], [c[0] - n[0] * 0.3, c[1] - n[1] * 0.3], GROUND, TOP, n, 1, 1);
      wall(B.cGlass, a, c, GROUND, TOP, n, 1.5, 4);
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      const k = Math.max(1, Math.round(L / 1.8));
      for (let q = 0; q <= k; q++) {
        const t = q / k;
        box(B.cMetalDark, 0.08, TOP - GROUND, 0.16, a[0] + (c[0] - a[0]) * t + n[0] * 0.05, (TOP + GROUND) / 2, a[1] + (c[1] - a[1]) * t + n[1] * 0.05, rot);
      }
      for (const y of [GROUND + 3.2, GROUND + 3.5]) beam(B.cMetalDark, a[0] + n[0] * 0.06, a[1] + n[1] * 0.06, c[0] + n[0] * 0.06, c[1] + n[1] * 0.06, 0.14, 0.12, y);
    }
    cap(B.cMetalDark, offsetRing(r, -0.3), TOP - 0.05, false, 2);
    // raking columns: tall board-marked concrete piers just outside the glass, every ~5 m, raking
    // gently in alternate directions, carrying the tower
    const colR = offsetRing(r, 0.7);
    const CH = 26;
    for (let i = 0; i < colR.length; i++) {
      const a = colR[i], c = colR[(i + 1) % colR.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      const k = Math.max(1, Math.round(L / 5));
      for (let q = 0; q <= k; q++) {
        if (q === 0 && i > 0) continue; // shared corner
        const t = q / k;
        const x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t;
        const lean = (q % 2 ? 1 : -1) * 0.045;
        const g = new THREE.BoxGeometry(1.25, CH, 1.4);
        g.translate(0, CH / 2, 0);
        g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, lean, 0, 0, 0));
        const uvA = g.attributes.uv as THREE.BufferAttribute;
        for (let k2 = 0; k2 < uvA.count; k2++) uvA.setXY(k2, uvA.getX(k2) * 0.7, uvA.getY(k2) * 13);
        g.rotateY(rot);
        g.translate(x, 0, z);
        B.tmConcrete.add(g);
        opts.collide([[x - 0.9, z - 0.9], [x + 0.9, z - 0.9], [x + 0.9, z + 0.9], [x - 0.9, z + 0.9]]);
      }
    }
  }

  // Tung On Wui Kun (東安會館, 1966), New Bridge Rd (Street View V133): three storeys of grey render,
  // blue-framed ribbon windows on the upper floors over sun-shade ledges, a shop at street level,
  // and the name and date on the parapet
  {
    const r = TUNG_ON;
    footprints.push(r);
    opts.collide(r);
    const H = 12.0, PH = 14.0;
    const fi = 2; // New Bridge Rd frontage: (280.17,135.33) -> (276.19,140.14)
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (i !== fi) { wall(B.tungGrey, a, c, GROUND, i === 0 ? PH : H, n, 2, 2); continue; }
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      facade(a, c, n, GROUND, 4.4, [{ u0: 0.5, u1: L - 0.5, v0: GROUND + 0.05, v1: 3.7, shape: 'rect' }], { wall: B.tungGrey, tm: 2, reveal: B.cRenderShade, depth: 0.3, pane: B.ppcShop });
      const ribbons: Hole[] = [{ u0: 0.45, u1: L - 0.45, v0: 5.3, v1: 7.3, shape: 'rect' }, { u0: 0.45, u1: L - 0.45, v0: 8.6, v1: 10.6, shape: 'rect' }];
      facade(a, c, n, 4.4, H, ribbons, { wall: B.tungGrey, tm: 2, reveal: B.cRenderShade, depth: 0.18, pane: B.cGlass, frame: B.tungBlue, frameW: 0.1, frameOut: 0.03 });
      // blue mullions and a transom across each ribbon
      for (const [v0, v1] of [[5.3, 7.3], [8.6, 10.6]]) {
        const k = Math.max(2, Math.round((L - 0.9) / 0.95));
        for (let q = 1; q < k; q++) {
          const t = (0.45 + ((L - 0.9) * q) / k) / L;
          box(B.tungBlue, 0.07, v1 - v0, 0.08, a[0] + (c[0] - a[0]) * t - n[0] * 0.12, (v0 + v1) / 2, a[1] + (c[1] - a[1]) * t - n[1] * 0.12, rot);
        }
        beam(B.tungBlue, a[0] + (c[0] - a[0]) * (0.45 / L) - n[0] * 0.12, a[1] + (c[1] - a[1]) * (0.45 / L) - n[1] * 0.12, a[0] + (c[0] - a[0]) * ((L - 0.45) / L) - n[0] * 0.12, a[1] + (c[1] - a[1]) * ((L - 0.45) / L) - n[1] * 0.12, 0.08, 0.06, v0 + 0.7);
      }
      // sun-shade ledges over each storey
      for (const y of [4.4, 7.7, 11.0]) {
        const [mx, mz] = [(a[0] + c[0]) / 2 + n[0] * 0.35, (a[1] + c[1]) / 2 + n[1] * 0.35];
        box(B.cRender, L + 0.2, 0.14, 0.7, mx, y, mz, rot);
      }
      // parapet with the name panel
      wall(B.tungGrey, a, c, H, PH, n, 2, 2);
      quad(B.tungName, [new THREE.Vector3(a[0] + n[0] * 0.04, H + 0.15, a[1] + n[1] * 0.04), new THREE.Vector3(c[0] + n[0] * 0.04, H + 0.15, c[1] + n[1] * 0.04), new THREE.Vector3(c[0] + n[0] * 0.04, PH - 0.15, c[1] + n[1] * 0.04), new THREE.Vector3(a[0] + n[0] * 0.04, PH - 0.15, a[1] + n[1] * 0.04)], [[1, 0], [0, 0], [0, 1], [1, 1]], new THREE.Vector3(n[0], 0, n[1]));
    }
    // parapet returns on the side walls near the front, roof
    cap(B.cConcrete, r, H, true, 4);
    band(B.cRenderShade, r, PH - 0.15, 0.15, 0.08, 2);
  }

  // Chinese Weekly Entertainment Club, 76 Club St (Street View V028): beige pebble-dash over a red-brick
  // ground storey, green-glazed tile eaves skirting each floor, a taller corner bay with stacked
  // eaves, the dark-green "NO ENTRY" carriage entrance, and a green-tiled gate pavilion on cream columns
  {
    const r = CLUB76;
    footprints.push(r);
    opts.collide(r);
    const G1 = 3.6, E1 = 6.9, TOP = 10.2;
    const lerp = (a: [number, number], c: [number, number], t: number): [number, number] => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    // upswept ridge end: a short green bar rising outward from (x,y,z) along (dx,dz)
    const tip = (x: number, y: number, z: number, dx: number, dz: number, len = 0.8, rise = 0.55) => {
      const g = new THREE.BoxGeometry(len, 0.2, 0.22);
      g.translate(len / 2, 0, 0);
      g.rotateZ(rise);
      g.rotateY(-Math.atan2(dz, dx));
      g.translate(x, y, z);
      B.clubGreen.add(g);
    };
    // 3D bar from p to q (hip ridges follow the roof slope)
    const seg3 = (p: THREE.Vector3, q: THREE.Vector3, w: number) => {
      const d = q.clone().sub(p);
      const g = new THREE.BoxGeometry(d.length(), w, w);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()));
      g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
      B.clubGreen.add(g);
    };
    // raised ridge round the top of a hipped roof, with upswept tips at the hip ends
    const ridges = (ring: Ring, y: number, inset: number, rise: number) => {
      const top = offsetRing(ring, -inset);
      band(B.clubGreen, top, y + rise, 0.28, 0.06, 2);
      const [cx, cz] = centroid(top);
      for (let i = 0; i < ring.length; i++) {
        const dx = ring[i][0] - cx, dz = ring[i][1] - cz, d = Math.hypot(dx, dz) || 1;
        tip(ring[i][0], y + 0.02, ring[i][1], dx / d, dz / d, 0.45, 0.4);
        seg3(new THREE.Vector3(ring[i][0], y + 0.08, ring[i][1]), new THREE.Vector3(top[i][0], y + rise + 0.08, top[i][1]), 0.17);
      }
    };
    // green-glazed tile skirt along every face at height y
    const skirt = (ring: Ring, y: number, dep: number, drop: number) => {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (L < 2.5) continue;
        const n = edgeNormal(ring, i);
        const u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
        const iA = [a[0] - u[0] * dep, a[1] - u[1] * dep], iC = [c[0] + u[0] * dep, c[1] + u[1] * dep];
        const oA = [iA[0] + n[0] * dep, iA[1] + n[1] * dep], oC = [iC[0] + n[0] * dep, iC[1] + n[1] * dep];
        const sl = Math.hypot(dep, drop), W = L + 2 * dep;
        const pts = [new THREE.Vector3(oA[0], y - drop, oA[1]), new THREE.Vector3(oC[0], y - drop, oC[1]), new THREE.Vector3(iC[0], y, iC[1]), new THREE.Vector3(iA[0], y, iA[1])];
        quad(B.clubTile, pts, [[0, 0], [W / 1.6, 0], [W / 1.6, sl / 1.6], [0, sl / 1.6]], new THREE.Vector3(n[0] * drop, dep, n[1] * drop).normalize());
        quad(B.clubSoffit, pts.map((p) => p.clone().setY(p.y - 0.08)), [[0, 0], [W / 2, 0], [W / 2, sl / 2], [0, sl / 2]], new THREE.Vector3(-n[0] * drop, -dep, -n[1] * drop).normalize());
        beam(B.clubGreen, oA[0], oA[1], oC[0], oC[1], 0.1, 0.24, y - drop - 0.06);
        beam(B.clubGreen, iA[0] + n[0] * 0.1, iA[1] + n[1] * 0.1, iC[0] + n[0] * 0.1, iC[1] + n[1] * 0.1, 0.24, 0.26, y + 0.1);
        // upswept corners of the eave
        tip(oA[0], y - drop + 0.02, oA[1], n[0] - u[0], n[1] - u[1], 0.45, 0.4);
        tip(oC[0], y - drop + 0.02, oC[1], n[0] + u[0], n[1] + u[1], 0.45, 0.4);
      }
    };
    // white-framed casements with white timber shutters folded back
    const windows = (a: [number, number], c: [number, number], n: [number, number], y0: number, y1: number, holes: Hole[]) => {
      facade(a, c, n, y0, y1, holes, { wall: B.clubRender, tm: 2, reveal: B.cRenderShade, depth: 0.18, pane: B.cSashDark, frame: B.white, frameW: 0.07, frameOut: 0.03 });
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      holes.forEach((h, hi) => {
        // Street View: casements carry Chinese lattice fretwork, full panels on some, transoms on others
        if (h.u0 < 0.3 || h.u1 > L - 0.3) return;
        const f0 = lerp(a, c, h.u0 / L), f1 = lerp(a, c, h.u1 / L);
        const fy0 = hi % 3 === 1 ? h.v0 + 0.05 : h.v1 - (h.v1 - h.v0) * 0.36;
        const o = 0.05;
        const fw = Math.max(1, Math.round((h.u1 - h.u0) / 0.6));
        quad(B.clubFret, [new THREE.Vector3(f0[0] + n[0] * o, fy0, f0[1] + n[1] * o), new THREE.Vector3(f1[0] + n[0] * o, fy0, f1[1] + n[1] * o), new THREE.Vector3(f1[0] + n[0] * o, h.v1 - 0.03, f1[1] + n[1] * o), new THREE.Vector3(f0[0] + n[0] * o, h.v1 - 0.03, f0[1] + n[1] * o)], [[0, 0], [fw, 0], [fw, Math.max(1, Math.round((h.v1 - 0.03 - fy0) / 0.6))], [0, Math.max(1, Math.round((h.v1 - 0.03 - fy0) / 0.6))]], new THREE.Vector3(n[0], 0, n[1]));
        for (const uu of [h.u0 - 0.26, h.u1 + 0.26]) {
          const [x, z] = lerp(a, c, uu / L);
          box(B.white, 0.46, h.v1 - h.v0, 0.05, x + n[0] * 0.05, (h.v0 + h.v1) / 2, z + n[1] * 0.05, rot);
        }
        const [x, z] = lerp(a, c, (h.u0 + h.u1) / 2 / L);
        box(B.clubRender, h.u1 - h.u0 + 0.5, 0.12, 0.3, x + n[0] * 0.15, h.v0 - 0.08, z + n[1] * 0.15, rot);
      });
    };
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      // ground storey: red brick
      if (i === 0) {
        // carriage entrance at the A end under a deep green fascia, then brick with arched openings
        const m: [number, number] = lerp(a, c, 7.2 / L);
        facade(a, m, n, GROUND, G1, [{ u0: 1.0, u1: 6.6, v0: GROUND + 0.05, v1: 2.7, shape: 'rect' }], { wall: B.cBrick, tm: 2, reveal: B.cBrickShade, depth: 2.4, pane: B.cVoid });
        const m2: [number, number] = lerp(a, c, (L - 6.6) / L);
        facade(m, m2, n, GROUND, G1, bays(L - 13.8, 2.9, 1.3, GROUND + 0.05, 2.9, 'arch', 0.9), { wall: B.cBrick, tm: 2, reveal: B.cBrickShade, depth: 0.3, pane: B.cNagDoor });
        // second carriage entrance at the west end, marked "IN" (Street View, official 2024 capture)
        facade(m2, c, n, GROUND, G1, [{ u0: 0.6, u1: 5.6, v0: GROUND + 0.05, v1: 2.7, shape: 'rect' }], { wall: B.cBrick, tm: 2, reveal: B.cBrickShade, depth: 2.4, pane: B.cVoid });
        {
          const [gx, gz] = lerp(a, c, (L - 3.5) / L);
          box(B.clubGreen, 5.8, 0.95, 0.3, gx + n[0] * 0.15, 3.1, gz + n[1] * 0.15, rot);
          const q0 = lerp(a, c, (L - 6.4) / L), q1 = lerp(a, c, (L - 0.6) / L);
          quad(B.clubSignIn, [new THREE.Vector3(q0[0] + n[0] * 0.31, 2.7, q0[1] + n[1] * 0.31), new THREE.Vector3(q1[0] + n[0] * 0.31, 2.7, q1[1] + n[1] * 0.31), new THREE.Vector3(q1[0] + n[0] * 0.31, 3.55, q1[1] + n[1] * 0.31), new THREE.Vector3(q0[0] + n[0] * 0.31, 3.55, q0[1] + n[1] * 0.31)], [[1, 0], [0, 0], [0, 1], [1, 1]], new THREE.Vector3(n[0], 0, n[1]));
        }
        const [fx, fz] = lerp(a, c, 3.8 / L);
        box(B.clubGreen, 6.6, 0.95, 0.3, fx + n[0] * 0.15, 3.1, fz + n[1] * 0.15, rot);
        const s0 = lerp(a, c, 0.9 / L), s1 = lerp(a, c, 6.7 / L);
        const o = 0.31;
        quad(B.clubSign, [new THREE.Vector3(s0[0] + n[0] * o, 2.7, s0[1] + n[1] * o), new THREE.Vector3(s1[0] + n[0] * o, 2.7, s1[1] + n[1] * o), new THREE.Vector3(s1[0] + n[0] * o, 3.55, s1[1] + n[1] * o), new THREE.Vector3(s0[0] + n[0] * o, 3.55, s0[1] + n[1] * o)], [[1, 0], [0, 0], [0, 1], [1, 1]], new THREE.Vector3(n[0], 0, n[1]));
      } else if (L > 5) {
        facade(a, c, n, GROUND, G1, bays(L, 3.0, 1.2, 0.9, 2.8, 'arch', 0.8), { wall: B.cBrick, tm: 2, reveal: B.cBrickShade, depth: 0.25, pane: B.cSashDark });
      } else wall(B.cBrick, a, c, GROUND, G1, n, 2, 2);
      // upper storeys: beige render, casements with shutters
      if (L > 3.5) {
        windows(a, c, n, G1, E1, bays(L, 2.7, 1.2, G1 + 0.9, E1 - 0.7, 'rect', 0.7));
        windows(a, c, n, E1, TOP, bays(L, 2.7, 1.2, E1 + 0.9, TOP - 0.6, 'rect', 0.7));
      } else wall(B.clubRender, a, c, G1, TOP, n, 2, 2);
    }
    band(B.cBrickShade, r, G1 - 0.1, 0.2, 0.08, 2);
    skirt(r, E1 + 0.45, 1.15, 0.7);
    hipRoof(B.clubTile, offsetRing(r, 1.1), TOP, 3.2, 2.2, 1.6);
    ridges(offsetRing(r, 1.1), TOP, 3.2, 2.2);
    // corner bay at the A end rises a storey higher under its own stacked eaves
    {
      const a = r[0], c = r[1], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const n = edgeNormal(r, 0);
      const p0 = lerp(a, c, 0.4 / L), p1 = lerp(a, c, 6.2 / L);
      const d = 5.2;
      const t: Ring = [p0, p1, [p1[0] - n[0] * d, p1[1] - n[1] * d], [p0[0] - n[0] * d, p0[1] - n[1] * d]];
      const T2 = TOP + 2.8;
      for (let i = 0; i < 4; i++) {
        const ta = t[i], tc = t[(i + 1) % 4];
        const tn = edgeNormal(t, i);
        const tl = Math.hypot(tc[0] - ta[0], tc[1] - ta[1]);
        windows(ta, tc, tn, TOP, T2, bays(tl, 2.6, 1.0, TOP + 0.6, T2 - 0.5, 'rect', 0.8));
      }
      skirt(t, TOP + 0.6, 1.0, 0.6);
      hipRoof(B.clubTile, offsetRing(t, 1.1), T2, 2.4, 2.8, 1.6);
      ridges(offsetRing(t, 1.1), T2, 2.4, 2.8);
    }
    // gate pavilion east of the frontage: cream columns with green bands, green-tiled hipped roof
    {
      const a = r[0], c = r[1], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const n = edgeNormal(r, 0);
      const e: [number, number] = [-(c[0] - a[0]) / L, -(c[1] - a[1]) / L];
      const P = (de: number, dn: number): [number, number] => [a[0] + e[0] * de + n[0] * dn, a[1] + e[1] * de + n[1] * dn];
      const rot = -Math.atan2(e[1], e[0]);
      const e0 = 1.6, e1 = 6.6, nF = 1.2, nB = -0.9, YB = 3.3;
      for (const de of [e0 + 0.3, e1 - 0.3])
        for (const dn of [nF, nB]) {
          const [x, z] = P(de, dn);
          cyl(B.thkGreen, 0.34, 0.34, 0.3, x, 0.15, z, 14);
          cyl(B.clubCol, 0.26, 0.26, YB - 0.3, x, 0.3 + (YB - 0.3) / 2, z, 14);
          cyl(B.clubGreen, 0.285, 0.285, 0.18, x, 0.62, z, 14);
          cyl(B.clubGreen, 0.285, 0.285, 0.1, x, 0.95, z, 14);
          cyl(B.clubCol, 0.32, 0.32, 0.2, x, YB - 0.05, z, 14);
          opts.collide([[x - 0.35, z - 0.35], [x + 0.35, z - 0.35], [x + 0.35, z + 0.35], [x - 0.35, z + 0.35]]);
        }
      for (const dn of [nF, nB]) {
        const [x0, z0] = P(e0, dn), [x1, z1] = P(e1, dn);
        beam(B.clubCol, x0, z0, x1, z1, 0.3, 0.32, YB + 0.12);
      }
      for (const de of [e0 + 0.3, e1 - 0.3]) {
        const [x0, z0] = P(de, nF), [x1, z1] = P(de, nB);
        beam(B.clubCol, x0, z0, x1, z1, 0.3, 0.32, YB + 0.12);
      }
      const roof: Ring = [P(e0 - 0.9, nF + 0.9), P(e1 + 0.9, nF + 0.9), P(e1 + 0.9, nB - 0.9), P(e0 - 0.9, nB - 0.9)];
      cap(B.clubSoffit, roof, YB + 0.28, false, 2);
      band(B.clubGreen, roof, YB + 0.18, 0.26, 0.02, 2);
      hipRoof(B.clubTile, roof, YB + 0.3, 1.5, 1.2, 1.6);
      ridges(roof, YB + 0.3, 1.5, 1.2);
      // main ridge with tall upswept ends (Street View: the pavilion's signature curve)
      const [r0x, r0z] = P(e0 + 0.6, (nF + nB) / 2), [r1x, r1z] = P(e1 - 0.6, (nF + nB) / 2);
      beam(B.clubGreen, r0x, r0z, r1x, r1z, 0.26, 0.32, YB + 1.62);
      tip(r0x, YB + 1.7, r0z, -e[0], -e[1], 0.6, 0.5);
      tip(r1x, YB + 1.7, r1z, e[0], e[1], 0.6, 0.5);
      // black iron gate on the back line, brick piers each side, brick wall back to the building
      const gl = nB - 0.25;
      for (let k = 0; k <= 24; k++) {
        const [x, z] = P(e0 + 0.5 + (k / 24) * (e1 - e0 - 1.0), gl);
        box(B.steel, 0.03, 2.1, 0.03, x, 1.1, z, rot);
      }
      for (const y of [0.15, 1.1, 2.1]) {
        const [x0, z0] = P(e0 + 0.5, gl), [x1, z1] = P(e1 - 0.5, gl);
        beam(B.steel, x0, z0, x1, z1, 0.05, 0.06, y);
      }
      for (const de of [e0, e1 + 0.5]) {
        const [x, z] = P(de, gl);
        box(B.cBrick, 0.7, 2.5, 0.7, x, 1.25, z, rot);
        box(B.clubCol, 0.8, 0.12, 0.8, x, 2.56, z, rot);
      }
      {
        const [x0, z0] = P(0, gl), [x1, z1] = P(e0, gl);
        beam(B.cBrick, x0, z0, x1, z1, 0.3, 2.3, 1.15);
      }
      opts.collide([P(e0, gl + 0.2), P(e1 + 0.8, gl + 0.2), P(e1 + 0.8, gl - 0.4), P(e0, gl - 0.4)]);
      // potted bamboo in terracotta pots: either side of the gate and along the Club St frontage
      const ux: [number, number] = [-e[0], -e[1]];
      const spots: [number, number][] = [P(e0 - 0.2, nF + 0.5), P(e1 + 0.9, nF + 0.3)];
      for (const uu of [8.0, 13.2, L - 7.0]) spots.push([a[0] + ux[0] * uu + n[0] * 0.7, a[1] + ux[1] * uu + n[1] * 0.7]);
      spots.forEach(([x, z], si) => {
        cyl(B.terracotta, 0.34, 0.25, 0.55, x, 0.275, z, 16);
        cyl(B.cBrickShade, 0.36, 0.36, 0.06, x, 0.54, z, 16);
        for (let k = 0; k < 7; k++) {
          const ang = k * 2.4 + si, rad = 0.06 + (k % 3) * 0.06;
          const hgt = 1.9 + ((k * 37 + si * 11) % 9) * 0.1;
          cyl(B.clubBamboo, 0.018, 0.022, hgt, x + Math.cos(ang) * rad, 0.5 + hgt / 2, z + Math.sin(ang) * rad, 6);
        }
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 4 + si * 0.4;
          const dx = Math.cos(ang) * 0.6, dz = Math.sin(ang) * 0.6;
          const y0 = 0.7, y1 = 3.1;
          quad(B.clubBambooLeaf, [new THREE.Vector3(x - dx, y0, z - dz), new THREE.Vector3(x + dx, y0, z + dz), new THREE.Vector3(x + dx * 1.5, y1, z + dz * 1.5), new THREE.Vector3(x - dx * 1.5, y1, z - dz * 1.5)], [[0, 0], [1, 0], [1, 1], [0, 1]], new THREE.Vector3(-dz, 0, dx).normalize());
        }
        opts.collide([[x - 0.35, z - 0.35], [x + 0.35, z - 0.35], [x + 0.35, z + 0.35], [x - 0.35, z + 0.35]]);
      });
    }
  }

  // Hong Lim Complex podium skin (Street View V143): white, a shop arcade on square piers, a tier of
  // big semicircular arches over it, a row of small arched openings, cornice and plain parapet
  {
    const r = offsetRing(HONG_LIM, 0.3);
    const big = { wall: B.cRender, tm: 2, reveal: B.cRenderShade, depth: 0.16, pane: B.hlArch };
    const upper = { wall: B.cRender, tm: 2, reveal: B.cRenderShade, depth: 0.14, pane: B.cVoid };
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 4) { wall(B.cRender, a, c, GROUND, 16.8, n, 2, 2); continue; }
      facade(a, c, n, GROUND, 8.0, bays(L, 6.6, 5.6, GROUND + 0.05, 7.2, 'arch', 0.8), big);
      facade(a, c, n, 8.0, 12.2, bays(L, 6.6, 4.8, 8.6, 11.6, 'arch', 0.8), upper);
      wall(B.cRenderShade, a, c, 12.2, 16.8, n, 2, 2);
    }
    band(B.cRender, HONG_LIM, 7.95, 0.35, 0.5, 2);
    band(B.cRender, HONG_LIM, 12.0, 0.4, 0.55, 2);
    band(B.cRender, HONG_LIM, 16.6, 0.3, 0.45, 2);
  }

  // People's Park Complex: pea-green podium of shops under ribbon-windowed upper floors, with the
  // 31-storey slab on top (beige balcony grid, green fins, green crown, 珍珠坊 on the south-west end)
  {
    const r = PPC;
    footprints.push(r);
    opts.collide(r);
    const PH = 25; // podium roof (OSM height=25)
    prismWalls(B.ppcShop, r, GROUND, 4.6, 8, 4.6);
    prismWalls(B.ppcPodium, r, 4.6, PH, 6, 4.5);
    cap(B.cConcrete, r, PH, true, 4);
    band(B.ppcGreen, r, PH - 0.2, 1.2, 0.15, 2);
    // shop canopy round the podium
    const can = offsetRing(r, 2.2);
    cap(B.cRenderShade, can, 4.55, false, 2);
    cap(B.cConcrete, can, 4.95, true, 2);
    prismWalls(B.ppcGreen, can, 4.55, 4.95, 2, 2);
    // slab
    // centre line between the mid-points of the OSM slab's two end walls; 13.7 m deep. The green
    // crown (band + plant room, about 9 m) tops out at the OSM height of 102 m.
    const A: [number, number] = [203.3, 301.35], Bp: [number, number] = [277.6, 362.5];
    const L = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]);
    const u: [number, number] = [(Bp[0] - A[0]) / L, (Bp[1] - A[1]) / L], nn: [number, number] = [-u[1], u[0]];
    const hd = 6.85, S0 = PH, S1 = 93;
    const sl: Ring = [
      [A[0] - nn[0] * hd, A[1] - nn[1] * hd], [Bp[0] - nn[0] * hd, Bp[1] - nn[1] * hd],
      [Bp[0] + nn[0] * hd, Bp[1] + nn[1] * hd], [A[0] + nn[0] * hd, A[1] + nn[1] * hd],
    ];
    const rot = -Math.atan2(u[1], u[0]);
    for (let i = 0; i < 4; i++) {
      const a = sl[i], c = sl[(i + 1) % 4];
      const n = edgeNormal(sl, i);
      const long = i % 2 === 0;
      if (long) {
        wall(B.ppcSlab, a, c, S0, S1, n, 14.4, 11.6);
        // green fins: projecting service shafts at intervals along the face
        for (let k = 0; k <= 7; k++) {
          const t = 0.03 + (k / 7) * 0.94;
          box(B.ppcGreen, 1.3, S1 - S0 + 1.5, 1.4, a[0] + (c[0] - a[0]) * t + n[0] * 0.7, S0 + (S1 - S0 + 1.5) / 2, a[1] + (c[1] - a[1]) * t + n[1] * 0.7, rot);
        }
      } else {
        // end walls: the south-west one (at A) carries the name, the other is plain beige
        const atA = Math.hypot((a[0] + c[0]) / 2 - A[0], (a[1] + c[1]) / 2 - A[1]) < 9;
        if (atA)
          quad(B.ppcEnd, [new THREE.Vector3(a[0], S0, a[1]), new THREE.Vector3(c[0], S0, c[1]), new THREE.Vector3(c[0], S1, c[1]), new THREE.Vector3(a[0], S1, a[1])], [[0, 0], [1, 0], [1, 1], [0, 1]], new THREE.Vector3(n[0], 0, n[1]));
        else wall(B.cRenderShade, a, c, S0, S1, n, 4, 4);
      }
    }
    // green crown: deep parapet band and the rooftop plant room
    band(B.ppcGreen, sl, S1, 3.2, 0.5, 2);
    cap(B.cConcrete, offsetRing(sl, 0.5), S1 + 3.2, true, 4);
    box(B.ppcGreen, 24, 6, 9, (A[0] + Bp[0]) / 2, S1 + 3.2 + 3, (A[1] + Bp[1]) / 2, rot);
    box(B.ppcGreen, 8, 4, 7, A[0] + u[0] * 12, S1 + 3.2 + 2, A[1] + u[1] * 12, rot);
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

  const inRing = (r: Ring, x: number, z: number) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i], [xj, zj] = r[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  const parkShrubs: THREE.BufferGeometry[] = [];
  for (const pk of PARKS) {
    if (pk.grass) lawnSimple(pk.ring);
    const wooded = pk === PARKS[0] || pk === PARKS[PARKS.length - 1]; // Ann Siang Hill, Telok Ayer Green
    for (const [x, z, sc] of pk.trees) {
      tree(x, z, wooded ? sc * 1.55 : sc, wooded && Math.round(x * 7 + z) % 3 === 0 ? 1 : 0);
      if (wooded) {
        // denser canopy: two smaller companions tucked in beside each surveyed tree
        for (const k of [0, 1]) {
          const a = x * 0.37 + z * 0.11 + k * 3.1;
          const tx = x + Math.cos(a) * 3.2, tz = z + Math.sin(a) * 3.2;
          if (!inRing(NAGORE, tx, tz) && inRing(pk.ring, tx, tz)) tree(tx, tz, sc * (1.0 + k * 0.15), k);
        }
        // understorey: a ring of leafy shrub clumps round each trunk, as on the hillside
        for (let k = 0; k < 6; k++) {
          const a = k * 1.05 + x;
          if (inRing(NAGORE, x + Math.cos(a) * 1.8, z + Math.sin(a) * 1.8)) continue;
          parkShrubs.push(shrubClump(x + Math.cos(a) * 1.8, GROUND, z + Math.sin(a) * 1.8, 0.8, 1.1 + (k % 3) * 0.25, x * 3 + z + k, false));
        }
      }
    }
  }

  // Benches (timber slats on steel legs) along the lawn edges
  // NParks-style bench: five timber seat slats, three back slats on a raked back, cast-iron
  // end frames (leg, arm rest), all in the bench's local frame
  const bench = (x: number, z: number, rot: number) => {
    const c = Math.cos(rot), sn = Math.sin(rot);
    // local (lx along the bench, lz across, + = front) -> world
    const W = (lx: number, lz: number): [number, number] => [x + c * lx + sn * lz, z - sn * lx + c * lz];
    for (let k = 0; k < 5; k++) {
      const [px, pz] = W(0, -0.2 + k * 0.095);
      box(B.timber, 1.8, 0.035, 0.075, px, 0.46, pz, rot);
    }
    for (let k = 0; k < 3; k++) {
      const g = new THREE.BoxGeometry(1.8, 0.09, 0.03);
      g.rotateX(-0.25);
      g.translate(0, 0.62 + k * 0.12, -0.26 - k * 0.03);
      g.rotateY(rot);
      g.translate(x, 0, z);
      B.timber.add(g);
    }
    for (const sx of [-0.82, 0.82]) {
      const [fx, fz] = W(sx, 0.12), [bx, bz] = W(sx, -0.22), [ax, az] = W(sx, -0.02);
      box(B.steel, 0.05, 0.44, 0.06, fx, 0.22 + GROUND / 2, fz, rot);
      box(B.steel, 0.05, 0.92, 0.06, bx, 0.46 + GROUND / 2, bz, rot);
      box(B.steel, 0.05, 0.05, 0.52, ax, 0.43, az, rot);
      box(B.steel, 0.06, 0.05, 0.46, ax, 0.68, az + 0, rot);
      box(B.steel, 0.05, 0.25, 0.05, fx, 0.56, fz, rot);
    }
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

  // Parks: a paved footpath across each lawn (granite slabs, kept inside the outline) with timber
  // benches beside it
  const inside = (r: Ring, x: number, z: number) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i], [xj, zj] = r[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  for (const pk of PARKS) {
    if (!pk.grass) continue;
    let bi = 0, bj = 1, bd = 0;
    for (let i = 0; i < pk.ring.length; i++)
      for (let j = i + 1; j < pk.ring.length; j++) {
        const d = Math.hypot(pk.ring[i][0] - pk.ring[j][0], pk.ring[i][1] - pk.ring[j][1]);
        if (d > bd) { bd = d; bi = i; bj = j; }
      }
    const [ax, az] = pk.ring[bi], [bx, bz] = pk.ring[bj];
    const ux = (bx - ax) / bd, uz = (bz - az) / bd;
    const step = 2.0;
    let benchAcc = 0;
    for (let d = 2.5; d < bd - 2.5; d += step) {
      const x0 = ax + ux * d, z0 = az + uz * d, x1 = ax + ux * Math.min(bd - 2.5, d + step), z1 = az + uz * Math.min(bd - 2.5, d + step);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (!inside(pk.ring, mx, mz) || !inside(pk.ring, mx - uz * 3, mz + ux * 3) || !inside(pk.ring, mx + uz * 3, mz - ux * 3)) continue;
      beam(B.cPath, x0, z0, x1, z1, 1.8, 0.003, 0.267, 1.2);
      if ((benchAcc += step) >= 10) {
        benchAcc = 0;
        bench(mx - uz * 1.5, mz + ux * 1.5, -Math.atan2(uz, ux));
        opts.collide([[mx - uz * 1.5 - 0.5, mz + ux * 1.5 - 0.5], [mx - uz * 1.5 + 0.5, mz + ux * 1.5 - 0.5], [mx - uz * 1.5 + 0.5, mz + ux * 1.5 + 0.5], [mx - uz * 1.5 - 0.5, mz + ux * 1.5 + 0.5]]);
      }
    }
  }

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

  // Masjid Jamae (Chulia): mint-green compound. Low boundary wall with round pierced vents,
  // prayer hall under orange clay hipped roofs, and the South Bridge Rd gatehouse: an arched
  // gate between two slender tiered minarets, a miniature palace facade above the arch.
  {
    const r = JAMAE;
    footprints.push(r);
    // boundary wall: mint render, pierced by rows of round vents, white coping
    for (let k = 0; k < r.length; k++) {
      const a = r[k], c = r[(k + 1) % r.length];
      const n = edgeNormal(r, k);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      // the two frontage edges either side of the gate vertex are replaced by the gate block
      if (Math.hypot(a[0] + 133.16, a[1] - 235.59) < 0.1 || Math.hypot(c[0] + 133.16, c[1] - 235.59) < 0.1) continue;
      facade(a, c, n, 0.3, 3.2, L > 2.5 ? bays(L, 1.6, 0.62, 1.55, 2.17, 'round', 0.5) : [], { wall: B.cMint, tm: 2, reveal: B.cMintShade, depth: 0.3 });
    }
    {
      const atGate = (p: [number, number]) => Math.hypot(p[0] + 133.16, p[1] - 235.59) < 0.1;
      const pr = offsetRing(r, 0.05);
      for (let k = 0; k < r.length; k++) {
        const j = (k + 1) % r.length;
        if (atGate(r[k]) || atGate(r[j])) continue;
        wall(B.cMintShade, pr[k], pr[j], GROUND - 0.02, 0.3, edgeNormal(r, k), 2, 2);
        const n = edgeNormal(r, k);
        beam(B.cRender, r[k][0] + n[0] * 0.02, r[k][1] + n[1] * 0.02, r[j][0] + n[0] * 0.02, r[j][1] + n[1] * 0.02, 0.42, 0.25, 3.32);
      }
    }
    // prayer hall: white render with tall arched green-shuttered windows, clay hipped roofs
    const hall = offsetRing(r, -3.0);
    for (let k = 0; k < hall.length; k++) {
      const a = hall[k], c = hall[(k + 1) % hall.length];
      const n = edgeNormal(hall, k);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      facade(a, c, n, 0, 6.0, L > 3 ? bays(L, 3.0, 1.1, 1.2, 4.6, 'arch', 0.8) : [], { wall: B.cRender, tm: 2, reveal: B.cRenderShade, depth: 0.25, pane: B.cShutter, frame: B.cMint, frameW: 0.14, frameOut: 0.04 });
    }
    band(B.cMint, hall, 5.5, 0.5, 0.12, 2);
    hipRoof(B.tiles, offsetRing(hall, 0.6), 6.0, 2.6, 2.0);
    // gate on the South Bridge Rd frontage: a LOW gate block (about 1.5 storeys) with a big open
    // round arch at street level, a pierced parapet of miniature arches on top, and the two
    // stepped minarets rising from its front corners to about 2.5x its height
    const gcx = -133.16, gcz = 235.59;
    const ux = -0.48, uz = 0.877; // along the road
    const nx = -0.877, nz = -0.48; // toward the road
    const rot = -Math.atan2(uz, ux);
    const GH = 5.4, HW = 4.4, HD = 2.0;
    const bx = gcx - nx * (HD - 0.3), bz = gcz - nz * (HD - 0.3);
    const gq = (hw: number, hd: number, cx: number, cz: number): Ring => [
      [cx + ux * hw + nx * hd, cz + uz * hw + nz * hd], [cx - ux * hw + nx * hd, cz - uz * hw + nz * hd],
      [cx - ux * hw - nx * hd, cz - uz * hw - nz * hd], [cx + ux * hw - nx * hd, cz + uz * hw - nz * hd],
    ];
    const gate = gq(HW, HD, bx, bz);
    for (let k = 0; k < 4; k++) {
      const a = gate[k], c = gate[(k + 1) % 4];
      const n = edgeNormal(gate, k);
      const dn = n[0] * nx + n[1] * nz;
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      facade(a, c, n, 0.3, GH, Math.abs(dn) > 0.9 ? [{ u0: L / 2 - 1.6, u1: L / 2 + 1.6, v0: 0.32, v1: 4.4, shape: 'arch' }] : [],
        { wall: B.cMint, tm: 2, reveal: B.cRender, depth: HD * 2, frame: B.cRender, frameW: 0.28, frameOut: 0.07, keystone: true });
    }
    prismWalls(B.cMintShade, offsetRing(gate, 0.06), GROUND - 0.02, 0.3, 2, 2);
    band(B.cRender, gate, 4.75, 0.22, 0.1, 2);
    band(B.cRender, gate, GH - 0.1, 0.3, 0.22, 2);
    cap(B.cRender, gate, GH + 0.2, true, 2);
    // pierced parapet between the minarets: miniature arches, both faces, white coping
    {
      const pf = bx + nx * (HD - 0.3), pz = bz + nz * (HD - 0.3);
      const half = HW - 2.5;
      const a: [number, number] = [pf - ux * half, pz - uz * half], c: [number, number] = [pf + ux * half, pz + uz * half];
      const L = half * 2;
      const holes = bays(L, 0.62, 0.36, GH + 0.45, GH + 1.45, 'arch', 0.12);
      const o = { wall: B.cMint, tm: 2, reveal: B.cRender, depth: 0.25, frame: B.cRender, frameW: 0.05, frameOut: 0.02 };
      facade(a, c, [nx, nz], GH + 0.2, GH + 1.75, holes, o);
      facade(c, a, [-nx, -nz], GH + 0.2, GH + 1.75, holes.map((h) => ({ ...h, u0: L - h.u1, u1: L - h.u0 })), o);
      beam(B.cRender, a[0] - nx * 0.12, a[1] - nz * 0.12, c[0] - nx * 0.12, c[1] - nz * 0.12, 0.45, 0.16, GH + 1.83);
      // little domed finials along the coping
      for (let t = 0; t <= 4; t++) {
        const x = a[0] + (c[0] - a[0]) * (t / 4) - nx * 0.12, z = a[1] + (c[1] - a[1]) * (t / 4) - nz * 0.12;
        cyl(B.cMint, 0.1, 0.12, 0.45, x, GH + 2.13, z, 8);
        const d = new THREE.SphereGeometry(0.14, 8, 6);
        d.scale(1, 1.4, 1);
        d.translate(x, GH + 2.45, z);
        B.cRender.add(d);
      }
    }
    // minarets: broad stepped "miniature palace" towers on the gate's front corners
    for (const sd of [-1, 1]) {
      const mx = bx + ux * sd * (HW - 1.25) + nx * (HD - 1.15), mz = bz + uz * sd * (HW - 1.25) + nz * (HD - 1.15);
      tierTower(mx, mz, -rot, { w: 2.5, tiers: 6, baseH: GH + 0.9, tierH: 1.6, wall: B.cMint, shade: B.cMintShade, shrink: 0.93 });
    }
  }

  // Maxwell Chambers (1929-32): long white neoclassical block. Rusticated ground floor, three
  // storeys of deep-set multi-pane windows with moulded surrounds and sills, string courses, a
  // heavy modillion cornice and parapet; a columned porch on Maxwell Rd.
  {
    const r = MAXWELL_CHAMBERS;
    footprints.push(r);
    opts.collide(r);
    const H = 17, FL = [0.4, 5.0, 9.4, H - 1.6];
    const win = { wall: B.cRender, tm: 2, reveal: B.cRenderShade, depth: 0.35, pane: B.cSashDark, frame: B.cRender, frameW: 0.22, frameOut: 0.06, sill: B.cRender };
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length];
      const n = edgeNormal(r, i);
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 3.5) { wall(B.cRender, a, c, 0.4, H, n, 2, 2); continue; }
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L;
      for (let f = 0; f < 3; f++) {
        const y0 = FL[f], y1 = FL[f + 1];
        // rectangular windows on every floor (Street View V047), dark timber casements with open
        // louvred timber shutters folded back against the wall either side
        const hs = bays(L, 3.3, 1.5, y0 + 1.0, y1 - 0.9, 'rect', 0.8);
        facade(a, c, n, y0, y1, hs, win);
        for (const h of hs) {
          const hh = h.v1 - h.v0;
          for (const [u, side] of [[h.u0, -1], [h.u1, 1]] as const) {
            // leaf hinged at the jamb, swung ~65 degrees out from the wall
            const g = new THREE.BoxGeometry(0.42, hh - 0.1, 0.04);
            g.translate(side * 0.21, 0, 0);
            g.rotateY(side * 1.15 * (-uz * n[0] + ux * n[1] > 0 ? -1 : 1)); // swing outwards
            g.rotateY(rot);
            g.translate(a[0] + ux * u + n[0] * 0.08, (h.v0 + h.v1) / 2, a[1] + uz * u + n[1] * 0.08);
            B.shutterDark.add(g);
          }
        }
      }
      wall(B.cRender, a, c, FL[3], H, n, 2, 2);
    }
    prismWalls(B.cRenderShade, offsetRing(r, 0.08), GROUND - 0.02, 0.4, 2, 2);
    // rustication grooves on the ground floor
    for (let y = 1.0; y < 4.6; y += 0.6) band(B.cRenderShade, r, y, 0.05, 0.015, 2);
    band(B.cRender, r, FL[1] - 0.2, 0.35, 0.12, 2);
    band(B.cRender, r, FL[2] - 0.15, 0.22, 0.08, 2);
    band(B.cRender, r, FL[3] - 0.25, 0.25, 0.1, 2);
    band(B.cRender, r, FL[3], 0.35, 0.32, 2);
    band(B.cRender, r, FL[3] + 0.35, 0.2, 0.45, 2);
    band(B.cRender, r, H - 0.2, 0.2, 0.1, 2);
    cap(B.roof, offsetRing(r, -0.3), H - 0.05, true, 4);
    prismWalls(B.cRender, offsetRing(r, -0.3), H - 0.6, H, 1, 1);
    // porch on the longest Maxwell Rd edge: four columns, entablature, flat roof with balustrade
    {
      let best = 3, bl = 0;
      for (const ei of [3, 7, 8]) {
        const a = r[ei], c = r[(ei + 1) % r.length];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (L > bl) { bl = L; best = ei; }
      }
      const a = r[best], c = r[(best + 1) % r.length];
      const n = edgeNormal(r, best);
      const ux = (c[0] - a[0]) / bl, uz = (c[1] - a[1]) / bl;
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      const rot = -Math.atan2(uz, ux);
      for (const s of [-3, -1, 1, 3]) {
        const x = mx + ux * s * 1.4 + n[0] * 3.2, z = mz + uz * s * 1.4 + n[1] * 3.2;
        box(B.cRender, 0.75, 0.4, 0.75, x, GROUND + 0.2, z, rot);
        cyl(B.cRender, 0.26, 0.3, 4.0, x, GROUND + 2.4, z, 14);
        box(B.cRender, 0.7, 0.3, 0.7, x, GROUND + 4.55, z, rot);
        opts.collide([[x - 0.4, z - 0.4], [x + 0.4, z - 0.4], [x + 0.4, z + 0.4], [x - 0.4, z + 0.4]]);
      }
      box(B.cRender, 10.0, 0.7, 4.0, mx + n[0] * 1.9, GROUND + 5.05, mz + n[1] * 1.9, rot);
      box(B.cRender, 10.3, 0.18, 4.2, mx + n[0] * 1.95, GROUND + 5.45, mz + n[1] * 1.95, rot);
      box(B.cRender, 2.6, 2.4, 0.08, mx + n[0] * 0.02, GROUND + 1.6, mz + n[1] * 0.02, rot);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.0), new THREE.MeshStandardMaterial({ map: sashTex(2, 4, '#2b2622', '#2a3236', '#121518'), roughness: 0.25, metalness: 0.3 }));
      door.position.set(mx + n[0] * 0.08, GROUND + 1.6, mz + n[1] * 0.08);
      door.rotation.y = Math.atan2(n[0], n[1]);
      extras.push(door);
    }
  }

  // ---- instanced trees and park understorey
  {
    const variants = civicTrees.length ? [buildStreetTree(7, 'rain'), buildStreetTree(29, 'rain'), buildStreetTree(61, 'angsana')] : [];
    const leafMat = leafCardMaterial('/textures/foliage/raintree_atlas.png', '#b8c8a4');
    const barkMat = opts.barkMat ?? mats.bark;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let v = 0; v < variants.length; v++) {
      const list = civicTrees.filter(([x, z, , kind], i) => (kind === 1 ? v === 2 : v === i % 2));
      if (!list.length) continue;
      for (const [g, m] of [[variants[v].bark, barkMat], [variants[v].leaves, leafMat]] as [THREE.BufferGeometry, THREE.Material][]) {
        const im = new THREE.InstancedMesh(g, m, list.length);
        list.forEach(([x, z, sc], k) => {
          const s = 0.72 * sc;
          q.setFromAxisAngle(up, (x * 12.9898 + z * 78.233) % 6.283);
          im.setMatrixAt(k, m4.compose(new THREE.Vector3(x, 0.12, z), q, new THREE.Vector3(s, s, s)));
        });
        im.castShadow = true;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        im.name = 'civicTrees';
        root.add(im);
      }
    }
    if (parkShrubs.length) {
      const sm = new THREE.Mesh(mergeShrubs(parkShrubs, false)!, leafCardMaterial('/textures/foliage/shrub_atlas.png'));
      parkShrubs.forEach((g) => g.dispose());
      sm.castShadow = true;
      sm.receiveShadow = true;
      sm.name = 'parkShrubs';
      root.add(sm);
    }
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
    mesh.name = 'civic_' + k;
    root.add(mesh);
    for (const g of geos) g.dispose();
  }
  for (const e of extras) root.add(e);
  scene.add(root);
  return footprints;
}
