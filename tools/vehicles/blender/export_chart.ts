// Hands the measured Prius curve network to Blender.
//   npx tsx tools/vehicles/blender/export_chart.ts <outdir>
// Writes
//   cage.json   the fine control net of one half (rows x cols of [x,y,z]) WITHOUT the crease bundles, and the
//               crease sharpness (0..1) of every cage edge, for a Catmull-Clark cage with edge creases. On a
//               regular grid the Catmull-Clark limit surface is the same uniform bicubic B-spline the game skin
//               uses, so the measured shape carries over; the creases become Blender edge creases.
//   chart.bin   a raster over the skin's chart [key row I, feature column J]: per sample the skin point
//               (float32 x3), the panel it belongs to (uint8, REGIONS order, 255 = none) and the metric
//               distance inside that panel's outline (float32, metres). Blender looks every high-poly vertex
//               up in it (nearest skin point) to cut panels, glass and lamps on the measured outlines.
import fs from 'node:fs';
import path from 'node:path';
import { buildNet } from '../../../src/game/vehicles/hero/net';
import { COL, NCOL, ROW, ROWS, colSharp, rowSharp, priusSkin } from '../../../src/game/vehicles/hero/skin';
import { chartField, chartOutlines, line, loop, LINES, HANDLES } from '../../../src/game/vehicles/hero/panels';
import { clamp, type Field, type P2, type V3 } from '../../../src/game/vehicles/hero/surf';

const out = process.argv[2] ?? 'build/blender';
fs.mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------- cage
const nodes = ROWS.map((r) => r.nodes);
const nI = nodes.length;
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const subs = (n: number) => Array.from({ length: n }, (_, k) => (k + 1) / (n + 1));
const colSub: number[][] = [], rowSub: number[][] = [];
// a little denser than the game skin: the cage carries the shape alone (no bundles)
for (let J = 0; J < NCOL - 1; J++) { let mx = 0; for (let I = 0; I < nI; I++) mx = Math.max(mx, dist(nodes[I][J], nodes[I][J + 1])); colSub.push(subs(clamp(Math.ceil(mx / 0.07) - 1, 1, 5))); }
for (let I = 0; I < nI - 1; I++) { let mx = 0; for (let J = 0; J < NCOL; J++) mx = Math.max(mx, dist(nodes[I][J], nodes[I + 1][J])); rowSub.push(subs(clamp(Math.ceil(mx / 0.07) - 1, 1, 6))); }
const net = buildNet({ nodes, colSub, rowSub, colSharp, rowSharp });
const colPos: number[] = [], rowPos: number[] = [];
for (let J = 0; J < NCOL; J++) { colPos.push(J); if (J < NCOL - 1) for (const f of colSub[J]) colPos.push(J + f); }
for (let I = 0; I < nI; I++) { rowPos.push(I); if (I < nI - 1) for (const f of rowSub[I]) rowPos.push(I + f); }
// crease along fine column j (only on key columns) between fine rows i and i+1, and along fine rows
const isInt = (x: number) => Math.abs(x - Math.round(x)) < 1e-9;
const creaseCol = colPos.map((c) => rowPos.slice(0, -1).map((r, i) => (isInt(c) ? colSharp(Math.round(c), (r + rowPos[i + 1]) / 2) : 0)));
const creaseRow = rowPos.map((r) => colPos.slice(0, -1).map((c, j) => (isInt(r) ? rowSharp(Math.round(r), (c + colPos[j + 1]) / 2) : 0)));
fs.writeFileSync(path.join(out, 'cage.json'), JSON.stringify({ fine: net.fine, rowPos, colPos, creaseCol, creaseRow, rows: ROWS.map((r) => r.name), COL, ROW }));
console.log('cage', net.fine.length, 'x', net.fine[0].length);

