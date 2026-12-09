// Hero traffic in the game (opt-in: ?heroTraffic=1 or localStorage['zb.heroTraffic'] = '1').
//
// Builds the lane graph (laneGraph.ts) from the kerb-fitted roads and the LTA paint, runs the district
// simulation (trafficSim.ts) on the signal clock the lenses show, and draws it with the existing
// vehicle models (am-vehicles / am-herocar own their looks; nothing here models a vehicle):
//   level 0, near the camera: a pool of full models (buildSedan / buildMotorcycle), wheels turning
//     and front wheels steering, drivers from the engine's pool;
//   level 1, to the draw distance: the coarse far bodies, instanced per body style (the parked
//     fleet's geometry and materials), one draw call per style;
//   level 2, beyond it: simulated only (stepped less often far away).
// Brake lights, indicators and hazards are one instanced mesh of small emissive quads driven by what
// each driver does. The tier sets the pool sizes and distances (docs/traffic/TRAFFIC_NUMBERS.md).
import * as THREE from 'three';
import { getBodyMaterial, getFleetBodyMaterial, getStyle, SPECS, STYLE_CFG, type ModelStyle } from '../carModels';
import { getFittedRoads, getRawRoads } from '../kerbFit';
import { lorryFarGeometry, LORRY_HALF_LEN, type LorryBody, type LorryCargo } from '../lorry';
import { loadLtaRoadData } from '../ltaRoadPaint';
import { buildMotorcycle } from '../motorcycle';
import { buildSgBus, type BusParts } from '../transit';
import { busRoutesFrom, type BusRoutesFile, type BusStopsFile } from './busRoutes';
import { buildSedan, sgPlate, taxiSignMaterial, type CarLivery, type CarStyle, type TaxiSign } from '../sedan';
import { signalClock, stopPointsFor, vehicleAspect } from '../trafficSignals';
import { parkedRegistry } from '../vehicles/parkedRegistry';
import { buildLaneGraph, type LaneGraph, type RawRoad, type Track } from './laneGraph';
import { TrafficSim, type EngineSource, type Obstacle, type SimContext, type SoundEvent, type StopLine, type Vehicle } from './trafficSim';

export type Tier = 'low' | 'medium' | 'high';

/** Per tier: vehicles in the district at midday, level-0 pool, distances (m). */
export const TRAFFIC_TIERS: Record<Tier, { base: number; pool: number; near: number; draw: number; motoRiders: number; buses: number }> = {
  low: { base: 240, pool: 6, near: 18, draw: 160, motoRiders: 3, buses: 4 },
  medium: { base: 400, pool: 14, near: 30, draw: 250, motoRiders: 6, buses: 10 },
  high: { base: 400, pool: 24, near: 42, draw: 340, motoRiders: 10, buses: 16 },
};

export function heroTrafficOn() {
  try {
    const q = new URLSearchParams(location.search).get('heroTraffic');
    if (q !== null) return q !== '0';
    return localStorage.getItem('zb.heroTraffic') === '1';
  } catch {
    return false;
  }
}

/** The hour the traffic runs at: ?clock=HH:MM, else 12:30 by day and 21:00 at night. */
function clockHour(night: boolean) {
  const c = new URLSearchParams(location.search).get('clock');
  const m = c?.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (m) return (+m[1] % 24) + (m[2] ? +m[2] / 60 : 0);
  return night ? 21 : 12.5;
}

interface Slot {
  key: string;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  near: THREE.Object3D[];
  far: THREE.Object3D[];
  by: number; // vehicle id, 0 = free
  bus?: BusParts;
  doorK?: number;
  /** taxis: the roof sign mesh and what it shows */
  signMesh?: THREE.Mesh;
  sign?: string;
}

interface FarBucket {
  im: THREE.InstancedMesh;
  /** extra parts drawn with the same matrices (lorry parts) */
  parts: THREE.InstancedMesh[];
  n: number;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);
const col = new THREE.Color();

