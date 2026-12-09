import { clamp01, fbm3, lin, mix3, sstep, surfaceData, toCanvas, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal } from '../finishes';
import { heritageLampGeometry, HLAMP_BASE_RECTS, HLAMP_DOOR, HLAMP_GLASS_RECTS, HLAMP_TOP_RECTS } from '../../../../src/game/objects/heritageLamp';

// Surfaces of the Chinatown heritage lamp post: olive-bronze enamel over red-oxide primer on the
// column, arms and cast base, chalked where the sun reaches, dusty on ledges, chipped to primer and
// rust near the ground; black enamel on the lantern roof and frame; white enamel reflector; zinc
// bands and rods; a wrap of white tape under the outrigger and old tape adhesive lower down. The
// panes are clear glass with a film of dust and dirt along the beads; the post number is stencilled.

const OLIVE = { paint: lin('#47453a'), faded: lin('#69665a'), primer: lin('#6e4534'), dust: lin('#8c877f') };
const BLACK = { paint: [0.012, 0.012, 0.013] as [number, number, number], faded: [0.03, 0.031, 0.034] as [number, number, number], primer: lin('#45423f'), dust: lin('#8c877f') };

export function bake(): BakedImage[] {
  const out: BakedImage[] = [];
  // ---- bottom metre --------------------------------------------------------------------------
  {
    const geo = heritageLampGeometry('base', 0, true);
    const gb = surfaceData(geo, 1024, { rays: 28, aoDist: 0.22 });
    const L = newLayers(gb);
    const D = HLAMP_DOOR;
    paintedMetal(gb, L, {
      seed: 11, ...OLIVE, gloss: 0.34, fade: 0.5, substrate: 'iron', dustAmt: 0.42, splash: 0.18, chips: 80, oldCoats: 380, area: 1.1,
      // the plinth takes the knocks (trolleys, stock boxes, stall frames); so does the door rim
      wearBoost: (k) => {
        const y = gb.pos[k * 3 + 1];
        const onDoor = Math.abs(Math.atan2(gb.pos[k * 3], gb.pos[k * 3 + 2]) - D.a) < D.half + 0.03 && y > D.y0 - 0.01 && y < D.y1 + 0.01;
        return (y < 0.13 ? 5 : 1) * (onDoor ? 1.6 : 1);
      },
    });
    bareMetal(gb, L, { where: inRect(gb, HLAMP_BASE_RECTS.lockSocket), col: [0.42, 0.33, 0.17], rough: 0.45, seed: 3, tarnish: 1.0 });
    out.push(...compose(gb, L, 'hlamp_base'));
  }
  // ---- column, arms and lanterns ---------------------------------------------------------------
  {
    const geo = heritageLampGeometry('top', 0, true);
    const R = HLAMP_TOP_RECTS;
    const gb = surfaceData(geo, 1024, { rays: 24, aoDist: 0.25 });
    const L = newLayers(gb);
    const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
    const isBlack = any(R.roof, R.hip, R.soffit, R.frame, R.rail, R.tray, R.knob, R.cap, R.stem);
    const isZinc = any(R.rod, R.band, R.bolt);
    const isWhite = any(R.refl, R.holder);
    const isOlive = (k: number) => !isBlack(k) && !isZinc(k) && !isWhite(k);
    paintedMetal(gb, L, { seed: 23, ...OLIVE, gloss: 0.34, fade: 0.55, substrate: 'iron', dustAmt: 0.3, splash: 0, chips: 14, oldCoats: 110, area: 2.2, where: isOlive, wearBoost: (k) => (gb.pos[k * 3 + 1] < 2.3 ? 2.4 : 0.5) });
    paintedMetal(gb, L, { seed: 29, ...BLACK, gloss: 0.36, fade: 0.65, substrate: 'alu', dustAmt: 0.42, splash: 0, chips: 5, oldCoats: 40, area: 1.6, where: isBlack });
    paintedMetal(gb, L, { seed: 31, paint: lin('#cfcdc4'), faded: lin('#c2bdae'), primer: lin('#9a968c'), dust: lin('#6f6a5f'), gloss: 0.3, fade: 0.4, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 0, oldCoats: 0, area: 0.3, where: isWhite });
    bareMetal(gb, L, { where: isZinc, col: [0.5, 0.52, 0.53], rough: 0.5, seed: 5, tarnish: 0.7 });
    for (let k = 0; k < gb.S * gb.S; k++) {
      if (!gb.mask[k] || !isOlive(k)) continue;
      const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
      const a = Math.atan2(x, z);
      // rain streaks down the column from the joint, the clamp bands and the head casting
      for (const [y0, len, amt] of [[2.6, 0.5, 0.2], [2.69, 0.3, 0.16], [JY - 0.722, 0.55, 0.2], [JY - 0.135, 0.7, 0.22]] as const) {
        if (y > y0 || y < y0 - len) continue;
        const t = (y0 - y) / len;
        const st = sstep(0.5, 0.78, fbm3(a * 9, y0 * 3, 1.7, 3, 41)) * (1 - t) * (1 - t);
        const c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.13, 0.12, 0.1], st * amt * 2.2);
        L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
        L.rough[k] = clamp01(L.rough[k] + st * amt);
      }
      // a wrap of white tape under the outrigger band, two and a half turns, lifting at the end
      if (y > 2.612 && y < 2.652 && Math.hypot(x, z) < 0.07) {
        const edge = Math.min(y - 2.612, 2.652 - y) + (fbm3(a * 5, y * 90, 0, 2, 3) - 0.5) * 0.004;
        if (edge > 0) {
          const lap = sstep(0.0, 0.004, Math.abs(((y - 2.612) / 0.04 + a / 14) % 0.45 - 0.2));
          const grime = clamp01(0.25 + 0.9 * fbm3(a * 6, y * 30, 2, 4, 8) - 0.35 * lap);
          const c = mix3([0.62, 0.61, 0.57], [0.2, 0.18, 0.15], grime * 0.55);
          L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
          L.rough[k] = 0.42 + grime * 0.3;
          L.metal[k] = 0;
          L.height[k] = 0.0003 + 0.00012 * lap + (fbm3(a * 40, y * 300, 0, 2, 6) - 0.5) * 0.00008;
        }
      }
      // adhesive left by tape that once held notices: two dirty bands and a torn paper corner
      for (const [y0, h, a0, wA] of [[1.52, 0.048, 1.3, 1.5], [1.79, 0.048, 1.7, 1.2]] as const) {
        const da = Math.abs(((a - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (Math.abs(y - y0) > h / 2 || da > wA) continue;
        const torn = fbm3(a * 14, y * 160, 0, 3, 77 + y0);
        const edge = Math.min(1, (h / 2 - Math.abs(y - y0)) / 0.004, (wA - da) / 0.08);
        const amt = clamp01(edge) * sstep(0.38, 0.62, torn) * 0.5;
        const c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.3, 0.28, 0.23], amt);
        L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
        L.rough[k] = clamp01(L.rough[k] + amt * 0.5);
        L.height[k] += 0.00006 * amt;
      }
    }
    out.push(...compose(gb, L, 'hlamp_top'));
  }
  // ---- panes: clear glass, colour = what sits on it, alpha = how much of it ------------------------
  {
    const S = 256, G = HLAMP_GLASS_RECTS;
    const px = new Uint8ClampedArray(S * S * 4);
    const paint = (r: readonly number[], n: number, seed: number) => {
      const w = r[2] / n;
      for (let y = 0; y < r[3]; y++)
        for (let x = 0; x < r[2]; x++) {
          const pane = Math.floor(x / w), u = (x - pane * w + 0.5) / w, v = (y + 0.5) / r[3];
          const side = Math.min(u, 1 - u);
          const n1 = fbm3(x / 9 + pane * 31, y / 9, seed, 4, 5), n2 = fbm3(x / 2.2, y / 2.2, seed + 3, 2, 6);
          // dust film, dirt banked on the bottom bead and in the lower corners, runs from the top rail
          const run = sstep(0.55, 0.8, fbm3(x / 1.6 + pane * 13, y / 40, seed, 3, 7)) * sstep(0.75, 0.0, v) * 0.22;
          const bead = sstep(0.8, 1, v) * 0.55 + sstep(0.1, 0, side) * 0.3 * (0.4 + 0.6 * v) + sstep(0.06, 0, v) * 0.25;
          const speck = n2 > 0.86 ? 0.25 : 0;
          const film = clamp01(0.07 + 0.1 * n1 + run + bead * (0.5 + 0.9 * n1) + speck * sstep(0.5, 1, v));
          const c = mix3([0.55, 0.56, 0.55], [0.16, 0.14, 0.11], clamp01(bead * 1.3 + run));
          const k = ((r[1] + y) * S + r[0] + x) * 4;
          px[k] = Math.pow(c[0], 1 / 2.2) * 255; px[k + 1] = Math.pow(c[1], 1 / 2.2) * 255; px[k + 2] = Math.pow(c[2], 1 / 2.2) * 255;
          px[k + 3] = film * 255;
        }
    };
    paint(G.pane, 4, 1);
    paint(G.low, 4, 9);
    out.push({ file: 'hlamp_glass_a.webp', canvas: toCanvas(px, S), quality: 0.92 });
  }
  // ---- stencilled figures 0-9: off-white spray through a bridged stencil, thin in places -----------
  {
    const W = 512, H = 512;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    for (let d = 0; d < 10; d++) {
      const x0 = (d % 4) * 128 + 14, y0 = Math.floor(d / 4) * 170;
      g.save();
      g.beginPath(); g.rect(x0, y0, 100, 170); g.clip();
      g.font = '700 150px "DejaVu Sans Condensed", "Liberation Sans Narrow", "Arial Narrow", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      // overspray under the stencil edge, then the figure
      g.shadowColor = 'rgba(222,219,205,0.5)';
      g.shadowBlur = 5;
      g.fillStyle = '#dedbcd';
      g.fillText(String(d), x0 + 50, y0 + 140);
      g.shadowBlur = 0;
      g.fillText(String(d), x0 + 50, y0 + 140);
      // stencil bridges
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      g.fillRect(x0 + 47, y0, 6, 170);
      g.restore();
    }
    const id = g.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const k = (y * W + x) * 4;
        if (!id.data[k + 3]) continue;
        // sprayed thin: the coat breaks up in speckle, and wears where hands and stock rub
        const thin = 0.62 + 0.38 * fbm3(x / 11, y / 11, 3, 3, 21);
        const speck = fbm3(x / 1.3, y / 1.3, 7, 2, 22) > 0.72 - 0.25 * (1 - thin) ? 0.35 : 1;
        const worn = sstep(0.66, 0.8, fbm3(x / 30, y / 18, 5, 3, 23));
        id.data[k + 3] = id.data[k + 3] * clamp01(thin * speck * (1 - worn * 0.8)) * 0.93;
        const dirt = 1 - 0.18 * fbm3(x / 6, y / 6, 9, 3, 24);
        id.data[k] *= dirt; id.data[k + 1] *= dirt; id.data[k + 2] *= dirt * 0.97;
      }
    g.putImageData(id, 0, 0);
    out.push({ file: 'hlamp_digits_a.webp', canvas: c, quality: 0.92 });
  }
  return out;
}

const JY = 4.15;
