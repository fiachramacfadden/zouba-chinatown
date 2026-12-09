import { toCanvas, type BakedImage } from '../core';
import { leafletAtlas } from '../heroLeaf';

// Angsana leaflet: ovate to elliptic, widest below the middle, rounded base, a pronounced drawn-out
// (acuminate) tip, 70-110 x 35-55 mm, glabrous, glossy dark green above (NTBG, JCU, GlobinMed;
// REFS.md). Secondary veins fine and close, looping inside the margin.
export async function bake(): Promise<BakedImage[]> {
  const S = 1024;
  const a = leafletAtlas(S, {
    seed: 3093,
    widest: 0.38,
    acumen: 0.16,
    aspect: 0.5,
    baseRound: 0.85,
    veins: 11,
    veinAngle: 0.95,
    colour: ['#41602a', '#36541f', '#536e2c'],
    vein: '#7d8f48',
    notch: 0,
  });
  return [
    { file: '../trees/hero/angsana_leaf_a.webp', canvas: toCanvas(a.albedo, S), quality: 0.92 },
    { file: '../trees/hero/angsana_leaf_n.webp', canvas: toCanvas(a.normal, S), quality: 0.92 },
    { file: '../trees/hero/angsana_leaf_x.webp', canvas: toCanvas(a.aux, S), quality: 0.95 },
  ];
}