/** Lamp corners for a body style: rear x, rear y, rear z, front x, front y, front z. */
function lampGeom(v: Vehicle): [number, number, number, number, number, number] {
  if (v.kind === 'moto') return [0.06, 0.82, -0.98, 0.12, 0.95, 0.95];
  if (v.kind === 'bus') return [1.08, 0.95, -v.len / 2 - 0.02, 1.08, 0.78, v.len / 2 + 0.02];
  if (v.kind === 'lorry') return [0.85, 0.85, -LORRY_HALF_LEN - 0.03, 0.82, 0.78, LORRY_HALF_LEN + 0.03];
  const sp = SPECS[v.style as ModelStyle] ?? SPECS.sedan;
  const cfg = STYLE_CFG[v.style as ModelStyle] ?? STYLE_CFG.sedan;
  const hwR = sp.hwMax[sp.hwMax.length - 1][1];
  const hwF = sp.hwMax[0][1];
  return [hwR - 0.17, cfg.plateR + 0.28, sp.zMin - 0.03, hwF - 0.14, cfg.plateF + 0.22, sp.zMax + 0.01];
}

export class HeroTraffic {
  graph: LaneGraph;
  sim: TrafficSim;
  readonly cfg: (typeof TRAFFIC_TIERS)[Tier];
  private ctx: SimContext;
  private sigOffset = 0;
  private slots: Slot[] = [];
  private buckets = new Map<string, FarBucket>();
  private lamps: THREE.InstancedMesh;
  private pools: THREE.InstancedMesh;
  private stopCache = new Map<number, { v: number; stops: StopLine[] }>();
  private proxies: THREE.Object3D[] = [];
  private night = false;
  /** last frame's numbers (window.__heroTraffic) */
  info = { vehicles: 0, moving: 0, drawnNear: 0, drawnFar: 0, lamps: 0, simMs: 0, drawMs: 0, hour: 12.5, byKind: {} as Record<string, number>, why: {} as Record<string, number> };

  private constructor(private scene: THREE.Scene, graph: LaneGraph, public tier: Tier, night: boolean, busRoutes?: ReturnType<typeof busRoutesFrom>, lots?: { p: [number, number][][]; type: string }[]) {
    this.graph = graph;
    this.cfg = TRAFFIC_TIERS[tier];
    const stands = (window as unknown as { __zbTaxiStands?: { x: number; z: number; lots: number }[] }).__zbTaxiStands ?? [];
    this.sim = new TrafficSim(graph, { base: this.cfg.base, seed: 20261209, taxiStands: stands, busRoutes });
    this.sim.hour = clockHour(night);
    this.night = night;
    // the street dressing's parallel-parked cars can pull out (and others take the free lots)
    let spots = 0;
    for (const e of parkedRegistry.all()) {
      const k = e.spot.kind;
      if (e.taken || !['sedan', 'suv', 'mpv', 'premium', 'hatch', 'prius', 'van'].includes(k)) continue;
      if (this.sim.addSpot({ x: e.spot.x, z: e.spot.z, yaw: e.spot.yaw, kind: k, colour: e.spot.colour, seed: e.spot.seed, take: () => parkedRegistry.take(e) }) >= 0) spots++;
    }
    // the URA lots the dressing left empty: parked vehicles of the sim (80% taken, as the dated photos
    // of Temple St, Mosque St and Keong Saik Rd show at midday)
    if (lots) {
      const near: unknown[] = [];
      const f = this.sim.fillLots(lots, 0.8, (x, z) => parkedRegistry.near(x, z, 2.6, near as never).length > 0);
      console.info(`[heroTraffic] URA lots filled by the sim: ${f.added} spots, ${f.taken} taken`);
    }
    this.ctx = {
      t: 0,
      camX: 0,
      camZ: 0,
      aspect: (sl) => vehicleAspect(sl.off, sl.grp, this.ctx.t + this.sigOffset),
      stopsOf: (t) => this.stopsOf(t),
      obstacles: [],
    };
    // lamps: one instanced quad mesh, colour per instance (HDR, untonemapped so it reads as a light)
    // the lens: a rounded shape with a hot core and a soft edge (reads as a lamp, not a painted square)
    const lens = document.createElement('canvas');
    lens.width = 64;
    lens.height = 32;
    {
      const c = lens.getContext('2d')!;
      const g = c.createRadialGradient(32, 16, 2, 32, 16, 30);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(2, 3, 60, 26, 11);
      c.fill();
    }
    const lensTex = new THREE.CanvasTexture(lens);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff', map: lensTex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.lamps = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), lampMat, 2400);
    this.lamps.name = 'heroTrafficLamps';
    this.lamps.frustumCulled = false;
    this.lamps.count = 0;
    this.lamps.setColorAt(0, col.set('#000000'));
    scene.add(this.lamps);
    // at night: the pools the headlamps throw on the road ahead and the red wash behind the tail lamps
    // (additive decals on the carriageway; wet-road reflections of the lamps are am-atmosphere's SSR)
    const pool = document.createElement('canvas');
    pool.width = 64;
    pool.height = 128;
    {
      const c = pool.getContext('2d')!;
      const img = c.createImageData(64, 128);
      for (let y = 0; y < 128; y++)
        for (let x = 0; x < 64; x++) {
          // v = 0 at the lamps .. 1 at the far end; brightest a few metres out, widening with distance
          const v = y / 127, u = (x / 63 - 0.5) * 2;
          const w = 0.35 + 0.65 * v;
          const across = Math.max(0, 1 - (u / w) ** 2);
          const along = Math.min(1, v * 6) * (1 - v) ** 1.6;
          const a = Math.round(255 * across * along);
          const i = (y * 64 + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
          img.data[i + 3] = a;
        }
      c.putImageData(img, 0, 0);
    }
    const poolMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pool), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    this.pools = new THREE.InstancedMesh(pg, poolMat, 240);
    this.pools.name = 'heroTrafficLightPools';
    this.pools.frustumCulled = false;
    this.pools.count = 0;
    this.pools.renderOrder = 2;
    this.pools.setColorAt(0, col.set('#000000'));
    scene.add(this.pools);
    console.info(`[heroTraffic] ${this.sim.busRuns.length} bus service runs`);
    console.info(`[heroTraffic] ${graph.stats.lanes} lanes (${graph.stats.laneKm.toFixed(1)} lane-km), ${graph.stats.conns} connectors, ${graph.sources.length} sources, ${spots} parking spots; tier ${tier}, ${this.cfg.base} vehicles at midday`);
  }

