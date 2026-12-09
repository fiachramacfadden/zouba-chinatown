// SG Bus exterior as geometry, over the liveried skins (transit.ts): headlamp and tail-lamp units set back in
// real openings (reflector bowls, projector lenses, bezels, a clear cover), moulded bumpers that wrap the
// corners, window gaskets with a reveal down to the glass, wheel-arch lips and mud flaps, skirt flaps with
// shut lines and latches, rub rails, marker lamps, mirrors on arms, pantograph wipers, door headers and
// emergency cocks, roof pods with fan grilles and louvres, hatches, ribs and aerials, the engine louvres,
// exhaust and the running gear under the floor. Two levels: 0 = everything (near), 1 = the large shapes (mid).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL, part } from '../carModels';
import { e500Panels } from './e500Exterior';
import { citaroPanels } from './citaroExterior';
import { CT_NOSE, CT_REAR, citaroFoot, citaroLamp, citaroLampUnits } from './citaroLivery';
import { BOT, BUS_DIMS, FLOOR, LAYOUT, LIME, ROOF_R, E500_GRILLES, citaroVents, WHEEL_R, archSpans, domeDeform, endCurve, endPoint, frontZAt, sideSpan, windowPanes, type BusType } from './busSpec';
export { endPoint };

type G = THREE.BufferGeometry;

const BLACK = '#0d0e10';
const TRIM = '#1a1c1f';
const RUBBER = '#0a0a0b';
const CHROME = '#cfd4d9';
const AMBER = '#e8911a';
const RED = '#b3141c';
const ALU = '#aeb3b8';

const bx = (w: number, h: number, d: number, x: number, y: number, z: number, col: string, pal: number = PAL.satin) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col, pal);
const rbx = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, col: string, pal: number = PAL.satin, seg = 2) => part(new RoundedBoxGeometry(w, h, d, seg, r).translate(x, y, z), col, pal);
const cyl = (r0: number, r1: number, len: number, axis: 'x' | 'y' | 'z', x: number, y: number, z: number, col: string, pal: number = PAL.satin, seg = 12) => {
  const g = new THREE.CylinderGeometry(r0, r1, len, seg);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  else if (axis === 'z') g.rotateX(Math.PI / 2);
  return part(g.translate(x, y, z), col, pal);
};

/** Arc length of one end in plan (face plus both rounded corners), as in transit.ts. */
export function endArcLen(type: BusType, front: boolean) {
  return endCurve(type, front).sHalf * 2;
}

const _e = { x: 0, z: 0, nx: 0, nz: 0 };

/**
 * Sweep a profile round one end of the body between arc positions c0..c1. Profile points are [out, y]
 * (metres proud of the skin, height), listed from the top down on the outside. u runs along the arc, v down
 * the profile.
 */
export function wrap(type: BusType, front: boolean, prof: [number, number][], c0: number, c1: number, seg = 0): G {
  const n = seg || Math.max(2, Math.ceil(Math.abs(c1 - c0) / 0.09));
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const c = c0 + ((c1 - c0) * i) / n;
    endPoint(type, front, c, _e);
    for (let j = 0; j < prof.length; j++) {
      pos.push(_e.x + _e.nx * prof[j][0], prof[j][1], _e.z + _e.nz * prof[j][0]);
      uv.push(i / n, 1 - j / (prof.length - 1));
    }
  }
  const m = prof.length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j, b = (i + 1) * m + j, c = a + 1, d = b + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A piece modelled facing +z at the origin (x right, y up), stood on the skin at arc position c, height y. */
function onEnd(type: BusType, front: boolean, g: G, c: number, y: number, out = 0): G {
  endPoint(type, front, c, _e);
  g.rotateY(Math.atan2(_e.nx, _e.nz));
  return g.translate(_e.x + _e.nx * out, y, _e.z + _e.nz * out);
}

/** Round lamp: chrome bezel, mirrored bowl, a lens in the middle. Faces +z, back at z = -depth. */
function roundLamp(r: number, depth: number, lens: string, lod: number): G[] {
  const seg = lod ? 10 : 20;
  const out: G[] = [];
  // bowl: lathe profile from the back centre out to the rim, wound to face the opening
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    prof.push(new THREE.Vector2(0.001 + r * 0.96 * Math.sin((t * Math.PI) / 2), -depth * Math.cos((t * Math.PI) / 2)));
  }
  const bowl = new THREE.LatheGeometry(prof, seg).rotateX(Math.PI / 2);
  bowl.scale(1, 1, -1); // open toward +z, faces inward
  out.push(part(bowl, '#d9dde1', PAL.chrome));
  out.push(part(new THREE.TorusGeometry(r, r * 0.1, 6, seg).translate(0, 0, 0.002), CHROME, PAL.chrome));
  out.push(part(new THREE.SphereGeometry(r * 0.52, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.7).translate(0, 0, -depth * 0.55), lens, PAL.lens));
  if (!lod) out.push(part(new THREE.TorusGeometry(r * 0.56, r * 0.07, 5, seg).translate(0, 0, -depth * 0.55), '#2a2d31', PAL.gloss));
  return out;
}

/** Projector unit: a gloss-black bezel and shroud, a clear convex lens deep in it, a bright cut-off shield behind. Faces +z. */
function projectorLamp(r: number, depth: number, lod: number): G[] {
  const seg = lod ? 10 : 22;
  const out: G[] = [];
  const prof = [[r * 1.12, 0.004], [r * 1.02, 0.0], [r * 0.9, -depth * 0.35], [r * 0.74, -depth * 0.8], [0.001, -depth]].map(([x, y]) => new THREE.Vector2(x, y));
  const shroud = new THREE.LatheGeometry(prof, seg).rotateX(Math.PI / 2);
  out.push(part(shroud, '#101113', PAL.gloss));
  out.push(part(new THREE.TorusGeometry(r * 1.07, r * 0.09, 6, seg).translate(0, 0, 0.003), '#1b1d20', PAL.gloss));
  // the lens: a glassy dome standing off the back, a chrome ring round its seat
  out.push(part(new THREE.SphereGeometry(r * 0.62, seg, lod ? 4 : 7, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55).translate(0, 0, -depth * 0.72), '#4d5a66', PAL.lens));
  if (!lod) out.push(part(new THREE.TorusGeometry(r * 0.64, r * 0.06, 5, seg).translate(0, 0, -depth * 0.72), '#c8cdd2', PAL.chrome));
  return out;
}

export interface BusExteriorGeo {
  /** Palette material (vertex colour, roughness / metalness by part). */
  detail: G;
  /** Clear covers and lenses, for the bus glass material (position + normal). */
  glass: G;
  /** Always-lit elements: daytime running strips, tail-lamp LEDs (vertex colour, unlit material). */
  glow: G;
  /** The destination boards behind their openings (uv 0..1 across each board): front, rear number. */
  ledFront: G;
  ledRear: G;
}

/** Where the destination boards and lamp openings are, for the end artwork (metres; c from the centre line). */
export function busEndLayout(type: BusType) {
  const { W, H } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const w = W - 0.12;
  if (type === 'double') {
    const hs = endCurve(type, true).sHalf, hr = endCurve(type, false).sHalf;
    return {
      w,
      pod: { c0: 0, c1: 0, y0: 0, y1: 0, lamps: [] as number[], lampY: 0 },
      led: { c0: -0.9, c1: 0.9, y0: lay.led[0], y1: lay.led[1] },
      // tail-lamp stacks high on the rear corners
      tail: { c0: hr - 0.3, c1: hr - 0.1, y0: 1.55, y1: 2.5, lampY: [2.38, 2.16, 1.94, 1.72] },
      rearNo: { c0: -0.34, c1: 0.34, y0: 2.82, y1: 3.08 },
      /** Foot of the lower windscreen at the centre line. */
      sill: lay.screens[0][0],
      /** Lamp blade outline at a front corner (c, y): from the outer top down the outside to the foot, up the inside. */
      blade: [[hs - 0.1, 1.3], [hs - 0.16, 1.1], [hs - 0.3, 0.84], [hs - 0.44, 0.68], [hs - 0.53, 0.66], [hs - 0.58, 0.74], [hs - 0.6, 0.98], [hs - 0.58, 1.3]] as [number, number][],
      /** Lamp centres down each blade (c, y, radius, lens colour): top projector, the large dipped beam, the indicator at the foot. */
      bladeLamps: [[hs - 0.36, 1.13, 0.048], [hs - 0.42, 0.955, 0.068], [hs - 0.475, 0.795, 0.043]] as [number, number, number][],
      /** Half-length of the light line between the blades, and the hook down the outside of a blade from the side stripe. */
      smile: hs - 0.62,
      hook: [[hs + 0.05, lay.bands[0][0] - 0.046], [hs - 0.05, lay.bands[0][0] - 0.06], [hs - 0.11, 1.16], [hs - 0.165, 1.04]] as [number, number][],
    };
  }
  const hr = endCurve(type, false).sHalf;
  return {
    w,
    pod: { c0: 0, c1: 0, y0: 0, y1: 0, lamps: [] as number[], lampY: 0 },
    // Citaro: the destination display behind the top of the mask's glass, lamp stacks on the rear corners
    // under the stripe, the route number behind the rear panel's glass over the window
    led: { c0: -0.93, c1: 0.93, y0: lay.led[0], y1: lay.led[1] },
    tail: { c0: hr - 0.27, c1: hr - 0.095, y0: 0.66, y1: 1.33, lampY: [1.245, 1.08, 0.915, 0.75] },
    rearNo: { c0: -0.36, c1: 0.36, y0: 2.505, y1: 2.765 },
    sill: lay.screens[0][0],
    blade: [] as [number, number][],
    bladeLamps: [] as [number, number, number][],
    smile: 0,
    hook: [] as [number, number][],
  };
}

/** Height of the Enviro500's light line under the front mask at arc position c. */
export function e500LineY(c: number) {
  return 0.955 + 0.045 * Math.min(1.4, Math.abs(c)) ** 2;
}

/**
 * A patch on an end skin between arc positions c0..c1, its lower and upper edges given as heights at c;
 * `out` metres proud of the skin (negative = set back).
 */
