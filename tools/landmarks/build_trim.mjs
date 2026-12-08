// Trim sheet for the Sri Mariamman gopuram mouldings: painted relief bands that tile along u.
//   node tools/landmarks/build_trim.mjs <outdir>   then   python3 tools/landmarks/pack_atlas.py <outdir> <dest> smtrim
// Rows (v from the top, in 1/512): lattice 0-128 | kapota 128-192 | petal 192-256 | bead 256-288 | flower 288-352 | bands 352-384 | rosette 384-512
import fs from 'fs';
import { hex, mix, smooth } from './sdf.mjs';
import { PAL as P } from './figures.mjs';
const out = process.argv[2];
const W = 1024, H = 1024;
const fr = (x) => x - Math.floor(x);
const rows = [
  // roof tiles: raised gold lattice over red diamonds with a green stud at each crossing
  { y0: 0, y1: 128, f: (u, v) => { const a = fr(u * 8 + v * 2), b = fr(u * 8 - v * 2); const da = Math.min(a, 1 - a), db = Math.min(b, 1 - b); const line = Math.min(da, db); const cx = Math.hypot(da, db);
      if (cx < 0.1) return { c: P.emerald, h: 1 }; if (line < 0.075) return { c: P.gold, h: 0.75 }; const k = smooth(0.075, 0.5, line); return { c: mix(hex('#e0605a'), hex('#f4a0a8'), k * 0.7), h: 0.15 + 0.3 * k }; } },
  // eave moulding: small green-and-gold lattice
  { y0: 128, y1: 192, f: (u, v) => { const a = fr(u * 16 + v * 1.5), b = fr(u * 16 - v * 1.5); const line = Math.min(Math.min(a, 1 - a), Math.min(b, 1 - b)); if (v < 0.1 || v > 0.9) return { c: P.gold, h: 0.9 }; if (line < 0.09) return { c: P.gold, h: 0.7 }; return { c: mix(P.emerald, P.lime, smooth(0.1, 0.5, line) * 0.5), h: 0.2 }; } },
  // lotus petals, tips down, alternating pink and blue behind a gold rim
  { y0: 192, y1: 256, f: (u, v) => { const t = fr(u * 16), x = (t - 0.5) * 2; const tip = 1 - x * x; const inside = v < 0.12 + 0.8 * tip; const rim = v > 0.02 + 0.8 * tip && inside; const t2 = fr(u * 16 + 0.5), x2 = (t2 - 0.5) * 2; const in2 = v < 0.12 + 0.72 * (1 - x2 * x2);
      if (v < 0.1) return { c: P.gold, h: 0.9 }; if (rim) return { c: P.gold, h: 0.85 }; if (inside) return { c: mix(P.pink, P.white, 0.35 * smooth(0, 0.8, v)), h: 0.75 - 0.3 * Math.abs(x) }; if (in2) return { c: mix(P.sky, P.white, 0.3 * smooth(0, 0.8, v)), h: 0.4 }; return { c: hex('#1f8f88'), h: 0.1 }; } },
  // bead row on red between gold fillets
  { y0: 256, y1: 288, f: (u, v) => { const x = (fr(u * 32) - 0.5) * 2, y = (v - 0.5) * 2.4; const r = Math.hypot(x, y); if (Math.abs(v - 0.5) > 0.4) return { c: P.gold, h: 0.8 }; if (r < 0.8) return { c: mix(P.gold, hex('#fff0a0'), 0.4 * (1 - r)), h: 0.4 + 0.6 * Math.sqrt(1 - (r / 0.8) ** 2) }; return { c: hex('#2bb8ac'), h: 0.2 }; } },
  // door jamb: rosettes on blue
  { y0: 288, y1: 352, f: (u, v) => { const i = Math.floor(u * 16), x = (fr(u * 16) - 0.5) * 2, y = (v - 0.5) * 2; const r = Math.hypot(x, y), a = Math.atan2(y, x); const pet = 0.62 + 0.2 * Math.cos(a * 8);
      if (Math.abs(y) > 0.86) return { c: P.gold, h: 0.9 }; if (r < 0.2) return { c: i % 2 ? P.emerald : P.red, h: 1 }; if (r < pet) return { c: i % 2 ? mix(P.pink, P.white, 0.3) : P.yellow, h: 0.8 - 0.4 * r }; return { c: mix(P.royal, P.sky, 0.35), h: 0.15 }; } },
  // painted fillets of a ledge edge
  { y0: 352, y1: 384, f: (u, v) => { const k = Math.floor(v * 5); const cols = [P.pink, P.teal, P.gold, P.sky, P.pink]; return { c: cols[k], h: [1, 0.6, 0.8, 0.5, 0.9][k] * (0.9 + 0.1 * Math.sin(fr(v * 5) * Math.PI)) }; } },
  // wall medallions: four lotus roundels across
  { y0: 384, y1: 512, f: (u, v) => { const i = Math.floor(u * 4) % 4, x = (fr(u * 4) - 0.5) * 2, y = (v - 0.5) * 2; const r = Math.hypot(x, y), a = Math.atan2(y, x); const sets = [[P.emerald, P.pink, hex('#8a1f24')], [P.royal, P.orange, hex('#23408e')], [P.magenta, P.yellow, hex('#0f6e58')], [P.teal, P.scarlet, hex('#5a2a7a')]][i];
      if (r > 0.94) return { c: sets[2], h: 0.05 }; if (r > 0.84) return { c: P.gold, h: 0.8 }; const p1 = 0.5 + 0.3 * Math.abs(Math.cos(a * 6)), p2 = 0.26 + 0.1 * Math.abs(Math.cos(a * 6 + 1.57));
      if (r < 0.1) return { c: P.gold, h: 1 }; if (r < p2) return { c: sets[0], h: 0.9 - r }; if (r < p1) return { c: mix(sets[1], P.white, 0.25 * (r - p2) / 0.5), h: 0.7 - 0.4 * r }; return { c: mix(sets[2], P.black, 0.1), h: 0.25 }; } },
];

