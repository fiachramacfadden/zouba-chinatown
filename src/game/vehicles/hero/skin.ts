// Toyota Prius (XW50) master skin: ONE bicubic B-spline patch per half of the car, driven by a curve network
// (net.ts). Rows run across the car and wrap it from the front bumper's lower edge, up the nose, over the
// bonnet, screen, roof and backlight and down the tail to the rear bumper's lower edge; on the body side they
// fan round the wheel arches, so the arch lips and the sill are the patch's own outer edge. Columns run the
// length of the car: centreline, bonnet crease, roof shoulder, cant rail, belt, shoulder crease, widest line,
// lower door crease, edge. Shut lines, glass and lamps are trims of this one surface (panels.ts), so bonnet
// and wing, door and quarter are curvature-continuous across their gaps, as on the pressed car.
//
// Every node is a measured point (docs/vehicles/REFS.md, table "Measured points"), millimetres in the tables
// below: x to the car's left, y up, z forward from the middle of the wheelbase.
import { buildNet, type Net } from './net';
import { ARCH_R, AXLE_F, AXLE_R, WHEEL_Y } from './spec';
import { clamp, cspline, lerp, type P2, type V3 } from './surf';

/** Feature columns. */
export const COL = { C0: 0, C1: 1, CC: 2, CR: 3, CD: 4, CG: 5, CB: 6, CS: 7, CM: 8, CL: 9, CE: 10, CT: 11 } as const;
export const NCOL = 12;

// ---------------------------------------------------------------- lines of the car as functions of z (mid body)

/** Centreline from the foot of the screen over the roof to the foot of the backlight: [z, y]. */
export const CENTRE: P2[] = [[1.34, 0.945], [1.1, 1.02], [0.88, 1.115], [0.6, 1.235], [0.27, 1.365], [0, 1.435], [-0.35, 1.47], [-0.7, 1.452], [-1.0, 1.402], [-1.3, 1.335], [-1.6, 1.255], [-1.96, 1.167]];
/** Cant rail (top of the side glazing; the A-pillar ahead of z = 0.3): [z, x, y]. */
export const RAIL: V3[] = [[1.3, 0.79, 0.94], [1.15, 0.775, 1.03], [0.98, 0.762, 1.11], [0.726, 0.735, 1.223], [0.46, 0.695, 1.335], [0.2, 0.655, 1.39], [0, 0.64, 1.4], [-0.3, 0.625, 1.385], [-0.7, 0.63, 1.325], [-0.95, 0.645, 1.287], [-1.3, 0.68, 1.245], [-1.62, 0.715, 1.208], [-1.96, 0.755, 1.18]];
/** Belt (foot of the side glazing): [z, x, y]. */
export const BELT: V3[] = [[1.4, 0.81, 0.858], [1.3, 0.814, 0.842], [1.07, 0.822, 0.845], [0.83, 0.828, 0.875], [0.4, 0.83, 0.925], [0, 0.83, 0.965], [-0.33, 0.828, 0.993], [-0.655, 0.825, 1.027], [-0.967, 0.82, 1.066], [-1.263, 0.808, 1.107], [-1.6, 0.787, 1.148], [-1.96, 0.76, 1.18]];
/** Shoulder crease: [z, x, y]. */
export const SHOULDER: V3[] = [[1.33, 0.862, 0.8], [1.16, 0.868, 0.798], [0.96, 0.872, 0.806], [0.6, 0.875, 0.83], [0.3, 0.876, 0.86], [0, 0.876, 0.882], [-0.4, 0.875, 0.914], [-0.74, 0.874, 0.945], [-1.0, 0.872, 0.985], [-1.28, 0.866, 1.027], [-1.55, 0.846, 1.052], [-1.775, 0.822, 1.068]];
/** Lower door crease: [z, y]. */
export const LOWER: P2[] = [[1.0, 0.33], [0.5, 0.332], [0, 0.336], [-0.5, 0.345], [-1.0, 0.36]];

const fn = (keys: P2[]) => cspline(keys.slice().sort((a, b) => a[0] - b[0]));
const centreY = fn(CENTRE);
const railX = fn(RAIL.map((k) => [k[0], k[1]] as P2)), railY = fn(RAIL.map((k) => [k[0], k[2]] as P2));
const beltX = fn(BELT.map((k) => [k[0], k[1]] as P2)), beltY = fn(BELT.map((k) => [k[0], k[2]] as P2));
const shX = fn(SHOULDER.map((k) => [k[0], k[1]] as P2)), shY = fn(SHOULDER.map((k) => [k[0], k[2]] as P2));
const lowY = fn(LOWER);

