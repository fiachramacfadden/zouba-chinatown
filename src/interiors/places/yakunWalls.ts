// Ya Kuan: the room's fabric. Floors, walls with a tiled dado, skirting and capping, ceilings, the
// skylight well, beams and ceiling services, doors, and the services and fittings on the walls, with the
// wear that belongs to this room (traffic lanes, scuffs, grime, patches, cracks).
import * as THREE from 'three';
import type { Reg } from '../room/bake';
import { DECAL, decal, decalFlat } from '../room/decals';
import { cctvDome, conduit, doorMat, exitBox, extinguisher, fl, frame, fuseBox, hook, junctionBox, nail, onWall, plate, splitAC, sw, threshold, trunking, wallClock, wallFan } from '../room/fixtures';
import { bar, box, cyl, lathe, M, merge, quad, rbox, rboxUp, sphere, torus, tube, uvReg, type Geo, type P2, type RoomKit } from '../room/geo';
import { KIT, SET_SIZE } from '../room/kitAtlas';
import { lcg } from '../room/noise';
import { floorPiece, moulding, PROFILE, wallPiece, type WearUv } from '../room/shell';
import { PRINT_SIZE } from '../room/setup';
import { band, fade, lane, patch, soft, type WearMap } from '../room/wear';
import { DEPTH, FRONT_DOOR, H, IN0, LEFT_STOOL_X, LEFT_TABLE_X, RIGHT_STOOL_X, RIGHT_TABLE_X, SIDE_DOOR, TABLE_T, W, WELL, WELL_H, WT } from './yakunDims';
import { PAPER } from './yakunPrint';

const RD = DEPTH - IN0; // depth of the room proper
const XR = W - WT; // inner face of the party wall
const ZB = DEPTH - WT; // inner face of the back wall
const DADO = 1.14, CAP = 0.04, SKIRT = 0.1, TILE_OFF = 0.008;
/** the partition's window onto the kitchen (z0, z1, y0, y1) */
export const HATCH: [number, number, number, number] = [2.95, 4.85, 1.22, 2.3];
const BAR_STOOLS: P2[] = [[2.1, 9.0], [2.7, 9.0], [2.1, 10.4], [2.7, 10.4]];

