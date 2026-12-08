// Places you sit down in, as real rooms: restaurants, cafes, bars and izakayas, bakeries. One generator;
// the trade sets the finishes, the tables, where the service counter is and what stands on and behind it
// (bottle shelves for a bar, a pastry case for a bakery or cafe, a cashier desk and drinks fridge for a
// restaurant), and how the room is lit.
import * as THREE from 'three';
import type { MatSpec } from '../../interiors/kit';
import { Goods, ITEMS } from '../../interiors/goods';
import { cached, mergeAll, roundBoxGeo } from '../hawker/propGeo';
import { RoomBuilder } from './rb';
import { roomDecals, type RoomDecals } from './roomTex';
import { KM, CHAIR_SEAT, TABLE_TOP, condiments, drinksFridge, fanHub, kopiChair, kopiCup, marbleTable, shadowBlob, tissuePack, tubeLight, wallClock, wallPrint, wallTv } from './kopiProps';
import type { PersonSlot, RoomContent, RoomKind } from './types';

interface DiningStyle {
  wall: string;
  /** lower wall: a timber or painted dado to this height (0 = none) */
  dado: string | null;
  floor: MatSpec;
  floorMean: string;
  table: 'square' | 'round' | 'marble';
  chair: MatSpec;
  /** the service counter: along the back wall, or along one side wall (a bar) */
  counter: 'back' | 'side';
  counterTop: MatSpec;
  counterBody: MatSpec;
  /** on / behind the counter */
  feature: 'bottles' | 'pastry' | 'cashier';
  lamps: 'tubes' | 'pendants';
  light: { color: string; power: number };
  attire: { apron?: string; shirt?: string }[];
  busy: number;
}

const WOOD_FLOOR: MatSpec = { pbr: 'woodfloor', scale: 1.6, roughness: 0.55 };
const DARK_FLOOR: MatSpec = { pbr: 'woodfloor', scale: 1.6, color: '#8a8078', roughness: 0.5 };
const TILE_FLOOR: MatSpec = { pbr: 'tiles', scale: 2.4, color: '#e6e1d6', roughness: 0.4 };
const STYLES: Record<string, DiningStyle> = {
  restaurant: {
    wall: '#f1e9d6', dado: null, floor: TILE_FLOOR, floorMean: '#d6d1c6', table: 'square', chair: KM.wood, counter: 'back', feature: 'cashier', lamps: 'tubes',
    counterTop: { pbr: 'marble', scale: 0.9, bright: 1.4, roughness: 0.3 }, counterBody: { color: '#7a1f1a', roughness: 0.45 },
    light: { color: '#fff0d8', power: 0.9 }, attire: [{ shirt: '#f2f2f2' }, { apron: '#7a1a1a' }, { shirt: '#1b1b1b' }], busy: 0.75,
  },
  cafe: {
    wall: '#ece7dc', dado: null, floor: WOOD_FLOOR, floorMean: '#9a7651', table: 'round', chair: { pbr: 'wood', scale: 0.45, roughness: 0.55 }, counter: 'back', feature: 'pastry', lamps: 'pendants',
    counterTop: { pbr: 'wood', scale: 0.6, roughness: 0.4 }, counterBody: { color: '#e9e6de', roughness: 0.5 },
    light: { color: '#ffe6c2', power: 0.9 }, attire: [{ apron: '#2f2f2f' }, { apron: '#5a4632' }, { apron: '#1f3b2c' }], busy: 0.5,
  },
  bar: {
    wall: '#3a2a22', dado: '#241812', floor: DARK_FLOOR, floorMean: '#6a5a4c', table: 'round', chair: KM.wood, counter: 'side', feature: 'bottles', lamps: 'pendants',
    counterTop: { pbr: 'wood_dark', scale: 0.6, bright: 1.2, roughness: 0.3 }, counterBody: { pbr: 'wood_dark', scale: 0.6, roughness: 0.55 },
    light: { color: '#ffcf96', power: 0.62 }, attire: [{ shirt: '#1b1b1b' }, { apron: '#1b1b1b' }], busy: 0.45,
  },
  izakaya: {
    wall: '#d9ccb2', dado: '#4a3423', floor: DARK_FLOOR, floorMean: '#6a5a4c', table: 'square', chair: KM.wood, counter: 'side', feature: 'bottles', lamps: 'pendants',
    counterTop: { pbr: 'wood', scale: 0.6, roughness: 0.4 }, counterBody: { pbr: 'wood_dark', scale: 0.6, roughness: 0.55 },
    light: { color: '#ffd9a6', power: 0.72 }, attire: [{ apron: '#1f2f4a' }, { shirt: '#1b1b1b' }], busy: 0.55,
  },
  bakery: {
    wall: '#f1e7d2', dado: null, floor: TILE_FLOOR, floorMean: '#d6d1c6', table: 'round', chair: { pbr: 'wood', scale: 0.45, roughness: 0.55 }, counter: 'back', feature: 'pastry', lamps: 'tubes',
    counterTop: { pbr: 'marble', scale: 0.9, bright: 1.4, roughness: 0.3 }, counterBody: { color: '#f2ede2', roughness: 0.5 },
    light: { color: '#fff0d4', power: 1.0 }, attire: [{ apron: '#f2f2f2' }, { apron: '#b98448' }], busy: 0.3,
  },
};
const CEILING: MatSpec = { pbr: 'plaster', scale: 3, color: '#f7f5ee', bright: 2.4, roughness: 0.95, normalScale: 0.25 };
const farOf = (st: DiningStyle) => ({ wall: st.wall, dado: st.dado ?? st.wall, floor: st.floorMean, dadoH: st.dado ? 1.05 : 0 });

