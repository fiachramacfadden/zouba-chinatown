import type { Bufs, HeroLight } from './build';
import { Buf, M, type Prof, type RGB, type V3, cyma, hash, mixc, mulc, paint, quarter, wallFace } from './geo';
import { FLOOR_TILE } from './materials';
import { shutterLeaf } from './joinery';
import { partySides } from './upper';
import type { HeroLod, HeroUnit } from './types';
import type { JoineryOut } from './joinery';

// Ground storey: the five-foot way (piers, bressummer, joisted ceiling, tiled floor, granite step, the
// covered drain at the kerb), the shopfront (folding timber doors stacked at the jambs, roller shutter
// rolled up in its box with guide rails) and the shop itself as a real room with its stock, lit by its
// own tubes. The rooms behind the upper windows are built here too.

/** flat rectangle cut into n x m cells: p00 + s * du + t * dv, counter-clockwise seen from outside */
export function grid(b: Buf, o: V3, du: V3, dv: V3, n: number, m: number, uv?: (s: number, t: number) => [number, number]) {
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const P = (s: number, t: number): V3 => [o[0] + du[0] * s + dv[0] * t, o[1] + du[1] * s + dv[1] * t, o[2] + du[2] * s + dv[2] * t];
      const s0 = i / n, s1 = (i + 1) / n, t0 = j / m, t1 = (j + 1) / m;
      b.quad(P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1), uv && [uv(s0, t0), uv(s1, t0), uv(s1, t1), uv(s0, t1)]);
    }
}

/** a box whose faces are cut into cells (for surfaces lit per vertex) */
function gbox(b: Buf, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, cell: number, skip = '') {
  const n = (a: number) => Math.max(1, Math.round(Math.abs(a) / cell));
  const s = (f: string) => !skip.includes(f);
  if (s('z+')) grid(b, [x0, y0, z1], [x1 - x0, 0, 0], [0, y1 - y0, 0], n(x1 - x0), n(y1 - y0));
  if (s('z-')) grid(b, [x1, y0, z0], [x0 - x1, 0, 0], [0, y1 - y0, 0], n(x1 - x0), n(y1 - y0));
  if (s('x+')) grid(b, [x1, y0, z1], [0, 0, z0 - z1], [0, y1 - y0, 0], n(z1 - z0), n(y1 - y0));
  if (s('x-')) grid(b, [x0, y0, z0], [0, 0, z1 - z0], [0, y1 - y0, 0], n(z1 - z0), n(y1 - y0));
  if (s('y+')) grid(b, [x0, y1, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], n(x1 - x0), n(z1 - z0));
  if (s('y-')) grid(b, [x0, y0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], n(x1 - x0), n(z1 - z0));
}

const PIER_BASE: Prof = [[0, 0], [0.035, 0], [0.035, 0.24], ...quarter(0.035, 0.24, 0.012, 0.28, true, 3), [0, 0.3]];
const PIER_CAP: Prof = [[0, 0], [0.012, 0], [0.012, 0.03], ...cyma(0.012, 0.03, 0.045, 0.1, true, 3), [0.055, 0.1], [0.055, 0.16], [0.03, 0.18], [0, 0.18]];

/** square pier with base and cap mouldings on all four faces; (cx, cz) is its centre */
function pier(b: Buf, cx: number, cz: number, half: number, y0: number, y1: number, lod: HeroLod) {
  const cell = lod === 0 ? 0.12 : 0.4;
  gbox(b, cx - half, y0, cz - half, cx + half, y1, cz + half, cell, 'y-y+');
  if (lod >= 3) return;
  for (let k = 0; k < 4; k++) {
    b.push(M.T(cx, 0, cz).multiply(M.RY((k * Math.PI) / 2)));
    b.mould(PIER_BASE, -half, half, y0, half, { retL: true, retR: true, seg: 9 });
    b.mould(PIER_CAP, -half, half, y1 - 0.34, half, { retL: true, retR: true, seg: 9 });
    b.pop();
  }
}