// ---------------------------------------------------------------- panel raster (same outlines as panels.ts)
const skin = priusSkin();
const r = ROW, c = COL, CO = chartOutlines();
const and = (...f: Field[]): Field => (p, u, v) => { let m = -Infinity; for (const g of f) { const x = g(p, u, v); if (x > m) m = x; } return m; };
const or = (...f: Field[]): Field => (p, u, v) => { let m = Infinity; for (const g of f) { const x = g(p, u, v); if (x < m) m = x; } return m; };
const not = (f: Field): Field => (p, u, v) => -f(p, u, v);
const grow = (f: Field, d: number): Field => (p, u, v) => f(p, u, v) - d;
const SIDE = (p: V3): P2 => [p[2], p[1]];
const cloop = (pts: any[], smooth = true) => chartField(pts, true, undefined, smooth);
const cline = (pts: any[], ref: P2) => chartField(pts, false, ref);
const rowAfter = (I: number): Field => (_p, u) => (I - skin.iOf(u)) * 0.1;
const colAfter = (J: number): Field => (_p, _u, v) => (J - skin.jOf(v)) * 0.1;
const L = LINES;
const fDoorFront = line(SIDE, L.doorFront, [0, 0.6]);
const fB = line(SIDE, L.doorB, [0.5, 0.6]);
const fRear = line(SIDE, L.doorRear, [-0.6, 0.6]);
const fAboveBottom: Field = (p) => L.doorBottom - p[1];
const ff = L.fuelFlap;
const fFlap = loop(SIDE, (() => {
  const cz = (ff.z0 + ff.z1) / 2, cy = (ff.y0 + ff.y1) / 2, w = ff.z1 - ff.z0, h = ff.y1 - ff.y0, o: P2[] = [];
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 8; i++) { const a = (a0 + i / 8) * (Math.PI / 2); const z = cz + sx * (w / 2 - ff.r) + Math.cos(a) * ff.r; o.push([z, cy + sy * (h / 2 - ff.r) + Math.sin(a) * ff.r + (z - cz) * -0.14]); }
  return o;
})(), false);
const onSide: Field = (p) => 0.5 - p[0];
const belowBeltCol = colAfter(c.CB - 0.02);
const bonnet = cloop(CO.bonnet), headlamp = cloop(CO.headlamp), fogPod = cloop(CO.fogPod), intake = cloop(CO.intake), slot = cloop(CO.slot);
const screen = cloop(CO.windscreen), dlo = cloop(CO.dlo), tailgate = cloop(CO.tailgate), backlight = cloop(CO.backlight), lowerGlass = cloop(CO.lowerGlass), tailLamp = cloop(CO.tailLamp);
const frontBumper = cloop([[-1, -1], [-1, 13], [r.F8, 13], [r.F8, c.CD], [r.F7, c.CD], [r.F7, -1]], false);
const rearBumper = cloop([[r.R9 - 0.1, -1], [r.R9 - 0.1, c.CC + 0.05], [r.R8, c.CR - 0.3], [r.R7, c.CR + 0.1], [r.R7, c.CD], [r.R9, c.CB], [r.R9, 13], [99, 13], [99, -1]], false);
const valance = cline([[r.R11, -1], [r.R11, c.CD], [r.R10 + 0.55, c.CB], [r.R10 + 0.3, c.CS], [r.R10 + 0.3, 13]], [r.R12, 2]);
const spoilerEdge = rowAfter(r.R4);
const lamps = and(not(headlamp), not(fogPod));
const sideBody = [or(and(not(fAboveBottom), fDoorFront), not(fRear)), not(rearBumper), not(tailLamp), not(tailgate), belowBeltCol, onSide];
const clearBand = cloop([[r.R5 + 0.35, c.CD - 0.4], [r.R5 + 0.35, c.CB - 0.1], [r.R6 + 0.6, c.CB - 0.1], [r.R6 + 0.6, c.CD - 0.4]], false);
const aboveBelt = not(belowBeltCol);
const cowl = cloop([[r.FK, -1], [r.FK, c.CD - 0.05], [r.FK + 0.78, c.CD - 0.38], [r.FK + 0.62, c.CR], [r.FK + 0.62, -1]], false);
const doorFz = and(fDoorFront, fB), doorRz = and(not(fB), fRear);
const inset = (f: Field, d: number) => grow(f, -d);
const paneIn = inset(dlo, 0.024);
const paneF = and(paneIn, inset(fDoorFront, 0.045), inset(fB, 0.05));
const paneR = and(paneIn, inset(not(fB), 0.05), inset(fRear, 0.05));
const paneQ = and(paneIn, inset(not(fRear), 0.03), (p: V3) => -1.72 - p[2]);
const paneA = and(paneIn, inset(not(fDoorFront), 0.03));
export const REGIONS: [string, Field[]][] = [
  ['bumperF', [frontBumper, lamps, not(intake), not(slot)]],
  ['headlampLens', [headlamp]],
  ['fogLens', [fogPod]],
  ['intakeFace', [intake]],
  ['slotFace', [slot]],
  ['bonnet', [bonnet]],
  ['wingF', [not(frontBumper), not(bonnet), not(headlamp), not(fDoorFront), not(dlo), not(screen), or(belowBeltCol, not(rowAfter(r.FK)))]],
  ['doorF', [fDoorFront, fB, fAboveBottom, onSide, belowBeltCol]],
  ['doorR', [not(fB), fRear, fAboveBottom, onSide, belowBeltCol]],
  ['quarter', [...sideBody, not(fFlap)]],
  ['fuelFlap', [fFlap, onSide, belowBeltCol]],
  ['bumperR', [rearBumper, not(tailLamp), not(valance)]],
  ['bumperR_lower', [rearBumper, valance]],
  ['tailgate_lower', [tailgate, spoilerEdge, not(lowerGlass)]],
  ['lowerGlass', [lowerGlass]],
  ['tailLampLens', [tailLamp, not(clearBand)]],
  ['tailLampClear', [tailLamp, clearBand]],
  ['roof', [aboveBelt, not(dlo), not(screen), not(tailgate), not(bonnet), not(cowl), rowAfter(r.FK), not(tailLamp), or(not(rowAfter(r.R3)), colAfter(c.CR))]],
  ['cowl', [cowl]],
  ['windscreen', [screen]],
  ['tailgate_upper', [tailgate, not(spoilerEdge), not(backlight)]],
  ['backlight', [backlight]],
  ['doorF_frame', [dlo, doorFz, not(paneF)]],
  ['doorF_glass', [paneF]],
  ['doorR_frame', [dlo, doorRz, not(paneR)]],
  ['doorR_glass', [paneR]],
  ['quarter_garnish', [dlo, not(fRear), not(paneQ)]],
  ['quarter_glass', [paneQ]],
  ['aPillar_garnish', [dlo, not(fDoorFront), not(paneA)]],
  ['aPillar_light', [paneA]],
];
const NU = +(process.env.CHART_NU ?? 2600), NV = +(process.env.CHART_NV ?? 720);
const I1 = nI - 1, J1 = NCOL - 1;
const P = new Float32Array(NU * NV * 3), D = new Float32Array(NU * NV), R = new Uint8Array(NU * NV);
const regionField = REGIONS.map(([, fs]) => and(...fs));
const t0 = Date.now();
for (let a = 0; a < NU; a++) {
  const I = (a / (NU - 1)) * I1, u = skin.uOf(I);
  for (let b = 0; b < NV; b++) {
    const J = (b / (NV - 1)) * J1, v = skin.vOf(J);
    const p = skin.surface.fn(u, v);
    const k = a * NV + b;
    P[k * 3] = p[0]; P[k * 3 + 1] = p[1]; P[k * 3 + 2] = p[2];
    let best = 255, bd = -Infinity;
    for (let q = 0; q < regionField.length; q++) { const d = -regionField[q](p, u, v); if (d > bd) { bd = d; best = q; } }
    R[k] = bd > -0.004 ? best : 255; D[k] = bd;
  }
  if (a % 200 === 0) console.log('row', a, '/', NU, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
const hdr = Buffer.from(JSON.stringify({ NU, NV, I1, J1, regions: REGIONS.map((x) => x[0]) }).padEnd(4096, ' '));
fs.writeFileSync(path.join(out, 'chart.bin'), Buffer.concat([hdr, Buffer.from(P.buffer), Buffer.from(R.buffer), Buffer.from(D.buffer)]));
console.log('chart', NU, 'x', NV, 'in', ((Date.now() - t0) / 1000).toFixed(0), 's');