// second half of the sheet: eave lattices in the other tiers' colours, jambs on yellow and pink, the painted scroll panel
// behind the figures, and the gold dentil course
const kap = (a0, a1, ln) => (u, v) => { const a = fr(u * 16 + v * 1.5), b = fr(u * 16 - v * 1.5); const line = Math.min(Math.min(a, 1 - a), Math.min(b, 1 - b)); if (v < 0.1 || v > 0.9) return { c: P.gold, h: 0.9 }; if (line < 0.09) return { c: ln, h: 0.7 }; return { c: mix(a0, a1, smooth(0.1, 0.5, line) * 0.6), h: 0.2 }; };
const jamb = (ground, p0, p1) => (u, v) => { const i = Math.floor(u * 16), x = (fr(u * 16) - 0.5) * 2, y = (v - 0.5) * 2; const r = Math.hypot(x, y), a = Math.atan2(y, x); const pet = 0.62 + 0.2 * Math.cos(a * 8);
  if (Math.abs(y) > 0.86) return { c: P.gold, h: 0.9 }; if (r < 0.2) return { c: i % 2 ? P.emerald : P.red, h: 1 }; if (r < pet) return { c: i % 2 ? p0 : p1, h: 0.8 - 0.4 * r }; return { c: ground, h: 0.15 }; };
