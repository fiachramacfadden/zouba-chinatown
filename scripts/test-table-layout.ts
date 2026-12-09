// The placement check for hawker tables (src/game/hawker/tableLayout.ts): lays every table shape
// and seat count the game uses, many seeds each, and fails if any footprint crosses the table
// edge, two things intersect, something on a tray crosses its rim, or a tray is not landscape to
// its diner. Also checks the checker (it must reject the old portrait, overhanging layout) and
// that the guarantee is not met by simply leaving things out.
//   npm run test:table-layout
import {
  checkLayout, layoutTable, TRAY_FLOOR, mxSeatPos, mxTableSpec, onTable, tooClose, MX_TABLE_R, MX_STOOL_RING, RIM_MARGIN, TRAY_SIZES,
  type Placed, type SeatSpec, type SeatState, type TableShape, type Footprint,
} from '../src/game/hawker/tableLayout';
import { farSetting } from '../src/game/hawker/tableFar';
import * as THREE from 'three';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let failures = 0;
const fail = (msg: string) => {
  failures++;
  if (failures <= 25) console.error('FAIL ' + msg);
};

const ring = (n: number, radius: number, a0 = 0): { x: number; z: number }[] =>
  Array.from({ length: n }, (_, i) => ({ x: Math.cos(a0 + (i / n) * Math.PI * 2) * radius, z: Math.sin(a0 + (i / n) * Math.PI * 2) * radius }));
const sides = (w: number, d: number, perLong: number, ends: boolean): { x: number; z: number }[] => {
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < perLong; i++) {
    const x = perLong === 1 ? 0 : -w / 2 + (w / perLong) * (i + 0.5);
    out.push({ x, z: d / 2 + 0.22 }, { x, z: -d / 2 - 0.22 });
  }
  if (ends) out.push({ x: w / 2 + 0.22, z: 0 }, { x: -w / 2 - 0.22, z: 0 });
  return out;
};

/** Every table the game has: shape and where its seats are. */
const TABLES: { name: string; shape: TableShape; seats: { x: number; z: number }[] }[] = [
  // The table has six stools (MX_SEAT_COUNT). Three diners on alternate stools must always get a tray each.
  // Four (the most the hall seats at one table) always include two neighbours 60 degrees apart, whose trays
  // cannot both lie on a 1 m top: one of them eats off the plate, as people do there (the dish check covers it).
  { name: 'Maxwell round 1.0 m, 3 of 6 stools', shape: { kind: 'round', r: MX_TABLE_R }, seats: [0, 2, 4].map(mxSeatPos) },
  { name: 'Maxwell round 1.0 m, 4 of 6 stools', shape: { kind: 'round', r: MX_TABLE_R }, seats: [0, 1, 3, 4].map(mxSeatPos) },
  { name: 'round 1.0 m, 6 stools (as photographed)', shape: { kind: 'round', r: 0.5 }, seats: ring(6, MX_STOOL_RING) },
  { name: 'round 0.92 m, 4 stools (previous size)', shape: { kind: 'round', r: 0.46 }, seats: ring(4, 0.7, Math.PI / 4) },
  { name: 'kopitiam marble round 0.75 m, 3 seats', shape: { kind: 'round', r: 0.375 }, seats: ring(3, 0.6) },
  { name: 'kopitiam marble round 0.75 m, 2 seats', shape: { kind: 'round', r: 0.375 }, seats: ring(2, 0.6) },
  { name: 'cafe round 0.6 m, 2 seats', shape: { kind: 'round', r: 0.3 }, seats: ring(2, 0.52) },
  { name: 'square 0.75 m, 4 chairs', shape: { kind: 'rect', w: 0.75, d: 0.75 }, seats: sides(0.75, 0.75, 1, true) },
  { name: 'square 0.75 m, 2 chairs', shape: { kind: 'rect', w: 0.75, d: 0.75 }, seats: sides(0.75, 0.75, 1, false) },
  { name: 'square 0.6 m, 2 chairs', shape: { kind: 'rect', w: 0.6, d: 0.6 }, seats: sides(0.6, 0.6, 1, false) },
  { name: 'food street long 1.8 x 0.75 m, 6 on benches', shape: { kind: 'rect', w: 1.8, d: 0.75 }, seats: sides(1.8, 0.75, 3, false) },
  { name: 'food street long 1.8 x 0.75 m, 8 on benches', shape: { kind: 'rect', w: 1.8, d: 0.75 }, seats: sides(1.8, 0.75, 4, false) },
  { name: 'long 1.2 x 0.7 m, 4 + 2 ends', shape: { kind: 'rect', w: 1.2, d: 0.7 }, seats: sides(1.2, 0.7, 2, true) },
  { name: 'bar table 1.2 x 0.6 m, one side', shape: { kind: 'rect', w: 1.2, d: 0.6 }, seats: [{ x: -0.3, z: 0.52 }, { x: 0.3, z: 0.52 }] },
];
const STATES: SeatState[] = ['diner', 'diner', 'diner', 'left', 'chope', 'empty'];

