// Ya Kuan: the room's own regions of the object atlas (rows 384 and below; the standard materials and
// fittings above them are room/kitAtlas.ts).
import type { AtlasBake, Reg } from '../room/bake';
import { paintQr, paintReader, paintTillScreen, paintTray } from '../room/counterKit';
import { paintCounterFront, paintSteelTop, paintStoolSeat, paintTableTop } from '../room/furniture';

const R = (x: number, y: number, w: number, h: number): Reg => ({ x, y, w, h });
export const YK = {
  tableTop: R(0, 384, 320, 640),
  stoolSeat: R(320, 384, 128, 128),
  counterFront: R(448, 384, 256, 192),
  steelTop: R(704, 384, 256, 128),
  tray: R(704, 512, 128, 96),
  tillScreen: R(832, 512, 160, 104),
  reader: R(320, 512, 64, 128),
  qr: R(320, 640, 96, 128),
};

export function paintSet(bk: AtlasBake) {
  paintTableTop(bk, YK.tableTop, 7);
  paintStoolSeat(bk, YK.stoolSeat, 3);
  paintCounterFront(bk, YK.counterFront, 5);
  paintSteelTop(bk, YK.steelTop, 9);
  paintTray(bk, YK.tray, '#4a332a');
  paintTillScreen(bk, YK.tillScreen, [['A  Kaya Butter Set', '6.30'], ['   Kopi (hot)', '-'], ['Kopi-C Peng', '3.40'], ['Soft-Boiled Eggs', '2.20']], '11.90');
  paintReader(bk, YK.reader);
  paintQr(bk, YK.qr);
}
