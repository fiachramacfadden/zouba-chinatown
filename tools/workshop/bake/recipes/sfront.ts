import { clamp01, fbm3, hash3, lin, mix3, sstep, surfaceData, type BakedImage, type GBuf } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, setCol, getCol, type Layers } from '../finishes';
import { SFR as R, SHUT, CURT } from '../../../../src/game/objects/shopfront';
import { BAKE_SPEC, shopfrontBakeGeometry } from '../../../../src/game/objects/shopfrontBuild';
import { loCopies } from './sgoods';

// The structure of a shop front (rects in src/game/objects/shopfront.ts), painted in the space of
// the reference unit (closed, 4.96 m wide):
//   shutter   light grey paint on galvanised steel laths (each unit tints it): dust on the upper
//             side of every lath, dirt washed into the joints, rust along the bottom three laths
//             and at the rail, grease where hands lift it, the ghosts of old stickers with their
//             gum, scuffs and chips low down; housing, guides and rail in the same paint
//   sill      aluminium, scratched along the run of the rail; terrazzo step worn at its nosing
//   floor     300 mm ceramic tiles: grout, a pale wear path in from the door, dirt along the walls
//   walls     emulsion on plaster: yellowed, scuffed below a metre, tape and screw marks, damp at
//             the foot; the ceiling with a brown water ring; a laminate door
//   fittings  white steel shelving, laminate and aluminium counter, the chiller's body, liner and
//             grille, brushed stainless steel, brass padlock, plated bolts
// Wear is placed where the references show dirt and damage on shop fronts of these streets
// (docs/playbook/shopfronts/METHOD.md); the shutter's own section is not in any photograph of the set.
type Rc = readonly [number, number, number, number];
export function bake(): BakedImage[] {
  const geo = shopfrontBakeGeometry();
  const gb = surfaceData(geo, 2048, { rays: 10, aoDist: 0.45 });
  const L = newLayers(gb);
  const S = gb.S, sp = BAKE_SPEC;
  const any = (...rs: Rc[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const uv = (k: number, r: Rc): [number, number] => [((k % S) - r[0]) / r[2], 1 - (((k / S) | 0) - r[1]) / r[3]];
  const dust = lin('#8c877f');
  const each = (where: (k: number) => boolean, fn: (k: number, x: number, y: number, z: number) => void) => { for (let k = 0; k < S * S; k++) if (gb.mask[k] && where(k)) fn(k, gb.pos[k * 3], gb.pos[k * 3 + 1], gb.pos[k * 3 + 2]); };
  const aoMul = (k: number, c: readonly number[], lo = 0.7): [number, number, number] => { const a = lo + (1 - lo) * gb.ao[k]; return [c[0] * a, c[1] * a, c[2] * a]; };

  // ---- shutter steel ----
  const isCurtain = inRect(gb, R.curtain), isShut = any(R.curtain, R.boxFront, R.boxBottom, R.bar, R.guide, R.boxEnd, R.coilEnd);
  paintedMetal(gb, L, { seed: 201, paint: lin('#c2c2bb'), faded: lin('#cfcfc9'), primer: lin('#8a4f3c'), dust, gloss: 0.42, fade: 0.45, substrate: 'iron', dustAmt: 0.35, splash: 0.45, chips: 26, oldCoats: 40, area: 22, where: isShut, wearBoost: (k) => (gb.pos[k * 3 + 1] < 0.45 ? 6 : gb.pos[k * 3 + 1] < 1.1 ? 1.5 : 0.5) });
  // sticker ghosts: where a notice was, the paint is cleaner; gum and torn paper are left at its edges
  const ghosts: [number, number, number, number][] = [];
  for (let i = 0; i < 9; i++) ghosts.push([(hash3(i, 1, 0, 7) - 0.5) * 4.2, 0.9 + hash3(i, 2, 0, 7) * 1.0, 0.07 + hash3(i, 3, 0, 7) * 0.1, 0.05 + hash3(i, 4, 0, 7) * 0.09]);
  each(isCurtain, (k, x, y) => {
    let c = getCol(L, k);
    const ny = gb.nor[k * 3 + 1];
    // lath phase from the height above the rail
    const ph = (((y - SHUT.barH - 0.008) / CURT.pitch) % 1 + 1) % 1;
    // dust lies on the upward part of each lath, dirt gathers in the joint and runs down from it
    const lie = clamp01(ny * 2.2) * (0.35 + 0.5 * fbm3(x * 3, y * 2, 0, 3, 211));
    c = mix3(c, dust, lie * 0.55);
    const joint = sstep(0.16, 0.0, ph) * 0.5 + sstep(0.3, 0.14, ph) * 0.22 * fbm3(x * 26, y * 3, 1, 3, 212);
    c = mix3(c, [0.06, 0.055, 0.05], joint * 0.75);
    // long vertical runs from the housing and from each fixing
    const run = sstep(0.62, 0.9, fbm3(x * 9, 0.3, 4, 3, 213)) * (0.25 + 0.5 * sstep(0.5, 2.6, y)) * (0.6 + 0.4 * fbm3(x * 40, y * 1.5, 2, 2, 214));
    c = mix3(c, [0.1, 0.09, 0.08], run * 0.5);
    // rust along the bottom laths, creeping up at the dents and the ends
    const low = sstep(0.42, 0.06, y) * (0.3 + fbm3(x * 5, y * 9, 3, 4, 215)) + sstep(2.3, 2.46, Math.abs(x)) * sstep(0.9, 0.1, y) * 0.6;
    const rust = clamp01((low - 0.72) * 3.2) * (0.55 + 0.45 * fbm3(x * 40, y * 40, 8, 2, 219));
    c = mix3(c, mix3(lin('#3f2416'), lin('#7a4424'), fbm3(x * 70, y * 70, 5, 2, 216)), rust * 0.9);
    c = mix3(c, lin('#6e5a48'), clamp01((low - 0.4) * 2) * 0.3 * (1 - rust));
    // hands: a dark polished patch above each lifting handle and at the middle lock
    for (const hx of [-0.28 * 4.93, 0.28 * 4.93, 0]) { const d = Math.hypot((x - hx) / 0.2, (y - 0.42) / 0.3); if (d < 1) { const g = (1 - d) * (0.4 + 0.6 * fbm3(x * 30, y * 30, 6, 3, 217)); c = mix3(c, [0.05, 0.045, 0.04], g * 0.5); L.rough[k] = clamp01(L.rough[k] - g * 0.2); } }
    // sticker ghosts
    for (let i = 0; i < ghosts.length; i++) {
      const [gx, gy, gw, gh] = ghosts[i], dx = Math.abs(x - gx) / gw, dy = Math.abs(y - gy) / gh;
      if (dx < 1 && dy < 1) {
        const torn = fbm3(x * 150, y * 150, i, 3, 218), edge = Math.max(dx, dy);
        if (i % 3 === 0 && torn > 0.42) { c = i % 2 ? lin('#d8d4c4') : mix3(lin('#c9c2a8'), lin('#b9a36a'), torn); L.rough[k] = 0.82; L.height[k] += 0.00008; }
        else if (edge > 0.8 && torn > 0.4) { c = mix3(c, lin('#8f8a78'), 0.6); L.rough[k] = 0.6; }
        else c = mix3(c, lin('#d2d2cc'), 0.45);
      }
    }
    setCol(L, k, aoMul(k, c, 0.55));
    L.rough[k] = clamp01(L.rough[k] + lie * 0.3 + rust * 0.35 + joint * 0.2);
    L.metal[k] = L.metal[k] * (1 - rust);
  });
  // the housing: dirt washed down its face from the top edge, bird lime, the rail's rubber
  each(any(R.boxFront, R.boxBottom, R.boxEnd, R.coilEnd, R.guide), (k, x, y, z) => {
    let c = getCol(L, k);
    const run = sstep(0.5, 0.85, fbm3(x * 12, 0.7, z * 12, 3, 221)) * sstep(sp.h - 0.4, sp.h, y) * 0.6;
    c = mix3(c, [0.09, 0.08, 0.07], run);
    const low = isGuideLow(y) * (0.3 + fbm3(x * 30, y * 6, z * 30, 3, 222));
    c = mix3(c, lin('#6b3a20'), clamp01((low - 0.5) * 2.4) * 0.8);
    setCol(L, k, aoMul(k, c, 0.6));
  });
  each(inRect(gb, R.bar), (k, x, y) => {
    const [, v] = uv(k, R.bar);
    if (v < 0.19) { setCol(L, k, [0.012, 0.012, 0.013]); L.rough[k] = 0.85; L.metal[k] = 0; return; }
    const rust = clamp01((fbm3(x * 14, y * 40, 7, 4, 223) - 0.42) * 3);
    setCol(L, k, aoMul(k, mix3(getCol(L, k), mix3(lin('#5d2f18'), lin('#9a5426'), fbm3(x * 80, y * 80, 5, 2, 224)), rust * 0.85), 0.6));
    L.rough[k] = clamp01(L.rough[k] + rust * 0.3); L.metal[k] *= 1 - rust;
  });
  bareMetal(gb, L, { where: any(R.bolt, R.hex), col: [0.62, 0.63, 0.62], rough: 0.42, seed: 5, tarnish: 0.9 });
  bareMetal(gb, L, { where: inRect(gb, R.handle), col: [0.3, 0.3, 0.31], rough: 0.36, seed: 6, tarnish: 0.6 });
  each(inRect(gb, R.padlock), (k, x, y, z) => {
    const [u] = uv(k, R.padlock), n = fbm3(x * 200, y * 200, z * 200, 3, 231);
    if (u < 0.52) { setCol(L, k, aoMul(k, mix3(lin('#b08a2e'), lin('#6e5420'), n * 0.8))); L.rough[k] = 0.32 + n * 0.25; L.metal[k] = 1; }
    else { setCol(L, k, mix3([0.6, 0.6, 0.62], lin('#6b3a20'), sstep(0.55, 0.8, n))); L.rough[k] = 0.3; L.metal[k] = 1; }
  });

  // ---- sill and step ----
  bareMetal(gb, L, { where: inRect(gb, R.sill), col: [0.66, 0.67, 0.68], rough: 0.4, seed: 8, tarnish: 0.7, brushed: 'x' });
  each(inRect(gb, R.sill), (k, x, y, z) => { const sc = sstep(0.7, 0.86, fbm3(x * 4, 0, z * 260, 3, 232)); const c = mix3(getCol(L, k), [0.2, 0.19, 0.18], 0.35 * fbm3(x * 6, 1, z * 30, 3, 233)); setCol(L, k, mix3(c, [0.85, 0.85, 0.86], sc * 0.5)); L.rough[k] = clamp01(L.rough[k] + 0.2 * fbm3(x * 9, 0, z * 9, 2, 234)); });
  each(inRect(gb, R.step), (k, x, y, z) => {
    // terrazzo: marble chips in grey cement, ground flat; the nosing rounded off pale, dirt at the back
    const chip = fbm3(x * 190, y * 190, z * 190, 2, 241), chip2 = fbm3(x * 120 + 9, y * 120, z * 120, 2, 242);
    let c = mix3(lin('#8f8c83'), lin('#a39f93'), fbm3(x * 6, y * 6, z * 6, 3, 243));
    if (chip > 0.62) c = lin('#d9d5c8'); else if (chip2 > 0.66) c = lin('#5b5a58'); else if (chip2 < 0.3) c = lin('#b28a72');
    const wear = sstep(0.006, 0.0, gb.edge[k]) * 0.4 + sstep(0.5, 0.9, fbm3(x * 1.4, 0, 3, 3, 244)) * 0.3;
    c = mix3(c, lin('#c4c1b6'), wear);
    c = mix3(c, [0.07, 0.065, 0.06], sstep(-0.02, -0.12, z) * 0.35 + (1 - gb.ao[k]) * 0.7);
    setCol(L, k, c); L.rough[k] = 0.42 + wear * 0.3; L.metal[k] = 0; L.height[k] = (chip > 0.62 ? 0.00002 : 0);
  });

  // ---- floor ----
  each(inRect(gb, R.floor), (k, x, y, z) => {
    const T = 0.3, tx = x / T, tz = z / T, ix = Math.floor(tx), iz = Math.floor(tz), fx = tx - ix, fz = tz - iz;
    const grout = Math.min(fx, 1 - fx, fz, 1 - fz) * T < 0.0035;
    const tone = hash3(ix, iz, 0, 251);
    let c = mix3(lin('#b3ab99'), lin('#c2baa8'), tone);
    c = mix3(c, lin('#a69d8a'), fbm3(x * 22, 0, z * 22, 3, 252) * 0.5);
    // speckle of the glaze
    if (fbm3(x * 300, 2, z * 300, 2, 253) > 0.72) c = mix3(c, lin('#8d8576'), 0.5);
    // the way in: glaze worn matt and pale down the middle, fading into the room
    const path = Math.exp(-Math.pow(x / 0.75, 2)) * sstep(-2.9, -0.1, z) * (0.5 + 0.5 * fbm3(x * 2, 0, z * 2, 3, 254));
    c = mix3(c, lin('#cbc5b6'), path * 0.5);
    // dirt: along the walls and in the corners (occlusion), trodden in at the door
    const dirt = clamp01((1 - gb.ao[k]) * 1.5 + sstep(0.55, 0.8, fbm3(x * 5, 0, z * 5, 4, 255)) * 0.35 + sstep(-0.5, -0.12, z) * 0.25);
    c = mix3(c, [0.08, 0.07, 0.06], dirt * 0.6);
    if (grout) c = mix3([0.11, 0.1, 0.09], [0.2, 0.19, 0.17], hash3(ix, iz, 1, 256));
    // a cracked tile and a replaced one of another batch
    if (ix === 3 && iz === -4 && Math.abs(fx - fz) < 0.02) c = [0.05, 0.05, 0.05];
    if (ix === -5 && iz === -7 && !grout) c = mix3(c, lin('#d0cabb'), 0.6);
    setCol(L, k, c);
    L.rough[k] = grout ? 0.9 : clamp01(0.22 + path * 0.35 + dirt * 0.4 + tone * 0.06);
    L.metal[k] = 0; L.height[k] = grout ? -0.0012 : 0;
  });

  // ---- walls, ceiling, the inside of the front wall, the door ----
  const plaster = (where: (k: number) => boolean, base: string, seed: number, ceil = false) => each(where, (k, x, y, z) => {
    const big = fbm3(x * 0.9, y * 0.9, z * 0.9, 3, seed), fine = fbm3(x * 60, y * 60, z * 60, 3, seed + 1);
    let c = mix3(lin(base), lin('#cfc7b0'), big * 0.45);
    if (!ceil) {
      // scuffs and hand dirt below a metre and a half, damp at the foot, trolley knocks at 0.2 m
      const scuff = sstep(1.5, 0.3, y) * sstep(0.56, 0.8, fbm3(x * 7, y * 4, z * 7, 4, seed + 2));
      c = mix3(c, lin('#8f8878'), scuff * 0.5);
      const damp = sstep(0.4, 0.04, y) * (0.3 + 0.7 * fbm3(x * 4, y * 2, z * 4, 3, seed + 3));
      c = mix3(c, lin('#7b776a'), damp * 0.6);
      const knock = Math.abs(y - 0.24) < 0.02 && fbm3(x * 30, 1, z * 30, 2, seed + 4) > 0.62;
      if (knock) { c = lin('#e9e6dc'); L.height[k] = -0.0006; }
      // tape left where notices were, and a patch painted in another white
      if (fbm3(x * 2.1, y * 2.1, z * 2.1, 2, seed + 5) > 0.78 && y > 1.2) c = mix3(c, lin('#e6e3da'), 0.7);
      const tape = fbm3(x * 9, y * 9, z * 9, 2, seed + 6);
      if (tape > 0.83 && y > 1.1 && y < 2.2) c = mix3(c, lin('#b99b56'), 0.5);
    } else {
      const ring = Math.abs(fbm3(x * 1.3, 0, z * 1.3, 3, seed + 7) - 0.5);
      const wet = sstep(0.6, 0.75, fbm3(x * 0.5 + 3, 0, z * 0.5, 2, seed + 8));
      c = mix3(c, lin('#a58b5a'), wet * (ring < 0.01 ? 0.5 : ring < 0.06 ? 0.16 : 0.05));
    }
    c = mix3(c, [0.1, 0.095, 0.085], (1 - gb.ao[k]) * 0.75);
    setCol(L, k, c);
    L.rough[k] = 0.86; L.metal[k] = 0; L.height[k] += (fine - 0.5) * 0.00012 + (big - 0.5) * 0.0003;
  });
  plaster(inRect(gb, R.wall), '#dcd6c4', 261);
  plaster(inRect(gb, R.back), '#d8d3c2', 271);
  plaster(inRect(gb, R.jamb), '#d9d4c5', 281);
  plaster(inRect(gb, R.ceiling), '#e6e3d9', 291, true);
  each(inRect(gb, R.door), (k, x, y, z) => {
    const g = fbm3(x * 4, y * 90, z * 4, 4, 301);
    let c = mix3(lin('#6b4a30'), lin('#8a6240'), g);
    c = mix3(c, lin('#4a3626'), sstep(0.5, 0.06, y) * 0.5 * fbm3(x * 20, y * 8, 1, 3, 302));
    setCol(L, k, aoMul(k, c)); L.rough[k] = 0.38 + g * 0.15; L.metal[k] = 0; L.height[k] = (g - 0.5) * 0.00005;
  });

  // ---- fittings ----
  paintedMetal(gb, L, { seed: 311, paint: lin('#dedcd3'), faded: lin('#e6e4dc'), primer: lin('#9b9c98'), dust, gloss: 0.4, fade: 0.25, substrate: 'iron', dustAmt: 0.45, splash: 0.2, chips: 22, oldCoats: 0, area: 20, where: any(R.shelfSteel, R.shelfBack) });
  each(inRect(gb, R.shelfBack), (k, x, y, z) => { const c = mix3(getCol(L, k), lin('#b9b4a2'), 0.25 + 0.3 * fbm3(x * 2, y * 2, z * 2, 3, 312)); setCol(L, k, aoMul(k, c, 0.55)); });
  each(inRect(gb, R.counter), (k, x, y, z) => {
    const [, v] = uv(k, R.counter);
    if (v > 0.81) { const n = fbm3(x * 300, y * 4, z * 300, 2, 321); setCol(L, k, [0.62 + n * 0.1, 0.63 + n * 0.1, 0.64 + n * 0.1]); L.rough[k] = 0.36; L.metal[k] = 1; return; }
    const g = fbm3(x * 5, y * 110, z * 5, 4, 322);
    let c = v > 0.58 ? mix3(lin('#d6d0c0'), lin('#c5bead'), fbm3(x * 9, y * 9, z * 9, 3, 323)) : mix3(lin('#7a5a3c'), lin('#96714c'), g);
    c = mix3(c, [0.08, 0.07, 0.06], sstep(0.25, 0.02, y - 0.04) * 0.4 * fbm3(x * 16, y * 6, z * 16, 3, 324));
    setCol(L, k, aoMul(k, c)); L.rough[k] = v > 0.58 ? 0.3 : 0.42; L.metal[k] = 0;
  });
  paintedMetal(gb, L, { seed: 331, paint: lin('#e3e2dc'), faded: lin('#e9e8e2'), primer: lin('#9b9c98'), dust, gloss: 0.5, fade: 0.2, substrate: 'iron', dustAmt: 0.5, splash: 0.3, chips: 14, oldCoats: 0, area: 4, where: inRect(gb, R.fridge) });
  each(inRect(gb, R.fridge), (k, x, y, z) => {
    const [u, v] = uv(k, R.fridge);
    if (u > 0.46 && u < 0.61) { setCol(L, k, aoMul(k, [0.022, 0.022, 0.024])); L.rough[k] = 0.4; L.metal[k] = 0; }
    else if (u >= 0.61 && v < 0.22) { const slat = (y * 55) % 1 < 0.45; setCol(L, k, slat ? [0.004, 0.004, 0.004] : [0.03, 0.03, 0.032]); L.rough[k] = 0.55; L.metal[k] = 0; L.height[k] = slat ? -0.002 : 0; }
  });
  each(inRect(gb, R.fridgeIn), (k, x, y, z) => { const c = mix3(lin('#e9edf0'), lin('#cfd6da'), fbm3(x * 6, y * 6, z * 6, 3, 341)); setCol(L, k, aoMul(k, c, 0.8)); L.rough[k] = 0.3; L.metal[k] = 0; });
  bareMetal(gb, L, { where: inRect(gb, R.steel), col: [0.62, 0.63, 0.64], rough: 0.34, seed: 9, tarnish: 0.5, brushed: 'y' });
  each(inRect(gb, R.steel), (k, x, y, z) => { const sm = sstep(0.55, 0.85, fbm3(x * 5, y * 5, z * 5, 4, 351)); const c = mix3(getCol(L, k), [0.3, 0.29, 0.27], sm * 0.4 + sstep(0.25, 0.0, y) * 0.3); setCol(L, k, c); L.rough[k] = clamp01(L.rough[k] + sm * 0.2); });

  // albedo at 2048; the normal and ORM maps carry little fine detail (the laths are geometry) and ship at 1024
  const full = compose(gb, L, 'sfront');
  const half = (im: BakedImage): BakedImage => { const c = document.createElement('canvas'); c.width = c.height = im.canvas.width / 2; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(im.canvas, 0, 0, c.width, c.height); return { ...im, canvas: c }; };
  const images = [full[0], half(full[1]), half(full[2])];
  return [...images, ...loCopies(images)];
}
const isGuideLow = (y: number) => sstep(0.5, 0.04, y);
void ({} as GBuf); void ({} as Layers);
