// Numeric check of the hero skin: extents against the published dimensions.   npx tsx tools/vehicles/hero/check.ts
import { priusSkin } from '../../../src/game/vehicles/hero/skin';
import { SPEC } from '../../../src/game/vehicles/hero/spec';
const net = priusSkin();
const mn = [9, 9, 9], mx = [-9, -9, -9];
for (let a = 0; a <= 600; a++) for (let b = 0; b <= 300; b++) { const p = net.surface.fn(a / 600, b / 300); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } }
console.log(JSON.stringify({ length: +(mx[2] - mn[2]).toFixed(4), published: SPEC.length, width: +(2 * mx[0]).toFixed(4), publishedWidth: SPEC.width, height: +mx[1].toFixed(4), publishedHeight: SPEC.height, controlNet: [net.fine.length, net.fine[0].length] }));
