import * as THREE from 'three';
import { loadTexture } from './ktx';
import { heroCrowdOn } from './crowd/heroCrowd';
import { HAWKER_SEAT_CAP, crowdClock, hawkerOccupancy } from './crowd/crowdPlan';
import { weatherGrass } from './roadSurface';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAXWELL_ROT_Y, maxwellLocalToWorldXZ } from './chinatownGps';
import { Steam, type SteamSource } from './hawker/steam';
import { addPalms, leafCardMaterial, shrubClump } from './foliage';
import { graniteSlabTexture } from './streetscape';
import { queueStaticCollider } from './busStop';
import { MEALS, MX_STOOL_COLOURS, MX_TABLE_COLOURS, layoutTable, mxStoolColour, mxTableSpec } from './hawker/tableLayout';
import { bakeHallDecals, bakeHallFloor, floorMarkGeometry, floorMarkMaterial, floorWetMaterial, hallFloorGeometry, hallFloorMarks, hallFloorMaterial, type HallPlan } from './hawker/hallFloor';
import { baySpill, emitBayFarExtras, emitBaySide, emitBayShell, emitBayShutter, makeBayShell, tint, type EmissiveHook, type ShellAdd } from './hawker/stallBay';
import { emitSpillFar } from './hawker/stallSpill';
import { emitBayFarKit, FAR_GLASS, type FarPL } from './hawker/stallFar';
import { fanGeo, hallSignTex, lanternGeo, ledDiscGeo, oldFanGeo, pendantGeo, roofPlan, signGeo, SIGN_SIZE, wallFanGeo, type RoofPlan } from './hawker/hallRoof';
import { emitFixturesFar, fixturePlan, type FixturePlan } from './hawker/hallFixtures';
import { collapseGroups, interiorCastersOff, mergedFans, mergeSameMaterial, type FanSpec } from './hawker/hallMerge';
import { farFurniture, farSetting, farTint, type FarAdd } from './hawker/tableFar';
import {
  canvasTex,
  CN_FONT,
  DishKind,
  MENU_H,
  MENU_W,
  paintFoodAtlas,
  paintMenuBoard,
  paintStallSign,
  PropKind,
  rand,
  SignStyle,
  StallDef,
  drawHalalBadge,
} from './hawkerArt';
import {
  maxwellStallLayout,
  MAXWELL_HERO_STALLS,
  maxwellStallSlotCenters,
  MX_FLOOR,
  MX_INNER_FRONT,
  MX_OUTER_BACK,
  MX_OUTER_FRONT,
  MX_ROW_END,
  MX_ROW_START,
  MX_SLOT_W,
  shutsInEvening,
  snapMaxwellStallLz,
  type MaxwellStallConfig,
  type MaxwellUnit,
} from './maxwellStalls';
export { MX_FLOOR, MX_INNER_FRONT, MX_OUTER_BACK, MX_OUTER_FRONT, MX_ROW_END, MX_ROW_START, maxwellStallSlotCenters, snapMaxwellStallLz, type MaxwellStallConfig };

// Maxwell Food Centre, modelled on reference photos of the real hall:
// orange-painted steel trusses under silver corrugated zinc with ridge skylights,
// cream cylinder pendant lamps and white ceiling fans, narrow ~2.9 m stalls packed
// side by side with rounded lightbox signboards (or grey roller shutters when closed),
// brown quarry floor tiles with darker aisle bands, and two columns of small grey laminate tables on black
// pedestals with blue/teal stools down each aisle.


/**
 * Optional clothing hints for the human builder (tints only): a head covering
 * (tudung) for some Malay stall workers, a songkok-style or chef's cap, an apron.
 */
export interface Attire {
  headscarf?: string;
  cap?: string;
  apron?: string;
  shirt?: string;
}

interface Spawn {
  x: number;
  y: number;
  z: number;
  heading: number;
  female: boolean;
  outfit: number;
  cuisine?: StallDef['cuisine'];
  attire?: Attire;
}

export interface MaxwellHallOutputs {
  ceilingFans: THREE.Object3D[];
  nightLights: THREE.PointLight[];
  /** steam over the woks and pots, seen from afar (hidden while the close-up dressing has its own) */
  steam?: Steam;
  hawkerCooks: Spawn[];
  hawkerDiners: Spawn[];
  hawkerStanding: (Spawn & { talk: boolean })[];
  maxwellTables: { lx: number; lz: number }[];
  /** the stalls' simple counters and props and the tables' food (hidden while the close-up dressing is up) */
  stallLod?: THREE.Group;
  /** hall-local positions of every lit tube of the open stalls (three a stall), for whoever places real lights */
  stallTubes?: { lx: number; y: number; lz: number }[];
  /** every emissive material of the hall with its daytime value and a suggested night value */
  emissive?: EmissiveHook[];
}

// ---- Layout constants (Maxwell-local metres; +lz = front entrance): see maxwellStalls.ts ----
const SLOT_W = MX_SLOT_W;
const HALL_HALF_LEN = 36.6;
const AISLE_CENTER = 7.5;
const EAVE = 5.3; // truss bottom chord height above floor
const RISE = 2.6;

export function isBlockedInMaxwellHall(lx: number, lz: number, pad: number, tables: { lx: number; lz: number }[]): boolean {
  const alz = Math.abs(lz);
  const alx = Math.abs(lx);
  const inRow = alz > MX_ROW_START - pad && alz < MX_ROW_END + pad;
  if (inRow && alx > MX_OUTER_FRONT - pad && alx < MX_OUTER_BACK + pad) return true;
  if (inRow && alx < MX_INNER_FRONT + pad) return true;
  for (const [bx, bz, br] of maxwellFixturePlan().blocks) if ((lx - bx) ** 2 + (lz - bz) ** 2 < (br + pad) * (br + pad)) return true;
  for (const t of tables) {
    const dx = lx - t.lx;
    const dz = lz - t.lz;
    if (dx * dx + dz * dz < (0.75 + pad) * (0.75 + pad)) return true;
  }
  return false;
}

// ------------------------------------------------------------------
// Canvas texture helpers
// ------------------------------------------------------------------
function corrugatedTex(): THREE.CanvasTexture {
  return canvasTex(256, 64, (g) => {
    for (let x = 0; x < 256; x++) {
      const k = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 8);
      const v = Math.round(188 + k * 52);
      g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
      g.fillRect(x, 0, 1, 64);
    }
    const r = rand(7);
    for (let i = 0; i < 120; i++) {
      g.fillStyle = `rgba(90,70,50,${r() * 0.12})`;
      g.fillRect(r() * 256, r() * 64, 2 + r() * 10, 1 + r() * 3);
    }
  });
}

/**
 * Painted roof steel as the 2024 photographs show it under the roof: a red-oxide orange gone dull and
 * uneven (touch-ups of a fresher coat, chalky patches, dust lying on the upper faces, rust weeping at
 * the joints). Near white, so the material colour sets the hue; tiles every metre (see tiledSteel).
 */
function steelPaintTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#e4e0dc';
    g.fillRect(0, 0, 256, 256);
    const r = rand(311);
    // broad mottling: older and newer coats
    for (let i = 0; i < 70; i++) {
      const cx = r() * 256, cy = r() * 256, rr = 16 + r() * 60;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
      const fresh = r() < 0.35;
      gr.addColorStop(0, fresh ? `rgba(255,236,222,${0.12 + r() * 0.15})` : `rgba(120,100,92,${0.08 + r() * 0.12})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
    // dust and soot, streaky along the member (u runs along its length)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(70,58,50,${r() * 0.16})`;
      g.fillRect(r() * 256, r() * 256, 12 + r() * 70, 1 + r() * 4);
    }
    // rust specks and short weeps
    for (let i = 0; i < 90; i++) {
      const x = r() * 256, y = r() * 256;
      g.fillStyle = `rgba(95,45,20,${0.2 + r() * 0.35})`;
      g.fillRect(x, y, 1 + r() * 3, 1 + r() * 3);
      if (r() < 0.25) {
        g.fillStyle = `rgba(105,55,30,${0.1 + r() * 0.15})`;
        g.fillRect(x, y, 1.5, 6 + r() * 18);
      }
    }
  });
}

/** Brushed stainless sheet: fine horizontal grain, faint fingerprints/smears. */
function brushedSteelTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#b9bec3';
    g.fillRect(0, 0, 256, 256);
    const r = rand(23);
    for (let i = 0; i < 1400; i++) {
      const v = 150 + Math.floor(r() * 90);
      g.fillStyle = `rgba(${v},${v + 3},${v + 6},0.35)`;
      g.fillRect(r() * 256, r() * 256, 20 + r() * 120, 1);
    }
    for (let i = 0; i < 14; i++) {
      const cx = r() * 256, cy = r() * 256, rr = 10 + r() * 30;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
      gr.addColorStop(0, 'rgba(90,85,80,0.12)');
      gr.addColorStop(1, 'rgba(90,85,80,0)');
      g.fillStyle = gr;
      g.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
  });
}

/** 150 mm glazed wall tiles, slightly yellowed, grime in the joints. */
function ceramicWallTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#a9a69d';
    g.fillRect(0, 0, 256, 256);
    const r = rand(41);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const v = 232 + Math.floor((r() - 0.5) * 14);
        g.fillStyle = `rgb(${v},${v - 2},${v - 9})`;
        g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
        const gr = g.createLinearGradient(i * 64, j * 64, i * 64 + 60, j * 64 + 60);
        gr.addColorStop(0, 'rgba(255,255,255,0.25)');
        gr.addColorStop(1, 'rgba(0,0,0,0.05)');
        g.fillStyle = gr;
        g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
      }
  });
}

/** Round-table top (Street View, Maxwell interior): white / light-grey laminate, scuffed. */
function tableTopTex(): THREE.CanvasTexture {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = '#dedcd6';
    g.fillRect(0, 0, 512, 512);
    const r = rand(77);
    for (let i = 0; i < 4000; i++) {
      const v = Math.floor(r() * 40);
      g.fillStyle = `rgba(${190 + v},${188 + v},${182 + v},0.35)`;
      g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2);
    }
    g.lineCap = 'round';
    for (let k = 0; k < 14; k++) {
      // fine scratches from trays and cutlery
      g.strokeStyle = `rgba(170,200,180,${0.06 + r() * 0.12})`;
      g.lineWidth = 0.8 + r() * 2.2;
      g.beginPath();
      let x = r() * 512, y = r() * 512;
      g.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        x += (r() - 0.3) * 50;
        y += (r() - 0.5) * 50;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // polished-dull ring where elbows and trays wear the laminate
    const gr = g.createRadialGradient(256, 256, 120, 256, 256, 256);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.8, 'rgba(110,100,90,0.10)');
    gr.addColorStop(1, 'rgba(60,55,50,0.25)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
  });
}

function whiteTileTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#c9cdd1';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        g.fillStyle = (i + j) % 5 === 0 ? '#eef1f3' : '#f6f7f8';
        g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30);
      }
    g.fillStyle = 'rgba(120,100,70,0.18)';
    g.fillRect(0, 200, 256, 56);
  });
}

