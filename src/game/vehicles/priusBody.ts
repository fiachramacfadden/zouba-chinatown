// Toyota Prius (XW50, 2016-2018) body definition for the taxi: surfacing on top of the loft, and every outline the
// car is cut along (glazing, lamp units, grille openings, shut lines), each given once and used three ways: as a
// cut in the near mesh (carPanels.ts), as artwork in the baked maps for the lighter levels, and to place the
// parts built into the openings. Measured against the photographs listed in docs/vehicles/REFS.md.
import * as THREE from 'three';
import { SW, TA, TB, linearT, swatchUV, type BodyShape } from '../carBody';
import { drape, flatten, lineSD, locateBelt, locateSide, polySD, roundMax, type Located, type P2, type PanelFeature, type SurfPt, type Tint } from '../carPanels';

const S = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lin = (keys: P2[], x: number) => {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) return keys[i - 1][1] + ((keys[i][1] - keys[i - 1][1]) * (x - keys[i - 1][0])) / (keys[i][0] - keys[i - 1][0]);
  return keys[keys.length - 1][1];
};

export const PRIUS_ARCH_R = 0.368;
const AXLE = 1.35, WHEEL_R = 0.317;
/** The shoulder crease: from the headlamp's tip, under the glass, up to the tail lamp's fin. */
const SHOULDER: P2[] = [[-2.15, 1.0], [-1.5, 0.975], [-1.0, 0.94], [0, 0.885], [0.9, 0.855], [1.5, 0.8]];
/** The sweep low on the doors: from the sill behind the front wheel up to the rear arch. */
const sweepY = (z: number) => 0.335 + (0.9 - z) * 0.15;

/** Creases and flares over the loft (BodySpec.relief). */
export function priusRelief(z: number, y: number, x: number, top: boolean) {
  if (top) {
    if (z < 0.96 || z > 2.26) return 0;
    // bonnet: a raised centre between two creases that close in toward the badge
    const xc = 0.56 - 0.45 * Math.min(1, (z - 0.96) / 1.24);
    const h = 0.02 * S((z - 0.96) / 0.14) * (1 - S((z - 2.02) / 0.22));
    return h * (1 - S((x - xc) / 0.13));
  }
  let d = 0;
  if (z < 1.55 && z > -2.2) {
    const below = lin(SHOULDER, z) - y;
    d += 0.012 * S((below + 0.014) / 0.03) * (1 - S((below - 0.03) / 0.3)) * S((1.55 - z) / 0.25) * S((z + 2.2) / 0.2);
  }
  if (z < 0.97 && z > -1.02) {
    const up = y - sweepY(z);
    if (up > -0.03) d -= 0.012 * S((up + 0.03) / 0.08) * Math.exp(-Math.max(0, up) / 0.13) * S((0.97 - z) / 0.1) * S((z + 1.02) / 0.1);
  }
  for (const ax of [AXLE, -AXLE]) {
    const r = Math.hypot(z - ax, y - WHEEL_R) - PRIUS_ARCH_R;
    if (r > -0.02 && r < 0.11) d += 0.011 * (1 - S(r / 0.11));
  }
  return d;
}

// ---------------------------------------------------------------- glazing (in the loft's own coordinates)

/** Metres of arc per unit t over the roof / glass (as the region maps use). */
const SA = 2.2;
const GL = {
  tRail: 0.225, cowl: 0.93, screenTop: 0.08, roofRear: -1.02, rearGlassEnd: -2.0,
  dloFront: 0.86, sail: 0.64, bPillar: -0.44, bW: 0.11, split: -1.03, splitW: 0.028, frame: -1.3, frameW: 0.07,
  dloRear: (y: number) => -1.9 + (y - 1.06) * 2.4,
};

export interface PriusGlazing {
  /** Negative inside each pane. */
  screen(p: SurfPt): number;
  rear(p: SurfPt): number;
  panes: ((p: SurfPt) => number)[];
  /** Negative inside the side opening as a whole (panes, pillars and frames). */
  dlo(p: SurfPt): number;
}

