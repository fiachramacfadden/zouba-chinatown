import type { HeroPaint, HeroUnit, LeafSpec, StoreySpec } from '../types';
import { PAGODA_71 } from './pagoda71';
import { PAGODA_69, PAGODA_73, PAGODA_75 } from './pagodaRow';

// Every plot on Pagoda Street as a hero-method record.
//
// The street is described in its own frame: `along` runs from the South Bridge Road end (about 80) to the
// New Bridge Road end (about 270), `side` is 'N' (even numbers, fronts facing south-west) or 'S' (odd
// numbers, the temple side). A row is a stretch of one side put up as one design; each plot in it takes
// the row's elevation at the plot's own width, and one of the row's paint schemes.
//
// What is known and what is not (see docs/facades/REFS.md, "Pagoda Street, plot by plot"):
//   H  nos. 69 to 75: measured from the 2019 close photograph (units/pagoda71.ts, units/pagodaRow.ts).
//   M  the design and paints of the other rows: read by eye from the dated street photographs named on
//      each row. Storey levels of these rows are estimates from oblique views (about 0.4 m either way).
//   L  which plot carries which scheme inside a row, and where one row ends and the next begins: the
//      photographs are taken along the street and do not show plot numbers.
// Weathering is per row, from the same photographs: the street is kept up (the 2019 and 2025 coats are
// clean, with light runs under sills and cornices only), so ages sit between 0.15 and 0.4; the pink
// fronts at Trengganu Street and the unphotographed east end are given the most.
// Nothing here comes from the old kit's storey heights.

export const PAGODA_AXIS = { ax: 0.865, az: 0.5 };
export const pagodaAlong = (x: number, z: number) => x * PAGODA_AXIS.ax + z * PAGODA_AXIS.az;
export const pagodaAcross = (x: number, z: number) => -x * PAGODA_AXIS.az + z * PAGODA_AXIS.ax;

/** which side of Pagoda Street a front at (x, z) with outward normal (nx, nz) stands on, or null if it is not on the street */
export function pagodaSide(x: number, z: number, nx: number, nz: number): 'N' | 'S' | null {
  const al = pagodaAlong(x, z), ac = pagodaAcross(x, z);
  if (al < 76 || al > 274) return null;
  const facing = -nx * PAGODA_AXIS.az + nz * PAGODA_AXIS.ax; // +1 faces north-east, -1 faces south-west
  if (facing < -0.93 && ac > 225.5 && ac < 232.5) return 'N';
  if (facing > 0.93 && ac > 210.5 && ac < 218.5) return 'S';
  return null;
}

type Scheme = Partial<HeroPaint> & { wall: string };
interface Row {
  side: 'N' | 'S';
  a0: number;
  a1: number;
  name: string;
  /** dated photograph the row was read from, and how sure the reading is */
  ref: string;
  conf: 'H' | 'M' | 'L';
  /** first floor, second floor, eave (m above the street) */
  levels: [number, number, number];
  heads: ['arch' | 'flat', 'arch' | 'flat'];
  /** shutter leaves: 'panel' as no. 71 (panels and a louvre band), 'louvre' louvred full height */
  leaf: 'panel' | 'louvre';
  balustrade: boolean;
  schemes: Scheme[];
  age: [number, number];
  /** share of shutter leaves standing open (default 0.1); the rest are shut or just ajar */
  open?: number;
}

