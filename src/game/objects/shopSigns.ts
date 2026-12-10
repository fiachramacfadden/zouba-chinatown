import * as THREE from 'three';
import { loadTexture } from '../ktx';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, RT, T, type DetailObject, type Part, type Rect } from './kit';
import { objectMaterial, OBJECT_TEX_DIR } from './materials';

/**
 * Shop-front signs, from the Pagoda St photographs (docs/objects/REFS.md, object 7):
 *  - A-frame menu board: two aluminium snap (clip) frames, each of four extruded profiles with
 *    the stepped snap section cut to mitres (hairline joints, none quite flush), a clear cover
 *    sheet bowed out over the poster that reflects the sky, on 25 mm square-tube legs splayed and
 *    kinked by use, rubber feet, hinged at the top, held open by a folding flat stay each side.
 *    One face is a bilingual menu, the other the day's set meals.
 *  - hanging shop sign: a vertical light box (aluminium frame, two printed acrylic faces, a cap
 *    plate) held off the wall by two square-tube arms on bolted plates, with its supply conduit.
 * Local frames: A-frame centred on the ground, faces towards +z and -z. Hanging sign: the wall is
 * the plane x = 0, the sign projects along +x, its faces look along +z and -z, y = 0 is mid-height.
 *
 * Triangles (measured): see docs/objects/notes/shopSigns.md; hanging sign 3,140 / 868 / 112.
 * Textures: one shared 1024 set `ssigns` (albedo, normal, ORM); the light box faces reuse its
 * albedo as their glow map.
 */
export const SHOPSIGN_RECTS = {
  poster: [0, 0, 360, 540],
  posterB: [364, 0, 360, 540],
  frame: [728, 0, 296, 64],
  leg: [728, 68, 296, 48],
  stay: [728, 120, 296, 28],
  hinge: [728, 152, 64, 64],
  foot: [796, 152, 64, 64],
  bolt: [864, 152, 64, 64],
  corner: [932, 152, 64, 64],
  back: [728, 220, 296, 60],
  /** the snap profiles: four strips, one per bar of a frame */
  snap: [728, 284, 296, 120],
  /** the clear cover sheet (roughness and relief only) */
  cover: [728, 408, 296, 132],
  face: [0, 544, 1024, 270],
  body: [0, 818, 700, 120],
  cap: [704, 818, 320, 100],
  arm: [0, 942, 500, 80],
  plate: [504, 942, 120, 80],
  conduit: [628, 942, 200, 40],
} satisfies Record<string, Rect>;
export const AFRAME = { w: 0.6, h: 0.9, leg: 0.3, spread: 0.3 };
export const HSIGN = { w: 0.5, h: 1.9, d: 0.16, off: 0.35 };
type Q = 0 | 1 | 2;

function bar(m: Mesher, a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, rect: Rect, out: THREE.Vector3) {
  const dir = b.clone().sub(a);
  const mm = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.clone().normalize(), out);
  mm.setPosition(a.clone().add(b).multiplyScalar(0.5));
  rbox(m, w, t, dir.length(), 0.0012, rect, mm, { seg: 1 });
}

// ---- A-frame: aluminium snap (clip) frames on bent tube legs ------------------------------------

/**
 * Section of the snap profile, 32 mm wide: [distance in from the outer edge, height above the back
 * sheet] in metres, 's' = crease. Outer wall, rounded shoulder, the hinge groove, the sprung flap
 * that rises at its knuckle and slopes down to a lip pressing on the cover sheet.
 */
