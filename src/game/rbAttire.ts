// Work clothes for Rocketbox avatars (peopleLook.ts): hawker and shop aprons, caps, and a uniform tee.
//
// The apron is a skinned panel fitted to each body: a grid in front of the torso and thighs takes its
// depth from the body mesh itself (rest pose), so it hugs the chest and belly and hangs flat across the
// legs. Above the hips it follows the spine with the body's own skin weights; below, it hangs from the
// pelvis. Geometry is built once per body and shared by every clone (the
// clones' rb_scale differs, but the panel lives in the body mesh's own unscaled frame).
// Headscarves and uniform shirts are chosen with the body in peopleLook (a tudung body, a plain-tee body).
import * as THREE from 'three';

export interface RbAttire {
  headscarf?: string;
  cap?: string;
  apron?: string;
  /** uniform tee / polo colour (chains: Ya Kun, 7-Eleven, Lim Chee Guan) */
  shirt?: string;
}

const apronGeos = new Map<string, THREE.BufferGeometry | null>();
const mats = new Map<string, THREE.MeshStandardMaterial>();
let capGeo: THREE.BufferGeometry | null = null;

function clothMat(color: string, rough = 0.86) {
  const k = `${color}|${rough}`;
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, side: THREE.DoubleSide });
    m.name = 'rb_attire';
    mats.set(k, m);
  }
  return m;
}

function bodyMesh(model: THREE.Object3D): THREE.SkinnedMesh | null {
  let body: THREE.SkinnedMesh | null = null;
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!body && m.isSkinnedMesh && (m.material as THREE.Material)?.name?.startsWith('rb_body')) body = m;
  });
  return body;
}

/** Apron panel in the body mesh's local frame, with skin attributes; null if the body has none. */
function buildApron(body: THREE.SkinnedMesh, model: THREE.Object3D, female: boolean): THREE.BufferGeometry | null {
  const g = body.geometry;
  const P = g.attributes.position as THREE.BufferAttribute;
  const N = g.attributes.normal as THREE.BufferAttribute;
  const SI = g.attributes.skinIndex as THREE.BufferAttribute;
  const SW = g.attributes.skinWeight as THREE.BufferAttribute;
  if (!P || !N || !SI || !SW) return null;
  model.updateMatrixWorld(true);
  const toModel = body.matrixWorld.clone().premultiply(new THREE.Matrix4().copy(model.matrixWorld).invert());
  const toLocal = toModel.clone().invert();
  const nm = new THREE.Matrix3().getNormalMatrix(toModel);
  const top = model.getObjectByName('HeadTop_End');
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  // rest pose of this clone (any scale): heights relative to the head top
  const H = top ? top.getWorldPosition(v).applyMatrix4(new THREE.Matrix4().copy(model.matrixWorld).invert()).y : 1.7;
  const hipsIdx = body.skeleton.bones.findIndex((b) => /(^|[:_])(Hips|Pelvis)$/.test(b.name)); // Rocketbox: Pelvis
  if (hipsIdx < 0) return null;
  // front-facing body vertices in model space
  const pts: { x: number; y: number; z: number; i: number }[] = [];
  for (let i = 0; i < P.count; i++) {
    n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
    if (n.z < 0.15) continue;
    v.fromBufferAttribute(P, i).applyMatrix4(toModel);
    if (Math.abs(v.x) > 0.26 || v.y < H * 0.25 || v.y > H * 0.8) continue;
    pts.push({ x: v.x, y: v.y, z: v.z, i });
  }
  if (pts.length < 50) return null;
  const yTop = H * (female ? 0.71 : 0.72);
  const yWaist = H * 0.6;
  const yCrotch = H * 0.47;
  const yBot = H * 0.33;
  const COLS = 13, ROWS = 20;
  const grid: { x: number; y: number; z: number; src: number }[][] = [];
  for (let r = 0; r < ROWS; r++) {
    const y = yBot + ((yTop - yBot) * r) / (ROWS - 1);
    // bib narrower than the skirt, easing in over the waist
    const kW = THREE.MathUtils.smoothstep(y, yWaist - 0.04, yWaist + 0.06);
    const hw = THREE.MathUtils.lerp(female ? 0.175 : 0.19, female ? 0.11 : 0.12, kW) * (H / 1.7);
    const row: { x: number; y: number; z: number; src: number }[] = [];
    for (let c = 0; c < COLS; c++) {
      const x = -hw + (2 * hw * c) / (COLS - 1);
      let best = -Infinity, src = -1, near = Infinity, nearI = -1;
      for (const p of pts) {
        const dy = Math.abs(p.y - y);
        if (dy > 0.05) continue;
        const dx = Math.abs(p.x - x);
        if (dx < 0.045 && p.z > best) {
          best = p.z;
          src = p.i;
        }
        const d = dx + dy;
        if (d < near) {
          near = d;
          nearI = p.i;
        }
      }
      row.push({ x, y, z: best, src: src >= 0 ? src : nearI });
    }
    // below the crotch the cloth hangs flat in front of the forward thigh; above, fill gaps from the row
    const found = row.filter((q) => q.z > -Infinity);
    const rowMax = found.length ? Math.max(...found.map((q) => q.z)) : 0.1;
    for (const q of row) {
      if (y < yCrotch) q.z = rowMax;
      else if (q.z === -Infinity) q.z = rowMax - 0.01;
    }
    grid.push(row);
  }
  // smooth the depth a little across each row and keep it from creasing inward between the breasts / legs
  for (const row of grid) {
    const z = row.map((q) => q.z);
    for (let c = 1; c < COLS - 1; c++) row[c].z = Math.max(z[c], (z[c - 1] + z[c + 1]) / 2);
  }
  const pos: number[] = [], nor: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
  const lp = new THREE.Vector3();
  const ln = new THREE.Vector3();
  const nmL = new THREE.Matrix3().getNormalMatrix(toLocal);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const q = grid[r][c];
      // the cloth stands off the body ~1.5 cm, more where it hangs over the legs
      const off = q.y < yCrotch ? 0.03 : 0.016;
      lp.set(q.x, q.y, q.z + off).applyMatrix4(toLocal);
      pos.push(lp.x, lp.y, lp.z);
      ln.set(0, 0, 1).applyMatrix3(nmL).normalize();
      nor.push(ln.x, ln.y, ln.z);
      // weights: the body's own above the waist band; the pelvis below
      const kHang = 1 - THREE.MathUtils.smoothstep(q.y, yCrotch - 0.02, yWaist - 0.02);
      if (kHang > 0.5 || q.src < 0) {
        // all pelvis: weights split by leg would tear the panel down the middle when the legs move
        si.push(hipsIdx, 0, 0, 0);
        sw.push(1, 0, 0, 0);
      } else {
        for (let k = 0; k < 4; k++) si.push(SI.getComponent(q.src, k));
        for (let k = 0; k < 4; k++) sw.push(SW.getComponent(q.src, k));
      }
    }
  }
  for (let r = 0; r < ROWS - 1; r++)
    for (let c = 0; c < COLS - 1; c++) {
      const a = r * COLS + c, b = a + 1, d = a + COLS, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  out.setIndex(idx);
  out.computeVertexNormals();
  return out;
}

