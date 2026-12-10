import * as THREE from 'three';
import { propScan } from './propScan';
import { addSignalHead, AMBER_END, FLASH_END, glslByGroup, GREEN_END, junctionOffset, resetSignalHeads, signalClock, SIGNAL_CYCLE, SIGNAL_GROUP_SHIFT, WALK_END } from './trafficSignals';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAVE_Y, type RoadLike } from './streetscape';
import { islandSpot, type KerbIsland } from './kerbIslands';
import { buildStdLamp } from './objects/stdLamp';
import { buildStreetSignPart, SSIGN } from './objects/streetSign';
import { buildPedHead, buildPushButton, buildVehicleHead } from './objects/signalKit';
import { pagoda2026LampOverride, pagoda2026SkipBox } from './pagoda2026';
import { buildHeritageLamp, buildLampDigit, HERITAGE_LAMP, HLAMP_NUMBER, lampNumberRadius } from './objects/heritageLamp';
import { addInstancedLods } from './objects/lod';
import { buildIslandBollard, buildSteelBollard } from './objects/groundKit';
import { heroObjectsEnabled } from './objects/switch';
import { buildSignAtlas, faceForSign, loadSignFonts, plateName, STREET_CN, streetNameFace, type AtlasCell, type FaceSpec } from './ltaSignFaces';

// Kerbside furniture at its surveyed LTA positions (LTA DataMall / data.gov.sg layers in
// public/data/open, see SOURCES.md): lamp posts, traffic signal poles and heads (with their
// real facing), traffic signs (face by LTA type code, mount by the survey's mount type),
// bollards, traffic controller boxes, convex mirrors, pedestrian railings, guardrails and
// covered linkways.
//
// The survey's kerb lines sit ~1 m (2-3 m on some roads) off our OSM-built carriageways, so every
// point is checked against the world as built: out of the carriageway, out of building outlines
// (five-foot ways included), a set distance behind the kerb. Moves and drops are counted.
//
// Everything is instanced (one InstancedMesh per part) or merged per 120 m cell.

type XZ = [number, number];

interface Layer<T> {
  items: T[];
}
type PointItem = [number, number, ...unknown[]];
interface LineItem {
  p: XZ[];
}
interface PolyItem {
  p: XZ[][];
}

export interface LtaFurnitureData {
  lamps: [number, number, string, string, number][];
  signals: [number, number, string, number][];
  signs: [number, number, string, number, string, string][];
  bollards: [number, number][];
  boxes: [number, number][];
  mirrors: [number, number, number][];
  railings: LineItem[];
  guardrails: LineItem[];
  linkways: PolyItem[];
}

