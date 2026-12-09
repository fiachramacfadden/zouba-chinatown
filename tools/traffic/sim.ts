// Headless run of the hero-traffic simulation on the real lane graph and signal heads, with the
// numbers the traffic sheet carries: vehicles by kind, density by road class, speeds, flow across a
// count line on South Bridge Rd, queues at its signals, stuck vehicles, overlaps, step cost.
//   npx tsx tools/traffic/sim.ts [hour=12.5] [base=300] [minutes=10] [--json out.json]
import { writeFileSync } from 'fs';
import { addSignalHead, stopPointsFor, vehicleAspect, SIGNAL_CYCLE } from '../../src/game/trafficSignals';
import { TrafficSim, type SimContext, type StopLine } from '../../src/game/traffic/trafficSim';
import type { Track } from '../../src/game/traffic/laneGraph';
import { loadGraph, loadSignalHeads, read } from './load';
import { busRoutesFrom } from '../../src/game/traffic/busRoutes';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const hour = +(args[0] ?? 12.5), base = +(args[1] ?? 300), minutes = +(args[2] ?? 10);
const g = loadGraph();
for (const h of loadSignalHeads(SIGNAL_CYCLE)) addSignalHead(h);
const stopCache = new Map<number, StopLine[]>();
const stopsOf = (t: Track) => {
  let s = stopCache.get(t.id);
  if (!s) stopCache.set(t.id, (s = stopPointsFor(t.pts, t.cum).filter((q) => q.s > t.len - 30).map((q) => ({ s: Math.min(q.s, t.len - 0.5), off: q.off, grp: q.grp }))));
  return s;
};
const stands = (read('open/taxi_stands.json').items as [number, number, string, number][]).map(([x, z, , lots]) => ({ x, z, lots }));
const busRoutes = process.env.NOBUS ? undefined : busRoutesFrom(read('open/bus_routes.json'), read('open/bus_stops.json'));
const sim = new TrafficSim(g, { base, seed: 7, taxiStands: stands, busRoutes });
// the URA kerb lots, 80% taken, as the game fills them (heroTraffic.ts: the dressing's cars stand in
// few of them; the sim fills the rest with its own parked vehicles)
const parked = sim.fillLots(read('open/parking_lots.json').items, 0.8, () => false).added;
const ctx: SimContext = {
  t: 0,
  camX: -9.5,
  camZ: 4.5,
  aspect: (sl) => (process.env.NOSIG ? 'green' : vehicleAspect(sl.off, sl.grp, ctx.t)),
  stopsOf,
  obstacles: [],
};
sim.hour = hour;
sim.noGate = !!process.env.NOGATE;
const tw = performance.now();
sim.seed(ctx, 90);
const warmMs = performance.now() - tw;

