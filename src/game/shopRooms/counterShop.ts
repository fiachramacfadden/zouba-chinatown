// Shops and offices you deal with across a counter or a desk, as real rooms: boutiques and other glazed
// retail, tailors, goldsmiths and money changers, bak kwa shops, clinics, offices and hotel lobbies.
// One generator; the trade sets the finishes, the counter (glass display cases or a reception desk),
// what lines the walls (garment rails, lit display shelves, waiting chairs) and how many people wait.
import * as THREE from 'three';
import type { MatSpec } from '../../interiors/kit';
import { Goods, ITEMS, mixOf, type Item } from '../../interiors/goods';
import { roundBoxGeo } from '../hawker/propGeo';
import { RoomBuilder } from './rb';
import { roomDecals } from './roomTex';
import { KM, CHAIR_SEAT, kopiChair, shadowBlob, tubeLight, wallClock, wallPrint } from './kopiProps';
import type { PersonSlot, RoomContent, RoomKind } from './types';

interface CounterStyle {
  wall: string;
  floor: MatSpec;
  floorMean: string;
  /** glass display cases across the room, or a solid reception desk at the back */
  counter: 'glass' | 'desk';
  body: MatSpec;
  /** what the cases and wall shelves hold */
  stock: ((g: Goods) => Item) | null;
  stockColor: string;
  walls: 'shelves' | 'rails' | 'chairs' | 'bare';
  light: { color: string; power: number };
  attire: { apron?: string; shirt?: string }[];
  customers: number;
}
const TILE: MatSpec = { pbr: 'tiles', scale: 2.4, color: '#e9e6dd', roughness: 0.35 };
const MARBLE: MatSpec = { pbr: 'marble', scale: 1.6, bright: 1.45, roughness: 0.25 };
const WOODF: MatSpec = { pbr: 'woodfloor', scale: 1.6, roughness: 0.55 };
const gift = ITEMS.giftbox, box = ITEMS.box, tin = ITEMS.tin;
const BY_FRONT: Record<string, CounterStyle> = {
  counter: { wall: '#7a1515', floor: MARBLE, floorMean: '#b9bcc0', counter: 'glass', body: { color: '#2a2a2a', roughness: 0.4 }, stock: null, stockColor: '#d9b24a', walls: 'shelves', light: { color: '#fff4dc', power: 1.0 }, attire: [{ shirt: '#f2f2f2' }, { shirt: '#1b1b1b' }], customers: 0.6 },
  bakkwa: { wall: '#a3161c', floor: TILE, floorMean: '#d6d1c6', counter: 'glass', body: { color: '#8b1a1a', roughness: 0.4 }, stock: gift, stockColor: '#8a2a1a', walls: 'shelves', light: { color: '#fff0d8', power: 1.0 }, attire: [{ apron: '#f2f2f2' }, { shirt: '#c8141e' }], customers: 0.7 },
  tailor: { wall: '#e6ded0', floor: WOODF, floorMean: '#9a7651', counter: 'desk', body: { pbr: 'wood_dark', scale: 0.6, roughness: 0.55 }, stock: null, stockColor: '#3a4660', walls: 'rails', light: { color: '#fff0d8', power: 0.85 }, attire: [{ shirt: '#f2f2f2' }, { shirt: '#c9d6e2' }], customers: 0.35 },
  hotel: { wall: '#3a2f27', floor: MARBLE, floorMean: '#b9bcc0', counter: 'desk', body: { pbr: 'wood_dark', scale: 0.6, roughness: 0.4 }, stock: null, stockColor: '#6a5a4c', walls: 'chairs', light: { color: '#ffe2b8', power: 0.7 }, attire: [{ shirt: '#1b1b1b' }, { shirt: '#f2f2f2' }], customers: 0.4 },
  glass: { wall: '#eef0ee', floor: TILE, floorMean: '#d6d1c6', counter: 'glass', body: { color: '#f1f1ee', roughness: 0.45 }, stock: mixOf([3, box], [1, tin], [1, gift]), stockColor: '#c9b9a0', walls: 'shelves', light: { color: '#f6f8ff', power: 1.0 }, attire: [{ shirt: '#1b1b1b' }, { shirt: '#f2f2f2' }, {}], customers: 0.5 },
};
/** The trade on the signboard refines a glazed front: clinics and offices are not boutiques. */
BY_FRONT.textiles = { ...BY_FRONT.tailor, stockColor: '#8a3a5a' }; // cloth merchants: the same rails and bolts
const BY_TRADE: Record<string, Partial<CounterStyle>> = {
  clinic: { counter: 'desk', walls: 'chairs', stock: null, body: { color: '#f1f1ee', roughness: 0.45 }, attire: [{ shirt: '#bfe0f2' }, { shirt: '#f2f2f2' }], customers: 0.7 },
  office: { counter: 'desk', walls: 'chairs', stock: null, body: { pbr: 'wood', scale: 0.6, roughness: 0.5 }, floor: WOODF, floorMean: '#9a7651', attire: [{ shirt: '#f2f2f2' }, { shirt: '#2f3d4f' }], customers: 0.2 },
  coworking: { counter: 'desk', walls: 'chairs', stock: null, floor: WOODF, floorMean: '#9a7651', customers: 0.3 },
  beauty: { wall: '#f3e6e4', counter: 'desk', walls: 'shelves', stock: mixOf([3, tin], [2, box]), stockColor: '#e3b6b0', attire: [{ shirt: '#1b1b1b' }, { apron: '#5b2a3a' }], customers: 0.5 },
  jeweller: { stockColor: '#e8c050' },
  'money changer': { wall: '#e9e4d6', stockColor: '#9aa6b0', customers: 0.8 },
};
const styleOf = (front: string, trade: string): CounterStyle => ({ ...(BY_FRONT[front] ?? BY_FRONT.glass), ...(BY_TRADE[trade] ?? {}) });
const CEILING: MatSpec = { pbr: 'plaster', scale: 3, color: '#f7f5ee', bright: 2.4, roughness: 0.95, normalScale: 0.25 };
const farOf = (st: CounterStyle) => ({ wall: st.wall, dado: st.wall, floor: st.floorMean, dadoH: 0, ...(st.walls === 'shelves' || st.walls === 'rails' ? { side: st.stockColor, sideH: 1.9 } : {}) });

