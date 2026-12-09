import * as THREE from 'three';
import { clamp01, fbm3, hash3, lin, mix3, sstep, surfaceData, toCanvas, vnoise3, type BakedImage, type GBuf } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp, type Layers } from '../finishes';
import { heritageLampGeometry, HLAMP_BASE_RECTS, HLAMP_DOOR, HLAMP_GLASS_RECTS, HLAMP_TOP_RECTS } from '../../../../src/game/objects/heritageLamp';

// Surfaces of the Chinatown heritage lamp post. Colours are measured from the 2025 Pagoda St
// photographs (docs/objects/notes/heritageLamp.md): a dark olive enamel, greener and chalkier above
// the joint at 2.6 m, browner below it where the column has been repainted; brushed touch-up
// patches in other batches of the colour, with fat edges and runs; chips painted over; grime where
// hands, stock and mop water reach. Dark gloss enamel on the lantern roof and frame (it mirrors the
// sky), white lining under the roof, zinc bands and rods, a wrap of white tape under the outrigger,
// tape adhesive and a torn sticker lower down. The panes are clear glass with a film of dust and
// dirt in the corners; the post number is stencilled.

const OLIVE = { paint: lin('#42463b'), faded: lin('#676a5c'), primer: lin('#5b4636'), dust: lin('#8c877f') };
/** the lower column's coat (photo 03: #464533 against #4c5343 above the joint) as a tint of the upper one */
const LOWER_TINT = [0.97, 0.92, 0.86];
const BLACK = { paint: lin('#1b1d21'), faded: lin('#2c2f35'), primer: lin('#45423f'), dust: lin('#8c877f') };
/** touch-up batches: fresh and darker, browner, a greyer undercoat left unfinished */
const BATCH: { col: [number, number, number]; rough: number }[] = [
  { col: lin('#3d4031'), rough: 0.2 },
  { col: lin('#49442f'), rough: 0.26 },
  { col: lin('#585a4c'), rough: 0.5 },
  { col: lin('#41453a'), rough: 0.16 },
];

interface Patch { a: number; y: number; wa: number; hy: number; b: number; vertical: boolean; drips: [number, number, number][] }
const wrapA = (d: number) => ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

/** brushed touch-up patches scattered between y0 and y1 on a surface of revolution (more of them low down) */
function makePatches(seed: number, n: number, y0: number, y1: number): Patch[] {
  const out: Patch[] = [];
  for (let i = 0; i < n; i++) {
    const h = (j: number) => hash3(i, j, 7, seed);
    const vertical = h(5) < 0.65;
    const nd = h(6) < 0.55 ? 1 + Math.floor(h(7) * 2.4) : 0;
    out.push({
      a: h(1) * Math.PI * 2 - Math.PI,
      y: y0 + (y1 - y0) * Math.pow(h(2), 1.5),
      wa: 0.35 + h(3) * 0.9,
      hy: 0.035 + h(4) * (vertical ? 0.16 : 0.06),
      b: Math.floor(h(8) * BATCH.length),
      vertical,
      drips: Array.from({ length: nd }, (_, d) => [(hash3(i, d, 11, seed) - 0.5) * 1.5, 0.025 + hash3(i, d, 12, seed) * 0.075, 0.0022 + hash3(i, d, 13, seed) * 0.0022] as [number, number, number]),
    });
  }
  return out;
}

/**
 * Paints the patches: colour and gloss of another batch, the film's thickness with a fat edge, the
 * ridges the bristles leave, strokes that overrun the patch and feather out, and runs from the
 * bottom edge that end in a bead.
 */
