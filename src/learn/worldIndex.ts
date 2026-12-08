// Where the learnable things are. Static things (trees, LTA signs and signals, crossings, bus stops,
// taxi stands, MRT exits, shop signs, hawker stalls, landmarks) go into a 16 m grid once the world
// is built; moving things (traffic, buses, police, parked spots, people) are read live from the
// engine at scan time. The scanner (scanner.ts) asks this at 4 Hz, never per frame.
import type * as THREE from 'three';
import { maxwellFoodStalls } from '../food/stalls';
import type { GameEngine } from '../game/GameEngine';
import { CHINATOWN_SPOTS, gpsToLocalXZ, MAXWELL_CENTER_X, MAXWELL_CENTER_Z, nearestStreet } from '../game/chinatownGps';
import { SHOP_SIGNS } from '../game/shophouses';
import { SHOPS } from '../game/shopfrontArt';
import { signFor } from '../game/learning';
import { loadSurveyTrees } from '../game/surveyTrees';
import { gameHour } from '../game/progression';
import { streetEntryId } from './lexicon';
import {
  busStopSubject, busSubject, foodStallSubject, crossingSubject, landmarkSubject, MAXWELL_STALLS, mrtSubject, personSubject, shopSubject, signalSubject,
  signIsLearnable, signSubject, stallSubject, taxiStandSubject, treeSubject, vehicleSubject, type InspectSubject, type LearnKind,
} from './registry';

export interface Candidate {
  key: string;
  kind: LearnKind;
  x: number;
  y: number;
  z: number;
  /** how close counts as "right next to it" (m) */
  near: number;
  /** which way it faces (unit vector), for things you look at from the front */
  nx?: number;
  nz?: number;
  /** live position for moving things */
  live?: () => { x: number; y: number; z: number } | null;
  make: () => InspectSubject | null;
}

interface StaticItem extends Candidate {
  subject?: InspectSubject | null;
}

const CELL = 16;
const grid = new Map<number, StaticItem[]>();
const cellKey = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
let staticCount = 0;
let building: Promise<void> | null = null;

function put(it: StaticItem) {
  const k = cellKey(Math.floor(it.x / CELL), Math.floor(it.z / CELL));
  let a = grid.get(k);
  if (!a) grid.set(k, (a = []));
  a.push(it);
  staticCount++;
}

/** Cache the subject: built on first look. */
const lazy = (it: Omit<StaticItem, 'make'>, mk: () => InspectSubject | null): StaticItem => {
  const s: StaticItem = { ...it, make: () => (s.subject === undefined ? (s.subject = mk()) : s.subject) };
  return s;
};

async function layer<T>(name: string): Promise<T[]> {
  try {
    const r = await fetch(`/data/open/${name}.json`);
    if (!r.ok) return [];
    return ((await r.json()) as { items: T[] }).items ?? [];
  } catch {
    return [];
  }
}

type SurveyItem = [number, number, number, number | null, string, number | null, number | null, string, number | null, string, string];