// ---------------------------------------------------------------- wear
export function paintWear(w: WearMap) {
  const R = (x: number, y: number, ww: number, h: number): Reg => ({ x, y, w: ww, h });
  // a clean texel for anything that has no history
  w.region('clean', R(1000, 1000, 16, 16), 1, 1);
  w.region('floor', R(0, 0, 244, 1024), W, RD); // (x, z - IN0)
  w.region('left', R(248, 0, 208, 1024), H, RD); // (y, z - IN0)
  w.region('right', R(460, 0, 208, 1024), H, RD);
  w.region('back', R(672, 0, 256, 208), W, H); // (x, H - y): floor at the bottom of the region
  w.region('front', R(672, 212, 256, 208), W, H);
  w.region('part', R(672, 424, 170, 208), 3.2, H); // (z - IN0, H - y)
  const rnd = lcg(297);
  const zl = (z: number) => z - IN0;

  // ---- floor
  const aisle: P2[] = [[1.12, 0], [1.05, 1.5], [1.0, 4.2], [1.3, 5.9], [2.3, 6.6], [2.45, 9], [2.4, 13], [2.42, 18.4]];
  const toCounter: P2[] = [[1.3, 5.9], [2.4, 6.45], [3.4, 6.5]];
  const sideDoor: P2[] = [[WT, zl(7.45)], [0.8, zl(7.6)], [1.4, zl(8.2)]];
  w.paint('floor', 'dirt', (c) => {
    lane(c, aisle, 0.95, 0.52, 0.34);
    lane(c, toCounter, 0.9, 0.5, 0.36);
    lane(c, sideDoor, 0.8, 0.5, 0.3);
    // where people stand to order, and to wait for a number
    soft(c, 3.1, 6.55, 0.9, 0.45, 0.42, 0.42);
    soft(c, 4.0, 6.5, 0.5, 0.35, 0.45, 0.3);
    // grit walked in at both doors
    soft(c, 1.12, 0.25, 0.65, 0.7, 0.3, 0.55);
    soft(c, 0.45, zl(7.45), 0.6, 0.7, 0.32, 0.5);
    // dust that the mop pushes to the walls and never lifts
    fade(c, WT, 0, WT + 0.22, RD, 0.35, 0.45, 'left');
    fade(c, XR - 0.2, 5.4, XR, RD, 0.35, 0.45, 'right');
    fade(c, 0, RD - 0.34, W, RD - WT, 0.35, 0.5, 'bottom');
    // kitchen: grease in front of the grill and the urns, a wet patch at the sink end
    fade(c, 3.5, 0.2, 4.05, 5.2, 0.25, 0.5, 'right');
    soft(c, 3.6, 2.0, 0.6, 0.9, 0.3, 0.4);
    soft(c, 3.0, 4.6, 0.7, 0.6, 0.35, 0.35);
    // under the tables it is cleaner than the aisle but the feet leave their own marks
    for (const t of TABLE_T)
      for (const x of [LEFT_STOOL_X, RIGHT_STOOL_X])
        for (const dz of [-0.3, 0.3]) soft(c, x + (rnd() - 0.5) * 0.1, zl(t + dz) + (rnd() - 0.5) * 0.1, 0.3, 0.3, 0.4, 0.3 + rnd() * 0.2);
    for (const [x, z] of BAR_STOOLS) soft(c, x, zl(z), 0.3, 0.3, 0.4, 0.35);
    // spills that dried: kopi by a table, something sticky at the tray return
    soft(c, 1.7, zl(14.9), 0.16, 0.11, 0.22, 0.6);
    soft(c, 3.2, zl(17.0), 0.1, 0.14, 0.25, 0.5);
    soft(c, 3.85, zl(9.6), 0.3, 0.5, 0.3, 0.45);
    soft(c, 2.2, zl(11.6), 0.07, 0.06, 0.2, 0.6);
    for (let k = 0; k < 60; k++) soft(c, WT + rnd() * (XR - WT), rnd() * RD, 0.03 + rnd() * 0.06, 0.03 + rnd() * 0.06, 0.3, 0.12 + rnd() * 0.22);
  });
  w.paint('floor', 'rough', (c) => {
    // the lanes are scoured dull; the edges keep their sheen
    lane(c, aisle, 1.1, 0.78, 0.6);
    lane(c, toCounter, 1.0, 0.78, 0.6);
    lane(c, sideDoor, 0.9, 0.75, 0.5);
    soft(c, 3.1, 6.55, 1.0, 0.5, 0.8, 0.6);
    for (const t of TABLE_T)
      for (const x of [LEFT_STOOL_X, RIGHT_STOOL_X])
        for (const dz of [-0.3, 0.3]) soft(c, x, zl(t + dz), 0.34, 0.34, 0.82, 0.6);
    for (const [x, z] of BAR_STOOLS) soft(c, x, zl(z), 0.34, 0.34, 0.82, 0.6);
    // the last mopping: wide arcs that dried a little glossier
    c.lineCap = 'round';
    for (let k = 0; k < 16; k++) {
      c.strokeStyle = `rgba(70,70,70,${0.1 + rnd() * 0.1})`;
      c.lineWidth = 0.22 + rnd() * 0.12;
      c.beginPath();
      const z0 = 6 + k * 0.85;
      c.arc(2.4 + (rnd() - 0.5) * 0.6, z0, 1.1 + rnd() * 0.6, (k % 2 ? 0.1 : Math.PI + 0.1) + rnd() * 0.3, (k % 2 ? Math.PI - 0.1 : 2 * Math.PI - 0.1) - rnd() * 0.3);
      c.stroke();
    }
    // kitchen floor: greasy sheen in front of the cooking line
    soft(c, 3.6, 2.4, 0.5, 2.2, 0.25, 0.5);
  });
  w.paint('floor', 'tone', (c) => {
    // boards under the skylight have faded a shade
    band(c, WT, zl(WELL[0]) - 0.8, XR, zl(WELL[1]) + 0.8, 0.62, 0.5);
    // a run of boards replaced near the side door, a shade darker
    patch(c, 0.6, zl(8.5), 0.45, 1.8, 0.4, 0.5);
  });

  // ---- side walls: a = height, b = depth
  const sideWall = (name: 'left' | 'right') => {
    const left = name === 'left';
    w.paint(name, 'dirt', (c) => {
      // mop splash and shoe polish on the skirting and the lowest course of tiles
      fade(c, 0, 0, 0.3, RD, 0.3, 0.6, 'left');
      band(c, SKIRT - 0.03, 0, SKIRT + 0.05, RD, 0.25, 0.5, false);
      // dust on the capping and a shadow line of grime just above it
      band(c, DADO + CAP - 0.01, 0, DADO + CAP + 0.1, RD, 0.5, 0.35, false);
      // the ceiling edge and the corners gather a grey bloom
      fade(c, H - 0.5, 0, H, RD, 0.55, 0.3, 'right');
      for (const t of TABLE_T) {
        const b = zl(t);
        // the table edge and the trays rub the tiles; shoulders and bags mark the paint above the cap
        band(c, 0.7, b - 0.62, 0.79, b + 0.62, 0.3, 0.55, false);
        soft(c, 1.5, b - 0.3, 0.32, 0.3, 0.45, 0.3);
        soft(c, 1.5, b + 0.3, 0.32, 0.3, 0.45, 0.28);
        // feet kick the skirting under the table
        soft(c, 0.12, b, 0.14, 0.5, 0.25, 0.45);
      }
      if (left) {
        // hands on the wall either side of the side door, and beside the switch by the front door
        for (const b of [zl(SIDE_DOOR[0]) - 0.14, zl(SIDE_DOOR[1]) + 0.14]) soft(c, 1.25, b, 0.4, 0.14, 0.4, 0.5);
        soft(c, 1.35, 0.35, 0.16, 0.14, 0.45, 0.4);
        // a brown tide mark where the roof of the light well once leaked
        soft(c, 3.5, zl(WELL[0]) - 0.5, 0.55, 0.5, 0.45, 0.4);
        soft(c, 3.75, zl(WELL[0]) - 0.75, 0.2, 0.2, 0.3, 0.4);
      } else {
        // the tray return: splashes and trolley knocks
        soft(c, 0.9, zl(11.95), 0.6, 0.2, 0.35, 0.5);
      }
      for (let k = 0; k < 40; k++) soft(c, 0.2 + rnd() * 1.6, rnd() * RD, 0.03 + rnd() * 0.07, 0.03 + rnd() * 0.07, 0.4, 0.15 + rnd() * 0.2);
    });
    w.paint(name, 'rough', (c) => {
      // tiles wiped daily at table height stay bright; nobody wipes the lowest course or above the cap
      fade(c, 0, 0, 0.35, RD, 0.85, 0.7, 'left');
      band(c, DADO + CAP, 0, DADO + CAP + 0.5, RD, 0.7, 0.3, false);
      for (const t of TABLE_T) soft(c, 1.5, zl(t), 0.4, 0.7, 0.3, 0.3); // shoulders polish the paint
    });
    w.paint(name, 'tone', (c) => {
      // paint touched up with a different tin: a lighter patch, and a darker one over an old stain
      if (left) {
        patch(c, 1.9, zl(10.6), 0.9, 1.3, 0.62, 0.6);
        patch(c, 2.6, zl(17.0), 0.7, 0.55, 0.42, 0.5);
        patch(c, 1.3, 1.1, 0.5, 0.7, 0.6, 0.45);
      } else {
        patch(c, 1.6, zl(14.2), 1.1, 0.9, 0.6, 0.55);
        patch(c, 2.2, zl(19.3), 0.6, 0.8, 0.44, 0.4);
      }
      // the wall yellows toward the ceiling where the kitchen air goes
      fade(c, 2.4, 0, H, 6.5, 0.4, 0.3, 'right');
    });
  };
  sideWall('left');
  sideWall('right');

  // ---- end walls and the partition: a across, b down from the ceiling
  for (const name of ['back', 'front', 'part'] as const) {
    const ww = name === 'part' ? 3.2 : W;
    w.paint(name, 'dirt', (c) => {
      fade(c, 0, H - 0.3, ww, H, 0.3, 0.6, 'bottom');
      band(c, 0, H - DADO - CAP - 0.1, ww, H - DADO - CAP + 0.01, 0.5, 0.35);
      fade(c, 0, 0, ww, 0.5, 0.55, 0.3, 'top');
      if (name === 'back') {
        soft(c, 3.36, H - 1.1, 0.14, 0.35, 0.35, 0.55); // the staff door's push side
        soft(c, 0.5, H - 0.3, 0.5, 0.4, 0.3, 0.5); // the mop corner
      }
      if (name === 'part') soft(c, 3.1, H - 1.2, 0.2, 0.4, 0.4, 0.45); // the corner everyone brushes turning to the counter
    });
    w.paint(name, 'rough', (c) => fade(c, 0, H - 0.35, ww, H, 0.85, 0.7, 'bottom'));
    w.paint(name, 'tone', (c) => {
      if (name === 'back') patch(c, 1.0, H - 2.4, 0.8, 0.6, 0.6, 0.5);
    });
  }
}