function touchUps(gb: GBuf, L: Layers, sel: (k: number) => boolean, patches: Patch[], seed: number) {
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !sel(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const r = Math.hypot(x, z);
    if (r < 0.02) continue;
    const a = Math.atan2(x, z);
    const cav = 0.72 + 0.28 * gb.ao[k];
    patches.forEach((p, pi) => {
      const da = wrapA(a - p.a), u = da / p.wa, v = (y - p.y) / p.hy;
      if (Math.abs(u) > 1.7 || v > 1.8 || (y - (p.y - p.hy)) < -0.11) return;
      const B = BATCH[p.b];
      // strokes about 6 mm wide across the brush; each overruns the patch by its own amount
      const across = p.vertical ? a * r : y, along = p.vertical ? y : a * r;
      const over = vnoise3(across * 170, pi * 3.7, 0, seed + 3);
      const end = Math.abs(p.vertical ? v : u), side = Math.abs(p.vertical ? u : v);
      const endLen = p.vertical ? p.hy : p.wa * r, sideLen = p.vertical ? p.wa * r : p.hy;
      const sideEdge = 1 + (fbm3(along * 40, pi, 0, 2, seed + 5) - 0.5) * 0.12;
      const endEdge = 1 + (over - 0.35) * 0.6;
      let c = sstep(sideEdge, sideEdge - 0.004 / sideLen, side) * sstep(endEdge, endEdge - 0.006 / endLen, end);
      if (c > 0) {
        // the brush runs dry towards the end of a stroke: the coat breaks up into bristle streaks
        const dry = sstep(endEdge - 0.035 / endLen, endEdge, end);
        if (dry > 0) c *= 1 - dry * sstep(0.25, 0.6, fbm3(across * 330, along * 22, pi, 2, seed + 6) + dry * 0.25);
        const fat = sstep(sideEdge - 0.012 / sideLen, sideEdge - 0.003 / sideLen, side) * (1 - dry);
        L.height[k] += c * (0.00007 + 0.00009 * fat + (vnoise3(across * 330, along * 9, pi, seed + 7) - 0.5) * 0.00008);
      }
      // runs from the bottom edge
      for (const [ao, len, w] of p.drips) {
        const dd = Math.abs(wrapA(a - (p.a + ao * p.wa * 0.6))) * r;
        const t = (p.y - p.hy * (p.vertical ? 1 : 1) - y) / len;
        if (t < -0.2 || t > 1.04) continue;
        const wobble = (fbm3(y * 60, pi, ao, 2, seed + 8) - 0.5) * 0.0015;
        const width = w * (0.6 + 0.75 * sstep(0.72, 0.98, t)) * (t > 1 ? 0.6 : 1);
        const d2 = (dd + wobble) / width;
        if (Math.abs(d2) < 1) {
          const prof = 1 - d2 * d2;
          c = Math.max(c, 1);
          L.height[k] += prof * (0.00012 + 0.00028 * sstep(0.72, 0.98, t));
        }
      }
      if (c > 0) {
        const tone = 0.9 + 0.2 * fbm3(x * 30, y * 30, z * 30, 3, seed + 9 + pi);
        const col = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [B.col[0] * cav * tone, B.col[1] * cav * tone, B.col[2] * cav * tone], c * 0.94);
        L.col[k * 3] = col[0]; L.col[k * 3 + 1] = col[1]; L.col[k * 3 + 2] = col[2];
        L.rough[k] = L.rough[k] + (B.rough + (fbm3(x * 80, y * 80, z * 80, 2, seed) - 0.5) * 0.08 - L.rough[k]) * c;
        L.metal[k] *= 1 - c;
      }
    });
  }
}

