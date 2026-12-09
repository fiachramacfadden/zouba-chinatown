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
import { BOT, BULGE, BUS_DIMS, CORNER, FLOOR, LAYOUT, LIME, ROOF_R, WHEEL_R, archSpans, domeDeform, windowPanes, type BusType } from './busSpec';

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
export function endArcLen(W: number) {
  return W - 2 * CORNER + Math.PI * CORNER;
}

/**
 * A point on the body's plan outline at one end: `c` is the distance along the skin from the centre line
 * (metres, + toward the bus's left at the front; the same axis the end artwork is drawn on).
 */
export function endPoint(type: BusType, front: boolean, c: number, out: { x: number; z: number; nx: number; nz: number }) {
  const { L, W } = BUS_DIMS[type];
  const R = CORNER, hx = W / 2 - R;
  const a = Math.abs(c), s = c < 0 ? -1 : 1;
  if (a <= hx) {
    const b = front ? BULGE * (1 - (c / hx) ** 2) : 0;
    const slope = front ? (-2 * BULGE * c) / (hx * hx) : 0;
    const nl = Math.hypot(slope, 1);
    out.x = c;
    out.z = L / 2 + b;
    out.nx = -slope / nl;
    out.nz = 1 / nl;
  } else {
    const th = Math.min(Math.PI / 2, (a - hx) / R);
    out.x = s * (hx + R * Math.sin(th));
    out.z = L / 2 - R + R * Math.cos(th);
    out.nx = s * Math.sin(th);
    out.nz = Math.cos(th);
  }
  if (!front) {
    out.x = -out.x;
    out.z = -out.z;
    out.nx = -out.nx;
    out.nz = -out.nz;
  }
  return out;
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
  const rearNo = type === 'single' ? H - 0.3 : 2.58; // top of the rear number box
  return {
    w,
    // front lamp pods: c range (mirrored), y range, lamp centres
    pod: { c0: w / 2 - 0.62, c1: w / 2 - 0.06, y0: 0.66, y1: 0.9, lamps: [w / 2 - 0.2, w / 2 - 0.35, w / 2 - 0.5], lampY: 0.78 },
    led: { c0: -w / 2 + 0.14, c1: w / 2 - 0.14, y0: lay.led[0], y1: lay.led[1] },
    tail: { c0: w / 2 - 0.2, c1: w / 2 - 0.04, y0: 0.63, y1: 1.25, lampY: [1.16, 1.02, 0.88, 0.74] },
    rearNo: { c0: -0.36, c1: 0.36, y0: rearNo - 0.28, y1: rearNo },
  };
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
  const glassPart = (g: G) => {
    const o = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(o.attributes)) if (k !== 'position') o.deleteAttribute(k);
    GL.push(o);
  };
  const frontZ = (x: number) => endPoint(type, true, x, _e).z;

  // ------------------------------------------------------------ front
  for (const s of [-1, 1]) {
    const { c0, c1, y0, y1, lamps, lampY } = E.pod;
    const a = s * c0, b = s * c1, lo = Math.min(a, b), hi = Math.max(a, b);
    // the tray behind the opening: top return, back wall, bottom return, in gloss black
    P(wrap(type, true, [[0.004, y1 - 0.012], [-0.07, y1 - 0.02], [-0.07, y0 + 0.02], [0.004, y0 + 0.012]], lo + 0.012, hi - 0.012), '#08090a', PAL.gloss);
    // moulded surround standing a little proud of the paint
    if (near) {
      P(wrap(type, true, [[0.0, y1 + 0.012], [0.008, y1 + 0.006], [0.008, y1 - 0.016], [0.0, y1 - 0.014]], lo - 0.004, hi + 0.004), BLACK, PAL.gloss);
      P(wrap(type, true, [[0.0, y0 + 0.014], [0.008, y0 + 0.016], [0.008, y0 - 0.006], [0.0, y0 - 0.012]], lo - 0.004, hi + 0.004), BLACK, PAL.gloss);
    }
    lamps.forEach((lc, i) => {
      // main beam, dipped beam (a projector), then the indicator outboard
      const lensCol = i === 0 ? '#e9a13a' : '#dfe9f2';
      for (const g of roundLamp(0.058, 0.05, lensCol, lod)) D.push(onEnd(type, true, g, s * lc, lampY, -0.012));
    });
    // daytime running strip under the lamps, and its dark carrier
    const dr = wrap(type, true, [[-0.02, y0 + 0.045], [-0.02, y0 + 0.03]], lo + 0.06, hi - 0.06);
    glow(dr, '#f4f8ff');
    // clear cover over the unit
    glassPart(wrap(type, true, [[0.003, y1 - 0.014], [0.003, y0 + 0.014]], lo + 0.014, hi - 0.014));
  }
  // bumper: a moulded bar wrapping both corners, with a lower lip; number plate carrier and tow-eye cover
  {
    const S2 = endArcLen(W) / 2 - 0.01;
    P(wrap(type, true, [[0, 0.5], [0.028, 0.492], [0.044, 0.46], [0.046, 0.37], [0.034, 0.335], [0.012, 0.322], [0, 0.322]], -S2, S2), '#1b1e21', PAL.satin);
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
  if (near) {
    const half = E.w / 2 - 0.1;
    for (const [y0, y1] of lay.screens) {
      P(wrap(type, true, [[0.0, y1 - 0.045], [0.007, y1 - 0.052], [0.007, y1 - 0.066], [-0.02, y1 - 0.07]], -half, half), RUBBER, PAL.rubber);
      P(wrap(type, true, [[-0.02, y0 + 0.07], [0.007, y0 + 0.066], [0.007, y0 + 0.052], [0.0, y0 + 0.045]], -half, half), RUBBER, PAL.rubber);
      for (const s of [-1, 1]) P(wrap(type, true, [[0.007, y1 - 0.06], [0.007, y0 + 0.06]], s * half - 0.01, s * half + 0.01, 1), RUBBER, PAL.rubber);
    }
  }
  // wipers: blades parked along the foot of the screen, each on a pantograph arm from a spindle under it
  {
    const wy = lay.screens[0][0] + 0.085;
    for (const [x0, piv] of [[-0.98, -0.2], [0.06, 0.85]] as const) {
      const len = 0.92, n = near ? 5 : 2;
      for (let i = 0; i < n; i++) {
        const xa = x0 + (len * i) / n, xb = x0 + (len * (i + 1)) / n, xm = (xa + xb) / 2;
        const za = frontZ(xa), zb = frontZ(xb), zm = (za + zb) / 2, yaw = Math.atan2(za - zb, xb - xa);
        P(new THREE.BoxGeometry((xb - xa) * 1.02, 0.014, 0.01).rotateY(yaw).translate(xm, wy, zm + 0.012), RUBBER, PAL.rubber);
        if (near) P(new THREE.BoxGeometry((xb - xa) * 1.02, 0.008, 0.016).rotateY(yaw).translate(xm, wy + 0.011, zm + 0.02), '#15171a', PAL.satin);
      }
      // arm: spindle on the scuttle, two parallel rods up to the blade's middle
      const bxm = x0 + len / 2, sy = wy - 0.13;
      P(new THREE.CylinderGeometry(0.02, 0.024, 0.03, 10).rotateX(Math.PI / 2).translate(piv, sy, frontZ(piv) + 0.018), '#15171a', PAL.satin);
      for (const off of near ? [-0.014, 0.014] : [0]) {
        const ax = piv + off, ay = sy, bxx = bxm + off, by = wy + 0.012;
        const dx = bxx - ax, dy = by - ay, l = Math.hypot(dx, dy);
        P(new THREE.BoxGeometry(l, 0.008, 0.008).rotateZ(Math.atan2(dy, dx)).translate((ax + bxx) / 2, (ay + by) / 2, (frontZ(piv) + frontZ(bxm)) / 2 + 0.034), '#15171a', PAL.satin);
      }
      if (near) P(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8).rotateX(Math.PI / 2).translate(piv + 0.12, sy + 0.03, frontZ(piv + 0.12) + 0.006), '#101113', PAL.satin);
    }
  }
  // mirrors: tubular arms from the front corners, a housing with a main glass and a wide-angle glass under it
  {
    const mY = type === 'single' ? H - 0.3 : 2.45;
    for (const sx of [-1, 1]) {
      const hx = sx * (xw + 0.21), hz = zf + 0.46;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * (xw - 0.08), mY, zf - 0.08),
        new THREE.Vector3(sx * (xw + 0.12), mY + 0.02, zf + 0.2),
        new THREE.Vector3(sx * (xw + 0.2), mY - 0.1, zf + 0.42),
        new THREE.Vector3(hx, mY - 0.3, hz),
      ]);
      P(new THREE.TubeGeometry(curve, near ? 16 : 6, 0.022, near ? 8 : 5), '#141618', PAL.satin);
      P(new THREE.CylinderGeometry(0.04, 0.045, 0.03, 10).rotateX(Math.PI / 2).translate(sx * (xw - 0.07), mY, zf - 0.06), '#141618', PAL.satin);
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
      P(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6).rotateZ(Math.PI / 2 - 0.5).translate(xw + 0.07, mY - 0.02, zf - 0.02), '#141618', PAL.satin);
      P(new THREE.SphereGeometry(0.075, 12, 8).scale(1, 0.75, 0.6).translate(xw + 0.19, mY - 0.1, zf - 0.02), '#141618', PAL.gloss);
    }
  }
  // the destination board: a matrix panel set back behind the top of the screen glass (its own lit material)
  const ledFront = wrap(type, true, [[-0.035, E.led.y1 - 0.015], [-0.035, E.led.y0 + 0.015]], E.led.c0 + 0.015, E.led.c1 - 0.015, 12);
  P(wrap(type, true, [[0.0, E.led.y1 - 0.004], [-0.036, E.led.y1 - 0.014]], E.led.c0, E.led.c1, 8), '#050505', PAL.rubber);
  P(wrap(type, true, [[-0.036, E.led.y0 + 0.014], [0.0, E.led.y0 + 0.004]], E.led.c0, E.led.c1, 8), '#050505', PAL.rubber);
  glassPart(wrap(type, true, [[-0.004, E.led.y1], [-0.004, E.led.y0]], E.led.c0, E.led.c1, 10));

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
    if (near) {
      // reflector under the cluster and a top marker lamp at the roof corner
      D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.11, 0.04, 0.008), '#a8121a', PAL.lens), mid, y0 - 0.06, 0.004));
      D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.08, 0.03, 0.012), '#b3141c', PAL.lens), s * (E.w / 2 - 0.2), H - 0.14, 0.005));
    }
  }
  {
    const S2 = endArcLen(W) / 2 - 0.01;
    P(wrap(type, false, [[0, 0.52], [0.026, 0.512], [0.04, 0.48], [0.042, 0.38], [0.03, 0.345], [0.01, 0.332], [0, 0.332]], -S2, S2), '#1b1e21', PAL.satin);
    // rear number box behind its opening
    P(wrap(type, false, [[0.0, E.rearNo.y1 - 0.004], [-0.03, E.rearNo.y1 - 0.012]], E.rearNo.c0, E.rearNo.c1, 4), '#050505', PAL.rubber);
    P(wrap(type, false, [[-0.03, E.rearNo.y0 + 0.012], [0.0, E.rearNo.y0 + 0.004]], E.rearNo.c0, E.rearNo.c1, 4), '#050505', PAL.rubber);
    glassPart(wrap(type, false, [[-0.004, E.rearNo.y1], [-0.004, E.rearNo.y0]], E.rearNo.c0, E.rearNo.c1, 4));
    if (near) {
      // plate carrier
      const py = 0.62, ph = 0.082, pw = 0.29;
      P(wrap(type, false, [[0, py + ph + 0.012], [0.007, py + ph + 0.008], [0.007, py + ph - 0.004], [0, py + ph - 0.004]], -pw, pw, 2), TRIM);
      P(wrap(type, false, [[0, py - ph + 0.004], [0.007, py - ph + 0.004], [0.007, py - ph - 0.008], [0, py - ph - 0.012]], -pw, pw, 2), TRIM);
      for (const s of [-1, 1]) P(wrap(type, false, [[0.007, py + ph + 0.008], [0.007, py - ph - 0.008]], s * pw - 0.006, s * pw + 0.006, 1), TRIM);
      // plate lamps over it
      for (const s of [-1, 1]) D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.06, 0.018, 0.02), '#e9edf0', PAL.lens), s * 0.12, py + ph + 0.022, 0.006));
      // high-level stop lamp
      const hy = type === 'double' ? 2.69 : H - 0.74;
      D.push(onEnd(type, false, part(new THREE.BoxGeometry(0.5, 0.03, 0.014), '#a8121a', PAL.lens), 0, hy, 0.006));
    }
    if (type === 'double') {
      // engine bay: louvred panels either side of the registration, the hinged engine door's shut lines
      for (const s of [-1, 1]) {
        const a = s * 0.4, b = s * 0.94, lo = Math.min(a, b), hi = Math.max(a, b);
        P(wrap(type, false, [[0.002, 1.2], [0.002, 0.78]], lo, hi, 2), '#060607', PAL.rubber);
        if (near) for (let y = 0.8; y < 1.18; y += 0.045) P(wrap(type, false, [[0.004, y + 0.036], [0.02, y + 0.012], [0.004, y + 0.004]], lo + 0.012, hi - 0.012, 2), '#17191c', PAL.satin);
        P(wrap(type, false, [[0.0, 1.215], [0.012, 1.21], [0.012, 1.195], [0.0, 1.19]], lo - 0.012, hi + 0.012, 2), TRIM);
        P(wrap(type, false, [[0.0, 0.79], [0.012, 0.785], [0.012, 0.77], [0.0, 0.765]], lo - 0.012, hi + 0.012, 2), TRIM);
      }
      if (near) {
        P(wrap(type, false, [[0.0015, 1.34], [0.0015, 1.33]], -1.0, 1.0, 6), '#050506', PAL.rubber);
        for (const s of [-1, 1]) P(wrap(type, false, [[0.0015, 1.335], [0.0015, 0.53]], s * 1.0 - 0.004, s * 1.0 + 0.004, 1), '#050506', PAL.rubber);
        for (const s of [-1, 1]) D.push(onEnd(type, false, part(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 10).rotateX(Math.PI / 2), '#0b0b0c', PAL.gloss), s * 0.3, 1.28, 0.004));
      }
      // exhaust tailpipe under the offside corner
      P(new THREE.CylinderGeometry(0.042, 0.042, 0.3, 12, 1, true).rotateX(Math.PI / 2 - 0.25).translate(-xw + 0.5, 0.27, -zf + 0.1), '#7d8389', PAL.disc);
      P(new THREE.CylinderGeometry(0.036, 0.036, 0.29, 10, 1, true).rotateX(Math.PI / 2 - 0.25).scale(-1, 1, 1).translate(-xw + 0.5, 0.27, -zf + 0.1), '#0a0a0a', PAL.rubber);
    } else if (near) {
      // electric: a plain service door with a small vent
      P(wrap(type, false, [[0.0015, 1.52], [0.0015, 1.51]], -1.0, 1.0, 6), '#050506', PAL.rubber);
      for (const s of [-1, 1]) P(wrap(type, false, [[0.0015, 1.515], [0.0015, 0.53]], s * 1.0 - 0.004, s * 1.0 + 0.004, 1), '#050506', PAL.rubber);
      for (let y = 0.8; y < 0.98; y += 0.04) P(wrap(type, false, [[0.003, y + 0.03], [0.014, y + 0.01], [0.003, y + 0.004]], 0.45, 0.9, 2), '#17191c', PAL.satin);
    }
  }
  const ledRear = wrap(type, false, [[-0.03, E.rearNo.y1 - 0.012], [-0.03, E.rearNo.y0 + 0.012]], E.rearNo.c0 + 0.01, E.rearNo.c1 - 0.01, 3);

  // ------------------------------------------------------------ sides
  const spans = archSpans(type);
  /** Free runs along z at height y on one side (doors on the kerb side and the wheel arches cut them). */
  const runs = (kerb: boolean, y: number, z0 = -zf + CORNER, z1 = zf - CORNER) => {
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
    for (const [a, b] of runs(kerb, 1.13)) P(rbxG(0.016, 0.034, b - a, X + sx * 0.006, 1.13, (a + b) / 2), '#1a1c1e', PAL.satin);
    for (const [a, b] of runs(kerb, BOT + 0.03)) P(new THREE.BoxGeometry(0.014, 0.06, b - a).translate(X + sx * 0.005, BOT + 0.03, (a + b) / 2), '#101113', PAL.satin);
    if (near) {
      // skirt flaps: shut lines every bay, a pair of quarter-turn latches on each flap
      for (const [a, b] of runs(kerb, 0.7)) {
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
      for (const z of [zf - 1.6, 0.6, -zf + 2.6, -zf + 0.7]) {
        if (runs(kerb, 0.62).some(([a, b]) => z > a + 0.1 && z < b - 0.1)) {
          P(new THREE.BoxGeometry(0.008, 0.05, 0.12).translate(X + sx * 0.003, 0.64, z), '#0b0b0c', PAL.gloss);
          P(new THREE.SphereGeometry(0.045, 10, 6).scale(0.22, 0.42, 1).translate(X + sx * 0.007, 0.64, z), AMBER, PAL.lens);
        }
      }
      P(new THREE.SphereGeometry(0.05, 10, 6).scale(0.25, 0.6, 1).translate(X + sx * 0.005, 1.0, zf - 0.48), AMBER, PAL.lens);
      // window gaskets with the reveal back to the glass
      for (const p of windowPanes(type, kerb)) {
        const [by0, by1] = lay.bands[p.band];
        const z0 = zf - p.o1, z1 = zf - p.o0, y0 = by0 + 0.08, y1 = by1 - 0.08;
        D.push(part(gasket(z1 - z0, y1 - y0, 0.05, 0.016, 0.024, sx).translate(X + sx * 0.004, (y0 + y1) / 2, (z0 + z1) / 2), RUBBER, PAL.rubber));
      }
    }
    if (kerb) {
      lay.doors.forEach(([d0, d1], di) => {
        const z0 = zf - d1, z1 = zf - d0;
        // header over the doorway (the door gear's cover), sill plate with a yellow nosing
        P(rbxG(0.03, 0.07, z1 - z0 + 0.16, X + 0.012, lay.doorTop + 0.085, (z0 + z1) / 2), '#141517', PAL.satin);
        P(new THREE.BoxGeometry(0.06, 0.02, z1 - z0).translate(X - 0.03, FLOOR - 0.012, (z0 + z1) / 2), '#e3b81f', PAL.satin);
        if (near) {
          // emergency door cock behind a red ring, and the door-open button for wheelchair users at the exit
          const ez = z0 - 0.2;
          P(new THREE.TorusGeometry(0.038, 0.007, 6, 16).rotateY(Math.PI / 2).translate(X + 0.004, 1.02, ez), RED, PAL.gloss);
          P(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 14).rotateZ(Math.PI / 2).translate(X + 0.003, 1.02, ez), '#d8dadb', PAL.chrome);
          if (di === 1) {
            P(new RoundedBoxGeometry(0.014, 0.1, 0.1, 1, 0.005).translate(X + 0.006, 1.0, z1 + 0.42), '#1f5fb4', PAL.gloss);
            P(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 12).rotateZ(Math.PI / 2).translate(X + 0.014, 1.0, z1 + 0.42), '#e9c81d', PAL.gloss);
          }
        }
      });
    } else if (near) {
      // offside: fuel and AdBlue fillers behind a flap between the axles (diesel), charge-port door (electric)
      const fz = (axles[0] + axles[1]) / 2 + 0.3;
      P(gasket(0.3, 0.26, 0.02, 0.006, 0.002, sx).translate(X + sx * 0.002, 0.82, fz), '#040405', PAL.rubber);
      P(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 8).rotateZ(Math.PI / 2).translate(X + sx * 0.003, 0.82, fz - 0.11), '#0b0b0c', PAL.gloss);
      // the driver's signalling window catch and the cab door handle recess
      P(new RoundedBoxGeometry(0.012, 0.03, 0.11, 1, 0.005).translate(X + sx * 0.006, 1.02, zf - 1.5), '#0b0b0c', PAL.gloss);
    }
  }

  // ------------------------------------------------------------ roof
  {
    const yr = H;
    const louvres = (cx: number, cz: number, len: number, sx: number, y: number) => {
      for (let k = 0; k < 7; k++) P(new THREE.BoxGeometry(0.012, 0.014, len).rotateZ(sx * 0.5).translate(cx, y - 0.05 + k * 0.022, cz), '#111214', PAL.satin);
    };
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
      // air-conditioning pod at the rear with two condenser fans and intake louvres along its flanks
      P(new RoundedBoxGeometry(W - 0.72, 0.2, 2.7, near ? 3 : 1, 0.07).translate(0, yr + 0.085, -3.0), LIME, PAL.gloss);
      fan(0, yr + 0.185, -2.45, 0.34);
      fan(0, yr + 0.185, -3.55, 0.34);
      if (near) for (const sx of [-1, 1]) for (const cz of [-2.45, -3.55]) louvres(sx * (W / 2 - 0.37), cz, 0.8, sx, yr + 0.1);
      hatch(2.7);
      hatch(-0.3);
    } else {
      // electric: battery packs forward under a long cover, the air-conditioning and its fans aft
      P(new RoundedBoxGeometry(W - 0.5, 0.26, 4.2, near ? 3 : 1, 0.08).translate(0, yr + 0.12, 2.6), LIME, PAL.gloss);
      P(new RoundedBoxGeometry(W - 0.6, 0.22, 3.0, near ? 3 : 1, 0.08).translate(0, yr + 0.1, -2.6), '#d9dcde', PAL.satin);
      fan(0, yr + 0.21, -2.0, 0.36);
      fan(0, yr + 0.21, -3.2, 0.36);
      if (near) {
        for (const sx of [-1, 1]) {
          for (const cz of [-2.0, -3.2]) louvres(sx * (W / 2 - 0.31), cz, 0.9, sx, yr + 0.12);
          for (const cz of [1.2, 2.6, 4.0]) louvres(sx * (W / 2 - 0.26), cz, 0.7, sx, yr + 0.14);
        }
        // lid seams across the battery cover, lifting eyes, the orange HV conduit between the pods
        for (const z of [1.55, 2.6, 3.65]) P(new THREE.BoxGeometry(W - 0.62, 0.004, 0.008).translate(0, yr + 0.251, z), '#3d5a12', PAL.rubber);
        for (const sx of [-1, 1]) for (const z of [0.8, 4.4]) P(new THREE.TorusGeometry(0.03, 0.007, 5, 10).rotateY(Math.PI / 2).translate(sx * 0.7, yr + 0.27, z), ALU, PAL.chrome);
        P(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 8).rotateX(Math.PI / 2).translate(0.5, yr + 0.035, -0.25), '#e86f1a', PAL.satin);
      }
      hatch(-0.25 - 0.55);
    }
    if (near) {
      // roof panel joints, rain gutters along both edges, GPS puck and radio whip
      for (let z = -zf + 1.0; z < zf - 0.9; z += 1.3) P(new THREE.BoxGeometry(W - 2 * ROOF_R - 0.1, 0.006, 0.03).translate(0, yr + 0.002, z), '#7fb528', PAL.satin);
      for (const sx of [-1, 1]) P(new THREE.BoxGeometry(0.02, 0.014, L - 1.4).translate(sx * (xw - 0.07), yr - 0.03, -0.1), '#7fb528', PAL.satin);
      P(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 12).translate(0.3, yr + 0.015, zf - 1.5), '#f0f1f2', PAL.gloss);
      P(new THREE.CylinderGeometry(0.003, 0.005, 0.5, 5).rotateX(-0.35).translate(-0.4, yr + 0.23, zf - 1.75), '#0b0b0c', PAL.satin);
      P(new THREE.CylinderGeometry(0.02, 0.026, 0.03, 8).translate(-0.4, yr + 0.012, zf - 1.66), '#0b0b0c', PAL.satin);
    }
  }

  // ------------------------------------------------------------ running gear (seen through the arches and under the skirt)
  if (near) {
    axles.forEach((a, i) => {
      P(new THREE.CylinderGeometry(0.075, 0.075, W - 0.7, 10).rotateZ(Math.PI / 2).translate(0, WHEEL_R, a), '#121314', PAL.disc);
      if (i === 1) P(new THREE.SphereGeometry(0.2, 12, 8).scale(1, 0.9, 1.1).translate(0.12, WHEEL_R, a), '#141516', PAL.disc);
      for (const sx of [-1, 1]) {
        // air springs and dampers at each wheel
        P(new THREE.CylinderGeometry(0.11, 0.12, 0.2, 12).translate(sx * 0.6, WHEEL_R + 0.2, a + 0.22), '#0a0a0a', PAL.rubber);
        P(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8).rotateX(0.2).translate(sx * 0.72, WHEEL_R + 0.22, a - 0.22), '#b8891c', PAL.satin);
      }
    });
    P(new THREE.BoxGeometry(0.1, 0.16, L - 2.2), '#0d0d0e', PAL.rubber);
    D[D.length - 1].translate(0.42, 0.34, 0);
    P(new THREE.BoxGeometry(0.1, 0.16, L - 2.2).translate(-0.42, 0.34, 0), '#0d0d0e', PAL.rubber);
    if (type === 'double') {
      P(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8).rotateX(Math.PI / 2).translate(0.1, 0.4, (axles[0] + axles[1]) / 2), '#3a3d40', PAL.disc);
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
export function busWheelGeometry(rear: boolean, lod: 0 | 1 | 2): G {
  const key = `${rear}-${lod}`;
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
    parts.push(part(new THREE.LatheGeometry(prof.map(([r, a]) => new THREE.Vector2(r, a)), plain ? 16 : seg).rotateZ(-Math.PI / 2).translate(x0, 0, 0), '#161616', PAL.rubber));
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
      for (const rr of [R - 0.09, R - 0.13]) parts.push(part(new THREE.TorusGeometry(rr, 0.004, 3, seg).rotateY(Math.PI / 2).translate(x0 + h + 0.006, 0, 0), '#1c1c1c', PAL.rubber));
    }
  };
  tyre(0);
  // steel wheel: rim flange, barrel, the disc with hand holes, hub and studs
  const face = rear ? -0.07 : 0.085; // the disc sits deep in a drive wheel, proud on a steer wheel
  parts.push(part(new THREE.TorusGeometry(rimR, 0.012, 6, seg).rotateY(Math.PI / 2).translate(w / 2 - 0.012, 0, 0), '#c5cacf', PAL.alloy));
  const barrel = new THREE.CylinderGeometry(rimR - 0.006, rimR - 0.006, w - 0.03, seg, 1, true).rotateZ(Math.PI / 2);
  barrel.scale(1, 1, -1);
  parts.push(part(barrel, '#8f959b', PAL.alloy));
  const disc = new THREE.Shape();
  disc.absarc(0, 0, rimR - 0.008, 0, Math.PI * 2, false);
  const holes = lod ? 0 : 10;
  for (let k = 0; k < holes; k++) {
    const a = ((k + 0.5) / holes) * Math.PI * 2;
    const hp = new THREE.Path();
    for (let q = 0; q < 8; q++) {
      const t = -(q / 8) * Math.PI * 2, ex = Math.cos(t) * 0.026, ey = Math.sin(t) * 0.036;
      const px = Math.cos(a) * 0.215 + ex * Math.cos(a) - ey * Math.sin(a), py = Math.sin(a) * 0.215 + ex * Math.sin(a) + ey * Math.cos(a);
      if (q) hp.lineTo(px, py);
      else hp.moveTo(px, py);
    }
    hp.closePath();
    disc.holes.push(hp);
  }
  const dg = new THREE.ExtrudeGeometry(disc, { depth: 0.012, bevelEnabled: !lod, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: lod ? 8 : 12 }).rotateY(Math.PI / 2);
  parts.push(part(dg.translate(face, 0, 0), '#b4bac0', PAL.alloy));
  // the cone between the disc and the rim (a dish on drive wheels, a bulge on steer wheels)
  const cone = new THREE.CylinderGeometry(rimR - 0.006, 0.19, Math.abs(w / 2 - 0.02 - face), seg, 1, true).rotateZ(rear ? -Math.PI / 2 : Math.PI / 2);
  if (rear) cone.scale(1, 1, -1);
  if (!rear || !lod) parts.push(part(cone.translate((w / 2 - 0.02 + face) / 2, 0, 0), '#a9afb5', PAL.alloy));
  const hubLen = rear ? 0.2 : 0.07;
  parts.push(part(new THREE.CylinderGeometry(0.1, 0.125, hubLen, lod ? 10 : 20).rotateZ(-Math.PI / 2).translate(face + 0.012 + hubLen / 2, 0, 0), '#8a9097', PAL.alloy));
  parts.push(part(new THREE.SphereGeometry(0.1, lod ? 8 : 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2).scale(0.45, 1, 1).translate(face + 0.012 + hubLen, 0, 0), rear ? '#6c7278' : '#c9ced3', PAL.alloy));
  if (!lod) {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const cy = Math.cos(a) * 0.155, cz = Math.sin(a) * 0.155;
      parts.push(part(new THREE.CylinderGeometry(0.017, 0.017, 0.03, 6).rotateZ(Math.PI / 2).translate(face + 0.028, cy, cz), '#d7dbde', PAL.chrome));
      parts.push(part(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 6).rotateZ(Math.PI / 2).translate(face + 0.032, cy, cz), '#6d7379', PAL.chrome));
      // loose-nut indicators (yellow pointers) on the steer wheels
      if (!rear) parts.push(part(new THREE.ConeGeometry(0.012, 0.035, 4).rotateX(a - Math.PI / 2 + 0.4).translate(face + 0.02, cy * 1.14, cz * 1.14), '#e5c21a', PAL.satin));
    }
    // valve stem
    parts.push(part(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 5).rotateZ(Math.PI / 2 + 0.5).translate(face + 0.03, 0.25, 0.02), '#b9bec3', PAL.chrome));
    // brake drum behind the disc
    parts.push(part(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 14).rotateZ(Math.PI / 2).translate(face - 0.075, 0, 0), '#3a3d40', PAL.disc));
  }
  if (rear && lod < 2) {
    // the inner twin: its tyre shows in the gap
    tyre(-w - 0.03, true);
  }
  parts.push(part(new THREE.CircleGeometry(rimR, lod ? 10 : 16).rotateY(-Math.PI / 2).translate(rear ? -w * 1.5 - 0.03 : -w / 2 + 0.01, 0, 0), '#0c0c0c', PAL.rubber));
  g = mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)))!;
  wheelCache.set(key, g);
  return g;
}