const SNAP: readonly (readonly [number, number, 's'?])[] = [
  [0, 0], [0, 0.009, 's'], [0.0008, 0.0112], [0.0026, 0.0126], [0.005, 0.013], [0.0082, 0.013, 's'], [0.0088, 0.0116, 's'], [0.0102, 0.0116, 's'],
  [0.0109, 0.0136, 's'], [0.013, 0.014], [0.02, 0.0118], [0.027, 0.0086], [0.0305, 0.0069], [0.032, 0.0066, 's'], [0.032, 0.0056, 's'],
];
const SNAP_LOW: readonly (readonly [number, number, 's'?])[] = [[0, 0], [0, 0.011, 's'], [0.009, 0.013, 's'], [0.013, 0.014, 's'], [0.032, 0.0062, 's']];
const SNAP_W = 0.032;
/** how far a profile laps over the edge of the poster */
const SNAP_LAP = 0.008;

/**
 * One snap profile cut to a mitre at both ends. o: outer corner it starts from, U: along, V: in
 * towards the poster, Z: out of the face. `gap` opens the joint, `lift` raises the flap at each end
 * (a flap that is not quite snapped down), `dz` sets the whole bar proud of its neighbours.
 */
function snapBar(m: Mesher, o: THREE.Vector3, U: THREE.Vector3, V: THREE.Vector3, Z: THREE.Vector3, len: number, rect: Rect, capRect: Rect, q: Q, e: { gap: number; lift: [number, number]; dz: number; flipU: boolean }) {
  const sec = q === 0 ? SNAP : SNAP_LOW;
  const A = m.atlas;
  // runs between creases; normals in the (in, out) plane
  const total = sec.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - sec[i - 1][0], p[1] - sec[i - 1][1]) : 0), 0);
  let d = 0, start = 0;
  const P = (i: number, end: number, out: THREE.Vector3) => {
    const [a, z] = sec[i];
    const flap = q === 0 && i >= 8 ? e.lift[end] * (1 - (a - 0.0109) / 0.03) : 0;
    return out.copy(o).addScaledVector(U, end ? len - a - e.gap : a + e.gap).addScaledVector(V, a).addScaledVector(Z, z + e.dz + flap);
  };
  const tmp = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 1; i < sec.length; i++) {
    if (sec[i][2] !== 's' && i !== sec.length - 1) continue;
    const base = m.vertexCount;
    for (let j = start; j <= i; j++) {
      if (j > start) d += Math.hypot(sec[j][0] - sec[j - 1][0], sec[j][1] - sec[j - 1][1]);
      const j0 = Math.max(start, j - 1), j1 = Math.min(i, j + 1);
      const da = sec[j1][0] - sec[j0][0], dzz = sec[j1][1] - sec[j0][1];
      // travelling inwards along the section, the outside is to the left: (-dz, da)
      n.set(0, 0, 0).addScaledVector(V, -dzz).addScaledVector(Z, da).normalize();
      for (const end of [0, 1]) {
        P(j, end, tmp);
        m.pos.push(tmp.x, tmp.y, tmp.z);
        m.nor.push(n.x, n.y, n.z);
        const u = (end ? len - sec[j][0] : sec[j][0]) / len;
        m.uv.push((rect[0] + (e.flipU ? 1 - u : u) * rect[2]) / A, 1 - (rect[1] + (d / total) * rect[3]) / A);
        m.duv.push(u * len, d);
      }
    }
    for (let j = 0; j < i - start; j++) {
      const v0 = base + j * 2, v1 = v0 + 1, v2 = v0 + 2, v3 = v0 + 3;
      m.idx.push(v0, v1, v2, v1, v3, v2);
    }
    start = i;
    d -= 0; // the next run starts where this one ended
  }
  if (q !== 0) return;
  // the cut faces of the mitre (seen through the hairline joint and where a bar stands proud)
  for (const end of [0, 1]) {
    const base = m.vertexCount;
    n.copy(V).addScaledVector(U, end ? 1 : -1).normalize();
    const put = (pt: THREE.Vector3, a: number, z: number) => {
      m.pos.push(pt.x, pt.y, pt.z);
      m.nor.push(n.x, n.y, n.z);
      m.uv.push((capRect[0] + (0.1 + (0.8 * a) / SNAP_W) * capRect[2]) / A, 1 - (capRect[1] + (0.9 - (0.8 * z) / 0.014) * capRect[3]) / A);
      m.duv.push(a, z);
    };
    // fan from the middle of the base
    put(tmp.copy(o).addScaledVector(U, end ? len - 0.016 - e.gap : 0.016 + e.gap).addScaledVector(V, 0.016).addScaledVector(Z, e.dz), 0.016, 0);
    for (let j = 0; j < sec.length; j++) put(P(j, end, tmp), sec[j][0], sec[j][1]);
    put(tmp.copy(o).addScaledVector(U, end ? len - SNAP_W - e.gap : SNAP_W + e.gap).addScaledVector(V, SNAP_W).addScaledVector(Z, e.dz), SNAP_W, 0);
    // wind each triangle to face along the cut's own normal
    const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3();
    for (let j = 1; j <= sec.length; j++) {
      pa.fromArray(m.pos, base * 3); pb.fromArray(m.pos, (base + j) * 3); pc.fromArray(m.pos, (base + j + 1) * 3);
      if (pb.sub(pa).cross(pc.sub(pa)).dot(n) >= 0) m.idx.push(base, base + j, base + j + 1);
      else m.idx.push(base, base + j + 1, base + j);
    }
  }
}

