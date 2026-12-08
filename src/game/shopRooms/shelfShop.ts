// Shophouse shops that sell from shelves, as real rooms: provision shops, minimarts, medical halls, tea
// merchants, joss and paper shops, souvenir shops. Shelving bays down both walls stocked with real 3D
// goods (interiors/goods.ts: the shared packaging atlas, invented brands), a counter with the shopkeeper,
// stock on the floor, tubes and a fan on the ceiling. One generator; the trade sets finishes, what is on
// each shelf, where the counter is and what stands behind it.
import * as THREE from 'three';
import type { MatSpec } from '../../interiors/kit';
import { Goods, ITEMS, hangCard, herbJarG, mixOf, type Item } from '../../interiors/goods';
import { RoomBuilder } from './rb';
import { floorMaterial, FLOOR_MEAN, FLOOR_REPEAT, roomDecals, type FloorKind } from './roomTex';
import { KM, fanHub, shadowBlob, tubeLight, wallClock, wallPrint } from './kopiProps';
import type { PersonSlot, RoomContent, RoomKind } from './types';

type Mix = (g: Goods) => Item;

interface ShopStyle {
  wall: string;
  floor: FloorKind | 'tiles' | 'woodfloor';
  /** shelving: dark timber (old trades), white steel (minimart), plain steel */
  frame: 'wood' | 'white' | 'steel';
  /** what goes on each shelf, bottom to top (the top one is overstock) */
  shelves: Mix[];
  /** mean colour of the stock, for the simplified room */
  stock: string;
  /** the counter: by the entrance (cash desk) or across the back */
  counter: 'front' | 'back';
  counterTop: MatSpec;
  counterBody: MatSpec;
  /** behind a back counter: more shelves, or a wall of herb drawers */
  back: 'shelves' | 'drawers';
  light: { color: string; power: number };
  attire: { apron?: string; shirt?: string }[];
  /** stock standing on the floor near the front */
  floorStock: 'sacks' | 'cartons' | 'none';
  /** pegboard of hanging cards above the lower shelves (souvenirs) */
  pegs?: boolean;
  /** glass jars of dried herbs on the upper shelves */
  jars?: boolean;
}

const WOOD_FRAME: MatSpec = { pbr: 'wood_dark', scale: 0.6, color: '#ffffff', bright: 1.1, roughness: 0.6 };
const WHITE_FRAME: MatSpec = { color: '#e9ebe8', roughness: 0.45 };
const STEEL_FRAME: MatSpec = { color: '#aeb3b7', roughness: 0.45, metalness: 0.6 };
const box: Mix = ITEMS.box, tin: Mix = ITEMS.tin, snack: Mix = ITEMS.snack, noodle: Mix = ITEMS.noodle, tonic: Mix = ITEMS.tonic, gift: Mix = ITEMS.giftbox, choc: Mix = ITEMS.choc;
const bottle: Mix = (g) => ITEMS.bottle(g), can: Mix = (g) => ITEMS.can(g);