function build(b: RoomBuilder, o: Parameters<RoomKind['build']>[1], d: Parameters<RoomKind['build']>[2], rnd: () => number): RoomContent {
  const dc = roomDecals();
  const st = styleOf(o.front, o.trade);
  const W = d.width, Dp = d.depth, H = d.height;
  const people: PersonSlot[] = [];
  let variant = 1 + Math.floor(rnd() * 900);
  const paint: MatSpec = { pbr: 'plaster', scale: 2.4, color: st.wall, bright: 2.35, roughness: 0.92, normalScale: 0.3 };
  const g = new Goods(Math.floor(rnd() * 100000) + 9);

  b.floor(st.floor, 0, 0, W, Dp, 0, true, 0.4);
  b.floor(CEILING, 0, 0, W, Dp, H, false, 0.5);
  b.wall(paint, 0.001, 0, 0.001, Dp, 0, H, [1, 0]);
  b.wall(paint, W - 0.001, 0, W - 0.001, Dp, 0, H, [-1, 0]);
  b.wall(paint, 0, Dp, W, Dp, 0, H, [0, -1]);
  if (d.openX0 > 0.03) b.wall(paint, 0, 0.02, d.openX0, 0.02, 0, H, [0, 1]);
  if (W - d.openX1 > 0.03) b.wall(paint, d.openX1, 0.02, W, 0.02, 0, H, [0, 1]);
  b.wall(paint, d.openX0, 0.02, d.openX1, 0.02, d.openH, H, [0, 1]);

  // ------------------------------------------------------------ the counter
  const cz = Math.min(Dp - 1.5, 4.2);
  const c0 = st.counter === 'glass' ? 0.5 : Math.max(0.6, W * 0.22), c1 = W - (st.counter === 'glass' ? 1.3 : Math.max(0.6, W * 0.22));
  const CH = st.counter === 'glass' ? 0.95 : 1.08;
  if (st.counter === 'glass') {
    // display case: solid base, glass top third lit from inside, stock on a felt bed
    b.slab(st.body, c0, 0, cz - 0.3, c1, 0.62, cz + 0.3);
    b.add(KM.glass, new THREE.BoxGeometry(c1 - c0, CH - 0.62, 0.6), b.at((c0 + c1) / 2, 0.62 + (CH - 0.62) / 2, cz), { noFlat: true });
    b.add(KM.chrome, new THREE.BoxGeometry(c1 - c0 + 0.02, 0.015, 0.62), b.at((c0 + c1) / 2, CH, cz));
    b.add(KM.warmLamp, new THREE.BoxGeometry(c1 - c0 - 0.1, 0.01, 0.02), b.at((c0 + c1) / 2, CH - 0.03, cz - 0.26), { noFlat: true });
    b.slab({ color: '#3a1418', roughness: 0.95 }, c0 + 0.02, 0.62, cz - 0.28, c1 - 0.02, 0.635, cz + 0.28);
    if (st.stock) g.shelfX(c0 + 0.05, c1 - 0.05, cz - 0.27, 1, 0.5, 0.64, 0.26, st.stock, 2);
    else for (let x = c0 + 0.12; x < c1 - 0.1; x += 0.11) for (const z of [-0.17, -0.02, 0.14]) if (rnd() < 0.8) b.add({ color: st.stockColor, roughness: 0.25, metalness: 0.9 }, new THREE.TorusGeometry(0.022 + rnd() * 0.012, 0.004, 5, 14).rotateX(Math.PI / 2 - 0.3), b.at(x, 0.66, cz + z, rnd() * 3), { detail: true });
    b.add({ color: st.stockColor, roughness: 0.6 }, new THREE.BoxGeometry(c1 - c0 - 0.1, 0.12, 0.5), b.at((c0 + c1) / 2, 0.7, cz), { flatOnly: true });
  } else {
    b.slab(st.body, c0, 0, cz - 0.3, c1, CH - 0.04, cz + 0.3);
    b.add({ pbr: 'marble', scale: 0.9, bright: 1.4, roughness: 0.3 }, roundBoxGeo(c1 - c0 + 0.06, 0.04, 0.68, 0.012), b.at((c0 + c1) / 2, CH - 0.02, cz), { boxMap: 0.9 });
    // screen, keyboard, a bell, a pen pot
    b.box({ color: '#15161a', roughness: 0.3 }, (c0 + c1) / 2 + 0.4, CH + 0.08, cz + 0.12, 0.5, 0.3, 0.025, 0.2, { detail: true });
    b.box({ color: '#2a2b2d', roughness: 0.5 }, (c0 + c1) / 2 + 0.4, CH, cz + 0.12, 0.2, 0.08, 0.14, 0.2, { detail: true });
    b.lathe(KM.gold, (c0 + c1) / 2 - 0.4, CH, cz - 0.12, [[0.0005, 0], [0.05, 0], [0.05, 0.01], [0.035, 0.03], [0.008, 0.04], [0.008, 0.05], [0.0005, 0.052]], 14, [1, 2], { detail: true });
  }
  shadowBlob(b, dc, (c0 + c1) / 2, cz, c1 - c0 + 0.6, 1.3);
  wallPrint(b, dc.qr, c0 + 0.25, CH + 0.09, cz - 0.2, 0.11, 0.14, Math.PI, '#e9e9e9', '#d9d2e6');
  people.push({ x: (c0 + c1) / 2, z: cz + 0.75, face: Math.PI, role: 'staff', female: rnd() < 0.55, variant: variant++, attire: st.attire[Math.floor(rnd() * st.attire.length)], must: true });
  if (rnd() < st.customers) people.push({ x: (c0 + c1) / 2 + (rnd() - 0.5) * 0.8, z: cz - 0.75, face: 0, role: 'stand', female: rnd() < 0.5, variant: variant++, talk: true });

  // ------------------------------------------------------------ the side walls
  const z0 = 0.6, z1 = Math.max(z0 + 1, cz - 0.9);
  for (const [xw, f] of [[0, 1], [W, -1]] as [number, 1 | -1][]) {
    if (st.walls === 'shelves') {
      // lit display shelves: glass on brackets, a strip of light under each
      for (const y of [0.5, 0.95, 1.4, 1.85]) {
        b.add(KM.glass, new THREE.BoxGeometry(0.3, 0.01, z1 - z0), b.at(xw + f * 0.16, y, (z0 + z1) / 2), { noFlat: true });
        b.add(KM.warmLamp, new THREE.BoxGeometry(0.012, 0.012, z1 - z0 - 0.1), b.at(xw + f * 0.02, y - 0.02, (z0 + z1) / 2), { noFlat: true });
        if (st.stock) g.shelfZ(z0 + 0.05, z1 - 0.05, xw + f * 0.3, f, 0.26, y + 0.006, 0.36, st.stock, 1);
        else for (let z = z0 + 0.2; z < z1 - 0.1; z += 0.34) b.box({ color: '#2a1418', roughness: 0.8 }, xw + f * 0.16, y + 0.005, z, 0.16, 0.2 + rnd() * 0.08, 0.12, 0.3 * f, { detail: false });
        b.add({ color: st.stockColor, roughness: 0.6 }, new THREE.BoxGeometry(0.2, 0.22, z1 - z0 - 0.2), b.at(xw + f * 0.14, y + 0.12, (z0 + z1) / 2), { flatOnly: true });
      }
    } else if (st.walls === 'rails') {
      // garment rail: suits and shirts on hangers, bolts of cloth on a shelf above
      b.rod(KM.chrome, [xw + f * 0.3, 1.75, z0], [xw + f * 0.3, 1.75, z1], 0.012, 8);
      const cols = ['#1d2a4a', '#2a2a2a', '#5a5a5a', '#3b3b5a', '#6b5a4a', '#e9e6dd', '#8a1c1c', '#c9d6e2'];
      for (let z = z0 + 0.1; z < z1 - 0.05; z += 0.085 + rnd() * 0.03) {
        const c = cols[Math.floor(rnd() * cols.length)], len = 0.75 + rnd() * 0.3;
        b.add({ color: c, roughness: 0.9 }, roundBoxGeo(0.42, len, 0.05, 0.02), b.at(xw + f * 0.3, 1.72 - len / 2, z, Math.PI / 2 + (rnd() - 0.5) * 0.15));
      }
      b.slab({ pbr: 'wood_dark', scale: 0.6, roughness: 0.55 }, Math.min(xw, xw + f * 0.4), 2.0, z0, Math.max(xw, xw + f * 0.4), 2.03, z1);
      for (let z = z0 + 0.15; z < z1 - 0.1; z += 0.2) b.add({ color: cols[Math.floor(rnd() * cols.length)], roughness: 0.9 }, new THREE.CylinderGeometry(0.07, 0.07, 0.36, 10).rotateZ(Math.PI / 2), b.at(xw + f * 0.2, 2.1, z));
    } else if (st.walls === 'chairs') {
      // a row of waiting chairs, a plant, framed prints
      for (let z = z0 + 0.4; z < z1 - 0.2 && f > 0; z += 0.62) {
        kopiChair(b, dc, 0.42, z, Math.PI / 2, KM.woodMid);
        if (rnd() < st.customers * 0.7) people.push({ x: 0.42, z, face: Math.PI / 2, role: 'diner', female: rnd() < 0.5, variant: variant++, seat: CHAIR_SEAT });
      }
      if (f < 0) {
        b.lathe({ color: '#c9c2b2', roughness: 0.7 }, W - 0.45, 0, z0 + 0.3, [[0.0005, 0], [0.16, 0], [0.2, 0.36], [0.19, 0.38]], 14, [1]);
        for (let k = 0; k < 9; k++) b.add({ color: k % 2 ? '#2f6b3a' : '#3f8a4a', roughness: 0.7, side: THREE.DoubleSide }, new THREE.SphereGeometry(0.5, 6, 4).scale(0.12, 0.5 + rnd() * 0.25, 0.03), b.at(W - 0.45 + (rnd() - 0.5) * 0.15, 0.75 + rnd() * 0.2, z0 + 0.3 + (rnd() - 0.5) * 0.15, rnd() * 6, (rnd() - 0.5) * 0.7));
        shadowBlob(b, dc, W - 0.45, z0 + 0.3, 0.7);
        wallPrint(b, dc.licence, W - 0.004, 1.7, Math.min(z1, 2.6), 0.4, 0.3, -Math.PI / 2, '#2a2a2a');
      }
    }
  }
  if (st.walls === 'chairs') {
    // an office or clinic at work: filing cabinets and a water dispenser on the back wall, a second desk with someone at it, notices
    for (let i = 0; i < 3; i++) {
      const fx = 0.45 + i * 0.48;
      b.box({ color: '#b9bec2', roughness: 0.45, metalness: 0 }, fx, 0, Dp - 0.3, 0.46, 1.32, 0.56);
      for (let k = 0; k < 4; k++) {
        b.box({ color: '#8f959a', roughness: 0.5 }, fx, 0.06 + k * 0.32, Dp - 0.585, 0.42, 0.28, 0.012, 0, { detail: true });
        b.box(KM.chrome, fx, 0.2 + k * 0.32, Dp - 0.6, 0.12, 0.015, 0.02, 0, { detail: true });
      }
    }
    b.box({ color: '#b08a56', roughness: 0.9 }, 0.5, 1.32, Dp - 0.3, 0.4, 0.28, 0.3, 0.1);
    shadowBlob(b, dc, 0.93, Dp - 0.3, 1.8, 0.9);
    const wx = W - 0.45;
    b.box(KM.whitePlastic, wx, 0, Dp - 0.26, 0.32, 0.98, 0.34);
    b.lathe({ color: '#8fc4e8', roughness: 0.1, transparent: true, opacity: 0.6, noAO: true }, wx, 0.98, Dp - 0.26, [[0.0005, 0.42], [0.05, 0.4], [0.13, 0.36], [0.135, 0.06], [0.06, 0.03], [0.04, 0]], 14, [], { noFlat: true });
    b.box({ color: '#2f6fb0', roughness: 0.5 }, wx - 0.06, 0.7, Dp - 0.435, 0.03, 0.04, 0.02, 0, { detail: true });
    b.box({ color: '#c8141e', roughness: 0.5 }, wx + 0.06, 0.7, Dp - 0.435, 0.03, 0.04, 0.02, 0, { detail: true });
    shadowBlob(b, dc, wx, Dp - 0.26, 0.7);
    // second desk along the wall, a colleague working at a screen
    const dz = Math.min(cz + 1.9, Dp - 1.1);
    if (dz - cz > 1.5 && W > 3.6) {
      b.slab({ pbr: 'wood', scale: 0.6, roughness: 0.5 }, W - 1.5, 0.72, dz - 0.35, W - 0.1, 0.75, dz + 0.35);
      for (const lx of [W - 1.45, W - 0.15]) b.box(KM.blackSteel, lx, 0, dz, 0.04, 0.72, 0.6);
      b.box({ color: '#15161a', roughness: 0.3 }, W - 0.3, 0.85, dz, 0.025, 0.32, 0.52, 0, { detail: true });
      b.box({ color: '#2a2b2d', roughness: 0.5 }, W - 0.7, 0.75, dz, 0.16, 0.015, 0.42, 0, { detail: true });
      kopiChair(b, dc, W - 1.75, dz, Math.PI / 2, KM.woodMid);
      people.push({ x: W - 1.75, z: dz, face: Math.PI / 2, role: 'diner', female: rnd() < 0.5, variant: variant++, seat: CHAIR_SEAT, attire: st.attire[0] });
    }
    wallPrint(b, dc.noSmoking, 0.004, 1.7, Math.min(z1 + 0.5, cz), 0.2, 0.2, Math.PI / 2, null, '#f4f1ea');
    wallPrint(b, dc.calendar, W / 2 + 0.9, 2.0, Dp - 0.004, 0.26, 0.39, Math.PI, null, '#c9414a');
  }
  wallClock(b, dc, W / 2, 2.5, Dp - 0.004, Math.PI);
  for (let z = 1.2; z < Dp - 0.5; z += 2.2) for (const x of W > 4.2 ? [W * 0.3, W * 0.7] : [W / 2]) tubeLight(b, x, H, z, 1.22, Math.PI / 2);
  b.extra('main', (parent) => g.flush(parent));
  return { people, fans: [], light: st.light, far: farOf(st) };
}

export const counterShopRoom: RoomKind = { fronts: Object.keys(BY_FRONT), maxDepth: 7.5, build, far: (o) => farOf(styleOf(o.front, o.trade)) };
