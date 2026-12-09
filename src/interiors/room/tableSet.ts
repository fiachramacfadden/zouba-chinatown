// What is on a kopitiam table: the kaya-toast set on its tray (toast with kaya and a slab of butter,
// two soft-boiled eggs in a saucer with dark soy and pepper, a kopi on its saucer with a spoon), iced
// drinks, tissue packets, the soy bottle and pepper shaker, and what a meal leaves behind. The cup,
// saucer, teaspoon, glass, ice, straw, tissue packet and tray are the hawker table's own shapes
// (src/game/hawker/tableGeo.ts), re-pointed at this room's atlas; the toast and eggs are made here.
// A setting stands at `m`: origin on the table top in front of the diner, +z toward the diner, +x to
// the diner's right. Triangles at level 0: full set about 4 600 (cup 1 050, saucers 1 000, tray 650,
// toast 700, eggs 420, spoon 110, glass 900); level 1 keeps the tray, a plate and a cup; level 2 nothing.
import * as THREE from 'three';
import * as TG from '../../game/hawker/tableGeo';
import type { Reg } from './bake';
import { tray } from './counterKit';
import { DECAL, decal } from './decals';
import { fl } from './fixtures';
import { boxUp, cyl, lathe, M, merge, rboxUp, slab, uvBySide, uvFlat, uvSwatch, uvTop, type Geo, type RoomKit } from './geo';
import { KIT, SET_SIZE } from './kitAtlas';
import { cup, cupDrink, saucer, teaspoon, type KopiRegs } from './kopiKit';
import { lcg } from './noise';

const S = SET_SIZE;
const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => m.clone().multiply(M(x, y, z, ry, rx, rz));
const ni = (g: Geo) => (g.index ? g.toNonIndexed() : g);
const TRAY_Y = 0.0048;

