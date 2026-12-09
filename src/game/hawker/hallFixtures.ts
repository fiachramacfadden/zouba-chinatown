// The loose fixtures of Maxwell Food Centre and the things people leave about, as static dressing:
// tray-return stations (a general rack and a halal rack side by side under a header board),
// cleaner's trolleys, wheelie bins, hand-wash basins, plastic chairs, fire extinguishers, hose
// reels, notices on the columns; and umbrellas hooked on table rims, bags on the floor by the
// stools, a wheeled shopping bag, a queue marked on the floor at the named stalls.
// (Plates left on tables and tissue packets keeping seats are part of the table settings:
// hawker/tableLayout.ts, states 'left' and 'chope'.)
//
// `fixturePlan()` is where they stand (pure data). The hall draws plain far shapes from it in the
// zone meshes; the close-up dressing draws the detailed ones. People and animation are not here.
//
// Triangles, near / far: tray station 3,300 / 96; trolley 1,900 / 72; wheelie bin 116 / 24;
// basin unit 420 / 36; chair 156 / 24; extinguisher 150 / 16; hose reel 96 / 12.
import { TRAY_COLOURS, TRAY_HALAL } from './tableGeo';
import * as THREE from 'three';
import { rand } from '../hawkerArt';
import { MX_SLOT_W, type MaxwellUnit } from '../maxwellStalls';
import { signGeo } from './hallRoof';
import * as G from './propGeo';
import type { PropMats } from './propMats';
import type { ScatterOpts } from './scatter';
import { PRINT, type BayExtras } from './stallBay';
import { MX_STOOL_COLOURS } from './tableLayout';

export interface Spot { x: number; z: number; ry: number; kind?: number }
export interface FixturePlan {
  stations: Spot[];
  trolleys: Spot[];
  bins: Spot[];
  basins: Spot[];
  chairs: Spot[];
  extinguishers: Spot[];
  reels: Spot[];
  /** kind = PRINT cell; y is fixed at 1.55 m */
  notices: Spot[];
  /** kind: 0 long umbrella hooked on a table rim, 1 folding umbrella on the floor, 2 tote, 3 backpack, 4 wheeled shopping bag */
  loose: (Spot & { tx: number; tz: number })[];
  /** queue lines on the floor at the named stalls: from (x, z) along +-z for `len` metres */
  queues: { x: number; z: number; dir: number; len: number }[];
  /** circles nothing should walk through (x, z, radius) */
  blocks: [number, number, number][];
}
export interface FixtureIn {
  floor: number;
  aisle: number;
  rowEnd: number;
  units: MaxwellUnit[];
  tables: { x: number; z: number }[];
}

