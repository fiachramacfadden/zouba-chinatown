// The ground floor of the Tong Ah Building (36 Keong Saik Rd, the 1939 wedge): one dining room that follows the
// building's own outline, tapering to the rounded nose, open to the five-foot way on both streets. Built from the
// ground-floor ring the wedge model reports (o.shape, world XZ): tiled floor and ceiling cut to the ring, the party
// wall dressed as the bar (timber counter, bottle shelves, the bartender), marble tables wherever the taper leaves
// room for a table and its chairs, pendant lamps, fans. Nothing is mapped or painted: it is seen from both streets.
import * as THREE from 'three';
import type { MatSpec } from '../../interiors/kit';
import { RoomBuilder } from './rb';
import { floorMaterial, floorSurface, FLOOR_REPEAT, roomDecals } from './roomTex';
import type { PersonSlot, RoomContent, RoomKind } from './types';
import { KM, CHAIR_SEAT, TABLE_TOP, condiments, fanHub, kopiChair, kopiCup, marbleTable, shadowBlob, tissuePack, toastPlate, wallClock, wallPrint } from './kopiProps';
import { bottleGeo, bottleCapGeo, bottleLabelGeo } from '../hawker/propGeo';

type P2 = [number, number];
const far = { wall: '#ebeae5', dado: '#ebeae5', floor: '#b9ab90', dadoH: 0 };

