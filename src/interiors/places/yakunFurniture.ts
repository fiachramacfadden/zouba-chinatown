// Ya Kuan: tables, stools, the order counter and what stands on it, the queue rail. Positions are the
// room's existing layout (yakunDims.ts, layout() in yakun.ts): nothing has moved.
import { cardReader, cardStand, napkinBox, railBelt, railPost, strawBox, till, trayStack } from '../room/counterKit';
import { DECAL, decalFlat } from '../room/decals';
import { fl } from '../room/fixtures';
import { counter, pedestalTable, timberStool, wobbleShim } from '../room/furniture';
import { boxUp, M, type P2, type RoomKit } from '../room/geo';
import { KIT } from '../room/kitAtlas';
import { lcg } from '../room/noise';
import { LEFT_STOOL_X, LEFT_TABLE_X, RIGHT_STOOL_X, RIGHT_TABLE_X, TABLE_T, W, WT } from './yakunDims';
import { YK } from './yakunSet';

const FY = 0.015; // finished floor
export const COUNTER_TOP = FY + 1.0;
export const BAR_TABLE: P2 = [2.4, 9.7];
export const BAR_STOOLS: P2[] = [[2.1, 9.0], [2.7, 9.0], [2.1, 10.4], [2.7, 10.4]];
/** queue rail posts (also in layout() as low solids) */
export const RAIL: [P2, P2] = [[1.7, 8.38], [1.7, 9.28]];

export function buildFurniture(kit: RoomKit) {
  const near = kit.lod === 0;
  const rnd = lcg(44);
  const TOP = { w: 0.6, d: 1.2, h: 0.75, top: YK.tableTop };
  // dining tables along both walls: the same top turned end for end so no two neighbours match
  TABLE_T.forEach((t, i) => {
    pedestalTable(kit, M(LEFT_TABLE_X, FY, t, i % 2 ? Math.PI : 0), TOP);
    pedestalTable(kit, M(RIGHT_TABLE_X, FY, t, i % 2 ? 0 : Math.PI), TOP);
    for (const dz of [-0.3, 0.3]) {
      // stools as people leave them: a few degrees off, one or two pulled out
      const tones = ['#ffffff', '#f0e6e0', '#e4d8d0', '#fff4ea'];
      timberStool(kit, M(LEFT_STOOL_X + (rnd() - 0.5) * 0.05, FY, t + dz + (rnd() - 0.5) * 0.04, (i + dz) * 0.07 + (rnd() - 0.5) * 0.25), 0.46, YK.stoolSeat, tones[Math.floor(rnd() * 4)]);
      timberStool(kit, M(RIGHT_STOOL_X + (rnd() - 0.5) * 0.05, FY, t + dz + (rnd() - 0.5) * 0.04, -(i + dz) * 0.05 + (rnd() - 0.5) * 0.25), 0.46, YK.stoolSeat, tones[Math.floor(rnd() * 4)]);
    }
    if (near) for (const x of [LEFT_TABLE_X, RIGHT_TABLE_X]) decalFlat(kit, DECAL.blob, x, FY + 0.0012, t, 0.75, 0.75, '#0e0b08', 0.5);
  });
  wobbleShim(kit, LEFT_TABLE_X + 0.2, TABLE_T[2] + 0.2, 0.5);
  wobbleShim(kit, RIGHT_TABLE_X - 0.2, TABLE_T[4] - 0.2, -0.3);
  // the bar table by the counter and its four tall stools
  pedestalTable(kit, M(BAR_TABLE[0], FY, BAR_TABLE[1], Math.PI / 2), { ...TOP, h: 1.05 });
  BAR_STOOLS.forEach(([x, z], k) => timberStool(kit, M(x, FY, z, (k - 1.5) * 0.12), 0.76, YK.stoolSeat));
  if (near) decalFlat(kit, DECAL.blob, BAR_TABLE[0], FY + 0.0012, BAR_TABLE[1], 0.8, 0.8, '#0e0b08', 0.5);

  // ---- the order counter: the front run across the room and its return along the kitchen
  const XR = W - WT;
  counter(kit, { x0: 1.9, z0: 7.6, x1: XR, z1: 8.2, fronts: ['+z', '-x'], front: YK.counterFront, top: YK.steelTop, band: KIT.maroon, y: FY });
  counter(kit, { x0: 1.9, z0: 5.4, x1: 2.5, z1: 7.6, fronts: ['-x'], front: YK.counterFront, top: YK.steelTop, band: KIT.maroon, y: FY });
  if (kit.lod < 2) {
    // warm strip light under the front's overhang, as the shop has it
    kit.add('lamp', boxUp(XR - 1.95, 0.012, 0.02), M((1.95 + XR) / 2, FY + 0.098, 8.165));
    if (near) {
      decalFlat(kit, DECAL.strip, (1.9 + XR) / 2, FY + 0.0015, 8.31, XR - 1.9, 0.3, '#0e0b08', 0.5, Math.PI);
      decalFlat(kit, DECAL.strip, 1.79, FY + 0.0015, 6.8, 2.8, 0.3, '#0e0b08', 0.5, -Math.PI / 2);
    }
  }
  const CT = COUNTER_TOP;
  till(kit, M(2.42, CT, 7.86), YK.tillScreen);
  cardReader(kit, M(2.86, CT, 8.06, 0.15), YK.reader);
  cardStand(kit, M(3.08, CT, 8.1, -0.1), YK.qr);
  napkinBox(kit, M(3.5, CT, 8.05, 0.08));
  strawBox(kit, M(3.84, CT, 8.04, -0.05));
  trayStack(kit, M(2.2, CT, 6.55, Math.PI / 2), YK.tray, 8);
  trayStack(kit, M(2.2, CT, 6.05, Math.PI / 2 + 0.04), YK.tray, 5, '#d8d0c8');
  if (near) for (const [x, z, w, d] of [[2.42, 7.86, 0.5, 0.5], [3.5, 8.05, 0.2, 0.17], [3.84, 8.04, 0.3, 0.16], [2.86, 8.06, 0.14, 0.14], [2.2, 6.55, 0.36, 0.46], [2.2, 6.05, 0.36, 0.46]]) decalFlat(kit, DECAL.box, x, CT + 0.0008, z, w, d, '#0a0a0a', 0.45);
  // ---- queue rail: two posts and a belt, keeping the queue out of the aisle
  for (const p of RAIL) {
    railPost(kit, M(p[0], FY, p[1]));
    if (near) decalFlat(kit, DECAL.blob, p[0], FY + 0.0012, p[1], 0.5, 0.5, '#0e0b08', 0.55);
  }
  railBelt(kit, RAIL[0], RAIL[1]);
  void fl;
}
