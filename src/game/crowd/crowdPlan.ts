// Crowd plan (switch heroCrowd): how many people each street holds at each hour, what they are doing, who they
// are and how they move. Pure data and functions, no three.js, so node can check it (scripts/crowd-plan-check.ts).
//
// Every number here traces to the measurement table in docs/crowds/MEASURE.md (counts in dated, look-only photos
// on refs-lookonly, scaled by pavers, five-foot-way depth and adult height). Confidence is marked per line:
// H = counted in a dated photo, M = consistent across photos but indirect, L = inference, to check against the
// owner's phone videos (asked for in MEASURE.md). L lines are the first to change.

export type DayKind = 'weekday' | 'saturday' | 'sunday';

/** How a street is used, which decides its hourly curve and its activity mix. */
export type StreetClass = 'market' | 'food' | 'main' | 'side' | 'temple' | 'hawker';

export interface StreetDef {
  /** OSM road name (exact) */
  name: string;
  cls: StreetClass;
  /** people per 100 m2 of walkable street (carriageway of a pedestrian street, footpath and five-foot way of a road)
   *  at the street's busiest weekday hour */
  peak: number;
  /** share of visitors (tourists) at the busiest hour */
  tourist: number;
}

// Peak densities. Pagoda St: 25 people counted in Pagoda_Street,_Singapore,_2025_(01) (Monday 11:23). People beyond
// about 50 m are mostly hidden behind nearer ones at that framing and were not counted, so the counted area is the
// street 9 m between stall fronts by 50 m deep = 450 m2: 5.6 per 100 m2 at curve 0.78, peak 7.2 (H count, M area).
// (A first pass took 80 m of depth, 3.5 per 100 m2, and its game frame at the same framing showed about half the
// photo's people.) Saturday 13:34 (Pagoda_Street_Chinatown_Singapore, 2026-01-10): 33 people within about 35 m,
// in the paved area the game's v04 frame shows within 35 m (307 m2 of walking lanes, measured in the game with the
// photo's camera): 10.7 per 100 m2 = 5.9 (Saturday curve at 13:34) x the Saturday factor 1.8 (H count, H area).
// (A first pass took the area as 9 x 45 m = 405 m2, 8.1, and the game frame then showed 13 walkers near the
// camera against the photo's 30.)
// (Recounted 2026-12-10 once v04 had the photo's real lens, 50 mm equivalent rather than the 31 mm the first solve
// gave: the frame's ground within 35 m is about 200 m2 of walking lanes once the terrace and the kiosks are out, not
// 307, so 16.5 per 100 m2 and a peak of 11.1 (H count, M area). About 20 of the photo's people stand 8-17 m off.)
// Smith St: 8 people in about 600 m2 at Friday 10:22 (Smith_Street,_Singapore,_2018_(01)) = 1.3 at curve 0.22;
// about 50 in about 800 m2 at Friday 18:05 (Smith_Street,_Singapore,_2014) = 6.2 at curve 0.9 (H counts, M areas;
// the food street's 50 m is under a canopy with the crowd on open ground, so all of it was countable).
export const STREETS: StreetDef[] = [
  { name: 'Pagoda Street', cls: 'market', peak: 11.1, tourist: 0.55 },
  { name: 'Trengganu Street', cls: 'market', peak: 5.8, tourist: 0.5 }, // M: same market, a little less dense in Pagoda (03)
  { name: 'Sago Street', cls: 'market', peak: 3.8, tourist: 0.45 }, // L: no dated photo in the sets
  { name: 'Temple Street', cls: 'market', peak: 4.5, tourist: 0.5 }, // L
  // Smith: 2025-02-24 11:50 (Shophouse,_Smith_Street,_Singapore,_2025_(01)), the newest photo: 18 in about 400 m2
  // at the Trengganu St corner = 4.5 at curve 0.64, so a peak of 7.0 (H count, M area; the food street's tables
  // went in 2021, so the 2014 evening count is of a street that no longer exists)
  { name: 'Smith Street', cls: 'food', peak: 7.0, tourist: 0.45 },
  { name: 'South Bridge Road', cls: 'main', peak: 1.8, tourist: 0.3 }, // M: footpath counts in Pagoda (03) and the temple shots
  { name: 'New Bridge Road', cls: 'main', peak: 1.6, tourist: 0.2 }, // L
  { name: 'Eu Tong Sen Street', cls: 'main', peak: 1.6, tourist: 0.2 }, // L
  { name: 'Upper Cross Street', cls: 'main', peak: 1.2, tourist: 0.2 }, // L
  { name: 'Mosque Street', cls: 'side', peak: 1.0, tourist: 0.3 }, // L
  { name: 'Keong Saik Road', cls: 'side', peak: 0.8, tourist: 0.2 }, // L
  { name: 'Club Street', cls: 'side', peak: 0.7, tourist: 0.2 }, // L
  { name: 'Ann Siang Road', cls: 'side', peak: 0.7, tourist: 0.25 }, // L
  { name: 'Neil Road', cls: 'side', peak: 0.6, tourist: 0.15 }, // L
  { name: 'Maxwell Road', cls: 'main', peak: 1.0, tourist: 0.15 }, // L
  { name: 'Kreta Ayer Road', cls: 'side', peak: 0.8, tourist: 0.15 }, // L
  { name: 'Banda Street', cls: 'side', peak: 0.6, tourist: 0.2 }, // L
  // the aisles of Maxwell Food Centre (lanes the engine adds along the stall fronts): about 9 people walking or
  // standing in the roughly 260 m2 of aisle seen in hawker_maxwell_02 (Tue 14:07) = 3.5 per 100 m2 at curve 0.36,
  // so a lunch peak of about 10 (M for 14:07, L for the peak)
  { name: 'Maxwell Food Centre', cls: 'hawker', peak: 10, tourist: 0.2 },
  // the Buddha Tooth Relic Temple forecourt on South Bridge Rd (lanes from the temple model): about 16 people on
  // roughly 320 m2 of forecourt and footpath in BTRTM_as_seen_from_Maxwell_MRT_entrance_(2025)_-_img_01 (Sunday
  // 2025-03-02 10:12) = 5.0 per 100 m2 at curve 0.8 x Sunday 1.3, so a peak of about 4.8 (H count, M area)
  { name: 'Buddha Tooth Relic Temple', cls: 'temple', peak: 4.8, tourist: 0.5 },
];
/** Any other named road or footpath in the window. */
export const DEFAULT_STREET: Omit<StreetDef, 'name'> = { cls: 'side', peak: 0.5, tourist: 0.15 };

