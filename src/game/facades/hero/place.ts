import * as THREE from 'three';
import type { HeroBuilt } from './build';
import type { HeroLod, HeroUnit } from './types';
import { lowTierNow } from '../../objects/switch';

// The switch that swaps hero units into the street. Off by default.
//   ?hero=1 in the address, or localStorage 'zb.hero' = '1'; ?hero=row (or 'row') also swaps its neighbours
// With it on, shophouses.ts leaves out its own front for every unit listed in HERO_SITES and reports
// where that unit stands; installHeroUnits() then builds the hero model there at four levels of detail
// and updateHeroUnits() shows the one that suits the camera distance.
//
// This file must stay cheap to import: the builders load only when the switch is on.

export interface HeroSite {
  id: string;
  /** a point on the unit's frontage, world metres (x west, z north): matched to the unit whose middle is nearest */
  at: [number, number];
  /** within this distance of `at` */
  r: number;
  /** placed only when the whole row is asked for (?hero=row) */
  row?: boolean;
  load: () => Promise<HeroUnit>;
}

/** 71 Pagoda Street: URA conserved-building plot with a 4.48 m frontage, corners (82.5, 294.7) and (78.6, 292.5) */
export const HERO_SITES: HeroSite[] = [
  { id: 'pagoda71', at: [80.55, 293.6], r: 2.0, load: async () => (await import('./units/pagoda71')).PAGODA_71 },
  // its neighbours as the same photograph shows them (units/pagodaRow.ts), one plot (about 4.6 m) along the
  // street each way; higher numbers lie towards +x. Only with ?hero=row.
  { id: 'pagoda69', at: [76.54, 291.34], r: 2.0, row: true, load: async () => (await import('./units/pagodaRow')).PAGODA_69 },
  { id: 'pagoda73', at: [84.56, 295.86], r: 2.0, row: true, load: async () => (await import('./units/pagodaRow')).PAGODA_73 },
  { id: 'pagoda75', at: [88.57, 298.12], r: 2.0, row: true, load: async () => (await import('./units/pagodaRow')).PAGODA_75 },
];

/** camera distances (m) at which the near, mid and far models take over */
export const HERO_LOD_DISTANCES: [number, number, number] = [15, 40, 110];

let enabled: boolean | null = null;
let wholeRow = false;
export function heroEnabled(): boolean {
  if (enabled !== null) return enabled;
  try {
    const q = new URLSearchParams(location.search);
    // on by default as the whole row above the low tier; ?hero=0 turns it off
    const v = q.get('hero') ?? localStorage.getItem('zb.hero') ?? (lowTierNow() ? '0' : 'row');
    enabled = v === '1' || v === 'row';
    wholeRow = v === 'row';
  } catch {
    enabled = false;
  }
  return enabled;
}

interface Placed { site: HeroSite; x: number; z: number; rx: number; rz: number; nx: number; nz: number; w: number }
const placed: Placed[] = [];
interface Live { p: Placed; root: THREE.Group; levels: (THREE.Group | null)[]; shown: number }
const live: Live[] = [];

/** shophouses.ts asks this for each unit it is about to draw; a site is handed out once */
export function heroSiteAt(x: number, z: number): HeroSite | null {
  if (!heroEnabled()) return null;
  for (const s of HERO_SITES) {
    if (placed.some((p) => p.site === s)) continue;
    if (s.row && !wholeRow) continue;
    if (Math.hypot(x - s.at[0], z - s.at[1]) <= s.r) return s;
  }
  return null;
}

/**
 * Where the unit stands: the middle of its frontage on the wall line, the viewer's right (rx, rz) and
 * the outward normal (nx, nz), and its width between party walls.
 */
export function registerHeroFront(site: HeroSite, x: number, z: number, rx: number, rz: number, nx: number, nz: number, w: number) {
  placed.push({ site, x, z, rx, rz, nx, nz, w });
}

export function resetHeroUnits() {
  for (const l of live) l.root.removeFromParent();
  live.length = 0;
  placed.length = 0;
}

/** builds every placed unit (all four levels) and adds it to the scene; call once the street is built */
export async function installHeroUnits(scene: THREE.Object3D, night = false, pause?: () => Promise<void>): Promise<number> {
  if (!heroEnabled() || !placed.length) return 0;
  const [{ buildHeroUnitAsync }, { dressHeroUnit }, { setHeroNight }] = await Promise.all([import('./build'), import('./dress'), import('./materials')]);
  setHeroNight(night);
  for (const p of placed) {
    const u = await p.site.load();
    const root = new THREE.Group();
    root.name = `hero:${u.id}`;
    // unit frame -> world: x along the viewer's right, z out of the wall; widened to the plot if it differs
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(p.rx, 0, p.rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(p.nx, 0, p.nz));
    m.setPosition(p.x, 0, p.z);
    root.applyMatrix4(m);
    root.scale.x = p.w / u.width;
    const levels: (THREE.Group | null)[] = [null, null, null, null];
    const l: Live = { p, root, levels, shown: -1 };
    // far first, so something stands there at once; the costly levels follow with a breath between them
    for (const lod of [3, 2, 1, 0] as HeroLod[]) {
      const built: HeroBuilt = await buildHeroUnitAsync(u, lod);
      await dressHeroUnit(built, u, lod, night);
      built.group.visible = false;
      built.group.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = me.userData.noShadow !== true && lod <= 2; me.receiveShadow = true; } });
      root.add(built.group);
      levels[lod] = built.group;
      // The unit's lamps (built.lights) are not added as lights here: the engine fixes its light count when it
      // compiles its programs. At night the unit glows by its own emissive surfaces; its lamp list is the
      // data to hand to the engine's lamp pool when hero units become the default.
      if (pause) await pause();
    }
    scene.add(root);
    live.push(l);
  }
  return live.length;
}

/** once a frame: show the level that suits the camera; the unit's lamps burn only at night and close by */
export function updateHeroUnits(cam: THREE.Vector3, night = false) {
  for (const l of live) {
    const d = Math.hypot(cam.x - l.p.x, cam.z - l.p.z);
    // a little hysteresis so a player standing on a boundary does not see the levels flick
    const k = l.shown < 0 ? 1 : 1.08;
    let want = 3;
    for (let i = 0; i < 3; i++) if (d < HERO_LOD_DISTANCES[i] * (l.shown <= i ? k : 1 / k)) { want = i; break; }
    if (want !== l.shown) {
      l.levels.forEach((g, i) => { if (g) g.visible = i === want; });
      l.shown = want;
    }
  }
  if (night !== lastNight) {
    lastNight = night;
    void import('./materials').then((m) => m.setHeroNight(night));
    void import('../../signs/materials').then((m) => m.setSignNight(night));
  }
}
let lastNight = false;

export const heroUnitCount = () => live.length;