function shutterTex(): THREE.CanvasTexture {
  return canvasTex(128, 256, (g) => {
    for (let y = 0; y < 256; y += 8) {
      const grd = g.createLinearGradient(0, y, 0, y + 8);
      grd.addColorStop(0, '#b9bec4');
      grd.addColorStop(0.5, '#9aa0a7');
      grd.addColorStop(1, '#7c838b');
      g.fillStyle = grd;
      g.fillRect(0, y, 128, 8);
    }
    g.fillStyle = '#5b6168';
    g.fillRect(0, 244, 128, 12);
    g.fillStyle = 'rgba(60,50,40,0.15)';
    g.fillRect(0, 200, 128, 44);
  });
}

// ------------------------------------------------------------------
// Geometry batching
// ------------------------------------------------------------------
class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(mat: THREE.Material, geo: THREE.BufferGeometry, m: THREE.Matrix4) {
    const g = geo.index ? geo : geo;
    g.applyMatrix4(m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat)!.push(g);
  }
  flush(parent: THREE.Object3D, shadows = true) {
    for (const [mat, geos] of this.parts) {
      const merged = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.parts.clear();
  }
}

/**
 * Maxwell's close-up zones (hall-local): the two halves across by 6 bands of 12 m along (few zones
 * keep the stand-in's draw calls down). hawker/maxwellDressing.ts swaps the simple
 * stall props and table food of a zone for its detailed dressing while the camera is near it.
 */
export { MX_TABLE_COLOURS };
export const MX_STOOL_COLOUR = MX_STOOL_COLOURS[0];
/** most people the hall seats at its tables (the old fixed crowd) */
export const MX_MAX_DINERS = 62;
/**
 * Who sits where. The old crowd: the first MX_MAX_DINERS candidate seats in table order. With the crowd director
 * (heroCrowd) the share of seats taken follows the hour (crowdPlan.hawkerOccupancy), spread over the whole hall
 * by the seat hash and capped per tier. Both the hall and its table dressing call this, so the food on a table
 * always matches the people at it. Returns the dinerAt test and the seat hash below which a seat is taken.
 */
export function mxSeating(): { dinerAt: (s: number, h: number) => boolean; occupied: number } {
  if (!heroCrowdOn()) {
    let n = 0;
    return { dinerAt: () => n++ < MX_MAX_DINERS, occupied: 0.3 };
  }
  const { hour, day } = crowdClock(location.search, false);
  const tier = new URLSearchParams(location.search).get('tier') ?? new URLSearchParams(location.search).get('gfx');
  const cap = HAWKER_SEAT_CAP[tier === 'low' || tier === 'high' ? tier : 'medium'];
  const occupied = Math.min(hawkerOccupancy(hour, day), cap / MX_SEATS);
  return { dinerAt: () => true, occupied };
}
/** seats in the hall: 144 round tables of four */
const MX_SEATS = 576;
/**
 * Which top colour a table has (index into MX_TABLE_COLOURS). In the 2024 photographs the hall is
 * nearly all orange tables, with green ones in the end bays.
 */
export function mxTableColour(tx: number, tz: number): number {
  const h = Math.abs(Math.sin(tx * 3.7 + tz * 11.3) * 9137.7) % 1;
  return Math.abs(tz) > 30 || h < 0.08 ? 0 : 1;
}
export const MX_ZONE_COLS = [-20, 0, 20];
export const MX_ZONE_Z0 = -36;
export const MX_ZONE_BAND = 12;
export const MX_ZONE_COUNT = 12;
export function mxZone(x: number, z: number): number {
  const c = x < 0 ? 0 : 1;
  const b = Math.max(0, Math.min(5, Math.floor((z - MX_ZONE_Z0) / MX_ZONE_BAND)));
  return b * 2 + c;
}
/** Distance (hall-local, x-z) from a point to a zone's rectangle. */
export function mxZoneDist(zone: number, x: number, z: number): number {
  const c = zone % 2, b = Math.floor(zone / 2);
  const x0 = MX_ZONE_COLS[c], x1 = MX_ZONE_COLS[c + 1];
  const z0 = MX_ZONE_Z0 + b * MX_ZONE_BAND, z1 = z0 + MX_ZONE_BAND;
  const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
  const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
  return Math.hypot(dx, dz);
}
/** A Batch per zone (by each part's origin); flushed into one group per zone, named `mxZone:<n>`. */
class ZonedBatch {
  private zones = new Map<number, Batch>();
  add(mat: THREE.Material, geo: THREE.BufferGeometry, m: THREE.Matrix4) {
    const z = mxZone(m.elements[12], m.elements[14]);
    let b = this.zones.get(z);
    if (!b) this.zones.set(z, (b = new Batch()));
    b.add(mat, geo, m);
  }
  flush(parent: THREE.Object3D, shadows = true) {
    const groups = new Map<number, THREE.Group>();
    const group = (z: number) => {
      let g = groups.get(z);
      if (!g) {
        g = new THREE.Group();
        g.name = `mxZone:${z}`;
        g.userData.mxZone = z;
        groups.set(z, g);
        parent.add(g);
      }
      return g;
    };
    // loose meshes already in the parent (fridge fronts) join the zone they stand in
    for (const o of [...parent.children]) if (!(o.userData.mxZone >= 0)) group(mxZone(o.position.x, o.position.z)).add(o);
    for (const [z, b] of this.zones) b.flush(group(z), shadows);
    this.zones.clear();
  }
}

