// Dumps the skin's curve network for the measurement workflow: key nodes, the skin's own lines through them
// (every key row and feature column, sampled on the surface), and the extents.
//   npx tsx tools/vehicles/hero/netdump.ts out.json
import fs from 'node:fs';
import { priusSkin, ROWS, NCOL } from '../../../src/game/vehicles/hero/skin';
const net = priusSkin();
const rows: number[][][] = [], cols: number[][][] = [];
const N = 8;
for (let I = 0; I < net.nI; I++) { const l: number[][] = []; for (let k = 0; k <= (NCOL - 1) * N; k++) l.push([...net.at(I, k / N), ...net.normalAt(I, k / N)]); rows.push(l); }
for (let J = 0; J < NCOL; J++) { const l: number[][] = []; for (let k = 0; k <= (net.nI - 1) * N; k++) l.push([...net.at(k / N, J), ...net.normalAt(k / N, J)]); cols.push(l); }
const mn = [9, 9, 9], mx = [-9, -9, -9];
for (let a = 0; a <= 400; a++) for (let b = 0; b <= 200; b++) { const p = net.surface.fn(a / 400, b / 200); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } }
const out = { names: ROWS.map((r) => r.name), nodes: ROWS.map((r) => r.nodes), rows, cols, min: mn, max: mx, fine: [net.fine.length, net.fine[0].length] };
fs.writeFileSync(process.argv[2] ?? 'net.json', JSON.stringify(out));
console.log('extent x', mx[0].toFixed(4), 'y', mn[1].toFixed(4), mx[1].toFixed(4), 'z', mn[2].toFixed(4), mx[2].toFixed(4), 'length', (mx[2] - mn[2]).toFixed(4), 'fine net', out.fine.join(' x '));