const WHITE_JOIN = { joinery: '#eef0ec', panel: '#f1f2ee', sash: '#eef0ec' };
const ROWS: Row[] = [
  // ---- north side (even numbers), from South Bridge Road
  { side: 'N', a0: 76, a1: 113, name: 'east end, wide plots', ref: 'no dated photograph of these fronts in the set', conf: 'L', levels: [3.3, 6.7, 9.9], heads: ['flat', 'flat'], leaf: 'louvre', balustrade: false, age: [0.17, 0.36],
    schemes: [{ wall: '#eeeae0', trim: '#f5f3ec', joinery: '#5c6a63', panel: '#5c6a63', sash: '#e9eae4' }, { wall: '#e9dcc0', trim: '#f3ecd8', ...WHITE_JOIN }] },
  { side: 'N', a0: 113, a1: 136, name: 'white fronts towards Trengganu Street', ref: 'Pagoda Street, Singapore, 2025 (03), 2025-02-24, far left', conf: 'L', levels: [3.3, 6.6, 9.7], heads: ['flat', 'arch'], leaf: 'louvre', balustrade: false, age: [0.17, 0.33],
    schemes: [{ wall: '#f2f0e9', trim: '#f6f5f0', accent: '#b23a48', joinery: '#b23a48', panel: '#b23a48', sash: '#eeeee8' }, { wall: '#f1efe6', trim: '#f6f5f0', ...WHITE_JOIN }] },
  { side: 'N', a0: 136, a1: 181, name: 'painted row by the heritage centre', ref: 'Pagoda Street 2019 4507 (2019-11-04); Pagoda Street, Singapore, 2025 (03) (2025-02-24) for the turquoise and the white-and-magenta fronts', conf: 'M', levels: [3.3, 6.6, 9.7], heads: ['flat', 'arch'], leaf: 'louvre', balustrade: false, age: [0.19, 0.39],
    schemes: [
      { wall: '#1fb0bd', trim: '#18a2b0', ...WHITE_JOIN }, // 2025: turquoise, white shutters
      { wall: '#f3f1ea', trim: '#f6f5f0', accent: '#2f4fa8', joinery: '#8c2c6e', panel: '#8c2c6e', sash: '#8c2c6e' }, // 2025: white, magenta shutters, blue brackets
      { wall: '#f1ede0', trim: '#f6f3ea', joinery: '#2f7a45', panel: '#2f7a45', sash: '#2f7a45' }, // 2019: white, green shutters
      { wall: '#d8963f', trim: '#e0a653', accent: '#b9722a', joinery: '#2a9088', panel: '#2a9088', sash: '#2a9088' }, // 2019: ochre, teal shutters
      { wall: '#3f7fc4', trim: '#4a8bd0', accent: '#e2c33a', joinery: '#d9d575', panel: '#d9d575', sash: '#d9d575' }, // 2019: blue with yellow
      { wall: '#17a79a', trim: '#1fb3a6', ...WHITE_JOIN }, // 2019: teal, white shutters
      { wall: '#f0e6c8', trim: '#f5eed8', joinery: '#b3262b', panel: '#b3262b', sash: '#b3262b' }, // 2019: cream, red shutters
    ] },
  { side: 'N', a0: 181, a1: 208, name: 'pale fronts east of the cream row', ref: 'Pagoda Street, Singapore, 2025 (01), 2025-02-24, beyond the cream row', conf: 'L', levels: [3.2, 6.4, 9.4], heads: ['flat', 'flat'], leaf: 'louvre', balustrade: false, age: [0.17, 0.30],
    schemes: [{ wall: '#eef0f2', trim: '#f5f6f6', joinery: '#4d79b5', panel: '#eef1f2', sash: '#eef1f2' }, { wall: '#f1efe8', trim: '#f6f5f0', ...WHITE_JOIN }] },
  { side: 'N', a0: 208, a1: 262, name: 'cream row by the station', ref: 'Pagoda Street, Singapore, 2025 (01), 2025-02-24; Pagoda Street 2019 4504', conf: 'M', levels: [3.5, 7.1, 10.5], heads: ['arch', 'arch'], leaf: 'louvre', balustrade: false, age: [0.14, 0.24], open: 0.03,
    schemes: [{ wall: '#ede4c0', trim: '#f4eed6', ...WHITE_JOIN }] },
  { side: 'N', a0: 262, a1: 274, name: 'green corner at New Bridge Road', ref: 'Pagoda Street, Singapore, 2025 (01), 2025-02-24, left edge', conf: 'M', levels: [3.5, 7.1, 10.5], heads: ['arch', 'arch'], leaf: 'louvre', balustrade: false, age: [0.17, 0.27],
    schemes: [{ wall: '#cfe2c4', trim: '#e3eed8', joinery: '#1f5a3e', panel: '#1f5a3e', sash: '#1f5a3e' }] },
  // ---- south side (odd numbers), from South Bridge Road
  // (first match wins: this row overrides the two below it) the orange fronts past the mural gable, read with the
  // fitted v04 camera from the 2026-01-10 photo: eight tall arched openings with pale green louvred shutters over two
  // floors, orange walls with cream surrounds; they run from the gable (along 127.5) east towards the temple end
  { side: 'S', a0: 114, a1: 127.5, name: 'orange arched fronts past the mural', ref: 'Pagoda Street Chinatown Singapore, 2026-01-10, right (v04 frame match)', conf: 'M', levels: [3.4, 6.8, 9.8], heads: ['arch', 'arch'], leaf: 'louvre', balustrade: false, age: [0.18, 0.32], open: 0.02,
    // (2026-12-10: the photo shows two fronts of it, s 38.3 to about 51, all shutters shut, then a plain white front)
    // (sampled from the photo, 2026-12-10: the walls between the openings are a pale pinkish cream, the pilasters,
    // cornice and window surrounds orange, the louvred shutters a paler cream-yellow; the first reading had the
    // colours the other way round and rendered beige-brown in the row's shade)
    schemes: [{ wall: '#f1dccb', wallUnder: '#e8cdb8', trim: '#ec8a55', accent: '#ec8a55', pier: '#ec8a55', joinery: '#f2e9c8', panel: '#f0e6c0', sash: '#f2e9c8' }, { wall: '#f3e0cf', wallUnder: '#e8cdb8', trim: '#ef9461', accent: '#ef9461', pier: '#ef9461', joinery: '#efe6c4', panel: '#ede2bb', sash: '#efe6c4' }] },
  { side: 'S', a0: 76, a1: 116, name: 'east end beside the temple', ref: 'no dated photograph of these fronts in the set', conf: 'L', levels: [3.3, 6.7, 9.9], heads: ['flat', 'flat'], leaf: 'louvre', balustrade: false, age: [0.19, 0.36],
    schemes: [{ wall: '#efe9d8', trim: '#f5f2e8', joinery: '#6a4a3a', panel: '#d9d6c6', sash: '#eceade' }, { wall: '#e9e4da', trim: '#f4f2ec', ...WHITE_JOIN }] },
  { side: 'S', a0: 116, a1: 146, name: 'pink fronts at Trengganu Street', ref: 'Pagoda Street, Singapore, 2025 (03), 2025-02-24, right', conf: 'M', levels: [3.6, 7.3, 9.6], heads: ['arch', 'flat'], leaf: 'louvre', balustrade: false, age: [0.25, 0.42],
    schemes: [{ wall: '#e6b3a2', trim: '#dba392', joinery: '#3f5c4a', panel: '#3f5c4a', sash: '#3f5c4a' }] },
  { side: 'S', a0: 146, a1: 170, name: 'cream fronts with orange pilasters', ref: 'Pagoda Street Chinatown Singapore, 2026-01-10, right', conf: 'M', levels: [3.3, 6.5, 9.3], heads: ['arch', 'arch'], leaf: 'louvre', balustrade: false, age: [0.17, 0.30],
    schemes: [{ wall: '#f0e6c6', trim: '#e2743c', accent: '#e2743c', joinery: '#e7da98', panel: '#e7da98', sash: '#e7da98' }] },
  { side: 'S', a0: 170, a1: 196, name: 'cream Late row', ref: 'Pagoda Street, Singapore, 2025 (02), 2025-02-24, right', conf: 'M', levels: [3.4, 6.9, 10.2], heads: ['arch', 'flat'], leaf: 'panel', balustrade: true, age: [0.22, 0.36],
    schemes: [{ wall: '#eee4bd', trim: '#f5f1e2', joinery: '#f1efe6', panel: '#f1efe6', sash: '#eeeee8' }] },
  { side: 'S', a0: 196, a1: 208.4, name: 'orange and red fronts', ref: 'Pagoda Street, Singapore, 2025 (02), 2025-02-24, right', conf: 'M', levels: [3.3, 6.8, 10.0], heads: ['flat', 'flat'], leaf: 'louvre', balustrade: false, age: [0.17, 0.30],
    schemes: [{ wall: '#e0522b', trim: '#f4f1e8', ...WHITE_JOIN }, { wall: '#b8423d', trim: '#c24c46', ...WHITE_JOIN }] },
  // 208.4 to 229: nos. 69, 71, 73, 75 (measured): handled below
  { side: 'S', a0: 229, a1: 274, name: 'grey fronts towards New Bridge Road', ref: 'Pagoda Street 2019 4504 (2019-11-04) and Pagoda Street, Singapore, 2025 (01), right', conf: 'L', levels: [3.3, 6.6, 9.8], heads: ['flat', 'flat'], leaf: 'louvre', balustrade: false, age: [0.22, 0.36],
    schemes: [{ wall: '#b9bdbe', trim: '#d2d5d5', ...WHITE_JOIN }, { wall: '#e3a39a', trim: '#f0ece6', ...WHITE_JOIN }] },
];

