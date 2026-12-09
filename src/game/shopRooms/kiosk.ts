// A shop on a plot with almost nothing behind the five-foot way: the room is only as deep as the real building
// allows (0.9 to 1.7 m), so it is a wall shop, as such units really are. A counter across the opening, the back
// wall dressed to the ceiling (menu and fridge for food and drink, shelves of stock for everything else), a tube
// overhead, and the keeper behind the counter where there is room to stand, on a stool beside the opening where
// there is not.
import type { MatSpec } from '../../interiors/kit';
import { RoomBuilder } from './rb';
import { roomDecals } from './roomTex';
import type { PersonSlot, RoomContent, RoomKind } from './types';
import { KM, cashTill, drinkRow, drinksFridge, glassRiser, menuLightbox, shadowBlob, steelCounter, stoolStack, tissueBox, tubeLight, wallClock, wallPrint } from './kopiProps';

const FOOD = new Set(['kopitiam', 'restaurant', 'cafe', 'bar', 'izakaya', 'bakery', 'bakkwa']);
const TILE: MatSpec = { pbr: 'tiles', scale: 0.8, color: '#f7f4ea', roughness: 0.32, envMapIntensity: 0.8 };
const far = { wall: '#e8e0c6', dado: '#eeebe1', floor: '#a9a999', dadoH: 1.45 };

function build(b: RoomBuilder, o: Parameters<RoomKind['build']>[1], d: Parameters<RoomKind['build']>[2], rnd: () => number): RoomContent {
  const dc = roomDecals();
  const W = d.width, Dp = d.depth, H = d.height;
  const food = FOOD.has(o.front);
  const people: PersonSlot[] = [];
  const paint: MatSpec = { color: '#e8e0c6', roughness: 0.9 };
  b.floor({ pbr: 'terrazzo', scale: 1.4, roughness: 0.5 }, 0, 0, W, Dp, 0);
  b.floor({ color: '#f3f1ea', roughness: 0.95 }, 0, 0, W, Dp, H, false, 0.5);
  for (const [x0, z0, x1, z1, f] of [[0.001, 0, 0.001, Dp, [1, 0]], [W - 0.001, 0, W - 0.001, Dp, [-1, 0]], [0, Dp, W, Dp, [0, -1]]] as [number, number, number, number, [number, number]][]) {
    b.wall(TILE, x0, z0, x1, z1, 0, 1.45, f);
    b.wall(paint, x0, z0, x1, z1, 1.45, H, f);
  }
  b.wall(paint, d.openX0, 0.02, d.openX1, 0.02, d.openH, H, [0, 1]);
  // the counter across the opening, leaving a way in at one end
  const gap = W > 2.2 ? 0.7 : 0;
  const flip = rnd() < 0.5;
  const cx0 = flip ? 0.1 + gap : 0.1, cx1 = flip ? W - 0.1 : W - 0.1 - gap;
  const cd = Math.min(0.5, Dp * 0.42);
  if (cx1 - cx0 > 0.7) {
    steelCounter(b, dc, cx0, 0.12, cx1, 0.12 + cd, 0.9, 'z-');
    const mid = (cx0 + cx1) / 2, cz = 0.12 + cd / 2;
    if (cx1 - cx0 > 1.5 && cd > 0.4) glassRiser(b, dc, b.at(cx0 + 0.42, 0.9, cz, Math.PI), 0.62, rnd);
    if (food) drinkRow(b, dc, b.at(mid + 0.2, 0.9, cz - 0.1), Math.max(3, Math.min(8, Math.floor((cx1 - cx0 - 1) / 0.08))), rnd);
    if (cx1 - cx0 > 1.2) tissueBox(b, dc, b.at(cx1 - 0.25, 0.9, cz, 0.2));
    if (cx1 - cx0 > 2.4 && cd > 0.44) cashTill(b, dc, b.at(cx1 - 0.7, 0.9, cz, Math.PI));
  }
  // the back wall
  if (food) {
    menuLightbox(b, dc.menu[Math.floor(rnd() * dc.menu.length)], W / 2, Math.min(H - 0.45, 2.45), Dp - 0.08, Math.min(2.0, W - 0.4), 0.56, Math.PI, H);
    if (W > 1.9 && Dp > 0.95) {
      drinksFridge(b, dc, b.at(flip ? 0.42 : W - 0.42, 0, Dp - 0.2, Math.PI), rnd, 0.62, 1.9, 0.34);
      shadowBlob(b, dc, flip ? 0.42 : W - 0.42, Dp - 0.2, 0.9, 0.6);
    }
  } else {
    // shelves to the ceiling with boxed stock
    const cols = ['#c8141e', '#f2c230', '#1f7a3d', '#1f5fae', '#f4f1e6', '#8a4b1c', '#e36a1c'];
    for (let y = 0.5; y < H - 0.5; y += 0.42) {
      b.box(KM.woodMid, W / 2, y, Dp - 0.14, W - 0.2, 0.025, 0.26);
      let x = 0.18;
      while (x < W - 0.3) {
        const w = 0.1 + rnd() * 0.16, h = 0.12 + rnd() * 0.2;
        b.box({ color: cols[Math.floor(rnd() * cols.length)], roughness: 0.6 }, x + w / 2, y + 0.025, Dp - 0.14 + (rnd() - 0.5) * 0.04, w, h, 0.14 + rnd() * 0.08, (rnd() - 0.5) * 0.15, { detail: true });
        x += w + 0.01 + rnd() * 0.05;
      }
    }
  }
  wallClock(b, dc, 0.004, 2.25, Math.min(Dp - 0.25, 0.6), Math.PI / 2);
  wallPrint(b, dc.calendar, W - 0.004, 1.9, Math.min(Dp - 0.25, 0.6), 0.26, 0.39, -Math.PI / 2, null, '#c9414a');
  tubeLight(b, W / 2, H, Dp / 2, Math.min(1.22, W - 0.3), 0);
  // the keeper
  const female = o.sign >= 0 ? o.sign % 2 === 0 : rnd() < 0.5;
  const attire = { shirt: ['#bfe0f2', '#f2f2f2', '#f6d7a8'][Math.floor(rnd() * 3)], apron: food ? ['#7a1a1a', '#1f3b5c', '#2f5d3a'][Math.floor(rnd() * 3)] : undefined };
  const behind = Dp - (0.12 + cd) >= 0.62;
  if (behind) {
    const z = 0.12 + cd + (Dp - 0.12 - cd) / 2;
    people.push({ x: (cx0 + cx1) / 2, z, face: Math.PI, role: 'staff', female, variant: 1 + Math.floor(rnd() * 900), must: true, talk: true, attire, elder: food, name: female ? 'Auntie' : 'Uncle', act: { kind: 'serve' } });
  } else {
    // no room behind the counter: on a stool in the five-foot way at the end of the opening
    const sx = flip ? d.openX0 + 0.35 : d.openX1 - 0.35, sz = -Math.min(0.55, Math.max(0.3, o.walkway - 0.4));
    stoolStack(b, dc, sx, sz, 1, '#c8141e');
    people.push({ x: sx, z: sz, face: Math.PI, role: 'diner', female, variant: 1 + Math.floor(rnd() * 900), must: true, seat: 0.46, attire, elder: true, name: female ? 'Auntie' : 'Uncle' });
  }
  return { people, fans: [], light: { color: '#ffecc8', power: 0.9 }, far };
}

/** Used by the system for any front kind whose plot is too shallow for its own room. */
export const kioskRoom: RoomKind = { fronts: [], maxDepth: 1.7, build, far: () => far };