export function priusGlazing(shape: BodyShape): PriusGlazing {
  let lastZ = NaN, nT = 3;
  const tl = (p: SurfPt) => {
    if (p.z !== lastZ) {
      lastZ = p.z;
      nT = shape.section(p.z).nT;
    }
    return linearT(nT, Math.min(p.t, TA));
  };
  const rail = (p: SurfPt) => (GL.tRail - 0.006 - tl(p)) * SA; // distance in from the roof rail, over the roof
  const screen = (p: SurfPt) => roundMax(0.035, 0.035 - (p.z - GL.screenTop) * 1.05, 0.035 - (GL.cowl - p.z) * 1.1, 0.035 - rail(p));
  const rear = (p: SurfPt) => roundMax(0.04, 0.045 - (GL.roofRear - p.z) * 1.3, 0.045 - (p.z - GL.rearGlassEnd) * 1.6, 0.045 - rail(p));
  const fromRail = (p: SurfPt) => (tl(p) - GL.tRail) * SA - 0.008;
  const above = (p: SurfPt) => (TA - tl(p)) * SA - 0.006;
  const tail = (p: SurfPt) => (p.z - GL.dloRear(p.y)) * 0.38; // the quarter light's raked rear edge
  const dlo = (p: SurfPt) => Math.max(-fromRail(p), -above(p), p.z - GL.dloFront, -tail(p));
  const pane = (zF: number, zR: number, tailEdge = false) => (p: SurfPt) =>
    roundMax(0.02, 0.016 - fromRail(p), 0.016 - above(p), p.z - zF, zR - p.z, tailEdge ? 0.016 - tail(p) : -1);
  return {
    screen, rear, dlo,
    panes: [
      pane(GL.sail, GL.bPillar + GL.bW / 2),
      pane(GL.bPillar - GL.bW / 2, GL.split + GL.splitW / 2),
      pane(GL.split - GL.splitW / 2, GL.frame + GL.frameW / 2),
      pane(GL.frame - GL.frameW / 2, -3, true),
    ],
  };
}

// ---------------------------------------------------------------- outlines

export interface PriusOutlines {
  len: number;
  /** Belt height at belt-chart arc a. */
  yb: (a: number) => number;
  A: (z: number) => number;
  // belt chart (a from the nose centre, y)
  headlamp: P2[];
  pod: P2[];
  intake: P2[];
  slot: P2[];
  tail: P2[];
  tailClear: P2[];
  lowerGlass: P2[];
  bonnetEdge: P2[];
  tailgate: P2[];
  frontSeam: P2[];
  rearSeam: P2[];
  plateF: P2[];
  plateR: P2[];
  // side view (z, y)
  doorFront: P2[];
  doorB: P2[];
  doorRear: P2[];
  sill: P2[];
  fuelFlap: P2[];
  handles: P2[];
  rc: number;
}

