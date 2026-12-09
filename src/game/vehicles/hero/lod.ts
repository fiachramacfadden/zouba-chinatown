// Levels of detail of the hero taxi. One set of surfaces serves all four: the skin is tessellated at the
// level's tolerance, parts are dropped by `maxLod`, fixed-density parts are thinned by vertex clustering, and
// from the near level down the survivors are merged by material (and, further out, many materials become one
// vertex-coloured material), so the number of draw calls falls with the triangles.
//
//   0 hero  the car the player is in or standing beside, photo mode   300k to 600k triangles
//   1 near  other taxis close by                                       about 60k
//   2 mid                                                              about 12k
//   3 far                                                              about 1.5k
import * as THREE from 'three';
import { heroMaterial, isTransparent } from './materials';
import { cellMeans, clusterGeometry, geometryBytes, mergeItems, triCount, type CellMeans, type MergeItem } from './simplify';
import { AXLE_F, AXLE_R, SPEC, WHEEL_Y } from './spec';
import type { HeroPart, MatKey, NodeKey } from './types';

export type Lod = 0 | 1 | 2 | 3;

export const LOD_NAMES = ['hero', 'near', 'mid', 'far'] as const;

/** Chord tolerance and longest edge of the outer skin (metres), per level. Normals come from the surface
 *  itself at every vertex, so a looser tolerance moves the silhouette by that much and leaves the reflections
 *  where they were. The workshop's studio build (no `lod`: 0.00015 and 0.028, over a million triangles for the
 *  whole car) is for close-up stills. */
export const LOD_SKIN: Record<Lod, { tol: number; maxLen: number }> = {
  0: { tol: 0.0015, maxLen: 0.1 },
  1: { tol: 0.005, maxLen: 0.2 },
  2: { tol: 0.016, maxLen: 0.4 },
  // the far level is cut at the mid level's tolerance and then clustered: the outlines are cut triangle by
  // triangle, and a triangle much larger than a window loses it
  3: { tol: 0.016, maxLen: 0.4 },
};
/** Vertex clustering of the parts whose builders have one density (0 = as built): the grid cell is the
 *  larger of `cell` metres and the part's diagonal / `per`, so a mirror cap and the cowl panel both end up
 *  with a sensible number of facets. By family: trim, lamp internals, cabin, the inner shells behind the
 *  skin, and the skin itself (far level only; elsewhere its tolerance does the work and its reflections
 *  are the car). Wheels are never clustered: their builder has proper levels. */
export type Family = 'skin' | 'inner' | 'lamp' | 'cabin' | 'wheel' | 'trim';
type Thin = { cell: number; per: number } | null;
export const LOD_THIN: Record<Exclude<Family, 'wheel'>, Record<Lod, Thin>> = {
  trim: { 0: null, 1: { cell: 0.012, per: 40 }, 2: { cell: 0.022, per: 18 }, 3: { cell: 0.06, per: 6 } },
  lamp: { 0: null, 1: { cell: 0.012, per: 32 }, 2: { cell: 0.03, per: 10 }, 3: { cell: 0.06, per: 5 } },
  cabin: { 0: null, 1: { cell: 0.011, per: 48 }, 2: null, 3: null },
  inner: { 0: null, 1: { cell: 0.04, per: 20 }, 2: { cell: 0.09, per: 10 }, 3: null },
  skin: { 0: null, 1: null, 2: null, 3: { cell: 0.12, per: 1e9 } },
};

