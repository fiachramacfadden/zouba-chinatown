// Measured points of the Toyota Prius (XW50). The table in docs/vehicles/REFS.md is generated from this list
// (tools/vehicles/hero/refs.ts) and the workshop viewer draws it over the orthographic views. The same
// numbers drive the build: the lists below are read out of the body and panel definitions, not copied.
import { CENTRE_KEYS, RAIL_KEYS, W_KEYS, priusBody } from './body';
import { ENDS, HANDLES, LINES, chartOutlines } from './panels';
import { ARCH_R, AXLE_F, AXLE_R, HALF_W, SPEC, WHEEL_Y, Z_FRONT, Z_REAR } from './spec';
import type { V3 } from './surf';

export interface Measured {
  id: string;
  what: string;
  /** Orthographic view the point is checked in. */
  view: 'side' | 'front' | 'rear' | 'top';
  p: V3;
  /** A: published specification; B: read off a rectified photograph (camera solved from the wheels); C: estimated from three-quarter views. */
  grade: 'A' | 'B' | 'C';
  /** Expected error, mm. */
  err: number;
  how: string;
}

const SIDE_HOW = 'rear three-quarter photograph rectified onto the body-side plane x = 0.86 m, 10 mm grid; parallax corrected for the depth of the point';
const FRONT_HOW = 'front three-quarter photograph rectified onto the nose plane z = 2.25 m';
const REAR_HOW = 'rear three-quarter photograph rectified onto the tail plane z = -2.2 m';

