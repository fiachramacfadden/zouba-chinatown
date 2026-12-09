// Toyota Corolla Altis (E210, 2019 on) saloon body definition for the police car: surfacing on top of the loft,
// and every outline the car is cut along (glazing, lamp units, grille openings, shut lines), each given once and
// used three ways: as a cut in the near mesh (carPanels.ts), as artwork in the baked maps for the lighter levels,
// and to place the parts built into the openings. Measured against the photographs listed in
// docs/vehicles/REFS.md. Livery and markings are not here: they are the game's own layers in carModels.ts.
import * as THREE from 'three';
import { SW, TA, linearT, swatchUV, type BodyShape } from '../carBody';
import { drape, flatten, lineSD, locateBelt, locateSide, polySD, roundMax, type Located, type P2, type PanelFeature, type SurfPt, type Tint } from '../carPanels';

const S = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lin = (keys: P2[], x: number) => {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) return keys[i - 1][1] + ((keys[i][1] - keys[i - 1][1]) * (x - keys[i - 1][0])) / (keys[i][0] - keys[i - 1][0]);
  return keys[keys.length - 1][1];
};

export const ALTIS_ARCH_R = 0.385;
const AXLE = 1.4, WHEEL_R = 0.33;
/** The shoulder crease: from the headlamp's tip, through the door handles, up into the tail lamp's point. */
const SHOULDER: P2[] = [[-2.2, 1.0], [-1.6, 0.975], [-1.0, 0.922], [0, 0.872], [0.9, 0.838], [1.65, 0.735]];
/** The crease low on the doors, rising toward the rear arch. */
const sweepY = (z: number) => 0.37 + (0.95 - z) * 0.075;

/** Creases and flares over the loft (BodySpec.relief). */
export function altisRelief(z: number, y: number, x: number, top: boolean) {
  if (top) {
    if (z < 0.98 || z > 2.32) return 0;
    // bonnet: a raised centre between two creases that run in from the screen pillars toward the grille
    const xc = 0.6 - 0.36 * Math.min(1, (z - 0.98) / 1.3);
    const h = 0.017 * S((z - 0.98) / 0.16) * (1 - S((z - 2.06) / 0.26));
    return h * (1 - S((x - xc) / 0.11));
  }
  let d = 0;
  if (z < 1.7 && z > -2.25) {
    const below = lin(SHOULDER, z) - y;
    d += 0.011 * S((below + 0.012) / 0.028) * (1 - S((below - 0.03) / 0.28)) * S((1.7 - z) / 0.25) * S((z + 2.25) / 0.2);
  }
  if (z < 1.0 && z > -1.0) {
    const up = y - sweepY(z);
    if (up > -0.03) d -= 0.01 * S((up + 0.03) / 0.07) * Math.exp(-Math.max(0, up) / 0.12) * S((1.0 - z) / 0.1) * S((z + 1.0) / 0.1);
  }
  for (const ax of [AXLE, -AXLE]) {
    const r = Math.hypot(z - ax, y - WHEEL_R) - ALTIS_ARCH_R;
    if (r > -0.02 && r < 0.1) d += 0.012 * (1 - S(r / 0.1));
  }
  // rear bumper: a step out under the boot lid, round the corners
  if (z < -1.95 && y < 0.72 && y > 0.3) d += 0.008 * S((0.72 - y) / 0.04) * S((y - 0.3) / 0.1) * S((-1.95 - z) / 0.12);
  return d;
}

// ---------------------------------------------------------------- glazing (in the loft's own coordinates)

/** Metres of arc per unit t over the roof / glass (as the region maps use). */
const SA = 2.2;
export const ALTIS_GL = {
  tRail: 0.25, cowl: 0.95, screenTop: 0.03, roofRear: -1.0, rearGlassEnd: -1.7,
  dloFront: 0.87, sail: 0.7, bPillar: -0.38, bW: 0.1, split: -1.12, splitW: 0.03,
  dloRear: (y: number) => -1.43 + (y - 1.0) * 0.95,
};
const GL = ALTIS_GL;