export function streetDef(name: string | undefined): StreetDef {
  const s = name ? STREETS.find((d) => d.name === name) : undefined;
  return s ?? { name: name ?? '', ...DEFAULT_STREET };
}

// Hourly curves, 0..1 of the street's peak, index = hour 0..23 (weekday). M: shape from the dated photos'
// times (Smith quiet at 10:22, full at 18:05; Pagoda busy before noon on a Monday; night photos at 20:00-22:40
// full) and from trading hours (market stalls about 10:00-22:00, Smith St hawkers to about 23:00). L where no
// photo covers the hour (06:00-09:00 and after 23:00).
const CURVES: Record<StreetClass, number[]> = {
  //       0     1     2     3     4     5     6     7     8     9    10    11    12    13    14    15    16    17    18    19    20    21    22    23
  market: [0.04, 0.02, 0.01, 0.01, 0.01, 0.02, 0.05, 0.08, 0.12, 0.25, 0.5, 0.75, 0.85, 0.85, 0.8, 0.8, 0.85, 0.9, 0.95, 1.0, 1.0, 0.85, 0.5, 0.2],
  food: [0.08, 0.03, 0.01, 0.01, 0.01, 0.02, 0.04, 0.08, 0.1, 0.12, 0.15, 0.35, 0.7, 0.6, 0.35, 0.3, 0.35, 0.6, 0.9, 1.0, 1.0, 0.85, 0.6, 0.35],
  // office crowds on the main roads: morning commute, lunch, evening commute
  main: [0.06, 0.03, 0.02, 0.02, 0.03, 0.06, 0.2, 0.55, 0.85, 0.6, 0.5, 0.65, 1.0, 0.95, 0.6, 0.55, 0.6, 0.85, 0.95, 0.75, 0.6, 0.45, 0.3, 0.15],
  side: [0.1, 0.05, 0.02, 0.02, 0.02, 0.04, 0.1, 0.25, 0.45, 0.4, 0.35, 0.5, 0.9, 0.85, 0.45, 0.4, 0.45, 0.65, 0.9, 1.0, 0.95, 0.75, 0.5, 0.25],
  temple: [0.02, 0.01, 0.0, 0.0, 0.01, 0.05, 0.3, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.8, 0.7, 0.7, 0.75, 0.85, 1.0, 0.9, 0.6, 0.3, 0.1, 0.04],
  // hawker centre aisles: the seat curve below scaled to its lunch peak
  hawker: [0.02, 0, 0, 0, 0, 0, 0.04, 0.13, 0.23, 0.23, 0.23, 0.53, 1.0, 0.87, 0.36, 0.24, 0.24, 0.4, 0.73, 0.73, 0.51, 0.27, 0.09, 0.03],
};

/** Weekend factor on the weekday curve, by class (H: Saturday 13:34 Pagoda photo vs Monday 11:23; L otherwise,
 *  Sunday market kept just under Saturday). */
