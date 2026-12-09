import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lin, surfaceData, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { SIGNAL_RECTS as R, signalGeometry } from '../../../../src/game/objects/signalKit';

// Signal furniture: black polycarbonate housings greyed by the sun on top, dusty on every ledge
// and inside the cowls; hot-dip galvanised brackets and bands; a grey painted post chipped to
// zinc; the push button's printed plate. All four parts share the one atlas.

export function bake(): BakedImage[] {
  // the parts are baked together but apart in space, heads at their mounting height
  const place = (g: THREE.BufferGeometry, x: number, y: number) => {
    const c = g.clone();
    c.deleteAttribute('duv');
    c.translate(x, y, 0);
    return c;
  };
  const geo = mergeGeometries([place(signalGeometry('veh', 0), 0, 3.2), place(signalGeometry('ped', 0), 3, 2.4), place(signalGeometry('button', 0), 6, 1.1), place(signalGeometry('post', 0), 9, 0)])!;
  const gb = surfaceData(geo, 1024, { rays: 24, aoDist: 0.2 });
  const L = newLayers(gb);
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const isZinc = any(R.bracket, R.bolt, R.band, R.btnBack);
  const isPost = inRect(gb, R.post), isBox = inRect(gb, R.btnBox), isPlate = inRect(gb, R.btnPlate), isBtn = inRect(gb, R.btn);
  const isBlack = (k: number) => !isZinc(k) && !isPost(k) && !isBox(k) && !isPlate(k) && !isBtn(k);
  const dust = lin('#8c877f');
  paintedMetal(gb, L, { seed: 51, paint: [0.013, 0.013, 0.014], faded: [0.075, 0.076, 0.08], primer: [0.02, 0.02, 0.02], dust, gloss: 0.42, fade: 0.9, substrate: 'alu', dustAmt: 0.5, splash: 0, chips: 0, oldCoats: 0, area: 3, where: isBlack });
  bareMetal(gb, L, { where: isZinc, col: [0.52, 0.54, 0.55], rough: 0.52, seed: 7, tarnish: 0.6 });
  paintedMetal(gb, L, { seed: 53, paint: lin('#63676a'), faded: lin('#7d8183'), primer: lin('#9aa0a3'), dust, gloss: 0.4, fade: 0.5, substrate: 'zinc', dustAmt: 0.35, splash: 0.2, chips: 70, oldCoats: 200, area: 1.3, where: isPost, wearBoost: (k) => (gb.pos[k * 3 + 1] < 1.4 ? 2.5 : 0.6) });
  paintedMetal(gb, L, { seed: 55, paint: lin('#8a8e8f'), faded: lin('#9a9d9c'), primer: lin('#b9bcbd'), dust, gloss: 0.45, fade: 0.4, substrate: 'alu', dustAmt: 0.4, splash: 0, chips: 60, oldCoats: 0, area: 0.1, where: isBox });
  // the button: stainless cap polished by thumbs; the wait lamp shares its rect
  bareMetal(gb, L, { where: isBtn, col: [0.62, 0.62, 0.61], rough: 0.3, seed: 9, tarnish: 0.5 });
  // doors: seam, aperture, label (rbox strips: the +z face is the first cell of the top row)
  const door = (rect: readonly number[], w: number, d: number, h: number, ap: number, label: boolean) => {
    const fw = (w / (2 * (w + d))) * rect[2], fh = (h / (h + Math.max(w, d))) * rect[3];
    stamp(gb, L, [rect[0], rect[1], fw, fh], (g, W, H) => {
      const s = W / w; // pixels per metre
      g.strokeStyle = 'rgba(0,0,0,0.9)';
      g.lineWidth = 2;
      g.strokeRect(0.012 * s, 0.012 * s, W - 0.024 * s, H - 0.024 * s);
      g.fillStyle = 'rgba(6,6,7,1)';
      g.beginPath();
      g.arc(W / 2, H / 2, ap * s, 0, Math.PI * 2);
      g.fill();
      if (label) {
        // maker's label, bottom left of the door (a generic rating label; no real maker named)
        g.fillStyle = 'rgba(214,214,208,0.92)';
        g.font = `600 ${Math.max(5, Math.round(0.0075 * s))}px "DejaVu Sans", Arial, sans-serif`;
        g.textBaseline = 'alphabetic';
        g.beginPath(); g.arc(0.03 * s, H - 0.03 * s, 0.006 * s, 0, Math.PI * 2); g.fill();
        g.fillText('LED PEDESTRIAN SIGNAL', 0.04 * s, H - 0.031 * s);
        g.fillText('230V 50Hz  IP65', 0.04 * s, H - 0.021 * s);
      }
    }, { rough: 0.5 });
  };
  door(R.vehModule, 0.3, 0.19, 0.3, 0.1, false);
  door(R.pedModule, 0.34, 0.17, 0.306, 0.135, true);
  // push-button plate: white on blue, pictogram and instruction (generic; no photograph of the real one)
  stamp(gb, L, R.btnPlate, (g, W, H) => {
    g.fillStyle = '#1d4f9c';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f2f2ee';
    g.lineWidth = 3;
    g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#f2f2ee';
    g.textAlign = 'center';
    g.font = '700 21px "DejaVu Sans Condensed", Arial, sans-serif';
    g.fillText('PUSH BUTTON', W / 2, H * 0.44);
    g.font = '700 16px "DejaVu Sans Condensed", Arial, sans-serif';
    g.fillText('WAIT FOR GREEN MAN', W / 2, H * 0.53);
    g.font = '600 15px "DejaVu Sans", "Noto Sans CJK SC", sans-serif';
    g.fillText('WAIT', W / 2, H * 0.16);
    // arrow down to the button
    g.beginPath();
    g.moveTo(W / 2 - 16, H * 0.58); g.lineTo(W / 2 + 16, H * 0.58); g.lineTo(W / 2, H * 0.58 + 15); g.closePath();
    g.fill();
  }, { rough: 0.4 });
  return compose(gb, L, 'signal');
}
