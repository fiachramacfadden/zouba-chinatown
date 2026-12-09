import * as THREE from 'three';
import { hexBolt, Mesher, rbox, roundSection, RT, sweepYZ, T, barSection, type Rect } from '../objects/kit';
import { letterOutlines } from './outline';
import { SWATCH } from './paint';
import type { SignSpec } from './spec';

/**
 * Geometry of the shop signs, one parametric builder per sign type (docs/signs/REFS.md).
 *
 * Local frame of every sign: the wall is the plane z = 0, the sign stands off it towards +z (the
 * street), x runs to the reader's right, y up, origin at the centre of the sign's face area.
 * Each builder returns three levels of detail; a level is two geometries:
 *   face  the painted face(s), mapped to the sign's own face texture (v = 0 at the top edge)
 *   hw    frames, boards, brackets, hooks, fixings, conduits, mapped to the shared `signkit` atlas
 * Triangle counts per type are measured by the workshop and listed in docs/signs/REFS.md.
 */
export const KIT = {
  lacq: [0, 0, 1024, 120],
  alu: [0, 124, 1024, 100],
  iron: [0, 228, 600, 90],
  galv: [604, 228, 420, 90],
  timber: [0, 322, 512, 180],
  box: [516, 322, 508, 180],
  bolt: [0, 506, 64, 64],
  plate: [68, 506, 120, 90],
  ring: [192, 506, 200, 48],
  conduit: [396, 506, 300, 40],
  tube: [700, 506, 300, 40],
  shade: [0, 600, 300, 120],
  rope: [304, 600, 300, 40],
  eyelet: [608, 600, 64, 64],
  plaster: [680, 600, 340, 120],
  brass: [0, 724, 512, 100],
  black: [516, 724, 508, 100],
} satisfies Record<string, Rect>;

export type Q = 0 | 1 | 2;
export interface SignGeo {
  face: THREE.BufferGeometry | null;
  hw: THREE.BufferGeometry | null;
  /** lamp tubes and bulbs: a plain emissive material (materials.ts lampMaterial) */
  lamp: THREE.BufferGeometry | null;
}
export interface BuiltSign {
  spec: SignSpec;
  /** size of the painted face, metres (what paintFace is asked for) */
  faceW: number;
  faceH: number;
  /** how far the sign stands out from the wall */
  depth: number;
  /** geometry of a level of detail (0 close-up, 1 street distance, 2 far), built on first use and kept */
  lod(q: Q): SignGeo;
  /** drops the near levels' geometry (it is rebuilt if the sign comes near again) */
  free(): void;
}

const lazy = (build: (q: Q) => SignGeo) => {
  const c: (SignGeo | undefined)[] = [];
  return {
    lod: (q: Q) => (c[q] ??= build(q)),
    free: () => { for (const q of [0, 1]) { const g = c[q]; g?.face?.dispose(); g?.hw?.dispose(); g?.lamp?.dispose(); c[q] = undefined; } },
  };
};
const FACE: Rect = [0, 0, 1, 1 - SWATCH];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** face mesher: rects are fractions of the face texture; build() flips v so 0 is the top row */
class FaceMesher extends Mesher {
  constructor() { super(1); }
  finish(): THREE.BufferGeometry | null {
    if (!this.vertexCount) return null;
    for (let i = 1; i < this.uv.length; i += 2) this.uv[i] = 1 - this.uv[i];
    return this.build();
  }
}
const done = (m: Mesher) => (m.vertexCount ? m.build() : null);

/** a flat face w x h centred at (cx, cy, z), facing +z (or -z when back) */
function facePlane(f: FaceMesher, w: number, h: number, cx: number, cy: number, z: number, back = false, rect: Rect = FACE) {
  const s = back ? -1 : 1;
  f.quad(V(cx - (s * w) / 2, cy - h / 2, z), V(cx + (s * w) / 2, cy - h / 2, z), V(cx + (s * w) / 2, cy + h / 2, z), V(cx - (s * w) / 2, cy + h / 2, z), rect);
}

/**
 * A frame of four mitred bars round an opening w x h centred on the origin in the plane z = z0.
 * prof: the bar's section from the opening outwards, [distance out, height above z0]; the rect's
 * width runs along each bar and its height across the section.
 */
function mitredFrame(m: Mesher, w: number, h: number, prof: readonly (readonly [number, number])[], rect: Rect, z0 = 0, sub = 1) {
  const n = prof.length - 1;
  let len = 0;
  const cum = [0];
  for (let i = 1; i <= n; i++) cum.push((len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1])));
  const at = (v: number) => {
    const x = Math.min(n - 1e-9, Math.max(0, v) * n), i = Math.floor(x), t = x - i;
    return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t];
  };
  // sides: top, right, bottom, left; (ax, ay) inner start corner, (dx, dy) along, (ox, oy) outward
  const sides: [number, number, number, number, number, number, number][] = [
    [-w / 2, h / 2, 1, 0, 0, 1, w], [w / 2, h / 2, 0, -1, 1, 0, h], [w / 2, -h / 2, -1, 0, 0, -1, w], [-w / 2, -h / 2, 0, 1, -1, 0, h],
  ];
  sides.forEach(([ax, ay, dx, dy, ox, oy, L], k) => {
    const r: Rect = [rect[0] + (k % 2 ? rect[2] * 0.5 : 0), rect[1], rect[2] * 0.5, rect[3]];
    m.grid(sub, n, (u, v, out) => {
      const [o, z] = at(v);
      const t = -o + u * (L + 2 * o); // the mitre: the bar grows by its own width at each end
      out.set(ax + dx * t + ox * o, ay + dy * t + oy * o, z0 + z);
    }, r, L, len, {});
  });
}