// ---------------------------------------------------------------- key rows

const mm = (x: number, y: number, z: number): V3 => [x / 1000, y / 1000, z / 1000];
/** A point on a wheel-arch lip: angle a (deg) from the horizontal pointing away from the car's middle. */
const arch = (front: boolean, a: number, dr = 0, x = 0.874): V3 => {
  const r = ARCH_R + dr, t = (a * Math.PI) / 180;
  return [x, WHEEL_Y + r * Math.sin(t), (front ? AXLE_F : AXLE_R) + (front ? 1 : -1) * r * Math.cos(t)];
};
/** Lip and return of a row that ends on an arch. */
const lip = (front: boolean, a: number): V3[] => [arch(front, a, 0, 0.874), arch(front, a, -0.004, 0.846)];
/** The last four nodes of a bumper row: widest line, flare foot, lip, return. */
const archEnd = (front: boolean, a: number): V3[] => [arch(front, a, 0.08, 0.872), arch(front, a, 0.03, 0.877), ...lip(front, a)];

/** Nose and tail in plan at bumper height: z of the skin for a given x (before the row's own set-back). */
const NOSE_PLAN = cspline([[0, 2.3], [0.15, 2.298], [0.3, 2.288], [0.45, 2.262], [0.56, 2.216], [0.646, 2.15], [0.72, 2.065], [0.77, 1.99], [0.815, 1.895], [0.85, 1.8], [0.87, 1.73]]);
const TAIL_PLAN = cspline([[0, -2.24], [0.26, -2.24], [0.5, -2.233], [0.62, -2.21], [0.7, -2.175], [0.75, -2.135], [0.785, -2.09], [0.82, -2.01], [0.85, -1.87], [0.868, -1.74]]);

/** A bumper row: the first eight columns at the given x on the plan curve at height y, set back by `back`
 *  (per column: dz further back, dy up), the rest on the arch at angle a. */
function bumperRow(front: boolean, y: number, back: number, a: number, xs: number[], dz: number[] = [], dy: number[] = []): V3[] {
  const plan = front ? NOSE_PLAN : TAIL_PLAN, s = front ? -1 : 1;
  const row: V3[] = xs.map((x, k) => [x, y + (dy[k] ?? 0), plan(x) + s * (back + (dz[k] ?? 0))]);
  return [...row, ...archEnd(front, a)];
}
/** Eight given nodes (mm), then the widest line and flare foot placed between the eighth and the arch lip at angle a. */
function sideRow(front: boolean, a: number, pts: number[][], k = 0.5, spread = 0.03): V3[] {
  const head = pts.map((p) => mm(p[0], p[1], p[2]));
  const s = head[7], l = arch(front, a, 0, 0.874);
  const m: V3 = [0.876, lerp(s[1], l[1], k), lerp(s[2], l[2], k * 0.9 + 0.1)];
  return [...head, m, arch(front, a, spread, 0.877), ...lip(front, a)];
}

/** A cabin row: centre at zc, the side at zs (the row leans between the two), sill at zsill. */
function cabinRow(zc: number, zs: number, zsill = zs): V3[] {
  const yc = centreY(zc), rx = railX(zs), ry = railY(zs), bx = beltX(zs), by = beltY(zs);
  return [
    [0, yc, zc],
    [rx * 0.36, lerp(yc, ry, 0.03), lerp(zc, zs, 0.06)],
    [rx * 0.66, lerp(yc, ry, 0.13), lerp(zc, zs, 0.25)],
    [rx * 0.89, lerp(yc, ry, 0.42), lerp(zc, zs, 0.75)],
    [rx, ry, zs],
    [lerp(rx, bx, 0.5) + 0.012, lerp(ry, by, 0.5), zs],
    [bx, by, zs],
    [shX(zs), shY(zs), zs],
    [0.88, lerp(shY(zs), 0.2, 0.42), lerp(zs, zsill, 0.4)],
    [0.864, lowY(zsill), lerp(zs, zsill, 0.8)],
    [0.868, 0.2, zsill],
    [0.82, 0.168, zsill],
  ];
}