/** Starts the downloads (~250 kB of JSON); call early so they overlap the rest of the build. */
export function loadLtaFurnitureData(): Promise<LtaFurnitureData | null> {
  const get = <T>(n: string) =>
    fetch(`/data/open/${n}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Layer<T>>) : null))
      .then((j) => (j ? j.items : []))
      .catch(() => [] as T[]);
  return Promise.all([
    get<LtaFurnitureData['lamps'][number]>('lamp_posts'),
    get<LtaFurnitureData['signals'][number]>('traffic_signals'),
    get<LtaFurnitureData['signs'][number]>('traffic_signs'),
    get<XZ>('bollards'),
    get<XZ>('control_boxes'),
    get<[number, number, number]>('convex_mirrors'),
    get<LineItem>('railings'),
    get<LineItem>('guardrails'),
    get<PolyItem>('covered_linkways'),
    // the street-name typeface must be in before the sign atlas is drawn (ltaSignFaces.ts)
    loadSignFonts(),
  ])
    .then(([lamps, signals, signs, bollards, boxes, mirrors, railings, guardrails, linkways]) => ({ lamps, signals, signs, bollards, boxes, mirrors, railings, guardrails, linkways }))
    .catch(() => null);
}

/** One pedestrian railing panel: its collision ring and its vertex range in a merged railing mesh. */
export interface LtaRailPanel {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ring: XZ[];
  mesh: THREE.Mesh;
  v0: number;
  v1: number;
}
/** Filled by buildLtaFurniture (src/game/props reads it to knock panels out). */
export const ltaRailPanels: LtaRailPanel[] = [];

export interface LtaFurnitureOpts {
  scene: THREE.Scene;
  data: LtaFurnitureData;
  /** English -> Chinese street names (public/data/open/street_names_zh.json); STREET_CN fills gaps */
  zh?: Map<string, string>;
  roads: RoadLike[];
  /** building outlines as drawn (OSM, five-foot ways included) */
  outlines: XZ[][];
  onCarriageway: (x: number, z: number) => boolean;
  /** collision footprints (ground floors, columns, tree trunks, shelters...) */
  insideSolid: (x: number, z: number, pad: number) => boolean;
  /** registers a collision footprint */
  addSolid: (ring: XZ[], src?: string) => void;
  /** axis-aligned colliders already in the world (bus shelters, bins, trunks) */
  colliders: { minX: number; maxX: number; minZ: number; maxZ: number }[];
  /** existing covered walkways (centre lines) that already stand where LTA maps a linkway */
  linkwaysBuilt?: XZ[][];
  radius: number;
  /** names of merged railing meshes already in the scene: surveyed railings are not doubled there */
  existingRailings?: string[];
  /** restored LTA kerb islands: surveyed signs, lamps and bollards on them stand on them */
  islands?: KerbIsland[];
  /** ground height a bollard stands on where it is not the footpath (a raised station plinth) */
  bollardY?: (x: number, z: number) => number | null;
}

interface LayerStat {
  placed: number;
  nudged: number;
  skipped: number;
  why: Record<string, number>;
}

export interface LtaFurnitureStats {
  [layer: string]: LayerStat | number;
}

// Lamp roads (LTA lamp roadCode prefix) that carry the Chinatown special poles: the Chinatown /
// Telok Ayer conservation streets and pedestrian malls. South Bridge Rd itself is an arterial and has
// the standard galvanised columns (LTA lists the special poles for the side streets only).
/** Heritage posts with twin heads (Pagoda St, Trengganu St). */
const TWIN_HERITAGE = new Set(['PAS10', 'TRS03']);
const HERITAGE_ROADS = new Set(['ZZZ38', 'PAS10', 'TRS03', 'SMS00', 'SAS01', 'TES12', 'MOS03', 'TES07', 'CLS09', 'ANS24', 'ANH00', 'AMS00', 'GEL00', 'BOS03']);
// Arterials get the taller 10 m columns
const MAIN_ROADS = new Set(['SOB02', 'EUS01', 'NEB00', 'UPS01', 'CRS01', 'MAX00', 'CES00', 'TAP11', 'NEI00', 'MUT02']);

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function colored(g: THREE.BufferGeometry, color: string, ao = 1, aoH = 0.6): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color);
  const pos = n.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = ao < 1 ? THREE.MathUtils.lerp(ao, 1, Math.min(1, Math.max(0, pos.getY(i) / aoH))) : 1;
    col[i * 3] = c.r * k;
    col[i * 3 + 1] = c.g * k;
    col[i * 3 + 2] = c.b * k;
  }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (n.attributes.uv) n.deleteAttribute('uv');
  return n;
}

const merge = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  g.computeBoundingSphere();
  return g;
};

/** cylinder between two points */
function tube(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seg = 8): THREE.BufferGeometry {
  const l = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, l, seg, 1);
  g.translate(0, l / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}

// ---- models (local frame: base at y=0, arm / facing along +z) -------------------------------

const GALV = '#a7acb0';
const GALV_DARK = '#868b90';

/**
 * LTA galvanised street lighting column: a round, tapered hot-dip galvanised shaft bolted to a flange plate (nut
 * covers on four holding-down bolts), a flush service door with a raised frame and a lock near the base, a
 * spigot collar where the outreach arm joins, and a slim LED lantern with a flat diffuser underneath.
 */
function stdLampGeometry(double: boolean): { body: THREE.BufferGeometry; lens: THREE.BufferGeometry } {
  const H = 9.6;
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, c: string, ao = 1, aoH = 0.6) => parts.push(colored(g, c, ao, aoH));
  const rAt = (y: number) => THREE.MathUtils.lerp(0.13, 0.065, Math.min(1, Math.max(0, y / (H - 0.8))));
  // flange plate and nut covers
  const plate = new THREE.BoxGeometry(0.42, 0.025, 0.42);
  plate.translate(0, 0.0125, 0);
  add(plate, GALV_DARK, 0.55, 0.05);
  for (const [x, z] of [[0.16, 0.16], [-0.16, 0.16], [0.16, -0.16], [-0.16, -0.16]]) {
    const nut = new THREE.CylinderGeometry(0.022, 0.026, 0.05, 6);
    nut.translate(x, 0.05, z);
    add(nut, GALV_DARK, 0.6, 0.08);
  }
  // shaft: one tapered, closed tube with a slightly wider weld collar at the foot
  const shaft = new THREE.CylinderGeometry(rAt(H - 0.8), rAt(0), H - 0.8, 20, 6, false);
  shaft.translate(0, (H - 0.8) / 2 + 0.025, 0);
  add(shaft, GALV, 0.7, 1.2);
  const foot = new THREE.CylinderGeometry(0.142, 0.15, 0.08, 20);
  foot.translate(0, 0.065, 0);
  add(foot, GALV_DARK);
  // service door, facing away from the road: raised frame, inset panel, lock
  const dy = 0.85, dh = 0.46, dw = 0.11, rr = rAt(dy);
  const frame = new THREE.BoxGeometry(dw + 0.03, dh + 0.03, 0.012);
  frame.translate(0, dy, -rr - 0.002);
  add(frame, GALV_DARK);
  const panel = new THREE.BoxGeometry(dw, dh, 0.01);
  panel.translate(0, dy, -rr - 0.007);
  add(panel, GALV);
  const lock = new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10);
  lock.rotateX(Math.PI / 2);
  lock.translate(0, dy + dh * 0.32, -rr - 0.016);
  add(lock, '#3c3f42');
  // spigot collar at the top of the shaft
  const collar = new THREE.CylinderGeometry(0.078, 0.078, 0.22, 20);
  collar.translate(0, H - 0.8, 0);
  add(collar, GALV_DARK);
  const lens: THREE.BufferGeometry[] = [];
  // lantern plan: a rounded taper, wide at the front, narrowing into the spigot entry (local z = along the arm)
  const sh = new THREE.Shape();
  const L = 0.78, wf = 0.17, wb = 0.075;
  sh.moveTo(-wb, 0);
  sh.lineTo(wb, 0);
  sh.bezierCurveTo(wf, L * 0.35, wf + 0.01, L * 0.8, wf * 0.75, L);
  sh.quadraticCurveTo(0, L + 0.06, -wf * 0.75, L);
  sh.bezierCurveTo(-wf - 0.01, L * 0.8, -wf, L * 0.35, -wb, 0);
  for (const s of double ? [1, -1] : [1]) {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, H - 0.95, 0),
      new THREE.Vector3(0, H - 0.1, 0),
      new THREE.Vector3(0, H + 0.12, s * 0.35),
      new THREE.Vector3(0, H + 0.2, s * 1.45)
    );
    add(new THREE.TubeGeometry(curve, 24, 0.045, 12, false), GALV);
    // housing: extruded plan with rounded edges; flat underside, crown on top
    const body = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 3, curveSegments: 10 });
    body.rotateX(Math.PI / 2); // plan (x, y) -> (x, z); depth goes down
    if (s < 0) body.rotateY(Math.PI);
    const tilt = new THREE.Matrix4().makeRotationX(s * -0.09);
    body.applyMatrix4(tilt);
    body.translate(0, H + 0.27, s * 1.4);
    add(body, '#8a8f94');
    // flat LED diffuser panel in the underside
    const pl = new THREE.Shape();
    pl.moveTo(-0.06, 0.2);
    pl.lineTo(0.06, 0.2);
    pl.bezierCurveTo(0.13, 0.35, 0.135, 0.6, 0.1, 0.72);
    pl.quadraticCurveTo(0, 0.76, -0.1, 0.72);
    pl.bezierCurveTo(-0.135, 0.6, -0.13, 0.35, -0.06, 0.2);
    const l = new THREE.ShapeGeometry(pl, 8);
    l.rotateX(Math.PI / 2); // face down
    if (s < 0) l.rotateY(Math.PI);
    l.applyMatrix4(tilt);
    l.translate(0, H + 0.27 - 0.087, s * 1.4);
    lens.push(l);
  }
  return { body: merge(parts), lens: merge(lens) };
}

/** Heritage lantern head position on its post (the model itself is objects/heritageLamp.ts). */
export const HERITAGE_LANTERN = { reach: HERITAGE_LAMP.reach, y: HERITAGE_LAMP.lanternY };

/** unit pole: radius 1, height 1, base at the origin (scaled per instance) */
function unitPole(c = GALV): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, 16, 1);
  g.translate(0, 0.5, 0);
  return colored(g, c);
}

/** 3-aspect vehicle signal head (black housing, hooded aspects), centre at origin, facing +z */
function vehicleHeadGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const box = new THREE.BoxGeometry(0.3, 0.92, 0.2);
  parts.push(colored(box, '#141516'));
  for (const y of [0.3, 0, -0.3]) {
    const hood = new THREE.CylinderGeometry(0.125, 0.125, 0.2, 8, 1, true, Math.PI / 2, Math.PI);
    hood.rotateX(Math.PI / 2);
    hood.translate(0, y, 0.2);
    parts.push(colored(hood, '#101112'));
  }
  // mounting bracket to the pole behind
  const br = new THREE.BoxGeometry(0.06, 0.5, 0.2);
  br.translate(0, 0, -0.18);
  parts.push(colored(br, '#2a2c2e'));
  return merge(parts);
}

/** pedestrian signal head: black box, two square aspects with short top visors */
function pedHeadGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colored(new THREE.BoxGeometry(0.34, 0.62, 0.18), '#141516'));
  for (const y of [0.15, -0.15]) {
    const v = new THREE.BoxGeometry(0.3, 0.015, 0.12);
    v.translate(0, y + 0.14, 0.15);
    parts.push(colored(v, '#101112'));
  }
  const br = new THREE.BoxGeometry(0.06, 0.4, 0.16);
  br.translate(0, 0, -0.16);
  parts.push(colored(br, '#2a2c2e'));
  return merge(parts);
}

/** steel kerb bollard (as streetFurniture's, fewer triangles): post, domed top, reflective band */
function lowBollardGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const post = new THREE.CylinderGeometry(0.075, 0.08, 0.85, 10, 1, true);
  post.translate(0, 0.425, 0);
  parts.push(colored(post, '#8e9398', 0.6, 0.5));
  const top = new THREE.SphereGeometry(0.075, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  top.translate(0, 0.85, 0);
  parts.push(colored(top, '#9aa0a5'));
  const band = new THREE.CylinderGeometry(0.078, 0.078, 0.06, 10, 1, true);
  band.translate(0, 0.72, 0);
  parts.push(colored(band, '#d7dadc'));
  return merge(parts);
}

/**
 * Flexible delineator post on a traffic island's nose (Street View, Craig Rd / Kadayanallur St /
 * Smith St): a slim round post about 1 m high in yellow and black reflective bands on a black base.
 */
function islandPostGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.CylinderGeometry(0.1, 0.11, 0.05, 12);
  base.translate(0, 0.025, 0);
  parts.push(colored(base, '#1a1a1a'));
  const H = 0.95, n = 6;
  for (let i = 0; i < n; i++) {
    const g = new THREE.CylinderGeometry(0.04, 0.042, H / n, 10, 1, true);
    g.translate(0, 0.05 + (i + 0.5) * (H / n), 0);
    parts.push(colored(g, i % 2 ? '#141414' : '#e8b40c'));
  }
  const cap = new THREE.SphereGeometry(0.04, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.translate(0, 0.05 + H, 0);
  parts.push(colored(cap, '#141414'));
  return merge(parts);
}

/** Belisha beacon post: black and white bands */
function beaconPoleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const H = 2.7, n = 9;
  for (let i = 0; i < n; i++) {
    const g = new THREE.CylinderGeometry(0.05, 0.05, H / n, 10, 1, true);
    g.translate(0, (i + 0.5) * (H / n), 0);
    parts.push(colored(g, i % 2 ? '#eeeeea' : '#121212'));
  }
  const cap = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10);
  cap.translate(0, H + 0.03, 0);
  parts.push(colored(cap, '#121212'));
  return merge(parts);
}

/** traffic controller cabinet: light grey steel on a concrete plinth, door facing +z */
function controlBoxGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const plinth = new THREE.BoxGeometry(0.98, 0.12, 0.55);
  plinth.translate(0, 0.06, 0);
  parts.push(colored(plinth, '#9b9890'));
  const body = new THREE.BoxGeometry(0.9, 1.3, 0.46);
  body.translate(0, 0.12 + 0.65, 0);
  parts.push(colored(body, '#c9cbc6', 0.75, 0.9));
  const roof = new THREE.BoxGeometry(0.96, 0.05, 0.52);
  roof.translate(0, 1.445, 0);
  parts.push(colored(roof, '#b9bbb6'));
  // door seam and handle on the front
  const seam = new THREE.BoxGeometry(0.012, 1.18, 0.01);
  seam.translate(0, 0.78, 0.232);
  parts.push(colored(seam, '#8a8c88'));
  const handle = new THREE.BoxGeometry(0.04, 0.16, 0.03);
  handle.translate(0.1, 0.95, 0.245);
  parts.push(colored(handle, '#5d5f5c'));
  const vent = new THREE.BoxGeometry(0.5, 0.08, 0.01);
  vent.translate(0, 1.25, 0.232);
  parts.push(colored(vent, '#a3a5a0'));
  return merge(parts);
}

/** convex traffic mirror: post, orange-rimmed round mirror tilted slightly down, facing +z */
function mirrorGeometry(): { frame: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [];
  const pole = new THREE.CylinderGeometry(0.038, 0.038, 2.9, 8);
  pole.translate(0, 1.45, 0);
  parts.push(colored(pole, GALV));
  const rim = new THREE.TorusGeometry(0.4, 0.04, 6, 24);
  rim.rotateX(-0.15);
  rim.translate(0, 2.75, 0.1);
  parts.push(colored(rim, '#e2561b'));
  const back = new THREE.SphereGeometry(0.42, 16, 6, 0, Math.PI * 2, 0, 0.5);
  back.rotateX(-Math.PI / 2 - 0.15);
  back.translate(0, 2.75, 0.24);
  parts.push(colored(back, '#e2561b'));
  const glass = new THREE.SphereGeometry(0.6, 18, 8, 0, Math.PI * 2, 0, 0.72);
  glass.translate(0, -0.6 * Math.cos(0.72), 0);
  glass.rotateX(Math.PI / 2 - 0.15);
  glass.translate(0, 2.75, 0.1);
  return { frame: merge(parts), glass };
}

// ---- spatial helpers ------------------------------------------------------------------------

class SegGrid {
  cell = 20;
  map = new Map<number, number[]>();
  segs: { ax: number; az: number; bx: number; bz: number; ref: number }[] = [];
  key(cx: number, cz: number) {
    return (cx + 4096) * 8192 + (cz + 4096);
  }
  add(ax: number, az: number, bx: number, bz: number, ref: number) {
    const id = this.segs.length;
    this.segs.push({ ax, az, bx, bz, ref });
    const x0 = Math.floor(Math.min(ax, bx) / this.cell), x1 = Math.floor(Math.max(ax, bx) / this.cell);
    const z0 = Math.floor(Math.min(az, bz) / this.cell), z1 = Math.floor(Math.max(az, bz) / this.cell);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const k = this.key(cx, cz);
        let a = this.map.get(k);
        if (!a) this.map.set(k, (a = []));
        a.push(id);
      }
  }
  /** visits segments near (x,z) within r */
  near(x: number, z: number, r: number, fn: (s: SegGrid['segs'][number], d: number, t: number) => void) {
    const seen = new Set<number>();
    const x0 = Math.floor((x - r) / this.cell), x1 = Math.floor((x + r) / this.cell);
    const z0 = Math.floor((z - r) / this.cell), z1 = Math.floor((z + r) / this.cell);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const a = this.map.get(this.key(cx, cz));
        if (!a) continue;
        for (const id of a) {
          if (seen.has(id)) continue;
          seen.add(id);
          const s = this.segs[id];
          const dx = s.bx - s.ax, dz = s.bz - s.az;
          const L2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L2));
          const d = Math.hypot(s.ax + dx * t - x, s.az + dz * t - z);
          if (d <= r) fn(s, d, t);
        }
      }
  }
}

class RingGrid {
  cell = 16;
  map = new Map<number, number[]>();
  rings: { p: XZ[]; minX: number; maxX: number; minZ: number; maxZ: number; stamp: number }[] = [];
  stamp = 0;
  key(cx: number, cz: number) {
    return (cx + 4096) * 8192 + (cz + 4096);
  }
  add(p: XZ[]) {
    if (p.length < 3) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of p) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const id = this.rings.length;
    this.rings.push({ p, minX, maxX, minZ, maxZ, stamp: 0 });
    for (let cx = Math.floor(minX / this.cell); cx <= Math.floor(maxX / this.cell); cx++)
      for (let cz = Math.floor(minZ / this.cell); cz <= Math.floor(maxZ / this.cell); cz++) {
        const k = this.key(cx, cz);
        let a = this.map.get(k);
        if (!a) this.map.set(k, (a = []));
        a.push(id);
      }
  }
  inside(x: number, z: number, pad: number): boolean {
    const st = ++this.stamp;
    for (let cx = Math.floor((x - pad) / this.cell); cx <= Math.floor((x + pad) / this.cell); cx++)
      for (let cz = Math.floor((z - pad) / this.cell); cz <= Math.floor((z + pad) / this.cell); cz++) {
        const a = this.map.get(this.key(cx, cz));
        if (!a) continue;
        for (const id of a) {
          const b = this.rings[id];
          if (b.stamp === st) continue;
          b.stamp = st;
          if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) continue;
          const r = b.p;
          let ins = false;
          for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
            const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
            if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
            if (pad > 0) {
              const dx = xj - xi, dz = zj - zi;
              const t = Math.max(0, Math.min(1, ((x - xi) * dx + (z - zi) * dz) / (dx * dx + dz * dz || 1)));
              if ((xi + t * dx - x) ** 2 + (zi + t * dz - z) ** 2 < pad * pad) return true;
            }
          }
          if (ins) return true;
        }
      }
    return false;
  }
}

const ANG = 32;
const DIRS: XZ[] = Array.from({ length: ANG }, (_, i) => [Math.cos((i / ANG) * Math.PI * 2), Math.sin((i / ANG) * Math.PI * 2)]);

/** appends oriented boxes (non-indexed, flat normals, vertex colours) straight into arrays */
class BoxBatch {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  private c = new THREE.Color();
  /** box centred at (x,y,z), size w (local x) h (y) d (local z), turned by yaw; caps: top/bottom faces */
  box(x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, color: string, caps = true, shade = 1) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    this.c.set(color);
    const r = this.c.r, g = this.c.g, b = this.c.b;
    const hw = w / 2, hh = h / 2, hd = d / 2;
    // local -> world: x' = x*cs + z*sn, z' = -x*sn + z*cs
    const P = (lx: number, ly: number, lz: number): [number, number, number] => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const N = (lx: number, ly: number, lz: number): [number, number, number] => [lx * cs + lz * sn, ly, -lx * sn + lz * cs];
    const quad = (a: number[], bq: number[], cq: number[], dq: number[], n: [number, number, number], k: number) => {
      for (const p of [a, bq, cq, a, cq, dq]) {
        this.pos.push(p[0], p[1], p[2]);
        this.nor.push(n[0], n[1], n[2]);
        this.col.push(r * k, g * k, b * k);
      }
    };
    const bottomK = shade;
    // +x, -x, +z, -z sides (counter-clockwise seen from outside)
    quad(P(hw, -hh, hd), P(hw, -hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), N(1, 0, 0), 1);
    quad(P(-hw, -hh, -hd), P(-hw, -hh, hd), P(-hw, hh, hd), P(-hw, hh, -hd), N(-1, 0, 0), 1);
    quad(P(-hw, -hh, hd), P(hw, -hh, hd), P(hw, hh, hd), P(-hw, hh, hd), N(0, 0, 1), 1);
    quad(P(hw, -hh, -hd), P(-hw, -hh, -hd), P(-hw, hh, -hd), P(hw, hh, -hd), N(0, 0, -1), 1);
    if (caps) {
      quad(P(-hw, hh, hd), P(hw, hh, hd), P(hw, hh, -hd), P(-hw, hh, -hd), N(0, 1, 0), 1);
      quad(P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), P(-hw, -hh, hd), N(0, -1, 0), bottomK);
    }
  }
  /** vertical bar of triangular section (6 triangles), radius r, from y0 up by h */
  bar(x: number, y0: number, z: number, r: number, h: number, color: string) {
    this.c.set(color);
    const cr = this.c.r, cg = this.c.g, cb = this.c.b;
    const a = [0, 2.0944, 4.1888];
    for (let i = 0; i < 3; i++) {
      const a0 = a[i], a1 = a[(i + 1) % 3], am = a0 + 1.0472;
      const x0 = x + Math.cos(a0) * r, z0 = z + Math.sin(a0) * r, x1 = x + Math.cos(a1) * r, z1 = z + Math.sin(a1) * r;
      const nx = Math.cos(am), nz = Math.sin(am);
      for (const [px, py, pz] of [[x0, y0, z0], [x1, y0, z1], [x1, y0 + h, z1], [x0, y0, z0], [x1, y0 + h, z1], [x0, y0 + h, z0]]) {
        this.pos.push(px, py, pz);
        this.nor.push(nx, 0, nz);
        this.col.push(cr, cg, cb);
      }
    }
  }
  /** appends a finished geometry (already in world space, with colour) */
  geo(g: THREE.BufferGeometry) {
    const n = g.index ? g.toNonIndexed() : g;
    const p = n.attributes.position.array, nn = n.attributes.normal.array, c = n.attributes.color.array;
    for (let i = 0; i < p.length; i++) {
      this.pos.push(p[i]);
      this.nor.push(nn[i]);
      this.col.push(c[i]);
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    // The build's number arrays (8 bytes a value) are copied into the attributes above. The batch
    // itself outlives the build (closures that stay on the meshes keep the builder's scope alive), so
    // let go of them here.
    this.pos = [];
    this.nor = [];
    this.col = [];
    return g;
  }
}

// ---- the build ------------------------------------------------------------------------------

/** Street lamp heads (world x, z, height, warm heritage lantern or white LED): the night light field (worldAO.ts) draws their pools. */
export const lampLights: { x: number; z: number; h: number; warm: boolean }[] = [];

export function buildLtaFurniture(o: LtaFurnitureOpts): LtaFurnitureStats {
  lampLights.length = 0;
  const { scene, data, onCarriageway: onC } = o;
  const R2 = o.radius * o.radius;
  const inDisc = (x: number, z: number) => x * x + z * z <= R2;

  const times: Record<string, number> = {};
  let tl = performance.now();
  const lap = (n: string) => {
    const t = performance.now();
    times[n] = Math.round(t - tl);
    tl = t;
  };
  const outlines = new RingGrid();
  for (const r of o.outlines) outlines.add(r);
  const inOutline = (x: number, z: number, pad: number) => outlines.inside(x, z, pad);

  const roadGrid = new SegGrid();
  o.roads.forEach((r, ri) => {
    for (let i = 0; i < r.p.length - 1; i++) roadGrid.add(r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], ri);
  });

  const stat = (): LayerStat => ({ placed: 0, nudged: 0, skipped: 0, why: {} });
  const stats: Record<string, LayerStat> = {};
  const S = (layer: string) => (stats[layer] ||= stat());
  const skip = (layer: string, why: string) => {
    const s = S(layer);
    s.skipped++;
    s.why[why] = (s.why[why] || 0) + 1;
    return null;
  };

  /** nearest carriageway point from an off-carriageway point: distance and unit direction */
  const kerbProbe = (x: number, z: number, maxR: number): { d: number; ux: number; uz: number } | null => {
    for (let r = 0.2; r <= maxR + 1e-6; r += 0.2) {
      for (const [ux, uz] of DIRS) {
        if (onC(x + ux * r, z + uz * r)) {
          let lo = r - 0.2, hi = r;
          for (let k = 0; k < 4; k++) {
            const m = (lo + hi) / 2;
            if (onC(x + ux * m, z + uz * m)) hi = m;
            else lo = m;
          }
          return { d: hi, ux, uz };
        }
      }
    }
    return null;
  };
  /** nearest off-carriageway point from a carriageway point */
  const exitProbe = (x: number, z: number, maxR: number): { d: number; ux: number; uz: number } | null => {
    for (let r = 0.2; r <= maxR + 1e-6; r += 0.2) {
      for (const [ux, uz] of DIRS) {
        if (!onC(x + ux * r, z + uz * r)) {
          let lo = r - 0.2, hi = r;
          for (let k = 0; k < 4; k++) {
            const m = (lo + hi) / 2;
            if (!onC(x + ux * m, z + uz * m)) hi = m;
            else lo = m;
          }
          return { d: hi, ux, uz };
        }
      }
    }
    return null;
  };
  const colGrid = new Map<number, typeof o.colliders>();
  const CG = 8;
  for (const c of o.colliders) {
    for (let cx = Math.floor((c.minX - 1) / CG); cx <= Math.floor((c.maxX + 1) / CG); cx++)
      for (let cz = Math.floor((c.minZ - 1) / CG); cz <= Math.floor((c.maxZ + 1) / CG); cz++) {
        const k = (cx + 4096) * 8192 + cz + 4096;
        let a = colGrid.get(k);
        if (!a) colGrid.set(k, (a = []));
        a.push(c);
      }
  }
  const hitsCollider = (x: number, z: number, r: number) => {
    const a = colGrid.get((Math.floor(x / CG) + 4096) * 8192 + Math.floor(z / CG) + 4096);
    if (a) for (const c of a) if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) return true;
    return false;
  };

  interface Snap {
    x: number;
    z: number;
    moved: number;
    /** unit direction towards the nearest carriageway (0,0 when none within 6 m) */
    ux: number;
    uz: number;
    /** distance to the carriageway edge (Infinity when none within 6 m) */
    dc: number;
  }
  /**
   * Puts a pole-like item on the footpath as built: out of the carriageway (within maxMove),
   * at least `setback` behind the kerb, out of building outlines by `clear`, off existing
   * colliders. Returns null (with the reason counted) when there is no such spot nearby.
   */
  const snap = (layer: string, x0: number, z0: number, setback: number, clear: number, maxMove = 4.5, solidsToo = false): Snap | null => {
    let x = x0, z = z0;
    if (onC(x, z)) {
      const e = exitProbe(x, z, maxMove);
      if (!e) return skip(layer, 'in carriageway');
      x += e.ux * (e.d + setback);
      z += e.uz * (e.d + setback);
      if (onC(x, z)) return skip(layer, 'in carriageway');
    }
    let k = kerbProbe(x, z, 6);
    if (k && k.d < setback) {
      x -= k.ux * (setback - k.d);
      z -= k.uz * (setback - k.d);
      if (onC(x, z)) return skip(layer, 'kerb too narrow');
      k = { d: setback, ux: k.ux, uz: k.uz };
    }
    const blocked = (px: number, pz: number) => inOutline(px, pz, clear) || (solidsToo && o.insideSolid(px, pz, clear * 0.5));
    if (blocked(x, z)) {
      let ok = false;
      if (k) {
        // back to the kerb line, then out by the setback (shrinking it on narrow footpaths)
        const kx = x + k.ux * k.d, kz = z + k.uz * k.d;
        for (const s of [setback, setback * 0.75, Math.max(0.3, setback * 0.5)]) {
          const px = kx - k.ux * s, pz = kz - k.uz * s;
          if (!blocked(px, pz) && !onC(px, pz)) {
            x = px;
            z = pz;
            ok = true;
            break;
          }
        }
      } else {
        // pedestrian malls / plazas: nearest free spot within 2.5 m
        for (let r = 0.25; r <= 2.5 && !ok; r += 0.25)
          for (const [ux, uz] of DIRS) {
            const px = x + ux * r, pz = z + uz * r;
            if (!blocked(px, pz) && !onC(px, pz)) {
              x = px;
              z = pz;
              ok = true;
              break;
            }
          }
      }
      if (!ok) return skip(layer, 'no footpath');
      k = kerbProbe(x, z, 6);
    }
    if (Math.hypot(x - x0, z - z0) > maxMove + setback + 0.5) return skip(layer, 'too far');
    return { x, z, moved: Math.hypot(x - x0, z - z0), ux: k?.ux ?? 0, uz: k?.uz ?? 0, dc: k?.d ?? Infinity };
  };
  /** slide along the kerb off existing colliders (bus shelters, bins, trunks); false when stuck */
  const clearOf = (s: Snap, r: number): boolean => {
    if (!hitsCollider(s.x, s.z, r)) return true;
    const tx = -s.uz, tz = s.ux;
    for (const d of [0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
      const px = s.x + tx * d, pz = s.z + tz * d;
      if (!hitsCollider(px, pz, r) && !onC(px, pz) && !inOutline(px, pz, 0.15)) {
        s.x = px;
        s.z = pz;
        s.moved += Math.abs(d);
        return true;
      }
    }
    return false;
  };
  const yawTo = (ux: number, uz: number) => Math.atan2(ux, uz);
  /** compass bearing (deg, the way a face looks) -> yaw for a +z-facing model */
  const yawOfBearing = (b: number) => (-b * Math.PI) / 180;

  /** direction towards the nearest road centre line (for lamps away from any carriageway) */
  const towardRoad = (x: number, z: number): XZ | null => {
    let best = 30, bx = 0, bz = 0;
    roadGrid.near(x, z, 30, (s, d, t) => {
      if (d < best && d > 0.3) {
        best = d;
        bx = s.ax + (s.bx - s.ax) * t - x;
        bz = s.az + (s.bz - s.az) * t - z;
      }
    });
    if (best >= 30) return null;
    const l = Math.hypot(bx, bz) || 1;
    return [bx / l, bz / l];
  };

  // colliders are registered at the end: each registration rebuilds the world's footprint grid
  // on its next query, and the bollard pass queries it
  const solids: [XZ[], string][] = [];
  const addSolid = (r: XZ[], src = 'lta') => solids.push([r, src]);
  const solidSquare = (x: number, z: number, h: number, src: string) =>
    addSolid([
      [x - h, z - h],
      [x + h, z - h],
      [x + h, z + h],
      [x - h, z + h],
    ], src);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const mat = (x: number, y: number, z: number, yaw: number, sx = 1, sy = 1, sz = 1, pitch = 0) =>
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(pitch, yaw, 0, 'YXZ')), sc.set(sx, sy, sz)).clone();

  const meshes: THREE.Object3D[] = [];
  // placed positions by kind (for the top-down QA plots: window.__ltaFurnDbg)
  const dbg: Record<string, [number, number, number?][]> = {};
  const rec = (k: string, x: number, z: number, yaw?: number) => (dbg[k] ||= []).push([x, z, yaw]);
  const addInst = (name: string, g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], shadow = true) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = shadow;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    im.name = name;
    scene.add(im);
    meshes.push(im);
    return im;
  };

  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 });
  // (control boxes and cabinets: scanned paint, kick scuffs, worn edges, splash dirt and the stickers and torn
  // notices every one of them carries in the dated photos)
  const paintMatte = propScan(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.2 }), 'paint', { detail: 0.5, bump: 0.4, dirt: 0.9, wear: 0.8, stickers: 0.3 });
  const darkHousing = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide });

  // night switching for lantern glass (lit only after dark, as the real lamps are)
  const isNight = () => (window as unknown as { __zb?: { timeOfDay?: string } }).__zb?.timeOfDay === 'night';

  lap('setup');
  // ================================ LAMP POSTS ================================================
  interface LampPlaced {
    x: number;
    z: number;
    yaw: number;
    heritage: boolean;
  }
  const lamps: LampPlaced[] = [];
  {
    const L = 'lamp_posts';
    const std: THREE.Matrix4[] = [], dbl: THREE.Matrix4[] = [], her: THREE.Matrix4[] = [], her2: THREE.Matrix4[] = [];
    // the post number stencilled on each heritage column (LTA lamp number): one decal per figure
    const digits: THREE.Matrix4[][] = Array.from({ length: 10 }, () => []);
    for (const [x0, z0, lampNo, code] of data.lamps) {
      if (!inDisc(x0, z0)) continue;
      const pre = String(code).slice(0, 5);
      const heritage = HERITAGE_ROADS.has(pre);
      const isl = islandSpot(o.islands ?? [], x0, z0, 0.35);
      let s = isl ? { x: isl[0], z: isl[1], moved: Math.hypot(isl[0] - x0, isl[1] - z0), ux: 0, uz: 0, dc: Infinity } : snap(L, x0, z0, heritage ? 0.7 : 0.8, 0.3);
      if (!s) continue;
      // a post the dated photo dressing re-places and re-sizes (pagoda2026.ts)
      const ov = pagoda2026LampOverride(String(lampNo ?? ''), String(code));
      if (ov) s = { ...s, x: ov.x, z: ov.z };
      if (!isl && !clearOf(s, 0.2)) {
        skip(L, 'blocked');
        continue;
      }
      let dir: XZ | null = s.dc < 6 ? [s.ux, s.uz] : towardRoad(s.x, s.z);
      if (!dir) dir = [1, 0];
      const yaw = yawTo(dir[0], dir[1]);
      // median columns: carriageway on both sides -> twin arms
      let twin = heritage && TWIN_HERITAGE.has(pre);
      if (!heritage && s.dc < 4) {
        for (let r = 0.4; r < 5 && !twin; r += 0.3) if (onC(s.x - dir[0] * r, s.z - dir[1] * r)) twin = true;
      }
      const scale = heritage ? 1 : MAIN_ROADS.has(pre) ? 1.0 : 0.82;
      const mm = ov ? mat(s.x, PAVE_Y, s.z, yaw, ov.scale[0], ov.scale[1], ov.scale[2]) : mat(s.x, PAVE_Y, s.z, yaw, scale, scale, scale);
      (heritage ? (twin ? her2 : her) : twin ? dbl : std).push(mm);
      if (heritage) {
        const figs = String(lampNo ?? '').replace(/\D/g, '').slice(0, 3);
        const step = (HLAMP_NUMBER.w * 0.92) / lampNumberRadius();
        for (let i = 0; i < figs.length; i++) digits[+figs[i]].push(mat(s.x, PAVE_Y, s.z, yaw + (i - (figs.length - 1) / 2) * step, 1, 1, 1));
      }
      lamps.push({ x: s.x, z: s.z, yaw, heritage });
      {
        const reach = (heritage ? HERITAGE_LANTERN.reach : 1.85) * (ov ? ov.scale[2] : scale), h = (heritage ? HERITAGE_LANTERN.y : 9.7) * (ov ? ov.scale[1] : scale);
        const sx = Math.sin(yaw), sz = Math.cos(yaw);
        lampLights.push({ x: s.x + sx * reach, z: s.z + sz * reach, h, warm: heritage });
        if (twin) lampLights.push({ x: s.x - sx * reach, z: s.z - sz * reach, h, warm: heritage });
      }
      rec('lamp', s.x, s.z, yaw);
      solidSquare(s.x, s.z, 0.15, 'lta:lamp');
      S(L).placed++;
      if (s.moved > 0.05) S(L).nudged++;
    }
    const lensMat = new THREE.MeshStandardMaterial({ color: '#dfe3e6', emissive: '#fff3d6', emissiveIntensity: 0, roughness: 0.25 });
    const s1 = stdLampGeometry(false), s2 = stdLampGeometry(true);
    // columns at three levels of detail (objects/stdLamp.ts); the street level keeps the old mesh names
    s1.body.dispose();
    s2.body.dispose();
    const stdName = (base: string) => (_p: string, lod: number) => base + (lod === 1 ? '' : 'L' + lod);
    meshes.push(...addInstancedLods({ scene, obj: buildStdLamp({ twin: false }), matrices: std, name: stdName('ltaLampStd') }));
    meshes.push(...addInstancedLods({ scene, obj: buildStdLamp({ twin: true }), matrices: dbl, name: stdName('ltaLampTwin') }));
    const lensA = addInst('ltaLampLens', s1.lens, lensMat, std, false);
    addInst('ltaLampLensTwin', s2.lens, lensMat, dbl, false);
    // Heritage posts: three levels of detail (objects/heritageLamp.ts). The mid level keeps the old mesh
    // names (ltaLampHeritage, ltaLampGlass) that the prop system looks up; the others add L0 / L2.
    const hl = buildHeritageLamp({ twin: false }), hl2 = buildHeritageLamp({ twin: true });
    const nightHook = () => {
      const n = isNight();
      lensMat.emissiveIntensity = n ? 3.2 : 0;
      hl.setNight(n);
    };
    const LEGACY: Record<string, string> = { hlampTop: 'ltaLampHeritage', hlampBase: 'ltaLampHeritageBase', hlampGlass: 'ltaLampGlass', hlampBulb: 'ltaLampBulb' };
    const lodName = (twin: boolean) => (part: string, lod: number) => LEGACY[part] + (twin ? 'Twin' : '') + (lod === 1 ? '' : 'L' + lod);
    meshes.push(...addInstancedLods({ scene, obj: hl, matrices: her, name: lodName(false), onBeforeRender: nightHook }));
    meshes.push(...addInstancedLods({ scene, obj: hl2, matrices: her2, name: lodName(true), onBeforeRender: nightHook }));
    digits.forEach((list, d) => meshes.push(...addInstancedLods({ scene, obj: buildLampDigit(d), matrices: list, name: (_p, lod) => 'ltaLampNo' + d + (lod === 1 ? '' : 'L' + lod) })));
    if (lensA) lensA.onBeforeRender = nightHook;
  }

  lap('lamps');
  // ================================ TRAFFIC SIGNALS ===========================================
  type Aspect = 'veh' | 'ped' | 'over' | 'beacon';
  const aspectKind = (t: string): Aspect =>
    /beacon/i.test(t) ? 'beacon' : /over|ovel/i.test(t) ? 'over' : /pedestrian|green man|count ?down/i.test(t) ? 'ped' : 'veh';
  interface SigPole {
    x: number;
    z: number;
    heads: { kind: Aspect; b: number; type: string }[];
  }
  const sigPoles: SigPole[] = [];
  {
    const raw = data.signals.filter(([x, z]) => inDisc(x, z));
    // one post per cluster of aspects (aspects sharing a post are surveyed within ~0.7 m)
    const used = new Array(raw.length).fill(false);
    for (let i = 0; i < raw.length; i++) {
      if (used[i]) continue;
      const ki = aspectKind(raw[i][2]);
      const group = [i];
      used[i] = true;
      for (let j = i + 1; j < raw.length; j++) {
        if (used[j]) continue;
        const kj = aspectKind(raw[j][2]);
        if ((ki === 'beacon') !== (kj === 'beacon')) continue;
        if (Math.hypot(raw[j][0] - raw[i][0], raw[j][1] - raw[i][1]) < 0.8) {
          group.push(j);
          used[j] = true;
        }
      }
      const x = group.reduce((a, k) => a + raw[k][0], 0) / group.length;
      const z = group.reduce((a, k) => a + raw[k][1], 0) / group.length;
      sigPoles.push({ x, z, heads: group.map((k) => ({ kind: aspectKind(raw[k][2]), b: raw[k][3], type: raw[k][2] })) });
    }
  }
  const signalPolesPlaced: { x: number; z: number }[] = [];
  const poleM: THREE.Matrix4[] = [];
  // Chinatown sign posts: dark olive-brown (owner's photo, Upp Cross St); clamps on a black heritage lamp post are black
  const poleCt: THREE.Matrix4[] = [], poleBlk: THREE.Matrix4[] = [];
  {
    const L = 'traffic_signals';
    const btnM: THREE.Matrix4[] = [];
    const vehM: THREE.Matrix4[] = [], pedM: THREE.Matrix4[] = [], beaconM: THREE.Matrix4[] = [], globeM: THREE.Matrix4[] = [];
    // lens instances: matrix + (aspect, phase group, cycle offset, atlas cell)
    const lensM: THREE.Matrix4[] = [];
    const lensA: number[] = [];
    const headWorld: { x: number; z: number; b: number; lensStart: number; lensCount: number; ped: boolean }[] = [];
    const R_POLE = 0.057;
    resetSignalHeads();
    for (const p of sigPoles) {
      const hasOver = p.heads.some((h) => h.kind === 'over');
      const beacon = p.heads.every((h) => h.kind === 'beacon');
      // overhead masts: the survey point may be the head over the road; the post goes to the kerb
      const s = snap(L, p.x, p.z, beacon ? 0.45 : hasOver ? 0.7 : 0.55, 0.2, hasOver ? 8 : 4.5);
      if (!s) {
        S(L).skipped += p.heads.length - 1;
        continue;
      }
      if (!clearOf(s, 0.15)) {
        skip(L, 'blocked');
        S(L).skipped += p.heads.length - 1;
        continue;
      }
      S(L).placed += p.heads.length;
      if (s.moved > 0.05) S(L).nudged += p.heads.length;
      solidSquare(s.x, s.z, 0.12, 'lta:signal');
      rec(beacon ? 'beacon' : 'signal', s.x, s.z);
      if (beacon) {
        beaconM.push(mat(s.x, PAVE_Y, s.z, 0));
        globeM.push(mat(s.x, PAVE_Y + 2.92, s.z, 0));
        continue;
      }
      signalPolesPlaced.push({ x: s.x, z: s.z });
      let top = 0;
      const veh = p.heads.filter((h) => h.kind === 'veh');
      const ped = p.heads.filter((h) => h.kind === 'ped');
      const over = p.heads.filter((h) => h.kind === 'over');
      const both = veh.length > 0 && ped.length > 0;
            const placeHead = (h: { b: number; type: string }, kind: 'veh' | 'ped', hx: number, hy: number, hz: number, side = 0) => {
        const yaw = yawOfBearing(h.b);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const off = R_POLE + (kind === 'veh' ? 0.21 : 0.19);
        const cx = hx + fx * off + fz * side, cz = hz + fz * off - fx * side;
        const hm = mat(cx, hy, cz, yaw);
        (kind === 'veh' ? vehM : pedM).push(hm);
        const start = lensM.length;
        if (kind === 'veh') {
          const arrowHead = /arrow/i.test(h.type);
          const amberOnly = /advance warning/i.test(h.type);
          [0.3, 0, -0.3].forEach((ly, li) => {
            lensM.push(hm.clone().multiply(mat(0, ly, 0.103, 0, 0.2, 0.2, 1)));
            // aspect: 0 red, 1 amber, 2 green, 5 flashing amber; cell 0 disc, 3 arrow
            const asp = amberOnly ? (li === 1 ? 5 : 6) : li;
            lensA.push(asp, 0, 0, arrowHead && li === 2 ? 3 : 0);
          });
        } else {
          [0.15, -0.15].forEach((ly, li) => {
            lensM.push(hm.clone().multiply(mat(0, ly, 0.092, 0, 0.24, 0.24, 1)));
            lensA.push(li === 0 ? 3 : 4, 0, 0, li === 0 ? 1 : 2);
          });
        }
        rec(kind === 'veh' ? 'vehHead' : 'pedHead', cx, cz, yaw);
        headWorld.push({ x: cx, z: cz, b: h.b, lensStart: start, lensCount: lensM.length - start, ped: kind === 'ped' });
      };
      veh.forEach((h, i) => {
        // heads looking the same way sit side by side (main + filter arrow)
        const sameDir = veh.slice(0, i).filter((g) => Math.abs(((g.b - h.b + 540) % 360) - 180) < 25).length;
        const y = PAVE_Y + (both ? 3.05 : 2.85);
        placeHead(h, 'veh', s.x, y, s.z, sameDir * 0.36);
        top = Math.max(top, y + 0.5);
      });
      ped.forEach((h, i) => {
        const sameDir = ped.slice(0, i).filter((g) => Math.abs(((g.b - h.b + 540) % 360) - 180) < 25).length;
        const y = PAVE_Y + 2.3 + sameDir * 0.7;
        placeHead(h, 'ped', s.x, y, s.z);
        if (!sameDir) {
          // push button under the first pedestrian head of each direction, facing the waiting pedestrian
          const yaw = yawOfBearing(h.b);
          btnM.push(mat(s.x + Math.sin(yaw) * (R_POLE + 0.036), PAVE_Y + 1.1, s.z + Math.cos(yaw) * (R_POLE + 0.036), yaw));
        }
        top = Math.max(top, y + 0.35);
      });
      if (over.length) {
        // mast arm across the carriageway, perpendicular to the traffic it controls
        const h0 = over[0];
        const yaw = yawOfBearing(h0.b);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        let px = fz, pz = -fx;
        if (s.dc < 6 && px * s.ux + pz * s.uz < 0) {
          px = -px;
          pz = -pz;
        }
        let arm = 4.2;
        // stop over the middle of the near lane(s), not past the far kerb
        for (let r = 1; r < 6.5; r += 0.25) if (onC(s.x + px * r, s.z + pz * r)) arm = Math.min(6.5, Math.max(arm, r + 3.2));
        const ay = PAVE_Y + 6.3;
        const armYaw = Math.atan2(px, pz);
        poleM.push(mat(s.x, ay - 0.04, s.z, armYaw, 0.05, arm, 0.05, Math.PI / 2));
        over.forEach((h, i) => placeHead(h, 'veh', s.x + px * (arm - 0.4 - i * 0.9), ay - 0.62, s.z + pz * (arm - 0.4 - i * 0.9)));
        top = Math.max(top, ay + 0.15);
      }
      poleM.push(mat(s.x, PAVE_Y, s.z, 0, R_POLE, top, R_POLE));
    }
    // ---- phase groups: one cycle per junction; heads along the junction's main axis run together,
    // the cross axis runs half a cycle later. Pedestrian heads face the waiting pedestrian, so
    // their axis is the walking direction: they get green with the traffic running alongside.
    {
      const n = headWorld.length;
      const jn = new Int32Array(n).map((_, i) => i);
      const find = (i: number): number => (jn[i] === i ? i : (jn[i] = find(jn[i])));
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
          if (Math.hypot(headWorld[i].x - headWorld[j].x, headWorld[i].z - headWorld[j].z) < 38) jn[find(i)] = find(j);
      const axis = new Map<number, { c: number; s: number }>();
      headWorld.forEach((h, i) => {
        if (h.ped) return;
        const r = find(i);
        const a = axis.get(r) ?? { c: 0, s: 0 };
        const t = (h.b * Math.PI) / 90; // doubled angle
        a.c += Math.cos(t);
        a.s += Math.sin(t);
        axis.set(r, a);
      });
      const centre = new Map<number, { x: number; z: number; n: number }>();
      headWorld.forEach((h, i) => {
        const c = centre.get(find(i)) ?? { x: 0, z: 0, n: 0 };
        c.x += h.x;
        c.z += h.z;
        c.n++;
        centre.set(find(i), c);
      });
      headWorld.forEach((h, i) => {
        const r = find(i);
        const a = axis.get(r);
        const ax = a ? Math.atan2(a.s, a.c) / 2 : 0;
        const grp = Math.abs(Math.cos((h.b * Math.PI) / 180 - ax)) >= Math.SQRT1_2 ? 0 : 1;
        const c = centre.get(r)!;
        const off = junctionOffset(c.x / c.n, c.z / c.n, ax);
        for (let k = 0; k < h.lensCount; k++) {
          lensA[(h.lensStart + k) * 4 + 1] = grp;
          lensA[(h.lensStart + k) * 4 + 2] = off;
        }
        // the same phase on the CPU for the traffic and the walkers (trafficSignals.ts)
        const yaw = yawOfBearing(h.b);
        addSignalHead({ x: h.x, z: h.z, fx: Math.sin(yaw), fz: Math.cos(yaw), ped: h.ped, grp, off, junction: r });
      });
    }
    // housings at three levels of detail (objects/signalKit.ts); the street level keeps the old mesh names
    const sigName = (base: string) => (_p: string, lod: number) => base + (lod === 1 ? '' : 'L' + lod);
    meshes.push(...addInstancedLods({ scene, obj: buildVehicleHead(), matrices: vehM, name: sigName('ltaSignalHeads') }));
    meshes.push(...addInstancedLods({ scene, obj: buildPedHead(), matrices: pedM, name: sigName('ltaPedHeads') }));
    meshes.push(...addInstancedLods({ scene, obj: buildPushButton(), matrices: btnM, name: sigName('ltaPushButtons') }));
    addInst('ltaBeaconPoles', beaconPoleGeometry(), paintMatte, beaconM);
    if (globeM.length) {
      const globeMat = new THREE.MeshStandardMaterial({ color: '#f5a524', emissive: '#ff9a1a', emissiveIntensity: 1.6, roughness: 0.3 });
      const gm = addInst('ltaBeaconGlobes', new THREE.SphereGeometry(0.16, 10, 7), globeMat, globeM, false);
      if (gm) gm.onBeforeRender = () => {
        // Belisha beacons flash about once a second
        const on = (performance.now() / 1000) % 1.1 < 0.55;
        globeMat.emissiveIntensity = on ? (isNight() ? 3.2 : 2.0) : 0.12;
      };
    }
    if (lensM.length) {
      const lens = signalLensMesh(lensM, lensA);
      scene.add(lens);
      meshes.push(lens);
    }
  }

  lap('signals');
  // ================================ TRAFFIC SIGNS =============================================
  {
    const L = 'traffic_signs';
    const raw = data.signs.filter(([x, z]) => inDisc(x, z));
    // street name for a name plate: the nearby road the plate runs along (plate normal across it)
    const nameFor = (x: number, z: number, b: number): string | null => {
      const yaw = yawOfBearing(b);
      const nx = Math.sin(yaw), nz = Math.cos(yaw);
      let best = Infinity, name: string | null = null;
      roadGrid.near(x, z, 25, (sg, d) => {
        const r = o.roads[sg.ref];
        if (!r.n) return;
        const dx = sg.bx - sg.ax, dz = sg.bz - sg.az;
        const l = Math.hypot(dx, dz) || 1;
        const along = Math.abs((dx * nx + dz * nz) / l); // 0 when the plate runs along the road
        const score = d + along * 14;
        if (score < best) {
          best = score;
          name = r.n;
        }
      });
      return name;
    };
    interface SignRec {
      x: number;
      z: number;
      b: number;
      face: FaceSpec;
      mount: string;
    }
    const recs: SignRec[] = [];
    const faces = new Map<string, FaceSpec>();
    for (const [x, z, type, b, mount] of raw) {
      if (mount === 'Bridge' || mount === 'Gantry') {
        skip(L, 'on bridge/gantry');
        continue;
      }
      let face: FaceSpec | null;
      const code = +(/\[(\d+)\]/.exec(type)?.[1] ?? 0);
      if (code >= 6001 && code <= 6004) {
        const n = nameFor(x, z, b);
        if (!n) {
          skip(L, 'no street name');
          continue;
        }
        // Chinatown pole signs all carry the Chinese plate under the English one (Commons, Smith St 2018-10-05)
        const inCt = x > -170 && x < 300 && z > -200 && z < 490; // Chinatown to Upper Cross St and New Bridge Rd
        face = streetNameFace(plateName(n), code === 6004 || inCt ? o.zh?.get(n) ?? STREET_CN[n] ?? null : null, code !== 6001);
      } else face = faceForSign(type);
      if (!face) {
        skip(L, 'unknown type');
        continue;
      }
      faces.set(face.key, face);
      if (face.twin) faces.set(face.twin.key, face.twin);
      recs.push({ x, z, b, face, mount });
    }
    const atlas = buildSignAtlas([...faces.values()]);
    // ---- group into posts
    const used = new Array(recs.length).fill(false);
    const frontM: THREE.Matrix4[] = [], frontUv: number[] = [];
    const backM: THREE.Matrix4[] = [], backUv: number[] = [];
    // street-name blades as boxes (objects/streetSign.ts): [English, Chinese] x [body, cap], and the cleats
    const bladeM: THREE.Matrix4[][] = [[], [], [], []], cleatM: THREE.Matrix4[] = [];
    const pushFace = (f: FaceSpec, cx: number, cy: number, cz: number, yaw: number, thick = 0.012) => {
      const cell = atlas.cells.get(f.key);
      if (!cell) return;
      const uv = (c: AtlasCell, flip: boolean) => (flip ? [c.u + c.du, c.v, -c.du, c.dv] : [c.u, c.v, c.du, c.dv]);
      frontM.push(mat(cx, cy, cz, yaw, f.w, f.h, 1));
      rec('sign', cx, cz, yaw);
      frontUv.push(...uv(cell, false));
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      if (f.double) {
        // the other side of the plate, 12 mm behind; a blade shows its mirrored twin there (rounded end still free)
        const bc = f.twin ? atlas.cells.get(f.twin.key) ?? cell : cell;
        frontM.push(mat(cx - fx * thick, cy, cz - fz * thick, yaw + Math.PI, f.w, f.h, 1));
        frontUv.push(...uv(bc, false));
      } else {
        backM.push(mat(cx - fx * 0.006, cy, cz - fz * 0.006, yaw + Math.PI, f.w, f.h, 1));
        backUv.push(...uv(cell, true));
      }
    };
    let posts = 0;
    for (let i = 0; i < recs.length; i++) {
      if (used[i]) continue;
      const r0 = recs[i];
      const grp = [r0];
      used[i] = true;
      for (let j = i + 1; j < recs.length; j++) {
        if (used[j] || recs[j].mount !== r0.mount) continue;
        if (Math.hypot(recs[j].x - r0.x, recs[j].z - r0.z) < 0.7) {
          grp.push(recs[j]);
          used[j] = true;
        }
      }
      const gx = grp.reduce((a, r) => a + r.x, 0) / grp.length, gz = grp.reduce((a, r) => a + r.z, 0) / grp.length;
      // mount: existing lamp column / signal post nearby, a wall, or the sign's own post(s)
      let host: { x: number; z: number; r: number; top: number } | null = null;
      if (r0.mount === 'Lamp Post') {
        let best = 3;
        for (const l of lamps) {
          const d = Math.hypot(l.x - gx, l.z - gz);
          if (d < best) {
            best = d;
            host = { x: l.x, z: l.z, r: l.heritage ? 0.085 : 0.11, top: 3.6 };
          }
        }
      } else if (r0.mount === 'Traffic Signal') {
        let best = 3;
        for (const p of signalPolesPlaced) {
          const d = Math.hypot(p.x - gx, p.z - gz);
          if (d < best) {
            best = d;
            host = { x: p.x, z: p.z, r: 0.06, top: 2.2 };
          }
        }
      }
      let px: number, pz: number, postR = 0.038;
      let topY: number;
      let wall = false;
      let onIsland: XZ | null = null;
      if (host) {
        px = host.x;
        pz = host.z;
        postR = host.r;
        topY = host.top;
        S(L).placed += grp.length;
        if (Math.hypot(px - gx, pz - gz) > 0.05) S(L).nudged += grp.length;
      } else {
        if (r0.mount === 'Wall' && inOutline(gx, gz, 1.5)) {
          // fixed to the building face: no post
          const s = snap(L, gx, gz, 0.4, 0.06, 2, false);
          if (!s) {
            S(L).skipped += grp.length - 1;
            continue;
          }
          px = s.x;
          pz = s.z;
          wall = true;
        } else if ((onIsland = islandSpot(o.islands ?? [], gx, gz, 0.15))) {
          // on a restored kerb island: the post stands on the island where surveyed
          [px, pz] = onIsland;
        } else {
          const s = snap(L, gx, gz, 0.5, 0.25, 4.5);
          if (!s) {
            S(L).skipped += grp.length - 1;
            continue;
          }
          if (!clearOf(s, 0.1)) {
            skip(L, 'blocked');
            S(L).skipped += grp.length - 1;
            continue;
          }
          px = s.x;
          pz = s.z;
        }
        S(L).placed += grp.length;
        if (Math.hypot(px - gx, pz - gz) > 0.05) S(L).nudged += grp.length;
        topY = 2.75;
      }
      const inCtPost = px > -170 && px < 300 && pz > -200 && pz < 490;
      // facing groups on this post: each stacks downward from the top, main sign over its plates
      const dirs: { b: number; list: SignRec[] }[] = [];
      for (const r of grp) {
        const d = dirs.find((dd) => Math.abs(((dd.b - r.b + 540) % 360) - 180) < 35);
        if (d) d.list.push(r);
        else dirs.push({ b: r.b, list: [r] });
      }
      let lowest = topY;
      let stagger = 0;
      dirs.forEach((d, di) => {
        // perpendicular groups would cut through each other at the post: hang them lower
        if (di > 0 && dirs.slice(0, di).some((p) => {
          const a = Math.abs(((p.b - d.b + 540) % 360) - 180);
          return a > 35 && a < 145;
        })) stagger += 0.1;
        d.list.sort((a, b) => Number(!!a.face.plate) - Number(!!b.face.plate) || b.face.h * b.face.w - a.face.h * a.face.w);
        const yaw = yawOfBearing(d.b);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        let y = PAVE_Y + topY - stagger;
        const names = d.list.filter((r) => r.face.key.startsWith('name:'));
        const two = r0.mount === '2-Pole';
        for (const r of d.list) {
          // duplicate records of the same face on one post are one sign
          if (d.list.indexOf(r) !== d.list.findIndex((q2) => q2.face.key === r.face.key)) continue;
          const f = r.face;
          const cy = y - f.h / 2;
          if (f.blade && !wall) {
            // street-name blade: edge-on to the pole, square end at the pole, reaching out to one side, held by
            // two clamp bands round the pole
            const sx = Math.cos(yaw), sz = -Math.sin(yaw);
            const reach = postR + 0.02 + f.w / 2;
            const half = SSIGN.depth / 2 + 0.001;
            pushFace(f, px + sx * reach + fx * half, cy, pz + sz * reach + fz * half, yaw, half * 2);
            // the box behind the lettering: body scaled to the straight length, cap at its end
            const x0 = postR + 0.02;
            [[f.bladeLens?.[0] ?? f.w, SSIGN.en, cy + f.h / 2 - SSIGN.en / 2], [f.bladeLens?.[1] ?? 0, SSIGN.cn, cy - f.h / 2 + SSIGN.cn / 2]].forEach(([len, hh, yc], bi) => {
              if (!len) return;
              const straight = len - SSIGN.corner * hh;
              bladeM[bi * 2].push(mat(px + sx * x0, yc, pz + sz * x0, yaw, straight, 1, 1));
              bladeM[bi * 2 + 1].push(mat(px + sx * (x0 + straight), yc, pz + sz * (x0 + straight), yaw));
              cleatM.push(mat(px + sx * x0, yc, pz + sz * x0, yaw));
            });
            const clampTo = host && host.r < 0.1 ? poleBlk : inCtPost ? poleCt : poleM;
            for (const dy of [f.h / 2 - 0.06, -f.h / 2 + 0.06]) clampTo.push(mat(px, cy + dy - 0.02, pz, 0, postR + 0.012, 0.04, postR + 0.012));
            const arm = mat(px + sx * (postR + 0.01), cy - f.h * 0.45, pz + sz * (postR + 0.01), yaw, 0.02, f.h * 0.9, 0.02); // the bracket bar the plate is bolted to
            clampTo.push(arm);
          } else {
            const off = wall ? 0.02 : postR + 0.018;
            pushFace(f, px + fx * off, cy, pz + fz * off, yaw);
          }
          y -= f.h + 0.04;
          if (two && !wall) {
            const sx = Math.cos(yaw), sz = -Math.sin(yaw);
            const hw = Math.max(0.2, f.w / 2 - 0.12);
            for (const sgn of [-1, 1]) poleM.push(mat(px + sx * hw * sgn, PAVE_Y, pz + sz * hw * sgn, 0, 0.038, topY + 0.02, 0.038));
          }
        }
        void names;
        lowest = Math.min(lowest, y - PAVE_Y);
      });
      if (!host && !wall && r0.mount !== '2-Pole') {
        (inCtPost ? poleCt : poleM).push(mat(px, PAVE_Y, pz, 0, postR, topY + 0.04, postR));
        solidSquare(px, pz, 0.08, 'lta:sign');
        rec('post', px, pz);
        posts++;
      }
      void lowest;
    }
    (stats as Record<string, unknown>).signPosts = posts;
    (stats as Record<string, unknown>).signFaces = faces.size;
    (stats as Record<string, unknown>).atlasPxPerM = Math.round(atlas.full);
    [SSIGN.en, SSIGN.cn].forEach((hh, bi) => (['body', 'cap'] as const).forEach((part, pi) => {
      meshes.push(...addInstancedLods({ scene, obj: buildStreetSignPart(part, hh), matrices: bladeM[bi * 2 + pi], name: (_p, lod) => 'ltaNameBlade' + (bi ? 'Cn' : '') + (pi ? 'Cap' : '') + (lod === 1 ? '' : 'L' + lod) }));
    }));
    meshes.push(...addInstancedLods({ scene, obj: buildStreetSignPart('cleat', SSIGN.en), matrices: cleatM, name: (_p, lod) => 'ltaNameCleat' + (lod === 1 ? '' : 'L' + lod) }));
    const fg = new THREE.PlaneGeometry(1, 1);
    const front = signFaceMesh('ltaSignFaces', fg, atlas.tex, frontM, frontUv, false);
    const back = signFaceMesh('ltaSignBacks', fg, atlas.tex, backM, backUv, true);
    for (const m of [front, back]) if (m) {
      scene.add(m);
      meshes.push(m);
    }
  }
  lap('signs');
  // all straight posts and arms (signals, signs) in one instanced mesh
  addInst('ltaPoles', unitPole(), paint, poleM);
  addInst('ltaPolesChinatown', unitPole('#4b4636'), paint, poleCt);
  addInst('ltaPoleClampsBlack', unitPole('#17181a'), paint, poleBlk);

  // ================================ BOLLARDS ==================================================
  {
    const L = 'bollards';
    const list: THREE.Matrix4[] = [];
    const islandPosts: THREE.Matrix4[] = [];
    for (const [x0, z0] of data.bollards) {
      if (!inDisc(x0, z0)) continue;
      let x = x0, z = z0;
      // the yellow-and-black posts guarding the noses of the restored kerb islands and dividers
      const isl = islandSpot(o.islands ?? [], x0, z0, 0.1, 0.8);
      if (isl) {
        islandPosts.push(mat(isl[0], PAVE_Y, isl[1], hash(x0 * 3.1 + z0) * Math.PI * 2));
        solidSquare(isl[0], isl[1], 0.07, 'lta:islandSign');
        rec('bollard', isl[0], isl[1]);
        S(L).placed++;
        if (Math.hypot(isl[0] - x0, isl[1] - z0) > 0.05) S(L).nudged++;
        continue;
      }
      if (onC(x, z)) {
        const e2 = exitProbe(x, z, 1.6);
        if (!e2) {
          skip(L, 'in carriageway');
          continue;
        }
        x += e2.ux * (e2.d + 0.3);
        z += e2.uz * (e2.d + 0.3);
      } else {
        const k = kerbProbe(x, z, 0.4);
        if (k) {
          x -= k.ux * (0.3 - k.d);
          z -= k.uz * (0.3 - k.d);
        }
      }
      if (onC(x, z)) {
        skip(L, 'in carriageway');
        continue;
      }
      // bollards guard five-foot ways and building edges, so only the solid footprint excludes them
      if (o.insideSolid(x, z, 0.08) || hitsCollider(x, z, 0.1)) {
        skip(L, 'inside building');
        continue;
      }
      // the hero bollard's reflective sheet faces the road: turn it to the nearest kerb when one is close
      const kf = heroObjectsEnabled() ? kerbProbe(x, z, 3) : null;
      list.push(mat(x, o.bollardY?.(x, z) ?? PAVE_Y, z, kf ? Math.atan2(kf.ux, kf.uz) : 0));
      solidSquare(x, z, 0.09, 'lta:bollard');
      rec('bollard', x, z);
      S(L).placed++;
      if (Math.hypot(x - x0, z - z0) > 0.05) S(L).nudged++;
    }
    if (heroObjectsEnabled()) {
      // ?heroObjects=1: the steel and island bollards of objects/groundKit.ts at three levels; the street
      // level keeps the old mesh names the prop system knocks over (companions L0 / L2 in propCatalog)
      const nm = (base: string) => (_p: string, lod: number) => base + (lod === 1 ? '' : 'L' + lod);
      meshes.push(...addInstancedLods({ scene, obj: buildSteelBollard(), matrices: list, name: nm('ltaBollards') }));
      meshes.push(...addInstancedLods({ scene, obj: buildIslandBollard(), matrices: islandPosts, name: nm('ltaIslandPosts') }));
    } else {
      const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.7 });
      addInst('ltaBollards', lowBollardGeometry(), steel, list, false);
      addInst('ltaIslandPosts', islandPostGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 }), islandPosts, false);
    }
  }

  lap('bollards');
  // ================================ CONTROL BOXES =============================================
  {
    const L = 'control_boxes';
    const list: THREE.Matrix4[] = [];
    for (const [x0, z0] of data.boxes) {
      if (!inDisc(x0, z0)) continue;
      const s = snap(L, x0, z0, 0.75, 0.45);
      if (!s) continue;
      if (pagoda2026SkipBox(s.x, s.z)) {
        skip(L, 'not in the dated photo');
        continue;
      }
      if (!clearOf(s, 0.45)) {
        skip(L, 'blocked');
        continue;
      }
      const dir = s.dc < 6 ? [s.ux, s.uz] : towardRoad(s.x, s.z) ?? [1, 0];
      // door to the footpath, back to the kerb
      const yaw = yawTo(-dir[0], -dir[1]);
      list.push(mat(s.x, PAVE_Y, s.z, yaw));
      rec('box', s.x, s.z, yaw);
      const cx = Math.abs(Math.cos(yaw)) * 0.45 + Math.abs(Math.sin(yaw)) * 0.23;
      const cz = Math.abs(Math.sin(yaw)) * 0.45 + Math.abs(Math.cos(yaw)) * 0.23;
      addSolid([[s.x - cx, s.z - cz], [s.x + cx, s.z - cz], [s.x + cx, s.z + cz], [s.x - cx, s.z + cz]], 'lta:controlBox');
      S(L).placed++;
      if (s.moved > 0.05) S(L).nudged++;
    }
    addInst('ltaControlBoxes', controlBoxGeometry(), paintMatte, list);
  }

  // ================================ CONVEX MIRRORS ============================================
  {
    const L = 'convex_mirrors';
    const list: THREE.Matrix4[] = [];
    for (const [x0, z0, b] of data.mirrors) {
      if (!inDisc(x0, z0)) continue;
      const s = snap(L, x0, z0, 0.4, 0.2);
      if (!s) continue;
      list.push(mat(s.x, PAVE_Y, s.z, yawOfBearing(b)));
      solidSquare(s.x, s.z, 0.08, 'lta:mirror');
      S(L).placed++;
      if (s.moved > 0.05) S(L).nudged++;
    }
    const mg = mirrorGeometry();
    addInst('ltaMirrors', mg.frame, paint, list);
    addInst('ltaMirrorGlass', mg.glass, new THREE.MeshStandardMaterial({ color: '#dfe6ea', metalness: 1, roughness: 0.04 }), list, false);
  }

  lap('boxmirror');
  // ================================ RAILINGS / GUARDRAILS =====================================
  const railPanels: (Omit<LtaRailPanel, 'mesh'> & { batch: BoxBatch })[] = [];
  const cellBuckets = new Map<string, Map<string, BoxBatch>>();
  const bucket = (kind: string, x: number, z: number) => {
    const k = `${Math.floor(x / 120)},${Math.floor(z / 120)}`;
    let c = cellBuckets.get(kind);
    if (!c) cellBuckets.set(kind, (c = new Map()));
    let l = c.get(k);
    if (!l) c.set(k, (l = new BoxBatch()));
    return l;
  };
  /**
   * Resamples a surveyed line every 0.5 m onto the footpath as built: samples in the carriageway
   * move to its edge (+ inset) when that is close, others are dropped; samples inside building
   * outlines or solids are dropped. Runs split where samples drop or jump.
   */
  // cells (0.5 m) already fenced by the hand-built island / planter railings
  const railed = new Set<number>();
  for (const nm of o.existingRailings ?? []) {
    scene.traverse((ob) => {
      const me = ob as THREE.Mesh;
      if (ob.name !== nm || !me.isMesh) return;
      me.updateWorldMatrix(true, false);
      const pa = me.geometry.attributes.position;
      const w = new THREE.Vector3();
      for (let i = 0; i < pa.count; i += 3) {
        w.fromBufferAttribute(pa, i).applyMatrix4(me.matrixWorld);
        if (w.y > PAVE_Y + 1.3) continue;
        railed.add((Math.floor(w.x * 2) + 8192) * 16384 + Math.floor(w.z * 2) + 8192);
      }
    });
  }
  const nearRailed = (x: number, z: number) => {
    const cx = Math.floor(x * 2), cz = Math.floor(z * 2);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (railed.has((cx + dx + 8192) * 16384 + cz + dz + 8192)) return true;
    return false;
  };
  const fitLine = (layer: string, pts: XZ[], inset: number, maxMove: number): XZ[][] => {
    const runs: XZ[][] = [];
    let run: XZ[] = [];
    let moved = 0, total = 0;
    const flush = () => {
      if (run.length >= 3) runs.push(run);
      run = [];
    };
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.ceil(l / 0.5));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        let x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
        total++;
        if (!inDisc(x, z)) {
          flush();
          continue;
        }
        if (onC(x, z)) {
          const ex = exitProbe(x, z, maxMove);
          if (!ex) {
            flush();
            continue;
          }
          x += ex.ux * (ex.d + inset);
          z += ex.uz * (ex.d + inset);
          moved++;
        } else {
          const kp = kerbProbe(x, z, inset);
          if (kp && kp.d < inset) {
            x -= kp.ux * (inset - kp.d);
            z -= kp.uz * (inset - kp.d);
            moved++;
          }
        }
        if (onC(x, z) || inOutline(x, z, 0.05) || (railed.size && nearRailed(x, z))) {
          flush();
          continue;
        }
        const last = run[run.length - 1];
        if (last && Math.hypot(x - last[0], z - last[1]) > 1.4) flush();
        run.push([x, z]);
      }
    }
    flush();
    const kept = runs.reduce((a, r) => a + r.length, 0);
    const s = S(layer);
    s.why['samples'] = (s.why['samples'] || 0) + total;
    s.why['samples moved'] = (s.why['samples moved'] || 0) + moved;
    s.why['samples dropped'] = (s.why['samples dropped'] || 0) + (total - kept);
    return runs;
  };
  /** Douglas-Peucker: drops samples within tol of the straight line (fewer rail pieces) */
  const simplify = (r: XZ[], tol: number): XZ[] => {
    if (r.length < 3) return r;
    const keep = new Uint8Array(r.length);
    keep[0] = keep[r.length - 1] = 1;
    const st: [number, number][] = [[0, r.length - 1]];
    while (st.length) {
      const [a, b] = st.pop()!;
      const [ax, az] = r[a], [bx, bz] = r[b];
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
      let best = -1, bi = -1;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs((r[i][0] - ax) * dz - (r[i][1] - az) * dx) / L;
        if (d > best) {
          best = d;
          bi = i;
        }
      }
      if (best > tol && bi > 0) {
        keep[bi] = 1;
        st.push([a, bi], [bi, b]);
      }
    }
    return r.filter((_, i) => keep[i]);
  };
  /** light smoothing so nudged samples don't zig-zag */
  const smooth = (r: XZ[]): XZ[] => r.map((p, i) => (i === 0 || i === r.length - 1 ? p : [(r[i - 1][0] + p[0] * 2 + r[i + 1][0]) / 4, (r[i - 1][1] + p[1] * 2 + r[i + 1][1]) / 4]));

  {
    // Singapore pedestrian railing: green, 1 m, top and bottom rails, vertical bars at 0.12 m,
    // posts every ~2 m (the reference rebuild's most visible kerbside element)
    const L = 'railings';
    const H = 1.0;
    const GRN = '#1d5a3a';
    for (const item of data.railings) {
      if (!item.p.some(([x, z]) => inDisc(x, z))) continue;
      const runs = fitLine(L, item.p, 0.3, 2.2);
      if (!runs.length) {
        skip(L, 'no footpath');
        continue;
      }
      S(L).placed++;
      for (const run0 of runs) {
        const run = simplify(smooth(run0), 0.04);
        let since = 0;
        for (let i = 0; i < run.length - 1; i++) {
          const [sx0, sz0] = run[i], [sx1, sz1] = run[i + 1];
          const sl = Math.hypot(sx1 - sx0, sz1 - sz0);
          if (sl < 0.05) continue;
          const yaw = Math.atan2(sx1 - sx0, sz1 - sz0);
          // Built as panels of at most ~2.4 m, each with its own post, rails, bars and collision strip,
          // so a car takes out one panel (src/game/props) rather than a whole straight run.
          const np = Math.max(1, Math.ceil(sl / 2.4));
          for (let pi = 0; pi < np; pi++) {
            const ax = sx0 + ((sx1 - sx0) * pi) / np, az = sz0 + ((sz1 - sz0) * pi) / np;
            const bx = sx0 + ((sx1 - sx0) * (pi + 1)) / np, bz = sz0 + ((sz1 - sz0) * (pi + 1)) / np;
            const l = sl / np;
            const mx = (ax + bx) / 2, mz = (az + bz) / 2;
            rec('rail', mx, mz);
            const out = bucket('rail', mx, mz);
            const v0 = out.pos.length / 3;
            out.box(mx, PAVE_Y + H, mz, 0.045, 0.05, l + 0.02, yaw, GRN);
            out.box(mx, PAVE_Y + 0.12, mz, 0.035, 0.04, l + 0.02, yaw, GRN);
            const nb = Math.max(1, Math.round(l / 0.125));
            for (let k = 0; k < nb; k++) {
              const t = (k + 0.5) / nb;
              out.bar(ax + (bx - ax) * t, PAVE_Y + 0.12, az + (bz - az) * t, 0.012, H - 0.12, GRN);
            }
            // a post at the start of every panel
            out.box(ax, PAVE_Y + (H + 0.03) / 2, az, 0.06, H + 0.03, 0.06, yaw, '#1a5134');
            // thin collision strip along the panel
            const nx = Math.cos(yaw) * 0.05, nz = -Math.sin(yaw) * 0.05;
            const ring: XZ[] = [[ax - nx, az - nz], [bx - nx, bz - nz], [bx + nx, bz + nz], [ax + nx, az + nz]];
            addSolid(ring, 'lta:railing');
            railPanels.push({ ax, az, bx, bz, ring, batch: out, v0, v1: out.pos.length / 3 });
          }
          void since;
        }
        const [lx, lz] = run[run.length - 1];
        bucket('rail', lx, lz).box(lx, PAVE_Y + (H + 0.03) / 2, lz, 0.06, H + 0.03, 0.06, 0, '#1a5134');
      }
    }
  }
  {
    // W-beam steel guardrail on posts
    const L = 'guardrails';
    for (const item of data.guardrails) {
      if (!item.p.some(([x, z]) => inDisc(x, z))) continue;
      const runs = fitLine(L, item.p, 0.35, 2.2);
      if (!runs.length) {
        skip(L, 'no footpath');
        continue;
      }
      S(L).placed++;
      for (const run0 of runs) {
        const run = simplify(smooth(run0), 0.04);
        let since = 0;
        for (let i = 0; i < run.length - 1; i++) {
          const [ax, az] = run[i], [bx, bz] = run[i + 1];
          const l = Math.hypot(bx - ax, bz - az);
          if (l < 0.05) continue;
          const yaw = Math.atan2(bx - ax, bz - az);
          const mx = (ax + bx) / 2, mz = (az + bz) / 2;
          const out = bucket('guard', mx, mz);
          for (const [yy, dd] of [[0.62, 0.05], [0.7, 0.07], [0.78, 0.05]] as [number, number][]) out.box(mx, PAVE_Y + yy, mz, dd, 0.08, l + 0.02, yaw, '#b9bdbf');
          const np = Math.max(1, Math.round(l / 2.0));
          for (let k = 0; k < np; k++) out.box(ax + ((bx - ax) * k) / np, PAVE_Y + 0.375, az + ((bz - az) * k) / np, 0.1, 0.75, 0.12, yaw, '#8f9395');
          void since;
          const nx = Math.cos(yaw) * 0.08, nz = -Math.sin(yaw) * 0.08;
          addSolid([[ax - nx, az - nz], [bx - nx, bz - nz], [bx + nx, bz + nz], [ax + nx, az + nz]], 'lta:guardrail');
        }
      }
    }
  }

  lap('rails');
  // ================================ COVERED LINKWAYS ==========================================
  {
    // LTA covered linkway: slim grey steel posts, flat dark metal roof with a fascia and gutter.
    const L = 'covered_linkways';
    const built = o.linkwaysBuilt ?? [];
    const nearBuilt = (x: number, z: number) =>
      built.some((line) =>
        line.some((p, i) => {
          if (i === line.length - 1) return false;
          const [ax, az] = p, [bx, bz] = line[i + 1];
          const dx = bx - ax, dz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          return Math.hypot(ax + dx * t - x, az + dz * t - z) < 5;
        })
      );
    const ROOF_Y = PAVE_Y + 2.9;
    for (const item of data.linkways) {
      const ring = item.p[0];
      if (!ring || ring.length < 3) continue;
      const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cz = ring.reduce((a, p) => a + p[1], 0) / ring.length;
      if (!inDisc(cx, cz)) continue;
      // already modelled (Maxwell Exit 2 linkway, bus-stop links): leave those alone
      const covered = ring.filter(([x, z]) => nearBuilt(x, z)).length;
      if (covered > ring.length * 0.3) {
        skip(L, 'already built');
        continue;
      }
      // roofs over the carriageway or through buildings would be wrong here: need most of it on footpath
      let bad = 0;
      for (const [x, z] of ring) if (onC(x, z) || inOutline(x, z, -0.01)) bad++;
      if (bad > ring.length * 0.4) {
        skip(L, 'over road/building');
        continue;
      }
      const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
      const roof = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
      roof.rotateX(-Math.PI / 2); // shape y (-z) -> world z, extrude depth -> +y
      roof.translate(0, ROOF_Y, 0);
      bucket('linkRoof', cx, cz).geo(colored(roof, '#3c4a44'));
      // fascia: a deeper band round the edge
      const fas = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
      fas.rotateX(-Math.PI / 2);
      fas.scale(1, 1, 1);
      fas.translate(0, ROOF_Y - 0.22, 0);
      bucket('linkRoof', cx, cz).geo(colored(fas, '#d7d8d4'));
      // posts every ~3.5 m round the outline, inset 0.25 m; not in the carriageway or buildings
      let acc = 0;
      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 0.01) continue;
        for (let t = (3.5 - acc) % 3.5; t < l; t += 3.5) {
          let px = ax + ((bx - ax) * t) / l, pz = az + ((bz - az) * t) / l;
          // inset towards the centroid
          const dx = cx - px, dz = cz - pz, dl = Math.hypot(dx, dz) || 1;
          px += (dx / dl) * 0.25;
          pz += (dz / dl) * 0.25;
          if (onC(px, pz) || inOutline(px, pz, 0.1)) continue;
          bucket('linkPost', cx, cz).box(px, (ROOF_Y + PAVE_Y - 0.2) / 2, pz, 0.12, ROOF_Y - PAVE_Y - 0.2, 0.12, 0, '#9ea3a6');
          solidSquare(px, pz, 0.08, 'lta:linkway');
        }
        acc = (acc + l) % 3.5;
      }
      S(L).placed++;
    }
  }
  lap('linkways');
  const lineMats: Record<string, THREE.Material> = {
    rail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 }),
    guard: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.75 }),
    linkRoof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide }),
    linkPost: paint,
  };
  const batchMesh = new Map<BoxBatch, THREE.Mesh>();
  for (const [kind, cells] of cellBuckets) {
    for (const [, batch] of cells) {
      if (!batch.pos.length) continue;
      const g = batch.build();
      const m = new THREE.Mesh(g, lineMats[kind]);
      m.castShadow = true;
      m.receiveShadow = true;
      m.name = 'lta_' + kind;
      // railing panels can be knocked out (src/game/props): keep the mesh out of static batching
      if (kind === 'rail') m.userData.breakable = true;
      scene.add(m);
      meshes.push(m);
      batchMesh.set(batch, m);
    }
  }
  ltaRailPanels.length = 0;
  for (const r of railPanels) {
    const mesh = batchMesh.get(r.batch);
    if (mesh) ltaRailPanels.push({ ax: r.ax, az: r.az, bx: r.bx, bz: r.bz, ring: r.ring, v0: r.v0, v1: r.v1, mesh });
  }

  lap('merge');
  for (const [r, src] of solids) o.addSolid(r, src);
  (window as unknown as { __ltaFurnDbg: unknown }).__ltaFurnDbg = { pts: dbg, onC, inOutline, raw: data };
  const out: LtaFurnitureStats = { ...stats } as LtaFurnitureStats;
  (out as Record<string, unknown>).colliders = solids.length;
  for (const [k, v] of Object.entries(stats as Record<string, unknown>)) if (typeof v === 'number') out[k] = v;
  out.meshes = meshes.length;
  (out as Record<string, unknown>).times = times;
  return out;
}

// ---- instanced faces & lenses ---------------------------------------------------------------

function signFaceMesh(name: string, g: THREE.BufferGeometry, tex: THREE.Texture, list: THREE.Matrix4[], uvs: number[], back: boolean) {
  if (!list.length) return null;
  const geo = g.clone();
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(uvs), 4));
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.5,
    roughness: back ? 0.45 : 0.38,
    metalness: back ? 0.65 : 0.0,
    color: back ? '#a2a7aa' : '#ffffff',
  });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aCell.xy + uv * aCell.zw;');
    if (back)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <map_fragment>',
        'diffuseColor.a *= texture2D( map, vMapUv ).a;'
      );
  };
  m.customProgramCacheKey = () => (back ? 'ltaSignBack' : 'ltaSignFace');
  const im = new THREE.InstancedMesh(geo, m, list.length);
  list.forEach((mm, i) => im.setMatrixAt(i, mm));
  im.castShadow = false; // the depth pass would not get the atlas UVs
  im.receiveShadow = true;
  im.computeBoundingSphere();
  im.name = name;
  return im;
}

/**
 * All signal aspects in one instanced mesh. Each lens knows its aspect, its junction's phase group
 * and cycle offset; the vertex shader works out which are lit from the clock:
 * 60 s cycle per junction, group 0 green 0-24 s, amber 24-27 s, red after; group 1 the same 30 s
 * later. Green man with its traffic group for 16 s, flashing for 6 s, red otherwise. Timing and
 * clock come from trafficSignals.ts, where the traffic reads the same state.
 */
function signalLensMesh(list: THREE.Matrix4[], attrs: number[]): THREE.InstancedMesh {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 64);
  // cell 0: round lens; 1: standing man; 2: walking man; 3: green arrow (A = lens, R = lit mask)
  g.fillStyle = 'rgba(255,255,255,1)';
  g.beginPath();
  g.arc(32, 32, 31, 0, Math.PI * 2);
  g.fill();
  for (const cx of [96, 160]) {
    g.fillStyle = 'rgba(0,0,0,1)';
    g.beginPath();
    g.roundRect(cx - 31, 1, 62, 62, 6);
    g.fill();
  }
  const man = (cx: number, walking: boolean) => {
    g.fillStyle = 'rgba(255,255,255,1)';
    g.strokeStyle = 'rgba(255,255,255,1)';
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, 12, 6, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(cx, 22);
    g.lineTo(cx, 38);
    g.stroke();
    g.lineWidth = 5;
    g.beginPath();
    if (walking) {
      g.moveTo(cx, 38); g.lineTo(cx + 9, 58);
      g.moveTo(cx, 38); g.lineTo(cx - 10, 57);
      g.moveTo(cx, 24); g.lineTo(cx + 11, 36);
      g.moveTo(cx, 24); g.lineTo(cx - 10, 35);
    } else {
      g.moveTo(cx - 3, 38); g.lineTo(cx - 4, 58);
      g.moveTo(cx + 3, 38); g.lineTo(cx + 4, 58);
      g.moveTo(cx - 3, 24); g.lineTo(cx - 6, 40);
      g.moveTo(cx + 3, 24); g.lineTo(cx + 6, 40);
    }
    g.stroke();
  };
  // the R channel carries the lit mask: draw the pictograms in red on the black lens squares
  g.globalCompositeOperation = 'source-atop';
  man(96, false);
  man(160, true);
  // arrow lens: alpha disc, lit arrow
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(0,0,0,1)';
  g.beginPath();
  g.arc(224, 32, 31, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,1)';
  g.beginPath();
  g.moveTo(200, 32); g.lineTo(220, 14); g.lineTo(220, 25); g.lineTo(246, 25);
  g.lineTo(246, 39); g.lineTo(220, 39); g.lineTo(220, 50); g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.setAttribute('aLens', new THREE.InstancedBufferAttribute(new Float32Array(attrs), 4));
  const uT = { value: 0 };
  const m = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLens;\nuniform float uT;\nvarying vec3 vLens;\nvarying float vOn;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
  vMapUv = vec2(aLens.w * 0.25, 0.0) + uv * vec2(0.25, 1.0);
  float tg = mod(uT + aLens.z - aLens.y * ${SIGNAL_GROUP_SHIFT.toFixed(1)}, ${SIGNAL_CYCLE.toFixed(1)});
  float gEnd = ${glslByGroup(GREEN_END, 'aLens.y')}, aEnd = ${glslByGroup(AMBER_END, 'aLens.y')};
  float wEnd = ${glslByGroup(WALK_END, 'aLens.y')}, fEnd = ${glslByGroup(FLASH_END, 'aLens.y')};
  float green = step(tg, gEnd);
  float amber = step(gEnd, tg) * step(tg, aEnd);
  float red = 1.0 - green - amber;
  float blink = step(0.5, fract(uT * 1.1));
  float pedGreen = step(tg, wEnd) + step(wEnd, tg) * step(tg, fEnd) * blink;
  float a = aLens.x;
  vOn = a < 0.5 ? red : a < 1.5 ? amber : a < 2.5 ? green : a < 3.5 ? 1.0 - min(1.0, step(tg, fEnd)) : a < 4.5 ? pedGreen : a < 5.5 ? blink : 0.0;
  vLens = a < 0.5 ? vec3(1.0, 0.09, 0.04) : a < 1.5 ? vec3(1.0, 0.5, 0.03) : a < 2.5 ? vec3(0.1, 1.0, 0.62) : a < 3.5 ? vec3(1.0, 0.12, 0.05) : a < 4.5 ? vec3(0.15, 1.0, 0.6) : vec3(1.0, 0.5, 0.03);`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLens;\nvarying float vOn;')
      .replace(
        '#include <map_fragment>',
        `vec4 lensTex = texture2D( map, vMapUv );
  diffuseColor.a = lensTex.a;
  float lit = lensTex.r;
  diffuseColor.rgb = mix(vec3(0.012), vLens * 0.025 + 0.012, lit) + vLens * lit * vOn * 1.35;`
      );
  };
  m.customProgramCacheKey = () => 'ltaSignalLens';
  const im = new THREE.InstancedMesh(geo, m, list.length);
  list.forEach((mm, i) => im.setMatrixAt(i, mm));
  im.computeBoundingSphere();
  im.name = 'ltaSignalLenses';
  im.onBeforeRender = () => {
    uT.value = signalClock(); // the clock the traffic reads too
  };
  return im;
}
