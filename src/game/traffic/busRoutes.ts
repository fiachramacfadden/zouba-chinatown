// LTA bus services through the district (public/data/open/bus_routes.json, built by
// tools/traffic/build_bus_routes.py from LTA stop sequences) joined to the LTA bus stop positions
// (bus_stops.json), as the traffic simulation takes them.
import type { SimOptions } from './trafficSim';

export interface BusRoutesFile {
  routes: { no: string; dir: number; stops: string[]; dest: string; prev: string | null; next: string | null }[];
  outside: Record<string, [number, number]>;
  stopNames: Record<string, string>;
}
export interface BusStopsFile {
  items: [number, number, string, string][];
}

export function busRoutesFrom(routes: BusRoutesFile, stops: BusStopsFile): NonNullable<SimOptions['busRoutes']> {
  const at = new Map(stops.items.map(([x, z, code]) => [code, { x, z, code }]));
  return routes.routes
    .map((r) => ({
      no: r.no,
      dest: r.dest,
      stops: r.stops.map((c) => at.get(c)).filter((q): q is { x: number; z: number; code: string } => !!q),
      from: r.prev ? routes.outside[r.prev] : undefined,
      to: r.next ? routes.outside[r.next] : undefined,
    }))
    .filter((r) => r.stops.length > 0);
}
