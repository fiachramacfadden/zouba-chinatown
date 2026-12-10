// Hero taxi cabin: floor, mats, roof trim, mirror and parcel shelf, and the assembly of seats, dashboard and
// taxi equipment. The body shell, door cards, headliner, pillar trims and glass belong to the shell builder.
import * as THREE from 'three';
import type { HeroPart, MatKey } from './types';
import { DRIVE } from './types';
import { G, Kit, ax, bezel, box, bump, cardDepth, clamp, cmat, cyl, decal, doorBZ, doorFrontZ, doorRearZ, grid, lathe, lerp, liningSlope, liningY, normalTex, path, prism, rbox, rng, rpoly, rrect, screenIn, shelfTop, sidePt, skinX, sstep, tex, tnoise, topF, trimDepth, tube, buildSeats } from './seats';
import type { P2, V3 } from './seats';
import { M4, dashSteps, key, label, mDashLow, mDashLowScuffed, wheelMatrix } from './dash';
import { buildTaxiKit, mPrint, prn } from './taxiKit';
import { buildDoorCards } from './doorCards';
import { cabinLightSteps } from './cabinLight';
import { behind, cast, skinFrame } from './place';
import { ROW } from './skin';
import { AXLE_R, WHEEL_Y } from './spec';

export { setSpeedDisplay, wheelMatrix } from './dash';

type Mat = MatKey | THREE.Material;
const { T4, tr, rotX, rotY, rotZ } = M4;

