import * as THREE from 'three';
import { blobTexture } from '../contactShadows';

/**
 * Contact shadows under the near crowd's feet: one instanced, alpha-blended blob per body on the paving,
 * stretched along the body's heading (a stride is longer than it is wide) and faded with the body. The sun's
 * shadow map gives a person's cast shadow, but at 3 cm a texel and with PCF filtering it leaves the feet
 * floating where they meet the ground; the ambient (sky and bounce) that a body hides from the paving right under
 * it is what the eye reads as contact (judged at v04: "no contact shadows at the feet"). One draw call; the
 * instance count follows the bodies in view. Memory: 64 bytes a body (instance matrix).
 */
export class FeetShadows {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(max: number, darkness = 0.6) {
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#0d0a08',
      map: blobTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      opacity: darkness,
      fog: true,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, max));
    this.mesh.name = 'crowdFeetShadows';
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin() {
    this.n = 0;
  }

  /** One body: feet at (x, y, z), heading yaw; fade 0..1 shrinks the blob with the body's dissolve. */
  add(x: number, y: number, z: number, yaw: number, fade: number, seated = false) {
    if (this.n >= this.mesh.instanceMatrix.count || fade < 0.02) return;
    const k = Math.min(1, fade * 1.5);
    // standing or walking: 0.34 m across, 0.46 m along the stride; seated: round, under the stool and legs
    this.s.set((seated ? 0.4 : 0.34) * k, 1, (seated ? 0.4 : 0.46) * k);
    this.q.setFromAxisAngle(this.up, yaw);
    this.p.set(x, y + 0.006, z);
    this.m.compose(this.p, this.q, this.s);
    this.mesh.setMatrixAt(this.n++, this.m);
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