/** Where the builders do not say: the last level that still shows a part, by name (first match wins). */
const MAXLOD_RULES: [RegExp, Lod][] = [
  // ---- lamps (lamps.ts): outer lenses to the end; what gives a lamp its look behind the lens (rims, bowls,
  // reflectors, bezels, light guides and emitters) to the mid level; the small optics near only
  [/_lens_in_/, 0],
  [/^(headlamp|tail|fog)_lens(_clear)?_[LR]$/, 3],
  [/^(intake|slot)_recess_/, 3],
  [/^(headlamp|tail|fog)_.*(rim|well|bowl|refl|divider|bezel_[LR]|guide|pipe|facets)/, 2],
  [/^(headlamp|tail|fog)_/, 1],
  [/^(intake|slot)_/, 0], // slats: thinned they turn to spikes, and the dark recess reads the same from 9 m
  // ---- trim (trim.ts)
  [/^handle[FR]_scoop_/, 3], // closes the hole the handle recess leaves in the door skin
  [/^handle[FR]_bar_/, 2],
  [/^handle[FR]_/, 1],
  [/^mirror_cap_/, 3],
  [/^mirror_(skirt|arm|glass|sail)_/, 2],
  [/^mirror_/, 1],
  [/_belt_[LR]$/, 2],
  [/^cowl$/, 3],
  [/^wiper/, 1],
  [/^sharkfin$/, 2],
  [/^sign_(body|faces)$/, 3],
  [/^sign_base$/, 2],
  [/^sign_/, 1],
  [/^plate[FR]_face$/, 2],
  [/^plate[FR]_/, 1],
  [/^emblem/, 1],
  [/^tailgate_strip_|^hmsl_|^reflex_/, 2],
  [/^spoiler_lip_/, 3],
];
/** Where a builder's own value is wrong for the game: brake parts behind the wheel covers are hero only;
 *  the livery must not vanish at the mid level (a blue car with no markings is not a taxi); the cabin's
 *  button legends and printed notices cannot be read from outside the car and cost 5 MB of texture each. */
const MAXLOD_OVERRIDE: [RegExp, Lod][] = [
  [/_hub[FR][LR]$/, 0],
  [/^decal/, 2],
  [/^int_(labels|prints)/, 0],
  // small lit keys, lenses and clear covers of the cabin: a draw call each for a few pixels through the glass
  [/^int_(powerBlue|shiftBlue|doorReflex|acrylic|lampLens|buckleRed|coinBrass|key)/, 0],
];
export function maxLodOf(p: HeroPart): Lod {
  for (const [re, l] of MAXLOD_OVERRIDE) if (re.test(p.name)) return l;
  if (p.maxLod !== undefined) return p.maxLod;
  for (const [re, l] of MAXLOD_RULES) if (re.test(p.name)) return l;
  return 1;
}

/** Rest transform of a node in the vehicle's frame (hinged nodes hold vehicle-space geometry: identity). */
export function nodeMatrix(k: NodeKey, steering: THREE.Matrix4): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const w = /^(wheel|hub)([FR])([LR])$/.exec(k);
  if (w) {
    // wheel and hub nodes sit on the wheel centre; right-hand ones are the left-hand build mirrored
    const tr = w[2] === 'F' ? SPEC.trackFront : SPEC.trackRear;
    m.makeScale(w[3] === 'R' ? -1 : 1, 1, 1).setPosition((w[3] === 'L' ? 1 : -1) * (tr / 2), WHEEL_Y, w[2] === 'F' ? AXLE_F : AXLE_R);
  } else if (k === 'steeringWheel') m.copy(steering);
  return m;
}

