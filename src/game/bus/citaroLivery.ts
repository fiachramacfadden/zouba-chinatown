// Citaro artwork as measured from photographs (docs/vehicles/REFS.md): where the dark glazed surface is,
// where it is clear, the light stripe under it, the shut lines. Lengths are metres from the nose (sides) or
// along the skin from the centre line (ends); heights from the road. The skin textures (transit.ts) cut the
// dark surface out; a tinted glass sheet shows through, with a black backing behind it everywhere except
// the clear openings (bus/citaroExterior.ts).
//
// The side glazing is one band from the screen pillar to the rear corner: clear from the sill (1.35 m) to
// 2.45 m, an opaque black strip above that to the roof edge. At the front it drops to 1.02 m: on the
// offside down a steep diagonal into the cab window, on the kerb side at the front door. Over the engine
// bay the sill steps up 0.13 m and runs round the rear at that height.
import { BUS_DIMS, CITARO_PILLARS, LAYOUT, PLAN, endCurve } from './busSpec';
import { offsetLine, rect, roundPoly, type P2 } from './busPanels';

const { L } = BUS_DIMS.single;
export const CT = {
  sill: 1.35, head: 2.45, top: 2.835, low: 1.02, rearSill: 1.48,
  /** The step up over the engine bay, and the offside diagonal down into the cab window (metres from the nose). */
  rise0: 10.9, rise1: 11.02, dip0: 1.34, dip1: 1.1,
  /** Bottom rail of the glazing under each clear pane. */
  rail: 0.045,
};
/** The straight side between the rounded corners (metres from the nose). */
export const CT_SIDE: P2 = [PLAN.single.front.d, L - PLAN.single.rear.d];
const S0 = CT_SIDE[0], S1 = CT_SIDE[1];
const doors = LAYOUT.single.doors;
const hs = () => endCurve('single', true).sHalf;
const hr = () => endCurve('single', false).sHalf;

/** The screen pillar on each front corner: its inner and outer edge along the skin from the centre line. */
export const citaroPillar = (): P2 => [hs() - 0.255, hs() - 0.17];

// ------------------------------------------------------------------ sides
/** Lower edge of the dark surface, front to rear, as runs (the kerb side is broken by the doors). */
export function citaroSillRuns(kerb: boolean, margin = 0.07): P2[][] {
  const tail: P2[] = [[CT.rise0, CT.sill], [CT.rise1, CT.rearSill], [L + 0.3, CT.rearSill]];
  if (!kerb) return [[[-0.3, CT.low], [CT.dip1, CT.low], [CT.dip0, CT.sill], ...tail]];
  return [
    [[-0.3, CT.low], [doors[0][0] - margin, CT.low]],
    [[doors[0][1] + margin, CT.sill], [doors[1][0] - margin, CT.sill]],
    [[doors[1][1] + margin, CT.sill], ...tail],
  ];
}

/** The dark (glazed) surface of one side, as one outline running past both corners. */
export function citaroDark(kerb: boolean): P2[] {
  const z0 = -0.3, z1 = L + 0.3;
  if (kerb) {
    const step = doors[0][0] + 0.4; // inside the front doorway, under its surround
    return roundPoly([[z0, CT.top], [z1, CT.top], [z1, CT.rearSill], [CT.rise1, CT.rearSill], [CT.rise0, CT.sill], [step, CT.sill], [step, CT.low], [z0, CT.low]], [0, 0, 0, 0.05, 0.05, 0, 0, 0], 3);
  }
  return roundPoly([[z0, CT.top], [z1, CT.top], [z1, CT.rearSill], [CT.rise1, CT.rearSill], [CT.rise0, CT.sill], [CT.dip0, CT.sill], [CT.dip1, CT.low], [z0, CT.low]], [0, 0, 0, 0.05, 0.05, 0.12, 0.1, 0], 5);
}

