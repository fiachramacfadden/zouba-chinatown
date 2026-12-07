/**
 * Slim rectangular acetate glasses (tortoiseshell by default) fitted to a Rocketbox head from its eye bones:
 * 50 x 27 mm lenses, an 18 mm bridge, 5 degrees of wrap, temples running back to the ears. Geometry, the
 * frame texture (painted in code) and the materials are shared; each wearer adds two meshes on the Head bone.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const LENS_W = 0.05;
const LENS_H = 0.027;
const RIM = 0.0032; // frame face width around the lens
const DEPTH = 0.0036; // acetate thickness
const BRIDGE = 0.018;

function roundRect(s: THREE.Path, cx: number, cy: number, w: number, h: number, r: number, bottomR: number) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  s.moveTo(x0 + bottomR, y0);
  s.lineTo(x1 - bottomR, y0);
  s.quadraticCurveTo(x1, y0, x1, y0 + bottomR);
  s.lineTo(x1, y1 - r);
  s.quadraticCurveTo(x1, y1, x1 - r, y1);
  s.lineTo(x0 + r, y1);
  s.quadraticCurveTo(x0, y1, x0, y1 - r);
  s.lineTo(x0, y0 + bottomR);
  s.quadraticCurveTo(x0, y0, x0 + bottomR, y0);
}

/** UVs from position (metres -> texture repeats about every 4 cm). */
function planarUv(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) * 25 + p.getZ(i) * 25;
    uv[i * 2 + 1] = p.getY(i) * 25;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

let FRAME: THREE.BufferGeometry | null = null;
let LENS: THREE.BufferGeometry | null = null;

/** Frame and lens geometry in a frame where the lens centres sit at (+-half IPD, 0, 0) and +z is forward. */
function geometry(): { frame: THREE.BufferGeometry; lens: THREE.BufferGeometry } {
  if (FRAME && LENS) return { frame: FRAME, lens: LENS };
  const half = (LENS_W + BRIDGE) / 2; // lens centre from the nose line
  const parts: THREE.BufferGeometry[] = [];
  const lenses: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const outer = new THREE.Shape();
    roundRect(outer, 0, 0, LENS_W + RIM * 2, LENS_H + RIM * 2, 0.006, 0.011);
    const hole = new THREE.Path();
    roundRect(hole, 0, 0, LENS_W, LENS_H, 0.0045, 0.009);
    outer.holes.push(hole);
    const rim = new THREE.ExtrudeGeometry(outer, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0005, bevelSegments: 2, curveSegments: 6 });
    rim.translate(0, 0, -DEPTH / 2);
    const lensShape = new THREE.Shape();
    roundRect(lensShape, 0, 0, LENS_W + 0.0006, LENS_H + 0.0006, 0.0045, 0.009);
    const lens = new THREE.ShapeGeometry(lensShape, 6);
    // Wrap: each lens turns 5 degrees about its inner edge so the outer edge comes back toward the temple.
    const wrap = new THREE.Matrix4().makeRotationY(side * -0.09);
    const at = new THREE.Matrix4().makeTranslation(side * half, 0, 0);
    rim.applyMatrix4(wrap).applyMatrix4(at);
    lens.applyMatrix4(wrap).applyMatrix4(at);
    parts.push(rim.toNonIndexed());
    lenses.push(lens);
    // Temple: from the hinge block at the outer top corner straight back to the ear, dipping 6 mm at the end.
    const hingeX = side * (half + (LENS_W / 2 + RIM) * Math.cos(0.09));
    const hingeZ = -(LENS_W / 2 + RIM) * Math.sin(0.09) - 0.002;
    const hinge = new THREE.BoxGeometry(0.004, 0.007, 0.008).translate(hingeX - side * 0.001, LENS_H / 2 - 0.002, hingeZ - 0.003);
    parts.push(hinge.toNonIndexed());
    const len = 0.1;
    const temple = new THREE.BoxGeometry(0.0022, 0.0042, len, 1, 1, 8);
    const tp = temple.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const t = (tp.getZ(i) + len / 2) / len; // 0 back .. 1 front
      const back = 1 - t;
      tp.setY(i, tp.getY(i) - Math.max(0, back - 0.7) * 0.03); // drop over the ear
      tp.setX(i, tp.getX(i) + side * back * 0.004); // splay out to the head's width
    }
    temple.computeVertexNormals();
    temple.translate(hingeX + side * 0.0012, LENS_H / 2 - 0.002, hingeZ - 0.007 - len / 2);
    parts.push(temple.toNonIndexed());
  }
  // Bridge: a short flattened arch between the rims, a little above centre.
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-BRIDGE / 2 - 0.001, 0.004, 0),
    new THREE.Vector3(0, 0.0085, 0.001),
    new THREE.Vector3(BRIDGE / 2 + 0.001, 0.004, 0),
  );
  const bridge = new THREE.TubeGeometry(curve, 8, 0.0019, 6, false);
  bridge.scale(1, 1, 1.6);
  parts.push(bridge.toNonIndexed());
  for (const g of parts) { g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals(); }
  FRAME = planarUv(mergeGeometries(parts)!);
  LENS = mergeGeometries(lenses)!;
  return { frame: FRAME, lens: LENS };
}

