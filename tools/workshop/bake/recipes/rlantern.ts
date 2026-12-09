import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp01, fbm3, lin, mix3, scatter, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { compose, inRect, newLayers } from '../finishes';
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
  const red = lin('#b3120f'), deep = lin('#7c0a0b'), chalk = lin('#cf6a62');
  const specks = scatter(gb, 60, 211, (k) => (isSkin(k) ? 1 : 0), (i) => 0.0015 + 0.004 * Math.pow((i * 0.754) % 1, 3), 0.7);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const a = Math.atan2(x, z), up = gb.nor[k * 3 + 1];
    if (isSkin(k)) {
      const t = y / K.h;
      const d = (((a - Math.PI) % seg) + seg) % seg - seg / 2; // 0 between ribs, +-seg/2 on a wire
      const rr = Math.hypot(x, z);
      const wire = sstep(0.0045, 0.0012, (seg / 2 - Math.abs(d)) * rr);
      const end = Math.max(sstep(0.16, 0.0, t), sstep(0.84, 1.0, t));
      const n = fbm3(x * 9, y * 9, z * 9, 4, 213);
      let c: RGB = mix3(red, deep, 0.25 + 0.5 * n);
      let rough = 0.3 + 0.12 * fbm3(x * 40, y * 40, z * 40, 2, 215), h = 0;
      // wires under the film; the film dips a hair between them and is paler where it is stretched over one
      h += 0.0011 * wire;
      c = mix3(c, lin('#d23a30'), wire * 0.35);
      // gathers: fine pleats running into each ring, a few soft creases across the panels
      const pleat = Math.sin(a * 150 + 3 * fbm3(a * 9, y * 6, 1, 2, 217));
      h += 0.0007 * pleat * end * end;
      c = mix3(c, deep, clamp01(-pleat) * end * 0.55);
      const crease = sstep(0.62, 0.72, fbm3(a * 7, y * 26, 3, 3, 219)) * (1 - end) * (1 - wire);
      h -= 0.00025 * crease;
      c = mix3(c, deep, crease * 0.25);
      // the lap where the film is joined: one upright seam
      const lap = sstep(0.004, 0.001, Math.abs((Math.abs(a) - Math.PI) * rr + 0.01));
      h += 0.00025 * lap;
      c = mix3(c, deep, lap * 0.4);
      // sun: the upper half and one side chalk to pink and lose their gloss
      const sunny = clamp01(sstep(0.35, 0.95, t) * 0.7 + 0.45 * sstep(-0.2, 0.9, Math.cos(a - 0.9))) * (0.45 + 0.9 * fbm3(a * 2.2, y * 3, 5, 4, 221));
      c = mix3(c, chalk, clamp01(sunny) * 0.42);
      rough += clamp01(sunny) * 0.3;
      // dust on the shoulder; dark runs from it down the panels; a dirty hem at the bottom gathers
      const shoulder = sstep(0.15, 0.75, up) * (0.5 + 0.5 * fbm3(x * 30, y * 30, z * 30, 3, 223));
      c = mix3(c, lin('#8a8478'), shoulder * 0.55);
      rough += shoulder * 0.4;
      const run = sstep(0.55, 0.78, fbm3(a * 34, y * 1.3, 7, 3, 225)) * sstep(0.2, 0.9, t) * (1 - sstep(0.0, 0.5, up)) * 0.5;
      c = mix3(c, [0.05, 0.035, 0.03], run * 0.5);
      rough += run * 0.25;
      const hem = sstep(0.1, 0.0, t) * (0.4 + 0.6 * fbm3(a * 20, y * 40, 9, 3, 227));
      c = mix3(c, [0.06, 0.04, 0.035], hem * 0.6);
      rough += hem * 0.3;
      if (specks.v[k] > 0.15) { c = mix3(c, [0.07, 0.06, 0.055], 0.7); rough = 0.8; }
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(rough); L.metal[k] = 0; L.height[k] = h;
    } else if (isCap(k)) {
      // gold foil on moulded plastic: bright on the band, worn through on the beads, dull with dust above
      const n = fbm3(x * 60, y * 60, z * 60, 3, 231);
      const worn = (gb.edge[k] < 0.003 ? 1 - gb.edge[k] / 0.003 : 0) * sstep(0.35, 0.6, fbm3(x * 45, y * 45, z * 45, 3, 233));
      const dusty = clamp01(sstep(0.2, 0.8, up) * 0.8 + (1 - gb.ao[k]) * 0.6) * (0.5 + 0.5 * n);
      let c: RGB = mix3([0.78, 0.56, 0.2], [0.6, 0.4, 0.13], n);
      // fine reeding pressed into the band
      const reed = Math.sin(a * 96);
      const onBand = Math.abs(up) < 0.3 ? 1 : 0;
      c = mix3(c, [0.4, 0.26, 0.08], clamp01(-reed) * 0.25 * onBand);
      let metal = 0.92, rough = 0.34 + 0.15 * n;
      c = mix3(c, lin('#d9cfae'), worn * 0.85);
      metal *= 1 - worn * 0.9;
      rough += worn * 0.3;
      c = mix3(c, lin('#7d766a'), dusty * 0.6);
      metal *= 1 - dusty * 0.7;
      rough += dusty * 0.4;
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(rough); L.metal[k] = metal; L.height[k] = 0.00012 * reed * onBand;
    }
  }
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