function inside(poly: P2[], x: number, z: number) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function edgeDist(poly: P2[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
    best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return best;
}

function build(b: RoomBuilder, o: Parameters<RoomKind['build']>[1], d: Parameters<RoomKind['build']>[2], rnd: () => number): RoomContent {
  const dc = roomDecals();
  const H = d.height;
  // the ring in room-local metres (x along the Keong Saik front from the room's left, z inward)
  const w = Math.hypot(o.p1[0] - o.p0[0], o.p1[1] - o.p0[1]);
  const ax = (o.p1[0] - o.p0[0]) / w, az = (o.p1[1] - o.p0[1]) / w;
  const poly: P2[] = (o.shape ?? []).map(([X, Z]) => [(X - o.p0[0]) * ax + (Z - o.p0[1]) * az, -((X - o.p0[0]) * o.nx + (Z - o.p0[1]) * o.nz)]);
  const people: PersonSlot[] = [];
  const fans: { x: number; y: number; z: number }[] = [];
  if (poly.length < 3) return { people, fans, light: { color: '#fff0d8', power: 0.8 }, far };
  let variant = 300;
  // floor and ceiling cut to the ring
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
  const flat = (y: number, up: boolean) => {
    const pos: number[] = [], nor: number[] = [];
    for (const t of tris) {
      const idx = up ? [t[0], t[2], t[1]] : [t[0], t[1], t[2]];
      for (const i of idx) {
        pos.push(poly[i][0], y, poly[i][1]);
        nor.push(0, up ? 1 : -1, 0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    // the winding depends on the ring's direction: make the face look the way its normal says
    const a = new THREE.Vector3(pos[0], pos[1], pos[2]), c1 = new THREE.Vector3(pos[3], pos[4], pos[5]), c2 = new THREE.Vector3(pos[6], pos[7], pos[8]);
    const n = c1.sub(a).cross(c2.sub(a));
    if (n.y > 0 !== up) for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  };
  b.add(floorMaterial('mosaic'), flat(0, true), null, { boxMap: FLOOR_REPEAT, ao: false, flat: floorSurface('mosaic').mean });
  b.add({ color: '#efeee8', roughness: 0.95 }, flat(H, false), null, { ao: false });
  // the party wall (ring edges from o.shapeWall round to the start): white plaster over a dark timber dado
  const wall: MatSpec = { color: '#ebeae5', roughness: 0.9 }, dado: MatSpec = { pbr: 'wood_dark', scale: 0.6, bright: 1.1, roughness: 0.55 };
  const from = o.shapeWall ?? poly.length;
  let barEdge: { a: P2; b: P2; L: number } | null = null;
  let cx = 0, cz = 0;
  for (const p of poly) { cx += p[0] / poly.length; cz += p[1] / poly.length; }
  for (let i = from; i <= poly.length; i++) {
    const a = poly[i - 1], c = poly[i % poly.length];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L < 0.05) continue;
    // facing: toward the room's middle
    let fx = -(c[1] - a[1]) / L, fz = (c[0] - a[0]) / L;
    if ((cx - a[0]) * fx + (cz - a[1]) * fz < 0) { fx = -fx; fz = -fz; }
    b.wall(dado, a[0] + fx * 0.004, a[1] + fz * 0.004, c[0] + fx * 0.004, c[1] + fz * 0.004, 0, 1.0, [fx, fz]);
    b.wall(wall, a[0] + fx * 0.004, a[1] + fz * 0.004, c[0] + fx * 0.004, c[1] + fz * 0.004, 1.0, H, [fx, fz]);
    if (!barEdge || L > barEdge.L) barEdge = { a, b: c, L };
  }
  // the bar along the longest stretch of party wall
  const taken: [number, number, number][] = []; // x, z, radius kept clear
  if (barEdge && barEdge.L > 2.4) {
    const { a, b: c, L } = barEdge;
    const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L;
    let fx = -uz, fz = ux;
    if ((cx - a[0]) * fx + (cz - a[1]) * fz < 0) { fx = -fx; fz = -fz; }
    const ry = Math.atan2(-uz, ux);
    const len = Math.min(L - 0.8, 4.2), mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
    const bx = mx + fx * 1.05, bz = mz + fz * 1.05;
    b.box({ pbr: 'wood_dark', scale: 0.6, roughness: 0.5 }, bx, 0, bz, len, 1.04, 0.5, ry);
    b.box({ pbr: 'marble', scale: 0.9, bright: 1.4, roughness: 0.25 }, bx + fx * 0.04, 1.04, bz + fz * 0.04, len + 0.06, 0.04, 0.62, ry, { boxMap: 0.9 });
    shadowBlob(b, dc, bx, bz, len + 0.5, 1.0, ry);
    // back bar: three shelves of bottles on the wall, each bottle its own colour and height
    const cols = ['#2f5d3a', '#5a2d16', '#c9a24a', '#1b1b1b', '#7a1a1a', '#d9d9d6', '#3a2a6a', '#b06a1c'];
    for (let k = 0; k < 3; k++) {
      const y = 1.25 + k * 0.38;
      b.box(KM.woodMid, mx + fx * 0.11, y, mz + fz * 0.11, len, 0.025, 0.2, ry);
      for (let t = -len / 2 + 0.1; t < len / 2 - 0.08; t += 0.085 + rnd() * 0.03) {
        if (rnd() < 0.12) continue;
        const m = b.at(mx + ux * t + fx * (0.09 + rnd() * 0.04), y + 0.025, mz + uz * t + fz * (0.09 + rnd() * 0.04), rnd() * 6, 0, 0, 1, 0.95 + rnd() * 0.45, 1);
        b.add({ color: cols[Math.floor(rnd() * cols.length)], roughness: 0.15 }, bottleGeo(), m, { detail: true });
        b.add({ color: ['#f4f1e6', '#d9b24a', '#c8141e'][Math.floor(rnd() * 3)], roughness: 0.5 }, bottleLabelGeo(), m, { detail: true });
        b.add({ color: '#1b1b1b', roughness: 0.4 }, bottleCapGeo(), m, { detail: true });
      }
    }
    for (let t = -len / 2 + 0.5; t < len / 2 - 0.3; t += 0.9) kopiCup(b, b.at(bx + ux * t + fx * 0.1, 1.08, bz + uz * t + fz * 0.1, rnd() * 6), rnd() < 0.4, true);
    wallClock(b, dc, mx + ux * (len / 2 + 0.3) + fx * 0.006, 2.3, mz + uz * (len / 2 + 0.3) + fz * 0.006, Math.atan2(fx, fz));
    wallPrint(b, dc.dishes, mx - ux * (len / 2 + 0.45) + fx * 0.006, 1.9, mz - uz * (len / 2 + 0.45) + fz * 0.006, 0.5, 0.78, Math.atan2(fx, fz), '#a3202e', '#f4ead2');
    // the bartender between wall and counter, facing the room
    people.push({ x: mx + fx * 0.52, z: mz + fz * 0.52, face: Math.atan2(fx, fz), role: 'staff', female: rnd() < 0.5, variant: variant++, must: true, talk: true, attire: { shirt: '#f2f2f2', apron: '#1b1b1b' }, name: 'Bartender', act: { kind: 'serve' } });
    taken.push([bx, bz, len / 2 + 0.9], [mx, mz, len / 2 + 0.6]);
  }
  // tables wherever a table and its chairs fit inside the ring
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of poly) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const tables: P2[] = [];
  for (let x = minX + 0.9; x < maxX - 0.6; x += 1.05)
    for (let z = minZ + 0.9; z < maxZ - 0.6; z += 1.05) {
      const jx = x + (rnd() - 0.5) * 0.25, jz = z + (rnd() - 0.5) * 0.25;
      if (!inside(poly, jx, jz) || edgeDist(poly, jx, jz) < 0.95) continue;
      if (taken.some(([tx, tz, r]) => Math.hypot(jx - tx, jz - tz) < r + 0.5)) continue;
      if (tables.some(([tx, tz]) => Math.hypot(jx - tx, jz - tz) < 2.05)) continue;
      tables.push([jx, jz]);
    }
  for (const [tx, tz] of tables) {
    marbleTable(b, dc, tx, tz, 0.42);
    const a0 = rnd() * Math.PI * 2;
    let seated = 0;
    for (let k = 0; k < 3; k++) {
      const a = a0 + (k * Math.PI * 2) / 3 + (rnd() - 0.5) * 0.3;
      const px = tx - Math.sin(a) * 0.76, pz = tz - Math.cos(a) * 0.76;
      if (!inside(poly, px, pz) || edgeDist(poly, px, pz) < 0.3) continue;
      const turn = (rnd() - 0.5) * 0.3;
      const shade = 0.82 + rnd() * 0.3;
      b.setTint(new THREE.Color(shade, shade, shade));
      kopiChair(b, dc, px, pz, a + turn);
      b.setTint(null);
      if (rnd() < 0.7) {
        people.push({ x: px, z: pz, face: a + turn * 0.6, role: 'diner', female: rnd() < 0.5, variant: variant++, seat: CHAIR_SEAT, act: { kind: 'table', x: tx, z: tz, top: TABLE_TOP, r: 0.42, style: Math.floor(rnd() * 3) } });
        seated++;
        const cxp = tx - Math.sin(a) * 0.24, czp = tz - Math.cos(a) * 0.24;
        kopiCup(b, b.at(cxp + Math.cos(a) * 0.09, TABLE_TOP, czp - Math.sin(a) * 0.09, rnd() * 6), rnd() < 0.4, true);
        if (rnd() < 0.5) toastPlate(b, dc, b.at(cxp - Math.cos(a) * 0.1, TABLE_TOP, czp + Math.sin(a) * 0.1, a + 0.3));
      }
    }
    condiments(b, b.at(tx, TABLE_TOP, tz, rnd() * 6));
    if (seated && rnd() < 0.7) tissuePack(b, b.at(tx - 0.1, TABLE_TOP, tz + 0.12, rnd() * 3));
    // a pendant over every table: cord, enamel shade, warm lamp
    b.rod(KM.blackSteel, [tx, H, tz], [tx, H - 0.75, tz], 0.004, 5); // drawn wherever its shade is
    b.lathe({ color: '#1f3b2c', roughness: 0.3, side: THREE.DoubleSide }, tx, H - 0.95, tz, [[0.19, 0], [0.16, 0.08], [0.06, 0.17], [0.03, 0.2]], 14);
    b.add(KM.warmLamp, new THREE.SphereGeometry(0.035, 8, 6), b.at(tx, H - 0.9, tz), { noFlat: true });
  }
  if (tables.length) fans.push(fanHub(b, cx, H, cz));
  return { people, fans, light: { color: '#fff0d8', power: 0.8 }, far };
}

export const wedgeRoom: RoomKind = { fronts: ['wedge'], maxDepth: 30, build, far: () => far };
