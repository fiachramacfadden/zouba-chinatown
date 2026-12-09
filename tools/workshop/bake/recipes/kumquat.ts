import { clamp01, fbm3, hash3, lin, mix3, scatter, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { paintCell, type Px } from '../cells';
import { KUMQUAT as K, KUMQUAT_RECTS as R, kumquatBakeGeometry, kumquatWallR } from '../../../../src/game/objects/kumquat';
import type { Rect } from '../../../../src/game/objects/kit';

// Potted kumquat. The pot, soil and wood are painted from the baked surface data; leaves, fruit,
// ribbon and the far canopy are small pictures painted straight into their atlas cells, because
// every leaf (fruit, bow) on the plant shares its cell.

type RGB = [number, number, number];

export function bake(): BakedImage[] {
  const gb = surfaceData(kumquatBakeGeometry(), 1024, { rays: 24, aoDist: 0.4 });
  const L = newLayers(gb);
  const S = gb.S;
  const isPot = inRect(gb, R.pot), isPotIn = inRect(gb, R.potIn), isSoil = inRect(gb, R.soil), isBark = inRect(gb, R.bark);
  const dust = lin('#8a8478');
  // photo (lamp_post_2.jpg, in the stand's shade, white stand #777677 beside it): pot #391d19 / #2b0f0b,
  // band #5a4820 / #53401f; scaled by the stand's white these are about #70352c and #a88a33
  const red = lin('#722f25'), pale = lin('#b57868');

  // ---- pot: glazed stoneware, a deep red glaze over a buff body -------------------------------------
  paintedMetal(gb, L, { seed: 131, paint: red, faded: lin('#8a4436'), primer: pale, dust, gloss: 0.1, fade: 0.2, substrate: 'alu', dustAmt: 0.55, splash: 0.09, chips: 0, oldCoats: 0, area: 0.5, where: (k) => isPot(k) || isPotIn(k) });
  // the printed band: rows of the pot cell that lie on the wall between the band's two heights
  let row0 = -1, row1 = -1;
  for (let py = 0; py < R.pot[3]; py++) {
    const k = (R.pot[1] + py) * S + R.pot[0] + 512;
    if (!gb.mask[k]) continue;
    const y = gb.pos[k * 3 + 1], rr = Math.hypot(gb.pos[k * 3], gb.pos[k * 3 + 2]);
    if (y > K.band[0] && y < K.band[1] && Math.abs(gb.nor[k * 3 + 1]) < 0.4 && rr > 0.135) { if (row0 < 0) row0 = py; row1 = py; }
  }
  const rows = row1 - row0 + 1;
  const sx = R.pot[2] / (2 * Math.PI * kumquatWallR((K.band[0] + K.band[1]) / 2)); // px per metre round the pot
  const sy = rows / (K.band[1] - K.band[0]);
  stamp(gb, L, [R.pot[0], R.pot[1] + row0, R.pot[2], rows], (g, W, H) => {
    g.fillStyle = '#a88a33';
    g.fillRect(0, 0, W, H);
    // work in horizontal pixels: the cell is squashed in height
    g.setTransform(1, 0, 0, sy / sx, 0, 0);
    const Hh = (H * sx) / sy;
    g.fillStyle = '#4a2114';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const ch = 0.05 * sx;
    g.font = `700 ${Math.round(ch)}px "WenQuanYi Zen Hei", "Noto Sans CJK SC", sans-serif`;
    // two four-character good-luck phrases, on opposite sides (the photograph shows two figures at
    // the edge of the band and bare yellow beyond them; which phrase it is cannot be read)
    const phrase = (text: string, u: number) => [...text].forEach((c, i) => g.fillText(c, u * W + (i - 1.5) * ch * 1.25, Hh * 0.5));
    phrase('大吉大利', 0.625);
    phrase('招财进宝', 0.125);
  }, { rough: 0.14, relief: 0.00004 });

  const knocks = scatter(gb, 30, 133, (k) => (isPot(k) && gb.pos[k * 3 + 1] > 0.01 ? 1 + (gb.edge[k] < 0.01 ? 6 : 0) : 0), (i) => 0.0015 + 0.005 * Math.pow((i * 0.754) % 1, 3), 0.8);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k] || !(isPot(k) || isPotIn(k))) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const a = Math.atan2(x, z), rr = Math.hypot(x, z);
    const up = gb.nor[k * 3 + 1], wall = 1 - Math.abs(up);
    let c: RGB = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
    let rough = L.rough[k], h = L.height[k];
    const outside = isPot(k) && rr > 0.12 && y < 0.264;
    const onBand = outside && y > K.band[0] && y < K.band[1];
    if (onBand) {
      // the band is a printed film: it fades unevenly, scuffs to white, lifts a little at its lap
      const fade = 0.25 * fbm3(a * 2, y * 9, 1, 3, 135);
      c = mix3(c, [0.72, 0.66, 0.42], fade);
      const edge = Math.min(y - K.band[0], K.band[1] - y);
      h += 0.00009 * sstep(0, 0.0015, edge);
      const scuff = sstep(0.66, 0.76, fbm3(a * 5, y * 380, 2, 3, 137)) * sstep(0.45, 0.65, fbm3(a * 2.2, y * 6, 3, 3, 139));
      c = mix3(c, [0.8, 0.78, 0.7], scuff * 0.55);
      rough += scuff * 0.25;
      const lap = sstep(0.012, 0.0, Math.abs(Math.abs(a) - Math.PI) * rr);
      c = mix3(c, [0.2, 0.15, 0.08], lap * 0.5);
      h += 0.0001 * sstep(0.0, 0.004, (Math.PI - Math.abs(a)) * rr) * (a > 0 ? 1 : 0);
    } else if (outside) {
      const scuff = sstep(0.66, 0.76, fbm3(a * 5, y * 380, 2, 3, 137)) * sstep(0.5, 0.7, fbm3(a * 2.2, y * 6, 3, 3, 139));
      c = mix3(c, pale, scuff * 0.4);
      rough += scuff * 0.22;
    }
    if (outside) {
      // watering: pale lime runs from the rim, soil splashed up from the paving at the foot
      const lime = sstep(0.6, 0.78, fbm3(a * 16, y * 1.4, 5, 3, 141)) * sstep(0.02, 0.26, y) * wall * (0.5 + 0.5 * fbm3(a * 3, 1, 1, 2, 142));
      c = mix3(c, [0.62, 0.6, 0.55], lime * 0.32);
      rough += lime * 0.3;
      const mud = sstep(0.07, 0.0, y) * (0.35 + 0.65 * fbm3(a * 9, y * 60, 7, 4, 143)) + sstep(0.62, 0.74, fbm3(x * 190, y * 190, z * 190, 2, 145)) * sstep(0.12, 0.0, y) * 0.8;
      c = mix3(c, [0.11, 0.085, 0.06], clamp01(mud) * 0.75);
      rough += clamp01(mud) * 0.4;
      const kn = knocks.v[k];
      if (kn > 0.1) { const t = sstep(0.1, 0.4, kn); c = mix3(c, onBand ? [0.75, 0.72, 0.62] : pale, t * 0.6); h -= 0.00015 * t; rough += 0.2 * t; }
      // glaze: thinner and paler where it breaks over an edge, pooled darker and glassier in the
      // angle above the foot; a fine craze over all of it; the foot ring left unglazed (biscuit)
      const brk = gb.edge[k] < 0.006 ? 1 - gb.edge[k] / 0.006 : 0;
      c = mix3(c, onBand ? [0.55, 0.42, 0.16] : lin('#a0583e'), brk * 0.45);
      const pool = sstep(0.03, 0.012, y) * sstep(0.004, 0.012, y);
      c = mix3(c, lin('#4a1810'), pool * 0.5);
      rough = Math.min(rough, 0.16) + brk * 0.05;
      // craze: a network of hair cracks (edges of large cells), barely darker, felt in the relief
      {
        const cu = a * rr * 90, cv = y * 90;
        let d1 = 9, d2 = 9;
        for (let di = -1; di <= 1; di++)
          for (let dj = -1; dj <= 1; dj++) {
            const iu = Math.floor(cu) + di, iv = Math.floor(cv) + dj;
            const hx = Math.sin(iu * 12.9898 + iv * 78.233) * 43758.5453, hy = Math.sin(iu * 39.3468 + iv * 11.135) * 24634.6345;
            const d = Math.hypot(cu - iu - (hx - Math.floor(hx)), cv - iv - (hy - Math.floor(hy)));
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
          }
        const crack = sstep(0.06, 0.0, d2 - d1) * 0.6;
        c = mix3(c, [c[0] * 0.75, c[1] * 0.7, c[2] * 0.7], crack * 0.5);
        h -= 0.00002 * crack;
      }
      if (y < 0.0075) {
        const bisc = sstep(0.0075, 0.005, y);
        c = mix3(c, mix3(lin('#a77a58'), lin('#6c5240'), fbm3(a * 20, y * 300, 3, 3, 144)), bisc);
        rough = rough + (0.85 - rough) * bisc;
      }
    } else if (y > 0.255) {
      // rim and inside: crumbs of potting mix, a tide line where water stood
      const crumb = sstep(0.6, 0.72, fbm3(x * 230, y * 230, z * 230, 2, 147)) * (isPotIn(k) ? 0.9 : 0.35 * sstep(0.2, 0.9, up));
      c = mix3(c, [0.07, 0.05, 0.035], crumb);
      rough += crumb * 0.4;
      if (isPotIn(k)) { const tide = sstep(0.012, 0.0, y - K.soilY); c = mix3(c, [0.09, 0.07, 0.05], tide * 0.8); rough += tide * 0.3; }
    }
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = clamp01(rough);
    L.height[k] = h;
  }

  // ---- soil: dark fibrous potting mix, perlite, slow-release prills, a few dropped leaves ----------
  const prills = scatter(gb, 46, 151, (k) => (isSoil(k) ? 1 : 0), () => 0.0017, 0.15);
  const dropped = scatter(gb, 9, 153, (k) => (isSoil(k) && Math.hypot(gb.pos[k * 3], gb.pos[k * 3 + 2]) > 0.05 ? 1 : 0), (i) => 0.011 + 0.006 * ((i * 0.618) % 1), 0.5);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isSoil(k)) {
      const n1 = fbm3(x * 60, 3, z * 60, 4, 155), n2 = fbm3(x * 400, 5, z * 400, 2, 157);
      let c: RGB = mix3([0.03, 0.022, 0.016], [0.085, 0.06, 0.04], n1);
      let h = 0.003 * n1 + 0.0012 * n2, rough = 0.95;
      const fibre = sstep(0.7, 0.8, vnoise3(x * 900 + z * 300, x * 60 - z * 200, 2, 159));
      c = mix3(c, [0.2, 0.14, 0.08], fibre * 0.6);
      if (n2 > 0.74) { c = mix3(c, [0.75, 0.74, 0.7], 0.85); h += 0.001; rough = 0.8; } // perlite
      if (prills.v[k] > 0.15) { c = [0.62, 0.5, 0.16]; h += 0.0014 * sstep(0.15, 0.8, prills.v[k]); rough = 0.45; }
      if (dropped.v[k] > 0.2) { const d = hash3(dropped.id[k], 1, 1, 161); c = mix3([0.3, 0.26, 0.07], [0.16, 0.1, 0.04], d); h += 0.0006; rough = 0.6; }
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = rough; L.metal[k] = 0; L.height[k] = h;
    } else if (isBark(k)) {
      // grey-brown wood on the trunk, greener on the young branches; fine lengthwise ridges, lenticels
      const young = sstep(0.42, 0.62, y);
      const n = fbm3(x * 500, y * 60, z * 500, 3, 163);
      let c: RGB = mix3(mix3([0.2, 0.165, 0.12], [0.1, 0.085, 0.065], n), mix3([0.12, 0.17, 0.06], [0.08, 0.11, 0.045], n), young);
      const lent = sstep(0.8, 0.86, fbm3(x * 700, y * 260, z * 700, 2, 165));
      c = mix3(c, [0.34, 0.3, 0.24], lent * 0.7);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = 0.78 - young * 0.2; L.metal[k] = 0;
      L.height[k] = 0.0004 * n * (1 - young * 0.6) + 0.0002 * lent;
    }
  }

  // ---- leaves: four cells (mature, young, half shaded, deep in the bush) --------------------------
  const half = (t: number) => 0.14 + 0.86 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.96 + 0.04), 0.82)), 0.62);
  const leaf = (r: Rect, v: number) => {
    // photo: leaves #1b251d to #253125 in that shade (about #314735 as a surface colour), the darkest
    // #0c120c; sky gloss on them up to #536356. Darker and less yellow than the first pass.
    const base: RGB[] = [lin('#1e4424'), lin('#2f5a24'), lin('#183a1c'), lin('#0e2612'), lin('#b49a2a'), lin('#264a26')];
    const ao = [1, 1, 0.72, 0.42, 0.95, 1][v];
    paintCell(gb, L, r, (2 * K.leafHalf) / r[2], K.leafLen / r[3], (u, vv) => {
      const t = 1 - vv, s = (u - 0.5) * 2, o = half(t), e = Math.abs(s) / o;
      const n = fbm3(u * 6 + v * 9, vv * 9, v, 4, 171), fine = fbm3(u * 60, vv * 130, v, 2, 173);
      let c: RGB = [base[v][0] * (0.8 + 0.4 * n), base[v][1] * (0.82 + 0.36 * n), base[v][2] * (0.8 + 0.4 * n)];
      let h = 0, rough = 0.27 + 0.1 * fine + (v === 1 ? -0.03 : 0);
      // midrib: a pale sunk line, strongest at the stalk; side veins leave it at a slant
      const rib = sstep(0.085 * (0.5 + 0.5 * (1 - t)), 0.02, Math.abs(s));
      c = mix3(c, [0.13, 0.22, 0.08], rib * (0.4 - 0.2 * t));
      h -= 0.00022 * rib;
      const ph = t * 11 - Math.abs(s) * 1.9 / Math.max(0.3, o);
      const vein = sstep(0.1, 0.03, Math.abs(ph - Math.round(ph))) * sstep(1.0, 0.75, e) * sstep(0.03, 0.12, Math.abs(s));
      c = mix3(c, [0.12, 0.22, 0.07], vein * 0.22);
      h += 0.00007 * Math.cos((ph - Math.round(ph)) * Math.PI * 2) * sstep(1, 0.7, e) - 0.00008 * vein;
      // oil glands (a citrus leaf is finely dotted), a paler margin, dust and water marks
      c = mix3(c, [c[0] * 1.5, c[1] * 1.35, c[2] * 1.3], sstep(0.72, 0.8, fbm3(u * 110, vv * 290, 7, 1, 175)) * 0.3);
      c = mix3(c, [0.1, 0.17, 0.06], sstep(0.78, 1.0, e) * 0.3);
      const film = sstep(0.55, 0.75, fbm3(u * 4, vv * 7, v + 2, 3, 177)) * (v === 1 ? 0.2 : 0.5);
      c = mix3(c, [0.3, 0.3, 0.26], film * 0.3);
      rough += film * 0.3;
      // thickness: the cut edge of the blade shows as a thin paler, duller line round the margin
      const rimE = sstep(0.95, 0.995, e);
      c = mix3(c, [c[0] * 1.25, c[1] * 1.2, c[2] * 1.1], rimE * 0.5);
      rough += rimE * 0.2;
      h -= 0.00012 * rimE;
      if (v === 4) {
        // old leaf going yellow from the margin in, green held longest along the midrib and veins
        const keep = clamp01(rib * 1.2 + vein * 0.8 + sstep(0.5, 0.1, e) * (0.5 + 0.5 * n) * 0.6);
        c = mix3([0.6 + 0.15 * n, 0.46 + 0.1 * n, 0.07], [0.16, 0.26, 0.06], keep * 0.75);
        const brown = sstep(0.82, 0.98, e + 0.15 * fine) * sstep(0.4, 0.9, t);
        c = mix3(c, [0.24, 0.13, 0.04], brown * 0.85);
        rough = 0.45 + 0.2 * fine + brown * 0.3;
      }
      if (v === 5) {
        // damaged: brown spots with yellow halos, a leaf-miner's silver trail, dust in the groove
        for (let sp = 0; sp < 6; sp++) {
          const cx = 0.5 + 0.55 * Math.sin(sp * 2.7 + 1) * half(0.2 + 0.12 * sp) * 0.5, cy = 0.15 + 0.13 * sp;
          const dd = Math.hypot((u - cx) * 0.38, vv - cy) / (0.018 + 0.012 * ((sp * 0.37) % 1));
          if (dd < 1.8) {
            c = mix3(c, [0.5, 0.45, 0.08], sstep(1.8, 1.0, dd) * 0.6);
            c = mix3(c, [0.17, 0.09, 0.03], sstep(1.0, 0.75, dd));
            rough += sstep(1.0, 0.75, dd) * 0.45;
            h -= 0.0001 * sstep(1.0, 0.75, dd);
          }
        }
        const path = Math.abs(s - 0.45 * Math.sin(t * 9 + 1) * o);
        const trail = sstep(0.05, 0.02, path) * sstep(0.15, 0.25, t) * sstep(0.85, 0.7, t);
        c = mix3(c, [0.55, 0.58, 0.5], trail * 0.7);
        rough += trail * 0.3;
      }
      if (v === 0) {
        // a scorched tip and a couple of scale spots on the old leaves
        const tip = sstep(0.9, 1.0, t + 0.06 * n);
        c = mix3(c, [0.2, 0.12, 0.05], tip * 0.8);
        rough += tip * 0.4;
      }
      return { c, rough, h, ao };
    });
  };
  leaf(R.leaf0, 0); leaf(R.leaf1, 1); leaf(R.leaf2, 2); leaf(R.leaf3, 3); leaf(R.leaf4, 4); leaf(R.leaf5, 5);

  // ---- fruit: orange rind with oil pits, green button at the stalk, a scar opposite ---------------
  paintCell(gb, L, R.fruit, (2 * Math.PI * 0.018) / R.fruit[2], (Math.PI * 0.018) / R.fruit[3], (u, v) => {
    const top = 1 - v; // 1 at the stalk
    const n = fbm3(u * 8, v * 5, 1, 3, 181);
    // photo: fruit #7f3e00 to #893a0d beside the stand's #777677: a deep orange, about #e8780a
    let c: RGB = mix3(lin('#dc6c0a'), lin('#ee8c14'), n);
    // side that saw less sun stays a little green-yellow
    c = mix3(c, lin('#c9a818'), sstep(0.55, 0.9, fbm3(Math.cos(u * 6.283) * 1.2 + 2, Math.sin(u * 6.283) * 1.2, v * 2, 2, 183)) * 0.45);
    // the peel: close-set oil glands, each a shallow pit with a glossy rim, about 0.8 mm apart
    // (cells of a jittered grid), over a coarser pebbling
    const gu = u * 140, gv = v * 70;
    let dmin = 9;
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const cu = Math.floor(gu) + di, cv = Math.floor(gv) + dj;
        const hx = Math.sin(((cu % 140) + 140) % 140 * 12.9898 + cv * 78.233) * 43758.5453, hy = Math.sin(((cu % 140) + 140) % 140 * 39.3468 + cv * 11.135) * 24634.6345;
        const px = cu + 0.2 + 0.6 * (hx - Math.floor(hx)), py = cv + 0.2 + 0.6 * (hy - Math.floor(hy));
        dmin = Math.min(dmin, Math.hypot(gu - px, gv - py));
      }
    const pit = sstep(0.42, 0.18, dmin);
    const pebble = fbm3(u * 40, v * 20, 4, 3, 186) - 0.5;
    c = mix3(c, [c[0] * 0.8, c[1] * 0.72, c[2] * 0.66], pit * 0.35);
    let h = -0.00009 * pit + 0.00012 * pebble, rough = 0.3 + 0.1 * pit;
    const star = 0.085 * (0.72 + 0.28 * Math.cos(u * 6.283 * 5));
    const calyx = sstep(star + 0.012, star, v);
    c = mix3(c, mix3([0.1, 0.16, 0.05], [0.17, 0.13, 0.06], fbm3(u * 30, v * 30, 5, 2, 187)), calyx);
    h += 0.0004 * calyx;
    rough += calyx * 0.35;
    const scar = sstep(0.035, 0.015, top);
    c = mix3(c, [0.2, 0.13, 0.05], scar * 0.8);
    const blem = sstep(0.8, 0.86, fbm3(u * 16, v * 9, 9, 3, 189));
    c = mix3(c, [0.42, 0.26, 0.09], blem * 0.5);
    rough += blem * 0.3;
    return { c, rough, h };
  });

  // the calyx button: green, ridged, a dry brown point where the stalk broke off the flower
  paintCell(gb, L, R.calyx, 0.012 / R.calyx[2], 0.006 / R.calyx[3], (u, v) => {
    const n = fbm3(u * 20, v * 20, 2, 3, 188);
    let c: RGB = mix3(lin('#4f6a1c'), lin('#33481a'), n);
    c = mix3(c, lin('#5a4220'), sstep(0.25, 0.05, v) * 0.7);
    return { c, rough: 0.55 + 0.2 * n, h: 0.0002 * Math.sin(u * 6.283 * 5) };
  });

  // ---- ribbon, knot, streamer, twig -----------------------------------------------------------------
  const satin = (u: number, v: number, sd: number): Px => {
    const weave = vnoise3(u * 14, v * 190, sd, 191), crease = sstep(0.62, 0.76, fbm3(u * 22 + v * 8, v * 5 - u * 3, sd, 3, 193)) + 0.6 * sstep(0.7, 0.8, fbm3(u * 60 - v * 20, v * 12 + u * 9, sd + 1, 2, 194));
    let c: RGB = mix3(lin('#a30c12'), lin('#c41a18'), weave);
    c = mix3(c, lin('#8c0a10'), crease * 0.6);
    const edge = sstep(0.1, 0.0, Math.min(v, 1 - v));
    c = mix3(c, lin('#7a0a0e'), edge * 0.6);
    const fade = sstep(0.5, 0.8, fbm3(u * 3, v * 2, sd + 4, 3, 195));
    c = mix3(c, lin('#d0564e'), fade * 0.3);
    return { c, rough: 0.5 + 0.12 * weave + crease * 0.2 + fade * 0.15, h: 0.00003 * weave - 0.00012 * crease + 0.00005 * edge };
  };
  paintCell(gb, L, R.ribbon, 0.16 / R.ribbon[2], 0.024 / R.ribbon[3], (u, v) => satin(u, v, 1));
  paintCell(gb, L, R.knot, 0.07 / R.knot[2], 0.03 / R.knot[3], (u, v) => satin(v, u, 2));
  paintCell(gb, L, R.streamer, 0.4 / R.streamer[2], 0.0055 / R.streamer[3], (u, v) => {
    // red and silver-white stripes along a shiny narrow ribbon
    const st = Math.floor(v * 5) % 2 === 0;
    const c: RGB = st ? lin('#c0141a') : lin('#dcdad2');
    return { c, rough: st ? 0.28 : 0.22, metal: st ? 0 : 0.55, h: 0 };
  });
  paintCell(gb, L, R.twig, 0.12 / R.twig[2], 0.014 / R.twig[3], (u, v) => {
    const n = fbm3(u * 40, v * 4, 3, 3, 197);
    const node = sstep(0.06, 0.0, Math.abs(((u * 7) % 1) - 0.5) - 0.44);
    return { c: mix3(mix3([0.045, 0.075, 0.025], [0.075, 0.1, 0.035], n), [0.11, 0.085, 0.05], node * 0.6 + sstep(0.3, 0.0, u) * 0.6), rough: 0.5, h: 0.00008 * node };
  });

  // ---- far level: a picture of the bush wrapped on one canopy shape -----------------------------------
  const canopy = (cell: Rect, gain: number, far: boolean) => {
    const W = cell[2], H = cell[3], NX = Math.round(W / 13), FX = Math.round(W / 44);
    paintCell(gb, L, cell, (2 * Math.PI * 0.22) / W, (K.y1 - K.y0) / H, (u, v, px, py) => {
      let c: RGB = [0.012, 0.03, 0.012];
      let rough = 0.6;
      // leaves: one per cell of a jittered grid, each a small ellipse with its own turn and tone
      let best = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const cx = Math.floor(px / 13) + i, cy = Math.floor(py / 9) + j;
          const wx = ((cx % NX) + NX) % NX;
          const ox = (cx + hash3(wx, cy, 1, 201)) * 13, oy = (cy + hash3(wx, cy, 2, 201)) * 9;
          const an = hash3(wx, cy, 3, 201) * Math.PI;
          const dx = px - ox, dy = py - oy;
          const lx = dx * Math.cos(an) + dy * Math.sin(an), ly = -dx * Math.sin(an) + dy * Math.cos(an);
          const d = 1 - Math.hypot(lx / 11, ly / 4.6);
          if (d > best) {
            best = d;
            const tone = hash3(wx, cy, 4, 201);
            c = mix3(mix3(lin('#0e2612'), lin('#1e4424'), tone), lin('#3c6a2a'), tone > 0.92 ? 0.5 : 0);
            c = mix3(c, [c[0] * 1.4, c[1] * 1.35, c[2] * 1.3], sstep(0.12, 0.0, Math.abs(ly / 4.6)) * 0.3);
            rough = 0.42;
          }
        }
      if (best <= 0) c = [0.008, 0.02, 0.008];
      // fruit
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const cx = Math.floor(px / 44) + i, cy = Math.floor(py / 34) + j;
          const wx = ((cx % FX) + FX) % FX;
          if (!far || hash3(wx, cy, 5, 203) > 0.5) continue;
          const ox = (cx + 0.2 + 0.6 * hash3(wx, cy, 6, 203)) * 44, oy = (cy + 0.2 + 0.6 * hash3(wx, cy, 7, 203)) * 34;
          const d = Math.hypot(px - ox, (py - oy) * 1.25) / 7.2;
          if (d < 1) { c = mix3(lin('#ee8c14'), lin('#c05e0a'), sstep(0.2, 1, d)); rough = 0.38; }
        }
      // the bows, where the near levels have them
      for (const [by, ba] of far ? [[0.62, 0.9], [0.84, 3.3], [0.74, 5.1], [0.8, 1.9], [0.52, 4.0]] : []) {
        const A = Math.atan2(Math.cos(ba), Math.sin(ba));
        const bu = (((A - Math.PI) / (2 * Math.PI)) % 1 + 1) % 1, bv = 1 - (by - K.y0) / (K.y1 - K.y0);
        let du = Math.abs(u - bu); du = Math.min(du, 1 - du);
        const dx = du * W, dy = (v - bv) * H;
        if (Math.abs(dx) < 22 && Math.abs(dy) < 7 * (0.35 + Math.abs(dx) / 22) || (Math.abs(dx) < 9 && dy > 0 && dy < 30 && Math.abs(Math.abs(dx) - dy * 0.25) < 3.5)) { c = lin('#c2161a'); rough = 0.35; }
      }
      return { c: [c[0] * gain, c[1] * gain, c[2] * gain], rough: far ? rough : 0.96, ao: (0.55 + 0.45 * sstep(0, 0.5, best)) * (far ? 1 : 0.5) };
    });
  };
  canopy(R.blob, 1, true);
  // the core inside the bush at the near levels: the same leaves in deep shade
  canopy(R.core, 0.7, false);
  return compose(gb, L, 'kumquat');
}
