// What a shophouse front looks like, as data. A FacadeSpec describes one unit's upper storeys; the
// builder in unit.ts turns it into geometry. Specs come from, in order:
//   1. HERO_ROWS: real units matched one by one to dated photographs (docs/realism/FACADES.md);
//   2. the unit's surveyed colours, where the older survey has them;
//   3. the style typical of its street and storey count, with colours from STYLE_PALETTES.
// Styles follow URA's shophouse typology (Early, First Transitional, Late, Second Transitional,
// Art Deco, Modern). Photographs are looked at, never copied: every number here is a judgement of
// proportion and colour made by eye from the dated source named beside it.

export type Style = 'early' | 'trans1' | 'late' | 'trans2' | 'deco' | 'modern';

export interface FacadeSpec {
  style: Style;
  /** wall paint */
  wall: string;
  /** mouldings, pilasters, architraves */
  trim: string;
  /** louvred shutter leaves */
  shutter: string;
  /** raised plaques (defaults to trim) */
  panel?: string;
  /** pilaster shafts (default: wall paint on plain fronts, trim on classical ones), their capitals, and the string courses */
  pilasterCol?: string;
  capCol?: string;
  courseCol?: string;
  /** casement frames and balusters */
  frame?: string;
  /** window bays per storey */
  bays: number;
  head: 'flat' | 'arch' | 'segment';
  /** which bays are full-height louvred doors behind a balustrade */
  french: 'none' | 'centre' | 'all';
  /** glazed fanlight or transom over each opening */
  fanlight?: boolean;
  /** plaque above each opening */
  panelAbove?: boolean;
  /** what sits under the short windows */
  panelBelow?: 'none' | 'oct' | 'rect' | 'tile' | 'vent';
  /** party-wall pilasters */
  pilaster: 'none' | 'plain' | 'tuscan' | 'corinth' | 'fluted';
  /** engaged pilasters between the bays as well */
  bayPilasters?: boolean;
  cornice: 'plain' | 'dentil' | 'bracket' | 'band';
  /** roof edge: tiled eave with a gutter, or a parapet (stepped for Art Deco) */
  top: 'eave' | 'parapet' | 'deco';
  /** louvred timber shutters, or steel casements with no shutters (Art Deco and Modern) */
  glazing?: 'shutter' | 'steel';
  /** flat bands running the width of the front at sill and head level */
  bands?: boolean;
  /** share of shutters standing open (0..1) */
  open: number;
  /** floodlights standing on the cornice over the five-foot way (left out = by chance) */
  spots?: number;
  /** the unit's awning over the five-foot way: null = none; left out = by the street's habit */
  awning?: { kind: 'fixed' | 'retract' | 'tin'; color: string; text?: string; fg?: string; stripe?: string } | null;
  /** dated source this unit was matched to */
  src?: string;
}

const BASE: Record<Style, Omit<FacadeSpec, 'wall' | 'trim' | 'shutter'>> = {
  early: { style: 'early', bays: 2, head: 'flat', french: 'none', panelBelow: 'none', pilaster: 'plain', cornice: 'plain', top: 'eave', open: 0.25 },
  trans1: { style: 'trans1', bays: 3, head: 'arch', french: 'none', fanlight: true, panelBelow: 'rect', pilaster: 'tuscan', cornice: 'plain', top: 'eave', open: 0.2 },
  late: { style: 'late', bays: 3, head: 'arch', french: 'all', fanlight: true, panelBelow: 'none', pilaster: 'corinth', bayPilasters: true, cornice: 'dentil', top: 'eave', open: 0.15 },
  trans2: { style: 'trans2', bays: 3, head: 'flat', french: 'centre', panelAbove: true, panelBelow: 'oct', pilaster: 'plain', cornice: 'plain', top: 'eave', open: 0.2 },
  deco: { style: 'deco', bays: 3, head: 'flat', french: 'none', panelBelow: 'none', pilaster: 'fluted', cornice: 'band', top: 'deco', open: 0.3, glazing: 'steel', bands: true },
  modern: { style: 'modern', bays: 3, head: 'flat', french: 'none', panelBelow: 'vent', pilaster: 'none', cornice: 'band', top: 'parapet', open: 0.5, glazing: 'steel' },
};