/** Square white plate, 16 cm, with a shallow well and lifted corners. Instanced. */
export function squarePlate(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  kit.inst('sqplate', 'set', () => {
    if (kit.lod) return fl(boxUp(0.16, 0.01, 0.16), KIT.ceramic);
    const g = slab(0.16, 0.16, 0.009, 0.022, 0.003, 5);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      // lift the rim, most at the corners
      const x = pos.getX(i) / 0.08, z = pos.getZ(i) / 0.08, e = Math.max(Math.abs(x), Math.abs(z));
      pos.setY(i, pos.getY(i) + 0.012 * Math.max(0, e - 0.62) ** 2 * 6 + 0.006 * Math.abs(x * z) ** 2);
    }
    g.computeVertexNormals();
    return fl(g, KIT.ceramic);
  }, m);
}
/** One half of a kaya-toast sandwich: two thin toasted slices, kaya between them, a slab of cold butter showing at the cut. */
function toastHalf(R: KopiRegs, bitten = false): Geo {
  const w = bitten ? 0.07 : 0.1, d = 0.05;
  const slice = () => uvBySide(slab(w, d, 0.007, 0.004, 0.0015, 2), (g) => uvTop(g, R.toast, S, -0.05, 0.05, -0.05, 0.05), (g) => uvFlat(g, R.crust, S));
  const parts: Geo[] = [slice(), slice().translate(0, 0.012, 0)];
  parts.push(uvSwatch(boxUp(w - 0.004, 0.003, d - 0.004).translate(0, 0.0068, 0), R.kaya, S, 1200, 'x'));
  parts.push(uvSwatch(rboxUp(w * 0.62, 0.004, d * 0.7, 0.001, 1).translate(0.004, 0.008, 0.008), R.butter, S, 1200, 'x'));
  return merge(parts);
}
/** The plate of toast: `left` halves still on it (4 = untouched, 0 = crumbs). */
export function toastPlate(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, left = 4, seed = 1) {
  if (kit.lod > 1) return;
  squarePlate(kit, m);
  if (kit.lod) return;
  const rnd = lcg(seed);
  const spots: [number, number, number, number, number][] = [[-0.02, 0.01, 0.012, 0.2, 0], [0.018, 0.018, -0.02, -0.35, 0.16], [-0.012, 0.03, -0.012, 0.5, -0.1], [0.02, 0.012, 0.03, -0.1, 0]];
  const parts: Geo[] = [];
  for (let k = 0; k < Math.min(4, left); k++) {
    const [x, y, z, ry, tilt] = spots[k];
    parts.push(toastHalf(R, k === left - 1 && left < 4).applyMatrix4(M(x + (rnd() - 0.5) * 0.008, y - 0.004 + (k > 1 ? 0.01 : 0), z + (rnd() - 0.5) * 0.008, ry + (rnd() - 0.5) * 0.2, tilt)));
  }
  if (parts.length) kit.add('set', merge(parts), m);
  // crumbs
  decal(kit, DECAL.stain, at(m, 0.01, 0.0075, 0, rnd() * 6, -Math.PI / 2), 0.13, 0.13, '#8a5a2a', left < 4 ? 0.7 : 0.3);
}
/** Two soft-boiled eggs broken into a saucer, soy and pepper on them; `eaten` leaves the smear. */
export function softEggs(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, eaten = false) {
  if (kit.lod) return;
  const dish = fl(lathe([[0.0005, 0.002], [0.03, 0.002], [0.032, 0], [0.038, 0], [0.05, 0.008], [0.066, 0.022], [0.068, 0.024], [0.066, 0.0255], [0.05, 0.012], [0.036, 0.006], [0.0005, 0.0055]], 32), KIT.ceramic);
  kit.add('set', dish, m);
  const r = eaten ? 0.034 : 0.052;
  const top = uvTop(lathe([[r, eaten ? 0.0062 : 0.0135], [r - 0.006, eaten ? 0.0066 : 0.015], [0.0005, eaten ? 0.0066 : 0.0152]], 28), R.softEgg, S, -0.052, 0.052, -0.052, 0.052);
  kit.add('set', top, m, eaten ? '#c9b89a' : '#ffffff');
  // the yolks stand a little proud
  if (!eaten) for (const [x, z] of [[-0.012, -0.004], [0.014, 0.008]]) kit.add('set', uvTop(lathe([[0.016, 0.015], [0.012, 0.0185], [0.0005, 0.0198]], 14).translate(x, 0, z), R.softEgg, S, -0.052, 0.052, -0.052, 0.052), m);
  teaspoon(kit, at(m, 0.035, 0.016, 0.03, -0.9, 0, 0.18));
}
/** Kopi on its saucer with a spoon: `fill` 1 full, 0.3 dregs, 0 empty; `colour` tints the drink (kopi with milk by default). */
export function kopi(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, fill = 1, colour = '#ffffff', spin = 0) {
  if (kit.lod > 1) return;
  saucer(kit, m);
  cup(kit, at(m, 0, TG.KOPI_CUP_Y, 0, spin), R);
  if (kit.lod) return;
  if (fill > 0) cupDrink(kit, at(m, 0, TG.KOPI_CUP_Y - (1 - fill) * 0.036, 0, 0, 0, 0).multiply(new THREE.Matrix4().makeScale(0.72 + 0.28 * fill, 1, 0.72 + 0.28 * fill)), R, fill < 0.5 ? '#6a4020' : colour);
  teaspoon(kit, at(m, 0.01, 0.0105, 0.052, 0.2));
}
/** A tall glass with ice and a straw: `colour` of the drink, `fill` 0..1. */
export function icedDrink(kit: RoomKit, m: THREE.Matrix4, colour: string, fill = 0.9, strawColour = '#f4f4f0') {
  if (kit.lod) return;
  const g = TG.glassGeo(0);
  kit.inst('glassO', 'glass', () => merge([ni(g.outer.clone()), ni(g.inner.clone())]), m);
  const f = fill > 0.7 ? 0.92 : fill > 0.35 ? 0.55 : 0.12;
  kit.inst('gliq' + f, 'set', () => uvFlat(ni(TG.glassLiquidGeo(0, f).clone()), KIT.ceramic, S), m, colour);
  if (f > 0.3) kit.inst('ice' + f, 'glass', () => ni(TG.iceGeo(0, f).clone()), m);
  kit.inst('straw', 'set', () => uvFlat(ni(TG.strawGeo(0).clone()), KIT.paper, S), m, strawColour);
  // the wet ring it leaves
  decal(kit, DECAL.ring, at(m, 0.004, 0.0006, 0.003, 0, -Math.PI / 2), 0.09, 0.09, '#5a5a58', 0.35);
}
/** A pocket pack of tissues (the way a seat is kept). */
export function tissuePack(kit: RoomKit, m: THREE.Matrix4, colour = '#ffffff') {
  if (kit.lod) return;
  kit.inst('tissue', 'set', () => uvFlat(ni(TG.tissuePackGeo(0).clone()), KIT.paper, S), m, colour);
}
/** A crumpled used tissue. */
export function usedTissue(kit: RoomKit, m: THREE.Matrix4, seed = 1) {
  if (kit.lod) return;
  kit.inst('utissue' + (seed % 3), 'set', () => uvFlat(ni(TG.usedTissueGeo(0, seed % 3).clone()), KIT.paper, S), m);
}
/** Dark soy in a glass bottle with a red pourer, and a white pepper shaker: the pair every table has. */
export function condiments(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  kit.inst('soy', 'set', () => {
    if (kit.lod) return fl(cyl(0.024, 0.14, 6), KIT.blackGloss);
    const glass = fl(lathe([[0.0005, 0], [0.022, 0], [0.025, 0.004], [0.025, 0.07], [0.012, 0.105], [0.011, 0.125]], 18, [1]), KIT.blackGloss);
    const cap = fl(lathe([[0.012, 0.122], [0.013, 0.14], [0.006, 0.15], [0.004, 0.158], [0.0005, 0.158]], 12, [1]), KIT.redPaint);
    const label = uvFlat(ni(new THREE.CylinderGeometry(0.0255, 0.0255, 0.04, 16, 1, true, -1, 2)).translate(0, 0.04, 0), KIT.paper, S);
    return merge([glass, cap, label]);
  }, m, '#ffffff');
  kit.inst('pepper', 'set', () => {
    if (kit.lod) return fl(cyl(0.02, 0.08, 6), KIT.plastic);
    return merge([fl(lathe([[0.0005, 0], [0.019, 0], [0.021, 0.004], [0.02, 0.06]], 16, [1]), KIT.plastic), fl(lathe([[0.021, 0.058], [0.021, 0.074], [0.016, 0.08], [0.0005, 0.081]], 16, [1]), KIT.greyPaint)]);
  }, at(m, 0.01, 0, 0.085));
  if (!kit.lod) decal(kit, DECAL.blob, at(m, 0.005, 0.0006, 0.04, 0, -Math.PI / 2), 0.11, 0.2, '#0a0a0a', 0.4);
}

