import { toCanvas, type BakedImage } from '../core';
import { pinnaAtlas } from '../heroPinna';

// Yellow Flame pinna: 10-20 pairs of opposite oblong leaflets, 8-25 x 4-10 mm, rounded and
// notched at the tip, deep green above (FFW 3056, Kew POWO, PIER; REFS.md).
export async function bake(): Promise<BakedImage[]> {
  const S = 1024;
  const a = pinnaAtlas(S, {
    seed: 3056,
    pairs: [10, 15],
    leaflet: 0.86,
    aspect: 0.36,
    angle: 1.18,
    colour: ['#2f4a1d', '#294219', '#3a5622'],
    vein: '#5a7034',
    rachis: '#6b5a36',
    notch: 0.06,
  });
  return [
    { file: '../trees/hero/yellowFlame_leaf_a.webp', canvas: toCanvas(a.albedo, S), quality: 0.92 },
    { file: '../trees/hero/yellowFlame_leaf_n.webp', canvas: toCanvas(a.normal, S), quality: 0.92 },
    { file: '../trees/hero/yellowFlame_leaf_x.webp', canvas: toCanvas(a.aux, S), quality: 0.95 },
  ];
}
