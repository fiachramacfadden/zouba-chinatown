import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from './hawkerArt';
import { graniteSlabTexture } from './streetscape';
import { makeRoofTiles } from './shophouses';
import { Kit, roof, dragon, stoneLion, doorGodTexture, templeMaterials, gopuram, gopuramExtras, nandi, signboardTexture, registerNightGlow } from './templeKit';
import { buildCivicLandmarks, EXIT1, EXIT2, EXIT3, EXIT3_CANOPY, VENT, JINRIKISHA, JAMAE, MAXWELL_CHAMBERS, AL_ABRAR, NAGORE, FAR_EAST_SQ } from './civicLandmarks';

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
// Civic landmark outlines (Maxwell exits, Jinrikisha, mosques, Chambers, Far East Square) live in
// civicLandmarks.ts. Sri Mariamman Temple (South Bridge Rd): compound outline from OSM
const MARIAMMAN: Ring = [[-57.91, 197.35], [-57.91, 198.05], [-58.11, 198.73], [-58.32, 199.1], [-58.58, 199.43], [-59.09, 199.82], [-59.86, 200.11], [-60.65, 200.13], [-61.37, 199.91], [-62.06, 200.11], [-62.23, 201.82], [-76.9, 200.36], [-76.56, 192.09], [-79.53, 191.85], [-82.42, 199.01], [-99.09, 192.64], [-96.87, 186.07], [-99.27, 185.65], [-98.81, 183.46], [-98.55, 181.29], [-98.27, 179.15], [-97.94, 177.92], [-95.41, 178.13], [-95.19, 175.28], [-59.9, 180.48], [-59.55, 180.22], [-59.16, 180.05], [-58.57, 179.91], [-58.27, 179.9], [-58.01, 179.93], [-57.72, 179.98], [-57.04, 180.27], [-56.64, 180.58], [-56.31, 180.95], [-56.08, 181.39], [-55.95, 181.85], [-55.9, 182.47], [-56.04, 183.12], [-56.32, 183.69], [-56.7, 184.12], [-56.4, 184.94], [-55.53, 184.86], [-54.92, 184.8], [-54.31, 184.88], [-53.44, 185.26], [-52.74, 185.91], [-52.31, 186.75], [-52.18, 187.42], [-52.24, 188.11], [-52.45, 188.76], [-52.83, 189.36], [-53.36, 189.84], [-54.1, 190.22], [-54.92, 190.35], [-55.74, 190.25], [-56.74, 191.39], [-56.78, 192.13], [-56.98, 192.79], [-57.42, 193.39], [-58.01, 193.83], [-58.75, 194.08], [-58.63, 195.97], [-58.34, 196.31], [-58.11, 196.7]];
// Telok Ayer St: Thian Hock Keng block (temple + neighbours) (game outline from chinatown_real.json)
const THK_BLOCK: Ring = [[-336.66, 35.26], [-340.34, 41.95], [-368.71, 26.52], [-354.57, 0.55], [-334.31, -36.64], [-313.73, -26.96], [-322.79, -5.97], [-302.76, 4.88], [-303.69, 7.01], [-305.46, 9.79], [-308.16, 14.67], [-310.24, 18.45], [-312.84, 23.18], [-314.99, 27.06], [-318.05, 32.63], [-321.16, 38.26], [-322.28, 40.29], [-323.46, 42.44]];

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
  [219.5, 347.0], // People's Park Complex
  [264.3, 126.2], // Tung On Wui Kun
  [-203.6, 149.2], // Chinese Weekly Entertainment Club, 76 Club St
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
// Thian Hock Keng front hall bay (4 m x 5 m), as on Street View: grey granite dado and wall with
// carved relief panels and a round granite window of stone bars, warm brown lacquered timber above
// with gilt carved friezes and brackets
const thkBayTex = () =>
  canvasTex(512, 640, (c) => {
    let sd = 9;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const gold = (a: number) => `rgba(206,164,74,${a})`;
    // upper timber zone (top 34%)
    const tg = c.createLinearGradient(0, 0, 0, 220);
    tg.addColorStop(0, '#4a2a18'); tg.addColorStop(1, '#6e4228');
    c.fillStyle = tg; c.fillRect(0, 0, 512, 220);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '30,15,5' : '140,90,50'},0.12)`; c.fillRect(rnd() * 512, rnd() * 220, 1 + rnd() * 30, 1); }
    c.fillStyle = gold(0.95); c.fillRect(0, 10, 512, 10); c.fillRect(0, 205, 512, 8);
    // gilt carved frieze: scrolls and figures in panels
    for (let x = 16; x < 500; x += 96) {
      c.fillStyle = '#3a1e10'; c.fillRect(x, 34, 84, 70);
      c.strokeStyle = gold(0.9); c.lineWidth = 3; c.strokeRect(x, 34, 84, 70);
      for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(x + 14 + k * 11, 70 + Math.sin(k) * 10, 6 + rnd() * 5, 0, Math.PI * (1.2 + rnd())); c.stroke(); }
      c.fillStyle = gold(0.8); c.beginPath(); c.ellipse(x + 42, 66, 10, 18, 0, 0, 7); c.fill();
    }
    for (let x = 16; x < 500; x += 64) { c.strokeStyle = gold(0.7); c.lineWidth = 2; c.beginPath(); c.arc(x + 20, 150, 14, 0, Math.PI * 1.7); c.stroke(); c.beginPath(); c.arc(x + 44, 168, 9, Math.PI, Math.PI * 2.5); c.stroke(); }
    // granite zone
    c.fillStyle = '#a7a39a'; c.fillRect(0, 220, 512, 420);
    for (let i = 0; i < 6000; i++) { const v = 120 + rnd() * 90; c.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`; c.fillRect(rnd() * 512, 220 + rnd() * 420, 1 + rnd() * 2, 1 + rnd() * 2); }
    // ashlar joints
    c.strokeStyle = 'rgba(60,58,52,0.6)'; c.lineWidth = 2;
    for (let y = 220; y < 640; y += 70) { c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke(); }
    // carved relief panels (dado) with raised border and figures in low relief
    const panel = (x: number, y: number, w: number, h: number) => {
      c.fillStyle = '#8f8b83'; c.fillRect(x, y, w, h);
      c.strokeStyle = '#d0ccc3'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y); c.lineTo(x + w, y); c.stroke();
      c.strokeStyle = '#5e5b55'; c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.stroke();
      c.strokeStyle = 'rgba(70,66,60,0.8)'; c.lineWidth = 2.5;
      for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + w * (0.2 + 0.15 * k), y + h * (0.4 + 0.2 * Math.sin(k * 2)), 6 + rnd() * 8, 0, Math.PI * (1 + rnd())); c.stroke(); }
      c.fillStyle = 'rgba(200,196,188,0.5)'; c.beginPath(); c.ellipse(x + w * 0.5, y + h * 0.5, w * 0.12, h * 0.3, 0, 0, 7); c.fill();
    };
    panel(24, 540, 140, 80); panel(186, 540, 140, 80); panel(348, 540, 140, 80);
    // round granite window with stone bars
    c.fillStyle = '#d6d2c8'; c.beginPath(); c.arc(256, 380, 118, 0, 7); c.fill();
    c.fillStyle = '#1c1612'; c.beginPath(); c.arc(256, 380, 100, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(256, 380, 100, 0, 7); c.clip();
    const glow = c.createRadialGradient(256, 380, 10, 256, 380, 100); glow.addColorStop(0, 'rgba(120,70,30,0.6)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow; c.fillRect(150, 280, 212, 200);
    for (let x = 160; x < 360; x += 22) { const g = c.createLinearGradient(x, 0, x + 12, 0); g.addColorStop(0, '#7e7a72'); g.addColorStop(0.5, '#cdc9c0'); g.addColorStop(1, '#6a665f'); c.fillStyle = g; c.fillRect(x, 270, 12, 220); }
    c.restore();
    c.strokeStyle = '#6e6a62'; c.lineWidth = 4; c.beginPath(); c.arc(256, 380, 100, 0, 7); c.stroke();
    // weathering: dark streaks down from the timber, grime at the foot
    for (let i = 0; i < 40; i++) { const x = rnd() * 512; const g = c.createLinearGradient(0, 220, 0, 220 + 60 + rnd() * 120); g.addColorStop(0, 'rgba(40,35,30,0.25)'); g.addColorStop(1, 'rgba(40,35,30,0)'); c.fillStyle = g; c.fillRect(x, 220, 3 + rnd() * 6, 200); }
    const fg = c.createLinearGradient(0, 600, 0, 640); fg.addColorStop(0, 'rgba(30,28,24,0)'); fg.addColorStop(1, 'rgba(30,28,24,0.45)'); c.fillStyle = fg; c.fillRect(0, 600, 512, 40);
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
  collide: (ring: Ring, src?: string) => void;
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
    thkBay: new THREE.MeshStandardMaterial({ map: thkBayTex(), roughness: 0.75 }),
    thkDoor: new THREE.MeshStandardMaterial({ map: thkDoorTex(), roughness: 0.6 }),
    thkRed: new THREE.MeshStandardMaterial({ color: '#8e1c18', roughness: 0.55 }),
    thkGreen: new THREE.MeshStandardMaterial({ color: '#3b7a55', roughness: 0.35, metalness: 0.1 }),
    thkTile: new THREE.MeshStandardMaterial({ map: greenTileTex(), roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide }),
    thkWood: new THREE.MeshStandardMaterial({ color: '#5e3a24', roughness: 0.55 }),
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
    redCoping: new THREE.MeshStandardMaterial({ color: '#6e1f1c', roughness: 0.6 }), // maroon coping (Commons, Pagoda St name board 2023-11-09)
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

  // Maxwell MRT exits, Jinrikisha, mosques, Maxwell Chambers, Far East Square, parks: civicLandmarks.ts
  for (const r of buildCivicLandmarks(scene, opts)) footprints.push(r);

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
    // Detailed temple kit in a local frame: kit x = s (along the street), kit z = -d (towards the street)
    const tk = { hi: new Kit(), lo: new Kit(), both: new Kit() };
    const tkFrame = new THREE.Group();
    tkFrame.name = 'thianHockKeng';
    tkFrame.matrixAutoUpdate = false;
    tkFrame.matrix.makeBasis(new THREE.Vector3(U[0], 0, U[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-W[0], 0, -W[1])).setPosition(C[0], 0, C[1]);
    // gable roof over s0..s1, d0..d1; eaves at y0, ridge at y1 (ridge along s)
    const gable = (s0: number, s1: number, d0: number, d1: number, y0: number, y1: number, green = false) => {
      // Hokkien roof: terracotta glazed tile field with a green glazed eave band, eaves sweeping up
      // at the corners, a grey roll ridge rising into curled swallowtails
      const o = 1.3;
      const hgt = y1 - y0;
      const mid = (s0 + s1) / 2, dm = -(d0 + d1) / 2, half = (s1 - s0) / 2 + o;
      roof(tk.hi, tk.lo, tk.both, {
        x: mid, z: dm, ow: s1 - s0 + 2 * o, od: d1 - d0 + 2 * o, run: 1.3, y: y0, rise: hgt * 0.32, gable: hgt * 0.68,
        upturn: 0.75, horn: 0.45, ridgeAlongX: true, tint: green ? '#4f8a5e' : '#b0683c', edgeTint: green ? '#3a6e4a' : '#3f7c52', ridgeTint: '#bab7ac', soffitTint: '#5a3222', fasciaTint: '#2f6a4a',
        ridgeEnds: 'swallow', ridgeH: 0.45, figures: false,
      });
      const ry = y1 + 0.1 + 0.45 + 0.18;
      // flaming pearl at the ridge centre
      tk.both.add('gold', new THREE.SphereGeometry(0.28, 12, 9).translate(mid, ry + 0.65, dm), { tint: '#e8c050' });
      for (let k = 0; k < 6; k++) {
        const f = new THREE.ConeGeometry(0.07, 0.4, 4);
        f.rotateZ(((k - 2.5) / 2.5) * 0.9);
        f.translate(mid + Math.sin(((k - 2.5) / 2.5) * 0.9) * -0.3, ry + 0.95, dm);
        tk.hi.add('tile', f, { tint: '#d8562a' });
      }
      if (half > 4) {
        // twin glazed dragons on the ridge, heads turned to the pearl, bodies undulating outwards
        for (const sg of [-1, 1]) {
          const pts: THREE.Vector3[] = [];
          const span = Math.min(half * 0.75, 6);
          for (let k = 0; k <= 9; k++) {
            const sv = mid + sg * (0.75 + (k * span) / 9);
            pts.push(new THREE.Vector3(sv, ry + 0.75 + Math.sin(k * 1.15) * 0.32 - k * 0.025, dm + Math.sin(k * 0.8) * 0.16));
          }
          dragon(tk.hi, pts, { r: 0.15, body: '#3f8a5a', belly: '#d9b24a', fin: '#c94a2a', head: '#4f9a66' });
        }
      }
      // small glazed figurines along the ridge
      for (const sg of [-1, 1]) {
        const sv = mid + sg * half * 0.86;
        const f = Math.abs(sv - mid) / (half + 0.2);
        tk.hi.add('tile', new THREE.CylinderGeometry(0.08, 0.12, 0.42, 6).translate(sv, ry + Math.pow(f, 4) * 0.8 + 0.2, dm), { tint: '#3b7c7a' });
        tk.hi.add('tile', new THREE.SphereGeometry(0.09, 6, 5).translate(sv, ry + Math.pow(f, 4) * 0.8 + 0.5, dm), { tint: '#e0b84a' });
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
      // timber frame of the centre bay, gilt name board, open doorway into the dim, lamp-lit hall
      tk.both.box('timber', 1.45, 5.45, 0.25, -2.27, 0.75, -1.62, { tint: '#6a3e26', ao: (p) => 0.65 + 0.35 * Math.min(1, (p.y - 0.75) / 3) });
      tk.both.box('timber', 1.45, 5.45, 0.25, 2.27, 0.75, -1.62, { tint: '#6a3e26', ao: (p) => 0.65 + 0.35 * Math.min(1, (p.y - 0.75) / 3) });
      tk.both.box('timber', 3.1, 1.75, 0.25, 0, 4.45, -1.62, { tint: '#5a3420', ao: 0.8 });
      {
        const nb = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.9), new THREE.MeshStandardMaterial({ map: signboardTexture('天福宮'), roughness: 0.4, metalness: 0.2 }));
        nb.position.set(0, 5.95, 0.0);
        tkFrame.add(nb);
      }
      tk.both.room('darkLacquer', 3.1, 3.7, 5.6, 0, 0.75, -4.35, { tint: '#4a2c1c', ao: (p) => 0.35 + 0.4 * Math.max(0, Math.min(1, (-p.z - 1.6) / 5)) });
      {
        const back = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.6), new THREE.MeshStandardMaterial({ color: '#2a1810', emissive: '#c8702c', emissiveIntensity: 0.18, roughness: 1 }));
        registerNightGlow(back.material, 0.18, 1.1);
        back.position.set(0, 0.75 + 1.8, -6.9);
        tkFrame.add(back);
        tk.both.box('gold', 1.6, 1.4, 0.5, 0, 0.75, -6.5, { tint: '#c8963c', ao: 0.6 }); // altar
        tk.both.add('lantern', new THREE.SphereGeometry(0.26, 12, 8).translate(-0.8, 3.6, -4.5), { uv: 'keep' });
        tk.both.add('lantern', new THREE.SphereGeometry(0.26, 12, 8).translate(0.8, 3.6, -4.5), { uv: 'keep' });
      }
      // the painted door-god leaves stand swung open inside the reveal
      for (const sd of [0, 1] as const) {
        const leaf = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.7), new THREE.MeshStandardMaterial({ map: doorGodTexture(sd), roughness: 0.55, envMapIntensity: 0.6, side: THREE.DoubleSide }));
        const phi = 1.15;
        const hx = sd ? 1.52 : -1.52;
        leaf.rotation.y = sd ? -phi : phi;
        leaf.position.set(hx + (sd ? -1 : 1) * 0.75 * Math.cos(phi), 0.78 + 1.85, -1.55 - 0.75 * Math.sin(phi));
        tkFrame.add(leaf);
      }
      tk.both.box('granite', 3.6, 0.22, 0.4, 0, 0.75, -1.45, { tint: '#b9b5ac' }); // door sill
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
      // dressed granite column on a lotus-moulded base, with a capital block
      tk.both.cyl('granite', 0.27, 0.25, 4.0, sv, 1.1, -0.4, 16, { tint: '#6f6c67', ao: (p) => 0.7 + 0.3 * Math.min(1, (p.y - 0.75) / 2) });
      tk.both.add('granite', new THREE.LatheGeometry([[0.0, 0], [0.46, 0], [0.46, 0.12], [0.4, 0.2], [0.34, 0.3], [0.3, 0.36], [0.27, 0.36]].map(([r, h]) => new THREE.Vector2(r, h)), 16).translate(sv, 0.75, -0.4), { tint: '#a9a69e' });
      tk.both.box('granite', 0.62, 0.3, 0.62, sv, 4.95, -0.4, { tint: '#6a6762', ao: 0.7 });
      if (Math.abs(sv) < 5) {
        // carved granite dragon coiling down the door columns, head at the top
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 20; k++) {
          const a = k * 0.62 + (sv > 0 ? Math.PI : 0);
          pts.push(new THREE.Vector3(sv + Math.cos(a) * 0.36, 5.0 - k * 0.19, -0.4 + Math.sin(a) * 0.36));
        }
        dragon(tk.hi, pts, { r: 0.13, key: 'granite', body: '#7a7771', belly: '#8e8b84', fin: '#66635e', head: '#85827b', legs: true });
      }
      opts.collide([[x - 0.3, z - 0.3], [x + 0.3, z - 0.3], [x + 0.3, z + 0.3], [x - 0.3, z + 0.3]]);
    }
    // tiered front: tall centre roof, lower roofs over the side bays, lowest over the wings
    gable(-5.6, 5.6, -0.2, 12.5, 6.0, 8.2);
    gable(-11.8, -5.0, 0.2, 12.2, 5.25, 6.9, true);
    gable(5.0, 11.8, 0.2, 12.2, 5.25, 6.9, true);
    // carved timber architrave + gilt frieze across the whole verandah, so the roofs sit on the
    // facade with no daylight under the raised centre roof
    tk.both.box('timber', 34.5, 0.55, 0.45, 0, 4.95, -0.4, { tint: '#6a3e26', ao: 0.7 });
    tk.both.box('gold', 34.6, 0.14, 0.5, 0, 5.2, -0.4, { tint: '#b8903c', ao: 0.8 });
    tk.both.box('timber', 11.4, 1.15, 0.4, 0, 5.4, -0.25, { tint: '#5e3622', ao: 0.6 });
    for (let k = -5; k <= 5; k++) if (Math.abs(k) > 1) tk.hi.box('gold', 0.5, 0.7, 0.06, k * 1.0, 5.6, -0.03, { tint: '#c8a04a', ao: 0.75 });
    gable(-17, -11.6, 1.6, 11.6, 4.5, 5.8, true);
    gable(11.6, 17, 1.6, 11.6, 4.5, 5.8, true);
    // dark timber clerestory between the centre roof and the side roofs
    wall(B.thkBay, L(-5.6, 1.0), L(5.6, 1.0), 5.0, 6.6, [-W[0], -W[1]], 4, 5, 0);
    // Street View (Telok Ayer St frontage) shows exactly two large red silk lanterns, hung under the
    // eave either side of the central doorway in the centre bay
    for (const sv of [-1.9, 1.9]) {
      const prof: THREE.Vector2[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        prof.push(new THREE.Vector2(0.18 + 0.27 * Math.pow(Math.sin(Math.PI * t), 0.7), -0.36 + t * 0.72));
      }
      const lg = new THREE.LatheGeometry(prof, 40);
      const lp = lg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < lp.count; i++) {
        const k = 1 - 0.045 * Math.pow(Math.abs(Math.cos(Math.atan2(lp.getZ(i), lp.getX(i)) * 8)), 6);
        lp.setX(i, lp.getX(i) * k);
        lp.setZ(i, lp.getZ(i) * k);
      }
      lg.computeVertexNormals();
      tk.both.add('lantern', lg.translate(sv, 4.1, 0.2), { uv: 'keep' });
      tk.hi.cyl('gold', 0.2, 0.12, 0.1, sv, 4.44, 0.2, 12, { tint: '#d0a040' });
      tk.hi.cyl('gold', 0.12, 0.2, 0.1, sv, 3.66, 0.2, 12, { tint: '#d0a040' });
      tk.hi.cyl('redLacquer', 0.012, 0.012, 0.55, sv, 4.54, 0.2, 4, { tint: '#3a0a06' });
      tk.hi.add('redLacquer', new THREE.ConeGeometry(0.07, 0.42, 10, 1, true).translate(sv, 3.42, 0.2), { tint: '#c4180e' });
    }
    // stone lions either side of the steps
    for (const sg of [-1, 1]) {
      const [x, z] = L(sg * 4.3, -1.0);
      tk.both.box('granite', 1.05, 0.75, 1.3, sg * 4.3, GROUND, 1.0, { tint: '#aaa69e', ao: (p) => 0.7 + 0.3 * Math.min(1, (p.y - GROUND) / 0.75) });
      tk.both.box('granite', 1.15, 0.1, 1.4, sg * 4.3, GROUND + 0.75, 1.0, { tint: '#b5b1a8' });
      stoneLion(tk.hi, 'granite', sg * 4.3, GROUND + 0.85, 1.0, 0, 1.05, sg > 0, '#b3afa6');
      tk.lo.box('granite', 0.7, 1.1, 0.9, sg * 4.3, GROUND + 0.85, 1.0, { tint: '#b3afa6' });
      opts.collide([[x - 0.6, z - 0.6], [x + 0.6, z - 0.6], [x + 0.6, z + 0.6], [x - 0.6, z + 0.6]]);
    }
    // main hall behind the courtyard, and the rear hall
    bayWall(-12, 12, 16, 27, 6.0, B.thkBay);
    gable(-12, 12, 16, 27, 6.4, 9.4);
    gable(-6, 6, 16.5, 26.5, 8.6, 10.9);
    bayWall(-14, 14, 30, 39.5, 5.2, B.thkBay);
    gable(-14, 14, 30, 39.5, 5.6, 8.2, true);
    // courtyard paving
    cap(B.granite, rect(-12, 12, 12, 16), 0.77, true, 2.4);
    // forecourt: granite slabs and a row of bollards along the kerb, green iron railing at the verandah
    // forecourt: large weathered granite slabs laid in staggered courses
    for (let row = 0; row * 0.9 < FORE - 0.6; row++) {
      const z0 = 0.6 + row * 0.9;
      for (let sx = -20 + (row % 2) * 0.7; sx < 20; sx += 1.4) {
        const w = Math.min(1.38, 20 - sx);
        if (w < 0.2) continue;
        const v = 0.92 + Math.random() * 0.12;
        tk.both.box('granite', w - 0.02, 0.06, 0.88, sx + w / 2, GROUND, z0 + 0.45, { tint: new THREE.Color('#b7b3aa').multiplyScalar(v), ao: (p) => (p.y > GROUND + 0.05 ? 1 : 0.6) });
      }
    }
    for (let sv = -18; sv <= 18; sv += 2.4) {
      // dressed granite bollards with domed tops
      tk.both.cyl('granite', 0.16, 0.15, 0.78, sv, GROUND, FORE - 0.6, 12, { tint: '#b4b0a7', ao: (p) => 0.75 + 0.25 * Math.min(1, (p.y - GROUND) / 0.6) });
      tk.both.add('granite', new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(sv, GROUND + 0.78, FORE - 0.6), { tint: '#bcb8af' });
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
    {
      const tm = templeMaterials();
      tkFrame.add(tk.both.build(tm));
      const lod = new THREE.LOD();
      lod.addLevel(tk.hi.build(tm), 0);
      lod.addLevel(tk.lo.build(tm, false), 130);
      tkFrame.add(lod);
      tkFrame.updateMatrixWorld(true);
      extras.push(tkFrame);
      (window as any).__templeTris = { ...((window as any).__templeTris || {}), thianHockKeng: { near: Math.round(tk.both.tris + tk.hi.tris), far: Math.round(tk.both.tris + tk.lo.tris) } };
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Sri Mariamman Temple: cream boundary wall with reclining Nandi bulls along its top, the
  // six-storey gopuram over the South Bridge Rd entrance (painted figures in tiered niches,
  // barrel-vaulted crown with gold kalasams), the mandapam hall and vimanam domes behind.
  {
    const r = MARIAMMAN;
    footprints.push(r);
    const mk = { both: new Kit() };
    const WALL = 4.2;
    prismWalls(B.templeWall, r, 0, WALL, 4, WALL);
    prismWalls(B.redCoping, offsetRing(r, 0.18), WALL - 0.45, WALL, 1, 1);
    cap(B.granite, r, GROUND + 0.01, true, 2.4);
    // Nandi bulls in pairs at the wall corners (Commons, Sri Mariamman 2013; Pagoda St 2023-11-09), not in a row
    for (let i = 0; i < r.length; i++) {
      const p = r[(i + r.length - 1) % r.length], a = r[i], c = r[(i + 1) % r.length];
      const d0 = Math.atan2(a[1] - p[1], a[0] - p[0]), d1 = Math.atan2(c[1] - a[1], c[0] - a[0]);
      let turn = Math.abs(d1 - d0);
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (turn < 0.6) continue;
      for (const [q, sg] of [[p, -1], [c, 1]] as const) {
        const L = Math.hypot(q[0] - a[0], q[1] - a[1]);
        if (L < 2.5) continue;
        const t = 1.1 / L;
        const x = a[0] + (q[0] - a[0]) * t, z = a[1] + (q[1] - a[1]) * t;
        const rot = -Math.atan2(q[1] - a[1], q[0] - a[0]);
        nandi(mk.both, x, WALL, z, rot + (sg > 0 ? Math.PI / 2 : -Math.PI / 2), 0.95);
      }
    }
    // Gopuram straddling the east (South Bridge Rd) wall
    const f0: [number, number] = [-95.19, 175.28], f1: [number, number] = [-99.09, 192.64];
    const fl = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]);
    const ux = (f1[0] - f0[0]) / fl, uz = (f1[1] - f0[1]) / fl;
    let nx = uz, nz = -ux; // outward (toward the road, -X)
    if (nx > 0) { nx = -nx; nz = -nz; }
    const gx = (f0[0] + f1[0]) / 2 + nx * 0.3, gz = (f0[1] + f1[1]) / 2 + nz * 0.3; // gateway stands proud of the jagged OSM frontage
    const rot = -Math.atan2(uz, ux);
    {
      // detailed gopuram in a local frame: x along the frontage, +z out to South Bridge Rd
      const g = new THREE.Group();
      g.name = 'sriMariammanGopuram';
      let ax = new THREE.Vector3(ux, 0, uz);
      const outN = new THREE.Vector3(nx, 0, nz);
      if (new THREE.Vector3().crossVectors(ax, new THREE.Vector3(0, 1, 0)).dot(outN) < 0) ax = ax.negate();
      g.matrixAutoUpdate = false;
      g.matrix.makeBasis(ax, new THREE.Vector3(0, 1, 0), outN).setPosition(gx, 0, gz);
      const gk = { hi: new Kit(), lo: new Kit(), both: new Kit() };
      gopuram(gk.hi, gk.lo, gk.both, { w: 11, d: 7, baseH: 5.6, tiers: 6, tierH: 1.55, text: 'SRI MARIAMMAN' });
      for (const e of gopuramExtras.splice(0)) g.add(e);
      const tm = templeMaterials();
      g.add(gk.both.build(tm));
      const lod = new THREE.LOD();
      lod.addLevel(gk.hi.build(tm), 0);
      lod.addLevel(gk.lo.build(tm, false), 120);
      g.add(lod);
      g.updateMatrixWorld(true);
      extras.push(g);
      (window as any).__templeTris = { ...((window as any).__templeTris || {}), mariammanGopuram: { near: Math.round(gk.both.tris + gk.hi.tris), far: Math.round(gk.both.tris + gk.lo.tris) } };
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
    {
      const tm = templeMaterials();
      const grp = new THREE.Group();
      grp.name = 'sriMariammanDetail';
      grp.add(mk.both.build(tm));
      extras.push(grp);
      (window as any).__templeTris = { ...((window as any).__templeTris || {}), mariammanWall: { near: Math.round(mk.both.tris) } };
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
    mesh.name = 'landmark_' + k;
    root.add(mesh);
    for (const g of geos) g.dispose();
  }
  for (const e of extras) root.add(e);
  scene.add(root);
  return footprints;
}