/** the far level's box: front and four sides, no back, no rounding (10 triangles), centred like rbox */
function farBox(m: Mesher, w: number, h: number, d: number, rect: Rect, m4: THREE.Matrix4) {
  const from = m.vertexCount, x = w / 2, y = h / 2, z = d / 2;
  m.quad(V(-x, -y, z), V(x, -y, z), V(x, y, z), V(-x, y, z), rect);
  m.quad(V(x, -y, z), V(x, -y, -z), V(x, y, -z), V(x, y, z), rect);
  m.quad(V(-x, -y, -z), V(-x, -y, z), V(-x, y, z), V(-x, y, -z), rect);
  m.quad(V(-x, y, z), V(x, y, z), V(x, y, -z), V(-x, y, -z), rect);
  m.quad(V(-x, -y, -z), V(x, -y, -z), V(x, -y, z), V(-x, -y, z), rect);
  m.transform(from, m4);
}
/** a straight round or square bar from a to b */
function rod(m: Mesher, a: THREE.Vector3, b: THREE.Vector3, r: number, rect: Rect, seg = 8, square = false) {
  const from = m.vertexCount;
  const L = a.distanceTo(b);
  const path = [V(0, 0, 0), V(0, L / 2, 0), V(0, L, 0)];
  sweepYZ(m, path, square ? barSection(r * 2, r * 2, r * 0.15) : roundSection(r, seg), rect);
  const dir = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
  m.transform(from, new THREE.Matrix4().compose(a, q, V(1, 1, 1)));
}
/** a round bar along a polyline with rounded bends */
function bentRod(m: Mesher, pts: THREE.Vector3[], r: number, rect: Rect, seg = 8, steps = 24) {
  const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.15);
  m.geo(new THREE.TubeGeometry(c, steps, r, seg, false), rect, c.getLength());
}
function ring(m: Mesher, R: number, r: number, mat: THREE.Matrix4, rect: Rect, seg = 16, tube = 8) {
  const from = m.vertexCount;
  m.geo(new THREE.TorusGeometry(R, r, tube, seg), rect, Math.PI * 2 * R);
  m.transform(from, mat);
}

/**
 * Fluorescent batten over a board: a pressed-steel channel with a reflector, one tube, two
 * end caps, held off the wall on two conduit arms, its flex running back to the wall.
 * (x centred, y = height of the tube, z = how far out it hangs)
 */
function batten(m: Mesher, lm: Mesher, len: number, y: number, z: number, q: Q) {
  const L = Math.min(1.2, Math.max(0.6, Math.round(len / 0.6) * 0.6)); // 2 ft or 4 ft fittings
  rbox(m, L + 0.04, 0.035, 0.06, 0.004, KIT.box, T(0, y + 0.03, z), { seg: 1 });
  // reflector wings
  for (const s of [-1, 1]) m.quad(V(-L / 2, y + 0.014, z + s * 0.03), V(L / 2, y + 0.014, z + s * 0.03), V(L / 2, y - 0.012, z + s * 0.075), V(-L / 2, y - 0.012, z + s * 0.075), KIT.box);
  for (const s of [-1, 1]) m.quad(V(L / 2, y + 0.014, z + s * 0.03), V(-L / 2, y + 0.014, z + s * 0.03), V(-L / 2, y - 0.012, z + s * 0.075), V(L / 2, y - 0.012, z + s * 0.075), KIT.box);
  let from = lm.vertexCount;
  rod(lm, V(0, 0, 0), V(0, L - 0.03, 0), 0.013, KIT.tube, q === 0 ? 10 : 6);
  lm.transform(from, RT(-(L - 0.03) / 2, y - 0.004, z, 0, 0, -Math.PI / 2));
  for (const s of [-1, 1]) {
    rbox(m, 0.02, 0.04, 0.035, 0.003, KIT.conduit, T(s * (L / 2 - 0.005), y + 0.002, z), { seg: 1 });
    const x = s * L * 0.32;
    if (q === 0) { bentRod(m, [V(x, y + 0.03, 0), V(x, y + 0.035, z * 0.5), V(x, y + 0.045, z - 0.01)], 0.008, KIT.conduit, 6, 10); rbox(m, 0.05, 0.05, 0.006, 0.001, KIT.plate, T(x, y + 0.03, 0.003), { seg: 1 }); }
    else rod(m, V(x, y + 0.03, 0), V(x, y + 0.045, z - 0.01), 0.008, KIT.conduit, 4);
  }
  void from;
}

