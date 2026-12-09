import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp01, fbm3, hash3, lin, mix3, scatter, sstep, surfaceData, vnoise3, type BakedImage, type GBuf } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, type Layers } from '../finishes';
import { BUSROOF_RECTS as RR, BUSSTOP, BUSSTOP_RECTS as R, busStopGeometry, TOTEM } from '../../../../src/game/objects/busStopKit';

// Bus stop, two texture sets.
//   busstop: shelter steelwork, screens, cases, benches and the totem sign. Grey powder coat
//     (chalked on top, dusty on every ledge, splashed, kicked and mopped in the bottom half metre),
//     aluminium seat slats polished where people sit and scuffed along the front, tape and sticker
//     remains on the columns, zinc on the fasteners.
//   busroof: the whole roof on its own texels (no part of it repeats): a sheet deck that carries
//     the rain's dirt down its fall, a soffit of linear strips with a dust tide and water marks
//     creeping in from the edges, a fascia streaked under its capping, the light fittings.
type Rect4 = readonly [number, number, number, number];
const helpers = (gb: GBuf, L: Layers) => ({
  any: (...rs: Rect4[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); },
  get: (k: number): [number, number, number] => [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]],
  put: (k: number, c: readonly number[]) => { L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2]; },
});
const strip = (g: THREE.BufferGeometry) => { const c = g.clone(); c.deleteAttribute('duv'); return c; };
const dust = lin('#8c877f');

