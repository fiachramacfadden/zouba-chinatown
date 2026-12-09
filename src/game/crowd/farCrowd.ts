// Far crowd (switch heroCrowd): everyone beyond the graphics tier's people distance (45 / 65 / 110 m) and inside the
// far distance (110 / 160 / 220 m), drawn as instanced 3D bodies. Each look is a real crowd person (the same
// Rocketbox body, clothes and materials as the near crowd) posed through its walk cycle and baked to static meshes
// once at load: a few walk frames and one standing frame. Per frame only instance matrices change: one draw call
// per look, frame and material, nothing skinned, no shadows (the tier's shadow distance ends well inside the near
// crowd). Never a sprite or a cut-out, and never inside the people distance.
import * as THREE from 'three';
import type { CrowdAgent, CrowdBody } from './crowdDirector';
import type { CrowdBudget } from './crowdPlan';
import { FADE_BAND, FAR_MIN } from './crowdDirector';
import { fadeInstancedMaterial, unfaded } from './fade';

interface Part {
  geo: THREE.BufferGeometry;
  mat: THREE.Material | THREE.Material[];
}
interface BakedLook {
  /** frames[f] = the parts of the body in walk frame f; frames[F] = standing */
  frames: Part[][];
  meshes: THREE.InstancedMesh[][];
  /** per walk frame: the per-instance fade attribute shared by that frame's parts */
  fades: THREE.InstancedBufferAttribute[];
  height: number;
  who: string;
  female: boolean;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _sphere = new THREE.Sphere(new THREE.Vector3(), 1.2);

export class FarCrowd {
  readonly group = new THREE.Group();
  private looks: BakedLook[] = [];
  private frustum = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  /** vertex count and bytes of the baked frames (for the budget sheet) */
  bytes = 0;
  verts = 0;

  constructor(
    scene: THREE.Scene,
    private frames: number,
    private cap: number,
    private floorY: (x: number, z: number) => number,
  ) {
    this.group.name = 'farCrowd';
    this.group.matrixAutoUpdate = false;
    scene.add(this.group);
  }

  get lookCount() {
    return this.looks.length;
  }

  /** Bake one spawned walking body (left in its rest place afterwards; the caller releases it). */
  addLook(b: CrowdBody) {
    const model = findModel(b.root);
    if (!model) return;
    const savedPos = b.root.position.clone(), savedRot = b.root.rotation.y, savedVis = b.root.visible;
    b.root.position.set(0, 0, 0);
    b.root.rotation.set(0, 0, 0);
    b.root.visible = true;
    b.mixer.stopAllAction();
    const F = this.frames;
    const frames: Part[][] = [];
    const bakeAt = (clip: THREE.AnimationClip, t: number) => {
      b.mixer.stopAllAction();
      const act = b.mixer.clipAction(clip);
      act.reset();
      act.setEffectiveWeight(1);
      act.play();
      b.mixer.setTime(t);
      b.root.updateMatrixWorld(true);
      frames.push(this.bakePose(model, b.root));
    };
    for (let f = 0; f < F; f++) bakeAt(b.clips.walk, (f / F) * b.clips.walk.duration);
    bakeAt(b.clips.idle, b.clips.idle.duration * 0.3);
    b.mixer.stopAllAction();
    b.root.position.copy(savedPos);
    b.root.rotation.y = savedRot;
    b.root.visible = savedVis;
    // the person's own base action goes back on
    b.person.base.reset().play();
    const box = new THREE.Box3();
    for (const p of frames[F]) {
      p.geo.computeBoundingBox();
      box.union(p.geo.boundingBox!);
    }
    const height = Math.max(1, box.max.y - box.min.y);
    const per = Math.ceil(this.cap / 2);
    const fades = frames.map(() => new THREE.InstancedBufferAttribute(new Float32Array(per).fill(1), 1).setUsage(THREE.DynamicDrawUsage));
    const meshes = frames.map((parts, fi) =>
      parts.map((p) => {
        p.geo.setAttribute('zbFade', fades[fi]);
        const mats = Array.isArray(p.mat) ? p.mat.map((mm) => fadeInstancedMaterial(unfaded(mm))) : fadeInstancedMaterial(unfaded(p.mat));
        const m = new THREE.InstancedMesh(p.geo, mats, per);
        m.count = 0;
        m.castShadow = false;
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.visible = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.name = 'farCrowdPart';
        this.group.add(m);
        return m;
      }),
    );
    this.looks.push({ frames, meshes, fades, height, who: b.who, female: b.female });
  }

