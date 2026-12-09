// Draws a hawker table, its stools and its setting at the two close-up levels of detail from the
// layout of tableLayout.ts. Everything goes through a sink with Scatter's add(): the hall instances
// every part (one draw call per geometry and material for the whole hall), the workshop does the
// same with one table.
//
// Materials (samplers of their own): top 4, steel 4, set 4, food 4, broth 4, liquid 4, print 4, glass 2,
// decals 1 each; drink, ice and lid take none. All share three 1024 atlases, a 256 condensation
// pair and a 256 decal sheet.
import { useHallProbe } from '../maxwellLight';
import * as THREE from 'three';
import type { ScatterOpts } from './scatter';
import { bakeCondensation, bakeDecals, bakeFurnAtlasSteps, bakePrintAtlasSteps, bakeSetAtlasSteps, DECAL } from './tableTex';
import * as TG from './tableGeo';
import { brothGeo, dishGeo, leftoverGeo } from './tableFood';
import { MEALS, MX_SEAT_COUNT, MX_STOOL_COLOURS, MX_STOOL_TOP, MX_TABLE_COLOURS, mxSeatPos, type Placed, type TableSpec } from './tableLayout';
import { TABLE_TOP_H } from './tableFar';
import * as G from './propGeo';

export interface Sink {
  add(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, o?: ScatterOpts): void;
}
export interface TableKit {
  top: THREE.Material;
  steel: THREE.Material;
  set: THREE.Material;
  food: THREE.Material;
  broth: THREE.Material;
  /** opaque liquids: kopi, sauces, the drink in a glass */
  liquid: THREE.Material;
  print: THREE.Material;
  glass: THREE.Material;
  ice: THREE.Material;
  lid: THREE.Material;
  shadow: THREE.Material;
  wet: THREE.Material;
  /** everything that reflects the hall (for the dressing's reflection probe) */
  reflective: THREE.Material[];
}

type Keep = <T extends THREE.Material | THREE.Texture>(x: T) => T;
let live: TableKit | null = null;
export function makeTableKit(keep: Keep): TableKit {
  const it = makeTableKitSteps(keep);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}
