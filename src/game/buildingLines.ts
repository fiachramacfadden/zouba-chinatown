// Real building lines for the shophouse streets.
//
// The OSM shophouse footprints in Chinatown sit several metres off the real street fronts: on Amoy St
// the west row stood ~4.5 m into the real carriageway while the east row stood ~5 m back from it, and
// Telok Ayer St's west row ~5.5 m into its parking lane. The street-front line was measured from the
// Google photorealistic tiles (height profiles across every street, outwards from the OSM centreline,
// which the official Street View panoramas sit on), and each street-facing edge here is moved onto it.
// Only front edges move; back and party walls stay, so blocks keep their back lanes.
//
// Applied once to the loaded data, before the tile clip mask, shophouses, plain buildings and
// colliders are built, so every layer agrees. Footprint centroids (`c`) are left untouched: other
// modules key landmark sites on them.
import { BUILDING_LINE_TABLE } from './buildingLinesData';

type Ring = [number, number][];

/** Moves the listed edges of each footprint along their outward normal (metres, + = towards the street). */
export function correctBuildingLines(buildings: { p: Ring; c: [number, number] }[]): number {
  let moved = 0;
  for (const b of buildings) {
    const rows = BUILDING_LINE_TABLE[`${b.c[0]},${b.c[1]}`];
    if (!rows || !b.p || b.p.length < 3) continue;
    const [n, list] = rows;
    if (b.p.length !== n) continue; // footprint edited since the survey: leave it
    const ring = b.p;
    const off = new Array<number>(ring.length).fill(0);
    for (const [ei, o] of list) if (ei < ring.length) off[ei] = o;
    b.p = offsetRingEdges(ring, off);
    moved++;
  }
  return moved;
}

/** Moves each edge of a ring along its outward normal by off[i] (metres; + = outward); corners are re-intersected. */
export function offsetRingEdges(ring: Ring, off: number[]): Ring {
    const N = ring.length;
    // outward normal of every edge (ring winding independent)
    let area = 0;
    for (let i = 0; i < N; i++) area += ring[i][0] * ring[(i + 1) % N][1] - ring[(i + 1) % N][0] * ring[i][1];
    const sgn = area > 0 ? 1 : -1;
    const nrm = ring.map((a, i) => {
      const c = ring[(i + 1) % N];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      return [((c[1] - a[1]) / L) * sgn, (-(c[0] - a[0]) / L) * sgn] as [number, number];
    });
    const out: Ring = [];
    for (let i = 0; i < N; i++) {
      const i0 = (i - 1 + N) % N;
      const o0 = off[i0], o1 = off[i];
      const [vx, vz] = ring[i];
      if (!o0 && !o1) { out.push([vx, vz]); continue; }
      const [n0x, n0z] = nrm[i0], [n1x, n1z] = nrm[i];
      // intersection of the two offset edge lines through this vertex
      const cr = n0x * n1z - n0z * n1x;
      if (Math.abs(cr) < 0.2) {
        const o = Math.abs(o0) > Math.abs(o1) ? o0 : o1;
        const ax = n0x + n1x, az = n0z + n1z, al = Math.hypot(ax, az) || 1;
        out.push([vx + (ax / al) * o, vz + (az / al) * o]);
        continue;
      }
      // solve p·n0 = o0, p·n1 = o1 (p = displacement)
      const px = (o0 * n1z - o1 * n0z) / cr;
      const pz = (n0x * o1 - n1x * o0) / cr;
      out.push([vx + px, vz + pz]);
    }
    return out;
}