/** the measured four: no. 71 stands where the old single-unit switch put it; the others one plot either way */
const A71 = pagodaAlong(80.55, 293.6);
const MEASURED: { a: number; u: HeroUnit }[] = [
  { a: A71 - 5.1, u: PAGODA_69 }, { a: A71, u: PAGODA_71 }, { a: A71 + 5.1, u: PAGODA_73 }, { a: A71 + 10.2, u: PAGODA_75 },
];

const h1 = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const LOUVRE_LEAF = (h: number): LeafSpec => ({ parts: [{ kind: 'l', h: h * 0.42 }, { kind: 'p', h: 0.12 }, { kind: 'l', h: h * 0.58 - 0.12 - 0.34 }], stile: 0.06, rail: 0.085, thick: 0.034, pitch: 0.045 });

export interface PlotInfo {
  x: number; z: number; nx: number; nz: number;
  /** party wall to party wall, and front to back */
  width: number; depth: number;
  shop?: { cn: string; en: string; bg: string; fg: string; kind: string; shutter: boolean };
}

/** the record of the plot whose frontage middle is (x, z); null when the front is not on Pagoda Street */
export function pagodaUnitAt(p: PlotInfo): { u: HeroUnit; row: string; conf: 'H' | 'M' | 'L' } | null {
  const side = pagodaSide(p.x, p.z, p.nx, p.nz);
  if (!side) return null;
  const al = pagodaAlong(p.x, p.z);
  const seed = Math.round(al * 10) + (side === 'N' ? 0 : 5000);
  const fit = (u: HeroUnit): HeroUnit => fitToPlot(u, p, seed);
  if (side === 'S') for (const m of MEASURED) if (Math.abs(al - m.a) < 2.55) return { u: fit({ ...m.u, party: [true, true] }), row: 'nos. 69 to 75 (measured)', conf: 'H' };
  const row = ROWS.find((r) => r.side === side && al >= r.a0 && al < r.a1) ?? ROWS.filter((r) => r.side === side).sort((a, b) => Math.min(Math.abs(al - a.a0), Math.abs(al - a.a1)) - Math.min(Math.abs(al - b.a0), Math.abs(al - b.a1)))[0];
  const B = PAGODA_71;
  const [y1, y2, eave] = row.levels;
  const k = Math.floor((al - row.a0) / 5.1 + 0.5);
  const sch = row.schemes[((k % row.schemes.length) + row.schemes.length) % row.schemes.length];
  const age = row.age[0] + (row.age[1] - row.age[0]) * h1(seed * 1.7);
  // an entablature a little under the second floor, as on the measured row
  const entY = y2 - 0.47;
  const h1s = entY - y1, h2s = eave - y2;
  const mk = (base: StoreySpec, y0: number, yTop: number, head: 'arch' | 'flat', storeyH: number, first: boolean): StoreySpec => {
    const arch = head === 'arch';
    const openH = Math.min(2.5, Math.max(1.9, storeyH - (arch ? 0.95 : 0.75) - (first ? 0 : 0.35)));
    const leafH = openH - 0.04;
    return {
      ...base, y0, y1: yTop, head, openH, sill: first ? 0 : 0.02,
      leaf: row.leaf === 'louvre' ? LOUVRE_LEAF(leafH) : base.leaf,
      balustrade: first && row.balustrade ? 0.84 : 0,
      inner: false,
      open: [],
    };
  };
  const paint: HeroPaint = { ...B.paint, pier: sch.wall, wallUnder: '#e6dcc0', fascia: '#4a3a30', accent: undefined, ...sch };
  const u: HeroUnit = {
    ...B,
    id: `pagoda${side}${Math.round(al)}`,
    address: `Pagoda Street, ${side === 'N' ? 'even' : 'odd'} side, ${row.name}`,
    source: `${row.ref} (confidence ${row.conf})`,
    storeys: [mk(B.storeys[0], y1, y2, row.heads[0], h1s, true), mk(B.storeys[1], y2, eave, row.heads[1], h2s, false)],
    entablature: { ...B.entablature, y: entY },
    roof: { ...B.roof, eave },
    paint,
    blade: undefined,
    fixtures: [],
    age,
    seed,
    party: [true, true],
  };
  return { u: fitToPlot(u, p, seed, row.open ?? 0.1), row: row.name, conf: row.conf };
}