const cache = new WeakMap<BodyShape, PriusOutlines>();
export function priusOutlines(shape: BodyShape): PriusOutlines {
  let o = cache.get(shape);
  if (o) return o;
  const spec = shape.spec;
  const A = shape.beltS, len = shape.beltLen;
  const zOfA = (a: number) => {
    let lo = spec.zMin, hi = spec.zMax;
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2;
      if (A(mid) > a) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const yb = (a: number) => shape.section(zOfA(Math.max(0, Math.min(len, a)))).yB;
  const belt = (z: number) => shape.section(z).yB;
  const cA = A(1.98); // the front corner
  const tipA = A(1.4);
  const B = (a: number, dy: number): P2 => [a, yb(a) + dy];
  // Headlamp: a slim blade from a point beside the badge, under the bonnet edge, round the corner and back
  // along the wing to a tip; a tick drops from its outer end toward the bumper pod.
  const headlamp = flatten([
    B(0.25, -0.026), B(0.42, -0.012), B(0.6, -0.009), B(cA, -0.008), B(cA + 0.2, -0.008), B(tipA - 0.12, -0.008), B(tipA, -0.012),
    B(tipA - 0.13, -0.038), B(cA + 0.24, -0.074), B(cA + 0.15, -0.112), [cA + 0.115, 0.612], [cA + 0.085, 0.566], [cA + 0.05, 0.562], [cA + 0.02, 0.615],
    [cA - 0.1, 0.645], [0.56, 0.662], [0.42, 0.676],
  ], true, 5);
  // Bumper pod: an upright triangle of stacked LEDs under the headlamp's tick
  const pod: P2[] = flatten([[cA + 0.07, 0.5], [cA + 0.135, 0.39], [cA + 0.11, 0.352], [cA + 0.035, 0.36], [cA + 0.036, 0.435]], true, 4);
  const half = (h: P2[]) => [...h, ...h.slice(1, -1).reverse().map(([a, b]) => [-a, b] as P2)];
  const intake = flatten(half([[0, 0.395], [0.36, 0.402], [0.55, 0.425], [0.62, 0.395], [0.6, 0.3], [0.5, 0.236], [0, 0.226]]), true, 5);
  const slot: P2[] = half([[0, 0.566], [0.2, 0.576], [0.44, 0.611], [0.47, 0.59], [0.2, 0.541], [0, 0.531]]);
  const R = (d: number) => len - d;
  const rc = len - A(-2.0); // the tail corner, measured from the tail centre
  // Tail lamp: an arm along the belt (inward under the spoiler, forward into a fin on the wing) and a tall blade
  // down the corner to a point above the bumper's black lower part.
  const tail = flatten([
    [R(rc - 0.2), 1.012], [R(rc - 0.1), 1.024], [R(rc + 0.02), 1.036], [R(rc + 0.17), 1.048], [R(rc + 0.31), 1.058], [R(rc + 0.27), 1.036], [R(rc + 0.1), 0.99],
    [R(rc + 0.045), 0.88], [R(rc + 0.028), 0.7], [R(rc + 0.005), 0.53], [R(rc - 0.03), 0.455], [R(rc - 0.06), 0.56], [R(rc - 0.095), 0.76], [R(rc - 0.125), 0.92], [R(rc - 0.15), 0.972], [R(rc - 0.2), 0.985],
  ], true, 5);
  // the clear part of the blade (reversing and indicator lamps)
  const tailClear = flatten([[R(rc - 0.1), 0.85], [R(rc + 0.02), 0.85], [R(rc + 0.012), 0.775], [R(rc - 0.086), 0.775]], true, 3);
  // The upright glass under the spoiler, between the lamps
  const lowerGlass: P2[] = half([[R(0), 1.012], [R(rc - 0.215), 1.012], [R(rc - 0.165), 0.975], [R(rc - 0.14), 0.9], [R(rc - 0.145), 0.855], [R(rc - 0.2), 0.834], [R(0), 0.83]].map(([a, b]) => [a - len, b] as P2)).map(([a, b]) => [a + len, b] as P2);
  // Bonnet: its edge runs just over the belt from the scuttle, round over the lamps, to a V above the badge
  const bonnetEdge: P2[] = [];
  for (let z = GL.cowl - 0.01; z < 2.2; z += 0.06) bonnetEdge.push([A(z), belt(z) + 0.012]);
  bonnetEdge.push([0.3, yb(0.3) + 0.004], [0.16, yb(0.16) - 0.012], [0, yb(0) - 0.03]);
  bonnetEdge.reverse();
  const tailgate = flatten([[R(0), 0.452], [R(rc - 0.34), 0.457], [R(rc - 0.21), 0.5], [R(rc - 0.15), 0.66], [R(rc - 0.155), 0.8], [R(rc - 0.18), 0.86]].reverse() as P2[], false, 4);
  // bumper to wing seams (side view)
  const frontSeam: P2[] = [[1.9, 0.655], [1.8, 0.56], [1.7, 0.47]];
  const rearSeam: P2[] = [[-2.03, 0.76], [-1.87, 0.63], [-1.7, 0.5]];
  const pf = 0.472, pr = 0.605;
  const plateF: P2[] = [[-0.275, pf - 0.07], [0.275, pf - 0.07], [0.275, pf + 0.07], [-0.275, pf + 0.07]];
  const plateR: P2[] = [[R(-0.285), pr - 0.075], [R(0.285), pr - 0.075], [R(0.285), pr + 0.075], [R(-0.285), pr + 0.075]];
  // doors (side view): straight where the door rig cuts them
  const sillY = 0.262;
  const doorFront: P2[] = [[0.9, belt(0.9) + 0.02], [0.9, sillY]];
  const doorB: P2[] = [[GL.bPillar, belt(GL.bPillar) + 0.02], [GL.bPillar, sillY]];
  const ra = -AXLE, rr = PRIUS_ARCH_R + 0.075;
  const dr: P2[] = [[GL.frame - 0.02, belt(GL.frame) + 0.02], [GL.frame - 0.015, 0.84]];
  for (let k = 0; k <= 6; k++) {
    const ang = 1.36 - (k / 6) * 1.0;
    dr.push([ra + Math.cos(ang) * rr, WHEEL_R + Math.sin(ang) * rr]);
  }
  dr.push([ra + rr + 0.005, sillY]);
  const doorRear = flatten(dr, false, 3);
  const sill: P2[] = [[0.9, sillY], [ra + rr + 0.005, sillY]];
  const fz = ra + 0.06, fy = belt(ra) - 0.2;
  const fuelFlap = flatten([[fz - 0.075, fy - 0.06], [fz, fy - 0.062], [fz + 0.075, fy - 0.06], [fz + 0.077, fy], [fz + 0.075, fy + 0.06], [fz, fy + 0.062], [fz - 0.075, fy + 0.06], [fz - 0.077, fy]], true, 4);
  const handles: P2[] = [GL.bPillar + 0.22, GL.frame + 0.2].map((hz) => [hz, belt(hz) - 0.1] as P2);
  o = { len, yb, A, headlamp, pod, intake, slot, tail, tailClear, lowerGlass, bonnetEdge, tailgate, frontSeam, rearSeam, plateF, plateR, doorFront, doorB, doorRear, sill, fuelFlap, handles, rc };
  cache.set(shape, o);
  return o;
}

// ---------------------------------------------------------------- cuts

const GLASS_SIDE: Tint = [0.01, 0.014, 0.018, 0.64];
const GLASS_SCREEN: Tint = [0.012, 0.02, 0.022, 0.54];
const GLASS_REAR: Tint = [0.01, 0.014, 0.018, 0.62];
const LENS_CLEAR: Tint = [0.75, 0.8, 0.85, 0.1];
const LENS_RED: Tint = [0.42, 0.008, 0.014, 0.5];

export function priusFeatures(shape: BodyShape): PanelFeature[] {
  const O = priusOutlines(shape);
  const G = priusGlazing(shape);
  const spec = shape.spec;
  const f: PanelFeature[] = [];
  const rubber = swatchUV(SW.rubber);
  const all = { z0: spec.zMin, z1: spec.zMax, y0: 0, y1: 2 };
  const win = (name: string, sd: (p: SurfPt) => number, z0: number, z1: number, tint: Tint) =>
    f.push({ name, sd, z0, z1, y0: 0.8, y1: 2, where: 'top', res: 0.03, tol: 0.0035, inside: { glass: { depth: 0.004, tint, inner: 0.0045 }, wall: { depth: 0.011, uv: rubber } } });
  win('screen', G.screen, GL.screenTop, GL.cowl, GLASS_SCREEN);
  win('rearScreen', G.rear, GL.rearGlassEnd, GL.roofRear, GLASS_REAR);
  for (const F of f) F.inside.glass!.inner = undefined; // the screens are bonded in: no inner face to see
  win('frontDoorGlass', G.panes[0], GL.bPillar, GL.sail, GLASS_SIDE);
  win('rearDoorGlass', G.panes[1], GL.split, GL.bPillar, GLASS_SIDE);
  win('rearDoorQuarter', G.panes[2], GL.frame, GL.split, GLASS_SIDE);
  win('quarterLight', G.panes[3], -2.0, GL.frame, GLASS_SIDE);
  // what is left of each opening round the panes, as gloss black set just under the skin: the screens' printed
  // borders, the pillar appliques and the frames (cut, so their edges are as sharp as the glass's)
  const black: PanelFeature['inside'] = { floor: { depth: 0.002, uv: swatchUV(SW.gloss) }, wall: { depth: 0.002, uv: rubber } };
  const frit: PanelFeature['inside'] = { floor: { depth: 0.002, uv: swatchUV(SW.satin) }, wall: { depth: 0.002, uv: rubber } };
  f.push({ name: 'screenBorder', sd: (p) => G.screen(p) - 0.034, z0: GL.screenTop - 0.05, z1: GL.cowl + 0.05, y0: 0.8, y1: 2, where: 'top', res: 0.03, tol: 0.0035, inside: frit });
  f.push({ name: 'rearBorder', sd: (p) => G.rear(p) - 0.044, z0: GL.rearGlassEnd - 0.05, z1: GL.roofRear + 0.05, y0: 0.8, y1: 2, where: 'top', res: 0.03, tol: 0.0035, inside: frit });
  f.push({ name: 'sideFrames', sd: G.dlo, z0: -2.0, z1: GL.dloFront + 0.02, y0: 0.8, y1: 2, where: 'top', res: 0.03, tol: 0.0035, inside: black });
  // belt-chart openings
  const beltPoly = (name: string, poly: P2[], res: number, inside: PanelFeature['inside'], zr: [number, number]) => {
    const sd = polySD(poly);
    f.push({ name, sd: (p) => sd(p.a, p.y), z0: zr[0], z1: zr[1], y0: sd.box[2] - 0.02, y1: sd.box[3] + 0.02, res, inside });
  };
  const tub = swatchUV(SW.tub), gloss = swatchUV(SW.gloss), satin = swatchUV(SW.satin);
  beltPoly('headlamp', O.headlamp, 0.011, { glass: { depth: 0, tint: LENS_CLEAR }, wall: { depth: 0.055, uv: tub }, floor: { depth: 0.055, uv: tub } }, [1.3, spec.zMax]);
  beltPoly('pod', O.pod, 0.011, { glass: { depth: 0, tint: LENS_CLEAR }, wall: { depth: 0.03, uv: swatchUV(SW.chrome) }, floor: { depth: 0.03, uv: tub } }, [1.7, spec.zMax]);
  beltPoly('tailClear', O.tailClear, 0.012, { glass: { depth: 0, tint: LENS_CLEAR }, floor: { depth: 0.03, uv: swatchUV(SW.silver) } }, [spec.zMin, -1.8]);
  beltPoly('tail', O.tail, 0.012, { glass: { depth: 0, tint: LENS_RED }, wall: { depth: 0.03, uv: swatchUV(SW.red) }, floor: { depth: 0.03, uv: swatchUV(SW.red) } }, [spec.zMin, -1.5]);
  beltPoly('lowerGlass', O.lowerGlass, 0.016, { glass: { depth: 0.03, tint: [0.008, 0.01, 0.012, 0.8] }, wall: { depth: 0.04, uv: gloss }, floor: { depth: 0.04, uv: gloss } }, [spec.zMin, -1.9]);
  beltPoly('intake', O.intake, 0.014, { wall: { depth: 0.045, uv: satin }, floor: { depth: 0.045, uv: swatchUV(SW.mesh) } }, [1.8, spec.zMax]);
  beltPoly('slot', O.slot, 0.012, { wall: { depth: 0.022, uv: satin }, floor: { depth: 0.022, uv: swatchUV(SW.mesh) } }, [1.9, spec.zMax]);
  beltPoly('plateF', O.plateF, 0.02, { wall: { depth: 0.006 }, floor: { depth: 0.006 } }, [2.0, spec.zMax]);
  beltPoly('plateR', O.plateR, 0.02, { wall: { depth: 0.008 }, floor: { depth: 0.008 } }, [spec.zMin, -2.0]);
  // door-handle scoops
  for (const [hz, hy] of O.handles) {
    f.push({ name: 'handleScoop', sd: (p) => Math.hypot((p.zd - hz) / 2.2, p.y - (hy - 0.006)) * 1.6 - 0.058, z0: hz - 0.16, z1: hz + 0.16, y0: hy - 0.07, y1: hy + 0.06, where: 'side', res: 0.012, inside: { floor: { depth: 0.016 }, wall: { depth: 0.016 } } });
  }
  // shut lines
  // (no floor: the channel opens onto the dark of the body's inner shell)
  const gapIn: PanelFeature['inside'] = { wall: { depth: 0.008, uv: swatchUV(SW.gapFloor) } };
  const band = (name: string, line: P2[], chart: 'side' | 'belt', half: number, res: number, extra: Partial<PanelFeature> = {}) => {
    const L = lineSD(line);
    const c = chart === 'side' ? (p: SurfPt) => [p.zd, p.y] : (p: SurfPt) => [p.a, p.y];
    f.push({
      name, half, res, inside: gapIn, ...all,
      sd: (p) => { const q = c(p); return L.s(q[0], q[1]); },
      end: (p) => { const q = c(p); return L.e(q[0], q[1]); },
      y0: L.box[2] - 0.03, y1: L.box[3] + 0.03,
      ...(chart === 'side' ? { z0: L.box[0] - 0.2, z1: L.box[1] + 0.2, where: 'side' as const } : {}),
      ...extra,
    });
  };
  band('doorFront', O.doorFront, 'side', 0.0022, 0.03);
  band('doorB', O.doorB, 'side', 0.0022, 0.03);
  band('doorRear', O.doorRear, 'side', 0.0022, 0.022);
  band('sill', O.sill, 'side', 0.0022, 0.03);
  band('frontSeam', O.frontSeam, 'side', 0.0018, 0.025);
  band('rearSeam', O.rearSeam, 'side', 0.0018, 0.025);
  band('bonnet', O.bonnetEdge, 'belt', 0.0022, 0.022, { z0: 0.85, z1: spec.zMax });
  band('tailgate', O.tailgate, 'belt', 0.0022, 0.022, { z0: spec.zMin, z1: -1.9 });
  {
    const sd = polySD(O.fuelFlap);
    f.push({ name: 'fuelFlap', half: 0.0016, res: 0.012, inside: gapIn, side: 1, where: 'side', sd: (p) => sd(p.zd, p.y), z0: sd.box[0] - 0.1, z1: sd.box[1] + 0.1, y0: sd.box[2] - 0.03, y1: sd.box[3] + 0.03 });
  }
  return f;
}

// ---------------------------------------------------------------- parts built into the openings

/** The headlamp's light guide: along the lower edge and down the tick (belt chart). */
export const GUIDE = (cA: number, yb: (a: number) => number): P2[] => [[0.36, 0.688], [0.5, 0.676], [cA - 0.1, 0.656], [cA + 0.01, 0.63], [cA + 0.055, 0.578], [cA + 0.082, 0.578], [cA + 0.112, 0.625], [cA + 0.16, yb(cA + 0.16) - 0.1]];

/** A piece for the body mesh: every vertex on one material swatch of the baked maps. */
export interface Inlay { g: THREE.BufferGeometry; sw: number }
/** A clear or tinted piece for the glass mesh. */
export interface Pane { g: THREE.BufferGeometry; tint: Tint }

function tubeAlong(pts: THREE.Vector3[], r: number, seg = 4) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(4, pts.length * 2), r, seg, false);
}