/** Peaked cap in model metres: crown centred on the origin, brim to +z. */
function cap() {
  if (capGeo) return capGeo;
  const crown = new THREE.SphereGeometry(0.105, 22, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  crown.scale(1, 0.72, 1.12);
  const brim = new THREE.CylinderGeometry(0.085, 0.085, 0.008, 18, 1, false, -Math.PI / 2, Math.PI);
  brim.scale(1, 1, 0.95);
  brim.rotateX(0.18);
  brim.translate(0, 0.004, 0.1);
  const parts = [crown, brim].map((x) => x.toNonIndexed());
  const pos: number[] = [];
  for (const p of parts) pos.push(...(p.attributes.position.array as Float32Array));
  capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  capGeo.computeVertexNormals();
  return capGeo;
}

/**
 * Dress a freshly made Rocketbox clone (rest pose, before its mixer runs) in an apron and / or cap.
 * `bodyName` keys the shared apron geometry.
 */
export function dressRbAttire(model: THREE.Object3D, bodyName: string, attire: RbAttire, female: boolean) {
  if (attire.apron) {
    const body = bodyMesh(model);
    if (body) {
      const key = `${bodyName}|${female}`;
      if (!apronGeos.has(key)) apronGeos.set(key, buildApron(body, model, female));
      const geo = apronGeos.get(key);
      if (geo) {
        const m = new THREE.SkinnedMesh(geo, clothMat(attire.apron, 0.84));
        m.name = 'rb_apron';
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        body.parent!.add(m);
        m.position.copy(body.position);
        m.quaternion.copy(body.quaternion);
        m.scale.copy(body.scale);
        m.bind(body.skeleton, body.bindMatrix);
      }
    }
  }
  if (attire.cap && !attire.headscarf) {
    const head = model.getObjectByName('Head');
    const top = model.getObjectByName('HeadTop_End');
    if (head && top) {
      model.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
      const tp = top.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
      const hp = head.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
      // crown sits over the skull: centre a little below the top, set back from the face
      const want = new THREE.Matrix4().makeTranslation(hp.x, tp.y - 0.075, hp.z - 0.005);
      const local = new THREE.Matrix4().copy(head.matrixWorld).invert().multiply(model.matrixWorld).multiply(want);
      const m = new THREE.Mesh(cap(), clothMat(attire.cap, 0.7));
      m.name = 'rb_cap';
      m.matrixAutoUpdate = false;
      m.matrix.copy(local);
      m.castShadow = true;
      head.add(m);
    }
  }
}