  /** Build once the world, the kerb fit, the LTA layers and the parked fleet exist. */
  static async create(scene: THREE.Scene, tier: Tier, night: boolean, cam: THREE.Vector3) {
    const t0 = performance.now();
    const raw = getRawRoads();
    const fitted = getFittedRoads();
    if (!raw) throw new Error('heroTraffic: no roads');
    const lta = await loadLtaRoadData();
    const marks = lta ? { lanes: lta.lanes as { t: string; p: [number, number][] }[], arrows: [] as [number, number, string, number][], lots: lta.lots as { p: [number, number][][]; type: string }[] } : null;
    // arrows and taxi stands come in their own files
    const [arrows, stands, busR, busS] = await Promise.all([
      fetch('/data/open/arrow_markings.json').then((r) => r.json()).then((d) => d.items).catch(() => []),
      fetch('/data/open/taxi_stands.json').then((r) => r.json()).then((d) => d.items).catch(() => []),
      fetch('/data/open/bus_routes.json').then((r) => r.json() as Promise<BusRoutesFile>).catch(() => null),
      fetch('/data/open/bus_stops.json').then((r) => r.json() as Promise<BusStopsFile>).catch(() => null),
    ]);
    if (marks) marks.arrows = arrows;
    (window as unknown as { __zbTaxiStands?: unknown }).__zbTaxiStands = (stands as [number, number, string, number][]).map(([x, z, , lots]) => ({ x, z, lots }));
    const graph = buildLaneGraph(raw as RawRoad[], fitted as RawRoad[] | null, marks);
    const ht = new HeroTraffic(scene, graph, tier, night, busR && busS ? busRoutesFrom(busR, busS) : undefined, marks?.lots);
    ht.ctx.camX = cam.x;
    ht.ctx.camZ = cam.z;
    // warm up 90 s on the signal clock so queues stand at the lights when the player arrives
    const warm = 90;
    ht.sigOffset = signalClock() - warm;
    ht.ctx.t = 0;
    ht.sim.seed(ht.ctx, warm);
    ht.sigOffset = signalClock() - ht.ctx.t;
    console.info(`[heroTraffic] built and warmed in ${(performance.now() - t0).toFixed(0)} ms; problems: ${graph.stats.problems.length}`);
    (window as unknown as { __heroTraffic?: unknown }).__heroTraffic = ht;
    // the parked dressing too, for the sheets' per-frame counts (tools/traffic/shots.mjs)
    (window as unknown as { __zbParked?: unknown }).__zbParked = parkedRegistry;
    return ht;
  }

