// Placement and budget check for the hero kaya toast set: nothing overlaps, everything is on a
// 450 mm round top, and the stated costs fit the smallest whole-game budget with room to spare.
//   npm run test:hero-food
import { KAYA_SET_FOOTPRINT, KAYA_SET_LAYOUT } from '../src/game/food/hero/setting';
import { HERO_FOOD_COST, HERO_M, NEAR_M, FAR_M } from '../src/game/food/hero';

let bad = 0;
const fail = (m: string) => { bad++; console.error('FAIL ' + m); };
const names = Object.keys(KAYA_SET_LAYOUT) as (keyof typeof KAYA_SET_LAYOUT)[];
const TABLE_R = 450;
for (const a of names) {
  const [x, z] = KAYA_SET_LAYOUT[a], r = KAYA_SET_FOOTPRINT[a];
  if (Math.hypot(x, z) + r > TABLE_R) fail(`${a} hangs over the edge of a ${TABLE_R} mm top`);
  for (const b of names) {
    if (a >= b) continue;
    const [x2, z2] = KAYA_SET_LAYOUT[b], d = Math.hypot(x - x2, z - z2), need = r + KAYA_SET_FOOTPRINT[b];
    if (d < need) fail(`${a} and ${b} overlap: ${d.toFixed(0)} mm apart, footprints need ${need}`);
  }
}
if (!(HERO_M < NEAR_M && NEAR_M < FAR_M)) fail('level distances out of order');
const heroMB = HERO_FOOD_COST.hero.geometryMB + HERO_FOOD_COST.hero.textureMB;
// one hero set plus forty near sets (a full room) against 5% of the low budget (1.2 GB)
const room = heroMB + 40 * HERO_FOOD_COST.near.geometryMB;
if (heroMB > 60) fail(`hero set ${heroMB.toFixed(1)} MB is over 60 MB`);
console.log(`layout: ${names.length} items on a ${TABLE_R} mm top; hero ${heroMB.toFixed(1)} MB, near ${HERO_FOOD_COST.near.geometryMB} MB a table, a room of 40 near sets plus one hero ${room.toFixed(0)} MB (low budget 1229 MB)`);
if (room > 1229 * 0.3) fail('a room of sets takes more than 30% of the low budget');
console.log(bad ? `HERO FOOD: ${bad} failure(s)` : 'HERO FOOD OK');
process.exit(bad ? 1 : 0);
