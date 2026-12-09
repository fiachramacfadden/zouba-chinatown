// Ya Kuan: behind the counter. The back counter along the party wall with the sink, the toast grill,
// the burner and kettles, the kopi pots, the egg boiler; the shelf and cupboards over it; the prep
// bench under the window; the display case; the tray return and the tall cupboards beside it.
import type { Reg } from '../room/bake';
import { tray } from '../room/counterKit';
import { DECAL, decal, decalFlat } from '../room/decals';
import { fl, onWall, sw } from '../room/fixtures';
import { box, boxUp, M, merge, rbox, uvFront, type Geo, type RoomKit } from '../room/geo';
import { KIT, SET_SIZE } from '../room/kitAtlas';
import { bench, breadLoaf, breadSlice, burner, butterTray, chillerFront, cloth, cup, cupRack, displayCase, eggBoiler, eggTray, kayaJar, kayaTub, kettle, kopiPot, milkTin, paintKopi, pedalBin, saucer, shelf, sink, sugarTub, toastGrill, type KopiRegs } from '../room/kopiKit';
import { lcg } from '../room/noise';
import { IN0, W, WT } from './yakunDims';
import { COUNTER_TOP } from './yakunFurniture';
import { YK } from './yakunSet';

const R = (x: number, y: number, w: number, h: number): Reg => ({ x, y, w, h });
export const KOPI: KopiRegs = {
  tinCondensed: R(448, 576, 128, 64),
  tinEvap: R(576, 576, 128, 64),
  kayaLabel: R(448, 640, 96, 48),
  toast: R(544, 640, 96, 96),
  crumb: R(640, 640, 64, 64),
  crust: R(448, 688, 96, 48),
  kaya: R(448, 736, 64, 64),
  butter: R(512, 736, 64, 64),
  egg: R(576, 736, 64, 64),
  pulp: R(640, 704, 64, 64),
  sock: R(960, 616, 64, 64),
  towel: R(832, 680, 96, 64),
  breadBag: R(448, 800, 128, 96),
  flame: R(928, 680, 32, 32),
  glow: R(960, 680, 32, 32),
  cupBand: R(576, 800, 128, 32),
  kopi: R(832, 616, 64, 64),
  softEgg: R(704, 616, 128, 128),
};
export { paintKopi };

const FY = 0.015, XR = W - WT;
const BT = 0.92; // back counter top