// ---------------------------------------------------------------- materials of the lower levels
// A mesh per material is a draw call, and the showroom car has some ninety materials. Below the hero level
// the plain ones are folded together: the part's own colour goes into the vertex colour and one material
// draws them all. What is left as it was: paint, glass, lenses, lit parts, anything with a picture on it.
let flatMat: THREE.Material | null = null, metalMat: THREE.Material | null = null, farGlassMat: THREE.Material | null = null;
/** Plain opaque parts (plastics, rubber, cloth, primer): one material, the parts' own colours in the vertex colour. */
export function heroFlatMaterial() {
  if (!flatMat) { flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }); flatMat.name = 'hero_flat'; }
  return flatMat;
}
/** Bright metal parts (chrome, alloy, zinc, lamp reflectors) at the near level. */
export function heroFlatMetalMaterial() {
  if (!metalMat) { metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 1 }); metalMat.name = 'hero_flatMetal'; }
  return metalMat;
}
/** Far level: the glass is a dark gloss with nothing behind it. */
export function heroFarGlassMaterial() {
  if (!farGlassMat) { farGlassMat = new THREE.MeshStandardMaterial({ color: '#0d1114', roughness: 0.08, metalness: 0.2 }); farGlassMat.name = 'hero_farGlass'; }
  return farGlassMat;
}
const FLAT_TINT: Partial<Record<MatKey, string>> = {
  // what a lens or a lamp reads as from far off, unlit
  lensClear: '#aab0b6', lensRed: '#8a0a12', lensAmber: '#c9780e', lensSmoke: '#1a1c1e', reflector: '#b9bdc2', chrome: '#c9ccd0',
  emitWhite: '#f1f4f8', emitWarm: '#f3e6cc', emitRed: '#c2141a', emitAmber: '#c9780e', emitGreen: '#2fd456', emitBlue: '#3f73d9',
};
/** Near level: these stay themselves (their look is the car); every other keyed material is plain or metal. */
const KEEP_NEAR = new Set<MatKey>(['paint', 'blackGloss', 'glass', 'glassTint', 'glassScreen', 'lensClear', 'lensRed', 'lensAmber', 'lensSmoke', 'emitWhite', 'emitWarm', 'emitRed', 'emitAmber', 'emitGreen', 'emitBlue']);
const METAL = new Set<MatKey>(['chrome', 'satinMetal', 'alloy', 'zinc', 'brakeDisc', 'heatShield', 'exhaust', 'reflector']);
const KEEP_MID = new Set<MatKey>(['paint', 'glass', 'glassTint', 'glassScreen', 'lensClear', 'lensRed', 'emitWhite', 'emitRed']);
const GLASS = new Set<MatKey>(['glass', 'glassTint', 'glassScreen']);

type Shade = { mat: MatKey | THREE.Material; tint?: THREE.Color; solid?: boolean };
type Std = THREE.MeshStandardMaterial;
const colourOf = (m: THREE.Material) => ((m as Std).color ?? new THREE.Color(1, 1, 1)).clone();
const hasPicture = (m: THREE.Material) => Boolean((m as Std).map || (m as Std).emissiveMap || (m as Std).alphaMap);
const glows = (m: THREE.Material) => { const e = (m as Std).emissive; return Boolean(e && (m as Std).emissiveIntensity > 0 && e.r + e.g + e.b > 0); };
/** The material a part is drawn with at a level. */
export function shade(p: HeroPart, lod: Lod, fam: Family): Shade {
  if (lod === 0) return { mat: p.mat };
  if (typeof p.mat === 'string') {
    const k = p.mat;
    if (lod === 1) return KEEP_NEAR.has(k) ? { mat: k } : { mat: METAL.has(k) ? heroFlatMetalMaterial() : heroFlatMaterial(), tint: colourOf(heroMaterial(k)) };
    if (lod === 2 && KEEP_MID.has(k)) return { mat: k };
    if (lod === 3 && k === 'paint') return { mat: k };
    if (lod === 3 && GLASS.has(k)) return { mat: heroFarGlassMaterial() };
    if (lod === 2 && isTransparent(k) && !FLAT_TINT[k]) return { mat: k };
    return { mat: heroFlatMaterial(), tint: FLAT_TINT[k] ? new THREE.Color(FLAT_TINT[k]) : colourOf(heroMaterial(k)) };
  }
  const m = p.mat;
  if (m.name === 'hero_tyreRubber') {
    // the tyre's shader reads tread depth from the vertex colour (and squashes the contact patch): kept near, plain rubber beyond
    if (lod === 1) return { mat: m };
    return { mat: heroFlatMaterial(), tint: new THREE.Color('#101011'), solid: true };
  }
  if (lod === 1) {
    // near: a part's own material stays if it carries a picture, light or transparency, and in the lamps
    // (their optics are the look of the car's face); grain and weave that are only a normal map go plain
    if (hasPicture(m) || m.transparent || glows(m) || fam === 'lamp' || m.name === 'hero_wheelCover') return { mat: m };
    return { mat: (m as Std).metalness > 0.5 ? heroFlatMetalMaterial() : heroFlatMaterial(), tint: colourOf(m) };
  }
  // mid: while its picture is still readable; far: only what is lit (the roof sign)
  if (lod === 2 ? hasPicture(m) || m.transparent : Boolean((m as Std).emissiveMap)) return { mat: m };
  return { mat: heroFlatMaterial(), tint: colourOf(m) };
}

