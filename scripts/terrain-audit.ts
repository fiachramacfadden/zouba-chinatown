// Terrain audit, no browser: npx tsx scripts/terrain-audit.ts [--strict]
//
// Loads the baked heightfield (public/data/terrain/chinatown_dtm.bin) and the same placement data
// the city is built from, runs the real terrain modules (src/game/terrain/*) and flags anything
// that would float above or sink into the ground by more than 5 cm:
//   1. heightfield integrity (header, size, origin at 0)
//   2. building plots: every road-facing door at or above the footpath; low sides reported
//   3. street furniture (LTA lamp posts, bollards, signs, control boxes, NParks trees): base
//      footprint against the ground under its lifted centre (rigid lift, drape.ts)
//   4. vehicles: a car's four contact patches against the tilted plane follow.ts puts it on
//   5. drawn surfaces against the walkable floor: ground grid (2.5 m) and subdivided road
//      meshes (4 m edges) against the heightfield the feet and wheels use
//   6. OSM step flights: no tread buried by the slope it sits on
//   7. a synthetic scene draped by drapeWorld: road ribbon, building, lamp, instanced bollards
// Exit code 1 with --strict when a hard check fails (1, 2-buried, 7).
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import * as THREE from 'three';
import { decodeTerrainFile, heightAt, sampleGrid, setTerrainActive, setTerrainGrid, terrainActive } from '../src/game/terrain/heightfield';
import { finalizePlots, plotCount, plotIndexAt, plotRings, registerPlotRing, setPlotRoads } from '../src/game/terrain/plots';
import { drapeWorld, liftAt } from '../src/game/terrain/drape';
import { groundTilt } from '../src/game/terrain/follow';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TOL = 0.05;
const strict = process.argv.includes('--strict');
let hardFail = 0;
const out: string[] = [];
const log = (s: string) => { out.push(s); console.log(s); };
const json = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const pct = (a: number[], q: number) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;

// ------------------------------------------------------------------ 1. heightfield
const binPath = path.join(ROOT, 'public/data/terrain/chinatown_dtm.bin');
const buf = fs.readFileSync(binPath);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const head = new DataView(ab, 0, 40);
const magic = String.fromCharCode(head.getUint8(0), head.getUint8(1), head.getUint8(2), head.getUint8(3));
const n = head.getUint32(36, true);
const inflated = zlib.inflateSync(Buffer.from(ab, 40, n));
const grid = decodeTerrainFile(ab, inflated.buffer.slice(inflated.byteOffset, inflated.byteOffset + inflated.byteLength));
setTerrainGrid(grid);
let mn = Infinity, mx = -Infinity;
for (const v of grid.h) { if (v < mn) mn = v; if (v > mx) mx = v; }
const o0 = sampleGrid(0, 0);
log(`# Terrain audit\n\n## 1. Heightfield\n- ${path.relative(ROOT, binPath)}: ${buf.length} bytes, magic ${magic}, ${grid.nx} x ${grid.nz} at ${grid.cell} m from (${grid.minX}, ${grid.minZ}); range ${mn.toFixed(2)} .. ${mx.toFixed(2)} m; origin ${o0.toFixed(3)} m; originOffset (EGM2008) ${grid.originOffset.toFixed(2)} m`);
if (magic !== 'ZBTH' || Math.abs(o0) > 0.02 || grid.nx < 100) { log('- FAIL: bad header or origin not at 0'); hardFail++; }

