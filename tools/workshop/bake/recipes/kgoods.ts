import type { BakedImage } from '../core';
import { drawGoods, goodsSurf, mapsFrom } from '../kioskArt';

// The printed stock of the kiosk: 24 bagged keyring cards, 24 enamel keyring pieces, 40 magnets,
// 16 snack bags, 8 boxes of sweets, 8 price cards and toppers (cells in
// src/game/objects/kioskGoods.ts, artwork in ../kioskArt.ts). Albedo 1024; normal and ORM 512.
export function bake(): BakedImage[] {
  return mapsFrom(drawGoods(), 'kgoods', goodsSurf, 0.93);
}
