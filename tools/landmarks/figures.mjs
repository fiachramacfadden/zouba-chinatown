// Parametric stucco figures for the Sri Mariamman gopuram: a posable humanoid (standing, seated,
// kneeling; sari, dhoti or coat; crowns, turbans, jewellery, attributes) plus Ganesha, the
// kirtimukha scroll ornament, the Nandi bull and the seated lion. Each returns a Sculpt (sdf.mjs).
// Composition and colours follow the dated references in docs/realism/LANDMARK_REFS.md.
import { Sculpt, V, hex, mix, hash, smooth } from './sdf.mjs';

export const PAL = {
  flesh: hex('#f2b49a'), tan: hex('#d8935f'), brown: hex('#a9663c'), blue: hex('#4a8fdc'), green: hex('#35a866'), grey: hex('#8eaab6'), rose: hex('#ee7f8e'),
  emerald: hex('#27ad72'), royal: hex('#4478d4'), scarlet: hex('#e2494e'), magenta: hex('#e0559a'), yellow: hex('#f6cf48'), orange: hex('#f29a4a'),
  purple: hex('#b48ad6'), teal: hex('#2bb8ac'), white: hex('#f3f0e6'), pink: hex('#f08fb0'), sky: hex('#63b4e8'), lime: hex('#8ccb3a'),
  gold: hex('#eab62a'), goldDk: hex('#c48a16'), black: hex('#17120f'), hair: hex('#1b1512'), red: hex('#c9181e'), lip: hex('#c22a2c'), eye: hex('#fbfaf4'),
  slate: hex('#5e6c7c'), maroon: hex('#8a2a26'), silver: hex('#c9ced2'),
};
const D2R = Math.PI / 180;
/** limb direction from "hanging down": swing forward by f, then outward by o (degrees); side = -1 (figure's right, -x) or +1 */
const dir = (f, o, side) => [side * Math.sin(o * D2R), -Math.cos(f * D2R) * Math.cos(o * D2R), Math.sin(f * D2R) * Math.cos(o * D2R)];
const along = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];
const ang = (x, z) => Math.atan2(x, z);
const jewel = (x, y, z) => { // red / green stones on gold
  const a = Math.round(ang(x, z) * 5), b = Math.round(y * 45);
  const h = hash(a, b);
  const fx = ang(x, z) * 5 - a, fy = y * 45 - b;
  if (fx * fx + fy * fy < 0.07 && h > 0.45) return h > 0.72 ? PAL.red : PAL.emerald;
  return mix(PAL.gold, PAL.goldDk, 0.25 * hash(b, 3));
};
const beadBump = (freq, amp = 0.0025) => (x, y, z) => amp * Math.sin(ang(x, z) * freq) * Math.sin(y * freq * 3.1);

/**
 * Posable figure. Height about 1.32 m to the top of the head when standing.
 */