export interface CutGlazing {
  /** Negative inside each pane. */
  screen(p: SurfPt): number;
  rear(p: SurfPt): number;
  panes: ((p: SurfPt) => number)[];
  /** Negative inside the side opening as a whole (panes, pillars and frames). */
  dlo(p: SurfPt): number;
}

export function altisGlazing(shape: BodyShape): CutGlazing {
  let lastZ = NaN, nT = 3;
  const tl = (p: SurfPt) => {
    if (p.z !== lastZ) {
      lastZ = p.z;
      nT = shape.section(p.z).nT;
    }
    return linearT(nT, Math.min(p.t, TA));
  };
  const rail = (p: SurfPt) => (GL.tRail - 0.006 - tl(p)) * SA; // distance in from the roof rail, over the roof
  const screen = (p: SurfPt) => roundMax(0.04, 0.035 - (p.z - GL.screenTop) * 1.05, 0.035 - (GL.cowl - p.z) * 1.1, 0.035 - rail(p));
  const rear = (p: SurfPt) => roundMax(0.05, 0.045 - (GL.roofRear - p.z) * 1.3, 0.045 - (p.z - GL.rearGlassEnd) * 1.6, 0.045 - rail(p));
  const fromRail = (p: SurfPt) => (tl(p) - GL.tRail) * SA - 0.008;
  const above = (p: SurfPt) => (TA - tl(p)) * SA - 0.006;
  const tail = (p: SurfPt) => (p.z - GL.dloRear(p.y)) * 0.72; // the rear door glass's raked rear edge
  const dlo = (p: SurfPt) => Math.max(-fromRail(p), -above(p), p.z - GL.dloFront, -tail(p));
  const pane = (zF: number, zR: number, tailEdge = false) => (p: SurfPt) =>
    roundMax(0.02, 0.016 - fromRail(p), 0.016 - above(p), p.z - zF, zR - p.z, tailEdge ? 0.016 - tail(p) : -1);
  return {
    screen, rear, dlo,
    panes: [
      pane(GL.sail, GL.bPillar + GL.bW / 2),
      pane(GL.bPillar - GL.bW / 2, GL.split + GL.splitW / 2),
      pane(GL.split - GL.splitW / 2, -3, true),
    ],
  };
}

// ---------------------------------------------------------------- outlines

export interface AltisOutlines {
  len: number;
  /** Belt height at belt-chart arc a. */
  yb: (a: number) => number;
  A: (z: number) => number;
  /** Arc of the front corner, and of the headlamp's tip on the wing. */
  cA: number;
  tipA: number;
  /** Tail corner, measured from the tail centre. */
  rc: number;
  // belt chart (a from the nose centre, y)
  headlamp: P2[];
  bar: P2[];
  grille: P2[];
  /** Half-width of the lower grille opening at height y. */
  grilleW: (y: number) => number;
  fogBracket: P2[];
  fog: [number, number, number];
  tail: P2[];
  tailClear: P2[];
  garnish: P2[];
  reflector: P2[];
  bonnetEdge: P2[];
  bootLid: P2[];
  plateF: P2[];
  plateR: P2[];
  // side view (z, y)
  frontSeam: P2[];
  rearSeam: P2[];
  doorFront: P2[];
  doorB: P2[];
  doorRear: P2[];
  sill: P2[];
  fuelFlap: P2[];
  handles: P2[];
}

export const ALTIS_PLATE_F = 0.44, ALTIS_PLATE_R = 0.795;
/** Lower grille, right half: (half-width, height) from the top centre down the side to the bottom centre. */
const GRILLE_HALF: P2[] = [[0, 0.575], [0.21, 0.575], [0.285, 0.56], [0.33, 0.505], [0.45, 0.365], [0.585, 0.285], [0.6, 0.255], [0.56, 0.236], [0, 0.232]];

