// Summarises a scene audit (tools/audit/scene_audit.mjs output): unique cases per category across sites,
// tiers and levels of detail (a case is its mesh, kind and place to the metre), the worst cases, and the
// build steps (source groups) that produce them.
//   node tools/audit/summarize.mjs <audit.json> [summary.json]
import fs from 'fs';

export const CATS = {
  occluders: { label: 'Occluders in front of hand-built fronts', key: (x) => `${x.front}|${x.occluder}|${grid(x.at, 2)}`, score: (x) => x.covered * x.frontArea, src: (x) => x.occluderSrc },
  helpersVisible: { label: 'Helper volumes left visible (zones, proxies, colliders)', key: (x) => `${x.what}|${x.inst}|${grid(x.at, 2)}`, score: (x) => x.size, src: (x) => x.src },
  flatFacades: { label: 'Flat facades the street sees (no recess, windows painted on)', key: (x) => `${x.what}|${grid(x.at, 3)}`, score: (x) => x.area, src: (x) => x.src },
  zfight: { label: 'Z-fighting (coplanar overlap within 2 cm)', key: (x) => `${[x.a, x.b].sort().join('||')}|${grid(x.at, 2)}`, score: (x) => x.area, src: (x) => [x.aSrc, x.bSrc].sort().join(' x ') },
  backfaces: { label: 'Back faces seen from the street', key: (x) => `${x.what}|${grid(x.at, 4)}`, score: (x) => x.backRays, src: (x) => x.src },
  mirrored: { label: 'Mirrored instances (winding not flipped)', key: (x) => `${x.what}|${x.inst}`, score: () => 1, src: (x) => x.src },
  normalsFlipped: { label: 'Vertex normals against the winding', key: (x) => `${x.what}|${grid(x.at, 2)}`, score: (x) => x.frac, src: (x) => x.src },
  openCasters: { label: 'Open surfaces that cast and receive the sun (acne-prone)', key: (x) => `${x.what}|${grid(x.at, 4)}`, score: (x) => x.openWallArea * (x.double ? 2 : 1), src: (x) => x.src, path: 'shadow.openCasters' },
  duplicates: { label: 'Duplicates (same geometry twice in one place)', key: (x) => `${x.what}|${x.other}|${grid(x.at, 0.5)}`, score: (x) => x.tris, src: (x) => x.src },
  degenerate: { label: 'Degenerate geometry', key: (x) => `${x.what}|${grid(x.at, 2)}`, score: (x) => x.zeroArea + 100 * (x.nan + x.huge) + 50 * (x.missingUv + x.noNormal), src: (x) => x.src },
  materials: { label: 'Missing / fallback / failed materials', key: (x) => `${x.what}|${x.mat}|${x.issues.join(',')}`, score: (x) => x.issues.length, src: (x) => x.src },
  floating: { label: 'Floating or sunk objects', key: (x) => `${x.what}|${x.inst}|${grid(x.at, 1)}`, score: (x) => x.gap || x.sunk || 0, src: (x) => x.src },
  scale: { label: 'Scale outliers', key: (x) => `${x.what}|${x.inst}|${grid(x.at, 1)}`, score: () => 1, src: (x) => x.src },
  lod: { label: 'LOD levels that differ (pop)', key: (x) => x.what, score: (x) => x.grow + x.shift, src: () => 'lod' },
  groundGaps: { label: 'Walls that stop short of the ground', key: (x) => `${x.what}|${grid(x.at, 3)}`, score: (x) => x.worst * x.gaps, src: (x) => x.src },
};
function grid(at, c) { return at ? at.map((v) => Math.round(v / c)).join(',') : '-'; }
const get = (r, k) => (CATS[k].path ? CATS[k].path.split('.').reduce((o, p) => o && o[p], r) : r[k]) || [];

export function summarize(rep) {
  const out = { cats: {}, lights: null, runs: Object.keys(rep.runs).length };
  for (const k of Object.keys(CATS)) {
    const seen = new Map();
    for (const r of Object.values(rep.runs)) for (const x of get(r, k)) {
      const key = CATS[k].key(x);
      const prev = seen.get(key);
      const rec = { ...x, site: r.site, tier: r.tier, lod: r.lod };
      if (!prev) seen.set(key, { ...rec, where: [`${r.tier}/${r.lod}`] });
      else if (!prev.where.includes(`${r.tier}/${r.lod}`)) prev.where.push(`${r.tier}/${r.lod}`);
    }
    const list = [...seen.values()].sort((a, b) => CATS[k].score(b) - CATS[k].score(a));
    const bySrc = {};
    for (const x of list) { const s = CATS[k].src(x) || '?'; bySrc[s] = (bySrc[s] || 0) + 1; }
    out.cats[k] = { label: CATS[k].label, count: list.length, bySrc: Object.fromEntries(Object.entries(bySrc).sort((a, b) => b[1] - a[1]).slice(0, 12)), worst: list.slice(0, 40) };
  }
  for (const r of Object.values(rep.runs)) if (r.shadow?.lights?.length) { out.lights = out.lights || {}; out.lights[r.tier] = r.shadow.lights; }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('summarize.mjs')) {
  const rep = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const s = summarize(rep);
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(s, null, 1));
  for (const [k, c] of Object.entries(s.cats)) console.log(`${String(c.count).padStart(5)}  ${k.padEnd(15)} ${JSON.stringify(c.bySrc).slice(0, 200)}`);
  console.log('lights', JSON.stringify(s.lights));
}
