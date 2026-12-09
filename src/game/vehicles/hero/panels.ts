// The Prius body cut into its real panels along the real shut lines. Every outline is given once, in the
// projection the toolmaker would use (side view for doors and glass graphics, plan for the bonnet, screen and
// tailgate, the tub's own unrolled chart for lamps that wrap a corner), and trims the master surfaces with a
// gap. Each panel then gets a rolled hem and a return; opening panels get an inner shell.
import { priusBody, WK, W_KEYS } from './body';
import { ARCH_R, AXLE_F, AXLE_R, WHEEL_Y } from './spec';
import { SMesh, boundaryLoops, clip, fastSD, hem, outline, sweepProfile, tessellate, type Field, type P2, type Surface, type V3 } from './surf';
import type { MatKey, NodeKey } from './types';

export interface Panel { name: string; mesh: SMesh; mat: MatKey; node: NodeKey; /** Exists on the left only (fuel flap side). */ leftOnly?: boolean; rightOnly?: boolean; maxLod?: 0 | 1 | 2 | 3 }

/** Half the visible gap between panels, and the radius of the rolled panel edge. */
export const GAP = 0.0018, HEM_R = 0.0014;
const CUT = GAP + HEM_R;

// ---------------------------------------------------------------- field helpers

const and = (...f: Field[]): Field => (p, u, v) => { let m = -Infinity; for (const g of f) { const x = g(p, u, v); if (x > m) m = x; } return m; };
const or = (...f: Field[]): Field => (p, u, v) => { let m = Infinity; for (const g of f) { const x = g(p, u, v); if (x < m) m = x; } return m; };
const not = (f: Field): Field => (p, u, v) => -f(p, u, v);
const grow = (f: Field, d: number): Field => (p, u, v) => f(p, u, v) - d;
type Proj = (p: V3, u: number, v: number) => P2;
const SIDE: Proj = (p) => [p[2], p[1]];
const PLAN: Proj = (p) => [p[0], p[2]];
const ENDV: Proj = (p) => [p[0], p[1]];
type Pt = P2 | [number, number, number];
/** Open line: negative on the side of `ref`. */
function line(proj: Proj, pts: Pt[], ref: P2, smooth = true): Field {
  const poly = smooth ? outline(pts, false, 0.003) : (pts.map((q) => [q[0], q[1]]) as P2[]);
  const sd = fastSD(poly, false, 0.08);
  const s = sd(ref[0], ref[1]) < 0 ? 1 : -1;
  return (p, u, v) => { const q = proj(p, u, v); return s * sd(q[0], q[1]); };
}
/** Closed outline: negative inside. */
function loop(proj: Proj, pts: Pt[], smooth = true): Field {
  const poly = smooth ? outline(pts, true, 0.003) : (pts.map((q) => [q[0], q[1]]) as P2[]);
  const sd = fastSD(poly, true, 0.08);
  return (p, u, v) => { const q = proj(p, u, v); return sd(q[0], q[1]); };
}
const clipAll = (m: SMesh, s: Surface, ...f: Field[]) => { let r = m; for (const g of f) r = clip(r, g, s); return r; };

// ---------------------------------------------------------------- outlines (metres; see docs/vehicles/REFS.md)

/** Door handle centres in side view [z, y], and how much the handles climb toward the tail. */
export const HANDLES = { front: [-0.035, 0.832] as P2, rear: [-1.04, 0.902] as P2, slope: -0.07 };