export function fixturePlan(P: FixtureIn): FixturePlan {
  const r = rand(4104);
  const out: FixturePlan = { stations: [], trolleys: [], bins: [], basins: [], chairs: [], extinguishers: [], reels: [], notices: [], loose: [], queues: [], blocks: [] };
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      // a tray-return station in each end bay, facing down the aisle
      out.stations.push({ x: sx * P.aisle, z: sz * (P.rowEnd + 1.9), ry: sz > 0 ? Math.PI : 0 });
      out.blocks.push([sx * P.aisle - 0.7, sz * (P.rowEnd + 1.9), 0.75], [sx * P.aisle + 0.7, sz * (P.rowEnd + 1.9), 0.75]);
      out.bins.push({ x: sx * 10.7, z: sz * (P.rowEnd + 3.0), ry: sz > 0 ? Math.PI : 0 }, { x: sx * 11.4, z: sz * (P.rowEnd + 3.0), ry: sz > 0 ? Math.PI : 0 });
      out.blocks.push([sx * 11.05, sz * (P.rowEnd + 3.0), 0.75]);
      out.reels.push({ x: sx * 15.86, z: sz * 12.2, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  // cleaner's trolleys parked in the lane between two rows of tables
  for (const [x, z] of [[-P.aisle, 11.35], [P.aisle, -13.85], [-P.aisle, -23.85], [P.aisle, 26.35]]) {
    out.trolleys.push({ x: x + (r() - 0.5) * 0.2, z, ry: Math.PI / 2 + (r() - 0.5) * 0.3 });
    out.blocks.push([x, z, 0.6]);
  }
  // hand-wash basins against the row ends at the two outer corners nearest the toilets' side
  for (const sz of [-1, 1]) {
    out.basins.push({ x: 13.0, z: sz * (P.rowEnd + 0.82), ry: sz > 0 ? 0 : Math.PI });
    out.blocks.push([13.0, sz * (P.rowEnd + 0.82), 0.7]);
  }
  // notices on the orange columns in the side corridors: no smoking, cameras, a general notice
  for (const sx of [-1, 1]) for (let k = 2; k <= 22; k += 4) out.notices.push({ x: sx * 15.86, z: -36.6 + k * 3.05, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, kind: [PRINT.noSmoke, PRINT.cctv, PRINT.notice, PRINT.wash][k % 4 === 2 ? (k >> 2) % 4 : 0] });
  P.units.forEach((U, i) => {
    const th = U.row.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    const at = (lx: number, lz: number) => ({ x: U.row.frontX + Math.sin(th) * lz + Math.cos(th) * lx, z: U.lz + Math.cos(th) * lz - Math.sin(th) * lx });
    // an extinguisher on every sixth pilaster
    if (i % 6 === 2) out.extinguishers.push({ ...at(MX_SLOT_W / 2, 0.11), ry: th });
    // a plastic chair or two outside some shut stalls, where a hawker rests
    if (U.closed && out.chairs.length < 9 && r() < 0.6) {
      out.chairs.push({ ...at(-0.45, 0.42), ry: th + (r() - 0.5) * 0.9, kind: Math.floor(r() * 3) });
      if (r() < 0.4) out.chairs.push({ ...at(0.35, 0.5), ry: th + Math.PI * 0.8, kind: Math.floor(r() * 3) });
    }
    if (U.hero) out.queues.push({ ...at(U.row.facing * 0 + 0, 0.85), dir: U.lz >= 0 ? 1 : -1, len: U.hero.cnTitle.includes('天鲜') ? 6.4 : 2.4 });
  });
  // umbrellas and bags at about a third of the tables
  for (const t of P.tables) {
    if (r() > 0.34) continue;
    const n = r() < 0.3 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const kind = Math.floor(r() * 4.4);
      // between two stools (six stools, at every 60 degrees from the table's x axis: here, sin/cos, at k * 60)
      const a = Math.PI / 6 + Math.floor(r() * 6) * (Math.PI / 3) + (r() - 0.5) * 0.2;
      const rad = kind === 0 ? 0.5 : 0.62 + r() * 0.12;
      out.loose.push({ x: t.x + Math.sin(a) * rad, z: t.z + Math.cos(a) * rad, ry: a + (kind === 0 ? 0 : r() * 6.28), kind, tx: t.x, tz: t.z });
    }
  }
  return out;
}

// ------------------------------------------------------------------ far shapes
export function emitFixturesFar(add: (geo: THREE.BufferGeometry, colour: string, m: THREE.Matrix4) => void, P: FixturePlan, floor: number) {
  const M = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, floor + y, z);
  for (const s of P.stations) {
    for (const [dx, col] of [[-0.7, '#1565c0'], [0.7, '#2e7d32']] as const) {
      const m = M(s.x + dx, 0, s.z, s.ry);
      add(new THREE.BoxGeometry(1.2, 0.03, 0.5).translate(0, 0.45, 0), '#b4b8bb', m);
      add(new THREE.BoxGeometry(1.2, 0.03, 0.5).translate(0, 0.9, 0), '#b4b8bb', m.clone());
      add(new THREE.BoxGeometry(1.2, 0.03, 0.5).translate(0, 1.35, 0), '#b4b8bb', m.clone());
      add(new THREE.BoxGeometry(1.2, 0.32, 0.03).translate(0, 1.72, -0.24), col, m.clone());
      add(new THREE.BoxGeometry(0.4, 0.14, 0.3).translate(-0.3, 0.535, 0), '#4a3223', m.clone());
      add(new THREE.BoxGeometry(0.4, 0.18, 0.3).translate(0.25, 1.005, 0), '#c9432f', m.clone());
      add(new THREE.BoxGeometry(1.16, 1.5, 0.02).translate(0, 0.78, -0.24), '#9aa0a4', m.clone());
      add(new THREE.BoxGeometry(0.03, 1.9, 0.03).translate(-0.58, 0.95, -0.22), '#9aa0a4', m.clone());
    }
  }
  for (const s of P.trolleys) {
    const m = M(s.x, 0, s.z, s.ry);
    for (const y of [0.2, 0.55, 0.9]) add(new THREE.BoxGeometry(1.0, 0.06, 0.5).translate(0, y, 0), '#1d1e20', m.clone());
    add(new THREE.BoxGeometry(0.04, 0.95, 0.44).translate(-0.47, 0.5, 0), '#1d1e20', m.clone());
    add(new THREE.BoxGeometry(0.04, 0.95, 0.44).translate(0.47, 0.5, 0), '#1d1e20', m.clone());
    add(new THREE.BoxGeometry(0.5, 0.16, 0.3).translate(0.1, 1.0, 0), '#c9432f', m);
  }
  for (const s of P.bins) {
    add(new THREE.BoxGeometry(0.56, 0.95, 0.68).translate(0, 0.5, 0), '#1f5a35', M(s.x, 0, s.z, s.ry));
    add(new THREE.BoxGeometry(0.6, 0.06, 0.74).translate(0, 1.0, 0), '#1a4a2c', M(s.x, 0, s.z, s.ry));
  }
  for (const s of P.basins) {
    const m = M(s.x, 0, s.z, s.ry);
    add(new THREE.BoxGeometry(1.3, 0.2, 0.45).translate(0, 0.78, 0), '#b9bdc0', m);
    add(new THREE.BoxGeometry(1.3, 0.5, 0.03).translate(0, 1.13, -0.21), '#b9bdc0', m.clone());
    add(new THREE.BoxGeometry(1.2, 0.68, 0.38).translate(0, 0.34, 0), '#8f9498', m.clone());
  }
  for (const s of P.chairs) {
    const col = ['#c7261e', '#1e5cb0', '#e9e6dc'][s.kind ?? 0];
    add(new THREE.BoxGeometry(0.42, 0.03, 0.4).translate(0, 0.44, 0), col, M(s.x, 0, s.z, s.ry));
    add(new THREE.BoxGeometry(0.42, 0.4, 0.03).translate(0, 0.66, -0.2), col, M(s.x, 0, s.z, s.ry));
  }
  for (const s of P.extinguishers) add(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 5).translate(0, 0.95, 0.07), '#c01f1a', M(s.x, 0, s.z, s.ry));
  for (const s of P.reels) add(new THREE.BoxGeometry(0.7, 0.7, 0.22).translate(0, 1.25, 0.11), '#c01f1a', M(s.x, 0, s.z, s.ry));
}