/** Square tube along a path (legs): four flat faces, the rect's width along the path. */
function squareTube(m: Mesher, path: THREE.Vector3[], size: number, rect: Rect, ref: THREE.Vector3) {
  const A = m.atlas, h = size / 2;
  let len = 0;
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push((len += path[i].distanceTo(path[i - 1])));
  const frames = path.map((_, i) => {
    const t = new THREE.Vector3().subVectors(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
    const x = ref.clone().addScaledVector(t, -ref.dot(t)).normalize();
    return { x, y: new THREE.Vector3().crossVectors(t, x) };
  });
  for (let f = 0; f < 4; f++) {
    // face f: corners c0 -> c1 going round; outward normal between them
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const [ax, ay] = c[f], [bx, by] = c[(f + 1) % 4];
    const base = m.vertexCount;
    path.forEach((p, i) => {
      const fr = frames[i];
      const nn = fr.x.clone().multiplyScalar((ax + bx) / 2).addScaledVector(fr.y, (ay + by) / 2).normalize();
      for (const [cx, cy, k] of [[ax, ay, 0], [bx, by, 1]] as const) {
        m.pos.push(p.x + (fr.x.x * cx + fr.y.x * cy) * h, p.y + (fr.x.y * cx + fr.y.y * cy) * h, p.z + (fr.x.z * cx + fr.y.z * cy) * h);
        m.nor.push(nn.x, nn.y, nn.z);
        m.uv.push((rect[0] + (cum[i] / len) * rect[2]) / A, 1 - (rect[1] + ((f + k) / 4) * rect[3]) / A);
        m.duv.push(cum[i], (f + k) * size);
      }
    });
    for (let i = 0; i < path.length - 1; i++) {
      const v0 = base + i * 2, v1 = v0 + 1, v2 = v0 + 2, v3 = v0 + 3;
      m.idx.push(v0, v1, v2, v1, v3, v2);
    }
  }
}

/** Where each of the four feet has ended up (metres off true, along the stand and across it) and how far up the leg is kinked. */
const LEG_WEAR: readonly (readonly [number, number, number])[] = [[0.012, 0.016, 0.17], [-0.004, -0.007, 0.0], [0.006, -0.012, 0.11], [-0.015, 0.009, 0.22]];

const panelMatrix = (s: number) => {
  const A = AFRAME, H = A.leg + A.h + 0.03, top = H * Math.cos(A.spread);
  return new THREE.Matrix4().makeTranslation(0, top, 0).multiply(new THREE.Matrix4().makeRotationX(-s * A.spread)).multiply(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI)).multiply(T(0, -H, 0.012));
};

