import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, lin, surfaceData, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { SIGNAL_REAL, SIGNAL_RECTS as R, signalGeometry } from '../../../../src/game/objects/signalKit';

// Signal furniture, as photographed (set3/push_button_signal, traffic_light_1): matt black
// housings a little greyed on top and dusty on the ledges; glossy black cowls; black powder-coated
// brackets with bright bolts; brass door screws; a bare galvanised post with spangle, white bloom
// and dirt near the ground; the labels (an invented maker) and the post's tag plate; the push
// button's printed plate (still unverified). All parts share the one atlas.

export function bake(): BakedImage[] {
  // the parts are baked together but apart in space, heads at their mounting height
  const place = (g: THREE.BufferGeometry, x: number, y: number) => {
    const c = g.clone();
    c.deleteAttribute('duv');
    c.translate(x, y, 0);
    return c;
  };
  const F = SIGNAL_REAL;
  const geo = mergeGeometries([
    place(signalGeometry('veh', 0, 3.55, { rPole: F.rPole, off: F.vehOff }), 0, 3.05),
    place(signalGeometry('ped', 0, 3.55, { rPole: F.rPole, off: F.pedOff }), 3, 2.3),
    place(signalGeometry('button', 0, 3.55, { rPole: F.rPole }), 6, 1.1),
    place(signalGeometry('post', 0, 3.55, { rPole: F.rPole }), 9, 0),
  ])!;
  const gb = surfaceData(geo, 1024, { rays: 24, aoDist: 0.2 });
  const L = newLayers(gb);
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const isZinc = any(R.bolt, R.band, R.btnBack);
  const isPost = any(R.postLow, R.postHigh, R.cap, R.tag);
  const isBrass = inRect(gb, R.brass);
  const isGloss = any(R.visorOut, R.visorIn, R.visorEdge);
  const isCoat = any(R.arm, R.bracket, R.cup, R.endPlate);
  const isBox = inRect(gb, R.btnBox), isPlate = inRect(gb, R.btnPlate), isBtn = inRect(gb, R.btn);
  const isLabel = any(R.label, R.pedLabel);
  const isMatt = (k: number) => !isZinc(k) && !isPost(k) && !isBrass(k) && !isGloss(k) && !isCoat(k) && !isBox(k) && !isPlate(k) && !isBtn(k);
  const dust = lin('#8c877f');
  // housings: matt black polycarbonate (#1b1b1c in the shade of photograph 05), chalking on top
  paintedMetal(gb, L, { seed: 51, paint: [0.011, 0.011, 0.012], faded: [0.05, 0.051, 0.054], primer: [0.02, 0.02, 0.02], dust, gloss: 0.56, fade: 0.75, substrate: 'alu', dustAmt: 0.45, splash: 0, chips: 0, oldCoats: 0, area: 3, where: isMatt });
  // cowls: the same black, glossy enough to carry the sky (photographs 01 and 05, the far heads)
  paintedMetal(gb, L, { seed: 57, paint: [0.008, 0.008, 0.009], faded: [0.03, 0.03, 0.032], primer: [0.02, 0.02, 0.02], dust, gloss: 0.14, fade: 0.2, substrate: 'alu', dustAmt: 0.3, splash: 0, chips: 0, oldCoats: 0, area: 1.2, where: isGloss });
  // brackets and end plates: black powder coat on steel, a few chips to zinc on the edges
  paintedMetal(gb, L, { seed: 59, paint: [0.012, 0.012, 0.013], faded: [0.04, 0.04, 0.042], primer: lin('#8f9496'), dust, gloss: 0.42, fade: 0.4, substrate: 'zinc', dustAmt: 0.4, splash: 0, chips: 50, oldCoats: 0, area: 0.25, where: isCoat });
  bareMetal(gb, L, { where: isZinc, col: [0.56, 0.58, 0.59], rough: 0.42, seed: 7, tarnish: 0.5 });
  bareMetal(gb, L, { where: isBrass, col: [0.72, 0.52, 0.2], rough: 0.38, seed: 11, tarnish: 0.35 });
  // post: hot-dip galvanised, never painted (#a3a8a8 in photograph 01): spangle in two sizes, pale
  // bloom in streaks down the pipe, a darker foot where the mop and the dogs reach
  bareMetal(gb, L, { where: isPost, col: [0.47, 0.5, 0.5], rough: 0.5, seed: 13, tarnish: 0.45 });
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !isPost(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const a = Math.atan2(x - 9, z);
    const sp = fbm3(a * 9, y * 14, 3.1, 3, 21), fine = fbm3(a * 40, y * 60, 1.7, 2, 22);
    const streak = fbm3(a * 14, y * 0.9, 7.7, 3, 23);
    const bloom = Math.max(0, streak - 0.52) * 2.2;
    const foot = Math.max(0, 1 - y / 0.45);
    const v = 0.82 + 0.3 * sp + 0.1 * fine + 0.35 * bloom - 0.35 * foot * (0.6 + 0.4 * fine);
    for (let c = 0; c < 3; c++) L.col[k * 3 + c] *= v * (c === 2 ? 1 + 0.03 * sp : 1);
    L.rough[k] = Math.min(1, Math.max(0.2, L.rough[k] - 0.14 * (sp - 0.5) + 0.3 * bloom + 0.25 * foot));
    L.metal[k] = Math.min(1, Math.max(0, L.metal[k] - 0.6 * bloom - 0.5 * foot * fine));
  }
  paintedMetal(gb, L, { seed: 55, paint: lin('#8a8e8f'), faded: lin('#9a9d9c'), primer: lin('#b9bcbd'), dust, gloss: 0.45, fade: 0.4, substrate: 'alu', dustAmt: 0.4, splash: 0, chips: 60, oldCoats: 0, area: 0.1, where: isBox });
  // the button: stainless cap polished by thumbs; the wait lamp shares its rect
  bareMetal(gb, L, { where: isBtn, col: [0.62, 0.62, 0.61], rough: 0.3, seed: 9, tarnish: 0.5 });
  // labels: white on black with a rounded corner frame; the maker is invented
  const label = (rect: readonly [number, number, number, number], ped: boolean) =>
    stamp(gb, L, rect, (g, W, H) => {
      g.fillStyle = '#08080a';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#e9e9e4';
      g.textBaseline = 'middle';
      if (ped) {
        g.strokeStyle = '#e9e9e4';
        g.lineWidth = 3;
        g.beginPath(); g.arc(22, H / 2, 12, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(22, H / 2, 4, 0, Math.PI * 2); g.fill();
        g.font = '700 17px "DejaVu Sans", Arial, sans-serif';
        g.fillText('Orbis Signal', 44, H * 0.33);
        g.font = '600 13px "DejaVu Sans", Arial, sans-serif';
        g.fillText('LED PED 230V IP65', 44, H * 0.7);
      } else {
        g.font = '700 25px "DejaVu Sans", Arial, sans-serif';
        g.textAlign = 'center';
        g.fillText('ORBIS traffic', W / 2, H / 2 + 1);
      }
    }, { rough: 0.35 });
  label(R.label, false);
  label(R.pedLabel, true);
  // the post's tag: aluminium plate, stamped number (invented), two rivet holes
  stamp(gb, L, R.tag, (g, W, H) => {
    g.fillStyle = '#c9ccc9';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#6e7272';
    g.lineWidth = 2;
    g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = '#25282a';
    g.textAlign = 'center';
    g.font = '700 26px "DejaVu Sans Mono", monospace';
    g.fillText('TS 4127', W / 2, H * 0.45);
    g.font = '700 20px "DejaVu Sans Mono", monospace';
    g.fillText('P3  N', W / 2, H * 0.8);
  }, { rough: 0.45, metal: 0.6 });
  // push-button plate: white on blue, pictogram and instruction (generic; no photograph of the real one)
  stamp(gb, L, R.btnPlate, (g, W, H) => {
    g.fillStyle = '#1d4f9c';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f2f2ee';
    g.lineWidth = 3;
    g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#f2f2ee';
    g.textAlign = 'center';
    g.font = '700 19px "DejaVu Sans Condensed", Arial, sans-serif';
    g.fillText('PUSH BUTTON', W / 2, H * 0.44);
    g.font = '700 14px "DejaVu Sans Condensed", Arial, sans-serif';
    g.fillText('WAIT FOR GREEN MAN', W / 2, H * 0.53);
    g.font = '600 14px "DejaVu Sans", "Noto Sans CJK SC", sans-serif';
    g.fillText('WAIT', W / 2, H * 0.16);
    // arrow down to the button
    g.beginPath();
    g.moveTo(W / 2 - 14, H * 0.58); g.lineTo(W / 2 + 14, H * 0.58); g.lineTo(W / 2, H * 0.58 + 13); g.closePath();
    g.fill();
  }, { rough: 0.4 });
  void isLabel;
  return compose(gb, L, 'signal');
}