export function human(o) {
  const sc = new Sculpt();
  const male = o.sex === 'm';
  const skin = o.skin ?? PAL.flesh;
  const g = o.garment ?? { type: 'sari', col: PAL.emerald, col2: PAL.gold };
  const gcol = g.col ?? (g.legCol ? g.legCol() : PAL.white), gcol2 = g.col2 ?? PAL.gold;
  const shW = male ? 0.18 : 0.15, hipW = 0.085;
  const legs = o.legs ?? 'stand';
  const seatH = o.seatH ?? 0.42;
  let hipY = 0.66, lean = 0;
  if (legs === 'lalita' || legs === 'chair') hipY = seatH + 0.085;
  if (legs === 'cross') hipY = seatH + 0.09;
  if (legs === 'kneel') hipY = 0.4;
  const sway = o.sway ?? 0; // tribhanga hip shift
  const hip = [sway, hipY, 0];
  const torsoH = 0.38;
  const chest = [sway * 0.3 + lean, hipY + torsoH * 0.72, 0.005];
  const neck = [lean, hipY + torsoH + 0.055, 0];
  const hc = [lean + (o.headX ?? 0), hipY + torsoH + 0.155, 0.012]; // head centre
  sc.hc = hc; sc.hip = hip;

  // ---- cloth paint -------------------------------------------------------------------------
  const hemY = legs === 'stand' ? 0.07 : 0;
  const cloth = (base, border, pat) => (x, y, z) => {
    let c = base;
    if (pat === 'dots') { const a = ang(x, z) * 7, b = y * 22; const fa = a - Math.round(a), fb = b - Math.round(b) + (Math.round(a) & 1 ? 0.5 : 0); const fb2 = fb - Math.round(fb); if (fa * fa + fb2 * fb2 < 0.035) c = border; }
    if (pat === 'stripe') { if (Math.abs((y * 16) % 1 - 0.5) < 0.12) c = mix(base, border, 0.8); }
    if (pat === 'check') { const a = ang(x, z) * 9, b = y * 28; if (Math.abs(a - Math.round(a)) < 0.1 || Math.abs(b - Math.round(b)) < 0.1) c = mix(base, border, 0.7); }
    return c;
  };
  const sariPaint = (x, y, z) => {
    if (legs === 'stand' && y < hemY + 0.075) return y < hemY + 0.022 || y > hemY + 0.055 ? gcol2 : mix(gcol2, PAL.red, 0.75);
    return cloth(gcol, gcol2, g.pattern ?? 'dots')(x, y, z);
  };
  // pressed pleats, deeper toward the hem, with slow diagonal drag folds across them
  const pleat = (x, y, z) => (0.0075 * Math.sin(x * 150 + Math.sin(y * 9) * 1.5) + 0.004 * Math.sin((x * 0.6 + y) * 38)) * smooth(0.02, 0.2, hipY - y + 0.25);

  // ---- torso ---------------------------------------------------------------------------------
  const topCol = o.top === 'coat' ? (o.topCol ?? PAL.purple) : o.top === 'blouse' ? (o.topCol ?? gcol2) : skin;
  const coatPaint = (x, y, z) => {
    if (z > 0 && Math.abs(x - hip[0] * 0.5) < 0.016) return PAL.gold; // placket
    return topCol;
  };
  const torsoCol = o.top === 'coat' ? coatPaint : (x, y, z) => (o.top === 'blouse' && y > hipY + torsoH * 0.52 ? topCol : skin);
  sc.ball(hip, [hipW + 0.07, 0.11, 0.105], { col: legs === 'stand' && g.type === 'sari' ? sariPaint : (g.type === 'coat' ? coatPaint : cloth(gcol, gcol2, g.pattern)) });
  sc.ball([hip[0] * 0.6, hipY + torsoH * 0.36, 0], [male ? 0.125 : 0.105, 0.13, 0.095], { col: torsoCol, k: 0.05 });
  sc.ball(chest, [shW - 0.02, 0.12, male ? 0.11 : 0.1], { col: torsoCol, k: 0.06 });
  if (!male) for (const s of [-1, 1]) sc.ball([chest[0] + s * 0.062, chest[1] - 0.012, 0.075], 0.058, { col: torsoCol, k: 0.03 });
  if (o.belly) sc.ball([hip[0] * 0.6, hipY + 0.13, 0.05], [0.15, 0.14, 0.14], { col: torsoCol, k: 0.05 });
  sc.limb(neck, [hc[0], hc[1] - 0.06, 0.005], 0.052, 0.048, { col: skin, k: 0.03 });

  // ---- head ----------------------------------------------------------------------------------
  const headI0 = sc.prims.length, headD0 = sc.decals.length;
  const hr = [0.098, 0.115, 0.104];
  sc.ball(hc, hr, { col: skin, k: 0.02 });
  sc.ball([hc[0], hc[1] - 0.055, hc[2] + 0.035], [0.07, 0.062, 0.07], { col: skin, k: 0.035 }); // jaw / cheeks
  sc.limb([hc[0], hc[1] + 0.012, hc[2] + 0.098], [hc[0], hc[1] - 0.026, hc[2] + 0.112], 0.011, 0.019, { col: skin, k: 0.018 }); // nose
  for (const s of [-1, 1]) {
    sc.ball([hc[0] + s * 0.098, hc[1] - 0.012, hc[2] - 0.006], [0.016, 0.034, 0.024], { col: skin, k: 0.008 }); // ear
    sc.ball([hc[0] + s * 0.103, hc[1] - 0.062, hc[2]], [0.02, 0.026, 0.02], { col: PAL.gold, bump: beadBump(60, 0.002) }); // earring
  }
  sc.ball([hc[0], hc[1] - 0.047, hc[2] + 0.094], [0.027, 0.011, 0.014], { col: PAL.lip, k: 0.01 }); // lips
  // hair cap (back and top)
  if (o.crown !== 'bald') sc.ball([hc[0], hc[1] + 0.022, hc[2] - 0.022], [0.104, 0.112, 0.104], { col: o.hairCol ?? PAL.hair, bump: (x, y, z) => 0.002 * Math.sin(ang(x - hc[0], z - hc[2]) * 40) });
  // painted face
  const fx = (x) => x - hc[0], fy = (y) => y - hc[1];
  const front = (z) => z > hc[2] + 0.045;
  const faceBs = [hc[0], hc[1], hc[2] + 0.06, 0.13];
  for (const s of [-1, 1]) {
    const ex = s * 0.039, ey = 0.006;
    sc.decal((x, y, z) => (front(z) && ((fx(x) - ex) / 0.024) ** 2 + ((fy(y) - ey) / 0.0115) ** 2 < 1 ? 1 : 0), PAL.eye, faceBs);
    sc.decal((x, y, z) => (front(z) && Math.hypot(fx(x) - ex * 0.94, fy(y) - ey) < 0.0082 ? 1 : 0), hex('#4a2c18'), faceBs);
    sc.decal((x, y, z) => (front(z) && Math.hypot(fx(x) - ex * 0.94, fy(y) - ey) < 0.0046 ? 1 : 0), PAL.black, faceBs);
    sc.decal((x, y, z) => (front(z) && Math.hypot(fx(x) - ex * 0.94 - 0.003, fy(y) - ey - 0.003) < 0.0016 ? 1 : 0), PAL.eye, faceBs);
    // soft shadow under the brow and along the nose, a blush on the cheek
    sc.decal((x, y, z) => (front(z) && ((fx(x) - ex) / 0.03) ** 2 + ((fy(y) - ey - 0.017) / 0.008) ** 2 < 1 ? 0.22 : 0), mix(skin, PAL.black, 0.6), faceBs);
    sc.decal((x, y, z) => (front(z) && ((fx(x) - s * 0.052) / 0.022) ** 2 + ((fy(y) + 0.03) / 0.016) ** 2 < 1 ? 0.25 : 0), mix(skin, PAL.red, 0.5), faceBs);
    // upper lid line and brow
    sc.decal((x, y, z) => { if (!front(z)) return 0; const u = (fx(x) - ex) / 0.027, v = fy(y) - ey - 0.0115 * Math.sqrt(Math.max(0, 1 - u * u)); return Math.abs(u) < 1.05 && v > -0.001 && v < 0.0045 ? 1 : 0; }, PAL.black, faceBs);
    sc.decal((x, y, z) => { if (!front(z)) return 0; const u = (fx(x) - ex) / 0.034, v = fy(y) - 0.034 - 0.009 * (1 - u * u); return Math.abs(u) < 1 && Math.abs(v) < (male ? 0.0052 : 0.0036) ? 1 : 0; }, PAL.black, faceBs);
  }
  if (o.tilak !== false) sc.decal((x, y, z) => (front(z) && Math.hypot(fx(x), (fy(y) - 0.05) * (male ? 0.55 : 1)) < 0.0075 ? 1 : 0), male ? PAL.white : PAL.red, faceBs);
  if (o.moustache) {
    for (const s of [-1, 1]) {
      sc.limb([hc[0] + s * 0.006, hc[1] - 0.034, hc[2] + 0.1], [hc[0] + s * 0.05, hc[1] - 0.046, hc[2] + 0.085], 0.012, 0.007, { col: PAL.black, k: 0.004, bias: 0.004 });
      sc.limb([hc[0] + s * 0.05, hc[1] - 0.046, hc[2] + 0.085], [hc[0] + s * 0.068, hc[1] - 0.028, hc[2] + 0.07], 0.007, 0.003, { col: PAL.black, k: 0.004, bias: 0.004 });
    }
  }
  if (o.beard) sc.ball([hc[0], hc[1] - 0.095, hc[2] + 0.05], [0.06, 0.05, 0.05], { col: o.beard, k: 0.02 });

  // ---- crown / headgear ----------------------------------------------------------------------
  const top = [hc[0], hc[1] + 0.085, hc[2] - 0.005];
  if (o.crown === 'kirita') {
    sc.ring([hc[0], hc[1] + 0.06, hc[2]], [1, 0, 0], [0, 0, 1], 0.094, 0.02, { col: jewel, bump: beadBump(50) });
    sc.limb(top, along(top, [0, 1, 0], 0.2), 0.092, 0.05, { col: jewel, bump: beadBump(34, 0.004) });
    for (let i = 0; i < 3; i++) sc.ring(along(top, [0, 1, 0], 0.05 + i * 0.065), [1, 0, 0], [0, 0, 1], 0.086 - i * 0.014, 0.014, { col: PAL.gold, bump: beadBump(60) });
    sc.ball(along(top, [0, 1, 0], 0.235), [0.04, 0.035, 0.04], { col: PAL.gold });
    sc.limb(along(top, [0, 1, 0], 0.25), along(top, [0, 1, 0], 0.32), 0.022, 0.005, { col: PAL.gold });
    // fan-shaped crest plate at the front
    sc.ball([hc[0], hc[1] + 0.125, hc[2] + 0.08], [0.05, 0.062, 0.014], { col: (x, y, z) => (Math.hypot(x - hc[0], y - hc[1] - 0.125) < 0.016 ? PAL.red : PAL.gold), k: 0.01 });
  } else if (o.crown === 'karanda') {
    sc.ring([hc[0], hc[1] + 0.06, hc[2]], [1, 0, 0], [0, 0, 1], 0.093, 0.018, { col: jewel, bump: beadBump(50) });
    let y = 0.03, r = 0.085;
    for (let i = 0; i < 5; i++) { sc.ball(along(top, [0, 1, 0], y), [r, r * 0.5, r], { col: i % 2 ? PAL.gold : jewel, k: 0.006, bump: beadBump(40, 0.003) }); y += r * 0.62; r *= 0.76; }
    sc.limb(along(top, [0, 1, 0], y - 0.01), along(top, [0, 1, 0], y + 0.045), 0.016, 0.004, { col: PAL.gold });
    sc.ball([hc[0], hc[1] + 0.115, hc[2] + 0.082], [0.036, 0.046, 0.012], { col: (x, y2) => (Math.hypot(x - hc[0], y2 - hc[1] - 0.115) < 0.012 ? PAL.emerald : PAL.gold), k: 0.01 });
  } else if (o.crown === 'turban') {
    const tc = o.crownCol ?? PAL.scarlet, tc2 = o.crownCol2 ?? PAL.gold;
    const wrap = (x, y, z) => (Math.abs(((y - hc[1]) * 26 + Math.sin(ang(x - hc[0], z - hc[2])) * 1.3) % 1 - 0.5) < 0.09 ? mix(tc, tc2, 0.85) : tc);
    sc.ball([hc[0], hc[1] + 0.085, hc[2] - 0.008], [0.128, 0.078, 0.128], { col: wrap, bump: (x, y, z) => 0.004 * Math.sin((y - hc[1]) * 160 + Math.sin(ang(x - hc[0], z - hc[2])) * 8) });
    sc.ball([hc[0], hc[1] + 0.135, hc[2] - 0.01], [0.09, 0.055, 0.09], { col: wrap, k: 0.03 });
    sc.ball([hc[0] + 0.03, hc[1] + 0.125, hc[2] + 0.105], [0.022, 0.03, 0.014], { col: tc2 });
  } else if (o.crown === 'bun') {
    sc.ball([hc[0], hc[1] + 0.13, hc[2] - 0.03], [0.062, 0.058, 0.062], { col: PAL.hair, k: 0.02 });
    sc.ring([hc[0], hc[1] + 0.1, hc[2] - 0.025], [1, 0, 0], [0, 0, 1], 0.062, 0.014, { col: PAL.white, bump: beadBump(70, 0.003) });
    sc.ring([hc[0], hc[1] + 0.062, hc[2]], [1, 0, 0], [0, 0, 1], 0.095, 0.008, { col: PAL.gold });
    sc.ball([hc[0], hc[1] + 0.085, hc[2] + 0.088], 0.014, { col: PAL.gold });
  } else if (o.crown === 'cap') { // pillbox cap of the uniformed attendants
    const tc = o.crownCol ?? PAL.scarlet;
    sc.limb([hc[0], hc[1] + 0.07, hc[2] - 0.005], [hc[0], hc[1] + 0.15, hc[2] - 0.005], 0.1, 0.092, { col: (x, y) => (y < hc[1] + 0.085 ? PAL.gold : tc) });
  }

  sc.scaleSince(headI0, headD0, [hc[0], hc[1] - 0.115, hc[2]], o.headScale ?? 0.82);
  // ---- jewellery -----------------------------------------------------------------------------
  const neckRing = (y, R, r, col = PAL.gold) => sc.ring([neck[0], y, 0.012], [1, 0, 0], [0, -0.42, 0.9], R, r, { col, bump: beadBump(70, 0.0025), bias: 0.004 });
  if (o.jewels !== 0) {
    neckRing(neck[1] - 0.034, 0.07, 0.0095);
    if ((o.jewels ?? 2) >= 2) { neckRing(neck[1] - 0.058, 0.105, 0.011, jewel); sc.ball([neck[0], neck[1] - 0.15, 0.1 + (male ? 0.012 : 0.005)], [0.022, 0.028, 0.012], { col: PAL.red, bias: 0.004 }); }
    if (o.top !== 'coat') sc.ring([hip[0] * 0.8, hipY + 0.085, 0], [1, 0, 0], [0, 0, 1], male ? 0.12 : 0.11, 0.019, { col: jewel, bump: beadBump(60), bias: 0.004 }); // waist belt
  }
  if (o.top === 'coat') { // sash belt and buttons
    sc.ring([hip[0] * 0.8, hipY + 0.1, 0], [1, 0, 0], [0, 0, 1], 0.124, 0.02, { col: PAL.gold, bias: 0.004 });
    sc.decal((x, y, z) => (z > 0.05 && Math.abs(x - hip[0] * 0.5) < 0.008 && y > hipY + 0.12 && y < neck[1] - 0.03 && ((y * 22) % 1) < 0.3 ? 1 : 0), PAL.goldDk);
  }
  // long chain of beads to the waist and a jewelled girdle clasp with two hanging tassels
  if ((o.jewels ?? 2) >= 2 && o.top !== 'coat') {
    sc.ring([neck[0], neck[1] - 0.17, 0.03], [1, 0, 0], [0, -0.3, 0.95], 0.115, 0.0065, { arc: [-0.2, Math.PI + 0.2], col: PAL.gold, bias: 0.004, bump: beadBump(120, 0.002) });
    if (legs === 'stand') for (const sdx of [-1, 1]) { sc.limb([hip[0] * 0.8 + sdx * 0.028, hipY + 0.07, 0.115], [hip[0] * 0.6 + sdx * 0.05, hipY - 0.16, 0.13], 0.012, 0.016, { col: jewel, bias: 0.004 }); sc.ball([hip[0] * 0.6 + sdx * 0.05, hipY - 0.18, 0.13], [0.02, 0.03, 0.016], { col: PAL.red, bias: 0.004 }); }
  }
  if (o.thread) sc.ring([chest[0] - 0.02, chest[1] - 0.06, 0.0], [0.82, 0.57, 0], [0, 0, 1], 0.155, 0.007, { col: PAL.white, bias: 0.003 });
  if (o.garland) sc.ring([neck[0], neck[1] - 0.14, 0.02], [1, 0, 0], [0, -0.25, 0.97], 0.13, 0.024, { arc: [-0.4, Math.PI + 0.4], col: (x, y, z) => (Math.sin(ang(x, y - neck[1] + 0.14) * 14) > 0 ? o.garland : PAL.yellow), bump: beadBump(90, 0.004), bias: 0.004 });

  // ---- arms ----------------------------------------------------------------------------------
  const hands = [];
  const sleeve = o.top === 'coat' ? 1 : o.top === 'blouse' ? 0.45 : 0;
  for (const a of o.arms ?? []) {
    const s = a.side;
    const sh = [chest[0] + s * shW, hipY + torsoH - 0.012 - (a.low ? 0.035 : 0), a.low ? -0.02 : 0];
    const d1 = dir(a.up[0], a.up[1], s), d2 = a.foreV ? V.norm(a.foreV) : dir(a.fore[0], a.fore[1], s);
    const el = along(sh, d1, 0.2), wr = along(el, d2, 0.19), hd = along(wr, d2, 0.045);
    const upCol = sleeve >= 1 ? topCol : sleeve > 0 ? (x, y, z) => (V.dot(V.sub([x, y, z], sh), d1) < 0.11 ? topCol : skin) : skin;
    sc.ball(sh, male ? 0.062 : 0.052, { col: upCol, k: 0.03 });
    sc.limb(sh, el, male ? 0.052 : 0.044, 0.04, { col: upCol, k: 0.02 });
    sc.limb(el, wr, 0.04, 0.03, { col: sleeve >= 1 ? topCol : skin, k: 0.015 });
    if (o.jewels !== 0) { // bangles at the wrist, an armlet above the elbow
      const pu = perp(d2), pv = V.cross(d2, pu); for (const t of [0.012, 0.03]) sc.ring(along(wr, d2, -t), pu, pv, 0.034, 0.0075, { col: PAL.gold, bias: 0.003 });
      if (sleeve < 1) { const qu = perp(d1), qv = V.cross(d1, qu); sc.ring(along(sh, d1, 0.13), qu, qv, 0.047, 0.009, { col: jewel, bias: 0.003, bump: beadBump(50, 0.002) }); }
    }
    // hand: palm + finger block
    const palmN = a.palm === 'fwd' ? [0, 0, 1] : V.norm(V.cross(d2, [0, 0.3, 1]));
    sc.ball(hd, [0.034, 0.042, 0.022], { col: skin, k: 0.012, rot: basis(d2, palmN) });
    if (a.palm === 'fwd') sc.ball(along(hd, d2, 0.045), [0.03, 0.04, 0.014], { col: skin, k: 0.012, rot: basis(d2, palmN) });
    if (o.jewels !== 0 && sleeve < 1) {
      sc.ring(along(sh, d1, 0.1), perp(d1), V.cross(d1, perp(d1)), 0.05, 0.012, { col: jewel, bias: 0.004 });
      sc.ring(along(el, d2, 0.15), perp(d2), V.cross(d2, perp(d2)), 0.036, 0.011, { col: PAL.gold, bump: beadBump(80, 0.002), bias: 0.004 });
    } else if (sleeve >= 1) sc.ring(along(el, d2, 0.16), perp(d2), V.cross(d2, perp(d2)), 0.036, 0.01, { col: PAL.gold, bias: 0.004 });
    hands.push({ p: hd, d: d2, side: s, hold: a.hold });
  }
  sc.hands = hands;

  // ---- legs and lower garment ----------------------------------------------------------------
  const legCol = g.type === 'coat' ? (g.legCol ?? PAL.pink) : g.type === 'loin' ? skin : cloth(gcol, gcol2, g.pattern);
  const leg = (s, d1, d2, footD) => {
    const h0 = [hip[0] + s * hipW, hipY - 0.02, 0];
    const kn = along(h0, d1, 0.31), an = along(kn, d2, 0.3);
    const dh = g.type === 'dhoti' ? 0.012 : 0;
    const shinCol = g.type === 'coat' ? (x, y, z) => { const t = V.dot(V.sub([x, y, z], kn), d2); return t > 0.13 ? (Math.floor(t * 55) % 2 ? PAL.gold : (g.sockCol ?? PAL.purple)) : legCol(x, y, z); } : g.type === 'dhoti' ? (x, y, z) => (V.dot(V.sub([x, y, z], kn), d2) > 0.2 ? skin : (V.dot(V.sub([x, y, z], kn), d2) > 0.17 ? gcol2 : legCol(x, y, z))) : (g.type === 'loin' ? skin : legCol);
    sc.limb(h0, kn, 0.082 + dh, 0.062 + dh, { col: typeof legCol === 'function' ? legCol : () => legCol, k: 0.04, bump: g.type === 'dhoti' ? (x, y, z) => 0.003 * Math.sin(V.dot([x, y, z], d1) * 140) : null });
    sc.limb(kn, an, 0.058 + dh * 0.6, 0.04, { col: shinCol, k: 0.025 });
    const fd = footD ?? [s * 0.12, 0, 1];
    const ft = along(an, V.norm([fd[0], -0.25, fd[2]]), 0.06);
    sc.ball([ft[0], ft[1] - 0.012, ft[2]], [0.04, 0.03, 0.082], { col: skin, k: 0.02, rot: basis([0, 1, 0], V.norm([fd[0], 0, fd[2]])) });
    if (o.jewels !== 0 && g.type !== 'coat') sc.ring(along(kn, d2, 0.27), perp(d2), V.cross(d2, perp(d2)), 0.044, 0.011, { col: PAL.gold, bias: 0.004 });
    return { kn, an };
  };
  if (legs === 'stand') {
    const bend = o.kneeBend ?? 0;
    const L = leg(-1, dir(3 + bend, 4, -1), dir(-bend * 0.8, 2, -1));
    const R = leg(1, dir(2, 5, 1), dir(0, 2, 1));
    if (g.type === 'sari' || g.type === 'skirt') {
      // wrapped skirt: a flattened cone from the hips to the hem with pressed pleats at the front
      const a = [hip[0], hipY - 0.02, 0], b = [hip[0] * 0.3, hemY + 0.04, 0.005];
      const flat = 0.72;
      sc.add((x, y, z) => { const t = Math.max(0, Math.min(1, (a[1] - y) / (a[1] - b[1]))); const cx = a[0] + (b[0] - a[0]) * t; const r = 0.15 + 0.035 * t; const q = Math.hypot(x - cx, z / flat) - r; const cap = Math.max(b[1] - y, y - a[1]); return Math.max(q * flat, cap - 0.0); },
        [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, (a[1] - b[1]) / 2 + 0.2], { col: sariPaint, k: 0.03, bump: pleat });
      // centre pleat fan
      sc.box([hip[0] * 0.5, (hipY + hemY) / 2 - 0.02, 0.118], [0.04, (hipY - hemY) / 2 - 0.04, 0.02], 0.015, { col: (x, y, z) => (y < hemY + 0.075 ? gcol2 : mix(gcol, gcol2, Math.abs(Math.sin(x * 260)) > 0.82 ? 0.6 : 0)), k: 0.012, bump: (x) => 0.004 * Math.sin(x * 260) });
    }
    if (g.type === 'dhoti') sc.box([hip[0] * 0.5, hipY - 0.2, 0.085], [0.045, 0.19, 0.018], 0.015, { col: (x, y) => (y < hipY - 0.35 ? gcol2 : gcol), k: 0.02, bump: (x) => 0.004 * Math.sin(x * 240) });
    if (g.type === 'coat') { // skirt of the long coat, to mid-thigh
      sc.add((x, y, z) => { const t = Math.max(0, Math.min(1, (hipY + 0.08 - y) / 0.3)); const r = 0.125 + 0.045 * t; return Math.max((Math.hypot(x - hip[0], z / 0.8) - r) * 0.8, hipY - 0.2 - y, y - hipY - 0.08); }, [hip[0], hipY - 0.06, 0, 0.24], { col: (x, y, z) => (y < hipY - 0.17 ? PAL.gold : coatPaint(x, y, z)), k: 0.02 });
    }
    void L; void R;
  } else if (legs === 'lalita') {
    // one leg pendant, the other folded flat on the seat (side `o.pendant`, default figure's right)
    const ps = o.pendant ?? -1;
    leg(ps, dir(84, 12, ps), dir(4, 0, ps));
    leg(-ps, dir(86, 52, -ps), [ps * 0.93, -0.08, -0.36], [ps, 0, 0.3]);
    sc.ball([hip[0], hipY - 0.03, 0.12], [0.16, 0.06, 0.13], { col: cloth(gcol, gcol2, g.pattern), k: 0.04 });
    sc.box([hip[0] + ps * 0.02, hipY - 0.15, 0.26], [0.05, 0.12, 0.016], 0.012, { col: (x, y) => (y < hipY - 0.22 ? gcol2 : gcol), k: 0.02, bump: (x) => 0.004 * Math.sin(x * 240) });
  } else if (legs === 'chair') {
    for (const s of [-1, 1]) leg(s, dir(82, 24, s), dir(3, -4, s));
    sc.ball([hip[0], hipY - 0.03, 0.12], [0.17, 0.06, 0.13], { col: cloth(gcol, gcol2, g.pattern), k: 0.04 });
    sc.box([hip[0], hipY - 0.16, 0.27], [0.05, 0.13, 0.016], 0.012, { col: (x, y) => (y < hipY - 0.24 ? gcol2 : gcol), k: 0.02, bump: (x) => 0.004 * Math.sin(x * 240) });
  } else if (legs === 'cross') {
    for (const s of [-1, 1]) leg(s, dir(88, 58, s), [-s * 0.95, -0.02, -0.3], [-s, 0, 0.2]);
    sc.ball([hip[0], hipY - 0.03, 0.12], [0.2, 0.065, 0.15], { col: cloth(gcol, gcol2, g.pattern), k: 0.04 });
  } else if (legs === 'kneel') {
    // one knee on the ground, the other raised (side `o.pendant` raised)
    const ps = o.pendant ?? 1;
    leg(ps, dir(95, 18, ps), dir(-8, 0, ps));
    leg(-ps, dir(35, 22, -ps), [0, -0.12, -0.99], [0, -1, -0.2]);
  }
  // sari drape over the left shoulder
  if (g.type === 'sari') {
    const s = o.pallu ?? 1;
    const p0 = [chest[0] + s * (shW - 0.03), hipY + torsoH - 0.005, 0.01], p1 = [hip[0] - s * 0.1, hipY + 0.1, 0.085];
    const q0 = [p0[0], p0[1], 0.055], q1 = [p1[0], p1[1], 0.07];
    const bx = q1[0] - q0[0], by = q1[1] - q0[1], bl = Math.hypot(bx, by);
    sc.limb(q0, q1, 0.056, 0.05, { col: (x, y, z) => { const off = ((x - q0[0]) * by - (y - q0[1]) * bx) / bl; return Math.abs(off) > 0.034 ? gcol2 : cloth(gcol, gcol2, g.pattern ?? 'dots')(x, y, z); }, k: 0.012, bias: 0.006, bump: (x, y) => 0.003 * Math.sin((x * by - y * bx) / bl * 320) });
    // fall of the pallu behind the shoulder
    sc.box([p0[0] + s * 0.012, p0[1] - 0.2, -0.085], [0.06, 0.24, 0.02], 0.015, { col: (x, y) => (y < p0[1] - 0.38 ? gcol2 : gcol), k: 0.02 });
  }
  if (o.sash) sc.ring([chest[0], chest[1] - 0.05, 0], [0.8, 0.6, 0], [0, 0, 1], 0.16, 0.022, { col: o.sash, bias: 0.003, bump: (x, y) => 0.003 * Math.sin((x + y) * 180) });

  // ---- seat ----------------------------------------------------------------------------------
  if (o.seat) {
    const sy = seatH;
    if (o.seat === 'lotus') {
      const petal = (x, y, z) => { const a = ang(x - hip[0], z) * 7; return 0.012 * Math.abs(Math.sin(a)) * smooth(0, 0.06, y) ; };
      sc.ball([hip[0], sy - 0.08, 0.04], [0.3, 0.1, 0.24], { col: (x, y, z) => (y > sy - 0.06 ? mix(PAL.pink, PAL.white, 0.25 + 0.3 * Math.abs(Math.sin(ang(x - hip[0], z) * 7))) : PAL.magenta), bump: petal });
      sc.ball([hip[0], sy - 0.2, 0.04], [0.34, 0.07, 0.27], { col: (x, y, z) => (Math.sin(ang(x - hip[0], z) * 9) > 0 ? PAL.emerald : PAL.sky), bump: petal, k: 0.01 });
      if (sy > 0.34) sc.box([hip[0], (sy - 0.26) / 2, 0.03], [0.27, (sy - 0.26) / 2 + 0.01, 0.21], 0.02, { col: (x, y) => (Math.floor(y * 14) % 2 ? o.seatCol ?? PAL.royal : PAL.gold) });
    } else {
      sc.box([hip[0], sy / 2 - 0.02, -0.02], [0.24, sy / 2, 0.2], 0.02, { col: (x, y, z) => (y > sy - 0.07 ? PAL.gold : (Math.floor((x + 5) * 9) % 2 ? o.seatCol ?? PAL.scarlet : mix(o.seatCol ?? PAL.scarlet, PAL.black, 0.25))) });
      if (o.seat === 'throne') sc.box([hip[0], sy + 0.26, -0.2], [0.26, 0.34, 0.035], 0.03, { col: (x, y, z) => (Math.abs(x - hip[0]) > 0.21 || y > sy + 0.52 ? PAL.gold : o.seatCol ?? PAL.scarlet) });
    }
  }
  return sc;
}

