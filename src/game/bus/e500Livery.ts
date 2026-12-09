// Enviro500 side artwork as measured from photographs (docs/vehicles/REFS.md): where the dark glazed
// surface is, where it is clear, and the light pinstripes. Lengths are metres from the nose, heights from the
// road. The skin texture (transit.ts) cuts the dark surface out; the glass sheet shows through, with a black
// backing behind it everywhere except the clear openings (bus/e500Exterior.ts).
import { BUS_DIMS, LAYOUT, PLAN } from './busSpec';
import { rect, roundPoly, type P2 } from './busPanels';

const { L } = BUS_DIMS.double;
/** Foot and head of the dark surface on each deck. */
export const E5 = { l0: 1.29, l1: 2.27, u0: 3.22, u1: 4.12, clearL: [1.345, 2.19] as P2, clearU: [3.285, 4.03] as P2 };
/** The straight side between the rounded corners (metres from the nose). */
export const E5_SIDE: P2 = [PLAN.double.front.d, L - PLAN.double.rear.d];

/** Upper pane joints, lower offside joints (metres from the nose). */
export const E5_UPPER_JOINTS = [1.25, 1.9, 3.3, 4.45, 6.0, 7.15, 8.55, 10.0, 11.4, 12.2];
export const E5_LOWER_OFF_JOINTS = [6.19, 7.29, 8.74];
const KERB_LOWER: P2[] = [[2.12, 3.72], [3.82, 5.4], [6.84, 8.2], [8.3, 9.6], [9.7, 10.85]];

/** The offside diagonals: the outer edge of the dark surface at height y, front and rear. */
export const frontEdge = (y: number) => 5.76 - y;
export const rearEdge = (y: number) => 10.04 + (y - 1.29) * (1.78 / 1.96);
/** The green panel between the decks (carrying the mark): its edges at height y. */
const panelFront = (y: number) => 4.89 - (y - 2.27) * (0.89 / 0.98);
const panelRear = (y: number) => 9.69 + (y - 2.27) * (0.8 / 0.98);

/** Dark (glazed) regions of one side. The upper band runs past the rear corner into the rear. */
export function e500Dark(kerb: boolean, zMax = L + 0.1): P2[][] {
  const { l0, l1, u0, u1 } = E5;
  const band = roundPoly([[1.02, u0], [zMax, u0], [zMax, u1], [1.02, u1]], [0, 0, 0, 0.2], 6);
  if (kerb) return [band, roundPoly(rect(-0.2, l0, 10.98, l1), 0.06, 3)];
  return [
    band,
    // the "Z": both diagonals and the lower saloon glazing in one piece, round the green panel
    [[frontEdge(u0 + 0.01), u0 + 0.01], [panelFront(u0 + 0.01), u0 + 0.01], [panelFront(l1), l1], [panelRear(l1), l1], [panelRear(u0 + 0.01), u0 + 0.01], [rearEdge(u0 + 0.01), u0 + 0.01], [rearEdge(l0), l0], [frontEdge(l0), l0]],
    // the cab: from the screen pillar back, its rear edge on the same slant as the diagonal
    [[-0.2, l1 + 0.02], [2.6, l1 + 0.02], [3.55, l0], [-0.2, l0]],
  ];
}

/** Clear openings in the dark surface (where the cabin shows through). */
export function e500Clear(kerb: boolean, seg = 3): P2[][] {
  const out: P2[][] = [];
  const [c0, c1] = E5.clearL, [d0, d1] = E5.clearU;
  const J = E5_UPPER_JOINTS;
  for (let i = 0; i < J.length - 1; i++) out.push(roundPoly(rect(J[i] + 0.06, d0, J[i + 1] - 0.06, d1), i === 0 ? [0.05, 0.05, 0.05, 0.14] : 0.05, seg));
  if (kerb) {
    for (const [a, b] of KERB_LOWER) out.push(roundPoly(rect(a + 0.04, c0, b - 0.04, c1), 0.05, seg));
  } else {
    // the cab window, then four saloon panes whose outer ends follow the diagonals
    out.push(roundPoly(rect(0.7, c0, 1.83, c1), 0.04, seg));
    const j = E5_LOWER_OFF_JOINTS;
    out.push(roundPoly([[frontEdge(c0) + 0.085, c0], [j[0] - 0.06, c0], [j[0] - 0.06, c1], [frontEdge(c1) + 0.085, c1]], 0.05, seg));
    out.push(roundPoly(rect(j[0] + 0.06, c0, j[1] - 0.06, c1), 0.05, seg));
    out.push(roundPoly(rect(j[1] + 0.06, c0, j[2] - 0.06, c1), 0.05, seg));
    out.push(roundPoly([[j[2] + 0.06, c0], [rearEdge(c0) - 0.09, c0], [rearEdge(c1) - 0.09, c1], [j[2] + 0.06, c1]], 0.05, seg));
  }
  return out;
}

/** Centre lines of the light pinstripes (0.032 m wide), just outside the dark surface. */
export function e500Stripes(kerb: boolean): P2[][] {
  const yL = E5.l0 - 0.016, yU = E5.u0 - 0.016;
  if (kerb) {
    const ds = LAYOUT.double.doors;
    return [
      [[1.0, yU], [L + 0.1, yU]],
      [[-0.2, yL], [ds[0][0] - 0.07, yL]],
      [[ds[0][1] + 0.07, yL], [ds[1][0] - 0.07, yL]],
      [[ds[1][1] + 0.07, yL], [10.98, yL]],
    ];
  }
  const o = 0.016 * Math.SQRT2;
  return [
    // from the rear corner along under the upper glazing, down the rear diagonal, along the foot of the lower
    // glazing, up the front diagonal and forward to the screen pillar
    [[L + 0.1, yU], [rearEdge(yU) + 0.022, yU], [rearEdge(yL) + 0.022, yL], [frontEdge(yL) - o, yL], [frontEdge(yU) - o, yU], [1.0, yU]],
    // along the head of the green panel
    [[panelFront(yU) + 0.01, yU], [panelRear(yU) - 0.01, yU]],
    // under the cab, forward into the hook round the lamp blade
    [[3.55 + 0.016, yL], [-0.2, yL]],
  ];
}

/** Shut lines of the body panels below the glazing and between the decks: [z, y0, y1] verticals, [z0, z1, y] horizontals. */
export function e500Seams(kerb: boolean): { v: [number, number, number][]; h: [number, number, number][] } {
  const v: [number, number, number][] = [];
  const foot = E5.l0 - 0.04;
  for (const z of kerb ? [2.06, 3.3, 4.45, 5.42, 6.8, 8.55, 10.2, 11.35] : [2.02, 3.3, 4.45, 5.42, 6.8, 8.55, 10.2, 11.35]) v.push([z, 0.33, foot]);
  if (kerb) for (const z of [4.45, 7.15, 10.0]) v.push([z, E5.l1 + 0.02, E5.u0 - 0.04]);
  else v.push([11.9, E5.l0, E5.u0 - 0.04], [1.9, E5.l1 + 0.04, E5.u0 - 0.04]);
  return { v, h: [[0.6, L - 0.25, E5.u1 + 0.012]] };
}