const cache = new WeakMap<BodyShape, AltisOutlines>();
export function altisOutlines(shape: BodyShape): AltisOutlines {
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
  const cA = A(2.12);
  const tipA = A(1.5);
  const B = (a: number, dy: number): P2 => [a, yb(a) + dy];
  const half = (h: P2[]) => [...h, ...h.slice(1, -1).reverse().map(([a, b]) => [-a, b] as P2)];
  // Headlamp: a slim blade from a point beside the grille bar, straight under the bonnet's edge, round the corner
  // and back along the wing to a tip; the lower edge sags toward the corner
  const headlamp = flatten([
    B(0.36, -0.03), B(0.5, -0.013), B(cA - 0.05, -0.009), B(cA + 0.15, -0.008), B(cA + 0.37, -0.008), B(tipA - 0.1, -0.009), B(tipA, -0.014),
    B(tipA - 0.1, -0.036), B(cA + 0.39, -0.064), B(cA + 0.22, -0.092), B(cA + 0.04, -0.102), B(0.6, -0.086), B(0.48, -0.06),
  ], true, 5);
  // The gloss bar that joins the lamps across the nose, dipping in a V round the badge
  const bar = half([[0, yb(0) - 0.012], [0.2, yb(0.2) - 0.013], [0.37, yb(0.37) - 0.022], [0.375, yb(0.375) - 0.04], [0.22, yb(0.22) - 0.05], [0.1, yb(0.1) - 0.062], [0, yb(0) - 0.088]]);
  const grille = half(GRILLE_HALF);
  const grilleW = (y: number) => {
    // the side of the opening, from its top corner down
    const side = GRILLE_HALF.slice(1, 7);
    for (let i = 0; i + 1 < side.length; i++) {
      const [w0, y0] = side[i], [w1, y1] = side[i + 1];
      if (y <= y0 && y >= y1) return w0 + ((w1 - w0) * (y0 - y)) / Math.max(1e-6, y0 - y1);
    }
    return y > 0.5 ? side[0][0] : 0.56;
  };
  // Corner bracket: a slim black strip from under the lamp out to the corner, down the corner, widening at the
  // foot into the pod that holds the fog lamp
  const fogBracket: P2[] = [
    [0.6, 0.606], [cA + 0.06, 0.598], [cA + 0.2, 0.586], [cA + 0.235, 0.55], [cA + 0.24, 0.32], [cA + 0.21, 0.262], [cA + 0.14, 0.246],
    [cA - 0.06, 0.25], [cA - 0.085, 0.29], [cA, 0.355], [cA + 0.13, 0.385], [cA + 0.178, 0.43], [cA + 0.186, 0.54], [cA + 0.16, 0.568], [cA + 0.06, 0.58], [0.6, 0.588],
  ];
  const fog: [number, number, number] = [cA + 0.06, 0.312, 0.04];
  const R = (d: number) => len - d;
  const rc = len - A(-2.2);
  // Tail lamp: a slim wedge from a point on the boot lid, out under the lid's edge, round the corner and forward
  // to a point on the wing where the shoulder crease arrives
  const tail = flatten([
    [R(0.36), 0.93], B(R(0.46), -0.03), B(R(0.6), -0.02), B(R(rc + 0.06), -0.016), B(R(rc + 0.26), -0.016), B(R(rc + 0.46), -0.03),
    B(R(rc + 0.3), -0.07), B(R(rc + 0.12), -0.108), B(R(rc - 0.04), -0.125), [R(0.56), 0.905], [R(0.44), 0.906],
  ], true, 5);
  // the clear lower part (reversing lamp) on the lid's half of the lamp
  const tailClear: P2[] = flatten([[R(0.45), 0.926], [R(0.585), 0.925], [R(0.59), 0.911], [R(0.5), 0.908], [R(0.435), 0.912]], true, 3);
  // dark garnish across the lid between the lamps, over the plate
  const garnish: P2[] = [[R(0.375), 0.936], [R(-0.02), 0.94], [R(-0.02), 0.896], [R(0.44), 0.9]];
  const reflector: P2[] = [[R(rc + 0.1), 0.34], [R(rc - 0.2), 0.325], [R(rc - 0.2), 0.352], [R(rc + 0.1), 0.368]];
  // Bonnet: its edge runs just over the belt from the scuttle along the wing, over the lamps and across the nose
  const bonnetEdge: P2[] = [];
  for (let z = GL.cowl - 0.01; z < 2.08; z += 0.06) bonnetEdge.push([A(z), belt(z) + 0.012]);
  for (const a of [0.72, 0.6, 0.45, 0.3, 0.15, 0]) bonnetEdge.push([a, yb(a) + 0.006]);
  bonnetEdge.reverse();
  // Boot lid: along the deck's edge from the rear screen, down through the lamp, in under the plate
  const bootLid: P2[] = [];
  for (let z = GL.rearGlassEnd - 0.02; z > -2.24; z -= 0.06) bootLid.push([A(z), belt(z) + 0.014]);
  const la = R(rc - 0.14);
  bootLid.push([la - 0.02, yb(la) + 0.012], [la, yb(la) - 0.02], [la, 0.78], [la + 0.03, 0.7], [la + 0.11, 0.668], [R(0), 0.664]);
  const plateF: P2[] = [[-0.275, ALTIS_PLATE_F - 0.07], [0.275, ALTIS_PLATE_F - 0.07], [0.275, ALTIS_PLATE_F + 0.07], [-0.275, ALTIS_PLATE_F + 0.07]];
  const plateR: P2[] = [[R(-0.3), ALTIS_PLATE_R - 0.078], [R(0.3), ALTIS_PLATE_R - 0.078], [R(0.3), ALTIS_PLATE_R + 0.078], [R(-0.3), ALTIS_PLATE_R + 0.078]];
  // bumper to wing seams (side view): from each lamp's tail to the wheel arch
  const frontSeam: P2[] = [[1.98, 0.645], [1.88, 0.59], [1.74, 0.49]];
  const rearSeam: P2[] = [[-2.12, 0.9], [-2.02, 0.74], [-1.74, 0.49]];
  // doors (side view): straight where the door rig cuts them
  const sillY = 0.262;
  const fdF = 0.94;
  const doorFront: P2[] = [[fdF, belt(fdF) + 0.02], [fdF, sillY]];
  const doorB: P2[] = [[GL.bPillar, belt(GL.bPillar) + 0.02], [GL.bPillar, sillY]];
  const ra = -AXLE, rr = ALTIS_ARCH_R + 0.07;
  const zr = GL.dloRear(belt(-1.45));
  const dr: P2[] = [[zr - 0.03, belt(zr) + 0.02], [zr - 0.03, 0.9]];
  for (let k = 0; k <= 6; k++) {
    const ang = 1.5 - (k / 6) * 1.12;
    dr.push([ra + Math.cos(ang) * rr, WHEEL_R + Math.sin(ang) * rr]);
  }
  dr.push([ra + rr + 0.005, sillY]);
  const doorRear = flatten(dr, false, 3);
  const sill: P2[] = [[fdF, sillY], [ra + rr + 0.005, sillY]];
  const fz = ra + 0.06, fy = belt(ra) - 0.2;
  const fuelFlap = flatten([[fz - 0.075, fy - 0.06], [fz, fy - 0.062], [fz + 0.075, fy - 0.06], [fz + 0.077, fy], [fz + 0.075, fy + 0.06], [fz, fy + 0.062], [fz - 0.075, fy + 0.06], [fz - 0.077, fy]], true, 4);
  const handles: P2[] = [GL.bPillar + 0.22, GL.split + 0.2].map((hz) => [hz, belt(hz) - 0.1] as P2);
  o = { len, yb, A, cA, tipA, rc, headlamp, bar, grille, grilleW, fogBracket, fog, tail, tailClear, garnish, reflector, bonnetEdge, bootLid, plateF, plateR, frontSeam, rearSeam, doorFront, doorB, doorRear, sill, fuelFlap, handles };
  cache.set(shape, o);
  return o;
}

