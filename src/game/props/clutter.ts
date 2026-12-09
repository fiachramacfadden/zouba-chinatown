// Five-foot-way clutter the car can plough through: goods racks, produce stands, A-frame boards, kopitiam
// tables and stools, potted plants, bicycles. They are baked into the shophouse layer's merged street-prop
// meshes (shophouses.ts tags each one's triangles with an item id), so a hit lifts the item's own
// triangles out into a small stand-in mesh that tumbles with simple rigid-body physics and lands; the
// baked copy is collapsed out of sight. Stand-ins are pooled (oldest put back first) and everything is
// put back once the player is well away, so the cost stays flat however long the rampage.
import * as THREE from 'three';

export interface ClutterItem {
  id: number;
  x: number;
  z: number;
  /** contact radius (m) */
  r: number;
  /** speed kept by the car per hit */
  keep: number;
  /** debris colour */
  color: number;
  /** (mesh, first vertex, vertex count) runs holding its triangles */
  runs: { mesh: THREE.Mesh; start: number; count: number; saved: Float32Array | null }[];
  down: boolean;
  downAt: number;
}

interface Body {
  item: ClutterItem;
  obj: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  rest: boolean;
  /** the lying-down pose it eases into once it has stopped, and how far it has got (0..1) */
  settleQ: THREE.Quaternion | null;
  settle: number;
  /** lowest point of the stand-in below its origin (m), for the ground contact */
  base: number;
}

export interface ClutterHost {
  scene: THREE.Object3D;
  floorY(x: number, z: number): number;
  burst(x: number, y: number, z: number, vx: number, vz: number, n: number, color: number): void;
  sound(strength: number): void;
  vandalism(points: number): void;
  panic(x: number, z: number): void;
}

const GRID = 4;
const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
const MAX_BODIES = 22;
const RESET_AFTER_S = 90;

export class ClutterLayer {
  private items: ClutterItem[] = [];
  private grid = new Map<number, ClutterItem[]>();
  private bodies: Body[] = [];
  private host: ClutterHost | null = null;
  private dirty = new Set<THREE.BufferAttribute>();
  private _e = new THREE.Euler();
  private _q = new THREE.Quaternion();

  /** Build time (shophouses.ts): a new item at (x, z); returns its id for the bucket's triangle tags. */
  register(x: number, z: number, r: number, keep: number, color: number): number {
    const it: ClutterItem = { id: this.items.length, x, z, r, keep, color, runs: [], down: false, downAt: 0 };
    this.items.push(it);
    const k = key(Math.floor(x / GRID), Math.floor(z / GRID));
    let l = this.grid.get(k);
    if (!l) this.grid.set(k, (l = []));
    l.push(it);
    return it.id;
  }

  /** Build time: a finished mesh and the item id of each of its vertices (-1 = not clutter). */
  attach(mesh: THREE.Mesh, vertItems: Int32Array) {
    let run = -1, start = 0;
    const close = (end: number) => {
      if (run >= 0) this.items[run]?.runs.push({ mesh, start, count: end - start, saved: null });
    };
    for (let v = 0; v < vertItems.length; v++) {
      const id = vertItems[v];
      if (id !== run) {
        close(v);
        run = id;
        start = v;
      }
    }
    close(vertItems.length);
  }

  init(host: ClutterHost) {
    this.host = host;
  }

  get count() {
    return this.items.length;
  }

  get active() {
    return this.bodies.length;
  }

  /** Items near (x, z) within r (tests). */
  near(x: number, z: number, r: number) {
    const out: { id: number; x: number; z: number; down: boolean }[] = [];
    for (const it of this.items) if (Math.hypot(it.x - x, it.z - z) < r) out.push({ id: it.id, x: it.x, z: it.z, down: it.down });
    return out;
  }