function rows(): { name: string; nodes: V3[] }[] {
  const R: { name: string; nodes: V3[] }[] = [];
  const add = (name: string, nodes: V3[]) => { if (nodes.length !== NCOL) throw new Error(`row ${name}: ${nodes.length} nodes`); R.push({ name, nodes }); };
  // ---- nose (front bumper rows end on the front half of the front arch). Columns on the fascia: centre,
  //      plate edge, -, -, the diagonal crease (slot end to the intake's lower corner), fang tip / pod inner
  //      corner, corner crease (fang, outer edge of the pod), bumper side.
  add('F0 under', bumperRow(true, 0.205, 0.07, -12, [0, 0.26, 0.42, 0.54, 0.64, 0.72, 0.79, 0.838]).map((p, k) => (k < 8 ? [p[0] * 0.97, 0.2, p[2]] as V3 : p)));
  add('F1 chin', bumperRow(true, 0.235, 0.012, -8, [0, 0.26, 0.42, 0.54, 0.64, 0.72, 0.79, 0.838]));
  add('F2 intake foot', bumperRow(true, 0.3, 0.012, 1, [0, 0.26, 0.42, 0.54, 0.632, 0.72, 0.786, 0.835]));
  add('F3 intake', bumperRow(true, 0.4, 0.01, 10, [0, 0.26, 0.4, 0.51, 0.59, 0.712, 0.778, 0.83]));
  add('F4 pod head', bumperRow(true, 0.492, 0.01, 18, [0, 0.2, 0.33, 0.42, 0.5, 0.672, 0.769, 0.825]));
  add('F5 shelf foot', bumperRow(true, 0.566, 0.014, 26, [0, 0.11, 0.22, 0.33, 0.453, 0.646, 0.763, 0.82], [0.006, 0.004, 0, 0, 0, 0, 0, 0], [0.012, 0.01, 0.006, 0.004, 0.005, -0.01, 0.01, 0.004]));
  add('F6 shelf', sideRow(true, 33, [[0, 640, 2275], [120, 635, 2256], [230, 632, 2226], [340, 635, 2206], [430, 637, 2196], [620, 615, 2125], [740, 622, 2030], [815, 610, 1900]], 0.45));
  add('F7 lip', sideRow(true, 41, [[0, 715, 2255], [120, 705, 2226], [235, 690, 2166], [330, 697, 2150], [400, 700, 2140], [585, 690, 2100], [715, 700, 2045], [806, 672, 1920]], 0.45));
  // ---- bonnet, headlamp and wing (rows end round the top of the front arch)
  add('F8 bonnet', sideRow(true, 54, [[0, 783, 2030], [150, 778, 2032], [340, 748, 2040], [470, 745, 2050], [590, 742, 2050], [680, 722, 2000], [790, 700, 1930], [848, 662, 1800]], 0.45));
  add('F9 bonnet', sideRow(true, 68, [[0, 838, 1820], [170, 834, 1820], [392, 813, 1816], [545, 811, 1818], [687, 810, 1820], [752, 800, 1780], [838, 764, 1750], [868, 722, 1680]], 0.5));
  add('F10 bonnet', sideRow(true, 85, [[0, 890, 1600], [185, 887, 1600], [445, 875, 1600], [595, 874, 1602], [735, 874, 1605], [776, 877, 1620], [830, 850, 1560], [868, 800, 1500]], 0.5));
  // ---- cowl: rear edge of the bonnet, foot of the A-pillar, down the wing to the arch
  add('FK cowl', sideRow(true, 101, [[0, 945, 1340], [200, 945, 1345], [500, 940, 1358], [640, 942, 1365], [750, 943, 1370], [786, 910, 1388], [818, 858, 1400], [868, 800, 1330]], 0.5));
  // ---- screen
  add('W1 screen', sideRow(true, 124, [[0, 1020, 1100], [220, 1022, 1102], [450, 1030, 1112], [630, 1035, 1132], [775, 1030, 1150], [800, 940, 1170], [818, 843, 1180], [868, 798, 1160]], 0.42, 0.04));
  add('W2 screen', sideRow(true, 150, [[0, 1068, 990], [220, 1070, 992], [450, 1078, 1002], [625, 1083, 1022], [766, 1076, 1052], [799, 966, 1066], [822, 852, 1072], [870, 801, 1060]], 0.42, 0.05));
  add('WK door edge', [mm(0, 1115, 880), mm(220, 1118, 882), mm(450, 1125, 892), mm(620, 1130, 912), mm(757, 1122, 955), mm(797, 992, 962), mm(826, 862, 965), mm(872, 806, 960), mm(880, 600, 945), mm(868, 285, 925), mm(868, 205, 992), mm(822, 170, 992)]);
  // ---- cabin
  add('M0 screen', cabinRow(0.63, 0.72, 0.76));
  add('M1 screen', cabinRow(0.37, 0.43));
  add('M2 header', cabinRow(0.12, 0.13));
  add('M3 roof', cabinRow(-0.3, -0.3));
  add('M4 roof', cabinRow(-0.65, -0.63));
  add('M5 roof', cabinRow(-0.93, -0.84, -0.82));
  add('RK hinge', [...cabinRow(-1.14, -1.04).slice(0, 8), mm(880, 650, -1000), mm(868, 285, -925), mm(868, 205, -992), mm(822, 170, -992)]);
  // ---- backlight and rear quarter (rows end on the front half of the rear arch)
  add('R1 backlight', sideRow(false, 155, [[0, 1318, -1380], [230, 1314, -1375], [430, 1300, -1360], [565, 1276, -1340], [682, 1242, -1330], [752, 1180, -1322], [806, 1113, -1315], [865, 1030, -1300]], 0.42, 0.04));
  add('R2 backlight', sideRow(false, 130, [[0, 1240, -1660], [235, 1237, -1655], [440, 1226, -1640], [578, 1211, -1625], [712, 1208, -1615], [752, 1180, -1608], [787, 1148, -1600], [846, 1057, -1550]], 0.45));
  add('R3 glass foot', sideRow(false, 106, [[0, 1167, -1960], [240, 1167, -1955], [450, 1168, -1940], [600, 1170, -1922], [700, 1176, -1930], [740, 1178, -1940], [766, 1165, -1930], [822, 1068, -1778]], 0.48));
  // ---- spoiler edge; the tail under it
  add('R4 spoiler', sideRow(false, 86, [[0, 1112, -2085], [250, 1116, -2087], [460, 1121, -2092], [600, 1126, -2098], [680, 1126, -2090], [740, 1118, -2060], [785, 1100, -2000], [812, 1062, -1900]], 0.45));
  add('R5 undercut', sideRow(false, 74, [[0, 1085, -2060], [250, 1088, -2062], [450, 1090, -2066], [580, 1090, -2072], [665, 1085, -2085], [730, 1070, -2090], [782, 1040, -2070], [815, 1000, -1970]], 0.45));
  add('R6 lower glass foot', sideRow(false, 62, [[0, 985, -2135], [250, 985, -2133], [450, 984, -2125], [606, 981, -2114], [680, 975, -2125], [735, 965, -2125], [785, 950, -2095], [825, 900, -1990]], 0.45));
  add('R7 emblem', sideRow(false, 52, [[0, 924, -2200], [250, 924, -2195], [450, 924, -2170], [624, 924, -2136], [690, 920, -2130], [740, 915, -2125], [788, 900, -2100], [830, 850, -1990]], 0.45));
  add('R8 plate', sideRow(false, 40, [[0, 780, -2215], [260, 780, -2210], [450, 780, -2190], [600, 780, -2165], [690, 775, -2140], [745, 770, -2125], [785, 760, -2105], [832, 720, -1990]], 0.45));
  add('R9 garnish', sideRow(false, 28, [[0, 655, -2225], [260, 655, -2228], [506, 648, -2233], [620, 645, -2200], [700, 640, -2160], [750, 635, -2125], [776, 629, -2105], [835, 610, -1980]], 0.5));
  const TX = [0, 0.26, 0.5, 0.62, 0.7, 0.75, 0.785, 0.838];
  add('R10 bumper', bumperRow(false, 0.52, 0, 16, TX));
  add('R11 valance', bumperRow(false, 0.42, 0.008, 6, TX));
  add('R12 foot', bumperRow(false, 0.335, 0.03, -4, TX));
  add('R13 under', bumperRow(false, 0.32, 0.085, -9, TX).map((p, k) => (k < 8 ? [p[0] * 0.97, 0.312, p[2]] as V3 : p)));
  return R;
}