// ---------------------------------------------------------------- cuts

const GLASS_SIDE: Tint = [0.01, 0.014, 0.018, 0.62];
const GLASS_SCREEN: Tint = [0.012, 0.02, 0.022, 0.5];
const GLASS_REAR: Tint = [0.01, 0.014, 0.018, 0.6];
const LENS_CLEAR: Tint = [0.75, 0.8, 0.85, 0.1];
const LENS_RED: Tint = [0.42, 0.008, 0.014, 0.5];

export function altisFeatures(shape: BodyShape): PanelFeature[] {
  const O = altisOutlines(shape);
  const G = altisGlazing(shape);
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
  win('rearDoorQuarter', G.panes[2], -1.75, GL.split, GLASS_SIDE);
  // what is left of each opening round the panes, as black set just under the skin: the screens' printed
  // borders, the pillar appliques, the sail panel and the frames
  const black: PanelFeature['inside'] = { floor: { depth: 0.002, uv: swatchUV(SW.gloss) }, wall: { depth: 0.002, uv: rubber } };
  const frit: PanelFeature['inside'] = { floor: { depth: 0.002, uv: swatchUV(SW.satin) }, wall: { depth: 0.002, uv: rubber } };
  f.push({ name: 'screenBorder', sd: (p) => G.screen(p) - 0.034, z0: GL.screenTop - 0.05, z1: GL.cowl + 0.05, y0: 0.8, y1: 2, where: 'top', res: 0.03, tol: 0.0035, inside: frit });
  f.push({ name: 'rearBorder', sd: (p) => G.rear(p) - 0.044, z0: GL.rearGlassEnd - 0.06, z1: GL.roofRear + 0.05, y0: 0.8, y1: 2, where: 'top', res: 0.03, tol: 0.0035, inside: frit });
  f.push({ name: 'sideFrames', sd: G.dlo, z0: -1.75, z1: GL.dloFront + 0.02, y0: 0.8, y1: 2, where: 'top', res: 0.03, tol: 0.0035, inside: black });
  // belt-chart openings
  const beltPoly = (name: string, poly: P2[], res: number, inside: PanelFeature['inside'], zr: [number, number], tol?: number) => {
    const sd = polySD(poly);
    f.push({ name, sd: (p) => sd(p.a, p.y), z0: zr[0], z1: zr[1], y0: sd.box[2] - 0.02, y1: sd.box[3] + 0.02, res, tol, inside });
  };
  const tub = swatchUV(SW.tub), gloss = swatchUV(SW.gloss), satin = swatchUV(SW.satin);
  beltPoly('headlamp', O.headlamp, 0.011, { glass: { depth: 0, tint: LENS_CLEAR }, wall: { depth: 0.05, uv: tub }, floor: { depth: 0.05, uv: tub } }, [1.3, spec.zMax]);
  {
    const [fa, fy, fr] = O.fog;
    f.push({ name: 'fog', sd: (p) => Math.hypot(p.a - fa, p.y - fy) - fr, z0: 1.7, z1: spec.zMax, y0: fy - fr - 0.02, y1: fy + fr + 0.02, res: 0.01, inside: { glass: { depth: 0.004, tint: LENS_CLEAR }, wall: { depth: 0.035, uv: swatchUV(SW.chrome) }, floor: { depth: 0.035, uv: tub } } });
  }
  beltPoly('fogBracket', O.fogBracket, 0.02, { wall: { depth: 0.012, uv: satin }, floor: { depth: 0.012, uv: satin } }, [1.6, spec.zMax], 0.003);
  beltPoly('bar', O.bar, 0.016, { wall: { depth: 0.006, uv: gloss }, floor: { depth: 0.006, uv: gloss } }, [2.0, spec.zMax]);
  beltPoly('grille', O.grille, 0.014, { wall: { depth: 0.05, uv: satin }, floor: { depth: 0.05, uv: swatchUV(SW.mesh) } }, [1.9, spec.zMax]);
  beltPoly('tailClear', O.tailClear, 0.016, { glass: { depth: 0, tint: LENS_CLEAR }, wall: { depth: 0.028, uv: swatchUV(SW.silver) }, floor: { depth: 0.028, uv: swatchUV(SW.silver) } }, [spec.zMin, -1.9]);
  beltPoly('tail', O.tail, 0.011, { glass: { depth: 0, tint: LENS_RED }, wall: { depth: 0.03, uv: swatchUV(SW.red) }, floor: { depth: 0.03, uv: swatchUV(SW.red) } }, [spec.zMin, -1.3]);
  beltPoly('garnish', O.garnish, 0.035, { wall: { depth: 0.003, uv: gloss }, floor: { depth: 0.003, uv: gloss } }, [spec.zMin, -2.0]);
  beltPoly('reflector', O.reflector, 0.035, { wall: { depth: 0.004, uv: satin }, floor: { depth: 0.004, uv: swatchUV(SW.red) } }, [spec.zMin, -1.9]);
  beltPoly('plateR', O.plateR, 0.02, { wall: { depth: 0.01 }, floor: { depth: 0.01 } }, [spec.zMin, -2.0]);
  // door-handle scoops
  for (const [hz, hy] of O.handles) {
    f.push({ name: 'handleScoop', sd: (p) => Math.hypot((p.zd - hz) / 2.2, p.y - (hy - 0.006)) * 1.6 - 0.058, z0: hz - 0.16, z1: hz + 0.16, y0: hy - 0.07, y1: hy + 0.06, where: 'side', res: 0.018, tol: 0.0025, inside: { floor: { depth: 0.016 }, wall: { depth: 0.016 } } });
  }
  // shut lines (no floor: the channel opens onto the dark of the body's inner shell)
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
  band('bonnet', O.bonnetEdge, 'belt', 0.0022, 0.03, { z0: 0.85, z1: spec.zMax });
  band('bootLid', O.bootLid, 'belt', 0.0022, 0.03, { z0: spec.zMin, z1: -1.6 });
  {
    const sd = polySD(O.fuelFlap);
    f.push({ name: 'fuelFlap', half: 0.0016, res: 0.012, inside: gapIn, side: 1, where: 'side', sd: (p) => sd(p.zd, p.y), z0: sd.box[0] - 0.1, z1: sd.box[1] + 0.1, y0: sd.box[2] - 0.03, y1: sd.box[3] + 0.03 });
  }
  return f;
}