/** makeTableKit as steps: one atlas bake per step (each is tens of milliseconds). */
export function* makeTableKitSteps(keep: Keep): Generator<string, TableKit, unknown> {
  const furn = yield* bakeFurnAtlasSteps();
  yield 'furnAtlas';
  const set = yield* bakeSetAtlasSteps();
  yield 'setAtlas';
  const print = yield* bakePrintAtlasSteps();
  yield 'printAtlas';
  const cond = bakeCondensation(), decals = keep(bakeDecals());
  yield 'decals';
  for (const t of [furn, set, print]) {
    keep(t.map);
    keep(t.normal);
    keep(t.orm);
  }
  keep(cond.alpha);
  keep(cond.normal);
  const pbr = (t: typeof furn, o: THREE.MeshPhysicalMaterialParameters = {}) =>
    keep(new THREE.MeshPhysicalMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, ...o }));
  const kit: TableKit = {
    // moulded fibreglass top and seats: a gelcoat shine over the coloured body, dulled where it is worn
    top: pbr(furn, { clearcoat: 0.55, clearcoatRoughness: 0.12, normalScale: new THREE.Vector2(0.6, 0.6) }),
    steel: pbr(furn),
    set: pbr(set, { clearcoat: 0.35, clearcoatRoughness: 0.18, normalScale: new THREE.Vector2(0.8, 0.8) }),
    food: pbr(set, { vertexColors: true, clearcoat: 0.2, clearcoatRoughness: 0.3 }),
    // broth lets the noodles under its surface show through
    broth: pbr(set, { clearcoat: 1, clearcoatRoughness: 0.04, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.8 }),
    liquid: pbr(set, { clearcoat: 1, clearcoatRoughness: 0.04 }),
    print: pbr(print, { clearcoat: 0.3, clearcoatRoughness: 0.15 }),
    glass: keep(new THREE.MeshPhysicalMaterial({ color: '#f4fbff', alphaMap: cond.alpha, normalMap: cond.normal, normalScale: new THREE.Vector2(0.9, 0.9), transparent: true, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide })),
    ice: keep(new THREE.MeshPhysicalMaterial({ color: '#eef8ff', transparent: true, opacity: 0.62, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.8, depthWrite: false })),
    lid: keep(new THREE.MeshPhysicalMaterial({ color: '#f6f8f8', transparent: true, opacity: 0.55, roughness: 0.2, clearcoat: 0.8, depthWrite: false })),
    shadow: keep(new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: decals, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })),
    wet: keep(new THREE.MeshPhysicalMaterial({ color: '#1a120c', alphaMap: decals, transparent: true, opacity: 0.5, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })),
    reflective: [],
  };
  // box-projected hall probe (maxwellLight.ts): the tops and seats carry the roof, the skylights and the lit stalls
  // as the broad pale sheen of the 2024-05-14 photographs
  for (const m of [kit.top, kit.steel]) useHallProbe(m as THREE.MeshStandardMaterial);
  kit.reflective = [kit.top, kit.steel, kit.set, kit.food, kit.broth, kit.liquid, kit.print, kit.glass, kit.ice, kit.lid, kit.wet];
  live = kit;
  return kit;
}
/** Point the table materials at the hall's reflection probe (or back at the sky with null). */
export function setTableEnv(env: THREE.Texture | null) {
  if (!live) return;
  for (const m of live.reflective) {
    (m as THREE.MeshStandardMaterial).envMap = env;
    m.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ colours
/** Tray colours in the photographs: dark brown and charcoal; green is the halal tray. */
const TRAYS = TG.TRAY_COLOURS;
/** Melamine crockery: cream, and the solid red, orange and green of the cleaners' trolley. */
const CROCKERY = ['#f1ede2', '#c23a2c', '#dd7a2c', '#f1ede2'];
const HALAL_GREEN = '#2f8a5a';
const DRINK: Record<string, string> = { kopi: '#2e1a0e', teh_tarik: '#b07a44', sugarcane: '#b9bf5a', bandung: '#f09ab4', lime_juice: '#c3d86a', barley: '#dccfa2' };
const TISSUES = ['#ffffff', '#ffd9e6', '#d9efff', '#fff3c9', '#e2f6da'];
const CLOTHS = ['#f0de4a', '#6aaee0', '#f0a0b4'];
const HALAL = new Set(MEALS.filter((m) => m.halal).map((m) => m.k as string));

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function at(base: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'));
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)).premultiply(base);
}
const bucket = (fill: number) => (fill > 0.7 ? 0.92 : fill > 0.35 ? 0.55 : 0.12);

export interface EmitOpts {
  /** Scatter options added to every part (near / from pick the level of detail by distance) */
  o?: ScatterOpts;
  tableColour: number;
  stoolColour: number;
  /** turn of the top's wear pattern, so neighbouring tables do not match */
  spin?: number;
}