// ------------------------------------------------------------------ close-up
type Keep = <T extends THREE.Material | THREE.Texture | THREE.BufferGeometry>(x: T) => T;
interface NearSink { add(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, o?: ScatterOpts): void }

function rackGeo(): THREE.BufferGeometry {
  // 1.2 x 0.5 x 1.9 m: four square posts, three shelves with a raised lip, a sheet back
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-0.58, -0.23], [0.58, -0.23], [-0.58, 0.23], [0.58, 0.23]]) parts.push(new THREE.BoxGeometry(0.032, z < 0 ? 1.9 : 1.4, 0.032).translate(x, z < 0 ? 0.95 : 0.7, z));
  for (const y of [0.45, 0.9, 1.35]) {
    parts.push(new THREE.BoxGeometry(1.2, 0.018, 0.5).translate(0, y, 0));
    parts.push(new THREE.BoxGeometry(1.2, 0.035, 0.012).translate(0, y + 0.02, 0.244));
    for (const sx of [-1, 1]) parts.push(new THREE.BoxGeometry(0.012, 0.035, 0.5).translate(sx * 0.594, y + 0.02, 0));
  }
  parts.push(new THREE.BoxGeometry(1.16, 1.5, 0.008).translate(0, 0.78, -0.243));
  for (const [x, z] of [[-0.58, -0.23], [0.58, -0.23], [-0.58, 0.23], [0.58, 0.23]]) parts.push(new THREE.CylinderGeometry(0.022, 0.028, 0.03, 8).translate(x, 0.015, z));
  return G.mergeAll(parts.map((g) => g.toNonIndexed()));
}
function trolleyGeo(): { body: THREE.BufferGeometry; wheels: THREE.BufferGeometry } {
  // moulded utility cart: three lipped shelves between two end frames, a push handle, four castors
  const parts: THREE.BufferGeometry[] = [];
  for (const y of [0.2, 0.55, 0.9]) {
    parts.push(G.roundBoxGeo(1.0, 0.03, 0.5, 0.012, 2).clone().translate(0, y, 0));
    for (const sz of [-1, 1]) parts.push(G.roundBoxGeo(1.0, 0.06, 0.02, 0.008, 2).clone().translate(0, y + 0.035, sz * 0.24));
    for (const sx of [-1, 1]) parts.push(G.roundBoxGeo(0.02, 0.06, 0.5, 0.008, 2).clone().translate(sx * 0.49, y + 0.035, 0));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(G.roundBoxGeo(0.05, 0.8, 0.06, 0.015, 2).clone().translate(sx * 0.47, 0.55, sz * 0.21));
  parts.push(G.tubeAlong([new THREE.Vector3(0.5, 0.9, -0.2), new THREE.Vector3(0.6, 0.98, -0.2), new THREE.Vector3(0.6, 0.98, 0.2), new THREE.Vector3(0.5, 0.9, 0.2)], 0.016, 14));
  const wheels: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    wheels.push(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateX(Math.PI / 2).translate(sx * 0.42, 0.05, sz * 0.19));
    wheels.push(new THREE.BoxGeometry(0.05, 0.1, 0.045).translate(sx * 0.42, 0.13, sz * 0.19));
  }
  return { body: G.mergeAll(parts.map((g) => (g.index ? g.toNonIndexed() : g))), wheels: G.mergeAll(wheels.map((g) => g.toNonIndexed())) };
}
function wheelieGeo(): { body: THREE.BufferGeometry; lid: THREE.BufferGeometry; wheels: THREE.BufferGeometry } {
  const body = new THREE.BoxGeometry(0.56, 0.95, 0.68, 1, 4, 1);
  const p = body.getAttribute('position');
  // tapers to the foot, with a pressed rib round the top
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 0.95 + 0.5;
    const k = 0.8 + 0.2 * t + (t > 0.9 ? 0.03 : 0);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  body.translate(0, 0.5, 0);
  body.computeVertexNormals();
  const lid = G.mergeAll([G.roundBoxGeo(0.6, 0.05, 0.74, 0.02, 2).clone().translate(0, 1.0, 0.0).toNonIndexed(), new THREE.BoxGeometry(0.5, 0.035, 0.05).translate(0, 0.99, -0.39).toNonIndexed()]);
  const wheels = G.mergeAll([-1, 1].map((sx) => new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12).rotateZ(Math.PI / 2).translate(sx * 0.24, 0.1, -0.3).toNonIndexed()));
  return { body: body.toNonIndexed(), lid, wheels };
}
function basinGeo(): { steel: THREE.BufferGeometry; taps: THREE.BufferGeometry } {
  // a two-bowl stainless trough on a frame with a splashback
  const parts: THREE.BufferGeometry[] = [];
  parts.push(new THREE.BoxGeometry(1.3, 0.02, 0.45).translate(0, 0.68, 0));
  for (const sz of [-1, 1]) parts.push(new THREE.BoxGeometry(1.3, 0.2, 0.02).translate(0, 0.78, sz * 0.215));
  for (const x of [-0.64, 0, 0.64]) parts.push(new THREE.BoxGeometry(0.02, 0.2, 0.45).translate(x, 0.78, 0));
  parts.push(new THREE.BoxGeometry(1.3, 0.5, 0.012).translate(0, 1.13, -0.219));
  for (const [x, z] of [[-0.62, -0.2], [0.62, -0.2], [-0.62, 0.2], [0.62, 0.2]]) parts.push(new THREE.BoxGeometry(0.035, 0.68, 0.035).translate(x, 0.34, z));
  parts.push(new THREE.BoxGeometry(1.24, 0.02, 0.4).translate(0, 0.16, 0));
  const taps: THREE.BufferGeometry[] = [];
  for (const x of [-0.32, 0.32]) {
    taps.push(G.tubeAlong([new THREE.Vector3(x, 0.98, -0.2), new THREE.Vector3(x, 0.98, -0.12), new THREE.Vector3(x, 1.02, -0.06), new THREE.Vector3(x, 0.97, 0.0)], 0.012, 12));
    taps.push(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8).translate(x, 1.04, -0.14));
  }
  return { steel: G.mergeAll(parts.map((g) => g.toNonIndexed())), taps: G.mergeAll(taps.map((g) => (g.index ? g.toNonIndexed() : g))) };
}
function chairGeo(): THREE.BufferGeometry {
  // stacking plastic chair: dished seat, a back with a hand slot, four splayed legs
  const parts: THREE.BufferGeometry[] = [G.roundBoxGeo(0.42, 0.025, 0.4, 0.01, 2).clone().translate(0, 0.44, 0)];
  const back = new THREE.BoxGeometry(0.4, 0.38, 0.02, 4, 1, 1);
  const p = back.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - (p.getX(i) / 0.2) ** 2 * 0.03);
  parts.push(back.rotateX(-0.16).translate(0, 0.67, -0.215));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(new THREE.BoxGeometry(0.03, 0.45, 0.03).rotateZ(-sx * 0.07).rotateX(sz * 0.07).translate(sx * 0.19, 0.22, sz * 0.18));
  const g = G.mergeAll(parts.map((x) => (x.index ? x.toNonIndexed() : x)));
  g.computeVertexNormals();
  return g;
}

