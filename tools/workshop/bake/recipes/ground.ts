import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp01, fbm3, hash3, lin, mix3, scatter, sstep, surfaceData, vnoise3, type BakedImage, type GBuf } from '../core';
import { compose, inRect, newLayers, stamp, type Layers } from '../finishes';
import { COVER, GROUND_RECTS as R, GULLY, groundGeometry, ISLAND_BOLLARD, KERB, STEEL_BOLLARD, TACTILE, type GroundPart } from '../../../../src/game/objects/groundKit';

// Ground furniture: one atlas for the bollards, tactile tiles, kerb units, gully and access cover.
// Everything is painted from the texel's position in metres, so the patterns (panel studs, the
// bollard's diagonal band, tyre marks along a kerb) are true to size whatever the texel density.

type V3 = [number, number, number];
type Sel = (k: number) => boolean;

/** Cast or precast concrete: sand and stones, pin holes, damp and dirt in the low places, broken arrises. */
function concrete(gb: GBuf, L: Layers, o: { where: Sel; seed: number; tone?: V3; dark?: number; chips?: number; area: number; off: V3 }) {
  const tone = o.tone ?? lin('#a8a49a');
  const holes = scatter(gb, Math.round(80 * o.area), o.seed + 1, (k) => (o.where(k) ? 1 : 0), (i) => 0.0022 + 0.004 * Math.pow(hash3(i, 2, 5, o.seed), 3), 0.5);
  const chips = scatter(gb, Math.round((o.chips ?? 30) * o.area), o.seed + 2, (k) => (o.where(k) && gb.edge[k] < 0.004 ? 1 : 0), (i) => 0.004 + 0.012 * Math.pow(hash3(i, 3, 6, o.seed), 2), 0.7);
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !o.where(k)) continue;
    const x = gb.pos[k * 3] - o.off[0], y = gb.pos[k * 3 + 1] - o.off[1], z = gb.pos[k * 3 + 2] - o.off[2];
    const up = gb.nor[k * 3 + 1];
    let c: V3 = [...tone];
    // batches and weathering: broad tone changes, then the sand, then single stones
    const broad = fbm3(x * 3.1, y * 3.1, z * 3.1, 3, o.seed);
    c = mix3(c, [tone[0] * 0.72, tone[1] * 0.72, tone[2] * 0.7], sstep(0.35, 0.75, broad) * 0.6);
    const sand = vnoise3(x * 700, y * 700, z * 700, o.seed + 3) - 0.5;
    c = [c[0] * (1 + sand * 0.2), c[1] * (1 + sand * 0.2), c[2] * (1 + sand * 0.2)];
    const stone = vnoise3(x * 190, y * 190, z * 190, o.seed + 4);
    if (stone > 0.8) c = mix3(c, hash3(Math.floor(x * 190), Math.floor(y * 190), Math.floor(z * 190), 3) > 0.5 ? [0.32, 0.3, 0.28] : [0.09, 0.09, 0.09], (stone - 0.8) * 2.2);
    let h = (fbm3(x * 260, y * 260, z * 260, 2, o.seed + 5) - 0.5) * 0.00035;
    let rough = 0.9;
    if (holes.v[k] > 0.1) { c = mix3(c, [0.05, 0.05, 0.045], 0.7 * sstep(0.1, 0.5, holes.v[k])); h -= 0.0009 * sstep(0.1, 0.6, holes.v[k]); }
    // damp and dirt: creases, hollows, and the foot of anything standing
    const low = clamp01((1 - gb.ao[k]) * 1.5) + (gb.crease[k] < 0.012 ? (1 - gb.crease[k] / 0.012) * 0.5 : 0);
    const dirt = clamp01(low * (0.5 + 0.9 * fbm3(x * 40, y * 40, z * 40, 3, o.seed + 6))) * (o.dark ?? 1);
    c = mix3(c, [0.06, 0.055, 0.045], dirt * 0.75);
    // rain: dark runs down upright faces, a paler washed top
    if (Math.abs(up) < 0.6) {
      const run = sstep(0.5, 0.78, fbm3(x * 55, y * 2.5, z * 55, 3, o.seed + 7));
      c = mix3(c, [0.1, 0.095, 0.085], run * 0.35 * (o.dark ?? 1));
    }
    if (chips.v[k] > 0.15) {
      const d = sstep(0.15, 0.5, chips.v[k]);
      h -= 0.002 * d;
      c = mix3(c, [tone[0] * 1.12, tone[1] * 1.1, tone[2] * 1.05], d * 0.5);
    }
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = rough;
    L.metal[k] = 0;
    L.height[k] = h;
  }
}

