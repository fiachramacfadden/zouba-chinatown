// The Prius skin cut into its real panels along the real shut lines. Outlines that follow the car's own lines
// (bonnet edge, lamp outlines, glass edges, tailgate) are drawn on the skin's chart: key row I, feature
// column J, with corners on the measured nodes. Outlines the toolmaker would draw in side view (door cuts,
// fuel flap, handle scoops) are given in side view. Every panel is trimmed with a gap, then gets a rolled
// hem and a return; opening panels get an inner shell (shell.ts).
import { COL, ROW, priusSkin } from './skin';
import { SMesh, boundaryLoops, clip, fastSD, hem, outline, polySD, tessellate, type Field, type P2, type Surface, type V3 } from './surf';
import type { MatKey, NodeKey } from './types';

export interface Panel { name: string; mesh: SMesh; mat: MatKey; node: NodeKey; /** Exists on the left only (fuel flap side). */ leftOnly?: boolean; rightOnly?: boolean; maxLod?: 0 | 1 | 2 | 3 }

/** Half the visible gap between panels, and the radius of the rolled panel edge. */
export const GAP = 0.0018, HEM_R = 0.0014;
const CUT = GAP;

// ---------------------------------------------------------------- field helpers

const and = (...f: Field[]): Field => (p, u, v) => { let m = -Infinity; for (const g of f) { const x = g(p, u, v); if (x > m) m = x; } return m; };
const or = (...f: Field[]): Field => (p, u, v) => { let m = Infinity; for (const g of f) { const x = g(p, u, v); if (x < m) m = x; } return m; };
const not = (f: Field): Field => (p, u, v) => -f(p, u, v);
const grow = (f: Field, d: number): Field => (p, u, v) => f(p, u, v) - d;
type Proj = (p: V3, u: number, v: number) => P2;
const SIDE: Proj = (p) => [p[2], p[1]];
type Pt = P2 | [number, number, number];
/** Open line in a projection: negative on the side of `ref`. */
function line(proj: Proj, pts: Pt[], ref: P2, smooth = true): Field {
  const poly = smooth ? outline(pts, false, 0.003) : (pts.map((q) => [q[0], q[1]]) as P2[]);
  const sd = fastSD(poly, false, 0.08);
  const s = sd(ref[0], ref[1]) < 0 ? 1 : -1;
  return (p, u, v) => { const q = proj(p, u, v); return s * sd(q[0], q[1]); };
}
/** Closed outline in a projection: negative inside. */
function loop(proj: Proj, pts: Pt[], smooth = true): Field {
  const poly = smooth ? outline(pts, true, 0.003) : (pts.map((q) => [q[0], q[1]]) as P2[]);
  const sd = fastSD(poly, true, 0.08);
  return (p, u, v) => { const q = proj(p, u, v); return sd(q[0], q[1]); };
}

/** Outlines on the skin's chart. The sign comes from the chart (inside the outline, or the side of `ref`);
 *  the magnitude is the true distance in metres to the outline as it lies on the skin, so gaps are metric. */