const STYLES: Record<string, ShopStyle> = {
  provision: {
    wall: '#e6e0cc', floor: 'cement', frame: 'wood', counter: 'front', back: 'shelves', stock: '#b9925e', floorStock: 'sacks',
    shelves: [mixOf([3, bottle], [1, tin]), mixOf([3, box], [2, tin], [1, noodle]), mixOf([3, snack], [2, box]), mixOf([2, box], [2, can], [1, tin]), mixOf([1, box], [1, gift])],
    counterTop: { pbr: 'wood', scale: 0.6, roughness: 0.55 }, counterBody: { pbr: 'wood_dark', scale: 0.6, roughness: 0.65 },
    light: { color: '#fff1d8', power: 0.85 }, attire: [{ shirt: '#f2f2f2' }, { shirt: '#c9d6e2' }, {}],
  },
  mart: {
    wall: '#f1f2ef', floor: 'tiles', frame: 'white', counter: 'front', back: 'shelves', stock: '#c9a07a', floorStock: 'cartons',
    shelves: [mixOf([3, bottle], [1, can]), mixOf([2, noodle], [2, box], [1, can]), mixOf([4, snack], [1, box]), mixOf([3, snack], [2, choc], [1, box]), mixOf([2, box], [1, noodle])],
    counterTop: { color: '#e9e9e6', roughness: 0.4 }, counterBody: { color: '#f4f4f1', roughness: 0.5 },
    light: { color: '#f4f8ff', power: 1.0 }, attire: [{ shirt: '#2f6fb0' }, { shirt: '#1f7a3d' }, { apron: '#1f3b5c' }],
  },
  herbs: {
    wall: '#e9dfc6', floor: 'terrazzo', frame: 'wood', counter: 'back', back: 'drawers', stock: '#9a3a26', floorStock: 'none', jars: true,
    shelves: [tonic, tonic, mixOf([3, tonic], [1, tin]), tonic, mixOf([2, tonic], [1, gift])],
    counterTop: { pbr: 'wood', scale: 0.6, roughness: 0.4 }, counterBody: { pbr: 'wood_dark', scale: 0.6, roughness: 0.6 },
    light: { color: '#fff0d6', power: 0.9 }, attire: [{ shirt: '#f2f2f2' }, { shirt: '#f2f2f2' }, { apron: '#7a1a1a' }],
  },
  tea: {
    wall: '#e4dac4', floor: 'terrazzo', frame: 'wood', counter: 'back', back: 'shelves', stock: '#7a5a2c', floorStock: 'none',
    shelves: [tin, tin, mixOf([3, tin], [1, gift]), mixOf([2, tin], [1, box]), gift],
    counterTop: { pbr: 'wood', scale: 0.6, roughness: 0.4 }, counterBody: { pbr: 'wood_dark', scale: 0.6, roughness: 0.6 },
    light: { color: '#ffecd0', power: 0.85 }, attire: [{ shirt: '#f2f2f2' }, { apron: '#3b2a1c' }],
  },
  joss: {
    wall: '#ead9c0', floor: 'cement', frame: 'wood', counter: 'front', back: 'shelves', stock: '#b3271d', floorStock: 'cartons',
    shelves: [mixOf([2, gift], [1, box]), mixOf([3, gift], [1, tin]), mixOf([2, box], [2, gift]), gift, gift],
    counterTop: { pbr: 'wood', scale: 0.6, roughness: 0.55 }, counterBody: { color: '#8a1c1c', roughness: 0.5 },
    light: { color: '#ffe9cc', power: 0.85 }, attire: [{ shirt: '#f2f2f2' }, {}],
  },
  souvenir: {
    wall: '#f2efe6', floor: 'tiles', frame: 'white', counter: 'front', back: 'shelves', stock: '#c8414a', floorStock: 'none', pegs: true,
    shelves: [mixOf([2, choc], [2, gift]), mixOf([3, box], [2, tin]), mixOf([2, choc], [2, box]), mixOf([2, tin], [1, gift]), gift],
    counterTop: { color: '#e9e9e6', roughness: 0.4 }, counterBody: { color: '#c8141e', roughness: 0.45 },
    light: { color: '#fff6e6', power: 1.0 }, attire: [{ shirt: '#c8141e' }, { shirt: '#f2f2f2' }, {}],
  },
};

// hardware shops: steel racking, boxed fittings and tins of paint, cartons on the floor
STYLES.hardware = { ...STYLES.provision, frame: 'steel', stock: '#7f8a93', floorStock: 'cartons', shelves: [mixOf([2, tin], [2, box]), mixOf([3, box], [1, tin]), box, mixOf([2, box], [1, tin]), box] };
const CEILING: MatSpec = { pbr: 'plaster', scale: 3, color: '#f4f2ea', bright: 1.55, roughness: 0.95, normalScale: 0.3 };
const LEVELS = [0.16, 0.56, 0.96, 1.36, 1.78];
const SHELF_TOP = 2.16;