/** The bowed clear cover sheets of both faces (their own part: it only adds reflections). */
function aFrameCover(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const A = AFRAME;
  if (q === 2) return m.build();
  for (const s of [1, -1]) {
    const from = m.vertexCount;
    const nx = q === 0 ? 10 : 3, ny = q === 0 ? 14 : 4;
    const w = A.w - 0.004, h = A.h - 0.004;
    // held flat under the four lips, bowed out 4.5 mm in the middle, with the slow ripple a rolled sheet keeps
    m.grid(nx, ny, (u, v, out) => {
      const pin = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.7) * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.7);
      out.set((u - 0.5) * w, A.leg + 0.002 + v * h, 0.0056 + 0.0045 * pin + 0.0009 * pin * Math.sin(v * 9.5 + (s > 0 ? 0.6 : 2.1)) * Math.cos(u * 4.2 + 0.4));
    }, SHOPSIGN_RECTS.cover, w, h);
    m.transform(from, panelMatrix(s));
  }
  return m.build();
}

function aFrame(q: Q, rail = false): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SHOPSIGN_RECTS, A = AFRAME;
  const H = A.leg + A.h + 0.03, top = H * Math.cos(A.spread);
  const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const ow = A.w / 2 + SNAP_W - SNAP_LAP, y0 = A.leg - (SNAP_W - SNAP_LAP), y1 = A.leg + A.h + (SNAP_W - SNAP_LAP);
  for (const s of [1, -1]) {
    const from = m.vertexCount;
    // poster on the back sheet
    m.quad(V3(-A.w / 2, A.leg, 0.004), V3(A.w / 2, A.leg, 0.004), V3(A.w / 2, A.leg + A.h, 0.004), V3(-A.w / 2, A.leg + A.h, 0.004), s > 0 ? R.poster : R.posterB);
    if (q === 2) {
      // far: one flat frame round the poster, and the back
      const fr = (x0: number, x1: number, ya: number, yb: number) => m.quad(V3(x0, ya, 0.012), V3(x1, ya, 0.012), V3(x1, yb, 0.012), V3(x0, yb, 0.012), R.snap);
      fr(-ow, ow, y0, A.leg); fr(-ow, ow, A.leg + A.h, y1); fr(-ow, -A.w / 2, A.leg, A.leg + A.h); fr(A.w / 2, ow, A.leg, A.leg + A.h);
      m.quad(V3(ow, y0, 0), V3(-ow, y0, 0), V3(-ow, y1, 0), V3(ow, y1, 0), R.back);
    } else {
      // four snap profiles, mitred; no two joints quite alike
      const strip = (k: number): Rect => [R.snap[0], R.snap[1] + (k * R.snap[3]) / 4, R.snap[2], R.snap[3] / 4];
      const X = V3(1, 0, 0), Y = V3(0, 1, 0), Zv = V3(0, 0, 1);
      const wear = s > 0
        ? [{ gap: 0.00016, lift: [0, 0.0006], dz: 0 }, { gap: 0.00012, lift: [0, 0], dz: 0.00035 }, { gap: 0.0002, lift: [0.0014, 0], dz: -0.0002 }, { gap: 0.0001, lift: [0, 0], dz: 0.00015 }]
        : [{ gap: 0.00012, lift: [0, 0], dz: 0.0002 }, { gap: 0.00022, lift: [0.0009, 0], dz: -0.00025 }, { gap: 0.00014, lift: [0, 0], dz: 0.0003 }, { gap: 0.00018, lift: [0, 0.0011], dz: 0 }];
      const bars: [THREE.Vector3, THREE.Vector3, THREE.Vector3, number][] = [
        [V3(-ow, y0, 0), X, Y, 2 * ow], [V3(ow, y0, 0), Y, X.clone().negate(), y1 - y0], [V3(ow, y1, 0), X.clone().negate(), Y.clone().negate(), 2 * ow], [V3(-ow, y1, 0), Y.clone().negate(), X, y1 - y0],
      ];
      bars.forEach(([o, U, Vv, len], k) => snapBar(m, o, U, Vv, Zv, len, strip(k), R.corner, q, { ...(wear[k] as { gap: number; lift: [number, number]; dz: number }), flipU: s < 0 }));
      // back sheet (seen from behind and through the joints) and two stiffening rails
      m.quad(V3(ow, y0, 0), V3(-ow, y0, 0), V3(-ow, y1, 0), V3(ow, y1, 0), R.back);
      if (q === 0) m.quad(V3(-ow, y0, 0.0002), V3(ow, y0, 0.0002), V3(ow, y1, 0.0002), V3(-ow, y1, 0.0002), R.corner);
      if (q === 0) for (const y of [A.leg + 0.1, A.leg + A.h - 0.1]) rbox(m, 2 * ow - 0.05, 0.02, 0.012, 0.002, R.leg, T(0, y, -0.007), { seg: 1 });
    }
    m.transform(from, panelMatrix(s));
  }
  // legs: 25 mm square tube from each foot up behind the frame to the hinge; splayed and kinked by use
  [1, -1].forEach((s, si) => [-1, 1].forEach((sx, xi) => {
    const M = panelMatrix(s), wear = LEG_WEAR[si * 2 + xi];
    const x = sx * (ow - 0.0125);
    const at = (y: number) => V3(x, y, -0.0135).applyMatrix4(M);
    const foot = at(0).add(V3(wear[1], 0, wear[0] * s));
    foot.y = 0.004;
    const path = q === 2 || wear[2] === 0 ? [foot, at(H - 0.004)] : [foot, at(wear[2]).add(V3(wear[1] * 0.2, 0, wear[0] * s * 0.2)), at(A.leg - 0.01), at(H - 0.004)];
    if (q === 2) {
      const a = path[0], b = path[1], w = V3(0.0125, 0, 0);
      m.quad(a.clone().sub(w), a.clone().add(w), b.clone().add(w), b.clone().sub(w), R.leg);
      return;
    }
    squareTube(m, path, 0.025, R.leg, V3(1, 0, 0));
    // rubber foot, turned with its leg
    if (q === 0) rbox(m, 0.033, 0.024, 0.036, 0.005, R.foot, RT(foot.x, 0.012, foot.z, 0, wear[0] * 6, 0), { seg: 2 });
    else squareTube(m, [V3(foot.x, 0, foot.z), V3(foot.x, 0.024, foot.z)], 0.034, R.foot, V3(1, 0, 0));
  }));
  if (rail) {
    // the black stand of lamp_post_1.jpg: each frame's legs joined by a tube rail along the ground
    for (const s of [1, -1]) {
      const M = panelMatrix(s);
      const a = new THREE.Vector3(-(ow - 0.0125), 0, -0.0135).applyMatrix4(M), b = new THREE.Vector3(ow - 0.0125, 0, -0.0135).applyMatrix4(M);
      a.y = b.y = 0.0145;
      if (q === 2) {
        const up = new THREE.Vector3(0, 0.0125, 0);
        m.quad(a.clone().sub(up), b.clone().sub(up), b.clone().add(up), a.clone().add(up), R.leg);
      } else squareTube(m, [a, b], 0.025, R.leg, new THREE.Vector3(0, 1, 0));
    }
  }
  if (q < 2) {
    // hinges at the top, and a folding stay each side with its rivets
    for (const sx of [-1, 1]) {
      const x = sx * (ow - 0.0125);
      if (q === 0) {
        const f = m.vertexCount;
        lathe(m, [[0.006, -0.02, 's'], [0.006, 0.02, 's'], [0.0005, 0.02]], R.hinge, { seg: 10, sub: 1 });
        m.transform(f, RT(x - 0.02, top + 0.004, 0, 0, 0, -Math.PI / 2));
        rbox(m, 0.03, 0.018, 0.05, 0.003, R.hinge, T(x, top + 0.002, 0), { seg: 1 });
      }
      // the stay sits at about 40 per cent of the stand's height (lamp_post_3.jpg: both stands)
      const sl = 0.6 * H;
      const ys = top - sl * Math.cos(A.spread), zs = sl * Math.sin(A.spread) + 0.002;
      const a = new THREE.Vector3(x + sx * 0.0145, ys, zs), b = new THREE.Vector3(x + sx * 0.0145, ys, -zs), mid = new THREE.Vector3(x + sx * 0.0145, ys + 0.012, 0);
      if (q === 0) {
        bar(m, a, mid, 0.014, 0.003, R.stay, new THREE.Vector3(sx, 0, 0));
        bar(m, mid, b, 0.014, 0.003, R.stay, new THREE.Vector3(sx, 0, 0));
      } else {
        // street level: the stay as one flat strip seen from outside
        const up = new THREE.Vector3(0, 0.007, 0);
        if (sx > 0) m.quad(a.clone().sub(up), b.clone().sub(up), b.clone().add(up), a.clone().add(up), R.stay);
        else m.quad(b.clone().sub(up), a.clone().sub(up), a.clone().add(up), b.clone().add(up), R.stay);
      }
      if (q === 0) for (const p of [a, mid, b]) {
        const f = m.vertexCount;
        lathe(m, [[0.0045, 0, 's'], [0.0045, 0.0015], [0.003, 0.003], [0.0005, 0.0033]], R.bolt, { seg: 10, sub: 1 });
        m.transform(f, RT(p.x + sx * 0.0015, p.y, p.z, 0, 0, -sx * Math.PI / 2));
      }
    }
  }
  return m.build();
}