/** Table top, pedestal, footing and four stools. `base` puts the table's floor centre in place. */
export function emitFurniture(S: Sink, K: TableKit, lod: TG.Lod, base: THREE.Matrix4, e: EmitOpts) {
  const o = e.o ?? {};
  const T = TABLE_TOP_H;
  S.add(TG.tableTopGeo(lod), K.top, at(base, 0, T, 0, e.spin ?? 0), { ...o, shadow: true, color: MX_TABLE_COLOURS[e.tableColour] });
  S.add(TG.tableUnderGeo(lod), K.steel, at(base, 0, T, 0), o);
  S.add(TG.pedestalGeo(lod, T - TG.TOP_THICK), K.steel, at(base, 0, 0, 0), { ...o, shadow: true });
  S.add(TG.tableFootingGeo(lod), K.steel, at(base, 0, 0, 0), { ...o, shadow: true });
  for (let s = 0; s < MX_SEAT_COUNT; s++) {
    const p = mxSeatPos(s);
    S.add(TG.stoolSeatGeo(lod), K.top, at(base, p.x, MX_STOOL_TOP, p.z, s * 1.7 + (e.spin ?? 0)), { ...o, shadow: true, color: MX_STOOL_COLOURS[e.stoolColour] });
    S.add(TG.stoolPostGeo(lod, MX_STOOL_TOP - 0.04), K.steel, at(base, p.x, 0, p.z, s), { ...o, shadow: true });
    S.add(TG.stoolFootingGeo(lod), K.steel, at(base, p.x, 0, p.z, s * 2.1), { ...o, shadow: true });
  }
}

