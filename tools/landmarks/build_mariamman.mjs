// Builds the Sri Mariamman statuary library: meshes (3 LODs each) + colour and normal atlases.
//   node tools/landmarks/build_mariamman.mjs <outdir>     then     python3 tools/landmarks/pack_atlas.py <outdir>
// Output: <outdir>/mariamman.bin (JSON header + geometry), mariamman_rgb.raw / mariamman_nrm.raw (+ .json size)
import fs from 'fs';
import { Sculpt, surfaceNets, decimate, unwrap, bakeChart, cullBack, hex } from './sdf.mjs';
import * as F from './figures.mjs';
const P = F.PAL;
const out = process.argv[2];
const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
const PX_PER_M = Number(process.env.PXM || 200);
const AW = Number(process.env.AW || 4096);

// ---- roster ----------------------------------------------------------------------------------------
const R = {};
const def = (id, mk, o = {}) => { R[id] = { mk, tris: o.tris ?? [1700, 400, 90], wall: o.wall ?? true, density: o.density ?? 1, cell: o.cell ?? 0.011 }; };
// door guardians: women in saris with tall crowns, one hand on a mace, the other raised
const dv = (sari, blouse, skin = P.flesh, pat = 'dots') => () => { const s = F.human({ sex: 'f', skin, crown: 'karanda', top: 'blouse', topCol: blouse, sway: 0.02, garment: { type: 'sari', col: sari, col2: P.gold, pattern: pat }, arms: [{ side: -1, up: [12, 28], fore: [55, 25] }, { side: 1, up: [25, 22], fore: [150, 5], palm: 'fwd' }] }); F.mace(s, s.hands[0], { col: blouse }); return s; };
def('dvaraA', dv(P.emerald, P.magenta));
def('dvaraB', dv(P.royal, P.yellow));
def('dvaraC', dv(P.scarlet, P.emerald));
def('dvaraD', dv(P.yellow, P.scarlet, P.green, 'check'));
def('dvaraE', dv(P.magenta, P.royal));
def('dvaraF', dv(P.purple, P.orange, P.flesh, 'stripe'));
// uniformed attendants: long coat, sash, trousers, striped socks, turban, moustache
const gd = (coat, trou, turb, sock) => () => F.human({ sex: 'm', crown: 'turban', crownCol: turb, top: 'coat', topCol: coat, moustache: true, jewels: 0, garment: { type: 'coat', legCol: () => trou, sockCol: sock }, arms: [{ side: -1, up: [4, 12], fore: [14, 4] }, { side: 1, up: [6, 12], fore: [24, 4] }] });
def('guardA', gd(P.purple, P.pink, P.purple, P.purple));
def('guardB', gd(P.teal, P.yellow, P.magenta, P.purple));
def('guardC', gd(P.scarlet, P.white, P.orange, P.royal));
// seated deities (one leg pendant) with four arms
const dt = (skin, dh, o = {}) => () => { const s = F.human({ sex: o.sex ?? 'm', skin, crown: 'kirita', legs: 'lalita', seat: o.seat ?? 'lotus', seatH: 0.4, seatCol: o.seatCol, thread: o.sex !== 'f', top: o.sex === 'f' ? 'blouse' : undefined, topCol: o.topCol, pendant: o.pendant, garland: o.garland, garment: { type: 'dhoti', col: dh, col2: o.col2 ?? P.gold, pattern: o.pat }, arms: [{ side: -1, up: [30, 25], fore: [140, 5], palm: 'fwd' }, { side: 1, up: [40, 20], fore: [80, -15] }, { side: -1, up: [-5, 70], fore: [178, 15], low: true }, { side: 1, up: [-5, 70], fore: [178, 15], low: true }] }); F.disc(s, s.hands[2], o.a ?? 'chakra'); if (o.b === 'lotus') F.lotus(s, s.hands[3]); else F.disc(s, s.hands[3], 'conch'); return s; };
def('deityA', dt(P.blue, P.white, { garland: P.pink }), { wall: false });
def('deityB', dt(P.flesh, P.yellow, { col2: P.red, seatCol: P.emerald, pendant: 1 }), { wall: false });
def('deityC', dt(P.flesh, P.orange, { b: 'lotus', seat: 'throne', seatCol: P.royal }), { wall: false });
def('deityD', dt(P.green, P.scarlet, { sex: 'f', topCol: P.yellow, b: 'lotus', a: 'chakra', pendant: 1 }), { wall: false });
def('deityE', dt(P.grey, P.royal, { col2: P.yellow, seat: 'throne', seatCol: P.scarlet, garland: P.orange }), { wall: false });
def('ganeshaA', () => F.ganesha(P.rose, P.yellow), { wall: false });
def('ganeshaB', () => F.ganesha(P.orange, P.emerald), { wall: false });
// seated women at the corners (hands joined, or holding a lotus)
const fs_ = (sari, blouse, lot, skin = P.flesh) => () => { const s = F.human({ sex: 'f', skin, crown: 'bun', legs: 'chair', seat: 'block', seatH: 0.4, seatCol: P.teal, top: 'blouse', topCol: blouse, garment: { type: 'sari', col: sari, col2: P.gold, pattern: 'dots' }, arms: lot ? [{ side: -1, up: [30, 15], fore: [120, -20] }, { side: 1, up: [35, 12], fore: [75, -25] }] : [{ side: -1, up: [35, 8], fore: [118, -38] }, { side: 1, up: [35, 8], fore: [118, -38] }] }); if (lot) F.lotus(s, s.hands[0]); return s; };
def('fseatA', fs_(P.royal, P.yellow, false), { wall: false });
def('fseatB', fs_(P.pink, P.magenta, true), { wall: false });
def('fseatC', fs_(P.teal, P.scarlet, false), { wall: false });
def('fseatD', fs_(P.purple, P.royal, true, P.tan), { wall: false });
// seated warriors at the corners: bare chest, turban, moustache, sword across the knees
const wr = (skin, dh, turb) => () => { const s = F.human({ sex: 'm', skin, crown: 'turban', crownCol: turb, moustache: true, legs: 'chair', seat: 'block', seatH: 0.42, seatCol: P.maroon, thread: true, garment: { type: 'dhoti', col: dh, col2: P.gold }, arms: [{ side: -1, up: [30, 22], fore: [85, -30] }, { side: 1, up: [25, 25], fore: [80, -10] }] }); F.sword(s, s.hands[0], [1, 0.12, 0.1], 0.55); return s; };
def('warA', wr(P.grey, P.royal, P.scarlet), { wall: false });
def('warB', wr(P.flesh, P.white, P.magenta), { wall: false });
def('warC', wr(P.blue, P.yellow, P.orange), { wall: false });
// standing attendants: women with flower-dressed hair carrying a lotus
const at = (sari, blouse, skin = P.flesh) => () => { const s = F.human({ sex: 'f', skin, crown: 'bun', top: 'blouse', topCol: blouse, sway: -0.015, garment: { type: 'sari', col: sari, col2: P.gold, pattern: 'dots' }, arms: [{ side: -1, up: [28, 14], fore: [128, -12] }, { side: 1, up: [8, 14], fore: [20, 6] }] }); F.lotus(s, s.hands[0]); return s; };
def('attA', at(P.orange, P.emerald));
def('attB', at(P.sky, P.magenta));
def('attC', at(P.lime, P.royal, P.tan));
def('attD', at(P.scarlet, P.yellow));
// ascetic with a staff; old man in a green shawl
def('ascetic', () => { const s = F.human({ sex: 'm', skin: P.tan, crown: 'cap', crownCol: P.scarlet, thread: true, jewels: 1, garment: { type: 'dhoti', col: P.white, col2: P.white }, arms: [{ side: -1, up: [20, 18], fore: [95, 0] }, { side: 1, up: [5, 10], fore: [15, 5] }] }); F.staff(s, s.hands[0], 1.25); return s; });
def('elder', () => { const s = F.human({ sex: 'm', skin: P.brown, crown: 'bald', hairCol: P.silver, jewels: 1, sash: P.emerald, garment: { type: 'dhoti', col: P.emerald, col2: P.gold }, arms: [{ side: -1, up: [20, 18], fore: [95, 0] }, { side: 1, up: [15, 30], fore: [70, 20] }] }); F.staff(s, s.hands[0], 1.3, P.brown); return s; });
// kneeling men with a mace over the shoulder (lowest tier, front)
const kn = (coat, trou, turb) => () => { const s = F.human({ sex: 'm', crown: 'turban', crownCol: turb, top: 'coat', topCol: coat, moustache: true, jewels: 0, legs: 'kneel', garment: { type: 'coat', legCol: () => trou, sockCol: P.gold }, arms: [{ side: -1, up: [40, 20], fore: [110, -20] }, { side: 1, up: [20, 20], fore: [60, -20] }] }); const h = s.hands[0]; s.limb([h.p[0] + 0.25, h.p[1] - 0.3, h.p[2] + 0.1], [h.p[0] - 0.2, h.p[1] + 0.25, h.p[2] - 0.05], 0.018, 0.018, { col: P.gold }); s.ball([h.p[0] + 0.28, h.p[1] - 0.34, h.p[2] + 0.1], [0.07, 0.085, 0.07], { col: P.emerald }); return s; };
def('kneelA', kn(P.teal, P.scarlet, P.scarlet));
def('kneelB', kn(P.magenta, P.yellow, P.royal));
// Krishna with the flute; a king under a parasol; a child with joined hands
def('krishna', () => { const s = F.human({ sex: 'm', skin: P.blue, crown: 'kirita', kneeBend: 14, sway: 0.025, garland: P.orange, garment: { type: 'dhoti', col: P.yellow, col2: P.red }, arms: [{ side: -1, up: [35, 25], fore: [110, -55] }, { side: 1, up: [35, 30], fore: [115, -30] }] }); const h = s.hands[0]; s.limb([h.p[0] - 0.1, h.p[1] + 0.02, h.p[2]], [h.p[0] + 0.3, h.p[1] + 0.04, h.p[2] + 0.02], 0.012, 0.012, { col: P.gold }); return s; });
def('king', () => { const s = F.human({ sex: 'm', skin: P.flesh, crown: 'turban', crownCol: P.orange, crownCol2: P.white, moustache: true, legs: 'chair', seat: 'throne', seatH: 0.42, seatCol: P.royal, top: 'coat', topCol: P.scarlet, garment: { type: 'coat', legCol: () => P.white, sockCol: P.scarlet }, arms: [{ side: -1, up: [25, 20], fore: [80, -10] }, { side: 1, up: [20, 28], fore: [120, 10] }] }); F.parasol(s, s.hands[1]); return s; }, { wall: false });
def('child', () => F.human({ sex: 'm', skin: P.tan, crown: 'hair', jewels: 1, garment: { type: 'dhoti', col: P.orange, col2: P.gold }, arms: [{ side: -1, up: [35, 8], fore: [118, -38] }, { side: 1, up: [35, 8], fore: [118, -38] }] }), { tris: [1100, 260, 70] });
// Gajalakshmi over the lowest doorway: seated on a lotus between two white elephants
def('lakshmi', () => { const s = F.human({ sex: 'f', crown: 'karanda', legs: 'cross', seat: 'lotus', seatH: 0.3, top: 'blouse', topCol: P.emerald, garment: { type: 'dhoti', col: P.scarlet, col2: P.gold }, arms: [{ side: -1, up: [30, 25], fore: [140, 5], palm: 'fwd' }, { side: 1, up: [30, 25], fore: [60, 0] }, { side: -1, up: [-5, 65], fore: [178, 15], low: true }, { side: 1, up: [-5, 65], fore: [178, 15], low: true }] }); F.lotus(s, s.hands[2]); F.lotus(s, s.hands[3]); return s; }, { tris: [1500, 320, 80] });
def('elephant', () => { const s = new Sculpt(); const W = hex('#f4f2ea');
  s.ball([0, 0.36, 0], [0.17, 0.19, 0.3], { col: W }); s.ball([0, 0.5, 0.3], [0.15, 0.16, 0.15], { col: W, k: 0.05 });
  const tr = [[0, 0.5, 0.42], [0, 0.62, 0.52], [0, 0.78, 0.5], [0, 0.86, 0.42]]; for (let i = 0; i < 3; i++) s.limb(tr[i], tr[i + 1], 0.05 - i * 0.008, 0.042 - i * 0.008, { col: W, k: 0.02 });
  for (const sd of [-1, 1]) { s.ball([sd * 0.15, 0.52, 0.22], [0.02, 0.11, 0.09], { col: mixc(W, P.rose, 0.4), k: 0.02 }); for (const z of [-0.18, 0.2]) s.limb([sd * 0.09, 0.3, z], [sd * 0.09, 0.03, z], 0.06, 0.055, { col: W, k: 0.03 }); s.limb([sd * 0.06, 0.44, 0.4], [sd * 0.08, 0.4, 0.5], 0.014, 0.005, { col: P.gold }); s.decal((x, y, z) => (sd * x > 0.06 && Math.hypot(y - 0.56, z - 0.36) < 0.016 ? 1 : 0), P.black); }
  s.decal((x, y, z) => (y > 0.4 && Math.abs(z) < 0.16 ? 1 : 0), P.scarlet); s.decal((x, y, z) => (y > 0.4 && Math.abs(z) < 0.16 && Math.abs(z) > 0.125 ? 1 : 0), P.gold);
  s.box([0, -0.02, 0.05], [0.2, 0.02, 0.4], 0.01, { col: P.emerald }); return s.quarterTurn(); }, { tris: [900, 220, 60], wall: false });