function perp(d) { const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; return V.norm(V.cross(d, a)); }
/** rotation whose rows are local axes: y along `up`, z along `fwd` (orthogonalised) */
function basis(up, fwd) { const y = V.norm(up); let z = V.sub(fwd, V.mul(y, V.dot(fwd, y))); if (V.len(z) < 1e-4) z = perp(y); z = V.norm(z); const x = V.cross(y, z); return [x, y, z]; }

// ---- attributes ------------------------------------------------------------------------------
/** long mace resting on the ground, grip at the hand */
export function mace(sc, hand, o = {}) {
  const x = hand.p[0] + (o.dx ?? 0), z = hand.p[2] + 0.02;
  const top = hand.p[1] + 0.07, y0 = o.ground ?? 0;
  sc.limb([x, y0 + 0.2, z], [x, top, z], 0.019, 0.016, { col: (px, py) => (Math.floor(py * 30) % 4 === 0 ? PAL.goldDk : PAL.gold) });
  sc.ball([x, top + 0.02, z], [0.03, 0.035, 0.03], { col: PAL.gold });
  sc.ball([x, y0 + 0.125, z], [0.078, 0.095, 0.078], { col: (px, py, pz) => (Math.sin(ang(px - x, pz - z) * 6) > 0.2 ? (o.col ?? PAL.magenta) : PAL.gold), bump: (px, py, pz) => 0.006 * Math.sin(ang(px - x, pz - z) * 12) });
  sc.ball([x, y0 + 0.02, z], [0.045, 0.03, 0.045], { col: PAL.gold, k: 0.01 });
  sc.ball([x, y0 + 0.235, z], [0.04, 0.025, 0.04], { col: PAL.gold, k: 0.01 });
}
export function lotus(sc, hand, col = PAL.pink) {
  const p = along(hand.p, [0, 1, 0], 0.075);
  sc.limb(hand.p, p, 0.01, 0.01, { col: PAL.emerald });
  sc.ball(along(p, [0, 1, 0], 0.03), [0.04, 0.05, 0.04], { col: (x, y, z) => mix(col, PAL.white, 0.35 * Math.abs(Math.sin(ang(x - p[0], z - p[2]) * 4))), bump: (x, y, z) => 0.005 * Math.sin(ang(x - p[0], z - p[2]) * 8) });
}
export function staff(sc, hand, len = 1.2, col = PAL.goldDk, tilt = [0, 1, 0]) {
  const t = V.norm(tilt);
  sc.limb(along(hand.p, t, -len * 0.6), along(hand.p, t, len * 0.4), 0.017, 0.015, { col });
}
export function sword(sc, hand, d = [0.2, 1, 0.1], len = 0.5) {
  const t = V.norm(d);
  sc.limb(hand.p, along(hand.p, t, len), 0.02, 0.012, { col: PAL.silver });
  sc.limb(along(hand.p, t, -0.07), hand.p, 0.02, 0.02, { col: PAL.gold });
  sc.ball(hand.p, [0.045, 0.014, 0.03], { col: PAL.gold, rot: basis(t, [0, 0, 1]) });
}
export function disc(sc, hand, kind = 'chakra') {
  const p = along(hand.p, [0, 1, 0], 0.075);
  if (kind === 'chakra') { sc.ring(p, [1, 0, 0], [0, 1, 0], 0.045, 0.013, { col: PAL.gold }); sc.ball(p, [0.02, 0.02, 0.012], { col: PAL.red }); }
  else { sc.ball(p, [0.035, 0.05, 0.03], { col: PAL.white, bump: (x, y) => 0.003 * Math.sin(y * 300) }); sc.limb(p, along(p, [0, 1, 0], 0.07), 0.02, 0.004, { col: PAL.white }); }
}
export function parasol(sc, hand, col = PAL.scarlet, col2 = PAL.royal) {
  const top = along(hand.p, [0, 1, 0], 0.62);
  sc.limb(along(hand.p, [0, 1, 0], -0.1), top, 0.014, 0.014, { col: PAL.gold });
  sc.ball(along(top, [0, 1, 0], -0.03), [0.24, 0.075, 0.24], { col: (x, y, z) => (y < top[1] - 0.075 ? PAL.gold : (Math.floor((ang(x - top[0], z - top[2]) / Math.PI + 1) * 6) % 2 ? col : col2)) });
  sc.ball(along(top, [0, 1, 0], 0.05), 0.025, { col: PAL.gold });
}