/** Square four-legged timber table, 0.75 m, top at TABLE_TOP. */
function squareTableGeo(): THREE.BufferGeometry {
  return cached('diningsquare', () => {
    const parts: THREE.BufferGeometry[] = [roundBoxGeo(0.76, 0.034, 0.76, 0.01).clone().translate(0, TABLE_TOP - 0.017, 0)];
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(new THREE.BoxGeometry(0.05, TABLE_TOP - 0.034, 0.05).translate(x * 0.33, (TABLE_TOP - 0.034) / 2, z * 0.33));
    for (const [x, z, w, d] of [[0, -0.33, 0.61, 0.022], [0, 0.33, 0.61, 0.022], [-0.33, 0, 0.022, 0.61], [0.33, 0, 0.022, 0.61]]) parts.push(new THREE.BoxGeometry(w, 0.07, d).translate(x, TABLE_TOP - 0.07, z));
    return mergeAll(parts);
  });
}
/** Small round cafe table on a steel pedestal, 0.6 m. */
function cafeTableGeo(): { top: THREE.BufferGeometry; base: THREE.BufferGeometry } {
  return {
    top: cached('cafetop', () => new THREE.CylinderGeometry(0.3, 0.3, 0.028, 28).translate(0, TABLE_TOP - 0.014, 0)),
    base: cached('cafebase', () => mergeAll([new THREE.CylinderGeometry(0.025, 0.025, TABLE_TOP - 0.05, 10).translate(0, (TABLE_TOP - 0.05) / 2 + 0.02, 0), new THREE.CylinderGeometry(0.2, 0.22, 0.02, 20).translate(0, 0.01, 0)])),
  };
}
/** Warm pendant lamp: cord, enamel shade, glowing bulb. */
function pendant(b: RoomBuilder, x: number, z: number, ceil: number, drop: number, shade: string) {
  b.cyl({ color: '#1b1b1b', roughness: 0.6 }, x, ceil - drop, z, 0.004, 0.004, drop, 5, { detail: true });
  b.lathe({ color: shade, roughness: 0.4, side: THREE.DoubleSide }, x, ceil - drop - 0.16, z, [[0.17, 0], [0.15, 0.06], [0.08, 0.13], [0.03, 0.16]], 16);
  b.add(KM.warmLamp, new THREE.SphereGeometry(0.04, 10, 8), b.at(x, ceil - drop - 0.11, z), { noFlat: false });
}