export function bake(): BakedImage[] {
  const out: BakedImage[] = [];
  // ---- bottom metre --------------------------------------------------------------------------
  {
    const geo = heritageLampGeometry('base', 0, true);
    const gb = surfaceData(geo, 1024, { rays: 28, aoDist: 0.22 });
    const L = newLayers(gb);
    const D = HLAMP_DOOR;
    paintedMetal(gb, L, {
      seed: 11, ...OLIVE, paint: [OLIVE.paint[0] * LOWER_TINT[0], OLIVE.paint[1] * LOWER_TINT[1], OLIVE.paint[2] * LOWER_TINT[2]], gloss: 0.32, fade: 0.4, substrate: 'iron', dustAmt: 0.5, splash: 0.3, chips: 46, oldCoats: 520, area: 1.1,
      // the plinth takes the knocks (trolleys, stock boxes, stall frames); so does the door rim
      wearBoost: (k) => {
        const y = gb.pos[k * 3 + 1];
        const onDoor = Math.abs(Math.atan2(gb.pos[k * 3], gb.pos[k * 3 + 2]) - D.a) < D.half + 0.03 && y > D.y0 - 0.01 && y < D.y1 + 0.01;
        return (y < 0.13 ? 3.2 : 0.55) * (onDoor ? 1.3 : 1);
      },
    });
    const body = inRect(gb, HLAMP_BASE_RECTS.body), door = inRect(gb, HLAMP_BASE_RECTS.door);
    // the plinth and the bell have been gone over more than once; the door was done on its own
    touchUps(gb, L, (k) => body(k), [...makePatches(51, 9, 0.02, 0.95), { a: 0.4, y: 0.085, wa: 3.3, hy: 0.05, b: 0, vertical: false, drips: [] }, { a: -2.2, y: 0.83, wa: 1.5, hy: 0.09, b: 1, vertical: true, drips: [[0.3, 0.06, 0.003]] }], 53);
    touchUps(gb, L, (k) => door(k), [{ a: D.a, y: (D.y0 + D.y1) / 2 + 0.03, wa: 0.34, hy: 0.075, b: 3, vertical: false, drips: [[-0.5, 0.05, 0.003], [0.6, 0.03, 0.0025]] }], 57);
    for (let k = 0; k < gb.S * gb.S; k++) {
      if (!gb.mask[k]) continue;
      const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
      const a = Math.atan2(x, z);
      // ground grime: a dark wet-and-dry band where the paving meets the plinth, mop-water tide
      // lines above it, and splash specks up to the drum
      const tide = sstep(0.012, 0, Math.abs(y - 0.045 - (fbm3(a * 3, 0, 1, 2, 71) - 0.5) * 0.03)) * 0.5 + sstep(0.008, 0, Math.abs(y - 0.105 - (fbm3(a * 4, 0, 5, 2, 72) - 0.5) * 0.04)) * 0.3;
      const foot = sstep(0.05, 0, y) * (0.55 + 0.45 * fbm3(a * 7, y * 40, 0, 3, 73));
      const speck = y < 0.42 ? sstep(0.7, 0.82, fbm3(x * 300, y * 300, z * 300, 2, 74)) * sstep(0.42, 0.05, y) * 0.42 : 0;
      const g = clamp01(foot * 0.8 + tide * (0.4 + 0.6 * fbm3(a * 9, y * 9, 2, 2, 75)) + speck);
      if (g <= 0) continue;
      const c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], speck > foot ? [0.2, 0.18, 0.15] : [0.07, 0.062, 0.05], g * 0.75);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(L.rough[k] + g * 0.45);
    }
    // the photograph's lower column (South Bridge Rd 2014): olive broken by red-brown blotches where
    // primer and older coats show through thin paint; the door's outline a dark line of dirt in the joint
    {
      const dr = HLAMP_BASE_RECTS.door;
      for (let k = 0; k < gb.S * gb.S; k++) {
        if (!gb.mask[k]) continue;
        const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
        let c: [number, number, number] = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
        const bl = sstep(0.55, 0.72, fbm3(x * 18, y * 7, z * 18, 4, 81)) * (0.5 + 0.5 * fbm3(x * 70, y * 40, z * 70, 2, 82));
        c = mix3(c, lin('#55372a'), bl * 0.45);
        if (door(k)) {
          const px = k % gb.S - dr[0], py = ((k / gb.S) | 0) - dr[1];
          const u = px / dr[2], v = py / dr[3];
          const D = HLAMP_DOOR, yy = D.y0 + (1 - v) * (D.y1 - D.y0);
          const re = D.w / 2, endD = Math.max(0, re - Math.min(yy - D.y0, D.y1 - yy));
          const e = Math.min(Math.min(u, 1 - u) * 2 * Math.sqrt(Math.max(0, re * re - endD * endD)), re - endD);
          const line = sstep(0.0035, 0.001, e);
          c = mix3(c, [0.025, 0.022, 0.018], line * 0.8);
          L.rough[k] = clamp01(L.rough[k] + line * 0.3);
        }
        L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      }
    }
    bareMetal(gb, L, { where: inRect(gb, HLAMP_BASE_RECTS.lockSocket), col: [0.42, 0.33, 0.17], rough: 0.45, seed: 3, tarnish: 1.0 });
    out.push(...compose(gb, L, 'hlamp_base'));
  }
  // ---- column, arms, lanterns and the festive fixings (one atlas) ----------------------------------
  {
    const R = HLAMP_TOP_RECTS;
    // the fixings share the atlas: bake them with the post so they take its occlusion
    const geo = mergeForBake([heritageLampGeometry('top', 0, true), heritageLampGeometry('festive', 0, false)]);
    const gb = surfaceData(geo, 1024, { rays: 24, aoDist: 0.25 });
    const L = newLayers(gb);
    const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
    const isBlack = any(R.roof, R.hip, R.soffit, R.frame, R.rail, R.knob, R.cap, R.stem);
    const isZinc = any(R.rod, R.band, R.bolt, R.eye, R.tray);
    const isWhite = any(R.refl, R.holder);
    const isWire = any(R.wire, R.collar), isCable = any(R.cable), isBox = any(R.jbox);
    const isOlive = (k: number) => !isBlack(k) && !isZinc(k) && !isWhite(k) && !isWire(k) && !isCable(k) && !isBox(k);
    const isShaft = any(R.shaftLo, R.shaftHi);
    paintedMetal(gb, L, { seed: 23, ...OLIVE, gloss: 0.34, fade: 0.55, substrate: 'iron', dustAmt: 0.3, splash: 0, chips: 9, oldCoats: 260, area: 2.2, where: isOlive, wearBoost: (k) => (gb.pos[k * 3 + 1] < 2.3 ? 1.6 : 0.4) });
    paintedMetal(gb, L, { seed: 29, ...BLACK, gloss: 0.17, fade: 0.5, substrate: 'alu', dustAmt: 0.36, splash: 0, chips: 5, oldCoats: 40, area: 1.6, where: isBlack });
    paintedMetal(gb, L, { seed: 31, paint: lin('#d4d2c9'), faded: lin('#c6c1b2'), primer: lin('#9a968c'), dust: lin('#6f6a5f'), gloss: 0.3, fade: 0.4, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 0, oldCoats: 0, area: 0.3, where: isWhite });
    bareMetal(gb, L, { where: isZinc, col: [0.5, 0.52, 0.53], rough: 0.5, seed: 5, tarnish: 0.7 });
    // fairy-light wire and holders: white PVC gone cream and dusty; feed cable and ties: black
    paintedMetal(gb, L, { seed: 37, paint: lin('#cfcbbb'), faded: lin('#bdb7a2'), primer: lin('#9a968c'), dust: lin('#6f6a5f'), gloss: 0.45, fade: 0.5, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 0, oldCoats: 0, area: 0.1, where: isWire });
    paintedMetal(gb, L, { seed: 38, paint: lin('#18181a'), faded: lin('#2b2b2c'), primer: lin('#333'), dust: lin('#8c877f'), gloss: 0.42, fade: 0.6, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 0, oldCoats: 0, area: 0.1, where: isCable });
    paintedMetal(gb, L, { seed: 39, paint: lin('#9a9c9a'), faded: lin('#b3b3ad'), primer: lin('#8a8a86'), dust: lin('#6f6a5f'), gloss: 0.5, fade: 0.7, substrate: 'alu', dustAmt: 0.6, splash: 0, chips: 0, oldCoats: 0, area: 0.05, where: isBox });
    // supply box: lid seam, four screws, a rating label (invented maker)
    stamp(gb, L, R.jbox, (g, w, h) => {
      const side = w * (0.04 / 0.22), rowH = h * (0.11 / 0.18);
      // faces along the strip: +z (40 wide), +x (70 wide: the lid), -z, -x
      const x0 = side, fw = w * (0.07 / 0.22);
      g.strokeStyle = 'rgba(40,40,40,0.75)'; g.lineWidth = 1.2;
      g.strokeRect(x0 + 4, 4, fw - 8, rowH - 8);
      g.fillStyle = 'rgba(50,50,50,0.9)';
      for (const [sx, sy] of [[9, 9], [fw - 9, 9], [9, rowH - 9], [fw - 9, rowH - 9]]) { g.beginPath(); g.arc(x0 + sx, sy, 2.6, 0, 7); g.fill(); }
      g.fillStyle = '#e8e6da'; g.fillRect(x0 + fw * 0.2, rowH * 0.3, fw * 0.6, rowH * 0.3);
      g.fillStyle = '#222'; g.font = `700 ${Math.round(rowH * 0.085)}px Arial, sans-serif`; g.textAlign = 'center';
      g.fillText('LUMEX', x0 + fw / 2, rowH * 0.41);
      g.font = `${Math.round(rowH * 0.06)}px Arial, sans-serif`;
      g.fillText('IP65 230V', x0 + fw / 2, rowH * 0.5);
      g.fillText('24V 60W', x0 + fw / 2, rowH * 0.565);
    }, { rough: 0.55 });
    const patches = [...makePatches(41, 16, 1.0, 2.58), ...makePatches(43, 5, 2.7, 4.0)];
    for (let k = 0; k < gb.S * gb.S; k++) {
      if (!gb.mask[k] || !isOlive(k)) continue;
      const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
      const a = Math.atan2(x, z);
      let c: [number, number, number] = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
      // two coats: browner below the joint, greener above; the upper one chalks towards the top,
      // more on the side the afternoon sun reaches
      if (y < 2.63) c = [c[0] * LOWER_TINT[0], c[1] * LOWER_TINT[1], c[2] * LOWER_TINT[2]];
      else {
        const chalk = sstep(2.7, 4.7, y) * (0.3 + 0.25 * Math.cos(a - 0.9)) * (0.6 + 0.8 * fbm3(a * 2, y * 1.5, 3, 3, 61));
        c = mix3(c, OLIVE.faded, clamp01(chalk));
        L.rough[k] = clamp01(L.rough[k] + chalk * 0.25);
      }
      // hands, shoulders and stock rub the column between 0.9 and 1.7 m: a duller, greasy band
      if (isShaft(k) && y < 1.8) {
        const rub = sstep(1.8, 1.3, y) * (0.4 + 0.6 * fbm3(a * 4, y * 6, 1, 3, 62));
        c = mix3(c, [0.05, 0.047, 0.04], rub * 0.3);
        L.rough[k] = clamp01(L.rough[k] + (fbm3(a * 9, y * 14, 4, 2, 63) - 0.45) * rub * 0.35);
      }
      // rain streaks down the column from the joint, the clamp bands and the head casting
      for (const [y0, len, amt] of [[2.6, 0.5, 0.2], [2.69, 0.3, 0.16], [JY - 0.722, 0.55, 0.2], [JY - 0.135, 0.7, 0.22]] as const) {
        if (y > y0 || y < y0 - len) continue;
        const t = (y0 - y) / len;
        const st = sstep(0.5, 0.78, fbm3(a * 9, y0 * 3, 1.7, 3, 41)) * (1 - t) * (1 - t);
        c = mix3(c, [0.13, 0.12, 0.1], st * amt * 2.2);
        L.rough[k] = clamp01(L.rough[k] + st * amt);
      }
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    }
    touchUps(gb, L, (k) => isShaft(k), patches, 47);
    for (let k = 0; k < gb.S * gb.S; k++) {
      if (!gb.mask[k] || !isShaft(k)) continue;
      const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
      const a = Math.atan2(x, z);
      // a wrap of white tape under the outrigger band, two and a half turns, lifting at the end
      if (y > 2.612 && y < 2.652 && Math.hypot(x, z) < 0.07) {
        const edge = Math.min(y - 2.612, 2.652 - y) + (fbm3(a * 5, y * 90, 0, 2, 3) - 0.5) * 0.004;
        if (edge > 0) {
          const lap = sstep(0.0, 0.004, Math.abs(((y - 2.612) / 0.04 + a / 14) % 0.45 - 0.2));
          const grime = clamp01(0.25 + 0.9 * fbm3(a * 6, y * 30, 2, 4, 8) - 0.35 * lap);
          const c = mix3([0.62, 0.61, 0.57], [0.2, 0.18, 0.15], grime * 0.55);
          L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
          L.rough[k] = 0.42 + grime * 0.3;
          L.metal[k] = 0;
          L.height[k] = 0.0003 + 0.00012 * lap + (fbm3(a * 40, y * 300, 0, 2, 6) - 0.5) * 0.00008;
        }
      }
      // adhesive left by tape that once held notices: two dirty bands with torn ends
      for (const [y0, h, a0, wA] of [[1.52, 0.048, 1.3, 1.5], [1.79, 0.048, 1.7, 1.2]] as const) {
        const da = Math.abs(wrapA(a - a0));
        if (Math.abs(y - y0) > h / 2 || da > wA) continue;
        const torn = fbm3(a * 4.5, y * 45, 0, 3, 77 + y0) * 0.75 + 0.25 * fbm3(a * 1.2, y * 3, 5, 2, 78);
        const edge = Math.min(1, (h / 2 - Math.abs(y - y0)) / 0.004, (wA - da) / 0.08);
        const amt = clamp01(edge) * sstep(0.3, 0.7, torn) * 0.55;
        const c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.11, 0.1, 0.085], amt);
        L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
        L.rough[k] = clamp01(L.rough[k] + amt * 0.5);
        L.height[k] += 0.00006 * amt;
      }
      // what is left of a paper sticker (65 x 45 mm at 1.36 m): torn paper, grey gum where it has gone
      {
        const r = Math.hypot(x, z), su = wrapA(a - 2.5) * r / 0.0325, sv = (y - 1.36) / 0.0225;
        if (Math.abs(su) < 1 && Math.abs(sv) < 1) {
          const tear = fbm3(su * 2.2, sv * 2.2, 0, 3, 81) + 0.25 * sv - 0.2 * su;
          const paper = tear > 0.52 ? 1 : 0;
          const gum = sstep(0.3, 0.5, tear) * (1 - paper);
          const print = paper * (Math.abs(sv - 0.3) < 0.12 && su > -0.7 ? 0.6 : 0);
          let c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.36, 0.35, 0.31], gum * 0.6);
          if (paper) c = mix3(mix3([0.6, 0.58, 0.5], [0.25, 0.22, 0.17], 0.5 * fbm3(su * 5, sv * 5, 3, 3, 82)), [0.45, 0.06, 0.05], print);
          L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
          L.rough[k] = clamp01(L.rough[k] + gum * 0.4 + paper * 0.5);
          L.height[k] += paper * 0.00012 + gum * 0.00003;
        }
      }
    }
    out.push(...compose(gb, L, 'hlamp_top'));
  }
  // ---- panes: clear glass, colour = what sits on it, alpha = how much of it ------------------------
  {
    const S = 256, G = HLAMP_GLASS_RECTS;
    const px = new Uint8ClampedArray(S * S * 4);
    const paint = (r: readonly number[], n: number, seed: number, flat: boolean) => {
      const w = r[2] / n;
      for (let y = 0; y < r[3]; y++)
        for (let x = 0; x < r[2]; x++) {
          const pane = Math.floor(x / w), u = (x - pane * w + 0.5) / w, v = (y + 0.5) / r[3];
          const side = Math.min(u, 1 - u), ends = Math.min(v, 1 - v);
          const n1 = fbm3(x / 9 + pane * 31, y / 9, seed, 4, 5), n2 = fbm3(x / 2.2, y / 2.2, seed + 3, 2, 6);
          let film: number, dirt: number;
          if (flat) {
            // bottom pane: dust lies on it, thickest in the corners, with dead insects
            const cornerD = Math.max(sstep(0.22, 0, side), sstep(0.22, 0, ends)) * 0.5 + sstep(0.3, 0.02, Math.hypot(side, ends)) * 0.5;
            film = clamp01(0.09 + 0.1 * n1 + cornerD * (0.35 + 0.5 * n1) + (n2 > 0.88 ? 0.45 : 0));
            dirt = clamp01(cornerD * 1.2 + (n2 > 0.88 ? 1 : 0));
          } else {
            // dust film, dirt banked on the bottom bead and packed into the lower corners, a clean
            // arc where the last wipe reached, runs from the top rail
            const run = sstep(0.55, 0.8, fbm3(x / 1.6 + pane * 13, y / 40, seed, 3, 7)) * sstep(0.75, 0.0, v) * 0.2;
            const corner = sstep(0.34, 0.0, Math.hypot(side * 1.5, 1 - v)) * 0.75 + sstep(0.2, 0, Math.hypot(side * 1.4, v)) * 0.35;
            const bead = sstep(0.86, 1, v) * 0.5 + sstep(0.09, 0, side) * 0.28 * (0.4 + 0.6 * v) + sstep(0.05, 0, v) * 0.22;
            const wiped = sstep(0.5, 0.3, Math.hypot(u - 0.5, (v - 0.45) * 0.8)) * 0.07;
            const speck = n2 > 0.87 ? 0.22 : 0;
            film = clamp01(0.055 + 0.085 * n1 - wiped + run + (bead + corner) * (0.5 + 0.9 * n1) + speck * sstep(0.4, 1, v));
            dirt = clamp01((bead + corner) * 1.3 + run);
          }
          const c = mix3([0.55, 0.56, 0.55], [0.16, 0.14, 0.11], dirt);
          const k = ((r[1] + y) * S + r[0] + x) * 4;
          px[k] = Math.pow(c[0], 1 / 2.2) * 255; px[k + 1] = Math.pow(c[1], 1 / 2.2) * 255; px[k + 2] = Math.pow(c[2], 1 / 2.2) * 255;
          px[k + 3] = film * 255;
        }
    };
    paint(G.pane, 4, 1, false);
    paint(G.low, 1, 9, true);
    out.push({ file: 'hlamp_glass_a.webp', canvas: toCanvas(px, S), quality: 0.92 });
  }
  // ---- stencilled figures 0-9: off-white spray through a bridged stencil, thin in places -----------
  {
    const W = 512, H = 512;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    for (let d = 0; d < 10; d++) {
      const x0 = (d % 4) * 128 + 14, y0 = Math.floor(d / 4) * 170;
      g.save();
      g.beginPath(); g.rect(x0, y0, 100, 170); g.clip();
      g.font = '700 150px "DejaVu Sans Condensed", "Liberation Sans Narrow", "Arial Narrow", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      // overspray under the stencil edge, then the figure
      g.shadowColor = 'rgba(222,219,205,0.5)';
      g.shadowBlur = 5;
      g.fillStyle = '#dedbcd';
      g.fillText(String(d), x0 + 50, y0 + 140);
      g.shadowBlur = 0;
      g.fillText(String(d), x0 + 50, y0 + 140);
      // stencil bridges
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      g.fillRect(x0 + 47, y0, 6, 170);
      g.restore();
    }
    const id = g.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const k = (y * W + x) * 4;
        if (!id.data[k + 3]) continue;
        // sprayed thin: the coat breaks up in speckle, and wears where hands and stock rub
        const thin = 0.62 + 0.38 * fbm3(x / 11, y / 11, 3, 3, 21);
        const speck = fbm3(x / 1.3, y / 1.3, 7, 2, 22) > 0.72 - 0.25 * (1 - thin) ? 0.35 : 1;
        const worn = sstep(0.66, 0.8, fbm3(x / 30, y / 18, 5, 3, 23));
        id.data[k + 3] = id.data[k + 3] * clamp01(thin * speck * (1 - worn * 0.8)) * 0.93;
        const dirt = 1 - 0.18 * fbm3(x / 6, y / 6, 9, 3, 24);
        id.data[k] *= dirt; id.data[k + 1] *= dirt; id.data[k + 2] *= dirt * 0.97;
      }
    g.putImageData(id, 0, 0);
    out.push({ file: 'hlamp_digits_a.webp', canvas: c, quality: 0.92 });
  }
  return out;
}

const JY = 4.15;

/** one geometry from several that share an atlas (position, normal, uv, duv, index) */
function mergeForBake(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'duv']) {
    const size = list[0].attributes[name].itemSize;
    const arr = new Float32Array(list.reduce((n, x) => n + x.attributes[name].array.length, 0));
    let o = 0;
    for (const x of list) { arr.set(x.attributes[name].array as Float32Array, o); o += x.attributes[name].array.length; }
    g.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  const idx: number[] = [];
  let base = 0;
  for (const x of list) { idx.push(...Array.from(x.index!.array as ArrayLike<number>, (i) => i + base)); base += x.attributes.position.count; }
  g.setIndex(idx);
  return g;
}