/** Tortoiseshell acetate: amber and honey patches in a deep brown, painted once. */
function tortoiseTexture(): THREE.Texture {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2a1408';
  g.fillRect(0, 0, N, N);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const blob = (col: string, n: number, rmin: number, rmax: number, a: number) => {
    for (let i = 0; i < n; i++) {
      const x = r() * N, y = r() * N, rad = rmin + r() * (rmax - rmin);
      for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
        gr.addColorStop(0, col.replace('A', String(a)));
        gr.addColorStop(1, col.replace('A', '0'));
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(x + dx, y + dy, rad * (0.6 + r()), rad, r() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
    }
  };
  blob('rgba(120,58,18,A)', 40, 10, 34, 0.75);
  blob('rgba(176,98,34,A)', 34, 5, 16, 0.7);
  blob('rgba(214,150,70,A)', 18, 2, 7, 0.55);
  blob('rgba(18,8,4,A)', 30, 4, 14, 0.7);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const MATS = new Map<string, { frame: THREE.Material; lens: THREE.Material }>();
function materials(tint: string) {
  let m = MATS.get(tint);
  if (!m) {
    const frame = new THREE.MeshPhysicalMaterial({
      map: tortoiseTexture(), color: tint, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, name: 'zb_glasses',
    });
    const lens = new THREE.MeshPhysicalMaterial({
      color: '#ffffff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false,
      specularIntensity: 1, envMapIntensity: 1.4, side: THREE.DoubleSide, name: 'zb_lens',
    });
    m = { frame, lens };
    MATS.set(tint, m);
  }
  return m;
}

/**
 * Puts the glasses on a Rocketbox model in its rest pose. Lenses sit 25 mm in front of the eyeball centres,
 * their optical centres 2 mm above the pupils, the bridge on the nose. Returns false if the rig has no eyes.
 */
export function attachRectGlasses(model: THREE.Object3D, tint = '#ffffff'): boolean {
  model.updateMatrixWorld(true);
  const head = model.getObjectByName('Head');
  const le = model.getObjectByName('Bip01_LEye');
  const re = model.getObjectByName('Bip01_REye');
  if (!head || !le || !re) return false;
  // Model axes (+z forward) with the head's position, metres.
  const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  model.matrixWorld.decompose(new THREE.Vector3(), q, sc);
  const want = new THREE.Matrix4().compose(head.getWorldPosition(pos), q, new THREE.Vector3(1, 1, 1));
  const holder = new THREE.Object3D();
  holder.name = 'glasses';
  holder.matrixAutoUpdate = false;
  holder.matrix.copy(new THREE.Matrix4().copy(head.matrixWorld).invert().multiply(want));
  head.add(holder);
  holder.updateMatrixWorld(true);
  const a = holder.worldToLocal(le.getWorldPosition(new THREE.Vector3()));
  const b = holder.worldToLocal(re.getWorldPosition(new THREE.Vector3()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const { frame, lens } = geometry();
  const mats = materials(tint);
  const ipd = Math.abs(a.x - b.x);
  for (const [g, m] of [[frame, mats.frame], [lens, mats.lens]] as const) {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(mid.x, mid.y + 0.002, mid.z + 0.025);
    // Frames come in sizes: widen slightly for wide-set eyes (the geometry assumes 68 mm between centres).
    mesh.scale.setScalar(THREE.MathUtils.clamp(ipd / 0.062, 0.94, 1.08));
    mesh.rotation.x = 0.1; // pantoscopic tilt
    mesh.castShadow = false;
    mesh.renderOrder = m === mats.lens ? 2 : 0;
    holder.add(mesh);
  }
  return true;
}