function chartField(pts: Pt[], closed: boolean, ref?: P2, smooth = true): Field {
  const net = priusSkin();
  const poly = smooth ? outline(pts, closed, 0.012) : (pts.map((q) => [q[0], q[1]]) as P2[]);
  const sd = polySD(poly, closed);
  const s = closed ? 1 : sd(ref![0], ref![1]) < 0 ? 1 : -1;
  // the outline on the skin, hashed into cells
  const CELL = 0.03;
  const cells = new Map<string, number[]>();
  const pts3: number[] = [];
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const addPt = (p: V3) => {
    const k = key(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL), Math.floor(p[2] / CELL));
    let c = cells.get(k);
    if (!c) cells.set(k, (c = []));
    c.push(pts3.length);
    pts3.push(p[0], p[1], p[2]);
  };
  const n = poly.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const pa = net.at(a[0], a[1]), pb = net.at(b[0], b[1]);
    const k = Math.max(1, Math.ceil(Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]) / 0.0015));
    for (let j = 0; j < k; j++) addPt(net.at(a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k));
  }
  if (!closed) addPt(net.at(poly[n - 1][0], poly[n - 1][1]));
  // sign of whole chart cells that lie clear of the outline, found once
  const G = 0.06, far = new Map<number, number>();
  const signAt = (I: number, J: number) => {
    const ci = Math.floor(I / G), cj = Math.floor(J / G), k = ci * 4096 + cj + 64;
    let c = far.get(k);
    if (c === undefined) { const d = s * sd((ci + 0.5) * G, (cj + 0.5) * G); c = Math.abs(d) > G ? (d < 0 ? -1 : 1) : 0; far.set(k, c); }
    return c !== 0 ? c : s * sd(I, J) < 0 ? -1 : 1;
  };
  return (p, u, v) => {
    const sgn = signAt(net.iOf(u), net.jOf(v));
    const cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL), cz = Math.floor(p[2] / CELL);
    let best = CELL * CELL;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const c = cells.get(key(cx + i, cy + j, cz + k));
      if (!c) continue;
      for (const o of c) { const d = (pts3[o] - p[0]) ** 2 + (pts3[o + 1] - p[1]) ** 2 + (pts3[o + 2] - p[2]) ** 2; if (d < best) best = d; }
    }
    return sgn * Math.sqrt(best);
  };
}
const cloop = (pts: Pt[], smooth = true) => chartField(pts, true, undefined, smooth);
const cline = (pts: Pt[], ref: P2, smooth = true) => chartField(pts, false, ref, smooth);
const clipAll = (m: SMesh, s: Surface, ...f: Field[]) => { let r = m; for (const g of f) r = clip(r, g, s); return r; };

// ---------------------------------------------------------------- outlines (see docs/vehicles/REFS.md)

/** Door handle centres in side view [z, y], and how much the handles climb toward the tail. */
export const HANDLES = { front: [-0.02, 0.827] as P2, rear: [-1.095, 0.938] as P2, slope: -0.105 };

/** Side view [z, y]. Third element 1 = a sharp corner. */
export const LINES = {
  doorFront: [[0.9, 1.45], [0.985, 1.1], [1.05, 0.88], [1.066, 0.845, 1], [0.954, 0.751], [0.914, 0.636], [0.896, 0.4], [0.89, 0.22], [0.89, 0.1]] as Pt[],
  doorB: [[-0.14, 1.5], [-0.143, 0.98], [-0.146, 0.939], [-0.221, 0.734], [-0.25, 0.45], [-0.26, 0.22], [-0.262, 0.1]] as Pt[],
  doorRear: [[-1.22, 1.45], [-1.3, 1.27], [-1.444, 1.107, 1], [-1.37, 1.01], [-1.3, 0.9], [-1.19, 0.78], [-1.075, 0.66], [-0.972, 0.5], [-0.928, 0.3], [-0.92, 0.1]] as Pt[],
  doorBottom: 0.243,
  fuelFlap: { z0: -1.69, z1: -1.45, y0: 0.872, y1: 1.028, r: 0.032 },
};

