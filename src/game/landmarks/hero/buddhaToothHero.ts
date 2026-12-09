import * as THREE from 'three';
import { Batch, box } from './batch';
import { dougongRing, dougongSize } from './dougong';
import { C, balustrade, bayWall, column, incenseUrn, lantern, steps } from './parts';
import { buildRoofSteps, finial, fitRoof, type RoofSpec } from './roof';
import { nameBoard } from './nameBoard';
import { addHeroFade, heroFade, heroTextures, setHeroLights, type HeroLight } from './heroMaterials';
import { lion } from './lion';
import { lowTierNow } from '../../objects/switch';

/**
 * Buddha Tooth Relic Temple and Museum, 288 South Bridge Road (completed 2007, Tang style): the
 * street-facing exterior and forecourt as a hero landmark. Method: docs/landmarks/HERO_LANDMARK_METHOD.md;
 * references and measurements: docs/landmarks/REFS.md, docs/landmarks/MEASUREMENTS.md.
 *
 * Massing (photo-measured heights above the pavement, docs/realism/LANDMARK_REFS.md, refined in
 * MEASUREMENTS.md): the Mountain Gate porch (eave 5.6 m) between the bell and drum towers (balcony
 * 6.35 m, eave 10.2 m, ridge 11.7 m) in front of a full-width ground hall; behind them the upper block,
 * two projecting wings round a recessed centre (skirt eave 15.2 m, balcony 18.3 m, top eave 23 m, ridge
 * 26.7 m), four roof pavilions, and the Ten Thousand Buddhas Pagoda with its gilt spire at 37.97 m.
 *
 * Levels of detail (THREE.LOD on the building's centre):
 *   0 hero  (< 55 m from the centre, about 40 m from the front): individual tiles, rafters, bracket
 *           sets, window bars, door studs, all maps
 *   1 near  (< 130 m): roofs as tiled decks without tile pieces, brackets kept, normal maps off
 *   2 mid   (< 320 m): no brackets or bars, albedo only
 *   3 far   : storey blocks and roof decks
 */

export interface HeroBuild { group: THREE.Group; stats: Record<string, unknown>; lights: HeroLight[]; dims: Dim[]; wash: { heights: number[]; radius: number; rise: number; color: THREE.Color } }
/** a dimension of the model as built, for docs/landmarks/MEASUREMENTS.md */
export interface Dim { item: string; value: number; unit: string }

const TILE_GREY = '#5f6268'; // smoked grey temple tiles (Nara), the main roofs (shaded #363b44 / lit ~#7a7d82)
const TILE_GATE = '#8f9195'; // the Mountain Gate's lighter grey tiles (#96979a, 2025-02-18)