/** Pane edges on the pillars (metres from the nose): [front, rear] of each clear pane behind the cab / the front door. */
export function citaroPanes(kerb: boolean): P2[] {
  const P = CITARO_PILLARS, g = 0.05;
  const out: P2[] = [];
  for (let i = 0; i < P.length - 1; i++) {
    let a = P[i] + g, b = P[i + 1] - g;
    if (kerb) {
      if (i === 0) a = doors[0][1] + 0.1;
      // the exit door stands between the pillars at 6.1 and 7.6 m
      if (P[i] >= doors[1][0] - 0.2 && P[i + 1] <= doors[1][1] + 0.2) continue;
      if (b > doors[1][0] - 0.07 && a < doors[1][0]) b = doors[1][0] - 0.07;
      if (a < doors[1][1] + 0.12 && b > doors[1][1]) a = doors[1][1] + 0.12;
    }
    out.push([a, b]);
  }
  return out;
}
/** Joints in the glazing on the pillars (the sealant lines between bonded panes). */
export function citaroJoints(kerb: boolean): number[] {
  return CITARO_PILLARS.slice(0, -1).filter((z) => !kerb || ((z < doors[1][0] - 0.2 || z > doors[1][1] + 0.2) && z > doors[0][1] + 0.2));
}

/** Clear panes that lie wholly inside the side's dark surface (holes in its backing). */
export function citaroClear(kerb: boolean, seg = 3): P2[][] {
  const y0 = CT.sill + CT.rail, y1 = CT.head;
  return citaroPanes(kerb).map(([a, b]) => {
    if (b > CT.rise0) {
      // the last pane's foot follows the step up
      const d = CT.rearSill - CT.sill;
      return roundPoly([[a, y0], [CT.rise0 - 0.03, y0], [CT.rise1 - 0.01, y0 + d], [b, y0 + d], [b, y1], [a, y1]], [0.04, 0.05, 0.05, 0.04, 0.04, 0.04], seg);
    }
    return roundPoly(rect(a, y0, b, y1), 0.04, seg);
  });
}

/**
 * The backing behind one side's glass, as outlines on the straight side only (the corners belong to the
 * ends). The cab window (offside) and the quarter light ahead of the front door (kerb side) run on round the
 * corner, so they are notches in the outline's front edge, not holes.
 */
export function citaroBacking(kerb: boolean, seg = 3): P2[][] {
  const y0 = CT.sill + CT.rail, yl = CT.low + CT.rail + 0.005;
  const tail: P2[] = [[CT.rise0, CT.sill], [CT.rise1, CT.rearSill], [S1, CT.rearSill], [S1, CT.top]];
  const r = 0.04;
  if (!kerb) {
    const pts: P2[] = [[S0, CT.top], [S0, CT.head], [CITARO_PILLARS[0] - 0.05, CT.head], [CITARO_PILLARS[0] - 0.05, y0], [CT.dip0 + 0.012, y0], [CT.dip1 + 0.02, yl], [S0, yl], [S0, CT.low], [CT.dip1, CT.low], [CT.dip0, CT.sill], ...tail];
    return [roundPoly(pts, [0, 0, r, r, 0.1, 0.08, 0, 0, 0.1, 0.12, 0.05, 0.05, 0, 0], seg)];
  }
  const a = doors[0][0] - 0.05, b = doors[0][1] + 0.05, c = doors[1][0] - 0.05, d = doors[1][1] + 0.05;
  const over = LAYOUT.single.doorTop + 0.09;
  return [
    roundPoly([[S0, CT.top], [S0, CT.head], [a - 0.05, CT.head], [a - 0.05, yl], [S0, yl], [S0, CT.low], [a, CT.low], [a, CT.top]], [0, 0, r, r, 0, 0, 0, 0], seg),
    rect(b, CT.sill, c, CT.top),
    roundPoly([[d, CT.sill], ...tail, [d, CT.top]], [0, 0.05, 0.05, 0, 0, 0], seg),
    rect(a, over, b, CT.top),
    rect(c, over, d, CT.top),
  ];
}

