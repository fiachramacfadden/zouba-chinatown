import * as THREE from 'three';
import { hexBolt, Mesher, rbox, roundSection, RT, sweepYZ, T, barSection, type Rect } from '../objects/kit';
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
  lods: [SignGeo, SignGeo, SignGeo];
}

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
      rbox(m, w, h, thick - 0.004, 0.002, KIT.lacq, T(0, 0, (thick - 0.004) / 2), { seg: 1 });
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
  return { spec: s, faceW: fw, faceH: fh, depth: foot + thick + Math.sin(tilt) * h + 0.03, lods: [build(0), build(1), build(2)] };
}

/** Builds a sign of the spec's type at overall size w x h metres. */
export function buildSign(s: SignSpec, w: number, h: number): BuiltSign {
  switch (s.type) {
    case 'carved': return carved(s, w, h);
    default: return carved(s, w, h);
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