/** Outlines on the skin's chart [key row I, feature column J] (third element 1 = sharp corner). */
export function chartOutlines() {
  const r = ROW, c = COL;
  return {
    bonnet: [[r.F7, -1], [r.F7, c.CD, 1], [r.FK, c.CD, 1], [r.FK, -1]] as Pt[],
    headlamp: [[r.F7, c.CD, 1], [r.F8, c.CD], [r.F9, c.CD], [r.F10, c.CD, 1], [r.F10, c.CG, 1], [r.F9, c.CB], [r.F8, c.CB + 0.35], [r.F7, c.CB + 0.5], [r.F6, c.CB + 0.45], [r.F5 + 0.1, c.CB + 0.1, 1], [r.F5, c.CG, 1], [r.F6 + 0.5, c.CB - 0.3, 1], [r.F6 + 0.75, c.CG], [r.F6 + 0.85, c.CD + 0.4]] as Pt[],
    fogPod: [[r.F4, c.CB - 0.06, 1], [r.F2 + 0.05, c.CB - 0.06, 1], [r.F3, c.CG + 0.05, 1]] as Pt[],
    intake: [[r.F1 + 0.45, -1], [r.F1 + 0.45, c.CR + 0.6], [r.F2 + 0.1, c.CD - 0.04, 1], [r.F2 + 0.75, c.CR + 0.35], [r.F3 - 0.08, c.CC + 0.5], [r.F3 - 0.05, -1]] as Pt[],
    slot: [[r.F5 - 0.14, -1], [r.F5 - 0.14, c.CC], [r.F5 - 0.04, c.CD - 0.06, 1], [r.F5 + 0.1, c.CC], [r.F5 + 0.1, -1]] as Pt[],
    windscreen: [[r.FK + 0.62, -1], [r.FK + 0.62, c.CR], [r.FK + 0.78, c.CD - 0.38, 1], [r.W2, c.CD - 0.36], [r.M0, c.CD - 0.36], [r.M1, c.CD - 0.38], [r.M1 + 0.42, c.CD - 0.5, 1], [r.M1 + 0.45, c.CR - 0.5], [r.M1 + 0.45, -1]] as Pt[],
    dlo: [[r.FK + 0.12, c.CB - 0.04, 1], [r.W1, c.CD + 0.34], [r.W2, c.CD + 0.3], [r.M0, c.CD + 0.26], [r.M2, c.CD + 0.24], [r.M4, c.CD + 0.24], [r.RK, c.CD + 0.24], [r.R1, c.CD + 0.26], [r.R2, c.CD + 0.3], [r.R3 - 0.12, c.CB - 0.35, 1], [r.R2, c.CB - 0.04], [r.R1, c.CB - 0.04], [r.M4, c.CB - 0.04], [r.M0, c.CB - 0.04], [r.W1, c.CB - 0.04]] as Pt[],
    tailgate: [[r.RK + 0.62, -1], [r.RK + 0.62, c.CR + 0.2], [r.R1 - 0.2, c.CR + 0.55, 1], [r.R2, c.CR + 0.55], [r.R3, c.CR + 0.6], [r.R4, c.CR + 0.55], [r.R5, c.CR + 0.3], [r.R6, c.CR + 0.15], [r.R7, c.CR + 0.1], [r.R8, c.CR - 0.3], [r.R9 - 0.1, c.CC + 0.05, 1], [r.R9 - 0.1, -1]] as Pt[],
    backlight: [[r.R1 - 0.12, -1], [r.R1 - 0.12, c.CR], [r.R1 + 0.05, c.CR + 0.42, 1], [r.R2, c.CR + 0.42], [r.R3 - 0.15, c.CR + 0.46, 1], [r.R3 - 0.12, c.CR], [r.R3 - 0.12, -1]] as Pt[],
    lowerGlass: [[r.R4 + 0.75, -1], [r.R4 + 0.75, c.CR - 0.1], [r.R5, c.CR + 0.12, 1], [r.R6, c.CR - 0.02, 1], [r.R6, -1]] as Pt[],
    tailLamp: [[r.R3, c.CS, 1], [r.R3 + 0.55, c.CB + 0.45], [r.R4 - 0.12, c.CB], [r.R4 - 0.06, c.CD + 0.2], [r.R4, c.CR + 0.6, 1], [r.R5, c.CR + 0.36], [r.R6, c.CR + 0.21], [r.R7, c.CR + 0.16, 1], [r.R8, c.CD + 0.5], [r.R9, c.CB - 0.05, 1], [r.R8, c.CB + 0.12], [r.R7, c.CB + 0.2], [r.R6, c.CB + 0.25], [r.R5, c.CB + 0.4], [r.R4 + 0.35, c.CS - 0.35], [r.R3 + 0.9, c.CS - 0.1]] as Pt[],
  };
}
/** Plates and emblems: centre heights (m), sizes. */
export const ENDS = {
  plateF: { y: 0.447, w: 0.52, h: 0.11 }, plateR: { y: 0.783, w: 0.52, h: 0.11 },
  emblemF: [0, 0.578] as P2, emblemR: [0, 0.924] as P2,
};

// ---------------------------------------------------------------- build