function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
// crest ornaments, the bull and the lion
def('kirtiA', () => F.kirtimukha({ face: P.emerald, b1: P.pink, b2: P.sky, b3: P.teal, vol: P.rose }), { tris: [1600, 380, 80] });
def('kirtiB', () => F.kirtimukha({ face: P.teal, b1: P.pink, b2: P.yellow, b3: P.sky, vol: P.magenta }), { tris: [1600, 380, 80] });
def('kirtiC', () => F.kirtimukha({ face: P.emerald, b1: P.rose, b2: P.teal, b3: P.purple, vol: P.sky }), { tris: [1600, 380, 80] });
def('nandi', () => F.nandi(), { tris: [5200, 1100, 220], wall: false, density: 1.1, cell: 0.014 });
def('lion', () => F.lion(), { tris: [3000, 700, 160], wall: false, density: 1.2, cell: 0.013 });

// ---- additions for the composition measured off the rectified elevation of 2023-08-17 (see docs/realism/LANDMARK_REFS.md) ----
const JOIN = [{ side: -1, up: [35, 8], fore: [118, -38] }, { side: 1, up: [35, 8], fore: [118, -38] }];
def('hanuman', () => F.human({ sex: 'm', skin: P.green, crown: 'karanda', legs: 'kneel', jewels: 1, garment: { type: 'dhoti', col: P.scarlet, col2: P.gold }, arms: JOIN }));
def('archer', () => { const s = F.human({ sex: 'm', crown: 'karanda', top: 'coat', topCol: P.teal, jewels: 1, legs: 'kneel', garment: { type: 'coat', legCol: () => P.white, sockCol: P.white }, arms: JOIN });
  s.ring([0.2, 0.62, 0.06], [0, 1, 0], [1, 0, 0], 0.46, 0.014, { arc: [Math.PI / 2 - 1.15, Math.PI / 2 + 1.15], col: P.gold }); s.limb([0.2 + 0.46 * Math.cos(1.15 - Math.PI / 2) * 0 + 0.39, 1.04, 0.06], [0.59, 0.2, 0.06], 0.004, 0.004, { col: P.white }); return s; });
