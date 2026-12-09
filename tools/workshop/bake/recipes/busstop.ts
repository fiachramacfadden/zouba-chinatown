import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp01, fbm3, hash3, lin, mix3, scatter, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal } from '../finishes';
import { BUSSTOP, BUSSTOP_RECTS as R, busStopGeometry } from '../../../../src/game/objects/busStopKit';

// Bus shelter and pole sign. Grey powder coat on the steelwork (chalked on top, dusty on every
// ledge, splashed and scuffed in the bottom half metre), a roof sheet that carries the rain's
// dirt down its fall, a seat polished where people sit, zinc on the fasteners and the sign pole.
export function bake(): BakedImage[] {
  const place = (g: THREE.BufferGeometry, x: number, z: number) => { const c = g.clone(); c.deleteAttribute('duv'); c.translate(x, 0, z); return c; };
  const geo = mergeGeometries([place(busStopGeometry('shelter', 0), 0, 0), place(busStopGeometry('sign', 0), BUSSTOP.pole.x + 3, BUSSTOP.pole.z)])!;
  const gb = surfaceData(geo, 1024, { rays: 20, aoDist: 0.25 });
  const L = newLayers(gb);
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const dust = lin('#8c877f');
  const isZinc = any(R.bolt, R.plate, R.pole, R.clip, R.collar, R.armPlate);
  const isSteel = any(R.hoop);
  const isRoof = inRect(gb, R.roofTop), isSeam = inRect(gb, R.seam), isSoffit = inRect(gb, R.soffit), isSeat = any(R.seat, R.seatEnd);
  const isSign = any(R.signEdge, R.signFace), isCase = any(R.adFace, R.adEdge, R.infoCase);
  const isPipe = inRect(gb, R.downpipe);
  const isPanel = inRect(gb, R.panel);
  const isFrame = (k: number) => !isPanel(k) && !isZinc(k) && !isSteel(k) && !isRoof(k) && !isSeam(k) && !isSoffit(k) && !isSeat(k) && !isSign(k) && !isCase(k) && !isPipe(k);
  // structure: columns, arms, fascia, screen frames and panels, legs
  paintedMetal(gb, L, { seed: 201, paint: lin('#8a8f92'), faded: lin('#a1a5a6'), primer: lin('#b9bdbe'), dust, gloss: 0.42, fade: 0.55, substrate: 'zinc', dustAmt: 0.45, splash: 0.45, chips: 26, oldCoats: 60, area: 14, where: isFrame, wearBoost: (k) => (gb.pos[k * 3 + 1] < 1.1 ? 2.2 : 0.5) });
  paintedMetal(gb, L, { seed: 202, paint: lin('#a6aaab'), faded: lin('#b6b9b8'), primer: lin('#c9cccc'), dust, gloss: 0.45, fade: 0.4, substrate: 'alu', dustAmt: 0.4, splash: 0.5, chips: 10, oldCoats: 0, area: 5, where: isPanel });
  // roof sheets and their seams: the same grey, much more weather
  paintedMetal(gb, L, { seed: 203, paint: lin('#7d858b'), faded: lin('#8b9296'), primer: lin('#b0b4b5'), dust, gloss: 0.5, fade: 0.6, substrate: 'alu', dustAmt: 0.25, splash: 0, chips: 2, oldCoats: 0, area: 2.5, where: (k) => isRoof(k) || isSeam(k) });
  paintedMetal(gb, L, { seed: 205, paint: lin('#b9bcbb'), faded: lin('#c4c6c3'), primer: lin('#cfd1d0'), dust, gloss: 0.5, fade: 0.2, substrate: 'alu', dustAmt: 0.3, splash: 0, chips: 0, oldCoats: 0, area: 2, where: isSoffit });
  paintedMetal(gb, L, { seed: 207, paint: lin('#8b9093'), faded: lin('#9da1a3'), primer: lin('#b4b8b9'), dust, gloss: 0.36, fade: 0.4, substrate: 'alu', dustAmt: 0.35, splash: 0, chips: 30, oldCoats: 20, area: 4, where: isSeat });
  paintedMetal(gb, L, { seed: 209, paint: lin('#3c4043'), faded: lin('#565a5d'), primer: lin('#8d9193'), dust, gloss: 0.38, fade: 0.5, substrate: 'alu', dustAmt: 0.4, splash: 0.4, chips: 14, oldCoats: 0, area: 4, where: isCase });
  paintedMetal(gb, L, { seed: 211, paint: lin('#d9dad6'), faded: lin('#e2e2dd'), primer: lin('#b8bbbb'), dust, gloss: 0.4, fade: 0.4, substrate: 'alu', dustAmt: 0.4, splash: 0, chips: 6, oldCoats: 0, area: 1.6, where: isSign });
  paintedMetal(gb, L, { seed: 213, paint: lin('#7e8386'), faded: lin('#979b9c'), primer: lin('#a9aeb0'), dust, gloss: 0.5, fade: 0.5, substrate: 'alu', dustAmt: 0.5, splash: 0.3, chips: 4, oldCoats: 0, area: 0.5, where: isPipe });
  bareMetal(gb, L, { where: isZinc, col: [0.5, 0.52, 0.53], rough: 0.5, seed: 215, tarnish: 0.6 });
  bareMetal(gb, L, { where: isSteel, col: [0.62, 0.62, 0.6], rough: 0.28, seed: 217, tarnish: 0.3, brushed: 'y' });

  const S = gb.S;
  const get = (k: number): [number, number, number] => [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
  const put = (k: number, c: readonly number[]) => { L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2]; };
  const spots = scatter(gb, 60, 219, (k) => (isRoof(k) ? 1 : 0), (i) => 0.01 + 0.035 * Math.pow(hash3(i, 1, 1, 9), 2), 0.7);
  const rub = scatter(gb, 40, 221, (k) => (inRect(gb, R.seat)(k) && gb.nor[k * 3 + 1] > 0.7 ? 1 : 0), (i) => 0.02 + 0.05 * hash3(i, 2, 2, 9), 0.6);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isRoof(k) || isSeam(k)) {
      // the sheet falls to the back (-z): dirt gathers there and beside each seam, with dried
      // puddle rings and leaf stains; every sheet shares these texels, so nothing too singular
      let c = get(k);
      const back = sstep(0.4, -1.3, z);
      const wash = sstep(0.45, 0.8, fbm3(x * 5, 2, z * 1.2, 3, 223));
      // water stands against the uphill side of each seam and leaves its silt there
      const zs = (((z + 1.35) % 0.54) + 0.54) % 0.54;
      const pond = sstep(0.14, 0.02, zs) * sstep(0.0, 0.016, zs);
      c = mix3(c, [0.14, 0.135, 0.12], clamp01(back * 0.3 + wash * 0.12 + pond * 0.3 * (0.5 + fbm3(x * 9, 1, z * 9, 2, 224)) + (gb.crease[k] < 0.03 ? (1 - gb.crease[k] / 0.03) * 0.5 : 0)));
      if (spots.v[k] > 0.2) {
        const ring = sstep(0.2, 0.32, spots.v[k]) * sstep(0.6, 0.4, spots.v[k]);
        c = mix3(c, hash3(spots.id[k], 3, 3, 3) > 0.6 ? [0.13, 0.09, 0.05] : [0.2, 0.2, 0.19], ring * 0.55 + 0.12);
      }
      const lichen = sstep(0.72, 0.8, fbm3(x * 45, 3, z * 45, 3, 225)) * back;
      c = mix3(c, [0.2, 0.22, 0.17], lichen * 0.5);
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] + back * 0.15 + lichen * 0.2);
    } else if (isSoffit(k)) {
      // underside: clean but for a tide of dust at the edges and fly spots
      let c = get(k);
      c = mix3(c, [0.3, 0.29, 0.27], sstep(0.85, 1.32, Math.abs(z)) * 0.35 + sstep(0.72, 0.8, vnoise3(x * 260, 1, z * 260, 227)) * 0.12);
      put(k, c);
    } else if (inRect(gb, R.seat)(k)) {
      // seat: the coat is polished and thinned where people sit and slide, scuffed along the front edge
      const top = sstep(0.5, 0.9, gb.nor[k * 3 + 1]);
      const sit = top * (0.35 + 0.65 * sstep(0.35, 0.7, fbm3(x * 1.7, 4, z * 6, 3, 229)));
      const nose = sstep(0.35, 0.9, gb.nor[k * 3 + 2]) * sstep(0.45, 0.7, fbm3(x * 9, y * 40, 5, 3, 231));
      let c = get(k);
      c = mix3(c, lin('#a3a7a8'), clamp01(sit * 0.45));
      c = mix3(c, [0.56, 0.57, 0.58], clamp01(nose * 0.4));
      const scr = sstep(0.74, 0.8, fbm3(x * 260, 6, z * 14, 2, 233)) * top;
      c = mix3(c, [0.62, 0.63, 0.64], scr * 0.1);
      if (rub.v[k] > 0.3) c = mix3(c, [0.09, 0.09, 0.09], 0.25 * sstep(0.3, 0.7, rub.v[k]));
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] - sit * 0.14 - nose * 0.15 + scr * 0.1);
      L.metal[k] = clamp01(L.metal[k] + nose * 0.35);
      L.height[k] -= scr * 0.00004;
    } else if (inRect(gb, R.column)(k)) {
      // columns: hand height shine, tape and sticker ghosts, a dirty ring where the mop reaches
      const a = Math.atan2(x - Math.round((x + 3.9) / 2.6) * 2.6 + 3.9, z - BUSSTOP.colZ);
      let c = get(k);
      const hand = sstep(0.9, 1.15, y) * sstep(1.6, 1.3, y) * sstep(0.4, 0.7, fbm3(a * 2, y * 3, 7, 3, 235));
      const ghost = sstep(0.6, 0.62, fbm3(a * 1.6, y * 2.2, 9, 1, 237)) * sstep(1.2, 1.3, y) * sstep(1.9, 1.8, y);
      c = mix3(c, [c[0] * 1.18, c[1] * 1.18, c[2] * 1.18], ghost * 0.5);
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] - hand * 0.14 + ghost * 0.08);
    } else if (inRect(gb, R.pole)(k)) {
      // sign pole: zinc with white bloom, dirt and dog height stains at the foot
      const xx = x - BUSSTOP.pole.x - 3, zz = z - BUSSTOP.pole.z, a = Math.atan2(xx, zz);
      let c = get(k);
      const cell = hash3(Math.floor(a * 7 + vnoise3(a * 20, y * 20, 0, 2)), Math.floor(y * 40 + vnoise3(a * 20, y * 20, 4, 3)), 1, 5) - 0.5;
      c = [c[0] + cell * 0.07, c[1] + cell * 0.07, c[2] + cell * 0.07];
      const bloom = sstep(0.55, 0.8, fbm3(a * 2.5, y * 1.5, 3, 4, 239)) * 0.35;
      c = mix3(c, [0.62, 0.63, 0.62], bloom);
      const low = clamp01(sstep(0.7, 0.05, y) * (0.25 + 0.7 * fbm3(a * 5, y * 9, 1, 4, 241)));
      c = mix3(c, [0.19, 0.17, 0.14], low * 0.6);
      put(k, c);
      L.rough[k] = clamp01(L.rough[k] + bloom * 0.3 + low * 0.3);
      L.metal[k] = clamp01(L.metal[k] * (1 - bloom * 0.8 - low * 0.7));
    } else if (inRect(gb, R.adFace)(k)) {
      // inside the door frame the case is black behind the poster sheet
      const px = ((k % S) - R.adFace[0]) / R.adFace[2], py = (((k / S) | 0) - R.adFace[1]) / R.adFace[3];
      if (px > 0.07 && px < 0.93 && py > 0.045 && py < 0.955) { put(k, [0.02, 0.02, 0.022]); L.rough[k] = 0.3; L.metal[k] = 0; }
    }
  }
  return compose(gb, L, 'busstop');
}