// ---- Ganesha ---------------------------------------------------------------------------------
export function ganesha(skin = PAL.rose, dh = PAL.yellow) {
  const sc = human({ sex: 'm', skin, legs: 'lalita', seat: 'lotus', seatH: 0.3, belly: true, crown: 'kirita', tilak: false, garment: { type: 'dhoti', col: dh, col2: PAL.red },
    arms: [{ side: -1, up: [25, 30], fore: [150, 10], palm: 'fwd' }, { side: 1, up: [20, 30], fore: [100, -10] }, { side: -1, up: [-10, 62], fore: [175, 20], low: true }, { side: 1, up: [-10, 62], fore: [175, 20], low: true }] });
  const hc = sc.hc;
  // elephant head over the human one: broad skull, fan ears, trunk curling to the figure's left, tusks
  sc.ball([hc[0], hc[1] + 0.005, hc[2] + 0.02], [0.125, 0.125, 0.12], { col: skin, k: 0.02 });
  for (const s of [-1, 1]) {
    sc.ball([hc[0] + s * 0.165, hc[1] - 0.005, hc[2] - 0.01], [0.085, 0.115, 0.022], { col: (x, y, z) => (Math.hypot(x - hc[0] - s * 0.165, y - hc[1]) > 0.075 ? mix(skin, PAL.red, 0.35) : skin), k: 0.02, rot: basis([0, 1, 0], [s * 0.35, 0, 1]) });
    sc.limb([hc[0] + s * 0.05, hc[1] - 0.07, hc[2] + 0.1], [hc[0] + s * 0.075, hc[1] - 0.12, hc[2] + 0.16], 0.014, 0.006, { col: PAL.white });
    sc.decal((x, y, z) => (z > hc[2] + 0.07 && ((x - hc[0] - s * 0.052) / 0.02) ** 2 + ((y - hc[1] - 0.012) / 0.009) ** 2 < 1 ? 1 : 0), PAL.black);
  }
  const tr = [[0, -0.03, 0.125], [0, -0.13, 0.16], [0.03, -0.22, 0.17], [0.075, -0.27, 0.155], [0.1, -0.24, 0.14]];
  for (let i = 0; i < tr.length - 1; i++) sc.limb(V.add(hc, tr[i]), V.add(hc, tr[i + 1]), 0.05 - i * 0.008, 0.042 - i * 0.008, { col: skin, k: 0.02, bump: (x, y) => 0.002 * Math.sin(y * 240) });
  return sc;
}