def('potter', () => { const s = F.human({ sex: 'f', skin: P.tan, crown: 'bun', top: 'blouse', topCol: P.teal, sway: 0.02, garment: { type: 'sari', col: P.scarlet, col2: P.gold, pattern: 'dots' }, arms: [{ side: -1, up: [165, 12], fore: [178, -12] }, { side: 1, up: [8, 14], fore: [20, 6] }] });
  const h = s.hc; s.ball([h[0], h[1] + 0.3, h[2]], [0.14, 0.12, 0.14], { col: (x, y) => (Math.abs(y - h[1] - 0.3) < 0.02 ? P.red : P.gold) }); s.ring([h[0], h[1] + 0.41, h[2]], [1, 0, 0], [0, 0, 1], 0.07, 0.016, { col: P.gold }); return s; });
def('bala', () => F.human({ sex: 'm', skin: hex('#f0a45a'), crown: 'karanda', legs: 'cross', seat: 'lotus', seatH: 0.3, belly: true, garment: { type: 'dhoti', col: P.scarlet, col2: P.gold }, arms: [{ side: -1, up: [20, 20], fore: [80, -10] }, { side: 1, up: [30, 25], fore: [140, 5], palm: 'fwd' }] }), { wall: false });
const cs = (skin, sari, blouse) => () => F.human({ sex: 'f', skin, crown: 'karanda', legs: 'chair', seat: 'block', seatH: 0.4, seatCol: P.teal, top: 'blouse', topCol: blouse, garment: { type: 'sari', col: sari, col2: P.gold, pattern: 'dots' }, arms: [{ side: -1, up: [30, 15], fore: [120, -20] }, { side: 1, up: [25, 12], fore: [75, -25] }] });
def('consortA', cs(P.green, P.purple, P.magenta), { wall: false });
def('consortB', cs(P.flesh, P.orange, P.emerald), { wall: false });
def('manA', gd(P.purple, P.tan, P.yellow, P.tan));
def('manB', gd(P.sky, P.tan, P.scarlet, P.tan));
const ld = (coat, turb, leg) => () => { const s = F.human({ sex: 'm', crown: 'turban', crownCol: turb, crownCol2: P.gold, moustache: true, legs: 'chair', seat: 'block', seatH: 0.42, seatCol: P.teal, top: 'coat', topCol: coat, jewels: 1, garment: { type: 'coat', legCol: () => leg, sockCol: P.gold }, arms: [{ side: -1, up: [30, 22], fore: [85, -30] }, { side: 1, up: [25, 25], fore: [80, -10] }] }); F.sword(s, s.hands[0], [1, 0.12, 0.1], 0.5); return s; };
def('lordA', ld(P.scarlet, P.orange, P.white), { wall: false });
def('lordB', ld(P.sky, P.orange, P.yellow), { wall: false });
def('rishi', () => { const s = F.human({ sex: 'm', skin: hex('#ef8f8a'), crown: 'hair', moustache: true, legs: 'chair', seat: 'block', seatH: 0.42, seatCol: P.slate, thread: true, jewels: 2, garment: { type: 'dhoti', col: P.white, col2: P.emerald }, arms: [{ side: -1, up: [30, 22], fore: [85, -30] }, { side: 1, up: [25, 25], fore: [80, -10] }] }); F.sword(s, s.hands[1], [-0.6, 0.8, 0.2], 0.3); return s; }, { wall: false });
def('chatri', () => { const s = F.human({ sex: 'm', crown: 'karanda', top: 'coat', topCol: P.teal, jewels: 1, garment: { type: 'coat', legCol: () => P.white, sockCol: P.gold }, arms: [{ side: -1, up: [40, 20], fore: [120, -10] }, { side: 1, up: [6, 12], fore: [24, 4] }] }); F.parasol(s, s.hands[0], P.scarlet, P.emerald); return s; });
def('vishnuS', dt(hex('#bcd6ee'), P.white, { seat: 'throne', seatCol: P.teal, garland: P.pink, col2: P.orange }), { wall: false });