export interface PanelSet { panels: Panel[]; /** Left-half region meshes kept for decals and inner shells. */ regions: Record<string, SMesh>; surfaces: { skin: Surface } }

export function buildPanels(o: { tol?: number; maxLen?: number } = {}): PanelSet {
  const it = panelSteps(o);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** buildPanels in steps (the game builds the taxi a step per task, so no frame waits on the whole skin). */
export function* panelSteps(o: { tol?: number; maxLen?: number } = {}): Generator<string, PanelSet> {
  const net = priusSkin();
  const S = net.surface;
  const skin = tessellate(S, { tol: o.tol ?? 0.00015, maxLen: o.maxLen ?? 0.028 });
  yield 'tessellate';
  const r = ROW, c = COL;
  const CO = chartOutlines();
  const rowAfter = (I: number): Field => (_p, u) => I - net.iOf(u); // negative behind (after) key row I
  const colAfter = (J: number): Field => (_p, _u, v) => J - net.jOf(v); // negative outboard of column J

  // ---- side-view lines
  const L = LINES;
  const fDoorFront = line(SIDE, L.doorFront, [0, 0.6]); // negative behind the line
  const fB = line(SIDE, L.doorB, [0.5, 0.6]); // negative ahead of the B line
  const fRear = line(SIDE, L.doorRear, [-0.6, 0.6]); // negative ahead of the rear-door line
  const fAboveBottom: Field = (p) => L.doorBottom - p[1];
  const ff = L.fuelFlap;
  const fFlap = loop(SIDE, (() => {
    const cz = (ff.z0 + ff.z1) / 2, cy = (ff.y0 + ff.y1) / 2, w = ff.z1 - ff.z0, h = ff.y1 - ff.y0, out: P2[] = [];
    for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 8; i++) { const a = (a0 + i / 8) * (Math.PI / 2); const z = cz + sx * (w / 2 - ff.r) + Math.cos(a) * ff.r; out.push([z, cy + sy * (h / 2 - ff.r) + Math.sin(a) * ff.r + (z - cz) * -0.14]); }
    return out;
  })(), false);
  const onSide: Field = (p) => 0.5 - p[0];
  const belowBeltCol = colAfter(c.CB - 0.02); // negative below the belt

  // ---- chart outlines
  const bonnet = cloop(CO.bonnet), headlamp = cloop(CO.headlamp), fogPod = cloop(CO.fogPod), intake = cloop(CO.intake), slot = cloop(CO.slot);
  const screen = cloop(CO.windscreen), dlo = cloop(CO.dlo), tailgate = cloop(CO.tailgate), backlight = cloop(CO.backlight), lowerGlass = cloop(CO.lowerGlass), tailLamp = cloop(CO.tailLamp);
  // bumper to wing: the bonnet's leading edge to the headlamp, then from under the headlamp to the arch
  const frontBumper = cloop([[-1, -1], [-1, 13], [r.F8, 13], [r.F8, c.CD], [r.F7, c.CD], [r.F7, -1]], false);
  // tail: everything under the garnish, and the corner between the lamp and the arch below the lamp's tip
  const rearBumper = cloop([[r.R9 - 0.1, -1], [r.R9 - 0.1, c.CC + 0.05], [r.R8, c.CR - 0.3], [r.R7, c.CR + 0.1], [r.R7, c.CD], [r.R9, c.CB], [r.R9, 13], [99, 13], [99, -1]], false);
  const valance = cline([[r.R11, -1], [r.R11, c.CD], [r.R10 + 0.55, c.CB], [r.R10 + 0.3, c.CS], [r.R10 + 0.3, 13]], [r.R12, 2]);
  const spoilerEdge = rowAfter(r.R4); // negative under the spoiler's edge

  const panels: Panel[] = [];
  const regions: Record<string, SMesh> = {};
  /** Cut a region out of the skin (CUT short of every outline), hem it, register it. */
  const add = (name: string, fields: Field[], mat: MatKey, node: NodeKey, opt: { hem?: number; noHem?: boolean; extra?: Partial<Panel>; /** Cut without a gap and left unhemmed (the neighbour continues the surface). */ flush?: Field[] } = {}) => {
    const m = clipAll(skin, S, ...fields.map((f) => grow(f, -CUT)), ...(opt.flush ?? [])).compact();
    const onFlush = (q: V3) => (opt.flush ?? []).some((f) => Math.abs(f(q, 0, 0)) < 3e-4);
    regions[name] = m;
    if (m.nt === 0) return m;
    const out = m.clone();
    if (!opt.noHem) {
      const loops = boundaryLoops(m, (a, b) => !(Math.abs(a[0]) < 1e-5 && Math.abs(b[0]) < 1e-5) && !(onFlush(a) && onFlush(b)));
      out.append(hem(m, loops, { r: HEM_R, depth: opt.hem ?? 0.012 }));
    }
    panels.push({ name, mesh: out, mat, node, ...opt.extra });
    return m;
  };
  const inset = (f: Field, d: number) => grow(f, -d);
  const raw = (name: string, fields: Field[]) => { regions[name] = clipAll(skin, S, ...fields).compact(); };
  const body = 'body' as NodeKey;

  yield 'panels';
  // ---- nose
  const lamps = and(not(headlamp), not(fogPod));
  add('bumperF', [frontBumper, lamps, not(intake), not(slot)], 'paint', body);
  add('headlampLens', [headlamp], 'lensClear', body, { noHem: true });
  add('fogLens', [fogPod], 'blackGloss', body, { noHem: true });
  add('intakeFace', [intake], 'blackGrain', body, { noHem: true });
  add('slotFace', [slot], 'blackGrain', body, { noHem: true });
  add('bonnet', [bonnet], 'paint', 'bonnet', { hem: 0.02 });
  yield 'panels';
  // ---- wing: behind the bumper, outboard of the bonnet, ahead of the front door, under the glazing
  add('wingF', [not(frontBumper), not(bonnet), not(headlamp), not(fDoorFront), not(dlo), not(screen), or(belowBeltCol, not(rowAfter(r.FK)))], 'paint', body);
  yield 'panels';
  // ---- doors (skins below the belt)
  const scoop = (zc: number, yc: number, slope: number) => loop(SIDE, Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a); const sx = Math.sign(cs) * Math.abs(cs) ** 0.55 * 0.108, sy = Math.sign(sn) * Math.abs(sn) ** 0.7 * 0.036; return [zc + sx, yc + sy - sx * slope] as P2; }), false);
  const hF = scoop(HANDLES.front[0], HANDLES.front[1], HANDLES.slope), hR = scoop(HANDLES.rear[0], HANDLES.rear[1], HANDLES.slope);
  add('doorF_skin', [fDoorFront, fB, fAboveBottom, onSide, belowBeltCol], 'paint', 'doorFL', { hem: 0.03, flush: [not(hF)] });
  add('doorR_skin', [not(fB), fRear, fAboveBottom, onSide, belowBeltCol], 'paint', 'doorRL', { hem: 0.03, flush: [not(hR)] });
  raw('handleF_scoop', [hF, onSide]);
  raw('handleR_scoop', [hR, onSide]);
  yield 'panels';
  // ---- sills, quarters, tail
  const sideBody = [or(and(not(fAboveBottom), fDoorFront), not(fRear)), not(rearBumper), not(tailLamp), not(tailgate), belowBeltCol, onSide] as Field[];
  add('quarterR', sideBody, 'paint', body, { extra: { rightOnly: true } });
  add('quarterL', [...sideBody, not(fFlap)], 'paint', body, { extra: { leftOnly: true } });
  add('fuelFlap', [fFlap, onSide], 'paint', 'fuelFlap', { extra: { leftOnly: true }, hem: 0.01 });
  add('bumperR', [rearBumper, not(tailLamp), not(valance)], 'paint', body);
  add('bumperR_lower', [rearBumper, valance], 'blackGrain', body);
  add('tailgate_lower', [tailgate, spoilerEdge, not(lowerGlass)], 'paint', 'tailgate', { hem: 0.025, flush: [] });
  add('lowerGlass', [lowerGlass], 'glassTint', 'tailgate', { noHem: true });
  // the clear section in the blade of the tail lamp (turn and reverse)
  const clearBand = cloop([[r.R5 + 0.35, c.CD - 0.4], [r.R5 + 0.35, c.CB - 0.1], [r.R6 + 0.6, c.CB - 0.1], [r.R6 + 0.6, c.CD - 0.4]], false);
  add('tailLampLens', [tailLamp, not(clearBand)], 'lensRed', body, { noHem: true });
  add('tailLampClear', [tailLamp, clearBand], 'lensClear', body, { noHem: true });
  raw('tailLampAll', [inset(tailLamp, CUT)]);

  yield 'panels';
  // ---- roof, glass, tailgate above the spoiler edge
  const aboveBelt = not(belowBeltCol);
  // the trough between the bonnet's rear edge and the foot of the screen (the black cowl panel sits in it)
  const cowl = cloop([[r.FK, -1], [r.FK, c.CD - 0.05], [r.FK + 0.78, c.CD - 0.38], [r.FK + 0.62, c.CR], [r.FK + 0.62, -1]], false);
  add('roof', [aboveBelt, not(dlo), not(screen), not(tailgate), not(bonnet), not(cowl), rowAfter(r.FK), not(tailLamp), or(not(rowAfter(r.R3)), colAfter(c.CR))], 'paint', body);
  raw('cowl', [cowl]);
  add('windscreen', [screen], 'glassScreen', body, { noHem: true });
  add('tailgate_upper', [tailgate, not(spoilerEdge), not(backlight)], 'paint', 'tailgate', { hem: 0.025 });
  add('backlight', [backlight], 'glassTint', 'tailgate', { noHem: true });
  const doorFz = and(fDoorFront, fB), doorRz = and(not(fB), fRear);
  const paneIn = inset(dlo, 0.024);
  const paneF = and(paneIn, inset(fDoorFront, 0.045), inset(fB, 0.05));
  const paneR = and(paneIn, inset(not(fB), 0.05), inset(fRear, 0.05));
  const paneQ = and(paneIn, inset(not(fRear), 0.03), (p: V3) => -1.72 - p[2]);
  const paneA = and(paneIn, inset(not(fDoorFront), 0.03));
  add('doorF_frame', [dlo, doorFz, not(paneF)], 'blackSatin', 'doorFL', { hem: 0.02 });
  add('doorF_glass', [paneF], 'glass', 'doorFL', { noHem: true });
  add('doorR_frame', [dlo, doorRz, not(paneR)], 'blackSatin', 'doorRL', { hem: 0.02 });
  add('doorR_glass', [paneR], 'glassTint', 'doorRL', { noHem: true });
  add('quarter_garnish', [dlo, not(fRear), not(paneQ)], 'blackGloss', body);
  add('quarter_glass', [paneQ], 'glassTint', body, { noHem: true });
  add('aPillar_garnish', [dlo, not(fDoorFront), not(paneA)], 'blackGloss', body);
  add('aPillar_light', [paneA], 'glass', body, { noHem: true });
  yield 'panels';
  // ---- regions used for inner parts (not panels of their own)
  // (a chart outline's distance is only known to 30 mm, the size of its hash cells: a band wider than that would cover the whole pane)
  raw('windscreen_frit', [inset(screen, CUT), not(inset(screen, 0.028))]);
  raw('backlight_frit', [inset(backlight, CUT), not(inset(backlight, 0.026))]);
  const cardTop = colAfter(c.CB + 0.35);
  raw('doorF_card', [inset(fDoorFront, 0.035), inset(fB, 0.035), inset(fAboveBottom, 0.04), onSide, cardTop]);
  raw('doorR_card', [inset(not(fB), 0.035), inset(fRear, 0.035), inset(fAboveBottom, 0.04), onSide, cardTop]);
  // the whole skin less its glazing: an unseen sheet behind the panels that closes every shut line to the sun
  raw('shadowHull', [not(screen), not(dlo), not(backlight), not(lowerGlass)]);
  return { panels, regions, surfaces: { skin: S } };
}
