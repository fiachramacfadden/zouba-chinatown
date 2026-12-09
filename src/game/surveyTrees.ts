import * as THREE from 'three';
import { buildPalm, buildSpeciesTree, leafCardMaterial, palmMaterials, type TreeForm, type TreeSpecies } from './foliage';

// Street and park trees from the NParks Trees.SG inventory (public/data/open/trees.json, see
// SOURCES.md): every surveyed tree in the cleared play area stands at its surveyed position, as one
// of six crown archetypes matched to its species, sized from its height band and trunk girth.
//
// Rendering: one BatchedMesh per material (three leaf atlases, bark, and the three palm parts), so
// the whole inventory costs seven draw calls, with per-tree frustum culling (main and shadow
// cameras) and a per-tree swap to a light distant form past ~90 m.

// ---------------------------------------------------------------- survey extent

/** Extent of trees.json (local metres). Inside it the survey replaces guessed public planting. */
export const SURVEY_WINDOW = { minX: -560, maxX: 420, minZ: -540, maxZ: 670 };

/**
 * True where guessed street / park trees give way to the survey. Private planting the survey does
 * not cover (temple forecourts, Maxwell Food Centre's palms, the pavilion roof garden) is kept by
 * simply not asking.
 */
export function surveyCovers(x: number, z: number) {
  const w = SURVEY_WINDOW;
  return x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ;
}

// ---------------------------------------------------------------- archetypes

export type TreeArchetype = 'rain' | 'angsana' | 'flame' | 'tembusu' | 'seaapple' | 'palm';

/**
 * Genus -> crown archetype, from the inventory's commonest species:
 *  rain     : wide low umbrella on raking limbs (Rain Tree, banyans and figs, Tamarind)
 *  angsana  : tall trunk, broad rounded crown with drooping outer sprays (Angsana, Trumpet Tree,
 *             mahoganies, rosewoods)
 *  flame    : open flat-topped crown of fine foliage (Yellow Flame, Flame Tree, crape myrtles,
 *             Madagascar Almond)
 *  tembusu  : straight leader, narrow conical / columnar crown (Tembusu, Chengal Pasir, Tristania,
 *             Golden Penda, Derum, Jelutong, kauri pines, Sterculia, Garcinia, nutmeg)
 *  seaapple : dense rounded dark crown on a short trunk (Sea Gutta, Kelat, Fiddlewood, frangipani,
 *             putat, champaca, Handkerchief Tree)
 *  palm     : every palm genus (Manila, Areca, royal and cabbage palms, Bentinck, foxtail...)
 */
const GENUS: Record<string, TreeArchetype> = {};
const add = (a: TreeArchetype, list: string) => list.split(/\s+/).filter(Boolean).forEach((g) => (GENUS[g] = a));
add('rain', 'Samanea Ficus Tamarindus Pithecellobium Albizia Libidibia Pisonia Artocarpus Enterolobium');
add('angsana', 'Pterocarpus Tabebuia Khaya Swietenia Dalbergia Chukrasia Erythrophleum Aphanamixis Lonchocarpus Vitex Cola Brachychiton Adinobotrys Couroupita Alstonia Grevillea Mangifera Calophyllum Millettia');
add('flame', 'Peltophorum Delonix Lagerstroemia Terminalia Cassia Senna Tecoma Melicope Lophanthera Saraca Dendrolobium Spathodea Bauhinia');
add('tembusu', 'Cyrtophyllum Fagraea Hopea Anthoshorea Rubroshorea Shorea Tristaniopsis Cratoxylum Xanthostemon Dyera Agathis Podocarpus Polyalthia Sterculia Neolitsea Myristica Melaleuca Garcinia Horsfieldia Knema Cinnamomum Elaeocarpus Carallia Aggreflorum Cleistanthus Diospyros Gnetum Pteleocarpa Ochanostachys Eurycoma Callistemon Casuarina Araucaria');
add('seaapple', 'Planchonella Syzygium Citharexylum Magnolia Barringtonia Cynometra Plumeria Cerbera Clusia Gardenia Stelechocarpus Gustavia Ardisia Phaleria Lepisanthes Arfeuillea Tabernaemontana Flacourtia Tarenna Manilkara Mimusops Pouteria Averrhoa Cordia Myrsine Limahlania Hibiscus Murraya');
add('palm', 'Adonidia Areca Roystonea Bentinckia Wodyetia Drymophloeus Brassiophoenix Satakentia Dictyosperma Livistona Calyptrocalyx Cocos Actinorhytis Archontophoenix Washingtonia Veitchia Ptychosperma Cyrtostachys Dypsis Pritchardia Licuala Elaeis Caryota');
/** palms with a thick trunk and long crownshaft (royal / cabbage / Alexandra / fan palms) */
const STOUT_PALMS = new Set(['Roystonea', 'Archontophoenix', 'Washingtonia', 'Livistona', 'Cocos', 'Elaeis', 'Satakentia']);

