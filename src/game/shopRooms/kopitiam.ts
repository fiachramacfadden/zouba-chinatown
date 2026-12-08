// A Singapore shophouse coffee shop (kopitiam) as a real room: tiled dado and painted walls, an old floor,
// the drinks stall in the front corner with the auntie or uncle behind the counter facing the five-foot
// way, marble-top tables and wooden chairs, a kitchen doorway at the back, fans, tubes, clock and calendar.
// The stall sits on the left or the right by the unit's seed; everything is laid out for the unit's own
// width and depth.
import * as THREE from 'three';
import type { MatSpec } from '../../interiors/kit';
import { RoomBuilder } from './rb';
import { floorMaterial, floorSurface, FLOOR_MEAN, FLOOR_REPEAT, roomDecals, type FloorKind } from './roomTex';
import type { PersonSlot, RoomContent, RoomKind } from './types';
import {
  KM, CHAIR_SEAT, TABLE_TOP, altarShelf, condiments, crateStack, cupStack, drinksFridge, eggSaucer, fanHub, gasCylinder, glassRiser, drinkRow, cashTill, tissueBox, kettle, saucerStack, cupTower,
  handBasin, juiceDispenser, kopiChair, kopiCup, kopiPot, kopiSock, labelTin, marbleTable, menuLightbox, mugRack, newspaper, openTin, shadowBlob, slicePlate, sockBunch, steelCounter,
  stoolStack, tissuePack, toastGrill, toastPlate, tubeLight, wallClock, wallFan, wallPrint, wallTv, waterRow, waterUrn,
} from './kopiProps';

const TILE: MatSpec = { pbr: 'tiles', scale: 0.8, color: '#f7f4ea', roughness: 0.32, envMapIntensity: 0.8 };
const CEILING: MatSpec = { color: '#f3f1ea', roughness: 0.95 };

/** Wall paint above the dado and the glazed band that caps it: the palettes old coffee shops actually use. */
const PALETTES: { wall: string; band: string }[] = [
  { wall: '#e8e0c6', band: '#2f7a55' }, // cream over a bottle-green band
  { wall: '#d9e6d2', band: '#2f7a55' }, // pale mint
  { wall: '#efe6cf', band: '#8a1c1c' }, // cream over maroon
  { wall: '#dfe8ee', band: '#2d5f9a' }, // pale blue
];
const DADO = 1.45;

/** The first draws of a room's seeded sequence: which side the stall is on, the wall palette, the floor. */
function finishes(rnd: () => number) {
  const flip = rnd() < 0.5;
  const pal = PALETTES[Math.floor(rnd() * PALETTES.length)];
  const floorKind: FloorKind = (['mosaic', 'cement', 'terrazzo'] as FloorKind[])[Math.floor(rnd() * 3)];
  return { flip, pal, floorKind };
}
const farOf = (pal: { wall: string }, floorKind: FloorKind) => ({ wall: pal.wall, dado: '#eeebe1', floor: FLOOR_MEAN[floorKind], dadoH: DADO });