/** Paint schemes seen on each style in the district's dated photos (wall, trim, shutter). */
const STYLE_PALETTES: Record<Style, [string, string, string][]> = {
  early: [['#ece6d6', '#f4f0e6', '#5d4a3a'], ['#e9e2cf', '#f2eee2', '#3f5f4a'], ['#d9cbb0', '#efe8d8', '#6a4a36'], ['#f0ece2', '#f6f3ec', '#7b8087']],
  trans1: [['#eee3c2', '#f7f3e8', '#f1efe8'], ['#e6d9c9', '#f5f1e8', '#e9e6dd'], ['#f1ede2', '#faf8f2', '#4a6a58'], ['#e9c9b6', '#f6f1e8', '#f0eee6']],
  late: [['#efe2b4', '#f8f5ea', '#f3f1ea'], ['#f3f1ea', '#fbfaf6', '#f2f0ea'], ['#bfe0d3', '#f6f6f0', '#e9efe9'], ['#eac1c1', '#f8f4ee', '#7a6fb5'], ['#d7e3ec', '#f7f7f3', '#3f6c8f']],
  trans2: [['#d8566c', '#f3efe6', '#eeeae0'], ['#1f5eb8', '#e2b23c', '#d9b77c'], ['#efeadd', '#4d86c9', '#3f78c0'], ['#e8d9a8', '#f4f0e4', '#6a4a3a'], ['#c8d8c0', '#f2f0e6', '#4f6a55']],
  deco: [['#f1efe8', '#dedad0', '#4c5a55'], ['#e7e0cf', '#f4f1e8', '#5a4a3c'], ['#d9dee0', '#f1f1ee', '#3f4f5f'], ['#f0e6cf', '#f8f4ea', '#6b3f36']],
  modern: [['#e9e7e0', '#d8d6cf', '#5f666b'], ['#dfe3e2', '#f0f0ec', '#4f5a60'], ['#ebe4d2', '#f5f1e6', '#5a5148']],
};

type HeroSpec = Partial<FacadeSpec> & { style: Style };

/**
 * A hero row: real units matched one by one to a dated photograph. `anchor` is a point on the frontage of
 * the unit numbered 0 (a shop whose position is known); the others are counted from it along the street,
 * negative to the viewer's left. `pitch` is the usual unit width, used only when the row is split over
 * several footprints and units cannot be counted on one front.
 */
export interface HeroRow {
  name: string;
  anchor: [number, number];
  n: [number, number];
  pitch: number;
  units: Record<number, HeroSpec>;
}
export const HERO_ROWS: HeroRow[] = [];

/**
 * Specs for the units of one front (unit boundaries `bounds` in metres from the front's left end at
 * (Lx, Lz), running along (rx, rz), outward normal (nx, nz)): undefined where no hero row covers a unit.
 */
export function heroSpecsForFront(bounds: number[], Lx: number, Lz: number, rx: number, rz: number, nx: number, nz: number): (HeroSpec | undefined)[] {
  const out: (HeroSpec | undefined)[] = new Array(Math.max(0, bounds.length - 1)).fill(undefined);
  for (const row of HERO_ROWS) {
    if (row.n[0] * nx + row.n[1] * nz < 0.9) continue;
    const dx = row.anchor[0] - Lx, dz = row.anchor[1] - Lz;
    if (Math.abs(dx * nx + dz * nz) > 4.5) continue;
    const sA = dx * rx + dz * rz;
    const k0 = bounds.findIndex((b, i) => i + 1 < bounds.length && sA >= b && sA < bounds[i + 1]);
    for (let k = 0; k + 1 < bounds.length; k++) {
      // counted on this front when the anchor unit is on it, else placed by the row's pitch
      const off = k0 >= 0 ? k - k0 : Math.round(((bounds[k] + bounds[k + 1]) / 2 - sA) / row.pitch);
      if (k0 < 0 && Math.abs((bounds[k] + bounds[k + 1]) / 2 - sA) > row.pitch * 8) continue;
      const sp = row.units[off];
      if (sp) out[k] = sp;
    }
  }
  return out;
}

const TEMPLE_2023 = 'Commons: Byggnader på Temple Street, Singapore.jpg (Johan Jönsson, 2023-08-13, CC BY-SA 4.0)';
const PAGODA_2025 = 'Commons: Pagoda Street, Singapore, 2025 (01).jpg (Bahnfrend, 2025-02-24, CC BY-SA 4.0)';