/** the temple in its own frame (front +z, ground y = 0); W facade width, D depth of the plot */
/** the temple in its own frame, built in one go */
export function buildHeroTempleLocal(W = 30, D = 40, lv: 0 | 1 | 2 | 3 = 0, o: { noBuild?: boolean; shadows?: boolean; noBoards?: boolean } = {}): HeroBuild {
  const g = heroTempleSteps(W, D, lv, o);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

/**
 * The same build as a generator that yields between sections (a storey, a roof, a wing), so the game
 * can spread the hero level over several frames as the player approaches (buildHeroTemple).
 */
export function* heroTempleSteps(W = 30, D = 40, lv: 0 | 1 | 2 | 3 = 0, o: { noBuild?: boolean; shadows?: boolean; noBoards?: boolean } = {}): Generator<void, HeroBuild> {
  const B = new Batch();
  const dims: Dim[] = [];
  const dim = (item: string, value: number, unit = 'm') => dims.push({ item, value: Math.round(value * 1000) / 1000, unit });
  const group = new THREE.Group();
  const lights: HeroLight[] = [];
  const P = 0.75; // podium
  const zF = D / 2 + 0.5; // the ground hall's front wall
  const Dm = D - 4; // main body depth
  const zC = zF - Dm / 2;
  const rl = lv === 0 ? 0 : 1; // roof level
  const caiMain = 0.165, caiSmall = 0.13; // bracket module (cai, m): about the 5th grade for the main eaves
  const dgM = dougongSize(caiMain), dgS = dougongSize(caiSmall);

  function* roof(spec: RoofSpec): Generator<void, void> {
    if (lv === 3) { yield* buildRoofSteps(B, spec, 2); return; } // far: the roof surface on a coarse grid
    yield* buildRoofSteps(B, { ...spec, rafters: lv === 0 ? spec.rafters ?? 2 : 0, strips: lv === 1 }, rl as 0 | 1);
  }
  const ring = (cx: number, cz: number, hx: number, hz: number, y: number, cai: number, bay: number, between = 1, sides?: ('front' | 'right' | 'back' | 'left')[]) => {
    // the hero level keeps the full sets only below 16 m: higher rows are never nearer than about 20 m
    // to anyone on the street, where the light sets read the same (temple_lods sheet)
    if (lv <= 1) dougongRing(B, cx, cz, hx, hz, y, cai, bay, between, sides, lv === 1 || y > 16);
    else {
      // mid / far: the bracket band as a red block with a cream frieze
      const h = dougongSize(cai).height;
      B.add('lacquerShade', box(hx * 2 + 0.6, h, hz * 2 + 0.6, cx, y, cz), C.redDk, 0.6);
    }
  };

  /**
   * A storey of columns round a rectangle with walls in the bays. fill(side, i, n) picks each bay's
   * infill. Returns the column-top height.
   */
  const storey = (cx: number, cz: number, hx: number, hz: number, y0: number, h: number, colD: number, bayW: number, fill: (side: string, i: number, n: number) => 'window' | 'panel' | 'door' | 'open', sides = ['front', 'right', 'back', 'left']) => {
    const corners: [number, number][] = [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]];
    const names = ['front', 'right', 'back', 'left'];
    for (let s = 0; s < 4; s++) {
      if (!sides.includes(names[s])) continue;
      const [ax, az] = corners[s], [bx, bz] = corners[(s + 1) % 4];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / bayW));
      for (let i = 0; i <= n; i++) {
        if (i === n && sides.includes(names[(s + 1) % 4])) continue; // the next side's first column
        const t = i / n;
        const x = cx + ax + (bx - ax) * t, z = cz + az + (bz - az) * t;
        if (lv <= 2) column(B, x, y0, z, h, colD, { base: lv <= 1, baseLite: lv === 1 || y0 > 8, seg: lv === 0 ? (y0 > 8 ? 14 : 20) : lv === 1 ? 12 : 8 });
        else B.add('lacquer', box(colD, h, colD, x, y0, z), C.red, 0.8);
        if (i < n && lv <= 2) {
          const a = new THREE.Vector2(x, z), b = new THREE.Vector2(cx + ax + (bx - ax) * (i + 1) / n, cz + az + (bz - az) * (i + 1) / n);
          const f = fill(names[s], i, n);
          bayWall(B, a, b, y0, h, colD, lv === 2 && f === 'window' ? 'panel' : f);
        }
      }
    }
    if (lv === 3) B.add('matte', box(hx * 2 - 0.4, h, hz * 2 - 0.4, cx, y0, cz), C.cream, 0.85);
    return y0 + h;
  };
  /** the roof over a ring of bracket sets: column line hx, hz at column-top y */
  function* roofOver(cx: number, cz: number, hx: number, hz: number, yTop: number, cai: number, o: Partial<RoofSpec> & { rise: number; overhang: number; type: RoofSpec['type']; tile: string; name?: string }): Generator<void, RoofSpec> {
    const dg = dougongSize(cai);
    const spec = fitRoof({ x: cx, z: cz, hx, hz, purlinOut: dg.out, deckY: yTop + dg.height + cai * 1.4 + 0.3, ...o });
    // high roofs seen only from the street below: lighter tile pieces
    if (spec.yE > 16) spec.tiles = 'lite';
    yield* roof(spec);
    if (o.name && lv === 0) {
      const n = o.name;
      dim(`${n}: column-top height`, yTop);
      dim(`${n}: bracket set height (cap block to bearer)`, dg.height);
      dim(`${n}: bracket projection beyond the column line`, dg.out);
      dim(`${n}: eave edge (tile top, mid-eave)`, spec.yE);
      dim(`${n}: ridge line (tile top)`, spec.yR);
      dim(`${n}: eave overhang beyond the column line`, o.overhang);
      dim(`${n}: eave width (tile edge to tile edge)`, spec.ex * 2);
      dim(`${n}: eave depth`, spec.ez * 2);
      dim(`${n}: corner lift (shengqi)`, spec.lift ?? 0.35);
      dim(`${n}: corner sweep in plan`, spec.sweep ?? 0.35);
      dim(`${n}: pitch at the eave / at the ridge`, (spec.pitch0 ?? 0.42) / (spec.pitch1 ?? 0.78), 'ratio');
    }
    return spec;
  };

  yield;
  // ------------------------------------------------------------------ podium, ground hall
  B.add('stone', box(W + 2, P, Dm + 2, 0, 0, zC), C.granite, (p) => (p.y < 0.25 ? 0.78 : 1));
  // ground hall storey: 6.6 m to the foot of the upper block (tower balcony 7.35 m). The earlier 5.6 m came from
  // P1 scaled by a man at the porch steps, which reads everything set back from the porch too low; the hall is
  // 8.2 m high inside (published), and the 2025-03-02 photograph (set5, matched camera) puts the tower
  // balcony at about 7.4 m (docs/landmarks/MEASUREMENTS.md)
  const H1 = 6.6;
  // the hall front behind the porch: the Mountain Gate's three double doors fill its three centre bays
  const hallTop = storey(0, zC, W / 2, Dm / 2, P, H1 - 0.9, 0.6, 3.4, (side, i, n) => (side === 'front' ? (Math.abs(-W / 2 + ((i + 0.5) * W) / n) < 6.5 ? (lv <= 1 ? 'door' : 'panel') : 'panel') : 'window'));
  yield;
  ring(0, zC, W / 2, Dm / 2, hallTop, caiSmall, 3.4, 1, ['right', 'back', 'left']);
  yield;
  // skirt roof round the ground hall's sides and back, cut inside the upper block
  const Y2 = P + H1; // 6.35: foot of the upper block and the towers' balconies
  yield* roofOver(0, zC, W / 2, Dm / 2, hallTop, caiSmall, { name: 'Ground hall skirt roof', rise: 2.2, overhang: 1.8, type: 'hip', tile: TILE_GREY, cap: Y2 + 0.4, omit: ['front'], ridgeH: 0, lift: 0.2, sweep: 0.2 });
  yield;
  // the deck over the ground hall in front of the upper block (a roof terrace)
  B.add('matte', box(W - 0.6, 0.35, 6.2, 0, Y2 - 0.35, zF - 3.0), '#d8d2c2', 0.9);

  yield;
  // ------------------------------------------------------------------ bell and drum towers
  const pvW = 8.6, pvD = 4.8, pvH = 3.7;
  for (const sx of [-1, 1]) {
    const wx = sx * (W / 2 - pvW / 2 - 0.2), wz = zF - pvD / 2 + 0.5;
    // ground storey under the tower: part of the hall's front (panel bays)
    B.add('fascia', box(pvW + 1.7, 1.1, pvD + 1.7, wx, Y2 - 1.1, wz), C.white, (p) => 0.85 + 0.15 * ((p.y - Y2 + 1.1) / 1.1));
    B.add('lacquer', box(pvW + 1.8, 0.14, pvD + 1.8, wx, Y2 - 1.24, wz), C.red, 0.8);
    const top = storey(wx, wz, pvW / 2, pvD / 2, Y2, pvH - 0.75, 0.4, pvW / 3, (side, i) => (side === 'front' && i === 1 ? 'window' : side === 'back' ? 'panel' : 'window'));
    yield;
    const balY = Y2;
    if (lv <= 2) {
      const hx = pvW / 2 + 0.75, hz = pvD / 2 + 0.75;
      for (const [a, b] of [[[-hx, hz], [hx, hz]], [[hx, hz], [hx, -hz]], [[-hx, -hz], [-hx, hz]]] as [number, number][][])
        balustrade(B, new THREE.Vector2(wx + a[0], wz + a[1]), new THREE.Vector2(wx + b[0], wz + b[1]), balY, { mat: 'lacquer', h: 1.0, post: 1.45, lite: lv === 2 });
    }
    ring(wx, wz, pvW / 2, pvD / 2, top, caiSmall, pvW / 3, 1);
    yield;
    yield;
    yield* roofOver(wx, wz, pvW / 2, pvD / 2, top, caiSmall, { name: sx < 0 ? 'Drum tower (north)' : 'Bell tower (south)', rise: 1.6, overhang: 1.9, type: 'xieshan', tile: TILE_GREY, ends: 'chiwei', ridgeH: 0.55, lift: 0.3, sweep: 0.3, sideRun: 1.9, tileScale: 0.85 });
  }

  yield;
  // ------------------------------------------------------------------ upper block: wings and recessed centre
  const SETBACK = 5.0, WW = 9.0, CWD = 6.0, WX = (CWD + WW) / 2 + 0.25; // across the wings 24.5 m (photo: 23-25 m)
  const dU = Dm - SETBACK - 1.5, zU = zF - SETBACK - dU / 2, RECESS = 2.6;
  const parts: [number, number, number, number][] = [[-WX, WW, dU, zU], [WX, WW, dU, zU], [0, CWD + 0.6, dU - RECESS, zU - RECESS / 2]];
  // upper storeys 4.2 + 4.4 m (were 3.7 + 3.9): the 2025 photograph's balcony fascia and top eave stand about
  // 2-3 m above the P1 figures; this takes them up 2 m in all (+1 m here, +1 m from the hall), a measured
  // compromise until a second matched photograph pins them
  const YA = Y2, HA1 = 4.2, HA2 = 4.4;
  const YE = YA + HA1 + HA2 + 0.4; // skirt eave about 15 m
  const YB = YE + 3.95, HB = 3.4; // balcony 18.3 m, top eave 23 m
  for (const [px, pw, pd, pz2] of parts) {
    const wing = px !== 0;
    const hx = pw / 2, hz = pd / 2;
    const fillU = (side: string, i: number, n: number) => (side === 'back' ? 'panel' : i === Math.floor(n / 2) || n <= 2 ? 'window' : 'window') as 'window';
    storey(px, pz2, hx, hz, YA, HA1, 0.5, wing ? pw / 3 : pw / 2, fillU);
    yield;
    const t2 = storey(px, pz2, hx, hz, YA + HA1, HA2, 0.5, wing ? pw / 3 : pw / 2, fillU);
    yield;
    ring(px, pz2, hx, hz, t2, caiSmall, wing ? pw / 3 : pw / 2, 1);
    yield;
    // skirt eave (yaoyan) round the wing, cut inside the storey above
    yield* roofOver(px, pz2, hx, hz, t2, caiSmall, { name: wing ? (px < 0 ? 'North wing skirt eave' : 'South wing skirt eave') : 'Centre bay skirt eave', rise: 2.0, overhang: wing ? 2.0 : 1.1, type: 'hip', tile: TILE_GREY, cap: YB - 1.6, ridgeH: 0, lift: 0.3, sweep: 0.3, omit: wing ? [] : ['back'] });
    yield;
    // bracket storey and the deep white balcony fascia
    B.add('matte', box(pw - 0.4, YB - YE - 1.0, pd - 0.4, px, YE + 0.2, pz2), C.cream, (p) => 0.62 + 0.38 * THREE.MathUtils.smoothstep(p.y, YE + 0.4, YB - 1.6));
    const fx = pw + (wing ? 2.6 : 1.2), fz = pd + (wing ? 2.6 : 1.2);
    B.add('fascia', box(fx, 1.4, fz, px, YB - 1.4, pz2), C.white, (p) => 0.8 + 0.2 * ((p.y - YB + 1.4) / 1.4));
    B.add('lacquer', box(fx + 0.1, 0.14, fz + 0.1, px, YB - 1.54, pz2), C.red, 0.8);
    B.add('lacquer', box(fx + 0.06, 0.08, fz + 0.06, px, YB, pz2), C.red, 0.9);
    B.add('stonePave', box(fx - 0.04, 0.05, fz - 0.04, px, YB, pz2), C.granite, (p) => 0.85); // the balcony walk, granite slabs
    if (lv <= 1) ring(px, pz2, fx / 2 - 0.6, fz / 2 - 0.6, YB - 1.4 - dgS.height * 0.75, caiSmall * 0.75, wing ? pw / 3 : pw / 2, 2);
    // top storey and its balcony
    const t3 = storey(px, pz2, hx, hz, YB, HB, 0.5, wing ? pw / 3 : pw / 2, fillU);
    yield;
    if (lv <= 2) {
      const bx = fx / 2 - 0.25, bz = fz / 2 - 0.25;
      const edges: [number, number, number, number][] = [[-bx, bz, bx, bz], [bx, bz, bx, -bz], [bx, -bz, -bx, -bz], [-bx, -bz, -bx, bz]];
      for (const [ax, az, bx2, bz2] of edges) balustrade(B, new THREE.Vector2(px + ax, pz2 + az), new THREE.Vector2(px + bx2, pz2 + bz2), YB, { mat: 'lacquer', h: 1.05, post: 1.5, lite: lv === 2 });
    }
    ring(px, pz2, hx, hz, t3, caiMain, wing ? pw / 3 : pw / 2, 1);
    yield;
    yield;
    if (wing) yield* roofOver(px, pz2, hx, hz, t3, caiMain, { name: px < 0 ? 'North wing top roof' : 'South wing top roof', rise: 3.6, overhang: 2.7, type: 'hip', tile: TILE_GREY, ends: 'chiwei', ridgeH: 0.8, lift: 0.4, sweep: 0.4 });
    yield;
    if (!wing) yield* roofOver(px, pz2, hx, hz, t3, caiMain, { name: 'Centre bay top roof', rise: 1.9, overhang: 1.2, type: 'hip', tile: TILE_GREY, ridgeH: 0.55, lift: 0.2, sweep: 0.2, omit: ['back'] });
  }
  // name boards on the recessed centre bay (gold on blue, as on the porch)
  const zRc = zU - RECESS / 2 + (dU - RECESS) / 2 + 0.35;
  if (lv <= 1 && !o.noBuild && !o.noBoards) nameBoard(B, group, '院華龍', 0, YA + HA1 + HA2 - 0.9, zRc, 2.6, 0.9);

  yield;
  // ------------------------------------------------------------------ roof pavilions and the pagoda
  const yWingRidge = 28.7; // the wing ridge, 2 m above P1's 26.7 m with the storeys above
  const pavs: [number, number][] = [];
  for (const sx of [-1, 1]) for (const zz of [zU + dU / 2 - 3.4, zU - dU / 2 + 3.4]) pavs.push([sx * WX, zz]);
  for (const [tx, tz] of pavs) {
    const pw = 4.6, y0 = yWingRidge - 0.9, hh = 2.6;
    const top = storey(tx, tz, pw / 2, pw / 2, y0, hh, 0.36, pw / 2, () => 'window');
    yield;
    ring(tx, tz, pw / 2, pw / 2, top, caiSmall * 0.8, pw / 2, 1);
    yield;
    yield;
    yield* roofOver(tx, tz, pw / 2, pw / 2, top, caiSmall * 0.8, { name: tx < 0 && tz > zU ? 'Roof pavilion (north front)' : undefined, rise: 3.0, overhang: 2.8, type: 'pyramid', tile: TILE_GREY, lift: 0.5, sweep: 0.45, tileScale: 0.8 });
    yield;
  }
  // Ten Thousand Buddhas Pagoda: two tiers on the roof garden behind the wings, gilt spire to 37.97 m
  {
    const pz = zU - 2.5, base = YB + HB + 0.4;
    B.add('matte', box(13, 0.6, 13, 0, base - 0.6, pz), C.white, 0.85);
    const t1 = storey(0, pz, 4.6, 4.6, base, 3.2, 0.5, 3.07, () => 'window');
    yield;
    ring(0, pz, 4.6, 4.6, t1, caiSmall, 3.07, 1);
    yield;
    yield* roofOver(0, pz, 4.6, 4.6, t1, caiSmall, { name: 'Pagoda lower eave', rise: 2.2, overhang: 2.1, type: 'hip', tile: TILE_GREY, cap: t1 + 2.2, ridgeH: 0, lift: 0.3, sweep: 0.3 });
    yield;
    const t2 = storey(0, pz, 3.0, 3.0, t1 + 2.0, 2.4, 0.42, 3.0, () => 'window');
    yield;
    ring(0, pz, 3.0, 3.0, t2, caiSmall, 3.0, 1);
    yield;
    const spec = yield* roofOver(0, pz, 3.0, 3.0, t2, caiSmall, { name: 'Pagoda top roof', rise: 2.6, overhang: 2.0, type: 'pyramid', tile: TILE_GREY, lift: 0.35, sweep: 0.35, tileScale: 0.8 });
    // the spire (sorin): from the apex up to 37.97 m: lotus base, rings, jewel
    const apex = spec.yR;
    const h = Math.max(2, 37.97 - apex);
    dim('Pagoda: storey 1 / storey 2 column heights', 3.2); dim('Pagoda: plan (column line)', 9.2); dim('Spire: base height', apex); dim('Spire: top (published 37.966 m)', apex + h); dim('Spire: height', h);
    if (lv <= 2) spire(B, 0, apex - 0.2, pz, h + 0.2);
  }

  yield;
  // ------------------------------------------------------------------ Mountain Gate (entrance porch)
  const pw0 = 12.4, pd0 = 6.2, pz = zF + pd0 / 2 - 0.3, ph = 4.1;
  {
    B.add('stone', box(pw0 + 1.4, 0.5, pd0 + 1.0, 0, P - 0.5, pz), C.granite, (p) => (p.y < P - 0.4 ? 0.75 : 0.97));
    const xs = [-5.6, -2.3, 2.3, 5.6];
    const zFront = pz + pd0 / 2 - 0.4, zBack = pz - pd0 / 2 + 0.6;
    for (const x of xs) for (const z of [zFront, zBack]) {
      if (lv <= 2) column(B, x, P, z, ph, 0.62, { base: lv <= 1 });
      else B.add('lacquer', box(0.6, ph, 0.6, x, P, z), C.red, 0.8);
    }
    // the three red double doors are the hall front's three centre bays (storey() above)
    // bracket sets round the porch
    ring(0, pz - 0.1, 5.6, (zFront - zBack) / 2, P + ph, caiSmall, 3.3, 1);
    yield;
    yield* roofOver(0, pz - 0.1, 5.6, (zFront - zBack) / 2, P + ph, caiSmall, { name: 'Mountain Gate porch', rise: 2.4, overhang: 2.1, type: 'xieshan', tile: TILE_GATE, ridge: '#7d7f83', ends: 'chiwei', ridgeH: 0.7, lift: 0.35, sweep: 0.35, sideRun: 2.1, tileScale: 0.9 });
    yield;
    // name board on the front, under the eave between the centre columns, read right to left
    if (lv <= 1 && !o.noBuild && !o.noBoards) nameBoard(B, group, '寺牙佛', 0, P + ph + 0.1, zFront + 0.45, 3.6, 1.05);
    // steps up to the porch and the balustrades either side
    steps(B, 0, pz + pd0 / 2 + 0.5 + 3 * 0.34, 7.6, 0, P, 3);
    if (lv <= 2) for (const sx of [-1, 1]) {
      balustrade(B, new THREE.Vector2(sx * 6.9, pz + pd0 / 2 + 0.5), new THREE.Vector2(sx * 6.9, pz - pd0 / 2 + 0.2), P, { mat: 'stone', h: 0.9, post: 1.5, lite: lv === 2 });
      balustrade(B, new THREE.Vector2(sx * 3.95, pz + pd0 / 2 + 0.5 + 3 * 0.34), new THREE.Vector2(sx * 6.9, pz + pd0 / 2 + 0.5), 0, { mat: 'stone', h: 0.9, post: 1.2, lite: lv === 2 });
    }
    // the five-colour curtain (goshiki-maku: purple, white, red, yellow, green, repeated) across the porch front
    // under the eave beam, as in the 2016-02-09, 2024-05-14 and 2025-03-02 photographs; no lanterns hang
    // there outside festivals (the 2017 Vesak photographs' lantern rows are seasonal and not built)
    if (lv <= 2) curtain(B, -5.6, 5.6, P + ph - 0.2, zFront + 0.36, 1.1, lv === 2);
    void lantern;
  }

  yield;
  // ------------------------------------------------------------------ forecourt
  const zFc = pz + pd0 / 2 + 0.5;
  {
    // granite paving: 600 x 600 slabs in a running bond, a border course, a slight fall to the street
    const fw = W + 4, fd = 11;
    if (lv <= 1) {
      const putSlab = B.proto('slab', 'stonePave', new THREE.BoxGeometry(0.597, 0.08, 0.597).translate(0, -0.04, 0));
      let seed = 11;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < Math.round(fw / 0.6); i++)
        for (let j = 0; j < Math.round(fd / 0.6); j++) {
          const x = -fw / 2 + 0.3 + i * 0.6 + (j % 2) * 0.3, z = zFc + 0.3 + j * 0.6;
          if (Math.abs(x) > fw / 2 - 0.3) continue;
          const tilt = (rnd() - 0.5) * 0.004;
          const c = new THREE.Color(C.granite).multiplyScalar(0.92 + rnd() * 0.1);
          putSlab(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, 0, (rnd() - 0.5) * 0.004)).setPosition(x, 0.1 - (z - zFc) * 0.006 + (rnd() - 0.5) * 0.003, z), c);
        }
      // joints: dark grout under the slabs
      B.add('matte', box(fw, 0.06, fd, 0, 0.0, zFc + fd / 2), '#5b5852', 0.8);
    } else B.add('stone', box(fw, 0.1, fd, 0, 0, zFc + fd / 2), C.granite, 0.95);
    // No lions or incense urn in front of the steps: the 2025-03-02 photographs (set5, Maxwell MRT entrance)
    // show plain granite paving there; the two stone guardian figures stand at the porch's outer columns and
    // are not modelled yet (no stand-in: docs/landmarks/HERO_LANDMARK_METHOD.md). lion() stays for reuse.
    void lion; void incenseUrn;
    // planters at the corners, red railings
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - 2.2), z = zFc + 4.5;
      B.add('matte', box(3.6, 0.5, 3.6, x, 0, z), '#d4cfc4', 0.85);
      B.add('matte', box(3.3, 0.06, 3.3, x, 0.5, z), '#3f3324', 0.8);
      if (lv <= 2) {
        const h = 1.8;
        for (const [a, b] of [[[-h, h], [h, h]], [[h, h], [h, -h]], [[h, -h], [-h, -h]], [[-h, -h], [-h, h]]] as [number, number][][])
          balustrade(B, new THREE.Vector2(x + a[0], z + a[1]), new THREE.Vector2(x + b[0], z + b[1]), 0.5, { mat: 'lacquer', h: 0.6, post: 1.2, lite: lv === 2 });
      }
    }
  }

  if (lv === 0) {
    dim('Podium (granite) height', P); dim('Facade width (ground hall column line)', W); dim('Ground hall depth (column line)', Dm);
    dim('Ground hall column height', H1 - 0.9); dim('Ground hall column diameter', 0.6); dim('Ground hall bay', 3.4, 'm (nominal)');
    dim('Upper block foot / tower balcony floor', Y2); dim('Tower plan width x depth (column line)', pvW); dim('Tower plan depth', pvD);
    dim('Tower column height', pvH - 0.75); dim('Tower bay', pvW / 3); dim('Tower column diameter', 0.4);
    dim('Upper block set back from the hall front', SETBACK); dim('Wing width (column line)', WW); dim('Width across the wings (column lines)', 2 * WX + WW); dim('Centre bay width', CWD + 0.6);
    dim('Centre bay recess behind the wings', RECESS); dim('Upper block depth', dU); dim('Wing bay', WW / 3);
    dim('Upper storey 1 height', HA1); dim('Upper storey 2 height', HA2); dim('Skirt eave storey (bracket storey) height', YB - YE);
    dim('Balcony floor (white fascia top)', YB); dim('White fascia depth', 1.4); dim('Top storey height', HB); dim('Upper column diameter', 0.5);
    dim('Wing balcony projection beyond the column line', 1.3); dim('Balustrade height (timber)', 1.05); dim('Balustrade post spacing', 1.5);
    dim('Porch width (column centres, outer)', 11.2); dim('Porch centre bay', 4.6); dim('Porch side bays', 3.3); dim('Porch depth (column centres)', pd0 - 1.0);
    dim('Porch column height', ph); dim('Porch column diameter', 0.62); dim('Porch platform height', P);
    dim('Main door: centre leaf pair width', 2.6); dim('Side doors width', 2.0); dim('Door height', Math.min(ph - 0.9, 4.0)); dim('Door studs per leaf', 45, 'count');
    dim('Name board (porch) width', 3.6); dim('Name board (porch) height', 1.05); dim('Name board (centre bay) width', 2.6);
    dim('Steps: number', 3, 'count'); dim('Steps: rise each', P / 3); dim('Steps: tread', 0.34); dim('Steps: width', 7.6);
    dim('Lantern diameter (porch pair)', 0.95); dim('Lantern drop below the eave beam', 0.55);
    dim('Forecourt depth', 11); dim('Forecourt slab', 0.6); dim('Forecourt fall to the street', 0.006, 'ratio');
    dim('Cover tile diameter', 0.16); dim('Tile row pitch', 0.3); dim('Tile course', 0.25); dim('End disc diameter', 0.173); dim('Drip tile apron depth', 0.13);
    dim('Ridge body height (main roofs)', 0.8); dim('Chiwei height (wing ridges)', 1.9);
    dim('Bracket cai, main eaves', caiMain); dim('Bracket cai, lesser eaves', caiSmall); dim('Bracket fen (main)', caiMain / 15);
    dim('Cap block (ludou) top', (32 * caiMain) / 15); dim('Cap block height', (20 * caiMain) / 15); dim('Wall arm (nidao gong) length', (62 * caiMain) / 15);
    dim('Long arm (man gong) length', (92 * caiMain) / 15); dim('End arm (ling gong) length', (72 * caiMain) / 15); dim('Small block (sandou) width', (16 * caiMain) / 15);
    dim('Flying rafter section', 0.1); dim('Eave rafter diameter', 0.13); dim('Rafter spacing', 0.32);
    dim('Column base plinth width', 0.6 * 1.9); dim('Column base lotus petals', 16, 'count'); dim('Column entasis: top diameter / foot', 0.86, 'ratio');
    dim('Window bar pitch', 0.09); dim('Window bar section (triangular)', 0.044);
  }
  yield;
  // ------------------------------------------------------------------ night lights (building frame)
  // the night light is a deep warm orange: lit white panels read peach (sRGB 237, 178, 135), the red frames
  // orange-red (152, 66, 42), in the 2024-05-14 19:29 photograph (set5); about 2300 K
  const K = new THREE.Color(1.0, 0.5, 0.24);
  const up = (x: number, y: number, z: number, ax: number, ay: number, az: number, I: number, outer: number, inner: number, reach: number) =>
    lights.push({ p: new THREE.Vector3(x, y, z), dir: new THREE.Vector3(ax - x, ay - y, az - z), color: K.clone().multiplyScalar(I), cone: new THREE.Vector3(Math.cos((outer * Math.PI) / 180), Math.cos((inner * Math.PI) / 180), reach) });
  // column uplights: grazing the porch's front columns from fittings in the floor
  const zFront = pz + pd0 / 2 - 0.4;
  for (const x of [-5.6, -2.3, 2.3, 5.6]) up(x, P + 0.05, zFront + 0.55, x, P + 4, zFront + 0.25, 14, 12, 5, 4.5);
  // lit eaves: wide washes from the balcony lines up into the brackets and soffits
  for (const sx of [-1, 1]) {
    up(sx * 2.8, P + ph + 0.2, zFront + 1.4, sx * 2.8, P + ph + 1.4, zFront + 0.6, 8, 70, 30, 3.5); // porch eave
    up(sx * (W / 2 - 4.5), Y2 + 0.1, zF + 0.6, sx * (W / 2 - 4.5), Y2 + 4.5, zF - 0.4, 9, 55, 25, 5.5); // tower walls and eave
    up(sx * WX, YB + 0.2, zU + dU / 2 + 1.4, sx * WX, YB + 4.6, zU + dU / 2, 10, 60, 25, 6.5); // wing top storeys
    up(sx * WX, YE - 2.0, zU + dU / 2 + 1.4, sx * WX, YE + 1.5, zU + dU / 2, 8, 60, 25, 5.5); // wing skirt-eave brackets
    up(sx * 3.2, YA + 0.2, zRc + 1.2, sx * 3.2, YA + 6, zRc, 6, 55, 20, 5.0); // recessed centre
  }
  // the lanterns' own light down onto the steps and columns
  // the porch's own downlights on the steps (the lit porch of the 2024-05-14 photographs)
  for (const x of [-4.0, 4.0]) up(x, P + ph - 0.3, zFront - 0.2, x, 0, zFront + 1.0, 4, 75, 30, 3.0);
  // the porch's gilt chiwei picked out by narrow beams from the tower balconies
  for (const sx of [-1, 1]) up(sx * 8.2, Y2 + 0.3, zF + 4.8, sx * 5.75, P + ph + 4.2, pz - 0.1, 10, 9, 4, 6);
  // the spire and pagoda caught by a narrow beam from the roof garden
  up(0, YB + HB + 0.6, zU - 2.5 + 6.5, 0, 33, zU - 2.5, 14, 12, 5, 14);

  yield;
  const stats = { level: lv, ...B.stats(), boards: lv <= 1 ? 2 : 0 };
  // hero and near levels cast no shadow of their own: the mid level's merged meshes do it for them as a
  // shadow proxy (buildHeroTemple), so the sun's shadow pass draws about 0.13 M triangles, not 1-3 M
  if (!o.noBuild) group.add(yield* B.buildSteps(lv === 3 ? 2 : (Math.min(lv, 2) as 0 | 1 | 2), { shadows: o.shadows ?? lv >= 2, slot: lv }));
  for (const c of group.children) if (c.name === 'hero:nameBoard') { addHeroFade((c as THREE.Mesh).material as THREE.Material, lv); c.castShadow = false; }
  // eave wash lines (building frame heights): porch and hall eave, tower balconies and eaves, skirt eaves, balconies, top eaves, pavilions
  const wash = { heights: [P + ph - 0.2, Y2 + 0.1, Y2 + pvH - 0.6, YE - 1.4, YB - 0.2, YB + HB - 0.3, yWingRidge - 0.9 + 2.2, 31.0], radius: Math.max(W, D) * 0.75 + 12, rise: 2.4, color: K.clone().multiplyScalar(1.1) };
  return { group, stats, lights, dims, wash };
}