export type SettingKind = 'set' | 'eating' | 'done' | 'kopi' | 'iced' | 'chope';
/**
 * One diner's place. 'set' a fresh kaya-toast set on its tray; 'eating' the same half way through;
 * 'done' what is left (not yet cleared); 'kopi' just a cup; 'iced' a cold drink; 'chope' a tissue
 * packet keeping the seat.
 */
export function setting(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, trayReg: Reg, kind: SettingKind, seed = 1) {
  if (kit.lod > 1) return;
  const rnd = lcg(seed * 13 + 5);
  const j = (a: number) => (rnd() - 0.5) * a;
  const near = kit.lod === 0;
  const shade = (x: number, z: number, w: number, d: number, a = 0.4) => near && decal(kit, DECAL.blob, at(m, x, 0.0006, z, 0, -Math.PI / 2), w, d, '#0a0a0a', a);
  if (kind === 'chope') {
    tissuePack(kit, at(m, j(0.06), 0, j(0.04), j(1.2)), ['#ffffff', '#ffd9e6', '#d9efff'][seed % 3]);
    shade(0, 0, 0.14, 0.1, 0.35);
    return;
  }
  if (kind === 'kopi') {
    kopi(kit, at(m, 0.04 + j(0.04), 0, j(0.04)), R, 0.8, '#ffffff', rnd() * 6);
    shade(0.04, 0, 0.2, 0.2);
    return;
  }
  if (kind === 'iced') {
    icedDrink(kit, at(m, 0.05 + j(0.04), 0, -0.02 + j(0.04), rnd() * 6), ['#7a4a26', '#b9824a', '#c3d86a'][seed % 3], 0.5 + rnd() * 0.4);
    tissuePack(kit, at(m, -0.08, 0, 0.03, j(1.5)));
    shade(0.05, -0.02, 0.13, 0.13);
    return;
  }
  // a set on a tray, turned a degree or two off square
  const t = at(m, j(0.02), 0, j(0.02), j(0.08));
  tray(kit, t, trayReg);
  if (near) decal(kit, DECAL.box, at(t, 0, 0.0006, 0, 0, -Math.PI / 2), 0.47, 0.37, '#0a0a0a', 0.45);
  const T = (x: number, z: number, ry = 0) => at(t, x, TRAY_Y, z, ry);
  if (kind === 'set') {
    toastPlate(kit, T(-0.095, 0.04, j(0.3)), R, 4, seed);
    softEggs(kit, T(0.03, -0.065, rnd() * 6), R);
    kopi(kit, T(0.12, 0.06, 0), R, 1, '#ffffff', 0.6 + j(1));
  } else if (kind === 'eating') {
    toastPlate(kit, T(-0.095, 0.04, j(0.3)), R, 2, seed);
    softEggs(kit, T(0.03, -0.065, rnd() * 6), R, rnd() < 0.5);
    kopi(kit, T(0.12, 0.06, 0), R, 0.6, '#ffffff', 0.6 + j(1));
    usedTissue(kit, T(-0.02, 0.105, rnd() * 6), seed);
  } else {
    toastPlate(kit, T(-0.09 + j(0.03), 0.03 + j(0.03), j(0.8)), R, 0, seed);
    softEggs(kit, T(0.04 + j(0.03), -0.06, rnd() * 6), R, true);
    kopi(kit, T(0.11, 0.06 + j(0.02), 0), R, 0.3, '#ffffff', rnd() * 6);
    usedTissue(kit, T(-0.03, 0.1, rnd() * 6), seed);
    usedTissue(kit, T(0.02, 0.0, rnd() * 6), seed + 1);
  }
}
