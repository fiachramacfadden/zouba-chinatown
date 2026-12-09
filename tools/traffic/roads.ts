// Per-road numbers from a headless run: flow (veh/h/lane, density x speed), density (veh/lane-km),
// space-mean speed and why vehicles are stopped; ROAD="<name>" also dumps that road's lanes with the
// vehicles on them (queue heads, gates). Env: NOSIG=1 all green, NOGATE=1 no junction gate,
// ZB_ENTRY=<x> scales the entry flows.
//   npx tsx tools/traffic/roads.ts [base=400]
import { addSignalHead, stopPointsFor, vehicleAspect, SIGNAL_CYCLE } from '../../src/game/trafficSignals';
import { TrafficSim, type SimContext, type StopLine } from '../../src/game/traffic/trafficSim';
import type { Track } from '../../src/game/traffic/laneGraph';
import { loadGraph, loadSignalHeads } from './load';
const g = loadGraph();
for (const h of loadSignalHeads(SIGNAL_CYCLE)) addSignalHead(h);
const sc = new Map<number, StopLine[]>();
const stopsOf = (t: Track) => { let s = sc.get(t.id); if (!s) sc.set(t.id, (s = stopPointsFor(t.pts, t.cum).filter((q) => q.s > t.len - 30).map((q) => ({ s: Math.min(q.s, t.len - 0.5), off: q.off, grp: q.grp })))); return s; };
import { busRoutesFrom } from '../../src/game/traffic/busRoutes';
import { read } from './load';
const sim = new TrafficSim(g, { base: +(process.argv[2] ?? 40), seed: 7, busRoutes: busRoutesFrom(read('open/bus_routes.json'), read('open/bus_stops.json')) });
const ctx: SimContext = { t: 0, camX: -9.5, camZ: 4.5, aspect: (sl) => (process.env.NOSIG ? 'green' : vehicleAspect(sl.off, sl.grp, ctx.t)), stopsOf, obstacles: [] };
sim.hour = 12.5; sim.noGate = !!process.env.NOGATE;
sim.seed(ctx, 60);
const per = new Map<string, { n: number; v: number; why: Record<string, number>; km: number }>();
for (const t of g.tracks) if (t.kind === 'lane') { const k = t.name + '|' + t.cls; const o = per.get(k) ?? { n: 0, v: 0, why: {}, km: 0 }; o.km += t.len / 1000; per.set(k, o); }
let S = 0;
for (let i = 0; i < 7200; i++) { ctx.t += 1/30; sim.step(1/30, ctx); if (i % 30) continue; S++;
  for (const v of sim.vehicles) { if (v.mode !== 'drive') continue; const t = g.tracks[v.track]; if (t.kind !== 'lane') continue; const o = per.get(t.name + '|' + t.cls)!; o.n++; o.v += v.v; const w = v.v < 1 ? v.why + (v.why === 'gate' ? '(' + (v.gate ?? '').split(':')[0] + ')' : '') : 'moving'; o.why[w] = (o.why[w] ?? 0) + 1; } }
const rows = [...per.entries()].filter(([, o]) => o.n > 0).sort((a, b) => b[1].n - a[1].n).slice(0, 12);
console.log('vehicles', sim.vehicles.length, 'entries', sim.entries.length, 'entry q total', Math.round(sim.entries.reduce((a,e)=>a+e.q,0)));
for (const [k, o] of rows) console.log(k.padEnd(28), 'q', Math.round(o.n / S / o.km * o.v / o.n * 3.6).toString().padStart(4), 'dens', (o.n / S / o.km).toFixed(1).padStart(5), 'kmh', (o.v / o.n * 3.6).toFixed(1).padStart(5), Object.entries(o.why).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w, c]) => w + ' ' + Math.round(100 * c / o.n) + '%').join(', '));
if (process.env.ROAD) {
  const R = process.env.ROAD;
  for (const t of g.tracks) {
    if (t.kind !== 'lane' || t.name !== R) continue;
    const vs = sim.vehicles.filter((v) => v.track === t.id && v.mode === 'drive').sort((a, b) => b.s - a.s);
    const a = t.pts[0], b = t.pts[t.pts.length - 1];
    const outs = t.out.map((c) => { const ct = g.tracks[c]; const to = g.tracks[ct.out[0]]; return ct.turn + '>' + (to.name || '?') + (sim.vehicles.filter(v=>v.track===c).length ? '*' : ''); }).join(' ');
    console.log(`#${t.id} idx${t.idx}/${t.sib.length} ${a.map(Math.round)}->${b.map(Math.round)} len${t.len.toFixed(0)} sink${+t.sink} src${+t.source} stops[${stopsOf(t).map(s=>s.s.toFixed(0)+'g'+s.grp)}] outs: ${outs}`);
    if (vs.length) console.log('   ', vs.map((v) => `${v.kind[0]}${v.s.toFixed(0)}:${v.v.toFixed(1)}:${v.why}${v.gate ? '(' + v.gate + ')' : ''}${v.held ? 'H' : ''}`).join(' '));
  }
}