/** The close-up fixtures and loose things. `X` is the bay extras kit (print atlas, tray, bowl stack...). */
export function dressFixtures(S: NearSink, keep: Keep, X: BayExtras, M: PropMats, P: FixturePlan, floor: number, signMat: THREE.Material, MID: number, SMALL: number) {
  const named = <Geo extends THREE.BufferGeometry>(n: string, g: Geo) => {
    g.name = n;
    return keep(g);
  };
  const std = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o }));
  const r = rand(909);
  const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
  /** local (x, y, z) and yaw inside a fixture standing at spot `s` */
  const at = (s: Spot, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sc = 1) => {
    const c = Math.cos(s.ry), sn = Math.sin(s.ry);
    _q.setFromEuler(_e.set(rx, s.ry + ry, rz, 'YXZ'));
    return new THREE.Matrix4().compose(new THREE.Vector3(s.x + c * x + sn * z, floor + y, s.z - sn * x + c * z), _q, _s.set(sc, sc, sc));
  };
  const rack = named('trayRack', rackGeo());
  const trolley = trolleyGeo();
  named('trolley', trolley.body);
  named('trolleyWheels', trolley.wheels);
  const wheelie = wheelieGeo();
  named('wheelieBin', wheelie.body);
  named('wheelieLid', wheelie.lid);
  named('wheelieWheels', wheelie.wheels);
  const basin = basinGeo();
  named('basin', basin.steel);
  named('basinTaps', basin.taps);
  const chair = named('plasticChair', chairGeo());
  const cartBlack = std('#1b1c1e', { roughness: 0.55 });
  const binGreen = std('#1f5a35', { roughness: 0.6 });
  const chairMat = std('#ffffff', { roughness: 0.42 });
  const red = std('#c01f1a', { roughness: 0.35, metalness: 0.2 });
  const hose = std('#b9b2a0', { roughness: 0.9 });
  const fabric = std('#ffffff', { roughness: 0.92 });
  const header = named('stationHeader', signGeo(6, 1.2, 0.32));
  const halalHeader = named('halalHeader', new THREE.PlaneGeometry(0.32, 0.32));
  const tub = named('cutleryTub', G.roundBoxGeo(0.34, 0.14, 0.26, 0.02, 2).clone().translate(0, 0.07, 0));
  const spray = named('sprayBottle', G.mergeAll([G.lathe([[0.0005, 0], [0.035, 0], [0.038, 0.02], [0.038, 0.14], [0.014, 0.18], [0.014, 0.21], [0.0005, 0.21]], 10, [1, 2, 3, 4]), new THREE.BoxGeometry(0.02, 0.03, 0.07).translate(0, 0.225, 0.02)]));
  const ext = named('extinguisher', G.mergeAll([
    G.lathe([[0.0005, 0], [0.065, 0], [0.07, 0.015], [0.07, 0.36], [0.05, 0.42], [0.02, 0.44], [0.02, 0.47], [0.0005, 0.47]], 14, [1, 2, 3, 5, 6]),
    new THREE.BoxGeometry(0.02, 0.025, 0.12).translate(0, 0.49, 0.03),
  ]));
  const extHose = named('extHose', G.tubeAlong([new THREE.Vector3(0.02, 0.45, 0), new THREE.Vector3(0.08, 0.42, 0), new THREE.Vector3(0.085, 0.3, 0.01), new THREE.Vector3(0.08, 0.18, 0.02)], 0.009, 10));
  const reelBox = named('hoseReel', G.mergeAll([G.roundBoxGeo(0.7, 0.7, 0.22, 0.015, 2).clone().translate(0, 0, 0.11).toNonIndexed(), new THREE.CylinderGeometry(0.26, 0.26, 0.1, 20).rotateX(Math.PI / 2).translate(0, 0, 0.27).toNonIndexed()]));
  const reelHose = named('hoseCoil', new THREE.TorusGeometry(0.22, 0.035, 6, 20).translate(0, 0, 0.27));
  const a4 = X.geo.a4;
  // umbrellas and bags
  const brolly = named('umbrellaLong', G.mergeAll([
    G.lathe([[0.0005, 0.0], [0.012, 0.01], [0.03, 0.12], [0.034, 0.6], [0.02, 0.74], [0.006, 0.76], [0.0005, 0.76]], 10, [4]),
    G.tubeAlong([new THREE.Vector3(0, 0.76, 0), new THREE.Vector3(0, 0.86, 0), new THREE.Vector3(0.012, 0.9, 0), new THREE.Vector3(0.05, 0.905, 0), new THREE.Vector3(0.07, 0.87, 0)], 0.008, 12),
  ]));
  const brollyShort = named('umbrellaFold', G.mergeAll([G.lathe([[0.0005, 0], [0.026, 0.005], [0.03, 0.2], [0.022, 0.24], [0.0005, 0.245]], 10, [1, 2]), new THREE.CylinderGeometry(0.012, 0.014, 0.07, 8).translate(0, 0.28, 0)]));
  const tote = named('toteBag', (() => {
    const g = new THREE.BoxGeometry(0.36, 0.32, 0.14, 4, 4, 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / 0.32 + 0.5;
      p.setZ(i, p.getZ(i) * (0.55 + 0.6 * Math.sin(t * 2.6)) + Math.sin(p.getX(i) * 20) * 0.006);
      p.setX(i, p.getX(i) * (0.92 + 0.1 * t));
    }
    g.translate(0, 0.16, 0);
    g.computeVertexNormals();
    return G.mergeAll([g, new THREE.TorusGeometry(0.09, 0.008, 4, 10, Math.PI).translate(0, 0.32, 0.03), new THREE.TorusGeometry(0.09, 0.008, 4, 10, Math.PI).translate(0, 0.32, -0.03).rotateX(0.5)].map((x) => x.toNonIndexed()));
  })());
  const pack = named('backpack', (() => {
    const g = new THREE.SphereGeometry(0.17, 12, 9);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.9, Math.max(-0.14, p.getY(i)) * 1.35 + 0.19, p.getZ(i) * 0.62);
    g.computeVertexNormals();
    return G.mergeAll([g.toNonIndexed(), new THREE.BoxGeometry(0.2, 0.14, 0.05).translate(0, 0.14, 0.1).toNonIndexed()]);
  })());
  const shopper = named('shopperBag', G.mergeAll([
    G.roundBoxGeo(0.34, 0.58, 0.24, 0.05, 2).clone().translate(0, 0.42, 0).toNonIndexed(),
    G.tubeAlong([new THREE.Vector3(-0.13, 0.1, -0.13), new THREE.Vector3(-0.13, 0.98, -0.16), new THREE.Vector3(0.13, 0.98, -0.16), new THREE.Vector3(0.13, 0.1, -0.13)], 0.011, 16).toNonIndexed(),
    ...[-1, 1].map((sx) => new THREE.CylinderGeometry(0.07, 0.07, 0.03, 10).rotateZ(Math.PI / 2).translate(sx * 0.17, 0.07, -0.1).toNonIndexed()),
  ]));
  const BAGS = ['#2b2f3a', '#7a1f2b', '#1f4f8a', '#c8b89a', '#3d5a3a', '#d98a2b', '#5a3a6a'];

  // ---- tray-return stations: a general rack and a halal rack, trays below, crockery above
  for (const s of P.stations)
    for (const [dx, halal] of [[-0.7, false], [0.7, true]] as const) {
      S.add(rack, M.steel, at(s, dx), { shadow: true });
      S.add(header, signMat, at(s, dx, 1.9, -0.2));
      if (halal) S.add(halalHeader, X.print, at(s, dx + 0.42, 1.74, -0.19), { cell: PRINT.trayHalal });
      S.add(a4, X.print, at(s, dx - 0.4, 1.56, -0.235, 0, 0, 0, 0.9), { near: MID, cell: PRINT.clear });
      // returned trays in leaning stacks on the bottom two shelves
      for (const [sy, n0] of [[0.46, 9], [0.91, 5]] as const)
        for (const tx of [-0.36, 0.22]) {
          const n = n0 + Math.floor(r() * 8);
          for (let k = 0; k < n; k++) S.add(X.geo.tray, X.trayBrown, at(s, dx + tx + (r() - 0.5) * 0.02, sy + 0.0065 + k * 0.0085, (r() - 0.5) * 0.02, (r() - 0.5) * 0.12), { near: MID, color: halal ? TRAY_HALAL : TRAY_COLOURS[k % 6 === 5 ? 1 : (k >> 2) % 2 ? 2 : 0] });
        }
      // stacked bowls and plates on top, a tub for cutlery
      for (let k = 0; k < 4; k++) S.add(X.geo.bowlStack, M.melamine[halal ? 1 : (k * 3) % 4], at(s, dx - 0.42 + k * 0.2, 1.36, 0.05 + (r() - 0.5) * 0.1), { near: MID });
      S.add(tub, X.tubWhite, at(s, dx + 0.4, 1.36, 0.04), { near: MID, color: halal ? '#bfe3c8' : '#ffffff' });
      for (let k = 0; k < 4; k++) S.add(G.plateGeo(), M.melamine[halal ? 1 : 3], at(s, dx + 0.36 + (r() - 0.5) * 0.02, 0.92 + k * 0.012, -0.12), { near: MID });
    }
  // ---- cleaner's trolleys: cleared bowls on top, trays and a bin bag below, cloth and spray
  for (const s of P.trolleys) {
    S.add(trolley.body, cartBlack, at(s), { shadow: true });
    S.add(trolley.wheels, M.rubber, at(s));
    for (let k = 0; k < 5; k++) S.add(X.geo.bowlStack, M.melamine[Math.floor(r() * 4)], at(s, -0.36 + k * 0.19 + (r() - 0.5) * 0.03, 0.92, (r() - 0.5) * 0.2, r() * 6), { near: MID });
    for (let k = 0; k < 6; k++) S.add(G.plateGeo(), M.melamine[(k >> 1) % 4], at(s, 0.3, 0.57 + k * 0.012, 0.02), { near: MID });
    for (let k = 0; k < 9; k++) S.add(X.geo.tray, X.trayBrown, at(s, -0.2, 0.2195 + k * 0.0085, 0, (r() - 0.5) * 0.1), { near: MID, color: TRAY_COLOURS[k % 4] });
    S.add(X.geo.clothFold, X.cloth, at(s, -0.25, 0.58, 0.05, 0.4), { near: MID, color: '#3f9a5a' });
    S.add(spray, X.plasticBlue, at(s, 0.42, 0.93, 0.17), { near: SMALL });
    S.add(X.geo.bucket, X.plasticRed, at(s, 0.3, 0.215, 0.02), { near: MID, color: '#8a8f94' });
  }
  for (const s of P.bins) {
    S.add(wheelie.body, binGreen, at(s), { shadow: true });
    S.add(wheelie.lid, binGreen, at(s), { color: '#d9e8dc' });
    S.add(wheelie.wheels, M.rubber, at(s));
    S.add(named('binLabel', signGeo(9, 0.3, 0.3)), signMat, at(s, 0, 0.78, 0.345), { near: MID });
  }
  for (const s of P.basins) {
    S.add(basin.steel, M.steelWet, at(s), { shadow: true });
    S.add(basin.taps, M.steel, at(s));
    S.add(named('washPlate', signGeo(8, 0.3, 0.3)), signMat, at(s, 0, 1.75, -0.21));
    S.add(a4, X.print, at(s, 0.45, 1.6, -0.21, 0, 0, 0, 0.9), { near: MID, cell: PRINT.wash });
    S.add(spray, X.tubWhite, at(s, 0, 0.88, -0.16), { near: SMALL, color: '#f4d6e0' }); // soap
  }
  for (const s of P.chairs) S.add(chair, chairMat, at(s), { shadow: true, color: ['#c7261e', '#1e5cb0', '#e9e6dc'][s.kind ?? 0] });
  for (const s of P.extinguishers) {
    S.add(ext, red, at(s, 0, 0.72, 0.08));
    S.add(extHose, M.rubber, at(s, 0, 0.72, 0.08), { near: MID });
    S.add(a4, X.print, at(s, 0, 1.42, 0.012, 0, 0, 0, 0.7), { near: MID, cell: PRINT.extinguisher });
  }
  for (const s of P.reels) {
    S.add(reelBox, red, at(s, 0, 1.25, 0));
    S.add(reelHose, hose, at(s, 0, 1.25, 0), { near: MID });
    S.add(a4, X.print, at(s, 0, 1.82, 0.012, 0, 0, 0, 0.9), { near: MID, cell: PRINT.hose });
  }
  for (const s of P.notices) S.add(a4, X.print, at(s, 0, 1.55, 0.012, 0, 0, (r() - 0.5) * 0.03, 1.3), { near: MID, cell: s.kind ?? PRINT.notice });

  // ---- what people have with them
  for (const s of P.loose) {
    const col = BAGS[Math.floor(r() * BAGS.length)];
    if (s.kind === 0) {
      // hooked over the table's rim by its crook, hanging down inside the stools
      S.add(brolly, fabric, at(s, 0, 0.7625 - 0.885, 0, Math.PI / 2, 0, 0.06), { near: MID, color: col });
    } else if (s.kind === 1) S.add(brollyShort, fabric, at(s, 0, 0.03, 0, 0, Math.PI / 2 - 0.05, 0), { near: MID, color: col });
    else if (s.kind === 2) S.add(tote, fabric, at(s, 0, 0, 0, 0, -0.12, 0), { near: MID, color: ['#e9e2cf', '#d98a2b', '#2b2f3a', '#b8cde0'][Math.floor(r() * 4)] });
    else if (s.kind === 3) S.add(pack, fabric, at(s, 0, 0, 0, 0, -0.15, 0), { near: MID, color: col });
    else S.add(shopper, fabric, at(s, 0, 0, 0, 0, -0.1, 0), { near: MID, color: ['#7a1f2b', '#1f4f8a', '#3d5a3a'][Math.floor(r() * 3)] });
  }
  void MX_STOOL_COLOURS;
}