export function priusInlays(shape: BodyShape): { inlays: Inlay[]; panes: Pane[] } {
  const O = priusOutlines(shape);
  const inlays: Inlay[] = [];
  const panes: Pane[] = [];
  const cA = O.A(1.98);
  const tipA = O.A(1.4);
  for (const side of [1, -1] as const) {
    const lb = (a: number, y: number) => locateBelt(shape, a, y, side);
    const sunk = (l: Located, d: number) => l.pos.clone().addScaledVector(l.normal, -d);
    const basis = (l: Located) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), l.normal);
    // ---- headlamp: a bright reflector shelf, the projector in its bezel, an amber strip toward the wing tip and
    // the light guide along the lower edge and down the tick
    const refl: P2[] = [];
    for (const [a, dy] of [[0.4, -0.022], [0.6, -0.018], [cA, -0.016], [cA + 0.2, -0.018], [tipA - 0.14, -0.022], [cA + 0.22, -0.066], [cA + 0.1, -0.092], [cA - 0.06, -0.078], [0.52, -0.045]] as P2[]) refl.push([a, O.yb(a) + dy]);
    inlays.push({ g: drape(refl, lb, -0.04, 0.05), sw: SW.reflector });
    {
      const l = lb(cA + 0.045, O.yb(cA + 0.045) - 0.058);
      const q = basis(l);
      const bezel = new THREE.CylinderGeometry(0.036, 0.04, 0.03, 20, 1, true).rotateX(Math.PI / 2).applyQuaternion(q);
      bezel.translate(...sunk(l, 0.03).toArray());
      inlays.push({ g: bezel, sw: SW.chrome });
      const back = new THREE.CircleGeometry(0.04, 20).applyQuaternion(q);
      back.translate(...sunk(l, 0.044).toArray());
      inlays.push({ g: back, sw: SW.tub });
      const lens = new THREE.SphereGeometry(0.03, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55).applyQuaternion(q);
      lens.translate(...sunk(l, 0.034).toArray());
      inlays.push({ g: lens, sw: SW.projector });
      // main-beam reflector beside it
      const l2 = lb(cA - 0.07, O.yb(cA - 0.07) - 0.052);
      const bowl = new THREE.SphereGeometry(0.024, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1.2, 1, 0.6).applyQuaternion(basis(l2));
      bowl.scale(1, 1, 1);
      bowl.translate(...sunk(l2, 0.02).toArray());
      const bg = bowl.index ? bowl.toNonIndexed() : bowl;
      // seen from inside the bowl
      const pa = bg.getAttribute('position') as THREE.BufferAttribute, na = bg.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i += 3) {
        for (const at of [pa, na]) {
          const x = at.getX(i + 1), y = at.getY(i + 1), z = at.getZ(i + 1);
          at.setXYZ(i + 1, at.getX(i + 2), at.getY(i + 2), at.getZ(i + 2));
          at.setXYZ(i + 2, x, y, z);
        }
      }
      for (let i = 0; i < na.count; i++) na.setXYZ(i, -na.getX(i), -na.getY(i), -na.getZ(i));
      inlays.push({ g: bg, sw: SW.led });
    }
    const amber: P2[] = [];
    for (const [a, dy] of [[cA + 0.27, -0.02], [tipA - 0.1, -0.016], [tipA - 0.03, -0.016], [tipA - 0.14, -0.04], [cA + 0.3, -0.056]] as P2[]) amber.push([a, O.yb(a) + dy]);
    inlays.push({ g: drape(amber, lb, -0.022, 0.05), sw: SW.amber });
    const guide: THREE.Vector3[] = [];
    for (const [a, y] of GUIDE(cA, O.yb)) guide.push(sunk(lb(a, y), 0.014));
    inlays.push({ g: tubeAlong(guide, 0.0055), sw: SW.led });
    // ---- bumper pod: four LED cells on a bright back
    for (let k = 0; k < 4; k++) {
      const y = 0.375 + k * 0.028, w = 0.044 - k * 0.009;
      const l = lb(cA + 0.076 - k * 0.003, y);
      const cell = new THREE.BoxGeometry(w, 0.018, 0.012).applyQuaternion(basis(l));
      cell.translate(...sunk(l, 0.02).toArray());
      inlays.push({ g: cell, sw: SW.led });
    }
    // ---- tail lamp: light-guide lines inside the red lens, along the arm and down the blade
    const R = (d: number) => O.len - d, rc = O.rc;
    const arm: THREE.Vector3[] = [], blade: THREE.Vector3[] = [], blade2: THREE.Vector3[] = [];
    for (const [a, y] of [[R(rc - 0.18), 1.0], [R(rc - 0.06), 1.012], [R(rc + 0.05), 1.022], [R(rc + 0.18), 1.036], [R(rc + 0.27), 1.047]] as P2[]) arm.push(sunk(lb(a, y), 0.012));
    for (const [a, y] of [[R(rc - 0.105), 0.965], [R(rc - 0.095), 0.9], [R(rc - 0.082), 0.87]] as P2[]) blade.push(sunk(lb(a, y), 0.012));
    for (const [a, y] of [[R(rc - 0.06), 0.71], [R(rc - 0.04), 0.6], [R(rc - 0.025), 0.5]] as P2[]) blade2.push(sunk(lb(a, y), 0.012));
    for (const pts of [arm, blade, blade2]) inlays.push({ g: tubeAlong(pts, 0.0075), sw: SW.redLed });
    // ---- intake slats and the slot's bar (each half reaches the centre line)
    for (const y of [0.262, 0.298, 0.334, 0.37]) {
      const w = y < 0.3 ? 0.5 + (y - 0.236) * 1.4 : 0.585;
      inlays.push({ g: drape([[0, y - 0.007], [w, y - 0.007 + (y > 0.36 ? 0.012 : 0)], [w, y + 0.007 + (y > 0.36 ? 0.012 : 0)], [0, y + 0.007]], lb, -0.016, 0.06), sw: SW.tub });
    }
    inlays.push({ g: drape([[0, 0.546], [0.2, 0.556], [0.43, 0.598], [0.43, 0.604], [0.2, 0.562], [0, 0.552]], lb, -0.01, 0.06), sw: SW.satin });
    // ---- chrome strip under the rear plate
    inlays.push({ g: drape([[R(0.46), 0.5], [R(0), 0.494], [R(0), 0.512], [R(0.46), 0.518]], lb, 0.004, 0.08), sw: SW.chrome });
    // ---- door handles: a grip bar across each scoop
    const ls = (z: number, y: number) => locateSide(shape, z, y, side);
    for (const [hz, hy] of O.handles) {
      const pts = [-0.085, -0.05, 0, 0.05, 0.085].map((dz, i) => ls(hz + dz, hy + 0.004).pos.clone().add(new THREE.Vector3(side * (i === 0 || i === 4 ? -0.004 : 0.004), 0, 0)));
      const bar = tubeAlong(pts, 0.011, 6);
      bar.scale(1, 1, 1);
      inlays.push({ g: bar, sw: 0 });
    }
  }
  return { inlays, panes };
}