// ---------------------------------------------------------------- shell
const add = (kit: RoomKit, g: Geo, m?: THREE.Matrix4 | null, colour?: THREE.ColorRepresentation) => kit.add('set', g, m, colour);
const MAR = KIT.maroon;

export function buildWalls(kit: RoomKit, wear: WearMap) {
  const clean = wear.uv('clean', 0.5, 0.5);
  const near = kit.lod === 0;
  const zl = (z: number) => z - IN0;
  const P = { clean, metres: 1.6 }, T = { clean, metres: 0.6 }, F = { clean, metres: 1.2 }, Q = { clean, metres: 0.6 };

  // ---- floors
  const floorW: WearUv = (x, z) => wear.uv('floor', x, zl(z));
  floorPiece(kit, 'plank', WT, IN0, 1.95, 7.6, 0.015, true, { ...F, wear: floorW });
  floorPiece(kit, 'plank', WT, 7.6, XR, ZB, 0.015, true, { ...F, wear: floorW });
  floorPiece(kit, 'quarry', 1.95, IN0, XR, 7.6, 0.015, true, { ...Q, wear: floorW, colour: '#a9a69e' });

  // ---- ceilings (the skylight well is open between them)
  floorPiece(kit, 'plaster', 0, IN0, W, WELL[0], H, false, { ...P, colour: '#f3f2ee' });
  floorPiece(kit, 'plaster', 0, WELL[1], W, DEPTH, H, false, { ...P, colour: '#f3f2ee' });

  // ---- a wall run with skirting, tiled dado, capping and painted plaster above
  const dado = (p0: P2, p1: P2, n: P2, wr: WearUv, top = H) => {
    wallPiece(kit, 'tile', p0, p1, SKIRT - 0.01, DADO, n, { ...T, wear: wr, off: TILE_OFF });
    wallPiece(kit, 'plaster', p0, p1, DADO, top, n, { ...P, wear: wr });
    if (kit.lod < 2) {
      moulding(kit, 'set', PROFILE.skirting(SKIRT, 0.016), p0, p1, 0.015, n, KIT.lightWood, SET_SIZE, '#b08a6a');
      moulding(kit, 'set', PROFILE.dadoCap(CAP, 0.026), p0, p1, DADO, n, MAR, SET_SIZE);
    }
    if (near) {
      // the tiles' top edge and the capping throw a line of shade
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      decal(kit, DECAL.strip, onWall((p0[0] + p1[0]) / 2 + n[0] * (TILE_OFF + 0.001), DADO - 0.035, (p0[1] + p1[1]) / 2 + n[1] * (TILE_OFF + 0.001), n), L, 0.07, '#14100c', 0.42);
    }
  };
  const leftW = (z0: number): WearUv => (s, y) => wear.uv('left', y, zl(z0 + s));
  const rightW = (z0: number): WearUv => (s, y) => wear.uv('right', y, zl(z0 + s));

  // left (Erskine Rd) wall, with the side door
  dado([WT, IN0], [WT, SIDE_DOOR[0] - 0.05], [1, 0], leftW(IN0));
  dado([WT, SIDE_DOOR[1] + 0.05], [WT, ZB], [1, 0], leftW(SIDE_DOOR[1] + 0.05));
  wallPiece(kit, 'plaster', [WT, SIDE_DOOR[0] - 0.05], [WT, SIDE_DOOR[1] + 0.05], 2.5, H, [1, 0], { ...P, wear: leftW(SIDE_DOOR[0] - 0.05) });
  // reveals of the side door through the wall
  wallPiece(kit, 'plaster', [0, SIDE_DOOR[0]], [WT, SIDE_DOOR[0]], 0, 2.45, [0, 1], { ...P });
  wallPiece(kit, 'plaster', [WT, SIDE_DOOR[1]], [0, SIDE_DOOR[1]], 0, 2.45, [0, -1], { ...P });
  floorPiece(kit, 'plaster', 0, SIDE_DOOR[0], WT, SIDE_DOOR[1], 2.45, false, { ...P });

  // party wall: glazed tiles to the ceiling by the kitchen, dado and paint in the dining room
  wallPiece(kit, 'tile', [XR, IN0], [XR, 8.2], 0, H, [-1, 0], { ...T, wear: rightW(IN0) });
  dado([XR, 8.2], [XR, ZB], [-1, 0], rightW(8.2));

  // back wall with the door to the back of house
  const backW: WearUv = (s, y) => wear.uv('back', WT + s, H - y);
  dado([WT, ZB], [3.26, ZB], [0, -1], backW);
  dado([4.24, ZB], [XR, ZB], [0, -1], (s, y) => wear.uv('back', 4.24 + s, H - y));
  wallPiece(kit, 'plaster', [3.26, ZB], [4.24, ZB], 2.2, H, [0, -1], { ...P, wear: (s, y) => wear.uv('back', 3.26 + s, H - y) });

  // inner face of the front wall: tiled like the shopfront it backs
  const frontW = (x0: number): WearUv => (s, y) => wear.uv('front', x0 + s, H - y);
  const fw = (x0: number, x1: number, y0: number, y1: number) => wallPiece(kit, 'tile', [x0, IN0], [x1, IN0], y0, y1, [0, 1], { ...T, wear: frontW(x0) });
  fw(0, FRONT_DOOR[0], 0, H);
  fw(FRONT_DOOR[0], FRONT_DOOR[1], 2.35, H);
  fw(FRONT_DOOR[1], 2.0, 0, H);
  fw(2.0, 4.35, 0, 1.02);
  fw(2.0, 4.35, 2.62, H);
  fw(4.35, W, 0, H);

  // partition between the corridor and the kitchen, with a glazed hatch
  const partW: WearUv = (s, y) => wear.uv('part', s, H - y);
  const [hz0, hz1, hy0, hy1] = HATCH;
  dado([1.9, IN0], [1.9, hz0], [-1, 0], partW);
  dado([1.9, hz1], [1.9, 5.4], [-1, 0], (s, y) => wear.uv('part', hz1 - IN0 + s, H - y));
  wallPiece(kit, 'tile', [1.9, hz0], [1.9, hz1], SKIRT - 0.01, DADO, [-1, 0], { ...T, wear: (s, y) => wear.uv('part', hz0 - IN0 + s, H - y), off: TILE_OFF });
  wallPiece(kit, 'plaster', [1.9, hz0], [1.9, hz1], DADO, hy0, [-1, 0], { ...P, wear: (s, y) => wear.uv('part', hz0 - IN0 + s, H - y) });
  wallPiece(kit, 'plaster', [1.9, hz0], [1.9, hz1], hy1, H, [-1, 0], { ...P, wear: (s, y) => wear.uv('part', hz0 - IN0 + s, H - y) });
  if (kit.lod < 2) {
    moulding(kit, 'set', PROFILE.skirting(SKIRT, 0.016), [1.9, hz0], [1.9, hz1], 0.015, [-1, 0], KIT.lightWood, SET_SIZE, '#b08a6a');
    moulding(kit, 'set', PROFILE.dadoCap(CAP, 0.026), [1.9, hz0], [1.9, hz1], DADO, [-1, 0], MAR, SET_SIZE);
  }
  // kitchen side and the end of the partition
  wallPiece(kit, 'tile', [2.0, IN0], [2.0, hz0], 0, H, [1, 0], { ...T });
  wallPiece(kit, 'tile', [2.0, hz1], [2.0, 5.4], 0, H, [1, 0], { ...T });
  wallPiece(kit, 'tile', [2.0, hz0], [2.0, hz1], 0, hy0, [1, 0], { ...T });
  wallPiece(kit, 'tile', [2.0, hz0], [2.0, hz1], hy1, H, [1, 0], { ...T });
  wallPiece(kit, 'plaster', [2.0, 5.4], [1.9, 5.4], 1.0, H, [0, 1], { ...P });
  // hatch: aluminium frame, a sill, sliding glass
  if (kit.lod < 2) {
    const fr = (g: Geo) => add(kit, sw(g, KIT.alu, 'x'));
    const zc = (hz0 + hz1) / 2, yc = (hy0 + hy1) / 2;
    fr(box(0.12, 0.03, hz1 - hz0 + 0.06).applyMatrix4(M(1.95, hy1 + 0.015, zc)));
    fr(box(0.12, hy1 - hy0, 0.03).applyMatrix4(M(1.95, yc, hz0 - 0.015)));
    fr(box(0.12, hy1 - hy0, 0.03).applyMatrix4(M(1.95, yc, hz1 + 0.015)));
    fr(box(0.03, hy1 - hy0, 0.03).applyMatrix4(M(1.95, yc, zc)));
    add(kit, sw(rbox(hz1 - hz0 + 0.1, 0.03, 0.2, 0.008, 2).rotateY(Math.PI / 2), KIT.laminate, 'z').applyMatrix4(M(1.95, hy0 - 0.015, zc)));
    kit.add('glass', quad(hz1 - hz0, hy1 - hy0).applyMatrix4(M(1.94, yc, zc, Math.PI / 2)));
  }

  // ---- doors
  // front: maroon timber frame on the inside, frameless glass leaf folded back against the wall, pull handles
  const doorFrame = (x0: number, x1: number, z: number, top: number, n: P2, along: 'x' | 'z') => {
    if (kit.lod > 1) return;
    const prof = (len: number) => sw(rbox(len, 0.07, 0.035, 0.006, 2), MAR, 'x');
    if (along === 'x') {
      add(kit, prof(top + 0.035).rotateZ(Math.PI / 2).applyMatrix4(M(x0 - 0.035, (top + 0.035) / 2, z + n[1] * 0.0175, 0, 0, 0)));
      add(kit, prof(top + 0.035).rotateZ(Math.PI / 2).applyMatrix4(M(x1 + 0.035, (top + 0.035) / 2, z + n[1] * 0.0175)));
      add(kit, prof(x1 - x0 + 0.14).applyMatrix4(M((x0 + x1) / 2, top + 0.035, z + n[1] * 0.0175)));
    } else {
      add(kit, prof(top + 0.035).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).applyMatrix4(M(z + n[0] * 0.0175, (top + 0.035) / 2, x0 - 0.035)));
      add(kit, prof(top + 0.035).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).applyMatrix4(M(z + n[0] * 0.0175, (top + 0.035) / 2, x1 + 0.035)));
      add(kit, prof(x1 - x0 + 0.14).rotateY(Math.PI / 2).applyMatrix4(M(z + n[0] * 0.0175, top + 0.035, (x0 + x1) / 2)));
    }
  };
  const glassLeaf = (m: THREE.Matrix4, w: number, h: number) => {
    // 12 mm toughened glass with patch fittings top and bottom and a D-handle each side
    kit.add('glass', quad(w, h).translate(0, h / 2 + 0.01, 0).applyMatrix4(m));
    if (kit.lod) return;
    const parts: Geo[] = [];
    for (const y of [0.04, h - 0.03]) parts.push(sw(rbox(0.16, 0.055, 0.03, 0.004, 2), KIT.steel, 'x').translate(-w / 2 + 0.09, y, 0));
    for (const s of [-1, 1]) parts.push(fl(tube([[w / 2 - 0.09, 0.85, 0], [w / 2 - 0.09, 0.85, s * 0.06], [w / 2 - 0.09, 1.3, s * 0.06], [w / 2 - 0.09, 1.3, 0]], 0.011, 18, 8, 0.02), KIT.chrome));
    add(kit, merge(parts), m);
  };
  doorFrame(FRONT_DOOR[0], FRONT_DOOR[1], IN0, 2.35, [0, 1], 'x');
  glassLeaf(M(FRONT_DOOR[0] + 0.04, 0, IN0 + 0.5, Math.PI / 2), 0.94, 2.26);
  if (kit.lod < 2) {
    threshold(kit, M((FRONT_DOOR[0] + FRONT_DOOR[1]) / 2, 0.015, IN0 - 0.03), FRONT_DOOR[1] - FRONT_DOOR[0]);
    doorMat(kit, M(1.12, 0.016, IN0 + 0.55), 0.86, 0.6);
  }
  // side door to Erskine Rd
  doorFrame(SIDE_DOOR[0], SIDE_DOOR[1], WT, 2.45, [1, 0], 'z');
  glassLeaf(M(WT + 0.62, 0, SIDE_DOOR[1] + 0.045, 0), 1.2, 2.34);
  if (kit.lod < 2) threshold(kit, M(WT - 0.03, 0.015, (SIDE_DOOR[0] + SIDE_DOOR[1]) / 2, Math.PI / 2), SIDE_DOOR[1] - SIDE_DOOR[0]);
  // staff door in the back wall: painted frame, a laminate leaf with a kick plate and a lever handle
  if (kit.lod < 2) {
    const dx0 = 3.3, dx1 = 4.2, dz = ZB;
    const arch = (len: number) => sw(rbox(len, 0.06, 0.03, 0.005, 2), KIT.whitePaint, 'x');
    add(kit, arch(2.2).rotateZ(Math.PI / 2).applyMatrix4(M(dx0 - 0.01, 1.1, dz - 0.015)), null, '#e8e6de');
    add(kit, arch(2.2).rotateZ(Math.PI / 2).applyMatrix4(M(dx1 + 0.01, 1.1, dz - 0.015)), null, '#e8e6de');
    add(kit, arch(dx1 - dx0 + 0.08).applyMatrix4(M((dx0 + dx1) / 2, 2.18, dz - 0.015)), null, '#e8e6de');
    add(kit, sw(rbox(dx1 - dx0 - 0.03, 2.13, 0.04, 0.003, 1), KIT.laminate, 'y').applyMatrix4(M((dx0 + dx1) / 2, 1.085, dz + 0.005)), null, '#d9d5c9');
    if (near) {
      add(kit, sw(box(dx1 - dx0 - 0.06, 0.2, 0.002), KIT.steel, 'x').applyMatrix4(M((dx0 + dx1) / 2, 0.14, dz - 0.016)));
      add(kit, merge([fl(cyl(0.026, 0.008, 16).rotateX(Math.PI / 2), KIT.chrome), fl(tube([[0, 0, 0], [0, 0, -0.05], [0.11, 0, -0.055]], 0.009, 10, 8, 0.02), KIT.chrome)]).applyMatrix4(M(dx0 + 0.09, 1.02, dz - 0.02)));
      add(kit, sw(box(0.16, 0.3, 0.002), KIT.steel, 'y').applyMatrix4(M(dx0 + 0.11, 1.3, dz - 0.016))); // push plate
      decal(kit, DECAL.stain, M(dx0 + 0.12, 1.2, dz - 0.018, Math.PI), 0.3, 0.5, '#3a2c1c', 0.5);
      kit.add('print', uvReg(quad(0.3, 0.1), PAPER.staff, PRINT_SIZE).applyMatrix4(M((dx0 + dx1) / 2, 1.62, dz - 0.0165, Math.PI)));
    }
  }

  // ---- skylight well: light-well walls, glazing behind louvre fins, the maroon portal that frames it
  const wellP = { ...P, noAO: true };
  wallPiece(kit, 'plaster', [WT, WELL[0]], [WT, WELL[1]], H, WELL_H, [1, 0], { ...wellP, wear: (s, y) => wear.uv('left', Math.min(y, H), zl(WELL[0] + s)) });
  wallPiece(kit, 'plaster', [XR, WELL[0]], [XR, WELL[1]], H, WELL_H, [-1, 0], { ...wellP, wear: (s, y) => wear.uv('right', Math.min(y, H), zl(WELL[0] + s)) });
  wallPiece(kit, 'plaster', [0, WELL[0]], [W, WELL[0]], H, WELL_H, [0, 1], wellP);
  wallPiece(kit, 'plaster', [0, WELL[1]], [W, WELL[1]], H, WELL_H, [0, -1], wellP);
  kit.add('sky', quad(W, WELL[1] - WELL[0]).applyMatrix4(M(W / 2, WELL_H, (WELL[0] + WELL[1]) / 2, 0, Math.PI / 2)));
  if (kit.lod < 2) for (let z0 = WELL[0] + 0.25; z0 < WELL[1] - 0.1; z0 += 0.42) add(kit, fl(box(W - 0.3, 0.32, 0.03), KIT.whitePaint).applyMatrix4(M(W / 2, WELL_H - 0.26, z0, 0, 0.25)));
  const beam = (w: number, h: number, d: number, x: number, y0: number, z: number, axis: 'x' | 'y' | 'z') => {
    const g = kit.lod > 1 ? box(w, h, d) : axis === 'y' ? rboxUp(w, h, d, 0.012, 2).translate(0, -h / 2, 0) : axis === 'x' ? rbox(w, h, d, 0.012, 2) : rbox(d, h, w, 0.012, 2).rotateY(Math.PI / 2);
    add(kit, sw(g, MAR, axis, 700).applyMatrix4(M(x, y0 + h / 2, z)));
  };
  for (const zf of WELL) {
    for (const x of [0.27, W - 0.27]) beam(0.3, WELL_H, 0.45, x, 0, zf, 'y');
    beam(W, 0.42, 0.45, W / 2, H - 0.42, zf, 'x');
  }
  for (const x of [0.27, W - 0.27]) beam(0.3, 0.4, WELL[1] - WELL[0], x, WELL_H - 0.4, (WELL[0] + WELL[1]) / 2, 'z');
  // where the posts meet the floor
  if (near) for (const zf of WELL) for (const x of [0.27, W - 0.27]) decalFlat(kit, DECAL.box, x, 0.017, zf, 0.5, 0.65, '#120e0a', 0.5);

  // ---- ceiling structure and services
  for (const zb of [5.3, 8.4, 19.4]) beam(W, 0.38, 0.35, W / 2, H - 0.38, zb, 'x');
  beam(0.25, 0.3, DEPTH - IN0, 1.0, H - 0.3, (IN0 + DEPTH) / 2, 'z');
  const SL = DEPTH - IN0 - 0.4, SZ = (IN0 + DEPTH) / 2;
  if (kit.lod < 2) {
    // spiral duct, galvanised, in 1.5 m lengths with a band at each joint and a strap hanger
    const duct: Geo[] = [fl(cyl(0.16, SL, near ? 20 : 10, 0.16, true).rotateX(Math.PI / 2).translate(0, 0, -SL / 2), KIT.galv)];
    if (near) for (let z = 0.4; z < SL; z += 1.5) {
      duct.push(fl(cyl(0.165, 0.03, 20, 0.165, true).rotateX(Math.PI / 2).translate(0, 0, z - SL / 2), KIT.galv));
      duct.push(fl(torus(0.168, 0.003, 4, 20, Math.PI).rotateZ(Math.PI).translate(0, 0, z - SL / 2 + 0.3), KIT.galv));
      for (const s of [-1, 1]) duct.push(fl(bar([s * 0.168, 0, z - SL / 2 + 0.3], [s * 0.168, 0.55, z - SL / 2 + 0.3], 0.003, 4), KIT.galv));
    }
    add(kit, merge(duct).applyMatrix4(M(1.75, H - 0.55, SZ)), null, '#e6e7e3');
    // cable tray on drop rods, with the cables that lie in it
    const tray: Geo[] = [fl(box(0.3, 0.004, SL), KIT.galv), ...[-0.15, 0.15].map((x) => fl(box(0.004, 0.05, SL).translate(x, 0.025, 0), KIT.galv))];
    if (near) {
      for (let z = -SL / 2 + 0.6; z < SL / 2; z += 1.6) for (const s of [-1, 1]) tray.push(fl(bar([s * 0.155, 0, z], [s * 0.155, 0.6, z], 0.004, 5), KIT.galv));
      for (const [x, r, reg] of [[-0.09, 0.009, KIT.rubber], [-0.05, 0.006, KIT.plastic], [0.0, 0.011, KIT.rubber], [0.06, 0.007, KIT.greyPaint], [0.1, 0.006, KIT.rubber]] as [number, number, Reg][])
        tray.push(fl(bar([x, r + 0.003, -SL / 2 + 0.05], [x + 0.01, r + 0.003, SL / 2 - 0.05], r, 5), reg));
    }
    add(kit, merge(tray).applyMatrix4(M(2.95, H - 0.62, SZ)), null, '#e9e9e5');
    // sprinkler main in red, with drops and heads
    const sp: Geo[] = [fl(cyl(0.035, SL, near ? 12 : 6).rotateX(Math.PI / 2).translate(0, 0, -SL / 2), KIT.redPaint)];
    for (let z = -SL / 2 + 1.2; z < SL / 2; z += 3) {
      sp.push(fl(bar([0, 0, z], [0, -0.14, z], 0.014, 6), KIT.redPaint));
      if (near) sp.push(fl(lathe([[0.0005, -0.2], [0.022, -0.198], [0.022, -0.194], [0.006, -0.19], [0.008, -0.16], [0.016, -0.15], [0.016, -0.14]], 10), KIT.brass).translate(0, 0, z));
      if (near) sp.push(fl(torus(0.04, 0.004, 4, 12).rotateX(Math.PI / 2).translate(0, 0.0, z + 0.4), KIT.galv));
    }
    add(kit, merge(sp).applyMatrix4(M(0.38, H - 0.15, SZ)));
  }
  // cassette air-conditioners: a panel with four louvres round a return grille
  for (const z of [10.6, 18.0]) {
    if (kit.lod > 1) break;
    const parts: Geo[] = [fl(rbox(0.84, 0.035, 0.84, 0.01, 2).translate(0, -0.0175, 0), KIT.plastic)];
    const gr = uvReg(quad(0.5, 0.5), KIT.grille, SET_SIZE).rotateX(Math.PI / 2).translate(0, -0.0355, 0);
    parts.push(gr);
    if (near) for (let k = 0; k < 4; k++) parts.push(fl(box(0.6, 0.006, 0.06).rotateX(0.5).translate(0, -0.04, 0.33).rotateY((k * Math.PI) / 2), KIT.plastic));
    add(kit, merge(parts).applyMatrix4(M(2.6, H, z)));
    if (near) decal(kit, DECAL.blob, M(2.6, H - 0.001, z, 0, Math.PI / 2), 1.5, 1.5, '#3a3028', 0.4);
  }
  // recessed downlights: a trim ring, a dark reflector, the lamp
  const downlight = (x: number, y: number, z: number, r = 0.09) => {
    if (kit.lod < 2) add(kit, fl(lathe([[r + 0.03, 0], [r + 0.03, -0.004], [r + 0.012, -0.012], [r, -0.006], [r - 0.004, 0.03]], near ? 24 : 10), MAR).applyMatrix4(M(x, y, z)));
    kit.add('lamp', new THREE.CircleGeometry(r - 0.004, near ? 20 : 8).toNonIndexed().applyMatrix4(M(x, y + 0.001, z, 0, Math.PI / 2)));
  };
  for (const zz of [3.4, 5.0, 6.6, 9.5, 11.2, 17.0, 19.0, 20.4]) {
    downlight(1.0, H - 0.3, zz);
    if (zz > 8.6) downlight(3.7, H, zz);
  }
  // enamel dome pendants in the well, on cloth flex, with a ceiling rose
  for (const [x, z, drop] of [[1.6, 13.2, 3.9], [3.3, 14.2, 3.6], [2.2, 15.3, 4.0]]) {
    const y = WELL_H - drop;
    const shade = lathe([[0.2, 0], [0.202, 0.004], [0.19, 0.05], [0.14, 0.12], [0.06, 0.16], [0.03, 0.2], [0.026, 0.2], [0.055, 0.156], [0.136, 0.116], [0.186, 0.048], [0.197, 0.004]], near ? 28 : 12, [1, 6]);
    const parts: Geo[] = [fl(shade, KIT.ceramic)];
    if (kit.lod < 2) parts.push(fl(bar([0, 0.2, 0], [0, drop - 0.3, 0], 0.004, 5), KIT.rubber), fl(cyl(0.022, 0.05, 10).translate(0, 0.19, 0), KIT.brass));
    add(kit, merge(parts).applyMatrix4(M(x, y, z)), null, '#f1f0ea');
    kit.add('lamp', sphere(0.05, near ? 12 : 6).applyMatrix4(M(x, y + 0.07, z)));
  }

  if (kit.lod > 1) return;
  // ---- services on the walls
  const LN: P2 = [1, 0], RN: P2 = [-1, 0], BN: P2 = [0, -1];
  const lw = (y: number, z: number) => onWall(WT, y, z, LN), rw = (y: number, z: number) => onWall(XR, y, z, RN);
  // trunking along the left wall under the beams, conduit drops to each plate (wall frame: x runs toward the street)
  const TY = 3.3;
  const lwall = M(WT, 0, 0, Math.PI / 2); // frame of the whole left wall: local x = -z
  trunking(kit, lwall, [-20.6, TY], [-SIDE_DOOR[1] - 0.2, TY]);
  trunking(kit, lwall, [-SIDE_DOOR[0] + 0.2, TY], [-IN0 - 0.15, TY]);
  trunking(kit, lwall, [-SIDE_DOOR[1] - 0.2, TY - 0.0125], [-SIDE_DOOR[1] - 0.2, H - 0.3]);
  trunking(kit, lwall, [-SIDE_DOOR[0] + 0.2, TY - 0.0125], [-SIDE_DOOR[0] + 0.2, H - 0.3]);
  const drop = (z: number, y: number, kind: 'switch1' | 'switch2' | 'socket') => {
    plate(kit, lw(y, z), kind);
    conduit(kit, lwall, [[-z, y + 0.043], [-z, TY - 0.0125]]);
  };
  drop(IN0 + 0.38, 1.38, 'switch2');
  drop(3.75, 0.42, 'socket');
  drop(SIDE_DOOR[1] + 0.32, 1.38, 'switch1');
  drop(15.4, 0.42, 'socket');
  junctionBox(kit, lw(TY + 0.11, 9.0));
  junctionBox(kit, lw(TY + 0.11, 16.9));
  // distribution board near the back, air-conditioner over the seats, extinguisher by the side door
  fuseBox(kit, lw(1.78, 20.35), TY - 1.78);
  splitAC(kit, lw(3.02, 10.75), 0.45, 0.5);
  extinguisher(kit, lw(1.05, 6.2));
  exitBox(kit, lw(2.72, (SIDE_DOOR[0] + SIDE_DOOR[1]) / 2));
  exitBox(kit, onWall(1.12, 2.62, IN0 + 0.0, [0, 1]));
  wallFan(kit, lw(2.75, 14.6), 0.5);
  wallFan(kit, rw(2.75, 17.2), -0.4);
  wallClock(kit, onWall(1.75, 2.75, ZB, BN), 10, 9);
  hook(kit, onWall(2.95, 1.7, ZB, BN));
  // the party wall: a socket between two tables with its conduit down from the ceiling void, a fan isolator
  plate(kit, rw(0.42, 17.2), 'socket');
  conduit(kit, M(XR, 0, 0, -Math.PI / 2), [[17.2, 0.463], [17.2, 3.05], [17.2, H - 0.02]]);
  plate(kit, rw(1.45, 12.35), 'switch1');
  conduit(kit, M(XR, 0, 0, -Math.PI / 2), [[12.35, 1.493], [12.35, H - 0.02]]);
  cctvDome(kit, M(2.6, H, 9.2));
  cctvDome(kit, M(0.55, H, 3.0));

  if (!near) return;
  // ---- what the years left: cracks, old fixings, scuffs, the arcs of dragged stools
  const wl = (reg: Reg, y: number, z: number, w: number, h: number, a: number, roll = 0, col = '#3a3028') => decal(kit, reg, onWall(WT + 0.0012, y, z, LN, roll), w, h, col, a);
  const wr = (reg: Reg, y: number, z: number, w: number, h: number, a: number, roll = 0, col = '#3a3028') => decal(kit, reg, onWall(XR - 0.0012, y, z, RN, roll), w, h, col, a);
  wl(DECAL.crack1, 2.78, SIDE_DOOR[1] + 0.55, 1.1, 0.26, 0.75, -0.55); // from the door head up to the ceiling, as they do
  wl(DECAL.crack3, 3.5, 5.2, 0.5, 0.9, 0.6);
  wl(DECAL.crack2, 3.86, 17.6, 1.6, 0.2, 0.55, 0.04);
  wl(DECAL.crack2, 1.9, 19.55, 0.9, 0.16, 0.5, 1.45);
  wr(DECAL.crack1, 3.3, 13.0, 1.3, 0.28, 0.6, 0.3);
  wr(DECAL.crack3, 2.2, 19.9, 0.4, 0.8, 0.5);
  decal(kit, DECAL.crack1, onWall(2.3, 3.4, ZB - 0.0012, BN, 0.2), 1.2, 0.25, '#3a3028', 0.6);
  // a notice that was taped up and taken down; nails that held last year's decorations
  wl(DECAL.tape, 1.62, 5.35, 0.32, 0.32, 0.5, 0, '#7a6a4c');
  wr(DECAL.tape, 1.7, 15.0, 0.3, 0.3, 0.45, 0.1, '#7a6a4c');
  nail(kit, lw(2.55, 11.6));
  nail(kit, lw(2.9, 15.6));
  nail(kit, rw(2.6, 14.6));
  nail(kit, rw(2.2, 20.2));
  // rubber scuffs low on the walls and on the partition's corner
  wl(DECAL.scuff, 0.34, 9.2, 0.7, 0.2, 0.75, 0.05, '#18181a');
  wl(DECAL.scuff, 0.22, 17.25, 0.5, 0.16, 0.7, -0.08, '#18181a');
  wr(DECAL.scuff, 0.3, 15.4, 0.6, 0.18, 0.7, 0.1, '#18181a');
  decal(kit, DECAL.scuff, onWall(1.9 - TILE_OFF - 0.0012, 0.55, 5.1, RN, 0.2), 0.5, 0.16, '#18181a', 0.7);
  // stools dragged in and out, and the bar stools
  const rnd = lcg(11);
  const arcs = (x: number, z: number) => decalFlat(kit, DECAL.arc, x + (rnd() - 0.5) * 0.08, 0.0165, z + (rnd() - 0.5) * 0.08, 0.6, 0.6, '#f2e6d0', 0.16 + rnd() * 0.16, rnd() * 6.3);
  for (const t of TABLE_T) for (const x of [LEFT_STOOL_X, RIGHT_STOOL_X]) for (const dz of [-0.3, 0.3]) arcs(x, t + dz);
  for (const [x, z] of BAR_STOOLS) arcs(x, z);
  for (const t of TABLE_T) for (const x of [LEFT_TABLE_X, RIGHT_TABLE_X]) decalFlat(kit, DECAL.arc, x, 0.0165, t, 0.5, 0.5, '#f2e6d0', 0.14, rnd() * 6.3);
  // a long scratch where something heavy was pulled to the back door, heel marks at the counter
  decalFlat(kit, DECAL.scuff, 3.4, 0.0165, 19.0, 1.6, 0.25, '#efe4d0', 0.7, 1.3);
  decalFlat(kit, DECAL.scuff, 3.0, 0.0165, 8.75, 0.8, 0.3, '#1a1a1c', 0.5, 0.2);
  decalFlat(kit, DECAL.scuff, 1.1, 0.0165, 4.6, 0.7, 0.22, '#1a1a1c', 0.45, 1.5);
  decalFlat(kit, DECAL.stain, 1.7, 0.0165, 14.9, 0.42, 0.3, '#2a1a0c', 0.6, 0.4);
  decalFlat(kit, DECAL.ring, 2.2, 0.0165, 11.6, 0.12, 0.12, '#2a1a0c', 0.7);
}