export const ROWS = rows();
/** Key-row index by name prefix ('F7', 'FK', 'R4' ...). */
export const ROW = Object.fromEntries(ROWS.map((r, i) => [r.name.split(' ')[0], i])) as Record<string, number>;

// ---------------------------------------------------------------- creases

const ramp = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
/** Sharpness of the crease along feature column J at key row I. */
export function colSharp(J: number, I: number): number {
  const r = ROW;
  if (J === COL.CE) return 1; // arch lips and the sill edge
  if (J === COL.CS) return Math.min(ramp(I, r.FK, r.M0), 1 - ramp(I, r.R3, r.R4)); // shoulder crease: front door to the tail lamp's tip
  if (J === COL.CB) return Math.max((1 - ramp(I, r.F5, r.F7)) * ramp(I, r.F0, r.F1), 0.4 * Math.min(ramp(I, r.WK, r.M0), 1 - ramp(I, r.R2, r.R3)), ramp(I, r.R4, r.R5) * (1 - ramp(I, r.R11, r.R12))); // nose corner crease; belt; tail corner
  if (J === COL.CC) return 0.9 * Math.min(ramp(I, r.F6, r.F7), 1 - ramp(I, r.FK, r.W1)); // bonnet crease
  if (J === COL.CD) return 0.7 * Math.min(ramp(I, r.F1, r.F2), 1 - ramp(I, r.F5, r.F6)); // diagonal crease of the fascia
  if (J === COL.CL) return 0.6 * Math.min(ramp(I, r.WK, r.M0), 1 - ramp(I, r.M5, r.RK)); // lower door crease
  return 0;
}
/** Sharpness of the crease along key row I at (fractional) feature column J. */
export function rowSharp(I: number, J: number): number {
  const r = ROW;
  if (I === r.F1 || I === r.R12) return 1; // lower edges of the bumpers
  if (I === r.F5) return 0.85 * Math.min(0.4 + ramp(J, COL.C0, COL.CC), 1 - ramp(J, COL.CB, COL.CS)); // foot of the shelf under the headlamps
  if (I === r.F7) return 1 - ramp(J, COL.CD, COL.CB); // bonnet's leading edge
  if (I === r.FK) return 0.7 * (1 - ramp(J, COL.CD, COL.CD + 1)); // rear edge of the bonnet / foot of the screen
  if (I === r.WK || I === r.RK) return ramp(J, COL.CL, COL.CE); // the sill corners of the arches
  if (I === r.R4) return 1 - ramp(J, COL.CB, COL.CS); // spoiler edge
  if (I === r.R6) return 0.5 * (1 - ramp(J, COL.CR, COL.CD)); // foot of the lower glass
  return 0;
}