// ---------------------------------------------------------------- the plan of a level
export interface LodPlan {
  lod: Lod;
  /** Merge by node and material (always from the near level down). */
  merge?: boolean;
  /** Nodes kept as their own groups; parts of every other node are baked into the body. */
  keep?: (k: NodeKey) => boolean;
  /** false: no mesh casts a shadow, so shadow casters and the rest merge too (the game: a stand-in casts the car's shadow). */
  shadows?: boolean;
}
const WHEELS = /^wheel[FR][LR]$/;
const KEEP: Record<Lod, (k: NodeKey) => boolean> = {
  0: () => true,
  // near: the front doors can still open and the wheels steer; rear doors, bonnet and tailgate are shut for good
  1: (k) => WHEELS.test(k) || k === 'doorFL' || k === 'doorFR' || k === 'steeringWheel',
  2: (k) => WHEELS.test(k),
  3: () => false,
};
export const familyOf = (p: HeroPart, skin: Set<string>): Family =>
  skin.has(p.name) ? 'skin' : /^int_/.test(p.name) ? 'cabin' : /^wheel[FR][LR]_/.test(p.name) ? 'wheel' : /^(headlamp|tail|fog|intake|slot)_/.test(p.name) ? 'lamp' : /_(inner|gapfloor|jamb|seal|frit|in|card|edge)(_[LR])?$/.test(p.name) ? 'inner' : 'trim';
/** The part thinned for its level (or as it is). */
export function thin(p: HeroPart, lod: Lod, fam: Family, skinCells?: CellMeans): THREE.BufferGeometry {
  const t = fam === 'wheel' ? null : LOD_THIN[fam][lod];
  // the panels of the skin share one set of cells, so their common edges stay shut
  if (t && fam === 'skin') return clusterGeometry(p.geometry, t.cell, skinCells);
  // very small parts are left alone: clustering only pays where there is something to thin
  if (!t || triCount(p.geometry) <= 24) return p.geometry;
  if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
  const d = p.geometry.boundingBox!.max.distanceTo(p.geometry.boundingBox!.min);
  return clusterGeometry(p.geometry, Math.max(t.cell, d / t.per));
}

/** Drop, thin, re-shade and merge the parts of one level. `skin` names the outer panels (never clustered
 *  above the far level: their reflections are the car). */
export function planLevel(parts: HeroPart[], plan: LodPlan, steering: THREE.Matrix4, skin: Set<string>): HeroPart[] {
  const lod = plan.lod, keep = plan.keep ?? KEEP[lod], merge = plan.merge ?? lod >= 1;
  const shown = parts.filter((p) => maxLodOf(p) >= lod && triCount(p.geometry) > 0);
  if (lod === 0 && !merge) return shown;
  const skinThin = LOD_THIN.skin[lod];
  const skinCells = skinThin ? cellMeans(shown.filter((p) => skin.has(p.name)).map((p) => p.geometry), skinThin.cell) : undefined;
  type Bin = { node: NodeKey; local: boolean; mat: MatKey | THREE.Material; transparent: boolean; cast: boolean; items: MergeItem[]; names: string[]; uv: boolean };
  const bins = new Map<string, Bin>();
  for (const p of shown) {
    const fam = familyOf(p, skin);
    const geometry = thin(p, lod, fam, skinCells);
    if (triCount(geometry) === 0) continue;
    const s = shade(p, lod, fam);
    const from = p.node ?? 'body', kept = keep(from), node = kept ? from : 'body';
    const local = kept && Boolean(p.local);
    const transparent = typeof s.mat === 'string' ? isTransparent(s.mat) : s.mat === p.mat ? p.transparent ?? s.mat.transparent : s.mat.transparent;
    const cast = plan.shadows !== false && !transparent && (p.castShadow ?? true);
    const matKey = typeof s.mat === 'string' ? s.mat : s.mat.uuid;
    const key = `${node}|${local ? 1 : 0}|${matKey}|${cast ? 1 : 0}`;
    let b = bins.get(key);
    if (!b) { b = { node, local, mat: s.mat, transparent: Boolean(transparent), cast, items: [], names: [], uv: true }; bins.set(key, b); }
    b.items.push({ geometry, tint: s.tint, solid: s.solid, matrix: !kept && p.local ? nodeMatrix(from, steering) : undefined });
    b.names.push(p.name);
    if (!geometry.getAttribute('uv')) b.uv = false;
  }
  const out: HeroPart[] = [];
  for (const b of bins.values()) {
    const m = typeof b.mat === 'string' ? heroMaterial(b.mat) : b.mat;
    const name = b.names.length === 1 ? b.names[0] : `${b.node}:${m.name || b.names[0]}${b.cast || plan.shadows === false ? "" : ":noshadow"}`;
    out.push({ name, geometry: mergeItems(b.items, b.uv), mat: b.mat, node: b.node, local: b.local, maxLod: lod, castShadow: b.cast, transparent: b.transparent, sources: b.names });
  }
  return out;
}

