export {};
(globalThis as any).window = globalThis; (globalThis as any).location = { search: '' };
const { buildHeroTempleLocal } = await import('../../src/game/landmarks/hero/buddhaToothHero.ts');
for (const lv of [0, 1, 2, 3] as const) {
  const t0 = performance.now();
  const b = buildHeroTempleLocal(30, 40, lv, { noBuild: true });
  const s: any = b.stats;
  const inst = Object.entries(s.instances as Record<string, { n: number; tris: number }>).sort((a, b) => b[1].tris - a[1].tris).slice(0, 14).map(([k, v]) => `${k} ${v.n}x=${(v.tris / 1e3).toFixed(0)}k`).join(', ');
  console.log(`L${lv}: merged ${(s.mergedTris / 1e6).toFixed(2)}M inst ${(s.instancedTris / 1e6).toFixed(2)}M geo ${s.geometryMB}MB build ${Math.round(performance.now() - t0)}ms\n   ${inst}`);
}