/** Shut lines of the skirt panels: [z, y0, y1] verticals, [z0, z1, y] horizontals. */
export function citaroSeams(kerb: boolean): { v: [number, number, number][]; h: [number, number, number][] } {
  const v: [number, number, number][] = [];
  for (const z of [0.62, ...CITARO_PILLARS.slice(0, -1), 11.0]) {
    if (!kerb && z > 10.5) continue; // the engine bay grille
    const top = z < CT.dip1 ? CT.low - 0.14 : z > CT.rise1 ? CT.rearSill - 0.1 : CT.sill - 0.1;
    v.push([z, 0.335, top]);
  }
  if (!kerb) v.push([10.52, 0.335, CT.sill - 0.1]);
  // the lower flaps ahead of the front wheel and behind the rear one
  const h: [number, number, number][] = [[S0, 1.95, 0.63]];
  if (kerb) h.push([9.3, S1, 0.63]);
  else h.push([9.3, 10.52, 0.63]);
  return { v, h };
}

// ------------------------------------------------------------------ front (c along the skin, y)
/** Foot of the black mask and the glazing round the front: lowest at the centre line, meeting the sides' low sill at the corners. */
export const citaroFoot = (c: number) => 0.995 + (CT.low - 0.995) * Math.min(1, Math.abs(c) / hs()) ** 2;
/** The stripe under it: depth of the white line and of the grey band, wider across the face than on the sides. */
export const citaroStripeW = (c: number): [number, number] => {
  const [pi] = citaroPillar();
  const k = Math.min(1, Math.max(0, (Math.abs(c) - (pi - 0.15)) / (hs() - pi + 0.15)));
  const s = k * k * (3 - 2 * k);
  return [0.026 - 0.006 * s, 0.09 - 0.035 * s];
};
export const CT_SIDE_STRIPE: [number, number] = [0.02, 0.055];

/** The windscreen mask: one glazed surface from its foot to the top of the destination box, between the pillars. */
export function citaroFrontMask(seg = 5): P2[] {
  const [cp] = citaroPillar();
  const pts: P2[] = [], rr: number[] = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const c = -cp + (2 * cp * i) / n;
    pts.push([c, citaroFoot(c)]);
    rr.push(i === 0 || i === n ? 0.17 : 0);
  }
  pts.push([cp, CT.top + 0.005], [-cp, CT.top + 0.005]);
  rr.push(0.15, 0.15);
  return roundPoly(pts, rr, seg);
}
/** The glazing that runs round each front corner from the pillar to the side (s = +1 kerb side). `to`: how far past the corner. */
export function citaroQuarter(s: number, to = 0.12): P2[] {
  const po = citaroPillar()[1], e = hs() + to;
  const q = roundPoly([[po, CT.low], [e, CT.low], [e, CT.top], [po, CT.top]], [0.07, 0, 0, 0.13], 4);
  return s > 0 ? q : q.map(([c, y]) => [-c, y] as P2);
}
/** Its backing on the corner: a frame open toward the side, where the glass carries on. */
export function citaroQuarterBacking(s: number, seg = 3): P2[] {
  const po = citaroPillar()[1], e = hs(), yl = CT.low + CT.rail + 0.005;
  const q = roundPoly([[po, CT.low], [e, CT.low], [e, yl], [po + 0.045, yl], [po + 0.045, CT.head], [e, CT.head], [e, CT.top], [po, CT.top]], [0.07, 0, 0, 0.04, 0.04, 0, 0, 0.13], seg);
  return s > 0 ? q : q.map(([c, y]) => [-c, y] as P2);
}
/** Clear openings of the mask: the windscreen and the destination display. */
export function citaroFrontClear(led: { c0: number; c1: number; y0: number; y1: number }, seg = 4): P2[][] {
  const [cp] = citaroPillar();
  const a = cp - 0.05, top = LAYOUT.single.screens[0][1] - 0.02;
  const low: P2[] = [], rr: number[] = [];
  const n = 20;
  for (let i = 0; i <= n; i++) {
    const c = -a + (2 * a * i) / n;
    low.push([c, citaroFoot(c) + 0.075]);
    rr.push(i === 0 || i === n ? 0.12 : 0);
  }
  low.push([a, top], [-a, top]);
  rr.push(0.07, 0.07);
  // (the display's opening is a little smaller than the board behind it)
  return [roundPoly(low, rr, seg), roundPoly(rect(led.c0 + 0.022, led.y0 + 0.022, led.c1 - 0.022, led.y1 - 0.022), 0.012, 2)];
}