// ---------------------------------------------------------------- what a level costs
const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap', 'lightMap', 'displacementMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
  'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap', 'thicknessMap', 'specularIntensityMap', 'specularColorMap', 'iridescenceMap', 'iridescenceThicknessMap', 'anisotropyMap', 'gradientMap'] as const;

export interface HeroStats {
  lod: Lod;
  /** Triangles, meshes (one draw call each in the colour pass), vertices. */
  tris: number; calls: number; verts: number;
  /** Vertices x attribute bytes + indices. */
  geometryBytes: number;
  /** Every distinct texture of the level's materials: width x height x 4 x 4/3 (mip chain). */
  textureBytes: number;
  textures: { name: string; w: number; h: number; bytes: number }[];
  /** Per material: the texture units it takes of its own (the engine's lights, shadows and environment use about ten of the sixteen). */
  materials: { name: string; units: number; slots: string[]; tris: number; calls: number }[];
  maxUnits: number;
}

export function levelStats(lod: Lod, parts: HeroPart[]): HeroStats {
  const s: HeroStats = { lod, tris: 0, calls: 0, verts: 0, geometryBytes: 0, textureBytes: 0, textures: [], materials: [], maxUnits: 0 };
  const mats = new Map<THREE.Material, HeroStats['materials'][number]>(), texs = new Set<THREE.Texture>(), geos = new Set<THREE.BufferGeometry>();
  for (const p of parts) {
    const t = triCount(p.geometry);
    s.tris += t; s.calls++;
    if (!geos.has(p.geometry)) { geos.add(p.geometry); s.verts += p.geometry.getAttribute('position').count; s.geometryBytes += geometryBytes(p.geometry); }
    const m = typeof p.mat === 'string' ? heroMaterial(p.mat) : p.mat;
    let e = mats.get(m);
    if (!e) {
      const slots: string[] = [];
      for (const k of TEX_SLOTS) {
        const tx = (m as unknown as Record<string, THREE.Texture | null | undefined>)[k];
        if (!tx || !(tx as THREE.Texture).isTexture) continue;
        slots.push(k);
        if (texs.has(tx)) continue;
        texs.add(tx);
        const im = tx.image as { width?: number; height?: number } | undefined, w = im?.width ?? 0, h = im?.height ?? 0;
        const bytes = Math.round(w * h * 4 * (tx.generateMipmaps ? 4 / 3 : 1));
        s.textures.push({ name: `${m.name || p.name}.${k}`, w, h, bytes });
        s.textureBytes += bytes;
      }
      e = { name: m.name || p.name, units: slots.length, slots, tris: 0, calls: 0 };
      mats.set(m, e);
      s.materials.push(e);
      s.maxUnits = Math.max(s.maxUnits, slots.length);
    }
    e.tris += t; e.calls++;
  }
  return s;
}