  /**
   * After the car's step: every standing item the body (pose x, z, h; half extents hl, hw) overlaps is
   * knocked over and flung along the car's velocity. Returns the speed factor the hits cost the car.
   */
  carSweep(x: number, z: number, h: number, hl: number, hw: number, vx: number, vz: number): number {
    if (!this.host || !this.items.length) return 1;
    const speed = Math.hypot(vx, vz);
    if (speed < 0.8) return 1;
    const c = Math.cos(h), sn = Math.sin(h);
    let keep = 1;
    const ext = hl + 1;
    for (let cx = Math.floor((x - ext) / GRID); cx <= Math.floor((x + ext) / GRID); cx++)
      for (let cz = Math.floor((z - ext) / GRID); cz <= Math.floor((z + ext) / GRID); cz++) {
        const l = this.grid.get(key(cx, cz));
        if (!l) continue;
        for (const it of l) {
          if (it.down) continue;
          const dx = it.x - x, dz = it.z - z;
          // local: x left, z forward (same frame as the car model)
          const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
          if (Math.abs(lx) > hw + it.r || Math.abs(lz) > hl + it.r) continue;
          this.knock(it, vx, vz);
          keep *= it.keep;
        }
      }
    return keep;
  }

  /** Knock an item over (also a test hook). */
  knock(it: ClutterItem, vx: number, vz: number) {
    const host = this.host;
    if (!host || it.down || !it.runs.length) return;
    // a mesh parked off the GPU (worldCells.ts) is never near the car; if it is, it is not knockable yet
    for (const run of it.runs) if ((((run.mesh.geometry as THREE.BufferGeometry).getAttribute('position')?.array as Float32Array | undefined)?.length ?? 0) < (run.start + run.count) * 3) return;
    if (this.bodies.length >= MAX_BODIES) this.restore(this.bodies[0].item);
    it.down = true;
    it.downAt = performance.now();
    const obj = new THREE.Group();
    obj.name = 'clutterBody';
    let minY = Infinity, maxY = -Infinity;
    const fy = host.floorY(it.x, it.z);
    for (const run of it.runs) {
      const g = run.mesh.geometry as THREE.BufferGeometry;
      const pos = g.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const n = run.count;
      run.saved = arr.slice(run.start * 3, (run.start + n) * 3);
      // the stand-in: the item's own triangles, about its footprint centre
      const sg = new THREE.BufferGeometry();
      const p = new Float32Array(n * 3);
      for (let v = 0; v < n; v++) {
        p[v * 3] = run.saved[v * 3] - it.x;
        p[v * 3 + 1] = run.saved[v * 3 + 1] - fy;
        p[v * 3 + 2] = run.saved[v * 3 + 2] - it.z;
        if (p[v * 3 + 1] < minY) minY = p[v * 3 + 1];
        if (p[v * 3 + 1] > maxY) maxY = p[v * 3 + 1];
      }
      sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
      for (const name of ['normal', 'uv', 'color']) {
        const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
        if (!a) continue;
        const s = a.itemSize;
        sg.setAttribute(name, new THREE.BufferAttribute((a.array as Float32Array).slice(run.start * s, (run.start + n) * s), s));
      }
      sg.computeBoundingSphere();
      const m = new THREE.Mesh(sg, run.mesh.material);
      m.castShadow = true;
      m.receiveShadow = true;
      // lift the centre of mass to about half height so it tumbles round its middle
      m.position.y = -(minY + maxY) / 2;
      obj.add(m);
      // collapse the baked copy out of sight
      for (let v = 0; v < n; v++) {
        arr[(run.start + v) * 3] = it.x;
        arr[(run.start + v) * 3 + 1] = -20;
        arr[(run.start + v) * 3 + 2] = it.z;
      }
      this.dirty.add(pos);
    }
    const half = Math.max(0.05, (maxY - minY) / 2);
    obj.position.set(it.x, fy + (minY + maxY) / 2, it.z);
    host.scene.add(obj);
    const sp = Math.hypot(vx, vz);
    const k = 0.75 + Math.random() * 0.35;
    this.bodies.push({
      item: it, obj, vx: vx * k + (Math.random() - 0.5) * 1.5, vy: Math.min(5, 1.2 + sp * 0.18), vz: vz * k + (Math.random() - 0.5) * 1.5,
      wx: (Math.random() - 0.5) * 9, wy: (Math.random() - 0.5) * 5, wz: (Math.random() - 0.5) * 9, rest: false, base: half, settleQ: null, settle: 0,
    });
    host.burst(it.x, fy + 0.5, it.z, vx, vz, 6 + Math.round(Math.min(10, sp * 0.6)), it.color);
    host.sound(Math.min(8, 1.5 + sp * 0.25));
    host.vandalism(0.3);
    host.panic(it.x, it.z);
  }

