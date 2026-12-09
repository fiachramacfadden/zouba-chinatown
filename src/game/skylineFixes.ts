// Real heights for the big blocks round Chinatown, and the towers the old building extract missed.
//
// The building extract (public/data/chinatown_real.json) has the town right to about a metre on
// average, but its big complexes and a few towers are far off (docs/realism/DATA_AUDIT.md section 4):
// Chinatown Complex was one 56 m box, Blk 334 Kreta Ayer Rd a 4-storey block, Cecil Court 148 m, and
// The Pinnacle@Duxton and Tanjong Pagar Plaza were mostly missing. This applies the open data in
// public/data/open/skyline_blocks.json (HDB footprints and storeys, a few OSM heights; built by
// tools/opendata/build_skyline_blocks.py) to the building list before anything is built from it,
// so the tile mask, the procedural blocks, collisions and the no-tiles skyline all agree.

type Ring = [number, number][];
export interface SkyBuilding {
  p: Ring;
  h: number;
  s: string;
  c: [number, number];
  n?: string;
}

interface HdbItem {
  blk: string;
  street: string;
  storeys: number;
  year: number;
  uses: string[];
  p: Ring[];
}
export interface SkylineBlocks {
  items: HdbItem[];
  ppcSlab: { p: Ring; height: number; levels: number; minLevel: number; colour?: string; roofColour?: string };
}

/** What the skyline layer needs to know about a corrected building. */
export interface SkyInfo {
  /** 'pinnacle' | 'hdb' (residential slab) | 'hdbLow' (market, car park, shops) */
  kind: 'pinnacle' | 'hdb' | 'hdbLow';
  storeys: number;
  label: string;
}

/** Building -> what it is (only for buildings matched to an HDB block). */
export const SKY_INFO = new WeakMap<object, SkyInfo>();

/**
 * The Pinnacle@Duxton: 7 blocks of 50 storeys, 156 m (HDB; https://en.wikipedia.org/wiki/The_Pinnacle@Duxton),
 * linked by sky gardens at the 26th and 50th storeys. Blocks in ring order (1A..1G).
 */
export const PINNACLE_H = 156;
export const PINNACLE_BRIDGE_STOREYS = [26, 50];

/** Height of an HDB block from its storey count. */
export function hdbHeight(it: { storeys: number; uses: string[]; street: string; blk: string }): number {
  if (it.street === 'CANTONMENT RD' && it.storeys >= 50) return PINNACLE_H;
  const n = it.storeys;
  if (it.uses.includes('residential')) return Math.round((3 + 2.8 * n) * 10) / 10; // ~2.8 m storeys + roof
  if (it.uses.length === 1 && it.uses[0] === 'multistorey_carpark') return 3.0 * n + 1; // car park decks
  if (n <= 2) return 5 * n; // single-storey-high hawker halls under a pitched roof
  return Math.round(4.15 * n * 10) / 10; // market / shop floors: 4 storeys = 16.6 m
}

function area(r: Ring) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return Math.abs(a / 2);
}
function centroid(r: Ring): [number, number] {
  let x = 0, z = 0;
  for (const p of r) { x += p[0]; z += p[1]; }
  return [x / r.length, z / r.length];
}
function inRing(r: Ring, x: number, z: number) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** Sample spacing (m) for footprint overlap. */
const SAMPLE = 2;
function bbox(r: Ring): [number, number, number, number] {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of r) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return [x0, z0, x1, z1];
}
function samples(r: Ring): [number, number][] {
  const [x0, z0, x1, z1] = bbox(r);
  const out: [number, number][] = [];
  for (let x = x0 + SAMPLE / 2; x < x1; x += SAMPLE) for (let z = z0 + SAMPLE / 2; z < z1; z += SAMPLE) if (inRing(r, x, z)) out.push([x, z]);
  return out;
}
/** Blocks to leave alone (none: Blk 333 Kreta Ayer Rd stands, 19 storeys, per HDB data to 2025-12-31). */
const SKIP_BLOCKS = new Set<string>();

let pending: Promise<SkylineBlocks | null> | null = null;
/** Starts the fetch (call early, alongside the building data). */
export function loadSkylineBlocks(): Promise<SkylineBlocks | null> {
  pending ??= fetch('/data/open/skyline_blocks.json')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return pending;
}