/** Everything on the table (and the tissue packets on its stools). */
export function emitSetting(S: Sink, K: TableKit, lod: TG.Lod, base: THREE.Matrix4, spec: TableSpec, items: Placed[], e: EmitOpts) {
  const o = e.o ?? {};
  const sh = { ...o, shadow: true };
  const T = TABLE_TOP_H;
  const decal = (reg: keyof typeof DECAL, mat: THREE.Material, x: number, y: number, z: number, sx: number, sz: number, yaw = 0) =>
    S.add(TG.decalGeo(DECAL[reg]), mat, at(base, x, y + 0.0007, z, yaw, 0, 0, sx, 1, sz), { ...o, renderOrder: 1 });
  const dregs = new THREE.Color();
  items.forEach((it, i) => {
    const y = it.on === 'stool' ? MX_STOOL_TOP : T + it.y;
    const fp = it.fp;
    const r = fp.kind === 'circle' ? fp.r : 0;
    // a soft contact shadow under everything that stands on a surface
    if (it.rests < 0) {
      if (fp.kind === 'circle') decal('shadow', K.shadow, it.x, y, it.z, r * 2.5, r * 2.5);
      else if (it.kind !== 'tray') decal('shadow', K.shadow, it.x, y, it.z, fp.hw * 2.5, fp.hd * 2.6, fp.yaw);
      else decal('shadow', K.shadow, it.x, y, it.z, fp.hw * 2.24, fp.hd * 2.3, fp.yaw);
    }
    switch (it.kind) {
      case 'tray': {
        if (fp.kind !== 'rect') break;
        S.add(TG.trayGeo(lod, +(fp.hw * 2).toFixed(3), +(fp.hd * 2).toFixed(3), fp.cr), K.set, at(base, it.x, y, it.z, it.yaw), { ...sh, color: TRAYS[(it.v % 8) % TRAYS.length] });
        break;
      }
      case 'bowl': {
        const halal = HALAL.has(it.dish ?? '');
        S.add(TG.bowlGeo(lod), K.set, at(base, it.x, y, it.z, it.yaw), { ...sh, color: halal ? HALAL_GREEN : CROCKERY[it.v % 4] });
        const served = it.fill >= 0.3 ? dishGeo(it.dish ?? 'fishball_mee', lod) : leftoverGeo('soup', lod);
        S.add(served.food, K.food, at(base, it.x, y, it.z, it.yaw), o);
        if (served.broth) S.add(brothGeo(served.broth.level, lod), K.broth, at(base, it.x, y, it.z, it.yaw), { ...o, color: served.broth.colour });
        break;
      }
      case 'plate': {
        const halal = HALAL.has(it.dish ?? '');
        S.add(TG.plateGeo(lod), K.set, at(base, it.x, y, it.z, it.yaw), { ...sh, color: halal ? HALAL_GREEN : CROCKERY[(it.v + 3) % 4] });
        const served = it.fill >= 0.3 ? dishGeo(it.dish ?? 'chicken_rice', lod) : leftoverGeo(it.food === 'dry' ? 'dry' : 'rice', lod);
        S.add(served.food, K.food, at(base, it.x, y, it.z, it.yaw), o);
        break;
      }
      case 'stack': {
        // crockery collected by the cleaner: bowls nested, chopsticks and a tissue dropped in the top one
        for (let k = 0; k < it.v; k++) S.add(TG.bowlGeo(lod), K.set, at(base, it.x + (k % 2) * 0.003, y + k * 0.019, it.z, it.yaw + k * 1.9, 0.02 * k, 0), { ...sh, color: CROCKERY[(i + k) % 3] });
        const yt = y + (it.v - 1) * 0.019;
        const left = leftoverGeo('soup', lod);
        S.add(left.food, K.food, at(base, it.x, yt, it.z, it.yaw), o);
        if (left.broth) S.add(brothGeo(left.broth.level, lod), K.broth, at(base, it.x, yt, it.z), { ...o, color: left.broth.colour });
        S.add(TG.chopsticksGeo(lod), K.set, at(base, it.x + 0.01, yt + 0.04, it.z, it.yaw + 0.6, 0, 0.42), o);
        S.add(TG.usedTissueGeo(lod, 2), K.set, at(base, it.x - 0.02, yt + 0.02, it.z + 0.01), o);
        break;
      }
      case 'saucer': {
        S.add(TG.sauceDishGeo(lod), K.set, at(base, it.x, y, it.z, it.yaw), { ...o, color: '#f4f1e8' });
        S.add(TG.sauceGeo(lod), K.liquid, at(base, it.x, y, it.z, it.yaw), { ...o, color: it.v ? '#2a140a' : '#c2301a' });
        break;
      }
      case 'glass':
      case 'ppcup': {
        const pp = it.kind === 'ppcup';
        const sx = pp ? 1.2 : 1, sy = pp ? 0.96 : 1;
        const f = bucket(it.fill);
        dregs.set(DRINK[it.dish ?? ''] ?? '#dccfa2');
        S.add(TG.glassLiquidGeo(lod, f), K.liquid, at(base, it.x, y, it.z, it.yaw, 0, 0, sx, sy, sx), { ...o, color: dregs });
        if (f > 0.3 && it.dish !== 'kopi') S.add(TG.iceGeo(lod, f), K.ice, at(base, it.x, y, it.z, it.yaw, 0, 0, sx, sy, sx), { ...o, renderOrder: 2 });
        const g = TG.glassGeo(lod);
        if (!lod) S.add(g.inner, K.glass, at(base, it.x, y, it.z, it.yaw, 0, 0, sx, sy, sx), { ...o, renderOrder: 3 });
        S.add(g.outer, pp ? K.lid : K.glass, at(base, it.x, y, it.z, it.yaw, 0, 0, sx, sy, sx), { ...o, renderOrder: 4 });
        if (pp) S.add(G.cupLidGeo(), K.lid, at(base, it.x, y - 0.002, it.z, 0, 0, 0, 0.96, 1, 0.96), { ...o, renderOrder: 5 });
        if (it.fill > 0.08 || pp) S.add(TG.strawGeo(lod), K.set, at(base, it.x, y, it.z, it.yaw + 2, 0, 0, sx, pp ? 1.08 : 1, sx), o);
        // a cold glass sweats: a ring of water where it stands
        if (f > 0.3) decal('ring', K.wet, it.x, y, it.z, r * 2.9, r * 2.9, it.yaw);
        break;
      }
      case 'can':
        S.add(TG.canGeo(lod, it.v % 2), K.print, at(base, it.x, y, it.z, it.yaw + 2.2), sh);
        decal('ring', K.wet, it.x, y, it.z, r * 2.7, r * 2.7, it.yaw);
        break;
      case 'kopi': {
        const cup = TG.kopiCupGeo(lod);
        S.add(TG.kopiSaucerGeo(lod), K.set, at(base, it.x, y, it.z, it.yaw), { ...sh, color: '#f6f3ea' });
        const m = at(base, it.x, y + TG.KOPI_CUP_Y, it.z, it.yaw - 0.9);
        S.add(cup.cup, K.set, m, { ...sh, color: '#f6f3ea' });
        S.add(cup.band, K.print, m, o);
        if (it.fill > 0.1) S.add(TG.kopiLiquidGeo(lod), K.liquid, at(base, it.x, y + TG.KOPI_CUP_Y - (1 - it.fill) * 0.03, it.z, 0, 0, 0, 1 - (1 - it.fill) * 0.16, 1, 1 - (1 - it.fill) * 0.16), { ...o, color: it.dish === 'teh_tarik' ? DRINK.teh_tarik : DRINK.kopi });
        if (!lod) S.add(TG.teaspoonGeo(lod), K.set, at(base, it.x + Math.cos(it.yaw) * 0.012, y + 0.0085, it.z - Math.sin(it.yaw) * 0.012 + 0.048, it.yaw + 0.25, 0, 0.1), o);
        break;
      }
      case 'chopsticks': {
        const d = it.rests >= 0 ? items[it.rests] : null;
        const lift = d ? (d.kind === 'bowl' ? TG.BOWL_RIM_Y : TG.PLATE_RIM_Y) : 0;
        S.add(TG.chopsticksGeo(lod), K.set, at(base, it.x, y + lift, it.z, it.yaw, 0, d ? 0.015 : 0), sh);
        break;
      }
      case 'spoon': {
        // bowl of the spoon in the soup, the handle's curve resting on the rim
        const d = it.rests >= 0 ? items[it.rests] : null;
        S.add(TG.soupSpoonGeo(lod), K.set, at(base, it.x, y + (d ? (d.fill < 0.3 ? 0.014 : 0.05) : 0), it.z, it.yaw, 0, d ? (d.fill < 0.3 ? 0.42 : 0.07) : 0), { ...sh, color: it.v ? HALAL_GREEN : '#f4f1e8' });
        break;
      }
      case 'forkspoon':
        S.add(TG.forkSpoonGeo(lod), K.set, at(base, it.x, y + TG.PLATE_RIM_Y + 0.002, it.z, it.yaw, 0, 0.06), sh);
        break;
      case 'tissue':
        S.add(TG.tissuePackGeo(lod), K.print, at(base, it.x, y, it.z, it.yaw), { ...sh, color: TISSUES[it.v % TISSUES.length] });
        break;
      case 'usedTissue':
        S.add(TG.usedTissueGeo(lod, 1 + (it.v % 3)), K.set, at(base, it.x, y, it.z, i * 1.7), sh);
        break;
      case 'buzzer':
        S.add(TG.buzzerGeo(lod), K.print, at(base, it.x, y, it.z, it.yaw), sh);
        break;
      case 'cloth':
        S.add(TG.clothGeo(lod), K.set, at(base, it.x, y, it.z, it.yaw), { ...sh, color: CLOTHS[it.v % 3] });
        decal('spill', K.wet, it.x + 0.09, y, it.z + 0.05, 0.2, 0.16, it.yaw);
        break;
    }
  });
  // crumbs where people have eaten
  spec.seats.forEach((s, k) => {
    if (s.state !== 'diner' && s.state !== 'left') return;
    const l = Math.hypot(s.x, s.z) || 1;
    const rr = (spec.shape.kind === 'round' ? spec.shape.r : 0.4) - 0.07;
    decal('crumbs', K.shadow, (s.x / l) * rr + (k % 2 ? 0.05 : -0.04), T, (s.z / l) * rr, 0.1, 0.1, k * 1.3 + spec.seed);
  });
  // a table just wiped is still wet in streaks
  if (spec.clearing) decal('spill', K.wet, -0.12, T, 0.1, 0.34, 0.2, spec.seed);
}
