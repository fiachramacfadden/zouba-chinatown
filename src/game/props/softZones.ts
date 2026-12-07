// Drive-through greenery, GTA-style: shrub belts, clipped median beds, flower beds and ground cover
// never stop a car. Driving into them costs a little speed, throws leaves, and the bushes bend away
// from the bumper and spring back (a vertex push in the shrub materials, from the car and the last few
// places it ploughed through). On foot the kerbed beds stay solid.
import * as THREE from 'three';
import type { ColliderEntry } from '../singaporeWorld';

/** Meshes whose foliage the car can drive through (by name). */
const SHRUB_MESHES = new Set(['shrubBelt', 'medianPlanter', 'chambersUnderstorey', 'exit1Shrubs']);
/** Collision rings of kerbed beds the car drives through (on foot they stay solid). */
export const SOFT_RING_SRC = new Set(['greeneryBed', 'landmarks:bed']);

const X0 = -470;
const SPAN = 940;
const CELL = 0.5;
const N = Math.round(SPAN / CELL);

export class SoftZones {
  /** 1 where low foliage stands (0.5 m cells) */
  private grid = new Uint8Array(N * N);
  readonly push = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
  readonly time = { value: 0 };
  private wakeT = 0;
  private wakeSlot = 1;
  /** seconds of wake left per slot (1..3) */
  private wakeLife = [0, 0, 0, 0];
  cells = 0;
  patched = 0;

  private idx(x: number, z: number) {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - X0) / CELL);
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i;
  }

  at(x: number, z: number) {
    const k = this.idx(x, z);
    return k >= 0 && this.grid[k] === 1;
  }

  /** Mark the foliage from the shrub meshes and the soft bed rings; patch their materials to bend. */
  init(scene: THREE.Object3D, rings: (ColliderEntry & { p: [number, number][] })[]) {
    const v = new THREE.Vector3();
    const mats = new Set<THREE.Material>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !SHRUB_MESHES.has(o.name) || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      m.updateWorldMatrix(true, false);
      const pos = m.geometry.attributes.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i += 2) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (v.y < 0.3 || v.y > 1.9) continue;
        const k = this.idx(v.x, v.z);
        if (k >= 0 && !this.grid[k]) { this.grid[k] = 1; this.cells++; }
      }
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mt);
    });
    for (const r of rings) {
      if (!r.src || !SOFT_RING_SRC.has(r.src)) continue;
      r.car = 'soft';
      for (let x = r.minX; x <= r.maxX; x += CELL)
        for (let z = r.minZ; z <= r.maxZ; z += CELL) {
          if (!inRing(r.p, x, z)) continue;
          const k = this.idx(x, z);
          if (k >= 0 && !this.grid[k]) { this.grid[k] = 1; this.cells++; }
        }
    }
    for (const mt of mats) this.patch(mt);
  }

  private patch(mat: THREE.Material) {
    if (!(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial || mat.userData.zbPush) return;
    mat.userData.zbPush = true;
    const prev = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey;
    const push = this.push, time = this.time;
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      sh.uniforms.uZbPush = { value: push };
      sh.uniforms.uZbTime = time;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uZbPush[4];\nuniform float uZbTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  {
    // bushes bend away from the car (slot 0) and sway back where it ploughed through (1..3)
    vec4 zbW = modelMatrix * vec4(transformed, 1.0);
    float zbH = smoothstep(0.3, 0.8, zbW.y) * (1.0 - smoothstep(1.7, 2.4, zbW.y));
    if (zbH > 0.0) {
      for (int i = 0; i < 4; i++) {
        vec4 P = uZbPush[i];
        if (P.w <= 0.0) continue;
        vec2 d = zbW.xz - P.xy;
        float L = length(d);
        float f = 1.0 - smoothstep(P.z * 0.35, P.z, L);
        if (f <= 0.0) continue;
        vec2 n = d / max(L, 0.001);
        float s = i == 0 ? P.w : P.w * sin(uZbTime * 12.0 - L * 2.5);
        transformed += vec3(n.x, i == 0 ? -0.7 : -0.15, n.y) * (0.5 * f * s * zbH);
      }
    }
  }`
        );
    };
    mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + '|zbPush';
    mat.needsUpdate = true;
    this.patched++;
  }

  /**
   * One frame with the car at (x, z) heading h. Returns the fraction of the body in foliage (0..1).
   * `hl` / `hw` are the car's half length / width.
   */
  carFrame(dt: number, x: number, z: number, h: number, hl: number, hw: number, speed: number): number {
    this.time.value += dt;
    const fx = Math.sin(h), fz = Math.cos(h), lx = fz, lz = -fx;
    let hit = 0, n = 0;
    for (let a = -1; a <= 1; a += 0.5)
      for (let b = -1; b <= 1; b += 1) {
        n++;
        if (this.at(x + fx * hl * a + lx * hw * b, z + fz * hl * a + lz * hw * b)) hit++;
      }
    const frac = hit / n;
    const p0 = this.push[0];
    if (frac > 0 && speed > 0.5) {
      p0.set(x + fx * hl * 0.3, z + fz * hl * 0.3, hl + 1.0, Math.min(1, 0.4 + speed * 0.06));
      this.wakeT -= dt;
      if (this.wakeT <= 0) {
        // drop a swaying wake behind the car
        this.wakeT = 0.22;
        const s = this.wakeSlot;
        this.wakeSlot = s === 3 ? 1 : s + 1;
        this.push[s].set(x, z, hl + 1.2, 0.6);
        this.wakeLife[s] = 1.6;
      }
    } else p0.w = 0;
    for (let s = 1; s <= 3; s++) {
      if (this.wakeLife[s] <= 0) { this.push[s].w = 0; continue; }
      this.wakeLife[s] -= dt;
      this.push[s].w = Math.max(0, this.wakeLife[s] / 1.6) * 0.6;
    }
    return frac;
  }

  /** On foot / out of the car: let any sway die out. */
  idle(dt: number) {
    this.time.value += dt;
    this.push[0].w = 0;
    for (let s = 1; s <= 3; s++) {
      this.wakeLife[s] = Math.max(0, this.wakeLife[s] - dt);
      this.push[s].w = (this.wakeLife[s] / 1.6) * 0.6;
    }
  }
}

function inRing(r: [number, number][], x: number, z: number) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
