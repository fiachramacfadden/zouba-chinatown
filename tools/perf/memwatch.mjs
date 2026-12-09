import { url } from '../lib/env.mjs';
import { launch, W } from '../lib/play.mjs';
const { b, p, errs, ev } = await launch(1280, 720);
b.on('disconnected', () => console.log('!! browser disconnected'));
p.on('close', () => console.log('!! page close'));
p.on('console', (m) => { if (/warn|error/.test(m.type())) console.log('  console', m.type(), m.text().slice(0, 160)); });
await p.goto(url('skipTitle'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && window.__zb.trafficVehicles?.length > 0`, { timeout: 120000, polling: 500 });
await ev(`window.__skipTitle && window.__skipTitle()`);
for (let i = 0; i < 14; i++) {
  await W(5000);
  const m = await ev(`(() => { const r = window.__zb.renderer?.info; return { heap: Math.round(performance.memory.usedJSHeapSize / 1e6), geo: r?.memory?.geometries, tex: r?.memory?.textures, calls: r?.render?.calls }; })()`);
  console.log(i * 5, JSON.stringify(m));
}
const mem = await p.metrics();
console.log('metrics', JSON.stringify({ heap: Math.round(mem.JSHeapUsedSize / 1e6), nodes: mem.Nodes }));
console.log(errs.slice(0, 5));
await b.close();