// ---- 1. traditional carved timber signboard ------------------------------------------------------
/**
 * A lacquered timber board in a raised moulded frame, hung high and tilted forward: its foot sits
 * on two wrought-iron brackets leaded into the wall, its head is held by two iron stay hooks
 * through eye bolts. w, h: overall size with the frame.
 */
function carved(s: SignSpec, w: number, h: number): BuiltSign {
  const fr = Math.min(0.075, h * 0.11), thick = 0.05, tilt = 0.11, foot = 0.035;
  const fw = w - fr * 2, fh = h - fr * 2;
  const build = (q: Q): SignGeo => {
    const f = new FaceMesher(), m = new Mesher(1024), lm = new Mesher(1024);
    facePlane(f, fw, fh, 0, 0, thick);
    if (q === 2) {
      // far: the board as a box, the frame as its rim
      farBox(m, w, h, thick - 0.004, KIT.lacq, T(0, 0, (thick - 0.004) / 2));
    } else {
      // frame: flat fillet, ogee rising to a bead, square outer edge, down the side to the back
      const prof: [number, number][] = q === 0
        ? [[0, 0], [0.004, 0.004], [fr * 0.18, 0.005], [fr * 0.3, 0.009], [fr * 0.45, 0.017], [fr * 0.6, 0.021], [fr * 0.72, 0.0215], [fr * 0.8, 0.018], [fr * 0.86, 0.018], [fr * 0.93, 0.022], [fr, 0.02], [fr, -thick]]
        : [[0, 0], [fr * 0.3, 0.009], [fr * 0.6, 0.021], [fr * 0.86, 0.018], [fr, 0.02], [fr, -thick]];
      mitredFrame(m, fw, fh, prof, KIT.lacq, thick);
      // back of the board
      m.quad(V(w / 2, -h / 2, 0), V(-w / 2, -h / 2, 0), V(-w / 2, h / 2, 0), V(w / 2, h / 2, 0), KIT.timber);
    }
    // tilt the board forward about its foot
    const M4 = new THREE.Matrix4().makeTranslation(0, -h / 2, foot).multiply(new THREE.Matrix4().makeRotationX(tilt)).multiply(T(0, h / 2, 0));
    f.transform(0, M4);
    m.transform(0, M4);
    const topZ = foot + Math.sin(tilt) * h, topY = -h / 2 + Math.cos(tilt) * h;
    if (q < 2) {
      const xs = [-w * 0.32, w * 0.32];
      for (const x of xs) {
        // foot bracket: flat iron bar out of the wall with an upturned toe that keeps the board from sliding
        const sec = barSection(0.03, 0.006);
        sweepYZ(m, [V(x, -h / 2 - 0.004, 0), V(x, -h / 2 - 0.004, 0.05), V(x, -h / 2 - 0.004, foot + thick + 0.02), V(x, -h / 2 + 0.004, foot + thick + 0.034), V(x, -h / 2 + 0.03, foot + thick + 0.036)], sec, KIT.iron);
        if (q === 0) {
          rbox(m, 0.06, 0.06, 0.004, 0.001, KIT.plate, T(x, -h / 2 - 0.004, 0.002), { seg: 1 });
          // stay: eye bolt in the wall, a hooked rod down to an eye screwed into the top of the frame
          ring(m, 0.011, 0.003, RT(x, topY + 0.1, 0.014, 0, Math.PI / 2, 0), KIT.ring, 14, 6);
          rod(m, V(x, topY + 0.1, 0), V(x, topY + 0.1, 0.006), 0.004, KIT.iron, 6);
          ring(m, 0.009, 0.0028, RT(x, topY + 0.012, topZ + thick * 0.45, 0, Math.PI / 2, 0), KIT.ring, 14, 6);
          bentRod(m, [V(x, topY + 0.092, 0.03), V(x, topY + 0.086, 0.02), V(x, topY + 0.1, 0.012), V(x, topY + 0.085, 0.022), V(x, topY + 0.04, topZ + thick * 0.3), V(x, topY + 0.018, topZ + thick * 0.45), V(x, topY + 0.006, topZ + thick * 0.52), V(x, topY + 0.012, topZ + thick * 0.62)], 0.003, KIT.iron, 6, 28);
        } else {
          rod(m, V(x, topY + 0.1, 0), V(x, topY + 0.012, topZ + thick * 0.45), 0.003, KIT.iron, 4);
        }
      }
    }
    if (s.lamp && q < 2) batten(m, lm, w * 0.8, topY + 0.16, topZ + thick + 0.16, q);
    return { face: f.finish(), hw: done(m), lamp: done(lm) };
  };
  return { spec: s, faceW: fw, faceH: fh, depth: foot + thick + Math.sin(tilt) * h + 0.03, ...lazy(build) };
}

// ---- 2. painted fascia board ---------------------------------------------------------------------
/**
 * Sheet metal on a batten frame across the shopfront, hand-painted or with cut vinyl. A folded
 * edge trim all round, two strap brackets to the wall at the top, optional tube batten.
 */
