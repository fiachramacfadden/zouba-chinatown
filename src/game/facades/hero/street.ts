import * as THREE from 'three';
import { buildHeroUnit, type HeroBuilt, type HeroLight } from './build';
import { dressHeroUnit } from './dress';
import { setHeroNight } from './materials';
import type { HeroLod, HeroUnit } from './types';
import { PAGODA_71 } from './units/pagoda71';

// The switch that puts hero units into the street. Off by default: `?hero=1` in the address, or
// localStorage `zb.hero` = '1'. With it on, the shophouse layer leaves out its own front for each unit
// listed in HERO_PLACEMENTS (shopfront, signs, upper storeys) and this module stands the hero unit in
// the gap, at four levels of detail switched by distance.
//
// What the layer still draws for that plot: its roof plane, its rear and its collision footprint.

export interface HeroPlacement {
  unit: HeroUnit;
  /** a point on the unit's front in the game's frame (x metres west, z metres north), within half a unit of its middle */
  at: [number, number];
  /** the way the front faces */
  n: [number, number];
}

// 71 Pagoda Street: between the map's points for no. 69 (76.4, 291.7) and no. 73 (84.6, 297.5), odd side,
// facing the even side to the north (OpenStreetMap address points in public/data/pois.json).
export const HERO_PLACEMENTS: HeroPlacement[] = [{ unit: PAGODA_71, at: [80.5, 294.6], n: [-0.578, 0.816] }];

/** switch distances in metres: hero inside the first, then near, mid, far; `HYST` is the dead band */
export const HERO_LOD_DIST = [15, 40, 110];
const HYST = 1.5;

export function heroSwapOn(): boolean {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('hero')) return q.get('hero') !== '0';
    return localStorage.getItem('zb.hero') === '1';
  } catch {
    return false;
  }
}

/** the placement a unit of the shophouse layer falls on, if any: its front's middle and outward normal */
export function heroPlacementAt(x: number, z: number, nx: number, nz: number, width: number): HeroPlacement | undefined {
  for (const p of HERO_PLACEMENTS) {
    if (p.n[0] * nx + p.n[1] * nz < 0.9) continue;
    const dx = p.at[0] - x, dz = p.at[1] - z;
    // along the front within half a unit, across it within the depth of a five-foot way
    if (Math.abs(dx * nz - dz * nx) <= width / 2 && Math.abs(dx * nx + dz * nz) < 4.5) return p;
  }
  return undefined;
}

interface Queued { p: HeroPlacement; x: number; z: number; rx: number; rz: number; nx: number; nz: number; width: number; y: number }
interface Live { q: Queued; root: THREE.Group; levels: (THREE.Group | null)[]; cur: number; lights: THREE.PointLight[]; cx: number; cz: number }
const queue: Queued[] = [];
const live: Live[] = [];
let night = false;

export function resetHeroUnits() {
  queue.length = 0;
  live.length = 0;
}

/** called by the shophouse layer in place of its own front: the unit's frame as the layer cut it */
export function queueHeroUnit(p: HeroPlacement, frame: { x: number; z: number; rx: number; rz: number; nx: number; nz: number; width: number; y?: number }) {
  if (queue.some((q) => q.p === p)) return;
  queue.push({ p, y: 0, ...frame });
}

/**
 * Build what was queued. The far and mid levels are made now (cheap); near and hero are made now too
 * when `eager` (the default: their weathering pass takes seconds, better spent behind the loading
 * screen than as a stall when the player first walks up).
 */
export async function buildHeroUnits(parent: THREE.Object3D, eager = true): Promise<{ units: number; tris: number[]; ms: number }> {
  const t0 = performance.now();
  const tris = [0, 0, 0, 0];
  for (const q of queue) {
    const root = new THREE.Group();
    root.name = `heroUnit:${q.p.unit.id}`;
    // unit frame to world: x along the front (viewer's right), z out to the street; the plot's own
    // frontage is kept by scaling along the front only
    const sx = q.width / q.p.unit.width;
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(q.rx * sx, 0, q.rz * sx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(q.nx, 0, q.nz));
    m.setPosition(q.x, q.y, q.z);
    root.applyMatrix4(m);
    const l: Live = { q, root, levels: [null, null, null, null], cur: -1, lights: [], cx: q.x - q.nx * 2, cz: q.z - q.nz * 2 };
    for (const lod of (eager ? [3, 2, 1, 0] : [3, 2]) as HeroLod[]) tris[lod] = (await level(l, lod)).stats.tris;
    parent.add(root);
    live.push(l);
    show(l, 3);
  }
  queue.length = 0;
  return { units: live.length, tris, ms: Math.round(performance.now() - t0) };
}

const builtCache = new Map<string, HeroBuilt>();
async function level(l: Live, lod: HeroLod): Promise<HeroBuilt> {
  const key = `${l.q.p.unit.id}:${lod}`;
  let b = builtCache.get(key);
  if (!b) {
    b = buildHeroUnit(l.q.p.unit, lod, { signs: true });
    await dressHeroUnit(b, l.q.p.unit, lod, night);
    builtCache.set(key, b);
  }
  if (!l.levels[lod]) {
    b.group.visible = false;
    l.root.add(b.group);
    l.levels[lod] = b.group;
    if (lod === 0) addLights(l, b.lights);
  }
  return b;
}

// the unit's own lamps: only the few strong ones become real lights, and only while the hero level shows
function addLights(l: Live, ls: HeroLight[]) {
  for (const s of [...ls].sort((a, b) => b.power - a.power).slice(0, 4)) {
    const p = new THREE.PointLight(s.color, s.power, s.range, 2);
    p.position.set(s.x, s.y, s.z);
    p.visible = false;
    l.root.add(p);
    l.lights.push(p);
  }
}

function show(l: Live, lod: number) {
  if (l.cur === lod) return;
  l.levels.forEach((g, i) => { if (g) g.visible = i === lod; });
  for (const p of l.lights) p.visible = night && lod === 0;
  l.cur = lod;
}

/** every frame: pick each unit's level from the camera's distance to its front */
export function updateHeroUnits(cam: THREE.Vector3) {
  for (const l of live) {
    const d = Math.hypot(cam.x - l.cx, cam.z - l.cz, Math.max(0, cam.y - 12));
    let want = d < HERO_LOD_DIST[0] ? 0 : d < HERO_LOD_DIST[1] ? 1 : d < HERO_LOD_DIST[2] ? 2 : 3;
    // dead band: stay on the current level until clearly past the line
    if (l.cur >= 0 && want !== l.cur) {
      const edge = HERO_LOD_DIST[Math.min(want, l.cur)];
      if (Math.abs(d - edge) < HYST) want = l.cur;
    }
    if (!l.levels[want]) {
      // not built yet (lazy mode): show the nearest level that exists and build the wanted one
      const have = [want + 1, want + 2, 3].find((k) => k <= 3 && l.levels[k]) ?? 3;
      show(l, have);
      void level(l, want as HeroLod);
      continue;
    }
    show(l, want);
  }
}

export function setHeroUnitsNight(n: boolean) {
  night = n;
  setHeroNight(n);
  for (const l of live) for (const p of l.lights) p.visible = n && l.cur === 0;
}

export const heroUnitCount = () => live.length;