/** Build the static grid (once). Safe to call repeatedly. */
export function buildStaticIndex(engine: GameEngine): Promise<void> {
  if (building) return building;
  building = (async () => {
    // Trees: NParks survey items that were actually planted (a trunk stands within 2.5 m).
    const survey = (await loadSurveyTrees()) as unknown as { species: [string, string, string, string][]; items: SurveyItem[] } | null;
    const trunks = (window as unknown as { __surveyTrees?: { trunks: [number, number, string, boolean][] } }).__surveyTrees?.trunks ?? [];
    if (survey && trunks.length) {
      const tg = new Map<number, [number, number][]>();
      for (const [x, z] of trunks) {
        const k = cellKey(Math.floor(x / 4), Math.floor(z / 4));
        (tg.get(k) ?? tg.set(k, []).get(k)!).push([x, z]);
      }
      const nearTrunk = (x: number, z: number) => {
        const cx = Math.floor(x / 4), cz = Math.floor(z / 4);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [tx, tz] of tg.get(cellKey(cx + i, cz + j)) ?? []) if (Math.hypot(tx - x, tz - z) < 2.5) return [tx, tz] as [number, number];
        return null;
      };
      survey.items.forEach((it, i) => {
        const t = nearTrunk(it[0], it[1]);
        if (!t) return;
        const sp = survey.species[it[2]] ?? ['', '', '', ''];
        put(lazy({ key: `tree-${it[10] || i}`, kind: 'tree', x: t[0], y: 3.2, z: t[1], near: 6 }, () => treeSubject({ key: `tree-${it[10] || i}`, scientific: sp[0], english: sp[1], heightMin: it[5], heightMax: it[6], age: it[8], heritage: it[9] === 'H' })));
      });
    }
    const [signs, signals, crossings, stops, taxis, mrt] = await Promise.all([
      layer<[number, number, string, number, string, string]>('traffic_signs'),
      layer<[number, number, string, number]>('traffic_signals'),
      layer<{ p: [number, number][] }>('road_crossings'),
      layer<[number, number, string, string]>('bus_stops'),
      layer<[number, number, string, number, string]>('taxi_stands'),
      layer<[number, number, string, string]>('mrt_exits'),
    ]);
    signs.forEach(([x, z, desc], i) => {
      if (!signIsLearnable(desc)) return;
      const key = `sign-${i}`;
      put(lazy({ key, kind: 'sign', x, y: 2.5, z, near: 4.5 }, () => {
        const st = nearestStreet(x, z, 30);
        return signSubject(key, desc, st ? streetEntryId(st) : null);
      }));
    });
    signals.forEach(([x, z, type], i) => {
      if (/beacon/i.test(type)) return;
      const key = `signal-${i}`;
      put(lazy({ key, kind: 'signal', x, y: 3.2, z, near: 4.5 }, () => signalSubject(key, type)));
    });
    crossings.forEach((c, i) => {
      if (!c.p || c.p.length < 2) return;
      const a = c.p[0], b = c.p[c.p.length - 1];
      const key = `crossing-${i}`;
      put(lazy({ key, kind: 'crossing', x: (a[0] + b[0]) / 2, y: 0.6, z: (a[1] + b[1]) / 2, near: 5 }, () => crossingSubject(key)));
    });
    stops.forEach(([x, z, code], i) => {
      const key = `busstop-${code || i}`;
      put(lazy({ key, kind: 'busstop', x, y: 2.8, z, near: 7 }, () => busStopSubject(key, code)));
    });
    taxis.forEach(([x, z, type, lots, desc], i) => {
      if (type !== 'TSTAND') return;
      const key = `taxistand-${i}`;
      put(lazy({ key, kind: 'taxistand', x, y: 2.6, z, near: 6 }, () => taxiStandSubject(key, desc, lots)));
    });
    mrt.forEach(([x, z, station, exit], i) => {
      const key = `mrt-${i}`;
      put(lazy({ key, kind: 'mrt', x, y: 3.5, z, near: 8 }, () => mrtSubject(key, station, exit)));
    });
    // Shop signboards (real businesses + templates). One per sign position.
    SHOP_SIGNS.forEach((s, i) => {
      const shop = SHOPS[s.shop];
      if (!shop) return;
      const key = `shop-${i}`;
      put(lazy({ key, kind: 'shop', x: s.x + s.nx * 0.6, y: 3.3, z: s.z + s.nz * 0.6, near: 5.5, nx: s.nx, nz: s.nz }, () => {
        const f = signFor(s.shop);
        return shopSubject(key, shop.kind, shop.cn, shop.en, f ? { c: f.word.focus, py: f.word.pinyin, en: f.word.english } : undefined);
      }));
    });
    // Maxwell hawker stalls (real menus) and the hall itself.
    // Every open stall gets a label over its counter: the stall's name and its signature dish. The
    // eight hero stalls keep their curated words (registry MAXWELL_STALLS).
    for (const fs of maxwellFoodStalls()) {
      const hero = MAXWELL_STALLS.find((h) => h.id === fs.id);
      // fs.x/z is where you stand; the label sits over the counter top, 1.7 m behind (as before)
      put(lazy({ key: `stall-${fs.id}`, kind: 'stall', x: fs.x - fs.nx * 1.7, y: 2.5, z: fs.z - fs.nz * 1.7, near: 4.5, nx: fs.nx, nz: fs.nz }, () => {
        const sub = hero ? stallSubject(hero) : foodStallSubject(fs);
        return hero ? { ...sub, kicker: `Hawker stall · ${fs.en}` } : sub;
      }));
    }
    put(lazy({ key: 'landmark-maxwell', kind: 'landmark', x: MAXWELL_CENTER_X, y: 7, z: MAXWELL_CENTER_Z, near: 22 }, () => landmarkSubject('maxwell', 'landmark-maxwell')));
    for (const sp of CHINATOWN_SPOTS) {
      if (sp.kind !== 'landmark') continue;
      const p = engine.spotXZ(sp.id) ?? gpsToLocalXZ(sp.lat, sp.lng);
      put(lazy({ key: sp.id, kind: 'landmark', x: p.x, y: 8, z: p.z, near: 18 }, () => landmarkSubject(sp.id)));
    }
  })();
  return building;
}

export const staticIndexSize = () => staticCount;