function fascia(s: SignSpec, w: number, h: number): BuiltSign {
  const d = 0.034, trim = 0.014;
  const fw = w - trim * 2, fh = h - trim * 2;
  const build = (q: Q): SignGeo => {
    const f = new FaceMesher(), m = new Mesher(1024), lm = new Mesher(1024);
    facePlane(f, fw, fh, 0, 0, d);
    const rect = s.variant === 'vinyl' ? KIT.alu : KIT.black;
    if (q === 2) farBox(m, w, h, d - 0.003, KIT.box, T(0, 0, (d - 0.003) / 2));
    else {
      mitredFrame(m, fw, fh, q === 0 ? [[0, 0], [0, 0.003], [0.002, 0.005], [trim - 0.002, 0.005], [trim, 0.003], [trim, -d]] : [[0, 0.004], [trim, 0.004], [trim, -d]], rect, d);
      for (const x of [-w * 0.36, w * 0.36]) {
        // strap from the top edge back to the wall
        sweepYZ(m, [V(x, h / 2 + 0.002, d - 0.004), V(x, h / 2 + 0.003, 0.012), V(x, h / 2 + 0.03, 0.004), V(x, h / 2 + 0.075, 0.003)], barSection(0.028, 0.004), KIT.galv);
        if (q === 0) hexBolt(m, 0.011, 0.005, KIT.bolt, RT(x, h / 2 + 0.055, 0.005, Math.PI / 2, 0, 0), { washer: 0.009 });
      }
    }
    if (s.lamp && q < 2) batten(m, lm, w * 0.5, h / 2 + 0.2, d + 0.2, q);
    return { face: f.finish(), hw: done(m), lamp: done(lm) };
  };
  return { spec: s, faceW: fw, faceH: fh, depth: d + 0.01, ...lazy(build) };
}

// ---- 3. internally lit light box -------------------------------------------------------------------
/**
 * Aluminium box 180 mm deep with a 40 mm face frame holding the acrylic, a flashing over the top,
 * two angle brackets under it and its supply conduit coming out of the wall at one end.
 */
function lightbox(s: SignSpec, w: number, h: number): BuiltSign {
  const d = 0.18, fr = Math.min(0.042, h * 0.09);
  const fw = w - fr * 2, fh = h - fr * 2;
  const build = (q: Q): SignGeo => {
    const f = new FaceMesher(), m = new Mesher(1024);
    facePlane(f, fw, fh, 0, 0, d - 0.004);
    if (q === 2) farBox(m, w, h, d - 0.006, KIT.box, T(0, 0, (d - 0.006) / 2));
    else rbox(m, w - 0.004, h - 0.004, d - 0.012, 0.002, KIT.box, T(0, 0, (d - 0.012) / 2), { seg: 1 });
    if (q < 2) {
      // face frame: retaining lip over the sheet, flat, radiused outer corner, return
      mitredFrame(m, fw, fh, q === 0 ? [[0, -0.004], [0, 0.002], [0.003, 0.004], [fr - 0.004, 0.004], [fr - 0.001, 0.002], [fr, -0.002], [fr, -0.03]] : [[0, 0.004], [fr, 0.004], [fr, -0.03]], KIT.alu, d - 0.004);
      // flashing: folded sheet over the top, lipped down the front
      rbox(m, w + 0.03, 0.003, d + 0.03, 0.001, KIT.alu, T(0, h / 2 + 0.002, d / 2 + 0.006), { seg: 1 });
      for (const x of [-w * 0.38, w * 0.38]) {
        sweepYZ(m, [V(x, -h / 2 - 0.004, d * 0.85), V(x, -h / 2 - 0.004, 0.006), V(x, -h / 2 - 0.02, 0.003), V(x, -h / 2 - 0.1, 0.003)], barSection(0.04, 0.004), KIT.galv);
        if (q === 0) hexBolt(m, 0.013, 0.006, KIT.bolt, RT(x, -h / 2 - 0.07, 0.005, Math.PI / 2, 0, 0), { washer: 0.011 });
      }
      if (q === 0) {
        const x = w / 2;
        bentRod(m, [V(x + 0.09, h * 0.2 + 0.1, 0.0), V(x + 0.09, h * 0.2 + 0.1, 0.03), V(x + 0.085, h * 0.2 + 0.06, 0.06), V(x + 0.04, h * 0.2, 0.075), V(x - 0.002, h * 0.2, 0.08)], 0.009, KIT.conduit, 8, 20);
        rbox(m, 0.008, 0.03, 0.03, 0.002, KIT.conduit, T(x + 0.002, h * 0.2, 0.08), { seg: 1 });
        rbox(m, 0.03, 0.03, 0.008, 0.002, KIT.conduit, T(x + 0.09, h * 0.2 + 0.1, 0.004), { seg: 1 });
      }
    }
    return { face: f.finish(), hw: done(m), lamp: null };
  };
  return { spec: s, faceW: fw, faceH: fh, depth: d + 0.02, ...lazy(build) };
}