function build(b: RoomBuilder, o: Parameters<RoomKind['build']>[1], d: Parameters<RoomKind['build']>[2], rnd: () => number): RoomContent {
  const dc: RoomDecals = roomDecals();
  const st = STYLES[o.front] ?? STYLES.restaurant;
  const W = d.width, Dp = d.depth, H = d.height;
  const flip = rnd() < 0.5;
  const X = (x: number) => (flip ? W - x : x);
  const RY = (ry: number) => (flip ? -ry : ry);
  const people: PersonSlot[] = [];
  const fans: { x: number; y: number; z: number }[] = [];
  let variant = 1 + Math.floor(rnd() * 900);
  const paint: MatSpec = { pbr: 'plaster', scale: 2.4, color: st.wall, bright: 2.35, roughness: 0.92, normalScale: 0.3 };
  const g = new Goods(Math.floor(rnd() * 100000) + 5);

  // ------------------------------------------------------------ shell
  b.floor(st.floor, 0, 0, W, Dp, 0, true, 0.4);
  b.floor(CEILING, 0, 0, W, Dp, H, false, 0.5);
  const DH = st.dado ? 1.05 : 0;
  const dadoMat: MatSpec | null = st.dado ? { pbr: 'wood_dark', scale: 0.7, color: st.dado, bright: 2.2, roughness: 0.55 } : null;
  const wall = (x0: number, z0: number, x1: number, z1: number, f: [number, number]) => {
    if (dadoMat) {
      b.wall(dadoMat, x0, z0, x1, z1, 0, DH, f);
      b.box(dadoMat, (x0 + x1) / 2 + f[0] * 0.01, DH - 0.02, (z0 + z1) / 2 + f[1] * 0.01, Math.hypot(x1 - x0, z1 - z0), 0.05, 0.02, Math.atan2(-(z1 - z0), x1 - x0));
    }
    b.wall(paint, x0, z0, x1, z1, DH, H, f);
  };
  wall(0.001, 0, 0.001, Dp, [1, 0]);
  wall(W - 0.001, 0, W - 0.001, Dp, [-1, 0]);
  wall(0, Dp, W, Dp, [0, -1]);
  if (d.openX0 > 0.03) wall(0, 0.02, d.openX0, 0.02, [0, 1]);
  if (W - d.openX1 > 0.03) wall(d.openX1, 0.02, W, 0.02, [0, 1]);
  b.wall(paint, d.openX0, 0.02, d.openX1, 0.02, d.openH, H, [0, 1]);

  // ------------------------------------------------------------ service counter
  const female = rnd() < 0.5;
  const attire = st.attire[Math.floor(rnd() * st.attire.length)];
  const CH = st.counter === 'side' ? 1.08 : 0.95;
  let tablesX0 = 0.2, tablesX1 = W - 0.2, tablesZ1 = Dp - 0.3;
  if (st.counter === 'back') {
    const c0 = Math.max(0.4, W * 0.14), c1 = Math.min(W - 0.4, W * 0.86), cz = Dp - 1.35;
    b.slab(st.counterBody, c0, 0, cz - 0.3, c1, CH - 0.04, cz + 0.3);
    b.add(st.counterTop, roundBoxGeo(c1 - c0 + 0.06, 0.04, 0.66, 0.012), b.at((c0 + c1) / 2, CH - 0.02, cz), { boxMap: 0.9 });
    shadowBlob(b, dc, (c0 + c1) / 2, cz, c1 - c0 + 0.6, 1.3);
    tablesZ1 = cz - 0.75;
    if (st.feature === 'pastry') {
      // glass pastry case on the counter: two shelves of buns and cakes under a lit hood
      const pw = Math.min(1.5, (c1 - c0) * 0.55), px = X(c0 + pw / 2 + 0.1);
      for (const y of [0, 0.19]) b.add(KM.steel, new THREE.BoxGeometry(pw, 0.012, 0.46), b.at(px, CH + 0.02 + y, cz), { detail: y > 0 });
      b.add(KM.glass, new THREE.BoxGeometry(pw, 0.42, 0.5), b.at(px, CH + 0.21, cz), { noFlat: true });
      b.add(KM.steel, new THREE.BoxGeometry(pw + 0.02, 0.03, 0.52), b.at(px, CH + 0.435, cz));
      b.add(KM.warmLamp, new THREE.BoxGeometry(pw - 0.1, 0.01, 0.03), b.at(px, CH + 0.415, cz - 0.15), { noFlat: true });
      for (const y of [0.03, 0.22])
        for (let x = -pw / 2 + 0.1; x < pw / 2 - 0.06; x += 0.115)
          for (const z of [-0.12, 0.02, 0.15]) if (rnd() < 0.85) g.add('bun', g.cell('solid', rnd() < 0.5 ? 5 : 6), px + x, CH + y, cz + z, 0.1, 0.06, 0.1, rnd() * 6, 0, 0, 0.95 + rnd() * 0.1);
      b.add({ color: '#b98448', roughness: 0.8 }, new THREE.BoxGeometry(pw - 0.1, 0.3, 0.3), b.at(px, CH + 0.2, cz), { flatOnly: true });
      // espresso machine (a cafe) or the bread slicer and scale (a bakery) at the other end
      const mx = X(c1 - 0.45);
      b.add(KM.steel, roundBoxGeo(0.56, 0.4, 0.42, 0.03), b.at(mx, CH + 0.2, cz));
      for (const s of [-1, 1]) b.add(KM.blackSteel, new THREE.CylinderGeometry(0.03, 0.025, 0.06, 10), b.at(mx + s * 0.13, CH + 0.1, cz - 0.24), { detail: true });
      for (let i = 0; i < 5; i++) kopiCup(b, b.at(mx - 0.2 + i * 0.1, CH + 0.4, cz + 0.05, i), false, false);
    } else {
      // cashier: till, card reader, a lucky cat, the drinks fridge against the back wall
      const tx = X(c0 + 0.5);
      b.box({ color: '#2a2b2d', roughness: 0.5 }, tx, CH, cz, 0.32, 0.1, 0.36, 0, { detail: true });
      b.box({ color: '#15161a', roughness: 0.3 }, tx, CH + 0.1, cz + 0.1, 0.3, 0.2, 0.03, 0, { detail: true });
      wallPrint(b, dc.qr, tx + (flip ? -0.4 : 0.4), CH + 0.085, cz - 0.2, 0.11, 0.14, Math.PI, '#e9e9e9', '#d9d2e6');
      b.lathe({ color: '#f1d27a', roughness: 0.3, metalness: 0.4 }, X(c1 - 0.3), CH, cz - 0.1, [[0.0005, 0], [0.06, 0], [0.075, 0.05], [0.07, 0.11], [0.05, 0.15], [0.055, 0.19], [0.03, 0.22], [0.0005, 0.225]], 14, [1], { detail: true });
      drinksFridge(b, dc, b.at(X(W - 0.5), 0, Dp - 0.36, Math.PI), rnd);
      shadowBlob(b, dc, X(W - 0.5), Dp - 0.4, 1.0, 1.0);
    }
    people.push({ x: (c0 + c1) / 2 + (flip ? 0.35 : -0.35), z: Dp - 0.68, face: Math.PI, role: 'staff', female, variant: variant++, attire, must: true });
  } else {
    // a bar down one side: the counter, stools along it, shelves of bottles on the wall behind, lit from below
    const bx = W - 0.95, z0 = 1.2, z1 = Math.min(Dp - 1.0, 6.2); // canonical: counter 0.95 m off the right wall
    const x0 = Math.min(X(bx - 0.28), X(bx + 0.28)), x1 = Math.max(X(bx - 0.28), X(bx + 0.28));
    b.slab(st.counterBody, x0, 0, z0, x1, CH - 0.05, z1);
    b.add(st.counterTop, roundBoxGeo(0.7, 0.05, z1 - z0 + 0.1, 0.015), b.at(X(bx - 0.04), CH - 0.025, (z0 + z1) / 2), { boxMap: 0.6 });
    shadowBlob(b, dc, X(bx), (z0 + z1) / 2, 1.3, z1 - z0 + 0.5);
    const wx = X(W - 0.004), f = flip ? 1 : -1;
    for (const y of [1.25, 1.6, 1.95]) {
      b.slab(st.counterBody, Math.min(wx, wx + f * 0.2), y - 0.025, z0 + 0.1, Math.max(wx, wx + f * 0.2), y, z1 - 0.1);
      g.shelfZ(z0 + 0.14, z1 - 0.14, wx + f * 0.2, f as 1 | -1, 0.18, y, 0.3, (gg) => ITEMS.bottle(gg), 1);
      b.add(KM.warmLamp, new THREE.BoxGeometry(0.012, 0.012, z1 - z0 - 0.3), b.at(wx + f * 0.19, y - 0.035, (z0 + z1) / 2), { noFlat: true });
      b.add({ color: '#7a5a2c', roughness: 0.5 }, new THREE.BoxGeometry(0.1, 0.22, z1 - z0 - 0.3), b.at(wx + f * 0.1, y + 0.11, (z0 + z1) / 2), { flatOnly: true });
    }
    // bar stools with drinkers, and glasses on the bar
    const sxl = X(bx - 0.62);
    for (let z = z0 + 0.45; z < z1 - 0.3; z += 0.72) {
      b.cyl(KM.blackSteel, sxl, 0, z, 0.02, 0.02, 0.74, 8);
      b.cyl(KM.blackSteel, sxl, 0, z, 0.19, 0.21, 0.02, 16);
      b.cyl(st.chair, sxl, 0.74, z, 0.17, 0.16, 0.05, 18);
      b.add(KM.chrome, new THREE.TorusGeometry(0.13, 0.008, 5, 16).rotateX(Math.PI / 2), b.at(sxl, 0.3, z), { detail: true });
      shadowBlob(b, dc, sxl, z, 0.55);
      if (rnd() < st.busy) {
        people.push({ x: sxl, z, face: RY(Math.PI / 2), role: 'diner', female: rnd() < 0.45, variant: variant++, seat: 0.79 });
        b.lathe(KM.glass, X(bx - 0.2), CH, z + 0.08, [[0.0005, 0], [0.03, 0], [0.032, 0.005], [0.036, 0.12], [0.037, 0.125]], 12, [1], { detail: true, noFlat: true });
        b.cyl({ color: '#b9791c', roughness: 0.15 }, X(bx - 0.2), CH + 0.006, z + 0.08, 0.031, 0.029, 0.085, 10, { detail: true });
      }
    }
    people.push({ x: X(bx + 0.52), z: (z0 + z1) / 2, face: RY(-Math.PI / 2), role: 'staff', female, variant: variant++, attire, must: true });
    if (flip) tablesX0 = 1.9;
    else tablesX1 = W - 1.9;
  }

  // ------------------------------------------------------------ tables, chairs, diners
  const CD = st.table === 'round' ? 0.62 : 0.72;
  const span = tablesX1 - tablesX0;
  const cols = span > 5 ? 3 : span > 2.9 ? 2 : 1;
  for (let ci = 0; ci < cols; ci++) {
    const tx = tablesX0 + (span * (ci + 0.5)) / cols;
    for (let tz = 1.45 + (ci % 2) * 0.2; tz + 0.6 < tablesZ1; tz += 2.05) {
      if (st.table === 'marble') marbleTable(b, dc, tx, tz, 0.42);
      else if (st.table === 'square') {
        b.add(st.chair === KM.wood ? KM.woodMid : st.chair, squareTableGeo(), b.at(tx, 0, tz));
        shadowBlob(b, dc, tx, tz, 1.1);
      } else {
        const t = cafeTableGeo();
        b.add({ pbr: 'wood', scale: 0.5, roughness: 0.45 }, t.top, b.at(tx, 0, tz));
        b.add(KM.blackSteel, t.base, b.at(tx, 0, tz));
        shadowBlob(b, dc, tx, tz, 0.9);
      }
      const seats = st.table === 'round' ? [0, Math.PI] : [0, Math.PI, Math.PI / 2, -Math.PI / 2];
      const used: number[] = [];
      for (const a of seats) {
        const dirX = Math.sin(a), dirZ = Math.cos(a);
        const chx = tx - dirX * CD, chz = tz - dirZ * CD;
        if (chx < 0.3 || chx > W - 0.3 || chz < 0.35 || chz > tablesZ1 + 0.3) continue;
        const taken = rnd() < st.busy;
        kopiChair(b, dc, chx, chz, a + (rnd() - 0.5) * (taken ? 0.08 : 0.45), st.chair);
        if (taken) {
          people.push({ x: chx, z: chz, face: a, role: 'diner', female: rnd() < 0.5, variant: variant++, seat: CHAIR_SEAT });
          used.push(a);
        }
      }
      for (const a of used) kopiCup(b, b.at(tx - Math.sin(a) * 0.17 + Math.cos(a) * 0.06, TABLE_TOP, tz - Math.cos(a) * 0.17 - Math.sin(a) * 0.06, rnd() * 6), rnd() < 0.4, true);
      if (st.table !== 'round') condiments(b, b.at(tx + 0.03, TABLE_TOP, tz + 0.02, rnd() * 6));
      if (rnd() < 0.5) tissuePack(b, b.at(tx - 0.08, TABLE_TOP, tz + 0.1, rnd() * 3));
    }
  }

  // ------------------------------------------------------------ walls and ceiling
  const wallX = st.counter === 'side' ? X(0.004) : X(W - 0.004), wf = st.counter === 'side' ? RY(Math.PI / 2) : RY(-Math.PI / 2);
  wallPrint(b, dc.dishes, wallX, 1.95, Math.min(Dp - 1.2, 2.6), 0.5, 0.78, wf, '#2a2a2a', '#f4ead2');
  // dressed walls: calendar, licence and grade, a television, lucky red paper
  const ow = st.counter === 'side' ? wallX : X(0.004), of = st.counter === 'side' ? wf : RY(Math.PI / 2);
  wallPrint(b, dc.calendar, ow, 1.9, Math.min(Dp - 0.8, 1.3), 0.26, 0.39, of, null, '#c9414a');
  wallPrint(b, dc.licence, wallX, 1.85, Math.min(Dp - 0.9, 4.1), 0.3, 0.22, wf, '#2a2a2a');
  wallPrint(b, dc.grade, wallX, 1.85, Math.min(Dp - 0.6, 4.6), 0.2, 0.26, wf, '#2a2a2a');
  wallPrint(b, dc.redPaper[0], W / 2, 2.55, Dp - 0.004, 0.36, 0.36, Math.PI, null, '#b3141d');
  if (st.lamps === 'tubes' && Dp > 5) wallTv(b, dc, ow, 2.7, Math.min(Dp - 1.4, 5.2), of);
  if (st.lamps === 'tubes') wallClock(b, dc, X(0.004), 2.3, Math.min(Dp - 1, 3.4), RY(Math.PI / 2));
  if (st.lamps === 'tubes') {
    for (let z = 1.3; z < Dp - 0.5; z += 2.4) for (const x of W > 4.2 ? [W * 0.3, W * 0.7] : [W / 2]) tubeLight(b, x, H, z, 1.22, Math.PI / 2);
    fans.push(fanHub(b, W / 2, H, Math.min(Dp - 1.5, 3.0)));
  } else {
    const shade = o.front === 'bar' ? '#1b1b1b' : o.front === 'izakaya' ? '#c9a66b' : '#2f4a3e';
    for (let z = 1.3; z < Dp - 0.6; z += 1.7) for (const x of W > 4.2 ? [W * 0.28, W * 0.72] : [W / 2]) pendant(b, x, z, H, 0.9, shade);
  }
  b.extra('main', (parent) => g.flush(parent));
  return { people, fans, light: st.light, far: farOf(st) };
}

export const diningRoom: RoomKind = { fronts: Object.keys(STYLES), maxDepth: 8.8, build, far: (o) => farOf(STYLES[o.front] ?? STYLES.restaurant) };