/** a box whose texture repeats every metre along its length (x) and wraps around its section */
function tiledSteel(l: number, h: number, d: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(l, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // face order +x, -x, +y, -y, +z, -z: the long faces carry u along the length
  const dims: [number, number][] = [[d, h], [d, h], [l, d], [l, d], [l, h], [l, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, uv.getX(f * 4 + k) * dims[f][0], (uv.getY(f * 4 + k) * dims[f][1]) / Math.max(0.25, dims[f][1]) * 0.25 + f * 0.17);
  // no end caps: the ends of a member are buried in its joints (8 triangles, not 12)
  g.setIndex(Array.from(g.index!.array).slice(12));
  g.clearGroups();
  return g;
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
function mat4(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

/** Where everything hangs under the roof (hawker/hallRoof.ts), for the hall and the close-up dressing alike. */
export function maxwellRoofPlan(heroes: MaxwellStallConfig[] = MAXWELL_HERO_STALLS): RoofPlan {
  return roofPlan({
    floor: MX_FLOOR,
    eave: EAVE,
    halfLen: HALL_HALF_LEN,
    aisle: AISLE_CENTER,
    trussStep: 3.05,
    rowStart: MX_ROW_START,
    rowEnd: MX_ROW_END,
    stalls: maxwellStallLayout(heroes).map((L) => ({ x: L.row.frontX, z: L.lz, facing: L.row.facing, slotW: SLOT_W })),
  });
}

/** Centres of the hall's tables (hall-local): two columns down each aisle, one down each side corridor. */
const TABLE_RUNS: [number, number[], number, number][] = [
  [-AISLE_CENTER, [-1.6, 1.6], 13, 2.6],
  [AISLE_CENTER, [-1.6, 1.6], 13, 2.6],
  [-17.45, [0], 10, 7.4],
  [17.45, [0], 10, 7.4],
];
export function maxwellTableSpots(): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (const [ac, cols, kN, k0] of TABLE_RUNS) for (const col of cols) for (let k = 0; k < kN; k++) for (const half of [-1, 1]) out.push({ x: ac + col, z: half * (k0 + k * 2.5) });
  return out;
}
let fixtureCache: FixturePlan | null = null;
/** Where the loose fixtures and left-about things stand (hawker/hallFixtures.ts). */
export function maxwellFixturePlan(): FixturePlan {
  return (fixtureCache ??= fixturePlan({ floor: MX_FLOOR, aisle: AISLE_CENTER, rowEnd: MX_ROW_END, units: maxwellStallLayout(MAXWELL_HERO_STALLS), tables: maxwellTableSpots() }));
}

let nightHook: ((on: boolean) => void) | null = null;
/**
 * Evening state of the hall's stalls: the stalls that shut for the evening (maxwellStalls
 * shutsInEvening, 45% of the unnamed open ones) get their shutters down and their lightboxes off.
 * Nothing else changes; light levels are the lighting system's business.
 */
export function setMaxwellNight(on: boolean) {
  nightHook?.(on);
}

export function buildMaxwellHall(mg: THREE.Group, stallConfigs: MaxwellStallConfig[], out: MaxwellHallOutputs) {
  const B = new Batch();
  // stall props and table food: the far LOD of hawker/maxwellDressing.ts
  const BL = new ZonedBatch();
  const lod = new THREE.Group();
  lod.name = 'maxwellStallLod';
  mg.add(lod);
  out.stallLod = lod;
  const F = MX_FLOOR;

  // ---------------- Materials ----------------
  // Red-oxide orange, sampled under the roof in 2024 (02), (05), (06), (08): median about (106, 55, 20) in
  // shade, a duller and yellower orange than the saturated #c4581f this was; paint, so not metallic
  const steelTex = steelPaintTex();
  steelTex.wrapS = steelTex.wrapT = THREE.RepeatWrapping;
  const orangeSteel = new THREE.MeshStandardMaterial({ color: '#bc7040', map: steelTex, roughness: 0.74, metalness: 0.0 });
  orangeSteel.name = 'mxRoofSteel';
  // the purlins carry a later coat: a little lighter and cleaner
  const purlinSteel = new THREE.MeshStandardMaterial({ color: '#c67a48', map: steelTex, roughness: 0.7, metalness: 0.0 });
  const corrTex = corrugatedTex();
  corrTex.repeat.set(10, 1);
  const zincMat = new THREE.MeshStandardMaterial({ map: corrTex, color: '#eceae4', roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide });
  // the underside as the hall sees it: the same corrugation in shade, a mid grey that never outshines the trusses
  const zincUnder = new THREE.MeshStandardMaterial({ map: corrTex, color: '#8f9190', roughness: 0.75, metalness: 0.05 });
  const zincFaces = [zincMat, zincMat, zincMat, zincUnder, zincMat, zincMat];
  // exterior dressing: cream plaster fascias/gables, dark-grey column plinths
  const creamMat = new THREE.MeshStandardMaterial({ color: '#efe3c6', roughness: 0.78 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#4b4a48', roughness: 0.7 });
  const skylightMat = new THREE.MeshStandardMaterial({ color: '#dfe9ee', emissive: '#dff1ff', emissiveIntensity: 0.3, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  // emitters at their real brightness in the hall's reflection probe (maxwellDressing.ts captureProbe), not on screen
  skylightMat.userData.probeBoost = 10;
  skylightMat.name = 'mxSkylight';
  const lampBodyMat = new THREE.MeshStandardMaterial({ color: '#ece4cf', roughness: 0.5 });
  const fanWhite = new THREE.MeshStandardMaterial({ color: '#f2f2f0', roughness: 0.45 });
  const blackIron = new THREE.MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.5, metalness: 0.5 });
  // stall fronts: brushed stainless pilasters and fascias (was timber-brown)
  const pilasterMat = new THREE.MeshStandardMaterial({ map: brushedSteelTex(), color: '#e4e7ea', roughness: 0.34, metalness: 0.62 });
  // stall-block end walls: glazed 150 mm tiles at real scale
  const endTile = (w: number) => {
    const t = ceramicWallTex();
    t.repeat.set((w + 0.1) / 0.6, 2.3 / 0.6);
    return new THREE.MeshStandardMaterial({ map: t, color: '#e8d9b8', roughness: 0.3, envMapIntensity: 0.6 });
  };
  const stallCeilMat = new THREE.MeshStandardMaterial({ color: '#c9c6bd', roughness: 0.85, envMapIntensity: 0.5 });
  const wTile = whiteTileTex();
  // decades-old kitchen tiles: slightly yellowed, and the enclosed stall sees little sky
  const stallWallMat = new THREE.MeshStandardMaterial({ map: wTile, color: '#e6e0d3', roughness: 0.45, envMapIntensity: 0.55 });
  const backTileMat = (() => {
    const t = canvasTex(256, 512, (g) => {
      g.fillStyle = '#9c8f78';
      g.fillRect(0, 0, 256, 512);
      const rr = rand(57);
      for (let y = 0; y < 512; y += 32)
        for (let x = 0; x < 256; x += 32) {
          const v = (rr() - 0.5) * 14;
          g.fillStyle = `rgb(${226 + v},${206 + v},${170 + v})`;
          g.fillRect(x + 1.5, y + 1.5, 29, 29);
        }
      const gr = g.createLinearGradient(0, 380, 0, 512);
      gr.addColorStop(0, 'rgba(70,55,40,0)');
      gr.addColorStop(1, 'rgba(70,55,40,0.4)');
      g.fillStyle = gr;
      g.fillRect(0, 380, 256, 132);
      for (let i = 0; i < 25; i++) {
        g.fillStyle = `rgba(80,65,45,${0.05 + rr() * 0.08})`;
        g.fillRect(rr() * 256, 100 + rr() * 300, 2 + rr() * 3, 30 + rr() * 90);
      }
    });
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(SLOT_W / 1.2, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 });
  })();
  const pipeMat = new THREE.MeshStandardMaterial({ color: '#8a8f93', metalness: 0.6, roughness: 0.4 });
  const stainless = new THREE.MeshStandardMaterial({ map: brushedSteelTex(), color: '#eef1f4', metalness: 0.72, roughness: 0.3 });
  // display-case glass: nearly clear, read through its reflections and the steel frame round it
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#f4fbff', transparent: true, opacity: 0.06, roughness: 0.02, metalness: 0, transmission: 0, specularIntensity: 1, envMapIntensity: 1.6, depthWrite: false });
  const fridgeMat = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.35 });
  const fridgeGlass = new THREE.MeshStandardMaterial({ color: '#9fd8ff', emissive: '#bfe7ff', emissiveIntensity: 0.35, roughness: 0.1 });
  const crateCols = ['#d63031', '#0984e3', '#fdcb6e', '#00b894'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  const signFrameMat = new THREE.MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.4, metalness: 0.4 });
  // each open stall's ceiling tube (the close-up dressing has the same tube at the same spot); its light is
  // evaluated in maxwellLight.ts
  const shTex = shutterTex();
  const shutterMat = new THREE.MeshStandardMaterial({ map: shTex, roughness: 0.55, metalness: 0.45 });
  // Commons photos 2024 (05) and 2025-09-12: glossy green or orange moulded table tops with the
  // same colour rim, black pedestals, and yellow stools on their own posts
  // moulded gel-coat tops: the photographs show the roof lamps and the truss as soft streaks in them
  const tableMats = MX_TABLE_COLOURS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.16, side: THREE.DoubleSide }));
  // these reflect the hall probe (maxwellLight.ts setHallEnv)
  for (const m of [...tableMats, glassMat, pilasterMat]) m.userData.hallEnv = true;
  const stoolYellow = new THREE.MeshStandardMaterial({ color: MX_STOOL_COLOUR, roughness: 0.35 });
  const provTable = new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.5, metalness: 0.4 });
  const provBlue = new THREE.MeshStandardMaterial({ color: '#2a4fa0', roughness: 0.5 });
  const provBag = new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.3, transparent: true, opacity: 0.85 });
  const provCarton = new THREE.MeshStandardMaterial({ color: '#b68a5a', roughness: 0.9 });
  const provCartonW = new THREE.MeshStandardMaterial({ color: '#ece6da', roughness: 0.85 });
  const provJar = new THREE.MeshStandardMaterial({ color: '#d9a35a', roughness: 0.25, transparent: true, opacity: 0.8 });
  const provLidR = new THREE.MeshStandardMaterial({ color: '#c62a22', roughness: 0.4 });
  const provLidG = new THREE.MeshStandardMaterial({ color: '#2e8a3e', roughness: 0.4 });
  const provBack = new THREE.MeshStandardMaterial({ color: '#8a7a62', roughness: 0.8 });
  const riceMat = new THREE.MeshStandardMaterial({ color: '#f6f0dc', roughness: 0.8 });
  const chickenMat = new THREE.MeshStandardMaterial({ color: '#f1d08a', roughness: 0.5 });
  const duckMat = new THREE.MeshStandardMaterial({ color: '#7e2a12', roughness: 0.35 });
  const wokMat = new THREE.MeshStandardMaterial({ color: '#1a1714', metalness: 0.7, roughness: 0.4 });

  // ---------------- Floors ----------------
  // 30 cm tiles on one atlas, cut on the tile grid; wear per vertex; stains, wet patches, covers
  // and floor traps as decals (hawker/hallFloor.ts). The stalls and tables are known further down,
  // so the marks are placed at the end of the build (floorMarks).
  const floorPlan: HallPlan = { hx: 19.5, hz: HALL_HALF_LEN, inner: MX_INNER_FRONT, outer: MX_OUTER_FRONT, outerBack: MX_OUTER_BACK, rowStart: MX_ROW_START, rowEnd: MX_ROW_END, aisle: AISLE_CENTER };
  {
    const f = new THREE.Mesh(hallFloorGeometry(floorPlan), hallFloorMaterial(bakeHallFloor()));
    // glazed quarry tiles: a soft sheen with the tables and stall lights in it (Commons 2024-05-14)
    (f.material as THREE.Material).userData.hallEnv = true;
    f.position.y = F + 0.006;
    f.receiveShadow = true;
    f.name = 'mxFloor';
    mg.add(f);
  }

  // ---------------- Roof structure ----------------
  // Truss members are rolled angles (photographs: light L sections, chords as two angles back to back),
  // not solid square bars: a leg in the truss plane and one across it. t is the leg width.
  const seg = (mat: THREE.Material, x1: number, y1: number, x2: number, y2: number, z: number, t = 0.16) => {
    const L = Math.hypot(x2 - x1, y2 - y1);
    const a = Math.atan2(y2 - y1, x2 - x1);
    const leg = Math.max(0.06, t * 0.62), th = 0.012, len = L + leg * 0.4;
    const m = mat4((x1 + x2) / 2, (y1 + y2) / 2, z, 0, 0, a);
    const double = t >= 0.16;
    // the web leg (two back to back with the gusset gap read as one thicker plate) and the flange
    // legs across the plane as one plate at the lower edge: two boxes a member
    if (t <= 0.11) {
      // the light web members: from the floor an angle this small reads as a bar (one box keeps the far level in budget)
      B.add(mat, tiledSteel(len, leg, leg * 0.7), m);
      return;
    }
    B.add(mat, tiledSteel(len, leg, double ? th * 3 : th), m);
    B.add(mat, tiledSteel(len, th, double ? leg * 1.8 + th * 3 : leg * 0.9), m.clone().multiply(mat4(0, -leg / 2 + th / 2, double ? 0 : leg * 0.45)));
  };
  const bays = [-7.75, 7.75];
  const halfSpan = 7.95;
  const yb = F + EAVE;
  const yr = yb + RISE;
  const rafterY = (dx: number) => yb + RISE * (1 - Math.abs(dx) / halfSpan);
  for (const bx of bays) {
    for (let tz = -HALL_HALF_LEN; tz <= HALL_HALF_LEN + 0.01; tz += 3.05) {
      // bottom chord + rafters
      seg(orangeSteel, bx - halfSpan, yb, bx + halfSpan, yb, tz, 0.2);
      seg(orangeSteel, bx - halfSpan, yb, bx, yr, tz, 0.2);
      seg(orangeSteel, bx, yr, bx + halfSpan, yb, tz, 0.2);
      // king post, verticals, diagonals (Howe pattern) + gusset plates
      seg(orangeSteel, bx, yb, bx, yr, tz, 0.13);
      for (const s of [-1, 1]) {
        for (const d of [2.65, 5.3]) seg(orangeSteel, bx + s * d, yb, bx + s * d, rafterY(d), tz, 0.11);
        seg(orangeSteel, bx + s * 5.3, yb, bx + s * 2.65, rafterY(2.65), tz, 0.1);
        seg(orangeSteel, bx + s * 2.65, yb, bx, yr, tz, 0.1);
        seg(orangeSteel, bx + s * 7.6, yb, bx + s * 5.3, rafterY(5.3), tz, 0.1);
        // gusset plates: a face each side of the truss (the 10 mm edge is never seen)
        for (const d of [0, 2.65, 5.3]) for (const f of [0, Math.PI]) B.add(orangeSteel, new THREE.PlaneGeometry(0.42, 0.42), mat4(bx + s * d, yb, tz + (f ? -0.02 : 0.02), 0, f, 0));
      }
      // columns under each truss end
      if (Math.abs(tz) < HALL_HALF_LEN - 0.5 || true) {
        for (const cx of [bx - halfSpan + 0.1, bx + halfSpan - 0.1]) {
          B.add(orangeSteel, new THREE.BoxGeometry(0.3, EAVE, 0.3), mat4(cx, F + EAVE / 2, tz));
        }
      }
    }
    // purlins + roof sheets + ridge skylight
    for (const s of [-1, 1]) {
      for (const d of [0.9, 2.0, 3.3, 4.6, 5.9, 7.2]) {
        // a lipped channel purlin on cleats: web and two flanges
        const pz = HALL_HALF_LEN * 2;
        B.add(purlinSteel, tiledSteel(pz, 0.14, 0.006).rotateY(Math.PI / 2), mat4(bx + s * d, rafterY(d) + 0.17, 0));
        for (const fy of [-0.07, 0.07]) B.add(purlinSteel, tiledSteel(pz, 0.006, 0.06).rotateY(Math.PI / 2), mat4(bx + s * d + 0.03 * s, rafterY(d) + 0.17 + fy, 0));
      }
      const slope = Math.atan2(RISE, halfSpan);
      const len = Math.hypot(halfSpan + 0.6, RISE);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, HALL_HALF_LEN * 2 + 1.2), zincFaces);
      sheet.position.set(bx + s * (halfSpan + 0.6) * 0.5, yb + RISE * 0.5 + 0.27, 0);
      sheet.rotation.z = -s * slope;
      sheet.castShadow = true;
      sheet.receiveShadow = true;
      mg.add(sheet);
      // skylight strip just below the ridge
      const sky = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, HALL_HALF_LEN * 2 - 2), skylightMat);
      sky.position.set(bx + s * 0.8, rafterY(0.8) + 0.3, 0);
      sky.rotation.z = -s * slope;
      mg.add(sky);
    }
    // ridge cap
    B.add(zincMat, new THREE.BoxGeometry(0.5, 0.12, HALL_HALF_LEN * 2 + 1.2), mat4(bx, yr + 0.34, 0));
    // gable-end cladding above the bottom chord
    for (const ez of [-HALL_HALF_LEN - 0.3, HALL_HALF_LEN + 0.3]) {
      const sh = new THREE.Shape();
      sh.moveTo(-halfSpan, 0);
      sh.lineTo(halfSpan, 0);
      sh.lineTo(0, RISE + 0.25);
      sh.closePath();
      const gm = new THREE.Mesh(new THREE.ShapeGeometry(sh), creamMat);
      (gm.material as THREE.Material).side = THREE.DoubleSide;
      gm.position.set(bx, yb + 0.1, ez);
      mg.add(gm);
      // orange rake trims along both gable edges
      const rake = Math.hypot(halfSpan, RISE + 0.25);
      const ra = Math.atan2(RISE + 0.25, halfSpan);
      for (const sx of [-1, 1]) {
        B.add(orangeSteel, new THREE.BoxGeometry(rake + 0.3, 0.32, 0.16), mat4(bx + (sx * halfSpan) / 2, yb + 0.1 + (RISE + 0.25) / 2 + 0.05, ez + Math.sign(ez) * 0.08, 0, 0, -sx * ra));
      }
      // fascia board
      B.add(creamMat, new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.85, 0.16), mat4(bx, yb - 0.25, ez + Math.sign(ez) * 0.06));
      B.add(orangeSteel, new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.12, 0.2), mat4(bx, yb - 0.62, ez + Math.sign(ez) * 0.08));
    }
  }
  // Columns at the stall lines (2024-05-14 (02), (05), (06)): orange square steel columns stand on the pilaster
  // line between two stalls, one every second stall, up to an orange beam that runs along each stall line at
  // the trusses' bottom chord; the aisle trusses bear on it. (Earlier passes had columns only behind the stalls.)
  {
    const lines = [-MX_OUTER_FRONT, -MX_INNER_FRONT, MX_INNER_FRONT, MX_OUTER_FRONT];
    for (const fx of lines) {
      const inward = Math.sign(fx) * (Math.abs(fx) === MX_OUTER_FRONT ? 1 : -1); // toward the stall's inside
      const cx = fx + inward * 0.13;
      for (const half of [-1, 1]) {
        for (let k = 0; k <= 13; k += 2) {
          const z = half * (MX_ROW_START + k * SLOT_W);
          B.add(orangeSteel, tiledSteel(EAVE - 0.05, 0.22, 0.22).rotateZ(Math.PI / 2), mat4(cx, F + (EAVE - 0.05) / 2, z));
          // base plate and a cap plate under the beam
          B.add(orangeSteel, new THREE.BoxGeometry(0.34, 0.02, 0.34), mat4(cx, F + 0.01, z));
          B.add(orangeSteel, new THREE.BoxGeometry(0.3, 0.02, 0.3), mat4(cx, F + EAVE - 0.4, z));
        }
      }
      // the beam along the line, an I section read as web and two flanges
      const len = (MX_ROW_END + 0.6) * 2;
      B.add(orangeSteel, tiledSteel(len, 0.36, 0.012).rotateY(Math.PI / 2), mat4(cx, F + EAVE - 0.2, 0));
      for (const fy of [-0.17, 0.17]) B.add(orangeSteel, tiledSteel(len, 0.014, 0.18).rotateY(Math.PI / 2), mat4(cx, F + EAVE - 0.2 + fy, 0));
    }
  }
  // lean-to perimeter walkway roofs
  for (const s of [-1, 1]) {
    const x0 = s * 15.7;
    const x1 = s * 20.4;
    for (let tz = -HALL_HALF_LEN; tz <= HALL_HALF_LEN + 0.01; tz += 6.1) {
      seg(orangeSteel, x0, yb, x1, yb - 0.7, tz, 0.16);
      B.add(orangeSteel, new THREE.BoxGeometry(0.4, EAVE - 0.7, 0.4), mat4(s * 20.1, F + (EAVE - 0.7) / 2, tz));
      B.add(plinthMat, new THREE.BoxGeometry(0.5, 1.05, 0.5), mat4(s * 20.1, F + 0.52, tz));
    }
    const len = Math.hypot(x1 - x0, 0.7) + 0.4;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, HALL_HALF_LEN * 2 + 1.2), zincFaces);
    sheet.position.set((x0 + x1) / 2, yb - 0.35 + 0.15, 0);
    sheet.rotation.z = s * Math.atan2(0.7, Math.abs(x1 - x0)) * -1 * -1;
    sheet.rotation.z = -s * -Math.atan2(0.7, 4.7);
    sheet.castShadow = true;
    mg.add(sheet);
    B.add(creamMat, new THREE.BoxGeometry(0.2, 0.8, HALL_HALF_LEN * 2 + 1.2), mat4(s * 20.5, yb - 1.0, 0));
    B.add(orangeSteel, new THREE.BoxGeometry(0.24, 0.12, HALL_HALF_LEN * 2 + 1.2), mat4(s * 20.5, yb - 1.36, 0));
  }
  // lean-to ends: cream fascia returns across the walkway ends
  for (const s of [-1, 1]) for (const ez of [-HALL_HALF_LEN - 0.6, HALL_HALF_LEN + 0.6]) {
    B.add(creamMat, new THREE.BoxGeometry(4.9, 0.8, 0.16), mat4(s * 18.05, yb - 1.0, ez));
  }
  buildMaxwellExterior(mg, B, { orangeSteel, creamMat, plinthMat, F, yb, halfLen: HALL_HALF_LEN });

  // (the hall is lit by one analytic field in its own materials, maxwellLight.ts: no point lights here)

  // ---------------- Stalls ----------------
  const menuCache = new Map<StallDef, THREE.MeshStandardMaterial>();
  const menuMat = (d: StallDef, seed: number) => {
    let m = menuCache.get(d);
    if (!m) {
      const t = paintMenuBoard(d, seed);
      m = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.5, roughness: 0.4 });
      m.name = 'mxEndPoster';
      menuCache.set(d, m);
    }
    return m;
  };

  // ---- prop materials ----
  const pm = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });

  // Glass-front drinks fridge interior (rows of cans and bottles), painted once
  const fridgeInteriorTex = canvasTex(128, 256, (g) => {
      g.fillStyle = '#dfefff';
      g.fillRect(0, 0, 128, 256);
      const cols = ['#d8202a', '#f2c418', '#2a6ad8', '#1a9a4a', '#f07a1a', '#ffffff', '#7a2ad8', '#202020'];
      const r = rand(77);
      for (let shelf = 0; shelf < 5; shelf++) {
        const y0 = 34 + shelf * 44;
        for (let i = 0; i < 7; i++) {
          const c = cols[Math.floor(r() * cols.length)];
          const tall = r() < 0.3;
          g.fillStyle = c;
          g.fillRect(6 + i * 17, y0 - (tall ? 34 : 24), 13, tall ? 34 : 24);
          g.fillStyle = 'rgba(255,255,255,0.45)';
          g.fillRect(8 + i * 17, y0 - (tall ? 32 : 22), 3, tall ? 30 : 20);
        }
        g.fillStyle = '#9aa4ad';
        g.fillRect(0, y0, 128, 3);
      }
      // the header band without lettering: from afar it reads as the brand strip; the words are the close-up
      // dressing's (a painted 'ICE COLD' was legible from across the aisle and looked like a sticker on a box)
      g.fillStyle = '#b5161b';
      g.fillRect(0, 0, 128, 22);
    });
  const fridgeInteriorMat = new THREE.MeshStandardMaterial({ map: fridgeInteriorTex, emissive: '#ffffff', emissiveMap: fridgeInteriorTex, emissiveIntensity: 0.45, roughness: 0.3 });
  fridgeInteriorMat.name = 'mxFridgeFront';
  const halalStickerMat = new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (g) => drawHalalBadge(g, 64, 64, 60)),
    transparent: true,
    alphaTest: 0.2,
  });

  // ---- steam and smoke over the woks and pots: soft camera-facing sprites (hawker/steam.ts), one draw ----
  const puffs: SteamSource[] = [];
  const addPuffs = (at: (x: number, z: number) => { lx: number; lz: number }, x: number, z: number, y: number, n: number, smoke = 0, size = 1) => {
    for (let k = 0; k < n && puffs.length < 120; k++) {
      const sp = at(x + (k - (n - 1) / 2) * 0.28, z);
      const wp = maxwellLocalToWorldXZ(sp.lx, sp.lz);
      puffs.push({ x: wp.x, y: F + y, z: wp.z, n: 2, smoke, size });
    }
  };

  const rnd = rand(2024);
  const stallFlat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  const stallTubes: { lx: number; y: number; lz: number }[] = [];
  const NS = new Batch(); // shutters of the stalls that close for the evening
  // Which unit sells what (heroes, the open mix, spare units) is decided in maxwellStalls.ts, so
  // the ordering layer (src/food) sees exactly the stalls built here.
  const layout = maxwellStallLayout(stallConfigs);
  const bayKit = makeBayShell(layout);
  let workerCount = 0;

  const HEADSCARVES = ['#1f3f6e', '#6a1b4d', '#2e6b45', '#4e342e', '#111111', '#7b5ea7', '#a33b3b'];
  const attireFor = (d: StallDef, female: boolean, r: () => number): Attire => {
    if (d.cuisine === 'malay' || (d.halal && d.cuisine !== 'indian')) {
      return female ? { headscarf: HEADSCARVES[Math.floor(r() * HEADSCARVES.length)], apron: '#f4f1ea' } : r() < 0.5 ? { cap: '#141414' } : { apron: '#2e6b45' };
    }
    if (d.cuisine === 'indian') return female ? { apron: '#7a1f1f' } : r() < 0.5 ? { cap: '#f4f4f4' } : {};
    if (d.cuisine === 'western') return { apron: '#1a1a1a', cap: r() < 0.5 ? '#1a1a1a' : undefined };
    return r() < 0.6 ? { apron: r() < 0.5 ? '#f4f1ea' : '#1f4f8a' } : {};
  };

  for (const L of layout) {
    {
      {
        const row = L.row;
        const lz = L.lz;
        const theta = row.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
        const hero = L.hero;
        const base = mat4(row.frontX, F, lz, 0, theta, 0);
        const P = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
          B.add(mat, geo, base.clone().multiply(mat4(x, y, z, rx, ry, rz)));
        // the stall's counter and props: far LOD, hidden while the close-up dressing is built (hawker/maxwellDressing.ts)
        const PL: FarPL = (geo, col, x, y, z, rx = 0, ry = 0, rz = 0) => {
          // every far prop is its colour per vertex in ONE material (a zone of stalls is one draw call); glass is left out
          if (col === FAR_GLASS) return;
          BL.add(stallFlat, tint(geo, col.color), base.clone().multiply(mat4(x, y, z, rx, ry, rz)));
        };
        const local = (x: number, z: number) => {
          // stall-local (x along width, z toward aisle) -> Maxwell-local
          const lx2 = row.frontX + Math.sin(theta) * z + Math.cos(theta) * x;
          const lz2 = lz + Math.cos(theta) * z - Math.sin(theta) * x;
          return { lx: lx2, lz: lz2 };
        };
        const unit = L.unit;
        const def: StallDef = L.def;
        const closed = L.closed;
        const provision = L.provision;
        const seed = L.seed;

        // the bay's always-drawn layer: cubicle, pilasters, fascia lightbox, menu boards, tubes or
        // the shutter (hawker/stallBay.ts)
        const shellAdd: ShellAdd = (mat, geo, m) => B.add(mat, geo, base.clone().multiply(m));
        const evening = shutsInEvening(L);
        const shell = emitBayShell(shellAdd, bayKit, L, { evening });
        // its shutter, drawn only at night (setMaxwellNight)
        if (evening) emitBayShutter((mat, geo, m) => NS.add(mat, geo, base.clone().multiply(m)), bayKit);
        for (const [tx, ty, tz] of shell.tubes) {
          const q = local(tx, tz);
          stallTubes.push({ lx: q.lx, y: F + ty, lz: q.lz });
        }
        if (Math.abs(row.frontX) > 10) {
          // back of the outer stalls, facing the perimeter corridor (Street View): beige tiles,
          // grime at the base, a water pipe and taps
          const bw = new THREE.PlaneGeometry(SLOT_W, 3.0);
          bw.rotateY(Math.PI);
          P(bw, backTileMat, 0, 1.5, -3.0);
          P(new THREE.CylinderGeometry(0.025, 0.025, SLOT_W, 6).rotateZ(Math.PI / 2), pipeMat, 0, 1.15, -3.05);
          P(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), pipeMat, 0.4, 1.05, -3.06);
        }
        // crates, coconuts, cartons, trolleys out in the aisle (open and shut stalls alike)
        emitSpillFar((geo, colour, m) => BL.add(stallFlat, tint(geo, colour), base.clone().multiply(m)), baySpill(L));
        if (closed) continue;
        void provision;
        void unit;

        emitBayFarKit(PL, L, {
          // a grey colour marks charcoal smoke (satay, grill); steam otherwise
          puffs: (x, z, y, n, c, sc) => addPuffs(local, x, z, y, n, c ? 1 : 0, sc ?? 1),
          fridgeFront: (m) => {
            const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.4), fridgeInteriorMat);
            fp.applyMatrix4(base.clone().multiply(m));
            lod.add(fp);
          },
          sticker: (m, size) => {
            const st = new THREE.Mesh(new THREE.PlaneGeometry(size, size), halalStickerMat);
            st.applyMatrix4(base.clone().multiply(m));
            mg.add(st);
          },
          rnd,
        });
        emitBayFarExtras((geo, colour, m) => BL.add(stallFlat, tint(geo, colour), base.clone().multiply(m)), L);

        if (hero) {
          // cook behind the counter
          const ck = local(0.1, -1.25);
          const w = maxwellLocalToWorldXZ(ck.lx, ck.lz);
          out.hawkerCooks.push({ x: w.x, y: F, z: w.z, heading: MAXWELL_ROT_Y + theta, female: hero.femaleCook, outfit: out.hawkerCooks.length, cuisine: def.cuisine, attire: attireFor(def, hero.femaleCook, rnd) });
          const as = local(-0.85, -1.4);
          const aw = maxwellLocalToWorldXZ(as.lx, as.lz);
          out.hawkerStanding.push({ x: aw.x, y: F, z: aw.z, heading: MAXWELL_ROT_Y + theta, female: !hero.femaleCook, outfit: 40 + out.hawkerStanding.length, talk: true, cuisine: def.cuisine, attire: attireFor(def, !hero.femaleCook, rnd) });
          addPuffs(local, 0.1, -2.4, 1.2, 2);
          // the queue (the chicken rice stall's is the long one)
          const isTianTian = hero.cnTitle.includes('天鲜');
          const qLen = isTianTian ? 8 : 2 + Math.floor(rnd() * 2);
          const qDir = lz >= 0 ? 1 : -1;
          for (let q = 0; q < qLen; q++) {
            const qx = row.frontX + row.facing * 0.85;
            const qz = lz + qDir * q * 0.82; // a real queue's spacing: room for a phone held in front
            const qw = maxwellLocalToWorldXZ(qx, qz);
            out.hawkerStanding.push({
              x: qw.x,
              y: F,
              z: qw.z,
              heading: MAXWELL_ROT_Y + theta + Math.PI + (q === 0 ? 0 : (rnd() - 0.5) * 0.6),
              female: rnd() < 0.5,
              outfit: 60 + out.hawkerStanding.length,
              talk: false,
            });
          }
        } else if (workerCount < 30 && rnd() < 0.72) {
          workerCount++;
          const female = rnd() < 0.5;
          const wk = local((rnd() - 0.5) * 1.2, -1.3);
          const ww = maxwellLocalToWorldXZ(wk.lx, wk.lz);
          out.hawkerStanding.push({ x: ww.x, y: F, z: ww.z, heading: MAXWELL_ROT_Y + theta + (rnd() - 0.5) * 0.8, female, outfit: 100 + workerCount, talk: rnd() < 0.5, cuisine: def.cuisine, attire: attireFor(def, female, rnd) });
          if (rnd() < 0.4) {
            const cu = local((rnd() - 0.5) * 1.4, 0.75);
            const cw = maxwellLocalToWorldXZ(cu.lx, cu.lz);
            out.hawkerStanding.push({ x: cw.x, y: F, z: cw.z, heading: MAXWELL_ROT_Y + theta + Math.PI, female: rnd() < 0.5, outfit: 140 + workerCount, talk: false });
          }
        }
      }
    }
  }
  const menuVariants = layout.filter((L, i) => !L.closed && i % 17 === 3).slice(0, 6).map((L) => menuMat(L.def, L.seed));
  // row ends (they face the cross aisle and the hall's ends): the corner unit opens on its side as
  // well, under a second lightbox with its own name (hawker/stallBay.ts emitBaySide)
  {
    const rows = new Map<number, MaxwellUnit[]>();
    for (const U of layout) {
      const k = U.row.frontX;
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k)!.push(U);
    }
    const endZ = MX_ROW_START + maxwellStallSlotCenters().length * SLOT_W;
    for (const [fx, list] of rows) {
      const facing = list[0].row.facing;
      const depth = Math.abs(fx) > 7.5 ? MX_OUTER_BACK - MX_OUTER_FRONT : MX_INNER_FRONT - 0.1;
      const cxh = fx - facing * depth / 2; // the middle of the unit's depth, hall x
      for (const zs of [-1, 1]) {
        const side = list.filter((U) => Math.sign(U.lz) === zs);
        if (!side.length) continue;
        const byZ = side.slice().sort((a, b) => Math.abs(a.lz) - Math.abs(b.lz));
        for (const [U, zFace, out] of [[byZ[byZ.length - 1], zs * endZ, zs], [byZ[0], zs * MX_ROW_START, -zs]] as [MaxwellUnit, number, number][]) {
          // local x along hall x (flipped when the face looks along -z), local z = out of the block
          const ry = out > 0 ? 0 : Math.PI;
          const m = mat4(cxh, F, zFace, 0, ry, 0);
          // which end of the face is the stall front: hall +x maps to local +x when ry = 0
          const away = Math.sign(facing) * (out > 0 ? 1 : -1);
          const evening = shutsInEvening(U);
          emitBaySide((mat, geo, l) => B.add(mat, geo, m.clone().multiply(l)), bayKit, U, depth, away, { evening });
          // in front of the side counter, down only at night (setMaxwellNight)
          if (evening && !U.closed) emitBaySide((mat, geo, l) => NS.add(mat, geo, m.clone().multiply(l)), bayKit, U, depth, away, { shutterOnly: true });
        }
      }
    }
  }

  // central back-to-back block cap + service wall
  B.add(stallCeilMat, new THREE.BoxGeometry(0.2, 3.0, (MX_ROW_END - MX_ROW_START) * 2 + 3.2), mat4(0, F + 1.5, 0));
  B.add(pilasterMat, new THREE.BoxGeometry(MX_INNER_FRONT * 2, 0.12, 2.0), mat4(0, F + 3.0, 0));

  // ---------------- Tables & stools ----------------
  // The far level of the tables (hawker/tableFar.ts): the same layout the close-up dressing draws
  // (hawker/tableLayout.ts), so trays lie landscape in front of their diners and everything stands
  // wholly on the table at every distance. Dishes are their photos on discs from one small atlas.
  const atlasKinds = [...new Set<DishKind>(MEALS.map((m) => m.k))];
  const { tex: atlasTex, cols: atlasCols } = paintFoodAtlas(atlasKinds, 128);
  const atlasMat = new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.45 });
  const cellOf = new Map(atlasKinds.map((k, i) => [k, i] as const));
  const foodDisc = (kind: string, r: number) => {
    const geo = new THREE.CircleGeometry(r, 10).rotateX(-Math.PI / 2);
    const i = cellOf.get(kind as DishKind) ?? 0;
    const c = i % atlasCols, rw = Math.floor(i / atlasCols);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let j = 0; j < pos.count; j++) uv.setXY(j, (c + 0.5 + (pos.getX(j) / r) * 0.49) / atlasCols, 1 - (rw + 0.5 + (pos.getZ(j) / r) * 0.49) / atlasCols);
    return geo;
  };
  // one plain material carries every colour per vertex: a zone of tables is two draw calls
  const farFlat = stallFlat;
  const farAdd: FarAdd = (mat, geo, m) => (mat === 'food' ? BL.add(atlasMat, geo, m) : BL.add(farFlat, farTint(mat, geo), m));

  const seating = mxSeating();
  // main aisles (two columns each) plus one row along each perimeter corridor under the eave,
  // where Street View shows green tables and diners right behind the orange columns
  const tableRuns = TABLE_RUNS;
  for (const [ac, cols, kN, k0] of tableRuns) {
    for (const col of cols) {
      for (let k = 0; k < kN; k++) {
        for (const half of [-1, 1]) {
          const tx = ac + col;
          const tz = half * (k0 + k * 2.5);
          out.maxwellTables.push({ lx: tx, lz: tz });
          const base = mat4(tx, F, tz);
          farFurniture(farAdd, base, mxTableColour(tx, tz), mxStoolColour(mxTableColour(tx, tz), tz));
          // who sits where: the hall seats at most MX_MAX_DINERS people, in table order (mxDinerSeats)
          const spec = mxTableSpec(tx, tz, seating.dinerAt, seating.occupied);
          spec.seats.forEach((seat, s) => {
            if (seat.state !== 'diner') return;
            const w = maxwellLocalToWorldXZ(tx + seat.x, tz + seat.z);
            const n = out.hawkerDiners.length;
            out.hawkerDiners.push({ x: w.x, y: F, z: w.z, heading: MAXWELL_ROT_Y + Math.atan2(-seat.x, -seat.z), female: n % 2 === 1, outfit: n + 2 });
            void s;
          });
          farSetting(farAdd, base, spec, layoutTable(spec), foodDisc);
        }
      }
    }
  }

  // a few people walking/standing in the aisles
  const r2 = rand(99);
  for (let i = 0; i < 12; i++) {
    const ac = i % 2 === 0 ? -AISLE_CENTER : AISLE_CENTER;
    const lz = (r2() * 2 - 1) * 30;
    const lx = ac + (r2() < 0.5 ? 0 : (r2() < 0.5 ? -1 : 1) * 3.25);
    const w = maxwellLocalToWorldXZ(lx, Math.round(lz / 2.5) * 2.5 + 1.35);
    out.hawkerStanding.push({ x: w.x, y: F, z: w.z, heading: MAXWELL_ROT_Y + (r2() < 0.5 ? 0 : Math.PI) + (r2() - 0.5), female: r2() < 0.5, outfit: 200 + i, talk: false });
  }

  // ---------------- Exterior entrance sign ----------------
  {
    const t = canvasTex(1024, 256, (g) => {
      g.fillStyle = '#1d4d3a';
      g.fillRect(0, 0, 1024, 256);
      g.strokeStyle = '#e8d9a8';
      g.lineWidth = 8;
      g.strokeRect(10, 10, 1004, 236);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = `bold 96px ${CN_FONT}`;
      g.fillText('麦士威熟食中心', 512, 118);
      g.font = 'bold 64px Arial, sans-serif';
      g.fillText('MAXWELL FOOD CENTRE', 512, 210);
    });
    for (const bx of bays) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.6, 0.14), [
        signFrameMat,
        signFrameMat,
        signFrameMat,
        signFrameMat,
        new THREE.MeshBasicMaterial({ map: t }),
        signFrameMat,
      ]);
      s.position.set(bx, yb - 0.9, HALL_HALF_LEN + 0.45);
      mg.add(s);
    }
  }

  // ---------------- Under the roof ----------------
  // lanterns, pendants, fans, corridor battens, conduit, hanging signs (hawker/hallRoof.ts)
  const pendantGlow = new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffe9b8', emissiveIntensity: 0.9, roughness: 0.5 });
  pendantGlow.name = 'mxPendant';
  pendantGlow.userData.probeBoost = 24;
  {
    const RP = maxwellRoofPlan(stallConfigs);
    const flatAt = (geo: THREE.BufferGeometry, colour: string, m: THREE.Matrix4, zoned = false) => (zoned ? BL : B).add(stallFlat, tint(geo.index ? geo.toNonIndexed() : geo, colour), m);
    // lanterns, far level: red ball, gold collars and cord, yellow tassel, in the zone's one mesh
    const farLantern = (h: { x: number; y: number; z: number; drop: number; ry?: number }, scale: number) => {
      const g = lanternGeo(scale, false, h.drop);
      const m = mat4(h.x, h.y, h.z, 0, h.ry ?? 0, 0);
      flatAt(g.paper, '#c2161a', m, true);
      flatAt(g.trim, '#b8922e', m.clone(), true);
      flatAt(g.tassel, '#dcae1a', m.clone(), true);
    };
    for (const h of RP.lanterns) farLantern(h, 1);
    for (const h of RP.stallLanterns) farLantern(h, 0.5);
    for (const h of RP.pendants) {
      if (h.kind === 1) {
        // the newer flat LED discs
        B.add(fanWhite, ledDiscGeo(h.drop), mat4(h.x, h.y, h.z));
        B.add(pendantGlow, new THREE.CircleGeometry(0.165, 14).rotateX(Math.PI / 2).translate(0, -0.032, 0), mat4(h.x, h.y, h.z));
        continue;
      }
      const g = pendantGeo(h.drop);
      B.add(lampBodyMat, g.shade, mat4(h.x, h.y, h.z));
      B.add(pendantGlow, g.glow, mat4(h.x, h.y, h.z));
    }
    // two generations of fan, each at its own drop (one mesh each: the engine turns them)
    const fanCream = new THREE.MeshStandardMaterial({ color: '#e6dfcc', roughness: 0.55 });
    // all fans of a material in one mesh, each turned about its own hub in the shader (hawker/hallMerge.ts)
    const fanGeos = new Map<string, THREE.BufferGeometry>();
    const fanSpecs: FanSpec[] = [];
    for (const h of RP.fans) {
      const key = `${h.kind ?? 0}:${h.drop.toFixed(2)}`;
      let fan = fanGeos.get(key);
      if (!fan) fanGeos.set(key, (fan = h.kind === 1 ? oldFanGeo(h.drop) : fanGeo(h.drop)));
      fanSpecs.push({ geo: fan, mat: h.kind === 1 ? fanCream : fanWhite, x: h.x, y: h.y, z: h.z, ry: h.ry ?? 0 });
    }
    {
      const fans = mergedFans(fanSpecs);
      for (const m of fans.meshes) mg.add(m);
      out.ceilingFans.push(fans.driver);
      fanGeos.forEach((g) => g.dispose());
    }
    for (const h of RP.battens) {
      flatAt(new THREE.BoxGeometry(0.12, 0.05, 1.26), '#e6e6e0', mat4(h.x, h.y, h.z));
      for (const dx of [-0.035, 0.035]) B.add(bayKit.tube, new THREE.BoxGeometry(0.026, 0.026, 1.2), mat4(h.x + dx, h.y - 0.04, h.z));
      for (const dz of [-0.5, 0.5]) flatAt(new THREE.BoxGeometry(0.008, h.drop, 0.008), '#7d7f7c', mat4(h.x, h.y + h.drop / 2, h.z + dz));
    }
    // strut channels between the trusses' bottom chords, carrying the pendants' and the hanging signs' rods
    for (const c of RP.struts) flatAt(new THREE.BoxGeometry(0.041, 0.041, c.z1 - c.z0), '#9a9c98', mat4(c.x, c.y, (c.z0 + c.z1) / 2));
    for (const [i, c] of RP.conduit.entries()) flatAt(new THREE.BoxGeometry(0.028, 0.028, c.z1 - c.z0), i % 2 ? '#c46a3c' : '#9a9c98', mat4(c.x, c.y, (c.z0 + c.z1) / 2));
    // wall fans on their brackets: body and guard in grey or cream, the spinning blades as a soft disc
    {
      const wf = wallFanGeo(0.6);
      const blur = new THREE.MeshStandardMaterial({ color: '#d8d8d4', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6 });
      for (const h of RP.wallFans) {
        const m = mat4(h.x, h.y, h.z, 0.35, h.ry ?? 0, 0);
        const col = h.kind ? '#e7e2d4' : '#8e9396';
        flatAt(wf.body, col, m);
        flatAt(wf.guard, col, m.clone());
        B.add(blur, wf.blur, m.clone());
      }
    }
    // the supply duct (galvanised, on rod hangers) and its square diffusers
    for (const d of RP.ducts) {
      const L = d.z1 - d.z0;
      flatAt(new THREE.BoxGeometry(0.6, 0.36, L), '#a7aaa6', mat4(d.x, d.y, (d.z0 + d.z1) / 2));
      for (let z = d.z0; z <= d.z1 + 0.01; z += 2.4) flatAt(new THREE.BoxGeometry(0.64, 0.4, 0.03), '#8f928e', mat4(d.x, d.y, z));
      for (let z = d.z0 + 0.6; z < d.z1; z += 6.1) for (const dx of [-0.32, 0.32]) flatAt(new THREE.BoxGeometry(0.01, 0.42, 0.01), '#6f716e', mat4(d.x + dx, d.y + 0.21, z));
    }
    for (const h of RP.diffusers) {
      flatAt(new THREE.BoxGeometry(0.4, 0.2, 0.4), '#b3b5b1', mat4(h.x, h.y + 0.1, h.z));
      flatAt(new THREE.BoxGeometry(0.5, 0.03, 0.5), '#ecebe6', mat4(h.x, h.y - 0.01, h.z));
      flatAt(new THREE.PlaneGeometry(0.36, 0.36).rotateX(Math.PI / 2), '#3c3e3d', mat4(h.x, h.y - 0.026, h.z));
    }
    // speakers (a horn or a small box, tilted down) and cameras (domes, bullets on short arms)
    for (const h of RP.speakers) {
      const m = mat4(h.x, h.y, h.z, 0, h.ry ?? 0, 0);
      flatAt(new THREE.BoxGeometry(0.04, h.drop, 0.04).translate(0, h.drop / 2 - 0.05, 0), '#3a3b3d', m);
      if (h.kind === 0) flatAt(new THREE.CylinderGeometry(0.05, 0.17, 0.3, 8, 1, true).rotateX(Math.PI / 2 + 0.5).translate(0, -0.12, 0.05), '#e4e2dc', m.clone());
      else flatAt(new THREE.BoxGeometry(0.2, 0.3, 0.16).rotateX(0.35).translate(0, -0.16, 0.03), '#1d1e20', m.clone());
    }
    for (const h of RP.cameras) {
      const m = mat4(h.x, h.y, h.z, 0, h.ry ?? 0, 0);
      if (h.kind === 0) {
        flatAt(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12).translate(0, -0.015, 0), '#ecebe6', m);
        flatAt(new THREE.SphereGeometry(0.06, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(0, -0.03, 0), '#2a2c30', m.clone());
      } else {
        flatAt(new THREE.BoxGeometry(0.03, 0.1, 0.03).translate(0, -0.05, 0), '#ecebe6', m);
        flatAt(new THREE.BoxGeometry(0.08, 0.08, 0.24).rotateX(0.35).translate(0, -0.12, 0.06), '#ecebe6', m.clone());
        flatAt(new THREE.BoxGeometry(0.06, 0.06, 0.01).rotateX(0.35).translate(0, -0.16, 0.18), '#1a1b1e', m.clone());
      }
    }
    // cable trays: a perforated galvanised channel with a bundle of black and grey cables in it, and
    // each stall's own cables looping down to its lightbox
    for (const t of RP.trays) {
      const L = t.z1 - t.z0, mz = (t.z0 + t.z1) / 2;
      flatAt(new THREE.BoxGeometry(0.3, 0.008, L), '#9fa29f', mat4(t.x, t.y - 0.05, mz));
      for (const dx of [-0.15, 0.15]) flatAt(new THREE.BoxGeometry(0.008, 0.06, L), '#a9aca8', mat4(t.x + dx, t.y - 0.02, mz));
      for (const [dx, c] of [[-0.05, '#151515'], [0.05, '#6c6e6a']] as [number, string][]) flatAt(new THREE.BoxGeometry(0.06, 0.03, L), c, mat4(t.x + dx, t.y - 0.03, mz));
      for (let z = t.z0 + 0.8; z < t.z1; z += 9.15) flatAt(new THREE.BoxGeometry(0.34, 0.012, 0.03), '#6f716e', mat4(t.x, t.y - 0.055, z));
    }
    for (const h of RP.drops) {
      // one cable (a thin card turned to the aisle, 2 triangles), black or grey
      flatAt(new THREE.PlaneGeometry(0.014, h.drop).rotateY(Math.PI / 2), h.kind ? '#5a5c5a' : '#141414', mat4(h.x, h.y + h.drop / 2, h.z));
    }
    for (const h of RP.boxes) flatAt(new THREE.BoxGeometry(0.1, 0.07, 0.1), '#a3a5a1', mat4(h.x, h.y, h.z));
    const signMat = new THREE.MeshStandardMaterial({ map: hallSignTex(), alphaTest: 0.5, roughness: 0.55 });
    signMat.name = 'mxHallSigns';
    for (const h of RP.signs) {
      const k = h.kind ?? 0;
      const [w, hh] = SIGN_SIZE[k];
      B.add(signMat, signGeo(k), mat4(h.x, h.y, h.z, 0, h.ry ?? 0, 0));
      const along = (h.ry ?? 0) !== 0;
      for (const d of [-w * 0.38, w * 0.38]) flatAt(new THREE.BoxGeometry(0.012, h.drop, 0.012), '#8b8d8a', mat4(h.x + (along ? 0 : d), h.y + h.drop / 2, h.z + (along ? d : 0)));
      if (k >= 4) for (const yy of [0, -hh]) flatAt(new THREE.BoxGeometry(along ? 0.02 : w + 0.04, 0.02, along ? w + 0.04 : 0.02), '#6f706c', mat4(h.x, h.y + yy, h.z));
    }
  }

  // ---------------- Fixtures ----------------
  // tray-return stations, trolleys, bins, basins, chairs, extinguishers, hose reels: far shapes
  // (hawker/hallFixtures.ts; the close-up dressing draws the detailed ones), and the queue lines
  // taped on the floor at the named stalls
  {
    const FP = maxwellFixturePlan();
    emitFixturesFar((geo, colour, m) => BL.add(stallFlat, tint(geo.index ? geo.toNonIndexed() : geo, colour), m), FP, F);
    const tape = new THREE.MeshStandardMaterial({ color: '#d9b51c', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
    tape.name = 'mxQueueTape';
    for (const q of FP.queues) {
      const strip = (w: number, d: number, x: number, z: number) => B.add(tape, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat4(x, F + 0.0075, z));
      // two worn tape lines 60 cm apart running along the stall fronts, a tick every metre
      for (const dx of [-0.3, 0.3]) for (let t = 0; t < q.len; t += 0.8) strip(0.045, 0.62, q.x + dx, q.z + q.dir * (t + 0.31));
      for (let t = 0; t <= q.len; t += 1.2) strip(0.3, 0.045, q.x - 0.15, q.z + q.dir * t);
    }
  }

  // ---------------- Floor marks ----------------
  {
    const fry = new Set(['wok', 'oyster', 'grill', 'satay', 'prata', 'thosai']);
    const wetK = new Set(['kopi', 'toast', 'sugarcane', 'coconut', 'fridge_drinks', 'shaved_ice', 'soup_pot', 'noodle']);
    const marks = hallFloorMarks(
      floorPlan,
      layout.map((L) => ({ x: L.row.frontX, z: L.lz, facing: L.row.facing, fry: fry.has(L.def.props), wet: wetK.has(L.def.props), open: !L.closed })),
      out.maxwellTables.map((t) => ({ x: t.lx, z: t.lz })),
      maxwellFixturePlan().queues
    );
    const decals = bakeHallDecals();
    for (const wet of [false, true]) {
      const m = new THREE.Mesh(floorMarkGeometry(marks, wet), wet ? floorWetMaterial(decals) : floorMarkMaterial(decals));
      m.position.y = F + 0.007;
      m.renderOrder = wet ? 2 : 1;
      m.name = wet ? 'mxFloorWet' : 'mxFloorMarks';
      m.userData.noShadow = true;
      mg.add(m);
    }
  }

  {
    const night = new THREE.Group();
    night.name = 'mxNightShutters';
    night.visible = false;
    mg.add(night);
    NS.flush(night, false);
    nightHook = (on) => {
      night.visible = on;
      for (const m of bayKit.signEve) m.emissiveIntensity = on ? 0 : 0.62;
      // translucent roof sheets pass daylight; none at night
      skylightMat.emissiveIntensity = on ? 0 : 0.3;
    };
  }
  out.stallTubes = stallTubes;
  out.emissive = [
    ...bayKit.emissive,
    { name: 'mxFridgeFront', material: fridgeInteriorMat, day: 0.45, night: 0.8 },
    { name: 'mxPendant', material: pendantGlow, day: 0.9, night: 2.0 },
    { name: 'mxSkylight', material: skylightMat, day: 0.3, night: 0 },
    ...[...menuCache.values()].map((m) => ({ name: 'mxEndPoster', material: m, day: 0.5, night: 0.9 })),
  ];
  mg.userData.mxEmissive = out.emissive;
  mg.userData.mxStallTubes = stallTubes;

  if (puffs.length) {
    // world coordinates, like the people spawned here: it hangs off the hall's parent, not the rotated hall
    const steam = new Steam(puffs);
    steam.mesh.name = 'hallSteam';
    mg.parent?.add(steam.mesh);
    out.steam = steam;
  }
  B.flush(mg);
  BL.flush(lod, false);
  // fewer draw calls for the same picture (hawker/hallMerge.ts)
  mg.traverse((o) => (o as THREE.Mesh).isMesh && Array.isArray((o as THREE.Mesh).material) && collapseGroups(o as THREE.Mesh));
  mergeSameMaterial(mg);
  interiorCastersOff(mg, 15.6, HALL_HALF_LEN - 0.5, F + EAVE - 0.3);
}

// Stainless stair railings and platform-edge guard rails at the Maxwell entrance.
export function buildMaxwellRailings(mg: THREE.Group) {
  const B = new Batch();
  const steel = new THREE.MeshStandardMaterial({ color: '#d7dce1', metalness: 0.85, roughness: 0.25 });
  const up = new THREE.Vector3(0, 1, 0);
  const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize());
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    B.add(steel, new THREE.CylinderGeometry(r, r, L, 10), m);
  };
  const F = MX_FLOOR;
  // stair: top nosing z=39.2 (y=F) down to z=43.8 (y~0.07)
  const stairY = (z: number) => (z <= 39.2 ? F : z >= 43.8 ? 0.02 : F - ((z - 39.2) / 4.6) * (F - 0.02));
  const H = 0.95;
  for (const x of [-15.2, -9.0, -3.0, 3.0, 9.0, 15.2]) {
    const pts = [38.5, 39.2, 43.8, 44.6].map((z) => new THREE.Vector3(x, stairY(z) + H, z));
    for (let i = 0; i < pts.length - 1; i++) {
      tube(pts[i], pts[i + 1], 0.024);
      const a = pts[i].clone().setY(pts[i].y - 0.47);
      const b = pts[i + 1].clone().setY(pts[i + 1].y - 0.47);
      tube(a, b, 0.016);
    }
    for (const z of [38.5, 39.2, 40.7, 42.25, 43.8, 44.6]) {
      const base = new THREE.Vector3(x, stairY(z), z);
      tube(base, base.clone().setY(stairY(z) + H), 0.022);
      B.add(steel, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), new THREE.Matrix4().makeTranslation(x, stairY(z) + 0.01, z));
    }
  }
  // (no guard rails along the platform's side edges: Street View shows an open edge with a drain grating)
  B.flush(mg, false);
}