function hangSign(q: Q): { body: THREE.BufferGeometry; faces: THREE.BufferGeometry } {
  const m = new Mesher(), f = new Mesher();
  const R = SHOPSIGN_RECTS, S = HSIGN, cx = S.off + S.w / 2;
  rbox(m, S.w, S.h, S.d, q === 2 ? 0.002 : 0.018, R.body, T(cx, 0, 0), { seg: q === 0 ? 3 : 1 });
  // faces: printed acrylic set in 25 mm from the frame edge; the print reads up the rect's width
  for (const s of [1, -1]) {
    const z = s * (S.d / 2 + 0.001), hw = S.w / 2 - 0.025, hh = S.h / 2 - 0.025;
    // a = bottom corner on the reader's right, so the rect's u runs up the sign
    f.quad(new THREE.Vector3(cx + s * hw, -hh, z), new THREE.Vector3(cx + s * hw, hh, z), new THREE.Vector3(cx - s * hw, hh, z), new THREE.Vector3(cx - s * hw, -hh, z), R.face);
  }
  if (q < 2) {
    // cap plate, two arms to wall plates, anchor bolts, conduit from the wall to the top of the box
    rbox(m, S.w + 0.07, 0.012, S.d + 0.07, 0.003, R.cap, T(cx, S.h / 2 + 0.006, 0), { seg: 1 });
    for (const y of [0.62, -0.62]) {
      rbox(m, S.off + 0.02, 0.04, 0.04, 0.004, R.arm, T((S.off + 0.02) / 2, y, 0), { seg: 1 });
      rbox(m, 0.008, 0.14, 0.14, 0.002, R.plate, T(0.004, y, 0), { seg: 1 });
      rbox(m, 0.008, 0.1, 0.1, 0.002, R.plate, T(S.off - 0.004, y, 0), { seg: 1 });
      if (q === 0) for (const sy of [-1, 1]) for (const sz of [-1, 1]) hexBolt(m, 0.017, 0.008, R.bolt, RT(0.008, y + sy * 0.05, sz * 0.05, 0, 0, -Math.PI / 2), { washer: 0.014, stud: 0.008 });
    }
    if (q === 0) {
      const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0.005, 0.95, 0.05), new THREE.Vector3(0.1, 1.02, 0.05), new THREE.Vector3(S.off + 0.03, 1.0, 0.04), new THREE.Vector3(S.off + 0.08, S.h / 2 + 0.012, 0.03)]);
      m.geo(new THREE.TubeGeometry(path, 16, 0.01, 8, false), R.conduit, 0.5);
    }
  }
  return { body: m.build(), faces: f.build() };
}

