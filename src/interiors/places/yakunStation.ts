// Ya Kuan: behind the counter. The back counter along the party wall with the sink, the toast grill,
// the burner and kettles, the kopi pots, the egg boiler; the shelf and cupboards over it; the prep
// bench under the window; the display case; the tray return and the tall cupboards beside it.
import type { Reg } from '../room/bake';
import { tray } from '../room/counterKit';
import { DECAL, decal, decalFlat } from '../room/decals';
import { fl, onWall, sw } from '../room/fixtures';
import { box, boxUp, M, merge, rbox, uvFront, type Geo, type RoomKit } from '../room/geo';
import { KIT, SET_SIZE } from '../room/kitAtlas';
import { bench, breadLoaf, cloth, cup, cupRack, displayCase, eggTray, kayaJar, paintKopi, pedalBin, saucer, type KopiRegs } from '../room/kopiKit';
import { antMoat, bagBundle, chillerDoors, eggPot, gasRing, sugarTub, hangRail, hungCloth, steelShelf, spoonTub, cupStack, powderTin, maltTin, kettle, kopiPot, kopiSock, milkTin, rag, sinkBowl, steelBench } from '../room/backBar';
import { bagLoaf, board, butterPlate, charcoalGrill, crumbs, kayaTub, knife, slice, toastClamp } from '../room/toastKit';
import { FOOD } from '../room/larder';
import { GREASE, MILK, spill, WATER, type SpillKind } from '../room/spills';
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
  steelBench(kit, bm, BW, 0.64, BT - FY, { doors: 7, top: 'z', seed: 4, ajar: [5], skip: [1, 2] });
  chillerDoors(kit, B(-BW / 2 + 0.003 + 2 * ((BW - 0.006) / 7), 0.0, 0.3), 2 * ((BW - 0.006) / 7) - 0.006, BT - FY - 0.05);
  const T = BT - FY; // local height of the top
  const sh = (lx: number, lz: number, w: number, d: number, a = 0.45) => near && decal(kit, DECAL.box, B(lx, T + 0.0008, lz, 0).multiply(M(0, 0, 0, 0, -Math.PI / 2)), w, d, '#0a0a0a', a);
  const wet = (k: SpillKind, lx: number, lz: number, w: number, d: number, c: string, a = 0.8, r = 0) => spill(kit, k, B(lx, T + 0.0012, lz, r).multiply(M(0, 0, 0, 0, -Math.PI / 2)), w, d, c, a);
  // sink end, by the window: the bowl, a rag wrung out beside it, the drainer wet
  sinkBowl(kit, B(zx(2.95), T, 0.02));
  rag(kit, B(zx(3.32), T, 0.18, 0.4), FOOD.terry, 3);
  hungCloth(kit, B(zx(3.3), T - 0.002, 0.322, 0), FOOD.rag, 0.22, 4);
  wet('drops', zx(3.3), -0.05, 0.25, 0.25, WATER, 0.3);
  wet('streak', zx(3.6), 0.2, 0.4, 0.08, WATER, 0.5, 0.1);
  // bread: two loaves in their bags, a third on the board half used; slices waiting, one being spread
  bagLoaf(kit, B(zx(3.6), T, -0.17, 0.08));
  bagLoaf(kit, B(zx(3.62), T + 0.128, -0.16, -0.06));
  board(kit, B(zx(3.82), T, 0.08, Math.PI / 2 + 0.06), 0.36, 0.25);
  const BY = T + 0.02;
  slice(kit, B(zx(3.74), BY, 0.12, 0.2), 'raw', 0);
  slice(kit, B(zx(3.74), BY + 0.012, 0.115, 0.32), 'raw', 1);
  slice(kit, B(zx(3.88), BY, 0.03, -0.15 + Math.PI), 'kaya', 2);
  slice(kit, B(zx(3.9), BY, 0.15, 1.3), 'done', 1);
  knife(kit, B(zx(3.86), BY + 0.012, -0.02, 0.6), FOOD.kaya);
  crumbs(kit, B(zx(3.85), BY, 0.08), 0.3, 0.2, 90, 5);
  crumbs(kit, B(zx(4.0), T, 0.2), 0.5, 0.15, 60, 6);
  // the charcoal grill: two clamps on the rack, grips out to the counter; a tin of spare coals, a fan
  const GZ = zx(4.42);
  const RH = charcoalGrill(kit, B(GZ, T, -0.02), 0.62, 0.3, 0.15);
  toastClamp(kit, B(GZ - 0.14, T + RH, -0.04, -Math.PI / 2 + 0.04), ['done', 'light'], 0);
  toastClamp(kit, B(GZ + 0.15, T + RH + 0.002, -0.03, -Math.PI / 2 - 0.05), ['light', 'raw'], 0);
  crumbs(kit, B(GZ, T, 0.2), 0.6, 0.12, 70, 7);
  wet('smear', GZ + 0.25, 0.22, 0.2, 0.14, GREASE, 0.35, 0.3);
  // kaya and butter to hand, toast done and stacked on a plate
  kayaTub(kit, B(zx(4.92), T, 0.12));
  butterPlate(kit, B(zx(5.02), T, -0.14, 0.15), 6);
  slice(kit, B(zx(5.2), T, 0.17, 1.2), 'done', 0);
  slice(kit, B(zx(5.2), T + 0.011, 0.175, 1.0), 'done', 2);
  slice(kit, B(zx(5.21), T + 0.022, 0.165, 1.35), 'kaya', 1);
  crumbs(kit, B(zx(5.15), T, 0.1), 0.3, 0.2, 50, 8);
  // water on the boil: two rings, two kettles, a puddle where one boiled over
  gasRing(kit, B(zx(5.55), T, -0.05), true);
  gasRing(kit, B(zx(5.92), T, -0.06), true);
  kettle(kit, B(zx(5.55), T + 0.118, -0.05, 0.5), 1, 3);
  kettle(kit, B(zx(5.92), T + 0.118, -0.06, -0.9), 0.9, 5);
  wet('pool', zx(5.75), 0.15, 0.3, 0.2, WATER, 0.55, 0.4);
  // kopi: pots with their socks, one stainless as in the photographs, two old aluminium; socks drying on the rail
  kopiPot(kit, B(zx(6.3), T, 0.05, 0.3), { seed: 1 });
  kopiSock(kit, B(zx(6.3), T + 0.19, 0.05, 2.2), 'pot', 1);
  kopiPot(kit, B(zx(6.55), T, 0.1, -0.4), { alu: true, seed: 2, stain: 0.9 });
  kopiSock(kit, B(zx(6.55), T + 0.19, 0.1, 1.1), 'pot', 2);
  kopiPot(kit, B(zx(6.42), T, -0.17, 1.4), { alu: true, seed: 3 });
  // the milk: open tins stood in water against ants, spare tins, a sugar tub
  antMoat(kit, B(zx(6.85), T, -0.08), [['condensed', 'open', -0.05, 0.03], ['creamer', 'open', 0.05, -0.04], ['evap', 'punched', 0.03, 0.065]]);
  milkTin(kit, B(zx(6.75), T, 0.22, 2), 'evap', 'punched', 4);
  milkTin(kit, B(zx(7.05), T, 0.2, 0.7), 'condensed', 'sealed', 5);
  wet('run', zx(6.85), 0.15, 0.03, 0.1, MILK, 0.55, 0.2);
  wet('ring2', zx(6.95), 0.2, 0.085, 0.085, MILK, 0.45);
  sugarTub(kit, B(zx(7.12), T, -0.12, 2.2));
  // a row of cups ready on saucers at the pass, handles every which way
  for (let k = 0; k < 5; k++) {
    const lx = zx(5.55) + (k % 3) * 0.14 - 0.1, lz = 0.24 - Math.floor(k / 3) * 0.14 + 0.04;
    saucer(kit, B(lx, T, lz));
    cup(kit, B(lx, T + 0.0065, lz, rnd() * 6), KOPI);
  }
  spoonTub(kit, B(zx(5.28), T, 0.27), 16);
  // eggs
  eggPot(kit, B(zx(7.1), T, 0.08, 0.4));
  sh(zx(7.12), 0.12, 0.34, 0.34);
  // the rail over the counter: socks drying, a ladle, tongs, a strainer, a cloth
  hangRail(kit, M(XR - 0.002, 1.45, 6.4, -Math.PI / 2), 1.6, [
    { x: -0.62, what: 'ladle' },
    { x: -0.45, what: 'strainer' },
    { x: -0.25, what: 'tongs' },
    { x: 0.02, what: 'sock' },
    { x: 0.16, what: 'sock' },
    { x: 0.4, what: 'cloth' },
    { x: 0.66, what: 'mug' },
  ]);
  bagBundle(kit, M(XR - 0.03, 1.42, 5.15, -Math.PI / 2), 6);
  // soot and grease over the grill: the tiles above it are never clean
  if (near) {
    decal(kit, DECAL.stain, M(XR - 0.003, T + 0.75, 4.42, -Math.PI / 2), 1.0, 0.95, '#2a2018', 0.55);
    decal(kit, DECAL.blob, M(XR - 0.0035, T + 0.45, 4.42, -Math.PI / 2), 0.9, 0.6, '#3a2a18', 0.45);
  }

  // ---- shelf and cupboards over the back counter
  steelShelf(kit, onWall(XR, 1.55, BC, [-1, 0]), BW - 0.1, 0.3);
  const SHY = 1.568;
  const S = (z: number, lz: number, ry = 0) => M(XR - 0.15 - lz, SHY, z, -Math.PI / 2 + ry);
  cupRack(kit, S(6.35, 0), KOPI, 0.9, 2);
  for (let k = 0; k < 14; k++) kayaJar(kit, S(3.0 + k * 0.085 + (rnd() - 0.5) * 0.01, 0.06 + (k % 2) * 0.01, 1.57 + (rnd() - 0.5) * 0.5), KOPI);
  for (let k = 0; k < 9; k++) kayaJar(kit, S(3.05 + k * 0.085, -0.04, 1.57 + (rnd() - 0.5) * 0.5), KOPI);
  // spare tins, stacked two high
  for (let k = 0; k < 6; k++) for (let j = 0; j < (k % 3 === 2 ? 1 : 2); j++) milkTin(kit, M(XR - 0.13 - (k % 2) * 0.085, SHY + j * (k < 3 ? 0.08 : 0.105), 4.55 + Math.floor(k / 2) * 0.09 + (k < 3 ? 0 : 0.3), rnd() * 6), k < 3 ? (k === 1 ? 'creamer' : 'condensed') : 'evap', 'sealed', k);
  powderTin(kit, S(5.12, 0.01, 0.05));
  maltTin(kit, S(5.4, 0.05, 0.4));
  maltTin(kit, S(5.55, -0.04, 2.1));
  cupStack(kit, S(7.05, 0.04), 22);
  cupStack(kit, S(7.17, -0.05), 16);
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
