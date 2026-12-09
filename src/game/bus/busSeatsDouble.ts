// The double-decker's passenger seat, shaped from the upper-saloon photographs (docs/vehicles/REFS.md):
// a one-piece moulded shell with a recessed panel in its back and a rim that wraps the padding, a waisted
// back pad with a lumbar swell and side bolsters, a dished cushion with a waterfall front edge, and the
// broad black grab handle arched across the top. Two meshes for instancing: the fabric (white: the instance
// colour is the moquette) and the hard parts (shell and handle colours baked per vertex).
// Colours and the moquette are the game's own scheme (owner's decision); only the shapes come from photographs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type G = THREE.BufferGeometry;
type V = [number, number, number];

/** A surface through rows of points (each row the same length); uv from `uvOf`, anticlockwise seen from the side `flip` picks. */
function loft(rows: V[][], flip = false, uvOf?: (p: V, i: number, j: number) => [number, number]): G {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const n = rows[0].length;
  rows.forEach((r, j) => r.forEach((p, i) => {
    pos.push(...p);
    const t = uvOf ? uvOf(p, i, j) : [0, 0];
    uv.push(t[0], t[1]);
  }));
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function tint(g: G, color: string, keepUv: boolean): G {
  if (!keepUv) g.deleteAttribute('uv');
  const c = new THREE.Color(color), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

// ---- the seat's lines (seat space: x across, y up from the floor under the bench, z forward; cushion centre at z = 0)
const YB = 0.5, YT = 1.03; // foot and head of the back pad
const TS = [0, 0.13, 0.32, 0.54, 0.74, 0.86, 0.94, 0.985, 1];
/** Front face of the back at height fraction t: raked, with a lumbar swell. */
const backZ = (t: number) => -0.128 - 0.118 * t + 0.02 * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 1.2 - 0.08)));
const backY = (t: number) => YB + (YT - YB) * t;
/** Half width of the back pad: waisted low down, full at the shoulders, rounded off into the head. */
const backHw = (t: number) => (0.172 + 0.016 * Math.min(1, t / 0.6)) * (t > 0.8 ? Math.sqrt(1 - ((Math.min(1, t) - 0.8) / 0.2) ** 2 * 0.56) : 1);
const US = [-1, -0.62, 0, 0.62, 1];
const SS = [0, 0.22, 0.5, 0.78, 0.94, 1];
/** Cushion top: back to front, rising a little to the front, then rolling over. */
const cushZ = (s: number) => -0.165 + 0.4 * s;
const cushY = (s: number) => 0.452 + 0.03 * Math.min(1, s / 0.85) - (s > 0.9 ? ((s - 0.9) / 0.1) ** 2 * 0.03 : 0);
const cushHw = (s: number) => 0.193 * (s > 0.86 ? 1 - ((s - 0.86) / 0.14) ** 2 * 0.1 : 1);

let padGeo: G | null = null;
export function ddSeatPadGeometry(): G {
  if (padGeo) return padGeo;
  const uv = (p: V): [number, number] => [p[0] / 0.34, (p[1] + p[2]) / 0.34];
  // back pad: bolsters stand forward at the sides
  const back = loft(TS.map((t) => US.map((u) => [u * backHw(t), backY(t), backZ(t) + 0.014 * Math.abs(u) ** 2.2] as V)), false, uv);
  // cushion: dished between raised edges, a waterfall front
  const top: V[][] = SS.map((s) => US.map((u) => [u * cushHw(s), cushY(s) + 0.012 * Math.abs(u) ** 2.2 - 0.004, cushZ(s)] as V));
  top.push(US.map((u) => [u * cushHw(1) * 0.985, 0.408, cushZ(1) + 0.004] as V));
  const cush = loft(top, true, (p) => [p[0] / 0.34, p[2] / 0.34]);
  // the cushion's sides, down into the pan
  const sides = [-1, 1].map((sx) => loft([SS.map((s) => [sx * cushHw(s), cushY(s) + 0.008, cushZ(s)] as V), SS.map((s) => [sx * (cushHw(s) + 0.002), 0.408, cushZ(s)] as V)], sx < 0, (p) => [p[2] / 0.34, p[1] / 0.34]));
  padGeo = tint(mergeGeometries([back, cush, ...sides])!, '#ffffff', true);
  return padGeo;
}

