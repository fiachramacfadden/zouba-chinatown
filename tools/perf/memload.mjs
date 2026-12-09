// Load-time memory: JS heap, renderer.info, and RSS of the GPU and renderer processes, every 3 s for DUR s.
import { url } from '../lib/env.mjs';
import { launch, W } from '../lib/play.mjs';
import { execSync } from 'child_process';
const DUR = Number(process.env.DUR || 60);
const { b, p, errs, ev } = await launch(1280, 720);
p.on('error', (e) => console.log('PAGE CRASH', e.message));
const pid = b.process().pid;
const rss = () => { const out = execSync('ps -A -o pid=,ppid=,rss=,command=').toString().split('\n'); const r = { gpu: 0, rend: 0, other: 0 }; for (const l of out) { const m = l.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/); if (!m || +m[2] !== pid) continue; const mb = Math.round(+m[3] / 1024); if (/type=gpu-process/.test(m[4])) r.gpu += mb; else if (/type=renderer/.test(m[4])) r.rend += mb; else r.other += mb; } return r; };
await p.goto(url('title'), { waitUntil: 'domcontentloaded' });
const t0 = Date.now();
let entered = false, peak = { gpu: 0, rend: 0, heap: 0 };
while ((Date.now() - t0) / 1000 < DUR) {
  await W(3000);
  let m = null;
  try { m = await ev(`(() => { const z = window.__zb; const r = z && z.renderer; return { heap: Math.round(performance.memory.usedJSHeapSize / 1e6), geo: r ? r.info.memory.geometries : 0, tex: r ? r.info.memory.textures : 0, prog: r && r.info.programs ? r.info.programs.length : 0, ready: /press enter to start/i.test(document.body.innerText) }; })()`); } catch (e) { console.log('EVAL FAIL', e.message.slice(0, 80)); break; }
  const r = rss();
  peak.gpu = Math.max(peak.gpu, r.gpu); peak.rend = Math.max(peak.rend, r.rend); peak.heap = Math.max(peak.heap, m.heap);
  console.log(Math.round((Date.now() - t0) / 1000), JSON.stringify({ ...m, ...r }));
  if (m.ready && !entered) { entered = true; await p.keyboard.press('Enter'); await W(1500); await p.keyboard.press('Enter'); }
  if (entered) { await p.keyboard.down('KeyW'); await W(800); await p.keyboard.up('KeyW'); }
}
console.log('PEAK', JSON.stringify(peak), 'errs', errs.length);
await b.close();