rows.push(
  { y0: 512, y1: 576, f: kap(hex('#b99a2e'), hex('#e6cf6a'), hex('#c2322c')) },
  { y0: 576, y1: 640, f: kap(hex('#d8506a'), hex('#f2a0b0'), P.gold) },
  { y0: 640, y1: 704, f: kap(hex('#2c5fb8'), hex('#7fb4e6'), hex('#f2a0b0')) },
  { y0: 704, y1: 768, f: jamb(hex('#f0c63c'), P.magenta, P.teal) },
  { y0: 768, y1: 832, f: jamb(hex('#f3a6b8'), P.royal, P.white) },
  // scroll panel: pale vine scrolls painted on a deep ground (tints with the vertex colour)
  { y0: 832, y1: 960, f: (u, v) => { const x = fr(u * 4) * 2 - 1, y = v * 2 - 1; const r = Math.hypot(x, y), a = Math.atan2(y, x); const sp = Math.abs(fr((a / 6.2832) * 2 + r * 1.6) - 0.5); const leaf = Math.abs(fr(u * 16 + v * 3) - 0.5) < 0.08 && Math.abs(fr(v * 6) - 0.5) < 0.2;
      if (sp < 0.07 && r < 0.95) return { c: [1, 1, 1], h: 0.6 }; if (leaf) return { c: [0.95, 0.95, 0.95], h: 0.5 }; return { c: [0.96, 0.96, 0.96], h: 0.2 }; } },
  // dentils: gold blocks over a shadowed slot, pink fillet above, teal below
  { y0: 960, y1: 1024, f: (u, v) => { const t = fr(u * 32); if (v < 0.22) return { c: P.pink, h: 0.8 }; if (v > 0.82) return { c: P.teal, h: 0.85 }; if (t < 0.62) return { c: mix(P.gold, hex('#fff0a0'), 0.25), h: 1 }; return { c: hex('#1f8f88'), h: 0.1 }; } },
);
const col = new Float32Array(W * H * 3), hgt = new Float32Array(W * H);
for (const r of rows) for (let y = r.y0; y < r.y1; y++) for (let x = 0; x < W; x++) {
  let cr = 0, cg = 0, cb = 0, hh = 0;
  for (let s = 0; s < 4; s++) { const u = (x + 0.25 + 0.5 * (s & 1)) / 512, v = (y - r.y0 + 0.25 + 0.5 * (s >> 1)) / (r.y1 - r.y0); const o = r.f(u, v); cr += o.c[0]; cg += o.c[1]; cb += o.c[2]; hh += o.h; }
  const o = x + y * W; col[o * 3] = cr / 4; col[o * 3 + 1] = cg / 4; col[o * 3 + 2] = cb / 4; hgt[o] = hh / 4;
}
// soften the height a little, then derive normals and cavity shading
const blur = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; s += hgt[((x + dx + W) % W) + yy * W]; n++; } blur[x + y * W] = s / n; }
const rgb = new Uint8Array(W * H * 3), nrm = new Uint8Array(W * H * 3);
const rowOf = (y) => rows.find((r) => y >= r.y0 && y < r.y1);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const r = rowOf(y); const ya = Math.max(r.y0, y - 1), yb = Math.min(r.y1 - 1, y + 1);
  const dx = blur[((x + 1) % W) + y * W] - blur[((x - 1 + W) % W) + y * W], dy = blur[x + yb * W] - blur[x + ya * W];
  const S = 2.6; let nx = -dx * S, ny = dy * S, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
  const o = x + y * W; const cav = 0.62 + 0.38 * smooth(0, 0.7, blur[o]);
  for (let a = 0; a < 3; a++) rgb[o * 3 + a] = Math.round(255 * Math.min(1, col[o * 3 + a] * cav));
  nrm[o * 3] = Math.round(255 * (nx * 0.5 + 0.5)); nrm[o * 3 + 1] = Math.round(255 * (ny * 0.5 + 0.5)); nrm[o * 3 + 2] = Math.round(255 * (nz * 0.5 + 0.5));
}
fs.writeFileSync(`${out}/smtrim_rgb.raw`, rgb); fs.writeFileSync(`${out}/smtrim_nrm.raw`, nrm);
fs.writeFileSync(`${out}/smtrim_atlas.json`, JSON.stringify({ w: W, h: H }));
console.log('trim', W, H);
