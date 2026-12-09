// Gate for the hero-tree levels of detail (no GPU needed):  npx tsx tools/workshop/trees/lodgate.ts
// Fails (exit 1) if the 2026-12-09 regression could come back:
//  1. a hero heavier than its budget (the old hero was 5.3 M triangles; a GPU check measured
//     24.8 M under one tree), or a near / mid level over budget;
//  2. a hero that is not grown from its variant's skeleton (the switch from level 1 would move
//     every branch: a pop no dissolve hides);
//  3. hero leaves or hero bark set to cast shadows, or a level mesh without the dissolve attribute
//     (checked in the browser by walk.mjs; here the source is read for the settings).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_SPECIES } from '../../../src/game/trees/hero/species/index';
import { buildHeroStructure, heroLeafData, buildVariant, splitLeaves, HERO_REAL_LEAF_Y } from '../../../src/game/trees/hero/heroTree';
import { buildLeafProto } from '../../../src/game/trees/hero/leaves';
import { buildCards } from '../../../src/game/trees/hero/cards';

const here = path.dirname(fileURLToPath(import.meta.url));
/** triangles per tree, per level (reference tree of each species at its own height) */
const BUDGET = { hero: 900_000, near: 70_000, mid: 30_000 };
const fails: string[] = [];
for (const id of Object.keys(HERO_SPECIES)) {
  const sp = HERO_SPECIES[id];
  // the seeds the game uses for its variants (system.ts: 101 + v * 37, up to 6 on high)
  for (const seed of [0, 1, 2, 3, 4, 5].map((v) => 101 + v * 37)) {
    const v = buildVariant(sp, seed, { cols: 4, rows: 2, size: 1.1 }, {}, buildCards);
    const b = buildHeroStructure(sp, seed, 0, {}, false);
    // 2. same skeleton
    let same = v.sk.n === b.sk.n;
    for (let i = 0; same && i < v.sk.n * 3; i++) if (Math.abs(v.sk.pos[i] - b.sk.pos[i]) > 1e-6) same = false;
    if (!same) fails.push(`${id} seed ${seed}: hero skeleton differs from its level-1 variant`);
    // 1. budgets
    const d = heroLeafData(sp, seed, b);
    const { real, card } = splitLeaves(d.sets, HERO_REAL_LEAF_Y);
    let leafTris = 0;
    real.forEach((s, p) => { leafTris += (buildLeafProto(sp, 1000 + p * 7, { rows: p < 1 ? 3 : 2 }).index!.count / 3) * s.count; });
    card.forEach((s) => { leafTris += 2 * s.count; });
    const hero = (b.stats.barkTris as number) + leafTris;
    const near = v.stats.bark1 + v.stats.cards1, mid = v.stats.bark2 + v.stats.cards2;
    console.log(`${id} seed ${seed}: hero ${hero.toLocaleString()} (bark ${(+b.stats.barkTris).toLocaleString()}, leaves ${leafTris.toLocaleString()}), near ${near.toLocaleString()}, mid ${mid.toLocaleString()}, same skeleton ${same}`);
    if (hero > BUDGET.hero) fails.push(`${id} seed ${seed}: hero ${hero} > ${BUDGET.hero}`);
    if (near > BUDGET.near) fails.push(`${id} seed ${seed}: near ${near} > ${BUDGET.near}`);
    if (mid > BUDGET.mid) fails.push(`${id} seed ${seed}: mid ${mid} > ${BUDGET.mid}`);
  }
}
// 3. settings in the system's source
const src = fs.readFileSync(path.join(here, '../../../src/game/trees/hero/system.ts'), 'utf8');
const heroInst = src.slice(src.indexOf('private heroInst('), src.indexOf('private evictHeroes('));
if (/castShadow\s*=\s*true/.test(heroInst)) fails.push('system.ts: a hero mesh casts shadows (the hero must cast through its level 1)');
if ((heroInst.match(/castShadow = false/g) || []).length < 2) fails.push('system.ts: hero bark and leaves must set castShadow = false');
if (!/setAttribute\('aFade'/.test(src)) fails.push('system.ts: level meshes have no aFade (dissolve) attribute');
if (!/FADE_S\s*=\s*0\.[3-9]/.test(src)) fails.push('system.ts: dissolve time FADE_S missing or under 0.3 s');
if (fails.length) {
  console.error('LOD GATE FAILED\n- ' + fails.join('\n- '));
  process.exit(1);
}
console.log('LOD gate passed');
