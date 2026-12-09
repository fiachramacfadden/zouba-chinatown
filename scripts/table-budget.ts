// Triangle and draw-call budget of the Maxwell tables at each level of detail, counted from the
// same builders the game runs (no rendering). Every part is instanced, so the draw calls of the
// close-up levels are the number of distinct (geometry, material) pairs, however many tables show.
//   npm run table:budget
(globalThis as any).location ??= { search: '' };
(globalThis as any).localStorage ??= { getItem: () => null };
import * as THREE from 'three';

async function main() {
  const { layoutTable, mxStoolColour, mxTableSpec } = await import('../src/game/hawker/tableLayout');
  const { emitFurniture, emitSetting } = await import('../src/game/hawker/tableSet');
  const { farFurniture, farSetting } = await import('../src/game/hawker/tableFar');
  const { mxTableColour, mxZone, MX_MAX_DINERS } = await import('../src/game/maxwellHall');
  const { workshopTableSpec } = await import('../src/game/hawker/tableWorkshop');
  const names = ['top', 'steel', 'set', 'food', 'broth', 'liquid', 'print', 'glass', 'ice', 'lid', 'shadow', 'wet'];
  const K: any = { reflective: [] };
  for (const n of names) {
    K[n] = new THREE.Material();
    K[n].name = n;
  }
  const tri = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  class Count {
    tris = 0;
    sets = new Map<string, number>();
    byGeo = new Map<string, number>();
    add(g: THREE.BufferGeometry, m: THREE.Material) {
      this.tris += tri(g);
      const k = g.uuid + '|' + m.uuid;
      this.sets.set(k, (this.sets.get(k) ?? 0) + 1);
      const n = (g.name || '?').replace(/:.*$/, '');
      this.byGeo.set(n, (this.byGeo.get(n) ?? 0) + tri(g));
    }
  }
  const runs: [number, number[], number, number][] = [[-7.5, [-1.6, 1.6], 13, 2.6], [7.5, [-1.6, 1.6], 13, 2.6], [-17.45, [0], 10, 7.4], [17.45, [0], 10, 7.4]];
  const tables: { tx: number; tz: number; spec: any; items: any[] }[] = [];
  let diners = 0;
  for (const [ac, cols, kN, k0] of runs)
    for (const col of cols)
      for (let k = 0; k < kN; k++)
        for (const half of [-1, 1]) {
          const tx = ac + col, tz = half * (k0 + k * 2.5);
          const spec = mxTableSpec(tx, tz, () => diners++ < MX_MAX_DINERS);
          tables.push({ tx, tz, spec, items: layoutTable(spec) });
        }
  const served = tables.reduce((n, t) => n + t.spec.seats.filter((s: any) => s.state === 'diner' || s.state === 'left').length, 0);
  console.log(`Maxwell hall: ${tables.length} tables, ${served} served seats, ${tables.reduce((n, t) => n + t.items.length, 0)} items on the tables`);

  for (const lod of [0, 1] as const) {
    const all = new Count(), furn = new Count();
    for (const t of tables) {
      const base = new THREE.Matrix4().makeTranslation(t.tx, 0, t.tz);
      const tc = mxTableColour(t.tx, t.tz);
      const e = { tableColour: tc, stoolColour: mxStoolColour(tc, t.tz) };
      emitFurniture(furn, K, lod, base, e);
      emitFurniture(all, K, lod, base, e);
      emitSetting(all, K, lod, base, t.spec, t.items, e);
    }
    console.log(`lod ${lod}: whole hall ${Math.round(all.tris).toLocaleString()} triangles in ${all.sets.size} draw calls (instanced); furniture alone ${Math.round(furn.tris / tables.length)} per table; setting ${Math.round((all.tris - furn.tris) / served)} per served seat`);
    if (process.argv.includes('--top')) console.log('   ', [...all.byGeo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, v]) => `${n} ${Math.round(v)}`).join(', '));
  }
  {
    let tris = 0;
    const calls = new Set<string>();
    for (const t of tables) {
      const base = new THREE.Matrix4().makeTranslation(t.tx, 0, t.tz);
      const z = mxZone(t.tx, t.tz);
      const add = (m: string, g: THREE.BufferGeometry) => {
        tris += tri(g);
        calls.add((m === 'food' ? 'food' : 'flat') + '|' + z);
      };
      const tc = mxTableColour(t.tx, t.tz);
      farFurniture(add, base, tc, mxStoolColour(tc, t.tz));
      farSetting(add, base, t.spec, t.items, (_k, r) => new THREE.CircleGeometry(r, 10));
    }
    console.log(`lod 2: whole hall ${Math.round(tris).toLocaleString()} triangles in ${calls.size} draw calls (two materials, merged per zone; 12 zones)`);
  }
  // the workshop's show table
  {
    const { spec, items } = workshopTableSpec();
    for (const lod of [0, 1] as const) {
      const c = new Count();
      emitFurniture(c, K, lod, new THREE.Matrix4(), { tableColour: 1, stoolColour: 0 });
      const f = c.tris;
      emitSetting(c, K, lod, new THREE.Matrix4(), spec, items, { tableColour: 1, stoolColour: 0 });
      console.log(`workshop table lod ${lod}: ${Math.round(c.tris)} triangles (furniture ${Math.round(f)}), ${c.sets.size} draw calls`);
    }
  }
  // what a player standing in the hall draws: tables within 7 m at lod 0, the rest of the zones within 16 m at lod 1, the others at lod 2
  {
    const cam = { x: -7.5, z: 0 };
    let t0 = 0, t1 = 0, n0 = 0, n1 = 0, n2 = 0;
    const c0 = new Count(), c1 = new Count();
    for (const t of tables) {
      const d = Math.hypot(t.tx - cam.x, t.tz - cam.z);
      const base = new THREE.Matrix4().makeTranslation(t.tx, 0, t.tz);
      const e = { tableColour: 1, stoolColour: 0 };
      if (d < 7) {
        emitFurniture(c0, K, 0, base, e);
        emitSetting(c0, K, 0, base, t.spec, t.items, e);
        n0++;
      } else if (d < 18) {
        emitFurniture(c1, K, 1, base, e);
        emitSetting(c1, K, 1, base, t.spec, t.items, e);
        n1++;
      } else n2++;
    }
    t0 = c0.tris;
    t1 = c1.tris;
    console.log(`standing mid-aisle (high tier): ${n0} tables at lod 0 = ${Math.round(t0).toLocaleString()} tris, ${n1} at lod 1 = ${Math.round(t1).toLocaleString()} tris, ${n2} at lod 2; draw calls ${c0.sets.size} + ${c1.sets.size}`);
  }
}
main();
