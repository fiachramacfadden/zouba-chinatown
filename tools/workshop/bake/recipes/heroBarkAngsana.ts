import { toCanvas, type BakedImage } from '../core';
import { barkSet, coverSet } from '../heroBark';

// Angsana (Pterocarpus indicus) bark: grey-brown, finely and shallowly fissured into long narrow
// interlacing ridges, the ridge faces flaking in small thin scales that show paler tan bark
// beneath (NParks FFW 3093, PROSEA, NUS Taxo wiki; REFS.md). One tile = 0.8 m of trunk.
export async function bake(): Promise<BakedImage[]> {
  const S = 2048;
  const set = barkSet(S, {
    seed: 3093,
    tile: 0.8,
    plates: [26, 4],
    warp: 0.45,
    fissure: 0.13,
    depth: 0.011,
    flakes: [56, 20],
    flakeFrac: 0.45,
    flakeDepth: 0.0012,
    fibre: 0.7,
    ridge: ['#857e75', '#6f675e', '#948d84'],
    fissureCol: '#3b322a',
    flakeCol: ['#9c8a76', '#8f7b66', '#a8998a'],
    stain: { col: '#6b3a26', frac: 0.035 },
  });
  const cover = coverSet(1024, 5311);
  return [
    { file: '../trees/hero/angsana_bark_a.webp', canvas: toCanvas(set.albedo, S), quality: 0.9 },
    { file: '../trees/hero/angsana_bark_n.webp', canvas: toCanvas(set.normal, S), quality: 0.92 },
    { file: '../trees/hero/angsana_bark_o.webp', canvas: toCanvas(set.orm, S), quality: 0.9 },
    { file: '../trees/hero/bark_cover.webp', canvas: toCanvas(cover, 1024), quality: 0.9 },
  ];
}
