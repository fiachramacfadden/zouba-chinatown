import * as THREE from 'three';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, RT, T, type DetailObject, type Part, type Rect } from './kit';
import { objectMaterial, OBJECT_TEX_DIR } from './materials';

/**
 * Shop-front signs, from the Pagoda St photographs (docs/objects/REFS.md, object 7):
 *  - A-frame menu board: two snap-frame poster panels (mitred aluminium profile, rounded corner
 *    pieces) on square-tube legs with rubber feet, hinged at the top, held open by a folding flat
 *    stay each side. One face is a bilingual menu, the other the day's set meals.
 *  - hanging shop sign: a vertical light box (aluminium frame, two printed acrylic faces, a cap
 *    plate) held off the wall by two square-tube arms on bolted plates, with its supply conduit.
 * Local frames: A-frame centred on the ground, faces towards +z and -z. Hanging sign: the wall is
 * the plane x = 0, the sign projects along +x, its faces look along +z and -z, y = 0 is mid-height.
 *
 * Triangles (measured): A-frame LOD 0 7,096 / LOD 1 2,600 / LOD 2 220; hanging sign 3,140 / 868 / 112.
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
  back: [728, 220, 296, 320],
  face: [0, 544, 1024, 270],
  body: [0, 818, 700, 120],
  cap: [704, 818, 320, 100],
  arm: [0, 942, 500, 80],
  plate: [504, 942, 120, 80],
  conduit: [628, 942, 200, 40],
} satisfies Record<string, Rect>;
export const AFRAME = { w: 0.6, h: 0.9, leg: 0.28, spread: 0.3 };
export const HSIGN = { w: 0.5, h: 1.9, d: 0.16, off: 0.35 };
type Q = 0 | 1 | 2;

function bar(m: Mesher, a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, rect: Rect, out: THREE.Vector3) {
  const dir = b.clone().sub(a);
  const mm = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.clone().normalize(), out);
  mm.setPosition(a.clone().add(b).multiplyScalar(0.5));
  rbox(m, w, t, dir.length(), 0.0012, rect, mm, { seg: 1 });
}

function aFrame(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SHOPSIGN_RECTS, A = AFRAME;
  const H = A.leg + A.h + 0.03, top = H * Math.cos(A.spread);
  for (const s of [1, -1]) {
    const from = m.vertexCount;
    const fw = 0.03; // snap-frame profile width
    // poster under its clear cover
    m.quad(new THREE.Vector3(-A.w / 2, A.leg, 0.006), new THREE.Vector3(A.w / 2, A.leg, 0.006), new THREE.Vector3(A.w / 2, A.leg + A.h, 0.006), new THREE.Vector3(-A.w / 2, A.leg + A.h, 0.006), s > 0 ? R.poster : R.posterB);
    if (q === 2) {
      rbox(m, A.w + 0.06, H, 0.02, 0.001, R.back, T(0, H / 2, -0.008), { seg: 1 });
    } else {
      // snap frame: four profile bars, rounded corner pieces
      rbox(m, A.w + fw * 2 - 0.02, fw, 0.016, 0.006, R.frame, T(0, A.leg - fw / 2 + 0.004, 0.004), { seg: q === 0 ? 2 : 1 });
      rbox(m, A.w + fw * 2 - 0.02, fw, 0.016, 0.006, R.frame, T(0, A.leg + A.h + fw / 2 - 0.004, 0.004), { seg: q === 0 ? 2 : 1 });
      for (const sx of [-1, 1]) {
        rbox(m, fw, A.h - 0.01, 0.016, 0.006, R.frame, T(sx * (A.w / 2 + fw / 2 - 0.004), A.leg + A.h / 2, 0.004), { seg: q === 0 ? 2 : 1 });
        if (q === 0) for (const sy of [0, 1]) {
          const f = m.vertexCount;
          lathe(m, [[0.019, 0, 's'], [0.019, 0.012], [0.016, 0.017], [0.0005, 0.018]], R.corner, { seg: 16, sub: 2 });
          m.transform(f, RT(sx * (A.w / 2 + 0.011), A.leg - 0.011 + sy * (A.h + 0.022), -0.004, Math.PI / 2, 0, 0));
        }
        // leg: 22 mm square tube from the ground to the hinge, behind the frame; rubber foot
        rbox(m, 0.022, H - 0.004, 0.022, 0.003, R.leg, T(sx * (A.w / 2 + 0.006), H / 2 + 0.002, -0.016), { seg: 1 });
        rbox(m, 0.03, 0.022, 0.034, 0.005, R.foot, T(sx * (A.w / 2 + 0.006), 0.011, -0.016), { seg: q === 0 ? 2 : 1 });
      }
      // back sheet and two cross rails
      m.quad(new THREE.Vector3(A.w / 2, A.leg, -0.005), new THREE.Vector3(-A.w / 2, A.leg, -0.005), new THREE.Vector3(-A.w / 2, A.leg + A.h, -0.005), new THREE.Vector3(A.w / 2, A.leg + A.h, -0.005), R.back);
      for (const y of [A.leg + 0.1, A.leg + A.h - 0.1]) rbox(m, A.w, 0.02, 0.012, 0.002, R.leg, T(0, y, -0.012), { seg: 1 });
    }
    m.transform(from, new THREE.Matrix4().makeTranslation(0, top, 0).multiply(new THREE.Matrix4().makeRotationX(-s * A.spread)).multiply(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI)).multiply(T(0, -H, 0.012)));
  }
  if (q < 2) {
    // hinges at the top, and a folding stay each side with its rivets
    for (const sx of [-1, 1]) {
      const x = sx * (A.w / 2 + 0.006);
      if (q === 0) {
        const f = m.vertexCount;
        lathe(m, [[0.006, -0.02, 's'], [0.006, 0.02, 's'], [0.0005, 0.02]], R.hinge, { seg: 10, sub: 1 });
        m.transform(f, RT(x - 0.02, top + 0.004, 0, 0, 0, -Math.PI / 2));
        rbox(m, 0.03, 0.018, 0.05, 0.003, R.hinge, T(x, top + 0.002, 0), { seg: 1 });
      }
      const ys = top - (H - 0.62) * Math.cos(A.spread), zs = (H - 0.62) * Math.sin(A.spread) + 0.004;
      const a = new THREE.Vector3(x + sx * 0.014, ys, zs), b = new THREE.Vector3(x + sx * 0.014, ys, -zs), mid = new THREE.Vector3(x + sx * 0.014, ys + 0.012, 0);
      bar(m, a, mid, 0.014, 0.003, R.stay, new THREE.Vector3(sx, 0, 0));
      bar(m, mid, b, 0.014, 0.003, R.stay, new THREE.Vector3(sx, 0, 0));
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
export const aFrameGeometry = (q: Q) => memo('a' + q, () => aFrame(q));
export const hangSignGeometry = (q: Q) => memo('h' + q, () => hangSign(q));

const mat = (q: Q) => objectMaterial({ set: 'ssigns', finish: 'powder', level: q, detailStrength: 0.5, farRoughness: 0.5 });
export function buildAFrame(): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name: 'aframe', geometry: aFrameGeometry(q), material: mat(q) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [10, 32], setNight() {} };
}

let faceMat: THREE.MeshStandardMaterial | null = null;
export function buildHangSign(): DetailObject {
  if (!faceMat) {
    const map = new THREE.TextureLoader().load(OBJECT_TEX_DIR + 'ssigns_a.webp');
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
