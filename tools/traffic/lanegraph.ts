// Builds the hero-traffic lane graph in node from the same data the game loads, prints its stats,
// and fails (exit 1) if any lane ends nowhere or a connector leads nowhere: the lane-graph gate.
// `--json out.json` also writes the graph for the lane sheet (tools/traffic/lane_sheet.py).
//   npx tsx tools/traffic/lanegraph.ts [--json out.json]
import { writeFileSync } from 'fs';
import { loadGraph } from './load';
import { laneOverlaps, siblingCrossings, unregisteredOverlaps } from './overlaps';

const t0 = performance.now();
const g = loadGraph();
const ms = performance.now() - t0;
const { problems, ...st } = g.stats;
console.log(JSON.stringify({ ...st, sources: g.sources.length, buildMs: Math.round(ms) /* includes the kerb fit */ }));
const byName = new Map<string, { lanesF: number; lanesB: number; km: number }>();
for (const t of g.tracks) {
  if (t.kind !== 'lane' || !t.name) continue;
  const e = byName.get(t.name) ?? { lanesF: 0, lanesB: 0, km: 0 };
  if (t.dir > 0) e.lanesF = Math.max(e.lanesF, t.sib.length);
  else e.lanesB = Math.max(e.lanesB, t.sib.length);
  e.km += t.len / 1000;
  byName.set(t.name, e);
}
for (const n of ['South Bridge Road', 'New Bridge Road', 'Eu Tong Sen Street', 'Neil Road', 'Maxwell Road', 'Kreta Ayer Road', 'Keong Saik Road', 'Upper Cross Street', 'Temple Street', 'Tanjong Pagar Road', 'Cross Street'])
  console.log(n.padEnd(20), JSON.stringify(byName.get(n)));
if (problems.length) console.log('problems:\n  ' + problems.slice(0, 40).join('\n  '));
const ji = process.argv.indexOf('--json');
if (ji > 0)
  writeFileSync(
    process.argv[ji + 1],
    JSON.stringify({
      tracks: g.tracks.filter((t) => t.kind === 'lane' || t.src >= 0).map((t) => ({ k: t.kind, p: t.pts.map((q) => [+q[0].toFixed(1), +q[1].toFixed(1)]), i: t.idx, n: t.sib.length, c: t.cls, turn: t.turn, src: t.source, sink: t.sink, a: t.arrows.join(''), nm: t.name, park: t.parkLeft })),
      nodes: g.nodes.map((n) => [n.x, n.z, n.deg, n.boundary ? 1 : 0]),
      stats: g.stats,
    })
  );
// connectors that overlap without being registered as conflicts would let two vehicles through each
// other: none allowed. Sibling crossings (a lane cutting across a neighbour inside a junction) and lane
// centre lines of different ways closer than a car's width are reported (geometry still to fix).
const unreg = unregisteredOverlaps(g), sib = siblingCrossings(g), lo = laneOverlaps(g, 2.0);
console.log(`connector overlaps not registered as conflicts: ${unreg.length}; sibling lane crossings (registered): ${sib.length}; lanes of different ways under 2.0 m apart: ${lo.length}`);
for (const o of lo.slice(0, 12)) console.log(`  ${o.d.toFixed(2)} m at ${o.at.map(Math.round)}: ${g.tracks[o.a].name || '-'} / ${g.tracks[o.b].name || '-'}`);
if (unreg.length) problems.push(`${unreg.length} connector pairs overlap without a conflict (leads nowhere-class error)`);
const fatal = problems.filter((p) => /ends nowhere|leads nowhere|without a conflict/.test(p));
process.exit(fatal.length ? 1 : 0);