export function buildGround(B: Bufs, u: HeroUnit, lod: HeroLod, lights: HeroLight[]) {
  const hw = u.width / 2, f = u.ffw;
  const y0 = f.floor, yb = f.floor + 2.75, y1 = u.storeys[0].y0;
  const pl = B.plaster, tb = B.timber, mt = B.metal;
  const wall = paint(u.paint.pier ?? u.paint.wall), trim = paint(u.paint.trim);
  const pcz = f.pierOut - f.pier / 2;
  const zs = -f.depth; // shopfront plane

  // ---- piers on the party lines
  pl.c = wall;
  pl.w = [0, 0.14, 0, 0.1]; // hands, bags and bicycles: the piers and the walkway's walls are never clean
  for (const sx of partySides(u)) pier(pl, sx * hw, pcz, f.pier / 2, y0 - 0.02, yb, lod);
  // ---- bressummer: soffit and back face (its front is the foot of the upper wall)
  pl.c = wall;
  const bz = pcz - f.pier / 2 + 0.06;
  grid(pl, [-hw, yb, bz], [u.width, 0, 0], [0, 0, -bz], lod === 0 ? 24 : 6, 2);
  grid(pl, [hw, yb, bz], [-u.width, 0, 0], [0, y1 - yb - 0.05, 0], lod === 0 ? 24 : 6, 2);
  // ---- party walls of the walkway: a lintel over the passage to the neighbour, a nib at the shopfront
  for (const sx of partySides(u)) {
    const x = sx * (hw - 0.115), xo = sx * (hw + 0.115);
    const xa = Math.min(x, xo), xb = Math.max(x, xo);
    pl.c = wall;
    gbox(pl, xa, 2.55, zs, xb, y1 - 0.05, bz, lod === 0 ? 0.15 : 0.5, 'y+');
    gbox(pl, xa, y0, zs, xb, 2.55, zs + 0.16, lod === 0 ? 0.15 : 0.5, 'y+y-z-');
  }

  // ---- ceiling: floor boards of the first storey on joists spanning party wall to party wall
  tb.c = paint('#4b3a2f');
  tb.w = [0, 0.15, 0, -0.3];
  grid(tb, [-hw + 0.115, y1 - 0.06, bz], [u.width - 0.23, 0, 0], [0, 0, zs - bz], lod === 0 ? 16 : 4, lod === 0 ? 8 : 2, (s, t) => [t * 1.6, s * (u.width - 0.23)]);
  if (lod <= 1) {
    tb.c = paint('#5a4637');
    for (let z = bz - 0.25; z > zs + 0.1; z -= 0.42) tb.bar(-hw + 0.115, y1 - 0.26, z - 0.038, hw - 0.115, y1 - 0.06, z + 0.038, 'x', 0.006, false);
    // boards: shadow gaps every 150 mm are in the timber normal; add the trimmer beam at the shopfront
    tb.bar(-hw + 0.115, y1 - 0.3, zs + 0.02, hw - 0.115, y1 - 0.06, zs + 0.14, 'x', 0.006, false);
  }
  tb.w = [0, 0, 0, 0];

  // ---- floor: cement tiles, a border course, the granite step
  const fl = B.floor;
  fl.c = [1, 1, 1];
  const fx0 = -hw + 0.23, fx1 = hw - 0.23, fz1 = pcz - f.pier / 2 + 0.0;
  // tiles are laid from the middle of the shop door so cut tiles fall equally at both piers
  const cells = lod === 0 ? 0.2 : 0.6;
  grid(fl, [fx0, y0, fz1], [fx1 - fx0, 0, 0], [0, 0, zs - fz1], Math.round((fx1 - fx0) / cells), Math.round((fz1 - zs) / cells), (s, t) => [fx0 + (fx1 - fx0) * s + FLOOR_TILE / 2, -(fz1 + (zs - fz1) * t)]);
  // passages through to the neighbours' walkways
  for (const sx of [-1, 1]) {
    const xa = sx > 0 ? fx1 : -hw - 0.115, xb = sx > 0 ? hw + 0.115 : fx0;
    grid(fl, [xa, y0, fz1], [xb - xa, 0, 0], [0, 0, zs + 0.16 - fz1], 2, 6, (s, t) => [xa + (xb - xa) * s + FLOOR_TILE / 2, -(fz1 + (zs + 0.16 - fz1) * t)]);
  }
  // granite edge slab and step riser (cement-grey through the plaster shader, old and stained)
  const granite = paint('#b3b0a8');
  pl.c = granite;
  pl.w = [0.08, -0.2, 0, 0.3];
  const ez = f.pierOut + 0.3;
  gbox(pl, -hw - 0.115, 0, fz1, hw + 0.115, y0, ez, lod === 0 ? 0.15 : 0.6, 'y-z-');
  // joints of the granite slabs, 0.9 m long
  if (lod <= 1) {
    pl.c = mulc(granite, 0.45);
    for (let x = -hw + 0.3; x < hw; x += 0.92) pl.box(x - 0.004, y0 - 0.003, fz1, x + 0.004, y0 + 0.0015, ez + 0.0015, 'y-z-x-x+');
  }
  // ---- the drain at the kerb: precast covers with lifting slots, one length of galvanised grating
  const dz0 = ez, dz1 = ez + 0.55;
  pl.c = paint('#a29f97');
  pl.w = [0.1, -0.12, 0.05, 0.3];
  const slab = 0.6;
  let i = 0;
  for (let x = -hw - 0.115; x < hw + 0.1; x += slab, i++) {
    const xa = x + 0.006, xb = Math.min(hw + 0.115, x + slab) - 0.006;
    if (i === 5) {
      // grating: bearing bars and cross rods
      mt.c = paint('#7c7f80');
      mt.w = [0.2, 0.3, 0, 0.6];
      mt.box(xa, -0.03, dz0 + 0.01, xb, 0.008, dz0 + 0.035);
      mt.box(xa, -0.03, dz1 - 0.035, xb, 0.008, dz1 - 0.01);
      for (let z = dz0 + 0.05; z < dz1 - 0.04; z += lod === 0 ? 0.03 : 0.09) mt.box(xa, -0.02, z, xb, 0.006, z + 0.006, 'y-');
      for (let xx = xa + 0.05; xx < xb; xx += 0.1) mt.box(xx, -0.012, dz0 + 0.02, xx + 0.006, 0.002, dz1 - 0.02, 'y-');
      mt.w = [0, 0, 0, 0];
      // the channel under it
      B.interior.c = [0.02, 0.022, 0.02];
      B.interior.quad([xa, -0.3, dz1], [xb, -0.3, dz1], [xb, -0.3, dz0], [xa, -0.3, dz0]);
      // and its walls up to the grating (a channel bottom is not a sheet hung under the slabs)
      B.interior.quad([xa, -0.3, dz0], [xb, -0.3, dz0], [xb, 0, dz0], [xa, 0, dz0]);
      B.interior.quad([xb, -0.3, dz1], [xa, -0.3, dz1], [xa, 0, dz1], [xb, 0, dz1]);
      B.interior.quad([xa, -0.3, dz1], [xa, -0.3, dz0], [xa, 0, dz0], [xa, 0, dz1]);
      B.interior.quad([xb, -0.3, dz0], [xb, -0.3, dz1], [xb, 0, dz1], [xb, 0, dz0]);
      continue;
    }
    const dy = (hash(i * 5.3 + u.seed) - 0.5) * 0.008;
    gbox(pl, xa, -0.04, dz0 + 0.005, xb, 0.012 + dy, dz1 - 0.005, lod === 0 ? 0.15 : 0.6, 'y-');
    if (lod === 0) {
      // lifting slots
      B.interior.c = [0.015, 0.015, 0.015];
      for (const zz of [dz0 + 0.13, dz1 - 0.13]) B.interior.box((xa + xb) / 2 - 0.05, 0.0125 + dy, zz - 0.012, (xa + xb) / 2 + 0.05, 0.0135 + dy, zz + 0.012, 'y-');
    }
  }
  pl.w = [0, 0, 0, 0];

  // ---- shopfront wall with its opening, piers of the shop, head beam
  const sf = u.shopfront, ow = sf.openW / 2;
  pl.c = wall;
  wallFace(pl, -hw + 0.115, hw - 0.115, y0, y1 - 0.06, zs, [{ x0: -ow, x1: ow, y0, y1: y0 + sf.headH, depth: 0.24, noSill: true }], lod === 0 ? 0.1 : 0.3, 0.24);
  // timber head and jamb linings of the opening
  const joinery = paint(u.paint.joinery), panel = mulc(paint(u.paint.joinery), 0.82);
  tb.c = joinery;
  tb.bar(-ow, y0 + sf.headH - 0.09, zs - 0.24, ow, y0 + sf.headH, zs + 0.012, 'x', 0.005, false);
  for (const sx of [-1, 1]) tb.bar(Math.min(sx * ow, sx * (ow - 0.07)), y0, zs - 0.24, Math.max(sx * ow, sx * (ow - 0.07)), y0 + sf.headH - 0.09, zs + 0.012, 'y', 0.005, false);
  // threshold: a granite sill, worn hollow in the middle
  pl.c = granite;
  pl.w = [0.05, -0.1, 0, 0.4];
  gbox(pl, -ow, y0 - 0.01, zs - 0.24, ow, y0 + 0.035, zs + 0.03, 0.2, 'y-');
  pl.w = [0, 0, 0, 0];
  // timber ventilation grilles over the head, either side of the signboard
  if (lod <= 1) {
    for (const sx of [-1, 1]) {
      const gx = sx * (ow - 0.42), gw = 0.62, gh = 0.38, gy = y0 + sf.headH + 0.2;
      tb.c = joinery;
      tb.box(gx - gw / 2, gy, zs, gx + gw / 2, gy + gh, zs + 0.03, 'z-');
      tb.c = panel;
      for (let k = 0; k < 9; k++) {
        const xx = gx - gw / 2 + 0.04 + (k / 8) * (gw - 0.1);
        tb.push(M.T(xx, gy + 0.04, zs + 0.03));
        tb.lathe([[0.011, 0], [0.008, 0.06], [0.012, 0.15], [0.008, 0.24], [0.011, 0.3]], 6);
        tb.pop();
      }
      B.interior.c = [0.03, 0.028, 0.025];
      B.interior.quad([gx - gw / 2 + 0.03, gy + 0.03, zs + 0.031], [gx + gw / 2 - 0.03, gy + 0.03, zs + 0.031], [gx + gw / 2 - 0.03, gy + gh - 0.03, zs + 0.031], [gx - gw / 2 + 0.03, gy + gh - 0.03, zs + 0.031]);
    }
  }

  // ---- folding timber doors: three leaves a side, concertinaed back against the jambs
  if (sf.kind === 'folding-timber' && lod <= 2) {
    const lw = sf.openW / 6 - 0.004, lh = sf.headH - 0.1 - 0.04;
    const spec = { parts: [{ kind: 'p' as const, h: 0.75 }, { kind: 'p' as const, h: 0.75 }, { kind: 'l' as const, h: 0.42 }], stile: 0.075, rail: 0.085, thick: 0.04, pitch: 0.05 };
    for (const sx of [-1, 1]) {
      let hx = sx * (ow - 0.075), hz = zs - 0.05;
      let ang = sx > 0 ? Math.PI - 1.42 : 1.42;
      for (let k = 0; k < 3; k++) {
        const m = M.T(hx, y0 + 0.04, hz).multiply(M.RY(ang));
        tb.push(m);
        shutterLeaf(tb, lw, lh, spec, joinery, panel, lod, u.seed + 900 + k + (sx > 0 ? 10 : 0), false);
        tb.pop();
        // next hinge is at this leaf's free edge; the fold reverses
        hx += Math.cos(ang) * lw;
        hz += -Math.sin(ang) * lw;
        ang = sx > 0 ? (k % 2 === 0 ? Math.PI + 1.42 : Math.PI - 1.42) : k % 2 === 0 ? -1.42 : 1.42;
      }
    }
  }
  // ---- roller shutter: box under the head inside, guide rails, the curtain rolled up to its last slats
  if (lod <= 2) {
    mt.c = paint('#b9bcbd');
    mt.w = [0.1, 0.1, 0, 0.4];
    const bz0 = zs - 0.62, bz1 = zs - 0.3, by0 = y0 + sf.headH - 0.02, by1 = y0 + sf.headH + 0.3;
    mt.box(-ow - 0.05, by0, bz0, ow + 0.05, by1, bz1);
    for (const sx of [-1, 1]) mt.box(sx * ow - 0.03, y0 + 0.035, zs - 0.5, sx * ow + 0.03, by0, zs - 0.42);
    if (lod <= 1) {
      // slats: curved laths 75 mm, a bottom rail with a rubber seal
      mt.c = paint('#a9adae');
      for (let k = 0; k < 3; k++) {
        const ya = by0 - 0.075 * (k + 1);
        mt.push(M.T(-ow + 0.03, ya + 0.0375, zs - 0.46).multiply(M.RZ(-Math.PI / 2)).multiply(M.RY(Math.PI / 2)));
        mt.lathe([[0.05, 0], [0.05, sf.openW - 0.06]], 5, 1.5, -0.75);
        mt.pop();
      }
      mt.c = paint('#6c6f70');
      mt.box(-ow + 0.03, by0 - 0.29, zs - 0.475, ow - 0.03, by0 - 0.225, zs - 0.445);
    }
    mt.w = [0, 0, 0, 0];
  }

  // ---- the shop: a room 7 m deep, with what a tea merchant keeps
  buildShop(B, u, lod, lights);
}