// ---- kirtimukha scroll ornament (the crest between the tiers) -----------------------------------
/** Monster face over a horseshoe of banded scrolls with side volutes; about 1.0 m wide, 0.8 m tall, back at z = 0. */
export function kirtimukha(c = {}) {
  const sc = new Sculpt();
  const face = c.face ?? PAL.emerald, b1 = c.b1 ?? PAL.pink, b2 = c.b2 ?? PAL.sky, b3 = c.b3 ?? PAL.gold, vol = c.vol ?? PAL.teal;
  const X = [1, 0, 0], Y = [0, 1, 0];
  sc.box([0, 0.3, 0.015], [0.3, 0.26, 0.015], 0.01, { col: PAL.maroon });
  // horseshoe arch bands
  const cy = 0.3;
  sc.ring([0, cy, 0.05], X, Y, 0.27, 0.05, { arc: [-0.55, Math.PI + 0.55], col: (x, y, z) => (Math.sin(Math.atan2(y - cy, x) * 22) > 0.2 ? b3 : mix(b3, PAL.white, 0.55)), bump: (x, y) => 0.008 * Math.sin(Math.atan2(y - cy, x) * 22) });
  sc.ring([0, cy, 0.075], X, Y, 0.19, 0.045, { arc: [-0.6, Math.PI + 0.6], col: b1, k: 0.01, bump: (x, y) => 0.004 * Math.sin(Math.atan2(y - cy, x) * 30) });
  sc.ring([0, cy, 0.09], X, Y, 0.115, 0.04, { arc: [-0.7, Math.PI + 0.7], col: b2, k: 0.01 });
  // lotus-bud pendant in the opening
  sc.ball([0, cy - 0.02, 0.07], [0.045, 0.075, 0.035], { col: (x, y) => (y > cy ? b3 : PAL.white) });
  sc.limb([0, cy - 0.1, 0.07], [0, cy - 0.21, 0.07], 0.028, 0.012, { col: b3 });
  // side volutes: outward curls at the feet of the arch, and upper leaf curls
  for (const s of [-1, 1]) {
    sc.ring([s * 0.36, 0.12, 0.06], [s, 0, 0], Y, 0.1, 0.045, { arc: [-2.6, 1.5], r1: 0.02, col: vol, bump: (x, y) => 0.004 * Math.sin((x + y) * 120) });
    sc.ball([s * 0.36, 0.12, 0.075], 0.05, { col: b1 });
    sc.ring([s * 0.4, 0.36, 0.05], [s, 0, 0], Y, 0.075, 0.035, { arc: [-1.9, 1.7], r1: 0.014, col: b1 });
    sc.ball([s * 0.41, 0.36, 0.06], 0.034, { col: b3 });
    sc.ring([s * 0.3, 0.55, 0.045], [s, 0, 0], Y, 0.06, 0.03, { arc: [-1.2, 2.2], r1: 0.01, col: vol });
    sc.limb([s * 0.2, 0.02, 0.05], [s * 0.5, 0.02, 0.05], 0.035, 0.03, { col: b3, bump: (x) => 0.006 * Math.sin(x * 90) });
  }
  sc.limb([-0.2, 0.02, 0.055], [0.2, 0.02, 0.055], 0.04, 0.04, { col: b2, bump: (x) => 0.006 * Math.sin(x * 90) });
  // face: brow, bulging eyes, snout, open jaw with fangs, horns and a flame crest
  const fc = [0, 0.64, 0.1];
  const faceI0 = sc.prims.length, faceD0 = sc.decals.length;
  sc.ball(fc, [0.13, 0.11, 0.1], { col: face });
  sc.ball([0, fc[1] + 0.055, 0.15], [0.12, 0.04, 0.05], { col: mix(face, PAL.black, 0.2), k: 0.02 });
  sc.ball([0, fc[1] - 0.03, 0.18], [0.055, 0.05, 0.05], { col: face, k: 0.02 });
  sc.ball([0, fc[1] - 0.1, 0.13], [0.1, 0.04, 0.06], { col: PAL.red, k: 0.01 });
  for (const s of [-1, 1]) {
    sc.ball([s * 0.062, fc[1] + 0.012, 0.175], 0.036, { col: (x, y, z) => (Math.hypot(x - s * 0.062, y - fc[1] - 0.012) < 0.014 ? PAL.black : PAL.eye) });
    sc.limb([s * 0.05, fc[1] - 0.075, 0.19], [s * 0.055, fc[1] - 0.14, 0.2], 0.016, 0.005, { col: PAL.white });
    sc.limb([s * 0.1, fc[1] + 0.07, 0.1], [s * 0.2, fc[1] + 0.17, 0.08], 0.03, 0.008, { col: b1 });
    sc.ball([s * 0.15, fc[1] - 0.02, 0.1], [0.045, 0.06, 0.03], { col: b3, k: 0.01 });
  }
  sc.scaleSince(faceI0, faceD0, [0, 0.56, 0.08], 0.6);
  // feathered rim: a row of leaf tips fanned round the outer band, and a beaded inner border
  for (let i = 0; i <= 14; i++) { const a = -0.45 + (i / 14) * (Math.PI + 0.9), cx = Math.cos(a), sy = Math.sin(a); sc.limb([cx * 0.3, cy + sy * 0.3, 0.05], [cx * 0.4, cy + sy * 0.4, 0.035], 0.034, 0.012, { col: i % 2 ? vol : b2, k: 0.008 }); }
  for (let i = 0; i <= 10; i++) { const a = -0.3 + (i / 10) * (Math.PI + 0.6); sc.ball([Math.cos(a) * 0.15, cy + Math.sin(a) * 0.15, 0.1], 0.016, { col: PAL.gold }); }
  // cusps inside the opening: three small lobes hanging from the inner band
  for (const [lx, ly] of [[-0.075, 0.07], [0, 0.1], [0.075, 0.07]]) sc.ring([lx, cy + ly, 0.095], X, Y, 0.035, 0.014, { arc: [Math.PI, 2 * Math.PI], col: PAL.gold });
  // ogee point and leaf finial over the face; outer scroll leaves stepping down to the volutes
  sc.limb([0, 0.7, 0.07], [0, 0.82, 0.06], 0.035, 0.008, { col: b3 });
  for (const s of [-1, 1]) {
    sc.limb([s * 0.24, 0.5, 0.05], [s * 0.07, 0.66, 0.06], 0.045, 0.03, { col: b1, k: 0.02 });
    sc.ring([s * 0.5, 0.2, 0.045], [s, 0, 0], [0, 1, 0], 0.085, 0.04, { arc: [-2.4, 1.6], r1: 0.016, col: b2, bump: (x, y) => 0.004 * Math.sin((x + y) * 120) });
    sc.ball([s * 0.5, 0.2, 0.06], 0.04, { col: b3 });
    sc.limb([s * 0.45, 0.33, 0.045], [s * 0.3, 0.47, 0.05], 0.04, 0.03, { col: vol, k: 0.02 });
  }
  return sc;
}