/**
 * The recessed centre panel of the nose under the stripe (the mark sits in it): wide at the top, drawn in
 * toward the bumper line, with rounded lower corners.
 */
export const CT_NOSE = { top: 0.99, bottom: 0.505, hwTop: 0.97, hwBottom: 0.72, depth: 0.017, bumper: 0.505, plate: 0.4 };
export function citaroShield(seg = 5): P2[] {
  const N = CT_NOSE;
  const pts: P2[] = [], rr: number[] = [];
  const n = 16;
  // the top edge follows the stripe
  for (let i = 0; i <= n; i++) {
    const c = -N.hwTop + (2 * N.hwTop * i) / n;
    const [w, g] = citaroStripeW(c);
    pts.push([c, citaroFoot(c) - w - g - 0.014]);
    rr.push(i === 0 || i === n ? 0.035 : 0);
  }
  pts.push([N.hwBottom, N.bottom], [-N.hwBottom, N.bottom]);
  rr.push(0.11, 0.11);
  return roundPoly(pts, rr, seg);
}

/**
 * A headlamp cluster (kerb side; mirror for the other): a swept glass unit low on the corner, pointed toward
 * the centre, full height where it wraps the corner.
 */
export function citaroLamp(): P2[] {
  const o = hs() - 0.075;
  return roundPoly([[0.775, 0.527], [0.86, 0.615], [0.97, 0.675], [1.1, 0.692], [o, 0.692], [o, 0.518], [0.9, 0.515]], [0.012, 0.06, 0.08, 0.05, 0.035, 0.035, 0.05], 4);
}
/** Lamp units in the cluster (c, y, radius, kind): side lamp at the tip, dipped-beam projector, main beam, indicator outermost. */
export const citaroLampUnits = (): [number, number, number, 'side' | 'dip' | 'main' | 'turn'][] => {
  const o = hs();
  return [[0.9, 0.566, 0.024, 'side'], [1.01, 0.6, 0.052, 'dip'], [1.145, 0.603, 0.058, 'main'], [o - 0.165, 0.605, 0.05, 'turn']];
};

// ------------------------------------------------------------------ rear
export const CT_REAR = {
  glass: { half: 0.98, y0: 1.62, y1: 2.4 },
  /** Engine door outline. */
  door: { half: 1.0, y0: 0.53, y1: 1.36 },
  plate: 0.455,
};
export function citaroRearDark(): P2[] {
  const h = hr() + 0.12;
  return rect(-h, CT.rearSill, h, CT.top);
}
export function citaroRearClear(no: { c0: number; c1: number; y0: number; y1: number }, seg = 4): P2[][] {
  const g = CT_REAR.glass;
  return [roundPoly(rect(-g.half, g.y0, g.half, g.y1), 0.1, seg), roundPoly(rect(no.c0 + 0.02, no.y0 + 0.02, no.c1 - 0.02, no.y1 - 0.02), 0.012, 2)];
}

/** Centre lines of the two parts of the side stripe (white line, grey band) under a sill run. */
export function citaroStripeLines(run: P2[]): { white: P2[]; grey: P2[] } {
  const [w, g] = CT_SIDE_STRIPE;
  return { white: offsetLine(run, w / 2), grey: offsetLine(run, w + g / 2) };
}
