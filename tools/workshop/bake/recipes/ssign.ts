import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type * as THREE from 'three';
import { clamp01, fbm3, lin, mix3, sstep, surfaceData, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal } from '../finishes';
import { SSIGN_RECTS as R, streetSignGeometry } from '../../../../src/game/objects/streetSign';

// Street-name blade: dark blue-green sheeting on the two faces (the lettering is the game's own
// sign-face plane), grey paint on the edge band; sun-chalked towards the top, dirt run down from
// the top edge, dust on the top band, a knock or two on the arrises; galvanised cleat.
export function bake(): BakedImage[] {
  const at = (g: THREE.BufferGeometry, x: number) => { const c = g.clone(); c.deleteAttribute('duv'); c.translate(x, 3.4, 0); return c; };
  const geo = mergeGeometries([at(streetSignGeometry('body', 0), 0), at(streetSignGeometry('cap', 0), 3), at(streetSignGeometry('cleat', 0), 5)])!;
  const gb = surfaceData(geo, 512, { rays: 20, aoDist: 0.12 });
  const L = newLayers(gb);
  const isZinc = (k: number) => inRect(gb, R.cleat)(k) || inRect(gb, R.bolt)(k);
  const face = (k: number) => !isZinc(k) && Math.abs(gb.nor[k * 3 + 2]) > 0.7;
  const dust = lin('#8c877f');
  paintedMetal(gb, L, { seed: 71, paint: lin('#0e4a3a'), faded: lin('#2f6a58'), primer: lin('#c9ccca'), dust, gloss: 0.4, fade: 0.35, substrate: 'alu', dustAmt: 0.3, splash: 0, chips: 6, oldCoats: 0, area: 0.6, where: face });
  paintedMetal(gb, L, { seed: 73, paint: lin('#8d9294'), faded: lin('#a3a7a7'), primer: lin('#c9ccca'), dust, gloss: 0.45, fade: 0.5, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 30, oldCoats: 0, area: 0.2, where: (k) => !isZinc(k) && !face(k) });
  bareMetal(gb, L, { where: isZinc, col: [0.52, 0.54, 0.55], rough: 0.5, seed: 4, tarnish: 0.6 });
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !face(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1] - 3.4, z = gb.pos[k * 3 + 2];
    // rain carries the dust of the top band down the face in narrow runs; a paler chalked band up top
    const run = sstep(0.58, 0.8, fbm3(x * 60, 0.3, z * 3, 3, 9)) * sstep(-0.08, 0.11, y) * (0.5 + 0.5 * fbm3(x * 9, y * 40, 1, 2, 10));
    const c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.16, 0.15, 0.12], clamp01(run * 0.4));
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = clamp01(L.rough[k] + run * 0.25);
  }
  return compose(gb, L, 'ssign');
}