const floorMeanOf = (st: ShopStyle) => (st.floor === 'mosaic' || st.floor === 'terrazzo' || st.floor === 'cement' ? FLOOR_MEAN[st.floor] : st.floor === 'tiles' ? '#d9d7d0' : '#8f6d4b');
const farOf = (st: ShopStyle) => ({ wall: st.wall, dado: st.wall, floor: floorMeanOf(st), dadoH: 0, side: st.stock, sideH: SHELF_TOP });

function build(b: RoomBuilder, o: Parameters<RoomKind['build']>[1], d: Parameters<RoomKind['build']>[2], rnd: () => number): RoomContent {
  const dc = roomDecals();
  const st = STYLES[o.front] ?? STYLES.provision;
  const W = d.width, Dp = d.depth, H = d.height;
  const flip = rnd() < 0.5; // which side the cash desk and the doorway shelf gap are on
  const X = (x: number) => (flip ? W - x : x);
  const people: PersonSlot[] = [];
  let variant = 1 + Math.floor(rnd() * 900);
  const frame = st.frame === 'wood' ? WOOD_FRAME : st.frame === 'white' ? WHITE_FRAME : STEEL_FRAME;
  const paint: MatSpec = { pbr: 'plaster', scale: 2.4, color: st.wall, bright: 1.6, roughness: 0.92, normalScale: 0.35 };
  const g = new Goods(Math.floor(rnd() * 100000) + 3);

  // ------------------------------------------------------------ shell
  const floorIsPainted = st.floor === 'mosaic' || st.floor === 'terrazzo' || st.floor === 'cement';
  const floorMean = floorMeanOf(st);
  if (floorIsPainted) b.floor(floorMaterial(st.floor as FloorKind), 0, 0, W, Dp, 0, true, 0.4, { boxMap: FLOOR_REPEAT, ao: true, flat: floorMean });
  else if (st.floor === 'tiles') b.floor({ pbr: 'tiles', scale: 2.4, color: '#e9e6dd', roughness: 0.4 }, 0, 0, W, Dp, 0, true, 0.4);
  else b.floor({ pbr: 'woodfloor', scale: 1.6, roughness: 0.6 }, 0, 0, W, Dp, 0, true, 0.4);
  b.floor(CEILING, 0, 0, W, Dp, H, false, 0.5);
  b.wall(paint, 0.001, 0, 0.001, Dp, 0, H, [1, 0]);
  b.wall(paint, W - 0.001, 0, W - 0.001, Dp, 0, H, [-1, 0]);
  b.wall(paint, 0, Dp, W, Dp, 0, H, [0, -1]);
  if (d.openX0 > 0.03) b.wall(paint, 0, 0.02, d.openX0, 0.02, 0, H, [0, 1]);
  if (W - d.openX1 > 0.03) b.wall(paint, d.openX1, 0.02, W, 0.02, 0, H, [0, 1]);
  b.wall(paint, d.openX0, 0.02, d.openX1, 0.02, d.openH, H, [0, 1]);

  // ------------------------------------------------------------ shelving bays down both walls
  const SD = 0.38; // shelf depth
  const backZone = st.counter === 'back' ? 1.75 : 0.5; // kept clear at the back for the counter (or just a walkway)
  const frontGap = 0.4;
  const deskZ1 = st.counter === 'front' ? 2.0 : 0; // the cash desk takes the first metres of one wall
  /** One run of bays along the wall at x = xw (facing f = +1 into +x, -1 into -x), from z0 to z1. */
  const shelvingZ = (xw: number, f: 1 | -1, z0: number, z1: number) => {
    if (z1 - z0 < 0.7) return;
    const nb = Math.max(1, Math.round((z1 - z0) / 1.15));
    const bw = (z1 - z0) / nb;
    const xc = xw + (f * SD) / 2;
    b.box(frame, xw + f * 0.012, 0, (z0 + z1) / 2, 0.016, SHELF_TOP, z1 - z0); // back panel
    for (let i = 0; i <= nb; i++) b.box(frame, xc, 0, z0 + i * bw, SD, SHELF_TOP, 0.03); // uprights
    b.box(frame, xc, 0, (z0 + z1) / 2, SD, 0.1, z1 - z0); // plinth
    shadowBlob(b, dc, xc + f * 0.2, (z0 + z1) / 2, SD + 0.5, z1 - z0 + 0.3);
    for (let i = 0; i < nb; i++) {
      const a = z0 + i * bw + 0.02, c = z0 + (i + 1) * bw - 0.02;
      LEVELS.forEach((y, li) => {
        b.box(frame, xc, y - 0.022, (a + c) / 2, SD, 0.022, c - a);
        const head = (LEVELS[li + 1] ?? SHELF_TOP) - y - 0.05;
        if (st.jars && li >= 2 && li <= 3) {
          // glass jars of dried herbs, shoulder to shoulder
          for (let z = a + 0.14; z < c - 0.1; z += 0.23) herbJarG(g, xc + f * 0.02, y, z, Math.floor(rnd() * 8), 0.2, Math.min(0.3, head), f > 0 ? Math.PI / 2 : -Math.PI / 2);
        } else if (st.pegs && li >= 2 && li <= 3) {
          // pegboard: cards hanging on prongs
          for (let z = a + 0.1; z < c - 0.06; z += 0.13) hangCard(g, rnd() < 0.5 ? 'magnet' : 'keychain', xw + f * 0.03, y + 0.05, z, 0.09, 0.13, f > 0 ? Math.PI / 2 : -Math.PI / 2, 0.14);
        } else g.shelfZ(a, c, xw + f * SD, f, SD - 0.04, y, head, st.shelves[Math.min(li, st.shelves.length - 1)], li === 0 ? 1 : 2);
        // the same shelf as one band of the stock's colour, for the simplified room
        b.add({ color: st.stock, roughness: 0.7 }, new THREE.BoxGeometry(SD * 0.7, Math.min(0.26, head) * 0.8, c - a - 0.04), b.at(xc, y + Math.min(0.26, head) * 0.4, (a + c) / 2), { flatOnly: true });
      });
    }
  };
  const zEnd = Dp - backZone;
  // one wall carries the full run; the other starts after the cash desk
  const wallA = X(0), wallB = X(W);
  shelvingZ(wallA, wallA === 0 ? 1 : -1, frontGap, zEnd);
  shelvingZ(wallB, wallB === 0 ? 1 : -1, Math.max(frontGap, deskZ1 + 0.15), zEnd);
  // an island of low shelving down the middle of a wide shop
  if (W > 4.5 && zEnd - 2.2 > 1.6) {
    const ix = W / 2, iz0 = 2.1, iz1 = Math.min(zEnd - 0.9, iz0 + 3.5);
    b.box(frame, ix, 0, (iz0 + iz1) / 2, 0.03, 1.4, iz1 - iz0);
    b.box(frame, ix, 0, (iz0 + iz1) / 2, 0.76, 0.1, iz1 - iz0);
    shadowBlob(b, dc, ix, (iz0 + iz1) / 2, 1.3, iz1 - iz0 + 0.4);
    for (const y of [0.14, 0.52, 0.9]) {
      b.box(frame, ix, y - 0.022, (iz0 + iz1) / 2, 0.76, 0.022, iz1 - iz0);
      for (const f of [1, -1] as const) g.shelfZ(iz0 + 0.03, iz1 - 0.03, ix - f * 0.38, -f as 1 | -1, 0.34, y, 0.3, st.shelves[y < 0.3 ? 0 : 2], 1);
      b.add({ color: st.stock, roughness: 0.7 }, new THREE.BoxGeometry(0.6, 0.22, iz1 - iz0 - 0.06), b.at(ix, y + 0.11, (iz0 + iz1) / 2), { flatOnly: true });
    }
  }

  // ------------------------------------------------------------ counter and shopkeeper
  const female = rnd() < 0.5;
  const attire = st.attire[Math.floor(rnd() * st.attire.length)];
  if (st.counter === 'front') {
    // cash desk beside the entrance, against the wall: the shopkeeper sits facing the door
    const cx = W - 0.62; // canonical: against the right wall
    const x0 = Math.min(X(cx - 0.42), X(cx + 0.42)), x1 = Math.max(X(cx - 0.42), X(cx + 0.42));
    b.slab(st.counterBody, x0, 0, 0.75, x1, 0.86, 1.35);
    b.slab(st.counterTop, x0 - 0.02, 0.86, 0.73, x1 + 0.02, 0.9, 1.37);
    shadowBlob(b, dc, X(cx), 1.05, 1.3, 1.1);
    // on it: the till, a calculator, a jar of sweets, the payment card
    b.box({ color: '#2a2b2d', roughness: 0.5 }, X(cx + 0.12), 0.9, 1.0, 0.3, 0.1, 0.34, 0, { detail: true });
    b.box({ color: '#1b1c1e', roughness: 0.4 }, X(cx + 0.12), 1.0, 1.1, 0.26, 0.16, 0.03, 0, { detail: true });
    wallPrint(b, dc.qr, X(cx - 0.22), 0.985, 0.82, 0.11, 0.14, Math.PI, '#e9e9e9', '#d9d2e6');
    b.lathe(KM.glass, X(cx - 0.2), 0.9, 1.18, [[0.0005, 0], [0.06, 0], [0.065, 0.01], [0.065, 0.14], [0.05, 0.16], [0.05, 0.175]], 12, [1, 4], { detail: true, noFlat: true });
    people.push({ x: X(cx), z: 1.78, face: Math.PI, role: 'staff', female, variant: variant++, attire, must: true, talk: rnd() < 0.5 });
  } else {
    // counter across the back, the shopkeeper behind it facing the street
    const c0 = Math.max(0.55, W * 0.2), c1 = Math.min(W - 0.55, W * 0.8), cz = Dp - 1.25;
    b.slab(st.counterBody, c0, 0, cz - 0.28, c1, 0.92, cz + 0.28);
    b.slab(st.counterTop, c0 - 0.03, 0.92, cz - 0.31, c1 + 0.03, 0.96, cz + 0.31);
    shadowBlob(b, dc, (c0 + c1) / 2, cz, c1 - c0 + 0.6, 1.2);
    // brass scale, paper and string, a tin of receipts
    b.lathe(KM.gold, (c0 + c1) / 2 + 0.45, 0.96, cz, [[0.0005, 0], [0.09, 0], [0.095, 0.008], [0.03, 0.02], [0.012, 0.03], [0.012, 0.16], [0.0005, 0.165]], 14, [2, 5], { detail: true });
    b.cyl(KM.gold, (c0 + c1) / 2 + 0.45, 1.125, cz, 0.11, 0.1, 0.012, 16, { detail: true });
    b.box({ color: '#e9dcc0', roughness: 0.9 }, (c0 + c1) / 2 - 0.4, 0.96, cz - 0.05, 0.34, 0.02, 0.26, 0.15, { detail: true });
    wallPrint(b, dc.qr, c0 + 0.2, 1.045, cz - 0.2, 0.11, 0.14, Math.PI, '#e9e9e9', '#d9d2e6');
    people.push({ x: (c0 + c1) / 2, z: Dp - 0.62, face: Math.PI, role: 'staff', female, variant: variant++, attire, must: true });
    if (st.back === 'drawers') {
      // the wall of small herb drawers behind the counter, each with its brass pull and label
      const dw = 0.2, dh = 0.15, cols = Math.floor((c1 - c0 + 0.4) / dw), rows = 9, x0 = (c0 + c1) / 2 - (cols * dw) / 2;
      b.slab(WOOD_FRAME, x0 - 0.04, 0.55, Dp - 0.28, x0 + cols * dw + 0.04, 0.55 + rows * dh + 0.06, Dp - 0.002);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) g.add('plane', g.cell('drawer', (r * 5 + c) % 16), x0 + (c + 0.5) * dw, 0.58 + r * dh, Dp - 0.285, dw - 0.012, dh - 0.012, 0.01, Math.PI);
      b.add({ color: '#5a3a22', roughness: 0.6 }, new THREE.BoxGeometry(cols * dw, rows * dh, 0.01), b.at((c0 + c1) / 2, 0.58 + (rows * dh) / 2, Dp - 0.29), { flatOnly: true });
    } else {
      // shelves on the back wall behind the counter
      b.slab(frame, c0 - 0.2, 0, Dp - 0.36, c1 + 0.2, SHELF_TOP, Dp - 0.34);
      for (const y of [0.96, 1.36, 1.78]) {
        b.slab(frame, c0 - 0.2, y - 0.022, Dp - 0.34, c1 + 0.2, y, Dp - 0.01);
        g.shelfX(c0 - 0.18, c1 + 0.18, Dp - 0.34, -1, 0.3, y, 0.36, st.shelves[y < 1 ? 1 : 3], 1);
        b.add({ color: st.stock, roughness: 0.7 }, new THREE.BoxGeometry(c1 - c0 + 0.3, 0.24, 0.2), b.at((c0 + c1) / 2, y + 0.12, Dp - 0.2), { flatOnly: true });
      }
    }
  }

  // ------------------------------------------------------------ stock on the floor by the entrance
  if (st.floorStock !== 'none') {
    const fx = X(st.counter === 'front' ? 0.75 : W - 0.75), n = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const x = fx + (rnd() - 0.5) * 0.25, z = 0.55 + i * 0.5;
      if (st.floorStock === 'sacks') {
        // rice sacks, two or three high, slumped
        const hgt = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < hgt; k++) {
          const sack = new THREE.SphereGeometry(0.5, 12, 8).scale(0.62, 0.17, 0.42);
          b.add({ color: k % 2 ? '#e9e2cf' : '#ded6bf', roughness: 0.95 }, sack, b.at(x + (rnd() - 0.5) * 0.04, 0.085 + k * 0.15, z, (rnd() - 0.5) * 0.3));
        }
      } else {
        const hgt = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < hgt; k++) b.box({ color: k % 2 ? '#b08a56' : '#a67f4c', roughness: 0.9 }, x + (rnd() - 0.5) * 0.03, k * 0.3, z, 0.42, 0.3, 0.32, (rnd() - 0.5) * 0.25);
      }
      shadowBlob(b, dc, x, z, 0.8, 0.7);
    }
  }

  // ------------------------------------------------------------ customers browsing the shelves
  const aisle = W > 4.5 ? W * 0.27 : W / 2;
  for (let i = 0; i < 2; i++) {
    if (rnd() > 0.55) continue;
    const z = 2.2 + rnd() * Math.max(0.2, zEnd - 3.4);
    const left = rnd() < 0.5;
    people.push({ x: left ? Math.min(aisle, 1.15) : Math.max(W - aisle, W - 1.15), z, face: left ? -Math.PI / 2 : Math.PI / 2, role: 'stand', female: rnd() < 0.55, variant: variant++ });
  }

  // ------------------------------------------------------------ walls and ceiling
  wallClock(b, dc, W / 2 + (flip ? 0.9 : -0.9), 2.55, Dp - 0.004, Math.PI);
  wallPrint(b, dc.calendar, W / 2 + (flip ? -1.0 : 1.0), 2.45, Dp - 0.004, 0.26, 0.39, Math.PI, null, '#c9414a');
  const fans: { x: number; y: number; z: number }[] = [];
  for (let z = 1.3; z < Dp - 0.5; z += 2.4) for (const x of W > 4.2 ? [W * 0.3, W * 0.7] : [W / 2]) tubeLight(b, x, H, z, 1.22, Math.PI / 2);
  if (st.frame === 'wood') fans.push(fanHub(b, W / 2, H, Math.min(Dp - 1.5, 3.2)));
  b.extra('main', (parent) => g.flush(parent));
  return { people, fans, light: st.light, far: farOf(st) };
}

export const shelfShopRoom: RoomKind = { fronts: Object.keys(STYLES), maxDepth: 8.5, build, far: (o) => farOf(STYLES[o.front] ?? STYLES.provision) };