/**
 * A pleated cloth curtain from x0 to x1 hanging from y (top) at z, h deep: vertical folds every 0.16 m,
 * 3 cm deep, a slight sag between the columns, panels of the five colours about 0.75 m wide.
 */
function curtain(B: Batch, x0: number, x1: number, y: number, z: number, h: number, lite: boolean) {
  const cols = ['#5b3f8c', '#efece4', '#c0302a', '#e8b630', '#2f8a46'].map((c) => new THREE.Color(c));
  const n = Math.max(5, Math.round((x1 - x0) / 0.75));
  const pw = (x1 - x0) / n;
  const fold = 0.16, segX = lite ? 2 : 6;
  for (let p = 0; p < n; p++) {
    const pos: number[] = [], idx: number[] = [];
    const nx = Math.round(pw / fold) * segX, ny = lite ? 1 : 4;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx, v = j / ny;
        const x = x0 + (p + u) * pw;
        const t = (x - x0) / (x1 - x0);
        const sag = 0.05 * Math.sin(Math.PI * t) * (1 - v * 0.3);
        const dz = 0.03 * Math.sin((2 * Math.PI * (x - x0)) / fold) * (0.6 + 0.4 * v);
        pos.push(x, y - v * h - sag, z + dz);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // folds: the hollows a little darker (baked occlusion from the fold phase)
    B.add('cloth', g, cols[p % 5], (q) => 0.8 + 0.2 * (0.5 + 0.5 * Math.sin((2 * Math.PI * (q.x - x0)) / fold)));
  }
}

