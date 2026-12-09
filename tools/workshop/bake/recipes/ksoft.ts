import type { BakedImage } from '../core';
import { drawSoft, mapsFrom, softSurf } from '../kioskArt';

// The soft stock of the kiosk: 16 fan leaves, 12 tote bags, 12 T-shirts, 16 plush faces with 12
// furs, 10 charm pendants, 4 paper lantern skins, threads, cords and bamboo (cells in
// src/game/objects/kioskGoods.ts, artwork in ../kioskArt.ts). Albedo 1024; normal and ORM 512.
export function bake(): BakedImage[] {
  return mapsFrom(drawSoft(), 'ksoft', softSurf, 0.93);
}