const mCarpet = () => cmat('carpetPile', () => {
  const a = tnoise(256, 31), b = tnoise(64, 32);
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: 1, sheen: 0.3, sheenRoughness: 0.9, sheenColor: new THREE.Color('#3a3c40'),
    map: tex('carpetC', 256, 256, (c, w) => { const im = c.createImageData(w, w), r = rng(41); for (let i = 0; i < w * w; i++) { const v = 22 + r() * 20 + 8 * b((i % w) / w, Math.floor(i / w) / w); im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v + 2; im.data[i * 4 + 3] = 255; } c.putImageData(im, 0, 0); }, { repeat: 1 / 0.06 }),
    normalMap: normalTex('carpetN', 256, (x, y) => a(x, y) + 0.5 * b(x, y), 3.2, 1 / 0.06),
  });
});
/** Rubber mat: diamond tread, with road dust and scuffs worked into it. */
const mMat = () => cmat('floorMat', () => new THREE.MeshPhysicalMaterial({
  color: '#ffffff', roughness: 0.82,
  map: tex('matC', 512, 512, (c, w) => {
    c.fillStyle = '#121213'; c.fillRect(0, 0, w, w);
    const r = rng(51);
    for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * w, s = 30 + r() * 90, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, `rgba(96,86,70,${0.05 + r() * 0.1})`); g.addColorStop(1, 'rgba(96,86,70,0)'); c.fillStyle = g; for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) c.fillRect(x - s + dx, y - s + dy, s * 2, s * 2); }
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(150,140,120,${r() * 0.12})`; c.fillRect(r() * w, r() * w, 1 + r() * 2, 1 + r() * 2); }
  }, { repeat: 1 / 0.42 }),
  normalMap: normalTex('matN', 128, (x, y) => { const u = (x + y) * 4, v = (x - y) * 4, fu = Math.abs((u % 1) - 0.5), fv = Math.abs((v % 1) - 0.5); return Math.min(1, Math.min(fu, fv) * 9); }, 3.5, 1 / 0.055),
}), 'tread');
const mMirror = () => cmat('mirrorGlass', () => new THREE.MeshPhysicalMaterial({ color: '#dfe6ea', metalness: 1, roughness: 0.015 }));
const mLampLens = () => cmat('lampLens', () => new THREE.MeshPhysicalMaterial({ color: '#f4f2ea', roughness: 0.25, transmission: 0, emissive: '#fff6e0', emissiveIntensity: 0.08, clearcoat: 1, clearcoatRoughness: 0.1, normalMap: normalTex('lensN', 64, (x, y) => Math.sin(x * Math.PI * 16) * 0.5 + Math.sin(y * Math.PI * 16) * 0.5, 1.4, 1 / 0.012) }));
const mVisor = () => cmat('visorCloth', () => new THREE.MeshPhysicalMaterial({ color: '#b3b1aa', roughness: 0.96, normalMap: normalTex('visorN', 128, (() => { const a = tnoise(128, 61); return (x: number, y: number) => a(x, y); })(), 1.6, 1 / 0.03) }));

/** Hard trim of the pillars and roof rails: pale grey with a fine grain, like the lining it meets. */
const mPillar = () => cmat('pillarTrim', () => { const a = tnoise(180, 71), b = tnoise(47, 72); return new THREE.MeshPhysicalMaterial({ color: '#b3b1aa', roughness: 0.8, normalMap: normalTex('pillarN', 256, (x, y) => a(x, y) * 0.6 + b(x, y) * 0.4, 1.6, 1 / 0.04), normalScale: new THREE.Vector2(0.3, 0.3) }); });
/** Lower hard trim (kick panels, B-pillar foot, sill plates): dark grained plastic. */
const mLower = () => mDashLowScuffed();
/** Felt lining of the luggage space. */
const mFelt = () => cmat('bootFelt', () => { const a = tnoise(200, 81); return new THREE.MeshPhysicalMaterial({ color: '#1d1e20', roughness: 1, sheen: 0.25, sheenRoughness: 0.9, sheenColor: new THREE.Color('#45474b'), normalMap: normalTex('feltN', 256, (x, y) => a(x, y), 2.2, 1 / 0.05) }); });

/** Ribbed tread strip of the sill plates. */
const mTread = () => cmat('sillTread', () => new THREE.MeshPhysicalMaterial({ color: '#2b2c2f', roughness: 0.55, normalMap: normalTex('treadN', 64, (x, y) => Math.min(1, Math.abs(Math.sin(y * Math.PI * 8)) * 2.4), 3, 1 / 0.04) }));
/** Door waist capping: the soft-touch skin of the door cards. */
const mCapping = () => cmat('doorCapping', () => { const a = tnoise(96, 91), b = tnoise(200, 92); return new THREE.MeshPhysicalMaterial({ color: '#1d1e21', roughness: 0.85, normalMap: normalTex('cappingN', 256, (x, y) => a(x, y) * 0.5 + b(x, y) * 0.5, 2, 1 / 0.045), normalScale: new THREE.Vector2(0.4, 0.4) }); });

const FLOOR_HW = 0.805, LINING_IN = 0.033;
/** Height of the carpet at (x, z): footwells, tunnel, the toe board rising to the firewall, the inner sills. */
function floorY(x: number, z: number) {
  const rear = sstep(-0.1, -0.3, z), a = Math.abs(x);
  let y = lerp(DRIVE.floorY, 0.25, rear) - 0.003;
  y += 0.062 * sstep(0.135, 0.085, a);
  y += Math.max(0, z - 0.74) * 1.15 + 0.03 * sstep(0.7, 0.78, z) - 0.03;
  y += 0.02 * sstep(0.7, 0.745, a);
  return y;
}
/** Carpeted floor: footwells, tunnel, toe board up to the firewall, out to the sills and back under the rear seat. */
function floor(k: Kit) {
  const g = grid((u, v) => { const x = lerp(-FLOOR_HW, FLOOR_HW, u), z = lerp(1.3, -1.02, v); return [x, floorY(x, z), z]; }, k.n(36, 8), k.n(44, 8), false, (u, v) => [u * 1.61, v * 2.32]);
  k.put(mCarpet(), g);
  // the pan under it, so nothing shows through from below the car
  k.put('underbody', grid((u, v) => { const z = lerp(1.32, -2.18, v), hw = z > 1.0 || (z < -1.0 && z > -1.75) ? 0.6 : 0.8; return [lerp(-hw, hw, u), 0.225 + Math.max(0, z - 0.8) * 0.9, z]; }, 2, 40, true));
}

/** 0 in the middle of a strip, rising like the quarter of a circle to 1 over the last `w` of it at either end (t = 0..1). */
const edgeRoll = (t: number, w: number) => { const e = clamp(1 - Math.min(t, 1 - t) / w), c = 1 - Math.sqrt(Math.max(0, 1 - e * e)); return c; };
const endRoll = (t: number, w: number) => { const e = clamp(1 - (1 - t) / w); return 1 - Math.sqrt(Math.max(0, 1 - e * e)); };
/** Row of the skin's chart that passes height/length z on column J. */
function rowAt(z: number, J: number) {
  let a: number = ROW.FK, b: number = ROW.R5;
  for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (skinFrame(m, J).p[2] > z) a = m; else b = m; }
  return (a + b) / 2;
}
/** Put a left-hand part on both sides. */
const both = (k: Kit, m: Mat, g: G) => { k.put(m, g.mirror()); k.put(m, g); };

/** Fixed side trims that close the cabin against the shell: screen pillars, roof rails, centre pillars, kick
 *  panels, quarter trims, sill plates. All lie a set depth inside the skin (place.ts), overlapping the door
 *  aperture flanges, so they follow the body wherever it is re-measured. */
function sideTrims(k: Kit) {
  const hero = k.hero;
  // The pillars and rails are tight rolls of the skin, so a plain offset of them would fold over itself: each
  // section is instead bridged between lines of the skin (the glass edge or the lining on one side, the door
  // frame on the other), bowed toward the cabin.
  const bridge = (I: number, pts: [number, number][], bow: number, at: number, n: number): V3[] => {
    const fr = pts.map(([J]) => skinFrame(I, J)), P = fr.map((f, i) => behind(f, pts[i][1]));
    const a = fr[at], b = fr[at + 1], l = Math.hypot(a.n[0] + b.n[0], a.n[1] + b.n[1], a.n[2] + b.n[2]) || 1;
    const M: V3 = [(P[at][0] + P[at + 1][0]) / 2 - ((a.n[0] + b.n[0]) / l) * bow, (P[at][1] + P[at + 1][1]) / 2 - ((a.n[1] + b.n[1]) / l) * bow, (P[at][2] + P[at + 1][2]) / 2 - ((a.n[2] + b.n[2]) / l) * bow];
    return path([...P.slice(0, at + 1), M, ...P.slice(at + 1)], n);
  };
  const loft = (I0: number, I1: number, nI: number, sec: (I: number) => V3[], uvw: number) => {
    const rows: V3[][] = [];
    for (let i = 0; i <= nI; i++) rows.push(sec(lerp(I0, I1, i / nI)));
    const nv = rows[0].length - 1;
    return grid((u, v) => rows[Math.round(u * nI)][Math.round(v * nv)], nI, nv, false, (u, v) => [u * uvw, v * 0.16]);
  };
  // ---- screen pillar: from the glass edge, round the pillar, over the door-frame flange, rolled back to the door glass
  both(k, mPillar(), loft(ROW.FK + 0.7, ROW.M1 + 0.5, k.n(40, 10), (I) => bridge(I, [[3.47, 0.0065], [3.53, 0.036], [4.47, 0.06], [4.57, 0.02]], 0.014, 1, hero ? 18 : 8), 1.1));
  // ---- roof rail: from the lining down over the head of the door apertures; behind the rear door it widens into the
  //      rear pillar cover, from inside the edge of the backlight to under the quarter glass
  both(k, mPillar(), loft(ROW.M1 + 0.3, ROW.R3 - 0.02, k.n(64, 12), (I) => {
    const tg = sstep(ROW.RK + 0.2, ROW.RK + 0.75, I), Jb = lerp(4.42, 4.8, tg);
    return bridge(I, [[lerp(3.78, 2.82, tg), lerp(0.034, 0.056, tg)], [Jb, lerp(0.062, 0.058, tg)], [Jb + 0.09, lerp(0.018, 0.05, tg)]], 0.01 + 0.02 * tg, 0, hero ? 16 : 8);
  }, 2.2));
  // ---- rear header: the lining carried down over the head of the tailgate opening to the glass
  {
    // (generous: the aperture flange of the shell wanders several centimetres about the cut line)
    const I0 = ROW.RK - 0.18, I1 = ROW.RK + 0.86;
    const g = grid((u, v) => behind(skinFrame(lerp(I0, I1, u), lerp(0, 3.2, v)), lerp(0.033, 0.054, sstep(0, 0.22, u)) - 0.034 * endRoll(u, 0.15)), k.n(12, 4), k.n(24, 6), false, (u, v) => [u * 0.26, v * 0.62]);
    both(k, mPillar(), g);
  }
  // ---- finisher under the foot of the backlight, from the glass down to the luggage cover
  {
    const I0 = ROW.R3 - 0.42, I1 = ROW.R3 + 0.27;
    const g = grid((u, v) => behind(skinFrame(lerp(I0, I1, u), lerp(0, 3.25, v)), 0.052 - 0.04 * (1 - Math.sqrt(1 - clamp(1 - u / 0.2) ** 2))), k.n(8, 3), k.n(24, 6), false, (u, v) => [u * 0.18, v * 0.62]);
    both(k, 'blackGrain', g);
  }
  // ---- centre pillar: pale above the belt, dark below, behind the edges of both door cards
  {
    const hw = (y: number) => lerp(0.092, 0.064, sstep(0.75, 1.02, y));
    const pt = (u: number, y: number): V3 => {
      const w = hw(y), z = doorBZ(y) - 0.004 + lerp(w, -w, u);
      return sidePt(z, y, trimDepth(y) - (trimDepth(y) - 0.022) * edgeRoll(u, 0.16));
    };
    const piece = (y1: number, y0: number, n: number, m: Mat) => both(k, m, grid((u, v) => pt(u, lerp(y1, y0, v)), k.n(10, 4), k.n(n, 4), false, (u, v) => [u * 0.14, v * (y1 - y0)]));
    piece(1.345, 0.925, 16, mPillar());
    piece(0.925, 0.262, 18, mLower());
    if (hero) both(k, 'primerBlack', tube(Array.from({ length: 9 }, (_, i) => { const q = pt(0.1 + 0.1 * i, 0.925); return [q[0] - 0.0004, q[1], q[2]] as V3; }), 0.0009, 4, false));
  }
  // ---- divider post at the leading edge of the front door glass, from the belt up into the screen pillar
  {
    const g = grid((u, v) => { const y = lerp(1.1, 0.846, v), z = doorFrontZ(y) + lerp(0.05, -0.05, u); return sidePt(z, y, 0.06 - 0.04 * edgeRoll(u, 0.2)); }, k.n(8, 4), k.n(10, 4), false, (u, v) => [u * 0.1, v * 0.26]);
    both(k, 'blackGrain', g);
  }
  // ---- kick panel ahead of the front door, drawing in round the wheel housing under the dashboard
  {
    const g = grid((u, v) => {
      const y = lerp(0.842, 0.262, v), zd = doorFrontZ(y) - 0.02, z = lerp(1.32, zd, u);
      const q = sidePt(Math.min(z, 1.05), y, trimDepth(y) - (trimDepth(y) - 0.03) * endRoll(u, 0.12));
      return [lerp(q[0], Math.min(q[0], 0.7), sstep(1.02, 1.16, z)), y, z];
    }, k.n(14, 5), k.n(14, 5), false, (u, v) => [u * 0.4, v * 0.64]);
    both(k, mLower(), g);
  }
  // ---- quarter trim behind the rear door: pillar above the luggage cover, felt below it, round the wheel housing
  {
    const zr = -2.06;
    const top = (z: number) => skinFrame(rowAt(z, 4.7), 4.7).p[1] - 0.004;
    const pt = (u: number, v: number, y1: (z: number) => number, y0: number): V3 => {
      let y = lerp(y1(-1.5), y0, v), z = 0;
      for (let i = 0; i < 3; i++) { z = lerp(doorRearZ(y) + 0.042, zr, u); y = lerp(y1(z), y0, v); }
      const d = trimDepth(y) - (trimDepth(y) - 0.03) * (1 - Math.sqrt(Math.max(0, 1 - clamp(1 - u / 0.07) ** 2)));
      return sidePt(z, y, d);
    };
    both(k, mPillar(), grid((u, v) => pt(u, v, top, 0.99), k.n(22, 6), k.n(8, 3), false, (u, v) => [u * 0.8, v * 0.2]));
    both(k, mFelt(), grid((u, v) => pt(u, v, () => 0.99, 0.5), k.n(22, 6), k.n(10, 3), false, (u, v) => [u * 0.9, v * 0.5]));
  }
  // ---- rear wheel housings: a felt-covered drum over each wheel, standing in from the body side
  {
    const R = 0.405, x0 = 0.655, x1 = 0.86, n = k.n(28, 8);
    const drum = grid((u, v) => { const a = lerp(-0.25, Math.PI + 0.25, u); return [lerp(x0 + 0.02, x1, v), WHEEL_Y + R * Math.sin(a), AXLE_R + R * Math.cos(a)]; }, n, 2, true, (u, v) => [u * 1.3, v * 0.2]);
    const cap = new G(), c = cap.v(x0, WHEEL_Y, AXLE_R, 0, 0);
    for (let i = 0; i <= n; i++) { const a = lerp(-0.25, Math.PI + 0.25, i / n); cap.v(x0, WHEEL_Y + (R - 0.02) * Math.sin(a), AXLE_R + (R - 0.02) * Math.cos(a), Math.cos(a) * 0.4, Math.sin(a) * 0.4); }
    for (let i = 0; i < n; i++) cap.tri(c, c + 1 + i, c + 2 + i);
    const lip = grid((u, v) => { const a = lerp(-0.25, Math.PI + 0.25, u), t = (v * Math.PI) / 2, r = R - 0.02 + 0.02 * Math.sin(t), x = x0 + 0.02 * (1 - Math.cos(t)); return [x, WHEEL_Y + r * Math.sin(a), AXLE_R + r * Math.cos(a)]; }, n, 4, true, (u, v) => [u * 1.3, v * 0.03]);
    both(k, mFelt(), drum); both(k, mFelt(), cap); both(k, mFelt(), lip);
  }
  // ---- sill plates in the door openings: grained, with a ribbed tread strip
  for (const [z0, z1] of [[-0.215, 0.875], [-0.94, -0.275]]) {
    const len = z0 - z1, zc = (z0 + z1) / 2;
    const plate = box(ax(0.7, 0.834, 3, 0.007, 2), ax(0.238, 0.268, 1, 0.007, 2), ax(-Math.abs(len) / 2, Math.abs(len) / 2, k.n(10, 2), 0.01, 2), 0.007).warp((p) => [p[0], p[1] + 0.003 * sstep(0.83, 0.72, p[0]), p[2] + zc]);
    both(k, mLower(), plate);
    if (k.lod <= 1) both(k, mTread(), rbox(0.05, 0.003, Math.abs(len) - 0.12, 0.001, 1, 1).at(0.775, 0.2705, zc));
  }
}

/** Luggage space behind the rear seat: floor, the wall under the tailgate opening. */
function boot(k: Kit) {
  const wallZ = (x: number, y: number) => cast('rear', Math.abs(x), y).p[2] + 0.05;
  const FY = 0.56;
  k.put(mFelt(), grid((u, v) => { const x = lerp(-0.8, 0.8, u), zb = wallZ(x, FY + 0.04); return [x, FY, lerp(-1.24, zb, v)]; }, k.n(16, 6), k.n(8, 3), false, (u, v) => [u * 1.7, v * 0.9]));
  k.put('blackGrain', grid((u, v) => { const x = lerp(-0.8, 0.8, u), y = lerp(0.7, FY - 0.01, v); return [x, y, wallZ(Math.min(0.78, Math.abs(x)), Math.min(y, 0.66))]; }, k.n(16, 6), 3, true, (u, v) => [u * 1.6, v * 0.14]));
}

/** Waist cappings of the doors: the inner glass seal and the roll of trim that carries the door card up to the
 *  glass, covering the door's inner panel. They belong to the doors and swing with them. */
function doorCappings(k: Kit) {
  const JT = 5.79, J1 = 6.46;
  const cap = (zf: number, zb: number, node: 'doorFL' | 'doorRL') => {
    const I0 = rowAt(zf, 6.1), I1 = rowAt(zb, 6.1), n = k.n(Math.round(Math.abs(zf - zb) / 0.035), 6);
    // v 0..0.22: the top face from the glass in to the roll; then down the inner face to the head of the door card
    const pt = (u: number, v: number): V3 => {
      const I = lerp(I0, I1, u);
      if (v < 0.22) { const t = (v / 0.22) * (Math.PI / 2); return behind(skinFrame(I, JT + 0.035 * (1 - Math.cos(t))), 0.0075 + 0.0505 * Math.sin(t)); }
      const w = (v - 0.22) / 0.78, f = skinFrame(I, lerp(JT + 0.035, J1, w));
      return behind(f, 0.058 + Math.max(0, cardDepth(f.p[1]) + 0.004 - 0.058) * sstep(0.3, 0.78, w));
    };
    const mk = (v0: number, v1: number, nv: number) => grid((u, v) => pt(u, lerp(v0, v1, v)), n, nv, false, (u, v) => [u * Math.abs(zf - zb), lerp(v0, v1, v) * 0.14]);
    // the dark backing seen through the glass from outside
    const backing = grid((u, v) => behind(skinFrame(lerp(I0, I1, u), lerp(JT - 0.02, 5.93, v)), 0.011), n, 1, true);
    const right = (node === 'doorFL' ? 'doorFR' : 'doorRR') as 'doorFR' | 'doorRR';
    for (const [m, g] of [['rubber', mk(0, 0.1, 2)], [mCapping(), mk(0.1, 1, k.n(14, 5))], ['primerBlack', backing]] as [Mat, G][]) { k.put(m, g.mirror(), right); k.put(m, g, node); }
  };
  cap(doorFrontZ(0.86) - 0.04, doorBZ(0.96) + 0.036, 'doorFL');
  cap(doorBZ(0.99) - 0.036, doorRearZ(1.09) + 0.05, 'doorRL');
}

function mats(k: Kit) {
  if (k.lod > 1) return;
  const hero = k.hero;
  const one = (cx: number, cz: number, o: P2[], driver: boolean) => {
    const M = T4(tr(cx, (cz > 0 ? DRIVE.floorY : 0.25) - 0.002, cz), rotX(-Math.PI / 2));
    k.put(mMat(), prism(o, 0, 0.005, 0.0015).xf(M));
    k.put('rubberMat', bezel(o, [[-0.001, 0], [-0.001, 0.009], [0.0005, 0.011], [0.004, 0.011], [0.006, 0.009], [0.008, 0.0052]]).xf(M));
    if (driver) {
      // heel pad with ribs, worn under the right heel
      const hp = rrect(0.19, 0.17, 0.015, 4);
      k.put('rubberMat', prism(hp, 0.004, 0.0075, 0.001).at(-0.035, -0.07, 0).xf(M));
      if (hero) for (let i = 0; i < 9; i++) k.put(i > 2 && i < 6 ? cmat('rubberWorn2', () => new THREE.MeshPhysicalMaterial({ color: '#19191a', roughness: 0.5 })) : 'rubber', rbox(0.165, 0.008, 0.0028, 0.001, 1, 1).at(-0.035, -0.14 + i * 0.0175, 0.008).xf(M));
    } else if (hero) k.put(mPrint(), decal(0.06, 0.024, prn('matTag')).at(0, o[0][1] > 0 ? -0.16 : 0.16, 0.0054).xf(M));
    if (hero) for (const s of [-1, 1]) {
      // retaining clips at the rear edge
      if (cz > 0) k.put('blackGrain', lathe([[0, 0], [0.011, 0], [0.012, 0.0015], [0.0105, 0.004], [0.005, 0.0052], [0, 0.0052]], 14).rx(Math.PI / 2).at(s * 0.11, -0.185, 0.005).xf(M));
    }
  };
  // outlines are drawn in (x, -z): +y of the outline points to the rear of the car
  const front = (s: number) => rpoly(s < 0 ? [[-0.2, -0.22], [0.21, -0.22], [0.215, 0.05], [0.185, 0.215], [-0.19, 0.215], [-0.215, 0.0]] : [[-0.21, -0.22], [0.2, -0.22], [0.215, 0.0], [0.19, 0.215], [-0.185, 0.215], [-0.215, 0.05]], 0.03, 4);
  one(-0.4, 0.5, front(-1), true);
  one(0.4, 0.5, front(1), false);
  const rear = rpoly([[-0.2, -0.18], [0.2, -0.18], [0.2, 0.2], [-0.2, 0.2]], 0.035, 4);
  one(-0.41, -0.455, rear, false);
  one(0.41, -0.455, rear, false);
}

function roofTrim(k: Kit) {
  if (k.lod > 1) return;
  const hero = k.hero;
  // sun visors, folded up against the lining
  for (const s of [-1, 1]) {
    const VZ = 0.222, M = T4(tr(s * 0.385, liningY(0.385, VZ) - 0.0155, VZ), rotX(Math.atan(-liningSlope(0.385, VZ - 0.08, 0.07))));
    const pad = box(ax(-0.185, 0.185, k.n(8, 2), 0.012, hero ? 3 : 2), ax(-0.0115, 0.0115, 1, 0.01, hero ? 3 : 2), ax(-0.16, 0, k.n(5, 2), 0.012, hero ? 3 : 2), 0.012).warp((p) => [p[0] + (p[2] < -0.1 ? -s * 0.02 * sstep(-0.1, -0.16, p[2]) * sstep(-s * 0.05, s * 0.18, p[0]) : 0), p[1], p[2]]);
    k.put(mVisor(), pad.xf(M));
    // hinge arm at the outboard end, clip inboard
    k.put('plasticLight', tube(path([[s * 0.195, 0.004, -0.012], [s * 0.21, 0.006, -0.008], [s * 0.222, 0.016, 0.0]], 8), 0.0055, 8).xf(M));
    k.put('plasticLight', lathe([[0.02, 0], [0.019, -0.006], [0.012, -0.011], [0, -0.012]], hero ? 20 : 8).cr(60).flip().at(s * 0.222, 0.027, 0).xf(M));
    k.put('plasticLight', rbox(0.022, 0.018, 0.02, 0.005, 1, 2).at(-s * 0.175, 0.012, -0.01).xf(M));
    k.put('plasticLight', tube([[-s * 0.185, 0.002, -0.01], [-s * 0.16, 0.002, -0.01]], 0.004, 8).xf(M));
    if (s < 0) {
      // ticket strap with a car-park receipt tucked under it
      k.put('fabricDark', rbox(0.018, 0.0255, 0.165, 0.002, 1, 1).at(0.06, 0, -0.08).xf(M));
      k.put(mPrint(), decal(0.1, 0.052, prn('ticket')).rx(Math.PI / 2).ry(0.12).at(0.045, -0.0122, -0.085).xf(M));
    } else if (k.lod <= 1) {
      // vanity mirror lid
      const L = T4(M, tr(0.01, -0.0118, -0.082), rotX(Math.PI / 2));
      k.put('plasticLight', prism(rrect(0.15, 0.07, 0.008, 4), -0.002, 0.0016, 0.001).xf(L));
      k.put('plasticLight', rbox(0.03, 0.007, 0.003, 0.001, 1, 1).at(0, -0.03, 0.0026).xf(L));
      k.put('primerBlack', bezel(rrect(0.15, 0.07, 0.008, 4), [[-0.0012, -0.001], [-0.0012, 0.0003], [0, 0.0003], [0, -0.001]]).xf(L));
    }
  }
  // overhead console: map lights, switches, sunglasses bin
  {
    const M = T4(tr(0, liningY(0, 0.085) + 0.007, 0.085), rotX(Math.PI / 2 + Math.atan(-liningSlope(0, 0.085, 0.1))));
    k.put('plasticLight', box(ax(-0.085, 0.085, 3, 0.02, hero ? 3 : 2), ax(-0.12, 0.12, 4, 0.02, hero ? 3 : 2), ax(-0.02, 0.016, 1, 0.012, 2), 0.02).xf(M));
    for (const s of [-1, 1]) {
      k.put(mLampLens(), prism(rrect(0.045, 0.034, 0.008, 4), 0.012, 0.0172, 0.001).at(s * 0.04, 0.075, 0).xf(M));
      key(k, T4(M, tr(s * 0.04, 0.04, 0.016)), 0.03, 0.014, null, 'plasticLight', 0.0018, 0.003);
    }
    if (hero) {
      k.put('primerBlack', bezel(rrect(0.12, 0.085, 0.012, 4), [[-0.001, 0.015], [-0.001, 0.0163], [0, 0.0163], [0, 0.015]]).at(0, -0.045, 0).xf(M));
      k.put('plasticLight', prism(rrect(0.03, 0.012, 0.004, 3), 0.015, 0.0172, 0.0008).at(0, -0.012, 0).xf(M));
      label(k, M, 0, -0.045, 0.012, 'PUSH', 0.0164);
      // microphone grille
      for (let i = 0; i < 5; i++) k.put('primerBlack', rbox(0.001, 0.012, 0.0004, 0, 1, 1).at(-0.008 + i * 0.004, 0.105, 0.016).xf(M));
    }
  }
  // dome lamp over the rear seat
  {
    const M = T4(tr(0, liningY(0, -0.72) + 0.002, -0.72), rotX(Math.PI / 2 + Math.atan(-liningSlope(0, -0.72, 0.06))));
    k.put('plasticLight', prism(rrect(0.16, 0.085, 0.02, 5), -0.006, 0.006, 0.004).xf(M));
    k.put(mLampLens(), prism(rrect(0.1, 0.06, 0.012, 4), 0.004, 0.0085, 0.0015).at(-0.018, 0, 0).xf(M));
    k.put('blackGrain', rbox(0.014, 0.024, 0.006, 0.002, 1, 1).at(0.058, 0, 0.006).xf(M));
  }
  // grab handles (none over the driver) and coat hooks
  // each is set on the lining just inboard of the roof rail, square to it
  const onRail = (x: number, z: number) => { const s = Math.sign(x), f = topF(Math.abs(x), z), q = behind(f, LINING_IN); return T4(tr(s * q[0], q[1], q[2]), rotZ(-s * Math.atan2(f.n[0], f.n[1]))); };
  const handle = (x: number, z: number) => {
    const s = Math.sign(x), M = onRail(x, z);
    const P = path([[0, 0, -0.085], [-s * 0.012, -0.012, -0.08], [-s * 0.02, -0.026, -0.06], [-s * 0.022, -0.03, 0], [-s * 0.02, -0.026, 0.06], [-s * 0.012, -0.012, 0.08], [0, 0, 0.085]], k.n(28, 10));
    k.put('plasticLight', tube(P, (t) => 0.0085 + 0.0025 * bump(t, 0.5, 0.3), hero ? 10 : 6, true, 0.8).xf(M));
    for (const e of [-1, 1]) k.put('plasticLight', rbox(0.028, 0.014, 0.034, 0.006, 1, 2).at(0.002 * s, 0.004, e * 0.085).xf(M));
  };
  handle(0.6, -0.03);
  for (const s of [-1, 1]) {
    handle(s * 0.6, -0.93);
    k.put('plasticLight', box(ax(-0.008, 0.008, 1, 0.004, 2), ax(-0.02, 0, 2, 0.004, 2), ax(-0.011, 0.011, 1, 0.004, 2), 0.004).warp((p) => [p[0] - s * 0.014 * sstep(-0.006, -0.02, p[1]), p[1], p[2]]).xf(onRail(s * 0.6, -1.07)));
  }
}

/** Rear-view mirror on its ball stalk, with the sensor shroud on the screen behind it. */
function mirror(k: Kit) {
  if (k.lod > 1) return;
  const hero = k.hero;
  // shroud hugging the inside of the glass, read off the shell at the centreline
  const f = topF(0, 0.342), slope = Math.atan2(f.n[2], f.n[1]), yg = screenIn(0, 0.342), dy = yg - 1.338;
  const S = T4(tr(0, yg, 0.342), rotX(slope));
  k.put('blackGrain', box(ax(-0.04, 0.04, 2, 0.016, hero ? 3 : 2), ax(-0.03, 0, 1, 0.014, hero ? 3 : 2), ax(-0.02, 0.1, 4, 0.016, hero ? 3 : 2), 0.016).warp((p) => [p[0] * (1 - 0.3 * sstep(0.02, 0.1, p[2])), p[1] * (1 - 0.45 * sstep(0.0, 0.1, p[2])), p[2]]).xf(S));
  if (hero) for (let i = 0; i < 4; i++) k.put('primerBlack', rbox(0.03, 0.0012, 0.002, 0, 1, 1).at(0, -0.0302, 0.03 + i * 0.008).xf(S));
  k.put('blackSatin', tube([[0, 1.318 + dy, 0.334], [0, 1.296 + dy, 0.318]], 0.0065, 10));
  k.put('blackSatin', lathe([[0, -0.011], [0.008, -0.008], [0.011, 0], [0.008, 0.008], [0, 0.011]], 12).cr(60).at(0, 1.294 + dy, 0.316));
  const c: V3 = [0, 1.288 + dy, 0.3];
  const M = T4(tr(c[0], c[1], c[2]), rotY(Math.PI + 0.36), rotX(-0.1));
  const body = box(ax(-0.122, 0.122, k.n(8, 2), 0.022, hero ? 4 : 2), ax(-0.036, 0.036, 2, 0.022, hero ? 4 : 2), ax(-0.03, 0, 1, 0.012, 2), 0.022).warp((p) => [p[0], p[1] * (1 - 0.1 * (p[0] / 0.122) ** 2), p[2] < -0.01 ? p[2] * (1 - 0.5 * (p[0] / 0.122) ** 2) : p[2]]);
  k.put('blackGrain', body.xf(M));
  const o = rrect(0.232, 0.06, 0.017, 5);
  k.put(mMirror(), prism(o, -0.002, 0.0012, 0.0008).xf(M));
  if (hero) {
    k.put('blackSatin', bezel(o, [[-0.0035, -0.004], [-0.0035, 0.0012], [-0.002, 0.0026], [-0.0004, 0.0026], [0.0006, 0.0016]]).xf(M));
    k.put('blackGrain', rbox(0.022, 0.009, 0.014, 0.003, 1, 1).at(0, -0.039, -0.012).xf(M));
  }
}

/** Luggage cover behind the rear seat: a taut vinyl blind in a cassette, out to the quarter trims and back to the
 *  foot of the backlight. */
function parcelShelf(k: Kit) {
  const top = shelfTop, Z0 = -2.0, Z1 = -1.5;
  const half = (z: number) => skinX(z, top(z)) - 0.068;
  const g = box(ax(-1, 1, k.n(12, 2), 0.04, 2), ax(-0.02, 0, 1, 0.008, 2), ax(Z0, Z1, k.n(12, 2), 0.02, 2), 0.01).warp((p) => [p[0] * half(p[2]), p[1] + top(p[2]) + 0.004 * (1 - p[0] * p[0]) * bump(p[2], -1.75, 0.2), p[2]]);
  k.put('fabricDark', g);
  if (k.lod > 1) return;
  // cassette along the front edge and the pull handle at the rear
  k.put('blackGrain', rbox(1.5, 0.04, 0.05, 0.014, [k.n(4, 1), 1, 1], 2).at(0, 0.972, -1.508));
  k.put('blackGrain', rbox(0.16, 0.012, 0.024, 0.005, 1, 2).rx(0.3).at(0, top(-1.975) + 0.004, -1.975));
  if (k.hero) for (const s of [-1, 1]) k.put('blackGrain', rbox(0.02, 0.03, 0.03, 0.006, 1, 1).at(s * 0.54, top(-1.985) - 0.008, -1.985));
}

/** `shell`: the rest of the car as built so far; its opaque parts shut the daylight out of the cabin (cabinLight.ts). */
export function buildInterior(lod: 0 | 1 | 2 | 3, shell?: HeroPart[]): HeroPart[] {
  const it = interiorSteps(lod, shell);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** buildInterior in steps (the game builds the taxi a step per task, so no frame waits on the whole cabin). */
export function* interiorSteps(lod: 0 | 1 | 2 | 3, shell?: HeroPart[]): Generator<string, HeroPart[]> {
  if (lod === 3) return [];
  const k = new Kit(lod);
  buildSeats(k);
  yield 'seats';
  yield* dashSteps(k);
  yield 'dash';
  if (lod <= 1) {
    floor(k);
    sideTrims(k);
    boot(k);
    doorCappings(k);
    mats(k);
    yield 'trims';
    roofTrim(k);
    mirror(k);
    parcelShelf(k);
    buildDoorCards(k);
    yield 'doorCards';
    buildTaxiKit(k);
    yield 'taxiKit';
  }
  const parts = k.parts();
  yield 'cabinParts';
  yield* cabinLightSteps(parts, shell, wheelMatrix(), lod);
  return parts;
}
/** The whole cabin with the steering wheel baked into vehicle space (for viewing without the assembler). */
export function preview(lod: 0 | 1 | 2 | 3 = 0): HeroPart[] {
  const W = wheelMatrix();
  return buildInterior(lod).map((p) => {
    if (p.node !== 'steeringWheel') return p;
    return { ...p, geometry: p.geometry.clone().applyMatrix4(W), node: undefined, local: false };
  });
}
/** Facts for the assembler. */
export const STEERING = { hub: DRIVE.hub, rake: DRIVE.rake, /** local +z points along the column to the driver; turn the node about its local z */ axis: 'z' as const };
void rotY; void cyl; void G; void mDashLow;