let cache: Measured[] | null = null;
export function measuredPoints(): Measured[] {
  if (cache) return cache;
  const B = priusBody();
  const out: Measured[] = [];
  const add = (id: string, what: string, view: Measured['view'], p: V3, grade: Measured['grade'], err: number, how: string) => out.push({ id, what, view, p, grade, err, how });
  const spec = 'published specification (see table above)';
  // ---- from the specification
  add('S1', 'nose tip (overall length, front overhang 950)', 'side', [0, 0.5, Z_FRONT], 'A', 5, spec + '; height of the foremost point from the nose-plane photograph');
  add('S2', 'tail end (rear overhang 890)', 'side', [0, 0.56, Z_REAR], 'A', 5, spec);
  add('S3', 'roof peak (overall height 1,470)', 'side', [0, SPEC.height, -0.25], 'A', 3, spec + '; position along the car from the centre-plane photograph (+-60 mm)');
  add('S4', 'widest point, left (overall width 1,760)', 'front', [HALF_W, 0.62, AXLE_F], 'A', 3, spec);
  add('S5', 'widest point, right', 'front', [-HALF_W, 0.62, AXLE_F], 'A', 3, spec);
  add('S6', 'lowest point of the underbody (ground clearance 130)', 'side', [0, SPEC.groundClearance, 0.4], 'A', 5, spec);
  for (const [i, z, tr] of [[0, AXLE_F, SPEC.trackFront], [1, AXLE_R, SPEC.trackRear]] as [number, number, number][]) {
    add(`S${7 + i * 2}`, `${i ? 'rear' : 'front'} wheel centre, left (wheelbase 2,700, track ${tr * 1000})`, 'side', [tr / 2, WHEEL_Y, z], 'A', 5, spec + '; height = tyre radius 317 less 8 mm squash');
    add(`S${8 + i * 2}`, `${i ? 'rear' : 'front'} wheel centre, right`, 'side', [-tr / 2, WHEEL_Y, z], 'A', 5, spec);
    add(`S${11 + i * 3}`, `${i ? 'rear' : 'front'} tyre top (195/65R15: diameter 634.5)`, 'side', [tr / 2, WHEEL_Y + SPEC.tyreDiameter / 2, z], 'A', 4, spec);
    add(`S${12 + i * 3}`, `${i ? 'rear' : 'front'} arch crown`, 'side', [0.86, WHEEL_Y + ARCH_R, z], 'B', 12, SIDE_HOW);
    add(`S${13 + i * 3}`, `${i ? 'rear' : 'front'} arch, rear edge at hub height`, 'side', [0.86, WHEEL_Y, z - ARCH_R], 'B', 12, SIDE_HOW);
  }
  // ---- character lines
  W_KEYS.forEach((k, i) => add(`W${i + 1}`, i < 4 ? 'bonnet lip' : i < 11 ? 'bonnet shut line' : i < 20 ? 'belt (foot of the side glass)' : 'tail shoulder to the spoiler tip', i < 4 ? 'front' : 'side', [k[0], k[1], k[2]], i < 4 ? 'B' : i < 11 ? 'C' : 'B', i < 11 ? 25 : 15, i < 4 ? FRONT_HOW : SIDE_HOW));
  CENTRE_KEYS.forEach((k, i) => add(`C${i + 1}`, i < 4 ? 'windscreen centreline' : i < 10 ? 'roof centreline' : 'backlight / spoiler centreline', 'side', [0, k[1], k[0]], i === 6 ? 'A' : 'C', i === 6 ? 3 : 30, 'front three-quarter photograph rectified onto the centre plane; the roof silhouette is taken as the centreline (camera at roof height)'));
  RAIL_KEYS.forEach((k, i) => add(`R${i + 1}`, i < 4 ? 'A-pillar corner line' : i < 9 ? 'cant rail (roof-to-side corner)' : 'tail shoulder', 'side', [k[1], k[2], k[0]], 'C', 30, 'both photographs; width from the overlay of the model on the photograph'));
  // ---- shut lines (side view)
  const sideLine = (id: string, what: string, pts: (number[])[], x = 0.87) => pts.forEach((q, i) => { if (q[1] > 0.15 && q[1] < 1.2) add(`${id}${i + 1}`, what, 'side', [x, q[1], q[0]], 'B', 15, SIDE_HOW); });
  sideLine('DF', 'front door, front shut line', LINES.doorFront);
  sideLine('DB', 'shut line between the doors', LINES.doorB);
  sideLine('DR', 'rear door, rear shut line', LINES.doorRear);
  sideLine('FS', 'front bumper to wing seam', LINES.frontSeam, 0.84);
  sideLine('RS', 'rear bumper to quarter seam', LINES.rearSeam, 0.84);
  LINES.dloTop.slice(1, -1).forEach((q, i) => add(`GT${i + 1}`, 'top edge of the side glazing', 'side', [B.railAt(q[0])[0] + 0.02, q[1], q[0]], 'C', 25, SIDE_HOW + ' (100-190 mm inboard of the plane: large correction)'));
  add('DS1', 'door bottom edge', 'side', [0.87, LINES.doorBottom, 0.3], 'B', 10, SIDE_HOW);
  add('DS2', 'door bottom edge', 'side', [0.87, LINES.doorBottom, -0.6], 'B', 10, SIDE_HOW);
  const ff = LINES.fuelFlap;
  for (const [i, z, y] of [[1, ff.z0, ff.y0], [2, ff.z1, ff.y0], [3, ff.z1, ff.y1], [4, ff.z0, ff.y1]] as number[][]) add(`FF${i}`, 'fuel flap corner (left side only)', 'side', [0.85, y, z], 'B', 15, SIDE_HOW);
  add('H1', 'front door handle, centre', 'side', [0.87, HANDLES.front[1], HANDLES.front[0]], 'B', 15, SIDE_HOW);
  add('H2', 'rear door handle, centre', 'side', [0.87, HANDLES.rear[1], HANDLES.rear[0]], 'B', 15, SIDE_HOW);
  add('M1', 'door mirror, centre of the head', 'side', [0.985, 1.005, 0.8], 'B', 25, SIDE_HOW);
  // ---- lamps (outlines that wrap the corners, unrolled)
  const CO = chartOutlines();
  const chart = (id: string, what: string, pts: (number[])[], view: Measured['view'], how: string) => pts.forEach((q, i) => add(`${id}${i + 1}`, what, view, B.tubAt(q[0], q[1]).p, 'B', 20, how));
  chart('HL', 'headlamp outline', CO.headlamp, 'front', FRONT_HOW + ' and the side plane for its tail');
  chart('FG', 'accessory-lamp pod outline', CO.fogPod, 'front', FRONT_HOW);
  chart('TL', 'tail lamp outline', CO.tailLamp, 'rear', REAR_HOW + ' and the side plane for its forward tip');
  // ---- nose and tail
  const end = (id: string, what: string, pts: (number[])[], rear: boolean) => pts.forEach((q, i) => add(`${id}${i + 1}`, what, rear ? 'rear' : 'front', [q[0], q[1], rear ? Z_REAR + 0.03 : Z_FRONT - 0.02], 'B', 15, rear ? REAR_HOW : FRONT_HOW));
  end('IN', 'lower intake opening (half)', ENDS.intake, false);
  end('SL', 'slot under the emblem (half)', ENDS.slot, false);
  end('TG', 'tailgate shut line (half)', ENDS.tailgateU, true);
  end('LG', 'lower rear glass (half)', ENDS.lowerGlass, true);
  for (const [id, pl, rear] of [['PF', ENDS.plateF, false], ['PR', ENDS.plateR, true]] as [string, { y: number; w: number; h: number }, boolean][]) {
    let n = 0;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(`${id}${++n}`, `${rear ? 'rear' : 'front'} number plate corner (520 x 110)`, rear ? 'rear' : 'front', [(sx * pl.w) / 2, pl.y + (sy * pl.h) / 2, rear ? Z_REAR + 0.04 : Z_FRONT], 'B', 10, rear ? REAR_HOW : FRONT_HOW);
  }
  add('E1', 'front emblem centre (blank oval)', 'front', [0, ENDS.emblemF[1], Z_FRONT - 0.06], 'B', 10, FRONT_HOW);
  add('E2', 'rear emblem centre (blank oval)', 'rear', [0, ENDS.emblemR[1], Z_REAR + 0.04], 'B', 10, REAR_HOW);
  add('SP1', 'spoiler trailing edge, centre', 'rear', [0, 1.19, -2.215], 'B', 15, REAR_HOW);
  // ---- plan outlines
  ENDS.screenPlan.forEach((q, i) => add(`WS${i + 1}`, 'windscreen glass outline (plan, half)', 'top', [q[0], 0, q[1]], 'C', 35, 'both photographs; no plan view available'));
  ENDS.backlightPlan.forEach((q, i) => add(`BL${i + 1}`, 'backlight glass outline (plan, half)', 'top', [q[0], 0, q[1]], 'C', 35, 'rear photograph; no plan view available'));
  cache = out;
  return out;
}
/** Kept for the viewer: evaluated lazily. */
export const MEASURED: Measured[] = new Proxy([] as Measured[], { get: (_t, k) => Reflect.get(measuredPoints(), k) });