function endStrip(type: BusType, front: boolean, c0: number, c1: number, yLo: (c: number) => number, yHi: (c: number) => number, out: number, n = 0, rows = 1): G {
  const seg = n || Math.max(2, Math.ceil(Math.abs(c1 - c0) / 0.05));
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const c = c0 + ((c1 - c0) * i) / seg;
    endPoint(type, front, c, _e);
    const a = yLo(c), b = Math.max(a, yHi(c));
    for (let j = 0; j <= rows; j++) pos.push(_e.x + _e.nx * out, a + ((b - a) * j) / rows, _e.z + _e.nz * out);
  }
  const m = rows + 1;
  for (let i = 0; i < seg; i++) for (let j = 0; j < rows; j++) {
    const a = i * m + j, b = (i + 1) * m + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The opening in a lamp blade: its outline drawn in toward the middle. */
export function bladeInset(pts: [number, number][], k = 0.86): [number, number][] {
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return pts.map(([c, y]) => [cx + (c - cx) * k, cy + (y - cy) * k]);
}

/** A closed outline with points no further apart than `step`. */
function dense(poly: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

/** Lower and upper edge of a polygon (c, y) at arc position c. */
function polySpan(pts: [number, number][], c: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [c0, y0] = pts[i], [c1, y1] = pts[(i + 1) % pts.length];
    if ((c0 - c) * (c1 - c) > 0 || c0 === c1) continue;
    const y = y0 + ((y1 - y0) * (c - c0)) / (c1 - c0);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  return [lo, hi];
}

const cache = new Map<string, BusExteriorGeo>();

export function busExteriorGeometry(type: BusType, lod: 0 | 1): BusExteriorGeo {
  const key = `${type}-${lod}`;
  const got = cache.get(key);
  if (got) return got;
  const { L, W, H, axles } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const E = busEndLayout(type);
  const zf = L / 2, xw = W / 2;
  const near = lod === 0;
  const D: G[] = [], GL: G[] = [], GW: G[] = [];
  const P = (g: G, col: string, pal: number = PAL.satin) => D.push(part(g, col, pal));
  const glow = (g: G, col: string) => {
    const o = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(o.attributes)) if (k !== 'position') o.deleteAttribute(k);
    const c = new THREE.Color(col), n = o.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    o.setAttribute('color', new THREE.BufferAttribute(a, 3));
    GW.push(o);
  };
  /** Clear covers by default; `t` = linear r, g, b, opacity. */
  const glassPart = (g: G, t: number[] = [0.8, 0.86, 0.9, 0.14]) => {
    const o = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(o.attributes)) if (k !== 'position') o.deleteAttribute(k);
    const n = o.getAttribute('position').count, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set(t, i * 4);
    o.setAttribute('color', new THREE.BufferAttribute(a, 4));
    GL.push(o);
  };
  const frontZ = (x: number) => endPoint(type, true, x, _e).z;

  // ------------------------------------------------------------ front
  const dd = type === 'double';
  if (dd) {
    // Enviro500: lamp blades at the corners - a gloss-black tray behind the opening, three round units down it, a clear cover
    const hole = bladeInset(E.blade);
    const cs = hole.map((p) => p[0]), cA = Math.min(...cs) + 0.004, cB = Math.max(...cs) - 0.004;
    for (const s of [-1, 1]) {
      const lo = (c: number) => polySpan(hole, Math.abs(c))[0], hi = (c: number) => polySpan(hole, Math.abs(c))[1];
      const flip = (g: G) => {
        if (s > 0) return g;
        const ix = g.index!.array as Uint16Array | Uint32Array;
        for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
        g.computeVertexNormals();
        return g;
      };
      P(flip(endStrip(type, true, s * cA, s * cB, lo, hi, -0.075, 14, 4)), '#060607', PAL.gloss);
      // the return between the skin and the tray, all round
      P(flip(endStrip(type, true, s * cA, s * cB, (c) => hi(c) - 0.001, (c) => hi(c), -0.0375, 14)).scale(1, 1, 1), '#0a0b0c', PAL.gloss);
      E.bladeLamps.forEach(([lc, ly, lr], i) => {
        // clear projector units in black bezels, set back in the tray; a lit ring round the dipped beam
        for (const g of projectorLamp(lr, 0.058, lod)) D.push(onEnd(type, true, g, s * lc, ly, -0.016));
        if (i === 1) glow(onEnd(type, true, new THREE.RingGeometry(lr * 0.8, lr * 0.96, lod ? 12 : 28), s * lc, ly, -0.03), '#eef4ff');
      });
      // daytime running dots between the lamps (lit)
      glassPart(flip(endStrip(type, true, s * cA, s * cB, lo, hi, -0.004, 14, 3)));
      // the light line as a moulding standing a little proud: the hook down the outside of the blade
      if (near) {
        for (let i = 0; i < E.hook.length - 1; i++) {
          const [c0, y0] = E.hook[i], [c1, y1] = E.hook[i + 1];
          const yAt = (c: number) => y0 + ((y1 - y0) * (Math.abs(c) - c0)) / (c1 - c0 || 1e-6);
          P(flip(endStrip(type, true, s * c0, s * c1, (c) => yAt(c) - 0.02, (c) => yAt(c) + 0.02, 0.004, 3)), '#d6dadd', PAL.satin);
        }
      }
    }
    if (near) P(endStrip(type, true, -E.smile, E.smile, (c) => e500LineY(c) - 0.026 * Math.min(1, (E.smile - Math.abs(c)) / 0.12 + 0.25), (c) => e500LineY(c) + 0.026 * Math.min(1, (E.smile - Math.abs(c)) / 0.12 + 0.25), 0.005, 40, 2), '#c9ced2', PAL.alloy);
    // bumper: body-coloured; a black splitter lip under it, the plate on a carrier in the dark intake
    {
      const S2 = endArcLen(type, true) / 2 - 0.02;
      P(wrap(type, true, [[0.0, 0.345], [0.02, 0.34], [0.03, 0.31], [0.024, 0.285], [0.0, 0.28]], -S2, S2), '#141517', PAL.satin);
      // intake: recessed back wall with horizontal slats either side of the plate
      P(endStrip(type, true, -0.78, 0.78, () => 0.37, () => 0.585, -0.05, 16), '#050506', PAL.rubber);
      if (near) {
        for (const y of [0.4, 0.44, 0.48, 0.52, 0.56]) for (const s of [-1, 1]) P(wrap(type, true, [[-0.045, y + 0.012], [-0.02, y + 0.004], [-0.045, y - 0.006]], s * 0.31, s * 0.76, 4), '#15171a', PAL.satin);
        const py = 0.455, ph = 0.066, pw = 0.268;
        P(wrap(type, true, [[0, py + ph + 0.01], [0.008, py + ph + 0.006], [0.008, py + ph - 0.004], [0, py + ph - 0.004]], -pw, pw), TRIM);
        P(wrap(type, true, [[0, py - ph + 0.004], [0.008, py - ph + 0.004], [0.008, py - ph - 0.006], [0, py - ph - 0.01]], -pw, pw), TRIM);
        for (const s of [-1, 1]) P(wrap(type, true, [[0.008, py + ph + 0.006], [0.008, py - ph - 0.006]], s * pw - 0.006, s * pw + 0.006, 1), TRIM);
        for (const s of [-1, 1]) D.push(onEnd(type, true, part(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8).rotateX(Math.PI / 2), ALU, PAL.chrome), s * 0.2, py, 0.004));
        // the bumper's crease under the mark, and two sensor dots on the bumper face
        P(wrap(type, true, [[0.0, 0.672], [0.006, 0.664], [0.0, 0.652]], -(E.smile + 0.02), E.smile + 0.02), LIME, PAL.gloss);
        for (const s of [-1, 1]) D.push(onEnd(type, true, part(new THREE.CylinderGeometry(0.011, 0.011, 0.004, 10).rotateX(Math.PI / 2), '#0c0d0e', PAL.gloss), s * 0.82, 0.9, 0.002));
      }
    }
    // tree guards: black tubes from each upper pillar up over the roof corner and back along the roof edge
    for (const sx of [-1, 1]) {
      const x = sx * (xw - 0.035);
      const zq = frontZAt(type, xw - 0.06);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x + sx * 0.03, 3.32, zq + 0.03),
        new THREE.Vector3(x + sx * 0.035, 3.7, zq + 0.045),
        new THREE.Vector3(x + sx * 0.03, 4.0, zq + 0.04),
        new THREE.Vector3(x - sx * 0.0, H - 0.1, zq + 0.02),
        new THREE.Vector3(x - sx * 0.06, H + 0.035, zq - 0.14),
        new THREE.Vector3(x - sx * 0.075, H + 0.045, zq - 0.6),
        new THREE.Vector3(x - sx * 0.075, H + 0.03, zq - 0.95),
        new THREE.Vector3(x - sx * 0.075, H - 0.005, zq - 1.02),
      ]);
      P(new THREE.TubeGeometry(curve, near ? 28 : 10, 0.016, near ? 8 : 5), '#111214', PAL.satin);
      if (near) {
        for (const t of [0.03, 0.42, 0.72, 0.97]) {
          const q = curve.getPoint(t);
          P(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6).rotateZ(sx * 0.9).translate(q.x - sx * 0.02, q.y - 0.012, q.z), '#111214', PAL.satin);
        }
        // marker lamps on the black roof cap corners
        P(new RoundedBoxGeometry(0.05, 0.03, 0.09, 1, 0.01).translate(sx * (xw - 0.42), H + 0.012, zq - 0.25), '#0b0c0d', PAL.gloss);
        P(new THREE.BoxGeometry(0.03, 0.016, 0.012).translate(sx * (xw - 0.42), H + 0.012, zq - 0.205), '#e9edf0', PAL.lens);
      }
    }
  }
  if (!dd) {
    // Citaro: a swept glass cluster low on each corner - pointed toward the centre, full height where it
    // wraps the corner - with a bright tray behind the cover and the units standing in it
    const outline = dense(citaroLamp(), 0.035);
    const cs = outline.map((p) => p[0]), cA = Math.min(...cs) + 0.006, cB = Math.max(...cs) - 0.004;
    const DEPTH = 0.07;
    for (const s of [-1, 1]) {
      const lo = (c: number) => polySpan(outline, Math.abs(c))[0], hi = (c: number) => polySpan(outline, Math.abs(c))[1];
      const flip = (g: G) => {
        if (s > 0) return g;
        const ix = g.index!.array as Uint16Array | Uint32Array;
        for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
        g.computeVertexNormals();
        return g;
      };
      P(flip(endStrip(type, true, s * cA, s * cB, lo, hi, -DEPTH, near ? 18 : 8, near ? 4 : 1)), '#aeb4b9', PAL.alloy);
      // the return between the skin and the tray, all round the opening
      {
        const pos: number[] = [];
        const n = outline.length;
        const at = (i: number, deep: boolean) => {
          const [c, y] = outline[((i % n) + n) % n];
          endPoint(type, true, s * c, _e);
          const o = deep ? -DEPTH : 0.001;
          return [_e.x + _e.nx * o, y, _e.z + _e.nz * o];
        };
        for (let i = 0; i < n; i++) {
          const a = at(i, false), b = at(i + 1, false), c = at(i + 1, true), d = at(i, true);
          // the outline runs anticlockwise seen from the front on the kerb side: the wall faces into the opening
          const q = s > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
          for (const v of q) pos.push(...v);
        }
        const w = new THREE.BufferGeometry();
        w.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        w.computeVertexNormals();
        P(w, '#8f959b', PAL.alloy);
      }
      for (const [lc, ly, lr, kind] of citaroLampUnits()) {
        if (kind === 'dip') {
          for (const g of projectorLamp(lr, 0.055, lod)) D.push(onEnd(type, true, g, s * lc, ly, -0.014));
          glow(onEnd(type, true, new THREE.RingGeometry(lr * 0.8, lr * 0.96, lod ? 12 : 28), s * lc, ly, -0.03), '#eef4ff');
        } else {
          const lens = kind === 'turn' ? '#e9a13a' : kind === 'side' ? '#f2f6fa' : '#dfe9f2';
          for (const g of roundLamp(lr, kind === 'side' ? 0.03 : 0.05, lens, lod)) D.push(onEnd(type, true, g, s * lc, ly, -0.016));
          if (kind === 'side') glow(onEnd(type, true, new THREE.CircleGeometry(lr * 0.5, lod ? 8 : 14), s * lc, ly, -0.03), '#f4f8ff');
        }
      }
      // the clear cover, flush with the skin, and its dark edge seal
      glassPart(flip(endStrip(type, true, s * cA, s * cB, lo, hi, -0.003, near ? 18 : 8, near ? 3 : 1)), [0.78, 0.84, 0.88, 0.16]);
      if (near) {
        for (let i = 0; i < outline.length; i++) {
          const [c0, y0] = outline[i], [c1, y1] = outline[(i + 1) % outline.length];
          if (Math.abs(c1 - c0) < 1e-4) {
            P(wrap(type, true, [[0.002, Math.max(y0, y1)], [0.002, Math.min(y0, y1)]], s * c0 - 0.004, s * c0 + 0.004, 1), '#0a0b0c', PAL.rubber);
            continue;
          }
          const yAt = (c: number) => y0 + ((y1 - y0) * (Math.abs(c) - c0)) / (c1 - c0);
          const tilt = Math.hypot(1, (y1 - y0) / (c1 - c0));
          P(flip(endStrip(type, true, s * Math.min(c0, c1), s * Math.max(c0, c1), (c) => yAt(c) - 0.004 * tilt, (c) => yAt(c) + 0.004 * tilt, 0.002, 2)), '#0a0b0c', PAL.rubber);
        }
      }
    }
  }
  // bumper: a moulded bar wrapping both corners, with a lower lip; number plate carrier and tow-eye cover
  if (!dd) {
    // Citaro: body-coloured bumper down to its foot; a slim dark lip under it, the plate on a carrier
    const S2 = endArcLen(type, true) / 2 - 0.02;
    P(wrap(type, true, [[0.0, 0.33], [0.01, 0.326], [0.014, 0.31], [0.01, 0.292], [0.0, 0.288]], -S2, S2), '#141517', PAL.satin);
    if (near) {
      const py = CT_NOSE.plate, ph = 0.066, pw = 0.268;
      P(wrap(type, true, [[0, py + ph + 0.01], [0.008, py + ph + 0.006], [0.008, py + ph - 0.004], [0, py + ph - 0.004]], -pw, pw), TRIM);
      P(wrap(type, true, [[0, py - ph + 0.004], [0.008, py - ph + 0.004], [0.008, py - ph - 0.006], [0, py - ph - 0.01]], -pw, pw), TRIM);
      for (const s of [-1, 1]) P(wrap(type, true, [[0.008, py + ph + 0.006], [0.008, py - ph - 0.006]], s * pw - 0.006, s * pw + 0.006, 1), TRIM);
      for (const s of [-1, 1]) D.push(onEnd(type, true, part(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8).rotateX(Math.PI / 2), ALU, PAL.chrome), s * 0.2, py, 0.004));
      // the bumper's top edge: a soft step where it meets the nose panel, between the lamp tips
      P(wrap(type, true, [[0.0, CT_NOSE.bumper - 0.004], [0.005, CT_NOSE.bumper - 0.012], [0.005, CT_NOSE.bumper - 0.03], [0.0, CT_NOSE.bumper - 0.06]], -(CT_NOSE.hwBottom - 0.07), CT_NOSE.hwBottom - 0.07), LIME, PAL.gloss);
      // towing-eye cover low on the offside of the bumper
      D.push(onEnd(type, true, part(new RoundedBoxGeometry(0.11, 0.07, 0.006, 1, 0.003), '#84c22b', PAL.gloss), -1.0, 0.41, 0.002));
    }
  }
  if (false) {
    const S2 = endArcLen(type, true) / 2 - 0.01;
    if (near) {
      // two shut lines where the corner sections meet the centre section
      for (const s of [-1, 1]) P(wrap(type, true, [[0.0475, 0.488], [0.0475, 0.332]], s * 0.78 - 0.004, s * 0.78 + 0.004, 1), '#050506', PAL.rubber);
      P(wrap(type, true, [[0.048, 0.455], [0.05, 0.445], [0.05, 0.395], [0.048, 0.385]], -0.07, 0.07, 2), '#0c0d0e', PAL.gloss);
      // plate carrier: a raised frame round the registration
      const py = 0.56, ph = 0.082, pw = 0.29;
      P(wrap(type, true, [[0, py + ph + 0.012], [0.007, py + ph + 0.008], [0.007, py + ph - 0.004], [0, py + ph - 0.004]], -pw, pw), TRIM);
      P(wrap(type, true, [[0, py - ph + 0.004], [0.007, py - ph + 0.004], [0.007, py - ph - 0.008], [0, py - ph - 0.012]], -pw, pw), TRIM);
      for (const s of [-1, 1]) P(wrap(type, true, [[0.007, py + ph + 0.008], [0.007, py - ph - 0.008]], s * pw - 0.006, s * pw + 0.006, 1), TRIM);
      for (const s of [-1, 1]) for (const yy of [py + ph - 0.02, py - ph + 0.02]) D.push(onEnd(type, true, part(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8).rotateX(Math.PI / 2), ALU, PAL.chrome), s * (pw - 0.03), yy, 0.003));
    }
  }
  // windscreen gaskets: a bead round each screen, standing proud of the glass line
  if (false) {
    const half = E.w / 2 - 0.1;
    for (const [y0, y1] of lay.screens) {
      P(wrap(type, true, [[0.0, y1 - 0.045], [0.007, y1 - 0.052], [0.007, y1 - 0.066], [-0.02, y1 - 0.07]], -half, half), RUBBER, PAL.rubber);
      P(wrap(type, true, [[-0.02, y0 + 0.07], [0.007, y0 + 0.066], [0.007, y0 + 0.052], [0.0, y0 + 0.045]], -half, half), RUBBER, PAL.rubber);
      for (const s of [-1, 1]) P(wrap(type, true, [[0.007, y1 - 0.06], [0.007, y0 + 0.06]], s * half - 0.01, s * half + 0.01, 1), RUBBER, PAL.rubber);
    }
  }
  // wipers: blades parked along the foot of the screen, each on a pantograph arm from a spindle under it
  {
    // Enviro500: the wipers hang from spindles over the screen and park level along its head
    // Citaro: two pantograph wipers from spindles in the black foot of the screen near each corner, parked
    // level and overlapping across the middle, one a little above the other
    const up = dd ? -1 : 1;
    for (const [x0, piv, wyS, lenS] of (dd ? [[-1.0, -0.72, 0, 0.92], [0.02, 0.3, 0, 0.92]] : [[-0.88, -0.97, 1.108, 1.06], [-0.34, 0.88, 1.152, 0.96]]) as [number, number, number, number][]) {
      const wy = dd ? lay.screens[0][1] - 0.075 : wyS;
      const len = lenS, n = near ? 5 : 2;
      for (let i = 0; i < n; i++) {
        const xa = x0 + (len * i) / n, xb = x0 + (len * (i + 1)) / n, xm = (xa + xb) / 2;
        const za = frontZ(xa), zb = frontZ(xb), zm = (za + zb) / 2, yaw = Math.atan2(za - zb, xb - xa);
        P(new THREE.BoxGeometry((xb - xa) * 1.02, 0.014, 0.01).rotateY(yaw).translate(xm, wy, zm + 0.012), RUBBER, PAL.rubber);
        if (near) P(new THREE.BoxGeometry((xb - xa) * 1.02, 0.008, 0.016).rotateY(yaw).translate(xm, wy + 0.011 * up, zm + 0.02), '#15171a', PAL.satin);
      }
      // arm: spindle on the scuttle, two parallel rods up to the blade's middle
      const bxm = x0 + len / 2, sy = dd ? wy - 0.13 * up : citaroFoot(piv) + 0.04;
      P(new THREE.CylinderGeometry(0.02, 0.024, 0.03, 10).rotateX(Math.PI / 2).translate(piv, sy, frontZ(piv) + 0.018), '#15171a', PAL.satin);
      for (const off of near ? [-0.014, 0.014] : [0]) {
        const ax = piv + off, ay = sy, bxx = bxm + off, by = wy + 0.012 * up;
        const dx = bxx - ax, dy = by - ay, l = Math.hypot(dx, dy);
        P(new THREE.BoxGeometry(l, 0.008, 0.008).rotateZ(Math.atan2(dy, dx)).translate((ax + bxx) / 2, (ay + by) / 2, (frontZ(piv) + frontZ(bxm)) / 2 + 0.034), '#15171a', PAL.satin);
      }
      if (near) P(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8).rotateX(Math.PI / 2).translate(piv + 0.12, sy + 0.03 * up, frontZ(piv + 0.12) + 0.006), '#101113', PAL.satin);
    }
  }
  // mirrors: tubular arms from the front corners, a housing with a main glass and a wide-angle glass under it
  if (!dd) {
    // Citaro mirrors, as photographed: on the kerb side a thick arm sweeps forward and down from the roof
    // corner to a tall one-piece head hanging ahead of the screen pillar; on the offside a shorter head on
    // a stub off the pillar beside the cab window
    const zb = frontZAt(type, xw - 0.1);
    const DARK = '#141618';
    {
      const hx = xw + 0.1, hz = zb + 0.5, top = 2.72;
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(xw - 0.13, H - 0.075, zb - 0.06), new THREE.Vector3(xw - 0.02, H - 0.01, zb + 0.14), new THREE.Vector3(hx - 0.02, H - 0.045, zb + 0.38), new THREE.Vector3(hx, top + 0.03, hz), new THREE.Vector3(hx, top - 0.1, hz + 0.01)]);
      P(new THREE.TubeGeometry(curve, near ? 18 : 6, 0.034, near ? 8 : 5), DARK, PAL.satin);
      P(new THREE.CylinderGeometry(0.05, 0.056, 0.03, 10).translate(xw - 0.13, H - 0.07, zb - 0.06), DARK, PAL.satin);
      P(new RoundedBoxGeometry(0.25, 0.8, 0.13, near ? 3 : 1, 0.055).translate(hx, top - 0.4, hz + 0.012), DARK, PAL.gloss);
      P(new THREE.BoxGeometry(0.2, 0.47, 0.006).translate(hx, top - 0.29, hz - 0.054), '#aebccb', PAL.chrome);
      P(new THREE.BoxGeometry(0.2, 0.2, 0.006).translate(hx, top - 0.66, hz - 0.054), '#aebccb', PAL.chrome);
      if (near) {
        P(new THREE.BoxGeometry(0.2, 0.012, 0.008).translate(hx, top - 0.545, hz - 0.054), DARK, PAL.satin);
        P(new THREE.BoxGeometry(0.012, 0.1, 0.03).translate(hx + 0.124, top - 0.3, hz + 0.03), AMBER, PAL.lens);
      }
    }
    {
      const hx = -(xw + 0.21), hz = zb + 0.06, top = 2.4;
      const stub = new THREE.CatmullRomCurve3([new THREE.Vector3(-(xw - 0.04), top + 0.1, zb - 0.16), new THREE.Vector3(-(xw + 0.08), top + 0.12, zb - 0.06), new THREE.Vector3(hx + 0.02, top + 0.06, hz), new THREE.Vector3(hx, top - 0.06, hz + 0.01)]);
      P(new THREE.TubeGeometry(stub, near ? 10 : 4, 0.028, near ? 8 : 5), DARK, PAL.satin);
      P(new THREE.CylinderGeometry(0.04, 0.045, 0.03, 10).rotateZ(Math.PI / 2).translate(-(xw - 0.03), top + 0.1, zb - 0.16), DARK, PAL.satin);
      P(new RoundedBoxGeometry(0.21, 0.74, 0.12, near ? 3 : 1, 0.05).translate(hx, top - 0.37, hz + 0.012), DARK, PAL.gloss);
      P(new THREE.BoxGeometry(0.17, 0.44, 0.006).translate(hx, top - 0.27, hz - 0.049), '#aebccb', PAL.chrome);
      P(new THREE.BoxGeometry(0.17, 0.18, 0.006).translate(hx, top - 0.61, hz - 0.049), '#aebccb', PAL.chrome);
      if (near) {
        P(new THREE.BoxGeometry(0.17, 0.012, 0.008).translate(hx, top - 0.505, hz - 0.049), DARK, PAL.satin);
        P(new THREE.BoxGeometry(0.012, 0.1, 0.03).translate(hx - 0.108, top - 0.28, hz + 0.03), AMBER, PAL.lens);
        // the camera ball on the pillar by the roof
        P(new THREE.SphereGeometry(0.035, 12, 8).translate(-(xw + 0.01), 2.6, zb - 0.2), '#111214', PAL.gloss);
      }
    }
  }
  if (dd) {
    const mY = 2.66;
    // the arm's foot is on the corner of the skin; the head hangs ahead of and outboard of the corner
    const zb = frontZAt(type, xw - 0.1);
    for (const sx of [-1, 1]) {
      if (dd && sx < 0) {
        // Enviro500 offside: a tall head on a short stub off the screen pillar, beside the cab window (as photographed)
        const hx = -(xw + 0.17), hz = zf - 0.5, top = 2.44;
        const stub = new THREE.CatmullRomCurve3([new THREE.Vector3(-(xw - 0.02), top - 0.04, hz - 0.1), new THREE.Vector3(-(xw + 0.07), top - 0.01, hz - 0.06), new THREE.Vector3(hx + 0.02, top - 0.06, hz)]);
        P(new THREE.TubeGeometry(stub, near ? 8 : 4, 0.026, near ? 8 : 5), '#141618', PAL.satin);
        P(new THREE.CylinderGeometry(0.036, 0.04, 0.03, 10).rotateZ(Math.PI / 2).translate(-(xw - 0.01), top - 0.04, hz - 0.1), '#141618', PAL.satin);
        P(new RoundedBoxGeometry(0.2, 0.47, 0.11, near ? 3 : 1, 0.045).translate(hx, top - 0.27, hz + 0.01), '#141618', PAL.gloss);
        P(new RoundedBoxGeometry(0.19, 0.2, 0.1, near ? 3 : 1, 0.04).translate(hx, top - 0.6, hz + 0.01), '#141618', PAL.gloss);
        P(new THREE.BoxGeometry(0.165, 0.41, 0.006).translate(hx, top - 0.27, hz - 0.048), '#aebccb', PAL.chrome);
        P(new THREE.BoxGeometry(0.155, 0.15, 0.006).translate(hx, top - 0.6, hz - 0.043), '#aebccb', PAL.chrome);
        if (near) {
          P(new THREE.CircleGeometry(0.05, 3).rotateZ(Math.PI / 2).translate(hx, top - 0.3, hz + 0.067), '#e9c81d', PAL.satin);
          P(new THREE.CircleGeometry(0.027, 3).rotateZ(Math.PI / 2).translate(hx, top - 0.3, hz + 0.0685), '#16181a', PAL.satin);
          P(new THREE.BoxGeometry(0.012, 0.1, 0.03).translate(hx - 0.103, top - 0.2, hz + 0.03), AMBER, PAL.lens);
        }
        continue;
      }
      const hx = sx * (xw + (dd ? 0.16 : 0.2)), hz = zb + (dd ? 0.52 : 0.44);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * (xw - 0.1), mY, zb - 0.01),
        new THREE.Vector3(sx * (xw + 0.06), mY + 0.02, zb + 0.24),
        new THREE.Vector3(sx * (xw + 0.14), mY - 0.08, zb + 0.46),
        new THREE.Vector3(hx, mY - 0.3, hz),
      ]);
      P(new THREE.TubeGeometry(curve, near ? 16 : 6, dd ? 0.03 : 0.022, near ? 8 : 5), '#141618', PAL.satin);
      P(new THREE.CylinderGeometry(0.04, 0.045, 0.03, 10).rotateX(Math.PI / 2).translate(sx * (xw - 0.1), mY, zb), '#141618', PAL.satin);
      // hazard triangle on the back of each head, as fitted
      if (dd && near) {
        const tri = new THREE.CircleGeometry(0.045, 3).rotateZ(Math.PI / 2).translate(hx, mY - 0.5, hz + 0.062);
        P(tri, '#e9c81d', PAL.satin);
      }
      // housing: rounded back to the wind, open toward the driver
      P(new RoundedBoxGeometry(0.21, 0.46, 0.1, near ? 3 : 1, 0.04).translate(hx, mY - 0.54, hz + 0.01), '#141618', PAL.gloss);
      P(new RoundedBoxGeometry(0.19, 0.16, 0.09, near ? 3 : 1, 0.035).translate(hx, mY - 0.86, hz + 0.01), '#141618', PAL.gloss);
      P(new THREE.BoxGeometry(0.17, 0.4, 0.006).translate(hx, mY - 0.54, hz - 0.043), '#aebccb', PAL.chrome);
      P(new THREE.BoxGeometry(0.15, 0.12, 0.006).translate(hx, mY - 0.86, hz - 0.038), '#aebccb', PAL.chrome);
      if (near) {
        // side repeater on the outer edge of the housing
        P(new THREE.BoxGeometry(0.012, 0.1, 0.03).translate(hx + sx * 0.104, mY - 0.4, hz + 0.03), AMBER, PAL.lens);
      }
    }
    // the kerb-side close-view mirror looking down at the front door
    if (near) {
      P(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6).rotateZ(Math.PI / 2 - 0.5).translate(xw + 0.07, mY - 0.02, zb + 0.06), '#141618', PAL.satin);
      P(new THREE.SphereGeometry(0.075, 12, 8).scale(1, 0.75, 0.6).translate(xw + 0.19, mY - 0.1, zb + 0.06), '#141618', PAL.gloss);
    }
  }
  // the destination board: a matrix panel set back behind the top of the screen glass (its own lit material)
  const ledFront = wrap(type, true, [[-0.035, E.led.y1 - 0.015], [-0.035, E.led.y0 + 0.015]], E.led.c0 + 0.015, E.led.c1 - 0.015, 12);
  if (dd) {
    // Enviro500: the display sits behind the mask's own glass; the backing, pinstripes, joints and shut lines
    for (const g of e500Panels(lod, E.led)) D.push(g);
  } else {
    // Citaro: likewise - the mask's own glass covers the display; backing, stripe, joints and shut lines
    for (const g of citaroPanels(lod, E.led, E.rearNo)) D.push(g);
  }

  // ------------------------------------------------------------ rear
  for (const s of [-1, 1]) {
    const { c0, c1, y0, y1, lampY } = E.tail;
    const lo = Math.min(s * c0, s * c1), hi = Math.max(s * c0, s * c1), mid = (lo + hi) / 2;
    P(wrap(type, false, [[0.004, y1 - 0.01], [-0.05, y1 - 0.018], [-0.05, y0 + 0.018], [0.004, y0 + 0.01]], lo + 0.008, hi - 0.008, 3), '#08090a', PAL.gloss);
    const cols = ['#c0141c', '#e8911a', '#c0141c', '#e6ebef'];
    lampY.forEach((ly, i) => {
      for (const g of roundLamp(0.056, 0.035, cols[i], lod)) D.push(onEnd(type, false, g, mid, ly, -0.012));
      // a ring of LEDs in each red lamp, lit
      if (i === 0 || i === 2) glow(onEnd(type, false, new THREE.RingGeometry(0.03, 0.04, lod ? 8 : 16), mid, ly, -0.02), '#ff2a22');
    });
    // a clear cover over the whole stack, flush with the skin
    glassPart(wrap(type, false, [[-0.003, y1 - 0.008], [-0.003, y0 + 0.008]], lo + 0.006, hi - 0.006, 3), [0.75, 0.8, 0.84, 0.16]);
    if (near) {
      // reflector under the cluster and a top marker lamp at the roof corner
      D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.11, 0.04, 0.008), '#a8121a', PAL.lens), mid, y0 - 0.06, 0.004));
      D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.08, 0.03, 0.012), '#b3141c', PAL.lens), s * (E.w / 2 - 0.2), H - 0.14, 0.005));
    }
  }
  {
    const S2 = endArcLen(type, false) / 2 - 0.01;
    if (dd) P(wrap(type, false, [[0.0, 0.36], [0.02, 0.352], [0.028, 0.32], [0.02, 0.29], [0.0, 0.285]], -S2, S2, 10), '#141517', PAL.satin);
    else P(wrap(type, false, [[0.0, 0.36], [0.02, 0.352], [0.028, 0.32], [0.02, 0.29], [0.0, 0.285]], -S2, S2, 10), '#141517', PAL.satin);
    // rear number box behind its opening (the Citaro's sits behind the rear panel's own glass)
    if (dd) {
      P(wrap(type, false, [[0.0, E.rearNo.y1 - 0.004], [-0.03, E.rearNo.y1 - 0.012]], E.rearNo.c0, E.rearNo.c1, 4), '#050505', PAL.rubber);
      P(wrap(type, false, [[-0.03, E.rearNo.y0 + 0.012], [0.0, E.rearNo.y0 + 0.004]], E.rearNo.c0, E.rearNo.c1, 4), '#050505', PAL.rubber);
      glassPart(wrap(type, false, [[-0.004, E.rearNo.y1], [-0.004, E.rearNo.y0]], E.rearNo.c0, E.rearNo.c1, 4), [0.02, 0.02, 0.02, 0.3]);
    }
    if (near) {
      // plate carrier
      const py = dd ? 0.455 : CT_REAR.plate, ph = 0.066, pw = 0.268;
      P(wrap(type, false, [[0, py + ph + 0.012], [0.007, py + ph + 0.008], [0.007, py + ph - 0.004], [0, py + ph - 0.004]], -pw, pw, 2), TRIM);
      P(wrap(type, false, [[0, py - ph + 0.004], [0.007, py - ph + 0.004], [0.007, py - ph - 0.008], [0, py - ph - 0.012]], -pw, pw, 2), TRIM);
      for (const s of [-1, 1]) P(wrap(type, false, [[0.007, py + ph + 0.008], [0.007, py - ph - 0.008]], s * pw - 0.006, s * pw + 0.006, 1), TRIM);
      // plate lamps over it
      for (const s of [-1, 1]) D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.06, 0.018, 0.02), '#e9edf0', PAL.lens), s * 0.12, py + ph + 0.022, 0.006));
      // high-level stop lamp
      const hy = dd ? 3.15 : CT_REAR.glass.y1 + 0.028;
      D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.5, 0.03, 0.014), '#a8121a', PAL.lens), 0, hy, 0.006));
    }
    if (type === 'double') {
      // engine door: one louvred grille across it, set back in a frame
      P(wrap(type, false, [[0.002, 1.5], [-0.03, 1.49], [-0.03, 0.63], [0.002, 0.62]], -0.88, 0.88, 6), '#050506', PAL.rubber);
      if (near) {
        for (let y = 0.65; y < 1.47; y += 0.05) P(wrap(type, false, [[-0.028, y + 0.036], [-0.004, y + 0.012], [-0.028, y + 0.002]], -0.86, 0.86, 4), '#16181b', PAL.satin);
        for (const c of [-0.44, 0, 0.44]) P(wrap(type, false, [[0.0, 1.49], [0.0, 0.63]], c - 0.012, c + 0.012, 1), '#101113', PAL.satin);
        // door handles and the lift struts' catches
        for (const s2 of [-1, 1]) D.push(onEnd(type, false, part(new RoundedBoxGeometry(0.12, 0.03, 0.016, 1, 0.006), '#0b0b0c', PAL.gloss), s2 * 0.5, 0.56, 0.008));
        // reflectors low on the corners, reversing lamp and rear fog in the valance
        for (const s2 of [-1, 1]) {
          D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.16, 0.045, 0.008), '#a8121a', PAL.lens), s2 * 1.02, 0.5, 0.004));
          D.push(onEnd(type, false, part(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 14).rotateX(Math.PI / 2), s2 > 0 ? '#e6ebef' : '#c0141c', PAL.lens), s2 * 1.02, 0.42, 0.004));
        }
      }
      // exhaust tailpipe under the offside corner
      P(new THREE.CylinderGeometry(0.042, 0.042, 0.3, 12, 1, true).rotateX(Math.PI / 2 - 0.25).translate(-xw + 0.5, 0.27, -zf + 0.1), '#7d8389', PAL.disc);
      P(new THREE.CylinderGeometry(0.036, 0.036, 0.29, 10, 1, true).rotateX(Math.PI / 2 - 0.25).scale(-1, 1, 1).translate(-xw + 0.5, 0.27, -zf + 0.1), '#0a0a0a', PAL.rubber);
    } else if (near) {
      // Citaro: the engine door (its shut lines are in citaroPanels) with a louvred vent, handles, low reflectors
      P(wrap(type, false, [[0.0012, 0.985], [0.0012, 0.745]], 0.42, 0.92, 3), '#050506', PAL.rubber);
      for (let y = 0.76; y < 0.96; y += 0.04) P(wrap(type, false, [[0.003, y + 0.03], [0.014, y + 0.01], [0.003, y + 0.004]], 0.44, 0.9, 2), '#17191c', PAL.satin);
      for (const s2 of [-1, 1]) {
        D.push(onEnd(type, false, part(new RoundedBoxGeometry(0.12, 0.03, 0.016, 1, 0.006), '#0b0b0c', PAL.gloss), s2 * 0.55, CT_REAR.door.y0 + 0.07, 0.008));
        D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.16, 0.045, 0.008), '#a8121a', PAL.lens), s2 * 1.12, 0.5, 0.004));
      }
      // exhaust tailpipe under the offside corner
      P(new THREE.CylinderGeometry(0.04, 0.04, 0.26, 12, 1, true).rotateX(Math.PI / 2 - 0.25).translate(-xw + 0.45, 0.27, -zf + 0.1), '#7d8389', PAL.disc);
      P(new THREE.CylinderGeometry(0.034, 0.034, 0.25, 10, 1, true).rotateX(Math.PI / 2 - 0.25).scale(-1, 1, 1).translate(-xw + 0.45, 0.27, -zf + 0.1), '#0a0a0a', PAL.rubber);
    }
  }
  const ledRear = wrap(type, false, [[-0.03, E.rearNo.y1 - 0.012], [-0.03, E.rearNo.y0 + 0.012]], E.rearNo.c0 + 0.01, E.rearNo.c1 - 0.01, 3);

  // ------------------------------------------------------------ sides
  const spans = archSpans(type);
  /** Free runs along z at height y on one side (doors on the kerb side and the wheel arches cut them). */
  const runs = (kerb: boolean, y: number, z0 = sideSpan(type)[0], z1 = sideSpan(type)[1]) => {
    const cuts: [number, number][] = [];
    if (kerb && y < lay.doorTop + 0.1) for (const [d0, d1] of lay.doors) cuts.push([zf - d1 - 0.08, zf - d0 + 0.08]);
    if (y < WHEEL_R * 2 + 0.18) for (const a of axles) cuts.push([a - WHEEL_R - 0.17, a + WHEEL_R + 0.17]);
    cuts.sort((p, q) => p[0] - q[0]);
    const out: [number, number][] = [];
    let at = z0;
    for (const [a, b] of cuts) {
      if (a - at > 0.06) out.push([at, Math.min(a, z1)]);
      at = Math.max(at, b);
    }
    if (z1 - at > 0.06) out.push([at, z1]);
    return out;
  };
  for (const sx of [-1, 1]) {
    const kerb = sx > 0;
    const X = sx * xw;
    // wheel tubs: the dark housing seen round each tyre through the arch (faces inward)
    for (const [z0, z1] of spans) {
      const tub = new THREE.BoxGeometry(0.37, WHEEL_R * 2 + 0.15 - BOT, z1 - z0 - 0.01).translate(sx * (xw - 0.2), (WHEEL_R * 2 + 0.15 + BOT) / 2, (z0 + z1) / 2);
      const idx = Array.from(tub.index!.array as ArrayLike<number>);
      // drop the outer face and the underside, then turn the rest inside out
      const keep = idx.filter((_, i) => Math.floor(i / 6) !== (sx > 0 ? 0 : 1) && Math.floor(i / 6) !== 3);
      for (let i = 0; i < keep.length; i += 3) [keep[i + 1], keep[i + 2]] = [keep[i + 2], keep[i + 1]];
      tub.setIndex(keep);
      tub.deleteAttribute('normal');
      P(tub, '#0a0a0b', PAL.rubber);
    }
    // wheel-arch lips: a flared moulding round each arch, and a mud flap behind each wheel
    for (const a of axles) {
      const lip = new THREE.TorusGeometry(WHEEL_R + 0.1, 0.026, near ? 6 : 4, near ? 22 : 10, Math.PI).rotateY(Math.PI / 2).scale(0.55, 1, 1);
      P(lip.translate(X + sx * 0.002, WHEEL_R, a), '#141517', PAL.satin);
      if (near) {
        for (const e of [-1, 1]) P(new THREE.BoxGeometry(0.03, WHEEL_R - BOT + 0.02, 0.052).translate(X + sx * 0.002, (WHEEL_R + BOT) / 2, a + e * (WHEEL_R + 0.1)), '#141517', PAL.satin);
        P(new THREE.BoxGeometry(0.36, 0.3, 0.012).translate(sx * (xw - 0.2), 0.23, a - WHEEL_R - 0.17), RUBBER, PAL.rubber);
      }
    }
    // rub rail under the windows and the dark valance strip along the foot of the skirt
    if (false) for (const [a, b] of runs(kerb, 1.13)) P(rbxG(0.016, 0.034, b - a, X + sx * 0.006, 1.13, (a + b) / 2), '#1a1c1e', PAL.satin);
    for (const [a, b] of runs(kerb, BOT + 0.03)) P(new THREE.BoxGeometry(0.014, 0.06, b - a).translate(X + sx * 0.005, BOT + 0.03, (a + b) / 2), '#101113', PAL.satin);
    if (near) {
      // skirt flaps: shut lines every bay, a pair of quarter-turn latches on each flap
      for (const [a, b] of [] as [number, number][]) {
        const n = Math.max(1, Math.round((b - a) / 1.15));
        for (let k = 0; k <= n; k++) {
          const z = a + ((b - a) * k) / n;
          if (k > 0 && k < n) P(new THREE.BoxGeometry(0.003, 1.1 - BOT - 0.09, 0.007).translate(X + sx * 0.001, (1.1 + BOT + 0.07) / 2, z), '#040405', PAL.rubber);
          if (k < n) {
            const zc = z + (b - a) / n / 2;
            for (const e of [-0.3, 0.3]) P(new THREE.CylinderGeometry(0.014, 0.014, 0.006, 10).rotateZ(Math.PI / 2).translate(X + sx * 0.003, BOT + 0.2, zc + e * ((b - a) / n)), '#0b0b0c', PAL.gloss);
          }
        }
        P(new THREE.BoxGeometry(0.003, 0.006, b - a).translate(X + sx * 0.001, 1.095, (a + b) / 2), '#040405', PAL.rubber);
      }
      // amber side markers along the skirt, a repeater by the cab
      for (const z of dd ? [zf - 2.05, zf - 5.0, -0.1, -zf + 2.45] : [zf - 0.56, zf - 4.2, zf - 5.95, zf - 9.35, zf - 11.25]) {
        if (runs(kerb, 0.62).some(([a, b]) => z > a + 0.1 && z < b - 0.1)) {
          P(new THREE.BoxGeometry(0.008, 0.05, 0.12).translate(X + sx * 0.003, 0.64, z), '#0b0b0c', PAL.gloss);
          P(new THREE.SphereGeometry(0.045, 10, 6).scale(0.22, 0.42, 1).translate(X + sx * 0.007, 0.64, z), AMBER, PAL.lens);
        }
      }
      if (!dd) {
        // the side repeater just ahead of the front wheel arch, at arch-top height
        P(new RoundedBoxGeometry(0.012, 0.062, 0.105, 1, 0.005).translate(X + sx * 0.004, 1.08, zf - 2.03), '#0b0b0c', PAL.gloss);
        P(new RoundedBoxGeometry(0.014, 0.046, 0.088, 1, 0.006).translate(X + sx * 0.008, 1.08, zf - 2.03), AMBER, PAL.lens);
      }
      // window gaskets with the reveal back to the glass
      for (const p of [] as ReturnType<typeof windowPanes>) {
        const [by0, by1] = lay.bands[p.band];
        const z0 = zf - p.o1, z1 = zf - p.o0, y0 = by0 + 0.08, y1 = by1 - 0.08;
        D.push(part(gasket(z1 - z0, y1 - y0, 0.05, 0.016, 0.024, sx).translate(X + sx * 0.004, (y0 + y1) / 2, (z0 + z1) / 2), RUBBER, PAL.rubber));
      }
    }
    {
      // engine-bay grilles and vents: a set-back black panel with louvres standing in it
      for (const [g0, g1, y0, y1] of dd ? E500_GRILLES : citaroVents(kerb)) {
        const z0 = zf - g1, z1 = zf - g0, tall = y1 - y0 > z1 - z0;
        P(new THREE.PlaneGeometry(z1 - z0 - 0.02, y1 - y0 - 0.02).rotateY((sx * Math.PI) / 2).translate(X + sx * 0.0015, (y0 + y1) / 2, (z0 + z1) / 2), '#040405', PAL.rubber);
        if (near) {
          for (let y = y0 + 0.03; y < y1 - 0.03; y += tall ? 0.05 : 0.045) {
            const sl = new THREE.BoxGeometry(0.012, 0.022, z1 - z0 - 0.04).rotateZ(sx * 0.55);
            P(sl.translate(X + sx * 0.006, y, (z0 + z1) / 2), '#17191c', PAL.satin);
          }
        }
      }
      if (near) {
        // skirt flap latches under each bay, the upper-deck emergency exit's hinge line on the offside
        for (const [a, b] of runs(kerb, 0.7)) {
          const n = Math.max(1, Math.round((b - a) / 1.3));
          for (let k = 0; k < n; k++) P(new THREE.CylinderGeometry(0.013, 0.013, 0.005, 10).rotateZ(Math.PI / 2).translate(X + sx * 0.003, BOT + 0.16, a + ((b - a) * (k + 0.5)) / n), '#0b0b0c', PAL.gloss);
        }
        // the round camera housing on the upper front pillar, as photographed
        if (dd) P(new THREE.SphereGeometry(0.035, 12, 8).scale(0.5, 1, 1).translate(X + sx * 0.008, 2.86, zf - 1.52), '#111214', PAL.gloss);
      }
    }
    if (kerb) {
      lay.doors.forEach(([d0, d1], di) => {
        const z0 = zf - d1, z1 = zf - d0;
        // header over the doorway (the door gear's cover), sill plate with a yellow nosing
        if (dd) P(rbxG(0.03, 0.07, z1 - z0 + 0.16, X + 0.012, lay.doorTop + 0.085, (z0 + z1) / 2), '#141517', PAL.satin);
        if (!dd) {
          // Citaro: the doorway's jambs and head behind the leaves (black returns, so no light shows round a closed leaf)
          for (const ze of [z0 - 0.014, z1 + 0.014]) P(new THREE.BoxGeometry(0.1, lay.doorTop - BOT + 0.04, 0.032).translate(X - 0.045, (lay.doorTop + BOT) / 2 + 0.02, ze), '#08090a', PAL.rubber);
          P(new THREE.BoxGeometry(0.1, 0.1, z1 - z0 + 0.06).translate(X - 0.045, lay.doorTop + 0.028, (z0 + z1) / 2), '#08090a', PAL.rubber);
        }
        P(new THREE.BoxGeometry(0.06, 0.02, z1 - z0).translate(X - 0.03, FLOOR - 0.012, (z0 + z1) / 2), '#e3b81f', PAL.satin);
        if (near) {
          // emergency door cock behind a red ring, and the door-open button for wheelchair users at the exit
          const ez = z0 - 0.2;
          P(new THREE.TorusGeometry(0.038, 0.007, 6, 16).rotateY(Math.PI / 2).translate(X + 0.004, 1.02, ez), RED, PAL.gloss);
          P(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 14).rotateZ(Math.PI / 2).translate(X + 0.003, 1.02, ez), '#d8dadb', PAL.chrome);
          if (di === 1) {
            const bz = z1 + (dd ? 0.42 : 0.19);
            P(new RoundedBoxGeometry(0.014, 0.1, 0.1, 1, 0.005).translate(X + 0.006, 1.0, bz), '#1f5fb4', PAL.gloss);
            P(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 12).rotateZ(Math.PI / 2).translate(X + 0.014, 1.0, bz), '#e9c81d', PAL.gloss);
          }
        }
      });
    } else if (near) {
      // offside: fuel and AdBlue fillers behind a flap between the axles (diesel), charge-port door (electric)
      // (the Citaro's is a tall narrow flap ahead of the mark, as photographed)
      const fz = dd ? (axles[0] + axles[1]) / 2 + 0.3 : zf - 4.55;
      P(gasket(dd ? 0.3 : 0.13, dd ? 0.26 : 0.42, 0.02, 0.006, 0.002, sx).translate(X + sx * 0.002, dd ? 0.82 : 0.78, fz), '#040405', PAL.rubber);
      P(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 8).rotateZ(Math.PI / 2).translate(X + sx * 0.003, 0.82, fz - (dd ? 0.11 : 0.04)), '#0b0b0c', PAL.gloss);
      // the driver's signalling window catch and the cab door handle recess
      if (dd) P(new RoundedBoxGeometry(0.012, 0.03, 0.11, 1, 0.005).translate(X + sx * 0.006, 1.02, zf - 1.5), '#0b0b0c', PAL.gloss);
    }
  }

  // ------------------------------------------------------------ roof
  {
    const yr = H;
    const fan = (x: number, y: number, z: number, r: number) => {
      P(new THREE.CylinderGeometry(r, r, 0.02, near ? 24 : 12).translate(x, y + 0.008, z), '#0a0a0b', PAL.rubber);
      P(new THREE.TorusGeometry(r, 0.012, 5, near ? 24 : 12).rotateX(Math.PI / 2).translate(x, y + 0.02, z), '#1c1e21', PAL.satin);
      if (near) {
        for (let k = 0; k < 6; k++) P(new THREE.BoxGeometry(r * 2, 0.006, 0.008).rotateY((k * Math.PI) / 6).translate(x, y + 0.024, z), '#2a2d30', PAL.satin);
        P(new THREE.CylinderGeometry(r * 0.22, r * 0.22, 0.012, 10).translate(x, y + 0.026, z), '#1c1e21', PAL.satin);
      }
    };
    const hatch = (z: number) => {
      P(new RoundedBoxGeometry(0.66, 0.04, 0.66, 2, 0.018).translate(0, yr + 0.018, z), '#d4d7d9', PAL.satin);
      if (near) {
        P(new THREE.BoxGeometry(0.4, 0.012, 0.03).translate(0, yr + 0.042, z + 0.28), '#15171a', PAL.satin);
        P(new THREE.BoxGeometry(0.12, 0.016, 0.03).translate(0, yr + 0.044, z - 0.27), '#15171a', PAL.satin);
      }
    };
    if (type === 'double') {
      // Enviro500: a clean roof; the air-conditioning sits low in the rear of the roof under a flush grille
      P(new RoundedBoxGeometry(W - 0.9, 0.05, 2.3, near ? 2 : 1, 0.02).translate(0, yr + 0.02, -zf + 2.1), LIME, PAL.gloss);
      P(new THREE.PlaneGeometry(W - 1.2, 1.5).rotateX(-Math.PI / 2).translate(0, yr + 0.047, -zf + 2.1), '#0a0a0b', PAL.rubber);
      if (near) for (let z = -zf + 1.42; z < -zf + 2.8; z += 0.07) P(new THREE.BoxGeometry(W - 1.22, 0.008, 0.02).translate(0, yr + 0.051, z), '#1c1e21', PAL.satin);
    } else {
      // Citaro: a long faired air-conditioning pod over the front half, a shorter one aft, both body colour
      const pod = (z0: number, z1: number, hgt: number) => {
        // a loft: rounded section across the bus, faired down into the roof at both ends
        // (nearly the full width of the roof, steep sides with a radiused shoulder, as photographed)
        const nz = near ? 18 : 6, nx = near ? 16 : 6, hw = W / 2 - 0.13;
        const pos: number[] = [], idx: number[] = [];
        for (let i = 0; i <= nz; i++) {
          const t = i / nz, z = z0 + (z1 - z0) * t;
          const e = Math.min(t, 1 - t) * (z1 - z0);
          const f = Math.sin(Math.min(1, e / 0.38) * (Math.PI / 2)) ** 0.6;
          for (let j = 0; j <= nx; j++) {
            // closer stations toward the shoulders
            const a = (j / nx) * Math.PI, u = -Math.cos(a) * (0.55 + 0.45 * Math.abs(Math.cos(a)));
            pos.push(u * hw * (0.97 + 0.03 * f), yr - 0.03 + (hgt + 0.03) * f * (1 - Math.abs(u) ** 9) ** 0.5 + 0.012 * f * (1 - u * u), z);
          }
        }
        for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
          const q = i * (nx + 1) + j;
          idx.push(q, q + 1, q + nx + 2, q, q + nx + 2, q + nx + 1);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        P(g, '#7fba29', PAL.gloss);
      };
      // (measured: the front pod from about 0.95 to 4.7 m behind the nose, its top at the type's 3.08 m; the aft one 8.1-9.5 m)
      pod(zf - 4.7, zf - 0.95, 0.16);
      pod(zf - 9.5, zf - 8.1, 0.11);
      if (near) {
        P(new THREE.PlaneGeometry(W - 1.5, 0.8).rotateX(-Math.PI / 2).translate(0, yr + 0.113, zf - 8.8), '#0a0a0b', PAL.rubber);
      }
      hatch(zf - 6.6);
    }
    if (near) {
      // roof panel joints, rain gutters along both edges, GPS puck and radio whip
      for (let z = -zf + 1.0; z < zf - (dd ? 1.8 : 0.9); z += dd ? 2.2 : 1.3) P(new THREE.BoxGeometry(W - 2 * ROOF_R[type] - 0.1, 0.006, 0.03).translate(0, yr + 0.002, z), '#7fb528', PAL.satin);
      if (!dd) for (const sx of [-1, 1]) P(new THREE.BoxGeometry(0.02, 0.014, L - 1.4).translate(sx * (xw - 0.07), yr - 0.03, -0.1), '#7fb528', PAL.satin);
      P(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 12).translate(0.3, yr + 0.015, zf - (dd ? 2.6 : 1.5)), '#f0f1f2', PAL.gloss);
      P(new THREE.CylinderGeometry(0.003, 0.005, 0.5, 5).rotateX(-0.35).translate(-0.4, yr + 0.23, zf - (dd ? 2.95 : 1.75)), '#0b0b0c', PAL.satin);
      P(new THREE.CylinderGeometry(0.02, 0.026, 0.03, 8).translate(-0.4, yr + 0.012, zf - (dd ? 2.86 : 1.66)), '#0b0b0c', PAL.satin);
    }
  }

  // ------------------------------------------------------------ running gear (seen through the arches and under the skirt)
  if (near) {
    axles.forEach((a, i) => {
      P(new THREE.CylinderGeometry(0.075, 0.075, W - 0.7, 10).rotateZ(Math.PI / 2).translate(0, WHEEL_R, a), '#121314', PAL.disc);
      if (i === axles.length - 1) P(new THREE.SphereGeometry(0.2, 12, 8).scale(1, 0.9, 1.1).translate(0.12, WHEEL_R, a), '#141516', PAL.disc);
      for (const sx of [-1, 1]) {
        // air springs and dampers at each wheel
        P(new THREE.CylinderGeometry(0.11, 0.12, 0.2, 12).translate(sx * 0.6, WHEEL_R + 0.2, a + 0.22), '#0a0a0a', PAL.rubber);
        P(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8).rotateX(0.2).translate(sx * 0.72, WHEEL_R + 0.22, a - 0.22), '#b8891c', PAL.satin);
      }
    });
    // (kept under the cabin floor: they used to stand through it)
    P(new THREE.BoxGeometry(0.1, 0.13, L - 2.2), '#0d0d0e', PAL.rubber);
    D[D.length - 1].translate(0.42, 0.3, 0);
    P(new THREE.BoxGeometry(0.1, 0.13, L - 2.2).translate(-0.42, 0.3, 0), '#0d0d0e', PAL.rubber);
    if (type === 'double') {
      P(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8).rotateX(Math.PI / 2).translate(0.1, 0.3, (axles[0] + axles[1]) / 2), '#3a3d40', PAL.disc);
      P(new RoundedBoxGeometry(0.5, 0.24, 1.2, 1, 0.06).translate(-xw + 0.42, 0.3, (axles[0] + axles[1]) / 2 + 0.2), '#1a1b1c', PAL.satin);
    }
  }

  const merge = (list: G[]) => {
    const g = mergeGeometries(list.map((q) => (q.index ? q.toNonIndexed() : q)))!;
    domeDeform(g, type);
    return g;
  };
  const glassGeo = merge(GL);
  glassGeo.computeVertexNormals();
  const out: BusExteriorGeo = { detail: merge(D), glass: glassGeo, glow: merge(GW), ledFront: domeDeform(ledFront, type), ledRear };
  cache.set(key, out);
  return out;
}