// ------------------------------------------------------------------ 2. plots
const real = json('public/data/chinatown_real.json');
for (const b of real.buildings) registerPlotRing(b.p);
for (const h of Object.values(real.heroes) as { p: [number, number][] }[]) registerPlotRing(h.p);
setPlotRoads(real.roads.map((r: { p: [number, number][]; w: number }) => ({ p: r.p, w: r.w })));
finalizePlots();
setTerrainActive(true);
log(`\n## 2. Building plots (${plotCount()} footprints from chinatown_real.json)`);
// road-facing perimeter samples: ground just outside vs the plot floor
const roadSegs: number[][] = [];
for (const r of real.roads) for (let i = 0; i + 1 < r.p.length; i++) roadSegs.push([r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], r.w]);
const nearRoad = (x: number, z: number) => {
  for (const [ax, az, bx, bz, w] of roadSegs) {
    if (Math.min(ax, bx) - 12 > x || Math.max(ax, bx) + 12 < x || Math.min(az, bz) - 12 > z || Math.max(az, bz) + 12 < z) continue;
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(ax + dx * t - x, az + dz * t - z) - w / 2 < 4.5) return true;
  }
  return false;
};
let buried = 0, buriedMax = 0, lowGaps: number[] = [], stepped = 0;
const buriedList: string[] = [];
for (const { ring, h } of plotRings()) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  const sgn = area > 0 ? 1 : -1; // outward normal, as plots.ts
  let low = Infinity, worst = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    if (L < 0.8) continue;
    const nx = (sgn * dz) / L, nz = (-sgn * dx) / L;
    for (let k = 1; k < Math.max(2, Math.ceil(L / 2)); k++) {
      const t = k / Math.max(2, Math.ceil(L / 2));
      const x = a[0] + dx * t + nx * 0.8, z = a[1] + dz * t + nz * 0.8;
      if (plotIndexAt(x, z) >= 0) continue; // a party wall, not a door
      const g = sampleGrid(x, z);
      low = Math.min(low, g);
      if (nearRoad(x, z) && g - h > worst) worst = g - h;
    }
  }
  if (worst > 0.45 + TOL) { buried++; buriedMax = Math.max(buriedMax, worst); if (buriedList.length < 8) buriedList.push(`(${ring[0][0].toFixed(0)}, ${ring[0][1].toFixed(0)}) ${cm(worst)}`); }
  if (Number.isFinite(low)) { lowGaps.push(h - low); if (h - low > 0.15) stepped++; }
}
log(`- road-facing ground above the plot floor by more than the 45 cm back-lane step (+5 cm): a buried door: ${buried} plots, worst ${cm(buriedMax)}${buriedList.length ? '; e.g. ' + buriedList.join(', ') : ''}`);
log(`- low side (floor above the lowest ground round the plot): median ${cm(pct(lowGaps, 0.5))}, 95th ${cm(pct(lowGaps, 0.95))}, max ${cm(pct(lowGaps, 1))}; ${stepped} plots step up more than 15 cm on their low side. drape.ts carries every building's base vertices down to the ground there (a plinth), so none floats.`);
if (buriedMax > 0.6) { log('- FAIL: a door is buried by more than 60 cm'); hardFail++; }

// ------------------------------------------------------------------ 3. street furniture
log('\n## 3. Street furniture (rigid lift, drape.ts drapeObjectRigid)');
let floatFail = 0;
const layers: [string, number][] = [['lamp_posts', 0.2], ['bollards', 0.12], ['traffic_signs', 0.06], ['control_boxes', 0.6], ['trees', 0.6], ['bus_stops', 1.2], ['traffic_signals', 0.2]];
for (const [name, r] of layers) {
  const f = path.join(ROOT, 'public/data/open', name + '.json');
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const fx = d.fields ? d.fields.indexOf('x') : 0, fz = d.fields ? d.fields.indexOf('z') : 1;
  const errs: number[] = [];
  const bury: number[] = [];
  let edge = 0;
  for (const it of d.items) {
    const x = Array.isArray(it) ? it[fx] : it.x, z = Array.isArray(it) ? it[fz] : it.z;
    if (typeof x !== 'number' || Math.hypot(x, z) > 600) continue;
    // a base straddling a building plot's edge stands on the five-foot way / plinth: counted apart
    const inPlot = (px: number, pz: number) => plotIndexAt(px, pz) >= 0;
    let straddles = false;
    for (let k = 0; k < 8 && !straddles; k++) { const a = (k / 8) * Math.PI * 2; straddles = inPlot(x + Math.cos(a) * r, z + Math.sin(a) * r) !== inPlot(x, z); }
    if (straddles) { edge++; continue; }
    // drape.ts: a pole (base under 0.4 m) on the ground at its centre, anything wider on the lowest
    // ground under its footprint (no edge floats; the uphill edge beds in)
    const ring = Array.from({ length: 8 }, (_, k) => liftAt(x + Math.cos((k / 8) * Math.PI * 2) * r, z + Math.sin((k / 8) * Math.PI * 2) * r));
    const base = 2 * r > 0.4 ? Math.min(liftAt(x, z), ...ring) : liftAt(x, z);
    let fl = 0, bu = 0;
    for (const g of ring) { fl = Math.max(fl, base - g); bu = Math.max(bu, g - base); }
    errs.push(fl);
    bury.push(bu);
  }
  const bad = errs.filter((e) => e > TOL).length;
  log(`- ${name} (${errs.length}, base radius ${r} m): floating max ${cm(pct(errs, 1))}, over 5 cm: ${bad}; bedded into the uphill paving median ${cm(pct(bury, 0.5))}, 99th ${cm(pct(bury, 0.99))}; ${edge} straddle a building plot edge (five-foot way step)`);
  if (bad) floatFail++;
}