/** Side view [z, y]. Third element 1 = a sharp corner. */
export const LINES = {
  doorFront: [[0.905, 1.02], [0.905, 0.7], [0.895, 0.5], [0.862, 0.3], [0.835, 0.22], [0.8, 0.1]] as Pt[],
  doorB: [[-0.158, 1.5], [-0.156, 0.97], [-0.158, 0.8], [-0.178, 0.6], [-0.225, 0.42], [-0.262, 0.3], [-0.275, 0.2], [-0.28, 0.1]] as Pt[],
  doorRear: [[-1.31, 1.4], [-1.345, 1.07], [-1.3, 0.985], [-1.225, 0.9], [-1.125, 0.8], [-1.02, 0.68], [-0.95, 0.55], [-0.918, 0.42], [-0.878, 0.3], [-0.84, 0.22], [-0.8, 0.1]] as Pt[],
  doorBottom: 0.246,
  frontSeam: [[1.5, 0.95], [1.64, 0.8, 1], [1.815, 0.7, 1], [1.668, 0.545], [1.5, 0.36]] as Pt[],
  rearSeam: [[-2.4, 0.7], [-2.12, 0.655, 1], [-1.9, 0.56], [-1.69, 0.5], [-1.5, 0.45]] as Pt[],
  fuelFlap: { z0: -1.67, z1: -1.42, y0: 0.885, y1: 1.015, r: 0.03 },
  /** Upper edge of the side glazing graphic (door frames' top), from the A-pillar foot to the tail. */
  dloTop: [[1.2, 0.9], [0.97, 0.955, 1], [0.6, 1.118], [0.3, 1.262], [0.05, 1.342], [-0.3, 1.388], [-0.7, 1.381], [-1.1, 1.336], [-1.5, 1.24], [-1.79, 1.168, 1], [-2.1, 1.1]] as Pt[],
};

/** Outlines that wrap a corner, on the tub's unrolled chart [arc from the nose centre, y]. */
export function chartOutlines() {
  const B = priusBody();
  const F = (x: number) => B.plan.aXF(x), S = (z: number) => B.plan.aZ(z), R = (x: number) => B.plan.aXR(x);
  return {
    headlamp: [[F(0.365), 0.722, 1], [F(0.47), 0.742], [F(0.555), 0.768], [S(1.75), 0.784], [S(1.645), 0.799, 1], [S(1.73), 0.748], [S(1.8), 0.708], [F(0.79), 0.66], [F(0.775), 0.6, 1], [F(0.735), 0.655], [F(0.6), 0.684], [F(0.48), 0.702]] as Pt[],
    fogPod: [[F(0.805), 0.572, 1], [F(0.8), 0.49], [F(0.79), 0.408, 1], [F(0.74), 0.435], [F(0.685), 0.478, 1], [F(0.745), 0.525]] as Pt[],
    tailLamp: [[S(-1.8), 1.09, 1], [S(-1.95), 1.137], [S(-2.06), 1.166], [R(0.775), 1.181], [R(0.712), 1.184, 1], [R(0.706), 1.1], [R(0.702), 1.02], [R(0.74), 0.9], [R(0.8), 0.76], [R(0.842), 0.655, 1], [S(-2.125), 0.8], [S(-2.1), 0.95], [S(-2.06), 1.035], [S(-1.95), 1.066]] as Pt[],
  };
}
/** Front and rear view outlines [x, y] and plan outlines [x, z] (half; mirrored in the build). */
export const ENDS = {
  plateF: { y: 0.5175, w: 0.52, h: 0.11 }, plateR: { y: 0.848, w: 0.52, h: 0.11 },
  emblemF: [0, 0.648] as P2, emblemR: [0, 0.978] as P2,
  intake: [[0, 0.443], [0.25, 0.442], [0.5, 0.44], [0.565, 0.42], [0.6, 0.375], [0.605, 0.33], [0.57, 0.306], [0.3, 0.3], [0, 0.298]] as P2[],
  slot: [[0, 0.618], [0.2, 0.618], [0.47, 0.607], [0.2, 0.596], [0, 0.596]] as P2[],
  tailgateU: [[0.3, 0.735], [0.5, 0.74], [0.6, 0.81], [0.655, 0.9], [0.69, 1.0], [0.698, 1.1]] as P2[],
  lowerGlass: [[0, 1.042], [0.5, 1.045], [0.57, 1.1], [0.575, 1.172], [0, 1.182]] as P2[],
  screenPlan: [[0, 1.165], [0.3, 1.15], [0.55, 1.095], [0.705, 1.0], [0.672, 0.76], [0.618, 0.5], [0.576, 0.3], [0.548, 0.21], [0.3, 0.292], [0, 0.318]] as P2[],
  backlightPlan: [[0, -1.315], [0.3, -1.33], [0.525, -1.372], [0.575, -1.6], [0.618, -1.85], [0.632, -2.02], [0.3, -2.075], [0, -2.085]] as P2[],
};

