// The hero's eyes: one eyeball per eye bone, modelled with the cornea's bulge. Units: metres, +Z out of the pupil.
// Anatomy used (adult eye scaled to the socket of the base mesh): the cornea is a cap of a smaller sphere
// (radius 0.60 R) that meets the white at the limbus (0.46 R from the axis); the iris lies on a plane just behind
// the limbus, and the shader finds what the eye sees through the cornea by refracting the view ray onto that plane.
import * as THREE from 'three';

export const LIMBUS = 0.47; // limbus radius / eyeball radius
export const CORNEA_R = 0.62; // cornea radius of curvature / eyeball radius

/** Height of the cornea profile above the eyeball centre along the axis, for a distance r from the axis (unit eye). */
function corneaZ(r: number) {
  const zl = Math.sqrt(1 - LIMBUS * LIMBUS); // limbus plane
  const c = zl - Math.sqrt(CORNEA_R * CORNEA_R - LIMBUS * LIMBUS); // centre of the cornea sphere
  return c + Math.sqrt(Math.max(0, CORNEA_R * CORNEA_R - r * r));
}

/** Eyeball geometry of unit radius (scale the mesh): rings from the corneal apex to the back pole. */
export function eyeballGeometry(seg = 48, rings = 40): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  const blend = 0.06; // the limbus is a soft groove, not a crease
  const prof = (t: number): [number, number] => {
    // t 0..1: 0 apex, 0.38 limbus, 1 back pole
    if (t < 0.38) {
      const r = (t / 0.38) * LIMBUS;
      return [r, corneaZ(r)];
    }
    const a0 = Math.asin(LIMBUS);
    const a = a0 + ((t - 0.38) / 0.62) * (Math.PI - a0);
    return [Math.sin(a), Math.cos(a)];
  };
  const smooth = (t: number): [number, number] => {
    // average the profile over a small window around the limbus
    const w = Math.max(0, 1 - Math.abs(t - 0.38) / blend);
    if (w <= 0) return prof(t);
    const a = prof(t - blend * 0.5), b = prof(t), c = prof(t + blend * 0.5);
    const k = w * 0.5;
    return [b[0] * (1 - k) + (a[0] + c[0]) * 0.5 * k, b[1] * (1 - k) + (a[1] + c[1]) * 0.5 * k];
  };
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const [r, z] = smooth(t);
    const e = 1e-3;
    const [r1, z1] = smooth(Math.min(1, t + e)), [r0, z0] = smooth(Math.max(0, t - e));
    let nr = -(z1 - z0), nz = r1 - r0;
    const nl = Math.hypot(nr, nz) || 1;
    nr /= nl; nz /= nl;
    if (j === 0) { nr = 0; nz = 1; }
    if (j === rings) { nr = 0; nz = -1; }
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, z);
      nrm.push(Math.cos(a) * nr, Math.sin(a) * nr, nz);
      uv.push(i / seg, t);
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export interface HeroEyes {
  left: THREE.Mesh;
  right: THREE.Mesh;
  /** Turn both eyes: yaw (+ to her left) and pitch (+ up), radians, with a little convergence for near targets. */
  look(yaw: number, pitch: number, converge?: number): void;
}

export function buildEyes(boneL: THREE.Object3D, boneR: THREE.Object3D, radius: number, material: THREE.Material, seg = 48): HeroEyes {
  const geo = eyeballGeometry(seg, Math.round(seg * 0.85));
  const mk = (bone: THREE.Object3D, name: string) => {
    const m = new THREE.Mesh(geo, material);
    m.name = name;
    // the bone sits under rb_scale (centimetres): undo it so the eyeball is in metres
    const s = new THREE.Vector3();
    bone.updateWorldMatrix(true, false);
    bone.getWorldScale(s);
    m.scale.setScalar(radius / s.x);
    m.castShadow = false;
    m.receiveShadow = true;
    bone.add(m);
    return m;
  };
  const left = mk(boneL, 'eyeL'), right = mk(boneR, 'eyeR');
  const rest = 0.035; // eyes at rest diverge a little from the head's axis
  const look = (yaw: number, pitch: number, converge = 0) => {
    left.rotation.set(-pitch, yaw + rest - converge, 0, 'YXZ');
    right.rotation.set(-pitch, yaw - rest + converge, 0, 'YXZ');
  };
  look(0, 0);
  return { left, right, look };
}