// ---- Temple Street, north side, nos. 39-43 (three-storey Second Transitional row), 2023-08-13
const T2 = { style: 'trans2' as const, bays: 3, french: 'centre' as const, panelAbove: true, panelBelow: 'oct' as const, pilaster: 'plain' as const, top: 'eave' as const, src: TEMPLE_2023 };
// ---- Pagoda Street, north side (three-storey Late row with arched louvred windows), 2025-02-24
const PG = { style: 'late' as const, bays: 3, head: 'arch' as const, french: 'all' as const, fanlight: true, pilaster: 'corinth' as const, bayPilasters: true, cornice: 'dentil' as const, top: 'eave' as const, open: 0.05, src: PAGODA_2025 };

export const HERO_SPECS = {
  templeCream: { ...T2, wall: '#ece8dc', trim: '#5b95d2', shutter: '#4a86cb', panel: '#5b95d2', frame: '#f1efe8', capCol: '#f1efe8', open: 0.45, awning: { kind: 'fixed' as const, color: '#2a2d30' } },
  templePink: { ...T2, wall: '#d9627a', trim: '#f1ede4', shutter: '#e9e4d9', panel: '#f1ede4', frame: '#f1ede4', open: 0.3, spots: 3, awning: { kind: 'fixed' as const, color: '#1f4a3c', text: 'Incense full pot', fg: '#e9e4d2' } },
  templeBlue: { ...T2, wall: '#2c66bd', trim: '#e0ad38', shutter: '#d6b47a', panel: '#e3b03a', frame: '#d6b47a', capCol: '#2c66bd', courseCol: '#2c66bd', open: 0, awning: { kind: 'retract' as const, color: '#b3262b', text: '彭城小厨', fg: '#f3e3b0' } },
  pagodaCream: { ...PG, wall: '#f3ebcb', trim: '#f8f5ea', shutter: '#f3f1ea', frame: '#f3f1ea', pilasterCol: '#f3ebcb', awning: null },
  pagodaGreen: { ...PG, wall: '#bfe3c0', trim: '#f4f6ee', shutter: '#2f6b4f', frame: '#f3f1ea', pilasterCol: '#bfe3c0', awning: null },
};

HERO_ROWS.push(
  {
    // anchor: Peng Cheng Xiao Chu (the blue and mustard unit); the pink unit is on its left, the cream and blue one beyond
    name: 'Temple St 39-43', anchor: [94.5, 233.9], n: [-0.506, 0.862], pitch: 4.8,
    units: { 0: HERO_SPECS.templeBlue, [-1]: HERO_SPECS.templePink, [-2]: HERO_SPECS.templeCream },
  },
  {
    // anchor: the first cream unit, behind The Gift Shop kiosk; the row runs on to the viewer's right, the pale
    // green front is on its left. Where the cream row ends is not visible in the photo: six units are set.
    name: 'Pagoda St cream row', anchor: [59.7, 299.5], n: [0.501, -0.865], pitch: 4.9,
    units: { [-1]: HERO_SPECS.pagodaGreen, 0: HERO_SPECS.pagodaCream, 1: HERO_SPECS.pagodaCream, 2: HERO_SPECS.pagodaCream, 3: HERO_SPECS.pagodaCream, 4: HERO_SPECS.pagodaCream, 5: HERO_SPECS.pagodaCream },
  }
);