  private stopsOf(t: Track): StopLine[] {
    // recomputed when the signal heads or the paint change (stopPointsFor caches per polyline)
    const sp = stopPointsFor(t.pts, t.cum);
    const c = this.stopCache.get(t.id);
    if (c && c.v === sp.length) return c.stops;
    const stops = sp.filter((q) => q.s > t.len - 40).map((q) => ({ s: Math.min(q.s, t.len - 0.5), off: q.off, grp: q.grp }));
    this.stopCache.set(t.id, { v: sp.length, stops });
    return stops;
  }

  setNight(n: boolean) {
    if (n !== this.night && !new URLSearchParams(location.search).get('clock')) this.sim.hour = clockHour(n);
    this.night = n;
  }

  // ------------------------------------------------------------------------------- frame update

  /**
   * Step the simulation and draw. `obstacles`: the player (on foot or the car) and the engine's buses.
   * `pedCap`: the engine's people-in-front check.
   */
  update(camera: THREE.Camera, obstacles: Obstacle[], pedCap?: SimContext['pedCap']) {
    const t0 = performance.now();
    const now = signalClock() - this.sigOffset;
    const dt = Math.min(0.1, Math.max(0, now - this.ctx.t));
    if (now - this.ctx.t > 1) this.sigOffset = signalClock() - this.ctx.t - 0.1; // a long pause: do not race
    this.ctx.t += dt;
    this.ctx.camX = camera.position.x;
    this.ctx.camZ = camera.position.z;
    this.ctx.obstacles = obstacles;
    this.ctx.pedCap = pedCap;
    if (dt > 0) this.sim.step(dt, this.ctx);
    // sound hooks: one-shots to the listeners, engines near the camera for the audio system to read
    const ev = this.sim.drainSounds();
    if (ev.length) for (const cb of this.soundListeners) cb(ev);
    this.sim.engineSources(this.ctx.camX, this.ctx.camZ, 80, 12, this.engines);
    const t1 = performance.now();
    this.draw(camera);
    const t2 = performance.now();
    const i = this.info;
    i.simMs = i.simMs * 0.9 + (t1 - t0) * 0.1;
    i.drawMs = i.drawMs * 0.9 + (t2 - t1) * 0.1;
    i.hour = this.sim.hour;
    i.vehicles = this.sim.vehicles.length;
  }

  private soundListeners: ((ev: SoundEvent[]) => void)[] = [];
  /** the nearest running engines this frame (window.__heroTraffic.engines), nearest first */
  engines: EngineSource[] = [];
  /** Sound hook: called each frame with the horn / tyre / brake / kneel / doors / pull-out events. */
  onSound(cb: (ev: SoundEvent[]) => void) {
    this.soundListeners.push(cb);
    return () => {
      this.soundListeners = this.soundListeners.filter((c) => c !== cb);
    };
  }

  private frustum = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  private sph = new THREE.Sphere();