/** gilt bronze spire (sorin): dew basin, nine rings, water flame, jewel */
function spire(B: Batch, x: number, y: number, z: number, h: number) {
  const prof: [number, number][] = [[0, 0], [0.55, 0], [0.6, 0.12], [0.45, 0.3], [0.5, 0.45]];
  const ringsTop = h * 0.72;
  prof.push([0.12, 0.5]);
  for (let i = 0; i < 9; i++) {
    const y0 = 0.55 + (i * (ringsTop - 0.6)) / 9;
    const r = 0.42 - i * 0.02;
    prof.push([0.12, y0], [r, y0 + 0.05], [r, y0 + 0.12], [0.12, y0 + 0.17]);
  }
  prof.push([0.12, ringsTop], [0.35, ringsTop + 0.15], [0.28, ringsTop + 0.4], [0.1, ringsTop + 0.55], [0.22, h - 0.45], [0.18, h - 0.2], [0.0, h]);
  const g = new THREE.LatheGeometry(prof.map(([r, yy]) => new THREE.Vector2(r, yy)), 20);
  g.translate(x, y, z);
  B.add('giltBronze', g, '#f0c060', 1, 'metric');
  void finial;
}

// ------------------------------------------------------------------ game integration

/** Switch: ?heroTemple=1/0, or localStorage zb.heroTemple = '1'/'0'. On by default above the low tier. */
export function heroTempleEnabled(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('heroTemple');
    if (q !== null) return q === '1' || q === 'true';
    const ls = localStorage.getItem('zb.heroTemple');
    if (ls !== null) return ls === '1';
    return !lowTierNow();
  } catch {
    return false;
  }
}