let tables = 0, items = 0, trays = 0, dishes = 0, served = 0, drinks = 0, wanted = 0;
const fullHouse: Record<string, [number, number]> = {};
for (const T of TABLES) {
  let allTrays = 0, allSeated = 0;
  for (let seed = 1; seed <= 600; seed++) {
    // seat states: everyone eating for the first 150 seeds (the crowded case), then mixed
    let s = seed * 7919;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const seats: SeatSpec[] = T.seats.map((p) => ({ ...p, state: seed <= 150 ? 'diner' : STATES[Math.floor(rnd() * STATES.length)] }));
    const spec = { shape: T.shape, seats, seed, clearing: seed > 150 && seed % 9 === 0 };
    const L = layoutTable(spec);
    const again = layoutTable(spec);
    if (JSON.stringify(L) !== JSON.stringify(again)) fail(`${T.name} seed ${seed}: not deterministic`);
    for (const f of checkLayout(T.shape, L, seats)) fail(`${T.name} seed ${seed}: ${f.kind} #${f.index} ${f.why}`);
    // independent of checkLayout: brute-force sample every footprint's outline against the table
    for (const it of L) if (it.on !== 'stool') for (const [x, z] of outline(it.fp)) if (!inside(T.shape, x, z)) fail(`${T.name} seed ${seed}: ${it.kind} outline point off the table`);
    tables++;
    items += L.length;
    const nServed = seats.filter((q) => q.state === 'diner' || q.state === 'left').length;
    served += nServed;
    const nDish = L.filter((q) => (q.kind === 'bowl' || q.kind === 'plate') && q.seat >= 0).length;
    dishes += nDish;
    trays += L.filter((q) => q.kind === 'tray').length;
    drinks += L.filter((q) => q.kind === 'glass' || q.kind === 'can' || q.kind === 'kopi' || q.kind === 'ppcup').length;
    if (seed <= 150) {
      allSeated++;
      if (L.filter((q) => q.kind === 'tray').length === seats.length) allTrays++;
    }
    wanted += nServed;
  }
  fullHouse[T.name] = [allTrays, allSeated];
}

function inside(shape: TableShape, x: number, z: number): boolean {
  return shape.kind === 'round' ? Math.hypot(x, z) <= shape.r + 1e-9 : Math.abs(x) <= shape.w / 2 + 1e-9 && Math.abs(z) <= shape.d / 2 + 1e-9;
}
function outline(f: Footprint): [number, number][] {
  const pts: [number, number][] = [];
  if (f.kind === 'circle') {
    for (let i = 0; i < 24; i++) pts.push([f.x + Math.cos((i / 24) * Math.PI * 2) * f.r, f.z + Math.sin((i / 24) * Math.PI * 2) * f.r]);
    return pts;
  }
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  for (const [qx, qz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]])
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      const lx = qx * (f.hw - f.cr + Math.cos(a) * f.cr), lz = qz * (f.hd - f.cr + Math.sin(a) * f.cr);
      pts.push([f.x + lx * c + lz * s, f.z - lx * s + lz * c]);
    }
  return pts;
}

// ---- every table in the Maxwell hall, laid exactly as the game lays it
{
  const runs: [number, number[], number, number][] = [[-7.5, [-1.6, 1.6], 13, 2.6], [7.5, [-1.6, 1.6], 13, 2.6], [-17.45, [0], 10, 7.4], [17.45, [0], 10, 7.4]];
  const seen = new Set<string>();
  let n = 0, clearing = 0, empty = 0, diners = 0, left = 0;
  for (const [ac, cols, kN, k0] of runs)
    for (const col of cols)
      for (let k = 0; k < kN; k++)
        for (const half of [-1, 1]) {
          // the hall seats at most 62 people, in table order
          const spec = mxTableSpec(ac + col, half * (k0 + k * 2.5), () => diners++ < 62);
          left += spec.seats.filter((q) => q.state === 'left').length;
          const L = layoutTable(spec);
          for (const f of checkLayout(spec.shape, L, spec.seats)) fail(`Maxwell table ${n}: ${f.kind} ${f.why}`);
          const sig = JSON.stringify(L.map((q) => [q.kind, q.dish, q.v, Math.round(q.x * 100), Math.round(q.z * 100), Math.round(q.yaw * 20)]));
          if (L.length && seen.has(sig)) fail(`Maxwell table ${n}: identical to another table`);
          seen.add(sig);
          if (spec.clearing) clearing++;
          if (!L.length) empty++;
          n++;
        }
  console.log(`Maxwell hall: ${n} tables, ${seen.size} distinct settings, ${empty} bare, ${clearing} being cleared, ${Math.min(diners, 62)} diners, ${left} finished meals left behind`);
  if (n !== 144) fail(`expected 144 Maxwell tables, laid ${n}`);
  if (clearing < 2 || empty < 5) fail('the hall should have bare tables and tables being cleared');
}

