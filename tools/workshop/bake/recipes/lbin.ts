import { clamp01, fbm3, hash3, lin, mix3, scatter, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { compose, inRect, newLayers } from '../finishes';
import { LBIN, LBIN_RECTS as R, LBIN_SEAM, lbinNearestOpen, lbinOpenSd, lbinWallV, litterBinGeometry } from '../../../../src/game/objects/litterBin';

// Round public litter bin: teal-green polyethylene coloured through, two mouldings (base, and a
// cover with three openings), a pressed stainless stub-out dish. Read off
// set3/bus_stop_sg/bus_stop_sg_07.jpg: a semi-gloss wall a little bluer than traffic green; the
// top paler and chalkier where the sun cooks it, dusted and flecked with white; a ring of white
// splash flecks on the base just under the bead; a faint moulded round emblem under an opening;
// the dish bright on its flange, grey with ash in the bowl, a dark drain hole; a grey bag inside.

export function bake(): BakedImage[] {
  const geo = litterBinGeometry(0);
  const gb = surfaceData(geo, 1024, { rays: 32, aoDist: 0.35 });
  const L = newLayers(gb);
  const S = gb.S;
  const isWall = inRect(gb, R.wall), isLidE = inRect(gb, R.lid), isLidT = inRect(gb, R.lidTop), isLid = (k: number) => isLidE(k) || isLidT(k), isBase = inRect(gb, R.base), isRev = inRect(gb, R.reveal);
  const isWallIn = inRect(gb, R.wallIn), isLidIn = inRect(gb, R.lidIn), isBaseIn = inRect(gb, R.baseIn);
  const isBag = inRect(gb, R.bag), isDish = inRect(gb, R.dish);
  const Rm = (LBIN.wallR0 + LBIN.wallR1) / 2;

  // the moulding's colour (linear), sampled from the photograph's wall and corrected for the light
  const teal = lin('#08655d'), tealSun = lin('#2a8a83'), chalk = lin('#7fb3a8'), scuffC = lin('#4f9a8c');
  const grime = lin('#2a2a22'), white = lin('#d9dcd6');

  // white flecks: on the top (bird lime, paint mist, dried splashes) and on the base under the bead
  const flecks = scatter(gb, 240, 201, (k) => {
    if (!gb.mask[k]) return 0;
    const y = gb.pos[k * 3 + 1], up = gb.nor[k * 3 + 1];
    if (isLid(k) && up > 0.6) return 1.2;
    if (isBase(k) && y > 0.19 && y < 0.25) return 1.4 * sstep(0.19, 0.235, y);
    if (isWall(k) && y < 0.3) return 0.6;
    return isWall(k) ? 0.04 : 0;
  }, (i) => 0.0007 + 0.0022 * Math.pow(hash3(i, 7, 3, 201), 3), 0.5);
  // dark specks on the top: stub burns and grit
  const specks = scatter(gb, 30, 203, (k) => (gb.mask[k] && isLid(k) && gb.nor[k * 3 + 1] > 0.7 ? 1 : 0), (i) => 0.0008 + 0.0022 * Math.pow(hash3(i, 9, 1, 203), 2), 0.6);
  // pale knocks and kicks: the base and the bead take them
  const knocks = scatter(gb, 60, 205, (k) => (gb.mask[k] && (isBase(k) || isWall(k)) ? (gb.pos[k * 3 + 1] < 0.33 ? 4 : 0.5) : 0), (i) => 0.002 + 0.007 * Math.pow(hash3(i, 2, 8, 205), 3), 0.8);

  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const up = gb.nor[k * 3 + 1];
    const ao = gb.ao[k];
    const a = Math.atan2(x, z);
    if (isWall(k) || isLid(k) || isBase(k) || isRev(k)) {
      // pigment: never quite even; flow lines from the injection point run round the moulding
      const mot = fbm3(x * 6, y * 6, z * 6, 4, 211) - 0.5;
      const flow = (vnoise3(a * 9, y * 140 + fbm3(x * 3, y * 3, z * 3, 2, 213) * 6, 1, 215) - 0.5) * (isWall(k) ? 0.5 : 0.2);
      let c = mix3(teal, tealSun, 0.1 + mot * 0.5 + flow * 0.12);
      let rough = 0.36 + mot * 0.08 + flow * 0.02;
      let h = flow * 0.00002;
      // sun: the top chalks and pales, the upper wall a little; the base stays deep
      const sun = clamp01(up) * (isLid(k) ? 1 : 0.3) + (isWall(k) ? sstep(0.4, 0.93, y) * 0.12 : 0);
      const ch = sun * (0.55 + 0.45 * fbm3(x * 9, y * 9, z * 9, 3, 217));
      c = mix3(c, chalk, ch * 0.3);
      rough += ch * 0.32;
      // dust on what faces up, in the dome's low ring and against the dish
      if (up > 0.3) {
        const dd = sstep(0.3, 0.9, up) * (0.25 + 0.75 * fbm3(x * 14, 3, z * 14, 4, 219)) * (isLid(k) ? 1 : 0.6);
        c = mix3(c, lin('#7c7a6e'), dd * 0.28);
        rough += dd * 0.2;
        // ash smeared out of the dish and grey grit, darker towards it
        if (isLid(k)) {
          const rd = Math.hypot(x - LBIN.dish.x, z - LBIN.dish.z);
          const ash = sstep(0.2, 0.135, rd) * (0.3 + 0.7 * fbm3(x * 40, 1, z * 40, 4, 221));
          c = mix3(c, lin('#55544e'), ash * 0.45);
          rough += ash * 0.15;
          // rain tide marks: dried rings where puddles stood on the dome
          const tide = sstep(0.04, 0.0, Math.abs(fbm3(x * 7, 2, z * 7, 3, 223) - 0.55)) * sstep(0.0, 0.25, 0.28 - Math.hypot(x, z));
          c = mix3(c, lin('#6d7a70'), tide * 0.22);
          // the key slot of the cover's lock (a recessed slot, 32 x 7 mm, dark inside)
          const sx = x - LBIN.slot.x, sz = z - LBIN.slot.z;
          const ca = Math.cos(0.4), sa = Math.sin(0.4);
          const lx = sx * ca - sz * sa, lz = sx * sa + sz * ca;
          const sd = Math.max(Math.abs(lx) - 0.016, Math.abs(lz) - 0.0035);
          if (sd < 0.004) {
            const hole = sstep(0.0006, -0.0006, sd), rim = sstep(0.004, 0.0, sd) * (1 - hole);
            c = mix3(c, [0.006, 0.008, 0.007], hole);
            c = mix3(c, grime, rim * 0.35);
            h -= 0.002 * hole;
            gb.ao[k] *= 1 - 0.6 * hole;
            rough = rough + (0.8 - rough) * hole;
          }
        }
      }
      // under the lid's edge and under the bead: a dirty shadow line
      if (isWall(k) && y > 0.9) c = mix3(c, grime, sstep(0.905, 0.925, y) * 0.25);
      // rain runs: from the lid's rim and from each opening's sill down the wall, thin and matt
      if (isWall(k) && y > 0.31) {
        const { da } = lbinNearestOpen(a);
        const s = da * Rm;
        const underOpen = sstep(0.16, 0.1, Math.abs(s)) * sstep(LBIN.open.y0 + 0.005, LBIN.open.y0 - 0.02, y);
        const run = sstep(0.64, 0.8, fbm3(a * 45, y * 1.2, 1, 3, 225)) * sstep(0.31, 0.6, y) * (0.35 + underOpen);
        c = mix3(c, lin('#20322b'), run * 0.1);
        rough += run * 0.12;
        // sticky brown drips from what was pushed through the openings
        const drip = underOpen * sstep(0.62, 0.82, fbm3(s * 70, y * 3, 5, 3, 227)) * sstep(0.35, LBIN.open.y0, y);
        c = mix3(c, lin('#3b2e1c'), drip * 0.5);
        rough = rough + (0.25 - rough) * drip * 0.5;
        // the emblem under each opening: a moulded ring with a crest, only in the relief
        const ey = y - LBIN.emblem.y, er = Math.hypot(s, ey), E = LBIN.emblem.r;
        if (er < E + 0.004) {
          const ring = sstep(0.0035, 0.0015, Math.abs(er - E + 0.004)) * 0.8 + sstep(0.003, 0.001, Math.abs(er - E + 0.013)) * 0.5;
          // crest: a stylised tree (trunk and three lobes) and a band, invented, no real logo
          const lobe = (cx: number, cy: number, r: number) => sstep(r + 0.0015, r, Math.hypot(s - cx, ey - cy));
          const crest = Math.max(lobe(0, 0.012, 0.013), lobe(-0.012, 0.0, 0.01), lobe(0.012, 0.0, 0.01), sstep(0.0035, 0.0025, Math.abs(s)) * sstep(-0.026, -0.024, ey) * sstep(0.0, -0.002, ey), sstep(0.0015, 0.0005, Math.abs(ey + 0.027)) * sstep(0.03, 0.028, Math.abs(s)));
          const emb = clamp01(ring + crest * 0.9);
          h += 0.0006 * emb;
          c = mix3(c, tealSun, emb * 0.08);
          rough -= emb * 0.06;
        }
      }
      // the opening's cut edge: scuffed pale by everything pushed through it
      if (isRev(k)) {
        const sc = sstep(0.4, 0.75, fbm3(x * 90, y * 90, z * 90, 3, 229));
        c = mix3(c, scuffC, 0.25 + sc * 0.4);
        rough += 0.1 + sc * 0.2;
      }
      // the base: kicked, splashed, damp at the foot; grime gathers under the bead
      if (isBase(k) || (isWall(k) && y < 0.31)) {
        const foot = sstep(0.06, 0.0, y) * (0.5 + 0.5 * fbm3(a * 20, y * 40, 2, 3, 231));
        c = mix3(c, lin('#1b231c'), foot * 0.55);
        rough += foot * 0.25;
        const splash = sstep(0.16, 0.02, y) * sstep(0.45, 0.7, fbm3(x * 50, y * 50, z * 50, 3, 233));
        c = mix3(c, lin('#5d5a4e'), splash * 0.3);
        if (isBase(k)) {
          const under = sstep(0.215, 0.245, y) * (0.5 + 0.5 * fbm3(a * 30, 4, 1, 2, 235));
          c = mix3(c, grime, under * 0.45);
          // horizontal kick scuffs at shoe height
          const kick = sstep(0.04, 0.2, y) * sstep(0.66, 0.76, fbm3(a * 3, y * 160, 7, 3, 237)) * sstep(0.55, 0.75, fbm3(a * 2.5, 1, 9, 2, 238));
          c = mix3(c, scuffC, kick * 0.22);
          rough += kick * 0.2;
          h -= kick * 0.00004;
        }
      }
      // the bead's underside holds dirt, its crown is rubbed brighter
      if (isWall(k) && y < 0.305) {
        c = mix3(c, grime, sstep(-0.2, -0.9, up) * 0.35);
        c = mix3(c, tealSun, sstep(0.004, 0.0, Math.abs(Math.hypot(x, z) - 0.315)) * 0.25);
      }
      // a few long slanting scratches on the wall, catching the light
      if (isWall(k) || isBase(k)) {
        const sc = sstep(0.9, 0.915, vnoise3(a * 18 + y * 50, a * 2 - y * 4, 3, 239)) * sstep(0.62, 0.78, fbm3(a * 2, y * 3, 4, 2, 240));
        c = mix3(c, scuffC, sc * 0.25);
        h -= sc * 0.00008;
        rough += sc * 0.15;
      }
      // white flecks, dark specks, knocks
      const f = flecks.v[k];
      if (f > 0.1) {
        const t = sstep(0.1, 0.5, f);
        c = mix3(c, white, t * (isLid(k) ? 0.75 : 0.85));
        rough += t * 0.35;
        h += 0.00006 * t;
      }
      const sp = specks.v[k];
      if (sp > 0.1) {
        const t = sstep(0.1, 0.45, sp);
        c = mix3(c, [0.05, 0.045, 0.035], t * 0.6);
        h -= 0.0002 * t;
      }
      const kn = knocks.v[k];
      if (kn > 0.1) {
        const t = sstep(0.1, 0.4, kn);
        c = mix3(c, scuffC, t * 0.5);
        h -= 0.00015 * t;
        rough += t * 0.2;
      }
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(rough);
      L.height[k] = h;
      L.metal[k] = 0;
    } else if (isWallIn(k) || isLidIn(k) || isBaseIn(k)) {
      // inside the mouldings: the same plastic, unweathered, grimy low down
      const n = fbm3(x * 10, y * 10, z * 10, 3, 241);
      let c = mix3(teal, [0.01, 0.012, 0.01], 0.25 + 0.2 * n);
      if (isBaseIn(k)) c = mix3(c, lin('#24231c'), 0.6 + 0.3 * n);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = 0.55 + 0.2 * n;
      L.metal[k] = 0;
      gb.ao[k] *= 0.85;
    } else if (isBag(k)) {
      // grey refuse bag: thin film, sharp crinkles over soft folds, a soft sheen
      const f1 = Math.abs(fbm3(x * 34 + z * 19, y * 12, z * 34 - x * 15, 3, 243) - 0.5) * 2;
      const f2 = Math.abs(fbm3(x * 140, y * 70, z * 140, 2, 245) - 0.5) * 2;
      const fold = (1 - f1) * (1 - f1);
      L.height[k] = 0.0018 * fold + 0.0005 * (1 - f2);
      const g = 0.16 + 0.07 * fold;
      const c = mix3([g, g * 1.01, g * 0.98], [0.1, 0.095, 0.085], clamp01(sstep(0.6, 0.35, y) * 0.6));
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(0.55 + 0.25 * f2);
      L.metal[k] = 0;
    } else if (isDish(k)) {
      // pressed stainless: the flange bright and scratched round, the bowl ashy, the hole black
      const dx = x - LBIN.dish.x, dz = z - LBIN.dish.z, r = Math.hypot(dx, dz), da = Math.atan2(dx, dz);
      const ly = y - LBIN.dish.y;
      const brush = vnoise3(r * 2400, da * 3, 1, 247) - 0.5;
      let c: [number, number, number] = [0.56 + brush * 0.06, 0.56 + brush * 0.06, 0.55 + brush * 0.06];
      let rough = 0.3 + brush * 0.06, metal = 1, h = brush * 0.000008;
      const n = fbm3(dx * 50, ly * 50, dz * 50, 4, 249);
      // round scratches from stubs ground on the flange
      const scr = sstep(0.8, 0.86, vnoise3(r * 900, da * 40, 2, 251)) * sstep(0.5, 0.7, fbm3(dx * 20, 1, dz * 20, 2, 252));
      c = mix3(c, [0.75, 0.75, 0.73], scr * 0.5);
      // tea-brown water stain and grime in the rolled edge and at the bowl's lip
      const edge = sstep(0.124, 0.13, r) + sstep(0.006, 0.0, Math.abs(r - 0.095)) * 0.6;
      c = mix3(c, lin('#4a3a28'), clamp01(edge) * 0.4 * (0.5 + n));
      // bowl: ash packed in, smears of tar, burnt stub ends
      if (r < 0.094 && ly < -0.001) {
        // mostly bare, wiped by rain: a grey ash film thickest low in the bowl, a few tar smears
        const ash = clamp01(-0.1 + 0.9 * n + sstep(0.07, 0.035, r) * 0.35) * 0.8;
        c = mix3(c, lin('#6a6862'), ash * 0.8);
        const tar = sstep(0.72, 0.8, fbm3(dx * 90, 3, dz * 90, 3, 253)) * 0.6;
        c = mix3(c, lin('#2c261c'), tar * 0.6);
        rough = clamp01(rough + ash * 0.5 + tar * 0.1);
        metal *= 1 - clamp01(ash * 0.9 + tar);
        h += (n - 0.5) * 0.0004;
      }
      // the drain hole and its throat
      if (r < 0.027 && ly < -0.032) {
        const t = sstep(0.027, 0.02, r) * sstep(-0.032, -0.038, ly);
        c = mix3(c, [0.006, 0.006, 0.006], t);
        rough = rough + (0.9 - rough) * t;
        metal *= 1 - t;
        gb.ao[k] *= 1 - 0.7 * t;
      }
      // dust on the flange
      if (ly > -0.001 && r > 0.094) {
        const dd = sstep(0.45, 0.8, n) * 0.5;
        c = mix3(c, lin('#7a776c'), dd);
        rough += dd * 0.4;
        metal *= 1 - dd * 0.8;
      }
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(rough);
      L.metal[k] = metal;
      L.height[k] = h;
    }
    void ao;
  }

  // the far level has no cut openings: paint them dark into the wall's unused texels
  {
    const r = R.wall;
    for (let py = r[1]; py < r[1] + r[3]; py++)
      for (let px = r[0]; px < r[0] + r[2]; px++) {
        const k = py * S + px;
        if (gb.mask[k]) continue;
        const u = (px + 0.5 - r[0]) / r[2], v = 1 - (py + 0.5 - r[1]) / r[3];
        const a = LBIN_SEAM + u * Math.PI * 2;
        // invert the wall's v to a height on the straight wall
        let lo = LBIN.wallY0, hi = LBIN.wallY1;
        for (let it = 0; it < 30; it++) { const mid = (lo + hi) / 2; if (lbinWallV(mid) < v) lo = mid; else hi = mid; }
        const y = (lo + hi) / 2;
        const { da } = lbinNearestOpen(a);
        if (lbinOpenSd(da * Rm, y) > 0.002) continue;
        gb.mask[k] = 1;
        gb.ao[k] = 0.3;
        const g = y < LBIN.open.y0 + 0.12 ? 0.12 : 0.012;
        L.col[k * 3] = g; L.col[k * 3 + 1] = g; L.col[k * 3 + 2] = g * 0.95;
        L.rough[k] = 0.8;
        L.metal[k] = 0;
        gb.mu[k] = gb.mv[k] = 0.002;
      }
  }
  return compose(gb, L, 'lbin');
}
