// Furniture of a traditional coffee shop, built as it is made: a laminate table top on a board with
// an edge band, a steel plate and column, a cast cross foot on levelling glides; a square timber stool
// with aprons, stretchers and rubber feet; a shop counter with a laminate front, a recessed kick
// plate, a stainless top with a rolled front edge. Tables and stools are instanced.
// Triangles (level 0 / 1 / 2): table 1 020 / 76 / 24; stool 868 / 84 / 12 (bar stool 964 / 108 / 12).
import * as THREE from 'three';
import type { AtlasBake, Reg } from './bake';
import { fl, sw } from './fixtures';
import { box, boxUp, cyl, lathe, M, merge, rbox, rboxUp, slab, tint, uvBySide, uvFront, uvSwatch, uvTop, type Geo, type RoomKit } from './geo';
import { KIT, SET_SIZE } from './kitAtlas';
import { fbm, hash2, lcg, vnoise2 } from './noise';

const S = SET_SIZE;
const grey = (v: number) => `rgb(${Math.round(v)},${Math.round(v)},${Math.round(v)})`;

// ------------------------------------------------------------------ painted regions
/** A white laminate table top that has been wiped ten thousand times: cup rings, scratches, a tired edge. */
export function paintTableTop(bk: AtlasBake, r: Reg, seed = 7) {
  bk.fill(r, '#efeee8', 0.3, 0);
  const rnd = lcg(seed);
  const rings: [number, number, number][] = [];
  for (let k = 0; k < 11; k++) rings.push([r.w * (0.15 + rnd() * 0.7), r.h * (0.08 + rnd() * 0.84), 19 + rnd() * 5]);
  bk.col(r, (c, w, h) => {
    // grime gathers at the edge the cloth misses and along the wall side
    for (const [x0, y0, x1, y1] of [[0, 0, w, 0], [0, h, w, h], [0, 0, 0, h], [w, 0, w, h]]) {
      const g = c.createLinearGradient(x0 === x1 ? (x0 ? w - 14 : 14) : 0, y0 === y1 ? (y0 ? h - 14 : 14) : 0, x0 === x1 ? x0 : 0, y0 === y1 ? y0 : 0);
      g.addColorStop(0, 'rgba(120,104,80,0)');
      g.addColorStop(1, 'rgba(120,104,80,0.3)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    // kopi rings: brown, broken, some doubled where the cup was set down twice
    for (const [x, y, rad] of rings) {
      for (let j = 0; j < 2; j++) {
        c.beginPath();
        c.arc(x + j * (rnd() - 0.5) * 6, y + j * (rnd() - 0.5) * 6, rad, rnd() * 6.3, rnd() * 6.3 + 3 + rnd() * 3);
        c.lineWidth = 1 + rnd() * 1.6;
        c.strokeStyle = `rgba(122,84,44,${0.06 + rnd() * 0.15})`;
        c.stroke();
      }
    }
    // drips and a faded soy stain
    for (let k = 0; k < 26; k++) {
      c.fillStyle = `rgba(96,62,30,${0.1 + rnd() * 0.25})`;
      c.beginPath();
      c.ellipse(rnd() * w, rnd() * h, 0.8 + rnd() * 2.6, 0.8 + rnd() * 2.2, rnd() * 3, 0, 7);
      c.fill();
    }
    const g = c.createRadialGradient(w * 0.62, h * 0.3, 2, w * 0.62, h * 0.3, 34);
    g.addColorStop(0, 'rgba(110,76,40,0.2)');
    g.addColorStop(0.8, 'rgba(110,76,40,0.12)');
    g.addColorStop(1, 'rgba(110,76,40,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // scratches: trays slid across, mostly along the short way
    for (let k = 0; k < 150; k++) {
      const x = rnd() * w, y = rnd() * h, a = (rnd() < 0.7 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.9, len = 10 + rnd() * 70;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.lineWidth = 0.5 + rnd() * 0.5;
      c.strokeStyle = rnd() < 0.7 ? `rgba(90,88,82,${0.08 + rnd() * 0.14})` : `rgba(255,255,255,${0.2 + rnd() * 0.3})`;
      c.stroke();
    }
  });
  bk.rgh(r, (c, w, h) => {
    // the cloth leaves broad streaks of film; rings are tacky; scratches scatter
    for (let k = 0; k < 20; k++) {
      c.beginPath();
      const y = rnd() * h;
      c.moveTo(-10, y);
      c.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 90, w * 0.7, y + (rnd() - 0.5) * 90, w + 10, y + (rnd() - 0.5) * 60);
      c.lineWidth = 14 + rnd() * 30;
      c.strokeStyle = rnd() < 0.5 ? `rgba(150,150,150,${0.1 + rnd() * 0.14})` : `rgba(30,30,30,${0.08 + rnd() * 0.12})`;
      c.stroke();
    }
    for (const [x, y, rad] of rings) {
      c.beginPath();
      c.arc(x, y, rad, 0, 7);
      c.lineWidth = 2.5;
      c.strokeStyle = 'rgba(190,190,190,0.5)';
      c.stroke();
    }
    for (let k = 0; k < 130; k++) {
      const x = rnd() * w, y = rnd() * h, a = (rnd() < 0.7 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.9, len = 10 + rnd() * 80;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.lineWidth = 0.7;
      c.strokeStyle = `rgba(215,215,215,${0.25 + rnd() * 0.4})`;
      c.stroke();
    }
  });
  bk.hgt(r, (c, w, h) => {
    for (let k = 0; k < 60; k++) {
      const x = rnd() * w, y = rnd() * h, a = (rnd() < 0.7 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.9, len = 10 + rnd() * 60;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.lineWidth = 0.6;
      c.strokeStyle = `rgba(90,90,90,${0.3 + rnd() * 0.4})`;
      c.stroke();
    }
  });
  bk.texel(r, (x, y, p, u, v) => {
    const s = hash2(x, y, seed), n = fbm(u, v * 2, 6, 3, seed, 0.5, false);
    const k = 1 + 0.02 * (s - 0.5) + 0.035 * (n - 0.5);
    p.r *= k; p.g *= k * 0.998; p.b *= k * 0.99;
    p.rough = Math.min(1, Math.max(0.05, p.rough + 0.1 * (n - 0.5) + 0.03 * (s - 0.5)));
    p.h += 0.05 * (s - 0.5);
  });
}

/** A stained timber stool seat: the stain worn through at the edges and corners, the middle polished by use. */
export function paintStoolSeat(bk: AtlasBake, r: Reg, seed = 3) {
  bk.fill(r, '#3c2820', 0.5, 0);
  const rnd = lcg(seed);
  bk.col(r, (c, w, h) => {
    // bare timber showing at the rim, more at the front corners
    for (let k = 0; k < 9; k++) {
      c.strokeStyle = `rgba(150,112,80,${0.07})`;
      c.lineWidth = 2 + k * 2.2;
      c.strokeRect(0, 0, w, h);
    }
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
      const g = c.createRadialGradient(x, y, 2, x, y, 26);
      g.addColorStop(0, 'rgba(160,122,88,0.5)');
      g.addColorStop(1, 'rgba(186,140,96,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    // a paler seat-shaped patch where the stain has thinned
    const g = c.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w * 0.48);
    g.addColorStop(0, 'rgba(120,84,60,0.22)');
    g.addColorStop(1, 'rgba(140,92,60,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) {
      c.beginPath();
      const x = rnd() * w, y = rnd() * h;
      c.moveTo(x, y);
      c.lineTo(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 14);
      c.lineWidth = 0.6;
      c.strokeStyle = rnd() < 0.5 ? 'rgba(200,160,120,0.25)' : 'rgba(20,10,6,0.3)';
      c.stroke();
    }
  });
  bk.rgh(r, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.5);
    g.addColorStop(0, 'rgba(50,50,50,0.75)');
    g.addColorStop(1, 'rgba(50,50,50,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(200,200,200,0.5)';
    c.lineWidth = 10;
    c.strokeRect(0, 0, w, h);
  });
  bk.texel(r, (x, y, p, u, v) => {
    const s = vnoise2(u * 3 + seed, y * 0.5, 4096, 4096, seed) * 0.6 + vnoise2(u * 8, y * 1.3, 4096, 4096, seed + 2) * 0.4;
    const pore = vnoise2(u * 30, y * 1.9, 4096, 4096, seed + 3);
    const k = 1 - 0.3 * Math.max(0, s - 0.45) - 0.1 * Math.max(0, pore - 0.7) + 0.1 * (fbm(u, v, 3, 2, seed, 0.5, false) - 0.5);
    p.r *= k; p.g *= k; p.b *= k;
    p.rough = Math.min(1, Math.max(0.08, p.rough + 0.14 * (s - 0.5) + 0.1 * Math.max(0, pore - 0.7)));
    p.h += 0.12 * (s - 0.5) - 0.3 * Math.max(0, pore - 0.72);
  });
}

/** One bay of a laminate counter front (1.2 m by 0.9 m): shoe scuffs low down, bag rubs at hip height, a chipped corner. */
export function paintCounterFront(bk: AtlasBake, r: Reg, seed = 5) {
  bk.fill(r, '#f0efe9', 0.3, 0);
  const rnd = lcg(seed);
  bk.col(r, (c, w, h) => {
    const g = c.createLinearGradient(0, h * 0.55, 0, h);
    g.addColorStop(0, 'rgba(90,80,66,0)');
    g.addColorStop(1, 'rgba(90,80,66,0.4)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 34; k++) {
      // shoe marks: short curved smears, thickest low down, never two alike
      const x = rnd() * w, y = h * (0.7 + rnd() * rnd() * 0.3), len = 5 + rnd() * rnd() * 34, a = (rnd() - 0.5) * 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 - 3 + rnd() * 6, x + Math.cos(a) * len, y + Math.sin(a) * len * 0.6);
      c.lineWidth = 0.4 + rnd() * rnd() * 1.8;
      c.strokeStyle = `rgba(30,28,28,${0.05 + rnd() * 0.16})`;
      c.stroke();
    }
    // hip height: a grey polish from bags and belts
    const g2 = c.createLinearGradient(0, h * 0.1, 0, h * 0.4);
    g2.addColorStop(0, 'rgba(110,106,98,0)');
    g2.addColorStop(0.5, 'rgba(110,106,98,0.16)');
    g2.addColorStop(1, 'rgba(110,106,98,0)');
    c.fillStyle = g2;
    c.fillRect(0, 0, w, h);
    // the joint between two sheets
    c.fillStyle = 'rgba(60,58,54,0.6)';
    c.fillRect(w - 1.2, 0, 1.2, h);
  });
  bk.hgt(r, (c, w, h) => { c.fillStyle = grey(70); c.fillRect(w - 1.5, 0, 1.5, h); });
  bk.rgh(r, (c, w, h) => {
    const g = c.createLinearGradient(0, h * 0.5, 0, h);
    g.addColorStop(0, 'rgba(200,200,200,0)');
    g.addColorStop(1, 'rgba(200,200,200,0.6)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  bk.texel(r, (x, y, p, u, v) => {
    const n = fbm(u, v, 8, 3, seed, 0.5, false);
    const k = 1 + 0.04 * (n - 0.5);
    p.r *= k; p.g *= k; p.b *= k;
    p.rough = Math.min(1, Math.max(0.05, p.rough + 0.12 * (n - 0.5)));
  });
}

/** A stainless counter top in use: the grain of the brushing, a haze of fine scratches where things are slid, dried water marks. */
export function paintSteelTop(bk: AtlasBake, r: Reg, seed = 9) {
  bk.fill(r, '#d2d5d6', 0.24, 1);
  const rnd = lcg(seed);
  bk.rgh(r, (c, w, h) => {
    for (let k = 0; k < 14; k++) {
      const x = rnd() * w, y = rnd() * h, rad = 14 + rnd() * 34;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(190,190,190,0.45)');
      g.addColorStop(1, 'rgba(190,190,190,0)');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, 2 * rad, 2 * rad);
    }
    for (let k = 0; k < 14; k++) {
      c.beginPath();
      c.arc(rnd() * w, rnd() * h, 5 + rnd() * 9, 0, 7);
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(225,225,225,0.5)';
      c.stroke();
    }
  });
  bk.col(r, (c, w, h) => {
    for (let k = 0; k < 14; k++) {
      c.beginPath();
      c.arc(rnd() * w, rnd() * h, 5 + rnd() * 9, 0, 7);
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(235,235,230,0.2)';
      c.stroke();
    }
  });
  bk.texel(r, (x, y, p, u, v) => {
    const s = vnoise2(u * 2 + seed, y * 1.1, 4096, 4096, seed) * 0.6 + hash2(x >> 2, y, seed) * 0.4;
    const k = 1 + 0.1 * (s - 0.5);
    p.r *= k; p.g *= k; p.b *= k;
    p.rough = Math.min(1, Math.max(0.12, p.rough + 0.2 * (s - 0.5) + 0.1 * (fbm(u, v, 5, 3, seed, 0.5, false) - 0.5)));
    p.h += 0.1 * (s - 0.5);
  });
}

// ------------------------------------------------------------------ table
export interface TableOpts {
  /** top, across x and along z, and the height of its upper face */
  w: number;
  d: number;
  h: number;
  /** region of the object atlas with the top's surface (paintTableTop) */
  top: Reg;
}
function tableGeo(lod: number, o: TableOpts): Geo {
  const T = 0.028, y0 = o.h - T;
  const edge = '#e9e5d6';
  if (lod >= 2) return merge([tint(uvTop(boxUp(o.w, T, o.d).translate(0, y0, 0), o.top, S, -o.w / 2, o.w / 2, -o.d / 2, o.d / 2), '#ffffff'), tint(fl(boxUp(0.05, y0, 0.05), KIT.chrome), '#ffffff')]);
  const topUv = (g: Geo) => uvTop(g, o.top, S, -o.w / 2, o.w / 2, -o.d / 2, o.d / 2);
  if (lod === 1) {
    const t = uvBySide(boxUp(o.w, T, o.d).translate(0, y0, 0), topUv, (g) => fl(g, KIT.laminate));
    return merge([tint(t, '#ffffff'), tint(fl(cyl(0.03, y0, 6), KIT.chrome), '#ffffff'), ...[0, 1].map((k) => tint(fl(boxUp(0.6, 0.03, 0.06).rotateY(Math.PI / 4 + (k * Math.PI) / 2), KIT.chrome), '#ffffff'))]);
  }
  const parts: Geo[] = [];
  // the top: laminate on board, a band on the edge a shade yellower than the face, the raw board underneath
  const top = slab(o.w, o.d, T, 0.012, 0.002, 5).translate(0, y0, 0);
  uvBySide(top, topUv, (g) => sw(g, KIT.laminate, 'x'), (g) => sw(g, KIT.cardboard, 'z'));
  const nor = top.getAttribute('normal');
  parts.push(tint(top, '#ffffff', (_x, _y, _z, _nx, ny) => (ny < -0.75 ? 0.55 : ny > 0.75 ? 1 : 0.93)));
  void nor;
  void edge;
  // steel plate under the top with four screws, a collar, the column
  parts.push(tint(sw(boxUp(0.26, 0.004, 0.26).translate(0, y0 - 0.004, 0), KIT.steel, 'x'), '#9a9c9c'));
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(tint(fl(cyl(0.005, 0.003, 6).translate(x * 0.105, y0 - 0.007, z * 0.105), KIT.galv), '#8a8c8c'));
  parts.push(tint(fl(lathe([[0.03, 0.05], [0.03, y0 - 0.03], [0.045, y0 - 0.02], [0.045, y0 - 0.004]], 18, [1, 2]), KIT.chrome), '#ffffff', (_x, y) => 0.75 + 0.25 * Math.min(1, (y0 - y) / 0.25)));
  // cast cross foot: four arms falling from a hub to the glides
  for (let k = 0; k < 4; k++) {
    const arm = rbox(0.3, 0.03, 0.055, 0.012, 3).translate(0.16, 0, 0);
    // taper the arm in height toward its end
    const pos = arm.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, 0.032 + (pos.getY(i) + 0.015) * (1 - 0.45 * (pos.getX(i) / 0.31)));
    arm.computeVertexNormals();
    parts.push(tint(fl(arm, KIT.chrome).rotateY(Math.PI / 4 + (k * Math.PI) / 2), '#f4f4f4'));
    const a = Math.PI / 4 + (k * Math.PI) / 2, gx = Math.cos(a) * 0.285, gz = -Math.sin(a) * 0.285;
    // levelling glide: a threaded stud into the arm, a plastic foot on the floor
    parts.push(tint(fl(cyl(0.004, 0.022, 6).translate(gx, 0.008, gz), KIT.galv), '#aaaaaa'));
    parts.push(tint(fl(lathe([[0.0005, 0], [0.016, 0], [0.018, 0.003], [0.018, 0.009], [0.012, 0.012], [0.0005, 0.012]], 12, [1, 3]).translate(gx, 0, gz), KIT.rubber), '#ffffff'));
  }
  parts.push(tint(fl(lathe([[0.05, 0.03], [0.05, 0.05], [0.042, 0.062], [0.031, 0.066]], 18, [1]), KIT.chrome), '#f4f4f4'));
  return merge(parts);
}
/** A pedestal table standing at `m` (origin on the floor under its middle). Instanced per size. */
export function pedestalTable(kit: RoomKit, m: THREE.Matrix4, o: TableOpts, colour?: THREE.ColorRepresentation) {
  kit.inst(`table:${o.w}:${o.d}:${o.h}:${o.top.x}`, 'set', () => tableGeo(kit.lod, o), m, colour);
}
/** The folded card someone pushed under a glide to stop the wobble (place it at the glide). */
export function wobbleShim(kit: RoomKit, x: number, z: number, ry = 0.3) {
  if (kit.lod) return;
  kit.add('set', merge([fl(boxUp(0.05, 0.0025, 0.035), KIT.cardboard), fl(boxUp(0.048, 0.002, 0.033).translate(0.002, 0.0025, 0.001), KIT.cardboard)]), M(x, 0.0155, z, ry));
}

// ------------------------------------------------------------------ stool
function stoolGeo(lod: number, seatH: number, seat: Reg): Geo {
  const top = 0.32, T = 0.03, leg = 0.034, y0 = seatH - T;
  if (lod >= 2) return tint(fl(boxUp(top * 0.9, seatH, top * 0.9), KIT.darkWood), '#8a6a58');
  const seatUv = (g: Geo) => uvTop(g, seat, S, -top / 2, top / 2, -top / 2, top / 2);
  const wood = (g: Geo, axis: 'x' | 'y' | 'z') => sw(g, KIT.darkWood, axis);
  const parts: Geo[] = [];
  const under = (_x: number, y: number, _z: number, _nx: number, ny: number) => (ny < -0.7 ? 0.45 : 0.62 + 0.38 * Math.min(1, Math.max(0, y / (seatH * 0.8))));
  if (lod === 1) {
    parts.push(tint(uvBySide(boxUp(top, T, top).translate(0, y0, 0), seatUv, (g) => wood(g, 'x')), '#ffffff'));
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(tint(wood(boxUp(leg, y0, leg).translate(sx * 0.125, 0, sz * 0.125), 'y'), '#ffffff', under));
    return merge(parts);
  }
  const s = slab(top, top, T, 0.02, 0.005, 4).translate(0, y0, 0);
  parts.push(tint(uvBySide(s, seatUv, (g) => wood(g, 'x')), '#ffffff', (_x, _y, _z, _nx, ny) => (ny < -0.7 ? 0.4 : 1)));
  // four legs, splayed a little, with an eased arris and a rubber foot
  const splay = 0.022;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const g = rboxUp(leg, y0, leg, 0.004, 2);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const k = 1 - pos.getY(i) / y0;
      pos.setXYZ(i, pos.getX(i) + sx * (0.118 + splay * k), pos.getY(i), pos.getZ(i) + sz * (0.118 + splay * k));
    }
    parts.push(tint(wood(g, 'y'), '#ffffff', under));
    parts.push(tint(fl(cyl(0.016, 0.006, 10).translate(sx * (0.118 + splay), 0, sz * (0.118 + splay)), KIT.rubber), '#ffffff'));
  }
  // aprons under the seat, stretchers lower down (two rings on a bar stool)
  const rail = (y: number, hgt: number, th: number, inset: number) => {
    const k = 1 - y / y0, half = 0.118 + splay * k;
    for (let q = 0; q < 4; q++) {
      const g = rbox(half * 2 - leg + 0.004, hgt, th, 0.003, 2).translate(0, y, half - inset);
      parts.push(tint(wood(g, 'x').rotateY((q * Math.PI) / 2), '#ffffff', under));
    }
  };
  rail(y0 - 0.032, 0.05, 0.018, 0.004);
  rail(seatH > 0.6 ? 0.2 : 0.15, 0.026, 0.018, 0);
  if (seatH > 0.6) rail(0.46, 0.026, 0.018, 0);
  return merge(parts);
}
/** A backless square timber stool at `m` (origin on the floor). `seatH` 0.46 for a table, 0.76 for a bar. Instanced. */
export function timberStool(kit: RoomKit, m: THREE.Matrix4, seatH: number, seat: Reg, colour?: THREE.ColorRepresentation) {
  kit.inst(`stool:${seatH}`, 'set', () => stoolGeo(kit.lod, seatH, seat), m, colour);
}