// ---- 4. individual raised letters ------------------------------------------------------------------
const CAP: Rect = [0.01, 1 - SWATCH * 0.8, 0.46, SWATCH * 0.6], RET: Rect = [0.53, 1 - SWATCH * 0.8, 0.44, SWATCH * 0.6];
/**
 * Letters cut out and fixed proud of a panel (or straight to the plaster of the wall): each letter
 * is its own solid, a face and returns built from the outline of the painted lettering, so it
 * throws its own shadow. brass: fabricated channel letters 60 mm deep on a painted panel;
 * black / acrylic: flat-cut letters 12 to 20 mm thick on 15 mm studs; plaster: cast characters
 * 25 mm proud, bedded on the wall.
 */
function letters(s: SignSpec, w: number, h: number): BuiltSign {
  const plaster = s.variant === 'plaster';
  const panel = plaster ? 0.004 : 0.03, trim = plaster ? 0 : 0.01;
  const depth = s.variant === 'brass' ? 0.06 : plaster ? 0.025 : s.variant === 'acrylic' ? 0.02 : 0.012;
  const off = s.variant === 'brass' || plaster ? 0 : 0.015;
  const fw = w - trim * 2, fh = h - trim * 2;
  const build = (q: Q): SignGeo => {
    const f = new FaceMesher(), m = new Mesher(1024);
    facePlane(f, fw, fh, 0, 0, panel);
    if (!plaster) {
      if (q === 2) farBox(m, w, h, panel - 0.003, KIT.box, T(0, 0, (panel - 0.003) / 2));
      else mitredFrame(m, fw, fh, [[0, 0.003], [trim, 0.003], [trim, -panel]], KIT.alu, panel);
    }
    if (q < 2) {
      const outs = letterOutlines(s, fw, fh, q === 0 ? 0.0012 : 0.004);
      const z0 = panel + off, z1 = z0 + depth;
      const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, r: Rect, u: number, v: number, du: number, dv: number) => {
        f.pos.push(x - fw / 2, fh / 2 - y, z);
        f.nor.push(nx, ny, nz);
        f.uv.push(r[0] + u * r[2], 1 - (r[1] + v * r[3]));
        f.duv.push(du, dv);
      };
      for (const o of outs) {
        const contour = o.outer.map(([x, y]) => new THREE.Vector2(x, y)), holes = o.holes.map((hh) => hh.map(([x, y]) => new THREE.Vector2(x, y)));
        const all = [o.outer, ...o.holes].flat();
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const [x, y] of o.outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const base = f.vertexCount;
        for (const [x, y] of all) push(x, y, z1, 0, 0, 1, CAP, (x - x0) / (x1 - x0 || 1), (y - y0) / (y1 - y0 || 1), x, y);
        for (const tri of THREE.ShapeUtils.triangulateShape(contour, holes)) {
          const [a, b, c] = tri, A = all[a], B = all[b], C = all[c];
          // y runs down the face, so a triangle that is counter-clockwise here faces the wall
          if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0) f.idx.push(base + a, base + c, base + b);
          else f.idx.push(base + a, base + b, base + c);
        }
        // returns: one quad per outline segment, facing away from the letter
        for (const lp of [o.outer, ...o.holes]) {
          const hole = lp !== o.outer;
          const sign = areaSign(lp) * (hole ? -1 : 1);
          let run = 0;
          for (let i = 0; i < lp.length; i++) {
            const A = lp[i], B = lp[(i + 1) % lp.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1e-6;
            // outward normal in face coordinates (x right, y down) then into world (y up)
            const nx = ((B[1] - A[1]) / l) * sign, ny = (-(B[0] - A[0]) / l) * sign;
            const b0 = f.vertexCount, u0 = (run % 0.4) / 0.4, u1 = Math.min(1, u0 + l / 0.4);
            push(A[0], A[1], z0, nx, -ny, 0, RET, u0, 1, run, 0); push(B[0], B[1], z0, nx, -ny, 0, RET, u1, 1, run + l, 0);
            push(B[0], B[1], z1, nx, -ny, 0, RET, u1, 0, run + l, depth); push(A[0], A[1], z1, nx, -ny, 0, RET, u0, 0, run, depth);
            if (sign > 0) f.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); else f.idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
            run += l;
          }
        }
      }
    }
    return { face: f.finish(), hw: done(m), lamp: null };
  };
  return { spec: s, faceW: fw, faceH: fh, depth: panel + off + depth, ...lazy(build) };
}
function areaSign(p: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
  return a >= 0 ? 1 : -1;
}

// ---- 5. vertical projecting sign -------------------------------------------------------------------
/**
 * Double-sided sign standing out from the pier. Here the wall is still z = 0 and the sign runs out
 * along +z; its two faces look along +x and -x. w = width (how far it reaches along z), h = height.
 * box: a light box 160 mm thick on two square-tube arms with wall plates, a cap and a conduit.
 * board: a painted board 30 mm thick hung by two eyes from an iron bar with a raking stay, and
 * tied back at the foot.
 */
