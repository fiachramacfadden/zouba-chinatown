import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type * as THREE from 'three';
import { clamp01, fbm3, lin, mix3, sstep, surfaceData, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal } from '../finishes';
import { SSIGN_RECTS as R, streetSignGeometry } from '../../../../src/game/objects/streetSign';

// Street-name plate: green sheeting on the two faces (the lettering is the game's own sign-face
// plane), pale grey paint on the folded edge band and on the box-section holder; light weathering
// only (a little dust on the top band, faint runs under it); zinc-plated fixings.
export function bake(): BakedImage[] {
  const at = (g: THREE.BufferGeometry, x: number) => { const c = g.clone(); c.deleteAttribute('duv'); c.translate(x, 3.4, 0); return c; };
  const geo = mergeGeometries([at(streetSignGeometry('body', 0), 0), at(streetSignGeometry('cap', 0), 3), at(streetSignGeometry('cleat', 0), 5)])!;
  const gb = surfaceData(geo, 512, { rays: 20, aoDist: 0.12 });
  const L = newLayers(gb);
  const isZinc = inRect(gb, R.bolt);
  const isHolder = inRect(gb, R.cleat);
  const face = (k: number) => !isZinc(k) && !isHolder(k) && Math.abs(gb.nor[k * 3 + 2]) > 0.7;
  const dust = lin('#8c877f');
  paintedMetal(gb, L, { seed: 71, paint: lin('#0a735a'), faded: lin('#2f8268'), primer: lin('#c9ccca'), dust, gloss: 0.4, fade: 0.2, substrate: 'alu', dustAmt: 0.2, splash: 0, chips: 2, oldCoats: 0, area: 0.6, where: face });
  paintedMetal(gb, L, { seed: 73, paint: lin('#a9adac'), faded: lin('#bdc0bf'), primer: lin('#c9ccca'), dust, gloss: 0.45, fade: 0.4, substrate: 'alu', dustAmt: 0.3, splash: 0, chips: 8, oldCoats: 0, area: 0.2, where: (k) => !isZinc(k) && !isHolder(k) && !face(k) });
  paintedMetal(gb, L, { seed: 75, paint: lin('#cfd2d0'), faded: lin('#dadcd9'), primer: lin('#c9ccca'), dust, gloss: 0.4, fade: 0.3, substrate: 'alu', dustAmt: 0.3, splash: 0, chips: 6, oldCoats: 0, area: 0.2, where: isHolder });
  bareMetal(gb, L, { where: isZinc, col: [0.52, 0.54, 0.55], rough: 0.5, seed: 4, tarnish: 0.6 });
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !face(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1] - 3.4, z = gb.pos[k * 3 + 2];
    // rain carries the dust of the top band down the face in narrow runs; a paler chalked band up top
    const run = sstep(0.58, 0.8, fbm3(x * 60, 0.3, z * 3, 3, 9)) * sstep(-0.08, 0.11, y) * (0.5 + 0.5 * fbm3(x * 9, y * 40, 1, 2, 10));
    const c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.16, 0.15, 0.12], clamp01(run * 0.15));
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = clamp01(L.rough[k] + run * 0.1);
  }
  return compose(gb, L, 'ssign');
}