/** A coat of road paint over what is already there: worn through on tops and arrises, flaking at the foot. */
function roadPaint(gb: GBuf, L: Layers, o: { where: Sel; seed: number; col: V3; aged: V3; wear: number; area: number; off: V3; tyres?: boolean }) {
  const flakes = scatter(gb, Math.round(90 * o.area * o.wear), o.seed + 1, (k) => (o.where(k) ? 1 + (gb.edge[k] < 0.006 ? 8 : 0) + sstep(0.05, 0, gb.pos[k * 3 + 1] - o.off[1]) * 5 : 0), (i) => 0.003 + 0.02 * Math.pow(hash3(i, 7, 1, o.seed), 3), 0.8);
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !o.where(k)) continue;
    const x = gb.pos[k * 3] - o.off[0], y = gb.pos[k * 3 + 1] - o.off[1], z = gb.pos[k * 3 + 2] - o.off[2];
    const up = gb.nor[k * 3 + 1];
    // how much paint is left: thin and speckled on the trafficked top, whole on the face
    const grit = vnoise3(x * 520, y * 520, z * 520, o.seed + 2);
    const patch = fbm3(x * 9, y * 9, z * 9, 3, o.seed + 3);
    let cover = 1;
    cover -= sstep(0.3, 0.95, up) * o.wear * sstep(0.25 + 0.3 * (1 - patch), 0.9, grit) * 0.95;
    if (gb.edge[k] < 0.008) cover -= (1 - gb.edge[k] / 0.008) * o.wear * sstep(0.35, 0.7, fbm3(x * 30, y * 30, z * 30, 2, o.seed + 4));
    if (flakes.v[k] > 0.2) cover -= sstep(0.2, 0.32, flakes.v[k]);
    cover = clamp01(cover);
    if (cover <= 0.02) continue;
    let c = mix3(o.col, o.aged, clamp01(fbm3(x * 4, y * 4, z * 4, 3, o.seed + 5) * 1.6 - 0.35) * 0.8);
    // dirt washed down the face, a dark line where the road meets it
    const run = sstep(0.45, 0.75, fbm3(x * 60, y * 3, z * 60, 3, o.seed + 6)) * (1 - Math.abs(up));
    c = mix3(c, [0.11, 0.1, 0.09], run * 0.12 + sstep(0.03, 0, y) * 0.45);
    if (o.tyres && up < 0.5) {
      // tyre walls rub the face: long black smears at 40 to 110 mm
      const band = sstep(0.03, 0.06, y) * sstep(0.125, 0.09, y);
      const smear = sstep(0.55, 0.75, fbm3(x * 5, y * 70, 3, 3, o.seed + 7)) * sstep(0.4, 0.6, fbm3(x * 2.2, 1, 2, 2, o.seed + 8));
      c = mix3(c, [0.03, 0.03, 0.03], band * smear * 0.75);
    }
    const base: V3 = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
    const out = mix3(base, c, cover);
    L.col[k * 3] = out[0]; L.col[k * 3 + 1] = out[1]; L.col[k * 3 + 2] = out[2];
    L.rough[k] = L.rough[k] + (0.62 - L.rough[k]) * cover;
    L.height[k] += 0.00025 * cover;
  }
}

/** Hot-dip galvanised steel: spangle, white bloom, dirt low down, rust where the zinc is gone. */
function galvanised(gb: GBuf, L: Layers, o: { where: Sel; seed: number; off: V3; rust?: (x: number, y: number, z: number, k: number) => number; dirtBelow?: number }) {
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !o.where(k)) continue;
    const x = gb.pos[k * 3] - o.off[0], y = gb.pos[k * 3 + 1] - o.off[1], z = gb.pos[k * 3 + 2] - o.off[2];
    const cell = hash3(Math.floor(x * 46 + vnoise3(x * 40, y * 40, z * 40, 2) * 1.3), Math.floor(y * 38 + vnoise3(x * 40, y * 40, z * 40, 3) * 1.3), Math.floor(z * 46 + vnoise3(x * 40, y * 40, z * 40, 4) * 1.3), o.seed);
    let g = 0.43 + (cell - 0.5) * 0.085;
    let c: V3 = [g, g * 1.02, g * 1.04];
    const bloom = sstep(0.52, 0.8, fbm3(x * 7, y * 4, z * 7, 4, o.seed + 1)) * 0.4;
    c = mix3(c, [0.6, 0.61, 0.6], bloom);
    const low = o.dirtBelow ? sstep(o.dirtBelow, 0, y) : 0;
    const dirt = clamp01(low * (0.3 + 0.8 * fbm3(x * 14, y * 14, z * 14, 3, o.seed + 2)) + clamp01((1 - gb.ao[k]) * 1.4) * 0.8 + (gb.crease[k] < 0.006 ? 0.5 : 0));
    c = mix3(c, [0.13, 0.115, 0.095], dirt * 0.7);
    const r = o.rust ? clamp01(o.rust(x, y, z, k)) : 0;
    const rn = fbm3(x * 300, y * 300, z * 300, 2, o.seed + 3);
    c = mix3(c, mix3([0.19, 0.075, 0.028], [0.07, 0.032, 0.016], rn), r);
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = clamp01(0.5 + (cell - 0.5) * 0.12 + bloom * 0.3 + dirt * 0.35 + r * 0.4);
    L.metal[k] = clamp01(1 - bloom * 0.7 - dirt * 0.8 - r);
    L.height[k] = -r * 0.00015 * rn;
  }
}