  private draw(camera: THREE.Camera) {
    const cx = camera.position.x, cz = camera.position.z;
    camera.updateMatrixWorld();
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    const near2 = this.cfg.near ** 2, draw2 = this.cfg.draw ** 2;
    // which vehicles are near (level 0): the closest ones up to the pool size
    const vs = this.sim.vehicles;
    const d2 = vs.map((v) => (v.x - cx) ** 2 + (v.z - cz) ** 2);
    const nearIds = new Set<number>();
    const cand = vs.map((v, k) => k).filter((k) => d2[k] < near2).sort((a, b) => d2[a] - d2[b]);
    let motos = 0;
    // buses: the nearest within the draw distance get a full model (there is no far bus body)
    const busCand = vs.map((v, k) => k).filter((k) => vs[k].kind === 'bus' && d2[k] < draw2).sort((a, b) => d2[a] - d2[b]);
    for (const k of busCand.slice(0, this.cfg.buses)) nearIds.add(vs[k].id);
    for (const k of cand) {
      const v = vs[k];
      if (v.kind === 'bus') continue;
      if (v.kind === 'moto') {
        if (motos >= this.cfg.motoRiders) continue;
        motos++;
      }
      if (nearIds.size >= this.cfg.pool + Math.min(busCand.length, this.cfg.buses)) break;
      nearIds.add(v.id);
    }
    // free the slots of vehicles no longer near (or gone)
    for (const s of this.slots) {
      if (s.by && !nearIds.has(s.by)) {
        s.by = 0;
        s.group.visible = false;
      }
    }
    const kinds: Record<string, number> = {};
    for (const b of this.buckets.values()) b.n = 0;
    let lampN = 0, drawnNear = 0, drawnFar = 0, poolN = 0;
    const blink = Math.floor(this.ctx.t / 0.36) % 2 === 0;
    const lampMs = this.lamps.instanceMatrix.array as Float32Array;
    for (let k = 0; k < vs.length; k++) {
      const v = vs[k];
      kinds[v.kind] = (kinds[v.kind] ?? 0) + 1;
      if (d2[k] > draw2) continue;
      // view frustum (with a margin for shadows close by)
      if (d2[k] > 60 * 60) {
        this.sph.center.set(v.x, 1, v.z);
        this.sph.radius = v.len;
        if (!this.frustum.intersectsSphere(this.sph)) continue;
      }
      let slot: Slot | null = null;
      if (nearIds.has(v.id)) slot = this.slotFor(v);
      if (slot) {
        drawnNear++;
        const g = slot.group;
        g.visible = true;
        g.position.set(v.x, 0.04, v.z);
        g.rotation.order = 'YXZ';
        g.rotation.y = v.yaw;
        // pitch under braking and acceleration
        g.rotation.x = Math.max(-0.02, Math.min(0.02, -v.acc * 0.004));
        for (const w of slot.wheels) {
          w.rotation.x = v.roll / 0.33;
          if (w.userData.front) w.rotation.y = v.steer * 0.6;
        }
        g.userData.heroVehicle = v.id;
        // the roof sign follows the taxi: green TAXI for hire, red HIRED with a fare, BUSY when booked
        if (slot.signMesh && v.sign && slot.sign !== v.sign) {
          slot.signMesh.material = taxiSignMaterial(v.sign as TaxiSign, v.livery as CarLivery);
          slot.sign = v.sign;
        }
        if (slot.bus) {
          // kneeling at the stop: the kerb side drops ~7 cm on the air suspension, doors open
          const k = v.kneel ? 1 : 0;
          slot.doorK = (slot.doorK ?? 0) + Math.max(-0.05, Math.min(0.05, k - (slot.doorK ?? 0)));
          g.position.y = 0.04 - 0.07 * slot.doorK;
          g.rotation.z = -0.012 * slot.doorK;
          slot.bus.doors.set(0, slot.doorK);
          slot.bus.doors.set(1, slot.doorK);
          for (const w of slot.wheels) w.rotation.x = -v.roll / 0.5;
        }
      } else {
        if (v.kind === 'bus') continue;
        // motorcycles are only drawn with a rider (level 0)
        if (v.kind === 'moto') continue;
        const b = this.bucketFor(v);
        if (!b) continue;
        if (b.n >= b.im.instanceMatrix.count) continue;
        tmpQ.setFromAxisAngle(UP, v.yaw);
        tmpM.compose(tmpP.set(v.x, 0.04, v.z), tmpQ, tmpS);
        b.im.setMatrixAt(b.n, tmpM);
        for (const p of b.parts) p.setMatrixAt(b.n, tmpM);
        if (b.im.instanceColor) b.im.setColorAt(b.n, col.set(v.colour));
        b.n++;
        drawnFar++;
      }
      // lamps within 150 m; light pools on the road within 90 m at night
      if (d2[k] < 150 * 150 && lampN < 2390) lampN = this.addLamps(v, lampN, blink, lampMs);
      if (this.night && d2[k] < 90 * 90 && poolN < 238 && v.mode !== 'parked') poolN = this.addPools(v, poolN);
    }
    for (const b of this.buckets.values()) {
      for (const im of [b.im, ...b.parts]) {
        im.count = b.n;
        im.visible = b.n > 0;
        im.instanceMatrix.needsUpdate = true;
      }
      if (b.im.instanceColor) b.im.instanceColor.needsUpdate = true;
    }
    this.pools.count = poolN;
    this.pools.instanceMatrix.needsUpdate = true;
    if (this.pools.instanceColor) this.pools.instanceColor.needsUpdate = true;
    this.lamps.count = lampN;
    this.lamps.instanceMatrix.needsUpdate = true;
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
    const i = this.info;
    i.drawnNear = drawnNear;
    i.drawnFar = drawnFar;
    i.lamps = lampN;
    i.byKind = kinds;
    i.moving = vs.filter((v) => v.mode === 'drive' && v.v > 0.5).length;
    const why: Record<string, number> = {};
    for (const v of vs) if (v.mode === 'drive' && v.v < 0.2) why[v.why] = (why[v.why] ?? 0) + 1;
    i.why = why;
  }