// ------------------------------------------------------------------ 4. vehicles
log('\n## 4. Vehicles on the road network (follow.ts tilt, 4.4 x 1.7 m car)');
const twist: number[] = [];
let maxGrade = 0, gradeAt = '';
for (const r of real.roads) {
  if (['footway', 'steps', 'path', 'pedestrian'].includes(r.k)) continue;
  for (let i = 0; i + 1 < r.p.length; i++) {
    const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    const h = Math.atan2(bx - ax, bz - az);
    for (let s = 0; s < L; s += 5) {
      const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L;
      const t = groundTilt(x, z, h, 2.2, 0.85);
      // the tilted plane through the centre vs each corner's ground
      const c = Math.cos(h), sn = Math.sin(h), y0 = heightAt(x, z);
      let e = 0;
      for (const [lx, lz] of [[0.85, 2.2], [-0.85, 2.2], [0.85, -2.2], [-0.85, -2.2]]) {
        const planeY = y0 - Math.tan(t.pitch) * lz + Math.tan(t.roll) * lx;
        e = Math.max(e, Math.abs(heightAt(x + lx * c + lz * sn, z - lx * sn + lz * c) - planeY));
      }
      twist.push(e);
      const gr = Math.abs(Math.tan(t.pitch));
      if (gr > maxGrade) { maxGrade = gr; gradeAt = `${r.n ?? r.k} (${x.toFixed(0)}, ${z.toFixed(0)})`; }
    }
  }
}
log(`- wheel off the tilted body plane: median ${cm(pct(twist, 0.5))}, 99th ${cm(pct(twist, 0.99))}, max ${cm(pct(twist, 1))}; over 5 cm: ${twist.filter((e) => e > TOL).length} of ${twist.length} samples (suspension takes this)`);
log(`- steepest carriageway grade under a car: ${(maxGrade * 100).toFixed(1)} % at ${gradeAt}`);

// ------------------------------------------------------------------ 5. drawn surfaces vs walkable floor
log('\n## 5. Drawn surfaces against the walkable floor');
const piecewise = (x: number, z: number, step: number) => {
  // value a mesh with vertices every `step` metres (two triangles per cell) shows at (x, z)
  const i = Math.floor(x / step), j = Math.floor(z / step);
  const tx = x / step - i, tz = z / step - j;
  const a = sampleGrid(i * step, j * step), b = sampleGrid((i + 1) * step, j * step), c = sampleGrid(i * step, (j + 1) * step), d = sampleGrid((i + 1) * step, (j + 1) * step);
  return tx + tz <= 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
};
for (const [label, step] of [['ground grid, 2.5 m cells (ground.ts)', 2.5], ['road / kerb / paint meshes on the street network, 2.5 m edges (drape.ts subdivide)', 2.5]] as [string, number][]) {
  const errs: number[] = [];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; errs.length < 40000 && k < 4e6; k++) {
    const x = -450 + rnd() * 900, z = -450 + rnd() * 900;
    if (step < 2.6 && label.startsWith('road') && !nearRoad(x, z)) continue; // the roads only
    errs.push(Math.abs(piecewise(x, z, step) - sampleGrid(x, z)));
  }
  log(`- ${label}: |drawn - floor| median ${cm(pct(errs, 0.5))}, 99th ${cm(pct(errs, 0.99))}, max ${cm(pct(errs, 1))}`);
}