export function bake(): BakedImage[] {
  // the parts lie apart in space, each lifted clear of the bake's ground plane where it has
  // surfaces below its own y = 0 (pit, key slots, the kerb's buried foot)
  const placed: { part: GroundPart; off: V3 }[] = [
    { part: 'steelBollard', off: [0, 0, 0] },
    { part: 'islandBollard', off: [2, 0, 0] },
    { part: 'tactWarn', off: [4, 0, 0] },
    { part: 'tactDir', off: [6, 0, 0] },
    { part: 'kerb:bare', off: [8, 0.012, 0] },
    { part: 'kerb:white', off: [10, 0.012, 0] },
    { part: 'kerb:black', off: [12, 0.012, 0] },
    { part: 'kerb:dropL', off: [14, 0.012, 0] },
    { part: 'kerb:flush', off: [16, 0.012, 0] },
    { part: 'kerb:inlet', off: [18, 0.012, 0] },
    { part: 'gully', off: [20, 0.6, 0] },
    { part: 'cover', off: [22, 0.02, 0] },
  ];
  const off = (p: GroundPart) => placed.find((q) => q.part === p)!.off;
  const geo = mergeGeometries(placed.map(({ part, off: o }) => {
    const c = groundGeometry(part, 0).clone();
    c.deleteAttribute('duv');
    c.translate(o[0], o[1], o[2]);
    return c;
  }))!;
  const gb = surfaceData(geo, 1024, { rays: 24, aoDist: 0.12 });
  const L = newLayers(gb);
  const S = gb.S;
  const any = (...rs: (readonly [number, number, number, number])[]): Sel => { const fs = rs.map((r) => inRect(gb, r)); return (k) => fs.some((f) => f(k)); };
  // several parts share the small rects (ends, mortar, pit): tell them apart by where they lie
  const near = (p: GroundPart): Sel => { const o = off(p); return (k) => Math.abs(gb.pos[k * 3] - o[0]) < 0.9; };
  const each = (where: Sel, o: V3, fn: (k: number, x: number, y: number, z: number) => void) => {
    for (let k = 0; k < S * S; k++) if (gb.mask[k] && where(k)) fn(k, gb.pos[k * 3] - o[0], gb.pos[k * 3 + 1] - o[1], gb.pos[k * 3 + 2] - o[2]);
  };
  const put = (k: number, c: readonly number[], rough?: number, metal?: number) => { L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2]; if (rough !== undefined) L.rough[k] = rough; if (metal !== undefined) L.metal[k] = metal; };
  const get = (k: number): V3 => [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];

  // ---- kerbs: grey precast concrete, then the paint ----
  const kerbRects = any(R.kerbBare, R.kerbWhite, R.kerbBlack, R.kerbDrop, R.kerbFlush, R.kerbInlet, R.kerbEnd);
  concrete(gb, L, { where: kerbRects, seed: 11, area: 2.2, off: [0, 0.012, 0], chips: 55 });
  // the road edge of every kerb: silt and a damp line, moss in the joint at the foot
  each(kerbRects, [0, 0.012, 0], (k, x, y, z) => {
    if (y > 0.05 || gb.nor[k * 3 + 1] > 0.5) return;
    const t = sstep(0.045, 0, y) * (0.5 + 0.7 * fbm3(x * 25, y * 25, z * 25, 3, 21));
    put(k, mix3(get(k), [0.075, 0.07, 0.05], clamp01(t) * 0.8));
  });
  // tyre rubber on the bare faces too
  each(any(R.kerbBare, R.kerbDrop, R.kerbFlush), [0, 0.012, 0], (k, x, y) => {
    if (gb.nor[k * 3 + 1] > 0.5) return;
    const band = sstep(0.03, 0.06, y) * sstep(0.125, 0.09, y);
    const smear = sstep(0.55, 0.75, fbm3(x * 5, y * 70, 3, 3, 23)) * sstep(0.42, 0.6, fbm3(x * 2.2, 1, 2, 2, 24));
    put(k, mix3(get(k), [0.035, 0.035, 0.035], band * smear * 0.7));
  });
  roadPaint(gb, L, { where: inRect(gb, R.kerbWhite), seed: 31, col: lin('#e8e7e1'), aged: lin('#cbc9bf'), wear: 0.4, area: 0.2, off: off('kerb:white'), tyres: true });
  roadPaint(gb, L, { where: any(R.kerbBlack, R.kerbInlet), seed: 33, col: lin('#18181a'), aged: lin('#2e2d2c'), wear: 0.8, area: 0.4, off: [0, 0.012, 0] });
  // mortar: sandy, set back, cracked along the middle (shared by the steel bollard's grout collar)
  concrete(gb, L, { where: any(R.mortar, R.grout), seed: 13, tone: lin('#8f8a7c'), area: 0.2, off: [0, 0, 0], chips: 0, dark: 1.3 });

  // ---- tactile tiles: yellow, the tops of the studs scuffed, dirt round their feet ----
  for (const part of ['tactWarn', 'tactDir'] as const) {
    const o = off(part);
    const sel = inRect(gb, part === 'tactWarn' ? R.tactWarn : R.tactDir);
    const gum = scatter(gb, 1, part === 'tactWarn' ? 41 : 43, (k) => (sel(k) ? 1 : 0), (i) => 0.006 + 0.006 * hash3(i, 1, 1, 5), 0.3);
    each(sel, o, (k, x, y, z) => {
      const top = y - TACTILE.lift; // 0 on the tile face, 5 mm on a stud
      let c: V3 = mix3(lin('#dba51a'), lin('#c9951f'), fbm3(x * 12, 0, z * 12, 3, 45));
      const grain = vnoise3(x * 900, 3, z * 900, 46) - 0.5;
      c = [c[0] * (1 + grain * 0.14), c[1] * (1 + grain * 0.14), c[2] * (1 + grain * 0.1)];
      // wear: stud tops lose their colour first (pale, a little grey), the face stays brighter
      const worn = sstep(0.003, 0.005, top) * (0.35 + 0.6 * fbm3(x * 18, 1, z * 18, 2, 47));
      c = mix3(c, lin('#cdb98a'), worn * 0.55);
      // dirt: packed round the feet of the studs and along the tile's edges, washed with the fall
      const foot = clamp01((1 - gb.ao[k]) * 2.2) * (0.6 + 0.6 * fbm3(x * 60, 2, z * 60, 2, 48));
      const edge = sstep(0.006, 0, TACTILE.size / 2 - Math.max(Math.abs(x), Math.abs(z)));
      const film = sstep(0.5, 0.8, fbm3(x * 9, 5, z * 9, 4, 49)) * 0.35;
      c = mix3(c, [0.07, 0.062, 0.05], clamp01(foot * 0.8 + edge * 0.85 + film) * (top > 0.003 ? 0.35 : 1));
      let rough = 0.72 - worn * 0.2;
      let h = (vnoise3(x * 500, 0, z * 500, 50) - 0.5) * 0.00012;
      if (gum.v[k] > 0.15) { c = mix3(c, [0.035, 0.035, 0.035], sstep(0.15, 0.35, gum.v[k]) * 0.55); h += 0.0006 * sstep(0.15, 0.6, gum.v[k]); rough = 0.8; }
      put(k, c, clamp01(rough + foot * 0.2), 0);
      L.height[k] = h;
    });
  }

  // ---- gully: channel apron, grating, pit ----
  {
    const o = off('gully');
    const gz0 = KERB.batter - 0.004 + GULLY.off, gz1 = gz0 + GULLY.wid;
    concrete(gb, L, { where: inRect(gb, R.apron), seed: 51, tone: lin('#a09c92'), area: 0.36, off: o, chips: 20, dark: 0.8 });
    const litter = scatter(gb, 26, 53, (k) => (inRect(gb, R.apron)(k) ? 1 : 0), (i) => 0.003 + 0.006 * hash3(i, 4, 4, 9), 0.85);
    each(inRect(gb, R.apron), o, (k, x, _y, z) => {
      let c = get(k);
      // float marks along the channel, a water line down the middle, silt against the grating
      c = mix3(c, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], sstep(0.45, 0.7, fbm3(x * 1.5, 3, z * 40, 3, 54)) * 0.5);
      const dx = Math.max(0, Math.abs(x) - GULLY.len / 2), dz = Math.max(0, gz0 - z, z - gz1);
      const d = Math.hypot(dx, dz);
      const flow = sstep(0.16, 0, d) * (0.45 + 0.6 * fbm3(x * 20, 4, z * 20, 3, 55));
      c = mix3(c, [0.085, 0.075, 0.055], clamp01(flow) * 0.7);
      // against the kerb: the damp joint
      c = mix3(c, [0.06, 0.058, 0.045], sstep(0.03, 0, z - (KERB.batter - 0.004)) * 0.7);
      if (litter.v[k] > 0.3) c = mix3(c, hash3(litter.id[k], 1, 2, 3) > 0.5 ? [0.16, 0.09, 0.035] : [0.07, 0.05, 0.03], 0.85);
      put(k, c);
      if (litter.v[k] > 0.3) L.height[k] += 0.0006;
    });
    const steel = any(R.bars, R.frame);
    galvanised(gb, L, { where: steel, seed: 57, off: o, rust: (x, y, z, k) => sstep(0.45, 0.8, fbm3(x * 35, y * 35, z * 35, 3, 58)) * 0.55 + (gb.nor[k * 3 + 1] < 0.5 ? 0.22 : 0) });
    // the sides of the bars, down in the dark: wet dirt over the zinc
    each(steel, o, (k, x, y, z) => { if (gb.nor[k * 3 + 1] < 0.5) put(k, mix3(get(k), [0.07, 0.062, 0.05], 0.35 + 0.4 * fbm3(x * 50, y * 50, z * 50, 2, 60)), 0.8, clamp01(L.metal[k] * 0.5)); });
    // bar tops: polished by tyres down the middle of each, grit at the ends
    each(inRect(gb, R.bars), o, (k, x, _y, z) => {
      if (gb.nor[k * 3 + 1] < 0.7) return;
      const pol = sstep(0.3, 0.6, fbm3(x * 30, 1, z * 12, 2, 59)) * 0.6;
      put(k, mix3(get(k), [0.5, 0.5, 0.5], pol * 0.6), clamp01(L.rough[k] - pol * 0.3), clamp01(L.metal[k] + pol * 0.5));
    });
    // the far level's picture of the grating: bars and frame light on the dark of the pit
    each(inRect(gb, R.gullyFar), o, (k, x, _y, z) => {
      const inner = GULLY.len - 0.016;
      const f = ((x + inner / 2) / inner) * GULLY.bars;
      const bar = Math.abs(f - Math.floor(f) - 0.5) * (inner / GULLY.bars) < 0.006 || Math.abs(x) > GULLY.len / 2 - 0.01 || z < gz0 + 0.01 || z > gz1 - 0.01;
      put(k, bar ? [0.2, 0.2, 0.2] : [0.02, 0.019, 0.016], bar ? 0.55 : 0.8, bar ? 0.6 : 0);
      gb.ao[k] = bar ? 1 : 0.5;
    });
    // pit: wet black silt and leaves on the floor, the walls going dark with depth
    const gullyPit = (k: number) => inRect(gb, R.pit)(k) && near('gully')(k);
    const leaves = scatter(gb, 30, 61, (k) => (gullyPit(k) ? 1 : 0), (i) => 0.008 + 0.014 * hash3(i, 6, 6, 9), 0.8);
    each(gullyPit, o, (k, x, _y, z) => {
      let c: V3 = mix3([0.018, 0.016, 0.012], [0.04, 0.034, 0.024], fbm3(x * 30, 1, z * 30, 3, 62));
      if (leaves.v[k] > 0.25) c = mix3(c, hash3(leaves.id[k], 2, 2, 2) > 0.45 ? [0.06, 0.035, 0.014] : [0.03, 0.035, 0.014], 0.7);
      put(k, c, 0.35 + 0.5 * fbm3(x * 50, 2, z * 50, 2, 63), 0);
      gb.ao[k] = Math.min(gb.ao[k], 0.55);
    });
    each((k) => inRect(gb, R.pitWall)(k) && near('gully')(k), o, (k, x, y, z) => {
      const depth = clamp01(-y / GULLY.pit);
      const c = mix3([0.12, 0.115, 0.1], [0.02, 0.02, 0.016], sstep(0, 0.7, depth));
      const run = sstep(0.5, 0.75, fbm3(x * 40, y * 3, z * 40, 3, 64));
      put(k, mix3(c, [0.03, 0.035, 0.02], run * 0.6), 0.7, 0);
    });
  }
  // the inlet kerb's throat: soffit and jambs in shadowed concrete, black behind
  each((k) => inRect(gb, R.pitWall)(k) && near('kerb:inlet')(k), off('kerb:inlet'), (k, x, y, z) => {
    const c = mix3([0.11, 0.105, 0.095], [0.035, 0.033, 0.028], sstep(0.02, -0.08, z));
    put(k, mix3(c, [0.05, 0.05, 0.035], fbm3(x * 30, y * 30, z * 30, 3, 66) * 0.5), 0.9, 0);
  });
  each((k) => inRect(gb, R.pit)(k) && near('kerb:inlet')(k), off('kerb:inlet'), (k) => { put(k, [0.008, 0.008, 0.007], 0.9, 0); gb.ao[k] = Math.min(gb.ao[k], 0.4); });

  // ---- access cover ----
  {
    const o = off('cover');
    const C = COVER;
    const sel = inRect(gb, R.cover);
    const hw = C.w / 2, hd = C.d / 2;
    const fw = hw + C.gap + C.frame, fd = hd + C.gap + C.frame;
    const isSurround = (x: number, z: number) => Math.abs(x) > fw || Math.abs(z) > fd;
    concrete(gb, L, { where: (k) => sel(k) && isSurround(gb.pos[k * 3] - o[0], gb.pos[k * 3 + 2] - o[2]), seed: 71, tone: lin('#7c7d75'), area: 0.42, off: o, chips: 30, dark: 1.2 });
    const ix = hw - C.border, iz = hd - C.border;
    each(sel, o, (k, x, y, z) => {
      if (isSurround(x, z)) {
        // trowelled haunching: float marks round the frame, green-black growth in the damp corners, two hairline cracks
        let c = get(k);
        const dEdge = Math.min(fw + C.surround - Math.abs(x), fd + C.surround - Math.abs(z));
        c = mix3(c, [0.09, 0.1, 0.07], sstep(0.03, 0, dEdge) * 0.55 * (0.4 + fbm3(x * 30, 1, z * 30, 3, 72)));
        c = mix3(c, [0.1, 0.095, 0.085], sstep(0.02, 0, Math.max(Math.abs(x) - fw, Math.abs(z) - fd)) * 0.5);
        const crack = (ax: number, az: number, bx: number, bz: number, s: number) => {
          const ex = bx - ax, ez = bz - az, t = clamp01(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez));
          const wob = (fbm3(t * 9, s, 1, 3, 73) - 0.5) * 0.02;
          return Math.abs((x - ax - ex * t) * ez - (z - az - ez * t) * ex) / Math.hypot(ex, ez) + Math.abs(wob) < 0.0022 && t > 0.001 && t < 0.999 ? 1 : 0;
        };
        const cr = Math.max(crack(fw, fd, fw + C.surround, fd + C.surround * 0.8, 1), crack(-fw * 0.3, -fd, -fw * 0.36, -fd - C.surround, 2));
        if (cr) { c = mix3(c, [0.03, 0.03, 0.028], 0.85); L.height[k] -= 0.0012; }
        put(k, c);
        return;
      }
      // cast iron: panels of studs between the ribs, a plain border, the frame
      const onFrame = Math.abs(x) > hw + C.gap || Math.abs(z) > hd + C.gap;
      const inGap = !onFrame && (Math.abs(x) > hw || Math.abs(z) > hd);
      const rib = y - 0.003 > 0.0015;
      let h = 0;
      const inPanel = Math.abs(x) < ix && Math.abs(z) < iz;
      if (!rib && !onFrame && !inGap && y > 0.001) {
        // pebbled relief: irregular rounded lumps about 14 mm apart (finer in the border), each its own size
        const p = inPanel ? 0.014 : 0.009;
        const gx = Math.floor(x / p), gz = Math.floor(z / p);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const cx = (gx + a + 0.2 + 0.6 * hash3(gx + a, gz + b, 1, 70)) * p, cz = (gz + b + 0.2 + 0.6 * hash3(gx + a, gz + b, 2, 70)) * p;
          const rr = p * (0.3 + 0.22 * hash3(gx + a, gz + b, 3, 70));
          h = Math.max(h, (inPanel ? 0.002 : 0.0012) * sstep(rr, rr * 0.25, Math.hypot(x - cx, z - cz)));
        }
      }
      const hn = clamp01(h / 0.0018);
      let c: V3 = mix3([0.03, 0.03, 0.031], [0.06, 0.056, 0.052], fbm3(x * 14, 2, z * 14, 3, 74));
      // rust bloom in the low places, bright wear on everything a shoe touches
      const rust = sstep(0.55, 0.8, fbm3(x * 22, 3, z * 22, 3, 75)) * (1 - hn) * 0.35;
      c = mix3(c, [0.16, 0.07, 0.03], rust);
      const wear = clamp01((rib ? 0.75 : hn * 0.8) * (0.55 + 0.6 * fbm3(x * 6, 4, z * 6, 3, 76)));
      c = mix3(c, [0.36, 0.36, 0.37], wear * 0.8);
      // grit packed between the studs and in the corners of each panel
      const grit = clamp01((1 - hn) * (0.25 + 0.9 * sstep(0.4, 0.7, fbm3(x * 16, 5, z * 16, 3, 77))) * (rib ? 0 : 1) + clamp01((1 - gb.ao[k]) * 1.8) * 0.6) * (onFrame ? 0.5 : 1);
      c = mix3(c, mix3([0.16, 0.145, 0.115], [0.07, 0.065, 0.05], vnoise3(x * 300, 1, z * 300, 78)), grit * 0.85);
      if (inGap) c = [0.012, 0.012, 0.011];
      put(k, c, clamp01(0.6 - wear * 0.38 + grit * 0.3 + rust * 0.2), inGap ? 0 : clamp01(0.85 - grit * 0.85 - rust * 0.6));
      L.height[k] = h + (vnoise3(x * 700, 6, z * 700, 79) - 0.5) * 0.00025;
    });
  }

  // ---- steel bollard ----
  {
    const o = off('steelBollard');
    const B = STEEL_BOLLARD;
    const sel = any(R.steelShaft, R.steelCap);
    const scuffs = scatter(gb, 14, 81, (k) => (inRect(gb, R.steelShaft)(k) ? sstep(0.15, 0.3, gb.pos[k * 3 + 1]) * sstep(0.75, 0.5, gb.pos[k * 3 + 1]) : 0), (i) => 0.01 + 0.03 * hash3(i, 2, 2, 8), 0.6);
    galvanised(gb, L, { where: sel, seed: 83, off: o, dirtBelow: 0.22, rust: (x, y, z) => sstep(0.006, 0, Math.abs(y - B.h)) * sstep(0.4, 0.6, fbm3(x * 40, y * 40, z * 40, 2, 84)) * 0.9 + sstep(0.03, 0, y) * sstep(0.45, 0.7, fbm3(x * 30, y * 30, z * 30, 2, 85)) * 0.8 });
    each(inRect(gb, R.steelShaft), o, (k, x, y, z) => {
      // knocks: bright scrapes where bumpers and trolleys catch it, drawn out sideways
      const a = Math.atan2(x, z);
      const sc = sstep(0.62, 0.78, fbm3(a * 2.5, y * 90, 3, 3, 86)) * sstep(0.2, 0.3, y) * sstep(0.62, 0.5, y) * sstep(0.45, 0.6, fbm3(a * 1.3, y * 3, 9, 2, 87));
      if (sc > 0.02) { put(k, mix3(get(k), [0.66, 0.67, 0.68], sc * 0.7), clamp01(L.rough[k] - sc * 0.25), clamp01(L.metal[k] + sc)); L.height[k] -= 0.00008 * sc; }
      if (scuffs.v[k] > 0.3) put(k, mix3(get(k), [0.05, 0.05, 0.05], 0.5 * sstep(0.3, 0.6, scuffs.v[k])), 0.75, 0.2);
      // rain marks from the cap weld
      const run = sstep(0.55, 0.8, fbm3(a * 9, y * 0.8, 5, 3, 88)) * sstep(B.h - 0.3, B.h, y);
      put(k, mix3(get(k), [0.2, 0.12, 0.07], run * 0.3));
    });
    // the chevron sheet: black on yellow, wrapped round the road side
    const SR = R.steelShaft;
    const circ = 2 * Math.PI * B.r;
    const sw = (B.sheet[2] / circ) * SR[2], sx = SR[0] + SR[2] / 2 - sw / 2;
    const sy = SR[1] + (1 - B.sheet[1] / B.h) * SR[3], sh = ((B.sheet[1] - B.sheet[0]) / B.h) * SR[3];
    stamp(gb, L, [sx, sy, sw, sh], (g, W, H) => {
      g.fillStyle = '#f2b705';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#131313';
      const t = W * 0.3;
      for (const x0 of [-W * 0.52, W * 0.08]) {
        g.beginPath();
        g.moveTo(x0, H * 0.08); g.lineTo(x0 + t, H * 0.08); g.lineTo(x0 + t + W * 0.36, H / 2); g.lineTo(x0 + t, H * 0.92); g.lineTo(x0, H * 0.92); g.lineTo(x0 + W * 0.36, H / 2);
        g.closePath();
        g.fill();
      }
    }, { rough: 0.38, relief: 0.0004 });
    const sheet = (k: number) => { const px = k % S, py = (k / S) | 0; return px >= sx && px < sx + sw && py >= sy && py < sy + sh; };
    each(sheet, o, (k, x, y, z) => {
      // sun-faded, grimy from the top edge down, nicked along the edges
      const a = Math.atan2(x, z);
      let c = get(k);
      c = mix3(c, [c[0] * 0.75 + 0.1, c[1] * 0.75 + 0.1, c[2] * 0.75 + 0.1], 0.35 * fbm3(a * 4, y * 12, 1, 3, 89));
      c = mix3(c, [0.1, 0.09, 0.075], sstep(0.5, 0.8, fbm3(a * 12, y * 4, 2, 3, 90)) * 0.3);
      const nick = sstep(0.62, 0.7, fbm3(a * 30, y * 90, 3, 2, 91)) * sstep(0.012, 0, Math.min(B.sheet[1] - y, y - B.sheet[0]));
      if (nick > 0.3) { c = [0.42, 0.43, 0.44]; L.metal[k] = 0.9; L.height[k] -= 0.0004; }
      put(k, c);
    });
  }

  // ---- island bollard: white coat over concrete, the diagonal band, a grey cap ----
  {
    const o = off('islandBollard');
    const B = ISLAND_BOLLARD;
    concrete(gb, L, { where: any(R.islShaft, R.islCap), seed: 91, tone: lin('#a09d96'), area: 1.0, off: o, chips: 30, dark: 0.8 });
    roadPaint(gb, L, { where: inRect(gb, R.islShaft), seed: 93, col: lin('#e9e8e2'), aged: lin('#c4c2b8'), wear: 0.35, area: 0.75, off: o });
    // the cap was painted grey once: mostly there, chalky
    roadPaint(gb, L, { where: inRect(gb, R.islCap), seed: 95, col: lin('#a9adb0'), aged: lin('#8d9092'), wear: 0.5, area: 0.2, off: [o[0], o[1] + 0.3, o[2]] });
    const marks = scatter(gb, 10, 97, (k) => (inRect(gb, R.islShaft)(k) ? sstep(0.2, 0.35, gb.pos[k * 3 + 1]) : 0), (i) => 0.012 + 0.03 * hash3(i, 3, 3, 8), 0.7);
    each(inRect(gb, R.islShaft), o, (k, x, y, z) => {
      const a = Math.atan2(x, z);
      let c = get(k);
      if (y > B.band[0] && y < B.band[1]) {
        // ten pairs of stripes round the bollard, rising to the right at about 55 degrees
        const arc = ((a + Math.PI) / (2 * Math.PI)) * 10, ph = arc - (y - B.band[0]) / 0.1346;
        const f = ph - Math.floor(ph);
        const black = sstep(0.0, 0.03, f) * sstep(0.46, 0.43, f);
        c = mix3(mix3(lin('#f0b400'), lin('#d9a514'), fbm3(a * 3, y * 9, 1, 3, 98)), [0.02, 0.02, 0.021], black);
        // weathering of the band: dust film, scrapes through to the white
        c = mix3(c, [0.16, 0.15, 0.13], sstep(0.45, 0.8, fbm3(a * 7, y * 7, 2, 4, 99)) * 0.3);
        const scr = sstep(0.7, 0.8, fbm3(a * 2, y * 130, 4, 3, 100)) * sstep(0.5, 0.65, fbm3(a * 1.1, y * 4, 6, 2, 101));
        c = mix3(c, lin('#d8d7d0'), scr * 0.8);
        L.rough[k] = 0.42 + scr * 0.3;
        L.height[k] += 0.0003;
      } else {
        // the white: splashed grey-brown at the foot, runs under the cap and under the band
        const foot = sstep(0.16, 0, y) * (0.4 + 0.8 * fbm3(a * 5, y * 20, 3, 3, 102));
        const run = sstep(0.5, 0.78, fbm3(a * 16, y * 1.2, 7, 3, 103)) * (sstep(B.band[0] - 0.2, B.band[0], y) + sstep(B.neck - 0.06, B.neck, y));
        c = mix3(c, [0.12, 0.105, 0.085], clamp01(foot * 0.7 + run * 0.3));
      }
      if (marks.v[k] > 0.3) c = mix3(c, [0.04, 0.04, 0.04], 0.45 * sstep(0.3, 0.7, marks.v[k]));
      put(k, c);
    });
  }
  return compose(gb, L, 'ground');
}
void THREE;
