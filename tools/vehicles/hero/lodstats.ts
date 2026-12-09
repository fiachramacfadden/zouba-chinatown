// Real numbers of the hero taxi's levels of detail: triangles, draw calls (meshes), geometry memory, the
// textures every material uses and their memory. Runs the builders under node with a canvas stand-in.
//
//   npx tsx tools/vehicles/hero/lodstats.ts [--json out.json] [--parts] [--lod 0,1,2,3] [--workshop]
//
// The levels are counted as the game builds them (merged by node and material, no shadow casters: the shadow
// comes from a stand-in). --workshop counts them as the viewer builds them (level 0 unmerged, own shadows).
// --parts lists every mesh of each level.
import './domStub';
import fs from 'node:fs';
import { buildHeroParts } from '../../../src/game/vehicles/hero/index';
import { LOD_NAMES, LOD_SKIN, levelStats, type HeroStats, type Lod } from '../../../src/game/vehicles/hero/lod';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i < 0 ? undefined : process.argv[i + 1] ?? ''; };
const lods = (arg('--lod') ?? '0,1,2,3').split(',').map(Number) as Lod[];
const MB = (b: number) => (b / 1048576).toFixed(2) + ' MB';
const all: Record<string, HeroStats & { buildMs: number }> = {};
const texAll = new Map<string, number>();
for (const lod of lods) {
  const t0 = Date.now();
  const parts = buildHeroParts(process.argv.includes('--workshop') ? { lod } : { lod, merge: true, shadows: false });
  const s = levelStats(lod, parts), ms = Date.now() - t0;
  all[lod] = { ...s, buildMs: ms };
  for (const t of s.textures) texAll.set(t.name, t.bytes);
  console.log(`\nlod ${lod} (${LOD_NAMES[lod]}; skin tol ${LOD_SKIN[lod].tol * 1000} mm, edge <= ${LOD_SKIN[lod].maxLen * 1000} mm): ${Math.round(s.tris)} triangles, ${s.calls} draw calls, ${s.verts} vertices, geometry ${MB(s.geometryBytes)}, textures ${MB(s.textureBytes)} (${s.textures.length}), most texture units on one material ${s.maxUnits}, built in ${(ms / 1000).toFixed(1)} s`);
  for (const m of [...s.materials].sort((a, b) => b.tris - a.tris)) console.log(`   ${m.name.padEnd(28)} ${String(Math.round(m.tris)).padStart(7)} tris ${String(m.calls).padStart(3)} calls  ${m.units ? m.units + ' units: ' + m.slots.join(', ') : ''}`);
  for (const t of s.textures) console.log(`   texture ${t.name.padEnd(36)} ${t.w} x ${t.h}  ${MB(t.bytes)}`);
  if (process.argv.includes('--parts')) for (const p of parts) console.log(`   part ${p.name.padEnd(44)} ${(p.node ?? 'body').padEnd(14)} ${(p.geometry.index ? p.geometry.index.count : p.geometry.getAttribute('position').count) / 3}`);
}
let tot = 0;
for (const b of texAll.values()) tot += b;
console.log(`\nall levels loaded together: textures ${MB(tot)} (shared between levels), geometry ${MB(Object.values(all).reduce((a, s) => a + s.geometryBytes, 0))}`);
const out = arg('--json');
if (out) fs.writeFileSync(out, JSON.stringify(all, null, 1));