const WEEKEND: Record<StreetClass, { saturday: number; sunday: number }> = {
  market: { saturday: 1.8, sunday: 1.7 },
  food: { saturday: 1.3, sunday: 1.2 },
  main: { saturday: 0.6, sunday: 0.55 }, // no office crowd
  side: { saturday: 0.9, sunday: 0.8 },
  temple: { saturday: 1.2, sunday: 1.3 },
  hawker: { saturday: 1.15, sunday: 1.15 },
};

function curveAt(c: number[], hour: number) {
  const h = ((hour % 24) + 24) % 24;
  const i = Math.floor(h), f = h - i;
  return c[i] * (1 - f) + c[(i + 1) % 24] * f;
}

/** People per 100 m2 on this street at this hour (fractional hours allowed). Rain halves the open streets (L). */
export function densityAt(street: StreetDef, hour: number, day: DayKind, wet = 0): number {
  const k = day === 'weekday' ? 1 : WEEKEND[street.cls][day];
  return street.peak * curveAt(CURVES[street.cls], hour) * k * (1 - 0.5 * Math.min(1, Math.max(0, wet)));
}

// ------------------------------------------------------------------ what people do

export type Activity = 'walk' | 'browse' | 'chat' | 'queue' | 'sit' | 'keeper';

/** Share of the street's people by activity (sums to 1). Market, M: counted by eye in Pagoda 2026-01-10 (33 people:
 *  about 26 walking, 3 standing at a stall counter, 3 seated at a counter, 1 standing aside) and Pagoda 2025 (01)
 *  (25 people: 3 standing at the gift-shop racks, the rest walking). Food street, L: from Smith 2014 and 2018 (its
 *  diners belong to the food street's own seating, not counted here). Main and side roads, L. */
export const ACTIVITY_MIX: Record<StreetClass, Record<Activity, number>> = {
  market: { walk: 0.72, browse: 0.13, chat: 0.05, queue: 0.02, sit: 0.05, keeper: 0.03 },
  food: { walk: 0.55, browse: 0.12, chat: 0.12, queue: 0.08, sit: 0.08, keeper: 0.05 },
  main: { walk: 0.84, browse: 0.03, chat: 0.05, queue: 0.03, sit: 0.03, keeper: 0.02 },
  side: { walk: 0.72, browse: 0.06, chat: 0.08, queue: 0.03, sit: 0.07, keeper: 0.04 },
  temple: { walk: 0.7, browse: 0.1, chat: 0.12, queue: 0.0, sit: 0.06, keeper: 0.02 },
  // aisles: carrying trays and looking for a seat; queues and diners are the hall's own (maxwellHall.ts)
  hawker: { walk: 0.85, browse: 0.1, chat: 0.05, queue: 0, sit: 0, keeper: 0 },
};

/** Walking group sizes (M for 1 and 2, L beyond: judged by eye in the Pagoda 2025 and 2026 photos, where most
 *  parties are one person or a couple and threes and fours are families; no guided group is in the sets). */
export const GROUP_SIZES: { n: number; p: number }[] = [
  { n: 1, p: 0.42 }, { n: 2, p: 0.37 }, { n: 3, p: 0.12 }, { n: 4, p: 0.07 }, { n: 7, p: 0.02 },
];

// ------------------------------------------------------------------ who they are

export type Who = 'tourist' | 'local' | 'elder' | 'office' | 'worker' | 'child';

/** Mix of people by hour (before the street's tourist share is applied). M/L: elders dominate early (wet market
 *  and kopitiam hours), office workers at weekday lunch on the main roads, tourists from late morning. */
export function whoMix(street: StreetDef, hour: number, day: DayKind): Record<Who, number> {
  const h = ((hour % 24) + 24) % 24;
  const morning = h < 10 ? 1 - Math.max(0, h - 7) / 3 : 0; // 1 before 07:00, 0 from 10:00
  const lunch = day === 'weekday' && h >= 11.75 && h <= 14 ? 1 : 0;
  let tourist = street.tourist * (1 - 0.8 * morning);
  let elder = 0.1 + 0.3 * morning;
  let office = day === 'weekday' ? (street.cls === 'main' || street.cls === 'hawker' ? 0.18 : 0.06) * (1 + 1.5 * lunch) : 0.02;
  const worker = 0.05; // delivery riders, shop assistants on an errand, cleaners
  const child = day === 'weekday' ? 0.03 : 0.06;
  const total = tourist + elder + office + worker + child;
  if (total > 0.95) {
    const k = 0.95 / total;
    tourist *= k;
    elder *= k;
    office *= k;
  }
  const local = Math.max(0.05, 1 - (tourist + elder + office + worker + child));
  return { tourist, local, elder, office, worker, child };
}

