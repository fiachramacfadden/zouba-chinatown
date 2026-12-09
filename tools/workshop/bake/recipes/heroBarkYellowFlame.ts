import { toCanvas, type BakedImage } from '../core';
import { barkSet } from '../heroBark';

// Yellow Flame bark: smooth and grey (PROSEA), finely wrinkled, with rows of small pale
// horizontal lenticels; only faint shallow cracks on old trunks. One tile = 0.8 m.
export async function bake(): Promise<BakedImage[]> {
  const S = 2048;
  const set = barkSet(S, {
    seed: 3056,
    tile: 0.8,
    plates: [10, 2],
    warp: 0.35,
    fissure: 0.022,
    depth: 0.004,
    flakes: [30, 14],
    flakeFrac: 0.05,
    flakeDepth: 0.0004,
    fibre: 0.35,
    ridge: ['#a19e97', '#918e87', '#aeaaa2'],
    fissureCol: '#6a665e',
    flakeCol: ['#a39d92', '#9a9184', '#aea89d'],
    lenticels: { across: 70, along: 260, frac: 0.22, colour: '#b4ab9b' },
  });
  return [
    { file: '../trees/hero/yellowFlame_bark_a.webp', canvas: toCanvas(set.albedo, S), quality: 0.9 },
    { file: '../trees/hero/yellowFlame_bark_n.webp', canvas: toCanvas(set.normal, S), quality: 0.92 },
    { file: '../trees/hero/yellowFlame_bark_o.webp', canvas: toCanvas(set.orm, S), quality: 0.9 },
  ];
}
