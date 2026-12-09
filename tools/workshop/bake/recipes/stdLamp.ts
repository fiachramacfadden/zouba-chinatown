import { clamp01, fbm3, hash3, lin, mix3, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { SLAMP_NUMBER, SLAMP_RECTS as R, SLAMP_SHAFT, stdLampGeometry } from '../../../../src/game/objects/stdLamp';

// Hot-dip galvanised octagonal column, colours from the columns in the background of the look-only
// vehicle photographs (docs/objects/notes/stdLamp.md): dull blue-grey zinc (#899596 on the lit flat,
// #717c81 on the next), each length a slightly different grey with its own spangle, the seam weld
// down one arris with its heat tint, white rust in soft patches and in runs under the joints, the
// foot painted black (#222c33) to 0.27 m, a maroon number label, rub rings and a left-over tie where
// banners were strapped on, tape and paper from old notices, dirt and scuffs in the bottom metre.
// The lantern is grey powder coat on cast aluminium with a smoke-blue photocell.
const ZINC: [number, number, number] = [0.3, 0.335, 0.35];
const wrapA = (d: number) => ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

export function bake(): BakedImage[] {
  const geo = stdLampGeometry(0, false);
  const gb = surfaceData(geo, 1024, { rays: 20, aoDist: 0.25 });
  const L = newLayers(gb);
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const isLan = any(R.lanTop, R.lanBot), isCell = any(R.cell), isLabel = any(R.label), isMortar = any(R.weld);
  const isZinc = (k: number) => !isLan(k) && !isCell(k) && !isLabel(k) && !isMortar(k);
  const isShaft = any(R.shaftLo, R.shaftHi, R.flange, R.collar, R.door);
  bareMetal(gb, L, { where: isZinc, col: ZINC, rough: 0.6, seed: 3, tarnish: 0.6 });
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !isZinc(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const a = Math.atan2(x, z), r = Math.hypot(x, z);
    const shaft = isShaft(k);
    let c: [number, number, number] = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
    let rough = L.rough[k], metal = L.metal[k] * 0.62, h = 0;
    // each length was dipped on its own: a different grey, and the upper one newer and bluer
    const len = y < SLAMP_SHAFT.base ? 0 : y < SLAMP_SHAFT.joint ? 1 : y < SLAMP_SHAFT.top ? 2 : 3;
    const tone = [0.9, 1.0, 1.08, 0.96][len];
    c = [c[0] * tone, c[1] * tone, c[2] * (tone + (len === 2 ? 0.03 : 0))];
    // spangle: zinc crystals a centimetre or two across, each its own grey and its own sheen;
    // larger and plainer on the upper length
    const sc = len === 2 ? 38 : 60;
    const jx = vnoise3(x * sc, y * sc, z * sc, 2) * 1.3, jy = vnoise3(x * sc, y * sc, z * sc, 5) * 1.3;
    const cell = hash3(Math.floor(a * r * sc + jx), Math.floor(y * sc + jy), len, 5);
    const sp = (cell - 0.5) * 0.038;
    c = [c[0] + sp, c[1] + sp, c[2] + sp * 1.05];
    rough = clamp01(rough + (cell - 0.5) * 0.1);
    // drainage runs frozen in the zinc (long, faint, down the length)
    h += (fbm3(a * r * 120, y * 4, len, 3, 21) - 0.5) * 0.00012;
    if (shaft) {
      // the seam weld runs down the arris between the -x and the -x/-z flats: a ground bead with
      // its heat tint (straw to blue-brown) either side, under the zinc
      const ds = Math.abs(wrapA(a + Math.PI / 2 + Math.PI / 8)) * r;
      if (ds < 0.022) {
        const bead = sstep(0.0035, 0.0015, ds);
        const tint = sstep(0.022, 0.004, ds) * (0.5 + 0.5 * fbm3(y * 14, 0, 1, 3, 22));
        c = mix3(c, [0.2, 0.185, 0.17], tint * 0.32);
        c = mix3(c, [0.36, 0.38, 0.4], bead * 0.5);
        h += bead * 0.0005 * (0.8 + 0.4 * vnoise3(y * 220, 0, 0, 23));
        rough = clamp01(rough + tint * 0.1 - bead * 0.1);
      }
      // joints: weld heat tint and dirt in the shoulder, white rust creeping from the lap, dark
      // water runs below
      for (const yj of [SLAMP_SHAFT.base, SLAMP_SHAFT.joint + 0.012]) {
        const d = y - yj;
        if (d > -0.9 && d < 0.07) {
          const heat = sstep(0.06, 0.0, Math.abs(d)) * (0.5 + 0.5 * fbm3(a * 6, yj, 2, 3, 24));
          c = mix3(c, [0.16, 0.15, 0.15], heat * 0.38);
          if (d < 0) {
            const t = -d / 0.9;
            const run = sstep(0.5, 0.75, fbm3(a * 11, yj * 3, 3, 3, 25)) * (1 - t) * (1 - t);
            const white = sstep(0.55, 0.78, fbm3(a * 7 + 3, yj * 5, 4, 3, 26)) * sstep(0.35, 0, t);
            c = mix3(c, [0.1, 0.1, 0.095], run * 0.5);
            c = mix3(c, [0.66, 0.67, 0.66], white * 0.6);
            rough = clamp01(rough + run * 0.2 + white * 0.3);
            metal *= 1 - white * 0.9;
            h += white * 0.00006;
          }
        }
      }
    }
    // white rust: soft powdery patches (more on the weather side and low down), pin-point bloom
    const wr = sstep(0.56, 0.8, fbm3(a * 2.2 + 1, y * 1.1, 3, 4, 11)) * (0.6 + 0.4 * Math.cos(a - 2.2)) * (y > SLAMP_SHAFT.top ? 0.5 : 1);
    const pin = sstep(0.8, 0.88, fbm3(x * 220, y * 220, z * 220, 2, 12)) * sstep(0.3, 0.7, fbm3(a * 3, y * 2, 7, 3, 13));
    const bloom = clamp01(wr * 0.5 + pin * 0.55);
    c = mix3(c, [0.62, 0.635, 0.63], bloom);
    rough = clamp01(rough + bloom * 0.3);
    metal *= 1 - bloom * 0.85;
    if (shaft) {
      // where banner straps and cable ties sat: a rubbed bright ring with a line of dirt above and
      // below it; one black tie is still there (cut short), a second has left only its shadow
      for (const [yt, w, kind] of [[2.02, 0.011, 0], [2.19, 0.0045, 1], [3.55, 0.011, 0], [3.71, 0.0045, 2], [5.1, 0.011, 0]] as const) {
        const d = Math.abs(y - yt - 0.004 * Math.sin(a * 1 + yt));
        if (d > w + 0.006) continue;
        if (kind === 1 && d < w) {
          c = [0.012, 0.012, 0.013]; rough = 0.45; metal = 0; h += 0.0011 * (1 - (d / w) ** 2);
        } else if (d < w) {
          const rub = 0.55 + 0.45 * fbm3(a * 20, yt, 0, 2, 31);
          c = mix3(c, kind === 2 ? [0.2, 0.2, 0.2] : [0.5, 0.53, 0.55], (kind === 2 ? 0.35 : 0.5) * rub);
          rough = clamp01(rough - (kind === 2 ? -0.1 : 0.16) * rub);
          if (kind !== 2) metal = Math.min(1, metal + 0.25 * rub);
        } else {
          c = mix3(c, [0.09, 0.085, 0.08], 0.4 * sstep(w + 0.006, w, d) * fbm3(a * 9, yt, 1, 2, 32));
        }
      }
      // the tail of the remaining tie
      if (Math.abs(wrapA(a - 2.1)) * r < 0.0028 && y > 2.19 && y < 2.225) { c = [0.012, 0.012, 0.013]; rough = 0.45; metal = 0; h += 0.0008; }
      // old notices: four tabs of clear tape gone yellow, a corner of paper under one, and the
      // cleaner rectangle the sheet kept dry (the -x flat, 1.22 to 1.52 m)
      {
        const u = wrapA(a + Math.PI / 2) * r, v = y - 1.37;
        if (Math.abs(u) < 0.036 && Math.abs(v) < 0.16) {
          const inSheet = Math.abs(u) < 0.031 && Math.abs(v) < 0.148;
          if (inSheet) c = mix3(c, [c[0] * 1.12, c[1] * 1.12, c[2] * 1.12], 0.5);
          for (const [tu, tv] of [[-0.02, 0.14], [0.02, 0.142], [-0.021, -0.14], [0.019, -0.138]]) {
            const du = Math.abs(u - tu), dv = Math.abs(v - tv);
            if (du < 0.012 && dv < 0.024 + 0.004 * fbm3(u * 300, v * 30, tu, 2, 41)) {
              const gone = fbm3(u * 160, v * 160, tv, 3, 42) > 0.62 ? 1 : 0;
              c = mix3(c, gone ? [0.2, 0.19, 0.17] : [0.42, 0.37, 0.24], gone ? 0.5 : 0.62);
              rough = gone ? 0.8 : 0.3; metal *= 0.3; h += gone ? 0.00002 : 0.00009;
              if (!gone && tv < 0 && tu < 0 && v > tv - 0.004) c = mix3(c, [0.62, 0.6, 0.54], 0.7);
            }
          }
        }
      }
      // a red and white inspection sticker on the +x flat just above the base length (as photographed)
      {
        const u = wrapA(a - Math.PI / 2) * r, v = y - 0.435;
        if (Math.abs(u) < 0.027 && Math.abs(v) < 0.017) {
          const edge = Math.min(0.027 - Math.abs(u), 0.017 - Math.abs(v));
          const worn = fbm3(u * 140, v * 140, 0, 3, 51);
          if (worn < 0.74 || edge > 0.006) {
            c = mix3(Math.abs(v) < 0.006 ? [0.72, 0.7, 0.66] : [0.52, 0.07, 0.06], [0.3, 0.27, 0.24], clamp01(worn - 0.2) * 0.7);
            rough = 0.5; metal = 0; h += 0.00008;
          }
        }
      }
    }
    // the bottom metre: splash, dog height, bicycle locks; bright scuffs at wheel and pedal height
    const low = sstep(1.1, 0.05, y);
    const dirt = clamp01(low * (0.2 + 0.7 * fbm3(a * 5, y * 9, 1, 4, 13)));
    c = mix3(c, [0.13, 0.12, 0.1], dirt * 0.5);
    const scuff = sstep(0.7, 0.8, fbm3(a * 3, y * 60, 2, 3, 14)) * sstep(0.28, 0.5, y) * sstep(1.2, 0.8, y);
    c = mix3(c, [0.56, 0.59, 0.6], scuff * 0.55);
    rough = clamp01(rough + dirt * 0.3 - scuff * 0.22);
    metal = clamp01(metal * (1 - dirt * 0.7) + scuff * 0.3);
    // the foot is painted black (bitumen) to about 0.27 m: a brushed, uneven top edge, the coat
    // worn through to zinc on the arrises, dusty and splashed
    const top = 0.27 + (fbm3(a * 3, 0, 1, 2, 61) - 0.5) * 0.02 + (vnoise3(a * r * 200, 0, 0, 62) - 0.5) * 0.006;
    if (shaft && y < top) {
      const thin = sstep(top - 0.012, top, y) * sstep(0.35, 0.6, vnoise3(a * r * 300, y * 25, 0, 63));
      const worn = (gb.edge[k] < 0.003 ? sstep(0.55, 0.75, fbm3(x * 50, y * 50, z * 50, 3, 64)) * 0.8 : 0) + sstep(0.8, 0.88, fbm3(a * 4, y * 30, 3, 3, 65)) * 0.7;
      const cover = clamp01(1 - thin * 0.8 - worn);
      const dusty = clamp01(sstep(0.14, 0.0, y) * 0.7 + 0.2 * fbm3(a * 8, y * 20, 5, 3, 66) + sstep(0.72, 0.82, fbm3(x * 280, y * 280, z * 280, 2, 67)) * 0.35);
      const black = mix3([0.016, 0.02, 0.024], [0.2, 0.185, 0.16], dusty * 0.6);
      c = mix3(c, black, cover);
      rough = rough + (0.5 + dusty * 0.35 - rough) * cover;
      metal *= 1 - cover;
      h += cover * 0.00012;
    }
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = clamp01(rough);
    L.metal[k] = clamp01(metal);
    L.height[k] += h;
  }
  // the door's joint: a dark line all round the plate, a little rust weeping from its bottom edge
  {
    const D = R.door;
    for (let py = 0; py < D[3]; py++)
      for (let px = 0; px < D[2]; px++) {
        const k = (D[1] + py) * gb.S + D[0] + px;
        if (!gb.mask[k]) continue;
        const e = Math.min(px, D[2] - 1 - px, py, D[3] - 1 - py);
        if (e < 3) { L.col[k * 3] = 0.02; L.col[k * 3 + 1] = 0.02; L.col[k * 3 + 2] = 0.02; L.rough[k] = 0.8; L.metal[k] = 0; L.height[k] -= 0.0006; }
        else if (py > D[3] - 30) { const w = (1 - (D[3] - py) / 30) * fbm3(px / 9, 0, 2, 2, 68) * 0.5; L.col[k * 3] += (0.2 - L.col[k * 3]) * w; L.col[k * 3 + 1] += (0.1 - L.col[k * 3 + 1]) * w; L.col[k * 3 + 2] += (0.05 - L.col[k * 3 + 2]) * w; }
      }
  }
  // mortar haunch: grey cement, dark where it meets the paving
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !isMortar(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const n = fbm3(x * 60, y * 60, z * 60, 4, 71);
    const c = mix3([0.2, 0.195, 0.18], [0.07, 0.066, 0.06], clamp01(0.2 + 0.5 * n + sstep(0.008, 0, y) * 0.5));
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = 0.9; L.metal[k] = 0;
    L.height[k] = (fbm3(x * 400, y * 400, z * 400, 3, 72) - 0.5) * 0.0006;
  }
  // number label: maroon enamel plate with a thin white line; the figures are decals
  paintedMetal(gb, L, { seed: 81, paint: lin('#4c161e'), faded: lin('#6a2c34'), primer: lin('#b9b6ae'), dust: lin('#8c877f'), gloss: 0.3, fade: 0.5, substrate: 'alu', dustAmt: 0.35, splash: 0, chips: 60, oldCoats: 0, area: 0.03, where: isLabel });
  stamp(gb, L, R.label, (g, w, h) => {
    // the outward face of the plate (see rbox: sides in a strip, +x second)
    const per = 2 * (0.0016 + SLAMP_NUMBER.w), x0 = (0.0016 / per) * w, fw = (SLAMP_NUMBER.w / per) * w, fh = h * (SLAMP_NUMBER.h / (SLAMP_NUMBER.h + SLAMP_NUMBER.w));
    g.strokeStyle = 'rgba(226,222,210,0.85)';
    g.lineWidth = 1.2;
    g.strokeRect(x0 + 2, 3, fw - 4, fh - 6);
  }, { rough: 0.45 });
  paintedMetal(gb, L, { seed: 61, paint: lin('#787f84'), faded: lin('#8e9497'), primer: lin('#a9adae'), dust: lin('#8c877f'), gloss: 0.42, fade: 0.6, substrate: 'alu', dustAmt: 0.45, splash: 0, chips: 4, oldCoats: 0, area: 0.6, where: isLan });
  paintedMetal(gb, L, { seed: 62, paint: lin('#4d6070'), faded: lin('#7d8a94'), primer: lin('#6b7a86'), dust: lin('#8c877f'), gloss: 0.25, fade: 0.7, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 0, oldCoats: 0, area: 0.02, where: isCell });
  // lantern: bird droppings on the crown, and the recess of the LED window underneath
  const topR = inRect(gb, R.lanTop), bot = inRect(gb, R.lanBot);
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (topR(k)) {
      const drop = sstep(0.8, 0.85, fbm3(x * 28, y * 5, z * 28, 3, 91)) * sstep(0.2, 0.9, gb.nor[k * 3 + 1]);
      const run = sstep(0.6, 0.8, fbm3(x * 90, y * 6, z * 9, 3, 92)) * (1 - Math.abs(gb.nor[k * 3 + 1])) * 0.5;
      const c = mix3(mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.08, 0.078, 0.07], run), [0.66, 0.65, 0.6], drop * 0.8);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(L.rough[k] + drop * 0.4 + run * 0.2);
    }
    if (bot(k)) {
      const px = ((k % gb.S) - R.lanBot[0]) / R.lanBot[2], py = (((k / gb.S) | 0) - R.lanBot[1]) / R.lanBot[3];
      if (px > 0.28 && px < 0.92 && Math.abs(py - 0.5) < 0.3) { L.col[k * 3] = 0.03; L.col[k * 3 + 1] = 0.032; L.col[k * 3 + 2] = 0.035; L.rough[k] = 0.3; L.metal[k] = 0; }
    }
  }
  const out = compose(gb, L, 'slamp');
  // ---- label figures 0-9: white enamel on the maroon plate, five to a row ---------------------------
  {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#e9e6da';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = '700 118px "DejaVu Sans Condensed", "Liberation Sans Narrow", "Arial Narrow", Arial, sans-serif';
    for (let d = 0; d < 10; d++) {
      g.save();
      g.beginPath(); g.rect((d % 5) * 51, Math.floor(d / 5) * 128, 51, 128); g.clip();
      g.translate((d % 5) * 51 + 25.5, Math.floor(d / 5) * 128 + 107);
      g.scale(0.72, 1);
      g.fillText(String(d), 0, 0);
      g.restore();
    }
    const id = g.getImageData(0, 0, 256, 256);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const k = (y * 256 + x) * 4;
        if (!id.data[k + 3]) continue;
        const chip = fbm3(x / 5, y / 5, 3, 3, 95) > 0.78 ? 0.25 : 1;
        const dirt = 1 - 0.2 * fbm3(x / 9, y / 9, 1, 3, 96);
        id.data[k] *= dirt; id.data[k + 1] *= dirt; id.data[k + 2] *= dirt * 0.97;
        id.data[k + 3] *= chip * 0.96;
      }
    g.putImageData(id, 0, 0);
    out.push({ file: 'slamp_digits_a.webp', canvas: c, quality: 0.92 });
  }
  return out;
}