// ---------------------------------------------------------------- the net

const BUNDLE = 0.035;
function subs(n: number, creaseLo: boolean, creaseHi: boolean): number[] {
  const out: number[] = [];
  if (creaseLo) out.push(BUNDLE);
  for (let k = 1; k <= n; k++) out.push(k / (n + 1));
  if (creaseHi) out.push(1 - BUNDLE);
  return out;
}

let cached: Net | null = null;
export function priusSkin(): Net {
  if (cached) return cached;
  const nodes = ROWS.map((r) => r.nodes);
  const nI = nodes.length;
  const colCrease = Array.from({ length: NCOL }, (_, J) => { for (let I = 0; I < nI; I++) if (colSharp(J, I) > 0) return true; return false; });
  const rowCrease = Array.from({ length: nI }, (_, I) => { for (let J = 0; J < NCOL; J++) if (rowSharp(I, J) > 0) return true; return false; });
  const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const colSub: number[][] = [], rowSub: number[][] = [];
  for (let J = 0; J < NCOL - 1; J++) {
    let mx = 0;
    for (let I = 0; I < nI; I++) mx = Math.max(mx, dist(nodes[I][J], nodes[I][J + 1]));
    colSub.push(subs(clamp(Math.ceil(mx / 0.085) - 1, 1, 4), colCrease[J], colCrease[J + 1]));
  }
  for (let I = 0; I < nI - 1; I++) {
    let mx = 0;
    for (let J = 0; J < NCOL; J++) mx = Math.max(mx, dist(nodes[I][J], nodes[I + 1][J]));
    rowSub.push(subs(clamp(Math.ceil(mx / 0.085) - 1, 1, 5), rowCrease[I], rowCrease[I + 1]));
  }
  cached = buildNet({ nodes, colSub, rowSub, colSharp, rowSharp });
  return cached;
}
