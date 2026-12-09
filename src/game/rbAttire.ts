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
  /** uniform tee / polo colour (chains: Ya Kuan, 8-Twelve, Lim Chye Guan) */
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
  const SW_ = g.attributes.skinWeight as THREE.BufferAttribute;
  if (!P || !N || !SI || !SW_) return null;
  model.updateMatrixWorld(true);
  const toModel = body.matrixWorld.clone().premultiply(new THREE.Matrix4().copy(model.matrixWorld).invert());
  const toLocal = toModel.clone().invert();
  const nm = new THREE.Matrix3().getNormalMatrix(toModel);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  // height of the bind shape (the GLB's rest pose is not always the skin's bind pose, so no bones here)
  let H = 0;
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || (m.material as THREE.Material)?.name !== 'rb_head') return;
    const toM = m.matrixWorld.clone().premultiply(new THREE.Matrix4().copy(model.matrixWorld).invert());
    const hp = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) H = Math.max(H, v.fromBufferAttribute(hp, i).applyMatrix4(toM).y);
  });
  if (!(H > 1.2 && H < 2.1)) H = 1.7;
  const hipsIdx = body.skeleton.bones.findIndex((b) => /(^|[:_])(Hips|Pelvis)$/.test(b.name)); // Rocketbox: Pelvis
  if (hipsIdx < 0) return null;
  // front-facing body vertices in model space
  const pts: { x: number; y: number; z: number; i: number }[] = [];
  for (let i = 0; i < P.count; i++) {
    n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
    if (n.z < 0.15) continue;
    v.fromBufferAttribute(P, i).applyMatrix4(toModel);
    if (Math.abs(v.x) > 0.26 || v.y < H * 0.25 || v.y > H * 0.86) continue;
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
      // the cloth stands off the body ~1.5 cm; over the legs it hangs clear of the thighs (which swing a
      // little in the idle clips) and flares slightly toward the hem
      const off = q.y < yCrotch ? 0.055 + (yCrotch - q.y) * 0.12 : 0.016 + (1 - THREE.MathUtils.smoothstep(q.y, yCrotch, yCrotch + 0.08)) * 0.039;
      lp.set(q.x, q.y, q.z + off).applyMatrix4(toLocal);
      pos.push(lp.x, lp.y, lp.z);
      ln.set(0, 0, 1).applyMatrix3(nmL).normalize();
      nor.push(ln.x, ln.y, ln.z);
      // weights: the body's own above the waist band; the pelvis below
      // below the waist the whole skirt hangs from the pelvis, so it moves as one panel (the body's own weights
      // there pull toward the thighs and would shear it from the bib)
      if (q.y < yWaist - 0.03 || q.src < 0) {
        // all pelvis: weights split by leg would tear the panel down the middle when the legs move
        si.push(hipsIdx, 0, 0, 0);
        sw.push(1, 0, 0, 0);
      } else {
        for (let k = 0; k < 4; k++) si.push(SI.getComponent(q.src, k));
        for (let k = 0; k < 4; k++) sw.push(SW_.getComponent(q.src, k));
      }
    }
  }
  for (let r = 0; r < ROWS - 1; r++)
    for (let c = 0; c < COLS - 1; c++) {
      const a = r * COLS + c, b = a + 1, d = a + COLS, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  // neck straps: from the bib's top corners to either side of the neck, on the body's front
  const topRow = grid[ROWS - 1];
  const yNeck = H * 0.83;
  const SEG = 5, SW = 0.012 * (H / 1.7);
  for (const side of [-1, 1]) {
    const x0 = topRow[side < 0 ? 1 : COLS - 2].x, x1 = side * 0.055 * (H / 1.7);
    const base = pos.length / 3;
    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG;
      const y = yTop + (yNeck - yTop) * t;
      const xc = x0 + (x1 - x0) * t;
      let best = -Infinity, src = -1;
      for (const p of pts) {
        if (Math.abs(p.y - y) > 0.04 || Math.abs(p.x - xc) > 0.035) continue;
        if (p.z > best) {
          best = p.z;
          src = p.i;
        }
      }
      if (src < 0) best = topRow[0].z - 0.02;
      for (const dx of [-SW, SW]) {
        lp.set(xc + dx, y, best + 0.008).applyMatrix4(toLocal);
        pos.push(lp.x, lp.y, lp.z);
        nor.push(0, 0, 1);
        const sv = src >= 0 ? src : topRow[side < 0 ? 1 : COLS - 2].src;
        for (let j = 0; j < 4; j++) si.push(SI.getComponent(sv, j));
        for (let j = 0; j < 4; j++) sw.push(SW_.getComponent(sv, j));
      }
    }
    for (let k = 0; k < SEG; k++) {
      const a = base + k * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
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

/**
 * Where a cap sits on this head, in model space: centre of the crown's base and its radius, from the head
 * and hair vertices as currently skinned (the GLB's rest pose is not the bind pose, so bones alone mislead).
 */
function capFit(model: THREE.Object3D): { x: number; y: number; z: number; r: number } | null {
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const v = new THREE.Vector3();
  const pts: THREE.Vector3[] = [];
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    const name = (m.material as THREE.Material)?.name;
    if (!m.isSkinnedMesh || !m.visible || (name !== 'rb_head' && name !== 'rb_hair')) return;
    const toM = m.matrixWorld.clone().premultiply(inv);
    const n = m.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) pts.push(m.getVertexPosition(i, v).applyMatrix4(toM).clone());
  });
  if (pts.length < 20) return null;
  let top = -Infinity;
  for (const p of pts) top = Math.max(top, p.y);
  // the band where a cap's rim sits: 7-9 cm below the top of the head (hair included)
  const band = pts.filter((p) => p.y < top - 0.06 && p.y > top - 0.1);
  if (band.length < 6) return null;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of band) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
  }
  const r = Math.max((x1 - x0) / 2, ((z1 - z0) / 2) / 1.12) + 0.008;
  return { x: (x0 + x1) / 2, y: top - 0.08 * (r / 0.105), z: (z0 + z1) / 2 - 0.005, r };
}

/** Peaked cap in model metres: crown centred on the origin, brim to +z. */
function cap() {
  if (capGeo) return capGeo;
  // smooth normals per part (merging first would facet the crown)
  const crown = new THREE.SphereGeometry(0.105, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  crown.scale(1, 0.8, 1.12);
  const brim = new THREE.CylinderGeometry(0.085, 0.085, 0.008, 24, 1, false, -Math.PI / 2, Math.PI);
  brim.scale(1, 1, 0.95);
  brim.rotateX(0.18);
  brim.translate(0, 0.004, 0.1);
  const parts = [crown, brim].map((x) => {
    const g = x.toNonIndexed();
    g.deleteAttribute('uv');
    return g;
  });
  const pos: number[] = [], nor: number[] = [];
  for (const p of parts) {
    pos.push(...(p.attributes.position.array as Float32Array));
    nor.push(...(p.attributes.normal.array as Float32Array));
  }
  capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  capGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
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
    const fit = head ? capFit(model) : null;
    if (head && fit) {
      // placed from the skinned head and hair as they are now, then carried by the Head bone
      const want = new THREE.Matrix4().compose(
        new THREE.Vector3(fit.x, fit.y, fit.z),
        new THREE.Quaternion(),
        new THREE.Vector3(fit.r / 0.105, fit.r / 0.105, fit.r / 0.105),
      );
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