let shellGeo: G | null = null;
export function ddSeatShellGeometry(shell: string, handle: string): G {
  if (shellGeo) return shellGeo;
  // back shell: rings round the back of the pad from the left rim to the right rim
  const ts = [-0.17, 0, 0.3, 0.6, 0.8, 0.9, 0.96, 1];
  const R0 = 0.16, R1 = 0.84; // the recessed panel's foot and head (fractions of the back's height)
  const ring = (t: number): V[] => {
    const tc = Math.min(1, Math.max(0, t));
    const hw = backHw(tc), z = backZ(tc) + 0.014, y = backY(t);
    return [
      [-(hw + 0.004), y, z + 0.01], [-(hw + 0.017), y, z - 0.006], [-(hw + 0.012), y, z - 0.04], [-(hw - 0.028), y, z - 0.058], [-(hw - 0.052), y, z - 0.058],
      [hw - 0.052, y, z - 0.058], [hw - 0.028, y, z - 0.058], [hw + 0.012, y, z - 0.04], [hw + 0.017, y, z - 0.006], [hw + 0.004, y, z + 0.01],
    ];
  };
  const rings = ts.map(ring);
  const parts: G[] = [];
  // both flanks (rim, side, the back's outer margin), then the back's middle below and above the panel
  parts.push(loft(rings.map((r) => r.slice(0, 5)), true), loft(rings.map((r) => r.slice(5)), true));
  const mid = (list: number[]) => loft(list.map((t) => ring(t).slice(4, 6)), true);
  parts.push(mid([-0.17, 0, R0]), mid([R1, 0.93, 1]));
  // the recessed panel: bevelled in from the margin, flat-shaded so the step reads
  {
    const rows = [R0, 0.4, 0.62, R1].map((t) => ring(t).slice(4, 6));
    const inner = rows.map(([a, b], j) => {
      const dy = j === 0 ? 0.018 : j === rows.length - 1 ? -0.018 : 0;
      return [[a[0] + 0.016, a[1] + dy, a[2] + 0.011], [b[0] - 0.016, b[1] + dy, b[2] + 0.011]] as V[];
    });
    const flat = (g: G) => {
      const n = g.toNonIndexed();
      n.computeVertexNormals();
      return n;
    };
    const bevel: G[] = [loft(inner, true)];
    bevel.push(loft([rows[0], inner[0]], true), loft([inner[inner.length - 1], rows[rows.length - 1]], true));
    bevel.push(loft([rows.map((r) => r[0]), inner.map((r) => r[0])], false), loft([rows.map((r) => r[1]), inner.map((r) => r[1])], true));
    parts.push(...bevel.map(flat));
  }
  // the head: a slightly crowned cap over the top ring
  {
    const top = rings[rings.length - 1];
    const cx = 0, cy = top[0][1] + 0.007, cz = top.reduce((a, p) => a + p[2], 0) / top.length;
    const pos: number[] = [], idx: number[] = [];
    pos.push(cx, cy, cz);
    for (const p of top) pos.push(...p);
    for (let i = 0; i < top.length; i++) idx.push(0, 1 + ((i + 1) % top.length), 1 + i);
    const cap = new THREE.BufferGeometry();
    cap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cap.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((top.length + 1) * 2), 2));
    cap.setIndex(idx);
    cap.computeVertexNormals();
    parts.push(cap);
  }
  // seat pan: a shallow tub under the cushion, its rim just proud of the fabric's edge
  const rim: V[] = [], low: V[] = [];
  const outline: [number, number][] = [[-0.2, -0.19], [-0.2, 0.2], [-0.17, 0.243], [0.17, 0.243], [0.2, 0.2], [0.2, -0.19], [-0.2, -0.19]];
  for (const [x, z] of outline) {
    rim.push([x * 1.035, z > 0.22 ? 0.452 : 0.462, z * 1.03]);
    low.push([x * 0.9, 0.372, z * 0.88 - 0.01]);
  }
  const pan = loft([rim, low], true);
  const floor = loft([[low[0], low[1], low[2]], [low[5], low[4], low[3]]], true);
  // the grab handle: a broad hoop across the head of the seat, leaning back with it
  const zt = backZ(1) - 0.035, hx = 0.158;
  const curve = new THREE.CatmullRomCurve3(([[-hx, YT - 0.05, zt + 0.012], [-hx, YT + 0.045, zt], [-hx + 0.03, YT + 0.1, zt - 0.008], [-hx + 0.085, YT + 0.118, zt - 0.011], [hx - 0.085, YT + 0.118, zt - 0.011], [hx - 0.03, YT + 0.1, zt - 0.008], [hx, YT + 0.045, zt], [hx, YT - 0.05, zt + 0.012]] as V[]).map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const hoop = new THREE.TubeGeometry(curve, 10, 0.015, 4);
  hoop.deleteAttribute('uv');
  // every part unindexed, so smooth and flat-shaded pieces merge
  const all = [...parts, pan, floor].map((g) => tint(g.index ? g.toNonIndexed() : g, shell, false));
  all.push(tint(hoop.toNonIndexed(), handle, false));
  shellGeo = mergeGeometries(all)!;
  return shellGeo;
}