// ---------------------------------------------------------------- build

export interface PanelSet { panels: Panel[]; /** Left-half region meshes kept for decals and inner shells. */ regions: Record<string, SMesh>; surfaces: { tub: Surface; canopy: Surface; bonnet: Surface } }

export function buildPanels(o: { tol?: number; maxLen?: number } = {}): PanelSet {
  const B = priusBody();
  const A = B.plan.A;
  const t = { tol: o.tol ?? 0.00015, maxLen: o.maxLen ?? 0.028 };
  const tub = tessellate(B.tub, t), canopy = tessellate(B.canopy, t), bonnet = tessellate(B.bonnet, t);
  const CHART: Proj = (p, u) => [u * A, p[1]];
  const F = (x: number) => B.plan.aXF(x), S = (z: number) => B.plan.aZ(z), R = (x: number) => B.plan.aXR(x);

  // ---- distance to W in plan (bonnet shut line) and in space
  const wPlan = fastSD(B.W.filter((_, i) => i % 4 === 0).map((w) => [w[0], w[2]] as P2), false, 0.08);
  const nearW = (p: V3) => Math.abs(wPlan(p[0], p[2]));

  // ---- side-view lines
  const L = LINES;
  const fDoorFront = line(SIDE, L.doorFront, [0, 0.6]); // negative behind the line
  const fB = line(SIDE, L.doorB, [0.5, 0.6]); // negative ahead of the B line
  const fRear = line(SIDE, L.doorRear, [-0.6, 0.6]); // negative ahead of the rear-door line
  const fAboveBottom: Field = (p) => L.doorBottom - p[1];
  const fFrontSeam = line(SIDE, L.frontSeam, [1.0, 0.6], false); // negative behind the bumper seam
  const fRearSeam = line(SIDE, L.rearSeam, [-1.5, 0.9], false); // negative ahead of / above the rear seam
  const arch = (az: number): Field => (p) => (p[0] > 0.5 ? ARCH_R - Math.hypot(p[2] - az, p[1] - WHEEL_Y) : -1);
  const fArches = and(arch(AXLE_F), arch(AXLE_R)); // negative outside both arches
  const ff = L.fuelFlap;
  const fFlap = loop(SIDE, (() => {
    const cz = (ff.z0 + ff.z1) / 2, cy = (ff.y0 + ff.y1) / 2, w = ff.z1 - ff.z0, h = ff.y1 - ff.y0, out: P2[] = [];
    for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 8; i++) { const a = (a0 + i / 8) * (Math.PI / 2); out.push([cz + sx * (w / 2 - ff.r) + Math.cos(a) * ff.r, cy + sy * (h / 2 - ff.r) + Math.sin(a) * ff.r + (cz + sx * (w / 2 - ff.r) - cz) * -0.12]); }
    return out;
  })(), false);
  const onSide: Field = (p) => 0.5 - p[0];

  // ---- lamps and openings on the tub's chart [arc, y]
  const CO = chartOutlines();
  const headlamp = loop(CHART, CO.headlamp);
  const fogPod = loop(CHART, CO.fogPod);
  const intake = loop(ENDV, [[-0.5, 0.44], [-0.25, 0.442], [0, 0.443], [0.25, 0.442], [0.5, 0.44], [0.565, 0.42], [0.6, 0.375], [0.605, 0.33], [0.57, 0.306], [0.3, 0.3], [0, 0.298], [-0.3, 0.3], [-0.57, 0.306], [-0.605, 0.33], [-0.6, 0.375], [-0.565, 0.42]]);
  const slot = loop(ENDV, [[-0.47, 0.607, 1], [-0.2, 0.618], [0.2, 0.618], [0.47, 0.607, 1], [0.2, 0.596], [-0.2, 0.596]]);
  const frontOnly: Field = (p) => 1.6 - p[2];
  const tailLamp = loop(CHART, CO.tailLamp);
  const rearOnly: Field = (p) => p[2] + 1.6;
  // tailgate on the tail face: a U between the lamps, down to the bumper
  const tgU = loop(ENDV, [[-0.7, 1.4], [-0.698, 1.1], [-0.69, 1.0], [-0.655, 0.9], [-0.6, 0.81], [-0.5, 0.74], [-0.3, 0.735], [0.3, 0.735], [0.5, 0.74], [0.6, 0.81], [0.655, 0.9], [0.69, 1.0], [0.698, 1.1], [0.7, 1.4]]);
  const fTailgateTub = and(tgU, rearOnly);
  const lowerGlass = and(loop(ENDV, [[-0.575, 1.172, 1], [-0.57, 1.1], [-0.545, 1.06], [-0.5, 1.045], [-0.25, 1.043], [0, 1.042], [0.25, 1.043], [0.5, 1.045], [0.545, 1.06], [0.57, 1.1], [0.575, 1.172, 1], [0.3, 1.18], [0, 1.182], [-0.3, 1.18]]), rearOnly);
  const blackLower = and(line(CHART, [[S(-1.5), 0.3], [S(-1.74), 0.36], [S(-2.0), 0.43], [R(0.8), 0.5], [R(0.6), 0.515], [R(0.3), 0.5], [R(0), 0.495], [R(0) + 0.3, 0.495]], [R(0.2), 0.3]), (p) => p[2] + 1.45);

  // ---- canopy: side graphic and plan outlines
  const cSide: Field = (_p, _u, v) => 0.52 - v; // negative below the roof rail corner
  const fDlo = and(line(SIDE, L.dloTop, [0, 1.0], false), cSide);
  const rx = (z: number) => B.railAt(z)[0];
  const screen = loop(PLAN, [[0, 1.165], [0.3, 1.15], [0.55, 1.095], [0.705, 1.0, 1], [0.672, 0.76], [0.618, 0.5], [0.576, 0.3], [0.548, 0.21, 1], [0.3, 0.292], [0, 0.318], [-0.3, 0.292], [-0.548, 0.21, 1], [-0.576, 0.3], [-0.618, 0.5], [-0.672, 0.76], [-0.705, 1.0, 1], [-0.55, 1.095], [-0.3, 1.15]]);
  const hinge = line(PLAN, [[-1, -1.36], [-0.6, -1.325], [-0.3, -1.285], [0, -1.272], [0.3, -1.285], [0.6, -1.325], [1, -1.36]], [0, -1.6]); // negative behind the hinge line
  const tgSide = line(PLAN, [[rx(-1.2) - 0.022, -1.2], [rx(-1.4) - 0.022, -1.4], [rx(-1.6) - 0.022, -1.6], [rx(-1.8) - 0.02, -1.8], [0.699, -1.95], [0.698, -2.3]], [0, -1.7]); // negative inboard
  const fTailgateTop = and(hinge, tgSide);
  const backlight = loop(PLAN, [[0, -1.315], [0.3, -1.33], [0.525, -1.372, 1], [0.575, -1.6], [0.618, -1.85], [0.632, -2.02, 1], [0.3, -2.075], [0, -2.085], [-0.3, -2.075], [-0.632, -2.02, 1], [-0.618, -1.85], [-0.575, -1.6], [-0.525, -1.372, 1], [-0.3, -1.33]]);

  /** Clear of the bonnet shut line (only along the bonnet). */
  const fW: Field = (p) => (p[2] < 1.04 ? -1 : -nearW(p));
  const panels: Panel[] = [];
  const regions: Record<string, SMesh> = {};
  /** Cut a region out of a master mesh (CUT short of every outline), hem it, register it. */
  const add = (name: string, src: SMesh, surf: Surface, fields: Field[], mat: MatKey, node: NodeKey, opt: { hem?: number; noHem?: boolean; extra?: Partial<Panel>; hemSkip?: (a: V3, b: V3) => boolean; /** Cut without a gap and left unhemmed (the neighbour continues the surface). */ flush?: Field[] } = {}) => {
    const m = clipAll(src, surf, ...fields.map((f) => grow(f, -CUT)), ...(opt.flush ?? [])).compact();
    const onFlush = (q: V3) => (opt.flush ?? []).some((f) => Math.abs(f(q, 0, 0)) < 3e-4);
    regions[name] = m;
    if (m.nt === 0) return m;
    const out = m.clone();
    if (!opt.noHem) {
      const loops = boundaryLoops(m, (a, b) => !(Math.abs(a[0]) < 1e-5 && Math.abs(b[0]) < 1e-5) && !(opt.hemSkip?.(a, b)) && !(onFlush(a) && onFlush(b)));
      out.append(hem(m, loops, { r: HEM_R, depth: opt.hem ?? 0.012 }));
    }
    panels.push({ name, mesh: out, mat, node, ...opt.extra });
    return m;
  };

  const inset = (f: Field, d: number) => grow(f, -d);
  const raw = (name: string, src: SMesh, surf: Surface, fields: Field[]) => { regions[name] = clipAll(src, surf, ...fields).compact(); };
  // ---- tub panels
  const body = 'body' as NodeKey;
  const nSide = and(not(headlamp), not(fogPod)), notLamp = not(tailLamp);
  add('bumperF', tub, B.tub, [not(fFrontSeam), not(headlamp), not(fogPod), or(not(intake), not(frontOnly)), or(not(slot), not(frontOnly)), fArches, fW], 'paint', body);
  add('wingF', tub, B.tub, [fFrontSeam, not(fDoorFront), nSide, fArches, fW], 'paint', body);
  const scoop = (zc: number, yc: number, slope: number) => loop(SIDE, Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); const sx = Math.sign(c) * Math.abs(c) ** 0.55 * 0.108, sy = Math.sign(sn) * Math.abs(sn) ** 0.7 * 0.036; return [zc + sx, yc + sy - sx * slope] as P2; }), false);
  const hF = scoop(HANDLES.front[0], HANDLES.front[1], HANDLES.slope), hR = scoop(HANDLES.rear[0], HANDLES.rear[1], HANDLES.slope);
  add('doorF_skin', tub, B.tub, [fDoorFront, fB, fAboveBottom, onSide], 'paint', 'doorFL', { hem: 0.03, flush: [not(hF)] });
  add('doorR_skin', tub, B.tub, [not(fB), fRear, fAboveBottom, fArches, onSide], 'paint', 'doorRL', { hem: 0.03, flush: [not(hR)] });
  raw('handleF_scoop', tub, B.tub, [hF, onSide]);
  raw('handleR_scoop', tub, B.tub, [hR, onSide]);
  const aft: Field = (p) => p[2] + 1.62; // negative behind the rear arch's rear edge
  const sideBody = [or(and(not(fAboveBottom), fDoorFront), not(fRear)), or(fRearSeam, not(aft)), fArches, notLamp, or(not(fTailgateTub), onSide), (p: V3) => p[2] - 0.95] as Field[];
  add('quarterR', tub, B.tub, sideBody, 'paint', body, { extra: { rightOnly: true } });
  add('quarterL', tub, B.tub, [...sideBody, not(fFlap)], 'paint', body, { extra: { leftOnly: true } });
  add('fuelFlap', tub, B.tub, [fFlap], 'paint', 'fuelFlap', { extra: { leftOnly: true }, hem: 0.01 });
  const bumperR = [not(fRearSeam), aft, notLamp, not(fTailgateTub), fArches] as Field[];
  add('bumperR', tub, B.tub, [...bumperR, not(blackLower)], 'paint', body);
  add('bumperR_lower', tub, B.tub, [...bumperR, blackLower], 'blackGrain', body);
  add('tailgate_lower', tub, B.tub, [fTailgateTub, not(lowerGlass)], 'paint', 'tailgate', { hem: 0.025 });
  add('lowerGlass', tub, B.tub, [lowerGlass], 'glassTint', 'tailgate', { noHem: true });
  add('headlampLens', tub, B.tub, [headlamp], 'lensClear', body, { noHem: true });
  add('fogLens', tub, B.tub, [fogPod], 'blackGloss', body, { noHem: true });
  // the clear section in the blade of the tail lamp (turn and reverse)
  const clearBand: Field = (p, u) => Math.max(0.868 - p[1], p[1] - 0.985, S(-2.085) - u * A);
  add('tailLampLens', tub, B.tub, [tailLamp, not(clearBand)], 'lensRed', body, { noHem: true });
  add('tailLampClear', tub, B.tub, [tailLamp, clearBand], 'lensClear', body, { noHem: true });
  raw('tailLampAll', tub, B.tub, [inset(tailLamp, CUT)]);
  add('intakeFace', tub, B.tub, [intake, frontOnly], 'blackGrain', body, { noHem: true });
  add('slotFace', tub, B.tub, [slot, frontOnly], 'blackGrain', body, { noHem: true });

  // ---- bonnet
  add('bonnet', bonnet, B.bonnet, [(p) => -nearW(p)], 'paint', 'bonnet', { hem: 0.02 });

  // ---- canopy
  const doorFz = and(fDoorFront, fB), doorRz = and(not(fB), fRear);
  add('roof', canopy, B.canopy, [not(fDlo), not(screen), not(fTailgateTop)], 'paint', body);
  add('windscreen', canopy, B.canopy, [screen], 'glassScreen', body, { noHem: true });
  add('tailgate_upper', canopy, B.canopy, [fTailgateTop, not(backlight)], 'paint', 'tailgate', { hem: 0.025 });
  add('backlight', canopy, B.canopy, [backlight, fTailgateTop], 'glassTint', 'tailgate', { noHem: true });
  const paneF = and(fDlo, inset(fDoorFront, 0.05), inset(fB, 0.052), (_p: V3, _u: number, v: number) => (v - 0.985) * 1), paneFtop = inset(line(SIDE, L.dloTop, [0, 1.0], false), 0.026);
  const paneR = and(fDlo, inset(not(fB), 0.052), inset(fRear, 0.04));
  const paneQ = and(fDlo, inset(not(fRear), 0.03), (p: V3) => -1.62 - p[2]);
  add('doorF_frame', canopy, B.canopy, [fDlo, doorFz, not(and(paneF, paneFtop))], 'blackSatin', 'doorFL', { hem: 0.02 });
  add('doorF_glass', canopy, B.canopy, [paneF, paneFtop], 'glass', 'doorFL', { noHem: true });
  add('doorR_frame', canopy, B.canopy, [fDlo, doorRz, not(and(paneR, paneFtop))], 'blackSatin', 'doorRL', { hem: 0.02 });
  add('doorR_glass', canopy, B.canopy, [paneR, paneFtop], 'glassTint', 'doorRL', { noHem: true });
  add('quarter_garnish', canopy, B.canopy, [fDlo, not(fRear), not(and(paneQ, paneFtop))], 'blackGloss', body);
  add('quarter_glass', canopy, B.canopy, [paneQ, paneFtop], 'glassTint', body, { noHem: true });
  add('aPillar_light', canopy, B.canopy, [fDlo, not(fDoorFront)], 'blackGloss', body);
  // ---- regions used for inner parts (not panels of their own)
  raw('windscreen_frit', canopy, B.canopy, [inset(screen, CUT), not(inset(screen, 0.052))]);
  raw('backlight_frit', canopy, B.canopy, [inset(backlight, CUT), fTailgateTop, not(inset(backlight, 0.04))]);
  const belowBelt: Field = (p) => p[1] - (B.wAtZ(p[2])[1] - 0.035);
  raw('doorF_card', tub, B.tub, [inset(fDoorFront, 0.035), inset(fB, 0.035), inset(fAboveBottom, 0.04), onSide, belowBelt]);
  raw('doorR_card', tub, B.tub, [inset(not(fB), 0.035), inset(fRear, 0.035), inset(fAboveBottom, 0.04), inset(fArches, 0.04), onSide, belowBelt]);
  void W_KEYS; void WK; void sweepProfile; void ENDV;
  return { panels, regions, surfaces: { tub: B.tub, canopy: B.canopy, bonnet: B.bonnet } };
}
