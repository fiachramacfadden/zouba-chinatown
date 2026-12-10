// gate:audit: the scene audit (tools/audit/scene_audit.mjs) on the six gate views, high and low tier, near
// level of detail. Fails on
//   - any occluder or z-fight in the playable area that is not in tools/audit/allow.json (a reviewed case,
//     with the reason it stays): a new generic block in front of a hand-built front, a new wall on a wall
//   - any other category whose count goes over its threshold in allow.json (the counts after the fixes:
//     they may only fall)
// Writes the summary beside the report: $ZB_OUT/gates/audit/summary.json.
//   node tools/audit/audit_gate.mjs          ZB_TIERS / ZB_SITES as for scene_audit.mjs
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { outDir } from '../lib/env.mjs';
import { summarize, CATS } from './summarize.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = outDir('gates/audit');
const rep = path.join(OUT, 'audit.json');
const env = { ...process.env, ZB_TIERS: process.env.ZB_TIERS || 'high,low', ZB_SITES: process.env.ZB_SITES || 'btrt,pagoda,smith,temple,trengganu,maxwell', ZB_LODS: process.env.ZB_LODS || 'near' };
const r = spawnSync(process.execPath, [path.join(HERE, 'scene_audit.mjs'), rep], { env, stdio: 'inherit' });
if (r.status !== 0) { console.log('FAIL audit: the scene audit did not finish'); process.exit(1); }
const s = summarize(JSON.parse(fs.readFileSync(rep, 'utf8')));
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(s, null, 1));
const allow = JSON.parse(fs.readFileSync(path.join(HERE, 'allow.json'), 'utf8'));
let fail = 0;
for (const k of ['occluders', 'zfight']) {
  const ok = new Set((allow.keys[k] || []).map((a) => a.key));
  const all = [];
  for (const run of Object.values(JSON.parse(fs.readFileSync(rep, 'utf8')).runs)) for (const x of run[k] || []) all.push(x);
  const fresh = new Map();
  for (const x of all) { const key = CATS[k].key(x); if (!ok.has(key)) fresh.set(key, x); }
  if (fresh.size) {
    fail++;
    console.log(`FAIL ${k}: ${fresh.size} new case(s) not in tools/audit/allow.json`);
    for (const [key, x] of [...fresh].slice(0, 15)) console.log('   ', key, JSON.stringify(x.at), k === 'zfight' ? `${x.area} m2` : `${Math.round(x.covered * 100)}% covered`);
  } else console.log(`PASS ${k}: none new (${all.length} reviewed)`);
}
for (const [k, c] of Object.entries(s.cats)) {
  if (k === 'occluders' || k === 'zfight') continue;
  const lim = allow.max[k];
  if (lim == null) continue;
  if (c.count > lim) { fail++; console.log(`FAIL ${k}: ${c.count} (allowed ${lim}) ${JSON.stringify(c.bySrc).slice(0, 160)}`); }
  else console.log(`PASS ${k}: ${c.count} (allowed ${lim})`);
}
// generator ownership: every pinned edge (tools/audit/owners.json) must still be built by its builder
// (shophouses.ts EDGE_OWNERS); a street face handed to another builder fails here, not silently
{
  const pins = JSON.parse(fs.readFileSync(path.join(HERE, 'owners.json'), 'utf8')).pins;
  const full = JSON.parse(fs.readFileSync(rep, 'utf8'));
  for (const [tier, owners] of Object.entries(full.edgeOwners || {})) {
    let bad = 0;
    for (const pin of pins) {
      const e = owners.filter((o) => Math.hypot(o.x - pin.x, o.z - pin.z) < 1.5 && o.nx * pin.nx + o.nz * pin.nz > 0.8)[0];
      const got = e ? e.owner : 'missing';
      if (got !== pin.owner) { bad++; console.log(`FAIL owner ${tier}: edge at [${pin.x}, ${pin.z}] (${pin.why}) is built by ${got}, pinned to ${pin.owner}`); }
    }
    if (!owners.length) { bad++; console.log(`FAIL owner ${tier}: the page reported no edge owners (window.__zbEdgeOwners)`); }
    if (bad) fail++;
    else console.log(`PASS owners ${tier}: ${pins.length} pinned edges keep their builder (${owners.length} edges)`);
  }
}
for (const [tier, ls] of Object.entries(s.lights || {})) for (const l of ls) {
  if (l.normalBiasTexels != null && l.normalBiasTexels < 0.6) { fail++; console.log(`FAIL shadow ${tier}: ${l.what} normal bias ${l.normalBias} m is ${l.normalBiasTexels} of a ${l.texelCm} cm texel (acne): at least 0.6`); }
}
console.log(fail ? `FAIL audit (${fail})` : 'ALL PASSED');
process.exit(fail ? 1 : 0);