const cache = new Map<string, unknown>();
const memo = <X>(k: string, f: () => X): X => (cache.has(k) ? (cache.get(k) as X) : (cache.set(k, f()), cache.get(k) as X));
export const aFrameGeometry = (q: Q, rail = false) => memo('a' + q + rail, () => aFrame(q, rail));
export const aFrameCoverGeometry = (q: Q) => memo('c' + q, () => aFrameCover(q));
export const hangSignGeometry = (q: Q) => memo('h' + q, () => hangSign(q));

const mat = (q: Q) => objectMaterial({ set: 'ssigns', finish: 'powder', level: q, detailStrength: 0.5, farRoughness: 0.5 });

/**
 * The cover sheet: clear anti-glare PVC. It is drawn after the poster and only adds what it
 * reflects (black base colour, additive): the sky and sun through the scene's environment with the
 * standard Fresnel term, so it is faint face on and strong at a grazing angle, and the bow in the
 * sheet bends the reflection. Roughness (smears, scuffs) and fine relief come from its atlas cell.
 */
let coverMats: THREE.MeshStandardMaterial[] | null = null;
function coverMat(q: Q): THREE.MeshStandardMaterial {
  if (!coverMats) {
    coverMats = ([0, 1] as const).map((lv) => {
      // (detailStrength a hair off the frame's, so the shared cache hands back a material of its own)
      const m = objectMaterial({ set: 'ssigns', finish: 'plastic', level: lv, detailStrength: 0.201, detailRough: 0.18 });
      m.color.set('#000000');
      m.transparent = true;
      m.blending = THREE.AdditiveBlending;
      m.depthWrite = false;
      // two faces of the sheet and the gloss of the print under it reflect: about twice one surface
      m.envMapIntensity = 1.7;
      m.name = `obj:ssigns:cover:L${lv}`;
      return m;
    });
  }
  return coverMats[Math.min(1, q)];
}