  private lampCol = new THREE.Color();
  private lampScale = new THREE.Vector3();
  private addLamps(v: Vehicle, n: number, blink: boolean, _ms: Float32Array) {
    const [rx, ry, rz, fx, fy, fz] = lampGeom(v);
    const tail = this.night && v.mode !== 'parked' ? 0.9 : 0;
    const brake = v.brake ? (this.night ? 3.2 : 2.4) : tail;
    const ind = (on: boolean) => (on && blink ? 2.2 : 0);
    const hz = v.hazard;
    const quads: [number, number, number, number, number, number, number, number, number][] = [];
    // [x, y, z, w, h, r, g, b, facing (1 = forward)]
    if (brake > 0) {
      if (v.kind === 'moto') quads.push([0, ry, rz, 0.12, 0.06, brake, 0.04 * brake, 0.02 * brake, -1]);
      else for (const sx of [-1, 1]) quads.push([sx * rx, ry, rz, 0.24, 0.085, brake, 0.05 * brake, 0.03 * brake, -1]);
      // high-level brake light on cars
      if (v.brake && v.kind !== 'moto' && v.kind !== 'lorry') quads.push([0, ry + 0.42, rz + 0.12, 0.34, 0.035, brake * 0.8, 0.03, 0.02, -1]);
    }
    // headlamps (dipped) at night, parked vehicles dark
    if (this.night && v.mode !== 'parked') {
      if (v.kind === 'moto') quads.push([0, fy + 0.05, fz, 0.16, 0.1, 3.2, 3.0, 2.6, 1]);
      else for (const sx of [-1, 1]) quads.push([sx * (fx - 0.16), fy + 0.06, fz + 0.01, 0.26, 0.11, 3.4, 3.2, 2.8, 1]);
    }
    const L = ind(v.indL || hz), R = ind(v.indR || hz);
    for (const [sx, a] of [[1, L], [-1, R]] as [number, number][]) {
      if (!a) continue;
      // local +x is the vehicle's left
      quads.push([sx * (rx + 0.06), ry - 0.07, rz, 0.1, 0.06, a, a * 0.45, 0, -1]);
      quads.push([sx * fx, fy, fz, 0.1, 0.05, a, a * 0.45, 0, 1]);
    }
    if (!quads.length) return n;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    for (const [x, y, z, w, h, r, g, b, f] of quads) {
      if (n >= 2390) break;
      // local (x, z) to world: forward = (sin yaw, cos yaw), left = (cos yaw, -sin yaw)
      const wx = v.x + x * c + z * s, wz = v.z - x * s + z * c;
      tmpQ.setFromAxisAngle(UP, v.yaw + (f > 0 ? 0 : Math.PI));
      tmpM.compose(tmpP.set(wx, y + 0.04, wz), tmpQ, this.lampScale.set(w, h, 1));
      this.lamps.setMatrixAt(n, tmpM);
      this.lamps.setColorAt(n, this.lampCol.setRGB(r, g, b));
      n++;
    }
    return n;
  }

