import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp01, fbm3, lin, mix3, scatter, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { compose, inRect, newLayers, stamp } from '../finishes';
import { paintCell, type Px, type RGB } from '../cells';
import { RLANTERN as K, RLANTERN_RECTS as R, redLanternGeometry } from '../../../../src/game/objects/redLantern';

// Red barrel lantern for outdoors: a glossy red film stretched over upright wires. It gathers in
// fine pleats onto the ring at each end, shows the wires as ridges, chalks pink where the sun
// reaches, carries dust on its shoulder and dark runs below it. Gold-foiled collars, rubbed to the
// cream plastic on their beads; bare wire with a little rust; red cord, knot and tassel.

export function bake(): BakedImage[] {
  const strip = (g: THREE.BufferGeometry) => { const c = g.clone(); c.deleteAttribute('duv'); return c; };
  const gb = surfaceData(mergeGeometries([strip(redLanternGeometry('skin', 0)), strip(redLanternGeometry('trim', 0))])!, 1024, { rays: 24, aoDist: 0.5 });
  const L = newLayers(gb);
  const S = gb.S;
  const isSkin = inRect(gb, R.skin), isCap = inRect(gb, R.cap);
  const N = K.ribs, seg = (Math.PI * 2) / N;
  // photo (lamp_post_4.jpg, overcast): skin #7b0619 to #910e1e, sheen #b04a57: a crimson satin
  const red = lin('#860a17'), deep = lin('#52040e');
  const specks = scatter(gb, 60, 211, (k) => (isSkin(k) ? 1 : 0), (i) => 0.0015 + 0.004 * Math.pow((i * 0.754) % 1, 3), 0.7);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const a = Math.atan2(x, z), up = gb.nor[k * 3 + 1];
    if (isSkin(k)) {
      // Cloth (a rayon satin, dyed), not film: matt with a soft sheen, the weave in the shared
      // cloth tile (normal and roughness); here the weave's slubs and the dye's unevenness, the
      // seams, the gathers, and what a season outdoors does to it.
      const t = y / K.h;
      const aa = ((a - Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const panel = Math.floor(aa / seg);
      const d = (aa % seg) - seg / 2; // 0 between ribs, +-seg/2 on a wire
      const rr = Math.hypot(x, z);
      const wire = sstep(0.0045, 0.0012, (seg / 2 - Math.abs(d)) * rr);
      const end = Math.max(sstep(0.16, 0.0, t), sstep(0.84, 1.0, t));
      const pv = ((panel * 0.618) % 1) - 0.5; // each panel cut from a slightly different part of the bolt
      const n = fbm3(x * 9, y * 9, z * 9, 4, 213);
      let c: RGB = mix3(red, deep, clamp01(0.3 + 0.5 * n + pv * 0.25));
      let rough = 0.66 + 0.08 * fbm3(x * 40, y * 40, z * 40, 2, 215), h = 0;
      // weft slubs: short thicker threads across the panel, a shade lighter, catching light
      const slub = sstep(0.7, 0.85, vnoise3(a * rr * 35, y * 520, panel, 216)) * sstep(0.3, 0.6, vnoise3(a * rr * 6, y * 40, 2, 218));
      c = mix3(c, lin('#c0202c'), slub * 0.25);
      h += 0.00006 * slub;
      rough -= slub * 0.06;
      // wires under the cloth: a ridge, the cloth stretched paler and shinier over it, a shadowed fold beside
      h += 0.0011 * wire;
      c = mix3(c, lin('#b8303a'), wire * 0.25);
      rough -= wire * 0.08;
      // gathers: fine pleats running into each ring, soft creases across the slack panels
      const pleat = Math.sin(a * 150 + 3 * fbm3(a * 9, y * 6, 1, 2, 217));
      h += 0.0008 * pleat * end * end;
      c = mix3(c, deep, clamp01(-pleat) * end * 0.6);
      const crease = sstep(0.6, 0.72, fbm3(a * 7, y * 22, panel, 3, 219)) * (1 - end) * (1 - wire);
      h -= 0.0003 * crease;
      c = mix3(c, deep, crease * 0.3);
      // sewn seam where the sleeve is closed: stitched, the lap a double thickness, darker
      const sd = Math.abs((Math.abs(a) - Math.PI) * rr + 0.01);
      const lap = sstep(0.005, 0.002, sd);
      const stitch = lap * (Math.sin(y * 900) > 0.2 ? 1 : 0) * sstep(0.0012, 0.0004, Math.abs(sd - 0.0035));
      h += 0.0003 * lap + 0.0001 * stitch;
      c = mix3(c, deep, lap * 0.35);
      c = mix3(c, lin('#3a0a0c'), stitch * 0.5);
      // sun: the dye fades towards orange-pink on the sunny side and the upper half, panel by
      // panel and in vertical streaks along the warp; the side away from the sun stays deep
      const sunSide = Math.cos(a - 0.9);
      const sunny = clamp01(sstep(0.25, 0.95, t) * 0.55 + 0.6 * sstep(-0.3, 0.9, sunSide)) * (0.5 + 0.8 * fbm3(a * 2.2, y * 3, 5, 4, 221)) * (0.75 + 0.5 * (pv + 0.5)) * (0.75 + 0.5 * vnoise3(a * rr * 70, y * 3, 3, 222));
      c = mix3(c, lin('#b8463a'), clamp01(sunny) * 0.36);
      c = mix3(c, lin('#d77a6a'), clamp01(sunny - 0.75) * 0.5);
      rough += clamp01(sunny) * 0.12;
      const shade = sstep(0.1, -0.8, sunSide) * sstep(0.7, 0.2, t);
      c = mix3(c, lin('#55040c'), shade * 0.35);
      // rain: tide lines where water soaked in and dried, darker rims, paler inside
      const tide = fbm3(a * 3, y * 4, panel * 0.3, 3, 224);
      const tl = sstep(0.04, 0.0, Math.abs(tide - 0.58)) * sstep(0.2, 0.7, t) * sstep(0.4, 0.6, fbm3(a * 5, y * 5, 4, 2, 228));
      c = mix3(c, lin('#4e0a0c'), tl * 0.16);
      if (tide > 0.58) c = mix3(c, lin('#c4584a'), 0.08 * sstep(0.2, 0.7, t));
      // dust: settles on the shoulder and on every ledge the cloth makes (the top of each sag, the
      // gathers at the top ring), grey-brown, matt, thicker in the folds; dark runs from it
      const shoulder = sstep(0.1, 0.7, up) * (0.45 + 0.55 * fbm3(x * 30, y * 30, z * 30, 3, 223));
      const ledge = sstep(0.02, 0.3, up) * (1 - sstep(0.1, 0.7, up)) * 0.5 * fbm3(x * 60, y * 60, z * 60, 3, 226);
      c = mix3(c, lin('#867d70'), clamp01(shoulder * 0.7 + ledge));
      rough += clamp01(shoulder + ledge) * 0.25;
      const run = sstep(0.55, 0.78, fbm3(a * 34, y * 1.3, 7, 3, 225)) * sstep(0.2, 0.9, t) * (1 - sstep(0.0, 0.5, up)) * 0.5;
      c = mix3(c, [0.05, 0.03, 0.028], run * 0.45);
      const hem = sstep(0.1, 0.0, t) * (0.4 + 0.6 * fbm3(a * 20, y * 40, 9, 3, 227));
      c = mix3(c, [0.06, 0.035, 0.03], hem * 0.6);
      rough += hem * 0.15;
      if (specks.v[k] > 0.15) { c = mix3(c, [0.07, 0.055, 0.05], 0.7); rough = 0.85; }
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(rough); L.metal[k] = 0; L.height[k] = h;
    } else if (isCap(k)) {
      // pressed tin washed with gold lacquer, gone dull bronze outdoors (photo: #4a3527 in the
      // lantern's shade, #746457 where the sky reaches it); brighter only on the rubbed step edges
      const n = fbm3(x * 60, y * 60, z * 60, 3, 231);
      const worn = (gb.edge[k] < 0.0025 ? 1 - gb.edge[k] / 0.0025 : 0) * sstep(0.3, 0.6, fbm3(x * 45, y * 45, z * 45, 3, 233));
      const dusty = clamp01(sstep(0.2, 0.8, up) * 0.9 + (1 - gb.ao[k]) * 0.7) * (0.5 + 0.5 * n);
      let c: RGB = mix3(lin('#7a6040'), lin('#54402a'), n);
      // tarnish in blotches, darker runs down each tier
      const tarnish = sstep(0.4, 0.7, fbm3(x * 22, y * 22, z * 22, 4, 251));
      c = mix3(c, lin('#3f2e1c'), tarnish * 0.6);
      const runs = sstep(0.55, 0.8, fbm3(a * 40, y * 4, 3, 3, 253)) * (Math.abs(up) < 0.4 ? 1 : 0);
      c = mix3(c, lin('#2c2118'), runs * 0.45);
      // pressed flutes round each tier
      const reed = Math.sin(a * 72);
      const onBand = Math.abs(up) < 0.4 ? 1 : 0;
      c = mix3(c, lin('#3a2a18'), clamp01(-reed) * 0.3 * onBand);
      let metal = 0.55 * (1 - tarnish * 0.6), rough = 0.58 + 0.2 * n + 0.15 * tarnish;
      c = mix3(c, lin('#a08a5c'), worn * 0.6);
      metal = metal * (1 - worn) + 0.85 * worn;
      rough -= worn * 0.2;
      c = mix3(c, lin('#6f695e'), dusty * 0.65);
      metal *= 1 - dusty * 0.8;
      rough += dusty * 0.3;
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(rough); L.metal[k] = metal; L.height[k] = 0.0003 * reed * onBand;
    }
  }
  // one black brush-written character on the front (the photographs show a dark character on the
  // side of three of the five lanterns, too small to read: this one is a stand-in), rubbed thin
  stamp(gb, L, [R.skin[0] + R.skin[2] * 0.5 - 52, R.skin[1] + R.skin[3] * 0.5 - 26, 104, 52], (g, W, H) => {
    g.fillStyle = 'rgba(14,10,10,0.9)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.translate(W / 2, H / 2); g.scale(1.9, 1);
    g.font = '700 46px "AR PL UKai CN", "KaiTi", "Noto Serif CJK SC", "WenQuanYi Zen Hei", serif';
    g.fillText('\u798f', 0, 3);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      const px = ((i * 97) % 104), py = ((i * 61) % 52);
      g.fillStyle = `rgba(0,0,0,${0.15 + ((i * 13) % 10) / 22})`;
      g.fillRect(px, py, 1 + (i % 3), 1 + ((i * 7) % 4));
    }
  }, { rough: 0.6 });
  // inside seen through the mouths: unlit red film, nearly black
  paintCell(gb, L, R.inside, 0.001, 0.001, (u, v) => ({ c: mix3([0.03, 0.004, 0.004], [0.06, 0.008, 0.007], fbm3(u * 9, v * 9, 1, 3, 235)), rough: 0.7, ao: 0.4 }));
  // galvanised wire, dulled, rusting where the zinc has gone
  paintCell(gb, L, R.wire, 0.0008, 0.0003, (u, v) => {
    const rust = sstep(0.55, 0.75, fbm3(u * 30, v * 3, 2, 3, 237));
    return { c: mix3([0.42, 0.43, 0.43], [0.2, 0.09, 0.04], rust * 0.85), rough: 0.45 + rust * 0.4, metal: 1 - rust * 0.8 };
  });
  // twisted red cord
  const cordPx = (u: number, v: number, sd: number): Px => {
    const tw = Math.sin((u * 60 + v * 6) * Math.PI);
    return { c: mix3(lin('#a50f12'), lin('#6a0709'), clamp01(-tw) * 0.8 + 0.2 * fbm3(u * 20, v * 5, sd, 2, 239)), rough: 0.75, h: 0.00025 * tw };
  };
  paintCell(gb, L, R.cord, 0.0006, 0.0003, (u, v) => cordPx(u, v, 1));
  // the knot: cord woven over and under on the square
  paintCell(gb, L, R.knot, 0.0004, 0.0004, (u, v) => {
    const gx = u * 14, gy = v * 14;
    const over = (Math.floor(gx) + Math.floor(gy)) % 2 === 0;
    const fx = gx - Math.floor(gx) - 0.5, fy = gy - Math.floor(gy) - 0.5;
    const across = over ? fy : fx, along = over ? fx : fy;
    const round = Math.sqrt(Math.max(0, 1 - across * across * 4));
    const tw = Math.sin((along * 3 + across) * Math.PI * 2);
    return { c: mix3(lin('#ab1013'), lin('#5c0608'), clamp01(1 - round) * 0.8 + clamp01(-tw) * 0.25), rough: 0.72, h: 0.0006 * round * (0.7 + 0.3 * Math.cos(along * Math.PI)) + 0.00006 * tw };
  });
  // tassel threads: fine, upright, slightly uneven in dye, frayed and dusty at the ends
  paintCell(gb, L, R.skirt, 0.0002, 0.0003, (u, v) => {
    const th = vnoise3(u * 170, v * 2.2, 1, 241), th2 = vnoise3(u * 420, v * 6, 2, 243);
    const end = sstep(0.8, 1, v);
    let c: RGB = mix3(lin('#b01114'), lin('#650709'), th * 0.75);
    c = mix3(c, lin('#c85a50'), end * 0.25 * th2);
    return { c, rough: 0.68 + 0.1 * th2, h: 0.00018 * th + 0.00008 * th2 };
  });
  // bead and binding: gold foil like the collars
  paintCell(gb, L, R.bead, 0.0003, 0.0003, (u, v) => {
    const n = fbm3(u * 12, v * 12, 3, 3, 245), wrap = Math.sin(v * 60);
    return { c: mix3([0.78, 0.56, 0.2], [0.5, 0.33, 0.1], n * 0.6 + clamp01(-wrap) * 0.3), rough: 0.36 + 0.2 * n, metal: 0.9, h: 0.00008 * wrap };
  });
  return compose(gb, L, 'rlantern');
}