/** `rail`: the legs of each frame joined by a rail along the ground (the black stand in lamp_post_1.jpg). */
export function buildAFrame(o: { rail?: boolean } = {}): DetailObject {
  const lod = (q: Q) => {
    const parts: Part[] = [{ name: 'aframe', geometry: aFrameGeometry(q, !!o.rail), material: mat(q) }];
    if (q < 2) parts.push({ name: 'aframeCover', geometry: aFrameCoverGeometry(q), material: coverMat(q), castShadow: false });
    return new ObjectLod(parts);
  };
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [8, 26], setNight() {} };
}

let faceMat: THREE.MeshStandardMaterial | null = null;
export function buildHangSign(): DetailObject {
  if (!faceMat) {
    const map = loadTexture(OBJECT_TEX_DIR + 'ssigns_a.webp');
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    faceMat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.06, roughness: 0.22, metalness: 0 });
    faceMat.name = 'obj:ssigns:face';
  }
  const lod = (q: Q) => {
    const g = hangSignGeometry(q);
    const parts: Part[] = [{ name: 'hsign', geometry: g.body, material: mat(q) }, { name: 'hsignFace', geometry: g.faces, material: faceMat!, castShadow: false }];
    return new ObjectLod(parts);
  };
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [14, 45], setNight(n: boolean) { faceMat!.emissiveIntensity = n ? 1.4 : 0.06; } };
}
