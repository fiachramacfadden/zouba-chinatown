import { clamp01, fbm3, lin, mix3, sstep, surfaceData, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { KIOSK, KIOSK_RECTS as R, kioskGeometry } from '../../../../src/game/objects/kiosk';

// Kiosk frame: grey-white paint on the steel, flaking off in sheets to the dark old coat over the
// bottom metre and a half of the posts (as the 2025 photographs show), rust where it has reached
// the steel at the base plates, tape and sticker remains at hand height; a dark stained timber
// deck worn pale where people stand; white slat walls; dust and leaf litter on the roof; the
// printed fascia, the red unit plate.
export function bake(): BakedImage[] {
  const geo = kioskGeometry(0).frame;
  const gb = surfaceData(geo, 1024, { rays: 16, aoDist: 0.35 });
  const L = newLayers(gb);
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const isPost = any(R.post, R.postFR, R.postB);
  const isSteel = any(R.post, R.postFR, R.postB, R.beam, R.fascia, R.signBack, R.roof, R.soffit, R.mullion);
  const isDeck = any(R.deck, R.deckEdge), isSlat = inRect(gb, R.slat), isDark = any(R.lamp, R.arm), isBolt = inRect(gb, R.bolt), isRoof = inRect(gb, R.roof);
  const dust = lin('#8c877f');
  paintedMetal(gb, L, { seed: 81, paint: lin('#c3c3ba'), faded: lin('#cfcfc6'), primer: lin('#55595c'), dust, gloss: 0.5, fade: 0.4, substrate: 'iron', dustAmt: 0.45, splash: 0.5, chips: 30, oldCoats: 70, area: 30, where: isSteel, wearBoost: (k) => (gb.pos[k * 3 + 1] < 0.75 ? 7 : gb.pos[k * 3 + 1] < 1.3 ? 2 : 0.4) });
  paintedMetal(gb, L, { seed: 85, paint: [0.02, 0.02, 0.022], faded: [0.06, 0.06, 0.065], primer: [0.2, 0.2, 0.2], dust, gloss: 0.4, fade: 0.6, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 4, oldCoats: 0, area: 0.5, where: isDark });
  // the outer skin of the walls: sheet panels, a few knocks, dirt washed down from the roof edge
  paintedMetal(gb, L, { seed: 87, paint: lin('#d2d1c8'), faded: lin('#dad9d0'), primer: lin('#6a6e70'), dust, gloss: 0.45, fade: 0.5, substrate: 'iron', dustAmt: 0.6, splash: 0.6, chips: 2.5, oldCoats: 8, area: 16, where: inRect(gb, R.table) });
  bareMetal(gb, L, { where: isBolt, col: [0.5, 0.52, 0.53], rough: 0.5, seed: 4, tarnish: 0.8 });
  const set = (k: number, c: readonly number[]) => { L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2]; };
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isPost(k)) {
      // the top coat lets go in sheets: large ragged flakes, most below 1.5 m and along the arrises
      const low = sstep(1.7, 0.15, y), edge = gb.edge[k] < 0.012 ? 0.1 : 0;
      const f = fbm3(x * 16 + z * 9, y * 7, z * 16 - x * 5, 4, 101) + (fbm3(x * 70, y * 50, z * 70, 2, 102) - 0.5) * 0.18;
      const thr = 0.78 - low * 0.34 - edge;
      if (f > thr) {
        const deep = clamp01((f - thr) * 9);
        // the old coat is a dark blue-grey; near the base the steel itself shows and rusts
        const rust = clamp01(sstep(0.55, 0.14, y) * (fbm3(x * 40, y * 30, z * 40, 3, 103) * 1.6 - 0.35)) * deep;
        let c = mix3(lin('#4d5357'), lin('#3c4145'), fbm3(x * 25, y * 25, z * 25, 3, 104));
        c = mix3(c, mix3(lin('#6b3a22'), lin('#8a4a26'), fbm3(x * 90, y * 90, z * 90, 2, 105)), rust);
        const ao = 0.75 + 0.25 * gb.ao[k];
        set(k, [c[0] * ao, c[1] * ao, c[2] * ao]);
        L.rough[k] = 0.7 + rust * 0.25; L.metal[k] = 0; L.height[k] = -0.00035 * deep - rust * 0.0002;
      } else if (f > thr - 0.025) L.height[k] += 0.00012; // the lifting lip of the flake
      // rust weeping from the base plate
      const weep = sstep(0.2, 0.0, y - KIOSK.deck) * 0.5;
      if (weep > 0) set(k, mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], lin('#6e4426'), weep * fbm3(x * 60, y * 8, z * 60, 3, 106)));
      // what is left of notices: a band of brown parcel tape, a patch of paper and gum, clear tape gone yellow
      const front = gb.nor[k * 3 + 2] > 0.5, inner = Math.abs(gb.nor[k * 3]) > 0.5;
      const torn = fbm3(x * 120, y * 120, z * 120, 3, 107);
      if (x < 0 && z > 0 && y > 1.71 && y < 1.765 && torn > 0.34) { set(k, mix3(lin('#8b6b3d'), lin('#a5834f'), torn)); L.rough[k] = 0.3; L.height[k] = 0.00012; }
      if (x < 0 && z > 0 && front && y > 1.3 && y < 1.44 && Math.abs(x + KIOSK.W / 2) < 0.036) { const paper = torn > 0.52; set(k, paper ? lin('#d9d6c8') : mix3(lin('#a9a493'), lin('#8e8a7c'), torn)); L.rough[k] = paper ? 0.85 : 0.6; L.height[k] = paper ? 0.0001 : 0.00003; }
      if (x > 0 && z > 0 && (front || inner) && ((y > 1.52 && y < 1.545) || (y > 1.18 && y < 1.2)) && torn > 0.3) { set(k, mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], lin('#b89b4a'), 0.55)); L.rough[k] = 0.2; L.height[k] = 0.00006; }
    } else if (isRoof(k) && gb.nor[k * 3 + 1] > 0.7) {
      // the flat roof: dust settled in drifts, dried puddle rings, leaf litter against the back edge
      const drift = fbm3(x * 2.2, 0, z * 2.2, 4, 111), ring = Math.abs(fbm3(x * 1.1, 3, z * 1.1, 3, 112) - 0.5) < 0.012 ? 1 : 0;
      let c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], lin('#7d776b'), clamp01(0.35 + drift * 0.6));
      c = mix3(c, lin('#4a443a'), ring * 0.5);
      const leaf = fbm3(x * 55, 1, z * 55, 2, 113) > 0.74 - sstep(-1.0, -1.4, z) * 0.12;
      if (leaf) c = mix3(lin('#6b5a2e'), lin('#8a6a34'), fbm3(x * 200, 0, z * 200, 2, 114));
      set(k, c); L.rough[k] = 0.92; L.height[k] += leaf ? 0.0004 : drift * 0.0001;
    } else if (isDeck(k)) {
      // boards 140 mm wide running along the street, butt joints staggered, 4 mm gaps
      const bw = 0.14, row = Math.floor(z / bw), fz = z / bw - row;
      const joint = Math.abs(((x + row * 0.83) % 1.8 + 1.8) % 1.8 - 0.9) < 0.004;
      const gap = fz < 0.03 || joint;
      const grain = fbm3(x * 3, row * 7.7, z * 60, 4, 91);
      let c = mix3(lin('#33261d'), lin('#4a382b'), grain);
      // the stain is walked off in front of the racks and at the step
      const walk = clamp01(sstep(KIOSK.D / 2 - 0.2, KIOSK.D / 2 + 0.5, z) * (0.35 + 0.8 * fbm3(x * 1.3, 0, z * 2, 3, 92)) + sstep(0.9, 0.2, Math.hypot(x - 0.6, z - 0.4)) * 0.5);
      c = mix3(c, lin('#7c6a58'), walk * 0.7);
      const dirt = fbm3(x * 12, 1, z * 12, 4, 93);
      c = mix3(c, [0.09, 0.08, 0.07], sstep(0.5, 0.8, dirt) * 0.4);
      if (gap) c = [0.012, 0.011, 0.01];
      const ao = 0.75 + 0.25 * gb.ao[k];
      set(k, [c[0] * ao, c[1] * ao, c[2] * ao]);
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
      set(k, c);
      L.rough[k] = 0.55;
      L.metal[k] = 0;
      L.height[k] = groove ? -0.003 : 0;
    }
  }
  // fascia: invented shop, in the street's manner (red ground, leaves, white script, a strapline)
  for (const half of [0, 1]) stamp(gb, L, half ? R.signR : R.sign, (g, w1, H) => {
    const W = w1 * 2;
    g.translate(-half * w1, 0);
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, '#7d1016'); gr.addColorStop(0.5, '#b3161c'); gr.addColorStop(1, '#8a1218');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    for (const [cx, dir] of [[80, 1], [W - 70, -1]] as const) for (let i = 0; i < 9; i++) {
      g.save();
      g.translate(cx, H * 0.86);
      g.rotate((-1.3 + i * 0.33) * dir);
      g.fillStyle = i % 2 ? '#184d2b' : '#226b3a';
      g.beginPath(); g.ellipse(0, -30, 8, 34, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(10,40,20,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -60); g.stroke();
      g.restore();
    }
    // a sun and a line of shophouse roofs behind the name
    g.fillStyle = 'rgba(240,150,40,0.55)'; g.beginPath(); g.arc(W * 0.2, H * 1.0, 52, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f6f3ea';
    g.textAlign = 'center';
    g.font = 'italic 700 46px "DejaVu Sans", Arial, sans-serif';
    g.fillText('Nanyang Gift House', W * 0.47, H * 0.56);
    g.font = '600 18px "DejaVu Sans", Arial, sans-serif';
    g.fillText('Souvenirs  ·  Fans  ·  Lucky Charms  ·  Snacks', W * 0.47, H * 0.86);
    g.font = '700 28px "Noto Sans CJK SC", "Noto Sans SC", "WenQuanYi Zen Hei", sans-serif';
    g.fillStyle = '#f3d27a';
    g.fillText('南洋礼品屋', W * 0.855, H * 0.52);
    g.font = '600 13px "DejaVu Sans", Arial, sans-serif';
    g.fillText('EST. 1988', W * 0.855, H * 0.8);
  }, { rough: 0.32 });
  stamp(gb, L, R.plate, (g, W, H) => {
    g.fillStyle = '#c4212a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f4f2ec'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 26px "DejaVu Sans Condensed", Arial, sans-serif';
    g.fillText('PSSF-64', W / 2, H / 2 + 1);
  }, { rough: 0.4 });
  // weather on the fascia print: faded towards the top, a dirty drip line from the roof edge
  const isSign = any(R.sign, R.signR);
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !isSign(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1];
    const run = sstep(0.6, 0.82, fbm3(x * 18, 0.4, 2, 3, 97)) * sstep(2.5, 3.1, y) * 0.35;
    const c = mix3(mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], [0.75, 0.72, 0.68], 0.06 + 0.08 * sstep(2.6, 3.1, y)), [0.1, 0.09, 0.08], run);
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
  }
  return compose(gb, L, 'kiosk');
}
