// Ya Kuan: what is on the tables. The five seats with diners (people() in yakun.ts) have a set in front
// of them at different stages; two places have not been cleared; one seat is kept with tissues; the
// rest are empty but for the soy and pepper every table has. A finished set waits at the pick-up end
// of the counter.
import { M, type RoomKit } from '../room/geo';
import { tableSetting } from '../room/tableHook';
import { condiments, icedDrink, setting, type SettingKind } from '../room/tableSet';
import { LEFT_TABLE_X, RIGHT_TABLE_X, TABLE_T } from './yakunDims';
import { BAR_TABLE, COUNTER_TOP } from './yakunFurniture';
import { KOPI } from './yakunStation';
import { YK } from './yakunSet';

const TT = 0.765; // table top (0.75 above the finished floor)
/** how far a setting's middle is from the table's centre line, toward the diner */
const REACH = 0.09;

/** Places as [left side?, table index, dz (-0.3 or +0.3), what is there]. The first five are the seated diners. */
export const PLACES: [boolean, number, number, SettingKind][] = [
  [true, 0, -0.3, 'eating'],
  [true, 2, 0.3, 'set'],
  [false, 1, -0.3, 'eating'],
  [false, 3, 0.3, 'set'],
  [true, 2, -0.3, 'kopi'],
  // left behind
  [false, 0, 0.3, 'done'],
  [true, 4, -0.3, 'done'],
  [true, 1, 0.3, 'chope'],
  [false, 2, -0.3, 'iced'],
  [false, 4, 0.3, 'kopi'],
];

/** Where a setting stands: the matrix (origin on the table top, +z toward the diner). */
export function placeMatrix(left: boolean, t: number, dz: number) {
  return M(left ? LEFT_TABLE_X + REACH : RIGHT_TABLE_X - REACH, TT, t + dz, left ? Math.PI / 2 : -Math.PI / 2);
}

export function buildTables(kit: RoomKit) {
  if (kit.lod > 1) return;
  // each place through the drop-in hook (room/tableHook.ts): the hero settings replace these stand-ins
  PLACES.forEach(([left, i, dz, kind], k) => {
    const m = placeMatrix(left, TABLE_T[i], dz);
    tableSetting(kit, { room: 'yakun', m, kind, seed: k + 1, seated: k < 5, lod: kit.lod }, () => setting(kit, m, KOPI, YK.tray, kind, k + 1));
  });
  // soy and pepper against the wall at one end of every table
  TABLE_T.forEach((t, i) => {
    condiments(kit, M(LEFT_TABLE_X - 0.2, TT, t - 0.47 + (i % 2) * 0.03, 0.3 * i));
    condiments(kit, M(RIGHT_TABLE_X + 0.2, TT, t - 0.47 + ((i + 1) % 2) * 0.03, Math.PI + 0.2 * i));
  });
  // the bar table: two iced drinks and a set just put down
  icedDrink(kit, M(BAR_TABLE[0] - 0.3, 1.065, BAR_TABLE[1] - 0.08), '#7a4a26', 0.7);
  icedDrink(kit, M(BAR_TABLE[0] - 0.12, 1.065, BAR_TABLE[1] + 0.1, 2), '#c3d86a', 0.4, '#e0443a');
  // ready at the pick-up end of the counter
  const pick = M(4.22, COUNTER_TOP, 7.92, 0);
  tableSetting(kit, { room: 'yakun', m: pick, kind: 'set', seed: 31, seated: false, lod: kit.lod }, () => setting(kit, pick, KOPI, YK.tray, 'set', 31));
}