// ---------------------------------------------------------------- parts built into the openings

/** The headlamp's light guide: along the lamp's lower edge from the inner point to the wing tip (belt chart). */
export const ALTIS_GUIDE = (O: AltisOutlines): P2[] => [
  [0.44, O.yb(0.44) - 0.046], [0.54, O.yb(0.54) - 0.064], [0.62, O.yb(0.62) - 0.076], [O.cA + 0.04, O.yb(O.cA + 0.04) - 0.09], [O.cA + 0.22, O.yb(O.cA + 0.22) - 0.082],
  [O.cA + 0.39, O.yb(O.cA + 0.39) - 0.054], [O.tipA - 0.11, O.yb(O.tipA - 0.11) - 0.03],
];
/** Light-guide lines of the tail lamp: the long upper one and the hook under it (belt chart). */
export const ALTIS_TAIL_GUIDES = (O: AltisOutlines): P2[][] => {
  const R = (d: number) => O.len - d, rc = O.rc;
  const yb = (d: number) => O.yb(R(d));
  return [
    [[R(0.45), yb(0.45) - 0.05], [R(0.58), yb(0.58) - 0.036], [R(rc + 0.06), yb(rc + 0.06) - 0.03], [R(rc + 0.26), yb(rc + 0.26) - 0.03], [R(rc + 0.4), yb(rc + 0.4) - 0.034]],
    [[R(0.62), 0.922], [R(rc - 0.04), yb(rc - 0.04) - 0.11], [R(rc + 0.12), yb(rc + 0.12) - 0.094], [R(rc + 0.28), yb(rc + 0.28) - 0.062], [R(rc + 0.38), yb(rc + 0.38) - 0.046]],
  ];
};
/** Heights of the lower grille's slats. */
export const ALTIS_SLATS = [0.262, 0.298, 0.334, 0.37, 0.406, 0.442, 0.478, 0.514, 0.548];

