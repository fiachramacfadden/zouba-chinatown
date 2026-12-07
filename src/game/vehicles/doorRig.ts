// Real hinged doors cut out of a vehicle's own meshes. None of the car models has a separate door node
// (the lofted bodies are one shell, the GLB car one "body" mesh), so the door is split out at run time:
// every triangle of the near-LOD meshes (paint, glass, trim) that lies in the door region is clipped
// against the door's outline (front / rear shut lines, sill, roof rail, the A-pillar slope) and the part
// inside moves to a pivot at the hinge line. The car keeps the rest. Closed, the door is exactly the
// triangles it replaced (no overlay, no z-fighting); open, it swings out on its hinge with a lined inner
// face, and the opening shows the cabin.
import * as THREE from 'three';

export interface DoorSpec {
  /** -1 = the car's right (local -x, the driver's side in Singapore), +1 = left. */
  side: -1 | 1;
  /** Front (hinge) edge and rear shut line along the body (local z, +z is forward). */
  hingeZ: number;
  rearZ: number;
  /** Sill and roof rail heights. */
  y0: number;
  y1: number;
  /** Half width of the body at the door (outer skin). */
  halfW: number;
  /** A-pillar slope: the door's front edge above the belt runs from (zBelt, yBelt) back to (zTop, y1). */
  aPillar?: { zBelt: number; yBelt: number; zTop: number };
}

export interface DoorRig {
  pivot: THREE.Group;
  /** The door panels (put them in the LOD's near list so they hide with the rest of the detail). */
  meshes: THREE.Mesh[];
  /** 0 = shut, 1 = fully open (about 65 degrees). */
  setOpen(k: number): void;
  readonly open: number;
  spec: DoorSpec;
}

export const DOOR_OPEN_ANGLE = 1.13; // ~65 degrees

interface Plane { nx: number; ny: number; nz: number; d: number } // keep where n.p <= d

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _box = new THREE.Box3();

/**
 * Split the driver's (or any) door out of a vehicle group. `meshes` are the near-detail meshes to cut
 * (body, glass, trim); null = every plain mesh in the group except wheels. Returns null if nothing of
 * the body lies in the door outline (unknown model).
 */
