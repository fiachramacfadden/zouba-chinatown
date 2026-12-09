import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type * as THREE from 'three';
import { clamp01, fbm3, lin, mix3, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { paintCell } from '../cells';
import { aFrameGeometry, hangSignGeometry, SHOPSIGN_RECTS as R } from '../../../../src/game/objects/shopSigns';

// A-frame: satin-anodised aluminium snap profiles and square-tube legs with handling scuffs, dark
// rub marks low down, bright scratches and worn arrises; printed menu posters; the clear cover's
// smears and scratches (roughness only) in its own cell. Hanging light box:
// brushed aluminium frame, printed acrylic faces, galvanised arms and plates, rain runs.
const CJK = '"Noto Sans CJK SC", "Noto Sans SC", "WenQuanYi Zen Hei", "DejaVu Sans", sans-serif';
const MENU: [string, string, string][] = [
  ['海南鸡饭', 'Hainanese Chicken Rice', '6.50'], ['叻沙', 'Laksa', '7.00'], ['炒粿条', 'Char Kway Teow', '6.50'], ['福建虾面', 'Hokkien Prawn Mee', '7.00'],
  ['肉骨茶', 'Bak Kut Teh', '9.00'], ['沙爹 (十串)', 'Satay (10 sticks)', '9.00'], ['云吞面', 'Wanton Noodles', '6.00'], ['炒饭', 'Fried Rice', '6.00'],
];
const SETS: [string, string, string][] = [['A', '鸡饭 + 例汤 + 凉茶', '8.80'], ['B', '叻沙 + 咖椰吐司 + 咖啡', '9.80'], ['C', '肉骨茶 + 白饭 + 油条', '11.80']];

export function bake(): BakedImage[] {
  const at = (g: THREE.BufferGeometry, x: number, y: number) => { const c = g.clone(); c.deleteAttribute('duv'); c.translate(x, y, 0); return c; };
  const hs = hangSignGeometry(0);
  const geo = mergeGeometries([at(aFrameGeometry(0), 0, 0), at(hs.body, 4, 3.5), at(hs.faces, 4, 3.5)])!;
  const gb = surfaceData(geo, 1024, { rays: 20, aoDist: 0.15 });
  const L = newLayers(gb);
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const isBlack = any(R.frame), isRubber = inRect(gb, R.foot);
  const isAlu = any(R.body, R.cap), isZinc = any(R.arm, R.plate, R.bolt, R.conduit, R.back);
  const isSnap = inRect(gb, R.snap), isLeg = any(R.leg, R.stay, R.hinge);
  const dust = lin('#8c877f');
  paintedMetal(gb, L, { seed: 101, paint: [0.016, 0.016, 0.017], faded: [0.045, 0.045, 0.048], primer: [0.3, 0.3, 0.31], dust, gloss: 0.42, fade: 0.4, substrate: 'alu', dustAmt: 0.4, splash: 0.25, chips: 120, oldCoats: 0, area: 1.2, where: isBlack, wearBoost: (k) => (gb.pos[k * 3 + 1] < 0.3 ? 4 : 1) });
  paintedMetal(gb, L, { seed: 103, paint: [0.02, 0.02, 0.02], faded: [0.06, 0.06, 0.06], primer: [0.02, 0.02, 0.02], dust, gloss: 0.8, fade: 0.3, substrate: 'alu', dustAmt: 0.7, splash: 0.05, chips: 0, oldCoats: 0, area: 0.02, where: isRubber });
  bareMetal(gb, L, { where: isAlu, col: [0.66, 0.67, 0.68], rough: 0.36, seed: 6, tarnish: 0.45, brushed: 'y' });
  bareMetal(gb, L, { where: isZinc, col: [0.5, 0.52, 0.53], rough: 0.52, seed: 8, tarnish: 0.7 });
  // anodised aluminium of the stand (photo lamp_post_3.jpg, the silver stand's near leg, rows 890-1010: #727076 to #9a989b, a cool mid grey beside sunlit paving at #c4bfb9)
  bareMetal(gb, L, { where: (k) => isSnap(k) || isLeg(k), col: [0.7, 0.71, 0.72], rough: 0.4, seed: 12, tarnish: 0.5 });
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !(isSnap(k) || isLeg(k))) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    let c: [number, number, number] = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
    let rough = L.rough[k], metal = L.metal[k], h = L.height[k];
    const px = k % gb.S, py = Math.floor(k / gb.S);
    // extrusion lines along the bar (the die's fine drag marks), a hair of satin grain
    const line = vnoise3(px * 0.07, py * 2.3, 1, 311);
    h += (line - 0.5) * 0.000014;
    rough += (line - 0.5) * 0.08;
    const low = sstep(0.5, 0.05, y);
    // dark rub marks from shoes, kerbs and being carried: most on the bottom bar and the legs
    const rub = sstep(0.6, 0.74, fbm3(x * 22 + 3, y * 9, z * 22, 3, 301)) * (0.25 + 0.75 * low);
    c = mix3(c, [0.07, 0.07, 0.075], rub * 0.6);
    rough += rub * 0.28; metal *= 1 - rub * 0.55;
    // bright scratches through the anodising, short and mostly along the bars
    const scr = sstep(0.82, 0.88, fbm3(px * 0.035, py * 1.4, 5, 2, 303)) * sstep(0.45, 0.7, fbm3(x * 9, y * 9, z * 9, 2, 305));
    c = mix3(c, [0.88, 0.88, 0.89], scr * 0.6);
    rough -= scr * 0.16; h -= scr * 0.00002;
    // arrises rubbed bright; greasy hand marks on the top bar where it is lifted
    const worn = (gb.edge[k] < 0.0012 ? 1 - gb.edge[k] / 0.0012 : 0) * sstep(0.35, 0.6, fbm3(x * 40, y * 40, z * 40, 2, 307));
    c = mix3(c, [0.86, 0.86, 0.87], worn * 0.5);
    rough -= worn * 0.1;
    const hand = isSnap(k) ? sstep(1.1, 1.2, y) * sstep(0.5, 0.72, fbm3(x * 14, y * 30, z * 14, 3, 309)) : 0;
    c = mix3(c, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], hand * 0.5);
    rough += hand * 0.2;
    // street dust and splash low down
    const dusty = low * (0.3 + 0.7 * fbm3(x * 30, y * 30, z * 30, 3, 313));
    c = mix3(c, dust, dusty * 0.45);
    rough += dusty * 0.35; metal *= 1 - dusty * 0.6;
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = clamp01(rough); L.metal[k] = clamp01(metal); L.height[k] = h;
  }
  // the cut faces of the mitres and the shadowed backing behind each joint
  paintCell(gb, L, R.corner, 0.0005, 0.0005, (u, v) => ({ c: mix3([0.035, 0.035, 0.04], [0.09, 0.09, 0.095], fbm3(u * 20, v * 20, 1, 2, 315)), rough: 0.7, metal: 0.4, ao: 0.35 }));
  // cover sheet: clear anti-glare PVC. Only its roughness and relief are used (it is drawn as a
  // reflection over the poster): wiped smears, scuffs low down, a few long scratches, finger marks
  paintCell(gb, L, R.cover, 0.6 / R.cover[2], 0.9 / R.cover[3], (u, v) => {
    const smear = fbm3(u * 3 + Math.sin(v * 5) * 0.4, v * 3.5, 2, 4, 317);
    const lowS = sstep(0.55, 1.0, v) * (0.4 + 0.6 * fbm3(u * 14, v * 14, 4, 3, 319));
    const scratch = sstep(0.86, 0.9, fbm3(u * 60 + v * 25, v * 6, 6, 2, 321));
    const finger = sstep(0.7, 0.8, fbm3(u * 9, v * 9, 8, 3, 323)) * sstep(0.5, 0.0, v);
    return { c: [0.5, 0.5, 0.5], rough: 0.1 + 0.12 * smear + 0.3 * lowS + 0.35 * scratch + 0.18 * finger, metal: 0, h: -0.00002 * scratch + 0.000015 * (smear - 0.5) };
  });
  const header = (g: CanvasRenderingContext2D, W: number, title: string, sub: string) => {
    g.fillStyle = '#f5efe0'; g.fillRect(0, 0, W, 540);
    g.fillStyle = '#9c1c1c'; g.fillRect(0, 0, W, 86);
    g.fillStyle = '#f5e2a8'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `700 40px ${CJK}`; g.fillText(title, W / 2, 46);
    g.font = '600 17px "DejaVu Sans", Arial, sans-serif'; g.fillText(sub, W / 2, 72);
  };
  stamp(gb, L, R.poster, (g, W, H) => {
    header(g, W, '南洋小厨', 'NANYANG KITCHEN  ·  MENU');
    MENU.forEach(([cn, en, p], i) => {
      const y = 126 + i * 49;
      g.fillStyle = '#2a1a12'; g.textAlign = 'left';
      g.font = `700 22px ${CJK}`; g.fillText(cn, 22, y);
      g.font = '500 14px "DejaVu Sans", Arial, sans-serif'; g.fillStyle = '#5a4638'; g.fillText(en, 22, y + 18);
      g.textAlign = 'right'; g.fillStyle = '#9c1c1c'; g.font = '700 22px "DejaVu Sans", Arial, sans-serif'; g.fillText('$' + p, W - 22, y + 4);
      g.strokeStyle = 'rgba(90,70,56,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(22, y + 27); g.lineTo(W - 22, y + 27); g.stroke();
    });
    g.fillStyle = '#5a4638'; g.textAlign = 'center'; g.font = `500 13px ${CJK}`; g.fillText('价格已含消费税  Prices include GST', W / 2, H - 12);
  }, { rough: 0.16 });
  stamp(gb, L, R.posterB, (g, W, H) => {
    header(g, W, '今日套餐', "TODAY'S SET MEALS");
    SETS.forEach(([k, cn, p], i) => {
      const y = 150 + i * 118;
      g.fillStyle = '#9c1c1c'; g.beginPath(); g.arc(52, y + 8, 30, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f5efe0'; g.textAlign = 'center'; g.font = '700 34px "DejaVu Sans", Arial, sans-serif'; g.fillText(k, 52, y + 20);
      g.fillStyle = '#2a1a12'; g.textAlign = 'left'; g.font = `700 21px ${CJK}`; g.fillText(cn, 96, y + 4);
      g.fillStyle = '#9c1c1c'; g.font = '700 30px "DejaVu Sans", Arial, sans-serif'; g.fillText('$' + p, 96, y + 42);
    });
    g.fillStyle = '#5a4638'; g.textAlign = 'center'; g.font = `500 14px ${CJK}`; g.fillText('上午十一点至下午三点  11 am - 3 pm', W / 2, H - 14);
  }, { rough: 0.16 });
  // light box face: drawn lying on its side (the rect's width runs up the sign)
  stamp(gb, L, R.face, (g, W, H) => {
    g.fillStyle = '#1f3fae'; g.fillRect(0, 0, W, H);
    g.save();
    g.translate(0, H); g.rotate(-Math.PI / 2); // now x runs across the sign (0..H), y down the sign (0..W) from its top
    g.translate(H, 0); g.scale(-1, 1); g.translate(H, 0); g.scale(-1, 1);
    g.restore();
    // characters one under another down the sign = left to right along the rect, each turned upright
    const put = (ch: string, along: number, across: number, size: number, font: string, col: string) => {
      g.save(); g.translate(W - along, across); g.rotate(Math.PI / 2);
      g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${size}px ${font}`; g.fillText(ch, 0, 0); g.restore();
    };
    [...'同安堂凉茶铺'].forEach((ch, i) => put(ch, 110 + i * 132, H * 0.42, 118, `700 ${CJK}`.replace('700 ', '') , '#ffffff'));
    [...'TONG AN HERBAL TEA'].forEach((ch, i) => put(ch, 70 + i * 44, H * 0.85, 34, '"DejaVu Sans", Arial, sans-serif', '#ffffff'));
    put('48', 950, H * 0.5, 78, '"DejaVu Sans", Arial, sans-serif', '#ff3b3b');
  }, { rough: 0.2 });
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const poster = inRect(gb, R.poster)(k) || inRect(gb, R.posterB)(k), face = inRect(gb, R.face)(k);
    if (!poster && !face) continue;
    let c: [number, number, number] = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
    if (poster) {
      // sun-faded print, splash and dust low on the cover, fine scratches in the cover
      c = mix3(c, [0.8, 0.78, 0.72], 0.1 + 0.1 * fbm3(x * 4, y * 4, z * 4, 3, 5));
      const low = sstep(0.75, 0.3, y) * (0.3 + 0.7 * fbm3(x * 30, y * 30, z * 30, 3, 6));
      c = mix3(c, dust, low * 0.45);
      const scr = sstep(0.83, 0.86, fbm3(x * 300 + y * 40, y * 12, z, 2, 7));
      L.rough[k] = clamp01(0.55 + low * 0.3);
      void scr;
    } else {
      const yy = y - 3.5;
      const run = sstep(0.6, 0.82, fbm3(x * 40, 0.2, z * 3, 3, 9)) * sstep(0.2, 0.95, yy) * 0.3 + sstep(-0.8, -0.95, yy) * 0.25;
      c = mix3(c, [0.12, 0.11, 0.1], run);
      L.rough[k] = clamp01(0.2 + run * 0.6);
    }
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
  }
  return compose(gb, L, 'ssigns');
}