// ------------------------------------------------------------------ counter
export interface CounterOpts {
  /** footprint */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** which faces the customers see: '+z', '-z', '+x', '-x' */
  fronts: string[];
  h?: number;
  front: Reg;
  top: Reg;
  /** colour of the inlaid band (omit for none) */
  band?: Reg;
  /** floor level */
  y?: number;
}
/**
 * A shop counter: laminate fronts in 1.2 m bays on the customer sides, a recessed dark kick plate, an
 * inlaid band, a stainless top that overhangs the fronts with a rolled edge; the staff side is open
 * shelving in steel. Level 2 is one box.
 */
export function counter(kit: RoomKit, o: CounterOpts) {
  const h = o.h ?? 1.0, y = o.y ?? 0.015, w = o.x1 - o.x0, d = o.z1 - o.z0, cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2;
  const KICK = 0.1, TOP = 0.04, OV = 0.03;
  if (kit.lod >= 2) {
    kit.add('set', fl(boxUp(w, h, d), KIT.laminate), M(cx, y, cz));
    return;
  }
  const near = kit.lod === 0;
  const face = (side: string) => {
    const along = side.endsWith('z') ? w : d, sign = side[0] === '+' ? 1 : -1;
    const m = side.endsWith('z') ? M(cx, y, sign > 0 ? o.z1 : o.z0, sign > 0 ? 0 : Math.PI) : M(sign > 0 ? o.x1 : o.x0, y, cz, sign > 0 ? Math.PI / 2 : -Math.PI / 2);
    const isFront = o.fronts.includes(side);
    if (!isFront) {
      // staff side: a steel carcass with a shelf; what stands on it comes from the room
      kit.add('set', sw(boxUp(along, h - TOP, 0.02).translate(0, 0, -0.01), KIT.steel, 'x'), m, '#8f9292');
      return;
    }
    // laminate in bays, each a fresh piece of the painted front
    const bays = Math.max(1, Math.round(along / 1.2));
    for (let k = 0; k < bays; k++) {
      const bw = along / bays, bx = -along / 2 + (k + 0.5) * bw;
      const g = uvFront(boxUp(bw, h - TOP - KICK, 0.018).translate(0, KICK, -0.009), o.front, S, k % 2 ? bw / 2 : -bw / 2, k % 2 ? -bw / 2 : bw / 2, KICK, h - TOP);
      kit.add('set', g, m.clone().multiply(M(bx, 0, 0)));
    }
    // kick plate set back, dark, scuffed; a line of shade under the overhanging laminate
    kit.add('set', sw(boxUp(along - 0.02, KICK, 0.01).translate(0, 0, -0.055), KIT.rubber, 'x'), m, '#6a6a6a');
    if (o.band) kit.add('set', sw(rbox(along, 0.075, 0.008, 0.002, 1).translate(0, 0.76, 0.003), o.band, 'x'), m);
  };
  for (const s of ['+z', '-z', '+x', '-x']) face(s);
  // stainless top: overhangs the customer sides, rolled front edge
  const ox0 = o.fronts.includes('-x') ? OV : 0, ox1 = o.fronts.includes('+x') ? OV : 0, oz0 = o.fronts.includes('-z') ? OV : 0, oz1 = o.fronts.includes('+z') ? OV : 0;
  const tw = w + ox0 + ox1, td = d + oz0 + oz1;
  const top = near ? slab(tw, td, TOP, 0.012, 0.008, 3) : boxUp(tw, TOP, td);
  uvBySide(top, (g) => uvSwatch(g, o.top, S, 520, 'x'), (g) => sw(g, KIT.steel, 'x'));
  kit.add('set', top, M(cx + (ox1 - ox0) / 2, y + h - TOP, cz + (oz1 - oz0) / 2));
  // carcass core so nothing shows through, and a floor shadow along the kick
  kit.add('set', fl(boxUp(w - 0.05, h - TOP - 0.01, d - 0.05), KIT.rubber), M(cx, y, cz), '#3a3a3a');
}
export { box };