function build(b: RoomBuilder, o: Parameters<RoomKind['build']>[1], d: Parameters<RoomKind['build']>[2], rnd: () => number): RoomContent {
  const dc = roomDecals();
  const W = d.width, Dp = d.depth, H = d.height;
  const { flip, pal, floorKind } = finishes(rnd); // flip: the stall on the left instead of the right
  const X = (x: number) => (flip ? W - x : x);
  const RY = (ry: number) => (flip ? -ry : ry);
  const paint: MatSpec = { color: pal.wall, roughness: 0.9 };
  const band: MatSpec = { color: pal.band, roughness: 0.2, envMapIntensity: 0.9 };
  const people: PersonSlot[] = [];
  const fans: { x: number; y: number; z: number }[] = [];
  let variant = 1 + Math.floor(rnd() * 900);

  // ------------------------------------------------------------ shell
  const kitchen = o.depth - Dp > 1.6; // room behind the back wall for a kitchen alcove
  const KD = 1.35; // alcove depth
  const kx0 = X(flip ? 1.25 : 0.35), kx1 = X(flip ? 0.35 : 1.25); // doorway on the dining side, away from the stall
  const kL = Math.min(kx0, kx1), kR = Math.max(kx0, kx1), kH = 2.08;
  b.floor(floorMaterial(floorKind), 0, 0, W, Dp, 0, true, 0.4, { boxMap: FLOOR_REPEAT, ao: true, flat: floorSurface(floorKind).mean });
  b.floor(CEILING, 0, 0, W, Dp, H, false, 0.5);
  const dadoWall = (x0: number, z0: number, x1: number, z1: number, f: [number, number], y0 = 0, y1 = H) => {
    if (y0 < DADO) b.wall(TILE, x0, z0, x1, z1, y0, Math.min(DADO, y1), f);
    if (y1 > DADO) b.wall(paint, x0, z0, x1, z1, Math.max(DADO, y0), y1, f);
    if (y0 < DADO && y1 > DADO) {
      const L = Math.hypot(x1 - x0, z1 - z0);
      b.box(band, (x0 + x1) / 2 + f[0] * 0.006, DADO - 0.02, (z0 + z1) / 2 + f[1] * 0.006, L, 0.05, 0.012, Math.atan2(-(z1 - z0), x1 - x0));
    }
  };
  dadoWall(0.001, 0, 0.001, Dp, [1, 0]);
  dadoWall(W - 0.001, 0, W - 0.001, Dp, [-1, 0]);
  if (kitchen) {
    dadoWall(0, Dp, kL, Dp, [0, -1]);
    dadoWall(kR, Dp, W, Dp, [0, -1]);
    dadoWall(kL, Dp, kR, Dp, [0, -1], kH, H);
    // the alcove: white-tiled kitchen, dimmer than the shop, with a steel prep bench and a shelf of pots
    const dim = new THREE.Color(0.62, 0.62, 0.6);
    b.setTint(dim);
    b.floor(floorMaterial(floorKind), kL - 0.6, Dp, kR + 0.6, Dp + KD, 0, true, 0.4, { boxMap: FLOOR_REPEAT, flat: floorSurface(floorKind).mean });
    b.wall(TILE, kL - 0.6, Dp + KD, kR + 0.6, Dp + KD, 0, kH + 0.3, [0, -1]);
    b.wall(TILE, kL - 0.6, Dp, kL - 0.6, Dp + KD, 0, kH + 0.3, [1, 0]);
    b.wall(TILE, kR + 0.6, Dp, kR + 0.6, Dp + KD, 0, kH + 0.3, [-1, 0]);
    b.floor(CEILING, kL - 0.6, Dp, kR + 0.6, Dp + KD, kH + 0.3, false, 0.6);
    b.box(KM.steel, (kL + kR) / 2, 0.82, Dp + KD - 0.3, kR - kL + 0.9, 0.04, 0.55);
    for (const sx of [kL - 0.4, kR + 0.4]) b.box(KM.steelDull, sx, 0, Dp + KD - 0.3, 0.04, 0.82, 0.5);
    b.box(KM.steel, (kL + kR) / 2, 1.5, Dp + KD - 0.14, kR - kL + 0.9, 0.02, 0.26);
    b.lathe(KM.alu, (kL + kR) / 2 - 0.2, 0.86, Dp + KD - 0.3, [[0.0005, 0], [0.16, 0], [0.17, 0.01], [0.17, 0.2], [0.175, 0.21]], 16, [1, 3]);
    b.lathe(KM.alu, (kL + kR) / 2 + 0.25, 1.52, Dp + KD - 0.14, [[0.0005, 0], [0.1, 0], [0.105, 0.01], [0.105, 0.13], [0.11, 0.135]], 14, [1, 3]);
    b.setTint(null);
    // door frame in dark timber, and the wall thickness
    for (const sx of [kL, kR]) b.box(KM.wood, sx, 0, Dp + 0.04, 0.07, kH, 0.14);
    b.box(KM.wood, (kL + kR) / 2, kH, Dp + 0.04, kR - kL + 0.07, 0.07, 0.14);
  } else {
    dadoWall(0, Dp, W, Dp, [0, -1]);
  }
  // inside faces of the front wall beside and above the opening
  if (d.openX0 > 0.03) dadoWall(0, 0.02, d.openX0, 0.02, [0, 1]);
  if (W - d.openX1 > 0.03) dadoWall(d.openX1, 0.02, W, 0.02, [0, 1]);
  b.wall(paint, d.openX0, 0.02, d.openX1, 0.02, d.openH, H, [0, 1]);

  // ------------------------------------------------------------ drinks stall (front corner)
  const SW = Math.max(1.9, Math.min(2.35, W * 0.46));
  const sx0 = W - SW; // canonical: the stall's open edge; the wall is at W
  const retW = 0.5, benchW = 0.56;
  const CH = 0.9;
  const cx0 = Math.min(X(sx0), X(W - 0.1)), cx1 = Math.max(X(sx0), X(W - 0.1));
  steelCounter(b, dc, cx0, 0.34, cx1, 0.92, CH, 'z-');
  const rx0 = Math.min(X(sx0), X(sx0 + retW)), rx1 = Math.max(X(sx0), X(sx0 + retW));
  const deep = Dp > 3.25; // room for the kopi station along the wall behind the counter
  if (Dp > 1.7) steelCounter(b, dc, rx0, 0.92, rx1, Math.min(2.5, Dp - 0.3), CH);
  const bx0 = Math.min(X(W - 0.08 - benchW), X(W - 0.08)), bx1 = Math.max(X(W - 0.08 - benchW), X(W - 0.08));
  const BH = 0.86;
  if (deep) steelCounter(b, dc, bx0, 1.3, bx1, 3.0, BH);
  const stallMid = (sx0 + W - 0.1) / 2;
  const aisleMid = (sx0 + retW + W - 0.08 - benchW) / 2;

  // on the front counter: glass riser, the serving gap in front of the auntie, the juice dispenser
  const counterLen = SW - 0.1;
  const cz = 0.63;
  glassRiser(b, dc, b.at(X(sx0 + 0.42), CH, cz - 0.05, Math.PI), 0.62, rnd); // its glass toward the customers
  drinkRow(b, dc, b.at(X(sx0 + 0.42), CH, cz - 0.24), 8, rnd);
  const tanks = counterLen > 2.05 ? [0, 1, 2] : [0, 2];
  const jw = (tanks.length * 0.265 + 0.03) * 1.3;
  juiceDispenser(b, dc, b.at(X(W - 0.14 - jw / 2), CH, cz + 0.04, Math.PI, 0, 0, 1.3), tanks); // 12-litre tanks, as big as the real ones
  // the serving gap: payment card, a kopi just poured, tissue, a tin of straws
  const gapX = (sx0 + 0.75 + W - 0.14 - jw) / 2;
  wallPrint(b, dc.qr, X(gapX + 0.22), CH + 0.085, cz - 0.16, 0.11, 0.14, Math.PI, '#e9e9e9', '#d9d2e6');
  b.box(KM.whitePlastic, X(gapX + 0.22), CH, cz - 0.15, 0.12, 0.012, 0.06, 0, { detail: true });
  kopiCup(b, b.at(X(gapX - 0.05), CH, cz - 0.12, 0.6), false);
  tissueBox(b, dc, b.at(X(gapX - 0.22), CH, cz - 0.02, 0.2));
  // behind the gap, on the staff's side: saucers and cups to hand
  saucerStack(b, b.at(X(gapX - 0.14), CH, cz + 0.22), 10 + Math.floor(rnd() * 5));
  cupTower(b, b.at(X(gapX + 0.16), CH, cz + 0.22), 3);
  cupTower(b, b.at(X(gapX + 0.25), CH, cz + 0.2), 2);
  b.lathe({ color: '#c8141e', roughness: 0.4 }, X(gapX + 0.02), CH, cz + 0.14, [[0.0005, 0], [0.04, 0], [0.042, 0.005], [0.042, 0.11], [0.04, 0.112]], 12, [1], { detail: true });
  for (let i = 0; i < 9; i++) b.rod({ color: ['#f4f1e6', '#e03a3a', '#2f8f4a'][i % 3], roughness: 0.5 }, [X(gapX + 0.02) + (rnd() - 0.5) * 0.05, CH + 0.02, cz + 0.14 + (rnd() - 0.5) * 0.05], [X(gapX + 0.02) + (rnd() - 0.5) * 0.09, CH + 0.22, cz + 0.14 + (rnd() - 0.5) * 0.09], 0.003, 5, { detail: true });
  cupStack(b, b.at(X(gapX + 0.36), CH, cz + 0.12), 10);
  cupStack(b, b.at(X(gapX + 0.45), CH, cz + 0.05), 7);

  // on the return counter (facing the tables): trays of cups ready to go out, egg tray, specials cards
  const retMid = X(sx0 + retW / 2);
  // the till at the corner, keys toward the auntie; then cups ready to go out, bread for the grill, the kettle
  if (Dp > 1.8) cashTill(b, dc, b.at(retMid, CH, 1.2, RY(Math.PI / 2)));
  if (Dp > 2.5) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) kopiCup(b, b.at(retMid - 0.08 + j * 0.16 + (rnd() - 0.5) * 0.03, CH, 1.6 + i * 0.16 + (rnd() - 0.5) * 0.03, rnd() * 6), (i + j) % 3 === 0, rnd() < 0.7);
  if (Dp > 2.8) slicePlate(b, dc, b.at(retMid + 0.03, CH, 1.98), 5);
  if (Dp > 2.9) kettle(b, b.at(retMid - 0.02, CH, 2.28, RY(-0.6) + rnd() * 0.4));

  // the kopi station on the back bench: urn, pots with their socks, milk tins, toast grill, bread
  const benchX = X(W - 0.08 - benchW / 2);
  if (deep) waterUrn(b, b.at(benchX, BH + 0.03, 1.55, RY(-Math.PI / 2)));
  if (deep) for (const [dz, ry] of [[1.92, 0.5], [2.1, 2.3], [2.28, -0.6]] as [number, number][]) {
    const px = benchX + (flip ? -1 : 1) * (dz === 2.1 ? -0.1 : 0.08);
    kopiPot(b, b.at(px, BH, dz, ry));
    if (dz !== 2.1) kopiSock(b, b.at(px, BH + 0.215, dz, ry + 2));
  }
  // condensed milk (two, with evaporated milk stacked on them), a tin of malt drink with tea dust on top
  const tin = (dx: number, z: number, y: number, k: number, big = false) => labelTin(b, dc, b.at(benchX + (flip ? -dx : dx), BH + y, z, rnd() * 6), k, big ? 0.052 : 0.037, big ? 0.12 : 0.082);
  if (deep) tin(0.13, 2.44, 0, 0);
  if (deep) tin(0.05, 2.46, 0, 0);
  if (deep) tin(0.09, 2.45, 0.086, 1);
  if (deep) tin(-0.12, 2.45, 0, 2, true);
  if (deep) tin(-0.12, 2.45, 0.124, 3);
  // tins in use beside the pots, lids bent up, and a rag
  if (deep) openTin(b, dc, b.at(benchX + (flip ? 0.16 : -0.16), BH, 2.02, rnd() * 6), 0);
  if (deep) openTin(b, dc, b.at(benchX + (flip ? 0.2 : -0.2), BH, 2.2, rnd() * 6), 1);
  if (deep) b.box({ color: '#d9c9a8', roughness: 0.95 }, benchX + (flip ? 0.18 : -0.18), BH, 1.8, 0.16, 0.012, 0.1, 0.4, { detail: true });
  if (deep) toastGrill(b, dc, b.at(benchX, BH, 2.78, Math.PI / 2));
  // the cup cabinet on the wall above the bench
  if (deep) mugRack(b, b.at(X(W - 0.003), 1.36, 2.15, RY(-Math.PI / 2)), 1.6);
  // spare pots hang from a rail over the counter, behind the menu
  const railY = 2.07, railZ = 0.84, railA = X(sx0 + 0.35), railB = X(W - 0.45);
  b.rod(KM.chrome, [railA, railY, railZ], [railB, railY, railZ], 0.008, 6);
  for (const x of [railA, railB]) b.rod(KM.chrome, [x, railY, railZ], [x, H, railZ], 0.006, 5, { detail: true });
  for (let i = 0; i < 4; i++) {
    const x = railA + ((railB - railA) * (i + 0.5)) / 4;
    b.add(KM.chrome, new THREE.TorusGeometry(0.018, 0.003, 4, 10, Math.PI * 1.5), b.at(x, railY - 0.02, railZ, 0), { detail: true });
    kopiPot(b, b.at(x, railY - 0.29, railZ, (rnd() - 0.5) * 0.5, 0, 0, 0.9));
  }
  // the cloth socks drying on a hook between the cabinet and the counter
  if (Dp > 1.6) sockBunch(b, b.at(X(W - 0.004), 1.78, 1.18, RY(-Math.PI / 2)), 5);
  // drinks fridge and crates along the wall past the bench
  if (Dp > 4.0) drinksFridge(b, dc, b.at(X(W - 0.4), 0, 3.42, RY(-Math.PI / 2)), rnd);
  if (Dp > 4.0) shadowBlob(b, dc, X(W - 0.4), 3.42, 1.0, 1.0);
  if (Dp > 5.2) crateStack(b, dc, X(W - 0.33), 4.14, RY(Math.PI / 2), 3 + Math.floor(rnd() * 2), ['#e0b81c', '#1f7a3d', '#e0b81c', '#b3141d']);
  // the menu over the counter, facing the five-foot way
  menuLightbox(b, dc.menu[Math.floor(rnd() * dc.menu.length)], X(stallMid), 2.44, 0.62, Math.min(2.05, SW - 0.3), 0.58, Math.PI, H);
  tubeLight(b, X(stallMid), H, 1.55, 1.22, 0);
  // hand-written specials taped to the dado behind the stall
  wallPrint(b, dc.specials[0], X(W - 0.004), 2.3, 1.1, 0.3, 0.2, RY(-Math.PI / 2), null, '#e9f26a');
  // on the counter's street face, between the two service panels
  wallPrint(b, dc.specials[3], X(stallMid), 0.55, 0.328, 0.3, 0.2, Math.PI, null, '#f0a94a');

  // the one you order from: behind the counter, facing the five-foot way (matches the order card's auntie / uncle)
  const female = o.sign >= 0 ? o.sign % 2 === 0 : rnd() < 0.6;
  people.push({
    x: X(aisleMid), z: Math.min(1.42, Dp - 0.45), face: Math.PI, role: 'staff', female, variant: variant++, must: true, talk: true,
    // a uniform polo under an apron, as behind every drinks counter
    attire: { shirt: ['#bfe0f2', '#f2f2f2', '#f6d7a8', '#d9e6c9'][Math.floor(rnd() * 4)], apron: ['#7a1a1a', '#1f3b5c', '#2f2f2f', '#2f5d3a'][Math.floor(rnd() * 4)] },
    name: female ? 'Auntie' : 'Uncle', act: { kind: 'serve' },
  });
  shadowBlob(b, dc, X(aisleMid), Math.min(1.42, Dp - 0.45), 0.7);
  // a helper at the kopi station, back to the room
  // the kopi puller at the station, facing the bench
  if (deep && rnd() < 0.8) {
    people.push({ x: X(aisleMid + 0.04), z: 2.25, face: RY(Math.PI / 2), role: 'staff', female: !female, variant: variant++, attire: { shirt: '#f2f2f2', apron: '#2f2f2f' }, elder: rnd() < 0.5, act: { kind: 'pull' } });
    shadowBlob(b, dc, X(aisleMid + 0.04), 2.25, 0.7);
  }

  // ------------------------------------------------------------ tables, chairs, diners
  // Tables in room coordinates; `seats` are the ways the sitters look (0 = inward, PI = out to the street).
  const tables: { x: number; z: number; seats: number[] }[] = [];
  const leftW = sx0; // dining width beside the stall (canonical x 0..sx0)
  const CD = 0.74; // chair centre from table centre: knees clear the pedestal, the cup is in reach
  const colsBeside = leftW > 4.3 ? [leftW * 0.27, leftW * 0.73] : [Math.max(0.95, Math.min(leftW / 2 - 0.08, 1.35))];
  const wallSeat = leftW / colsBeside.length > 2.25; // room for a third chair on the wall side
  for (const cx of colsBeside)
    for (let z = 1.38; z + 0.55 < Math.min(Dp - 0.2, 4.6); z += 2.15) tables.push({ x: X(cx), z, seats: wallSeat ? [0, Math.PI, RY(Math.PI / 2)] : [0, Math.PI] });
  // behind the stall the room is full width
  const zBack0 = Math.max(tables.length ? tables[tables.length - 1].z + 2.15 : 0, 5.6);
  const colsBack = W > 6.6 ? [W * 0.2, W * 0.5, W * 0.8] : W > 3.9 ? [Math.max(1.0, W * 0.27), Math.min(W - 1.0, W * 0.73)] : [W / 2];
  for (let z = zBack0; z + 0.55 < Dp - 0.25; z += 2.15)
    colsBack.forEach((cx, i) => {
      // keep the way to the kitchen doorway clear
      if (kitchen && z + 1.3 > Dp && Math.abs(cx - (kL + kR) / 2) < 1.0) return;
      const side = cx < W / 2 ? Math.PI / 2 : -Math.PI / 2; // the third chair has its back to the nearer wall
      tables.push({ x: cx, z: z + (i % 2) * 0.12, seats: z + 1.05 < Dp - 0.2 ? [0, Math.PI, side] : [0, side] });
    });
  for (const t of tables) {
    const tx = t.x, tz = t.z;
    marbleTable(b, dc, tx, tz, 0.42);
    const used: number[] = [];
    const reads = new Map<number, boolean>();
    for (const a of t.seats) {
      const dirX = Math.sin(a), dirZ = Math.cos(a); // the way the sitter looks: the chair is on the other side of the table
      const chx = tx - dirX * CD, chz = tz - dirZ * CD;
      if (chx < 0.3 || chx > W - 0.3 || chz < 0.3 || chz > Dp - 0.28) continue;
      const taken = rnd() < (a === 0 && tz < 2 ? 0.6 : 0.78); // mid-morning: most seats taken
      // empty chairs are left as people leave them: pushed back a little, turned a little
      const pulled = !taken && rnd() < 0.3 ? 0.08 + rnd() * 0.1 : 0;
      // no two chairs stand quite alike: each a little off its mark and off square, the timber a shade lighter or darker
      const turn = (rnd() - 0.5) * (taken ? 0.26 : 0.6);
      const jx = (rnd() - 0.5) * 0.07, jz = (rnd() - 0.5) * 0.07;
      const px = chx - dirX * pulled + jx, pz = chz - dirZ * pulled + jz;
      const shade = 0.8 + rnd() * 0.34;
      b.setTint(new THREE.Color(shade, shade * (0.97 + rnd() * 0.05), shade * (0.94 + rnd() * 0.08)));
      kopiChair(b, dc, px, pz, a + turn);
      b.setTint(null);
      if (taken) {
        // kopitiam regulars are mostly older uncles and aunties; each sits to the table in their own way
        const reading = rnd() < 0.22;
        people.push({
          x: px, z: pz, face: a + turn * 0.6, role: 'diner', female: rnd() < 0.35, variant: variant++, seat: CHAIR_SEAT, elder: rnd() < 0.6,
          act: { kind: 'table', x: tx, z: tz, top: TABLE_TOP, r: 0.42, style: reading ? 3 : Math.floor(rnd() * 3) },
        });
        used.push(a);
        reads.set(a, reading);
      }
    }
    for (const a of used) {
      // each diner's kopi within reach on their side of the table, toast or eggs beside it
      const px = tx - Math.sin(a) * 0.24, pz = tz - Math.cos(a) * 0.24;
      kopiCup(b, b.at(px + Math.cos(a) * 0.09, TABLE_TOP, pz - Math.sin(a) * 0.09, rnd() * 6), rnd() < 0.3, true);
      const r = reads.get(a) ? 0.9 : rnd() * 0.72;
      if (r < 0.3) toastPlate(b, dc, b.at(px - Math.cos(a) * 0.1, TABLE_TOP, pz + Math.sin(a) * 0.1, a + 0.3));
      else if (r > 0.72) newspaper(b, dc, b.at(px - Math.cos(a) * 0.14, TABLE_TOP, pz + Math.sin(a) * 0.14, a + Math.PI + (rnd() - 0.5) * 0.5)); // the morning paper
      else if (r < 0.55) eggSaucer(b, b.at(px - Math.cos(a) * 0.1, TABLE_TOP, pz + Math.sin(a) * 0.1));
    }
    condiments(b, b.at(tx + 0.02, TABLE_TOP, tz + 0.02, rnd() * 6));
    if (rnd() < 0.7) tissuePack(b, b.at(tx - 0.1, TABLE_TOP, tz + 0.12, rnd() * 3), ['#e9eef5', '#f4d9dc', '#dff0dc'][Math.floor(rnd() * 3)]);
    if (!used.length && rnd() < 0.4) {
      // left by the last customer: an empty cup and a plate
      kopiCup(b, b.at(tx - 0.15, TABLE_TOP, tz - 0.1, rnd() * 6), false, false);
      b.add(KM.ceramic, new THREE.CylinderGeometry(0.09, 0.07, 0.012, 16), b.at(tx + 0.14, TABLE_TOP + 0.006, tz - 0.12), { detail: true });
    }
  }
  // a helper out on the floor: wiping down a table nobody is at, or carrying cups out from the counter and back
  let carrier = false;
  const emptyT = tables.find((t) => !people.some((p) => p.act?.kind === 'table' && p.act.x === t.x && p.act.z === t.z));
  const farT = tables[tables.length - 1];
  if (emptyT && rnd() < 0.75) {
    const side = emptyT.x < W / 2 ? 1 : -1; // stand on the side with more room
    const sx = emptyT.x + side * 0.72, sz = emptyT.z + 0.1;
    if (sx > 0.35 && sx < W - 0.35) {
      people.push({ x: sx, z: sz, face: side > 0 ? -Math.PI / 2 : Math.PI / 2, role: 'staff', female: rnd() < 0.5, variant: variant++, attire: { shirt: '#f2f2f2', apron: '#2f5d3a' }, act: { kind: 'wipe', x: emptyT.x, z: emptyT.z, top: TABLE_TOP, r: 0.42 } });
      shadowBlob(b, dc, sx, sz, 0.7);
    }
  } else if (farT && Dp > 5 && leftW > 1.9) {
    // from the return counter down the clear side of the room to the last table
    const ax = X(sx0 - 0.5), wx = farT.x + (farT.x < W / 2 ? 0.95 : -0.95);
    const lane = Math.max(0.4, Math.min(W - 0.4, wx));
    carrier = true;
    people.push({ x: ax, z: 2.0, face: 0, role: 'staff', female: rnd() < 0.5, variant: variant++, attire: { shirt: '#f2f2f2', apron: '#2f5d3a' }, act: { kind: 'carry', path: [[ax, 2.0], [ax, Math.min(4.9, farT.z - 0.9)], [lane, farT.z - 0.2]] } });
  }
  // tables set out in the five-foot way, with the red and blue plastic stools every coffee shop stacks at night
  if (o.walkway > 1.6) {
    const n = W > 4.2 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const tx = (W * (i + 1)) / (n + 1), tz = -(o.walkway - 0.95);
      marbleTable(b, dc, tx, tz, 0.4);
      const used: number[] = [];
      for (const a of [Math.PI / 2, -Math.PI / 2, i % 2 ? 0 : Math.PI]) {
        const sx = tx - Math.sin(a) * 0.66, sz = tz - Math.cos(a) * 0.66;
        stoolStack(b, dc, sx, sz, 1, ['#c8141e', '#1f4fa3', '#1f7a3d'][Math.floor(rnd() * 3)]);
        if (rnd() < 0.7) {
          people.push({ x: sx, z: sz, face: a, role: 'diner', female: rnd() < 0.3, variant: variant++, seat: 0.46, elder: rnd() < 0.7, act: { kind: 'table', x: tx, z: tz, top: TABLE_TOP, r: 0.4, style: Math.floor(rnd() * 3) } });
          used.push(a);
        }
      }
      for (const a of used) kopiCup(b, b.at(tx - Math.sin(a) * 0.22, TABLE_TOP, tz - Math.cos(a) * 0.22, rnd() * 6), rnd() < 0.3, true);
      condiments(b, b.at(tx, TABLE_TOP, tz, rnd() * 6));
      tissuePack(b, b.at(tx + 0.1, TABLE_TOP, tz - 0.1, rnd() * 3));
    }
  }
  // a shallow shop keeps its fridge and crates against the back wall on the dining side
  if (Dp <= 4.0) {
    drinksFridge(b, dc, b.at(X(0.45), 0, Dp - 0.34, Math.PI), rnd);
    shadowBlob(b, dc, X(0.45), Dp - 0.4, 1.0, 1.0);
    crateStack(b, dc, X(1.2), Dp - 0.3, 0, 3 + Math.floor(rnd() * 2), ['#e0b81c', '#1f7a3d', '#e0b81c', '#b3141d']);
    if (W > 4.4) crateStack(b, dc, X(1.68), Dp - 0.3, 0.05, 2, ['#b3141d', '#e0b81c']);
  }
  // a shallow shop's back wall carries what a deep one spreads down its side: the food menu, clock, calendar, licence
  if (Dp <= 4.0 && leftW > 2.4) {
    wallPrint(b, dc.dishes, X(leftW * 0.62), 2.05, Dp - 0.004, 0.5, 0.78, Math.PI, '#b3141d', '#f4ead2');
    wallClock(b, dc, X(leftW * 0.62 + 0.62), 2.3, Dp - 0.004, Math.PI);
    wallPrint(b, dc.calendar, X(leftW * 0.62 - 0.62), 1.95, Dp - 0.004, 0.26, 0.39, Math.PI, null, '#c9414a');
    wallPrint(b, dc.grade, X(leftW * 0.62 + 0.62), 1.75, Dp - 0.004, 0.2, 0.26, Math.PI, '#2a2a2a');
    tubeLight(b, X(leftW * 0.5), 2.75, Dp - 0.06, 1.22, 0); // a batten on the back wall, as shallow shops mount them
  }
  // price cards hung under the menu
  wallPrint(b, dc.specials[1], X(stallMid - 0.5), 2.03, 0.56, 0.3, 0.2, Math.PI, null, '#ff8ad0');
  wallPrint(b, dc.specials[2], X(stallMid + 0.45), 2.03, 0.56, 0.3, 0.2, Math.PI, null, '#7dffb0');
  // someone standing at the return counter waiting for their order
  if (rnd() < 0.45 && leftW > 1.6 && !carrier) people.push({ x: X(sx0 - 0.42), z: 1.75 + rnd() * 0.4, face: RY(Math.PI / 2), role: 'stand', female: rnd() < 0.5, variant: variant++ });

  // ------------------------------------------------------------ walls: clock, calendar, fans, prints, altar, TV
  const lw = X(0.004); // the dining-side wall
  const lf = RY(Math.PI / 2); // facing into the room from that wall
  wallClock(b, dc, lw, 2.2, Math.min(Dp - 1, 2.4), lf);
  wallPrint(b, dc.calendar, lw, 1.86, Math.min(Dp - 0.6, 3.3), 0.26, 0.39, lf, null, '#c9414a');
  wallFan(b, dc, lw, 2.45, Math.min(Dp - 0.8, 1.2), lf);
  if (Dp > 6) wallFan(b, dc, lw, 2.45, Math.min(Dp - 0.8, 5.6), lf);
  wallPrint(b, dc.dishes, lw, 2.12, Math.min(Dp - 0.5, 4.5), 0.5, 0.78, lf, '#b3141d', '#f4ead2');
  wallPrint(b, dc.noSmoking, lw, 1.75, 0.55, 0.2, 0.2, lf, null, '#f4f1ea');
  if (Dp > 5) wallTv(b, dc, lw, 2.75, Math.min(Dp - 1.4, 6.2), lf);
  // the stall-side wall past the fridge: licence and hygiene grade in frames, the fuse box and its conduit
  const rw = X(W - 0.004), rf = RY(-Math.PI / 2);
  if (Dp > 5.4) {
    wallPrint(b, dc.licence, rw, 1.92, 4.85, 0.3, 0.22, rf, '#2a2a2a');
    wallPrint(b, dc.grade, rw, 1.92, 5.3, 0.2, 0.26, rf, '#2a2a2a');
    b.box({ color: '#d9d6cc', roughness: 0.6 }, X(W - 0.05), 2.3, 4.5, 0.09, 0.4, 0.3);
    b.rod({ color: '#d9d6cc', roughness: 0.6 }, [X(W - 0.02), 2.7, 4.5], [X(W - 0.02), H, 4.5], 0.012, 6, { detail: true });
  }
  // back wall: the altar shelf high up, hand basin, red paper, spare stools and gas for the kitchen
  const backMid = kitchen ? X((1.25 + W) / 2) : W / 2; // clear of the kitchen doorway (canonical x 0.35..1.25)
  altarShelf(b, dc, backMid, 2.35, Dp - 0.004, Math.PI);
  if (Dp > 2.4) handBasin(b, dc, X(kitchen ? 1.8 : 0.6), Dp - 0.004, Math.PI);
  wallPrint(b, dc.redPaper[1], backMid + 0.62, 2.0, Dp - 0.004, 0.16, 0.54, Math.PI, null, '#b3141d');
  if (Dp > 3.2) stoolStack(b, dc, X(W - 0.42), Dp - 0.4, 4 + Math.floor(rnd() * 3));
  if (kitchen) gasCylinder(b, dc, X(W - 0.95), Dp - 0.3, rnd() < 0.5 ? '#b0261c' : '#3a6ea5');

  // ------------------------------------------------------------ ceiling: tubes and fans down the room, conduit
  const dineX = X(Math.max(1.0, leftW / 2));
  for (let z = 1.2; z < Dp - 0.6; z += 2.3) tubeLight(b, z < 4.4 ? dineX : W / 2, H, z + 0.9, 1.22, Math.PI / 2);
  for (let z = 2.45; z < Dp - 0.9; z += 3.2) fans.push(fanHub(b, z < 4.4 ? dineX : W / 2, H, z));
  b.rod({ color: '#e6e4dc', roughness: 0.6 }, [W / 2 + 0.35, H - 0.015, 0.3], [W / 2 + 0.35, H - 0.015, Dp - 0.2], 0.011, 6, { detail: true });

  return {
    people,
    fans,
    light: { color: '#ffecc8', power: 0.9 },
    far: farOf(pal, floorKind),
  };
}

export const kopitiamRoom: RoomKind = {
  fronts: ['kopitiam'],
  maxDepth: 9.2,
  build,
  far: (_o, rnd) => {
    const f = finishes(rnd);
    return farOf(f.pal, f.floorKind);
  },
};