export function archetypeOf(scientific: string): TreeArchetype {
  const genus = (scientific || '').replace(/^[^A-Za-z]+/, '').split(/[\s']/)[0];
  return GENUS[genus] ?? 'seaapple';
}

/** Leaf atlas, tint and bark tint per archetype (tints multiply the shared materials). */
const LOOK: Record<Exclude<TreeArchetype, 'palm'>, { atlas: 0 | 1 | 2; leaf: string; bark: [number, number, number]; trunkMul: number; spec: TreeSpecies }> = {
  rain: { atlas: 0, leaf: '#c4cfa6', bark: [0.62, 0.6, 0.58], trunkMul: 1.2, spec: 'rain' },
  angsana: { atlas: 1, leaf: '#b6c39f', bark: [0.86, 0.8, 0.72], trunkMul: 1.0, spec: 'angsana' },
  flame: { atlas: 0, leaf: '#93a77e', bark: [0.96, 0.94, 0.9], trunkMul: 0.9, spec: 'flame' },
  tembusu: { atlas: 2, leaf: '#a9b49c', bark: [0.55, 0.48, 0.42], trunkMul: 0.85, spec: 'tembusu' },
  seaapple: { atlas: 1, leaf: '#8f9f80', bark: [0.85, 0.8, 0.76], trunkMul: 0.9, spec: 'seaapple' },
};
const ATLAS = ['/textures/foliage/raintree_atlas.png', '/textures/foliage/broadleaf_atlas.png', '/textures/foliage/tembusu_atlas.png'];
/** species spec values used to derive the forms (foliage.ts SPECIES) */
const SPEC: Record<TreeSpecies, { H: number; base: number; R: number }> = {
  rain: { H: 12.5, base: 4.4, R: 8.2 },
  angsana: { H: 13, base: 4.2, R: 6.2 },
  tembusu: { H: 12, base: 2.4, R: 4.3 },
  flame: { H: 10.5, base: 3.8, R: 5.8 },
  seaapple: { H: 8.5, base: 2.1, R: 3.3 },
  young: { H: 7.2, base: 2.3, R: 1.45 },
};

/** Growth forms: 0 newly planted (staked), 1 small, 2 mature, 3 big. Each is scaled per tree. */
const FORM_H = [5.2, 5.5, 10, 17];
function formOf(a: Exclude<TreeArchetype, 'palm'>, f: number, far: boolean): { species: TreeSpecies; form: TreeForm } {
  const L = LOOK[a];
  if (f === 0) return { species: 'young', form: { H: 5.2, base: 1.9, R: 1.6, trunkR: 0.07, far, cards: far ? 0.45 : 1, size: far ? 1.4 : 1 } };
  const sp = SPEC[L.spec];
  const H = FORM_H[f];
  const k = H / sp.H;
  const R = sp.R * k * [1, 0.95, 1, 1.08][f];
  const base = sp.base * k * (f === 1 ? 0.85 : 1);
  const trunkR = [0, 0.085, 0.19, 0.4][f] * L.trunkMul;
  const cards = [1, 1.0, 1.45, 2.0][f] * (far ? 0.42 : 1);
  const size = [1, 0.72, 1.0, 1.25][f] * (far ? 1.45 : 1);
  return { species: L.spec, form: { H, base, R, trunkR, cards, size, far } };
}

// ---------------------------------------------------------------- data

interface SurveyFile {
  fields: string[];
  species: [string, string, string, string][];
  items: [number, number, number, number | null, string, number | null, number | null, string, number | null, string, string][];
}

let pending: Promise<SurveyFile | null> | null = null;
/** Starts the fetch (call early, it runs alongside the build); resolves null if unavailable. */
export function loadSurveyTrees() {
  pending ??= fetch('/data/open/trees.json')
    .then((r) => (r.ok ? (r.json() as Promise<SurveyFile>) : null))
    .catch(() => null);
  return pending;
}

// ---------------------------------------------------------------- placement

export interface SurveyTreeOpts {
  parks: [number, number][][];
  /** planter / median rings: a tree inside one stands in a bed, even on a carriageway */
  planters: [number, number][][];
  onCarriageway: (x: number, z: number) => boolean;
  insideBuilding: (x: number, z: number, pad: number) => boolean;
  /** procedural landmark sites, the hall, the pavilion: no trunk may stand there */
  siteBlocked: (x: number, z: number) => boolean;
  treeGrate: (x: number, z: number, size?: number) => void;
  barkMat: THREE.Material;
  /**
   * True where the photogrammetry is cleared (the tile mask). Where the tiles are kept, their own
   * scanned trees stand and a modelled one would double them.
   */
  tilesCleared: (x: number, z: number) => boolean;
  /**
   * Hero trees (src/game/trees/hero, opt-in): the species id that draws this tree instead, or
   * null. Such trees keep their collision and props here but are not drawn by the batches.
   */
  hero?: (scientific: string) => string | null;
  /** the hero drawer also takes palms (the Blender-built trees do; the procedural hero trees do not) */
  heroPalms?: boolean;
}

export interface SurveyTreeResult {
  placed: number;
  nudged: number;
  skipped: { building: number; carriageway: number; site: number; keptTiles: number };
  byArchetype: Record<TreeArchetype, number>;
  grates: number;
  grateAt: [number, number][];
  /** trunk collision (cheap grid lookup) */
  blocked: (x: number, z: number, pad: number) => boolean;
  /** placed trunks for debugging / plots: [x, z, archetype, nudged] */
  trunks: [number, number, TreeArchetype, boolean][];
  /** survey trees not planted: [x, z, reason] */
  skippedAt: [number, number, string][];
  /** trunk collision for the player's car: knocked or breakable (young, slim) trees left out */
  carBlocked: (x: number, z: number, pad: number) => boolean;
  /** props layer (src/game/props): one record per planted tree */
  props: SurveyTreeProp[];
  /** trees handed to the hero-tree system: position, species, surveyed height and girth */
  heroSpots: { k: number; x: number; z: number; y: number; species: string; height: number; girth: number; yaw: number }[];
  /** hide / show one tree (knocked over, then reset); a hidden tree does not collide */
  setDown: (k: number, down: boolean) => void;
  /** the full-detail parts of tree k, for a stand-in that falls (geometry in the tree's own frame) */
  partsOf: (k: number) => { geo: THREE.BufferGeometry; mat: THREE.Material; matrix: THREE.Matrix4 }[];
}

export interface SurveyTreeProp {
  k: number;
  x: number;
  z: number;
  /** trunk radius (m) */
  r: number;
  H: number;
  girth: number;
  palm: boolean;
  /** a young or slim tree a car snaps; the rest stop a car like a wall */
  breakable: boolean;
}

/** GTA-style: saplings and slim young street trees snap; mature trunks are walls. */
export const BREAKABLE_GIRTH = 0.5;
export const BREAKABLE_HEIGHT = 8;

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function inRing(r: [number, number][], x: number, z: number) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function segDist(x: number, z: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
}
function ringDist(r: [number, number][], x: number, z: number) {
  let d = Infinity;
  for (let i = 0; i < r.length; i++) d = Math.min(d, segDist(x, z, r[i], r[(i + 1) % r.length]));
  return d;
}
const BAND_GIRTH: Record<string, number> = { '0.0 - 0.5': 0.35, '0.6 - 1.0': 0.8, '1.1 - 1.5': 1.3, '> 1.5': 2.0 };

interface Spot {
  x: number;
  z: number;
  arch: TreeArchetype;
  genus: string;
  H: number;
  girth: number;
  age: number;
  street: boolean;
  nudged: boolean;
  bed: boolean;
  hero: string | null;
}

const FY = 0.12;
/** trunk centre to kerb line, at least (m) */
const TRUNK_CLEAR = 0.6;

export function buildSurveyTrees(scene: THREE.Object3D, data: SurveyFile, o: SurveyTreeOpts): SurveyTreeResult {
  const stats: SurveyTreeResult = {
    placed: 0,
    nudged: 0,
    skipped: { building: 0, carriageway: 0, site: 0, keptTiles: 0 },
    byArchetype: { rain: 0, angsana: 0, flame: 0, tembusu: 0, seaapple: 0, palm: 0 },
    grates: 0,
    grateAt: [],
    blocked: () => false,
    trunks: [],
    skippedAt: [],
    carBlocked: () => false,
    props: [],
    setDown: () => undefined,
    partsOf: () => [],
    heroSpots: [],
  };
  const parkBoxes = o.parks.map((r) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { r, x0, x1, z0, z1 };
  });
  const nearPark = (x: number, z: number, pad: number) =>
    parkBoxes.some((b) => x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad && (inRing(b.r, x, z) || (pad > 0 && ringDist(b.r, x, z) < pad)));
  const inPlanter = (x: number, z: number) => o.planters.some((r) => inRing(r, x, z));

  const ok = (x: number, z: number): 'ok' | 'building' | 'carriageway' | 'site' => {
    if (o.siteBlocked(x, z)) return 'site';
    if (o.insideBuilding(x, z, 0.35)) return 'building';
    if (inPlanter(x, z)) return 'ok';
    // the whole trunk and its root flare on the footpath: a nudge that only cleared the centre
    // point left trunks standing half over the kerb line, in the traffic lane
    if (o.onCarriageway(x, z)) return 'carriageway';
    for (let k = 0; k < 8; k++) if (o.onCarriageway(x + Math.cos((k * Math.PI) / 4) * TRUNK_CLEAR, z + Math.sin((k * Math.PI) / 4) * TRUNK_CLEAR)) return 'carriageway';
    return 'ok';
  };

  const spots: Spot[] = [];
  for (const it of data.items) {
    const [x0, z0, si, girthM, band, hMin, hMax, , age, set] = it;
    if (!surveyCovers(x0, z0)) continue;
    if (!o.tilesCleared(x0, z0)) {
      stats.skipped.keptTiles++;
      stats.skippedAt.push([x0, z0, 'keptTiles']);
      continue;
    }
    let x = x0, z = z0, nudged = false;
    const why = ok(x, z);
    if (why !== 'ok') {
      // nudge up to 2.5 m to the nearest clear spot (survey positions are ~1 m accurate; our kerbs
      // and footprints are not perfect either)
      let found = false;
      for (let d = 0.5; d <= 2.5 && !found; d += 0.5)
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + d;
          const nx = x0 + Math.cos(a) * d, nz = z0 + Math.sin(a) * d;
          if (ok(nx, nz) === 'ok') {
            x = nx;
            z = nz;
            found = true;
            break;
          }
        }
      if (!found) {
        stats.skipped[why]++;
        stats.skippedAt.push([x0, z0, why]);
        continue;
      }
      nudged = true;
      stats.nudged++;
    }
    const sp = data.species[si] ?? ['', '', '', ''];
    const genus = (sp[0] || '').split(/[\s']/)[0];
    const arch = archetypeOf(sp[0]);
    const girth = girthM ?? BAND_GIRTH[band] ?? 0.5;
    let H: number;
    if (hMin != null && hMax != null) {
      const h = hash(x0 * 1.31 + z0 * 7.7);
      H = hMin + (hMax - hMin) * (0.25 + 0.55 * h);
      if (hMax <= 3) H = 2.4 + h * 0.8;
    } else H = 4 + girth * 6;
    const hero = (arch !== 'palm' || o.heroPalms) && o.hero ? o.hero(sp[0] || '') : null;
    spots.push({ x, z, arch, genus, H, girth, age: age ?? 10, street: set === 'S', nudged, bed: inPlanter(x, z), hero });
    stats.byArchetype[arch]++;
    stats.trunks.push([+x.toFixed(1), +z.toFixed(1), arch, nudged]);
  }
  stats.placed = spots.length;
  if (!spots.length) return stats;

  // ---- geometry: one form per (archetype, growth form, seed variant), near and far
  type Key = string;
  const leafGeo = new Map<Key, THREE.BufferGeometry>();
  const barkGeo = new Map<Key, THREE.BufferGeometry>();
  const formR = new Map<Key, number>();
  const palmGeo = new Map<Key, { trunk: THREE.BufferGeometry; shaft: THREE.BufferGeometry; fronds: THREE.BufferGeometry }>();
  const PALM_H = [4.6, 11];

  interface Inst { s: number; sx: number; yaw: number; key: Key; leafTint: THREE.Color; barkTint: THREE.Color; atlas: number; palm: boolean }
  const insts: Inst[] = [];
  for (const p of spots) {
    const h = hash(p.x * 0.37 + p.z * 1.13);
    const h2 = hash(p.x * 2.17 + p.z * 0.71);
    const v = h2 < 0.5 ? 0 : 1;
    const yaw = h * Math.PI * 2;
    if (p.arch === 'palm') {
      const stout = STOUT_PALMS.has(p.genus) && p.H > 8 ? 1 : 0;
      const key = `palm|${stout}|${v}`;
      // crown top sits ~2.3 m (short) / 3.2 m (stout) above the trunk top
      const s = THREE.MathUtils.clamp(p.H / (PALM_H[stout] + (stout ? 3.2 : 2.3)), 0.45, 1.9);
      insts.push({ s, sx: 1, yaw, key, leafTint: new THREE.Color(1, 1, 1).multiplyScalar(0.92 + h2 * 0.14), barkTint: new THREE.Color(1, 1, 1), atlas: -1, palm: true });
      continue;
    }
    const a = p.arch;
    const f = p.age <= 3 && p.H <= 6.5 && p.girth < 0.45 ? 0 : p.H < 7.5 ? 1 : p.H < 13.5 ? 2 : 3;
    const key = `${a}|${f}|${v}`;
    if (!formR.has(key)) formR.set(key, formOf(a, f, false).form.R ?? 3);
    const s = p.H / FORM_H[f];
    // crown width from girth: a stout trunk for its height carries a wider crown
    const expect = Math.max(0.25, p.H * 0.09);
    let sx = THREE.MathUtils.clamp(0.88 + 0.3 * (p.girth / expect - 1), 0.75, 1.4) * (0.92 + h * 0.16);
    // street trees are crown-lifted and pruned off the facades
    const R = formR.get(key)! * s;
    let clear = 1.5;
    for (const c of [2.5, 3.5, 4.5, 5.5, 7, 9]) if (!o.insideBuilding(p.x, p.z, c)) clear = c;
    sx = Math.min(sx, Math.max(0.55, (clear + 1.5) / R));
    const L = LOOK[a];
    const leafTint = new THREE.Color(f === 0 ? '#c2cca4' : L.leaf);
    leafTint.multiplyScalar(0.8 + h2 * 0.18);
    leafTint.offsetHSL((h - 0.5) * 0.025, 0, 0);
    const barkTint = new THREE.Color(...L.bark).multiplyScalar(0.92 + h * 0.16);
    insts.push({ s, sx, yaw, key, leafTint, barkTint, atlas: L.atlas, palm: false });
  }

  // build the forms in use
  const keys = [...new Set(insts.map((i) => i.key))];
  for (const key of keys) {
    const [a, fs, vs] = key.split('|');
    const v = +vs;
    for (const far of [false, true]) {
      const k2 = key + (far ? '|far' : '|near');
      if (a === 'palm') {
        const stout = +fs;
        palmGeo.set(k2, buildPalm(5 + v * 6 + stout * 13, PALM_H[stout], { trunk: stout ? 1.45 : 1, frondLen: stout ? 1.45 : 1, fronds: far ? 9 : undefined }));
      } else {
        const { species, form } = formOf(a as Exclude<TreeArchetype, 'palm'>, +fs, far);
        const g = buildSpeciesTree(3 + v * 17 + +fs * 7 + a.length * 5, species, form);
        leafGeo.set(k2, g.leaves);
        barkGeo.set(k2, g.bark);
      }
    }
  }

  // ---- batched meshes
  const vcount = (g: THREE.BufferGeometry) => g.attributes.position.count;
  const leafMats = ATLAS.map((u) => leafCardMaterial(u, '#ffffff'));
  const pm = palmMaterials();
  const make = (mat: THREE.Material, geos: THREE.BufferGeometry[], n: number, name: string) => {
    const verts = geos.reduce((s, g) => s + vcount(g), 0);
    const bm = new THREE.BatchedMesh(Math.max(1, n), Math.max(3, verts), 0, mat);
    bm.name = name;
    bm.castShadow = true;
    bm.receiveShadow = true;
    bm.frustumCulled = false; // per-tree culling inside
    bm.userData.surveyTrees = true; // keeps it out of the engine's static batching
    const ids = new Map<THREE.BufferGeometry, number>();
    const byId: THREE.BufferGeometry[] = [];
    for (const g of geos) {
      const id = bm.addGeometry(g);
      ids.set(g, id);
      byId[id] = g;
    }
    bm.userData.geos = byId; // geometry by id: a knocked tree's stand-in reuses it
    return { bm, ids };
  };
  const leafLists = ATLAS.map((_, ai) => insts.filter((i) => !i.palm && i.atlas === ai));
  const geoFor = (m: Map<Key, THREE.BufferGeometry>, list: Inst[]) => [...new Set(list.flatMap((i) => [m.get(i.key + '|near')!, m.get(i.key + '|far')!]))];
  const broad = insts.filter((i) => !i.palm);
  const palms = insts.filter((i) => i.palm);
  const batches: { bm: THREE.BatchedMesh; ids: Map<THREE.BufferGeometry, number> }[] = [];
  // per tree: [batch, instanceId, nearGeoId, farGeoId] parts
  const parts: [THREE.BatchedMesh, number, number, number][][] = insts.map(() => []);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const index = new Map(insts.map((i, k) => [i, k]));
  const fill = (b: { bm: THREE.BatchedMesh; ids: Map<THREE.BufferGeometry, number> }, list: Inst[], geo: (i: Inst, lod: 'near' | 'far') => THREE.BufferGeometry, tint: (i: Inst) => THREE.Color) => {
    for (const i of list) {
      const k = index.get(i)!;
      const gn = b.ids.get(geo(i, 'near'))!, gf = b.ids.get(geo(i, 'far'))!;
      const id = b.bm.addInstance(gf);
      const p = spots[k];
      q.setFromAxisAngle(up, i.yaw);
      pos.set(p.x, FY, p.z);
      scl.set(i.s * i.sx, i.s, i.s * i.sx);
      b.bm.setMatrixAt(id, m4.compose(pos, q, scl));
      b.bm.setColorAt(id, tint(i));
      parts[k].push([b.bm, id, gn, gf]);
    }
    batches.push(b);
    scene.add(b.bm);
  };
  leafLists.forEach((list, ai) => {
    if (!list.length) return;
    fill(make(leafMats[ai], geoFor(leafGeo, list), list.length, 'surveyTreeLeaves'), list, (i, l) => leafGeo.get(`${i.key}|${l}`)!, (i) => i.leafTint);
  });
  if (broad.length) fill(make(o.barkMat, geoFor(barkGeo, broad), broad.length, 'surveyTreeBark'), broad, (i, l) => barkGeo.get(`${i.key}|${l}`)!, (i) => i.barkTint);
  if (palms.length) {
    const pg = (part: 'trunk' | 'shaft' | 'fronds') => [...new Set(palms.flatMap((i) => [palmGeo.get(i.key + '|near')![part], palmGeo.get(i.key + '|far')![part]]))];
    const white = new THREE.Color(1, 1, 1);
    fill(make(pm.trunk, pg('trunk'), palms.length, 'surveyPalmTrunks'), palms, (i, l) => palmGeo.get(`${i.key}|${l}`)!.trunk, () => white);
    fill(make(pm.shaft, pg('shaft'), palms.length, 'surveyPalmShafts'), palms, (i, l) => palmGeo.get(`${i.key}|${l}`)!.shaft, () => white);
    fill(make(pm.frond, pg('fronds'), palms.length, 'surveyPalmFronds'), palms, (i, l) => palmGeo.get(`${i.key}|${l}`)!.fronds, (i) => i.leafTint);
  }

  // ---- culling and level of detail
  // Our own per-tree culling instead of BatchedMesh's: the trees sit in 40 m cells, so a camera
  // tests ~150 cells and only the trees of cells its frustum cuts, once per camera per frame, and
  // every batch reuses that list. Main cameras draw the full form within ~85 m and the light form
  // beyond; the sun's shadow map always draws the light form (the shadow of a crown reads the same
  // at a fraction of the alpha-tested fill).
  const N = insts.length;
  const sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N), sr = new Float32Array(N);
  {
    const boxes = new Map<Key, THREE.Box3>();
    const box = new THREE.Box3(), gb = new THREE.Box3();
    const c = new THREE.Vector3();
    insts.forEach((i, k) => {
      let b = boxes.get(i.key);
      if (!b) {
        b = new THREE.Box3();
        const gs = i.palm ? Object.values(palmGeo.get(i.key + '|near')!) : [leafGeo.get(i.key + '|near')!, barkGeo.get(i.key + '|near')!];
        for (const g of gs) {
          g.computeBoundingBox();
          b.union(gb.copy(g.boundingBox!));
        }
        boxes.set(i.key, b);
      }
      box.copy(b);
      box.min.x *= i.s * i.sx; box.max.x *= i.s * i.sx;
      box.min.z *= i.s * i.sx; box.max.z *= i.s * i.sx;
      box.min.y *= i.s; box.max.y *= i.s;
      box.getCenter(c);
      const cs = Math.cos(i.yaw), sn = Math.sin(i.yaw);
      const p = spots[k];
      sx[k] = p.x + c.x * cs + c.z * sn;
      sz[k] = p.z - c.x * sn + c.z * cs;
      sy[k] = FY + c.y;
      sr[k] = box.min.distanceTo(box.max) / 2;
    });
  }
  const VCELL = 40;
  const cellMap = new Map<string, number[]>();
  for (let k = 0; k < N; k++) {
    const key = Math.floor(spots[k].x / VCELL) + ',' + Math.floor(spots[k].z / VCELL);
    let l = cellMap.get(key);
    if (!l) cellMap.set(key, (l = []));
    l.push(k);
  }
  const cells = [...cellMap.values()].map((ids) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const k of ids) {
      x0 = Math.min(x0, sx[k] - sr[k]); x1 = Math.max(x1, sx[k] + sr[k]);
      y0 = Math.min(y0, sy[k] - sr[k]); y1 = Math.max(y1, sy[k] + sr[k]);
      z0 = Math.min(z0, sz[k] - sr[k]); z1 = Math.max(z1, sz[k] + sr[k]);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    return { ids: Int32Array.from(ids), cx, cy, cz, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 };
  });
  // trees the hero-tree system draws are left out of every draw list (they still collide)
  const heroK = new Uint8Array(N);
  spots.forEach((p, k) => {
    if (!p.hero) return;
    heroK[k] = 1;
    stats.heroSpots.push({ k, x: p.x, z: p.z, y: FY, species: p.hero, height: p.H, girth: p.girth, yaw: insts[k].yaw });
  });
  const frustum = new THREE.Frustum();
  const pv = new THREE.Matrix4();
  // one visibility list per camera (main, shadow, ...), rebuilt when the camera's view changes
  const lists = new Map<THREE.Camera, { m: Float32Array; ids: Int32Array; n: number }>();
  const visibleFor = (camera: THREE.Camera) => {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let L = lists.get(camera);
    if (!L) lists.set(camera, (L = { m: new Float32Array(16), ids: new Int32Array(N), n: -1 }));
    const e = pv.elements;
    let same = L.n >= 0;
    for (let i = 0; i < 16 && same; i++) if (L.m[i] !== e[i]) same = false;
    if (same) return L;
    L.m.set(e);
    frustum.setFromProjectionMatrix(pv);
    const planes = frustum.planes;
    let n = 0;
    for (const c of cells) {
      let inside = true, out = false;
      for (const pl of planes) {
        const d = pl.normal.x * c.cx + pl.normal.y * c.cy + pl.normal.z * c.cz + pl.constant;
        if (d < -c.r) { out = true; break; }
        if (d < c.r) inside = false;
      }
      if (out) continue;
      if (inside) {
        for (const k of c.ids) if (!heroK[k]) L.ids[n++] = k;
        continue;
      }
      for (const k of c.ids) {
        if (heroK[k]) continue;
        let vis = true;
        for (const pl of planes) {
          if (pl.normal.x * sx[k] + pl.normal.y * sy[k] + pl.normal.z * sz[k] + pl.constant < -sr[k]) { vis = false; break; }
        }
        if (vis) L.ids[n++] = k;
      }
    }
    L.n = n;
    return L;
  };
  const NEAR2 = 85 * 85, FAR2 = 95 * 95;
  /** knocked over (props layer): left out of every draw list and of collision */
  const down = new Uint8Array(N);
  stats.setDown = (k, d) => {
    if (k < 0 || k >= N || down[k] === (d ? 1 : 0)) return;
    down[k] = d ? 1 : 0;
    for (const L of lists.values()) L.n = -1; // rebuild each camera's list
  };
  stats.partsOf = (k) => {
    const out: { geo: THREE.BufferGeometry; mat: THREE.Material; matrix: THREE.Matrix4 }[] = [];
    for (const [bm, id, gn] of parts[k] ?? []) {
      const g = bm.userData.geos?.[gn] as THREE.BufferGeometry | undefined;
      if (!g) continue;
      const matrix = new THREE.Matrix4();
      bm.getMatrixAt(id, matrix);
      out.push({ geo: g, mat: bm.material as THREE.Material, matrix });
    }
    return out;
  };
  const isNear = new Uint8Array(N);
  const last = new THREE.Vector3(1e9, 0, 1e9);
  const camPos = new THREE.Vector3();
  const updateLod = (camera: THREE.Camera) => {
    camPos.setFromMatrixPosition(camera.matrixWorld);
    if (camPos.distanceToSquared(last) < 4) return;
    last.copy(camPos);
    const lift = camPos.y > 30 ? (camPos.y - 8) ** 2 : 0;
    for (let k = 0; k < N; k++) {
      const d2 = (spots[k].x - camPos.x) ** 2 + (spots[k].z - camPos.z) ** 2 + lift;
      isNear[k] = (isNear[k] ? d2 < FAR2 : d2 < NEAR2) ? 1 : 0;
    }
  };
  for (const { bm } of batches) {
    const inst = new Int32Array(N).fill(-1);
    const startN = new Int32Array(N), countN = new Int32Array(N), startF = new Int32Array(N), countF = new Int32Array(N);
    const range = { start: 0, count: 0 } as unknown as THREE.BatchedMeshGeometryRange;
    parts.forEach((ps, k) => {
      for (const [b, id, gn, gf] of ps) {
        if (b !== bm) continue;
        inst[k] = id;
        bm.getGeometryRangeAt(gn, range);
        startN[k] = range.start;
        countN[k] = range.count;
        bm.getGeometryRangeAt(gf, range);
        startF[k] = range.start;
        countF[k] = range.count;
      }
    });
    const b = bm as unknown as { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number; _indirectTexture: THREE.DataTexture; _visibilityChanged: boolean };
    const build = (camera: THREE.Camera, shadow: boolean) => {
      const L = visibleFor(camera);
      const starts = b._multiDrawStarts, counts = b._multiDrawCounts, ind = b._indirectTexture.image.data as unknown as Uint32Array;
      let n = 0;
      for (let j = 0; j < L.n; j++) {
        const k = L.ids[j];
        const id = inst[k];
        if (id < 0 || down[k]) continue;
        const near = !shadow && isNear[k];
        starts[n] = near ? startN[k] : startF[k]; // non-indexed: start in vertices
        counts[n] = near ? countN[k] : countF[k];
        ind[n] = id;
        n++;
      }
      b._multiDrawCount = n;
      b._indirectTexture.needsUpdate = true;
      b._visibilityChanged = false;
    };
    bm.onBeforeRender = (_r, _s, camera) => {
      if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) updateLod(camera);
      build(camera, false);
    };
    bm.onBeforeShadow = (_r, _o, _c, shadowCamera) => build(shadowCamera, true);
  }

  // ---- tree pits: cast-iron grates where a street tree stands in paved footpath (near a facade,
  // not in a park, lawn verge or planter)
  for (let k = 0; k < spots.length; k++) {
    const p = spots[k];
    if (!p.street || p.bed || p.arch === 'palm' && p.H < 4) continue;
    if (nearPark(p.x, p.z, 0.5)) continue;
    if (!o.insideBuilding(p.x, p.z, 5)) continue;
    o.treeGrate(p.x, p.z, p.girth > 1.2 ? 1.8 : p.girth > 0.6 ? 1.5 : 1.2);
    stats.grates++;
    stats.grateAt.push([+p.x.toFixed(1), +p.z.toFixed(1)]);
  }

  // ---- trunk collision grid
  const CELL = 8;
  const grid = new Map<number, [number, number, number, number][]>();
  const ck = (cx: number, cz: number) => (cx + 1000) * 4096 + (cz + 1000);
  const breakable = new Uint8Array(N);
  spots.forEach((p, k) => {
    const r = p.arch === 'palm' ? 0.2 : THREE.MathUtils.clamp(p.girth / (2 * Math.PI), 0.1, 0.7);
    const key = ck(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    let l = grid.get(key);
    if (!l) grid.set(key, (l = []));
    l.push([p.x, p.z, r, k]);
    const brk = p.arch !== 'palm' && p.girth < BREAKABLE_GIRTH && p.H <= BREAKABLE_HEIGHT;
    breakable[k] = brk ? 1 : 0;
    stats.props.push({ k, x: p.x, z: p.z, r, H: p.H, girth: p.girth, palm: p.arch === 'palm', breakable: brk });
  });
  const query = (x: number, z: number, pad: number, car: boolean) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const l = grid.get(ck(cx + i, cz + j));
        if (l) for (const [tx, tz, r, k] of l) {
          if (down[k] || (car && breakable[k])) continue;
          if ((tx - x) ** 2 + (tz - z) ** 2 < (r + pad) ** 2) return true;
        }
      }
    return false;
  };
  stats.blocked = (x, z, pad) => query(x, z, pad, false);
  // the car's outline samples are up to ~1 m apart: widen trunks by half that for it, or a slim trunk
  // slips between two samples and the car drives through a tree it should stop dead against
  stats.carBlocked = (x, z, pad) => query(x, z, pad + 0.45, true);
  return stats;
}