// count line across South Bridge Rd near the spawn (all its lanes)
const sbr = g.tracks.filter((t) => t.kind === 'lane' && t.name === 'South Bridge Road');
const crossings = new Map<number, number>();
let lastS = new Map<number, { track: number; s: number }>();
const countLane = sbr.reduce((best, t) => {
  const m = t.pts[t.pts.length >> 1];
  const d = Math.hypot(m[0] + 30, m[1] - 50);
  return d < best.d ? { t, d } : best;
}, { t: sbr[0], d: Infinity }).t;
const countLanes = countLane.sib;
const countS = countLane.len / 2;
let counted = 0;
const stuckSince = new Map<number, number>();
let stuck = 0, overlaps = 0, maxQueue = 0, samples = 0, speedSum = [0, 0, 0, 0], speedN = [0, 0, 0, 0], movSum = [0, 0, 0, 0], movN = [0, 0, 0, 0];
let bodyOverlaps = 0;
const soundCount: Record<string, number> = {};
const ovlPairs = new Set<string>();
const SIDE = ['Temple Street', 'Smith Street', 'Trengganu Street', 'Mosque Street', 'Pagoda Street', 'Sago Street', 'Keong Saik Road', 'Club Street', 'Upper Cross Street', 'New Bridge Road', 'Eu Tong Sen Street', 'South Bridge Road'];
const side: Record<string, { moving: number; stopped: number; loading: number; parked: number; dressing: number; n: number }> = {};
const ovlKinds: Record<string, number> = {};
type Body = { x: number; z: number; yaw: number; len: number; wid: number };
function obb(a: Body, b: Body) {
  const axes = [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2];
  const half = (v: Body) => [Math.max(0.1, v.len / 2 - 0.15), Math.max(0.1, v.wid / 2 - 0.15)];
  const [al, aw] = half(a), [bl, bw] = half(b);
  for (const t of axes) {
    const ux = Math.sin(t), uz = Math.cos(t);
    const proj = (v: Body, l: number, w: number) => l * Math.abs(Math.sin(v.yaw) * ux + Math.cos(v.yaw) * uz) + w * Math.abs(Math.cos(v.yaw) * ux - Math.sin(v.yaw) * uz);
    const d = Math.abs((b.x - a.x) * ux + (b.z - a.z) * uz);
    if (d > proj(a, al, aw) + proj(b, bl, bw)) return false;
  }
  return true;
}
const dt = 1 / 30;
const steps = Math.round((minutes * 60) / dt);
let stepMs = 0;
for (let i = 0; i < steps; i++) {
  ctx.t += dt;
  const a = performance.now();
  sim.step(dt, ctx);
  stepMs += performance.now() - a;
  for (const e of sim.drainSounds()) soundCount[e.kind] = (soundCount[e.kind] ?? 0) + 1;
  if (i % 30) continue;
  samples++;
  for (const v of sim.vehicles) {
    const prev = lastS.get(v.id);
    if (prev && countLanes.includes(v.track) && prev.track === v.track && prev.s < countS && v.s >= countS) counted++;
    if (v.mode === 'drive' && !v.held) {
      const t = g.tracks[v.track];
      speedSum[t.cls] += v.v;
      speedN[t.cls]++;
      if (v.v > 1.5) {
        movSum[t.cls] += v.v;
        movN[t.cls]++;
      }
      if (v.v < 0.1) {
        if (!stuckSince.has(v.id)) stuckSince.set(v.id, ctx.t);
      } else stuckSince.delete(v.id);
    } else stuckSince.delete(v.id);
  }
  lastS = new Map(sim.vehicles.map((v) => [v.id, { track: v.track, s: v.s }]));
  // overlaps: same track, bumpers crossing, both in lane
  const byTrack = new Map<number, typeof sim.vehicles>();
  for (const v of sim.vehicles) if (v.alive && v.mode === 'drive') (byTrack.get(v.track) ?? byTrack.set(v.track, []).get(v.track)!).push(v);
  for (const l of byTrack.values()) {
    l.sort((p, q) => p.s - q.s);
    for (let k = 1; k < l.length; k++) {
      const a2 = l[k - 1], b2 = l[k];
      if (!a2 || !b2 || a2.kind === 'moto' || b2.kind === 'moto') continue;
      if (Math.abs(a2.lat - b2.lat) > 1.2) continue;
      if (b2.s - a2.s < (a2.len + b2.len) / 2 - 0.6) {
        overlaps++;
        if (process.env.OVL && overlaps % 50 === 1) console.error('ovl', g.tracks[a2.track].kind, g.tracks[a2.track].name, a2.track, 'A', a2.kind, a2.s.toFixed(1), a2.v.toFixed(1), a2.lat.toFixed(2), a2.why, a2.held, 'B', b2.kind, b2.s.toFixed(1), b2.v.toFixed(1), b2.lat.toFixed(2), b2.why, b2.held);
      }
    }
  }
  // bodies intersecting in 2D (any two vehicles, any tracks; oriented rectangles shrunk by 0.15 m)
  {
    const vs = sim.vehicles.filter((v) => v.alive);
    const cell = new Map<string, typeof vs>();
    for (const v of vs) {
      const k = Math.floor(v.x / 8) + ',' + Math.floor(v.z / 8);
      (cell.get(k) ?? cell.set(k, []).get(k)!).push(v);
    }
    const seen = new Set<string>();
    for (const a of vs) {
      const cx = Math.floor(a.x / 8), cz = Math.floor(a.z / 8);
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          for (const b of cell.get(cx + dx + ',' + (cz + dz)) ?? []) {
            if (b.id <= a.id) continue;
            if (a.mode === 'parked' && b.mode === 'parked') continue;
            if (obb(a, b)) {
              const k = a.id + ':' + b.id;
              if (seen.has(k)) continue;
              seen.add(k);
              bodyOverlaps++;
              ovlPairs.add(k);
              const key = `${a.kind}/${b.kind} ${a.mode}/${b.mode} ${g.tracks[a.track]?.kind}:${g.tracks[b.track]?.kind} ${a.why}/${b.why}`;
              ovlKinds[key] = (ovlKinds[key] ?? 0) + 1;
              if (process.env.OVL2 && !ovlPairs.has(k + '#') && ovlPairs.add(k + '#') && Math.random() < 0.3) console.error(JSON.stringify([a, b].map((v) => ({ id: v.id, k: v.kind, tr: v.track, tk: g.tracks[v.track]?.kind, s: +v.s.toFixed(2), lat: +v.lat.toFixed(2), x: +v.x.toFixed(2), z: +v.z.toFixed(2), yaw: +v.yaw.toFixed(2), v: +v.v.toFixed(2), len: v.len, why: v.why, mode: v.mode, held: v.held }))));
            }
          }
    }
  }
  // side streets: what stands and moves in each (sim vehicles on its lanes + the dressing's parked cars)
  for (const v of sim.vehicles) {
    const t = g.tracks[v.track];
    if (!t || !SIDE.includes(t.name)) continue;
    const c = (side[t.name] ??= { moving: 0, stopped: 0, loading: 0, parked: 0, dressing: 0, n: 0 });
    if (v.mode === 'parked') c[v.loading ? 'loading' : 'parked']++;
    else if (v.held || v.hazard) c.loading++;
    else if (v.v > 0.5) c.moving++;
    else c.stopped++;
  }
  for (const sp of sim.spots) {
    const t = g.tracks[sp.track];
    if (sp.by === -2 && SIDE.includes(t.name)) (side[t.name] ??= { moving: 0, stopped: 0, loading: 0, parked: 0, dressing: 0, n: 0 }).dressing++;
  }
  for (const k of SIDE) if (side[k]) side[k].n++;
  // queue on the count lanes: stopped vehicles
  const q = sim.vehicles.filter((v) => countLanes.includes(v.track) && v.v < 0.5).length;
  maxQueue = Math.max(maxQueue, q);
}
const whyStuck: Record<string, number> = {};
for (const [id, t0] of stuckSince) {
  if (ctx.t - t0 <= 120) continue;
  stuck++;
  const v = sim.vehicles.find((q) => q.id === id);
  const k = v ? v.why + ':' + g.tracks[v.track].kind : '?';
  whyStuck[k] = (whyStuck[k] ?? 0) + 1;
}
const whyNow: Record<string, number> = {};
for (const v of sim.vehicles) if (v.mode === 'drive' && v.v < 0.1) whyNow[v.why] = (whyNow[v.why] ?? 0) + 1;
const byKind: Record<string, number> = {};
for (const v of sim.vehicles) byKind[v.kind + (v.mode === 'parked' ? '(parked)' : '')] = (byKind[v.kind + (v.mode === 'parked' ? '(parked)' : '')] ?? 0) + 1;
const laneKm = [0, 0, 0, 0];
for (const t of g.tracks) if (t.kind === 'lane') laneKm[t.cls] += t.len / 1000;
const perCls = [0, 0, 0, 0];
for (const v of sim.vehicles) if (v.mode === 'drive') perCls[g.tracks[v.track].cls]++;
const near = sim.vehicles.filter((v) => Math.hypot(v.x - ctx.camX, v.z - ctx.camZ) < 250 && v.mode !== 'parked').length;
const out = {
  hour,
  base,
  target: sim.target(),
  vehicles: sim.vehicles.length,
  within250m: near,
  byKind,
  densityPerLaneKm: perCls.map((n, k) => +(n / laneKm[k]).toFixed(1)),
  laneKm: laneKm.map((x) => +x.toFixed(2)),
  meanSpeedKmh: speedSum.map((s, k) => +((s / Math.max(1, speedN[k])) * 3.6).toFixed(1)),
  movingSpeedKmh: movSum.map((s, k) => +((s / Math.max(1, movN[k])) * 3.6).toFixed(1)),
  sbrFlowPerLaneHour: Math.round((counted / countLanes.length / (minutes * 60)) * 3600),
  sbrLanes: countLanes.length,
  sbrMaxQueued: maxQueue,
  stuckOver120s: stuck,
  whyStuck,
  whyStoppedNow: whyNow,
  overlapSamples: overlaps,
  bodyOverlapPairSeconds: bodyOverlaps,
  bodyOverlapPairs: ovlPairs.size,
  bodyOverlapKinds: Object.fromEntries(Object.entries(ovlKinds).sort((p, q) => q[1] - p[1]).slice(0, 12)),
  stats: sim.stats,
  stepMsMean: +(stepMs / steps).toFixed(3),
  warmMs: Math.round(warmMs),
  parkingSpots: parked,
  soundsNear: soundCount,
  busRuns: sim.busRuns.length,
  busStopsServed: sim.busRuns.reduce((a, r) => a + r.stops.length, 0),
  busesNow: sim.vehicles.filter((v) => v.kind === 'bus').length,
  busesByRoad: (() => { const m: Record<string, number> = {}; for (const v of sim.vehicles) if (v.kind === 'bus') { const t = g.tracks[v.track]; const k = t.name || t.kind; m[k] = (m[k] ?? 0) + 1; } return m; })(),
  taxiStandLanes: sim.stands.size,
  kerbKm: +sim.kerbKm.toFixed(2),
  // mean over the samples: vehicles on each street's lanes (moving / queued / loading or setting down
  // at the kerb / parked by the sim / parked dressing in the URA lots)
  streets: Object.fromEntries(Object.entries(side).map(([k, c]) => [k, { moving: +(c.moving / c.n).toFixed(1), queued: +(c.stopped / c.n).toFixed(1), loading: +(c.loading / c.n).toFixed(1), parked: +((c.parked + c.dressing) / c.n).toFixed(1), laneM: Math.round(g.tracks.filter((t) => t.kind === 'lane' && t.name === k).reduce((a, t) => a + t.len, 0)) }])),
};
console.log(JSON.stringify(out, null, 1));
const ji = process.argv.indexOf('--json');
if (ji > 0) writeFileSync(process.argv[ji + 1], JSON.stringify(out));
if (process.env.HEADS) {
  // the head of each queue: follow 'lead' to whoever is not held up by a vehicle
  const heads = new Map<string, number>();
  for (const v of sim.vehicles) {
    if (v.mode !== 'drive' || v.v > 0.1 || v.why !== 'lead') continue;
    // find the nearest stopped vehicle ahead on the same or next track
    let cur = v, hops = 0;
    while (cur.why === 'lead' && hops++ < 40) {
      const t = g.tracks[cur.track];
      const cands = sim.vehicles.filter((o) => o !== cur && (o.track === cur.track && o.s > cur.s || (t.kind === 'lane' ? o.track === cur.next : o.track === t.out[0])));
      cands.sort((a, b) => (a.track === cur.track ? a.s : a.s + 1000) - (b.track === cur.track ? b.s : b.s + 1000));
      if (!cands.length) break;
      cur = cands[0];
    }
    const t = g.tracks[cur.track];
    const k = `${cur.why}${cur.why === 'gate' ? '(' + cur.gate + ')' : ''}|${t.kind}|${t.name}|${t.kind === 'conn' ? t.turn : t.idx}|${cur.x.toFixed(0)},${cur.z.toFixed(0)}|${cur.kind}|v${cur.v.toFixed(1)}|lat${cur.lat.toFixed(1)}`;
    heads.set(k, (heads.get(k) ?? 0) + 1);
  }
  console.error([...heads.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => n + ' ' + k).join('\n'));
}
if (process.env.STREET) {
  for (const v of sim.vehicles) {
    const t = g.tracks[v.track];
    if (t.name !== process.env.STREET) continue;
    console.error(v.id, v.kind, v.mode, 'tr', v.track, 'idx', t.idx, '/', t.sib.length, 'len', t.len.toFixed(0), 's', v.s.toFixed(1), 'v', v.v.toFixed(1), v.why, v.gate ?? '', 'held', v.held, v.stopKind, 'goal', v.goal, 'next', v.next, 'want', v.want, 'x', v.x.toFixed(0), v.z.toFixed(0));
  }
}
if (process.env.BYROAD) {
  const m = new Map<string, number>();
  for (const v of sim.vehicles) {
    const t = g.tracks[v.track];
    const k = (t.name || t.kind) + (Math.hypot(v.x - ctx.camX, v.z - ctx.camZ) < 200 ? ' (<200m)' : '');
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  console.error([...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => n + ' ' + k).join('\n'));
}