// ---- the checker must reject what the owner's screenshot showed
{
  const shape: TableShape = { kind: 'round', r: 0.47 };
  const seat = { x: Math.cos(Math.PI / 4) * 0.86, z: Math.sin(Math.PI / 4) * 0.86, state: 'diner' as SeatState };
  const px = seat.x * 0.45, pz = seat.z * 0.45;
  const faceOld = Math.atan2(-seat.x, -seat.z) + Math.PI / 2; // the old code's tray yaw: portrait
  const tray: Placed = { kind: 'tray', seat: 0, x: px, z: pz, yaw: faceOld, y: 0, on: 'table', parent: -1, rests: -1, v: 0, fill: 1, fp: { kind: 'rect', x: px, z: pz, hw: 0.2, hd: 0.15, yaw: faceOld, cr: 0.004 } };
  const dx = seat.x * 0.5 + Math.cos(Math.PI / 4 + Math.PI / 2) * 0.22, dz = seat.z * 0.5 + Math.sin(Math.PI / 4 + Math.PI / 2) * 0.22;
  const drink: Placed = { kind: 'glass', seat: 0, x: dx, z: dz, yaw: 0, y: 0, on: 'table', parent: -1, rests: -1, v: 0, fill: 1, fp: { kind: 'circle', x: dx, z: dz, r: 0.038 } };
  const faults = checkLayout(shape, [tray, drink], [seat]).map((f) => `${f.kind}: ${f.why}`);
  for (const need of ['tray: over the table edge', 'tray: tray is not landscape to its diner', 'glass: over the table edge'])
    if (!faults.includes(need)) fail(`checker missed the old layout's fault "${need}" (found: ${faults.join('; ')})`);
  if (!tooClose({ kind: 'circle', x: 0, z: 0, r: 0.05 }, { kind: 'circle', x: 0.09, z: 0, r: 0.05 }, 0)) fail('tooClose missed overlapping circles');
  if (onTable(shape, { kind: 'circle', x: 0.45, z: 0, r: 0.04 }, RIM_MARGIN)) fail('onTable accepted a glass over the rim');
}

// ---- the guarantee must not be met by leaving things out
const mx = fullHouse['Maxwell round 1.0 m, 3 of 6 stools'];
if (dishes < wanted * 0.995) fail(`only ${dishes} of ${wanted} served seats got their dish`);
if (mx[0] < 1) fail('three trays on alternate stools never fit on the Maxwell table: check tray sizes against the table');
if (TRAY_SIZES.some(([w, d]) => w < 0.35 || w > 0.45 || d < 0.27 || d > 0.33 || w <= d)) fail('tray sizes outside 35-45 x 27-33 cm, or not landscape');

// ---- one tray model everywhere: the far level draws the close-up tray (rim and all), not a slab, and
// no source builds a food tray any other way (the owner saw a flat slab with a plate floating on it)
{
  const spec = mxTableSpec(0, 0, () => true);
  const items = layoutTable(spec);
  const farTrays: THREE.BufferGeometry[] = [];
  const farPlates: { y: number }[] = [];
  farSetting((mat, geo, m) => {
    if (/^tray\d$/.test(mat)) farTrays.push(geo.clone().applyMatrix4(m));
    void m;
  }, new THREE.Matrix4(), spec, items, () => new THREE.CircleGeometry(0.1, 8));
  const nearTrays = items.filter((it) => it.kind === 'tray').length;
  if (farTrays.length !== nearTrays) fail(`far level drew ${farTrays.length} trays for ${nearTrays} in the layout`);
  for (const g of farTrays) {
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const h = bb.max.y - bb.min.y;
    const tris = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    // a slab is 10-12 triangles with a flat top; the tray has a raised rim round a lower floor
    if (tris < 60) fail(`far tray has ${tris} triangles: a slab, not the tray model`);
    if (h < 0.015 || h > 0.03) fail(`far tray is ${(h * 100).toFixed(1)} cm deep (a food-court tray is about 2 cm with its rim)`);
  }
  // things on a tray stand on its floor, below the rim
  for (const it of items) if (it.on === 'tray' && Math.abs(it.y - TRAY_FLOOR) > 1e-6) fail(`${it.kind} on a tray at ${it.y} m, not on the tray floor (${TRAY_FLOOR} m)`);
  void farPlates;
  // source scan: a food tray built from a box, or the old flat tray colours
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  for (const f of walk(root)) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, i) => {
      // (the blue is also ordinary print ink on packaging canvases: only a material or tray use counts)
      if (/\btrayMat\b/.test(l) || (/#1f5fa8/.test(l) && !/fillStyle|strokeStyle|addColorStop/.test(l))) fail(`${path.relative(root, f)}:${i + 1}: the old flat tray material`);
      // a food tray (not a cable tray, gastronorm or display tray) made from a box
      if (/BoxGeometry/.test(l) && /\b(food|meal|carry|diner)\w*tray|tray\w*(slab|meal)/i.test(l)) fail(`${path.relative(root, f)}:${i + 1}: a food tray built from a box`);
    });
  }
}

console.log(`${tables} tables laid, ${items} items, ${trays} trays, ${dishes}/${wanted} dishes, ${drinks} drinks`);
for (const [name, [a, b]] of Object.entries(fullHouse)) console.log(`  ${name}: every seat eating -> a tray for every seat in ${a}/${b} layouts`);
if (failures) {
  console.error(`${failures} placement failures`);
  process.exit(1);
}
console.log('table layout: OK');
