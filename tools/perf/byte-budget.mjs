#!/usr/bin/env node
// Byte budget for slow links (docs/perf/SLOWLINK.md). No browser, no GPU: reads the built dist/.
//
//   node tools/perf/byte-budget.mjs                 # npm run build, then report
//   node tools/perf/byte-budget.mjs --no-build      # report on the existing dist/
//   node tools/perf/byte-budget.mjs --dist other/dist --write-baseline   # record the "before"
//   node tools/perf/byte-budget.mjs --check-glb     # also load every GLB with three's GLTFLoader
//   node tools/perf/byte-budget.mjs --max-title-kb 6500 --json out.json  # CI gate + machine output
//
// Phases (what the loaders request, from src/game/GameEngine.ts loadHumanAndVehicleAssets,
// src/game/netProfile.ts and a request capture, tools/perf/title-textures.json):
//   title  everything the title screen waits for (HTML, entry JS/CSS + modulepreloads, Draco,
//          map data, HDRI + sky, the city's textures, the Rocketbox crowd + clips, and on a fast
//          link car.glb / car_lod.glb and the web fonts)
//   play   what follows in the first minute of play (lazy panels, police rigs, on a slow link the
//          parked-car models, the fonts and the full-size texture upgrades)
//   total  title + play (+ photo mode and the BVH worker, loaded on demand)
// Bytes are what the server sends: the .br sibling when the build wrote one, else the file.
// Google 3D Tiles are not counted (fetched from Google; see SLOWLINK.md for the request policy).
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const DIST = path.resolve(opt('--dist', path.join(ROOT, 'dist')));
const BASELINE = path.resolve(opt('--baseline', path.join(ROOT, 'docs/perf/byte-budget.baseline.json')));

if (!flag('--no-build') && !args.includes('--dist')) {
  console.error('building...');
  execSync('npm run build', { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
}
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('no build at', DIST);
  process.exit(2);
}

// Web fonts (fonts.googleapis.com + gstatic, measured with the title's glyphs; external, not in dist).
const FONTS_BYTES = 2_390_000;

const exists = (rel) => fs.existsSync(path.join(DIST, rel));
function sizes(rel) {
  const f = path.join(DIST, rel);
  if (!fs.existsSync(f)) return null;
  const raw = fs.statSync(f).size;
  const br = fs.existsSync(f + '.br') ? fs.statSync(f + '.br').size : raw;
  return { raw, sent: br };
}
const asset = (re) => fs.readdirSync(path.join(DIST, 'assets')).filter((f) => re.test(f) && !/\.(br|gz)$/.test(f)).map((f) => 'assets/' + f);

const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const entry = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);