/** OSM heights for the non-HDB buildings the extract had wrong (skyline_blocks.json `osm`; DATA_AUDIT #7, #9). */
const NAMED_FIX: [RegExp, number, string?][] = [
  [/^Cecil Court$/, 56], // OSM height=56
  [/^Solitaire on Cecil$/, 127], // 20 storeys, 127 m (developer brochure via homy.sg, 2026-12-10); OSM has no height
  [/^158 Cecil Street$/, 50], // OSM building:levels=14 (office storeys ~3.6 m)
  [/^MND Building \(Annexe B\)$/, 20, 'midrise'], // OSM building:levels=5
  [/^Hong Lim Market and Food Cent/, 16, 'midrise'], // OSM height=16 (HDB 531A: 4 storeys)
  [/^People's Park Complex$/, 25], // OSM podium height=25; the 102 m slab is built in civicLandmarks.ts
];

export interface SkylineFixReport {
  changed: string[];
  added: string[];
  dropped: number;
}

/**
 * Corrects heights in place, drops duplicate footprints of the same block, and appends the blocks
 * that are missing. Returns what it did (logged once at load).
 */
export function applySkylineFixes(buildings: SkyBuilding[], data: SkylineBlocks | null): SkylineFixReport {
  const rep: SkylineFixReport = { changed: [], added: [], dropped: 0 };
  for (const b of buildings) {
    if (!b.n) continue;
    for (const [re, h, s] of NAMED_FIX)
      if (re.test(b.n) && b.h !== h) {
        rep.changed.push(`${b.n} ${b.h}->${h}`);
        b.h = h;
        if (s) b.s = s;
      }
  }
  if (!data) return rep;
  // Each game footprint goes to the HDB block it overlaps most (by sampled area), so a complex
  // whose HDB outline wraps round its slabs (Blk 335 round 335A and 335B) does not take their height.
  const items = data.items.filter((it) => !SKIP_BLOCKS.has(`${it.blk} ${it.street}`));
  const owner = new Map<SkyBuilding, { it: HdbItem; f: number }>();
  const covered = new Map<HdbItem, number>();
  for (const it of items) covered.set(it, 0);
  for (const b of buildings) {
    const [x0, z0, x1, z1] = bbox(b.p);
    if (!items.some((it) => it.p.some((r) => { const [a0, c0, a1, c1] = bbox(r); return a0 < x1 && a1 > x0 && c0 < z1 && c1 > z0; }))) continue;
    const pts = samples(b.p);
    if (!pts.length) continue;
    // score = overlap / the larger of the two areas, so a slab matches its own block, not the
    // podium outline that runs under it
    let best: HdbItem | null = null, bf = 0;
    const ba = area(b.p);
    for (const it of items) {
      const n = pts.filter(([x, z]) => it.p.some((r) => inRing(r, x, z))).length;
      const own = it.p.reduce((a, r) => a + area(r), 0);
      const ov = n * SAMPLE * SAMPLE;
      const f = ov / Math.max(ba, own);
      if (f > bf) { bf = f; best = it; }
      // only a footprint of similar height counts as already drawing the block
      if (b.h >= 0.6 * hdbHeight(it)) covered.set(it, Math.max(covered.get(it)!, ov / own));
    }
    if (best && bf >= 0.3) owner.set(b, { it: best, f: bf });
  }
  const drop = new Set<SkyBuilding>();
  for (const it of items) {
    const h = hdbHeight(it);
    const label = `Blk ${it.blk} ${it.street.replace(/\bST\b/, 'St').replace(/\bRD\b/, 'Rd').replace('TG ', 'Tanjong ').replace('UPP ', 'Upper ').toLowerCase().replace(/(^|\s)\w/g, (m) => m.toUpperCase())}`;
    const kind: SkyInfo['kind'] = it.street === 'CANTONMENT RD' && it.storeys >= 50 ? 'pinnacle' : it.uses.includes('residential') ? 'hdb' : 'hdbLow';
    const hits = buildings.filter((b) => owner.get(b)?.it === it);
    // the same block twice (the extract has 335B as a 72 m and a 94 m copy): keep the first
    for (let i = 1; i < hits.length; i++) {
      const k = hits[0], o = hits[i];
      const op = samples(o.p);
      if (Math.abs(area(k.p) - area(o.p)) < 0.15 * area(k.p) && op.filter(([x, z]) => inRing(k.p, x, z)).length > 0.7 * op.length) { drop.add(o); rep.dropped++; }
    }
    for (const b of hits) {
      if (drop.has(b)) continue;
      if (Math.abs(b.h - h) > 1) rep.changed.push(`${label} (${b.n ?? 'unnamed'}) ${b.h}->${h}`);
      b.h = h;
      if (b.s === 'shophouse' || (b.s === 'cbd' && kind !== 'pinnacle')) b.s = 'midrise';
      SKY_INFO.set(b, { kind, storeys: it.storeys, label });
    }
    // missing from the extract: add the HDB footprint (unless another building already covers it)
    if (!hits.length && (covered.get(it) ?? 0) < 0.3) {
      for (const r of it.p) {
        if (r.length < 3) continue;
        const nb: SkyBuilding = { p: r.map((q) => [q[0], q[1]] as [number, number]), h, s: 'midrise', c: centroid(r), n: label };
        buildings.push(nb);
        SKY_INFO.set(nb, { kind, storeys: it.storeys, label });
      }
      rep.added.push(`${label} ${h} m`);
    } else if (!hits.length) rep.changed.push(`${label}: covered by another footprint (${Math.round((covered.get(it) ?? 0) * 100)}%), left as is`);
  }
  if (drop.size) for (let i = buildings.length - 1; i >= 0; i--) if (drop.has(buildings[i])) buildings.splice(i, 1);
  return rep;
}