export function splitDoor(group: THREE.Object3D, spec: DoorSpec, meshes: THREE.Object3D[] | null): DoorRig | null {
  group.updateMatrixWorld(true);
  _inv.copy(group.matrixWorld).invert();
  const list: THREE.Mesh[] = [];
  const consider = (o: THREE.Object3D) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (!m.geometry?.getAttribute('position')) return;
    if (m.userData.zbDoorPart) return;
    // wheels (they carry front / rear flags), shadow-only proxies
    let p: THREE.Object3D | null = m;
    while (p && p !== group) {
      if (p.userData.front !== undefined) return;
      p = p.parent;
    }
    const mat = m.material as THREE.Material & { colorWrite?: boolean };
    if (!Array.isArray(m.material) && mat.colorWrite === false) return;
    list.push(m);
  };
  if (meshes) for (const o of meshes) o.traverse(consider);
  else group.traverse(consider);

  const s = spec.side;
  const xIn = spec.halfW * 0.58; // inboard limit: only the door skin, never the seats
  const planes: Plane[] = [
    { nx: 0, ny: 0, nz: 1, d: spec.hingeZ }, // z <= hinge
    { nx: 0, ny: 0, nz: -1, d: -spec.rearZ }, // z >= rear
    { nx: 0, ny: -1, nz: 0, d: -spec.y0 }, // y >= sill
    { nx: 0, ny: 1, nz: 0, d: spec.y1 }, // y <= roof rail
    { nx: -s, ny: 0, nz: 0, d: -xIn }, // s*x >= xIn
  ];
  if (spec.aPillar) {
    // keep points behind the line (zBelt, yBelt) -> (zTop, y1): n = (0, dz, dy) rotated
    const { zBelt, yBelt, zTop } = spec.aPillar;
    const dy = spec.y1 - yBelt, dz = zTop - zBelt;
    const L = Math.hypot(dy, dz) || 1;
    // normal pointing forward/up away from the door: (0, -dz, dy)/L with sign so the door side is <=
    let ny = -dz / L, nz = dy / L;
    const d0 = ny * yBelt + nz * zBelt;
    // a point well inside the door (low, behind the hinge) must satisfy n.p <= d
    if (ny * (yBelt + 0.01) + nz * (spec.rearZ + 0.05) > d0) {
      ny = -ny;
      nz = -nz;
    }
    planes.push({ nx: 0, ny, nz, d: ny * yBelt + nz * zBelt });
  }

  const doorParts: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; toGroup: THREE.Matrix4 }[] = [];
  let minAbsX = Infinity, maxAbsX = 0;
  for (const mesh of list) {
    const toGroup = new THREE.Matrix4().multiplyMatrices(_inv, mesh.matrixWorld);
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    _box.copy(g.boundingBox!).applyMatrix4(toGroup);
    if (_box.max.z < spec.rearZ || _box.min.z > spec.hingeZ || _box.max.y < spec.y0 || _box.min.y > spec.y1) continue;
    if (s < 0 ? _box.min.x > -xIn : _box.max.x < xIn) continue;
    const res = clipMesh(g, toGroup, planes, s, xIn);
    if (!res) continue;
    mesh.geometry = res.body;
    doorParts.push({ mesh, geo: res.door, toGroup });
    minAbsX = Math.min(minAbsX, res.minAbsX);
    maxAbsX = Math.max(maxAbsX, res.maxAbsX);
  }
  if (!doorParts.length) return null;

  // Hinge on the outer skin at the front edge: the rear edge swings outward.
  const pivot = new THREE.Group();
  pivot.name = 'zbDoor';
  pivot.position.set(s * maxAbsX, 0, spec.hingeZ);
  group.add(pivot);
  const fromPivot = new THREE.Matrix4().makeTranslation(-pivot.position.x, 0, -pivot.position.z);
  const out: THREE.Mesh[] = [];
  let paint: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; toGroup: THREE.Matrix4 } | null = null;
  let paintN = 0;
  for (const dp of doorParts) {
    const m = new THREE.Mesh(dp.geo, dp.mesh.material);
    m.matrixAutoUpdate = false;
    m.matrix.multiplyMatrices(fromPivot, dp.toGroup);
    m.castShadow = dp.mesh.castShadow;
    m.receiveShadow = dp.mesh.receiveShadow;
    m.renderOrder = dp.mesh.renderOrder;
    m.userData.zbDoorPart = true;
    pivot.add(m);
    out.push(m);
    const mat = dp.mesh.material as THREE.Material;
    const n = dp.geo.getAttribute('position').count;
    if (!Array.isArray(dp.mesh.material) && !mat.transparent && n > paintN) {
      paintN = n;
      paint = dp;
    }
  }
  // Inner door card: the outer panel's shape pushed in by the door's thickness, wound the other way,
  // in dark trim (seen when the door stands open).
  if (paint) {
    const inner = paint.geo.clone();
    inner.deleteAttribute('uv');
    inner.deleteAttribute('color');
    const pos = inner.getAttribute('position') as THREE.BufferAttribute;
    const toPivot = new THREE.Matrix4().multiplyMatrices(fromPivot, paint.toGroup);
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(toPivot);
      _p.x -= s * 0.075;
      pos.setXYZ(i, _p.x, _p.y, _p.z);
    }
    for (let i = 0; i < pos.count; i += 3) {
      // swap two corners: faces point into the cabin
      const ax = pos.getX(i + 1), ay = pos.getY(i + 1), az = pos.getZ(i + 1);
      pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
      pos.setXYZ(i + 2, ax, ay, az);
    }
    inner.computeVertexNormals();
    const card = new THREE.Mesh(inner, innerMaterial());
    card.userData.zbDoorPart = true;
    card.receiveShadow = true;
    pivot.add(card);
    out.push(card);
  }
  void minAbsX;

  let openK = 0;
  const rig: DoorRig = {
    pivot,
    meshes: out,
    spec,
    get open() {
      return openK;
    },
    setOpen(k: number) {
      openK = k;
      // the rear edge swings outward: +x side turns negative, -x side positive
      pivot.rotation.y = -s * k * DOOR_OPEN_ANGLE;
    },
  };
  return rig;
}

let innerMat: THREE.MeshStandardMaterial | null = null;
function innerMaterial() {
  return (innerMat ??= new THREE.MeshStandardMaterial({ color: '#4b4d52', roughness: 0.8, metalness: 0.02 }));
}

/**
 * Clip one geometry against the door outline. Triangles away from the door skin (inboard, or facing
 * up / down / fore-aft like roofs and sills) stay with the body untouched. Returns null if no part of
 * the mesh is in the door.
 */