function litInterior(b: Buf, from: number, lamps: V3[], door: { z: number; x0: number; x1: number; y1: number } | null, k = 1) {
  for (let i = from; i < b.pos.length / 3; i++) {
    const px = b.pos[i * 3], py = b.pos[i * 3 + 1], pz = b.pos[i * 3 + 2];
    const nx = b.nor[i * 3], ny = b.nor[i * 3 + 1], nz = b.nor[i * 3 + 2];
    let lamp = 0.04;
    for (const l of lamps) {
      const dx = l[0] - px, dy = l[1] - py, dz = l[2] - pz, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
      const cos = Math.max(0, (dx * nx + dy * ny + dz * nz) / d);
      lamp += (0.55 * (0.25 + 0.75 * cos)) / (0.35 + d2);
    }
    let day = 0;
    if (door) {
      const dx = Math.max(door.x0 - px, 0, px - door.x1), dz = door.z - pz, dy = Math.max(0, py - door.y1);
      const d = Math.hypot(dx, dz, dy);
      const cos = Math.max(0.15, nz * 0.85 + ny * 0.25);
      day = (0.5 * cos) / (0.6 + d * d * 0.35);
    }
    b.aw[i * 4] = Math.min(1.5, lamp * k);
    b.aw[i * 4 + 1] = day * k;
  }
}