function bakeMain(): BakedImage[] {
  // the totem is baked standing clear of the shelter (3 m further along) so neither shades the other
  const TX = BUSSTOP.pole.x + 3, TZ = BUSSTOP.pole.z;
  const sign = strip(busStopGeometry('sign', 0));
  sign.translate(TX, 0, TZ);
  const geo = mergeGeometries([strip(busStopGeometry('shelter', 0)), sign])!;
  const gb = surfaceData(geo, 1024, { rays: 20, aoDist: 0.25 });
  const L = newLayers(gb);
  const { any, get, put } = helpers(gb, L);
  const isZinc = any(R.bolt, R.plate, R.clip, R.collar, R.bearer);
  const isSteel = any(R.hoop);
  const isSeat = any(R.seatA, R.seatB, R.seatEnd);
  const isCase = any(R.adFace, R.adEdge, R.infoCase, R.tcase, R.bar);
  const isPipe = any(R.downpipe, R.conduit);
  const isPanel = any(R.panel0, R.panel1, R.panel2);
  const isPost = any(R.tpost, R.cap);
  const isBody = inRect(gb, R.tbody), isStrip = inRect(gb, R.tstrip), isBase = inRect(gb, R.tbase);
  const isColumn = any(R.columnA, R.columnB);
  const isFrame = (k: number) => !isPanel(k) && !isZinc(k) && !isSteel(k) && !isSeat(k) && !isCase(k) && !isPipe(k) && !isPost(k) && !isBody(k) && !isStrip(k) && !isBase(k);
  // structure: columns, screen frames, legs
  paintedMetal(gb, L, { seed: 201, paint: lin('#868b8e'), faded: lin('#9da1a2'), primer: lin('#b9bdbe'), dust, gloss: 0.42, fade: 0.55, substrate: 'zinc', dustAmt: 0.45, splash: 0.45, chips: 30, oldCoats: 60, area: 12, where: isFrame, wearBoost: (k) => (gb.pos[k * 3 + 1] < 1.1 ? 2.2 : 0.5) });
  paintedMetal(gb, L, { seed: 202, paint: lin('#a6aaab'), faded: lin('#b6b9b8'), primer: lin('#c9cccc'), dust, gloss: 0.45, fade: 0.4, substrate: 'alu', dustAmt: 0.4, splash: 0.5, chips: 10, oldCoats: 0, area: 9, where: isPanel });
  // seat slats: clear-anodised aluminium, satin
  paintedMetal(gb, L, { seed: 207, paint: lin('#9ea3a5'), faded: lin('#aeb2b3'), primer: lin('#c4c7c8'), dust, gloss: 0.34, fade: 0.3, substrate: 'alu', dustAmt: 0.3, splash: 0, chips: 22, oldCoats: 0, area: 4, where: isSeat });
  paintedMetal(gb, L, { seed: 209, paint: lin('#3c4043'), faded: lin('#565a5d'), primer: lin('#8d9193'), dust, gloss: 0.38, fade: 0.5, substrate: 'alu', dustAmt: 0.4, splash: 0.4, chips: 14, oldCoats: 0, area: 6, where: isCase });
  paintedMetal(gb, L, { seed: 213, paint: lin('#7e8386'), faded: lin('#979b9c'), primer: lin('#a9aeb0'), dust, gloss: 0.5, fade: 0.5, substrate: 'alu', dustAmt: 0.5, splash: 0.3, chips: 4, oldCoats: 0, area: 0.8, where: isPipe });
  // totem: silver-grey posts, a dark blue body behind the printed plates, a dark red reflector strip
  paintedMetal(gb, L, { seed: 219, paint: lin('#9a9e9d'), faded: lin('#aeb1af'), primer: lin('#c2c5c4'), dust, gloss: 0.4, fade: 0.45, substrate: 'alu', dustAmt: 0.4, splash: 0.5, chips: 16, oldCoats: 0, area: 1.7, where: isPost, wearBoost: (k) => (gb.pos[k * 3 + 1] < 1.0 ? 2.5 : 0.6) });
  paintedMetal(gb, L, { seed: 221, paint: lin('#15455a'), faded: lin('#2d586a'), primer: lin('#8d9193'), dust, gloss: 0.4, fade: 0.4, substrate: 'alu', dustAmt: 0.35, splash: 0, chips: 4, oldCoats: 0, area: 1.8, where: isBody });
  paintedMetal(gb, L, { seed: 223, paint: lin('#6a1d1f'), faded: lin('#7c3432'), primer: lin('#8d9193'), dust, gloss: 0.22, fade: 0.4, substrate: 'alu', dustAmt: 0.4, splash: 0, chips: 2, oldCoats: 0, area: 0.1, where: isStrip });
  bareMetal(gb, L, { where: isZinc, col: [0.5, 0.52, 0.53], rough: 0.5, seed: 215, tarnish: 0.6 });
  bareMetal(gb, L, { where: isBase, col: [0.6, 0.61, 0.6], rough: 0.42, seed: 216, tarnish: 0.7 });
  bareMetal(gb, L, { where: isSteel, col: [0.62, 0.62, 0.6], rough: 0.28, seed: 217, tarnish: 0.3, brushed: 'y' });

  const S = gb.S;
  const isSlat = any(R.seatA, R.seatB);
  const rub = scatter(gb, 70, 221, (k) => (isSlat(k) && gb.nor[k * 3 + 1] > 0.7 ? 1 : 0), (i) => 0.015 + 0.05 * hash3(i, 2, 2, 9), 0.6);
  const gum = scatter(gb, 9, 227, (k) => (isSlat(k) && gb.nor[k * 3 + 1] > 0.7 ? 1 : 0), (i) => 0.008 + 0.008 * hash3(i, 4, 2, 9), 0.5);
  // what is left of notices taped to the columns: (column set, angle, height, width in radians, height in m, kind)
  const stickers: [number, number, number, number, number, 'paper' | 'tape' | 'ghost'][] = [
    [0, 0.5, 1.52, 1.5, 0.2, 'paper'], [0, 0.4, 1.74, 0.5, 0.03, 'tape'], [0, 1.5, 1.74, 0.5, 0.03, 'tape'], [0, -1.2, 1.2, 1.3, 0.16, 'ghost'],
    [1, -0.3, 1.45, 1.4, 0.21, 'ghost'], [1, 1.1, 1.66, 0.45, 0.028, 'tape'], [1, 2.2, 1.05, 0.9, 0.1, 'paper'], [1, -1.6, 1.58, 0.4, 0.03, 'tape'],
  ];
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isSlat(k)) {
      // seat: the finish is polished where people sit and slide, scuffed along the front slat, with
      // bag-stud scratches along the length, black rubber rubs and a few trodden gum spots
      const top = sstep(0.5, 0.9, gb.nor[k * 3 + 1]);
      const sit = top * (0.3 + 0.7 * sstep(0.35, 0.7, fbm3(x * 1.9, 4, z * 6, 3, 229)));
      const front = sstep(-0.86, -0.78, z);
      const nose = (sstep(0.35, 0.9, gb.nor[k * 3 + 2]) + top * front * 0.6) * sstep(0.4, 0.7, fbm3(x * 9, y * 40, 5, 3, 231));
      let c = get(k);
      c = mix3(c, lin('#b4b8b9'), clamp01(sit * 0.4));
      c = mix3(c, [0.6, 0.61, 0.62], clamp01(nose * 0.45));
      const scr = sstep(0.7, 0.78, fbm3(x * 260, 6, z * 12, 2, 233)) * top;
      const long = sstep(0.82, 0.86, fbm3(x * 3, 8, z * 420, 2, 234)) * top;
      c = mix3(c, [0.68, 0.69, 0.7], scr * 0.14 + long * 0.22);
      if (rub.v[k] > 0.3) c = mix3(c, [0.07, 0.07, 0.07], 0.3 * sstep(0.3, 0.7, rub.v[k]));
      if (gum.v[k] > 0.35) c = mix3(c, hash3(gum.id[k], 1, 1, 1) > 0.5 ? [0.1, 0.1, 0.1] : [0.42, 0.4, 0.36], 0.8);
      // dirt in the gaps between the slats and on their sides
      const side = 1 - top;
      c = mix3(c, [0.1, 0.095, 0.085], clamp01(side * 0.35 * (0.5 + fbm3(x * 12, y * 30, z * 30, 2, 235))));
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] - sit * 0.12 - nose * 0.14 + scr * 0.1 + long * 0.12 + (gum.v[k] > 0.35 ? 0.3 : 0));
      L.metal[k] = clamp01(Math.max(L.metal[k], 0.55 + sit * 0.2 + nose * 0.25) * (gum.v[k] > 0.35 ? 0 : 1) * (1 - side * 0.3));
      L.height[k] -= (scr + long) * 0.00004;
      if (gum.v[k] > 0.35) L.height[k] += 0.0006 * sstep(0.35, 0.8, gum.v[k]);
    } else if (isColumn(k)) {
      // columns: hand-height shine, paper, tape and glue ghosts of old notices, a tide mark from the mop
      const cxn = Math.round((x + 3.9) / 2.6) * 2.6 - 3.9;
      const set = Math.round((cxn + 3.9) / 2.6) % 2;
      const a = Math.atan2(x - cxn, z - BUSSTOP.colZ);
      let c = get(k);
      const hand = sstep(0.9, 1.15, y) * sstep(1.6, 1.3, y) * sstep(0.4, 0.7, fbm3(a * 2, y * 3, 7 + set, 3, 235));
      let dr = -hand * 0.14, dh = 0;
      for (const [cs, a0, y0, aw, hh, kind] of stickers) {
        if (cs !== set) continue;
        let da = a - a0;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const u = da / aw + 0.5, v = (y - y0) / hh + 0.5;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const edge = Math.min(u, 1 - u) * aw * BUSSTOP.rCol, edgeV = Math.min(v, 1 - v) * hh;
        const rim = sstep(0.004, 0.0, Math.min(edge, edgeV));
        if (kind === 'paper') {
          // a notice torn away: white paper survives where the glue held (corners, a ragged band)
          const torn = fbm3(a * 9, y * 26, 3 + a0, 3, 241) + Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 0.5;
          if (torn > 0.62) { c = mix3([0.72, 0.71, 0.66], [0.42, 0.4, 0.35], sstep(0.66, 0.62, torn) * 0.6 + fbm3(a * 40, y * 90, 1, 2, 243) * 0.3); dr = 0.3; dh = 0.00012; }
          else { c = mix3(c, [0.5, 0.48, 0.4], 0.22); dr = 0.12; }
        } else if (kind === 'tape') {
          c = mix3(c, [0.46, 0.4, 0.24], 0.5 + rim * 0.3); dr = -0.18; dh = 0.00008;
        } else {
          // only the outline of dirt that gathered round a sheet, and cleaner paint inside it
          c = mix3(c, [c[0] * 1.14, c[1] * 1.14, c[2] * 1.14], 0.6);
          c = mix3(c, [0.16, 0.15, 0.13], rim * 0.5);
        }
      }
      const tide = sstep(0.0, 0.03, Math.abs(y - 0.19 - 0.02 * fbm3(a * 3, 1, set, 2, 245))) < 1 ? 0.25 : 0;
      const foot = sstep(0.45, 0.1, y) * (0.3 + 0.7 * fbm3(a * 4, y * 8, set * 5, 3, 247));
      c = mix3(c, [0.12, 0.11, 0.1], clamp01(tide * 0.4 + foot * 0.45));
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] + dr + foot * 0.2);
      L.height[k] += dh;
    } else if (isPost(k) && inRect(gb, R.tpost)(k)) {
      // totem posts: a blue line down the outer side (photographed), dirt and scuffs at the foot
      const lz = z - TZ;
      let c = get(k);
      const outer = Math.abs(gb.nor[k * 3 + 2]) > 0.8 && Math.abs(lz) > TOTEM.W / 2 - 0.01;
      if (outer && Math.abs(x - TX - 0.012) < 0.004 && y > 0.06) { c = mix3(c, lin('#1c7fc0'), 0.92); L.rough[k] = 0.45; L.metal[k] = 0; }
      const low = clamp01(sstep(0.6, 0.03, y) * (0.25 + 0.75 * fbm3(x * 14, y * 9, z * 14, 4, 249)));
      c = mix3(c, [0.15, 0.135, 0.115], low * 0.62);
      const scuff = sstep(0.62, 0.7, fbm3(x * 30, y * 5, z * 30, 3, 251)) * sstep(1.2, 0.2, y);
      c = mix3(c, [0.08, 0.08, 0.085], scuff * 0.35);
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] + low * 0.3);
    } else if (isBase(k)) {
      const c = mix3(get(k), [0.13, 0.12, 0.1], clamp01(0.25 + 0.5 * fbm3(x * 30, y * 60, z * 30, 3, 253) * sstep(0.03, 0.0, y)));
      put(k, c);
    } else if (isPanel(k)) {
      // screen panels: rain splash and shoe marks low down, a dust shelf line over the bottom rail, hand smears at the top
      let c = get(k);
      const low = sstep(0.75, 0.3, y) * (0.25 + 0.75 * fbm3(x * 5, y * 7, 2, 4, 255));
      const drips = sstep(0.55, 0.75, fbm3(x * 55, y * 1.5, 4, 3, 257)) * sstep(1.02, 0.6, y) * 0.5;
      const shoe = sstep(0.8, 0.86, fbm3(x * 7, y * 22, 6, 2, 259)) * sstep(0.62, 0.34, y);
      c = mix3(c, [0.17, 0.16, 0.14], clamp01(low * 0.4 + drips * 0.22));
      c = mix3(c, [0.05, 0.05, 0.055], shoe * 0.5);
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] + low * 0.2);
    } else if (inRect(gb, R.adFace)(k)) {
      // inside the door frame the case is black behind the poster sheet
      const px = ((k % S) - R.adFace[0]) / R.adFace[2], py = (((k / S) | 0) - R.adFace[1]) / R.adFace[3];
      if (px > 0.07 && px < 0.93 && py > 0.045 && py < 0.955) { put(k, [0.02, 0.02, 0.022]); L.rough[k] = 0.3; L.metal[k] = 0; }
    } else if (inRect(gb, R.leg)(k) || inRect(gb, R.seatLeg)(k)) {
      // feet: a dark wet-dirt collar where water stands round each leg
      const low = sstep(0.14, 0.0, y) * (0.4 + 0.6 * fbm3(x * 30, y * 30, z * 30, 3, 261));
      put(k, mix3(get(k), [0.09, 0.085, 0.075], clamp01(low * 0.75)));
      L.rough[k] = clamp01(L.rough[k] + low * 0.25);
    }
  }
  return compose(gb, L, 'busstop');
}