/** Licences and the hygiene card by the front door, the framed posters down the Erskine Rd wall. */
export function buildWallPrint(kit: RoomKit) {
  if (kit.lod > 1) return;
  const LN: P2 = [1, 0];
  const lw = (y: number, z: number, tilt = 0) => onWall(WT, y, z, LN, tilt);
  frame(kit, lw(1.72, 3.05), 0.21, 0.297, PAPER.licence1, PRINT_SIZE, { reg: KIT.blackGloss, bar: 0.014, depth: 0.014, tilt: -0.01 });
  frame(kit, lw(1.72, 3.36), 0.21, 0.297, PAPER.licence2, PRINT_SIZE, { reg: KIT.blackGloss, bar: 0.014, depth: 0.014, tilt: 0.018 });
  frame(kit, lw(1.69, 3.66), 0.19, 0.24, PAPER.grade, PRINT_SIZE, { reg: KIT.lightWood, bar: 0.016, depth: 0.014, tilt: 0.004 });
  [[9.6, 0], [12.9, 1], [16.4, 2], [19.2, 3]].forEach(([zz, k]) => frame(kit, lw(2.3, zz), 0.62, 0.86, PAPER.posters[k], PRINT_SIZE, { reg: KIT.darkWood, bar: 0.028, depth: 0.022, tilt: (k - 1.5) * 0.006 }));
}