function buildShop(B: Bufs, u: HeroUnit, lod: HeroLod, lights: HeroLight[]) {
  const it = B.interior;
  const hw = u.width / 2 - 0.115, y0 = u.ffw.floor + 0.02, y1 = u.storeys[0].y0 - 0.12;
  const zf = -u.ffw.depth - 0.24, zb = zf - 7.2;
  const from = it.pos.length / 3;
  const lamps: V3[] = [[0, y1 - 0.14, zf - 1.3], [0, y1 - 0.14, zf - 3.6], [0, y1 - 0.14, zf - 5.9]];
  if (lod >= 3) {
    it.c = paint('#3b3228');
    it.quad([-hw, y0, zf], [hw, y0, zf], [hw, y1, zf], [-hw, y1, zf]);
    litInterior(it, from, lamps, null, 0.6);
    return;
  }
  const cell = lod === 0 ? 0.4 : 0.9;
  // shell: terrazzo floor, lime-washed walls with a painted dado, boarded ceiling
  it.c = paint('#8f8a7e');
  grid(it, [-hw, y0, zf + 0.24], [2 * hw, 0, 0], [0, 0, zb - zf - 0.24], Math.round((2 * hw) / cell), Math.round(7.4 / cell));
  it.c = paint('#4c3c30');
  grid(it, [-hw, y1, zb], [2 * hw, 0, 0], [0, 0, zf - zb], Math.round((2 * hw) / cell), Math.round(7.2 / cell));
  for (const sx of [-1, 1]) {
    const dado = 1.25;
    it.c = paint('#5f7e72');
    if (sx < 0) grid(it, [-hw, y0, zf], [0, 0, zb - zf], [0, dado, 0], Math.round(7.2 / cell), 2);
    else grid(it, [hw, y0, zb], [0, 0, zf - zb], [0, dado, 0], Math.round(7.2 / cell), 2);
    it.c = paint('#d9d3c0');
    if (sx < 0) grid(it, [-hw, y0 + dado, zf], [0, 0, zb - zf], [0, y1 - y0 - dado, 0], Math.round(7.2 / cell), 3);
    else grid(it, [hw, y0 + dado, zb], [0, 0, zf - zb], [0, y1 - y0 - dado, 0], Math.round(7.2 / cell), 3);
  }
  it.c = paint('#d3ccb8');
  grid(it, [-hw, y0, zb], [2 * hw, 0, 0], [0, y1 - y0, 0], 8, 6);
  // back doorway to the stair and airwell: dark, with a bead curtain's top rail
  it.c = paint('#17130f');
  it.quad([0.6, y0, zb + 0.01], [1.5, y0, zb + 0.01], [1.5, y0 + 2.1, zb + 0.01], [0.6, y0 + 2.1, zb + 0.01]);
  // ceiling joists
  if (lod <= 1) {
    it.c = paint('#3e3027');
    for (let z = zf - 0.4; z > zb; z -= 0.45) it.box(-hw, y1 - 0.18, z - 0.035, hw, y1, z + 0.035, 'y+x-x+');
  }
  // ---- left wall: shelving to the ceiling, tins in rows
  const tinCols: RGB[] = [paint('#a8281f'), paint('#1f5a3a'), paint('#c8a13a'), paint('#b8b2a0'), paint('#27324a'), paint('#7a2f22')];
  const sd = 0.34, sx0 = -hw, shelfZ0 = zf - 0.35, shelfZ1 = zb + 0.5;
  it.c = paint('#5b3d28');
  const shelfY = [0.02, 0.5, 0.95, 1.38, 1.8, 2.2, 2.6];
  for (const sy of shelfY) it.box(sx0, y0 + sy, shelfZ1, sx0 + sd, y0 + sy + 0.028, shelfZ0, 'x-');
  for (let z = shelfZ0; z >= shelfZ1 - 0.01; z -= (shelfZ0 - shelfZ1) / 5) it.box(sx0, y0, z - 0.02, sx0 + sd, y0 + 2.9, z + 0.02, 'x-y-');
  if (lod <= 1) {
    let k = 0;
    for (let si = 1; si < shelfY.length; si++) {
      const sy = y0 + shelfY[si] + 0.028, room = (shelfY[si + 1] ?? 3.0) - shelfY[si] - 0.06;
      for (let z = shelfZ0 - 0.14; z > shelfZ1 + 0.1; ) {
        const h1 = hash(k * 3.7 + u.seed), h2 = hash(k * 9.1 + 5), kind = h1 < 0.55 ? 0 : h1 < 0.8 ? 1 : 2;
        k++;
        const r = kind === 0 ? 0.085 : kind === 1 ? 0.06 : 0.1;
        const hgt = Math.min(room, kind === 0 ? 0.24 : kind === 1 ? 0.16 : 0.3);
        it.c = tinCols[Math.floor(h2 * tinCols.length)];
        if (kind === 2) it.box(sx0 + 0.06, sy, z - r, sx0 + 0.06 + 0.2, sy + hgt, z + r, 'y-x-');
        else {
          it.push(M.T(sx0 + sd / 2 + 0.02, sy, z));
          it.lathe([[r, 0], [r, hgt * 0.86], [r * 0.93, hgt * 0.9], [r * 0.93, hgt], [0, hgt]], lod === 0 ? 10 : 6);
          it.pop();
          // paper label
          it.c = paint('#e6dcc2');
          it.push(M.T(sx0 + sd / 2 + 0.02, sy + hgt * 0.25, z));
          it.lathe([[r + 0.001, 0], [r + 0.001, hgt * 0.4]], lod === 0 ? 10 : 6, 1.6, -0.8);
          it.pop();
        }
        z -= r * 2 + 0.02 + h2 * 0.03;
        if (h1 > 0.96) z -= 0.25;
      }
    }
  }
  // ---- right: a long counter with a glass case, the scale, a row of sampling tins; drawers behind
  const cx1 = hw - 0.55, cz0 = zf - 0.9, cz1 = zf - 4.6;
  it.c = paint('#6a4630');
  it.box(cx1 - 0.6, y0, cz1, cx1, y0 + 0.86, cz0, 'y-');
  it.c = paint('#3d2a1d');
  it.box(cx1 - 0.63, y0 + 0.86, cz1 - 0.03, cx1 + 0.03, y0 + 0.9, cz0 + 0.03);
  if (lod <= 1) {
    // panelled front of the counter
    it.c = paint('#7a5238');
    for (let z = cz0 - 0.1; z > cz1 + 0.5; z -= 0.62) it.box(cx1 - 0.612, y0 + 0.12, z - 0.5, cx1 - 0.6, y0 + 0.76, z, 'x+');
    // glass case on the counter
    B.glass.box(cx1 - 0.55, y0 + 0.9, cz0 - 1.5, cx1 - 0.05, y0 + 1.2, cz0 - 0.2, 'y-');
    it.c = paint('#c9a24a');
    for (let k = 0; k < 5; k++) { it.push(M.T(cx1 - 0.3, y0 + 0.9, cz0 - 0.4 - k * 0.24)); it.lathe([[0.07, 0], [0.07, 0.12], [0.04, 0.16], [0, 0.17]], 8); it.pop(); }
    // brass scale
    it.c = paint('#b08d3c');
    it.push(M.T(cx1 - 0.3, y0 + 0.9, cz0 - 2.2)); it.lathe([[0.09, 0], [0.09, 0.02], [0.015, 0.03], [0.015, 0.32], [0, 0.33]], 8); it.pop();
    it.box(cx1 - 0.5, y0 + 1.2, cz0 - 2.21, cx1 - 0.1, y0 + 1.215, cz0 - 2.19);
    for (const s of [-1, 1]) { it.push(M.T(cx1 - 0.3 + s * 0.19, y0 + 1.02, cz0 - 2.2)); it.lathe([[0, 0], [0.08, 0.012], [0.085, 0.03]], 8); it.pop(); }
    // wall of small drawers behind the counter (a merchant's chest)
    it.c = paint('#59391f');
    it.box(hw - 0.3, y0, cz1, hw, y0 + 2.3, cz0, 'x+y-');
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 14; c++) {
        const z = cz0 - 0.06 - c * ((cz0 - cz1 - 0.1) / 14), yy = y0 + 0.1 + r * 0.24;
        it.c = mixc(paint('#6b4526'), paint('#7d5330'), hash(r * 17 + c * 3.1));
        it.box(hw - 0.312, yy, z - 0.23, hw - 0.3, yy + 0.21, z, 'x+');
        it.c = paint('#b9963f');
        it.box(hw - 0.32, yy + 0.09, z - 0.13, hw - 0.312, yy + 0.115, z - 0.1, 'x+');
      }
    // tea chests stacked at the back, a stool, a wall clock and a calendar
    for (const [x, z, n] of [[-0.3, zb + 0.6, 3], [0.25, zb + 0.55, 2], [-0.9, zb + 1.3, 1]] as const)
      for (let k = 0; k < n; k++) {
        it.c = mixc(paint('#b79a6a'), paint('#9d8255'), hash(x * 7 + k));
        const o = (hash(k * 3.3 + x) - 0.5) * 0.06;
        it.box(x - 0.24 + o, y0 + k * 0.5, z - 0.24, x + 0.24 + o, y0 + k * 0.5 + 0.49, z + 0.24, k ? 'y-' : 'y-');
        it.c = paint('#8c8f86');
        for (const yy of [0.01, 0.45]) it.box(x - 0.245 + o, y0 + k * 0.5 + yy, z + 0.24, x + 0.245 + o, y0 + k * 0.5 + yy + 0.03, z + 0.243, 'z-');
        it.c = paint('#2e2a26');
        it.box(x - 0.12 + o, y0 + k * 0.5 + 0.16, z + 0.2405, x + 0.12 + o, y0 + k * 0.5 + 0.34, z + 0.242, 'z-');
      }
    it.c = paint('#e9e4d4');
    it.push(M.T(-0.6, y0 + 2.35, zb + 0.02).multiply(M.RX(Math.PI / 2))); it.lathe([[0, 0], [0.16, 0], [0.17, 0.02], [0.17, 0.04]], 16); it.pop();
    it.c = paint('#b3261e');
    it.box(-1.4, y0 + 1.5, zb + 0.005, -1.05, y0 + 2.05, zb + 0.015, 'z-');
    it.c = paint('#efe9da');
    it.box(-1.37, y0 + 1.53, zb + 0.015, -1.08, y0 + 1.85, zb + 0.02, 'z-');
  }
  // tubes and the fan
  const gl = B.glow;
  for (const l of lamps) {
    it.c = paint('#d8d8d2');
    it.box(l[0] - 0.62, l[1] + 0.03, l[2] - 0.035, l[0] + 0.62, l[1] + 0.075, l[2] + 0.035);
    gl.c = [1, 0.96, 0.86];
    gl.w = [5.5, 1.6, 0, 0];
    gl.tube([[l[0] - 0.59, l[1], l[2]], [l[0] + 0.59, l[1], l[2]]], 0.014, 8, true);
    gl.w = [0, 0, 0, 0];
    lights.push({ x: l[0], y: l[1] - 0.1, z: l[2], color: '#fff0d2', power: 0.9, range: 9 });
  }
  if (lod <= 1) {
    it.c = paint('#cfcabb');
    it.push(M.T(0, y1 - 0.42, zf - 2.5));
    it.lathe([[0.012, 0.1], [0.012, 0.42]], 6);
    it.lathe([[0, 0], [0.09, 0.02], [0.09, 0.08], [0.03, 0.1]], 10);
    for (let k = 0; k < 3; k++) { it.push(M.RY((k / 3) * Math.PI * 2 + 0.4)); it.box(0.08, 0.03, -0.06, 0.68, 0.04, 0.06); it.pop(); }
    it.pop();
  }
  litInterior(it, from, lamps, { z: zf + 0.24, x0: -u.shopfront.openW / 2, x1: u.shopfront.openW / 2, y1: y0 + u.shopfront.headH });
  // what the shop throws out onto the walkway at night
  lights.push({ x: 0, y: 2.0, z: -u.ffw.depth + 0.5, color: '#ffe9c4', power: 1.4, range: 7 });
}

