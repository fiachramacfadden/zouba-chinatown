import { clamp01, fbm3, lin, mix3, surfaceData, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { KFIT_FACES as F, KFIT_RECTS as R, kioskGeometry } from '../../../../src/game/objects/kiosk';

// Kiosk fittings: black pegboards with their holes, the black cloth behind the fans, white
// cupboards and counter, the red plastic stool, the grey cash box, the cream wall fan with its
// chromed guard, white LED battens, switch, socket, conduit and cables, the white rack, a laminate
// table, woven baskets, the black spinner, chromed grid and rails, cartons, webbing, a blue tub.
type Rc = readonly [number, number, number, number];
export function bake(): BakedImage[] {
  const geo = kioskGeometry(0).fit;
  const gb = surfaceData(geo, 1024, { rays: 12, aoDist: 0.3 });
  const L = newLayers(gb);
  const any = (...rs: Rc[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const dust = lin('#8c877f');
  const plain = (where: (k: number) => boolean, hex: string, rough: number, o: { noise?: number; dust?: number; metal?: number } = {}) => {
    const col = lin(hex);
    for (let k = 0; k < gb.S * gb.S; k++) {
      if (!gb.mask[k] || !where(k)) continue;
      const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
      const n = fbm3(x * 14, y * 14, z * 14, 3, 41), fine = fbm3(x * 90, y * 90, z * 90, 2, 42);
      const shade = (0.72 + 0.28 * gb.ao[k]) * (1 + (n - 0.5) * (o.noise ?? 0.12));
      let c: [number, number, number] = [col[0] * shade, col[1] * shade, col[2] * shade];
      const lie = clamp01(gb.nor[k * 3 + 1]) * (o.dust ?? 0.25) * (0.5 + n);
      const grime = gb.crease[k] < 0.006 ? 0.25 : 0;
      c = mix3(mix3(c, dust, lie), [0.05, 0.045, 0.04], grime);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(rough + lie * 0.4 + (fine - 0.5) * 0.1);
      L.metal[k] = o.metal ?? 0;
      L.height[k] = (fine - 0.5) * 0.00002;
    }
  };
  // white painted steel: cupboards, counter, rack, shelves, battens
  paintedMetal(gb, L, { seed: 71, paint: lin('#deddd6'), faded: lin('#e8e6de'), primer: lin('#9b9c98'), dust, gloss: 0.42, fade: 0.2, substrate: 'iron', dustAmt: 0.4, splash: 0.35, chips: 30, oldCoats: 0, area: 9, where: any(R.cabinet, R.counter, R.rack, R.shelf, R.wallshelf, R.batten, R.topper) });
  paintedMetal(gb, L, { seed: 73, paint: lin('#4c5a66'), faded: lin('#5d6a74'), primer: lin('#8a8f94'), dust, gloss: 0.5, fade: 0.2, substrate: 'iron', dustAmt: 0.3, splash: 0, chips: 60, oldCoats: 0, area: 0.3, where: inRect(gb, R.till) });
  paintedMetal(gb, L, { seed: 75, paint: [0.02, 0.02, 0.022], faded: [0.05, 0.05, 0.055], primer: [0.2, 0.2, 0.2], dust, gloss: 0.45, fade: 0.4, substrate: 'iron', dustAmt: 0.4, splash: 0.2, chips: 20, oldCoats: 0, area: 1.5, where: inRect(gb, R.spin) });
  bareMetal(gb, L, { where: any(R.grid, R.fanWire, R.chain), col: [0.62, 0.63, 0.65], rough: 0.3, seed: 5, tarnish: 0.5 });
  bareMetal(gb, L, { where: inRect(gb, R.angle), col: [0.5, 0.52, 0.53], rough: 0.55, seed: 6, tarnish: 0.8 });
  plain(inRect(gb, R.cloth), '#141316', 0.95, { noise: 0.5, dust: 0.1 });
  plain(inRect(gb, R.stool), '#c22a25', 0.38, { noise: 0.08, dust: 0.3 });
  plain(inRect(gb, R.fanBody), '#e4e1d6', 0.4, { dust: 0.5 });
  plain(inRect(gb, R.fanBlade), '#8fb6d6', 0.25, { noise: 0.05, dust: 0.35 });
  plain(any(R.box, R.clip, R.cable), '#e9e8e2', 0.45, { dust: 0.4 });
  plain(inRect(gb, R.conduit), '#b9bbb8', 0.55, { dust: 0.4 });
  plain(inRect(gb, R.table), '#bcb7aa', 0.5, { noise: 0.2 });
  plain(inRect(gb, R.carton), '#b08a5a', 0.85, { noise: 0.25 });
  plain(inRect(gb, R.strap), '#d8d2c4', 0.85, { noise: 0.2 });
  plain(inRect(gb, R.tub), '#2c5fa8', 0.4, { dust: 0.3 });
  plain(inRect(gb, R.bags), '#e9e6de', 0.3, { noise: 0.3, dust: 0.05 });
  plain(inRect(gb, R.calc), '#2b2d31', 0.5);
  const isPeg = any(R.peg1, R.peg2, R.peg3), isPeg3 = inRect(gb, R.peg3), isBasket = inRect(gb, R.basket), isCarton = inRect(gb, R.carton), isBags = inRect(gb, R.bags), isTable = inRect(gb, R.table);
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isPeg(k)) {
      // hardboard pegboard, black: holes on a 25.4 mm grid, scuffs where hooks have been moved
      const a = isPeg3(k) ? z : x, P = 0.0254;
      const dx = a / P - Math.round(a / P), dy = y / P - Math.round(y / P), d = Math.hypot(dx, dy) * P;
      const hole = d < 0.0032;
      const n = fbm3(a * 9, y * 9, 0, 4, 51), scuff = clamp01((fbm3(a * 40, y * 14, 1, 3, 52) - 0.62) * 5);
      let c = mix3(lin('#1b1b1d'), lin('#2b2a2c'), n);
      c = mix3(c, lin('#55534f'), scuff * 0.5);
      if (hole) c = [0.004, 0.004, 0.004];
      L.col[k * 3] = c[0] * (0.7 + 0.3 * gb.ao[k]); L.col[k * 3 + 1] = c[1] * (0.7 + 0.3 * gb.ao[k]); L.col[k * 3 + 2] = c[2] * (0.7 + 0.3 * gb.ao[k]);
      L.rough[k] = hole ? 0.9 : 0.5 + n * 0.2 + scuff * 0.2; L.metal[k] = 0; L.height[k] = hole ? -0.0015 : 0;
    } else if (isBasket(k)) {
      // woven plastic rattan: strands over and under
      const t = (x + z) * 70, v = y * 110, wv = Math.sin(t * Math.PI) * Math.sin(v * Math.PI);
      const c = mix3(lin('#8a6a3c'), lin('#c9a56a'), clamp01(0.5 + wv * 0.6 + (fbm3(x * 30, y * 30, z * 30, 2, 53) - 0.5) * 0.4));
      L.col[k * 3] = c[0] * (0.6 + 0.4 * gb.ao[k]); L.col[k * 3 + 1] = c[1] * (0.6 + 0.4 * gb.ao[k]); L.col[k * 3 + 2] = c[2] * (0.6 + 0.4 * gb.ao[k]);
      L.rough[k] = 0.55; L.metal[k] = 0; L.height[k] = wv * 0.0008;
    } else if (isCarton(k)) {
      // corrugated board: flutes showing faintly, a band of brown tape over the flaps
      const fl = Math.sin(y * 900) * 0.00006, tape = Math.abs(gb.nor[k * 3 + 1]) > 0.7 && Math.abs(((z + 0.25) % 0.5) - 0.25) < 0.03;
      L.height[k] += fl;
      if (tape) { const c = lin('#8a6a3a'); L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2]; L.rough[k] = 0.25; }
    } else if (isBags(k)) {
      // a block of thin carrier bags: red print on white film, edges of the stack showing as lines
      const stripe = Math.sin(y * 60) > 0.2 && Math.abs(gb.nor[k * 3]) > 0.5;
      if (stripe) { const c = lin('#c4171d'); L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2]; }
      L.height[k] += Math.sin(y * 1500) * 0.00005 + (fbm3(x * 40, y * 40, z * 40, 3, 55) - 0.5) * 0.0008;
    } else if (isTable(k)) {
      // laminate: ring marks and worn patches
      const w = clamp01((fbm3(x * 5, y * 5, z * 5, 4, 56) - 0.55) * 4);
      L.rough[k] = clamp01(L.rough[k] + w * 0.25);
    }
  }
  // cupboard doors: four pairs along the back cabinet, with pulls; panels and a kick strip on the counter
  stamp(gb, L, F.cabinetFront, (g, W, H) => {
    g.strokeStyle = 'rgba(40,40,38,0.75)'; g.lineWidth = 1.2;
    for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo((i / 8) * W, 2); g.lineTo((i / 8) * W, H - 5); g.stroke(); }
    g.strokeRect(0.5, 1.5, W - 1, H - 6);
    g.fillStyle = 'rgba(30,30,30,0.8)'; g.fillRect(0, H - 5, W, 5);
    g.fillStyle = '#9a9c9f'; for (let i = 0; i < 8; i++) g.fillRect((i / 8) * W + (i % 2 ? 4 : W / 8 - 8), H * 0.3, 3, 10);
  }, { rough: 0.45 });
  for (const r of [F.counterSide, F.counterEnd]) stamp(gb, L, r, (g, W, H) => {
    g.strokeStyle = 'rgba(40,40,38,0.7)'; g.lineWidth = 1.2; g.strokeRect(4, 6, W - 8, H - 22);
    if (W > 150) { g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(W / 2, H - 16); g.stroke(); g.fillStyle = '#f2d21c'; g.fillRect(W * 0.6, H * 0.2, 44, 30); g.fillStyle = '#16130c'; g.font = '700 11px "DejaVu Sans Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('NO REFUND', W * 0.6 + 22, H * 0.2 + 13); g.fillText('AFTER SALE', W * 0.6 + 22, H * 0.2 + 25); }
    g.fillStyle = 'rgba(30,30,30,0.8)'; g.fillRect(0, H - 12, W, 12);
  }, { rough: 0.45 });
  stamp(gb, L, R.topper, (g, W, H) => {
    g.fillStyle = '#f6e04a'; g.fillRect(0, 0, W, H); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = '#c4171d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 26px "DejaVu Sans", Arial, sans-serif'; g.fillText('KEYRINGS', W / 2, H * 0.34); g.font = '700 30px "DejaVu Sans", Arial, sans-serif'; g.fillText('1 FOR $2', W / 2, H * 0.7);
  }, { rough: 0.5 });
  return compose(gb, L, 'kfit');
}