function bakeRoof(): BakedImage[] {
  const gb = surfaceData(strip(busStopGeometry('roof', 0)), 1024, { rays: 20, aoDist: 0.3 });
  const L = newLayers(gb);
  const { any, get, put } = helpers(gb, L);
  const isRoof = inRect(gb, RR.roofTop), isSeam = any(RR.seam0, RR.seam1, RR.seam2, RR.seam3), isSoffit = inRect(gb, RR.soffit);
  const isFascia = any(RR.fasciaF, RR.fasciaB, RR.endL, RR.endR);
  const isArm = any(RR.arm);
  const isZinc = any(RR.armPlate, RR.bolt, RR.saddle);
  const isClip = inRect(gb, RR.lampClip);
  const isLamp = any(RR.lampBody, RR.jbox), isConduit = inRect(gb, RR.conduit), isFlex = inRect(gb, RR.flex);
  // deck and seams: a blue-grey coil coat, much weather
  paintedMetal(gb, L, { seed: 303, paint: lin('#737d85'), faded: lin('#868e94'), primer: lin('#b0b4b5'), dust, gloss: 0.5, fade: 0.6, substrate: 'alu', dustAmt: 0.25, splash: 0, chips: 2, oldCoats: 0, area: 26, where: (k) => isRoof(k) || isSeam(k) });
  paintedMetal(gb, L, { seed: 305, paint: lin('#c3c6c4'), faded: lin('#cccecb'), primer: lin('#d4d6d5'), dust, gloss: 0.5, fade: 0.2, substrate: 'alu', dustAmt: 0.3, splash: 0, chips: 0, oldCoats: 0, area: 24, where: isSoffit });
  paintedMetal(gb, L, { seed: 307, paint: lin('#b4b7b6'), faded: lin('#c0c2c0'), primer: lin('#cfd1d0'), dust, gloss: 0.45, fade: 0.5, substrate: 'alu', dustAmt: 0.4, splash: 0, chips: 6, oldCoats: 0, area: 4, where: isFascia });
  paintedMetal(gb, L, { seed: 309, paint: lin('#868b8e'), faded: lin('#9da1a2'), primer: lin('#b9bdbe'), dust, gloss: 0.42, fade: 0.4, substrate: 'zinc', dustAmt: 0.45, splash: 0, chips: 6, oldCoats: 30, area: 3, where: isArm });
  // fittings: grey polycarbonate bodies yellowing a little, light grey PVC conduit, black flexible tails
  paintedMetal(gb, L, { seed: 311, paint: lin('#b3b1a6'), faded: lin('#c2bfb0'), primer: lin('#b3b1a6'), dust, gloss: 0.5, fade: 0.5, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 0, oldCoats: 0, area: 1.2, where: isLamp });
  paintedMetal(gb, L, { seed: 313, paint: lin('#b9bbb8'), faded: lin('#c6c7c2'), primer: lin('#b9bbb8'), dust, gloss: 0.5, fade: 0.4, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 0, oldCoats: 0, area: 0.9, where: isConduit });
  paintedMetal(gb, L, { seed: 315, paint: lin('#1b1b1c'), faded: lin('#2a2a2b'), primer: lin('#1b1b1c'), dust, gloss: 0.55, fade: 0.3, substrate: 'alu', dustAmt: 0.6, splash: 0, chips: 0, oldCoats: 0, area: 0.2, where: isFlex });
  bareMetal(gb, L, { where: isZinc, col: [0.5, 0.52, 0.53], rough: 0.5, seed: 317, tarnish: 0.6 });
  bareMetal(gb, L, { where: isClip, col: [0.66, 0.66, 0.64], rough: 0.3, seed: 319, tarnish: 0.3 });

  const S = gb.S, hd = BUSSTOP.depth / 2, hl = BUSSTOP.L / 2;
  const spots = scatter(gb, 170, 321, (k) => (isRoof(k) ? 1 : 0), (i) => 0.012 + 0.06 * Math.pow(hash3(i, 1, 1, 9), 2), 0.7);
  const birds = scatter(gb, 26, 323, (k) => (isRoof(k) ? 1 : 0), (i) => 0.008 + 0.022 * hash3(i, 3, 1, 9), 0.85);
  const leaves = scatter(gb, 60, 325, (k) => (isRoof(k) ? 1 + sstep(0, -1.3, gb.pos[k * 3 + 2]) * 3 : 0), (i) => 0.012 + 0.02 * hash3(i, 5, 1, 9), 0.5);
  const flies = scatter(gb, 150, 327, (k) => (isSoffit(k) ? 1 : 0), (i) => 0.0025 + 0.004 * hash3(i, 7, 1, 9), 0.4);
  const marks = scatter(gb, 16, 329, (k) => (isSoffit(k) ? 0.2 + sstep(0.7, 1.3, Math.abs(gb.pos[k * 3 + 2])) * 3 : 0), (i) => 0.03 + 0.09 * hash3(i, 9, 1, 9), 0.75);
  const Lm = BUSSTOP.lamps;
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isRoof(k) || isSeam(k)) {
      // the sheet falls to the back (-z): dirt gathers there and against the uphill side of each
      // seam; every part of the deck is its own, so the marks are singular: dried puddles with a
      // silt rim, leaves and their tannin stains, bird lime, lichen at the gutter edge, the long
      // clean tracks where rain runs off the seams' end
      let c = get(k);
      const back = sstep(0.5, -1.3, z);
      const broad = fbm3(x * 0.55, 2, z * 0.9, 4, 331); // metre-scale unevenness: no two bays alike
      const wash = sstep(0.42, 0.75, fbm3(x * 4, 2, z * 1.1, 3, 333));
      const zs = (((z + 1.35) % 0.54) + 0.54) % 0.54;
      const pond = sstep(0.16, 0.02, zs) * sstep(0.0, 0.016, zs) * (0.35 + 0.65 * sstep(0.35, 0.65, fbm3(x * 1.3, 7, z * 0.5, 3, 335)));
      const track = sstep(0.78, 0.9, fbm3(x * 26, 5, z * 0.7, 2, 337)) * (0.4 + 0.6 * back);
      c = mix3(c, [0.13, 0.125, 0.11], clamp01(back * 0.26 + (broad - 0.45) * 0.42 + wash * 0.1 + pond * 0.34 + (gb.crease[k] < 0.03 ? (1 - gb.crease[k] / 0.03) * 0.5 : 0)));
      c = mix3(c, [c[0] * 1.25, c[1] * 1.25, c[2] * 1.26], track * 0.5);
      if (spots.v[k] > 0.2) {
        const ring = sstep(0.2, 0.3, spots.v[k]) * sstep(0.62, 0.4, spots.v[k]);
        const inner = sstep(0.5, 0.8, spots.v[k]);
        c = mix3(c, hash3(spots.id[k], 3, 3, 3) > 0.6 ? [0.13, 0.09, 0.05] : [0.22, 0.22, 0.2], ring * 0.55 + inner * 0.16);
      }
      if (leaves.v[k] > 0.45) {
        const hsh = hash3(leaves.id[k], 2, 5, 3);
        c = mix3(c, hsh > 0.5 ? [0.2, 0.12, 0.04] : [0.16, 0.17, 0.06], sstep(0.45, 0.6, leaves.v[k]) * (hsh > 0.25 ? 0.85 : 0.3));
      }
      if (birds.v[k] > 0.3) c = mix3(c, [0.72, 0.72, 0.68], sstep(0.3, 0.55, birds.v[k]) * 0.8);
      const lichen = sstep(0.7, 0.8, fbm3(x * 45, 3, z * 45, 3, 339)) * sstep(-0.9, -1.3, z);
      c = mix3(c, [0.2, 0.23, 0.15], lichen * 0.6);
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] + back * 0.15 + lichen * 0.2 + (broad - 0.5) * 0.2 - track * 0.1);
    } else if (isSoffit(k)) {
      // underside: each strip a shade its own; a tide of dust towards the open edges; fly spots;
      // brown water marks where rain blows in or seeps at a joint; soot and web round each fitting
      let c = get(k);
      const si = Math.floor(((z + hd - 0.02) / (BUSSTOP.depth - 0.04)) * 9);
      const tone = 1 + (hash3(si, 4, 4, 11) - 0.5) * 0.05;
      c = [c[0] * tone, c[1] * tone, c[2] * tone * 0.995];
      const edgeD = Math.min(hd - Math.abs(z), hl - Math.abs(x));
      const tide = sstep(0.5, 0.02, edgeD) * (0.4 + 0.6 * fbm3(x * 2.2, 1, z * 2.2, 3, 341));
      c = mix3(c, [0.3, 0.285, 0.26], tide * 0.42);
      if (flies.v[k] > 0.4) c = mix3(c, [0.1, 0.09, 0.08], 0.4);
      if (marks.v[k] > 0.15) {
        const ring = sstep(0.15, 0.24, marks.v[k]) * sstep(0.5, 0.3, marks.v[k]);
        c = mix3(c, [0.36, 0.27, 0.15], ring * 0.5 + sstep(0.3, 0.9, marks.v[k]) * 0.14);
      }
      let near = 0;
      for (const lx of Lm.x) near = Math.max(near, sstep(0.16, 0.0, Math.max(Math.abs(x - lx) - Lm.len / 2, 0) + Math.max(Math.abs(z - Lm.z) - 0.05, 0)));
      c = mix3(c, [0.2, 0.19, 0.17], near * 0.3 * (0.4 + 0.6 * fbm3(x * 20, 1, z * 20, 3, 343)));
      // gap between strips: in shadow
      const deep = sstep(0.001, 0.006, y - soffitTop(z));
      c = mix3(c, [0.015, 0.015, 0.015], deep * 0.92);
      put(k, c);
    } else if (isFascia(k)) {
      // fascia: black streaks run down from the capping at each joint and wherever water tips over;
      // green algae along the drip lip on the low (back) side
      let c = get(k);
      const along = Math.abs(gb.nor[k * 3 + 2]) > 0.5 ? x : z;
      const topY = roofTopY(z);
      const down = clamp01((topY + 0.018 - y) / 0.17);
      const streak = sstep(0.55, 0.8, fbm3(along * 38, 3, 1, 3, 345)) * sstep(1.0, 0.1, down) * (0.5 + 0.5 * fbm3(along * 3, 9, 2, 2, 347));
      const joint = sstep(0.012, 0.0, Math.abs((((along + 4.5) % 1.5) + 1.5) % 1.5 - 0.75)) * 0.7;
      const lip = sstep(0.75, 1.0, down);
      c = mix3(c, [0.09, 0.09, 0.085], clamp01(streak * 0.5 + joint * (0.3 + 0.4 * sstep(1, 0.2, down)) + lip * 0.25));
      if (z < -1) c = mix3(c, [0.17, 0.22, 0.12], lip * 0.5 * fbm3(x * 9, 1, 1, 3, 349));
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] + streak * 0.25);
      L.height[k] -= joint * 0.0003;
    } else if (isLamp(k)) {
      // dead insects' dust on the upper ledges, a yellower shade on the sun side
      const c = mix3(get(k), [0.62, 0.56, 0.38], 0.12 + 0.1 * fbm3(x * 14, y * 40, z * 14, 2, 351));
      put(k, c);
    }
  }
  return compose(gb, L, 'busroof');
}
/** height of the roof's top surface and of its soffit above z */
const slope = Math.atan2(BUSSTOP.yFront - BUSSTOP.yBack, 2.5);
const roofTopY = (z: number) => (BUSSTOP.yBack + BUSSTOP.yFront) / 2 + 0.07 + z * Math.tan(slope);
const soffitTop = (z: number) => roofTopY(z) - BUSSTOP.roofT / Math.cos(slope);

export function bake(): BakedImage[] {
  return [...bakeMain(), ...bakeRoof()];
}