/** the rooms behind the upper openings: floor, walls, ceiling and a lamp, so an open shutter shows a room */
export function buildRooms(B: Bufs, u: HeroUnit, lod: HeroLod, jo: JoineryOut, lights: HeroLight[]) {
  if (lod >= 3) return;
  const it = B.interior, hw = u.width / 2 - 0.115;
  u.storeys.forEach((s, si) => {
    const from = it.pos.length / 3;
    const z0 = -0.165, z1 = -4.2, y0 = s.y0 + 0.01, y1 = s.y1 - 0.25;
    const cell = lod === 0 ? 0.5 : 1.2, nx = Math.round((2 * hw) / cell), nz = Math.round((z0 - z1) / cell), ny = Math.round((y1 - y0) / cell);
    it.c = paint(si === 0 ? '#6b4a33' : '#5c4130');
    grid(it, [-hw, y0, z0], [2 * hw, 0, 0], [0, 0, z1 - z0], nx, nz);
    it.c = paint('#cfc9b8');
    grid(it, [-hw, y1, z1], [2 * hw, 0, 0], [0, 0, z0 - z1], nx, nz);
    it.c = paint(si === 0 ? '#d7d9c8' : '#d9cfbd');
    grid(it, [-hw, y0, z1], [2 * hw, 0, 0], [0, y1 - y0, 0], nx, ny);
    grid(it, [-hw, y0, z0], [0, 0, z1 - z0], [0, y1 - y0, 0], nz, ny);
    grid(it, [hw, y0, z1], [0, 0, z0 - z1], [0, y1 - y0, 0], nz, ny);
    // the inside of the front wall, so nothing shows past the jambs
    it.c = paint('#cfc9b8');
    grid(it, [hw, y0, z0], [-2 * hw, 0, 0], [0, y1 - y0, 0], 1, 1);
    // the back of the front wall round the openings, as seen from an open window opposite: left out
    const lamp: V3 = [0.3, y1 - 0.12, -2.0];
    if (si === 0 && lod <= 1) {
      // the tenant's room: two massage couches, a screen, a wall chart
      for (const x of [-1.2, 0.9]) {
        it.c = paint('#7e2f2a');
        it.box(x - 0.35, y0 + 0.5, -3.6, x + 0.35, y0 + 0.62, -1.7);
        it.c = paint('#b9b4a6');
        for (const [dx, dz] of [[-0.3, -3.5], [0.3, -3.5], [-0.3, -1.8], [0.3, -1.8]]) it.box(x + dx - 0.02, y0, dz - 0.02, x + dx + 0.02, y0 + 0.5, dz + 0.02, 'y-y+');
        it.c = paint('#efeee6');
        it.box(x - 0.2, y0 + 0.62, -3.55, x + 0.2, y0 + 0.7, -3.2, 'y-');
      }
      it.c = paint('#e8e2cf');
      it.box(-0.5, y0 + 1.2, z1 + 0.005, 0.2, y0 + 2.2, z1 + 0.015, 'z-');
      it.c = paint('#a03a2c');
      it.box(-0.42, y0 + 1.3, z1 + 0.015, 0.12, y0 + 2.1, z1 + 0.02, 'z-');
    }
    if (lod <= 1) {
      it.c = paint('#d8d8d2');
      it.box(lamp[0] - 0.62, lamp[1] + 0.03, lamp[2] - 0.035, lamp[0] + 0.62, lamp[1] + 0.075, lamp[2] + 0.035);
      B.glow.c = [0.95, 0.98, 1];
      B.glow.w = si === 0 ? [5, 1.2, 0, 0] : [0, 0, 0, 0];
      B.glow.tube([[lamp[0] - 0.59, lamp[1], lamp[2]], [lamp[0] + 0.59, lamp[1], lamp[2]]], 0.014, 8, true);
      B.glow.w = [0, 0, 0, 0];
    }
    // first storey is the tenant's, open into the evening; the top floor is dark
    const open = jo.rooms.filter((r) => r.storey === si);
    const door = open.length ? { z: z0 + 0.25, x0: -1.6, x1: 1.6, y1: s.y0 + 2.2 } : null;
    litInterior(it, from, si === 0 ? [lamp] : [], door, si === 0 ? 1 : 0.5);
    if (si === 0) lights.push({ x: 0, y: s.y0 + 1.6, z: 0.5, color: '#eaf0ff', power: 0.3, range: 5 });
  });
}
