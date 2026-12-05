import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from './hawkerArt';
import { graniteSlabTexture } from './streetscape';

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
const VENT: Ring = [[-67.4, -22.0], [-75.3, -29.1], [-70.1, -34.8], [-62.2, -27.6]];
const LAWN: Ring = [
  [-66.3, -58.2], [-59.1, -50.7], [-72.1, -39.1], [-63.4, -30.5], [-57.2, -36.2], [-44.0, -23.4],
  [-38.5, -28.1], [-26.6, -21.0], [-20.9, -30.4], [-53.9, -69.6],
];
const KADA_LAWN: Ring = [[-92.8, -61.5], [-90.6, -66.7], [-86.3, -70.5], [-81.5, -71.1], [-81.6, -76.0], [-77.1, -77.8], [-79.7, -82.5], [-95.9, -74.9]];
const CARPARK: Ring = [[-56.4, -5.8], [-69.7, -17.9], [-55.8, -33.0], [-42.5, -20.9]];

/** Building footprints rebuilt here: the tile mask clips the photogrammetry inside them. */
export const LANDMARK_FOOTPRINTS: Ring[] = [EXIT2, EXIT1, EXIT3, EXIT3_CANOPY, VENT, JINRIKISHA];

// OSM building centroids (as stored in chinatown_real.json) that these landmarks replace, so the
// shophouse / plain-building layers and the kept-tile set leave them alone.
const SITE_CENTRES: [number, number][] = [
  [-31.7, -2.2], // Exit 2
  [36.7, 7.6], // Exit 1
  [157.9, -79.9], // Exit 3
  [145.9, -50.9], // Exit 3 canopy
  [-68.8, -28.4], // ventilation building
  [72.6, -82.4], // Jinrikisha Station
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
      vent?: { x: number; z: number; w: number; d: number; h: number; rot: number };
    }
  ) => {
    footprints.push(ring);
    opts.collide(ring);
    // granite plinth
    const plinth = offsetRing(ring, 0.6);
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
        const mx = (p0[0] + p1[0]) / 2 + n[0] * (o.overhang + 2.2), mz = (p0[1] + p1[1]) / 2 + n[1] * (o.overhang + 2.2);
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
        const fx = (p0[0] + p1[0]) / 2 + n[0] * (o.overhang + 0.03), fz = (p0[1] + p1[1]) / 2 + n[1] * (o.overhang + 0.03);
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
    const can = offsetRing(ring, o.overhang);
    cap(B.soffit, can, o.h, false, 2);
    prismWalls(B.white, can, o.h, o.h + 0.85, 1, 1);
    cap(o.greenRoof ? B.green : B.roof, offsetRing(can, -0.04), o.h + 0.78, true, 4);
    // slim columns holding the overhang at the vertices
    for (const p of can) cyl(B.steel, 0.12, 0.12, o.h - GROUND, p[0], (o.h + GROUND) / 2, p[1], 8);
    // ventilation shaft rising through the canopy
    if (o.vent) {
      const v = o.vent;
      box(B.louvre, v.w, v.h, v.d, v.x, v.h / 2, v.z, v.rot, 1.2);
      box(B.white, v.w + 0.3, 0.4, v.d + 0.3, v.x, v.h + 0.2, v.z, v.rot);
      box(B.brown, v.w + 0.05, 0.6, v.d + 0.05, v.x, v.h - 1.2, v.z, v.rot);
    }
  };

  // Maxwell Exit 2: South Bridge Rd / Maxwell Rd junction, beside the bus stop
  station(EXIT2, {
    h: 5.2,
    glassEdges: [0, 5, 1],
    greenEdges: [2, 4],
    mouthEdge: 0,
    overhang: 2.2,
    exit: '2',
    greenRoof: true,
    vent: { x: -40.5, z: 1.5, w: 9, d: 5.5, h: 9.5, rot: -0.56 },
  });
  // Maxwell Exit 1: Kreta Ayer Rd side, by the Buddha Tooth Relic Temple
  station(EXIT1, { h: 4.8, glassEdges: [3, 0], mouthEdge: 2, overhang: 1.8, exit: '1', greenRoof: true });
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
    cap(B.terracotta, offsetRing(r, -0.4), H - 0.5, true, 3);
    prismWalls(B.plaster, offsetRing(r, -0.4), H - 0.5, H, 1, 1);
    prismWalls(B.plaster, offsetRing(r, 0.12), H - 0.9, H - 0.6, 1, 1); // projecting cornice
    cap(B.plaster, offsetRing(r, 0.12), H - 0.6, true, 1);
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
      B.dome.add(g);
    }
    // lantern + finial
    oct(0.55, 1.1, H + 3.35 + (R - 0.45) * 0.92, B.plaster, 8, 1);
    {
      const y0 = H + 3.35 + (R - 0.45) * 0.92 + 1.1;
      const g = new THREE.ConeGeometry(0.7, 0.9, 8);
      g.translate(tx, y0 + 0.45, tz);
      B.dome.add(g);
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