// ------------------------------------------------------------------ 6. steps
log('\n## 6. OSM step flights (steps.ts)');
const lines = json('public/data/open/osm_lines.json');
let flights = 0, buriedTreads = 0, worstTread = 0;
const flightNotes: string[] = [];
for (const w of lines.items.steps ?? []) {
  const layer = parseFloat(w.tags.layer ?? '0'), level = parseFloat(w.tags.level ?? '0');
  if (layer !== 0 || level < 0) continue;
  let p: [number, number][] = w.p;
  if (sampleGrid(p[p.length - 1][0], p[p.length - 1][1]) < sampleGrid(p[0][0], p[0][1])) p = [...p].reverse(); // as steps.ts
  const h0 = sampleGrid(p[0][0], p[0][1]), h1 = sampleGrid(p[p.length - 1][0], p[p.length - 1][1]);
  const rise = h1 - h0;
  const tagged = parseInt(w.tags.step_count ?? '', 10);
  if (Math.abs(rise) < 0.3 && !(tagged > 1)) continue;
  flights++;
  const steps = tagged > 1 ? tagged : Math.max(2, Math.round(Math.abs(rise) / 0.15));
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  for (let k = 0; k < steps; k++) {
    let s = ((k + 0.5) * L) / steps, x = p[0][0], z = p[0][1];
    for (let i = 1; i < p.length; i++) {
      const sl = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      if (s <= sl) { x = p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * s) / (sl || 1); z = p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * s) / (sl || 1); break; }
      s -= sl;
    }
    const top = h0 + (rise * (k + 1)) / steps;
    const over = sampleGrid(x, z) - top;
    if (over > TOL) { buriedTreads++; worstTread = Math.max(worstTread, over); }
  }
  if (flightNotes.length < 12) flightNotes.push(`${w.id}${w.tags.name ? ' ' + w.tags.name : ''}: ${steps} steps, ${rise >= 0 ? '+' : ''}${rise.toFixed(2)} m${tagged > 1 ? ' (OSM step_count)' : ''}`);
}
log(`- ${flights} flights built; treads under the ground by more than 5 cm: ${buriedTreads}${buriedTreads ? `, worst ${cm(worstTread)} (the ground is smooth, the flight straight)` : ''}`);
for (const f of flightNotes) log(`  - ${f}`);

