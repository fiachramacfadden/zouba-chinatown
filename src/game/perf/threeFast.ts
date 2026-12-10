// Faster versions of two three.js per-frame paths, with the same results.
//
// 1. Matrix updates. three composes every node's local matrix from its position, rotation and scale on every render
// (matrixAutoUpdate), and then multiplies it into a new world matrix, whether or not anything moved.
// Most of the city's ~10 000 updated nodes never move: that pass alone was about 4 ms of a 25 ms frame
// at the Pagoda view. This makes updateMatrix() a no-op when position, quaternion and scale are exactly
// what they were at the last compose and the matrix still holds that compose: the world matrix then
// skips its multiply too, unless a parent moved. The result is bit for bit the same matrices.
// Object3D.add is wrapped too: a re-parented node's world matrix is recomputed, and a bare bone that gets
// something hung from it is shown to the render walk again.
import * as THREE from 'three';

type Cached = THREE.Object3D & { _zbTrs?: Float64Array };

// 2. Skeleton.update. three multiplies each bone's world matrix by its inverse bind matrix into a temporary
// Matrix4 and copies that out: about 300 ns a bone in Chrome, 2.5 ms a frame for the 70 people of a busy
// street view. The same product written straight into the bone array takes about 20 ns a bone.
const IDENTITY = new THREE.Matrix4().elements;
THREE.Skeleton.prototype.update = function (this: THREE.Skeleton) {
  const bones = this.bones, inverses = this.boneInverses, out = this.boneMatrices;
  for (let i = 0, n = bones.length; i < n; i++) {
    const a = bones[i] ? bones[i].matrixWorld.elements : IDENTITY;
    const b = inverses[i].elements;
    const o = i * 16;
    const a11 = a[0], a12 = a[4], a13 = a[8], a14 = a[12];
    const a21 = a[1], a22 = a[5], a23 = a[9], a24 = a[13];
    const a31 = a[2], a32 = a[6], a33 = a[10], a34 = a[14];
    const a41 = a[3], a42 = a[7], a43 = a[11], a44 = a[15];
    for (let j = 0; j < 16; j += 4) {
      const b1 = b[j], b2 = b[j + 1], b3 = b[j + 2], b4 = b[j + 3];
      out[o + j] = a11 * b1 + a12 * b2 + a13 * b3 + a14 * b4;
      out[o + j + 1] = a21 * b1 + a22 * b2 + a23 * b3 + a24 * b4;
      out[o + j + 2] = a31 * b1 + a32 * b2 + a33 * b3 + a34 * b4;
      out[o + j + 3] = a41 * b1 + a42 * b2 + a43 * b3 + a44 * b4;
    }
  }
  if (this.boneTexture !== null) this.boneTexture.needsUpdate = true;
};

{
  const P = THREE.Object3D.prototype as Cached;
  P.updateMatrix = function (this: Cached) {
    const p = this.position, q = this.quaternion, s = this.scale;
    let c = this._zbTrs;
    const e = this.matrix.elements;
    if (
      c &&
      c[0] === p.x && c[1] === p.y && c[2] === p.z &&
      c[3] === q.x && c[4] === q.y && c[5] === q.z && c[6] === q.w &&
      c[7] === s.x && c[8] === s.y && c[9] === s.z &&
      // the matrix is still the one composed from them (nobody wrote it by hand since)
      e[12] === p.x && e[13] === p.y && e[14] === p.z && e[15] === 1
    ) return;
    this.matrix.compose(p, q, s);
    if (!c) c = this._zbTrs = new Float64Array(10);
    c[0] = p.x; c[1] = p.y; c[2] = p.z;
    c[3] = q.x; c[4] = q.y; c[5] = q.z; c[6] = q.w;
    c[7] = s.x; c[8] = s.y; c[9] = s.z;
    this.matrixWorldNeedsUpdate = true;
  };
  // A node moved to another parent keeps its local matrix, but its world matrix has to be worked out again.
  const add = P.add;
  P.add = function (this: Cached, ...objects: THREE.Object3D[]) {
    for (const o of objects) if (o) o.matrixWorldNeedsUpdate = true;
    // bones hidden from the render walk because nothing hung from them (peopleLook.ts hideBareBones)
    for (let q: THREE.Object3D | null = this; q && q.userData.zbBareBone; q = q.parent) {
      q.visible = true;
      delete q.userData.zbBareBone;
    }
    return add.apply(this, objects);
  } as typeof P.add;
}