  /** The road lit ahead of the headlamps (a warm pool) and the red wash behind the tail lamps. */
  private addPools(v: Vehicle, n: number) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const half = v.len / 2;
    const w = v.kind === 'moto' ? 2.2 : v.kind === 'bus' || v.kind === 'lorry' ? 3.6 : 3.2;
    const L = v.kind === 'moto' ? 9 : 14;
    tmpQ.setFromAxisAngle(UP, v.yaw);
    tmpM.compose(tmpP.set(v.x + fx * (half + 0.2), 0.06, v.z + fz * (half + 0.2)), tmpQ, this.lampScale.set(w, 1, L));
    this.pools.setMatrixAt(n, tmpM);
    this.pools.setColorAt(n, this.lampCol.setRGB(0.55, 0.5, 0.42));
    n++;
    // tail: short and red, brighter under braking
    const k = v.brake ? 0.5 : 0.22;
    tmpQ.setFromAxisAngle(UP, v.yaw + Math.PI);
    tmpM.compose(tmpP.set(v.x - fx * (half + 0.1), 0.06, v.z - fz * (half + 0.1)), tmpQ, this.lampScale.set(w * 0.8, 1, 3.5));
    this.pools.setMatrixAt(n, tmpM);
    this.pools.setColorAt(n, this.lampCol.setRGB(k, k * 0.06, k * 0.04));
    return n + 1;
  }

  /**
   * Headlamps of the moving vehicles within r m, nearest first: position and direction of each lamp
   * (for am-atmosphere's beams in rain, which today reads only the engine's own cars).
   */
  headlampsNear(x: number, z: number, r: number, max: number, out: { p: THREE.Vector3; d: THREE.Vector3 }[] = []) {
    out.length = 0;
    const vs = this.sim.vehicles.filter((v) => v.mode !== 'parked' && (v.x - x) ** 2 + (v.z - z) ** 2 < r * r).sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2));
    for (const v of vs) {
      const [, , , fx, fy, fz] = lampGeom(v);
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      for (const sx of v.kind === 'moto' ? [0] : [-1, 1]) {
        if (out.length >= max) return out;
        const lx = sx * (fx - 0.16);
        out.push({ p: new THREE.Vector3(v.x + lx * c + fz * s, fy + 0.1, v.z - lx * s + fz * c), d: new THREE.Vector3(s, -0.04, c).normalize() });
      }
    }
    return out;
  }

  // ------------------------------------------------------------------------- models (level 0/1)

  private keyOf(v: Vehicle) {
    return `${v.kind}|${v.style}|${v.colour}|${v.livery}`;
  }
  private busSeq = 0;

  private slotFor(v: Vehicle): Slot | null {
    const key = this.keyOf(v);
    let s: Slot | null | undefined = this.slots.find((q) => q.by === v.id);
    if (s) return s;
    s = this.slots.find((q) => !q.by && q.key === key);
    if (!s) {
      const free = this.slots.filter((q) => !q.by);
      if (this.slots.length >= (this.cfg.pool + this.cfg.buses) * 2) {
        // recycle a free slot of another look
        if (!free.length) return null;
        const old = free[0];
        this.scene.remove(old.group);
        this.slots.splice(this.slots.indexOf(old), 1);
      }
      s = this.makeSlot(v, key);
      if (!s) return null;
      this.slots.push(s);
    }
    s.by = v.id;
    return s;
  }

  private makeSlot(v: Vehicle, key: string): Slot | null {
    let group: THREE.Group, wheels: THREE.Object3D[] = [], near: THREE.Object3D[] = [], far: THREE.Object3D[] = [];
    let bus: BusParts | undefined;
    if (v.kind === 'bus') {
      const run = this.sim.busRuns[v.busRun];
      // SG bus plates: SBS / SMRT / SG prefixes, invented numbers (the check letter is part of the format)
      const plate = `SG${(1000 + ((v.seed * 7) % 9000)).toString()}${'ABCDEGHJKLMPRSTUXYZ'[v.seed % 19]}`;
      bus = buildSgBus(v.style === 'double' ? 'double' : 'single', { no: run?.no ?? v.livery, dest: (run?.dest ?? '').toUpperCase(), via: '' }, plate);
      group = bus.group;
      wheels = bus.wheels;
      group.userData.learn = { bus: run?.no, dest: run?.dest, double: v.style === 'double', plate };
      group.name = 'heroTrafficBus';
      // the captain's seat: front right (right-hand drive), raised cab floor (a pooled driver sits there)
      group.userData.zbDoorInfo = { seat: new THREE.Vector3(-(bus.halfWid - 0.75), 0.25, bus.halfLen - 1.15) };
      this.busSeq++;
    } else if (v.kind === 'moto') {
      const m = buildMotorcycle(v.colour, { topBox: true, parked: false });
      group = m.group;
      group.userData.zbDoorInfo = { seat: new THREE.Vector3(0, -0.12, -0.18) };
      group.userData.heroMoto = true;
    } else {
      const plate = sgPlate(v.seed, v.kind === 'taxi' ? 'SH' + 'ABCDEFGHJ'[v.seed % 9] : v.kind === 'lorry' ? (['GBA', 'GBB', 'XD', 'YN'] as const)[v.seed % 4] : undefined);
      const parts =
        v.kind === 'lorry'
          ? buildSedan({ style: 'lorry', livery: 'private', color: v.colour, plate, plateStyle: 'black', lorryBody: v.livery.split('|')[0] as LorryBody, cargo: v.livery.split('|')[1] as LorryCargo })
          : buildSedan({ style: v.style as CarStyle, livery: v.kind === 'taxi' ? (v.livery as CarLivery) : 'private', color: v.colour, plate, plateStyle: 'black', sign: (v.sign || 'TAXI') as TaxiSign });
      group = parts.group;
      wheels = parts.wheels;
      near = parts.near;
      far = parts.far;
      for (const m of near) m.visible = true;
      for (const m of far) m.visible = false;
      for (const d of [...parts.detail, ...parts.small]) d.visible = true;
    }
    if (!bus) group.name = 'heroTrafficVehicle';
    group.userData.halfLen = v.len / 2;
    group.userData.halfWid = v.wid / 2;
    group.userData.fleetStyle = v.style;
    group.userData.learn = { type: v.kind, color: v.colour, livery: v.livery };
    this.scene.add(group);
    const signMesh = near.find((m) => m.userData.taxiSign) as THREE.Mesh | undefined;
    return { key, group, wheels, near, far, by: 0, bus, signMesh, sign: v.sign || 'TAXI' };
  }

  private bucketFor(v: Vehicle): FarBucket | null {
    const key = v.kind === 'taxi' ? `taxi|${v.livery}` : v.kind === 'lorry' ? `lorry|${v.colour}|${v.livery}` : `car|${v.style}`;
    let b = this.buckets.get(key);
    if (b) return b;
    const cap = v.kind === 'lorry' ? 60 : v.kind === 'taxi' ? 120 : 320;
    let im: THREE.InstancedMesh;
    const parts: THREE.InstancedMesh[] = [];
    if (v.kind === 'lorry') {
      const [body, cargo] = v.livery.split('|') as [LorryBody, LorryCargo];
      const ps = lorryFarGeometry(v.colour, body, cargo);
      const ims = ps.map((p) => new THREE.InstancedMesh(p.geometry, p.material, cap));
      im = ims[0];
      parts.push(...ims.slice(1));
    } else {
      const style = (v.kind === 'taxi' ? 'prius' : v.style) as ModelStyle;
      const st = getStyle(style);
      const mat = v.kind === 'taxi' ? getBodyMaterial(style, v.livery as 'cdg' | 'cdg_yellow', v.colour) : getFleetBodyMaterial(style, false);
      im = new THREE.InstancedMesh(st.far, mat, cap);
      if (v.kind !== 'taxi') im.setColorAt(0, col.set('#ffffff'));
    }
    for (const m of [im, ...parts]) {
      m.name = 'heroTrafficFar';
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      this.scene.add(m);
    }
    b = { im, parts, n: 0 };
    this.buckets.set(key, b);
    return b;
  }

  // ---------------------------------------------------------------------------- engine queries

  /** Level-0 groups in use (the engine seats its pooled drivers and riders in them). */
  nearGroups(): THREE.Group[] {
    return this.slots.filter((s) => s.by && s.group.visible).map((s) => s.group);
  }

  /**
   * Stand-ins for the vehicles within r m of (x, z): position, heading and half extents, for the
   * player's car body and the ragdolls (GameEngine.gatherNearCars / carBoxesNear).
   */
  proxiesNear(x: number, z: number, r: number, out: THREE.Object3D[]) {
    let n = 0;
    for (const v of this.sim.vehicles) {
      if (Math.abs(v.x - x) > r || Math.abs(v.z - z) > r) continue;
      let p = this.proxies[n];
      if (!p) this.proxies.push((p = new THREE.Object3D()));
      p.position.set(v.x, 0.04, v.z);
      p.rotation.set(0, v.yaw, 0);
      p.userData.halfLen = v.len / 2;
      p.userData.halfWid = v.wid / 2 + 0.05;
      p.userData.speed = v.mode === 'drive' ? v.v : 0;
      p.userData.heroVehicle = v.id;
      out.push(p);
      n++;
    }
    return n;
  }

  /** Is (x, z) inside a hero vehicle (padded)? */
  hitAt(x: number, z: number, pad: number) {
    for (const v of this.sim.vehicles) {
      const dx = x - v.x, dz = z - v.z;
      if (dx * dx + dz * dz > (v.len / 2 + 1.5) ** 2) continue;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < v.wid / 2 + pad && Math.abs(lz) < v.len / 2 + pad) return true;
    }
    return false;
  }

  dispose() {
    for (const s of this.slots) this.scene.remove(s.group);
    for (const b of this.buckets.values()) for (const m of [b.im, ...b.parts]) this.scene.remove(m);
    this.scene.remove(this.lamps);
    this.scene.remove(this.pools);
  }
}