function vertical(s: SignSpec, w: number, h: number): BuiltSign {
  const box = s.variant === 'box';
  const th = box ? 0.16 : 0.03, off = box ? 0.2 : 0.14, fr = box ? 0.035 : 0.012;
  const fw = w - fr * 2, fh = h - fr * 2, zc = off + w / 2;
  const build = (q: Q): SignGeo => {
    const f = new FaceMesher(), m = new Mesher(1024);
    for (const sx of [1, -1]) {
      const from = f.vertexCount, mf = m.vertexCount;
      facePlane(f, fw, fh, 0, 0, th / 2 - (box ? 0.004 : 0));
      if (q < 2) mitredFrame(m, fw, fh, box ? (q === 0 ? [[0, -0.004], [0, 0.002], [0.003, 0.004], [fr - 0.003, 0.004], [fr, 0.001], [fr, -0.02]] : [[0, 0.004], [fr, 0.004], [fr, -0.02]]) : [[0, 0], [0, 0.004], [fr, 0.004], [fr, -th / 2]], box ? KIT.alu : KIT.black, th / 2 - (box ? 0.004 : 0));
      const R4 = RT(0, 0, zc, 0, (sx * Math.PI) / 2, 0);
      f.transform(from, R4);
      m.transform(mf, R4);
    }
    if (q === 2) farBox(m, w, h, th - 0.01, KIT.box, RT(0, 0, zc, 0, Math.PI / 2, 0));
    else if (box) rbox(m, th - 0.01, h - 0.004, w - 0.004, 0.002, KIT.box, T(0, 0, zc), { seg: 1 });
    if (q < 2) {
      if (box) {
        rbox(m, th + 0.03, 0.003, w + 0.03, 0.001, KIT.alu, T(0, h / 2 + 0.002, zc), { seg: 1 });
        for (const y of [h * 0.3, -h * 0.3]) {
          rbox(m, 0.04, 0.04, off + 0.01, 0.004, KIT.galv, T(0, y, (off + 0.01) / 2), { seg: 1 });
          rbox(m, 0.14, 0.14, 0.008, 0.002, KIT.plate, T(0, y, 0.004), { seg: 1 });
          if (q === 0) for (const a of [-1, 1]) for (const b of [-1, 1]) hexBolt(m, 0.017, 0.008, KIT.bolt, RT(a * 0.05, y + b * 0.05, 0.008, Math.PI / 2, 0, 0), { washer: 0.014, stud: 0.006 });
        }
        if (q === 0) bentRod(m, [V(0.05, h / 2 + 0.1, 0), V(0.05, h / 2 + 0.11, 0.05), V(0.04, h / 2 + 0.08, off), V(0.03, h / 2 + 0.004, off + 0.05)], 0.009, KIT.conduit, 8, 18);
      } else {
        // bar out of the wall above the board, a raking stay above it, two eyes and S-hooks, a tie at the foot
        const yb = h / 2 + 0.09, zEnd = off + w + 0.04;
        rod(m, V(0, yb, 0), V(0, yb, zEnd), 0.011, KIT.iron, q === 0 ? 10 : 6);
        rod(m, V(0, yb + 0.42, 0), V(0, yb + 0.005, off + w * 0.8), 0.006, KIT.iron, 6);
        rbox(m, 0.07, 0.1, 0.006, 0.001, KIT.plate, T(0, yb, 0.003), { seg: 1 });
        rbox(m, 0.05, 0.05, 0.006, 0.001, KIT.plate, T(0, yb + 0.42, 0.003), { seg: 1 });
        for (const z of [off + w * 0.2, off + w * 0.8]) {
          if (q === 0) { ring(m, 0.014, 0.003, RT(0, yb - 0.022, z, 0, 0, 0), KIT.ring, 14, 6); ring(m, 0.011, 0.003, RT(0, h / 2 + 0.012, z, 0, Math.PI / 2, 0), KIT.ring, 14, 6); rod(m, V(0, yb - 0.03, z), V(0, h / 2 + 0.02, z), 0.003, KIT.iron, 6); }
          else rod(m, V(0, yb, z), V(0, h / 2, z), 0.003, KIT.iron, 4);
        }
        rod(m, V(0, -h / 2 + 0.06, 0), V(0, -h / 2 + 0.06, off), 0.004, KIT.iron, 6);
      }
    }
    return { face: f.finish(), hw: done(m), lamp: null };
  };
  return { spec: s, faceW: fw, faceH: fh, depth: off + w + 0.05, ...lazy(build) };
}

// ---- 6. pillar signs -------------------------------------------------------------------------------
/**
 * paint: the name painted in a bordered panel straight on the plaster of the pier (a face only);
 * tile:  glazed tiles bedded on the pier, standing 9 mm proud with a rounded edge tile;
 * plaque: a small acrylic plate at the door on four stand-off caps.
 */