/** Walking speed in m/s (M: shopping-street figures, 0.9-1.3 m/s; to check by video, see MEASURE.md). */
export const WALK_SPEED: Record<Who, [number, number]> = {
  tourist: [0.85, 1.15],
  local: [1.05, 1.35],
  elder: [0.75, 1.0],
  office: [1.2, 1.45],
  worker: [1.1, 1.4],
  child: [0.85, 1.15],
};

/** Seconds stopped at a stall or shop front (L: no video in the sets). */
export const BROWSE_DWELL: [number, number] = [6, 38];
/** Chance a walker in a market street stops at a stall it passes (L, set so the browse share matches above: at 0.22
 *  only 2% of Pagoda St's walkers were stopped at a stall, against the 13% counted, and none near the v04 camera). */
export const BROWSE_CHANCE: Record<StreetClass, number> = { market: 0.45, food: 0.12, main: 0.02, side: 0.05, temple: 0.08, hawker: 0.1 };

// ------------------------------------------------------------------ hawker centre seats (Maxwell)

/** Share of Maxwell's table seats with someone eating, by hour (weekday). M at 14:07 (hawker_maxwell_02, Tue
 *  2024-05-14: 26 seated at the roughly 25 round tables (about 100 seats) that photo sees = 0.26); the lunch peak
 *  (about 0.75: near-full tables, chope packets on the rest) and the dinner shape are L, from the hall's trading
 *  hours and the food-street curve above. Capped per tier, below. */
const HAWKER_CURVE = [0.01, 0, 0, 0, 0, 0, 0.03, 0.1, 0.17, 0.17, 0.17, 0.4, 0.75, 0.65, 0.27, 0.18, 0.18, 0.3, 0.55, 0.55, 0.38, 0.2, 0.07, 0.02];
/** most seated diners in the hall at once per graphics tier (each is a full skinned body) */
export const HAWKER_SEAT_CAP: Record<'low' | 'medium' | 'high', number> = { low: 70, medium: 160, high: 300 };
export function hawkerOccupancy(hour: number, day: DayKind): number {
  return Math.min(0.75, curveAt(HAWKER_CURVE, hour) * (day === 'weekday' ? 1 : 1.15));
}

// ------------------------------------------------------------------ budgets per graphics tier

export interface CrowdBudget {
  /** full skinned bodies at once (the near crowd) */
  near: number;
  /** metres to which full bodies are drawn (the tier's peopleDistance) */
  nearDist: number;
  /** baked, instanced far crowd: metres it reaches, and its instance cap */
  farDist: number;
  far: number;
  /** body looks baked for the far crowd, and walk frames per look */
  farLooks: number;
  farFrames: number;
  /** new bodies made per frame (spreads the clone cost) */
  spawnsPerFrame: number;
}

export const BUDGETS: Record<'low' | 'medium' | 'high', CrowdBudget> = {
  low: { near: 40, nearDist: 45, farDist: 110, far: 160, farLooks: 4, farFrames: 4, spawnsPerFrame: 1 },
  medium: { near: 120, nearDist: 65, farDist: 160, far: 320, farLooks: 8, farFrames: 6, spawnsPerFrame: 2 },
  high: { near: 250, nearDist: 110, farDist: 220, far: 500, farLooks: 12, farFrames: 8, spawnsPerFrame: 3 },
};

// ------------------------------------------------------------------ deterministic random

export function rng(seed: number) {
  let s = (Math.floor(seed) * 2654435761 + 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function weighted<K extends string>(r: number, w: Record<K, number>): K {
  let tot = 0;
  for (const k in w) tot += w[k];
  let x = r * tot;
  let last: K | undefined;
  for (const k in w) {
    last = k;
    x -= w[k];
    if (x <= 0) return k;
  }
  return last as K;
}

export function groupSize(r: number): number {
  let x = r;
  for (const g of GROUP_SIZES) {
    x -= g.p;
    if (x <= 0) return g.n;
  }
  return 1;
}

/** The crowd's clock: ?clock=HH:MM and ?day=weekday|saturday|sunday, else midday (12:30) by day and 20:00 at night. */
export function crowdClock(search: string, night: boolean): { hour: number; day: DayKind } {
  const q = new URLSearchParams(search);
  const c = q.get('clock');
  let hour = night ? 20 : 12.5;
  if (c) {
    const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(c);
    if (m) hour = Math.min(23.99, Number(m[1]) + Number(m[2] ?? 0) / 60);
  }
  const d = q.get('day');
  const day: DayKind = d === 'saturday' || d === 'sat' ? 'saturday' : d === 'sunday' || d === 'sun' ? 'sunday' : 'weekday';
  return { hour, day };
}