// ---- build ---------------------------------------------------------------------------------------
const header = { atlas: [AW, 0], figs: {} };
const chunks = []; let off = 0;
const pushBuf = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); const pad = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(pad)); const o = off; off += b.length + pad; return o; };
const charts = [];
for (const [id, r] of Object.entries(R)) {
  if (only && !only.test(id)) continue;
  const t0 = Date.now();
  const sc = r.mk();
  const raw = surfaceNets(sc, r.cell);
  const box = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
  for (let i = 0; i < raw.pos.length; i += 3) for (let a = 0; a < 3; a++) { box.lo[a] = Math.min(box.lo[a], raw.pos[i + a]); box.hi[a] = Math.max(box.hi[a], raw.pos[i + a]); }
  for (let a = 0; a < 3; a++) { box.lo[a] -= 0.004; box.hi[a] += 0.004; }
  const lods = [];
  let prev = raw, um0 = null;
  for (let L = 0; L < 3; L++) {
    let m = decimate(prev, r.tris[L]);
    // thin attributes and handles can pin the collapse well above the far-level budget: re-mesh coarsely instead
    if (m.idx.length / 3 > r.tris[L] * 1.35 && L > 0) m = decimate(surfaceNets(sc, r.cell * (L === 1 ? 2.2 : 4.2)), r.tris[L]);
    prev = m;
    if (r.wall) m = cullBack(m, -0.25, (box.lo[2] + box.hi[2]) / 2);
    const um = unwrap(sc, m, box);
    if (L === 0) um0 = um;
    const nor = new Int8Array(um.nor.length); for (let i = 0; i < nor.length; i++) nor[i] = Math.round(um.nor[i] * 127);
    const uv = new Uint16Array(um.uv.length); for (let i = 0; i < uv.length; i += 2) { uv[i] = Math.round((um.uv[i] / 2) * 65535); uv[i + 1] = Math.round(um.uv[i + 1] * 65535); }
    lods.push({ nv: um.pos.length / 3, ni: um.idx.length, pos: pushBuf(um.pos), nor: pushBuf(nor), uv: pushBuf(uv), idx: pushBuf(new Uint16Array(um.idx)) });
  }
  const den = PX_PER_M * r.density;
  const h = Math.round((box.hi[1] - box.lo[1]) * den), wf = Math.round((box.hi[0] - box.lo[0]) * den), wb = r.wall ? Math.max(8, Math.round(wf / 5)) : Math.max(8, Math.round(wf / 2));
  const front = bakeChart(sc, um0, box, wf, h, false), back = bakeChart(sc, um0, box, wb, h, true);
  charts.push({ id, wf, wb, h, front, back });
  header.figs[id] = { box: [...box.lo, ...box.hi].map((v) => +v.toFixed(4)), lods };
  console.log(id.padEnd(10), 'tris', lods.map((l) => l.ni / 3).join('/'), 'chart', wf + '+' + wb + 'x' + h, (Date.now() - t0) + 'ms');
}
// shelf-pack the charts (2 px gutters)
charts.sort((a, b) => b.h - a.h);
let x = 0, y = 0, rowH = 0;
for (const c of charts) { const w = c.wf + c.wb + 6; if (x + w > AW) { x = 0; y += rowH + 4; rowH = 0; } c.x = x + 2; c.y = y + 2; x += w; rowH = Math.max(rowH, c.h + 4); }
let AH = y + rowH; AH = 2 ** Math.ceil(Math.log2(AH)); if (AH > 2048) console.log('WARNING atlas height', AH);
header.atlas[1] = AH;
const rgb = new Uint8Array(AW * AH * 3).fill(96), nrm = new Uint8Array(AW * AH * 3);
for (let i = 0; i < AW * AH; i++) { nrm[i * 3] = 128; nrm[i * 3 + 1] = 128; nrm[i * 3 + 2] = 255; }
const blit = (src, w, h, dx, dy) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = (i + j * w) * 3, d = (dx + i + (dy + j) * AW) * 3; rgb[d] = src.rgb[s]; rgb[d + 1] = src.rgb[s + 1]; rgb[d + 2] = src.rgb[s + 2]; nrm[d] = src.nrm[s]; nrm[d + 1] = src.nrm[s + 1]; nrm[d + 2] = src.nrm[s + 2]; } };
for (const c of charts) { blit(c.front, c.wf, c.h, c.x, c.y); blit(c.back, c.wb, c.h, c.x + c.wf + 2, c.y); header.figs[c.id].rect = [c.x, c.y, c.wf, c.wb, c.h]; }
const hj = Buffer.from(JSON.stringify(header)); const hpad = (4 - ((hj.length + 4) % 4)) % 4;
const len = Buffer.alloc(4); len.writeUInt32LE(hj.length + hpad);
fs.writeFileSync(`${out}/mariamman.bin`, Buffer.concat([len, hj, Buffer.alloc(hpad, 32), ...chunks]));
fs.writeFileSync(`${out}/mariamman_rgb.raw`, rgb); fs.writeFileSync(`${out}/mariamman_nrm.raw`, nrm);
fs.writeFileSync(`${out}/mariamman_atlas.json`, JSON.stringify({ w: AW, h: AH }));
console.log('atlas', AW, AH, 'bin', ((off + hj.length) / 1024).toFixed(0) + ' KB', 'figures', charts.length);