function pillar(s: SignSpec, w: number, h: number): BuiltSign {
  const build = (q: Q): SignGeo => {
    const f = new FaceMesher(), m = new Mesher(1024);
    if (s.variant === 'plaque') {
      facePlane(f, w, h, 0, 0, 0.02);
      if (q < 2) {
        rbox(m, w, h, 0.005, 0.001, KIT.black, T(0, 0, 0.0172), { seg: 1 });
        if (q === 0) for (const a of [-1, 1]) for (const b of [-1, 1]) {
          const from = m.vertexCount;
          rod(m, V(0, 0, 0), V(0, 0.024, 0), 0.007, KIT.alu, 10);
          m.transform(from, RT(a * (w / 2 - 0.02), b * (h / 2 - 0.02), 0, Math.PI / 2, 0, 0));
        }
      }
    } else if (s.variant === 'tile') {
      facePlane(f, w, h, 0, 0, 0.009);
      if (q < 2) mitredFrame(m, w, h, [[0, 0.009], [0.004, 0.008], [0.008, 0.004], [0.009, 0]], KIT.plaster);
    } else {
      facePlane(f, w, h, 0, 0, 0.001);
      // the margin of the sunk panel: plaster standing 12 mm proud of it, splayed in

    }
    return { face: f.finish(), hw: done(m), lamp: null };
  };
  return { spec: s, faceW: w, faceH: h, depth: 0.025, ...lazy(build) };
}

// ---- 7. awning valance and banners -----------------------------------------------------------------
/**
 * valance: the hanging edge of a fabric awning, lettered, scalloped along the bottom and moving a
 *          little in and out of plane. Hangs from y = +h/2; double-sided.
 * banner:  printed PVC sheet tied by its eyelets to four hooks, bellying between them, with brass
 *          eyelets in a welded hem and cord ties.
 */
function cloth(s: SignSpec, w: number, h: number): BuiltSign {
  const banner = s.type === 'banner';
  const sc = 0.26; // scallop pitch
  const build = (q: Q): SignGeo => {
    const f = new FaceMesher(), m = new Mesher(1024);
    const nu = q === 2 ? 1 : Math.max(2, Math.round(w / (banner ? 0.12 : sc / (q === 0 ? 8 : 4)))), nv = q === 0 ? 4 : q === 1 ? 2 : 1;
    const nsc = Math.max(1, Math.round(w / sc));
    const z0 = banner ? 0.04 : 0;
    const P = (u: number, v: number, out: THREE.Vector3) => {
      const x = (u - 0.5) * w;
      let y = (v - 0.5) * h, z = z0;
      if (q < 2) {
        if (banner) {
          // pulled taut at the four corners: top and bottom edges curve in, the sheet bellies
          const sag = 4 * u * (1 - u);
          y += (v < 0.5 ? 1 : -1) * sag * h * 0.025 * Math.abs(v - 0.5) * 2 - sag * 0.012;
          z += sag * 0.03 * (1 - Math.abs(v - 0.5) * 0.6) + Math.sin(u * 23 + s.seed) * 0.004 * sag;
        } else {
          z += Math.sin(u * w * 5.1 + s.seed) * 0.012 * (1 - v) + Math.sin(u * w * 13.3) * 0.004 * (1 - v);
          if (v < 0.01) y += Math.abs(Math.sin(u * nsc * Math.PI)) * h * 0.14 - h * 0.14 + h * 0.14 * 0; // scalloped foot
        }
      }
      out.set(x, y, z);
    };
    f.grid(nu, nv, P, FACE, w, h);
    if (banner && q < 2) {
      const n = Math.max(2, Math.round(w / 0.8) + 1);
      const p = V(0, 0, 0);
      for (let i = 0; i < n; i++) for (const v of [0.035, 0.965]) {
        const u = 0.02 + (0.96 * i) / (n - 1);
        P(u, v, p);
        if (q === 0) ring(m, 0.008, 0.003, T(p.x, p.y, p.z + 0.002), KIT.eyelet, 12, 6);
        if (i === 0 || i === n - 1) {
          const hx = p.x + (i ? 0.1 : -0.1), hy = p.y + (v > 0.5 ? 0.09 : -0.09);
          rod(m, p.clone(), V(hx, hy, 0.012), 0.0025, KIT.rope, 5);
          if (q === 0) ring(m, 0.01, 0.0028, RT(hx, hy, 0.012, 0, Math.PI / 2, 0), KIT.ring, 12, 6);
        }
      }
    }
    return { face: f.finish(), hw: done(m), lamp: null };
  };
  return { spec: s, faceW: w, faceH: h, depth: banner ? 0.09 : 0.03, ...lazy(build) };
}

// ---- 8. temporary and small signs ------------------------------------------------------------------
/**
 * hours / stickers: a laminated card on four clear suckers or tape, flat on the glass;
 * closed: a card hung by a cord from a hook, tipped a little;
 * price: a card curling at its corners, clipped to a stick or taped.
 */