/** A piece for the body mesh: every vertex on one material swatch of the baked maps. */
export interface Inlay { g: THREE.BufferGeometry; sw: number }

function tubeAlong(pts: THREE.Vector3[], r: number, seg = 4) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(4, pts.length * 2), r, seg, false);
}

/** A half-sphere bowl seen from inside (a reflector). */
function bowl(r: number, depth: number, q: THREE.Quaternion, at: THREE.Vector3) {
  const b = new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, depth / r).applyQuaternion(q);
  b.translate(at.x, at.y, at.z);
  const bg = b.index ? b.toNonIndexed() : b;
  const pa = bg.getAttribute('position') as THREE.BufferAttribute, na = bg.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i += 3) {
    for (const a of [pa, na]) {
      const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < na.count; i++) na.setXYZ(i, -na.getX(i), -na.getY(i), -na.getZ(i));
  return bg;
}

export function altisInlays(shape: BodyShape): { inlays: Inlay[] } {
  const O = altisOutlines(shape);
  const inlays: Inlay[] = [];
  const { cA, tipA } = O;
  for (const side of [1, -1] as const) {
    const lb = (a: number, y: number) => locateBelt(shape, a, y, side);
    const sunk = (l: Located, d: number) => l.pos.clone().addScaledVector(l.normal, -d);
    const basis = (l: Located) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), l.normal);
    // ---- headlamp: a bright shelf, two LED projectors in bezels at the corner, a reflector bowl inboard of them,
    // an amber strip toward the wing tip and the light guide along the lower edge
    const refl: P2[] = [];
    for (const [a, dy] of [[cA - 0.13, -0.02], [cA + 0.05, -0.017], [cA + 0.26, -0.018], [cA + 0.24, -0.074], [cA + 0.06, -0.088], [cA - 0.1, -0.076]] as P2[]) refl.push([a, O.yb(a) + dy]);
    inlays.push({ g: drape(refl, lb, -0.038, 0.05), sw: SW.gloss });
    // a slim bright blade along the lamp's inner arm
    inlays.push({ g: drape([[0.47, O.yb(0.47) - 0.036], [cA - 0.15, O.yb(cA - 0.15) - 0.03], [cA - 0.15, O.yb(cA - 0.15) - 0.038], [0.475, O.yb(0.475) - 0.043]], lb, -0.022, 0.05), sw: SW.silver });
    for (const [da, r] of [[0.14, 0.027], [0.055, 0.024]] as const) {
      const l = lb(cA + da, O.yb(cA + da) - 0.05);
      const q = basis(l);
      const bezel = new THREE.CylinderGeometry(r + 0.006, r + 0.01, 0.028, 18, 1, true).rotateX(Math.PI / 2).applyQuaternion(q);
      bezel.translate(...sunk(l, 0.026).toArray());
      inlays.push({ g: bezel, sw: SW.chrome });
      const back = new THREE.CircleGeometry(r + 0.01, 18).applyQuaternion(q);
      back.translate(...sunk(l, 0.039).toArray());
      inlays.push({ g: back, sw: SW.tub });
      const lens = new THREE.SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55).applyQuaternion(q);
      lens.translate(...sunk(l, 0.03).toArray());
      inlays.push({ g: lens, sw: SW.projector });
    }
    {
      const l = lb(cA - 0.04, O.yb(cA - 0.04) - 0.05);
      inlays.push({ g: bowl(0.022, 0.016, basis(l), sunk(l, 0.02)), sw: SW.led });
    }
    const amber: P2[] = [];
    for (const [a, dy] of [[cA + 0.34, -0.03], [tipA - 0.15, -0.021], [tipA - 0.08, -0.02], [tipA - 0.15, -0.029], [cA + 0.35, -0.04]] as P2[]) amber.push([a, O.yb(a) + dy]);
    inlays.push({ g: drape(amber, lb, -0.03, 0.05), sw: SW.amber });
    inlays.push({ g: tubeAlong(ALTIS_GUIDE(O).map(([a, y]) => sunk(lb(a, y), 0.012)), 0.005), sw: SW.led });
    // ---- fog lamp: a lens in a bright ring at the foot of the corner bracket
    {
      const [fa, fy, fr] = O.fog;
      const l = lb(fa, fy);
      const q = basis(l);
      const lens = new THREE.SphereGeometry(fr * 0.72, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.5).applyQuaternion(q);
      lens.translate(...sunk(l, 0.03).toArray());
      inlays.push({ g: lens, sw: SW.projector });
      const ring = new THREE.TorusGeometry(fr * 0.82, 0.004, 4, 18).applyQuaternion(q);
      ring.translate(...sunk(l, 0.024).toArray());
      inlays.push({ g: ring, sw: SW.chrome });
    }
    // ---- gloss bar: the bright strip along its lower edge
    inlays.push({ g: tubeAlong([[0.37, O.yb(0.37) - 0.04], [0.22, O.yb(0.22) - 0.05], [0.1, O.yb(0.1) - 0.062], [0.012, O.yb(0) - 0.086]].map(([a, y]) => sunk(lb(a, y), 0.004)), 0.004), sw: SW.chrome });
    // ---- the badge on the bar: the game's plain ellipse with its ring (one half each side)
    {
      const by = O.yb(0) - 0.046;
      const ell = (rx: number, ry: number, n = 10): P2[] => {
        const pts: P2[] = [];
        for (let i = 0; i <= n; i++) pts.push([Math.sin((Math.PI * i) / n) * rx, by + Math.cos((Math.PI * i) / n) * ry]);
        return pts;
      };
      inlays.push({ g: drape(ell(0.06, 0.03), lb, 0.001, 0.03), sw: SW.silver });
      const ring = ell(0.045, 0.02, 12).map(([a, y]) => lb(a, y).pos.clone().addScaledVector(lb(a, y).normal, 0.002));
      inlays.push({ g: tubeAlong(ring, 0.0028, 3), sw: SW.satin });
    }
    // ---- lower grille: slats across the opening (each half reaches the centre line), the plate's backing
    for (const y of ALTIS_SLATS) {
      const w = O.grilleW(y) - 0.012;
      inlays.push({ g: drape([[0, y - 0.006], [w, y - 0.006], [w, y + 0.006], [0, y + 0.006]], lb, -0.022, 0.06), sw: SW.tub });
    }
    inlays.push({ g: drape([[0, ALTIS_PLATE_F - 0.075], [0.285, ALTIS_PLATE_F - 0.075], [0.285, ALTIS_PLATE_F + 0.075], [0, ALTIS_PLATE_F + 0.075]], lb, -0.008, 0.06), sw: SW.satin });
    // ---- tail lamp: light-guide lines inside the red lens
    for (const line of ALTIS_TAIL_GUIDES(O)) inlays.push({ g: tubeAlong(line.map(([a, y]) => sunk(lb(a, y), 0.012)), 0.006), sw: SW.redLed });
    // ---- bright strip along the garnish's lower edge
    {
      const R = (d: number) => O.len - d;
      inlays.push({ g: drape([[R(0.46), 0.9], [R(0), 0.896], [R(0), 0.905], [R(0.46), 0.909]], lb, -0.001, 0.08), sw: SW.chrome });
    }
    // ---- door handles: a grip bar across each scoop
    const ls = (z: number, y: number) => locateSide(shape, z, y, side);
    for (const [hz, hy] of O.handles) {
      const pts = [-0.085, -0.05, 0, 0.05, 0.085].map((dz, i) => ls(hz + dz, hy + 0.004).pos.clone().add(new THREE.Vector3(side * (i === 0 || i === 4 ? -0.004 : 0.004), 0, 0)));
      inlays.push({ g: tubeAlong(pts, 0.011, 6), sw: 0 });
    }
  }
  return { inlays };
}
