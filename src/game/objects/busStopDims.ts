// Dimensions of the bus stop (shared by the geometry in busStopKit.ts and the printed faces in
// busStopFaces.ts). Local frame: +x along the road, +z towards the road, paving at y = 0.

export const BUSSTOP = {
  L: 9, depth: 2.7, roofT: 0.14, yBack: 2.8, yFront: 2.95, colX: [-3.9, -1.3, 1.3, 3.9] as const, colZ: -1.25, rCol: 0.057,
  screen: { y0: 0.25, yMid: 1.05, y1: 2.2 },
  /** poster case: stands clear of the end column */
  ad: { x: 3.13, w: 1.25, y0: 0.3, y1: 2.2, d: 0.14 },
  /** route-panel case on the rear screen: the opening that shows the sheet */
  info: { x: -3.2, y: 1.6, w: 0.54, h: 0.83 },
  /** two benches; the second has arm hoops (x positions) */
  bench: { z: -0.95, w: 0.388, top: 0.47, a: [-3.0, -1.3] as const, b: [-1.1, 0.6] as const, arms: [-1.06, -0.25, 0.56] as const },
  /** light fittings under the soffit (x of each), their distance from the shelter's middle line */
  lamps: { x: [-2.6, 0, 2.6] as const, z: -0.3, len: 1.27 },
  /** the sign: kept under its old name (a totem now, standing across the pavement) */
  pole: { x: 4.95, z: 1.1, h: 3.0, r: 0.04, top: 3.0, w: 0.58, d: 0.034 },
};
/** Totem sign, in its own frame (width along z, faces to +-x, as it stands at the head of the stop). */
export const TOTEM = {
  W: 0.74, H: 3.0, postW: 0.08, postD: 0.05, bodyW: 0.58, bodyD: 0.034, faceH: 1.355,
  stripH: 0.07, caseW: 0.61, caseH: 0.9, caseY0: 0.675, caseD: 0.09, openW: 0.54, openH: 0.83, railH: 0.07,
};