function h(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Style typical of a street and storey count, where no unit-level record exists. */
export function styleFor(road: string, floors: number, seed: number): Style {
  const r = h(seed * 3.7 + 1.3);
  const pick = (w: [Style, number][]) => {
    let t = 0;
    for (const [, k] of w) t += k;
    let u = r * t;
    for (const [s, k] of w) { if ((u -= k) <= 0) return s; }
    return w[0][0];
  };
  if (floors <= 1) return pick([['early', 0.55], ['trans1', 0.3], ['trans2', 0.15]]);
  if (/Pagoda|Trengganu|Mosque/.test(road)) return pick([['late', 0.45], ['trans1', 0.3], ['trans2', 0.25]]);
  if (/Temple|Smith|Sago/.test(road)) return pick([['trans2', 0.4], ['late', 0.3], ['trans1', 0.3]]);
  if (/Keong Saik|Teck Lim|Jiak Chuan|Bukit Pasoh|Neil/.test(road)) return pick([['late', 0.4], ['trans2', 0.25], ['deco', 0.35]]);
  if (/South Bridge|New Bridge|Upper Cross/.test(road)) return pick([['late', 0.35], ['trans1', 0.25], ['deco', 0.25], ['trans2', 0.15]]);
  if (/Tanjong Pagar|Duxton|Craig/.test(road)) return pick([['trans1', 0.4], ['late', 0.35], ['early', 0.25]]);
  if (/Telok Ayer|Amoy|Club|Ann Siang|Erskine/.test(road)) return pick([['trans1', 0.35], ['late', 0.35], ['deco', 0.15], ['early', 0.15]]);
  return pick([['trans1', 0.3], ['late', 0.3], ['trans2', 0.2], ['deco', 0.2]]);
}

export interface SurveyLook { wall?: string; trim?: string; shutter?: string }

/** The spec of one unit: a hero spec if it has one, else its row's style in surveyed or palette colours. */
export function specForUnit(road: string, floors: number, seed: number, look: SurveyLook | null, rowStyle?: Style, hero?: HeroSpec): FacadeSpec {
  const style = hero?.style ?? rowStyle ?? styleFor(road, floors, seed);
  const pal = STYLE_PALETTES[style];
  const p = pal[Math.floor(h(seed * 5.1 + 0.7) * pal.length)];
  const spec: FacadeSpec = { ...BASE[style], wall: look?.wall ?? p[0], trim: look?.trim ?? p[1], shutter: look?.shutter ?? p[2] };
  if (hero) return { ...spec, ...hero } as FacadeSpec;
  // small honest variety inside a style: a few units keep every shutter shut, some rows have flat heads
  if (h(seed * 9.3) < 0.3) spec.open = 0;
  if (style === 'late' && h(seed * 2.9) < 0.35) spec.head = 'flat';
  if (style === 'trans1' && h(seed * 4.3) < 0.4) spec.head = 'flat';
  if (style === 'deco' && h(seed * 6.1) < 0.35) { spec.glazing = 'shutter'; spec.panelBelow = 'rect'; }
  return spec;
}

/**
 * Awning of a unit with no record of its own, by the street's habit in dated Commons photos:
 *  - Temple St (2018-10-05, 2023-08-13, 2025-02-24, 2026-02-17): most shops, sloped canvas in dark green, maroon or
 *    red, a few black; both fixed frames and folding-arm awnings;
 *  - Mosque St (2025-02-24): dark navy or black awnings on a good share of fronts;
 *  - Pagoda, Trengganu and Sago St: none (the street-market kiosks stand in front); Smith St: none (glass roof);
 *  - elsewhere: unverified, kept sparse.
 */
export function streetAwning(road: string, seed: number): FacadeSpec['awning'] {
  const r = h(seed * 6.7 + 2.1), c = h(seed * 3.3 + 5.9);
  let p = 0.2, cols = ['#2a2d30', '#1f4a3c', '#7a1f2e', '#27364f'];
  if (/Temple/.test(road)) { p = 0.7; cols = ['#1f4a3c', '#7a1f2e', '#b3262b', '#7a1f2e', '#1f4a3c', '#2a2d30']; }
  else if (/Mosque/.test(road)) { p = 0.45; cols = ['#1d2433', '#22252a', '#1d2433', '#7a1f2e']; }
  else if (/Pagoda|Trengganu|Sago|Smith/.test(road)) p = 0;
  if (r >= p) return null;
  return { kind: h(seed * 9.9) < 0.35 ? 'retract' : 'fixed', color: cols[Math.floor(c * cols.length)] };
}

/**
 * A corner return the street sees: the row's own openings carried round the corner as its secondary elevation,
 * the way the conserved corner shophouses have them (Trengganu St / Sago St corner as built on main): arched
 * heads, timber louvres, mouldings in the wall's own paint (the front's accent colour stays on the front), no
 * plaques. Relief (pilasters, courses, cornice) is kept as geometry.
 */
export function streetReturnSpec(row: FacadeSpec): FacadeSpec {
  return { ...row, trim: row.wall, panel: row.wall, pilasterCol: row.wall, capCol: row.wall, courseCol: row.wall, shutter: '#5e4129', head: row.head === 'flat' ? 'arch' : row.head, panelAbove: false, panelBelow: 'none', french: 'none', awning: null };
}

/** Side and rear elevations of a row: plain render in the row's wall paint, two shuttered openings a bay, no dressings. */
export function rearSpec(row: FacadeSpec, seed: number): FacadeSpec {
  return { style: 'early', wall: row.wall, trim: row.wall, shutter: row.shutter, frame: row.frame, bays: 2, head: 'flat', french: 'none', panelBelow: 'none', pilaster: 'none', cornice: 'plain', top: row.top, open: 0.12 + h(seed) * 0.1, glazing: row.glazing, awning: null };
}