/** Static candidates within r of (x, z): reads only the overlapping grid cells. */
export function staticNear(x: number, z: number, r: number, out: Candidate[]) {
  const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL);
  const d0 = Math.floor((z - r) / CELL), d1 = Math.floor((z + r) / CELL);
  for (let cx = c0; cx <= c1; cx++)
    for (let cz = d0; cz <= d1; cz++) {
      const a = grid.get(cellKey(cx, cz));
      if (!a) continue;
      for (const it of a) if (Math.abs(it.x - x) < r && Math.abs(it.z - z) < r) out.push(it);
    }
}

/** Every static learnable (for per-street progress). */
export function staticAll(): Candidate[] {
  const out: Candidate[] = [];
  grid.forEach((a) => out.push(...a));
  return out;
}

// ---------------------------------------------------------------- moving things

const subjectCache = new Map<string, InspectSubject | null>();
const cached = (key: string, mk: () => InspectSubject | null) => {
  if (!subjectCache.has(key)) subjectCache.set(key, mk());
  return subjectCache.get(key) ?? null;
};
const groupId = new WeakMap<object, number>();
let gid = 0;
const idOf = (o: object) => groupId.get(o) ?? (groupId.set(o, ++gid), gid);

/** Moving candidates within r of (x, z). */
export function dynamicNear(engine: GameEngine, x: number, z: number, r: number, out: Candidate[], withPeople: boolean) {
  const w = engine.learnWorld();
  const near = (o: THREE.Object3D) => Math.abs(o.position.x - x) < r && Math.abs(o.position.z - z) < r;
  const livePos = (o: THREE.Object3D, y: number) => () => ({ x: o.position.x, y: o.position.y + y, z: o.position.z });
  for (const tv of w.traffic) {
    const g = tv.group;
    if (g === w.driving || !g.visible || !near(g)) continue;
    const L = g.userData.learn as { type: string; color: string | null; livery?: string; plate?: string } | undefined;
    const key = `car-${idOf(g)}`;
    out.push({ key, kind: 'vehicle', x: g.position.x, y: 1.7, z: g.position.z, near: 5.5, live: livePos(g, 1.7), make: () => cached(key, () => vehicleSubject({ key, type: L?.type ?? 'sedan', color: L?.color, livery: L?.livery, plate: L?.plate })) });
  }
  for (const b of w.buses) {
    const g = b.group;
    if (g === w.driving || !near(g)) continue;
    const L = g.userData.learn as { bus?: string; dest?: string; double?: boolean } | undefined;
    const key = `bus-${idOf(g)}`;
    out.push({ key, kind: 'bus', x: g.position.x, y: 3.6, z: g.position.z, near: 8, live: livePos(g, 3.6), make: () => cached(key, () => busSubject(key, L?.bus, L?.dest, Boolean(L?.double ?? b.type === 'double'))) });
  }
  for (const g of w.cops) {
    if (g === w.driving || !near(g)) continue;
    const key = `cop-${idOf(g)}`;
    out.push({ key, kind: 'vehicle', x: g.position.x, y: 1.8, z: g.position.z, near: 5.5, live: livePos(g, 1.8), make: () => cached(key, () => vehicleSubject({ key, type: 'police' })) });
  }
  for (const s of w.spots) {
    const sp = s.spot;
    if (sp.kind !== 'vehicle' || !s.vehicleState) continue;
    const g = s.vehicleState.group;
    if (g === w.driving || !near(g) || /^(traffic-car|bus|police-car)-/.test(sp.id)) continue;
    const key = `spot-${sp.id}`;
    const type = sp.isTaxi ? 'taxi' : sp.isSports ? 'sports' : sp.carStyle ?? 'sedan';
    const livery = sp.isTaxi ? (/yellow/i.test(sp.name) ? 'cdg_yellow' : 'cdg') : undefined;
    out.push({ key, kind: 'vehicle', x: g.position.x, y: 1.7, z: g.position.z, near: 5.5, live: livePos(g, 1.7), make: () => cached(key, () => vehicleSubject({ key, type, color: sp.vehicleColor, livery, plate: sp.plate })) });
  }
  if (!withPeople) return;
  const hour = gameHour();
  w.people.forEach((p, i) => {
    const o = p.obj;
    if (!o.visible || p.kind === 'cook' || !near(o) || w.isDown(p)) return;
    const key = `person-${i}`;
    const arch = o.userData.learnArchetype as string | undefined;
    out.push({ key, kind: 'person', x: o.position.x, y: o.position.y + 2.2, z: o.position.z, near: 3.2, live: livePos(o, 2.2), make: () => personSubject(key, p.name, arch, p.female, hour) });
  });
}