  private bakePose(model: THREE.Object3D, root: THREE.Object3D): Part[] {
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const out: Part[] = [];
    model.traverse((o: any) => {
      if (!o.isMesh || !o.visible) return;
      let hidden = false;
      for (let q: THREE.Object3D | null = o; q && q !== model; q = q.parent) if (!q.visible) hidden = true;
      if (hidden) return;
      const src = o.geometry as THREE.BufferGeometry;
      const n = src.attributes.position.count;
      const pos = new Float32Array(n * 3);
      const rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < n; i++) {
        if (o.isSkinnedMesh) (o as THREE.SkinnedMesh).getVertexPosition(i, _v);
        else _v.fromBufferAttribute(src.attributes.position, i);
        _v.applyMatrix4(rel);
        pos[i * 3] = _v.x;
        pos[i * 3 + 1] = _v.y;
        pos[i * 3 + 2] = _v.z;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      // uv and index are shared with the source body (no copy)
      if (src.attributes.uv) g.setAttribute('uv', src.attributes.uv);
      if (src.index) g.setIndex(src.index);
      for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
      g.computeVertexNormals();
      this.verts += n;
      this.bytes += n * 24;
      out.push({ geo: g, mat: o.material });
    });
    return out;
  }

  /** Place the far agents; returns how many were drawn. */
  update(agents: readonly CrowdAgent[], camera: THREE.Camera, budget: CrowdBudget, nearDist: number): number {
    const L = this.looks.length;
    if (!L) return 0;
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    const F = this.frames;
    const counts = this.looks.map((l) => l.frames.map(() => 0));
    const per = Math.ceil(this.cap / 2);
    let drawn = 0;
    const cp = camera.position;
    // looks by who and sex, so a person keeps roughly the same kind of body across the hand-off
    const byKind = new Map<string, number[]>();
    this.looks.forEach((l, i) => {
      for (const k of [l.who + (l.female ? 'f' : 'm'), l.female ? 'f' : 'm', '*']) {
        const arr = byKind.get(k) ?? [];
        arr.push(i);
        byKind.set(k, arr);
      }
    });
    for (const a of agents) {
      if (drawn >= this.cap) break;
      if (a.body && a.fade >= 0.999) continue;
      const d = Math.hypot(a.x - cp.x, a.z - cp.z);
      if (d > budget.farDist || d < FAR_MIN) continue;
      // with a body: only while it dissolves (the hand-off band, or the moment it arrives)
      if (a.body && d < nearDist - FADE_BAND - 0.5 && a.fade >= 0.999) continue;
      _sphere.center.set(a.x, 0.9, a.z);
      if (!this.frustum.intersectsSphere(_sphere)) continue;
      const pool = byKind.get(a.who + (a.female ? 'f' : 'm')) ?? byKind.get(a.female ? 'f' : 'm') ?? byKind.get('*')!;
      const li = pool[a.seed % pool.length];
      const look = this.looks[li];
      const f = a.moving ? Math.floor(a.phase * F) % F : F;
      const k = counts[li][f];
      if (k >= per) continue;
      counts[li][f] = k + 1;
      const h = a.who === 'child' ? 1.2 : a.female ? 1.53 + ((a.seed >> 3) % 13) / 100 : 1.64 + ((a.seed >> 3) % 15) / 100;
      const s = h / look.height;
      _pos.set(a.x, this.floorY(a.x, a.z), a.z);
      _q.setFromAxisAngle(_up, a.yaw);
      _scl.set(s, s, s);
      _m.compose(_pos, _q, _scl);
      for (const m of look.meshes[f]) m.setMatrixAt(k, _m);
      look.fades[f].setX(k, a.body ? 1 - a.fade : 1);
      drawn++;
    }
    this.looks.forEach((look, li) =>
      look.meshes.forEach((parts, f) => {
        const n = counts[li][f];
        for (const m of parts) {
          m.count = n;
          m.visible = n > 0;
          if (n) m.instanceMatrix.needsUpdate = true;
        }
        if (n) look.fades[f].needsUpdate = true;
      }),
    );
    return drawn;
  }

  /** Draw calls this frame (visible instanced meshes). */
  drawCalls() {
    let n = 0;
    for (const l of this.looks) for (const f of l.meshes) for (const m of f) if (m.visible) n += Array.isArray(m.material) ? m.material.length : 1;
    return n;
  }

  dispose() {
    for (const l of this.looks) for (const f of l.frames) for (const p of f) p.geo.dispose();
    this.group.removeFromParent();
    this.looks = [];
  }
}

function findModel(root: THREE.Object3D): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!found && o.userData.rocketbox) found = o;
  });
  return found;
}