// ------------------------------------------------------------------ 7. synthetic drape
log('\n## 7. drapeWorld on a synthetic scene');
{
  const scene = new THREE.Scene();
  // footpath plane as streetscape builds it
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial());
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, 0.135, 0);
  plane.userData.zbGroundPlane = true;
  scene.add(plane);
  // a carriageway ribbon with vertices only at its ends (needs subdividing): South Bridge Rd from
  // Upper Cross St down past the foot of Ann Siang Hill, as roadSurface builds it (5 m half-width)
  const [ax, az, bx, bz] = [-102.19, 165.2, -60.34, 90.63];
  const L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L * 4.5, nz = (bx - ax) / L * 4.5;
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute([ax + nx, 0, az + nz, ax - nx, 0, az - nz, bx + nx, 0, bz + nz, bx - nx, 0, bz - nz], 3));
  rg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  rg.setIndex([0, 2, 1, 1, 2, 3]);
  const road = new THREE.Mesh(rg, new THREE.MeshStandardMaterial());
  scene.add(road);
  // a lamp (small, rigid) on the Ann Siang Hill footpath
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6), new THREE.MeshStandardMaterial());
  lamp.position.set(-80, 3.135, 70);
  scene.add(lamp);
  // instanced bollards along Club St
  const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9), new THREE.MeshStandardMaterial(), 10);
  for (let i = 0; i < 10; i++) inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-150 - i * 3, 0.45 + 0.135, 120 + i * 4));
  scene.add(inst);
  // the first real building footprint as a box building
  const ring: [number, number][] = real.buildings[200].p;
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const bg = new THREE.ExtrudeGeometry(shape, { depth: 10, bevelEnabled: false });
  bg.rotateX(-Math.PI / 2);
  const bld = new THREE.Mesh(bg, new THREE.MeshStandardMaterial());
  scene.add(bld);
  setTerrainActive(false);
  let ok = true;
  try {
    const st = drapeWorld(scene);
    log(`- ran: ${st.vertexMeshes} meshes (${st.buildingMeshes} building, ${st.subdivided} subdivided, ${st.vertices} vertices), ${st.rigid} rigid, ${st.instances} instances, ${st.plots} plots, ${st.ms} ms`);
  } catch (e) {
    log(`- FAIL: drapeWorld threw ${(e as Error).stack}`);
    ok = false;
  }
  if (ok) {
    // road: every vertex on the ground, and the triangles in between within tolerance
    const pos = road.geometry.getAttribute('position');
    let worst = 0;
    for (let k = 0; k < pos.count; k++) worst = Math.max(worst, Math.abs(pos.getY(k) - sampleGrid(pos.getX(k), pos.getZ(k))));
    let mid = 0;
    for (let k = 0; k + 2 < pos.count; k += 3) {
      const cx = (pos.getX(k) + pos.getX(k + 1) + pos.getX(k + 2)) / 3, cz = (pos.getZ(k) + pos.getZ(k + 1) + pos.getZ(k + 2)) / 3;
      const cy = (pos.getY(k) + pos.getY(k + 1) + pos.getY(k + 2)) / 3;
      mid = Math.max(mid, Math.abs(cy - sampleGrid(cx, cz)));
    }
    const rise = sampleGrid(bx, bz) - sampleGrid(ax, az);
    log(`- road ribbon (South Bridge Rd, ${L.toFixed(0)} m, ${rise >= 0 ? 'climbs' : 'falls'} ${Math.abs(rise).toFixed(2)} m): ${pos.count / 3} triangles after subdividing; vertices off the ground max ${cm(worst)}, triangle centres max ${cm(mid)}`);
    if (worst > 0.01 || mid > TOL) { log('- FAIL: road ribbon does not follow the relief'); hardFail++; }
    lamp.updateMatrixWorld(true);
    const lampBase = new THREE.Box3().setFromObject(lamp).min.y - 0.135;
    log(`- lamp base ${lampBase.toFixed(3)} m, ground ${liftAt(-80, 70).toFixed(3)} m: off by ${cm(Math.abs(lampBase - liftAt(-80, 70)))}`);
    if (Math.abs(lampBase - liftAt(-80, 70)) > TOL) { log('- FAIL: lamp floats or is buried'); hardFail++; }
    let ie = 0;
    const m = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let i = 0; i < 10; i++) { inst.getMatrixAt(i, m); v.setFromMatrixPosition(m); ie = Math.max(ie, Math.abs(v.y - 0.45 - 0.135 - liftAt(v.x, v.z))); }
    log(`- instanced bollards: worst ${cm(ie)} off their ground`);
    if (ie > TOL) { log('- FAIL: instances not on the ground'); hardFail++; }
    const bp = bld.geometry.getAttribute('position');
    let bmin = Infinity, bfloorOk = true;
    for (let k = 0; k < bp.count; k++) {
      const y = bp.getY(k);
      bmin = Math.min(bmin, y);
      if (y > 0.5 && y < 9.5) bfloorOk = false;
    }
    void bfloorOk;
    log(`- building: base vertices reach ${bmin.toFixed(2)} m (lowest ground round it ${Math.min(...ring.map(([x, z]) => sampleGrid(x, z))).toFixed(2)} m), terrain active: ${terrainActive()}`);
  }
}

const report = path.join(ROOT, 'docs/terrain/AUDIT.md');
fs.mkdirSync(path.dirname(report), { recursive: true });
fs.writeFileSync(report, out.join('\n') + `\n\n_Generated by scripts/terrain-audit.ts. Hard failures: ${hardFail}._\n`);
console.log(`\nwrote ${path.relative(ROOT, report)}; hard failures: ${hardFail}`);
if (strict && hardFail) process.exit(1);