function small(s: SignSpec, w: number, h: number): BuiltSign {
  const build = (q: Q): SignGeo => {
    const f = new FaceMesher(), m = new Mesher(1024);
    const curl = s.variant === 'price' || s.variant === 'closed' ? 0.012 : 0.003;
    const n = q === 0 ? 6 : 1;
    f.grid(n, n, (u, v, out) => {
      const dx = u - 0.5, dy = v - 0.5;
      out.set(dx * w, dy * h, 0.004 + (q === 0 ? curl * (Math.pow(Math.abs(dx) * 2, 3) * Math.pow(Math.abs(dy) * 2, 3)) + curl * 0.3 * dx * dx : 0));
    }, FACE, w, h);
    if (s.variant === 'closed') {
      const tilt = RT(0, 0, 0.006, 0, 0, (((s.seed * 37) % 100) / 100 - 0.5) * 0.14);
      f.transform(0, tilt);
      if (q < 2) {
        rod(m, V(-w * 0.32, h / 2 - 0.01, 0.008), V(0, h / 2 + w * 0.3, 0.008), 0.0015, KIT.rope, 4);
        rod(m, V(w * 0.32, h / 2 - 0.01, 0.008), V(0, h / 2 + w * 0.3, 0.008), 0.0015, KIT.rope, 4);
        if (q === 0) ring(m, 0.007, 0.002, T(0, h / 2 + w * 0.3 + 0.005, 0.006), KIT.ring, 10, 5);
      }
    } else if (q === 0) {
      // tape at the corners
      for (const a of [-1, 1]) for (const b of [-1, 1]) rbox(m, 0.03, 0.016, 0.0006, 0.0002, KIT.conduit, RT(a * (w / 2 - 0.004), b * (h / 2 - 0.004), 0.0062, 0, 0, a * b * 0.7), { seg: 1 });
    }
    return { face: f.finish(), hw: done(m), lamp: null };
  };
  return { spec: s, faceW: w, faceH: h, depth: 0.02, ...lazy(build) };
}

/** Builds a sign of the spec's type at overall size w x h metres. */
export function buildSign(s: SignSpec, w: number, h: number): BuiltSign {
  switch (s.type) {
    case 'carved': return carved(s, w, h);
    case 'fascia': return fascia(s, w, h);
    case 'lightbox': return lightbox(s, w, h);
    case 'letters': return letters(s, w, h);
    case 'vertical': return vertical(s, w, h);
    case 'pillar': return pillar(s, w, h);
    case 'valance': case 'banner': return cloth(s, w, h);
    default: return small(s, w, h);
  }
}

/**
 * The parts the `signkit` atlas is baked from (tools/workshop/bake/recipes/signkit.ts): one
 * representative piece per finish, spread out so they do not shade each other.
 */
export function kitSheet(): THREE.BufferGeometry {
  const m = new Mesher(1024);
  let i = 0;
  const slot = () => T((i % 5) * 1.5, Math.floor(i++ / 5) * 1.5 + 3, 0);
  const bar = (rect: Rect, w = 1, hh = 0.06, d = 0.04) => rbox(m, w, hh, d, 0.003, rect, slot(), { seg: 1 });
  let from = m.vertexCount;
  mitredFrame(m, 0.9, 0.5, [[0, 0], [0.02, 0.009], [0.04, 0.021], [0.055, 0.018], [0.065, 0.02], [0.065, -0.05]], KIT.lacq);
  m.transform(from, slot());
  from = m.vertexCount;
  mitredFrame(m, 0.9, 0.5, [[0, 0], [0, 0.012], [0.03, 0.012], [0.03, -0.14]], KIT.alu);
  m.transform(from, slot());
  bar(KIT.iron, 0.6, 0.03, 0.006);
  bar(KIT.galv, 0.42, 0.04, 0.04);
  rbox(m, 0.5, 0.2, 0.05, 0.002, KIT.timber, slot(), { seg: 1 });
  rbox(m, 0.5, 0.2, 0.16, 0.004, KIT.box, slot(), { seg: 1 });
  hexBolt(m, 0.017, 0.008, KIT.bolt, slot(), { washer: 0.014 });
  rbox(m, 0.12, 0.09, 0.006, 0.001, KIT.plate, slot(), { seg: 1 });
  ring(m, 0.011, 0.003, slot(), KIT.ring);
  from = m.vertexCount; rod(m, V(0, 0, 0), V(0, 0.3, 0), 0.01, KIT.conduit); m.transform(from, slot());
  from = m.vertexCount; rod(m, V(0, 0, 0), V(0, 0.3, 0), 0.013, KIT.tube); m.transform(from, slot());
  rbox(m, 0.3, 0.12, 0.1, 0.01, KIT.shade, slot(), { seg: 1 });
  from = m.vertexCount; rod(m, V(0, 0, 0), V(0, 0.3, 0), 0.004, KIT.rope); m.transform(from, slot());
  ring(m, 0.008, 0.003, slot(), KIT.eyelet);
  rbox(m, 0.34, 0.12, 0.05, 0.003, KIT.plaster, slot(), { seg: 1 });
  bar(KIT.brass, 0.5, 0.1, 0.03);
  bar(KIT.black, 0.5, 0.1, 0.03);
  return m.build();
}