/**
 * Level switch distances (m), measured to the building's box (halls, porch and roofs; from the street in
 * front that is the porch front): hero to 50 m, near to 125 m, mid to 315 m, far beyond.
 */
export const HERO_LOD = [0, 50, 125, 315];
/** the hero level is built from this distance in (and dropped beyond HERO_DROP) */
export const HERO_BUILD = 150, HERO_DROP = 260;
/** cross-fade time between two levels (s) and the switch hysteresis (m) */
const FADE_S = 0.6, HYST = 3;
/** per frame: script time for the hero build (ms) and bytes uploaded to the GPU */
const BUILD_MS = 4, UPLOAD_BYTES = 6 * 1048576;

function geoBytes(g: THREE.BufferGeometry, m?: THREE.Object3D) {
  let b = 0;
  for (const a of Object.values(g.attributes)) b += (a as THREE.BufferAttribute).array.byteLength;
  if (g.index) b += g.index.array.byteLength;
  const im = m as THREE.InstancedMesh | undefined;
  if (im?.isInstancedMesh) b += im.instanceMatrix.array.byteLength + (im.instanceColor?.array.byteLength ?? 0);
  return b;
}

/**
 * Levels of detail for a hero building, driven once a frame from the main camera:
 *  - picks the level by the distance to the building's box, with hysteresis;
 *  - cross-fades the old and new level with a complementary ordered dither (heroFade) over FADE_S,
 *    so a switch never pops and never shows a hole;
 *  - builds the hero level on approach in BUILD_MS slices, then compiles its shaders in parallel
 *    (compileAsync) and uploads its buffers a few MB a frame before it is ever shown; until then the
 *    near level stays (no stand-in ever shows: the near level is the building at lower detail);
 *  - uploads the textures and the near/mid/far buffers in the first frames after load, whether or not
 *    the building is in view, so the first sight of it costs nothing;
 *  - switches the shadow proxy on while the hero or near level is shown.
 */
