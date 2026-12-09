// Node-side loading of the hero-traffic inputs (the same files the game fetches).
import { readFileSync } from 'fs';
import { fitRoadsToKerbs } from '../../src/game/kerbFit';
import { buildLaneGraph, type RawRoad } from '../../src/game/traffic/laneGraph';
import { junctionOffset } from '../../src/game/trafficSignals';

const root = new URL('../../public/data/', import.meta.url).pathname;
export const read = (f: string) => JSON.parse(readFileSync(root + f, 'utf8'));

export function loadGraph() {
  const data = read('chinatown_real.json');
  const raw: RawRoad[] = data.roads.map((r: RawRoad, i: number) => ({ ...r, src: i }));
  const kerbs = read('open/kerb_lines.json').items.map((c: { p: [number, number][] }) => c.p);
  const fitted = fitRoadsToKerbs(raw, kerbs, data.buildings).roads;
  const marks = {
    lanes: read('open/lane_markings.json').items,
    arrows: read('open/arrow_markings.json').items,
    lots: read('open/parking_lots.json').items,
  };
  return buildLaneGraph(raw, fitted, marks);
}

/**
 * Signal heads from the LTA layer, grouped into junctions and phase groups the way ltaFurniture.ts
 * does in the game (heads within 38 m are one junction; the main axis runs group 0, the cross axis
 * group 1). Positions are the surveyed points, not the placed poles, so stop lines may sit a metre or
 * two off the game's.
 */
export function loadSignalHeads(cycle: number) {
  const items: [number, number, string, number][] = read('open/traffic_signals.json').items;
  const heads = items
    .filter(([, , t]) => /Signal/.test(t) && !/Count Down|Advance|Beacon/.test(t))
    .map(([x, z, t, b]) => ({ x, z, b, ped: /Pedestrian/.test(t) }));
  const n = heads.length;
  const jn = new Int32Array(n).map((_, i) => i);
  const find = (i: number): number => (jn[i] === i ? i : (jn[i] = find(jn[i])));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.hypot(heads[i].x - heads[j].x, heads[i].z - heads[j].z) < 38) jn[find(i)] = find(j);
  const axis = new Map<number, { c: number; s: number }>();
  heads.forEach((h, i) => {
    if (h.ped) return;
    const r = find(i);
    const a = axis.get(r) ?? { c: 0, s: 0 };
    const t = (h.b * Math.PI) / 90;
    a.c += Math.cos(t);
    a.s += Math.sin(t);
    axis.set(r, a);
  });
  const hash = (k: number) => {
    const s = Math.sin(k * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  // compass bearing to this frame: x west, z north
  const yawOf = (b: number) => Math.atan2(-Math.sin((b * Math.PI) / 180), Math.cos((b * Math.PI) / 180));
  const centre = new Map<number, { x: number; z: number; n: number }>();
  heads.forEach((h, i) => {
    const c = centre.get(find(i)) ?? { x: 0, z: 0, n: 0 };
    c.x += h.x;
    c.z += h.z;
    c.n++;
    centre.set(find(i), c);
  });
  void hash;
  void cycle;
  return heads.map((h, i) => {
    const r = find(i);
    const a = axis.get(r);
    const ax = a ? Math.atan2(a.s, a.c) / 2 : 0;
    const grp = Math.abs(Math.cos((h.b * Math.PI) / 180 - ax)) >= Math.SQRT1_2 ? 0 : 1;
    const yaw = yawOf(h.b);
    const c = centre.get(r)!;
    // the same coordinated offset the game gives the lenses (trafficSignals.ts junctionOffset)
    return { x: h.x, z: h.z, fx: Math.sin(yaw), fz: Math.cos(yaw), ped: h.ped, grp, off: junctionOffset(c.x / c.n, c.z / c.n, ax), junction: r };
  });
}
