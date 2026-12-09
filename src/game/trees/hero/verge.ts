import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, fbm3 } from './rng';
import type { Bole } from './barkMesh';

// The ground a street tree stands in, in the tree's frame (y = 0 the footpath level, road along
// x at +z): a grass verge (NParks / LTA: about 2 m between carriageway and footpath), its precast
// concrete kerb on the road side and a concrete edge strip on the footpath side, footpath slabs,
// the soil raised over the surface roots, bare compacted earth round the foot, leaf litter and
// fallen pods. Where a root runs under the kerb or the slabs they are heaved and tilted.

export interface VergeOpts {
  /** verge from z0 (footpath edge) to z1 (kerb face), metres; tree at z = 0 */
  z0: number;
  z1: number;
  /** length along the road (m) */
  length: number;
  /** kerb height over the road */
  kerbH: number;
  /** footpath width beyond the edge strip */
  footpath: number;
  seed: number;
  /** leaf litter: a leaf geometry and material to scatter (fallen leaflets) */
  litter?: { geo: THREE.BufferGeometry; mat: THREE.Material; count: number };
  /** grass blade count (0 for none) */
  blades?: number;
}

function canvasTex(S: number, draw: (g: CanvasRenderingContext2D, S: number) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  draw(c.getContext('2d')!, S);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

/** height of the ground over the roots: soil heaves a few cm along each root */
export function rootHeave(bole: Bole, x: number, z: number) {
  const r = Math.hypot(x, z);
  const th = Math.atan2(z, x);
  let h = 0;
  for (const L of bole.lobes) {
    let d = Math.abs(((th - L.theta + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const lat = d * r; // lateral distance from the root line
    const along = Math.max(0, 1 - r / (3.2 + L.reach * 2));
    h = Math.max(h, 0.07 * along * Math.exp(-(lat * lat) / 0.12));
  }
  // the root plate: a low mound round the foot
  return h + 0.06 * Math.exp(-(r * r) / 1.4);
}

export function buildVerge(bole: Bole, o: VergeOpts): THREE.Group {
  const g = new THREE.Group();
  g.name = 'heroVerge';
  const r = rng(o.seed * 3.3 + 9);
  const L = o.length;
  // ---- soil and grass: one displaced grid with a painted lawn / earth texture
  const lawn = canvasTex(1024, (c, S) => {
    const id = c.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = (y * S + x) * 4;
        const n = fbm3(x * 0.05, y * 0.05, 1.7, 3), f = Math.random();
        // cow grass: broad short blades, mixed greens, a little thatch
        const th = f > 0.86 ? 1 : 0;
        id.data[k] = 74 + n * 34 + th * 62 + f * 20;
        id.data[k + 1] = 92 + n * 30 + th * 40 + f * 22;
        id.data[k + 2] = 46 + n * 16 + th * 26;
        id.data[k + 3] = 255;
      }
    c.putImageData(id, 0, 0);
  });
  lawn.repeat.set(L / 1.2, (o.z1 - o.z0) / 1.2);
  const nx = Math.ceil(L / 0.08), nz = Math.ceil((o.z1 - o.z0) / 0.08);
  const ground = new THREE.PlaneGeometry(L, o.z1 - o.z0, nx, nz);
  ground.rotateX(-Math.PI / 2);
  ground.translate(0, 0, (o.z0 + o.z1) / 2);
  const gp = ground.attributes.position as THREE.BufferAttribute;
  const col: number[] = [];
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i);
    const edge = Math.min(z - o.z0, o.z1 - z);
    // the verge sits a little below the kerb top and edge strip; soil heaves over the roots
    const y = -0.03 + Math.min(0.02, edge * 0.05) + rootHeave(bole, x, z) + fbm3(x * 0.7, z * 0.7, 3.3, 2) * 0.012;
    gp.setY(i, y);
    // bare compacted earth round the foot and along the trodden footpath edge; worn, patchy grass
    const rr = Math.hypot(x, z);
    const bare = Math.min(1, Math.max(0, 1.6 - rr * 0.9) + Math.max(0, 0.4 - (z - o.z0)) * 1.5 + Math.max(0, fbm3(x * 0.9, z * 0.9, 9, 3) * 2.2 - 0.6));
    const e = [0.46 + fbm3(x * 3, z * 3, 5, 2) * 0.1, 0.36, 0.26];
    const gr = [1, 1, 1];
    col.push(gr[0] + (e[0] / 0.3 - gr[0]) * bare, gr[1] + (e[1] / 0.42 - gr[1]) * bare, gr[2] + (e[2] / 0.18 - gr[2]) * bare);
  }
  ground.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  ground.computeVertexNormals();
  const groundMesh = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ map: lawn, vertexColors: true, roughness: 0.97 }));
  groundMesh.receiveShadow = true;
  groundMesh.name = 'vergeGround';
  g.add(groundMesh);

  // ---- grass blades: short broad cow-grass blades, instanced, thinning on the bare earth
  const nb = o.blades ?? 0;
  if (nb > 0) {
    const blade = new THREE.PlaneGeometry(0.012, 0.07, 1, 2);
    blade.translate(0, 0.035, 0);
    const bp = blade.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getY(i) * bp.getY(i) * 2.5);
    const bm = new THREE.MeshStandardMaterial({ color: '#8a9a68', roughness: 0.85, side: THREE.DoubleSide });
    const im = new THREE.InstancedMesh(blade, bm, nb);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    let k = 0;
    for (let t = 0; t < nb * 3 && k < nb; t++) {
      const x = (r.next() - 0.5) * L, z = o.z0 + 0.15 + r.next() * (o.z1 - o.z0 - 0.3);
      const rr = Math.hypot(x, z);
      if (rr < 1.4 + r.next() * 0.6) continue;
      if (fbm3(x * 0.9, z * 0.9, 9, 3) * 2.2 - 0.6 > r.next()) continue;
      const y = -0.03 + rootHeave(bole, x, z);
      q.setFromEuler(new THREE.Euler(r.gauss() * 0.25, r.next() * 6.28, r.gauss() * 0.25));
      const s = 0.7 + r.next() * 0.7;
      m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
      im.setMatrixAt(k, m4);
      im.setColorAt(k, c.setHSL(0.2 + r.gauss() * 0.025, 0.3 + r.gauss() * 0.08, 0.3 + r.gauss() * 0.06));
      k++;
    }
    im.count = k;
    im.receiveShadow = true;
    im.name = 'vergeGrass';
    g.add(im);
  }

  // ---- concrete: kerb (road side), edge strip (footpath side), footpath slabs
  const concrete = canvasTex(512, (c, S) => {
    const id = c.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = (y * S + x) * 4;
        const n = fbm3(x * 0.03, y * 0.03, 4.4, 4), f = Math.random();
        const v = 150 + n * 40 + (f - 0.5) * 26 - (f > 0.995 ? 60 : 0);
        id.data[k] = v; id.data[k + 1] = v * 0.98; id.data[k + 2] = v * 0.93; id.data[k + 3] = 255;
      }
    c.putImageData(id, 0, 0);
  });
  const cMat = new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.9 });
  const parts: THREE.BufferGeometry[] = [];
  // roots that reach the kerb (or the slabs) lift them: find each root's heave at a point
  const heaveAt = (x: number, z: number) => rootHeave(bole, x, z) * 0.9;
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx: number, rz: number, uvScale = 1) => {
    const b = new THREE.BoxGeometry(w, h, d);
    const uv = b.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * uvScale + x * 0.37, uv.getY(i) * Math.max(h, d) * uvScale + z * 0.29);
    b.rotateX(rx);
    b.rotateZ(rz);
    b.translate(x, y, z);
    parts.push(b);
  };
  // precast kerb units, 1 m long, 0.15 m wide on top, faced to the road
  for (let x = -L / 2; x < L / 2 - 0.01; x += 1.0) {
    const cx = x + 0.5;
    const hv = Math.max(heaveAt(cx - 0.3, o.z1 - 0.1), heaveAt(cx + 0.3, o.z1 - 0.1)) * 1.4;
    const tilt = (heaveAt(cx + 0.4, o.z1) - heaveAt(cx - 0.4, o.z1)) * 0.9;
    box(0.995, o.kerbH + 0.25, 0.16, cx, hv - (o.kerbH + 0.25) / 2 + 0.01, o.z1 + 0.08, -hv * 1.5, tilt);
  }
  // edge strip on the footpath side, 0.1 m
  for (let x = -L / 2; x < L / 2 - 0.01; x += 0.5) {
    const cx = x + 0.25;
    const hv = heaveAt(cx, o.z0) * 1.2;
    box(0.495, 0.2, 0.1, cx, -0.1 + 0.0 + hv, o.z0 - 0.05, hv, 0);
  }
  // footpath: 0.6 x 0.6 m precast slabs (some heaved and tilted by the roots), with joints
  for (let x = -L / 2; x < L / 2 - 0.01; x += 0.6)
    for (let z = o.z0 - 0.1 - 0.6; z > o.z0 - 0.1 - o.footpath - 0.01; z -= 0.6) {
      const cx = x + 0.3, cz = z + 0.3;
      const hv = heaveAt(cx, cz) * 1.6;
      const tx = (heaveAt(cx + 0.25, cz) - heaveAt(cx - 0.25, cz)) * 1.4;
      const tz = (heaveAt(cx, cz + 0.25) - heaveAt(cx, cz - 0.25)) * 1.4;
      box(0.594, 0.08, 0.594, cx, -0.04 + hv + r.gauss() * 0.002, cz, tz, -tx);
    }
  const cg = mergeGeometries(parts.map((p) => p.toNonIndexed()), false)!;
  parts.forEach((p) => p.dispose());
  const cm = new THREE.Mesh(cg, cMat);
  cm.castShadow = cm.receiveShadow = true;
  cm.name = 'vergeConcrete';
  g.add(cm);

  // ---- leaf litter and fallen pods on the verge and the footpath edge
  if (o.litter) {
    const { geo, mat, count } = o.litter;
    const im = new THREE.InstancedMesh(geo, mat, count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < count; i++) {
      const a = r.next() * 6.28, d = Math.sqrt(r.next()) * 4.5;
      const x = Math.cos(a) * d, z = Math.max(o.z0 - 0.6, Math.min(o.z1 - 0.05, Math.sin(a) * d));
      const y = (z > o.z0 ? -0.03 + rootHeave(bole, x, z) : 0.0) + 0.004;
      q.setFromEuler(new THREE.Euler(-Math.PI / 2 + r.gauss() * 0.2, 0, r.next() * 6.28));
      m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.8 + r.next() * 0.4));
      im.setMatrixAt(i, m4);
    }
    im.receiveShadow = true;
    im.name = 'vergeLitter';
    g.add(im);
  }
  return g;
}