const DATA = ['lane_markings', 'arrow_markings', 'word_markings', 'road_crossings', 'road_humps', 'speed_strips', 'pickup_bays', 'kerb_lines', 'parking_lots', 'taxi_stands', 'lamp_posts', 'traffic_signals', 'traffic_signs', 'bollards', 'control_boxes', 'convex_mirrors', 'railings', 'guardrails', 'covered_linkways', 'trees', 'bus_stops', 'mrt_exits'].map((n) => `data/open/${n}.json`).concat('data/chinatown_real.json');
const TEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/perf/title-textures.json'), 'utf8'));
const WEBP = new Set([...fs.readFileSync(path.join(ROOT, 'src/game/textureUrls.ts'), 'utf8').matchAll(/'(\/textures\/[^']+)'/g)].map((m) => m[1]));
let LO = {};
try {
  const src = fs.readFileSync(path.join(ROOT, 'src/game/textureLo.ts'), 'utf8');
  LO = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
} catch {
  /* before the slow-link pass */
}
const served = (url) => (WEBP.has(url) ? url.replace(/\.(jpg|png)$/, '.webp') : url).slice(1);
const RB = fs.readdirSync(path.join(DIST, 'models/rb')).filter((f) => f.endsWith('.glb') && !f.startsWith('rb_'));
const RPM = ['casual_male', 'casual_male_2', 'casual_female', ...['m_idle', 'm_walk', 'm_jog', 'm_talk', 'm_cook', 'f_idle', 'f_walk', 'f_jog', 'f_talk'].map((n) => 'anims/' + n)].map((n) => `models/${n}.glb`);

function plan(slow) {
  const hasLo = exists('models/rb/lo') && Object.keys(LO).length > 0;
  const staged = slow && hasLo;
  const title = ['index.html', ...entry, ...asset(/^carBakeWorker-.*\.js$/), 'draco/draco_wasm_wrapper.js', 'draco/draco_decoder.wasm', ...DATA,
    staged && exists('textures/lo/env_kloppenheim_03_512.hdr') ? 'textures/lo/env_kloppenheim_03_512.hdr' : 'textures/env_kloppenheim_03_1k.hdr',
    'textures/sky_kloppenheim_03_top.jpg',
    ...TEX.map((u) => (staged && LO[u] ? LO[u][0].slice(1) : served(u))),
    'models/rb/rb_m_anims.glb', 'models/rb/rb_f_anims.glb', ...RB.map((f) => (staged ? 'models/rb/lo/' : 'models/rb/') + f)];
  const cars = ['models/car.glb', 'models/car_lod.glb'];
  const play = [...asset(/^panels-.*\.js$/), ...RPM];
  if (staged) {
    play.push(...cars, 'textures/env_kloppenheim_03_1k.hdr', ...TEX.filter((u) => LO[u]).map(served), ...RB.map((f) => 'models/rb/tex/' + f));
  } else title.push(...cars);
  const later = [...asset(/^photoMode-.*\.js$/), ...asset(/^generateMeshBVH\.worker-.*\.js$/)];
  const sum = (list) => {
    let raw = 0, sent = 0, missing = [];
    for (const r of new Set(list)) {
      const s = sizes(r);
      if (!s) missing.push(r);
      else (raw += s.raw), (sent += s.sent);
    }
    return { files: new Set(list).size, raw, sent, missing };
  };
  const t = sum(title), p = sum(play), l = sum(later);
  if (flag('--list')) {
    for (const [name, list] of [['title', title], ['play', play]]) {
      console.log(`\n${slow ? 'slow' : 'fast'} ${name}: largest`);
      [...new Set(list)].map((r) => [r, sizes(r)?.sent ?? 0]).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([r, n]) => console.log('  ', String(Math.round(n / 1024)).padStart(6), 'KB', r));
    }
  }
  const fonts = { title: slow ? 0 : FONTS_BYTES, play: slow ? FONTS_BYTES : 0 };
  return {
    staged,
    title: { ...t, sent: t.sent + fonts.title },
    play: { ...p, sent: p.sent + fonts.play },
    total: { files: t.files + p.files + l.files, raw: t.raw + p.raw + l.raw, sent: t.sent + p.sent + l.sent + FONTS_BYTES },
    js: sum([...entry.filter((e) => e.endsWith('.js'))]).sent,
    missing: [...t.missing, ...p.missing, ...l.missing],
  };
}

function distTotal() {
  let all = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : (all += fs.statSync(path.join(d, e.name)).size)));
  walk(DIST);
  return all;
}

const result = { fast: plan(false), slow: plan(true), distBytes: distTotal() };
const KB = (n) => (n / 1024).toFixed(0).padStart(7) + ' KB';
const sec = (n, kbps = 200) => (n / 1024 / kbps).toFixed(1).padStart(6) + ' s';

if (flag('--write-baseline')) {
  fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
  fs.writeFileSync(BASELINE, JSON.stringify(result, null, 1) + '\n');
  console.log('baseline written to', path.relative(ROOT, BASELINE));
}
const base = fs.existsSync(BASELINE) && !flag('--write-baseline') ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : null;

const row = (label, b, a) =>
  console.log(label.padEnd(26), b ? KB(b.sent) : '        -', b ? sec(b.sent) : '       ', '  ->', KB(a.sent), sec(a.sent), `  (${a.files} files, ${KB(a.raw).trim()} on disk)`);
console.log('\nbytes sent (brotli where served), and time at 200 KB/s (1.6 Mbps), Google tiles excluded');
console.log(''.padEnd(26), '   before', '  @1.6M', '      after', '  @1.6M');
// before: there was no slow mode, every connection got the fast plan
row('title, slow link', base?.fast.title, result.slow.title);
row('after title, slow link', base?.fast.play, result.slow.play);
row('title, fast link', base?.fast.title, result.fast.title);
row('after title, fast link', base?.fast.play, result.fast.play);
row('total session', base?.fast ? { sent: base.fast.total.sent } : null, result.slow.total);
console.log('entry JS'.padEnd(26), base ? KB(base.fast.js) : '', '        ->', KB(result.fast.js));
console.log('dist on disk'.padEnd(26), base ? KB(base.distBytes) : '', '        ->', KB(result.distBytes));
const missing = [...new Set([...result.fast.missing, ...result.slow.missing])];
if (missing.length) console.log('\nnot in dist (check the plan):', missing.join(', '));

if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ before: base, after: result }, null, 1));

let fail = 0;
const maxTitle = Number(opt('--max-title-kb', 0));
if (maxTitle && result.slow.title.sent / 1024 > maxTitle) {
  console.error(`FAIL: slow-link title ${KB(result.slow.title.sent)} > budget ${maxTitle} KB`);
  fail = 1;
}

if (flag('--check-glb')) {
  const { checkGlbs } = await import('./check-glb.mjs');
  fail |= await checkGlbs(DIST);
}
process.exit(fail);
