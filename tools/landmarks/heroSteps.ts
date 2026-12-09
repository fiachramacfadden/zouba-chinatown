// Times each step of the hero level's build generator (heroTempleSteps), to keep every slice short.
//   npx tsx tools/landmarks/heroSteps.ts [level=0]
export {};
(globalThis as any).window = globalThis;
(globalThis as any).location = { search: '' };
// textures are not loaded in node: an image element that never fires
(globalThis as any).document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {}, set src(_v: string) {} }) };
const { heroTempleSteps } = await import('../../src/game/landmarks/hero/buddhaToothHero');
const lv = Number(process.argv[2] ?? 0) as 0 | 1 | 2 | 3;
const g = heroTempleSteps(30, 40, lv, { noBuild: process.argv.includes('--noBuild'), noBoards: true });
const times: number[] = [];
let t = performance.now();
for (;;) {
  const r = g.next();
  const now = performance.now();
  times.push(now - t);
  t = now;
  if (r.done) break;
}
const s = [...times].sort((a, b) => b - a);
console.log(`steps ${times.length}, total ${Math.round(times.reduce((a, b) => a + b, 0))} ms, longest ${s.slice(0, 8).map((x) => x.toFixed(0)).join(', ')} ms`);
console.log('order of the long ones:', times.map((x, i) => [i, Math.round(x)]).filter(([, x]) => x > 20).map(([i, x]) => `#${i}:${x}`).join(' '));