/** the row's elevation at this plot's width, with the plot's shop, its own shutters ajar and its own services */
function fitToPlot(u: HeroUnit, p: PlotInfo, seed: number, openShare = 0.1): HeroUnit {
  const w = p.width, k = w / u.width;
  const measured = u.fixtures.length > 0 && Math.abs(k - 1) < 0.2;
  const bays = w > 6.1 ? 4 : 3;
  const edge = (u.width - u.bays * u.bayPitch) / 2; // party pilaster allowance each side
  const bayPitch = (w - edge * 2) / bays;
  const kw = Math.min(1.3, Math.pow(bayPitch / u.bayPitch, 0.8));
  const storeys = u.storeys.map((s, si) => {
    let open = s.open.slice(0, bays * 2);
    if (open.length < bays * 2) {
      open = [];
      for (let i = 0; i < bays * 2; i++) {
        const r = h1(seed * 3.1 + si * 17.3 + i * 5.7);
        // most leaves shut or just ajar; a few thrown open (as the 2019 photographs show them)
        open.push(r < 0.7 ? 0 : r < 1 - openShare ? 0.05 + (r - 0.7) * 0.5 : 0.9 + ((r - (1 - openShare)) / openShare) * 0.6);
      }
    }
    return { ...s, openW: s.openW * kw, open };
  });
  const fx = u.fixtures.map((f) => ({ ...f, at: [f.at[0] * k, f.at[1], f.at[2]] as [number, number, number], to: f.to ? ([f.to[0] * k, f.to[1], f.to[2]] as [number, number, number]) : undefined }));
  if (!measured && !fx.length) {
    const hw = w / 2, y1 = u.storeys[0].y0;
    // services every front on the street carries in the photographs: flood lamps on the beam, a tube in the
    // walkway, conduit; some a board, a drop of cable, a condenser at the back of the walkway
    const nf = Math.floor(h1(seed * 2.3) * 3);
    for (let i = 0; i < nf; i++) fx.push({ kind: 'floodlight', at: [-hw + 0.8 + (w - 1.6) * h1(seed + i * 9.1), y1 - 0.06, 0.2], a: 0.95, to: undefined });
    fx.push({ kind: 'tube-light', at: [0, y1 - 0.24, -1.0], a: 1.2, to: undefined });
    fx.push({ kind: 'conduit', at: [-hw + 0.3, y1 - 0.2, -u.ffw.depth + 0.04], to: [hw - 0.3, y1 - 0.2, -u.ffw.depth + 0.04] });
    if (h1(seed * 4.9) < 0.6) fx.push({ kind: 'cable-bundle', at: [-hw + 0.3, y1 - 0.26, 0.0], to: [hw - 0.25, y1 - 0.26, 0.0], a: 3 + Math.floor(h1(seed * 6.1) * 4) });
    if (h1(seed * 5.3) < 0.5) fx.push({ kind: 'db-box', at: [(h1(seed) < 0.5 ? -1 : 1) * (hw - 0.4), 1.75, -u.ffw.depth + 0.07], to: undefined });
    if (h1(seed * 7.7) < 0.35) fx.push({ kind: 'cable', at: [hw - 0.42, u.roof.eave - 0.1, 0.09], to: [hw - 0.4, y1 + 0.05, 0.1], text: '#b9b6b4', a: 0.003 });
    if (h1(seed * 8.9) < 0.3) fx.push({ kind: 'ac-condenser', at: [(h1(seed * 2) < 0.5 ? -1 : 1) * (hw - 0.75), y1 - 0.64, -u.ffw.depth + 0.28], a: 0, to: undefined });
    if (h1(seed * 9.3) < 0.4) fx.push({ kind: 'junction-box', at: [-hw + 0.05, y1 - 0.01, 0.15], a: 0.3, b: 0.3, to: undefined });
  }
  const shop = p.shop;
  return {
    ...u,
    width: w,
    depth: Math.max(8, p.depth),
    bays,
    bayPitch,
    storeys,
    fixtures: fx,
    shopfront: shop
      ? { kind: shop.shutter ? 'roller-shutter' : 'folding-timber', openW: Math.max(1.6, w - 1.18), headH: u.shopfront.headH, trade: shop.kind, sign: { cn: shop.cn, en: shop.en, bg: shop.bg, fg: shop.fg } }
      : { ...u.shopfront, openW: Math.max(1.6, w - 1.18) },
    roof: { ...u.roof, run: Math.min(u.roof.run, Math.max(3, p.depth * 0.3)) },
  };
}

/** the table as text, for the method document and the sheets */
export const PAGODA_ROWS = ROWS.map((r) => ({ side: r.side, a0: r.a0, a1: r.a1, name: r.name, ref: r.ref, conf: r.conf, levels: r.levels }));