export function buildStation(kit: RoomKit) {
  const near = kit.lod === 0;
  const rnd = lcg(63);
  // ---- back counter along the party wall: local x runs inward (+z of the room), local +z faces the kitchen
  const BZ0 = IN0 + 0.15, BZ1 = 7.3, BC = (BZ0 + BZ1) / 2, BW = BZ1 - BZ0;
  const bm = M(4.37, FY, BC, -Math.PI / 2);
  const B = (lx: number, y: number, lz: number, ry = 0) => bm.clone().multiply(M(lx, y, lz, ry));
  const zx = (z: number) => z - BC; // room z -> local x
  bench(kit, bm, BW, 0.64, BT - FY, YK.steelTop, { doors: 6 });
  chillerFront(kit, B(zx(4.1), 0.1, 0.322), 1.25, 0.72);
  const T = BT - FY; // local height of the top
  const sh = (lx: number, lz: number, w: number, d: number) => near && decal(kit, DECAL.box, B(lx, T + 0.0008, lz, 0).multiply(M(0, 0, 0, 0, -Math.PI / 2)), w, d, '#0a0a0a', 0.45);
  // sink end, by the window
  sink(kit, B(zx(2.95), T, 0.02));
  cloth(kit, B(zx(3.42), T, 0.32), KOPI, 'draped');
  // bread: loaves waiting, one opened with its slices fanned
  breadLoaf(kit, B(zx(3.5), T, -0.14, 0.1), KOPI);
  breadLoaf(kit, B(zx(3.52), T + 0.118, -0.13, -0.08), KOPI);
  for (let k = 0; k < 7; k++) breadSlice(kit, B(zx(3.52) + (rnd() - 0.5) * 0.008, T + 0.001 + k * 0.012, 0.13 + k * 0.004, 0.2 + (rnd() - 0.5) * 0.12), KOPI, false);
  sh(zx(3.5), -0.14, 0.3, 0.14);
  sh(zx(3.52), 0.13, 0.13, 0.13);
  // the grill, kaya and butter to hand
  toastGrill(kit, B(zx(4.2), T, -0.02), KOPI);
  sh(zx(4.2), -0.02, 0.68, 0.46);
  kayaTub(kit, B(zx(4.78), T, 0.14), KOPI);
  butterTray(kit, B(zx(4.8), T, -0.14, 0.05), KOPI);
  sh(zx(4.78), 0.14, 0.2, 0.2);
  sh(zx(4.8), -0.14, 0.33, 0.23);
  // toast done, stacked on a board for the next order
  for (let k = 0; k < 4; k++) breadSlice(kit, B(zx(5.02), T + 0.002 + k * 0.012, 0.2, 1.2 + (rnd() - 0.5) * 0.3), KOPI, true, ['#ffffff', '#e8d2b0', '#f4e4cc', '#dcc09a'][k]);
  // water on the boil
  burner(kit, B(zx(5.55), T, -0.03), KOPI, [true, true]);
  kettle(kit, B(zx(5.55) - 0.17, T + 0.137, -0.03, 0.5));
  kettle(kit, B(zx(5.55) + 0.17, T + 0.137, -0.03, -0.9), 0.9);
  sh(zx(5.55), -0.03, 0.76, 0.44);
  // kopi: three pots, socks in two, one drying; milk and sugar beside them
  kopiPot(kit, B(zx(6.2), T, 0.08, 0.3), KOPI, 'in');
  kopiPot(kit, B(zx(6.44), T, 0.1, -0.2), KOPI, 'in');
  kopiPot(kit, B(zx(6.3), T, -0.16, 1.1), KOPI, 'out');
  for (const [dx, dz] of [[0, 0.08], [0.24, 0.1], [0.1, -0.16]]) sh(zx(6.2) + dx, dz, 0.2, 0.2);
  const tins: [number, number, 'condensed' | 'evap'][] = [[6.66, 0.2, 'condensed'], [6.75, 0.12, 'condensed'], [6.67, 0.04, 'evap'], [6.76, -0.04, 'evap'], [6.68, -0.2, 'condensed']];
  for (const [z, lz, k] of tins) {
    milkTin(kit, B(zx(z), T, lz, rnd() * 6), KOPI, k);
    sh(zx(z), lz, 0.1, 0.1);
  }
  sugarTub(kit, B(zx(6.62), T, -0.12, 2.2));
  // a row of cups ready on saucers at the pass, handles every which way
  for (let k = 0; k < 5; k++) {
    const lx = zx(5.95) + (k % 3) * 0.14, lz = 0.22 - Math.floor(k / 3) * 0.14;
    saucer(kit, B(lx, T, lz));
    cup(kit, B(lx, T + 0.0065, lz, rnd() * 6), KOPI);
  }
  // eggs
  eggBoiler(kit, B(zx(7.02), T, -0.08), KOPI);
  sh(zx(7.02), -0.08, 0.34, 0.34);
  // ---- shelf and cupboards over the back counter
  shelf(kit, onWall(XR, 1.55, BC, [-1, 0]), BW - 0.1, 0.3);
  const SHY = 1.568;
  const S = (z: number, lz: number, ry = 0) => M(XR - 0.15 - lz, SHY, z, -Math.PI / 2 + ry);
  cupRack(kit, S(6.35, 0), KOPI, 0.9, 2);
  for (let k = 0; k < 14; k++) kayaJar(kit, S(3.0 + k * 0.085 + (rnd() - 0.5) * 0.01, 0.06 + (k % 2) * 0.01, 1.57 + (rnd() - 0.5) * 0.5), KOPI);
  for (let k = 0; k < 9; k++) kayaJar(kit, S(3.05 + k * 0.085, -0.04, 1.57 + (rnd() - 0.5) * 0.5), KOPI);
  // spare tins, stacked two high
  for (let k = 0; k < 6; k++) for (let j = 0; j < (k % 3 === 2 ? 1 : 2); j++) milkTin(kit, M(XR - 0.13 - (k % 2) * 0.085, SHY + j * (k < 3 ? 0.08 : 0.105), 4.55 + Math.floor(k / 2) * 0.09 + (k < 3 ? 0 : 0.3), rnd() * 6), KOPI, k < 3 ? 'condensed' : 'evap');
  cloth(kit, S(5.45, 0.02, 0.1), KOPI, 'folded');
  cloth(kit, S(5.45, 0.02, -0.06).multiply(M(0, 0.027, 0)), KOPI, 'folded', '#f0e8d8');
  if (kit.lod < 2) {
    // wall cupboards: a laminate carcass with five doors and finger pulls, a strip light under it
    const cz0 = BZ0 + 0.05, cz1 = BZ1 - 0.05, n = 5, dw = (cz1 - cz0) / n;
    kit.add('set', sw(box(0.36, 0.62, cz1 - cz0), KIT.laminate, 'z'), M(XR - 0.18, 2.31, (cz0 + cz1) / 2));
    if (near) for (let k = 0; k < n; k++) {
      kit.add('set', sw(rbox(dw - 0.006, 0.6, 0.018, 0.003, 1), KIT.laminate, 'x'), M(XR - 0.37, 2.31, cz0 + (k + 0.5) * dw, -Math.PI / 2), '#f4f2ea');
      kit.add('set', fl(box(0.1, 0.012, 0.014), KIT.alu), M(XR - 0.385, 2.03, cz0 + (k + 0.5) * dw + (k % 2 ? -0.3 : 0.3) * dw, -Math.PI / 2));
    }
    kit.add('lamp', box(0.02, 0.012, cz1 - cz0 - 0.3), M(XR - 0.3, 1.99, (cz0 + cz1) / 2));
  }

  // ---- prep bench under the window: stock for the day, and jars set out where the street can see them
  const pm = M(3.0, FY, IN0 + 0.4, 0);
  const Pm = (lx: number, y: number, lz: number, ry = 0) => pm.clone().multiply(M(lx, y, lz, ry));
  bench(kit, pm, 1.8, 0.7, 0.885, YK.steelTop, { shelf: true });
  const PT = 0.885;
  eggTray(kit, Pm(-0.66, PT, 0.05, 0.03), KOPI, 30, 4);
  eggTray(kit, Pm(-0.33, PT, 0.07, -0.04), KOPI, 22, 1);
  for (let k = 0; k < 3; k++) breadLoaf(kit, Pm(0.06 + (k % 2) * 0.01, PT + k * 0.118, 0.12, 0.02 * k), KOPI);
  breadLoaf(kit, Pm(0.36, PT, 0.12, -0.05), KOPI);
  breadLoaf(kit, Pm(0.37, PT + 0.118, 0.11, 0.06), KOPI);
  for (let k = 0; k < 12; k++) kayaJar(kit, Pm(-0.75 + k * 0.09, PT, -0.24, rnd() * 0.6 - 0.3 + Math.PI), KOPI);
  for (let k = 0; k < 7; k++) kayaJar(kit, Pm(-0.7 + k * 0.09, PT + 0.103, -0.24, rnd() * 0.6 - 0.3 + Math.PI), KOPI);
  // a stack of saucers and upturned cups waiting to go on the rack
  for (let k = 0; k < 12; k++) saucer(kit, Pm(0.72, PT + k * 0.0075, 0.14, rnd() * 6));
  for (let k = 0; k < 3; k++) cup(kit, pm.clone().multiply(M(0.72, PT + 0.064 + k * 0.045, -0.1, rnd() * 6, Math.PI)), KOPI, false);
  if (near) for (const [lx, lz, w, d] of [[-0.66, 0.05, 0.34, 0.29], [-0.33, 0.07, 0.34, 0.29], [0.06, 0.12, 0.3, 0.14], [0.36, 0.12, 0.3, 0.14], [0.72, 0.14, 0.18, 0.18]]) decal(kit, DECAL.box, Pm(lx, PT + 0.0008, lz).multiply(M(0, 0, 0, 0, -Math.PI / 2)), w, d, '#0a0a0a', 0.45);
  // under the benches: the bin, a sack of sugar's worth of boxes comes with the small things
  pedalBin(kit, M(2.75, FY, 5.75, 1.9));
  if (near) decalFlat(kit, DECAL.blob, 2.75, FY + 0.0012, 5.75, 0.7, 0.7, '#0e0b08', 0.55);

  // ---- display case on the return counter, facing the corridor: jars and boxed kaya for sale
  const dm = M(2.2, COUNTER_TOP, 7.22, -Math.PI / 2);
  displayCase(kit, dm, 0.56, 0.42, 0.42);
  for (let k = 0; k < 5; k++) kayaJar(kit, dm.clone().multiply(M(-0.19 + k * 0.095, 0.03, 0.08, rnd() * 0.5 - 0.25)), KOPI);
  for (let k = 0; k < 4; k++) kayaJar(kit, dm.clone().multiply(M(-0.15 + k * 0.095, 0.03, -0.04, rnd() * 0.5 - 0.25)), KOPI);
  for (let k = 0; k < 4; k++) kayaJar(kit, dm.clone().multiply(M(-0.15 + k * 0.1, 0.42 * 0.52 + 0.002, 0.03, rnd() * 0.5 - 0.25)), KOPI);

  // ---- tray return: an open-fronted laminate cabinet with three shelves of returned trays; tall cupboards beyond it
  if (kit.lod >= 2) {
    kit.add('set', fl(boxUp(XR - 4.1, 2.5, 2.1), KIT.laminate), M((4.1 + XR) / 2, FY, 9.35));
    kit.add('set', fl(boxUp(XR - 4.1, 3.0, 1.45), KIT.laminate), M((4.1 + XR) / 2, FY, 11.125));
    return;
  }
  const lam = (g: Geo, axis: 'x' | 'y' | 'z' = 'y') => sw(g, KIT.laminate, axis);
  const X0 = 4.1, D = XR - X0, cx = (X0 + XR) / 2;
  const parts: Geo[] = [];
  const Z0 = 8.3, Z1 = 10.4;
  for (const z of [Z0 + 0.01, Z1 - 0.01]) parts.push(lam(boxUp(D, 2.5, 0.02).translate(cx, 0, z)));
  parts.push(lam(boxUp(D, 0.02, Z1 - Z0).translate(cx, 2.48, (Z0 + Z1) / 2), 'z'));
  for (const y of [0.3, 0.75, 1.2, 1.62]) parts.push(lam(boxUp(D - 0.02, 0.022, Z1 - Z0 - 0.04).translate(cx, y - 0.022, (Z0 + Z1) / 2), 'z'));
  parts.push(lam(boxUp(0.018, 0.3 - 0.022, Z1 - Z0 - 0.04).translate(X0 + 0.03, 0, (Z0 + Z1) / 2), 'z')); // plinth
  parts.push(lam(boxUp(0.018, 2.48 - 1.62, Z1 - Z0 - 0.04).translate(X0 + 0.009, 1.62, (Z0 + Z1) / 2), 'z')); // closed top
  kit.add('set', merge(parts), M(0, FY, 0), '#f1efe8');
  kit.add('set', fl(boxUp(0.01, 1.32, Z1 - Z0 - 0.04), KIT.rubber), M(XR - 0.02, FY + 0.3, (Z0 + Z1) / 2), '#555250'); // the dark back of the shelves
  for (const y of [0.3, 0.75, 1.2]) {
    const n = y === 0.75 ? 4 : y === 1.2 ? 2 : 5;
    for (let k = 0; k < n; k++) tray(kit, M(cx + 0.02, FY + y + 0.001 + (k > 2 ? (k - 2) * 0.008 : 0), Z0 + 0.3 + (k % 3) * 0.48 + (rnd() - 0.5) * 0.05, Math.PI / 2 + (rnd() - 0.5) * 0.12), YK.tray, k % 2 ? '#e0d8d0' : '#ffffff');
    if (near) {
      // what people leave on them
      for (let k = 0; k < Math.min(3, n); k++) {
        const z = Z0 + 0.3 + k * 0.48;
        saucer(kit, M(cx - 0.04, FY + y + 0.006, z + 0.05));
        cup(kit, M(cx - 0.04, FY + y + 0.0125, z + 0.05, rnd() * 6), KOPI);
        saucer(kit, M(cx + 0.1, FY + y + 0.006, z - 0.08, 0, 0.0));
      }
      decal(kit, DECAL.strip, M(X0 + 0.04, FY + y + 0.33, (Z0 + Z1) / 2, -Math.PI / 2), Z1 - Z0 - 0.06, 0.1, '#000000', 0.5);
    }
  }
  // tall cupboards: three doors with long pulls, a kick space
  const TZ0 = 10.4, TZ1 = 11.85, n = 3, dw = (TZ1 - TZ0) / n;
  kit.add('set', lam(boxUp(D, 2.92, TZ1 - TZ0)), M(cx, FY + 0.08, (TZ0 + TZ1) / 2), '#eceae2');
  kit.add('set', fl(boxUp(D - 0.06, 0.08, TZ1 - TZ0 - 0.02), KIT.rubber), M(cx + 0.03, FY, (TZ0 + TZ1) / 2));
  if (near) for (let k = 0; k < n; k++) {
    kit.add('set', uvFront(rbox(dw - 0.006, 2.88, 0.018, 0.003, 1), YK.counterFront, SET_SIZE, -dw / 2, dw / 2, -1.44, 1.44), M(X0 - 0.009, FY + 1.54, TZ0 + (k + 0.5) * dw, -Math.PI / 2));
    kit.add('set', fl(box(0.014, 0.5, 0.02), KIT.alu), M(X0 - 0.028, FY + 1.25, TZ0 + (k + 0.5) * dw + (k === 1 ? 0.18 : -0.18), -Math.PI / 2));
  }
}