function rbxG(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h) * 0.4).translate(x, y, z);
}

/**
 * Window gasket: a rounded-rectangle ring `w` wide standing `proud` of the wall, with a reveal `deep` back
 * to the glass. Built facing the bus's side sx (+1 kerb): z along the bus, y up, about the origin.
 */
function gasket(len: number, h: number, r: number, w: number, deep: number, sx: number): G {
  const outline = (s: THREE.Shape | THREE.Path, hw: number, hh: number, rr: number) => {
    s.moveTo(-hw + rr, -hh);
    s.lineTo(hw - rr, -hh);
    s.absarc(hw - rr, -hh + rr, rr, -Math.PI / 2, 0, false);
    s.lineTo(hw, hh - rr);
    s.absarc(hw - rr, hh - rr, rr, 0, Math.PI / 2, false);
    s.lineTo(-hw + rr, hh);
    s.absarc(-hw + rr, hh - rr, rr, Math.PI / 2, Math.PI, false);
    s.lineTo(-hw, -hh + rr);
    s.absarc(-hw + rr, -hh + rr, rr, Math.PI, Math.PI * 1.5, false);
  };
  const sh = new THREE.Shape();
  outline(sh, len / 2 + w * 0.4, h / 2 + w * 0.4, r + w * 0.4);
  const hole = new THREE.Path();
  outline(hole, len / 2 - w * 0.6, h / 2 - w * 0.6, Math.max(0.005, r - w * 0.6));
  sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: deep + 0.004, bevelEnabled: false, curveSegments: 3 });
  // extruded along +z from 0: put the outer face at +0.004 and turn it to face the side
  g.translate(0, 0, -deep);
  g.rotateY((sx * Math.PI) / 2);
  return g;
}