  knockId(id: number, vx = 6, vz = 0) {
    const it = this.items[id];
    if (it) this.knock(it, vx, vz);
  }

  /** Put an item back where it stood (stand-in removed, baked triangles restored). */
  private restore(it: ClutterItem) {
    const bi = this.bodies.findIndex((b) => b.item === it);
    if (bi >= 0) {
      const b = this.bodies[bi];
      b.obj.removeFromParent();
      for (const c of b.obj.children) (c as THREE.Mesh).geometry.dispose();
      this.bodies.splice(bi, 1);
    }
    for (const run of it.runs) {
      if (!run.saved) continue;
      if (!this.putBack(run)) this.pending.push(run);
    }
    it.down = false;
  }

  /** Runs waiting to be put back: their mesh is parked off the GPU for now (worldCells.ts). */
  private pending: ClutterItem['runs'] = [];
  private putBack(run: ClutterItem['runs'][number]) {
    const pos = (run.mesh.geometry as THREE.BufferGeometry).getAttribute('position') as THREE.BufferAttribute | undefined;
    const arr = pos?.array as Float32Array | undefined;
    if (!pos || !arr || !run.saved || arr.length < (run.start + run.count) * 3) return false;
    arr.set(run.saved, run.start * 3);
    run.saved = null;
    this.dirty.add(pos);
    return true;
  }

  update(dt: number, px: number, pz: number) {
    const host = this.host;
    if (!host) return;
    if (this.pending.length) this.pending = this.pending.filter((r) => !this.putBack(r));
    const now = performance.now();
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      const o = b.obj;
      if (!b.rest) {
        b.vy -= 9.81 * dt;
        o.position.x += b.vx * dt;
        o.position.y += b.vy * dt;
        o.position.z += b.vz * dt;
        this._e.set(b.wx * dt, b.wy * dt, b.wz * dt);
        this._q.setFromEuler(this._e);
        o.quaternion.premultiply(this._q);
        const fy = host.floorY(o.position.x, o.position.z);
        // a lying item rests about a third of its height up (it ends on its side)
        const lie = fy + Math.min(b.base, 0.25);
        if (o.position.y < lie) {
          o.position.y = lie;
          if (b.vy < -1.2) {
            b.vy = -b.vy * 0.28;
            b.wx *= 0.6; b.wz *= 0.6;
          } else b.vy = 0;
          const f = Math.exp(-dt * 6);
          b.vx *= f; b.vz *= f; b.wy *= f;
          b.wx *= Math.exp(-dt * 8); b.wz *= Math.exp(-dt * 8);
          if (Math.hypot(b.vx, b.vz) < 0.15 && Math.abs(b.vy) < 0.2) {
            b.rest = true;
            // settle on its side: lay the long axis flat
            // (eased over a few frames, so it rolls onto its side instead of popping)
            this._e.setFromQuaternion(o.quaternion, 'YXZ');
            const tip = Math.abs(this._e.x) > Math.abs(this._e.z) ? 'x' : 'z';
            if (tip === 'x') this._e.x = Math.sign(this._e.x || 1) * Math.PI / 2;
            else this._e.z = Math.sign(this._e.z || 1) * Math.PI / 2;
            b.settleQ = new THREE.Quaternion().setFromEuler(this._e);
            b.settle = 0;
          }
        }
      } else if (b.settleQ && b.settle < 1) {
        b.settle = Math.min(1, b.settle + dt * 4);
        o.quaternion.slerp(b.settleQ, Math.min(1, dt * 10));
        if (b.settle >= 1) o.quaternion.copy(b.settleQ);
      }
      // back to normal once the player is long gone
      if (now - b.item.downAt > RESET_AFTER_S * 1000 && Math.hypot(b.item.x - px, b.item.z - pz) > 40) this.restore(b.item);
    }
    if (this.dirty.size) {
      for (const a of this.dirty) a.needsUpdate = true;
      this.dirty.clear();
    }
  }

  resetAll() {
    for (const it of this.items) if (it.down) this.restore(it);
  }
}

/** One layer for the whole street (filled while the shophouses build). */
export const clutterLayer = new ClutterLayer();
