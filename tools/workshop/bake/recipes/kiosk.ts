import { clamp01, fbm3, lin, mix3, sstep, surfaceData, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { KIOSK, KIOSK_RECTS as R, kioskGeometry } from '../../../../src/game/objects/kiosk';

// Kiosk structure: grey-white paint on the steel, peeling and scuffed dark in the bottom half
// metre of the posts; a dark stained timber deck worn pale where people stand; white slat walls
// with grooves; white racks; the printed fascia, the red unit plate and a yellow price ticket.
export function bake(): BakedImage[] {
  const geo = kioskGeometry(0).frame;
  const gb = surfaceData(geo, 1024, { rays: 16, aoDist: 0.35 });
  const L = newLayers(gb);
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const isSteel = any(R.post, R.beam, R.fascia, R.signBack, R.roof, R.soffit, R.mullion);
  const isWhite = any(R.rack, R.shelf, R.table);
  const isDeck = any(R.deck, R.deckEdge), isSlat = inRect(gb, R.slat), isDark = any(R.lamp, R.arm), isBolt = inRect(gb, R.bolt);
  const dust = lin('#8c877f');
  paintedMetal(gb, L, { seed: 81, paint: lin('#b4b6b1'), faded: lin('#c6c7c1'), primer: lin('#7b3f2c'), dust, gloss: 0.5, fade: 0.4, substrate: 'iron', dustAmt: 0.45, splash: 0.5, chips: 26, oldCoats: 60, area: 30, where: isSteel, wearBoost: (k) => (gb.pos[k * 3 + 1] < 0.75 ? 7 : gb.pos[k * 3 + 1] < 1.3 ? 2 : 0.4) });
  paintedMetal(gb, L, { seed: 83, paint: lin('#deddd6'), faded: lin('#e6e5df'), primer: lin('#9b9c98'), dust, gloss: 0.4, fade: 0.2, substrate: 'iron', dustAmt: 0.35, splash: 0.3, chips: 40, oldCoats: 0, area: 6, where: isWhite });
  paintedMetal(gb, L, { seed: 85, paint: [0.02, 0.02, 0.022], faded: [0.06, 0.06, 0.065], primer: [0.2, 0.2, 0.2], dust, gloss: 0.4, fade: 0.6, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 4, oldCoats: 0, area: 0.5, where: isDark });
  bareMetal(gb, L, { where: isBolt, col: [0.5, 0.52, 0.53], rough: 0.5, seed: 4, tarnish: 0.8 });
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isDeck(k)) {
      // boards 140 mm wide running along the street, butt joints staggered, 4 mm gaps
      const bw = 0.14, row = Math.floor(z / bw), fz = z / bw - row;
      const joint = Math.abs(((x + row * 0.83) % 1.8 + 1.8) % 1.8 - 0.9) < 0.004;
      const gap = fz < 0.03 || joint;
      const grain = fbm3(x * 3, row * 7.7, z * 60, 4, 91);
      let c = mix3(lin('#33261d'), lin('#4a382b'), grain);
      // the stain is walked off in front of the racks and at the step
      const walk = clamp01(sstep(KIOSK.D / 2 - 0.2, KIOSK.D / 2 + 0.5, z) * (0.35 + 0.8 * fbm3(x * 1.3, 0, z * 2, 3, 92)));
      c = mix3(c, lin('#7c6a58'), walk * 0.7);
      const dirt = fbm3(x * 12, 1, z * 12, 4, 93);
      c = mix3(c, [0.09, 0.08, 0.07], sstep(0.5, 0.8, dirt) * 0.4);
      if (gap) c = [0.012, 0.011, 0.01];
      L.col[k * 3] = c[0] * (0.75 + 0.25 * gb.ao[k]); L.col[k * 3 + 1] = c[1] * (0.75 + 0.25 * gb.ao[k]); L.col[k * 3 + 2] = c[2] * (0.75 + 0.25 * gb.ao[k]);
      L.rough[k] = clamp01(0.62 + walk * 0.2 + (grain - 0.5) * 0.2);
      L.metal[k] = 0;
      L.height[k] = gap ? -0.002 : (grain - 0.5) * 0.0005 + Math.sin(z * 900 + grain * 9) * 0.00008;
    } else if (isSlat(k)) {
      // white slat wall: a groove every 100 mm, yellowed, dust on each groove's lower lip
      const gy = (y / 0.1) % 1;
      const groove = gy < 0.12;
      let c = mix3(lin('#dcdbd2'), lin('#c9c5b4'), fbm3(x * 1.5, y * 1.5, z * 1.5, 3, 95));
      if (groove) c = mix3(c, [0.05, 0.05, 0.05], 0.85);
      else c = mix3(c, dust, sstep(0.3, 0.12, gy) * 0.3);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = 0.55;
      L.metal[k] = 0;
      L.height[k] = groove ? -0.003 : 0;
    }
  }
  // fascia: invented shop, in the street's manner (red ground, leaves, white script, a strapline)
  stamp(gb, L, R.sign, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, '#7d1016'); gr.addColorStop(0.5, '#b3161c'); gr.addColorStop(1, '#8a1218');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    // leaves at both ends
    for (const [cx, dir] of [[70, 1], [W - 60, -1]] as const) for (let i = 0; i < 7; i++) {
      g.save();
      g.translate(cx, H * 0.75);
      g.rotate((-1.2 + i * 0.4) * dir);
      g.fillStyle = i % 2 ? '#184d2b' : '#226b3a';
      g.beginPath(); g.ellipse(0, -44, 11, 46, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.fillStyle = '#f6f3ea';
    g.textAlign = 'center';
    g.font = 'italic 700 54px "DejaVu Sans", Arial, sans-serif';
    g.fillText('Nanyang Gift House', W * 0.41, H * 0.52);
    g.font = '600 24px "DejaVu Sans", Arial, sans-serif';
    g.fillText('Souvenir  ·  Chocolate  ·  Gift', W * 0.41, H * 0.8);
    g.font = '700 30px "Noto Sans CJK SC", "Noto Sans SC", "WenQuanYi Zen Hei", sans-serif';
    g.fillStyle = '#f3d27a';
    g.fillText('南洋', W * 0.88, H * 0.42);
    g.fillText('礼品屋', W * 0.88, H * 0.76);
  }, { rough: 0.32 });
  stamp(gb, L, R.plate, (g, W, H) => {
    g.fillStyle = '#c4212a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f4f2ec'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 26px "DejaVu Sans Condensed", Arial, sans-serif';
    g.fillText('PSSF-64', W / 2, H / 2 + 1);
  }, { rough: 0.4 });
  stamp(gb, L, R.tag, (g, W, H) => {
    g.fillStyle = '#f2d21c'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#16130c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 30px "DejaVu Sans Condensed", Arial, sans-serif';
    g.fillText('3 FOR $10', W / 2, H / 2 + 1);
  }, { rough: 0.5 });
  // weather on the fascia print: faded towards the top, a dirty drip line from the roof edge
  const isSign = inRect(gb, R.sign);
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !isSign(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1];
    const run = sstep(0.6, 0.82, fbm3(x * 18, 0.4, 2, 3, 97)) * sstep(2.5, 3.1, y) * 0.35;
    const c = mix3(mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.75, 0.72, 0.68], 0.06 + 0.08 * sstep(2.6, 3.1, y)), [0.1, 0.09, 0.08], run);
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
  }
  return compose(gb, L, 'kiosk');
}