// ---- Nandi (recumbent bull on the boundary wall) ---------------------------------------------------
/** White bull lying along +z (head at +z, turned slightly to +x), on a low plinth; about 1.9 m long, 1.3 m to the horn tips. */
export function nandi(c = {}) {
  const sc = new Sculpt();
  const W = c.body ?? hex('#eef1f2'), shade = hex('#cfd8de');
  const body = (x, y, z) => mix(W, shade, 0.5 * smooth(0.45, 0.1, y) + 0.12 * hash(Math.round(x * 30), Math.round(z * 30)));
  sc.ball([0, 0.42, -0.1], [0.36, 0.33, 0.72], { col: body });
  sc.ball([0, 0.5, -0.55], [0.34, 0.33, 0.36], { col: body, k: 0.1 }); // haunches
  sc.ball([0, 0.56, 0.32], [0.33, 0.36, 0.36], { col: body, k: 0.1 }); // shoulders
  sc.ball([0, 0.86, 0.2], [0.17, 0.17, 0.24], { col: body, k: 0.12 }); // hump
  sc.limb([0, 0.62, 0.55], [0.05, 0.98, 0.86], 0.24, 0.16, { col: body, k: 0.1 }); // neck
  sc.ball([0.03, 0.42, 0.72], [0.1, 0.22, 0.16], { col: body, k: 0.08, bump: (x, y) => 0.006 * Math.sin(y * 60) }); // dewlap
  // head
  const hd = [0.06, 1.02, 0.98];
  sc.ball(hd, [0.15, 0.16, 0.2], { col: body, k: 0.06 });
  sc.limb([0.065, 0.96, 1.08], [0.075, 0.84, 1.26], 0.125, 0.098, { col: (x, y, z) => (z > 1.27 ? hex('#3a3436') : body(x, y, z)), k: 0.05 });
  sc.ball([0.075, 0.8, 1.3], [0.085, 0.06, 0.06], { col: hex('#4a4044'), k: 0.03 });
  for (const s of [-1, 1]) {
    sc.limb([hd[0] + s * 0.11, hd[1] + 0.12, hd[2] - 0.04], [hd[0] + s * 0.17, hd[1] + 0.3, hd[2] - 0.02], 0.04, 0.012, { col: hex('#2a2628'), k: 0.01 }); // horn
    sc.ball([hd[0] + s * 0.21, hd[1] + 0.03, hd[2] - 0.06], [0.1, 0.045, 0.03], { col: (x, y, z) => mix(body(x, y, z), PAL.rose, 0.35), k: 0.02, rot: basis([s * 0.3, 1, 0], [0, 0, 1]) }); // ear
    sc.decal((x, y, z) => (s * (x - hd[0]) > 0.05 && Math.hypot(y - hd[1] - 0.04, z - hd[2] - 0.07) < 0.042 ? 1 : 0), hex('#3b2a22'));
    sc.decal((x, y, z) => (s * (x - hd[0]) > 0.05 && Math.hypot(y - hd[1] - 0.04, z - hd[2] - 0.07) < 0.028 ? 1 : 0), PAL.black);
    sc.decal((x, y, z) => (Math.hypot(x - 0.075 - s * 0.035, y - 0.815) < 0.014 && z > 1.3 ? 1 : 0), PAL.black);
    // forelegs folded under, knees forward; hind legs tucked alongside
    sc.limb([s * 0.24, 0.3, 0.42], [s * 0.26, 0.12, 0.78], 0.1, 0.075, { col: body, k: 0.06 });
    sc.limb([s * 0.26, 0.11, 0.78], [s * 0.2, 0.08, 0.48], 0.065, 0.055, { col: body, k: 0.03 });
    sc.ball([s * 0.2, 0.07, 0.45], [0.06, 0.05, 0.075], { col: hex('#2a2628'), k: 0.01 });
    sc.limb([s * 0.32, 0.3, -0.55], [s * 0.36, 0.14, -0.2], 0.14, 0.085, { col: body, k: 0.08 });
    sc.limb([s * 0.36, 0.1, -0.2], [s * 0.37, 0.08, -0.5], 0.06, 0.055, { col: body, k: 0.03 });
    sc.ball([s * 0.37, 0.07, -0.54], [0.06, 0.05, 0.075], { col: hex('#2a2628'), k: 0.01 });
  }
  // tail over the rump, hanging down the back edge
  sc.limb([0, 0.7, -0.86], [0.14, 0.3, -0.95], 0.04, 0.03, { col: body, k: 0.03 });
  sc.limb([0.14, 0.3, -0.95], [0.16, -0.12, -0.93], 0.03, 0.026, { col: body, k: 0.02 });
  sc.ball([0.16, -0.22, -0.93], [0.04, 0.11, 0.04], { col: hex('#2a2628'), k: 0.02 });
  // garland of red and pink flowers round the neck
  sc.ring([0.03, 0.74, 0.62], [1, 0, 0], V.norm([0, 0.8, -0.6]), 0.27, 0.05, { col: (x, y, z) => (Math.sin(Math.atan2(y - 0.74, x - 0.03) * 16) > 0 ? hex('#d8303c') : hex('#f07a92')), bump: (x, y, z) => 0.012 * Math.sin(Math.atan2(y - 0.74, x - 0.03) * 32) * Math.sin(z * 120), bias: 0.01 });
  sc.ball([0.03, 0.44, 0.84], [0.05, 0.075, 0.05], { col: PAL.gold, bias: 0.01 }); // bell
  // saddle cloth: green with a gold border, draped over the back
  sc.decal((x, y, z, m) => { if (y < 0.5 || z > 0.02 || z < -0.5) return 0; const edge = Math.min(z + 0.5, 0.02 - z, y - 0.5); return edge < 0.045 ? 1 : 0; }, PAL.gold);
  sc.decal((x, y, z) => { if (y < 0.545 || z > -0.025 || z < -0.455) return 0; const u = (z + 0.24) * 14, v = ang(x, y - 0.4) * 5; return Math.hypot(u - Math.round(u), v - Math.round(v)) < 0.22 ? 0 : 1; }, hex('#12a58c'));
  sc.decal((x, y, z) => { if (y < 0.545 || z > -0.025 || z < -0.455) return 0; const u = (z + 0.24) * 14, v = ang(x, y - 0.4) * 5; return Math.hypot(u - Math.round(u), v - Math.round(v)) < 0.22 ? 1 : 0; }, hex('#4fd0b0'));
  // plinth
  sc.box([0, -0.05, 0.1], [0.5, 0.05, 1.12], 0.012, { col: hex('#e9e2cf') });
  return sc.quarterTurn();
}