function clipMesh(src: THREE.BufferGeometry, toGroup: THREE.Matrix4, planes: Plane[], side: number, xIn: number) {
  const g = src.index ? src.toNonIndexed() : src;
  const names = Object.keys(g.attributes);
  const attrs = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute);
  const sizes = attrs.map((a) => a.itemSize);
  const stride = sizes.reduce((a, b) => a + b, 0);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const n = pos.count;
  // per-vertex: all attributes packed + group-space position (last 3)
  const S = stride + 3;
  const groups = src.groups.length ? src.groups : null;
  const matOf = (tri: number) => {
    if (!groups) return 0;
    const i0 = tri * 3;
    for (const gr of groups) if (i0 >= gr.start && i0 < gr.start + gr.count) return gr.materialIndex ?? 0;
    return 0;
  };
  // outputs per material index
  const bodyOut = new Map<number, number[]>();
  const doorOut = new Map<number, number[]>();
  const push = (map: Map<number, number[]>, mi: number, poly: Float32Array[]) => {
    let arr = map.get(mi);
    if (!arr) map.set(mi, (arr = []));
    for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) for (let j = 0; j < stride; j++) arr.push(v[j]);
  };
  const vert = (i: number) => {
    const v = new Float32Array(S);
    let o = 0;
    for (let a = 0; a < attrs.length; a++) {
      const at = attrs[a];
      for (let c = 0; c < sizes[a]; c++) v[o++] = at.getComponent(i, c);
    }
    _p.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(toGroup);
    v[stride] = _p.x;
    v[stride + 1] = _p.y;
    v[stride + 2] = _p.z;
    return v;
  };
  const lerpV = (a: Float32Array, b: Float32Array, t: number) => {
    const v = new Float32Array(S);
    for (let j = 0; j < S; j++) v[j] = a[j] + (b[j] - a[j]) * t;
    return v;
  };
  const dist = (v: Float32Array, p: Plane) => p.nx * v[stride] + p.ny * v[stride + 1] + p.nz * v[stride + 2] - p.d;
  let any = false;
  let minAbsX = Infinity, maxAbsX = 0;
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (let t = 0; t < n; t += 3) {
    const mi = matOf(t / 3);
    const tri = [vert(t), vert(t + 1), vert(t + 2)];
    // face normal (group space): only panels facing sideways belong to a door
    e1.set(tri[1][stride] - tri[0][stride], tri[1][stride + 1] - tri[0][stride + 1], tri[1][stride + 2] - tri[0][stride + 2]);
    e2.set(tri[2][stride] - tri[0][stride], tri[2][stride + 1] - tri[0][stride + 1], tri[2][stride + 2] - tri[0][stride + 2]);
    nrm.crossVectors(e1, e2);
    const len = nrm.length();
    const cx = (tri[0][stride] + tri[1][stride] + tri[2][stride]) / 3;
    const sideways = len > 1e-12 && Math.abs(nrm.x / len) > 0.3;
    if (!sideways || side * cx < xIn * 0.9) {
      push(bodyOut, mi, tri);
      continue;
    }
    // Sutherland-Hodgman, plane by plane: what falls outside a plane goes back to the body.
    let poly: Float32Array[] = tri;
    for (const pl of planes) {
      if (poly.length < 3) break;
      const inside: Float32Array[] = [], outside: Float32Array[] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const da = dist(a, pl), db = dist(b, pl);
        if (da <= 0) inside.push(a);
        else outside.push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
          const c = lerpV(a, b, da / (da - db));
          inside.push(c);
          outside.push(c);
        }
      }
      if (outside.length >= 3) push(bodyOut, mi, outside);
      poly = inside;
    }
    if (poly.length >= 3) {
      push(doorOut, mi, poly);
      any = true;
      for (const v of poly) {
        const ax = Math.abs(v[stride]);
        if (ax < minAbsX) minAbsX = ax;
        if (ax > maxAbsX) maxAbsX = ax;
      }
    }
  }
  if (!any) return null;
  const build = (map: Map<number, number[]>) => {
    const out = new THREE.BufferGeometry();
    const keys = [...map.keys()].sort((a, b) => a - b);
    let total = 0;
    for (const k of keys) total += map.get(k)!.length / stride;
    const arrays = sizes.map((sz) => new Float32Array(total * sz));
    let vi = 0;
    for (const k of keys) {
      const arr = map.get(k)!;
      const cnt = arr.length / stride;
      if (groups) out.addGroup(vi, cnt, k);
      for (let i = 0; i < cnt; i++, vi++) {
        let o = i * stride;
        for (let a = 0; a < attrs.length; a++) for (let c = 0; c < sizes[a]; c++) arrays[a][vi * sizes[a] + c] = arr[o++];
      }
    }
    names.forEach((nm, a) => out.setAttribute(nm, new THREE.BufferAttribute(arrays[a], sizes[a])));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  };
  return { body: build(bodyOut), door: build(doorOut), minAbsX, maxAbsX };
}

/** Ease for door swings: quick start, soft landing with a small settle (like a real check strap). */
export function doorEase(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const e = 1 - Math.pow(1 - t, 3);
  return e + Math.sin(t * Math.PI) * 0.04 * (1 - t);
}