export class HeroLod {
  shown = 1;
  fade: { from: number; to: number; t0: number } | null = null;
  heroReady = false;
  private frame = -1;
  private steps: Generator<void, HeroBuild> | null = null;
  private heroBuild: HeroBuild | null = null;
  private queue: THREE.Object3D[] = [];
  private staged: THREE.Object3D[] = [];
  private stage = new THREE.Group();
  private texDone = new Set<THREE.Texture>();
  private camPos = new THREE.Vector3();
  private cullLists = new WeakMap<THREE.Object3D, THREE.Object3D[]>();
  /** tile meshes hidden this frame (sides facing away) */
  culled = 0;
  private inv = new THREE.Matrix4();
  /** what happened (for the sheets and the checks) */
  log: { buildMs: number; buildFrames: number; maxSliceMs: number; uploadFrames: number; uploadedMB: number; compileMs: number; switches: number } = { buildMs: 0, buildFrames: 0, maxSliceMs: 0, uploadFrames: 0, uploadedMB: 0, compileMs: 0, switches: 0 };
  heroStats: Record<string, unknown> | null = null;
  constructor(
    public slots: (THREE.Group | null)[],
    private proxy: THREE.Object3D,
    private holder: THREE.Group,
    private box: THREE.Box3,
    private root: THREE.Object3D,
    private makeHero: (() => Generator<void, HeroBuild>) | null,
  ) {
    this.stage.name = 'buddhaToothHero:upload';
    holder.add(this.stage);
    // near, mid, far and the proxy: uploaded over the first frames, wherever the camera is
    for (const g of slots) if (g) this.enqueue(g);
    this.apply();
  }
  private enqueue(g: THREE.Object3D) {
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) this.queue.push(o); });
  }
  /** distance from the camera to the building's box */
  dist(cam: THREE.Camera) {
    this.inv.copy(this.root.matrixWorld).invert();
    this.camPos.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(this.inv);
    return this.box.distanceToPoint(this.camPos);
  }
  private want(d: number) {
    let lv = 3;
    for (let i = 3; i >= 1; i--) if (d < HERO_LOD[i] + (this.shown <= i - 1 ? HYST : -HYST)) lv = i - 1;
    if (lv === 0 && !this.heroReady) lv = 1;
    return lv;
  }
  private apply(now = performance.now()) {
    let f = 1;
    if (this.fade) {
      f = Math.min(1, (now - this.fade.t0) / (FADE_S * 1000));
      if (f >= 1) { this.shown = this.fade.to; this.fade = null; }
    }
    for (let i = 0; i < 4; i++) {
      const g = this.slots[i];
      const on = this.fade ? i === this.fade.from || i === this.fade.to : i === this.shown;
      if (g) g.visible = on;
      const u = heroFade[i].value;
      if (this.fade && i === this.fade.to) u.set(f, 0);
      else if (this.fade && i === this.fade.from) u.set(1 - f, 1);
      else u.set(1, 0);
    }
    const midOn = (this.slots[2]?.visible ?? false) || (this.slots[3]?.visible ?? false);
    this.proxy.visible = !midOn;
  }
  /** called from the sentinel's onBeforeRender, mid-render: the work runs right after the frame */
  update(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) {
    const main = (window as any).__zb?.camera;
    if (main ? cam !== main : !(cam as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    if (r.info.render.frame === this.frame) return;
    this.frame = r.info.render.frame;
    queueMicrotask(() => this.tick(r, scene, cam));
  }
  phase: 'none' | 'building' | 'compiling' | 'uploading' | 'ready' = 'none';
  private tick(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) {
    // last frame's uploads are done: put the meshes back where they belong
    for (const m of this.staged) {
      (m as THREE.Mesh).geometry.setDrawRange(0, Infinity);
      m.frustumCulled = true;
      (m.userData.heroHome as THREE.Object3D).add(m);
    }
    this.staged.length = 0;
    // textures, one a frame as they arrive
    for (const t of heroTextures()) {
      if (this.texDone.has(t) || !t.image || !(t.image as HTMLImageElement).width) continue;
      r.initTexture(t);
      this.texDone.add(t);
      break;
    }
    // buffers: a few MB a frame, drawn once with nothing to draw (three uploads them when it projects them)
    let bytes = 0;
    while (this.queue.length && bytes < UPLOAD_BYTES) {
      const m = this.queue.shift()!;
      if (!m.parent) continue;
      bytes += geoBytes((m as THREE.Mesh).geometry, m);
      m.userData.heroHome = m.parent;
      m.visible = true;
      this.stage.add(m);
      (m as THREE.Mesh).geometry.setDrawRange(0, 0);
      m.frustumCulled = false;
      this.staged.push(m);
    }
    if (bytes) { this.log.uploadFrames++; this.log.uploadedMB = Math.round((this.log.uploadedMB + bytes / 1048576) * 10) / 10; }
    const d = this.dist(cam);
    // the hero level: build in slices, compile in parallel, upload, then allow it
    if (this.makeHero && this.phase === 'none' && d < HERO_BUILD) { this.steps = this.makeHero(); this.phase = 'building'; this.log.buildMs = 0; this.log.buildFrames = 0; this.log.maxSliceMs = 0; }
    if (this.phase === 'building' && this.steps) {
      const t0 = performance.now();
      while (performance.now() - t0 < BUILD_MS) {
        const res = this.steps.next();
        if (res.done) { this.heroBuild = res.value; this.steps = null; break; }
      }
      const dt = performance.now() - t0;
      this.log.buildMs = Math.round(this.log.buildMs + dt); this.log.buildFrames++; this.log.maxSliceMs = Math.max(this.log.maxSliceMs, Math.round(dt));
      if (this.heroBuild) {
        const g = this.heroBuild.group;
        this.heroStats = this.heroBuild.stats;
        this.heroBuild = null;
        g.visible = false;
        this.slots[0] = g;
        this.holder.add(g);
        this.phase = 'compiling';
        const t1 = performance.now();
        const done = () => { this.log.compileMs = Math.round(performance.now() - t1); this.enqueue(g); this.phase = 'uploading'; };
        g.visible = true;
        const p: Promise<unknown> = (r as any).compileAsync ? (r as any).compileAsync(g, cam, scene) : Promise.resolve(r.compile(g, cam, scene));
        g.visible = false;
        p.then(done, done);
      }
    }
    if (this.phase === 'uploading' && !this.queue.length && !this.staged.length) { this.phase = 'ready'; this.heroReady = true; }
    // drop the hero level far away
    if (this.phase === 'ready' && d > HERO_DROP && this.shown !== 0 && !this.fade) {
      const g = this.slots[0]!;
      this.holder.remove(g);
      g.traverse((o) => { const gg = (o as THREE.Mesh).geometry; if (gg && !gg.userData.keep) gg.dispose(); });
      this.slots[0] = null;
      this.heroReady = false;
      this.phase = 'none';
    }
    // hide the tile sides no camera here can see (Batch.cullPlane)
    const cp = this.camPos;
    for (let i = 0; i < 2; i++) {
      const g = this.slots[i];
      if (!g || !g.visible) continue;
      let list = this.cullLists.get(g);
      if (!list && (this.queue.length || this.staged.length)) continue; // wait until every mesh is home
      if (!list) { list = []; g.traverse((o) => { if (o.userData.cullPlanes) list!.push(o); }); this.cullLists.set(g, list); }
      let hidden = 0;
      for (const o of list) {
        if (o.parent === this.stage) { o.visible = true; continue; } // being uploaded this frame
        const P = o.userData.cullPlanes as Float32Array;
        let vis = false;
        for (let k = 0; k < P.length && !vis; k += 6) vis = (cp.x - P[k]) * P[k + 3] + (cp.y - P[k + 1]) * P[k + 4] + (cp.z - P[k + 2]) * P[k + 5] > 0;
        o.visible = vis;
        if (!vis) hidden++;
      }
      this.culled = hidden;
    }
    // pick the level; start a cross-fade when it changes
    const want = this.want(d);
    if (!this.fade && want !== this.shown) { this.fade = { from: this.shown, to: want, t0: performance.now() }; this.log.switches++; }
    this.apply();
  }
}

/**
 * Builds the hero temple on its OSM outline (same frame and footprint as src/game/buddhaTooth.ts) and
 * adds it to the scene. Returns the group with userData.collide rings like the old builder.
 */
export function buildHeroTemple(scene: THREE.Scene, ring: [number, number][]): THREE.Group {
  let ux = 0.879, uz = 0.477;
  {
    let best = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > best) { best = L; ux = (b[0] - a[0]) / L; uz = (b[1] - a[1]) / L; }
    }
  }
  const vx = -uz, vz = ux;
  let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
  for (const [x, z] of ring) {
    const u = x * ux + z * uz, v = x * vx + z * vz;
    umin = Math.min(umin, u); umax = Math.max(umax, u); vmin = Math.min(vmin, v); vmax = Math.max(vmax, v);
  }
  const midU = (umin + umax) / 2, midV = (vmin + vmax) / 2;
  const cx = midU * ux + midV * vx, cz = midU * uz + midV * vz;
  const D = umax - umin - 2;
  const W = Math.min(30, vmax - vmin - 2);
  const frontSign = midU > 0 ? -1 : 1;
  const fx = ux * frontSign, fz = uz * frontSign;
  const group = new THREE.Group();
  group.name = 'buddhaToothHero';
  group.position.set(cx, 0, cz);
  group.rotation.y = Math.atan2(fx, fz);
  const tier = ((window as any).__zb?.quality?.tier ?? 'medium') as string;
  // the engine's static batching must leave the temple alone: it would pull the level shown at that
  // moment out of the level switching and draw it for ever (GameEngine.batchStaticMeshes)
  group.userData.noBatch = true;
  const zFront = D / 2 + 0.5;
  // near, mid and far are built at load; the hero level is built on approach (HeroLod)
  const builds = ([1, 2, 3] as const).map((lv) => buildHeroTempleLocal(W, D, lv));
  const holder = new THREE.Group();
  holder.name = 'buddhaToothHero:levels';
  group.add(holder);
  const slots: (THREE.Group | null)[] = [null, builds[0].group, builds[1].group, builds[2].group];
  for (const g of slots) if (g) holder.add(g);
  // shadow proxy: the mid level's merged meshes cast the sun's shadow for the hero and near levels
  // (which cast none) and draw nothing in the colour pass (drawRange 0 there)
  const proxy = new THREE.Group();
  proxy.name = 'buddhaToothHero:shadowProxy';
  builds[1].group.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.castShadow) return;
    const pm = new THREE.Mesh(m.geometry, m.material);
    pm.castShadow = true;
    pm.receiveShadow = false;
    pm.userData.shadowOnly = true;
    pm.onBeforeRender = (_r, _s, _c, g) => g.setDrawRange(0, 0);
    pm.onAfterRender = (_r, _s, _c, g) => g.setDrawRange(0, Infinity);
    proxy.add(pm);
  });
  // a level that switches its own shadow off must still have one: fail loudly if the proxy came out empty
  if (!proxy.children.length) console.error('[heroTemple] shadow proxy is empty: the hero and near levels would cast no shadow');
  holder.add(proxy);
  group.updateMatrixWorld(true);
  // night lights to world space
  setHeroLights(builds[0].lights.map((l) => ({ ...l, p: group.localToWorld(l.p.clone()), dir: l.dir.clone().transformDirection(group.matrixWorld) })), 0, { center: [cx, cz], ...builds[0].wash });
  // the box the level distances are measured to (building frame: the halls, porch and roofs, not the
  // forecourt): from the street in front this is the porch front
  const box = new THREE.Box3(new THREE.Vector3(-W / 2 - 3, 0, zFront - D + 2), new THREE.Vector3(W / 2 + 3, 38, zFront + 6.5));
  const ctl = new HeroLod(slots, proxy, holder, box, group, tier !== 'low' ? () => heroTempleSteps(W, D, 0) : null);
  const sentinel = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  sentinel.frustumCulled = false;
  sentinel.name = 'buddhaToothHero:sentinel';
  sentinel.onBeforeRender = (r, sc, cam) => ctl.update(r, sc, cam);
  group.add(sentinel);
  const th = group.rotation.y, c = Math.cos(th), sn = Math.sin(th);
  const rect = (x0: number, x1: number, z0: number, z1: number): [number, number][] => ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as [number, number][]).map(([lx, lz]) => [cx + lx * c + lz * sn, cz - lx * sn + lz * c]);
  const rc = (x: number, z: number, w: number, d: number) => rect(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  const zF = D / 2 + 0.5, Dm = D - 4, zC = zF - Dm / 2, pd0 = 6.2, pz = zF + pd0 / 2 - 0.3, zFc = pz + pd0 / 2 + 0.5;
  group.userData.collide = [
    rc(0, zC, W + 2, Dm + 2),
    rc(0, pz, 12.4 + 1.4, pd0 + 1.0),
    rc(-(W / 2 - 2.2), zFc + 4.5, 3.6, 3.6), rc(W / 2 - 2.2, zFc + 4.5, 3.6, 3.6),
  ];
  group.userData.stats = builds.map((b) => b.stats);
  (window as any).__heroTemple = { stats: group.userData.stats, x: cx, z: cz, yaw: group.rotation.y, W, D, lod: ctl };
  scene.add(group);
  return group;
}
