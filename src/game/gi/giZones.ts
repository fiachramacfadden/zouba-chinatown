/**
 * Baked GI zones: oriented boxes of irradiance probes, one file per zone and light state
 * (public/gi/<zone>_<state>.bin, giFormat.ts). The bake (giProbeBake.ts, ?bakegi) traces every probe
 * with the photo-mode path tracer; the runtime (giProbes.ts) streams the zones near the camera.
 *
 * A zone is a box in the street's own frame: origin (ox, oz) at one corner, `u` along the street,
 * `v` = (-uz, ux) across it, y up. Probe (i, j, k) sits at origin + u * i * step + v * k * step,
 * y = y0 + j * step. The street boxes were fitted to the OSM centre lines (chinatown_real.json),
 * split into segments of about 100 m so every zone costs about the same to bake and to hold.
 */
export type GiState = 'day' | 'night';
export const GI_STATES: GiState[] = ['day', 'night'];

export interface GiZone {
  id: string;
  /** what the owner calls it */
  label: string;
  ox: number;
  oz: number;
  ux: number;
  uz: number;
  /** length along u, width across v, height (m) */
  len: number;
  wid: number;
  hgt: number;
  y0: number;
  step: number;
  indoor?: boolean;
  /**
   * The room inside an indoor zone, in the zone's own metres: x0..x1 along u, from z0 along v. The probe box is
   * wider than the room (it takes in the five-foot way and the road edge in front), so past z0 the box reaches
   * through the room's side walls: an outer wall face there would take the room's light (the dark interior
   * probes and the probes in the wall itself showed on Ya Kuan's Erskine Rd wall as scalloped blotches and a
   * grid of dots). Past z0 the zone lights only what lies between x0 and x1.
   */
  room?: { x0: number; x1: number; z0: number };
}

const LABEL: Record<string, string> = {
  pagoda: 'Pagoda St',
  smith: 'Smith St',
  trengganu: 'Trengganu St',
  temple: 'Temple St',
  sago: 'Sago St',
  sbr: 'South Bridge Rd',
};
/** Street segment: 1 m probes from 0.5 m to 14.5 m (the five-foot ways, the facades to the third storey). */
function street(id: string, ox: number, oz: number, ux: number, uz: number, len: number, wid: number, hgt = 14): GiZone {
  return { id, label: LABEL[id.replace(/\d+$/, '')] + (/\d$/.test(id) ? ` (${id.slice(-1)})` : ''), ox, oz, ux, uz, len, wid, hgt, y0: 0.5, step: 1 };
}
/** Pagoda St: 0.5 m to 8.5 m only (the five-foot ways, the shopfronts and the first upper storey), so the three
 * committed segments stay a few MB; above that the facades keep the sky estimate, faded in over the top 1.5 m. */
const PAGODA_H = 8;

export const GI_ZONES: GiZone[] = [
  street('pagoda1', -113.1, 177.0, 0.8653, 0.5013, 94, 26, PAGODA_H),
  street('pagoda2', -39.2, 219.9, 0.8705, 0.4921, 94, 26, PAGODA_H),
  street('pagoda3', 36.0, 261.6, 0.8612, 0.5083, 94, 27, PAGODA_H),
  street('smith1', -57.2, 77.0, 0.8697, 0.4935, 103, 26),
  street('smith2', 25.7, 124.4, 0.8676, 0.4972, 103, 26),
  street('trengganu1', -0.5, 261.7, 0.4958, -0.8685, 93, 27),
  street('trengganu2', 41.5, 188.2, 0.4876, -0.8731, 93, 26),
  street('temple1', -83.3, 123.5, 0.8656, 0.5007, 98, 27),
  street('temple2', -6.0, 168.3, 0.8743, 0.4854, 98, 26),
  street('sago1', -30.2, 31.8, 0.8834, 0.4686, 82, 27),
  street('sago2', 34.9, 67.3, 0.8698, 0.4934, 82, 26),
  street('sbr1', -192.9, 288.2, 0.5038, -0.8638, 112, 35),
  street('sbr2', -140.6, 198.6, 0.4907, -0.8713, 112, 34),
  street('sbr3', -90.0, 107.2, 0.5087, -0.8609, 112, 36),
  street('sbr4', -36.3, 17.3, 0.5507, -0.8347, 112, 36),
  // Maxwell Food Centre: the minimum-area box round the hall's outline, 1 m probes to the roof ridge
  { id: 'maxwell', label: 'Maxwell hall', ox: 22.27 * -0.66006 + 6.76 * 0.75122, oz: 22.27 * -0.75122 + 6.76 * -0.66006, ux: -0.66006, uz: -0.75122, len: 86.5, wid: 41.4, hgt: 11, y0: 0.5, step: 1 },
  // Buddha Tooth Relic Temple forecourt, between South Bridge Rd and the temple front
  { id: 'buddha', label: 'Buddha Tooth forecourt', ox: -31.46, oz: 44.15, ux: 0.4817, uz: -0.8763, len: 39, wid: 24, hgt: 16, y0: 0.5, step: 1 },
  // Ya Kuan kaya-toast room (interiors/places/yakun.ts frame: corner C of YAKUN_RING, x along South Bridge Rd,
  // z inward), its arcaded five-foot way and the edge of the road; 0.5 m probes to the skylight well
  { id: 'kaya', label: 'kaya-toast room', ox: -38.82 + 0.58302 * 1.0 + 0.81248 * 4.0, oz: 41.5 - 0.81248 * 1.0 + 0.58302 * 4.0, ux: -0.58302, uz: 0.81248, len: 7.0, wid: 26.0, hgt: 7.5, y0: 0.25, step: 0.5, indoor: true,
    // the room: corner C is 1 m along u from the origin, D 5.81 m; the shopfront line C-D is 4 m along v
    room: { x0: 1.0, x1: 5.81, z0: 4.0 } },
];

/** Probe counts of a zone's grid. */
export function zoneDims(z: Pick<GiZone, 'len' | 'wid' | 'hgt' | 'step'>) {
  return { nx: Math.floor(z.len / z.step + 1e-6) + 1, nz: Math.floor(z.wid / z.step + 1e-6) + 1, ny: Math.floor(z.hgt / z.step + 1e-6) + 1 };
}

/** Distance (m) from a point to a zone's footprint (0 inside). */
export function zoneDistance(z: GiZone, x: number, zz: number) {
  const dx = x - z.ox, dz = zz - z.oz;
  const u = dx * z.ux + dz * z.uz, v = -dx * z.uz + dz * z.ux;
  const du = Math.max(0, -u, u - z.len), dv = Math.max(0, -v, v - z.wid);
  return Math.hypot(du, dv);
}

/**
 * Per tier: probe pool (the one 3D texture the shader samples, allocated once), whether the grid is
 * halved on load (every second probe on each axis: an eighth of the memory), how many zones may be
 * bound at once and how far ahead (m) zones stream in. Budgets (docs/perf/BUDGETS.md): low 1.2 GB,
 * medium 2.5 GB, high 4 GB in all; GI's share is the pool (docs/render/BAKED_GI.md). Lightmaps are
 * not built yet (see that page): every tier is probes only.
 */
export const GI_TIERS = {
  low: { poolMB: 6, coarse: true, resident: 3, reach: 30 },
  medium: { poolMB: 24, coarse: false, resident: 4, reach: 45 },
  high: { poolMB: 32, coarse: false, resident: 4, reach: 70 },
} as const;
export type GiTier = keyof typeof GI_TIERS;