// ------------------------------------------------------------------
// Exterior, from Street View of the real hall: cream square gateways on
// orange columns with dark-grey plinths, globe lamps and the green
// "Maxwell Food Centre" board; striped canvas blinds under the cream eave
// fascia; terracotta walkway tiles; lawn planters with clipped hedges,
// red ixora and Manila palms along the Maxwell Rd side.
// ------------------------------------------------------------------
function buildMaxwellExterior(
  mg: THREE.Group,
  B: Batch,
  m: { orangeSteel: THREE.Material; creamMat: THREE.Material; plinthMat: THREE.Material; F: number; yb: number; halfLen: number }
) {
  const { orangeSteel, creamMat, plinthMat, F, yb, halfLen } = m;
  const r = rand(4242);
  // world-space collider for a square post of half-width h at Maxwell-local (lx, lz)
  const solid = (lx: number, lz: number, h: number) => {
    const w = maxwellLocalToWorldXZ(lx, lz);
    queueStaticCollider(w.x, w.z, h * 1.2, 'maxwellGate');
  };
  // a solid local-axis rectangle, filled with overlapping post colliders
  const solidRect = (x0: number, x1: number, z0: number, z1: number) => {
    for (let x = x0 + 0.4; x <= x1 - 0.4 + 0.01; x += 0.7) for (let z = z0 + 0.4; z <= z1 - 0.4 + 0.01; z += 0.7) solid(x, z, 0.42);
  };

  // ---- striped canvas blinds hanging under the side fascia ----
  {
    const t = canvasTex(256, 64, (g) => {
      for (let x = 0; x < 256; x += 32) {
        g.fillStyle = '#d8c7a0';
        g.fillRect(x, 0, 18, 64);
        g.fillStyle = '#8a6a3e';
        g.fillRect(x + 18, 0, 14, 64);
      }
      g.fillStyle = 'rgba(60,40,20,0.35)';
      g.fillRect(0, 54, 256, 10);
    });
    const awnMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide });
    const top = yb - 1.42;
    const drop = 0.95;
    for (const s of [-1, 1]) {
      // only the odd bay has its blind down (Street View): most of the eave stays open
      const bays: [number, number][] = s < 0 ? [[-halfLen + 3, -halfLen + 7.4], [12.5, 16.9]] : [[-22, -17.6], [24.2, 28.6]];
      for (const [z0, z1] of bays) {
        const L = z1 - z0;
        const g = new THREE.PlaneGeometry(L, drop);
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (L / 2.2));
        g.rotateY(Math.PI / 2);
        g.translate(0, -drop / 2, 0);
        g.rotateZ(s * 0.3);
        B.add(awnMat, g, mat4(s * 20.62, top + 0.05, (z0 + z1) / 2));
      }
    }
  }

  // ---- gateways ----
  // gate board as on Street View: gently arched green board, "Maxwell" in red script over
  // "FOOD CENTRE" in white capitals, no Chinese on the gates
  const signTex = canvasTex(1024, 256, (g) => {
    g.clearRect(0, 0, 1024, 256);
    const board = () => {
      g.beginPath();
      g.moveTo(8, 250);
      g.lineTo(8, 70);
      g.quadraticCurveTo(512, -10, 1016, 70);
      g.lineTo(1016, 250);
      g.closePath();
    };
    board();
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#3f8a4e');
    gr.addColorStop(1, '#2a6a3a');
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = '#e9efe4';
    g.stroke();
    // weathering: faint streaks running down from the top edge
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(20,40,25,${0.04 + Math.random() * 0.05})`;
      g.fillRect(20 + Math.random() * 980, 40, 2 + Math.random() * 4, 80 + Math.random() * 120);
    }
    g.textAlign = 'center';
    g.font = 'italic bold 112px "Snell Roundhand","Brush Script MT","Apple Chancery",cursive';
    g.lineWidth = 6;
    g.strokeStyle = '#f4efe2';
    g.strokeText('Maxwell', 512, 150);
    g.fillStyle = '#d2252b';
    g.fillText('Maxwell', 512, 150);
    g.fillStyle = '#ffffff';
    g.font = 'bold 58px "Helvetica Neue", Arial, sans-serif';
    g.fillText('F O O D   C E N T R E', 512, 228);
  });
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: '#e6e6e6', alphaTest: 0.5, side: THREE.DoubleSide });
  const globeMat = new THREE.MeshStandardMaterial({ color: '#fff8e6', emissive: '#ffe6a8', emissiveIntensity: 0.6, roughness: 0.3 });
  const bracketMat = plinthMat;
  // gateway centred at (cx, cz); 'axis' = direction the opening spans (local x or z); 'out' = outward normal sign
  const gateway = (cx: number, cz: number, axis: 'x' | 'z', span: number, y0: number, out: number) => {
    const H = 4.6;
    const at = (u: number, y: number, n: number) => (axis === 'x' ? mat4(cx + u, y, cz + n * out) : mat4(cx + n * out, y, cz + u, 0, Math.PI / 2, 0));
    for (const u of [-span / 2, span / 2]) {
      if (axis === 'x') solid(cx + u, cz, 0.48);
      else solid(cx, cz + u, 0.48);
      B.add(plinthMat, new THREE.BoxGeometry(0.95, 1.35, 0.95), at(u, y0 + 0.675, 0));
      B.add(orangeSteel, new THREE.BoxGeometry(0.78, H - 1.35, 0.78), at(u, y0 + 1.35 + (H - 1.35) / 2, 0));
      B.add(creamMat, new THREE.BoxGeometry(1.02, 0.22, 1.02), at(u, y0 + H - 0.4, 0));
      B.add(creamMat, new THREE.BoxGeometry(0.9, 0.3, 0.9), at(u, y0 + H - 0.15, 0));
      // globe lamp on a short bracket, outward face
      B.add(bracketMat, new THREE.BoxGeometry(0.08, 0.08, 0.45), at(u, y0 + 2.9, 0.62));
      B.add(globeMat, new THREE.SphereGeometry(0.26, 14, 10), at(u, y0 + 2.9, 0.92));
    }
    // lintel with cornice and soffit
    B.add(creamMat, new THREE.BoxGeometry(span + 1.5, 1.15, 1.0), at(0, y0 + H + 0.575, 0));
    B.add(creamMat, new THREE.BoxGeometry(span + 1.8, 0.18, 1.25), at(0, y0 + H + 1.24, 0));
    B.add(orangeSteel, new THREE.BoxGeometry(span + 1.52, 0.1, 1.04), at(0, y0 + H + 0.12, 0));
    // green board standing on the lintel, both faces
    const sw = Math.min(6.2, span + 1.0);
    for (const f of [1, -1]) {
      const pg = new THREE.PlaneGeometry(sw, sw / 4);
      const mm = axis === 'x' ? mat4(cx, y0 + H + 1.33 + sw / 8, cz + out * 0.13 * f, 0, f > 0 === out > 0 ? 0 : Math.PI, 0) : mat4(cx + out * 0.13 * f, y0 + H + 1.33 + sw / 8, cz, 0, f > 0 === out > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      B.add(signMat, pg, mm);
    }
    B.add(plinthMat, new THREE.BoxGeometry(sw - 0.1, sw / 4 * 0.7, 0.2), at(0, y0 + H + 1.33 + sw / 8 - sw / 4 * 0.14, 0));
  };
  gateway(0, halfLen + 8.6, 'x', 11.6, 0.0, 1); // NW forecourt, at the foot of the main steps
  gateway(24.6, 0, 'z', 5.2, 0.0, 1); // Maxwell Rd side entrance
  // red-brick path from the side gateway out to the Maxwell Rd footpath
  {
    const brick = canvasTex(256, 256, (g) => {
      g.fillStyle = '#6e3b2c';
      g.fillRect(0, 0, 256, 256);
      const rr = rand(17);
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 4; x++) {
          const v = rr() * 26 - 13;
          g.fillStyle = `rgb(${158 + v},${78 + v * 0.5},${58 + v * 0.4})`;
          g.fillRect(x * 64 + ((y % 2) * 32) + 2, y * 32 + 2, 60, 28);
          g.fillRect(x * 64 + ((y % 2) * 32) - 254, y * 32 + 2, 60, 28);
        }
    });
    const bm = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const g = new THREE.PlaneGeometry(10.5, 7.0);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (10.5 / 2.0), uv.getY(i) * (7.0 / 2.0));
    g.rotateX(-Math.PI / 2);
    B.add(bm, g, mat4(28.6, 0.16, 0));
  }
  gateway(0, -halfLen - 1.8, 'x', 6.0, F, -1); // back entrance, on the platform edge

  // ---- lawn planters, hedges, ixora and palms ----
  // lawn: ambientCG Grass004 (CC0) at roughly 1.5 m per repeat, slightly sun-worn
  const grassTex = loadTexture('/textures/pbr/civ_grass_diff.jpg');
  grassTex.colorSpace = THREE.SRGBColorSpace;
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(4.5, 20);
  grassTex.anisotropy = 8;
  const grass = new THREE.MeshStandardMaterial({ map: grassTex, color: '#c9d4b0', roughness: 0.95 });
  weatherGrass(grass, 1.6);
  // planter kerbs: granite slab texture, weathered darker than new stone
  const kerbTex = graniteSlabTexture().clone();
  kerbTex.repeat.set(6, 1);
  kerbTex.needsUpdate = true;
  const kerb = new THREE.MeshStandardMaterial({ map: kerbTex, color: '#a7a399', roughness: 0.85 });
  // Manila palms and clipped hedges with red ixora, modelled (foliage.ts): instanced palms with
  // arching pinnate fronds, shrub clumps of real leaf sprays instead of boxes
  const shrubMat = leafCardMaterial('/textures/foliage/shrub_atlas.png');
  const underMat = new THREE.MeshStandardMaterial({ color: '#243a1a', roughness: 1 });
  const palmSpots: [number, number, number][] = [];
  const palm = (x: number, z: number, h: number) => {
    // Manila palms grow in clumps of two or three stems of different heights (Street View)
    solid(x, z, 0.35);
    const n = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = i === 0 ? 0 : 0.55 + r() * 0.35;
      palmSpots.push([x + Math.cos(a) * d, z + Math.sin(a) * d, (h / 6.4) * (i === 0 ? 1 : 0.7 + r() * 0.25)]);
    }
  };
  const hedgeRun = (x: number, z0: number, z1: number, wid: number, ixoraSide = 0) => {
    B.add(underMat, new THREE.BoxGeometry(wid * 0.8, 0.35, z1 - z0), mat4(x, 0.5, (z0 + z1) / 2));
    for (let z = z0 + 0.3; z < z1 - 0.2; z += 0.55) {
      for (const o of wid > 0.8 ? [-wid / 4, wid / 4] : [0]) {
        const hh = r();
        B.add(shrubMat, shrubClump(x + o, 0.34, z + (r() - 0.5) * 0.15, 0.4 + hh * 0.08, 0.7 + hh * 0.12, z * 7.1 + o, false), new THREE.Matrix4());
      }
      if (ixoraSide && r() < 0.8) B.add(shrubMat, shrubClump(x + ixoraSide * (wid / 2 + 0.45), 0.34, z, 0.38, 0.55, z * 3.3, true), new THREE.Matrix4());
    }
  };
  const planter = (x0: number, x1: number, z0: number, z1: number, palms: number) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B.add(kerb, new THREE.BoxGeometry(w, 0.32, d), mat4(cx, 0.16, cz));
    B.add(grass, new THREE.BoxGeometry(w - 0.3, 0.04, d - 0.3), mat4(cx, 0.33, cz));
    // clipped hedge along the outer edge with red ixora clumps
    const hx = x1 - 0.7;
    hedgeRun(hx, z0 + 0.4, z1 - 0.4, 1.0, -1);
    for (let i = 0; i < palms; i++) palm(x0 + 1.0 + r() * Math.max(0.2, w - 3.2), z0 + ((i + 0.5) / palms) * d + (r() - 0.5) * 1.5, 4.6 + r() * 2.2);
  };
  // Maxwell Rd side (local +x), either side of the side gateway
  planter(23.6, 30.5, -36, -6.5, 4);
  planter(23.6, 30.5, 6.5, 12.5, 1);

  // ---- north-end pavilions (toilet block and kiosk): cream plaster, orange corner
  // pilasters and bargeboards, pale gabled roofs, green "Maxwell" board on the kiosk gable ----
  {
    const roofMat = new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.6, side: THREE.DoubleSide });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#3a3430', roughness: 0.8 });
    const pavilion = (x0: number, x1: number, z0: number, z1: number, h: number, sign: boolean) => {
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      B.add(creamMat, new THREE.BoxGeometry(w, h, d), mat4(cx, h / 2, cz));
      B.add(plinthMat, new THREE.BoxGeometry(w + 0.06, 0.45, d + 0.06), mat4(cx, 0.22, cz));
      for (const px of [x0, x1]) for (const pz of [z0, z1]) B.add(orangeSteel, new THREE.BoxGeometry(0.4, h, 0.4), mat4(px, h / 2, pz));
      // doorways / louvred openings on the long faces
      for (let z = z0 + 1.4; z < z1 - 1.0; z += 2.4) {
        B.add(darkMat, new THREE.BoxGeometry(w + 0.04, 2.2, 1.1), mat4(cx, 1.1 + 0.3, z));
      }
      // gable roof, ridge along local z, wide eaves
      const rise = 1.6, half = w / 2 + 0.7;
      const sl = Math.hypot(half, rise), ang = Math.atan2(rise, half);
      for (const sx of [-1, 1]) {
        B.add(roofMat, new THREE.BoxGeometry(sl, 0.1, d + 1.4), mat4(cx + (sx * half) / 2, h + rise / 2, cz, 0, 0, -sx * ang));
        // orange bargeboards on both gables
        for (const ez of [z0 - 0.7, z1 + 0.7]) B.add(orangeSteel, new THREE.BoxGeometry(sl, 0.28, 0.1), mat4(cx + (sx * half) / 2, h + rise / 2 - 0.1, ez, 0, 0, -sx * ang));
      }
      // cream gable infill
      for (const ez of [z0, z1]) {
        const sh = new THREE.Shape();
        sh.moveTo(-w / 2, 0);
        sh.lineTo(w / 2, 0);
        sh.lineTo(0, rise * (w / 2) / half);
        sh.closePath();
        const g = new THREE.ShapeGeometry(sh);
        B.add(creamMat, g, mat4(cx, h, ez + (ez === z0 ? -0.01 : 0.01), 0, ez === z0 ? Math.PI : 0, 0));
      }
      if (sign) {
        for (const ez of [z0 - 0.05, z1 + 0.05]) {
          const pg = new THREE.PlaneGeometry(2.8, 0.7);
          B.add(signMat, pg, mat4(cx, h + 0.55, ez + (ez < cz ? -0.02 : 0.02), 0, ez < cz ? Math.PI : 0, 0));
        }
      }
      solidRect(x0, x1, z0, z1);
    };
    pavilion(24.2, 29.8, 14.5, 20.5, 3.0, true); // kiosk
    pavilion(24.0, 30.4, 23.0, 33.5, 3.2, false); // toilet block
  }
  // Kadayanallur side (local -x): lawn strip with hedge on the street edge
  {
    const x0 = -27.5, x1 = -20.6;
    B.add(kerb, new THREE.BoxGeometry(x1 - x0, 0.32, 66), mat4((x0 + x1) / 2, 0.16, 0));
    B.add(grass, new THREE.BoxGeometry(x1 - x0 - 0.3, 0.04, 65.7), mat4((x0 + x1) / 2, 0.33, 0));
    hedgeRun(x0 + 0.7, -32.5, 32.5, 1.0);
    for (let z = -30; z <= 30; z += 10) palm(x0 + 3.2 + r(), z + r() * 2, 4.8 + r() * 2);
  }
  addPalms(mg, palmSpots, 0.3, 'maxwellPalms');
}