// ---- seated lion (yellow, on the wall beside the tower) ---------------------------------------------
export function lion() {
  const sc = new Sculpt();
  const Y = hex('#e3a92c'), M = hex('#b9701c');
  sc.ball([0, 0.3, -0.2], [0.24, 0.26, 0.36], { col: Y });
  sc.limb([0, 0.42, 0.05], [0, 0.72, 0.2], 0.24, 0.2, { col: Y, k: 0.08 });
  sc.ball([0, 0.86, 0.3], [0.2, 0.2, 0.19], { col: Y, k: 0.05 });
  sc.ball([0, 0.82, 0.1], [0.3, 0.32, 0.2], { col: M, k: 0.03, bump: (x, y, z) => 0.012 * Math.sin(Math.atan2(y - 0.82, x) * 14) }); // mane
  sc.ball([0, 0.8, 0.45], [0.11, 0.09, 0.1], { col: hex('#f0c75a'), k: 0.03 }); // muzzle
  sc.ball([0, 0.74, 0.47], [0.07, 0.035, 0.06], { col: PAL.red, k: 0.01 });
  sc.ball([0, 0.845, 0.54], [0.035, 0.025, 0.03], { col: PAL.black });
  for (const s of [-1, 1]) {
    sc.decal((x, y, z) => (z > 0.4 && ((x - s * 0.08) / 0.03) ** 2 + ((y - 0.91) / 0.018) ** 2 < 1 ? 1 : 0), PAL.eye);
    sc.decal((x, y, z) => (z > 0.4 && Math.hypot(x - s * 0.08, y - 0.91) < 0.013 ? 1 : 0), PAL.black);
    sc.ball([s * 0.17, 1.02, 0.2], [0.05, 0.06, 0.03], { col: Y, k: 0.02 });
    sc.limb([s * 0.15, 0.5, 0.2], [s * 0.16, 0.08, 0.3], 0.075, 0.06, { col: Y, k: 0.04 });
    sc.ball([s * 0.16, 0.05, 0.36], [0.07, 0.05, 0.1], { col: Y, k: 0.03 });
    sc.ball([s * 0.24, 0.18, -0.2], [0.12, 0.18, 0.24], { col: Y, k: 0.05 });
    sc.ball([s * 0.26, 0.05, 0.02], [0.065, 0.05, 0.12], { col: Y, k: 0.03 });
    sc.limb([s * 0.035, 0.76, 0.5], [s * 0.04, 0.7, 0.51], 0.012, 0.004, { col: PAL.white });
  }
  sc.ring([0.18, 0.25, -0.5], [0, 1, 0], [0, 0, -1], 0.16, 0.035, { arc: [-1.2, 1.8], r1: 0.02, col: Y });
  sc.ball([0.18, 0.44, -0.56], 0.06, { col: M });
  sc.box([0, -0.04, -0.05], [0.36, 0.04, 0.6], 0.012, { col: hex('#8a2a26') });
  return sc;
}
