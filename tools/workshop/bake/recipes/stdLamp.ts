import { clamp01, fbm3, hash3, lin, mix3, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal } from '../finishes';
import { SLAMP_RECTS as R, stdLampGeometry } from '../../../../src/game/objects/stdLamp';

// Hot-dip galvanised column: dull zinc with a faint spangle, grey-white bloom where water sits,
// dark runs under the spigot and the door, dirt and scuffs in the bottom metre, rust starting on
// the holding-down nuts; the lantern is grey powder coat on cast aluminium.
export function bake(): BakedImage[] {
  const geo = stdLampGeometry(0, false);
  const gb = surfaceData(geo, 1024, { rays: 20, aoDist: 0.25 });
  const L = newLayers(gb);
  const isLan = (k: number) => inRect(gb, R.lanTop)(k) || inRect(gb, R.lanBot)(k);
  const isBolt = inRect(gb, R.bolt);
  bareMetal(gb, L, { where: (k) => !isLan(k), col: [0.42, 0.44, 0.45], rough: 0.58, seed: 3, tarnish: 0.6 });
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || isLan(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const a = Math.atan2(x, z);
    let c: [number, number, number] = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
    // spangle: crystal patches a few centimetres across, each a slightly different grey
    const cell = hash3(Math.floor(a * 9 + vnoise3(a * 30, y * 30, 0, 2) * 1.2), Math.floor(y * 34 + vnoise3(a * 30, y * 30, 5, 3) * 1.2), 1, 5);
    const sp = (cell - 0.5) * 0.09;
    c = [c[0] + sp, c[1] + sp, c[2] + sp];
    // white bloom in soft patches, dark water runs under the spigot and the door frame
    const bloom = sstep(0.55, 0.8, fbm3(a * 2.5, y * 1.3, 3, 4, 11)) * 0.35;
    c = mix3(c, [0.62, 0.63, 0.62], bloom);
    const run = sstep(0.55, 0.8, fbm3(a * 14, y * 0.5, 7, 3, 12)) * (sstep(8.0, 8.65, y) * 0.5 + sstep(0.0, 0.6, y) * sstep(1.1, 0.6, y) * 0);
    c = mix3(c, [0.12, 0.11, 0.1], run * 0.5);
    // the bottom metre: splash, dog height, bicycle locks
    const low = sstep(1.0, 0.05, y);
    const dirt = clamp01(low * (0.25 + 0.7 * fbm3(a * 5, y * 9, 1, 4, 13)) + sstep(0.12, 0.0, y) * 0.4);
    c = mix3(c, [0.2, 0.18, 0.15], dirt * 0.55);
    const scuff = sstep(0.72, 0.8, fbm3(a * 3, y * 60, 2, 3, 14)) * sstep(0.3, 0.6, y) * sstep(1.3, 0.9, y);
    c = mix3(c, [0.6, 0.62, 0.63], scuff * 0.5);
    if (isBolt(k)) c = mix3(c, [0.2, 0.09, 0.04], sstep(0.4, 0.7, fbm3(x * 90, y * 90, z * 90, 3, 15)) * 0.7);
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = clamp01(L.rough[k] + bloom * 0.3 + dirt * 0.3 - scuff * 0.25);
    L.metal[k] = clamp01(L.metal[k] * (1 - bloom * 0.8 - dirt * 0.7));
  }
  paintedMetal(gb, L, { seed: 61, paint: lin('#6f7477'), faded: lin('#8b8f90'), primer: lin('#a9adae'), dust: lin('#8c877f'), gloss: 0.45, fade: 0.6, substrate: 'alu', dustAmt: 0.45, splash: 0, chips: 4, oldCoats: 0, area: 0.6, where: isLan });
  // the flat glass under the lantern, behind the game's lit diffuser
  const bot = inRect(gb, R.lanBot);
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !bot(k)) continue;
    const px = ((k % gb.S) - R.lanBot[0]) / R.lanBot[2], py = (((k / gb.S) | 0) - R.lanBot[1]) / R.lanBot[3];
    if (px > 0.28 && px < 0.92 && Math.abs(py - 0.5) < 0.3) { L.col[k * 3] = 0.03; L.col[k * 3 + 1] = 0.032; L.col[k * 3 + 2] = 0.035; L.rough[k] = 0.12; L.metal[k] = 0; }
  }
  return compose(gb, L, 'slamp');
}