/**
 * Bus wheel, outer face toward +x: tyre with a blocked shoulder tread, three ribs and moulded sidewall
 * bands; ten-stud steel wheel with hand holes; `rear` = the dished drive / tag wheel with the hub standing
 * out of the dish and the inner twin behind it, otherwise the front wheel with its bulged centre and nut ring.
 */
const wheelCache = new Map<string, G>();
export function busWheelGeometry(twin: boolean, lod: 0 | 1 | 2, type: BusType = 'single', dished = twin): G {
  const rear = dished;
  const key = `${twin}-${dished}-${lod}-${type}`;
  // Enviro500 (as photographed in service): grey painted steel wheels gone dull with brake dust, rust-brown
  // hubs, red loose-nut pointers. The Citaro, as photographed in this livery: the same dull grey steel on
  // the steer axle with red pointers, a brighter (polished, less dusty) dished wheel on the drive axle
  const dd = type === 'double';
  const C = dd
    ? { rim: '#6e7275', barrel: '#4a4b4b', disc: '#74777a', cone: '#63666a', hub: '#5b4a40', cap: rear ? '#4f433c' : '#6a5a50', nut: '#7d7469', stud: '#4c4641', pointer: '#cf3b25', pal: PAL.satin as number, tyre: '#191817', wall: '#1d1c1a' }
    : rear
      ? { rim: '#a4a9ad', barrel: '#6c7074', disc: '#9aa0a5', cone: '#8d9398', hub: '#6a665f', cap: '#5c5650', nut: '#8a8780', stud: '#55514c', pointer: '#cf3b25', pal: PAL.alloy as number, tyre: '#191817', wall: '#1d1c1a' }
      : { rim: '#72767a', barrel: '#4c4d4e', disc: '#787b7e', cone: '#66696d', hub: '#4b4c4d', cap: '#57585a', nut: '#7d7a74', stud: '#4c4a47', pointer: '#cf3b25', pal: PAL.satin as number, tyre: '#191817', wall: '#1d1c1a' };
  let g = wheelCache.get(key);
  if (g) return g;
  const R = WHEEL_R, w = 0.295, rimR = 0.285;
  const parts: G[] = [];
  if (lod === 2) {
    parts.push(part(new THREE.CylinderGeometry(R, R, w, 10).rotateZ(Math.PI / 2), '#141414', PAL.rubber));
    parts.push(part(new THREE.CircleGeometry(rimR, 10).rotateY(Math.PI / 2).translate(w / 2 + 0.002, 0, 0), '#9aa0a6', PAL.alloy));
    g = mergeGeometries(parts)!;
    wheelCache.set(key, g);
    return g;
  }
  const seg = lod ? 16 : 30;
  const tyre = (x0: number, plain = false) => {
    // carcass: bead, sidewall bulge, shoulder, crown with three grooves
    const h = w / 2;
    const prof: [number, number][] = [
      [rimR - 0.004, -h + 0.03], [rimR + 0.012, -h + 0.006], [rimR + 0.05, -h - 0.004], [R - 0.075, -h - 0.008], [R - 0.035, -h + 0.004], [R - 0.012, -h + 0.03],
      ...(lod || plain ? [] : ([[R - 0.004, -0.085], [R - 0.004, -0.062], [R - 0.016, -0.058], [R - 0.016, -0.046], [R - 0.002, -0.042], [R, -0.012], [R - 0.014, -0.008], [R - 0.014, 0.008], [R, 0.012], [R - 0.002, 0.042], [R - 0.016, 0.046], [R - 0.016, 0.058], [R - 0.004, 0.062], [R - 0.004, 0.085]] as [number, number][])),
      [R - 0.012, h - 0.03], [R - 0.035, h - 0.004], [R - 0.075, h + 0.008], [rimR + 0.05, h + 0.004], [rimR + 0.012, h - 0.006], [rimR - 0.004, h - 0.03],
    ];
    parts.push(part(new THREE.LatheGeometry(prof.map(([r, a]) => new THREE.Vector2(r, a)), plain ? 16 : seg).rotateZ(-Math.PI / 2).translate(x0, 0, 0), C.tyre, PAL.rubber));
    if (!lod && !plain) {
      // shoulder blocks on both edges, and two raised bands on the outer sidewall (the maker's lettering band)
      const nb = 36;
      for (let k = 0; k < nb; k++) {
        const a = (k / nb) * Math.PI * 2;
        for (const e of [1]) {
          const b = new THREE.BoxGeometry(0.04, 0.02, 0.056).translate(e * (h - 0.036), R - 0.012, 0);
          b.rotateX(a + (e > 0 ? Math.PI / nb : 0));
          parts.push(part(b.translate(x0, 0, 0), '#131313', PAL.rubber));
        }
      }
      for (const rr of [R - 0.075, R - 0.15]) parts.push(part(new THREE.TorusGeometry(rr, 0.004, 3, seg).rotateY(Math.PI / 2).translate(x0 + h + 0.006, 0, 0), C.wall, PAL.rubber));
      {
        // raised sidewall lettering between the bands: the maker's name twice round, the size and load marks
        // between (blocks of the letters' height and spacing; too small to read, as on a real tyre at this range)
        const rl = R - 0.112;
        const word = (a0: number, widths: number[], hgt: number) => {
          let a = a0;
          for (const wd of widths) {
            if (wd > 0) {
              const b = new THREE.BoxGeometry(0.004, hgt, wd * 0.8).translate(x0 + h + 0.0065, rl, 0);
              parts.push(part(b.rotateX(a + wd / rl / 2), '#232220', PAL.rubber));
            }
            a += Math.abs(wd) / rl + 0.012;
          }
        };
        for (const a0 of [0.35, Math.PI + 0.35]) word(a0, [0.03, 0.022, 0.03, 0.028, 0.012, 0.03, 0.026, 0.03, 0.022], 0.034);
        for (const a0 of [1.75, Math.PI + 1.75]) word(a0, [0.012, 0.012, 0.012, -0.01, 0.012, 0.012, -0.01, 0.014, 0.012, 0.012, 0.006, 0.012], 0.016);
      }
    }
  };
  tyre(0);
  // steel wheel: rim flange, barrel, the disc with hand holes, hub and studs
  const face = rear ? -0.07 : 0.085; // the disc sits deep in a drive wheel, proud on a steer wheel
  parts.push(part(new THREE.TorusGeometry(rimR, 0.012, 6, seg).rotateY(Math.PI / 2).translate(w / 2 - 0.012, 0, 0), C.rim, C.pal));
  const barrel = new THREE.CylinderGeometry(rimR - 0.006, rimR - 0.006, w - 0.03, seg, 1, true).rotateZ(Math.PI / 2);
  barrel.scale(1, 1, -1);
  parts.push(part(barrel, C.barrel, C.pal));
  const disc = new THREE.Shape();
  disc.absarc(0, 0, rimR - 0.008, 0, Math.PI * 2, false);
  const holes = lod ? 0 : 10;
  for (let k = 0; k < holes; k++) {
    const a = ((k + 0.5) / holes) * Math.PI * 2;
    const hp = new THREE.Path();
    for (let q = 0; q < 8; q++) {
      const t = -(q / 8) * Math.PI * 2, ex = Math.cos(t) * 0.03, ey = Math.sin(t) * 0.044;
      const px = Math.cos(a) * 0.215 + ex * Math.cos(a) - ey * Math.sin(a), py = Math.sin(a) * 0.215 + ex * Math.sin(a) + ey * Math.cos(a);
      if (q) hp.lineTo(px, py);
      else hp.moveTo(px, py);
    }
    hp.closePath();
    disc.holes.push(hp);
  }
  const dg = new THREE.ExtrudeGeometry(disc, { depth: 0.012, bevelEnabled: !lod, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: lod ? 8 : 12 }).rotateY(Math.PI / 2);
  parts.push(part(dg.translate(face, 0, 0), C.disc, C.pal));
  // the cone between the disc and the rim (a dish on drive wheels, a bulge on steer wheels)
  const cone = new THREE.CylinderGeometry(rimR - 0.006, 0.19, Math.abs(w / 2 - 0.02 - face), seg, 1, true).rotateZ(rear ? -Math.PI / 2 : Math.PI / 2);
  if (rear) cone.scale(1, 1, -1);
  if (!rear || !lod) parts.push(part(cone.translate((w / 2 - 0.02 + face) / 2, 0, 0), C.cone, C.pal));
  const hubLen = rear ? (dd ? 0.12 : 0.2) : 0.07;
  parts.push(part(new THREE.CylinderGeometry(0.1, 0.125, hubLen, lod ? 10 : 20).rotateZ(-Math.PI / 2).translate(face + 0.012 + hubLen / 2, 0, 0), C.hub, C.pal));
  parts.push(part(new THREE.SphereGeometry(0.1, lod ? 8 : 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2).scale(0.45, 1, 1).translate(face + 0.012 + hubLen, 0, 0), C.cap, C.pal));
  if (!lod) {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const cy = Math.cos(a) * 0.155, cz = Math.sin(a) * 0.155;
      parts.push(part(new THREE.CylinderGeometry(0.017, 0.017, 0.03, 6).rotateZ(Math.PI / 2).translate(face + 0.028, cy, cz), C.nut, PAL.satin));
      parts.push(part(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 6).rotateZ(Math.PI / 2).translate(face + 0.032, cy, cz), C.stud, PAL.satin));
      // loose-nut indicators (yellow pointers) on the steer wheels
      if (!rear || dd) parts.push(part(new THREE.ConeGeometry(0.012, 0.035, 4).rotateX(a - Math.PI / 2 + 0.4).translate(face + 0.02, cy * 1.14, cz * 1.14), C.pointer, PAL.satin));
    }
    // valve stem
    parts.push(part(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 5).rotateZ(Math.PI / 2 + 0.5).translate(face + 0.03, 0.25, 0.02), '#b9bec3', PAL.chrome));
    // brake drum behind the disc
    parts.push(part(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 14).rotateZ(Math.PI / 2).translate(face - 0.075, 0, 0), '#3a3d40', PAL.disc));
  }
  if (twin && lod < 2) {
    // the inner twin: its tyre shows in the gap
    tyre(-w - 0.03, true);
  }
  parts.push(part(new THREE.CircleGeometry(rimR, lod ? 10 : 16).rotateY(-Math.PI / 2).translate(twin ? -w * 1.5 - 0.03 : -w / 2 + 0.01, 0, 0), '#0c0c0c', PAL.rubber));
  g = mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)))!;
  wheelCache.set(key, g);
  return g;
}
